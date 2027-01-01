#import "KNNaviTypography.h"
#import "KNNaviPresenter.h"
#import "KNNaviTheme.h"
#import "KNSDKBridge.h"
#import "KNNaviAudioFocus.h"
#import "KNNaviArrivalRecovery.h"
#import "KNNaviArrivalPrompt.h"
#import "KNNaviRouteView.h"
#import "KNNaviBottomPanel.h"
#import "KNNaviHiddenViews.h"
#import "KNNaviHazardSheet.h"
#import "KNNaviGasLayer.h"
#import "KNNaviTrafficBar.h"
#import "KNNaviLaneRules.h"
#import "KNNaviTrafficGate.h"
#import <KNSDK/KNSDK.h>
#import <KNSDK/KNNaviView.h>
#import <KNSDK/KNMapView.h>
#import <KNSDK/KNMapMarkerEventListener.h>
#import <KNSDK/KNMapCameraUpdate.h>
#import <KNSDK/KNMapUserLocation.h>
#import <objc/runtime.h>
#import <float.h>
#import <limits.h>
#import <stdlib.h>
#import <string.h>

// NAV-039: 1.2.10은 안내 음량·종료만 제공한다. SDK 재안내 성공 검증 후 재검토한다.
static const BOOL KNNaviGuideMenuActionsEnabled = NO;
static const BOOL KNNaviRouteEditingEnabled = YES;

// 원문·좌표를 오류 코드에 넣지 않는다. 실패 단계와 알려진 SDK 코드만 브리지로 보낸다.
static NSError *ManualRerouteError(NSString *stage, KNError *vendor, NSString *message) {
  NSString *domain = [@"E_KNSDK_RESUME_" stringByAppendingString:stage];
  if ([stage isEqualToString:@"TRIP"] || [stage isEqualToString:@"APPLY"]) {
    NSString *code = [KNSDKBridge errorCodeOf:vendor];
    BOOL known = code && [code rangeOfString:@"^([CG][0-9]{3}|[0-9]{5})$" options:NSRegularExpressionSearch].location != NSNotFound;
    domain = [domain stringByAppendingFormat:@"_%@", known ? code : @"UNKNOWN"];
  }
  return [NSError errorWithDomain:domain code:1 userInfo:@{NSLocalizedDescriptionKey:message}];
}

// SDK 위치가 없을 때 수동 재안내·전경 주소 표시가 공유하는 단발 위치 수신기다. 권한 요청은 하지 않는다.
@interface KNNaviManualPositionRequest : NSObject <CLLocationManagerDelegate>
@property(nonatomic, strong) CLLocationManager *manager;
@property(nonatomic, copy) void (^completion)(CLLocation *);
+ (BOOL)isUsableLocation:(CLLocation *)location;
- (void)start:(void (^)(CLLocation *))completion;
- (void)cancel;
@end
@implementation KNNaviManualPositionRequest
+ (BOOL)isUsableLocation:(CLLocation *)location {
  return location && CLLocationCoordinate2DIsValid(location.coordinate) &&
      isfinite(location.coordinate.latitude) && isfinite(location.coordinate.longitude) &&
      isfinite(location.horizontalAccuracy) && location.horizontalAccuracy >= 0 && location.horizontalAccuracy <= 100 &&
      location.timestamp && fabs(location.timestamp.timeIntervalSinceNow) <= 10;
}
- (void)cancel {
  [self.manager stopUpdatingLocation]; self.manager.delegate = nil; self.manager = nil; self.completion = nil;
}
- (void)resolve:(CLLocation *)location {
  void (^done)(CLLocation *) = self.completion;
  [self cancel]; if (done) done(location);
}
- (void)start:(void (^)(CLLocation *))completion {
  self.completion = completion;
  self.manager = [CLLocationManager new];
  CLAuthorizationStatus status = self.manager.authorizationStatus;
  if (![KNSDKBridge isLocationUseAllowed] ||
      (status != kCLAuthorizationStatusAuthorizedAlways && status != kCLAuthorizationStatusAuthorizedWhenInUse)) {
    [self resolve:nil]; return;
  }
  self.manager.delegate = self; self.manager.desiredAccuracy = kCLLocationAccuracyBest;
  [self.manager startUpdatingLocation];
  dispatch_after(dispatch_time(DISPATCH_TIME_NOW,8*NSEC_PER_SEC),dispatch_get_main_queue(),^{
    if (self.completion) [self resolve:nil];
  });
}
- (void)locationManager:(CLLocationManager *)manager didUpdateLocations:(NSArray<CLLocation *> *)locations {
  if (![KNSDKBridge isLocationUseAllowed]) { [self resolve:nil]; return; }
  for (CLLocation *location in locations.reverseObjectEnumerator) {
    if ([KNNaviManualPositionRequest isUsableLocation:location]) { [self resolve:location]; return; }
  }
}
- (void)locationManager:(CLLocationManager *)manager didFailWithError:(NSError *)error {
  if (error.code == kCLErrorDenied) [self resolve:nil];
}
@end

// KNSDK 1.12.14 는 이륜차 경로를 시작하거나 안전운행 화면으로 바꿀 때마다
// 비공개 carImageType: 에 2를 넘겨 bike_on/off 기본 캐릭터를 다시 선택한다.
// 알려진 상태 콜백 뒤에서 되돌리는 것만으로는 새 내부 전환이 생길 때마다 같은
// 회귀가 나고, 잠깐이라도 기본 캐릭터가 그려질 수 있다. 우리 지도 인스턴스만
// 커스텀 타입(0)으로 고정해 SDK 의 모든 선택 경로를 입구에서 막는다.
static char kMotoMapCustomCarLockKey;
static IMP gOriginalCarImageTypeImplementation = NULL;

static void MotoMapCarImageType(id mapView, SEL selector, NSUInteger imageType) {
  BOOL customCarLocked = [objc_getAssociatedObject(mapView, &kMotoMapCustomCarLockKey) boolValue];
  NSUInteger effectiveType = customCarLocked ? 0 : imageType;
  if (gOriginalCarImageTypeImplementation != NULL) {
    ((void (*)(id, SEL, NSUInteger))gOriginalCarImageTypeImplementation)(mapView,
                                                                          selector,
                                                                          effectiveType);
  }
}

static BOOL InstallMotoMapCarImageGuard(void) {
  static dispatch_once_t once;
  static BOOL installed = NO;
  dispatch_once(&once, ^{
    Class mapViewClass = NSClassFromString(@"KNNaviMapView");
    SEL selector = NSSelectorFromString(@"carImageType:");
    Method method = class_getInstanceMethod(mapViewClass, selector);
    if (method == NULL) return;

    // 비공개 메서드의 ABI 가 바뀐 SDK 에 잘못된 함수 포인터를 연결하지 않는다.
    char returnType[8] = { 0 };
    char argumentType[8] = { 0 };
    method_getReturnType(method, returnType, sizeof(returnType));
    method_getArgumentType(method, 2, argumentType, sizeof(argumentType));
    if (method_getNumberOfArguments(method) != 3 ||
        strcmp(returnType, @encode(void)) != 0 ||
        strcmp(argumentType, @encode(NSUInteger)) != 0) {
      return;
    }

    IMP originalImplementation = method_getImplementation(method);
    if (originalImplementation == NULL) return;
    // hook 이 보이는 순간부터 원 구현을 호출할 수 있도록 포인터를 먼저 저장한다.
    gOriginalCarImageTypeImplementation = originalImplementation;
    method_setImplementation(method, (IMP)MotoMapCarImageType);
    installed = YES;
  });
  return installed;
}

static BOOL LockMotoMapCustomCarImage(KNNaviMapView *mapView) {
  if (mapView == nil || !InstallMotoMapCarImageGuard()) return NO;
  objc_setAssociatedObject(mapView,
                           &kMotoMapCustomCarLockKey,
                           @YES,
                           OBJC_ASSOCIATION_RETAIN_NONATOMIC);
  return YES;
}

// KNSDK 1.12.14의 accessibilityWithType:view:는 화면 상태별 UIView 배열을
// 만들면서 일부 뷰의 nil 여부를 확인하지 않는다. 전체 경로 모드·메뉴 자동 닫힘
// 타이머가 뷰 전환과 겹치면 NSArray 생성에서 NSInvalidArgumentException 으로
// 앱이 종료된다(Sentry RIDEMAP-E/G). SDK 내부의 이 예외만 막고 UIKit 기본
// 접근성 탐색으로 돌린다. 다른 예외는 원인을 가리지 않도록 그대로 다시 던진다.
static IMP gOriginalAccessibilityImplementation = NULL;

static void MotoMapAccessibility(id naviView,
                                 SEL selector,
                                 NSInteger type,
                                 UIView *_Nullable view) {
  @try {
    if (gOriginalAccessibilityImplementation != NULL) {
      ((void (*)(id, SEL, NSInteger, UIView *_Nullable))gOriginalAccessibilityImplementation)(
          naviView, selector, type, view);
    }
  } @catch (NSException *exception) {
    BOOL isNilArrayElement =
        [exception.name isEqualToString:NSInvalidArgumentException] &&
        [exception.reason containsString:@"attempt to insert nil object"];
    if (!isNilArrayElement) @throw exception;

    [(UIView *)naviView setAccessibilityElements:nil];
    NSLog(@"[KNSDK] 비어 있는 접근성 요소를 UIKit 기본 탐색으로 대체");
  }
}

static void InstallMotoMapAccessibilityGuard(void) {
  static dispatch_once_t once;
  dispatch_once(&once, ^{
    SEL selector = NSSelectorFromString(@"accessibilityWithType:view:");
    Method method = class_getInstanceMethod(KNNaviView.class, selector);
    if (method == NULL) return;

    char returnType[8] = { 0 };
    char typeArgument[8] = { 0 };
    char viewArgument[8] = { 0 };
    method_getReturnType(method, returnType, sizeof(returnType));
    method_getArgumentType(method, 2, typeArgument, sizeof(typeArgument));
    method_getArgumentType(method, 3, viewArgument, sizeof(viewArgument));
    if (method_getNumberOfArguments(method) != 4 ||
        strcmp(returnType, @encode(void)) != 0 ||
        strcmp(typeArgument, @encode(NSInteger)) != 0 ||
        strcmp(viewArgument, @encode(id)) != 0) {
      return;
    }

    gOriginalAccessibilityImplementation = method_getImplementation(method);
    if (gOriginalAccessibilityImplementation == NULL) return;
    method_setImplementation(method, (IMP)MotoMapAccessibility);
  });
}

// KNSDK 1.12.14는 주행 중 하단 안내 바의 InfoTitleLabel에 chr_*.png
// 카카오프렌즈 이미지를 붙인다. 공개 KNNaviView API에는 이 장식 이미지만 끄는
// 설정이 없다. 내부 레이아웃이 끝난 직후 이미지만 숨기고, 비워진 가로 공간을
// 안내 문구에 돌려준다. 클래스나 ivar 구조가 바뀐 SDK에서는 설치를 건너뛴다.
static IMP gOriginalInfoTitleLayoutImplementation = NULL;
static Ivar gInfoTitleImageIvar = NULL;
static Ivar gInfoTitleLabelIvar = NULL;

static void MotoMapInfoTitleLayout(id infoTitle, SEL selector) {
  if (gOriginalInfoTitleLayoutImplementation != NULL) {
    ((void (*)(id, SEL))gOriginalInfoTitleLayoutImplementation)(infoTitle, selector);
  }

  if (gInfoTitleImageIvar == NULL || gInfoTitleLabelIvar == NULL) return;
  id imageValue = object_getIvar(infoTitle, gInfoTitleImageIvar);
  id labelValue = object_getIvar(infoTitle, gInfoTitleLabelIvar);
  if (![imageValue isKindOfClass:UIImageView.class] ||
      ![labelValue isKindOfClass:UILabel.class]) {
    return;
  }

  UIImageView *characterView = (UIImageView *)imageValue;
  UILabel *titleLabel = (UILabel *)labelValue;
  characterView.hidden = YES;
  characterView.isAccessibilityElement = NO;

  // 기존 문구의 오른쪽 끝과 닫기 버튼 간격은 그대로 두고, 캐릭터가 차지하던
  // 왼쪽 공간만 문구에 돌린다. 세로 배치로 바뀐 SDK에서는 프레임을 건드리지 않는다.
  CGRect characterFrame = characterView.frame;
  CGRect labelFrame = titleLabel.frame;
  CGFloat reclaimedLeading = CGRectGetMinX(characterFrame);
  if (!CGRectIsEmpty(characterFrame) &&
      reclaimedLeading < CGRectGetMinX(labelFrame) &&
      CGRectGetMaxX(characterFrame) <= CGRectGetMinX(labelFrame) + 8) {
    CGFloat labelMaxX = CGRectGetMaxX(labelFrame);
    labelFrame.origin.x = reclaimedLeading;
    labelFrame.size.width = MAX(0, labelMaxX - reclaimedLeading);
    titleLabel.frame = CGRectIntegral(labelFrame);
  }
}

static void InstallMotoMapInfoCharacterGuard(void) {
  static dispatch_once_t once;
  dispatch_once(&once, ^{
    Class infoTitleClass = NSClassFromString(@"InfoTitleLabel");
    SEL selector = @selector(layoutSubviews);
    // class_getInstanceMethod는 상속 메서드도 돌려준다. SDK가 자체 구현을 없앤
    // 버전에서 UIView.layoutSubviews 전체를 바꾸지 않도록 이 클래스가 직접 가진
    // 메서드 목록에서만 찾는다.
    Method method = NULL;
    unsigned int methodCount = 0;
    Method *methods = class_copyMethodList(infoTitleClass, &methodCount);
    for (unsigned int index = 0; index < methodCount; index++) {
      if (method_getName(methods[index]) == selector) {
        method = methods[index];
        break;
      }
    }
    free(methods);

    Ivar imageIvar = class_getInstanceVariable(infoTitleClass, "titleImgView");
    Ivar labelIvar = class_getInstanceVariable(infoTitleClass, "titleLabel");
    if (method == NULL || imageIvar == NULL || labelIvar == NULL) return;

    // object_getIvar를 쓰는 두 필드가 객체 ivar인지 확인한다. SDK 구조가 바뀌어
    // 숫자나 구조체가 되면 잘못 읽지 않고 우회를 비활성화한다.
    const char *imageType = ivar_getTypeEncoding(imageIvar);
    const char *labelType = ivar_getTypeEncoding(labelIvar);
    char returnType[8] = { 0 };
    method_getReturnType(method, returnType, sizeof(returnType));
    if (method_getNumberOfArguments(method) != 2 ||
        strcmp(returnType, @encode(void)) != 0 ||
        imageType == NULL || imageType[0] != '@' ||
        labelType == NULL || labelType[0] != '@') {
      return;
    }

    IMP originalImplementation = method_getImplementation(method);
    if (originalImplementation == NULL) return;
    gInfoTitleImageIvar = imageIvar;
    gInfoTitleLabelIvar = labelIvar;
    gOriginalInfoTitleLayoutImplementation = originalImplementation;
    method_setImplementation(method, (IMP)MotoMapInfoTitleLayout);
  });
}

static char kMotoMapBottomVisibilityContext;
// 도착 카드와 하단 안내 바가 함께 쓰는 복귀 경로 요청 문구
static NSString * const KNNaviArrivalSearching = @"경로를 찾고 있어요";

static NSData *MotoMapStartVoiceData(void) {
  static NSData *data;
  static dispatch_once_t once;
  dispatch_once(&once, ^{
    NSURL *bundleURL = [NSBundle.mainBundle URLForResource:@"MotoMapNavigationVoice" withExtension:@"bundle"];
    NSBundle *bundle = bundleURL ? [NSBundle bundleWithURL:bundleURL] : nil;
    NSURL *voiceURL = [bundle URLForResource:@"navigation-start" withExtension:@"mp3"];
    if (voiceURL) data = [NSData dataWithContentsOfURL:voiceURL];
  });
  return data;
}

static BOOL MotoMapSamePoint(double lng, double lat, NSDictionary *point) {
  double dx = (lng - [point[@"longitude"] doubleValue]) * cos(lat * M_PI / 180) * 111320;
  double dy = (lat - [point[@"latitude"] doubleValue]) * 111320;
  return hypot(dx,dy) < 5;
}

NSArray<NSDictionary *> *KNNaviNewPassedVias(NSArray<NSDictionary *> *before, NSArray<NSDictionary *> *after) {
  NSMutableArray *unconsumed = [before mutableCopy], *result = [NSMutableArray new];
  for (NSDictionary *point in after) {
    NSUInteger index = [unconsumed indexOfObjectPassingTest:^BOOL(NSDictionary *old, NSUInteger idx, BOOL *stop) {
      return MotoMapSamePoint([point[@"longitude"] doubleValue],[point[@"latitude"] doubleValue],old);
    }];
    if (index == NSNotFound) [result addObject:point];
    else [unconsumed removeObjectAtIndex:index];
  }
  return result;
}

NSArray<NSNumber *> *KNNaviRemainingVias(NSArray<NSNumber *> *flat, NSArray<NSDictionary *> *originalRemaining, NSArray<NSDictionary *> *newPassed) {
  NSMutableArray *unconsumed = [newPassed mutableCopy], *result = [NSMutableArray new];
  for (NSUInteger i=0;i+1<flat.count;i+=2) {
    double lng = flat[i].doubleValue, lat = flat[i+1].doubleValue;
    BOOL wasRemaining = NO;
    for (NSDictionary *point in originalRemaining) if (MotoMapSamePoint(lng,lat,point)) { wasRemaining = YES; break; }
    NSUInteger index = wasRemaining ? [unconsumed indexOfObjectPassingTest:^BOOL(NSDictionary *point, NSUInteger idx, BOOL *stop) {
      return MotoMapSamePoint(lng,lat,point);
    }] : NSNotFound;
    if (index == NSNotFound) [result addObjectsFromArray:@[flat[i],flat[i+1]]];
    else [unconsumed removeObjectAtIndex:index];
  }
  return result;
}

// KNTrip.vias는 지난 경유지를 이미 뺀 목록이다(모의 주행 실측). passedVias를 다시 빼지 않는다.
NSArray<KNPOI *> *KNNaviTripRemainingVias(KNTrip *trip) {
  return trip.vias ?: @[];
}

// SDK는 경유지 핀을 우선순위 503(하나)·504(번호)로 만든다. 문서에 없는 값이라 SDK를 올리면 다시 확인한다.
// 값이 바뀌면 앱이 가로채지 못해 SDK 창이 다시 뜰 뿐이다.
BOOL KNNaviIsViaMarker(KNMapMarker *marker) {
  return marker.priority == 503 || marker.priority == 504;
}

// 핀과 경유지는 같은 KATEC 정수 좌표를 쓴다. 목록에 없으면 NSNotFound.
NSUInteger KNNaviViaIndexAt(FloatPoint point, NSArray<KNPOI *> *vias) {
  return [vias indexOfObjectPassingTest:^BOOL(KNPOI *via, NSUInteger index, BOOL *stop) {
    return fabs(via.pos.x - point.x) < 1 && fabs(via.pos.y - point.y) < 1;
  }];
}

// 안내 화면을 담는 뷰 컨트롤러. 델리게이트를 받아야 해서 별도 클래스로 둔다.
// KNNaviView 는 KNGuidance 를 스스로 구독하지 않는다. 가이드 델리게이트를 여기서
// 전부 받아 naviView 로 넘겨야 화면이 갱신된다. 게다가 델리게이트를 걸지 않으면
// guidance 의 locationGuide/routeGuide 자체가 갱신되지 않는다(헤더 주석).
@interface KNNaviViewController : UIViewController <KNNaviView_GuideStateDelegate,
                                                    KNNaviView_StateDelegate,
                                                    KNGuidance_GuideStateDelegate,
                                                    KNGuidance_LocationGuideDelegate,
                                                    KNGuidance_RouteGuideDelegate,
                                                    KNGuidance_SafetyGuideDelegate,
                                                    KNGuidance_VoiceGuideDelegate,
                                                    KNGuidance_CitsGuideDelegate,
                                                    KNMapPOIEventListener,
                                                    KNMapMarkerEventListener>
@property(nonatomic, strong, nullable) KNNaviRouteView *naviView;
@property(nonatomic, strong) KNNaviBottomPanel *bottomPanel;
@property(nonatomic, strong) KNNaviHazardSheet *hazardSheet;
@property(nonatomic, strong) KNNaviGasLayer *gasLayer;
@property(nonatomic, strong) KNNaviTrafficBar *trafficBar;
@property(nonatomic, strong) KNGuide_Location *trafficLocationGuide;
@property(nonatomic, strong) KNRoute *trafficMatchedRoute;
@property(nonatomic, strong) KNGuide_Location *laneLocationGuide;
@property(nonatomic, strong) KNGuide_Route *laneGuide;
@property(nonatomic, weak) KNRoute *laneRoute;
@property(nonatomic, strong, nullable) KNGuide_Route *shownLaneGuide; // SDK 차로 그림이 따르는 지시. 경로가 그대로면 확인 중에도 남긴다
@property(nonatomic, strong, nullable) KNRoute *shownLaneRoute; // shownLaneGuide가 속한 경로 객체
@property(nonatomic, weak) KNRoute *shownLaneForRoute; // 그 차로를 쓸 활성 경로. 경로 유지로 새 객체가 오면 달라진다
@property(nonatomic, strong) KNNaviTrafficGate *trafficGate; // 갈림길 바로 앞의 교통 확인 막기(NAV-228)
@property(nonatomic, strong, nullable) NSTimer *trafficWatchTimer;
@property(nonatomic, strong) KNNaviFarLane *farLane; // 갈림길 직후의 먼 차로(NAV-229)
@property(nonatomic) BOOL laneAheadOfTurn; // 마지막으로 보인 차로가 회전 카드보다 앞 교차로의 것이다
@property(nonatomic, copy, nullable) NSString *pendingNotice; // 메뉴를 펼친 동안 온 SDK 문구. 접으면 보인다
@property(nonatomic, strong, nullable) KNDirection *shownTurn; // 회전 카드가 거리와 함께 보이는 회전. 없으면 nil
@property(nonatomic, strong, nullable) KNRoute *shownTurnRoute;
@property(nonatomic, strong, nullable) KNLocation *shownTurnPosition; // 카드의 거리를 잰 위치
@property(nonatomic, strong) KNRoute *trafficRestartRoute;
@property(nonatomic, strong) KNRoute *trafficDisplayedRoute;
@property(nonatomic, strong, nullable) KNRoute *initialTrafficRoute;
@property(nonatomic, weak) KNRoute *trafficReplacedRoute;
@property(nonatomic) BOOL trafficRouteChanging;
@property(nonatomic) BOOL unchangedRoutePending; // 경로 유지를 알린 뒤 새 객체가 담긴 경로 목록을 기다리는 중
@property(nonatomic, strong, nullable) NSDate *routeLostAt; // 이탈한 시각. 경로로 돌아온 것이 확인되면 지운다
@property(nonatomic) NSInteger returnFixes; // 이탈 뒤 활성 경로를 따라 이어서 전진한 위치 수
@property(nonatomic) SInt32 returnStartRemaining;
@property(nonatomic) SInt32 returnLastRemaining;
@property(nonatomic, strong, nullable) NSDate *lostTurnHoldEnd; // 이탈 뒤에도 이 시각까지는 직전 회전을 유지한다
@property(nonatomic, strong, nullable) NSDate *routeRefreshEnd; // 사용자가 누른 경로 새로고침의 표시 기한. 끝나면 지운다
@property(nonatomic) BOOL awaitingFirstTurn; // 새 경로에서 SDK의 첫 실제 회전 지시를 기다리는 중
@property(nonatomic, strong, nullable) KNGuide_Location *confirmedLocation; // 유효하거나 실제로 전진한 마지막 위치
@property(nonatomic, strong, nullable) KNRoute *progressRoute; // progressRemaining을 잰 경로
@property(nonatomic) SInt32 progressRemaining;
@property(nonatomic, strong, nullable) KNLocation *progressPosition; // progressRemaining을 잰 위치. 위치가 만료돼도 거리를 여기서 잰다
@property(nonatomic, strong, nullable) NSDate *turnConfirmedAt; // 표시 중인 지시를 마지막으로 뒷받침한 시각
@property(nonatomic, strong, nullable) id<KNNaviTurn> confirmedTurn; // 위치나 콜백으로 확인한 마지막 지시. GPS가 끊기면 이것을 유지한다
@property(nonatomic, strong, nullable) KNRoute *confirmedTurnRoute; // confirmedTurn이 속한 경로 객체
@property(nonatomic, strong, nullable) KNLocation *confirmedTurnPosition; // confirmedTurnRoute 위의 마지막 확인 위치. 유지하는 동안 거리를 여기서 잰다
@property(nonatomic, weak) KNRoute *confirmedTurnForRoute; // 그 지시를 유지할 활성 경로. 경로 유지로 새 객체가 오면 달라진다
@property(nonatomic, copy) void (^onArrival)(NSDictionary *);
@property(nonatomic) BOOL arrivalEmitted;
@property(nonatomic, strong) UIControl *menuBackdrop;
@property(nonatomic, strong) KNNaviHiddenViews *panelHiddenViews;
@property(nonatomic, strong) KNNaviHiddenViews *mapHiddenViews;
@property(nonatomic) BOOL mapControlsHidden;
@property(nonatomic) BOOL mapDetached;
@property(nonatomic, strong) KNNaviHiddenViews *auxiliaryHiddenViews;
@property(nonatomic) CGFloat panelHeight;
@property(nonatomic) float volume;
@property(nonatomic, copy) NSDictionary *lastRouteSummary;
@property(nonatomic, copy) NSString *currentLocationName;
@property(nonatomic, strong) NSDate *currentLocationAt;
@property(nonatomic, strong) NSDate *currentLocationGPSAt;
@property(nonatomic, strong) NSTimer *currentLocationExpiryTimer;
@property(nonatomic, strong) NSTimer *footerPositionTimer;
@property(nonatomic, strong) KNNaviManualPositionRequest *footerPositionRequest;
@property(nonatomic, weak) KNMapView *poiListenerMap;
@property(nonatomic, weak) id<KNMapMarkerEventListener> sdkMarkerListener; // 앱이 대신 받기 전의 SDK 처리기
@property(nonatomic, strong) NSDate *footerPositionRequestAt;
@property(nonatomic) NSUInteger footerPositionGeneration;
@property(nonatomic) DoublePoint currentLocationPosition;
@property(nonatomic) BOOL currentRoadAvailable;
@property(nonatomic, copy) NSString *currentRegionName;
@property(nonatomic) IntPoint currentRegionPosition;
@property(nonatomic, strong) NSDate *currentRegionAt;
@property(nonatomic, strong) NSDate *regionRequestAt;
@property(nonatomic) BOOL regionRequestInFlight;
@property(nonatomic) NSUInteger regionRequestGeneration;
@property(nonatomic, copy) NSString *arrivalMessage;
@property(nonatomic) BOOL suspended;
@property(nonatomic) BOOL previewPresentationPending;
@property(nonatomic) NSInteger previewToken;
@property(nonatomic) BOOL resumeCommitting;
@property(nonatomic, copy) NSArray<NSDictionary *> *previewRemainingVias;
@property(nonatomic, copy) NSArray<NSDictionary *> *previewPassedVias;
@property(nonatomic, copy) NSArray<NSDictionary *> *completedViaPoints;
@property(nonatomic, copy) void (^onResumeError)(NSError *);
@property(nonatomic, strong) KNNaviManualPositionRequest *manualPositionRequest;

