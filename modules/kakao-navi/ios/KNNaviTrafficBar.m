#import "KNNaviTrafficBar.h"
#import "KNNaviTheme.h"

NSArray<NSNumber *> *KNNaviTrafficStates(KNLocation *location, SInt32 remainingDistance) {
  if (!location || remainingDistance <= 0) return @[];
  NSUInteger count = MIN(48, remainingDistance);
  NSMutableArray<NSNumber *> *states = [NSMutableArray arrayWithCapacity:count];
  KNLocation *from = location;
  for (NSUInteger i = 0; i < count; i++) {
    SInt32 start = (SInt32)((int64_t)remainingDistance * i / count);
    SInt32 end = (SInt32)((int64_t)remainingDistance * (i + 1) / count);
    // 직전 끝점에서 전진해 긴 경로를 표본 수만큼 처음부터 다시 순회하지 않는다.
    KNLocation *to = from ? [from locationAfterDist:end - start] : [location locationAfterDist:end];
    KNTrafficState state = KNTrafficState_Unknown;
    // SDK가 끝점을 찾지 못하거나 목적지에서 잘라낸 구간을 원활로 추정하지 않는다.
    if (from && to && llabs((int64_t)[from distToLocation:to] - (end - start)) <= MAX(3, (end - start) / 10)) {
      SInt32 encoded = [from avrSpeedAndTrafStToLocation:to];
      SInt32 value = encoded >= 0 ? encoded % 10 : -1;
      if (value >= KNTrafficState_Unknown && value <= KNTrafficState_Blocked) state = value;
    }
    [states addObject:@(state)];
    from = to;
  }
  return states;
}

static const CGFloat kMinimumCompactRailHeight = 32;
static const CGFloat kMarkerDiameter = 26;
static const CGFloat kMarkerOutset = 2;

CGRect KNNaviTrafficBarFrame(CGRect safeBounds, CGFloat top, CGFloat bottom, BOOL landscape) {
  if (CGRectIsEmpty(safeBounds) || !isfinite(top) || !isfinite(bottom)) return CGRectZero;
  top = MAX(CGRectGetMinY(safeBounds), top) + (landscape ? 8 : 16);
  bottom = MIN(CGRectGetMaxY(safeBounds), bottom) - 8;
  CGFloat available = bottom - top;
  if (available < 112 || safeBounds.size.width < 48) return CGRectZero;
  return CGRectMake(CGRectGetMaxX(safeBounds) - 36, top, 24, available);
}

CGRect KNNaviTrafficBarFrameAvoiding(CGRect frame, CGRect obstacle) {
  if (CGRectIsEmpty(frame) || CGRectIsEmpty(obstacle) ||
      CGRectGetMaxX(obstacle) <= CGRectGetMinX(frame) || CGRectGetMinX(obstacle) >= CGRectGetMaxX(frame) ||
      CGRectGetMinY(obstacle) >= CGRectGetMaxY(frame)) return frame;
  // 하단은 고정하고 위치 마커와 교통색을 구분할 공간을 남긴다.
  CGFloat top = MAX(CGRectGetMinY(frame), CGRectGetMaxY(obstacle) + 8);
  CGFloat height = CGRectGetMaxY(frame) - top;
  return height < kMinimumCompactRailHeight ? CGRectZero : CGRectMake(CGRectGetMinX(frame), top, CGRectGetWidth(frame), height);
}

CGRect KNNaviTrafficBarDrawingFrame(CGRect frame) {
  // 트랙 배치는 유지하고 커진 위치 아이콘이 양끝에서 잘리지 않을 공간을 둔다.
  return CGRectIsEmpty(frame) ? frame : CGRectInset(frame, -kMarkerOutset, -kMarkerOutset);
}

@interface KNNaviTrafficBar ()
@property(nonatomic, copy, readwrite) NSArray<NSNumber *> *states;
@property(nonatomic) NSTimeInterval sampledAt;
@property(nonatomic) SInt32 remainingDistance;
@property(nonatomic) CGFloat remainingFraction;
@property(nonatomic) CGFloat sampledFraction;
@property(nonatomic, readwrite) BOOL hasVerifiedPosition;
@property(nonatomic) BOOL progressRestartAllowed;
@property(nonatomic) SInt32 completedDistance;
@property(nonatomic) NSTimeInterval progressTime;
@property(nonatomic, strong) CADisplayLink *progressLink;
@property(nonatomic) NSTimeInterval animationStart;
@property(nonatomic) CGFloat animationFrom;
@property(nonatomic) CGFloat animatedFraction;
@end

