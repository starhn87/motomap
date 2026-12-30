#import "KNNaviRouteView.h"
#import "KNNaviHiddenViews.h"
#import "KNNaviTheme.h"
#import "KNNaviTrafficBar.h"
#import "KNNaviLaneRules.h"
#import <KNSDK/KNComponentView.h>
#import <KNSDK/KNLane.h>
#import <KNSDK/KNMapView.h>
#import <KNSDK/KNMapUserLocation.h>
#import <KNSDK/KNGPSData.h>
#import <math.h>
#import <objc/message.h>
#import <objc/runtime.h>
#import <string.h>
#import <stdlib.h>

// 공개 화면 설정에는 안전운행 비활성화가 없다. 고정한 KNSDK 1.12.14의
// 모드 렌더 경계만 하위 클래스에서 제한하며 다른 SDK 인스턴스는 변경하지 않는다.
@interface KNNaviView (MotoMapModeBoundary)
- (void)naviMode:(NSUInteger)mode;
// 돌발 표지와 지도 핀을 누르면 SDK가 자기 자신에게 보내는 신호. 이름의 오타도 SDK 그대로다.
- (void)roadEventBtnView:(UIView *)button roadEvent:(KNRoadEvent *)event;
- (void)naviMapView:(KNNaviMapView *)mapView roadEvet:(KNRoadEvent *)event;
@end

// 고정된 SDK의 경로 참조를 읽는다. 다른 경로의 위치도 남은 거리 계산에서 양수를 반환할 수 있다.
@interface KNLocation (MotoMapRouteIdentity)
@property(nonatomic, readonly, nullable) KNRoute *route;
@end

BOOL KNNaviLocationBelongsToRoute(KNLocation *location, KNRoute *route) {
  if (!location || !route) return NO;
  if ([location respondsToSelector:@selector(route)]) return location.route == route;
  // 비공개 접근이 사라진 SDK에서는 공개 거리 범위만 확인한다. 지시는 아래에서 좌표까지 대조한다.
  SInt32 remaining = [route remainDistFromLocation:location];
  return remaining >= 0 && remaining <= route.totalDist;
}

BOOL KNNaviRouteContainsDirection(KNRoute *route, KNDirection *direction) {
  if (!route || !direction.location) return NO;
  SInt32 remaining = [route remainDistFromLocation:direction.location];
  DoublePoint point = direction.location.pos;
  // 같은 지점도 경로 객체에 따라 남은 거리가 1m 다르게 반올림된다(실측).
  for (KNDirection *candidate in route.mainDirectionList) {
    DoublePoint other = candidate.location.pos;
    if (candidate.rgCode == direction.rgCode && fabs(other.x - point.x) < 1 && fabs(other.y - point.y) < 1 &&
        abs([route remainDistFromLocation:candidate.location] - remaining) <= 2) return YES;
  }
  return NO;
}

static BOOL DirectionBelongsToRoute(KNDirection *direction, KNRoute *route) {
  // 비공개 접근이 사라져도 경로의 안내 지점과 일치하는 지시는 계속 표시한다.
  if (![direction.location respondsToSelector:@selector(route)]) return KNNaviRouteContainsDirection(route, direction);
  return KNNaviLocationBelongsToRoute(direction.location, route);
}

// 화살표와 거리는 SDK 카드가 직접 그린다. 앱이 먼저 읽은 지시도 같은 카드에 넣는다.
@interface UIView (MotoMapDirectionCard)
- (KNDirection *)direction;
- (void)setDirection:(KNDirection *)direction;
@end

NSString * const KNNaviReroutingStatus = @"경로 재탐색 중";
NSString * const KNNaviOffRouteStatus = @"경로 이탈";
static NSString * const kNextPointTitle = @"다음 지점";

@implementation KNNaviRouteTurn
@end

// 회전 카드가 한 상태에서 멈췄을 때의 거리와 문구 자리. 좌표는 모두 카드(banner) 기준이다.
@interface MotoMapDirectionText : NSObject <NSCopying>
@property(nonatomic) CGSize viewport;
@property(nonatomic) CGRect card;
@property(nonatomic) CGRect icon;
@property(nonatomic) CGRect background;
@property(nonatomic, copy) NSAttributedString *distance; // 상태 문구만 있으면 nil
@property(nonatomic) CGRect distanceFrame;
@property(nonatomic) NSTextAlignment distanceAlignment;
@property(nonatomic) CGFloat distanceMinimumScale;
@property(nonatomic, copy) NSString *title;
@property(nonatomic, copy) NSAttributedString *maneuver;
@property(nonatomic) CGRect maneuverFrame;
@end

@implementation MotoMapDirectionText
- (id)copyWithZone:(NSZone *)zone {
  MotoMapDirectionText *copy = [MotoMapDirectionText new];
  for (NSString *key in @[@"viewport", @"card", @"icon", @"background", @"distance", @"distanceFrame", @"distanceAlignment", @"distanceMinimumScale",
                          @"title", @"maneuver", @"maneuverFrame"]) [copy setValue:[self valueForKey:key] forKey:key];
  return copy;
}
- (BOOL)isEqual:(MotoMapDirectionText *)other {
  return [other isKindOfClass:MotoMapDirectionText.class] && CGSizeEqualToSize(self.viewport, other.viewport) &&
      CGRectEqualToRect(self.card, other.card) && CGRectEqualToRect(self.distanceFrame, other.distanceFrame) &&
      CGRectEqualToRect(self.maneuverFrame, other.maneuverFrame) && [self.maneuver isEqualToAttributedString:other.maneuver] &&
      (self.distance == other.distance || [self.distance isEqualToAttributedString:other.distance]);
}
- (NSUInteger)hash { return self.maneuver.hash; }
@end

// 진행 중인 움직임 하나. 화면에 보이는 값은 목표에서 각 움직임이 아직 못 간 만큼을 뺀 것이다. 도중에 방향이나 폭이 바뀌면
// 보이는 자리를 읽어 다시 시작하지 않고 움직임을 하나 더 얹는다. 읽은 값은 화면에 반영될 때 이미 지난 자리라 카드가 뒤로 튄다.
@interface MotoMapMotionStep : NSObject
@property(nonatomic) CFTimeInterval begin; // 0이면 아직 화면에 넘기지 않아 시작 시각이 정해지지 않았다
@property(nonatomic) CFTimeInterval duration;
@property(nonatomic) CGFloat progress; // 주행(0)과 둘러보기(1) 사이에서 옮길 거리
@property(nonatomic) CGSize size;      // 주행 카드 크기에서 바뀔 양
@end
@implementation MotoMapMotionStep
@end

// 지금부터 끝날 때까지 1/120초 간격으로 편 진행도와 카드 자리.
@interface MotoMapMotionFrames : NSObject
@property(nonatomic) CFTimeInterval begin;
@property(nonatomic) CFTimeInterval duration;
@property(nonatomic, copy) NSArray<NSNumber *> *progresses;
@property(nonatomic, copy) NSArray<NSValue *> *cards;
@end
@implementation MotoMapMotionFrames
@end

@interface KNNaviRouteView ()
@property(nonatomic, readwrite) BOOL didBlockSafetyMode;
@property(nonatomic, readwrite) BOOL mapDetached;
@property(nonatomic, strong) UIView *bottomNoticeView;
@property(nonatomic, strong) UIView *bottomNoticeTitle;
@property(nonatomic, strong) UILabel *bottomNoticeLabel;
@property(nonatomic, strong) KNNaviHiddenViews *bottomNoticeLock;
@property(nonatomic, strong) KNNaviHiddenViews *laneLock;
@property(nonatomic, strong) KNNaviHiddenViews *compassLock;
@property(nonatomic, strong) UIView *directionStatusBackground;
@property(nonatomic, strong) CAShapeLayer *directionMask;
@property(nonatomic, strong) CALayer *directionShadow;
@property(nonatomic, strong) CAShapeLayer *nextDirectionBacking;
@property(nonatomic, strong) CAShapeLayer *currentDirectionBacking;
@property(nonatomic, copy) NSString *maneuverTitle;
@property(nonatomic, copy) NSString *maneuverFallback; // 제목이 한 줄에 안 들어갈 때 대신 쓰는 짧은 동작 이름
@property(nonatomic, copy) NSString *maneuverStatus;
@property(nonatomic) BOOL maneuverArrowHidden; // 제목에 맞는 그림이 없어 거리와 제목만 보이는 중
@property(nonatomic, copy) NSString *writtenDistance; // 앱이 직접 채운 거리 글자. SDK가 다시 쓰면 지운다
@property(nonatomic, copy) NSAttributedString *sdkDistanceSample; // SDK가 마지막으로 쓴 거리 글자. 직접 채울 때 글꼴을 빌린다
@property(nonatomic) BOOL nextDirectionUnconfirmed;
@property(nonatomic, strong) KNNaviHiddenViews *directionIconLock;
@property(nonatomic, strong) UILabel *drivingManeuver;
@property(nonatomic, strong) UILabel *outgoingManeuver; // 카드 폭이 바뀌는 동안 먼저 사라지는 이전 문구
@property(nonatomic, strong) UILabel *browsingDistance;
@property(nonatomic, strong) UILabel *browsingManeuver;
// 둘러보기 전환에서 거리와 문구를 한 글자씩 옮겨 그리는 층(NAV-207). 접근성에는 없고, 실제 라벨은 그동안 그리지만 않는다.
@property(nonatomic, strong) CALayer *directionMotion;
@property(nonatomic) BOOL mapStateChanging; // SDK가 지도 상태를 바꾸며 카드를 임시 크기로 배치하는 중
@property(nonatomic, strong) MotoMapDirectionText *drivingText;
@property(nonatomic, strong) MotoMapDirectionText *browsingText;
@property(nonatomic, strong) MotoMapDirectionText *movingText; // 지금 움직임을 만든 글자
@property(nonatomic, strong) MotoMapDirectionText *shownText; // 마지막으로 배치한 카드
@property(nonatomic, copy) NSArray<MotoMapMotionStep *> *motionSteps;
@property(nonatomic) BOOL maneuverLeaving; // 복귀 도중 문구가 바뀌어 옮기던 이전 문구만 사라지는 중
@property(nonatomic, readonly) UILabel *distanceLabel;
@property(nonatomic, strong) NSDate *lastSpeedAt;
@property(nonatomic, weak) UIView *speedMeter;
@property(nonatomic, weak) UIView *speedLimitSign;
@property(nonatomic) CGPoint speedDockOffset;
@property(nonatomic, weak) UIView *landscapeMap;
@property(nonatomic) CGAffineTransform landscapeMapTransform;
@property(nonatomic) CGFloat vehicleImageDiameter;
@property(nonatomic, copy, nullable) NSArray<UIImage *> *resizedVehicleImages;
@property(nonatomic) BOOL directionTransitionPending;
// ‘동작 줄이기’에서 카드 폭을 검색 버튼 앞에 붙잡아 둘 시각. 배치하기 전에는 음수다.
@property(nonatomic) CFTimeInterval shortcutHoldUntil;
@property(nonatomic) CFTimeInterval nextDirectionRevealAt;
@property(nonatomic, copy) NSString *lastBottomNotice;
@property(nonatomic, weak) UIView *shiftedJunctionPopup;
@property(nonatomic) CGPoint shiftedJunctionCenter;
@property(nonatomic) CGPoint junctionShift;
@property(nonatomic, weak) UIView *resizedJunctionPopup;
@property(nonatomic, strong) KNNaviHiddenViews *junctionSpaceLock;
@property(nonatomic) CGRect placedJunctionFrame;
@property(nonatomic) CGRect junctionVehicleReservation;
@property(nonatomic) CGRect junctionVehicleViewport;
@property(nonatomic) CGRect nativeJunctionFrame;
@property(nonatomic) CGRect nativeJunctionArtwork;
@property(nonatomic) CGRect nativeJunctionClose;
@property(nonatomic) BOOL layingOutSDK;
@property(nonatomic) CATransform3D centerTurnTransform;
@property(nonatomic) CATransform3D centerTurnSDKTransform;
@property(nonatomic) BOOL centerTurnAdjusted;
@property(nonatomic, strong) KNNaviHiddenViews *centerTurnLock;
@property(nonatomic, strong) KNNaviHiddenViews *guidanceLock;
@property(nonatomic) CGRect landscapeCenterTurnFrame;
@property(nonatomic) CGFloat landscapeLaneVehicleX;
@property(nonatomic) BOOL landscapeAlignmentPending;
@property(nonatomic, readwrite) CGRect reservedJunctionArtworkFrame;
@property(nonatomic, readwrite) CGRect reservedJunctionCloseFrame;
@property(nonatomic, strong) KNRoadEvent *heldRoadEvent; // 마지막으로 보인 돌발 정보
@property(nonatomic) BOOL roadSignRaised; // 차로 등이 자리를 차지해 위로 올린 상태. 안내 지점이 바뀔 때까지 유지한다
@property(nonatomic) CGSize roadSignViewport;
@property(nonatomic) CFTimeInterval roadSignViewportAt; // 화면 방향이 바뀐 시각. 직후의 차로와 자차 자리는 임시다
@property(nonatomic) CGRect nativeRoadEventPopup;
@property(nonatomic, strong) CALayer *coveredTurnMask;
@property(nonatomic) CGRect placedRoadEventPopup; // 설명 창을 놓은 자리. 막히지 않으면 그대로 둔다
@property(nonatomic) DoublePoint roadSignTurn;
@property(nonatomic, strong) NSDate *roadEventUnmatchedAt; // 위치가 활성 경로에서 벗어난 시각
- (void)restoreLandscapeMapTransform;
- (void)updateVehicleImageDiameter:(CGFloat)diameter;
- (void)layoutJunctionImage;
- (void)restoreCenterTurnTransform;
- (void)layoutLandscapeCenterTurn;
- (void)scheduleLandscapeAlignment;
- (CGRect)landscapeJunctionVehicleFrame;
- (CGRect)visibleRoadSignFrame;
- (void)layoutRoadSigns;
@end

static char kBottomNoticeContext;
static char kLaneMaskKey;
static char kLaneBitmapsKey;
static char kLanePixelLimitKey;
static char kLaneDistanceAlignmentKey;
static char kLaneDistanceWidthKey;
static char kLaneDistanceTextKey;
static char kLaneDistancePlainKey;

static Ivar gLaneContainer;
static Ivar gLaneImage;
static Ivar gLaneDistance;
static Ivar gLaneHipass;
static Ivar gLaneBackgroundWidth;
static IMP gOriginalLaneLayout;
static void (*gLabelSetFrame)(id, SEL, CGRect);
static void (*gLabelSetText)(id, SEL, NSString *);
typedef UIImage *(*SDKLaneDraw)(UIView *, SEL, NSArray<KNLane_LaneInfo *> *, NSUInteger, BOOL);
static SDKLaneDraw gOriginalLaneDraw;
static const CGFloat kLaneArtworkHeight = 38;
static const CGFloat kLaneToFooterGap = 12;
static const CGFloat kManeuverMinimumFontSize = 16;
// 주행 회전 카드는 평소 212pt이고, 문구가 제 크기로 안 들어가면 오른쪽 여백을 지킨 채 필요한 만큼 넓힌다(NAV-206).
static const CGFloat kDrivingCardMinimumWidth = 212;
static const CGFloat kLaneArtworkEdgeGap = 8;
static const CGFloat kLaneDistanceOutline = 4;
static const CGFloat kLaneMinimumColumnGap = 4;
static const uint8_t kLaneBackgroundAlpha = 230;
static const uint8_t kLaneDividerMaxChannel = 64;
static const uint8_t kLaneDividerMaxChroma = 12;
static const CGFloat kJunctionToControlGap = 8;
static const CGFloat kLandscapeVehicleDiameter = 60;
static const CGFloat kFooterSideInset = 12; // 하단 바와 화면 가장자리 사이
// SDK가 돌발 표지를 켜는 가장 먼 거리. 전용도로에서 2.1km, 그 밖의 도로에서는 1.1km다.
static const SInt32 kRoadEventRange = 2100;
static Ivar gJunctionPopup;
static Ivar gJunctionArtwork;
static Ivar gJunctionClose;
static IMP gOriginalJunctionLayout;
static IMP gOriginalJunctionShow;

static IMP gOriginalDirectionLayout;
static IMP gOriginalNextDirectionLayout;
static IMP gOriginalMapLayout;
static IMP gOriginalSpeedGPS;
static const NSTimeInterval kSpeedFreshTime = 2;

static void SetSDKSpeed(UIView *meter, SEL selector, KNGPSData *gps) {
  ((void (*)(id, SEL, id))gOriginalSpeedGPS)(meter, selector, gps);
}

static void ShowUnknownSpeed(UIView *meter, SEL selector, KNGPSData *gps) {
  SetSDKSpeed(meter, selector, gps);
  for (UIView *child in meter.subviews) {
    if ([child isKindOfClass:UILabel.class]) ((UILabel *)child).text = @"—";
  }
}

static void MotoMapSpeedGPS(UIView *meter, SEL selector, KNGPSData *gps) {
  UIView *host = meter.superview;
  while (host && ![host isKindOfClass:KNNaviView.class]) host = host.superview;
  if (![host isKindOfClass:KNNaviRouteView.class]) {
    SetSDKSpeed(meter, selector, gps);
    return;
  }
  KNNaviRouteView *routeView = (KNNaviRouteView *)host;
  NSDate *timestamp = gps.timestamp;
  NSTimeInterval age = -timestamp.timeIntervalSinceNow;
  if (gps.valid && gps.speed >= 0 && timestamp && age >= 0 && age < kSpeedFreshTime &&
      (!routeView.lastSpeedAt || [timestamp compare:routeView.lastSpeedAt] == NSOrderedDescending)) {
    routeView.lastSpeedAt = timestamp;
    SetSDKSpeed(meter, selector, gps);
    __weak UIView *weakMeter = meter;
    __weak KNNaviRouteView *weakRouteView = routeView;
    dispatch_after(dispatch_time(DISPATCH_TIME_NOW, (int64_t)((kSpeedFreshTime - age) * NSEC_PER_SEC)),
                   dispatch_get_main_queue(), ^{
      if ([weakRouteView.lastSpeedAt isEqualToDate:timestamp] && weakMeter) ShowUnknownSpeed(weakMeter, selector, nil);
    });
  } else if (!routeView.lastSpeedAt || -routeView.lastSpeedAt.timeIntervalSinceNow >= kSpeedFreshTime) {
    ShowUnknownSpeed(meter, selector, gps);
  }
}

// 지도 둘러보기로 들어가고 돌아올 때의 시간.
static const CFTimeInterval kCurrentDirectionDuration = .27;
// 문구가 바뀌어 회전 카드 폭이 달라질 때의 시간(NAV-206).
static const CFTimeInterval kCardResizeDuration = .27;
static const CFTimeInterval kNextDirectionRevealDelay = .205;
static const CFTimeInterval kNextDirectionRevealDuration = .14;

// KNSDK 1.12.14가 경로의 경유지에 실제로 주는 코드. 공개 헤더에는 KNRGCode_Via(1000)만 있다.
static const NSInteger kRouteViaCode = 1029;

// 여기 문구는 카드를 가장 넓혔을 때 줄이지 않고 한 줄로 들어가야 한다(NAV-206).
NSString *KNNaviManeuverTitle(KNRGCode current, KNRGCode next, NSInteger gapMeters) {
  if (current >= KNRGCode_RotaryDirection_1 && current <= KNRGCode_RotaryDirection_12) return @"로터리 통과";
  if (current >= KNRGCode_RoundaboutDirection_1 && current <= KNRGCode_RoundaboutDirection_12) return @"회전교차로";
  // SDK가 남은 경유지의 이름을 다시 매기므로(‘경유지1’) 번호 없이 표시한다.
  if ((NSInteger)current == kRouteViaCode) return @"경유지";
  switch (current) {
    case KNRGCode_Straight:
      return next == KNRGCode_RightTurn && gapMeters > 0 && gapMeters <= 80 ? @"직진 후 우회전" : @"직진";
    case KNRGCode_LeftTurn: return @"좌회전";
    case KNRGCode_RightTurn: return @"우회전";
    case KNRGCode_UTurn: return @"유턴";
    case KNRGCode_LeftDirection: return @"왼쪽 갈림길";
    case KNRGCode_RightDirection: return @"오른쪽 갈림길";
    case KNRGCode_UnprotectedLeftTurn: return @"비보호 좌회전";
    case KNRGCode_OverPath:
    case KNRGCode_LeftOverPath:
    case KNRGCode_RightOverPath: return @"고가차도 진입";
    case KNRGCode_UnderPath:
    case KNRGCode_LeftUnderPath:
    case KNRGCode_RightUnderPath: return @"지하차도 진입";
    case KNRGCode_OverPathSide:
    case KNRGCode_LeftOverPathSide:
    case KNRGCode_RightOverPathSide: return @"고가차도 옆길";
    case KNRGCode_UnderPathSide:
    case KNRGCode_LeftUnderPathSide:
    case KNRGCode_RightUnderPathSide: return @"지하차도 옆길";
    case KNRGCode_Tunnel:
    case KNRGCode_LeftTunnel:
    case KNRGCode_RightTunnel: return @"터널 진입";
    case KNRGCode_TunnelSide:
    case KNRGCode_LeftTunnelSide:
    case KNRGCode_RightTunnelSide: return @"터널 옆길";
    case KNRGCode_JoinAfterBranch: return @"합류";
    case KNRGCode_LeftStraight: return @"왼쪽 직진";
    case KNRGCode_RightStraight: return @"오른쪽 직진";
    case KNRGCode_Start: return @"출발";
    case KNRGCode_Goal: return @"목적지";
    case KNRGCode_Via: return @"경유지";
    default: return nil;
  }
}

// 방면명과 지점명이 없을 때 쓰는 동작 이름. 이런 지점을 건너뛰면 실제 출구를 놓칠 수 있다. Android와 같은 문구다.
static NSString *UnnamedManeuverTitle(KNRGCode code) {
  if (code >= KNRGCode_Direction_1 && code <= KNRGCode_Direction_12) {
    return [NSString stringWithFormat:@"%ld시 방향", (long)(code - KNRGCode_Direction_1 + 1)];
  }
  switch (code) {
    case KNRGCode_OutHighway: return @"고속도로 출구";
    case KNRGCode_InHighway: return @"고속도로 입구";
    case KNRGCode_OutCityway: return @"도시고속 출구";
    case KNRGCode_InCityway: return @"도시고속 입구";
    case KNRGCode_LeftOutHighway:
    case KNRGCode_LeftOutCityway: return @"좌측 출구";
    case KNRGCode_RightOutHighway:
    case KNRGCode_RightOutCityway: return @"우측 출구";
    case KNRGCode_LeftInHighway:
    case KNRGCode_LeftInCityway: return @"좌측 입구";
    case KNRGCode_RightInHighway:
    case KNRGCode_RightInCityway: return @"우측 입구";
    case KNRGCode_ChangeLeftHighway: return @"좌측 진입";
    case KNRGCode_ChangeRightHighway: return @"우측 진입";
    case KNRGCode_InFerry: return @"페리항로 입구";
    case KNRGCode_OutFerry: return @"페리항로 출구";
    case KNRGCode_Tollgate:
    case KNRGCode_NonstopTollgate: return @"톨게이트";
    default: return nil;
  }
}

NSString *KNNaviDirectionTitle(KNDirection *direction, KNRGCode next, NSInteger gapMeters) {
  if (!direction) return nil;
  NSString *title = KNNaviManeuverTitle(direction.rgCode, next, gapMeters);
  if (title) return title;
  NSCharacterSet *space = NSCharacterSet.whitespaceAndNewlineCharacterSet;
  for (NSString *name in direction.directionNames) {
    NSString *sign = [name stringByTrimmingCharactersInSet:space];
    if (!sign.length || [sign isEqualToString:@"-"]) continue;
    return [sign hasSuffix:@"방면"] ? sign : [sign stringByAppendingString:@" 방면"];
  }
  NSString *node = [direction.nodeName stringByTrimmingCharactersInSet:space];
  return node.length && ![node isEqualToString:@"-"] ? node : UnnamedManeuverTitle(direction.rgCode);
}

// SDK의 KNToDistStr와 같은 규칙(내림). 공개 헤더에 없는 함수라 직접 부르지 않고 테스트에서 대조한다.
NSString *KNNaviDistanceText(NSInteger meters) {
  meters = MAX(0, meters);
  if (meters < 1000) return [NSString stringWithFormat:@"%ldm", (long)meters];
  if (meters < 10000) return [NSString stringWithFormat:@"%ld.%ldkm", (long)(meters / 1000), (long)(meters / 100 % 10)];
  return [NSString stringWithFormat:@"%ldkm", (long)(meters / 1000)];
}

static CGSize LayoutPortraitSizedNextDirection(UIView *next) {
  UIView *icon = next.subviews.firstObject;
  UIView *distance = next.subviews.lastObject;
  if (![icon isKindOfClass:UIImageView.class] || ![distance isKindOfClass:UILabel.class] ||
      CGRectIsEmpty(icon.frame)) return next.bounds.size;

  // SDK 세로 카드의 36pt 아이콘을 기준으로 동일한 크기와 간격을 적용한다.
  CGFloat scale = CGRectGetWidth(icon.frame) / 36;
  icon.frame = CGRectMake(8 * scale, 4 * scale, 36 * scale, 36 * scale);
  distance.frame = CGRectMake(52 * scale, 11 * scale, 82 * scale, 22 * scale);
  return CGSizeMake(134 * scale, 44 * scale);
}

static NSString * const kNextDirectionReveal = @"motomapNextDirectionFade";

static void CancelNextDirectionReveal(KNNaviRouteView *view) {
  [view.nextDirView.layer removeAnimationForKey:kNextDirectionReveal];
  [view.nextDirectionBacking removeAnimationForKey:kNextDirectionReveal];
}

