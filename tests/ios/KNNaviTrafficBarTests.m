#import <dlfcn.h>
#import "KNNaviTrafficBar.h"
#import "KNNaviTheme.h"
#import "KNNaviRouteView.h"
#import "KNNaviLaneRules.h"
#import "KNNaviTrafficGate.h"
#import <KNSDK/KNMapRouteThemeDef.h>
#import <limits.h>
#import <objc/message.h>
#import "KNSDKBridge.h"

@interface KNNaviRouteView (NoticeTests)
- (void)publishBottomNotice;
@end
@interface KNNaviTrafficBar (Tests)
- (CGFloat)positionY;
@end

@interface KNNaviViewController : UIViewController
- (void)refreshTrafficBar;
- (void)refreshFooterPosition;
- (void)refreshCurrentRoute;
- (void)resetTrafficBar;
- (void)pauseForInactive;
- (void)updateBottomPanel;
- (BOOL)canShowLane;
- (void)guidance:(KNGuidance *)guidance didUpdateLocation:(KNGuide_Location *)guide;
- (void)guidance:(KNGuidance *)guidance didUpdateRouteGuide:(KNGuide_Route *)guide;
- (void)naviViewDidUpdateUseDarkMode:(BOOL)darkMode;
- (void)guidanceGuideStarted:(KNGuidance *)guidance;
- (void)guidanceCheckingRouteChange:(KNGuidance *)guidance;
- (void)guidanceOutOfRoute:(KNGuidance *)guidance;
- (void)guidanceRouteUnchanged:(KNGuidance *)guidance;
- (void)guidance:(KNGuidance *)guidance routeUnchangedWithError:(KNError *)error;
- (void)guidance:(KNGuidance *)guidance didUpdateRoutes:(NSArray<KNRoute *> *)routes multiRouteInfo:(KNMultiRouteInfo *)info;
- (void)guidanceRouteChanged:(KNGuidance *)guidance fromRoute:(KNRoute *)fromRoute fromLocation:(KNLocation *)fromLocation
                     toRoute:(KNRoute *)toRoute toLocation:(KNLocation *)toLocation reason:(KNGuideRouteChangeReason)reason;
@end
@interface TrafficControllerProbe : KNNaviViewController @end
@implementation TrafficControllerProbe
- (void)viewDidLoad {}
- (void)viewDidLayoutSubviews {}
- (void)viewDidAppear:(BOOL)animated {}
- (void)viewWillDisappear:(BOOL)animated {}
@end
@interface LaneControllerProbe : TrafficControllerProbe @end
@implementation LaneControllerProbe
- (void)updateCurrentLocationWithGuide:(KNGuide_Location *)guide {}
- (void)requestFooterPosition:(void (^)(CLLocation *))completion {} // 끝나지 않는 위치 요청
@end
@interface TrafficGPSProbe : NSObject
@property(nonatomic) BOOL valid;
@property(nonatomic) SInt32 speed;
@property(nonatomic) BOOL posTrust;
@property(nonatomic) DoublePoint pos;
@property(nonatomic, strong) NSDate *timestamp;
@end
@implementation TrafficGPSProbe @end
@interface TrafficGuideProbe : NSObject
@property(nonatomic, strong) TrafficGPSProbe *gpsOrigin;
@property(nonatomic, strong) TrafficGPSProbe *gpsMatched;
@property(nonatomic, strong) KNLocation *locationForPrimaryRoute;
@end
@implementation TrafficGuideProbe @end
@interface TrafficUserLocationProbe : NSObject
@property(nonatomic, strong) UIImage *icon;
@end
@implementation TrafficUserLocationProbe @end
@interface TrafficMapProbe : NSObject
@property(nonatomic, strong) TrafficUserLocationProbe *userLocation;
@end
@implementation TrafficMapProbe @end
@interface TrafficTripProbe : NSObject
@property(nonatomic) SInt32 elapsedDist;
@property(nonatomic) SInt32 elapsedTime;
@property(nonatomic) SInt32 remainDist;
@property(nonatomic) SInt32 remainTime;
@property(nonatomic, strong) id goal;
@property(nonatomic, copy) NSArray *vias;
@end
@implementation TrafficTripProbe @end
@interface ManeuverPlaceProbe : NSObject
@property(nonatomic, copy) NSString *name;
@end
@implementation ManeuverPlaceProbe @end
@interface TrafficRoadProbe : NSObject
@property(nonatomic, strong) KNLocation *fromLocation;
@end
@implementation TrafficRoadProbe @end
@interface TrafficDirectionProbe : NSObject
@property(nonatomic, strong) KNLocation *location;
@property(nonatomic) KNRGCode rgCode;
@end
@implementation TrafficDirectionProbe @end
@interface TrafficLaneProbe : NSObject
@property(nonatomic, strong) KNLocation *location;
@property(nonatomic, strong) NSArray<KNLane_LaneInfo *> *laneInfos;
@end
@implementation TrafficLaneProbe @end
@interface TrafficRouteGuideProbe : NSObject
@property(nonatomic, strong) TrafficDirectionProbe *curDirection;
@property(nonatomic, strong) TrafficLaneProbe *lane;
@property(nonatomic, strong) KNHipassInfo *hipassInfo;
@end
@implementation TrafficRouteGuideProbe @end
@interface TrafficRouteProbe : NSObject
@property(nonatomic) SInt32 remaining;
@property(nonatomic) SInt32 totalOverride;
@property(nonatomic) SInt32 originRemaining;
@property(nonatomic, strong) KNLocation *origin;
@property(nonatomic, strong) KNLocation *departureDirection;
@end
@implementation TrafficRouteProbe
- (SInt32)remainDistFromLocation:(KNLocation *)location {
  if (location == self.departureDirection) return self.totalDist;
  return location == self.origin && self.originRemaining > 0 ? self.originRemaining : self.remaining;
}
- (SInt32)totalDist { return self.totalOverride ?: self.remaining; }
- (NSArray *)mainRoadList {
  if (!self.origin) return @[];
  TrafficRoadProbe *road = [TrafficRoadProbe new]; road.fromLocation = self.origin; return @[road];
}
- (NSArray *)mainDirectionList {
  if (!self.departureDirection) return @[];
  TrafficDirectionProbe *direction = [TrafficDirectionProbe new];
  direction.location = self.departureDirection;
  return @[direction];
}
@end
@interface TrafficGuidanceProbe : NSObject
@property(nonatomic) KNGuideState guideState;
@property(nonatomic, strong) TrafficTripProbe *trip;
@property(nonatomic, strong) NSArray *routesOnGuide;
@property(nonatomic, strong) TrafficGuideProbe *locationGuide;
@property(nonatomic, strong) TrafficRouteGuideProbe *routeGuide;
@end
@implementation TrafficGuidanceProbe
- (void)reRoute {}
@end
@interface TrafficPanelProbe : NSObject
@property(nonatomic) BOOL ready;
@property(nonatomic) BOOL expanded;
@end
@implementation TrafficPanelProbe
- (void)invalidate {}
- (void)updateState:(NSDictionary *)state {}
@end

// 경로 좌표·교통정보 요청 없이 공개 KNLocation 메시지의 거리·상태 계약을 대역한다.
@interface TrafficLocationProbe : NSObject
@property(nonatomic, weak) TrafficLocationProbe *root;
@property(nonatomic) SInt32 offset;
@property(nonatomic) SInt32 encoded;
@property(nonatomic) BOOL mixed;
@property(nonatomic) BOOL previewProfile;
@property(nonatomic) BOOL truncated;
@property(nonatomic) NSInteger missingAt;
@property(nonatomic) NSUInteger reads;
@property(nonatomic) SInt32 lastOffset;
@end
@implementation TrafficLocationProbe
- (DoublePoint)pos { DoublePoint point = {0, 0}; return point; }
- (BOOL)isSameToLocation:(KNLocation *)location { return (id)location == self; }
- (instancetype)init { if ((self = [super init])) self.missingAt = -1; return self; }
- (KNLocation *)locationAfterDist:(SInt32)distance {
  TrafficLocationProbe *root = self.root ?: self;
  root.reads++;
  SInt32 offset = self.offset + distance;
  root.lastOffset = offset;
  if (root.missingAt >= 0 && offset == root.missingAt) return nil;
  TrafficLocationProbe *next = [TrafficLocationProbe new];
  next.root = root;
  next.offset = offset;
  return (KNLocation *)next;
}
- (SInt32)distToLocation:(TrafficLocationProbe *)location {
  TrafficLocationProbe *root = self.root ?: self;
  return root.truncated ? 0 : location.offset - self.offset;
}
- (SInt32)avrSpeedAndTrafStToLocation:(KNLocation *)location {
  TrafficLocationProbe *root = self.root ?: self;
  if (root.previewProfile) return 500 + [@[@4, @4, @3, @2, @1, @0][MIN(5, self.offset / 800)] intValue];
  return root.mixed ? 500 + self.offset / 100 % 6 : root.encoded;
}
@end

static uint32_t TrafficDrawnRGB(CGSize size, CGPoint point, void (^draw)(void)) {
  UIGraphicsImageRendererFormat *format = [UIGraphicsImageRendererFormat defaultFormat];
  format.scale = 1;
  format.preferredRange = UIGraphicsImageRendererFormatRangeStandard;
  UIGraphicsImageRenderer *renderer = [[UIGraphicsImageRenderer alloc] initWithSize:size format:format];
  UIImage *image = [renderer imageWithActions:^(UIGraphicsImageRendererContext *context) { draw(); }];
  CGImageRef pixel = CGImageCreateWithImageInRect(image.CGImage, CGRectMake(point.x, point.y, 1, 1));
  if (!pixel) return 0;
  uint8_t rgba[4] = {0};
  CGColorSpaceRef colorSpace = CGColorSpaceCreateDeviceRGB();
  CGContextRef sample = CGBitmapContextCreate(rgba, 1, 1, 8, sizeof(rgba), colorSpace,
      kCGImageAlphaPremultipliedLast | kCGBitmapByteOrder32Big);
  if (sample) {
    CGContextDrawImage(sample, CGRectMake(0, 0, 1, 1), pixel);
    CGContextRelease(sample);
  }
  CGColorSpaceRelease(colorSpace);
  CGImageRelease(pixel);
  return ((uint32_t)rgba[0] << 16) | ((uint32_t)rgba[1] << 8) | rgba[2];
}

static uint32_t TrafficRGBAtPoint(KNNaviTrafficBar *bar, CGPoint point) {
  return TrafficDrawnRGB(bar.bounds.size, point, ^{ [bar drawRect:bar.bounds]; });
}

static uint32_t TrafficMarkerRGB(KNNaviTrafficBar *bar) {
  return TrafficRGBAtPoint(bar, CGPointMake(CGRectGetMidX(bar.bounds), floor([bar positionY])));
}

// 경로 소속과 남은 거리를 함께 가진 위치. 다른 경로에 물어도 양수를 돌려준다.
@interface ManeuverLocationProbe : NSObject
@property(nonatomic, strong) id route;
@property(nonatomic) SInt32 remaining;
@property(nonatomic) SInt32 x; // 거리와 따로 정하는 좌표
@property(nonatomic, copy) NSString *roadName;
@end
static BOOL ManeuverRouteHidden;
@implementation ManeuverLocationProbe
- (DoublePoint)pos { DoublePoint point = {self.x ?: self.remaining, 0}; return point; }
// 비공개 route 접근이 사라진 SDK를 흉내 낸다.
- (BOOL)respondsToSelector:(SEL)selector {
  return !(ManeuverRouteHidden && selector == @selector(route)) && [super respondsToSelector:selector];
}
- (SInt32)distToLocation:(ManeuverLocationProbe *)location { return MAX(0, self.remaining - location.remaining); }
- (BOOL)isSameToLocation:(id)location { return location == self; }
// 교통 막대가 남은 구간의 소통 상태를 읽을 때 쓴다.
- (KNLocation *)locationAfterDist:(SInt32)distance {
  ManeuverLocationProbe *next = [ManeuverLocationProbe new];
  next.route = self.route; next.remaining = MAX(0, self.remaining - distance);
  return (KNLocation *)next;
}
- (SInt32)avrSpeedAndTrafStToLocation:(KNLocation *)location { return 504; }
@end
@interface ManeuverRouteProbe : NSObject
@property(nonatomic, copy) NSArray *mainDirectionList;
@property(nonatomic, copy) NSArray *mainRoadList;
@property(nonatomic) SInt32 total;
@property(nonatomic) BOOL unmeasured;
@end
@implementation ManeuverRouteProbe
- (SInt32)totalDist { return self.unmeasured ? 0 : self.total ?: 5000; }
- (SInt32)remainDistFromLocation:(ManeuverLocationProbe *)location { return location.remaining; }
@end
@interface ManeuverTurnProbe : TrafficDirectionProbe
@property(nonatomic, copy) NSString *nodeName;
@property(nonatomic, copy) NSArray<NSString *> *directionNames;
@end
@implementation ManeuverTurnProbe @end
@interface ManeuverRouteGuideProbe : TrafficRouteGuideProbe
@property(nonatomic, strong) TrafficDirectionProbe *nextDirection;
@end
@implementation ManeuverRouteGuideProbe @end

// SDK 화면 전달만 끊고 앱의 실제 카드 상태를 검사한다. 상태가 바뀐 순서를 기록한다.
@interface ManeuverCardProbe : UIView
@property(nonatomic, strong) id direction;
@property(nonatomic, strong) id curLocation;
@property(nonatomic, strong) UILabel *distance;
@property(nonatomic) BOOL distanceUnavailable;
@end
// 실제 SDK 카드처럼 세 번째 자식이 거리 라벨이고, 위치를 넣을 때 글자를 쓴다.
@implementation ManeuverCardProbe
- (instancetype)initWithFrame:(CGRect)frame {
  if ((self = [super initWithFrame:frame])) {
    self.distance = [UILabel new];
    for (UIView *child in @[[UIView new], [UIView new], self.distance]) [self addSubview:child];
  }
  return self;
}
- (void)setCurLocation:(id)location {
  _curLocation = location;
  ManeuverLocationProbe *turn = (ManeuverLocationProbe *)[(ManeuverTurnProbe *)self.direction location];
  self.distance.text = self.distanceUnavailable || !turn || !location ? nil
      : [NSString stringWithFormat:@"%dm", MAX(0, [(ManeuverLocationProbe *)location remaining] - turn.remaining)];
}
@end
@interface ManeuverViewProbe : KNNaviRouteView
@property(nonatomic, strong) ManeuverCardProbe *card;
@property(nonatomic, strong) NSMutableArray<NSString *> *history;
@property(nonatomic) BOOL laneShown;
@property(nonatomic) NSInteger laneChanges;
@end
@implementation ManeuverViewProbe
- (void)setLaneSuppressed:(BOOL)suppressed {
  if (self.laneShown == suppressed) self.laneChanges++;
  self.laneShown = !suppressed;
}
- (KNCurDirectionView *)curDirView { return (id)self.card; }
- (void)guidanceGuideStarted:(KNGuidance *)guidance {}
- (void)guidanceCheckingRouteChange:(KNGuidance *)guidance {}
- (void)guidanceOutOfRoute:(KNGuidance *)guidance {}
- (void)guidanceRouteUnchanged:(KNGuidance *)guidance {}
- (void)guidance:(KNGuidance *)guidance routeUnchangedWithError:(KNError *)error {}
- (void)guidanceRouteChanged:(KNGuidance *)guidance {}
- (void)guidance:(KNGuidance *)guidance didUpdateRoutes:(NSArray<KNRoute *> *)routes multiRouteInfo:(KNMultiRouteInfo *)info {}
// SDK 뷰는 위치와 지시를 받을 때 카드에 넣는다.
- (void)guidance:(KNGuidance *)guidance didUpdateLocation:(KNGuide_Location *)guide {
  if (guide.locationForPrimaryRoute) self.card.curLocation = guide.locationForPrimaryRoute;
}
- (void)guidance:(KNGuidance *)guidance didUpdateRouteGuide:(KNGuide_Route *)guide {
  self.card.direction = guide.curDirection;
  self.card.curLocation = self.card.curLocation;
}
- (void)updateManeuverWithGuide:(KNGuide_Route *)guide recentGuide:(KNGuide_Route *)recent route:(KNRoute *)route
                       position:(KNLocation *)position status:(NSString *)status {
  [super updateManeuverWithGuide:guide recentGuide:recent route:route position:position status:status];
  [self recordCard];
}
- (void)showPlace:(NSString *)name fallback:(NSString *)fallback atDistance:(NSInteger)meters {
  // 회전을 찾지 못해 비운 것은 같은 갱신 안에서 바로 채워지므로 화면에 나오지 않는다.
  if ([self.history.lastObject isEqualToString:@""]) [self.history removeLastObject];
  [super showPlace:name fallback:fallback atDistance:meters];
  [self recordCard];
}
// 카드를 숨기면 빈 문자열로 기록한다.
- (void)recordCard {
  NSString *shown = [self valueForKey:@"maneuverTitle"] ?: [self valueForKey:@"maneuverStatus"] ?: @"";
  if (![self.history.lastObject isEqualToString:shown]) [self.history addObject:shown];
}
@end