@implementation KNNaviTrafficBar
- (instancetype)initWithFrame:(CGRect)frame {
  if ((self = [super initWithFrame:frame])) {
    self.states = @[];
    _remainingFraction = 1;
    _positionAvailable = YES;
    self.backgroundColor = UIColor.clearColor;
    self.opaque = NO;
    self.hidden = YES;
    self.userInteractionEnabled = NO;
    self.isAccessibilityElement = YES;
    self.accessibilityTraits = UIAccessibilityTraitStaticText;
    [self updateAccessibilityValue];
    self.accessibilityIdentifier = @"guide-route-traffic-bar";
  }
  return self;
}
- (CGFloat)positionY {
  CGFloat fraction = self.progressLink ? self.animatedFraction : self.remainingFraction;
  return kMarkerDiameter / 2 + MAX(0, self.bounds.size.height - kMarkerDiameter) * fraction;
}
- (void)stopProgressAnimation {
  [self.progressLink invalidate];
  self.progressLink = nil;
}
- (void)animateProgress:(CADisplayLink *)link {
  CGFloat progress = MIN(MAX((link.timestamp - self.animationStart) / .3, 0), 1);
  CGFloat ease = 1 - (1 - progress) * (1 - progress) * (1 - progress);
  self.animatedFraction = self.animationFrom + (self.remainingFraction - self.animationFrom) * ease;
  if (progress == 1) [self stopProgressAnimation];
  [self setNeedsDisplay];
}
- (void)didMoveToWindow {
  [super didMoveToWindow];
  if (!self.window) [self stopProgressAnimation];
}
- (void)layoutSubviews {
  [super layoutSubviews];
  [self setNeedsDisplay];
}
- (void)setMapDarkMode:(BOOL)mapDarkMode {
  if (_mapDarkMode == mapDarkMode) return;
  _mapDarkMode = mapDarkMode;
  [self setNeedsDisplay];
}
- (void)setVisible:(BOOL)visible animated:(BOOL)animated {
  CGFloat target = visible ? 1 : 0;
  CGFloat exitX = MAX(36, CGRectGetMaxX(self.superview.bounds) - self.center.x + self.bounds.size.width / 2);
  CGAffineTransform offscreen = CGAffineTransformMakeTranslation(exitX, 0);
  CGAffineTransform transform = visible ? CGAffineTransformIdentity : offscreen;
  self.isAccessibilityElement = visible;
  if (!animated || UIAccessibilityIsReduceMotionEnabled()) {
    [self.layer removeAllAnimations];
    self.alpha = target;
    self.transform = transform;
    self.hidden = !visible;
    return;
  }
  if (!visible && self.hidden) return;
  if (!self.hidden && self.alpha == target && CGAffineTransformEqualToTransform(self.transform, transform)) return;
  if (visible && self.hidden) {
    self.alpha = 0;
    self.transform = offscreen;
    self.hidden = NO;
  }
  [UIView animateWithDuration:0.22 delay:0
      options:UIViewAnimationOptionBeginFromCurrentState | UIViewAnimationOptionAllowUserInteraction
      animations:^{ self.alpha = target; self.transform = transform; }
      completion:^(BOOL finished) {
        if (finished && self.alpha == 0) self.hidden = YES;
      }];
}

