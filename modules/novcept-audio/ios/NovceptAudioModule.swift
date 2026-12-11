import ExpoModulesCore
import AVFoundation
import MediaPlayer
import UIKit

public final class NovceptAudioModule: Module {
  private let engine = AVAudioEngine()
  private let playerNode = AVAudioPlayerNode()
  private let varispeed = AVAudioUnitVarispeed()
  private let timePitch = AVAudioUnitTimePitch()
  private let eq = AVAudioUnitEQ(numberOfBands: 10)
  private let channelMixer = AVAudioMixerNode()
  private let preDelay = AVAudioUnitDelay()
  private let reverb = AVAudioUnitReverb()

  private var audioFile: AVAudioFile?
  private var sampleRate: Double = 44100
  private var totalFrames: AVAudioFramePosition = 0
  private var durationS: Double = 0
  private var seekFrameOffset: AVAudioFramePosition = 0
  private var lastKnownPosition: Double = 0
  private var isPlaying = false
  private var isBuffering = false
  private var isGraphReady = false
  private var loadGeneration: Int = 0
  private var timer: Timer?
  private var activeDownloadTask: URLSessionDownloadTask?
  private var activeChunkTasks: [URLSessionDataTask] = []
  private var prefetchTask: URLSessionDownloadTask?
  private var prefetchUri: String?
  private var cachedStreamFiles: [String: URL] = [:]
  private var cachedStreamOrder: [String] = []
  private let cacheLock = NSLock()

  private var currentRate: Float = 1.0
  private var currentLinked: Bool = true
  private var currentSemitones: Float = 0.0
  private var currentReverbMix: Float = 0.0
  private var currentReverbRoom: Float = 3.2
  private var currentReverbDecay: Float = 2.4
  private var loadedReverbBucket: Int = -1
  private var currentEqEnabled: Bool = false
  private var currentEqGains: [Float] = Array(repeating: 0, count: 10)

  private var nowPlayingTitle: String = ""
  private var nowPlayingArtist: String = ""
  private var nowPlayingAlbum: String = ""
  private var nowPlayingArtwork: MPMediaItemArtwork?

  private var interruptionObserver: NSObjectProtocol?
  private var routeChangeObserver: NSObjectProtocol?

  private static let eqFreqs: [Float] = [32, 64, 125, 250, 500, 1000, 2000, 4000, 8000, 16000]