static ManeuverTurnProbe *ManeuverTurn(ManeuverRouteProbe *route, KNRGCode code, SInt32 remaining) {
  ManeuverTurnProbe *turn = [ManeuverTurnProbe new];
  ManeuverLocationProbe *location = [ManeuverLocationProbe new];
  location.route = route; location.remaining = remaining;
  turn.location = (KNLocation *)location; turn.rgCode = code;
  return turn;
}

static TrafficGuideProbe *ManeuverPosition(ManeuverRouteProbe *route, SInt32 remaining, NSString *road) {
  TrafficGuideProbe *guide = [TrafficGuideProbe new];
  guide.gpsOrigin = [TrafficGPSProbe new];
  guide.gpsOrigin.valid = guide.gpsOrigin.posTrust = YES;
  guide.gpsOrigin.timestamp = NSDate.date;
  guide.gpsMatched = [TrafficGPSProbe new];
  guide.gpsMatched.valid = YES;
  ManeuverLocationProbe *location = [ManeuverLocationProbe new];
  location.route = route; location.remaining = remaining; location.roadName = road;
  guide.locationForPrimaryRoute = (KNLocation *)location;
  guide.gpsOrigin.pos = guide.gpsMatched.pos = location.pos;
  return guide;
}

static void CheckManeuverRecovery(UIWindow *window, void (^check)(BOOL, NSString *)) {
  LaneControllerProbe *controller = [LaneControllerProbe new];
  [window.rootViewController addChildViewController:controller];
  [window.rootViewController.view addSubview:controller.view];
  ManeuverViewProbe *view = [[ManeuverViewProbe alloc] initWithFrame:controller.view.bounds];
  view.history = [NSMutableArray new];
  view.card = [ManeuverCardProbe new];
  [controller setValue:view forKey:@"naviView"];
  void (^expect)(NSArray<NSString *> *, NSString *) = ^(NSArray<NSString *> *history, NSString *label) {
    check([view.history isEqualToArray:history],
          [NSString stringWithFormat:@"%@ (%@)", label, [view.history componentsJoinedByString:@" > "]]);
    [view.history removeAllObjects];
  };
  NSString *rerouting = @"경로 재탐색 중", *off = @"경로 이탈", *hidden = @"", *goal = @"목적지";
  void (^endHold)(void) = ^{ // 이탈 뒤 직전 회전을 유지하는 3초를 바로 끝낸다
    if ([controller respondsToSelector:NSSelectorFromString(@"lostTurnHoldEnd")]) {
      [controller setValue:NSDate.distantPast forKey:@"lostTurnHoldEnd"];
    }
    [controller updateBottomPanel];
  };
  // 카드의 지시와 위치로 SDK처럼 거리를 잰다. 둘이 다른 경로 객체의 것이면 실제 SDK에서 거리를 잴 수 없다.
  void (^distance)(NSInteger, NSString *) = ^(NSInteger meters, NSString *label) {
    ManeuverLocationProbe *turn = (ManeuverLocationProbe *)[(ManeuverTurnProbe *)view.card.direction location];
    ManeuverLocationProbe *from = view.card.curLocation;
    NSInteger shown = turn && from && turn.route == from.route ? from.remaining - turn.remaining : -1;
    BOOL text = [view valueForKey:@"maneuverTitle"] != nil;
    check(text && shown == meters && [view.card.distance.text isEqualToString:[NSString stringWithFormat:@"%ldm", (long)meters]],
          [NSString stringWithFormat:@"%@ (%ld, %@)", label, (long)shown, view.card.distance.text]);
  };

  __block ManeuverRouteProbe *route = [ManeuverRouteProbe new];
  ManeuverTurnProbe *left = ManeuverTurn(route, KNRGCode_LeftTurn, 3000);
  ManeuverTurnProbe *right = ManeuverTurn(route, KNRGCode_RightTurn, 1000);
  route.mainDirectionList = @[ManeuverTurn(route, KNRGCode_Start, 5000), left, right, ManeuverTurn(route, KNRGCode_Goal, 0)];
  TrafficGuidanceProbe *guidance = [TrafficGuidanceProbe new];
  guidance.guideState = KNGuideState_OnRouteGuide;
  guidance.routesOnGuide = @[route];
  [controller setValue:guidance forKey:@"guidance"];
  KNGuidance *sdk = (KNGuidance *)guidance;
  void (^move)(TrafficGuideProbe *) = ^(TrafficGuideProbe *position) {
    guidance.locationGuide = position;
    [controller guidance:sdk didUpdateLocation:(KNGuide_Location *)position];
  };
  ManeuverRouteGuideProbe *(^guideFor)(ManeuverTurnProbe *) = ^(ManeuverTurnProbe *turn) {
    ManeuverRouteGuideProbe *guide = [ManeuverRouteGuideProbe new];
    guide.curDirection = turn;
    return guide;
  };

  // 출발 직후: 위치와 지시가 없어도 경로의 첫 회전을 보인다.
  [controller guidanceGuideStarted:sdk];
  expect(@[@"좌회전"], @"a new guide shows the first turn before any position");
  check([(ManeuverLocationProbe *)view.card.curLocation remaining] == 5000, @"the first turn is measured from the route start");
  // 자동 확인도 직접 누른 새로고침도 카드를 바꾸지 않는다.
  [controller guidanceCheckingRouteChange:sdk];
  [controller guidanceRouteUnchanged:sdk];
  expect(@[@"좌회전"], @"an automatic check before the first match keeps the card");
  [controller refreshCurrentRoute];
  [controller guidanceCheckingRouteChange:sdk];
  [controller guidanceRouteUnchanged:sdk];
  expect(@[@"좌회전"], @"a requested refresh keeps the card");
  [controller guidanceOutOfRoute:sdk];
  expect(@[@"좌회전"], @"a deviation first keeps the turn");
  [NSRunLoop.mainRunLoop runUntilDate:[NSDate dateWithTimeIntervalSinceNow:1.5]];
  [controller guidanceOutOfRoute:sdk];
  [NSRunLoop.mainRunLoop runUntilDate:[NSDate dateWithTimeIntervalSinceNow:1.2]];
  expect(@[@"좌회전"], @"the turn stays for three seconds");
  [NSRunLoop.mainRunLoop runUntilDate:[NSDate dateWithTimeIntervalSinceNow:0.5]];
  expect(@[rerouting], @"a repeated deviation does not extend the three seconds");
  [controller guidanceGuideStarted:sdk];
  [view.history removeAllObjects];
  move(ManeuverPosition(route, 3600, @"강남대로"));
  expect(@[@"좌회전"], @"a first match before the callback keeps the first turn");
  guidance.routeGuide = guideFor(left);
  [controller guidance:sdk didUpdateRoutes:@[(KNRoute *)route] multiRouteInfo:nil];
  check((id)view.card.direction == left && [[view valueForKey:@"nextDirectionUnconfirmed"] boolValue],
        @"a stored turn updates the arrow and hides an unverified next card");
  expect(@[@"좌회전"], @"a stored turn is shown before its callback");
  [controller guidance:sdk didUpdateRouteGuide:(KNGuide_Route *)guidance.routeGuide];
  check(![[view valueForKey:@"nextDirectionUnconfirmed"] boolValue], @"a route callback restores the next card");
  [view.history removeAllObjects];

  // 교통 확인 뒤 같은 경로를 유지하면 문구가 깜빡이지 않는다.
  [controller guidanceCheckingRouteChange:sdk];
  [controller guidanceRouteUnchanged:sdk];
  expect(@[@"좌회전"], @"a traffic check that keeps the route does not flicker");

  // SDK는 같은 경로를 새 객체로 바꾸고 다음 위치까지 지시를 비우기도 한다.
  ManeuverRouteProbe *(^copyRoute)(SInt32) = ^(SInt32 remaining) {
    ManeuverRouteProbe *copy = [ManeuverRouteProbe new];
    copy.mainDirectionList = @[ManeuverTurn(copy, KNRGCode_LeftTurn, remaining), ManeuverTurn(copy, KNRGCode_RightTurn, 1000),
                               ManeuverTurn(copy, KNRGCode_Goal, 0)];
    return copy;
  };
  void (^keepRoute)(ManeuverRouteProbe *) = ^(ManeuverRouteProbe *next) {
    [controller setValue:guidance.routesOnGuide.firstObject forKey:@"trafficDisplayedRoute"];
    [controller guidanceCheckingRouteChange:sdk];
    guidance.routesOnGuide = @[next]; guidance.routeGuide = nil; guidance.locationGuide = nil;
    [controller guidanceRouteUnchanged:sdk];
    [controller guidance:sdk didUpdateRoutes:@[(KNRoute *)next] multiRouteInfo:nil];
  };
  route = copyRoute(3000);
  keepRoute(route);
  expect(@[@"좌회전"], @"an identical route object keeps the confirmed turn");
  guidance.routeGuide = guideFor(route.mainDirectionList[0]);
  move(ManeuverPosition(route, 3500, @"강남대로"));
  expect(@[@"좌회전"], @"the first match on the identical route does not flicker");
  // 실제 SDK처럼 새 객체에서 남은 거리가 1m 다르게 반올림돼도 같은 지점으로 본다.
  route = copyRoute(3001);
  ((ManeuverLocationProbe *)((ManeuverTurnProbe *)route.mainDirectionList[0]).location).x = 3000;
  keepRoute(route);
  expect(@[@"좌회전"], @"a one-meter rounding difference keeps the confirmed turn");
  guidance.routeGuide = guideFor(route.mainDirectionList[0]);
  move(ManeuverPosition(route, 3450, @"강남대로"));
  [view.history removeAllObjects];
  route = copyRoute(2900);
  keepRoute(route);
  expect((@[@"좌회전", goal]), @"a different turn location hides the previous turn");
  check([view.card.distance.text isEqualToString:@"5.0km"], @"the new route shows its own length, not the previous turn distance");
  guidance.routeGuide = guideFor(route.mainDirectionList[0]);
  move(ManeuverPosition(route, 3400, @"강남대로"));
  [view.history removeAllObjects];

  // 유지하는 동안 회전을 지나면 다음 위치에서 바로 내린다.
  ManeuverRouteProbe *passed = copyRoute(2900);
  keepRoute(passed);
  guidance.routeGuide = guideFor(passed.mainDirectionList[0]);
  move(ManeuverPosition(passed, 2890, @"강남대로"));
  expect((@[@"좌회전", @"우회전"]), @"the first position past a held turn shows the next one");
  distance(1890, @"the next turn is measured from the position past the held turn");
  route = copyRoute(2900);
  guidance.routesOnGuide = @[route];
  guidance.routeGuide = guideFor(route.mainDirectionList[0]);
  move(ManeuverPosition(route, 3400, @"강남대로"));
  [view.history removeAllObjects];

  // 비공개 경로 접근이 없어도 안내 지점과 일치하는 지시는 계속 보이고, 다른 경로의 지시는 거부한다.
  ManeuverRouteHidden = YES;
  [controller guidance:sdk didUpdateRouteGuide:(KNGuide_Route *)guidance.routeGuide];
  expect(@[@"좌회전"], @"a listed turn survives without the private route getter");
  ManeuverRouteProbe *unrelated = [ManeuverRouteProbe new];
  guidance.routeGuide = guideFor(ManeuverTurn(unrelated, KNRGCode_UTurn, 2000));
  [controller guidance:sdk didUpdateRouteGuide:(KNGuide_Route *)guidance.routeGuide];
  expect(@[goal], @"an unlisted turn is rejected and the goal is left");
  ManeuverRouteHidden = NO;
  guidance.routeGuide = guideFor(route.mainDirectionList[0]);
  [controller guidance:sdk didUpdateRouteGuide:(KNGuide_Route *)guidance.routeGuide];
  [view.history removeAllObjects];

  // 같은 경로의 새 객체에 위치가 오지 않아도 확인한 지시를 유지한다.
  ManeuverRouteProbe *silent = copyRoute(2900);
  keepRoute(silent);
  expect(@[@"좌회전"], @"an identical route holds the turn while waiting for a position");
  [NSRunLoop.mainRunLoop runUntilDate:[NSDate dateWithTimeIntervalSinceNow:3.3]];
  expect(@[], @"a held turn on an identical route waits for the next position");
  route = silent;
  guidance.routeGuide = guideFor(route.mainDirectionList[0]);
  move(ManeuverPosition(route, 3400, @"강남대로"));
  [view.history removeAllObjects];

  // 이탈: 늦게 온 매칭·콜백에도 옛 지시를 숨기고, 탐색이 끝나면 재탐색 문구만 내린다.
  [controller guidanceOutOfRoute:sdk];
  [controller guidance:sdk didUpdateLocation:(KNGuide_Location *)guidance.locationGuide];
  [controller guidance:sdk didUpdateRouteGuide:(KNGuide_Route *)guidance.routeGuide];
  expect(@[@"좌회전"], @"leaving the route keeps the turn briefly");
  endHold();
  expect(@[rerouting], @"the reroute text replaces the turn after the hold");
  [controller guidance:sdk routeUnchangedWithError:nil];
  expect(@[off], @"a failed reroute ends the reroute text without the old turn");
  // 실측: 다른 도로를 달리면 매칭 좌표는 움직이지만 경로의 남은 거리는 새 시각으로 되풀이된다.
  for (NSInteger i = 0; i < 4; i++) {
    TrafficGuideProbe *repeated = ManeuverPosition(route, 3400, @"강남대로");
    ((ManeuverLocationProbe *)repeated.locationForPrimaryRoute).x = 3400 + 20 * ((SInt32)i + 1);
    repeated.gpsOrigin.pos = repeated.gpsMatched.pos = repeated.locationForPrimaryRoute.pos;
    move(repeated);
  }
  expect(@[off], @"a frozen remaining distance does not count as returning");
  // 실측: 멀리 떨어진 채로 경로 지점이 조금씩 전진하고 지시 콜백도 온다.
  for (NSInteger i = 0; i < 4; i++) {
    TrafficGuideProbe *distant = ManeuverPosition(route, 3390 - 5 * (SInt32)i, @"강남대로");
    distant.gpsOrigin.pos = (DoublePoint){3390, 300};
    move(distant);
    [controller guidance:sdk didUpdateRouteGuide:(KNGuide_Route *)guidance.routeGuide];
  }
  expect(@[off], @"progress and turn callbacks far from the route do not count as returning");
  move(ManeuverPosition(route, 3300, @"강남대로"));
  move(ManeuverPosition(route, 3295, @"강남대로"));
  move(ManeuverPosition(route, 3295, @"강남대로"));
  expect(@[off], @"two advancing positions do not confirm the return");
  move(ManeuverPosition(route, 3289, @"강남대로"));
  expect(@[@"좌회전"], @"advancing along the kept route restores the turn");
  [controller guidanceOutOfRoute:sdk];
  [controller guidanceRouteUnchanged:sdk];
  endHold();
  move(ManeuverPosition(route, 3280, @"강남대로"));
  expect((@[@"좌회전", off]), @"an unchanged route waits for a confirmed return");
  // 유지된 경로가 새 객체로 와도 돌아온 것으로 보지 않는다.
  [controller guidanceOutOfRoute:sdk];
  route = copyRoute(2900);
  keepRoute(route);
  guidance.routeGuide = guideFor(route.mainDirectionList[0]);
  endHold();
  move(ManeuverPosition(route, 3270, @"강남대로"));
  expect((@[rerouting, off]), @"a new object for the kept route does not confirm the return");
  move(ManeuverPosition(route, 3264, @"강남대로"));
  move(ManeuverPosition(route, 3258, @"강남대로"));
  expect((@[off, @"좌회전"]), @"advancing on the new object restores the turn");

  // 화면이 켜진 채 GPS와 지시 콜백이 끊기면 10초 뒤에도 회전과 마지막 거리를 유지한다.
  [controller guidance:sdk didUpdateRouteGuide:(KNGuide_Route *)guidance.routeGuide];
  guidance.locationGuide.gpsOrigin.timestamp = [NSDate dateWithTimeIntervalSinceNow:-9.7];
  [controller setValue:nil forKey:@"turnConfirmedAt"];
  [controller updateBottomPanel];
  // 다른 만료 시각이 대신 갱신해 주지 않게 한다.
  [controller setValue:nil forKey:@"trafficLocationGuide"];
  [controller setValue:NSDate.date forKey:@"currentLocationGPSAt"];
  [controller setValue:nil forKey:@"currentLocationAt"];
  [controller updateBottomPanel];
  expect(@[@"좌회전"], @"a turn stays while its position is recent");
  distance(358, @"the distance stays while its position is recent");
  [NSRunLoop.mainRunLoop runUntilDate:[NSDate dateWithTimeIntervalSinceNow:0.6]];
  expect(@[@"좌회전"], @"a turn is held ten seconds after the last position");
  distance(358, @"the distance stays ten seconds after the last position");

  // GPS가 끊긴 뒤의 추정 위치. 실측처럼 무효로 표시되고 시각은 늘 새것이다.
  TrafficGuideProbe *(^estimate)(SInt32) = ^(SInt32 remaining) {
    TrafficGuideProbe *position = ManeuverPosition(route, remaining, @"강남대로");
    position.gpsOrigin.valid = position.gpsMatched.valid = NO;
    return position;
  };
  void (^age)(void) = ^{ // 지금까지 받은 확인을 모두 10초보다 오래된 것으로 만든다
    NSDate *old = [NSDate dateWithTimeIntervalSinceNow:-20];
    guidance.locationGuide.gpsOrigin.timestamp = old;
    if ([controller respondsToSelector:NSSelectorFromString(@"confirmedLocation")]) {
      [[controller valueForKeyPath:@"confirmedLocation.gpsOrigin"] setValue:old forKey:@"timestamp"];
    }
    [controller setValue:old forKey:@"turnConfirmedAt"];
  };
  move(ManeuverPosition(route, 3240, @"강남대로"));
  [controller guidance:sdk didUpdateRouteGuide:(KNGuide_Route *)guidance.routeGuide];
  [view.history removeAllObjects];
  // 추정 위치 전진: 확인이 10초 넘게 끊겨도 남은 거리가 줄면 앞의 회전을 유지한다.
  age();
  move(estimate(3230));
  age();
  move(estimate(3220));
  expect(@[@"좌회전"], @"an advancing estimate keeps the turn ahead");
  distance(320, @"an advancing estimate updates the distance");
  // 추정 위치 정지: 시각만 새로 오면 확인으로 치지 않고 마지막 거리를 유지한다. 조금 뒤로 갔다 와도 같다.
  move(estimate(3220));
  expect(@[@"좌회전"], @"a stalled estimate does not drop the turn at once");
  age();
  move(estimate(3220));
  move(estimate(3225));
  distance(320, @"an estimate moving back does not change the held distance");
  move(estimate(3220));
  expect(@[@"좌회전"], @"a stalled estimate holds the turn");
  distance(320, @"a stalled estimate keeps the last distance");
  // 이탈 중 추정 위치: 10m 넘게 이어서 전진해도 돌아온 것으로 보지 않는다.
  move(ManeuverPosition(route, 3215, @"강남대로"));
  expect(@[@"좌회전"], @"a valid position keeps the turn after a stall");
  distance(315, @"a valid position updates the distance after a stall");
  [controller guidanceOutOfRoute:sdk];
  [controller guidance:sdk routeUnchangedWithError:nil];
  endHold();
  for (SInt32 remaining = 3210; remaining > 3170; remaining -= 6) move(estimate(remaining));
  expect((@[@"좌회전", off]), @"estimates do not confirm the return to the route");
  for (SInt32 remaining = 3170; remaining > 3150; remaining -= 6) move(ManeuverPosition(route, remaining, @"강남대로"));
  expect((@[off, @"좌회전"]), @"valid positions confirm the return after estimates");
  // 추정 중 회전 통과: 지시 콜백이 남아 있어도 지난 회전은 내린다.
  [controller guidance:sdk didUpdateRouteGuide:(KNGuide_Route *)guidance.routeGuide];
  move(estimate(2890));
  expect((@[@"좌회전", @"우회전"]), @"an estimate past the turn shows the next one");
  distance(1890, @"the next turn is measured from the estimate");
  move(ManeuverPosition(route, 3260, @"강남대로"));
  [view.history removeAllObjects];

  // GPS 끊김: 마지막 확인에서 10초가 지나도 앞의 회전과 거리를 유지한다.
  void (^lose)(void) = ^{ // 3240m에서 좌회전을 확인한 뒤 끊긴 상태
    guidance.routeGuide = guideFor(route.mainDirectionList[0]);
    move(ManeuverPosition(route, 3240, @"강남대로"));
    [controller guidance:sdk didUpdateRouteGuide:(KNGuide_Route *)guidance.routeGuide];
    distance(340, @"a matched position shows the distance");
    age();
    [view.history removeAllObjects];
    [controller updateBottomPanel];
    expect(@[@"좌회전"], @"a lost GPS holds the last confirmed turn");
    distance(340, @"a lost GPS keeps the last distance");
  };
  lose();
  move(ManeuverPosition(route, 3000, @"강남대로"));
  expect(@[@"좌회전"], @"the first match before the turn keeps it");
  distance(100, @"the first match before the turn shows the real distance at once");
  lose();
  move(ManeuverPosition(route, 2890, @"강남대로"));
  expect(@[@"우회전"], @"the first match past the turn shows the next one");
  // SDK가 유지하는 동안 카드의 지시를 비워도 화살표가 문구와 같아야 한다.
  lose();
  view.card.direction = nil;
  [controller updateBottomPanel];
  check((id)view.card.direction == route.mainDirectionList[0], @"a held turn restores a cleared arrow");
  distance(340, @"a held turn restores the distance of a cleared card");
  // SDK가 거리 글자를 비우면 다시 재게 하고, 그래도 비면 경로의 남은 거리로 채운다.
  view.card.distance.text = nil;
  [controller updateBottomPanel];
  distance(340, @"a held turn refills an empty distance");
  [view.history removeAllObjects];
  view.card.distanceUnavailable = YES;
  view.card.distance.text = nil;
  [controller updateBottomPanel];
  expect(@[@"좌회전"], @"a turn whose SDK distance is empty stays");
  distance(340, @"an empty SDK distance is filled from the route");
  // SDK가 계속 비워 두면 앱이 채운 거리도 위치를 따라 줄어야 한다.
  move(ManeuverPosition(route, 3140, @"강남대로"));
  distance(240, @"a filled distance follows the position");
  move(ManeuverPosition(route, 3240, @"강남대로"));
  [view.history removeAllObjects];
  view.card.distanceUnavailable = NO;
  [controller updateBottomPanel];
  distance(340, @"the turn returns with its distance");
  // 끊긴 뒤 위치 없이 지시 콜백만 다시 와도 마지막 위치에서 잰다.
  [controller guidance:sdk didUpdateRouteGuide:(KNGuide_Route *)guidance.routeGuide];
  distance(340, @"a turn callback without a position keeps the last distance");
  // 끊긴 뒤 추정 위치가 다시 나아가 회전을 지나면 내린다.
  move(estimate(2890));
  expect((@[@"좌회전", @"우회전"]), @"an estimate past a held turn shows the next one");
  age();
  [controller updateBottomPanel];
  expect(@[@"우회전"], @"a turn passed by an estimate does not come back");
  // 끊긴 동안의 경로 유지는 지시를 지우지 않고, 이탈은 바로 내린다.
  lose();
  ManeuverRouteProbe *kept = copyRoute(2900);
  keepRoute(kept);
  expect(@[@"좌회전"], @"an identical route object keeps a held turn");
  distance(340, @"an identical route object keeps the last distance");
  // 새 객체의 지시만 먼저 와도 거리를 잴 수 있는 이전 객체의 것을 쓰고, 첫 위치부터 새 객체로 잰다.
  route = kept;
  guidance.routeGuide = guideFor(route.mainDirectionList[0]);
  [controller guidance:sdk didUpdateRouteGuide:(KNGuide_Route *)guidance.routeGuide];
  distance(340, @"a turn on the identical route object keeps the last distance before its position");
  age();
  [controller updateBottomPanel];
  distance(340, @"the refreshed turn still keeps the last distance after ten seconds");
  move(ManeuverPosition(route, 3100, @"강남대로"));
  distance(200, @"the first position on the refreshed route shows the real distance");
  lose();
  [controller guidanceOutOfRoute:sdk];
  distance(340, @"leaving the route keeps the distance while the turn stays");
  endHold();
  expect((@[@"좌회전", rerouting]), @"leaving the route drops a held turn after the hold");
  [controller guidance:sdk routeUnchangedWithError:nil];
  expect(@[off], @"a held turn does not return after a failed reroute");
  move(ManeuverPosition(route, 3230, @"강남대로"));
  expect(@[off], @"one match after leaving does not restore a held turn");
  move(ManeuverPosition(route, 3224, @"강남대로"));
  move(ManeuverPosition(route, 3218, @"강남대로"));
  expect((@[off, @"좌회전"]), @"a confirmed return restores the turn after a lost GPS");
  // 다른 경로로 바뀌거나 경로 편집을 시작하면 바로 내린다.
  lose();
  ManeuverRouteProbe *other = [ManeuverRouteProbe new];
  other.mainDirectionList = @[ManeuverTurn(other, KNRGCode_UTurn, 2000)];
  [controller guidanceRouteChanged:sdk fromRoute:(KNRoute *)route fromLocation:nil toRoute:(KNRoute *)other
                        toLocation:nil reason:(KNGuideRouteChangeReason)0];
  guidance.routesOnGuide = @[other]; guidance.routeGuide = nil; guidance.locationGuide = nil;
  [controller guidance:sdk didUpdateRoutes:@[(KNRoute *)other] multiRouteInfo:nil];
  check([view.history.lastObject isEqualToString:goal] && ![view.history containsObject:@"좌회전"],
        @"another route drops a held turn");
  route = copyRoute(2900);
  guidance.routesOnGuide = @[route];
  [controller guidanceGuideStarted:sdk];
  lose();
  [controller setValue:@YES forKey:@"changingDestination"];
  [controller updateBottomPanel];
  [controller setValue:@NO forKey:@"changingDestination"];
  [controller updateBottomPanel];
  expect((@[rerouting, @"좌회전"]), @"a cancelled edit shows the turn ahead of the last position");
  distance(340, @"a cancelled edit keeps the last distance");
  // 안내가 끝나면 유지하지 않는다.
  lose();
  guidance.guideState = (KNGuideState)0;
  [controller updateBottomPanel];
  expect(@[hidden], @"a finished guide hides the card");
  guidance.guideState = KNGuideState_OnRouteGuide;
  // 동작 1: GPS는 유효한데 경로에 매칭되지 않아도 SDK가 이탈을 알리기 전에는 10초 뒤에도 마지막 위치에서 잰 거리를 유지한다.
  lose();
  move(ManeuverPosition(route, 3230, @"강남대로"));
  [view.history removeAllObjects];
  TrafficGuideProbe *(^unmatched)(void) = ^{
    TrafficGuideProbe *position = ManeuverPosition(route, 3230, @"강남대로");
    position.gpsMatched.valid = NO;
    return position;
  };
  age();
  move(unmatched());
  expect(@[@"좌회전"], @"an unmatched GPS keeps the turn until the SDK reports leaving");
  distance(330, @"an unmatched GPS keeps the last matched distance");
  age();
  [controller updateBottomPanel];
  expect(@[@"좌회전"], @"losing an unmatched GPS keeps the turn");
  distance(330, @"losing an unmatched GPS keeps the last matched distance");
  move(ManeuverPosition(route, 3260, @"강남대로"));
  [view.history removeAllObjects];

  // 앱에 돌아오면 위치 요청이 끝나기 전에 카드를 다시 평가한다.
  move(ManeuverPosition(route, 3200, @"강남대로"));
  [view.history removeAllObjects];
  [controller pauseForInactive];
  age();
  [controller setValue:[NSDate dateWithTimeIntervalSinceNow:-20] forKey:@"currentLocationGPSAt"];
  [controller setValue:view forKey:@"poiListenerMap"]; // 지도 연결이 카드 갱신을 대신하지 않게 한다
  [controller refreshFooterPosition];
  expect(@[@"좌회전"], @"resuming with an old position holds the turn");
  distance(300, @"resuming with an old position keeps the last distance");
  guidance.locationGuide.gpsOrigin.timestamp = NSDate.date;

  // 비활성 복귀 때 이미 지난 지시는 쓰지 않는다.
  [controller pauseForInactive];
  guidance.locationGuide = ManeuverPosition(route, 2500, @" ");
  [controller updateBottomPanel];
  expect(@[@"우회전"], @"resuming after a passed turn shows the next one");
  guidance.routeGuide = guideFor(route.mainDirectionList[1]);
  [controller updateBottomPanel];
  expect(@[@"우회전"], @"resuming reads the current stored turn");
  age();
  [controller updateBottomPanel];
  expect(@[@"우회전"], @"an old position holds the turn it confirmed");
  distance(1500, @"an old position keeps the distance it confirmed");

  // 새 경로: 확정 즉시 재탐색 문구를 끝내고, 거리가 양수인 이전 경로의 지시도 거부한다.
  guidance.locationGuide.gpsOrigin.timestamp = NSDate.date;
  [controller updateBottomPanel];
  [view.history removeAllObjects];
  [controller guidanceOutOfRoute:sdk];
  ManeuverRouteProbe *previous = route;
  ManeuverRouteProbe *replacement = [ManeuverRouteProbe new];
  ManeuverTurnProbe *uTurn = ManeuverTurn(replacement, KNRGCode_UTurn, 2000);
  replacement.mainDirectionList = @[ManeuverTurn(replacement, KNRGCode_Start, 5200), uTurn];
  replacement.total = 5200;
  guidance.routesOnGuide = @[replacement];
  [controller guidanceRouteChanged:sdk fromRoute:(KNRoute *)previous fromLocation:nil toRoute:(KNRoute *)replacement
                        toLocation:nil reason:(KNGuideRouteChangeReason)0];
  [controller guidance:sdk didUpdateRoutes:@[(KNRoute *)replacement] multiRouteInfo:nil];
  [controller guidance:sdk didUpdateRouteGuide:(KNGuide_Route *)guidance.routeGuide];
  move(ManeuverPosition(replacement, 2600, @" "));
  expect((@[@"우회전", @"유턴"]), @"a new route replaces the kept turn with its own first turn");
  guidance.routeGuide = guideFor(uTurn);
  move(ManeuverPosition(replacement, 2590, @" "));
  expect(@[@"유턴"], @"the first turn on the new route is shown");

  // 목적지·경유지 편집은 계산 중에만 재탐색으로 보고, 새 안내가 시작되면 끝낸다.
  [controller setValue:@YES forKey:@"changingDestination"];
  [controller updateBottomPanel];
  route = copyRoute(3000);
  guidance.routesOnGuide = @[route]; guidance.routeGuide = nil; guidance.locationGuide = nil;
  [controller guidanceGuideStarted:sdk];
  expect((@[rerouting, goal]), @"an edited route ends the reroute text when its guide starts");

  // SDK가 아직 ‘출발’만 알려 주면 경로의 첫 회전을 보이고, 첫 위치 전에는 10초가 지나도 유지한다.
  route = copyRoute(3000);
  ManeuverTurnProbe *start = ManeuverTurn(route, KNRGCode_Start, 5000);
  route.mainDirectionList = [@[start] arrayByAddingObjectsFromArray:route.mainDirectionList];
  guidance.routesOnGuide = @[route];
  TrafficGuideProbe *seed = ManeuverPosition(route, 5000, @"강남대로");
  [controller guidanceGuideStarted:sdk];
  guidance.routeGuide = guideFor(start);
  [controller guidance:sdk didUpdateRouteGuide:(KNGuide_Route *)guidance.routeGuide];
  move(seed);
  [view.history removeAllObjects];
  age();
  [controller updateBottomPanel];
  expect(@[@"좌회전"], @"the first turn stays past ten seconds before the first position");
  distance(2000, @"a stop at departure keeps the distance from the start");
  [controller pauseForInactive];
  [view.history removeAllObjects];
  [controller updateBottomPanel];
  expect(@[@"좌회전"], @"the first turn survives leaving and returning to the app");
  distance(2000, @"returning to the app keeps the departure distance");
  [controller guidanceCheckingRouteChange:sdk];
  [controller guidanceRouteUnchanged:sdk];
  expect(@[@"좌회전"], @"an automatic check before the first position keeps the first turn");
  // 첫 위치가 온 뒤에 GPS가 끊기면 마지막 위치에서 잰 거리를 유지한다.
  move(ManeuverPosition(route, 4900, @"강남대로"));
  [view.history removeAllObjects];
  age();
  [controller updateBottomPanel];
  expect(@[@"좌회전"], @"the first turn is held after the first position");
  distance(1900, @"the first position is kept after a lost GPS");
  // 위치를 한 번도 받지 못한 채 SDK가 실제 회전을 알려도 출발점에서 잰다.
  guidance.locationGuide = nil;
  guidance.routeGuide = guideFor(route.mainDirectionList[1]);
  [controller guidanceGuideStarted:sdk];
  [controller guidance:sdk didUpdateRouteGuide:(KNGuide_Route *)guidance.routeGuide];
  distance(2000, @"an SDK turn without any position is measured from the start");
  age();
  [controller updateBottomPanel];
  distance(2000, @"the start distance stays past ten seconds without any position");
  guidance.routeGuide = guideFor(start);
  guidance.locationGuide = ManeuverPosition(route, 5000, @"강남대로");
  [controller guidanceGuideStarted:sdk];
  [controller guidance:sdk didUpdateRouteGuide:(KNGuide_Route *)guidance.routeGuide];
  [view.history removeAllObjects];
  [controller guidanceOutOfRoute:sdk];
  [controller guidance:sdk routeUnchangedWithError:nil];
  endHold();
  expect((@[@"좌회전", off]), @"the first turn is hidden after leaving the route");

  // 지시 콜백 없이 되살려도 문구·화살표·거리와 다음 카드가 첫 회전을 가리킨다.
  ManeuverTurnProbe *first = route.mainDirectionList[1];
  BOOL (^cardShowsFirstTurn)(void) = ^BOOL {
    ManeuverLocationProbe *current = view.card.curLocation;
    return (id)view.card.direction == first && current.route == route && current.remaining == 5000;
  };
  void (^leaveOldCard)(void) = ^{ // SDK 카드에 이전 경로의 지시가 남은 상태
    view.card.direction = left;
    view.card.curLocation = left.location;
  };
  guidance.locationGuide = nil;
  [controller guidanceGuideStarted:sdk];
  leaveOldCard();
  [view.history removeAllObjects];
  [controller updateBottomPanel];
  expect(@[@"좌회전"], @"a stored start is shown without a callback or position");
  check(cardShowsFirstTurn(), @"a stored start replaces the old arrow and distance");
  seed = ManeuverPosition(route, 5000, @"강남대로");
  [controller guidanceGuideStarted:sdk];
  [controller guidance:sdk didUpdateRouteGuide:(KNGuide_Route *)guidance.routeGuide];
  move(seed);
  age();
  [controller pauseForInactive];
  leaveOldCard();
  [view.history removeAllObjects];
  [controller updateBottomPanel];
  expect(@[@"좌회전"], @"the first turn is recovered after the callback guide was cleared");
  check(cardShowsFirstTurn(), @"a recovered first turn replaces the old arrow and distance");

  // 주행 중 경로 편집: 안내 시작 전에 잰 위치가 출발점을 지났어도 앞의 회전이면 그대로 쓴다.
  seed = ManeuverPosition(route, 4990, @"강남대로");
  [controller guidanceGuideStarted:sdk];
  [controller guidance:sdk didUpdateRouteGuide:(KNGuide_Route *)guidance.routeGuide];
  [view.history removeAllObjects];
  move(seed);
  expect(@[@"좌회전"], @"a position past the start keeps the turn ahead");
  age();
  [controller updateBottomPanel];
  expect(@[@"좌회전"], @"the turn ahead stays when that position gets old");

  // 첫 회전을 이미 지난 위치면 그다음 회전을 고르고, 위치가 오래돼도 지난 회전으로 돌아가지 않는다.
  void (^restart)(void) = ^{
    guidance.locationGuide = nil;
    [controller guidanceGuideStarted:sdk];
    [controller guidance:sdk didUpdateRouteGuide:(KNGuide_Route *)guidance.routeGuide];
    [view.history removeAllObjects];
  };
  restart();
  move(ManeuverPosition(route, 2500, @"강남대로"));
  expect(@[@"우회전"], @"a position past the first turn shows the next turn");
  age();
  [controller updateBottomPanel];
  expect(@[@"우회전"], @"the passed turn does not return when the position gets old");
  [controller setValue:nil forKey:@"confirmedTurn"];
  [controller updateBottomPanel];
  expect(@[@"우회전"], @"the last position is used instead of the route start");
  distance(1500, @"the last position measures the listed turn");
  // SDK가 실제 회전을 알리면 그것이 우선이고, 지시가 사라졌을 때만 경로 목록에서 고른다.
  restart();
  guidance.routeGuide = guideFor(route.mainDirectionList[2]);
  [controller guidance:sdk didUpdateRouteGuide:(KNGuide_Route *)guidance.routeGuide];
  move(ManeuverPosition(route, 4000, @"강남대로"));
  expect(@[@"우회전"], @"the SDK turn replaces the first turn from the route");
  guidance.routeGuide = nil;
  [controller setValue:nil forKey:@"laneGuide"];
  [controller setValue:nil forKey:@"confirmedTurn"];
  [controller updateBottomPanel];
  expect(@[@"좌회전"], @"the route list fills in when the SDK turn is gone");
  // 다른 경로의 지시는 첫 회전을 가리지 않고, 목록에 아무 지점도 없으면 목적지까지의 거리를 보인다.
  guidance.routeGuide = guideFor(uTurn);
  restart();
  [controller updateBottomPanel];
  expect(@[@"좌회전"], @"a turn from another route does not replace the first turn");
  guidance.routeGuide = nil;
  route.mainDirectionList = @[start];
  restart();
  [controller updateBottomPanel];
  expect(@[@"목적지"], @"a route without listed points shows the goal");
  BOOL (^goalOnly)(NSString *) = ^BOOL(NSString *text) { // 맞는 그림이 없어 화살표와 다음 회전은 숨긴다
    return [view.card.distance.text isEqualToString:text] && [[view valueForKey:@"maneuverArrowHidden"] boolValue] &&
        [[view valueForKey:@"nextDirectionUnconfirmed"] boolValue];
  };
  check(goalOnly(@"5.0km"), @"the goal distance is measured from the start without an arrow");
  move(ManeuverPosition(route, 950, @"강남대로"));
  check(goalOnly(@"950m"), @"the goal distance follows the position");
  age();
  [controller updateBottomPanel];
  expect(@[@"목적지"], @"the goal stays when the position gets old");
  check(goalOnly(@"950m"), @"the goal keeps its last distance");

  // 동작 3·4: 제목 없는 지점은 건너뛰고, 회전이 없으면 경유지, 그다음 목적지를 거리와 함께 보인다.
  route = [ManeuverRouteProbe new];
  ManeuverTurnProbe *(^blank)(SInt32) = ^(SInt32 remaining) {
    ManeuverTurnProbe *point = ManeuverTurn(route, KNRGCode_IndoorRotationPoint, remaining);
    point.directionNames = @[@" ", @"-"];
    return point;
  };
  ManeuverTurnProbe *lastRight = ManeuverTurn(route, KNRGCode_RightTurn, 3000);
  route.mainDirectionList = @[ManeuverTurn(route, KNRGCode_Start, 5000), blank(4000), lastRight, blank(2500),
                              ManeuverTurn(route, (KNRGCode)1029, 2000), blank(1000), ManeuverTurn(route, KNRGCode_Goal, 0)];
  guidance.routesOnGuide = @[route];
  guidance.routeGuide = nil;
  restart();
  [controller updateBottomPanel];
  distance(2000, @"the first turn skips a point without a title");
  NSArray *points = route.mainDirectionList;
  void (^reach)(NSUInteger, SInt32) = ^(NSUInteger index, SInt32 remaining) { // SDK가 그 지점을 현재 지시로 알린 상태
    guidance.routeGuide = guideFor(points[index]);
    [controller guidance:sdk didUpdateRouteGuide:(KNGuide_Route *)guidance.routeGuide];
    move(ManeuverPosition(route, remaining, @"강남대로"));
  };
  reach(1, 4500);
  expect(@[@"우회전"], @"an SDK point without a title is skipped");
  distance(1500, @"a skipped point does not leave its distance");
  check((id)view.card.direction == lastRight, @"a skipped point does not leave its arrow");
  age();
  [controller updateBottomPanel];
  distance(1500, @"the turn after a skipped point is held");
  reach(3, 2800);
  expect((@[@"우회전", @"경유지"]), @"the next waypoint is shown after the last turn");
  distance(800, @"the waypoint shows its distance");
  reach(5, 1800);
  expect(@[@"목적지"], @"the goal is shown after the last waypoint");
  distance(1800, @"the goal shows its distance");
  guidance.routeGuide = nil;
  [controller setValue:nil forKey:@"laneGuide"];
  move(ManeuverPosition(route, 1500, @"강남대로"));
  expect(@[@"목적지"], @"the goal is shown without an SDK turn");
  distance(1500, @"the goal distance does not need an SDK turn");

  // 동작 1: 지난 회전은 이탈 뒤 3초 동안에도 되살리지 않는다.
  route.mainDirectionList = @[ManeuverTurn(route, KNRGCode_Start, 5000), lastRight];
  guidance.routeGuide = guideFor(lastRight);
  restart();
  move(ManeuverPosition(route, 3100, @"강남대로"));
  move(ManeuverPosition(route, 2900, @"강남대로"));
  expect((@[@"우회전", @"목적지"]), @"passing the last listed turn shows the goal");
  check(goalOnly(@"2.9km"), @"the goal after the last listed turn has no old arrow");
  [controller guidanceOutOfRoute:sdk];
  expect(@[rerouting], @"leaving after the last turn does not bring it back");
  [controller guidanceRouteUnchanged:sdk];
  expect(@[off], @"an unchanged route after leaving says so");

  // 동작 6: 보일 정보가 없으면 비우고, 정보가 오면 바로 다시 보인다.
  route = copyRoute(3000);
  guidance.routesOnGuide = @[route];
  guidance.routeGuide = nil;
  guidance.locationGuide = nil;
  [controller guidanceGuideStarted:sdk];
  [view.history removeAllObjects];
  [controller updateBottomPanel];
  expect(@[goal], @"a route without any turn or position shows the goal");
  check(goalOnly(@"5.0km") && ![view valueForKey:@"maneuverStatus"], @"the goal is shown with the route length and no status");
  // 이름을 알면 이름을, 앞에 경유지가 있으면 경유지까지의 거리를 쓴다.
  ManeuverPlaceProbe *(^place)(NSString *) = ^(NSString *name) {
    ManeuverPlaceProbe *point = [ManeuverPlaceProbe new]; point.name = name; return point;
  };
  guidance.trip = [TrafficTripProbe new];
  guidance.trip.goal = place(@"서울숲");
  [controller updateBottomPanel];
  expect(@[@"서울숲"], @"the goal is shown by its name");
  check(goalOnly(@"5.0km"), @"the named goal keeps the route length");
  NSArray *listed = route.mainDirectionList;
  guidance.trip.vias = @[place(@"뚝섬유원지")];
  [controller updateBottomPanel];
  expect(@[@"서울숲"], @"a waypoint without a known distance does not replace the goal");
  route.mainDirectionList = [listed arrayByAddingObject:ManeuverTurn(route, (KNRGCode)1029, 1800)];
  [controller updateBottomPanel];
  expect(@[@"뚝섬유원지"], @"the next waypoint comes before the goal");
  check(goalOnly(@"3.2km"), @"the waypoint distance is measured on the route");
  guidance.trip.vias = @[place(@"경유지1")];
  [controller updateBottomPanel];
  expect(@[@"경유지"], @"a renumbered waypoint has no number");
  route.mainDirectionList = listed;
  guidance.trip = nil;
  // 길이조차 모르는 경로만 카드를 숨긴다. 앞서 보인 거리도 남기지 않는다.
  route.unmeasured = YES;
  [controller updateBottomPanel];
  expect(@[hidden], @"a route without any distance hides the card");
  check(![view valueForKey:@"maneuverStatus"], @"a hidden card has no status");
  route.unmeasured = NO;
  move(ManeuverPosition(route, 3600, @"강남대로"));
  expect(@[@"좌회전"], @"the card returns with the first position");
  distance(600, @"the returned card has its distance");

  // 경로를 바꾼 직후 routesOnGuide가 아직 이전 경로여도 새 경로의 첫 회전으로 바로 이어진다.
  ManeuverRouteProbe *late = [ManeuverRouteProbe new];
  late.total = 6000;
  late.mainDirectionList = @[ManeuverTurn(late, KNRGCode_Start, 6000), ManeuverTurn(late, KNRGCode_UTurn, 2000)];
  [controller guidanceRouteChanged:sdk fromRoute:(KNRoute *)route fromLocation:nil toRoute:(KNRoute *)late
                        toLocation:nil reason:(KNGuideRouteChangeReason)0];
  expect(@[@"유턴"], @"a changed route shows its first turn before the SDK list is updated");
  distance(4000, @"the changed route is measured from its start");

  // 동작 2: 앱이 채우는 거리는 SDK 글자와 같아야 한다.
  NSString *(*sdkDistance)(NSInteger) = dlsym(RTLD_DEFAULT, "KNToDistStr");
  NSInteger mismatches = sdkDistance ? 0 : 1;
  for (NSInteger meters = 0; sdkDistance && meters <= 120000; meters += meters < 11000 ? 1 : 37) {
    if (![KNNaviDistanceText(meters) isEqualToString:sdkDistance(meters)]) mismatches++;
  }
  check(mismatches == 0, [NSString stringWithFormat:@"distance text matches the SDK (%ld mismatches)", (long)mismatches]);

  [controller pauseForInactive];
  [controller setValue:nil forKey:@"naviView"];
  [controller.view removeFromSuperview];
  [controller removeFromParentViewController];
}

