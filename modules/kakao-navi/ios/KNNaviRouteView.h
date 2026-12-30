#import <KNSDK/KNNaviView.h>

NS_ASSUME_NONNULL_BEGIN

// 모토맵의 내비 인스턴스만 경로 안내·미리보기 화면으로 제한한다.
// 카드에 그릴 회전. SDK 지시와 경로에서 직접 고른 첫 회전이 함께 쓴다.
@protocol KNNaviTurn <NSObject>
@property(nonatomic, readonly) KNDirection *curDirection;
@property(nonatomic, readonly) KNDirection *nextDirection;
@end

@interface KNGuide_Route (KNNaviTurn) <KNNaviTurn>
@end

@interface KNNaviRouteTurn : NSObject <KNNaviTurn>
@property(nonatomic, strong) KNDirection *curDirection;
@property(nonatomic, strong) KNDirection *nextDirection;
@end

@interface KNNaviRouteView : KNNaviView
@property(nonatomic, copy, nullable) void (^onSafetyModeBlocked)(void);
@property(nonatomic, readonly) BOOL didBlockSafetyMode;
@property(nonatomic, copy, nullable) void (^onMapTrackingChanged)(BOOL detached);
@property(nonatomic, readonly) BOOL mapDetached;
@property(nonatomic, copy, nullable) void (^onBottomNotice)(NSString *message);
@property(nonatomic) BOOL compactDrivingDirection;
@property(nonatomic) CGFloat compactLaneFooterTop;
@property(nonatomic) CGRect junctionShortcutFrame;
@property(nonatomic) CGRect junctionRailFrame;
@property(nonatomic, readonly) CGRect reservedJunctionArtworkFrame;
@property(nonatomic, readonly) CGRect reservedJunctionCloseFrame;
@property(nonatomic, copy, nullable) void (^onJunctionFramesChanged)(void);
@property(nonatomic) CGPoint landscapeSpeedAnchor;
/// 세로에서 도착 카드가 속도계를 덮지 않게 내려놓을 위쪽 한계. 0이면 SDK 자리를 쓴다.
@property(nonatomic) CGFloat portraitSpeedTop;
@property(nonatomic, readonly) UIEdgeInsets guidanceSafeAreaInsets;
@property(nonatomic, readonly) NSArray<UIImage *> *vehicleImages;
@property(nonatomic, copy, nullable) void (^onVehicleImagesChanged)(void);
// 안내가 끝난 뒤 지난 회전·차로·교차로 그림을 모두 숨긴다. 도착 핀과 현재 위치는 그대로 둔다.
@property(nonatomic) BOOL guidanceHidden;
// 지난 경로의 어린이 보호구역 표지와 버스전용차로 정보를 지운다. 새 안내가 오면 SDK가 다시 채운다.
- (void)clearRoadSigns;
// 유지하는 지시의 화살표와 거리를 SDK 카드에 다시 넣는다. position은 지시와 같은 경로의 마지막 확인 위치다.
- (void)holdTurn:(id<KNNaviTurn>)turn from:(nullable KNLocation *)position;
- (void)refreshBottomNotice;
- (void)setLaneSuppressed:(BOOL)suppressed;
/// 차로가 회전 카드의 지점보다 앞 교차로의 것이다. 거리 글자에 함께 적는다.
@property(nonatomic) BOOL laneAhead;
// 카드에 거리와 함께 보이는 회전의 제목. 상태 문구를 보이거나 카드를 숨긴 동안에는 nil이다.
@property(nonatomic, copy, readonly, nullable) NSString *maneuverTitle;
// guide는 활성 경로에서 받은 콜백, recentGuide는 SDK가 보관한 마지막 지시다.
// position이 활성 경로에 매칭됐을 때만 빈 지시를 복구한다. 지시나 거리를 끝내 구할 수 없으면 status를 표시하고,
// status도 없으면 회전 카드를 숨긴다.
- (void)updateManeuverWithGuide:(nullable KNGuide_Route *)guide recentGuide:(nullable KNGuide_Route *)recent
                          route:(nullable KNRoute *)route position:(nullable KNLocation *)position status:(nullable NSString *)status;
// 회전을 모를 때 다음 경유지나 목적지의 이름과 거리를 보인다. 맞는 그림이 없으므로 화살표는 숨긴다.
// 이름이 없거나 길면 fallback을 쓴다. 거리도 모르면(음수) 카드를 숨긴다.
- (void)showPlace:(nullable NSString *)name fallback:(NSString *)fallback atDistance:(NSInteger)meters;
+ (BOOL)isSDKMapStateBoundaryCompatible;
+ (BOOL)isSDKModeBoundaryCompatible;
- (void)resumeRouteModeForPreview:(BOOL)preview;
@end

FOUNDATION_EXPORT NSString * const KNNaviReroutingStatus;
FOUNDATION_EXPORT NSString * const KNNaviOffRouteStatus;
// 코드·좌표가 같고 남은 거리 차이가 2m 이내인 안내 지점이 경로에 있는지 확인한다.
FOUNDATION_EXPORT BOOL KNNaviRouteContainsDirection(KNRoute * _Nullable route, KNDirection * _Nullable direction);
FOUNDATION_EXPORT BOOL KNNaviLocationBelongsToRoute(KNLocation * _Nullable location, KNRoute * _Nullable route);
FOUNDATION_EXPORT NSString * _Nullable KNNaviManeuverTitle(KNRGCode current, KNRGCode next, NSInteger gapMeters);
// 동작, 방면, 노드 이름, 출입구 같은 동작 이름 순으로 고른 제목. 모두 없는 지점은 nil이며 카드에 쓰지 않는다.
FOUNDATION_EXPORT NSString * _Nullable KNNaviDirectionTitle(KNDirection * _Nullable direction, KNRGCode next, NSInteger gapMeters);
// SDK 회전 카드와 같은 거리 글자.
FOUNDATION_EXPORT NSString *KNNaviDistanceText(NSInteger meters);

NS_ASSUME_NONNULL_END
