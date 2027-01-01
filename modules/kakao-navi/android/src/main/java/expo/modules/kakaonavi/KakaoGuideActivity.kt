package expo.modules.kakaonavi

import android.animation.ValueAnimator
import android.app.Application
import android.content.Context
import android.graphics.Canvas
import android.graphics.BitmapFactory
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.Rect
import android.graphics.RectF
import android.graphics.Typeface
import android.graphics.drawable.ColorDrawable
import android.graphics.drawable.Drawable
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.PaintDrawable
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.text.Layout
import android.text.TextPaint
import android.util.TypedValue
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup
import android.view.ViewTreeObserver
import android.view.animation.AlphaAnimation
import android.view.animation.Animation
import android.view.animation.AccelerateDecelerateInterpolator
import android.view.animation.DecelerateInterpolator
import android.view.animation.LinearInterpolator
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.TextView
import android.view.WindowManager
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import androidx.constraintlayout.widget.ConstraintLayout
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.animation.doOnEnd
import com.google.android.gms.location.CurrentLocationRequest
import com.google.android.gms.location.LocationServices
import com.google.android.gms.location.Priority
import com.google.android.gms.tasks.CancellationTokenSource
import com.facebook.react.ReactApplication
import com.facebook.react.ReactHost
import com.kakaomobility.knsdk.KNRGCode
import com.kakaomobility.knsdk.KNCarType
import com.kakaomobility.knsdk.KNLanguageType
import com.kakaomobility.knsdk.KNRouteAvoidOption
import com.kakaomobility.knsdk.KNRoutePriority
import com.kakaomobility.knsdk.KNSDK
import com.kakaomobility.knsdk.R as NaviResources
import com.kakaomobility.knsdk.common.gps.KNGPSData
import com.kakaomobility.knsdk.common.gps.KNGPSReceiver
import com.kakaomobility.knsdk.common.objects.KNError
import com.kakaomobility.knsdk.common.objects.KNPOI
import com.kakaomobility.knsdk.common.util.FloatPoint
import com.kakaomobility.knsdk.common.util.IntPoint
import com.kakaomobility.knsdk.guidance.knguidance.KNGuideRouteChangeReason
import com.kakaomobility.knsdk.guidance.knguidance.KNGuideState
import com.kakaomobility.knsdk.guidance.knguidance.KNGuidance
import com.kakaomobility.knsdk.guidance.knguidance.KNDriveGuidance
import com.kakaomobility.knsdk.guidance.knguidance.KNGuidance_CitsGuideDelegate
import com.kakaomobility.knsdk.guidance.knguidance.KNGuidance_GuideStateDelegate
import com.kakaomobility.knsdk.guidance.knguidance.KNGuidance_LocationGuideDelegate
import com.kakaomobility.knsdk.guidance.knguidance.KNGuidance_RouteGuideDelegate
import com.kakaomobility.knsdk.guidance.knguidance.KNGuidance_SafetyGuideDelegate
import com.kakaomobility.knsdk.guidance.knguidance.KNGuidance_VoiceGuideDelegate
import com.kakaomobility.knsdk.guidance.knguidance.citsguide.KNGuide_Cits
import com.kakaomobility.knsdk.guidance.knguidance.common.KNLocation
import com.kakaomobility.knsdk.guidance.knguidance.locationguide.KNGuide_Location
import com.kakaomobility.knsdk.guidance.knguidance.routeguide.KNGuide_Route
import com.kakaomobility.knsdk.guidance.knguidance.routeguide.objects.KNDirection
import com.kakaomobility.knsdk.guidance.knguidance.routeguide.objects.KNLane
import com.kakaomobility.knsdk.guidance.knguidance.routeguide.objects.KNMultiRouteInfo
import com.kakaomobility.knsdk.guidance.knguidance.routeguide.objects.KNRoadEvent
import com.kakaomobility.knsdk.guidance.knguidance.safetyguide.KNGuide_Safety
import com.kakaomobility.knsdk.guidance.knguidance.safetyguide.objects.KNSafety
import com.kakaomobility.knsdk.guidance.knguidance.voiceguide.KNGuide_Voice
import com.kakaomobility.knsdk.map.knmapview.KNMapView
import com.kakaomobility.knsdk.map.knmapview.idl.KNMapPOIEventListener
import com.kakaomobility.knsdk.map.uicustomsupport.renewal.KNMapMarker
import com.kakaomobility.knsdk.trip.knrouteconfiguration.KNRouteConfiguration
import com.kakaomobility.knsdk.trip.kntrip.KNTrip
import com.kakaomobility.knsdk.trip.kntrip.knroute.KNRoute
import com.kakaomobility.knsdk.ui.view.KNNaviView
import com.kakaomobility.knsdk.ui.view.KNMarqueeTextView
import com.kakaomobility.knsdk.map.uicustomsupport.renewal.theme.base.KNMapRouteTheme
import com.kakaomobility.knsdk.ui.component.KNComponentCurPositionView
import com.kakaomobility.knsdk.ui.component.KNComponentMapViewDelegate
import com.kakaomobility.knsdk.ui.component.KNComponentPopupInfoView
import com.kakaomobility.knsdk.ui.component.KNComponentSignView
import com.kakaomobility.knsdk.ui.component.KNDriveLaneView
import com.kakaomobility.knsdk.ui.component.MapViewCameraMode
import com.kakaomobility.knsdk.ui.view.KNNaviView_GuideStateDelegate
import com.kakaomobility.knsdk.ui.view.KNNaviView_StateDelegate
import com.kakaomobility.knsdk.ui.view.KNNaviViewState
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.CodedException
import java.lang.ref.WeakReference
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.acos
import kotlin.math.ceil
import kotlin.math.floor
import kotlin.math.hypot
import kotlin.math.roundToInt
import kotlin.math.sqrt

private const val TRAFFIC_RAIL_WIDTH_DP = 24
private const val TRAFFIC_RAIL_SIDE_INSET_DP = 12
/** 주행 중 회전 카드의 최소 폭. 글자가 기본 크기로 들어가지 않으면 [turnCardMaximum]까지 넓힌다. */
private const val TURN_CARD_WIDTH_DP = 212
/** 글자 오른쪽 끝과 카드 오른쪽 끝 사이. 글자가 길거나 커도 줄이지 않는다. */
private const val TURN_TEXT_END_INSET_DP = 16
/** 세로 화면에서 오른쪽 검색·주유 버튼이 차지하는 폭. 버튼 48dp와 화면 여백 12dp다. */
private const val TURN_CARD_PORTRAIT_END_DP = 60
/** 가로 화면에서 오른쪽 경로 막대와 그 왼쪽에 나란히 놓이는 속도 표지 두 개(각 86dp)가 차지하는 폭. */
private const val TURN_CARD_LANDSCAPE_END_DP = 44 + 86 + 8 + 86
private const val TURN_CARD_CLEARANCE_DP = 8
/** 움직이는 동안 카드의 둥근 모서리와 검색 버튼 사이의 최소 간격. */
private const val TURN_CARD_SHORTCUT_GAP_DP = 4
/** 버튼 때문에 덜 넓어진 카드 안에서 움직이는 문구가 오른쪽에 남기는 여백. */
private const val TURN_LABEL_MOVING_INSET_DP = 8
/** 회전 문구를 줄이는 하한. 이보다 작아져야 들어가는 문구는 쓰지 않는다. */
internal const val MANEUVER_MINIMUM_DP = 14
private const val ARRIVAL_CARD_MAX_WIDTH_DP = 420
internal const val TURN_CARD_EDGE_INSET_DP = 12
private const val LANE_DISTANCE_HEIGHT_DP = 26
private const val LANE_CODE_HEIGHT_DP = 38
private const val LANE_HEIGHT_DP = LANE_DISTANCE_HEIGHT_DP + LANE_CODE_HEIGHT_DP
// 안내 바 68dp와 시스템 내비게이션 영역 위 여백 8dp.
internal const val GUIDE_FOOTER_OCCLUSION_DP = 76
internal const val GUIDE_LANDSCAPE_FOOTER_OCCLUSION_DP = 64
internal const val GUIDE_DOCKED_FOOTER_HEIGHT_DP = 48
internal const val GUIDE_LANDSCAPE_PANEL_WIDTH_DP = 328
private const val SPEED_FRESH_MS = 2_000L
/** 회전 카드가 둘러보기를 오가거나 문구에 맞춰 폭을 바꾸는 시간. 검색·주유 버튼(GuideShortcuts.tsx)과 같다. */
private const val TURN_CARD_DURATION_MS = 270L
/** 문구가 바뀌던 중에 카드가 다시 움직이면 이전 문구를 다 지우는 때. 전환 시간의 비율이다. */
internal const val TURN_LABEL_RESUME_FADE = .3f
/** 복귀하는 회전 카드가 거의 자리를 잡은 뒤에 다음 회전을 보인다. */
private const val NEXT_TURN_DELAY_MS = 205L
private const val NEXT_TURN_DURATION_MS = 140L
private const val LANE_FOOTER_GAP_DP = 12
private const val LANE_LABEL_MINIMUM_DP = 14
/** SDK 토스트가 나타나고 사라지는 시간까지 더한 길이. */
private const val SDK_NOTICE_MS = 3_000L
/** 돌발 표지끼리, 그리고 차로와 버튼 사이의 간격. */
private const val ROAD_SIGN_CLEARANCE_DP = 8
/** 하단 바의 왼쪽 끝. 돌발 표지를 여기에 맞춘다. */
private const val GUIDE_BAR_SIDE_INSET_DP = 12
/** SDK가 돌발 표지를 켜는 가장 먼 거리. 전용도로에서 2.1km, 그 밖의 도로에서는 1.1km다. */
private const val ROAD_EVENT_RANGE_M = 2_100
private const val TURN_SEARCHING_TEXT = "경로 재탐색 중"
private const val TURN_OFF_ROUTE_TEXT = "경로 이탈"
private const val TURN_UNNAMED_TEXT = "다음 지점"

private class TurnCardBackground {
  private val shape = PaintDrawable()
  private var sdkBackground: Drawable? = null
  var color: Int = Color.BLACK
    private set

  fun update(content: View, enabled: Boolean, radius: Float, fallbackColor: Int, transparent: Boolean = false) {
    if (!enabled) {
      if (content.background === shape) content.background = sdkBackground
      return
    }
    if (content.background !== shape) {
      sdkBackground = content.background
      color = when (val background = sdkBackground) {
        is ColorDrawable -> background.color
        is PaintDrawable -> background.paint.color
        is GradientDrawable -> background.color?.defaultColor ?: fallbackColor
        else -> fallbackColor
      }
      shape.setCornerRadius(radius)
      shape.paint.color = if (transparent) Color.TRANSPARENT else color
      content.background = shape
    }
  }
}

private class TurnCardShadow(context: Context, private val radius: Float, private val blur: Float, private val drop: Float) : View(context) {
  private data class Element(
    val view: View,
    val x: Float,
    val y: Float,
    val width: Float,
    val size: Float,
    val contentTop: Int,
    val contentBottom: Int,
  )
  private data class Frame(val bounds: Rect, val elements: List<Element>)
  /** 바뀌기 직전에 그려져 있던 동작 문구. [end]는 카드 왼쪽에서 글자 오른쪽 끝까지다. */
  private class DrawnLabel(val text: String, val paint: TextPaint, val x: Float, val baseline: Float, val end: Float, val alpha: Float)
  private class LabelChange(var old: DrawnLabel?)
  private inner class ElementMotion(from: Element, private val to: Element) {
    val view = to.view
    private val startX = from.x - to.x
    private val startY = from.y - to.y
    private val scale = from.size / to.size
    private val pivotX = view.pivotX
    private val pivotY = view.pivotY
    val roadLabel = view.id == NaviResources.id.cur_direction_marquee_name ||
      view.id == NaviResources.id.cur_direction_name
    val right get() = to.x + view.translationX + to.width * view.scaleX
    val top get() = to.y + view.translationY + to.contentTop * view.scaleY
    val bottom get() = to.y + view.translationY + to.contentBottom * view.scaleY

    init {
      view.pivotX = 0f
      view.pivotY = 0f
    }

    fun update(remaining: Float) {
      val centered = view.id == NaviResources.id.cur_direction_name
      val restX = if (centered) labelRestX else 0f
      val restY = if (centered) labelRestY else 0f
      val horizontal = startX - restX
      val vertical = startY - restY
      // 동작 문구는 거리 줄의 오른쪽으로 이동한 뒤 올라간다. 복귀는 역순이다.
      val acrossRows = roadLabel && horizontal * vertical < 0f
      val first = (2f * remaining - 1f).coerceAtLeast(0f)
      val last = (2f * remaining).coerceAtMost(1f)
      if (acrossRows && horizontal < 0f) {
        view.translationX = restX + horizontal * first
        view.translationY = restY + vertical * last
      } else if (acrossRows) {
        view.translationX = restX + horizontal * last
        view.translationY = restY + vertical * first
      } else {
        view.translationX = restX + horizontal * remaining
        view.translationY = restY + vertical * remaining
      }
      val factor = 1f + (scale - 1f) * remaining
      view.scaleX = factor
      view.scaleY = factor
    }

    /** 글자의 오른쪽 끝을 [limit] 안에 둔다. 카드가 버튼을 피해 덜 넓어진 동안 문구가 밖으로 나가지 않는다. */
    fun keepWithin(limit: Float) {
      val over = right - limit
      if (over > 0f) view.translationX -= over
    }

    fun finish() {
      update(0f)
      // 가운데 맞춤은 같은 프레임을 그리기 전에 카드가 이어받는다.
      view.translationX = 0f
      view.translationY = 0f
      view.pivotX = pivotX
      view.pivotY = pivotY
    }
  }

  private val main = Rect()
  // 카드를 숨긴 동안에도 마지막 높이를 남겨 옆에 놓인 화면 요소가 움직이지 않게 한다.
  var mainHeight = 0
    private set
  /** 둘러보기와 주행 배치를 오가는 전환. 문구에 맞춰 폭만 바꾸는 동안은 아니다. */
  val isTransitioning get() = outgoing != null && !resizing
  private val next = Rect()
  private val lastMain = Rect()
  private val shortcutGap = TURN_CARD_SHORTCUT_GAP_DP * resources.displayMetrics.density
  private val turnContent = listOf(
    NaviResources.id.cur_direction_img,
    NaviResources.id.cur_direction_distance,
    NaviResources.id.cur_direction_unit,
    NaviResources.id.cur_direction_marquee_name,
    NaviResources.id.cur_direction_name,
  )
  private val mainShape = Path()
  private val nextShape = Path()
  private val shapeBounds = RectF()
  private val overlap = radius
  private val upper = FloatArray(8) { radius }
  private val lowerRadius = 12f * resources.displayMetrics.density
  private val lower = floatArrayOf(0f, 0f, 0f, 0f, lowerRadius, lowerRadius, lowerRadius, lowerRadius)
  private val extraHeight = ceil(blur * 2 + drop).toInt()
  private val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
    color = Color.BLACK
    setShadowLayer(blur, 0f, drop, 0x38000000)
  }
  private val underlay = Paint(Paint.ANTI_ALIAS_FLAG)
  private val nextOffset = 5f * resources.displayMetrics.density
  private val foreground = Paint(Paint.ANTI_ALIAS_FLAG).apply {
    setShadowLayer(blur * .7f, 0f, drop, 0x4D000000)
  }
  private var outgoing: Frame? = null
  private var incoming: Frame? = null
  private var progress = 0f
  private var revealNext = false
  private var nextProgress = 1f
  private var movingElements = emptyList<ElementMotion>()
  private var resizing = false
  private var resizedLabel: TextView? = null
  // 아직 그리지 않은 문구 변경과, 폭이 움직이는 동안 사라지는 이전 문구.
  private var labelChange: LabelChange? = null
  private var fading = false
  private var resumed = false
  // 폭이 움직이던 중에 둘러보기로 바뀌면 이어받는, 그때 보이던 새 문구의 진하기.
  private var labelStart = 0f
  private var labelShownAt: Float? = null
  private var outgoingLabel: DrawnLabel? = null
  private var outgoingAlpha = 0f
  private var motion: ValueAnimator? = null
  // 전환 없이 바뀐 카드가 아직 버튼에 막혀 문구를 담지 못하는 동안 숨긴 문구.
  private var heldLabel: TextView? = null
  private var labelRestX = 0f
  private var labelRestY = 0f

  init {
    id = View.generateViewId()
    importantForAccessibility = IMPORTANT_FOR_ACCESSIBILITY_NO
    visibility = INVISIBLE
    // Pie부터는 Path의 그림자도 하드웨어 캔버스에서 그릴 수 있다.
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P) setLayerType(LAYER_TYPE_SOFTWARE, null)
  }

  /** [shortcut]은 세로 화면의 검색 버튼이다. 그리는 순간의 자리를 받아 카드의 모서리가 닿지 않는 데까지만 넓힌다(NAV-211). */
  fun update(mainView: View?, nextView: View?, showNext: Boolean, mainColor: Int, nextColor: Int, shortcut: GuideScreenBounds?) {
    labelChange = null
    releaseLabel()
    lastMain.set(main)
    val from = outgoing
    val to = incoming
    if (from != null && to != null) {
      // 움직이는 글자까지 카드 배경 안에 담고, 카드 크기로 글자를 자르지 않는다.
      // 아직 나타나지 않은 문구는 카드를 넓히지 않는다.
      val right = maxOf(interpolate(from.bounds.right, to.bounds.right),
        to.bounds.left + ceil(movingElements.filter { it.view.alpha > 0f || it.view !== resizedLabel }.maxOfOrNull { it.right } ?: 0f).toInt())
      val movingBottom = movingElements.maxOfOrNull { it.bottom } ?: 0f
      val movingTop = (movingElements.minOfOrNull { it.top } ?: 0f).coerceAtLeast(0f)
      val bottom = maxOf(interpolate(from.bounds.bottom, to.bounds.bottom),
        to.bounds.top + ceil(movingBottom + movingTop).toInt())
      main.set(to.bounds.left, to.bounds.top, right, bottom)
    } else main.readBounds(mainView, mainView?.let(::balancedCardHeight))
    if (shortcut != null && !main.isEmpty) {
      val edge = cardEdgeBesideShortcut(shortcut, main.bottom.toFloat(), radius, shortcutGap)
      if (main.right > edge) {
        main.right = floor(edge).toInt().coerceAtLeast(main.left + 1)
        if (from != null && to != null) {
          val limit = main.width() - TURN_LABEL_MOVING_INSET_DP * resources.displayMetrics.density
          movingElements.forEach { if (it.roadLabel) it.keepWithin(limit) }
        } else if (mainView != null) holdLabel(mainView)
      }
    }
    val mainChanged = main != lastMain
    val nextAlpha = if (showNext) nextProgress else 0f
    nextView?.let { view ->
      val anchor = if (to != null) view.top else mainView?.bottom ?: main.bottom
      val anchorOffset = if (main.isEmpty) 0f else (main.bottom - anchor).toFloat()
      val offset = if (showNext) anchorOffset - nextOffset * (1f - nextProgress) else 0f
      if (view.translationY != offset) view.translationY = offset
      if (view.alpha != nextAlpha) view.alpha = nextAlpha
      val accessibility = if (nextAlpha > 0f) IMPORTANT_FOR_ACCESSIBILITY_AUTO
        else IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS
      if (view.importantForAccessibility != accessibility) view.importantForAccessibility = accessibility
    }
    val nextChanged = next.readBounds(nextView?.takeIf { nextAlpha > 0f })
    val height = if (from != null && to != null) {
      maxOf(from.bounds.bottom, to.bounds.bottom, main.bottom) +
        (nextView?.height?.takeIf { showNext } ?: 0) + extraHeight
    } else {
      maxOf(main.bottom, next.bottom) + extraHeight
    }
    // 안내가 접힐 때 영역을 유지해 전환 시작과 끝에 부모 레이아웃을 다시 계산하지 않는다.
    if (layoutParams.height < height) layoutParams = layoutParams.apply { this.height = height }
    val nextFill = Color.argb((Color.alpha(nextColor) * nextAlpha).roundToInt(),
      Color.red(nextColor), Color.green(nextColor), Color.blue(nextColor))
    if (!mainChanged && !nextChanged && foreground.color == mainColor && underlay.color == nextFill) return
    foreground.color = mainColor
    underlay.color = nextFill
    underlay.setShadowLayer(blur, 0f, drop, (0x38 * nextAlpha).roundToInt() shl 24)
    visibility = if (main.isEmpty) INVISIBLE else VISIBLE
    if (main.isEmpty) return
    mainHeight = main.height()
    mainShape.rewind()
    nextShape.rewind()
    shapeBounds.set(main)
    mainShape.addRoundRect(shapeBounds, upper, Path.Direction.CW)
    if (!next.isEmpty) {
      shapeBounds.set(next)
      shapeBounds.top -= overlap
      nextShape.addRoundRect(shapeBounds, lower, Path.Direction.CW)
    }
    invalidate()
  }

  /** 동작 줄이기에서는 카드가 버튼보다 한두 프레임 먼저 바뀐다. 문구가 카드 밖에 그려지는 동안만 숨긴다. */
  private fun holdLabel(turn: View) {
    val label = turn.findViewById<TextView>(NaviResources.id.cur_direction_name)?.takeIf { it.isShown && it.alpha == 1f } ?: return
    if ((labelEnd(turn, label) ?: return) <= main.width()) return
    label.alpha = 0f
    heldLabel = label
  }

  private fun releaseLabel() {
    heldLabel?.alpha = 1f
    heldLabel = null
  }

  /** 전환이 끝날 때 동작 문구가 놓일 위치. 정상 회전 지시는 0이다. */
  fun setLabelRest(x: Float, y: Float) {
    labelRestX = x
    labelRestY = y
  }

  fun prepareMotion(turn: View, returning: Boolean) {
    val frame = if (ValueAnimator.areAnimatorsEnabled() && turn.isShown && turn.width > 0 && turn.height > 0) {
      capture(turn, if (incoming != null) main else null)
    } else null
    val label = resizedLabel
    val alpha = label?.alpha ?: 1f
    val old = label?.takeIf { alpha <= .01f }?.let { drawnLabel(turn, it) }
    stopMotion()
    outgoing = frame
    if (frame != null && label != null) {
      fading = true
      labelStart = alpha.takeIf { it > .01f } ?: 0f
      outgoingLabel = old
    }
    revealNext = frame != null && returning
    nextProgress = if (revealNext) 0f else 1f
  }

  /**
   * 문구가 바뀌어 카드 폭만 달라질 때 부른다. SDK 카드는 새 폭으로 한 번만 배치하고 배경의 오른쪽 끝을 움직인다.
   * 움직이는 중이면 지금 그려진 폭에서 이어간다.
   */
  fun prepareResize(turn: View) {
    if (main.isEmpty || (outgoing != null && incoming == null)) return
    if (!ValueAnimator.areAnimatorsEnabled() || !turn.isShown) {
      stopMotion()
      return
    }
    val from = Rect(main)
    val change = labelChange
    val resuming = resizing
    val elements = if (movingElements.isEmpty()) emptyList() else capture(turn, main).elements
    val reveal = revealNext && nextProgress == 0f
    stopMotion()
    outgoing = Frame(from, elements)
    resizing = elements.isEmpty()
    if (resizing && change != null) {
      fading = true
      resumed = resuming
      outgoingLabel = change.old
    }
    revealNext = reveal
    nextProgress = if (reveal) 0f else 1f
  }

  /**
   * 동작 문구를 바꾸기 직전에 부른다. 폭이 함께 달라지면 이전 문구를 서서히 지우는 데 쓴다. 폭이 움직이는 중이면 새
   * 문구의 폭이 같아도 보이는 자리에서 다시 시작한다. [maneuver]가 아닌 상태 문구는 거리 자리와 겹치므로 바로 바꾼다.
   */
  fun labelWillChange(turn: View, label: TextView, maneuver: Boolean) {
    val change = labelChange ?: LabelChange(drawnLabel(turn, label)).also { labelChange = it }
    if (!maneuver) change.old = null
    if (resizing && incoming != null) prepareResize(turn)
  }

  /** 지금 보이는 동작 문구. 새 문구가 나타나기 전이면 사라지던 문구를 이어서 쓴다. */
  private fun drawnLabel(turn: View, label: TextView): DrawnLabel? {
    if (label.gravity and Gravity.HORIZONTAL_GRAVITY_MASK == Gravity.CENTER_HORIZONTAL) return null
    val end = labelEnd(turn, label)
    if (label.alpha > .01f && end != null && end <= main.width() + .5f) {
      val group = label.parent as View
      val paint = TextPaint(label.paint).apply { color = label.currentTextColor }
      return DrawnLabel(label.text.toString(), paint, turn.x + group.left + label.x + label.compoundPaddingLeft,
        turn.y + group.top + label.y + label.baseline, end, label.alpha)
    }
    return outgoingLabel?.let { DrawnLabel(it.text, it.paint, it.x, it.baseline, it.end, outgoingAlpha) }
  }

  /** 카드 왼쪽에서 동작 문구의 오른쪽 끝까지. 가운데에 놓인 상태 문구는 옮긴 거리까지 더한다. */
  private fun labelEnd(turn: View, label: TextView): Float? {
    val line = label.layout?.takeIf { it.lineCount > 0 }?.getLineRight(0) ?: return null
    return (label.parent as View).left + label.x + label.compoundPaddingLeft + line
  }

  /** 글자 크기는 그대로 두고, 카드 끝이 닿기 전에 이전 문구를 지우고 새 문구를 다 덮은 뒤에 보인다. */
  private fun fadeLabels(turn: View, time: Float) {
    val label = resizedLabel ?: return
    val from = outgoing ?: return
    val to = incoming ?: return
    if (!resizing) {
      outgoingAlpha = (outgoingLabel?.alpha ?: 0f) * (1f - time / TURN_LABEL_RESUME_FADE).coerceIn(0f, 1f)
      // 보이지 않던 문구는 이전 문구가 다 사라지고 카드가 새 문구를 담은 때부터 보인다.
      val end = movingElements.firstOrNull { it.view === label }?.right ?: 0f
      val fits = end <= interpolate(from.bounds.right, to.bounds.right) - to.bounds.left
      if (labelShownAt == null && (labelStart > 0f || (fits && time >= TURN_LABEL_RESUME_FADE))) labelShownAt = time
      label.alpha = labelShownAt?.let { resumedLabelAlpha(labelStart, time, it) } ?: 0f
      return
    }
    val fade = turnLabelFade(from.bounds.width(), to.bounds.width(), outgoingLabel?.end, labelEnd(turn, label) ?: 0f, resumed)
    outgoingAlpha = (outgoingLabel?.alpha ?: 0f) * (1f - time / fade.outEnd).coerceIn(0f, 1f)
    label.alpha = if (fade.inStart == 0f) 1f else ((time - fade.inStart) / (1f - fade.inStart)).coerceIn(0f, 1f)
  }

  private fun finishLabels() {
    resizedLabel?.alpha = 1f
    resizedLabel = null
    outgoingLabel = null
    outgoingAlpha = 0f
    fading = false
    resumed = false
    labelStart = 0f
    labelShownAt = null
  }

  fun animateTo(turn: View) {
    val from = outgoing ?: return
    if (incoming != null || turn.isLayoutRequested) return
    if (!turn.isShown || turn.width <= 0 || turn.height <= 0) {
      stopMotion()
      return
    }
    val to = capture(turn)
    if (!revealNext && from.bounds == to.bounds) {
      stopMotion()
      return
    }
    incoming = to
    movingElements = to.elements.mapNotNull { target ->
      from.elements.firstOrNull { it.view.id == target.view.id }?.let { ElementMotion(it, target) }
    }
    val content = turn.findViewById<ViewGroup>(NaviResources.id.cur_direction_layout)
    // SDK의 새 레이아웃으로 옮긴 요소가 이전 자리에서도 그려질 수 있도록 한다.
    val cardGroups = listOfNotNull(turn as? ViewGroup, content)
    val clipChildren = (cardGroups + listOfNotNull(turn.parent as? ViewGroup)).filter { it.clipChildren }
    val clipPadding = cardGroups.filter { it.clipToPadding }
    clipChildren.forEach { it.clipChildren = false }
    clipPadding.forEach { it.clipToPadding = false }
    progress = 0f
    movingElements.forEach { it.update(1f) }
    if (fading) {
      resizedLabel = turn.findViewById(NaviResources.id.cur_direction_name)
      fadeLabels(turn, 0f)
    }
    val currentEasing = AccelerateDecelerateInterpolator()
    val nextEasing = DecelerateInterpolator()
    motion = ValueAnimator.ofFloat(0f, 1f).apply {
      duration = if (revealNext) NEXT_TURN_DELAY_MS + NEXT_TURN_DURATION_MS else TURN_CARD_DURATION_MS
      interpolator = LinearInterpolator()
      addUpdateListener {
        val elapsed = it.currentPlayTime
        val time = (elapsed.toFloat() / TURN_CARD_DURATION_MS).coerceAtMost(1f)
        progress = currentEasing.getInterpolation(time)
        if (revealNext) nextProgress = nextEasing.getInterpolation(
          ((elapsed - NEXT_TURN_DELAY_MS).toFloat() / NEXT_TURN_DURATION_MS).coerceIn(0f, 1f),
        )
        movingElements.forEach { element -> element.update(1f - progress) }
        fadeLabels(turn, time)
        invalidate()
      }
      doOnEnd {
        movingElements.forEach { it.finish() }
        movingElements = emptyList()
        finishLabels()
        resizing = false
        clipChildren.forEach { it.clipChildren = true }
        clipPadding.forEach { it.clipToPadding = true }
        outgoing = null
        incoming = null
        motion = null
        revealNext = false
        nextProgress = 1f
        invalidate()
      }
      start()
    }
  }

  fun stopMotion() {
    motion?.cancel()
    releaseLabel()
    finishLabels()
    resizing = false
    outgoing = null
    incoming = null
    revealNext = false
    nextProgress = 1f
  }

  private fun visibleCardChild(group: ViewGroup, id: Int): View? =
    group.findViewById<View>(id)?.takeIf { child ->
      child.visibility == VISIBLE && child.height > 0 && (child !is TextView || !child.text.isNullOrBlank())
    }

  private fun cardChildTop(child: View): Int {
    val text = child as? TextView ?: return 0
    val layout = text.layout?.takeIf { it.lineCount > 0 } ?: return 0
    return (text.totalPaddingTop + layout.getLineTop(0)).coerceIn(0, text.height)
  }

  private fun cardChildBottom(child: View): Int {
    val text = child as? TextView ?: return child.height
    val layout = text.layout?.takeIf { it.lineCount > 0 } ?: return text.height
    return (text.totalPaddingTop + layout.getLineBottom(layout.lineCount - 1)).coerceIn(0, text.height)
  }

  private fun balancedCardHeight(turn: View): Int {
    val group = turn.findViewById<ViewGroup>(NaviResources.id.cur_direction_layout) ?: return turn.height
    var top = Int.MAX_VALUE
    var bottom = 0
    for (id in turnContent) {
      val child = visibleCardChild(group, id) ?: continue
      top = minOf(top, group.top + child.top + cardChildTop(child))
      bottom = maxOf(bottom, group.top + child.top + cardChildBottom(child))
    }
    // 그림자 외곽 안에서 실제 아이콘과 텍스트 줄 위쪽 여백을 아래에도 적용한다.
    return if (top == Int.MAX_VALUE) turn.height else bottom + top.coerceAtLeast(0)
  }

  private fun capture(turn: View, visible: Rect? = null): Frame {
    val content = turn.findViewById<ViewGroup>(NaviResources.id.cur_direction_layout)
    val items = content?.let { group ->
      turnContent.mapNotNull { id ->
        val child = visibleCardChild(group, id) ?: return@mapNotNull null
        val text = child as? TextView
        val layout = text?.layout
        val right = if (text != null && layout != null && layout.lineCount > 0) {
          text.compoundPaddingLeft + layout.getLineRight(0) + text.compoundPaddingRight
        } else {
          child.width.toFloat()
        }
        val x = group.left + child.x
        val y = group.top + child.y
        val size = text?.textSize ?: child.height.toFloat()
        Element(child, x, y, right, size.coerceAtLeast(1f) * child.scaleY, cardChildTop(child), cardChildBottom(child))
      }
    }.orEmpty()
    val bounds = visible?.let(::Rect) ?: Rect(turn.left, turn.top, turn.right, turn.top + balancedCardHeight(turn))
    return Frame(bounds, items)
  }

  private fun interpolate(start: Int, end: Int) = (start + (end - start) * progress).roundToInt()

  private fun Rect.readBounds(view: View?, measuredHeight: Int? = null): Boolean {
    if (view == null || view.visibility != VISIBLE) {
      if (isEmpty) return false
      setEmpty()
    } else {
      val top = view.y.roundToInt()
      val bottom = top + (measuredHeight ?: view.height)
      if (left == view.left && this.top == top && right == view.right && this.bottom == bottom) return false
      set(view.left, top, view.right, bottom)
    }
    return true
  }

  override fun onDraw(canvas: Canvas) {
    canvas.drawPath(nextShape, underlay)
    canvas.drawPath(mainShape, paint)
    canvas.drawPath(mainShape, foreground)
    val label = outgoingLabel?.takeIf { outgoingAlpha > 0f } ?: return
    label.paint.alpha = (255 * outgoingAlpha).roundToInt()
    canvas.drawText(label.text, label.x, label.baseline, label.paint)
  }
}

