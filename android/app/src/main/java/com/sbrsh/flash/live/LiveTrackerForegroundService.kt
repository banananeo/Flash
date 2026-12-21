package com.sbrsh.flash.live

import android.app.NotificationManager
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.net.ConnectivityManager
import android.net.Network
import android.os.Build
import android.os.IBinder
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import com.sbrsh.flash.data.FlashNativeRepository
import com.sbrsh.flash.data.FlashPrefsStore
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch

class LiveTrackerForegroundService : Service() {

    private val serviceScope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private var pollJob: Job? = null
    @Volatile
    private var isNetworkOnline: Boolean = true
    private var connectivityManager: ConnectivityManager? = null
    private var networkCallback: ConnectivityManager.NetworkCallback? = null

    override fun onCreate() {
        super.onCreate()
        registerConnectivityWatcher()
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP) {
            stopTrackingAndSelf()
            return START_NOT_STICKY
        }

        val cfg = FlashPrefsStore.getLiveTracking(this)
        if (!cfg.active || cfg.id.isBlank()) {
            stopTrackingAndSelf()
            return START_NOT_STICKY
        }

        // Start foreground immediately (<100ms) with initial snapshot from in-app match/session state
        val initialSnapshot = FlashNativeRepository.LiveActivitySnapshot(
            title = cfg.title.ifBlank { "Flash Live" },
            subtitle = cfg.subtitle.ifBlank { "Syncing live telemetry…" },
            shortCriticalText = cfg.shortText.ifBlank { "FLASH LIVE" },
            expandedLines = listOfNotNull(cfg.subtitle.takeIf { it.isNotBlank() }),
            teamACode = cfg.title.substringBefore("·").trim(),
            teamAScore = "",
            teamBCode = cfg.title.substringAfter("·", "").trim(),
            teamBScore = "",
            badgeText = "LIVE",
            isLive = true,
            isFinished = false,
            progressCurrent = 0,
            progressMax = 0,
            accentColor = 0xFF0D9488.toInt(),
            deepLink = cfg.deepLink,
        )

        val initialNotif = LiveNotificationBuilder.buildNotification(this, initialSnapshot, isFinalSummary = false)
        val fgsType = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE
        } else {
            0
        }
        ServiceCompat.startForeground(this, NOTIFICATION_LIVE_ID, initialNotif, fgsType)

        startAdaptivePollingLoop(cfg)
        return START_REDELIVER_INTENT
    }

    private fun startAdaptivePollingLoop(cfg: FlashPrefsStore.LiveTrackingConfig) {
        pollJob?.cancel()
        pollJob = serviceScope.launch {
            val mgr = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            while (isActive) {
                val elapsedMs = System.currentTimeMillis() - cfg.startedAtMs
                if (elapsedMs > MAX_TRACKING_DURATION_MS) {
                    // Hard 4-hour safety cap required for battery & Google Play FGS policy compliance
                    stopTrackingAndSelf()
                    return@launch
                }

                if (isNetworkOnline) {
                    val snapshot = FlashNativeRepository.fetchLiveSnapshot(this@LiveTrackerForegroundService, cfg)

                    if (snapshot.isFinished) {
                        // Post final result summary once (dismissible, non-ongoing) & terminate FGS cleanly
                        val finalNotif = LiveNotificationBuilder.buildNotification(
                            this@LiveTrackerForegroundService,
                            snapshot,
                            isFinalSummary = true,
                        )
                        mgr.notify(NOTIFICATION_FINAL_ID, finalNotif)
                        stopTrackingAndSelf()
                        return@launch
                    }

                    val liveNotif = LiveNotificationBuilder.buildNotification(
                        this@LiveTrackerForegroundService,
                        snapshot,
                        isFinalSummary = false,
                    )
                    mgr.notify(NOTIFICATION_LIVE_ID, liveNotif)

                    val delayMs = when {
                        cfg.kind.equals("f1", ignoreCase = true) && snapshot.isLive -> 20_000L
                        snapshot.isLive -> 25_000L
                        else -> 45_000L
                    }
                    delay(delayMs)
                } else {
                    delay(15_000L)
                }
            }
        }
    }

    private fun registerConnectivityWatcher() {
        val cm = getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager ?: return
        connectivityManager = cm
        val cb = object : ConnectivityManager.NetworkCallback() {
            override fun onAvailable(network: Network) {
                isNetworkOnline = true
            }

            override fun onLost(network: Network) {
                isNetworkOnline = false
            }
        }
        networkCallback = cb
        runCatching { cm.registerDefaultNetworkCallback(cb) }
    }

    private fun stopTrackingAndSelf() {
        pollJob?.cancel()
        FlashPrefsStore.clearLiveTracking(this)
        ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE)
        stopSelf()
    }

    override fun onDestroy() {
        pollJob?.cancel()
        networkCallback?.let { cb ->
            runCatching { connectivityManager?.unregisterNetworkCallback(cb) }
        }
        serviceScope.cancel()
        super.onDestroy()
    }

    companion object {
        const val ACTION_START = "com.sbrsh.flash.action.START_LIVE_TRACKER"
        const val ACTION_STOP = "com.sbrsh.flash.action.STOP_LIVE_TRACKER"
        private const val NOTIFICATION_LIVE_ID = 4100
        private const val NOTIFICATION_FINAL_ID = 4102
        private const val MAX_TRACKING_DURATION_MS = 4L * 60L * 60L * 1000L // 4 hours

        fun start(context: Context, cfg: FlashPrefsStore.LiveTrackingConfig) {
            val appCtx = context.applicationContext
            FlashPrefsStore.saveLiveTracking(appCtx, cfg)
            val intent = Intent(appCtx, LiveTrackerForegroundService::class.java).apply {
                action = ACTION_START
            }
            ContextCompat.startForegroundService(appCtx, intent)
        }

        fun stop(context: Context) {
            val appCtx = context.applicationContext
            FlashPrefsStore.clearLiveTracking(appCtx)
            val intent = Intent(appCtx, LiveTrackerForegroundService::class.java).apply {
                action = ACTION_STOP
            }
            runCatching { appCtx.startService(intent) }.onFailure {
                runCatching { appCtx.stopService(Intent(appCtx, LiveTrackerForegroundService::class.java)) }
            }
        }
    }
}
