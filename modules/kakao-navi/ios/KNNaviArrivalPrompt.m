#import "KNNaviArrivalPrompt.h"

static UIColor *Shade(CGFloat light, CGFloat dark) {
  return [UIColor colorWithDynamicProvider:^UIColor *(UITraitCollection *trait) {
    return [UIColor colorWithWhite:trait.userInterfaceStyle == UIUserInterfaceStyleDark ? dark : light alpha:1];
  }];
}

// 지도를 가리지 않도록 큰 글씨 설정에서도 상한까지만 키운다.
static UIFont *CardFont(NSString *name, CGFloat size, CGFloat maximum, UIFontWeight weight) {
  UIFont *font = [UIFont fontWithName:name size:size] ?: [UIFont systemFontOfSize:size weight:weight];
  return [UIFontMetrics.defaultMetrics scaledFontForFont:font maximumPointSize:maximum];
}

static NSString *DrivenDistance(NSInteger meters) {
  return meters < 1000 ? [NSString stringWithFormat:@"%ldm", (long)meters] : [NSString stringWithFormat:@"%.1fkm", meters / 1000.0];
}

static NSString *DrivenTime(NSInteger seconds) {
  NSInteger minutes = MAX(1, (seconds + 59) / 60);
  if (minutes < 60) return [NSString stringWithFormat:@"%ld분", (long)minutes];
  NSString *hours = [NSString stringWithFormat:@"%ld시간", (long)(minutes / 60)];
  return minutes % 60 ? [hours stringByAppendingFormat:@" %ld분", (long)(minutes % 60)] : hours;
}

static NSString *Trimmed(NSString *text) {
  NSString *trimmed = [text stringByTrimmingCharactersInSet:NSCharacterSet.whitespaceAndNewlineCharacterSet];
  return trimmed.length ? trimmed : nil;
}

static void ShowText(UILabel *label, NSString *text) {
  label.hidden = !text;
  if (label.text != text && ![label.text isEqualToString:text]) label.text = text;
}

static void AppendMetric(NSMutableAttributedString *text, NSString *symbol, NSString *value, UIFont *font) {
  NSTextAttachment *icon = [NSTextAttachment new];
  // 글자 크기에 상한이 있어 아이콘도 시스템 글자 크기가 아니라 옆 글자에 맞춘다.
  icon.image = [[UIImage systemImageNamed:symbol
                        withConfiguration:[UIImageSymbolConfiguration configurationWithPointSize:font.pointSize - 1]]
      imageWithTintColor:UIColor.secondaryLabelColor renderingMode:UIImageRenderingModeAlwaysOriginal];
  [text appendAttributedString:[NSAttributedString attributedStringWithAttachment:icon]];
  [text appendAttributedString:[[NSAttributedString alloc] initWithString:[@" " stringByAppendingString:value]]];
}

@interface KNNaviArrivalPrompt ()
@property(nonatomic, strong) UILabel *titleLabel;
@property(nonatomic, strong) UILabel *addressLabel;
@property(nonatomic, strong) UILabel *drivenLabel;
@property(nonatomic, strong) UILabel *messageLabel;
@property(nonatomic, strong) UIButton *retryButton;
@end

@implementation KNNaviArrivalPrompt

- (instancetype)initWithFrame:(CGRect)frame {
  if (!(self = [super initWithFrame:frame])) return nil;
  self.backgroundColor = Shade(1, .11);
  self.layer.cornerRadius = 20;
  self.layer.shadowOpacity = .22;
  self.layer.shadowRadius = 8;
  self.layer.shadowOffset = CGSizeMake(0, 3);
  self.accessibilityIdentifier = @"arrival-card";

  self.titleLabel = [self labelWithFont:CardFont(@"Pretendard-SemiBold", 21, 28, UIFontWeightSemibold) color:UIColor.labelColor];
  self.titleLabel.accessibilityTraits = UIAccessibilityTraitHeader;
  self.titleLabel.accessibilityIdentifier = @"arrival-title";
  self.addressLabel = [self labelWithFont:CardFont(@"Pretendard-Regular", 15, 20, UIFontWeightRegular) color:UIColor.secondaryLabelColor];
  self.addressLabel.accessibilityIdentifier = @"arrival-address";
  self.drivenLabel = [self labelWithFont:CardFont(@"Pretendard-SemiBold", 18, 24, UIFontWeightSemibold) color:UIColor.labelColor];
  self.drivenLabel.accessibilityIdentifier = @"arrival-driven";
  self.messageLabel = [self labelWithFont:CardFont(@"Pretendard-Regular", 16, 22, UIFontWeightRegular) color:UIColor.secondaryLabelColor];
  self.messageLabel.accessibilityIdentifier = @"arrival-message";

  self.retryButton = [self buttonWithTitle:@"다시 안내" action:@selector(retryTapped)];
  self.retryButton.accessibilityIdentifier = @"arrival-retry";
  self.retryButton.backgroundColor = Shade(.94, .2);
  [self.retryButton setTitleColor:UIColor.labelColor forState:UIControlStateNormal];

  UIStackView *text = [[UIStackView alloc] initWithArrangedSubviews:@[
    self.titleLabel, self.addressLabel, self.drivenLabel, self.messageLabel]];
  text.axis = UILayoutConstraintAxisVertical;
  text.spacing = 4;
  [text setCustomSpacing:10 afterView:self.titleLabel];
  [text setCustomSpacing:10 afterView:self.addressLabel];
  text.translatesAutoresizingMaskIntoConstraints = NO;
  self.retryButton.translatesAutoresizingMaskIntoConstraints = NO;

  UIButton *close = [UIButton buttonWithType:UIButtonTypeSystem];
  [close setImage:[UIImage systemImageNamed:@"xmark"
                          withConfiguration:[UIImageSymbolConfiguration configurationWithPointSize:17 weight:UIImageSymbolWeightSemibold]]
         forState:UIControlStateNormal];
  close.tintColor = UIColor.secondaryLabelColor;
  close.accessibilityLabel = @"닫기";
  close.accessibilityIdentifier = @"arrival-close";
  close.translatesAutoresizingMaskIntoConstraints = NO;
  [close addTarget:self action:@selector(closeTapped) forControlEvents:UIControlEventTouchUpInside];

  [self addSubview:text];
  [self addSubview:self.retryButton];
  [self addSubview:close];
  [NSLayoutConstraint activateConstraints:@[
    // 가운데 정렬한 이름이 닫기 버튼과 겹치지 않게 양쪽을 같은 폭으로 비운다.
    [text.topAnchor constraintEqualToAnchor:self.topAnchor constant:20],
    [text.leadingAnchor constraintEqualToAnchor:self.leadingAnchor constant:56],
    [text.trailingAnchor constraintEqualToAnchor:self.trailingAnchor constant:-56],
    [self.retryButton.topAnchor constraintEqualToAnchor:text.bottomAnchor constant:16],
    [self.retryButton.leadingAnchor constraintEqualToAnchor:self.leadingAnchor constant:16],
    [self.retryButton.trailingAnchor constraintEqualToAnchor:self.trailingAnchor constant:-16],
    [self.retryButton.bottomAnchor constraintEqualToAnchor:self.bottomAnchor constant:-16],
    [close.topAnchor constraintEqualToAnchor:self.topAnchor constant:4],
    [close.trailingAnchor constraintEqualToAnchor:self.trailingAnchor constant:-4],
    [close.widthAnchor constraintEqualToConstant:48],
    [close.heightAnchor constraintEqualToConstant:48],
  ]];
  return self;
}

