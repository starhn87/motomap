package expo.modules.kakaonavi

import android.annotation.SuppressLint
import android.content.Context
import android.content.res.ColorStateList
import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.RippleDrawable
import android.text.TextUtils
import android.util.TypedValue
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup
import android.view.animation.AccelerateDecelerateInterpolator
import android.widget.Button
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import com.facebook.react.common.assets.ReactFontManager
import kotlin.math.roundToInt

private const val OPEN_MS = 250L
private const val CLOSE_MS = 200L
/** 한 줄 버튼의 아이콘 크기. 글자 크기 설정을 따라 같이 커진다. */
private const val ROW_ICON_RATIO = 1.3f

/** iOS 선택 시트([KNNaviHazardSheet])와 같은 주간, 야간 색. */
private enum class PoiSheetTone(val sheet: Int, val ink: Int, val muted: Int, val option: Int, val stroke: Int, val cancel: Int) {
  DAY(0xFFFFFFFF.toInt(), 0xFF18181B.toInt(), 0xFF71717A.toInt(), 0xFFF0F0F0.toInt(), 0xFFE3E3E3.toInt(), 0xFFF5F5F5.toInt()),
  NIGHT(0xFF0A0A0A.toInt(), 0xFFFAFAFA.toInt(), 0xFFA1A1AA.toInt(), 0xFF18181B.toInt(), 0xFF292929.toInt(), 0xFF18181B.toInt()),
}

/**
 * 안내 지도에서 누른 장소와 경유지 핀의 선택 시트. 크기와 움직임은 iOS와 같다.
 * 별도 창을 띄우면 안내 화면이 창 포커스를 잃어 이어지는 미리보기가 늦어지므로 안내 화면 안에 올린다.
 */
