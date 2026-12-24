#import <UIKit/UIKit.h>

NS_ASSUME_NONNULL_BEGIN

// 안내가 끝난 뒤 회전 카드 자리에 띄우는 카드. 스스로 닫히거나 안내를 종료하지 않는다.
@interface KNNaviArrivalPrompt : UIView
@property(nonatomic, copy, nullable) void (^onRetry)(void);
@property(nonatomic, copy, nullable) void (^onClose)(void);
// distance(m)·time(초)은 실제로 기록한 값만 넘긴다. nil이거나 빈 항목은 줄을 만들지 않는다.
- (void)updateName:(nullable NSString *)name
           address:(nullable NSString *)address
          distance:(nullable NSNumber *)distance
              time:(nullable NSNumber *)time
           message:(nullable NSString *)message
        requesting:(BOOL)requesting;
- (CGFloat)heightForWidth:(CGFloat)width;
@end

NS_ASSUME_NONNULL_END
