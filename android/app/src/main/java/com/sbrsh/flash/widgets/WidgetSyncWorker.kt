package com.sbrsh.flash.widgets

import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import androidx.glance.GlanceId
import androidx.glance.action.ActionParameters
import androidx.glance.appwidget.action.ActionCallback
import androidx.glance.appwidget.updateAll
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import com.sbrsh.flash.data.FlashNativeRepository
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.launch
import java.util.concurrent.TimeUnit

class WidgetSyncWorker(
    appContext: Context,
    workerParams: WorkerParameters,
) : CoroutineWorker(appContext, workerParams) {

    override suspend fun doWork(): Result {
        return try {
            refreshAllWidgets(applicationContext)
            Result.success()
        } catch (_: Exception) {
            Result.retry()
        }
    }

    companion object {
        private const val PERIODIC_WORK_NAME = "flash_widget_periodic_sync"
        private const val IMMEDIATE_WORK_NAME = "flash_widget_immediate_sync"
        private val quickScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

        fun schedulePeriodicSync(context: Context) {
            val constraints = Constraints.Builder()
                .setRequiredNetworkType(NetworkType.CONNECTED)
                .build()
            val req = PeriodicWorkRequestBuilder<WidgetSyncWorker>(15, TimeUnit.MINUTES)
                .setConstraints(constraints)
                .build()
            WorkManager.getInstance(context.applicationContext).enqueueUniquePeriodicWork(
                PERIODIC_WORK_NAME,
                ExistingPeriodicWorkPolicy.KEEP,
                req,
            )
        }

        fun cancelPeriodicSyncIfNoWidgets(context: Context) {
            val appCtx = context.applicationContext
            val mgr = AppWidgetManager.getInstance(appCtx)
            val scoresIds = mgr.getAppWidgetIds(ComponentName(appCtx, LiveScoresWidgetReceiver::class.java))
            val f1Ids = mgr.getAppWidgetIds(ComponentName(appCtx, F1WidgetReceiver::class.java))
            if (scoresIds.isEmpty() && f1Ids.isEmpty()) {
                WorkManager.getInstance(appCtx).cancelUniqueWork(PERIODIC_WORK_NAME)
            }
        }

        fun enqueueImmediateRefresh(context: Context) {
            val appCtx = context.applicationContext
            // Trigger immediate in-process update for sub-second feedback while app is open
            quickScope.launch {
                runCatching { refreshAllWidgets(appCtx) }
            }
            val constraints = Constraints.Builder()
                .setRequiredNetworkType(NetworkType.CONNECTED)
                .build()
            val req = OneTimeWorkRequestBuilder<WidgetSyncWorker>()
                .setConstraints(constraints)
                .build()
            WorkManager.getInstance(appCtx).enqueueUniqueWork(
                IMMEDIATE_WORK_NAME,
                ExistingWorkPolicy.REPLACE,
                req,
            )
        }

        suspend fun refreshAllWidgets(context: Context) = coroutineScope {
            val appCtx = context.applicationContext
            val mgr = AppWidgetManager.getInstance(appCtx)
            val hasScores = mgr.getAppWidgetIds(ComponentName(appCtx, LiveScoresWidgetReceiver::class.java)).isNotEmpty()
            val hasF1 = mgr.getAppWidgetIds(ComponentName(appCtx, F1WidgetReceiver::class.java)).isNotEmpty()

            val jobs = buildList {
                if (hasScores) {
                    add(async { FlashNativeRepository.fetchWidgetMatches(appCtx, "auto", 4) })
                    add(async { FlashNativeRepository.fetchWidgetMatches(appCtx, "football", 4) })
                    add(async { FlashNativeRepository.fetchWidgetMatches(appCtx, "cricket", 4) })
                }
                if (hasF1) {
                    add(async { FlashNativeRepository.fetchF1WidgetData(appCtx) })
                }
            }
            jobs.forEach { runCatching { it.await() } }

            if (hasScores) runCatching { LiveScoresGlanceWidget().updateAll(appCtx) }
            if (hasF1) runCatching { F1WeekendGlanceWidget().updateAll(appCtx) }
        }
    }
}

class RefreshWidgetAction : ActionCallback {
    override suspend fun onAction(
        context: Context,
        glanceId: GlanceId,
        parameters: ActionParameters,
    ) {
        WidgetSyncWorker.refreshAllWidgets(context)
    }
}