@SuppressLint("ViewConstructor")
internal class GuidePoiSheet(
  context: Context,
  title: String,
  choices: List<GuidePoiOption>,
  night: Boolean,
  private val onClosed: () -> Unit,
  onChoice: (Int) -> Unit,
) : FrameLayout(context) {
  private val tone = if (night) PoiSheetTone.NIGHT else PoiSheetTone.DAY
  private val answer = GuidePoiAnswer(onChoice)
  private val titleView = label(title, 17, 700).apply {
    maxLines = 2
    ellipsize = TextUtils.TruncateAt.END
    ViewCompat.setAccessibilityHeading(this, true)
  }
  private val detailView = label("", 15, 400).apply {
    setTextColor(tone.muted)
    // 설명 없이 열고 주유소 가격이 오면 그때 보인다.
    visibility = GONE
  }
  private val backdrop = View(context).apply {
    setBackgroundColor(Color.BLACK)
    alpha = 0f
    importantForAccessibility = IMPORTANT_FOR_ACCESSIBILITY_NO
    setOnClickListener { close() }
  }
  private val sheet = LinearLayout(context).apply {
    orientation = LinearLayout.VERTICAL
    background = GradientDrawable().apply {
      setColor(tone.sheet)
      val radius = dp(20).toFloat()
      cornerRadii = floatArrayOf(radius, radius, radius, radius, 0f, 0f, 0f, 0f)
    }
    // 시트의 빈 곳을 눌러도 닫히지 않게 한다.
    isClickable = true
    // 올라오기 전에 제자리에 한 번 그려지면 깜빡여 보인다.
    visibility = INVISIBLE
  }
  private val cancel = cancelButton()
  private var shownHeight = 0

  init {
    addView(backdrop, LayoutParams(-1, -1))
    addView(sheet, LayoutParams(-1, -2, Gravity.BOTTOM))
    sheet.addView(header(), LinearLayout.LayoutParams(-1, -2))
    sheet.addView(ScrollView(context).apply {
      isVerticalScrollBarEnabled = false
      addView(options(choices), ViewGroup.LayoutParams(-1, -2))
      // 큰 글씨나 낮은 화면에서는 선택지만 줄어들어 스크롤된다. 취소는 늘 보인다.
    }, LinearLayout.LayoutParams(-1, 0, 1f).apply { bottomMargin = dp(12) })
    sheet.addView(cancel, LinearLayout.LayoutParams(-1, -2))
    ViewCompat.setAccessibilityPaneTitle(sheet, title)
    ViewCompat.setOnApplyWindowInsetsListener(this) { _, insets ->
      val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
      sheet.setPadding(bars.left + dp(20), 0, bars.right + dp(20), bars.bottom + dp(12))
      (sheet.layoutParams as LayoutParams).topMargin = bars.top + dp(12)
      sheet.requestLayout()
      insets
    }
  }

  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    ViewCompat.requestApplyInsets(this)
  }

  override fun onLayout(changed: Boolean, left: Int, top: Int, right: Int, bottom: Int) {
    super.onLayout(changed, left, top, right, bottom)
    val before = shownHeight
    shownHeight = sheet.height
    if (answer.closing || shownHeight == 0 || before == shownHeight) return
    if (before == 0) {
      sheet.translationY = shownHeight.toFloat()
      sheet.visibility = VISIBLE
      backdrop.animate().alpha(.3f).setDuration(OPEN_MS).start()
      slideUp()
    } else if (!changed) {
      // 가격 줄만큼 커진 높이를 움직임으로 잇는다. 한 번에 바꾸면 시트가 튀어 보인다. 화면을 돌린 때는 그대로 둔다.
      sheet.translationY += shownHeight - before
      slideUp()
    }
  }

  private fun slideUp() =
    sheet.animate().translationY(0f).setDuration(OPEN_MS).setInterpolator(AccelerateDecelerateInterpolator()).start()

  // 안내 화면이 사라지며 함께 떼어질 때도 답을 남긴다.
  override fun onDetachedFromWindow() {
    super.onDetachedFromWindow()
    answer.cancel()
  }

  /** null이나 빈 글은 그대로 둔다. */
  fun update(title: String?, detail: String?) {
    if (answer.closing) return
    val nextTitle = title?.takeIf { !titleView.text.contentEquals(it) }
    val nextDetail = detail?.takeIf { !detailView.text.contentEquals(it) }
    if (nextTitle == null && nextDetail == null) return
    nextTitle?.let {
      titleView.text = it
      ViewCompat.setAccessibilityPaneTitle(sheet, it)
    }
    nextDetail?.let {
      detailView.text = it
      if (detailView.visibility != VISIBLE) {
        detailView.visibility = VISIBLE
        detailView.alpha = 0f
        detailView.animate().alpha(1f).setDuration(OPEN_MS).start()
      }
    }
  }

  fun close(choice: Int = GUIDE_POI_CANCELLED) {
    if (!answer.close(choice)) return
    backdrop.animate().alpha(0f).setDuration(CLOSE_MS).start()
    sheet.animate().translationY(sheet.height.toFloat()).setDuration(CLOSE_MS)
      .setInterpolator(AccelerateDecelerateInterpolator())
      .withEndAction {
        // 떼어 내면 onDetachedFromWindow가 취소로 답하므로 고른 값을 먼저 보낸다.
        answer.finish()
        remove()
      }.start()
  }

  /** 안내가 끝나거나 화면이 사라질 때 바로 치운다. */
  fun dismissNow() {
    answer.cancel()
    remove()
  }

  private fun remove() {
    sheet.animate().cancel()
    backdrop.animate().cancel()
    onClosed()
    (parent as? ViewGroup)?.removeView(this)
  }

  @SuppressLint("ClickableViewAccessibility")
  private fun header() = LinearLayout(context).apply {
    orientation = LinearLayout.VERTICAL
    addView(View(context).apply {
      background = GradientDrawable().apply { setColor(0xFFC7C7CC.toInt()); cornerRadius = dp(2).toFloat() }
      if (tone == PoiSheetTone.NIGHT) alpha = .35f
    }, LinearLayout.LayoutParams(dp(32), dp(4)).apply { gravity = Gravity.CENTER_HORIZONTAL; topMargin = dp(9) })
    addView(titleView, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(17) })
    addView(detailView, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(5) })
    setPadding(0, 0, 0, dp(16))
    var startY = 0f
    setOnTouchListener { _, event ->
      when (event.actionMasked) {
        MotionEvent.ACTION_DOWN -> startY = event.rawY
        MotionEvent.ACTION_UP -> if (event.rawY - startY > dp(28)) close()
      }
      true
    }
  }

  private fun options(choices: List<GuidePoiOption>) = LinearLayout(context).apply {
    choices.forEachIndexed { index, choice ->
      addView(if (choice == GuidePoiOption.REMOVE_VIA) rowOption(choice.label, choice.icon, index) else option(choice.label, choice.icon, index),
        LinearLayout.LayoutParams(0, -1, 1f).apply { if (index > 0) marginStart = dp(8) })
    }
  }

  private fun option(text: String, icon: Int, index: Int) = optionBox(text, index).apply {
    orientation = LinearLayout.VERTICAL
    minimumHeight = dp(72)
    setPadding(dp(8), dp(12), dp(8), dp(12))
    addView(optionIcon(icon), LinearLayout.LayoutParams(dp(25), dp(25)))
    addView(label(text, 15, 400).apply { gravity = Gravity.CENTER },
      LinearLayout.LayoutParams(-2, -2).apply { topMargin = dp(5) })
  }

  /** 하나뿐인 선택지는 아이콘과 글자를 한 줄에 놓고 아래 취소 버튼과 높이를 맞춘다. */
  private fun rowOption(text: String, icon: Int, index: Int) = optionBox(text, index).apply {
    minimumHeight = maxOf(cancel.minimumHeight, cancel.lineHeight + cancel.paddingTop + cancel.paddingBottom)
    setPadding(dp(8), 0, dp(8), 0)
    val title = TextView(context).apply {
      this.text = text
      buttonStyle()
      setTextColor(tone.ink)
      // 글자보다 큰 아이콘이 취소보다 버튼을 높이지 않게 위아래 여백은 글자에만 둔다.
      setPadding(0, dp(8), 0, dp(8))
    }
    val size = (title.textSize * ROW_ICON_RATIO).roundToInt()
    addView(optionIcon(icon), LinearLayout.LayoutParams(size, size))
    addView(title, LinearLayout.LayoutParams(-2, -2).apply { marginStart = dp(8) })
  }

  private fun optionBox(text: String, index: Int) = object : LinearLayout(context) {
    override fun getAccessibilityClassName(): CharSequence = Button::class.java.name
  }.apply {
    gravity = Gravity.CENTER
    background = pressable(tone.option, tone.stroke)
    isFocusable = true
    contentDescription = text
    setOnClickListener { close(index) }
  }

  private fun optionIcon(icon: Int) = ImageView(context).apply {
    setImageResource(icon)
    imageTintList = ColorStateList.valueOf(tone.ink)
  }

  private fun cancelButton() = Button(context).apply {
    text = "취소"
    buttonStyle()
    setTextColor(tone.ink)
    isAllCaps = false
    stateListAnimator = null
    minHeight = dp(48)
    minimumHeight = dp(48)
    background = pressable(tone.cancel, null)
    setPadding(dp(8), dp(8), dp(8), dp(8))
    setOnClickListener { close() }
  }

  private fun pressable(color: Int, stroke: Int?): RippleDrawable {
    val shape = GradientDrawable().apply {
      setColor(color)
      cornerRadius = dp(12).toFloat()
      stroke?.let { setStroke(dp(1), it) }
    }
    return RippleDrawable(ColorStateList.valueOf(0x33808080), shape, null)
  }

  private fun dp(value: Int) = (resources.displayMetrics.density * value).roundToInt()

  /** 한 줄 버튼의 글자. 취소와 경유지 삭제가 같이 쓴다. */
  private fun TextView.buttonStyle() = style(17, 700)

  private fun TextView.style(size: Int, weight: Int) {
    setTextSize(TypedValue.COMPLEX_UNIT_SP, size.toFloat())
    typeface = ReactFontManager.getInstance().getTypeface("Pretendard", weight, false, context.assets)
    includeFontPadding = false
  }

  private fun label(value: String, size: Int, weight: Int) = TextView(context).apply {
    text = value
    style(size, weight)
    setTextColor(tone.ink)
  }
}
