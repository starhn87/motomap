package expo.modules.kakaonavi

import android.animation.ValueAnimator
import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.os.SystemClock
import android.view.View
import com.kakaomobility.knsdk.KNTrafficState
import com.kakaomobility.knsdk.guidance.knguidance.common.KNLocation
import com.kakaomobility.knsdk.map.uicustomsupport.renewal.theme.base.KNMapRouteTheme
import com.kakaomobility.knsdk.trip.kntrip.knroute.KNRoute
import kotlin.math.abs
import kotlin.math.roundToInt

internal fun remainingTrafficFraction(remaining: Int, total: Int, hasPosition: Boolean): Float =
  if (hasPosition && total > 0) remaining.coerceIn(0, total).toFloat() / total else 1f

private val vehicleGpsOn = 0xFF22C55E.toInt()
private val vehicleGpsOff = 0xFFA1A1AA.toInt()

internal fun vehicleGpsDisplay(width: Int, height: Int, readPixel: (Int, Int) -> Int): Boolean? {
  // HDPI/XHDPI 주·야간 및 이륜차 이미지 모두 상단 원의 같은 위치에 상태색이 있다.
  val pixel = readPixel(width / 2, (height * .35f).roundToInt().coerceAtMost(height - 1))
  if (pixel ushr 24 < 128) return null
  fun matches(color: Int) =
    abs((pixel shr 16 and 255) - (color shr 16 and 255)) <= 20 &&
      abs((pixel shr 8 and 255) - (color shr 8 and 255)) <= 20 &&
      abs((pixel and 255) - (color and 255)) <= 20
  return when {
    matches(vehicleGpsOn) -> true
    matches(vehicleGpsOff) -> false
    else -> null
  }
}

internal data class MotoTrafficSnapshot(
  val colors: List<Int>,
  val blockedSamples: List<Int>,
  val unknownColor: Int,
  val fraction: Float,
  val sampledFraction: Float,
  val routeGeneration: Int,
  val positioned: Boolean,
  val gpsAvailable: Boolean,
  val visible: Boolean,
  val height: Int,
)

internal class MotoTrafficRail(context: Context) : View(context) {
  var drawNative = true
    set(value) {
      field = value
      visibility = if (value) VISIBLE else GONE
    }
  private data class Profile(val states: List<KNTrafficState>, val fraction: Float)

  private val paint = Paint(Paint.ANTI_ALIAS_FLAG)
  private val outline = RectF()
  private val segment = RectF()
  private val path = Path()
  private val colors = KNTrafficState.entries.associateBy { it.value }
  private val dayColors = KNMapRouteTheme.trafficDay().lineColors
  private val nightColors = KNMapRouteTheme.trafficNight().lineColors
  private var lineColors = dayColors
  private var route: KNRoute? = null
  private var routeGeneration = 0
  private var profile: Profile? = null
  private var previousProfile: Profile? = null
  private var sampledAt = 0L
  private var sampledRemaining = 0
  private var displayedFraction = 1f
  private var targetFraction = 1f
  private var positioned = false
  private var gpsAvailable = false
  private var vehicleImage: Bitmap? = null
  private var vehicleImageGps: Boolean? = null
  private var visible = false
  private val progressAnimator = ValueAnimator().apply {
    duration = 300
    addUpdateListener {
      displayedFraction = it.animatedValue as Float
      if (it.animatedFraction >= 1f) previousProfile = null
      invalidate()
    }
  }

  init {
    alpha = 0f
    importantForAccessibility = IMPORTANT_FOR_ACCESSIBILITY_NO
  }

  fun followMapTheme(night: Boolean): Boolean {
    val next = if (night) nightColors else dayColors
    if (lineColors === next) return false
    lineColors = next
    invalidate()
    return true
  }

  fun followVehicleImage(image: Bitmap?, sdkGpsAvailable: Boolean): Boolean {
    if (vehicleImage !== image) {
      vehicleImage = image
      vehicleImageGps = image?.takeUnless { it.isRecycled || it.config == Bitmap.Config.HARDWARE }?.let {
        vehicleGpsDisplay(it.width, it.height, it::getPixel)
      }
    }
    val next = vehicleImageGps ?: sdkGpsAvailable
    if (gpsAvailable == next) return false
    gpsAvailable = next
    updateDescription()
    invalidate()
    return true
  }

