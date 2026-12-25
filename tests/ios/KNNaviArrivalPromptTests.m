#import "KNNaviArrivalPrompt.h"

@interface KNNaviViewController : UIViewController
- (void)pauseForInactive;
- (void)finish;
- (void)showArrivalUIWithMessage:(NSString *)message;
@end
@interface ArrivalUIControllerProbe : KNNaviViewController @end
@implementation ArrivalUIControllerProbe
- (void)viewDidLoad { self.view.backgroundColor = UIColor.systemBackgroundColor; }
- (void)viewDidAppear:(BOOL)animated {}
- (void)viewWillDisappear:(BOOL)animated {}
@end

static UIView *CardPart(UIView *view, NSString *identifier) {
  if ([view.accessibilityIdentifier isEqualToString:identifier]) return view;
  for (UIView *child in view.subviews) {
    UIView *found = CardPart(child, identifier);
    if (found) return found;
  }
  return nil;
}

// 실제 안내 화면에 카드를 올려 자리와 터치 범위를 보고, 종료하면 화면까지 함께 사라지는지 확인한다.
void RunKNNaviArrivalPresentationTests(UIWindow *window, void (^completion)(int)) {
  ArrivalUIControllerProbe *guide = [ArrivalUIControllerProbe new];
  guide.modalPresentationStyle = UIModalPresentationFullScreen;
  [window.rootViewController presentViewController:guide animated:NO completion:^{
    __block int failures = 0;
    [guide showArrivalUIWithMessage:@""];
    [guide.view layoutIfNeeded];
    UIView *card = CardPart(guide.view, @"arrival-card");
    CGRect safe = UIEdgeInsetsInsetRect(guide.view.bounds, guide.view.safeAreaInsets);
    if (!card || card.hidden || guide.presentedViewController) { NSLog(@"FAIL arrival card missing or modal"); failures++; }
    if (!CGRectContainsRect(safe, card.frame) || CGRectGetHeight(card.frame) > CGRectGetHeight(safe) / 2) {
      NSLog(@"FAIL arrival card covers the map %@", NSStringFromCGRect(card.frame)); failures++;
    }
    UIView *outside = [guide.view hitTest:CGPointMake(CGRectGetMidX(safe), CGRectGetMaxY(card.frame) + 60) withEvent:nil];
    if (!outside || [outside isDescendantOfView:card]) { NSLog(@"FAIL arrival card blocks the map below"); failures++; }
    UIGraphicsImageRenderer *renderer = [[UIGraphicsImageRenderer alloc] initWithSize:window.bounds.size];
    UIImage *image = [renderer imageWithActions:^(UIGraphicsImageRendererContext *context) {
      [window drawViewHierarchyInRect:window.bounds afterScreenUpdates:YES];
    }];
    NSString *path = [NSSearchPathForDirectoriesInDomains(NSDocumentDirectory, NSUserDomainMask, YES).firstObject
        stringByAppendingPathComponent:@"arrival-prompt.png"];
    [UIImagePNGRepresentation(image) writeToFile:path atomically:YES];
    [guide pauseForInactive];
    if (!CardPart(guide.view, @"arrival-card")) { NSLog(@"FAIL inactive app dropped the arrival card"); failures++; }
    [guide finish]; [guide finish]; // 하단 '안내 종료'가 쓰는 종료 경로
    dispatch_after(dispatch_time(DISPATCH_TIME_NOW, (int64_t)(1.2 * NSEC_PER_SEC)), dispatch_get_main_queue(), ^{
      if (window.rootViewController.presentedViewController || card.superview) {
        NSLog(@"FAIL ending after arrival left the guide or card"); failures++;
      }
      completion(failures);
    });
  }];
}