// 갈림길 직후의 먼 차로와 추천색 규칙(NAV-229). Android GuideLaneRulesTest와 같은 경우를 본다.
static void CheckLaneRules(void (^check)(BOOL, NSString *)) {
  NSMutableIndexSet *forks = [NSMutableIndexSet new];
  for (NSInteger code = 0; code <= 1100; code++) if (KNNaviIsForkCode((KNRGCode)code)) [forks addIndex:code];
  NSMutableIndexSet *expected = [NSMutableIndexSet indexSetWithIndexesInRange:NSMakeRange(14, 4)];
  [expected addIndexesInRange:NSMakeRange(5, 2)];
  [expected addIndexesInRange:NSMakeRange(64, 6)];
  [expected addIndexesInRange:NSMakeRange(82, 2)];
  [expected addIndexesInRange:NSMakeRange(87, 8)];
  check([forks isEqualToIndexSet:expected], @"only points where the road splits are forks");

  KNNaviFarLane *rule = [KNNaviFarLane new];
  check([rule showsLane:@"a" atMeters:900], @"a far lane without a fork is shown");
  [rule forkPassedWithLane:@"a" passed:NO];
  check(![rule showsLane:@"a" atMeters:672] && ![rule showsLane:@"a" atMeters:301], @"a far lane after a fork is held");
  check([rule showsLane:@"a" atMeters:300] && [rule showsLane:@"a" atMeters:310], @"a held lane appears at 300m and stays");
  [rule forkPassedWithLane:@"a" passed:NO];
  check([rule showsLane:@"b" atMeters:900], @"only the lane that arrived at the fork is held");
  [rule forkPassedWithLane:nil passed:NO];
  check([rule showsLane:@"late" atMeters:990], @"a lane that arrives later is shown");
  [rule forkPassedWithLane:@"a" passed:NO]; [rule clear];
  check([rule showsLane:@"a" atMeters:600], @"a new route forgets the held lane");
  [rule forkPassedWithLane:@"fork" passed:YES];
  check(![rule showsLane:@"next" atMeters:672] && [rule showsLane:@"next" atMeters:299] && [rule showsLane:@"after" atMeters:800],
        @"the lane right after a leftover fork lane is held");

  KNLane_LaneInfo *(^lane)(NSInteger, NSInteger, NSInteger, NSInteger) = ^(NSInteger highlight, NSInteger suggest, NSInteger bus, NSInteger color) {
    KNLane_LaneInfo *info = [KNLane_LaneInfo new];
    [info setValue:@8 forKey:@"turnType"]; [info setValue:@(highlight) forKey:@"highlightType"]; [info setValue:@(suggest) forKey:@"suggest"];
    [info setValue:@(bus) forKey:@"busType"]; [info setValue:@(color) forKey:@"colorType"];
    return info;
  };
  NSArray *(^suggestions)(NSArray *) = ^(NSArray *lanes) { return [KNNaviRecommendedLanes(lanes) valueForKey:@"suggest"]; };
  NSArray *plain = @[lane(0, 0, 0, -1), lane(4, 0, 0, 2), lane(0, 0, 0, -1), lane(4, 0, 1, -1)];
  check([suggestions(plain) isEqual:(@[@0, @1, @0, @0])], @"the only lane to take becomes recommended, not counting bus lanes");
  NSArray *several = @[lane(4, 0, 0, -1), lane(4, 0, 0, -1), lane(0, 0, 0, -1)];
  check(KNNaviRecommendedLanes(several) == several, @"several lanes to take keep the SDK colors");
  check([[plain valueForKey:@"suggest"] isEqual:(@[@0, @0, @0, @0])], @"the SDK lane values stay unchanged");
  KNLane_LaneInfo *painted = KNNaviRecommendedLanes(plain)[1];
  check(painted.colorType == 2 && painted.turnType == 8 && painted.highlightType == 4, @"a painted lane keeps its other values");
  NSArray *suggested = @[lane(4, 0, 0, -1), lane(4, 1, 0, -1)];
  check(KNNaviRecommendedLanes(suggested) == suggested, @"lanes with a recommendation are untouched");
}

