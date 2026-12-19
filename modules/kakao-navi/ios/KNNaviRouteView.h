#import <KNSDK/KNNaviView.h>

NS_ASSUME_NONNULL_BEGIN

// 모토맵의 내비 인스턴스만 경로 안내·미리보기 화면으로 제한한다.
@interface KNNaviRouteView : KNNaviView
@property(nonatomic, copy, nullable) void (^onSafetyModeBlocked)(void);
@property(nonatomic, readonly) BOOL didBlockSafetyMode;
@property(nonatomic, copy, nullable) void (^onMapTrackingChanged)(BOOL detached);
@property(nonatomic, readonly) BOOL mapDetached;
@property(nonatomic, copy, nullable) void (^onBottomNotice)(NSString *message);
@property(nonatomic) BOOL compactDrivingDirection;
@property(nonatomic) CGFloat compactLaneFooterTop;
@property(nonatomic) CGRect junctionFuelShortcutFrame;
@property(nonatomic) CGRect junctionRailFrame;
@property(nonatomic, readonly) CGRect reservedJunctionArtworkFrame;
@property(nonatomic, readonly) CGRect reservedJunctionCloseFrame;
@property(nonatomic, copy, nullable) void (^onJunctionFramesChanged)(void);
@property(nonatomic) CGPoint landscapeSpeedAnchor;
@property(nonatomic, readonly) UIEdgeInsets guidanceSafeAreaInsets;
@property(nonatomic, readonly) NSArray<UIImage *> *vehicleImages;
@property(nonatomic, copy, nullable) void (^onVehicleImagesChanged)(void);
- (void)refreshBottomNotice;
- (void)setLaneSuppressed:(BOOL)suppressed;
- (void)updateManeuverWithGuide:(nullable KNGuide_Route *)guide route:(nullable KNRoute *)route;
+ (BOOL)isSDKMapStateBoundaryCompatible;
+ (BOOL)isSDKModeBoundaryCompatible;
- (void)resumeRouteModeForPreview:(BOOL)preview;
@end

FOUNDATION_EXPORT NSString * _Nullable KNNaviManeuverTitle(KNRGCode current, KNRGCode next, NSInteger gapMeters);

NS_ASSUME_NONNULL_END
