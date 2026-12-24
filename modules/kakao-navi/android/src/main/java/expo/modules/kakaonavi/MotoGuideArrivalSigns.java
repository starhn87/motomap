package expo.modules.kakaonavi;

import com.kakaomobility.knsdk.guidance.knguidance.citsguide.KNGuide_Cits;
import com.kakaomobility.knsdk.guidance.knguidance.safetyguide.KNGuide_Safety;
import com.kakaomobility.knsdk.guidance.knguidance.safetyguide.objects.KNSafety;
import com.kakaomobility.knsdk.guidance.knguidance.safetyguide.objects.KNSafety_Camera;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/**
 * 도착 뒤 화면에 남길 표지. 안내가 끝나도 SDK는 주변 도로의 과속방지턱 같은 주의 표지를 계속 보내므로 제한속도만 남긴다.
 * SDK 1.12.8의 생성자가 Kotlin에서는 internal로 막혀 Java로 둔다.
 */
final class MotoGuideArrivalSigns {
  private MotoGuideArrivalSigns() {}

  /** 주차 단속 같은 카메라에도 제한속도가 붙어 오므로 종류까지 본다. */
  static boolean isSpeedLimit(String code, int limit) {
    return limit > 0 && code.contains("SpeedViolation");
  }

  static List<KNSafety> speedLimits(List<? extends KNSafety> safeties) {
    List<KNSafety> result = new ArrayList<>();
    if (safeties != null) for (KNSafety safety : safeties) {
      if (safety instanceof KNSafety_Camera
        && isSpeedLimit(safety.getCode().name(), ((KNSafety_Camera) safety).getSpeedLimit())) result.add(safety);
    }
    return result;
  }

  static KNGuide_Safety safetyGuide(List<? extends KNSafety> safeties) {
    return new KNGuide_Safety(speedLimits(safeties));
  }

  static KNGuide_Cits noSignals() {
    return new KNGuide_Cits(Collections.emptyList());
  }
}
