package expo.modules.kakaonavi

import kotlin.math.roundToInt

internal data class GuideBounds(val left: Int, val top: Int, val right: Int, val bottom: Int) {
  val width get() = right - left
  val height get() = bottom - top

  fun overlaps(other: GuideBounds, gap: Int): Boolean =
    left < other.right + gap && right > other.left - gap &&
      top < other.bottom + gap && bottom > other.top - gap
}

internal data class GuideOffset(val x: Int, val y: Int)

internal fun alternativeRouteNoticeBounds(
  map: GuideBounds, projectedX: Float, projectedY: Float, offset: GuideOffset,
  width: Int, height: Int,
): GuideBounds {
  // SDK 마커의 앵커는 이미지 아래쪽 가운데이며 양수 오프셋은 화면 오른쪽·아래로 향한다.
  val left = (map.left + projectedX + offset.x - width / 2f).roundToInt()
  val bottom = (map.top + projectedY + offset.y).roundToInt()
  return GuideBounds(left, bottom - height, left + width, bottom)
}

internal fun placeAlternativeRouteNotice(
  notice: GuideBounds, mapArea: GuideBounds, signs: List<GuideBounds>, overlays: List<GuideBounds>, gap: Int,
  alignBelowSigns: Boolean = false,
): GuideOffset? {
  if (!alignBelowSigns && signs.none { notice.overlaps(it, gap) } && overlays.none { notice.overlaps(it, gap) } &&
    notice.bottom <= mapArea.bottom - gap) return GuideOffset(0, 0)

  val left = mapArea.left + gap
  val right = left + notice.width
  val firstTop = maxOf(mapArea.top, signs.maxOfOrNull { it.bottom } ?: mapArea.top) + gap
  val lastTop = mapArea.bottom - gap - notice.height
  if (right > mapArea.right - gap || firstTop > lastTop) return null

  val blockers = overlays.filter { left < it.right + gap && right > it.left - gap }.sortedBy { it.top }
  fun freeTop(start: Int): Int? {
    var top = start
    for (blocker in blockers) {
      if (top + notice.height + gap > blocker.top && top < blocker.bottom + gap) {
        top = blocker.bottom + gap
      }
    }
    return top.takeIf { it <= lastTop }
  }

  val preferredTop = if (alignBelowSigns) firstTop else maxOf(firstTop, notice.top)
  val top = freeTop(preferredTop) ?: freeTop(firstTop) ?: return null
  return GuideOffset(left - notice.left, top - notice.top)
}