static void AnimateNextDirectionReveal(CALayer *layer, CFTimeInterval delay, CFTimeInterval remaining) {
  CGFloat progress = MAX(0, 1 - (remaining - delay) / kNextDirectionRevealDuration);
  CGFloat startY = -5 * (1 - progress);
  CAKeyframeAnimation *fade = [CAKeyframeAnimation animationWithKeyPath:@"opacity"];
  CAKeyframeAnimation *slide = [CAKeyframeAnimation animationWithKeyPath:@"transform.translation.y"];
  CAMediaTimingFunction *easeOut = [CAMediaTimingFunction functionWithName:kCAMediaTimingFunctionEaseOut];
  if (delay > 0) {
    // 지연도 같은 애니메이션에 넣어 첫 프레임에서 카드 모양이 먼저 나타나지 않게 한다.
    NSArray<NSNumber *> *times = @[@0, @(delay / remaining), @1];
    fade.keyTimes = slide.keyTimes = times;
    fade.values = @[@(progress), @(progress), @1];
    slide.values = @[@(startY), @(startY), @0];
    NSArray<CAMediaTimingFunction *> *timing = @[
      [CAMediaTimingFunction functionWithName:kCAMediaTimingFunctionLinear], easeOut
    ];
    fade.timingFunctions = slide.timingFunctions = timing;
  } else {
    fade.values = @[@(progress), @1];
    slide.values = @[@(startY), @0];
    fade.timingFunctions = slide.timingFunctions = @[easeOut];
  }
  fade.duration = slide.duration = remaining;
  CAAnimationGroup *reveal = [CAAnimationGroup animation];
  reveal.animations = @[fade, slide];
  reveal.duration = remaining;
  [layer addAnimation:reveal forKey:kNextDirectionReveal];
}

static void HideNextDirectionCard(KNNaviRouteView *view) {
  [CATransaction begin];
  [CATransaction setDisableActions:YES];
  CancelNextDirectionReveal(view);
  view.nextDirView.alpha = 0;
  view.nextDirectionBacking.opacity = 0;
  [CATransaction commit];
}

static void MotoMapNextDirectionLayout(UIView *next, SEL selector) {
  ((void (*)(id, SEL))gOriginalNextDirectionLayout)(next, selector);
  if (![next.superview isKindOfClass:KNNaviRouteView.class]) return;
  KNNaviRouteView *view = (KNNaviRouteView *)next.superview;
  if (view.directionMask && view.curDirView.layer.mask == view.directionMask) {
    if (view.mapDetached || view.directionTransitionPending || !view.maneuverTitle.length ||
        view.nextDirectionUnconfirmed) {
      HideNextDirectionCard(view);
    } else if (next.hidden) {
      // SDK가 글자를 숨기는 순간 배경도 함께 숨긴다. 기본 전환이 붙으면 빈 배경만 0.25초 남는다.
      [CATransaction begin];
      [CATransaction setDisableActions:YES];
      CancelNextDirectionReveal(view);
      view.nextDirectionBacking.opacity = 0;
      [CATransaction commit];
    } else if (!view.nextDirectionBacking.opacity && !CGRectIsEmpty(next.frame)) {
      [view.curDirView setNeedsLayout];
    }
    if (CGRectGetWidth(view.bounds) > CGRectGetHeight(view.bounds)) LayoutPortraitSizedNextDirection(next);
  }
  for (UIView *child in next.subviews) {
    if (![child isKindOfClass:UILabel.class]) continue;
    UILabel *label = (UILabel *)child;
    if (![label.textColor isEqual:UIColor.whiteColor]) label.textColor = UIColor.whiteColor;
  }
}

static UIFont *BrowsingManeuverFont(void) {
  return [UIFont systemFontOfSize:23 weight:UIFontWeightSemibold];
}

// 긴 표기부터: 첫 번째 방면 전체, 괄호 설명 제거, ‘방면’ 제거, 뒤 낱말부터 하나씩 제거.
static NSArray<NSString *> *ManeuverNames(NSString *title) {
  NSString *(^trim)(NSString *) = ^NSString *(NSString *text) {
    return [text stringByTrimmingCharactersInSet:NSCharacterSet.whitespaceAndNewlineCharacterSet];
  };
  NSString *suffix = [title hasSuffix:@"방면"] ? @" 방면" : @"";
  NSString *first = suffix.length ? trim([title substringToIndex:title.length - 2]) : trim(title);
  // 괄호 안의 구분 기호와 ‘3·1로’처럼 숫자 사이의 가운뎃점에서는 이름을 나누지 않는다.
  NSRange separator = [first rangeOfString:@"(?:[,，/]|(?<![0-9])·|·(?![0-9]))(?![^(（\\[]*[)）\\]])" options:NSRegularExpressionSearch];
  if (separator.location != NSNotFound && separator.location > 0) first = trim([first substringToIndex:separator.location]);
  NSString *name = [first stringByReplacingOccurrencesOfString:@"\\s*[(（\\[][^)）\\]]*(?:[)）\\]]|$)" withString:@" "
                                                       options:NSRegularExpressionSearch range:NSMakeRange(0, first.length)];
  name = trim([name stringByReplacingOccurrencesOfString:@"\\s+" withString:@" "
                                               options:NSRegularExpressionSearch range:NSMakeRange(0, name.length)]);
  NSMutableArray<NSString *> *names = [NSMutableArray new];
  if (first.length) [names addObject:[first stringByAppendingString:suffix]];
  if (name.length) [names addObjectsFromArray:@[[name stringByAppendingString:suffix], name]];
  for (NSRange space; (space = [name rangeOfString:@" " options:NSBackwardsSearch]).location != NSNotFound;) {
    name = [name substringToIndex:space.location];
    // ‘시청역 5번’처럼 뒤 낱말이 없으면 뜻이 통하지 않는 끝은 건너뛴다.
    if ([name rangeOfString:@"(?:^|\\s)(?:[0-9]+번?|및|후)$" options:NSRegularExpressionSearch].location == NSNotFound) {
      [names addObject:name];
    }
  }
  return names;
}

// 제목은 항상 한 줄이고 비우지 않는다. 최소 크기로도 들어가는 표기가 없으면 짧은 동작 이름, 그것도 없으면 ‘다음 지점’을 쓴다.
static NSArray<NSString *> *ManeuverCandidates(NSString *title, NSString *fallback) {
  if (!title.length) return @[];
  return [ManeuverNames(title) arrayByAddingObjectsFromArray:@[fallback ?: kNextPointTitle, kNextPointTitle]];
}

static CGFloat ManeuverTextWidth(NSString *text, UIFont *font) {
  return ceil([text sizeWithAttributes:@{NSFontAttributeName: font}].width);
}

// SDK 글꼴은 글자 크기 설정을 따르지 않는다. 하단 패널과 같은 한도로 직접 키운다.
static UIFont *ScaledManeuverFont(UIFont *font, UITraitCollection *traits) {
  CGFloat scale = [UIFontMetrics.defaultMetrics scaledValueForValue:100 compatibleWithTraitCollection:traits] / 100;
  return [font fontWithSize:MAX(kManeuverMinimumFontSize, font.pointSize * MIN(1.15, MAX(1, scale)))];
}

static void FitManeuver(UILabel *label, NSString *title, NSString *fallback, UIFont *base, CGFloat width) {
  NSString *text = nil;
  UIFont *font = base;
  for (NSString *name in ManeuverCandidates(title, fallback)) {
    for (CGFloat size = base.pointSize; ; size = MAX(kManeuverMinimumFontSize, ceil(size * 2) / 2 - .5)) {
      font = [base fontWithSize:size];
      if (ManeuverTextWidth(name, font) <= width) text = name;
      if (text || size <= kManeuverMinimumFontSize) break;
    }
    if (text) break;
  }
  if (![label.font isEqual:font]) label.font = font;
  if (label.text != text && ![label.text isEqualToString:text]) label.text = text;
  // 줄이거나 바꾼 이름도 VoiceOver에서는 전체를 읽는다.
  label.isAccessibilityElement = title.length > 0;
  label.accessibilityLabel = title;
}

// 가장 넓힌 카드에 들어가는 첫 표기를 고르고, 그 표기가 제 크기로 들어가는 만큼 넓힌다. 거리에는 영향받지 않는다.
static CGFloat DrivingCardWidth(NSString *title, NSString *fallback, UIFont *base, CGFloat chrome, CGFloat minimum, CGFloat maximum) {
  UIFont *smallest = [base fontWithSize:kManeuverMinimumFontSize];
  for (NSString *name in ManeuverCandidates(title, fallback)) {
    if (ManeuverTextWidth(name, smallest) > maximum - chrome) continue;
    return MIN(maximum, MAX(minimum, ceil(ManeuverTextWidth(name, base) + chrome)));
  }
  return minimum;
}

// 베지어 (x1, 0, x2, 1)에서 시간 비율이 time일 때 간 거리.
static CGFloat Eased(CGFloat time, CGFloat x1, CGFloat x2) {
  if (time <= 0) return 0;
  if (time >= 1) return 1;
  CGFloat low = 0, high = 1;
  for (NSInteger i = 0; i < 20; i++) {
    CGFloat t = (low + high) / 2, rest = 1 - t;
    if (3 * rest * rest * t * x1 + 3 * rest * t * t * x2 + t * t * t < time) low = t;
    else high = t;
  }
  return 3 * low * low - 2 * low * low * low;
}

static CGFloat EaseInOut(CGFloat time) { return Eased(time, .42, .58); }

// 세로 화면 오른쪽 검색 버튼(GuideShortcuts.tsx)의 자리와 움직임. 끌 때는 먼저 비키고, 돌아올 때는 카드가 비킨 뒤 올라온다.
static const CGFloat kShortcutDiameter = 48;
static const CGFloat kShortcutTravel = 68;
static const CGFloat kShortcutGap = 4;

static CGFloat ShortcutProgress(CFTimeInterval time, BOOL leaving) {
  return leaving ? Eased(time / .18, .2, .2) : EaseInOut((time - .12) / .15);
}

// 아랫변이 bottom인 카드의 오른쪽 끝이 갈 수 있는 곳. 모서리(radius)와 동그란 버튼 사이를 kShortcutGap 이상 띄운다.
static CGFloat CardEdgeBesideShortcut(CGPoint button, CGFloat bottom, CGFloat radius) {
  CGFloat reach = kShortcutDiameter / 2 + radius + kShortcutGap, below = MAX(0, button.y - (bottom - radius));
  return below >= reach ? CGFLOAT_MAX : button.x + radius - sqrt(reach * reach - below * below);
}

static void AnimateManeuverOpacity(CALayer *layer, NSArray<NSNumber *> *values, NSArray<NSNumber *> *times) {
  CAKeyframeAnimation *fade = [CAKeyframeAnimation animationWithKeyPath:@"opacity"];
  fade.values = values;
  fade.keyTimes = times;
  fade.duration = kCardResizeDuration;
  [layer addAnimation:fade forKey:@"opacity"];
}

static void LayoutBrowsingText(KNNaviRouteView *view, UIView *banner, CGRect row, UILabel *distance, NSString *maneuver) {
  NSString *text = distance.attributedText.string ?: distance.text ?: @"";
  NSMutableAttributedString *styled = [[NSMutableAttributedString alloc] initWithString:text attributes:@{
    NSFontAttributeName: [UIFont systemFontOfSize:32 weight:UIFontWeightBold],
    NSForegroundColorAttributeName: UIColor.whiteColor,
  }];
  NSRange unit = [text rangeOfString:@"(?:km|m)$" options:NSRegularExpressionSearch];
  if (unit.location != NSNotFound) {
    [styled addAttribute:NSFontAttributeName value:[UIFont systemFontOfSize:28 weight:UIFontWeightBold] range:unit];
  }
  if (![view.browsingDistance.attributedText isEqualToAttributedString:styled]) view.browsingDistance.attributedText = styled;
  CGFloat distanceWidth = MIN(CGRectGetWidth(row), ceil(styled.size.width));
  CGFloat maneuverStart = CGRectGetMinX(row) + distanceWidth + 8;
  CGRect distanceFrame = CGRectMake(CGRectGetMinX(row), CGRectGetMinY(row), distanceWidth, CGRectGetHeight(row));
  CGRect maneuverFrame = CGRectMake(maneuverStart, CGRectGetMinY(row), MAX(0, CGRectGetMaxX(row) - maneuverStart), CGRectGetHeight(row));
  FitManeuver(view.browsingManeuver, maneuver, view.maneuverFallback, BrowsingManeuverFont(), CGRectGetWidth(maneuverFrame));
  view.browsingDistance.frame = [banner convertRect:distanceFrame toView:view.browsingDistance.superview];
  view.browsingManeuver.frame = [banner convertRect:maneuverFrame toView:view.browsingManeuver.superview];
}

// 한 줄 글자에서 글자 하나의 자리.
@interface MotoMapGlyph : NSObject
@property(nonatomic, strong) NSAttributedString *text;
@property(nonatomic) CGFloat offset; // 줄 왼쪽 끝에서 글자 가운데까지
@property(nonatomic) CGFloat size;   // 화면에 보이는 대문자 높이. 서체가 달라도 같은 높이로 맞춘다
@end
@implementation MotoMapGlyph
@end

@interface MotoMapTextLine : NSObject
@property(nonatomic, strong) NSArray<MotoMapGlyph *> *glyphs;
@property(nonatomic) CGPoint origin; // 왼쪽 끝과 기준선
@property(nonatomic) CGFloat width;
@end
@implementation MotoMapTextLine
@end

static MotoMapTextLine *TextLine(NSAttributedString *text, CGRect frame, NSTextAlignment alignment, CGFloat minimumScale) {
  CGFloat width = text.size.width;
  __block CGFloat ascender = 0, lineHeight = 0;
  [text enumerateAttribute:NSFontAttributeName inRange:NSMakeRange(0, text.length) options:0 usingBlock:^(UIFont *font, NSRange range, BOOL *stop) {
    ascender = MAX(ascender, font.ascender);
    lineHeight = MAX(lineHeight, font.lineHeight);
  }];
  // UILabel은 폭뿐 아니라 높이가 모자라도 글자를 줄인다. SDK 거리 라벨은 줄 높이보다 낮아 늘 조금 줄어 있다.
  CGFloat scale = MIN(1, MAX(minimumScale, MIN(CGRectGetWidth(frame) / MAX(1, width), CGRectGetHeight(frame) / MAX(1, lineHeight))));
  NSMutableArray<MotoMapGlyph *> *glyphs = [NSMutableArray new];
  [text.string enumerateSubstringsInRange:NSMakeRange(0, text.length) options:NSStringEnumerationByComposedCharacterSequences
                               usingBlock:^(NSString *character, NSRange range, NSRange enclosing, BOOL *stop) {
    MotoMapGlyph *glyph = [MotoMapGlyph new];
    glyph.text = [text attributedSubstringFromRange:range];
    UIFont *font = [glyph.text attribute:NSFontAttributeName atIndex:0 effectiveRange:NULL];
    CGFloat kern = [[glyph.text attribute:NSKernAttributeName atIndex:0 effectiveRange:NULL] doubleValue];
    CGFloat start = [text attributedSubstringFromRange:NSMakeRange(0, range.location)].size.width;
    CGFloat end = [text attributedSubstringFromRange:NSMakeRange(0, NSMaxRange(range))].size.width;
    glyph.offset = (start + end - kern) / 2 * scale;
    glyph.size = font.capHeight * scale;
    [glyphs addObject:glyph];
  }];
  MotoMapTextLine *line = [MotoMapTextLine new];
  line.glyphs = glyphs;
  line.width = width * scale;
  CGFloat left = alignment == NSTextAlignmentCenter ? CGRectGetMidX(frame) - line.width / 2 : CGRectGetMinX(frame);
  line.origin = CGPointMake(left, CGRectGetMidY(frame) + (ascender - lineHeight / 2) * scale);
  return line;
}

// 다른 상태의 글꼴로 지금 글자를 쓴다. 거리의 숫자와 단위는 각각의 글꼴을 따른다.
static NSAttributedString *Restyled(NSAttributedString *style, NSString *text) {
  if (!style.length || !text.length || [style.string isEqualToString:text]) return style;
  NSMutableAttributedString *styled = [[NSMutableAttributedString alloc] initWithString:text
      attributes:[style attributesAtIndex:0 effectiveRange:NULL]];
  NSRange unit = [text rangeOfString:@"(?:km|m)$" options:NSRegularExpressionSearch];
  if (unit.location != NSNotFound) [styled setAttributes:[style attributesAtIndex:style.length - 1 effectiveRange:NULL] range:unit];
  return styled;
}

static CALayer *GlyphLayer(NSAttributedString *text, CGFloat displayScale) {
  UIFont *font = [text attribute:NSFontAttributeName atIndex:0 effectiveRange:NULL];
  const CGFloat margin = 4;
  CGFloat ascender = ceil(font.ascender);
  CGFloat kern = [[text attribute:NSKernAttributeName atIndex:0 effectiveRange:NULL] doubleValue];
  CGFloat advance = text.size.width - kern;
  CGSize size = CGSizeMake(ceil(advance) + 2 * margin, ascender + ceil(-font.descender) + 2 * margin);
  UIGraphicsImageRendererFormat *format = [UIGraphicsImageRendererFormat preferredFormat];
  format.scale = displayScale;
  UIImage *image = [[[UIGraphicsImageRenderer alloc] initWithSize:size format:format] imageWithActions:^(UIGraphicsImageRendererContext *context) {
    // 줄 단위 옵션이 없으면 원점이 기준선이다.
    [text drawWithRect:CGRectMake((size.width - advance) / 2, margin + ascender, 0, 0) options:0 context:nil];
  }];
  CALayer *layer = [CALayer layer];
  layer.contents = (__bridge id)image.CGImage;
  layer.contentsScale = displayScale;
  layer.bounds = (CGRect){CGPointZero, size};
  layer.anchorPoint = CGPointMake(.5, (margin + ascender) / size.height);
  return layer;
}

static CGFloat Mix(CGFloat from, CGFloat to, CGFloat progress) { return from + (to - from) * progress; }

static CFTimeInterval LayerTime(CALayer *layer) { return [layer convertTime:CACurrentMediaTime() fromLayer:nil]; }

// 끝난 움직임을 버린다. 카드 모양의 전환이 모든 움직임의 시계다.
static void ResolveMotionSteps(KNNaviRouteView *view) {
  CAAnimation *clock = [view.directionMask animationForKey:@"path"];
  NSMutableArray<MotoMapMotionStep *> *steps = [NSMutableArray new];
  CFTimeInterval now = LayerTime(view.directionMask);
  for (MotoMapMotionStep *step in clock ? view.motionSteps : @[]) {
    if (!step.begin) step.begin = clock.beginTime;
    // 화면 시계가 바뀌어 시작이 앞날로 나온 움직임은 남은 시간을 알 수 없으므로 버린다.
    if (!step.begin || (now >= step.begin - .05 && now < step.begin + step.duration)) [steps addObject:step];
  }
  view.motionSteps = steps;
}

static void AddMotionStep(KNNaviRouteView *view, CGFloat progress, CGSize size, CFTimeInterval duration) {
  MotoMapMotionStep *step = [MotoMapMotionStep new];
  // 멈춰 있었으면 화면에 넘기는 순간, 움직이는 중이면 지금 시작해 앞선 움직임의 시간표를 건드리지 않는다.
  step.begin = view.motionSteps.count && view.motionSteps.firstObject.begin ? LayerTime(view.directionMask) : 0;
  step.duration = duration;
  step.progress = progress;
  step.size = size;
  view.motionSteps = [view.motionSteps ?: @[] arrayByAddingObject:step];
}

// shortcut은 주행 중 검색 버튼의 가운데다. 버튼이 카드 옆을 지나지 않는 화면이면 CGPointZero를 준다.
static MotoMapMotionFrames *MotionFrames(KNNaviRouteView *view, CGRect drivingCard, CGRect browsingCard, CGPoint shortcut, CGFloat radius) {
  if (!view.motionSteps.count) return nil;
  CGFloat target = view.mapDetached ? 1 : 0;
  CFTimeInterval now = LayerTime(view.directionMask);
  MotoMapMotionFrames *frames = [MotoMapMotionFrames new];
  frames.begin = view.motionSteps.firstObject.begin ? now : 0;
  for (MotoMapMotionStep *step in view.motionSteps) {
    frames.duration = MAX(frames.duration, step.duration - (step.begin ? MAX(0, now - step.begin) : 0));
  }
  // 더 성기면 270ms 전환에서 거리의 두 서체가 바뀌는 때를 건너뛰어 글자가 잠깐 옅어진다.
  NSInteger count = MAX(1, (NSInteger)ceil(frames.duration * 120));
  NSMutableArray<NSNumber *> *progresses = [NSMutableArray new];
  NSMutableArray<NSValue *> *cards = [NSMutableArray new];
  for (NSInteger i = 0; i <= count; i++) {
    CFTimeInterval time = frames.duration * i / count;
    CGFloat progress = target;
    CGRect driving = drivingCard;
    // 버튼은 앱 화면이 따로 움직여 카드보다 조금 늦다. 늦는 정도가 달라도 닿지 않게 그 사이의 자리를 모두 본다.
    CGFloat shortcuts[] = {target, target, target, target};
    for (MotoMapMotionStep *step in view.motionSteps) {
      CGFloat left = i == count ? 0 : 1 - EaseInOut((time + (step.begin ? now - step.begin : 0)) / step.duration);
      progress -= step.progress * left;
      driving.size.width -= step.size.width * left;
      driving.size.height -= step.size.height * left;
      for (NSInteger lag = 0; lag < 4; lag++) {
        CFTimeInterval elapsed = time + (step.begin ? now - step.begin : 0) - lag * .02;
        shortcuts[lag] -= step.progress * (1 - ShortcutProgress(elapsed, step.progress > 0));
      }
    }
    CGRect card = CGRectMake(CGRectGetMinX(driving), CGRectGetMinY(driving),
        Mix(CGRectGetWidth(driving), CGRectGetWidth(browsingCard), progress),
        Mix(CGRectGetHeight(driving), CGRectGetHeight(browsingCard), progress));
    for (NSInteger lag = 0; lag < 4 && shortcut.x > 0 && i < count; lag++) {
      CGPoint button = CGPointMake(shortcut.x, shortcut.y + kShortcutTravel * MIN(1, MAX(0, shortcuts[lag])));
      card.size.width = MIN(CGRectGetWidth(card), CardEdgeBesideShortcut(button, CGRectGetMaxY(card), radius) - CGRectGetMinX(card));
    }
    [progresses addObject:@(progress)];
    [cards addObject:[NSValue valueWithCGRect:card]];
  }
  frames.progresses = progresses;
  frames.cards = cards;
  return frames;
}

static void AddMotion(CALayer *layer, NSString *path, NSArray *values, MotoMapMotionFrames *frames) {
  CAKeyframeAnimation *animation = [CAKeyframeAnimation animationWithKeyPath:path];
  animation.values = values; // 가감속은 값에 이미 들어 있다
  animation.duration = frames.duration;
  animation.beginTime = frames.begin;
  [layer addAnimation:animation forKey:path];
}

static void AddFrameMotion(CALayer *layer, NSArray<NSValue *> *rects, MotoMapMotionFrames *frames) {
  NSMutableArray<NSValue *> *positions = [NSMutableArray new], *bounds = [NSMutableArray new];
  for (NSValue *value in rects) {
    CGRect rect = value.CGRectValue;
    [positions addObject:[NSValue valueWithCGPoint:CGPointMake(CGRectGetMidX(rect), CGRectGetMidY(rect))]];
    [bounds addObject:[NSValue valueWithCGRect:(CGRect){CGPointZero, rect.size}]];
  }
  AddMotion(layer, @"position", positions, frames);
  AddMotion(layer, @"bounds", bounds, frames);
}

static NSArray<NSValue *> *MixedRects(CGRect from, CGRect to, NSArray<NSNumber *> *progresses) {
  NSMutableArray<NSValue *> *rects = [NSMutableArray new];
  for (NSNumber *value in progresses) {
    CGFloat p = value.doubleValue;
    [rects addObject:[NSValue valueWithCGRect:CGRectMake(
        Mix(CGRectGetMinX(from), CGRectGetMinX(to), p), Mix(CGRectGetMinY(from), CGRectGetMinY(to), p),
        Mix(CGRectGetWidth(from), CGRectGetWidth(to), p), Mix(CGRectGetHeight(from), CGRectGetHeight(to), p))]];
  }
  return rects;
}

