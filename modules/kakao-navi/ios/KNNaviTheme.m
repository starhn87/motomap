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

// KNRouteColors 가 색을 assign(unsafe_unretained) 으로 받는다. 매번 새 객체를
// 만들어 넘기면 오토릴리즈 풀이 비워진 뒤 지도가 그릴 때 이미 해제된 색을
// 건드려 죽는다 — 색을 캐시해 프로세스 수명 동안 살려 둔다.
static UIColor *Hex(uint32_t rgb) {
  static NSMutableDictionary<NSNumber *, UIColor *> *cache;
  static dispatch_once_t once;
  dispatch_once(&once, ^{ cache = [NSMutableDictionary dictionary]; });

  NSNumber *key = @(rgb);
  UIColor *cached = cache[key];
  if (cached) return cached;

  UIColor *color = [UIColor colorWithRed:((rgb >> 16) & 0xFF) / 255.0
                                   green:((rgb >> 8) & 0xFF) / 255.0
                                    blue:(rgb & 0xFF) / 255.0
                                   alpha:1];
  cache[key] = color;
  return color;
}

// 경로선 외곽선을 상단 배너와 같은 색으로. 밝은 경로선을 짙은 테두리가 감싸면
// 경로가 지도에서 떠오르고, 화면 위아래가 한 톤으로 묶인다.
//
// 안쪽 색(혼잡도)은 건드리지 않는다. 원활·서행·정체는 SDK 기본 교통색을
// 유지해 주행 중 경로선과 교통 막대를 같은 의미로 읽을 수 있게 한다.
//
// base 는 반드시 SDK 기본 테마여야 한다. 통째로 만들면 nonnull 인 alterRoute 가
// 비어 그리는 순간 죽는다(실증).
static KNMapRouteTheme *RouteTheme(KNMapRouteTheme *base, UIColor *stroke) {
  KNRouteColors *strokes = [KNRouteColors routeColors];
  strokes.normal = stroke;
  strokes.trafficJamModerate = stroke;
  strokes.trafficJamHeavy = stroke;
  strokes.trafficJamVeryHeavy = stroke;
  strokes.unknown = stroke;
  strokes.blocked = stroke;

  // KNMapRouteTheme 이 assign 으로 담는다 — 프로세스 수명 동안 붙잡아 둔다
  static NSMutableArray *keepAlive;
  static dispatch_once_t once;
  dispatch_once(&once, ^{ keepAlive = [NSMutableArray array]; });
  [keepAlive addObject:strokes];

  base.strokeColors = strokes;
  return base;
}

@implementation KNNaviTheme

+ (UIColor *)vehicleAccentForGPSValid:(BOOL)valid {
  return valid ? MotoGreen() : MotoGray();
}

+ (KNMapRouteTheme *)routeThemeDay {
  static KNMapRouteTheme *theme;
  static dispatch_once_t once;
  dispatch_once(&once, ^{ theme = RouteTheme([KNMapRouteTheme trafficDay], Hex(0x18181B)); });
  return theme;
}

+ (KNMapRouteTheme *)routeThemeNight {
  static KNMapRouteTheme *theme;
  static dispatch_once_t once;
  dispatch_once(&once, ^{ theme = RouteTheme([KNMapRouteTheme trafficNight], Hex(0x0A0A0A)); });
  return theme;
}

+ (KNMapRouteTheme *)driveThemeDay {
  static KNMapRouteTheme *theme;
  static dispatch_once_t once;
  dispatch_once(&once, ^{
    theme = RouteTheme([KNMapRouteTheme driveDay], Hex(0x18181B));
    theme.lineColors = [self routeThemeDay].lineColors;
  });
  return theme;
}

+ (KNMapRouteTheme *)driveThemeNight {
  static KNMapRouteTheme *theme;
  static dispatch_once_t once;
  dispatch_once(&once, ^{
    theme = RouteTheme([KNMapRouteTheme driveNight], Hex(0x0A0A0A));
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
