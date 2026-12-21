package com.sbrsh.flash

import android.content.Intent
import android.graphics.Color
import android.os.Bundle
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import com.getcapacitor.BridgeActivity
import com.sbrsh.flash.bridge.FlashNativePlugin
import org.json.JSONObject
import kotlin.math.roundToInt

class MainActivity : BridgeActivity() {

    private var lastTopCssPx: Int = 0
    private var lastBottomCssPx: Int = 0
    private var pendingDeepLink: String? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        registerPlugin(FlashNativePlugin::class.java)
        super.onCreate(savedInstanceState)

        WindowCompat.setDecorFitsSystemWindows(window, false)
        @Suppress("DEPRECATION")
        window.statusBarColor = Color.TRANSPARENT
        @Suppress("DEPRECATION")
        window.navigationBarColor = Color.TRANSPARENT
        WindowCompat.getInsetsController(window, window.decorView).apply {
            // Flash uses Nordic Daylight (#F8FAFC) light surfaces -> dark status & nav bar icons
            isAppearanceLightStatusBars = true
            isAppearanceLightNavigationBars = true
        }

        setupWindowInsetsInjection()
        captureIntentDeepLink(intent)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        captureIntentDeepLink(intent)
    }

    override fun onResume() {
        super.onResume()
        pushCssSafeInsets()
        flushPendingDeepLink()
    }

    private fun setupWindowInsetsInjection() {
        val rootView = window.decorView
        ViewCompat.setOnApplyWindowInsetsListener(rootView) { _, windowInsets ->
            val bars = windowInsets.getInsets(
                WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout()
            )
            val density = resources.displayMetrics.density.coerceAtLeast(1f)
            val topPx = (bars.top / density).roundToInt().coerceAtLeast(0)
            val bottomPx = (bars.bottom / density).roundToInt().coerceAtLeast(0)

            if (topPx != lastTopCssPx || bottomPx != lastBottomCssPx) {
                lastTopCssPx = topPx
                lastBottomCssPx = bottomPx
                pushCssSafeInsets()
            }
            windowInsets
        }
    }

    private fun pushCssSafeInsets() {
        val wv = bridge?.webView ?: return
        val top = lastTopCssPx
        val bottom = lastBottomCssPx
        val js = """
            (function(){
              var r = document.documentElement;
              if (r) {
                r.style.setProperty('--android-safe-top', '${top}px');
                r.style.setProperty('--android-safe-bottom', '${bottom}px');
              }
            })();
        """.trimIndent()
        wv.post {
            try {
                wv.evaluateJavascript(js, null)
            } catch (_: Exception) {
            }
        }
    }

    private fun captureIntentDeepLink(incoming: Intent?) {
        val dataUri = incoming?.data?.toString()?.trim().orEmpty()
        if (dataUri.isEmpty()) return
        if (dataUri.startsWith("flash://") || dataUri.startsWith("https://")) {
            pendingDeepLink = dataUri
            flushPendingDeepLink()
        }
    }

    private fun flushPendingDeepLink() {
        val target = pendingDeepLink ?: return
        val wv = bridge?.webView ?: return
        val escaped = JSONObject.quote(target)
        val js = """
            (function(){
              if (typeof window.__flashHandleDeepLink === 'function') {
                window.__flashHandleDeepLink($escaped);
                return 'handled';
              }
              return 'pending';
            })();
        """.trimIndent()

        wv.postDelayed({
            try {
                wv.evaluateJavascript(js) { res ->
                    if (res != null && res.contains("handled")) {
                        if (pendingDeepLink == target) pendingDeepLink = null
                    }
                }
            } catch (_: Exception) {
            }
        }, 180L)
    }
}