// 글자의 자리는 진행도(0 주행, 1 둘러보기)로만 정한다. 그래서 도중에 되돌리거나 숫자가 바뀌어도 보이는 자리에서 이어진다.
static void AddMovingLine(CALayer *host, MotoMapTextLine *driving, MotoMapTextLine *browsing, BOOL browsingFont, BOOL paired,
                          BOOL maneuver, MotoMapMotionFrames *frames, CGFloat startOpacity, CGFloat displayScale) {
  if (driving.glyphs.count != browsing.glyphs.count) return;
  NSMutableArray<NSNumber *> *opacities = [NSMutableArray new];
  for (NSNumber *value in frames.progresses) {
    CGFloat progress = value.doubleValue;
    // 같은 글자면 도착 서체를 먼저 다 덮고 출발 서체를 지워 흐려지는 순간이 없다. 다른 표기면 겹치지 않게 차례로 바꾼다.
    CGFloat covered = MIN(1, MAX(0, (progress - .32) / .15)), cleared = MIN(1, MAX(0, (progress - .53) / .15));
    [opacities addObject:@(paired ? (browsingFont ? covered : 1 - cleared)
                                  : MAX(0, browsingFont ? 2 * progress - 1 : 1 - 2 * progress))];
    if (startOpacity < 1 && !paired && !browsingFont) {
      // 폭이 바뀌며 이미 사라지던 이전 문구다. 다시 밝아지지 않고 곧 마저 사라진다.
      CGFloat left = MAX(0, 1 - 4.0 * (opacities.count - 1) / (frames.progresses.count - 1));
      opacities[opacities.count - 1] = @(opacities.lastObject.doubleValue * startOpacity * left);
    }
  }
  for (NSUInteger i = 0; i < driving.glyphs.count; i++) {
    MotoMapGlyph *a = driving.glyphs[i], *b = browsing.glyphs[i], *drawn = browsingFont ? b : a;
    if (![drawn.text.string stringByTrimmingCharactersInSet:NSCharacterSet.whitespaceCharacterSet].length) continue;
    CGFloat capHeight = ((UIFont *)[drawn.text attribute:NSFontAttributeName atIndex:0 effectiveRange:NULL]).capHeight;
    NSMutableArray<NSValue *> *positions = [NSMutableArray new];
    NSMutableArray<NSNumber *> *scales = [NSMutableArray new];
    for (NSUInteger frame = 0; frame < frames.progresses.count; frame++) {
      CGFloat p = frames.progresses[frame].doubleValue, rest = 1 - p;
      // 문구가 거리 줄 옆으로 먼저 빠진 뒤 올라가야 두 글자가 겹치지 않는다. 거리는 그 자리를 조금 일찍 비운다.
      CGFloat x = Mix(driving.origin.x, browsing.origin.x, maneuver ? 1 - rest * rest * rest : 1 - rest * rest);
      CGFloat y = Mix(driving.origin.y, browsing.origin.y, maneuver ? p * p : p);
      // 긴 문구는 아직 덜 넓어진 카드 안에 머문다.
      CGFloat overflow = x + Mix(driving.width, browsing.width, p) + 4 - CGRectGetMaxX(frames.cards[frame].CGRectValue);
      if (maneuver && overflow > 0) x = MAX(MIN(driving.origin.x, browsing.origin.x), x - overflow);
      [positions addObject:[NSValue valueWithCGPoint:CGPointMake(x + Mix(a.offset, b.offset, p), y)]];
      [scales addObject:@(Mix(a.size, b.size, p) / capHeight)];
    }
    CALayer *layer = GlyphLayer(drawn.text, displayScale);
    [host addSublayer:layer];
    layer.position = positions.lastObject.CGPointValue;
    layer.opacity = opacities.lastObject.floatValue;
    layer.transform = CATransform3DMakeScale(scales.lastObject.doubleValue, scales.lastObject.doubleValue, 1);
    AddMotion(layer, @"position", positions, frames);
    AddMotion(layer, @"transform.scale", scales, frames);
    AddMotion(layer, @"opacity", opacities, frames);
  }
}

static NSString * const kDirectionMotionProgress = @"shadowRadius"; // 그림자가 없는 층이라 보이지 않는 값으로 진행도를 잰다
static NSString * const kDirectionTextHold = @"motomapDirectionTextHold";

static void HoldDirectionText(UIView *label, MotoMapMotionFrames *frames) {
  CABasicAnimation *hold = [CABasicAnimation animationWithKeyPath:@"opacity"];
  hold.fromValue = hold.toValue = @0;
  hold.duration = frames.duration;
  hold.beginTime = frames.begin;
  [label.layer addAnimation:hold forKey:kDirectionTextHold];
}

static void StopDirectionTextMotion(KNNaviRouteView *view) {
  [view.directionMotion removeAllAnimations];
  view.directionMotion.sublayers = nil;
  view.movingText = nil;
  view.maneuverLeaving = NO;
  for (UIView *label in @[view.drivingManeuver ?: UIView.new, view.browsingDistance ?: UIView.new,
                          view.browsingManeuver ?: UIView.new, view.distanceLabel ?: UIView.new]) {
    [label.layer removeAnimationForKey:kDirectionTextHold];
  }
}

// 카드 모양·화살표·다음 회전까지 모두 멈추고 정해진 자리에 둔다.
static void StopDirectionMotion(KNNaviRouteView *view) {
  StopDirectionTextMotion(view);
  view.motionSteps = nil;
  if (!view.directionMask) return;
  for (UILabel *label in @[view.outgoingManeuver, view.drivingManeuver]) [label.layer removeAnimationForKey:@"opacity"];
  NSArray<CALayer *> *layers = [@[view.directionMask, view.currentDirectionBacking, view.nextDirectionBacking, view.nextDirView.layer]
      arrayByAddingObjectsFromArray:[view.curDirView.subviews valueForKey:@"layer"]];
  for (CALayer *layer in layers) {
    for (NSString *key in @[@"path", @"shadowPath", @"position", @"bounds"]) [layer removeAnimationForKey:key];
  }
}

// ‘동작 줄이기’에서는 카드와 버튼이 한 번에 자리를 바꾼다. 앱이 그리는 버튼이 한두 프레임 늦으므로 그동안 카드 폭만 버튼 앞에서 멈춘다.
static void HoldCardBesideShortcut(KNNaviRouteView *view, CGRect card, CGFloat edge, CGFloat radius) {
  if (view.shortcutHoldUntil < 0) view.shortcutHoldUntil = CACurrentMediaTime() + .05;
  CFTimeInterval left = view.shortcutHoldUntil - CACurrentMediaTime();
  if (left <= 0 || CGRectGetMaxX(card) <= edge) return;
  card.size.width = edge - CGRectGetMinX(card);
  id mask = (__bridge id)[UIBezierPath bezierPathWithRoundedRect:(CGRect){CGPointZero, card.size} cornerRadius:radius].CGPath;
  id backing = (__bridge id)[UIBezierPath bezierPathWithRoundedRect:[view.curDirView convertRect:card toView:view] cornerRadius:radius].CGPath;
  for (NSArray *part in @[@[view.directionMask, @"path", mask], @[view.currentDirectionBacking, @"path", backing],
                          @[view.currentDirectionBacking, @"shadowPath", backing]]) {
    CABasicAnimation *hold = [CABasicAnimation animationWithKeyPath:part[1]];
    hold.fromValue = hold.toValue = part[2];
    hold.duration = left;
    [(CALayer *)part[0] addAnimation:hold forKey:part[1]];
  }
}

static void MoveDirectionCard(KNNaviRouteView *view, MotoMapDirectionText *driving, MotoMapDirectionText *browsing,
                              MotoMapMotionFrames *frames, CGFloat radius, CGPathRef nextShape) {
  UIView *banner = view.curDirView;
  NSMutableArray *masks = [NSMutableArray new], *backings = [NSMutableArray new];
  NSMutableArray *nextShapes = [NSMutableArray new], *nextPositions = [NSMutableArray new];
  CGPoint next = view.nextDirView.layer.position;
  CGFloat bottom = CGRectGetMaxY(frames.cards.lastObject.CGRectValue);
  for (NSValue *value in frames.cards) {
    CGRect card = value.CGRectValue;
    [masks addObject:(__bridge id)[UIBezierPath bezierPathWithRoundedRect:(CGRect){CGPointZero, card.size} cornerRadius:radius].CGPath];
    [backings addObject:(__bridge id)[UIBezierPath bezierPathWithRoundedRect:[banner convertRect:card toView:view] cornerRadius:radius].CGPath];
    if (!nextShape) continue;
    // 다음 회전은 움직이는 카드의 아랫변에 붙어 다닌다. 제자리에 먼저 두면 카드가 다 커지기 전에 틈이 보인다.
    CGAffineTransform lift = CGAffineTransformMakeTranslation(0, CGRectGetMaxY(card) - bottom);
    CGPathRef lifted = CGPathCreateCopyByTransformingPath(nextShape, &lift);
    [nextShapes addObject:(__bridge_transfer id)lifted];
    [nextPositions addObject:[NSValue valueWithCGPoint:CGPointApplyAffineTransform(next, lift)]];
  }
  AddMotion(view.directionMask, @"path", masks, frames);
  AddFrameMotion(view.directionMask, frames.cards, frames);
  AddMotion(view.currentDirectionBacking, @"path", backings, frames);
  AddMotion(view.currentDirectionBacking, @"shadowPath", backings, frames);
  if (nextShape) {
    AddMotion(view.nextDirView.layer, @"position", nextPositions, frames);
    AddMotion(view.nextDirectionBacking, @"path", nextShapes, frames);
    AddMotion(view.nextDirectionBacking, @"shadowPath", nextShapes, frames);
  }
  if (!driving || !browsing) return;
  AddFrameMotion(banner.subviews[0].layer, MixedRects(driving.background, browsing.background, frames.progresses), frames);
  AddFrameMotion(banner.subviews[1].layer, MixedRects(driving.icon, browsing.icon, frames.progresses), frames);
}

// 지금 배치한 글자(now)와 다른 상태의 글자(other) 사이를 옮긴다.
static void MoveDirectionText(KNNaviRouteView *view, MotoMapDirectionText *now, MotoMapDirectionText *other, UILabel *distance,
                              UILabel *maneuver, MotoMapMotionFrames *frames, BOOL start, CGFloat maneuverOpacity) {
  CALayer *host = view.directionMotion;
  BOOL browsing = view.mapDetached;
  other = [other copy];
  other.distance = Restyled(other.distance, now.distance.string);
  if (![other.title isEqualToString:now.title]) other.maneuver = Restyled(other.maneuver, now.maneuver.string);
  MotoMapDirectionText *a = browsing ? other : now, *b = browsing ? now : other;
  CGFloat displayScale = view.traitCollection.displayScale;
  BOOL leaving = view.maneuverLeaving && !start && host.sublayers.count;

  [CATransaction begin];
  [CATransaction setDisableActions:YES];
  if (!leaving) StopDirectionTextMotion(view);
  // 사라지는 문구는 그대로 두고 거리만 새로 만든다.
  while (host.sublayers.count > 1) [host.sublayers.lastObject removeFromSuperlayer];
  view.movingText = now;
  host.position = [maneuver.superview convertPoint:CGPointZero fromView:view.curDirView];
  if (!leaving) {
    CALayer *maneuverLine = [CALayer layer];
    [host addSublayer:maneuverLine];
    BOOL paired = [a.maneuver.string isEqualToString:b.maneuver.string];
    for (NSNumber *font in @[@NO, @YES]) {
      NSString *text = (font.boolValue ? b : a).maneuver.string;
      AddMovingLine(maneuverLine, TextLine(Restyled(a.maneuver, text), a.maneuverFrame, NSTextAlignmentLeft, 1),
                    TextLine(Restyled(b.maneuver, text), b.maneuverFrame, NSTextAlignmentLeft, 1),
                    font.boolValue, paired, YES, frames, maneuverOpacity, displayScale);
    }
    if (paired && maneuverOpacity < 1) AddMotion(maneuverLine, @"opacity", @[@(maneuverOpacity), @1, @1, @1], frames);
    HoldDirectionText(maneuver, frames);
  }
  if (now.distance) {
    CALayer *distanceLine = [CALayer layer];
    [host addSublayer:distanceLine];
    for (NSNumber *font in @[@NO, @YES]) {
      AddMovingLine(distanceLine, TextLine(a.distance, a.distanceFrame, a.distanceAlignment, a.distanceMinimumScale),
                    TextLine(b.distance, b.distanceFrame, b.distanceAlignment, b.distanceMinimumScale),
                    font.boolValue, YES, NO, frames, 1, displayScale);
    }
    HoldDirectionText(distance, frames);
  }
  AddMotion(host, kDirectionMotionProgress, frames.progresses, frames);
  AddMotion(host, @"opacity", @[@1, @1], frames);
  [CATransaction commit];
}

static CGRect DirectionTextFrame(UILabel *label, UIView *banner) {
  if (label.hidden || label.alpha <= 0 || !label.text.length || CGRectIsEmpty(label.bounds)) return CGRectNull;
  CGRect text = [label textRectForBounds:label.bounds limitedToNumberOfLines:1];
  text = CGRectIntersection(text, label.bounds);
  if (CGRectIsEmpty(text)) return CGRectNull;
  // UILabel은 측정된 글자를 프레임의 세로 가운데에 그린다.
  text.origin.y = CGRectGetMidY(label.bounds) - CGRectGetHeight(text) / 2;
  return [label convertRect:text toView:banner];
}

static void MotoMapDrivingDirectionLayout(UIView *banner, SEL selector) {
  KNNaviRouteView *view = [banner.superview isKindOfClass:KNNaviRouteView.class] ? (KNNaviRouteView *)banner.superview : nil;
  BOOL transition = view.directionTransitionPending && banner == view.curDirView &&
      view.directionMask && banner.layer.mask == view.directionMask;
  BOOL animate = transition && !UIAccessibilityIsReduceMotionEnabled();
  ((void (*)(id, SEL))gOriginalDirectionLayout)(banner, selector);
  if (banner != view.curDirView || !view.compactDrivingDirection) return;
  // SDK는 상태를 알리기 전에 그림과 글자를 새 크기로 먼저 배치한다. 그 값을 주행 카드의 자리로 읽으면
  // 옮길 글자가 엉뚱한 크기에서 출발하므로 상태가 정해진 뒤 다시 배치한다.
  if (view.mapStateChanging) return;
  NSArray<UIView *> *content = banner.subviews;
  if (content.count != 4 || ![content[2] isKindOfClass:UILabel.class]) return;
  UIView *road = content[3];
  UILabel *roadLabel = [road.subviews.firstObject isKindOfClass:UILabel.class] ? (UILabel *)road.subviews.firstObject : nil;
  if (!view.directionMask || banner.layer.mask != view.directionMask) return;
  view.directionTransitionPending = NO;
  if (transition) {
    view.nextDirectionRevealAt = animate && !view.mapDetached ? CACurrentMediaTime() + kNextDirectionRevealDelay : 0;
  }

  // 지도 둘러보기와 복귀에서 같은 윗선과 왼쪽 기준점을 사용한다.
  UIEdgeInsets safeInsets = view.guidanceSafeAreaInsets;
  const CGFloat edgeInset = 12;
  const CGFloat inset = edgeInset + MAX(0, safeInsets.left - CGRectGetMinX(banner.frame));
  const CGFloat padding = 18;
  const CGFloat radius = 14;
  const CGFloat top = safeInsets.top + edgeInset;
  BOOL browsing = view.mapDetached;
  BOOL landscape = CGRectGetWidth(view.bounds) > CGRectGetHeight(view.bounds);
  const CGFloat fullWidth = CGRectGetWidth(landscape ? view.bounds : banner.bounds);
  CGFloat available = MAX(0, fullWidth - inset - safeInsets.right - edgeInset);
  const CGFloat minimumWidth = MIN(kDrivingCardMinimumWidth, MAX(0, available - 20));
  CGFloat width = browsing ? (landscape ? MIN(340, available / 2) : available) : minimumWidth;
  const CGFloat right = inset + width - padding;
  UIView *icon = content[1];
  UILabel *distance = (UILabel *)content[2];
  CGFloat contentOffset = inset + padding - CGRectGetMinX(icon.frame);
  CGRect iconFrame = CGRectOffset(icon.frame, contentOffset, edgeInset);
  CGRect distanceFrame = CGRectOffset(distance.frame, contentOffset, edgeInset);
  UIFont *maneuverFont = ScaledManeuverFont(roadLabel.font ?: [UIFont systemFontOfSize:17 weight:UIFontWeightSemibold],
                                            view.traitCollection);
  CGRect maneuverFrame = CGRectOffset(road.frame, contentOffset, edgeInset);
  if (landscape && !browsing) {
    // SDK 가로 카드의 아이콘과 거리 세로 배열을 모토맵 카드 안에서 다시 배치한다.
    iconFrame.origin.y = top + 7;
    distanceFrame.origin = CGPointMake(CGRectGetMaxX(iconFrame) + 8, top + 10);
    maneuverFrame.origin.y = CGRectGetMaxY(distanceFrame) + 4;
  }
  maneuverFrame.origin.x = CGRectGetMinX(distanceFrame);
  maneuverFrame.origin.y = MAX(CGRectGetMaxY(distanceFrame), CGRectGetMinY(maneuverFrame));
  maneuverFrame.size.height = ceil(maneuverFont.lineHeight + 4);
  BOOL pending = !view.maneuverTitle.length;
  // 보일 회전도 상태도 없으면 카드 모양과 그림자까지 비운다. SDK 뷰의 hidden은 배치 기준이라 건드리지 않는다.
  BOOL empty = pending && !view.maneuverStatus.length;
  BOOL arrowHidden = pending || view.maneuverArrowHidden;
  NSString *maneuver = pending ? view.maneuverStatus : view.maneuverTitle;
  UILabel *visibleDistance = browsing ? view.browsingDistance : distance;
  UILabel *visibleManeuver = browsing ? view.browsingManeuver : view.drivingManeuver;
  const CGFloat rowHeight = 52;
  UILabel *driving = view.drivingManeuver;
  NSString *oldText = driving.text;
  UIFont *oldFont = driving.font;
  CGRect oldTextFrame = driving.frame;
  CGFloat oldTextOpacity = (driving.layer.presentationLayer ?: driving.layer).opacity;
  CGFloat outgoingOpacity = (view.outgoingManeuver.layer.presentationLayer ?: view.outgoingManeuver.layer).opacity;
  BOOL moving = [view.directionMotion animationForKey:kDirectionMotionProgress] != nil;
  [CATransaction begin];
  [CATransaction setDisableActions:YES];
  distance.alpha = browsing || pending ? 0 : 1;
  road.alpha = 0;
  view.drivingManeuver.alpha = browsing || empty ? 0 : 1;
  view.browsingDistance.alpha = browsing && !pending ? 1 : 0;
  view.browsingManeuver.alpha = browsing && !empty ? 1 : 0;
  visibleManeuver.textColor = UIColor.whiteColor;
  if (arrowHidden) {
    // 새 지시가 확인되기 전이거나 맞는 그림이 없으면 SDK가 남긴 이전 화살표를 가린다.
    if (!view.directionIconLock) view.directionIconLock = [KNNaviHiddenViews new];
    [view.directionIconLock hideView:icon];
    distanceFrame.origin.x = maneuverFrame.origin.x = inset + padding;
  } else {
    [view.directionIconLock restore];
  }
  if (pending) {
    maneuverFrame = CGRectMake(inset + padding, top, MAX(0, width - 2 * padding), rowHeight);
    FitManeuver(visibleManeuver, maneuver, nil, browsing ? BrowsingManeuverFont() : maneuverFont,
                CGRectGetWidth(maneuverFrame));
  } else if (browsing) {
    CGFloat rowStart = arrowHidden ? inset + padding : CGRectGetMaxX(iconFrame) + 10;
    CGRect row = CGRectMake(rowStart, top, MAX(0, right - rowStart), rowHeight);
    LayoutBrowsingText(view, banner, row, distance, maneuver);
    iconFrame.origin.y = top + (rowHeight - CGRectGetHeight(iconFrame)) / 2;
  } else {
    distanceFrame.size.width = MAX(0, right - CGRectGetMinX(distanceFrame));
    distance.adjustsFontSizeToFitWidth = YES;
    CGFloat distanceWidth = MAX(1, ceil(distance.attributedText.size.width));
    distance.minimumScaleFactor = MIN(.5, MAX(.01, (CGRectGetWidth(distanceFrame) - 1) / distanceWidth));
    // SDK 가로 카드는 거리를 가운데로 맞춘다. 화살표가 없으면 제목과 왼쪽 끝을 맞춘다.
    if (view.maneuverArrowHidden) distanceFrame.size.width = MIN(CGRectGetWidth(distanceFrame), distanceWidth);
    distance.frame = distanceFrame;
    // 거리는 늘 평소 폭 안에 둔다. 카드가 넓어지거나 숫자가 바뀌어도 자리가 움직이지 않는다.
    CGFloat chrome = CGRectGetMinX(maneuverFrame) - inset + padding;
    // 가로는 둘러보기 카드와 같은 한도로 자차와 속도 표지 자리를 비워 둔다. 가운데 회전 그림은 카드를 피해 놓인다.
    // 세로는 같은 높이의 오른쪽 검색·주유소 버튼(48pt) 앞 8pt에서 멈춘다.
    CGFloat maximum = MAX(minimumWidth, landscape ? MIN(340, available / 2) : available - 56);
    width = DrivingCardWidth(maneuver, view.maneuverFallback, maneuverFont, chrome, minimumWidth, maximum);
    maneuverFrame.size.width = MAX(0, width - chrome);
    FitManeuver(visibleManeuver, maneuver, view.maneuverFallback, maneuverFont, CGRectGetWidth(maneuverFrame));
  }
  if (!browsing || pending) {
    visibleManeuver.frame = [banner convertRect:maneuverFrame toView:visibleManeuver.superview];
  }
  icon.frame = iconFrame;
  CGRect contentFrame = icon.hidden || icon.alpha <= 0 || CGRectIsEmpty(iconFrame) ? CGRectNull : iconFrame;
  contentFrame = CGRectUnion(contentFrame, DirectionTextFrame(visibleDistance, banner));
  contentFrame = CGRectUnion(contentFrame, DirectionTextFrame(visibleManeuver, banner));
  // 카드의 바깥 기준점은 그대로 두고 실제 안내 요소 위·아래의 안쪽 여백을 맞춘다.
  CGFloat bottom = CGRectIsEmpty(contentFrame) ? top + 52
      : ceil(CGRectGetMaxY(contentFrame) + MAX(0, CGRectGetMinY(contentFrame) - top));

  UIView *nextView = view.nextDirView;
  CGRect next = nextView.frame;
  BOOL showNext = !browsing && !pending && !view.nextDirectionUnconfirmed && !banner.hidden && banner.alpha > 0;
  BOOL joined = showNext && !nextView.hidden && !CGRectIsEmpty(next);
  CFTimeInterval untilReveal = view.nextDirectionRevealAt - CACurrentMediaTime();
  CFTimeInterval remaining = untilReveal + kNextDirectionRevealDuration;
  if (UIAccessibilityIsReduceMotionEnabled() || remaining <= 0) {
    view.nextDirectionRevealAt = 0;
  }
  if (!joined || !view.nextDirectionRevealAt) CancelNextDirectionReveal(view);
  CGRect card = CGRectMake(inset, top, width, bottom - top);
  view.directionMask.frame = empty ? CGRectMake(inset, top, 0, 0) : card;
  view.directionMask.path = empty ? NULL
      : [UIBezierPath bezierPathWithRoundedRect:view.directionMask.bounds cornerRadius:radius].CGPath;
  if (!browsing) {
    next.origin = CGPointMake(CGRectGetMinX(card), CGRectGetMaxY(card));
    if (!CGRectEqualToRect(nextView.frame, next)) nextView.frame = next;
  }
  nextView.alpha = showNext ? 1 : 0;

  // 아래 카드의 배경만 위쪽으로 올려 겹치고, 다음 회전 아이콘과 거리 행은 가리지 않는다.
  UIBezierPath *currentShape = [UIBezierPath bezierPathWithRoundedRect:[banner convertRect:card toView:view] cornerRadius:radius];
  view.nextDirectionBacking.opacity = joined ? 1 : 0;
  UIBezierPath *nextShape = nil;
  if (joined) {
    CGRect backing = next;
    // SDK 뷰 크기를 바꾸면 회전 중 SDK가 다시 크기를 쓰므로 보이는 카드만 줄인다.
    if (landscape) backing.size = LayoutPortraitSizedNextDirection(nextView);
    backing.origin.y -= radius;
    backing.size.height += radius;
    nextShape = [UIBezierPath bezierPathWithRoundedRect:backing
        byRoundingCorners:UIRectCornerBottomLeft | UIRectCornerBottomRight cornerRadii:CGSizeMake(12, 12)];
    view.nextDirectionBacking.frame = view.bounds;
    view.nextDirectionBacking.path = nextShape.CGPath;
    view.nextDirectionBacking.shadowPath = nextShape.CGPath;
    view.nextDirectionBacking.fillColor = [KNNaviTheme nextTurnColorForNight:view.nextDirView.isNight].CGColor;
    if (view.nextDirectionRevealAt && ![nextView.layer animationForKey:kNextDirectionReveal]) {
      CFTimeInterval delay = MAX(0, untilReveal);
      AnimateNextDirectionReveal(nextView.layer, delay, remaining);
      AnimateNextDirectionReveal(view.nextDirectionBacking, delay, remaining);
    }
  }
  view.directionShadow.frame = view.bounds;
  view.currentDirectionBacking.opacity = banner.hidden || empty ? 0 : banner.alpha;
  view.currentDirectionBacking.frame = view.bounds;
  view.currentDirectionBacking.path = empty ? NULL : currentShape.CGPath;
  view.currentDirectionBacking.shadowPath = empty ? NULL : currentShape.CGPath;
  view.currentDirectionBacking.fillColor = content[0].backgroundColor.CGColor;
  [CATransaction commit];

  CGRect background = content[0].frame;
  background.size.height = MAX(CGRectGetHeight(background), CGRectGetMaxY(card));
  if (landscape) background.size.width = MAX(CGRectGetWidth(background), CGRectGetMaxX(card));
  content[0].frame = background;

  MotoMapDirectionText *now = nil;
  if (!empty && !banner.hidden && view.window && !UIAccessibilityIsReduceMotionEnabled()) {
    now = [MotoMapDirectionText new];
    now.viewport = view.bounds.size;
    now.card = card;
    now.icon = icon.frame;
    now.background = background;
    now.title = maneuver;
    now.maneuver = [[NSAttributedString alloc] initWithString:visibleManeuver.text ?: @""
        attributes:@{NSFontAttributeName: visibleManeuver.font, NSForegroundColorAttributeName: visibleManeuver.textColor}];
    now.maneuverFrame = [visibleManeuver.superview convertRect:visibleManeuver.frame toView:banner];
    if (!pending) {
      NSMutableAttributedString *text = [[NSMutableAttributedString alloc] initWithAttributedString:
          visibleDistance.attributedText ?: [NSAttributedString new]];
      NSRange whole = NSMakeRange(0, text.length);
      [text addAttribute:NSForegroundColorAttributeName value:visibleDistance.textColor range:whole];
      [text enumerateAttribute:NSFontAttributeName inRange:whole options:0 usingBlock:^(UIFont *font, NSRange range, BOOL *stop) {
        if (!font) [text addAttribute:NSFontAttributeName value:visibleDistance.font range:range];
      }];
      now.distance = text;
      now.distanceFrame = [visibleDistance.superview convertRect:visibleDistance.frame toView:banner];
      now.distanceAlignment = visibleDistance.textAlignment;
      now.distanceMinimumScale = visibleDistance.adjustsFontSizeToFitWidth ? visibleDistance.minimumScaleFactor : 1;
    }
  }
  MotoMapDirectionText *last = view.shownText, *lastDriving = view.drivingText;
  view.shownText = now;
  ResolveMotionSteps(view);
  // 보일 카드가 없거나, 화면이 돌았거나, 회전 안내와 상태 문구가 서로 바뀌면 이을 자리가 없으므로 바로 바꾼다.
  if (!now || !last || !CGSizeEqualToSize(now.viewport, last.viewport) || (!transition && !now.distance != !last.distance)) {
    StopDirectionMotion(view);
    if (browsing && !landscape && !empty && view.shortcutHoldUntil) {
      HoldCardBesideShortcut(view, card, inset + available - kShortcutDiameter - kShortcutGap, radius);
    }
    if (browsing) view.browsingText = now;
    else view.drivingText = now;
    return;
  }
  BOOL running = view.motionSteps.count > 0;
  CGFloat maneuverOpacity = 1;
  if (transition) {
    if (browsing && running && (!moving || view.maneuverLeaving)) {
      // 폭이 바뀌며 문구가 교체되던 중이면 더 진하게 보이던 쪽에서 이어 간다.
      if (outgoingOpacity > oldTextOpacity) {
        UILabel *outgoing = view.outgoingManeuver;
        lastDriving.maneuver = [[NSAttributedString alloc] initWithString:outgoing.text ?: @""
            attributes:@{NSFontAttributeName: outgoing.font, NSForegroundColorAttributeName: outgoing.textColor}];
        lastDriving.maneuverFrame = [outgoing.superview convertRect:outgoing.frame toView:banner];
      }
      maneuverOpacity = MAX(outgoingOpacity, oldTextOpacity);
    }
    for (UILabel *label in @[view.outgoingManeuver, driving]) [label.layer removeAnimationForKey:@"opacity"];
    AddMotionStep(view, browsing ? 1 : -1, CGSizeZero, kCurrentDirectionDuration);
  }
  if (browsing) view.browsingText = now;
  else view.drivingText = now;
  MotoMapDirectionText *other = browsing ? view.drivingText : view.browsingText;
  if (!CGSizeEqualToSize(other.viewport, now.viewport)) other = nil;

  BOOL sameText = [driving.text isEqualToString:oldText] && [driving.font isEqual:oldFont];
  CGSize change = CGSizeZero;
  if (!browsing && lastDriving && CGSizeEqualToSize(lastDriving.viewport, now.viewport)) {
    change = CGSizeMake(CGRectGetWidth(card) - CGRectGetWidth(lastDriving.card), CGRectGetHeight(card) - CGRectGetHeight(lastDriving.card));
  }
  BOOL widthChanged = fabs(change.width) > .1, sameCard = !widthChanged && fabs(change.height) <= .1;
  // 둘러보기에서 막 돌아올 때의 주행 카드는 보인 적이 없으므로, 아직 덜 떠난 도중에만 크기 차이를 잇는다.
  if (transition ? running && !sameCard : widthChanged || (running && !sameCard)) {
    AddMotionStep(view, 0, change, kCardResizeDuration);
  }
  MotoMapMotionFrames *frames = MotionFrames(view, browsing && other ? other.card : card, browsing ? card : (other ?: now).card,
      landscape ? CGPointZero : CGPointMake(inset + available - kShortcutDiameter / 2, top + kShortcutDiameter / 2), radius);
  if (!frames) return;
  if (transition || !sameCard || (joined && ![nextView.layer animationForKey:@"position"])) {
    MoveDirectionCard(view, browsing ? other : now, browsing ? now : other, frames, radius, nextShape.CGPath);
  }

  if (!browsing && !transition && !pending && !sameText) {
    // 글자는 줄이거나 늘리지 않는다. 이전 문구가 잘리기 전에 사라지고, 새 문구는 카드가 다 덮은 뒤 나타난다.
    UILabel *outgoing = view.outgoingManeuver;
    CGFloat opacity = oldTextOpacity;
    // 한 프레임 안에 문구가 두 번 바뀌면 앞 문구는 아직 그려진 적이 없고 지금 폭보다 길 수 있다.
    CGFloat shownWidth = CGRectGetWidth(frames.cards.firstObject.CGRectValue);
    CGFloat oldTextEnd = CGRectGetMinX([driving.superview convertRect:oldTextFrame toView:banner]) - inset +
        ManeuverTextWidth(oldText, oldFont);
    if (opacity > .01 && oldTextEnd <= shownWidth + .5) {
      outgoing.text = oldText;
      outgoing.font = oldFont;
      outgoing.frame = oldTextFrame;
    } else {
      opacity = outgoingOpacity;
    }
    CGFloat outgoingEnd = CGRectGetMinX([driving.superview convertRect:outgoing.frame toView:banner]) - inset +
        ManeuverTextWidth(outgoing.text ?: @"", outgoing.font);
    CGFloat newEnd = CGRectGetMinX(maneuverFrame) - inset + ManeuverTextWidth(driving.text ?: @"", driving.font);
    CGFloat fadeOut = running ? .3 : .5, fadeIn = .5;
    CGFloat step = frames.duration / (frames.cards.count - 1) / kCardResizeDuration;
    for (NSUInteger i = frames.cards.count; i-- > 0;) {
      CGRect shown = frames.cards[i].CGRectValue;
      if (CGRectGetWidth(shown) < outgoingEnd) fadeOut = MIN(fadeOut, step * MAX(0, (NSInteger)i - 1));
      if (CGRectGetWidth(shown) < newEnd || CGRectGetMaxY(shown) < CGRectGetMaxY(maneuverFrame)) fadeIn = MAX(fadeIn, step * (i + 1));
    }
    fadeOut = MAX(.05, fadeOut);
    fadeIn = MIN(.9, fadeIn);
    if (moving) {
      // 둘러보기에서 돌아오는 도중이면 옮기던 문구가 이전 문구다. 가던 길에서 사라지고 새 문구는 제자리에 나타난다.
      opacity = 0;
      if (!view.maneuverLeaving) {
        CALayer *line = view.directionMotion.sublayers.firstObject;
        CABasicAnimation *fade = [CABasicAnimation animationWithKeyPath:@"opacity"];
        fade.fromValue = @1;
        fade.toValue = @0;
        fade.duration = kCardResizeDuration * fadeOut;
        [CATransaction begin];
        [CATransaction setDisableActions:YES];
        line.opacity = 0;
        [CATransaction commit];
        [line addAnimation:fade forKey:@"opacity"];
      }
      view.maneuverLeaving = YES;
      [driving.layer removeAnimationForKey:kDirectionTextHold];
    }
    AnimateManeuverOpacity(outgoing.layer, @[@(opacity), @0, @0], @[@0, @(fadeOut), @1]);
    AnimateManeuverOpacity(driving.layer, @[@0, @0, @1], @[@0, @(fadeIn), @1]);
  }

  BOOL movable = other && !now.distance == !other.distance;
  if (transition ? movable : moving && movable && ![now isEqual:view.movingText]) {
    MoveDirectionText(view, now, other, visibleDistance, visibleManeuver, frames, transition, maneuverOpacity);
  } else if (transition) {
    StopDirectionTextMotion(view);
  }
}

