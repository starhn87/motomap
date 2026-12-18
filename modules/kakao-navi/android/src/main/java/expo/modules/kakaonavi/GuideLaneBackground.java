package expo.modules.kakaonavi;

import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.Rect;
import android.graphics.drawable.ColorDrawable;
import android.graphics.drawable.Drawable;
import android.view.View;

public final class GuideLaneBackground extends ColorDrawable {
  GuideLaneBackground(int color) {
    super(color);
  }

  public static void drawPath(Canvas canvas, Path path, Paint paint, View lane) {
    if (!(lane.getBackground() instanceof GuideLaneBackground)) {
      canvas.drawPath(path, paint);
    }
  }

  public static void drawRect(Canvas canvas, Rect rect, Paint paint, View lane) {
    if (!(lane.getBackground() instanceof GuideLaneBackground)) {
      canvas.drawRect(rect, paint);
    }
  }

  public static void drawEdge(Drawable edge, Canvas canvas, View lane) {
    if (!(lane.getBackground() instanceof GuideLaneBackground)) {
      edge.draw(canvas);
    }
  }
}
