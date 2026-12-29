#import "KNNaviBottomPanel.h"
#import "KNNaviTypography.h"
#import <CoreText/SFNTLayoutTypes.h>
#import <math.h>

const CGFloat KNNaviBottomCollapsedHeight = 68;
const CGFloat KNNaviBottomRecenterHeight = 54;
const CGFloat KNNaviLandscapePanelWidth = 328;
const CGFloat KNNaviLandscapePanelRightGap = 32;
static const CGFloat kShortcutHeight = 156;
static const CGFloat kShortcutBottom = 124;
static const CGFloat kShortcutSize = 48;
static const CGFloat kShortcutStep = 54;
static const CGFloat kLandscapeShortcutBottom = 64;
static const CGFloat kLandscapeFooterHeight = 56;
static const CGFloat kDockedLandscapeFooterHeight = 48;

static KNNaviGuideSurfaceFactory surfaceFactory;
static KNNaviGuideSurfaceEvent surfaceEvent;
static NSMapTable<NSString *, KNNaviBottomPanel *> *panels;

@interface KNNaviBottomPanel ()
@property(nonatomic) BOOL shortcutsReady;
@property(nonatomic, readwrite) BOOL dockLandscapeFooter;
@property(nonatomic) CGFloat landscapeShortcutStep;
@property(nonatomic) BOOL twoShortcuts;
@property(nonatomic) BOOL zoomSurfaceReady;
@property(nonatomic, strong, nullable) UIView *footer;
@property(nonatomic, strong) UIView *menuView;
@property(nonatomic, strong, nullable) UIView *menu;
@property(nonatomic, copy) NSString *token;
@property(nonatomic, copy) NSDictionary *state;
@property(nonatomic, copy, nullable) NSDictionary *lastFooterSnapshot;
@property(nonatomic, copy, nullable) NSDictionary *lastMenuSnapshot;
@property(nonatomic) BOOL ready;
@property(nonatomic) BOOL footerReady;
@property(nonatomic) BOOL menuReady;
@property(nonatomic) BOOL failed;
@property(nonatomic) BOOL invalidated;
@property(nonatomic) BOOL expanded;
@property(nonatomic) BOOL lookupOpen;
@property(nonatomic) BOOL lookupFullWidth;
@property(nonatomic) BOOL lookupToBottom;
@property(nonatomic) BOOL stableLookupHost;
@property(nonatomic) CGFloat bottomInset;
@property(nonatomic) CGFloat menuBottomInset;
@property(nonatomic, strong) UIView *fallbackBar;
@property(nonatomic, strong) UILabel *fallbackPlace;
@property(nonatomic, copy, nullable) NSString *fallbackShownLocation;
@property(nonatomic, strong, nullable) NSTimer *fallbackPlaceTimer;
@property(nonatomic, strong) UILabel *fallbackTime;
@property(nonatomic, strong) UILabel *fallbackDistance;
@property(nonatomic, strong) UIButton *fallbackRefresh;
@property(nonatomic, strong) UIButton *fallbackEnd;
@end