@property(nonatomic, strong, nullable) UIView *observedBottomView;
@property(nonatomic, strong, nullable) KNNaviAudioFocus *audioFocus;
@property(nonatomic, strong, nullable) UIButton *endButton;
@property(nonatomic, strong) NSLayoutConstraint *portraitEndButtonTop;
@property(nonatomic, strong) NSLayoutConstraint *landscapeEndButtonTop;
@property(nonatomic, strong, nullable) UIButton *hazardButton;
@property(nonatomic, assign) KNNaviViewState naviScreenState;
@property(nonatomic, assign) BOOL hasNaviScreenState;
// 실주행(KNDriveGuidance)과 미리보기(KNSimulGuidance)의 공통 상위 타입
@property(nonatomic, strong, nullable) KNGuidance *guidance;
@property(nonatomic, strong, nullable) KNTrip *trip;
@property(nonatomic, copy, nullable) void (^onDismiss)(void);
@property(nonatomic, copy, nullable) void (^onMenu)(NSInteger);
@property(nonatomic, copy, nullable) void (^onPoiTap)(NSString *, double, double);
@property(nonatomic, copy, nullable) void (^onViaTap)(NSDictionary *);
@property(nonatomic, copy, nullable) void (^onStarted)(void);
@property(nonatomic, assign) BOOL carThemeApplied;
@property(nonatomic, assign) BOOL applyingCarTheme;
@property(nonatomic, assign) KNRoutePriority priority;
// 경로 미리보기 — 실제 GPS 대신 경로를 따라 스스로 진행한다
@property(nonatomic, assign) BOOL preview;
@property(nonatomic, assign) BOOL previewNoticed;
@property(nonatomic, assign) BOOL finished;
@property(nonatomic, strong) KNNaviArrivalRecovery *arrivalRecovery;
@property(nonatomic, strong) KNNaviArrivalPrompt *arrivalCard;
// SDK가 실제로 도착 종료를 알렸는지. 안전운행 차단용 합성 종료는 포함하지 않는다.
@property(nonatomic) BOOL arrivalConfirmed;
@property(nonatomic) BOOL arrivalCardClosed;
/// 카드를 닫으며 숨긴 도착 핀. 새 안내가 시작되면 되돌린다.
@property(nonatomic, strong) KNMapMarker *hiddenArrivalPin;
/// 이 화면에서 실제로 달린 거리(m)와 시간(초). SDK 주행 기록은 Trip마다 0부터라 앞선 Trip의 값을 더한다.
@property(nonatomic, weak) KNTrip *drivenTrip;
@property(nonatomic) BOOL hasDriven;
@property(nonatomic) SInt32 drivenBaseDistance;
@property(nonatomic) SInt32 drivenBaseTime;
@property(nonatomic) SInt32 drivenTripDistance;
@property(nonatomic) SInt32 drivenTripTime;
@property(nonatomic, strong) KNNaviHiddenViews *arrivalHiddenViews;
@property(nonatomic) NSUInteger routeRequestGeneration;
@property(nonatomic) BOOL didPlayStartVoice;
@property(nonatomic) BOOL changingDestination;
@property(nonatomic, copy) NSString *goalRegionKey; // 지역명을 찾은 목적지의 좌표
@property(nonatomic, copy) NSString *goalRegionName;
@property(nonatomic) BOOL safetyScreenQuarantined;
@property(nonatomic, strong) KNTrip *pendingDestinationTrip;
@property(nonatomic) KNRoutePriority pendingDestinationPriority;
@end

// 안내 화면 위 상호작용(액션시트·알림·목적지 변경)을 모듈 함수가 쓸 수 있도록
// 살아 있는 컨트롤러를 하나 기억한다.
static __weak KNNaviViewController *gActiveNavi = nil;
static KNNaviViewController *gSuspendedNavi = nil;
static NSInteger gPreviewToken = 0;
static NSUInteger gLocationGeneration = 0;
static __weak KNNaviHazardSheet *gPoiOptionsSheet = nil;
// 앱이 안내 직전에 알려 준 목적지 주소({lng, lat, address}). 메모리에만 두고 로그나 SDK에는 넘기지 않는다.
static NSMutableArray<NSDictionary *> *gGoalAddresses = nil;

// 좌표가 같은 목적지의 주소만 돌려준다. 경로 편집을 취소해 이전 목적지로 돌아가도 그 주소를 찾는다.
static NSString *GoalAddressAt(IntPoint goal) {
  for (NSDictionary *entry in gGoalAddresses.reverseObjectEnumerator) {
    IntPoint pos = [[KNSDK sharedInstance] convertWGS84ToKATECWithLongitude:[entry[@"lng"] doubleValue]
                                                                    latitude:[entry[@"lat"] doubleValue]];
    if (pos.x == goal.x && pos.y == goal.y) return entry[@"address"];
  }
  return nil;
}

// SDK 1.12.14 헤더에는 없지만 SDK가 안전 안내를 만들 때 쓰는 생성자다.
@interface KNGuide_Safety (MotoMap)
- (instancetype)initWithSafeties:(NSArray<__kindof KNSafety *> *)safeties;
@end

// 주차 단속 같은 카메라에도 제한속도가 붙어 오므로 종류로 고른다.
static BOOL IsSpeedCamera(KNSafetyCode code) {
  switch (code) {
    case KNSafetyCode_MovableSpeedViolationCamera:
    case KNSafetyCode_SpeedViolationCamera:
    case KNSafetyCode_SignalAndSpeedViolationCamera:
    case KNSafetyCode_BuslaneAndSpeedViolationCamera:
    case KNSafetyCode_LaneAndSpeedViolationCamera:
    case KNSafetyCode_SpeedViolationSectionInCamera:
    case KNSafetyCode_SpeedViolationSectionOutCamera:
    case KNSafetyCode_SpeedViolationSection:
    case KNSafetyCode_BoxedSpeedViolationCamera:
    case KNSafetyCode_SpeedViolationBackwardCamera:
    case KNSafetyCode_SignalAndSpeedViolationBackwardCamera:
    case KNSafetyCode_SpeedViolationSectionInBackwardCamera:
    case KNSafetyCode_SpeedViolationSectionOutBackwardCamera:
    case KNSafetyCode_SpeedViolationSectionInOnlyCamera:
    case KNSafetyCode_SpeedViolationSectionOutOnlyCamera:
    case KNSafetyCode_SpeedViolationSectionHalf:
    case KNSafetyCode_SpeedViolationSectionInOnlyBackwardCamera:
    case KNSafetyCode_SpeedViolationSectionOutOnlyBackwardCamera:
      return YES;
    default:
      return NO;
  }
}

static NSArray<KNSafety *> *SpeedLimitSigns(NSArray<__kindof KNSafety *> *safeties) {
  NSMutableArray<KNSafety *> *signs = [NSMutableArray array];
  for (KNSafety *safety in safeties) {
    if ([safety isKindOfClass:KNSafety_Camera.class] && ((KNSafety_Camera *)safety).speedLimit > 0 &&
        IsSpeedCamera(safety.code)) [signs addObject:safety];
  }
  return signs;
}

static BOOL IsLocationGenerationCurrent(NSUInteger generation) {
  @synchronized(KNNaviPresenter.class) { return generation == gLocationGeneration && [KNSDKBridge isLocationUseAllowed]; }
}

@interface KNNaviPresenter ()
+ (NSDictionary *)pointSnapshot:(KNPOI *)poi;
@end

@implementation KNNaviViewController

- (UIInterfaceOrientationMask)supportedInterfaceOrientations {
  return self.preview ? UIInterfaceOrientationMaskPortrait : UIInterfaceOrientationMaskAllButUpsideDown;
}

- (void)viewWillTransitionToSize:(CGSize)size withTransitionCoordinator:(id<UIViewControllerTransitionCoordinator>)coordinator {
  [super viewWillTransitionToSize:size withTransitionCoordinator:coordinator];
  [coordinator animateAlongsideTransition:nil completion:^(id<UIViewControllerTransitionCoordinatorContext> context) {
    // 좌우 가로 전환에서는 뷰 크기가 같아도 컷아웃 위치가 바뀐다.
    [self.naviView setNeedsLayout];
    [self.view setNeedsLayout];
  }];
}

- (void)viewDidLoad {
  [super viewDidLoad];
  if (![KNSDKBridge isLocationUseAllowed]) { [self finish]; return; }
  [NSNotificationCenter.defaultCenter addObserver:self selector:@selector(pauseForInactive)
      name:UIApplicationWillResignActiveNotification object:nil];
  [NSNotificationCenter.defaultCenter addObserver:self selector:@selector(refreshFooterPosition)
      name:UIApplicationDidBecomeActiveNotification object:nil];
  self.view.backgroundColor = UIColor.blackColor;
  // SDK 경계가 바뀌면 원래 SDK 화면으로 폴백하지 않고 안내 화면을 열지 않는다.
  if (![KNNaviRouteView isSDKModeBoundaryCompatible]) { [self finish]; return; }
  InstallMotoMapAccessibilityGuard();
  InstallMotoMapInfoCharacterGuard();
  self.audioFocus = [[KNNaviAudioFocus alloc] initWithSession:AVAudioSession.sharedInstance];

  // 미리보기는 시뮬레이션 안내로 — 실주행 안내는 차량 위치를 항상 실제 GPS 에
  // 매칭하므로 정한 출발지에서 시작할 방법이 없다(카메라·위치 주입 API 없음).
  KNGuidance *guidance = self.preview ? (KNGuidance *)[[KNSDK sharedInstance] sharedSimulGuidance]
                                      : (KNGuidance *)[[KNSDK sharedInstance] sharedGuidance];
  guidance.guideStateDelegate = self;
  guidance.locationGuideDelegate = self;
  guidance.routeGuideDelegate = self;
  guidance.safetyGuideDelegate = self;
  guidance.voiceGuideDelegate = self;
  guidance.citsGuideDelegate = self;

  [KNNaviRouteView isSDKMapStateBoundaryCompatible];
  KNNaviRouteView *naviView = [[KNNaviRouteView alloc] initWithGuidance:guidance
                                                         trip:self.trip
                                                  routeOption:self.priority
                                                  avoidOption:KNRouteAvoidOption_None];
  [naviView sndVolume:1.0f];
  // 경로선을 혼잡도 색으로 — 줌을 빼도 교통 상황이 보인다(실주행 피드백)
  [naviView trafficMode:YES];
  naviView.guideStateDelegate = self;
  naviView.stateDelegate = self;
  // 주의: [naviView carType:KNCarType_Bike] 를 부르면 자차 마커가 SDK 내장
  // 바이크 캐릭터(bike_on/off.png)로 바뀌는데, 그 분기는 setCustomCarImages 를
  // 무시한다. 경로 계산 차종은 trip.routeConfig 가 들고 있으므로 뷰 쪽은
  // 건드리지 않는다 — 그래야 커스텀 마커가 적용된다.
  naviView.frame = self.view.bounds;
  naviView.autoresizingMask = UIViewAutoresizingFlexibleWidth | UIViewAutoresizingFlexibleHeight;
  naviView.compactDrivingDirection = !self.preview;
  [naviView.nextDirView setBackgroundColor:[KNNaviTheme nextTurnColorForNight:NO]
                               nightColor:[KNNaviTheme nextTurnColorForNight:YES]];

  self.naviView = naviView;
  __weak KNNaviViewController *weakController = self;
  naviView.onSafetyModeBlocked = ^{ [weakController handleBlockedSafetyMode]; };
  if (!self.preview) naviView.onJunctionFramesChanged = ^{ [weakController.view setNeedsLayout]; };
  naviView.onVehicleImagesChanged = ^{ [weakController applyCarTheme]; };
  self.mapDetached = naviView.mapDetached;
  naviView.onMapTrackingChanged = ^(BOOL detached) {
    weakController.mapDetached = detached;
    [weakController updateBottomPanel];
  };
  // 탭은 부모 레이아웃도 상태 콜백도 생략할 수 있다. 공개 안내 바의 실제
  // hidden 변경을 이 인스턴스에서만 관찰한다. 전역 hook·제스처 가로채기는 없다.
  [self startObservingBottomView];
  self.guidance = guidance;

  // startWithTrip 안에서도 이륜차 기본 캐릭터를 선택하므로 안내 시작보다 먼저
  // 커스텀 타입을 잠근 뒤 화면에 붙인다. 첫 프레임부터 기본 bike_on/off 가
  // 노출되지 않아야 한다.
  [self applyCarTheme];
  [self.view addSubview:naviView];

  // 안내가 떠 있는 동안만 백그라운드 위치를 허용한다 — 화면이 꺼지거나 다른
  // 앱으로 전환해도 안내가 이어지는 기능. 평상시엔 꺼 둔다(KNSDKBridge 초기화
  // 직후). finish 에서 다시 내린다. 미리보기는 GPS 를 쓰지 않으니 그대로 둔다.
  if (!self.preview) [KNSDKBridge setBackgroundLocationAllowed:YES];

  [guidance startWithTrip:self.trip
                 priority:self.priority
             avoidOptions:KNRouteAvoidOption_None];

  // 주행 중 화면이 꺼지면 안내가 무용지물이다 — 안내가 떠 있는 동안 잠금 방지
  [UIApplication sharedApplication].idleTimerDisabled = YES;

  // 제거한 메뉴가 SDK의 기본 메뉴로 다시 드러나지 않게 한다.
  [naviView.menuView setCustomMenu:@[]];
  [naviView.menuView useGuideCancel:NO];

  // 회전 정보에는 앱의 모노크롬 브랜드 팔레트를 적용한다.
  // SDK의 흰 안내 글자가 묻히지 않도록 주·야간 모두 어두운 바탕을 쓴다.
  [naviView.curDirView setBackgroundColor:[KNNaviTheme currentTurnColorForNight:NO]
                              nightColor:[KNNaviTheme currentTurnColorForNight:YES]];

  // 안내를 끝내려면 메뉴를 열어야 했다 — 주행 중에 두 단계는 많다. SDK 는 하단
  // 바에 버튼을 얹는 API 를 주지 않지만(메뉴 항목과 경로 취소 토글뿐), 이 화면은
  // 우리 뷰 컨트롤러라 그 위에 직접 그릴 수 있다.
  //
  // 자리는 우상단 — 회전 안내 배너 아래, 속도·과속 카메라가 뜨는 좌측을 피한다.
  // 확인 팝업은 두지 않는다: 주행 중에 팝업을 띄우는 쪽이 더 위험하고, 실수로
  // 눌러도 다시 시작하면 그만이다. 대신 손이 잘 안 가는 자리에 작게 둔다.
  //
  // 미리보기(시뮬레이션)에는 SDK 가 자체 종료 버튼을 이미 그려서 겹치지 않게 뺀다.
  if (!self.preview) {
    UIButton *endButton = [UIButton buttonWithType:UIButtonTypeSystem];
    endButton.translatesAutoresizingMaskIntoConstraints = NO;
    [endButton setTitle:@"종료" forState:UIControlStateNormal];
    [endButton setTitleColor:UIColor.whiteColor forState:UIControlStateNormal];
    endButton.titleLabel.font = MMAppSemiboldFont(15);
    endButton.backgroundColor = [UIColor colorWithWhite:0 alpha:0.55];
    endButton.layer.cornerRadius = 18;
    [endButton addTarget:self action:@selector(finish) forControlEvents:UIControlEventTouchUpInside];
    [self.view addSubview:endButton];
    self.endButton = endButton;
    self.portraitEndButtonTop = [endButton.topAnchor constraintEqualToAnchor:naviView.curDirView.bottomAnchor constant:8];
    self.landscapeEndButtonTop = [endButton.topAnchor constraintEqualToAnchor:self.view.safeAreaLayoutGuide.topAnchor constant:8];
    [NSLayoutConstraint activateConstraints:@[
      [endButton.trailingAnchor constraintEqualToAnchor:self.view.safeAreaLayoutGuide.trailingAnchor
                                               constant:-12],
      // 배너 바닥에 직접 매단다 — 고정 여백은 배너 높이가 상태에 따라 달라지면
      // 어긋난다. curDirView 는 SDK 가 frame 으로 배치하지만 그 프레임에서
      // 자동 제약이 생성되므로, 배너가 다시 그려져도 따라 내려온다.
      self.portraitEndButtonTop,
      [endButton.widthAnchor constraintEqualToConstant:64],
      [endButton.heightAnchor constraintEqualToConstant:36],
    ]];

    // 위험 제보 — 메뉴(1차 시트)를 거치지 않는 지름길. 라이딩 중 제보는 탭이
    // 곧 비용이라 "버튼 → 타입 시트" 두 번으로 끝낸다. 종료 옆에 두면 오터치
    // 한 번에 안내가 끝나므로 좌측 하단으로 뗀다 — 급하게 누르는 버튼이라
    // 엄지가 닿는 하단이 맞고, 속도·과속 카메라 UI(좌측 상단)와도 안 겹친다.
    // 탭 처리(위치 캡처·시트)는 JS(guideEvents)가 메뉴 이벤트 채널(id 101)로 받는다.
    UIButton *hazardButton = [UIButton buttonWithType:UIButtonTypeSystem];
    hazardButton.translatesAutoresizingMaskIntoConstraints = NO;
    [hazardButton setTitle:@"위험 제보" forState:UIControlStateNormal];
    [hazardButton setTitleColor:UIColor.whiteColor forState:UIControlStateNormal];
    hazardButton.titleLabel.font = MMAppSemiboldFont(15);
    hazardButton.backgroundColor = [UIColor colorWithWhite:0 alpha:0.55];
    hazardButton.layer.cornerRadius = 18;
    [hazardButton addTarget:self
                     action:@selector(hazardTapped)
           forControlEvents:UIControlEventTouchUpInside];
    [self.view addSubview:hazardButton];
    self.hazardButton = hazardButton;
    [NSLayoutConstraint activateConstraints:@[
      [hazardButton.leadingAnchor constraintEqualToAnchor:self.view.safeAreaLayoutGuide.leadingAnchor
                                                 constant:12],
      // 하단 정보 바(bottomView) 위에 매단다 — 바 높이가 상태에 따라 달라져도 따라온다
      [hazardButton.bottomAnchor constraintEqualToAnchor:naviView.bottomView.topAnchor
                                                constant:-12],
      [hazardButton.widthAnchor constraintEqualToConstant:84],
      [hazardButton.heightAnchor constraintEqualToConstant:36],
    ]];
    // startWithTrip 중 버튼 생성보다 먼저 온 화면 상태도 반영한다.
    [self updateCustomControlsVisibility];
  }

  gActiveNavi = self;
  if (!self.preview) [self installBottomPanel];
  if (!self.preview) {
    self.trafficBar = [[KNNaviTrafficBar alloc] initWithFrame:CGRectZero];
    // SDK가 콜백을 연결하기 전에 결정한 지도 모드도 반영한다.
    self.trafficBar.mapDarkMode = naviView.useDarkMode;
    [self.trafficBar reset];
    [self.view insertSubview:self.trafficBar belowSubview:self.menuBackdrop];
  }
  // SDK 생성자 안에서 발생해 아직 handler가 없었던 전환도 놓치지 않는다.
  if (naviView.didBlockSafetyMode) [self handleBlockedSafetyMode];
}

- (void)installBottomPanel {
  self.gasLayer = [[KNNaviGasLayer alloc] initWithHost:self];
  __weak KNNaviViewController *gasOwner = self;
  self.gasLayer.isActive = ^BOOL {
    KNNaviViewController *vc = gasOwner;
    return vc && !vc.finished && !vc.suspended && !vc.changingDestination && [KNSDKBridge isLocationUseAllowed];
  };
  self.gasLayer.getGPS = ^KNGPSData *{
    KNNaviViewController *vc = gasOwner;
    if (!vc || vc.finished || vc.suspended || ![KNSDKBridge isLocationUseAllowed]) return nil;
    KNGPSManager *manager = [KNSDK sharedInstance].sharedGpsManager;
    KNGPSData *newest = nil;
    for (id candidate in @[vc.guidance.locationGuide.gpsOrigin ?: NSNull.null,
                            manager.recentGpsData ?: NSNull.null, manager.lastValidGpsData ?: NSNull.null]) {
      if (candidate == NSNull.null || ![KNNaviGasLayer isUsableSearchGPS:candidate]) continue;
      KNGPSData *gps = candidate;
      if (!newest || [gps.timestamp compare:newest.timestamp] == NSOrderedDescending) newest = gps;
    }
    return newest;
  };
  self.gasLayer.getFallbackCenter = ^NSDictionary *{
    KNNaviViewController *vc=gasOwner;
    if (!vc || vc.finished || vc.suspended || ![KNSDKBridge isLocationUseAllowed] || !vc.trip.start) return nil;
    DoublePoint start=[[KNSDK sharedInstance] convertKATECToWGS84WithX:lround(vc.trip.start.pos.x) y:lround(vc.trip.start.pos.y)];
    return @{@"latitude":@(start.y),@"longitude":@(start.x)};
  };
  self.gasLayer.onFetch = ^{ if (gasOwner.onMenu) gasOwner.onMenu(106); };
  self.gasLayer.onRoute = ^{ if (gasOwner.onMenu) gasOwner.onMenu(108); };
  self.volume = 1;
  self.auxiliaryHiddenViews = [KNNaviHiddenViews new];
  self.panelHiddenViews = [KNNaviHiddenViews new];
  self.mapHiddenViews = [KNNaviHiddenViews new];
  self.menuBackdrop = [UIControl new];
  self.menuBackdrop.backgroundColor = [UIColor colorWithWhite:0 alpha:0.28];
  self.menuBackdrop.hidden = YES;
  self.menuBackdrop.alpha = 0;
  self.menuBackdrop.isAccessibilityElement = NO;
  [self.menuBackdrop addTarget:self action:@selector(closeBottomMenu) forControlEvents:UIControlEventTouchUpInside];
  [self.view addSubview:self.menuBackdrop];
  self.bottomPanel = [[KNNaviBottomPanel alloc] initWithFrame:CGRectZero];
  __weak KNNaviViewController *weakSelf = self;
  self.bottomPanel.onHeight = ^(CGFloat height) {
    weakSelf.panelHeight = height;
    [weakSelf.view setNeedsLayout];
  };
  self.bottomPanel.onMenuVisibility = ^(BOOL visible) { [weakSelf setBottomMenuVisible:visible]; };
  self.bottomPanel.onFailure = ^{
    KNNaviViewController *vc = weakSelf;
    [vc.panelHiddenViews restore];
    [vc stopForwardingBottomNotice];
    [vc.mapHiddenViews restore]; vc.mapControlsHidden = NO;
    [vc.bottomPanel.menuView.layer removeAllAnimations];
    vc.bottomPanel.menuView.hidden = YES;
    [vc.menuBackdrop.layer removeAllAnimations];
    vc.menuBackdrop.hidden = YES;
    [vc restoreArrivalBottomView];
    [vc refreshHiddenViews];
    [vc updateCustomControlsVisibility];
    if (vc.arrivalMessage) [vc showArrivalUIWithMessage:vc.arrivalMessage];
    [vc.view setNeedsLayout];
  };
  self.bottomPanel.onAction = ^(NSString *action, NSDictionary *payload) {
    KNNaviViewController *vc = weakSelf;
    if (!vc || vc.finished) return;
    if ([action isEqualToString:@"ready"]) {
      [vc restoreArrivalBottomView];
      [vc refreshHiddenViews]; [vc updateCustomControlsVisibility];
      [vc.view setNeedsLayout];
    } else if ([action isEqualToString:@"volume"]) {
      vc.volume = [payload[@"value"] floatValue]; [vc.naviView sndVolume:vc.volume];
    } else if ([action isEqualToString:@"recenter"]) {
      if (![KNNaviHiddenViews recenterMap:vc.naviView.mapView]) {
        [vc.mapHiddenViews restore]; vc.mapControlsHidden = NO;
      }
    } else if ([action isEqualToString:@"zoomIn"] || [action isEqualToString:@"zoomOut"]) {
      KNMapView *inner = [vc findInnerMapViewIn:vc.naviView.mapView depth:0];
      if (inner && isfinite(inner.zoom) && inner.zoom > 0) {
        BOOL zoomIn = [action isEqualToString:@"zoomIn"];
        // 안내 SDK의 거리 배율은 값이 작아질수록 지도를 확대한다.
        KNMapCameraUpdate *camera = [KNMapCameraUpdate zoomTo:inner.zoom * (zoomIn ? 1.0f / 1.5f : 1.5f)];
        if (UIAccessibilityIsReduceMotionEnabled()) [inner moveCamera:camera withUserLocation:NO];
        else [inner animateCamera:camera duration:230 withUserLocation:NO];
      }
    } else if ([action isEqualToString:@"refresh"]) {
      [vc refreshCurrentRoute];
    } else if (KNNaviRouteEditingEnabled && [action isEqualToString:@"routeEdit"]) {
      // 다른 경로(103)는 목적지 변경과 같은 미리보기를 열어 메뉴에서 뺐다(NAV-061). JS는 구빌드용으로 103을 계속 받는다.
      if (vc.onMenu) vc.onMenu(107);
    } else if (KNNaviRouteEditingEnabled && [action isEqualToString:@"fuel"]) {
      if (vc.onMenu) vc.onMenu(112);
    } else if (KNNaviRouteEditingEnabled && [action isEqualToString:@"search"]) {
      if (vc.onMenu) vc.onMenu(113);
    } else if (KNNaviRouteEditingEnabled && [action isEqualToString:@"voice"]) {
      if (vc.onMenu) vc.onMenu(114);
    } else if ([action isEqualToString:@"end"]) [vc finish];
    [vc updateBottomPanel];
  };
  [self.view addSubview:self.bottomPanel];
  [self.view addSubview:self.bottomPanel.menuView];
  [self refreshHiddenViews];
  [self updateBottomPanel];
}