int RunKNNaviArrivalPromptTests(void) {
  int failures = 0;
  __block NSUInteger retries = 0, closes = 0;
  KNNaviArrivalPrompt *card = [KNNaviArrivalPrompt new];
  card.onRetry = ^{ retries++; };
  card.onClose = ^{ closes++; };
  UILabel *title = (UILabel *)CardPart(card, @"arrival-title"), *message = (UILabel *)CardPart(card, @"arrival-message");
  UIButton *retry = (UIButton *)CardPart(card, @"arrival-retry");
  UILabel *address = (UILabel *)CardPart(card, @"arrival-address"), *driven = (UILabel *)CardPart(card, @"arrival-driven");
  void (^update)(NSString *, NSString *, BOOL) = ^(NSString *name, NSString *notice, BOOL requesting) {
    [card updateName:name address:nil distance:nil time:nil message:notice requesting:requesting];
  };
  UIButton *close = (UIButton *)CardPart(card, @"arrival-close");

  // 기록이 없는 항목은 줄째 숨긴다.
  update(@"  ", @"", NO);
  if (![title.text isEqualToString:@"목적지"] || !message.hidden || !address.hidden || !driven.hidden) {
    NSLog(@"FAIL arrival card fallback name or empty rows"); failures++;
  }
  if (CardPart(card, @"arrival-end")) { NSLog(@"FAIL arrival card kept an end button"); failures++; }
  CGFloat shortHeight = [card heightForWidth:366];
  card.frame = CGRectMake(0, 0, 366, shortHeight); [card layoutIfNeeded];
  if (fabs(CGRectGetHeight(retry.bounds) - 44) > .5 || CGRectGetHeight(retry.titleLabel.bounds) > 44 || CGRectGetWidth(close.bounds) < 44 || CGRectGetHeight(close.bounds) < 44) {
    NSLog(@"FAIL arrival card touch targets"); failures++;
  }
  update([@"" stringByPaddingToLength:120 withString:@"아주 긴 목적지 이름 " startingAtIndex:0], nil, NO);
  CGFloat longHeight = [card heightForWidth:366];
  if (longHeight <= shortHeight || longHeight > shortHeight + 60) {
    NSLog(@"FAIL long destination name height %g -> %g", shortHeight, longHeight); failures++;
  }
  [card updateName:@"도착 카페" address:@"서울 서초구 서초동 1" distance:@12340 time:@3900 message:nil requesting:NO];
  if (address.hidden || ![address.text isEqualToString:@"서울 서초구 서초동 1"] || driven.hidden ||
      ![driven.accessibilityLabel isEqualToString:@"주행 거리 12.3km 주행 시간 1시간 5분"]) {
    NSLog(@"FAIL arrival card recorded drive %@", driven.accessibilityLabel); failures++;
  }
  [card updateName:@"도착 카페" address:@"도착 카페" distance:@0 time:@20 message:nil requesting:NO];
  if (!address.hidden || ![driven.accessibilityLabel isEqualToString:@"주행 거리 0m 주행 시간 1분"]) {
    NSLog(@"FAIL arrival card short drive %@", driven.accessibilityLabel); failures++;
  }
  // 가장 좁은 화면(320pt)에서도 주행 거리가 잘리지 않아야 한다.
  NSDictionary<NSNumber *, NSString *> *distances = @{@50:@"50m", @950:@"950m", @1200:@"1.2km", @12500:@"12.5km", @123400:@"123.4km"};
  for (NSNumber *meters in distances) {
    [card updateName:@"도착 카페" address:nil distance:meters time:@45240 message:nil requesting:NO];
    card.frame = CGRectMake(0, 0, 296, [card heightForWidth:296]);
    [card layoutIfNeeded];
    CGFloat needed = [driven.attributedText boundingRectWithSize:CGSizeMake(CGRectGetWidth(driven.bounds), CGFLOAT_MAX)
        options:NSStringDrawingUsesLineFragmentOrigin context:nil].size.height;
    NSLog(@"ARRIVAL_DISTANCE %@ width=%g/%g height=%g/%g", distances[meters], driven.attributedText.size.width,
        CGRectGetWidth(driven.bounds), needed, CGRectGetHeight(driven.bounds));
    if (![driven.attributedText.string containsString:distances[meters]] || needed > CGRectGetHeight(driven.bounds) + 1) {
      NSLog(@"FAIL arrival card clips the driven distance %@", distances[meters]); failures++;
    }
  }
  update(@"도착 카페", @"경로를 찾고 있어요", YES);
  if (message.hidden || retry.enabled || !close.enabled) { NSLog(@"FAIL retry stayed enabled while requesting"); failures++; }
  update(@"도착 카페", @"현재 위치를 확인할 수 없어요", NO);
  if (!retry.enabled) { NSLog(@"FAIL retry stayed blocked after a failure"); failures++; }
  if (retries || closes) { NSLog(@"FAIL arrival card acted without a tap"); failures++; }
  [retry sendActionsForControlEvents:UIControlEventTouchUpInside];
  [close sendActionsForControlEvents:UIControlEventTouchUpInside];
  if (retries != 1 || closes != 1) { NSLog(@"FAIL arrival card callbacks"); failures++; }
  return failures;
}