@implementation KNNaviBottomPanel
+ (void)setSurfaceFactory:(KNNaviGuideSurfaceFactory)factory event:(KNNaviGuideSurfaceEvent)event {
  surfaceFactory = [factory copy];
  surfaceEvent = [event copy];
}
+ (NSDictionary *)connectSurface:(NSString *)token menu:(BOOL)menu {
  KNNaviBottomPanel *panel = [panels objectForKey:token];
  if (!panel || panel.failed) return nil;
  return [panel snapshotForMenu:menu];
}
+ (void)surfaceRendered:(NSString *)token menu:(BOOL)menu {
  KNNaviBottomPanel *panel = [panels objectForKey:token];
  if (!panel || panel.failed || panel.ready) return;
  if (menu) panel.menuReady = YES; else panel.footerReady = YES;
  if (!panel.footerReady || !panel.menuReady) return;
  panel.ready = YES;
  [panel publishHeight];
  [panel publish];
  if (panel.onAction) panel.onAction(@"ready", @{});
}
+ (void)surfaceAction:(NSString *)token action:(NSString *)action value:(NSNumber *)value {
  KNNaviBottomPanel *panel = [panels objectForKey:token];
  if (!panel || panel.failed) return;
  if ([action isEqualToString:@"shortcutsSurface"]) {
    BOOL dock = [value isEqualToNumber:@6];
    BOOL stable = dock || [value isEqualToNumber:@5];
    BOOL zoom = stable || [value isEqualToNumber:@4];
    BOOL two = zoom || [value isEqualToNumber:@3];
    CGFloat step = (two || [value isEqualToNumber:@2]) ? 62 : ([value isEqualToNumber:@1] ? kShortcutStep : 0);
    if (!panel.shortcutsReady || panel.landscapeShortcutStep != step || panel.twoShortcuts != two ||
        panel.zoomSurfaceReady != zoom || panel.stableLookupHost != stable || panel.dockLandscapeFooter != dock) {
      panel.shortcutsReady = YES;
      panel.landscapeShortcutStep = step;
      panel.twoShortcuts = two;
      panel.zoomSurfaceReady = zoom;
      panel.stableLookupHost = stable;
      panel.dockLandscapeFooter = dock;
      [panel publishHeight];
      [panel publish];
    }
    return;
  }
  if (!panel.ready) return;
  if ([action isEqualToString:@"lookupOverlay"]) {
    BOOL open = value.boolValue;
    if (open == panel.lookupOpen || (open && panel.expanded)) return;
    panel.lookupOpen = open;
    panel.lookupFullWidth = value.intValue >= 2;
    panel.lookupToBottom = value.intValue == 3;
    [panel publishHeight];
    return;
  }
  if (panel.lookupOpen) return;
  if ([action isEqualToString:@"menu"]) { [panel setMenuOpen:!panel.expanded]; return; }
  if ([action isEqualToString:@"volume"]) {
    if (!panel.expanded || !value || !isfinite(value.doubleValue)) return;
    if (panel.onAction) panel.onAction(action, @{@"value":@(MAX(0, MIN(1, value.doubleValue)))});
    return;
  }
  if ([action isEqualToString:@"routeEdit"]) {
    if (!panel.expanded || ![panel.state[@"canRouteEdit"] boolValue] || [panel.state[@"busy"] boolValue]) return;
  } else if ([action isEqualToString:@"fuel"] || [action isEqualToString:@"search"] || [action isEqualToString:@"voice"]) {
    if (![panel showsShortcuts] || panel.expanded || ![panel.state[@"canRouteEdit"] boolValue] ||
        [panel.state[@"busy"] boolValue] || panel.state[@"status"]) return;
  } else if ([action isEqualToString:@"end"]) {
    if (!panel.expanded && ![panel.state[@"arrived"] boolValue]) return;
  } else if ([action isEqualToString:@"recenter"]) {
    if (panel.expanded || ![panel.state[@"showRecenter"] boolValue]) return;
  } else if ([action isEqualToString:@"zoomIn"] || [action isEqualToString:@"zoomOut"]) {
    if (panel.expanded || !panel.zoomSurfaceReady || ![panel.state[@"showZoom"] boolValue]) return;
  } else if ([action isEqualToString:@"refresh"]) {
    if (panel.expanded || [panel.state[@"busy"] boolValue]) return;
  } else return;
  [panel collapse];
  if (panel.onAction) panel.onAction(action, @{});
}
- (instancetype)initWithFrame:(CGRect)frame {
  self = [super initWithFrame:frame];
  if (!self) return nil;
  _state = @{};
  _token = NSUUID.UUID.UUIDString;
  if (!panels) panels = [NSMapTable strongToWeakObjectsMapTable];
  [panels setObject:self forKey:_token];

  _menuView = [UIView new];
  _menuView.hidden = YES;
  _footer = surfaceFactory ? surfaceFactory(@{@"token":_token, @"menu":@NO}) : nil;
  _menu = surfaceFactory ? surfaceFactory(@{@"token":_token, @"menu":@YES}) : nil;
  if (_footer) [self mount:_footer inView:self];
  if (_menu) [self mount:_menu inView:_menuView];

  __weak KNNaviBottomPanel *weakSelf = self;
  NSTimeInterval timeout = _footer && _menu ? 10 : 0;
  dispatch_after(dispatch_time(DISPATCH_TIME_NOW, (int64_t)(timeout * NSEC_PER_SEC)), dispatch_get_main_queue(), ^{
    if (!weakSelf.ready) [weakSelf fail];
  });
  return self;
}
- (void)mount:(UIView *)surface inView:(UIView *)parent {
  surface.backgroundColor = UIColor.clearColor;
  surface.frame = parent.bounds;
  surface.autoresizingMask = UIViewAutoresizingFlexibleWidth | UIViewAutoresizingFlexibleHeight;
  [parent addSubview:surface];
}
- (void)fail {
  if (self.invalidated || self.failed) return;
  [self collapse];
  self.failed = YES; self.ready = NO;
  self.stableLookupHost = NO;
  [self detachSurfaces];
  [self installFallbackBar];
  if (self.onFailure) self.onFailure();
}
- (void)detachSurfaces {
  [panels removeObjectForKey:self.token];
  [self.footer removeFromSuperview]; self.footer = nil;
  [self.menu removeFromSuperview]; self.menu = nil;
}
static UILabel *FallbackLabel(void) {
  UILabel *label = [UILabel new];
  label.numberOfLines = 1;
  label.textAlignment = NSTextAlignmentCenter;
  label.adjustsFontSizeToFitWidth = YES;
  label.minimumScaleFactor = 0.6;
  [label setContentCompressionResistancePriority:UILayoutPriorityDefaultLow forAxis:UILayoutConstraintAxisHorizontal];
  return label;
}

