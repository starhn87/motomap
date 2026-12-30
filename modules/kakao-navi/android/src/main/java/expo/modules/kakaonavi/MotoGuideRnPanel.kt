package expo.modules.kakaonavi

import android.graphics.Color
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import android.widget.FrameLayout
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import com.facebook.react.ReactApplication
import com.facebook.react.interfaces.fabric.ReactSurface
import java.util.UUID

internal const val PANEL_TOAST_MS = 2_200L

internal interface MotoGuideControls {
  val expanded: Boolean
  fun load()
  fun update(values: Map<String, Any?>)
  fun setExpanded(expand: Boolean)
  /** [notice]는 메뉴를 펼치면 바로 내리는 안내 문구다. */
  fun toast(text: String, durationMs: Long = PANEL_TOAST_MS, notice: Boolean = false)
  fun destroy()
}

internal class MotoGuideRnPanel(
  private val screen: KakaoGuideActivity,
  private val root: FrameLayout,
  private val emit: (Bundle) -> Unit,
  private val onReady: (Boolean) -> Unit,
  private val onAction: (String, Float?) -> Unit,
  private val onExpanded: () -> Unit,
) : MotoGuideControls {
  val token: String = UUID.randomUUID().toString()
  private val handler = Handler(Looper.getMainLooper())
  private val timeout = Runnable { if (!closed && !ready) onReady(false) }
  private val reactHost = (screen.application as ReactApplication).reactHost
    ?: error("ReactHost is unavailable")
  private var surface: ReactSurface? = null
  private var ready = false
  private var landscapeShortcutStep = 0
  private var twoShortcuts = false
  private var zoomSurfaceReady = false
  private var lookupFullWidth = false
  private var lookupToBottom = false
  private var stableLookupHost = false
  var dockLandscapeFooter = false
    private set

  val landscapeFooterOcclusion: Int
    get() = if (dockLandscapeFooter) GUIDE_DOCKED_FOOTER_HEIGHT_DP else GUIDE_LANDSCAPE_FOOTER_OCCLUSION_DP
  private var guideSoftInputMode: Int? = null
  private var previousSoftInputMode: Int? = null
  private var closed = false
  private var state: Map<String, Any?> = emptyMap()
  private var traffic: MotoTrafficSnapshot? = null
  private val overlayLocation = IntArray(2)
  private var fuelShortcut: View? = null
  private var searchShortcut: View? = null
  private var recenterButton: View? = null
  override var expanded = false
    private set

  private val overlay = object : FrameLayout(screen) {
    override fun dispatchTouchEvent(event: MotionEvent): Boolean {
      if (!expanded && previousSoftInputMode == null && event.actionMasked == MotionEvent.ACTION_DOWN) {
        val x = event.x - if (stableLookupHost) root.paddingLeft else 0
        val chromeWidth = width - if (stableLookupHost) root.paddingLeft + root.paddingRight else 0
        val chromeHeight = height - if (stableLookupHost) root.paddingBottom else 0
        val landscape = chromeWidth > chromeHeight
        val footer = if (landscape) landscapeFooterOcclusion else GUIDE_FOOTER_OCCLUSION_DP
        val footerGap = if (landscape && dockLandscapeFooter) 0 else 8
        val inBar = event.y >= chromeHeight - dp(footer) && event.y < chromeHeight - dp(footerGap) &&
          x in dp(12)..(chromeWidth - dp(12))
        val browsing = state["showRecenter"] == true
        val recenterBottom = if (landscape) footer + 10 else 84
        // 버튼은 글자 크기만큼 넓어지므로 실제 폭을 따른다.
        val recenterHalfWidth = (if (browsing) visibleButton("현재 위치로", recenterButton)?.also { recenterButton = it }?.width else null)
          ?.let { it / 2f + dp(2) } ?: dp(68)
        val inRecenter = browsing &&
          event.y in (chromeHeight - dp(recenterBottom + 44))..(chromeHeight - dp(recenterBottom)) &&
          kotlin.math.abs(x - chromeWidth / 2f) <= recenterHalfWidth
        fun inButton(left: Float, top: Float) = x >= left && x < left + dp(48) &&
          event.y >= top && event.y < top + dp(48)
        val inShortcuts = shortcutsAvailable() && if (landscape) {
          val rowTop = chromeHeight - dp(footer + 8 + 48)
          val step = landscapeShortcutStep
          if (step > 0) {
            inButton(dp(12), rowTop) || inButton(dp(12 + step), rowTop) ||
              (!twoShortcuts && inButton(dp(12 + 2 * step), rowTop))
          } else {
            inButton(dp(12), rowTop) || inButton(dp(66), rowTop) || inButton(dp(12), rowTop - dp(54))
          }
        } else {
          val rightColumn = chromeWidth - dp(60)
          val top = portraitShortcutTop(browsing)
          inButton(rightColumn, top) || inButton(rightColumn, portraitFuelTop(browsing)) ||
            (!twoShortcuts && inButton(rightColumn, top + dp(120)))
        }
        val zoomBottom = chromeHeight - dp(footer + 8)
        val zoomLeft = chromeWidth - dp(60)
        val inZoom = zoomAvailable() &&
          (inButton(zoomLeft, zoomBottom - dp(104)) || inButton(zoomLeft, zoomBottom - dp(48)))
        if (!inBar && !inRecenter && !inShortcuts && !inZoom) return false
      }
      return super.dispatchTouchEvent(event)
    }
  }

  override fun load() {
    val initial = Bundle().apply { putString("token", token) }
    val next = reactHost.createSurface(screen, "MotoMapAndroidGuide", initial)
    surface = next
    val view = requireNotNull(next.view)
    view.setBackgroundColor(Color.TRANSPARENT)
    overlay.addView(view, FrameLayout.LayoutParams(-1, -1))
    overlay.addOnLayoutChangeListener { _, left, top, right, bottom, oldLeft, oldTop, oldRight, oldBottom ->
      if (left != oldLeft || top != oldTop || right != oldRight || bottom != oldBottom) publish()
    }
    root.addView(overlay, FrameLayout.LayoutParams(-1, -1))
    handler.postDelayed(timeout, 3_000)
    next.start()
  }

  fun connect(key: String): Bundle? = if (accepts(key)) snapshot() else null

  fun didRender(key: String) {
    if (!accepts(key) || ready) return
    ready = true
    handler.removeCallbacks(timeout)
    onReady(true)
  }

  fun action(key: String, action: String, value: Float?) {
    if (!accepts(key) || !ready) return
    if (action == "lookupOverlay") {
      if ((value == 1f || value == 2f || value == 3f) && previousSoftInputMode == null && shortcutsAvailable()) {
        previousSoftInputMode = screen.window.attributes.softInputMode
        lookupFullWidth = value == 2f || value == 3f
        lookupToBottom = value == 3f
        updateLookupBounds()
        if (!stableLookupHost) screen.window.setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE)
      } else if (value == 0f) endLookup()
      return
    }
    if (previousSoftInputMode != null) return
    when (action) {
      "shortcutsSurface" -> {
        val stable = value == 5f || value == 6f
        val footerChanged = dockLandscapeFooter != (value == 6f)
        dockLandscapeFooter = value == 6f
        if (stable && !stableLookupHost) {
          stableLookupHost = true
          guideSoftInputMode = screen.window.attributes.softInputMode
          screen.window.setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_NOTHING)
          updateLookupBounds()
        }
        twoShortcuts = value == 3f || value == 4f || stable
        zoomSurfaceReady = value == 4f || stable
        landscapeShortcutStep = when (value) {
          2f, 3f, 4f, 5f, 6f -> 62
          1f -> 54
          else -> 0
        }
        if (footerChanged) {
          publish()
          root.invalidate()
        }
      }
      "menu" -> setExpanded(!expanded)
      "volume" -> value?.takeIf { it.isFinite() }?.let { onAction(action, it.coerceIn(0f, 1f)) }
      "routeEdit" -> if (state["canRouteEdit"] == true && state["busy"] != true) {
        setExpanded(false)
        onAction(action, null)
      }
      "fuel", "search", "voice" -> if (shortcutsAvailable()) onAction(action, null)
      "zoomIn", "zoomOut" -> if (zoomAvailable()) onAction(action, null)
      "refresh", "recenter", "end" -> {
        setExpanded(false)
        onAction(action, null)
      }
    }
  }

  private fun accepts(key: String) = !closed && token == key

  val lookupOpen: Boolean
    get() = previousSoftInputMode != null

  fun handleLookupBack(): Boolean {
    if (previousSoftInputMode == null) return false
    reactHost.onBackPressed()
    return true
  }

  private fun endLookup() {
    val softInputMode = previousSoftInputMode ?: return
    previousSoftInputMode = null
    lookupFullWidth = false
    lookupToBottom = false
    updateLookupBounds()
    if (!stableLookupHost) screen.window.setSoftInputMode(softInputMode)
  }

  fun updateLookupBounds() {
    val params = overlay.layoutParams as? FrameLayout.LayoutParams ?: return
    val fullWidth = stableLookupHost || lookupFullWidth
    val left = if (fullWidth) -root.paddingLeft else 0
    val right = if (fullWidth) -root.paddingRight else 0
    val bottom = if (stableLookupHost || lookupToBottom) -root.paddingBottom else 0
    root.clipToPadding = !fullWidth
    if (params.leftMargin == left && params.rightMargin == right && params.bottomMargin == bottom) return
    // 조회 배경만 시스템 여백까지 넓히고 SDK 지도는 기존 안전 영역에 둔다.
    params.leftMargin = left
    params.rightMargin = right
    params.bottomMargin = bottom
    overlay.layoutParams = params
    publish()
  }

  private fun shortcutsAvailable() =
    ready && !expanded && state["canRouteEdit"] == true && state["busy"] != true &&
      state["shortcutsHidden"] != true && (state["status"] as? String).isNullOrEmpty()

  private fun zoomAvailable() = ready && zoomSurfaceReady && !expanded && state["showZoom"] == true

  override fun update(values: Map<String, Any?>) {
    if (state == values) return
    state = values
    publish()
  }

  fun updateTraffic(value: MotoTrafficSnapshot?) {
    if (traffic == value) return
    traffic = value
    publish()
  }

  override fun setExpanded(expand: Boolean) {
    if (!ready || expanded == expand) return
    expanded = expand
    publish()
    onExpanded()
  }

  override fun toast(text: String, durationMs: Long, notice: Boolean) {
    if (ready) emit(Bundle().apply {
      putString("token", token)
      putString("toast", text)
      putDouble("toastMs", durationMs.toDouble())
      putBoolean("notice", notice)
    })
  }

  private fun publish() {
    if (!closed) emit(snapshot())
  }

  private fun portraitShortcutTop(browsing: Boolean): Float {
    val insets = ViewCompat.getRootWindowInsets(root)?.getInsetsIgnoringVisibility(
      WindowInsetsCompat.Type.statusBars() or WindowInsetsCompat.Type.displayCutout(),
    )
    val statusBelowRoot = ((insets?.top ?: root.paddingTop) - root.paddingTop).coerceAtLeast(0)
    val bannerOffset = if (browsing) 54 else 0
    return statusBelowRoot + dp(TURN_CARD_EDGE_INSET_DP + bannerOffset)
  }

  private fun portraitFuelTop(browsing: Boolean) = portraitShortcutTop(browsing) + dp(if (twoShortcuts) 54 else 66)

  fun portraitFuelBounds(
    includeCovered: Boolean = false,
    reserveTravel: Boolean = false,
    drivingPosition: Boolean = false,
    requireVisibleShortcut: Boolean = false,
  ): GuideFuelButtonBounds? {
    if (!ready || state["canRouteEdit"] != true || state["shortcutsHidden"] == true || (!includeCovered && (expanded || previousSoftInputMode != null))) return null
    val width = overlay.width - if (stableLookupHost) root.paddingLeft + root.paddingRight else 0
    val height = overlay.height - if (stableLookupHost) root.paddingBottom else 0
    if (width <= 0 || width > height) return null
    overlay.getLocationOnScreen(overlayLocation)
    val left = overlayLocation[0] + (if (stableLookupHost) root.paddingLeft else 0) + width - dp(60)
    val top = overlayLocation[1] + portraitFuelTop(!reserveTravel && !drivingPosition && state["showRecenter"] == true)
    val size = dp(48)
    val bottom = if (reserveTravel) overlayLocation[1] + portraitFuelTop(true) + size else top + size
    val reservedBottom = if (!reserveTravel && !drivingPosition && zoomAvailable()) 84 + 104 else GUIDE_FOOTER_OCCLUSION_DP
    val bottomLimit = overlayLocation[1] + height - dp(reservedBottom + 8)
    // 조작 영역은 실제 버튼을 따르며, 막대에는 버튼이 가장 내려오는 자리까지 비워 둔다.
    val shortcut = if (reserveTravel || drivingPosition) null else visibleFuelShortcut()
    if (requireVisibleShortcut && shortcut == null) return null
    val button = shortcut?.let { view ->
      view.getLocationOnScreen(overlayLocation)
      val x = overlayLocation[0].toFloat()
      val y = overlayLocation[1].toFloat()
      GuideScreenBounds(x, y, x + view.width, y + view.height)
    } ?: GuideScreenBounds(left, top, left + size, bottom)
    return GuideFuelButtonBounds(button, bottomLimit)
  }

  /** 검색 버튼이 지금 그려질 자리. [container] 안의 좌표다. */
  fun searchShortcutBounds(container: View): GuideScreenBounds? {
    val button = visibleButton("길안내 장소 검색", searchShortcut).also { searchShortcut = it } ?: return null
    button.getLocationInWindow(overlayLocation)
    val x = overlayLocation[0].toFloat()
    val y = overlayLocation[1].toFloat()
    container.getLocationInWindow(overlayLocation)
    val left = x - overlayLocation[0]
    val top = y - overlayLocation[1]
    return GuideScreenBounds(left, top, left + button.width, top + button.height)
  }

  /** 둘러보기에서 가운데 뜨는 '현재 위치로' 버튼. */
  fun recenterBounds(): GuideScreenBounds? {
    if (state["showRecenter"] != true) return null
    val button = visibleButton("현재 위치로", recenterButton).also { recenterButton = it } ?: return null
    button.getLocationOnScreen(overlayLocation)
    val x = overlayLocation[0].toFloat()
    val y = overlayLocation[1].toFloat()
    return GuideScreenBounds(x, y, x + button.width, y + button.height)
  }

  private fun visibleFuelShortcut() = visibleButton("주변 주유소", fuelShortcut).also { fuelShortcut = it }

  private fun visibleButton(label: String, known: View?): View? {
    fun matches(view: View) = view.isShown && view.width > 0 && view.height > 0 &&
      view.getTag(com.facebook.react.R.id.accessibility_label) == label
    fun find(view: View): View? {
      if (!view.isShown) return null
      if (matches(view)) return view
      if (view is ViewGroup) for (index in 0 until view.childCount) {
        find(view.getChildAt(index))?.let { return it }
      }
      return null
    }
    known?.takeIf(::matches)?.let { return it }
    // Fabric은 접근성 라벨을 태그에 두므로 네이티브 contentDescription 검색에서 누락될 수 있다.
    return find(overlay)
  }

  private fun snapshot() = Bundle().apply {
    putString("token", token)
    putBoolean("expanded", expanded)
    putBoolean("landscape", overlay.width > overlay.height)
    putBoolean("dockLandscapeFooter", dockLandscapeFooter)
    if (stableLookupHost || lookupFullWidth) {
      putDouble("lookupLeftInset", (root.paddingLeft / dp(1)).toDouble())
      putDouble("lookupRightInset", (root.paddingRight / dp(1)).toDouble())
    }
    if (stableLookupHost || lookupToBottom) putDouble("lookupBottomInset", (root.paddingBottom / dp(1)).toDouble())
    putDouble("portraitShortcutTop", (portraitShortcutTop(state["showRecenter"] == true) / dp(1)).toDouble())
    putBundle("state", Bundle().apply {
      for ((key, value) in state) when (value) {
        is String -> putString(key, value)
        is Number -> putDouble(key, value.toDouble())
        is Boolean -> putBoolean(key, value)
        null -> Unit
      }
    })
    traffic?.let { data ->
      putBundle("traffic", Bundle().apply {
        putIntArray("colors", data.colors.toIntArray())
        putIntArray("blockedSamples", data.blockedSamples.toIntArray())
        putInt("unknownColor", data.unknownColor)
        putDouble("fraction", data.fraction.toDouble())
        putDouble("sampledFraction", data.sampledFraction.toDouble())
        putInt("routeGeneration", data.routeGeneration)
        putBoolean("positioned", data.positioned)
        putBoolean("hasVerifiedPosition", data.hasVerifiedPosition)
        putBoolean("gpsAvailable", data.gpsAvailable)
        putBoolean("visible", data.visible)
        putInt("height", data.height)
      })
    }
  }

  override fun destroy() {
    if (closed) return
    closed = true
    endLookup()
    guideSoftInputMode?.let { screen.window.setSoftInputMode(it) }
    stableLookupHost = false
    root.clipToPadding = true
    ready = false
    fuelShortcut = null
    searchShortcut = null
    recenterButton = null
    handler.removeCallbacks(timeout)
    surface?.let {
      it.stop()
      it.detach()
    }
    surface = null
    root.removeView(overlay)
    overlay.removeAllViews()
  }

  private fun dp(value: Int): Float = value * root.resources.displayMetrics.density
}