- (void)refreshCurrentRoute {
  if (self.finished || self.changingDestination) return;
  if (self.arrivalRecovery.waiting) [self retryArrivalRoute];
  else if (!self.routeRefreshEnd || self.routeRefreshEnd.timeIntervalSinceNow <= 0) {
    // 결과 문구는 SDK가 하단에 띄운다. SDK가 끝을 알리지 않아도 15초 뒤에는 다시 누를 수 있다.
    self.routeRefreshEnd = [NSDate dateWithTimeIntervalSinceNow:15];
    [(KNDriveGuidance *)self.guidance reRoute];
    [self updateBottomPanel];
  }
}

- (void)closeBottomMenu {
  [self.bottomPanel collapse];
}

- (void)setBottomMenuVisible:(BOOL)visible {
  if (!visible && self.pendingNotice) {
    if (!self.finished && !self.suspended) [self.bottomPanel showToast:self.pendingNotice];
    self.pendingNotice = nil;
  }
  [self.view setNeedsLayout];
  [self.view layoutIfNeeded];
  UIView *sheet = self.bottomPanel.menuView;
  CGFloat offset = CGRectGetHeight(self.view.bounds) - sheet.center.y + CGRectGetHeight(sheet.bounds) / 2;
  CGAffineTransform hidden = CGAffineTransformMakeTranslation(0, offset);
  if (visible) {
    if (sheet.hidden) sheet.transform = hidden;
    sheet.hidden = NO; self.menuBackdrop.hidden = NO;
    [self.view bringSubviewToFront:self.menuBackdrop];
    [self.view bringSubviewToFront:sheet];
    [self becomeFirstResponder];
  } else if (self.isFirstResponder) {
    [self resignFirstResponder];
  }
  [UIView animateWithDuration:UIAccessibilityIsReduceMotionEnabled() ? 0 : 0.25 delay:0
                     options:UIViewAnimationOptionBeginFromCurrentState | UIViewAnimationOptionCurveEaseOut
                  animations:^{
    sheet.transform = visible ? CGAffineTransformIdentity : hidden;
    self.menuBackdrop.alpha = visible ? 1 : 0;
  } completion:^(BOOL finished) {
    if (self.bottomPanel.expanded != visible) return;
    if (!visible || !self.bottomPanel.ready) {
      sheet.hidden = YES; self.menuBackdrop.hidden = YES;
      if (finished && !visible && self.bottomPanel.ready) {
        UIAccessibilityPostNotification(UIAccessibilityLayoutChangedNotification, self.bottomPanel);
      }
    } else if (finished) UIAccessibilityPostNotification(UIAccessibilityScreenChangedNotification, sheet);
  }];
}

- (BOOL)canBecomeFirstResponder {
  return self.bottomPanel.expanded || [super canBecomeFirstResponder];
}

- (NSArray<UIKeyCommand *> *)keyCommands {
  NSArray<UIKeyCommand *> *commands = [super keyCommands] ?: @[];
  if (!self.bottomPanel.expanded) return commands;
  UIKeyCommand *escape = [UIKeyCommand keyCommandWithInput:UIKeyInputEscape modifierFlags:0 action:@selector(closeBottomMenu)];
  escape.discoverabilityTitle = @"길안내 메뉴 닫기";
  return [commands arrayByAddingObject:escape];
}

- (BOOL)accessibilityPerformEscape {
  if (!self.bottomPanel.expanded) return [super accessibilityPerformEscape];
  [self closeBottomMenu]; return YES;
}

- (void)stopForwardingBottomNotice {
  if (![self.naviView isKindOfClass:KNNaviRouteView.class]) return;
  KNNaviRouteView *routeView = (id)self.naviView;
  routeView.onBottomNotice = nil;
  [routeView refreshBottomNotice];
}

- (void)refreshHiddenViews {
  if (self.finished) return;
  [self.auxiliaryHiddenViews hideAuxiliaryViewsIn:self.naviView];
  if (self.bottomPanel.ready) {
    KNNaviRouteView *routeView = [self.naviView isKindOfClass:KNNaviRouteView.class] ? (id)self.naviView : nil;
    if (routeView && !routeView.onBottomNotice) {
      __weak KNNaviViewController *weakSelf = self;
      routeView.onBottomNotice = ^(NSString *message) {
        KNNaviViewController *vc = weakSelf;
        if (vc.finished || vc.suspended) return;
        // 문구는 하단 바만 덮는다. 메뉴를 펼친 동안에는 기다린다.
        if (vc.bottomPanel.expanded) vc.pendingNotice = message;
        else [vc.bottomPanel showToast:message];
      };
    }
    [routeView refreshBottomNotice];
    [self.panelHiddenViews hideView:self.naviView.bottomView];
    [self.panelHiddenViews hideView:self.naviView.menuView];
    BOOL hidden = [KNNaviRouteView isSDKMapStateBoundaryCompatible] && [self.mapHiddenViews hideMapControlsIn:self.naviView.mapView];
    if (!hidden) [self.mapHiddenViews restore];
    if (self.mapControlsHidden != hidden) {
      self.mapControlsHidden = hidden;
      [self updateBottomPanel];
    }
  } else if (self.bottomPanel.failed) {
    [self.panelHiddenViews hideView:self.naviView.bottomView];
    [self.panelHiddenViews hideView:self.naviView.menuView];
  }
}

- (void)viewDidLayoutSubviews {
  [super viewDidLayoutSubviews];
  BOOL panelReady = self.bottomPanel.ready;
  KNNaviRouteView *routeView = [self.naviView isKindOfClass:KNNaviRouteView.class] ? (KNNaviRouteView *)self.naviView : nil;
  UIEdgeInsets safeInsets = routeView.window ? routeView.guidanceSafeAreaInsets : self.view.safeAreaInsets;
  CGRect safe = UIEdgeInsetsInsetRect(self.view.bounds, safeInsets);
  BOOL landscape = CGRectGetWidth(self.view.bounds) > CGRectGetHeight(self.view.bounds);
  BOOL dockFooter = landscape && panelReady && self.bottomPanel.dockLandscapeFooter;
  CGFloat gap = dockFooter ? self.view.safeAreaInsets.bottom : MAX(self.view.safeAreaInsets.bottom, 12) + 8;
  CGFloat viewBottom = CGRectGetMaxY(self.view.bounds);
  CGFloat guideFooterBottom = 0;
  // 가로 안내 바의 배경은 하단까지 이어지고 조작부는 홈 인디케이터 위에 둔다.
  self.naviView.frame = self.view.bounds;
  if (self.bottomPanel) {
    self.bottomPanel.landscape = landscape;
    self.bottomPanel.landscapeLeadingInset = landscape ? safeInsets.left : 0;
    [self.bottomPanel setBottomInset:0];
    BOOL stableHost = self.bottomPanel.stableLookupHost && self.bottomPanel.ready;
    BOOL toBottom = stableHost || self.bottomPanel.lookupToBottom;
    CGFloat panelBottom = viewBottom - (toBottom ? 0 : gap);
    CGFloat available = panelBottom - CGRectGetMinY(safe);
    CGFloat preferred = self.panelHeight ?: (self.bottomPanel.collapsedHeight + KNNaviBottomRecenterHeight);
    CGFloat height = landscape && !stableHost && !self.bottomPanel.lookupOpen ? MIN(preferred, available) : available;
    CGFloat leftInset = safeInsets.left + 12;
    CGFloat rightInset = safeInsets.right + 12;
    BOOL fullWidth = stableHost || self.bottomPanel.lookupFullWidth;
    CGFloat left = fullWidth ? 0 : leftInset;
    CGFloat width = CGRectGetWidth(self.view.bounds) - (fullWidth ? 0 : leftInset + rightInset);
    self.bottomPanel.frame = CGRectMake(left, panelBottom - height, MAX(0, width), MAX(0, height));
    self.bottomPanel.lookupContentInsets = fullWidth
        ? UIEdgeInsetsMake(0, leftInset, toBottom ? gap : 0, rightInset) : UIEdgeInsetsZero;
    guideFooterBottom = panelBottom - self.bottomPanel.lookupContentInsets.bottom;
    [self updateBottomPanelVisibility];
  }
  if (routeView) {
    routeView.compactLaneFooterTop = self.preview || !self.bottomPanel
        ? 0 : guideFooterBottom - self.bottomPanel.collapsedHeight;
    [self updateJunctionShortcutFrame];
  }
  [self layoutArrivalCardInSafeArea:safe landscape:landscape
                          footerTop:self.bottomPanel ? guideFooterBottom - self.bottomPanel.collapsedHeight : CGRectGetMaxY(safe)];
  self.menuBackdrop.frame = self.view.bounds;
  UIView *sheet = self.bottomPanel.menuView;
  // 메뉴 배경은 화면 하단까지, 조작부는 홈 인디케이터 위에 둔다.
  CGFloat menuInset = self.view.safeAreaInsets.bottom;
  [self.bottomPanel setMenuBottomInset:menuInset];
  // 238 = 메뉴(핸들·음량·목적지 변경·종료) 내용 높이. 남는 높이는 목적지 변경과 종료 사이 간격으로 벌어진다.
  CGFloat sheetHeight = MIN(238 + menuInset, self.view.bounds.size.height - self.view.safeAreaInsets.top);
  CGFloat sheetWidth = landscape ? MAX(0, MIN(KNNaviLandscapePanelWidth, CGRectGetWidth(safe) - 24 - KNNaviLandscapePanelRightGap))
                                  : CGRectGetWidth(self.view.bounds);
  sheet.bounds = CGRectMake(0, 0, sheetWidth, MAX(0, sheetHeight));
  sheet.center = CGPointMake(CGRectGetMidX(safe), self.view.bounds.size.height - sheetHeight / 2);
  // 종료하면 releaseView 가 회전 카드를 떼어 내므로, 닫히는 동안의 회전에서 그 카드에 묶인 제약을 켜면 앱이 꺼진다.
  if (!self.finished && self.endButton && self.landscapeEndButtonTop.active != landscape) {
    self.portraitEndButtonTop.active = NO;
    self.landscapeEndButtonTop.active = landscape;
    self.portraitEndButtonTop.active = !landscape;
  }
  if (!panelReady) { sheet.hidden = YES; self.menuBackdrop.hidden = YES; }
  [self refreshHiddenViews];
  CGRect banner = [self.naviView.curDirView convertRect:self.naviView.curDirView.bounds toView:self.view];
  CGFloat trafficBottom = guideFooterBottom - self.bottomPanel.collapsedHeight;
  CGFloat trafficTop = landscape ? CGRectGetMinY(safe) : CGRectGetMaxY(banner);
  CGRect trafficFrame = KNNaviTrafficBarFrame(safe, trafficTop, trafficBottom, landscape);
  if (routeView) {
    // 그림에 예약한 공간과 관계없이 속도계는 오른쪽 열에 고정한다.
    routeView.landscapeSpeedAnchor = landscape && !self.preview && !CGRectIsEmpty(trafficFrame)
      ? CGPointMake(CGRectGetMinX(trafficFrame) - 8, CGRectGetMinY(safe) + 36) : CGPointZero;
    routeView.junctionRailFrame = landscape && !CGRectIsEmpty(trafficFrame)
        ? [self.view convertRect:trafficFrame toView:routeView] : CGRectNull;
    [routeView layoutIfNeeded];
    CGRect artwork = routeView.reservedJunctionArtworkFrame;
    CGRect close = routeView.reservedJunctionCloseFrame;
    if (!CGRectIsEmpty(artwork)) trafficFrame = KNNaviTrafficBarFrameAvoiding(trafficFrame, [routeView convertRect:artwork toView:self.view]);
    if (!CGRectIsEmpty(close)) trafficFrame = KNNaviTrafficBarFrameAvoiding(trafficFrame, [routeView convertRect:close toView:self.view]);
  }
  CGRect shortcut = self.bottomPanel.portraitLastShortcutFrame;
  if (!CGRectIsEmpty(shortcut)) trafficFrame = KNNaviTrafficBarFrameAvoiding(trafficFrame, [self.bottomPanel convertRect:shortcut toView:self.view]);
  self.trafficBar.bounds = (CGRect){CGPointZero, KNNaviTrafficBarDrawingFrame(trafficFrame).size};
  self.trafficBar.center = CGPointMake(CGRectGetMidX(trafficFrame), CGRectGetMidY(trafficFrame));
  [self refreshTrafficBar];
}

// 카드는 회전 카드 자리에만 놓고 아래 지도와 하단 패널은 그대로 만질 수 있게 둔다.
- (void)layoutArrivalCardInSafeArea:(CGRect)safe landscape:(BOOL)landscape footerTop:(CGFloat)footerTop {
  KNNaviArrivalPrompt *card = self.arrivalCard;
  KNNaviRouteView *routeView = [self.naviView isKindOfClass:KNNaviRouteView.class] ? (KNNaviRouteView *)self.naviView : nil;
  if (!card) { routeView.portraitSpeedTop = 0; return; }
  card.hidden = self.bottomPanel.lookupOpen; // 장소 정보를 보는 동안 그 위를 덮지 않는다
  CGFloat top = CGRectGetMinY(safe) + (landscape ? 12 : 8);
  CGFloat width = CGRectGetWidth(safe) - 24;
  if (landscape) width = MIN(width, 360);
  CGFloat height = MIN([card heightForWidth:width], footerTop - 8 - top);
  card.frame = CGRectMake(CGRectGetMinX(safe) + 12, top, MAX(0, width), MAX(0, height));
  routeView.portraitSpeedTop = CGRectGetMaxY([self.view convertRect:card.frame toView:routeView]) + 8;
}

- (void)updateJunctionShortcutFrame {
  if (self.preview || !self.bottomPanel || ![self.naviView isKindOfClass:KNNaviRouteView.class]) return;
  KNNaviRouteView *routeView = (KNNaviRouteView *)self.naviView;
  CGRect controls = self.bottomPanel.junctionShortcutFrame;
  routeView.junctionShortcutFrame = CGRectIsEmpty(controls)
      ? CGRectNull : [self.bottomPanel convertRect:controls toView:routeView];
}

- (void)clearTrafficLocation {
  self.trafficLocationGuide = nil;
  self.trafficMatchedRoute = nil;
}

- (void)clearGuideLocations {
  [self clearTrafficLocation];
  self.laneLocationGuide = nil;
  self.confirmedLocation = nil;
}

- (void)resetTrafficBar {
  [self clearGuideLocations];
  self.initialTrafficRoute = nil;
  self.trafficDisplayedRoute = nil;
  self.trafficReplacedRoute = nil;
  self.trafficRestartRoute = nil;
  [self.trafficBar reset];
}

- (void)hideTrafficBarWhileInactive {
  [self clearGuideLocations];
  self.trafficBar.positionAvailable = NO;
  [self.trafficBar setVisible:NO animated:NO];
}

- (void)replaceTrafficRoute:(KNRoute *)previous withRoute:(KNRoute *)next {
  [self clearGuideLocations];
  self.laneGuide = nil;
  // 유지된 경로의 새 객체면 남긴다.
  if (next != self.confirmedTurnForRoute) [self clearConfirmedTurn];
  if (next != self.shownLaneForRoute) [self clearShownLane];
  // 교체 콜백 직후에도 routesOnGuide가 직전 경로를 반환할 수 있다.
  if (next && next != previous) {
    self.initialTrafficRoute = nil;
    self.trafficReplacedRoute = previous;
  }
}

- (void)refreshTrafficBar {
  if (!self.trafficBar) return;
  KNGuide_Location *guide = self.trafficLocationGuide;
  KNRoute *route = self.trafficMatchedRoute;
  if (self.finished || self.preview || ![KNSDKBridge isLocationUseAllowed]) {
    [self resetTrafficBar]; return;
  }
  if (self.suspended || !self.viewIfLoaded.window ||
      UIApplication.sharedApplication.applicationState != UIApplicationStateActive) {
    [self hideTrafficBarWhileInactive]; return;
  }
  KNRoute *currentRoute = self.guidance.routesOnGuide.firstObject;
  BOOL liveRouteAvailable = self.guidance.guideState == KNGuideState_OnRouteGuide &&
      currentRoute && currentRoute != self.trafficReplacedRoute;
  if (liveRouteAvailable) self.initialTrafficRoute = nil;
  // 안내 엔진이 주 경로를 전달하기 전에도 출발 직전 계산한 경로의 교통색을 사용한다.
  KNRoute *sampleRoute = liveRouteAvailable ? currentRoute : self.initialTrafficRoute;
  BOOL canSample = !self.trafficRouteChanging && !self.changingDestination && !self.safetyScreenQuarantined && !self.arrivalRecovery.waiting &&
      !self.arrivalMessage && sampleRoute;
  KNLocation *origin = canSample && liveRouteAvailable && route == currentRoute && guide.gpsMatched.valid && [self usableRecoveryGPS:guide.gpsOrigin]
      ? guide.locationForPrimaryRoute : nil;
  SInt32 total = sampleRoute.totalDist;
  SInt32 distance = origin ? [sampleRoute remainDistFromLocation:origin] : 0;
  BOOL positionAvailable = distance > 0 && distance <= total;
  if (!positionAvailable) [self clearTrafficLocation];
  self.trafficBar.positionAvailable = positionAvailable;
  // 경로 위치가 오래됐거나 매칭되지 않아도 자차 색은 지도에서 읽는다.
  UIImage *vehicleImage = self.poiListenerMap.userLocation.icon;
  NSArray<UIImage *> *vehicleImages = self.naviView.vehicleImages ?: [KNNaviTheme carImages];
  BOOL vehicleGPSValid = vehicleImage == vehicleImages[0] || vehicleImage == vehicleImages[1];
  if (!vehicleGPSValid && vehicleImage != vehicleImages[2] && vehicleImage != vehicleImages[3]) {
    // KNSDK 1.12.14는 안내 위치를 지도에 반영할 때 gpsMatched.valid로 이미지를 고른다.
    vehicleGPSValid = self.guidance.locationGuide.gpsMatched.valid;
  }
  self.trafficBar.vehicleGPSValid = vehicleGPSValid;
  // 첫 교통 표본이 모두 정보 없음이면 경로를 표시한 뒤에도 다시 읽는다.
  BOOL needsInitialTraffic = !self.trafficBar.hasVerifiedPosition &&
      (self.trafficDisplayedRoute != sampleRoute ||
       [self.trafficBar.states indexOfObjectPassingTest:^BOOL(NSNumber *state, NSUInteger index, BOOL *stop) {
         return state.intValue != KNTrafficState_Unknown;
       }] == NSNotFound);
  if (canSample && (positionAvailable || needsInitialTraffic)) {
    // 첫 경로 매칭 전에는 확인된 출발점에서 교통 표본을 읽는다.
    if (!positionAvailable) {
      origin = sampleRoute.mainRoadList.firstObject.fromLocation;
      distance = origin ? [sampleRoute remainDistFromLocation:origin] : 0;
      if (distance <= 0 || distance > total || total - distance > 3) {
        // 첫 주요 도로가 출발 구간을 건너뛸 때는 SDK의 출발 안내 지점을 확인한다.
        origin = sampleRoute.mainDirectionList.firstObject.location;
        distance = origin ? [sampleRoute remainDistFromLocation:origin] : 0;
      }
    }
    if (distance > 0 && total > 0 && (positionAvailable || llabs((int64_t)distance - total) <= 3)) {
      BOOL restart = positionAvailable && self.trafficRestartRoute == sampleRoute;
      if (restart) [self.trafficBar allowProgressRestart];
      else if (self.trafficDisplayedRoute != sampleRoute) [self.trafficBar resampleOnNextPosition];
      BOOL accepted = [self.trafficBar updateFromLocation:origin
                      remainingDistance:distance
                          totalDistance:total
                                   time:positionAvailable ? guide.gpsOrigin.timestamp.timeIntervalSince1970 : NSProcessInfo.processInfo.systemUptime];
      if (accepted) {
        self.trafficDisplayedRoute = sampleRoute;
        self.trafficReplacedRoute = nil;
        if (restart) self.trafficRestartRoute = nil;
      } else {
        [self clearTrafficLocation];
        self.trafficBar.positionAvailable = NO;
      }
    }
  }
  BOOL browsing = self.mapDetached || (self.hasNaviScreenState &&
      (self.naviScreenState == DriveTouch || self.naviScreenState == DriveFullRoute || self.naviScreenState == SafetyTouch));
  BOOL hasFrame = !CGRectIsEmpty(self.trafficBar.bounds);
  BOOL guiding = (self.guidance || self.trafficDisplayedRoute) && !self.arrivalMessage;
  [self.trafficBar setVisible:hasFrame && guiding && !browsing animated:hasFrame && guiding];
}

