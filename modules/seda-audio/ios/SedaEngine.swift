import AVFoundation
import MediaPlayer
import UIKit

/// AVAudioEngine player: file -> time pitch (speed, pitch) -> reverb -> output.
/// Owns the audio session, the lock screen ("now playing") and remote commands.
/// Everything here runs on the main thread.
final class SedaEngine: NSObject {
  typealias Emit = (String, [String: Any?]) -> Void

  private let emit: Emit
  private let engine = AVAudioEngine()
  private let player = AVAudioPlayerNode()
  private let timePitch = AVAudioUnitTimePitch()
  private let reverb = AVAudioUnitReverb()

  private var file: AVAudioFile?
  private var connectedFormat: AVAudioFormat?
  private var sampleRate: Double = 44_100
  private var segmentStart: AVAudioFramePosition = 0
  private var segmentToken = 0
  private var pausedAt: Double = 0
  private var timer: Timer?
  private var resumeAfterInterruption = false

  private var rate: Float = 1
  private var reverbMix: Float = 0
  private var nowPlaying: [String: Any] = [:]
  private var artworkTask: Task<Void, Never>?

  /// bumps with every load, so JS can drop events of a track it already left
  private(set) var generation = 0
  private(set) var isPlaying = false

  init(emit: @escaping Emit) {
    self.emit = emit
    super.init()
    engine.attach(player)
    engine.attach(timePitch)
    engine.attach(reverb)
    reverb.loadFactoryPreset(.largeHall)
    reverb.wetDryMix = 0
    setupSession()
    setupRemoteCommands()
    NotificationCenter.default.addObserver(
      self, selector: #selector(configurationChanged(_:)),
      name: .AVAudioEngineConfigurationChange, object: engine)
  }

  // MARK: - transport

  var duration: Double {
    guard let file else { return 0 }
    return Double(file.length) / sampleRate
  }

  var position: Double {
    guard isPlaying,
      let nodeTime = player.lastRenderTime, nodeTime.isSampleTimeValid,
      let playerTime = player.playerTime(forNodeTime: nodeTime)
    else { return pausedAt }
    let seconds = Double(segmentStart + playerTime.sampleTime) / sampleRate
    return max(0, min(duration, seconds))
  }

  func load(file url: URL, startAt: Double, autoplay: Bool) throws -> Double {
    let next = try AVAudioFile(forReading: url)
    stopTimer()
    generation += 1
    segmentToken += 1
    player.stop()
    isPlaying = false
    file = next
    sampleRate = next.processingFormat.sampleRate
    connect(format: next.processingFormat)
    pausedAt = max(0, min(startAt, duration))
    schedule(from: pausedAt)
    if autoplay { play() } else { publishState() }
    updateNowPlayingPlayback()
    return duration
  }

  func play() {
    guard file != nil else { return }
    activateSession()
    if !engine.isRunning {
      do {
        try engine.start()
      } catch {
        emit("onError", ["message": "audio engine: \(error.localizedDescription)"])
        return
      }
    }
    player.play()
    isPlaying = true
    startTimer()
    publishState()
    updateNowPlayingPlayback()
  }

  func pause() {
    guard isPlaying else { return }
    pausedAt = position
    player.pause()
    isPlaying = false
    stopTimer()
    publishState()
    updateNowPlayingPlayback()
  }

  func toggle() {
    isPlaying ? pause() : play()
  }

  func seek(to seconds: Double) {
    guard file != nil else { return }
    let wasPlaying = isPlaying
    let target = max(0, min(seconds, duration))
    pausedAt = target
    isPlaying = false
    schedule(from: target)
    if wasPlaying {
      player.play()
      isPlaying = true
    }
    publishState()
    updateNowPlayingPlayback()
  }

  func stop() {
    stopTimer()
    segmentToken += 1
    player.stop()
    isPlaying = false
    file = nil
    pausedAt = 0
    publishState()
    MPNowPlayingInfoCenter.default().nowPlayingInfo = nil
  }

