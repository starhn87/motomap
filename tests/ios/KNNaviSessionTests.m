#import <UIKit/UIKit.h>
#import <KNSDK/KNSDK.h>
#import <KNSDK/KNNaviView.h>
#import <AVFoundation/AVFoundation.h>
#import <objc/runtime.h>
#import <objc/message.h>
#import "KNNaviArrivalRecovery.h"
#import "KNNaviArrivalPrompt.h"
#import "KNNaviPresenter.h"
#import "KNSDKBridge.h"
#import "KNNaviRouteView.h"
#import "KNNaviHazardSheet.h"
#import <KNSDK/KNComponentView.h>

// 실제 presenter 콜백을 실행한다. GPS·SDK 경로 탐색은 요청하지 않는다.
@interface KNNaviViewController : UIViewController
@property(nonatomic, strong) KNNaviView *naviView;
- (void)guidanceGuideEnded:(KNGuidance *)guidance;
- (void)guidanceGuideStarted:(KNGuidance *)guidance;
- (void)guidance:(KNGuidance *)guidance routeUnchangedWithError:(KNError *)error;
@property(nonatomic, copy) void (^onResumeError)(NSError *);
- (void)naviViewScreenState:(KNNaviViewState)state;
- (void)setBottomMenuVisible:(BOOL)visible;
- (void)updateBottomPanel;
- (void)updateCurrentLocationWithGuide:(KNGuide_Location *)guide;
- (void)guidance:(KNGuidance *)guidance didUpdateLocation:(KNGuide_Location *)guide;
- (void)refreshCurrentRoute;
- (void)installBottomPanel;
- (void)startObservingBottomView;
- (void)showArrivalUIWithMessage:(NSString *)message;
- (void)finish;
@property(nonatomic, strong) id gasLayer;
- (BOOL)hasCurrentRegion;
- (BOOL)canRefreshFooterPosition;
- (void)refreshFooterPosition;
- (void)pauseFooterPosition;
- (void)pauseForInactive;
- (void)retryArrivalRoute;
- (void)arrivalReturnFailedForGeneration:(NSUInteger)generation;
- (void)requestFooterPosition:(void (^)(CLLocation *))completion;
- (void)requestManualPosition:(void (^)(CLLocation *))completion;
- (void)lookupRegionAt:(IntPoint)point completion:(void (^)(NSString *))completion;
- (KNGPSData *)latestRecoveryGPS;
- (BOOL)usableRecoveryGPS:(KNGPSData *)gps;
- (BOOL)usableManualRerouteGPS:(KNGPSData *)gps;
- (KNGPSData *)latestManualRerouteGPS;
- (BOOL)guidance:(KNGuidance *)guidance shouldPlayVoiceGuide:(KNGuide_Voice *)voice replaceSndData:(NSData **)data;
@end
@interface KNNaviPresenter (PreviewTest)
+ (void)openGuidePreviewForController:(KNNaviViewController *)vc gps:(KNGPSData *)gps completion:(void (^)(NSDictionary *, NSString *))completion;
+ (void)openGuidePreviewForController:(KNNaviViewController *)vc gps:(KNGPSData *)gps
                   awaitPresentation:(BOOL)awaitPresentation completion:(void (^)(NSDictionary *, NSString *))completion;
@end
@interface KNNaviView (MapStateTest)
- (void)naviMapView:(KNNaviMapView *)map mapState:(MapState)state;
@end
@interface KNNaviRouteView (TrackingTest)
+ (BOOL)isSDKMapStateBoundaryCompatible;
@end
@interface RuntimeModeProbe : KNNaviRouteView @end
@implementation RuntimeModeProbe
- (void)accessibilityWithType:(NSInteger)type view:(UIView *)view {}
@end
@interface NextTurnProbe : UIView
@property(nonatomic, getter=isNight) BOOL night;
@end
@implementation NextTurnProbe
@end
@interface SessionViewProbe : UIView
@property(nonatomic, copy) void (^applyDestination)(KNTrip *);
@property(nonatomic) NSUInteger safetyTransitions;
@property(nonatomic, strong) UIView *curDirView;
@property(nonatomic, strong) UIView *nextDirView;
@property(nonatomic, strong) UIView *bottomView;
@property(nonatomic, strong) UIView *menuView;
@property(nonatomic, strong) UIView *mapView;
@property(nonatomic) BOOL guidanceHidden;
@property(nonatomic, strong) KNGuide_Safety *safetyGuide;
@property(nonatomic, copy) NSArray *aroundSafeties;
@property(nonatomic) NSUInteger roadSignClears;
@end
@implementation SessionViewProbe
- (void)clearRoadSigns { self.roadSignClears++; }
- (void)guidance:(id)guidance didUpdateSafetyGuide:(KNGuide_Safety *)guide { self.safetyGuide = guide; }
- (void)guidance:(id)guidance didUpdateAroundSafeties:(NSArray *)safeties { self.aroundSafeties = safeties; }
- (void)setGuidanceHidden:(BOOL)hidden {
  _guidanceHidden = hidden;
  self.curDirView.hidden = hidden; self.nextDirView.hidden = hidden;
}
- (void)guidanceGuideEnded:(id)guidance isShowDriveResultDialog:(BOOL)show { self.safetyTransitions++; }
- (void)trafficMode:(BOOL)enabled {}
- (void)guidanceGuideStarted:(id)guidance {}
- (void)guidance:(id)guidance didUpdateLocation:(id)guide {}
- (void)resumeRouteModeForPreview:(BOOL)preview {}
- (void)guidance:(KNGuidance *)guidance routeUnchangedWithError:(KNError *)error {}
- (void)guideNewDestinations:(KNTrip *)trip priority:(KNRoutePriority)priority avoidOptions:(SInt32)avoidOptions {
  if (self.applyDestination) self.applyDestination(trip);
}
@end
@interface MapActionProbe : NSObject
@property(nonatomic) NSUInteger calls;
- (void)recenter:(id)sender;
@end
@implementation MapActionProbe
- (void)recenter:(id)sender { self.calls++; }
@end

@interface VoiceProbe : NSObject
@property(nonatomic) KNVoiceCode voiceCode;
@end
@implementation VoiceProbe @end

@interface GPSProbe : NSObject
@property(nonatomic) BOOL valid;
@property(nonatomic) BOOL posTrust;
@property(nonatomic) DoublePoint pos;
@property(nonatomic, strong) NSDate *timestamp;
@end
@implementation GPSProbe @end
@interface LocationNameProbe : NSObject
@property(nonatomic, copy) NSString *roadName;
@property(nonatomic, copy) NSString *facilityName;
@end
@implementation LocationNameProbe @end
@interface LocationGuideProbe : NSObject
@property(nonatomic, strong) GPSProbe *gpsMatched;
@property(nonatomic, strong) GPSProbe *gpsOrigin;
@property(nonatomic, strong) LocationNameProbe *location;
@end
@implementation LocationGuideProbe @end

@interface PreviewTripProbe : NSObject
@property(nonatomic, strong) KNPOI *goal;
@property(nonatomic, strong) NSArray *vias;
@property(nonatomic, strong) NSArray *passedVias;
@property(nonatomic) SInt32 remainTime;
@property(nonatomic) SInt32 remainDist;
@property(nonatomic) SInt32 elapsedDist;
@property(nonatomic) SInt32 elapsedTime;
@end
@implementation PreviewTripProbe @end
@interface PreviewGuidanceProbe : NSObject
@property(nonatomic) KNGuideState guideState;
@property(nonatomic, copy) NSArray<KNRoute *> *routesOnGuide;
@property(nonatomic, strong) PreviewTripProbe *trip;
@property(nonatomic) NSUInteger refreshCalls;
@property(nonatomic, strong) LocationGuideProbe *locationGuide;
@end
@implementation PreviewGuidanceProbe
- (void)reRoute { self.refreshCalls++; }
@end

@interface BottomStateProbe : UIView
@property(nonatomic, copy) NSDictionary *state;
@property(nonatomic, copy) NSString *toast;
@end
@implementation BottomStateProbe
- (BOOL)failed { return NO; }
- (BOOL)lookupOpen { return NO; }
- (void)showToast:(NSString *)message { self.toast = message; }
- (BOOL)ready { return YES; }
- (void)updateState:(NSDictionary *)state { self.state = state; }
- (void)invalidate { self.state = nil; }
@end

@interface SessionControllerProbe : KNNaviViewController
@property(nonatomic) BOOL footerEnabled;
@property(nonatomic) NSUInteger footerCalls;
@property(nonatomic, copy) void (^footerCompletion)(CLLocation *);
@property(nonatomic) NSUInteger regionCalls;
@property(nonatomic, copy) void (^regionCompletion)(NSString *);
@end
@implementation SessionControllerProbe
- (instancetype)init { if ((self=[super init])) self.footerEnabled=YES; return self; }
- (BOOL)canRefreshFooterPosition { return self.footerEnabled && ![[self valueForKey:@"finished"] boolValue] && ![[self valueForKey:@"suspended"] boolValue] && [KNSDKBridge isLocationUseAllowed]; }
- (void)requestFooterPosition:(void (^)(CLLocation *))completion { self.footerCalls++; self.footerCompletion=completion; }
- (void)requestManualPosition:(void (^)(CLLocation *))completion { completion(nil); }
- (void)lookupRegionAt:(IntPoint)point completion:(void (^)(NSString *))completion { self.regionCalls++; self.regionCompletion = completion; }
- (void)viewDidLoad {}
- (void)viewDidAppear:(BOOL)animated {}
- (void)viewWillDisappear:(BOOL)animated {}
- (void)dismissViewControllerAnimated:(BOOL)animated completion:(void (^)(void))completion { if (completion) completion(); }
@end

@interface PreviewControllerProbe : SessionControllerProbe
@property(nonatomic, strong) UIViewController *previewPresenter;
@property(nonatomic) NSUInteger dismissals;
@end
@implementation PreviewControllerProbe
- (UIViewController *)presentingViewController { return self.previewPresenter; }
- (void)dismissViewControllerAnimated:(BOOL)animated completion:(void (^)(void))completion {
  self.dismissals++;
  if (completion) completion();
}
@end

@interface FallbackControllerProbe : SessionControllerProbe
@property(nonatomic) NSUInteger refreshCalls;
@end
@implementation FallbackControllerProbe
- (void)refreshCurrentRoute { self.refreshCalls++; }
@end

@interface ArrivalControllerProbe : SessionControllerProbe
@property(nonatomic) NSUInteger modalPresentations;
@property(nonatomic) NSUInteger finishCalls;
@end
@implementation ArrivalControllerProbe
- (void)presentViewController:(UIViewController *)controller animated:(BOOL)animated completion:(void (^)(void))completion {
  self.modalPresentations++;
  if (completion) completion();
}
- (void)finish { self.finishCalls++; [self setValue:@YES forKey:@"finished"]; }
@end

// 재안내의 실제 GPS 선택 경계만 대역으로 바꾸고 SDK 네트워크 요청은 하지 않는다.
@interface ResumeGPSManagerProbe : NSObject
@property(nonatomic, strong) GPSProbe *recentGpsData;
@property(nonatomic, strong) GPSProbe *lastValidGpsData;
@end
@implementation ResumeGPSManagerProbe @end
@interface ResumeSDKProbe : NSObject
@property(nonatomic, strong) ResumeGPSManagerProbe *sharedGpsManager;
@property(nonatomic) NSUInteger tripCalls;
@property(nonatomic) IntPoint origin;
@property(nonatomic, strong) KNTrip *preparedTrip;
@end
@implementation ResumeSDKProbe
- (IntPoint)convertWGS84ToKATECWithLongitude:(double)lng latitude:(double)lat { return (IntPoint){300000,400000}; }
- (DoublePoint)convertKATECToWGS84WithX:(SInt32)x y:(SInt32)y { return (DoublePoint){127,37.5}; }
- (void)makeTripWithStart:(KNPOI *)start goal:(KNPOI *)goal vias:(NSArray *)vias completion:(void (^)(KNError *, KNTrip *))completion {
  self.tripCalls++; self.origin = start.pos;
  completion(nil,self.preparedTrip);
}
@end

@interface ResumePreparedTripProbe : PreviewTripProbe
@property(nonatomic, strong) KNRouteConfiguration *routeConfig;
@property(nonatomic) NSUInteger routeRequests;
@property(nonatomic, copy) NSArray<KNRoute *> *routes;
@end
@implementation ResumePreparedTripProbe
- (void)routeWithPriority:(KNRoutePriority)priority avoidOptions:(SInt32)avoidOptions
               completion:(void (^)(KNError *, NSArray<KNRoute *> *))completion {
  self.routeRequests++;
  completion(nil,self.routes);
}
@end

void RunKNNaviResumeRouteTests(void (^completion)(int)) {
  BOOL previouslyAllowed=[KNSDKBridge isLocationUseAllowed];
  [KNSDKBridge setLocationUseAllowed:YES];

  ResumeSDKProbe *sdk=[ResumeSDKProbe new];
  sdk.sharedGpsManager=[ResumeGPSManagerProbe new];
  GPSProbe *fresh=[GPSProbe new];
  fresh.valid=YES;
  fresh.timestamp=NSDate.date;
  fresh.pos=DoublePointMake(300000,400000);
  sdk.sharedGpsManager.recentGpsData=fresh;

  SessionControllerProbe *controller=[SessionControllerProbe new];
  PreviewTripProbe *old=[PreviewTripProbe new];
  old.goal=[[KNPOI alloc] initWithName:@"기존 목적지" pos:IntPointMake(301000,400000)];
  PreviewGuidanceProbe *guidance=[PreviewGuidanceProbe new];
  guidance.trip=old;
  guidance.guideState=KNGuideState_OnRouteGuide;
  [controller setValue:old forKey:@"trip"];
  [controller setValue:guidance forKey:@"guidance"];
  SessionViewProbe *view=[SessionViewProbe new];
  controller.naviView=(id)view;
  ResumePreparedTripProbe *replacement=[ResumePreparedTripProbe new];
  replacement.goal=[[KNPOI alloc] initWithName:@"새 목적지" pos:IntPointMake(300000,400000)];
  replacement.routes=@[];
  sdk.preparedTrip=(id)replacement;

  Method shared=class_getClassMethod(KNSDK.class,@selector(sharedInstance));
  IMP original=method_getImplementation(shared);
  IMP mock=imp_implementationWithBlock(^id(id instance) { return sdk; });
  method_setImplementation(shared,mock);
  __block BOOL finished=NO;
  void (^finish)(int)=^(int failures) {
    if (finished) return;
    finished=YES;
    view.applyDestination=nil;
    [controller setValue:@YES forKey:@"finished"];
    controller.onResumeError=nil;
    method_setImplementation(shared,original);
    imp_removeBlock(mock);
    [KNSDKBridge setLocationUseAllowed:previouslyAllowed];
    completion(failures);
  };
  dispatch_after(dispatch_time(DISPATCH_TIME_NOW, 3*NSEC_PER_SEC),dispatch_get_main_queue(),^{
    if (!finished) { NSLog(@"FAIL destination preflight did not settle"); finish(1); }
  });
  view.applyDestination=^(KNTrip *trip) {
    NSLog(@"FAIL destination with no route reached the active guide");
    finish(1);
  };
  [KNNaviPresenter openGuidePreviewForController:controller gps:nil completion:^(NSDictionary *snapshot, NSString *message) {
    if (!snapshot || message) { finish(1); return; }
    NSInteger token=[snapshot[@"token"] integerValue];
    [KNNaviPresenter resumeGuide:token toLng:127 lat:37.5 name:@"새 목적지" vias:@[] priority:0
      completion:^(NSDictionary *result, NSError *error) {
        if (finished) return;
        if (result || ![error.domain isEqualToString:@"E_KNSDK_RESUME_TRIP_UNKNOWN"] ||
            replacement.routeRequests!=1 || [controller valueForKey:@"trip"]!=old ||
            [[controller valueForKey:@"changingDestination"] boolValue]) {
          NSLog(@"FAIL destination preflight rejected without preserving the old trip");
          finish(1);
          return;
        }
        replacement.routes=@[(id)[NSObject new]];
        view.applyDestination=^(KNTrip *trip) {
          if ([controller valueForKey:@"trip"]!=old || trip!=(id)replacement) {
            NSLog(@"FAIL destination changed before the SDK acknowledgement");
            finish(1);
            return;
          }
          // 이전 안내의 시작 신호가 새 경로 적용 요청 뒤에 도착할 수 있다.
          [controller guidanceGuideStarted:(id)guidance];
          if (finished || [controller valueForKey:@"trip"] != old ||
              ![[controller valueForKey:@"resumeCommitting"] boolValue]) {
            NSLog(@"FAIL old guidance start settled the destination change");
            finish(1);
            return;
          }
          guidance.trip=replacement;
          [controller guidanceGuideStarted:(id)guidance];
        };
        [KNNaviPresenter resumeGuide:token toLng:127 lat:37.5 name:@"새 목적지" vias:@[] priority:0
          completion:^(NSDictionary *retried, NSError *retryError) {
            BOOL valid=retried && !retryError && replacement.routeRequests==2 &&
                guidance.trip == replacement && [controller valueForKey:@"trip"] == replacement;
            if (!valid) NSLog(@"FAIL destination retry acknowledgement");
            finish(valid ? 0 : 1);
          }];
      }];
  }];
}

@interface KNNaviManualPositionRequest : NSObject
+ (BOOL)isUsableLocation:(CLLocation *)location;
@end

static ArrivalControllerProbe *MakeArrivalController(PreviewTripProbe *trip, PreviewGuidanceProbe *guide) {
  ArrivalControllerProbe *controller = [ArrivalControllerProbe new];
  SessionViewProbe *view = [SessionViewProbe new];
  view.curDirView = [UIView new]; view.nextDirView = [NextTurnProbe new];
  controller.naviView = (id)view;
  [controller setValue:trip forKey:@"trip"];
  [controller setValue:guide forKey:@"guidance"];
  [controller setValue:[BottomStateProbe new] forKey:@"bottomPanel"];
  [controller updateBottomPanel];
  return controller;
}

// 지도에 남은 경로선과 마커를 센다.
@interface ArrivalMapProbe : NSObject
@property(nonatomic, strong) NSMutableArray<KNMapMarker *> *markers;
@property(nonatomic) NSUInteger routeClears;
@property(nonatomic, strong) id userLocation;
@end
@implementation ArrivalMapProbe
- (NSArray *)getMarkers { return self.markers; }
- (void)removeMarker:(KNMapMarker *)marker { [self.markers removeObject:marker]; }
- (void)addMarker:(KNMapMarker *)marker { [self.markers addObject:marker]; }
- (void)removeRoutesAll { self.routeClears++; }
@end
@interface ArrivalMarkerProbe : NSObject
@property(nonatomic) FloatPoint coordinate;
@end
@implementation ArrivalMarkerProbe @end

// 좌표마다 다른 KATEC 값을 돌려주는 SDK 대역.
@interface AddressSDKProbe : ResumeSDKProbe @end
@implementation AddressSDKProbe
- (IntPoint)convertWGS84ToKATECWithLongitude:(double)lng latitude:(double)lat {
  return IntPointMake((SInt32)lround(lng * 1000), (SInt32)lround(lat * 1000));
}
@end

static NSString *ArrivalAddress(KNNaviViewController *controller) {
  UILabel *label = [[controller valueForKey:@"arrivalCard"] valueForKey:@"addressLabel"];
  return label.hidden ? @"" : label.text;
}

