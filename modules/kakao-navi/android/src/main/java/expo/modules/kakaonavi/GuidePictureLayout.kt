package expo.modules.kakaonavi

import android.graphics.Bitmap
import android.graphics.drawable.BitmapDrawable
import android.util.Property
import android.view.View
import android.view.ViewGroup
import android.widget.ImageView
import androidx.constraintlayout.widget.ConstraintLayout
import com.kakaomobility.knsdk.R as NaviResources
import kotlin.math.abs
import kotlin.math.ceil
import kotlin.math.floor
import kotlin.math.hypot
import kotlin.math.roundToInt
import kotlin.math.sqrt

internal data class GuideScreenBounds(val left: Float, val top: Float, val right: Float, val bottom: Float) {
  val centerX: Float get() = (left + right) / 2f
  val centerY: Float get() = (top + bottom) / 2f

  fun intersectsRow(other: GuideScreenBounds) = top < other.bottom && bottom > other.top

  fun offset(x: Float, y: Float) = GuideScreenBounds(left + x, top + y, right + x, bottom + y)

  fun union(other: GuideScreenBounds) = GuideScreenBounds(
    minOf(left, other.left), minOf(top, other.top), maxOf(right, other.right), maxOf(bottom, other.bottom),
  )
}

internal data class GuideFuelButtonBounds(val button: GuideScreenBounds, val pictureBottomLimit: Float)

internal fun pictureOffsetBelowFuel(
  picture: GuideScreenBounds?,
  fuel: GuideFuelButtonBounds?,
  clearance: Float,
): Float {
  if (picture == null || fuel == null) return 0f
  val button = fuel.button
  if (picture.right <= button.left || picture.left >= button.right ||
    picture.bottom <= button.top || picture.top >= button.bottom) return 0f
  val offset = button.bottom + clearance - picture.top
  return if (picture.bottom + offset <= fuel.pictureBottomLimit) offset else 0f
}

internal fun junctionPictureSize(smallestWidthPx: Int, minimum: Int, maximum: Int, reserved: Int): Int =
  (smallestWidthPx - reserved).coerceIn(minimum, maximum)

internal fun portraitJunctionPicture(
  sdk: GuideScreenBounds,
  fuel: GuideFuelButtonBounds?,
  clearance: Float,
): GuideScreenBounds {
  if (fuel != null) {
    val button = fuel.button
    if (sdk.left < button.right && sdk.right > button.left && sdk.bottom > button.top) {
      val offset = ceil(button.bottom + clearance - sdk.top)
      if (offset > 0f && sdk.bottom + offset <= fuel.pictureBottomLimit) return sdk.offset(0f, offset)
    }
  }
  return sdk
}

internal data class GuideJunctionPlan(
  val frame: GuideScreenBounds,
  val railObstruction: GuideScreenBounds?,
  val artworkSize: Int? = null,
)

internal fun sizedLandscapeJunction(
  sdk: GuideScreenBounds,
  viewport: GuideScreenBounds,
  rail: GuideScreenBounds,
  speedLeft: Float,
  obstacles: List<GuideScreenBounds>,
  clearance: Float,
  minimumSize: Int,
): GuideJunctionPlan? {
  val right = floor(minOf(viewport.right, rail.left, speedLeft) - clearance)
  val originalSize = (sdk.right - sdk.left).toInt()
  val maximumSize = minOf(originalSize.toFloat(), right - viewport.left)
  val bottom = minOf(viewport.bottom, rail.bottom)
  val rows = listOf(ceil(viewport.top), sdk.top) + obstacles.map { ceil(it.bottom + clearance) }
  var bestTop = 0f
  var bestSize = 0
  for (top in rows) {
    if (top < viewport.top) continue
    var available = minOf(maximumSize, bottom - top)
    for (obstacle in obstacles) {
      if (right <= obstacle.left - clearance || top >= obstacle.bottom + clearance) continue
      // 오른쪽 끝을 고정한 상태에서 각 요소의 오른쪽 또는 위쪽에 들어갈 수 있는 크기다.
      available = minOf(available, maxOf(right - obstacle.right - clearance, obstacle.top - top - clearance))
    }
    val size = floor(available).toInt()
    if (size > bestSize || (size == bestSize && abs(sdk.top - top) < abs(sdk.top - bestTop))) {
      bestSize = size
      bestTop = top
    }
  }
  if (bestSize < minimumSize) return null
  val frame = GuideScreenBounds(right - bestSize, bestTop, right, bestTop + bestSize)
  return GuideJunctionPlan(frame, null, bestSize.takeIf { it < originalSize })
}

internal class JunctionVehicleFootprint {
  private var bitmap: Bitmap? = null
  private var radius = 0f

