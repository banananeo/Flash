# Preserve line numbers in release crash reports on Google Play Console
-keepattributes SourceFile,LineNumberTable
-renamesourcefileattribute SourceFile

# Keep Capacitor plugins & @PluginMethod reflection entrypoints
-keep @com.getcapacitor.annotation.CapacitorPlugin class * { *; }
-keepclassmembers class * extends com.getcapacitor.Plugin {
    @com.getcapacitor.PluginMethod public *;
    @com.getcapacitor.annotation.PermissionCallback public *;
}

# Keep Flash Native Bridge, Widgets, ActionCallbacks, Workers & ForegroundService
-keep class com.sbrsh.flash.** { *; }

# Keep Jetpack Glance & WorkManager entrypoints
-keep class * extends androidx.glance.appwidget.GlanceAppWidgetReceiver { *; }
-keep class * implements androidx.glance.appwidget.action.ActionCallback { *; }
-keep class * extends androidx.work.CoroutineWorker { *; }