static int RunArrivalAddressTests(PreviewTripProbe *trip, PreviewGuidanceProbe *guide) {
  __block int failures = 0;
  void (^check)(BOOL, NSString *) = ^(BOOL ok, NSString *name) {
    if (!ok) { NSLog(@"FAIL arrival address: %@", name); failures++; }
  };
  AddressSDKProbe *sdk = [AddressSDKProbe new];
  Method shared = class_getClassMethod(KNSDK.class, @selector(sharedInstance));
  IMP original = method_getImplementation(shared);
  IMP mock = imp_implementationWithBlock(^id(id instance) { return sdk; });
  method_setImplementation(shared, mock);
  KNPOI *savedGoal = trip.goal;
  KNPOI *first = [[KNPOI alloc] initWithName:@"첫 목적지" pos:IntPointMake(127001, 37001)];
  KNPOI *second = [[KNPOI alloc] initWithName:@"둘째 목적지" pos:IntPointMake(127002, 37002)];
  trip.goal = first;
  [KNNaviPresenter setGoalAddress:@" 테스트로 1 " lng:127.001 lat:37.001];
  ArrivalControllerProbe *controller = MakeArrivalController(trip, guide);
  [controller guidanceGuideEnded:(id)guide];
  check([ArrivalAddress(controller) isEqualToString:@"테스트로 1"], @"same destination");
  NSString *(^panelAddress)(void) = ^NSString *{ return ((BottomStateProbe *)[controller valueForKey:@"bottomPanel"]).state[@"goalAddress"]; };
  BottomStateProbe *panel = [BottomStateProbe new];
  [controller setValue:panel forKey:@"bottomPanel"];
  [controller updateBottomPanel];
  check([panelAddress() isEqualToString:@"테스트로 1"] && [panel.state[@"arrived"] boolValue], @"panel address after arrival");
  // 새 안내(다시 안내·자동 복귀) 뒤에도 같은 목적지면 유지한다.
  [controller guidanceGuideStarted:(id)guide];
  [controller guidanceGuideEnded:(id)guide];
  check([ArrivalAddress(controller) isEqualToString:@"테스트로 1"], @"kept after a new guidance");
  trip.goal = second; [controller updateBottomPanel];
  check([ArrivalAddress(controller) isEqualToString:@""], @"another destination showed the old address");
  check(!panelAddress(), @"panel showed the previous destination address");
  // 주소를 받지 못한 목적지는 한 번만 찾고, 그사이 목적지가 바뀌면 버린다.
  NSUInteger calls = controller.regionCalls;
  void (^lookup)(NSString *) = controller.regionCompletion;
  [controller updateBottomPanel];
  check(calls == 1 && controller.regionCalls == 1, @"looked up the destination more than once");
  trip.goal = first; [controller updateBottomPanel];
  trip.goal = second;
  if (lookup) lookup(@"강남구 삼성1동");
  check([panelAddress() isEqualToString:@"강남구 삼성1동"] && [ArrivalAddress(controller) isEqualToString:@""], @"looked up address");
  KNPOI *third = [[KNPOI alloc] initWithName:@"셋째 목적지" pos:IntPointMake(127003, 37003)];
  trip.goal = third; [controller updateBottomPanel];
  if (lookup) lookup(@"강남구 삼성1동");
  check(!panelAddress() && controller.regionCalls == 2, @"a late lookup replaced the new destination");
  [KNNaviPresenter setGoalAddress:@"테스트로 3" lng:127.003 lat:37.003]; [controller updateBottomPanel];
  check([panelAddress() isEqualToString:@"테스트로 3"], @"an address that arrives late replaces the name");
  // 다음 안내 준비에서 빈 값이 오면 같은 목적지라도 숨긴다.
  for (NSString *empty in @[@"", @"  "]) {
    trip.goal = first;
    [KNNaviPresenter setGoalAddress:@"테스트로 1" lng:127.001 lat:37.001];
    [KNNaviPresenter setGoalAddress:empty lng:127.001 lat:37.001]; [controller updateBottomPanel];
    check([ArrivalAddress(controller) isEqualToString:@""], @"empty address");
  }
  [KNNaviPresenter setGoalAddress:nil lng:127.001 lat:37.001]; [controller updateBottomPanel];
  check([ArrivalAddress(controller) isEqualToString:@""], @"null address");
  trip.goal = savedGoal;
  method_setImplementation(shared, original); imp_removeBlock(mock);
  return failures;
}

// 도착하면 지난 경로선과 주의 표지를 지우고 도착 핀만 남긴다. X는 핀까지 치우고 새 안내에서 되돌린다.
extern NSArray<KNPOI *> *KNNaviTripRemainingVias(KNTrip *trip);
// SDK는 지난 경유지를 vias에서 빼 passedVias로 옮긴다. 편집 목록과 개수가 이를 다시 빼지 않아야 한다.
static int RunRemainingViaTests(void) {
  __block int failures = 0;
  KNPOI *goal = [[KNPOI alloc] initWithName:@"목적지" x:300000 y:400000];
  KNPOI *(^via)(SInt32) = ^(SInt32 x) { return [[KNPOI alloc] initWithName:@"경유지" x:x y:400000]; };
  void (^check)(NSString *, NSArray *, NSUInteger) = ^(NSString *name, NSArray *vias, NSUInteger passed) {
    PreviewTripProbe *trip = [PreviewTripProbe new]; trip.goal = goal;
    trip.passedVias = [vias subarrayWithRange:NSMakeRange(0, passed)];
    trip.vias = [vias subarrayWithRange:NSMakeRange(passed, vias.count - passed)];
    PreviewGuidanceProbe *guidance = [PreviewGuidanceProbe new]; guidance.trip = trip;
    SessionControllerProbe *controller = [SessionControllerProbe new];
    [controller setValue:trip forKey:@"trip"]; [controller setValue:guidance forKey:@"guidance"];
    __block NSDictionary *opened = nil;
    [KNNaviPresenter openGuidePreviewForController:controller gps:nil completion:^(NSDictionary *snapshot, NSString *error) { opened = snapshot; }];
    NSMutableArray *expected = [NSMutableArray new];
    for (KNPOI *poi in trip.vias) {
      DoublePoint point = [[KNSDK sharedInstance] convertKATECToWGS84WithX:poi.pos.x y:poi.pos.y];
      [expected addObject:@(point.x)];
    }
    if (KNNaviTripRemainingVias((KNTrip *)trip).count != vias.count - passed ||
        ![[opened[@"vias"] valueForKey:@"longitude"] isEqual:expected] || [opened[@"passedVias"] count] != passed) {
      NSLog(@"FAIL remaining vias: %@ passed=%lu", name, (unsigned long)passed); failures++;
    }
    [controller setValue:@YES forKey:@"finished"];
  };
  NSArray *two = @[via(301000), via(302000)], *three = @[via(301000), via(302000), via(303000)];
  for (NSUInteger passed = 0; passed <= 2; passed++) { check(@"둘", two, passed); check(@"셋", three, passed); }
  // 같은 곳을 다시 들르는 경로에서 한 번 지나도 남은 방문은 유지한다.
  check(@"같은 곳 재방문", @[via(301000), via(302000), via(301000)], 1);
  return failures;
}

// 경유지 핀만 앱이 받고 SDK 처리기에는 넘기지 않는다. 나머지 마커와 콜백은 그대로 간다(NAV-214).
@interface ViaMarkerProbe : NSObject
@property(nonatomic) FloatPoint coordinate;
@property(nonatomic) NSInteger priority;
@end
@implementation ViaMarkerProbe @end
@interface SDKMarkerListenerProbe : NSObject
@property(nonatomic, strong) NSMutableArray<NSString *> *calls;
@end
@implementation SDKMarkerListenerProbe
- (void)mapView:(id)map onSingleTappedWithMarker:(id)marker { [self.calls addObject:@"single"]; }
- (void)mapView:(id)map onDoubleTappedWithMarker:(id)marker { [self.calls addObject:@"double"]; }
- (void)mapView:(id)map onLongPressedWithMarker:(id)marker { [self.calls addObject:@"long"]; }
- (void)mapView:(id)map onMarkerAnimationEnded:(id)marker { [self.calls addObject:@"ended"]; }
- (void)mapView:(id)map onCalloutBubbleSelected:(id)marker { [self.calls addObject:@"callout"]; }
@end
static int RunViaMarkerTests(void) {
  __block int failures = 0;
  void (^check)(BOOL, NSString *) = ^(BOOL ok, NSString *name) { if (!ok) { NSLog(@"FAIL via marker: %@", name); failures++; } };
  KNPOI *(^via)(NSString *, SInt32) = ^(NSString *name, SInt32 x) { return [[KNPOI alloc] initWithName:name x:x y:400000]; };
  PreviewTripProbe *trip = [PreviewTripProbe new]; trip.goal = via(@"목적지", 309000);
  trip.passedVias = @[via(@"경유지", 301000)]; trip.vias = @[via(@"경유지", 302000), via(@"시험 카페", 303000), via(@"", 304000)];
  PreviewGuidanceProbe *guidance = [PreviewGuidanceProbe new]; guidance.trip = trip;
  SessionControllerProbe *controller = [SessionControllerProbe new];
  [controller setValue:trip forKey:@"trip"]; [controller setValue:guidance forKey:@"guidance"];
  SDKMarkerListenerProbe *sdk = [SDKMarkerListenerProbe new]; sdk.calls = [NSMutableArray new];
  [controller setValue:sdk forKey:@"sdkMarkerListener"];
  NSMutableArray<NSDictionary *> *taps = [NSMutableArray new];
  [controller setValue:^(NSDictionary *point) { [taps addObject:point]; } forKey:@"onViaTap"];
  void (^tap)(float, NSInteger) = ^(float x, NSInteger priority) {
    ViaMarkerProbe *marker = [ViaMarkerProbe new]; marker.coordinate = FloatPointMake(x, 400000); marker.priority = priority;
    [(id)controller mapView:(id)NSNull.null onSingleTappedWithMarker:(id)marker];
  };
  tap(302000, 504); tap(303000, 504); tap(304000, 503);
  check([[taps valueForKey:@"name"] isEqual:@[@"경유지 1", @"시험 카페", @"경유지 3"]], @"남은 순서의 이름");
  DoublePoint second = [[KNSDK sharedInstance] convertKATECToWGS84WithX:303000 y:400000];
  check([taps[1][@"longitude"] doubleValue] == second.x && [taps[1][@"latitude"] doubleValue] == second.y, @"미리보기와 같은 좌표");
  tap(301000, 504);
  check(taps.count == 3 && sdk.calls.count == 0, @"지난 경유지는 앱도 SDK도 열지 않음");
  controller.footerEnabled = NO; tap(302000, 504); controller.footerEnabled = YES;
  [controller setValue:@YES forKey:@"changingDestination"]; tap(302000, 504); [controller setValue:@NO forKey:@"changingDestination"];
  check(taps.count == 3 && sdk.calls.count == 0, @"장소 시트와 같은 조건에서 무시");
  tap(302000, 700); // 경유지와 같은 자리의 다른 마커
  ViaMarkerProbe *marker = [ViaMarkerProbe new]; marker.priority = 504;
  [(id)controller mapView:(id)NSNull.null onDoubleTappedWithMarker:(id)marker];
  [(id)controller mapView:(id)NSNull.null onLongPressedWithMarker:(id)marker];
  [(id)controller mapView:(id)NSNull.null onMarkerAnimationEnded:(id)marker];
  [(id)controller mapView:(id)NSNull.null onCalloutBubbleSelected:(id)marker];
  check(taps.count == 3 && [sdk.calls isEqual:@[@"single", @"double", @"long", @"ended", @"callout"]], @"나머지는 원래 처리기로");
  __block NSInteger answer = 99, answers = 0;
  [KNNaviPresenter showViaOptionsWithTitle:@"시험" completion:^(NSInteger picked) { answer = picked; answers++; }];
  check(answer == -1 && answers == 1, @"안내가 없으면 한 번 취소로 답함");
  [controller setValue:@YES forKey:@"finished"];
  return failures;
}

static int RunArrivalMapTests(PreviewTripProbe *trip, PreviewGuidanceProbe *guide) {
  __block int failures = 0;
  void (^check)(BOOL, NSString *) = ^(BOOL ok, NSString *name) {
    if (!ok) { NSLog(@"FAIL arrival map: %@", name); failures++; }
  };
  ArrivalMarkerProbe *pin = [ArrivalMarkerProbe new], *sign = [ArrivalMarkerProbe new], *near = [ArrivalMarkerProbe new];
  pin.coordinate = FloatPointMake(trip.goal.pos.x + 2, trip.goal.pos.y);
  sign.coordinate = FloatPointMake(trip.goal.pos.x + 200, trip.goal.pos.y);
  near.coordinate = FloatPointMake(trip.goal.pos.x + 20, trip.goal.pos.y); // 목적지 바로 옆의 표지
  ArrivalMapProbe *map = [ArrivalMapProbe new];
  map.markers = [@[(id)sign, (id)near, (id)pin] mutableCopy];
  ArrivalControllerProbe *controller = MakeArrivalController(trip, guide);
  [controller setValue:map forKey:@"poiListenerMap"];
  [controller guidanceGuideEnded:(id)guide];
  check(map.routeClears > 0 && [map.markers isEqual:@[(id)pin]], @"old route or sign stayed");
  ((KNNaviArrivalPrompt *)[controller valueForKey:@"arrivalCard"]).onClose();
  check(!map.markers.count, @"close kept the pin");
  NSUInteger clears = map.routeClears;
  [controller guidanceGuideStarted:(id)guide];
  check([map.markers containsObject:(id)pin] && map.routeClears == clears, @"new guidance lost the pin or its route");
  return failures;
}

// SDK가 실제로 만드는 표지 객체를 쓴다.
@interface KNGuide_Safety (Test)
- (instancetype)initWithSafeties:(NSArray *)safeties;
@end
@interface KNSafety (Test)
- (instancetype)initWithLocation:(id)location code:(KNSafetyCode)code safetyId:(SInt32)safetyId;
@end
@interface KNSafety_Camera (Test)
- (instancetype)initWithLocation:(id)location code:(KNSafetyCode)code safetyId:(SInt32)safetyId speedLimit:(SInt32)limit;
@end
@interface KNNaviViewController (SafetyTest)
- (void)guidance:(KNGuidance *)guidance didUpdateSafetyGuide:(KNGuide_Safety *)guide;
- (void)guidance:(KNGuidance *)guidance didUpdateAroundSafeties:(NSArray *)safeties;
@end

// 도착한 동안에는 과속 단속의 제한속도만 큰 표지와 지도 표지로 넘기고, 새 안내에서 모두 되돌린다.
static int RunArrivalSignTests(PreviewTripProbe *trip, PreviewGuidanceProbe *guide) {
  __block int failures = 0;
  void (^check)(BOOL, NSString *) = ^(BOOL ok, NSString *name) {
    if (!ok) { NSLog(@"FAIL arrival signs: %@", name); failures++; }
  };
  __block SInt32 nextId = 1;
  KNSafety *(^camera)(KNSafetyCode, SInt32) = ^KNSafety *(KNSafetyCode code, SInt32 limit) {
    return [[KNSafety_Camera alloc] initWithLocation:nil code:code safetyId:nextId++ speedLimit:limit];
  };
  NSMutableArray *speed = [NSMutableArray array], *all = [NSMutableArray array];
  // 81~106, 692~706 가운데 이름에 SpeedViolation이 들어가는 종류. Android의 이름 비교와 같다.
  for (NSNumber *code in @[@81, @82, @86, @89, @91, @92, @93, @96, @100, @102, @103, @105, @106,
                           @692, @693, @696, @705, @706]) [speed addObject:camera(code.intValue, 50)];
  [all addObject:[[KNSafety_Caution alloc] initWithLocation:nil code:KNSafetyCode_Hump safetyId:nextId++]];
  [all addObject:[[KNSafety_Caution alloc] initWithLocation:nil code:KNSafetyCode_ChildrenProtectionZone safetyId:nextId++]];
  for (NSNumber *code in @[@80, @83, @84, @85, @87, @88, @90, @94, @95, @97, @98, @99, @101, @104])
    [all addObject:camera(code.intValue, 50)]; // 주차 단속 등에도 제한속도가 붙어 온다
  [all addObject:camera(KNSafetyCode_SpeedViolationCamera, 0)];
  [all addObjectsFromArray:speed];
  KNGuide_Safety *raw = [[KNGuide_Safety alloc] initWithSafeties:all];
  check(raw.safetiesOnGuide.count == all.count, @"SDK guide fixture");
  for (NSNumber *synthetic in @[@NO, @YES]) {
    ArrivalControllerProbe *controller = MakeArrivalController(trip, guide);
    SessionViewProbe *view = (id)controller.naviView;
    void (^send)(void) = ^{
      [controller guidance:(id)guide didUpdateSafetyGuide:raw];
      [controller guidance:(id)guide didUpdateAroundSafeties:all];
    };
    send();
    check(view.safetyGuide == raw && [view.aroundSafeties isEqual:all], @"driving signs were filtered");
    check(view.roadSignClears == 0, @"road signs were cleared while driving");
    // nil 종료는 안전운행 화면을 막을 때 앱이 만든 것이다.
    [controller guidanceGuideEnded:synthetic.boolValue ? nil : (id)guide];
    check(view.safetyGuide && !view.safetyGuide.safetiesOnGuide.count && view.aroundSafeties && !view.aroundSafeties.count,
          @"old signs stayed at arrival");
    check(view.roadSignClears == 1, @"road signs stayed at arrival");
    send();
    check([view.safetyGuide.safetiesOnGuide isEqual:speed] && [view.aroundSafeties isEqual:speed], @"signs after arrival");
    ((KNNaviArrivalPrompt *)[controller valueForKey:@"arrivalCard"]).onClose();
    send();
    check([view.safetyGuide.safetiesOnGuide isEqual:speed] && [view.aroundSafeties isEqual:speed], @"signs after close");
    [controller guidanceGuideStarted:(id)guide];
    send();
    check(view.safetyGuide == raw && [view.aroundSafeties isEqual:all], @"new guidance did not restore signs");
    check(view.roadSignClears == 1, @"road signs were cleared after arrival");
  }
  return failures;
}

static NSString *ArrivalMessage(KNNaviViewController *controller) {
  UILabel *label = [[controller valueForKey:@"arrivalCard"] valueForKey:@"messageLabel"];
  return label.hidden ? @"" : label.text;
}

static BOOL ArrivalRetryEnabled(KNNaviViewController *controller) {
  return ((UIButton *)[[controller valueForKey:@"arrivalCard"] valueForKey:@"retryButton"]).enabled;
}

