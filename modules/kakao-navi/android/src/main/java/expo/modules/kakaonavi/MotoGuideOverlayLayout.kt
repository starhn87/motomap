package expo.modules.kakaonavi

internal data class GuideBounds(val left: Int, val top: Int, val right: Int, val bottom: Int) {
  val width get() = right - left
  val height get() = bottom - top

  fun overlaps(other: GuideBounds, gap: Int): Boolean =
    left < other.right + gap && right > other.left - gap &&
      top < other.bottom + gap && bottom > other.top - gap
}

internal data class GuideOffset(val x: Int, val y: Int)

internal fun placeAlternativeRouteNotice(
  notice: GuideBounds, mapArea: GuideBounds, signs: List<GuideBounds>, overlays: List<GuideBounds>, gap: Int,
): GuideOffset? {
  if (signs.none { notice.overlaps(it, gap) } && overlays.none { notice.overlaps(it, gap) } &&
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

  val top = freeTop(maxOf(firstTop, notice.top)) ?: freeTop(firstTop) ?: return null
  return GuideOffset(left - notice.left, top - notice.top)
}