/**
 * 아랫변이 [bottom]인 카드의 오른쪽 끝이 갈 수 있는 곳. 둥근 모서리([corner])와 동그란 [button] 사이를 [gap] 이상 띄운다.
 * 버튼이 카드 아래로 충분히 비켰으면 제한이 없다.
 */
internal fun cardEdgeBesideShortcut(button: GuideScreenBounds, bottom: Float, corner: Float, gap: Float): Float {
  val radius = (button.right - button.left) / 2
  val reach = radius + corner + gap
  val below = ((button.top + button.bottom) / 2 - (bottom - corner)).coerceAtLeast(0f)
  return if (below >= reach) Float.POSITIVE_INFINITY else button.left + radius + corner - sqrt(reach * reach - below * below)
}

/** 카드 폭이 움직이는 동안 이전 문구가 다 사라지는 때와 새 문구가 나타나기 시작하는 때. 전환 시간의 비율이다. */
internal data class TurnLabelFade(val outEnd: Float, val inStart: Float)

/**
 * 폭이 [from]에서 [to]로 바뀔 때의 문구 전환. 두 문구는 겹치지 않고, 글자 끝([oldEnd], [newEnd])이 카드 밖에 있는 동안은
 * 보이지 않는다. 지울 문구가 없으면([oldEnd]가 null) 새 문구를 들어가는 대로 보인다. [resumed]는 움직이던 중에 또 바뀐 때다.
 */
internal fun turnLabelFade(from: Int, to: Int, oldEnd: Float?, newEnd: Float, resumed: Boolean): TurnLabelFade {
  val change = abs(to - from).toFloat()
  var outEnd = if (resumed) TURN_LABEL_RESUME_FADE else .5f
  var inStart = if (oldEnd == null) 0f else .5f
  if (to < from && oldEnd != null) outEnd = minOf(outEnd, turnCardTime((from - oldEnd) / change)).coerceAtLeast(.05f)
  if (to > from) inStart = maxOf(inStart, turnCardTime((newEnd - from) / change)).coerceAtMost(.9f)
  return TurnLabelFade(outEnd, inStart)
}

/** 흐리던 문구를 [start]에서 이어 진하게 한다. [shownAt]은 나타나기 시작한 때이고 전환 시간의 비율이다. */
internal fun resumedLabelAlpha(start: Float, time: Float, shownAt: Float): Float =
  if (shownAt >= 1f) 1f else start + (1f - start) * ((time - shownAt) / (1f - shownAt)).coerceIn(0f, 1f)

/** 카드가 [progress]만큼 움직인 시각의 비율. AccelerateDecelerateInterpolator의 역함수다. */
internal fun turnCardTime(progress: Float): Float = (acos(1f - 2f * progress.coerceIn(0f, 1f)) / PI).toFloat()

/** 회전을 보여줄 수 없을 때 카드에 쓸 경로 상태. 둘 다 아니면 null이고 [routeDestination]을 쓴다. */
internal fun turnCardStatus(searching: Boolean, offRoute: Boolean): String? = when {
  searching -> TURN_SEARCHING_TEXT
  offRoute -> TURN_OFF_ROUTE_TEXT
  else -> null
}

/** 회전 대신 보여줄 경로의 지점. [short]은 이름이 한 줄에 들어가지 않을 때 쓴다. */
internal data class RouteDestination(val name: String, val short: String, val meters: Int, val via: Boolean = false)

/**
 * 회전 정보가 없을 때 활성 경로에서 아는 값. [remaining]은 지금 위치에서 목적지까지 남은 m이고, 모르면 경로 전체
 * 거리([total])를 쓴다. [vias]는 경로에 놓인 경유지에서 목적지까지 남은 m, [viaNames]는 남은 경유지 이름이다.
 */
internal fun routeDestination(
  remaining: Int?, total: Int, vias: List<Int>, viaNames: List<String?>, goalName: String?,
): RouteDestination? {
  fun named(name: String?, short: String) = name?.trim()?.takeIf { it.isNotEmpty() && it != "-" } ?: short
  if (remaining == null) return RouteDestination("전체 경로", "전체 경로", total).takeIf { total > 0 }
  val ahead = vias.filter { it in 1 until remaining }
  val next = ahead.maxOrNull() ?: return RouteDestination(named(goalName, "목적지"), "목적지", remaining)
  // SDK가 지난 경유지를 목록에서 늦게 빼도 이름이 어긋나지 않게 뒤에서부터 센다.
  return RouteDestination(named(viaNames.getOrNull(viaNames.size - ahead.size), "경유지"), "경유지", remaining - next, via = true)
}

/** 카드에 쓸 수 있는 실제 지시인지. 출발점과, 동작도 지명도 없는 지점은 아니다. */
internal fun isTurnInstruction(code: Int, directionNames: List<String>?, nodeName: String?): Boolean =
  code != 100 && turnCardManeuver(code, directionNames = directionNames, nodeName = nodeName) != null

/**
 * 경로 순서대로 놓인 [turns]에서 아직 지나지 않은 지시와 그다음 지시. 거리는 목적지까지 남은 m다.
 * 경로의 끝(0m)은 지나칠 수 없으므로 도착 처리가 올 때까지 남긴다.
 */
internal fun <T> upcomingTurns(turns: List<T>, remaining: Int, remainingAt: (T) -> Int, usable: (T) -> Boolean): List<T> =
  turns.filter { turn -> remainingAt(turn).let { it < remaining || it == 0 } && usable(turn) }.take(2)

internal data class ManeuverFit(val text: String, val size: Int)

private val NAME_NOTE = Regex("""\s*[(\[（][^)\]）]*[)\]）]""")
private val NAME_SEPARATOR = Regex("""\s*(?:[,/]|(?<!\d)·(?!\d))\s*""")

/** 카드 한 줄에 차례로 넣어 볼 문구. 괄호 설명, 두 번째 이름, ‘방면’, 뒤쪽 낱말 순으로 뺀다. */
internal fun maneuverTexts(text: String): List<String> {
  val plain = text.replace(NAME_NOTE, "").trim()
  val name = plain.split(NAME_SEPARATOR).firstOrNull { it.isNotBlank() }.orEmpty().removeSuffix("방면").trim()
  val words = name.split(' ')
  return (listOf(text, plain, if (plain.endsWith("방면")) "$name 방면" else name) +
    (words.size downTo 1).map { words.take(it).joinToString(" ") })
    .filterIndexed { index, it -> index == 0 || (name.isNotEmpty() && it.length > 1) }.distinct()
}

/** [width]px 한 줄에 [minimum] 이상으로 들어가는 첫 문구와 크기. 없으면 null이다. */
internal fun fitManeuver(texts: List<String>, width: Int, maximum: Int, minimum: Int, measure: (String, Int) -> Float): ManeuverFit? =
  texts.firstNotNullOfOrNull { text ->
    // 글자 폭은 크기에 정확히 비례하지 않으므로 실제 크기로 잰다.
    (maximum downTo minimum).firstOrNull { measure(text, it) <= width - 1 }?.let { ManeuverFit(text, it) }
  }

/** 이름이 한 줄에 들어가지 않으면 [short]을 쓴다. 카드에 빈 문구가 남지 않게 마지막에는 [minimum]보다 작게라도 넣는다. */
internal fun fitManeuverOrShort(
  text: String, short: String, width: Int, maximum: Int, minimum: Int, measure: (String, Int) -> Float,
): ManeuverFit = fitManeuver(maneuverTexts(text) + short, width, maximum, minimum, measure)
  ?: fitManeuver(listOf(short), width, minimum, 1, measure) ?: ManeuverFit(short, 1)

/** 문구([text]px)와 나머지 자리([inset]px)가 들어가는 회전 카드 폭. [minimum]과 [maximum] 사이에서 필요한 만큼만 쓴다. */
internal fun turnCardWidth(text: Float, inset: Int, minimum: Int, maximum: Int): Int =
  (inset + ceil(text).toInt() + 1).coerceAtMost(maximum).coerceAtLeast(minimum)

/** 회전 카드가 쓸 수 있는 최대 폭. [available]은 안전 영역의 폭이고 오른쪽 버튼·속도·표지와 겹치지 않는다. */
internal fun turnCardMaximum(available: Int, landscape: Boolean, dp: (Int) -> Int): Int =
  available - dp(TURN_CARD_EDGE_INSET_DP + (if (landscape) TURN_CARD_LANDSCAPE_END_DP else TURN_CARD_PORTRAIT_END_DP) +
    TURN_CARD_CLEARANCE_DP)

/** 이름 대신 쓸 짧은 동작. 코드에도 이름이 없으면 ‘다음 지점’이다. */
internal fun shortManeuver(code: Int): String = turnCardManeuver(code) ?: TURN_UNNAMED_TEXT

/** 회전 카드의 동작 문구. 동작도 지명도 모르는 지점은 null이다. */
internal fun turnCardManeuver(
  current: Int, next: Int? = null, gapMeters: Int = 0, directionNames: List<String>? = null, nodeName: String? = null,
): String? = when (current) {
  0 -> if (next == 2 && gapMeters in 1..80) "직진 후 우회전" else "직진"
  1 -> "좌회전"
  2 -> "우회전"
  3 -> "유턴"
  5 -> "왼쪽 갈림길"
  6 -> "오른쪽 갈림길"
  14, 87, 89 -> "고가차도 진입"
  15, 91, 93 -> "지하차도 진입"
  16, 88, 90 -> "고가차도 옆길"
  17, 92, 94 -> "지하차도 옆길"
  in 30..41 -> "로터리 통과"
  63 -> "비보호 좌회전"
  64, 66, 68 -> "터널 진입"
  65, 67, 69 -> "터널 옆길"
  in 70..81 -> "회전교차로"
  82 -> "왼쪽 직진"
  83 -> "오른쪽 직진"
  86 -> "합류"
  100 -> "출발"
  101 -> "목적지"
  1000 -> "경유지"
  else -> {
    val sign = directionNames?.firstNotNullOfOrNull { it.trim().takeIf { name -> name.isNotEmpty() && name != "-" } }
    when {
      sign != null -> if (sign.endsWith("방면")) sign else "$sign 방면"
      else -> nodeName?.trim()?.takeIf { it.isNotEmpty() && it != "-" } ?: unnamedManeuver(current)
    }
  }
}

/** 방면명과 지점명이 없을 때 쓰는 동작 이름. SDK 회전 카드가 읽어 주는 설명과 같은 뜻이다. */
private fun unnamedManeuver(code: Int): String? = when (code) {
  7 -> "고속도로 출구"
  8 -> "좌측 출구"
  9 -> "우측 출구"
  10 -> "고속도로 입구"
  11 -> "좌측 입구"
  12 -> "우측 입구"
  in 18..29 -> "${code - 17}시 방향"
  42 -> "도시고속 출구"
  43 -> "좌측 출구"
  44 -> "우측 출구"
  45 -> "도시고속 입구"
  46 -> "좌측 입구"
  47 -> "우측 입구"
  48 -> "좌측 진입"
  49 -> "우측 진입"
  61 -> "페리항로 입구"
  62 -> "페리항로 출구"
  84, 85 -> "톨게이트"
  else -> null
}

/** 회전 코드에 맞는 차로 화살표 방향. 앱이 해석하지 못하는 코드는 0이다. */
internal fun laneHighlight(code: Int): Int = when (code) {
  0 -> 4 // 직진
  1 -> 2 // 좌회전
  2 -> 6 // 우회전
  3 -> 1 // 유턴
  5 -> 3 // 좌측 분기
  6 -> 5 // 우측 분기
  else -> 0
}

internal fun laneRecommendationMatches(
  expectedHighlight: Int, turnType: Int, highlight: Int, suggestion: Int, busType: Int, hasSuggestion: Boolean,
): Boolean {
  val recommended = if (hasSuggestion) suggestion > 0 else highlight > 0
  if (!recommended) return true
  if (busType != 0) return false
  // 앱에서 방향을 해석하지 못하는 코드는 같은 지점의 SDK 추천을 사용한다.
  return expectedHighlight == 0 || (
    (hasSuggestion || highlight == expectedHighlight) && (turnType and (1 shl (expectedHighlight - 1))) != 0
  )
}

/** 회전 카드에 쓸 내용. [meters]가 없으면 그림과 거리 없이 경로 상태만 쓴다. [pin]은 회전 화살표 대신 놓을 그림이다. */
private data class TurnCardText(val title: String, val short: String, val meters: Int? = null, val pin: Int? = null)

class KakaoGuideActivity : AppCompatActivity() {
  companion object {
    internal const val EXTRA_SESSION_ID = "expo.modules.kakaonavi.session_id"
    internal var session: KakaoGuideSession? = null
  }

  private var guide: KakaoGuideController? = null
  private var resumedReactHost: ReactHost? = null

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    WindowCompat.setDecorFitsSystemWindows(window, false)
    showStatusBar()
    val current = session?.takeIf { it.id == intent.getStringExtra(EXTRA_SESSION_ID) }
    val controller = current?.controller
    if (controller == null || !controller.attach(this)) {
      finish()
      return
    }
    guide = controller
    window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
    onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
      override fun handleOnBackPressed() = controller.handleBack()
    })
  }

  override fun onWindowFocusChanged(hasFocus: Boolean) {
    super.onWindowFocusChanged(hasFocus)
    if (hasFocus) showStatusBar()
  }

  private fun showStatusBar() {
    WindowCompat.getInsetsController(window, window.decorView).apply {
      isAppearanceLightStatusBars = false
      isAppearanceLightNavigationBars = false
      show(WindowInsetsCompat.Type.statusBars())
    }
  }

  override fun onResume() {
    super.onResume()
    if (guide?.usesReactPanel() == true) {
      resumedReactHost = (application as? ReactApplication)?.reactHost
      resumedReactHost?.onHostResume(this)
    }
    guide?.resumeTraffic()
  }

  override fun onPause() {
    resumedReactHost?.onHostPause(this)
    resumedReactHost = null
    super.onPause()
  }

  override fun onDestroy() {
    guide?.detach(this)
    super.onDestroy()
  }
}

