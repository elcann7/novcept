package expo.modules.novceptaudio

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.media.MediaMetadata
import android.media.MediaPlayer
import android.media.PlaybackParams
import android.media.audiofx.EnvironmentalReverb
import android.media.audiofx.Equalizer
import android.media.audiofx.PresetReverb
import android.media.session.MediaSession
import android.media.session.PlaybackState
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import androidx.core.content.FileProvider
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.io.RandomAccessFile
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.CopyOnWriteArrayList
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicInteger
import java.util.concurrent.atomic.AtomicReference
import kotlin.math.abs
import kotlin.math.pow
import kotlin.math.roundToInt

class NovceptAudioModule : Module() {
  private val mainHandler = Handler(Looper.getMainLooper())
  private val ioExecutor = Executors.newCachedThreadPool()
  private val chunkExecutor = Executors.newFixedThreadPool(6)
  private val activeChunkConnections = CopyOnWriteArrayList<HttpURLConnection>()
  private val loadGeneration = AtomicInteger(0)
  private val playerLock = Any()
  private val cacheLock = Any()

  private var mediaPlayer: MediaPlayer? = null
  private var equalizer: Equalizer? = null
  private var envReverb: EnvironmentalReverb? = null
  private var presetReverb: PresetReverb? = null
  private var mediaSession: MediaSession? = null
  private var audioFocusRequest: AudioFocusRequest? = null
  private var noisyReceiverRegistered = false

  private var isPrepared = false
  private var isPlaying = false
  private var isBuffering = false
  private var durationS: Double = 0.0
  private var lastKnownPositionS: Double = 0.0

  private var currentVolume: Float = 1.0f
  private var currentRate: Float = 1.0f
  private var currentLinked: Boolean = true
  private var currentSemitones: Float = 0.0f
  private var currentReverbMix: Float = 0.0f
  private var currentReverbRoom: Float = 3.2f
  private var currentReverbDecay: Float = 2.4f
  private var currentEqEnabled: Boolean = false
  private var currentEqGains: FloatArray = FloatArray(10) { 0f }

  private var nowPlayingTitle: String = ""
  private var nowPlayingArtist: String = ""
  private var nowPlayingAlbum: String = ""
  private var nowPlayingArtwork: Bitmap? = null
  private val cachedStreamOrder = ArrayDeque<String>()
  @Volatile private var prefetchingKey: String? = null
  @Volatile private var apkDownloadCancelled = false
  @Volatile private var activeApkConnection: HttpURLConnection? = null

  private val eqFreqsHz = floatArrayOf(32f, 64f, 125f, 250f, 500f, 1000f, 2000f, 4000f, 8000f, 16000f)

  private val becomingNoisyReceiver = object : BroadcastReceiver() {
    override fun onReceive(context: Context?, intent: Intent?) {
      if (intent?.action == AudioManager.ACTION_AUDIO_BECOMING_NOISY && isPlaying) {
        mainHandler.post {
          pauseInternal()
          sendEvent("onRemoteCommand", mapOf("command" to "pause"))
        }
      }
    }
  }

  private val statusRunnable = object : Runnable {
    override fun run() {
      emitStatus()
      if (isPlaying || isBuffering) {
        mainHandler.postDelayed(this, 250L)
      }
    }
  }

  private val audioFocusChangeListener = AudioManager.OnAudioFocusChangeListener { focusChange ->
    when (focusChange) {
      AudioManager.AUDIOFOCUS_LOSS, AudioManager.AUDIOFOCUS_LOSS_TRANSIENT -> {
        mainHandler.post {
          if (isPlaying) {
            pauseInternal()
            sendEvent("onRemoteCommand", mapOf("command" to "pause"))
          }
        }
      }
      AudioManager.AUDIOFOCUS_LOSS_TRANSIENT_CAN_DUCK -> {
        synchronized(playerLock) {
          val duck = (currentVolume * 0.3f).coerceIn(0f, 1f)
          runCatching { mediaPlayer?.setVolume(duck, duck) }
        }
      }
      AudioManager.AUDIOFOCUS_GAIN -> {
        synchronized(playerLock) {
          runCatching { mediaPlayer?.setVolume(currentVolume, currentVolume) }
        }
      }
    }
  }