// 도착 카드의 표시·유지·닫힘·다시 안내를 실제 presenter 콜백으로 확인한다.
static int RunArrivalCardSessionTests(PreviewTripProbe *trip, PreviewGuidanceProbe *guide, GPSProbe *gps) {
  __block int failures = 0;
  void (^check)(BOOL, NSString *) = ^(BOOL ok, NSString *name) {
    if (!ok) { NSLog(@"FAIL arrival card: %@", name); failures++; }
  };
  guide.guideState = KNGuideState_OnSafetyGuide;
  trip.remainTime = 45; trip.remainDist = 120;
  trip.elapsedTime = 100; trip.elapsedDist = 1234;

  // 안전운행 화면 차단용 합성 종료는 도착이 아니다.
  ArrivalControllerProbe *controller = MakeArrivalController(trip, guide);
  BottomStateProbe *panel = [controller valueForKey:@"bottomPanel"];
  SessionViewProbe *view = (id)controller.naviView;
  __block NSUInteger events = 0;
  [controller setValue:[^(NSDictionary *event) { events++; } copy] forKey:@"onArrival"];
  gps.posTrust = YES; gps.timestamp = NSDate.date;
  [controller guidanceGuideEnded:nil];
  check([ArrivalMessage(controller) isEqualToString:@"목적지까지 다시 안내할 수 있어요"], @"synthetic end message");
  check(!events, @"synthetic end confirmed an arrival");

  // 실제 종료는 위치를 신뢰할 수 없거나 목적지에서 멀어도 바로 카드를 띄운다.
  gps.posTrust = NO;
  [controller guidanceGuideEnded:(id)guide];
  check([ArrivalMessage(controller) isEqualToString:@""], @"real end waited for trusted GPS");
  UILabel *driven = [[controller valueForKey:@"arrivalCard"] valueForKey:@"drivenLabel"];
  check([driven.accessibilityLabel isEqualToString:@"주행 거리 1.2km 주행 시간 2분"], @"recorded drive");
  // 도착하면 남은 거리·시간을 내리고 하단에 안내 종료를 둔다. 카드가 떠 있는 동안 바로가기는 숨긴다.
  check([panel.state[@"arrived"] boolValue] && [panel.state[@"shortcutsHidden"] boolValue] && !panel.state[@"status"] &&
      !panel.state[@"remainingDistance"] && !panel.state[@"remainingTime"], @"arrival panel state");
  check(view.guidanceHidden && view.curDirView.hidden && view.nextDirView.hidden, @"old guidance stayed visible");
  check(!controller.modalPresentations, @"arrival opened a modal");
  LocationGuideProbe *location = [LocationGuideProbe new]; location.gpsOrigin = gps;
  gps.posTrust = YES;
  [controller guidance:(id)guide didUpdateLocation:(id)location];
  check(!panel.state[@"remainingDistance"], @"trusted GPS brought the summary back");
  check(events == 1, @"arrival event count");

  [controller pauseForInactive];
  check(ArrivalMessage(controller) != nil, @"inactive app dropped the card");
  for (NSString *key in @[@"suspended", @"changingDestination", @"previewPresentationPending"]) {
    [controller setValue:@YES forKey:key]; [controller updateBottomPanel];
    check(![controller valueForKey:@"arrivalCard"], [key stringByAppendingString:@" kept the card"]);
    [controller setValue:@NO forKey:key]; [controller updateBottomPanel];
    check(ArrivalMessage(controller) != nil, [key stringByAppendingString:@" lost the card"]);
  }

  // 닫으면 같은 도착에서는 다시 띄우지 않고 목적지는 유지한다.
  ((KNNaviArrivalPrompt *)[controller valueForKey:@"arrivalCard"]).onClose();
  [controller guidanceGuideEnded:(id)guide]; [controller guidanceGuideEnded:nil];
  [controller guidance:(id)guide didUpdateLocation:(id)location];
  check(![controller valueForKey:@"arrivalCard"] && view.guidanceHidden, @"closed card came back");
  check([controller valueForKey:@"trip"] == trip && !controller.finishCalls && events == 1, @"close ended the destination");
  check([panel.state[@"arrived"] boolValue] && ![panel.state[@"shortcutsHidden"] boolValue], @"close did not leave the end button and shortcuts");
  // 닫은 뒤에는 목적지에서 멀어져도 스스로 다시 안내하지 않는다.
  NSUInteger requestBefore = [[controller valueForKey:@"routeRequestGeneration"] unsignedIntegerValue];
  DoublePoint arrivedAt = gps.pos;
  for (int step = 1; step <= 6; step++) {
    gps.pos = DoublePointMake(arrivedAt.x + 60 * step, arrivedAt.y); gps.timestamp = NSDate.date;
    [controller guidance:(id)guide didUpdateLocation:(id)location];
  }
  check([[controller valueForKey:@"routeRequestGeneration"] unsignedIntegerValue] == requestBefore &&
      ![[controller valueForKey:@"arrivalRecovery"] requesting], @"closed card still returned automatically");
  gps.pos = arrivedAt;
  // 새 안내가 시작되면 모두 되돌리고, 다음 도착에서는 다시 띄운다.
  [controller guidanceGuideStarted:(id)guide];
  check(!view.guidanceHidden && !view.curDirView.hidden && ![controller valueForKey:@"arrivalCard"], @"new guidance did not restore the turn views");
  [controller guidanceGuideEnded:(id)guide];
  check([controller valueForKey:@"arrivalCard"] != nil, @"next arrival showed no card");

  // 미리보기는 기존대로 카드 없이 끝난다.
  ArrivalControllerProbe *preview = MakeArrivalController(trip, guide);
  [preview setValue:@YES forKey:@"preview"];
  [preview guidanceGuideEnded:(id)guide];
  check(preview.finishCalls == 1 && ![preview valueForKey:@"arrivalCard"], @"preview showed a card");

  // '다시 안내'는 posTrust 없이 최근 위치로 요청하고, 실패 이유를 보인 뒤 다시 누를 수 있다.
  ResumeSDKProbe *sdk = [ResumeSDKProbe new];
  sdk.sharedGpsManager = [ResumeGPSManagerProbe new];
  Method shared = class_getClassMethod(KNSDK.class, @selector(sharedInstance));
  IMP original = method_getImplementation(shared);
  IMP mock = imp_implementationWithBlock(^id(id instance) { return sdk; });
  method_setImplementation(shared, mock);
  ArrivalControllerProbe *retry = MakeArrivalController(trip, guide);
  gps.posTrust = NO; gps.timestamp = [NSDate dateWithTimeIntervalSinceNow:-30];
  [retry guidanceGuideEnded:(id)guide];
  ((KNNaviArrivalPrompt *)[retry valueForKey:@"arrivalCard"]).onRetry();
  check(!sdk.tripCalls && [ArrivalMessage(retry) isEqualToString:@"현재 위치를 확인할 수 없어요"] && ArrivalRetryEnabled(retry), @"stale GPS retry");
  gps.timestamp = NSDate.date;
  ((KNNaviArrivalPrompt *)[retry valueForKey:@"arrivalCard"]).onRetry();
  check(sdk.tripCalls == 1 && [ArrivalMessage(retry) isEqualToString:@"경로를 찾고 있어요"] && !ArrivalRetryEnabled(retry), @"untrusted fresh GPS retry");
  [retry retryArrivalRoute]; [retry guidanceGuideEnded:(id)guide];
  check(sdk.tripCalls == 1 && !ArrivalRetryEnabled(retry), @"repeated input during a request");
  NSUInteger generation = [[retry valueForKey:@"routeRequestGeneration"] unsignedIntegerValue];
  [retry arrivalReturnFailedForGeneration:generation - 1];
  check([ArrivalMessage(retry) isEqualToString:@"경로를 찾고 있어요"], @"stale response settled the request");
  [retry arrivalReturnFailedForGeneration:generation];
  check([ArrivalMessage(retry) isEqualToString:@"경로를 찾지 못했어요. 다시 시도해 주세요"] && ArrivalRetryEnabled(retry), @"failed retry");
  // 요청 중에 닫았다면 카드를 되살리지 않고 실패 이유만 하단에 알린다.
  [retry setValue:@YES forKey:@"arrivalCardClosed"];
  gps.timestamp = [NSDate dateWithTimeIntervalSinceNow:-30];
  [retry retryArrivalRoute];
  check(![retry valueForKey:@"arrivalCard"] &&
      [((BottomStateProbe *)[retry valueForKey:@"bottomPanel"]).toast isEqualToString:@"현재 위치를 확인할 수 없어요"], @"failure after close");
  method_setImplementation(shared, original); imp_removeBlock(mock);
  return failures;
}