  fun sample(route: KNRoute, from: KNLocation, hasPosition: Boolean): Boolean {
    val distance = route.remainDistFromLocation(from)
    if (distance <= 0 || (hasPosition && distance > route.totalDist)) return false
    val fraction = remainingTrafficFraction(distance, route.totalDist, hasPosition)
    val samePositionMode = this.route === route && positioned == hasPosition
    setProgress(fraction, drawNative && visible && samePositionMode && hasPosition && ValueAnimator.areAnimatorsEnabled())
    val now = SystemClock.elapsedRealtime()
    if (samePositionMode && profile != null &&
      now - sampledAt < 10_000 && abs(distance - sampledRemaining) < maxOf(100, sampledRemaining / 48)
    ) return true
    if (this.route !== route) routeGeneration++
    this.route = route
    sampledRemaining = distance
    sampledAt = now
    positioned = hasPosition
    // 새 표본이 시작되는 곳까지 화살표가 갈 동안, 이미 그려 둔 색을 유지한다.
    val oldProfile = profile
    if (progressAnimator.isRunning && fraction < displayedFraction &&
      oldProfile != null && oldProfile.fraction > (previousProfile?.fraction ?: fraction)
    ) previousProfile = oldProfile
    val count = minOf(48, maxOf(1, distance / 25))
    var previous = from
    val samples = List(count) { index ->
      val end = from.locationAfterDist(minOf(distance - 1, distance * (index + 1) / count))
      if (end == null || end.route !== route || end.distFromS <= previous.distFromS) {
        KNTrafficState.KNTrafficState_Unknown
      } else {
        // 이 API는 평균 속도 × 10에 KNTrafficState 값을 더해 반환한다.
        val status = colors[previous.avrTrafStToLocation(end) % 10] ?: KNTrafficState.KNTrafficState_Unknown
        previous = end
        status
      }
    }
    profile = Profile(samples, fraction)
    updateDescription()
    invalidate()
    return true
  }

  private fun setProgress(fraction: Float, animated: Boolean) {
    if (fraction == targetFraction && (animated || !progressAnimator.isRunning)) return
    progressAnimator.cancel()
    targetFraction = fraction
    if (animated && displayedFraction != fraction) {
      progressAnimator.setFloatValues(displayedFraction, fraction)
      progressAnimator.start()
    } else {
      displayedFraction = fraction
      previousProfile = null
      invalidate()
    }
  }

  fun rebind(previous: KNRoute, next: KNRoute) {
    if (route === previous) route = next
  }

  // 같은 경로의 마지막 교통 표본과 진행 위치는 GPS 수신 중단에도 보존한다.
  fun retain(route: KNRoute): Boolean {
    if (this.route !== route || profile == null || sampledAt == 0L) return false
    positioned = false
    updateDescription()
    invalidate()
    return true
  }

  fun unknown(route: KNRoute) {
    if (this.route === route && !positioned && sampledAt == 0L) return
    if (this.route !== route) routeGeneration++
    this.route = route
    positioned = false
    sampledAt = 0
    setProgress(1f, false)
    profile = Profile(listOf(KNTrafficState.KNTrafficState_Unknown), 1f)
    updateDescription()
    invalidate()
  }

  fun show(show: Boolean) {
    val target = show && profile != null
    if (visible == target) return
    visible = target
    if (!target) setProgress(targetFraction, false)
    if (!drawNative) return
    importantForAccessibility = if (target) IMPORTANT_FOR_ACCESSIBILITY_YES else IMPORTANT_FOR_ACCESSIBILITY_NO
    animate().cancel()
    val endAlpha = if (target) 1f else 0f
    val endX = if (target) 0f else ((parent as? View)?.let { it.width - left } ?: width).toFloat()
    if (ValueAnimator.areAnimatorsEnabled()) animate().alpha(endAlpha).translationX(endX).setDuration(220).start()
    else {
      alpha = endAlpha
      translationX = endX
    }
  }

  fun clear() {
    route = null
    profile = null
    previousProfile = null
    sampledAt = 0L
    sampledRemaining = 0
    positioned = false
    setProgress(1f, false)
    show(false)
    updateDescription()
    invalidate()
  }

