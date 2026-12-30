#import "KNNaviTrafficGate.h"
#import <math.h>
#import <objc/message.h>
#import <string.h>

static const double kTurnHoldMeters = 500;
static const double kTurnHoldSeconds = 30;
// 확인을 시작해 새 경로가 올 때까지의 여유. 조회와 경로 요청 두 번이 걸린다.
static const double kResponseSeconds = 10;
static const NSTimeInterval kCheckInterval = 300;
// 위치가 1초마다 오고 SDK는 설정을 메인 큐에서 뒤늦게 반영하므로 조금 먼저 본다.
static const NSTimeInterval kLeadTime = 5;

NSInteger KNNaviTrafficHoldMeters(NSInteger speed) {
  double perSecond = MAX(0, speed) / 3.6;
  return lround(MAX(kTurnHoldMeters, perSecond * kTurnHoldSeconds) + perSecond * kResponseSeconds);
}

// 공개 useAutoReroute는 값만 저장하고 예약된 확인을 멈추지 못한다(KNSDK 1.12.14 실측). 비공개 접근은 여기에만 둔다.
// 사용자가 이 이름만 쓰기로 승인했다(NAV-228).
static SEL TrafficSelector(void) { return NSSelectorFromString(@"setUseAutoRerouteFromSubclass:"); }

BOOL KNNaviCanHoldTrafficChecks(id guidance) {
  if (!guidance || ![guidance respondsToSelector:TrafficSelector()]) return NO;
  NSMethodSignature *signature = [guidance methodSignatureForSelector:TrafficSelector()];
  return signature.numberOfArguments == 3 && strcmp(signature.methodReturnType, @encode(void)) == 0 &&
      strcmp([signature getArgumentTypeAtIndex:2], @encode(BOOL)) == 0;
}

void KNNaviSetTrafficChecks(id guidance, BOOL enabled) {
  if (!KNNaviCanHoldTrafficChecks(guidance)) return;
  ((void (*)(id, SEL, BOOL))objc_msgSend)(guidance, TrafficSelector(), enabled);
}

// SDK는 교통을 주기적으로 확인하고, 갈림길 바로 앞에서도 경로를 바꾼다. 첫 확인은 5분 뒤이고 그다음은 서버가 정한다.
// 앱은 그 주기를 알 수 없고 껐다 켜면 5분이 처음부터 시작된다. 그래서 회전에 다가갈 때마다 끄지 않고, 마지막 확인에서
// 5분이 지난 뒤에만 회전까지의 거리를 본다.
@implementation KNNaviTrafficGate {
  NSTimeInterval _dueAt; // SDK가 다음에 확인할 수 있는 가장 이른 때. 확인하는 중이면 음수다
  BOOL _held;
}
- (instancetype)init {
  if ((self = [super init])) _dueAt = -1;
  return self;
}
- (BOOL)settledAt:(NSTimeInterval)now {
  BOOL resume = _held;
  _held = NO;
  _dueAt = now + kCheckInterval;
  return resume;
}
- (void)checking { _dueAt = -1; }
- (BOOL)waitsForResult { return _dueAt < 0; }
- (NSTimeInterval)watchInAt:(NSTimeInterval)now { return _dueAt < 0 ? -1 : MAX(0, _dueAt - kLeadTime - now); }
- (KNNaviTrafficChange)updateAt:(NSTimeInterval)now turnMeters:(NSInteger)turnMeters speed:(NSInteger)speed {
  if ([self watchInAt:now] != 0) return KNNaviTrafficKeep;
  BOOL hold = turnMeters < 0 || turnMeters <= KNNaviTrafficHoldMeters(speed);
  if (hold == _held) return KNNaviTrafficKeep;
  if (hold) {
    _held = YES;
    return KNNaviTrafficHold;
  }
  [self settledAt:now];
  return KNNaviTrafficResume;
}
@end