// 회전 카드가 거리와 함께 유효한 동안 차로도 보인다. 신선도는 카드와 같은 기준을 쓴다.
- (BOOL)canShowLane {
  KNGuide_Route *guide = self.shownLaneGuide;
  KNRoute *route = self.guidance.routesOnGuide.firstObject;
  if (self.finished || self.preview || !self.viewIfLoaded.window || ![KNSDKBridge isLocationUseAllowed] ||
      UIApplication.sharedApplication.applicationState != UIApplicationStateActive ||
      !route || route != self.shownLaneForRoute || route == self.trafficReplacedRoute ||
      self.guidance.guideState != KNGuideState_OnRouteGuide || self.routeLostAt || self.changingDestination ||
      self.arrivalRecovery.waiting || self.arrivalMessage || self.safetyScreenQuarantined || self.suspended ||
      self.mapDetached || guide.hipassInfo) return NO;

  KNLane *lane = guide.lane;
  KNDirection *turn = self.shownTurn;
  KNRoute *laneRoute = self.shownLaneRoute;
  if (!lane.location || !turn.location || !self.shownTurnPosition ||
      lane.laneInfos.count == 0 || lane.laneInfos.count > 10 ||
      (!KNNaviLocationBelongsToRoute(guide.curDirection.location, laneRoute) &&
       !KNNaviRouteContainsDirection(laneRoute, guide.curDirection))) return NO;

  SInt32 remaining = [self.shownTurnRoute remainDistFromLocation:self.shownTurnPosition];
  SInt32 turnEnd = [self.shownTurnRoute remainDistFromLocation:turn.location];
  SInt32 laneEnd = [laneRoute remainDistFromLocation:lane.location];
  // 유지된 경로의 새 객체는 같은 지점의 거리가 2m까지 다르게 반올림된다.
  SInt32 tolerance = laneRoute == self.shownTurnRoute ? 0 : 2;
  // 내 위치보다 앞이고 현재 회전을 넘지 않은 차로만 표시한다.
  if (turnEnd < 0 || laneEnd < 0 || laneEnd < turnEnd - tolerance ||
      remaining <= laneEnd || remaining > self.shownTurnRoute.totalDist) return NO;
  // 회전보다 앞 교차로의 차로는 회전 방향과 다른 것이 정상이라 방향을 비교하지 않는다.
  BOOL atTurn = laneEnd <= turnEnd + tolerance;

  NSInteger expectedHighlight = 0;
  switch (turn.rgCode) {
    case KNRGCode_Straight: expectedHighlight = 4; break;
    case KNRGCode_LeftTurn: expectedHighlight = 2; break;
    case KNRGCode_RightTurn: expectedHighlight = 6; break;
    case KNRGCode_UTurn: expectedHighlight = 1; break;
    case KNRGCode_LeftDirection: expectedHighlight = 3; break;
    case KNRGCode_RightDirection: expectedHighlight = 5; break;
    default: break;
  }
  // 복합 차로에서는 SDK가 진행 화살표와 추천 차로를 따로 알려 준다.
  BOOL hasSuggestion = NO;
  for (KNLane_LaneInfo *info in lane.laneInfos) {
    if (info.suggest > 0) { hasSuggestion = YES; break; }
  }
  for (KNLane_LaneInfo *info in lane.laneInfos) {
    if (!(hasSuggestion ? info.suggest > 0 : info.highlightType > 0)) continue;
    if (info.busType != 0) return NO;
    // 앱이 방향을 확정할 수 없는 안내 코드는 같은 회전 지점의 SDK 추천을 사용한다.
    if (atTurn && expectedHighlight && ((!hasSuggestion && info.highlightType != expectedHighlight) ||
        !(info.turnType & (1 << (expectedHighlight - 1))))) return NO;
  }
  if (self.farLane && ![self.farLane showsLane:KNNaviLaneKey(lane) atMeters:remaining - laneEnd]) return NO;
  self.laneAheadOfTurn = !atTurn;
  return YES;
}

// 같은 경로에서 갈림길을 지나 다음 지점으로 넘어갔으면 함께 온 먼 차로를 잠시 숨긴다.
- (void)holdFarLaneInGuide:(KNGuide_Route *)guide route:(KNRoute *)route {
  KNDirection *previous = self.shownLaneGuide.curDirection, *turn = guide.curDirection;
  if (!previous.location || !turn.location || !route || route != self.shownLaneRoute) return;
  SInt32 passed = [route remainDistFromLocation:previous.location];
  if ([route remainDistFromLocation:turn.location] >= passed) return;
  if (!KNNaviIsForkCode(previous.rgCode)) { [self.farLane clear]; return; }
  if (!self.farLane) self.farLane = [KNNaviFarLane new];
  KNLane *lane = KNNaviLocationBelongsToRoute(guide.lane.location, route) ? guide.lane : nil;
  [self.farLane forkPassedWithLane:lane ? KNNaviLaneKey(lane) : nil
                            passed:lane && [route remainDistFromLocation:lane.location] >= passed];
}

// SDK는 경로를 벗어난 뒤에도 유효한 매칭을 새 시각으로 계속 준다(실측). 이탈 여부는 routeLostAt으로 따로 가린다.
- (BOOL)guide:(KNGuide_Location *)guide matchesRoute:(KNRoute *)route {
  return guide.gpsMatched.valid && [self guide:guide isRecentOnRoute:route];
}

// 추정 위치도 포함한다. GPS가 끊기면 SDK가 무효 위치를 새 시각으로 준다(실측).
- (BOOL)guide:(KNGuide_Location *)guide isRecentOnRoute:(KNRoute *)route {
  KNLocation *location = guide.locationForPrimaryRoute;
  NSDate *timestamp = guide.gpsOrigin.timestamp;
  if (!timestamp || fabs(timestamp.timeIntervalSinceNow) > 10 ||
      !KNNaviLocationBelongsToRoute(location, route)) return NO;
  SInt32 remaining = [route remainDistFromLocation:location];
  return remaining >= 0 && remaining <= route.totalDist;
}

// 터널에서는 SDK가 추정 위치를 계속 전진시키고, 일반 도로에서는 약 1초 뒤 멈춘다(실측).
// 무효 위치는 지금까지 확인한 곳보다 앞으로 나아갔을 때만 확인으로 친다. 시각만 새로우면 치지 않는다.
- (void)confirmProgressWithGuide:(KNGuide_Location *)guide {
  KNRoute *route = self.guidance.routesOnGuide.firstObject;
  if (!route || ![self guide:guide isRecentOnRoute:route]) return;
  SInt32 remaining = [route remainDistFromLocation:guide.locationForPrimaryRoute];
  BOOL sameRoute = route == self.progressRoute;
  BOOL confirmed = guide.gpsMatched.valid || (sameRoute && remaining < self.progressRemaining);
  if (confirmed || !sameRoute) {
    self.progressRoute = route;
    self.progressRemaining = remaining;
    self.progressPosition = guide.locationForPrimaryRoute;
  }
  if (confirmed) self.confirmedLocation = guide;
}

// 활성 경로 위의 최근 위치만 돌려준다. 위치 콜백 전에는 SDK가 보관한 값을 읽는다.
- (KNGuide_Location *)matchedGuideOnRoute:(KNRoute *)route {
  if ([self guide:self.laneLocationGuide matchesRoute:route]) return self.laneLocationGuide;
  KNGuide_Location *stored = self.guidance.locationGuide;
  if ([self guide:stored matchesRoute:route]) return stored;
  return [self guide:self.confirmedLocation isRecentOnRoute:route] ? self.confirmedLocation : nil;
}

- (KNLocation *)startOfRoute:(KNRoute *)route {
  KNDirection *start = route.mainDirectionList.firstObject;
  return start.rgCode == KNRGCode_Start && KNNaviLocationBelongsToRoute(start.location, route) ? start.location : nil;
}

// 출발·새 경로 직후 SDK가 첫 회전을 알리기 전까지 경로의 안내 지점에서 첫 회전을 고른다.
// 진행 거리를 알 때만 쓴다. 위치가 없으면 아직 출발점에 있을 때만 출발점부터 잰다.
- (KNNaviRouteTurn *)firstTurnOnRoute:(KNRoute *)route position:(KNLocation **)position {
  if (!self.awaitingFirstTurn) return nil;
  if (!*position) {
    KNLocation *start = [self startOfRoute:route];
    if (!start) return nil;
    // SDK는 경로를 유지하면서 객체를 새로 만들기도 해 전체 거리로도 같은 경로인지 본다.
    BOOL knownProgress = self.progressRoute &&
        (self.progressRoute == route || abs(self.progressRoute.totalDist - route.totalDist) <= 2);
    if (knownProgress && self.progressRemaining + 2 < [route remainDistFromLocation:start]) return nil;
    *position = start;
  }
  return [self listedTurnOnRoute:route within:[route remainDistFromLocation:*position]];
}

// 남은 거리가 remaining 이하인 안내 지점 중 제목이 있는 첫 지점. 회전이 없으면 경유지나 목적지가 된다.
// 목록은 SDK의 현재 지시와 다를 수 있어(실측) SDK가 쓸 수 있는 지시를 주지 않을 때만 쓴다.
- (KNNaviRouteTurn *)listedTurnOnRoute:(KNRoute *)route within:(SInt32)remaining {
  KNNaviRouteTurn *turn = nil;
  for (KNDirection *direction in route.mainDirectionList) {
    if (direction.rgCode == KNRGCode_Start || [route remainDistFromLocation:direction.location] > remaining ||
        !KNNaviDirectionTitle(direction, 0, 0)) continue;
    if (turn) {
      turn.nextDirection = direction;
      break;
    }
    turn = [KNNaviRouteTurn new];
    turn.curDirection = direction;
  }
  return turn;
}

// 동작도 지명도 없는 지점이면 그다음 쓸 수 있는 지점을 대신 돌려준다.
- (id<KNNaviTurn>)titledTurn:(id<KNNaviTurn>)turn onRoute:(KNRoute *)route {
  KNDirection *direction = turn.curDirection;
  if (!direction || KNNaviDirectionTitle(direction, 0, 0)) return turn;
  return [self listedTurnOnRoute:route within:[route remainDistFromLocation:direction.location]];
}

// 위치가 만료된 동안 거리를 잴 마지막 확인 위치의 경로. 경로 유지로 객체만 바뀌었으면 이전 객체를 돌려준다.
- (KNRoute *)progressRouteForRoute:(KNRoute *)route {
  KNRoute *previous = self.progressRoute;
  if (!route || !previous || !self.progressPosition) return nil;
  if (previous == route) return previous;
  KNDirection *ahead = [self listedTurnOnRoute:previous within:self.progressRemaining].curDirection;
  return ahead && abs(previous.totalDist - route.totalDist) <= 2 && KNNaviRouteContainsDirection(route, ahead) ? previous : nil;
}

// 이탈 뒤에는 원본 GPS가 매칭 좌표 50m 안에서 세 번 이어서, 모두 10m 이상 전진해야 돌아온 것으로 본다(실측 근거).
// - 다른 도로를 달리면 매칭 좌표는 그 도로를 따라가고 경로의 남은 거리만 멈춘다 → 전진을 확인한다.
// - 수백 미터 떨어진 채로도 남은 거리가 조금씩 줄고 지시 콜백이 온다 → 원본 GPS와의 거리를 확인한다.
- (void)confirmRouteReturnWithGuide:(KNGuide_Location *)guide {
  if (!self.routeLostAt || self.trafficRouteChanging) return;
  KNRoute *route = self.guidance.routesOnGuide.firstObject;
  KNGPSData *gps = guide.gpsOrigin;
  KNLocation *location = guide.locationForPrimaryRoute;
  if (!route || self.guidance.guideState != KNGuideState_OnRouteGuide || !gps.valid ||
      [gps.timestamp compare:self.routeLostAt] != NSOrderedDescending || ![self guide:guide matchesRoute:route] ||
      hypot(gps.pos.x - location.pos.x, gps.pos.y - location.pos.y) > 50) {
    self.returnFixes = 0;
    return;
  }
  SInt32 remaining = [route remainDistFromLocation:location];
  if (self.returnFixes > 0 && remaining == self.returnLastRemaining) return;
  if (self.returnFixes == 0 || remaining > self.returnLastRemaining) {
    self.returnFixes = 0;
    self.returnStartRemaining = remaining;
  }
  self.returnLastRemaining = remaining;
  self.returnFixes++;
  if (self.returnFixes >= 3 && self.returnStartRemaining - remaining >= 10) self.routeLostAt = nil;
}

// 경로 확인이나 재탐색이 끝났다. 이탈했다면 돌아온 것이 확인될 때까지 routeLostAt은 남긴다.
- (void)finishRouteCheck {
  self.trafficRouteChanging = NO;
  self.routeRefreshEnd = nil;
  self.returnFixes = 0;
}

- (void)clearConfirmedTurn {
  self.confirmedTurn = nil;
  self.confirmedTurnRoute = nil;
  self.confirmedTurnPosition = nil;
  self.confirmedTurnForRoute = nil;
}

- (void)rememberTurn:(id<KNNaviTurn>)guide onRoute:(KNRoute *)route position:(KNLocation *)position {
  KNDirection *turn = guide.curDirection;
  if (!KNNaviLocationBelongsToRoute(turn.location, route) && !KNNaviRouteContainsDirection(route, turn)) return;
  if (!position && route == self.confirmedTurnRoute) position = self.confirmedTurnPosition;
  // 새 경로 객체의 위치가 아직 없으면, 같은 회전은 거리를 잴 수 있는 이전 객체의 것을 계속 쓴다.
  if (!position && self.confirmedTurnPosition && route == self.confirmedTurnForRoute &&
      KNNaviRouteContainsDirection(self.confirmedTurnRoute, turn)) return;
  // 이 경로에서 위치를 한 번도 받지 못했으면 출발점에서 잰다. 객체만 바뀐 같은 경로는 전체 거리로 알아본다.
  KNRoute *travelled = self.progressRoute ?: self.confirmedTurnPosition ? self.confirmedTurnRoute : nil;
  if (!position && (!travelled || abs(travelled.totalDist - route.totalDist) > 2)) position = [self startOfRoute:route];
  self.confirmedTurnPosition = position;
  self.confirmedTurn = guide;
  self.confirmedTurnRoute = route;
  self.confirmedTurnForRoute = route;
}

// 최근 위치가 없을 때 유지할 지시. 위치(추정 포함)가 회전을 지나지 않았어야 한다.
// 경로에 맞지 않는 GPS가 이어져도 SDK가 이탈을 알리기 전에는 유지한다.
- (id<KNNaviTurn>)heldTurnOnRoute:(KNRoute *)route {
  if (!self.confirmedTurn || route != self.confirmedTurnForRoute) return nil;
  BOOL knownProgress = self.progressRoute && (self.progressRoute == route || self.progressRoute == self.confirmedTurnRoute);
  if (knownProgress && [self.confirmedTurnRoute remainDistFromLocation:self.confirmedTurn.curDirection.location] > self.progressRemaining) return nil;
  return self.confirmedTurn;
}

- (BOOL)turn:(id<KNNaviTurn>)turn isAheadOf:(KNLocation *)position onRoute:(KNRoute *)route {
  KNDirection *direction = turn.curDirection;
  return direction && direction.rgCode != KNRGCode_Start && position &&
      (KNNaviLocationBelongsToRoute(direction.location, route) || KNNaviRouteContainsDirection(route, direction)) &&
      [route remainDistFromLocation:direction.location] <= [route remainDistFromLocation:position];
}

// 카드가 실제 회전을 거리와 함께 보일 때만 차로 판단에 쓸 회전을 기록한다.
- (void)recordShownTurn:(id<KNNaviTurn>)turn route:(KNRoute *)route position:(KNLocation *)position inView:(KNNaviRouteView *)routeView {
  BOOL shown = routeView.maneuverTitle && position;
  self.shownTurn = shown ? turn.curDirection : nil;
  self.shownTurnRoute = shown ? route : nil;
  self.shownTurnPosition = shown ? position : nil;
}

// 보일 회전을 모르면 경로 자체에서 아는 다음 경유지나 목적지까지의 거리를 쓴다. 위치를 모르면 경로 전체에서 잰다.
- (void)showPlaceOnRoute:(KNRoute *)route position:(KNLocation *)position inView:(KNNaviRouteView *)routeView {
  KNTrip *trip = self.guidance.trip ?: self.trip;
  NSString *name = trip.goal.name, *fallback = KNNaviManeuverTitle(KNRGCode_Goal, 0, 0);
  SInt32 remaining = position ? [route remainDistFromLocation:position] : -1;
  if (remaining < 0) remaining = route.totalDist > 0 ? route.totalDist : -1;
  SInt32 distance = remaining;
  NSString *viaTitle = KNNaviManeuverTitle(KNRGCode_Via, 0, 0);
  KNPOI *via = KNNaviTripRemainingVias(trip).firstObject;
  for (KNDirection *direction in via ? route.mainDirectionList : @[]) {
    SInt32 beyond = [route remainDistFromLocation:direction.location];
    if (![KNNaviManeuverTitle(direction.rgCode, 0, 0) isEqualToString:viaTitle] || beyond < 0 || beyond > remaining) continue;
    // SDK가 남은 경유지에 다시 매긴 ‘경유지1’ 같은 이름은 번호 없이 쓴다.
    BOOL numbered = [via.name rangeOfString:@"^경유지\\s*\\d*$" options:NSRegularExpressionSearch].location != NSNotFound;
    name = numbered ? nil : via.name;
    fallback = viaTitle;
    distance = remaining - beyond;
    break;
  }
  [routeView showPlace:name fallback:fallback atDistance:distance];
}

- (void)updateManeuverInView:(KNNaviRouteView *)routeView {
  KNRoute *primary = self.guidance.routesOnGuide.firstObject;
  // 경로를 바꾼 직후 routesOnGuide가 잠깐 이전 경로를 돌려줘도 새 경로로 이어서 보인다.
  if (primary && primary == self.trafficReplacedRoute && self.trafficRestartRoute) primary = self.trafficRestartRoute;
  BOOL switching = self.changingDestination || self.arrivalRecovery.waiting || self.arrivalMessage;
  BOOL active = primary && primary != self.trafficReplacedRoute && !switching &&
      self.guidance.guideState == KNGuideState_OnRouteGuide;
  BOOL usable = active && !self.routeLostAt;
  KNGuide_Location *matched = usable ? [self matchedGuideOnRoute:primary] : nil;
  KNLocation *position = matched.locationForPrimaryRoute;
  if (matched && (!self.turnConfirmedAt || [matched.gpsOrigin.timestamp compare:self.turnConfirmedAt] == NSOrderedDescending)) {
    self.turnConfirmedAt = matched.gpsOrigin.timestamp;
  }
  // 위치도 지시 콜백도 10초 동안 없으면 콜백 지시를 그대로 믿지 않는다. GPS가 끊긴 것이면 아래에서 따로 유지한다.
  BOOL freshTurn = self.turnConfirmedAt && fabs(self.turnConfirmedAt.timeIntervalSinceNow) <= 10;
  KNGuide_Route *guide = usable && freshTurn && primary == self.laneRoute && !self.trafficRouteChanging ? self.laneGuide : nil;
  // 위치가 회전을 지났으면 콜백 지시가 아직 바뀌지 않았어도 내린다.
  if (guide && position && [primary remainDistFromLocation:guide.curDirection.location] > [primary remainDistFromLocation:position]) guide = nil;
  // ‘출발’은 할 일을 알려 주지 않으므로 회전으로 치지 않는다.
  // 경로가 바뀐 뒤 늦게 온 이전 경로의 지시가 새 경로의 첫 회전을 막지 않게 한다.
  KNDirection *turn = guide.curDirection;
  if (turn.rgCode == KNRGCode_Start ||
      (!KNNaviLocationBelongsToRoute(turn.location, primary) && !KNNaviRouteContainsDirection(primary, turn))) guide = nil;
  if (guide) self.awaitingFirstTurn = NO;
  id<KNNaviTurn> shown = [self titledTurn:guide onRoute:primary];
  // 새로고침과 교통 확인은 카드를 그대로 두고, 이탈은 직전 회전을 잠깐 유지한 뒤에만 재탐색으로 바꾼다.
  BOOL holdingLostTurn = self.routeLostAt && self.lostTurnHoldEnd.timeIntervalSinceNow > 0;
  BOOL rerouting = switching || (self.trafficRouteChanging && self.routeLostAt);
  // 탐색이 실패나 경로 유지로 끝났어도 돌아온 것이 확인되기 전에는 지난 회전 대신 이탈 상태를 보인다.
  NSString *status = rerouting ? KNNaviReroutingStatus : self.routeLostAt ? KNNaviOffRouteStatus : nil;
  if (switching || (self.routeLostAt && !holdingLostTurn)) [self clearConfirmedTurn];
  if (holdingLostTurn && self.confirmedTurn) {
    [routeView holdTurn:self.confirmedTurn from:self.confirmedTurnPosition];
    [routeView updateManeuverWithGuide:self.confirmedTurn recentGuide:nil route:self.confirmedTurnRoute
                              position:self.confirmedTurnPosition status:status];
    [self recordShownTurn:self.confirmedTurn route:self.confirmedTurnRoute position:self.confirmedTurnPosition inView:routeView];
    return;
  }
  id<KNNaviTurn> recent = position ? self.guidance.routeGuide : nil;
  if (!shown && usable) {
    recent = [self turn:recent isAheadOf:position onRoute:primary] ? [self titledTurn:recent onRoute:primary] : nil;
    if (!recent) recent = [self firstTurnOnRoute:primary position:&position];
    // SDK의 지시가 비었거나 이미 지났으면 지금 위치에서 가장 가까운 앞쪽 지점을 쓴다.
    if (!recent && position) recent = [self listedTurnOnRoute:primary within:[primary remainDistFromLocation:position]];
  }
  // 위치가 끊긴 동안에는 마지막으로 확인한 위치에서 잰 거리를 그대로 둔다.
  if (usable && (shown || recent)) [self rememberTurn:shown ?: recent onRoute:primary position:position];
  if (shown != guide && !position && !self.confirmedTurnPosition) {
    // 대신 고른 지점은 위치를 모르면 거리를 잴 수 없다. SDK 카드의 거리는 건너뛴 지점의 것이다.
    shown = nil;
    [self clearConfirmedTurn];
  }
  KNRoute *route = active ? primary : nil;
  if (usable && !position) {
    id<KNNaviTurn> held = [self heldTurnOnRoute:primary];
    KNRoute *measured = held ? nil : [self progressRouteForRoute:primary];
    if (measured) {
      held = [self listedTurnOnRoute:measured within:self.progressRemaining];
      position = self.progressPosition;
      route = measured;
      if (held) {
        self.confirmedTurn = held;
        self.confirmedTurnRoute = measured;
        self.confirmedTurnPosition = position;
        self.confirmedTurnForRoute = primary;
      }
    }
    if (held) {
      [routeView holdTurn:held from:self.confirmedTurnPosition];
      [routeView updateManeuverWithGuide:held recentGuide:nil route:self.confirmedTurnRoute
                                position:self.confirmedTurnPosition status:status];
      if (!routeView.maneuverTitle) [self showPlaceOnRoute:primary position:nil inView:routeView];
      [self recordShownTurn:held route:self.confirmedTurnRoute position:self.confirmedTurnPosition inView:routeView];
      return;
    }
  }
  if (usable && position && !shown && !recent) {
    // 이미 지난 회전은 이탈 뒤에도 되살리지 않는다.
    [self clearConfirmedTurn];
    [self showPlaceOnRoute:route position:position inView:routeView];
    [self recordShownTurn:nil route:nil position:nil inView:routeView];
    return;
  }
  [routeView updateManeuverWithGuide:shown recentGuide:recent route:route position:position status:status];
  if (usable && !routeView.maneuverTitle) [self showPlaceOnRoute:route position:position inView:routeView];
  [self recordShownTurn:shown ?: recent route:primary position:position inView:routeView];
}

// SDK는 경로를 유지한다고 알리면서도 경로 객체와 최근 지시를 새로 만든다(실측).
// 전체 거리와 회전 지점이 같을 때만(반올림 오차 2m 허용) 같은 경로로 본다.
- (BOOL)route:(KNRoute *)route continuesRoute:(KNRoute *)previous withTurn:(KNDirection *)turn {
  return route && previous && !self.routeLostAt && abs(route.totalDist - previous.totalDist) <= 2 &&
      KNNaviRouteContainsDirection(route, turn);
}

// 확인한 회전과 차로를 새 경로 객체에서도 유지한다.
- (void)keepGuidanceOnUnchangedRoute {
  KNRoute *route = self.guidance.routesOnGuide.firstObject;
  if (route != self.confirmedTurnForRoute &&
      [self route:route continuesRoute:self.confirmedTurnRoute withTurn:self.confirmedTurn.curDirection]) {
    self.confirmedTurnForRoute = route;
  }
  if (route != self.shownLaneForRoute &&
      [self route:route continuesRoute:self.shownLaneRoute withTurn:self.shownLaneGuide.curDirection]) {
    self.shownLaneForRoute = route;
  }
}

- (void)clearShownLane {
  [self.farLane clear];
  self.shownLaneGuide = nil;
  self.shownLaneRoute = nil;
  self.shownLaneForRoute = nil;
}