static void AppendMetric(NSMutableAttributedString *text, NSString *value, NSString *unit,
                         NSDictionary *valueStyle, NSDictionary *unitStyle) {
  [text appendAttributedString:[[NSAttributedString alloc] initWithString:value attributes:valueStyle]];
  [text appendAttributedString:[[NSAttributedString alloc] initWithString:unit attributes:unitStyle]];
}

- (UIButton *)fallbackButton:(NSString *)symbol label:(NSString *)label {
  UIButton *button = [UIButton buttonWithType:UIButtonTypeSystem];
  button.accessibilityLabel = label;
  [button setImage:[UIImage systemImageNamed:symbol
                        withConfiguration:[UIImageSymbolConfiguration configurationWithPointSize:23 weight:UIImageSymbolWeightSemibold]]
          forState:UIControlStateNormal];
  [button.widthAnchor constraintEqualToConstant:48].active = YES;
  [button.heightAnchor constraintEqualToConstant:48].active = YES;
  return button;
}

- (UIMenu *)fallbackMenu {
  __weak KNNaviBottomPanel *weakSelf = self;
  UIDeferredMenuElement *actions = [UIDeferredMenuElement elementWithUncachedProvider:^(void (^completion)(NSArray<UIMenuElement *> *)) {
    KNNaviBottomPanel *panel = weakSelf;
    if (!panel.failed || panel.invalidated) { completion(@[]); return; }
    UIAction *edit = [UIAction actionWithTitle:@"목적지 변경" image:[UIImage systemImageNamed:@"mappin"] identifier:nil handler:^(__kindof UIAction *action) {
      KNNaviBottomPanel *current = weakSelf;
      if (!current.invalidated && [current.state[@"canRouteEdit"] boolValue] && ![current.state[@"busy"] boolValue] && current.onAction) current.onAction(@"routeEdit", @{});
    }];
    if (![panel.state[@"canRouteEdit"] boolValue] || [panel.state[@"busy"] boolValue]) {
      edit.attributes = UIMenuElementAttributesDisabled;
    }
    NSMutableArray<UIAction *> *levels = [NSMutableArray array];
    for (NSNumber *level in @[@0, @25, @50, @75, @100]) {
      UIAction *volume = [UIAction actionWithTitle:[NSString stringWithFormat:@"%@%%", level] image:nil identifier:nil handler:^(__kindof UIAction *action) {
        KNNaviBottomPanel *current = weakSelf;
        if (!current.invalidated && current.onAction) current.onAction(@"volume", @{@"value":@(level.doubleValue / 100)});
      }];
      if (fabs([panel.state[@"volume"] doubleValue] * 100 - level.doubleValue) < 0.5) volume.state = UIMenuElementStateOn;
      [levels addObject:volume];
    }
    UIMenu *volume = [UIMenu menuWithTitle:@"안내 음량" image:[UIImage systemImageNamed:@"speaker.wave.2"] identifier:nil options:0 children:levels];
    UIAction *end = [UIAction actionWithTitle:@"길안내 종료" image:[UIImage systemImageNamed:@"xmark"] identifier:nil handler:^(__kindof UIAction *action) {
      KNNaviBottomPanel *current = weakSelf;
      if (!current.invalidated && current.onAction) current.onAction(@"end", @{});
    }];
    end.attributes = UIMenuElementAttributesDestructive;
    completion(@[edit, volume, end]);
  }];
  return [UIMenu menuWithChildren:@[actions]];
}

