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
  failures+=CheckAppearance();
  return failures;
}