- (void)updateBottomPanel {
  [self.currentLocationExpiryTimer invalidate];
  self.currentLocationExpiryTimer = nil;
  if (self.finished) return;
  [self updateArrivalCard];
  [self refreshTrafficBar];
  KNTrip *trip = self.guidance.trip;
  NSMutableDictionary *state = [@{@"volume":@(self.volume), @"busy":@(self.changingDestination || self.arrivalRecovery.requesting)} mutableCopy];
  BOOL awaitingArrivalRoute = self.arrivalRecovery.waiting || self.arrivalMessage;
  if (!awaitingArrivalRoute && trip) {
    [self recordDrivenTrip:trip];
    SInt32 distance = trip.remainDist;
    SInt32 time = trip.remainTime;
    if (distance >= 0 && time >= 0) {
      self.lastRouteSummary = @{@"remainingDistance":@(distance), @"remainingTime":@(time)};
    }
  }
  // 도착하면 남은 거리·도착 시각을 내리고 새로고침 자리에 '안내 종료'를 놓는다.
  if (awaitingArrivalRoute) {
    state[@"arrived"] = @YES;
    state[@"shortcutsHidden"] = @(self.arrivalCard != nil);
  } else [state addEntriesFromDictionary:self.lastRouteSummary ?: @{}];
  state[@"refreshing"] = @(self.routeRefreshEnd.timeIntervalSinceNow > 0);
  state[@"goalName"] = self.trip.goal.name ?: @"";
  NSString *goalAddress = self.trip.goal ? GoalAddressAt(self.trip.goal.pos) : nil;
  if (!goalAddress.length && awaitingArrivalRoute) goalAddress = [self lookedUpGoalAddress];
  if (goalAddress.length) state[@"goalAddress"] = goalAddress;
  BOOL freshGPS = self.currentLocationGPSAt && fabs(self.currentLocationGPSAt.timeIntervalSinceNow) <= 10;
  BOOL freshName = self.currentLocationAt && fabs(self.currentLocationAt.timeIntervalSinceNow) <= 10;
  NSString *name = freshName ? self.currentLocationName : nil;
  if ((!self.currentRoadAvailable || !freshName) && [self hasCurrentRegion]) name = self.currentRegionName;
  state[@"currentLocationName"] = freshGPS ? (name ?: @"") : @"";
  state[@"currentLocationStatus"] = freshGPS ? (self.regionRequestInFlight ? @"주소 확인 중" : @"주소 정보 없음") : @"GPS 수신 대기";
  state[@"showRecenter"] = @(self.mapControlsHidden && self.mapDetached);
  state[@"showZoom"] = @(self.mapControlsHidden && self.mapDetached && !self.preview && !awaitingArrivalRoute &&
      (!self.hasNaviScreenState || (self.naviScreenState != SafetyNormal && self.naviScreenState != SafetyTouch)));
  state[@"nextTurnNight"] = @(self.naviView.nextDirView.isNight);
  state[@"canRouteEdit"] = @(KNNaviRouteEditingEnabled && !self.previewPresentationPending && self.trip.vias.count <= 3);
  if (!self.preview && [self.naviView isKindOfClass:KNNaviRouteView.class]) {
    KNNaviRouteView *routeView = (KNNaviRouteView *)self.naviView;
    // 경로 목록보다 위치나 타이머가 먼저 와도 새 객체에서 끊기지 않게 한다.
    if (self.unchangedRoutePending) [self keepGuidanceOnUnchangedRoute];
    [self updateManeuverInView:routeView];
    BOOL showsLane = [self canShowLane];
    routeView.laneAhead = showsLane && self.laneAheadOfTurn;
    [routeView setLaneSuppressed:!showsLane && !self.laneGuide.hipassInfo];
  }
  [self.bottomPanel updateState:state];
  [self updateJunctionShortcutFrame];
  // SDK 콜백이 끊겨도 마지막 위치 문자열이 화면에 무기한 남지 않게 한다.
  NSTimeInterval expiry = DBL_MAX;
  for (NSDate *timestamp in @[self.currentLocationGPSAt ?: NSDate.distantPast,
                              self.currentLocationAt ?: NSDate.distantPast,
                              self.turnConfirmedAt ?: NSDate.distantPast,
                              self.trafficLocationGuide.gpsOrigin.timestamp ?: NSDate.distantPast]) {
    NSTimeInterval remaining = 10 + timestamp.timeIntervalSinceNow;
    if (remaining > 0) expiry = MIN(expiry, remaining);
  }
  if ((!self.currentRoadAvailable || !freshName) && [self hasCurrentRegion]) {
    expiry = MIN(expiry, 120 + self.currentRegionAt.timeIntervalSinceNow);
  }
  for (NSDate *end in @[self.lostTurnHoldEnd ?: NSDate.distantPast, self.routeRefreshEnd ?: NSDate.distantPast]) {
    if (end.timeIntervalSinceNow > 0) expiry = MIN(expiry, end.timeIntervalSinceNow);
  }
  if (expiry != DBL_MAX) {
    __weak KNNaviViewController *weakSelf = self;
    self.currentLocationExpiryTimer = [NSTimer timerWithTimeInterval:MAX(0.02, expiry) repeats:NO block:^(NSTimer *timer) {
      [weakSelf updateBottomPanel];
    }];
    [NSRunLoop.mainRunLoop addTimer:self.currentLocationExpiryTimer forMode:NSRunLoopCommonModes];
  }
}

- (void)recordDrivenTrip:(KNTrip *)trip {
  SInt32 distance = trip.elapsedDist, time = trip.elapsedTime;
  if (distance < 0 || time < 0) return;
  if (trip != self.drivenTrip) {
    self.drivenBaseDistance += self.drivenTripDistance;
    self.drivenBaseTime += self.drivenTripTime;
    self.drivenTripDistance = self.drivenTripTime = 0;
    self.drivenTrip = trip;
  }
  self.hasDriven = YES;
  self.drivenTripDistance = MAX(self.drivenTripDistance, distance);
  self.drivenTripTime = MAX(self.drivenTripTime, time);
}

- (void)hazardTapped {
  if (KNNaviGuideMenuActionsEnabled && self.onMenu != nil) self.onMenu(101);
}

- (void)updateBottomPanelVisibility {
  // 지도 이동·전체 경로·구간 정보에서는 SDK 안내 UI와 함께 숨긴다.
  // hidden은 터치와 접근성 탐색도 막으므로 투명한 버튼이 지도 위에 남지 않는다.
  // SDK가 초기 상태 콜백을 생략해도 기존 종료 수단은 유지한다.
  BOOL visible = !self.bottomPanel.ready && !self.preview && !self.finished && (!self.hasNaviScreenState ||
      self.naviScreenState == DriveNormal || self.naviScreenState == SafetyNormal);
  // 정상 모드 enum이 그대로인 패닝에서도 하단 안내 바와 함께 숨긴다.
  // 초기 구성 중 아직 없는 뷰는 숨김 신호로 간주하지 않는다.
  BOOL sdkRequestedHidden = self.panelHiddenViews
    ? [self.panelHiddenViews isRequestedHidden:self.naviView.bottomView] : self.naviView.bottomView.hidden;
  if (!self.arrivalRecovery.waiting && !self.arrivalMessage && sdkRequestedHidden) visible = NO;
  if (self.safetyScreenQuarantined && !self.preview && !self.finished && !self.bottomPanel.ready) visible = YES;
  BOOL showFallback = visible && self.bottomPanel.failed && !self.suspended;
  self.bottomPanel.hidden = !(self.bottomPanel.ready || showFallback);
  self.endButton.hidden = !visible || showFallback || self.arrivalCard;
}

- (void)updateCustomControlsVisibility {
  [self updateBottomPanelVisibility];
  self.hazardButton.hidden = YES;
  [self refreshTrafficBar];
}

- (void)observeValueForKeyPath:(NSString *)keyPath ofObject:(id)object
                       change:(NSDictionary<NSKeyValueChangeKey,id> *)change context:(void *)context {
  if (context == &kMotoMapBottomVisibilityContext) {
    if (!self.bottomPanel.ready && self.bottomPanel.failed) {
      // SDK가 요청한 hidden 값을 panelHiddenViews가 기록한 뒤 읽는다.
      __weak KNNaviViewController *weakSelf = self;
      dispatch_async(dispatch_get_main_queue(), ^{ [weakSelf updateCustomControlsVisibility]; });
    } else {
      [self updateCustomControlsVisibility];
    }
    return;
  }
  [super observeValueForKeyPath:keyPath ofObject:object change:change context:context];
}

- (void)startObservingBottomView {
  [self stopObservingBottomView];
  self.observedBottomView = self.naviView.bottomView;
  [self.observedBottomView addObserver:self forKeyPath:@"hidden"
                              options:NSKeyValueObservingOptionInitial
                              context:&kMotoMapBottomVisibilityContext];
}

- (void)stopObservingBottomView {
  [self.observedBottomView removeObserver:self forKeyPath:@"hidden"
                                 context:&kMotoMapBottomVisibilityContext];
  self.observedBottomView = nil;
}

- (void)dealloc {
  [NSNotificationCenter.defaultCenter removeObserver:self];
  [self.footerPositionTimer invalidate];
  [self.footerPositionRequest cancel];
  [self stopObservingBottomView];
  [self.bottomPanel invalidate];
}

// KNNaviMapView 는 내부 KNMapView 를 노출하지 않는다 — 서브뷰 트리에서 찾는다.
// 문서화되지 않은 접근이라 SDK 업데이트로 못 찾게 될 수 있지만, 그 경우
// POI 탭 기능만 조용히 빠질 뿐 다른 동작에는 영향이 없다.
- (KNMapView *)findInnerMapViewIn:(UIView *)view depth:(int)depth {
  if (depth > 6) return nil;
  for (UIView *sub in view.subviews) {
    if ([sub isKindOfClass:[KNMapView class]]) return (KNMapView *)sub;
    KNMapView *found = [self findInnerMapViewIn:sub depth:depth + 1];
    if (found != nil) return found;
  }
  return nil;
}

- (void)attachPoiListener {
  KNMapView *inner = [self findInnerMapViewIn:self.naviView.mapView depth:0];
  // eventListener 는 weak — self(화면과 수명 동일)를 그대로 걸어도 안전하다
  inner.poiProperties.eventListener = self;
  // 안내 지도에는 앱 마커를 올리지 않는다. SDK 기본 POI 만 보이고 탭은 앱 시트로 받는다(NAV-059).
  self.poiListenerMap = inner;
  // 마커는 SDK 지도 뷰가 이미 받고 있다. 경유지 핀만 앱이 처리하고 나머지는 그대로 넘긴다(NAV-214).
  if (inner && inner.markerEventListener != self) {
    self.sdkMarkerListener = inner.markerEventListener;
    inner.markerEventListener = self;
  }
  [self updateBottomPanel];
}

// SDK는 경유지 핀을 누르면 핀 옆에 창을 띄운다. 넘기지 않고 앱 시트를 연다.
- (void)mapView:(KNMapView *)aMapView onSingleTappedWithMarker:(KNMapMarker *)aMarker {
  if (!KNNaviIsViaMarker(aMarker)) { [self.sdkMarkerListener mapView:aMapView onSingleTappedWithMarker:aMarker]; return; }
  if (!KNNaviRouteEditingEnabled || ![self canRefreshFooterPosition] || self.changingDestination ||
      self.presentedViewController || !self.onViaTap) return;
  NSArray<KNPOI *> *remaining = KNNaviTripRemainingVias(self.guidance.trip ?: self.trip);
  NSUInteger index = KNNaviViaIndexAt(aMarker.coordinate, remaining);
  if (index == NSNotFound) return; // 이미 지난 경유지
  // 미리보기가 받는 좌표와 똑같아야 어느 경유지인지 찾을 수 있다.
  NSMutableDictionary *point = [[KNNaviPresenter pointSnapshot:remaining[index]] mutableCopy];
  if ([point[@"name"] length] == 0 || [point[@"name"] isEqual:@"경유지"]) point[@"name"] = [NSString stringWithFormat:@"경유지 %lu", (unsigned long)index + 1];
  self.onViaTap(point);
}
- (void)mapView:(KNMapView *)aMapView onDoubleTappedWithMarker:(KNMapMarker *)aMarker {
  [self.sdkMarkerListener mapView:aMapView onDoubleTappedWithMarker:aMarker];
}
- (void)mapView:(KNMapView *)aMapView onLongPressedWithMarker:(KNMapMarker *)aMarker {
  [self.sdkMarkerListener mapView:aMapView onLongPressedWithMarker:aMarker];
}
- (void)mapView:(KNMapView *)aMapView onMarkerAnimationEnded:(KNMapMarker *)aMarker {
  [self.sdkMarkerListener mapView:aMapView onMarkerAnimationEnded:aMarker];
}
- (void)mapView:(KNMapView *)aMapView onCalloutBubbleSelected:(KNMapMarker *)aMarker {
  [self.sdkMarkerListener mapView:aMapView onCalloutBubbleSelected:aMarker];
}

// 지도 POI(상호·건물) 탭 — 이름·KATEC 좌표가 온다. WGS84 로 바꿔 JS 로 넘긴다.
- (void)mapView:(KNMapView *)aMapView
 onSingleTapped:(SInt64)aPOIId
        poiName:(NSArray *)aPOIName
     coordinate:(FloatPoint)aCoordinate {
  if (!KNNaviRouteEditingEnabled || ![self canRefreshFooterPosition] || self.changingDestination ||
      self.presentedViewController || self.onPoiTap == nil ||
      !isfinite(aCoordinate.x) || !isfinite(aCoordinate.y) || fabs(aCoordinate.x)>INT_MAX || fabs(aCoordinate.y)>INT_MAX) return;
  KNSDK *sdk = [KNSDK sharedInstance];
  if (sdk == nil) return;
  DoublePoint wgs = [sdk convertKATECToWGS84WithX:(SInt32)lround(aCoordinate.x)
                                                y:(SInt32)lround(aCoordinate.y)];
  NSString *name = [aPOIName componentsJoinedByString:@" "] ?: @"";
  [self emitPoiName:name longitude:wgs.x latitude:wgs.y];
}

- (void)emitPoiName:(NSString *)name longitude:(double)lng latitude:(double)lat {
  if (![self canRefreshFooterPosition] || self.changingDestination || self.presentedViewController ||
      !self.onPoiTap || !isfinite(lng) || !isfinite(lat) || fabs(lng)>180 || fabs(lat)>90) return;
  self.onPoiTap(name ?: @"",lng,lat);
}

- (void)mapView:(KNMapView *)aMapView
 onDoubleTapped:(SInt64)aPOIId
        poiName:(NSArray *)aPOIName
     coordinate:(FloatPoint)aCoordinate {
}

- (void)mapView:(KNMapView *)aMapView
  onLongPressed:(SInt64)aPOIId
        poiName:(NSArray *)aPOIName
     coordinate:(FloatPoint)aCoordinate {
}

- (void)viewDidAppear:(BOOL)animated {
  [super viewDidAppear:animated];
  if (@available(iOS 16.0, *)) [self setNeedsUpdateOfSupportedInterfaceOrientations];
  else [UIViewController attemptRotationToDeviceOrientation];
  [self refreshFooterPosition];
  if (!self.footerPositionTimer && !self.preview) {
    __weak KNNaviViewController *weakSelf = self;
    self.footerPositionTimer = [NSTimer scheduledTimerWithTimeInterval:5 repeats:YES block:^(NSTimer *timer) {
      [weakSelf refreshFooterPosition];
    }];
  }
  [self attachPoiListener];
  [self.naviView resumeView];

  [self applyCarTheme];

  // 스스로 달리는 화면을 실주행으로 오해하지 않게 한 번 알린다
  if (self.preview && !self.previewNoticed) {
    self.previewNoticed = YES;
    [KNNaviPresenter showNotice:@"정한 출발지에서 경로를 미리 보여드려요. 실제 주행 안내가 아니에요."];
  }
}

- (void)viewWillDisappear:(BOOL)animated {
  [super viewWillDisappear:animated];
  [self pauseFooterPosition];
  [self.footerPositionTimer invalidate]; self.footerPositionTimer = nil;
}

// 안내가 시작되거나 위치가 처음 잡히면 SDK 가 자차를 다시 그리면서
// 기본 아이콘으로 되돌린다. 그 시점마다 다시 씌운다.
- (void)applyCarTheme {
  KNNaviMapView *mapView = self.naviView.mapView;
  if (mapView == nil || self.applyingCarTheme) return;
  self.applyingCarTheme = YES;

  BOOL carImageGuardInstalled = LockMotoMapCustomCarImage(mapView);
  [mapView setCustomCarImages:self.naviView.vehicleImages anchor:[KNNaviTheme carAnchor]];
  // trafficMode 가 켜져 있어 실제로 그려지는 건 Traffic 쪽이지만, 꺼졌을 때를
  // 위해 Drive 쪽도 같은 외곽선으로 맞춰 둔다
  [mapView setRouteThemeDriveDay:[KNNaviTheme driveThemeDay]
            routeThemeDriveNight:[KNNaviTheme driveThemeNight]
            routeThemeTrafficDay:[KNNaviTheme routeThemeDay]
          routeThemeTrafficNight:[KNNaviTheme routeThemeNight]];

  // setCustomCarImages 는 내부에서 trip.routeConfig.carType 을 읽어 이륜차(6)면
  // carImageType 을 2(내장 바이크 아이콘)로 강제한다 — 1.12.14 디스어셈블로 확인.
  // 위 guard 가 모든 후속 호출도 0으로 바꾼다. 아래 직접 적용과 renew 는 현재
  // 선택 이미지까지 즉시 맞추는 알려진 전환점의 폴백이다. 비공개 메서드의 ABI 가
  // 바뀐 SDK 에서는 둘 다 건너뛰고 setCustomCarImages 의 공개 동작만 남긴다.
  SEL typeSel = NSSelectorFromString(@"carImageType:");
  SEL renewSel = NSSelectorFromString(@"renewTheme");
  if (carImageGuardInstalled &&
      [mapView respondsToSelector:typeSel] &&
      [mapView respondsToSelector:renewSel]) {
    void (*setType)(id, SEL, NSUInteger) =
        (void (*)(id, SEL, NSUInteger))[mapView methodForSelector:typeSel];
    setType(mapView, typeSel, 0);
    void (*renew)(id, SEL) = (void (*)(id, SEL))[mapView methodForSelector:renewSel];
    renew(mapView, renewSel);
  }
  self.applyingCarTheme = NO;
}

- (void)naviViewGuideEnded:(KNNaviView *)aNaviView {
  [self finish];
}

- (void)naviViewGuideState:(KNGuideState)aGuideState {
  if (aGuideState == KNGuideState_OnSafetyGuide) [self handleBlockedSafetyMode];
}

- (void)handleBlockedSafetyMode {
  if (self.finished) return;
  // 유효 경로 안내가 진행 중인 늦은 UI 전환은 거부만 하고 안내를 유지한다.
  if (self.guidance.guideState == KNGuideState_OnRouteGuide && !self.safetyScreenQuarantined) return;
  [self holdDestinationAfterSafetyTransition];
}

- (void)holdDestinationAfterSafetyTransition {
  if (self.finished) return;
  if (self.preview) { [self finish]; return; }
  // 이미 도착 카드를 보여 주고 있으면 문구와 닫힘 상태를 유지한다.
  if (!self.arrivalRecovery.waiting) [self guidanceGuideEnded:nil];
}

#pragma mark - KNNaviView_StateDelegate

- (void)naviViewDidMenuItemWithId:(int)aId toggle:(BOOL)aToggle {
  if (KNNaviGuideMenuActionsEnabled && self.onMenu != nil) self.onMenu(aId);
}

- (void)naviViewDidUpdateSndVolume:(float)aVolume {
  self.volume = aVolume;
  [self updateBottomPanel];
}

- (void)naviViewDidUpdateUseDarkMode:(BOOL)aDarkMode {
  self.trafficBar.mapDarkMode = aDarkMode;
  [self updateBottomPanel];
}

- (void)naviViewDidUpdateMapCameraMode:(MapViewCameraMode)aMapViewCameraMode {
}

- (void)naviViewScreenState:(KNNaviViewState)aKNNaviViewState {
  if (self.finished) return;
  self.naviScreenState = aKNNaviViewState;
  self.hasNaviScreenState = YES;
  [self updateCustomControlsVisibility];
  [self refreshHiddenViews];
  [self updateBottomPanel];
  if (aKNNaviViewState == SafetyNormal || aKNNaviViewState == SafetyTouch) {
    // 고정 SDK의 모드 입구 외 경로가 생겨도 해당 화면을 그리지 않는다.
    self.safetyScreenQuarantined = YES;
    self.naviView.hidden = YES;
    [self holdDestinationAfterSafetyTransition];
  }
}

- (void)naviViewPopupOpenCheck:(BOOL)aOpen {
}

- (void)naviViewIsArrival:(BOOL)aIsArrival {
}

#pragma mark - KNGuidance 델리게이트 → naviView 중계

// 경로가 정해졌으니 다음 교통 확인을 지켜본다. 막아 둔 채였거나 안내를 새로 시작하면(restart) SDK의 확인을 켠다.
- (void)settleTrafficCheck:(KNGuidance *)guidance restart:(BOOL)restart {
  if (self.preview || self.finished || !KNNaviCanHoldTrafficChecks(guidance)) return;
  if (!self.trafficGate) self.trafficGate = [KNNaviTrafficGate new];
  NSTimeInterval now = NSProcessInfo.processInfo.systemUptime;
  if ([self.trafficGate settledAt:now] || restart) KNNaviSetTrafficChecks(guidance, YES);
  [self scheduleTrafficWatchAt:now];
}

- (void)scheduleTrafficWatchAt:(NSTimeInterval)now {
  [self.trafficWatchTimer invalidate];
  NSTimeInterval delay = [self.trafficGate watchInAt:now];
  // 위치가 끊겨 콜백이 없어도 확인할 때가 되면 거리를 본다.
  __weak KNNaviViewController *weakSelf = self;
  self.trafficWatchTimer = delay < 0 ? nil : [NSTimer timerWithTimeInterval:MAX(.02, delay) repeats:NO block:^(NSTimer *timer) {
    [weakSelf watchTrafficCheck];
  }];
  if (self.trafficWatchTimer) [NSRunLoop.mainRunLoop addTimer:self.trafficWatchTimer forMode:NSRunLoopCommonModes];
}

- (void)trafficCheckStarted {
  [self.trafficGate checking];
  [self.trafficWatchTimer invalidate];
  self.trafficWatchTimer = nil;
}

// 다음 회전까지의 거리. 위치가 오래됐거나 이탈했거나 회전을 모르면 음수다.
- (NSInteger)freshTurnMetersInGuide:(KNGuide_Location *)guide route:(KNRoute *)route {
  if (!guide || self.routeLostAt || !self.shownTurn.location || self.shownTurnRoute != route) return -1;
  return [route remainDistFromLocation:guide.locationForPrimaryRoute] - [route remainDistFromLocation:self.shownTurn.location];
}

// 교통을 확인할 때가 됐는데 회전이 가까우면 지나갈 때까지 막는다. 이탈 재탐색과 새로고침은 이 설정을 따르지 않는다.
- (void)watchTrafficCheck {
  if (self.finished || self.preview || !self.trafficGate || self.awaitingNewGuidance) return;
  KNRoute *route = self.guidance.routesOnGuide.firstObject;
  KNGuide_Location *guide = route ? [self matchedGuideOnRoute:route] : nil;
  NSTimeInterval now = NSProcessInfo.processInfo.systemUptime;
  KNNaviTrafficChange change = [self.trafficGate updateAt:now turnMeters:[self freshTurnMetersInGuide:guide route:route]
                                                    speed:guide.gpsMatched.speed];
  if (change == KNNaviTrafficKeep) return;
  KNNaviSetTrafficChecks(self.guidance, change == KNNaviTrafficResume);
  if (change == KNNaviTrafficResume) [self scheduleTrafficWatchAt:now];
}

- (void)guidanceGuideStarted:(KNGuidance *)aGuidance {
  if (self.finished) return;
  [self finishRouteCheck];
  [self settleTrafficCheck:aGuidance restart:YES];
  self.routeLostAt = nil;
  self.awaitingFirstTurn = YES;
  self.progressPosition = nil;
  self.progressRoute = nil; // 이전 안내에서 달린 거리로 새 경로의 회전을 거르지 않는다
  [self clearConfirmedTurn];
  self.laneGuide = nil;
  [self clearShownLane];
  [self clearGuideLocations];
  // 기존 경로의 자동 재탐색 완료가 적용 요청 뒤에 와도, 새 Trip을 올린 시작 신호만 승인한다.
  if (self.suspended && self.changingDestination &&
      (!self.resumeCommitting || aGuidance.trip != self.pendingDestinationTrip)) {
    [self.naviView guidanceGuideStarted:aGuidance]; return;
  }
  if (self.pendingDestinationTrip || self.arrivalRecovery.waiting) self.trafficRestartRoute = aGuidance.routesOnGuide.firstObject;
  self.resumeCommitting = NO;
  if (self.changingDestination && self.pendingDestinationTrip) {
    [self.gasLayer resetSearch];
    self.arrivalEmitted = NO;
    self.trip = self.pendingDestinationTrip;
    self.priority = self.pendingDestinationPriority;
  }
  self.changingDestination = NO;
  self.pendingDestinationTrip = nil;
  self.onResumeError = nil;
  [self.arrivalRecovery guideStarted];
  self.lastRouteSummary = nil;
  [self restoreArrivalUI];
  [self.naviView guidanceGuideStarted:aGuidance];
  [(KNNaviRouteView *)self.naviView resumeRouteModeForPreview:self.preview];
  self.safetyScreenQuarantined = NO;
  self.naviView.hidden = NO;
  [self updateCustomControlsVisibility];
  [self applyCarTheme];
  [self refreshHiddenViews];
  [self attachPoiListener];
  [self updateBottomPanel];
  // JS 가 이 신호를 받아 밑 화면을 지도로 바꿔 둔다 — 안내가 어떤 경로로
  // 걷히든(도착·취소·SDK 자체 닫힘) 드러나는 건 항상 지도다.
  if (self.onStarted != nil) {
    void (^started)(void) = self.onStarted;
    self.onStarted = nil;
    started();
  }
}

- (void)guidanceCheckingRouteChange:(KNGuidance *)aGuidance {
  [self trafficCheckStarted];
  self.trafficRouteChanging = YES;
  self.unchangedRoutePending = NO;
  [self clearGuideLocations];
  self.laneGuide = nil;
  [self.naviView guidanceCheckingRouteChange:aGuidance];
  [self updateBottomPanel];
}

