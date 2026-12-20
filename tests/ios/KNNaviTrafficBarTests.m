#import "KNNaviTrafficBar.h"
#import "KNNaviTheme.h"
#import <KNSDK/KNMapRouteThemeDef.h>
#import <limits.h>
#import "KNSDKBridge.h"

@interface KNNaviTrafficBar (Tests)
- (CGFloat)positionY;
@end

@interface KNNaviViewController : UIViewController
- (void)refreshTrafficBar;
- (void)refreshFooterPosition;
- (void)resetTrafficBar;
- (void)pauseForInactive;
- (void)updateBottomPanel;
- (BOOL)canShowLane;
- (void)guidance:(KNGuidance *)guidance didUpdateLocation:(KNGuide_Location *)guide;
- (void)guidance:(KNGuidance *)guidance didUpdateRouteGuide:(KNGuide_Route *)guide;
- (void)naviViewDidUpdateUseDarkMode:(BOOL)darkMode;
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
@end
@interface TrafficGPSProbe : NSObject
@property(nonatomic) BOOL valid;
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
@property(nonatomic) SInt32 remainDist;
@property(nonatomic) SInt32 remainTime;
@end
@implementation TrafficTripProbe @end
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
@property(nonatomic, strong) KNLocation *laneEnd;
@property(nonatomic) SInt32 laneEndRemaining;
@end
@implementation TrafficRouteProbe
- (SInt32)remainDistFromLocation:(KNLocation *)location {
  if (self.laneEnd && location == self.laneEnd) return self.laneEndRemaining;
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
@end
@implementation TrafficGuidanceProbe @end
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

static void CheckLaneDuringTrafficCorrection(UIWindow *window, void (^check)(BOOL, NSString *)) {
  LaneControllerProbe *controller = [LaneControllerProbe new];
  [window.rootViewController addChildViewController:controller];
  [window.rootViewController.view addSubview:controller.view];
  [controller didMoveToParentViewController:window.rootViewController];
  KNNaviTrafficBar *bar = [[KNNaviTrafficBar alloc] initWithFrame:CGRectMake(0, 0, 24, 200)];
  [controller.view addSubview:bar];
  [controller setValue:bar forKey:@"trafficBar"];

  TrafficRouteProbe *route = [TrafficRouteProbe new];
  route.remaining = 160;
  route.totalOverride = 1200;
  route.laneEnd = (KNLocation *)[TrafficLocationProbe new];
  route.laneEndRemaining = 110;
  TrafficGuidanceProbe *guidance = [TrafficGuidanceProbe new];
  guidance.routesOnGuide = @[route];
  guidance.guideState = KNGuideState_OnRouteGuide;
  [controller setValue:guidance forKey:@"guidance"];

  TrafficRouteGuideProbe *turn = [TrafficRouteGuideProbe new];
  turn.curDirection = [TrafficDirectionProbe new];
  turn.curDirection.location = route.laneEnd;
  turn.curDirection.rgCode = KNRGCode_LeftTurn;
  turn.lane = [TrafficLaneProbe new];
  turn.lane.location = route.laneEnd;
  KNLane_LaneInfo *recommended = [KNLane_LaneInfo new];
  [recommended setValue:@2 forKey:@"turnType"];
  [recommended setValue:@1 forKey:@"suggest"];
  turn.lane.laneInfos = @[recommended];
  [controller guidance:(KNGuidance *)guidance didUpdateRouteGuide:(KNGuide_Route *)turn];

  TrafficGuideProbe *position = [TrafficGuideProbe new];
  position.gpsOrigin = [TrafficGPSProbe new];
  position.gpsOrigin.valid = YES;
  position.gpsOrigin.posTrust = YES;
  position.gpsOrigin.timestamp = [NSDate dateWithTimeIntervalSinceNow:-1];
  position.gpsMatched = [TrafficGPSProbe new];
  position.gpsMatched.valid = YES;
  position.locationForPrimaryRoute = (KNLocation *)[TrafficLocationProbe new];
  [controller guidance:(KNGuidance *)guidance didUpdateLocation:(KNGuide_Location *)position];
  check(bar.positionAvailable && [controller canShowLane], @"a fresh route match shows the lane before correction");
  CGFloat verified = [bar positionY];

  // 같은 교차로로 접근하는 GPS가 위치를 2m 뒤로 보정해도 차선 자체는 유효하다.
  route.remaining += 2;
  position.gpsOrigin.timestamp = NSDate.date;
  [controller guidance:(KNGuidance *)guidance didUpdateLocation:(KNGuide_Location *)position];
  check(!bar.positionAvailable && [bar positionY] == verified, @"the traffic track keeps its last verified progress");
  check([controller canShowLane], @"a verified lane survives a backward traffic progress correction");

  // 차선 고유 검증은 새로 도착한 위치와 현재 회전 지점을 계속 확인한다.
  position.gpsMatched.valid = NO;
  [controller guidance:(KNGuidance *)guidance didUpdateLocation:(KNGuide_Location *)position];
  check(![controller canShowLane], @"a failed route match hides the lane");
  position.gpsMatched.valid = YES;
  position.gpsOrigin.timestamp = [NSDate dateWithTimeIntervalSinceNow:-4];
  [controller guidance:(KNGuidance *)guidance didUpdateLocation:(KNGuide_Location *)position];
  check(![controller canShowLane], @"an expired lane GPS sample remains hidden");
  position.gpsOrigin.timestamp = NSDate.date;
  position.gpsOrigin.posTrust = NO;
  [controller guidance:(KNGuidance *)guidance didUpdateLocation:(KNGuide_Location *)position];
  check(![controller canShowLane], @"untrusted raw GPS stays hidden even when mapped to the route");
  position.gpsOrigin.posTrust = YES;
  [controller guidance:(KNGuidance *)guidance didUpdateLocation:(KNGuide_Location *)position];
  check([controller canShowLane], @"a new matched sample restores lane eligibility");
  for (NSNumber *code in @[@(KNRGCode_UnderPath), @(KNRGCode_RightOverPathSide)]) {
    turn.curDirection.rgCode = code.intValue;
    [recommended setValue:@8 forKey:@"turnType"];
    [controller guidance:(KNGuidance *)guidance didUpdateRouteGuide:(KNGuide_Route *)turn];
    check([controller canShowLane], @"a verified SDK recommendation is allowed for an underpass or elevated side road");
  }
  [recommended setValue:@1 forKey:@"busType"];
  check(![controller canShowLane], @"a recommendation for a bus lane is still rejected");
  [recommended setValue:@0 forKey:@"busType"];
  turn.curDirection.rgCode = KNRGCode_LeftTurn;
  check(![controller canShowLane], @"a straight-only recommendation is not shown for a left turn");
  [recommended setValue:@2 forKey:@"turnType"];
  turn.lane.laneInfos = @[];
  check(![controller canShowLane], @"the app does not invent missing SDK lanes");
  turn.lane.laneInfos = @[recommended];
  turn.curDirection.location = (KNLocation *)[TrafficLocationProbe new];
  [controller guidance:(KNGuidance *)guidance didUpdateRouteGuide:(KNGuide_Route *)turn];
  check(![controller canShowLane], @"the lane and active turn must still end at the same route point");
  [controller pauseForInactive];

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
  check(!activeBar.hidden && activeBar.states.count && [activeBar positionY] == beforeArrival && !activeBar.positionAvailable,
        @"arrival waiting keeps the last position visible");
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
  CheckLaneDuringTrafficCorrection(window, check);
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
