#import <Foundation/Foundation.h>
#import <KNSDK/KNSDK.h>

NS_ASSUME_NONNULL_BEGIN

typedef NS_ENUM(NSInteger, KNNaviTrafficChange) { KNNaviTrafficKeep, KNNaviTrafficHold, KNNaviTrafficResume };

/// 다음 회전까지 이 거리(m) 안이면 교통 때문에 경로를 바꾸지 않는다. speed는 km/h다.
FOUNDATION_EXPORT NSInteger KNNaviTrafficHoldMeters(NSInteger speed);

/// SDK의 자동 교통 확인을 켜고 끌 수 있는지. 비공개 메서드가 없거나 형식이 다르면 NO이고, 그때는 SDK 동작을 그대로 둔다.
FOUNDATION_EXPORT BOOL KNNaviCanHoldTrafficChecks(id _Nullable guidance);
/// 끄면 예약된 확인을 지우고, 켜면 5분을 처음부터 센다. 이탈 재탐색, 새로고침, 경로 편집에는 영향이 없다.
FOUNDATION_EXPORT void KNNaviSetTrafficChecks(id _Nullable guidance, BOOL enabled);

/// 갈림길 바로 앞에서 교통 확인을 막는다(NAV-228). Android의 TrafficRerouteGate와 같은 규칙이다. 시각은 초 단위다.
@interface KNNaviTrafficGate : NSObject
/// 안내를 시작했거나 경로 확인이 끝났다. SDK의 확인을 다시 켜야 하면 YES다. 켜져 있으면 서버가 정한 주기를 그대로 둔다.
- (BOOL)settledAt:(NSTimeInterval)now;
/// 이유와 관계없이 경로를 확인하기 시작했다. 결과가 올 때까지 설정을 바꾸지 않는다.
- (void)checking;
@property(nonatomic, readonly) BOOL waitsForResult;
/// 거리를 봐야 하는 때까지 남은 초. 확인하는 중이면 음수다.
- (NSTimeInterval)watchInAt:(NSTimeInterval)now;
/// turnMeters를 모르면 음수로 준다. 모르면 확인하지 않는다.
- (KNNaviTrafficChange)updateAt:(NSTimeInterval)now turnMeters:(NSInteger)turnMeters speed:(NSInteger)speed;
@end

NS_ASSUME_NONNULL_END
