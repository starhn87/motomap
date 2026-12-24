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
// GPS가 끊긴 동안 회전 카드와 지도 가운데 회전 그림의 거리, 다음 회전 카드를 숨긴다. 화살표와 동작 문구는 그대로 둔다.
@property(nonatomic) BOOL turnDistanceHidden;
// 안내가 끝난 뒤 지난 회전·차로·교차로 그림을 모두 숨긴다. 도착 핀과 현재 위치는 그대로 둔다.
@property(nonatomic) BOOL guidanceHidden;
// 유지하는 지시인데 SDK가 카드를 비웠거나 다른 지시를 넣었으면 화살표를 다시 맞춘다.
- (void)holdArrowForGuide:(id<KNNaviTurn>)guide;
- (void)refreshBottomNotice;
- (void)setLaneSuppressed:(BOOL)suppressed;
// guide는 활성 경로에서 받은 콜백, recentGuide는 SDK가 보관한 마지막 지시다.
// position이 활성 경로에 매칭됐을 때만 빈 지시를 복구하고, 끝내 없으면 status를 표시한다.
- (void)updateManeuverWithGuide:(nullable KNGuide_Route *)guide recentGuide:(nullable KNGuide_Route *)recent
                          route:(nullable KNRoute *)route position:(nullable KNLocation *)position status:(NSString *)status;
+ (BOOL)isSDKMapStateBoundaryCompatible;
+ (BOOL)isSDKModeBoundaryCompatible;
- (void)resumeRouteModeForPreview:(BOOL)preview;
@end

FOUNDATION_EXPORT NSString * const KNNaviFollowRouteStatus;
FOUNDATION_EXPORT NSString * const KNNaviReroutingStatus;
// 코드·좌표가 같고 남은 거리 차이가 2m 이내인 안내 지점이 경로에 있는지 확인한다.
FOUNDATION_EXPORT BOOL KNNaviRouteContainsDirection(KNRoute * _Nullable route, KNDirection * _Nullable direction);
FOUNDATION_EXPORT BOOL KNNaviLocationBelongsToRoute(KNLocation * _Nullable location, KNRoute * _Nullable route);
FOUNDATION_EXPORT NSString * _Nullable KNNaviManeuverTitle(KNRGCode current, KNRGCode next, NSInteger gapMeters);

NS_ASSUME_NONNULL_END