- (UILabel *)labelWithFont:(UIFont *)font color:(UIColor *)color {
  UILabel *label = [UILabel new];
  label.font = font;
  label.adjustsFontForContentSizeCategory = YES;
  label.textColor = color;
  label.textAlignment = NSTextAlignmentCenter;
  label.numberOfLines = 2;
  label.lineBreakMode = NSLineBreakByTruncatingTail;
  return label;
}

- (UIButton *)buttonWithTitle:(NSString *)title action:(SEL)action {
  UIButton *button = [UIButton buttonWithType:UIButtonTypeSystem];
  [button setTitle:title forState:UIControlStateNormal];
  button.titleLabel.font = CardFont(@"Pretendard-SemiBold", 18, 24, UIFontWeightSemibold);
  button.titleLabel.adjustsFontForContentSizeCategory = YES;
  button.layer.cornerRadius = 12;
  [button addTarget:self action:action forControlEvents:UIControlEventTouchUpInside];
  // 글자 위아래 여백은 줄이되 누르는 영역은 44pt를 지킨다.
  [button.heightAnchor constraintEqualToConstant:44].active = YES;
  return button;
}

- (void)updateName:(NSString *)name
           address:(NSString *)address
          distance:(NSNumber *)distance
              time:(NSNumber *)time
           message:(NSString *)message
        requesting:(BOOL)requesting {
  BOOL first = self.titleLabel.text == nil;
  NSString *title = Trimmed(name) ?: @"목적지";
  if (![self.titleLabel.text isEqualToString:title]) self.titleLabel.text = title;
  NSString *place = Trimmed(address);
  ShowText(self.addressLabel, [place isEqualToString:title] ? nil : place);
  [self updateDistance:distance time:time];
  self.retryButton.enabled = !requesting;
  self.retryButton.alpha = requesting ? .4 : 1;
  NSString *notice = Trimmed(message);
  BOOL changed = notice && ![self.messageLabel.text isEqualToString:notice];
  ShowText(self.messageLabel, notice);
  if (first) {
    UIAccessibilityPostNotification(UIAccessibilityAnnouncementNotification,
        [NSString stringWithFormat:@"%@, %@", title, notice ?: @"도착"]);
  } else if (changed) UIAccessibilityPostNotification(UIAccessibilityAnnouncementNotification, notice);
}

- (void)updateDistance:(NSNumber *)distance time:(NSNumber *)time {
  NSString *length = distance ? DrivenDistance(distance.integerValue) : nil;
  NSString *duration = time ? DrivenTime(time.integerValue) : nil;
  NSString *spoken = [@[length ? [@"주행 거리 " stringByAppendingString:length] : @"",
                        duration ? [@"주행 시간 " stringByAppendingString:duration] : @""] componentsJoinedByString:@" "];
  spoken = Trimmed(spoken);
  self.drivenLabel.hidden = !spoken;
  if (!spoken || [self.drivenLabel.accessibilityLabel isEqualToString:spoken]) return;
  self.drivenLabel.accessibilityLabel = spoken;
  NSMutableAttributedString *text = [NSMutableAttributedString new];
  if (length) AppendMetric(text, @"arrow.triangle.swap", length, self.drivenLabel.font);
  if (length && duration) [text appendAttributedString:[[NSAttributedString alloc] initWithString:@"    "]];
  if (duration) AppendMetric(text, @"clock", duration, self.drivenLabel.font);
  self.drivenLabel.attributedText = text;
}

- (CGFloat)heightForWidth:(CGFloat)width {
  return ceil([self systemLayoutSizeFittingSize:CGSizeMake(width, 0)
                  withHorizontalFittingPriority:UILayoutPriorityRequired
                        verticalFittingPriority:UILayoutPriorityFittingSizeLevel].height);
}

- (void)retryTapped { if (self.onRetry) self.onRetry(); }
- (void)closeTapped { if (self.onClose) self.onClose(); }
@end
