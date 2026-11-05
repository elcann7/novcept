import ExpoModulesCore

struct SedaSource: Record {
  @Field var uri: String = ""
  /// stable name for the cached file (the video id); remote urls change every few hours
  @Field var cacheKey: String? = nil
  @Field var headers: [String: String]? = nil
}

struct SedaNowPlaying: Record {
  @Field var title: String = ""
  @Field var artist: String = ""
  @Field var album: String? = nil
  @Field var artworkUrl: String? = nil
}

struct SedaError: LocalizedError {
  let message: String
  var errorDescription: String? { message }
}

/// downloads remote audio into Caches/seda-audio so AVAudioFile can read it
enum SedaFiles {
  static let directory: URL = {
    let base = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0]
    let dir = base.appendingPathComponent("seda-audio", isDirectory: true)
    try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
    return dir
  }()

  static let keep = 40

  static func localFile(for source: SedaSource) async throws -> URL {
    if source.uri.hasPrefix("file://"), let url = URL(string: source.uri) { return url }
    guard let remote = URL(string: source.uri) else { throw SedaError(message: "bad audio url") }
    let key = (source.cacheKey ?? String(abs(source.uri.hashValue)))
      .replacingOccurrences(of: "/", with: "_")
    let target = directory.appendingPathComponent("\(key).m4a")
    let fm = FileManager.default
    if fm.fileExists(atPath: target.path) {
      try? fm.setAttributes([.modificationDate: Date()], ofItemAtPath: target.path)
      return target
    }
    var request = URLRequest(url: remote)
    request.timeoutInterval = 30
    source.headers?.forEach { request.setValue($0.value, forHTTPHeaderField: $0.key) }
    let (temp, response) = try await URLSession.shared.download(for: request)
    guard let http = response as? HTTPURLResponse, (200...299).contains(http.statusCode) else {
      let code = (response as? HTTPURLResponse)?.statusCode ?? 0
      throw SedaError(message: "audio download failed (HTTP \(code))")
    }
    try? fm.removeItem(at: target)
    try fm.moveItem(at: temp, to: target)
    prune()
    return target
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

public class SedaAudioModule: Module {
  private var engine: SedaEngine?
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

  private func shared() -> SedaEngine {
    if let engine { return engine }
    let created = SedaEngine { [weak self] name, body in
      self?.sendEvent(name, body)
    }
    engine = created
    return created
  }

  public func definition() -> ModuleDefinition {
    Name("SedaAudio")

    Events("onState", "onEnded", "onRemote", "onError")

    /// resolves with the duration in seconds, or -1 when a newer load replaced this one
    AsyncFunction("load") { (source: SedaSource, startAt: Double, autoplay: Bool, promise: Promise) in
      let token = UUID()
      self.markLatest(token)
      Task {
        do {
          let file = try await SedaFiles.localFile(for: source)
          await MainActor.run {
            guard self.isLatest(token) else {
              promise.resolve(-1.0)
              return
            }
            do {
              promise.resolve(try self.shared().load(file: file, startAt: startAt, autoplay: autoplay))
            } catch {
              promise.reject("ERR_SEDA_LOAD", error.localizedDescription)
            }
          }
        } catch {
          promise.reject("ERR_SEDA_DOWNLOAD", error.localizedDescription)
        }
      }
    }

    /// fetch the next track ahead of time so it starts without a gap
    AsyncFunction("preload") { (source: SedaSource, promise: Promise) in
      Task {
        do {
          promise.resolve(try await SedaFiles.localFile(for: source).absoluteString)
        } catch {
          promise.reject("ERR_SEDA_DOWNLOAD", error.localizedDescription)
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
    AsyncFunction("setNowPlaying") { (info: SedaNowPlaying) in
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