// 실제 SDK 문구 창에 같은 문구가 두 번 온다. 닫힌 뒤 다시 온 문구도 하단 바에 보여야 한다(NAV-230).
static void CheckRepeatedNotice(UIWindow *window, void (^check)(BOOL, NSString *)) {
  Class noticeClass = NSClassFromString(@"KNInfoView");
  SEL create = NSSelectorFromString(@"initWithListener:");
  check([noticeClass instancesRespondToSelector:create], @"SDK notice view exists");
  if (![noticeClass instancesRespondToSelector:create]) return;
  // 안내를 시작하지 않은 SDK 화면은 해제할 때 죽으므로 테스트가 끝날 때까지 둔다.
  static KNNaviRouteView *view;
  view = [[KNNaviRouteView alloc] initWithFrame:window.bounds];
  for (UIView *each in view.subviews.copy) if ([each isKindOfClass:noticeClass]) [each removeFromSuperview];
  UIView *notice = ((id (*)(id, SEL, id))objc_msgSend)([noticeClass alloc], create, nil);
  notice.frame = CGRectMake(0, 0, 300, 60); notice.hidden = YES;
  [view addSubview:notice];
  [window.rootViewController.view addSubview:view];
  NSMutableArray<NSString *> *shown = [NSMutableArray new];
  view.onBottomNotice = ^(NSString *message) { [shown addObject:message]; };
  [view refreshBottomNotice];
  [shown removeAllObjects];
  UILabel *label = [view valueForKey:@"bottomNoticeLabel"];
  check(label != nil, @"the SDK notice label is found");
  for (UIView *each in @[label ?: [UILabel new], label.superview ?: [UIView new]]) each.hidden = NO;
  label.text = @"교통 상황이 변하여 새로운 경로로 안내합니다";
  for (NSInteger round = 1; round <= 2; round++) {
    // SDK가 문구를 띄우는 순서(실측): 숨김을 풀고 투명도를 0으로 두었다가 올린다. 닫을 때는 아무것도 바꾸지 않는다.
    notice.hidden = NO; notice.alpha = 0;
    for (NSInteger repeat = 0; repeat < 3; repeat++) [view publishBottomNotice];
    notice.alpha = 1;
    [view publishBottomNotice];
    check(shown.count == round, @"each notice is shown once, even with the same text");
    check(notice.hidden, @"the SDK notice view stays hidden over the lanes");
  }
  view.onBottomNotice = nil;
  [view refreshBottomNotice];
  [view removeFromSuperview];
}

