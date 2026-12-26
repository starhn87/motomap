package expo.modules.kakaonavi

import com.kakaomobility.knsdk.common.util.IntPoint
import kotlin.math.abs
import kotlin.math.hypot
import kotlin.math.roundToInt

/** 선택 시트가 JS에 돌려주는 값은 고른 선택지의 순서다. iOS와 같은 약속이다. */
internal const val GUIDE_POI_CANCELLED = -1

internal enum class GuidePoiOption(val label: String, val icon: Int) {
  GOAL("목적지로 설정", R.drawable.moto_guide_poi_goal),
  VIA("경유지로 추가", R.drawable.moto_guide_poi_via),
  REMOVE_VIA("경유지 삭제", R.drawable.moto_guide_via_remove),
}

private const val GUIDE_MAX_VIAS = 3
private const val GUIDE_POI_TEXT_LIMIT = 200

/** 안내 지도에서 누른 기본 POI. 이름 없는 주유소 아이콘은 빈 이름으로 넘겨 JS가 좌표로 찾게 한다. */
internal data class GuidePoiTap(val name: String, val x: Int, val y: Int)

internal fun guidePoiTap(names: Array<out String?>?, x: Float, y: Float): GuidePoiTap? {
  // Int로 바꿀 수 없는 좌표는 반올림할 때 조용히 잘리므로 먼저 거른다.
  if (!x.isFinite() || !y.isFinite() || abs(x) >= Int.MAX_VALUE.toFloat() || abs(y) >= Int.MAX_VALUE.toFloat()) return null
  return GuidePoiTap(names.orEmpty().filterNotNull().joinToString(" ").trim(), x.roundToInt(), y.roundToInt())
}

internal fun guidePoiOptions(canAddVia: Boolean, remainingVias: Int): List<GuidePoiOption> =
  if (canAddVia && remainingVias < GUIDE_MAX_VIAS) listOf(GuidePoiOption.GOAL, GuidePoiOption.VIA) else listOf(GuidePoiOption.GOAL)

// 경로를 만들 때 이름을 모르면 붙이는 번호. 앞의 경유지를 지나면 남은 순서와 어긋난다.
private val numberedVia = Regex("경유지( \\d+)?")

/** 이름을 모르는 경유지는 남은 순서로 부른다. */
internal fun guideViaName(name: String?, index: Int): String =
  name?.trim()?.takeIf { it.isNotEmpty() && !numberedVia.matches(it) } ?: "경유지 ${index + 1}"

/** 누른 핀이 가리키는 남은 경유지의 순서. 이미 지난 경유지면 -1이다. */
internal fun guideViaIndex(x: Int, y: Int, remaining: List<IntPoint>): Int =
  remaining.indexOfFirst { hypot(it.x.toDouble() - x, it.y.toDouble() - y) < 5.0 }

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
