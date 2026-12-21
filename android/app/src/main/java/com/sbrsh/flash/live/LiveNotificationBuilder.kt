package com.sbrsh.flash.live

import android.annotation.SuppressLint
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.widget.RemoteViews
import androidx.core.app.NotificationCompat
import com.sbrsh.flash.MainActivity
import com.sbrsh.flash.R
import com.sbrsh.flash.data.FlashNativeRepository

object LiveNotificationBuilder {
    const val CHANNEL_ID = "flash_live_updates"
    private const val CHANNEL_NAME = "Live Match & F1 Trackers"

    fun ensureChannel(context: Context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val mgr = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        if (mgr.getNotificationChannel(CHANNEL_ID) != null) return

        // IMPORTANCE_DEFAULT (with silent sound & no vibration) is required so Android 16+
        // allows promoting ongoing trackers into status-bar Live Update pills without buzzing on updates.
        val channel = NotificationChannel(
            CHANNEL_ID,
            CHANNEL_NAME,
            NotificationManager.IMPORTANCE_DEFAULT,
        ).apply {
            description = "Real-time scoreboards and Formula 1 telemetry pinned by you."
            setSound(null, null)
            enableVibration(false)
            setShowBadge(false)
            lockscreenVisibility = Notification.VISIBILITY_PUBLIC
        }
        mgr.createNotificationChannel(channel)
    }

