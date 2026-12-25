package expo.modules.kakaonavi

import android.annotation.SuppressLint
import android.content.Context
import android.content.res.ColorStateList
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.InsetDrawable
import android.graphics.drawable.RippleDrawable
import android.text.Layout
import android.text.TextPaint
import android.text.TextUtils
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.widget.Button
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import androidx.core.widget.TextViewCompat
import com.facebook.react.common.assets.ReactFontManager
import kotlin.math.ceil
import kotlin.math.roundToInt

/** 하단 메뉴 시트와 같은 주간·야간 색. */
private enum class Tone(val sheet: Int, val ink: Int, val muted: Int, val button: Int) {
  DAY(0xFFFFFFFF.toInt(), 0xFF18181B.toInt(), 0xFF71717A.toInt(), 0xFFF4F4F5.toInt()),
  NIGHT(0xFF0A0A0A.toInt(), 0xFFFAFAFA.toInt(), 0xFFA1A1AA.toInt(), 0xFF27272A.toInt()),
}

private const val RETRY_INSET_DP = 2

/** 회전 카드 자리에 놓는 도착 카드. 카드 밖의 터치는 받지 않는다. */
@SuppressLint("ViewConstructor")
internal class GuideArrivalCardView(
  context: Context, onRetry: () -> Unit, onDismiss: () -> Unit,
) : FrameLayout(context) {
  private val title = label(21, 28, 700).wrapped()
  private val address = label(15, 20, 500).wrapped()
  private val distance = metric(R.drawable.moto_guide_driven_distance)
  private val time = metric(R.drawable.moto_guide_driven_time)
  private val metrics = LinearLayout(context).apply {
    gravity = Gravity.CENTER
    addView(distance)
    addView(time, LinearLayout.LayoutParams(-2, -2).apply { marginStart = dp(16) })
  }
  private val message = label(16, 22, 500).apply {
    accessibilityLiveRegion = View.ACCESSIBILITY_LIVE_REGION_POLITE
  }
  private val retryShape = GradientDrawable().apply { cornerRadius = dp(12).toFloat() }
  private val retry = Button(context).apply {
    text = "다시 안내"
    style(18, 24, 700)
    isAllCaps = false
    gravity = Gravity.CENTER
    stateListAnimator = null
    // 누르는 영역은 48dp이고, 보이는 버튼은 위아래로 2dp씩 작다.
    minHeight = dp(48)
    minimumHeight = dp(48)
    background = RippleDrawable(ColorStateList.valueOf(0x33808080),
      InsetDrawable(retryShape, 0, dp(RETRY_INSET_DP), 0, dp(RETRY_INSET_DP)), null)
    // 배경이 여백을 바꾸므로 배경 다음에 정한다.
    setPadding(dp(8), dp(8), dp(8), dp(8))
    setOnClickListener { onRetry() }
  }
  private val close = CloseButton(context).apply { setOnClickListener { onDismiss() } }
  private val shape = GradientDrawable().apply { cornerRadius = dp(14).toFloat() }
  private var tone: Tone? = null

  init {
    background = shape
    elevation = dp(6).toFloat()
    // 카드의 빈 곳을 눌러도 아래 지도가 움직이지 않게 한다.
    isClickable = true
    isFocusable = false
    visibility = GONE
    addView(LinearLayout(context).apply {
      orientation = LinearLayout.VERTICAL
      setPadding(dp(16), dp(18), dp(16), dp(16 - RETRY_INSET_DP))
      // 닫기 버튼과 겹치지 않으면서 카드 가운데에 오도록 양쪽을 똑같이 비운다.
      addRow(title, top = 0, side = 40)
      addRow(address, top = 6, side = 40)
      addRow(metrics, top = 12)
      addRow(message, top = 10)
      addRow(retry, top = 16 - RETRY_INSET_DP)
    }, LayoutParams(-1, -2))
    addView(close, LayoutParams(dp(52), dp(52), Gravity.TOP or Gravity.END))
  }

  override fun onMeasure(widthMeasureSpec: Int, heightMeasureSpec: Int) {
    fitMetrics(MeasureSpec.getSize(widthMeasureSpec) - dp(32))
    super.onMeasure(widthMeasureSpec, heightMeasureSpec)
  }

  /** 좁은 카드에서 거리와 시간이 한 줄에 들어가지 않으면 뒤가 잘리므로 둘을 같은 비율로 줄인다. */
  private fun fitMetrics(available: Int) {
    val shown = listOf(distance, time).filter { it.visibility == VISIBLE }
    if (shown.isEmpty() || available <= 0) return
    val fixed = shown.sumOf { it.compoundPaddingLeft + it.compoundPaddingRight } + if (shown.size > 1) dp(16) else 0
    // 글자 폭은 크기에 정확히 비례하지 않아, 비율로 계산하지 않고 실제 폭을 재면서 줄인다.
    fun width(size: Float) = fixed + shown.sumOf {
      ceil(Layout.getDesiredWidth(it.text, TextPaint(it.paint).apply { textSize = size })).toInt() + 1
    }
    var fitted = textSize(18, 24)
    while (fitted > dp(8) && width(fitted) > available) fitted -= 1f
    shown.forEach { if (it.textSize != fitted) it.setTextSize(TypedValue.COMPLEX_UNIT_PX, fitted) }
  }

  fun update(content: GuideArrivalContent?, night: Boolean) {
    show(content != null)
    if (content == null) return
    paint(if (night) Tone.NIGHT else Tone.DAY)
    title.show(content.title)
    address.show(content.address)
    distance.show(content.distance, "주행 거리")
    time.show(content.time, "주행 시간")
    metrics.show(content.distance != null || content.time != null)
    message.show(content.message)
    if (retry.isEnabled != content.canRetry) {
      retry.isEnabled = content.canRetry
      retry.alpha = if (content.canRetry) 1f else .45f
    }
  }

  private fun paint(next: Tone) {
    if (tone == next) return
    tone = next
    shape.setColor(next.sheet)
    retryShape.setColor(next.button)
    for (view in listOf(title, distance, time, message, retry)) view.setTextColor(next.ink)
    address.setTextColor(next.muted)
    for (view in listOf(distance, time)) {
      TextViewCompat.setCompoundDrawableTintList(view, ColorStateList.valueOf(next.muted))
    }
    close.setColor(next.muted)
  }

  private fun LinearLayout.addRow(view: View, top: Int, side: Int = 0) =
    addView(view, LinearLayout.LayoutParams(-1, -2).apply { setMargins(dp(side), dp(top), dp(side), 0) })

  private fun View.show(shown: Boolean) {
    val next = if (shown) VISIBLE else GONE
    if (visibility != next) visibility = next
  }

  private fun TextView.show(value: String?, meaning: String? = null) {
    show(value != null)
    if (value == null || text.contentEquals(value)) return
    text = value
    if (meaning != null) contentDescription = "$meaning $value"
  }

  private fun dp(value: Int) = (resources.displayMetrics.density * value).roundToInt()

  /** 지도를 가리지 않도록 큰 글씨 설정에서도 [maximum]dp까지만 키운다. */
  private fun textSize(size: Int, maximum: Int) = minOf(
    TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_SP, size.toFloat(), resources.displayMetrics), dp(maximum).toFloat())

  private fun TextView.style(size: Int, maximum: Int, weight: Int) {
    setTextSize(TypedValue.COMPLEX_UNIT_PX, textSize(size, maximum))
    typeface = ReactFontManager.getInstance().getTypeface("Pretendard", weight, false, context.assets)
    includeFontPadding = false
  }

  private fun label(size: Int, maximum: Int, weight: Int) = TextView(context).apply {
    style(size, maximum, weight)
    gravity = Gravity.CENTER
  }

  private fun TextView.wrapped() = apply {
    maxLines = 2
    ellipsize = TextUtils.TruncateAt.END
  }

  private fun metric(icon: Int) = label(18, 24, 600).apply {
    maxLines = 1
    val size = textSize(18, 24).roundToInt()
    setCompoundDrawablesRelative(context.getDrawable(icon)?.mutate()?.apply { setBounds(0, 0, size, size) }, null, null, null)
    compoundDrawablePadding = dp(5)
  }

  private class CloseButton(context: Context) : View(context) {
    private val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
      style = Paint.Style.STROKE
      strokeCap = Paint.Cap.ROUND
      strokeWidth = 2f * resources.displayMetrics.density
    }

    init {
      contentDescription = "닫기"
      isClickable = true
      isFocusable = true
      background = RippleDrawable(ColorStateList.valueOf(0x33808080), null, GradientDrawable().apply {
        shape = GradientDrawable.OVAL
        setColor(Color.WHITE)
      })
    }

    fun setColor(color: Int) {
      paint.color = color
      invalidate()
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