  public func definition() -> ModuleDefinition {
    Name("NovceptAudio")

    Events("onStatus", "onEnded", "onRemoteCommand")

    OnCreate {
      DispatchQueue.main.async {
        UIApplication.shared.beginReceivingRemoteControlEvents()
        self.setupRemoteCommands()
        self.setupAudioNotifications()
      }
    }

    OnDestroy {
      DispatchQueue.main.async {
        self.stopTimer()
        self.activeDownloadTask?.cancel()
        self.activeChunkTasks.forEach { $0.cancel() }
        self.activeChunkTasks.removeAll()
        self.prefetchTask?.cancel()
        self.playerNode.stop()
        self.engine.stop()
        if let obs = self.interruptionObserver {
          NotificationCenter.default.removeObserver(obs)
          self.interruptionObserver = nil
        }
        if let obs = self.routeChangeObserver {
          NotificationCenter.default.removeObserver(obs)
          self.routeChangeObserver = nil
        }
      }
    }

    AsyncFunction("load") { (uri: String, startAt: Double, autoplay: Bool, title: String, artist: String, album: String, artworkUrl: String?, userAgent: String?, promise: Promise) in
      DispatchQueue.main.async {
        self.loadGeneration += 1
        let gen = self.loadGeneration
        self.activeDownloadTask?.cancel()
        self.activeChunkTasks.forEach { $0.cancel() }
        self.activeChunkTasks.removeAll()
        self.playerNode.stop()
        self.isPlaying = false
        self.isBuffering = true
        self.lastKnownPosition = 0
        self.configureAudioSession()
        self.ensureGraph()

        self.nowPlayingTitle = title
        self.nowPlayingArtist = artist
        self.nowPlayingAlbum = album
        self.loadArtworkAsync(artworkUrl)
        self.emitStatus()

        self.resolveToLocalFile(uri: uri, userAgent: userAgent) { result in
          DispatchQueue.main.async {
            if gen != self.loadGeneration {
              promise.resolve(-1.0)
              return
            }
            self.isBuffering = false
            switch result {
            case .failure(let error):
              self.emitStatus()
              promise.reject("LOAD_ERROR", error.localizedDescription)
            case .success(let fileURL):
              do {
                let file = try AVAudioFile(forReading: fileURL)
                self.audioFile = file
                self.sampleRate = file.processingFormat.sampleRate
                self.totalFrames = file.length
                self.durationS = self.sampleRate > 0 ? Double(file.length) / self.sampleRate : 0

                self.reconnectForFormat(file.processingFormat)
                self.applyAllDsp()

                let clampedStart = max(0, min(startAt, max(0, self.durationS - 0.5)))
                self.lastKnownPosition = clampedStart
                self.scheduleFrom(seconds: clampedStart, generation: gen)

                if autoplay {
                  if !self.engine.isRunning { try self.engine.start() }
                  self.applyAllDsp()
                  self.playerNode.play()
                  self.isPlaying = true
                } else {
                  self.isPlaying = false
                }

                self.updateNowPlayingInfo()
                self.startTimer()
                self.emitStatus()
                promise.resolve(self.durationS)
              } catch {
                self.emitStatus()
                promise.reject("AUDIO_FILE_ERROR", error.localizedDescription)
              }
            }
          }
        }
      }
    }

    Function("play") {
      DispatchQueue.main.async {
        guard self.audioFile != nil else { return }
        self.configureAudioSession()
        if !self.engine.isRunning {
          try? self.engine.start()
        }
        self.applyAllDsp()
        self.playerNode.play()
        self.isPlaying = true
        self.updateNowPlayingInfo()
        self.startTimer()
        self.emitStatus()
      }
    }

    Function("pause") {
      DispatchQueue.main.async {
        self.lastKnownPosition = self.currentPositionSeconds()
        self.playerNode.pause()
        self.isPlaying = false
        self.updateNowPlayingInfo()
        self.emitStatus()
      }
    }

    Function("seek") { (seconds: Double) in
      DispatchQueue.main.async {
        guard self.audioFile != nil, self.sampleRate > 0 else { return }
        let clamped = max(0, min(seconds, max(0, self.durationS - 0.3)))
        let wasPlaying = self.isPlaying
        self.loadGeneration += 1
        let gen = self.loadGeneration
        self.lastKnownPosition = clamped
        self.scheduleFrom(seconds: clamped, generation: gen)
        if wasPlaying {
          if !self.engine.isRunning { try? self.engine.start() }
          self.playerNode.play()
          self.isPlaying = true
        }
        self.updateNowPlayingInfo()
        self.emitStatus()
      }
    }

    Function("setVolume") { (volume: Float) in
      DispatchQueue.main.async {
        self.engine.mainMixerNode.outputVolume = max(0, min(1, volume))
      }
    }

    Function("setSpeedAndPitch") { (rate: Float, linked: Bool, semitones: Float) in
      DispatchQueue.main.async {
        self.currentRate = max(0.5, min(1.5, rate))
        self.currentLinked = linked
        self.currentSemitones = max(-12, min(12, semitones))
        self.applySpeedAndPitch()
        self.updateNowPlayingInfo()
      }
    }

    Function("setReverb") { (wetMixPercent: Float, roomSize: Float, decay: Float) in
      DispatchQueue.main.async {
        self.currentReverbMix = max(0, min(100, wetMixPercent))
        self.currentReverbRoom = max(0.6, min(6.0, roomSize))
        self.currentReverbDecay = max(0.8, min(5.0, decay))
        self.applyReverb()
      }
    }

    Function("setEqualizer") { (enabled: Bool, gains: [Double]) in
      DispatchQueue.main.async {
        self.currentEqEnabled = enabled
        self.currentEqGains = (0..<10).map { idx in
          idx < gains.count ? Float(max(-12.0, min(12.0, gains[idx]))) : 0.0
        }
        self.applyEqualizer()
      }
    }

    Function("prefetch") { (uri: String, userAgent: String?) in
      DispatchQueue.main.async {
        self.startPrefetch(uri: uri, userAgent: userAgent)
      }
    }
  }