static void MotoMapDrivingMapLayout(KNNaviMapView *mapView, SEL selector) {
  KNNaviRouteView *view = [mapView.superview isKindOfClass:KNNaviRouteView.class] ? (KNNaviRouteView *)mapView.superview : nil;
  [view restoreLandscapeMapTransform];
  ((void (*)(id, SEL))gOriginalMapLayout)(mapView, selector);
  UIView *map = mapView.subviews.firstObject;
  // 도착 뒤 회전 카드를 숨겨도 지도는 안내 중과 같은 자리를 채운다.
  if (!view || mapView != view.mapView || !view.directionMask ||
      (view.curDirView.layer.mask != view.directionMask && !view.guidanceHidden) ||
      ![map isKindOfClass:KNMapView.class]) return;
  // SDK 지도 프레임의 아래 경계는 그대로 사용한다.
  CGRect frame = map.frame;
  CGFloat top = view.safeAreaInsets.top;
  if (CGRectGetWidth(view.bounds) > CGRectGetHeight(view.bounds)) {
    CGRect viewport = mapView.bounds;
    CGFloat width = CGRectGetWidth(frame);
    CGFloat scale = 1;
    if (width > 0 && width < CGRectGetWidth(viewport) && CGAffineTransformIsIdentity(map.transform)) {
      // SDK 렌더러의 가로 뷰포트 크기를 유지하면서 지도 전체를 같은 비율로 확대한다.
      scale = CGRectGetWidth(viewport) / width;
      CGAffineTransform fill = CGAffineTransformMake(scale, 0, 0, scale,
          CGRectGetMidX(viewport) - CGRectGetMidX(frame), CGRectGetMidY(viewport) - CGRectGetMidY(frame));
      view.landscapeMap = map;
      view.landscapeMapTransform = fill;
      map.transform = fill;
    }
    // 지도 확대율을 상쇄해 화면에 그려지는 자차 크기를 맞춘다.
    [view updateVehicleImageDiameter:kLandscapeVehicleDiameter / scale];
    return;
  }
  [view updateVehicleImageDiameter:0];
  map.frame = CGRectMake(frame.origin.x, top, CGRectGetWidth(frame), CGRectGetMaxY(frame) - top);
}

static BOOL InstallDrivingLayout(void) {
  static dispatch_once_t once;
  dispatch_once(&once, ^{
    Class directionClass = NSClassFromString(@"KNCurDirectionView");
    Class nextDirectionClass = KNNextDirectionView.class;
    Class speedClass = NSClassFromString(@"KNCurSpeedView");
    Class mapClass = KNNaviMapView.class;
    SEL selector = @selector(layoutSubviews);
    Method direction = class_getInstanceMethod(directionClass, selector);
    Method nextDirection = class_getInstanceMethod(nextDirectionClass, selector);
    Method map = class_getInstanceMethod(mapClass, selector);
    if (!direction || direction == class_getInstanceMethod(class_getSuperclass(directionClass), selector) ||
        !map || map == class_getInstanceMethod(class_getSuperclass(mapClass), selector)) return;
    gOriginalDirectionLayout = method_setImplementation(direction, (IMP)MotoMapDrivingDirectionLayout);
    if (nextDirection && nextDirection != class_getInstanceMethod(class_getSuperclass(nextDirectionClass), selector)) {
      gOriginalNextDirectionLayout = method_setImplementation(nextDirection, (IMP)MotoMapNextDirectionLayout);
    }
    SEL speedGPS = NSSelectorFromString(@"setCurGPSData:");
    Method speed = class_getInstanceMethod(speedClass, speedGPS);
    if (speed && speed != class_getInstanceMethod(class_getSuperclass(speedClass), speedGPS) &&
        strcmp(method_getTypeEncoding(speed), "v24@0:8@16") == 0) {
      gOriginalSpeedGPS = method_setImplementation(speed, (IMP)MotoMapSpeedGPS);
    }
    gOriginalMapLayout = method_setImplementation(map, (IMP)MotoMapDrivingMapLayout);
  });
  return gOriginalDirectionLayout && gOriginalMapLayout;
}

static CGContextRef CreateLaneCanvas(size_t width, size_t height) {
  CGColorSpaceRef colors = CGColorSpaceCreateWithName(kCGColorSpaceSRGB);
  CGContextRef context = CGBitmapContextCreate(NULL, width, height, 8, width * 4, colors,
      kCGBitmapByteOrder32Big | (CGBitmapInfo)kCGImageAlphaPremultipliedLast);
  CGColorSpaceRelease(colors);
  return context;
}

static UIImage *JoinPocketLaneBitmaps(NSArray<UIImage *> *parts, UIImage *original) {
  size_t height = CGImageGetHeight(original.CGImage), width = 0;
  for (UIImage *part in parts) {
    if (!part.CGImage || part.scale != original.scale || part.imageOrientation != UIImageOrientationUp ||
        CGImageGetHeight(part.CGImage) != height) return original;
    width += CGImageGetWidth(part.CGImage);
  }
  CGContextRef context = CreateLaneCanvas(width, height);
  if (!context) return original;
  CGContextSetBlendMode(context, kCGBlendModeCopy);
  size_t x = 0;
  for (UIImage *part in parts) {
    size_t partWidth = CGImageGetWidth(part.CGImage);
    CGContextDrawImage(context, CGRectMake(x, 0, partWidth, height), part.CGImage);
    x += partWidth;
  }
  CGImageRef joined = CGBitmapContextCreateImage(context);
  UIImage *result = joined ? [UIImage imageWithCGImage:joined scale:original.scale orientation:UIImageOrientationUp] : original;
  if (joined) CGImageRelease(joined);
  CGContextRelease(context);
  return result;
}

static UIImage *MotoMapDrawPocketLanes(UIView *lane, SEL selector, NSArray<KNLane_LaneInfo *> *infos,
                                      NSUInteger type, BOOL night) {
  BOOL enteredHipass = object_getIvar(lane, gLaneHipass) != nil;
  if (!enteredHipass) infos = KNNaviRecommendedLanes(infos);
  UIImage *original = gOriginalLaneDraw(lane, selector, infos, type, night);
  if (infos.count != 10 || enteredHipass || !original.CGImage || original.imageOrientation != UIImageOrientationUp ||
      ![lane.superview isKindOfClass:KNNaviRouteView.class] ||
      !((KNNaviRouteView *)lane.superview).compactDrivingDirection || object_getIvar(lane, gLaneHipass)) return original;
  for (KNLane_LaneInfo *info in infos) {
    if (![info isKindOfClass:KNLane_LaneInfo.class] || info.pocketType <= 0) return original;
  }
  KNLane_LaneInfo *last = infos.lastObject;
  if (last.suggest <= 0 && last.highlightType <= 0) return original;
  // SDK는 포켓 차선이 길어지면 끝 화살표를 캔버스 밖에 그린다. 같은 순서와 옵션으로
  // 짧게 나누어 SDK가 그린 비트맵을 이어 붙여 추천 방향과 색을 그대로 사용한다.
  float *laneWidth = (float *)((uint8_t *)(__bridge void *)lane + ivar_getOffset(gLaneBackgroundWidth));
  float originalWidth = *laneWidth;
  NSMutableArray<UIImage *> *parts = [NSMutableArray new];
  NSUInteger start = 0;
  // 4개 이상이면 일부 방향이 다시 잘리므로 검증된 3개 이하의 단위로 전달한다.
  for (; start < infos.count; start += 3) {
    NSRange range = NSMakeRange(start, MIN(3, infos.count - start));
    UIImage *part = gOriginalLaneDraw(lane, selector, [infos subarrayWithRange:range], type, night);
    if (!part) break;
    [parts addObject:part];
  }
  // 기존 SDK 거리 라벨과 배율 계산은 전체 차선의 폭을 계속 사용한다.
  *laneWidth = originalWidth;
  return start >= infos.count ? JoinPocketLaneBitmaps(parts, original) : original;
}

static BOOL IsLaneBackgroundRow(const uint8_t *row, size_t width) {
  for (size_t x = 0; x < width; x++, row += 4) {
    uint8_t brightest = MAX(row[0], MAX(row[1], row[2]));
    uint8_t darkest = MIN(row[0], MIN(row[1], row[2]));
    // 포켓 차선의 구분선에는 옅은 푸른색이 섞여 있어도 배경 여백으로 본다.
    if (brightest > kLaneDividerMaxChannel || brightest - darkest > kLaneDividerMaxChroma) return NO;
  }
  return YES;
}

static CGImageRef CropLaneBackground(CGImageRef source, size_t canvasHeight) {
  size_t width = CGImageGetWidth(source), height = CGImageGetHeight(source);
  if (height <= canvasHeight) return NULL;
  CGContextRef inspection = CreateLaneCanvas(width, height);
  if (!inspection) return NULL;
  CGContextDrawImage(inspection, CGRectMake(0, 0, width, height), source);
  const uint8_t *pixels = CGBitmapContextGetData(inspection);
  size_t top = 0, bottom = 0;
  while (top < height && IsLaneBackgroundRow(pixels + top * width * 4, width)) top++;
  while (bottom < height - top && IsLaneBackgroundRow(pixels + (height - 1 - bottom) * width * 4, width)) bottom++;
  CGContextRelease(inspection);
  size_t artworkHeight = height - top - bottom;
  if (artworkHeight == 0 || artworkHeight > canvasHeight) return NULL;
  // 여유 공간만큼 여백을 대칭으로 남겨 화살표 가장자리의 반투명 픽셀도 보존한다.
  size_t padding = MIN(MIN(top, bottom), (canvasHeight - artworkHeight) / 2);
  return CGImageCreateWithImageInRect(source, CGRectMake(0, top - padding, width, artworkHeight + 2 * padding));
}

static UIImage *FitLaneArtwork(UIImage *image, size_t canvasHeight) {
  CGImageRef source = image.CGImage;
  if (!source) return image;
  size_t width = CGImageGetWidth(source), height = CGImageGetHeight(source);
  CGContextRef context = CreateLaneCanvas(width, canvasHeight);
  if (!context) return image;

  CGImageRef cropped = CropLaneBackground(source, canvasHeight);
  CGFloat fit = cropped ? 1 : MIN(1, (CGFloat)canvasHeight / height);
  CGSize artwork = CGSizeMake(width * fit, CGImageGetHeight(cropped ?: source) * fit);
  CGContextSetBlendMode(context, kCGBlendModeCopy);
  CGContextDrawImage(context, CGRectMake(floor((width - artwork.width) / 2),
      floor((canvasHeight - artwork.height) / 2), artwork.width, artwork.height), cropped ?: source);
  if (cropped) CGImageRelease(cropped);
  uint8_t *pixels = CGBitmapContextGetData(context);
  BOOL changed = canvasHeight != height;
  // 일반 차선과 포켓 차선 사이의 투명한 단차에 SDK와 같은 검정 배경 농도(.9)를 채운다.
  // 전곱 RGB를 그대로 두면 기존 화살표와 배경 픽셀에 검정을 중복 합성하지 않는다.
  for (size_t alpha = 3; alpha < width * canvasHeight * 4; alpha += 4) {
    if (pixels[alpha] >= kLaneBackgroundAlpha) continue;
    pixels[alpha] = kLaneBackgroundAlpha;
    changed = YES;
  }
  CGImageRef filled = changed ? CGBitmapContextCreateImage(context) : NULL;
  UIImage *result = filled ? [UIImage imageWithCGImage:filled scale:image.scale orientation:image.imageOrientation] : image;
  if (filled) CGImageRelease(filled);
  CGContextRelease(context);
  return result;
}

static UIImage *CompactLaneGaps(UIImage *image, size_t pixelLimit) {
  CGImageRef source = image.CGImage;
  size_t width = CGImageGetWidth(source), height = CGImageGetHeight(source);
  if (width <= pixelLimit) return image;
  CGContextRef inspection = CreateLaneCanvas(width, height);
  if (!inspection) return image;
  CGContextDrawImage(inspection, CGRectMake(0, 0, width, height), source);
  const uint8_t *pixels = CGBitmapContextGetData(inspection);
  size_t minGap = (size_t)ceil(kLaneMinimumColumnGap * image.scale);
  NSMutableArray<NSValue *> *gaps = [NSMutableArray new];
  size_t run = 0, removable = 0;
  for (size_t x = 0; x <= width; x++) {
    BOOL empty = x < width;
    for (size_t y = 0; empty && y < height; y++) {
      const uint8_t *pixel = pixels + (y * width + x) * 4;
      empty = !(pixel[0] || pixel[1] || pixel[2]);
    }
    if (empty) {
      run++;
      continue;
    }
    if (run > minGap) {
      [gaps addObject:[NSValue valueWithRange:NSMakeRange(x - run, run - minGap)]];
      removable += run - minGap;
    }
    run = 0;
  }
  size_t removal = MIN(width - pixelLimit, removable);
  CGContextRef output = removal ? CreateLaneCanvas(width - removal, height) : NULL;
  if (!output) {
    CGContextRelease(inspection);
    return image;
  }
  size_t newWidth = width - removal;
  uint8_t *destination = CGBitmapContextGetData(output);
  size_t start = 0, eligible = 0, removed = 0;
  // 어두운 배경이 아니라 완전히 빈 열만 덜어내 화살표와 구분선 픽셀을 보존한다.
  for (NSValue *gap in gaps) {
    NSRange range = gap.rangeValue;
    eligible += range.length;
    size_t nextRemoved = removal * eligible / removable;
    size_t gapRemoval = nextRemoved - removed;
    size_t end = range.location + (range.length - gapRemoval + minGap) / 2;
    for (size_t y = 0; y < height; y++) {
      memcpy(destination + (y * newWidth + start - removed) * 4,
             pixels + (y * width + start) * 4, (end - start) * 4);
    }
    start = end + gapRemoval;
    removed = nextRemoved;
  }
  for (size_t y = 0; y < height; y++) {
    memcpy(destination + (y * newWidth + start - removed) * 4,
           pixels + (y * width + start) * 4, (width - start) * 4);
  }
  CGImageRef compacted = CGBitmapContextCreateImage(output);
  UIImage *result = compacted ? [UIImage imageWithCGImage:compacted scale:image.scale orientation:image.imageOrientation] : image;
  if (compacted) CGImageRelease(compacted);
  CGContextRelease(output);
  CGContextRelease(inspection);
  return result;
}

// 지도 확대를 포함한 SDK 자차의 실제 화면 좌표를 각 안내 요소에서 공통으로 사용한다.
static CGRect ProjectedGuideVehicle(KNNaviRouteView *view) {
  KNMapView *map = (KNMapView *)view.mapView.subviews.firstObject;
  if (![map isKindOfClass:KNMapView.class]) return CGRectNull;
  KNMapUserLocation *vehicle = map.userLocation;
  FloatPoint location = vehicle.coordinate;
  if (!location.x && !location.y) return CGRectNull;
  CGPoint center = [map katecToScreen:location];
  CGSize size = vehicle.icon ? vehicle.icon.size : view.vehicleImages.firstObject.size;
  if (!isfinite(center.x) || !isfinite(center.y) || size.width <= 0 || size.height <= 0) return CGRectNull;
  CGRect icon = CGRectMake(center.x - size.width / 2, center.y - size.height / 2, size.width, size.height);
  return [map convertRect:icon toView:view];
}

static CGRect VisibleJunctionControl(UIView *control, UIView *host) {
  return control.superview == host && !control.hidden && control.alpha > .01 ? control.frame : CGRectNull;
}

static UIView *SDKCenterTurn(KNNaviRouteView *view, CGRect *contentBounds);
static CGRect FitLandscapeJunction(CGRect viewport, CGRect artwork, CGRect close, CGRect previous,
                                   const CGRect *obstacles, NSUInteger count);

static CGRect LaneArtworkViewport(KNNaviRouteView *routeView, CGFloat footerTop) {
  CGRect safe = UIEdgeInsetsInsetRect(routeView.bounds, routeView.guidanceSafeAreaInsets);
  CGRect viewport = CGRectInset(safe, kLaneArtworkEdgeGap, 0);
  BOOL landscape = CGRectGetWidth(routeView.bounds) > CGRectGetHeight(routeView.bounds);
  CGRect rail = KNNaviTrafficBarFrame(safe, CGRectGetMinY(safe), footerTop, landscape);
  if (!CGRectIsEmpty(rail)) {
    viewport.size.width = CGRectGetMinX(rail) - kLaneArtworkEdgeGap - CGRectGetMinX(viewport);
  }
  return viewport;
}

// SDK는 거리 라벨 폭을 고정해 12.5km부터 끝이 잘린다. 글자 외곽선까지 들어갈 폭을 돌려준다.
static CGFloat LaneDistanceWidth(UILabel *label, CGFloat sdkWidth) {
  CGFloat text = [label sizeThatFits:CGSizeMake(CGFLOAT_MAX, CGFLOAT_MAX)].width;
  return MAX(sdkWidth, ceil(text) + kLaneDistanceOutline);
}

static NSString *AheadLaneText(NSString *distance) {
  return distance.length ? [@"앞 교차로 " stringByAppendingString:distance] : distance;
}

// SDK가 배치할 때마다 고정 폭을 다시 쓴다. 배치가 끝난 뒤 넓히면 폭이 매번 두 번 바뀌어 상위 배치가 되풀이되므로
// 쓰는 순간에 넓혀 같은 글자에는 항상 같은 크기가 되게 한다.
static void MotoMapLaneDistanceSetFrame(UILabel *label, SEL selector, CGRect frame) {
  label.transform = CGAffineTransformIdentity;
  objc_setAssociatedObject(label, &kLaneDistanceWidthKey, @(CGRectGetWidth(frame)), OBJC_ASSOCIATION_RETAIN_NONATOMIC);
  CGFloat width = LaneDistanceWidth(label, CGRectGetWidth(frame));
  gLabelSetFrame(label, selector, CGRectInset(frame, (CGRectGetWidth(frame) - width) / 2, 0));
}

