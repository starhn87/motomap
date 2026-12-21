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
import kotlin.math.ceil
import kotlin.math.roundToInt

internal fun remainingTrafficFraction(remaining: Int, total: Int, hasPosition: Boolean): Float =
  if (hasPosition && total > 0) remaining.coerceIn(0, total).toFloat() / total else 1f

internal class TrafficRailProgress {
  private var sampleTime: Long? = null
  private var completed = 0
  var fraction = 1f
    private set
  val verified get() = sampleTime != null

  fun accept(remaining: Int, total: Int, time: Long, newRoute: Boolean = false): Boolean {
    if (remaining <= 0 || remaining > total) return false
    val nextCompleted = total - remaining
    val nextFraction = remainingTrafficFraction(remaining, total, true)
    sampleTime?.let { previous ->
      if (!newRoute) {
        if (time == previous && nextFraction == fraction) return true
        if (time <= previous || nextFraction > fraction) return false
        // 같은 경로에서 GPS 한 번으로 이동하지 못할 거리를 건너뛰는 원거리 매칭을 거른다.
        if (nextCompleted - completed > 25 + 60 * ((time - previous) / 1000.0)) return false
      }
    }
    sampleTime = time
    completed = nextCompleted
    fraction = nextFraction
    return true
  }

  fun clear() {
    sampleTime = null
    completed = 0
    fraction = 1f
  }
}

private val vehicleGpsOn = 0xFF22C55E.toInt()
private val vehicleGpsOff = 0xFFA1A1AA.toInt()
internal const val TRAFFIC_RAIL_VISIBILITY_MS = 220L

internal fun trafficVehicleGps(iconGps: Boolean?, matchedGps: Boolean, previousGps: Boolean, returning: Boolean): Boolean =
  iconGps ?: (matchedGps || (returning && previousGps))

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
  val hasVerifiedPosition: Boolean,
  val gpsAvailable: Boolean,
  val visible: Boolean,
  val height: Int,
)

internal data class TrafficRailProfile(val states: List<KNTrafficState>, val fraction: Float)

internal fun selectTrafficProfile(
  previous: TrafficRailProfile?, next: TrafficRailProfile, sameRoute: Boolean,
): TrafficRailProfile {
  val unknown = KNTrafficState.KNTrafficState_Unknown
  // 복귀 직후 같은 경로에서 SDK 교통 표본이 비면 마지막으로 확인한 색을 유지한다.
  if (sameRoute && previous != null && next.states.all { it == unknown } && previous.states.any { it != unknown }) {
    return previous
  }
  return next
}

internal class TrafficRailProfileCache {
  var route: KNRoute? = null
  var generation = 0
  var profile: TrafficRailProfile? = null
  var sampledAt = 0L
  var sampledRemaining = 0

  fun rebind(previous: KNRoute, next: KNRoute) {
    if (route === previous) route = next
  }

  fun clear() {
    route = null
    profile = null
    sampledAt = 0L
    sampledRemaining = 0
  }
}