  // MARK: - Audio Graph

  private func configureAudioSession() {
    let session = AVAudioSession.sharedInstance()
    try? session.setCategory(.playback, mode: .default, options: [])
    try? session.setActive(true)
  }

  private func ensureGraph() {
    guard !isGraphReady else { return }
    isGraphReady = true

    engine.attach(playerNode)
    engine.attach(varispeed)
    engine.attach(timePitch)
    engine.attach(eq)
    engine.attach(channelMixer)
    engine.attach(preDelay)
    engine.attach(reverb)

    for (i, freq) in Self.eqFreqs.enumerated() {
      let band = eq.bands[i]
      band.filterType = (i == 0) ? .lowShelf : (i == 9 ? .highShelf : .parametric)
      band.frequency = freq
      band.bandwidth = 1.0
      band.gain = 0
      band.bypass = false
    }

    // Keep preDelay + reverb ALWAYS un-bypassed (bypass = false) so iOS AVAudioUnitReverb
    // initializes its internal render buffers cleanly when engine.start() runs.
    preDelay.bypass = false
    preDelay.delayTime = 0.045
    preDelay.feedback = 22
    preDelay.lowPassCutoff = 7200
    preDelay.wetDryMix = 0

    reverb.bypass = false
    reverb.loadFactoryPreset(.largeHall2)
    loadedReverbBucket = 2
    reverb.wetDryMix = 0

    let stereoFmt = AVAudioFormat(standardFormatWithSampleRate: 44100, channels: 2)
    engine.connect(playerNode, to: varispeed, format: stereoFmt)
    engine.connect(varispeed, to: timePitch, format: stereoFmt)
    engine.connect(timePitch, to: eq, format: stereoFmt)
    engine.connect(eq, to: channelMixer, format: stereoFmt)
    engine.connect(channelMixer, to: preDelay, format: stereoFmt)
    engine.connect(preDelay, to: reverb, format: stereoFmt)
    engine.connect(reverb, to: engine.mainMixerNode, format: stereoFmt)
  }

  private func reconnectForFormat(_ format: AVAudioFormat) {
    engine.stop()
    engine.disconnectNodeOutput(playerNode)
    engine.disconnectNodeOutput(varispeed)
    engine.disconnectNodeOutput(timePitch)
    engine.disconnectNodeOutput(eq)
    engine.disconnectNodeOutput(channelMixer)
    engine.disconnectNodeOutput(preDelay)
    engine.disconnectNodeOutput(reverb)

    // Always feed stereo into preDelay -> AVAudioUnitReverb (mono tracks upmix cleanly via channelMixer)
    let stereoFmt = AVAudioFormat(standardFormatWithSampleRate: max(44100, format.sampleRate), channels: 2) ?? format

    engine.connect(playerNode, to: varispeed, format: format)
    engine.connect(varispeed, to: timePitch, format: format)
    engine.connect(timePitch, to: eq, format: format)
    engine.connect(eq, to: channelMixer, format: format)
    engine.connect(channelMixer, to: preDelay, format: stereoFmt)
    engine.connect(preDelay, to: reverb, format: stereoFmt)
    engine.connect(reverb, to: engine.mainMixerNode, format: stereoFmt)
    engine.prepare()
  }

