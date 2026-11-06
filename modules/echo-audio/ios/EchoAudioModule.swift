import AVFoundation
import ExpoModulesCore

struct EchoSource: Record {
  @Field var uri: String = ""
  /// stable name for the cached file (the video id); remote urls change every few hours
  @Field var cacheKey: String? = nil
  @Field var headers: [String: String]? = nil
}

struct EchoNowPlaying: Record {
  @Field var title: String = ""
  @Field var artist: String = ""
  @Field var album: String? = nil
  @Field var artworkUrl: String? = nil
}

struct EchoError: LocalizedError {
  let message: String
  var errorDescription: String? { message }
}

/// downloads remote audio into Caches/echo-audio so AVAudioFile can read it
enum EchoFiles {
  static let directory: URL = {
    let base = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0]
    let dir = base.appendingPathComponent("echo-audio", isDirectory: true)
    try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
    return dir
  }()

  static let keep = 40

  static func localFile(for source: EchoSource) async throws -> URL {
    let key = (source.cacheKey ?? String(abs(source.uri.hashValue)))
      .replacingOccurrences(of: "/", with: "_")
    let fm = FileManager.default
    let flat = directory.appendingPathComponent("\(key)-flat.m4a")
    if fm.fileExists(atPath: flat.path) {
      try? fm.setAttributes([.modificationDate: Date()], ofItemAtPath: flat.path)
      return flat
    }
    if source.uri.hasPrefix("file://"), let url = URL(string: source.uri) {
      return await flattened(url, to: flat, removeSource: false)
    }
    guard let remote = URL(string: source.uri) else { throw EchoError(message: "bad audio url") }
    let target = directory.appendingPathComponent("\(key).m4a")
    if fm.fileExists(atPath: target.path) {
      try? fm.setAttributes([.modificationDate: Date()], ofItemAtPath: target.path)
      return await flattened(target, to: flat, removeSource: true)
    }
    var request = URLRequest(url: remote)
    request.timeoutInterval = 30
    source.headers?.forEach { request.setValue($0.value, forHTTPHeaderField: $0.key) }
    let (temp, response) = try await URLSession.shared.download(for: request)
    guard let http = response as? HTTPURLResponse, (200...299).contains(http.statusCode) else {
      let code = (response as? HTTPURLResponse)?.statusCode ?? 0
      throw EchoError(message: "audio download failed (HTTP \(code))")
    }
    try? fm.removeItem(at: target)
    try fm.moveItem(at: temp, to: target)
    prune()
    return await flattened(target, to: flat, removeSource: true)
  }

  /// youtube serves fragmented mp4 (dash): its length lives in fragment boxes that
  /// AudioFile / AVAudioFile don't read, so the song looks longer and ends in silence.
  /// a passthrough export rewrites it as a plain m4a (no re-encoding, ~0.1 s).
  /// on failure the original file is used as is.
  static func flattened(_ url: URL, to flat: URL, removeSource: Bool) async -> URL {
    guard isFragmented(url) else { return url }
    let fm = FileManager.default
    let asset = AVURLAsset(url: url)
    guard let session = AVAssetExportSession(asset: asset, presetName: AVAssetExportPresetPassthrough) else { return url }
    let temp = directory.appendingPathComponent("\(UUID().uuidString).tmp.m4a")
    session.outputURL = temp
    session.outputFileType = .m4a
    await withCheckedContinuation { (done: CheckedContinuation<Void, Never>) in
      session.exportAsynchronously { done.resume() }
    }
    guard session.status == .completed else {
      try? fm.removeItem(at: temp)
      return url
    }
    try? fm.removeItem(at: flat)
    do {
      try fm.moveItem(at: temp, to: flat)
    } catch {
      try? fm.removeItem(at: temp)
      return url
    }
    if removeSource { try? fm.removeItem(at: url) }
    return flat
  }

  /// "dash" brand or a movie-extends box in the header = fragmented mp4
  static func isFragmented(_ url: URL) -> Bool {
    guard let handle = try? FileHandle(forReadingFrom: url) else { return false }
    defer { try? handle.close() }
    guard let head = try? handle.read(upToCount: 4096) else { return false }
    return head.range(of: Data("dash".utf8)) != nil || head.range(of: Data("mvex".utf8)) != nil
  }

  /// least recently used files go first
  static func prune() {
    let fm = FileManager.default
    guard
      let files = try? fm.contentsOfDirectory(
        at: directory, includingPropertiesForKeys: [.contentModificationDateKey])
    else { return }
    guard files.count > keep else { return }
    let sorted = files.sorted {
      let a = (try? $0.resourceValues(forKeys: [.contentModificationDateKey]).contentModificationDate) ?? .distantPast
      let b = (try? $1.resourceValues(forKeys: [.contentModificationDateKey]).contentModificationDate) ?? .distantPast
      return a < b
    }
    for file in sorted.prefix(files.count - keep) { try? fm.removeItem(at: file) }
  }
}