  // MARK: - effects

  /// playback speed; the pitch is set separately (JS links them for "slowed")
  func setRate(_ value: Float) {
    rate = max(0.25, min(value, 4))
    timePitch.rate = rate
    updateNowPlayingPlayback()
  }

  /// pitch shift in cents (100 = one semitone)
  func setPitch(_ cents: Float) {
    timePitch.pitch = max(-2400, min(cents, 2400))
  }

  /// mix 0...100 (dry...wet); preset is an AVAudioUnitReverbPreset raw value
  func setReverb(mix: Float, preset: Int) {
    if let value = AVAudioUnitReverbPreset(rawValue: preset) {
      reverb.loadFactoryPreset(value)
    }
    reverbMix = max(0, min(mix, 100))
    reverb.wetDryMix = reverbMix
  }

  // MARK: - lock screen

  func setNowPlaying(title: String, artist: String, album: String?, artworkUrl: String?) {
    var info: [String: Any] = [
      MPMediaItemPropertyTitle: title,
      MPMediaItemPropertyArtist: artist,
    ]
    if let album, !album.isEmpty { info[MPMediaItemPropertyAlbumTitle] = album }
    nowPlaying = info
    updateNowPlayingPlayback()

    artworkTask?.cancel()
    guard let artworkUrl, let url = URL(string: artworkUrl) else { return }
    artworkTask = Task { [weak self] in
      guard let (data, _) = try? await URLSession.shared.data(from: url),
        let image = UIImage(data: data), !Task.isCancelled
      else { return }
      await MainActor.run {
        guard let self, self.nowPlaying[MPMediaItemPropertyTitle] as? String == title else { return }
        self.nowPlaying[MPMediaItemPropertyArtwork] = MPMediaItemArtwork(boundsSize: image.size) { _ in image }
        self.updateNowPlayingPlayback()
      }
    }
  }

  private func updateNowPlayingPlayback() {
    guard !nowPlaying.isEmpty else { return }
    var info = nowPlaying
    info[MPMediaItemPropertyPlaybackDuration] = duration
    info[MPNowPlayingInfoPropertyElapsedPlaybackTime] = position
    info[MPNowPlayingInfoPropertyPlaybackRate] = isPlaying ? Double(rate) : 0.0
    info[MPNowPlayingInfoPropertyDefaultPlaybackRate] = 1.0
    MPNowPlayingInfoCenter.default().nowPlayingInfo = info
  }

  // MARK: - internals

  private func connect(format: AVAudioFormat) {
    if let connectedFormat, connectedFormat == format { return }
    let wasRunning = engine.isRunning
    if wasRunning { engine.stop() }
    engine.disconnectNodeOutput(player)
    engine.disconnectNodeOutput(timePitch)
    engine.disconnectNodeOutput(reverb)
    engine.connect(player, to: timePitch, format: format)
    engine.connect(timePitch, to: reverb, format: format)
    engine.connect(reverb, to: engine.mainMixerNode, format: format)
    connectedFormat = format
    engine.prepare()
  }

  private func schedule(from seconds: Double) {
    guard let file else { return }
    segmentToken += 1
    let token = segmentToken
    // stopping fires the old segment's completion; its token no longer matches
    player.stop()
    let start = AVAudioFramePosition(seconds * sampleRate)
    segmentStart = max(0, min(start, file.length))
    let remaining = file.length - segmentStart
    guard remaining > 0 else { return }
    player.scheduleSegment(
      file, startingFrame: segmentStart, frameCount: AVAudioFrameCount(remaining), at: nil,
      completionCallbackType: .dataPlayedBack
    ) { [weak self] _ in
      DispatchQueue.main.async { self?.segmentFinished(token) }
    }
  }