- (void)installFallbackBar {
  UIView *bar = [UIView new];
  bar.translatesAutoresizingMaskIntoConstraints = NO;
  bar.layer.cornerRadius = 16;
  bar.layer.borderWidth = 1;
  self.fallbackBar = bar;
  self.fallbackPlace = FallbackLabel();
  self.fallbackTime = FallbackLabel();
  self.fallbackDistance = FallbackLabel();
  self.fallbackTime.accessibilityIdentifier = @"guide-fallback-time";
  self.fallbackDistance.accessibilityIdentifier = @"guide-fallback-distance";
  UIStackView *metrics = [[UIStackView alloc] initWithArrangedSubviews:@[self.fallbackTime, self.fallbackDistance]];
  metrics.alignment = UIStackViewAlignmentFirstBaseline;
  metrics.spacing = 6;
  UIStackView *summary = [[UIStackView alloc] initWithArrangedSubviews:@[self.fallbackPlace, metrics]];
  summary.axis = UILayoutConstraintAxisVertical;
  summary.alignment = UIStackViewAlignmentCenter;
  self.fallbackRefresh = [self fallbackButton:@"arrow.clockwise" label:@"현재 경로 새로고침"];
  [self.fallbackRefresh addTarget:self action:@selector(refreshFromFallback) forControlEvents:UIControlEventTouchUpInside];
  self.fallbackEnd = [UIButton buttonWithType:UIButtonTypeSystem];
  [self.fallbackEnd setTitle:@"안내 종료" forState:UIControlStateNormal];
  self.fallbackEnd.accessibilityIdentifier = @"guide-end";
  self.fallbackEnd.layer.cornerRadius = 12;
  [self.fallbackEnd.widthAnchor constraintEqualToConstant:88].active = YES;
  [self.fallbackEnd.heightAnchor constraintEqualToConstant:52].active = YES;
  [self.fallbackEnd addTarget:self action:@selector(endFromFallback) forControlEvents:UIControlEventTouchUpInside];
  UIButton *menu = [self fallbackButton:@"line.3.horizontal" label:@"길안내 메뉴 열기"];
  menu.menu = [self fallbackMenu];
  menu.showsMenuAsPrimaryAction = YES;
  UIStackView *row = [[UIStackView alloc] initWithArrangedSubviews:@[self.fallbackEnd, self.fallbackRefresh, summary, menu]];
  row.translatesAutoresizingMaskIntoConstraints = NO;
  row.alignment = UIStackViewAlignmentCenter;
  row.spacing = 2;
  [row setCustomSpacing:12 afterView:self.fallbackEnd];
  [bar addSubview:row];
  [self addSubview:bar];
  [NSLayoutConstraint activateConstraints:@[
    [bar.leadingAnchor constraintEqualToAnchor:self.leadingAnchor],
    [bar.trailingAnchor constraintEqualToAnchor:self.trailingAnchor],
    [bar.bottomAnchor constraintEqualToAnchor:self.bottomAnchor],
    [bar.heightAnchor constraintEqualToConstant:KNNaviBottomCollapsedHeight],
    [row.leadingAnchor constraintEqualToAnchor:bar.leadingAnchor constant:4],
    [row.trailingAnchor constraintEqualToAnchor:bar.trailingAnchor constant:-4],
    [row.centerYAnchor constraintEqualToAnchor:bar.centerYAnchor],
    [metrics.widthAnchor constraintLessThanOrEqualToAnchor:summary.widthAnchor],
    [self.fallbackPlace.widthAnchor constraintLessThanOrEqualToAnchor:summary.widthAnchor],
  ]];
  [self updateFallbackBar];
}

- (void)refreshFromFallback {
  if (!self.invalidated && ![self.state[@"busy"] boolValue] && self.onAction) self.onAction(@"refresh", @{});
}

- (void)endFromFallback {
  if (!self.invalidated && self.onAction) self.onAction(@"end", @{});
}

- (NSString *)fallbackLocationName {
  NSString *name = [self.state[@"currentLocationName"] stringByTrimmingCharactersInSet:NSCharacterSet.whitespaceAndNewlineCharacterSet];
  return name.length && ![name isEqualToString:@"현재 위치"] ? name : nil;
}