int RunKNNaviSessionTests(void) {
  int failures = 0;
  CLLocationCoordinate2D coordinate=CLLocationCoordinate2DMake(37.4977,127.0276);
  for (int scenario=0;scenario<5;scenario++) {
    double accuracy=scenario==1?-1:scenario==2?101:scenario==3?NAN:20;
    CLLocation *position=[[CLLocation alloc] initWithCoordinate:coordinate altitude:0 horizontalAccuracy:accuracy verticalAccuracy:1 timestamp:[NSDate dateWithTimeIntervalSinceNow:scenario==4?-11:0]];
    if ([KNNaviManualPositionRequest isUsableLocation:position] != (scenario==0)) {
      NSLog(@"FAIL system manual reroute position policy scenario=%d",scenario); failures++;
    }
  }
  if ([KNNaviManualPositionRequest isUsableLocation:nil]) failures++;

  // 실제 SDK 렌더 메서드에 진입한다. SDK 초기화/GPS/경로 탐색만 생략한 뷰다.
  if (![KNNaviRouteView isSDKModeBoundaryCompatible]) { NSLog(@"FAIL SDK mode ABI changed"); failures++; }
  RuntimeModeProbe *sdkView = [RuntimeModeProbe alloc];
  sdkView = ((id (*)(id,SEL,CGRect))class_getMethodImplementation(UIView.class, @selector(initWithFrame:)))(sdkView,@selector(initWithFrame:),CGRectMake(0,0,390,844));
  __block NSUInteger blocked = 0;
  sdkView.onSafetyModeBlocked = ^{ blocked++; };
  SEL modeSelector = NSSelectorFromString(@"naviMode:");
  void (*setMode)(id,SEL,NSUInteger) = (void (*)(id,SEL,NSUInteger))[sdkView methodForSelector:modeSelector];
  setMode(sdkView, modeSelector, KNNaviMode_Drive);
  for (int i=0; i<3; i++) setMode(sdkView, modeSelector, KNNaviMode_Safety);
  if ([[sdkView valueForKey:@"naviMode"] unsignedIntegerValue] == KNNaviMode_Safety ||
      [sdkView valueForKey:@"safetyView2"] != nil || blocked != 3 || !sdkView.didBlockSafetyMode) {
    NSLog(@"FAIL actual SDK safety renderer entered"); failures++;
  }
  // 미지의 SDK 모드도 화면에 통과시키지 않는다.
  setMode(sdkView, modeSelector, NSUIntegerMax);
  if (blocked != 4) { NSLog(@"FAIL unknown SDK mode allowed"); failures++; }
  setMode(sdkView, modeSelector, KNNaviMode_RouteSimul);
  if ([[sdkView valueForKey:@"naviMode"] unsignedIntegerValue] != KNNaviMode_RouteSimul) {
    NSLog(@"FAIL simulation mode broken"); failures++;
  }
  setMode(sdkView, modeSelector, KNNaviMode_Drive);
  if ([[sdkView valueForKey:@"naviMode"] unsignedIntegerValue] != KNNaviMode_Drive) failures++;
  KNNaviViewController *controller = [SessionControllerProbe new];
  SessionViewProbe *view = [SessionViewProbe new];
  view.curDirView = [UIView new]; view.nextDirView = [NextTurnProbe new]; view.bottomView = [UIView new];
  controller.naviView = (id)view;
  VoiceProbe *voice = [VoiceProbe new]; voice.voiceCode = KNVoiceCode_StartGuide;
  NSData *replacement = nil;
  if (![controller guidance:nil shouldPlayVoiceGuide:(id)voice replaceSndData:&replacement]) {
    NSLog(@"FAIL start announcement suppressed"); failures++;
  }
  AVAudioPlayer *decoded = replacement ? [[AVAudioPlayer alloc] initWithData:replacement error:nil] : nil;
  if (!decoded || decoded.duration < 1 || decoded.duration > 2 || decoded.numberOfChannels != 1) {
    NSLog(@"FAIL custom intro audio missing or invalid"); failures++;
  }
  if ([controller guidance:nil shouldPlayVoiceGuide:(id)voice replaceSndData:&replacement]) {
    NSLog(@"FAIL duplicate start announcement"); failures++;
  }
  voice.voiceCode = KNVoiceCode_EndGuide;
  if ([controller guidance:nil shouldPlayVoiceGuide:(id)voice replaceSndData:&replacement]) failures++;
  voice.voiceCode = (KNVoiceCode)999;
  if (![controller guidance:nil shouldPlayVoiceGuide:(id)voice replaceSndData:&replacement]) failures++;
  [controller guidanceGuideEnded:nil];
  if (view.safetyTransitions != 0) { NSLog(@"FAIL arrival entered safety UI"); failures++; }
  if (!view.curDirView.hidden || !view.nextDirView.hidden || !view.bottomView.hidden) {
    NSLog(@"FAIL stale route instructions remain after arrival"); failures++;
  }
  UIButton *end = [UIButton new]; UIButton *hazard = [UIButton new];
  [controller setValue:end forKey:@"endButton"]; [controller setValue:hazard forKey:@"hazardButton"];
  [controller naviViewScreenState:DriveTouch];
  if (!end.hidden || !hazard.hidden) { NSLog(@"FAIL arrival touch controls remain"); failures++; }
  [controller naviViewScreenState:DriveNormal];
  KNNaviArrivalPrompt *heldCard = [controller valueForKey:@"arrivalCard"];
  if (!heldCard || !end.hidden || !hazard.hidden) { NSLog(@"FAIL arrival card did not replace the exit control"); failures++; }
  // 새 SDK 경로가 사후 Safety 통지를 보내도 SDK 화면 자체를 숨겨야 한다.
  [controller naviViewScreenState:SafetyNormal];
  if (!view.hidden || !end.hidden || !hazard.hidden) { NSLog(@"FAIL safety fallback exposed SDK UI or doubled the exit"); failures++; }
  // 카드를 닫으면 하단 패널이 준비되지 않은 화면에서도 종료 버튼이 남아야 한다.
  heldCard.onClose();
  if ([controller valueForKey:@"arrivalCard"] || end.hidden) { NSLog(@"FAIL closed arrival card left no exit"); failures++; }
  [controller naviViewScreenState:SafetyTouch];
  if (!view.hidden) failures++;
  [controller guidanceGuideStarted:nil];
  [controller naviViewScreenState:DriveNormal];
  if (view.hidden || end.hidden || !hazard.hidden) { NSLog(@"FAIL route UI not restored"); failures++; }
  GPSProbe *gps = [GPSProbe new]; gps.valid = YES; gps.posTrust = YES;
  gps.timestamp = [NSDate dateWithTimeIntervalSinceNow:-60];
  if ([controller usableRecoveryGPS:(id)gps]) failures++;
  gps.timestamp = NSDate.date; gps.posTrust = NO;
  if ([controller usableRecoveryGPS:(id)gps]) failures++;
  gps.posTrust = YES;
  if (![controller usableRecoveryGPS:(id)gps]) failures++;
  // 수동 재안내는 SDK가 사용하는 유효한 최근 위치를 허용하되 도착 신뢰 조건은 유지한다.
  gps.posTrust = NO; gps.valid = YES; gps.timestamp = NSDate.date;
  gps.pos = (DoublePoint){300000,400000};
  if (![controller respondsToSelector:@selector(usableManualRerouteGPS:)]) {
    NSLog(@"FAIL manual reroute GPS policy missing"); failures++;
  } else {
    if (![controller usableManualRerouteGPS:(id)gps] || [controller usableRecoveryGPS:(id)gps]) {
      NSLog(@"FAIL manual reroute trust policy is not isolated from arrival"); failures++;
    }
    gps.valid=NO;
    if ([controller usableManualRerouteGPS:(id)gps]) failures++;
    gps.valid=YES; gps.timestamp=[NSDate dateWithTimeIntervalSinceNow:-11];
    if ([controller usableManualRerouteGPS:(id)gps]) failures++;
    gps.timestamp=NSDate.date; gps.pos=(DoublePoint){NAN,400000};
    if ([controller usableManualRerouteGPS:(id)gps]) failures++;
    gps.pos=(DoublePoint){300000,INFINITY};
    if ([controller usableManualRerouteGPS:(id)gps] || [controller usableManualRerouteGPS:nil]) failures++;
  }
  __block NSError *applyFailure = nil;
  controller.onResumeError = ^(NSError *error) { applyFailure=error; };
  [controller setValue:@YES forKey:@"suspended"]; [controller setValue:@YES forKey:@"changingDestination"];
  [controller setValue:@NO forKey:@"resumeCommitting"];
  [controller guidance:nil routeUnchangedWithError:[KNError errorWithCode:@"C020" msg:@"existing-engine-error"]];
  if (applyFailure || !controller.onResumeError || ![[controller valueForKey:@"changingDestination"] boolValue]) {
    NSLog(@"FAIL automatic old route error aborted manual position request"); failures++;
  }
  [controller setValue:@YES forKey:@"resumeCommitting"];
  [controller guidance:nil routeUnchangedWithError:[KNError errorWithCode:@"20412" msg:@"secret-vendor-coordinates"]];
  if (![applyFailure.domain isEqual:@"E_KNSDK_RESUME_APPLY_20412"] ||
      [applyFailure.localizedDescription containsString:@"secret"] || controller.onResumeError) {
    NSLog(@"FAIL resume application stage/code not preserved safely"); failures++;
  }
  [controller setValue:@NO forKey:@"suspended"];
  // SDK 도착으로 안내 화면을 유지해도 방문 기록 이벤트는 한 번 발생해야 한다.
  [KNSDKBridge setLocationUseAllowed:YES];
  SessionControllerProbe *arrivalController=[SessionControllerProbe new];
  SessionViewProbe *arrivalView=[SessionViewProbe new]; arrivalController.naviView=(id)arrivalView;
  PreviewTripProbe *arrivalTrip=[PreviewTripProbe new];
  arrivalTrip.goal=[[KNPOI alloc] initWithName:@"도착 검사" pos:IntPointMake(300000,400000)];
  PreviewGuidanceProbe *arrivalGuide=[PreviewGuidanceProbe new]; arrivalGuide.trip=arrivalTrip;
  GPSProbe *arrivalGPS=[GPSProbe new]; arrivalGPS.valid=YES; arrivalGPS.posTrust=NO;
  arrivalGPS.timestamp=NSDate.date; arrivalGPS.pos=DoublePointMake(300000,400000);
  LocationGuideProbe *arrivalLocation=[LocationGuideProbe new]; arrivalLocation.gpsOrigin=arrivalGPS;
  arrivalGuide.locationGuide=arrivalLocation;
  [arrivalController setValue:arrivalTrip forKey:@"trip"]; [arrivalController setValue:arrivalGuide forKey:@"guidance"];
  BottomStateProbe *arrivalPanel = [BottomStateProbe new];
  [arrivalController setValue:arrivalPanel forKey:@"bottomPanel"];
  arrivalTrip.remainTime = 0; arrivalTrip.remainDist = 0;
  [arrivalController updateBottomPanel];
  if (![arrivalPanel.state[@"remainingTime"] isEqual:@0] || ![arrivalPanel.state[@"remainingDistance"] isEqual:@0]) {
    NSLog(@"FAIL valid trip zero was not published"); failures++;
  }
  arrivalTrip.remainTime = 45; arrivalTrip.remainDist = 120;
  [arrivalController updateBottomPanel];
  arrivalTrip.remainTime = -1; arrivalTrip.remainDist = -1;
  [arrivalController updateBottomPanel];
  if (![arrivalPanel.state[@"remainingTime"] isEqual:@45] || ![arrivalPanel.state[@"remainingDistance"] isEqual:@120]) {
    NSLog(@"FAIL invalid SDK summary overwrote the last valid estimate"); failures++;
  }
  arrivalTrip.remainTime = 45; arrivalTrip.remainDist = 120;
  [arrivalController updateBottomPanel];
  // SDK가 도착 콜백 전에 Trip을 지워도 마지막 하단 요약을 잃지 않는다.
  arrivalGuide.trip = nil;
  __block NSUInteger arrivalEvents=0;
  if ([arrivalController respondsToSelector:NSSelectorFromString(@"setOnArrival:")]) {
    [arrivalController setValue:[^(NSDictionary *event){ arrivalEvents++; } copy] forKey:@"onArrival"];
    [arrivalController guidanceGuideEnded:nil]; [arrivalController guidanceGuideEnded:nil];
    if (arrivalEvents) { NSLog(@"FAIL synthetic guide end was recorded as an arrival"); failures++; }
    arrivalGuide.guideState = KNGuideState_OnSafetyGuide;
    [arrivalController guidanceGuideEnded:(id)arrivalGuide]; [arrivalController guidanceGuideEnded:(id)arrivalGuide];
    if (arrivalEvents!=1) { NSLog(@"FAIL held guidance arrival was not recorded exactly once"); failures++; }
  } else { NSLog(@"FAIL held guidance has no arrival event before dismissal"); failures++; }
  // 도착하면 남은 거리·시간을 하단에서 내리고 다시 안내를 요청하는 동안에도 되살리지 않는다.
  BOOL (^summaryCleared)(void) = ^BOOL {
    return !arrivalPanel.state[@"remainingTime"] && !arrivalPanel.state[@"remainingDistance"] &&
        [arrivalPanel.state[@"arrived"] boolValue];
  };
  if (!summaryCleared() || ![arrivalPanel.state[@"goalName"] isEqual:@"도착 검사"]) {
    NSLog(@"FAIL arrival kept the bottom summary"); failures++;
  }
  arrivalGPS.posTrust = YES;
  arrivalGPS.pos = DoublePointMake(300400,400000);
  [arrivalController guidanceGuideEnded:(id)arrivalGuide];
  arrivalGPS.pos = DoublePointMake(300000,400000);
  [arrivalController guidanceGuideEnded:(id)arrivalGuide];
  if (!summaryCleared()) { NSLog(@"FAIL repeated SDK end restored the summary"); failures++; }
  KNNaviArrivalRecovery *arrivalRecovery = [arrivalController valueForKey:@"arrivalRecovery"];
  [arrivalRecovery beginManualRecoveryAtTime:NSDate.timeIntervalSinceReferenceDate];
  [arrivalController updateBottomPanel];
  if (!summaryCleared() || ![arrivalPanel.state[@"busy"] boolValue]) { NSLog(@"FAIL recovery request state"); failures++; }
  [arrivalRecovery requestFailed]; [arrivalController updateBottomPanel];
  if (!summaryCleared() || [arrivalPanel.state[@"busy"] boolValue]) { NSLog(@"FAIL recovery failure state"); failures++; }
  PreviewTripProbe *replacementTrip = [PreviewTripProbe new];
  replacementTrip.goal = [[KNPOI alloc] initWithName:@"새 도착지" pos:IntPointMake(301000,400000)];
  replacementTrip.remainTime = 180; replacementTrip.remainDist = 900;
  [arrivalController setValue:replacementTrip forKey:@"pendingDestinationTrip"];
  [arrivalController setValue:@YES forKey:@"changingDestination"];
  arrivalGuide.trip = replacementTrip;
  [arrivalController guidanceGuideStarted:(id)arrivalGuide];
  if (![arrivalPanel.state[@"remainingTime"] isEqual:@180] || ![arrivalPanel.state[@"remainingDistance"] isEqual:@900] ||
      ![arrivalPanel.state[@"goalName"] isEqual:@"새 도착지"] || arrivalPanel.state[@"status"]) {
    NSLog(@"FAIL new guidance retained previous arrival summary"); failures++;
  }
  [arrivalController setValue:@YES forKey:@"finished"]; [arrivalController updateBottomPanel];
  arrivalGuide.trip = arrivalTrip;
  failures += RunArrivalCardSessionTests(arrivalTrip, arrivalGuide, arrivalGPS);
  failures += RunArrivalAddressTests(arrivalTrip, arrivalGuide);
  failures += RunArrivalMapTests(arrivalTrip, arrivalGuide);
  failures += RunArrivalSignTests(arrivalTrip, arrivalGuide);
  // 실제 미리보기 진입 분기: GPS가 없어도 목적지 편집을 열고 새 좌표는 비워둔다.
  [KNSDKBridge setLocationUseAllowed:YES];
  KNPOI *goal = [[KNPOI alloc] initWithName:@"목적지" x:300000 y:400000];
  // SDK Trip 생성은 네트워크를 요구하므로 읽기 전용 속성만 제공하는 대역을 쓴다.
  failures += RunRemainingViaTests()+RunViaMarkerTests();
  PreviewTripProbe *previewTrip = [PreviewTripProbe new]; previewTrip.goal = goal;
  PreviewControllerProbe *stagedPreview = [PreviewControllerProbe new];
  stagedPreview.previewPresenter = [UIViewController new];
  [stagedPreview setValue:previewTrip forKey:@"trip"];
  __block NSInteger stagedToken = 0;
  [KNNaviPresenter openGuidePreviewForController:stagedPreview gps:nil awaitPresentation:YES completion:^(NSDictionary *snapshot, NSString *error) {
    if (!error && [snapshot[@"awaitingPresentation"] boolValue]) stagedToken = [snapshot[@"token"] integerValue];
  }];
  if (!stagedToken || stagedPreview.dismissals || [[stagedPreview valueForKey:@"suspended"] boolValue]) {
    NSLog(@"FAIL preparing the preview dismissed the current guide"); failures++;
  }
  __block BOOL cancelledBeforePresentation = NO;
  [KNNaviPresenter returnToGuide:stagedToken completion:^(BOOL restored) { cancelledBeforePresentation = restored; }];
  if (!cancelledBeforePresentation || stagedPreview.dismissals) { NSLog(@"FAIL pending preview cancellation"); failures++; }
  [KNNaviPresenter openGuidePreviewForController:stagedPreview gps:nil awaitPresentation:YES completion:^(NSDictionary *snapshot, NSString *error) {
    stagedToken = [snapshot[@"token"] integerValue];
  }];
  __block BOOL presented = NO;
  [KNNaviPresenter presentGuidePreview:stagedToken completion:^(BOOL shown) { presented = shown; }];
  if (!presented || stagedPreview.dismissals != 1 || ![[stagedPreview valueForKey:@"suspended"] boolValue]) {
    NSLog(@"FAIL guide did not hand off to the laid out preview"); failures++;
  }
  SessionControllerProbe *editor = [SessionControllerProbe new];
  [editor setValue:previewTrip forKey:@"trip"];
  __block BOOL opened = NO;
  [KNNaviPresenter openGuidePreviewForController:editor gps:nil completion:^(NSDictionary *snapshot, NSString *error) {
    opened = !error && [snapshot[@"start"] isEqual:NSNull.null] && [snapshot[@"goal"][@"name"] isEqual:@"목적지"];
  }];
  if (!opened || ![[editor valueForKey:@"suspended"] boolValue]) { NSLog(@"FAIL editor blocked by unavailable GPS"); failures++; }
  __block BOOL rejectedApply = NO;
  [KNNaviPresenter resumeGuide:[[editor valueForKey:@"previewToken"] integerValue] toLng:127 lat:37.5 name:@"새 목적지" vias:@[] priority:0
                   completion:^(NSDictionary *result, NSError *error) { rejectedApply = !result && [error.domain isEqual:@"E_KNSDK_RESUME_GPS"]; }];
  if (!rejectedApply || [[editor valueForKey:@"changingDestination"] boolValue]) { NSLog(@"FAIL GPS-free route applied"); failures++; }
  __block BOOL publicPreviewRejected = NO;
  [KNNaviPresenter openGuidePreview:^(NSDictionary *snapshot, NSString *error) { publicPreviewRejected = !snapshot && error.length > 0; }];
  if (!publicPreviewRejected) { NSLog(@"FAIL inactive public preview"); failures++; }
  __block BOOL destinationRejected = NO;
  [KNNaviPresenter changeDestinationToLng:127 lat:37.5 name:@"변경" priority:0 completion:^(NSString *code, NSString *message) { destinationRejected = [code isEqual:@"UNAVAILABLE"]; }];
  if (!destinationRejected || [KNNaviPresenter guideGasContext] || [KNNaviPresenter takeGuideGasSelection]) { NSLog(@"FAIL disabled native menu API"); failures++; }
  [editor setValue:@YES forKey:@"finished"];
  ResumeSDKProbe *resumeSDK = [ResumeSDKProbe new]; resumeSDK.sharedGpsManager = [ResumeGPSManagerProbe new];
  Method sharedSDKMethod = class_getClassMethod(KNSDK.class, @selector(sharedInstance));
  IMP originalSDK = method_getImplementation(sharedSDKMethod);
  IMP fakeSDK = imp_implementationWithBlock(^id(id owner) { return resumeSDK; });
  method_setImplementation(sharedSDKMethod, fakeSDK);
  for (int scenario = 0; scenario < 4; scenario++) {
    GPSProbe *old = [GPSProbe new]; old.valid = YES; old.posTrust = YES;
    old.timestamp = [NSDate dateWithTimeIntervalSinceNow:scenario == 3 ? -5 : -30]; old.pos = (DoublePoint){300001,400001};
    GPSProbe *fresh = [GPSProbe new]; fresh.valid = YES; fresh.posTrust = scenario != 2;
    fresh.timestamp = NSDate.date; fresh.pos = (DoublePoint){300100,400100};
    resumeSDK.sharedGpsManager.lastValidGpsData = old;
    resumeSDK.sharedGpsManager.recentGpsData = scenario == 1 ? nil : fresh;
    SessionControllerProbe *resumer = [SessionControllerProbe new];
    [resumer setValue:previewTrip forKey:@"trip"];
    if (scenario == 1) {
      PreviewGuidanceProbe *guide = [PreviewGuidanceProbe new];
      guide.locationGuide = [LocationGuideProbe new]; guide.locationGuide.gpsOrigin = fresh;
      [resumer setValue:guide forKey:@"guidance"];
    }
    [KNNaviPresenter openGuidePreviewForController:resumer gps:nil completion:^(NSDictionary *snapshot, NSString *error) {}];
    NSUInteger before = resumeSDK.tripCalls;
    KNGPSData *candidate = [resumer latestRecoveryGPS];
    if (scenario == 2 ? candidate != nil : candidate != (id)fresh) {
      NSLog(@"FAIL recovery GPS selection scenario=%d",scenario); failures++;
    }
    if ([resumer latestManualRerouteGPS] != (id)fresh) {
      NSLog(@"FAIL manual reroute newest valid GPS selection scenario=%d",scenario); failures++;
    }
    // 완료는 메인 큐에 예약된다. 여기서는 실제 trip 요청 경계까지 도달하는지 확인한다.
    [KNNaviPresenter resumeGuide:[[resumer valueForKey:@"previewToken"] integerValue] toLng:127 lat:37.5 name:@"새 목적지" vias:@[] priority:0
                     completion:^(NSDictionary *result, NSError *error) {}];
    if (resumeSDK.tripCalls != before + 1 || ![[resumer valueForKey:@"changingDestination"] boolValue]) {
      NSLog(@"FAIL fresh manual resume did not reach trip boundary scenario=%d",scenario); failures++;
    }
    [resumer setValue:@YES forKey:@"finished"]; resumer.onResumeError=nil;
  }
  method_setImplementation(sharedSDKMethod, originalSDK); imp_removeBlock(fakeSDK);

  SessionControllerProbe *regionController = [SessionControllerProbe new];
  LocationNameProbe *road = [LocationNameProbe new]; road.facilityName = @"시설 이름";
  LocationGuideProbe *sample = [LocationGuideProbe new]; sample.location = road;
  GPSProbe *regionGPS = [GPSProbe new]; regionGPS.valid = YES; regionGPS.posTrust = NO; regionGPS.timestamp = NSDate.date;
  regionGPS.pos = (DoublePoint){300000,400000}; sample.gpsOrigin = regionGPS;
  [regionController updateCurrentLocationWithGuide:(id)sample];
  if (regionController.regionCalls != 1) { NSLog(@"FAIL missing road did not request dong"); failures++; }
  if (regionController.regionCompletion) regionController.regionCompletion(@"중구 명동");
  if (![[regionController valueForKey:@"currentRegionName"] isEqual:@"중구 명동"] || ![regionController hasCurrentRegion]) { NSLog(@"FAIL dong response not applied"); failures++; }
  for (int i=0;i<10;i++) [regionController updateCurrentLocationWithGuide:(id)sample];
  if (regionController.regionCalls != 1) { NSLog(@"FAIL dong cache did not coalesce"); failures++; }
  regionGPS.pos = (DoublePoint){300250,400000};
  [regionController updateCurrentLocationWithGuide:(id)sample];
  if ([regionController hasCurrentRegion] || regionController.regionCalls != 1) { NSLog(@"FAIL moved dong cache or throttle"); failures++; }
  [regionController setValue:[NSDate dateWithTimeIntervalSinceNow:-31] forKey:@"regionRequestAt"];
  [regionController updateCurrentLocationWithGuide:(id)sample];
  if (regionController.regionCalls != 2) { NSLog(@"FAIL dong retry after throttle"); failures++; }
  void (^oldRegion)(NSString *) = regionController.regionCompletion;
  regionGPS.pos = (DoublePoint){300500,400000};
  [regionController updateCurrentLocationWithGuide:(id)sample];
  if (oldRegion) oldRegion(@"이전 동");
  if ([[regionController valueForKey:@"currentRegionName"] isEqual:@"이전 동"]) { NSLog(@"FAIL stale moved dong response accepted"); failures++; }
  [regionController setValue:[NSDate dateWithTimeIntervalSinceNow:-11] forKey:@"currentLocationGPSAt"];
  regionGPS.valid = NO; [regionController updateCurrentLocationWithGuide:(id)sample];
  if (oldRegion) oldRegion(@"무효 동");
  if ([regionController valueForKey:@"currentRegionName"]) { NSLog(@"FAIL invalid GPS retained dong"); failures++; }
  regionGPS.valid = YES; [regionController setValue:nil forKey:@"regionRequestAt"];
  [regionController updateCurrentLocationWithGuide:(id)sample];
  [KNSDKBridge setLocationUseAllowed:NO];
  if (regionController.regionCompletion) regionController.regionCompletion(@"동의 철회 후 응답");
  if ([regionController valueForKey:@"currentRegionName"]) { NSLog(@"FAIL revoked region response accepted"); failures++; }
  [KNSDKBridge setLocationUseAllowed:YES];
  SessionControllerProbe *fallback = [SessionControllerProbe new]; fallback.footerEnabled=YES;
  [fallback refreshFooterPosition];
  if (fallback.footerCalls!=1) { NSLog(@"FAIL footer system position not requested"); failures++; }
  // 공개 테스트 좌표만 사용하고 실기기 위치·주소는 로그에 남기지 않는다.
  CLLocation *systemPosition=[[CLLocation alloc] initWithCoordinate:coordinate altitude:0 horizontalAccuracy:20 verticalAccuracy:1 timestamp:NSDate.date];
  if (fallback.footerCompletion) fallback.footerCompletion(systemPosition);
  if (fallback.regionCalls!=1) { NSLog(@"FAIL footer system position did not look up dong"); failures++; }
  if (fallback.regionCompletion) fallback.regionCompletion(@"중구 명동");
  sample.gpsOrigin=nil; [fallback updateCurrentLocationWithGuide:(id)sample];
  if (![fallback hasCurrentRegion]) { NSLog(@"FAIL empty SDK callback erased fresh system dong"); failures++; }
  [fallback pauseFooterPosition];
  [fallback setValue:nil forKey:@"footerPositionRequestAt"]; [fallback setValue:nil forKey:@"currentLocationGPSAt"];
  [fallback refreshFooterPosition]; void (^lateFooter)(CLLocation *)=fallback.footerCompletion;
  [fallback pauseFooterPosition];
  if (lateFooter) lateFooter(systemPosition);
  if ([fallback valueForKey:@"currentLocationGPSAt"]) { NSLog(@"FAIL cancelled footer location accepted"); failures++; }
  [fallback setValue:@YES forKey:@"finished"]; [fallback updateBottomPanel];
  regionController.footerEnabled=NO;
  NSUInteger inactiveRegionCalls=regionController.regionCalls;
  sample.gpsOrigin=regionGPS; regionGPS.valid=YES; regionGPS.timestamp=NSDate.date;
  [regionController setValue:nil forKey:@"regionRequestAt"];
  [regionController updateCurrentLocationWithGuide:(id)sample];
  if (regionController.regionCalls!=inactiveRegionCalls) { NSLog(@"FAIL inactive SDK callback started geocoding"); failures++; }
  if (regionController.regionCompletion) regionController.regionCompletion(@"비활성 주소");
  if ([[regionController valueForKey:@"currentRegionName"] isEqual:@"비활성 주소"]) { NSLog(@"FAIL inactive address response accepted"); failures++; }
  [regionController setValue:@YES forKey:@"finished"]; [regionController updateBottomPanel];
  [controller setValue:@YES forKey:@"finished"];
  if ([controller guidance:nil shouldPlayVoiceGuide:(id)voice replaceSndData:&replacement]) failures++;
  KNNaviArrivalRecovery *policy = [KNNaviArrivalRecovery new];
  [policy guideEndedAtDistance:20];
  if ([policy shouldRecoverAtDistance:NAN time:1]) failures++;
  for (int i=0;i<20;i++) if ([policy shouldRecoverAtDistance:25 time:i]) failures++;
  if ([policy shouldRecoverAtDistance:65 time:30]) failures++;
  if ([policy shouldRecoverAtDistance:65 time:31]) failures++;
  if (![policy shouldRecoverAtDistance:65 time:32]) failures++;
  if ([policy shouldRecoverAtDistance:100 time:50]) failures++; // 중복 요청 금지
  [policy requestFailed];
  for (int i=0;i<3;i++) if ([policy shouldRecoverAtDistance:100 time:35+i]) failures++;
  if (![policy shouldRecoverAtDistance:100 time:50]) failures++;
  [policy requestFailed];
  for (int i=0;i<3;i++) [policy shouldRecoverAtDistance:100 time:70+i];
  [policy requestFailed];
  for (int i=0;i<10;i++) if ([policy shouldRecoverAtDistance:150 time:100+i]) failures++;
  if (![policy beginManualRecoveryAtTime:200]) failures++; // 상한 뒤 명시 재시도
  [policy guideStarted];
  if (policy.waiting || policy.requesting || [policy shouldRecoverAtDistance:200 time:220]) failures++;
  return failures;
}

// RN surface 대신 테스트 뷰를 붙여 presenter와 패널의 메시지 계약을 검사한다.
#import "KNNaviBottomPanel.h"
#import "KNNaviHiddenViews.h"
#import "KNNaviTrafficBar.h"