  private fun updateDescription() {
    contentDescription = when {
      profile == null -> null
      !gpsAvailable -> "경로 교통 흐름, GPS 수신 대기"
      positioned -> "남은 경로 교통 흐름, ${sampledRemaining / 1000.0}킬로미터"
      sampledAt != 0L -> "경로 교통 흐름, 확인된 구간 길이 ${sampledRemaining / 1000.0}킬로미터"
      else -> "경로 교통 흐름, 정보 없음"
    }
  }

  override fun onDetachedFromWindow() {
    setProgress(targetFraction, false)
    super.onDetachedFromWindow()
  }

  override fun onDraw(canvas: Canvas) {
    val currentProfile = profile ?: return
    val unit = resources.displayMetrics.density
    val x = width / 2f
    val radius = 11 * unit
    outline.set(x - 4 * unit, radius, x + 4 * unit, height - radius)
    val y = outline.top + outline.height() * displayedFraction
    paint.color = Color.WHITE
    canvas.drawRoundRect(outline, 4 * unit, 4 * unit, paint)
    outline.inset(1.5f * unit, 1.5f * unit)
    path.reset()
    path.addRoundRect(outline, 2.5f * unit, 2.5f * unit, Path.Direction.CW)
    canvas.save()
    canvas.clipPath(path)
    // 캐시된 색 구간은 경로의 같은 거리에 두고 현재 위치 아래를 가린다.
    paint.color = 0xFFA1A8B1.toInt()
    canvas.drawRect(outline, paint)
    val liveBottom = outline.top + outline.height() * displayedFraction
    canvas.clipRect(outline.left, outline.top, outline.right, liveBottom)
    paint.color = lineColors.unknown
    canvas.drawRect(outline, paint)
    previousProfile?.let { drawProfile(canvas, it, unit) }
    drawProfile(canvas, currentProfile, unit)
    canvas.restore()
    val accent = if (gpsAvailable) vehicleGpsOn else vehicleGpsOff
    paint.color = accent
    canvas.drawCircle(x, y, radius, paint)
    paint.color = Color.WHITE
    canvas.drawCircle(x, y, 9 * unit, paint)
    paint.color = accent
    path.reset()
    // 지도 자차(navi_car_on_bike)의 원 대비 화살표 비율을 따른다.
    path.moveTo(x, y - 4.6f * unit)
    path.lineTo(x + 5.5f * unit, y + 4f * unit)
    path.lineTo(x, y + 1.6f * unit)
    path.lineTo(x - 5.5f * unit, y + 4f * unit)
    path.close()
    canvas.drawPath(path, paint)
  }

  fun snapshot(heightDp: Int): MotoTrafficSnapshot? = profile?.let {
    val blocked = it.states.indices.filter { index -> it.states[index] == KNTrafficState.KNTrafficState_Blocked }
    MotoTrafficSnapshot(it.states.map(::trafficColor), blocked, lineColors.unknown, targetFraction, it.fraction,
      routeGeneration, positioned, gpsAvailable, visible, heightDp)
  }

  private fun trafficColor(state: KNTrafficState): Int = when (state) {
    KNTrafficState.KNTrafficState_Red -> lineColors.trafficJamVeryHeavy
    KNTrafficState.KNTrafficState_Orange -> lineColors.trafficJamHeavy
    KNTrafficState.KNTrafficState_Yellow -> lineColors.trafficJamModerate
    KNTrafficState.KNTrafficState_Blue -> lineColors.normal
    KNTrafficState.KNTrafficState_Blocked -> lineColors.blocked
    else -> lineColors.unknown
  }

  private fun drawProfile(canvas: Canvas, profile: Profile, unit: Float) {
    val sampledBottom = outline.top + outline.height() * profile.fraction
    val step = (sampledBottom - outline.top) / profile.states.size
    profile.states.forEachIndexed { index, state ->
      paint.color = trafficColor(state)
      segment.set(outline.left, sampledBottom - (index + 1) * step, outline.right, sampledBottom - index * step + .5f)
      canvas.drawRect(segment, paint)
      if (state == KNTrafficState.KNTrafficState_Blocked) {
        canvas.save()
        canvas.clipRect(segment)
        paint.color = Color.WHITE
        var line = segment.top
        while (line < segment.bottom) {
          canvas.drawLine(segment.left, line + 3 * unit, segment.right, line, paint)
          line += 6 * unit
        }
        canvas.restore()
      }
    }
  }
}