// 비공개 메서드가 있는 SDK, 형식이 바뀐 SDK를 흉내 낸다. 이름이 사라진 SDK는 TrafficGuidanceProbe가 그대로 대신한다.
@interface HeldTrafficGuidanceProbe : TrafficGuidanceProbe
@property(nonatomic, strong) NSMutableArray<NSNumber *> *switches;
@end
@implementation HeldTrafficGuidanceProbe
- (void)setUseAutoRerouteFromSubclass:(BOOL)enabled { [self.switches addObject:@(enabled)]; }
- (void)stop {}
@end
@interface ChangedTrafficGuidanceProbe : TrafficGuidanceProbe
@property(nonatomic) BOOL called;
@end
@implementation ChangedTrafficGuidanceProbe
- (id)setUseAutoRerouteFromSubclass:(NSString *)enabled { self.called = YES; return nil; }
@end

// 갈림길 바로 앞의 교통 확인 막기(NAV-228). Android TrafficRerouteGateTest와 같은 경우를 본다.
static void CheckTrafficGate(UIWindow *window, void (^check)(BOOL, NSString *)) {
  check(KNNaviTrafficHoldMeters(0) == 500 && KNNaviTrafficHoldMeters(-1) == 500 && KNNaviTrafficHoldMeters(50) == 639 &&
        KNNaviTrafficHoldMeters(60) == 667 && KNNaviTrafficHoldMeters(100) == 1111, @"the hold distance matches Android");
  KNNaviTrafficGate *(^settled)(void) = ^{ KNNaviTrafficGate *gate = [KNNaviTrafficGate new]; [gate settledAt:0]; return gate; };
  KNNaviTrafficGate *gate = settled();
  check([gate updateAt:294.999 turnMeters:30 speed:50] == KNNaviTrafficKeep, @"a near turn is ignored until a check can come");
  check([gate updateAt:295 turnMeters:30 speed:50] == KNNaviTrafficHold, @"a near turn holds a check that can come");
  gate = settled();
  check([gate updateAt:296 turnMeters:640 speed:50] == KNNaviTrafficKeep, @"a far turn keeps the check");
  check([gate updateAt:320 turnMeters:639 speed:50] == KNNaviTrafficHold, @"a delayed check is held once the turn is near");
  check([gate updateAt:321 turnMeters:100 speed:50] == KNNaviTrafficKeep, @"a held check is held once");
  check([gate updateAt:330 turnMeters:1160 speed:50] == KNNaviTrafficResume && [gate watchInAt:330] == 295, @"passing the turn restarts five minutes");
  check([gate updateAt:600 turnMeters:30 speed:50] == KNNaviTrafficKeep && [gate updateAt:625 turnMeters:30 speed:50] == KNNaviTrafficHold,
        @"the next turn is watched after five more minutes");
  check([settled() updateAt:300 turnMeters:-1 speed:0] == KNNaviTrafficHold, @"an unknown distance holds the check");
  gate = settled();
  [gate updateAt:296 turnMeters:30 speed:50];
  [gate checking];
  check(gate.waitsForResult && [gate updateAt:297 turnMeters:5000 speed:50] == KNNaviTrafficKeep, @"nothing changes while a route is checked");
  check([gate settledAt:300], @"a route received while held resumes the check");
  check([gate updateAt:595 turnMeters:5000 speed:50] == KNNaviTrafficKeep, @"a resumed check is not switched again");
  gate = [KNNaviTrafficGate new];
  check(![gate settledAt:0], @"the first route has nothing to resume");
  [gate checking];
  check(![gate settledAt:300], @"the server interval is kept when nothing was held");

  ChangedTrafficGuidanceProbe *changed = [ChangedTrafficGuidanceProbe new];
  TrafficGuidanceProbe *missing = [TrafficGuidanceProbe new];
  for (id each in @[changed, missing]) { KNNaviSetTrafficChecks(each, NO); KNNaviSetTrafficChecks(each, YES); }
  KNNaviSetTrafficChecks(nil, NO);
  check(!KNNaviCanHoldTrafficChecks(nil) && !KNNaviCanHoldTrafficChecks(missing) && !KNNaviCanHoldTrafficChecks(changed) && !changed.called,
        @"a missing or changed SDK method is never called");
  // 초기화하지 않은 SDK 안내 객체는 해제할 때 죽으므로 테스트가 끝날 때까지 둔다.
  static KNDriveGuidance *pinned;
  pinned = [KNDriveGuidance alloc];
  check(KNNaviCanHoldTrafficChecks(pinned), @"the pinned SDK still has the method");

  // 실제 컨트롤러가 콜백마다 규칙대로 켜고 끄는지 본다.
  void (^drive)(TrafficGuidanceProbe *, void (^)(LaneControllerProbe *, ManeuverRouteProbe *, void (^)(SInt32), void (^)(void))) =
      ^(TrafficGuidanceProbe *guidance, void (^body)(LaneControllerProbe *, ManeuverRouteProbe *, void (^)(SInt32), void (^)(void))) {
    LaneControllerProbe *controller = [LaneControllerProbe new];
    [window.rootViewController addChildViewController:controller];
    [window.rootViewController.view addSubview:controller.view];
    [controller didMoveToParentViewController:window.rootViewController];
    ManeuverViewProbe *view = [[ManeuverViewProbe alloc] initWithFrame:controller.view.bounds];
    view.history = [NSMutableArray new]; view.card = [ManeuverCardProbe new];
    [controller setValue:view forKey:@"naviView"];
    ManeuverRouteProbe *route = [ManeuverRouteProbe new];
    route.mainDirectionList = @[ManeuverTurn(route, KNRGCode_UnderPath, 3000), ManeuverTurn(route, KNRGCode_RightTurn, 1000)];
    guidance.guideState = KNGuideState_OnRouteGuide; guidance.routesOnGuide = @[route];
    [controller setValue:guidance forKey:@"guidance"];
    [controller guidanceGuideStarted:(KNGuidance *)guidance];
    __block NSInteger turn = -1;
    void (^move)(SInt32) = ^(SInt32 remaining) {
      NSInteger ahead = remaining > 3000 ? 0 : 1;
      if (ahead != turn) {
        turn = ahead;
        ManeuverRouteGuideProbe *guide = [ManeuverRouteGuideProbe new];
        guide.curDirection = route.mainDirectionList[ahead];
        guidance.routeGuide = guide;
        [controller guidance:(KNGuidance *)guidance didUpdateRouteGuide:(KNGuide_Route *)guide];
      }
      TrafficGuideProbe *position = ManeuverPosition(route, remaining, @"녹사평대로");
      guidance.locationGuide = position;
      [controller guidance:(KNGuidance *)guidance didUpdateLocation:(KNGuide_Location *)position];
    };
    void (^due)(void) = ^{ [[controller valueForKey:@"trafficGate"] setValue:@(NSProcessInfo.processInfo.systemUptime) forKey:@"dueAt"]; };
    body(controller, route, move, due);
    [[controller valueForKey:@"trafficWatchTimer"] invalidate];
    // 안내를 시작하지 않은 SDK 화면은 해제할 때 죽으므로 붙잡아 둔다.
    static NSMutableArray *kept;
    if (!kept) kept = [NSMutableArray new];
    [kept addObject:controller];
    [controller willMoveToParentViewController:nil]; [controller.view removeFromSuperview]; [controller removeFromParentViewController];
  };
  HeldTrafficGuidanceProbe *(^held)(void) = ^{ HeldTrafficGuidanceProbe *probe = [HeldTrafficGuidanceProbe new]; probe.switches = [NSMutableArray new]; return probe; };
  HeldTrafficGuidanceProbe *guidance = held();
  drive(guidance, ^(LaneControllerProbe *controller, ManeuverRouteProbe *route, void (^move)(SInt32), void (^due)(void)) {
    KNGuidance *sdk = (KNGuidance *)guidance;
    check([guidance.switches isEqual:@[@YES]], @"a new guide starts with checks on");
    move(3200);
    check(guidance.switches.count == 1, @"a near turn is not held before a check can come");
    due(); move(3150); move(3100);
    check([guidance.switches isEqual:(@[@YES, @NO])], @"a due check is held once before the fork");
    move(2990);
    check([guidance.switches isEqual:(@[@YES, @NO, @YES])], @"the check resumes after the fork");
    due(); move(1100);
    check([guidance.switches.lastObject isEqual:@NO] && guidance.switches.count == 4, @"the next turn is held again");
    [controller guidanceCheckingRouteChange:sdk];
    move(1090);
    check(guidance.switches.count == 4, @"nothing changes while a refresh runs");
    [controller guidanceRouteUnchanged:sdk];
    check([guidance.switches.lastObject isEqual:@YES] && guidance.switches.count == 5, @"a refresh that ran while held resumes the check");
    [controller guidanceCheckingRouteChange:sdk];
    [controller guidanceRouteUnchanged:sdk];
    check(guidance.switches.count == 5, @"a check that was not held keeps the server interval");
    due(); move(1080);
    [controller guidanceOutOfRoute:sdk];
    [controller guidance:sdk routeUnchangedWithError:nil];
    move(1070);
    check(guidance.switches.count == 6 && [guidance.switches.lastObject isEqual:@NO], @"a failed route request does not resume checks");
    [controller guidanceGuideStarted:sdk];
    check([guidance.switches.lastObject isEqual:@YES], @"a new guide clears the held state");
  });
  drive(missing, ^(LaneControllerProbe *controller, ManeuverRouteProbe *route, void (^move)(SInt32), void (^due)(void)) {
    move(3200); move(3100); move(2990);
    check([controller valueForKey:@"trafficGate"] == nil && ![controller valueForKey:@"trafficWatchTimer"], @"without the SDK method guidance runs as before");
  });
}

