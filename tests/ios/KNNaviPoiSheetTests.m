#import <UIKit/UIKit.h>
#import "KNNaviHazardSheet.h"

static BOOL HasLabel(UIView *view,NSString *text) {
  if ([view isKindOfClass:UILabel.class] && [((UILabel *)view).text isEqual:text]) return YES;
  for (UIView *child in view.subviews) if (HasLabel(child,text)) return YES;
  return NO;
}
static UIView *SheetIn(UIView *view) {
  for (UIView *child in view.subviews) if (child.accessibilityViewIsModal) return child;
  return nil;
}
static BOOL HasAnimation(CALayer *layer,NSString *prefix) {
  for (NSString *key in layer.animationKeys) if ([key hasPrefix:prefix]) return YES;
  return NO;
}
// 화면에 붙기 전에는 보이지 않고, 아래에서 올라오며, 가격 줄이 붙어도 높이가 한 번에 바뀌지 않는다.
static int CheckAppearance(void) {
  int failures=0;
  BOOL reduced=UIAccessibilityIsReduceMotionEnabled();
  UIWindow *window=[[UIWindow alloc] initWithFrame:CGRectMake(0,0,402,874)];
  for (UIScene *scene in UIApplication.sharedApplication.connectedScenes) if ([scene isKindOfClass:UIWindowScene.class]) window.windowScene=(UIWindowScene *)scene;
  window.hidden=NO;
  KNNaviHazardSheet *(^make)(void)=^{ return [[KNNaviHazardSheet alloc] initWithTitle:@"주유소" detail:@"" options:@[@{@"key":@"goal",@"label":@"목적지로 설정"}] completion:^(NSInteger picked) {}]; };
  KNNaviHazardSheet *poi=make();
  poi.view.frame=window.bounds; [window addSubview:poi.view];
  [poi beginAppearanceTransition:YES animated:NO];
  [poi.view layoutIfNeeded]; [poi.view layoutIfNeeded];
  UIView *sheet=SheetIn(poi.view);
  if (!sheet || !sheet.hidden) { NSLog(@"FAIL POI sheet visible before it appears"); failures++; }
  [poi endAppearanceTransition];
  if (sheet.hidden || !CGAffineTransformIsIdentity(sheet.transform) || (!reduced && !HasAnimation(sheet.layer,@"transform"))) { NSLog(@"FAIL POI sheet does not slide in"); failures++; }
  CGFloat before=CGRectGetHeight(sheet.bounds);
  [CATransaction flush];
  [poi updateTitle:nil detail:@"휘발유 1,699원"];
  if (CGRectGetHeight(sheet.bounds)<=before || fabs(CGRectGetMaxY(sheet.frame)-874)>1) { NSLog(@"FAIL POI sheet height for detail %.1f -> %.1f",before,CGRectGetHeight(sheet.bounds)); failures++; }
  if (!reduced && !HasAnimation(sheet.layer,@"bounds")) { NSLog(@"FAIL POI sheet height jumps"); failures++; }
  [poi.view removeFromSuperview];
  // 나타나기 전에 닫으면 뒤늦게 올라오지 않는다.
  KNNaviHazardSheet *ended=make(); ended.view.frame=window.bounds; [window addSubview:ended.view];
  [ended beginAppearanceTransition:YES animated:NO];
  [ended cancelForNavigationEnd:^{}]; [ended endAppearanceTransition];
  if (!SheetIn(ended.view).hidden) { NSLog(@"FAIL closed POI sheet appears"); failures++; }
  [ended.view removeFromSuperview]; window.hidden=YES;
  return failures;
}
static UIButton *ButtonNamed(UIView *view,NSString *identifier) {
  if ([view isKindOfClass:UIButton.class] && [view.accessibilityIdentifier isEqual:identifier]) return (UIButton *)view;
  for (UIView *child in view.subviews) { UIButton *found=ButtonNamed(child,identifier); if (found) return found; }
  return nil;
}
// 경유지 삭제는 아이콘과 글자가 한 줄이고 취소와 글꼴, 높이가 같다. 큰 글자에서는 잘리지 않고 늘어난다. 장소 시트는 그대로 두 줄이다.
static int CheckInlineOption(void) {
  int failures=0;
  UIWindow *window=[[UIWindow alloc] initWithFrame:CGRectMake(0,0,402,874)];
  for (UIScene *scene in UIApplication.sharedApplication.connectedScenes) if ([scene isKindOfClass:UIWindowScene.class]) window.windowScene=(UIWindowScene *)scene;
  window.hidden=NO;
  for (UIContentSizeCategory category in @[UIContentSizeCategoryLarge,UIContentSizeCategoryAccessibilityExtraExtraExtraLarge]) {
    if (@available(iOS 17.0,*)) window.traitOverrides.preferredContentSizeCategory=category;
    CGFloat heights[2]={0,0};
    for (int inlined=0;inlined<2;inlined++) {
      NSDictionary *option=inlined ? @{@"key":@"remove-via",@"label":@"경유지 삭제",@"symbol":@"trash",@"layout":@"inline"} : @{@"key":@"goal",@"label":@"목적지로 설정",@"symbol":@"motomap.destination"};
      KNNaviHazardSheet *sheet=[[KNNaviHazardSheet alloc] initWithTitle:@"경유지 1" detail:@"대전 서구" options:@[option] completion:^(NSInteger picked) {}];
      sheet.view.frame=window.bounds; [window addSubview:sheet.view]; [sheet.view layoutIfNeeded]; [sheet.view layoutIfNeeded];
      UIButton *button=ButtonNamed(sheet.view,[@"hazard-type-" stringByAppendingString:option[@"key"]]), *cancel=ButtonNamed(sheet.view,@"hazard-cancel");
      CGRect icon=[button.imageView convertRect:button.imageView.bounds toView:button], text=[button.titleLabel convertRect:button.titleLabel.bounds toView:button];
      heights[inlined]=CGRectGetHeight(button.bounds);
      BOOL sideBySide=CGRectGetMaxX(icon)<=CGRectGetMinX(text)+0.5 && fabs(CGRectGetMidY(icon)-CGRectGetMidY(text))<=MAX(1.5,CGRectGetHeight(button.bounds)*0.03);
      if (inlined && ![button.titleLabel.font isEqual:cancel.titleLabel.font]) { NSLog(@"FAIL inline option font %@ %@",button.titleLabel.font,cancel.titleLabel.font); failures++; }
      if (sideBySide!=(inlined==1)) { NSLog(@"FAIL option icon layout"); failures++; }
      if (inlined && (fabs(CGRectGetHeight(button.bounds)-CGRectGetHeight(cancel.bounds))>1.5 || CGRectGetMinY(text)<0 || CGRectGetMaxY(text)>CGRectGetHeight(button.bounds)+0.5)) { NSLog(@"FAIL inline option height"); failures++; }
      [sheet.view removeFromSuperview];
    }
    if (heights[1]>=heights[0]) { NSLog(@"FAIL inline option is not shorter"); failures++; }
  }
  window.hidden=YES;
  return failures;
}
// 기본 POI 탭 시트: 제목·경로 선택과 늦게 도착한 주유소 가격 설명 줄(NAV-059).
int RunKNNaviPoiSheetTests(void) {
  int failures=0;
  KNNaviHazardSheet *poi=[[KNNaviHazardSheet alloc] initWithTitle:@"지도 테스트 장소" detail:@"" options:@[@{@"key":@"goal",@"label":@"목적지로 설정",@"symbol":@"motomap.destination"},@{@"key":@"via",@"label":@"경유지로 추가",@"symbol":@"plus.circle"}] completion:^(NSInteger picked) {}];
  [poi loadViewIfNeeded];
  if (!HasLabel(poi.view,@"지도 테스트 장소") || !HasLabel(poi.view,@"목적지로 설정") || !HasLabel(poi.view,@"경유지로 추가") || poi.modalPresentationStyle!=UIModalPresentationOverFullScreen) { NSLog(@"FAIL app-owned POI sheet title/actions"); failures++; }
  [poi updateTitle:@"GS칼텍스 삼성주유소" detail:@"휘발유 1,699원 · 고급휘발유 1,950원"];
  if (!HasLabel(poi.view,@"GS칼텍스 삼성주유소") || !HasLabel(poi.view,@"휘발유 1,699원 · 고급휘발유 1,950원")) { NSLog(@"FAIL POI sheet title/detail update"); failures++; }
  [poi updateTitle:nil detail:@"휘발유 1,700원"];
  if (!HasLabel(poi.view,@"GS칼텍스 삼성주유소")) { NSLog(@"FAIL POI sheet kept title on detail-only update"); failures++; }
  // 경유지 핀 시트: 선택지는 삭제 하나이고 안내 문구를 붙이지 않는다(NAV-214).
  KNNaviHazardSheet *via=[[KNNaviHazardSheet alloc] initWithTitle:@"경유지 1" detail:@"" options:@[@{@"key":@"remove-via",@"label":@"경유지 삭제",@"symbol":@"trash",@"layout":@"inline"}] completion:^(NSInteger picked) {}];
  [via loadViewIfNeeded];
  if (!HasLabel(via.view,@"경유지 1") || !HasLabel(via.view,@"경유지 삭제") || HasLabel(via.view,@"목적지로 설정")) { NSLog(@"FAIL waypoint sheet"); failures++; }
  failures+=CheckInlineOption();
  failures+=CheckAppearance();
  return failures;
}
