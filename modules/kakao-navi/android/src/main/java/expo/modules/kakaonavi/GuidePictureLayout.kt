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

internal data class GuidePictureSize(val width: Int, val height: Int)

internal data class GuideJunctionPlan(
  val frame: GuideScreenBounds,
  val railObstruction: GuideScreenBounds? = null,
  val artworkSize: GuidePictureSize? = null,
)

// 배치 자체가 없으면 SDK 표시를 유지한다. 배치 결과의 빈 계획만 공간 부족을 뜻한다.
internal data class GuideJunctionPlacement(
  val plan: GuideJunctionPlan?,
  val railObstruction: GuideScreenBounds? = plan?.railObstruction,
)

internal fun placePortraitJunctionBesideRail(
  preferred: GuideScreenBounds,
  viewport: GuideScreenBounds,
  rail: GuideScreenBounds?,
  controls: List<GuideScreenBounds>,
  clearance: Float,
  minimum: GuidePictureSize,
): GuideJunctionPlan? {
  fun overlaps(other: GuideScreenBounds) =
    preferred.intersectsRow(other) && preferred.left < other.right && preferred.right > other.left

  // 정상 위치에 들어가는 그림은 이동시키지 않는다.
  if (rail?.let(::overlaps) != true && controls.none(::overlaps)) return GuideJunctionPlan(preferred)
  return landscapeJunctionPicture(preferred, viewport, rail, controls, clearance, minimum)
}

