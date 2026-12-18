package expo.modules.kakaonavi

import android.view.View

internal data class GuideScreenBounds(val left: Float, val top: Float, val right: Float, val bottom: Float) {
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

// SDK가 다시 설정한 위치는 기준 위치로 사용하고, 마지막에 더한 이동만 회수한다.
internal class GuidePictureTranslation {
  private var owner: View? = null
  private var appliedTranslation: Float = 0f
  private var baseline: Float = 0f

  fun base(view: View): Float =
    if (owner === view && view.translationY == appliedTranslation) baseline else view.translationY

  fun apply(view: View, offset: Float, base: Float = base(view)) {
    if (owner !== view) clear()
    if (offset == 0f) {
      if (view.translationY != base) view.translationY = base
      owner = null
      return
    }
    baseline = base
    appliedTranslation = base + offset
    owner = view
    if (view.translationY != appliedTranslation) view.translationY = appliedTranslation
  }

  fun clear() {
    owner?.takeIf { it.translationY == appliedTranslation }?.let { it.translationY = baseline }
    owner = null
  }
}