  fun radius(icon: Bitmap?, fallbackWidth: Int, fallbackHeight: Int): Float {
    if (icon == null || icon.isRecycled) return ceil(hypot(fallbackWidth / 2f, fallbackHeight * .63f))
    if (bitmap === icon) return radius
    bitmap = icon
    val centerX = icon.width / 2f
    // KNSDK의 주행 자차 회전 중심은 비트맵의 가로 50%, 세로 63% 지점이다.
    val centerY = icon.height * .63f
    if (icon.config == Bitmap.Config.HARDWARE) {
      radius = ceil(hypot(centerX, centerY))
      return radius
    }
    val row = IntArray(icon.width)
    var maxSquared = 0f
    for (y in 0 until icon.height) {
      icon.getPixels(row, 0, icon.width, 0, y, icon.width, 1)
      val dy = y + .5f - centerY
      for (x in row.indices) {
        if (row[x] ushr 24 != 0) {
          val dx = x + .5f - centerX
          maxSquared = maxOf(maxSquared, dx * dx + dy * dy)
        }
      }
    }
    radius = ceil(sqrt(maxSquared) + .5f)
    return radius
  }

  fun clear() {
    bitmap = null
  }
}

internal fun landscapeJunctionPicture(
  sdk: GuideScreenBounds,
  viewport: GuideScreenBounds,
  rail: GuideScreenBounds,
  possibleObstacles: List<GuideScreenBounds>,
  visibleObstacles: List<GuideScreenBounds>,
  clearance: Float,
): GuideJunctionPlan {
  val drawableArea = viewport.copy(bottom = minOf(viewport.bottom, rail.bottom))
  val fullRail = rail.copy(top = drawableArea.top)
  val fitsBesideFullRail = rightmostJunction(sdk, drawableArea, possibleObstacles + fullRail, clearance)
  val reserved = if (fitsBesideFullRail == null) sdk else null
  val protectedRail = if (reserved == null) fullRail else rail.copy(top = maxOf(rail.top, reserved.bottom + clearance))
  val railBounds = protectedRail.takeIf { it.bottom > it.top }
  val liveControls = visibleObstacles + listOfNotNull(railBounds)
  val frame = rightmostJunction(sdk, drawableArea, liveControls, clearance)
    ?: rightmostJunction(sdk, drawableArea, visibleObstacles + listOfNotNull(railBounds?.let {
      GuideScreenBounds(it.left - clearance, it.top - clearance, it.right + clearance, it.bottom + clearance)
    }), 0f)
    ?: fitsBesideFullRail
    ?: sdk
  return GuideJunctionPlan(frame, reserved)
}

private fun rightmostJunction(
  sdk: GuideScreenBounds,
  area: GuideScreenBounds,
  obstacles: List<GuideScreenBounds>,
  clearance: Float,
): GuideScreenBounds? {
  val width = sdk.right - sdk.left
  val height = sdk.bottom - sdk.top
  val rows = mutableListOf(ceil(area.top), sdk.top, floor(area.bottom - height))
  val rightToLeft = obstacles.sortedByDescending { it.left }
  // 안전 영역이나 장애물 경계에서 각 행의 가장 오른쪽 공간을 찾는다.
  for (obstacle in rightToLeft) {
    rows.add(ceil(obstacle.bottom + clearance))
    rows.add(floor(obstacle.top - clearance - height))
  }
  var best: GuideScreenBounds? = null
  for (top in rows) {
    if (top < area.top || top + height > area.bottom) continue
    var right = floor(area.right)
    for (obstacle in rightToLeft) {
      if (top + height + clearance > obstacle.top && top < obstacle.bottom + clearance &&
        right > obstacle.left - clearance && right - width < obstacle.right + clearance) {
        right = floor(obstacle.left - clearance)
      }
    }
    if (right - width < area.left) continue
    val previous = best
    if (previous == null || right > previous.right ||
      (right == previous.right && abs(top - sdk.top) < abs(previous.top - sdk.top))) {
      best = GuideScreenBounds(right - width, top, right, top + height)
    }
  }
  return best
}

internal fun landscapeLaneOffset(
  code: GuideScreenBounds,
  lane: GuideScreenBounds,
  vehicleX: Float,
  left: Float,
  right: Float,
): Float {
  val minimum = ceil(left - lane.left)
  val maximum = floor(right - lane.right)
  val target = vehicleX - code.centerX
  // 차선 전체가 들어갈 수 없으면 사용 가능한 구간의 가운데를 유지한다.
  return if (minimum <= maximum) target.roundToInt().toFloat().coerceIn(minimum, maximum)
    else ((minimum + maximum) / 2f).roundToInt().toFloat()
}