internal class MotoTrafficRail(
  context: Context,
  private val progress: TrafficRailProgress,
  private val cache: TrafficRailProfileCache,
) : View(context) {
  private val hiddenTranslation = 38 * resources.displayMetrics.density
  // 배치에 쓰는 트랙 높이와 중심은 그대로 두고, 위치 표식이 그려질 영역만 넓힌다.
  // 픽셀 단위 여백은 올림해 양끝에서 원 테두리가 잘리지 않게 한다.
  val markerOutset = ceil(2 * resources.displayMetrics.density).toInt()
  var drawNative = true
    set(value) {
      field = value
      visibility = if (value) VISIBLE else GONE
      animate().cancel()
      alpha = if (visible) 1f else 0f
      translationX = if (visible) 0f else hiddenTranslation
      importantForAccessibility = if (value && visible) IMPORTANT_FOR_ACCESSIBILITY_YES else IMPORTANT_FOR_ACCESSIBILITY_NO
    }
  private val paint = Paint(Paint.ANTI_ALIAS_FLAG)
  private val outline = RectF()
  private val segment = RectF()
  private val path = Path()
  private val colors = KNTrafficState.entries.associateBy { it.value }
  private val dayColors = KNMapRouteTheme.trafficDay().lineColors
  private val nightColors = KNMapRouteTheme.trafficNight().lineColors
  private var lineColors = dayColors
  private var previousProfile: TrafficRailProfile? = null
  private var displayedFraction = progress.fraction
  private var targetFraction = progress.fraction
  private var positioned = false
  val hasVerifiedPosition get() = progress.verified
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
    translationX = hiddenTranslation
    importantForAccessibility = IMPORTANT_FOR_ACCESSIBILITY_NO
  }

  fun followMapTheme(night: Boolean): Boolean {
    val next = if (night) nightColors else dayColors
    if (lineColors === next) return false
    lineColors = next
    invalidate()
    return true
  }

  fun followVehicleImage(image: Bitmap?, sdkGpsAvailable: Boolean, returning: Boolean = false): Boolean {
    if (vehicleImage !== image) {
      vehicleImage = image
      vehicleImageGps = image?.takeUnless { it.isRecycled || it.config == Bitmap.Config.HARDWARE }?.let {
        vehicleGpsDisplay(it.width, it.height, it::getPixel)
      }
    }
    val next = trafficVehicleGps(vehicleImageGps, sdkGpsAvailable, gpsAvailable, returning)
    if (gpsAvailable == next) return false
    gpsAvailable = next
    updateDescription()
    invalidate()
    return true
  }

  fun sample(route: KNRoute, from: KNLocation, gpsTime: Long? = null, newRoute: Boolean = false): Boolean {
    val hasPosition = gpsTime != null
    val distance = route.remainDistFromLocation(from)
    if (distance <= 0) return false
    val wasVerified = hasVerifiedPosition
    if (gpsTime != null && !progress.accept(distance, route.totalDist, gpsTime, newRoute)) return false
    if (!hasPosition && wasVerified) return false
    val fraction = progress.fraction
    val sameRoute = cache.route === route
    val samePositionMode = sameRoute && positioned == hasPosition
    setProgress(fraction, drawNative && visible && wasVerified && hasPosition && ValueAnimator.areAnimatorsEnabled())
    val now = SystemClock.elapsedRealtime()
    if (samePositionMode && cache.profile != null &&
      now - cache.sampledAt < 10_000 && abs(distance - cache.sampledRemaining) < maxOf(100, cache.sampledRemaining / 48)
    ) return true
    if (!sameRoute) {
      cache.generation++
      previousProfile = null
    }
    cache.route = route
    cache.sampledRemaining = distance
    cache.sampledAt = now
    positioned = hasPosition
    // 새 표본이 시작되는 곳까지 화살표가 갈 동안, 이미 그려 둔 색을 유지한다.
    val oldProfile = cache.profile
    if (sameRoute && progressAnimator.isRunning && fraction < displayedFraction &&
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
    cache.profile = selectTrafficProfile(oldProfile, TrafficRailProfile(samples, fraction), sameRoute)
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

  fun awaitPosition() {
    if (!positioned) return
    positioned = false
    updateDescription()
    invalidate()
  }

  fun show(show: Boolean) {
    if (visible == show) return
    visible = show
    if (show) updateDescription()
    if (!show) setProgress(targetFraction, false)
    if (!drawNative) return
    importantForAccessibility = if (show) IMPORTANT_FOR_ACCESSIBILITY_YES else IMPORTANT_FOR_ACCESSIBILITY_NO
    animate().cancel()
    val targetAlpha = if (show) 1f else 0f
    val targetX = if (show) 0f else hiddenTranslation
    if (ValueAnimator.areAnimatorsEnabled()) {
      animate().alpha(targetAlpha).translationX(targetX).setDuration(TRAFFIC_RAIL_VISIBILITY_MS).start()
    } else {
      alpha = targetAlpha
      translationX = targetX
    }
  }

  fun reset() {
    previousProfile = null
    positioned = false
    setProgress(1f, false)
    show(false)
    updateDescription()
    invalidate()
  }

  private fun updateDescription() {
    contentDescription = when {
      !gpsAvailable -> "경로 교통 흐름, GPS 수신 대기"
      positioned -> "남은 경로 교통 흐름, ${cache.sampledRemaining / 1000.0}킬로미터"
      cache.profile != null -> "경로 교통 흐름, 확인된 구간 길이 ${cache.sampledRemaining / 1000.0}킬로미터"
      else -> "경로 교통 흐름, 정보 없음"
    }
  }

  override fun onDetachedFromWindow() {
    setProgress(targetFraction, false)
    super.onDetachedFromWindow()
  }

  override fun onDraw(canvas: Canvas) {
    val unit = resources.displayMetrics.density
    val x = width / 2f
    val radius = 13 * unit
    val trackRadius = 6 * unit
    val railHeight = height - 2 * markerOutset
    val trackInset = markerOutset + trafficRailTrackInset(railHeight.toFloat(), unit)
    outline.set(x - trackRadius, trackInset, x + trackRadius, height - trackInset)
    val y = markerOutset + 11 * unit + (railHeight - 22 * unit) * displayedFraction
    paint.color = Color.WHITE
    canvas.drawRoundRect(outline, trackRadius, trackRadius, paint)
    outline.inset(1.5f * unit, 1.5f * unit)
    path.reset()
    val innerRadius = trackRadius - 1.5f * unit
    path.addRoundRect(outline, innerRadius, innerRadius, Path.Direction.CW)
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
    cache.profile?.let { drawProfile(canvas, it, unit) }
    canvas.restore()
    // 첫 매칭 전에는 출발점에서 지도 자차와 같은 GPS 색으로 표시한다.
    val accent = if (gpsAvailable) vehicleGpsOn else vehicleGpsOff
    paint.color = accent
    canvas.drawCircle(x, y, radius, paint)
    paint.color = Color.WHITE
    canvas.drawCircle(x, y, radius - 2 * unit, paint)
    paint.color = accent
    path.reset()
    // 지도 자차(navi_car_on_bike)의 원 대비 화살표 비율을 따른다.
    val arrowScale = radius / 11f
    path.moveTo(x, y - 4.6f * arrowScale)
    path.lineTo(x + 5.5f * arrowScale, y + 4f * arrowScale)
    path.lineTo(x, y + 1.6f * arrowScale)
    path.lineTo(x - 5.5f * arrowScale, y + 4f * arrowScale)
    path.close()
    canvas.drawPath(path, paint)
  }

  fun snapshot(heightDp: Int): MotoTrafficSnapshot? {
    val profile = cache.profile
    if (heightDp <= 0 || (!visible && profile == null)) return null
    val states = profile?.states.orEmpty()
    val blocked = states.indices.filter { index -> states[index] == KNTrafficState.KNTrafficState_Blocked }
    return MotoTrafficSnapshot(states.map(::trafficColor), blocked, lineColors.unknown, targetFraction, profile?.fraction ?: 1f,
      cache.generation, positioned, hasVerifiedPosition, gpsAvailable, visible, heightDp)
  }

  private fun trafficColor(state: KNTrafficState): Int = when (state) {
    KNTrafficState.KNTrafficState_Red -> lineColors.trafficJamVeryHeavy
    KNTrafficState.KNTrafficState_Orange -> lineColors.trafficJamHeavy
    KNTrafficState.KNTrafficState_Yellow -> lineColors.trafficJamModerate
    KNTrafficState.KNTrafficState_Blue -> lineColors.normal
    KNTrafficState.KNTrafficState_Blocked -> lineColors.blocked
    else -> lineColors.unknown
  }

  private fun drawProfile(canvas: Canvas, profile: TrafficRailProfile, unit: Float) {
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
        val stripeRise = segment.width() * (3f / 7f)
        var line = segment.top
        while (line < segment.bottom) {
          canvas.drawLine(segment.left, line + stripeRise, segment.right, line, paint)
          line += 6 * unit
        }
        canvas.restore()
      }
    }
  }
}
