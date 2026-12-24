package expo.modules.kakaonavi

import android.annotation.SuppressLint
import android.content.Context
import android.content.res.ColorStateList
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.RippleDrawable
import android.text.TextUtils
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import com.facebook.react.common.assets.ReactFontManager
import kotlin.math.roundToInt

private const val PAPER = 0xFFFAFAFA.toInt()
private const val INK = 0xFF18181B.toInt()

/** 회전 카드 자리에 놓는 도착 카드. 카드 밖의 터치는 받지 않는다. */
@SuppressLint("ViewConstructor")
internal class GuideArrivalCardView(
  context: Context, onRetry: () -> Unit, onDismiss: () -> Unit,
) : LinearLayout(context) {
  private val title = label(20f, 700).apply {
    maxLines = 1
    ellipsize = TextUtils.TruncateAt.END
  }
  private val address = label(14f, 500).apply {
    maxLines = 1
    ellipsize = TextUtils.TruncateAt.END
    alpha = .72f
  }
  private val record = label(15f, 600)
  private val message = label(15f, 500).apply {
    accessibilityLiveRegion = View.ACCESSIBILITY_LIVE_REGION_POLITE
  }
  private val retry = button("다시 안내", onRetry)
  private val shape = GradientDrawable().apply { cornerRadius = dp(14).toFloat() }

  init {
    orientation = VERTICAL
    background = shape
    elevation = dp(6).toFloat()
    // 카드의 빈 곳을 눌러도 아래 지도가 움직이지 않게 한다.
    isClickable = true
    isFocusable = false
    visibility = GONE
    addView(LinearLayout(context).apply {
      addView(LinearLayout(context).apply {
        orientation = VERTICAL
        setPadding(dp(16), dp(12), 0, 0)
        addView(title)
        for (line in listOf(address, record, message)) {
          addView(line, LayoutParams(LayoutParams.WRAP_CONTENT, LayoutParams.WRAP_CONTENT).apply { topMargin = dp(4) })
        }
      }, LayoutParams(0, LayoutParams.WRAP_CONTENT, 1f))
      addView(CloseButton(context).apply { setOnClickListener { onDismiss() } }, LayoutParams(dp(52), dp(52)))
    })
    addView(LinearLayout(context).apply {
      setPadding(dp(12), dp(10), dp(12), dp(12))
      addView(retry, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.WRAP_CONTENT))
    })
  }

  fun update(content: GuideArrivalContent?, color: Int) {
    val shown = if (content == null) GONE else VISIBLE
    if (visibility != shown) visibility = shown
    if (content == null) return
    shape.setColor(color)
    title.show(content.title)
    address.show(content.address)
    record.show(listOfNotNull(content.distance, content.time).joinToString(" · ").ifEmpty { null })
    if (record.text.isNotEmpty()) record.contentDescription = "주행 ${record.text}"
    message.show(content.message)
    if (retry.isEnabled != content.canRetry) {
      retry.isEnabled = content.canRetry
      retry.alpha = if (content.canRetry) 1f else .45f
    }
  }

  private fun TextView.show(value: String?) {
    val shown = if (value == null) GONE else VISIBLE
    if (visibility != shown) visibility = shown
    if (value != null && !text.contentEquals(value)) text = value
  }

  private fun dp(value: Int) = (resources.displayMetrics.density * value).roundToInt()

  private fun TextView.style(size: Float, weight: Int, color: Int) {
    setTextSize(TypedValue.COMPLEX_UNIT_SP, size)
    setTextColor(color)
    typeface = ReactFontManager.getInstance().getTypeface("Pretendard", weight, false, context.assets)
    includeFontPadding = false
  }

  private fun label(size: Float, weight: Int) = TextView(context).apply { style(size, weight, PAPER) }

  private fun button(text: String, onClick: () -> Unit) = Button(context).apply {
    this.text = text
    style(17f, 700, INK)
    isAllCaps = false
    gravity = Gravity.CENTER
    stateListAnimator = null
    // 장갑을 끼고도 누를 수 있는 높이.
    minHeight = dp(52)
    minimumHeight = dp(52)
    minWidth = 0
    minimumWidth = 0
    setPadding(dp(6), dp(6), dp(6), dp(6))
    val body = GradientDrawable().apply {
      cornerRadius = dp(12).toFloat()
      setColor(PAPER)
    }
    background = RippleDrawable(ColorStateList.valueOf(0x33808080), body, null)
    setOnClickListener { onClick() }
  }

  private class CloseButton(context: Context) : View(context) {
    private val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
      color = PAPER
      style = Paint.Style.STROKE
      strokeCap = Paint.Cap.ROUND
      strokeWidth = 2f * resources.displayMetrics.density
    }

    init {
      contentDescription = "닫기"
      isClickable = true
      isFocusable = true
      background = RippleDrawable(ColorStateList.valueOf(0x33FFFFFF), null, GradientDrawable().apply {
        shape = GradientDrawable.OVAL
        setColor(Color.WHITE)
      })
    }

    override fun getAccessibilityClassName(): CharSequence = Button::class.java.name

    override fun onDraw(canvas: Canvas) {
      super.onDraw(canvas)
      val arm = 7f * resources.displayMetrics.density
      val x = width / 2f
      val y = height / 2f
      canvas.drawLine(x - arm, y - arm, x + arm, y + arm, paint)
      canvas.drawLine(x - arm, y + arm, x + arm, y - arm, paint)
    }
  }
}