  private func scheduleFrom(seconds: Double, generation: Int) {
    guard let file = audioFile else { return }
    playerNode.stop()
    let startFrame = AVAudioFramePosition(seconds * sampleRate)
    let clampedFrame = max(0, min(startFrame, max(0, totalFrames - 1)))
    let remaining = AVAudioFrameCount(max(0, totalFrames - clampedFrame))
    seekFrameOffset = clampedFrame

    guard remaining > 0 else { return }
    playerNode.scheduleSegment(
      file,
      startingFrame: clampedFrame,
      frameCount: remaining,
      at: nil,
      completionCallbackType: .dataPlayedBack
    ) { [weak self] _ in
      DispatchQueue.main.async {
        guard let self = self, generation == self.loadGeneration, self.isPlaying else { return }
        self.isPlaying = false
        self.lastKnownPosition = self.durationS
        self.sendEvent("onEnded", [:])
      }
    }
  }

  private func currentPositionSeconds() -> Double {
    guard sampleRate > 0 else { return lastKnownPosition }
    if isPlaying,
       let nodeTime = playerNode.lastRenderTime,
       let playerTime = playerNode.playerTime(forNodeTime: nodeTime),
       playerTime.sampleTime >= 0 {
      let currentFrame = seekFrameOffset + playerTime.sampleTime
      let pos = max(0, min(durationS, Double(currentFrame) / sampleRate))
      lastKnownPosition = pos
      return pos
    }
    return max(0, min(durationS, lastKnownPosition))
  }

  // MARK: - Real-time DSP Controls

  private func applyAllDsp() {
    applySpeedAndPitch()
    applyReverb()
    applyEqualizer()
  }

  private func applySpeedAndPitch() {
    if currentLinked {
      // Natural vinyl / slowed+reverb varispeed: pitch moves smoothly with tempo
      varispeed.rate = currentRate
      timePitch.rate = 1.0
      timePitch.pitch = 0.0
    } else {
      // Independent tempo & semitone pitch control
      varispeed.rate = 1.0
      timePitch.rate = currentRate
      timePitch.pitch = currentSemitones * 100.0
    }
  }

  private func applyReverb() {
    // Map Room Size (0.6s..6.0s) to Apple Hall/Cathedral acoustic space, matching Novcept-PC Hall Reverb
    let bucket: Int
    let factory: AVAudioUnitReverbPreset
    if currentReverbRoom < 1.3 {
      bucket = 0; factory = .mediumRoom
    } else if currentReverbRoom < 2.2 {
      bucket = 1; factory = .largeRoom2
    } else if currentReverbRoom < 3.8 {
      bucket = 2; factory = .largeHall2
    } else {
      bucket = 3; factory = .cathedral
    }

    if loadedReverbBucket != bucket {
      reverb.loadFactoryPreset(factory)
      loadedReverbBucket = bucket
    }

    // Never toggle bypass = true on iOS AVAudioUnitReverb (causes silent reverb when re-enabled mid-playback)
    preDelay.bypass = false
    reverb.bypass = false

    if currentReverbMix <= 0.1 {
      preDelay.wetDryMix = 0
      reverb.wetDryMix = 0
      return
    }

    // PC convolution Hall Reverb has longer tail when Decay is smaller (pow(1 - t, decay))
    let delaySec = TimeInterval(0.022 + (currentReverbRoom - 0.6) * 0.011)
    let fb = max(0.0, min(58.0, (5.2 - currentReverbDecay) * 12.5))
    let lp = max(2400.0, min(11000.0, 9200.0 - currentReverbRoom * 650.0))

    preDelay.delayTime = delaySec
    preDelay.feedback = fb
    preDelay.lowPassCutoff = lp
    preDelay.wetDryMix = min(40.0, currentReverbMix * 0.34)
    reverb.wetDryMix = currentReverbMix
  }