// 차로 표시(NAV-180). 화면에 넘긴 표시 상태와 바뀐 횟수로 검사한다.
static void CheckLaneVisibility(UIWindow *window, void (^check)(BOOL, NSString *)) {
  LaneControllerProbe *controller = [LaneControllerProbe new];
  [window.rootViewController addChildViewController:controller];
  [window.rootViewController.view addSubview:controller.view];
  [controller didMoveToParentViewController:window.rootViewController];
  ManeuverViewProbe *view = [[ManeuverViewProbe alloc] initWithFrame:controller.view.bounds];
  view.history = [NSMutableArray new];
  view.card = [ManeuverCardProbe new];
  [controller setValue:view forKey:@"naviView"];
  KNNaviTrafficBar *bar = [[KNNaviTrafficBar alloc] initWithFrame:CGRectMake(0, 0, 24, 200)];
  [controller.view addSubview:bar];
  [controller setValue:bar forKey:@"trafficBar"];

  ManeuverRouteProbe *(^routeWithTurn)(SInt32) = ^(SInt32 turnEnd) {
    ManeuverRouteProbe *route = [ManeuverRouteProbe new];
    route.mainDirectionList = @[ManeuverTurn(route, KNRGCode_LeftTurn, turnEnd), ManeuverTurn(route, KNRGCode_RightTurn, 1000)];
    return route;
  };
  __block ManeuverRouteProbe *route = routeWithTurn(3000);
  TrafficGuidanceProbe *guidance = [TrafficGuidanceProbe new];
  guidance.guideState = KNGuideState_OnRouteGuide;
  guidance.routesOnGuide = @[route];
  [controller setValue:guidance forKey:@"guidance"];
  KNGuidance *sdk = (KNGuidance *)guidance;
  KNLane_LaneInfo *recommended = [KNLane_LaneInfo new];
  void (^recommend)(NSInteger, NSInteger) = ^(NSInteger turnType, NSInteger busType) {
    [recommended setValue:@(turnType) forKey:@"turnType"];
    [recommended setValue:@1 forKey:@"suggest"];
    [recommended setValue:@(busType) forKey:@"busType"];
  };
  const NSInteger leftOnly = 1 << 1, straightOnly = 1 << 3;
  // SDK 지시 콜백: 현재 회전은 경로의 첫 회전이고 차로 끝점만 바꾼다.
  void (^laneAt)(SInt32) = ^(SInt32 laneEnd) {
    ManeuverRouteGuideProbe *guide = [ManeuverRouteGuideProbe new];
    guide.curDirection = route.mainDirectionList[0];
    guide.lane = [TrafficLaneProbe new];
    ManeuverLocationProbe *end = [ManeuverLocationProbe new];
    end.route = route; end.remaining = laneEnd;
    guide.lane.location = (KNLocation *)end;
    guide.lane.laneInfos = @[recommended];
    guidance.routeGuide = guide;
    [controller guidance:sdk didUpdateRouteGuide:(KNGuide_Route *)guide];
  };
  void (^move)(TrafficGuideProbe *) = ^(TrafficGuideProbe *position) {
    guidance.locationGuide = position;
    [controller guidance:sdk didUpdateLocation:(KNGuide_Location *)position];
  };
  void (^expect)(BOOL, NSString *) = ^(BOOL shown, NSString *label) { check(view.laneShown == shown, label); };
  // 좌회전 160m 앞에서 그 회전의 차로를 보이는 기본 상태로 되돌린다.
  void (^start)(void) = ^{
    route = routeWithTurn(3000);
    guidance.routesOnGuide = @[route];
    guidance.routeGuide = nil; guidance.locationGuide = nil;
    [controller guidanceGuideStarted:sdk];
    recommend(leftOnly, 0);
    laneAt(3000);
    move(ManeuverPosition(route, 3160, @"강남대로"));
    expect(YES, @"a lane at the current turn is shown");
    view.laneChanges = 0;
  };

  // 규칙 1: 활성 경로에서 내 위치보다 앞이고 현재 회전을 넘지 않은 차로를 보인다.
  start();
  CGFloat verified = [bar positionY];
  move(ManeuverPosition(route, 3162, @"강남대로"));
  check(!bar.positionAvailable && [bar positionY] == verified, @"the traffic track keeps its last verified progress");
  expect(YES, @"a lane survives a backward traffic progress correction");
  laneAt(3093);
  expect(YES, @"a lane ending 93m before the turn is shown");
  move(ManeuverPosition(route, 3094, @"강남대로"));
  expect(YES, @"a lane is shown until its end");
  move(ManeuverPosition(route, 3093, @"강남대로"));
  expect(NO, @"a lane is hidden once its end is reached");
  laneAt(2999);
  expect(NO, @"a lane beyond the current turn stays hidden");
  laneAt(1000);
  expect(NO, @"a lane at the turn after the current one stays hidden");
  laneAt(-1);
  expect(NO, @"a lane without a route distance stays hidden");

  // 규칙 2: 방향은 현재 회전의 차로에서만 비교하고, 버스 전용 추천은 어디서나 숨긴다.
  start();
  recommend(straightOnly, 0);
  laneAt(3000);
  expect(NO, @"a straight-only recommendation is not shown at a left turn");
  laneAt(3093);
  expect(YES, @"a straight lane before the turn keeps the SDK recommendation");
  recommend(straightOnly, 1);
  laneAt(3093);
  expect(NO, @"a bus lane before the turn is rejected");
  recommend(leftOnly, 1);
  laneAt(3000);
  expect(NO, @"a bus lane at the turn is rejected");
  recommend(straightOnly, 0);
  for (NSNumber *code in @[@(KNRGCode_UnderPath), @(KNRGCode_RightOverPathSide)]) {
    ((ManeuverTurnProbe *)route.mainDirectionList[0]).rgCode = code.intValue;
    laneAt(3000);
    expect(YES, @"a verified SDK recommendation is allowed for an underpass or elevated side road");
  }
  ((TrafficLaneProbe *)guidance.routeGuide.lane).laneInfos = @[];
  [controller updateBottomPanel];
  expect(NO, @"the app does not invent missing SDK lanes");

  // 규칙 3: 회전 카드가 거리와 함께 유효한 동안 유지하고, 카드가 회전을 내리면 함께 내린다.
  void (^age)(void) = ^{
    NSDate *old = [NSDate dateWithTimeIntervalSinceNow:-20];
    guidance.locationGuide.gpsOrigin.timestamp = old;
    [[controller valueForKeyPath:@"confirmedLocation.gpsOrigin"] setValue:old forKey:@"timestamp"];
    [controller setValue:old forKey:@"turnConfirmedAt"];
  };
  TrafficGuideProbe *(^estimate)(SInt32) = ^(SInt32 remaining) {
    TrafficGuideProbe *position = ManeuverPosition(route, remaining, @"강남대로");
    position.gpsOrigin.valid = position.gpsMatched.valid = NO;
    return position;
  };
  start();
  [NSRunLoop.mainRunLoop runUntilDate:[NSDate dateWithTimeIntervalSinceNow:3.3]];
  check(view.laneShown && view.laneChanges == 0, @"a stop longer than three seconds keeps the lane");
  age();
  [controller updateBottomPanel];
  check(view.laneShown && view.laneChanges == 0, @"a lost GPS keeps the lane with the held turn");
  laneAt(3093);
  move(estimate(3120));
  expect(YES, @"an estimated position keeps a lane ahead");
  move(estimate(3090));
  expect(NO, @"an estimated position past the lane drops it");
  check([view valueForKey:@"maneuverTitle"] != nil, @"the turn stays after its earlier lane was passed");

  // 갈림길을 지나며 온 먼 차로만 300m 안에서 보이고, 앞 교차로의 차로임을 화면에 알린다(NAV-229).
  void (^pass)(KNRGCode, SInt32) = ^(KNRGCode code, SInt32 laneEnd) {
    start();
    ((ManeuverTurnProbe *)route.mainDirectionList[0]).rgCode = code;
    recommend(leftOnly, 0);
    laneAt(3000);
    ManeuverRouteGuideProbe *guide = [ManeuverRouteGuideProbe new];
    guide.curDirection = route.mainDirectionList[1];
    guide.lane = [TrafficLaneProbe new];
    ManeuverLocationProbe *end = [ManeuverLocationProbe new];
    end.route = route; end.remaining = laneEnd;
    guide.lane.location = (KNLocation *)end;
    guide.lane.laneInfos = @[recommended];
    guidance.routeGuide = guide;
    guidance.locationGuide = ManeuverPosition(route, 2990, @"강남대로");
    [controller setValue:guidance.locationGuide forKey:@"laneLocationGuide"];
    [controller guidance:sdk didUpdateRouteGuide:(KNGuide_Route *)guide];
    move(ManeuverPosition(route, 2990, @"강남대로"));
  };
  start();
  check(!view.laneAhead, @"a lane at the turn shows only its distance");
  laneAt(3093);
  check(view.laneAhead, @"a lane before the turn is named");
  pass(KNRGCode_UnderPath, 2300);
  expect(NO, @"a lane 690m past a fork is held");
  move(ManeuverPosition(route, 2601, @"강남대로"));
  expect(NO, @"a held lane stays hidden at 301m");
  move(ManeuverPosition(route, 2600, @"강남대로"));
  expect(YES, @"a held lane appears at 300m");
  check(view.laneAhead, @"the held lane belongs to an earlier intersection");
  pass(KNRGCode_UnderPath, 2800);
  expect(YES, @"a near lane past a fork is shown at once");
  pass(KNRGCode_LeftTurn, 2300);
  expect(YES, @"a far lane past an ordinary turn is shown at once");

  start();
  laneAt(3093);
  move(ManeuverPosition(route, 3100, @"강남대로"));
  age();
  [controller updateBottomPanel];
  expect(YES, @"a held position before the lane keeps it");
  view.card.distanceUnavailable = YES;
  view.card.distance.text = nil;
  [controller updateBottomPanel];
  expect(YES, @"a card with a distance filled by the app keeps the lane");
  view.card.distanceUnavailable = NO;
  [controller updateBottomPanel];
  expect(YES, @"the lane stays when the SDK distance returns");
  // 유효한 GPS가 경로에 맞지 않아도 이탈 통보 전에는 10초 뒤 타이머가 회전과 차로를 함께 유지하고, 이탈하면 함께 내린다.
  start();
  TrafficGuideProbe *unmatched = ManeuverPosition(route, 3160, @"강남대로");
  unmatched.gpsMatched.valid = NO;
  move(unmatched);
  expect(YES, @"one unmatched position keeps the lane with the turn");
  NSDate *almost = [NSDate dateWithTimeIntervalSinceNow:-9.7];
  guidance.locationGuide.gpsOrigin.timestamp = almost;
  [[controller valueForKeyPath:@"confirmedLocation.gpsOrigin"] setValue:almost forKey:@"timestamp"];
  [controller setValue:almost forKey:@"turnConfirmedAt"];
  [controller updateBottomPanel];
  expect(YES, @"the lane stays with the turn before the match gets old");
  [NSRunLoop.mainRunLoop runUntilDate:[NSDate dateWithTimeIntervalSinceNow:0.6]];
  check(view.laneShown && [view valueForKey:@"maneuverTitle"] != nil, @"the expiry timer keeps the lane together with the turn");
  [controller guidanceOutOfRoute:sdk];
  [controller setValue:NSDate.distantPast forKey:@"lostTurnHoldEnd"];
  [controller updateBottomPanel];
  check(!view.laneShown && [view valueForKey:@"maneuverTitle"] == nil, @"leaving the route drops the lane together with the turn");

  // 규칙 4: 경로가 그대로면 확인 중에도, 새 객체로 바뀐 뒤에도 깜빡이지 않는다.
  void (^keepRoute)(ManeuverRouteProbe *) = ^(ManeuverRouteProbe *next) {
    [controller setValue:guidance.routesOnGuide.firstObject forKey:@"trafficDisplayedRoute"];
    [controller guidanceCheckingRouteChange:sdk];
    guidance.routesOnGuide = @[next]; guidance.routeGuide = nil; guidance.locationGuide = nil;
    [controller guidanceRouteUnchanged:sdk];
    [controller guidance:sdk didUpdateRoutes:@[(KNRoute *)next] multiRouteInfo:nil];
    route = next;
  };
  start();
  [controller guidanceCheckingRouteChange:sdk];
  expect(YES, @"a route check keeps the lane");
  laneAt(3000);
  [controller guidance:sdk routeUnchangedWithError:nil];
  check(view.laneShown && view.laneChanges == 0, @"a failed route check keeps the lane");
  ManeuverRouteProbe *rounded = routeWithTurn(3001);
  ((ManeuverLocationProbe *)((ManeuverTurnProbe *)rounded.mainDirectionList[0]).location).x = 3000;
  rounded.total = 5002;
  keepRoute(rounded);
  check(view.laneShown && view.laneChanges == 0, @"an identical route object keeps the lane before its callback");
  // 실측처럼 새 객체의 지시가 먼저 오고 위치가 뒤따른다.
  laneAt(3001);
  check(view.laneShown && view.laneChanges == 0, @"the refreshed lane is shown before its first position");
  move(ManeuverPosition(route, 3150, @"강남대로"));
  check(view.laneShown && view.laneChanges == 0, @"the refreshed lane replaces the old one without a flicker");
  keepRoute(routeWithTurn(2900));
  expect(NO, @"a different turn location drops the lane");
  // 실측 순서: 경로 유지는 이전 객체가 활성일 때 오고, 새 객체는 그 뒤의 경로 목록으로 온다.
  void (^keepRouteThenList)(ManeuverRouteProbe *, void (^)(void)) = ^(ManeuverRouteProbe *next, void (^between)(void)) {
    [controller setValue:route forKey:@"trafficDisplayedRoute"];
    [controller guidanceCheckingRouteChange:sdk];
    [controller guidanceRouteUnchanged:sdk];
    guidance.routesOnGuide = @[next]; guidance.routeGuide = nil; guidance.locationGuide = nil;
    if (between) between();
    [controller guidance:sdk didUpdateRoutes:@[(KNRoute *)next] multiRouteInfo:nil];
    route = next;
  };
  start();
  keepRouteThenList(routeWithTurn(3000), nil);
  check(view.laneShown && view.laneChanges == 0, @"a new object listed after the route is kept does not drop the lane");
  laneAt(3000);
  move(ManeuverPosition(route, 3150, @"강남대로"));
  check(view.laneShown && view.laneChanges == 0, @"the listed object takes over the lane without a flicker");
  keepRouteThenList(routeWithTurn(3000), ^{ [controller updateBottomPanel]; });
  check(view.laneShown && view.laneChanges == 0, @"an update before the list keeps the lane");
  laneAt(3000);
  move(ManeuverPosition(route, 2999, @"강남대로"));
  expect(NO, @"a lane carried to the new object is dropped once passed");
  start();
  keepRouteThenList(routeWithTurn(2900), nil);
  expect(NO, @"a different route listed after the route is kept drops the lane");
  // 유지 뒤에 이탈하거나 경로가 바뀌면 모양이 같은 객체라도 이어받지 않는다.
  start();
  [controller guidanceCheckingRouteChange:sdk];
  [controller guidanceRouteUnchanged:sdk];
  [controller guidanceOutOfRoute:sdk];
  guidance.routesOnGuide = @[routeWithTurn(3000)];
  [controller guidance:sdk didUpdateRoutes:guidance.routesOnGuide multiRouteInfo:nil];
  expect(NO, @"a route listed after leaving does not bring back the lane");
  // 경로 유지를 알리지 않은 목록은 전처럼 새 경로로 본다.
  start();
  [controller setValue:route forKey:@"trafficDisplayedRoute"];
  guidance.routesOnGuide = @[routeWithTurn(3000)]; guidance.routeGuide = nil; guidance.locationGuide = nil;
  [controller guidance:sdk didUpdateRoutes:guidance.routesOnGuide multiRouteInfo:nil];
  expect(NO, @"a route listed without a kept result drops the lane");
  // 확인 중에 다른 경로 객체의 지시가 먼저 오면 이전 차로를 남기지 않는다.
  start();
  [controller guidanceCheckingRouteChange:sdk];
  route = routeWithTurn(2900);
  guidance.routesOnGuide = @[route];
  laneAt(2900);
  expect(NO, @"a lane from an unconfirmed route is not shown during a check");
  // 실제 경로 변경과 이탈에서는 바로 숨긴다.
  start();
  ManeuverRouteProbe *other = routeWithTurn(2000);
  guidance.routesOnGuide = @[other];
  [controller guidanceRouteChanged:sdk fromRoute:(KNRoute *)route fromLocation:nil toRoute:(KNRoute *)other
                        toLocation:nil reason:(KNGuideRouteChangeReason)0];
  expect(NO, @"a changed route drops the lane");
  start();
  [controller guidanceOutOfRoute:sdk];
  expect(NO, @"leaving the route hides the lane while the turn is held");
  [controller guidance:sdk routeUnchangedWithError:nil];
  move(ManeuverPosition(route, 3150, @"강남대로"));
  expect(NO, @"lanes stay hidden until the return to the route is confirmed");
  // 도착·편집·안전 화면·지도 둘러보기·일시 정지에서는 숨기고, 돌아오면 다시 보인다.
  for (NSString *key in @[@"changingDestination", @"safetyScreenQuarantined", @"suspended", @"mapDetached"]) {
    start();
    [controller setValue:@YES forKey:key];
    [controller updateBottomPanel];
    expect(NO, [key stringByAppendingString:@" hides the lane"]);
    [controller setValue:@NO forKey:key];
    [controller updateBottomPanel];
  }
  start();
  [controller setValue:@"도착" forKey:@"arrivalMessage"];
  [controller updateBottomPanel];
  expect(NO, @"arrival hides the lane");
  [controller setValue:nil forKey:@"arrivalMessage"];
  start();
  guidance.routeGuide.hipassInfo = (id)[NSObject new];
  check(![controller canShowLane], @"hipass guidance replaces the lane");
  start();
  [controller setValue:@YES forKey:@"preview"];
  check(![controller canShowLane], @"a preview does not show lanes");
  [controller setValue:@NO forKey:@"preview"];
  // 앱을 떠나 있는 동안 숨기고, 돌아왔을 때 회전이 유효하면 함께 되살린다.
  start();
  [controller pauseForInactive];
  expect(NO, @"an inactive app hides the lane");
  [controller updateBottomPanel];
  expect(YES, @"returning to the app restores the lane with the turn");

  [controller pauseForInactive];
  [controller setValue:nil forKey:@"naviView"];
  [controller willMoveToParentViewController:nil];
  [controller.view removeFromSuperview];
  [controller removeFromParentViewController];
}

