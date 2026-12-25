#import "KNNaviTheme.h"

#import <KNSDK/KNMapRouteThemeDef.h>

// 모토맵 경로선과 같은 초록(constants/Colors.ts 의 semantic.success).
static UIColor *MotoGreen(void) {
  return [UIColor colorWithRed:0x22 / 255.0 green:0xC5 / 255.0 blue:0x5E / 255.0 alpha:1];
}

// 신호가 끊겼을 때 쓰는 회색(지나간 경로와 같은 톤).
static UIColor *MotoGray(void) {
  return [UIColor colorWithRed:0xA1 / 255.0 green:0xA1 / 255.0 blue:0xAA / 255.0 alpha:1];
}

static const CGFloat kSize = 56;    // 네이버 지도 자차 수준 — 헬멧 쓴 시야에서도 잘 보이게(실주행 피드백, 60은 과했음)
static const CGFloat kRingWidth = 4;
static const float kRouteLineExtraWidth = 1; // 현재 경로만 SDK 기본 굵기보다 굵게(pt). 대안 경로는 그대로 둔다

@implementation KNNaviTheme

+ (UIColor *)currentTurnColorForNight:(BOOL)night {
  CGFloat gray = (night ? 0x1A : 0x24) / 255.0;
  return [UIColor colorWithRed:gray green:gray blue:gray + 8 / 255.0 alpha:1];
}

+ (UIColor *)nextTurnColorForNight:(BOOL)night {
  CGFloat gray = (night ? 0x33 : 0x3B) / 255.0;
  return [UIColor colorWithRed:gray green:gray blue:gray + 8 / 255.0 alpha:1];
}

+ (UIColor *)vehicleAccentForGPSValid:(BOOL)valid {
  return valid ? MotoGreen() : MotoGray();
}

+ (KNMapRouteTheme *)routeThemeDay {
  static KNMapRouteTheme *theme;
  static dispatch_once_t once;
  dispatch_once(&once, ^{
    theme = [KNMapRouteTheme trafficDay];
    theme.strokeWidth = 0;
    theme.lineWidth += kRouteLineExtraWidth;
    theme.alterRoute.strokeWidth = 0;
  });
  return theme;
}

+ (KNMapRouteTheme *)routeThemeNight {
  static KNMapRouteTheme *theme;
  static dispatch_once_t once;
  dispatch_once(&once, ^{
    theme = [KNMapRouteTheme trafficNight];
    theme.strokeWidth = 0;
    theme.lineWidth += kRouteLineExtraWidth;
    theme.alterRoute.strokeWidth = 0;
  });
  return theme;
}

+ (KNMapRouteTheme *)driveThemeDay {
  static KNMapRouteTheme *theme;
  static dispatch_once_t once;
  dispatch_once(&once, ^{
    theme = [KNMapRouteTheme driveDay];
    theme.strokeWidth = 0;
    theme.lineWidth += kRouteLineExtraWidth;
    theme.alterRoute.strokeWidth = 0;
    theme.lineColors = [self routeThemeDay].lineColors;
  });
  return theme;
}

+ (KNMapRouteTheme *)driveThemeNight {
  static KNMapRouteTheme *theme;
  static dispatch_once_t once;
  dispatch_once(&once, ^{
    theme = [KNMapRouteTheme driveNight];
    theme.strokeWidth = 0;
    theme.lineWidth += kRouteLineExtraWidth;
    theme.alterRoute.strokeWidth = 0;
    theme.lineColors = [self routeThemeNight].lineColors;
  });
  return theme;
}

+ (UIBezierPath *)vehicleArrowAtCenter:(CGPoint)center diameter:(CGFloat)diameter {
  CGFloat size = diameter * kSize / (kSize - 2);
  CGFloat h = size * 0.30;
  CGFloat w = size * 0.26;
  UIBezierPath *arrow = [UIBezierPath bezierPath];
  [arrow moveToPoint:CGPointMake(center.x, center.y - h * 0.75)];
  [arrow addLineToPoint:CGPointMake(center.x + w, center.y + h * 0.65)];
  [arrow addLineToPoint:CGPointMake(center.x, center.y + h * 0.25)];
  [arrow addLineToPoint:CGPointMake(center.x - w, center.y + h * 0.65)];
  [arrow closePath];
  return arrow;
}

// 원 안에 위쪽을 향한 화살촉. 방향 회전은 SDK 가 처리한다.
+ (UIImage *)carImageWithAccent:(UIColor *)accent fill:(UIColor *)fill {
  CGRect bounds = CGRectMake(0, 0, kSize, kSize);
  UIGraphicsImageRenderer *renderer =
      [[UIGraphicsImageRenderer alloc] initWithSize:bounds.size];

  return [renderer imageWithActions:^(UIGraphicsImageRendererContext *_Nonnull ctx) {
    CGRect ring = CGRectInset(bounds, kRingWidth / 2 + 1, kRingWidth / 2 + 1);
    UIBezierPath *circle = [UIBezierPath bezierPathWithOvalInRect:ring];

    [fill setFill];
    [circle fill];
    [accent setStroke];
    circle.lineWidth = kRingWidth;
    [circle stroke];

    CGPoint center = CGPointMake(CGRectGetMidX(bounds), CGRectGetMidY(bounds));
    [accent setFill];
    [[self vehicleArrowAtCenter:center diameter:kSize - 2] fill];
  }];
}

+ (NSArray<UIImage *> *)carImages {
  // 안내 상태 전환마다 같은 네 장을 다시 생성하면 불필요하게 비트맵을 만든다.
  // SDK 가 배열을 보관하므로 프로세스 수명 동안 한 번 생성해 재사용한다.
  static NSArray<UIImage *> *images;
  static dispatch_once_t once;
  dispatch_once(&once, ^{
    UIColor *day = UIColor.whiteColor;
    UIColor *night =
        [UIColor colorWithRed:0x18 / 255.0 green:0x18 / 255.0 blue:0x1B / 255.0 alpha:1];
    UIColor *received = [self vehicleAccentForGPSValid:YES];
    UIColor *waiting = [self vehicleAccentForGPSValid:NO];
    images = @[
      [self carImageWithAccent:received fill:day],
      [self carImageWithAccent:received fill:night],
      [self carImageWithAccent:waiting fill:day],
      [self carImageWithAccent:waiting fill:night],
    ];
  });
  return images;
}

+ (CGPoint)carAnchor {
  return CGPointMake(0.5, 0.5);
}

@end