- (void)updateFallbackPlace {
  NSString *goal = [self.state[@"goalName"] stringByTrimmingCharactersInSet:NSCharacterSet.whitespaceAndNewlineCharacterSet];
  BOOL arrived = [self.state[@"arrived"] boolValue];
  BOOL guiding = !arrived && self.state[@"status"] == nil;
  if (!guiding) self.fallbackShownLocation = nil;
  if (!guiding || (!self.fallbackShownLocation && ![self fallbackLocationName])) {
    [self.fallbackPlaceTimer invalidate];
    self.fallbackPlaceTimer = nil;
  } else if (!self.fallbackPlaceTimer) {
    __weak KNNaviBottomPanel *weakSelf = self;
    // RN처럼 위치가 갱신되어도 표시 중인 이름은 이번 5초 동안 유지한다.
    self.fallbackPlaceTimer = [NSTimer timerWithTimeInterval:5 repeats:NO block:^(NSTimer *timer) {
      KNNaviBottomPanel *panel = weakSelf;
      panel.fallbackShownLocation = panel.fallbackShownLocation ? nil : [panel fallbackLocationName];
      panel.fallbackPlaceTimer = nil;
      [panel updateFallbackPlace];
    }];
    [NSRunLoop.mainRunLoop addTimer:self.fallbackPlaceTimer forMode:NSRunLoopCommonModes];
  }
  NSString *shown = self.fallbackShownLocation;
  // 도착한 뒤에는 지금 위치 대신 목적지의 주소를 보인다.
  NSString *address = [self.state[@"goalAddress"] stringByTrimmingCharactersInSet:NSCharacterSet.whitespaceAndNewlineCharacterSet];
  if (arrived && address.length) goal = address;
  self.fallbackPlace.text = shown ?: (goal.length ? goal : @"목적지");
  NSString *label = shown ? @"현재 위치" : @"목적지";
  self.fallbackPlace.accessibilityLabel = [NSString stringWithFormat:@"%@ %@", label, self.fallbackPlace.text];
  if ([self.fallbackPlace.text isEqualToString:label]) self.fallbackPlace.accessibilityLabel = label;
}

