import AVFoundation
import MediaPlayer
import UIKit

/// one side of the two-deck player: a node and the file it plays
private final class Deck {
  let node = AVAudioPlayerNode()
  var file: AVAudioFile?
  var connectedFormat: AVAudioFormat?
  var sampleRate: Double = 44_100
  var segmentStart: AVAudioFramePosition = 0
  var token = 0

  var duration: Double {
    guard let file else { return 0 }
    return Double(file.length) / sampleRate
  }
}

/// AVAudioEngine player:
///   deck A ┐
///          ├ mixer -> time pitch (speed, pitch) -> eq (10 bands) -> reverb -> output
///   deck B ┘
/// two decks let one song blend into the next (crossfade). owns the audio session,
/// the lock screen and the remote commands. everything runs on the main thread.
final class EchoEngine: NSObject {
  typealias Emit = (String, [String: Any?]) -> Void

  static let eqFrequencies: [Float] = [32, 64, 125, 250, 500, 1000, 2000, 4000, 8000, 16000]

  private let emit: Emit
  private let engine = AVAudioEngine()
  private let decks = [Deck(), Deck()]
  private let mixer = AVAudioMixerNode()
  private let timePitch = AVAudioUnitTimePitch()
  private let eq = AVAudioUnitEQ(numberOfBands: 10)
  private let reverb = AVAudioUnitReverb()

  private var active = 0
  private var pausedAt: Double = 0
  private var timer: Timer?
  private var fadeTimer: Timer?
  private var resumeAfterInterruption = false

  private var rate: Float = 1
  private var nowPlaying: [String: Any] = [:]
  private var artworkTask: Task<Void, Never>?

  /// bumps with every load / crossfade, so JS can drop events of a track it left
  private(set) var generation = 0
  private(set) var isPlaying = false

  private var deck: Deck { decks[active] }

  init(emit: @escaping Emit) {
    self.emit = emit
    super.init()
    for deck in decks { engine.attach(deck.node) }
    engine.attach(mixer)
    engine.attach(timePitch)
    engine.attach(eq)
    engine.attach(reverb)

    for (index, band) in eq.bands.enumerated() {
      band.filterType = index == 0 ? .lowShelf : (index == eq.bands.count - 1 ? .highShelf : .parametric)
      band.frequency = EchoEngine.eqFrequencies[index]
      band.bandwidth = 1.0
      band.gain = 0
      band.bypass = true
    }
    reverb.loadFactoryPreset(.largeHall)
    reverb.wetDryMix = 0

    let format = AVAudioFormat(standardFormatWithSampleRate: 44_100, channels: 2)
    engine.connect(mixer, to: timePitch, format: format)
    engine.connect(timePitch, to: eq, format: format)
    engine.connect(eq, to: reverb, format: format)
    engine.connect(reverb, to: engine.mainMixerNode, format: format)

    setupSession()
    setupRemoteCommands()
    NotificationCenter.default.addObserver(
      self, selector: #selector(configurationChanged(_:)),
      name: .AVAudioEngineConfigurationChange, object: engine)
  }

  // MARK: - transport

  var duration: Double { deck.duration }

  var position: Double {
    let deck = self.deck
    guard isPlaying,
      let nodeTime = deck.node.lastRenderTime, nodeTime.isSampleTimeValid,
      let playerTime = deck.node.playerTime(forNodeTime: nodeTime)
    else { return pausedAt }
    let seconds = Double(deck.segmentStart + playerTime.sampleTime) / deck.sampleRate
    return max(0, min(deck.duration, seconds))
  }

  func load(file url: URL, startAt: Double, autoplay: Bool) throws -> Double {
    let next = try AVAudioFile(forReading: url)
    stopFade()
    stopTimer()
    generation += 1
    let other = decks[1 - active]
    other.token += 1
    other.node.stop()
    other.file = nil
    deck.node.volume = 1
    isPlaying = false
    attach(next, to: active)
    pausedAt = max(0, min(startAt, deck.duration))
    schedule(deckIndex: active, from: pausedAt)
    if autoplay { play() } else { publishState() }
    updateNowPlayingPlayback()
    return deck.duration
  }