  private func applyEqualizer() {
    eq.bypass = !currentEqEnabled
    for i in 0..<min(10, currentEqGains.count) {
      eq.bands[i].gain = currentEqGains[i]
    }
  }

  // MARK: - File Resolution & Instant Prefetch Cache

  private func stableCacheKey(_ uri: String) -> String {
    var h: UInt64 = 14695981039346656037
    for b in uri.utf8 {
      h ^= UInt64(b)
      h = h &* 1099511628211
    }
    return String(format: "%016llx", h)
  }

  private func streamCacheDir() -> URL {
    let dir = FileManager.default.temporaryDirectory.appendingPathComponent("novcept-stream", isDirectory: true)
    try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
    return dir
  }

  private func cachedFileIfPresent(for uri: String) -> URL? {
    let key = stableCacheKey(uri)
    cacheLock.lock()
    defer { cacheLock.unlock() }
    if let url = cachedStreamFiles[key], FileManager.default.fileExists(atPath: url.path) {
      return url
    }
    let diskUrl = streamCacheDir().appendingPathComponent("\(key).m4a")
    if FileManager.default.fileExists(atPath: diskUrl.path) {
      cachedStreamFiles[key] = diskUrl
      return diskUrl
    }
    return nil
  }

  private func storeCachedFile(key: String, tmpUrl: URL) throws -> URL {
    cacheLock.lock()
    defer { cacheLock.unlock() }
    let dest = streamCacheDir().appendingPathComponent("\(key).m4a")
    if FileManager.default.fileExists(atPath: dest.path) {
      try? FileManager.default.removeItem(at: dest)
    }
    try FileManager.default.moveItem(at: tmpUrl, to: dest)
    cachedStreamFiles[key] = dest
    cachedStreamOrder.removeAll { $0 == key }
    cachedStreamOrder.append(key)
    while cachedStreamOrder.count > 8 {
      let oldest = cachedStreamOrder.removeFirst()
      if let oldUrl = cachedStreamFiles.removeValue(forKey: oldest), oldUrl != dest {
        try? FileManager.default.removeItem(at: oldUrl)
      }
    }
    return dest
  }

  private func extractContentLength(from url: URL) -> Int? {
    guard let items = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems,
          let clenStr = items.first(where: { $0.name == "clen" })?.value,
          let clen = Int(clenStr),
          clen > 0,
          clen < 64 * 1024 * 1024 else {
      return nil
    }
    return clen
  }