- (void)updateFallbackBar {
  if (!self.fallbackBar) return;
  BOOL dark = self.traitCollection.userInterfaceStyle == UIUserInterfaceStyleDark;
  UIColor *charcoal = [UIColor colorWithRed:24/255.0 green:24/255.0 blue:27/255.0 alpha:1];
  UIColor *paper = [UIColor colorWithWhite:250/255.0 alpha:1];
  UIColor *ink = dark ? paper : charcoal;
  self.fallbackBar.backgroundColor = dark ? charcoal : paper;
  self.fallbackBar.layer.borderColor = (dark
    ? [UIColor colorWithRed:39/255.0 green:39/255.0 blue:42/255.0 alpha:1]
    : [UIColor colorWithRed:228/255.0 green:228/255.0 blue:231/255.0 alpha:1]).CGColor;
  self.fallbackBar.tintColor = ink;
  self.fallbackRefresh.enabled = ![self.state[@"busy"] boolValue];
  CGFloat scale = MIN(1.15, [UIFontMetrics.defaultMetrics scaledValueForValue:1 compatibleWithTraitCollection:self.traitCollection]);
  self.fallbackPlace.font = MMAppSemiboldFont(16 * scale);
  self.fallbackPlace.textColor = ink;
  [self updateFallbackPlace];
  BOOL arrived = [self.state[@"arrived"] boolValue];
  self.fallbackEnd.hidden = !arrived;
  self.fallbackRefresh.hidden = arrived;
  self.fallbackEnd.backgroundColor = ink;
  self.fallbackEnd.titleLabel.font = MMAppSemiboldFont(17 * scale);
  [self.fallbackEnd setTitleColor:dark ? charcoal : paper forState:UIControlStateNormal];
  self.fallbackDistance.superview.hidden = arrived;

  NSNumber *seconds = self.state[@"remainingTime"];
  NSNumber *meters = self.state[@"remainingDistance"];
  BOOL hasMetrics = seconds && meters && isfinite(seconds.doubleValue) && isfinite(meters.doubleValue) &&
    seconds.doubleValue >= 0 && meters.doubleValue >= 0;
  self.fallbackTime.hidden = !hasMetrics;
  if (!hasMetrics) {
    self.fallbackTime.attributedText = nil;
    self.fallbackDistance.attributedText = [[NSAttributedString alloc] initWithString:self.state[@"status"] ?: @"안내 준비 중"
      attributes:@{NSFontAttributeName:MMAppSemiboldFont(15 * scale), NSForegroundColorAttributeName:ink}];
    return;
  }

  UIFont *number = [UIFont fontWithName:@"Pretendard-Bold" size:28 * scale];
  if (number) {
    UIFontDescriptor *descriptor = [number.fontDescriptor fontDescriptorByAddingAttributes:@{
      UIFontDescriptorFeatureSettingsAttribute:@[@{UIFontFeatureTypeIdentifierKey:@(kNumberSpacingType),
        UIFontFeatureSelectorIdentifierKey:@(kMonospacedNumbersSelector)}]
    }];
    number = [UIFont fontWithDescriptor:descriptor size:28 * scale];
  } else {
    number = [UIFont monospacedDigitSystemFontOfSize:28 * scale weight:UIFontWeightBold];
  }
  NSDictionary *valueStyle = @{NSFontAttributeName:number, NSForegroundColorAttributeName:ink, NSKernAttributeName:@(-0.6)};
  NSDictionary *unitStyle = @{NSFontAttributeName:MMAppSemiboldFont(18 * scale), NSForegroundColorAttributeName:ink, NSKernAttributeName:@0};
  NSInteger totalMinutes = (NSInteger)ceil(seconds.doubleValue / 60);
  NSInteger hours = totalMinutes / 60, minutes = totalMinutes % 60;
  NSMutableAttributedString *time = [NSMutableAttributedString new];
  if (hours > 0) AppendMetric(time, [@(hours) stringValue], @"시간", valueStyle, unitStyle);
  if (hours == 0 || minutes > 0) AppendMetric(time, [@(minutes) stringValue], @"분", valueStyle, unitStyle);
  self.fallbackTime.attributedText = time;

  double distance = meters.doubleValue;
  NSMutableAttributedString *length = [NSMutableAttributedString new];
  if (distance >= 1000) {
    double kilometers = distance / 1000;
    // 소수 한 자리의 정확한 중간값은 JS toFixed처럼 위로 올린다.
    if (fmod(kilometers, 0.5) == 0.25) kilometers = nextafter(kilometers, INFINITY);
    AppendMetric(length, [NSString stringWithFormat:@"%.1f", kilometers], @"km", valueStyle, unitStyle);
  } else {
    NSInteger step = distance <= 100 ? 5 : 20;
    NSInteger rounded = distance == 0 ? 0 : MAX(step, (NSInteger)floor(distance / step) * step);
    AppendMetric(length, [@(rounded) stringValue], @"m", valueStyle, unitStyle);
  }
  self.fallbackDistance.attributedText = length;
}

- (void)traitCollectionDidChange:(UITraitCollection *)previous {
  [super traitCollectionDidChange:previous];
  [self updateFallbackBar];
}

- (void)setBottomInset:(CGFloat)inset {
  if (_bottomInset == MAX(0, inset)) return;
  _bottomInset = MAX(0, inset);
  [self publish]; [self publishHeight];
}
- (void)setMenuBottomInset:(CGFloat)inset {
  if (_menuBottomInset == MAX(0, inset)) return;
  _menuBottomInset = MAX(0, inset);
  [self publish];
}
- (void)setLandscape:(BOOL)landscape {
  if (_landscape == landscape) return;
  _landscape = landscape;
  [self publishHeight]; [self publish];
}
- (void)setLandscapeLeadingInset:(CGFloat)inset {
  if (_landscapeLeadingInset == inset) return;
  _landscapeLeadingInset = inset;
  [self publish];
}
- (void)setLookupContentInsets:(UIEdgeInsets)insets {
  if (UIEdgeInsetsEqualToEdgeInsets(_lookupContentInsets, insets)) return;
  _lookupContentInsets = insets;
  [self publish];
}
- (CGFloat)collapsedHeight {
  if (!self.landscape || self.failed) return KNNaviBottomCollapsedHeight;
  return self.dockLandscapeFooter ? kDockedLandscapeFooterHeight : kLandscapeFooterHeight;
}
- (CGFloat)landscapeShortcutBottom {
  return self.dockLandscapeFooter ? kDockedLandscapeFooterHeight + 8 : kLandscapeShortcutBottom;
}