- (void)guidanceOutOfRoute:(KNGuidance *)aGuidance {
  [self trafficCheckStarted];
  self.trafficRouteChanging = YES;
  self.unchangedRoutePending = NO;
  // 이탈 콜백이 되풀이돼도 유지 시간은 처음 이탈한 때부터 잰다.
  if (!self.routeLostAt) self.lostTurnHoldEnd = [NSDate dateWithTimeIntervalSinceNow:3];
  self.routeLostAt = NSDate.date;
  [self clearGuideLocations];
  self.laneGuide = nil;
  [self clearShownLane];
  [self.naviView guidanceOutOfRoute:aGuidance];
  [self updateBottomPanel];
  // 경로 이탈 시 SDK 가 자차를 매칭 해제(off) 상태로 다시 그리면서 커스텀
  // 이미지를 기본 아이콘으로 되돌린다 — 실기기에서 "기본 위치 아이콘"이
  // 오솔길(이탈) 주행 중 두 차례 목격된 바로 그 지점. 되돌릴 때마다 재적용한다.
  [self applyCarTheme];
}

- (void)guidanceRouteUnchanged:(KNGuidance *)aGuidance {
  [self finishRouteCheck];
  [self settleTrafficCheck:aGuidance restart:NO];
  [self keepGuidanceOnUnchangedRoute];
  // 이때 활성 경로는 대개 아직 이전 객체다. 새 객체는 바로 뒤의 경로 목록으로 온다(실측).
  self.unchangedRoutePending = YES;
  [self.naviView guidanceRouteUnchanged:aGuidance];
  [self applyCarTheme]; // 이탈 판정이 "경로 유지"로 끝나도 자차는 다시 그려졌다
  // 경로가 그대로면 안내 콜백이 다시 오지 않을 수 있어 현재 지시를 바로 복구한다.
  [self updateBottomPanel];
}

- (void)guidance:(KNGuidance *)aGuidance routeUnchangedWithError:(KNError *)aError {
  [self finishRouteCheck];
  // 현재 엔진의 자동 재탐색 실패는 수동 위치/경로 준비 요청의 실패가 아니다.
  if (self.suspended && self.changingDestination && !self.resumeCommitting) {
    [self.naviView guidance:aGuidance routeUnchangedWithError:aError];
    [self applyCarTheme]; return;
  }
  self.changingDestination = NO;
  self.resumeCommitting = NO;
  self.pendingDestinationTrip = nil;
  if (self.onResumeError) {
    void (^failure)(NSError *) = self.onResumeError;
    self.onResumeError = nil; self.onStarted = nil;
    failure(ManualRerouteError(@"APPLY", aError, @"안내를 변경하지 못했어요."));
  }
  if (self.arrivalRecovery.requesting) {
    [self arrivalReturnFailedForGeneration:self.routeRequestGeneration];
    return;
  }
  if (self.arrivalRecovery.waiting) {
    [self showArrivalUIWithMessage:@"경로를 바꾸지 못했어요. 다시 시도해 주세요"];
    return;
  }
  [self keepGuidanceOnUnchangedRoute];
  [self.naviView guidance:aGuidance routeUnchangedWithError:aError];
  [self applyCarTheme]; // 재탐색 실패(예: 오솔길이라 경로 없음)로 끝난 뒤에도 동일
  [self updateBottomPanel];
}

- (void)guidanceRouteChanged:(KNGuidance *)aGuidance
                   fromRoute:(KNRoute *)aFromRoute
                fromLocation:(KNLocation *)aFromLocation
                     toRoute:(KNRoute *)aToRoute
                  toLocation:(KNLocation *)aToLocation
                      reason:(KNGuideRouteChangeReason)aChangeReason {
  [self finishRouteCheck];
  self.unchangedRoutePending = NO;
  // 대안 경로로 옮겨 탈 때는 SDK가 예약을 새로 잡지 않으므로 재던 시간을 이어 간다.
  if (aChangeReason != KNGuideRouteChangeReason_SecondaryRouteSelected || self.trafficGate.waitsForResult) {
    [self settleTrafficCheck:aGuidance restart:NO];
  }
  if (aToRoute != aFromRoute) {
    self.trafficRestartRoute = aToRoute;
    if (aToRoute) self.routeLostAt = nil;
    self.awaitingFirstTurn = aToRoute != nil;
    self.laneGuide = nil;
    [self clearShownLane];
  }
  [self replaceTrafficRoute:aFromRoute ?: self.trafficDisplayedRoute withRoute:aToRoute];
  [self.naviView guidanceRouteChanged:aGuidance];
  [self applyCarTheme]; // 재탐색으로 새 경로가 깔릴 때도 자차·경로 테마가 리셋된다
  [self updateBottomPanel];
}

- (void)emitArrivalIfNear:(KNGPSData *)gps {
  if (self.finished || self.preview || self.suspended || self.changingDestination || self.arrivalEmitted ||
      !self.arrivalConfirmed || !self.onArrival || !self.trip.goal || ![KNSDKBridge isLocationUseAllowed] || ![KNNaviGasLayer isUsableSearchGPS:gps]) return;
  IntPoint target=self.trip.goal.pos;
  double distance=hypot(gps.pos.x-target.x,gps.pos.y-target.y);
  if (!isfinite(distance) || distance>300) return;
  self.arrivalEmitted=YES;
  DoublePoint goal=[[KNSDK sharedInstance] convertKATECToWGS84WithX:target.x y:target.y];
  // 좌표는 앱 내부 저장 맥락 확인용이다. 분석·오류 이벤트로 보내지 않는다.
  self.onArrival(@{@"latitude":@(goal.y),@"longitude":@(goal.x),@"name":self.trip.goal.name ?: @"",@"distance":@(distance)});
}

- (void)guidanceGuideEnded:(KNGuidance *)aGuidance {
  if (self.finished) return;
  // 이전 종료 콜백이 새 경로 시작 뒤 늦게 도착한 경우 현재 안내를 덮지 않는다.
  if (aGuidance.guideState == KNGuideState_OnRouteGuide) return;
  [self clearGuideLocations];
  [self clearConfirmedTurn];
  // 미리보기는 실제 이동·복귀 경로가 없으므로 완료 시 닫고 안전운행 화면은 열지 않는다.
  if (self.preview) { [self finish]; return; }
  // SDK는 이 콜백 전에 경로를 지운다. 안전운행 UI로 전달하거나 옛 회전 안내를
  // 그대로 표시하지 않고, 목적지를 보존한 채 벗어났을 때 새 경로를 요청한다.
  KNGPSData *gps = (aGuidance ?: self.guidance).locationGuide.gpsOrigin;
  // 종료가 겹쳐 와도 이미 보낸 복귀 요청과 이동 거리 기록을 되돌리지 않는다.
  if (!self.arrivalRecovery.waiting) {
    if (!self.changingDestination) self.routeRequestGeneration++;
    if (!self.arrivalRecovery) self.arrivalRecovery = [KNNaviArrivalRecovery new];
    [self.arrivalRecovery guideEndedAtDistance:[self distanceToDestinationWithGPS:gps]];
  }
  // 안전운행 화면 차단에서 쓰는 합성 종료(nil)와 경로 교체 중의 종료는 도착이 아니다.
  BOOL confirmed = aGuidance && !self.changingDestination && !self.arrivalConfirmed;
  if (confirmed) self.arrivalConfirmed = YES;
  [self emitArrivalIfNear:gps];
  // 겹친 종료는 실패 안내 문구와 사용자가 닫은 상태도 바꾸지 않는다.
  if (!self.arrivalMessage || (confirmed && !self.arrivalRecovery.requesting)) {
    [self clearArrivedRoute];
    [self showArrivalUIWithMessage:[self arrivalDefaultMessage]];
  }
  [self applyCarTheme];
}

- (NSString *)arrivalDefaultMessage {
  return self.arrivalConfirmed ? @"" : @"목적지까지 다시 안내할 수 있어요";
}

- (BOOL)usableRecoveryGPS:(KNGPSData *)gps {
  return gps && gps.valid && gps.posTrust && isfinite(gps.pos.x) && isfinite(gps.pos.y) &&
      gps.timestamp && fabs(gps.timestamp.timeIntervalSinceNow) <= 10;
}

// SDK 위치 원본별 갱신 시점이 다를 수 있어 안내용 신뢰 조건을 통과한 최신 값을 고른다.
- (KNGPSData *)latestRecoveryGPS {
  KNGPSManager *manager = [KNSDK sharedInstance].sharedGpsManager;
  KNGPSData *newest = nil;
  for (id candidate in @[self.guidance.locationGuide.gpsOrigin ?: NSNull.null,
                          manager.recentGpsData ?: NSNull.null, manager.lastValidGpsData ?: NSNull.null]) {
    if (candidate == NSNull.null || ![self usableRecoveryGPS:candidate]) continue;
    KNGPSData *gps = candidate;
    if (!newest || [gps.timestamp compare:newest.timestamp] == NSOrderedDescending) newest = gps;
  }
  return newest;
}

// 수동 편집의 출발점은 SDK가 수신한 유효한 최근 위치로 정한다.
// 도착/자동 복귀용 posTrust 조건은 위의 별도 정책에 남긴다.
- (BOOL)usableManualRerouteGPS:(KNGPSData *)gps {
  return gps && gps.valid && isfinite(gps.pos.x) && isfinite(gps.pos.y) &&
      gps.timestamp && fabs(gps.timestamp.timeIntervalSinceNow) <= 10;
}

- (void)requestManualPosition:(void (^)(CLLocation *))completion {
  self.manualPositionRequest = [KNNaviManualPositionRequest new];
  [self.manualPositionRequest start:completion];
}

- (KNGPSData *)latestManualRerouteGPS {
  KNGPSManager *manager = [KNSDK sharedInstance].sharedGpsManager;
  KNGPSData *newest = nil;
  for (id candidate in @[self.guidance.locationGuide.gpsOrigin ?: NSNull.null,
                          manager.recentGpsData ?: NSNull.null, manager.lastValidGpsData ?: NSNull.null]) {
    if (candidate == NSNull.null || ![self usableManualRerouteGPS:candidate]) continue;
    KNGPSData *gps = candidate;
    if (!newest || [gps.timestamp compare:newest.timestamp] == NSOrderedDescending) newest = gps;
  }
  return newest;
}

- (double)distanceToDestinationWithGPS:(KNGPSData *)gps {
  if (!self.trip.goal || ![self usableRecoveryGPS:gps]) return NAN;
  IntPoint goal = self.trip.goal.pos;
  return hypot(gps.pos.x - goal.x, gps.pos.y - goal.y);
}

// 안내가 끝난 상태를 표시한다. 회전·차로·교차로 그림은 다음 안내 시작까지 숨긴다.
- (void)showArrivalUIWithMessage:(NSString *)message {
  self.arrivalMessage = message;
  [(KNNaviRouteView *)self.naviView setGuidanceHidden:YES];
  if (!self.bottomPanel.ready && !self.arrivalHiddenViews) {
    self.arrivalHiddenViews = [KNNaviHiddenViews new];
    if (!self.bottomPanel.failed) [self.arrivalHiddenViews hideView:self.naviView.bottomView];
    [self.naviView trafficMode:NO];
  }
  [self updateBottomPanel];
  [self updateCustomControlsVisibility];
}

- (void)restoreArrivalUI {
  self.arrivalMessage = nil;
  self.arrivalConfirmed = NO;
  if (self.arrivalCardClosed) [self setArrivalPinHidden:NO];
  self.arrivalCardClosed = NO;
  [(KNNaviRouteView *)self.naviView setGuidanceHidden:NO];
  [self updateBottomPanel];
  [self restoreArrivalBottomView];
  [self updateCustomControlsVisibility];
}

// 하단 패널이 준비되기 전에 숨긴 SDK 하단 정보를 되돌린다.
- (void)restoreArrivalBottomView {
  if (!self.arrivalHiddenViews) return;
  [self.arrivalHiddenViews restore];
  self.arrivalHiddenViews = nil;
  [self.naviView trafficMode:YES];
}

- (void)updateArrivalCard {
  BOOL visible = self.arrivalMessage && !self.arrivalCardClosed && !self.finished && !self.preview &&
      !self.suspended && !self.changingDestination && !self.previewPresentationPending;
  if (!visible) {
    if (!self.arrivalCard) return;
    [self.arrivalCard removeFromSuperview];
    self.arrivalCard = nil;
    [self updateBottomPanelVisibility];
    [self.view setNeedsLayout];
    return;
  }
  BOOL appeared = !self.arrivalCard;
  if (appeared) {
    __weak KNNaviViewController *weakSelf = self;
    self.arrivalCard = [KNNaviArrivalPrompt new];
    self.arrivalCard.onRetry = ^{ [weakSelf retryArrivalRoute]; };
    self.arrivalCard.onClose = ^{ [weakSelf closeArrivalCard]; };
    if (self.menuBackdrop.superview == self.view) [self.view insertSubview:self.arrivalCard belowSubview:self.menuBackdrop];
    else [self.view addSubview:self.arrivalCard];
  }
  BOOL requesting = self.arrivalRecovery.requesting;
  [self.arrivalCard updateName:self.trip.goal.name
                       address:self.trip.goal ? GoalAddressAt(self.trip.goal.pos) : nil
                      distance:self.hasDriven ? @(self.drivenBaseDistance + self.drivenTripDistance) : nil
                          time:self.hasDriven ? @(self.drivenBaseTime + self.drivenTripTime) : nil
                       message:requesting ? KNNaviArrivalSearching : self.arrivalMessage
                    requesting:requesting];
  if (appeared) [self updateBottomPanelVisibility];
  [self.view setNeedsLayout];
}

// 카드와 도착 핀만 치우고 지도·현재 위치·하단의 '안내 종료'는 남긴다.
- (void)closeArrivalCard {
  self.arrivalCardClosed = YES;
  [self setArrivalPinHidden:YES];
  [self updateBottomPanel];
}

// 목적지 30m 안에서 가장 가까운 마커. 목적지 옆의 주의 표지를 도착 핀으로 보지 않는다.
- (KNMapMarker *)arrivalPin {
  IntPoint goal = self.trip.goal.pos;
  KNMapMarker *pin = nil;
  double nearest = 30;
  for (KNMapMarker *marker in [self.poiListenerMap getMarkers]) {
    double distance = hypot(marker.coordinate.x - goal.x, marker.coordinate.y - goal.y);
    if (distance < nearest) { nearest = distance; pin = marker; }
  }
  return pin;
}

// SDK는 도착 뒤에도 지나온 경로선과 출발 핀·주의 표지를 지도에 남긴다. 안내 지도에는 앱 마커가
// 없으므로(NAV-059) 도착 핀만 두고 모두 지운다. 새 안내의 선과 표지는 SDK가 다시 그린다.
- (void)clearArrivedRoute {
  // 속도 아래의 큰 표지는 마커가 아니므로 빈 안내를 넘겨 비운다.
  [self showSafetyGuide:[self safetyGuideWithSigns:@[]] around:@[] guidance:self.guidance];
  // SDK는 끝난 안내의 버스전용차로 정보를 지우지 않아 다음 단속 표지 아래에 함께 그린다.
  [self.naviView clearRoadSigns];
  KNMapView *map = self.poiListenerMap;
  [map removeRoutesAll];
  KNMapMarker *pin = [self arrivalPin];
  for (KNMapMarker *marker in [[map getMarkers] copy]) if (marker != pin) [map removeMarker:marker];
}

// SDK는 도착 뒤에도 도착 핀과 목적지까지의 점선을 지도에 남긴다.
- (void)setArrivalPinHidden:(BOOL)hidden {
  KNMapView *map = self.poiListenerMap;
  if (hidden) {
    // isVisible은 SDK가 다음 갱신에서 되돌리므로 지도에서 뺐다가 새 안내 때 다시 넣는다.
    KNMapMarker *pin = [self arrivalPin];
    if (pin) [map removeMarker:pin];
    self.hiddenArrivalPin = pin;
  } else if (self.hiddenArrivalPin) {
    if (![[map getMarkers] containsObject:self.hiddenArrivalPin]) [map addMarker:self.hiddenArrivalPin];
    self.hiddenArrivalPin = nil;
  }
  map.userLocation.isVisibleGuideLine = !hidden;
}

// 닫은 카드는 같은 도착에서 다시 띄우지 않으므로 실패 이유를 하단에 짧게 알린다.
- (void)showArrivalFailure:(NSString *)message {
  [self showArrivalUIWithMessage:message];
  if (self.arrivalCardClosed) [self.bottomPanel showToast:message];
}

- (void)retryArrivalRoute {
  if (self.preview || self.finished || self.changingDestination || self.arrivalRecovery.requesting ||
      ![KNSDKBridge isLocationUseAllowed]) return;
  // 직접 누른 동작이므로 자동 복귀와 달리 위치 신뢰 표시(posTrust)는 요구하지 않는다.
  KNGPSData *gps = [self latestManualRerouteGPS];
  if (!gps) {
    [self showArrivalFailure:@"현재 위치를 확인할 수 없어요"];
    return;
  }
  if ([self.arrivalRecovery beginManualRecoveryAtTime:NSDate.timeIntervalSinceReferenceDate]) {
    [self requestArrivalReturnWithGPS:gps];
  }
}

- (void)arrivalReturnFailedForGeneration:(NSUInteger)generation {
  if (self.finished || generation != self.routeRequestGeneration || !self.arrivalRecovery.requesting) return;
  self.routeRequestGeneration++; // 시간 초과 뒤의 늦은 응답은 안내를 재시작하지 않는다.
  [self.arrivalRecovery requestFailed];
  [self showArrivalFailure:@"경로를 찾지 못했어요. 다시 시도해 주세요"];
}

- (void)requestArrivalReturnWithGPS:(KNGPSData *)gps {
  if (self.finished || self.changingDestination || !self.arrivalRecovery.requesting || ![KNSDKBridge isLocationUseAllowed] ||
      ![self usableManualRerouteGPS:gps] || !self.trip.goal) {
    [self.arrivalRecovery requestFailed];
    [self updateBottomPanel];
    return;
  }
  NSUInteger generation = ++self.routeRequestGeneration;
  KNPOI *goal = self.trip.goal;
  IntPoint start = IntPointMakeWithDoublePoint(gps.pos);
  KNPOI *origin = [[KNPOI alloc] initWithName:@"현재 위치" pos:start];
  [self showArrivalUIWithMessage:[self arrivalDefaultMessage]]; // 이전 실패 문구를 지운다
  __weak KNNaviViewController *weakSelf = self;
  dispatch_after(dispatch_time(DISPATCH_TIME_NOW, 20 * NSEC_PER_SEC), dispatch_get_main_queue(), ^{
    [weakSelf arrivalReturnFailedForGeneration:generation];
  });
  [[KNSDK sharedInstance] makeTripWithStart:origin goal:goal vias:nil completion:^(KNError *error, KNTrip *trip) {
    dispatch_async(dispatch_get_main_queue(), ^{
      KNNaviViewController *controller = weakSelf;
      if (!controller || controller.finished || generation != controller.routeRequestGeneration ||
          ![KNSDKBridge isLocationUseAllowed]) return;
      if (error || !trip) { [controller arrivalReturnFailedForGeneration:generation]; return; }
      trip.routeConfig = [[KNRouteConfiguration alloc] initWithCarType:KNCarType_Bike];
      [trip routeWithPriority:controller.priority avoidOptions:KNRouteAvoidOption_None
                  completion:^(KNError *routeError, NSArray<KNRoute *> *routes) {
        dispatch_async(dispatch_get_main_queue(), ^{
          KNNaviViewController *current = weakSelf;
          if (!current || current.finished || generation != current.routeRequestGeneration ||
              ![KNSDKBridge isLocationUseAllowed]) return;
          if (routeError || routes.count == 0) { [current arrivalReturnFailedForGeneration:generation]; return; }
          current.trip = trip;
          // 공개 API로 새 목적지 안내를 시작한다. reRoute는 도착 후 지워진 경로를 복구하지 못한다.
          [current.naviView guideNewDestinations:trip priority:current.priority avoidOptions:KNRouteAvoidOption_None];
        });
      }];
    });
  }];
}

- (void)guidance:(KNGuidance *)aGuidance
    didUpdateRoutes:(NSArray<KNRoute *> *)aRoutes
     multiRouteInfo:(KNMultiRouteInfo *)aMultiRouteInfo {
  KNRoute *primary = aRoutes.firstObject;
  if (primary && primary == aGuidance.routesOnGuide.firstObject && primary != self.trafficReplacedRoute &&
      aGuidance.guideState == KNGuideState_OnRouteGuide) [self finishRouteCheck];
  // 아래에서 경로 교체로 처리하며 지우기 전에, 쓰던 회전과 차로를 새 객체로 옮긴다.
  if (self.unchangedRoutePending) [self keepGuidanceOnUnchangedRoute];
  self.unchangedRoutePending = NO;
  if (!self.trafficRouteChanging && primary && self.trafficDisplayedRoute && primary != self.trafficDisplayedRoute &&
      primary != self.trafficReplacedRoute) {
    [self replaceTrafficRoute:self.trafficDisplayedRoute withRoute:primary];
  }
  [self.naviView guidance:aGuidance didUpdateRoutes:aRoutes multiRouteInfo:aMultiRouteInfo];
  [self updateBottomPanel];
}

- (void)guidance:(KNGuidance *)aGuidance didUpdateIndoorRoute:(KNRoute *)aRoute {
  [self.naviView guidance:aGuidance didUpdateIndoorRoute:aRoute];
}

- (BOOL)hasCurrentRegion {
  return self.currentRegionName.length && self.currentRegionAt &&
      fabs(self.currentRegionAt.timeIntervalSinceNow) < 120 &&
      hypot(self.currentLocationPosition.x - self.currentRegionPosition.x,
            self.currentLocationPosition.y - self.currentRegionPosition.y) <= 150;
}

- (void)lookupRegionAt:(IntPoint)point completion:(void (^)(NSString *))completion {
  [[KNSDK sharedInstance] reverseGeocodeWithPos:point completion:^(KNError *error, NSString *code, NSString *province, NSString *city, NSString *dong) {
    NSCharacterSet *space = NSCharacterSet.whitespaceAndNewlineCharacterSet;
    NSString *district = [dong stringByTrimmingCharactersInSet:space];
    NSString *area = [city stringByTrimmingCharactersInSet:space];
    NSString *name = !error && district.length ? (area.length ? [NSString stringWithFormat:@"%@ %@", area, district] : district) : nil;
    completion(name);
  }];
}

// 앱이 주소를 주지 않은 목적지는 도착했을 때 한 번만 찾는다. 목적지가 바뀌면 이전 결과를 쓰지 않는다.
- (NSString *)lookedUpGoalAddress {
  if (!self.trip.goal) return nil;
  IntPoint goal = self.trip.goal.pos;
  NSString *key = [NSString stringWithFormat:@"%d,%d", goal.x, goal.y];
  if ([key isEqualToString:self.goalRegionKey]) return self.goalRegionName;
  self.goalRegionKey = key;
  self.goalRegionName = nil;
  __weak KNNaviViewController *weakSelf = self;
  [self lookupRegionAt:goal completion:^(NSString *name) {
    void (^apply)(void) = ^{
      KNNaviViewController *vc = weakSelf;
      if (!name.length || !vc || vc.finished || ![key isEqualToString:vc.goalRegionKey]) return;
      vc.goalRegionName = name;
      [vc updateBottomPanel];
    };
    if (NSThread.isMainThread) apply(); else dispatch_async(dispatch_get_main_queue(), apply);
  }];
  return self.goalRegionName;
}

- (void)requestCurrentRegionIfNeeded {
  if (![self canRefreshFooterPosition] ||
      fabs(self.currentLocationPosition.x) > INT_MAX || fabs(self.currentLocationPosition.y) > INT_MAX ||
      !self.currentLocationGPSAt || fabs(self.currentLocationGPSAt.timeIntervalSinceNow) > 10 ||
      (self.currentRoadAvailable && self.currentLocationAt && fabs(self.currentLocationAt.timeIntervalSinceNow) <= 10) || [self hasCurrentRegion] || self.regionRequestInFlight ||
      (self.regionRequestAt && -self.regionRequestAt.timeIntervalSinceNow < 10)) return;
  self.regionRequestAt = NSDate.date;
  self.regionRequestInFlight = YES;
  NSUInteger generation = ++self.regionRequestGeneration;
  IntPoint point = {(SInt32)llround(self.currentLocationPosition.x), (SInt32)llround(self.currentLocationPosition.y)};
  __weak KNNaviViewController *weakSelf = self;
  [self lookupRegionAt:point completion:^(NSString *name) {
    void (^apply)(void) = ^{
      KNNaviViewController *vc = weakSelf;
      if (!vc || generation != vc.regionRequestGeneration || vc.finished || vc.suspended) return;
      vc.regionRequestInFlight = NO;
      if (![vc canRefreshFooterPosition]) return;
      if (!vc.currentLocationGPSAt || fabs(vc.currentLocationGPSAt.timeIntervalSinceNow) > 10 ||
          hypot(vc.currentLocationPosition.x - point.x, vc.currentLocationPosition.y - point.y) > 150) {
        [vc updateBottomPanel];
        return;
      }
      if (name.length) {
        vc.currentRegionName = name;
        vc.currentRegionAt = NSDate.date;
        vc.currentRegionPosition = point;
      }
      [vc updateBottomPanel];
    };
    if (NSThread.isMainThread) apply(); else dispatch_async(dispatch_get_main_queue(), apply);
  }];
  // 중단된 요청은 폐기하되 조회 실패를 GPS 콜백마다 다시 호출하지 않는다.
  dispatch_after(dispatch_time(DISPATCH_TIME_NOW, 8 * NSEC_PER_SEC), dispatch_get_main_queue(), ^{
    KNNaviViewController *vc = weakSelf;
    if (!vc || generation != vc.regionRequestGeneration || !vc.regionRequestInFlight) return;
    vc.regionRequestGeneration++;
    vc.regionRequestInFlight = NO;
    if (!vc.finished) [vc updateBottomPanel];
  });
}