internal data class GuideManeuverPlan(val frame: GuideScreenBounds, val scale: Float)

internal fun landscapeManeuverPlan(
  artwork: GuideScreenBounds,
  viewport: GuideScreenBounds,
  vehicle: GuideScreenBounds,
  rowCenter: Float,
  lane: GuideScreenBounds?,
  cards: List<GuideScreenBounds>,
  clearance: Float,
): GuideManeuverPlan? {
  val area = viewport.copy(right = minOf(viewport.right, vehicle.left - clearance))
  val obstacles = cards + listOfNotNull(lane)
  val scales = floatArrayOf(1f, .86f, .75f)
  // 다음 카드와 같은 행을 우선하며, 공간이 부족하면 화살표와 거리를 같은 비율로 줄인다.
  for (sameRow in listOf(true, false)) {
    for (scale in scales) {
      val width = ceil((artwork.right - artwork.left) * scale)
      val height = ceil((artwork.bottom - artwork.top) * scale)
      val top = (rowCenter - height / 2f).roundToInt().toFloat()
      val row = if (sameRow) area.copy(top = top, bottom = top + height) else area
      if (row.top < area.top || row.bottom > area.bottom || row.right - row.left < width) continue
      val source = GuideScreenBounds(0f, top, width, top + height)
      rightmostJunction(source, row, obstacles, clearance)?.let { return GuideManeuverPlan(it, scale) }
    }
  }
  return null
}

internal class GuideJunctionPicture(private val popup: ViewGroup) {
  val parent: View? get() = popup.parent as? View
  private val horizontal = GuidePictureTranslation(View.TRANSLATION_X)
  private val vertical = GuidePictureTranslation()
  private val depth = GuidePictureTranslation(View.TRANSLATION_Z)
  private val containerSize = GuidePictureLayoutChange()
  private val artworkSize = GuidePictureLayoutChange()
  private val closeMargins = GuidePictureLayoutChange(margins = true)
  private val location = IntArray(2)

  fun minimumArtworkSize(): Int {
    val resources = popup.resources
    val edge = resources.getDimensionPixelSize(NaviResources.dimen.size_0_5)
    return resources.getDimensionPixelSize(NaviResources.dimen.size_60) + 2 * edge
  }

  fun sdkBounds(turn: View, viewport: GuideScreenBounds): GuideScreenBounds? {
    val parent = parent ?: return null
    val params = popup.layoutParams as? ConstraintLayout.LayoutParams ?: return null
    val resources = popup.resources
    // KNSDK의 초기화·밀도 변경과 같은 크기를 숨겨진 상태에서도 계산한다.
    val size = junctionPictureSize(
      (resources.configuration.smallestScreenWidthDp * resources.displayMetrics.density).toInt(),
      resources.getDimensionPixelSize(NaviResources.dimen.size_224),
      resources.getDimensionPixelSize(NaviResources.dimen.size_270),
      resources.getDimensionPixelSize(NaviResources.dimen.size_136),
    )
    val left = if (params.endToEnd == ConstraintLayout.LayoutParams.PARENT_ID &&
      parent.layoutDirection == View.LAYOUT_DIRECTION_RTL) {
      viewport.left + parent.paddingLeft + params.marginEnd
    } else viewport.right - parent.paddingRight -
        (if (params.endToEnd == ConstraintLayout.LayoutParams.PARENT_ID) params.marginEnd else params.rightMargin) - size
    // SDK 상태 바 여백은 그림 컨테이너를 감싸는 첫 자식에 적용된다.
    val topMargin = params.topMargin + (popup.getChildAt(0)?.paddingTop ?: 0)
    val top = viewport.top + topMargin + if (params.topToBottom == turn.id) turn.bottom else parent.paddingTop
    return GuideScreenBounds(left, top, left + size, top + size)
  }

  fun place(bounds: GuideScreenBounds?, size: Int? = null): Boolean {
    if (bounds == null || !popup.isShown || popup.alpha <= 0f) {
      return clear()
    }
    val image = popup.findViewById<ImageView>(NaviResources.id.img_direction_image)
    val card = image?.parent as? View
    // SDK는 교차로 비트맵을 ImageView의 이미지 대신 배경에 넣기도 한다.
    if (image?.isShown != true || image.alpha <= 0f ||
      (image.drawable == null && image.background !is BitmapDrawable) ||
      card == null || card.width <= 0 || card.height <= 0) {
      return clear()
    }
    val resized = if (size == null) restoreSize() else resize(card, size)
    if (resized) return true
    // SDK 지도에서만 앞으로 가져오므로 별도 호스트의 RN 시트는 계속 위에 놓인다.
    (popup.parent as? ViewGroup)?.let { host ->
      val baseline = depth.base(popup)
      val ownZ = popup.elevation + baseline
      var highest = Float.NEGATIVE_INFINITY
      for (index in 0 until host.childCount) {
        val sibling = host.getChildAt(index)
        if (sibling !== popup && sibling.visibility == View.VISIBLE) highest = maxOf(highest, sibling.z)
      }
      depth.apply(popup, if (highest >= ownZ) highest - ownZ + 1f else 0f, baseline)
    }
    // 예약한 위치에 그림과 닫기 버튼의 SDK 컨테이너를 함께 맞춘다.
    card.getLocationOnScreen(location)
    val x = horizontal.base(popup)
    val y = vertical.base(popup)
    horizontal.apply(popup, bounds.left - location[0] + popup.translationX - x, x)
    vertical.apply(popup, bounds.top - location[1] + popup.translationY - y, y)
    return false
  }

