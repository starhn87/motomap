package expo.modules.kakaonavi;

import android.view.View;
import com.kakaomobility.knsdk.R;
import com.kakaomobility.knsdk.ui.component.KNComponentInfoType;
import com.kakaomobility.knsdk.ui.component.KNComponentInfoView;
import com.kakaomobility.knsdk.ui.view.KNCustomToastView;

final class MotoGuideSdkNotices {
  static boolean isWeakGps(View view) {
    return view instanceof KNComponentInfoView
        && ((KNComponentInfoView) view).getInfoType() == KNComponentInfoType.GPSFail;
  }

  static boolean showToastIfIdle(View view, String message) {
    if (!(view instanceof KNCustomToastView)) return false;
    View bubble = view.findViewById(R.id.custom_toast_bg_layout);
    if (bubble == null || bubble.getVisibility() == View.VISIBLE) return false;
    // SDK 1.12.8에서 버스전용차로 안내에 쓰는 자동 닫힘 토스트.
    KNCustomToastView.b((KNCustomToastView) view, message);
    return true;
  }
}