// 표시에 쓰는 위치는 도로 매칭 신뢰도(posTrust)와 분리한다. 자동 복귀·도착 조건은 그대로다.
- (BOOL)usableFooterGPS:(KNGPSData *)gps {
  return gps && gps.valid && isfinite(gps.pos.x) && isfinite(gps.pos.y) &&
      fabs(gps.pos.x) <= INT_MAX && fabs(gps.pos.y) <= INT_MAX &&
      gps.timestamp && fabs(gps.timestamp.timeIntervalSinceNow) <= 10;
}

- (BOOL)canRefreshFooterPosition {
  return !self.finished && !self.preview && !self.suspended && self.viewIfLoaded.window &&
      UIApplication.sharedApplication.applicationState == UIApplicationStateActive && [KNSDKBridge isLocationUseAllowed];
}

- (void)pauseFooterPosition {
  self.footerPositionGeneration++;
  [self.footerPositionRequest cancel]; self.footerPositionRequest = nil;
  self.regionRequestGeneration++; self.regionRequestInFlight = NO;
}

- (void)pauseForInactive {
  self.laneGuide = nil;
  [self hideTrafficBarWhileInactive];
  if (!self.preview && [self.naviView isKindOfClass:KNNaviRouteView.class]) {
    [(KNNaviRouteView *)self.naviView setLaneSuppressed:YES];
  }
  [self pauseFooterPosition];
}

- (void)requestFooterPosition:(void (^)(CLLocation *))completion {
  self.footerPositionRequest = [KNNaviManualPositionRequest new];
  [self.footerPositionRequest start:completion];
}

- (void)refreshFooterPosition {
  if (![self canRefreshFooterPosition]) { [self pauseFooterPosition]; return; }
  // 위치 요청이 아직 끝나지 않았어도 타이머에서 교통 정보를 갱신한다.
  if (self.trafficBar && !self.trafficBar.hasVerifiedPosition) [self refreshTrafficBar];
  if (!self.poiListenerMap) [self attachPoiListener];
  if (self.currentLocationGPSAt && fabs(self.currentLocationGPSAt.timeIntervalSinceNow) <= 5) {
    [self requestCurrentRegionIfNeeded]; [self updateBottomPanel]; return;
  }
  // 위치 요청은 최대 8초 걸린다. 앱에 돌아왔을 때 이전 회전이 남지 않게 먼저 다시 평가한다.
  [self updateBottomPanel];
  if (self.footerPositionRequest || (self.footerPositionRequestAt && -self.footerPositionRequestAt.timeIntervalSinceNow < 5)) return;
  self.footerPositionRequestAt = NSDate.date;
  NSUInteger generation = ++self.footerPositionGeneration;
  __weak KNNaviViewController *weakSelf = self;
  [self requestFooterPosition:^(CLLocation *location) {
    KNNaviViewController *vc = weakSelf;
    if (!vc || generation != vc.footerPositionGeneration) return;
    vc.footerPositionRequest = nil;
    if (![vc canRefreshFooterPosition]) return;
    if ([KNNaviManualPositionRequest isUsableLocation:location] &&
        (!vc.currentLocationGPSAt || [location.timestamp compare:vc.currentLocationGPSAt] == NSOrderedDescending)) {
      IntPoint point = [[KNSDK sharedInstance] convertWGS84ToKATECWithLongitude:location.coordinate.longitude latitude:location.coordinate.latitude];
      vc.currentLocationPosition = (DoublePoint){point.x, point.y};
      vc.currentLocationGPSAt = location.timestamp;
      // 시스템 위치에는 도로명이 없다. 동 주소가 현재 위치에 맞는지 다시 확인한다.
      vc.currentRoadAvailable = NO;
      vc.currentLocationName = nil; vc.currentLocationAt = nil;
      [vc requestCurrentRegionIfNeeded];
    }
    [vc updateBottomPanel];
  }];
}

- (void)updateCurrentLocationWithGuide:(KNGuide_Location *)guide {
  KNGPSData *gps = guide.gpsOrigin;
  if (![self usableFooterGPS:gps]) {
    // SDK가 잠시 빈 콜백을 줘도 방금 수신한 시스템 위치/동 주소를 지우지 않는다.
    if (!self.currentLocationGPSAt || fabs(self.currentLocationGPSAt.timeIntervalSinceNow) > 10) {
      self.currentLocationGPSAt = nil;
      self.currentLocationName = nil; self.currentLocationAt = nil;
      self.currentRegionName = nil; self.currentRegionAt = nil;
      self.currentRoadAvailable = NO;
      self.regionRequestGeneration++; self.regionRequestInFlight = NO;
    }
    [self refreshFooterPosition];
    return;
  }
  BOOL older = self.currentLocationGPSAt && [gps.timestamp compare:self.currentLocationGPSAt] == NSOrderedAscending;
  double moved = hypot(self.currentLocationPosition.x - gps.pos.x, self.currentLocationPosition.y - gps.pos.y);
  if (older && moved > 150) return;
  if (!older) {
    if (moved > 150) { self.currentLocationName = nil; self.currentLocationAt = nil; }
    self.currentLocationGPSAt = gps.timestamp;
    self.currentLocationPosition = gps.pos;
  }
  NSCharacterSet *space = NSCharacterSet.whitespaceAndNewlineCharacterSet;
  NSString *name = [guide.location.roadName stringByTrimmingCharactersInSet:space];
  self.currentRoadAvailable = name.length > 0;
  if (name.length) {
    self.currentLocationName = name;
    self.currentLocationAt = gps.timestamp;
  }
  [self requestCurrentRegionIfNeeded];
}

- (void)guidance:(KNGuidance *)aGuidance didUpdateLocation:(KNGuide_Location *)aLocationGuide {
  if (self.finished || ![KNSDKBridge isLocationUseAllowed]) return;
  KNRoute *primaryRoute = aGuidance.routesOnGuide.firstObject;
  if (self.trafficBar) {
    self.trafficLocationGuide = aLocationGuide;
    self.trafficMatchedRoute = primaryRoute;
  }
  if (!self.preview && aGuidance == self.guidance) {
    // 진행률 표시에서 뒤로 보정된 GPS를 버려도 회전과 차로는 최신 위치로 판단한다.
    self.laneLocationGuide = aLocationGuide;
    [self confirmProgressWithGuide:aLocationGuide];
    [self confirmRouteReturnWithGuide:aLocationGuide];
  }
  [self.naviView guidance:aGuidance didUpdateLocation:aLocationGuide];
  [self updateCurrentLocationWithGuide:aLocationGuide];
  if (!self.preview) [self.gasLayer updateGPS:aLocationGuide.gpsOrigin];
  [self updateBottomPanel];
  [self watchTrafficCheck];
  if (self.arrivalRecovery.waiting) [self emitArrivalIfNear:aLocationGuide.gpsOrigin];
  // X로 닫으면 도착을 끝낸 것이므로 지나쳐도 스스로 다시 안내하지 않는다.
  if (self.arrivalRecovery.waiting && !self.arrivalCardClosed && !self.preview && !self.suspended && !self.changingDestination && [self usableRecoveryGPS:aLocationGuide.gpsOrigin]) {
    double distance = [self distanceToDestinationWithGPS:aLocationGuide.gpsOrigin];
    if ([self.arrivalRecovery shouldRecoverAtDistance:distance time:NSDate.timeIntervalSinceReferenceDate]) {
      [self requestArrivalReturnWithGPS:aLocationGuide.gpsOrigin];
    }
  }

  // SDK 가 위치를 처음 잡을 때 자차를 기본 아이콘으로 되돌린다 — 한 번 다시 씌운다.
  // (원래 도착 안내 함수 안에 묻혀 있어서 목적지 300m 안에 들어와야 실행됐다.)
  if (!self.carThemeApplied) {
    self.carThemeApplied = YES;
    [self applyCarTheme];
  }
}

- (void)guidance:(KNGuidance *)aGuidance didUpdateRouteGuide:(KNGuide_Route *)aRouteGuide {
  [self.naviView guidance:aGuidance didUpdateRouteGuide:aRouteGuide];
  self.laneGuide = self.trafficRouteChanging ? nil : aRouteGuide;
  self.laneRoute = aGuidance.routesOnGuide.firstObject;
  // 확인 중에는 쓰던 경로의 차로만 받는다. 다른 경로의 차로는 SDK 그림이 이미 바뀌었으므로 함께 내린다.
  if (!self.trafficRouteChanging || self.laneRoute == self.shownLaneForRoute) {
    [self holdFarLaneInGuide:aRouteGuide route:self.laneRoute];
    self.shownLaneGuide = aRouteGuide;
    self.shownLaneRoute = self.laneRoute;
    self.shownLaneForRoute = self.laneRoute;
  } else [self clearShownLane];
  self.turnConfirmedAt = NSDate.date;
  [self updateBottomPanel];
  [self refreshHiddenViews];
}

// 카드를 닫은 뒤에도 새 안내가 시작될 때까지는 도착한 상태다.
- (BOOL)awaitingNewGuidance {
  return self.arrivalRecovery.waiting || self.arrivalMessage;
}

- (KNGuide_Safety *)safetyGuideWithSigns:(NSArray<KNSafety *> *)signs {
  if (![KNGuide_Safety instancesRespondToSelector:@selector(initWithSafeties:)]) return nil;
  return [[KNGuide_Safety alloc] initWithSafeties:signs];
}

- (void)showSafetyGuide:(KNGuide_Safety *)guide around:(NSArray<KNSafety *> *)around guidance:(KNGuidance *)guidance {
  if (!guidance) return;
  if (guide) [self.naviView guidance:guidance didUpdateSafetyGuide:guide];
  [self.naviView guidance:guidance didUpdateAroundSafeties:around];
}

// SDK는 도착 뒤에도 주변 도로의 과속방지턱·주차 단속 표지를 계속 보낸다. 네이버 지도처럼 과속 단속의
// 제한속도만 남긴다.
- (void)guidance:(KNGuidance *)aGuidance didUpdateSafetyGuide:(KNGuide_Safety *)aSafetyGuide {
  if ([self awaitingNewGuidance]) {
    aSafetyGuide = [self safetyGuideWithSigns:SpeedLimitSigns(aSafetyGuide.safetiesOnGuide)];
    if (!aSafetyGuide) return;
  }
  [self.naviView guidance:aGuidance didUpdateSafetyGuide:aSafetyGuide];
}

- (void)guidance:(KNGuidance *)aGuidance
    didUpdateAroundSafeties:(NSArray<__kindof KNSafety *> *)aSafeties {
  [self.naviView guidance:aGuidance
      didUpdateAroundSafeties:[self awaitingNewGuidance] ? SpeedLimitSigns(aSafeties) : aSafeties];
}

- (void)guidance:(KNGuidance *)aGuidance didUpdateCitsGuide:(KNGuide_Cits *)aCitsGuide {
}

- (BOOL)guidance:(KNGuidance *)aGuidance
    shouldPlayVoiceGuide:(KNGuide_Voice *)aVoiceGuide
          replaceSndData:(NSData **)aNewData {
  if (self.finished) return NO;
  if (aVoiceGuide.voiceCode == KNVoiceCode_StartGuide) {
    // 도착 뒤 경로 복구 때 같은 시작 멘트를 반복하지 않는다.
    if (self.didPlayStartVoice) return NO;
    self.didPlayStartVoice = YES;
    NSData *data = MotoMapStartVoiceData();
    if (data.length && aNewData) *aNewData = data;
  }
  // 라이더가 종료하지 않았으므로 SDK의 자동 종료 멘트도 재생하지 않는다.
  if (!self.preview && aVoiceGuide.voiceCode == KNVoiceCode_EndGuide) return NO;
  return YES;
}

- (void)guidance:(KNGuidance *)aGuidance willPlayVoiceGuide:(KNGuide_Voice *)aVoiceGuide {
  if (!self.finished) [self.audioFocus beginVoice:aVoiceGuide];
}

- (void)guidance:(KNGuidance *)aGuidance didFinishPlayVoiceGuide:(KNGuide_Voice *)aVoiceGuide {
  [self.audioFocus endVoice:aVoiceGuide];
}

- (void)dismissGuideWithCompletion:(void (^)(void))completion {
  UIViewController *child = self.presentedViewController;
  if (child.isBeingDismissed) {
    // 선택·만료로 이미 닫히는 모달은 전환 완료를 기다려 중복 dismiss를 피한다.
    id<UIViewControllerTransitionCoordinator> transition = child.transitionCoordinator ?: self.transitionCoordinator;
    __weak typeof(self) weakSelf = self;
    if (transition && [transition animateAlongsideTransition:nil completion:^(id<UIViewControllerTransitionCoordinatorContext> context) {
      [weakSelf dismissGuideWithCompletion:completion];
    }]) return;
    dispatch_after(dispatch_time(DISPATCH_TIME_NOW, (int64_t)(0.05 * NSEC_PER_SEC)), dispatch_get_main_queue(), ^{
      [weakSelf dismissGuideWithCompletion:completion];
    });
    return;
  }
  if (child) {
    [child dismissViewControllerAnimated:NO completion:^{ [self dismissGuideWithCompletion:completion]; }];
  } else {
    UIWindowScene *scene = self.viewIfLoaded.window.windowScene;
    UIViewController *presenter = self.presentingViewController;
    CGSize guideSize = self.viewIfLoaded.bounds.size;
    BOOL returnToPortrait = !self.preview && guideSize.width > guideSize.height;
    [self dismissViewControllerAnimated:YES completion:^{
      if (@available(iOS 16.0, *)) {
        [presenter setNeedsUpdateOfSupportedInterfaceOrientations];
        if (returnToPortrait && scene) {
          UIWindowSceneGeometryPreferencesIOS *portrait = [[UIWindowSceneGeometryPreferencesIOS alloc]
              initWithInterfaceOrientations:UIInterfaceOrientationMaskPortrait];
          [scene requestGeometryUpdateWithPreferences:portrait errorHandler:nil];
        }
      } else {
        [UIViewController attemptRotationToDeviceOrientation];
      }
      if (completion) completion();
    }];
  }
}

- (void)finish {
  if (self.finished) return;
  self.finished = YES;
  [self resetTrafficBar];
  [self.arrivalCard removeFromSuperview]; self.arrivalCard = nil;
  [self pauseFooterPosition];
  [self.footerPositionTimer invalidate]; self.footerPositionTimer = nil;
  [self.manualPositionRequest cancel]; self.manualPositionRequest = nil;
  [self.gasLayer invalidate];
  self.regionRequestGeneration++; self.regionRequestInFlight = NO;
  [self.currentLocationExpiryTimer invalidate];
  self.currentLocationExpiryTimer = nil;
  self.currentRegionName = nil; self.currentRegionAt = nil;
  self.routeRequestGeneration++;
  self.onStarted = nil;
  if (self.onResumeError) self.onResumeError(ManualRerouteError(@"STATE", nil, @"길안내가 종료됐어요."));
  self.onResumeError = nil;
  if (gSuspendedNavi == self) gSuspendedNavi = nil;
  [self.bottomPanel invalidate];
  [self stopForwardingBottomNotice];
  [self.arrivalHiddenViews restore]; self.arrivalHiddenViews = nil;
  [self.panelHiddenViews restore];
  [self.auxiliaryHiddenViews restore];
  [self stopObservingBottomView];
  [self.trafficWatchTimer invalidate]; self.trafficWatchTimer = nil;
  // 안내 객체는 앱에 하나뿐이라 막아 둔 설정이 다음 안내로 넘어가지 않게 되돌린다.
  if (self.trafficGate) KNNaviSetTrafficChecks(self.guidance, YES);
  self.trafficGate = nil;
  [self.guidance stop];
  [self.audioFocus stop];
  // 안내가 끝나면 백그라운드 위치를 다시 차단한다 — 종료 후에도 GPS 구독이
  // 남아 밤새 배터리를 먹었다(locationd 실측). 도착 자동 종료도 이 경로다.
  [KNSDKBridge setBackgroundLocationAllowed:NO];
  [self.naviView releaseView];
  self.naviView = nil;
  self.guidance = nil;

  if (gActiveNavi == self) gActiveNavi = nil;
  void (^done)(void) = self.onDismiss;
  self.onDismiss = nil;
  if (done != nil) done();
  KNNaviHazardSheet *sheet = self.hazardSheet; self.hazardSheet = nil;
  if (sheet) [sheet cancelForNavigationEnd:^{ [self dismissGuideWithCompletion:nil]; }];
  else [self dismissGuideWithCompletion:nil];
}

@end

@implementation KNNaviPresenter

+ (void)stopLocationUseWithCompletion:(void (^)(void))completion {
  @synchronized(self) { gLocationGeneration += 1; }
  [KNSDKBridge setLocationUseAllowed:NO];
  [gActiveNavi finish];
  completion();
}

// 앱의 키 윈도우. UIApplication.keyWindow 는 iOS 13 에서 폐기됐다 — 연결된
// 모든 씬을 가로질러 하나를 돌려주기 때문. 씬 하나짜리 앱이라 결과는 같지만
// 경고를 남기지 않도록 전경 씬에서 직접 찾는다.
+ (UIWindow *_Nullable)keyWindow {
  for (UIScene *scene in UIApplication.sharedApplication.connectedScenes) {
    if (![scene isKindOfClass:UIWindowScene.class]) continue;
    if (scene.activationState != UISceneActivationStateForegroundActive) continue;
    for (UIWindow *window in ((UIWindowScene *)scene).windows) {
      if (window.isKeyWindow) return window;
    }
  }
  return nil;
}

+ (BOOL)allowsLandscapeInWindow:(UIWindow *)window {
  UIViewController *controller = (window ?: [self keyWindow]).rootViewController;
  while (controller) {
    if ([controller isKindOfClass:KNNaviViewController.class]) {
      KNNaviViewController *guide = (KNNaviViewController *)controller;
      return !guide.preview && !guide.finished && !guide.suspended && !guide.isBeingDismissed;
    }
    controller = controller.presentedViewController;
  }
  return NO;
}

+ (void)setGoalAddress:(NSString *)address lng:(double)lng lat:(double)lat {
  // 진행 중인 안내가 없으면 지난 안내의 주소를 버린다.
  if (!gGoalAddresses || !gActiveNavi || gActiveNavi.finished) gGoalAddresses = [NSMutableArray new];
  // 빈 값도 남겨서 같은 목적지에 예전에 받은 주소가 다시 나오지 않게 한다.
  NSString *trimmed = [address stringByTrimmingCharactersInSet:NSCharacterSet.whitespaceAndNewlineCharacterSet];
  [gGoalAddresses addObject:@{@"lng": @(lng), @"lat": @(lat), @"address": trimmed ?: @""}];
  [gActiveNavi updateBottomPanel];
}

+ (void)presentFromLng:(double)startLng
                   lat:(double)startLat
                 toLng:(double)goalLng
                   lat:(double)goalLat
                  name:(NSString *)goalName
                  vias:(NSArray<NSNumber *> *_Nullable)flatVias
              priority:(NSInteger)priority
    // 정한 출발지에서 경로를 훑어보는 미리보기면 YES
               preview:(BOOL)preview
             onStarted:(void (^_Nullable)(void))onStarted
                onMenu:(void (^_Nullable)(NSInteger))onMenu
              onPoiTap:(void (^_Nullable)(NSString *, double, double))onPoiTap
              onViaTap:(void (^_Nullable)(NSDictionary *))onViaTap
             onArrival:(void (^_Nullable)(NSDictionary *))onArrival
             onDismiss:(void (^)(void))onDismiss
               onError:(void (^)(NSString *_Nullable, NSString *))onError {
  if (![KNSDKBridge isLocationUseAllowed]) { onError(nil,@"위치 이용이 중지됐다"); return; }
  if (gActiveNavi && !gActiveNavi.finished) { onError(@"ACTIVE_GUIDE",@"진행 중인 길안내로 돌아가 종료한 뒤 새 안내를 시작해 주세요."); return; }
  __block NSUInteger generation;
  @synchronized(self) { generation = ++gLocationGeneration; }
  KNSDK *sdk = [KNSDK sharedInstance];
  if (sdk == nil) {
    onError(nil, @"KNSDK 인스턴스를 가져오지 못했다");
    return;
  }

  IntPoint start = [sdk convertWGS84ToKATECWithLongitude:startLng latitude:startLat];
  IntPoint goal = [sdk convertWGS84ToKATECWithLongitude:goalLng latitude:goalLat];

  KNPOI *startPOI = [[KNPOI alloc] initWithName:@"출발" x:start.x y:start.y];
  KNPOI *goalPOI = [[KNPOI alloc] initWithName:goalName x:goal.x y:goal.y];

  [sdk makeTripWithStart:startPOI
                    goal:goalPOI
                    vias:[KNSDKBridge viasFromFlat:flatVias]
              completion:^(KNError *_Nullable tripError, KNTrip *_Nullable trip) {
                dispatch_async(dispatch_get_main_queue(), ^{
                if (!IsLocationGenerationCurrent(generation)) { onError(nil,@"위치 이용이 중지됐다"); return; }
                if (tripError != nil || trip == nil) {
                  onError([KNSDKBridge errorCodeOf:tripError],
                          tripError ? (tripError.msg ?: @"경로 생성 실패") : @"경로를 만들지 못했다");
                  return;
                }

                trip.routeConfig = [[KNRouteConfiguration alloc] initWithCarType:KNCarType_Bike];
                [trip routeWithPriority:(KNRoutePriority)priority
                           avoidOptions:KNRouteAvoidOption_None
                             completion:^(KNError *_Nullable routeError,
                                          NSArray<KNRoute *> *_Nullable routes) {
                               dispatch_async(dispatch_get_main_queue(), ^{
                               if (!IsLocationGenerationCurrent(generation)) { onError(nil,@"위치 이용이 중지됐다"); return; }
                               if (routeError != nil || routes.count == 0) {
                                 onError([KNSDKBridge errorCodeOf:routeError],
                                         routeError ? (routeError.msg ?: @"경로 탐색 실패")
                                                    : @"경로를 찾지 못했다");
                                 return;
                               }
                               [self presentWithTrip:trip
                                  initialTrafficRoute:routes.firstObject
                                          generation:generation
                                            priority:(KNRoutePriority)priority
                                             preview:preview
                                           onStarted:onStarted
                                              onMenu:onMenu
                                            onPoiTap:onPoiTap
                                            onViaTap:onViaTap
                                           onArrival:onArrival
                                           onDismiss:onDismiss
                                             onError:onError];
                               });
                             }];
                });
              }];
}

+ (void)presentWithTrip:(KNTrip *)trip
    initialTrafficRoute:(KNRoute *)initialTrafficRoute
             generation:(NSUInteger)generation
               priority:(KNRoutePriority)priority
                preview:(BOOL)preview
              onStarted:(void (^_Nullable)(void))onStarted
                 onMenu:(void (^_Nullable)(NSInteger))onMenu
               onPoiTap:(void (^_Nullable)(NSString *, double, double))onPoiTap
               onViaTap:(void (^_Nullable)(NSDictionary *))onViaTap
              onArrival:(void (^_Nullable)(NSDictionary *))onArrival
             onDismiss:(void (^)(void))onDismiss
                onError:(void (^)(NSString *_Nullable, NSString *))onError {
  dispatch_async(dispatch_get_main_queue(), ^{
    if (gActiveNavi && !gActiveNavi.finished) { onError(@"ACTIVE_GUIDE",@"진행 중인 길안내가 있어요. 먼저 종료해 주세요."); return; }
    if (!IsLocationGenerationCurrent(generation)) { onError(nil,@"위치 이용이 중지됐다"); return; }
    if (![KNNaviRouteView isSDKModeBoundaryCompatible]) {
      onError(nil, @"길안내 화면을 준비할 수 없어요. 앱 업데이트 후 다시 시도해 주세요.");
      return;
    }
    UIViewController *top = [self keyWindow].rootViewController;
    while (top.presentedViewController != nil) top = top.presentedViewController;
    if (top == nil) {
      onError(nil, @"화면을 띄울 뷰 컨트롤러를 찾지 못했다");
      return;
    }

    KNNaviViewController *vc = [[KNNaviViewController alloc] init];
    vc.trip = trip;
    vc.priority = priority;
    vc.preview = preview;
    if (!preview) vc.initialTrafficRoute = initialTrafficRoute;
    vc.onStarted = onStarted;
    vc.onMenu = onMenu;
    vc.onPoiTap = onPoiTap;
    vc.onViaTap = onViaTap;
    vc.onArrival = onArrival;
    vc.onDismiss = onDismiss;
    // FullScreen 은 밑 화면을 뷰 계층에서 떼어내 네비게이션 전환(지도로 미리
    // 이동)이 걷힐 때까지 보류된다 — 그래서 닫힐 때 이전 화면이 비쳤다(실측).
    // OverFullScreen 은 밑을 계층에 유지해 덮인 동안 전환이 실제로 실행된다.
    vc.modalPresentationStyle = UIModalPresentationOverFullScreen;
    [top presentViewController:vc animated:YES completion:nil];
  });
}