int RunKNNaviTrafficBarTests(UIWindow *window) {
  BOOL animationsEnabled = UIView.areAnimationsEnabled;
  [UIView setAnimationsEnabled:NO];
  __block int failures = 0;
  void (^check)(BOOL, NSString *) = ^(BOOL pass, NSString *name) {
    if (!pass) { failures++; NSLog(@"FAIL traffic-bar %@", name); }
  };
  NSArray<KNMapRouteTheme *> *themes = @[[KNNaviTheme driveThemeDay], [KNNaviTheme driveThemeNight],
                                       [KNNaviTheme routeThemeDay], [KNNaviTheme routeThemeNight]];
  NSArray<KNMapRouteTheme *> *stock = @[[KNMapRouteTheme driveDay], [KNMapRouteTheme driveNight],
                                      [KNMapRouteTheme trafficDay], [KNMapRouteTheme trafficNight]];
  for (NSUInteger i = 0; i < themes.count; i++) {
    NSLog(@"ROUTE_LINE_WIDTH %lu main=%g->%g alternate=%g->%g screenScale=%g", (unsigned long)i, stock[i].lineWidth,
          themes[i].lineWidth, stock[i].alterRoute.lineWidth, themes[i].alterRoute.lineWidth, UIScreen.mainScreen.scale);
    check(stock[i] != themes[i] && themes[i].lineWidth == stock[i].lineWidth + 1, @"current route is one unit wider than the SDK default");
    check(themes[i].alterRoute.lineWidth == stock[i].alterRoute.lineWidth, @"alternate route keeps the SDK width");
  }
  for (KNMapRouteTheme *theme in themes) {
    check(theme.strokeWidth == 0 && theme.alterRoute.strokeWidth == 0,
          @"main and alternate SDK routes have no outline");
    check(theme.lineWidth > 0 && theme.alterRoute.lineWidth > 0,
          @"main and alternate SDK route lines remain visible");
  }
  TrafficLocationProbe *location = [TrafficLocationProbe new];
  location.encoded = 1004;
  NSArray<NSNumber *> *states = KNNaviTrafficStates((KNLocation *)location, 4800);
  check(states.count == 48 && [NSSet setWithArray:states].count == 1 && states.firstObject.intValue == KNTrafficState_Blue,
        @"SDK encoded speed and state decoded without app speed thresholds");
  check(location.reads == 48 && location.lastOffset == 4800, @"bounded48 and exact goal distance");
  location.mixed = YES;
  states = KNNaviTrafficStates((KNLocation *)location, 4800);
  for (NSUInteger i = 0; i < states.count; i++) check(states[i].intValue == i % 6, @"current-to-goal order and all6 states");
  location.mixed = NO;
  check(KNNaviTrafficStates((KNLocation *)location, 2).count == 2, @"short route no zero-length bins");
  check(KNNaviTrafficStates((KNLocation *)location, 0).count == 0 && KNNaviTrafficStates((KNLocation *)location, -1).count == 0,
        @"empty and completed route");
  location.encoded = -1;
  check(KNNaviTrafficStates((KNLocation *)location, 100).firstObject.intValue == KNTrafficState_Unknown, @"negative sentinel unknown");
  location.encoded = 506;
  check(KNNaviTrafficStates((KNLocation *)location, 100).firstObject.intValue == KNTrafficState_Unknown, @"unknown future enum");
  location.encoded = 1004;
  location.missingAt = 100;
  states = KNNaviTrafficStates((KNLocation *)location, 4800);
  check(states[0].intValue == 0 && states[1].intValue == 0 && states[2].intValue == 4, @"missing endpoint preserves only unknown intervals");
  location.missingAt = -1;
  location.truncated = YES;
  check(KNNaviTrafficStates((KNLocation *)location, 4800).firstObject.intValue == 0, @"clamped end never assumed smooth");
  location.truncated = NO;
  states = KNNaviTrafficStates((KNLocation *)location, INT_MAX);
  check(states.count == 48 && location.lastOffset == INT_MAX, @"long distance uses64-bit interval arithmetic");

  CGRect nominalFrame = CGRectMake(0, 0, 24, 240);
  KNNaviTrafficBar *bar = [[KNNaviTrafficBar alloc] initWithFrame:KNNaviTrafficBarDrawingFrame(nominalFrame)];
  NSUInteger before = location.reads;
  [bar updateFromLocation:(KNLocation *)location remainingDistance:4800 totalDistance:4800 time:100];
  CGFloat startY = [bar positionY];
  check(CGRectGetMinY(bar.frame) + startY == 229 && CGRectGetMidX(bar.frame) == 12 &&
        TrafficMarkerRGB(bar) == 0xA1A1AA, @"larger departure marker preserves the screen center");
  bar.vehicleGPSValid = YES;
  for (NSNumber *edge in @[@2, @25]) {
    uint32_t pixel = TrafficRGBAtPoint(bar, CGPointMake(edge.doubleValue, startY));
    check(((pixel >> 8) & 0xFF) > (pixel >> 16) + 40,
          @"26pt marker extends evenly on both sides of the original center");
  }
  bar.vehicleGPSValid = NO;
  check(TrafficRGBAtPoint(bar, CGPointMake(7, 62)) == 0 &&
        TrafficRGBAtPoint(bar, CGPointMake(8, 62)) == 0xFFFFFF &&
        TrafficRGBAtPoint(bar, CGPointMake(19, 62)) == 0xFFFFFF &&
        TrafficRGBAtPoint(bar, CGPointMake(20, 62)) == 0,
        @"track including its white outline occupies the centered 12 points");
  [bar updateFromLocation:(KNLocation *)location remainingDistance:4760 totalDistance:4800 time:101];
  check([bar positionY] < startY, @"marker advances between traffic samples");
  CGFloat verifiedY = [bar positionY];
  [bar updateFromLocation:(KNLocation *)location remainingDistance:4800 totalDistance:4800 time:102];
  check([bar positionY] == verifiedY, @"a start-point GPS match cannot reset the marker");
  [bar updateFromLocation:(KNLocation *)location remainingDistance:2000 totalDistance:4800 time:102];
  check([bar positionY] == verifiedY, @"a distant look-ahead GPS match cannot jump along the route");
  CGRect vehicleArrow = [KNNaviTheme vehicleArrowAtCenter:CGPointZero diameter:54].bounds;
  CGRect railArrow = [KNNaviTheme vehicleArrowAtCenter:CGPointZero diameter:26].bounds;
  check(fabs(vehicleArrow.size.width / 54 - railArrow.size.width / 26) < 0.001 &&
        fabs(vehicleArrow.size.height / 54 - railArrow.size.height / 26) < 0.001,
        @"vehicle and rail share the same arrow proportions");
  check(location.reads == before + 48, @"GPS cadence does not resample");
  [bar updateFromLocation:(KNLocation *)location remainingDistance:4760 totalDistance:4800 time:110];
  check(location.reads == before + 96, @"traffic refresh at10sec even stationary");
  [bar updateFromLocation:(KNLocation *)location remainingDistance:4600 totalDistance:4800 time:113];
  check(location.reads == before + 144, @"distance advance refreshes profile");
  check(!bar.userInteractionEnabled && [bar.accessibilityValue containsString:@"원활"], @"noninteractive and accessible traffic summary");
  [bar reset];
  check(bar.hidden && !bar.states.count && !bar.accessibilityValue, @"reset removes profile and accessibility value");
  [bar updateFromLocation:(KNLocation *)location remainingDistance:20 totalDistance:4800 time:112];
  check(bar.states.count == 20, @"route replacement bypasses old cache");
  [bar setValue:@0 forKey:@"remainingFraction"];
  check(CGRectGetMinY(bar.frame) + [bar positionY] == 11 && TrafficMarkerRGB(bar) == 0xA1A1AA,
        @"larger destination marker preserves the screen center");

  CGRect portraitSafe = CGRectMake(0, 59, 393, 759);
  CGRect frame = KNNaviTrafficBarFrame(portraitSafe, 200, 700, NO);
  check(frame.size.width == 24 && frame.size.height == 476 && CGRectGetMinY(frame) == 216 && CGRectGetMaxY(frame) == 692 &&
        CGRectGetMaxX(frame) <= 381, @"bar stays between maneuver and footer with right inset");
  check(CGRectIsEmpty(KNNaviTrafficBarFrame(CGRectMake(0, 0, 600, 250), 100, 200, YES)), @"hide in cramped base layout");
  CGRect wideSafe = CGRectMake(59, 0, 730, 372);
  CGRect wide = KNNaviTrafficBarFrame(wideSafe, 0, 372, YES);
  check(CGRectEqualToRect(wide, CGRectMake(753, 8, 24, 356)), @"landscape rail reaches the safe bottom");
  check(CGRectEqualToRect(KNNaviTrafficBarFrameAvoiding(frame, CGRectMake(333, 150, 48, 110)),
        CGRectMake(357, 268, 24, 424)), @"portrait shortcuts only shorten the top");
  check(CGRectEqualToRect(KNNaviTrafficBarFrameAvoiding(frame, CGRectMake(0, 150, 357, 500)), frame),
        @"a junction that ends just outside the rail column does not shorten it");
  check(CGRectEqualToRect(KNNaviTrafficBarFrameAvoiding(wide, CGRectMake(752, 170, 28, 145)),
        CGRectMake(753, 323, 24, 41)), @"a compact landscape rail keeps the marker and some track");
  check(CGRectIsEmpty(KNNaviTrafficBarFrameAvoiding(wide, CGRectMake(752, 170, 28, 155))),
        @"a junction covering the column hides a rail shorter than its usable minimum");
  KNNaviTrafficBar *compactBar = [[KNNaviTrafficBar alloc] initWithFrame:KNNaviTrafficBarDrawingFrame(CGRectMake(0, 0, 24, 32))];
  [compactBar updateFromLocation:(KNLocation *)location remainingDistance:2400 totalDistance:4800 time:100];
  check([compactBar positionY] == 18 && TrafficRGBAtPoint(compactBar, CGPointMake(14, 4)) != 0 &&
        TrafficRGBAtPoint(compactBar, CGPointMake(14, 31)) != 0, @"a centered marker leaves both ends of the compact track visible");

  // 실제 presenter의 표시 경계를 실행한다. SDK 생성/위치 수신/네트워크는 대역한다.
  BOOL allowed = [KNSDKBridge isLocationUseAllowed];
  [KNSDKBridge setLocationUseAllowed:YES];
  TrafficControllerProbe *controller = [TrafficControllerProbe new];
  controller.view = [[UIView alloc] initWithFrame:window.bounds];
  [window.rootViewController addChildViewController:controller];
  [window.rootViewController.view addSubview:controller.view];
  [controller didMoveToParentViewController:window.rootViewController];
  KNNaviTrafficBar *activeBar = [[KNNaviTrafficBar alloc] initWithFrame:KNNaviTrafficBarDrawingFrame(frame)];
  [controller.view addSubview:activeBar];
  [controller setValue:activeBar forKey:@"trafficBar"];
  for (NSNumber *night in @[@NO, @YES]) {
    [activeBar reset];
    // 지도는 앱의 UI 테마와 다른 주·야간 모드를 선택할 수 있다.
    controller.overrideUserInterfaceStyle = night.boolValue ? UIUserInterfaceStyleLight : UIUserInterfaceStyleDark;
    [controller naviViewDidUpdateUseDarkMode:night.boolValue];
    KNMapRouteTheme *mapTheme = night.boolValue ? [KNNaviTheme routeThemeNight] : [KNNaviTheme routeThemeDay];
    uint32_t unknown = TrafficDrawnRGB(CGSizeMake(1, 1), CGPointZero, ^{
      [mapTheme.lineColors.unknown setFill];
      UIRectFill(CGRectMake(0, 0, 1, 1));
    });
    CGPoint remaining = CGPointMake(12, 60);
    uint32_t trackRGB = TrafficRGBAtPoint(activeBar, remaining);
    check(trackRGB == unknown, [NSString stringWithFormat:@"remaining track uses the map's unknown color (%06X != %06X)", trackRGB, unknown]);
    location.encoded = 1000;
    [activeBar updateFromLocation:(KNLocation *)location remainingDistance:2400 totalDistance:4800 time:100];
    uint32_t segmentRGB = TrafficRGBAtPoint(activeBar, remaining);
    check(segmentRGB == unknown, [NSString stringWithFormat:@"unknown segment uses the map's inner line color (%06X != %06X)", segmentRGB, unknown]);
    KNMapRouteTheme *driveTheme = night.boolValue ? [KNNaviTheme driveThemeNight] : [KNNaviTheme driveThemeDay];
    check(driveTheme.lineColors == mapTheme.lineColors, @"both map render modes use the same traffic palette");
    NSArray<UIColor *> *palette = @[mapTheme.lineColors.unknown, mapTheme.lineColors.trafficJamVeryHeavy,
      mapTheme.lineColors.trafficJamHeavy, mapTheme.lineColors.trafficJamModerate, mapTheme.lineColors.normal, mapTheme.lineColors.blocked];
    for (NSUInteger state = KNTrafficState_Red; state <= KNTrafficState_Blocked; state++) {
      [activeBar reset];
      location.encoded = 1000 + (int)state;
      [activeBar updateFromLocation:(KNLocation *)location remainingDistance:1 totalDistance:2 time:100];
      uint32_t expected = TrafficDrawnRGB(CGSizeMake(1, 1), CGPointZero, ^{
        [palette[state] setFill];
        UIRectFill(CGRectMake(0, 0, 1, 1));
      });
      // 통제 구간은 흰 사선을 덧그리므로 배경이 남은 픽셀을 확인한다.
      BOOL matches = NO;
      for (NSInteger y = 60; y < 66; y++) {
        if (TrafficRGBAtPoint(activeBar, CGPointMake(12, y)) == expected) matches = YES;
      }
      check(matches, [NSString stringWithFormat:@"state %lu uses active map palette (night=%@)", (unsigned long)state, night]);
    }
    [activeBar reset];
    activeBar.positionAvailable = YES;
    location.encoded = 1004;
    [activeBar updateFromLocation:(KNLocation *)location remainingDistance:2400 totalDistance:4800 time:100];
    CGFloat traveledY = floor(([activeBar positionY] + CGRectGetHeight(activeBar.bounds) - 11) / 2);
    uint32_t expectedGray = TrafficDrawnRGB(CGSizeMake(1, 1), CGPointZero, ^{
      [[UIColor colorWithRed:0xA1 / 255.0 green:0xA8 / 255.0 blue:0xB1 / 255.0 alpha:1] setFill];
      UIRectFill(CGRectMake(0, 0, 1, 1));
    });
    uint32_t drawnGray = TrafficRGBAtPoint(activeBar, CGPointMake(12, traveledY));
    check(drawnGray == expectedGray, [NSString stringWithFormat:@"traveled segment keeps its distinct gray (%06X != %06X)", drawnGray, expectedGray]);
  }
  [activeBar reset];
  location.encoded = 1004;
  TrafficPanelProbe *panel = [TrafficPanelProbe new]; panel.ready = YES;
  [controller setValue:panel forKey:@"bottomPanel"];
  [controller setValue:@YES forKey:@"mapControlsHidden"];
  TrafficGuidanceProbe *guidance = [TrafficGuidanceProbe new];
  guidance.guideState = KNGuideState_OnRouteGuide;
  guidance.trip = [TrafficTripProbe new]; guidance.trip.remainDist = 9000;
  TrafficRouteProbe *route = [TrafficRouteProbe new]; route.remaining = 4800;
  route.totalOverride = 9600;
  guidance.routesOnGuide = @[route];
  [controller setValue:guidance forKey:@"guidance"];
  TrafficGuideProbe *guide = [TrafficGuideProbe new];
  guide.gpsOrigin = [TrafficGPSProbe new];
  guide.gpsOrigin.valid = YES; guide.gpsOrigin.posTrust = YES;
  NSDate *staleSoon = [NSDate dateWithTimeIntervalSinceNow:-9];
  guide.gpsOrigin.pos = (DoublePoint){300000, 400000}; guide.gpsOrigin.timestamp = staleSoon;
  guide.locationForPrimaryRoute = (KNLocation *)location;
  guide.gpsMatched = [TrafficGPSProbe new];
  guide.gpsMatched.valid = YES;
  guidance.locationGuide = guide;
  NSArray<UIImage *> *vehicleImages = [KNNaviTheme carImages];
  TrafficMapProbe *map = [TrafficMapProbe new];
  map.userLocation = [TrafficUserLocationProbe new];
  map.userLocation.icon = vehicleImages[0];
  [controller setValue:map forKey:@"poiListenerMap"];
  void (^setGuide)(void) = ^{
    [controller setValue:guide forKey:@"trafficLocationGuide"];
    [controller setValue:route forKey:@"trafficMatchedRoute"];
  };
  setGuide();
  [controller refreshTrafficBar];
  check(!activeBar.hidden && activeBar.states.count == 48, @"presenter normal active guidance shows profile");
  check([activeBar.accessibilityValue containsString:@"4.8"], @"remaining distance belongs to matched primary route not trip");
  check(TrafficMarkerRGB(activeBar) == 0x22C55E, @"vehicle day-on image colors traffic marker green");
  map.userLocation.icon = vehicleImages[3];
  [controller refreshTrafficBar];
  check(activeBar.positionAvailable && TrafficMarkerRGB(activeBar) == 0xA1A1AA,
        @"vehicle night-off image colors marker gray even with a usable route match");
  map.userLocation.icon = vehicleImages[1];
  [controller refreshTrafficBar];
  check(TrafficMarkerRGB(activeBar) == 0x22C55E, @"vehicle night-on image restores green without route change");
  [controller setValue:@YES forKey:@"mapDetached"]; [controller refreshTrafficBar];
  check((activeBar.hidden || activeBar.alpha == 0) && !activeBar.isAccessibilityElement, @"map pan hides strip");
  [controller setValue:@NO forKey:@"mapDetached"]; [controller refreshTrafficBar];
  check(!activeBar.hidden && TrafficMarkerRGB(activeBar) == 0x22C55E, @"map recenter restores strip with its marker");
  panel.expanded = YES; [controller refreshTrafficBar]; check(!activeBar.hidden, @"menu keeps the route strip");
  panel.expanded = NO;
  CGFloat halfway = [activeBar positionY];
  NSArray<NSNumber *> *profile = activeBar.states;
  route.origin = (KNLocation *)[TrafficLocationProbe new];
  route.originRemaining = 9600;
  [controller guidanceCheckingRouteChange:(KNGuidance *)guidance];
  check(!activeBar.hidden && activeBar.states == profile && [activeBar positionY] == halfway &&
        ![controller valueForKey:@"trafficLocationGuide"],
        @"route check leaves the last verified profile and position visible");
  guidance.guideState = KNGuideState_Init;
  guidance.routesOnGuide = @[];
  [controller refreshTrafficBar];
  check(!activeBar.hidden && activeBar.states == profile && [activeBar positionY] == halfway,
        @"temporary absence of a primary route leaves its progress visible");
  guidance.guideState = KNGuideState_OnRouteGuide;
  guidance.routesOnGuide = @[route];
  [controller guidanceRouteUnchanged:(KNGuidance *)guidance];
  [controller refreshTrafficBar];
  check(!activeBar.hidden && activeBar.states == profile && [activeBar positionY] == halfway,
        [NSString stringWithFormat:@"unchanged route restores progress without waiting for a new fix (%.0f -> %.0f)", halfway, [activeBar positionY]]);
  guidance.guideState = KNGuideState_Init;
  [controller refreshTrafficBar];
  guidance.guideState = KNGuideState_OnRouteGuide;
  [controller refreshTrafficBar];
  check(activeBar.states == profile && [activeBar positionY] == halfway, @"temporary guide state holds the current route's progress");
  [controller guidanceOutOfRoute:(KNGuidance *)guidance];
  [controller guidance:(KNGuidance *)guidance routeUnchangedWithError:nil];
  [controller refreshTrafficBar];
  check(!activeBar.hidden && activeBar.states == profile && [activeBar positionY] == halfway,
        @"failed reroute holds progress on the unchanged primary route");
  [controller guidance:(KNGuidance *)guidance didUpdateRoutes:@[(KNRoute *)route, (KNRoute *)[TrafficRouteProbe new]] multiRouteInfo:nil];
  [controller refreshTrafficBar];
  check(activeBar.states == profile && [activeBar positionY] == halfway,
        @"route list update with the same primary keeps progress");

  // 원본 GPS가 정상이어도 지도 매칭은 실패하거나 경로 밖 거리값을 전달할 수 있다.
  guide.gpsMatched.valid = NO;
  route.remaining = 9600;
  setGuide(); [controller refreshTrafficBar];
  check(!activeBar.positionAvailable && activeBar.states == profile && [activeBar positionY] == halfway,
        @"invalid matched GPS cannot snap to the start with a usable raw fix");
  guide.gpsMatched.valid = YES;
  route.remaining = 9601;
  setGuide(); [controller refreshTrafficBar];
  check(!activeBar.positionAvailable && activeBar.states == profile && [activeBar positionY] == halfway,
        @"distance beyond the primary route holds verified progress");
  route.remaining = 0;
  setGuide(); [controller refreshTrafficBar];
  check(!activeBar.positionAvailable && activeBar.states == profile && [activeBar positionY] == halfway,
        @"unverified zero distance keeps the route until arrival is reported");
  route.remaining = 5760;
  setGuide(); [controller refreshTrafficBar];
  check([activeBar positionY] == halfway,
        @"a backward match preserves last verified progress on the same route");

  TrafficRouteProbe *replacement = [TrafficRouteProbe new]; replacement.remaining = 1200;
  CGFloat beforeReplacement = [activeBar positionY];
  [controller guidance:(KNGuidance *)guidance didUpdateRoutes:@[(KNRoute *)replacement] multiRouteInfo:nil];
  [controller refreshTrafficBar];
  check(!activeBar.hidden && [activeBar positionY] == beforeReplacement && !activeBar.positionAvailable,
        @"new primary payload holds the last position while the SDK getter catches up");
  guidance.routesOnGuide = @[replacement];
  setGuide(); [controller refreshTrafficBar];
  check(!activeBar.hidden && [activeBar positionY] == beforeReplacement && !activeBar.positionAvailable,
        @"new route waits for its own match without dropping the marker to the start");
  check(TrafficMarkerRGB(activeBar) == 0x22C55E, @"new route waiting for its first match retains the drawn marker");
  [controller guidanceRouteChanged:(KNGuidance *)guidance fromRoute:(KNRoute *)route fromLocation:(KNLocation *)location
                             toRoute:(KNRoute *)replacement toLocation:(KNLocation *)location reason:0];
  [controller setValue:guide forKey:@"trafficLocationGuide"];
  [controller setValue:replacement forKey:@"trafficMatchedRoute"];
  [controller refreshTrafficBar];
  check(!activeBar.hidden && activeBar.positionAvailable && [activeBar positionY] > halfway,
        @"new route uses its own progress");
  CGFloat beforeConfirmedChange = [activeBar positionY];
  [controller guidanceRouteChanged:(KNGuidance *)guidance fromRoute:(KNRoute *)replacement fromLocation:(KNLocation *)location
                             toRoute:(KNRoute *)route toLocation:(KNLocation *)location reason:0];
  [controller refreshTrafficBar];
  check(!activeBar.hidden && [activeBar positionY] == beforeConfirmedChange && !activeBar.positionAvailable,
        @"confirmed reroute holds the old marker until a matched position arrives");
  guidance.routesOnGuide = @[route];
  route.origin = nil;
  route.originRemaining = 0;
  route.remaining = 4800;
  route.totalOverride = 0;
  setGuide(); [controller refreshTrafficBar];
  NSUInteger readsBeforeLoss = location.reads;
  guide.gpsOrigin.timestamp = [NSDate dateWithTimeIntervalSinceNow:-11]; [controller refreshTrafficBar];
  check(!activeBar.hidden && activeBar.states.count == 48 && !activeBar.positionAvailable,
        @"stale GPS keeps the same route profile");
  guide.gpsOrigin.timestamp = staleSoon;
  guide.gpsOrigin.posTrust = NO;
  setGuide(); [controller refreshTrafficBar];
  check(!activeBar.hidden && activeBar.states.count == 48 && !activeBar.positionAvailable,
        @"untrusted GPS keeps the last verified traffic");
  check(TrafficMarkerRGB(activeBar) == 0x22C55E, @"vehicle-on color survives an untrusted route position");
  guide.gpsOrigin.posTrust = YES;
  guide.locationForPrimaryRoute = nil;
  setGuide(); [controller refreshTrafficBar];
  check(!activeBar.positionAvailable && TrafficMarkerRGB(activeBar) == 0x22C55E &&
        [activeBar.accessibilityValue containsString:@"경로 위치 확인 중"],
        @"vehicle-on color survives losing the primary route match");
  guide.locationForPrimaryRoute = (KNLocation *)location;
  check(location.reads == readsBeforeLoss, @"unavailable GPS never resamples road conditions");
  setGuide(); [controller refreshTrafficBar];
  check(activeBar.positionAvailable && location.reads == readsBeforeLoss + 48, @"recovered GPS immediately samples the route");
  guidance.routesOnGuide = @[[TrafficRouteProbe new]];
  setGuide(); [controller refreshTrafficBar];
  check(!activeBar.hidden && activeBar.states.count && !activeBar.positionAvailable,
        @"old matched location cannot sample replacement route or make the strip disappear");
  guidance.routesOnGuide = @[route];
  setGuide(); [controller refreshTrafficBar];
  [controller setValue:NSDate.date forKey:@"currentLocationGPSAt"];
  [controller setValue:NSDate.date forKey:@"currentLocationAt"];
  [controller updateBottomPanel];
  NSTimer *expiry = [controller valueForKey:@"currentLocationExpiryTimer"];
  check(expiry && expiry.fireDate.timeIntervalSinceNow <= 1.1, @"traffic expiry scheduled even when system footer GPS is newer");
  guide.gpsOrigin.timestamp = [NSDate dateWithTimeIntervalSinceNow:-11];
  [expiry fire];
  check(!activeBar.hidden && activeBar.states.count == 48 && !activeBar.positionAvailable,
        @"scheduled expiry preserves traffic without next SDK location callback");
  check(TrafficMarkerRGB(activeBar) == 0x22C55E, @"route expiry alone cannot override a still-green vehicle");
  guide.gpsOrigin.timestamp = NSDate.date;
  setGuide(); [controller refreshTrafficBar];
  CGFloat beforeInactive = [activeBar positionY];
  [controller pauseForInactive];
  check(activeBar.hidden && activeBar.states.count && [activeBar positionY] == beforeInactive &&
        ![controller valueForKey:@"trafficLocationGuide"], @"inactive hides the strip and preserves verified progress");
  [controller setValue:@YES forKey:@"preview"]; setGuide(); [controller refreshTrafficBar];
  check(activeBar.hidden && !activeBar.states.count, @"simulation excluded");
  [controller setValue:@NO forKey:@"preview"];
  setGuide(); [controller refreshTrafficBar];
  CGFloat beforeArrival = [activeBar positionY];
  [controller setValue:@"도착" forKey:@"arrivalMessage"]; setGuide(); [controller refreshTrafficBar];
  check(activeBar.hidden, @"arrival takes the rail down with the rest of the guidance");
  [controller setValue:nil forKey:@"arrivalMessage"]; setGuide(); [controller refreshTrafficBar];
  check(!activeBar.hidden && [activeBar positionY] == beforeArrival, @"restarted guidance brings the rail back");
  [controller setValue:@YES forKey:@"safetyScreenQuarantined"]; [controller refreshTrafficBar];
  check(!activeBar.hidden && [activeBar positionY] == beforeArrival, @"a suppressed safety screen does not remove the rail");
  [controller setValue:@NO forKey:@"safetyScreenQuarantined"];
  [controller setValue:nil forKey:@"arrivalMessage"];
  [KNSDKBridge setLocationUseAllowed:NO];
  setGuide(); [controller refreshTrafficBar];
  check(activeBar.hidden && !activeBar.states.count, @"consent suspension clears traffic");
  [KNSDKBridge setLocationUseAllowed:YES];
  route.origin = (KNLocation *)location;
  guide.gpsOrigin.valid = NO; guide.gpsOrigin.posTrust = NO; guide.gpsOrigin.timestamp = nil;
  guide.gpsMatched.valid = NO;
  map.userLocation.icon = vehicleImages[2];
  setGuide(); [controller refreshTrafficBar];
  check(!activeBar.hidden && activeBar.states.count == 48, @"stationary startup shows known route before first GPS fix");
  check([activeBar.accessibilityValue containsString:@"GPS"], @"route overview does not claim a live current position");
  check(!activeBar.positionAvailable && !activeBar.hasVerifiedPosition &&
        [activeBar positionY] == activeBar.bounds.size.height - 13 &&
        TrafficMarkerRGB(activeBar) == 0xA1A1AA, @"first GPS wait draws a gray marker at departure");
  SInt32 originalTraffic = location.encoded;
  [controller resetTrafficBar];
  NSArray *liveRoutes = guidance.routesOnGuide;
  KNGuideState liveState = guidance.guideState;
  guidance.guideState = KNGuideState_Init;
  guidance.routesOnGuide = @[];
  location.encoded = 1004;
  [controller setValue:route forKey:@"initialTrafficRoute"];
  [controller refreshTrafficBar];
  check([activeBar.states containsObject:@(KNTrafficState_Blue)] && !activeBar.positionAvailable &&
        TrafficMarkerRGB(activeBar) == 0xA1A1AA,
        @"entry shows calculated route traffic before guidance or GPS starts");
  guidance.guideState = liveState;
  guidance.routesOnGuide = liveRoutes;
  [controller refreshTrafficBar];
  check(![controller valueForKey:@"initialTrafficRoute"] && [activeBar.states containsObject:@(KNTrafficState_Blue)],
        @"active guidance supersedes the initial route without losing its colors");
  [controller resetTrafficBar];
  location.encoded = 500;
  [controller refreshTrafficBar];
  check(activeBar.states.count == 48 && activeBar.states.firstObject.intValue == KNTrafficState_Unknown,
        @"initial route traffic may be unavailable before GPS");
  location.encoded = 1004;
  NSUInteger readsBeforeRetry = location.reads;
  [controller refreshTrafficBar];
  check(location.reads == readsBeforeRetry, @"waiting for route traffic uses the sampling interval");
  [activeBar setValue:@(NSProcessInfo.processInfo.systemUptime - 11) forKey:@"sampledAt"];
  NSDate *lastFooterFix = [controller valueForKey:@"currentLocationGPSAt"];
  [controller setValue:nil forKey:@"currentLocationGPSAt"];
  [controller setValue:NSDate.date forKey:@"footerPositionRequestAt"];
  [controller refreshFooterPosition];
  [controller setValue:nil forKey:@"footerPositionRequestAt"];
  [controller setValue:lastFooterFix forKey:@"currentLocationGPSAt"];
  check([activeBar.states containsObject:@(KNTrafficState_Blue)] && !activeBar.positionAvailable &&
        TrafficMarkerRGB(activeBar) == 0xA1A1AA,
        @"position timer refreshes late traffic without waiting for a GPS callback");
  [activeBar setValue:@(NSProcessInfo.processInfo.systemUptime - 11) forKey:@"sampledAt"];
  location.encoded = 500;
  [controller refreshTrafficBar];
  check([activeBar.states containsObject:@(KNTrafficState_Blue)],
        @"verified departure traffic stays visible while GPS is pending");
  location.encoded = originalTraffic;
  [controller resetTrafficBar];
  route.totalOverride = route.remaining + 20; [controller refreshTrafficBar];
  check(!activeBar.hidden && !activeBar.states.count && !activeBar.positionAvailable,
        @"first main road inside route still shows the neutral rail without claiming a position");
  check(TrafficMarkerRGB(activeBar) == 0xA1A1AA, @"neutral rail also draws the waiting marker");
  [controller setValue:@YES forKey:@"mapDetached"]; [controller refreshTrafficBar];
  check((activeBar.hidden || activeBar.alpha == 0) && !activeBar.isAccessibilityElement, @"map pan hides rail before the first fix");
  [controller setValue:@NO forKey:@"mapDetached"]; [controller refreshTrafficBar];
  check(!activeBar.hidden && TrafficMarkerRGB(activeBar) == 0xA1A1AA, @"map recenter restores the waiting marker before the first fix");
  route.totalOverride = 0; [controller refreshTrafficBar];
  check(!activeBar.hidden && !activeBar.positionAvailable, @"verified route origin restores waiting overview");
  TrafficLocationProbe *departure = [TrafficLocationProbe new];
  departure.encoded = 1004;
  route.totalOverride = 44100;
  route.originRemaining = 43794;
  route.departureDirection = (KNLocation *)departure;
  [controller resetTrafficBar];
  [controller refreshTrafficBar];
  check(activeBar.states.count == 48 && [activeBar.states containsObject:@(KNTrafficState_Blue)] &&
        !activeBar.positionAvailable && TrafficMarkerRGB(activeBar) == 0xA1A1AA,
        @"departure direction supplies traffic when the first main road starts 306m later");
  route.departureDirection = nil;
  route.totalOverride = 0;
  route.originRemaining = 0;
  [controller resetTrafficBar];
  [controller refreshTrafficBar];
  guide.gpsOrigin.valid = YES; guide.gpsOrigin.posTrust = YES; guide.gpsOrigin.timestamp = NSDate.date;
  map.userLocation.icon = nil;
  setGuide(); [controller refreshTrafficBar];
  check(!activeBar.vehicleGPSValid, @"unavailable vehicle image falls back to SDK matched GPS, not raw GPS");
  guide.gpsMatched.valid = YES;
  setGuide(); [controller refreshTrafficBar];
  check(TrafficMarkerRGB(activeBar) == 0x22C55E, @"matched GPS reacquisition restores green before image is readable");
  check(!activeBar.hidden && activeBar.positionAvailable && activeBar.hasVerifiedPosition && ![activeBar.accessibilityValue containsString:@"GPS"],
        @"trusted fix transitions to live remaining profile");
  map.userLocation.icon = vehicleImages[2];
  guide.gpsOrigin.timestamp = [NSDate dateWithTimeIntervalSinceNow:-11]; [controller refreshTrafficBar];
  check(!activeBar.hidden && !activeBar.positionAvailable && ![controller valueForKey:@"trafficLocationGuide"],
        @"expired position is released while known whole route remains visible");
  check(TrafficMarkerRGB(activeBar) == 0xA1A1AA, @"GPS loss changes the drawn marker to gray");
  [KNSDKBridge setLocationUseAllowed:NO]; [controller refreshTrafficBar];
  check(activeBar.hidden && !activeBar.states.count, @"location suspension still removes route overview");
  [KNSDKBridge setLocationUseAllowed:YES];
  CheckLaneRules(check);
  CheckRepeatedNotice(window, check);
  CheckTrafficGate(window, check);
  CheckLaneVisibility(window, check);
  CheckManeuverRecovery(window, check);
  [KNSDKBridge setLocationUseAllowed:allowed];
  [controller willMoveToParentViewController:nil]; [controller.view removeFromSuperview]; [controller removeFromParentViewController];

  UIView *preview = [[UIView alloc] initWithFrame:CGRectMake(0, 0, 240, 304)];
  preview.backgroundColor = UIColor.systemGray5Color;
  UIView *darkMap = [[UIView alloc] initWithFrame:CGRectMake(120, 0, 120, 304)];
  darkMap.backgroundColor = [UIColor colorWithWhite:0.15 alpha:1];
  [preview addSubview:darkMap];
  location.previewProfile = YES;
  for (NSUInteger i = 0; i < 2; i++) {
    KNNaviTrafficBar *sample = [[KNNaviTrafficBar alloc] initWithFrame:KNNaviTrafficBarDrawingFrame(CGRectMake(56 + 96 * i, 32, 24, 240))];
    sample.mapDarkMode = i != 0;
    sample.vehicleGPSValid = YES;
    [sample updateFromLocation:(KNLocation *)location remainingDistance:4800 totalDistance:i ? 9600 : 4800 time:100];
    sample.hidden = NO;
    [preview addSubview:sample];
  }
  [window.rootViewController.view addSubview:preview];
  [preview layoutIfNeeded];
  UIGraphicsImageRenderer *renderer = [[UIGraphicsImageRenderer alloc] initWithSize:preview.bounds.size];
  UIImage *image = [renderer imageWithActions:^(UIGraphicsImageRendererContext *context) { [preview.layer renderInContext:context.CGContext]; }];
  NSString *file = [NSSearchPathForDirectoriesInDomains(NSDocumentDirectory, NSUserDomainMask, YES).firstObject stringByAppendingPathComponent:@"traffic-bar.png"];
  [UIImagePNGRepresentation(image) writeToFile:file atomically:YES];
  [preview removeFromSuperview];
  [UIView setAnimationsEnabled:animationsEnabled];
  return failures;
}
