package expo.modules.kakaonavi

import android.view.View
import android.view.ViewGroup
import android.widget.ImageView
import androidx.constraintlayout.widget.ConstraintLayout
import com.kakaomobility.knsdk.R as NaviResources
import kotlin.math.ceil
import kotlin.math.floor

internal data class GuideScreenBounds(val left: Float, val top: Float, val right: Float, val bottom: Float) {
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

internal fun junctionPicturePlacement(
  sdk: GuideScreenBounds,
  rail: GuideScreenBounds,
  fuel: GuideFuelButtonBounds?,
  landscapeObstacles: List<GuideScreenBounds>,
  safeLeft: Float,
  clearance: Float,
): GuideScreenBounds {
  if (fuel != null) {
    val offset = ceil(pictureOffsetBelowFuel(sdk, fuel, clearance))
    if (offset > 0f && sdk.bottom + offset <= fuel.pictureBottomLimit) return sdk.offset(0f, offset)
  }
  if (landscapeObstacles.isEmpty() || sdk.right <= rail.left || sdk.left >= rail.right || sdk.bottom > rail.bottom) return sdk

  val width = sdk.right - sdk.left
  var right = rail.left - clearance
  for (obstacle in landscapeObstacles.sortedByDescending { it.left }) {
    if (sdk.bottom + clearance > obstacle.top && sdk.top < obstacle.bottom + clearance &&
      right > obstacle.left - clearance && right - width < obstacle.right + clearance) {
      right = obstacle.left - clearance
    }
  }
  val targetRight = floor(right)
  return if (targetRight - width >= safeLeft) sdk.offset(targetRight - sdk.right, 0f) else sdk
}

internal class GuideJunctionPicture(private val popup: ViewGroup) {
  val parent: View? get() = popup.parent as? View
  private val horizontal = GuidePictureTranslation(horizontal = true)
  private val vertical = GuidePictureTranslation()
  private val location = IntArray(2)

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

  fun place(bounds: GuideScreenBounds?) {
    if (bounds == null || !popup.isShown || popup.alpha <= 0f) {
      clear()
      return
    }
    val image = popup.findViewById<ImageView>(NaviResources.id.img_direction_image)
    val card = image?.parent as? View
    if (image?.isShown != true || image.alpha <= 0f || image.drawable == null ||
      card == null || card.width <= 0 || card.height <= 0) {
      clear()
      return
    }
    // 예약한 위치에 그림과 닫기 버튼의 SDK 컨테이너를 함께 맞춘다.
    card.getLocationOnScreen(location)
    val x = horizontal.base(popup)
    val y = vertical.base(popup)
    horizontal.apply(popup, bounds.left - location[0] + popup.translationX - x, x)
    vertical.apply(popup, bounds.top - location[1] + popup.translationY - y, y)
  }

  fun clear() {
    horizontal.clear()
    vertical.clear()
  }
}

// SDK가 다시 설정한 위치는 기준 위치로 사용하고, 마지막에 더한 이동만 회수한다.
internal class GuidePictureTranslation(private val horizontal: Boolean = false) {
  private var owner: View? = null
  private var appliedTranslation: Float = 0f
  private var baseline: Float = 0f

  private fun translation(view: View) = if (horizontal) view.translationX else view.translationY

  private fun translate(view: View, value: Float) {
    if (horizontal) view.translationX = value else view.translationY = value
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

  fun clear() {
    owner?.takeIf { translation(it) == appliedTranslation }?.let { translate(it, baseline) }
    owner = null
  }
}