  /// the next song starts under the current one and takes over within `seconds`
  func crossfade(to url: URL, seconds: Double) throws -> Double {
    let next = try AVAudioFile(forReading: url)
    guard isPlaying, deck.file != nil else { return try load(file: url, startAt: 0, autoplay: true) }
    stopFade()
    let from = active
    let to = 1 - active
    attach(next, to: to)
    schedule(deckIndex: to, from: 0)
    let incoming = decks[to]
    let outgoing = decks[from]
    incoming.node.volume = 0
    incoming.node.play()
    active = to
    generation += 1
    pausedAt = 0
    publishState()
    updateNowPlayingPlayback()

    let started = Date()
    let length = max(0.2, seconds)
    let fade = Timer(timeInterval: 0.03, repeats: true) { [weak self] timer in
      guard let self else { return timer.invalidate() }
      let t = Float(min(1, Date().timeIntervalSince(started) / length))
      // equal power: no dip in loudness halfway through
      incoming.node.volume = sin(t * .pi / 2)
      outgoing.node.volume = cos(t * .pi / 2)
      if t >= 1 {
        timer.invalidate()
        self.fadeTimer = nil
        outgoing.token += 1
        outgoing.node.stop()
        outgoing.node.volume = 1
        outgoing.file = nil
      }
    }
    RunLoop.main.add(fade, forMode: .common)
    fadeTimer = fade
    return incoming.duration
  }

  func play() {
    guard deck.file != nil else { return }
    activateSession()
    if !engine.isRunning {
      do {
        try engine.start()
      } catch {
        emit("onError", ["message": "audio engine: \(error.localizedDescription)"])
        return
      }
    }
    deck.node.play()
    isPlaying = true
    startTimer()
    publishState()
    updateNowPlayingPlayback()
  }

  func pause() {
    guard isPlaying else { return }
    pausedAt = position
    finishFadeNow()
    deck.node.pause()
    isPlaying = false
    stopTimer()
    publishState()
    updateNowPlayingPlayback()
  }

  func toggle() {
    isPlaying ? pause() : play()
  }

  func seek(to seconds: Double) {
    guard deck.file != nil else { return }
    finishFadeNow()
    let wasPlaying = isPlaying
    let target = max(0, min(seconds, deck.duration))
    pausedAt = target
    isPlaying = false
    schedule(deckIndex: active, from: target)
    if wasPlaying {
      deck.node.play()
      isPlaying = true
    }
    publishState()
    updateNowPlayingPlayback()
  }

  func stop() {
    stopFade()
    stopTimer()
    for deck in decks {
      deck.token += 1
      deck.node.stop()
      deck.file = nil
    }
    isPlaying = false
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
    reverb.wetDryMix = max(0, min(mix, 100))
  }

  /// gains in dB for the 10 bands of eqFrequencies
  func setEqualizer(enabled: Bool, gains: [Float]) {
    for (index, band) in eq.bands.enumerated() {
      band.gain = index < gains.count ? max(-12, min(gains[index], 12)) : 0
      band.bypass = !enabled
    }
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

  private func attach(_ file: AVAudioFile, to index: Int) {
    let deck = decks[index]
    deck.token += 1
    deck.node.stop()
    deck.file = file
    deck.sampleRate = file.processingFormat.sampleRate
    let format = file.processingFormat
    if deck.connectedFormat == nil || deck.connectedFormat != format {
      engine.disconnectNodeOutput(deck.node)
      engine.connect(deck.node, to: mixer, fromBus: 0, toBus: index, format: format)
      deck.connectedFormat = format
    }
  }

  private func schedule(deckIndex index: Int, from seconds: Double) {
    let deck = decks[index]
    guard let file = deck.file else { return }
    deck.token += 1
    let token = deck.token
    // stopping fires the old segment's completion; its token no longer matches
    deck.node.stop()
    let start = AVAudioFramePosition(seconds * deck.sampleRate)
    deck.segmentStart = max(0, min(start, file.length))
    let remaining = file.length - deck.segmentStart
    guard remaining > 0 else { return }
    deck.node.scheduleSegment(
      file, startingFrame: deck.segmentStart, frameCount: AVAudioFrameCount(remaining), at: nil,
      completionCallbackType: .dataPlayedBack
    ) { [weak self] _ in
      DispatchQueue.main.async { self?.segmentFinished(deck: index, token: token) }
    }
  }

  private func segmentFinished(deck index: Int, token: Int) {
    guard index == active, token == decks[index].token, isPlaying else { return }
    isPlaying = false
    pausedAt = duration
    stopTimer()
    publishState()
    emit("onEnded", ["generation": generation])
  }

  private func stopFade() {
    fadeTimer?.invalidate()
    fadeTimer = nil
  }

  /// cut a running crossfade short: the incoming song keeps going at full volume
  private func finishFadeNow() {
    guard fadeTimer != nil else { return }
    stopFade()
    let outgoing = decks[1 - active]
    outgoing.token += 1
    outgoing.node.stop()
    outgoing.node.volume = 1
    outgoing.file = nil
    deck.node.volume = 1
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
      self.finishFadeNow()
      self.isPlaying = false
      for deck in self.decks { deck.connectedFormat = nil }
      if let file = self.deck.file { self.attach(file, to: self.active) }
      self.pausedAt = resumeAt
      self.schedule(deckIndex: self.active, from: resumeAt)
      if wasPlaying { self.play() }
    }
  }
}
