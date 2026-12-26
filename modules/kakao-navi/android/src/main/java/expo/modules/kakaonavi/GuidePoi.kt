package expo.modules.kakaonavi

import kotlin.math.abs
import kotlin.math.roundToInt

/** 선택 시트가 JS에 돌려주는 값. iOS와 같은 약속이다. */
internal const val GUIDE_POI_CANCELLED = -1
internal const val GUIDE_POI_GOAL = 0
internal const val GUIDE_POI_VIA = 1

private const val GUIDE_MAX_VIAS = 3
private const val GUIDE_POI_TEXT_LIMIT = 200

/** 안내 지도에서 누른 기본 POI. 이름 없는 주유소 아이콘은 빈 이름으로 넘겨 JS가 좌표로 찾게 한다. */
internal data class GuidePoiTap(val name: String, val x: Int, val y: Int)

internal fun guidePoiTap(names: Array<out String?>?, x: Float, y: Float): GuidePoiTap? {
  // Int로 바꿀 수 없는 좌표는 반올림할 때 조용히 잘리므로 먼저 거른다.
  if (!x.isFinite() || !y.isFinite() || abs(x) >= Int.MAX_VALUE.toFloat() || abs(y) >= Int.MAX_VALUE.toFloat()) return null
  return GuidePoiTap(names.orEmpty().filterNotNull().joinToString(" ").trim(), x.roundToInt(), y.roundToInt())
}

internal fun guidePoiChoices(canAddVia: Boolean, remainingVias: Int): List<Int> =
  if (canAddVia && remainingVias < GUIDE_MAX_VIAS) listOf(GUIDE_POI_GOAL, GUIDE_POI_VIA) else listOf(GUIDE_POI_GOAL)

internal fun guidePoiText(text: String?): String? = text?.takeIf { it.isNotBlank() }?.take(GUIDE_POI_TEXT_LIMIT)

/** 닫히는 길이 여러 갈래여도 답은 한 번만, 반드시 보낸다. */
internal class GuidePoiAnswer(private val send: (Int) -> Unit) {
  private var chosen = GUIDE_POI_CANCELLED
  private var sent = false
  var closing = false
    private set

  /** 처음 닫는 요청만 받는다. */
  fun close(choice: Int): Boolean {
    if (closing) return false
    closing = true
    chosen = choice
    return true
  }

  /** 닫는 움직임이 끝났다. */
  fun finish() = answer(chosen)

  /** 안내나 화면이 먼저 끝나면 고른 값이 있어도 취소로 답한다. */
  fun cancel() = answer(GUIDE_POI_CANCELLED)

  private fun answer(choice: Int) {
    closing = true
    if (sent) return
    sent = true
    send(choice)
  }
}
