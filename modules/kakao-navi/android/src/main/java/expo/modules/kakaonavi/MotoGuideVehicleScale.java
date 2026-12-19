package expo.modules.kakaonavi;

import androidx.annotation.Nullable;
import com.kakaomobility.knsdk.map.uicustomsupport.renewal.KNMapUserLocation;

final class MotoGuideVehicleScale {
  private static final float LANDSCAPE_MULTIPLIER = 60f / 56f;

  @Nullable private KNMapUserLocation landscapeVehicle;
  private float portraitScale = 1f;

  void update(@Nullable KNMapUserLocation vehicle) {
    // KNSDK 1.12.8은 공개 이미지 설정의 크기를 고정한다. 자차 렌더러의 배율에 직접 연결한다.
    if (vehicle != landscapeVehicle) {
      if (landscapeVehicle != null) {
        landscapeVehicle.setScale$app_knsdk_publicKnsdk_uiRelease(portraitScale);
      }
      landscapeVehicle = vehicle;
      if (vehicle != null) portraitScale = vehicle.getScale$app_knsdk_publicKnsdk_uiRelease();
    }
    if (vehicle != null && vehicle.getScale$app_knsdk_publicKnsdk_uiRelease() != scale()) {
      vehicle.setScale$app_knsdk_publicKnsdk_uiRelease(scale());
    }
  }

  float scale() {
    return landscapeVehicle == null ? 1f : portraitScale * LANDSCAPE_MULTIPLIER;
  }
}