  /// Parallel 512KB `&range=start-end` downloader — bypasses YouTube CDN single-GET throttling
  /// (cuts 3.5MB track download from ~14s down to ~0.4s!).
  private func downloadChunked(
    remoteURL: URL,
    clen: Int,
    key: String,
    userAgent: String?,
    trackActive: Bool,
    completion: @escaping (Result<URL, Error>) -> Void
  ) {
    let chunkSize = 512 * 1024
    var ranges: [(Int, Int)] = []
    var offset = 0
    while offset < clen {
      let end = min(clen - 1, offset + chunkSize - 1)
      ranges.append((offset, end))
      offset = end + 1
    }

    let group = DispatchGroup()
    let partsLock = NSLock()
    var parts = Array<Data?>(repeating: nil, count: ranges.count)
    var firstError: Error? = nil
    let sep = remoteURL.absoluteString.contains("?") ? "&" : "?"
    var tasks: [URLSessionDataTask] = []

    for (idx, (start, end)) in ranges.enumerated() {
      guard let chunkURL = URL(string: "\(remoteURL.absoluteString)\(sep)range=\(start)-\(end)") else {
        continue
      }
      var req = URLRequest(url: chunkURL)
      req.timeoutInterval = 15
      if let ua = userAgent, !ua.isEmpty {
        req.setValue(ua, forHTTPHeaderField: "User-Agent")
      }
      group.enter()
      let task = URLSession.shared.dataTask(with: req) { data, resp, err in
        defer { group.leave() }
        if let err = err {
          partsLock.lock()
          if firstError == nil { firstError = err }
          partsLock.unlock()
          return
        }
        let code = (resp as? HTTPURLResponse)?.statusCode ?? 200
        guard (200...299).contains(code), let data = data, !data.isEmpty else {
          partsLock.lock()
          if firstError == nil {
            firstError = NSError(domain: "NovceptAudio", code: code, userInfo: [NSLocalizedDescriptionKey: "Chunk HTTP \(code)"])
          }
          partsLock.unlock()
          return
        }
        partsLock.lock()
        parts[idx] = data
        partsLock.unlock()
      }
      tasks.append(task)
    }

    if trackActive {
      self.activeChunkTasks = tasks
    }
    tasks.forEach { $0.resume() }

    group.notify(queue: DispatchQueue.global(qos: .userInitiated)) { [weak self] in
      guard let self = self else { return }
      if let err = firstError {
        completion(.failure(err))
        return
      }
      let tmpFile = self.streamCacheDir().appendingPathComponent("\(key).\(UUID().uuidString).part")
      do {
        FileManager.default.createFile(atPath: tmpFile.path, contents: nil)
        let handle = try FileHandle(forWritingTo: tmpFile)
        for part in parts {
          guard let data = part else {
            try? handle.close()
            try? FileManager.default.removeItem(at: tmpFile)
            completion(.failure(NSError(domain: "NovceptAudio", code: 3, userInfo: [NSLocalizedDescriptionKey: "Incomplete chunked stream"])))
            return
          }
          handle.write(data)
        }
        try handle.close()
        let dest = try self.storeCachedFile(key: key, tmpUrl: tmpFile)
        completion(.success(dest))
      } catch {
        try? FileManager.default.removeItem(at: tmpFile)
        completion(.failure(error))
      }
    }
  }

  private func startPrefetch(uri: String, userAgent: String?) {
    if uri.hasPrefix("file://") { return }
    if cachedFileIfPresent(for: uri) != nil { return }
    if prefetchUri == uri { return }
    guard let remoteURL = URL(string: uri) else { return }

    prefetchTask?.cancel()
    prefetchUri = uri
    let key = stableCacheKey(uri)

    var bgTask: UIBackgroundTaskIdentifier = .invalid
    bgTask = UIApplication.shared.beginBackgroundTask(withName: "NovceptPrefetch") {
      if bgTask != .invalid {
        UIApplication.shared.endBackgroundTask(bgTask)
        bgTask = .invalid
      }
    }

    let finishBg = {
      DispatchQueue.main.async { [weak self] in
        if self?.prefetchUri == uri { self?.prefetchUri = nil }
        if bgTask != .invalid {
          UIApplication.shared.endBackgroundTask(bgTask)
          bgTask = .invalid
        }
      }
    }

    if let clen = extractContentLength(from: remoteURL) {
      downloadChunked(remoteURL: remoteURL, clen: clen, key: key, userAgent: userAgent, trackActive: false) { _ in
        finishBg()
      }
      return
    }

    var req = URLRequest(url: remoteURL)
    if let ua = userAgent, !ua.isEmpty {
      req.setValue(ua, forHTTPHeaderField: "User-Agent")
    }
    let task = URLSession.shared.downloadTask(with: req) { [weak self] tmpUrl, _, err in
      defer { finishBg() }
      guard err == nil, let tmpUrl = tmpUrl, let self = self else { return }
      _ = try? self.storeCachedFile(key: key, tmpUrl: tmpUrl)
    }
    prefetchTask = task
    task.resume()
  }