internal fun landscapeJunctionPicture(
  sdk: GuideScreenBounds,
  viewport: GuideScreenBounds,
  rail: GuideScreenBounds?,
  visibleObstacles: List<GuideScreenBounds>,
  clearance: Float,
  minimum: GuidePictureSize,
): GuideJunctionPlan? {
  // 그림은 막대 프레임만 피하므로 막대 위아래의 빈 높이도 사용할 수 있다.
  val obstacles = visibleObstacles + listOfNotNull(rail)
  rightmostJunction(sdk, viewport, obstacles, clearance)?.let { return GuideJunctionPlan(it) }

  val width = (sdk.right - sdk.left).toInt()
  val height = (sdk.bottom - sdk.top).toInt()
  if (width < minimum.width || height < minimum.height) return null
  val longEdge = maxOf(width, height)
  var low = ceil(maxOf(minimum.width.toFloat() / width, minimum.height.toFloat() / height) * longEdge).toInt()
  var high = longEdge - 1
  var best: GuideJunctionPlan? = null
  // 같은 종횡비에서 작은 그림이 들어가면 그보다 큰 그림까지의 경계를 탐색할 수 있다.
  while (low <= high) {
    val edge = (low + high) / 2
    val size = GuidePictureSize(
      (width.toFloat() * edge / longEdge).roundToInt(),
      (height.toFloat() * edge / longEdge).roundToInt(),
    )
    val source = sdk.copy(right = sdk.left + size.width, bottom = sdk.top + size.height)
    val frame = rightmostJunction(source, viewport, obstacles, clearance)
    if (frame == null) {
      high = edge - 1
    } else {
      best = GuideJunctionPlan(frame, artworkSize = size)
      low = edge + 1
    }
  }
  return best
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
  private val opacity = GuidePictureTranslation(View.ALPHA)
  private val containerSize = GuidePictureLayoutChange()
  private val artworkSize = GuidePictureLayoutChange()
  private val closeMargins = GuidePictureLayoutChange(margins = true)
  private val location = IntArray(2)

  private val container: ViewGroup?
    get() = popup.findViewById(NaviResources.id.popup_info_constraint_layout)

  fun minimumArtworkSize(): GuidePictureSize {
    val resources = popup.resources
    val close = popup.findViewById<View>(NaviResources.id.img_direction_btn_close)
    val card = close?.parent as? View
    val edge = resources.getDimensionPixelSize(NaviResources.dimen.size_0_5) * 2
    val width = close?.layoutParams?.width?.takeIf { it > 0 } ?: resources.getDimensionPixelSize(NaviResources.dimen.size_60)
    val height = close?.layoutParams?.height?.takeIf { it > 0 } ?: resources.getDimensionPixelSize(NaviResources.dimen.size_40)
    return GuidePictureSize(width + (card?.let { it.paddingLeft + it.paddingRight } ?: edge),
      height + (card?.let { it.paddingTop + it.paddingBottom } ?: edge))
  }

  fun sdkBounds(turn: View, viewport: GuideScreenBounds, landscape: Boolean): GuideScreenBounds? {
    val parent = parent ?: return null
    val params = popup.layoutParams as? ConstraintLayout.LayoutParams ?: return null
    val resources = popup.resources
    // 세로 예약은 숨겨진 그림의 SDK 초기화 규칙을 사용한다.
    val predicted = junctionPictureSize(
      (resources.configuration.smallestScreenWidthDp * resources.displayMetrics.density).toInt(),
      resources.getDimensionPixelSize(NaviResources.dimen.size_224),
      resources.getDimensionPixelSize(NaviResources.dimen.size_270),
      resources.getDimensionPixelSize(NaviResources.dimen.size_136),
    )
    val original = container?.takeIf { landscape }?.let(containerSize::original)
    val width = original?.first?.takeIf { it > 0 } ?: predicted
    val height = original?.second?.takeIf { it > 0 } ?: predicted
    val left = if (params.endToEnd == ConstraintLayout.LayoutParams.PARENT_ID &&
      parent.layoutDirection == View.LAYOUT_DIRECTION_RTL) {
      viewport.left + parent.paddingLeft + params.marginEnd
    } else viewport.right - parent.paddingRight -
        (if (params.endToEnd == ConstraintLayout.LayoutParams.PARENT_ID) params.marginEnd else params.rightMargin) - width
    // SDK 상태 바 여백은 그림 컨테이너를 감싸는 첫 자식에 적용된다.
    val topMargin = params.topMargin + (popup.getChildAt(0)?.paddingTop ?: 0)
    val top = viewport.top + topMargin + if (params.topToBottom == turn.id) turn.bottom else parent.paddingTop
    return GuideScreenBounds(left, top, left + width, top + height)
  }

  private fun visibleImage(): ImageView? =
    popup.findViewById<ImageView>(NaviResources.id.img_direction_image)?.takeIf {
      popup.isShown && opacity.base(popup) > 0f && it.isShown && it.alpha > 0f &&
        (it.drawable != null || it.background is BitmapDrawable)
    }

  fun isShowingArtwork() = visibleImage() != null

  fun place(placement: GuideJunctionPlacement?): Boolean {
    val card = visibleImage()?.parent as? View ?: return clear()
    val plan = placement?.plan
    if (plan == null) {
      if (placement == null) return clear()
      opacity.apply(popup, -opacity.base(popup))
      // 그릴 공간이 없는 그림의 닫기 버튼도 지도 터치를 가로채지 않게 한다.
      horizontal.apply(popup, ((parent?.width ?: 0) + popup.width).toFloat())
      return false
    }
    if (card.width <= 0 || card.height <= 0) return false
    opacity.clear()
    val bounds = plan.frame
    val resized = plan.artworkSize?.let { resize(card, it) } ?: restoreSize()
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

  private fun resize(card: View, size: GuidePictureSize): Boolean {
    val container = container ?: return false
    val artwork = generateSequence(card) { it.parent as? View }.firstOrNull { it.parent === container } ?: return false
    val close = card.findViewById<View>(NaviResources.id.img_direction_btn_close) ?: return false
    val params = close.layoutParams as? ViewGroup.MarginLayoutParams ?: return false
    val baseline = closeMargins.original(close)
    // SDK 닫기 버튼의 크기는 유지하고 공간이 모자랄 때만 끝 여백을 줄인다.
    val end = minOf(baseline.first, (size.width - card.paddingStart - card.paddingEnd - params.width).coerceAtLeast(0))
    val bottom = minOf(baseline.second, (size.height - card.paddingTop - card.paddingBottom - params.height).coerceAtLeast(0))
    return containerSize.apply(container, size.width, size.height) or artworkSize.apply(artwork, size.width, size.height) or
      closeMargins.apply(close, end, bottom)
  }

  private fun restoreSize(): Boolean = containerSize.clear() or artworkSize.clear() or closeMargins.clear()

  fun clear(): Boolean {
    horizontal.clear()
    vertical.clear()
    depth.clear()
    opacity.clear()
    return restoreSize()
  }
}

internal class GuidePictureLayoutChange(private val margins: Boolean = false) {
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

/** SDK가 오른쪽 위 끝에 붙이는 신호등과 주차장 층 버튼. 앱의 막대, 검색·주유 버튼, 속도 표지를 피해 옮긴다. */
internal class GuideTopRightView(private val view: View) {
  private val horizontal = GuidePictureTranslation(View.TRANSLATION_X)
  private val vertical = GuidePictureTranslation()
  private val location = IntArray(2)

  fun place(rail: GuideScreenBounds, slot: GuideScreenBounds, controls: List<GuideScreenBounds>, clearance: Float) {
    if (!view.isShown || view.width <= 0 || view.height <= 0) {
      horizontal.clear()
      vertical.clear()
      return
    }
    view.getLocationOnScreen(location)
    val x = location[0] - view.translationX + horizontal.base(view)
    val y = location[1] - view.translationY + vertical.base(view)
    val sdk = GuideScreenBounds(x, y, x + view.width, y + view.height)
    val frame = topRightFrame(sdk, rail, slot, controls, clearance)
    horizontal.moveBy(view, frame.left - location[0])
    vertical.moveBy(view, frame.top - location[1])
  }
}

/** 크기를 지키며 막대 왼쪽에서 [controls]를 피한 가장 오른쪽 자리. 없으면 SDK 자리에 둔다. */
internal fun topRightFrame(
  sdk: GuideScreenBounds,
  rail: GuideScreenBounds,
  slot: GuideScreenBounds,
  controls: List<GuideScreenBounds>,
  clearance: Float,
): GuideScreenBounds = landscapeJunctionPicture(sdk, GuideScreenBounds(0f, slot.top, rail.right, slot.bottom), rail, controls, clearance,
  GuidePictureSize((sdk.right - sdk.left).toInt(), (sdk.bottom - sdk.top).toInt()))?.frame ?: sdk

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