// SDK가 거리를 쓰는 순간 앞 교차로의 차로임을 함께 적어, 두 글자가 번갈아 보이지 않게 한다. 자리가 없으면 거리만 쓴다(NAV-229).
static void MotoMapLaneDistanceSetText(UILabel *label, SEL selector, NSString *text) {
  objc_setAssociatedObject(label, &kLaneDistanceTextKey, text, OBJC_ASSOCIATION_COPY_NONATOMIC);
  UIView *view = label.superview.superview;
  BOOL ahead = [view isKindOfClass:KNNaviRouteView.class] && ((KNNaviRouteView *)view).laneAhead;
  BOOL plain = [objc_getAssociatedObject(label, &kLaneDistancePlainKey) boolValue];
  gLabelSetText(label, selector, ahead && !plain ? AheadLaneText(text) : text);
  NSNumber *sdkWidth = objc_getAssociatedObject(label, &kLaneDistanceWidthKey);
  if (sdkWidth && fabs(LaneDistanceWidth(label, sdkWidth.doubleValue) - CGRectGetWidth(label.bounds)) > .01) {
    [label.superview setNeedsLayout];
  }
}

typedef struct { CGRect frame; CGFloat scale; NSTextAlignment alignment; } LaneDistancePlace;

static BOOL LaneDistanceIsClear(CGRect frame, CGRect viewport, const CGRect *obstacles, NSUInteger count) {
  if (!CGRectContainsRect(viewport, frame)) return NO;
  for (NSUInteger each = 0; each < count; each++) {
    if (!CGRectIsEmpty(obstacles[each]) && CGRectIntersectsRect(frame, obstacles[each])) return NO;
  }
  return YES;
}

// 가로에서 글자를 놓을 자리. 네 자리를 평소 크기로 먼저 보고, 모두 막혔을 때만 글자를 줄여 다시 본다.
static BOOL FindLandscapeLaneDistance(CGSize fullSize, CGFloat minimumScale, CGRect art, CGRect column, CGRect viewport,
                                      const CGRect *obstacles, NSUInteger count, LaneDistancePlace *place) {
  static const CGFloat scales[] = {1, .8, .65};
  CGFloat gap = kLaneArtworkEdgeGap;
  for (NSUInteger step = 0; step < sizeof(scales) / sizeof(scales[0]) && scales[step] >= minimumScale; step++) {
    CGSize size = {fullSize.width * scales[step], fullSize.height * scales[step]};
    CGFloat rowY = CGRectGetMidY(art) - size.height / 2, aboveY = CGRectGetMinY(art) - gap - size.height;
    CGRect places[] = {
      {{CGRectGetMinX(art) - gap - size.width, rowY}, size},
      {{CGRectGetMaxX(art) + gap, rowY}, size},
      {{CGRectGetMinX(column) - gap - size.width, aboveY}, size},
      {{CGRectGetMaxX(column) + gap, aboveY}, size},
    };
    for (NSUInteger index = 0; index < 4; index++) {
      if (!LaneDistanceIsClear(places[index], viewport, obstacles, count)) continue;
      // 글자 수가 바뀌어도 기준이 되는 쪽 간격이 그대로이게 그쪽으로 붙인다.
      *place = (LaneDistancePlace){places[index], scales[step], index % 2 ? NSTextAlignmentLeft : NSTextAlignmentRight};
      return YES;
    }
  }
  return NO;
}

// 세로의 긴 글자는 SDK 줄에서 차로 그림 왼쪽 끝에 맞추고, 막히면 막은 것의 양옆 중 가까운 쪽으로 비킨다.
static BOOL FindPortraitLaneDistance(CGSize fullSize, CGFloat rowY, CGRect art, CGRect viewport,
                                     const CGRect *obstacles, NSUInteger count, LaneDistancePlace *place) {
  static const CGFloat scales[] = {1, .8};
  for (NSUInteger step = 0; step < sizeof(scales) / sizeof(scales[0]); step++) {
    CGSize size = {fullSize.width * scales[step], fullSize.height * scales[step]};
    CGFloat right = CGRectGetMaxX(viewport) - size.width;
    CGFloat preferred = MIN(MAX(CGRectGetMinX(art), CGRectGetMinX(viewport)), right), best = CGFLOAT_MAX;
    for (NSUInteger index = 0; index <= count * 2; index++) {
      CGFloat x = preferred;
      if (index > 0) {
        CGRect obstacle = obstacles[(index - 1) / 2];
        if (CGRectIsEmpty(obstacle)) continue;
        x = index % 2 ? CGRectGetMaxX(obstacle) + kLaneArtworkEdgeGap : CGRectGetMinX(obstacle) - kLaneArtworkEdgeGap - size.width;
      }
      CGRect frame = {{x, rowY - size.height / 2}, size};
      if (fabs(x - preferred) >= best || !LaneDistanceIsClear(frame, viewport, obstacles, count)) continue;
      best = fabs(x - preferred);
      *place = (LaneDistancePlace){frame, scales[step], NSTextAlignmentCenter};
    }
    if (best < CGFLOAT_MAX) return YES;
  }
  return NO;
}

// 가로에서는 그림 위 거리가 자차와 겹쳐 그림 옆으로 옮긴다. SDK가 차로를 배치할 때마다 원래 자리를 다시 쓰므로
// 세로에서는 정렬만 되돌린다. 앞 교차로를 적은 긴 글자는 세로에서도 표지와 버튼을 피하고, 줄여도 안 되면 거리만 쓴다.
// 고른 글자는 지금 쓰인 글자와 관계없이 정해지므로 폭이 바뀌어 배치가 한 번 더 돌아도 같은 결과로 끝난다.
static void PlaceLaneDistance(KNNaviRouteView *view, UIView *lane, UIView *image) {
  UILabel *label = gLaneDistance ? object_getIvar(lane, gLaneDistance) : nil;
  if (![label isKindOfClass:UILabel.class] || label.superview != lane) return;
  label.transform = CGAffineTransformIdentity;
  NSNumber *alignment = objc_getAssociatedObject(label, &kLaneDistanceAlignmentKey);
  if (!alignment) {
    alignment = @(label.textAlignment);
    objc_setAssociatedObject(label, &kLaneDistanceAlignmentKey, alignment, OBJC_ASSOCIATION_RETAIN_NONATOMIC);
  }
  label.textAlignment = alignment.integerValue;
  BOOL landscape = CGRectGetWidth(view.bounds) > CGRectGetHeight(view.bounds);
  NSString *distance = objc_getAssociatedObject(label, &kLaneDistanceTextKey);
  BOOL ahead = view.laneAhead && distance.length;
  if (!image || (!landscape && !ahead)) return;

  CGRect art = [image convertRect:image.bounds toView:view];
  CGRect row = [label convertRect:label.bounds toView:view];
  CGRect vehicle = ProjectedGuideVehicle(view);
  CGRect column = CGRectIsEmpty(vehicle) ? art : vehicle;
  CGRect viewport = LaneArtworkViewport(view, view.compactLaneFooterTop);
  UIView *turn = SDKCenterTurn(view, NULL);
  CGRect obstacles[] = {
    view.currentDirectionBacking.path ? CGPathGetBoundingBox(view.currentDirectionBacking.path) : CGRectNull,
    view.nextDirectionBacking.opacity > 0 && view.nextDirectionBacking.path
        ? CGPathGetBoundingBox(view.nextDirectionBacking.path) : CGRectNull,
    landscape && turn && !turn.hidden ? view.landscapeCenterTurnFrame : CGRectNull,
    view.junctionShortcutFrame,
    VisibleJunctionControl(view.speedMeter, view),
    VisibleJunctionControl(view.speedLimitSign, view),
    [view visibleRoadSignFrame],
    vehicle,
  };
  NSUInteger count = sizeof(obstacles) / sizeof(obstacles[0]);
  // SDK 변환이 차로 전체를 줄일 수 있어 화면에서의 배율을 함께 쓴다.
  CGFloat onScreen = CGRectGetWidth(label.bounds) > 0 ? CGRectGetWidth(row) / CGRectGetWidth(label.bounds) : 1;
  CGFloat sdkWidth = [objc_getAssociatedObject(label, &kLaneDistanceWidthKey) doubleValue];
  CGFloat (^width)(NSString *) = ^CGFloat(NSString *text) {
    return MAX(sdkWidth, ceil([text sizeWithAttributes:@{NSFontAttributeName:label.font}].width) + kLaneDistanceOutline);
  };
  LaneDistancePlace place = {CGRectNull, 1, alignment.integerValue};
  BOOL named = NO, found = NO;
  if (ahead) {
    // 거리가 줄어 자릿수가 바뀌어도 자리를 옮기지 않게 세 자리 폭으로 찾는다.
    CGFloat needed = width(AheadLaneText(distance)), reserved = MAX(needed, width(AheadLaneText(@"888m")));
    CGSize size = {reserved * onScreen, CGRectGetHeight(row)};
    named = found = landscape ? FindLandscapeLaneDistance(size, .8, art, column, viewport, obstacles, count, &place)
                              : FindPortraitLaneDistance(size, CGRectGetMidY(row), art, viewport, obstacles, count, &place);
    CGFloat spare = (reserved - needed) * onScreen * place.scale;
    if (named) {
      place.frame.size.width -= spare;
      if (place.alignment == NSTextAlignmentRight) place.frame.origin.x += spare;
    }
    objc_setAssociatedObject(label, &kLaneDistancePlainKey, @(!named), OBJC_ASSOCIATION_RETAIN_NONATOMIC);
    NSString *text = named ? AheadLaneText(distance) : distance;
    if (![label.text isEqualToString:text]) {
      gLabelSetText(label, @selector(setText:), text);
      CGPoint center = label.center;
      gLabelSetFrame(label, @selector(setFrame:), CGRectMake(center.x - width(text) / 2, CGRectGetMinY(label.frame), width(text), CGRectGetHeight(label.frame)));
      row = [label convertRect:label.bounds toView:view];
    }
  }
  if (!found && landscape) found = FindLandscapeLaneDistance(row.size, .65, art, column, viewport, obstacles, count, &place);
  if (!found) return; // 빈자리가 없으면 SDK 자리에 둔다
  label.textAlignment = place.alignment;
  label.center = [lane convertPoint:CGPointMake(CGRectGetMidX(place.frame), CGRectGetMidY(place.frame)) fromView:view];
  label.transform = CGAffineTransformMakeScale(place.scale, place.scale);
}

static void MotoMapLaneLayout(UIView *lane, SEL selector) {
  ((void (*)(id, SEL))gOriginalLaneLayout)(lane, selector);
  if (![lane.superview isKindOfClass:KNNaviRouteView.class]) return;
  KNNaviRouteView *routeView = (KNNaviRouteView *)lane.superview;
  CGFloat footerTop = routeView.compactLaneFooterTop;
  UIImageView *image = object_getIvar(lane, gLaneImage);
  if (![image isKindOfClass:UIImageView.class] || image.superview != lane) return;
  CALayer *mask = objc_getAssociatedObject(image, &kLaneMaskKey);
  NSArray<UIImage *> *bitmaps = objc_getAssociatedObject(image, &kLaneBitmapsKey);
  if (footerTop <= 0 || object_getIvar(lane, gLaneHipass)) {
    if (mask && image.layer.mask == mask) image.layer.mask = nil;
    if (bitmaps && image.image == bitmaps.lastObject) image.image = bitmaps.firstObject;
    PlaceLaneDistance(routeView, lane, nil);
    return;
  }
  CGFloat scale = lane.transform.d;
  if (!image.image || scale <= 0) return;
  CGRect frame = image.frame;
  if (CGRectIsEmpty(frame)) return;
  // 거리 라벨에는 SDK 변환을 유지하고, 그림만 원래 포인트 크기로 맞춘다.
  frame.size.height = kLaneArtworkHeight / scale;
  if (!image.layer.mask || image.layer.mask == mask) {
    if (!mask) {
      mask = [CALayer layer];
      mask.backgroundColor = UIColor.blackColor.CGColor;
      objc_setAssociatedObject(image, &kLaneMaskKey, mask, OBJC_ASSOCIATION_RETAIN_NONATOMIC);
    }
    UIImage *source = image.image == bitmaps.lastObject ? bitmaps.firstObject : image.image;
    CGRect viewport = LaneArtworkViewport(routeView, footerTop);
    CGFloat availableWidth = CGRectGetWidth(viewport);
    CGFloat vehicleX = NAN;
    if (CGRectGetWidth(routeView.bounds) > CGRectGetHeight(routeView.bounds)) {
      CGRect vehicle = ProjectedGuideVehicle(routeView);
      if (!CGRectIsEmpty(vehicle)) {
        CGFloat center = CGRectGetMidX(vehicle);
        CGFloat centeredWidth = 2 * MIN(center - CGRectGetMinX(viewport), CGRectGetMaxX(viewport) - center);
        if (centeredWidth >= kLaneArtworkHeight) {
          vehicleX = center;
          availableWidth = MIN(availableWidth, centeredWidth);
        }
      }
    }
    routeView.landscapeLaneVehicleX = vehicleX;
    if (source.CGImage && !CGRectIsEmpty(viewport) && isfinite(availableWidth)) {
      size_t pixelLimit = (size_t)MAX(1, MIN(CGImageGetWidth(source.CGImage), floor(availableWidth * source.scale)));
      NSNumber *lastLimit = objc_getAssociatedObject(image, &kLanePixelLimitKey);
      if (source != bitmaps.firstObject || pixelLimit != lastLimit.unsignedLongLongValue) {
        UIImage *compacted = CompactLaneGaps(source, pixelLimit);
        size_t width = CGImageGetWidth(compacted.CGImage);
        CGFloat displayWidth = MIN(width, pixelLimit) / source.scale;
        size_t canvasHeight = (size_t)MAX(1, round(width * kLaneArtworkHeight / displayWidth));
        bitmaps = @[source, FitLaneArtwork(compacted, canvasHeight)];
        objc_setAssociatedObject(image, &kLaneBitmapsKey, bitmaps, OBJC_ASSOCIATION_RETAIN_NONATOMIC);
        objc_setAssociatedObject(image, &kLanePixelLimitKey, @(pixelLimit), OBJC_ASSOCIATION_RETAIN_NONATOMIC);
      }
      if (image.image != bitmaps.lastObject) image.image = bitmaps.lastObject;
      CGFloat displayWidth = MIN(CGImageGetWidth(image.image.CGImage), pixelLimit) / source.scale;
      CGRect shown = [lane convertRect:frame toView:routeView];
      CGFloat preferredX = isfinite(vehicleX) ? vehicleX : CGRectGetMidX(shown);
      CGFloat centerX = MAX(CGRectGetMinX(viewport) + displayWidth / 2,
          MIN(preferredX, CGRectGetMaxX(viewport) - displayWidth / 2));
      CGFloat localCenter = [lane convertPoint:CGPointMake(centerX, CGRectGetMidY(shown)) fromView:routeView].x;
      frame.size.width = displayWidth / scale;
      frame.origin.x = localCenter - CGRectGetWidth(frame) / 2;
    }
    image.frame = frame;
    [CATransaction begin];
    [CATransaction setDisableActions:YES];
    mask.frame = image.bounds;
    mask.cornerRadius = 8 / scale;
    if (image.layer.mask != mask) image.layer.mask = mask;
    [CATransaction commit];
  } else {
    image.frame = frame;
  }
  CGFloat bottom = CGRectGetMaxY([lane convertRect:frame toView:routeView]);
  CGPoint center = lane.center;
  center.y += footerTop - kLaneToFooterGap - bottom;
  lane.center = center;
  if (!routeView.layingOutSDK) [routeView layoutRoadSigns]; // 차로가 넓어지면 표지가 먼저 비킨다
  PlaceLaneDistance(routeView, lane, image);
}

static Ivar SDKObjectIvar(Class cls, const char *name) {
  Ivar ivar = class_getInstanceVariable(cls, name);
  const char *type = ivar ? ivar_getTypeEncoding(ivar) : NULL;
  return type && type[0] == '@' ? ivar : NULL;
}

static UIView *SDKCenterTurn(KNNaviRouteView *view, CGRect *contentBounds) {
  static Ivar centerField, arrowField, distanceField;
  static dispatch_once_t once;
  dispatch_once(&once, ^{
    Class centerClass = NSClassFromString(@"KNCenterDirectionView");
    if (![centerClass isSubclassOfClass:UIView.class]) return;
    centerField = SDKObjectIvar(KNNaviView.class, "centerDirectionView");
    arrowField = SDKObjectIvar(centerClass, "curRgImgView");
    distanceField = SDKObjectIvar(centerClass, "distLabel");
  });
  UIView *center = centerField ? object_getIvar(view, centerField) : nil;
  if (center.superview != view) return nil;
  if (!contentBounds) return center;
  UIView *distance = distanceField ? object_getIvar(center, distanceField) : nil;
  UIView *arrow = arrowField ? object_getIvar(center, arrowField) : nil;
  if (arrow.superview != center || distance.superview != center ||
      CGRectIsEmpty(arrow.frame) || CGRectIsEmpty(distance.frame)) return nil;
  *contentBounds = CGRectUnion(arrow.frame, distance.frame);
  return center;
}

static void InstallLaneLayout(void) {
  static dispatch_once_t once;
  dispatch_once(&once, ^{
    Class laneClass = NSClassFromString(@"KNLaneView");
    if (![laneClass isSubclassOfClass:UIView.class]) return;
    Ivar container = SDKObjectIvar(KNNaviView.class, "laneView");
    Ivar image = SDKObjectIvar(laneClass, "laneView");
    Ivar hipass = SDKObjectIvar(laneClass, "hipassInfo");
    Method layout = class_getInstanceMethod(laneClass, @selector(layoutSubviews));
    if (!container || !image || !hipass || !layout ||
        layout == class_getInstanceMethod(class_getSuperclass(laneClass), @selector(layoutSubviews))) return;
    gLaneContainer = container;
    gLaneImage = image;
    gLaneDistance = SDKObjectIvar(laneClass, "distView");
    gLaneHipass = hipass;
    Class distanceClass = NSClassFromString(@"NaviComponentLaneViewDist");
    if ([distanceClass isSubclassOfClass:UILabel.class]) {
      Method setFrame = class_getInstanceMethod(distanceClass, @selector(setFrame:));
      Method setText = class_getInstanceMethod(distanceClass, @selector(setText:));
      gLabelSetFrame = (void (*)(id, SEL, CGRect))method_getImplementation(setFrame);
      gLabelSetText = (void (*)(id, SEL, NSString *))method_getImplementation(setText);
      // SDK가 직접 구현하지 않은 메서드만 덧붙인다. 이미 있으면 SDK 동작을 그대로 둔다.
      if (class_addMethod(distanceClass, @selector(setFrame:), (IMP)MotoMapLaneDistanceSetFrame, method_getTypeEncoding(setFrame))) {
        class_addMethod(distanceClass, @selector(setText:), (IMP)MotoMapLaneDistanceSetText, method_getTypeEncoding(setText));
      }
    }
    gOriginalLaneLayout = method_getImplementation(layout);
    method_setImplementation(layout, (IMP)MotoMapLaneLayout);
    SEL draw = NSSelectorFromString(@"drawLanes:type:nightMode:");
    Method drawMethod = class_getInstanceMethod(laneClass, draw);
    Ivar width = class_getInstanceVariable(laneClass, "laneBgWidth");
    if (!drawMethod || drawMethod == class_getInstanceMethod(class_getSuperclass(laneClass), draw) ||
        !width || strcmp(ivar_getTypeEncoding(width), @encode(float)) != 0) return;
    NSMethodSignature *signature = [NSMethodSignature signatureWithObjCTypes:method_getTypeEncoding(drawMethod)];
    if (signature.numberOfArguments != 5 || strcmp(signature.methodReturnType, @encode(id)) != 0 ||
        strcmp([signature getArgumentTypeAtIndex:2], @encode(id)) != 0 ||
        strcmp([signature getArgumentTypeAtIndex:3], @encode(NSUInteger)) != 0 ||
        strcmp([signature getArgumentTypeAtIndex:4], @encode(BOOL)) != 0) return;
    gLaneBackgroundWidth = width;
    gOriginalLaneDraw = (SDKLaneDraw)method_getImplementation(drawMethod);
    method_setImplementation(drawMethod, (IMP)MotoMapDrawPocketLanes);
  });
}

static void SetJunctionPopupFrame(UIView *popup, CGRect frame) {
  // SDK setFrame:은 자식 프레임도 다시 써서 맞춤 레이아웃을 반복 실행시킨다.
  CGRect bounds = popup.bounds;
  if (!CGSizeEqualToSize(bounds.size, frame.size)) {
    bounds.size = frame.size;
    popup.bounds = bounds;
  }
  CGPoint center = CGPointMake(CGRectGetMidX(frame), CGRectGetMidY(frame));
  if (!CGPointEqualToPoint(popup.center, center)) popup.center = center;
}

static BOOL JunctionAffectsRail(CGRect obstacle, CGRect rail) {
  return !CGRectIsEmpty(obstacle) &&
      !CGRectEqualToRect(KNNaviTrafficBarFrameAvoiding(rail, obstacle), rail);
}

static void MotoMapJunctionLayout(UIView *popup, SEL selector) {
  ((void (*)(id, SEL))gOriginalJunctionLayout)(popup, selector);
  if ([popup.superview isKindOfClass:KNNaviRouteView.class]) {
    [(KNNaviRouteView *)popup.superview layoutJunctionImage];
  }
}

static void MotoMapJunctionShow(UIView *popup, SEL selector, BOOL visible) {
  BOOL firstShow = visible && popup.hidden;
  ((void (*)(id, SEL, BOOL))gOriginalJunctionShow)(popup, selector, visible);
  if ([popup.superview isKindOfClass:KNNaviRouteView.class]) {
    KNNaviRouteView *view = (KNNaviRouteView *)popup.superview;
    if (firstShow) view.junctionVehicleReservation = CGRectNull;
    if (visible) [popup setNeedsLayout];
    [view layoutJunctionImage];
  }
}

static void InstallJunctionLayout(void) {
  static dispatch_once_t once;
  dispatch_once(&once, ^{
    Class cls = NSClassFromString(@"KNImgDirectionView");
    if (![cls isSubclassOfClass:UIView.class]) return;
    Ivar popup = SDKObjectIvar(KNNaviView.class, "imgDirView");
    Ivar artwork = SDKObjectIvar(cls, "imgView");
    Ivar close = SDKObjectIvar(cls, "closeBtn");
    SEL layoutSelector = @selector(layoutSubviews);
    SEL showSelector = NSSelectorFromString(@"show:");
    Method layout = class_getInstanceMethod(cls, layoutSelector);
    Method show = class_getInstanceMethod(cls, showSelector);
    if (!popup || !artwork || !close || !layout || !show ||
        layout == class_getInstanceMethod(class_getSuperclass(cls), layoutSelector) ||
        show == class_getInstanceMethod(class_getSuperclass(cls), showSelector) ||
        strcmp(method_getTypeEncoding(show), "v20@0:8B16") != 0) return;
    gJunctionPopup = popup;
    gJunctionArtwork = artwork;
    gJunctionClose = close;
    gOriginalJunctionLayout = method_setImplementation(layout, (IMP)MotoMapJunctionLayout);
    gOriginalJunctionShow = method_setImplementation(show, (IMP)MotoMapJunctionShow);
  });
}

static IMP gOriginalMapState = NULL;
static void MotoMapMapState(KNNaviRouteView *view, SEL selector, KNNaviMapView *map, MapState state) {
  view.mapStateChanging = YES;
  ((void (*)(id, SEL, id, MapState))gOriginalMapState)(view, selector, map, state);
  view.mapStateChanging = NO;
  [view.curDirView setNeedsLayout];
  if (map != view.mapView || state > MapState_CurPos) return;
  BOOL detached = state != MapState_None && state != MapState_CurPos;
  BOOL compact = view.compactDrivingDirection && view.directionMask &&
      view.curDirView.layer.mask == view.directionMask && !view.curDirView.hidden;
  if (view.mapDetached == detached) {
    if (compact && detached) HideNextDirectionCard(view);
    return;
  }
  view.mapDetached = detached;
  // 배치하기 전에 두 번 바뀌면 보이는 상태는 그대로다. 없던 전환을 더하면 카드가 한 번에 튄다.
  view.directionTransitionPending = !view.directionTransitionPending && view.window && !UIAccessibilityIsReduceMotionEnabled();
  view.shortcutHoldUntil = detached && UIAccessibilityIsReduceMotionEnabled() ? -1 : 0;
  view.nextDirectionRevealAt = 0;
  if (compact && (detached || view.directionTransitionPending)) HideNextDirectionCard(view);
  [view setNeedsLayout];
  if (view.onMapTrackingChanged) view.onMapTrackingChanged(detached);
}

@implementation KNNaviRouteView

- (void)didMoveToWindow {
  [super didMoveToWindow];
  BOOL compact = self.directionMask && self.curDirView.layer.mask == self.directionMask;
  if (!self.window) {
    self.directionTransitionPending = NO;
    self.nextDirectionRevealAt = 0;
    if (compact) HideNextDirectionCard(self);
  } else if (compact) {
    // 미리보기에서 돌아와도 회전이 그대로면 카드가 다시 배치되지 않는다. 지금 지시로 다음 안내 줄을 다시 정한다.
    [self.curDirView setNeedsLayout];
  }
}