  override fun definition() = ModuleDefinition {
    Name("NovceptAudio")

    Events("onStatus", "onEnded", "onRemoteCommand", "onUpdateProgress")

    OnCreate {
      mainHandler.post {
        setupMediaSession()
        registerNoisyReceiver()
      }
    }

    OnDestroy {
      cancelActiveChunks()
      runCatching { chunkExecutor.shutdownNow() }
      mainHandler.post {
        stopTimer()
        releasePlayer()
        abandonAudioFocus()
        unregisterNoisyReceiver()
        appContext.reactContext?.let { NovceptPlaybackService.stopService(it) }
        NovceptPlaybackService.commandHandler = null
        NovceptPlaybackService.sessionToken = null
        runCatching {
          mediaSession?.isActive = false
          mediaSession?.release()
        }
        mediaSession = null
      }
    }

    AsyncFunction("load") { uri: String, startAt: Double, autoplay: Boolean, title: String, artist: String, album: String, artworkUrl: String?, userAgent: String? ->
      val gen = loadGeneration.incrementAndGet()
      cancelActiveChunks()
      nowPlayingTitle = title
      nowPlayingArtist = artist
      nowPlayingAlbum = album
      nowPlayingArtwork = null
      loadArtworkAsync(artworkUrl, gen)
      isBuffering = true
      isPlaying = false
      isPrepared = false
      lastKnownPositionS = 0.0
      mainHandler.post { emitStatus() }

      val ctx = appContext.reactContext ?: throw IllegalStateException("React context unavailable")
      val isRemote = uri.startsWith("http://", ignoreCase = true) || uri.startsWith("https://", ignoreCase = true)

      // Download remote YouTube streams via parallel 512 KB &range= chunks (same fast path as iOS Swift):
      // bypasses single-stream CDN throttling AND avoids Android MediaPlayer dropping User-Agent across 302 redirects!
      val localFile: File? = if (isRemote) {
        try {
          resolveToLocalFile(ctx, uri, userAgent, gen)
        } catch (_: Exception) {
          if (gen != loadGeneration.get()) return@AsyncFunction -1.0
          null
        }
      } else null

      if (gen != loadGeneration.get()) {
        return@AsyncFunction -1.0
      }

      val nextPlayer = MediaPlayer()
      nextPlayer.setAudioAttributes(
        AudioAttributes.Builder()
          .setUsage(AudioAttributes.USAGE_MEDIA)
          .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
          .build()
      )
      runCatching { nextPlayer.setWakeMode(ctx, PowerManager.PARTIAL_WAKE_LOCK) }

      try {
        if (localFile != null) {
          nextPlayer.setDataSource(localFile.absolutePath)
        } else if (isRemote) {
          val headers = mutableMapOf<String, String>()
          if (!userAgent.isNullOrBlank()) {
            headers["User-Agent"] = userAgent
          }
          nextPlayer.setDataSource(ctx, Uri.parse(uri), headers)
        } else if (uri.startsWith("file://", ignoreCase = true)) {
          nextPlayer.setDataSource(ctx, Uri.parse(uri))
        } else {
          nextPlayer.setDataSource(uri)
        }
        nextPlayer.prepare()
      } catch (e: Exception) {
        runCatching { nextPlayer.release() }
        if (gen == loadGeneration.get()) {
          isBuffering = false
          mainHandler.post { emitStatus() }
        }
        throw e
      }

      if (gen != loadGeneration.get()) {
        runCatching { nextPlayer.release() }
        return@AsyncFunction -1.0
      }

      val durSec = (nextPlayer.duration.coerceAtLeast(0)) / 1000.0
      val clampedStartMs = (startAt.coerceIn(0.0, (durSec - 0.5).coerceAtLeast(0.0)) * 1000.0).roundToInt()

      synchronized(playerLock) {
        releasePlayerLocked()
        mediaPlayer = nextPlayer
        durationS = durSec
        lastKnownPositionS = clampedStartMs / 1000.0
        isPrepared = true
        isBuffering = false

        nextPlayer.setOnCompletionListener {
          if (gen != loadGeneration.get()) return@setOnCompletionListener
          isPlaying = false
          lastKnownPositionS = durationS
          mainHandler.post {
            stopTimer()
            updateMediaSessionState()
            emitStatus()
            sendEvent("onEnded", emptyMap<String, Any>())
          }
        }

        nextPlayer.setOnInfoListener { _, what, _ ->
          if (what == MediaPlayer.MEDIA_INFO_BUFFERING_START) {
            isBuffering = true
            mainHandler.post { emitStatus() }
          } else if (what == MediaPlayer.MEDIA_INFO_BUFFERING_END) {
            isBuffering = false
            mainHandler.post { emitStatus() }
          }
          false
        }

        runCatching { nextPlayer.setVolume(currentVolume, currentVolume) }
        attachDspLocked(nextPlayer)
        applyAllDspLocked(nextPlayer)

        if (clampedStartMs > 250) {
          runCatching {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
              nextPlayer.seekTo(clampedStartMs.toLong(), MediaPlayer.SEEK_CLOSEST)
            } else {
              nextPlayer.seekTo(clampedStartMs)
            }
          }
        }

        if (autoplay) {
          requestAudioFocus(ctx)
          runCatching { nextPlayer.start() }
          applySpeedAndPitchLocked(nextPlayer)
          isPlaying = runCatching { nextPlayer.isPlaying }.getOrDefault(true)
        } else {
          isPlaying = false
        }
      }

      mainHandler.post {
        updateMediaSessionMetadata()
        updateMediaSessionState()
        if (isPlaying) startTimer()
        emitStatus()
      }

      return@AsyncFunction durSec
    }

    Function("play") {
      mainHandler.post {
        synchronized(playerLock) {
          val mp = mediaPlayer ?: return@post
          if (!isPrepared) return@post
          appContext.reactContext?.let { requestAudioFocus(it) }
          runCatching { mp.start() }
          applyAllDspLocked(mp)
          isPlaying = true
        }
        updateMediaSessionState()
        startTimer()
        emitStatus()
      }
    }

    Function("pause") {
      mainHandler.post { pauseInternal() }
    }