static void WaitAsync(BOOL (^condition)(void), NSTimeInterval deadline, void (^done)(BOOL)) {
  if (condition()) { done(YES); return; }
  if (NSDate.timeIntervalSinceReferenceDate >= deadline) { done(NO); return; }
  dispatch_after(dispatch_time(DISPATCH_TIME_NOW, 50 * NSEC_PER_MSEC), dispatch_get_main_queue(), ^{ WaitAsync(condition,deadline,done); });
}
static UIView *BareAuxView(Class type) {
  return ((id (*)(id, SEL, CGRect))class_getMethodImplementation(UIView.class, @selector(initWithFrame:)))(
    [type alloc], @selector(initWithFrame:), CGRectMake(0,0,390,844));
}
@interface KNNaviRouteView (RoadSigns)
- (void)layoutRoadSigns;
- (void)layoutRoadEventPopup;
- (void)syncRoadEvent:(KNGuidance *)guidance;
- (CGRect)visibleRoadSignFrame;
@end
extern BOOL KNNaviHasRoadSign(SInt32 code);
@interface RoadEventPlaceProbe : NSObject
@property(nonatomic, strong) id route;
@property(nonatomic) SInt32 remaining;
@end
@implementation RoadEventPlaceProbe @end
@interface RoadEventProbe : NSObject
@property(nonatomic) SInt32 code;
@property(nonatomic) IntPoint pos;
@property(nonatomic, strong) RoadEventPlaceProbe *location;
@end
@implementation RoadEventProbe @end
@interface RoadEventRouteProbe : NSObject
@property(nonatomic, copy) NSArray *roadEventList;
- (SInt32)remainDistFromLocation:(RoadEventPlaceProbe *)place;
@end
@implementation RoadEventRouteProbe
- (SInt32)remainDistFromLocation:(RoadEventPlaceProbe *)place { return place.remaining; }
@end
@interface RoadEventGuidanceProbe : NSObject
@property(nonatomic, copy) NSArray *routesOnGuide;
@property(nonatomic, strong) id locationGuide;
@end
@implementation RoadEventGuidanceProbe @end
// 실제 SDK 버튼 클래스를 쓰고, SDK가 배치할 때마다 쓰는 오른쪽 아래 자리를 매번 다시 넣는다.
static int CheckRoadSigns(BOOL landscape) {
  __block int failures = 0;
  void (^check)(BOOL, NSString *) = ^(BOOL pass, NSString *name) {
    if (!pass) { failures++; NSLog(@"FAIL road sign %@ landscape=%d", name, landscape); }
  };
  RuntimeModeProbe *view = (id)BareAuxView(RuntimeModeProbe.class);
  view.frame = landscape ? CGRectMake(0, 0, 874, 402) : CGRectMake(0, 0, 402, 874);
  CGFloat footer = landscape ? 333 : 764;
  NSMutableArray<UIView *> *signs = [NSMutableArray new];
  NSDictionary *names = @{@"roadEventBtnView": @"KNRoadEventBtnView", @"accidentBtnView": @"KNAccidentBtnView",
      @"emergencyBtnView": @"KNEmergencyBtnView"};
  for (NSString *key in names) {
    UIView *sign = BareAuxView(NSClassFromString(names[key]));
    sign.hidden = YES;
    [view addSubview:sign]; [view setValue:sign forKey:key]; [signs addObject:sign];
  }
  // 돌발 표지는 SDK 나침반을 상속하므로 나침반을 숨기는 잠금에 함께 걸리면 안 된다.
  check([signs indexOfObjectPassingTest:^BOOL(UIView *each, NSUInteger index, BOOL *stop) {
    return [each isKindOfClass:NSClassFromString(@"KNCompassView")];
  }] != NSNotFound, @"the SDK sign still inherits the compass");
  UIView *compass = BareAuxView(NSClassFromString(@"KNCompassView"));
  [view addSubview:compass]; compass.hidden = NO;
  check(compass.hidden, @"keeps the compass hidden");
  CGRect sdk = CGRectMake(CGRectGetMaxX(view.bounds) - 54, footer - 50, 44, 44);
  void (^layout)(void) = ^{
    for (UIView *sign in signs) sign.frame = sdk;
    [view layoutRoadSigns];
  };
  layout();
  check(CGRectEqualToRect(signs[0].frame, sdk), @"keeps the SDK place without the app footer");
  view.compactLaneFooterTop = footer;
  layout();
  [view setValue:@0 forKey:@"roadSignViewportAt"]; // 방향이 바뀐 직후의 임시 배치가 끝난 상태
  check(CGRectIsNull([view visibleRoadSignFrame]), @"a hidden sign reserves no space");
  UIView *sign = [view valueForKey:@"roadEventBtnView"];
  sign.hidden = NO;
  CGRect safe = UIEdgeInsetsInsetRect(view.bounds, view.guidanceSafeAreaInsets);
  CGRect shortcuts = CGRectMake(CGRectGetMinX(safe) + 12, footer - 56, 102, 48);
  if (landscape) view.junctionShortcutFrame = shortcuts;
  layout();
  CGRect placed = sign.frame;
  CGRect rail = KNNaviTrafficBarDrawingFrame(KNNaviTrafficBarFrame(safe, CGRectGetMinY(safe), footer, landscape));
  CGRect zoom = CGRectMake(CGRectGetMaxX(safe) - 60, footer - 112, 48, 104);
  CGRect recenter = CGRectMake(CGRectGetMidX(safe) - 66, footer - 54, 132, 44);
  check(landscape ? CGRectGetMinX(placed) == CGRectGetMaxX(shortcuts) + 8 && CGRectGetMaxY(placed) == CGRectGetMaxY(shortcuts)
                  : CGRectGetMinX(placed) == CGRectGetMinX(safe) + 12 && CGRectGetMaxY(placed) == footer - 12,
        @"sits above refresh, or beside the landscape shortcuts");
  check(!CGRectIsEmpty(rail) && !CGRectIntersectsRect(placed, rail) && !CGRectIntersectsRect(placed, zoom) &&
        !CGRectIntersectsRect(placed, recenter), @"clears the traffic bar, zoom and recenter buttons");
  // 실제 SDK 차로 뷰로 좁은 차로, 표지까지 넓어진 차로, 다시 좁아진 차로를 차례로 만든다.
  UIView *lane = BareAuxView(NSClassFromString(@"KNLaneView"));
  UIImageView *art = [UIImageView new];
  art.image = [[[UIGraphicsImageRenderer alloc] initWithSize:CGSizeMake(4, 4)] imageWithActions:^(UIGraphicsImageRendererContext *context) {}];
  [lane addSubview:art]; lane.frame = view.bounds;
  Ivar artIvar = class_getInstanceVariable(lane.class, "laneView");
  check(artIvar != NULL, @"SDK lane image exists");
  if (artIvar) object_setIvarWithStrongDefault(lane, artIvar, art);
  [view addSubview:lane]; [view setValue:lane forKey:@"laneView"];
  void (^showLane)(CGFloat) = ^(CGFloat width) {
    art.frame = CGRectMake(CGRectGetMidX(view.bounds) - width / 2, footer - 50, width, 38);
    layout();
  };
  showLane(100);
  check(CGRectEqualToRect(sign.frame, placed), @"a narrow lane leaves the sign in place");
  showLane(CGRectGetWidth(view.bounds) - 40);
  CGRect raised = sign.frame;
  check(landscape ? CGRectGetMaxY(raised) == CGRectGetMinY(shortcuts) - 8 && CGRectGetMinX(raised) == CGRectGetMinX(shortcuts)
                  : CGRectGetMaxY(raised) == footer - 58 && CGRectGetMinX(raised) == CGRectGetMinX(placed), @"a wide lane raises the sign");
  check(!CGRectIntersectsRect(raised, art.frame), @"the raised sign clears the lane");
  showLane(100);
  check(CGRectEqualToRect(sign.frame, raised), @"the sign stays raised until the turn changes");
  [view setValue:@NO forKey:@"roadSignRaised"];
  layout();
  check(CGRectEqualToRect(sign.frame, placed), @"the sign returns for the next turn");
  art.hidden = YES;
  UIView *accident = [view valueForKey:@"accidentBtnView"];
  accident.hidden = NO; layout();
  check(!CGRectIntersectsRect(sign.frame, accident.frame), @"stacks more than one sign");
  accident.hidden = YES; layout();
  check(CGSizeEqualToSize(placed.size, sdk.size), @"keeps the SDK size");
  check(CGRectEqualToRect([view visibleRoadSignFrame], placed), @"reserves the shown sign");
  for (int i = 0; i < 5; i++) {
    layout();
    check(!sign.hidden && CGRectEqualToRect(sign.frame, placed), @"stays put and visible across SDK layouts");
  }
  // 설명 창은 SDK 자리에서 검색·주유 버튼을 덮으므로 비켜 놓고, 다시 배치해도 움직이지 않는다.
  UIView *popup = BareAuxView(NSClassFromString(@"KNRoadEventView"));
  popup.frame = CGRectMake(CGRectGetMaxX(view.bounds) - 257, landscape ? 0 : 150, 257, 257);
  popup.hidden = NO;
  [view addSubview:popup]; [view setValue:popup forKey:@"roadEventView"];
  [view setValue:[NSValue valueWithCGRect:popup.frame] forKey:@"nativeRoadEventPopup"];
  CGRect searchFuel = landscape ? shortcuts : CGRectMake(CGRectGetMaxX(safe) - 60, 66, 48, 110);
  view.junctionShortcutFrame = searchFuel;
  view.junctionRailFrame = landscape ? KNNaviTrafficBarFrame(safe, CGRectGetMinY(safe), footer, YES) : CGRectNull;
  [view setValue:[NSValue valueWithCGRect:landscape ? CGRectNull : CGRectMake(144, 150, 258, 290)] forKey:@"reservedJunctionArtworkFrame"];
  [view layoutRoadEventPopup];
  CGRect card = popup.frame;
  check(!CGRectIntersectsRect(card, searchFuel) && !CGRectIntersectsRect(card, sign.frame), @"the popup clears the shortcuts and the sign");
  check(CGRectGetMaxY(card) < footer && (!landscape || !CGRectIntersectsRect(card, rail)), @"the popup clears the footer and the traffic bar");
  check(CGRectGetWidth(card) >= 257 * .75 - 1, @"the popup stays readable");
  [view layoutRoadEventPopup];
  check(fabs(CGRectGetMinX(popup.frame) - CGRectGetMinX(card)) < .1 && fabs(CGRectGetMinY(popup.frame) - CGRectGetMinY(card)) < .1, @"the popup stays put");
  popup.hidden = YES;
  if (landscape) view.junctionShortcutFrame = shortcuts; else view.junctionShortcutFrame = CGRectNull;
  layout();
  // 실제 SDK 버튼에 돌발 정보를 넣어 재탐색, 지나감, 그림 없는 종류를 확인한다.
  RoadEventRouteProbe *route = [RoadEventRouteProbe new];
  RoadEventGuidanceProbe *guidance = [RoadEventGuidanceProbe new];
  guidance.routesOnGuide = @[(id)route];
  RoadEventPlaceProbe *here = [RoadEventPlaceProbe new]; here.route = route; here.remaining = 5000;
  LocationGuideProbe *place = [LocationGuideProbe new]; place.location = (id)here; guidance.locationGuide = place;
  KNRoadEvent *(^event)(SInt32, SInt32) = ^(SInt32 code, SInt32 remaining) {
    RoadEventPlaceProbe *place = [RoadEventPlaceProbe new]; place.route = route; place.remaining = remaining;
    RoadEventProbe *value = [RoadEventProbe new]; value.code = code; value.location = place; value.pos = (IntPoint){remaining, 1};
    return (KNRoadEvent *)value;
  };
  SEL setEvent = NSSelectorFromString(@"setRoadEvent:");
  void (^fromSDK)(KNRoadEvent *) = ^(KNRoadEvent *value) {
    ((void (*)(id, SEL, id))objc_msgSend)(sign, setEvent, value);
    [view syncRoadEvent:(KNGuidance *)guidance];
  };
  KNRoadEvent *work = event(1, 4300);
  route.roadEventList = @[event(1, 4300)]; // 새 경로에서는 같은 지점이 다른 객체로 온다
  fromSDK(work);
  check(!sign.hidden, @"shows an event with a picture");
  fromSDK(nil);
  check(!sign.hidden && [view valueForKey:@"heldRoadEvent"] == work, @"keeps the sign while the SDK reloads the route");
  here.route = [NSObject new];
  fromSDK(nil);
  check(!sign.hidden, @"keeps the sign until the new route has a position");
  [view setValue:[NSDate dateWithTimeIntervalSinceNow:-4] forKey:@"roadEventUnmatchedAt"];
  fromSDK(nil);
  check(sign.hidden, @"drops the sign when the position stays off the route");
  here.route = route;
  fromSDK(work);
  here.remaining = 4200;
  fromSDK(nil);
  check(sign.hidden, @"drops a passed event");
  here.remaining = 5000;
  fromSDK(work);
  route.roadEventList = @[];
  fromSDK(nil);
  check(sign.hidden, @"drops an event the new route avoids");
  // 설명 창은 먼 핀에서 열어도 남고, 지점을 지나면 닫힌다.
  Ivar openedEvent = class_getInstanceVariable(popup.class, "roadEvent");
  route.roadEventList = @[event(1, 1000)];
  object_setIvarWithStrongDefault(popup, openedEvent, event(1, 1000));
  popup.hidden = NO;
  [view syncRoadEvent:(KNGuidance *)guidance];
  check(!popup.hidden, @"keeps a popup opened from a distant pin");
  here.remaining = 900;
  [view syncRoadEvent:(KNGuidance *)guidance];
  [popup.layer removeAllAnimations];
  popup.hidden = YES; here.remaining = 5000; // 닫힘은 SDK가 서서히 처리하므로 실제 화면에서 확인한다
  route.roadEventList = @[event(4, 4300)];
  fromSDK(event(4, 4300));
  check(sign.hidden, @"hides a kind without a picture");
  for (SInt32 code = -1; code < 8; code++) {
    check(KNNaviHasRoadSign(code) == [@[@0, @1, @2, @3, @5] containsObject:@(code)], @"knows the kinds with a picture");
  }
  sign.hidden = NO;
  view.guidanceHidden = YES;
  sign.hidden = NO; // 끝난 뒤 SDK가 다시 켜는 경우
  check(sign.hidden, @"stays hidden after guidance ends");
  view.guidanceHidden = NO;
  check(!sign.hidden, @"returns with new guidance");
  return failures;
}
extern NSArray<NSNumber *> *KNNaviRemainingVias(NSArray<NSNumber *> *, NSArray<NSDictionary *> *, NSArray<NSDictionary *> *);
extern NSArray<NSDictionary *> *KNNaviNewPassedVias(NSArray<NSDictionary *> *, NSArray<NSDictionary *> *);
void RunKNNaviBottomTests(UIWindow *window, void (^completion)(int)) {
  __block int failures = 0;
  NSDictionary *loopPoint = @{@"longitude":@127.1,@"latitude":@37.5};
  NSDictionary *otherPoint = @{@"longitude":@127.2,@"latitude":@37.6};
  NSArray *flatLoop = @[@127.1,@37.5,@127.2,@37.6,@127.1,@37.5];
  NSArray *filteredLoop = KNNaviRemainingVias(flatLoop,@[loopPoint,otherPoint,loopPoint],@[loopPoint]);
  if (![filteredLoop isEqual:@[@127.2,@37.6,@127.1,@37.5]]) { NSLog(@"FAIL loop visit count"); failures++; }
  if (KNNaviNewPassedVias(@[loopPoint],@[loopPoint,otherPoint,loopPoint]).count != 2) failures++;

  RuntimeModeProbe *sdkView = (id)BareAuxView(RuntimeModeProbe.class);
  KNNaviHiddenViews *locks = [KNNaviHiddenViews new];
  NSDictionary<NSString *, NSString *> *unusedControls = @{@"recommandOilView": @"KNRecommandOilView",
      @"aroundButtonView": @"KNAroundButtonView", @"hwModeButtonView": @"KNHwModeButtonView"};
  for (NSString *key in unusedControls) {
    UIView *target = BareAuxView(NSClassFromString(unusedControls[key]));
    [sdkView setValue:target forKey:key];
    [locks hideAuxiliaryViewsIn:sdkView];
    SEL selector = NSSelectorFromString(@"show:");
    for (int i=0;i<5;i++) {
      ((void (*)(id,SEL,BOOL))[target methodForSelector:selector])(target,selector,YES);
      if (!target.hidden || sdkView.hidden) { NSLog(@"FAIL SDK aux reappeared %@",key); failures++; }
    }
  }
  [sdkView resumeRouteModeForPreview:NO];
  [locks restore];
  for (NSString *key in unusedControls) if ([[sdkView valueForKey:key] isHidden]) failures++;
  failures += CheckRoadSigns(NO) + CheckRoadSigns(YES);

  // 실제 SDK 클래스/ivar를 사용하고 원래 버튼 이벤트의 target만 위치 요청 없는 대역으로 바꾼다.
  UIView *map = BareAuxView(NSClassFromString(@"KNNaviMapView"));
  UIButton *current = [UIButton new];
  UIView *zoom = BareAuxView(NSClassFromString(@"UIMapButton"));
  UIView *mapStyle = BareAuxView(NSClassFromString(@"UIMapButton"));
  MapActionProbe *mapAction = [MapActionProbe new];
  [current addTarget:mapAction action:@selector(recenter:) forControlEvents:UIControlEventTouchUpInside];
  [map setValue:current forKey:@"curPosBtn"]; [map setValue:zoom forKey:@"zoomBtn"]; [map setValue:mapStyle forKey:@"mapStyleBtn"];
  // 화면 모드 callback 없이 실제 SDK map-state 수신 경계만 실행한다.
  if (![KNNaviRouteView respondsToSelector:@selector(isSDKMapStateBoundaryCompatible)] ||
      ![KNNaviRouteView isSDKMapStateBoundaryCompatible] || ![sdkView respondsToSelector:NSSelectorFromString(@"setOnMapTrackingChanged:")]) {
    NSLog(@"FAIL missing actual SDK map-state observation"); failures++;
  } else {
    __block NSUInteger changes = 0;
    [sdkView setValue:map forKey:@"mapView"];
    [sdkView setValue:[^(BOOL detached) { changes++; } copy] forKey:@"onMapTrackingChanged"];
    [sdkView naviMapView:(id)map mapState:MapState_Panning];
    if (![[sdkView valueForKey:@"mapDetached"] boolValue]) { NSLog(@"FAIL panning not detached"); failures++; }
    [sdkView naviMapView:(id)map mapState:MapState_Zoom];
    [sdkView naviMapView:(id)map mapState:MapState_CurPos];
    if ([[sdkView valueForKey:@"mapDetached"] boolValue] || changes != 2) { NSLog(@"FAIL follow state not restored"); failures++; }
    [sdkView naviMapView:(id)map mapState:MapState_Rotate];
    [sdkView naviMapView:(id)map mapState:MapState_None];
    if ([[sdkView valueForKey:@"mapDetached"] boolValue] || changes != 4) { NSLog(@"FAIL automatic recenter not restored"); failures++; }
  }
  KNNaviHiddenViews *mapLocks = [KNNaviHiddenViews new];
  if (![mapLocks hideMapControlsIn:map]) { NSLog(@"FAIL map control contract"); failures++; }
  for (UIView *control in @[current,zoom,mapStyle]) {
    control.hidden = NO;
    if (!control.hidden || map.hidden) { NSLog(@"FAIL map controls reappeared"); failures++; }
  }
  // SDK가 이후 숨기기를 요청했다면 복원 시 과거의 visible 값으로 되돌리지 않는다.
  UIView *visibilityProbe = [UIView new];
  KNNaviHiddenViews *visibilityLocks = [KNNaviHiddenViews new];
  [visibilityLocks hideView:visibilityProbe]; visibilityProbe.hidden = YES; [visibilityLocks restore];
  if (!visibilityProbe.hidden) { NSLog(@"FAIL restored outdated SDK visibility"); failures++; }
  if ([mapLocks hideMapControlsIn:[UIView new]]) { NSLog(@"FAIL unsafe map control access"); failures++; }

  SessionControllerProbe *controller = [SessionControllerProbe new];
  [window.rootViewController addChildViewController:controller];
  controller.view.frame = window.bounds;
  controller.additionalSafeAreaInsets = UIEdgeInsetsMake(0, 0, 0, 20);
  [window.rootViewController.view addSubview:controller.view];
  [controller didMoveToParentViewController:window.rootViewController];
  SessionViewProbe *navigation = [SessionViewProbe new]; navigation.mapView = map;
  controller.naviView = (id)navigation;
  [controller setValue:mapLocks forKey:@"mapHiddenViews"];
  [controller setValue:@YES forKey:@"mapControlsHidden"];
  [controller setValue:@0.7 forKey:@"volume"];
  [controller setValue:@"테헤란로" forKey:@"currentLocationName"];
  [controller setValue:NSDate.date forKey:@"currentLocationAt"];
  [controller setValue:NSDate.date forKey:@"currentLocationGPSAt"];
  PreviewTripProbe *trip = [PreviewTripProbe new]; trip.remainTime = 480; trip.remainDist = 2100;
  trip.goal = [[KNPOI alloc] initWithName:@"도착 카페" x:300000 y:400000];
  PreviewGuidanceProbe *guide = [PreviewGuidanceProbe new]; guide.trip = trip;
  [controller setValue:trip forKey:@"trip"]; [controller setValue:guide forKey:@"guidance"];
  UIControl *backdrop = [UIControl new]; backdrop.backgroundColor = [UIColor colorWithWhite:0 alpha:0.28];
  backdrop.hidden = YES; backdrop.alpha = 0;
  [controller setValue:backdrop forKey:@"menuBackdrop"]; [controller.view addSubview:backdrop];
  __block NSString *token;
  NSMutableArray<NSDictionary *> *surfaceEvents = [NSMutableArray new];
  [KNNaviBottomPanel setSurfaceFactory:^UIView *(NSDictionary *props) {
    token = props[@"token"];
    return [UIView new];
  } event:^(NSDictionary *event) { [surfaceEvents addObject:event]; }];
  KNNaviBottomPanel *panel = [[KNNaviBottomPanel alloc] initWithFrame:CGRectMake(0,400,390,80)];
  [controller setValue:panel forKey:@"bottomPanel"];
  [controller.view addSubview:panel]; [controller.view addSubview:panel.menuView];
  NSMutableArray *actions = [NSMutableArray new];
  __block float volume = -1; __block CGFloat height = 0; __block BOOL failure = NO;
  panel.onAction = ^(NSString *action, NSDictionary *payload) {
    [actions addObject:action];
    if ([action isEqualToString:@"volume"]) volume = [payload[@"value"] floatValue];
    if ([action isEqualToString:@"recenter"]) {
      if (![KNNaviHiddenViews recenterMap:map]) failures++;
      [sdkView naviMapView:(id)map mapState:MapState_CurPos];
    }
  };
  __weak SessionControllerProbe *weakController = controller;
  panel.onHeight = ^(CGFloat value) { height = value; [weakController setValue:@(value) forKey:@"panelHeight"]; [weakController.view setNeedsLayout]; };
  panel.onMenuVisibility = ^(BOOL visible) { [weakController setBottomMenuVisible:visible]; };
  panel.onFailure = ^{ failure = YES; weakController.view.hidden = YES; backdrop.hidden = YES; };
  [sdkView setValue:[^(BOOL detached) {
    [weakController setValue:@(detached) forKey:@"mapDetached"];
    [weakController updateBottomPanel];
  } copy] forKey:@"onMapTrackingChanged"];
  [controller updateBottomPanel];
  [KNNaviBottomPanel surfaceAction:token action:@"laneSurface" value:nil];
  if (actions.count) { NSLog(@"FAIL lane surface registered before footer layout"); failures++; }
  [KNNaviBottomPanel surfaceRendered:token menu:NO];
  if (panel.ready || ![KNNaviBottomPanel connectSurface:token menu:YES]) failures++;
  [KNNaviBottomPanel surfaceAction:token action:@"laneSurface" value:nil];
  if (actions.count) { NSLog(@"FAIL legacy lane replacement action was accepted"); failures++; }
  [KNNaviBottomPanel surfaceRendered:token menu:YES];
  if (!panel.ready) { NSLog(@"FAIL RN panel not ready"); completion(failures + 1); return; }
  if (height != KNNaviBottomCollapsedHeight + KNNaviBottomRecenterHeight) {
    NSLog(@"FAIL legacy RN panel height"); failures++;
  }
  [KNNaviBottomPanel surfaceAction:token action:@"shortcutsSurface" value:nil];
    [controller.view layoutIfNeeded];
    CGRect beforePan = panel.frame;
    CGFloat recenterY = CGRectGetHeight(panel.bounds) - KNNaviBottomCollapsedHeight - KNNaviBottomRecenterHeight + 10;
    CGPoint shortcutPoint = CGPointMake(CGRectGetWidth(panel.bounds) - 24, 36);
    if ([panel pointInside:CGPointMake(panel.bounds.size.width/2,recenterY) withEvent:nil]) {
      NSLog(@"FAIL empty recenter area intercepted map"); failures++;
    }
    if (![panel pointInside:shortcutPoint withEvent:nil] ||
        [panel pointInside:CGPointMake(shortcutPoint.x - 26, shortcutPoint.y) withEvent:nil] ||
        [panel pointInside:CGPointMake(shortcutPoint.x, 69) withEvent:nil]) {
      NSLog(@"FAIL guide shortcut touch bounds"); failures++;
    }
    for (NSString *action in @[@"fuel", @"search", @"voice"]) [KNNaviBottomPanel surfaceAction:token action:action value:nil];
    if (![actions isEqual:@[@"ready", @"fuel", @"search", @"voice"]]) {
      NSLog(@"FAIL guide shortcut actions %@", actions); failures++;
    }
    [actions setArray:@[@"ready"]];
    // 안내 중에는 접힌 하단에서 끝낼 수 없고, 도착 상태에서만 '안내 종료'가 바로 동작한다.
    NSMutableDictionary *arrivedState = [[panel valueForKey:@"state"] mutableCopy];
    [KNNaviBottomPanel surfaceAction:token action:@"end" value:nil];
    arrivedState[@"arrived"] = @YES; arrivedState[@"shortcutsHidden"] = @YES;
    [panel updateState:arrivedState];
    [KNNaviBottomPanel surfaceAction:token action:@"fuel" value:nil];
    [KNNaviBottomPanel surfaceAction:token action:@"end" value:nil];
    if (![actions isEqual:@[@"ready", @"end"]] || [panel pointInside:shortcutPoint withEvent:nil]) {
      NSLog(@"FAIL arrival panel actions %@", actions); failures++;
    }
    arrivedState[@"arrived"] = @NO; arrivedState[@"shortcutsHidden"] = @NO;
    [panel updateState:arrivedState];
    [actions setArray:@[@"ready"]];
    CGRect portraitPanel = panel.frame;
    panel.landscape = YES;
    panel.frame = CGRectMake(12, 140, 640, 166);
    if (height != 166 || ![panel pointInside:CGPointMake(24, 24) withEvent:nil]) {
      NSLog(@"FAIL legacy landscape shortcut position"); failures++;
    }
    [KNNaviBottomPanel surfaceAction:token action:@"shortcutsSurface" value:@1];
    panel.frame = CGRectMake(12, 194, 640, 112);
    CGFloat landscapeBarY = CGRectGetHeight(panel.bounds) - panel.collapsedHeight / 2;
    NSDictionary *wide = [KNNaviBottomPanel connectSurface:token menu:NO];
    if (height != 112 || panel.collapsedHeight != 56 || ![wide[@"landscape"] boolValue] ||
        ![panel pointInside:CGPointMake(615, landscapeBarY) withEvent:nil] ||
        ![panel pointInside:CGPointMake(24, 24) withEvent:nil] ||
        ![panel pointInside:CGPointMake(78, 24) withEvent:nil] ||
        ![panel pointInside:CGPointMake(132, 24) withEvent:nil] ||
        [panel pointInside:CGPointMake(51, 24) withEvent:nil] ||
        [panel pointInside:CGPointMake(24, 51) withEvent:nil]) {
      NSLog(@"FAIL landscape shortcuts touch row"); failures++;
    }
    panel.landscape = NO;
    panel.frame = portraitPanel;
    [sdkView naviMapView:(id)map mapState:MapState_Panning];
    [controller.view layoutIfNeeded];
    CGFloat barTouchY = CGRectGetHeight(panel.bounds) - KNNaviBottomCollapsedHeight / 2;
    if (!CGRectEqualToRect(beforePan, panel.frame) ||
        height != 280 ||
        [panel pointInside:shortcutPoint withEvent:nil] ||
        ![panel pointInside:CGPointMake(shortcutPoint.x, 104) withEvent:nil] ||
        [panel pointInside:CGPointMake(0,recenterY) withEvent:nil] ||
        [panel pointInside:CGPointMake(panel.bounds.size.width/2+70,recenterY) withEvent:nil] ||
        [panel pointInside:CGPointMake(panel.bounds.size.width/2,recenterY+40) withEvent:nil] ||
        ![panel pointInside:CGPointMake(panel.bounds.size.width/2,recenterY) withEvent:nil] ||
        ![panel pointInside:CGPointMake(24,barTouchY) withEvent:nil] ||
        ![panel pointInside:CGPointMake(CGRectGetWidth(panel.bounds)-24,barTouchY) withEvent:nil]) {
      NSLog(@"FAIL map pan did not expose recenter and footer controls"); failures++;
    }
    if (CGRectGetMaxY(panel.frame) > window.bounds.size.height - 20 || panel.frame.origin.x != 12 ||
        !CGRectEqualToRect(controller.naviView.frame, controller.view.bounds)) { NSLog(@"FAIL floating panel frame"); failures++; }
    // 실제 위치 수집 경계: 빈 SDK 이름은 최근 값의 수명을 연장하거나 즉시 지우지 않는다.
    if ([controller respondsToSelector:@selector(updateCurrentLocationWithGuide:)]) {
      GPSProbe *gps = [GPSProbe new]; gps.valid = YES; gps.posTrust = YES; gps.timestamp = NSDate.date;
      LocationNameProbe *location = [LocationNameProbe new]; location.roadName = @"테헤란로";
      LocationGuideProbe *locationGuide = [LocationGuideProbe new]; locationGuide.gpsOrigin = gps; locationGuide.location = location;
      [controller updateCurrentLocationWithGuide:(id)locationGuide];
      NSDate *namedAt = [controller valueForKey:@"currentLocationAt"];
      location.roadName = @"   ";
      [controller updateCurrentLocationWithGuide:(id)locationGuide]; [controller updateBottomPanel];
      NSDictionary *state = [panel valueForKey:@"state"];
      if (![state[@"currentLocationName"] isEqual:@"테헤란로"] || ![[controller valueForKey:@"currentLocationAt"] isEqual:namedAt]) { NSLog(@"FAIL sparse road name lost or freshness extended"); failures++; }
      [controller setValue:[NSDate dateWithTimeIntervalSinceNow:-11] forKey:@"currentLocationAt"];
      [controller updateBottomPanel]; state = [panel valueForKey:@"state"];
      if ([state[@"currentLocationName"] length] || ![@[@"주소 정보 없음",@"주소 확인 중"] containsObject:state[@"currentLocationStatus"]]) { NSLog(@"FAIL stale road name used as current"); failures++; }
      [controller setValue:[NSDate dateWithTimeIntervalSinceNow:-11] forKey:@"currentLocationGPSAt"];
      gps.valid = NO; [controller updateCurrentLocationWithGuide:(id)locationGuide]; [controller updateBottomPanel];
      if (![[panel valueForKey:@"state"][@"currentLocationStatus"] isEqual:@"GPS 수신 대기"]) { NSLog(@"FAIL missing GPS status"); failures++; }
      gps.valid = YES; gps.posTrust=NO; gps.timestamp=NSDate.date;
      [controller setValue:nil forKey:@"regionRequestAt"];
      [controller updateCurrentLocationWithGuide:(id)locationGuide];
      if (controller.regionCompletion) controller.regionCompletion(@"중구 명동");
      [controller setValue:@YES forKey:@"currentRoadAvailable"];
      [controller setValue:[NSDate dateWithTimeIntervalSinceNow:-11] forKey:@"currentLocationAt"];
      [controller updateBottomPanel];
      if (![[panel valueForKey:@"state"][@"currentLocationName"] isEqual:@"중구 명동"]) { NSLog(@"FAIL expired road blocked dong in footer state"); failures++; }
      [controller setValue:[NSDate dateWithTimeIntervalSinceNow:-11] forKey:@"currentLocationGPSAt"];
      gps.valid = YES; gps.timestamp = [NSDate dateWithTimeIntervalSinceNow:-11];
      [controller updateCurrentLocationWithGuide:(id)locationGuide]; [controller updateBottomPanel];
      if (![[panel valueForKey:@"state"][@"currentLocationStatus"] isEqual:@"GPS 수신 대기"]) { NSLog(@"FAIL stale GPS presented as current"); failures++; }
      gps.timestamp = NSDate.date; location.roadName = nil; location.facilityName = @"지하주차장";
      [controller updateCurrentLocationWithGuide:(id)locationGuide]; [controller updateBottomPanel];
      if ([[panel valueForKey:@"state"][@"currentLocationName"] length]) { NSLog(@"FAIL facility presented instead of dong"); failures++; }
    } else { NSLog(@"FAIL current location update boundary missing"); failures++; }
    // 새 콜백/수동 갱신 없이도 1초 뒤 이름과 GPS가 만료돼야 한다.
    [controller setValue:[NSDate dateWithTimeIntervalSinceNow:-9] forKey:@"currentLocationAt"];
    [controller setValue:[NSDate dateWithTimeIntervalSinceNow:-9] forKey:@"currentLocationGPSAt"];
    [controller updateBottomPanel];
    controller.overrideUserInterfaceStyle = UIUserInterfaceStyleDark;
    [controller refreshCurrentRoute];
    if (guide.refreshCalls != 1) { NSLog(@"FAIL native refresh not requested"); failures++; }
    if (![surfaceEvents.lastObject[@"token"] isEqual:token] || ![surfaceEvents.lastObject[@"state"][@"refreshing"] boolValue] ||
        [surfaceEvents filteredArrayUsingPredicate:[NSPredicate predicateWithFormat:@"toast != nil"]].count) {
      NSLog(@"FAIL RN footer refresh state"); failures++;
    }
    WaitAsync(^BOOL{
      return [[panel valueForKey:@"state"][@"currentLocationStatus"] isEqual:@"GPS 수신 대기"];
    }, NSDate.timeIntervalSinceReferenceDate + 3, ^(BOOL expired) {
      if (!expired || [[panel valueForKey:@"state"][@"currentLocationName"] length]) { NSLog(@"FAIL location did not expire"); failures++; }
      [KNNaviBottomPanel surfaceAction:token action:@"recenter" value:nil];
      if (mapAction.calls != 1 || [[controller valueForKey:@"mapDetached"] boolValue]) { NSLog(@"FAIL recenter did not restore footer"); failures++; }
      CGRect portraitBounds = controller.view.bounds;
      controller.view.bounds = CGRectMake(0, 0, 844, 390);
      [controller viewDidLayoutSubviews];
      CGRect landscapeFooter = panel.frame;
      CGRect safeLandscape = UIEdgeInsetsInsetRect(controller.view.bounds, controller.view.safeAreaInsets);
      [controller setBottomMenuVisible:NO];
      if (!panel.landscape || fabs(panel.menuView.center.x - CGRectGetMidX(safeLandscape)) > 0.5 ||
          fabs(panel.menuView.transform.tx) > 0.5 ||
          fabs(CGRectGetMinY(panel.menuView.frame) - CGRectGetHeight(controller.view.bounds)) > 0.5) {
        NSLog(@"FAIL landscape guide menu must slide vertically from the center of the bottom edge"); failures++;
      }
      [KNNaviBottomPanel surfaceAction:token action:@"lookupOverlay" value:@2];
      [controller.view layoutIfNeeded];
      if (!panel.lookupFullWidth || panel.lookupToBottom || fabs(CGRectGetMaxY(panel.frame) - CGRectGetMaxY(landscapeFooter)) > 0.5) {
        NSLog(@"FAIL older lookup action must keep the original bottom edge"); failures++;
      }
      [KNNaviBottomPanel surfaceAction:token action:@"lookupOverlay" value:@0];
      [KNNaviBottomPanel surfaceAction:token action:@"lookupOverlay" value:@3];
      [controller.view layoutIfNeeded];
      [KNNaviBottomPanel surfaceAction:token action:@"menu" value:nil];
      NSDictionary *lookupFooter = [KNNaviBottomPanel connectSurface:token menu:NO];
      if (fabs([lookupFooter[@"lookupLeftInset"] doubleValue] - CGRectGetMinX(landscapeFooter)) > 0.5 ||
          fabs([lookupFooter[@"lookupRightInset"] doubleValue] -
               (CGRectGetWidth(controller.view.bounds) - CGRectGetMaxX(landscapeFooter))) > 0.5 ||
          fabs([lookupFooter[@"lookupBottomInset"] doubleValue] -
               (CGRectGetHeight(controller.view.bounds) - CGRectGetMaxY(landscapeFooter))) > 0.5) {
        NSLog(@"FAIL expanded guide lookup must report original footer margins"); failures++;
      }
      if (!panel.lookupOpen || !panel.lookupFullWidth || !panel.lookupToBottom || panel.expanded ||
          CGRectGetMinX(panel.frame) != 0 || CGRectGetWidth(panel.frame) != CGRectGetWidth(controller.view.bounds) ||
          ![panel pointInside:CGPointMake(CGRectGetMidX(panel.bounds), 1) withEvent:nil] ||
          fabs(CGRectGetMaxY(panel.frame) - CGRectGetHeight(controller.view.bounds)) > 0.5 ||
          CGRectGetHeight(panel.frame) <= CGRectGetHeight(landscapeFooter)) {
        NSLog(@"FAIL guide lookup should occupy the existing guide surface"); failures++;
      }
      [KNNaviBottomPanel surfaceAction:token action:@"lookupOverlay" value:@0];
      [controller.view layoutIfNeeded];
      if (panel.lookupOpen || panel.lookupFullWidth || panel.lookupToBottom || !CGRectEqualToRect(landscapeFooter, panel.frame)) {
        NSLog(@"FAIL guide lookup surface did not close"); failures++;
      }
      lookupFooter = [KNNaviBottomPanel connectSurface:token menu:NO];
      if ([lookupFooter[@"lookupLeftInset"] doubleValue] != 0 || [lookupFooter[@"lookupRightInset"] doubleValue] != 0 ||
          [lookupFooter[@"lookupBottomInset"] doubleValue] != 0) {
        NSLog(@"FAIL closing guide lookup must clear all margins"); failures++;
      }
      [KNNaviBottomPanel surfaceAction:token action:@"shortcutsSurface" value:@5];
      [controller.view layoutIfNeeded];
      CGRect stableFooter = panel.frame;
      UIEdgeInsets stableInsets = panel.lookupContentInsets;
      if (!panel.stableLookupHost || CGRectGetWidth(stableFooter) != CGRectGetWidth(controller.view.bounds) ||
          CGRectGetMaxY(stableFooter) != CGRectGetHeight(controller.view.bounds)) {
        NSLog(@"FAIL the stable lookup host should fill the screen before opening"); failures++;
      }
      [KNNaviBottomPanel surfaceAction:token action:@"lookupOverlay" value:@3];
      [controller.view layoutIfNeeded];
      if (!panel.lookupOpen || !CGRectEqualToRect(panel.frame, stableFooter) ||
          !UIEdgeInsetsEqualToEdgeInsets(panel.lookupContentInsets, stableInsets)) {
        NSLog(@"FAIL opening lookup should not move the guide host or its content"); failures++;
      }
      [KNNaviBottomPanel surfaceAction:token action:@"lookupOverlay" value:@0];
      [controller.view layoutIfNeeded];
      if (panel.lookupOpen || !CGRectEqualToRect(panel.frame, stableFooter) ||
          !UIEdgeInsetsEqualToEdgeInsets(panel.lookupContentInsets, stableInsets) ||
          [panel pointInside:CGPointMake(CGRectGetMidX(panel.bounds), 1) withEvent:nil]) {
        NSLog(@"FAIL closing lookup should restore map touches without moving the guide host"); failures++;
      }
      controller.view.bounds = portraitBounds;
      [controller viewDidLayoutSubviews];
      CGRect footerFrame = panel.frame;
      NSTimeInterval openedAt = NSDate.timeIntervalSinceReferenceDate;
      [KNNaviBottomPanel surfaceAction:token action:@"menu" value:nil];
      WaitAsync(^BOOL{
        return NSDate.timeIntervalSinceReferenceDate - openedAt >= 0.3 && panel.expanded && !panel.menuView.hidden &&
          CGAffineTransformIsIdentity(panel.menuView.transform);
      }, NSDate.timeIntervalSinceReferenceDate + 2, ^(BOOL expanded) {
        CGRect safe = UIEdgeInsetsInsetRect(controller.view.bounds, controller.view.safeAreaInsets);
        CGFloat sheetWidth = panel.landscape
          ? MIN(KNNaviLandscapePanelWidth, CGRectGetWidth(safe) - 24 - KNNaviLandscapePanelRightGap)
          : CGRectGetWidth(controller.view.bounds);
        CGFloat sheetX = CGRectGetMidX(safe) - sheetWidth / 2;
        if (!expanded || !panel.menuView.accessibilityViewIsModal || height != (panel.landscape ? 166 : 280) ||
            !CGRectEqualToRect(footerFrame, panel.frame) ||
            fabs(CGRectGetMaxY(panel.menuView.frame) - controller.view.bounds.size.height) > 0.5 ||
            fabs(CGRectGetMinX(panel.menuView.frame) - sheetX) > 0.5 ||
            fabs(CGRectGetWidth(panel.menuView.bounds) - sheetWidth) > 0.5) {
          NSLog(@"FAIL separate native sheet expanded=%d landscape=%d height=%g footer=%@ -> %@ sheet=%@",
            expanded, panel.landscape, height, NSStringFromCGRect(footerFrame),
            NSStringFromCGRect(panel.frame), NSStringFromCGRect(panel.menuView.frame)); failures++;
        }
        [panel showToast:@"메뉴 안내"];
        if (![surfaceEvents.lastObject[@"menu"] boolValue] || ![surfaceEvents.lastObject[@"toast"] isEqual:@"메뉴 안내"]) failures++;
        [KNNaviBottomPanel surfaceAction:token action:@"voice" value:nil];
        [KNNaviBottomPanel surfaceAction:token action:@"volume" value:@0.35];
        [KNNaviBottomPanel surfaceAction:token action:@"volume" value:@0];
        [KNNaviBottomPanel surfaceAction:token action:@"volume" value:@1.5];
        [KNNaviBottomPanel surfaceAction:token action:@"end" value:nil];
        WaitAsync(^BOOL{ return panel.menuView.hidden; }, NSDate.timeIntervalSinceReferenceDate + 2, ^(BOOL closed) {
          if (!closed || ![actions isEqual:@[@"ready", @"recenter", @"volume", @"volume", @"volume", @"end"]] ||
              fabs(volume - 1) > 0.001) { NSLog(@"FAIL RN actions %@ volume=%f", actions, volume); failures++; }
          [mapLocks restore];
          if (current.hidden || zoom.hidden || mapStyle.hidden) { NSLog(@"FAIL map controls fallback restore"); failures++; }
          [current removeTarget:mapAction action:@selector(recenter:) forControlEvents:UIControlEventTouchUpInside];
          if ([mapLocks hideMapControlsIn:map] || current.hidden || zoom.hidden || mapStyle.hidden) { NSLog(@"FAIL missing recenter event hid native controls"); failures++; }
          [panel invalidate];
          [KNNaviBottomPanel surfaceAction:token action:@"refresh" value:nil];
          if ([KNNaviBottomPanel connectSurface:token menu:NO] || actions.count != 6 || failure) failures++;
          [panel removeFromSuperview]; [panel.menuView removeFromSuperview];
          [controller setValue:nil forKey:@"bottomPanel"];
          [controller willMoveToParentViewController:nil]; [controller.view removeFromSuperview]; [controller removeFromParentViewController];
          [KNNaviBottomPanel setSurfaceFactory:nil event:nil];
          FallbackControllerProbe *fallback = [FallbackControllerProbe new];
          SessionViewProbe *view = [SessionViewProbe new];
          view.bottomView = [UIView new]; view.menuView = [UIView new];
          fallback.naviView = (id)view;
          [window.rootViewController addChildViewController:fallback];
          fallback.view.frame = window.bounds; [window.rootViewController.view addSubview:fallback.view];
          [fallback didMoveToParentViewController:window.rootViewController];
          [fallback startObservingBottomView];
          [fallback installBottomPanel];
          KNNaviBottomPanel *unavailable = [fallback valueForKey:@"bottomPanel"];
          WaitAsync(^BOOL{ return unavailable.failed; }, NSDate.timeIntervalSinceReferenceDate + 2, ^(BOOL failed) {
            [fallback.view layoutIfNeeded];
            UILabel *time = [unavailable valueForKey:@"fallbackTime"];
            UILabel *distance = [unavailable valueForKey:@"fallbackDistance"];
            if (!failed || unavailable.ready || unavailable.hidden || !view.bottomView.hidden || !view.menuView.hidden ||
                !time.hidden || ![distance.attributedText.string isEqual:@"안내 준비 중"]) {
              NSLog(@"FAIL app fallback visibility or initial state"); failures++;
            }
            PreviewTripProbe *lostSurfaceTrip = [PreviewTripProbe new];
            lostSurfaceTrip.remainTime = 3661; lostSurfaceTrip.remainDist = 1250;
            lostSurfaceTrip.goal = [[KNPOI alloc] initWithName:@"도착 카페" x:300000 y:400000];
            PreviewGuidanceProbe *lostSurfaceGuide = [PreviewGuidanceProbe new];
            lostSurfaceGuide.trip = lostSurfaceTrip;
            [fallback setValue:lostSurfaceTrip forKey:@"trip"];
            [fallback setValue:lostSurfaceGuide forKey:@"guidance"];
            [fallback setValue:@"테헤란로" forKey:@"currentLocationName"];
            [fallback setValue:NSDate.date forKey:@"currentLocationAt"];
            [fallback setValue:NSDate.date forKey:@"currentLocationGPSAt"];
            [fallback setValue:@YES forKey:@"currentRoadAvailable"];
            [fallback updateBottomPanel];
            UILabel *place = [unavailable valueForKey:@"fallbackPlace"];
            UIButton *fallbackEnd = [unavailable valueForKey:@"fallbackEnd"];
            NSMutableDictionary *guiding = [[unavailable valueForKey:@"state"] mutableCopy], *ended = [guiding mutableCopy];
            ended[@"arrived"] = @YES;
            [unavailable updateState:ended];
            if (fallbackEnd.hidden || ![[unavailable valueForKey:@"fallbackRefresh"] isHidden] || ![place.text isEqualToString:@"도착 카페"] ||
                ![place.accessibilityLabel isEqualToString:@"목적지 도착 카페"] || !distance.superview.hidden) { NSLog(@"FAIL fallback arrival bar"); failures++; }
            ended[@"goalAddress"] = @"서울 강남구 테스트로 1";
            [unavailable updateState:ended];
            [unavailable layoutIfNeeded];
            CGFloat endWidth = [fallbackEnd.titleLabel.text sizeWithAttributes:@{NSFontAttributeName:fallbackEnd.titleLabel.font}].width;
            if (![place.text isEqualToString:@"서울 강남구 테스트로 1"] || ![place.accessibilityLabel isEqualToString:@"목적지 서울 강남구 테스트로 1"] ||
                fallbackEnd.titleLabel.font.pointSize < 17 || endWidth > CGRectGetWidth(fallbackEnd.bounds)) {
              NSLog(@"FAIL fallback arrival address or end button %@ %g/%g", place.text, endWidth, CGRectGetWidth(fallbackEnd.bounds)); failures++;
            }
            [ended removeObjectForKey:@"goalAddress"]; ended[@"goalName"] = @" ";
            [unavailable updateState:ended];
            if (![place.text isEqualToString:@"목적지"] || ![place.accessibilityLabel isEqualToString:@"목적지"]) {
              NSLog(@"FAIL fallback arrival without a name"); failures++;
            }
            NSMutableDictionary *addressed = [guiding mutableCopy];
            addressed[@"goalAddress"] = @"서울 강남구 테스트로 1";
            [unavailable updateState:addressed];
            if (![place.text isEqualToString:@"도착 카페"]) { NSLog(@"FAIL fallback showed the address while guiding"); failures++; }
            [unavailable updateState:guiding];
            if (!fallbackEnd.hidden || distance.superview.hidden) { NSLog(@"FAIL fallback bar did not return to guidance"); failures++; }
            NSTimer *first = [unavailable valueForKey:@"fallbackPlaceTimer"];
            if (![place.text isEqualToString:@"도착 카페"] || !first || first.fireDate.timeIntervalSinceNow < 4.8 || first.fireDate.timeIntervalSinceNow > 5.01) {
              NSLog(@"FAIL fallback did not start a five-second place cycle"); failures++;
            }
            [first fire];
            NSTimer *second = [unavailable valueForKey:@"fallbackPlaceTimer"];
            if (![place.text isEqualToString:@"테헤란로"] || !second || second == first) {
              NSLog(@"FAIL fallback did not show current road"); failures++;
            }
            [fallback setValue:@"역삼로" forKey:@"currentLocationName"];
            [fallback updateBottomPanel];
            if (![place.text isEqualToString:@"테헤란로"] || second != [unavailable valueForKey:@"fallbackPlaceTimer"]) {
              NSLog(@"FAIL fallback restarted the place cycle after a GPS update"); failures++;
            }
            [second fire];
            if (![place.text isEqualToString:@"도착 카페"]) {
              NSLog(@"FAIL fallback did not resume the destination label"); failures++;
            }
            [[unavailable valueForKey:@"fallbackPlaceTimer"] fire];
            if (![place.text isEqualToString:@"역삼로"]) {
              NSLog(@"FAIL fallback did not show the latest road in the next cycle"); failures++;
            }
            [fallback.view layoutIfNeeded];
            NSAttributedString *metrics = distance.attributedText;
            UIFont *value = [metrics attribute:NSFontAttributeName atIndex:0 effectiveRange:NULL];
            UIFont *unit = [metrics attribute:NSFontAttributeName atIndex:3 effectiveRange:NULL];
            if (time.hidden || ![time.attributedText.string isEqual:@"1시간2분"] || ![metrics.string isEqual:@"1.3km"] ||
                ![value.fontName isEqual:@"Pretendard-Bold"] || ![unit.fontName isEqual:@"Pretendard-SemiBold"] ||
                fabs(value.pointSize - 28) > 0.01 || fabs(unit.pointSize - 18) > 0.01 ||
                ![[metrics attribute:NSKernAttributeName atIndex:0 effectiveRange:NULL] isEqual:@(-0.6)] ||
                ![[metrics attribute:NSKernAttributeName atIndex:3 effectiveRange:NULL] isEqual:@0]) {
              NSLog(@"FAIL fallback metric typography %@ %@ %@ %@", time.attributedText.string, metrics.string, value, unit); failures++;
            }
            NSDictionary<NSNumber *, NSString *> *distances = @{@50:@"50m", @950:@"940m", @1200:@"1.2km", @12500:@"12.5km", @123400:@"123.4km"};
            for (NSNumber *meters in distances) {
              NSMutableDictionary *longTrip = [guiding mutableCopy];
              longTrip[@"remainingDistance"] = meters; longTrip[@"remainingTime"] = @45240;
              [unavailable updateState:longTrip];
              [unavailable layoutIfNeeded];
              CGFloat needed = distance.attributedText.size.width, width = CGRectGetWidth(distance.bounds);
              NSLog(@"FALLBACK_DISTANCE %@ width=%g/%g", distance.attributedText.string, needed, width);
              if (![distance.attributedText.string isEqual:distances[meters]] || width < needed * distance.minimumScaleFactor) {
                NSLog(@"FAIL fallback clips the remaining distance %@", distances[meters]); failures++;
              }
            }
            [unavailable updateState:guiding];
            [unavailable layoutIfNeeded];
            UIButton *refresh = [unavailable valueForKey:@"fallbackRefresh"];
            UIView *bar = [unavailable valueForKey:@"fallbackBar"];
            UIStackView *row = (UIStackView *)bar.subviews.firstObject;
            UIButton *menu = (UIButton *)row.arrangedSubviews.lastObject;
            CGRect leftHit = [refresh convertRect:refresh.bounds toView:bar];
            CGRect rightHit = [menu convertRect:menu.bounds toView:bar];
            if (fabs(CGRectGetMinX(leftHit) - 4) > 0.01 ||
                fabs(CGRectGetWidth(bar.bounds) - CGRectGetMaxX(rightHit) - 4) > 0.01 ||
                MIN(CGRectGetWidth(leftHit), CGRectGetHeight(leftHit)) < 44 ||
                MIN(CGRectGetWidth(rightHit), CGRectGetHeight(rightHit)) < 44) {
              NSLog(@"FAIL fallback edge control frames %@ %@", NSStringFromCGRect(leftHit), NSStringFromCGRect(rightHit)); failures++;
            }
            NSLog(@"GUIDE_FALLBACK_EDGES left=%@ right=%@ barWidth=%g",
                  NSStringFromCGRect(leftHit), NSStringFromCGRect(rightHit), CGRectGetWidth(bar.bounds));
            [refresh sendActionsForControlEvents:UIControlEventTouchUpInside];
            if (fallback.refreshCalls != 1 || [unavailable pointInside:CGPointMake(40, 12) withEvent:nil]) {
              NSLog(@"FAIL fallback refresh or touch-through"); failures++;
            }
            [fallback naviViewScreenState:DriveTouch];
            if (!unavailable.hidden) { NSLog(@"FAIL fallback remained visible while browsing"); failures++; }
            [fallback naviViewScreenState:DriveNormal];
            lostSurfaceGuide.trip = nil;
            NSTimer *beforeArrival = [unavailable valueForKey:@"fallbackPlaceTimer"];
            [fallback showArrivalUIWithMessage:@"목적지 주변입니다."];
            UIButton *arrivedEnd = [unavailable valueForKey:@"fallbackEnd"];
            if (![place.text isEqualToString:@"도착 카페"] || arrivedEnd.hidden || !distance.superview.hidden || !refresh.hidden) {
              NSLog(@"FAIL fallback arrival place=%@ timer=%d", place.text, beforeArrival.valid); failures++;
            }
            [unavailable updateState:@{@"goalName":@"도착 카페", @"currentLocationName":@"역삼로",
              @"status":@"경로를 찾고 있어요", @"remainingTime":@3661, @"remainingDistance":@1250}];
            if (![place.text isEqualToString:@"도착 카페"] || [unavailable valueForKey:@"fallbackPlaceTimer"]) {
              NSLog(@"FAIL fallback alternated its label while finding a return route"); failures++;
            }
            NSLog(@"GUIDE_FALLBACK_PLACE_CYCLE cycle=5s arrivalAndRecovery=goal");
            if (unavailable.hidden || ![time.attributedText.string isEqual:@"1시간2분"] ||
                ![distance.attributedText.string isEqual:@"1.3km"]) {
              NSLog(@"FAIL fallback lost last arrival metrics"); failures++;
            }
            NSLog(@"GUIDE_FALLBACK_READY value=%g unit=%g time=%@ distance=%@",
                  value.pointSize, unit.pointSize, time.attributedText.string, distance.attributedText.string);
            GPSProbe *arrived = [GPSProbe new];
            arrived.valid = YES; arrived.posTrust = YES;
            arrived.timestamp = NSDate.date; arrived.pos = DoublePointMake(300000,400000);
            LocationGuideProbe *terminalLocation = [LocationGuideProbe new];
            terminalLocation.gpsOrigin = arrived;
            lostSurfaceGuide.locationGuide = terminalLocation;
            lostSurfaceGuide.guideState = KNGuideState_OnSafetyGuide;
            [fallback guidanceGuideEnded:(id)lostSurfaceGuide];
            if (!distance.superview.hidden || arrivedEnd.hidden) {
              NSLog(@"FAIL UIKit fallback kept the trip summary after arrival"); failures++;
            }
            [unavailable invalidate];
            [fallback willMoveToParentViewController:nil]; [fallback.view removeFromSuperview]; [fallback removeFromParentViewController];
            completion(failures);
          });
        });
      });
    });
}