- (void)setGuidanceHidden:(BOOL)hidden {
  if (_guidanceHidden == hidden) return;
  _guidanceHidden = hidden;
  if (hidden) {
    InstallLaneLayout();
    InstallJunctionLayout();
    // 같은 뷰를 두 잠금이 겹쳐 잡으면 복원 값이 섞이므로 기존 잠금을 먼저 푼다.
    [self restoreCenterTurnTransform];
    [self.centerTurnLock restore];
    [self.laneLock restore];
    [self.junctionSpaceLock restore];
    [self restoreJunctionImagePosition];
    [self publishJunctionArtwork:CGRectNull close:CGRectNull];
    self.landscapeCenterTurnFrame = CGRectNull;
    [self hideEndedGuidance];
  } else {
    [self.guidanceLock restore];
  }
  [self setNeedsLayout];
}

- (void)clearRoadSigns {
  UIView *sign = self.speedLimitSign;
  // SDK의 비공개 속성이라 이름이 바뀌면 기능만 빠지게 한다.
  for (NSString *name in @[@"setSafetyZone:", @"setBusLane:"]) {
    SEL setter = NSSelectorFromString(name);
    if ([sign respondsToSelector:setter]) ((void (*)(id, SEL, id))objc_msgSend)(sign, setter, nil);
  }
}

// 사고·공사·통제 같은 돌발 정보 버튼. SDK는 셋을 하단 바 바로 위 오른쪽 끝의 같은 자리에 겹쳐 둔다.
static NSArray<UIView *> *SDKRoadSigns(KNNaviRouteView *view) {
  NSMutableArray<UIView *> *signs = [NSMutableArray new];
  NSDictionary<NSString *, NSString *> *names = @{@"roadEventBtnView": @"KNRoadEventBtnView",
      @"accidentBtnView": @"KNAccidentBtnView", @"emergencyBtnView": @"KNEmergencyBtnView"};
  for (NSString *name in names) {
    Ivar ivar = SDKObjectIvar(KNNaviView.class, name.UTF8String);
    UIView *sign = ivar ? object_getIvar(view, ivar) : nil;
    if ([sign isKindOfClass:NSClassFromString(names[name])] && sign.superview == view) [signs addObject:sign];
  }
  return signs;
}

// 보이는 차로 그림이 차지하는 자리. 그림이 비었거나 숨겨졌으면 CGRectNull이다.
static CGRect VisibleLaneArtwork(KNNaviRouteView *view) {
  UIView *lane = gLaneContainer ? object_getIvar(view, gLaneContainer) : nil;
  UIImageView *image = lane && gLaneImage ? object_getIvar(lane, gLaneImage) : nil;
  if (![image isKindOfClass:UIImageView.class] || lane.hidden || lane.alpha <= .01 || image.hidden || !image.image) return CGRectNull;
  return [image convertRect:image.bounds toView:view];
}

- (CGRect)roadSignFrameOfSize:(CGSize)size raised:(BOOL)raised {
  CGRect safe = UIEdgeInsetsInsetRect(self.bounds, self.guidanceSafeAreaInsets);
  CGFloat left = CGRectGetMinX(safe) + kFooterSideInset;
  CGFloat bottom = self.compactLaneFooterTop - kLaneToFooterGap;
  CGRect shortcuts = self.junctionShortcutFrame;
  if (CGRectGetWidth(self.bounds) > CGRectGetHeight(self.bounds) && !CGRectIsEmpty(shortcuts)) {
    // 가로는 검색·주유 버튼 오른쪽 옆, 자리가 없으면 그 버튼 위다.
    left = raised ? CGRectGetMinX(shortcuts) : CGRectGetMaxX(shortcuts) + kJunctionToControlGap;
    bottom = raised ? CGRectGetMinY(shortcuts) - kJunctionToControlGap : CGRectGetMaxY(shortcuts);
  } else if (raised) {
    bottom -= kLaneArtworkHeight + kJunctionToControlGap;
  }
  return CGRectMake(left, bottom - size.height, size.width, size.height);
}

- (BOOL)roadSignIsBlocked:(CGRect)frame {
  BOOL landscape = CGRectGetWidth(self.bounds) > CGRectGetHeight(self.bounds);
  CGRect obstacles[] = {
    VisibleLaneArtwork(self),
    landscape && !self.mapDetached ? ProjectedGuideVehicle(self) : CGRectNull,
    landscape && self.currentDirectionBacking.path ? CGPathGetBoundingBox(self.currentDirectionBacking.path) : CGRectNull,
    landscape && self.nextDirectionBacking.opacity > 0 && self.nextDirectionBacking.path
        ? CGPathGetBoundingBox(self.nextDirectionBacking.path) : CGRectNull,
    landscape ? self.landscapeCenterTurnFrame : CGRectNull,
  };
  CGRect padded = CGRectInset(frame, -kJunctionToControlGap, -kJunctionToControlGap);
  for (NSUInteger i = 0; i < sizeof(obstacles) / sizeof(obstacles[0]); i++) {
    if (!CGRectIsEmpty(obstacles[i]) && CGRectIntersectsRect(padded, obstacles[i])) return YES;
  }
  return NO;
}

// 돌발 표지를 하단 바 왼쪽 끝, 새로고침 버튼 위에 차로와 같은 줄로 둔다. 차로가 그 자리까지 넓어지면 위로 올리고, 안내
// 지점이 바뀌기 전에는 내리지 않아 오르내리지 않게 한다. SDK는 배치할 때마다 원래 자리를 다시 쓰므로 같은 배치 안에서 옮긴다.
- (void)layoutRoadSigns {
  [self placeRoadSignsAvoiding:YES];
}

- (void)placeRoadSignsAvoiding:(BOOL)avoiding {
  if (self.compactLaneFooterTop <= 0) return;
  if (!CGSizeEqualToSize(self.roadSignViewport, self.bounds.size)) {
    self.roadSignViewport = self.bounds.size;
    self.roadSignViewportAt = CACurrentMediaTime();
    self.roadSignRaised = NO;
  }
  BOOL settled = CACurrentMediaTime() - self.roadSignViewportAt > 1;
  BOOL landscape = CGRectGetWidth(self.bounds) > CGRectGetHeight(self.bounds);
  NSUInteger shown = 0;
  for (UIView *sign in SDKRoadSigns(self)) {
    CGSize size = sign.bounds.size;
    BOOL visible = !sign.hidden && sign.alpha > .01;
    if (avoiding && visible && (!self.roadSignRaised || !settled)) {
      self.roadSignRaised = [self roadSignIsBlocked:[self roadSignFrameOfSize:size raised:NO]];
    }
    CGRect frame = [self roadSignFrameOfSize:size raised:self.roadSignRaised];
    CGFloat step = visible ? shown++ : 0;
    frame = CGRectOffset(frame, landscape ? step * (size.width + kJunctionToControlGap) : 0,
                         landscape ? 0 : -step * (size.height + kJunctionToControlGap));
    CGPoint center = CGPointMake(CGRectGetMidX(frame), CGRectGetMidY(frame));
    if (!CGPointEqualToPoint(sign.center, center)) sign.center = center;
  }
}

static UIView *SDKRoadEventPopup(KNNaviRouteView *view) {
  Ivar ivar = SDKObjectIvar(KNNaviView.class, "roadEventView");
  UIView *popup = ivar ? object_getIvar(view, ivar) : nil;
  return [popup isKindOfClass:NSClassFromString(@"KNRoadEventView")] && popup.superview == view ? popup : nil;
}

// 표지나 지도 핀을 눌러 여는 SDK 설명 창을 회전 카드, 버튼, 속도, 교통 막대를 피해 놓는다. 자리가 모자라면 4분의 3까지
// 창째로 줄이고, 그래도 없으면 SDK 자리에 둔다.
- (void)layoutRoadEventPopup {
  UIView *popup = SDKRoadEventPopup(self);
  BOOL shown = self.compactLaneFooterTop > 0 && popup && !popup.hidden;
  // 지도 가운데의 회전 그림은 창보다 앞에 그려져 글자와 '확인'을 덮는다. 숨김 상태는 SDK와 다른 잠금이 쓰므로 마스크로 가린다.
  CALayer *turn = SDKCenterTurn(self, NULL).layer;
  if (shown && turn && !turn.mask) { self.coveredTurnMask = [CALayer layer]; turn.mask = self.coveredTurnMask; }
  if (!shown && turn.mask && turn.mask == self.coveredTurnMask) { turn.mask = nil; self.coveredTurnMask = nil; }
  if (!shown) { self.placedRoadEventPopup = CGRectNull; return; }
  popup.transform = CGAffineTransformIdentity;
  CGSize size = popup.bounds.size;
  CGRect natural = CGRectMake(popup.center.x - size.width / 2, popup.center.y - size.height / 2, size.width, size.height);
  if (!CGRectIsEmpty(self.nativeRoadEventPopup)) natural = self.nativeRoadEventPopup;
  BOOL landscape = CGRectGetWidth(self.bounds) > CGRectGetHeight(self.bounds);
  CGRect viewport = UIEdgeInsetsInsetRect(self.bounds, self.guidanceSafeAreaInsets);
  viewport.size.width -= kJunctionToControlGap;
  viewport.origin.y += kJunctionToControlGap;
  viewport.size.height = MAX(0, self.compactLaneFooterTop - kJunctionToControlGap - CGRectGetMinY(viewport));
  CGRect rail = KNNaviTrafficBarDrawingFrame(self.junctionRailFrame);
  if (!landscape) {
    // 세로 막대는 교차로 그림 자리 아래에서 시작한다.
    CGFloat top = CGRectIsEmpty(self.reservedJunctionArtworkFrame) ? CGRectGetMinY(viewport)
                                                                   : CGRectGetMaxY(self.reservedJunctionArtworkFrame) + kJunctionToControlGap;
    rail = KNNaviTrafficBarDrawingFrame(KNNaviTrafficBarFrame(UIEdgeInsetsInsetRect(self.bounds, self.guidanceSafeAreaInsets),
                                                              top - 16, self.compactLaneFooterTop, NO));
  }
  CGRect obstacles[] = {
    self.currentDirectionBacking.path ? CGPathGetBoundingBox(self.currentDirectionBacking.path) : CGRectNull,
    self.nextDirectionBacking.opacity > 0 && self.nextDirectionBacking.path
        ? CGPathGetBoundingBox(self.nextDirectionBacking.path) : CGRectNull,
    self.junctionShortcutFrame,
    VisibleJunctionControl(self.speedMeter, self),
    VisibleJunctionControl(self.speedLimitSign, self),
    self.mapDetached ? CGRectNull : ProjectedGuideVehicle(self),
    rail,
    VisibleLaneArtwork(self),
    [self visibleRoadSignFrame],
  };
  NSUInteger count = sizeof(obstacles) / sizeof(obstacles[0]);
  CGRect frame = self.placedRoadEventPopup;
  BOOL keep = !CGRectIsEmpty(frame) && CGRectContainsRect(viewport, frame);
  for (NSUInteger i = 0; keep && i < count; i++) keep = CGRectIsEmpty(obstacles[i]) || !CGRectIntersectsRect(frame, obstacles[i]);
  if (!keep) {
    CGRect least = CGRectMake(CGRectGetMaxX(natural) - size.width * .75, CGRectGetMaxY(natural) - size.height * .75,
                              size.width * .75, size.height * .75);
    frame = FitLandscapeJunction(viewport, natural, least, CGRectNull, obstacles, count);
  }
  if (CGRectIsEmpty(frame)) frame = natural;
  self.placedRoadEventPopup = frame;
  CGFloat scale = CGRectGetWidth(frame) / size.width;
  popup.center = CGPointMake(CGRectGetMidX(frame), CGRectGetMidY(frame));
  popup.transform = CGAffineTransformMakeScale(scale, scale);
}

- (void)releaseRaisedRoadSignForDirection:(KNDirection *)direction {
  DoublePoint turn = direction.location.pos;
  if (!direction || (turn.x == self.roadSignTurn.x && turn.y == self.roadSignTurn.y)) return;
  self.roadSignTurn = turn;
  if (!self.roadSignRaised) return;
  self.roadSignRaised = NO;
  [self setNeedsLayout];
}

// SDK에 삼각 표지 그림이 있는 종류: 사고(0, 2), 공사(1), 통제(3), 날씨(5). 나머지는 흰 빈칸으로 나온다.
BOOL KNNaviHasRoadSign(SInt32 code) { return (code >= 0 && code <= 3) || code == 5; }

// 경로 객체가 바뀌면 같은 돌발 지점도 새 객체로 오므로 종류와 좌표로 찾는다.
- (BOOL)isRoadEventAhead:(KNRoadEvent *)event within:(SInt32)range guidance:(KNGuidance *)guidance {
  KNRoute *route = guidance.routesOnGuide.firstObject;
  KNLocation *here = guidance.locationGuide.location;
  if (!event || !route || self.guidanceHidden) return NO;
  for (KNRoadEvent *candidate in route.roadEventList) {
    if (candidate.code != event.code || candidate.pos.x != event.pos.x || candidate.pos.y != event.pos.y) continue;
    if (!KNNaviLocationBelongsToRoute(here, route)) {
      // 새 경로의 첫 위치가 오기 전이나 이탈 직후에는 회전 카드처럼 3초까지만 유지한다.
      if (!self.roadEventUnmatchedAt) self.roadEventUnmatchedAt = NSDate.date;
      return -self.roadEventUnmatchedAt.timeIntervalSinceNow < 3;
    }
    self.roadEventUnmatchedAt = nil;
    SInt32 distance = [route remainDistFromLocation:here] - [route remainDistFromLocation:candidate.location];
    return distance > 0 && distance <= range;
  }
  return NO;
}

// SDK는 경로를 새로 받는 동안 돌발 정보가 빈 안내를 먼저 줘 표지를 껐다 켠다. 같은 지점이 앞에 남아 있으면 같은 차례에
// 되돌려 꺼진 화면이 그려지지 않게 한다. SDK는 지점을 지나도 설명 창을 닫지 않으므로 함께 닫는다.
- (void)syncRoadEvent:(KNGuidance *)guidance {
  if (self.compactLaneFooterTop <= 0) return;
  Ivar buttonIvar = SDKObjectIvar(KNNaviView.class, "roadEventBtnView"), popupIvar = SDKObjectIvar(KNNaviView.class, "roadEventView");
  UIView *button = buttonIvar ? object_getIvar(self, buttonIvar) : nil;
  UIView *popup = popupIvar ? object_getIvar(self, popupIvar) : nil;
  SEL setter = NSSelectorFromString(@"setRoadEvent:"), close = NSSelectorFromString(@"close");
  Ivar current = button ? SDKObjectIvar(button.class, "roadEvent") : NULL;
  if (current && [button respondsToSelector:setter]) {
    KNRoadEvent *shown = object_getIvar(button, current), *next = shown;
    if (!next && [self isRoadEventAhead:self.heldRoadEvent within:kRoadEventRange guidance:guidance]) next = self.heldRoadEvent;
    if (next && !KNNaviHasRoadSign(next.code)) next = nil;
    if (next != shown) ((void (*)(id, SEL, id))objc_msgSend)(button, setter, next);
    self.heldRoadEvent = next;
  }
  Ivar opened = popup ? SDKObjectIvar(popup.class, "roadEvent") : NULL;
  if (opened && !popup.hidden && [popup respondsToSelector:close] &&
      // 지도 핀으로는 먼 지점의 창도 열 수 있으므로 거리는 제한하지 않는다.
      ![self isRoadEventAhead:object_getIvar(popup, opened) within:INT32_MAX guidance:guidance]) {
    ((void (*)(id, SEL))objc_msgSend)(popup, close);
  }
  [self layoutRoadEventPopup];
}

- (void)roadEventBtnView:(UIView *)button roadEvent:(KNRoadEvent *)event {
  [super roadEventBtnView:button roadEvent:event];
  [self layoutRoadEventPopup];
}

- (void)naviMapView:(KNNaviMapView *)mapView roadEvet:(KNRoadEvent *)event {
  [super naviMapView:mapView roadEvet:event];
  [self layoutRoadEventPopup];
}

- (CGRect)visibleRoadSignFrame {
  CGRect frame = CGRectNull;
  for (UIView *sign in SDKRoadSigns(self)) if (!sign.hidden && sign.alpha > .01) frame = CGRectUnion(frame, sign.frame);
  return frame;
}

- (void)hideEndedGuidance {
  if (!self.guidanceLock) self.guidanceLock = [KNNaviHiddenViews new];
  for (UIView *sign in SDKRoadSigns(self)) [self.guidanceLock hideView:sign];
  [self.guidanceLock hideView:self.curDirView];
  [self.guidanceLock hideView:self.nextDirView];
  [self.guidanceLock hideView:SDKCenterTurn(self, NULL)];
  UIView *lane = gLaneContainer ? object_getIvar(self, gLaneContainer) : nil;
  if ([lane isKindOfClass:NSClassFromString(@"KNLaneView")]) [self.guidanceLock hideView:lane];
  UIView *junction = gJunctionPopup ? object_getIvar(self, gJunctionPopup) : nil;
  if ([junction isKindOfClass:NSClassFromString(@"KNImgDirectionView")]) [self.guidanceLock hideView:junction];
}

// 콜백이 준 지시가 없으면 SDK가 보관한 최근 지시를 읽는다. 안내 지점 목록은 SDK의 현재 지시와
// 다를 수 있어(실측) 다음 회전을 고르는 데 쓰지 않는다.
- (void)updateManeuverWithGuide:(id<KNNaviTurn>)guide recentGuide:(id<KNNaviTurn>)recent
                          route:(KNRoute *)route position:(KNLocation *)position status:(NSString *)status {
  KNDirection *current = guide.curDirection;
  KNDirection *next = guide.nextDirection;
  BOOL nextUnconfirmed = NO;
  if (!DirectionBelongsToRoute(current, route)) {
    current = nil;
    next = nil;
    if (KNNaviLocationBelongsToRoute(position, route)) {
      KNDirection *candidate = recent.curDirection;
      if (DirectionBelongsToRoute(candidate, route) &&
          [route remainDistFromLocation:candidate.location] <= [route remainDistFromLocation:position]) {
        current = candidate;
        next = recent.nextDirection;
      }
      if (current && ![self showRecoveredDirection:current position:position]) current = nil;
      KNNextDirectionView *nextCard = self.nextDirView;
      // SDK 카드에는 아직 ‘출발’의 다음 지점이 남아 있다. 다음 회전도 같은 경로의 것으로 맞춘다.
      if (current && next && [recent isKindOfClass:KNNaviRouteTurn.class] &&
          [nextCard respondsToSelector:@selector(setDirection:)] && [nextCard respondsToSelector:@selector(setCurLocation:)]) {
        if (((UIView *)nextCard).direction != next) [(UIView *)nextCard setDirection:next];
        [nextCard setCurLocation:current.location];
      }
      nextUnconfirmed = !next || !DirectionBelongsToRoute(next, route) ||
          ![nextCard respondsToSelector:@selector(direction)] || ((UIView *)nextCard).direction != next;
    }
  } else if (position && [self.curDirView respondsToSelector:@selector(direction)] &&
             ((UIView *)self.curDirView).direction != current) {
    // 유지하던 이전 경로 객체의 지시가 남아 있으면 새 위치와 거리를 잴 수 없으므로 함께 바꾼다.
    [self holdTurn:guide from:position];
  }
  // 앱이 목록에서 고른 지점이면 SDK의 다음 카드에 다른 지점이 남아 있을 수 있다.
  if (current && [guide isKindOfClass:KNNaviRouteTurn.class] && [self.nextDirView respondsToSelector:@selector(direction)] &&
      (!next || ((UIView *)self.nextDirView).direction != next)) nextUnconfirmed = YES;
  // 거리를 끝내 구할 수 없으면 화살표만 남기지 않는다.
  if (current && ![self fillDistanceTo:current route:route from:position]) current = nil;
  NSInteger gapMeters = 0;
  if (current && current.rgCode == KNRGCode_Straight && next.rgCode == KNRGCode_RightTurn &&
      DirectionBelongsToRoute(next, route)) {
    NSInteger currentRemaining = [route remainDistFromLocation:current.location];
    NSInteger nextRemaining = [route remainDistFromLocation:next.location];
    if (nextRemaining >= 0 && currentRemaining <= route.totalDist) gapMeters = currentRemaining - nextRemaining;
  }
  NSString *title = KNNaviDirectionTitle(current, next.rgCode, gapMeters);
  NSString *fallback = current ? KNNaviManeuverTitle(current.rgCode, 0, 0) ?: UnnamedManeuverTitle(current.rgCode) : nil;
  [self showManeuver:title fallback:fallback status:status arrowHidden:NO nextUnconfirmed:nextUnconfirmed];
}

- (void)showPlace:(NSString *)name fallback:(NSString *)fallback atDistance:(NSInteger)meters {
  BOOL known = meters >= 0 && self.distanceLabel;
  if (known) [self writeDistance:meters];
  NSString *title = [name stringByTrimmingCharactersInSet:NSCharacterSet.whitespaceAndNewlineCharacterSet];
  [self showManeuver:known ? (title.length ? title : fallback) : nil fallback:known ? fallback : nil
              status:nil arrowHidden:YES nextUnconfirmed:YES];
}

- (void)showManeuver:(NSString *)title fallback:(NSString *)fallback status:(NSString *)status
         arrowHidden:(BOOL)arrowHidden nextUnconfirmed:(BOOL)nextUnconfirmed {
  BOOL sameTitle = title == self.maneuverTitle || [title isEqualToString:self.maneuverTitle];
  BOOL sameStatus = title || status == self.maneuverStatus || [status isEqualToString:self.maneuverStatus];
  BOOL sameFallback = fallback == self.maneuverFallback || [fallback isEqualToString:self.maneuverFallback];
  if (sameTitle && sameFallback && sameStatus && nextUnconfirmed == self.nextDirectionUnconfirmed &&
      arrowHidden == self.maneuverArrowHidden) return;
  // 가로 화면의 가운데 회전·차로·교차로 그림은 카드 자리를 보고 놓는다. 제목에 따라 카드 높이도 달라지므로 함께 다시 놓는다.
  if (!sameTitle || !status != !self.maneuverStatus) [self setNeedsLayout];
  self.maneuverTitle = title;
  self.maneuverFallback = fallback;
  self.maneuverStatus = status;
  self.maneuverArrowHidden = arrowHidden;
  self.nextDirectionUnconfirmed = nextUnconfirmed;
  [self.curDirView setNeedsLayout];
}

// SDK 카드는 넣어 준 위치부터 지시까지의 거리를 쓴다. 다음 카드의 거리는 현재 회전부터 잰다.
static void SetCardTurn(UIView *card, KNDirection *direction, KNLocation *location) {
  if (![card respondsToSelector:@selector(direction)] || ![card respondsToSelector:@selector(setDirection:)]) return;
  if (card.direction != direction) [card setDirection:direction];
  if (location && [card respondsToSelector:@selector(setCurLocation:)]) [(KNComponentView *)card setCurLocation:location];
}

- (void)holdTurn:(id<KNNaviTurn>)turn from:(KNLocation *)position {
  SetCardTurn(self.curDirView, turn.curDirection, position);
  if (turn.nextDirection) SetCardTurn(self.nextDirView, turn.nextDirection, turn.curDirection.location);
  // 위치를 넣으면 SDK가 가운데 그림의 표시 여부도 다시 정하므로, 보이는데 다른 지시로 바뀐 때만 맞춘다.
  UIView *center = SDKCenterTurn(self, NULL);
  if (!center.hidden && [center respondsToSelector:@selector(direction)] && center.direction != turn.curDirection) {
    SetCardTurn(center, turn.curDirection, position);
  }
}

- (UILabel *)distanceLabel {
  NSArray<UIView *> *content = self.curDirView.subviews;
  return content.count > 2 && [content[2] isKindOfClass:UILabel.class] ? (UILabel *)content[2] : nil;
}

// SDK가 숫자와 단위에 쓰던 글꼴을 그대로 쓴다.
- (void)writeDistance:(NSInteger)meters {
  UILabel *label = self.distanceLabel;
  NSString *text = KNNaviDistanceText(meters);
  NSAttributedString *sample = self.sdkDistanceSample;
  self.writtenDistance = text;
  if (!sample.length) {
    label.text = text;
    return;
  }
  NSMutableAttributedString *styled = [[NSMutableAttributedString alloc] initWithString:text
      attributes:[sample attributesAtIndex:0 effectiveRange:NULL]];
  NSRange unit = [text rangeOfCharacterFromSet:NSCharacterSet.letterCharacterSet];
  unit.length = text.length - unit.location;
  [styled setAttributes:[sample attributesAtIndex:sample.length - 1 effectiveRange:NULL] range:unit];
  label.attributedText = styled;
}

// SDK가 거리 글자를 비워 두면 같은 위치로 다시 재게 하고, 그래도 비면 경로의 남은 거리 차이로 채운다.
- (BOOL)fillDistanceTo:(KNDirection *)direction route:(KNRoute *)route from:(KNLocation *)position {
  KNCurDirectionView *card = self.curDirView;
  UILabel *distance = self.distanceLabel;
  if (!distance) return YES;
  // 앱이 채운 글자는 위치나 회전이 바뀌어도 저절로 바뀌지 않으므로 매번 다시 잰다.
  if (self.writtenDistance && [distance.text isEqualToString:self.writtenDistance]) distance.text = nil;
  if (!distance.text.length && position && [card respondsToSelector:@selector(setCurLocation:)]) [card setCurLocation:position];
  if (distance.text.length) {
    if (![distance.text isEqualToString:self.writtenDistance]) self.sdkDistanceSample = distance.attributedText;
    self.writtenDistance = nil;
    return YES;
  }
  if (!position || !route) return NO;
  NSInteger meters = [route remainDistFromLocation:position] - [route remainDistFromLocation:direction.location];
  if (meters < 0) return NO;
  [self writeDistance:meters];
  return YES;
}