+ (NSDictionary *)pointSnapshot:(KNPOI *)poi {
  DoublePoint point = [[KNSDK sharedInstance] convertKATECToWGS84WithX:poi.pos.x y:poi.pos.y];
  return @{@"longitude":@(point.x), @"latitude":@(point.y), @"name":poi.name ?: @"경유지"};
}

+ (void)openGuidePreview:(void (^)(NSDictionary *, NSString *))completion {
  if (!KNNaviRouteEditingEnabled) { completion(nil, @"이번 버전에서는 안내 중 경로 변경을 지원하지 않아요."); return; }
  [self openGuidePreviewForController:gActiveNavi
                                 gps:[gActiveNavi latestManualRerouteGPS]
                          completion:completion];
}

+ (void)prepareGuidePreview:(void (^)(NSDictionary *, NSString *))completion {
  if (!KNNaviRouteEditingEnabled) { completion(nil, @"이번 버전에서는 안내 중 경로 변경을 지원하지 않아요."); return; }
  [self openGuidePreviewForController:gActiveNavi gps:[gActiveNavi latestManualRerouteGPS]
                        awaitPresentation:YES completion:completion];
}

+ (void)openGuidePreviewForController:(KNNaviViewController *)vc gps:(KNGPSData *)gps
                          completion:(void (^)(NSDictionary *, NSString *))completion {
  [self openGuidePreviewForController:vc gps:gps awaitPresentation:NO completion:completion];
}

+ (void)openGuidePreviewForController:(KNNaviViewController *)vc gps:(KNGPSData *)gps
                   awaitPresentation:(BOOL)awaitPresentation completion:(void (^)(NSDictionary *, NSString *))completion {
  if (!vc || vc.preview || vc.finished || vc.suspended || vc.previewPresentationPending ||
      vc.changingDestination || ![KNSDKBridge isLocationUseAllowed]) {
    completion(nil, @"현재 길안내에서 미리보기를 열 수 없어요."); return;
  }
  if (!vc.trip.goal) { completion(nil, @"안내 목적지를 확인할 수 없어요."); return; }
  // 편집 진입과 실제 안내 적용을 분리한다. resumeGuide의 최신 GPS 검사는 유지한다.
  id startPoint = NSNull.null;
  if ([vc usableManualRerouteGPS:gps]) {
    DoublePoint start = [[KNSDK sharedInstance] convertKATECToWGS84WithX:(SInt32)gps.pos.x y:(SInt32)gps.pos.y];
    startPoint = @{@"longitude":@(start.x), @"latitude":@(start.y)};
  }
  NSMutableArray *remainingPoints = [NSMutableArray new];
  NSArray *passedPoints = [self passedPointsFor:vc];
  for (KNPOI *poi in KNNaviTripRemainingVias(vc.guidance.trip ?: vc.trip)) [remainingPoints addObject:[self pointSnapshot:poi]];
  vc.previewRemainingVias = [remainingPoints copy];
  vc.previewPassedVias = passedPoints;
  vc.previewToken = ++gPreviewToken;
  gSuspendedNavi = vc;
  NSDictionary *snapshot = @{@"token":@(vc.previewToken), @"start":startPoint,
      @"goal":[self pointSnapshot:vc.trip.goal], @"vias":remainingPoints, @"passedVias":passedPoints,
      @"priority":@(vc.priority), @"awaitingPresentation":@(awaitPresentation)};
  if (awaitPresentation) {
    vc.previewPresentationPending = YES;
    [vc updateBottomPanel];
    completion(snapshot,nil);
  } else {
    [self suspendGuideForPreview:vc completion:^{ completion(snapshot,nil); }];
  }
}

+ (void)suspendGuideForPreview:(KNNaviViewController *)vc completion:(void (^)(void))completion {
  [vc pauseFooterPosition];
  vc.suspended = YES;
  vc.routeRequestGeneration++; [vc.arrivalRecovery requestFailed];
  [vc updateBottomPanel];
  [vc dismissGuideWithCompletion:completion];
}

+ (void)presentGuidePreview:(NSInteger)token completion:(void (^)(BOOL))completion {
  KNNaviViewController *vc = gSuspendedNavi;
  if (!vc.previewPresentationPending || vc.previewToken != token || !vc.presentingViewController ||
      vc.finished || vc.changingDestination || ![KNSDKBridge isLocationUseAllowed]) { completion(NO); return; }
  vc.previewPresentationPending = NO;
  [self suspendGuideForPreview:vc completion:^{ completion(YES); }];
}

+ (void)returnToGuide:(NSInteger)token completion:(void (^)(BOOL))completion {
  KNNaviViewController *vc = gSuspendedNavi;
  if (!vc || vc.previewToken != token || vc.finished || vc.resumeCommitting || ![KNSDKBridge isLocationUseAllowed]) { completion(NO); return; }
  if (vc.previewPresentationPending) {
    vc.previewPresentationPending = NO;
    gSuspendedNavi = nil;
    [vc updateBottomPanel];
    completion(YES);
    return;
  }
  if (!vc.suspended) { completion(vc.presentingViewController != nil); return; }
  UIViewController *top = [self keyWindow].rootViewController;
  while (top.presentedViewController) top = top.presentedViewController;
  if (!top.viewIfLoaded.window || top.isBeingDismissed || top.isBeingPresented) { completion(NO); return; }
  vc.routeRequestGeneration++;
  [vc.manualPositionRequest cancel]; vc.manualPositionRequest = nil;
  if (vc.onResumeError) vc.onResumeError(ManualRerouteError(@"CANCELLED", nil, @"경로 선택을 취소했어요."));
  vc.onResumeError = nil; vc.onStarted = nil; vc.changingDestination = NO; vc.pendingDestinationTrip = nil;
  vc.suspended = NO;
  [vc updateBottomPanel];
  [top presentViewController:vc animated:YES completion:^{
    if (gSuspendedNavi == vc) gSuspendedNavi = nil;
    completion(YES);
  }];
}

+ (NSArray<NSDictionary *> *)passedPointsFor:(KNNaviViewController *)vc {
  NSMutableArray *points = [NSMutableArray arrayWithArray:vc.completedViaPoints ?: @[]];
  for (KNPOI *poi in (vc.guidance.trip ?: vc.trip).passedVias) [points addObject:[self pointSnapshot:poi]];
  return points;
}

+ (void)prepareResumeTripFor:(KNNaviViewController *)vc generation:(NSUInteger)generation
                    origin:(KNPOI *)origin goal:(KNPOI *)goal vias:(NSArray<NSNumber *> *)vias
                  priority:(KNRoutePriority)priority
                completion:(void (^)(KNTrip *, NSArray<NSNumber *> *, NSError *))completion {
  NSArray *filtered = KNNaviRemainingVias(vias, vc.previewRemainingVias, KNNaviNewPassedVias(vc.previewPassedVias,[self passedPointsFor:vc]));
  BOOL (^isCurrent)(void) = ^BOOL {
    return !vc.finished && vc.suspended && generation == vc.routeRequestGeneration && [KNSDKBridge isLocationUseAllowed];
  };
  [[KNSDK sharedInstance] makeTripWithStart:origin goal:goal vias:[KNSDKBridge viasFromFlat:filtered] completion:^(KNError *error, KNTrip *trip) {
    dispatch_async(dispatch_get_main_queue(), ^{
      if (!isCurrent()) return;
      if (error || !trip) {
        completion(nil,filtered,ManualRerouteError(@"TRIP", error, @"경로를 만들지 못했어요."));
        return;
      }
      // Trip이 만들어져도 경로가 없을 수 있고, 이때 SDK 적용 콜백이 오지 않을 수 있다.
      trip.routeConfig = [[KNRouteConfiguration alloc] initWithCarType:KNCarType_Bike];
      [trip routeWithPriority:priority avoidOptions:KNRouteAvoidOption_None
                  completion:^(KNError *routeError, NSArray<KNRoute *> *routes) {
        dispatch_async(dispatch_get_main_queue(), ^{
          if (!isCurrent()) return;
          NSArray *latest = KNNaviRemainingVias(vias, vc.previewRemainingVias, KNNaviNewPassedVias(vc.previewPassedVias,[self passedPointsFor:vc]));
          if (![latest isEqual:filtered]) {
            // 미리 계산하는 동안 통과한 경유지도 제외한다.
            [self prepareResumeTripFor:vc generation:generation origin:origin goal:goal vias:vias
                              priority:priority completion:completion];
            return;
          }
          if (routeError || !routes.count) {
            completion(nil,filtered,ManualRerouteError(@"TRIP", routeError, @"경로를 찾지 못했어요."));
            return;
          }
          completion(trip,filtered,nil);
        });
      }];
    });
  }];
}

+ (void)resumeGuide:(NSInteger)token toLng:(double)lng lat:(double)lat name:(NSString *)name
              vias:(NSArray<NSNumber *> *)vias priority:(NSInteger)priority completion:(void (^)(NSDictionary *, NSError *))completion {
  if (!KNNaviRouteEditingEnabled) { completion(nil, ManualRerouteError(@"UNAVAILABLE", nil, @"이번 버전에서는 안내 중 경로 변경을 지원하지 않아요.")); return; }
  KNNaviViewController *vc = gSuspendedNavi;
  if (!vc || vc.previewToken != token || !vc.suspended || vc.finished || vc.changingDestination || ![KNSDKBridge isLocationUseAllowed]) {
    completion(nil, ManualRerouteError(@"STATE", nil, @"길안내 상태가 변경됐어요.")); return;
  }
  KNSDK *sdk = [KNSDK sharedInstance];
  NSUInteger generation = ++vc.routeRequestGeneration;
  vc.changingDestination = YES;
  __block BOOL completed = NO;
  void (^done)(NSDictionary *, NSError *) = ^(NSDictionary *result, NSError *error) {
    if (completed) return; completed = YES;
    [vc.manualPositionRequest cancel]; vc.manualPositionRequest = nil;
    completion(result, error);
  };
  vc.onResumeError = ^(NSError *error) { done(nil,error); };
  dispatch_after(dispatch_time(DISPATCH_TIME_NOW, 25 * NSEC_PER_SEC), dispatch_get_main_queue(), ^{
    if (!completed && !vc.finished && !vc.resumeCommitting && generation == vc.routeRequestGeneration) {
      vc.routeRequestGeneration++; vc.changingDestination = NO; vc.pendingDestinationTrip = nil;
      vc.onStarted = nil; vc.onResumeError = nil; done(nil,ManualRerouteError(@"TIMEOUT", nil, @"경로 변경 시간이 초과됐어요. 다시 시도해 주세요."));
    }
  });
  void (^applyFromPosition)(IntPoint) = ^(IntPoint start) {
    if (completed || vc.finished || !vc.suspended || generation != vc.routeRequestGeneration || ![KNSDKBridge isLocationUseAllowed]) return;
    KNPOI *origin = [[KNPOI alloc] initWithName:@"현재 위치" pos:start];
    IntPoint pos = [sdk convertWGS84ToKATECWithLongitude:lng latitude:lat];
    KNPOI *goal = [[KNPOI alloc] initWithName:name pos:pos];
    [self prepareResumeTripFor:vc generation:generation origin:origin goal:goal vias:vias
                      priority:(KNRoutePriority)priority completion:^(KNTrip *trip, NSArray<NSNumber *> *appliedVias, NSError *error) {
      if (vc.finished || !vc.suspended || generation != vc.routeRequestGeneration || ![KNSDKBridge isLocationUseAllowed]) return;
      if (error || !trip) { vc.changingDestination = NO; vc.onResumeError = nil; done(nil,error ?: ManualRerouteError(@"TRIP", nil, @"경로를 만들지 못했어요.")); return; }
      NSArray *passedPoints = [self passedPointsFor:vc];
      vc.resumeCommitting = YES;
      vc.pendingDestinationTrip = trip; vc.pendingDestinationPriority = (KNRoutePriority)priority;
      vc.onStarted = ^{
        if (vc.finished || generation != vc.routeRequestGeneration || !vc.suspended) return;
        vc.completedViaPoints = passedPoints;
        done(@{@"vias":appliedVias, @"passedVias":passedPoints},nil);
      };
      [vc.naviView guideNewDestinations:trip priority:(KNRoutePriority)priority avoidOptions:KNRouteAvoidOption_None];
    }];
  };
  // SDK 위치는 그대로 사용한다. 없으면 기존 동의/권한 안에서 정확한 최근 시스템 위치를 확보한다.
  KNGPSData *gps = [vc latestManualRerouteGPS];
  if ([vc usableManualRerouteGPS:gps]) {
    applyFromPosition(IntPointMakeWithDoublePoint(gps.pos)); return;
  }
  [vc requestManualPosition:^(CLLocation *location) {
    if (completed || vc.finished || !vc.suspended || generation != vc.routeRequestGeneration || ![KNSDKBridge isLocationUseAllowed]) return;
    if (!location) {
      vc.changingDestination = NO; vc.onResumeError = nil;
      done(nil,ManualRerouteError(@"GPS", nil, @"현재 위치를 확인한 뒤 다시 시도해 주세요.")); return;
    }
    applyFromPosition([sdk convertWGS84ToKATECWithLongitude:location.coordinate.longitude latitude:location.coordinate.latitude]);
  }];
}

+ (void)showOptionsWithTitle:(NSString *)title
                      labels:(NSArray<NSString *> *)labels
                  completion:(void (^)(NSInteger))completion {
  dispatch_async(dispatch_get_main_queue(), ^{
    KNNaviViewController *navi = gActiveNavi;
    if (navi == nil) {
      completion(-1);
      return;
    }
    UIAlertController *sheet =
        [UIAlertController alertControllerWithTitle:title
                                            message:nil
                                     preferredStyle:UIAlertControllerStyleActionSheet];
    [labels enumerateObjectsUsingBlock:^(NSString *label, NSUInteger idx, BOOL *stop) {
      [sheet addAction:[UIAlertAction actionWithTitle:label
                                                style:UIAlertActionStyleDefault
                                              handler:^(UIAlertAction *action) {
                                                completion((NSInteger)idx);
                                              }]];
    }];
    [sheet addAction:[UIAlertAction actionWithTitle:@"취소"
                                              style:UIAlertActionStyleCancel
                                            handler:^(UIAlertAction *action) {
                                              completion(-1);
                                            }]];
    [navi presentViewController:sheet animated:YES completion:nil];
  });
}

+ (void)showHazardOptions:(NSArray<NSDictionary<NSString *,NSString *> *> *)options completion:(void (^)(NSInteger))completion {
  if (!KNNaviGuideMenuActionsEnabled) { completion(-1); return; }
  KNNaviViewController *navi = gActiveNavi;
  if (!navi || navi.finished || navi.suspended || ![KNSDKBridge isLocationUseAllowed] ||
      navi.presentedViewController || navi.hazardSheet || !navi.view.window || options.count == 0 || options.count > 12) {
    completion(-1); return;
  }
  for (NSDictionary *option in options) {
    if (![option isKindOfClass:NSDictionary.class] || ![option[@"key"] isKindOfClass:NSString.class] ||
        ![option[@"label"] isKindOfClass:NSString.class] || ![option[@"label"] length]) { completion(-1); return; }
  }
  __weak KNNaviViewController *weakNavi = navi;
  KNNaviHazardSheet *sheet = [[KNNaviHazardSheet alloc] initWithOptions:options completion:^(NSInteger picked) {
    weakNavi.hazardSheet = nil;
    completion(picked);
  }];
  navi.hazardSheet = sheet;
  [navi presentViewController:sheet animated:NO completion:nil];
}

// 위험 제보의 기능 플래그와 분리해 POI 선택만 연다.
+ (void)showPoiOptionsWithTitle:(NSString *)title canAddVia:(BOOL)canAddVia completion:(void (^)(NSInteger))completion {
  KNNaviViewController *navi = gActiveNavi;
  if (!KNNaviRouteEditingEnabled || ![navi canRefreshFooterPosition] || navi.changingDestination ||
      navi.presentedViewController || navi.hazardSheet) { completion(-1); return; }
  NSMutableArray *options = [NSMutableArray arrayWithObject:@{@"key":@"goal", @"label":@"목적지로 설정", @"symbol":@"motomap.destination"}];
  KNTrip *trip = navi.guidance.trip ?: navi.trip;
  BOOL viaAvailable = canAddVia && KNNaviTripRemainingVias(trip).count < 3;
  if (viaAvailable) [options addObject:@{@"key":@"via", @"label":@"경유지로 추가", @"symbol":@"plus.circle"}];
  [self showPointSheet:title.length ? title : @"선택한 장소" options:options completion:completion];
}

// 경유지 핀 시트. 삭제 0, 취소 -1. 주소 줄은 장소 시트와 같이 updatePoiOptions로 채운다(NAV-214).
+ (void)showViaOptionsWithTitle:(NSString *)title completion:(void (^)(NSInteger))completion {
  KNNaviViewController *navi = gActiveNavi;
  if (!KNNaviRouteEditingEnabled || ![navi canRefreshFooterPosition] || navi.changingDestination ||
      navi.presentedViewController || navi.hazardSheet) { completion(-1); return; }
  [self showPointSheet:title.length ? title : @"경유지"
               options:@[@{@"key":@"remove-via", @"label":@"경유지 삭제", @"symbol":@"trash", @"layout":@"inline"}] completion:completion];
}

+ (void)showPointSheet:(NSString *)title options:(NSArray<NSDictionary<NSString *, NSString *> *> *)options completion:(void (^)(NSInteger))completion {
  KNNaviViewController *navi = gActiveNavi;
  NSString *name = [title substringToIndex:MIN(title.length,200)];
  __weak KNNaviViewController *weakNavi = navi;
  KNNaviHazardSheet *sheet = [[KNNaviHazardSheet alloc] initWithTitle:name detail:@"" options:options completion:^(NSInteger picked) {
    weakNavi.hazardSheet = nil; completion(picked);
  }];
  navi.hazardSheet = sheet; gPoiOptionsSheet = sheet;
  [navi presentViewController:sheet animated:NO completion:nil];
}

+ (void)updatePoiOptionsTitle:(NSString *)title detail:(NSString *)detail {
  KNNaviHazardSheet *sheet = gPoiOptionsSheet;
  if (!sheet || gActiveNavi.hazardSheet != sheet) return;
  NSString *(^clip)(NSString *) = ^NSString *(NSString *text) {
    return [text isKindOfClass:NSString.class] && text.length ? [text substringToIndex:MIN(text.length,200)] : nil;
  };
  [sheet updateTitle:clip(title) detail:clip(detail)];
}

+ (NSDictionary *)guideLookupContextWithRoute:(BOOL)includeRoute {
  KNNaviViewController *vc = gActiveNavi;
  if (!vc || vc.preview || vc.suspended || vc.finished || vc.changingDestination ||
      !vc.viewIfLoaded.window || ![KNSDKBridge isLocationUseAllowed]) return nil;
  KNTrip *trip = vc.guidance.trip ?: vc.trip;
  NSMutableDictionary *context = [@{@"location":NSNull.null,
      @"viaCount":@(KNNaviTripRemainingVias(trip).count)} mutableCopy];
  KNGPSData *gps = [vc latestManualRerouteGPS];
  if (!gps) return context;
  DoublePoint wgs = [[KNSDK sharedInstance] convertKATECToWGS84WithX:(SInt32)gps.pos.x y:(SInt32)gps.pos.y];
  context[@"location"] = @{@"longitude":@(wgs.x), @"latitude":@(wgs.y)};
  KNRoute *route = vc.guidance.routesOnGuide.firstObject;
  if (includeRoute && route && vc.guidance.guideState == KNGuideState_OnRouteGuide &&
      route != vc.trafficReplacedRoute) {
    NSString *error = nil;
    NSArray *points = [KNSDKBridge flattenPolyline:route.routePolylineWGS84 error:&error];
    if (points.count >= 4) {
      context[@"polyline"] = points;
      context[@"remaining"] = @(trip.remainDist);
    }
  }
  return context;
}

+ (NSDictionary *)guideGasContext {
  if (!KNNaviGuideMenuActionsEnabled) return nil;
  KNNaviViewController *vc = gActiveNavi;
  if (!vc.gasLayer.context || vc.finished || vc.suspended || ![KNSDKBridge isLocationUseAllowed]) return nil;
  NSMutableDictionary *context = [vc.gasLayer.context mutableCopy];
  KNTrip *trip = vc.guidance.trip ?: vc.trip;
  context[@"viaCount"] = @(KNNaviTripRemainingVias(trip).count);
  return context;
}
+ (NSDictionary *)takeGuideGasSelection {
  if (!KNNaviGuideMenuActionsEnabled) return nil;
  return [gActiveNavi.gasLayer takeSelection];
}
+ (void)updateGuideGasStations:(NSString *)json {
  NSData *data = [json dataUsingEncoding:NSUTF8StringEncoding];
  if (!data || data.length > 100000) return;
  NSDictionary *response = [NSJSONSerialization JSONObjectWithData:data options:0 error:nil];
  if ([response isKindOfClass:NSDictionary.class]) [gActiveNavi.gasLayer applyResponse:response];
}

+ (void)showToast:(NSString *)message {
  KNNaviViewController *navi = gActiveNavi;
  if (!navi || navi.finished) return;
  if (navi.bottomPanel.ready) [navi.bottomPanel showToast:message];
  else [self showNotice:message];
}

+ (void)showNotice:(NSString *)message {
  dispatch_async(dispatch_get_main_queue(), ^{
    KNNaviViewController *navi = gActiveNavi;
    if (navi == nil) return;
    UIAlertController *alert = [UIAlertController alertControllerWithTitle:nil
                                                                   message:message
                                                            preferredStyle:UIAlertControllerStyleAlert];
    [navi presentViewController:alert animated:YES completion:nil];
    dispatch_after(dispatch_time(DISPATCH_TIME_NOW, (int64_t)(1.8 * NSEC_PER_SEC)),
                   dispatch_get_main_queue(), ^{
                     [alert dismissViewControllerAnimated:YES completion:nil];
                   });
  });
}

+ (void)changeDestinationToLng:(double)lng
                           lat:(double)lat
                          name:(NSString *)name
                      priority:(NSInteger)priority
                    completion:(void (^)(NSString *_Nullable, NSString *_Nullable))completion {
  if (!KNNaviGuideMenuActionsEnabled) { completion(@"UNAVAILABLE", @"이번 버전에서는 안내 중 경로 변경을 지원하지 않아요."); return; }
  dispatch_async(dispatch_get_main_queue(), ^{
    if (![KNSDKBridge isLocationUseAllowed]) { completion(nil,@"위치 이용이 중지됐다"); return; }
    KNNaviViewController *navi = gActiveNavi;
    KNSDK *sdk = [KNSDK sharedInstance];
    if (navi == nil || navi.naviView == nil || sdk == nil) {
      completion(nil, @"안내 화면이 없다");
      return;
    }

    NSUInteger generation = ++navi.routeRequestGeneration;
    [navi.arrivalRecovery requestFailed];

    // 출발점은 현 위치 — SDK 가 KATEC 으로 들고 있어 변환이 필요 없다
    KNGPSData *gps = [sdk sharedGpsManager].lastValidGpsData ?: [sdk sharedGpsManager].recentGpsData;
    if (gps == nil) {
      [navi updateBottomPanel];
      completion(nil, @"현재 위치를 아직 못 잡았다");
      return;
    }
    navi.changingDestination = YES;
    [navi updateBottomPanel];
    IntPoint startPos = IntPointMakeWithDoublePoint(gps.pos);
    KNPOI *startPOI = [[KNPOI alloc] initWithName:@"출발" x:startPos.x y:startPos.y];

    IntPoint goalPos = [sdk convertWGS84ToKATECWithLongitude:lng latitude:lat];
    KNPOI *goalPOI = [[KNPOI alloc] initWithName:name x:goalPos.x y:goalPos.y];

    [sdk makeTripWithStart:startPOI
                      goal:goalPOI
                      vias:nil
                completion:^(KNError *_Nullable error, KNTrip *_Nullable trip) {
                  dispatch_async(dispatch_get_main_queue(), ^{
                    if (![KNSDKBridge isLocationUseAllowed] || navi != gActiveNavi || navi.finished ||
                        generation != navi.routeRequestGeneration) {
                      if (generation == navi.routeRequestGeneration) navi.changingDestination = NO;
                      completion(nil,@"길안내 상태가 변경됐어요"); return;
                    }
                    if (error != nil || trip == nil) {
                      navi.changingDestination = NO;
                      if (navi.arrivalRecovery.waiting) {
                        [navi showArrivalUIWithMessage:@"목적지를 바꾸지 못했어요"];
                      }
                      completion([KNSDKBridge errorCodeOf:error],
                                 error ? (error.msg ?: @"경로 생성 실패") : @"경로를 만들지 못했다");
                      return;
                    }
                    trip.routeConfig = [[KNRouteConfiguration alloc] initWithCarType:KNCarType_Bike];
                    navi.pendingDestinationTrip = trip;
                    navi.pendingDestinationPriority = (KNRoutePriority)priority;
                    [navi.naviView guideNewDestinations:trip
                                               priority:(KNRoutePriority)priority
                                           avoidOptions:KNRouteAvoidOption_None];
                    completion(nil, nil);
                  });
                }];
  });
}

@end