  private func segmentFinished(_ token: Int) {
    guard token == segmentToken, isPlaying else { return }
    isPlaying = false
    pausedAt = duration
    stopTimer()
    publishState()
    emit("onEnded", ["generation": generation])
  }

  private func publishState() {
    emit("onState", [
      "position": position,
      "duration": duration,
      "playing": isPlaying,
      "generation": generation,
    ])
  }

  private func startTimer() {
    stopTimer()
    let timer = Timer(timeInterval: 0.25, repeats: true) { [weak self] _ in
      self?.publishState()
    }
    RunLoop.main.add(timer, forMode: .common)
    self.timer = timer
  }

  private func stopTimer() {
    timer?.invalidate()
    timer = nil
  }

  private func setupSession() {
    let session = AVAudioSession.sharedInstance()
    try? session.setCategory(.playback, mode: .default, options: [])
    NotificationCenter.default.addObserver(
      self, selector: #selector(interrupted(_:)),
      name: AVAudioSession.interruptionNotification, object: session)
    NotificationCenter.default.addObserver(
      self, selector: #selector(routeChanged(_:)),
      name: AVAudioSession.routeChangeNotification, object: session)
  }

  private func activateSession() {
    try? AVAudioSession.sharedInstance().setActive(true)
  }

  private func setupRemoteCommands() {
    let center = MPRemoteCommandCenter.shared()
    center.playCommand.addTarget { [weak self] _ in
      self?.play()
      return .success
    }
    center.pauseCommand.addTarget { [weak self] _ in
      self?.pause()
      return .success
    }
    center.togglePlayPauseCommand.addTarget { [weak self] _ in
      self?.toggle()
      return .success
    }
    center.nextTrackCommand.addTarget { [weak self] _ in
      self?.emit("onRemote", ["action": "next"])
      return .success
    }
    center.previousTrackCommand.addTarget { [weak self] _ in
      self?.emit("onRemote", ["action": "previous"])
      return .success
    }
    center.changePlaybackPositionCommand.addTarget { [weak self] event in
      guard let event = event as? MPChangePlaybackPositionCommandEvent else { return .commandFailed }
      self?.seek(to: event.positionTime)
      return .success
    }
  }

  // phone calls, siri, other apps taking the audio
  @objc private func interrupted(_ note: Notification) {
    guard let info = note.userInfo,
      let raw = info[AVAudioSessionInterruptionTypeKey] as? UInt,
      let type = AVAudioSession.InterruptionType(rawValue: raw)
    else { return }
    DispatchQueue.main.async {
      switch type {
      case .began:
        self.resumeAfterInterruption = self.isPlaying
        if self.isPlaying { self.pause() }
      case .ended:
        let options = AVAudioSession.InterruptionOptions(
          rawValue: (info[AVAudioSessionInterruptionOptionKey] as? UInt) ?? 0)
        if options.contains(.shouldResume) && self.resumeAfterInterruption { self.play() }
        self.resumeAfterInterruption = false
      @unknown default:
        break
      }
    }
  }

  // headphones unplugged / bluetooth gone: pause like every music app
  @objc private func routeChanged(_ note: Notification) {
    guard let raw = note.userInfo?[AVAudioSessionRouteChangeReasonKey] as? UInt,
      let reason = AVAudioSession.RouteChangeReason(rawValue: raw),
      reason == .oldDeviceUnavailable
    else { return }
    DispatchQueue.main.async { self.pause() }
  }

  // the output changed under the engine (sample rate, device): pick up where we were
  @objc private func configurationChanged(_ note: Notification) {
    DispatchQueue.main.async {
      let resumeAt = self.position
      let wasPlaying = self.isPlaying
      self.isPlaying = false
      self.connectedFormat = nil
      if let format = self.file?.processingFormat { self.connect(format: format) }
      self.pausedAt = resumeAt
      self.schedule(from: resumeAt)
      if wasPlaying { self.play() }
    }
  }
}
