package expo.modules.kakaonavi;

import android.view.View;
import android.widget.TextView;
import com.kakaomobility.knsdk.R;
import com.kakaomobility.knsdk.ui.component.KNComponentInfoType;
import com.kakaomobility.knsdk.ui.component.KNComponentInfoView;
import com.kakaomobility.knsdk.ui.view.KNCustomToastView;
import java.util.function.Predicate;

final class MotoGuideSdkNotices {
  private KNComponentInfoType shownType = KNComponentInfoType.None;
  private String pendingMessage;

  void update(View view, View toast, boolean canShowToast) {
    if (!(view instanceof KNComponentInfoView)) return;
    KNComponentInfoType type = ((KNComponentInfoView) view).getInfoType();
    if (type == KNComponentInfoType.None) reset();

    if (view.getVisibility() == View.VISIBLE) {
      view.setVisibility(View.GONE);
      if (type != shownType) {
        // SDK가 준비한 문구를 그대로 사용해 새 종류나 언어도 같은 위치에서 표시한다.
        TextView label = view.findViewById(R.id.info_msg_text);
        capture(type, label == null ? null : label.getText().toString());
      }
    }
    if (canShowToast && pendingMessage != null) showPending(message -> showToastIfIdle(toast, message));
  }

  void capture(KNComponentInfoType type, String message) {
    if (type == shownType) return;
    shownType = type;
    // 경로 확인 중에는 새로고침 아이콘만 돌린다. 결과 문구는 그대로 보여준다.
    pendingMessage = message == null || type == KNComponentInfoType.DynamicDetecting ? null : message.replace('\n', ' ').trim();
  }

  void showPending(Predicate<String> show) {
    if (pendingMessage != null && !pendingMessage.isEmpty() && show.test(pendingMessage)) {
      pendingMessage = null;
    }
  }

  void reset() {
    shownType = KNComponentInfoType.None;
    pendingMessage = null;
  }

  private static boolean showToastIfIdle(View view, String message) {
    if (!(view instanceof KNCustomToastView)) return false;
    View bubble = view.findViewById(R.id.custom_toast_bg_layout);
    if (bubble == null || bubble.getVisibility() == View.VISIBLE) return false;
    // SDK 1.12.8에서 버스전용차로 안내에 쓰는 자동 닫힘 토스트.
    KNCustomToastView.b((KNCustomToastView) view, message);
    return true;
  }
}