internal class KakaoGuideController(
  initial: KakaoGuideSession,
  private val application: Application,
) : KNNaviView_GuideStateDelegate,
  KNNaviView_StateDelegate,
  KNGuidance_GuideStateDelegate,
  KNGuidance_LocationGuideDelegate,
  KNGuidance_RouteGuideDelegate,
  KNGuidance_SafetyGuideDelegate,
  KNGuidance_VoiceGuideDelegate,
  KNGuidance_CitsGuideDelegate {

  private val avoidOptions = KNRouteAvoidOption.KNRouteAvoidOption_MotorWay.value
  private var host: KakaoGuideActivity? = null
  private var parked = false
  private var restoring = false
  private fun onMain(work: () -> Unit) {
    if (Looper.myLooper() == Looper.getMainLooper()) work() else handler.post(work)
  }

  private val handler = Handler(Looper.getMainLooper())
  private val timeout = Runnable { finishGuide("카카오내비 응답이 늦어지고 있어요. 다시 시도해 주세요.") }
  private val closeOrphanedGuide = Runnable {
    if (host == null && !parked) finishGuide()
  }
  private var request: KakaoGuideSession? = initial
  private var installed = false
  private var view: KNNaviView? = null
  private var recentering = false
  private var returningTraffic = false
  private val finishTrafficReturn = Runnable {
    returningTraffic = false
    updateTraffic()
  }
  private val recenterTrackingTimeout = Runnable {
    if (cancelRecenter()) updatePanel()
  }
  private var guidance: KNGuidance? = null
  private var started = false
  private var ended = false
  private var panel: MotoGuideControls? = null
  private var panelReady = false
  private var panelStartedAt = 0L
  private var guideRoot: FrameLayout? = null
  private var traffic: MotoTrafficRail? = null
  private var trafficLayoutSlot: GuideScreenBounds? = null
  private var portraitTrafficPicture: GuideScreenBounds? = null
  private var portraitDrivingFuel: GuideFuelButtonBounds? = null
  private val trafficProgress = TrafficRailProgress()
  private val trafficProfiles = TrafficRailProfileCache()
  private var trafficRestartRoute: KNRoute? = null
  private var viewState = KNNaviViewState.NONE
  private var directionStatusInset: Int? = null
  private var guideStatusTop: Int? = null
  private val currentTurnBackground = TurnCardBackground()
  private val nextTurnBackground = TurnCardBackground()
  private var turnCardShadow: TurnCardShadow? = null
  private var directionPopup: ViewGroup? = null
  private var junctionPicture: GuideJunctionPicture? = null
  private val junctionVehicleFootprint = JunctionVehicleFootprint()
  private val vehicleScale = MotoGuideVehicleScale()
  private val directionTranslation = GuidePictureTranslation()
  private val directionHorizontal = GuidePictureTranslation(View.TRANSLATION_X)
  private val directionOpacity = GuidePictureTranslation(View.ALPHA)
  private val directionScaleX = GuidePictureTranslation(View.SCALE_X)
  private val directionScaleY = GuidePictureTranslation(View.SCALE_Y)
  private val laneHorizontal = GuidePictureTranslation(View.TRANSLATION_X)
  private val pictureLocation = IntArray(2)
  private var laneGuide: View? = null
  // SDK 카드에 마지막으로 넣은 회전 지시. 차로도 이 지시의 것을 쓴다.
  private var currentTurnGuide: KNGuide_Route? = null
  private var maneuverTitle: String? = null
  // 이름이 한 줄에 들어가지 않을 때 대신 쓸 동작.
  private var maneuverShort = TURN_UNNAMED_TEXT
  private var maneuverRequest = emptyList<Any?>()
  private var maneuverFit: ManeuverFit? = null
  // 회전 카드 폭은 문구와 글자 크기로만 정한다. 거리가 줄어드는 동안에는 바뀌지 않는다.
  private var turnCardText: TurnCardText? = null
  private var turnDistanceRequest = emptyList<Any?>()
  private var turnDistanceWidth = 0
  private var turnCardRequest = emptyList<Any?>()
  private var turnCardWidth = 0
  private var appliedTurnCardWidth = 0
  private val turnState = TurnGuideState()
  // 회전 대신 놓은 핀과, 같은 회전이 돌아오면 되돌릴 SDK 화살표.
  private var routePin: Pair<Int, Drawable>? = null
  private var replacedTurnImage: Drawable? = null
  private val currentTurnDetailOpacity = listOf(
    NaviResources.id.cur_direction_img,
    NaviResources.id.cur_direction_distance,
    NaviResources.id.cur_direction_unit,
  ).associateWith { GuidePictureTranslation(View.ALPHA) }
  // 보여줄 회전도 상태도 없으면 카드 내용을 가린다. SDK 카드의 자리는 그대로 둔다.
  private val turnCardOpacity = GuidePictureTranslation(View.ALPHA)
  private val waitingTextHorizontal = GuidePictureTranslation(View.TRANSLATION_X)
  private val waitingTextVertical = GuidePictureTranslation(View.TRANSLATION_Y)
  private var laneCode: View? = null
  private var laneVisible = false
  private val farLane = FarLaneAfterFork()
  // 앱이 추천색을 넣은 차로. 보일지는 SDK가 준 값으로만 판단한다.
  private val paintedLanes = java.util.Collections.newSetFromMap(java.util.WeakHashMap<KNLane, Boolean>())
  private var laneAhead = false
  private var laneDistance = ""
  private var laneLabelSize = 0
  private var laneLabelRoom = Int.MAX_VALUE
  private var laneLabelText = ""
  private var toastUntil = 0L
  private var deferredLaneLayout = false
  private var bottomOverlays = emptyList<View>()
  private var nativeInfoView: View? = null
  private var nativeToastView: View? = null
  private val sdkNotices = MotoGuideSdkNotices()
  private var fallback: android.widget.Button? = null
  private var lastMatched: KNLocation? = null
  private var trafficStartRoute: KNRoute? = null
  private var trafficReplacedRoute: WeakReference<KNRoute>? = null
  private var trafficReplacement: WeakReference<KNRoute>? = null
  private var awaitingUnchangedTrafficRoute = false
  private var trafficStart: KNLocation? = null
  private val expireTraffic = Runnable { updateTraffic() }
  private var nativeControls = emptyList<View>()
  private var roadSigns: GuideRoadSigns? = null
  private val roadSignLift = RoadSignLift()
  private var infoPopup: KNComponentPopupInfoView? = null
  private val infoHorizontal = GuidePictureTranslation(View.TRANSLATION_X)
  private val infoVertical = GuidePictureTranslation(View.TRANSLATION_Y)
  private val infoSize = GuidePictureLayoutChange()
  private val infoContentSize = GuidePictureLayoutChange()
  private var topRightViews = emptyList<GuideTopRightView>()
  private var speedLabel: TextView? = null
  private var speedSigns = emptyList<View>()
  private var speedDocked = false
  private val trafficGate = TrafficRerouteGate()
  private val watchTraffic = Runnable { watchTrafficCheck() }
  private var lastSpeedAt = 0L
  private var speedText = "—"
  private val expireSpeed = Runnable {
    speedText = "—"
    updateSpeedLabel()
  }
  private val keepNativeControlsHidden = ViewTreeObserver.OnPreDrawListener {
    val naviView = view
    nativeControls.forEach {
      if (it.visibility == View.VISIBLE) it.visibility = View.GONE
    }
    if (layoutArrivalCard()) return@OnPreDrawListener false
    val showTurn = arrival == null && !isSafetyScreen()
    val turn = naviView?.curDirComponent
    val turnContent = turn?.findViewById<View>(NaviResources.id.cur_direction_layout)
    // 화살표와 거리는 한 번에 판단해 어느 하나만 보이는 프레임을 만들지 않는다.
    val turnMeters = verifiedTurnGuide()?.let(::turnDistance)
    val turnGuide = currentTurnGuide.takeIf { turnMeters != null }
    if (showTurn && naviView != null && turn != null) {
      val params = turn.layoutParams as? ConstraintLayout.LayoutParams
      val content = turnContent
      val inset = dp(TURN_CARD_EDGE_INSET_DP)
      val top = (directionStatusInset ?: naviView.statusbarHeight) + inset
      val landscape = naviView.width > naviView.height
      val browsing = isBrowsingMap()
      val next = naviView.nextDirComponent.layoutParams as? ConstraintLayout.LayoutParams
      val needsLandscapeAnchors = landscape && (
        (params != null && (params.height != ViewGroup.LayoutParams.WRAP_CONTENT ||
          params.bottomToTop != ConstraintLayout.LayoutParams.UNSET || params.bottomToBottom != ConstraintLayout.LayoutParams.UNSET)) ||
        (next != null && (next.height != dp(44) || next.topToBottom != turn.id ||
          next.bottomToTop != ConstraintLayout.LayoutParams.UNSET || next.bottomToBottom != ConstraintLayout.LayoutParams.UNSET))
      )
      val changedContent = landscape && content != null && layoutLandscapeTurnContent(content, browsing)
      val changedManeuver = content != null && updateManeuverLabel(content, turnMeters)
      if (params != null && (params.width != directionBannerWidth(turn) ||
          params.marginStart != inset || params.marginEnd != inset || params.topMargin != top ||
          needsLandscapeAnchors || changedContent ||
          (content != null && (content.paddingTop != 0 || content.paddingLeft != dp(10))))) {
        // SDK 복귀 콜백 뒤에 기본 배치를 다시 쓰더라도 그 프레임은 표시하지 않는다.
        updateDirectionBanner()
        return@OnPreDrawListener false
      }
      if (changedManeuver || (browsing && trimBrowsingDirectionPadding(turn))) return@OnPreDrawListener false
    }
    // SDK 가로 카드의 오른쪽 구분선은 앱이 그린 둥근 모서리 밖으로 나온다. 자리는 남겨 배치를 바꾸지 않는다.
    naviView?.nextDirComponent?.findViewById<View>(NaviResources.id.next_direction_end_line)?.let {
      if (it.visibility == View.VISIBLE) it.visibility = View.INVISIBLE
    }
    val rnPanel = panel as? MotoGuideRnPanel
    val visibleTurn = turn?.takeIf {
      showTurn && it.alpha > 0f && turnContent?.let { content -> content.isShown && content.alpha > 0f } == true
    }
    val nextMeters = turnGuide?.let(::nextTurnDistance)
    val showNext = visibleTurn != null && !isBrowsingMap() && nextMeters != null
    if (showNext && naviView != null && nextMeters != null && fillNextTurnDistance(naviView.nextDirComponent, nextMeters)) {
      return@OnPreDrawListener false
    }
    if (showNext && naviView != null && turn != null && fitNextTurnCard(naviView.nextDirComponent, minimumBannerWidth(turn))) {
      return@OnPreDrawListener false
    }
    if (showTurn && turnMeters != null && updatePopupDistance(turnMeters)) return@OnPreDrawListener false
    if (visibleTurn == null) turnCardShadow?.stopMotion() else turnCardShadow?.animateTo(visibleTurn)
    updateSpeedLabel()
    naviView?.let(::layoutSpeed)
    turnCardShadow?.update(visibleTurn, naviView?.nextDirComponent, showNext,
      currentTurnBackground.color, nextTurnBackground.color,
      rnPanel?.takeIf { naviView != null && naviView.width <= naviView.height }
        ?.let { panel -> (turn?.parent as? View)?.let(panel::searchShortcutBounds) })
    // 투명도만 바꿔 SDK가 차로 뷰의 자체 갱신과 레이아웃을 계속 수행하게 한다.
    applyLaneVisibility()
    val lane = laneGuide?.takeIf { it.visibility == View.VISIBLE && it.alpha > 0f }
    lane?.let(::sizeLaneGuide)
    val laneNeedsLayout = lane != null && (lane.height != dp(LANE_HEIGHT_DP) ||
      laneCode?.let { it.height != dp(LANE_CODE_HEIGHT_DP) || it.top != dp(LANE_DISTANCE_HEIGHT_DP) } == true)
    if (laneNeedsLayout && !deferredLaneLayout) {
      // SDK가 표시와 동시에 기본 높이를 넣으면, 올바른 높이로 배치된 다음 프레임에 그린다.
      deferredLaneLayout = true
      lane?.requestLayout()
      return@OnPreDrawListener false
    }
    if (!laneNeedsLayout) deferredLaneLayout = false
    sdkNotices.update(nativeInfoView, nativeToastView, ::showSdkNotice)
    bottomOverlays.forEach { overlay ->
      if (overlay.visibility != View.VISIBLE) return@forEach
      val parent = overlay.parent as? View ?: return@forEach
      // 차선의 높이가 바뀌어도 그 하단과 안내 바 사이의 여백은 유지한다.
      val footer = if (parent.width > parent.height && rnPanel?.dockLandscapeFooter == true)
        GUIDE_DOCKED_FOOTER_HEIGHT_DP else GUIDE_FOOTER_OCCLUSION_DP
      val gap = if (overlay === laneGuide) LANE_FOOTER_GAP_DP else 4
      val targetBottom = parent.height - parent.paddingBottom - dp(footer + gap)
      val offset = (targetBottom - overlay.bottom).toFloat()
      if (overlay.translationY != offset) overlay.translationY = offset
    }
    val landscape = naviView != null && naviView.width > naviView.height
    vehicleScale.update(naviView?.takeIf { landscape }?.mapComponent?.mapView?.userLocation)
    val fuel = rnPanel?.portraitFuelBounds(includeCovered = true)
    val fuelTravel = rnPanel?.portraitFuelBounds(includeCovered = true, reserveTravel = true)
    val rail = traffic
    val railSlot = rail?.let(::trafficRailSlot)
    if (landscape || railSlot != trafficLayoutSlot) portraitDrivingFuel = null
    // 같은 화면에서는 둘러보기 때 움직이는 버튼과 분리해 최초 주행 위치를 사용한다.
    if (portraitDrivingFuel == null && arrival == null && !isBrowsingMap() && !recentering && !returningTraffic) {
      portraitDrivingFuel = rnPanel?.portraitFuelBounds(includeCovered = true, requireVisibleShortcut = true)
    }
    val driveFuel = portraitDrivingFuel ?: rnPanel?.portraitFuelBounds(includeCovered = true, drivingPosition = true)
    val viewport = visiblePictureBounds(naviView)?.takeIf { landscape }
    val vehicle = viewport?.let { junctionVehicleBounds() }
    val shortcuts = viewport?.let(::landscapeLookupBounds)
    if (lane != null && placeLaneLabel(lane, viewport, shortcuts, railSlot)) return@OnPreDrawListener false
    val alignedLane = if (viewport != null && vehicle != null) {
      layoutLandscapeLane(lane, viewport, vehicle.centerX, shortcuts, railSlot)
    } else {
      laneHorizontal.clear()
      null
    }
    val signFrames = placeRoadSigns(naviView, alignedLane, vehicle, shortcuts)
    val direction = if (!showTurn) {
      naviView?.curDirComponent?.visibility = View.INVISIBLE
      naviView?.nextDirComponent?.visibility = View.INVISIBLE
      directionPopup?.visibility = View.INVISIBLE
      clearDirectionTranslation()
      null
    } else {
      updateDirectionPopup(turn, fuel, viewport, vehicle, alignedLane, shortcuts, signFrames, turnGuide != null)
    }
    val railControls = listOfNotNull(
      fuelTravel?.button,
      visibleTurnCardBounds(turn?.takeIf { showTurn }),
      visiblePictureBounds(arrivalCardView),
      nextTurnCardBounds().takeIf { showTurn && !isBrowsingMap() },
      visiblePictureBounds(naviView?.speedComponent),
      visiblePictureBounds(speedSigns.getOrNull(0)),
      visiblePictureBounds(speedSigns.getOrNull(1)),
      if (!landscape && showTurn) turn?.let { directionPopupReservation(it, driveFuel) } else direction,
    )
    // 화면 크기가 같으면 회전 카드를 숨긴 동안과 둘러보기, 복귀 중에 직전 주행 프레임을 그대로 쓴다.
    val turnHidden = showTurn && turnContent != null && turnContent.alpha == 0f
    val keepRailLayout = railSlot != null && railSlot == trafficLayoutSlot && (rail?.layoutParams?.height ?: 0) > 0 &&
      (turnHidden || isBrowsingMap() || recentering || returningTraffic || turnCardShadow?.isTransitioning == true)
    val junction = if (arrival != null) {
      // 지난 교차로 그림은 닫기 버튼까지 함께 치운다.
      GuideJunctionPlacement(null)
    } else if (railSlot != null && turn != null) {
      val heldHeight = rail?.takeIf { keepRailLayout }?.let { it.layoutParams.height - 2 * it.markerOutset }
      junctionReservation(railSlot, railControls, heldHeight, rail?.markerOutset ?: 0, turn, fuel, driveFuel, direction, vehicle,
        alignedLane, shortcuts, signFrames)
    } else null
    if (railSlot != null) {
      val controls = listOfNotNull(fuel?.button, visibleTurnCardBounds(turn?.takeIf { showTurn }),
        nextTurnCardBounds().takeIf { showTurn && !isBrowsingMap() }, visibleSpeedNumberBounds(), shortcuts) +
        speedSigns.flatMap(::visibleSpeedSignBounds) + signFrames
      if (placeInfoPopup(railSlot, controls, alignedLane)) return@OnPreDrawListener false
      topRightViews.forEach { it.place(railWithEdge(railSlot), railSlot, controls, dp(8).toFloat()) }
    }
    // SDK의 이전 크기가 표시되기 전에 그림과 닫기 버튼을 함께 배치한다.
    if (junctionPicture?.place(junction) == true) return@OnPreDrawListener false
    val initialTurnLayoutPending = trafficLayoutSlot == null && showTurn && turn != null && turn.height <= 0
    if (rail != null && railSlot != null && !initialTurnLayoutPending) {
      val changed = !keepRailLayout && layoutTrafficRail(rail, railSlot, railControls, junction?.railObstruction)
      // SDK가 위치 콜백 뒤 레이아웃에서 바꾼 자차 이미지도 반영한다.
      val vehicleChanged = followTrafficVehicle(rail)
      if (changed || vehicleChanged) publishTraffic(rail)
      if (changed && rail.drawNative) return@OnPreDrawListener false
    }
    true
  }

  /** 차로 그림과 그 위 거리 글자가 차지한 자리. */
  private fun laneContentBounds(): GuideScreenBounds? {
    val code = visiblePictureBounds(laneCode)?.takeIf { laneVisible } ?: return null
    return visiblePictureBounds(laneGuide?.findViewById(NaviResources.id.lane_dist_text))?.union(code) ?: code
  }

  private fun layoutLandscapeLane(
    lane: View?,
    viewport: GuideScreenBounds,
    vehicleX: Float,
    shortcuts: GuideScreenBounds?,
    rail: GuideScreenBounds?,
  ): GuideScreenBounds? {
    val code = visiblePictureBounds(laneCode)
    val content = laneContentBounds()
    if (lane == null || code == null || content == null) {
      laneHorizontal.clear()
      return null
    }
    val inset = dp(8)
    val left = maxOf(viewport.left, shortcuts?.takeIf(content::intersectsRow)?.right ?: viewport.left) + inset
    val right = minOf(viewport.right, rail?.left ?: viewport.right) - inset
    val offset = landscapeLaneOffset(code, content, vehicleX, left, right)
    laneHorizontal.moveBy(lane, offset)
    return content.offset(offset, 0f)
  }

  private fun updateDirectionPopup(
    turn: View?,
    railFuel: GuideFuelButtonBounds?,
    viewport: GuideScreenBounds?,
    vehicle: GuideScreenBounds?,
    lane: GuideScreenBounds?,
    shortcuts: GuideScreenBounds?,
    signs: List<GuideScreenBounds>,
    verified: Boolean,
  ): GuideScreenBounds? {
    val popup = directionPopup
    if (popup?.isShown != true) {
      clearDirectionTranslation()
      return if (viewport == null) turn?.let { directionPopupReservation(it, railFuel) } else null
    }
    if (!verified || infoPopupBounds() != null) {
      // 지도 위에도 같은 현재 회전이 표시되므로 데이터가 비면 함께 가린다. 설명 창의 글과도 겹치지 않게 한다.
      directionOpacity.apply(popup, -directionOpacity.base(popup))
      return if (viewport == null) turn?.let { directionPopupReservation(it, railFuel) } else landscapeDirectionBounds(popup)
    }
    // SDK가 회전 팝업의 내용에 적용하는 무한 투명도 반복만 제거한다.
    popup.getChildAt(0)?.let { content ->
      val animation = content.animation
      if (animation is AlphaAnimation && animation.repeatCount == Animation.INFINITE) content.clearAnimation()
    }
    if (viewport != null && vehicle != null) {
      val artwork = landscapeDirectionBounds(popup)
      val current = visibleTurnCardBounds(turn)
      val nextCard = view?.nextDirComponent?.takeIf { currentTurnGuide?.nextDirection != null }
      val next = nextCard?.let { nextTurnCardBounds() }
      val icon = next?.let { visiblePictureBounds(nextCard?.findViewById(NaviResources.id.next_direction_img)) }
      val distance = next?.let { visiblePictureBounds(nextCard?.findViewById(NaviResources.id.next_direction_distance)) }
      val row = (if (icon != null && distance != null) icon.union(distance) else icon ?: distance)?.centerY
        ?: next?.centerY ?: (current?.bottom ?: viewport.top + dp(78)) + dp(22)
      val footer = (panel as? MotoGuideRnPanel)?.landscapeFooterOcclusion ?: GUIDE_FOOTER_OCCLUSION_DP
      val safe = viewport.copy(left = viewport.left + dp(12),
        top = maxOf(viewport.top, (guideStatusTop ?: 0).toFloat()) + dp(8),
        bottom = viewport.bottom - dp(footer + 8))
      val plan = artwork?.let {
        val natural = GuideScreenBounds(0f, 0f, (it.right - it.left) / popup.scaleX, (it.bottom - it.top) / popup.scaleY)
        landscapeManeuverPlan(natural, safe, vehicle, row, lane, listOfNotNull(current, next, shortcuts) + signs, dp(8).toFloat())
      }
      if (plan != null) {
        directionOpacity.clear()
        directionScaleX.apply(popup, plan.scale - directionScaleX.base(popup))
        directionScaleY.apply(popup, plan.scale - directionScaleY.base(popup))
        val scaled = landscapeDirectionBounds(popup) ?: return null
        directionHorizontal.moveBy(popup, (plan.frame.left - scaled.left).roundToInt().toFloat())
        directionTranslation.moveBy(popup, (plan.frame.top - scaled.top).roundToInt().toFloat())
        return plan.frame
      }
      directionOpacity.apply(popup, -directionOpacity.base(popup))
      return null
    }
    directionOpacity.clear()
    directionHorizontal.clear()
    directionScaleX.clear()
    directionScaleY.clear()
    val parent = popup.parent as? View ?: return null
    val offset = (directionPopupTop(parent.height) - popup.top).toFloat()
    val fuel = (panel as? MotoGuideRnPanel)?.portraitFuelBounds()
    val avoidance = pictureOffsetBelowFuel(directionPictureBounds(popup, offset - popup.translationY), fuel, dp(8).toFloat())
    directionTranslation.apply(popup, avoidance, offset)
    return turn?.let { directionPopupReservation(it, railFuel) }
  }

  private fun clearDirectionTranslation() {
    directionTranslation.clear()
    directionHorizontal.clear()
    directionOpacity.clear()
    directionScaleX.clear()
    directionScaleY.clear()
  }

  private fun landscapeDirectionBounds(popup: ViewGroup): GuideScreenBounds? {
    fun bounds(child: View?, left: Float, right: Float): GuideScreenBounds? {
      val frame = visiblePictureBounds(child) ?: return null
      return GuideScreenBounds(frame.left + left * popup.scaleX, frame.top, frame.left + right * popup.scaleX,
        frame.top + (frame.bottom - frame.top) * popup.scaleY)
    }
    val image = popup.findViewById<View>(NaviResources.id.cur_direction_img_layout)
    val icon = bounds(image, 0f, image?.width?.toFloat() ?: 0f)
    val text = popup.findViewById<TextView>(NaviResources.id.cur_direction_popup_distance)
      ?.takeUnless { it.text.isNullOrBlank() }
    val label = text?.let {
      val line = it.layout?.takeIf { layout -> layout.lineCount > 0 }
      val padding = dp(4)
      val left = if (line == null) 0f else (it.totalPaddingLeft + line.getLineLeft(0) - padding).coerceAtLeast(0f)
      val right = if (line == null) it.width.toFloat()
        else (it.totalPaddingLeft + line.getLineRight(0) + padding).coerceAtMost(it.width.toFloat())
      bounds(it, left, right)
    }
    return if (icon != null && label != null) icon.union(label) else icon ?: label
  }

  private fun landscapeLookupBounds(viewport: GuideScreenBounds): GuideScreenBounds? {
    val rnPanel = panel as? MotoGuideRnPanel ?: return null
    val bottom = viewport.bottom - dp(rnPanel.landscapeFooterOcclusion + 8)
    return GuideScreenBounds(viewport.left + dp(12), bottom - dp(48), viewport.left + dp(122), bottom)
  }

  private fun directionPopupTop(height: Int) = ((height - dp(134)).coerceAtLeast(0) * .49f).roundToInt()

  private fun directionPopupReservation(turn: View, fuel: GuideFuelButtonBounds?): GuideScreenBounds? {
    val popup = directionPopup ?: return null
    val parent = popup.parent as? View ?: return null
    val viewport = visiblePictureBounds(parent) ?: return null
    val params = popup.layoutParams as? ConstraintLayout.LayoutParams ?: return null
    val leftAnchor = if (params.startToEnd == turn.id) {
      parent.paddingLeft + dp(12) + directionBannerWidth(turn)
    } else parent.paddingLeft
    val left = viewport.left + leftAnchor + params.marginStart
    val right = viewport.right - parent.paddingRight - params.marginEnd
    val center = (left + right) / 2
    val top = viewport.top + directionPopupTop(parent.height)
    val labelWidth = popup.findViewById<View>(NaviResources.id.cur_direction_popup_distance)?.layoutParams?.width ?: 0
    val halfWidth = maxOf(dp(80), labelWidth) / 2f
    val bounds = GuideScreenBounds(center - halfWidth, top, center + halfWidth, top + dp(134))
    return bounds.offset(0f, pictureOffsetBelowFuel(bounds, fuel, dp(8).toFloat()))
  }

  private fun directionPictureBounds(popup: View, correction: Float = 0f): GuideScreenBounds? {
    val image = visiblePictureBounds(popup.findViewById(NaviResources.id.cur_direction_img_layout), correction)
    val distance = popup.findViewById<TextView>(NaviResources.id.cur_direction_popup_distance)
      ?.takeUnless { it.text.isNullOrBlank() }
    val label = visiblePictureBounds(distance, correction)
    return if (image != null && label != null) image.union(label) else image ?: label
  }

  private fun junctionReservation(
    rail: GuideScreenBounds,
    railControls: List<GuideScreenBounds>,
    heldHeight: Int?,
    markerOutset: Int,
    turn: View,
    fuel: GuideFuelButtonBounds?,
    driveFuel: GuideFuelButtonBounds?,
    direction: GuideScreenBounds?,
    vehicle: GuideScreenBounds?,
    lane: GuideScreenBounds?,
    shortcuts: GuideScreenBounds?,
    signs: List<GuideScreenBounds>,
  ): GuideJunctionPlacement? {
    val picture = junctionPicture ?: return null
    val parent = picture.parent ?: return null
    val viewport = visiblePictureBounds(parent) ?: return null
    val landscape = parent.width > parent.height
    if (landscape && !picture.isShowingArtwork()) return null
    val sdk = picture.sdkBounds(turn, viewport, landscape) ?: return null
    val clearance = dp(8).toFloat()
    val density = application.resources.displayMetrics.density
    fun occupiedRail(obstruction: GuideScreenBounds? = null): GuideScreenBounds? {
      val height = heldHeight ?: trafficRailHeight(rail, railControls, obstruction, density)
      if (height <= 0) return null
      return rail.copy(left = rail.left - markerOutset, top = rail.bottom - height - markerOutset,
        right = rail.right + markerOutset, bottom = rail.bottom + markerOutset)
    }
    if (!landscape) {
      val preferred = portraitJunctionPicture(sdk, fuel, clearance)
      // 막대는 주행 중 단축 버튼의 기준 위치를 사용하고, 그림은 화면에 보이는 버튼을 피한다.
      val previous = portraitTrafficPicture.takeIf { trafficLayoutSlot == rail }
      val reserved = if (heldHeight != null && previous != null) previous
        else reservePortraitTrafficPicture(rail, previous.takeIf { portraitDrivingFuel == null },
          portraitJunctionPicture(sdk, driveFuel, clearance), density)
      portraitTrafficPicture = reserved
      if (!picture.isShowingArtwork()) return GuideJunctionPlacement(GuideJunctionPlan(preferred), reserved)
      val bottom = fuel?.pictureBottomLimit ?: rail.bottom
      val safe = viewport.copy(left = viewport.left + parent.paddingLeft, top = maxOf(viewport.top + parent.paddingTop, rail.top),
        right = viewport.right - parent.paddingRight, bottom = bottom)
      // 막대가 오른쪽에서 들어오는 범위까지 그림과 닫기 버튼을 피한다.
      val sweptRail = occupiedRail(reserved)?.copy(right = viewport.right)
      val plan = placePortraitJunctionBesideRail(preferred, safe, sweptRail, listOfNotNull(fuel?.button), clearance,
        picture.minimumArtworkSize())
      return GuideJunctionPlacement(plan, reserved)
    }
    // 가로 그림도 상태 표시줄 아래에서 하단 안내 바 위까지 같은 안전 영역을 쓴다.
    val footer = (panel as? MotoGuideRnPanel)?.landscapeFooterOcclusion ?: GUIDE_FOOTER_OCCLUSION_DP
    val safe = GuideScreenBounds(viewport.left + parent.paddingLeft, maxOf(viewport.top + parent.paddingTop, rail.top),
      viewport.right - parent.paddingRight, viewport.bottom - parent.paddingBottom - dp(footer) - clearance)
    val controls = listOfNotNull(visibleSpeedNumberBounds(), visibleTurnCardBounds(turn),
      nextTurnCardBounds(), direction, vehicle, lane, shortcuts) + signs +
        speedSigns.flatMap(::visibleSpeedSignBounds) +
        bottomOverlays.filterNot { it === laneGuide }.mapNotNull { visiblePictureBounds(it) }
    return GuideJunctionPlacement(landscapeJunctionPicture(sdk, safe, occupiedRail(), controls, clearance,
      picture.minimumArtworkSize()))
  }

  /** 교통 막대와 그 오른쪽 여백. 둘러보기에서는 막대가 없지만 돌아올 때 움직이지 않도록 같은 자리를 비운다. */
  private fun railWithEdge(slot: GuideScreenBounds) =
    slot.copy(left = slot.left - (traffic?.markerOutset ?: 0), right = slot.right + dp(TRAFFIC_RAIL_SIDE_INSET_DP))

  /** 교차로 그림이 아니라 돌발 정보처럼 글로 된 SDK 설명 창이 떠 있을 때의 자리. 위쪽 상태 바 여백은 뺀다. */
  private fun infoPopupBounds(): GuideScreenBounds? =
    visiblePictureBounds(infoPopup?.findViewById(NaviResources.id.popup_info_constraint_layout))
      ?.takeIf { arrival == null && junctionPicture?.isShowingArtwork() != true }

  /**
   * 돌발 표지를 누르면 뜨는 SDK 설명 창을 막대와 표지, 앱 버튼을 피해 옮긴다. 자리가 모자라면 SDK의 가장 작은 크기까지
   * 줄이고, 그래도 없으면 차로만 덮는다. 크기가 바뀌면 true다.
   */
  private fun placeInfoPopup(
    slot: GuideScreenBounds,
    controls: List<GuideScreenBounds>,
    lane: GuideScreenBounds?,
  ): Boolean {
    val popup = infoPopup ?: return false
    val container = popup.findViewById<View>(NaviResources.id.popup_info_constraint_layout)
    val card = infoPopupBounds()
    if (card == null || container == null) {
      infoHorizontal.clear()
      infoVertical.clear()
      return infoSize.clear() or infoContentSize.clear()
    }
    val rail = railWithEdge(slot)
    val safe = GuideScreenBounds(0f, slot.top, rail.right, slot.bottom)
    val original = infoSize.original(container)
    val left = card.left + infoHorizontal.base(popup) - popup.translationX
    val top = card.top + infoVertical.base(popup) - popup.translationY
    // 오른쪽에 붙은 창이라 줄어든 폭만큼 왼쪽이 밀려 있다.
    val sdk = GuideScreenBounds(card.right - card.left + left - original.first, top, card.right - card.left + left, top + original.second)
    val smallest = popup.resources.getDimensionPixelSize(NaviResources.dimen.size_224)
    val minimum = GuidePictureSize(minOf(smallest, original.first), minOf(smallest, original.second))
    val gap = dp(8).toFloat()
    // 차로까지 피할 수 없으면 차로와 자차를 덜 가리도록 가장 작은 창을 쓴다.
    val small = sdk.copy(left = sdk.right - minimum.width, bottom = sdk.top + minimum.height)
    val plan = landscapeJunctionPicture(sdk, safe, rail, controls + listOfNotNull(lane), gap, minimum)
      ?: landscapeJunctionPicture(small, safe, rail, controls, gap, minimum)?.copy(artworkSize = minimum)
    val size = plan?.artworkSize
    // SDK는 창과 그 안의 내용에 같은 크기를 따로 넣는다. 창만 줄이면 글과 확인 버튼이 잘린다.
    val content = (container as? ViewGroup)?.getChildAt(0)
    val resized = if (size != null) infoSize.apply(container, size.width, size.height) or
      (content != null && infoContentSize.apply(content, size.width, size.height))
      else infoSize.clear() or infoContentSize.clear()
    if (resized) return true
    val frame = plan?.frame ?: sdk
    infoHorizontal.moveBy(popup, frame.left - card.left)
    infoVertical.moveBy(popup, frame.top - card.top)
    return false
  }

  private fun visibleSpeedNumberBounds(): GuideScreenBounds? {
    val label = speedLabel ?: return null
    val frame = visiblePictureBounds(label) ?: return null
    val line = label.layout?.takeIf { it.lineCount > 0 } ?: return frame
    val outline = dp(5)
    return GuideScreenBounds(
      maxOf(frame.left, frame.left + label.totalPaddingLeft + line.getLineLeft(0) - outline),
      maxOf(frame.top, frame.top + label.totalPaddingTop + line.getLineTop(0) - outline),
      minOf(frame.right, frame.left + label.totalPaddingLeft + line.getLineRight(0) + outline),
      minOf(frame.bottom, frame.top + label.totalPaddingTop + line.getLineBottom(0) + outline),
    )
  }

  private fun visibleSpeedSignBounds(sign: View): List<GuideScreenBounds> {
    if (!sign.isShown || sign.alpha <= 0f) return emptyList()
    val image = sign.findViewById<ImageView>(NaviResources.id.sign_main_img)?.takeIf { it.drawable != null }
    return listOfNotNull(visiblePictureBounds(image), visiblePictureBounds(sign.findViewById(NaviResources.id.sign_auxiliary)))
  }

  private fun junctionVehicleBounds(): GuideScreenBounds? {
    val map = view?.mapComponent?.mapView ?: return null
    val viewport = visiblePictureBounds(map) ?: return null
    val vehicle = map.userLocation
    val radius = junctionVehicleFootprint.radius(vehicle?.icon, dp(80), dp(92)) * vehicleScale.scale()
    val anchor = map.anchor
    val projected = if (vehicle?.isVisible == true) {
      map.katecToScreen(vehicle.coordinate).takeIf { it.x > 0 && it.x < map.width && it.y > 0 && it.y < map.height }
    } else null
    val offset = vehicle?.pixelOffset
    val x = viewport.left + (projected?.x ?: (map.width * anchor.x)) + (offset?.x ?: 0)
    val y = viewport.top + (projected?.y ?: (map.height * anchor.y)) + (offset?.y ?: 0)
    return GuideScreenBounds(x - radius, y - radius, x + radius, y + radius)
  }

  private fun visibleTurnCardBounds(view: View?): GuideScreenBounds? =
    visiblePictureBounds(view)?.let { frame ->
      val height = turnCardShadow?.mainHeight?.takeIf { it > 0 } ?: return@let frame
      frame.copy(bottom = frame.top + height)
    }

  private fun nextTurnCardBounds() = visiblePictureBounds(view?.nextDirComponent)

  private fun visiblePictureBounds(view: View?, correction: Float = 0f): GuideScreenBounds? {
    if (view == null || !view.isShown || view.alpha <= 0f || view.width <= 0 || view.height <= 0) return null
    view.getLocationOnScreen(pictureLocation)
    val left = pictureLocation[0].toFloat()
    val top = pictureLocation[1] + correction
    return GuideScreenBounds(left, top, left + view.width, top + view.height)
  }

  /** 차로를 덮지 않게 하단 바 자리에 띄운다. 메뉴가 펼쳐져 있거나 다른 문구가 떠 있으면 기다린다. */
  private fun showSdkNotice(message: String): Boolean {
    val controls = panel?.takeIf { panelReady && !it.expanded } ?: return false
    if (android.os.SystemClock.elapsedRealtime() < toastUntil) return false
    controls.toast(message, SDK_NOTICE_MS, notice = true)
    toastUntil = android.os.SystemClock.elapsedRealtime() + SDK_NOTICE_MS
    return true
  }

  private fun showPanelToast(message: String) {
    panel?.toast(message)
    toastUntil = android.os.SystemClock.elapsedRealtime() + PANEL_TOAST_MS
  }

  /**
   * 돌발 표지를 하단 바 왼쪽 끝, 새로고침 버튼 위에 차로와 같은 줄로 둔다. 가로에서는 검색·주유 버튼의 오른쪽이다.
   * 차로 등이 그 자리까지 오면 세로는 차로 위, 가로는 버튼 위로 올린다.
   */
  private fun placeRoadSigns(
    navi: View?,
    landscapeLane: GuideScreenBounds?,
    vehicle: GuideScreenBounds?,
    shortcuts: GuideScreenBounds?,
  ): List<GuideScreenBounds> {
    val signs = roadSigns ?: return emptyList()
    if (arrival != null || isSafetyScreen()) {
      signs.hide()
      return emptyList()
    }
    val parent = visiblePictureBounds(navi) ?: return emptyList()
    val gap = dp(ROAD_SIGN_CLEARANCE_DP)
    val left = parent.left + dp(GUIDE_BAR_SIDE_INSET_DP)
    // 경로 객체는 새로고침마다 바뀌므로 안내 지점은 종류와 좌표로 구분한다. 화면을 돌리면 다시 정한다.
    val guide = currentTurnGuide?.curDirection?.let { listOf(it.rgCode, it.location.pos.x, it.location.pos.y, shortcuts != null) }
    return signs.place { count, size ->
      fun blocked(frames: List<GuideScreenBounds>, others: List<GuideScreenBounds>) = frames.any { frame ->
        others.any { it.intersectsRow(frame) && it.left < frame.right + gap && it.right + gap > frame.left }
      }
      if (shortcuts != null) {
        val row = roadSignFrames(count, shortcuts.right + gap, shortcuts.bottom, size, gap, 1)
        val others = listOfNotNull(landscapeLane, vehicle, (panel as? MotoGuideRnPanel)?.recenterBounds())
        if (roadSignLift.next(guide, blocked(row, others))) roadSignFrames(count, left, shortcuts.top - gap, size, gap, 1) else row
      } else {
        val bottom = parent.bottom - dp(GUIDE_FOOTER_OCCLUSION_DP + LANE_FOOTER_GAP_DP)
        val speed = listOfNotNull(visibleSpeedNumberBounds()) + speedSigns.flatMap(::visibleSpeedSignBounds)
        val column = roadSignFrames(count, left, bottom, size, gap, count)
        if (roadSignLift.next(guide, blocked(column, listOfNotNull(laneContentBounds()) + speed))) {
          val raised = bottom - dp(LANE_HEIGHT_DP) - gap
          val top = (speed.maxOfOrNull { it.bottom } ?: parent.top) + gap
          roadSignFrames(count, left, raised, size, gap, roadSignRows(top, raised, size, gap))
        } else column
      }
    }
  }

  private fun syncRoadSigns() {
    roadSigns?.sync { event -> roadEventDistance(event)?.let { it <= ROAD_EVENT_RANGE_M } == true }
    // SDK는 지점을 지나도 설명 창을 닫지 않는다.
    infoPopup?.let { popup ->
      if (popup.roadEvent?.let { roadEventDistance(it) == null } == true) popup.roadEvent = null
    }
  }

  /** 활성 경로에서 돌발 지점까지 남은 m. 지났거나 경로에 없으면 null이다. 경로가 바뀌면 새 객체로 오므로 종류와 좌표로 찾는다. */
  private fun roadEventDistance(event: KNRoadEvent): Int? {
    val route = guidance?.takeIf { arrival == null }?.let(::activeRoute) ?: return null
    val now = android.os.SystemClock.elapsedRealtime()
    return route.roadEventList().orEmpty().filter { it.code == event.code && it.pos == event.pos }
      .firstNotNullOfOrNull { turnState.distance(route, route.remainDistFromLocation(it.location), now) }
  }

  private fun sizeLaneGuide(lane: View) {
    val height = dp(LANE_HEIGHT_DP)
    if (lane.layoutParams.height != height) lane.layoutParams = lane.layoutParams.apply { this.height = height }
    laneCode?.let { code ->
      val metrics = code.layoutParams as? ConstraintLayout.LayoutParams ?: return@let
      val codeHeight = dp(LANE_CODE_HEIGHT_DP)
      val top = dp(LANE_DISTANCE_HEIGHT_DP)
      if (metrics.height != codeHeight || metrics.topMargin != top) {
        metrics.height = codeHeight
        metrics.topMargin = top
        code.layoutParams = metrics
      }
    }
    // SDK는 거리 글자의 폭을 57dp로 고정해 '12.5km'부터 단위가 아랫줄로 밀려 잘린다. 짧은 글자의 자리는
    // 그대로 두고 길 때만 넓힌다. 좌우 여백은 글자 밖으로 나가는 테두리의 몫이다.
    lane.findViewById<TextView>(NaviResources.id.lane_dist_text)?.let { label ->
      if (label.layoutParams.width == ViewGroup.LayoutParams.WRAP_CONTENT) return@let
      label.minWidth = label.layoutParams.width
      label.maxLines = 1
      label.setPadding(dp(3), 0, dp(3), 0)
      label.layoutParams = label.layoutParams.apply { width = ViewGroup.LayoutParams.WRAP_CONTENT }
      laneLabelSize = label.textSize.roundToInt()
    }
  }

  /**
   * 거리 글자가 바뀌었으면 true다. SDK가 거리를 쓴 갱신 안에서 바로 불러 두 글자가 번갈아 보이지 않게 한다. 글자 변경 감시자를
   * 붙이면 편집용 글자로 바뀌어 SDK가 겹쳐 그리는 검은 테두리가 사라진다.
   */
  private fun writeLaneLabel(): Boolean {
    val label = laneGuide?.findViewById<TextView>(NaviResources.id.lane_dist_text) ?: return false
    if (laneLabelSize <= 0) return false
    if (!label.text.contentEquals(laneLabelText)) laneDistance = label.text.toString()
    val paint = TextPaint(label.paint)
    val fit = laneDistanceLabel(laneDistance, laneAhead, laneLabelRoom - label.paddingLeft - label.paddingRight,
      laneLabelSize, minOf(laneLabelSize, dp(LANE_LABEL_MINIMUM_DP))) { text, size ->
      Layout.getDesiredWidth(text, paint.apply { textSize = size.toFloat() })
    }
    val resized = label.textSize.roundToInt() != fit.size
    laneLabelText = fit.text
    if (!resized && label.text.contentEquals(fit.text)) return false
    if (resized) label.setTextSize(TypedValue.COMPLEX_UNIT_PX, fit.size.toFloat())
    label.text = fit.text
    return true
  }

  /**
   * SDK는 차로가 적으면 거리 글자의 오른쪽 끝을 자차 왼쪽에 맞춘다. 세로에서 긴 글자는 왼쪽 돌발 표지까지 가므로 차로 그림의
   * 왼쪽 끝에서 시작한다. 가로는 자차가 바로 위에 있어 그대로 왼쪽으로 늘린다. 다시 배치해야 하면 true다.
   */
  private fun placeLaneLabel(lane: View, viewport: GuideScreenBounds?, shortcuts: GuideScreenBounds?, rail: GuideScreenBounds?): Boolean {
    val label = lane.findViewById<TextView>(NaviResources.id.lane_dist_text) ?: return false
    val code = visiblePictureBounds(laneCode)?.offset(-lane.translationX, 0f) ?: return false
    val frame = visiblePictureBounds(label)?.offset(-lane.translationX - label.translationX, 0f) ?: return false
    val parent = visiblePictureBounds(lane.parent as? View) ?: return false
    val gap = dp(8)
    val right = minOf(parent.right, rail?.left ?: parent.right) - gap
    val left = maxOf(parent.left, shortcuts?.takeIf(frame::intersectsRow)?.right ?: parent.left) + gap
    laneLabelRoom = when {
      viewport == null -> right - code.left
      frame.left < code.left || frame.right < code.right -> frame.right - left
      else -> right - frame.left
    }.toInt().coerceAtLeast(0)
    if (writeLaneLabel()) return true
    val offset = if (viewport == null && laneAhead && frame.left < code.left) code.left - frame.left else 0f
    if (label.translationX != offset) label.translationX = offset
    return false
  }

  /** 다음 회전 카드는 SDK 폭을 쓰다가 거리가 길면 넓힌다. 회전 카드의 최소 폭보다 넓어질 때만 글자 폭을 줄인다. */
  private fun fitNextTurnCard(next: View, maximum: Int): Boolean {
    val image = next.findViewById<View>(NaviResources.id.next_direction_img) ?: return false
    val labels = listOf(NaviResources.id.next_direction_distance, NaviResources.id.next_direction_unit)
      .map { next.findViewById<TextView>(it) ?: return false }
    fun start(view: View) = (view.layoutParams as ViewGroup.MarginLayoutParams).marginStart
    val fixed = start(image) + image.layoutParams.width + labels.sumOf(::start) + dp(12)
    val text = labels.sumOf { ceil(Layout.getDesiredWidth(it.text, TextPaint(it.paint).apply { textScaleX = 1f })).toInt() }
    val landscape = next.resources.configuration.orientation == android.content.res.Configuration.ORIENTATION_LANDSCAPE
    val base = next.resources.getDimensionPixelSize(if (landscape) NaviResources.dimen.size_140 else NaviResources.dimen.size_136)
    val limit = maxOf(base, maximum)
    val scale = if (fixed + text > limit) (limit - fixed).coerceAtLeast(1).toFloat() / text else 1f
    labels.forEach { if (it.textScaleX != scale) it.textScaleX = scale }
    val width = (fixed + text).coerceIn(base, limit)
    if (next.layoutParams.width == width) return false
    next.layoutParams = next.layoutParams.apply { this.width = width }
    return true
  }

  /** 회전 카드 폭. 주행 중에는 문구가 기본 크기로 들어갈 만큼 넓힌다. */
  private fun directionBannerWidth(banner: View): Int {
    val minimum = distanceBannerWidth(banner)
    if (isSafetyScreen() || isBrowsingMap()) return minimum
    val card = turnCardText ?: return minimum
    val content = banner.findViewById<View>(NaviResources.id.cur_direction_layout) ?: return minimum
    val label = content.findViewById<TextView>(NaviResources.id.cur_direction_name)
    val maximum = maxOf(minimum, turnCardMaximum(banner))
    val inset = maneuverTextInset(content)
    val size = maneuverTextSize(label)
    val request = listOf(card.title, card.short, minimum, maximum, inset, size, label.typeface)
    if (request != turnCardRequest) {
      val paint = TextPaint(label.paint)
      fun measure(line: String, size: Int) = Layout.getDesiredWidth(line, paint.apply { textSize = size.toFloat() })
      val fit = fitManeuverOrShort(card.title, card.short, maximum - inset, size, minOf(size, dp(MANEUVER_MINIMUM_DP)), ::measure)
      turnCardWidth = turnCardWidth(measure(fit.text, fit.size), inset, minimum, maximum)
      turnCardRequest = request
    }
    return turnCardWidth
  }

  private fun turnCardMaximum(banner: View): Int {
    val parent = banner.parent as? View ?: return 0
    return turnCardMaximum(parent.width - parent.paddingLeft - parent.paddingRight, parent.width > parent.height, ::dp)
  }

  /**
   * 거리까지 들어가는 폭. 숫자가 바뀔 때마다 움직이지 않게 실제 거리가 아니라 가장 넓은 형식으로 잰다. 기본 글자
   * 크기에서는 [TURN_CARD_WIDTH_DP]다.
   */
  private fun distanceBannerWidth(banner: View): Int {
    val minimum = minimumBannerWidth(banner)
    if (isSafetyScreen() || isBrowsingMap()) return minimum
    val content = banner.findViewById<View>(NaviResources.id.cur_direction_layout) ?: return minimum
    val distance = content.findViewById<TextView>(NaviResources.id.cur_direction_distance)
    val unit = content.findViewById<TextView>(NaviResources.id.cur_direction_unit)
    val request = listOf(distance.textSize, distance.typeface, unit.textSize, unit.typeface)
    if (request != turnDistanceRequest) {
      turnDistanceWidth = listOf("888" to "m", "8.8" to "km", "88" to "km").maxOf { (value, suffix) ->
        naturalTextWidth(distance, value) + naturalTextWidth(unit, suffix)
      } + 1
      turnDistanceRequest = request
    }
    return (turnDistanceWidth + turnDistanceInset(content)).coerceAtMost(turnCardMaximum(banner)).coerceAtLeast(minimum)
  }

  private fun naturalTextWidth(label: TextView, text: CharSequence): Int =
    ceil(Layout.getDesiredWidth(text, TextPaint(label.paint).apply { textScaleX = 1f })).toInt()

  /** 카드 폭에서 거리가 쓰지 못하는 자리. */
  private fun turnDistanceInset(content: View): Int {
    val icon = content.findViewById<View>(NaviResources.id.cur_direction_img)
    fun horizontalSpace(id: Int) = content.findViewById<TextView>(id).let {
      (it.layoutParams as ViewGroup.MarginLayoutParams).marginStart + it.compoundPaddingLeft + it.compoundPaddingRight
    }
    return dp(10) + (icon.layoutParams as ViewGroup.MarginLayoutParams).marginStart + icon.layoutParams.width +
      horizontalSpace(NaviResources.id.cur_direction_distance) + horizontalSpace(NaviResources.id.cur_direction_unit) +
      dp(TURN_TEXT_END_INSET_DP)
  }

  private fun minimumBannerWidth(banner: View): Int {
    if (isSafetyScreen()) return 0
    val parent = banner.parent as? View
    val available = (parent?.width ?: 0) - dp(44)
    if (isBrowsingMap()) {
      // 절반이면 640dp 화면에서 '8.8km'와 가장 긴 문구가 한 줄에 함께 들어가지 않는다.
      return if (parent != null && parent.width > parent.height && available > 0) minOf(dp(340), available * 3 / 5) else 0
    }
    return if (available > 0) minOf(dp(TURN_CARD_WIDTH_DP), available) else dp(TURN_CARD_WIDTH_DP)
  }

  private fun trimBrowsingDirectionPadding(banner: View): Boolean {
    val road = banner.findViewById<View>(NaviResources.id.cur_direction_name)
    val roadParams = road?.layoutParams as? ConstraintLayout.LayoutParams ?: return false
    if (roadParams.startToEnd != NaviResources.id.cur_direction_unit) return false
    val margin = dp(3)
    fun trim(id: Int): Boolean {
      val child = banner.findViewById<View>(id) ?: return false
      val params = child.layoutParams as? ViewGroup.MarginLayoutParams ?: return false
      if (params.topMargin == margin) return false
      params.topMargin = margin
      child.layoutParams = params
      return true
    }
    val iconChanged = trim(NaviResources.id.cur_direction_img)
    val dividerChanged = trim(NaviResources.id.cur_direction_bottom_line)
    return iconChanged || dividerChanged
  }

  private fun verifiedTurnGuide(): KNGuide_Route? {
    if (maneuverTitle == null) return null
    return currentTurnGuide?.takeIf { turnDistance(it) != null }
  }

  /** 현재 회전까지 남은 m. 아직 지나지 않았고 거리를 아는 지시만 카드에 쓴다. */
  private fun turnDistance(guide: KNGuide_Route): Int? {
    val route = turnRoute(guide) ?: return null
    val turn = guide.curDirection?.location ?: return null
    return turnState.distance(route, route.remainDistFromLocation(turn), android.os.SystemClock.elapsedRealtime())
  }

  /** 활성 경로이거나 잠깐 이어서 쓰는 이전 경로에 속한 지시의 경로. */
  private fun turnRoute(guide: KNGuide_Route): KNRoute? {
    if (pendingEdit != null || arrival != null) return null
    val engine = guidance?.takeIf { it.guideState == KNGuideState.KNGuideState_OnRouteGuide } ?: return null
    val route = activeRoute(engine) ?: return null
    val turnRoute = guide.curDirection?.location?.route ?: return null
    if (turnRoute === route || holdsTurn(turnRoute, route)) return turnRoute
    if (!turnState.swapping(turnRoute, route, android.os.SystemClock.elapsedRealtime())) return null
    scheduleTurnExpiry()
    return turnRoute
  }

  /** SDK 조회는 교체 콜백 뒤에도 잠깐 이전 경로를 준다. 그동안에는 콜백이 알린 새 경로를 쓴다. */
  private fun activeRoute(engine: KNGuidance): KNRoute? {
    val route = engine.routesOnGuide?.firstOrNull() ?: return null
    return if (route === trafficReplacedRoute?.get()) trafficReplacement?.get() else route
  }

  private fun holdsTurn(from: KNRoute, to: KNRoute) =
    turnState.holds(from, to, android.os.SystemClock.elapsedRealtime()) { isSameRoute(from, to) }

  /** 현재 회전에서 다음 회전까지의 m. SDK의 다음 회전 카드와 같은 기준이라 GPS와 상관없다. */
  private fun nextTurnDistance(guide: KNGuide_Route): Int? {
    val turn = guide.curDirection?.location ?: return null
    val next = guide.nextDirection?.location ?: return null
    val route = turn.route?.takeIf { it === next.route } ?: return null
    return (route.remainDistFromLocation(turn) - route.remainDistFromLocation(next)).takeIf { it >= 0 }
  }

  /** 객체는 달라도 남은 길이 같으면 같은 경로다. SDK는 경로를 유지하면서 지금 위치에서 시작하는 새 객체를 주기도 한다. */
  private fun isSameRoute(a: KNRoute, b: KNRoute): Boolean {
    fun points(route: KNRoute) = route.mainDirectionList().orEmpty().map {
      RoutePoint(it.rgCode.value, it.location.pos.x.toDouble(), it.location.pos.y.toDouble(), route.remainDistFromLocation(it.location))
    }
    return continuesRoute(points(a), points(b), a.totalDist, b.totalDist, turnState.progress(a))
  }

  /** 새 콜백이 없어도 이탈 직전의 회전을 제때 내린다. */
  private fun scheduleTurnExpiry() {
    handler.removeCallbacks(expireTurn)
    turnState.expiresIn(android.os.SystemClock.elapsedRealtime())?.let { handler.postDelayed(expireTurn, it) }
  }

  private fun setTurnGuide(guide: KNGuide_Route) {
    currentTurnGuide?.curDirection?.let { holdFarLane(it, guide) }
    currentTurnGuide = guide
    val current = guide.curDirection
    val next = guide.nextDirection
    val route = current?.location?.route
    val gap = if (route != null && current.rgCode.value == 0 && next?.rgCode?.value == 2 && next.location.route === route) {
      val currentRemaining = route.remainDistFromLocation(current.location)
      val nextRemaining = route.remainDistFromLocation(next.location)
      if (nextRemaining >= 0 && currentRemaining <= route.totalDist) currentRemaining - nextRemaining else 0
    } else 0
    maneuverShort = shortManeuver(current?.rgCode?.value ?: -1)
    // 출발점은 지시가 아니다.
    maneuverTitle = current?.takeIf { it.rgCode.value != 100 }?.let {
      turnCardManeuver(it.rgCode.value, next?.rgCode?.value, gap, it.directionNames, it.nodeName)
    }
  }

  /** 같은 경로에서 [previous] 갈림길을 지나 다음 지점으로 넘어갔으면 함께 온 먼 차로를 잠시 숨긴다. */
  private fun holdFarLane(previous: KNDirection, guide: KNGuide_Route) {
    val turn = guide.curDirection ?: return
    val route = previous.location.route?.takeIf { it === turn.location.route } ?: return
    if (route.remainDistFromLocation(turn.location) >= route.remainDistFromLocation(previous.location)) return
    if (!isForkCode(previous.rgCode.value)) return farLane.clear()
    val lane = guide.lane?.takeIf { it.location.route === route }
    farLane.forkPassed(lane?.let(::laneKey), lane != null &&
      route.remainDistFromLocation(lane.location) >= route.remainDistFromLocation(previous.location))
  }

  private fun laneKey(lane: KNLane) = lane.location.pos.let { it.x.roundToInt() to it.y.roundToInt() }

  private fun isTurn(direction: KNDirection?) =
    direction != null && isTurnInstruction(direction.rgCode.value, direction.directionNames, direction.nodeName)

  /**
   * SDK 지시가 없거나 쓸 수 없는 지점뿐이면 활성 경로의 안내 지점에서 다음 회전을 찾는다. 위치가 늦으면 지난 회전을
   * 고를 수 있으므로 진행 위치를 아는 때에만 쓴다. [base]의 차로와 도로 정보는 그대로 넘긴다.
   */
  private fun routeTurnGuide(base: KNGuide_Route?): KNGuide_Route? {
    val route = guidance?.let(::activeRoute) ?: return null
    val remaining = turnState.progress(route) ?: return null
    val turns = upcomingTurns(route.mainDirectionList().orEmpty(), remaining,
      { route.remainDistFromLocation(it.location) }, ::isTurn)
    val turn = turns.firstOrNull() ?: return null
    return MotoGuideTurns.guide(turn, turns.getOrNull(1), base)
  }

  /** 다음 회전이 동작도 지명도 없는 지점이면 그 뒤의 쓸 수 있는 회전으로 바꾼다. */
  private fun withUsableNext(guide: KNGuide_Route): KNGuide_Route {
    if (guide.nextDirection == null || isTurn(guide.nextDirection)) return guide
    val turn = guide.curDirection ?: return guide
    val route = turn.location.route ?: return guide
    val next = upcomingTurns(route.mainDirectionList().orEmpty(), route.remainDistFromLocation(turn.location),
      { route.remainDistFromLocation(it.location) }, ::isTurn).firstOrNull()
    return MotoGuideTurns.guide(turn, next, guide)
  }

  /** SDK는 지시가 바뀔 때만 콜백을 주므로, 카드가 비면 SDK에 남은 현재 지시를 직접 읽는다. */
  private fun restoreTurnGuide() {
    if (!started || arrival != null || isSafetyScreen() || isTurn(verifiedTurnGuide()?.curDirection)) return
    val engine = guidance ?: return
    val current = engine.routeGuide
    val guide = current?.takeIf { it !== currentTurnGuide && isTurn(it.curDirection) && turnDistance(it) != null }?.let(::withUsableNext)
      ?: routeTurnGuide(current)?.takeIf { turnDistance(it) != null } ?: return
    // 화살표와 거리도 같은 지시로 맞춘 뒤 문구를 바꾼다.
    view?.guidanceDidUpdateRouteGuide(engine, guide)
    syncRoadSigns()
    setTurnGuide(guide)
    updateDirectionBanner()
  }

  /**
   * 회전 카드에 쓸 내용. [turnMeters]는 확인된 회전까지의 거리다. 회전이 없으면 경로 상태, 그것도 아니면 경로에서 아는
   * 지점과 거리를 쓴다. 새로고침이나 자동 확인은 재탐색으로 표시하지 않는다.
   */
  private fun turnCardContent(turnMeters: Int?): TurnCardText? {
    val title = maneuverTitle
    if (title != null && turnMeters != null) return TurnCardText(title, maneuverShort, turnMeters)
    if (!started) return null
    turnCardStatus(turnState.searching || pendingEdit != null, turnState.offRoute)?.let { return TurnCardText(it, it) }
    if (!isOnRoute()) return null
    val route = guidance?.let(::activeRoute) ?: return null
    val vias = route.mainDirectionList().orEmpty().filter { it.rgCode == KNRGCode.KNRGCode_Via }
      .map { route.remainDistFromLocation(it.location) }
    return routeDestination(turnState.progress(route), route.totalDist, vias, remainingVias().map { it.name }, guideTrip?.goal?.name)
      ?.let { TurnCardText(it.name, it.short, it.meters,
        if (it.via) NaviResources.drawable.map_pin_via else NaviResources.drawable.map_pin_end) }
  }

  private fun isOnRoute(): Boolean = arrival == null &&
    guidance?.let { it.guideState == KNGuideState.KNGuideState_OnRouteGuide && !it.routesOnGuide.isNullOrEmpty() } == true

  /** 도착 카드는 회전 카드와 같은 자리에서 시작한다. */
  private fun layoutArrivalCard(): Boolean {
    val card = arrivalCardView?.takeIf { it.visibility == View.VISIBLE } ?: return false
    val root = guideRoot ?: return false
    // 펼친 메뉴와 어두운 배경, 열린 검색·주유소 창은 카드 위에 놓는다.
    val covered = panel?.expanded == true || (panel as? MotoGuideRnPanel)?.lookupOpen == true
    val depth = if (covered) -card.elevation else 0f
    if (card.translationZ != depth) card.translationZ = depth
    val inset = dp(TURN_CARD_EDGE_INSET_DP)
    val available = root.width - root.paddingLeft - root.paddingRight - 2 * inset
    if (available <= 0) return false
    val width = minOf(dp(ARRIVAL_CARD_MAX_WIDTH_DP), if (root.width > root.height) available / 2 else available)
    val top = (directionStatusInset ?: (view?.statusbarHeight ?: 0)) + inset
    val params = card.layoutParams as FrameLayout.LayoutParams
    if (params.width == width && params.topMargin == top && params.marginStart == inset) return false
    params.width = width
    params.topMargin = top
    params.marginStart = inset
    card.layoutParams = params
    return true
  }

  private fun updateArrivalCard() {
    val card = arrivalCardView ?: return
    card.update(arrivalCard.content(guideTrip?.goal?.name, goalAddress, driveRecord,
      editing = previewToken != null || pendingEdit != null), night = view?.useDarkMode == true)
  }

  /** 회전 대신 경로의 지점을 보여줄 때만 [pin]을 놓고, SDK가 그림을 바꾸지 않은 채 회전이 돌아오면 화살표를 되돌린다. */
  private fun updateRoutePin(image: ImageView, pin: Int?) {
    val shown = routePin
    if (shown != null && shown.first == pin && image.drawable === shown.second) return
    if (shown == null || image.drawable !== shown.second) replacedTurnImage = image.drawable
    if (pin != null) {
      val drawable = image.context.getDrawable(pin) ?: return
      image.setImageDrawable(drawable)
      routePin = pin to drawable
    } else {
      if (shown != null && image.drawable === shown.second) image.setImageDrawable(replacedTurnImage)
      routePin = null
      replacedTurnImage = null
    }
  }

  /** 회전이나 경로의 지점은 그림·거리와 함께, 경로 상태는 문구만 보여준다. 보여줄 값이 없으면 카드를 숨긴다. */
  private fun updateManeuverLabel(content: View, turnMeters: Int?): Boolean {
    val card = turnCardContent(turnMeters)
    val meters = card?.meters
    turnCardText = card
    updateRoutePin(content.findViewById(NaviResources.id.cur_direction_img), card?.pin)
    val marquee = content.findViewById<KNMarqueeTextView>(NaviResources.id.cur_direction_marquee_name)
    val label = content.findViewById<TextView>(NaviResources.id.cur_direction_name)
    // 이전 화살표와 거리는 가리되 SDK 카드의 측정과 다음 회전 카드 배치는 유지한다.
    for ((id, opacity) in currentTurnDetailOpacity) {
      val child = content.findViewById<View>(id)
      if (meters != null || child == null) opacity.clear() else opacity.apply(child, -opacity.base(child))
    }
    val measured = meters != null && updateTurnDistance(content, meters)
    // 내용을 채우는 프레임에 함께 나타나고, 숨길 때는 마지막 내용을 바꾸지 않는다.
    if (card == null) turnCardOpacity.apply(content, -turnCardOpacity.base(content)) else turnCardOpacity.clear()
    content.importantForAccessibility = if (card == null) View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS
      else View.IMPORTANT_FOR_ACCESSIBILITY_AUTO
    if (marquee.visibility != View.INVISIBLE) marquee.visibility = View.INVISIBLE
    if (label.visibility != View.VISIBLE) label.visibility = View.VISIBLE
    val restyle = label.maxLines != 1 || label.ellipsize != null || label.includeFontPadding
    if (restyle) {
      // SDK의 자동 스크롤 영역을 숨기고 같은 자리에 앱의 회전 동작을 표시한다.
      label.maxLines = 1
      label.ellipsize = null
      label.includeFontPadding = false
      label.typeface = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) Typeface.create(label.typeface, 600, false)
        else Typeface.create(label.typeface, Typeface.BOLD)
    }
    val fitted = card != null && fitManeuverLabel(content, label, marquee, card.title, card.short, meters != null)
    centerWaitingText(content, label, card != null && meters == null)
    return restyle || fitted || measured
  }

  /** 한 줄에 들어가는 문구와 크기로 쓴다. 줄이거나 바꾼 이름은 화면 낭독에 그대로 남긴다. */
  private fun fitManeuverLabel(content: View, label: TextView, marquee: View, text: String, short: String, turn: Boolean): Boolean {
    val banner = view?.curDirComponent ?: return false
    val width = maneuverTextWidth(content, banner)
    if (width <= 0) return false
    val maximum = maneuverTextSize(label)
    val minimum = minOf(maximum, dp(MANEUVER_MINIMUM_DP))
    val request = listOf(text, short, width, maximum, minimum)
    if (request != maneuverRequest) {
      val paint = TextPaint(label.paint)
      maneuverFit = fitManeuverOrShort(text, short, width, maximum, minimum) { line, size ->
        Layout.getDesiredWidth(line, paint.apply { textSize = size.toFloat() })
      }
      maneuverRequest = request
    }
    val fit = maneuverFit ?: return false
    val shown = fit.text
    val size = fit.size.toFloat()
    val description = text.takeIf { it != shown }
    // SDK 글꼴은 줄 높이가 글자보다 훨씬 크다. 가장 큰 글자의 줄 높이를 남겨 문구가 줄어도 카드 높이를 유지한다.
    val height = Paint(label.paint).apply { textSize = maximum.toFloat() }.fontMetricsInt.let { it.descent - it.ascent }
    val gravity = if (turn) Gravity.START or Gravity.CENTER_VERTICAL else Gravity.CENTER
    var changed = false
    if (!label.text.contentEquals(shown) || label.textSize != size || label.gravity != gravity) {
      turnCardShadow?.labelWillChange(banner, label, turn)
    }
    if (!label.text.contentEquals(shown)) { label.text = shown; changed = true }
    if (label.textSize != size) { label.setTextSize(TypedValue.COMPLEX_UNIT_PX, size); changed = true }
    if (label.gravity != gravity) { label.gravity = gravity; changed = true }
    if (label.minHeight != height) { label.minHeight = height; changed = true }
    // 숨긴 SDK 문구가 카드 높이와 앱 문구의 자리를 정한다. 둘러보기를 오가도 같은 자리에 놓이게 한 줄 높이로 고정한다.
    if (marquee.layoutParams.height != height) {
      marquee.layoutParams = marquee.layoutParams.apply { this.height = height }
      changed = true
    }
    if (label.contentDescription != description) label.contentDescription = description
    return changed
  }

  private fun maneuverTextSize(label: View): Int = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_SP,
    if (isBrowsingMap()) 23f else 17f, label.resources.displayMetrics).roundToInt()

  private fun maneuverTextWidth(content: View, banner: View): Int {
    val card = directionBannerWidth(banner).takeIf { it > 0 }
      ?: ((banner.parent as? View)?.width ?: 0) - 2 * dp(TURN_CARD_EDGE_INSET_DP)
    return card - maneuverTextInset(content)
  }

  /** 카드 폭에서 문구가 쓰지 못하는 자리. 둘러보기에서는 같은 줄의 거리도 뺀다. */
  private fun maneuverTextInset(content: View): Int {
    fun taken(id: Int): Int {
      val child = content.findViewById<View>(id)
      val width = if (child is TextView) ceil(Layout.getDesiredWidth(child.text, child.paint)).toInt() +
        child.compoundPaddingLeft + child.compoundPaddingRight else child.layoutParams.width
      return (child.layoutParams as ViewGroup.MarginLayoutParams).marginStart + width
    }
    val row = if (isBrowsingMap()) taken(NaviResources.id.cur_direction_distance) + taken(NaviResources.id.cur_direction_unit) else 0
    val label = content.findViewById<View>(NaviResources.id.cur_direction_name).layoutParams as ViewGroup.MarginLayoutParams
    return dp(10) + taken(NaviResources.id.cur_direction_img) + row + label.marginStart + dp(TURN_TEXT_END_INSET_DP)
  }

  /**
   * SDK 카드는 위치를 받아야 거리를 쓴다. 첫 위치 전, 새 화면, 경로 객체만 바뀐 때에도 비거나 어긋나지 않게
   * 같은 형식으로 쓴다. 위치가 계속 오면 SDK가 쓴 값과 같다.
   */
  private fun updateTurnDistance(content: View, meters: Int): Boolean {
    val (value, unit) = MotoGuideTurns.distance(meters)
    val distance = content.findViewById<TextView>(NaviResources.id.cur_direction_distance)
    val label = content.findViewById<TextView>(NaviResources.id.cur_direction_unit)
    if (distance.text.contentEquals(value) && label.text.contentEquals(unit)) return false
    distance.text = value
    label.text = unit
    fitTurnDistance(content, distanceBannerWidth(view?.curDirComponent ?: return true))
    return true
  }

  /** 지도 가운데 회전 그림의 거리도 회전 카드와 같은 값으로 맞춘다. */
  private fun updatePopupDistance(meters: Int): Boolean {
    val label = directionPopup?.takeIf { it.isShown }
      ?.findViewById<TextView>(NaviResources.id.cur_direction_popup_distance) ?: return false
    val (value, unit) = MotoGuideTurns.distance(meters)
    if (label.text.contentEquals(value + unit)) return false
    label.text = value + unit
    return true
  }

  /** 다음 회전 거리는 SDK가 지시와 함께 쓴다. 비어 있을 때만 채운다. */
  private fun fillNextTurnDistance(card: View, meters: Int): Boolean {
    val distance = card.findViewById<TextView>(NaviResources.id.next_direction_distance)
    if (!distance.text.isNullOrBlank()) return false
    val (value, unit) = MotoGuideTurns.distance(meters)
    distance.text = value
    card.findViewById<TextView>(NaviResources.id.next_direction_unit).text = unit
    return true
  }

  /** 화살표와 거리가 없는 상태 문구는 카드 가운데에 둔다. 카드 전환 중에는 전환의 도착점으로 넘긴다. */
  private fun centerWaitingText(content: View, label: TextView, waiting: Boolean) {
    val lines = label.layout?.takeIf { it.lineCount > 0 }
    var horizontal = 0f
    var vertical = 0f
    if (waiting && lines != null) {
      // 문구가 가운데 정렬이므로 문구 영역의 중심만 카드 중심으로 옮긴다.
      horizontal = (content.width - label.width) / 2f - label.left
      vertical = (content.height - label.height) / 2f - label.top
    }
    turnCardShadow?.setLabelRest(horizontal, vertical)
    if (!waiting || lines == null || turnCardShadow?.isTransitioning == true) {
      waitingTextHorizontal.clear()
      waitingTextVertical.clear()
      return
    }
    waitingTextHorizontal.apply(label, horizontal)
    waitingTextVertical.apply(label, vertical)
  }

  private fun layoutLandscapeTurnContent(content: View, browsing: Boolean): Boolean {
    val image = content.findViewById<View>(NaviResources.id.cur_direction_img)
    val distance = content.findViewById<View>(NaviResources.id.cur_direction_distance)
    val unit = content.findViewById<View>(NaviResources.id.cur_direction_unit)
    val road = content.findViewById<TextView>(NaviResources.id.cur_direction_name)
    val distanceParams = distance.layoutParams as ConstraintLayout.LayoutParams
    // 동작 문구는 대기 중에 넓어지므로 SDK 문구의 자리로 배치 여부를 판단한다.
    val marquee = content.findViewById<View>(NaviResources.id.cur_direction_marquee_name)
    val roadParams = marquee.layoutParams as ConstraintLayout.LayoutParams
    val roadAnchor = if (browsing) unit.id else image.id
    if (content.layoutParams.width == ViewGroup.LayoutParams.MATCH_PARENT &&
      distanceParams.startToEnd == image.id && roadParams.startToEnd == roadAnchor) return false

    // SDK의 가로 카드에서는 아이콘과 거리 아래 문구의 위치를 카드 폭에 맞춰 다시 배치한다.
    val parent = ConstraintLayout.LayoutParams.PARENT_ID
    val wrap = ViewGroup.LayoutParams.WRAP_CONTENT
    content.layoutParams = content.layoutParams.apply {
      width = ViewGroup.LayoutParams.MATCH_PARENT
      height = wrap
    }
    image.layoutParams = ConstraintLayout.LayoutParams(image.layoutParams.width, image.layoutParams.height).apply {
      startToStart = parent
      topToTop = parent
      if (browsing) bottomToBottom = parent
      marginStart = dp(8)
      topMargin = dp(if (browsing) 3 else 7)
      bottomMargin = dp(if (browsing) 3 else 7)
    }
    distance.layoutParams = ConstraintLayout.LayoutParams(wrap, wrap).apply {
      startToEnd = image.id
      topToTop = parent
      if (browsing) bottomToBottom = parent
      marginStart = dp(8)
      topMargin = dp(if (browsing) 0 else 5)
    }
    unit.layoutParams = ConstraintLayout.LayoutParams(wrap, wrap).apply {
      startToEnd = distance.id
      baselineToBaseline = distance.id
      marginStart = dp(2)
    }
    for (label in listOf(road, marquee)) {
      label.layoutParams = ConstraintLayout.LayoutParams(0, wrap).apply {
        startToEnd = roadAnchor
        endToEnd = parent
        if (browsing) topToTop = parent else topToBottom = distance.id
        bottomToBottom = parent
        marginStart = dp(8)
        marginEnd = dp(TURN_TEXT_END_INSET_DP)
        bottomMargin = dp(if (browsing) 0 else 10)
        verticalBias = if (browsing) .5f else 0f
      }
    }
    return true
  }

  private fun updateDirectionBanner() {
    val naviView = view ?: return
    val banner = naviView.curDirComponent
    val content = banner.findViewById<View>(NaviResources.id.cur_direction_layout) ?: return
    val floating = !isSafetyScreen()
    val compact = floating && !isBrowsingMap()
    val landscape = floating && naviView.width > naviView.height
    val params = banner.layoutParams as? ConstraintLayout.LayoutParams ?: return
    val next = naviView.nextDirComponent
    val nextParams = next.layoutParams as? ConstraintLayout.LayoutParams ?: return
    if (floating) {
      val meters = verifiedTurnGuide()?.let(::turnDistance)
      val guide = currentTurnGuide.takeIf { meters != null }
      updateManeuverLabel(content, meters)
      if (guide?.curDirection?.rgCode?.value == 101) {
        // SDK의 원형 '도착' 표지 대신 지도와 같은 도착 핀을 쓴다. 다음 지시가 오면 SDK가 그림을 바꾼다.
        val image = content.findViewById<ImageView>(NaviResources.id.cur_direction_img)
        val pin = goalPin ?: content.context.getDrawable(NaviResources.drawable.map_pin_end).also { goalPin = it }
        if (image.drawable !== pin) image.setImageDrawable(pin)
      }
    } else {
      currentTurnDetailOpacity.values.forEach(GuidePictureTranslation::clear)
      turnCardOpacity.clear()
      waitingTextHorizontal.clear()
      waitingTextVertical.clear()
      content.findViewById<View>(NaviResources.id.cur_direction_marquee_name).layoutParams.height = ViewGroup.LayoutParams.WRAP_CONTENT
    }
    if (landscape) layoutLandscapeTurnContent(content, !compact)
    val start = if (floating) dp(TURN_CARD_EDGE_INSET_DP) else 0
    val statusHeight = directionStatusInset ?: naviView.statusbarHeight
    val top = if (floating) statusHeight + start else 0
    val paddingTop = if (floating) 0 else naviView.statusbarHeight
    val leading = if (floating) dp(10) else 0 // SDK 아이콘 기본 8dp와 합쳐 18dp를 확보한다.
    if (content.paddingTop != paddingTop || content.paddingLeft != leading) {
      content.setPadding(leading, paddingTop, content.paddingRight, content.paddingBottom)
    }
    val width = directionBannerWidth(banner)
    if (floating) {
      for (id in listOf(NaviResources.id.cur_direction_marquee_name, NaviResources.id.cur_direction_name)) {
        val label = content.findViewById<View>(id)
        val labelParams = label.layoutParams as ViewGroup.MarginLayoutParams
        if (labelParams.marginEnd != dp(TURN_TEXT_END_INSET_DP)) {
          labelParams.marginEnd = dp(TURN_TEXT_END_INSET_DP)
          label.layoutParams = labelParams
        }
      }
    }
    // 문구 때문에 카드 폭이 움직여도 거리 글자는 그대로이도록 거리로 정한 폭에 맞춘다.
    fitTurnDistance(content, distanceBannerWidth(banner))
    if (params.width != width || params.marginStart != start || params.marginEnd != start || params.topMargin != top ||
      (landscape && (params.height != ViewGroup.LayoutParams.WRAP_CONTENT || params.bottomToTop != ConstraintLayout.LayoutParams.UNSET ||
        params.bottomToBottom != ConstraintLayout.LayoutParams.UNSET))) {
      if (compact && params.width != width && params.width == appliedTurnCardWidth) turnCardShadow?.prepareResize(banner)
      params.width = width
      params.marginStart = start
      params.marginEnd = start
      params.topMargin = top
      params.horizontalBias = 0f
      if (landscape) {
        // SDK 가로 제약은 회전 카드를 화면 아래까지 늘리므로 왼쪽 상단에 고정한다.
        params.height = ViewGroup.LayoutParams.WRAP_CONTENT
        params.bottomToTop = ConstraintLayout.LayoutParams.UNSET
        params.bottomToBottom = ConstraintLayout.LayoutParams.UNSET
      }
      banner.layoutParams = params
    }
    appliedTurnCardWidth = if (compact) width else 0
    if (nextParams.marginStart != start || nextParams.topMargin != 0 ||
      (landscape && (nextParams.height != dp(44) || nextParams.topToBottom != banner.id ||
        nextParams.bottomToTop != ConstraintLayout.LayoutParams.UNSET || nextParams.bottomToBottom != ConstraintLayout.LayoutParams.UNSET))) {
      nextParams.marginStart = start
      nextParams.topMargin = 0
      if (landscape) {
        nextParams.topToTop = ConstraintLayout.LayoutParams.UNSET
        nextParams.topToBottom = banner.id
        nextParams.bottomToTop = ConstraintLayout.LayoutParams.UNSET
        nextParams.bottomToBottom = ConstraintLayout.LayoutParams.UNSET
        nextParams.height = dp(44)
      }
      next.layoutParams = nextParams
    }
    if (floating && !compact) trimBrowsingDirectionPadding(banner)
    content.findViewById<View>(NaviResources.id.cur_direction_bottom_line)?.let { line ->
      val alpha = if (floating) 0f else 1f
      if (line.alpha != alpha) line.alpha = alpha
    }
    currentTurnBackground.update(content, floating, dp(14).toFloat(),
      content.context.getColor(R.color.moto_guide_current_turn_day), transparent = turnCardShadow != null)
    next.findViewById<View>(NaviResources.id.next_direction_layout)?.let {
      // 아래 카드는 뒤쪽 배경으로 확장하고, SDK의 다음 회전 행은 원래 높이에 둔다.
      nextTurnBackground.update(it, compact && turnCardShadow != null, dp(12).toFloat(),
        content.context.getColor(if (view?.useDarkMode == true) R.color.moto_guide_next_turn_night
          else R.color.moto_guide_next_turn_day), transparent = true)
      val distance = it.findViewById<TextView>(NaviResources.id.next_direction_distance)
      val unit = it.findViewById<TextView>(NaviResources.id.next_direction_unit)
      if (distance.currentTextColor != Color.WHITE) distance.setTextColor(Color.WHITE)
      if (unit.currentTextColor != Color.WHITE) unit.setTextColor(Color.WHITE)
    }
  }

  private fun updateSpeedLabel() {
    val label = speedLabel ?: return
    if (!label.isShown) return
    if (!label.text.contentEquals(speedText)) label.text = speedText
    val night = view?.useDarkMode == true
    val color = if (speedText == "—") {
      label.context.getColor(if (night) NaviResources.color.gray_400 else NaviResources.color.gray_600)
    } else if (night) Color.WHITE else Color.BLACK
    if (label.currentTextColor != color) label.setTextColor(color)
  }

  private fun layoutSpeed(naviView: KNNaviView) {
    val speed = naviView.speedComponent
    val parent = speed.parent as? View ?: return
    val landscape = naviView.width > naviView.height && !isSafetyScreen()
    // 도착 카드는 회전 카드보다 높아 세로 화면의 속도와 표지를 가리므로 카드 아래로 내린다.
    val card = arrivalCardView?.takeIf { !landscape && it.visibility == View.VISIBLE && it.height > 0 }
    val moved = landscape || card != null
    if (!moved && !speedDocked) return

    // SDK가 배치한 속도·표지 사이 세로 간격을 유지하고 전체를 경로 막대 왼쪽에 둔다.
    val right = parent.width - parent.paddingRight - dp(44)
    val y = if (card != null) {
      val origin = IntArray(2)
      parent.getLocationInWindow(origin)
      val parentTop = origin[1]
      card.getLocationInWindow(origin)
      maxOf(0, origin[1] + card.height + dp(8) - parentTop - speed.top).toFloat()
    } else ((directionStatusInset ?: naviView.statusbarHeight) + dp(24) - speed.top).toFloat()
    val primarySign = speedSigns.firstOrNull()
    fun move(view: View, extraGap: Int = 0) {
      if (view.parent !== parent) return
      val x = if (landscape) (right - view.right - extraGap).toFloat() else 0f
      val offsetY = if (moved) y else 0f
      if (view.translationX != x) view.translationX = x
      if (view.translationY != offsetY) view.translationY = offsetY
    }
    move(speed)
    primarySign?.let { move(it) }
    speedSigns.getOrNull(1)?.let { secondary ->
      val besidePrimary = primarySign != null && primarySign.visibility == View.VISIBLE && secondary.top == primarySign.top
      move(secondary, if (besidePrimary) primarySign.width + dp(8) else 0)
    }
    speedDocked = moved
  }

  private fun fitTurnDistance(content: View, cardWidth: Int) {
    val distance = content.findViewById<TextView>(NaviResources.id.cur_direction_distance)
    val unit = content.findViewById<TextView>(NaviResources.id.cur_direction_unit)
    var scale = 1f
    if (cardWidth > 0) {
      val available = cardWidth - turnDistanceInset(content)
      val natural = naturalTextWidth(distance, distance.text) + naturalTextWidth(unit, unit.text)
      // 거리와 단위가 길 때만 가로 폭을 함께 줄여 카드가 커지지 않게 한다.
      if (natural > available) scale = (available - 1).coerceAtLeast(1).toFloat() / natural
    }
    if (distance.textScaleX != scale) distance.textScaleX = scale
    if (unit.textScaleX != scale) unit.textScaleX = scale
  }

  private var guideTrip: KNTrip? = null
  private var goalAddress = initial.goalAddress
  private var lastRouteSummary: Pair<Number, Number>? = null
  private var activePriority = KNRoutePriority.KNRoutePriority_Recommand
  private var previewToken: Int? = null
  private var previewPassed = emptyList<KNPOI>()
  private var previewRemaining = emptyList<KNPOI>()
  private var previousPassed = emptyList<KNPOI>()
  private var pendingEdit: GuideEdit? = null
  private val editRouteTimeout = Runnable { rejectEdit("E_KNSDK_RESUME_TIMEOUT") }
  private var lastGps: KNGPSData? = null
  private val roadName = GuideRoadName()
  private val regionName = GuideRegionName()
  private val expireRoadName = Runnable { updatePanel() }
  private val expireTurn = Runnable {
    if (!ended) {
      updateDirectionBanner()
      updatePanel()
      scheduleTurnExpiry()
    }
  }
  private var refreshing = false
  private var volume = 1f
  private val endGate = GuideEndGate()
  private var arrival: GuideArrivalRecovery? = null
  private val arrivalCard = GuideArrivalCard()
  private val driveRecord = GuideDriveRecord()
  private var arrivalCardView: GuideArrivalCardView? = null
  private var poiSheet: GuidePoiSheet? = null
  private var goalPin: Drawable? = null
  private var arrivalPin: KNMapMarker? = null
  private var arrivalRecorded = false
  // 경로를 넘기기 전의 복귀 요청. 취소하거나 바뀌면 늦은 응답을 버린다.
  private var recoveryRequest: Any? = null
  private val recoveryTimeout = Runnable { recoveryFailed() }
  private var recoveryTrip: KNTrip? = null
  private var recoveryPassed = emptyList<KNPOI>()
  private val poiListener = object : KNMapPOIEventListener {
    override fun onSingleTapped(mapView: KNMapView?, poiId: Long, poiName: Array<String?>?, coordinate: FloatPoint) {
      val tap = guidePoiTap(poiName, coordinate.x, coordinate.y) ?: return
      onMain { emitPoiTap(tap) }
    }
    override fun onDoubleTapped(mapView: KNMapView?, poiId: Long, poiName: Array<String?>?, coordinate: FloatPoint) = Unit
    override fun onLongPressed(mapView: KNMapView?, poiId: Long, poiName: Array<String?>?, coordinate: FloatPoint) = Unit
  }
  private val arrivalGpsReceiver = object : KNGPSReceiver {
    override fun didReceiveGpsData(data: KNGPSData) {
      onMain { handleArrivalLocation(data) }
    }
  }


  fun prepare() {
    val request = request ?: return
    handler.postDelayed(timeout, 60_000)
    try {
      KNSDK.install(application, application.filesDir.resolve("kakao-navi").absolutePath)
      installed = true
      val appVersion = application.packageManager.getPackageInfo(application.packageName, 0).versionName ?: "1"
      KNSDK.initializeWithAppKey(
        request.appKey, appVersion, null, null, KNLanguageType.KNLanguageType_KOREAN,
      ) { error ->
        onMain {
          if (ended) return@onMain
          if (error != null) {
            finishGuide("카카오내비 초기화에 실패했습니다.", "E_KNSDK_INIT_${error.code}")
          } else requestRoute(request)
        }
      }
    } catch (_: RuntimeException) {
      finishGuide("카카오내비를 준비하지 못했어요. 다시 시도해 주세요.")
    }
  }

  private fun requestRoute(request: KakaoGuideSession) {
    val origin = poi("출발지", request.startLng, request.startLat)
    val destination = poi(request.goalName, request.goalLng, request.goalLat)
    val vias = request.vias.chunked(2).mapIndexed { index, pair ->
      poi("경유지 ${index + 1}", pair[0], pair[1])
    }.toMutableList()
    KNSDK.makeTripWithStart(origin, destination, vias.ifEmpty { null }) { error, trip ->
      onMain {
        if (ended) return@onMain
        if (error != null || trip == null) {
          fail(error)
          return@onMain
        }
        trip.setRouteConfig(KNRouteConfiguration(KNCarType.KNCarType_Bike))
        trip.routeWithPriority(request.priority, avoidOptions) { routeError, routes ->
          onMain {
            if (ended) return@onMain
            if (routeError != null || routes.isNullOrEmpty()) fail(routeError)
            else {
              guideTrip = trip
              activePriority = request.priority
              val main = request.appActivity.get()
              if (main == null || main.isFinishing || !main.hasWindowFocus()) cancelGuide()
              else try {
                main.startActivity(request.guideIntent(main))
              } catch (_: RuntimeException) {
                finishGuide("카카오내비 안내 화면을 열지 못했어요.")
              }
            }
          }
        }
      }
    }
  }

  private fun poi(name: String, longitude: Double, latitude: Double): KNPOI {
    val coordinate = KNSDK.convertWGS84ToKATEC(longitude, latitude)
    return KNPOI(name, coordinate.x.roundToInt(), coordinate.y.roundToInt())
  }

  fun hasWindowFocus() = host?.hasWindowFocus() == true

  fun handleBack() {
    poiSheet?.let {
      it.close()
      return
    }
    if ((panel as? MotoGuideRnPanel)?.handleLookupBack() == true) return
    if (!started) cancelGuide()
    else if (panel?.expanded == true) panel?.setExpanded(false)
    else confirmEnd()
  }

  private fun confirmEnd() {
    val host = host ?: return
    AlertDialog.Builder(host)
      .setTitle("길안내를 종료할까요?")
      .setNegativeButton("계속 안내", null)
      .setPositiveButton("안내 종료") { _, _ -> finishGuide() }
      .show()
  }

  fun attach(screen: KakaoGuideActivity): Boolean {
    val trip = guideTrip ?: return false
    val engine = guidance ?: KNSDK.sharedGuidance() ?: return false
    if (ended || (host != null && !parked && !restoring)) return false
    if (host != null) destroyView()
    host = screen
    parked = false
    restoring = false
    handler.removeCallbacks(closeOrphanedGuide)
    val naviView = KNNaviView(screen).apply {
      // SDK UI에서 경로 설정을 다시 만들 때도 이륜차 차종을 사용한다.
      carType = KNCarType.KNCarType_Bike
      sndVolume = volume
      guideStateDelegate = this@KakaoGuideController
      stateDelegate = this@KakaoGuideController
    }
    view = naviView
    // 이전 화면이나 화면이 없는 동안 보관한 지시는 새 화면의 화살표와 거리에 들어가 있지 않다.
    currentTurnGuide = null
    maneuverTitle = null
    guidance = engine
    engine.guideStateDelegate = this
    engine.locationGuideDelegate = this
    engine.routeGuideDelegate = this
    engine.safetyGuideDelegate = this
    engine.voiceGuideDelegate = this
    engine.citsGuideDelegate = this
    val root = FrameLayout(screen).apply {
      setBackgroundColor(0xFF18181B.toInt())
      addView(naviView, FrameLayout.LayoutParams(-1, -1))
    }
    val statusBarBackground = View(screen).apply {
      setBackgroundColor(0xFF18181B.toInt())
      importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
      root.addView(this, FrameLayout.LayoutParams(-1, 0, Gravity.TOP))
    }
    guideRoot = root
    viewState = KNNaviViewState.NONE
    directionStatusInset = null
    guideStatusTop = null
    speedLabel = naviView.speedComponent.findViewById(NaviResources.id.speed_meter)
    speedSigns = listOfNotNull(
      naviView.findViewById<View>(NaviResources.id.component_sign_first),
      naviView.findViewById<View>(NaviResources.id.component_sign_second),
    )
    naviView.curDirComponent.setBackgroundColor(R.color.moto_guide_current_turn_day, R.color.moto_guide_current_turn_night)
    naviView.nextDirComponent.setBackgroundColor(R.color.moto_guide_next_turn_day, R.color.moto_guide_next_turn_night)
    val turn = naviView.curDirComponent
    (turn.parent as? ConstraintLayout)?.let { parent ->
      // 하나의 윤곽 아래에서 그림자를 그려 SDK 지도와 경고의 높이 순서를 보존한다.
      turnCardShadow = TurnCardShadow(screen, dp(14).toFloat(), dp(7).toFloat(), dp(3).toFloat()).also { shadow ->
        parent.addView(shadow, parent.indexOfChild(turn), ConstraintLayout.LayoutParams(0, 0).apply {
          startToStart = ConstraintLayout.LayoutParams.PARENT_ID
          endToEnd = ConstraintLayout.LayoutParams.PARENT_ID
          topToTop = ConstraintLayout.LayoutParams.PARENT_ID
        })
      }
    }
    updateDirectionBanner()
    directionPopup = naviView.findViewById<ViewGroup>(NaviResources.id.component_cur_direction_popup)?.apply {
      val params = layoutParams as ConstraintLayout.LayoutParams
      params.width = dp(160)
      params.height = dp(134)
      params.topToBottom = ConstraintLayout.LayoutParams.UNSET
      params.bottomToTop = ConstraintLayout.LayoutParams.UNSET
      params.topToTop = ConstraintLayout.LayoutParams.PARENT_ID
      params.bottomToBottom = ConstraintLayout.LayoutParams.PARENT_ID
      params.verticalBias = .49f
      layoutParams = params
      findViewById<View>(NaviResources.id.cur_direction_img_layout)?.also { image ->
        image.layoutParams = image.layoutParams.apply { width = dp(80); height = dp(80) }
      }
      findViewById<android.widget.TextView>(NaviResources.id.cur_direction_popup_distance)?.apply {
        maxLines = 1
        minHeight = dp(44)
      }
    }
    junctionPicture = naviView.findViewById<ViewGroup>(NaviResources.id.component_popup_info)?.let(::GuideJunctionPicture)
    laneGuide = naviView.findViewById<View>(NaviResources.id.component_lane)
    laneCode = laneGuide?.findViewById(NaviResources.id.lane_code)
    laneCode?.apply {
      // 같은 SDK 색을 한 번만 그려 일반 차선과 포켓이 만나는 아랫선을 맞춘다.
      background = GuideLaneBackground(context.getColor(NaviResources.color.lane_view_item_bg))
      // SDK가 차로 수에 맞춰 정한 차로 그림의 경계에만 마스크를 씌운다.
      outlineProvider = object : android.view.ViewOutlineProvider() {
        override fun getOutline(view: View, outline: android.graphics.Outline) {
          outline.setRoundRect(0, 0, view.width, view.height, dp(8).toFloat())
        }
      }
      clipToOutline = true
    }
    val hipassGuide = naviView.findViewById<View>(NaviResources.id.component_hipass_info)
    laneGuide?.let(::sizeLaneGuide)
    nativeInfoView = naviView.findViewById(NaviResources.id.component_info)
    nativeToastView = naviView.findViewById(NaviResources.id.component_custom_toast)
    bottomOverlays = listOfNotNull(laneGuide, hipassGuide)
    traffic = MotoTrafficRail(screen, trafficProgress, trafficProfiles).also { rail ->
      val drawingWidth = dp(TRAFFIC_RAIL_WIDTH_DP) + 2 * rail.markerOutset
      root.addView(rail, FrameLayout.LayoutParams(drawingWidth, 0, Gravity.BOTTOM or Gravity.END).apply {
        marginEnd = dp(TRAFFIC_RAIL_SIDE_INSET_DP) - rail.markerOutset
        bottomMargin = dp(GUIDE_FOOTER_OCCLUSION_DP + 8)
      })
      root.addOnLayoutChangeListener { _, left, top, right, bottom, oldLeft, oldTop, oldRight, oldBottom ->
        if ((right - left > bottom - top) != (oldRight - oldLeft > oldBottom - oldTop)) {
          ViewCompat.requestApplyInsets(root)
        }
        updateTraffic()
      }
    }
    root.viewTreeObserver.addOnPreDrawListener(keepNativeControlsHidden)
    roadSigns = GuideRoadSigns(naviView)
    infoPopup = naviView.findViewById(NaviResources.id.component_popup_info)
    topRightViews = listOfNotNull(
      naviView.findViewById<View>(NaviResources.id.component_traffic_light),
      naviView.findViewById<View>(NaviResources.id.component_parkinglot_button),
    ).map(::GuideTopRightView)
    nativeControls = listOfNotNull(
      naviView.bottomComponent,
      naviView.bottomMenuComponent,
      naviView.findViewById<View>(NaviResources.id.component_compass),
      naviView.findViewById<View>(NaviResources.id.component_cur_position),
      naviView.findViewById<View>(NaviResources.id.component_around_menu),
      naviView.findViewById<View>(NaviResources.id.component_zoom),
      naviView.findViewById<View>(NaviResources.id.component_mapmode),
      // 고속도로 모드로 바꾸는 버튼. 앱은 이 모드를 쓰지 않는데 하단 바 자리에 나타난다.
      naviView.findViewById<View>(NaviResources.id.component_highway_mode),
      // 도착 뒤 화면을 다시 만들면 SDK가 안전운행 상태로 시작하면서 이 교통정보 버튼을 켠다.
      naviView.findViewById<View>(NaviResources.id.component_traffic),
    )
    ViewCompat.setOnApplyWindowInsetsListener(root) { target, insets ->
      val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
      val statusTop = insets.getInsetsIgnoringVisibility(
        WindowInsetsCompat.Type.statusBars() or WindowInsetsCompat.Type.displayCutout(),
      ).top
      guideStatusTop = statusTop
      // SDK가 기본 상태 표시줄 높이를 이미 확보하므로 컷아웃 등으로 늘어난 차이만 적용한다.
      val extraTop = (statusTop - naviView.statusbarHeight).coerceAtLeast(0) + dp(8)
      target.setPadding(bars.left, extraTop, bars.right, bars.bottom)
      (panel as? MotoGuideRnPanel)?.updateLookupBounds()
      val backgroundHeight = (statusTop - extraTop).coerceAtLeast(0)
      directionStatusInset = backgroundHeight
      if (statusBarBackground.layoutParams.height != backgroundHeight) {
        statusBarBackground.layoutParams = statusBarBackground.layoutParams.apply { height = backgroundHeight }
      }
      updateDirectionBanner()
      insets
    }
    arrivalCardView = GuideArrivalCardView(screen, ::retryGuide, ::dismissArrival).also {
      root.addView(it, FrameLayout.LayoutParams(0, -2, Gravity.TOP or Gravity.START))
    }
    screen.setContentView(root)
    // 주 경로와 회색 대안 경로는 각각 외곽선 두께를 설정한다. 경로선 굵기는 SDK 기본값을 쓴다.
    val trafficDay = KNMapRouteTheme.trafficDay()
    val trafficNight = KNMapRouteTheme.trafficNight()
    val driveDay = KNMapRouteTheme.driveDay().apply { lineColors = trafficDay.lineColors }
    val driveNight = KNMapRouteTheme.driveNight().apply { lineColors = trafficNight.lineColors }
    listOf(driveDay, driveNight, trafficDay, trafficNight).forEach { theme ->
      theme.strokeWidth = 0f
      theme.alterRouteInfo.strokeWidth = 0f
    }
    naviView.mapComponent.setRouteTheme(driveDay, driveNight, trafficDay, trafficNight)
    // 도착 뒤 안전운행 상태에서는 뷰만 다시 연결하고 새 안내를 시작하지 않는다.
    if (arrival == null || engine.guideState == KNGuideState.KNGuideState_OnSafetyGuide)
      naviView.initWithGuidance(engine, trip, activePriority, avoidOptions)
    else naviView.guidance = engine
    // SDK는 연결하는 도중 화면 상태를 먼저 알리고, 그때 앱이 맞춘 회전을 뒤이어 자기 지시로 덮는다. 아래에서 다시 맞춘다.
    currentTurnGuide = null
    maneuverTitle = null
    // SDK는 경로를 비운 뒤 새로 만든 지도에 도착 핀과 점선을 그리지 않는다.
    goalPin = null
    arrivalPin = null
    if (arrival != null) {
      clearPassedRoute()
      if (!arrivalCard.dismissed) showArrivalPin()
      guideTrip?.goal?.pos?.let {
        naviView.mapComponent.mapView.userLocation?.guideLineGoal = FloatPoint(it.x.toFloat(), it.y.toFloat())
      }
    }
    restoreTurnGuide()
    val guideMap = naviView.mapComponent.mapView
    traffic?.followMapTheme(guideMap.getNight())
    guideMap.poiProperties?.eventListener = poiListener
    // SDK는 화면에 붙을 때마다 자기 처리기를 다시 건다. 그 뒤에 감싸야 남는다.
    naviView.addOnAttachStateChangeListener(object : View.OnAttachStateChangeListener {
      override fun onViewAttachedToWindow(v: View) {
        takeViaTaps(naviView)
        ignoreIssueReports(naviView)
      }
      override fun onViewDetachedFromWindow(v: View) = Unit
    })
    if (naviView.isAttachedToWindow) {
      takeViaTaps(naviView)
      ignoreIssueReports(naviView)
    }
    guideMap.setOnTouchListener { _, event ->
      if (event.actionMasked == MotionEvent.ACTION_DOWN) {
        MotoGuideZoom.stopBeforeNewMotion(guideMap)?.let { zoom ->
          // 다음 줌 버튼도 취소된 목표가 아니라 실제 화면 배율에서 시작한다.
          val point = IntPoint(event.x.roundToInt(), event.y.roundToInt())
          naviView.mapComponent.onZoomingEnded(guideMap, point, zoom)
        }
        if (cancelRecenter()) updatePanel()
      }
      if (event.actionMasked != MotionEvent.ACTION_UP || !guideMap.usePanningGesture) {
        return@setOnTouchListener false
      }
      // 드래그는 유지하고 손을 뗄 때 SDK의 관성 이동만 시작하지 않게 한다.
      // 관성 이동 중에는 SDK가 현재 위치로 옮긴 카메라를 계속 덮어쓴다.
      guideMap.usePanningGesture = false
      try {
        guideMap.onTouchEvent(event)
      } finally {
        guideMap.usePanningGesture = true
      }
    }
    viewState = naviView.viewState
    mountPanel(screen, root, BuildConfig.MOTOMAP_GUIDE_RN)
    return true
  }

  private fun mountPanel(screen: KakaoGuideActivity, root: FrameLayout, useReact: Boolean) {
    traffic?.drawNative = !useReact
    if (BuildConfig.MOTOMAP_GUIDE_BENCHMARK) panelStartedAt = android.os.SystemClock.elapsedRealtime()
    try {
      val bottom = if (useReact) {
        MotoGuideRnPanel(screen, root, { request?.emit?.invoke("onAndroidGuidePanel", it) },
          { ready ->
            if (ready) setPanelReady(true)
            else if (guideRoot === root && panel is MotoGuideRnPanel) {
              panel?.destroy()
              panel = null
              mountPanel(screen, root, false)
            }
          }, ::handlePanelAction, ::updateTraffic)
      } else MotoGuidePanel(root, ::setPanelReady, ::handlePanelAction, ::updateTraffic)
      panel = bottom
      updatePanel(bottom)
      bottom.load()
    } catch (_: RuntimeException) {
      panel?.destroy()
      panel = null
      if (useReact) mountPanel(screen, root, false) else setPanelReady(false)
    }
  }

  fun usesReactPanel() = panel is MotoGuideRnPanel

  fun connectReactPanel(token: String) = (panel as? MotoGuideRnPanel)?.connect(token)

  fun reactPanelRendered(token: String) {
    (panel as? MotoGuideRnPanel)?.didRender(token)
  }

  fun reactPanelAction(token: String, action: String, value: Float?) {
    (panel as? MotoGuideRnPanel)?.action(token, action, value)
  }

  private fun dp(value: Int) = (application.resources.displayMetrics.density * value).roundToInt()

  private fun setPanelReady(ready: Boolean) {
    if (BuildConfig.MOTOMAP_GUIDE_BENCHMARK && ready && !panelReady) {
      val renderer = if (usesReactPanel()) "rn" else "web"
      val elapsed = android.os.SystemClock.elapsedRealtime() - panelStartedAt
      val routeMeters = guidance?.routesOnGuide?.firstOrNull()?.totalDist
      android.util.Log.i("MotoGuideBench", "ready renderer=$renderer elapsedMs=$elapsed routeMeters=$routeMeters")
    }
    panelReady = ready
    val root = guideRoot ?: return
    if (ready) {
      fallback?.let(root::removeView)
      fallback = null
    }
    if (!ready && !ended && fallback == null) {
      fallback = android.widget.Button(root.context).apply {
        text = "길안내 종료"
        setOnClickListener { confirmEnd() }
        root.addView(this, FrameLayout.LayoutParams(-2, dp(48), Gravity.BOTTOM or Gravity.CENTER_HORIZONTAL))
      }
    }
    updateTraffic()
  }

  private fun isSafetyScreen() =
    viewState == KNNaviViewState.SafetyNormal || viewState == KNNaviViewState.SafetyTouch

  private fun isBrowsingMap() = viewState == KNNaviViewState.DriveTouch ||
    viewState == KNNaviViewState.DriveFullRoute || viewState == KNNaviViewState.SafetyTouch

  private fun canZoomMap() = started && !ended && !recentering && arrival == null && previewToken == null &&
    !isSafetyScreen() && isBrowsingMap()

  private fun followTrafficVehicle(rail: MotoTrafficRail): Boolean {
    val map = view?.mapComponent
    return rail.followVehicleImage(
      map?.mapView?.userLocation?.icon,
      map?.locationGuide?.gpsMatched?.valid == true,
      returningTraffic,
    )
  }

  fun resumeTraffic() {
    val map = view?.mapComponent?.mapView
    if (map != null) traffic?.followMapTheme(map.getNight())
    updateTraffic()
  }

  private fun publishTraffic(rail: MotoTrafficRail) {
    (panel as? MotoGuideRnPanel)?.updateTraffic(rail.snapshot(
      ((rail.layoutParams.height - 2 * rail.markerOutset) / application.resources.displayMetrics.density).roundToInt()
    ))
  }

  private fun trafficRailSlot(rail: MotoTrafficRail): GuideScreenBounds? {
    val root = guideRoot ?: return null
    val landscape = root.width > root.height
    val bottom = trafficRailBottomInset(rail, landscape)
    val statusTop = guideStatusTop ?: (root.paddingTop + (view?.statusbarHeight ?: 0))
    val top = trafficRailTopInset(root.paddingTop, statusTop, landscape, application.resources.displayMetrics.density)
    root.getLocationOnScreen(pictureLocation)
    val screenRight = (pictureLocation[0] + root.width - root.paddingRight - dp(TRAFFIC_RAIL_SIDE_INSET_DP)).toFloat()
    val screenTop = pictureLocation[1] + top
    val screenBottom = pictureLocation[1] + root.height - root.paddingBottom - bottom
    return GuideScreenBounds(screenRight - dp(TRAFFIC_RAIL_WIDTH_DP), screenTop.toFloat(), screenRight, screenBottom.toFloat())
  }

  private fun trafficRailBottomInset(rail: MotoTrafficRail, landscape: Boolean): Int {
    val footer = if (landscape && !rail.drawNative) {
      (panel as? MotoGuideRnPanel)?.landscapeFooterOcclusion ?: GUIDE_LANDSCAPE_FOOTER_OCCLUSION_DP
    } else GUIDE_FOOTER_OCCLUSION_DP
    return dp(footer + 8)
  }

  private fun layoutTrafficRail(
    rail: MotoTrafficRail,
    slot: GuideScreenBounds,
    controls: List<GuideScreenBounds>,
    picture: GuideScreenBounds?,
  ): Boolean {
    val root = guideRoot ?: return false
    trafficLayoutSlot = slot
    val bottom = trafficRailBottomInset(rail, root.width > root.height) - rail.markerOutset
    val height = trafficRailHeight(slot, controls, picture, application.resources.displayMetrics.density)
    val drawingHeight = if (height > 0) height + 2 * rail.markerOutset else 0
    val layout = rail.layoutParams as FrameLayout.LayoutParams
    if (layout.height == drawingHeight && layout.bottomMargin == bottom) return false
    layout.height = drawingHeight
    layout.bottomMargin = bottom
    rail.layoutParams = layout
    updateTrafficVisibility(rail, guidance?.guideState == KNGuideState.KNGuideState_OnRouteGuide)
    return true
  }

  private fun updateTrafficVisibility(rail: MotoTrafficRail, onRoute: Boolean) {
    rail.show(!ended && arrival == null && (started || onRoute) && (!isBrowsingMap() || recentering) && rail.layoutParams.height > 0)
  }

  private fun resetTrafficRoute() {
    lastMatched = null
    trafficStartRoute = null
    trafficStart = null
    awaitingUnchangedTrafficRoute = false
    trafficRestartRoute = null
    trafficProgress.clear()
    trafficProfiles.clear()
    traffic?.reset()
  }

  private fun replaceTrafficRoute(previous: KNRoute, next: KNRoute) {
    if (previous === next) return
    // 같은 경로의 객체만 바뀌었으면 새 지시가 올 때까지 이전 회전과 차로를 이어서 쓴다.
    if (!holdsTurn(previous, next)) currentTurnGuide = null
    if (currentTurnGuide == null) farLane.clear()
    // 교체 콜백 직후에도 SDK 조회에서 직전 경로가 반환될 수 있다.
    trafficReplacedRoute = WeakReference(previous)
    trafficReplacement = WeakReference(next)
    if (trafficStartRoute !== next) {
      lastMatched = null
      trafficStartRoute = null
      trafficStart = null
    }
  }

  private fun cacheTrafficStart(route: KNRoute) {
    trafficStartRoute = route
    val first = route.mainRoadList().orEmpty().firstOrNull()?.fromLocation
    val departure = route.mainDirectionList().orEmpty().firstOrNull()?.location
    val poi = guideTrip?.start?.let { route.locationOfPoi(it) }
    trafficStart = listOfNotNull(first, departure, poi).firstOrNull {
      it.route === route && abs(route.totalDist - route.remainDistFromLocation(it)) <= 3
    }
  }

  private fun retainTrafficRoute(next: KNRoute) {
    val previous = trafficStartRoute ?: return
    if (previous === next || next === trafficReplacedRoute?.get()) return
    trafficProfiles.rebind(previous, next)
    awaitingUnchangedTrafficRoute = false
    trafficReplacedRoute = WeakReference(previous)
    trafficReplacement = WeakReference(next)
    cacheTrafficStart(next)
  }

  private fun updateTraffic() {
    if (ended) {
      resetTrafficRoute()
      trafficReplacedRoute = null
      trafficReplacement = null
      traffic?.let(::publishTraffic)
      return
    }
    val rail = traffic ?: return
    try {
      followTrafficVehicle(rail)
      val onRoute = guidance?.guideState == KNGuideState.KNGuideState_OnRouteGuide
      updateTrafficVisibility(rail, onRoute)
      val route = guidance?.routesOnGuide?.firstOrNull()
      if (!onRoute || refreshing || arrival != null || route == null || route === trafficReplacedRoute?.get()) {
        lastMatched = null
        rail.awaitPosition()
        return
      }
      val matched = lastMatched?.takeIf {
        lastGps?.let { gps -> gps.isFresh() && gps.posTrust } == true && it.route === route
      }
      if (trafficStartRoute !== route) {
        if (awaitingUnchangedTrafficRoute && trafficStartRoute != null) retainTrafficRoute(route)
        else cacheTrafficStart(route)
      }
      val restart = route === trafficRestartRoute
      if (matched != null && rail.sample(route, matched, lastGps?.timestamp?.timeInMillis, restart)) {
        if (restart) trafficRestartRoute = null
      } else {
        lastMatched = null
        rail.awaitPosition()
        if (!rail.hasVerifiedPosition) trafficStart?.let { rail.sample(route, it) }
      }
    } finally {
      publishTraffic(rail)
    }
  }

  private fun handlePanelAction(action: String, value: Float?) {
    if (ended || !started) return
    when (action) {
      "end" -> finishGuide()
      "volume" -> if (value != null) {
        volume = value
        view?.sndVolume = value
        updatePanel()
      }
      "recenter" -> recenterGuide()
      "zoomIn" -> if (canZoomMap()) view?.mapComponent?.zoomIn()
      "zoomOut" -> if (canZoomMap()) view?.mapComponent?.zoomOut()
      "routeEdit", "fuel", "search", "voice" -> if (previewToken == null && remainingVias().size <= 3) {
        val id = when (action) {
          "fuel" -> 112
          "search" -> 113
          "voice" -> 114
          else -> 107
        }
        request?.emit?.invoke("onGuideMenu", Bundle().apply { putInt("id", id) })
      }
      "refresh" -> if (arrival != null) retryGuide()
      else if (!refreshing) {
        (guidance as? KNDriveGuidance)?.reRouteWithPriority(activePriority, avoidOptions)
      }
    }
  }

  private fun recenterGuide() {
    if (recentering) return
    val naviView = view ?: return
    val delegate = naviView.findViewById<KNComponentCurPositionView>(NaviResources.id.component_cur_position)?.delegate ?: return
    val map = naviView.mapComponent.mapView
    MotoGuideZoom.stopBeforeNewMotion(map)
    recentering = true
    val animate = ValueAnimator.areAnimatorsEnabled()
    // 복귀 중 SDK가 자차 이미지를 잠깐 비우면 막대가 나타나는 동안 확인된 색을 유지한다.
    handler.removeCallbacks(finishTrafficReturn)
    returningTraffic = animate
    if (animate) handler.postDelayed(finishTrafficReturn, TRAFFIC_RAIL_VISIBILITY_MS)
    updatePanel()
    handler.postDelayed(recenterTrackingTimeout, 500L)
    try {
      if (animate) {
        MotoGuideRecenter.animate(map, delegate::curPositionViewToCurLocation)
      } else {
        delegate.curPositionViewToCurLocation()
      }
    } catch (_: RuntimeException) {
      recenterTrackingTimeout.run()
    }
  }

  private fun cancelRecenter(): Boolean {
    if (!recentering) return false
    recentering = false
    handler.removeCallbacks(recenterTrackingTimeout)
    return true
  }

  private fun applyLaneVisibility() {
    laneGuide?.apply {
      alpha = if (laneVisible) 1f else 0f
      importantForAccessibility = if (laneVisible) View.IMPORTANT_FOR_ACCESSIBILITY_AUTO
        else View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS
    }
  }

  private fun canShowLane(): Boolean {
    // 회전 카드와 같은 지시를 쓰므로 회전을 내리면 차로도 함께 내린다.
    val guide = verifiedTurnGuide() ?: return false
    val route = turnRoute(guide) ?: return false
    // 다른 경로로 바뀌는 순간 회전은 잠깐 남겨도 차로는 바로 내린다.
    val active = guidance?.let(::activeRoute) ?: return false
    if (route !== active && !holdsTurn(route, active)) return false
    val lane = guide.lane ?: return false
    val lanes = lane.laneInfos ?: return false
    val turn = guide.curDirection ?: return false
    if (ended || !started || previewToken != null || isSafetyScreen() || isBrowsingMap() ||
      guide.hipassInfo != null || lane.location.route !== route || lanes.size !in 1..10) return false

    val laneEnd = route.remainDistFromLocation(lane.location)
    val turnEnd = route.remainDistFromLocation(turn.location)
    if (!turnState.showsLane(route, laneEnd, turnEnd, android.os.SystemClock.elapsedRealtime())) return false

    // 앞 교차로의 차로는 이번 회전과 방향이 다른 것이 정상이라 SDK 추천을 그대로 쓴다.
    val atTurn = laneEnd == turnEnd && lane.location.isSameToLocation(turn.location)
    val expectedHighlight = if (atTurn) laneHighlight(turn.rgCode.value) else 0
    // 복합 차로에서는 SDK가 진행 화살표와 추천 차로를 따로 알려 준다.
    val hasSuggestion = lane !in paintedLanes && lanes.any { it.suggest > 0 }
    if (!lanes.all { info ->
        laneRecommendationMatches(expectedHighlight, info.turnType.toInt(), info.highlightType.toInt(),
          info.suggest.toInt(), info.busType.toInt(), hasSuggestion)
      }) return false
    val meters = turnState.distance(route, laneEnd, android.os.SystemClock.elapsedRealtime()) ?: return false
    if (!farLane.shows(laneKey(lane), meters)) return false
    laneAhead = !atTurn
    paintLane(lane)
    return true
  }

  /** 추천이 없는 차로도 갈 칸을 추천색으로 그린다. 노면 유도선 색이 있는 칸은 SDK가 그 색을 먼저 쓴다. */
  private fun paintLane(lane: KNLane) {
    val lanes = lane.laneInfos ?: return
    val painted = recommendedLanes(lanes.map { it.highlightType.toInt() }, lanes.map { it.suggest.toInt() },
      lanes.map { it.busType.toInt() })
    if (painted.isEmpty()) return
    painted.forEach { lanes[it].suggest = 1 }
    paintedLanes += lane
    laneCode?.invalidate()
  }

  private fun updatePanel(target: MotoGuideControls? = panel) {
    val trip = guidance?.trip ?: guideTrip
    updateTraffic()
    restoreTurnGuide()
    laneVisible = canShowLane()
    applyLaneVisibility()
    writeLaneLabel()
    updateArrivalCard()
    updateArrivalGuideLine()
    if (arrival == null && trip != null) {
      val time = trip.remainTime()
      val distance = trip.remainDist()
      if (time >= 0 && distance >= 0) lastRouteSummary = time to distance
    }
    target?.update(mapOf(
      "goalName" to guideTrip?.goal?.name,
      "goalAddress" to goalAddress,
      "currentLocationName" to currentPlaceName(),
      "arrived" to (arrival != null),
      "remainingTime" to lastRouteSummary?.first?.takeIf { arrival == null },
      "remainingDistance" to lastRouteSummary?.second?.takeIf { arrival == null },
      "status" to when {
        arrival != null -> if (refreshing) "경로를 찾고 있어요" else ""
        // 새로고침 중에는 시간과 거리를 그대로 두고 아이콘만 돌린다.
        refreshing && turnState.searching -> "경로를 다시 찾고 있어요"
        else -> null
      },
      "showRecenter" to isBrowsingMap(),
      "showZoom" to canZoomMap(),
      "nextTurnNight" to (view?.useDarkMode == true),
      "canRouteEdit" to (started && previewToken == null && remainingVias().size <= 3),
      "busy" to refreshing,
      "volume" to volume,
      "shortcutsHidden" to (arrivalCardView?.visibility == View.VISIBLE),
    ))
  }

  /** 도로명이 없으면 지역명을 쓴다. 도착한 도로명은 위치가 끊겨도 남긴다. */
  private fun currentPlaceName(): String? {
    val gps = lastGps?.takeIf { it.isFresh() }
    return roadName.name?.takeIf { arrival != null || gps != null }
      ?: gps?.let { regionName.current(it.pos.x, it.pos.y, android.os.SystemClock.elapsedRealtime()) }
  }

  /** 화면이 보이는 동안 도로명이 없을 때만 KNSDK에 지역명을 묻는다. 위치 이용을 거두면 안내가 끝나므로 따로 보지 않는다. */
  private fun requestRegionName(gps: KNGPSData) {
    val resumed = host?.lifecycle?.currentState?.isAtLeast(androidx.lifecycle.Lifecycle.State.RESUMED) == true
    if (!resumed || previewToken != null || roadName.name != null || !gps.isFresh()) return
    val id = regionName.begin(gps.pos.x, gps.pos.y, android.os.SystemClock.elapsedRealtime()) ?: return
    // 받아 둔 구역이면 바로 응답한다. 그때 빈 이름이 한 번 보이지 않게 메인 스레드로 미루지 않는다.
    KNSDK.reverseGeocodeWithPos(gps.pos, false) { error, _, _, city, dong ->
      onMain {
        val now = lastGps?.takeIf { !ended && it.isFresh() } ?: return@onMain
        regionName.finish(id, city.takeIf { error == null }, dong.takeIf { error == null },
          now.pos.x, now.pos.y, android.os.SystemClock.elapsedRealtime())
        updatePanel()
      }
    }
  }

  private fun KNGPSData.isFresh() =
    valid && pos.x.isFinite() && pos.y.isFinite() &&
      abs(System.currentTimeMillis() - timestamp.timeInMillis) <= 10_000

  private fun distanceToGoal(gps: KNGPSData): Double {
    val goal = guideTrip?.goal?.pos ?: return Double.POSITIVE_INFINITY
    return hypot(gps.pos.x - goal.x, gps.pos.y - goal.y)
  }

  private fun handleArrivalLocation(gps: KNGPSData) {
    val recovery = arrival ?: return
    if (ended || !gps.isFresh() || !gps.posTrust) return
    lastGps = gps
    val distance = distanceToGoal(gps)
    if (distance <= 300) {
      if (!arrivalRecorded) {
        arrivalRecorded = true
        guideTrip?.goal?.let { goal ->
          val point = KNSDK.convertKATECToWGS84(goal.pos.x, goal.pos.y)
          request?.emit?.invoke("onGuideArrival", Bundle().apply {
            putDouble("latitude", point.y)
            putDouble("longitude", point.x)
            putString("name", goal.name)
            putDouble("distance", distance)
          })
        }
      }
    }
    if (!arrivalCard.dismissed && previewToken == null && hasWindowFocus() && recovery.shouldRecover(distance, android.os.SystemClock.elapsedRealtime())) {
      if (!refreshing) {
        recovery.begin(android.os.SystemClock.elapsedRealtime())
        recoverRoute(gps)
      }
    }
  }

  /** 카드와 도착 핀, 목적지까지의 점선을 치우고 지도만 남긴다. 아직 경로를 찾는 중이면 그 요청도 거둔다. */
  private fun dismissArrival() {
    arrivalCard.dismiss()
    if (recoveryRequest != null) {
      cancelRecovery()
      refreshing = false
    }
    hideArrivalPin()
    updatePanel()
  }

  private fun showArrivalPin() {
    val map = view?.mapComponent?.mapView ?: return
    val goal = guideTrip?.goal?.pos ?: return
    arrivalPin = KNMapMarker(FloatPoint(goal.x.toFloat(), goal.y.toFloat())).apply {
      icon = BitmapFactory.decodeResource(application.resources, NaviResources.drawable.map_pin_end)
      map.addMarker(this)
    }
  }

  private fun hideArrivalPin() {
    arrivalPin?.let { view?.mapComponent?.mapView?.removeMarker(it) }
    arrivalPin = null
  }

  /** 도착한 동안 현재 위치와 목적지를 잇는 점선은 카드와 함께 보이고 X를 누르면 숨긴다. SDK가 지도 상태마다 바꾸므로 갱신마다 맞춘다. */
  private fun updateArrivalGuideLine() {
    if (arrival == null) return
    view?.mapComponent?.mapView?.userLocation?.let {
      if (it.isVisibleGuideLine == arrivalCard.dismissed) it.isVisibleGuideLine = !arrivalCard.dismissed
    }
  }

  /** SDK는 안전운행과 전체 경로 화면에서만 점선을 끈다. 그 화면에서 나올 때는 SDK가 직접 켠다. */
  private fun restoreGuideLine() {
    if (viewState == KNNaviViewState.DriveNormal || viewState == KNNaviViewState.DriveTouch) {
      view?.mapComponent?.mapView?.userLocation?.isVisibleGuideLine = true
    }
  }

  /** SDK는 안내가 끝나도 지난 경로선과 주의 표지를 지우지 않는다. 다음 안내가 시작되면 SDK가 새 경로로 다시 그린다. */
  private fun clearPassedRoute() {
    val naviView = view ?: return
    val map = naviView.mapComponent
    map.mapView.removeRoutesAll()
    // SDK가 그린 도착 핀도 함께 지워지므로 우리 핀을 따로 놓는다.
    map.removeRouteCustomObjects()
    // 어린이 보호구역과 버스전용차로 표지는 단속 안내가 아니라 경로 안내로 들어와 아래 빈 안내로는 지워지지 않는다.
    // 도착한 동안에는 경로 안내를 넘기지 않으므로 다시 채워지지 않고, 새 안내가 시작되면 SDK가 다시 넣는다.
    speedSigns.filterIsInstance<KNComponentSignView>().forEach {
      it.busLane = null
      it.safetyZone = null
    }
    guidance?.let { naviView.guidanceDidUpdateSafetyGuide(it, MotoGuideArrivalSigns.safetyGuide(null)) }
    clearMapSigns.run()
    handler.removeCallbacks(clearMapSigns)
    handler.postDelayed(clearMapSigns, 500)
  }

  /**
   * SDK는 지도 표지를 백그라운드에서 순서 보장 없이 그린다. 지우기 직전에 넘어간 목록이 나중에 그려지면
   * 서 있는 동안에는 새 목록이 오지 않아 계속 남으므로, 그려질 시간을 두고 한 번 더 지운다.
   */
  private val clearMapSigns = Runnable {
    val naviView = view ?: return@Runnable
    val engine = guidance ?: return@Runnable
    if (arrival == null) return@Runnable
    naviView.mapComponent.setAroundSafeties(MotoGuideArrivalSigns.speedLimits(engine.aroundSafeties))
    naviView.didUpdateCitsGuide(engine, MotoGuideArrivalSigns.noSignals())
  }

  /** 사용자가 직접 누른 재안내. 자동 복귀와 달리 위치 신뢰 표시는 보지 않는다. */
  private fun retryGuide() {
    if (ended || arrival == null || refreshing || previewToken != null || pendingEdit != null) return
    val gps = latestManualGps()
    if (gps != null) recoverRoute(gps)
    else {
      arrivalCard.locationMissing()
      updatePanel()
      if (arrivalCardView?.isShown != true) showPanelToast("현재 위치를 확인하지 못했어요.")
    }
  }

  private fun recoverRoute(gps: KNGPSData) {
    val trip = guideTrip ?: return
    val engine = guidance ?: return
    val request = Any()
    recoveryRequest = request
    handler.postDelayed(recoveryTimeout, 25_000)
    refreshing = true
    arrivalCard.searching()
    updatePanel()
    val origin = KNPOI("현재 위치", gps.pos.x.roundToInt(), gps.pos.y.roundToInt())
    val passed = passedVias()
    val vias = remainingVias().toMutableList()
    KNSDK.makeTripWithStart(origin, trip.goal, vias.ifEmpty { null }) { error, next ->
      onMain {
        if (ended || recoveryRequest !== request) return@onMain
        if (error != null || next == null) {
          recoveryFailed()
          return@onMain
        }
        next.setRouteConfig(KNRouteConfiguration(KNCarType.KNCarType_Bike))
        next.routeWithPriority(activePriority, avoidOptions) { routeError, routes ->
          onMain {
            if (ended || recoveryRequest !== request) return@onMain
            if (routeError != null || routes.isNullOrEmpty()) recoveryFailed()
            else {
              recoveryRequest = null
              handler.removeCallbacks(recoveryTimeout)
              recoveryPassed = passed
              recoveryTrip = next
              startTrip(engine, next, activePriority)
            }
          }
        }
      }
    }
  }

  /** 경로가 정해졌으니 다음 교통 확인을 지켜본다. 막아 둔 채였거나 안내를 새로 시작하면([restart]) SDK의 확인을 켠다. */
  private fun settleTrafficCheck(engine: KNGuidance, restart: Boolean = false) {
    val now = android.os.SystemClock.elapsedRealtime()
    if (trafficGate.settled(now) || restart) (engine as? KNDriveGuidance)?.useAutoReroute = true
    scheduleTrafficWatch(now)
  }

  /** 위치가 끊겨 콜백이 없어도 확인할 때가 되면 거리를 본다. */
  private fun scheduleTrafficWatch(now: Long) {
    handler.removeCallbacks(watchTraffic)
    trafficGate.watchIn(now)?.let { handler.postDelayed(watchTraffic, it) }
  }

  /** 교통을 확인할 때가 됐는데 회전이 가까우면 지나갈 때까지 막는다. 이탈 재탐색과 새로고침은 이 설정을 따르지 않는다. */
  private fun watchTrafficCheck() {
    if (ended || !started || arrival != null) return
    val engine = guidance as? KNDriveGuidance ?: return
    val gps = lastGps?.takeIf { it.isFresh() }
    val now = android.os.SystemClock.elapsedRealtime()
    val resumed = trafficGate.update(now, gps?.let { verifiedTurnGuide()?.let(::turnDistance) }, gps?.speed ?: 0) ?: return
    engine.useAutoReroute = resumed
    // 다시 켜면 SDK가 5분을 새로 세므로 그때도 위치 없이 볼 수 있게 한다.
    if (resumed) scheduleTrafficWatch(now)
  }

  private fun startTrip(engine: KNGuidance, trip: KNTrip, priority: KNRoutePriority) {
    endGate.tripStarting()
    engine.startWithTrip(trip, priority, avoidOptions)
  }

  fun showNotice(message: String) {
    if (panelReady) showPanelToast(message)
    else android.widget.Toast.makeText(application, message, android.widget.Toast.LENGTH_SHORT).show()
  }

  private fun guideVias(): GuideVias<KNPOI> = guideVias(previousPassed, guideTrip?.vias, guideTrip?.passedVias())

  private fun remainingVias(): List<KNPOI> = guideVias().remaining

  private fun passedVias(): List<KNPOI> = guideVias().passed

  private fun point(poi: KNPOI): Map<String, Any> {
    val wgs = KNSDK.convertKATECToWGS84(poi.pos.x, poi.pos.y)
    return mapOf("name" to poi.name, "longitude" to wgs.x, "latitude" to wgs.y)
  }

  fun guideLookupContext(includeRoute: Boolean): Map<String, Any?>? {
    if (ended || !started || parked || previewToken != null || pendingEdit != null || host == null) return null
    val position = latestManualGps()?.let {
      val wgs = KNSDK.convertKATECToWGS84(it.pos.x.roundToInt(), it.pos.y.roundToInt())
      mapOf("longitude" to wgs.x, "latitude" to wgs.y)
    }
    val result = mutableMapOf<String, Any?>("location" to position, "viaCount" to remainingVias().size)
    val engine = guidance
    val route = engine?.routesOnGuide?.firstOrNull()
    if (includeRoute && position != null && route != null &&
      engine.guideState == KNGuideState.KNGuideState_OnRouteGuide && route !== trafficReplacedRoute?.get()
    ) {
      val points = route.routePolylineWGS84().orEmpty().flatMap { point ->
        val longitude = point["x"] ?: point["lng"] ?: point["longitude"]
        val latitude = point["y"] ?: point["lat"] ?: point["latitude"]
        if (longitude == null || latitude == null) emptyList() else listOf(longitude.toDouble(), latitude.toDouble())
      }
      if (points.size >= 4) {
        result["polyline"] = points
        result["remaining"] = engine.trip?.remainDist()
      }
    }
    return result
  }

  /** 시트를 새로 띄울 수 있는 상태. 편집 중이거나 다른 창, 메뉴, 검색 시트가 떠 있으면 무시한다. */
  private fun canChoosePoi() = started && !ended && !parked && previewToken == null && pendingEdit == null &&
    poiSheet == null && hasWindowFocus() && panel?.expanded != true && (panel as? MotoGuideRnPanel)?.lookupOpen != true

  private fun emitPoiTap(tap: GuidePoiTap) = emitTap("onGuidePoiTap", tap.name, tap.x, tap.y)

  /** 경유지 핀만 앱 시트로 받는다. SDK의 이 처리는 자기 창을 여는 일뿐이라 넘기지 않고, 나머지는 모두 원래 처리기가 받는다. */
  private fun takeViaTaps(naviView: KNNaviView) {
    val map = naviView.mapComponent
    val original = map.delegate?.takeIf { it !is ViaTapDelegate } ?: return
    map.delegate = ViaTapDelegate(original) { via -> onMain { emitViaTap(via) } }
  }

  /**
   * SDK는 차로 그림이나 단속 표지를 한 번 누르면 묻지 않고 좌표가 든 오류제보를 카카오로 보낸다. 이 두 처리기는 제보만 하므로
   * 비운다. 누르는 영역은 그대로라 지도 조작은 달라지지 않는다.
   */
  private fun ignoreIssueReports(naviView: KNNaviView) {
    naviView.findViewById<KNDriveLaneView>(NaviResources.id.component_lane)?.delegate = null
    for (id in listOf(NaviResources.id.component_sign_first, NaviResources.id.component_sign_second)) {
      naviView.findViewById<KNComponentSignView>(id)?.delegate = null
    }
  }

  private class ViaTapDelegate(
    original: KNComponentMapViewDelegate, private val onTap: (KNPOI) -> Unit,
  ) : KNComponentMapViewDelegate by original {
    override fun mapViewViaPointTouched(aPoi: KNPOI) = onTap(aPoi)
  }

  private fun emitViaTap(via: KNPOI) {
    val remaining = remainingVias()
    val index = guideViaIndex(via.pos.x, via.pos.y, remaining.map { it.pos })
    // 미리보기가 받는 경유지와 같은 좌표를 보낸다. 이미 지난 경유지는 무시한다.
    val target = remaining.getOrNull(index) ?: return
    emitTap("onGuideViaTap", guideViaName(target.name, index), target.pos.x, target.pos.y)
  }

  private fun emitTap(event: String, name: String, x: Int, y: Int) {
    if (!canChoosePoi()) return
    val wgs = KNSDK.convertKATECToWGS84(x, y)
    if (!wgs.x.isFinite() || !wgs.y.isFinite() || abs(wgs.x) > 180 || abs(wgs.y) > 90) return
    request?.emit?.invoke(event, Bundle().apply {
      putString("name", name)
      putDouble("longitude", wgs.x)
      putDouble("latitude", wgs.y)
    })
  }

  fun showPoiOptions(title: String, canAddVia: Boolean, onChoice: (Int) -> Unit) =
    showOptions(guidePoiText(title) ?: "선택한 장소", guidePoiOptions(canAddVia, remainingVias().size), onChoice)

  fun showViaOptions(title: String, onChoice: (Int) -> Unit) =
    showOptions(guidePoiText(title) ?: "경유지", listOf(GuidePoiOption.REMOVE_VIA), onChoice)

  private fun showOptions(title: String, options: List<GuidePoiOption>, onChoice: (Int) -> Unit) {
    val screen = host
    val root = guideRoot
    if (screen == null || root == null || !canChoosePoi()) {
      onChoice(GUIDE_POI_CANCELLED)
      return
    }
    // 상태 표시줄까지 덮도록 안쪽 여백이 있는 안내 화면 대신 창의 내용 영역에 올린다.
    val window = screen.findViewById<ViewGroup>(android.R.id.content)
    root.importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS
    val sheet = GuidePoiSheet(screen, title, options,
      night = view?.useDarkMode == true, onClosed = {
        poiSheet = null
        root.importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_AUTO
      }, onChoice = onChoice)
    poiSheet = sheet
    window.addView(sheet, ViewGroup.LayoutParams(-1, -1))
  }

  fun updatePoiOptions(title: String?, detail: String?) {
    poiSheet?.update(guidePoiText(title), guidePoiText(detail))
  }

  fun openPreviewWhenFocused(token: Int, awaitPresentation: Boolean, completion: Promise) {
    val screen = host
    val deadline = android.os.SystemClock.uptimeMillis() + 750L
    fun openWhenFocused() {
      // 검색 창의 종료 애니메이션이 끝나도 창 포커스가 돌아오는 데 한 프레임 이상 걸릴 수 있다.
      if (screen != null && host === screen && started && !ended && !parked && previewToken == null &&
        screen.lifecycle.currentState.isAtLeast(androidx.lifecycle.Lifecycle.State.RESUMED) &&
        !screen.hasWindowFocus() && android.os.SystemClock.uptimeMillis() < deadline
      ) {
        handler.postDelayed(::openWhenFocused, 16L)
        return
      }
      try {
        completion.resolve(openPreview(token, awaitPresentation))
      } catch (error: CodedException) {
        completion.reject(error)
      } catch (error: RuntimeException) {
        completion.reject("E_KNSDK_RESUME_STATE", "경로 미리보기를 열 수 없습니다.", error)
      }
    }
    openWhenFocused()
  }

  private fun openPreview(token: Int, awaitPresentation: Boolean): Map<String, Any?> {
    val trip = guideTrip
    val screen = host
    val activity = request?.appActivity?.get()
    val vias = remainingVias()
    if (ended || !started || !hasWindowFocus() || previewToken != null || trip == null ||
      screen == null || activity == null || activity.isFinishing || vias.size > 3
    ) throw CodedException("E_KNSDK_RESUME_STATE", "경로 미리보기를 열 수 없습니다.", null)
    val gps = latestManualGps()
    val start = gps?.let {
      val wgs = KNSDK.convertKATECToWGS84(it.pos.x.roundToInt(), it.pos.y.roundToInt())
      mapOf("longitude" to wgs.x, "latitude" to wgs.y)
    }
    previewPassed = passedVias()
    previewRemaining = vias
    previewToken = token
    updatePanel()
    if (!awaitPresentation) {
      parked = true
      screen.finish()
    }
    return mapOf(
      "token" to token, "start" to start, "goal" to point(trip.goal),
      "vias" to vias.map(::point), "passedVias" to previewPassed.map(::point), "priority" to activePriority.value,
      "awaitingPresentation" to awaitPresentation,
    )
  }

  @Suppress("DEPRECATION")
  fun presentPreview(token: Int): Boolean {
    val screen = host ?: return false
    if (ended || parked || previewToken != token || screen.isFinishing || !hasWindowFocus()) return false
    parked = true
    screen.finish()
    screen.overridePendingTransition(0, 0)
    return true
  }

  fun restoreFromLauncher() {
    if (!started || ended || parked || restoring || host?.isFinishing == false) return
    val current = request ?: return
    val main = current.appActivity.get()?.takeIf { !it.isFinishing && it.hasWindowFocus() } ?: return
    restoring = true
    try {
      main.startActivity(current.guideIntent(main))
    } catch (_: RuntimeException) {
      restoring = false
    }
  }

  fun returnToGuide(token: Int): Boolean {
    val current = request ?: return false
    val main = current.appActivity.get() ?: return false
    if (ended || previewToken != token || pendingEdit != null || main.isFinishing) return false
    if (parked || host?.isFinishing != false) main.startActivity(current.guideIntent(main))
    previewToken = null
    previewPassed = emptyList()
    previewRemaining = emptyList()
    updatePanel()
    return true
  }

  fun resumeGuide(
    token: Int, lng: Double, lat: Double, name: String, address: String?, vias: List<Double>,
    priority: KNRoutePriority, completion: Promise,
  ) {
    val engine = guidance
    if (ended || !parked || previewToken != token || pendingEdit != null || engine == null) {
      throw CodedException("E_KNSDK_RESUME_STATE", "안내 상태가 변경됐어요.", null)
    }
    val chosenPairs = vias.chunked(2)
    val chosenPoints = chosenPairs.map { pair -> poi("", pair[0], pair[1]).pos }
    val originalRemaining = previewRemaining.map { it.pos }
    val originalPassed = previewPassed.map { it.pos }
    fun remainingIndices(passed: List<KNPOI>) =
      guideEditViaIndices(chosenPoints, originalRemaining, originalPassed, passed.map { it.pos })

    val edit = GuideEdit(address, priority, completion)
    cancelRecovery()
    pendingEdit = edit
    refreshing = true
    updatePanel()

    handler.postDelayed(editRouteTimeout, 25_000)
    val destination = poi(name, lng, lat)
    fun prepare(origin: KNPOI) {
      val selected = remainingIndices(passedVias())
      val nativeVias = selected.mapIndexed { index, chosen ->
        val pos = chosenPoints[chosen]
        KNPOI("경유지 ${index + 1}", pos.x, pos.y)
      }.toMutableList()
      KNSDK.makeTripWithStart(origin, destination, nativeVias.ifEmpty { null }) { error, next ->
        onMain {
          if (ended || pendingEdit !== edit) return@onMain
          if (error != null || next == null) {
            rejectEdit("E_KNSDK_RESUME_TRIP_${error?.code ?: "UNKNOWN"}")
            return@onMain
          }
          next.setRouteConfig(KNRouteConfiguration(KNCarType.KNCarType_Bike))
          next.routeWithPriority(priority, avoidOptions) { routeError, routes ->
            onMain {
              if (ended || pendingEdit !== edit) return@onMain
              val passed = passedVias()
              if (remainingIndices(passed) != selected) {
                // 경로를 계산하는 동안 기존 안내에서 통과한 경유지는 최신 출발점에서 다시 계산한다.
                requestEditOrigin(edit, ::prepare)
              } else if (routeError != null || routes.isNullOrEmpty()) {
                rejectEdit("E_KNSDK_RESUME_TRIP_${routeError?.code ?: "UNKNOWN"}")
              } else {
                handler.removeCallbacks(editRouteTimeout)
                edit.vias = selected.flatMap(chosenPairs::get)
                edit.passed = passed
                edit.trip = next
                // 활성 엔진에서 initWithGuidance는 뷰만 연결하고 새 Trip을 시작하지 않는다.
                startTrip(engine, next, priority)
              }
            }
          }
        }
      }
    }
    requestEditOrigin(edit, ::prepare)
  }

  private fun latestManualGps(): KNGPSData? {
    val manager = KNSDK.sharedGpsManager()
    return listOfNotNull(lastGps, guidance?.locationGuide?.gpsOrigin, manager?.recentGpsData, manager?.lastValidGpsData)
      .filter { it.isFresh() }
      .maxByOrNull { it.timestamp.timeInMillis }
  }

  @android.annotation.SuppressLint("MissingPermission")
  private fun requestEditOrigin(edit: GuideEdit, ready: (KNPOI) -> Unit) {
    val gps = latestManualGps()
    if (gps != null) {
      ready(KNPOI("현재 위치", gps.pos.x.roundToInt(), gps.pos.y.roundToInt()))
      return
    }
    // 편집 동안 안내 SDK가 위치 콜백을 받지 못할 수 있다. 위치 이용 확인을 끝낸
    // 재안내 요청에 한해 새 위치를 한 번 받고, 취소·철회 시 같이 취소한다.
    val token = CancellationTokenSource()
    edit.gpsCancellation = token
    val locationRequest = CurrentLocationRequest.Builder()
      .setPriority(Priority.PRIORITY_HIGH_ACCURACY)
      .setMaxUpdateAgeMillis(8_000)
      .setDurationMillis(8_000)
      .build()
    try {
      LocationServices.getFusedLocationProviderClient(application)
        .getCurrentLocation(locationRequest, token.token)
        .addOnCompleteListener { task ->
          if (ended || pendingEdit !== edit) return@addOnCompleteListener
          edit.gpsCancellation = null
          val location = if (task.isSuccessful) task.result else null
          if (location == null || !location.hasAccuracy() || location.accuracy > 100f) {
            rejectEdit("E_KNSDK_RESUME_GPS")
          } else {
            ready(poi("현재 위치", location.longitude, location.latitude))
          }
        }
    } catch (_: SecurityException) {
      rejectEdit("E_KNSDK_RESUME_GPS")
    }
  }

  private fun confirmEdit(engine: KNGuidance) {
    val edit = pendingEdit ?: return
    val trip = edit.trip ?: return
    if (engine.trip !== trip || engine.guideState != KNGuideState.KNGuideState_OnRouteGuide ||
      engine.routesOnGuide.isNullOrEmpty()
    ) return
    if (guideTrip?.goal?.pos != trip.goal.pos) arrivalRecorded = false
    // 도착한 Trip은 도착할 때 이미 더했다.
    if (arrival == null) recordDrive()
    guideTrip = trip
    goalAddress = edit.address
    previousPassed = edit.passed
    activePriority = edit.priority
    currentTurnGuide = null
    maneuverTitle = null
    refreshing = false
    pendingEdit = null
    view?.initWithGuidance(engine, trip, activePriority, avoidOptions)
    edit.completion.resolve(mapOf("vias" to edit.vias, "passedVias" to edit.passed.map(::point)))
  }

  private fun recordDrive() {
    guideTrip?.let { driveRecord.add(it.elapsedDist(), it.elapsedTime()) }
  }

  private fun rejectEdit(code: String) {
    val edit = pendingEdit ?: return
    pendingEdit = null
    handler.removeCallbacks(editRouteTimeout)
    edit.gpsCancellation?.cancel()
    refreshing = false
    edit.completion.reject(code, "경로를 변경할 수 없습니다.", null)
    updatePanel()
  }

  private class GuideEdit(
    val address: String?,
    val priority: KNRoutePriority,
    val completion: Promise,
  ) {
    var vias = emptyList<Double>()
    var passed = emptyList<KNPOI>()
    var trip: KNTrip? = null
    var gpsCancellation: CancellationTokenSource? = null
  }

  private fun recoveryFailed() {
    cancelRecovery()
    recoveryTrip = null
    recoveryPassed = emptyList()
    arrivalCard.searchFailed()
    refreshing = false
    updatePanel()
    if (arrivalCardView?.isShown != true) showPanelToast("경로를 찾지 못했어요.")
  }

  private fun cancelRecovery() {
    recoveryRequest = null
    handler.removeCallbacks(recoveryTimeout)
    arrivalCard.searchCancelled()
  }

  internal fun cancelGuide() = finishGuide("길안내 시작이 취소되었습니다.", "GUIDE_CANCELLED")

  private fun fail(error: KNError?) =
    finishGuide("카카오내비에서 경로를 준비하지 못했어요.", "E_KNSDK_ROUTE_${error?.code ?: "UNKNOWN"}")

  private fun finishGuide(message: String? = null, code: String? = null) {
    completeGuide(message, code)
    val screen = host
    if (screen == null) release() else screen.finish()
  }

  private fun completeGuide(message: String?, code: String?) {
    if (ended) return
    ended = true
    poiSheet?.dismissNow()
    updateTraffic()
    cancelRecenter()
    handler.removeCallbacksAndMessages(null)
    cancelRecovery()
    if (arrival != null) KNSDK.removeLocationUpdate(arrivalGpsReceiver)
    rejectEdit("E_KNSDK_RESUME_CANCELLED")
    if (started) request?.emit?.invoke("onGuideEnd", Bundle())
    else request?.opening?.reject(code ?: "GUIDE_FAILED", message ?: "길안내 시작이 취소되었습니다.", null)
    guidance?.stop()
  }

  fun detach(screen: KakaoGuideActivity) {
    if (host !== screen) return
    destroyView()
    host = null
    if (!parked && !ended && started) {
      // 메인 singleTask가 런처 복귀 때 위 Activity를 제거한다. 실제 포커스 복귀 뒤 다시 연결한다.
      // 포커스가 늦게 오면 두 번만으로는 놓친다. 닫기 전까지 이어서 시도하고, 한 번 열면 나머지는 아무 일도 하지 않는다.
      for (delay in 100L..2_400L step 100L) handler.postDelayed({ restoreFromLauncher() }, delay)
      handler.postDelayed(closeOrphanedGuide, 2_500)
    } else if (!parked || ended) {
      completeGuide(null, null)
      release()
    }
  }

  private fun destroyView() {
    poiSheet?.dismissNow()
    view?.mapComponent?.mapView?.poiProperties?.eventListener = null
    cancelRecenter()
    handler.removeCallbacks(finishTrafficReturn)
    returningTraffic = false
    guideRoot?.viewTreeObserver?.removeOnPreDrawListener(keepNativeControlsHidden)
    vehicleScale.update(null)
    guideRoot = null
    panel?.destroy()
    panel = null
    panelReady = false
    traffic = null
    trafficLayoutSlot = null
    portraitTrafficPicture = null
    portraitDrivingFuel = null
    fallback = null
    clearDirectionTranslation()
    laneHorizontal.clear()
    directionPopup = null
    junctionPicture?.clear()
    junctionPicture = null
    junctionVehicleFootprint.clear()
    turnCardShadow?.stopMotion()
    turnCardShadow = null
    arrivalCardView = null
    arrivalPin = null
    currentTurnDetailOpacity.values.forEach(GuidePictureTranslation::clear)
    turnCardOpacity.clear()
    waitingTextHorizontal.clear()
    waitingTextVertical.clear()
    speedLabel = null
    speedSigns = emptyList()
    speedDocked = false
    handler.removeCallbacks(expireSpeed)
    lastSpeedAt = 0
    speedText = "—"
    laneGuide = null
    laneCode = null
    laneVisible = false
    deferredLaneLayout = false
    bottomOverlays = emptyList()
    nativeInfoView = null
    nativeToastView = null
    sdkNotices.reset()
    view?.stateDelegate = null
    view?.guideStateDelegate = null
    view?.let { (it.parent as? android.view.ViewGroup)?.removeView(it) }
    view = null
    guideRoot = null
    nativeControls = emptyList()
    roadSigns = null
    infoHorizontal.clear()
    infoVertical.clear()
    infoSize.clear()
    infoContentSize.clear()
    topRightViews = emptyList()
    infoPopup = null
  }

  private fun release() {
    guidance?.apply {
      guideStateDelegate = null
      locationGuideDelegate = null
      routeGuideDelegate = null
      safetyGuideDelegate = null
      voiceGuideDelegate = null
      citsGuideDelegate = null
    }
    guidance = null
    if (installed) KNSDK.KNSDKRelease()
    installed = false
    request?.closed()
    request = null
  }

  override fun naviViewGuideState(state: KNGuideState) {
    if (state == KNGuideState.KNGuideState_OnSafetyGuide) holdDestination()
  }
  override fun naviViewGuideEnded() = finishGuide()
  override fun naviViewDidUpdateStatusBarColor(color: Int) = Unit
  override fun naviViewDidUpdateSndVolume(volume: Float) {
    this.volume = volume
    updatePanel()
  }
  override fun naviViewScreenState(state: KNNaviViewState) {
    val wasBrowsing = isBrowsingMap()
    val wasSafety = isSafetyScreen()
    viewState = state
    if (!wasSafety && !isSafetyScreen() && wasBrowsing != isBrowsingMap()) {
      view?.curDirComponent?.let { turnCardShadow?.prepareMotion(it, returning = wasBrowsing) }
    }
    updateDirectionBanner()
    if (state != KNNaviViewState.DriveTouch && state != KNNaviViewState.DriveFullRoute &&
      state != KNNaviViewState.SafetyTouch
    ) cancelRecenter()
    if (isSafetyScreen()) holdDestination()
    updatePanel()
    // SDK는 이 콜백 뒤에 지도 상태를 바꾸면서 점선도 바꾼다.
    handler.post(::updateArrivalGuideLine)
  }
  override fun naviViewIsArrival(isArrival: Boolean) = Unit
  override fun naviViewDidUpdateCustomButton(id: Int, toggleOn: Boolean?) = Unit
  override fun naviViewDidUpdateMapCameraMode(mode: MapViewCameraMode) = Unit
  override fun naviViewDidUpdateUseDarkMode(mode: Boolean) = onMain {
    // SDK는 지도 테마를 적용하기 전에 새 모드를 전달한다.
    val rail = traffic ?: return@onMain
    if (rail.followMapTheme(mode)) publishTraffic(rail)
    handler.post { if (!ended) updatePanel() }
  }
  override fun naviViewPopupOpenCheck(open: Boolean) = Unit

  override fun guidanceGuideStarted(guidance: KNGuidance) {
    if (ended) return
    endGate.guideStarted(hasRoute = !guidance.routesOnGuide.isNullOrEmpty())
    val route = guidance.routesOnGuide?.firstOrNull()
    if (route == null) turnState.routeSettled()
    else turnState.routeStarted(route, route.totalDist)
    if (pendingEdit?.trip != null || recoveryTrip != null) trafficRestartRoute = guidance.routesOnGuide?.firstOrNull()
    awaitingUnchangedTrafficRoute = false
    lastRouteSummary = null
    confirmEdit(guidance)
    recoveryTrip?.takeIf { it.transId == guidance.trip?.transId }?.let {
      guideTrip = it
      previousPassed = recoveryPassed
      recoveryTrip = null
      recoveryPassed = emptyList()
      view?.initWithGuidance(guidance, it, activePriority, avoidOptions)
    }
    view?.guidanceGuideStarted(guidance)
    if (arrival != null) {
      KNSDK.removeLocationUpdate(arrivalGpsReceiver)
      arrival = null
      cancelRecovery()
      arrivalCard.guidanceStarted()
      hideArrivalPin()
      restoreGuideLine()
      view?.curDirComponent?.visibility = View.VISIBLE
    }
    refreshing = false
    // 첫 갱신부터 SDK에 남은 지시를 읽을 수 있게 시작 상태를 먼저 켠다.
    val first = !started
    started = true
    settleTrafficCheck(guidance, restart = true)
    updatePanel()
    if (first) {
      handler.removeCallbacks(timeout)
      request?.emit?.invoke("onGuideStarted", Bundle())
      request?.opening?.resolve()
    }
  }

  override fun guidanceGuideEnded(guidance: KNGuidance) {
    if (ended) return
    if (!started) {
      view?.guidanceGuideEnded(guidance)
      finishGuide()
      return
    }
    holdDestination(endCallback = true)
  }

  private fun holdDestination(endCallback: Boolean = false) {
    if (ended || !started || !endGate.arrived(
        endCallback,
        onRouteGuide = guidance?.guideState == KNGuideState.KNGuideState_OnRouteGuide,
        hasRoute = !guidance?.routesOnGuide.isNullOrEmpty(),
        applyingEdit = pendingEdit?.trip != null,
        holding = false,
      )) return
    if (arrival != null) {
      // 상태가 먼저 바뀐 뒤 종료 콜백이 오면 문구만 도착으로 바꾼다.
      if (endCallback) {
        arrivalCard.confirmArrival()
        updatePanel()
      }
      return
    }
    val gps = lastGps?.takeIf { it.isFresh() && it.posTrust }
    arrival = GuideArrivalRecovery(gps?.let(::distanceToGoal) ?: Double.POSITIVE_INFINITY)
    recordDrive()
    arrivalCard.guidanceEnded(arrived = endCallback)
    refreshing = false
    view?.curDirComponent?.visibility = View.INVISIBLE
    view?.nextDirComponent?.visibility = View.INVISIBLE
    clearPassedRoute()
    showArrivalPin()
    updatePanel()
    KNSDK.requestLocationUpdate(arrivalGpsReceiver)
    gps?.let(::handleArrivalLocation)
  }

  override fun guidanceCheckingRouteChange(guidance: KNGuidance) {
    trafficGate.checking()
    awaitingUnchangedTrafficRoute = false
    refreshing = true
    view?.guidanceCheckingRouteChange(guidance)
    updatePanel()
  }

  override fun guidanceRouteUnchanged(guidance: KNGuidance) {
    settleTrafficCheck(guidance)
    // SDK는 경로 유지 결과에도 새 KNRoute를 줄 수 있으며, 바로 다음에 경로 목록을 알린다.
    awaitingUnchangedTrafficRoute = true
    guidance.routesOnGuide?.firstOrNull()?.let(::retainTrafficRoute)
    turnState.searchEnded()
    refreshing = false
    view?.guidanceRouteUnchanged(guidance)
    updatePanel()
    scheduleTurnExpiry()
  }

  override fun guidanceRouteUnchangedWithError(guidance: KNGuidance, error: KNError) {
    awaitingUnchangedTrafficRoute = false
    if (!started) fail(error)
    else if (pendingEdit?.trip?.let { it === guidance.trip && guidance.routesOnGuide.isNullOrEmpty() } == true) {
      rejectEdit("E_KNSDK_RESUME_APPLY_${error.code}")
      if (arrival == null) guideTrip?.let { startTrip(guidance, it, activePriority) }
    } else if (arrival != null) recoveryFailed()
    else {
      // SDK는 실패한 뒤 자동으로 다시 찾지 않는다. 문구는 내리되 이전 회전은 복귀를 확인한 뒤에만 되살린다.
      turnState.searchEnded()
      refreshing = false
      // 기존 경로에서 안내 중인 경우 SDK 오류 대화상자 없이 앱의 재탐색 실패 안내를 표시한다.
      updatePanel()
      showPanelToast("경로를 다시 찾지 못했어요.")
    }
  }

  override fun guidanceOutOfRoute(guidance: KNGuidance) {
    trafficGate.checking()
    // 새 경로가 곧 오면 바로 바꿀 수 있게 이전 회전을 잠깐 유지한다.
    val turn = verifiedTurnGuide()?.curDirection?.location
    turnState.outOfRoute(turn?.route, turn?.route?.remainDistFromLocation(turn) ?: 0,
      android.os.SystemClock.elapsedRealtime())
    view?.guidanceOutOfRoute(guidance)
    updatePanel()
    scheduleTurnExpiry()
  }

  override fun guidanceRouteChanged(
    guidance: KNGuidance, fromRoute: KNRoute, fromLocation: KNLocation,
    toRoute: KNRoute, toLocation: KNLocation, reason: KNGuideRouteChangeReason,
  ) {
    settleTrafficCheck(guidance)
    awaitingUnchangedTrafficRoute = false
    // 시작 지점을 모르면 첫 위치를 기다린다. 지난 회전을 고르지 않기 위해서다.
    if (toLocation.route === toRoute) {
      turnState.routeStarted(toRoute, toRoute.remainDistFromLocation(toLocation))
    } else turnState.routeSettled()
    if (fromRoute !== toRoute) trafficRestartRoute = toRoute
    replaceTrafficRoute(fromRoute, toRoute)
    refreshing = false
    view?.guidanceRouteChanged(guidance)
    updatePanel()
  }

  override fun guidanceDidUpdateRoutes(guidance: KNGuidance, routes: List<KNRoute>, multiRouteInfo: KNMultiRouteInfo?) {
    val previous = trafficStartRoute
    val primary = routes.firstOrNull()
    // 확인 중 먼저 도착한 목록은 아직 경로 교체 결과가 아니다.
    if (!refreshing && primary != null) {
      if (awaitingUnchangedTrafficRoute) retainTrafficRoute(primary)
      else if (previous != null && primary !== trafficReplacedRoute?.get()) replaceTrafficRoute(previous, primary)
      awaitingUnchangedTrafficRoute = false
    }
    view?.guidanceDidUpdateRoutes(guidance, routes, multiRouteInfo)
    updatePanel()
    scheduleTurnExpiry()
  }

  override fun guidanceDidUpdateIndoorRoute(guidance: KNGuidance, route: KNRoute?) {
    view?.guidanceDidUpdateIndoorRoute(guidance, route)
  }

  override fun guidanceDidUpdateLocation(guidance: KNGuidance, locationGuide: KNGuide_Location) {
    if (ended) return
    view?.guidanceDidUpdateLocation(guidance, locationGuide)
    locationGuide.gpsMatched?.takeIf { it.valid && it.speed >= 0 }?.let { sample ->
      val timestamp = sample.timestamp.timeInMillis
      val age = System.currentTimeMillis() - timestamp
      if (timestamp > lastSpeedAt && age in 0 until SPEED_FRESH_MS) {
        lastSpeedAt = timestamp
        speedText = sample.speed.toString()
        handler.removeCallbacks(expireSpeed)
        handler.postDelayed(expireSpeed, SPEED_FRESH_MS - age)
      }
    }
    updateSpeedLabel()
    updateDirectionBanner()
    val gps = locationGuide.gpsOrigin
    lastGps = gps
    lastMatched = locationGuide.locationForPrimaryRoute?.takeIf { locationGuide.gpsMatched?.valid == true }
    locationGuide.locationForPrimaryRoute?.let { here ->
      val route = here.route ?: return@let
      // 두 좌표는 모두 KATEC이라 차이가 곧 m다.
      val offset = if (gps.valid) hypot(gps.pos.x - here.pos.x, gps.pos.y - here.pos.y) else null
      turnState.positionUpdated(route, route.remainDistFromLocation(here), locationGuide.gpsMatched?.valid == true,
        offset, gps.timestamp.timeInMillis)
    }
    syncRoadSigns()
    handler.removeCallbacks(expireTraffic)
    handler.postDelayed(expireTraffic, 10_100)
    roadName.update(locationGuide.location?.roadName, gps.pos.x.toDouble(), gps.pos.y.toDouble(), arrival != null)
    requestRegionName(gps)
    handler.removeCallbacks(expireRoadName)
    handler.postDelayed(expireRoadName, 10_100)
    updatePanel()
    watchTrafficCheck()
  }

  override fun guidanceDidUpdateRouteGuide(guidance: KNGuidance, routeGuide: KNGuide_Route) {
    val primary = activeRoute(guidance)
    if (primary != null && routeGuide.curDirection?.location?.route === primary) {
      // 다음 프레임보다 지시가 먼저 와도 같은 경로의 새 객체인지 확인해 둔다.
      currentTurnGuide?.curDirection?.location?.route?.takeIf { it !== primary }?.let { holdsTurn(it, primary) }
      val here = guidance.locationGuide?.locationForPrimaryRoute?.takeIf { it.route === primary }
      turnState.guideReceived(primary, here?.let(primary::remainDistFromLocation))
    }
    val turnGuide = if (isTurn(routeGuide.curDirection)) withUsableNext(routeGuide) else routeTurnGuide(routeGuide) ?: routeGuide
    if (arrival == null && !isSafetyScreen()) {
      view?.guidanceDidUpdateRouteGuide(guidance, turnGuide)
      syncRoadSigns()
    }
    setTurnGuide(turnGuide)
    updateDirectionBanner()
    updatePanel()
  }

  override fun guidanceDidUpdateSafetyGuide(guidance: KNGuidance, safetyGuide: KNGuide_Safety?) {
    val shown = if (arrival == null) safetyGuide else MotoGuideArrivalSigns.safetyGuide(safetyGuide?.safetiesOnGuide)
    view?.guidanceDidUpdateSafetyGuide(guidance, shown)
  }

  override fun guidanceDidUpdateAroundSafeties(guidance: KNGuidance, safeties: List<KNSafety>?) {
    view?.guidanceDidUpdateAroundSafeties(guidance, if (arrival == null) safeties else MotoGuideArrivalSigns.speedLimits(safeties))
  }

  override fun shouldPlayVoiceGuide(guidance: KNGuidance, voiceGuide: KNGuide_Voice, newData: MutableList<ByteArray>) = true
  override fun willPlayVoiceGuide(guidance: KNGuidance, voiceGuide: KNGuide_Voice) = Unit
  override fun didFinishPlayVoiceGuide(guidance: KNGuidance, voiceGuide: KNGuide_Voice) {
    view?.didFinishPlayVoiceGuide(guidance, voiceGuide)
  }

  override fun didUpdateCitsGuide(guidance: KNGuidance, citsGuide: KNGuide_Cits) {
    if (arrival == null) view?.didUpdateCitsGuide(guidance, citsGuide)
  }
}