- (BOOL)showRecoveredDirection:(KNDirection *)direction position:(KNLocation *)position {
  KNCurDirectionView *card = self.curDirView;
  if (![card respondsToSelector:@selector(direction)] || ![card respondsToSelector:@selector(setDirection:)] ||
      ![card respondsToSelector:@selector(setCurLocation:)]) return NO;
  if (((UIView *)card).direction != direction) [(UIView *)card setDirection:direction];
  [card setCurLocation:position];
  return YES;
}

- (UIEdgeInsets)guidanceSafeAreaInsets {
  UIEdgeInsets insets = self.safeAreaInsets;
  UIInterfaceOrientation orientation = self.window.windowScene.interfaceOrientation;
  // iPhone은 가로 컷아웃 반대편에도 같은 여백을 준다. 실제 컷아웃 쪽은 유지한다.
  if (self.compactDrivingDirection && UIDevice.currentDevice.userInterfaceIdiom == UIUserInterfaceIdiomPhone &&
      UIInterfaceOrientationIsLandscape(orientation) && insets.left > 0 && insets.left == insets.right) {
    if (orientation == UIInterfaceOrientationLandscapeLeft) insets.left = 0;
    else insets.right = 0;
  }
  return insets;
}

- (void)restoreBottomNotice {
  [self.bottomNoticeView removeObserver:self forKeyPath:@"hidden" context:&kBottomNoticeContext];
  [self.bottomNoticeView removeObserver:self forKeyPath:@"alpha" context:&kBottomNoticeContext];
  [self.bottomNoticeTitle removeObserver:self forKeyPath:@"hidden" context:&kBottomNoticeContext];
  [self.bottomNoticeLabel removeObserver:self forKeyPath:@"hidden" context:&kBottomNoticeContext];
  [self.bottomNoticeLabel removeObserver:self forKeyPath:@"text" context:&kBottomNoticeContext];
  [self.bottomNoticeLabel removeObserver:self forKeyPath:@"attributedText" context:&kBottomNoticeContext];
  [self.bottomNoticeLock restore];
  self.bottomNoticeView = nil;
  self.bottomNoticeTitle = nil;
  self.bottomNoticeLabel = nil;
  self.lastBottomNotice = nil;
}

- (void)publishBottomNotice {
  UILabel *label = self.bottomNoticeLabel;
  if (!label || label.hidden || self.bottomNoticeTitle.hidden ||
      [self.bottomNoticeLock isRequestedHidden:self.bottomNoticeView]) {
    self.lastBottomNotice = nil;
    return;
  }
  NSString *text = [label.text ?: label.attributedText.string ?: @""
      stringByTrimmingCharactersInSet:NSCharacterSet.whitespaceAndNewlineCharacterSet];
  if (!text.length) {
    self.lastBottomNotice = nil;
    return;
  }
  if ([text isEqualToString:self.lastBottomNotice]) return;
  self.lastBottomNotice = text;
  if (self.onBottomNotice) self.onBottomNotice(text);
}

- (void)observeValueForKeyPath:(NSString *)keyPath ofObject:(id)object
                       change:(NSDictionary *)change context:(void *)context {
  if (context == &kBottomNoticeContext) {
    // SDK는 앱이 숨겨 둔 창을 닫을 때 신호를 주지 않는다. 문구를 새로 띄울 때마다 투명도를 0부터 올리므로, 같은 문구가
    // 다시 와도 새 문구로 본다.
    if ([keyPath isEqualToString:@"alpha"] && self.bottomNoticeView.alpha <= .01) self.lastBottomNotice = nil;
    // SDK의 문자열과 가시성 변경이 같은 사이클에 끝난 뒤 전달한다.
    __weak KNNaviRouteView *weakSelf = self;
    dispatch_async(dispatch_get_main_queue(), ^{ [weakSelf publishBottomNotice]; });
    return;
  }
  [super observeValueForKeyPath:keyPath ofObject:object change:change context:context];
}

- (void)refreshBottomNotice {
  if (!self.onBottomNotice) {
    [self restoreBottomNotice];
    return;
  }
  if (self.bottomNoticeLabel && self.bottomNoticeView.superview == self &&
      self.bottomNoticeTitle.superview == self.bottomNoticeView &&
      self.bottomNoticeLabel.superview == self.bottomNoticeTitle) return;
  [self restoreBottomNotice];
  // 고정 SDK에서 확인한 하단 알림 계층만 처리한다.
  for (UIView *info in self.subviews) {
    if (![NSStringFromClass(info.class) isEqualToString:@"KNInfoView"]) continue;
    for (UIView *title in info.subviews) {
      if (![NSStringFromClass(title.class) isEqualToString:@"InfoTitleLabel"]) continue;
      for (UIView *child in title.subviews) {
        if (![child isKindOfClass:UILabel.class]) continue;
        self.bottomNoticeView = info;
        self.bottomNoticeTitle = title;
        self.bottomNoticeLabel = (UILabel *)child;
        self.bottomNoticeLock = [KNNaviHiddenViews new];
        [self.bottomNoticeLock hideView:info];
        [info addObserver:self forKeyPath:@"hidden" options:0 context:&kBottomNoticeContext];
        [info addObserver:self forKeyPath:@"alpha" options:0 context:&kBottomNoticeContext];
        [title addObserver:self forKeyPath:@"hidden" options:0 context:&kBottomNoticeContext];
        [child addObserver:self forKeyPath:@"hidden" options:0 context:&kBottomNoticeContext];
        [child addObserver:self forKeyPath:@"text" options:0 context:&kBottomNoticeContext];
        [child addObserver:self forKeyPath:@"attributedText" options:0 context:&kBottomNoticeContext];
        [self publishBottomNotice];
        return;
      }
    }
  }
}

- (void)setLaneAhead:(BOOL)laneAhead {
  if (_laneAhead == laneAhead) return;
  _laneAhead = laneAhead;
  InstallLaneLayout();
  UIView *lane = gLaneContainer ? object_getIvar(self, gLaneContainer) : nil;
  UILabel *label = [lane isKindOfClass:NSClassFromString(@"KNLaneView")] && gLaneDistance ? object_getIvar(lane, gLaneDistance) : nil;
  if (![label isKindOfClass:UILabel.class]) return;
  NSString *distance = objc_getAssociatedObject(label, &kLaneDistanceTextKey);
  objc_setAssociatedObject(label, &kLaneDistancePlainKey, nil, OBJC_ASSOCIATION_RETAIN_NONATOMIC);
  if (distance) label.text = distance;
  [lane setNeedsLayout];
}

- (void)setLaneSuppressed:(BOOL)suppressed {
  InstallLaneLayout();
  if (self.guidanceHidden) { [self hideEndedGuidance]; return; }
  if (!gLaneContainer) return;
  UIView *lane = object_getIvar(self, gLaneContainer);
  if (![lane isKindOfClass:NSClassFromString(@"KNLaneView")]) return;
  if (suppressed && !object_getIvar(lane, gLaneHipass)) {
    if (!self.laneLock) self.laneLock = [KNNaviHiddenViews new];
    [self.laneLock hideView:lane];
  } else {
    [self.laneLock restore];
  }
  [self scheduleLandscapeAlignment];
}

- (void)layoutDrivingDirection {
  UIView *banner = self.curDirView;
  NSArray<UIView *> *content = banner.subviews;
  UIView *map = self.mapView.subviews.firstObject;
  CGFloat statusHeight = self.safeAreaInsets.top;
  BOOL compact = self.compactDrivingDirection && !banner.hidden && self.window &&
      banner.superview == self && [map isKindOfClass:KNMapView.class] && content.count == 4 &&
      [content[0] isKindOfClass:UIImageView.class] && [content[1] isKindOfClass:UIImageView.class] &&
      [content[2] isKindOfClass:UILabel.class] && [NSStringFromClass(content[3].class) isEqualToString:@"KNAutoScrollLabel"] &&
      (!banner.layer.mask || banner.layer.mask == self.directionMask) && InstallDrivingLayout();

  BOOL wasCompact = self.directionMask && banner.layer.mask == self.directionMask;
  // 도착 뒤에도 상태 표시줄 뒤에 안내 중과 같은 배경을 남긴다.
  if (self.guidanceHidden) self.directionStatusBackground.frame = CGRectMake(0, 0, CGRectGetWidth(self.bounds), statusHeight);
  if (!compact && !wasCompact) return;
  self.directionStatusBackground.hidden = !compact && !self.guidanceHidden;
  if (!compact) {
    [self.directionIconLock restore];
    banner.layer.mask = nil;
    self.directionShadow.hidden = YES;
    self.directionTransitionPending = NO;
    self.nextDirectionRevealAt = 0;
    CancelNextDirectionReveal(self);
    StopDirectionMotion(self);
    self.shownText = nil;
    self.drivingManeuver.alpha = 0;
    self.browsingDistance.alpha = 0;
    self.browsingManeuver.alpha = 0;
    self.nextDirView.alpha = 1;
    if (content.count == 4 && [content[2] isKindOfClass:UILabel.class]) {
      ((UILabel *)content[2]).adjustsFontSizeToFitWidth = NO;
      content[2].alpha = 1;
      content[3].alpha = 1;
    }
    [self.nextDirView setBackgroundColor:[KNNaviTheme nextTurnColorForNight:NO]
                              nightColor:[KNNaviTheme nextTurnColorForNight:YES]];
    [banner setNeedsLayout];
    [self.mapView setNeedsLayout];
    return;
  }

  if (!self.directionStatusBackground) {
    self.directionStatusBackground = [UIView new];
    self.directionStatusBackground.userInteractionEnabled = NO;
    [self insertSubview:self.directionStatusBackground belowSubview:banner];
    self.drivingManeuver = [UILabel new];
    self.drivingManeuver.alpha = 0;
    [content[0] addSubview:self.drivingManeuver];
    self.outgoingManeuver = [UILabel new];
    self.outgoingManeuver.alpha = 0;
    self.outgoingManeuver.textColor = UIColor.whiteColor;
    self.outgoingManeuver.isAccessibilityElement = NO;
    [content[0] addSubview:self.outgoingManeuver];
    self.browsingDistance = [UILabel new];
    self.browsingDistance.adjustsFontSizeToFitWidth = YES;
    self.browsingDistance.minimumScaleFactor = .6;
    self.browsingDistance.alpha = 0;
    [content[0] addSubview:self.browsingDistance];
    self.browsingManeuver = [UILabel new];
    self.browsingManeuver.alpha = 0;
    [content[0] addSubview:self.browsingManeuver];
    self.directionMotion = [CALayer layer];
    self.directionMotion.opacity = 0;
    [content[0].layer addSublayer:self.directionMotion];
    self.directionMask = [CAShapeLayer layer];
    self.directionShadow = [CALayer layer];
    [self.layer insertSublayer:self.directionShadow below:self.directionStatusBackground.layer];
    self.nextDirectionBacking = [CAShapeLayer layer];
    self.nextDirectionBacking.shadowOpacity = .20;
    self.nextDirectionBacking.shadowRadius = 7;
    self.nextDirectionBacking.shadowOffset = CGSizeMake(0, 3);
    [self.directionShadow addSublayer:self.nextDirectionBacking];
    self.currentDirectionBacking = [CAShapeLayer layer];
    self.currentDirectionBacking.shadowOpacity = .30;
    self.currentDirectionBacking.shadowRadius = 5;
    self.currentDirectionBacking.shadowOffset = CGSizeMake(0, 3);
    [self.directionShadow addSublayer:self.currentDirectionBacking];
  }
  if (!wasCompact) [self.nextDirView setBackgroundColor:UIColor.clearColor nightColor:UIColor.clearColor];
  self.directionShadow.hidden = NO;
  self.directionStatusBackground.frame = CGRectMake(0, 0, CGRectGetWidth(self.bounds), statusHeight);
  self.directionStatusBackground.backgroundColor = content[0].backgroundColor;

  banner.layer.mask = self.directionMask;
  if (!wasCompact || CGRectGetMinY(map.frame) != statusHeight) [self.mapView setNeedsLayout];
  [banner setNeedsLayout];
}

// SDK는 차로 그림과 안전 표지에서 손을 떼는 순간 확인 없이 좌표와 시각을 카카오에 오류제보로 보낸다(NAV-232).
static BOOL ReportsWhenTapped(UIView *hit, UIView *root) {
  Class lane = NSClassFromString(@"KNLaneView"), safety = NSClassFromString(@"KNSafetyView");
  for (UIView *each = hit; each && each != root; each = each.superview) {
    if ((lane && [each isKindOfClass:lane]) || (safety && [each isKindOfClass:safety])) return YES;
  }
  return NO;
}

- (UIView *)hitTest:(CGPoint)point withEvent:(UIEvent *)event {
  UIView *hit = [super hitTest:point withEvent:event];
  // 지도로 넘기면 그림 아래 장소가 눌리므로 여기서 받고 아무것도 하지 않는다.
  if (ReportsWhenTapped(hit, self)) return self;
  UIView *banner = self.curDirView;
  if (self.directionMask && banner.layer.mask == self.directionMask &&
      (hit == banner || [hit isDescendantOfView:banner]) &&
      (!self.directionMask.path || // 숨긴 카드 자리는 바로 지도가 받는다. 화면에 그려진 값은 한 박자 늦다
       !CGRectContainsPoint((self.directionMask.presentationLayer ?: self.directionMask).frame,
                            [self convertPoint:point toView:banner]))) {
    return [self.mapView hitTest:[self convertPoint:point toView:self.mapView] withEvent:event];
  }
  UIView *next = self.nextDirView;
  CAShapeLayer *backing = self.nextDirectionBacking.presentationLayer ?: self.nextDirectionBacking;
  if (CGRectGetWidth(self.bounds) > CGRectGetHeight(self.bounds) &&
      backing.path && backing.opacity > 0 && (hit == next || [hit isDescendantOfView:next]) &&
      !CGPathContainsPoint(backing.path, NULL, point, NO)) {
    return [self.mapView hitTest:[self convertPoint:point toView:self.mapView] withEvent:event];
  }
  return hit;
}

- (void)traitCollectionDidChange:(UITraitCollection *)previous {
  [super traitCollectionDidChange:previous];
  if ([previous.preferredContentSizeCategory isEqualToString:self.traitCollection.preferredContentSizeCategory]) return;
  [self setNeedsLayout];
  [self.curDirView setNeedsLayout];
}

- (void)didAddSubview:(UIView *)subview {
  [super didAddSubview:subview];
  if ([subview isKindOfClass:NSClassFromString(@"KNCurSpeedView")]) self.speedMeter = subview;
  if ([subview isKindOfClass:NSClassFromString(@"KNSafetyView")]) self.speedLimitSign = subview;
  // 돌발 표지(KNRoadEventBtnView)도 나침반을 상속한다. 나침반만 숨긴다.
  if (![subview isMemberOfClass:NSClassFromString(@"KNCompassView")]) return;
  if (!self.compassLock) self.compassLock = [KNNaviHiddenViews new];
  [self.compassLock hideView:subview];
}

- (void)layoutSubviews {
  [self restoreSpeedLayout];
  [self restoreLandscapeMapTransform];
  [self restoreJunctionImagePosition];
  UIView *eventPopup = SDKRoadEventPopup(self);
  if (eventPopup) eventPopup.transform = CGAffineTransformIdentity;
  self.layingOutSDK = YES;
  [super layoutSubviews];
  [self layoutDrivingDirection];
  [self layoutSpeed];
  [self placeRoadSignsAvoiding:NO]; // 차로는 아직 SDK 임시 자리라 겹침은 아래에서 본다
  [self refreshBottomNotice];
  // SDK 그림과 닫기 버튼은 이미지 유무와 관계없이 팝업 bounds를 기준으로 배치된다.
  if (gJunctionPopup) {
    UIView *popup = object_getIvar(self, gJunctionPopup);
    if (popup.superview == self) [popup layoutIfNeeded];
  }
  self.layingOutSDK = NO;
  if (eventPopup) self.nativeRoadEventPopup = eventPopup.frame;
  if (self.guidanceHidden) [self hideEndedGuidance]; // 끝난 뒤 새로 생긴 SDK 뷰도 숨긴다
  if (self.compactLaneFooterTop > 0 && CGRectGetWidth(self.bounds) > CGRectGetHeight(self.bounds)) {
    // 아래 배치는 자차와 회전 카드의 자리를 읽는다. 지도 확대와 카드를 먼저 끝내야 한 프레임 어긋나지 않는다.
    [self.mapView setNeedsLayout];
    [self.mapView layoutIfNeeded];
    [self.nextDirView layoutIfNeeded];
    [self.curDirView layoutIfNeeded];
  }
  [self layoutLandscapeCenterTurn];
  // 교차로 그림은 차로를 피해 크기를 정한다. 차로가 나중에 움직이면 크기가 다시 바뀌어 배치가 끝없이 되풀이된다.
  [self layoutLane];
  [self layoutRoadSigns];
  [self layoutJunctionImage];
  [self layoutRoadEventPopup];
  [self scheduleLandscapeAlignment];
}

- (void)restoreCenterTurnTransform {
  if (!self.centerTurnAdjusted) return;
  UIView *center = SDKCenterTurn(self, NULL);
  if (center && CATransform3DEqualToTransform(center.layer.sublayerTransform, self.centerTurnTransform)) {
    [CATransaction begin];
    [CATransaction setDisableActions:YES];
    center.layer.sublayerTransform = self.centerTurnSDKTransform;
    [CATransaction commit];
  }
  self.centerTurnAdjusted = NO;
}

- (void)layoutLandscapeCenterTurn {
  self.landscapeCenterTurnFrame = CGRectNull;
  if (self.guidanceHidden) return;
  UIView *leftover = SDKCenterTurn(self, NULL);
  if (leftover && self.compactDrivingDirection && self.directionMask && !self.mapDetached && !self.maneuverTitle.length) {
    // 회전 카드가 보이지 않는 동안 지도 가운데에 지난 회전 그림만 남지 않게 한다.
    [self restoreCenterTurnTransform];
    if (!self.centerTurnLock) self.centerTurnLock = [KNNaviHiddenViews new];
    [self.centerTurnLock hideView:leftover];
    return;
  }
  if (self.compactLaneFooterTop <= 0 || !self.compactDrivingDirection || self.mapDetached ||
      CGRectGetWidth(self.bounds) <= CGRectGetHeight(self.bounds)) {
    [self restoreCenterTurnTransform];
    [self.centerTurnLock restore];
    return;
  }

  CGRect vehicle = ProjectedGuideVehicle(self);
  if (CGRectIsEmpty(vehicle)) vehicle = [self landscapeJunctionVehicleFrame];
  CGRect children = CGRectNull;
  UIView *center = SDKCenterTurn(self, &children);
  CGPathRef currentPath = self.currentDirectionBacking.path;
  if (!center || !currentPath || CGRectIsEmpty(vehicle)) {
    [self restoreCenterTurnTransform];
    [self.centerTurnLock restore];
    return;
  }

  CGRect current = CGPathGetBoundingBox(currentPath);
  UIView *nextIcon = self.nextDirView.subviews.firstObject;
  BOOL hasNextRow = self.nextDirectionBacking.opacity > 0;
  CGRect next = hasNextRow && self.nextDirectionBacking.path
      ? CGPathGetBoundingBox(self.nextDirectionBacking.path) : CGRectNull;
  CGFloat rowY = !CGRectIsEmpty(next) && !CGRectIsEmpty(nextIcon.bounds)
      ? [nextIcon convertPoint:CGPointMake(CGRectGetMidX(nextIcon.bounds), CGRectGetMidY(nextIcon.bounds))
                     toView:self].y
      : CGRectGetMaxY(current) + 22;
  CGRect safe = UIEdgeInsetsInsetRect(self.bounds, self.guidanceSafeAreaInsets);
  CGFloat top = CGRectGetMinY(safe) + kJunctionToControlGap;
  CGFloat bottom = MIN(CGRectGetMaxY(safe), self.compactLaneFooterTop - kLaneToFooterGap - kLaneArtworkHeight)
      - kJunctionToControlGap;
  CGFloat right = MIN(CGRectGetMinX(vehicle), CGRectGetMaxX(safe)) - kJunctionToControlGap;
  CGFloat left = CGRectGetMinX(safe) + kJunctionToControlGap;
  CATransform3D sdk = self.centerTurnAdjusted && CATransform3DEqualToTransform(center.layer.sublayerTransform, self.centerTurnTransform)
      ? self.centerTurnSDKTransform : center.layer.sublayerTransform;
  if (!CATransform3DIsIdentity(sdk) || center.clipsToBounds) {
    [self restoreCenterTurnTransform];
    [self.centerTurnLock restore];
    return;
  }
  CGRect original = [center convertRect:children toView:self];
  CGFloat width = CGRectGetWidth(original);
  CGFloat height = CGRectGetHeight(original);
  if (width <= 0 || height <= 0) {
    [self restoreCenterTurnTransform];
    [self.centerTurnLock restore];
    return;
  }
  CGRect band = CGRectMake(CGRectGetMinX(safe), rowY - height / 2, CGRectGetWidth(safe), height);
  if (CGRectIntersectsRect(band, current)) left = MAX(left, CGRectGetMaxX(current) + kJunctionToControlGap);
  if (CGRectIntersectsRect(band, next)) left = MAX(left, CGRectGetMaxX(next) + kJunctionToControlGap);

  CGFloat scale = MIN(1, MIN((right - left) / width, 2 * MIN(rowY - top, bottom - rowY) / height));
  if (scale < .65) {
    // 같은 행이 지나치게 좁으면 카드 아래의 안전한 공간에 원래 비율로 표시한다.
    top = MAX(top, CGRectGetMaxY(CGRectUnion(current, next)) + kJunctionToControlGap);
    left = CGRectGetMinX(safe) + kJunctionToControlGap;
    scale = MIN(1, MIN((right - left) / width, (bottom - top) / height));
    rowY = top + height * scale / 2;
  }
  if (scale <= 0) {
    [self restoreCenterTurnTransform];
    UIView *lane = gLaneContainer ? object_getIvar(self, gLaneContainer) : nil;
    UIImageView *image = lane && gLaneImage ? object_getIvar(lane, gLaneImage) : nil;
    BOOL visible = lane && !lane.hidden && lane.alpha > .01 && !image.hidden && image.image != nil;
    if (visible && CGRectIntersectsRect([center convertRect:children toView:self],
                                      [image convertRect:image.bounds toView:self])) {
      if (!self.centerTurnLock) self.centerTurnLock = [KNNaviHiddenViews new];
      [self.centerTurnLock hideView:center];
    } else {
      [self.centerTurnLock restore];
    }
    return;
  }

  [self.centerTurnLock restore];
  CGRect reserved = CGRectMake(right - width * scale, rowY - height * scale / 2, width * scale, height * scale);
  CGPoint target = [self convertPoint:CGPointMake(CGRectGetMidX(reserved), CGRectGetMidY(reserved)) toView:center];
  CGRect bounds = center.bounds;
  CGPoint anchor = CGPointMake(CGRectGetMinX(bounds) + CGRectGetWidth(bounds) * center.layer.anchorPoint.x,
                               CGRectGetMinY(bounds) + CGRectGetHeight(bounds) * center.layer.anchorPoint.y);
  CGAffineTransform transform = CGAffineTransformMake(scale, 0, 0, scale,
      target.x - anchor.x - (CGRectGetMidX(children) - anchor.x) * scale,
      target.y - anchor.y - (CGRectGetMidY(children) - anchor.y) * scale);
  CATransform3D layout = CATransform3DMakeAffineTransform(transform);
  if (!CATransform3DEqualToTransform(center.layer.sublayerTransform, layout)) {
    // SDK가 다음 프레임에도 부모 뷰를 배치하므로 렌더링 레이어의 자식만 함께 이동한다.
    [CATransaction begin];
    [CATransaction setDisableActions:YES];
    center.layer.sublayerTransform = layout;
    [CATransaction commit];
  }
  self.centerTurnTransform = layout;
  self.centerTurnSDKTransform = sdk;
  self.centerTurnAdjusted = YES;
  self.landscapeCenterTurnFrame = reserved;
}

- (void)layoutLane {
  UIView *lane = gLaneContainer && self.compactLaneFooterTop > 0 ? object_getIvar(self, gLaneContainer) : nil;
  if (![lane isKindOfClass:UIView.class]) return;
  [lane setNeedsLayout];
  [lane layoutIfNeeded];
}

- (void)setJunctionShortcutFrame:(CGRect)frame {
  if (CGRectEqualToRect(_junctionShortcutFrame, frame)) return;
  _junctionShortcutFrame = frame;
  if (!CGRectIsEmpty(frame)) InstallJunctionLayout();
  [self layoutRoadSigns];
  [self layoutLane]; // 거리 글자가 버튼을 피한다
  [self layoutJunctionImage];
}

- (void)setOnJunctionFramesChanged:(void (^)(void))onJunctionFramesChanged {
  _onJunctionFramesChanged = [onJunctionFramesChanged copy];
  if (_onJunctionFramesChanged) InstallJunctionLayout();
}

- (void)setJunctionRailFrame:(CGRect)frame {
  if (CGRectEqualToRect(_junctionRailFrame, frame)) return;
  _junctionRailFrame = frame;
  [self setNeedsLayout];
}

- (void)publishJunctionArtwork:(CGRect)artwork close:(CGRect)close {
  if (CGRectEqualToRect(self.reservedJunctionArtworkFrame, artwork) && CGRectEqualToRect(self.reservedJunctionCloseFrame, close)) return;
  CGRect rail = self.junctionRailFrame;
  BOOL affectsRail = CGRectIsEmpty(rail) ||
      JunctionAffectsRail(self.reservedJunctionArtworkFrame, rail) ||
      JunctionAffectsRail(self.reservedJunctionCloseFrame, rail) ||
      JunctionAffectsRail(artwork, rail) || JunctionAffectsRail(close, rail);
  self.reservedJunctionArtworkFrame = artwork;
  self.reservedJunctionCloseFrame = close;
  // 그림이 계속 막대 옆 열에 있으면 presenter 레이아웃을 다시 요청할 이유가 없다.
  if (affectsRail && self.onJunctionFramesChanged) self.onJunctionFramesChanged();
}