- (void)publishHeight {
  self.accessibilityElementsHidden = self.expanded;
  self.menuView.accessibilityViewIsModal = self.expanded && self.ready;
  CGFloat height = self.collapsedHeight + KNNaviBottomRecenterHeight + self.bottomInset;
  if (self.ready && !self.failed && self.shortcutsReady) {
    CGFloat shortcutHeight = self.landscapeShortcutBottom + kShortcutSize + (self.landscapeShortcutStep > 0 ? 0 : kShortcutStep);
    height = self.landscape ? MAX(height, shortcutHeight) : kShortcutBottom + kShortcutHeight;
    if (self.landscape && self.zoomSurfaceReady) height = MAX(height, self.collapsedHeight + self.bottomInset + 112);
  }
  if (self.onHeight) self.onHeight(height);
}
- (void)updateState:(NSDictionary *)state {
  if ([self.state isEqualToDictionary:state]) return;
  self.state = state;
  [self updateFallbackBar];
  [self publish];
}

- (BOOL)showsShortcuts {
  return self.ready && !self.failed && self.shortcutsReady && ![self.state[@"shortcutsHidden"] boolValue] &&
      [self.state[@"canRouteEdit"] boolValue];
}
- (CGRect)fuelShortcutFrameInChrome:(CGRect)chrome {
  if (self.landscape) {
    return CGRectMake(CGRectGetMinX(chrome) + self.landscapeShortcutStep,
        CGRectGetMaxY(chrome) - self.landscapeShortcutBottom - kShortcutSize, kShortcutSize, kShortcutSize);
  }
  CGFloat top = [self.state[@"showRecenter"] boolValue] ? 80 : 12;
  return CGRectMake(CGRectGetMaxX(chrome) - kShortcutSize,
      CGRectGetMinY(chrome) + top + (self.twoShortcuts ? kShortcutStep : 66), kShortcutSize, kShortcutSize);
}
- (CGRect)fuelShortcutFrame {
  if (self.hidden || ![self showsShortcuts]) return CGRectNull;
  CGRect chrome = UIEdgeInsetsInsetRect(self.bounds, self.lookupContentInsets);
  return [self fuelShortcutFrameInChrome:chrome];
}

- (CGRect)junctionShortcutFrame {
  CGRect fuel = self.fuelShortcutFrame;
  if (!self.landscape || CGRectIsEmpty(fuel)) return fuel;
  CGFloat step = self.landscapeShortcutStep;
  CGRect search = CGRectOffset(fuel, -step, step > 0 ? 0 : -kShortcutStep);
  CGRect controls = CGRectUnion(search, fuel);
  return self.twoShortcuts ? controls : CGRectUnion(controls, CGRectOffset(fuel, step > 0 ? step : kShortcutStep, 0));
}

- (CGRect)portraitLastShortcutFrame {
  if (self.landscape) return CGRectNull;
  CGRect fuel = self.fuelShortcutFrame;
  return self.twoShortcuts || CGRectIsEmpty(fuel) ? fuel : CGRectOffset(fuel, 0, kShortcutStep);
}