  private func resolveToLocalFile(uri: String, userAgent: String?, completion: @escaping (Result<URL, Error>) -> Void) {
    if uri.hasPrefix("file://"), let url = URL(string: uri) {
      completion(.success(url))
      return
    }
    if let cached = cachedFileIfPresent(for: uri) {
      completion(.success(cached))
      return
    }
    guard let remoteURL = URL(string: uri) else {
      completion(.failure(NSError(domain: "NovceptAudio", code: 1, userInfo: [NSLocalizedDescriptionKey: "Invalid audio URI"])))
      return
    }

    let key = stableCacheKey(uri)

    var bgTask: UIBackgroundTaskIdentifier = .invalid
    bgTask = UIApplication.shared.beginBackgroundTask(withName: "NovceptStreamDownload") {
      if bgTask != .invalid {
        UIApplication.shared.endBackgroundTask(bgTask)
        bgTask = .invalid
      }
    }

    let finishBg = {
      DispatchQueue.main.async {
        if bgTask != .invalid {
          UIApplication.shared.endBackgroundTask(bgTask)
          bgTask = .invalid
        }
      }
    }

    if let clen = extractContentLength(from: remoteURL) {
      downloadChunked(remoteURL: remoteURL, clen: clen, key: key, userAgent: userAgent, trackActive: true) { result in
        finishBg()
        completion(result)
      }
      return
    }

    var req = URLRequest(url: remoteURL)
    if let ua = userAgent, !ua.isEmpty {
      req.setValue(ua, forHTTPHeaderField: "User-Agent")
    }

    let task = URLSession.shared.downloadTask(with: req) { [weak self] tmpUrl, _, err in
      defer { finishBg() }
      if let err = err {
        completion(.failure(err))
        return
      }
      guard let tmpUrl = tmpUrl, let self = self else {
        completion(.failure(NSError(domain: "NovceptAudio", code: 2, userInfo: [NSLocalizedDescriptionKey: "Empty audio download"])))
        return
      }
      do {
        let dest = try self.storeCachedFile(key: key, tmpUrl: tmpUrl)
        completion(.success(dest))
      } catch {
        completion(.failure(error))
      }
    }
    activeDownloadTask = task
    task.resume()
  }

  // MARK: - Timer & Lock Screen

  private func startTimer() {
    timer?.invalidate()
    timer = Timer.scheduledTimer(withTimeInterval: 0.25, repeats: true) { [weak self] _ in
      self?.emitStatus()
    }
  }

  private func stopTimer() {
    timer?.invalidate()
    timer = nil
  }

  private func emitStatus() {
    sendEvent("onStatus", [
      "position": currentPositionSeconds(),
      "duration": durationS,
      "playing": isPlaying,
      "buffering": isBuffering,
    ])
  }

  private func loadArtworkAsync(_ urlStr: String?) {
    nowPlayingArtwork = nil
    guard let s = urlStr, let url = URL(string: s) else { return }
    URLSession.shared.dataTask(with: url) { [weak self] data, _, _ in
      guard let data = data, let img = UIImage(data: data) else { return }
      let art = MPMediaItemArtwork(boundsSize: img.size) { _ in img }
      DispatchQueue.main.async {
        self?.nowPlayingArtwork = art
        self?.updateNowPlayingInfo()
      }
    }.resume()
  }

  private func updateNowPlayingInfo() {
    var info: [String: Any] = [
      MPMediaItemPropertyTitle: nowPlayingTitle,
      MPMediaItemPropertyArtist: nowPlayingArtist,
      MPMediaItemPropertyAlbumTitle: nowPlayingAlbum,
      MPMediaItemPropertyPlaybackDuration: durationS,
      MPNowPlayingInfoPropertyElapsedPlaybackTime: currentPositionSeconds(),
      MPNowPlayingInfoPropertyPlaybackRate: isPlaying ? Double(currentRate) : 0.0,
      MPNowPlayingInfoPropertyDefaultPlaybackRate: 1.0,
      MPNowPlayingInfoPropertyIsLiveStream: false,
    ]
    if let art = nowPlayingArtwork {
      info[MPMediaItemPropertyArtwork] = art
    }
    let center = MPNowPlayingInfoCenter.default()
    center.nowPlayingInfo = info
    center.playbackState = isPlaying ? .playing : .paused

    let cmd = MPRemoteCommandCenter.shared()
    cmd.playCommand.isEnabled = true
    cmd.pauseCommand.isEnabled = true
    cmd.togglePlayPauseCommand.isEnabled = true
    cmd.nextTrackCommand.isEnabled = true
    cmd.previousTrackCommand.isEnabled = true
    cmd.changePlaybackPositionCommand.isEnabled = durationS > 1.0
  }

