package expo.modules.kakaonavi;

import android.view.View;
import android.widget.TextView;
import com.kakaomobility.knsdk.R;
import com.kakaomobility.knsdk.ui.component.KNComponentInfoType;
import com.kakaomobility.knsdk.ui.component.KNComponentInfoView;
import java.util.function.Predicate;

/** SDK가 지도 위에 띄우는 상태 배너와 토스트의 문구를 읽어 하단 바의 토스트로 옮긴다. */
final class MotoGuideSdkNotices {
  private KNComponentInfoType shownType = KNComponentInfoType.None;
  private String pendingMessage;
  private boolean toastShown;

  /** [show]는 문구를 띄웠으면 true, 지금 띄울 수 없으면 false를 준다. */
  void update(View view, View toast, Predicate<String> show) {
    if (view instanceof KNComponentInfoView) {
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
    }
    if (toast != null) readToast(toast);
    showPending(show);
  }

  /** 버스전용차로 안내처럼 SDK가 직접 띄우는 토스트. 숨기면 SDK가 닫을 때를 놓치므로 투명하게만 둔다. */
  private void readToast(View toast) {
    if (toast.getAlpha() != 0f) toast.setAlpha(0f);
    View bubble = toast.findViewById(R.id.custom_toast_bg_layout);
    TextView label = toast.findViewById(R.id.custom_toast_txt);
    captureToast(bubble != null && bubble.getVisibility() == View.VISIBLE, label == null ? null : label.getText().toString());
  }

  void captureToast(boolean shown, String message) {
    // 기다리는 상태 문구가 있으면 그 문구가 먼저다.
    if (shown && !toastShown && pendingMessage == null) pendingMessage = clean(message);
    toastShown = shown;
  }

  void capture(KNComponentInfoType type, String message) {
    if (type == shownType) return;
    shownType = type;
    // 경로 확인 중에는 새로고침 아이콘만 돌린다. 결과 문구는 그대로 보여준다.
    pendingMessage = type == KNComponentInfoType.DynamicDetecting ? null : clean(message);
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

  private static String clean(String message) {
    return message == null ? null : message.replace('\n', ' ').trim();
  }
}
