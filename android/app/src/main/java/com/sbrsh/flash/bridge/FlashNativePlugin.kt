package com.sbrsh.flash.bridge

import android.Manifest
import android.os.Build
import com.getcapacitor.JSObject
import com.getcapacitor.PermissionState
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.getcapacitor.annotation.Permission
import com.getcapacitor.annotation.PermissionCallback
import com.sbrsh.flash.data.FlashPrefsStore
import com.sbrsh.flash.live.LiveTrackerForegroundService
import com.sbrsh.flash.widgets.WidgetSyncWorker

@CapacitorPlugin(
    name = "FlashNative",
    permissions = [
        Permission(
            strings = [Manifest.permission.POST_NOTIFICATIONS],
            alias = "notifications",
        )
    ]
)
class FlashNativePlugin : Plugin() {

    @PluginMethod
    fun syncWidgetPrefs(call: PluginCall) {
        val teamsArr = call.getArray("favTeams")
        val leaguesArr = call.getArray("favLeagues")
        val apiBase = call.getString("apiBaseUrl") ?: FlashPrefsStore.DEFAULT_API_BASE

        val teams = buildList {
            if (teamsArr != null) {
                for (i in 0 until teamsArr.length()) {
                    val s = teamsArr.optString(i).trim()
                    if (s.isNotEmpty()) add(s)
                }
            }
        }
        val leagues = buildList {
            if (leaguesArr != null) {
                for (i in 0 until leaguesArr.length()) {
                    val s = leaguesArr.optString(i).trim()
                    if (s.isNotEmpty()) add(s)
                }
            }
        }

        FlashPrefsStore.saveWidgetPrefs(context, teams, leagues, apiBase)
        WidgetSyncWorker.enqueueImmediateRefresh(context)

        call.resolve(JSObject().put("synced", true))
    }

    @PluginMethod
    fun startLiveTracking(call: PluginCall) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            getPermissionState("notifications") != PermissionState.GRANTED
        ) {
            requestPermissionForAlias("notifications", call, "notificationsPermissionCallback")
            return
        }
        launchLiveTrackerFromCall(call)
    }

    @PermissionCallback
    private fun notificationsPermissionCallback(call: PluginCall) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            getPermissionState("notifications") != PermissionState.GRANTED
        ) {
            call.reject("Notification permission is required to pin live scores to your lock screen.")
            return
        }
        launchLiveTrackerFromCall(call)
    }

    private fun launchLiveTrackerFromCall(call: PluginCall) {
        val id = call.getString("id")?.trim().orEmpty()
        if (id.isEmpty()) {
            call.reject("Missing target match or session id")
            return
        }
        val cfg = FlashPrefsStore.LiveTrackingConfig(
            active = true,
            kind = call.getString("kind", "football") ?: "football",
            id = id,
            rawId = call.getString("rawId", id) ?: id,
            seriesId = call.getString("seriesId", "") ?: "",
            leagueSlug = call.getString("leagueSlug", "") ?: "",
            sessionCode = call.getString("sessionCode", "") ?: "",
            title = call.getString("title", "Flash Live") ?: "Flash Live",
            subtitle = call.getString("subtitle", "") ?: "",
            shortText = call.getString("shortText", "FLASH LIVE") ?: "FLASH LIVE",
            deepLink = call.getString("deepLink", "flash://open") ?: "flash://open",
            apiBaseUrl = call.getString("apiBaseUrl", FlashPrefsStore.getApiBaseUrl(context))
                ?: FlashPrefsStore.DEFAULT_API_BASE,
            startedAtMs = System.currentTimeMillis(),
        )
        LiveTrackerForegroundService.start(context, cfg)
        call.resolve(
            JSObject()
                .put("tracking", true)
                .put("id", cfg.id)
                .put("kind", cfg.kind)
        )
    }

    @PluginMethod
    fun stopLiveTracking(call: PluginCall) {
        LiveTrackerForegroundService.stop(context)
        call.resolve(JSObject().put("tracking", false))
    }

    @PluginMethod
    fun getLiveTrackingState(call: PluginCall) {
        val st = FlashPrefsStore.getLiveTracking(context)
        call.resolve(
            JSObject()
                .put("tracking", st.active)
                .put("id", if (st.active) st.id else null)
                .put("kind", if (st.active) st.kind else null)
                .put("title", if (st.active) st.title else null)
        )
    }
}
