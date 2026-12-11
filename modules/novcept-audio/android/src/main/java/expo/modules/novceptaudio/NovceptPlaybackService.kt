package expo.modules.novceptaudio

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.Bitmap
import android.media.session.MediaSession
import android.os.Build
import android.os.IBinder

class NovceptPlaybackService : Service() {

  companion object {
    const val CHANNEL_ID = "novcept_playback"
    const val NOTIFICATION_ID = 7301
    const val ACTION_UPDATE = "expo.modules.novceptaudio.ACTION_UPDATE"
    const val ACTION_STOP = "expo.modules.novceptaudio.ACTION_STOP"
    const val ACTION_PREV = "expo.modules.novceptaudio.ACTION_PREV"
    const val ACTION_TOGGLE = "expo.modules.novceptaudio.ACTION_TOGGLE"
    const val ACTION_NEXT = "expo.modules.novceptaudio.ACTION_NEXT"

    @Volatile var sessionToken: MediaSession.Token? = null
    @Volatile var currentTitle: String = "Novcept"
    @Volatile var currentArtist: String = ""
    @Volatile var currentPlaying: Boolean = false
    @Volatile var currentArtwork: Bitmap? = null
    @Volatile var commandHandler: ((String) -> Unit)? = null

    fun syncNotification(ctx: Context) {
      val intent = Intent(ctx, NovceptPlaybackService::class.java).apply {
        action = ACTION_UPDATE
      }
      runCatching {
        if (currentPlaying && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
          ctx.startForegroundService(intent)
        } else {
          ctx.startService(intent)
        }
      }
    }

    fun stopService(ctx: Context) {
      runCatching {
        val intent = Intent(ctx, NovceptPlaybackService::class.java).apply {
          action = ACTION_STOP
        }
        ctx.startService(intent)
      }
    }
  }

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onCreate() {
    super.onCreate()
    ensureChannel()
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    when (intent?.action) {
      ACTION_PREV -> {
        commandHandler?.invoke("previous")
        return START_NOT_STICKY
      }
      ACTION_TOGGLE -> {
        commandHandler?.invoke(if (currentPlaying) "pause" else "play")
        return START_NOT_STICKY
      }
      ACTION_NEXT -> {
        commandHandler?.invoke("next")
        return START_NOT_STICKY
      }
      ACTION_STOP -> {
        runCatching {
          if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            stopForeground(STOP_FOREGROUND_REMOVE)
          } else {
            @Suppress("DEPRECATION")
            stopForeground(true)
          }
        }
        stopSelf()
        return START_NOT_STICKY
      }
      else -> {
        postNotification()
        return START_STICKY
      }
    }
  }

  private fun ensureChannel() {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val nm = getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
    if (nm.getNotificationChannel(CHANNEL_ID) != null) return
    val ch = NotificationChannel(
      CHANNEL_ID,
      "Now Playing",
      NotificationManager.IMPORTANCE_LOW
    ).apply {
      description = "Novcept playback controls"
      setShowBadge(false)
      lockscreenVisibility = Notification.VISIBILITY_PUBLIC
    }
    nm.createNotificationChannel(ch)
  }

  private fun serviceActionIntent(action: String, reqCode: Int): PendingIntent {
    val i = Intent(this, NovceptPlaybackService::class.java).setAction(action)
    val flags = PendingIntent.FLAG_UPDATE_CURRENT or
      (if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) PendingIntent.FLAG_IMMUTABLE else 0)
    return PendingIntent.getService(this, reqCode, i, flags)
  }

  private fun postNotification() {
    ensureChannel()
    val launchIntent = packageManager.getLaunchIntentForPackage(packageName)
    val contentPi = if (launchIntent != null) {
      val flags = PendingIntent.FLAG_UPDATE_CURRENT or
        (if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) PendingIntent.FLAG_IMMUTABLE else 0)
      PendingIntent.getActivity(this, 10, launchIntent, flags)
    } else null

    val prevAction = Notification.Action.Builder(
      android.R.drawable.ic_media_previous,
      "Previous",
      serviceActionIntent(ACTION_PREV, 11)
    ).build()

    val toggleAction = Notification.Action.Builder(
      if (currentPlaying) android.R.drawable.ic_media_pause else android.R.drawable.ic_media_play,
      if (currentPlaying) "Pause" else "Play",
      serviceActionIntent(ACTION_TOGGLE, 12)
    ).build()

    val nextAction = Notification.Action.Builder(
      android.R.drawable.ic_media_next,
      "Next",
      serviceActionIntent(ACTION_NEXT, 13)
    ).build()

    val style = Notification.MediaStyle()
      .setShowActionsInCompactView(0, 1, 2)
    sessionToken?.let { style.setMediaSession(it) }

    val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      Notification.Builder(this, CHANNEL_ID)
    } else {
      @Suppress("DEPRECATION")
      Notification.Builder(this)
    }

    builder
      .setSmallIcon(android.R.drawable.ic_media_play)
      .setContentTitle(currentTitle.ifBlank { "Novcept" })
      .setContentText(currentArtist)
      .setVisibility(Notification.VISIBILITY_PUBLIC)
      .setOngoing(currentPlaying)
      .setOnlyAlertOnce(true)
      .setStyle(style)
      .addAction(prevAction)
      .addAction(toggleAction)
      .addAction(nextAction)

    if (contentPi != null) builder.setContentIntent(contentPi)
    currentArtwork?.let { builder.setLargeIcon(it) }

    val notification = builder.build()

    if (currentPlaying) {
      runCatching {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
          startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK)
        } else {
          startForeground(NOTIFICATION_ID, notification)
        }
      }
    } else {
      runCatching {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
          stopForeground(STOP_FOREGROUND_DETACH)
        } else {
          @Suppress("DEPRECATION")
          stopForeground(false)
        }
        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
        nm?.notify(NOTIFICATION_ID, notification)
      }
    }
  }
}