- (void)restoreJunctionImagePosition {
  UIView *popup = self.shiftedJunctionPopup;
  if (popup && CGPointEqualToPoint(popup.center, self.shiftedJunctionCenter)) {
    CGPoint center = popup.center;
    center.x -= self.junctionShift.x;
    center.y -= self.junctionShift.y;
    [UIView performWithoutAnimation:^{ popup.center = center; }];
  }
  self.shiftedJunctionPopup = nil;
  self.junctionShift = CGPointZero;
  popup = self.resizedJunctionPopup;
  if (popup && CGRectEqualToRect(popup.frame, self.placedJunctionFrame)) {
    UIView *artwork = object_getIvar(popup, gJunctionArtwork);
    UIView *close = object_getIvar(popup, gJunctionClose);
    [UIView performWithoutAnimation:^{
      SetJunctionPopupFrame(popup, self.nativeJunctionFrame);
      artwork.frame = [popup convertRect:self.nativeJunctionArtwork fromView:self];
      close.frame = [popup convertRect:self.nativeJunctionClose fromView:self];
    }];
  }
  self.resizedJunctionPopup = nil;
}

- (CGRect)landscapeJunctionVehicleFrame {
  CGRect projected = ProjectedGuideVehicle(self);
  if (!CGRectIsEmpty(projected)) return CGRectInset(projected, -2, -2);
  UIView *mapView = self.mapView.subviews.firstObject;
  if (![mapView isKindOfClass:KNMapView.class]) return CGRectNull;
  KNMapView *map = (KNMapView *)mapView;
  KNMapUserLocation *vehicle = map.userLocation;
  CGSize icon = vehicle.icon ? vehicle.icon.size : self.vehicleImages.firstObject.size;
  // 안내가 시작되기 전에는 실제 자차 좌표가 없어 카메라 앵커 주변을 넉넉히 확보한다.
  FloatPoint anchor = map.anchor;
  if (!anchor.x && !anchor.y) { anchor.x = 0.5; anchor.y = 0.5; }
  CGPoint center = CGPointMake(CGRectGetMinX(map.bounds) + CGRectGetWidth(map.bounds) * anchor.x + icon.width / 2,
                               CGRectGetMinY(map.bounds) + CGRectGetHeight(map.bounds) * anchor.y);
  CGRect body = CGRectMake(center.x - icon.width / 2, center.y - icon.height / 2, icon.width, icon.height);
  return CGRectInset([map convertRect:body toView:self], -2, -2);
}

typedef struct {
  CGSize naturalSize;
  CGSize minimumSize;
  CGPoint preferred;
  CGRect frame;
  CGFloat scale;
  CGFloat distance;
} JunctionPlacement;

static void ConsiderJunctionSlot(JunctionPlacement *placement, CGRect slot) {
  CGFloat scale = MIN(1, MIN(CGRectGetWidth(slot) / placement->naturalSize.width,
                             CGRectGetHeight(slot) / placement->naturalSize.height));
  CGFloat width = placement->naturalSize.width * scale;
  CGFloat height = placement->naturalSize.height * scale;
  if (scale < placement->scale || width < placement->minimumSize.width || height < placement->minimumSize.height) return;

  // 같은 크기로 들어가면 막대에 가까운 오른쪽과 SDK의 원래 높이를 우선한다.
  CGFloat right = CGRectGetMaxX(slot);
  CGFloat top = MAX(CGRectGetMinY(slot), MIN(placement->preferred.y, CGRectGetMaxY(slot) - height));
  CGFloat horizontal = placement->preferred.x - right;
  CGFloat vertical = placement->preferred.y - top;
  CGFloat distance = horizontal * horizontal + vertical * vertical;
  if (scale == placement->scale && distance >= placement->distance) return;
  placement->scale = scale;
  placement->frame = CGRectMake(right - width, top, width, height);
  placement->distance = distance;
}

static int CompareJunctionObstacleX(const void *a, const void *b) {
  CGFloat ax = CGRectGetMinX(*(const CGRect *)a);
  CGFloat bx = CGRectGetMinX(*(const CGRect *)b);
  return (ax > bx) - (ax < bx);
}

static CGRect FitLandscapeJunction(CGRect viewport, CGRect artwork, CGRect close, CGRect previous,
                                   const CGRect *obstacles, NSUInteger count) {
  if (CGRectIsEmpty(viewport) || CGRectIsEmpty(artwork) || !CGRectContainsRect(artwork, close)) return CGRectNull;

  CGRect blocked[count];
  NSUInteger used = 0;
  for (NSUInteger i = 0; i < count; i++) {
    if (CGRectIsEmpty(obstacles[i])) continue;
    CGRect padded = CGRectInset(obstacles[i], -kJunctionToControlGap, -kJunctionToControlGap);
    CGRect intersection = CGRectIntersection(viewport, padded);
    if (!CGRectIsEmpty(intersection)) blocked[used++] = intersection;
  }
  qsort(blocked, used, sizeof(CGRect), CompareJunctionObstacleX);
  JunctionPlacement placement = {
    .naturalSize = artwork.size,
    // 닫기 버튼의 오른쪽·아래쪽 여백과 실제 터치 크기를 축소하지 않는다.
    .minimumSize = CGSizeMake(CGRectGetMaxX(artwork) - CGRectGetMinX(close),
                              CGRectGetMaxY(artwork) - CGRectGetMinY(close)),
    .preferred = CGPointMake(CGRectGetMaxX(viewport), CGRectGetMinY(artwork)),
    .frame = CGRectNull,
    .distance = INFINITY,
  };

  // 장애물의 위·아래 경계로 띠를 만들고 각 띠에서 좌우의 빈 공간을 찾는다.
  for (NSUInteger i = 0; i <= used; i++) {
    CGFloat top = i == used ? CGRectGetMinY(viewport) : CGRectGetMaxY(blocked[i]);
    for (NSUInteger j = 0; j <= used; j++) {
      CGFloat bottom = j == used ? CGRectGetMaxY(viewport) : CGRectGetMinY(blocked[j]);
      if (bottom - top < placement.minimumSize.height) continue;
      CGFloat left = CGRectGetMinX(viewport);
      for (NSUInteger k = 0; k < used; k++) {
        CGRect obstacle = blocked[k];
        if (CGRectGetMaxY(obstacle) <= top || CGRectGetMinY(obstacle) >= bottom) continue;
        CGFloat gap = CGRectGetMinX(obstacle) - left;
        if (gap > 0) ConsiderJunctionSlot(&placement, CGRectMake(left, top, gap, bottom - top));
        left = MAX(left, CGRectGetMaxX(obstacle));
      }
      CGFloat gap = CGRectGetMaxX(viewport) - left;
      if (gap > 0) ConsiderJunctionSlot(&placement, CGRectMake(left, top, gap, bottom - top));
    }
  }
  if (!CGRectIsEmpty(placement.frame) && CGRectContainsRect(viewport, previous) &&
      CGSizeEqualToSize(placement.frame.size, previous.size)) {
    BOOL clear = YES;
    for (NSUInteger i = 0; i < used; i++) {
      if (CGRectIntersectsRect(previous, blocked[i])) { clear = NO; break; }
    }
    if (clear) return previous;
  }
  return placement.frame;
}

- (CGRect)landscapeJunctionArtwork:(CGRect)natural close:(CGRect)close vehicle:(CGRect)vehicle {
  CGRect rail = KNNaviTrafficBarDrawingFrame(self.junctionRailFrame);
  CGRect viewport = UIEdgeInsetsInsetRect(self.bounds, self.guidanceSafeAreaInsets);
  CGFloat bottom = CGRectGetMaxY(viewport);
  if (self.compactLaneFooterTop > 0) bottom = MIN(bottom, self.compactLaneFooterTop - kJunctionToControlGap);
  viewport.size.height = MAX(0, bottom - CGRectGetMinY(viewport));

  UIView *lane = gLaneContainer ? object_getIvar(self, gLaneContainer) : nil;
  UIImageView *laneArt = lane && gLaneImage ? object_getIvar(lane, gLaneImage) : nil;
  UILabel *laneDistance = lane && gLaneDistance ? object_getIvar(lane, gLaneDistance) : nil;
  BOOL laneVisible = lane && !lane.hidden && lane.alpha > .01 && laneArt.image && !laneArt.hidden;
  CGRect laneText = laneVisible && [laneDistance isKindOfClass:UILabel.class] && !laneDistance.hidden
      ? [laneDistance convertRect:laneDistance.bounds toView:self]
      : CGRectNull;
  UIView *centerTurn = SDKCenterTurn(self, NULL);
  CGRect obstacles[] = {
    self.currentDirectionBacking.path ? CGPathGetBoundingBox(self.currentDirectionBacking.path) : CGRectNull,
    self.nextDirectionBacking.opacity > 0 && self.nextDirectionBacking.path
        ? CGPathGetBoundingBox(self.nextDirectionBacking.path) : CGRectNull,
    centerTurn && !centerTurn.hidden ? self.landscapeCenterTurnFrame : CGRectNull,
    self.junctionShortcutFrame,
    VisibleJunctionControl(self.speedMeter, self),
    VisibleJunctionControl(self.speedLimitSign, self),
    [self visibleRoadSignFrame],
    vehicle,
    rail,
    laneVisible ? [laneArt convertRect:laneArt.bounds toView:self] : CGRectNull,
    laneText,
  };
  CGRect previous = self.resizedJunctionPopup ? self.placedJunctionFrame : CGRectNull;
  return FitLandscapeJunction(viewport, natural, close, previous, obstacles, sizeof(obstacles) / sizeof(obstacles[0]));
}

- (void)layoutPortraitJunction:(UIView *)popup artwork:(UIImageView *)artwork close:(UIButton *)close {
  if (self.shiftedJunctionPopup != popup) [self restoreJunctionImagePosition];
  CGPoint previous = CGPointEqualToPoint(popup.center, self.shiftedJunctionCenter) ? self.junctionShift : CGPointZero;
  CGRect imageFrame = [artwork isKindOfClass:UIImageView.class] && !CGRectIsEmpty(artwork.bounds)
      ? [artwork convertRect:artwork.bounds toView:self] : CGRectNull;
  CGRect closeFrame = [close isKindOfClass:UIButton.class] && !CGRectIsEmpty(close.bounds)
      ? [close convertRect:close.bounds toView:self] : CGRectNull;
  CGRect natural = CGRectOffset(CGRectUnion(imageFrame, closeFrame), -previous.x, -previous.y);
  CGRect fuel = self.junctionShortcutFrame;
  CGFloat shift = 0;
  if (!CGRectIsEmpty(imageFrame) && !CGRectIsEmpty(fuel) && CGRectIntersectsRect(natural, fuel)) {
    CGFloat desired = CGRectGetMaxY(fuel) + kJunctionToControlGap - CGRectGetMinY(natural);
    CGFloat limit = self.compactLaneFooterTop > 0 ? self.compactLaneFooterTop : CGRectGetMaxY(self.bounds);
    if (CGRectGetMaxY(natural) + desired <= limit - kJunctionToControlGap) shift = desired;
  }
  CGFloat delta = shift - previous.y;
  if (delta) {
    CGPoint center = CGPointMake(popup.center.x, popup.center.y + delta);
    [UIView performWithoutAnimation:^{ popup.center = center; }];
  }
  self.shiftedJunctionPopup = shift ? popup : nil;
  self.shiftedJunctionCenter = popup.center;
  self.junctionShift = CGPointMake(0, shift);
  [self publishJunctionArtwork:CGRectIsEmpty(imageFrame) ? CGRectNull : CGRectOffset(imageFrame, 0, delta)
                       close:CGRectIsEmpty(closeFrame) ? CGRectNull : CGRectOffset(closeFrame, 0, delta)];
}

- (void)layoutJunctionImage {
  if (!gJunctionPopup || self.layingOutSDK || self.guidanceHidden) return;
  UIView *popup = object_getIvar(self, gJunctionPopup);
  if (![popup isKindOfClass:NSClassFromString(@"KNImgDirectionView")] || popup.superview != self) {
    [self.junctionSpaceLock restore];
    [self restoreJunctionImagePosition];
    [self publishJunctionArtwork:CGRectNull close:CGRectNull];
    return;
  }
  UIImageView *artwork = object_getIvar(popup, gJunctionArtwork);
  UIButton *close = object_getIvar(popup, gJunctionClose);
  if (CGRectGetWidth(self.bounds) <= CGRectGetHeight(self.bounds)) {
    self.junctionVehicleReservation = CGRectNull;
    [self.junctionSpaceLock restore];
    [self layoutPortraitJunction:popup artwork:artwork close:close];
    return;
  }

  BOOL placed = popup == self.resizedJunctionPopup && CGRectEqualToRect(popup.frame, self.placedJunctionFrame);
  if (!placed) {
    [self restoreJunctionImagePosition];
    self.nativeJunctionFrame = popup.frame;
    self.nativeJunctionArtwork = [artwork isKindOfClass:UIImageView.class] && !CGRectIsEmpty(artwork.bounds)
        ? [artwork convertRect:artwork.bounds toView:self] : CGRectNull;
    self.nativeJunctionClose = [close isKindOfClass:UIButton.class] && !CGRectIsEmpty(close.bounds)
        ? [close convertRect:close.bounds toView:self] : CGRectNull;
  }
  CGRect imageFrame = self.nativeJunctionArtwork;
  CGRect closeFrame = self.nativeJunctionClose;
  CGRect frame = self.nativeJunctionFrame;
  // 팝업이 표시되는 동안 SDK 지도의 미세한 투영 변화로 그림을 다시 키우고 줄이지 않는다.
  CGRect currentVehicle = [self landscapeJunctionVehicleFrame];
  BOOL encroaching = placed && CGRectIntersectsRect(CGRectInset(self.placedJunctionFrame,
      -kJunctionToControlGap, -kJunctionToControlGap), currentVehicle);
  if (popup.hidden || CGRectIsEmpty(self.junctionVehicleReservation) || encroaching ||
      !CGRectEqualToRect(self.bounds, self.junctionVehicleViewport)) {
    self.junctionVehicleReservation = currentVehicle;
    self.junctionVehicleViewport = self.bounds;
  }
  // 이 SDK에서는 그림이 팝업 bounds 전체를 채운다. 다른 구조에는 SDK 배치를 유지한다.
  if (!CGRectIsEmpty(imageFrame) && CGRectEqualToRect(artwork.frame, popup.bounds) &&
      CGRectContainsRect(frame, closeFrame)) {
    CGRect asset = [self landscapeJunctionArtwork:imageFrame close:closeFrame vehicle:self.junctionVehicleReservation];
    if (!CGRectIsEmpty(asset)) {
      [self.junctionSpaceLock restore];
      closeFrame = CGRectOffset(closeFrame, CGRectGetMaxX(asset) - CGRectGetMaxX(imageFrame),
                                             CGRectGetMaxY(asset) - CGRectGetMaxY(imageFrame));
      imageFrame = frame = asset;
      [UIView performWithoutAnimation:^{
        SetJunctionPopupFrame(popup, frame);
        artwork.frame = popup.bounds;
        close.frame = [popup convertRect:closeFrame fromView:self];
      }];
      self.resizedJunctionPopup = popup;
      self.placedJunctionFrame = popup.frame;
      [self publishJunctionArtwork:[artwork convertRect:artwork.bounds toView:self]
                             close:[close convertRect:close.bounds toView:self]];
      return;
    }
    // 막대를 표시할 높이도 부족한 화면에서는 닫기 버튼에 필요한 공간을 먼저 지킨다.
    if (!self.junctionSpaceLock) self.junctionSpaceLock = [KNNaviHiddenViews new];
    [self.junctionSpaceLock hideView:popup];
    if (placed) [self restoreJunctionImagePosition];
    [self publishJunctionArtwork:CGRectNull close:CGRectNull];
    return;
  }
  [self.junctionSpaceLock restore];
  if (placed) [self restoreJunctionImagePosition];
  [self publishJunctionArtwork:imageFrame close:closeFrame];
}

- (NSArray<UIImage *> *)vehicleImages {
  return self.resizedVehicleImages ?: [KNNaviTheme carImages];
}

- (void)updateVehicleImageDiameter:(CGFloat)diameter {
  if (fabs(self.vehicleImageDiameter - diameter) < 0.01) return;
  self.vehicleImageDiameter = diameter;
  self.resizedVehicleImages = nil;
  if (diameter > 0) {
    CGRect bounds = CGRectMake(0, 0, diameter, diameter);
    UIGraphicsImageRenderer *renderer = [[UIGraphicsImageRenderer alloc] initWithSize:bounds.size];
    NSMutableArray<UIImage *> *images = [NSMutableArray arrayWithCapacity:4];
    for (UIImage *original in [KNNaviTheme carImages]) {
      [images addObject:[renderer imageWithActions:^(UIGraphicsImageRendererContext *context) {
        [original drawInRect:bounds];
      }]];
    }
    self.resizedVehicleImages = images;
  }
  if (self.onVehicleImagesChanged) self.onVehicleImagesChanged();
}

- (void)restoreLandscapeMapTransform {
  UIView *map = self.landscapeMap;
  if (map && CGAffineTransformEqualToTransform(map.transform, self.landscapeMapTransform)) {
    map.transform = CGAffineTransformIdentity;
  }
  self.landscapeMap = nil;
}

- (void)setLandscapeSpeedAnchor:(CGPoint)anchor {
  if (CGPointEqualToPoint(_landscapeSpeedAnchor, anchor)) return;
  _landscapeSpeedAnchor = anchor;
  [self setNeedsLayout];
}

- (void)setPortraitSpeedTop:(CGFloat)top {
  if (_portraitSpeedTop == top) return;
  _portraitSpeedTop = top;
  [self setNeedsLayout];
}

- (void)restoreSpeedLayout {
  CGPoint offset = self.speedDockOffset;
  if (CGPointEqualToPoint(offset, CGPointZero)) return;
  CGAffineTransform dock = CGAffineTransformMakeTranslation(offset.x, offset.y);
  UIView *meter = self.speedMeter;
  UIView *limit = self.speedLimitSign;
  if (meter && CGAffineTransformEqualToTransform(meter.transform, dock)) meter.transform = CGAffineTransformIdentity;
  if (limit && CGAffineTransformEqualToTransform(limit.transform, dock)) limit.transform = CGAffineTransformIdentity;
  self.speedDockOffset = CGPointZero;
}

- (void)layoutSpeed {
  CGPoint anchor = self.landscapeSpeedAnchor;
  UIView *meter = self.speedMeter;
  UIView *limit = self.speedLimitSign;
  BOOL landscape = CGRectGetWidth(self.bounds) > CGRectGetHeight(self.bounds);
  if ((landscape ? CGPointEqualToPoint(anchor, CGPointZero) : self.portraitSpeedTop <= 0) || !meter || meter.superview != self || CGRectIsEmpty(meter.frame) || !CGAffineTransformIsIdentity(meter.transform)) return;
  BOOL includesLimit = limit && limit.superview == self && !CGRectIsEmpty(limit.frame) && CGAffineTransformIsIdentity(limit.transform);
  CGRect group = includesLimit ? CGRectUnion(meter.frame, limit.frame) : meter.frame;
  CGPoint offset = landscape ? CGPointMake(anchor.x - CGRectGetMaxX(group), anchor.y - CGRectGetMinY(group))
                             : CGPointMake(0, MAX(0, self.portraitSpeedTop - CGRectGetMinY(group)));
  if (CGPointEqualToPoint(offset, CGPointZero)) return;
  CGAffineTransform dock = CGAffineTransformMakeTranslation(offset.x, offset.y);
  meter.transform = dock;
  if (includesLimit) limit.transform = dock;
  self.speedDockOffset = offset;
}

- (void)setCompactLaneFooterTop:(CGFloat)compactLaneFooterTop {
  if (_compactLaneFooterTop == compactLaneFooterTop) return;
  _compactLaneFooterTop = compactLaneFooterTop;
  if (compactLaneFooterTop > 0) InstallLaneLayout();
  [self setNeedsLayout];
}

- (void)scheduleLandscapeAlignment {
  if (self.landscapeAlignmentPending || !self.window || self.compactLaneFooterTop <= 0 || self.mapDetached ||
      CGRectGetWidth(self.bounds) <= CGRectGetHeight(self.bounds)) return;
  self.landscapeAlignmentPending = YES;
  __weak KNNaviRouteView *weakView = self;
  // SDK 지도의 회전·위치 반영이 끝난 차례에 투영을 다시 읽고, 상위 뷰는 재배치하지 않는다.
  dispatch_async(dispatch_get_main_queue(), ^{
    KNNaviRouteView *view = weakView;
    if (view.window && view.compactLaneFooterTop > 0 && !view.mapDetached &&
        CGRectGetWidth(view.bounds) > CGRectGetHeight(view.bounds)) {
      [view layoutLandscapeCenterTurn];
      CGRect vehicle = ProjectedGuideVehicle(view);
      if (!CGRectIsEmpty(vehicle) && (!isfinite(view.landscapeLaneVehicleX) ||
          fabs(CGRectGetMidX(vehicle) - view.landscapeLaneVehicleX) >= .5) && gLaneContainer) {
        UIView *lane = object_getIvar(view, gLaneContainer);
        [lane setNeedsLayout];
        [lane layoutIfNeeded];
      }
      UIView *popup = gJunctionPopup ? object_getIvar(view, gJunctionPopup) : nil;
      if (popup && !(view.junctionSpaceLock ? [view.junctionSpaceLock isRequestedHidden:popup] : popup.hidden)) {
        [view layoutJunctionImage];
      }
    }
    view.landscapeAlignmentPending = NO;
  });
}

- (void)guidance:(KNGuidance *)guidance didUpdateLocation:(KNGuide_Location *)location {
  [super guidance:guidance didUpdateLocation:location];
  [self syncRoadEvent:guidance];
  [self releaseRaisedRoadSignForDirection:guidance.routeGuide.curDirection];
  [self layoutRoadSigns];
  [self scheduleLandscapeAlignment];
}

- (void)guidance:(KNGuidance *)guidance didUpdateSafetyGuide:(KNGuide_Safety *)safety {
  [super guidance:guidance didUpdateSafetyGuide:safety];
  [self scheduleLandscapeAlignment];
}

- (void)guidanceGuideStarted:(KNGuidance *)guidance {
  [super guidanceGuideStarted:guidance];
  [self syncRoadEvent:guidance];
}

- (void)guidanceCheckingRouteChange:(KNGuidance *)guidance {
  [super guidanceCheckingRouteChange:guidance];
  [self syncRoadEvent:guidance];
}

- (void)guidanceOutOfRoute:(KNGuidance *)guidance {
  [super guidanceOutOfRoute:guidance];
  [self syncRoadEvent:guidance];
}

- (void)guidanceRouteUnchanged:(KNGuidance *)guidance {
  [super guidanceRouteUnchanged:guidance];
  [self syncRoadEvent:guidance];
}

- (void)guidanceRouteChanged:(KNGuidance *)guidance {
  [super guidanceRouteChanged:guidance];
  [self syncRoadEvent:guidance];
  [self refreshBottomNotice];
}

- (void)dealloc {
  [self restoreBottomNotice];
}

+ (BOOL)isSDKMapStateBoundaryCompatible {
  static dispatch_once_t once;
  static BOOL installed = NO;
  dispatch_once(&once, ^{
    SEL selector = NSSelectorFromString(@"naviMapView:mapState:");
    Method method = class_getInstanceMethod(KNNaviView.class, selector);
    if (!method || method_getNumberOfArguments(method) != 4) return;
    char result[16] = {0}, map[16] = {0}, state[16] = {0};
    method_getReturnType(method, result, sizeof(result));
    method_getArgumentType(method, 2, map, sizeof(map));
    method_getArgumentType(method, 3, state, sizeof(state));
    if (strcmp(result, @encode(void)) || strcmp(map, @encode(id)) || strcmp(state, @encode(MapState))) return;
    gOriginalMapState = method_getImplementation(method);
    // 호환될 때만 우리 하위 클래스에 경계를 추가한다. SDK 전체나 다른 인스턴스는 바꾸지 않는다.
    installed = class_addMethod(KNNaviRouteView.class, selector, (IMP)MotoMapMapState, method_getTypeEncoding(method));
  });
  return installed;
}


+ (BOOL)isSDKModeBoundaryCompatible {
  Method method = class_getInstanceMethod(KNNaviView.class, @selector(naviMode:));
  if (!method || method_getNumberOfArguments(method) != 3) return NO;
  char result[16] = {0}, argument[16] = {0};
  method_getReturnType(method, result, sizeof(result));
  method_getArgumentType(method, 2, argument, sizeof(argument));
  return strcmp(result, @encode(void)) == 0 && strcmp(argument, @encode(NSUInteger)) == 0;
}

- (void)naviMode:(NSUInteger)mode {
  // 초기화 중 호출도 화면을 붙이기 전에 막는다. 안내 엔진 상태는 바꾸지 않는다.
  if (mode != KNNaviMode_Drive && mode != KNNaviMode_RouteSimul) {
    self.didBlockSafetyMode = YES;
    if (self.onSafetyModeBlocked) self.onSafetyModeBlocked();
    return;
  }
  [super naviMode:mode];
}

- (void)resumeRouteModeForPreview:(BOOL)preview {
  // 실제 guideStarted 뒤에만 호출한다. 끝난 경로를 안내 중으로 위장하지 않는다.
  [self naviMode:preview ? KNNaviMode_RouteSimul : KNNaviMode_Drive];
}

@end