    fun buildNotification(
        context: Context,
        snapshot: FlashNativeRepository.LiveActivitySnapshot,
        isFinalSummary: Boolean = false,
    ): Notification {
        ensureChannel(context)

        val openIntent = Intent(
            Intent.ACTION_VIEW,
            Uri.parse(snapshot.deepLink.ifBlank { "flash://open" }),
        ).apply {
            setClass(context, MainActivity::class.java)
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        val contentPending = PendingIntent.getActivity(
            context,
            4100,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )

        val stopIntent = Intent(context, LiveTrackerForegroundService::class.java).apply {
            action = LiveTrackerForegroundService.ACTION_STOP
        }
        val stopPending = PendingIntent.getService(
            context,
            4101,
            stopIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )

        // Path A: Android 16+ (API 36+) Native Promoted "Live Updates"
        // Standard system templates (no RemoteViews) are required by Android 16 for status-bar chip promotion.
        if (Build.VERSION.SDK_INT >= 36) {
            return buildAndroid16LiveUpdate(
                context = context,
                snapshot = snapshot,
                contentPending = contentPending,
                stopPending = stopPending,
                isFinalSummary = isFinalSummary,
            )
        }

        // Path B: Android 8-15 (API 26-35) Rich Custom RemoteViews Scoreboard
        return buildCustomRemoteViewsScoreboard(
            context = context,
            snapshot = snapshot,
            contentPending = contentPending,
            stopPending = stopPending,
            isFinalSummary = isFinalSummary,
        )
    }

    @SuppressLint("NewApi")
    private fun buildAndroid16LiveUpdate(
        context: Context,
        snapshot: FlashNativeRepository.LiveActivitySnapshot,
        contentPending: PendingIntent,
        stopPending: PendingIntent,
        isFinalSummary: Boolean,
    ): Notification {
        val builder = Notification.Builder(context, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_stat_flash)
            .setContentTitle(snapshot.title)
            .setContentText(snapshot.subtitle)
            .setContentIntent(contentPending)
            .setColor(snapshot.accentColor)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .setCategory(Notification.CATEGORY_STATUS)
            .setOnlyAlertOnce(true)
            .setOngoing(!isFinalSummary)
            .setAutoCancel(isFinalSummary)

        if (!isFinalSummary) {
            builder.setRequestPromotedOngoing(true)
            if (snapshot.shortCriticalText.isNotBlank()) {
                builder.setShortCriticalText(snapshot.shortCriticalText)
            }
        }

        if (snapshot.progressMax > 0 && !isFinalSummary) {
            val progressStyle = Notification.ProgressStyle()
                .setStyledByProgress(false)
                .setProgress(snapshot.progressCurrent.coerceIn(0, snapshot.progressMax))

            if (snapshot.progressMax == 90) {
                // Two 45-minute football halves with a halftime marker point
                progressStyle.addProgressSegment(
                    Notification.ProgressStyle.Segment(45).setColor(snapshot.accentColor)
                )
                progressStyle.addProgressPoint(
                    Notification.ProgressStyle.Point(45).setColor(snapshot.accentColor)
                )
                progressStyle.addProgressSegment(
                    Notification.ProgressStyle.Segment(45).setColor(snapshot.accentColor)
                )
            } else {
                progressStyle.addProgressSegment(
                    Notification.ProgressStyle.Segment(snapshot.progressMax).setColor(snapshot.accentColor)
                )
            }
            builder.setStyle(progressStyle)
        } else {
            val bigBody = buildList {
                if (snapshot.subtitle.isNotBlank()) add(snapshot.subtitle)
                addAll(snapshot.expandedLines)
            }.distinct().joinToString("\n")
            builder.setStyle(Notification.BigTextStyle().bigText(bigBody))
        }

        builder.addAction(
            Notification.Action.Builder(null, "Open in Flash", contentPending).build()
        )
        if (!isFinalSummary) {
            builder.addAction(
                Notification.Action.Builder(null, "Unpin", stopPending).build()
            )
        }

        return builder.build()
    }

    private fun buildCustomRemoteViewsScoreboard(
        context: Context,
        snapshot: FlashNativeRepository.LiveActivitySnapshot,
        contentPending: PendingIntent,
        stopPending: PendingIntent,
        isFinalSummary: Boolean,
    ): Notification {
        val pkg = context.packageName

        val collapsed = RemoteViews(pkg, R.layout.notif_live_collapsed).apply {
            setTextViewText(R.id.notif_collapsed_title, snapshot.title)
            setTextViewText(R.id.notif_collapsed_sub, snapshot.subtitle)
            setTextViewText(R.id.notif_collapsed_badge, snapshot.badgeText.ifBlank { "LIVE" })
        }

        val detailBody = snapshot.expandedLines.takeIf { it.isNotEmpty() }?.joinToString("  ·  ")
            ?: snapshot.subtitle
        val leftLabel = "${snapshot.teamACode} ${snapshot.teamAScore}".trim()
        val rightLabel = "${snapshot.teamBCode} ${snapshot.teamBScore}".trim()

        val expanded = RemoteViews(pkg, R.layout.notif_live_expanded).apply {
            setTextViewText(R.id.notif_exp_eyebrow, snapshot.subtitle.uppercase())
            setTextViewText(R.id.notif_exp_badge, snapshot.badgeText.ifBlank { "LIVE" })
            setTextViewText(R.id.notif_exp_team_a, leftLabel.ifBlank { snapshot.title })
            setTextViewText(R.id.notif_exp_team_b, rightLabel)
            setTextViewText(R.id.notif_exp_details, detailBody)
        }

        val builder = NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_stat_flash)
            .setContentTitle(snapshot.title)
            .setContentText(snapshot.subtitle)
            .setContentIntent(contentPending)
            .setStyle(NotificationCompat.DecoratedCustomViewStyle())
            .setCustomContentView(collapsed)
            .setCustomBigContentView(expanded)
            .setColor(snapshot.accentColor)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setCategory(NotificationCompat.CATEGORY_STATUS)
            .setPriority(NotificationCompat.PRIORITY_DEFAULT)
            .setOnlyAlertOnce(true)
            .setSilent(true)
            .setOngoing(!isFinalSummary)
            .setAutoCancel(isFinalSummary)
            .addAction(0, "Open in Flash", contentPending)

        if (!isFinalSummary) {
            builder.addAction(0, "Unpin", stopPending)
        }

        return builder.build()
    }
}
