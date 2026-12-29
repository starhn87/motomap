#import <UIKit/UIKit.h>
#import <KNSDK/KNSDK.h>
#import <KNSDK/KNNaviView.h>
#import "KNSDKBridge.h"

@interface KNNaviViewController : UIViewController
@property(nonatomic, strong) KNNaviView *naviView;
- (void)finish;
@end
// 화면 구성, 종료, 배치는 실제 코드와 실제 SDK 뷰를 쓰고 화면을 닫는 전환만 막는다.
@interface FinishRotationControllerProbe : KNNaviViewController @end
@implementation FinishRotationControllerProbe
- (void)viewDidAppear:(BOOL)animated {}
- (void)viewWillDisappear:(BOOL)animated {}
- (void)dismissViewControllerAnimated:(BOOL)animated completion:(void (^)(void))completion { if (completion) completion(); }
@end

static NSString *LayoutInSize(UIViewController *controller, CGSize size) {
  controller.view.frame = (CGRect){CGPointZero, size};
  @try {
    [controller viewDidLayoutSubviews];
    [controller.view layoutIfNeeded];
  } @catch (NSException *exception) { return exception.reason; }
  return nil;
}

// RIDEMAP-1F: 가로에서 안내를 끝내면 SDK가 회전 카드를 떼고, 화면이 닫히는 동안 세로 배치가 한 번 더 온다.
int RunKNNaviFinishRotationTests(void) {
  int failures = 0;
  CGSize portrait = CGSizeMake(393, 852), landscape = CGSizeMake(852, 393);
  BOOL allowed = [KNSDKBridge isLocationUseAllowed];
  [KNSDKBridge setLocationUseAllowed:YES];
  FinishRotationControllerProbe *controller = [FinishRotationControllerProbe new];
  [controller loadViewIfNeeded];
  UIView *banner = controller.naviView.curDirView;
  UIButton *button = [controller valueForKey:@"endButton"];
  if (!banner.superview || !button) { NSLog(@"FAIL guide view did not load"); [controller finish]; return 1; }

  // 안내 중에는 세로로 돌아올 때마다 종료 버튼이 회전 카드 아래에 있어야 한다.
  for (int turn = 0; turn < 2; turn++) {
    if (LayoutInSize(controller, landscape) || ![[controller valueForKey:@"landscapeEndButtonTop"] isActive]) {
      NSLog(@"FAIL end button landscape layout"); failures++;
    }
    if (LayoutInSize(controller, portrait) || ![[controller valueForKey:@"portraitEndButtonTop"] isActive] ||
        fabs(CGRectGetMinY(button.frame) - CGRectGetMaxY([banner convertRect:banner.bounds toView:controller.view]) - 8) > 0.5) {
      NSLog(@"FAIL end button left the turn card %@", NSStringFromCGRect(button.frame)); failures++;
    }
  }

  LayoutInSize(controller, landscape);
  [controller finish];
  if (banner.superview) { NSLog(@"FAIL SDK kept the turn card after release; review RIDEMAP-1F"); failures++; }
  NSString *crash = LayoutInSize(controller, portrait);
  if (crash) { NSLog(@"FAIL rotation after ending guidance: %@", crash); failures++; }
  [KNSDKBridge setLocationUseAllowed:allowed];
  return failures;
}
