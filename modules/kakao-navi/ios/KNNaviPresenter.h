#import <Foundation/Foundation.h>

@class UIWindow;

NS_ASSUME_NONNULL_BEGIN

// 길안내를 네이티브 전체화면으로 띄운다.
// KNNaviView 를 RN 뷰 계층(ExpoView) 안에 넣으면 지도가 그려지지 않아
// 자체 UIViewController 로 present 한다 — 공식 예제도 이 형태다.
@interface KNNaviPresenter : NSObject

+ (BOOL)allowsLandscapeInWindow:(UIWindow *_Nullable)window NS_SWIFT_NAME(allowsLandscape(in:));

+ (void)stopLocationUseWithCompletion:(void (^)(void))completion NS_SWIFT_NAME(stopLocationUse(completion:));

// 도착 카드에 쓸 목적지 주소. 안내 시작·재개 직전에 부르며, 좌표가 같은 목적지에만 표시한다. nil·빈 값이면 숨긴다.
+ (void)setGoalAddress:(NSString *_Nullable)address lng:(double)lng lat:(double)lat NS_SWIFT_NAME(setGoalAddress(_:lng:lat:));

// priority 는 KNRoutePriority 원시값(0 추천 · 1 시간 · 2 거리 · 3 고속도로 · 4 큰길).
+ (void)presentFromLng:(double)startLng
                   lat:(double)startLat
                 toLng:(double)goalLng
                   lat:(double)goalLat
                  name:(NSString *)goalName
                  vias:(NSArray<NSNumber *> *_Nullable)flatVias
              priority:(NSInteger)priority
    // 정한 출발지에서 경로를 훑어보는 미리보기면 YES — 시뮬레이션 안내로 뜬다.
               preview:(BOOL)preview
             onStarted:(void (^_Nullable)(void))onStarted
                onMenu:(void (^_Nullable)(NSInteger menuId))onMenu
              onPoiTap:(void (^_Nullable)(NSString *poiName, double lng, double lat))onPoiTap
    // 남은 경유지 핀. name·longitude·latitude 는 미리보기 snapshot 의 vias 와 같은 좌표다.
              onViaTap:(void (^_Nullable)(NSDictionary *via))onViaTap
             onArrival:(void (^_Nullable)(NSDictionary *event))onArrival
            onDismiss:(void (^)(void))onDismiss
              onError:(void (^)(NSString *_Nullable code, NSString *message))onError;

// 미리보기 동안 엔진/음성은 유지하고 화면만 내려놓는다. token으로 오래된 요청을 거부한다.
+ (void)openGuidePreview:(void (^)(NSDictionary *_Nullable snapshot, NSString *_Nullable error))completion NS_SWIFT_NAME(openGuidePreview(completion:));
+ (void)prepareGuidePreview:(void (^)(NSDictionary *_Nullable snapshot, NSString *_Nullable error))completion NS_SWIFT_NAME(prepareGuidePreview(completion:));
+ (void)presentGuidePreview:(NSInteger)token completion:(void (^)(BOOL presented))completion NS_SWIFT_NAME(presentGuidePreview(_:completion:));
+ (void)returnToGuide:(NSInteger)token completion:(void (^)(BOOL restored))completion NS_SWIFT_NAME(returnToGuide(_:completion:));
+ (void)resumeGuide:(NSInteger)token
             toLng:(double)lng lat:(double)lat name:(NSString *)name
              vias:(NSArray<NSNumber *> *)vias priority:(NSInteger)priority
        completion:(void (^)(NSDictionary *_Nullable result, NSError *_Nullable error))completion NS_SWIFT_NAME(resumeGuide(_:toLng:lat:name:vias:priority:completion:));

// ── 안내 화면 위 상호작용 (JS 가 내용을 채운다) ──────────────────────────

// 액션시트를 안내 화면 위에 띄운다. completion 에 고른 인덱스, 취소면 -1.
+ (void)showOptionsWithTitle:(NSString *)title
                      labels:(NSArray<NSString *> *)labels
                  completion:(void (^)(NSInteger pickedIndex))completion;

// 앱 소유 위험 유형 시트. 선택 index, 취소/안내 종료는 -1.
+ (void)showHazardOptions:(NSArray<NSDictionary<NSString *, NSString *> *> *)options
              completion:(void (^)(NSInteger pickedIndex))completion NS_SWIFT_NAME(showHazardOptions(_:completion:));
// 앱 소유 POI 경로 선택 시트. 목적지0/경유지1/취소-1.
+ (void)showPoiOptionsWithTitle:(NSString *)title canAddVia:(BOOL)canAddVia
                   completion:(void (^)(NSInteger pickedIndex))completion NS_SWIFT_NAME(showPoiOptions(title:canAddVia:completion:));
// 경유지 핀 시트. 삭제0/취소-1.
+ (void)showViaOptionsWithTitle:(NSString *)title
                     completion:(void (^)(NSInteger pickedIndex))completion NS_SWIFT_NAME(showViaOptions(title:completion:));
+ (void)updatePoiOptionsTitle:(nullable NSString *)title detail:(nullable NSString *)detail NS_SWIFT_NAME(updatePoiOptions(title:detail:));
+ (void)showToast:(NSString *)message;
+ (NSDictionary *_Nullable)guideGasContext;
+ (NSDictionary *_Nullable)guideLookupContextWithRoute:(BOOL)includeRoute NS_SWIFT_NAME(guideLookupContext(includeRoute:));
+ (NSDictionary *_Nullable)takeGuideGasSelection;
+ (void)updateGuideGasStations:(NSString *)json;

// 잠깐 떴다 사라지는 알림(버튼 없음, 1.8초).
+ (void)showNotice:(NSString *)message;

// 안내 중 목적지 변경 — 현 위치에서 새 목적지로 경로를 다시 잡는다.
+ (void)changeDestinationToLng:(double)lng
                           lat:(double)lat
                          name:(NSString *)name
                      priority:(NSInteger)priority
                    completion:(void (^)(NSString *_Nullable errorCode,
                                         NSString *_Nullable errorMessage))completion;

@end

NS_ASSUME_NONNULL_END
