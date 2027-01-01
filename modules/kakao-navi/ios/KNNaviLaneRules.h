#import <Foundation/Foundation.h>
#import <KNSDK/KNSDK.h>

NS_ASSUME_NONNULL_BEGIN

/// 길이 갈라지는 안내 지점: 갈림길, 고가·지하차도·터널의 진입과 옆길, 왼쪽·오른쪽 직진. 회전과 로터리는 아니다.
FOUNDATION_EXPORT BOOL KNNaviIsForkCode(KNRGCode code);

/// 갈림길을 지나는 순간 새로 온 먼 차로를 가까워질 때까지 숨긴다. 갈림길 입구에서 다음 교차로의 차로로 바뀌면 옆길로 가라는
/// 뜻으로 읽힌다. 그 차로 하나에만 적용하고, 차로는 경로 객체가 바뀌어도 같은 값이 되는 좌표로 구분한다(NAV-229).
@interface KNNaviFarLane : NSObject
/// lane은 갈림길을 지나며 함께 온 차로다. 아직 지난 갈림길의 차로면(passed) 바로 다음에 오는 차로에 적용한다.
- (void)forkPassedWithLane:(nullable NSString *)lane passed:(BOOL)passed;
- (void)clear;
/// 한 번 보인 차로는 거리가 다시 늘어도 숨기지 않는다.
- (BOOL)showsLane:(NSString *)lane atMeters:(SInt32)meters;
@end

FOUNDATION_EXPORT NSString *KNNaviLaneKey(KNLane *lane);

/// 추천이 한 칸도 없고 갈 칸이 하나면 그 칸을 추천으로 바꾼 복사본을, 아니면 받은 목록을 그대로 돌려준다. 버스 전용 칸은 넣지 않는다.
/// 그릴 때만 쓴다. SDK가 준 차로 값은 바꾸지 않는다.
FOUNDATION_EXPORT NSArray<KNLane_LaneInfo *> *KNNaviRecommendedLanes(NSArray<KNLane_LaneInfo *> *lanes);

NS_ASSUME_NONNULL_END
