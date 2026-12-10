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
  private var tempFileURL: URL?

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
        self.setupRemoteCommands()
        self.setupAudioNotifications()
      }
    }

    OnDestroy {
      DispatchQueue.main.async {
        self.stopTimer()
        self.activeDownloadTask?.cancel()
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

  // MARK: - File Resolution

  private func resolveToLocalFile(uri: String, userAgent: String?, completion: @escaping (Result<URL, Error>) -> Void) {
    if uri.hasPrefix("file://"), let url = URL(string: uri) {
      completion(.success(url))
      return
    }
    guard let remoteURL = URL(string: uri) else {
      completion(.failure(NSError(domain: "NovceptAudio", code: 1, userInfo: [NSLocalizedDescriptionKey: "Invalid audio URI"])))
      return
    }

    var req = URLRequest(url: remoteURL)
    if let ua = userAgent, !ua.isEmpty {
      req.setValue(ua, forHTTPHeaderField: "User-Agent")
    }

    let task = URLSession.shared.downloadTask(with: req) { [weak self] tmpUrl, _, err in
      if let err = err {
        completion(.failure(err))
        return
      }
      guard let tmpUrl = tmpUrl else {
        completion(.failure(NSError(domain: "NovceptAudio", code: 2, userInfo: [NSLocalizedDescriptionKey: "Empty audio download"])))
        return
      }
      let destDir = FileManager.default.temporaryDirectory.appendingPathComponent("novcept-stream", isDirectory: true)
      try? FileManager.default.createDirectory(at: destDir, withIntermediateDirectories: true)
      let dest = destDir.appendingPathComponent("\(UUID().uuidString).m4a")
      do {
        if let prev = self?.tempFileURL { try? FileManager.default.removeItem(at: prev) }
        try FileManager.default.moveItem(at: tmpUrl, to: dest)
        self?.tempFileURL = dest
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
    ]
    if let art = nowPlayingArtwork {
      info[MPMediaItemPropertyArtwork] = art
    }
    MPNowPlayingInfoCenter.default().nowPlayingInfo = info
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
