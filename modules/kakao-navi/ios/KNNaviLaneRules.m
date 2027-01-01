#import "KNNaviLaneRules.h"

// 갈림길을 막 지났을 때 이보다 먼 차로는 가까워질 때까지 숨긴다.
static const SInt32 kFarLaneMeters = 300;

BOOL KNNaviIsForkCode(KNRGCode code) {
  NSInteger value = code;
  return value == 5 || value == 6 || (value >= 14 && value <= 17) || (value >= 64 && value <= 69) ||
      value == 82 || value == 83 || (value >= 87 && value <= 94);
}

NSString *KNNaviLaneKey(KNLane *lane) {
  DoublePoint point = lane.location.pos;
  return [NSString stringWithFormat:@"%.0f,%.0f", point.x, point.y];
}

@implementation KNNaviFarLane {
  NSString *_held;
  BOOL _waiting;
}
- (void)forkPassedWithLane:(NSString *)lane passed:(BOOL)passed {
  _waiting = lane && passed;
  _held = passed ? nil : [lane copy];
}
- (void)clear {
  _held = nil;
  _waiting = NO;
}
- (BOOL)showsLane:(NSString *)lane atMeters:(SInt32)meters {
  if (_waiting) {
    _waiting = NO;
    _held = [lane copy];
  }
  if (![lane isEqualToString:_held]) return YES;
  if (meters > kFarLaneMeters) return NO;
  _held = nil;
  return YES;
}
@end

// SDK는 추천이 없으면 갈 칸을 흰색으로 그려, 추천이 있을 때의 '갈 수 있지만 추천은 아닌 칸'과 같아 보인다.
// 공개 속성만 덮어 추천색으로 그리게 한다. 노면 유도선 색이 있는 칸은 SDK가 그 색을 먼저 쓴다.
@interface MotoMapRecommendedLane : KNLane_LaneInfo
@property(nonatomic, strong) KNLane_LaneInfo *source;
@end
@implementation MotoMapRecommendedLane
- (SInt8)turnType { return self.source.turnType; }
- (SInt8)pocketType { return self.source.pocketType; }
- (SInt8)busType { return self.source.busType; }
- (SInt8)facilityType { return self.source.facilityType; }
- (SInt8)highlightType { return self.source.highlightType; }
- (SInt8)colorType { return self.source.colorType; }
- (SInt8)suggest { return 1; }
@end

NSArray<KNLane_LaneInfo *> *KNNaviRecommendedLanes(NSArray<KNLane_LaneInfo *> *lanes) {
  for (KNLane_LaneInfo *info in lanes) {
    if (![info isKindOfClass:KNLane_LaneInfo.class] || info.suggest > 0) return lanes;
  }
  // 갈 칸이 하나로 정해질 때만 추천색으로 그린다. 여러 칸이면 SDK의 흰색을 그대로 둔다.
  NSUInteger candidates = 0;
  for (KNLane_LaneInfo *info in lanes) candidates += info.highlightType > 0 && info.busType == 0;
  if (candidates != 1) return lanes;
  NSMutableArray<KNLane_LaneInfo *> *painted = [NSMutableArray new];
  for (KNLane_LaneInfo *info in lanes) {
    if (info.highlightType <= 0 || info.busType != 0) { [painted addObject:info]; continue; }
    MotoMapRecommendedLane *lane = [MotoMapRecommendedLane new];
    lane.source = info;
    [painted addObject:lane];
  }
  return painted;
}