- (BOOL)pointInside:(CGPoint)point withEvent:(UIEvent *)event {
  if (self.lookupOpen) return [super pointInside:point withEvent:event];
  CGRect chrome = UIEdgeInsetsInsetRect(self.bounds, self.lookupContentInsets);
  if (!CGRectContainsPoint(chrome, point)) return NO;
  point.x -= CGRectGetMinX(chrome);
  point.y -= CGRectGetMinY(chrome);
  CGFloat barTop = MAX(0, CGRectGetHeight(chrome) - self.collapsedHeight - self.bottomInset);
  if (point.y < barTop) {
    CGFloat recenterTop = barTop - KNNaviBottomRecenterHeight;
    BOOL browsing = [self.state[@"showRecenter"] boolValue];
    BOOL recenter = !self.failed && browsing && point.y >= recenterTop &&
        point.y < recenterTop + 44 && fabs(point.x - CGRectGetWidth(chrome) / 2) <= 66;
    CGFloat column = CGRectGetWidth(chrome) - kShortcutSize;
    CGFloat top = browsing ? 80 : 12;
    CGFloat rowTop = CGRectGetHeight(chrome) - self.landscapeShortcutBottom - kShortcutSize;
    CGFloat step = self.landscapeShortcutStep;
    CGRect first = self.landscape ? CGRectMake(0, rowTop - (step > 0 ? 0 : kShortcutStep), kShortcutSize, kShortcutSize)
                                  : CGRectMake(column, top, kShortcutSize, kShortcutSize);
    CGRect second = [self fuelShortcutFrameInChrome:(CGRect){CGPointZero, chrome.size}];
    CGRect third = self.landscape ? CGRectMake(step > 0 ? 2 * step : kShortcutStep, rowTop, kShortcutSize, kShortcutSize)
                                  : CGRectMake(column, top + 120, kShortcutSize, kShortcutSize);
    BOOL shortcut = !self.expanded && [self showsShortcuts] && ![self.state[@"busy"] boolValue] && !self.state[@"status"] &&
        (CGRectContainsPoint(first, point) || CGRectContainsPoint(second, point) ||
         (!self.twoShortcuts && CGRectContainsPoint(third, point)));
    CGFloat zoomBottom = barTop - 8;
    BOOL zoom = self.ready && !self.failed && self.zoomSurfaceReady && !self.expanded && [self.state[@"showZoom"] boolValue] &&
        (CGRectContainsPoint(CGRectMake(column, zoomBottom - 104, 48, 48), point) ||
         CGRectContainsPoint(CGRectMake(column, zoomBottom - 48, 48, 48), point));
    if (!recenter && !shortcut && !zoom) return NO;
  }
  return YES;
}
- (NSDictionary *)snapshotForMenu:(BOOL)menu {
  // GPS·시간 변경은 숨겨진 메뉴를 다시 그리지 않고 음량 변경은 하단 바에 보내지 않는다.
  NSMutableDictionary *state = [self.state mutableCopy];
  if (menu) {
    state = [@{@"volume":self.state[@"volume"] ?: @1,
               @"canRouteEdit":self.state[@"canRouteEdit"] ?: @NO,
               @"busy":self.state[@"busy"] ?: @NO} mutableCopy];
  } else {
    [state removeObjectForKey:@"volume"];
  }
  return @{@"token":self.token, @"menu":@(menu), @"expanded":@(self.expanded), @"landscape":@(self.landscape),
           @"landscapeLeadingInset":@(self.landscapeLeadingInset), @"dockLandscapeFooter":@(self.dockLandscapeFooter),
           @"lookupLeftInset":@(menu ? 0 : self.lookupContentInsets.left),
           @"lookupRightInset":@(menu ? 0 : self.lookupContentInsets.right),
           @"lookupBottomInset":@(menu ? 0 : self.lookupContentInsets.bottom),
           @"bottomInset":@(menu ? self.menuBottomInset : self.bottomInset), @"state":state};
}
- (void)publish {
  if (self.invalidated || self.failed || !surfaceEvent) return;
  if (self.footerReady) {
    NSDictionary *footer = [self snapshotForMenu:NO];
    if (![self.lastFooterSnapshot isEqual:footer]) {
      self.lastFooterSnapshot = footer;
      surfaceEvent(footer);
    }
  }
  if (self.menuReady) {
    NSDictionary *menu = [self snapshotForMenu:YES];
    if (![self.lastMenuSnapshot isEqual:menu]) {
      self.lastMenuSnapshot = menu;
      surfaceEvent(menu);
    }
  }
}
- (BOOL)accessibilityPerformEscape {
  if (!self.expanded) return NO;
  [self collapse]; return YES;
}
- (void)setMenuOpen:(BOOL)open {
  if (self.expanded == open) return;
  self.expanded = open;
  [self publishHeight]; [self publish];
  if (self.onMenuVisibility) self.onMenuVisibility(open);
}
- (void)showToast:(NSString *)message {
  if (!self.ready || self.invalidated || self.failed || !surfaceEvent) return;
  surfaceEvent(@{@"token":self.token, @"menu":@(self.expanded), @"toast":message});
}
- (void)collapse { [self setMenuOpen:NO]; }
- (void)invalidate {
  if (self.invalidated) return;
  self.invalidated = YES;
  self.ready = NO;
  [self detachSurfaces];
  [self.fallbackPlaceTimer invalidate]; self.fallbackPlaceTimer = nil;
  [self.fallbackBar removeFromSuperview]; self.fallbackBar = nil;
  self.onAction = nil; self.onHeight = nil; self.onFailure = nil; self.onMenuVisibility = nil;
}
@end