  private fun resize(card: View, size: Int): Boolean {
    val container = popup.findViewById<ViewGroup>(NaviResources.id.popup_info_constraint_layout) ?: return false
    val artwork = generateSequence(card) { it.parent as? View }.firstOrNull { it.parent === container } ?: return false
    val close = card.findViewById<View>(NaviResources.id.img_direction_btn_close) ?: return false
    val params = close.layoutParams as? ViewGroup.MarginLayoutParams ?: return false
    val baseline = closeMargins.original(close)
    // SDK 닫기 버튼의 크기는 유지하고 공간이 모자랄 때만 끝 여백을 줄인다.
    val end = minOf(baseline.first, (size - card.paddingStart - card.paddingEnd - params.width).coerceAtLeast(0))
    val bottom = minOf(baseline.second, (size - card.paddingTop - card.paddingBottom - params.height).coerceAtLeast(0))
    return containerSize.apply(container, size, size) or artworkSize.apply(artwork, size, size) or
      closeMargins.apply(close, end, bottom)
  }

  private fun restoreSize(): Boolean = containerSize.clear() or artworkSize.clear() or closeMargins.clear()

  fun clear(): Boolean {
    horizontal.clear()
    vertical.clear()
    depth.clear()
    return restoreSize()
  }
}

private class GuidePictureLayoutChange(private val margins: Boolean = false) {
  private var owner: View? = null
  private var baseline = 0 to 0
  private var last = 0 to 0

  private fun read(view: View): Pair<Int, Int> {
    val params = view.layoutParams
    return if (margins && params is ViewGroup.MarginLayoutParams) params.marginEnd to params.bottomMargin
    else params.width to params.height
  }

  private fun write(view: View, value: Pair<Int, Int>) {
    val params = view.layoutParams
    if (margins && params is ViewGroup.MarginLayoutParams) {
      params.marginEnd = value.first
      params.bottomMargin = value.second
    } else {
      params.width = value.first
      params.height = value.second
    }
    view.layoutParams = params
  }

  fun original(view: View): Pair<Int, Int> {
    val current = read(view)
    return if (owner === view && current == last) baseline else current
  }

  fun apply(view: View, first: Int, second: Int): Boolean {
    val restored = owner !== view && clear()
    val current = read(view)
    val target = first to second
    if (current == target) return restored
    baseline = if (owner === view && current == last) baseline else current
    owner = view
    last = target
    write(view, target)
    return true
  }

  fun clear(): Boolean {
    val view = owner ?: return false
    owner = null
    if (read(view) != last) return false
    write(view, baseline)
    return true
  }
}

// SDK가 다시 설정한 위치는 기준 위치로 사용하고, 마지막에 더한 이동만 회수한다.
internal class GuidePictureTranslation(private val property: Property<View, Float> = View.TRANSLATION_Y) {
  private var owner: View? = null
  private var appliedTranslation: Float = 0f
  private var baseline: Float = 0f

  private fun translation(view: View) = property.get(view)

  private fun translate(view: View, value: Float) {
    property.set(view, value)
  }

  fun base(view: View): Float =
    if (owner === view && translation(view) == appliedTranslation) baseline else translation(view)

  fun apply(view: View, offset: Float, base: Float = base(view)) {
    if (owner !== view) clear()
    if (offset == 0f) {
      if (translation(view) != base) translate(view, base)
      owner = null
      return
    }
    baseline = base
    appliedTranslation = base + offset
    owner = view
    if (translation(view) != appliedTranslation) translate(view, appliedTranslation)
  }

  fun moveBy(view: View, screenDelta: Float) {
    val base = base(view)
    apply(view, translation(view) - base + screenDelta, base)
  }

  fun clear() {
    owner?.takeIf { translation(it) == appliedTranslation }?.let { translate(it, baseline) }
    owner = null
  }
}