    Function("seek") { seconds: Double ->
      mainHandler.post {
        synchronized(playerLock) {
          val mp = mediaPlayer ?: return@post
          if (!isPrepared) return@post
          val clampedS = seconds.coerceIn(0.0, (durationS - 0.3).coerceAtLeast(0.0))
          val targetMs = (clampedS * 1000.0).roundToInt()
          lastKnownPositionS = clampedS
          runCatching {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
              mp.seekTo(targetMs.toLong(), MediaPlayer.SEEK_CLOSEST)
            } else {
              mp.seekTo(targetMs)
            }
          }
        }
        updateMediaSessionState()
        emitStatus()
      }
    }

    Function("setVolume") { volume: Double ->
      currentVolume = volume.toFloat().coerceIn(0f, 1f)
      synchronized(playerLock) {
        runCatching { mediaPlayer?.setVolume(currentVolume, currentVolume) }
      }
    }

    Function("setSpeedAndPitch") { rate: Double, linked: Boolean, semitones: Double ->
      currentRate = rate.toFloat().coerceIn(0.5f, 1.5f)
      currentLinked = linked
      currentSemitones = semitones.toFloat().coerceIn(-12f, 12f)
      synchronized(playerLock) {
        mediaPlayer?.let { if (isPrepared) applySpeedAndPitchLocked(it) }
      }
      mainHandler.post { updateMediaSessionState() }
    }

    Function("setReverb") { wetMixPercent: Double, roomSize: Double, decay: Double ->
      currentReverbMix = wetMixPercent.toFloat().coerceIn(0f, 100f)
      currentReverbRoom = roomSize.toFloat().coerceIn(0.6f, 6.0f)
      currentReverbDecay = decay.toFloat().coerceIn(0.8f, 5.0f)
      synchronized(playerLock) {
        mediaPlayer?.let { if (isPrepared) applyReverbLocked(it) }
      }
    }

    Function("setEqualizer") { enabled: Boolean, gains: List<Double> ->
      currentEqEnabled = enabled
      for (i in 0 until 10) {
        currentEqGains[i] = if (i < gains.size) gains[i].toFloat().coerceIn(-12f, 12f) else 0f
      }
      synchronized(playerLock) {
        if (isPrepared) applyEqualizerLocked()
      }
    }

    Function("prefetch") { uri: String, userAgent: String? ->
      val ctx = appContext.reactContext ?: return@Function
      startPrefetch(ctx, uri, userAgent)
    }

    Function("cancelApkDownload") {
      apkDownloadCancelled = true
      runCatching { activeApkConnection?.disconnect() }
      activeApkConnection = null
    }

    AsyncFunction("downloadApk") { urlStr: String, expectedSize: Double ->
      val ctx = appContext.reactContext ?: throw IllegalStateException("React context unavailable")
      if (!isTrustedApkUrl(urlStr)) throw IllegalArgumentException("Untrusted update URL")

      apkDownloadCancelled = false
      val updateDir = File(ctx.cacheDir, "novcept-updates")
      if (!updateDir.exists()) updateDir.mkdirs()
      val targetFile = File(updateDir, "Novcept-Update.apk")
      val partFile = File(updateDir, "Novcept-Update.apk.part")
      if (partFile.exists()) runCatching { partFile.delete() }

      var currentUrl = urlStr
      var conn: HttpURLConnection? = null
      var hops = 0
      while (hops <= 6) {
        if (apkDownloadCancelled) throw IllegalStateException("Download cancelled")
        if (!isTrustedApkUrl(currentUrl)) throw IllegalArgumentException("Untrusted redirect URL")
        val c = (URL(currentUrl).openConnection() as HttpURLConnection).apply {
          instanceFollowRedirects = false
          connectTimeout = 20_000
          readTimeout = 30_000
          setRequestProperty("User-Agent", "Novcept-Android-Updater")
        }
        activeApkConnection = c
        val code = c.responseCode
        if (code in 301..308 && code != 304) {
          val loc = c.getHeaderField("Location")
          c.disconnect()
          if (loc.isNullOrBlank()) throw IllegalStateException("Redirect missing location")
          currentUrl = URL(URL(currentUrl), loc).toString()
          hops++
          continue
        }
        if (code != 200) {
          c.disconnect()
          throw IllegalStateException("HTTP $code downloading update")
        }
        conn = c
        break
      }

      val activeConn = conn ?: throw IllegalStateException("Too many redirects")
      try {
        val headerLen = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
          activeConn.contentLengthLong
        } else {
          activeConn.contentLength.toLong()
        }
        val totalBytes = if (headerLen > 0L) headerLen else expectedSize.toLong().coerceAtLeast(0L)
        var receivedBytes = 0L
        var lastEmit = 0L

        activeConn.inputStream.use { input ->
          FileOutputStream(partFile).use { output ->
            val buf = ByteArray(64 * 1024)
            while (true) {
              if (apkDownloadCancelled) throw IllegalStateException("Download cancelled")
              val n = input.read(buf)
              if (n <= 0) break
              output.write(buf, 0, n)
              receivedBytes += n
              val now = System.currentTimeMillis()
              if (now - lastEmit >= 120L || (totalBytes > 0L && receivedBytes >= totalBytes)) {
                lastEmit = now
                val pct = if (totalBytes > 0L) ((receivedBytes * 100L) / totalBytes).toInt().coerceIn(0, 100) else 0
                mainHandler.post {
                  sendEvent(
                    "onUpdateProgress",
                    mapOf(
                      "receivedBytes" to receivedBytes.toDouble(),
                      "totalBytes" to totalBytes.toDouble(),
                      "percent" to pct
                    )
                  )
                }
              }
            }
          }
        }

        val finalSize = partFile.length()
        if (finalSize < 5_000_000L || (expectedSize > 0.0 && finalSize != expectedSize.toLong())) {
          runCatching { partFile.delete() }
          throw IllegalStateException("Downloaded APK is incomplete")
        }
        if (targetFile.exists()) runCatching { targetFile.delete() }
        if (!partFile.renameTo(targetFile)) {
          partFile.copyTo(targetFile, overwrite = true)
          runCatching { partFile.delete() }
        }
        mainHandler.post {
          sendEvent(
            "onUpdateProgress",
            mapOf("receivedBytes" to finalSize.toDouble(), "totalBytes" to finalSize.toDouble(), "percent" to 100)
          )
        }
        return@AsyncFunction targetFile.absolutePath
      } catch (e: Exception) {
        runCatching { partFile.delete() }
        throw e
      } finally {
        activeApkConnection = null
        runCatching { activeConn.disconnect() }
      }
    }

    Function("installApk") { filePath: String ->
      val ctx = appContext.reactContext ?: return@Function false
      val file = File(filePath)
      if (!file.exists()) return@Function false
      val authority = "${ctx.packageName}.novcept.updater.provider"
      val contentUri = FileProvider.getUriForFile(ctx, authority, file)
      val intent = Intent(Intent.ACTION_VIEW).apply {
        setDataAndType(contentUri, "application/vnd.android.package-archive")
        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      }
      ctx.startActivity(intent)
      return@Function true
    }
  }

  private fun isTrustedApkUrl(rawUrl: String): Boolean {
    return runCatching {
      val u = URL(rawUrl)
      if (!u.protocol.equals("https", ignoreCase = true)) return false
      val host = u.host.lowercase()
      if (host == "github.com") u.path.startsWith("/elcann7/novcept/releases/download/")
      else host.endsWith(".githubusercontent.com")
    }.getOrDefault(false)
  }

  private fun pauseInternal() {
    synchronized(playerLock) {
      val mp = mediaPlayer
      if (mp != null && isPrepared) {
        lastKnownPositionS = runCatching { mp.currentPosition / 1000.0 }.getOrDefault(lastKnownPositionS)
        runCatching { if (mp.isPlaying) mp.pause() }
      }
      isPlaying = false
    }
    stopTimer()
    updateMediaSessionState()
    emitStatus()
  }

  private fun attachDspLocked(mp: MediaPlayer) {
    val sessionId = runCatching { mp.audioSessionId }.getOrDefault(0)
    if (sessionId > 0) {
      equalizer = runCatching { Equalizer(0, sessionId) }.getOrNull()
    }

    // Android EnvironmentalReverb / PresetReverb are AUXILIARY effects:
    // they MUST be created on session 0 and attached via attachAuxEffect(id) + setAuxEffectSendLevel(level).
    val er = runCatching { EnvironmentalReverb(0, 0) }.getOrNull()
    if (er != null) {
      val attached = runCatching {
        er.enabled = true
        mp.attachAuxEffect(er.id)
        mp.setAuxEffectSendLevel(0f)
        true
      }.getOrDefault(false)
      if (attached) {
        envReverb = er
        return
      } else {
        runCatching { er.release() }
      }
    }

    val pr = runCatching { PresetReverb(0, 0) }.getOrNull()
    if (pr != null) {
      val attached = runCatching {
        pr.enabled = true
        mp.attachAuxEffect(pr.id)
        mp.setAuxEffectSendLevel(0f)
        true
      }.getOrDefault(false)
      if (attached) {
        presetReverb = pr
      } else {
        runCatching { pr.release() }
      }
    }
  }

  private fun applyAllDspLocked(mp: MediaPlayer) {
    applySpeedAndPitchLocked(mp)
    applyEqualizerLocked()
    applyReverbLocked(mp)
  }

  private fun applySpeedAndPitchLocked(mp: MediaPlayer) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return
    runCatching {
      val pitch = if (currentLinked) {
        currentRate
      } else {
        2.0.pow(currentSemitones / 12.0).toFloat()
      }.coerceIn(0.5f, 2.0f)

      val wasPlaying = mp.isPlaying
      val params: PlaybackParams = runCatching { mp.playbackParams }.getOrDefault(PlaybackParams())
      params.speed = currentRate.coerceIn(0.5f, 1.5f)
      params.pitch = pitch
      mp.playbackParams = params
      if (!wasPlaying && mp.isPlaying) {
        mp.pause()
      }
    }
  }

  private fun applyEqualizerLocked() {
    val eq = equalizer ?: return
    runCatching {
      eq.enabled = currentEqEnabled
      if (!currentEqEnabled) return

      val numBands = eq.numberOfBands.toInt()
      val range = eq.bandLevelRange
      val minMb = range[0].toInt()
      val maxMb = range[1].toInt()

      for (b in 0 until numBands) {
        val centerHz = eq.getCenterFreq(b.toShort()) / 1000f
        var bestIdx = 0
        var bestDist = Float.MAX_VALUE
        for (i in eqFreqsHz.indices) {
          val dist = abs(centerHz - eqFreqsHz[i])
          if (dist < bestDist) {
            bestDist = dist
            bestIdx = i
          }
        }
        val db = currentEqGains[bestIdx]
        val mb = (db * 100f).roundToInt().coerceIn(minMb, maxMb).toShort()
        eq.setBandLevel(b.toShort(), mb)
      }
    }
  }

  private fun applyReverbLocked(mp: MediaPlayer) {
    val wetNorm = (currentReverbMix / 100f).coerceIn(0f, 1f)
    val active = wetNorm > 0.005f

    val er = envReverb
    if (er != null) {
      runCatching {
        if (!active) {
          mp.setAuxEffectSendLevel(0f)
          er.enabled = false
        } else {
          er.enabled = true
          val decayMs = (currentReverbRoom * 1000f).roundToInt().coerceIn(400, 12000)
          // Lower Decay slider = longer bright hall tail (matching PC convolution curve)
          val hfRatio = (((5.4f - currentReverbDecay) / 4.6f) * 800f + 200f).roundToInt().coerceIn(150, 1000).toShort()
          val reverbLevelMb = (-400f + wetNorm * 2200f).roundToInt().coerceIn(-2000, 2000).toShort()
          val reflectionsMb = (-800f + wetNorm * 1600f).roundToInt().coerceIn(-2000, 1000).toShort()
          er.roomLevel = 0.toShort()
          er.roomHFLevel = (-100).toShort()
          er.decayTime = decayMs
          er.decayHFRatio = hfRatio
          er.reflectionsLevel = reflectionsMb
          er.reflectionsDelay = 25
          er.reverbLevel = reverbLevelMb
          er.reverbDelay = (18 + (currentReverbRoom * 8f).roundToInt()).coerceIn(15, 80)
          er.diffusion = 1000.toShort()
          er.density = 1000.toShort()
          mp.attachAuxEffect(er.id)
          mp.setAuxEffectSendLevel(wetNorm)
        }
      }
      return
    }

    val pr = presetReverb ?: return
    runCatching {
      if (!active) {
        mp.setAuxEffectSendLevel(0f)
        pr.enabled = false
      } else {
        pr.enabled = true
        pr.preset = when {
          currentReverbRoom >= 4.2f -> PresetReverb.PRESET_LARGEHALL
          currentReverbRoom >= 2.6f -> PresetReverb.PRESET_MEDIUMHALL
          currentReverbRoom >= 1.5f -> PresetReverb.PRESET_LARGEROOM
          else -> PresetReverb.PRESET_MEDIUMROOM
        }
        mp.attachAuxEffect(pr.id)
        mp.setAuxEffectSendLevel(wetNorm)
      }
    }
  }

  private fun releasePlayer() {
    synchronized(playerLock) {
      releasePlayerLocked()
    }
  }

  private fun releasePlayerLocked() {
    runCatching { equalizer?.release() }
    equalizer = null
    runCatching { envReverb?.release() }
    envReverb = null
    runCatching { presetReverb?.release() }
    presetReverb = null
    runCatching {
      mediaPlayer?.stop()
      mediaPlayer?.reset()
      mediaPlayer?.release()
    }
    mediaPlayer = null
    isPrepared = false
    isPlaying = false
  }

  private fun requestAudioFocus(ctx: Context) {
    val am = ctx.getSystemService(Context.AUDIO_SERVICE) as? AudioManager ?: return
    runCatching {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        val req = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
          .setAudioAttributes(
            AudioAttributes.Builder()
              .setUsage(AudioAttributes.USAGE_MEDIA)
              .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
              .build()
          )
          .setOnAudioFocusChangeListener(audioFocusChangeListener)
          .build()
        audioFocusRequest = req
        am.requestAudioFocus(req)
      } else {
        @Suppress("DEPRECATION")
        am.requestAudioFocus(audioFocusChangeListener, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN)
      }
    }
  }

  private fun abandonAudioFocus() {
    val ctx = appContext.reactContext ?: return
    val am = ctx.getSystemService(Context.AUDIO_SERVICE) as? AudioManager ?: return
    runCatching {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        audioFocusRequest?.let { am.abandonAudioFocusRequest(it) }
      } else {
        @Suppress("DEPRECATION")
        am.abandonAudioFocus(audioFocusChangeListener)
      }
    }
  }

  private fun registerNoisyReceiver() {
    if (noisyReceiverRegistered) return
    val ctx = appContext.reactContext ?: return
    runCatching {
      val filter = IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY)
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
        ctx.registerReceiver(becomingNoisyReceiver, filter, Context.RECEIVER_NOT_EXPORTED)
      } else {
        ctx.registerReceiver(becomingNoisyReceiver, filter)
      }
      noisyReceiverRegistered = true
    }
  }

  private fun unregisterNoisyReceiver() {
    if (!noisyReceiverRegistered) return
    val ctx = appContext.reactContext ?: return
    runCatching { ctx.unregisterReceiver(becomingNoisyReceiver) }
    noisyReceiverRegistered = false
  }

  private fun stableCacheKey(uri: String): String {
    var h = -3750763034362895579L // FNV-1a 64-bit offset basis
    for (b in uri.toByteArray(Charsets.UTF_8)) {
      h = h xor (b.toLong() and 0xffL)
      h *= 1099511628211L
    }
    return java.lang.Long.toHexString(h)
  }

  private fun streamCacheDir(ctx: Context): File {
    val dir = File(ctx.cacheDir, "novcept-stream")
    if (!dir.exists()) dir.mkdirs()
    return dir
  }

  private fun cancelActiveChunks() {
    val snapshot = activeChunkConnections.toList()
    activeChunkConnections.clear()
    for (c in snapshot) {
      runCatching { c.disconnect() }
    }
  }

  private fun isValidAudioFile(file: File): Boolean {
    if (!file.exists() || file.length() <= 8192L) return false
    return runCatching {
      val head = ByteArray(12)
      FileInputStream(file).use { input ->
        if (input.read(head) < 12) return@runCatching false
      }
      val b0 = head[0].toInt() and 0xff
      val b1 = head[1].toInt() and 0xff
      val b2 = head[2].toInt() and 0xff
      val b3 = head[3].toInt() and 0xff
      val isMp4 = head[4] == 'f'.code.toByte() && head[5] == 't'.code.toByte() && head[6] == 'y'.code.toByte() && head[7] == 'p'.code.toByte()
      val isWebm = b0 == 0x1a && b1 == 0x45 && b2 == 0xdf && b3 == 0xa3
      val isMp3 = (b0 == 0x49 && b1 == 0x44 && b2 == 0x33) || (b0 == 0xff && (b1 and 0xe0) == 0xe0)
      val isOgg = b0 == 0x4f && b1 == 0x67 && b2 == 0x67 && b3 == 0x53
      val isFlac = b0 == 0x66 && b1 == 0x4c && b2 == 0x61 && b3 == 0x43
      val isWav = b0 == 0x52 && b1 == 0x49 && b2 == 0x46 && b3 == 0x46
      isMp4 || isWebm || isMp3 || isOgg || isFlac || isWav
    }.getOrDefault(false)
  }

  private fun extractContentLength(uri: String): Long? {
    val m = Regex("[?&]clen=(\\d+)").find(uri) ?: return null
    val v = m.groupValues[1].toLongOrNull() ?: return null
    return if (v in 65_536L..150_000_000L) v else null
  }

  private fun openHttpWithRedirects(
    rawUrl: String,
    userAgent: String?,
    connectMs: Int,
    readMs: Int,
    trackActive: Boolean
  ): HttpURLConnection {
    var currentUrl = rawUrl
    var hops = 0
    while (hops <= 5) {
      val conn = (URL(currentUrl).openConnection() as HttpURLConnection).apply {
        instanceFollowRedirects = false
        connectTimeout = connectMs
        readTimeout = readMs
        if (!userAgent.isNullOrBlank()) {
          setRequestProperty("User-Agent", userAgent)
        }
      }
      if (trackActive) activeChunkConnections.add(conn)
      val code = try {
        conn.responseCode
      } catch (e: Exception) {
        if (trackActive) activeChunkConnections.remove(conn)
        runCatching { conn.disconnect() }
        throw e
      }
      if (code in 301..308 && code != 304) {
        val loc = conn.getHeaderField("Location")
        if (trackActive) activeChunkConnections.remove(conn)
        runCatching { conn.disconnect() }
        if (loc.isNullOrBlank()) throw IllegalStateException("Redirect missing location")
        currentUrl = URL(URL(currentUrl), loc).toString()
        hops++
        continue
      }
      if (code !in 200..299) {
        if (trackActive) activeChunkConnections.remove(conn)
        runCatching { conn.disconnect() }
        throw IllegalStateException("HTTP $code")
      }
      val ct = (conn.contentType ?: "").lowercase()
      if (ct.startsWith("text/") || ct.contains("json")) {
        if (trackActive) activeChunkConnections.remove(conn)
        runCatching { conn.disconnect() }
        throw IllegalStateException("Unexpected content-type $ct")
      }
      return conn
    }
    throw IllegalStateException("Too many redirects")
  }

  private fun commitCachedFile(ctx: Context, key: String, partFile: File): File {
    if (!isValidAudioFile(partFile)) {
      runCatching { partFile.delete() }
      throw IllegalStateException("Downloaded audio header invalid")
    }
    val dir = streamCacheDir(ctx)
    val dest = File(dir, "$key.m4a")
    synchronized(cacheLock) {
      if (dest.exists()) runCatching { dest.delete() }
      if (!partFile.renameTo(dest)) {
        partFile.copyTo(dest, overwrite = true)
        runCatching { partFile.delete() }
      }
      cachedStreamOrder.remove(key)
      cachedStreamOrder.addLast(key)
      while (cachedStreamOrder.size > 8) {
        val oldest = cachedStreamOrder.removeFirst()
        if (oldest != key) {
          runCatching { File(dir, "$oldest.m4a").delete() }
        }
      }
    }
    return dest
  }

  private fun downloadChunked(
    ctx: Context,
    uri: String,
    clen: Long,
    key: String,
    userAgent: String?,
    gen: Int?,
    trackActive: Boolean
  ): File {
    val chunkSize = 512L * 1024L
    val ranges = ArrayList<Pair<Long, Long>>()
    var offset = 0L
    while (offset < clen) {
      val end = minOf(clen - 1L, offset + chunkSize - 1L)
      ranges.add(offset to end)
      offset = end + 1L
    }

    val dir = streamCacheDir(ctx)
    val partFile = File(dir, "$key.${System.nanoTime()}.part")
    val raf = RandomAccessFile(partFile, "rw")
    val writeLock = Any()
    var rafClosed = false
    val firstError = AtomicReference<Throwable?>(null)
    val latch = CountDownLatch(ranges.size)
    val sep = if (uri.contains("?")) "&" else "?"

    try {
      raf.setLength(clen)
      for ((start, end) in ranges) {
        chunkExecutor.execute {
          try {
            if (firstError.get() != null || (gen != null && gen != loadGeneration.get())) return@execute
            val chunkUrl = "$uri${sep}range=$start-$end"
            var lastErr: Throwable? = null
            var bytes: ByteArray? = null
            for (attempt in 0 until 2) {
              if (firstError.get() != null || (gen != null && gen != loadGeneration.get())) return@execute
              var conn: HttpURLConnection? = null
              try {
                conn = openHttpWithRedirects(chunkUrl, userAgent, 10_000, 15_000, trackActive)
                val out = ByteArrayOutputStream((end - start + 1).toInt().coerceAtLeast(1024))
                conn.inputStream.use { input ->
                  val buf = ByteArray(32 * 1024)
                  while (true) {
                    if (firstError.get() != null || (gen != null && gen != loadGeneration.get())) return@execute
                    val n = input.read(buf)
                    if (n <= 0) break
                    out.write(buf, 0, n)
                  }
                }
                val data = out.toByteArray()
                if (data.isEmpty()) throw IllegalStateException("Empty chunk")
                bytes = data
                break
              } catch (e: Throwable) {
                lastErr = e
              } finally {
                if (conn != null) {
                  if (trackActive) activeChunkConnections.remove(conn)
                  runCatching { conn.disconnect() }
                }
              }
            }
            val chunkBytes = bytes ?: throw (lastErr ?: IllegalStateException("Chunk download failed"))
            synchronized(writeLock) {
              if (!rafClosed) {
                raf.seek(start)
                raf.write(chunkBytes)
              }
            }
          } catch (e: Throwable) {
            firstError.compareAndSet(null, e)
          } finally {
            latch.countDown()
          }
        }
      }

      val completed = latch.await(30L, TimeUnit.SECONDS)
      if (!completed) throw IllegalStateException("Chunk download timed out")
      if (gen != null && gen != loadGeneration.get()) throw IllegalStateException("Cancelled")
      firstError.get()?.let { throw it }
    } catch (e: Throwable) {
      synchronized(writeLock) {
        rafClosed = true
        runCatching { raf.close() }
      }
      runCatching { partFile.delete() }
      throw e
    }
    synchronized(writeLock) {
      rafClosed = true
      runCatching { raf.close() }
    }
    return commitCachedFile(ctx, key, partFile)
  }

  private fun downloadSingle(
    ctx: Context,
    uri: String,
    key: String,
    userAgent: String?,
    gen: Int?,
    trackActive: Boolean
  ): File {
    val dir = streamCacheDir(ctx)
    val partFile = File(dir, "$key.${System.nanoTime()}.part")
    var conn: HttpURLConnection? = null
    try {
      conn = openHttpWithRedirects(uri, userAgent, 10_000, 20_000, trackActive)
      conn.inputStream.use { input ->
        FileOutputStream(partFile).use { output ->
          val buf = ByteArray(32 * 1024)
          while (true) {
            if (gen != null && gen != loadGeneration.get()) throw IllegalStateException("Cancelled")
            val n = input.read(buf)
            if (n <= 0) break
            output.write(buf, 0, n)
          }
        }
      }
      return commitCachedFile(ctx, key, partFile)
    } catch (e: Throwable) {
      runCatching { partFile.delete() }
      throw e
    } finally {
      if (conn != null) {
        if (trackActive) activeChunkConnections.remove(conn)
        runCatching { conn.disconnect() }
      }
    }
  }

  private fun resolveToLocalFile(ctx: Context, uri: String, userAgent: String?, gen: Int): File {
    cachedFileIfPresent(ctx, uri)?.let { return it }
    val key = stableCacheKey(uri)
    val clen = extractContentLength(uri)
    return if (clen != null) {
      downloadChunked(ctx, uri, clen, key, userAgent, gen, trackActive = true)
    } else {
      downloadSingle(ctx, uri, key, userAgent, gen, trackActive = true)
    }
  }

  private fun cachedFileIfPresent(ctx: Context, uri: String): File? {
    val key = stableCacheKey(uri)
    synchronized(cacheLock) {
      val f = File(streamCacheDir(ctx), "$key.m4a")
      if (!f.exists()) return null
      if (isValidAudioFile(f)) return f
      runCatching { f.delete() }
      return null
    }
  }

  private fun startPrefetch(ctx: Context, uri: String, userAgent: String?) {
    if (!uri.startsWith("http://", ignoreCase = true) && !uri.startsWith("https://", ignoreCase = true)) return
    val key = stableCacheKey(uri)
    if (cachedFileIfPresent(ctx, uri) != null) return
    if (prefetchingKey == key) return
    prefetchingKey = key

    ioExecutor.execute {
      try {
        val clen = extractContentLength(uri)
        if (clen != null) {
          downloadChunked(ctx, uri, clen, key, userAgent, gen = null, trackActive = false)
        } else {
          downloadSingle(ctx, uri, key, userAgent, gen = null, trackActive = false)
        }
      } catch (_: Exception) {
        // best-effort prefetch
      } finally {
        if (prefetchingKey == key) prefetchingKey = null
      }
    }
  }

  private fun loadArtworkAsync(artworkUrl: String?, gen: Int) {
    if (artworkUrl.isNullOrBlank()) return
    ioExecutor.execute {
      val bmp = runCatching {
        val conn = URL(artworkUrl).openConnection() as HttpURLConnection
        conn.connectTimeout = 6_000
        conn.readTimeout = 8_000
        conn.connect()
        conn.inputStream.use { BitmapFactory.decodeStream(it) }
      }.getOrNull() ?: return@execute

      mainHandler.post {
        if (gen != loadGeneration.get()) return@post
        nowPlayingArtwork = bmp
        updateMediaSessionMetadata()
        syncForegroundNotification()
      }
    }
  }

  private fun setupMediaSession() {
    val ctx = appContext.reactContext ?: return
    runCatching {
      val session = MediaSession(ctx, "NovceptAudioSession")
      session.setCallback(object : MediaSession.Callback() {
        override fun onPlay() {
          sendEvent("onRemoteCommand", mapOf("command" to "play"))
        }

        override fun onPause() {
          sendEvent("onRemoteCommand", mapOf("command" to "pause"))
        }

        override fun onSkipToNext() {
          sendEvent("onRemoteCommand", mapOf("command" to "next"))
        }

        override fun onSkipToPrevious() {
          sendEvent("onRemoteCommand", mapOf("command" to "previous"))
        }

        override fun onSeekTo(pos: Long) {
          sendEvent("onRemoteCommand", mapOf("command" to "seek", "position" to (pos / 1000.0)))
        }
      })
      session.isActive = true
      mediaSession = session
      NovceptPlaybackService.sessionToken = session.sessionToken
      NovceptPlaybackService.commandHandler = { cmd ->
        mainHandler.post {
          sendEvent("onRemoteCommand", mapOf("command" to cmd))
        }
      }
    }
  }

  private fun syncForegroundNotification() {
    val ctx = appContext.reactContext ?: return
    NovceptPlaybackService.currentTitle = nowPlayingTitle
    NovceptPlaybackService.currentArtist = nowPlayingArtist
    NovceptPlaybackService.currentPlaying = isPlaying
    NovceptPlaybackService.currentArtwork = nowPlayingArtwork
    NovceptPlaybackService.syncNotification(ctx)
  }

  private fun updateMediaSessionMetadata() {
    val session = mediaSession ?: return
    runCatching {
      val builder = MediaMetadata.Builder()
        .putString(MediaMetadata.METADATA_KEY_TITLE, nowPlayingTitle)
        .putString(MediaMetadata.METADATA_KEY_ARTIST, nowPlayingArtist)
        .putString(MediaMetadata.METADATA_KEY_ALBUM, nowPlayingAlbum)
        .putLong(MediaMetadata.METADATA_KEY_DURATION, (durationS * 1000.0).roundToInt().toLong())
      nowPlayingArtwork?.let { builder.putBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART, it) }
      session.setMetadata(builder.build())
    }
  }

  private fun updateMediaSessionState() {
    val session = mediaSession ?: return
    runCatching {
      val posMs = (currentPositionSeconds() * 1000.0).roundToInt().toLong()
      val state = if (isPlaying) PlaybackState.STATE_PLAYING else PlaybackState.STATE_PAUSED
      val actions = PlaybackState.ACTION_PLAY or
        PlaybackState.ACTION_PAUSE or
        PlaybackState.ACTION_PLAY_PAUSE or
        PlaybackState.ACTION_SKIP_TO_NEXT or
        PlaybackState.ACTION_SKIP_TO_PREVIOUS or
        PlaybackState.ACTION_SEEK_TO
      val playbackState = PlaybackState.Builder()
        .setActions(actions)
        .setState(state, posMs, if (isPlaying) currentRate else 0f)
        .build()
      session.setPlaybackState(playbackState)
    }
    syncForegroundNotification()
  }

  private fun currentPositionSeconds(): Double {
    synchronized(playerLock) {
      val mp = mediaPlayer
      if (mp != null && isPrepared) {
        val pos = runCatching { mp.currentPosition / 1000.0 }.getOrDefault(lastKnownPositionS)
        if (pos >= 0.0) {
          lastKnownPositionS = pos
          return pos
        }
      }
      return lastKnownPositionS
    }
  }

  private fun startTimer() {
    mainHandler.removeCallbacks(statusRunnable)
    mainHandler.postDelayed(statusRunnable, 250L)
  }

  private fun stopTimer() {
    mainHandler.removeCallbacks(statusRunnable)
  }

  private fun emitStatus() {
    sendEvent(
      "onStatus",
      mapOf(
        "position" to currentPositionSeconds(),
        "duration" to durationS,
        "playing" to isPlaying,
        "buffering" to isBuffering
      )
    )
  }
}