// SDK/서버 요청 없이 실제 앱 소유 유형 시트의 표시와 완료 경계를 확인한다.
void RunKNNaviHazardSheetTests(UIWindow *window, void (^completion)(int)) {
  __block int failures = 0;
  NSArray *options = @[@{@"key":@"sand",@"label":@"모래·자갈"},@{@"key":@"oil",@"label":@"기름·미끄럼"},
    @{@"key":@"pothole",@"label":@"포트홀·파임"},@{@"key":@"rockfall",@"label":@"낙석·흙"},
    @{@"key":@"ice",@"label":@"결빙"},@{@"key":@"construction",@"label":@"공사 구간"},@{@"key":@"etc",@"label":@"기타 위험"}];
  __block NSUInteger calls = 0; __block NSInteger picked = -2;
  KNNaviHazardSheet *sheet = [[KNNaviHazardSheet alloc] initWithOptions:options completion:^(NSInteger index) { calls++; picked = index; }];
  [window.rootViewController presentViewController:sheet animated:NO completion:nil];
  NSTimeInterval opened = NSDate.timeIntervalSinceReferenceDate;
  WaitAsync(^BOOL{ return NSDate.timeIntervalSinceReferenceDate-opened>0.3 && sheet.view.window != nil; },NSDate.timeIntervalSinceReferenceDate+2,^(BOOL visible) {
    UIView *body = [sheet valueForKey:@"sheet"];
    UIStackView *grid = [sheet valueForKey:@"grid"];
    NSMutableArray<UIButton *> *buttons = [NSMutableArray new];
    for (UIStackView *row in grid.arrangedSubviews) for (UIView *view in row.arrangedSubviews) if ([view isKindOfClass:UIButton.class]) [buttons addObject:(id)view];
    UIButton *cancel = [sheet valueForKey:@"cancelButton"];
    if (!visible || buttons.count != 7 || !body.accessibilityViewIsModal ||
        fabs(CGRectGetMaxY(body.frame)-sheet.view.bounds.size.height)>0.5 ||
        CGRectGetMaxY(cancel.frame)>body.bounds.size.height-body.safeAreaInsets.bottom) { NSLog(@"FAIL custom hazard sheet layout"); failures++; }
    UIGraphicsImageRenderer *renderer = [[UIGraphicsImageRenderer alloc] initWithBounds:window.bounds];
    UIImage *image = [renderer imageWithActions:^(UIGraphicsImageRendererContext *context) { [window drawViewHierarchyInRect:window.bounds afterScreenUpdates:YES]; }];
    NSString *path = [NSSearchPathForDirectoriesInDomains(NSDocumentDirectory,NSUserDomainMask,YES).firstObject stringByAppendingPathComponent:@"hazard-sheet.png"];
    [UIImagePNGRepresentation(image) writeToFile:path atomically:YES];
    [buttons[4] sendActionsForControlEvents:UIControlEventTouchUpInside];
    // 선택 닫힘 도중 안내가 끝나면 취소가 우선하고 promise는 한 번만 끝난다.
    __block BOOL navigationEnded = NO;
    [sheet cancelForNavigationEnd:^{ navigationEnded = YES; }];
    WaitAsync(^BOOL{ return navigationEnded && window.rootViewController.presentedViewController == nil; },NSDate.timeIntervalSinceReferenceDate+2,^(BOOL closed) {
      if (!closed || calls != 1 || picked != -1) { NSLog(@"FAIL hazard navigation-end cancellation"); failures++; }
      __block NSUInteger secondCalls = 0; __block NSInteger secondPick = -2;
      KNNaviHazardSheet *next = [[KNNaviHazardSheet alloc] initWithOptions:options completion:^(NSInteger index) { secondCalls++; secondPick = index; }];
      [window.rootViewController presentViewController:next animated:NO completion:nil];
      UIStackView *nextGrid = [next valueForKey:@"grid"];
      UIButton *ice = (id)((UIStackView *)nextGrid.arrangedSubviews[2]).arrangedSubviews.firstObject;
      [ice sendActionsForControlEvents:UIControlEventTouchUpInside]; [ice sendActionsForControlEvents:UIControlEventTouchUpInside];
      WaitAsync(^BOOL{ return window.rootViewController.presentedViewController == nil; },NSDate.timeIntervalSinceReferenceDate+2,^(BOOL selected) {
        if (!selected || secondCalls != 1 || secondPick != 4) { NSLog(@"FAIL hazard choice duplicate/index"); failures++; }
        __block NSInteger escaped = -2;
        KNNaviHazardSheet *last = [[KNNaviHazardSheet alloc] initWithOptions:options completion:^(NSInteger index) { escaped = index; }];
        [window.rootViewController presentViewController:last animated:NO completion:nil];
        [last accessibilityPerformEscape];
        WaitAsync(^BOOL{ return window.rootViewController.presentedViewController == nil; },NSDate.timeIntervalSinceReferenceDate+2,^(BOOL cancelled) {
          if (!cancelled || escaped != -1) { NSLog(@"FAIL hazard accessibility cancellation"); failures++; }
          completion(failures);
        });
      });
    });
  });
}