public class EchoAudioModule: Module {
  private var engine: EchoEngine?
  private var latestLoad = UUID()
  private let loadLock = NSLock()

  private func markLatest(_ token: UUID) {
    loadLock.lock()
    latestLoad = token
    loadLock.unlock()
  }

  private func isLatest(_ token: UUID) -> Bool {
    loadLock.lock()
    defer { loadLock.unlock() }
    return latestLoad == token
  }

  private func shared() -> EchoEngine {
    if let engine { return engine }
    let created = EchoEngine { [weak self] name, body in
      self?.sendEvent(name, body)
    }
    engine = created
    return created
  }

  public func definition() -> ModuleDefinition {
    Name("EchoAudio")

    Events("onState", "onEnded", "onRemote", "onError")

    /// resolves with the duration in seconds, or -1 when a newer load replaced this one
    AsyncFunction("load") { (source: EchoSource, startAt: Double, autoplay: Bool, promise: Promise) in
      let token = UUID()
      self.markLatest(token)
      Task {
        do {
          let file = try await EchoFiles.localFile(for: source)
          await MainActor.run {
            guard self.isLatest(token) else {
              promise.resolve(-1.0)
              return
            }
            do {
              promise.resolve(try self.shared().load(file: file, startAt: startAt, autoplay: autoplay))
            } catch {
              promise.reject("ERR_ECHO_LOAD", error.localizedDescription)
            }
          }
        } catch {
          promise.reject("ERR_ECHO_DOWNLOAD", error.localizedDescription)
        }
      }
    }

    /// blend into `source` over `seconds`; resolves with its duration (-1 if replaced)
    AsyncFunction("crossfadeTo") { (source: EchoSource, seconds: Double, promise: Promise) in
      let token = UUID()
      self.markLatest(token)
      Task {
        do {
          let file = try await EchoFiles.localFile(for: source)
          await MainActor.run {
            guard self.isLatest(token) else {
              promise.resolve(-1.0)
              return
            }
            do {
              promise.resolve(try self.shared().crossfade(to: file, seconds: seconds))
            } catch {
              promise.reject("ERR_ECHO_LOAD", error.localizedDescription)
            }
          }
        } catch {
          promise.reject("ERR_ECHO_DOWNLOAD", error.localizedDescription)
        }
      }
    }

    AsyncFunction("setEqualizer") { (enabled: Bool, gains: [Double]) in
      self.shared().setEqualizer(enabled: enabled, gains: gains.map { Float($0) })
    }.runOnQueue(.main)

    /// fetch the next track ahead of time so it starts without a gap
    AsyncFunction("preload") { (source: EchoSource, promise: Promise) in
      Task {
        do {
          promise.resolve(try await EchoFiles.localFile(for: source).absoluteString)
        } catch {
          promise.reject("ERR_ECHO_DOWNLOAD", error.localizedDescription)
        }
      }
    }

    AsyncFunction("play") { self.shared().play() }.runOnQueue(.main)
    AsyncFunction("pause") { self.shared().pause() }.runOnQueue(.main)
    AsyncFunction("toggle") { self.shared().toggle() }.runOnQueue(.main)
    AsyncFunction("stop") { self.shared().stop() }.runOnQueue(.main)
    AsyncFunction("seek") { (seconds: Double) in self.shared().seek(to: seconds) }.runOnQueue(.main)
    AsyncFunction("setRate") { (rate: Double) in self.shared().setRate(Float(rate)) }.runOnQueue(.main)
    AsyncFunction("setPitch") { (cents: Double) in self.shared().setPitch(Float(cents)) }.runOnQueue(.main)
    AsyncFunction("setReverb") { (mix: Double, preset: Int) in
      self.shared().setReverb(mix: Float(mix), preset: preset)
    }.runOnQueue(.main)
    AsyncFunction("setNowPlaying") { (info: EchoNowPlaying) in
      self.shared().setNowPlaying(
        title: info.title, artist: info.artist, album: info.album, artworkUrl: info.artworkUrl)
    }.runOnQueue(.main)
    AsyncFunction("getState") { () -> [String: Any] in
      let engine = self.shared()
      return [
        "position": engine.position,
        "duration": engine.duration,
        "playing": engine.isPlaying,
        "generation": engine.generation,
      ]
    }.runOnQueue(.main)
  }
}
