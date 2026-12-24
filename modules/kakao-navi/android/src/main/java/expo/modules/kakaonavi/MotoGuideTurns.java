package expo.modules.kakaonavi;

import com.kakaomobility.knsdk.guidance.knguidance.routeguide.KNGuide_Route;
import com.kakaomobility.knsdk.guidance.knguidance.routeguide.objects.KNDirection;
import com.kakaomobility.knsdk.ui.utils.DriveUtilsKt;
import kotlin.Pair;

/** Kotlin에서는 internal로 막힌 SDK 1.12.8의 회전 지시 생성과 거리 표시 형식을 쓴다. */
final class MotoGuideTurns {
  private MotoGuideTurns() {}

  /** 경로에서 찾은 회전으로 지시를 만든다. 차로와 도로 정보는 SDK의 현재 지시(base)에서 가져온다. */
  static KNGuide_Route guide(KNDirection turn, KNDirection next, KNGuide_Route base) {
    if (base == null) return new KNGuide_Route(turn, next, null, null, null, null, null, null, null, null);
    return new KNGuide_Route(turn, next, null, base.getLane(), base.getSafetyZones(), base.getHipassInfo(),
      base.getHwInfo(), base.getMultiRouteInfo(), base.getRoadEvents(), base.getBusLane());
  }

  /** SDK 회전 카드와 같은 반올림과 단위. */
  static Pair<String, String> distance(int meters) {
    return DriveUtilsKt.getRemainDist(DriveUtilsKt.roundOfDist(meters));
  }
}