#import "KNNaviGasLayer.h"
@interface GasFinishControllerProbe : KNNaviViewController @end
@implementation GasFinishControllerProbe
- (void)viewDidLoad { self.view.backgroundColor = UIColor.blackColor; }
- (void)viewDidAppear:(BOOL)animated {}
@end
@interface KNNaviGasLayer (GasTest)
- (void)requestForced:(BOOL)force;
@end
void RunKNNaviGasTests(UIWindow *window, void (^completion)(int)) {
  __block int failures=0; __block NSUInteger fetches=0;
  KNNaviGasLayer *locationLayer=[[KNNaviGasLayer alloc] initWithHost:window.rootViewController];
  locationLayer.isActive=^BOOL{ return YES; };
  // GPS가 아직 없을 때는 출발지를 사용하고 진행 응답은 요청을 완료시키지 않는다.
  KNNaviGasLayer *fallbackLayer=[[KNNaviGasLayer alloc] initWithHost:[UIViewController new]];
  fallbackLayer.isActive=^BOOL{ return YES; };
  fallbackLayer.getFallbackCenter=^NSDictionary *{ return @{@"latitude":@37.5,@"longitude":@127.0}; };
  [fallbackLayer requestForced:NO];
  NSString *fallbackID=fallbackLayer.context[@"requestId"];
  if (!fallbackID || ![fallbackLayer.context[@"latitude"] isEqual:@37.5]) { NSLog(@"FAIL start location fallback"); failures++; }
  [fallbackLayer applyResponse:@{@"requestId":fallbackID,@"progressRadius":@15000,@"foundCount":@2}];
  if (!fallbackLayer.context || ![[fallbackLayer valueForKey:@"loading"] boolValue] || [[fallbackLayer valueForKey:@"progressRadius"] integerValue]!=15000) { NSLog(@"FAIL gas progress completed request"); failures++; }
  NSDictionary *farGas=@{@"id":@"far",@"name":@"먼 저렴한 주유소",@"brand":@"GS",@"latitude":@37.6,@"longitude":@127.0,@"price":@1700,@"distance":@11000};
  NSDictionary *nearGas=@{@"id":@"near",@"name":@"가까운 주유소",@"brand":@"SK",@"latitude":@37.51,@"longitude":@127.0,@"price":@1800,@"distance":@1100};
  UIViewController *progressSheet=[NSClassFromString(@"KNNaviGasSheet") new];
  [progressSheet setValue:fallbackLayer forKey:@"owner"]; [fallbackLayer setValue:progressSheet forKey:@"sheet"]; [progressSheet loadViewIfNeeded];
  if (![[progressSheet valueForKey:@"status"] text] || ![[[progressSheet valueForKey:@"status"] text] containsString:@"15km"]) { NSLog(@"FAIL gas loading radius text"); failures++; }
  NSMutableArray *manyGas=[NSMutableArray arrayWithObjects:farGas,nearGas,nil];
  for (NSInteger i=0;i<48;i++) [manyGas addObject:@{@"id":[NSString stringWithFormat:@"middle-%ld",(long)i],@"name":@"주유소",@"brand":@"SK",@"latitude":@(37.52+i*0.001),@"longitude":@127.0,@"price":@1900,@"distance":@5000}];
  [fallbackLayer applyResponse:@{@"requestId":fallbackID,@"stations":manyGas,@"radius":@30000}];
  NSArray *fallbackStations=[fallbackLayer valueForKey:@"stations"];
  if (fallbackStations.count!=40 || ![fallbackStations.firstObject[@"id"] isEqual:@"near"]) { NSLog(@"FAIL expanded gas radius/distance sort"); failures++; }
  [fallbackLayer setValue:@YES forKey:@"priceSort"]; [fallbackLayer requestForced:NO];
  if (![[fallbackLayer valueForKey:@"stations"][0][@"id"] isEqual:@"far"]) { NSLog(@"FAIL gas price sort"); failures++; }
  [fallbackLayer requestForced:YES];
  [fallbackLayer applyResponse:@{@"requestId":fallbackLayer.context[@"requestId"],@"stations":@[],@"radius":@30000}];
  if (![[[progressSheet valueForKey:@"status"] text] containsString:@"30km까지 검색했지만"]) { NSLog(@"FAIL 30km detailed empty text"); failures++; }
  [fallbackLayer invalidate];
  __block double cacheLatitude=37.5;
  __block NSInteger cacheFetches=0;
  KNNaviGasLayer *movingCache=[[KNNaviGasLayer alloc] initWithHost:[UIViewController new]];
  movingCache.isActive=^BOOL{ return YES; };
  movingCache.getFallbackCenter=^NSDictionary *{ return @{@"latitude":@(cacheLatitude),@"longitude":@127.0}; };
  movingCache.onFetch=^{ cacheFetches++; }; [movingCache requestForced:NO];
  NSMutableArray *edgeStations=[NSMutableArray new];
  for (NSInteger i=0;i<5;i++) [edgeStations addObject:@{@"id":[NSString stringWithFormat:@"edge-%ld",(long)i],@"name":@"경계 주유소",@"brand":@"SK",@"latitude":@37.544,@"longitude":@127.0,@"price":@1800,@"distance":@4890}];
  [movingCache applyResponse:@{@"requestId":movingCache.context[@"requestId"],@"stations":edgeStations,@"radius":@5000}];
  cacheLatitude=37.495; [movingCache requestForced:NO];
  if (cacheFetches!=2 || !movingCache.context) { NSLog(@"FAIL cache fewer than five did not re-search"); failures++; }
  [movingCache applyResponse:@{@"requestId":movingCache.context[@"requestId"],@"stations":edgeStations,@"radius":@5000,
    @"fetchedAt":@((NSDate.date.timeIntervalSince1970-3000)*1000),@"expiresAt":@((NSDate.date.timeIntervalSince1970+600)*1000)}];
  NSDictionary *agedEntry=[movingCache valueForKey:@"cache"][@"B027"];
  NSTimeInterval remaining=[agedEntry[@"expiresAt"] timeIntervalSinceNow];
  if (remaining<595 || remaining>601) { NSLog(@"FAIL aged price TTL reset on receipt"); failures++; }
  [movingCache requestForced:YES];
  [movingCache applyResponse:@{@"requestId":movingCache.context[@"requestId"],@"stations":edgeStations,@"radius":@5000,@"partial":@YES,
    @"fetchedAt":@(NSDate.date.timeIntervalSince1970*1000),@"expiresAt":@((NSDate.date.timeIntervalSince1970+3600)*1000)}];
  NSDictionary *partialEntry=[movingCache valueForKey:@"cache"][@"B027"];
  if ([partialEntry[@"expiresAt"] timeIntervalSinceNow]>61) { NSLog(@"FAIL partial cache got normal TTL"); failures++; }
  [movingCache requestForced:YES];
  [movingCache applyResponse:@{@"requestId":movingCache.context[@"requestId"],@"stations":@[],@"radius":@30000,
    @"fetchedAt":@(NSDate.date.timeIntervalSince1970*1000),@"expiresAt":@((NSDate.date.timeIntervalSince1970+3600)*1000)}];
  NSDictionary *emptyEntry=[movingCache valueForKey:@"cache"][@"B027"];
  if ([emptyEntry[@"expiresAt"] timeIntervalSinceNow]>301) { NSLog(@"FAIL empty cache got normal TTL"); failures++; }
  [movingCache invalidate];
  SessionControllerProbe *locationController=[SessionControllerProbe new]; locationController.gasLayer=locationLayer;
  [locationController setValue:@YES forKey:@"carThemeApplied"];
  GPSProbe *raw=[GPSProbe new]; raw.valid=YES; raw.posTrust=NO; raw.timestamp=NSDate.date;
  IntPoint coordinate=[[KNSDK sharedInstance] convertWGS84ToKATECWithLongitude:127 latitude:37.5];
  raw.pos=DoublePointMake(coordinate.x,coordinate.y);
  LocationGuideProbe *locationGuide=[LocationGuideProbe new]; locationGuide.gpsOrigin=raw;
  [KNSDKBridge setLocationUseAllowed:YES];
  [locationController guidance:nil didUpdateLocation:(id)locationGuide];
  if (locationLayer.context) { NSLog(@"FAIL gas search fetched before menu opened"); failures++; }
  [locationLayer requestForced:NO];
  if (!locationLayer.context || [locationController usableRecoveryGPS:(id)raw]) { NSLog(@"FAIL search GPS guard or route trust"); failures++; }
  [locationLayer invalidate]; [KNSDKBridge setLocationUseAllowed:NO];
  KNNaviGasLayer *layer=[[KNNaviGasLayer alloc] initWithHost:window.rootViewController];
  layer.isActive=^BOOL{ return YES; }; layer.getGPS=^KNGPSData *{ return (id)raw; }; layer.onFetch=^{ fetches++; };
  [layer updateGPS:(id)raw];
  if (fetches) { NSLog(@"FAIL hidden gas search fetched automatically"); failures++; }
  [layer requestForced:NO]; NSString *first=layer.context[@"requestId"];
  [layer requestForced:YES]; NSString *second=layer.context[@"requestId"];
  NSDictionary *station=@{@"id":@"gas-one",@"name":@"모토맵 테스트 주유소",@"brand":@"GS칼텍스",@"latitude":@37.5,@"longitude":@127.0,@"price":@1785,@"distance":@1200};
  [layer applyResponse:@{@"requestId":first,@"stations":@[station]}];
  if ([[layer valueForKey:@"stations"] count]) { NSLog(@"FAIL stale gas response"); failures++; }
  [layer applyResponse:@{@"requestId":second,@"stations":@[station],@"canAddVia":@YES}];
  [layer showSearch];
  if (fetches!=2 || [[layer valueForKey:@"loading"] boolValue] || [[layer valueForKey:@"stations"] count]!=1) { NSLog(@"FAIL gas cached reopen reloads"); failures++; }
  dispatch_after(dispatch_time(DISPATCH_TIME_NOW,0.4*NSEC_PER_SEC),dispatch_get_main_queue(),^{
    UIViewController *sheet=[layer valueForKey:@"sheet"];
    UITableView *table=[sheet valueForKey:@"table"];
    UIView *body=[sheet valueForKey:@"sheet"];
    if (sheet.modalPresentationStyle!=UIModalPresentationOverFullScreen || sheet.navigationController || !body.accessibilityViewIsModal ||
        fabs(CGRectGetMaxY(body.frame)-sheet.view.bounds.size.height)>0.5) { NSLog(@"FAIL custom gas sheet layout"); failures++; }
    [table.delegate tableView:table didSelectRowAtIndexPath:[NSIndexPath indexPathForRow:0 inSection:0]];
    if (![sheet valueForKey:@"station"]) { NSLog(@"FAIL gas search row selection"); failures++; }
    [(UIButton *)[sheet valueForKey:@"backButton"] sendActionsForControlEvents:UIControlEventTouchUpInside];
    UIStackView *fuel=[sheet valueForKey:@"fuel"];
    [(UIButton *)fuel.arrangedSubviews.lastObject sendActionsForControlEvents:UIControlEventTouchUpInside];
    if (fetches!=3 || ![layer.context[@"prod"] isEqual:@"B034"]) { NSLog(@"FAIL new fuel query"); failures++; }
    [layer applyResponse:@{@"requestId":layer.context[@"requestId"],@"stations":@[station],@"canAddVia":@YES}];
    [(UIButton *)fuel.arrangedSubviews.firstObject sendActionsForControlEvents:UIControlEventTouchUpInside];
    [(UIButton *)fuel.arrangedSubviews.lastObject sendActionsForControlEvents:UIControlEventTouchUpInside];
    if (fetches!=3 || [[layer valueForKey:@"loading"] boolValue]) { NSLog(@"FAIL fuel cache not reused"); failures++; }
    [(UIButton *)[sheet valueForKey:@"refreshButton"] sendActionsForControlEvents:UIControlEventTouchUpInside];
    if (fetches!=4 || [[layer valueForKey:@"stations"] count]!=1) { NSLog(@"FAIL refresh cleared valid gas rows"); failures++; }
    [layer applyResponse:@{@"requestId":layer.context[@"requestId"],@"error":@"unavailable"}];
    if ([[layer valueForKey:@"stations"] count]!=1 || ![[layer valueForKey:@"errorMessage"] containsString:@"이전 조회"]) { NSLog(@"FAIL refresh failure lost usable cache"); failures++; }
    UIGraphicsImageRenderer *renderer=[[UIGraphicsImageRenderer alloc] initWithBounds:window.bounds];
    UIImage *image=[renderer imageWithActions:^(UIGraphicsImageRendererContext *context){ [window drawViewHierarchyInRect:window.bounds afterScreenUpdates:YES]; }];
    NSString *path=[NSSearchPathForDirectoriesInDomains(NSDocumentDirectory,NSUserDomainMask,YES).firstObject stringByAppendingPathComponent:@"gas-sheet.png"];
    [UIImagePNGRepresentation(image) writeToFile:path atomically:YES];
    [(UIButton *)[sheet valueForKey:@"backButton"] sendActionsForControlEvents:UIControlEventTouchUpInside];
    WaitAsync(^BOOL{ return !window.rootViewController.presentedViewController; },NSDate.timeIntervalSinceReferenceDate+2,^(BOOL closed){
      [layer showSearch];
      if (!closed || fetches!=4 || [[layer valueForKey:@"loading"] boolValue]) { NSLog(@"FAIL close/reopen cache"); failures++; }
      // 만료·이동·무효 GPS는 캐시를 계속 성공 처리하지 않는다.
      NSMutableDictionary *cache=[layer valueForKey:@"cache"];
      NSMutableDictionary *expired=[cache[@"B034"] mutableCopy]; expired[@"at"]=[NSDate dateWithTimeIntervalSinceNow:-181]; expired[@"expiresAt"]=[NSDate dateWithTimeIntervalSinceNow:-1]; cache[@"B034"]=expired;
      [layer setValue:[NSDate dateWithTimeIntervalSinceNow:-181] forKey:@"requestedAt"];
      [layer requestForced:NO];
      if (fetches!=5 || [[layer valueForKey:@"stations"] count]) { NSLog(@"FAIL expired gas cache reused"); failures++; }
      [layer applyResponse:@{@"requestId":layer.context[@"requestId"],@"stations":@[station]}];
      raw.pos=DoublePointMake(coordinate.x+2000,coordinate.y); [layer updateGPS:(id)raw];
      if (fetches!=6 || [[layer valueForKey:@"stations"] count]) { NSLog(@"FAIL moved gas cache reused"); failures++; }
      raw.timestamp=[NSDate dateWithTimeIntervalSinceNow:-301]; [layer setValue:raw.timestamp forKey:@"gpsAt"];
      [(NSTimer *)[layer valueForKey:@"timer"] fire];
      if (cache.count || layer.context || [[layer valueForKey:@"stations"] count]) { NSLog(@"FAIL stale GPS retained gas cache"); failures++; }
      raw.timestamp=NSDate.date; raw.valid=NO;
      if ([KNNaviGasLayer isUsableSearchGPS:(id)raw]) { NSLog(@"FAIL invalid gas GPS accepted"); failures++; }
      raw.valid=YES; raw.pos=DoublePointMake(NAN,0);
      if ([KNNaviGasLayer isUsableSearchGPS:(id)raw]) { NSLog(@"FAIL nonfinite gas GPS accepted"); failures++; }
      [window.rootViewController dismissViewControllerAnimated:NO completion:^{
        [layer invalidate];
        if (layer.getGPS || cache.count || layer.context) { NSLog(@"FAIL gas cleanup"); failures++; }
        GasFinishControllerProbe *host=[GasFinishControllerProbe new]; host.modalPresentationStyle=UIModalPresentationOverFullScreen;
        [window.rootViewController presentViewController:host animated:NO completion:^{
          KNNaviGasLayer *finishing=[[KNNaviGasLayer alloc] initWithHost:host]; host.gasLayer=finishing;
          finishing.isActive=^BOOL{ return YES; }; [finishing showSearch];
          dispatch_after(dispatch_time(DISPATCH_TIME_NOW,0.4*NSEC_PER_SEC),dispatch_get_main_queue(),^{
            [host finish];
            WaitAsync(^BOOL{ return !window.rootViewController.presentedViewController; },NSDate.timeIntervalSinceReferenceDate+3,^(BOOL done){
              if (!done) { NSLog(@"FAIL gas modal navigation finish chain"); failures++; }
              completion(failures);
            });
          });
        }];
      }];
    });
  });
}
