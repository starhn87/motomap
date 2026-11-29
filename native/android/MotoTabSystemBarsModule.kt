package expo.modules.motomap

import android.os.Build
import android.view.Window
import androidx.core.view.WindowCompat
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class MotoTabSystemBarsModule : Module() {
  private data class NavigationBar(
    val window: Window,
    val lightButtonsBackground: Boolean,
    val contrastEnforced: Boolean,
  )

  private var previous: NavigationBar? = null

  override fun definition() = ModuleDefinition {
    Name("MotoTabSystemBarsModule")

    AsyncFunction("setTheme") { dark: Boolean? ->
      if (dark == null) {
        restoreNavigationBar()
      } else {
        val window = appContext.currentActivity?.window ?: return@AsyncFunction
        val controller = WindowCompat.getInsetsController(window, window.decorView)
        if (previous?.window !== window) {
          previous = NavigationBar(
            window,
            controller.isAppearanceLightNavigationBars,
            Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q && window.isNavigationBarContrastEnforced,
          )
        }
        // 3버튼의 대비 배경을 없애고, 지도나 본문 테마에 맞춰 시스템 버튼을 읽을 수 있게 한다.
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) window.isNavigationBarContrastEnforced = false
        controller.isAppearanceLightNavigationBars = !dark
      }
    }.runOnQueue(Queues.MAIN)

    OnActivityDestroys { previous = null }
  }

  private fun restoreNavigationBar() {
    val original = previous ?: return
    previous = null
    val window = original.window
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      window.isNavigationBarContrastEnforced = original.contrastEnforced
    }
    WindowCompat.getInsetsController(window, window.decorView)
      .isAppearanceLightNavigationBars = original.lightButtonsBackground
  }
}