  private func setupRemoteCommands() {
    let center = MPRemoteCommandCenter.shared()
    center.playCommand.isEnabled = true
    center.pauseCommand.isEnabled = true
    center.togglePlayPauseCommand.isEnabled = true
    center.nextTrackCommand.isEnabled = true
    center.previousTrackCommand.isEnabled = true
    center.changePlaybackPositionCommand.isEnabled = true

    center.playCommand.addTarget { [weak self] _ in
      self?.sendEvent("onRemoteCommand", ["command": "play"])
      return .success
    }
    center.pauseCommand.addTarget { [weak self] _ in
      self?.sendEvent("onRemoteCommand", ["command": "pause"])
      return .success
    }
    center.togglePlayPauseCommand.addTarget { [weak self] _ in
      self?.sendEvent("onRemoteCommand", ["command": "toggle"])
      return .success
    }
    center.nextTrackCommand.addTarget { [weak self] _ in
      self?.sendEvent("onRemoteCommand", ["command": "next"])
      return .success
    }
    center.previousTrackCommand.addTarget { [weak self] _ in
      self?.sendEvent("onRemoteCommand", ["command": "prev"])
      return .success
    }
    center.changePlaybackPositionCommand.addTarget { [weak self] event in
      guard let ev = event as? MPChangePlaybackPositionCommandEvent else { return .commandFailed }
      self?.sendEvent("onRemoteCommand", ["command": "seek", "position": ev.positionTime])
      return .success
    }
  }

  private func setupAudioNotifications() {
    interruptionObserver = NotificationCenter.default.addObserver(
      forName: AVAudioSession.interruptionNotification,
      object: nil,
      queue: .main
    ) { [weak self] note in
      guard let self = self,
            let info = note.userInfo,
            let typeVal = info[AVAudioSessionInterruptionTypeKey] as? UInt,
            let type = AVAudioSession.InterruptionType(rawValue: typeVal) else { return }
      if type == .began {
        self.lastKnownPosition = self.currentPositionSeconds()
        self.playerNode.pause()
        self.isPlaying = false
        self.updateNowPlayingInfo()
        self.emitStatus()
      } else if type == .ended,
                let optVal = info[AVAudioSessionInterruptionOptionKey] as? UInt,
                AVAudioSession.InterruptionOptions(rawValue: optVal).contains(.shouldResume) {
        try? self.engine.start()
        self.playerNode.play()
        self.isPlaying = true
        self.updateNowPlayingInfo()
        self.emitStatus()
      }
    }

    routeChangeObserver = NotificationCenter.default.addObserver(
      forName: AVAudioSession.routeChangeNotification,
      object: nil,
      queue: .main
    ) { [weak self] note in
      guard let self = self,
            let info = note.userInfo,
            let reasonVal = info[AVAudioSessionRouteChangeReasonKey] as? UInt,
            let reason = AVAudioSession.RouteChangeReason(rawValue: reasonVal),
            reason == .oldDeviceUnavailable,
            self.isPlaying else { return }
      self.lastKnownPosition = self.currentPositionSeconds()
      self.playerNode.pause()
      self.isPlaying = false
      self.updateNowPlayingInfo()
      self.emitStatus()
    }
  }
}