- (void)reset {
  [self stopProgressAnimation];
  self.states = @[];
  self.sampledAt = 0;
  self.remainingDistance = 0;
  self.remainingFraction = 1;
  self.sampledFraction = 1;
  self.hasVerifiedPosition = NO;
  self.progressRestartAllowed = NO;
  self.completedDistance = 0;
  self.progressTime = 0;
  self.accessibilityValue = nil;
  [self setVisible:NO animated:NO];
  [self setNeedsDisplay];
}
- (void)setPositionAvailable:(BOOL)available {
  if (_positionAvailable == available) return;
  _positionAvailable = available;
  self.sampledAt = -INFINITY;
  [self updateAccessibilityValue];
  [self setNeedsDisplay];
}
- (void)resampleOnNextPosition {
  self.sampledAt = -INFINITY;
}
- (void)allowProgressRestart {
  self.progressRestartAllowed = YES;
  [self resampleOnNextPosition];
}
- (void)setVehicleGPSValid:(BOOL)valid {
  if (_vehicleGPSValid == valid) return;
  _vehicleGPSValid = valid;
  [self updateAccessibilityValue];
  [self setNeedsDisplay];
}
- (BOOL)updateFromLocation:(KNLocation *)location remainingDistance:(SInt32)distance totalDistance:(SInt32)total time:(NSTimeInterval)time {
  if (!location || distance <= 0 || distance > total || !isfinite(time)) return NO;
  CGFloat fraction = distance / (CGFloat)total;
  BOOL wasVerified = self.hasVerifiedPosition;
  if (self.positionAvailable) {
    SInt32 completed = total - distance;
    if (self.hasVerifiedPosition && !self.progressRestartAllowed) {
      NSTimeInterval elapsed = time - self.progressTime;
      if (elapsed < 0 || fraction > self.remainingFraction ||
          (elapsed == 0 && fraction != self.remainingFraction) ||
          completed - self.completedDistance > 25 + 60 * elapsed) return NO;
    }
    self.hasVerifiedPosition = YES;
    self.progressRestartAllowed = NO;
    self.progressTime = time;
    self.completedDistance = completed;
  } else {
    if (self.hasVerifiedPosition) return NO;
    fraction = 1;
  }
  if (fraction != self.remainingFraction) {
    CGFloat current = self.progressLink ? self.animatedFraction : self.remainingFraction;
    self.remainingFraction = fraction;
    if (wasVerified && self.window && !self.hidden &&
        UIView.areAnimationsEnabled && !UIAccessibilityIsReduceMotionEnabled()) {
      self.animationFrom = current;
      self.animatedFraction = current;
      self.animationStart = CACurrentMediaTime();
      if (!self.progressLink) {
        self.progressLink = [CADisplayLink displayLinkWithTarget:self selector:@selector(animateProgress:)];
        [self.progressLink addToRunLoop:NSRunLoop.mainRunLoop forMode:NSRunLoopCommonModes];
      }
    } else [self stopProgressAnimation];
    [self setNeedsDisplay];
  }
  // 위치 화살표는 표본 재조회 간격과 별개로 매 GPS에서 움직인다.
  if (self.states.count && time >= self.sampledAt && time - self.sampledAt < 10 &&
      llabs((int64_t)distance - self.remainingDistance) < MAX(100, self.remainingDistance / 48)) return YES;
  self.states = KNNaviTrafficStates(location, distance);
  self.remainingDistance = distance;
  self.sampledFraction = fraction;
  self.sampledAt = time;
  [self updateAccessibilityValue];
  [self setNeedsDisplay];
  return YES;
}
- (void)updateAccessibilityValue {
  self.accessibilityLabel = self.positionAvailable ? @"남은 경로 교통 흐름" : @"경로 교통 흐름";
  self.accessibilityHint = !self.vehicleGPSValid ? @"GPS 수신 대기 중입니다. 마지막으로 확인한 구간의 평균 교통 상황입니다." :
      !self.positionAvailable ? @"경로에서 현재 위치를 확인 중입니다. 마지막으로 확인한 구간의 평균 교통 상황입니다." :
      @"아래가 출발지, 위가 목적지입니다. 화살표는 현재 위치입니다. 구간별 평균 교통 상황입니다.";
  if (!self.states.count) { self.accessibilityValue = nil; return; }
  SInt32 distance = self.remainingDistance;
  NSString *label = self.positionAvailable ? @"목적지까지" : @"확인된 구간 길이";
  NSString *length = distance >= 1000 ? [NSString stringWithFormat:@"%@ %.1f킬로미터", label, distance / 1000.0] :
      [NSString stringWithFormat:@"%@ %d미터", label, (int)distance];
  NSArray<NSString *> *names = @[@"교통정보 없음", @"정체", @"지체", @"서행", @"원활", @"통행 불가"];
  NSMutableArray<NSString *> *summary = [NSMutableArray arrayWithObject:length];
  if (!self.vehicleGPSValid) [summary insertObject:@"GPS 수신 대기" atIndex:0];
  else if (!self.positionAvailable) [summary insertObject:@"경로 위치 확인 중" atIndex:0];
  for (NSUInteger state = 0; state < names.count; state++) {
    NSUInteger count = 0;
    for (NSNumber *value in self.states) if (value.unsignedIntegerValue == state) count++;
    if (count) [summary addObject:[NSString stringWithFormat:@"%@ 약 %.0f퍼센트", names[state], 100.0 * count / self.states.count]];
  }
  self.accessibilityValue = [summary componentsJoinedByString:@", "];
}
- (UIColor *)colorForState:(KNTrafficState)state lineColors:(KNRouteColors *)lineColors {
  switch (state) {
    case KNTrafficState_Red: return lineColors.trafficJamVeryHeavy;
    case KNTrafficState_Yellow: return lineColors.trafficJamHeavy;
    case KNTrafficState_Green: return lineColors.trafficJamModerate;
    case KNTrafficState_Blue: return lineColors.normal;
    case KNTrafficState_Blocked: return lineColors.blocked;
    default: return lineColors.unknown;
  }
}
- (void)drawRect:(CGRect)rect {
  const CGFloat trackRadius = 6;
  CGFloat railHeight = self.bounds.size.height - 2 * kMarkerOutset;
  // 짧은 막대에서 위치 아이콘이 가운데 있어도 위아래의 교통색을 남긴다.
  CGFloat trackInset = kMarkerOutset + MIN(11, MAX(1, (railHeight - 30) / 2));
  CGRect outer = CGRectMake(CGRectGetMidX(self.bounds) - trackRadius, trackInset, trackRadius * 2,
                            MAX(0, self.bounds.size.height - 2 * trackInset));
  [UIColor.whiteColor setFill];
  [[UIBezierPath bezierPathWithRoundedRect:outer cornerRadius:trackRadius] fill];
  CGRect track = CGRectInset(outer, 1.5, 1.5);
  CGContextRef context = UIGraphicsGetCurrentContext();
  CGContextSaveGState(context);
  [[UIBezierPath bezierPathWithRoundedRect:track cornerRadius:trackRadius - 1.5] addClip];
  // 캐시된 색 구간을 경로 거리 기준으로 배치하고 통과한 부분은 가린다.
  [[UIColor colorWithRed:0xA1 / 255.0 green:0xA8 / 255.0 blue:0xB1 / 255.0 alpha:1] setFill];
  UIRectFill(track);
  CGRect live = track;
  live.size.height *= self.progressLink ? self.animatedFraction : self.remainingFraction;
  CGContextClipToRect(context, live);
  KNRouteColors *lineColors = (self.mapDarkMode ?
      [KNNaviTheme routeThemeNight] : [KNNaviTheme routeThemeDay]).lineColors;
  [lineColors.unknown setFill];
  UIRectFill(live);
  NSUInteger count = self.states.count;
  CGFloat sampledHeight = track.size.height * self.sampledFraction;
  CGFloat sampledBottom = CGRectGetMinY(track) + sampledHeight;
  for (NSUInteger i = 0; i < count; i++) {
    CGRect segment = CGRectMake(track.origin.x, sampledBottom - sampledHeight * (i + 1) / count,
                                track.size.width, sampledHeight / count + 0.5);
    [[self colorForState:self.states[i].intValue lineColors:lineColors] setFill];
    UIRectFill(segment);
    if (self.states[i].intValue == KNTrafficState_Blocked) {
      CGContextSaveGState(context);
      CGContextClipToRect(context, segment);
      [UIColor.whiteColor setStroke];
      for (CGFloat y = CGRectGetMinY(segment); y < CGRectGetMaxY(segment); y += 6) {
        UIBezierPath *line = [UIBezierPath bezierPath];
        [line moveToPoint:CGPointMake(CGRectGetMinX(segment), y + 4)];
        [line addLineToPoint:CGPointMake(CGRectGetMaxX(segment), y)];
        [line stroke];
      }
      CGContextRestoreGState(context);
    }
  }
  CGContextRestoreGState(context);
  // 첫 매칭 전에는 출발점 위치에서 지도 자차와 같은 GPS 색으로 표시한다.
  CGPoint center = CGPointMake(CGRectGetMidX(self.bounds), [self positionY]);
  CGFloat radius = kMarkerDiameter / 2;
  CGRect position = CGRectMake(center.x - radius, center.y - radius, kMarkerDiameter, kMarkerDiameter);
  UIBezierPath *circle = [UIBezierPath bezierPathWithOvalInRect:CGRectInset(position, 0.75, 0.75)];
  CGContextSaveGState(context);
  CGContextSetShadowWithColor(context, CGSizeMake(0, 1), 2, [UIColor colorWithWhite:0 alpha:0.2].CGColor);
  [UIColor.whiteColor setFill];
  [circle fill];
  CGContextRestoreGState(context);
  UIColor *accent = [KNNaviTheme vehicleAccentForGPSValid:self.vehicleGPSValid];
  [accent setStroke];
  circle.lineWidth = 1.5;
  [circle stroke];
  [accent setFill];
  [[KNNaviTheme vehicleArrowAtCenter:center diameter:position.size.width] fill];
}
@end
