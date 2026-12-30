#import <UIKit/UIKit.h>
#import <KNSDK/KNSDK.h>
#import <KNSDK/KNNaviView.h>
#import <KNSDK/KNImageDirection.h>
#import <KNSDK/KNMapView.h>
#import <KNSDK/KNMapUserLocation.h>
#import <objc/message.h>
#import <objc/runtime.h>
#import "KNNaviTheme.h"
#import "KNSDKBridge.h"
#import "KNNaviTrafficBar.h"
#import "KNNaviBottomPanel.h"
#import "KNNaviRouteView.h"
@interface KNNaviRouteView (TrafficRenderMapState)
- (CGRect)visibleRoadSignFrame;
- (void)naviMapView:(KNNaviMapView *)mapView mapState:(MapState)state;
- (void)layoutJunctionImage;
- (CGRect)landscapeJunctionArtwork:(CGRect)natural close:(CGRect)close vehicle:(CGRect)vehicle;
@end
@interface UIView (TrafficRenderSpeed)
- (void)setCurGPSData:(KNGPSData *)gps;
@end
@interface ProbeSpeedGPS : KNGPSData
@property(nonatomic) BOOL probeValid;
@property(nonatomic) SInt32 probeSpeed;
@property(nonatomic, strong) NSDate *probeTimestamp;
@end
@implementation ProbeSpeedGPS
- (BOOL)valid { return self.probeValid; }
- (SInt32)speed { return self.probeValid ? self.probeSpeed : 0; }
- (NSDate *)timestamp { return self.probeTimestamp; }
@end
@interface KNNaviViewController : UIViewController
- (void)guidance:(KNGuidance *)guidance didUpdateLocation:(KNGuide_Location *)guide;
- (void)refreshTrafficBar;
@end
@interface StationaryTrafficController : KNNaviViewController
@property(nonatomic) NSUInteger locationCallbacks;
@property(nonatomic) BOOL firstCallbackHadBar;
@end
@implementation StationaryTrafficController
- (void)guidance:(KNGuidance *)guidance didUpdateLocation:(KNGuide_Location *)guide {
 if(!self.locationCallbacks)self.firstCallbackHadBar=[self valueForKey:@"trafficBar"]!=nil;
 self.locationCallbacks++;
 [super guidance:guidance didUpdateLocation:guide];
}
- (BOOL)guidance:(KNGuidance *)guidance shouldPlayVoiceGuide:(KNGuide_Voice *)voice replaceSndData:(NSData **)data { return NO; }
@end
// SDK가 두 이미지를 실제로 선택하는지 검사하는 전용 입력. 실제 GPS 수신을 흉내 내지는 않는다.
static BOOL CheckVehicleGPSColors(KNNaviViewController *host, KNNaviTrafficBar *bar) {
 KNNaviView *naviView=[host valueForKey:@"naviView"];
 KNNaviMapView *map=naviView.mapView;
 KNMapView *inner=[host valueForKey:@"poiListenerMap"];
 SEL setGPS=NSSelectorFromString(@"GpsValid:");
 NSMethodSignature *signature=[map methodSignatureForSelector:setGPS];
 if (!inner || !signature || signature.numberOfArguments != 3 ||
     strcmp(signature.methodReturnType, @encode(void)) != 0 ||
     strcmp([signature getArgumentTypeAtIndex:2], @encode(BOOL)) != 0) return NO;
 void (*setValid)(id, SEL, BOOL)=(void (*)(id, SEL, BOOL))[map methodForSelector:setGPS];
 NSArray<UIImage *> *images=[KNNaviTheme carImages];
 UIImage *initialIcon=inner.userLocation.icon;
 BOOL initialValid=initialIcon==images[0] || initialIcon==images[1];
 if (!initialValid && initialIcon!=images[2] && initialIcon!=images[3]) return NO;

 BOOL matches=YES;
 for (NSNumber *sample in @[@YES, @NO, @YES]) {
  BOOL valid=sample.boolValue;
  setValid(map, setGPS, valid);
  [host refreshTrafficBar];
  NSUInteger index=valid ? 0 : 2;
  UIImage *icon=inner.userLocation.icon;
  matches=matches && (icon==images[index] || icon==images[index+1]) && bar.vehicleGPSValid==valid;
 }
 setValid(map, setGPS, initialValid);
 [host refreshTrafficBar];
 return matches;
}

@interface UIView (SDKLaneFixture)
- (UIImage *)drawLanes:(NSArray<KNLane_LaneInfo *> *)lanes type:(NSInteger)type nightMode:(BOOL)night;
@end
@interface KNHipassInfo (SDKHipassFixture)
- (instancetype)initWithRgIdx:(SInt32)index location:(KNLocation *)location
                      gateInfo:(NSArray<NSNumber *> *)gateInfo gateImg:(UIImage *)gateImg;
@end
typedef UIImage *(*SDKLaneFixtureDraw)(UIView *, SEL, NSArray<KNLane_LaneInfo *> *, NSUInteger, BOOL);
static SDKLaneFixtureDraw OriginalSDKLaneDraw;

static NSInteger LaneBottom(UIImage *image, CGFloat fraction) {
  CGImageRef bitmap = image.CGImage;
  if (!bitmap) return -1;
  size_t height = CGImageGetHeight(bitmap);
  size_t column = (size_t)(CGImageGetWidth(bitmap) * fraction);
  CGImageRef strip = CGImageCreateWithImageInRect(bitmap, CGRectMake(column, 0, 1, height));
  if (!strip) return -1;
  CGColorSpaceRef colors = CGColorSpaceCreateDeviceRGB();
  CGContextRef pixels = CGBitmapContextCreate(NULL, 1, height, 8, 4, colors,
      kCGBitmapByteOrder32Big | (CGBitmapInfo)kCGImageAlphaPremultipliedLast);
  CGColorSpaceRelease(colors);
  CGContextDrawImage(pixels, CGRectMake(0, 0, 1, height), strip);
  const uint8_t *rgba = CGBitmapContextGetData(pixels);
  NSInteger edge = (NSInteger)height - 1;
  while (edge >= 0 && rgba[edge * 4 + 3] < 128) edge--;
  CGContextRelease(pixels);
  CGImageRelease(strip);
  return edge;
}

static CGRect LaneInkBounds(UIImage *image, BOOL highlighted) {
  CGImageRef bitmap = image.CGImage;
  if (!bitmap) return CGRectNull;
  size_t width = CGImageGetWidth(bitmap), height = CGImageGetHeight(bitmap);
  CGColorSpaceRef colors = CGColorSpaceCreateDeviceRGB();
  CGContextRef pixels = CGBitmapContextCreate(NULL, width, height, 8, width * 4, colors,
      kCGBitmapByteOrder32Big | (CGBitmapInfo)kCGImageAlphaPremultipliedLast);
  CGColorSpaceRelease(colors);
  if (!pixels) return CGRectNull;
  CGContextDrawImage(pixels, CGRectMake(0, 0, width, height), bitmap);
  const uint8_t *rgba = CGBitmapContextGetData(pixels);
  size_t left = width, top = height, right = 0, bottom = 0;
  for (size_t y = 0; y < height; y++) {
    for (size_t x = 0; x < width; x++) {
      const uint8_t *pixel = rgba + (y * width + x) * 4;
      if (highlighted ? MAX(pixel[0], MAX(pixel[1], pixel[2])) < 150 : pixel[2] <= pixel[0] + 128) continue;
      left = MIN(left, x);
      top = MIN(top, y);
      right = MAX(right, x);
      bottom = MAX(bottom, y);
    }
  }
  CGContextRelease(pixels);
  return left > right ? CGRectNull : CGRectMake(left, top, right - left + 1, bottom - top + 1);
}

// SDK가 직접 배치하는 일반 차선과 포켓 차선의 이미지 높이를 번갈아 입력한다.
static BOOL CheckCompactLane(KNNaviRouteView *routeView, CGFloat footerTop, NSMutableArray *mixedChecks,
                             NSMutableArray *artworkChecks) {
  Ivar containerField = class_getInstanceVariable(routeView.class, "laneView");
  UIView *lane = containerField ? object_getIvar(routeView, containerField) : nil;
  Ivar imageField = class_getInstanceVariable(lane.class, "laneView");
  Ivar bitmapField = class_getInstanceVariable(lane.class, "laneImg");
  Ivar widthField = class_getInstanceVariable(lane.class, "laneBgWidth");
  if (!imageField || !bitmapField || !widthField || lane.superview != routeView || footerTop <= 0) return NO;
  UIImageView *laneImage = object_getIvar(lane, imageField);
  UIImage *original = object_getIvar(lane, bitmapField);
  UIImage *originalImage = laneImage.image;
  NSNumber *originalWidth = [lane valueForKey:@"laneBgWidth"];
  BOOL matches = YES;
  for (NSArray<NSNumber *> *dimensions in @[@[@46, @0, @0], @[@46, @8, @8], @[@46, @3, @13],
                                            @[@46, @13, @3], @[@38, @4, @4], @[@46, @0, @0], @[@46, @8, @8, @950]]) {
    CGSize size = CGSizeMake(dimensions.count == 4 ? dimensions[3].doubleValue : 240, dimensions[0].doubleValue);
    [lane setValue:@(size.width) forKey:@"laneBgWidth"];
    CGFloat top = dimensions[1].doubleValue, bottom = dimensions[2].doubleValue;
    CGRect sourceInk = CGRectMake(0, top, size.width, size.height - top - bottom);
    UIImage *fixture = [[[UIGraphicsImageRenderer alloc] initWithSize:size]
        imageWithActions:^(UIGraphicsImageRendererContext *context) {
          [UIColor.systemBlueColor setFill];
          UIRectFill(sourceInk);
        }];
    object_setIvar(lane, bitmapField, fixture);
    laneImage.image = fixture;
    [lane layoutSubviews];
    CGRect frame = [laneImage convertRect:laneImage.bounds toView:routeView];
    CGFloat displayedHeight = CGRectGetHeight(frame);
    CGFloat gap = footerTop - CGRectGetMaxY(frame);
    CALayer *mask = laneImage.layer.mask;
    UIImage *displayed = laneImage.image;
    CGRect ink = LaneInkBounds(displayed, NO);
    if (CGRectIsNull(ink)) return NO;
    CGFloat sx = CGRectGetWidth(frame) / CGImageGetWidth(displayed.CGImage);
    CGFloat sy = displayedHeight / CGImageGetHeight(displayed.CGImage);
    CGFloat xScale = CGRectGetWidth(ink) * sx / CGRectGetWidth(sourceInk);
    CGFloat yScale = CGRectGetHeight(ink) * sy / CGRectGetHeight(sourceInk);
    CGFloat nativeScale = CGRectGetWidth(frame) / size.width;
    CGFloat expectedScale = CGRectGetHeight(sourceInk) * nativeScale <= 38 ? nativeScale : 38 / size.height;
    BOOL centered = fabs(CGRectGetMidX(ink) * sx - CGRectGetWidth(frame) / 2) < 0.75 &&
        fabs(CGRectGetMidY(ink) * sy - displayedHeight / 2) < 0.75;
    [artworkChecks addObject:@{@"sourceWidth":@(size.width), @"sourceHeight":@(size.height), @"sourceInkHeight":@(CGRectGetHeight(sourceInk)),
        @"sourceMargins":@[@(top), @(bottom)],
        @"boxHeight":@(displayedHeight), @"inkHeight":@(CGRectGetHeight(ink) * sy),
        @"xScale":@(xScale), @"yScale":@(yScale), @"centered":@(centered), @"footerGap":@(gap)}];
    if (fabs(displayedHeight - 38) >= 0.5 || fabs(gap - 12) >= 0.5 || !centered ||
        !CGRectContainsRect(routeView.bounds, frame) ||
        fabs(xScale - expectedScale) >= 0.012 || fabs(yScale - expectedScale) >= 0.012 ||
        !CGRectEqualToRect(mask.frame, laneImage.bounds) || fabs(mask.cornerRadius * lane.transform.d - 8) >= 0.5) {
      NSLog(@"FAIL lane image or mask %.0fpt displayed %.1fpt scale %.3f/%.3f expected %.3f gap %.1fpt",
          size.height, displayedHeight, xScale, yScale, expectedScale, gap);
      matches = NO;
    }
  }
  KNLane_LaneInfo *straight = [KNLane_LaneInfo new];
  [straight setValue:@1 forKey:@"turnType"];
  KNLane_LaneInfo *pocket = [KNLane_LaneInfo new];
  [pocket setValue:@4 forKey:@"turnType"];
  [pocket setValue:@1 forKey:@"pocketType"];
  for (NSNumber *night in @[@NO, @YES]) {
    UIImage *mixed = [lane drawLanes:@[straight, pocket] type:0 nightMode:night.boolValue];
    [lane setValue:@(mixed.size.width) forKey:@"laneBgWidth"];
    object_setIvar(lane, bitmapField, mixed);
    laneImage.image = mixed;
    [lane layoutSubviews];
    NSInteger sdkLeft = LaneBottom(mixed, .25), sdkRight = LaneBottom(mixed, .75);
    NSInteger left = LaneBottom(laneImage.image, .25), right = LaneBottom(laneImage.image, .75);
    UIImage *displayed = laneImage.image;
    [lane layoutSubviews];
    BOOL cached = displayed == laneImage.image;
    CGFloat savedFooterTop = routeView.compactLaneFooterTop;
    routeView.compactLaneFooterTop = 0;
    [lane layoutSubviews];
    BOOL restored = laneImage.image == mixed;
    routeView.compactLaneFooterTop = savedFooterTop;
    [mixedChecks addObject:@{@"night":night, @"sdk":@[@(sdkLeft), @(sdkRight)],
        @"displayed":@[@(left), @(right)], @"cached":@(cached), @"restored":@(restored)}];
    if (sdkLeft < 0 || sdkRight < 0 || labs(sdkLeft - sdkRight) < 2 || left != right || !cached || !restored) {
      NSLog(@"FAIL mixed lane bottom SDK %ld/%ld displayed %ld/%ld (night=%@)", sdkLeft, sdkRight, left, right, night);
      matches = NO;
    }
  }
  NSMutableArray<KNLane_LaneInfo *> *standard = [NSMutableArray array];
  for (NSNumber *turn in @[@3, @2, @8, @32]) {
    KNLane_LaneInfo *info = [KNLane_LaneInfo new];
    [info setValue:turn forKey:@"turnType"];
    if (turn.intValue == 32) {
      [info setValue:@6 forKey:@"highlightType"];
      [info setValue:@1 forKey:@"suggest"];
    }
    [standard addObject:info];
  }
  for (NSNumber *night in @[@NO, @YES]) {
    UIImage *sdk = [lane drawLanes:standard type:0 nightMode:night.boolValue];
    if (!sdk.CGImage) return NO;
    for (NSNumber *dividers in @[@NO, @YES]) {
      CGSize size = sdk.size;
      UIImage *source = !dividers.boolValue ? sdk : [[[UIGraphicsImageRenderer alloc] initWithSize:size]
          imageWithActions:^(UIGraphicsImageRendererContext *context) {
            [sdk drawAtPoint:CGPointZero];
            // 제보 화면처럼 구분선이 그림 위아래 여백까지 있는 일반 차선을 재현한다.
            [[UIColor colorWithWhite:.22 alpha:1] setFill];
            for (NSUInteger index = 1; index < standard.count; index++) {
              CGFloat x = size.width * index / standard.count;
              for (CGFloat y = 0; y < size.height; y += 4) {
                UIRectFill(CGRectMake(x, y, 1, MIN(2, size.height - y)));
              }
            }
          }];
      [lane setValue:@(source.size.width) forKey:@"laneBgWidth"];
      object_setIvar(lane, bitmapField, source);
      laneImage.image = source;
      [lane layoutSubviews];
      CGRect frame = [laneImage convertRect:laneImage.bounds toView:routeView];
      UIImage *displayed = laneImage.image;
      CGRect sourceArrow = LaneInkBounds(source, YES);
      CGRect displayedArrow = LaneInkBounds(displayed, YES);
      if (CGRectIsNull(sourceArrow) || CGRectIsNull(displayedArrow)) return NO;
      CGFloat originalHeight = CGRectGetHeight(sourceArrow) * CGRectGetWidth(frame) / CGImageGetWidth(source.CGImage);
      CGFloat displayedHeight = CGRectGetHeight(displayedArrow) * CGRectGetHeight(frame) / CGImageGetHeight(displayed.CGImage);
      CGFloat gap = footerTop - CGRectGetMaxY(frame);
      [artworkChecks addObject:@{@"sdkStandard":@YES, @"night":night, @"dividers":dividers,
          @"boxHeight":@(CGRectGetHeight(frame)), @"footerGap":@(gap),
          @"sourceArrowPt":@(originalHeight), @"displayedArrowPt":@(displayedHeight)}];
      if (fabs(originalHeight - displayedHeight) >= 0.75 || fabs(gap - 12) >= 0.5 ||
          fabs(CGRectGetHeight(frame) - 38) >= 0.5) matches = NO;
    }
  }
  object_setIvar(lane, bitmapField, original);
  laneImage.image = originalImage;
  [lane setValue:originalWidth forKey:@"laneBgWidth"];
  [routeView setNeedsLayout];
  return matches;
}

// SDK가 폭에 따라 시트 전체에 적용하는 배율과 화살표의 표시 크기를 분리해 확인한다.
static BOOL CheckSDKLaneArrows(KNNaviRouteView *routeView, NSMutableArray *checks) {
  Ivar laneField = class_getInstanceVariable(routeView.class, "laneView");
  UIView *lane = laneField ? object_getIvar(routeView, laneField) : nil;
  Ivar imageField = class_getInstanceVariable(lane.class, "laneView");
  Ivar bitmapField = class_getInstanceVariable(lane.class, "laneImg");
  if (!imageField || !bitmapField || routeView.compactLaneFooterTop <= 0) return NO;
  UIImageView *laneImage = object_getIvar(lane, imageField);
  UIImage *original = object_getIvar(lane, bitmapField);
  UIImage *originalImage = laneImage.image;
  NSNumber *originalWidth = [lane valueForKey:@"laneBgWidth"];
  KNLane_LaneInfo *left = [KNLane_LaneInfo new];
  [left setValue:@2 forKey:@"turnType"];
  [left setValue:@2 forKey:@"highlightType"];
  [left setValue:@1 forKey:@"suggest"];
  KNLane_LaneInfo *straight = [KNLane_LaneInfo new];
  [straight setValue:@8 forKey:@"turnType"];
  KNLane_LaneInfo *right = [KNLane_LaneInfo new];
  [right setValue:@32 forKey:@"turnType"];
  CGRect safe = UIEdgeInsetsInsetRect(routeView.bounds, routeView.guidanceSafeAreaInsets);
  BOOL landscape = CGRectGetWidth(routeView.bounds) > CGRectGetHeight(routeView.bounds);
  CGRect rail = KNNaviTrafficBarFrame(safe, CGRectGetMinY(safe), routeView.compactLaneFooterTop, landscape);
  KNMapView *map = (KNMapView *)routeView.mapView.subviews.firstObject;
  FloatPoint vehicleLocation = map.userLocation.coordinate;
  CGPoint projected = [map convertPoint:[map katecToScreen:vehicleLocation] toView:routeView];
  BOOL checkVehicle = landscape && (vehicleLocation.x || vehicleLocation.y) && isfinite(projected.x);
  BOOL matches = YES;
  for (NSArray<NSNumber *> *placement in @[@[@3, @0], @[@8, @0], @[@8, @4], @[@8, @7], @[@12, @11]]) {
    NSMutableArray<KNLane_LaneInfo *> *lanes = [NSMutableArray new];
    for (NSUInteger index = 0; index < placement[0].unsignedIntegerValue; index++) {
      [lanes addObject:index == placement[1].unsignedIntegerValue ? left : (index % 2 ? straight : right)];
    }
    for (NSNumber *night in @[@NO, @YES]) {
      for (NSNumber *pocket in @[@NO, @YES]) {
        [right setValue:pocket forKey:@"pocketType"];
        UIImage *source = [lane drawLanes:lanes type:0 nightMode:night.boolValue];
        if (!source.CGImage) {
          matches = NO;
          continue;
        }
        object_setIvar(lane, bitmapField, source);
        laneImage.image = source;
        [lane layoutSubviews];
        CGRect frame = [laneImage convertRect:laneImage.bounds toView:routeView];
        UIImage *displayed = laneImage.image;
        CGRect sourceArrow = LaneInkBounds(source, YES);
        CGRect displayedArrow = LaneInkBounds(displayed, YES);
        if (CGRectIsNull(sourceArrow) || CGRectIsNull(displayedArrow)) {
          matches = NO;
          continue;
        }
        CGFloat sourceScale = 1 / source.scale;
        CGSize expected = CGSizeMake(CGRectGetWidth(sourceArrow) * sourceScale, CGRectGetHeight(sourceArrow) * sourceScale);
        CGSize actual = CGSizeMake(CGRectGetWidth(displayedArrow) * CGRectGetWidth(frame) / CGImageGetWidth(displayed.CGImage),
            CGRectGetHeight(displayedArrow) * CGRectGetHeight(frame) / CGImageGetHeight(displayed.CGImage));
        CGFloat gap = routeView.compactLaneFooterTop - CGRectGetMaxY(frame);
        BOOL visible = CGRectContainsRect(safe, frame) && !CGRectIntersectsRect(rail, frame) &&
            (!lane.clipsToBounds || CGRectContainsRect(lane.bounds, laneImage.frame));
        BOOL centered = !checkVehicle || fabs(CGRectGetMidX(frame) - projected.x) < 0.75;
        BOOL matched = centered && fabs(expected.width - actual.width) < 0.75 && fabs(expected.height - actual.height) < 0.75 &&
            fabs(CGRectGetHeight(frame) - 38) < 0.5 && fabs(gap - 12) < 0.5 &&
            visible && LaneBottom(displayed, .2) == LaneBottom(displayed, .8);
        [checks addObject:@{@"laneCount":placement[0], @"position":placement[1], @"visible":@(visible),
            @"night":night, @"pocket":pocket, @"sourceWidth":@(expected.width),
            @"sourceHeight":@(expected.height), @"displayWidth":@(actual.width), @"displayHeight":@(actual.height),
            @"boxHeight":@(CGRectGetHeight(frame)), @"footerGap":@(gap), @"centerX":@(CGRectGetMidX(frame)),
            @"checkedVehicleCenter":@(checkVehicle), @"vehicleX":@(isfinite(projected.x) ? projected.x : 0),
            @"centered":@(centered), @"passed":@(matched)}];
        matches = matches && matched;
      }
    }
  }
  object_setIvar(lane, bitmapField, original);
  laneImage.image = originalImage;
  [lane setValue:originalWidth forKey:@"laneBgWidth"];
  [routeView setNeedsLayout];
  return matches;
}

static BOOL CheckTenPocketTail(KNNaviRouteView *routeView, NSMutableArray *checks) {
  Ivar laneField = class_getInstanceVariable(routeView.class, "laneView");
  UIView *lane = laneField ? object_getIvar(routeView, laneField) : nil;
  Ivar imageField = class_getInstanceVariable(lane.class, "laneView");
  Ivar bitmapField = class_getInstanceVariable(lane.class, "laneImg");
  Ivar hipassField = class_getInstanceVariable(lane.class, "hipassInfo");
  if (!imageField || !bitmapField || !hipassField || routeView.compactLaneFooterTop <= 0) return NO;
  UIImageView *laneImage = object_getIvar(lane, imageField);
  UIImage *original = object_getIvar(lane, bitmapField);
  UIImage *originalImage = laneImage.image;
  NSNumber *originalWidth = [lane valueForKey:@"laneBgWidth"];
  NSMutableArray<KNLane_LaneInfo *> *lanes = [NSMutableArray new];
  NSArray<NSNumber *> *directions = @[@4, @8, @16, @32];
  for (NSUInteger index = 0; index < 10; index++) {
    KNLane_LaneInfo *laneInfo = [KNLane_LaneInfo new];
    [laneInfo setValue:directions[index % directions.count] forKey:@"turnType"];
    [lanes addObject:laneInfo];
  }
  KNLane_LaneInfo *last = lanes.lastObject;
  CGRect safe = UIEdgeInsetsInsetRect(routeView.bounds, routeView.guidanceSafeAreaInsets);
  BOOL landscape = CGRectGetWidth(routeView.bounds) > CGRectGetHeight(routeView.bounds);
  CGRect rail = KNNaviTrafficBarFrame(safe, CGRectGetMinY(safe), routeView.compactLaneFooterTop, landscape);
  BOOL matches = YES;
  for (NSNumber *pocket in @[@1, @2]) {
    for (KNLane_LaneInfo *laneInfo in lanes) [laneInfo setValue:pocket forKey:@"pocketType"];
    for (NSArray<NSNumber *> *turn in @[@[@2, @2], @[@8, @4], @[@32, @6], @[@42, @4]]) {
      [last setValue:turn[0] forKey:@"turnType"];
      [last setValue:turn[1] forKey:@"highlightType"];
      [last setValue:@1 forKey:@"suggest"];
      for (NSNumber *night in @[@NO, @YES]) {
        UIImage *reference = [lane drawLanes:@[last] type:0 nightMode:night.boolValue];
        UIImage *source = [lane drawLanes:lanes type:0 nightMode:night.boolValue];
        if (!reference.CGImage || !source.CGImage) {
          matches = NO;
          continue;
        }
        object_setIvar(lane, bitmapField, source);
        laneImage.image = source;
        [lane layoutSubviews];
        UIImage *displayed = laneImage.image;
        CGRect frame = [laneImage convertRect:laneImage.bounds toView:routeView];
        CGRect expected = LaneInkBounds(reference, YES);
        CGRect actual = LaneInkBounds(displayed, YES);
        CGFloat width = CGRectGetWidth(actual) * CGRectGetWidth(frame) / CGImageGetWidth(displayed.CGImage);
        CGFloat height = CGRectGetHeight(actual) * CGRectGetHeight(frame) / CGImageGetHeight(displayed.CGImage);
        CGFloat expectedWidth = CGRectGetWidth(expected) / reference.scale;
        CGFloat expectedHeight = CGRectGetHeight(expected) / reference.scale;
        BOOL intact = !CGRectIsNull(expected) && !CGRectIsNull(actual) &&
            fabs(width - expectedWidth) < 0.75 && fabs(height - expectedHeight) < 0.75 &&
            fabs(CGRectGetHeight(frame) - 38) < 0.5 &&
            fabs(routeView.compactLaneFooterTop - CGRectGetMaxY(frame) - 12) < 0.5 &&
            CGRectContainsRect(safe, frame) && !CGRectIntersectsRect(rail, frame);
        [checks addObject:@{@"turn":turn[0], @"pocket":pocket, @"night":night, @"passed":@(intact),
            @"expectedWidth":@(expectedWidth), @"expectedHeight":@(expectedHeight),
            @"shownWidth":@(width), @"shownHeight":@(height)}];
        matches = matches && intact;
      }
    }
  }
  UIImage *active = [lane drawLanes:lanes type:0 nightMode:NO];
  BOOL compact = routeView.compactDrivingDirection;
  SEL draw = @selector(drawLanes:type:nightMode:);
  routeView.compactDrivingDirection = NO;
  UIImage *preview = [lane drawLanes:lanes type:0 nightMode:NO];
  UIImage *sdkPreview = OriginalSDKLaneDraw(lane, draw, lanes, 0, NO);
  routeView.compactDrivingDirection = compact;
  id originalHipass = object_getIvar(lane, hipassField);
  KNHipassInfo *hipassInfo = [[KNHipassInfo alloc] initWithRgIdx:0 location:nil
                                                       gateInfo:@[@NO, @YES, @YES] gateImg:nil];
  object_setIvar(lane, hipassField, hipassInfo);
  UIImage *hipass = [lane drawLanes:lanes type:0 nightMode:NO];
  object_setIvar(lane, hipassField, hipassInfo);
  UIImage *sdkHipass = OriginalSDKLaneDraw(lane, draw, lanes, 0, NO);
  object_setIvar(lane, hipassField, originalHipass);
  BOOL previewUsesSDK = [UIImagePNGRepresentation(preview) isEqualToData:UIImagePNGRepresentation(sdkPreview)];
  BOOL hipassUsesSDK = hipassInfo && [UIImagePNGRepresentation(hipass) isEqualToData:UIImagePNGRepresentation(sdkHipass)];
  BOOL stockScopes = !CGRectIsNull(LaneInkBounds(active, YES)) && previewUsesSDK && hipassUsesSDK;
  [checks addObject:@{@"stockScopes":@(stockScopes), @"previewUsesSDK":@(previewUsesSDK),
      @"hipassUsesSDK":@(hipassUsesSDK), @"passed":@(stockScopes)}];
  matches = matches && stockScopes;
  object_setIvar(lane, bitmapField, original);
  laneImage.image = originalImage;
  [lane setValue:originalWidth forKey:@"laneBgWidth"];
  [routeView setNeedsLayout];
  return matches;
}

@interface KNImageDirection (SDKImageFixture)
- (instancetype)initWithRgIdx:(int)index location:(KNLocation *)location directionImg:(UIImage *)image;
@end
@interface UIView (SDKJunctionFixture)
- (void)setImgDirection:(KNImageDirection *)direction;
- (void)show:(BOOL)visible;
@end

static BOOL CaptureGuide(UIView *view, NSString *filename);

static CGRect JunctionArtworkFrame(UIView *view, KNNaviRouteView *routeView) {
  return [view convertRect:view.bounds toView:routeView];
}

static void CheckJunctionImage(KNNaviRouteView *routeView, UIView *host, KNNaviBottomPanel *panel,
                               KNNaviTrafficBar *bar, KNLocation *location, void (^done)(NSDictionary *)) {
  Ivar popupField = class_getInstanceVariable(KNNaviView.class, "imgDirView");
  UIView *popup = popupField ? object_getIvar(routeView, popupField) : nil;
  Ivar imageField = class_getInstanceVariable(popup.class, "imgView");
  Ivar closeField = class_getInstanceVariable(popup.class, "closeBtn");
  if (!imageField || !closeField || !location || popup.superview != routeView) {
    done(@{@"passed":@NO, @"reason":@"SDK junction view unavailable"});
    return;
  }
  UIImageView *artwork = object_getIvar(popup, imageField);
  UIButton *close = object_getIvar(popup, closeField);
  NSString *token = [panel valueForKey:@"token"];
  [KNNaviBottomPanel surfaceAction:token action:@"shortcutsSurface" value:@6];
  [host layoutIfNeeded];
  CGRect localFuel = panel.fuelShortcutFrame;
  if (CGRectIsEmpty(localFuel)) {
    done(@{@"passed":@NO, @"reason":@"fuel shortcut unavailable"});
    return;
  }
  CGRect fuel = [panel convertRect:localFuel toView:routeView];
  CGRect fullRail = bar.frame;
  CGRect railLayout = CGRectInset(fullRail, 2, 2);
  CGRect hostFuel = [panel convertRect:localFuel toView:host];
  BOOL underFuel = !CGRectIsEmpty(fullRail) && CGRectGetMinY(railLayout) >= CGRectGetMaxY(hostFuel) + 8;
  BOOL hiddenBefore = popup.hidden;
  BOOL noImageBefore = artwork.image == nil;
  CGRect original = JunctionArtworkFrame(artwork, routeView);
  CGRect originalClose = JunctionArtworkFrame(close, routeView);
  CGRect originalPopup = CGRectUnion(original, originalClose);
  BOOL reservedBefore = CGRectEqualToRect(routeView.reservedJunctionArtworkFrame, original) &&
      CGRectEqualToRect(routeView.reservedJunctionCloseFrame, originalClose);
  CGSize size = CGSizeMake(240, 240);
  UIImage *fixture = [[[UIGraphicsImageRenderer alloc] initWithSize:size]
      imageWithActions:^(UIGraphicsImageRendererContext *context) {
        [UIColor.systemIndigoColor setFill];
        UIRectFill((CGRect){CGPointZero, size});
      }];
  [popup setImgDirection:[[KNImageDirection alloc] initWithRgIdx:0 location:location directionImg:fixture]];
  [popup show:YES];
  dispatch_after(dispatch_time(DISPATCH_TIME_NOW, 350 * NSEC_PER_MSEC), dispatch_get_main_queue(), ^{
    [host layoutIfNeeded];
    CGRect shiftedImage = JunctionArtworkFrame(artwork, routeView);
    CGRect shiftedClose = JunctionArtworkFrame(close, routeView);
    CGRect shiftedPopup = CGRectUnion(shiftedImage, shiftedClose);
    CGRect shortRail = bar.frame;
    CGRect popupInHost = [routeView convertRect:shiftedPopup toView:host];
    BOOL railReserved = !CGRectIsEmpty(fullRail) && CGRectEqualToRect(shortRail, fullRail) &&
        CGRectGetMinY(railLayout) >= CGRectGetMaxY(popupInHost) + 8 - 0.5 &&
        CGRectGetMinY(fullRail) > CGRectGetMaxY(popupInHost);
    BOOL gap = fabs(CGRectGetMinY(shiftedPopup) - CGRectGetMaxY(fuel) - 8) < 0.5;
    BOOL sameArtwork = artwork.image == fixture && CGRectEqualToRect(shiftedImage, original) &&
        CGRectEqualToRect(shiftedClose, originalClose);
    [routeView setNeedsLayout];
    [routeView layoutIfNeeded];
    [popup setNeedsLayout];
    [popup layoutIfNeeded];
    BOOL stable = CGRectEqualToRect(shiftedImage, JunctionArtworkFrame(artwork, routeView));

    routeView.junctionShortcutFrame = CGRectOffset(fuel, -CGRectGetWidth(routeView.bounds), 0);
    CGRect unshifted = CGRectUnion(JunctionArtworkFrame(artwork, routeView), JunctionArtworkFrame(close, routeView));
    BOOL nonoverlap = CGRectIntersectsRect(unshifted, fuel) &&
        CGRectGetMinY(unshifted) < CGRectGetMinY(originalPopup);
    routeView.junctionShortcutFrame = fuel;
    CGRect sameFuel = [panel convertRect:panel.fuelShortcutFrame toView:routeView];
    CGPoint fuelCenter = CGPointMake(CGRectGetMidX(localFuel), CGRectGetMidY(localFuel));
    BOOL fuelHit = CGRectEqualToRect(fuel, sameFuel) && [panel pointInside:fuelCenter withEvent:nil];
    NSDictionary *normalState = [panel valueForKey:@"state"];
    BOOL disabledVisible = YES;
    for (NSDictionary *state in @[@{@"busy":@YES}, @{@"status":@""}]) {
      NSMutableDictionary *blocked = [normalState mutableCopy];
      [blocked addEntriesFromDictionary:state];
      [panel updateState:blocked];
      disabledVisible = disabledVisible && CGRectEqualToRect(localFuel, panel.fuelShortcutFrame) &&
          ![panel pointInside:fuelCenter withEvent:nil];
    }
    [panel updateState:normalState];
    UIView *closeHit = [host hitTest:[close convertPoint:CGPointMake(CGRectGetMidX(close.bounds),
        CGRectGetMidY(close.bounds)) toView:host] withEvent:nil];
    BOOL closeTouchable = closeHit == close || [closeHit isDescendantOfView:close];
    CaptureGuide(host, @"junction-shifted.png");
    [close sendActionsForControlEvents:UIControlEventTouchUpInside];
    dispatch_after(dispatch_time(DISPATCH_TIME_NOW, 350 * NSEC_PER_MSEC), dispatch_get_main_queue(), ^{
      BOOL closed = popup.hidden || popup.alpha <= 0.01;
      BOOL railRestored = CGRectEqualToRect(bar.frame, fullRail);
      BOOL passed = hiddenBefore && noImageBefore && reservedBefore && gap && sameArtwork && stable && nonoverlap &&
          fuelHit && disabledVisible && closeTouchable && closed && underFuel && railReserved && railRestored;
      done(@{@"passed":@(passed), @"original":NSStringFromCGRect(originalPopup),
          @"shifted":NSStringFromCGRect(shiftedPopup), @"fuel":NSStringFromCGRect(fuel), @"unshifted":NSStringFromCGRect(unshifted),
          @"noImageBefore":@(noImageBefore), @"reservedBefore":@(reservedBefore),
          @"gap":@(gap), @"sameArtwork":@(sameArtwork), @"stable":@(stable), @"nonoverlap":@(nonoverlap),
          @"fuelHit":@(fuelHit), @"disabledVisible":@(disabledVisible),
          @"underFuel":@(underFuel), @"railReserved":@(railReserved), @"railRestored":@(railRestored),
          @"fullRail":NSStringFromCGRect(fullRail), @"shortRail":NSStringFromCGRect(shortRail),
          @"closeTouchable":@(closeTouchable), @"closed":@(closed)});
    });
  });
}

static NSDictionary *CheckLandscapeCenterTurn(KNNaviRouteView *view) {
  Ivar centerField = class_getInstanceVariable(KNNaviView.class, "centerDirectionView");
  UIView *center = centerField ? object_getIvar(view, centerField) : nil;
  Ivar arrowField = class_getInstanceVariable(center.class, "curRgImgView");
  Ivar distanceField = class_getInstanceVariable(center.class, "distLabel");
  if (!arrowField || !distanceField || center.superview != view) return @{@"passed":@NO};
  UIView *arrow = object_getIvar(center, arrowField);
  UIView *distance = object_getIvar(center, distanceField);
  [center setNeedsLayout];
  [center layoutIfNeeded];
  [view setNeedsLayout];
  [view layoutIfNeeded];

  KNMapView *map = (KNMapView *)view.mapView.subviews.firstObject;
  KNMapUserLocation *vehicle = map.userLocation;
  CGPoint projected = [map katecToScreen:vehicle.coordinate];
  CGSize icon = vehicle.icon.size;
  CGRect car = [map convertRect:CGRectMake(projected.x - icon.width / 2, projected.y - icon.height / 2,
                                          icon.width, icon.height) toView:view];
  CGRect group = CGRectUnion([arrow.layer convertRect:arrow.layer.bounds toLayer:view.layer], [distance.layer convertRect:distance.layer.bounds toLayer:view.layer]);
  CAShapeLayer *nextBacking = [view valueForKey:@"nextDirectionBacking"];
  UIView *nextIcon = view.nextDirView.subviews.firstObject;
  CGFloat nextY = [nextIcon convertPoint:CGPointMake(CGRectGetMidX(nextIcon.bounds), CGRectGetMidY(nextIcon.bounds))
                                  toView:view].y;
  BOOL nextVisible = nextBacking.opacity > 0 && nextBacking.path && !view.nextDirView.hidden;
  BOOL sameRow = !nextVisible || fabs(CGRectGetMidY(group) - nextY) < 0.75;
  CGRect safe = UIEdgeInsetsInsetRect(view.bounds, view.guidanceSafeAreaInsets);
  BOOL noOverlap = !CGRectIsEmpty(group) && !CGRectIsEmpty(car) && CGRectContainsRect(safe, group) &&
      CGRectGetMaxX(group) <= CGRectGetMinX(car) - 7.5 &&
      CGRectGetMaxY(group) <= view.compactLaneFooterTop - 50 &&
      (!nextVisible || !CGRectIntersectsRect(group, CGPathGetBoundingBox(nextBacking.path)));
  BOOL transformed = !CATransform3DIsIdentity(center.layer.sublayerTransform);
  BOOL hidden = view.nextDirView.hidden;
  view.nextDirView.hidden = YES;
  [view setNeedsLayout];
  [view layoutIfNeeded];
  CGRect alone = CGRectUnion([arrow.layer convertRect:arrow.layer.bounds toLayer:view.layer], [distance.layer convertRect:distance.layer.bounds toLayer:view.layer]);
  BOOL fallback = !CGRectIsEmpty(alone) && CGRectContainsRect(safe, alone) &&
      CGRectGetMaxX(alone) <= CGRectGetMinX(car) - 7.5 &&
      CGRectGetMaxY(alone) <= view.compactLaneFooterTop - 50;
  view.nextDirView.hidden = hidden;
  [view setNeedsLayout];
  [view layoutIfNeeded];
  return @{@"passed":@(sameRow && noOverlap && transformed && fallback),
      @"sameRow":@(sameRow), @"nextVisible":@(nextVisible), @"noOverlap":@(noOverlap),
      @"transformed":@(transformed), @"withoutNext":@(fallback), @"car":NSStringFromCGRect(car),
      @"turnGroup":NSStringFromCGRect(group), @"alone":NSStringFromCGRect(alone), @"nextY":@(nextY)};
}

static BOOL CheckDirectionCardInsets(KNNaviRouteView *routeView) {
  UIView *banner = routeView.curDirView;
  CALayer *mask = banner.layer.mask;
  if (!mask) return NO;
  CGRect card = [banner convertRect:mask.frame toView:routeView];
  UIEdgeInsets safe = routeView.guidanceSafeAreaInsets;
  return fabs(CGRectGetMinX(card) - safe.left - 12) < 1 &&
      fabs(CGRectGetMinY(card) - safe.top - 12) < 1;
}

static NSDictionary *CheckCurrentDirectionPadding(KNNaviRouteView *routeView) {
  UIView *banner = routeView.curDirView;
  if (banner.subviews.count < 3 || !banner.layer.mask) return @{@"passed": @NO};
  UIView *icon = banner.subviews[1];
  CGRect content = icon.hidden || icon.alpha <= 0 ? CGRectNull : icon.frame;
  NSArray<UILabel *> *labels = routeView.mapDetached
      ? @[[routeView valueForKey:@"browsingDistance"], [routeView valueForKey:@"browsingManeuver"]]
      : @[(UILabel *)banner.subviews[2], [routeView valueForKey:@"drivingManeuver"]];
  for (UILabel *label in labels) {
    if (label.hidden || label.alpha <= 0 || !label.text.length || CGRectIsEmpty(label.bounds)) continue;
    CGRect text = CGRectIntersection(label.bounds, [label textRectForBounds:label.bounds limitedToNumberOfLines:label.numberOfLines]);
    if (CGRectIsEmpty(text)) continue;
    text.origin.y = CGRectGetMidY(label.bounds) - CGRectGetHeight(text) / 2;
    content = CGRectUnion(content, [label convertRect:text toView:banner]);
  }
  CGRect card = banner.layer.mask.frame;
  if (CGRectIsEmpty(content) || CGRectIsEmpty(card)) return @{@"passed": @NO};
  CGFloat top = CGRectGetMinY(content) - CGRectGetMinY(card);
  CGFloat bottom = CGRectGetMaxY(card) - CGRectGetMaxY(content);
  BOOL joined = routeView.mapDetached || routeView.nextDirView.hidden ||
      fabs(CGRectGetMinY(routeView.nextDirView.frame) - CGRectGetMaxY(card)) < 1;
  return @{@"passed": @(top >= 0 && bottom >= 0 && fabs(top - bottom) < 1 && joined && CheckDirectionCardInsets(routeView)),
           @"top": @(top), @"bottom": @(bottom), @"height": @(CGRectGetHeight(card)), @"joined": @(joined)};
}

static NSDictionary *CheckUnconfirmedDirection(KNNaviRouteView *view, NSString *capture) {
  UIView *banner = view.curDirView;
  if (banner.subviews.count < 3 || !banner.layer.mask) return @{@"passed": @NO};
  NSString *saved = [view valueForKey:@"maneuverTitle"];
  UIView *icon = banner.subviews[1];
  BOOL iconWasHidden = icon.hidden;
  UIView *distance = banner.subviews[2];
  UILabel *status = [view valueForKey:view.mapDetached ? @"browsingManeuver" : @"drivingManeuver"];
  UIView *browsingDistance = [view valueForKey:@"browsingDistance"];
  CAShapeLayer *next = [view valueForKey:@"nextDirectionBacking"];
  CAShapeLayer *backing = [view valueForKey:@"currentDirectionBacking"];
  CALayer *shadow = backing.superlayer;

  // 두 대기 문구가 한 줄에서 잘리지 않아야 한다.
  BOOL showsStatus = YES;
  NSMutableArray<NSString *> *shown = [NSMutableArray new];
  for (NSString *expected in @[KNNaviReroutingStatus, KNNaviOffRouteStatus]) {
    [view updateManeuverWithGuide:nil recentGuide:nil route:nil position:nil status:expected];
    [banner layoutIfNeeded];
    CGRect title = [status convertRect:status.bounds toView:banner];
    CGSize needed = [expected boundingRectWithSize:CGSizeMake(CGRectGetWidth(status.bounds), CGFLOAT_MAX)
        options:NSStringDrawingUsesLineFragmentOrigin attributes:@{NSFontAttributeName:status.font} context:nil].size;
    showsStatus = showsStatus && status.alpha == 1 && [status.text isEqualToString:expected] &&
        !CGRectIsEmpty(title) && CGRectContainsRect(banner.layer.mask.frame, title) &&
        needed.height <= CGRectGetHeight(status.bounds) && status.numberOfLines == 1 && needed.height <= ceil(status.font.lineHeight) + 1;
    [shown addObject:status.text ?: @""];
  }
  BOOL hidesPrevious = (icon.hidden || icon.alpha == 0) && distance.alpha == 0 &&
      browsingDistance.alpha == 0 && view.nextDirView.alpha == 0 && next.opacity == 0;
  CaptureGuide(view, capture);

  CGFloat savedAlpha = banner.alpha;
  banner.alpha = 0;
  [banner setNeedsLayout];
  [banner layoutIfNeeded];
  BOOL hidesBackingWithBanner = shadow.hidden || shadow.opacity == 0 || backing.hidden || backing.opacity == 0;
  banner.alpha = savedAlpha;
  [view setValue:saved forKey:@"maneuverTitle"];
  [banner setNeedsLayout];
  [banner layoutIfNeeded];
  BOOL restoresDirection = !saved.length ||
      ([status.text isEqualToString:saved] && status.alpha == 1 && icon.hidden == iconWasHidden);
  return @{@"passed": @(showsStatus && hidesPrevious && hidesBackingWithBanner && restoresDirection),
           @"showsStatus": @(showsStatus), @"statuses": shown, @"hidesPrevious": @(hidesPrevious),
           @"hidesBackingWithBanner": @(hidesBackingWithBanner),
           @"restoresDirection": @(restoresDirection), @"restoredTitle": status.text ?: @""};
}

// 짧은 거리부터 세 자리 km까지 실제로 쓰는 라벨에 넣어 '…'나 끝 잘림 없이 들어가는지 본다.
static NSDictionary *CheckDistanceTexts(UILabel *source, UILabel *shown, void (^layout)(void)) {
  if (![source isKindOfClass:UILabel.class] || ![shown isKindOfClass:UILabel.class]) return @{@"passed":@NO, @"reason":@"label unavailable"};
  NSAttributedString *saved = source.attributedText;
  NSDictionary *style = saved.length ? [saved attributesAtIndex:0 effectiveRange:NULL] : @{NSFontAttributeName:source.font};
  NSMutableDictionary *result = [NSMutableDictionary dictionaryWithObject:@YES forKey:@"passed"];
  for (NSString *each in @[@"50m", @"950m", @"1.2km", @"12.5km", @"123.4km"]) {
    source.attributedText = [[NSAttributedString alloc] initWithString:each attributes:style];
    layout();
    CGFloat needed = shown.attributedText.size.width, width = CGRectGetWidth(shown.bounds);
    CGFloat scale = needed > 0 ? MIN(1, width / needed) : 0;
    CGFloat minimum = shown.adjustsFontSizeToFitWidth ? shown.minimumScaleFactor : 1;
    BOOL good = [shown.attributedText.string isEqualToString:each] && scale > 0 && scale >= minimum;
    result[each] = @{@"passed":@(good), @"needed":@(needed), @"width":@(width), @"scale":@(scale)};
    if (!good) result[@"passed"] = @NO;
  }
  source.attributedText = saved;
  layout();
  return result;
}

// 가로에서는 거리 글자가 차로 그림 옆에 있고, 세로에서는 SDK가 정한 중심에 있어야 한다. 어느 쪽도 글자가 잘리면 안 된다.
static NSDictionary *CheckLaneDistance(KNNaviRouteView *view, NSString *capture) {
  UIView *lane = object_getIvar(view, class_getInstanceVariable(KNNaviView.class, "laneView"));
  Ivar imageField = class_getInstanceVariable(lane.class, "laneView");
  Ivar bitmapField = class_getInstanceVariable(lane.class, "laneImg");
  Ivar labelField = class_getInstanceVariable(lane.class, "distView");
  Ivar countField = class_getInstanceVariable(lane.class, "cnt");
  UILabel *label = labelField ? object_getIvar(lane, labelField) : nil;
  if (!imageField || !bitmapField || !countField || ![label isKindOfClass:UILabel.class]) return @{@"passed":@NO, @"reason":@"SDK view unavailable"};
  UIImageView *image = object_getIvar(lane, imageField);
  UIImage *bitmap = object_getIvar(lane, bitmapField), *shown = image.image;
  NSNumber *width = [lane valueForKey:@"laneBgWidth"], *count = [lane valueForKey:@"cnt"];
  NSString *text = label.text;
  BOOL hidden = lane.hidden, labelHidden = label.hidden;
  CGFloat alpha = lane.alpha;
  CGRect shortcuts = view.junctionShortcutFrame;
  BOOL landscape = CGRectGetWidth(view.bounds) > CGRectGetHeight(view.bounds);
  CGRect safe = UIEdgeInsetsInsetRect(view.bounds, view.guidanceSafeAreaInsets);
  CGRect rail = KNNaviTrafficBarFrame(safe, CGRectGetMinY(safe), view.compactLaneFooterTop, landscape);
  KNMapView *map = (KNMapView *)view.mapView.subviews.firstObject;
  CGPoint point = [map katecToScreen:map.userLocation.coordinate];
  CGSize icon = map.userLocation.icon.size;
  CGRect vehicle = [map convertRect:CGRectMake(point.x - icon.width / 2, point.y - icon.height / 2, icon.width, icon.height) toView:view];
  [view setLaneSuppressed:NO];
  lane.hidden = label.hidden = NO;
  lane.alpha = 1;
  // SDK는 같은 자리에 거리와 하이패스 로고 중 하나만 보인다. 거리를 직접 켰으니 로고를 끈다.
  UIView *hipassLogo = [lane valueForKey:@"hipassView"];
  hipassLogo.hidden = YES;
  // 실제로 보이는 글자의 자리. 정렬에 따라 라벨 안에서 붙는 쪽이 다르다.
  CGRect (^ink)(void) = ^CGRect {
    CGFloat fit = MIN([label sizeThatFits:CGSizeMake(CGFLOAT_MAX, CGFLOAT_MAX)].width, CGRectGetWidth(label.bounds));
    CGFloat spare = CGRectGetWidth(label.bounds) - fit;
    CGFloat x = label.textAlignment == NSTextAlignmentRight ? spare : label.textAlignment == NSTextAlignmentCenter ? spare / 2 : 0;
    return [label convertRect:CGRectMake(CGRectGetMinX(label.bounds) + x, CGRectGetMinY(label.bounds), fit, CGRectGetHeight(label.bounds)) toView:view];
  };
  NSMutableArray *checks = [NSMutableArray new];
  BOOL passed = !lane.hidden, vehicleKnown = !CGRectIsEmpty(vehicle) && isfinite(CGRectGetMidX(vehicle));
  for (NSNumber *lanesCount in @[@1, @2, @4, @7, @8, @10]) {
    NSMutableArray<KNLane_LaneInfo *> *lanes = [NSMutableArray new];
    for (NSUInteger index = 0; index < lanesCount.unsignedIntegerValue; index++) {
      KNLane_LaneInfo *info = [KNLane_LaneInfo new];
      // SDK는 이웃한 같은 차로를 한 칸으로 합치므로 방향을 번갈아 준다.
      [info setValue:@[@4, @8, @16, @32][index % 4] forKey:@"turnType"];
      [lanes addObject:info];
    }
    UIImage *source = [lane drawLanes:lanes type:0 nightMode:NO];
    object_setIvar(lane, bitmapField, source);
    image.image = source;
    [lane setValue:lanesCount forKey:@"cnt"];
    for (NSString *each in @[@"0m", @"50m", @"80m", @"950m", @"990m", @"1.2km", @"12.5km", @"123.4km"]) {
      label.text = each;
      [lane layoutSubviews];
      CGRect art = [image convertRect:image.bounds toView:view], box = [label convertRect:label.bounds toView:view], words = ink();
      // 글자 외곽선이 양쪽으로 1.5pt씩 나온다. 자리가 있으니 줄이지 않은 크기여야 한다.
      BOOL fits = [label sizeThatFits:CGSizeMake(CGFLOAT_MAX, CGFLOAT_MAX)].width + 3 <= CGRectGetWidth(label.bounds) &&
          CGAffineTransformIsIdentity(label.transform);
      BOOL side = fabs(CGRectGetMidY(box) - CGRectGetMidY(art)) < .5 && fabs(CGRectGetMinX(art) - CGRectGetMaxX(words) - 8) < .5;
      BOOL clear = !CGRectIntersectsRect(box, vehicle) && !CGRectIntersectsRect(box, art) && !CGRectIntersectsRect(box, shortcuts) &&
          !CGRectIntersectsRect(box, rail) && CGRectContainsRect(safe, box);
      // 교차로 그림은 글자의 새 자리를 비켜야 한다.
      CGRect natural = CGRectMake(CGRectGetMinX(box) - 60, CGRectGetMinY(safe) + 100, 180, 180);
      CGRect junction = landscape ? [view landscapeJunctionArtwork:natural close:CGRectMake(CGRectGetMaxX(natural) - 50, CGRectGetMaxY(natural) - 38, 50, 38) vehicle:vehicle] : CGRectNull;
      BOOL avoided = !landscape || CGRectIsEmpty(junction) || !CGRectIntersectsRect(junction, CGRectInset(box, -7.9, -7.9));
      for (NSString *key in @[@"speedMeter", @"speedLimitSign"]) {
        UIView *control = [view valueForKey:key];
        clear = clear && (!control || control.superview != view || control.hidden || control.alpha < .01 || !CGRectIntersectsRect(box, control.frame));
      }
      BOOL good = fits && clear && vehicleKnown;
      good = good && (landscape ? side && avoided
                            : CGRectGetMaxY(box) <= CGRectGetMinY(art) + .5 && label.textAlignment != NSTextAlignmentRight);
      [checks addObject:@{@"lanes":lanesCount, @"text":each, @"passed":@(good), @"fits":@(fits), @"side":@(side), @"clear":@(clear), @"avoided":@(avoided),
          @"box":NSStringFromCGRect(box), @"words":NSStringFromCGRect(words), @"art":NSStringFromCGRect(art), @"frame":NSStringFromCGRect(label.frame),
          @"junction":NSStringFromCGRect(junction), @"alignment":@(label.textAlignment)}];
      passed = passed && good;
      if ([@[@"990m", @"12.5km", @"123.4km"] containsObject:each] && ([lanesCount isEqual:@2] || [lanesCount isEqual:@10])) {
        CaptureGuide(view, [NSString stringWithFormat:@"%@-%@-%@.png", capture, lanesCount, each]);
      }
    }
  }
  // 글자만 바뀌어도 다음 배치에서 폭이 따라가고, 한 번 배치한 뒤 다시 배치를 부르지 않아야 한다.
  NSMutableArray *changes = [NSMutableArray new];
  for (NSString *each in @[@"50m", @"123.4km", @"12.5km", @"950m"]) {
    label.text = each;
    [lane layoutIfNeeded];
    CGFloat needed = [label sizeThatFits:CGSizeMake(CGFLOAT_MAX, CGFLOAT_MAX)].width, width = CGRectGetWidth(label.bounds);
    BOOL settled = !lane.layer.needsLayout;
    BOOL good = settled && width >= needed + 3 && width <= MAX(60, needed + 5);
    [changes addObject:@{@"text":each, @"passed":@(good), @"settled":@(settled), @"needed":@(needed), @"width":@(width)}];
    passed = passed && good;
  }
  NSMutableArray *moved = [NSMutableArray new];
  if (landscape) {
    // 버튼 자리가 넓어지면 왼쪽 → 오른쪽 → 위쪽 순서로 비켜야 한다.
    label.text = @"990m";
    CGRect art = [image convertRect:image.bounds toView:view];
    CGRect leftOnly = CGRectMake(0, CGRectGetMinY(art), CGRectGetMinX(art), CGRectGetHeight(art));
    CGRect wholeRow = CGRectMake(0, CGRectGetMinY(art), CGRectGetWidth(view.bounds), CGRectGetHeight(art));
    for (NSValue *blocked in @[[NSValue valueWithCGRect:leftOnly], [NSValue valueWithCGRect:wholeRow]]) {
      view.junctionShortcutFrame = blocked.CGRectValue;
      CGRect box = [label convertRect:label.bounds toView:view];
      BOOL good = !CGRectIntersectsRect(box, blocked.CGRectValue) && !CGRectIntersectsRect(box, vehicle) &&
          !CGRectIntersectsRect(box, [image convertRect:image.bounds toView:view]) && !CGRectIntersectsRect(box, rail) && CGRectContainsRect(safe, box);
      [moved addObject:@{@"passed":@(good), @"box":NSStringFromCGRect(box)}];
      passed = passed && good;
    }
    // 그림 양옆을 60pt로 좁히고 위쪽도 막으면 그때만 글자를 줄여 넣는다. 줄여도 배치를 다시 부르지 않는다.
    label.text = @"123.4km";
    UIEdgeInsets narrow = view.guidanceSafeAreaInsets;
    narrow.left = CGRectGetMinX(art) - 76;
    narrow.right = CGRectGetWidth(view.bounds) - (CGRectGetMaxX(art) + 76 + CGRectGetMaxX(safe) - CGRectGetMinX(rail));
    Method insetsMethod = class_getInstanceMethod(view.class, @selector(guidanceSafeAreaInsets));
    IMP insetsOriginal = method_setImplementation(insetsMethod, imp_implementationWithBlock(^UIEdgeInsets(id each) { return narrow; }));
    CGRect above = CGRectMake(0, CGRectGetMinY(art) - 60, CGRectGetWidth(view.bounds), 58);
    view.junctionShortcutFrame = above;
    [lane setNeedsLayout];
    [lane layoutIfNeeded];
    CGRect box = [label convertRect:label.bounds toView:view], tightArt = [image convertRect:image.bounds toView:view];
    BOOL settled = !lane.layer.needsLayout;
    BOOL good = settled && label.transform.a < 1 && label.transform.a >= .65 && !CGRectIntersectsRect(box, above) &&
        !CGRectIntersectsRect(box, tightArt) && !CGRectIntersectsRect(box, vehicle) &&
        CGRectContainsRect(UIEdgeInsetsInsetRect(view.bounds, narrow), box) &&
        [label sizeThatFits:CGSizeMake(CGFLOAT_MAX, CGFLOAT_MAX)].width + 3 <= CGRectGetWidth(label.bounds);
    [moved addObject:@{@"passed":@(good), @"box":NSStringFromCGRect(box), @"art":NSStringFromCGRect(tightArt),
        @"scale":@(label.transform.a), @"settled":@(settled)}];
    passed = passed && good;
    method_setImplementation(insetsMethod, insetsOriginal);
    view.junctionShortcutFrame = shortcuts;
  }
  object_setIvar(lane, bitmapField, bitmap);
  image.image = shown;
  [lane setValue:width forKey:@"laneBgWidth"];
  [lane setValue:count forKey:@"cnt"];
  label.text = text;
  label.hidden = labelHidden;
  lane.hidden = hidden;
  lane.alpha = alpha;
  if (hidden) [view setLaneSuppressed:YES];
  [view setNeedsLayout];
  [view layoutIfNeeded];
  return @{@"passed":@(passed), @"class":NSStringFromClass(label.class), @"vehicle":NSStringFromCGRect(vehicle), @"shortcuts":NSStringFromCGRect(shortcuts),
           @"shrinks":@(label.adjustsFontSizeToFitWidth), @"clips":@(lane.clipsToBounds), @"checks":checks, @"changes":changes, @"moved":moved};
}

// 앞 교차로의 차로는 거리 앞에 이름을 붙이고, 표지와 버튼을 피한다. 자리가 없으면 거리만 남긴다. 추천이 없으면 갈 칸을
// 추천색으로 그린다(NAV-229).
static NSDictionary *CheckAheadLane(KNNaviRouteView *view, NSString *capture) {
  UIView *lane = object_getIvar(view, class_getInstanceVariable(KNNaviView.class, "laneView"));
  Ivar bitmapField = class_getInstanceVariable(lane.class, "laneImg");
  UILabel *label = object_getIvar(lane, class_getInstanceVariable(lane.class, "distView"));
  UIImageView *image = object_getIvar(lane, class_getInstanceVariable(lane.class, "laneView"));
  UIView *sign = [view valueForKey:@"roadEventBtnView"];
  if (!bitmapField || ![label isKindOfClass:UILabel.class] || !image || !sign) return @{@"passed":@NO, @"reason":@"SDK view unavailable"};
  UIImage *bitmap = object_getIvar(lane, bitmapField), *shown = image.image;
  NSNumber *width = [lane valueForKey:@"laneBgWidth"], *count = [lane valueForKey:@"cnt"];
  NSString *text = label.text;
  BOOL hidden = lane.hidden, labelHidden = label.hidden, signHidden = sign.hidden;
  CGFloat alpha = lane.alpha;
  CGRect shortcuts = view.junctionShortcutFrame;
  CGRect safe = UIEdgeInsetsInsetRect(view.bounds, view.guidanceSafeAreaInsets);
  BOOL landscape = CGRectGetWidth(view.bounds) > CGRectGetHeight(view.bounds);
  CGRect rail = KNNaviTrafficBarFrame(safe, CGRectGetMinY(safe), view.compactLaneFooterTop, landscape);
  [view setLaneSuppressed:NO];
  lane.hidden = label.hidden = NO;
  lane.alpha = 1;
  [[lane valueForKey:@"hipassView"] setHidden:YES];
  KNLane_LaneInfo *(^info)(NSInteger, NSInteger, NSInteger, NSInteger, NSInteger) = ^(NSInteger turn, NSInteger highlight, NSInteger suggest, NSInteger bus, NSInteger color) {
    KNLane_LaneInfo *each = [KNLane_LaneInfo new];
    [each setValue:@(turn) forKey:@"turnType"]; [each setValue:@(highlight) forKey:@"highlightType"]; [each setValue:@(suggest) forKey:@"suggest"];
    [each setValue:@(bus) forKey:@"busType"]; [each setValue:@(color) forKey:@"colorType"];
    return each;
  };
  // 추천색(#FFF72B) 픽셀이 있는지로 색을 본다.
  BOOL (^yellow)(NSArray *) = ^BOOL(NSArray *lanes) {
    UIImage *drawn = [lane drawLanes:lanes type:0 nightMode:NO];
    size_t w = CGImageGetWidth(drawn.CGImage), h = CGImageGetHeight(drawn.CGImage);
    NSMutableData *data = [NSMutableData dataWithLength:w * h * 4];
    CGColorSpaceRef colors = CGColorSpaceCreateDeviceRGB();
    CGContextRef context = CGBitmapContextCreate(data.mutableBytes, w, h, 8, w * 4, colors, kCGBitmapByteOrder32Big | (CGBitmapInfo)kCGImageAlphaPremultipliedLast);
    CGColorSpaceRelease(colors);
    CGContextDrawImage(context, CGRectMake(0, 0, w, h), drawn.CGImage);
    CGContextRelease(context);
    const uint8_t *pixels = data.bytes;
    NSUInteger found = 0;
    for (size_t i = 0; i < w * h * 4; i += 4) if (pixels[i] > 235 && pixels[i + 1] > 225 && pixels[i + 2] < 90) found++;
    return found > 20;
  };
  NSDictionary *colors = @{
    @"plain":@(yellow(@[info(8, 4, 0, 0, -1), info(8, 0, 0, 0, -1)])),
    @"suggested":@(yellow(@[info(8, 4, 1, 0, -1), info(8, 4, 0, 0, -1)])),
    @"none":@(!yellow(@[info(8, 0, 0, 0, -1), info(8, 0, 0, 0, -1)])),
    @"bus":@(!yellow(@[info(8, 4, 0, 1, -1)])),
    @"road":@(!yellow(@[info(8, 4, 0, 0, 2)])),
  };
  BOOL passed = ![colors.allValues containsObject:@NO];
  NSMutableArray *checks = [NSMutableArray new];
  NSUInteger named = 0;
  for (NSNumber *lanesCount in @[@2, @5, @10]) {
    NSMutableArray *lanes = [NSMutableArray new];
    for (NSInteger index = 0; index < lanesCount.integerValue; index++) {
      [lanes addObject:info([@[@8, @4, @8, @32][index % 4] integerValue], index % 4 == 0 ? 4 : 0, 0, 0, -1)];
    }
    UIImage *source = [lane drawLanes:lanes type:0 nightMode:NO];
    object_setIvar(lane, bitmapField, source);
    image.image = source;
    [lane setValue:lanesCount forKey:@"cnt"];
    for (NSNumber *withSign in @[@NO, @YES]) {
      sign.hidden = !withSign.boolValue;
      view.laneAhead = YES;
      for (NSString *each in @[@"0m", @"290m", @"1.2km"]) {
        label.text = each;
        [view setNeedsLayout];
        [view layoutIfNeeded];
        CGRect box = [label convertRect:label.bounds toView:view], art = [image convertRect:image.bounds toView:view];
        NSString *name = [@"앞 교차로 " stringByAppendingString:each];
        BOOL full = [label.text isEqualToString:name];
        BOOL clear = !CGRectIntersectsRect(box, art) && !CGRectIntersectsRect(box, [view visibleRoadSignFrame]) &&
            !CGRectIntersectsRect(box, shortcuts) && !CGRectIntersectsRect(box, rail) && CGRectContainsRect(safe, box);
        BOOL fits = [label sizeThatFits:CGSizeMake(CGFLOAT_MAX, CGFLOAT_MAX)].width + 3 <= CGRectGetWidth(label.bounds);
        BOOL settled = !lane.layer.needsLayout && label.transform.a >= (full ? .8 : .65) - .001;
        BOOL good = clear && fits && settled && (full || [label.text isEqualToString:each]);
        named += full;
        [checks addObject:@{@"lanes":lanesCount, @"sign":withSign, @"text":label.text ?: @"", @"passed":@(good), @"clear":@(clear), @"fits":@(fits),
            @"settled":@(settled), @"scale":@(label.transform.a), @"box":NSStringFromCGRect(box), @"art":NSStringFromCGRect(art),
            @"signFrame":NSStringFromCGRect([view visibleRoadSignFrame])}];
        passed = passed && good;
        if ([each isEqual:@"290m"]) CaptureGuide(view, [NSString stringWithFormat:@"%@-%@-%@.png", capture, lanesCount, withSign]);
      }
      view.laneAhead = NO;
      if (![label.text isEqualToString:@"1.2km"]) passed = NO;
    }
  }
  passed = passed && named > 0;
  sign.hidden = signHidden;
  object_setIvar(lane, bitmapField, bitmap);
  image.image = shown;
  [lane setValue:width forKey:@"laneBgWidth"]; [lane setValue:count forKey:@"cnt"];
  label.text = text; label.hidden = labelHidden;
  lane.hidden = hidden; lane.alpha = alpha;
  if (hidden) [view setLaneSuppressed:YES];
  [view setValue:@NO forKey:@"roadSignRaised"];
  [view setNeedsLayout];
  [view layoutIfNeeded];
  return @{@"passed":@(passed), @"colors":colors, @"named":@(named), @"checks":checks};
}

// 차로 그림과 안전 표지를 누르면 SDK가 오류제보를 보낸다. 누르기는 화면이 받고, 돌발 표지와 지도는 그대로 눌려야 한다(NAV-232).
// 신고 함수를 바꿔 두어 어떤 경우에도 실제로 보내지 않는다.
static NSDictionary *CheckReportTaps(KNNaviRouteView *view) {
  UIView *lane = object_getIvar(view, class_getInstanceVariable(KNNaviView.class, "laneView"));
  UIView *safety = [view valueForKey:@"speedLimitSign"], *event = [view valueForKey:@"roadEventBtnView"];
  Method report = class_getInstanceMethod(NSClassFromString(@"KNErrorReportManager"), NSSelectorFromString(@"reqErrorCapture:completion:"));
  if (!lane || !safety || !event || !report) return @{@"passed":@NO, @"reason":@"SDK view unavailable"};
  __block NSInteger reports = 0;
  IMP original = method_setImplementation(report, imp_implementationWithBlock(^(id manager, id info, id completion) { reports++; }));
  NSMutableDictionary *result = [NSMutableDictionary new];
  BOOL passed = YES;
  UIView *(^tap)(UIView *) = ^UIView *(UIView *target) {
    BOOL hidden = target.hidden;
    CGFloat alpha = target.alpha;
    CGRect frame = target.frame;
    // 다른 화면 요소가 가리지 않는 지도 한가운데에 잠시 맨 위로 올려 누른다.
    NSUInteger index = [view.subviews indexOfObject:target];
    target.hidden = NO; target.alpha = 1;
    target.frame = CGRectMake(CGRectGetMidX(view.bounds) - 40, CGRectGetMidY(view.bounds) - 20, 80, 40);
    [view bringSubviewToFront:target];
    UIView *hit = [view hitTest:CGPointMake(CGRectGetMidX(view.bounds), CGRectGetMidY(view.bounds)) withEvent:nil];
    [view insertSubview:target atIndex:index];
    target.frame = frame; target.alpha = alpha; target.hidden = hidden;
    return hit;
  };
  [view setLaneSuppressed:NO];
  result[@"lane"] = @(tap(lane) == view);
  result[@"safety"] = @(tap(safety) == view);
  UIView *eventHit = tap(event);
  result[@"roadEvent"] = @(eventHit == event || [eventHit isDescendantOfView:event]);
  [view setLaneSuppressed:YES];
  UIView *mapHit = [view hitTest:CGPointMake(CGRectGetMidX(view.bounds), CGRectGetMidY(view.bounds)) withEvent:nil];
  result[@"map"] = @([mapHit isDescendantOfView:view.mapView]);
  passed = ![result.allValues containsObject:@NO] && reports == 0;
  method_setImplementation(report, original);
  [view setNeedsLayout];
  [view layoutIfNeeded];
  result[@"reports"] = @(reports);
  result[@"passed"] = @(passed);
  return result;
}

// 차로가 보일 때 한 번의 배치로 교차로 그림 크기가 정해져야 한다. 뒤이어 다시 바뀌면 가로 배치가 끝없이 되풀이된다.
static NSDictionary *CheckLaneBeforeJunction(KNNaviRouteView *view) {
  UIView *lane = object_getIvar(view, class_getInstanceVariable(KNNaviView.class, "laneView"));
  UIView *popup = object_getIvar(view, class_getInstanceVariable(KNNaviView.class, "imgDirView"));
  Ivar imageField = class_getInstanceVariable(lane.class, "laneView");
  Ivar bitmapField = class_getInstanceVariable(lane.class, "laneImg");
  if (!popup || !imageField || !bitmapField) return @{@"passed":@NO, @"reason":@"SDK view unavailable"};
  UIImageView *image = object_getIvar(lane, imageField);
  UIImage *bitmap = object_getIvar(lane, bitmapField), *shown = image.image;
  NSNumber *width = [lane valueForKey:@"laneBgWidth"];
  BOOL hidden = lane.hidden;
  NSMutableArray<KNLane_LaneInfo *> *lanes = [NSMutableArray new];
  for (NSUInteger index = 0; index < 4; index++) {
    KNLane_LaneInfo *info = [KNLane_LaneInfo new];
    [info setValue:@2 forKey:@"turnType"];
    [lanes addObject:info];
  }
  UIImage *source = [lane drawLanes:lanes type:0 nightMode:NO];
  object_setIvar(lane, bitmapField, source);
  image.image = source;
  lane.hidden = NO;
  [view layoutSubviews];
  CGRect laneFrame = [image convertRect:image.bounds toView:view], popupBounds = popup.bounds;
  // UIKit이 이어서 하위 뷰를 배치하는 순서
  [lane layoutSubviews];
  [popup layoutSubviews];
  CGRect laneAfter = [image convertRect:image.bounds toView:view], popupAfter = popup.bounds;
  object_setIvar(lane, bitmapField, bitmap);
  image.image = shown;
  [lane setValue:width forKey:@"laneBgWidth"];
  lane.hidden = hidden;
  [view setNeedsLayout];
  [view layoutIfNeeded];
  BOOL settled = source && !CGRectIsEmpty(laneFrame) && !CGRectIsEmpty(popupBounds) &&
      CGRectEqualToRect(laneFrame, laneAfter) && CGRectEqualToRect(popupBounds, popupAfter);
  return @{@"passed":@(settled), @"lane":NSStringFromCGRect(laneFrame), @"laneAfter":NSStringFromCGRect(laneAfter),
           @"popup":NSStringFromCGRect(popupBounds), @"popupAfter":NSStringFromCGRect(popupAfter)};
}

// 안내가 끝나면 지난 회전·차로·교차로 그림을 모두 숨기고, 다시 시작하면 SDK가 원하는 상태로 되돌린다.
static NSDictionary *CheckEndedGuidance(KNNaviRouteView *view, NSString *capture) {
  UIView *(^part)(const char *) = ^UIView *(const char *name) {
    Ivar field = class_getInstanceVariable(KNNaviView.class, name);
    return field ? object_getIvar(view, field) : nil;
  };
  UIView *center = part("centerDirectionView"), *junction = part("imgDirView"), *lane = part("laneView");
  if (!center || !junction || !lane) {
    return @{@"passed":@NO, @"reason":@"SDK view unavailable", @"center":@(center != nil), @"junction":@(junction != nil), @"lane":@(lane != nil)};
  }
  NSArray<UIView *> *parts = @[view.curDirView, view.nextDirView, center, lane, junction];
  void (^layout)(void) = ^{ [view setNeedsLayout]; [view layoutIfNeeded]; };
  NSArray *(^hidden)(void) = ^NSArray *{ return [parts valueForKey:@"hidden"]; };
  UIView *map = view.mapView.subviews.firstObject;
  layout();
  NSArray *before = hidden();
  CGRect mapBefore = map.frame;
  view.guidanceHidden = YES;
  layout();
  for (UIView *each in parts) each.hidden = NO; // SDK가 끝난 뒤에 다시 켜는 요청
  layout();
  BOOL hides = ![hidden() containsObject:@NO];
  BOOL vehicle = !view.mapView.hidden && ((KNMapView *)map).userLocation.isVisible;
  [view.mapView setNeedsLayout]; [view.mapView layoutIfNeeded];
  BOOL mapStays = CGRectEqualToRect(map.frame, mapBefore);
  CaptureGuide(view, capture);
  for (NSUInteger i = 0; i < parts.count; i++) parts[i].hidden = [before[i] boolValue];
  view.guidanceHidden = NO;
  layout();
  NSArray *after = hidden();
  BOOL restores = [after isEqualToArray:before];
  return @{@"passed":@(hides && vehicle && mapStays && restores), @"hides":@(hides), @"vehicle":@(vehicle), @"mapStays":@(mapStays),
           @"restores":@(restores), @"before":before, @"after":after, @"map":NSStringFromCGRect(mapBefore), @"mapAfter":NSStringFromCGRect(map.frame)};
}

// 도착하면 보호구역·버스전용차로 정보를 지우고, 새 안내가 같은 정보를 주면 다시 받는다.
static NSDictionary *CheckRoadSigns(KNNaviRouteView *view) {
  UIView *sign = [view valueForKey:@"speedLimitSign"];
  Class zoneClass = NSClassFromString(@"KNSafetyZone"), busClass = NSClassFromString(@"KNBusLane");
  SEL setZone = NSSelectorFromString(@"setSafetyZone:"), setBus = NSSelectorFromString(@"setBusLane:");
  if (!zoneClass || !busClass || ![sign respondsToSelector:setZone] || ![sign respondsToSelector:setBus])
    return @{@"passed":@NO, @"reason":@"SDK road sign API unavailable"};
  id zone = [zoneClass new], bus = [busClass new];
  void (^fill)(void) = ^{
    ((void (*)(id, SEL, id))objc_msgSend)(sign, setZone, zone);
    ((void (*)(id, SEL, id))objc_msgSend)(sign, setBus, bus);
  };
  BOOL (^has)(void) = ^BOOL { return [sign valueForKey:@"safetyZone"] == zone && [sign valueForKey:@"busLane"] == bus; };
  fill();
  BOOL filled = has();
  [view clearRoadSigns];
  BOOL clears = ![sign valueForKey:@"safetyZone"] && ![sign valueForKey:@"busLane"];
  fill();
  BOOL restores = has();
  [view clearRoadSigns];
  return @{@"passed":@(filled && clears && restores), @"filled":@(filled), @"clears":@(clears), @"restores":@(restores)};
}

static NSDictionary *CheckLandscapeJunctionSizePriority(void) {
  KNNaviRouteView *view = [[KNNaviRouteView alloc] initWithFrame:CGRectMake(0, 0, 560, 320)];
  view.junctionRailFrame = CGRectMake(530, 8, 24, 294);
  view.compactLaneFooterTop = 310;
  CAShapeLayer *turns = [CAShapeLayer layer];
  CGRect turn = CGRectMake(115, 0, 250, 94);
  turns.path = [UIBezierPath bezierPathWithRect:turn].CGPath;
  [view setValue:turns forKey:@"currentDirectionBacking"];

  CGRect native = CGRectMake(290, 8, 180, 180);
  CGRect button = CGRectMake(412, 142, 50, 38);
  CGRect vehicle = CGRectMake(320, 32, 60, 60);
  CGRect result = [view landscapeJunctionArtwork:native close:button vehicle:vehicle];
  BOOL keepsSize = CGRectEqualToRect((CGRect){CGPointZero, result.size}, (CGRect){CGPointZero, native.size});
  BOOL avoids = !CGRectIsEmpty(result) &&
      !CGRectIntersectsRect(result, CGRectInset(turn, -8, -8)) &&
      !CGRectIntersectsRect(result, CGRectInset(vehicle, -8, -8)) &&
      !CGRectIntersectsRect(result, CGRectInset(view.junctionRailFrame, -8, -8)) &&
      CGRectGetMaxY(result) <= view.compactLaneFooterTop - 8;

  CGRect blockingColumn = CGRectMake(0, 0, 200, 320);
  turns.path = [UIBezierPath bezierPathWithRect:blockingColumn].CGPath;
  view.junctionRailFrame = CGRectMake(400, 8, 24, 294);
  CGRect large = CGRectMake(200, 8, 240, 240);
  CGRect small = [view landscapeJunctionArtwork:large close:CGRectMake(382, 202, 50, 38) vehicle:CGRectNull];
  BOOL shrinksToAvailable = fabs(CGRectGetWidth(small) - 182) < 0.1 &&
      fabs(CGRectGetHeight(small) - CGRectGetWidth(small)) < 0.1;

  turns.path = [UIBezierPath bezierPathWithRect:CGRectMake(0, 0, 290, 320)].CGPath;
  view.junctionRailFrame = CGRectMake(400, 230, 24, 72);
  CGRect aboveRail = [view landscapeJunctionArtwork:native close:button vehicle:CGRectNull];
  BOOL usesRailGap = CGSizeEqualToSize(aboveRail.size, native.size) &&
      CGRectGetMaxY(aboveRail) <= 220 && CGRectGetMaxX(aboveRail) > 400;
  view.junctionRailFrame = CGRectZero;
  CGRect withoutRail = [view landscapeJunctionArtwork:native close:button vehicle:CGRectNull];
  BOOL fitsWithoutRail = CGSizeEqualToSize(withoutRail.size, native.size) && CGRectGetMaxX(withoutRail) == 560;
  view.compactLaneFooterTop = 30;
  BOOL tooShortForClose = CGRectIsNull([view landscapeJunctionArtwork:native close:button vehicle:CGRectNull]);

  return @{@"passed":@(keepsSize && avoids && shrinksToAvailable && usesRailGap && fitsWithoutRail && tooShortForClose),
     @"natural":NSStringFromCGRect(native), @"openPocket":NSStringFromCGRect(result),
     @"keepsSize":@(keepsSize), @"clearance":@(avoids), @"small":NSStringFromCGRect(small),
     @"shrinksToAvailable":@(shrinksToAvailable), @"aboveRail":NSStringFromCGRect(aboveRail),
     @"usesRailGap":@(usesRailGap), @"fitsWithoutRail":@(fitsWithoutRail), @"tooShortForClose":@(tooShortForClose)};
}

static void CheckLandscapeJunction(KNNaviRouteView *routeView, UIView *host, KNNaviBottomPanel *panel,
                                   KNNaviTrafficBar *bar, KNLocation *location, void (^done)(NSDictionary *)) {
  Ivar popupField = class_getInstanceVariable(KNNaviView.class, "imgDirView");
  UIView *popup = popupField ? object_getIvar(routeView, popupField) : nil;
  Ivar imageField = class_getInstanceVariable(popup.class, "imgView");
  Ivar closeField = class_getInstanceVariable(popup.class, "closeBtn");
  if (!imageField || !closeField || CGRectGetWidth(host.bounds) <= CGRectGetHeight(host.bounds)) {
    done(@{@"passed":@NO, @"reason":@"landscape SDK geometry unavailable"});
    return;
  }
  UIImageView *image = object_getIvar(popup, imageField);
  UIViewContentMode contentMode = image.contentMode;
  UIButton *close = object_getIvar(popup, closeField);
  UIView *meter = [routeView valueForKey:@"speedMeter"];
  UIView *limit = [routeView valueForKey:@"speedLimitSign"];
  UILabel *label = (UILabel *)meter.subviews.firstObject;
  // 앞에서 사용한 GPS 표본의 만료 시각이 가로 레이아웃 검증에 개입하지 않게 한다.
  [routeView setValue:nil forKey:@"lastSpeedAt"];
  [meter setCurGPSData:nil];
  [popup setImgDirection:nil];
  [host layoutIfNeeded];
  BOOL blank = popup.hidden && !image.image;
  BOOL directionInsets = CheckDirectionCardInsets(routeView);
  CGRect drawingFrame = bar.frame;
  CGRect initial = CGRectInset(drawingFrame, 2, 2);
  CGFloat panelBottom = CGRectGetMaxY(panel.frame);
  CGFloat footerTop = CGRectGetMaxY(host.bounds) - host.safeAreaInsets.bottom - 48;
  BOOL dockedFooter = panel.collapsedHeight == 48 && fabs(panelBottom - CGRectGetMaxY(host.bounds)) < 0.5 &&
      fabs(routeView.compactLaneFooterTop - footerTop) < 0.5 && fabs(CGRectGetMaxY(initial) - (footerTop - 8)) < 0.5;
  CGRect reservedImage = routeView.reservedJunctionArtworkFrame;
  CGRect reservedClose = routeView.reservedJunctionCloseFrame;
  CGPoint speedAnchor = routeView.landscapeSpeedAnchor;
  CGRect safe = UIEdgeInsetsInsetRect(host.bounds, routeView.guidanceSafeAreaInsets);
  CGRect expected = KNNaviTrafficBarFrame(safe, CGRectGetMinY(safe), CGRectGetMaxY(initial) + 8, YES);
  CGSize size = CGSizeMake(180, 300);
  UIImage *fixture = [[[UIGraphicsImageRenderer alloc] initWithSize:size]
      imageWithActions:^(UIGraphicsImageRendererContext *context) {
        [UIColor.systemIndigoColor setFill];
        UIRectFill((CGRect){CGPointZero, size});
      }];
  [popup setImgDirection:[[KNImageDirection alloc] initWithRgIdx:0 location:location directionImg:fixture]];
  [popup show:YES];
  dispatch_after(dispatch_time(DISPATCH_TIME_NOW, 350 * NSEC_PER_MSEC), dispatch_get_main_queue(), ^{
    CGRect shown = bar.frame;
    CGRect imageFrame = JunctionArtworkFrame(image, routeView);
    CGRect closeFrame = JunctionArtworkFrame(close, routeView);
    BOOL geometry = !CGRectIsEmpty(initial) && !CGRectIsEmpty(reservedImage) && !CGRectIsEmpty(reservedClose) &&
        CGRectEqualToRect(drawingFrame, KNNaviTrafficBarDrawingFrame(expected)) && CGRectEqualToRect(drawingFrame, shown) &&
        CGRectEqualToRect(imageFrame, routeView.reservedJunctionArtworkFrame) &&
        CGRectEqualToRect(closeFrame, routeView.reservedJunctionCloseFrame);
    KNMapView *map = (KNMapView *)routeView.mapView.subviews.firstObject;
    KNMapUserLocation *vehicle = map.userLocation;
    CGPoint mapPoint = [map katecToScreen:vehicle.coordinate];
    CGSize icon = vehicle.icon.size;
    CGRect marker = [map convertRect:CGRectMake(mapPoint.x - icon.width / 2, mapPoint.y - icon.height / 2,
        icon.width, icon.height) toView:routeView];
    BOOL vehicleSize = fabs(CGRectGetWidth(marker) - 60) < 0.5 && fabs(CGRectGetHeight(marker) - 60) < 0.5 &&
        [routeView.vehicleImages containsObject:vehicle.icon];
    BOOL vehicleClear = vehicle.isVisible && CGRectGetWidth(marker) > 0 &&
        !CGRectIntersectsRect(marker, imageFrame) && !CGRectIntersectsRect(marker, closeFrame);
    BOOL limitHidden = limit.hidden;
    BOOL insideSafeArea = CGRectContainsRect(safe, imageFrame) && CGRectContainsRect(imageFrame, closeFrame) &&
        CGRectGetMaxY(imageFrame) <= routeView.compactLaneFooterTop - 8 + .1;
    BOOL railGap = !CGRectIntersectsRect(imageFrame, CGRectInset(drawingFrame, -7.9, -7.9));
    BOOL vehicleGap = !CGRectIntersectsRect(imageFrame, CGRectInset(marker, -7.9, -7.9));
    CAShapeLayer *current = [routeView valueForKey:@"currentDirectionBacking"];
    CAShapeLayer *next = [routeView valueForKey:@"nextDirectionBacking"];
    BOOL turnClear = (!current.path || !CGRectIntersectsRect(imageFrame, CGRectInset(CGPathGetBoundingBox(current.path), -7.9, -7.9))) &&
        (!next.opacity || !next.path || !CGRectIntersectsRect(imageFrame, CGRectInset(CGPathGetBoundingBox(next.path), -7.9, -7.9)));
    CGSize nativeSize = [[routeView valueForKey:@"nativeJunctionArtwork"] CGRectValue].size;
    BOOL originalAspect = image.contentMode == contentMode && nativeSize.height > 0 &&
        fabs(CGRectGetWidth(imageFrame) - CGRectGetHeight(imageFrame) * nativeSize.width / nativeSize.height) < 0.5;
    CGRect originalButton = [[routeView valueForKey:@"nativeJunctionClose"] CGRectValue];
    BOOL closeSizePreserved = fabs(CGRectGetWidth(closeFrame) - CGRectGetWidth(originalButton)) < 0.5 &&
        fabs(CGRectGetHeight(closeFrame) - CGRectGetHeight(originalButton)) < 0.5;
    BOOL speedStable = CGPointEqualToPoint(speedAnchor, routeView.landscapeSpeedAnchor);
    BOOL closeTouchable = YES;
    CGRect target = CGRectInset(close.bounds, 1, 1);
    CGPoint points[] = {
      CGPointMake(CGRectGetMidX(target), CGRectGetMidY(target)),
      target.origin, CGPointMake(CGRectGetMaxX(target), CGRectGetMaxY(target)),
    };
    for (NSUInteger index = 0; index < sizeof(points) / sizeof(points[0]); index++) {
      UIView *hit = [host hitTest:[close convertPoint:points[index] toView:host] withEvent:nil];
      closeTouchable = closeTouchable && (hit == close || [hit isDescendantOfView:close]);
    }
    CaptureGuide(host, @"traffic-landscape-junction.png");
    ProbeSpeedGPS *valid = [ProbeSpeedGPS new];
    valid.probeTimestamp = [NSDate dateWithTimeIntervalSinceNow:-0.1];
    valid.probeValid = YES;
    valid.probeSpeed = 25;
    [meter setCurGPSData:valid];
    [routeView layoutJunctionImage];
    CGRect withTwoDigits = JunctionArtworkFrame(image, routeView);
    BOOL twoDigitSpeedClear = [label.text isEqualToString:@"25"] &&
        !CGRectIntersectsRect(withTwoDigits, CGRectInset(meter.frame, -7.9, -7.9));
    ProbeSpeedGPS *tripleDigit = [ProbeSpeedGPS new];
    tripleDigit.probeTimestamp = [NSDate date];
    tripleDigit.probeValid = YES;
    tripleDigit.probeSpeed = 105;
    [meter setCurGPSData:tripleDigit];
    [routeView layoutJunctionImage];
    CGRect withSpeed = JunctionArtworkFrame(image, routeView);
    BOOL speedClear = [label.text isEqualToString:@"105"] &&
        !CGRectIntersectsRect(withSpeed, CGRectInset(meter.frame, -7.9, -7.9)) &&
        CGRectEqualToRect(bar.frame, drawingFrame);
    limit.hidden = NO;
    [routeView layoutJunctionImage];
    CGRect withLimit = JunctionArtworkFrame(image, routeView);
    BOOL limitClear = !CGRectIsEmpty(limit.frame) &&
        !CGRectIntersectsRect(withLimit, CGRectInset(limit.frame, -7.9, -7.9)) &&
        CGRectEqualToRect(bar.frame, drawingFrame);
    BOOL fixedPicture = CGRectEqualToRect(imageFrame, withTwoDigits) && CGRectEqualToRect(imageFrame, withSpeed) &&
        (CGRectIntersectsRect(imageFrame, CGRectInset(limit.frame, -8, -8)) || CGRectEqualToRect(imageFrame, withLimit));
    limit.hidden = limitHidden;
    CGFloat normalFooter = routeView.compactLaneFooterTop;
    routeView.compactLaneFooterTop = CGRectGetMinY(safe) + 20;
    [routeView layoutJunctionImage];
    BOOL suppressesWhenTooSmall = popup.hidden;
    routeView.compactLaneFooterTop = normalFooter;
    [routeView layoutJunctionImage];
    BOOL recoversWhenRoomReturns = !popup.hidden && !CGRectIsEmpty(routeView.reservedJunctionArtworkFrame) &&
        CGSizeEqualToSize(closeFrame.size, JunctionArtworkFrame(close, routeView).size);
    [close sendActionsForControlEvents:UIControlEventTouchUpInside];
    dispatch_after(dispatch_time(DISPATCH_TIME_NOW, 350 * NSEC_PER_MSEC), dispatch_get_main_queue(), ^{
      BOOL closed = (popup.hidden || popup.alpha <= 0.01) && CGRectEqualToRect(bar.frame, drawingFrame);
      done(@{@"passed":@(blank && directionInsets && dockedFooter && geometry && insideSafeArea && railGap && turnClear && vehicleSize && vehicleClear && vehicleGap && fixedPicture && speedStable && originalAspect && closeSizePreserved &&
          twoDigitSpeedClear && speedClear && limitClear && closeTouchable && closed && suppressesWhenTooSmall && recoversWhenRoomReturns), @"blank":@(blank),
          @"dockedFooter":@(dockedFooter), @"directionInsets":@(directionInsets), @"initial":NSStringFromCGRect(initial), @"shown":NSStringFromCGRect(shown), @"closedFrame":NSStringFromCGRect(bar.frame),
          @"artwork":NSStringFromCGRect(imageFrame), @"close":NSStringFromCGRect(closeFrame), @"expected":NSStringFromCGRect(expected),
          @"geometry":@(geometry), @"vehicleSize":@(vehicleSize), @"vehicleClear":@(vehicleClear), @"marker":NSStringFromCGRect(marker),
          @"withTwoDigits":NSStringFromCGRect(withTwoDigits), @"withSpeed":NSStringFromCGRect(withSpeed),
          @"withLimit":NSStringFromCGRect(withLimit), @"vehicleGap":@(vehicleGap), @"insideSafeArea":@(insideSafeArea),
          @"railGap":@(railGap), @"turnClear":@(turnClear), @"fixedPicture":@(fixedPicture),
          @"nativeSize":NSStringFromCGSize(nativeSize),
          @"originalAspect":@(originalAspect), @"closeSizePreserved":@(closeSizePreserved),
          @"twoDigitSpeedClear":@(twoDigitSpeedClear), @"speedClear":@(speedClear), @"limitClear":@(limitClear), @"speedStable":@(speedStable), @"speedAnchor":NSStringFromCGPoint(speedAnchor),
          @"closeTouchable":@(closeTouchable), @"closed":@(closed),
          @"suppressesWhenTooSmall":@(suppressesWhenTooSmall), @"recoversWhenRoomReturns":@(recoversWhenRoomReturns)});
    });
  });
}

static BOOL CheckManeuverTitles(void) {
  return [KNNaviManeuverTitle(KNRGCode_Straight, KNRGCode_RightTurn, 1) isEqualToString:@"직진 후 우회전"] &&
      [KNNaviManeuverTitle(KNRGCode_Straight, KNRGCode_RightTurn, 80) isEqualToString:@"직진 후 우회전"] &&
      [KNNaviManeuverTitle(KNRGCode_Straight, KNRGCode_RightTurn, 81) isEqualToString:@"직진"] &&
      [KNNaviManeuverTitle(KNRGCode_Straight, KNRGCode_RightTurn, 0) isEqualToString:@"직진"] &&
      [KNNaviManeuverTitle(KNRGCode_Straight, KNRGCode_RightDirection, 40) isEqualToString:@"직진"] &&
      [KNNaviManeuverTitle(KNRGCode_LeftTurn, KNRGCode_RightTurn, 40) isEqualToString:@"좌회전"] &&
      [KNNaviManeuverTitle(KNRGCode_RightTurn, KNRGCode_Straight, 0) isEqualToString:@"우회전"] &&
      [KNNaviManeuverTitle(KNRGCode_OverPath, KNRGCode_Straight, 0) isEqualToString:@"고가차도 진입"] &&
      [KNNaviManeuverTitle(KNRGCode_UnderPath, KNRGCode_Straight, 0) isEqualToString:@"지하차도 진입"] &&
      [KNNaviManeuverTitle(KNRGCode_UnderPathSide, KNRGCode_Straight, 0) isEqualToString:@"지하차도 옆길"] &&
      [KNNaviManeuverTitle(KNRGCode_Tunnel, KNRGCode_Straight, 0) isEqualToString:@"터널 진입"] &&
      [KNNaviManeuverTitle(KNRGCode_LeftTunnelSide, KNRGCode_Straight, 0) isEqualToString:@"터널 옆길"] &&
      [KNNaviManeuverTitle(KNRGCode_RightOverPathSide, KNRGCode_Straight, 0) isEqualToString:@"고가차도 옆길"] &&
      [KNNaviManeuverTitle(KNRGCode_LeftUnderPath, KNRGCode_Straight, 0) isEqualToString:@"지하차도 진입"] &&
      KNNaviManeuverTitle(KNRGCode_Direction_1, KNRGCode_Straight, 0) == nil &&
      [KNNaviManeuverTitle(KNRGCode_Via, KNRGCode_Straight, 0) isEqualToString:@"경유지"] &&
      [KNNaviManeuverTitle((KNRGCode)1029, KNRGCode_Straight, 0) isEqualToString:@"경유지"] &&
      KNNaviManeuverTitle((KNRGCode)1028, KNRGCode_Straight, 0) == nil &&
      [KNNaviManeuverTitle(KNRGCode_RotaryDirection_12, KNRGCode_Straight, 0) isEqualToString:@"로터리 통과"] &&
      [KNNaviManeuverTitle(KNRGCode_RoundaboutDirection_12, KNRGCode_Straight, 0) isEqualToString:@"회전교차로"] &&
      [KNNaviManeuverTitle(KNRGCode_UTurn, KNRGCode_Straight, 0) isEqualToString:@"유턴"];
}

@interface ManeuverDirectionProbe : NSObject
@property(nonatomic) KNRGCode rgCode;
@property(nonatomic, strong) KNLocation *location;
@property(nonatomic, copy) NSString *nodeName;
@property(nonatomic, copy) NSArray<NSString *> *directionNames;
@end
@implementation ManeuverDirectionProbe @end

@interface ManeuverGuideProbe : NSObject
@property(nonatomic, strong) ManeuverDirectionProbe *curDirection;
@property(nonatomic, strong) ManeuverDirectionProbe *nextDirection;
@end
@implementation ManeuverGuideProbe @end

// GPS가 끊긴 동안 실제 SDK 카드가 비거나 다른 거리로 바뀌어도 마지막 위치에서 잰 거리를 되살리는지 확인한다.
static NSDictionary *CheckHeldTurnDistance(KNNaviRouteView *view, KNRoute *route, NSString *capture) {
  UIView *banner = view.curDirView;
  KNLocation *origin = route.mainRoadList.firstObject.fromLocation;
  KNDirection *turn = nil, *after = nil;
  for (KNDirection *direction in route.mainDirectionList) {
    if (direction.rgCode == KNRGCode_Start) continue;
    if (!turn) turn = direction;
    else { after = direction; break; }
  }
  if (banner.subviews.count < 3 || !origin || !turn || !after) return @{@"passed": @NO};
  UILabel *label = (UILabel *)banner.subviews[2];
  KNDirection *savedDirection = [banner valueForKey:@"direction"];
  NSAttributedString *savedDistance = label.attributedText.copy;
  id savedTitle = [view valueForKey:@"maneuverTitle"], savedStatus = [view valueForKey:@"maneuverStatus"];
  void (^layout)(void) = ^{ [banner setNeedsLayout]; [view setNeedsLayout]; [view layoutIfNeeded]; [banner layoutIfNeeded]; };
  ManeuverGuideProbe *guide = [ManeuverGuideProbe new];
  guide.curDirection = (ManeuverDirectionProbe *)turn;
  guide.nextDirection = (ManeuverDirectionProbe *)after;
  void (^update)(KNLocation *) = ^(KNLocation *position) {
    [view updateManeuverWithGuide:(KNGuide_Route *)guide recentGuide:nil route:route position:position status:nil];
    layout();
  };
  [view holdTurn:(id)guide from:origin];
  update(origin);
  NSString *expected = label.text.copy ?: @"";
  UILabel *visible = view.mapDetached ? [view valueForKey:@"browsingDistance"] : label;
  BOOL shown = expected.length && visible.alpha == 1 && !visible.hidden && [visible.text isEqualToString:expected];
  CaptureGuide(view, capture);
  // 다른 위치로 거리가 바뀐 카드도 유지하는 위치의 거리로 돌아온다.
  [view.curDirView setCurLocation:[origin locationAfterDist:[origin distToLocation:turn.location] / 2]];
  NSString *moved = label.text.copy ?: @"";
  [view holdTurn:(id)guide from:origin];
  update(origin);
  BOOL restores = ![moved isEqualToString:expected] && [label.text isEqualToString:expected];
  label.text = nil;
  update(origin);
  BOOL refills = [label.text isEqualToString:expected] && [[view valueForKey:@"maneuverTitle"] length];
  // 위치가 없어 거리를 잴 수 없으면 거리 없는 회전 대신 카드를 비운다.
  label.text = nil;
  update(nil);
  BOOL fallsBack = ![view valueForKey:@"maneuverTitle"] && ![view valueForKey:@"maneuverStatus"] &&
      !((CAShapeLayer *)banner.layer.mask).path;
  [banner setValue:savedDirection forKey:@"direction"];
  label.attributedText = savedDistance;
  [view setValue:savedTitle forKey:@"maneuverTitle"];
  [view setValue:savedStatus forKey:@"maneuverStatus"];
  layout();
  return @{@"passed": @(shown && restores && refills && fallsBack), @"shown": @(shown), @"restores": @(restores),
           @"refills": @(refills), @"fallsBack": @(fallsBack), @"distance": expected, @"moved": moved};
}

// 보일 정보가 없을 때 카드 모양·그림자·다음 회전이 함께 사라지고, 지도 배치는 그대로이며 전환 없이 다시 나타나는지 확인한다.
static NSDictionary *CheckHiddenTurnCard(KNNaviRouteView *view, KNRoute *route, NSString *hiddenCapture, NSString *goalCapture) {
  UIView *banner = view.curDirView;
  CAShapeLayer *mask = (CAShapeLayer *)banner.layer.mask;
  CAShapeLayer *backing = [view valueForKey:@"currentDirectionBacking"], *next = [view valueForKey:@"nextDirectionBacking"];
  UIView *status = [view valueForKey:@"directionStatusBackground"];
  UILabel *label = (UILabel *)banner.subviews[2];
  KNLocation *origin = route.mainRoadList.firstObject.fromLocation;
  KNDirection *turn = nil;
  for (KNDirection *direction in route.mainDirectionList) if (!turn && direction.rgCode != KNRGCode_Start) turn = direction;
  if (!mask || !origin || !turn || !label) return @{@"passed": @NO};
  KNDirection *savedDirection = [banner valueForKey:@"direction"];
  NSAttributedString *savedDistance = label.attributedText.copy;
  id savedTitle = [view valueForKey:@"maneuverTitle"], savedStatus = [view valueForKey:@"maneuverStatus"];
  id savedNext = [view valueForKey:@"nextDirectionUnconfirmed"];
  void (^layout)(void) = ^{ [view layoutIfNeeded]; [banner layoutIfNeeded]; };
  ManeuverGuideProbe *guide = [ManeuverGuideProbe new];
  guide.curDirection = (ManeuverDirectionProbe *)turn;
  [view holdTurn:(id)guide from:origin];
  [view updateManeuverWithGuide:(KNGuide_Route *)guide recentGuide:nil route:route position:origin status:nil];
  layout();
  // 긴 이름 대신 쓸 짧은 문구는 항상 그 지점의 동작 이름이다.
  NSString *action = KNNaviManeuverTitle(turn.rgCode, 0, 0);
  BOOL fallback = !action || [[view valueForKey:@"maneuverFallback"] isEqualToString:action];
  CGRect card = mask.frame, map = view.mapView.subviews.firstObject.frame, statusFrame = status.frame;
  CGPoint center = CGPointMake(CGRectGetMidX(card), CGRectGetMidY(card));
  BOOL touchesCard = [[view hitTest:[banner convertPoint:center toView:view] withEvent:nil] isDescendantOfView:banner];

  [view updateManeuverWithGuide:nil recentGuide:nil route:route position:nil status:nil];
  layout();
  BOOL hidden = !mask.path && backing.opacity == 0 && !backing.path && next.opacity == 0 && view.nextDirView.alpha == 0;
  BOOL mapReceivesTouch = ![[view hitTest:[banner convertPoint:center toView:view] withEvent:nil] isDescendantOfView:banner];
  BOOL steady = !banner.hidden && CGRectEqualToRect(map, view.mapView.subviews.firstObject.frame) &&
      !status.hidden && CGRectEqualToRect(statusFrame, status.frame);
  CaptureGuide(view, hiddenCapture);
  // 숨은 동안 둘러보기 전환이 겹쳐도 이전 카드가 줄어드는 모습이 보이지 않는다.
  [view setValue:@YES forKey:@"directionTransitionPending"];
  [banner setNeedsLayout];
  layout();
  BOOL still = !mask.path && !mask.animationKeys.count && !backing.animationKeys.count;

  [view updateManeuverWithGuide:(KNGuide_Route *)guide recentGuide:nil route:route position:origin status:nil];
  layout();
  UILabel *returned = view.mapDetached ? [view valueForKey:@"browsingDistance"] : label;
  BOOL returns = mask.path && CGRectEqualToRect(card, mask.frame) && backing.opacity == 1 && returned.alpha == 1 &&
      !banner.subviews[1].hidden && !mask.animationKeys.count;

  // 목록에 목적지조차 없을 때: 거리와 ‘목적지’만 보이고 이전 화살표는 숨긴다.
  [view showPlace:nil fallback:@"목적지" atDistance:12500];
  layout();
  UILabel *maneuver = [view valueForKey:view.mapDetached ? @"browsingManeuver" : @"drivingManeuver"];
  UILabel *distance = view.mapDetached ? [view valueForKey:@"browsingDistance"] : label;
  BOOL goal = [distance.text isEqualToString:@"12km"] && distance.alpha == 1 && [maneuver.text isEqualToString:@"목적지"] &&
      banner.subviews[1].hidden && next.opacity == 0 &&
      CGRectContainsRect(mask.frame, [distance convertRect:distance.bounds toView:banner]) &&
      distance.attributedText.size.width <= CGRectGetWidth(distance.bounds) + 1 &&
      (view.mapDetached || (fabs(CGRectGetMinX([distance convertRect:distance.bounds toView:banner]) -
                                 CGRectGetMinX([maneuver convertRect:maneuver.bounds toView:banner])) < .5 &&
                            CGRectGetWidth(distance.bounds) <= distance.attributedText.size.width + 1));
  CaptureGuide(view, goalCapture);

  [banner setValue:savedDirection forKey:@"direction"];
  label.attributedText = savedDistance;
  [view setValue:savedTitle forKey:@"maneuverTitle"];
  [view setValue:savedStatus forKey:@"maneuverStatus"];
  [view setValue:savedNext forKey:@"nextDirectionUnconfirmed"];
  [view setValue:@NO forKey:@"maneuverArrowHidden"];
  [banner setNeedsLayout]; [view setNeedsLayout];
  layout();
  return @{@"passed": @(fallback && touchesCard && hidden && mapReceivesTouch && steady && still && returns && goal), @"touchesCard": @(touchesCard), @"fallback": @(fallback),
           @"hidden": @(hidden), @"mapReceivesTouch": @(mapReceivesTouch), @"steady": @(steady), @"still": @(still),
           @"returns": @(returns), @"goal": @(goal), @"goalText": distance.text ?: @""};
}

// SDK가 경유지에 붙인 옛 번호 대신 "경유지"만 카드에 보이는지 확인한다.
static NSDictionary *CheckWaypointCard(KNNaviRouteView *view, KNRoute *route, NSString *capture) {
  UILabel *maneuver = [view valueForKey:@"drivingManeuver"];
  id savedTitle = [view valueForKey:@"maneuverTitle"], savedStatus = [view valueForKey:@"maneuverStatus"];
  void (^layout)(void) = ^{ [view.curDirView setNeedsLayout]; [view setNeedsLayout]; [view layoutIfNeeded]; [view.curDirView layoutIfNeeded]; };
  ManeuverDirectionProbe *via = [ManeuverDirectionProbe new];
  via.rgCode = (KNRGCode)1029;
  via.location = route.mainRoadList.firstObject.fromLocation;
  via.nodeName = @"경유지1";
  via.directionNames = @[@"경유지1"];
  ManeuverGuideProbe *guide = [ManeuverGuideProbe new];
  guide.curDirection = via;
  [view updateManeuverWithGuide:(KNGuide_Route *)guide recentGuide:nil route:route position:nil status:nil];
  layout();
  NSString *title = maneuver.text.copy ?: @"";
  CaptureGuide(view, capture);
  [view setValue:savedTitle forKey:@"maneuverTitle"];
  [view setValue:savedStatus forKey:@"maneuverStatus"];
  layout();
  return @{@"passed": @([title isEqualToString:@"경유지"]), @"title": title};
}

// 콜백 전에 읽은 지시를 실제 SDK 카드에 그리고, 다른 경로나 지난 지시는 거부한다.
static NSDictionary *CheckRecoveredDirection(KNNaviRouteView *view, KNRoute *route, KNRoute *otherRoute,
                                             KNLocation *origin, KNLocation *foreignOrigin) {
  UIView *banner = view.curDirView;
  UIView *icon = banner.subviews[1];
  UILabel *distance = (UILabel *)banner.subviews[2];
  UILabel *maneuver = [view valueForKey:@"drivingManeuver"];
  id savedDirection = [banner valueForKey:@"direction"];
  KNLocation *savedLocation = view.curDirView.curLocation;
  NSMutableArray *steps = [NSMutableArray new];
  BOOL drawn = YES;
  ManeuverGuideProbe *stored = [ManeuverGuideProbe new];
  // ‘출발’은 다른 지시가 그려진 카드에 마지막으로 넣고, 앱처럼 출발점을 현재 위치로 쓴다.
  NSPredicate *isStart = [NSPredicate predicateWithBlock:^BOOL(KNDirection *direction, NSDictionary *bindings) {
    return direction.rgCode == KNRGCode_Start;
  }];
  NSArray<KNDirection *> *starts = [route.mainDirectionList filteredArrayUsingPredicate:isStart];
  NSArray<KNDirection *> *turns = [route.mainDirectionList filteredArrayUsingPredicate:[NSCompoundPredicate notPredicateWithSubpredicate:isStart]];
  for (KNDirection *direction in [turns arrayByAddingObjectsFromArray:starts]) {
    SInt32 before = MIN(route.totalDist, [route remainDistFromLocation:direction.location] + 15);
    KNLocation *position = direction.rgCode == KNRGCode_Start ? direction.location : [origin locationAfterDist:route.totalDist - before];
    stored.curDirection = (id)direction;
    [view updateManeuverWithGuide:nil recentGuide:(KNGuide_Route *)stored route:route position:position status:KNNaviReroutingStatus];
    [banner layoutIfNeeded];
    BOOL pass = [banner valueForKey:@"direction"] == direction && !icon.hidden && icon.alpha > 0 && distance.alpha == 1 &&
        distance.text.length && ![maneuver.text isEqualToString:KNNaviReroutingStatus] && view.nextDirView.alpha == 0 &&
        ((CALayer *)[view valueForKey:@"nextDirectionBacking"]).opacity == 0 && KNNaviRouteContainsDirection(route, direction);
    drawn = drawn && pass;
    [steps addObject:@{@"code":@(direction.rgCode), @"title":maneuver.text ?: @"", @"distance":distance.text ?: @"", @"passed":@(pass)}];
    if (steps.count == 1) CaptureGuide(view, @"current-turn-recovered.png");
  }
  BOOL (^rejected)(KNDirection *, KNLocation *) = ^BOOL(KNDirection *direction, KNLocation *position) {
    stored.curDirection = (id)direction;
    [view updateManeuverWithGuide:nil recentGuide:(KNGuide_Route *)stored route:route position:position status:KNNaviReroutingStatus];
    [banner layoutIfNeeded];
    return [maneuver.text isEqualToString:KNNaviReroutingStatus] && distance.alpha == 0 && (icon.hidden || icon.alpha == 0);
  };
  KNDirection *foreignTurn = otherRoute.mainDirectionList.lastObject;
  KNDirection *firstTurn = route.mainDirectionList.count > 1 ? route.mainDirectionList[1] : nil;
  BOOL rejectsForeign = rejected(foreignTurn, origin) && rejected(foreignTurn, foreignOrigin) &&
      !KNNaviRouteContainsDirection(route, foreignTurn);
  BOOL rejectsPassed = firstTurn && rejected(firstTurn, [origin locationAfterDist:route.totalDist - 5]);
  [banner setValue:savedDirection forKey:@"direction"];
  if (savedLocation) [view.curDirView setCurLocation:savedLocation];
  return @{@"passed":@(drawn && turns.count && starts.count && rejectsForeign && rejectsPassed), @"steps":steps,
           @"rejectsForeign":@(rejectsForeign), @"rejectsPassed":@(rejectsPassed)};
}

// 고정 문구와 SDK가 줄 수 있는 긴 이름을 모두 넣어, 말줄임이나 잘림 없이 카드 안에 다 보이는지 확인한다.
static NSDictionary *CheckLongManeuvers(KNNaviRouteView *view, NSString *orientation) {
  UIView *banner = view.curDirView;
  CALayer *mask = banner.layer.mask;
  UILabel *source = (UILabel *)banner.subviews[2];
  CAShapeLayer *nextBacking = [view valueForKey:@"nextDirectionBacking"];
  if (!mask) return @{@"passed": @NO};
  id savedTitle = [view valueForKey:@"maneuverTitle"], savedStatus = [view valueForKey:@"maneuverStatus"];
  id savedFallback = [view valueForKey:@"maneuverFallback"];
  id savedNext = [view valueForKey:@"nextDirectionUnconfirmed"], savedArrow = [view valueForKey:@"maneuverArrowHidden"];
  NSAttributedString *savedDistance = source.attributedText.copy;

  // 이름마다 화면에 보여도 되는 표기를 긴 것부터 둔다. 화면에는 폭에 들어가는 첫 표기만 나와야 한다.
  NSMutableArray<NSArray<NSString *> *> *cases = [NSMutableArray new];
  for (NSInteger code = 0; code <= 1100; code++) {
    ManeuverDirectionProbe *point = [ManeuverDirectionProbe new];
    point.rgCode = (KNRGCode)code;
    NSString *title = KNNaviDirectionTitle((KNDirection *)point, 0, 0);
    if (title && ![cases containsObject:@[title]]) [cases addObject:@[title]];
  }
  NSUInteger fixed = cases.count;
  [cases addObject:@[KNNaviManeuverTitle(KNRGCode_Straight, KNRGCode_RightTurn, 80)]];
  [cases addObjectsFromArray:@[
    @[@"성수대교 방면"],
    @[@"3·1로 방면"],
    @[@"강남순환도시고속도로 방면", @"강남순환도시고속도로"],
    @[@"수도권제1순환고속도로 판교방향 방면", @"수도권제1순환고속도로 판교방향", @"수도권제1순환고속도로"],
    @[@"세종대로사거리(광화문역, 5번 출구 앞) 방면", @"세종대로사거리 방면", @"세종대로사거리"],
    @[@"올림픽대로, 강변북로, 동부간선도로 방면", @"올림픽대로 방면", @"올림픽대로"],
    @[@"동작대교·반포대교·한남대교·성수대교 방면", @"동작대교 방면", @"동작대교"],
    @[@"동대문역사문화공원역교차로(을지로 방향)", @"동대문역사문화공원역교차로"],
    @[@"시청역 5번 출구 앞 교차로", @"시청역 5번 출구 앞", @"시청역 5번 출구", @"시청역"],
    @[@"띄어쓰기없이아주길게이어지는교차로이름이라나눌곳없음"],
    @[@"동작이름도모르는아주길게이어지는교차로이름이라나눌곳없음"],
  ]];
  // 어떤 표기도 안 들어가면 짧은 동작 이름, 동작 이름도 없으면 ‘다음 지점’이 나와야 한다.
  NSArray<NSString *> *actions = @[@"고속도로 출구", @"우회전", @"우측 출구", @"9시 방향"];
  NSMutableArray *failed = [NSMutableArray new];
  NSMutableDictionary *shown = [NSMutableDictionary new];
  UIView *speed = [view valueForKey:@"speedMeter"], *sign = [view valueForKey:@"speedLimitSign"];
  // 문구 크기는 SDK 글꼴에 글자 크기 설정(최대 1.15배)을 곱한 값이고, 카드가 한도까지 넓어진 뒤에만 줄어든다.
  UILabel *road = (UILabel *)[banner.subviews[3] subviews].firstObject;
  CGFloat scale = [UIFontMetrics.defaultMetrics scaledValueForValue:100 compatibleWithTraitCollection:view.traitCollection] / 100;
  CGFloat fullSize = MAX(16, road.font.pointSize * MIN(1.15, MAX(1, scale)));
  BOOL landscape = CGRectGetWidth(view.bounds) > CGRectGetHeight(view.bounds);
  CGFloat nextWidth = 0;
  NSValue *centerTurn = nil;
  for (NSNumber *browsing in @[@NO, @YES]) {
    [view naviMapView:view.mapView mapState:browsing.boolValue ? MapState_Panning : MapState_CurPos];
    UILabel *maneuver = [view valueForKey:browsing.boolValue ? @"browsingManeuver" : @"drivingManeuver"];
    UILabel *distance = browsing.boolValue ? [view valueForKey:@"browsingDistance"] : source;
    CGFloat shortHeight = 0, shortSpeed = 0;
    for (NSInteger index = -3; index < (NSInteger)cases.count; index++) {
      // -3: 짧은 제목의 기준 높이, -2~-1: 회전 없이 상태만 보이는 카드
      BOOL status = index == -2 || index == -1;
      NSArray<NSString *> *allowed = index == -3 ? @[@"우회전"] : index == -2 ? @[KNNaviReroutingStatus]
          : index == -1 ? @[KNNaviOffRouteStatus] : cases[index];
      NSString *title = allowed.firstObject, *action = nil;
      if (index > (NSInteger)fixed) {
        if (index < (NSInteger)cases.count - 1) action = actions[index % actions.count];
        allowed = [allowed arrayByAddingObject:action ?: @"다음 지점"];
      }
      // 지도 상태가 바뀌면 SDK가 거리를 다시 쓰므로 매번 긴 거리로 채운다.
      source.attributedText = [[NSAttributedString alloc] initWithString:@"12.5km"
          attributes:savedDistance.length ? [savedDistance attributesAtIndex:0 effectiveRange:NULL] : nil];
      [view setValue:status ? nil : title forKey:@"maneuverTitle"];
      [view setValue:action forKey:@"maneuverFallback"];
      [view setValue:status ? title : nil forKey:@"maneuverStatus"];
      [view setValue:@NO forKey:@"maneuverArrowHidden"];
      [view setValue:@NO forKey:@"nextDirectionUnconfirmed"];
      [banner setNeedsLayout]; [view setNeedsLayout];
      [view layoutIfNeeded]; [banner layoutIfNeeded];
      CGRect card = mask.frame;
      if (index == -3) { shortHeight = CGRectGetHeight(card); shortSpeed = CGRectGetMinY(speed.frame); }

      CGRect box = [maneuver convertRect:maneuver.bounds toView:banner];
      UIFont *smallest = [maneuver.font fontWithSize:16];
      CGFloat textWidth = CGRectGetWidth(box);
      NSString *expected = nil;
      // 여러 이름이면 원문 전체가 아니라 첫 번째 이름부터 고른다.
      NSUInteger start = [title hasPrefix:@"올림픽대로,"] || [title hasPrefix:@"동작대교·"] ? 1 : 0;
      for (NSUInteger i = start; !expected && i < allowed.count; i++) {
        if (ceil([allowed[i] sizeWithAttributes:@{NSFontAttributeName: smallest}].width) <= textWidth) expected = allowed[i];
      }
      CGSize needed = [maneuver.text ?: @"" sizeWithAttributes:@{NSFontAttributeName: maneuver.font}];
      BOOL whole = ceil(needed.width) <= CGRectGetWidth(box) + .5 && ceil(needed.height) <= CGRectGetHeight(box) + 1 &&
          maneuver.numberOfLines == 1 && maneuver.font.pointSize >= 16 && maneuver.alpha == 1;
      // 글자와 카드 오른쪽 끝 사이는 늘 16pt 이상이고, 한도 전에는 글자를 줄이지 않고 폭만 늘린다.
      CGFloat available = CGRectGetWidth(landscape ? view.bounds : banner.bounds) - CGRectGetMinX(card) - view.guidanceSafeAreaInsets.right - 12;
      CGFloat minimum = MIN(212, available - 20), wide = CGRectGetWidth(card);
      CGFloat maximum = MAX(minimum, landscape ? MIN(340, available / 2) : available - 56); // 세로는 오른쪽 버튼 앞
      CGFloat margin = CGRectGetMaxX(card) - CGRectGetMinX(box) - needed.width;
      CGFloat distanceMargin = status ? 16 : CGRectGetMaxX(card) - CGRectGetMaxX([distance convertRect:distance.bounds toView:banner]);
      BOOL padded = margin >= 15.5 && distanceMargin >= 15.5;
      BOOL sized = browsing.boolValue || (status ? fabs(wide - minimum) < .5 : wide >= minimum - .5 && wide <= maximum + .5 &&
          (fabs(maneuver.font.pointSize - fullSize) < .1 || wide >= maximum - 30));
      // 다음 회전 카드의 폭은 문구와 상관없다. 가운데 회전은 넓은 카드를 피하면서 줄어도 원래의 65% 이상으로 남는다.
      CGFloat below = nextBacking.opacity > 0 && nextBacking.path ? CGRectGetWidth(CGPathGetBoundingBox(nextBacking.path)) : 0;
      if (!nextWidth) nextWidth = below;
      NSValue *center = [view valueForKey:@"landscapeCenterTurnFrame"];
      if (!browsing.boolValue && !status && !centerTurn) centerTurn = center;
      BOOL steady = (!below || fabs(below - nextWidth) < .5) && (browsing.boolValue || status || CGRectIsNull(centerTurn.CGRectValue) ||
          (!CGRectIsNull(center.CGRectValue) && CGRectGetWidth(center.CGRectValue) >= CGRectGetWidth(centerTurn.CGRectValue) * .65 - .5 &&
           !CGRectIntersectsRect(center.CGRectValue, [banner convertRect:card toView:view]) &&
           (!below || !CGRectIntersectsRect(center.CGRectValue, CGPathGetBoundingBox(nextBacking.path))) &&
           CGRectGetMaxY(center.CGRectValue) <= view.compactLaneFooterTop - 12 - 38));
      if (!padded || !sized || !steady) {
        [failed addObject:[NSString stringWithFormat:@"%@ padded=%d sized=%d steady=%d width=%.1f/%.1f margin=%.1f/%.1f next=%.1f/%.1f center=%@", title,
                           padded, sized, steady, wide, maximum, margin, distanceMargin, below, nextWidth, center]];
      }
      BOOL meaning = expected && [maneuver.text isEqualToString:expected] &&
          [maneuver.accessibilityLabel isEqualToString:title] && maneuver.isAccessibilityElement;
      CGRect text = CGRectMake(CGRectGetMinX(box), CGRectGetMidY(box) - needed.height / 2, needed.width, needed.height);
      BOOL inside = (!maneuver.text.length || CGRectContainsRect(CGRectInset(card, -.5, -.5), text)) &&
          [CheckCurrentDirectionPadding(view)[@"passed"] boolValue];
      BOOL distanceWhole = status || (distance.alpha == 1 && [distance.attributedText.string isEqualToString:@"12.5km"] &&
          ceil(distance.attributedText.size.width * (distance.adjustsFontSizeToFitWidth ? distance.minimumScaleFactor : 1)) <=
              CGRectGetWidth(distance.bounds) + 1);
      // 라벨 여백이 아니라 실제 숫자 높이로 겹침을 본다.
      CGRect number = CGRectInset([distance convertRect:distance.bounds toView:banner], 0,
          MAX(0, (CGRectGetHeight(distance.bounds) - distance.font.capHeight) / 2));
      BOOL clear = status || !maneuver.text.length || (!CGRectIntersectsRect(CGRectInset(text, .5, .5), banner.subviews[1].frame) &&
          !CGRectIntersectsRect(CGRectInset(text, .5, .5), number));
      // 문구가 길어도 카드와 속도계는 짧은 제목일 때와 같은 자리에 있다.
      CGFloat growth = CGRectGetHeight(card) - shortHeight;
      BOOL height = status || (growth <= 1 && fabs(CGRectGetMinY(speed.frame) - shortSpeed) < .5);
      // 카드와 다음 회전이 속도계·차로 자리까지 내려오지 않는다.
      CGRect cards = [banner convertRect:card toView:view];
      if (nextBacking.opacity > 0 && nextBacking.path) cards = CGRectUnion(cards, CGPathGetBoundingBox(nextBacking.path));
      BOOL room = CGRectGetMaxY(cards) <= view.compactLaneFooterTop - 12 - 38 &&
          (!speed || speed.hidden || !CGRectIntersectsRect(cards, [speed convertRect:speed.bounds toView:view])) &&
          (!sign || sign.hidden || !CGRectIntersectsRect(cards, [sign convertRect:sign.bounds toView:view]));
      NSString *mode = browsing.boolValue ? @"browsing" : @"driving";
      NSString *key = [NSString stringWithFormat:@"%@/%@", mode, title];
      if (index >= 0) {
        shown[key] = [NSString stringWithFormat:@"%@ | %.1fpt +%.1f w%.1f 여백%.1f 다음%.1f", maneuver.text ?: @"(빈 문구)", maneuver.font.pointSize, growth, wide, margin, below];
      }
      if (!whole || !meaning || !inside || !distanceWhole || !clear || !height || !room) {
        [failed addObject:[NSString stringWithFormat:@"%@ whole=%d meaning=%d inside=%d distance=%d clear=%d height=%d room=%d growth=%.1f",
                           key, whole, meaning, inside, distanceWhole, clear, height, room, growth]];
      }
      if (index >= (NSInteger)fixed) {
        CaptureGuide(view, [NSString stringWithFormat:@"long-%@-%@-%ld.png", orientation, mode, (long)(index - fixed)]);
      }
    }
  }
  [view naviMapView:view.mapView mapState:MapState_CurPos];
  [view setValue:@NO forKey:@"directionTransitionPending"];
  [view setValue:@0 forKey:@"nextDirectionRevealAt"];
  source.attributedText = savedDistance;
  [view setValue:savedFallback forKey:@"maneuverFallback"];
  [view setValue:savedTitle forKey:@"maneuverTitle"];
  [view setValue:savedStatus forKey:@"maneuverStatus"];
  [view setValue:savedNext forKey:@"nextDirectionUnconfirmed"];
  [view setValue:savedArrow forKey:@"maneuverArrowHidden"];
  [banner setNeedsLayout]; [view setNeedsLayout];
  [view layoutIfNeeded]; [banner layoutIfNeeded];
  // 이어지는 검사에 둘러보기 전환이 남지 않게 한다.
  [mask removeAllAnimations];
  for (NSString *key in @[@"currentDirectionBacking", @"nextDirectionBacking"]) [(CALayer *)[view valueForKey:key] removeAllAnimations];
  for (NSString *key in @[@"drivingManeuver", @"browsingDistance", @"browsingManeuver", @"nextDirView"]) {
    [((UIView *)[view valueForKey:key]).layer removeAllAnimations];
  }
  for (UIView *child in banner.subviews) [child.layer removeAllAnimations];
  return @{@"passed": @(!failed.count), @"failed": failed, @"shown": shown, @"fixedTitles": @(fixed), @"fullSize": @(fullSize),
           @"centerTurn": centerTurn.description ?: @"", @"nextWidth": @(nextWidth), @"signHidden": @(!sign || sign.hidden),
           @"contentSize": UIApplication.sharedApplication.preferredContentSizeCategory, @"screen": NSStringFromCGSize(view.bounds.size)};
}

static NSDictionary *ManeuverTextChecks;
static BOOL CheckCompactDirection(KNNaviRouteView *routeView, KNRoute *route, KNRoute *otherRoute) {
  UIView *banner = routeView.curDirView;
  UIView *map = routeView.mapView.subviews.firstObject;
  NSArray<UIView *> *content = banner.subviews;
  CGFloat screenWidth = CGRectGetWidth(routeView.bounds);
  CGFloat statusHeight = routeView.safeAreaInsets.top;
  if (content.count != 4 || ![content[2] isKindOfClass:UILabel.class] || ![map isKindOfClass:KNMapView.class]) return NO;
  UILabel *label = (UILabel *)content[2];
  CAShapeLayer *mask = [banner.layer.mask isKindOfClass:CAShapeLayer.class] ? (CAShapeLayer *)banner.layer.mask : nil;
  CGRect card = mask.frame;
  CGSize iconSize = content[1].frame.size;
  CGSize distanceSize = label.frame.size;
  CGFloat fontSize = label.font.pointSize;
  CGSize nextSize = routeView.nextDirView.frame.size;
  UIView *road = content[3];
  UILabel *roadLabel = [road.subviews.firstObject isKindOfClass:UILabel.class] ? (UILabel *)road.subviews.firstObject : nil;
  NSString *roadName = roadLabel.attributedText.string ?: roadLabel.text;
  UILabel *maneuver = [routeView valueForKey:@"drivingManeuver"];
  CGRect maneuverFrame = [maneuver.superview convertRect:maneuver.frame toView:banner];
  NSString *originalManeuver = [routeView valueForKey:@"maneuverTitle"];
  CGPoint mapPoint = CGPointMake(screenWidth - 20, statusHeight + 30);
  UIView *hit = [routeView hitTest:mapPoint withEvent:nil];
  CGFloat expectedWidth = MIN(212, screenWidth - 44);
  NSDictionary *padding = CheckCurrentDirectionPadding(routeView);
  BOOL compact = [padding[@"passed"] boolValue] &&
      CGRectGetWidth(card) >= expectedWidth - 1 && CGRectGetWidth(card) <= screenWidth - 43 &&
      fabs(CGRectGetMinX(content[1].frame) - CGRectGetMinX(card) - 18) < 1 &&
      fabs(CGRectGetMinY(map.frame) - statusHeight) < 1 &&
      CGRectContainsRect(card, content[1].frame) && !CGRectIsEmpty(content[1].frame) &&
      road.alpha == 0 && maneuver.alpha == 1 && [maneuver.text isEqualToString:originalManeuver] &&
      CGRectGetMinY(maneuverFrame) >= CGRectGetMaxY(label.frame) && CGRectContainsRect(card, maneuverFrame) &&
      (hit == map || [hit isDescendantOfView:map]) &&
      fabs(CGRectGetMinY(routeView.nextDirView.frame) - CGRectGetMaxY(card)) < 1 &&
      mask.path && !CGPathContainsPoint(mask.path, NULL, CGPointMake(1, CGRectGetHeight(card) - 1), NO) &&
      !CGPathContainsPoint(mask.path, NULL, CGPointMake(CGRectGetWidth(card) - 1, CGRectGetHeight(card) - 1), NO);

  NSAttributedString *savedDistance = label.attributedText;
  NSString *savedText = label.text;
  NSDictionary *attributes = savedDistance.length ? [savedDistance attributesAtIndex:0 effectiveRange:NULL] : nil;
  label.attributedText = [[NSAttributedString alloc] initWithString:@"1234.5km" attributes:attributes];
  __weak UIView *weakBanner = banner;
  NSDictionary *turnTexts = CheckDistanceTexts(label, label, ^{ [weakBanner setNeedsLayout]; [weakBanner layoutIfNeeded]; });
  UILabel *nextLabel = (UILabel *)routeView.nextDirView.subviews.lastObject;
  NSDictionary *nextTexts = CheckDistanceTexts(nextLabel, nextLabel, ^{ [routeView setNeedsLayout]; [routeView layoutIfNeeded]; });
  NSString *longRoad = @"아주긴회전안내도로명이들어오는경우로";
  [(id)road setText:longRoad];
  [routeView setValue:KNNaviManeuverTitle(KNRGCode_Straight, KNRGCode_RightTurn, 80) forKey:@"maneuverTitle"];
  [banner setNeedsLayout];
  [banner layoutIfNeeded];
  maneuverFrame = [maneuver.superview convertRect:maneuver.frame toView:banner];
  NSDictionary *longPadding = CheckCurrentDirectionPadding(routeView);
  BOOL longContentFits = [turnTexts[@"passed"] boolValue] && [nextTexts[@"passed"] boolValue] && [longPadding[@"passed"] boolValue] &&
      [label.text isEqualToString:@"1234.5km"] && label.adjustsFontSizeToFitWidth &&
      ceil(label.attributedText.size.width * label.minimumScaleFactor) <= CGRectGetWidth(label.bounds) &&
      CGRectGetWidth(mask.frame) >= expectedWidth - 1 && CGRectGetWidth(mask.frame) <= screenWidth - 43 &&
      CGRectContainsRect(mask.frame, label.frame) && CGRectContainsRect(mask.frame, maneuverFrame) &&
      [maneuver.text isEqualToString:@"직진 후 우회전"] && road.alpha == 0 && maneuver.numberOfLines == 1 &&
      maneuver.font.pointSize >= 16 &&
      ceil([maneuver.text sizeWithAttributes:@{NSFontAttributeName:maneuver.font}].width) <= CGRectGetWidth(maneuver.bounds);
  if (savedDistance) label.attributedText = savedDistance;
  else label.text = savedText;
  [(id)road setText:roadName];
  ManeuverGuideProbe *guide = [ManeuverGuideProbe new];
  ManeuverDirectionProbe *direction = [ManeuverDirectionProbe new];
  guide.curDirection = direction;
  KNLocation *origin = route.mainRoadList.firstObject.fromLocation;
  KNLocation *foreignOrigin = otherRoute.mainRoadList.firstObject.fromLocation;
  direction.location = origin;
  direction.rgCode = KNRGCode_Direction_2;
  direction.nodeName = @"용비교";
  direction.directionNames = @[@" ", @"성수대교 방면"];
  [routeView updateManeuverWithGuide:(KNGuide_Route *)guide recentGuide:nil route:route position:nil status:nil];
  [banner layoutIfNeeded];
  NSString *sign = maneuver.text;
  direction.directionNames = nil;
  [routeView updateManeuverWithGuide:(KNGuide_Route *)guide recentGuide:nil route:route position:nil status:nil];
  [banner layoutIfNeeded];
  NSString *node = maneuver.text;
  direction.nodeName = nil;
  [routeView updateManeuverWithGuide:(KNGuide_Route *)guide recentGuide:nil route:route position:nil status:nil];
  [banner layoutIfNeeded];
  NSString *unnamed = maneuver.text;
  direction.rgCode = KNRGCode_IndoorRotationPoint;
  [routeView updateManeuverWithGuide:(KNGuide_Route *)guide recentGuide:nil route:route position:nil status:nil];
  [banner layoutIfNeeded];
  NSString *fallback = maneuver.alpha > 0 ? maneuver.text : @"";
  NSDictionary *lost = CheckHeldTurnDistance(routeView, route, @"current-turn-lost-portrait.png");
  NSDictionary *emptied = CheckHiddenTurnCard(routeView, route, @"current-turn-hidden-portrait.png", @"current-turn-goal-portrait.png");
  NSDictionary *longNames = CheckLongManeuvers(routeView, @"portrait");
  NSDictionary *ended = CheckEndedGuidance(routeView, @"current-turn-ended-portrait.png");
  NSDictionary *pending = CheckUnconfirmedDirection(routeView, @"current-turn-pending-portrait.png");
  direction.rgCode = KNRGCode_Straight;
  direction.location = foreignOrigin;
  [routeView updateManeuverWithGuide:(KNGuide_Route *)guide recentGuide:nil route:route position:nil status:nil];
  [banner layoutIfNeeded];
  NSString *stale = maneuver.alpha > 0 ? maneuver.text : @"";
  BOOL staleControlsHidden = (content[1].hidden || content[1].alpha == 0) && label.alpha == 0;
  NSInteger foreignRemaining = foreignOrigin ? [route remainDistFromLocation:foreignOrigin] : -1;
  direction.location = [origin locationAfterDist:(SInt32)MAX(0, route.totalDist - 55)];
  ManeuverDirectionProbe *next = [ManeuverDirectionProbe new];
  next.rgCode = KNRGCode_RightTurn;
  next.location = [direction.location locationAfterDist:40];
  guide.nextDirection = next;
  [routeView updateManeuverWithGuide:(KNGuide_Route *)guide recentGuide:nil route:route position:nil status:nil];
  [banner layoutIfNeeded];
  NSString *combined = maneuver.text;
  next.location = foreignOrigin;
  NSInteger foreignGap = direction.location ? [route remainDistFromLocation:direction.location] - foreignRemaining : 0;
  [routeView updateManeuverWithGuide:(KNGuide_Route *)guide recentGuide:nil route:route position:nil status:nil];
  [banner layoutIfNeeded];
  NSString *foreignNext = maneuver.text;
  guide.nextDirection = nil;
  NSMutableDictionary *routeTitles = [NSMutableDictionary new];
  for (KNDirection *sdkDirection in route.mainDirectionList) {
    if (sdkDirection.rgCode != KNRGCode_Start && sdkDirection.rgCode != KNRGCode_Goal &&
        sdkDirection.rgCode != KNRGCode_RightTurn && sdkDirection.rgCode != KNRGCode_LeftTurn) continue;
    guide.curDirection = (ManeuverDirectionProbe *)sdkDirection;
    [routeView updateManeuverWithGuide:(KNGuide_Route *)guide recentGuide:nil route:route position:nil status:nil];
    [banner layoutIfNeeded];
    if (maneuver.text) routeTitles[@(sdkDirection.rgCode).stringValue] = maneuver.text;
  }
  NSDictionary *recovery = CheckRecoveredDirection(routeView, route, otherRoute, origin, foreignOrigin);
  BOOL regularTurn = [routeTitles[@(KNRGCode_LeftTurn).stringValue] isEqualToString:@"좌회전"] ||
      [routeTitles[@(KNRGCode_RightTurn).stringValue] isEqualToString:@"우회전"];
  BOOL routeMatched = origin && foreignOrigin && otherRoute != route && staleControlsHidden && regularTurn &&
      foreignRemaining >= 0 && foreignGap > 0 && foreignGap <= 80 &&
      !stale.length && [combined isEqualToString:@"직진 후 우회전"] &&
      [foreignNext isEqualToString:@"직진"] && [routeTitles[@(KNRGCode_Start).stringValue] isEqualToString:@"출발"] &&
      [routeTitles[@(KNRGCode_Goal).stringValue] isEqualToString:@"목적지"];
  ManeuverTextChecks = @{@"sign":sign ?: @"", @"node":node ?: @"", @"unnamed":unnamed ?: @"", @"fallback":fallback ?: @"",
    @"longContentFits":@(longContentFits), @"compact":@(compact), @"padding":padding,
    @"longPadding":longPadding, @"turnTexts":turnTexts, @"nextTexts":nextTexts, @"pending":pending, @"lost":lost, @"emptied":emptied, @"longNames":longNames, @"ended":ended, @"recovery":recovery, @"routeMatched": @(routeMatched),
    @"stale":stale ?: @"", @"staleControlsHidden":@(staleControlsHidden), @"combined":combined ?: @"",
    @"foreignNext":foreignNext ?: @"", @"routeTitles":routeTitles,
    @"foreignRemaining":@(foreignRemaining), @"foreignGap": @(foreignGap)};
  longContentFits = longContentFits && routeMatched && [recovery[@"passed"] boolValue] && [pending[@"passed"] boolValue] && [lost[@"passed"] boolValue] && [emptied[@"passed"] boolValue] && [longNames[@"passed"] boolValue] && [ended[@"passed"] boolValue] && [sign isEqualToString:@"성수대교 방면"] &&
      [node isEqualToString:@"용비교"] && [unnamed isEqualToString:@"2시 방향"] && !fallback.length;
  [routeView setValue:originalManeuver forKey:@"maneuverTitle"];
  [routeView setValue:@NO forKey:@"nextDirectionUnconfirmed"];

  routeView.compactDrivingDirection = NO;
  [routeView setNeedsLayout];
  [routeView layoutIfNeeded];
  BOOL restored = !banner.layer.mask && fabs(CGRectGetWidth(banner.frame) - screenWidth) < 1 &&
      CGRectGetMinY(map.frame) > statusHeight && content[3].alpha == 1 &&
      CGSizeEqualToSize(iconSize, content[1].frame.size) && CGRectGetHeight(label.frame) == distanceSize.height &&
      fontSize == label.font.pointSize && CGSizeEqualToSize(nextSize, routeView.nextDirView.frame.size);
  routeView.compactDrivingDirection = YES;
  [routeView setNeedsLayout];
  [routeView layoutIfNeeded];
  if (!compact || !longContentFits || !restored) {
    NSLog(@"FAIL compact direction: compact=%d longContentFits=%d restored=%d", compact, longContentFits, restored);
  }
  return compact && longContentFits && restored;
}

static BOOL CaptureGuide(UIView *view, NSString *filename) {
  UIGraphicsImageRenderer *renderer = [[UIGraphicsImageRenderer alloc] initWithBounds:view.bounds];
  UIImage *image = [renderer imageWithActions:^(UIGraphicsImageRendererContext *context) {
    [view drawViewHierarchyInRect:view.bounds afterScreenUpdates:YES];
  }];
  NSString *dir = NSSearchPathForDirectoriesInDomains(NSDocumentDirectory, NSUserDomainMask, YES).firstObject;
  return [UIImagePNGRepresentation(image) writeToFile:[dir stringByAppendingPathComponent:filename] atomically:YES];
}

static BOOL CheckNextDirectionColor(KNNaviRouteView *routeView) {
  KNNextDirectionView *next = routeView.nextDirView;
  NSMutableArray<UILabel *> *labels = [NSMutableArray new];
  for (UIView *child in next.subviews) {
    if ([child isKindOfClass:UILabel.class]) {
      UILabel *label = (UILabel *)child;
      label.textColor = UIColor.lightGrayColor;
      [labels addObject:label];
    }
  }
  [next setNeedsLayout];
  [next layoutIfNeeded];
  for (UILabel *label in labels) {
    if (![label.textColor isEqual:UIColor.whiteColor]) return NO;
  }
  return labels.count > 0;
}

static BOOL CheckSpeedGap(KNNaviRouteView *routeView) {
  for (UIView *meter in routeView.subviews) {
    if (![meter isKindOfClass:NSClassFromString(@"KNCurSpeedView")]) continue;
    UILabel *label = (UILabel *)meter.subviews.firstObject;
    if (![label isKindOfClass:UILabel.class] || ![meter respondsToSelector:@selector(setCurGPSData:)]) return NO;
    ProbeSpeedGPS *valid = [ProbeSpeedGPS new];
    valid.probeTimestamp = [NSDate date];
    valid.probeValid = YES;
    valid.probeSpeed = 25;
    [meter setCurGPSData:valid];
    BOOL was25 = [label.text isEqualToString:@"25"];
    ProbeSpeedGPS *missing = [ProbeSpeedGPS new];
    missing.probeTimestamp = [NSDate date];
    [meter setCurGPSData:missing];
    return was25 && [label.text isEqualToString:@"25"];
  }
  return NO;
}

static void CheckDirectionBrowsing(KNNaviRouteView *routeView, KNRoute *route, void (^complete)(BOOL, NSDictionary *)) {
  UIView *banner = routeView.curDirView;
  UIView *map = routeView.mapView.subviews.firstObject;
  CALayer *mask = banner.layer.mask;
  CGRect tracking = mask.frame;
  CGFloat mapTop = CGRectGetMinY(map.frame);
  [routeView naviMapView:routeView.mapView mapState:MapState_Panning];
  [routeView layoutIfNeeded];
  CGRect browsing = mask.frame;
  NSDictionary *browsingPadding = CheckCurrentDirectionPadding(routeView);
  UILabel *browsingDistance = [routeView respondsToSelector:NSSelectorFromString(@"browsingDistance")]
      ? [routeView valueForKey:@"browsingDistance"] : nil;
  UILabel *browsingManeuver = [routeView valueForKey:@"browsingManeuver"];
  UIFont *numberFont = browsingDistance.attributedText.length ?
      [browsingDistance.attributedText attribute:NSFontAttributeName atIndex:0 effectiveRange:NULL] : nil;
  BOOL typography = browsingDistance.alpha == 1 && browsingManeuver.alpha == 1 &&
      numberFont.pointSize == 32 && browsingManeuver.font.pointSize == 23 && browsingManeuver.numberOfLines == 1 &&
      browsingManeuver.text.length > 0 &&
      fabs(CGRectGetMidY(browsingDistance.frame) - CGRectGetMidY(browsingManeuver.frame)) < 1 &&
      fabs(CGRectGetMidY([browsingDistance.superview convertRect:browsingDistance.frame toView:banner]) -
          CGRectGetMidY(browsing)) < 1;
  BOOL expanded = routeView.mapDetached && banner.layer.mask == mask &&
      CGPointEqualToPoint(tracking.origin, browsing.origin) &&
      fabs(CGRectGetWidth(browsing) - CGRectGetWidth(banner.bounds) + 24) < 1 &&
      [browsingPadding[@"passed"] boolValue] &&
      CGRectGetMinY(map.frame) == mapTop;
  BOOL expandMotion = UIAccessibilityIsReduceMotionEnabled() || fabs([mask animationForKey:@"bounds"].duration - .27) < .001;
  dispatch_after(dispatch_time(DISPATCH_TIME_NOW, 550 * NSEC_PER_MSEC), dispatch_get_main_queue(), ^{
    UIView *compass = nil;
    for (UIView *child in routeView.subviews) {
      // 돌발 표지(KNRoadEventBtnView)도 나침반을 상속하므로 정확히 그 클래스만 본다(NAV-227).
      if ([child isMemberOfClass:NSClassFromString(@"KNCompassView")]) {
        compass = child;
        break;
      }
    }
    // SDK가 나침반 표시를 다시 요청해도 둘러보기에서 숨겨지는지 확인한다.
    compass.hidden = NO;
    BOOL compassHidden = compass && compass.hidden;
    CaptureGuide(routeView, @"traffic-browsing.png");
    UILabel *source = (UILabel *)((UIView *)banner).subviews[2];
    NSDictionary *texts = CheckDistanceTexts(source, browsingDistance, ^{ [banner setNeedsLayout]; [banner layoutIfNeeded]; });
    NSDictionary *lost = CheckHeldTurnDistance(routeView, route, @"current-turn-lost-browsing.png");
    NSDictionary *emptied = CheckHiddenTurnCard(routeView, route, @"current-turn-hidden-browsing.png", @"current-turn-goal-browsing.png");
    NSDictionary *pending = CheckUnconfirmedDirection(routeView, @"current-turn-pending-browsing.png");
    [routeView naviMapView:routeView.mapView mapState:MapState_CurPos];
    [routeView layoutIfNeeded];
    BOOL followed = !routeView.mapDetached && banner.layer.mask == mask &&
        CGRectEqualToRect(mask.frame, tracking) && CGRectGetMinY(map.frame) == mapTop;
    BOOL returnMotion = UIAccessibilityIsReduceMotionEnabled() || fabs([mask animationForKey:@"bounds"].duration - .27) < .001;
    NSLog(@"Direction browsing: expanded=%d followed=%d motion=%d/%d tracking=%@ browsing=%@",
        expanded, followed, expandMotion, returnMotion, NSStringFromCGRect(tracking), NSStringFromCGRect(browsing));
    dispatch_after(dispatch_time(DISPATCH_TIME_NOW, 550 * NSEC_PER_MSEC), dispatch_get_main_queue(), ^{
      NSDictionary *checks = @{@"expanded": @(expanded), @"followed": @(followed),
        @"expandMotion": @(expandMotion), @"returnMotion": @(returnMotion), @"typography": @(typography),
        @"compassHidden": @(compassHidden), @"padding": browsingPadding, @"pending":pending, @"lost":lost, @"emptied":emptied, @"distanceTexts":texts};
      complete([texts[@"passed"] boolValue] && [lost[@"passed"] boolValue] && [emptied[@"passed"] boolValue] && expanded && followed && expandMotion && returnMotion && typography && compassHidden && [pending[@"passed"] boolValue], checks);
    });
  });
}

static CGFloat NextTurnPresentationOpacity(CALayer *layer) {
  CALayer *visible = layer.presentationLayer ?: layer;
  return visible.hidden ? 0 : visible.opacity;
}

static void CheckNextTurnGhost(KNNaviRouteView *routeView, NSString *orientation, void (^complete)(NSDictionary *)) {
  UIView *next = routeView.nextDirView;
  CAShapeLayer *backing = [routeView valueForKey:@"nextDirectionBacking"];
  CAShapeLayer *mask = (CAShapeLayer *)routeView.curDirView.layer.mask;
  NSString *distance = [(UILabel *)next.subviews.lastObject text];
  CGRect tracking = mask.frame;
  NSDictionary *trackingPadding = CheckCurrentDirectionPadding(routeView);
  BOOL initiallyVisible = !next.hidden && next.alpha == 1 && backing.opacity == 1 &&
      backing.path && backing.shadowPath && distance.length > 0;
  BOOL reduced = UIAccessibilityIsReduceMotionEnabled();
  [routeView naviMapView:routeView.mapView mapState:MapState_Panning];
  [routeView layoutIfNeeded];
  NSDictionary *panPadding = CheckCurrentDirectionPadding(routeView);
  BOOL currentMotion = reduced ? [mask animationForKey:@"bounds"] == nil
                               : fabs([mask animationForKey:@"bounds"].duration - .27) < .001;
  dispatch_after(dispatch_time(DISPATCH_TIME_NOW, 65 * NSEC_PER_MSEC), dispatch_get_main_queue(), ^{
    CGFloat panContent = NextTurnPresentationOpacity(next.layer);
    CGFloat panBackground = NextTurnPresentationOpacity(backing);
    BOOL panDetached = routeView.mapDetached;
    CaptureGuide(routeView, [@"next-turn-pan-" stringByAppendingFormat:@"%@.png", orientation]);
    [routeView naviMapView:routeView.mapView mapState:MapState_CurPos];
    [routeView layoutIfNeeded];
    BOOL returnMotion = reduced ? [mask animationForKey:@"bounds"] == nil
                                  : fabs([mask animationForKey:@"bounds"].duration - .27) < .001;
    dispatch_after(dispatch_time(DISPATCH_TIME_NOW, 50 * NSEC_PER_MSEC), dispatch_get_main_queue(), ^{
      CGFloat earlyContent = NextTurnPresentationOpacity(next.layer);
      CGFloat earlyBackground = NextTurnPresentationOpacity(backing);
      CGRect earlyCurrent = (mask.presentationLayer ?: mask).frame;
      BOOL earlySettled = CGRectEqualToRect(tracking, earlyCurrent);
      BOOL returnOrdered = reduced ? earlyContent > .99 && earlyBackground > .99 && earlySettled
                                  : earlyContent < .01 && earlyBackground < .01 && !earlySettled;
      CaptureGuide(routeView, [@"next-turn-return-early-" stringByAppendingFormat:@"%@.png", orientation]);
      [routeView naviMapView:routeView.mapView mapState:MapState_Zoom];
      [routeView layoutIfNeeded];
      [next setNeedsLayout];
      [next layoutIfNeeded];
      dispatch_after(dispatch_time(DISPATCH_TIME_NOW, 65 * NSEC_PER_MSEC), dispatch_get_main_queue(), ^{
        CGFloat zoomContent = NextTurnPresentationOpacity(next.layer);
        CGFloat zoomBackground = NextTurnPresentationOpacity(backing);
        BOOL zoomDetached = routeView.mapDetached;
        CaptureGuide(routeView, [@"next-turn-zoom-" stringByAppendingFormat:@"%@.png", orientation]);
        [routeView naviMapView:routeView.mapView mapState:MapState_CurPos];
        [routeView layoutIfNeeded];
        dispatch_after(dispatch_time(DISPATCH_TIME_NOW, 175 * NSEC_PER_MSEC), dispatch_get_main_queue(), ^{
          CGFloat retryContent = NextTurnPresentationOpacity(next.layer);
          CGFloat retryBackground = NextTurnPresentationOpacity(backing);
          BOOL retryOrdered = reduced ? retryContent > .99 && retryBackground > .99
                                      : retryContent < .01 && retryBackground < .01;
          dispatch_after(dispatch_time(DISPATCH_TIME_NOW, 70 * NSEC_PER_MSEC), dispatch_get_main_queue(), ^{
            CGFloat fadeContent = NextTurnPresentationOpacity(next.layer);
            CGFloat fadeBackground = NextTurnPresentationOpacity(backing);
            BOOL fadingTogether = fabs(fadeContent - fadeBackground) < .05 &&
                (reduced ? fadeContent > .99 : fadeContent > .01 && fadeContent < .99);
            BOOL currentSettled = CGRectEqualToRect(tracking, (mask.presentationLayer ?: mask).frame);
            CFTimeInterval fadeDuration = [next.layer animationForKey:@"motomapNextDirectionFade"].duration;
            BOOL expectedDuration = reduced ? fadeDuration == 0 : fadeDuration >= .31 && fadeDuration <= .35;
            CGFloat contentLift = (next.layer.presentationLayer ?: next.layer).transform.m42;
            CGFloat backingLift = (backing.presentationLayer ?: backing).transform.m42;
            BOOL sharedMotion = reduced ? fabs(contentLift) < .01 && fabs(backingLift) < .01
                : contentLift < -.1 && fabs(contentLift - backingLift) < .2;
            BOOL overlapsCurrent = reduced ? currentSettled : !currentSettled;
            CaptureGuide(routeView, [@"next-turn-fade-" stringByAppendingFormat:@"%@.png", orientation]);
            dispatch_after(dispatch_time(DISPATCH_TIME_NOW, 145 * NSEC_PER_MSEC), dispatch_get_main_queue(), ^{
              BOOL restored = !routeView.mapDetached && !next.hidden && [distance isEqualToString:[(UILabel *)next.subviews.lastObject text]] &&
                  NextTurnPresentationOpacity(next.layer) > .99 && NextTurnPresentationOpacity(backing) > .99 &&
                  backing.path && backing.shadowPath && CGRectEqualToRect(tracking, (mask.presentationLayer ?: mask).frame);
              NSDictionary *restoredPadding = CheckCurrentDirectionPadding(routeView);
              BOOL balanced = [trackingPadding[@"passed"] boolValue] && [panPadding[@"passed"] boolValue] &&
                  [restoredPadding[@"passed"] boolValue];
              CaptureGuide(routeView, [@"next-turn-return-settled-" stringByAppendingFormat:@"%@.png", orientation]);
              BOOL cleared = panContent < .01 && panBackground < .01 && zoomContent < .01 && zoomBackground < .01;
              [routeView naviMapView:routeView.mapView mapState:MapState_Panning];
              [routeView layoutIfNeeded];
              [routeView naviMapView:routeView.mapView mapState:MapState_CurPos];
              // SDK가 다음 회전을 표시하지 않는 입력을 재현한다.
              next.hidden = YES;
              [routeView layoutIfNeeded];
              dispatch_after(dispatch_time(DISPATCH_TIME_NOW, 620 * NSEC_PER_MSEC), dispatch_get_main_queue(), ^{
                BOOL absent = NextTurnPresentationOpacity(next.layer) < .01 && NextTurnPresentationOpacity(backing) < .01;
                next.hidden = NO;
                [routeView.curDirView setNeedsLayout];
                [routeView.curDirView layoutIfNeeded];
                complete(@{@"passed":@(initiallyVisible && panDetached && zoomDetached && cleared && restored &&
                                          currentMotion && returnMotion && returnOrdered && retryOrdered && absent &&
                                          fadingTogether && overlapsCurrent && sharedMotion && expectedDuration && balanced),
                           @"trackingPadding":trackingPadding, @"panPadding":panPadding, @"restoredPadding":restoredPadding,
                           @"initiallyVisible":@(initiallyVisible), @"panDetached":@(panDetached), @"zoomDetached":@(zoomDetached),
                           @"panContent":@(panContent), @"panBackground":@(panBackground),
                           @"zoomContent":@(zoomContent), @"zoomBackground":@(zoomBackground),
                           @"earlyContent":@(earlyContent), @"earlyBackground":@(earlyBackground), @"earlyCurrentSettled":@(earlySettled),
                           @"retryContent":@(retryContent), @"retryBackground":@(retryBackground),
                           @"fadeContent":@(fadeContent), @"fadeBackground":@(fadeBackground), @"fadeCurrentSettled":@(currentSettled),
                           @"fadeDuration":@(fadeDuration), @"sharedMotion":@(sharedMotion), @"restored":@(restored), @"currentMotion":@(currentMotion),
                           @"absentNext":@(absent), @"returnMotion":@(returnMotion), @"reducedMotion":@(reduced)});
              });
            });
          });
        });
      });
    });
  });
}

// 문구가 바뀔 때 카드 폭이 한 번에 이어서 움직이고, 그동안 보이는 글자가 카드 밖으로 잘리지 않는지 매 프레임 본다.
static void CheckCardResize(KNNaviRouteView *view, NSString *orientation, void (^complete)(NSDictionary *)) {
  UIView *banner = view.curDirView;
  CAShapeLayer *mask = (CAShapeLayer *)banner.layer.mask, *next = [view valueForKey:@"nextDirectionBacking"];
  UILabel *label = [view valueForKey:@"drivingManeuver"], *outgoing = [view valueForKey:@"outgoingManeuver"];
  UILabel *distance = (UILabel *)banner.subviews[2];
  id savedTitle = [view valueForKey:@"maneuverTitle"], savedFallback = [view valueForKey:@"maneuverFallback"];
  NSAttributedString *savedDistance = distance.attributedText.copy;
  BOOL reduced = UIAccessibilityIsReduceMotionEnabled();
  // 실제 안내 갱신이 도중에 들어오면 시험 문구를 되돌리므로, 끝날 때까지 문구는 시험만 바꾼다.
  Method update = class_getInstanceMethod(KNNaviRouteView.class, NSSelectorFromString(@"showManeuver:fallback:status:arrowHidden:nextUnconfirmed:"));
  IMP liveUpdate = method_setImplementation(update, imp_implementationWithBlock(^(id a, id b, id c, id d, BOOL e, BOOL f) {}));
  void (^show)(NSString *) = ^(NSString *title) {
    [view setValue:title forKey:@"maneuverTitle"];
    [view setValue:nil forKey:@"maneuverFallback"];
    [banner setNeedsLayout]; [view setNeedsLayout];
    [banner layoutIfNeeded]; [view layoutIfNeeded];
  };
  void (^after)(NSInteger, dispatch_block_t) = ^(NSInteger ms, dispatch_block_t block) {
    dispatch_after(dispatch_time(DISPATCH_TIME_NOW, ms * NSEC_PER_MSEC), dispatch_get_main_queue(), block);
  };
  // 화면마다 그림 크기가 달라 가장 넓어지는 문구를 골라 쓴다.
  NSString *wide = nil;
  CGFloat wideWidth = 0;
  for (NSString *title in @[@"직진 후 우회전", @"고속도로 출구 앞", @"올림픽대로 진입로", @"강남순환고속도로 앞"]) {
    show(title);
    if ([label.text isEqualToString:title] && CGRectGetWidth(mask.frame) > wideWidth) { wide = title; wideWidth = CGRectGetWidth(mask.frame); }
  }
  show(@"우회전");
  [mask removeAllAnimations];
  for (CALayer *layer in @[[view valueForKey:@"currentDirectionBacking"], next, label.layer, outgoing.layer, view.nextDirView.layer]) [layer removeAllAnimations];
  CGFloat nextWidth = next.path ? CGRectGetWidth(CGPathGetBoundingBox(next.path)) : 0;
  CGFloat narrowWidth = CGRectGetWidth(mask.frame), left = CGRectGetMinX(mask.frame);
  NSMutableArray<NSNumber *> *widths = [NSMutableArray new];
  NSMutableArray<NSString *> *failed = [NSMutableArray new];
  if (!wide || wideWidth <= narrowWidth + 1) [failed addObject:@"넓어지는 문구 없음"];
  CGRect (^shape)(CAShapeLayer *) = ^CGRect(CAShapeLayer *layer) {
    CAShapeLayer *seen = layer.presentationLayer ?: layer;
    return seen.path ? CGPathGetBoundingBox(seen.path) : CGRectNull;
  };
  __block NSString *step = @"grow";
  void (^sample)(void) = ^{
    [CATransaction flush]; // 새 문구를 화면에 넘기기 전에 재면 이전 폭과 섞인다
    CGRect card = CGRectOffset(shape(mask), left, 0);
    [widths addObject:@(round(CGRectGetWidth(card) * 10) / 10)];
    if (fabs(CGRectGetMinX(card) - left) > .5) [failed addObject:[step stringByAppendingString:@" 왼쪽 끝"]];
    if (next.opacity > 0 && next.path && fabs(CGRectGetWidth(shape(next)) - nextWidth) > .5) {
      [failed addObject:[NSString stringWithFormat:@"%@ 다음 카드 %.1f/%.1f", step, CGRectGetWidth(shape(next)), nextWidth]];
    }
    // 다음 회전 그림과 거리는 회전 카드 바로 아래에 붙어 있어야 한다.
    CALayer *nextRow = view.nextDirView.layer.presentationLayer ?: view.nextDirView.layer;
    CGFloat gap = CGRectGetMinY(nextRow.frame) - CGRectGetMaxY(card) - CGRectGetMinY(mask.frame);
    if (next.opacity > 0 && fabs(gap) > 1) [failed addObject:[NSString stringWithFormat:@"%@ 다음 회전 자리 %.0f", step, gap]];
    CGFloat total = 0;
    for (UILabel *text in @[label, outgoing]) {
      CGFloat opacity = (text.layer.presentationLayer ?: text.layer).opacity;
      total += opacity;
      if (opacity < .02 || !text.text.length) continue;
      CGFloat needed = [text.text sizeWithAttributes:@{NSFontAttributeName: text.font}].width;
      CGFloat end = CGRectGetMinX([text convertRect:text.bounds toView:banner]) + needed;
      if (end > CGRectGetMaxX(card) + .5 || ceil(needed) > CGRectGetWidth(text.bounds) + .5) {
        [failed addObject:[NSString stringWithFormat:@"%@ 잘림 %@ %.1f>%.1f", step, text.text, end, CGRectGetMaxX(card)]];
      }
    }
    if (total > 1.02) [failed addObject:[step stringByAppendingString:@" 글자 겹침"]];
  };
  NSTimer *timer = [NSTimer scheduledTimerWithTimeInterval:1.0 / 120 repeats:YES block:^(NSTimer *unused) { sample(); }];
  CAAnimation *(^motion)(void) = ^CAAnimation *{ return [mask animationForKey:@"path"]; };
  void (^started)(void) = ^{
    CAAnimation *animation = motion();
    if (reduced ? animation != nil : fabs(animation.duration - .27) > .001) [failed addObject:[step stringByAppendingString:@" 전환 시간"]];
    // 카드 모양·그림자, 글자, 다음 회전이 모두 같은 시간에 끝나야 한다.
    for (CALayer *layer in @[mask, [view valueForKey:@"currentDirectionBacking"], next, label.layer, outgoing.layer, view.nextDirView.layer]) {
      for (NSString *key in @[@"path", @"shadowPath", @"opacity", @"position"]) {
        CAAnimation *part = [layer animationForKey:key];
        if (part && fabs(part.duration - .27) > .001) [failed addObject:[NSString stringWithFormat:@"%@ %@ 시간 %.3f", step, key, part.duration]];
      }
    }
  };
  void (^settled)(CGFloat) = ^(CGFloat width) {
    if (motion() || fabs(CGRectGetWidth(shape(mask)) - width) > .5) {
      [failed addObject:[NSString stringWithFormat:@"%@ 마지막 폭 %.2f/%.2f 카드 %@ 남은 전환 %d (%.0fms 전 시작)", step, CGRectGetWidth(shape(mask)), width,
                         NSStringFromCGRect(mask.frame), motion() != nil, (CACurrentMediaTime() - motion().beginTime) * 1000]];
    }
  };
  // 화면 캡처는 진행 중인 애니메이션을 되감으므로 모두 끝난 뒤에만 남긴다.
  NSMutableDictionary *measured = [NSMutableDictionary new];
  void (^capture)(NSString *) = ^(NSString *name) {
    CGFloat end = CGRectGetMinX([label convertRect:label.bounds toView:banner]) +
        [label.text sizeWithAttributes:@{NSFontAttributeName: label.font}].width;
    measured[name] = [NSString stringWithFormat:@"%@ %.1fpt 카드 %.1f 여백 %.1f 다음 %.1f(보임 %d)", label.text, label.font.pointSize,
                      CGRectGetWidth(mask.frame), CGRectGetMaxX(mask.frame) - end,
                      next.path ? CGRectGetWidth(CGPathGetBoundingBox(next.path)) : 0, next.opacity > 0];
    CaptureGuide(view, [NSString stringWithFormat:@"resize-%@-%@.png", orientation, name]);
  };
  after(60, ^{
    show(wide); started();
    after(70, ^{
      after(90, ^{
        after(440, ^{
          settled(wideWidth);
          // 거리 숫자만 바뀌면 폭도 전환도 그대로다.
          step = @"distance";
          for (NSString *text in @[@"12.5km", @"980m", @"30m"]) {
            distance.attributedText = [[NSAttributedString alloc] initWithString:text
                attributes:savedDistance.length ? [savedDistance attributesAtIndex:0 effectiveRange:NULL] : nil];
            show(wide);
            settled(wideWidth);
          }
          step = @"shrink";
          show(@"우회전"); started();
          after(70, ^{
            after(90, ^{
              after(440, ^{
                settled(narrowWidth);
                step = @"retarget";
                show(wide);
                after(130, ^{
                  CGFloat before = CGRectGetWidth(shape(mask));
                  show(@"우회전"); started();
                  [CATransaction flush];
                  // 배치하는 동안에도 앞선 움직임은 계속된다. 뒤로 가지 않으면서 크게 건너뛰지도 않아야 한다.
                  CGFloat onward = CGRectGetWidth(shape(mask)) - before;
                  if (!reduced && (onward < -.7 || onward > 25 ||
                                   before <= narrowWidth + 1 || before >= wideWidth - 1)) {
                    [failed addObject:[NSString stringWithFormat:@"이어가기 %.1f%+.1f", before, onward]];
                  }
                  after(100, ^{
                    // 전환 도중 거리만 바뀌어도 처음부터 다시 움직이지 않는다.
                    CFTimeInterval began = motion().beginTime;
                    distance.text = @"20m";
                    show(@"우회전");
                    if (motion().beginTime != began) [failed addObject:@"거리로 전환 재시작"];
                    after(500, ^{
                      settled(narrowWidth);
                      // 한 프레임 안에 두 번 바뀌어도 그려지지 않은 긴 문구가 좁은 카드에 남지 않는다.
                      step = @"twice";
                      show(wide);
                      show(@"우회전");
                      sample();
                      [timer invalidate];
                      for (CALayer *layer in @[mask, [view valueForKey:@"currentDirectionBacking"], next, label.layer, outgoing.layer, view.nextDirView.layer]) [layer removeAllAnimations];
                      // 폭이 움직이는 도중 상태 문구나 둘러보기로 바뀌면 남은 전환을 버린다.
                      show(wide);
                      [CATransaction flush];
                      [view setValue:KNNaviReroutingStatus forKey:@"maneuverStatus"];
                      show(nil);
                      if (motion() || [label.layer animationForKey:@"opacity"] || [outgoing.layer animationForKey:@"opacity"] ||
                          ![label.text isEqualToString:KNNaviReroutingStatus]) [failed addObject:@"상태로 바뀔 때 남은 전환"];
                      [view setValue:nil forKey:@"maneuverStatus"];
                      show(@"우회전");
                      show(wide);
                      [CATransaction flush];
                      [view naviMapView:view.mapView mapState:MapState_Panning];
                      [banner layoutIfNeeded]; [view layoutIfNeeded];
                      if ([outgoing.layer animationForKey:@"opacity"] || label.alpha > 0 ||
                          [[label.layer animationForKey:@"opacity"] isKindOfClass:CAKeyframeAnimation.class]) [failed addObject:@"둘러보기에 남은 전환"];
                      [view naviMapView:view.mapView mapState:MapState_CurPos];
                      show(@"우회전");
                      capture(@"short");
                      show(wide);
                      capture(@"long");
                      if (reduced && [[NSSet setWithArray:widths] count] > 2) [failed addObject:@"동작 줄이기 중간 폭"];
                      distance.attributedText = savedDistance;
                      show(savedTitle);
                      [view setValue:savedFallback forKey:@"maneuverFallback"];
                      for (CALayer *layer in @[mask, [view valueForKey:@"currentDirectionBacking"], next, label.layer, outgoing.layer, view.nextDirView.layer]) [layer removeAllAnimations];
                      imp_removeBlock(method_setImplementation(update, liveUpdate));
                      complete(@{@"passed": @(failed.count == 0), @"failed": [[NSOrderedSet orderedSetWithArray:failed] array], @"wide": wide ?: @"",
                                 @"narrowWidth": @(narrowWidth), @"wideWidth": @(wideWidth), @"reducedMotion": @(reduced), @"measured": measured, @"widths": widths});
                    });
                  });
                });
              });
            });
          });
        });
      });
    });
  });
}

// 층을 1:1로 그려 흰 글자가 차지한 자리를 pt로 잰다.
static CGRect WhiteInk(CGSize size, void (^draw)(CGContextRef)) {
  UIGraphicsImageRendererFormat *format = [UIGraphicsImageRendererFormat preferredFormat];
  format.scale = 3;
  UIImage *image = [[[UIGraphicsImageRenderer alloc] initWithSize:size format:format] imageWithActions:^(UIGraphicsImageRendererContext *context) {
    [UIColor.blackColor setFill];
    UIRectFill((CGRect){CGPointZero, size});
    draw(context.CGContext);
  }];
  size_t width = CGImageGetWidth(image.CGImage), height = CGImageGetHeight(image.CGImage);
  NSMutableData *pixels = [NSMutableData dataWithLength:width * height];
  CGColorSpaceRef gray = CGColorSpaceCreateDeviceGray();
  CGContextRef bitmap = CGBitmapContextCreate(pixels.mutableBytes, width, height, 8, width, gray, 0);
  CGContextDrawImage(bitmap, CGRectMake(0, 0, width, height), image.CGImage);
  CGContextRelease(bitmap); CGColorSpaceRelease(gray);
  const uint8_t *bytes = pixels.bytes;
  size_t left = width, right = 0, top = height, bottom = 0;
  for (size_t y = 0; y < height; y++) for (size_t x = 0; x < width; x++) if (bytes[y * width + x] > 128) {
    left = MIN(left, x); right = MAX(right, x + 1); top = MIN(top, y); bottom = MAX(bottom, y + 1);
  }
  return right > left ? CGRectMake(left / 3.0, top / 3.0, (right - left) / 3.0, (bottom - top) / 3.0) : CGRectNull;
}

static void MoveDirectionDistanceForTest(UILabel *source, NSString *text) {
  NSAttributedString *old = source.attributedText;
  NSMutableAttributedString *styled = [[NSMutableAttributedString alloc] initWithString:text attributes:[old attributesAtIndex:0 effectiveRange:NULL]];
  [styled setAttributes:[old attributesAtIndex:old.length - 1 effectiveRange:NULL] range:NSMakeRange(text.length - 1, 1)];
  source.attributedText = styled;
}

// 세로 화면의 검색 버튼(GuideShortcuts.tsx)이 움직이기 시작한 지 time초 뒤 간 비율.
static CGFloat ShortcutProgressForTest(CFTimeInterval time, BOOL leaving) {
  CGFloat x = leaving ? time / .18 : (time - .12) / .15, x1 = leaving ? .2 : .42, x2 = leaving ? .2 : .58, low = 0, high = 1;
  if (x <= 0 || x >= 1) return x > 0;
  for (NSInteger i = 0; i < 30; i++) {
    CGFloat t = (low + high) / 2;
    if (3 * (1 - t) * (1 - t) * t * x1 + 3 * (1 - t) * t * t * x2 + t * t * t < x) low = t;
    else high = t;
  }
  return 3 * low * low - 2 * low * low * low;
}

// 둘러보기 전환에서 거리와 문구가 한 벌만 보이며 주행 자리와 둘러보기 자리 사이를 끊김 없이 옮겨 가는지 본다(NAV-207).
static void CheckDirectionTextMotion(KNNaviRouteView *view, NSString *orientation, void (^complete)(NSDictionary *)) {
  UIView *banner = view.curDirView;
  CAShapeLayer *mask = (CAShapeLayer *)banner.layer.mask;
  CALayer *host = [view valueForKey:@"directionMotion"];
  UILabel *source = (UILabel *)banner.subviews[2], *driving = [view valueForKey:@"drivingManeuver"];
  UILabel *browsingDistance = [view valueForKey:@"browsingDistance"], *browsing = [view valueForKey:@"browsingManeuver"];
  id savedTitle = [view valueForKey:@"maneuverTitle"], savedFallback = [view valueForKey:@"maneuverFallback"];
  BOOL reduced = UIAccessibilityIsReduceMotionEnabled();
  Method update = class_getInstanceMethod(KNNaviRouteView.class, NSSelectorFromString(@"showManeuver:fallback:status:arrowHidden:nextUnconfirmed:"));
  IMP liveUpdate = method_setImplementation(update, imp_implementationWithBlock(^(id a, id b, id c, id d, BOOL e, BOOL f) {}));
  NSMutableOrderedSet<NSString *> *failed = [NSMutableOrderedSet new];
  NSMutableDictionary *measured = [NSMutableDictionary new];
  __block NSString *step = @"";
  __block NSInteger frames = 0;
  void (^fail)(NSString *) = ^(NSString *what) { [failed addObject:[NSString stringWithFormat:@"%@ %@", step, what]]; };
  void (^lay)(void) = ^{ [banner setNeedsLayout]; [view setNeedsLayout]; [view layoutIfNeeded]; [banner layoutIfNeeded]; };
  void (^show)(NSString *) = ^(NSString *title) {
    [view setValue:title forKey:@"maneuverTitle"]; [view setValue:nil forKey:@"maneuverFallback"]; lay();
  };
  // 검색 버튼이 받은 움직임: 시작 시각과 방향(끌기 1, 복귀 -1).
  NSMutableArray<NSArray<NSNumber *> *> *shortcutMoves = [NSMutableArray new];
  void (^map)(MapState) = ^(MapState state) {
    BOOL before = view.mapDetached;
    [view naviMapView:view.mapView mapState:state]; lay();
    if (before != view.mapDetached) [shortcutMoves addObject:@[@(CACurrentMediaTime()), @(before ? -1 : 1)]];
  };
  BOOL portrait = CGRectGetHeight(view.bounds) > CGRectGetWidth(view.bounds);
  const CGFloat shortcutX = CGRectGetMinX(mask.frame) + CGRectGetWidth(view.bounds) - 24 - 24, shortcutY = CGRectGetMinY(mask.frame) + 24;
  void (^after)(NSInteger, dispatch_block_t) = ^(NSInteger ms, dispatch_block_t block) {
    dispatch_after(dispatch_time(DISPATCH_TIME_NOW, ms * NSEC_PER_MSEC), dispatch_get_main_queue(), block);
  };
  CAShapeLayer *nextBacking = [view valueForKey:@"nextDirectionBacking"];
  CAAnimation *(^motion)(void) = ^CAAnimation *{ return [host animationForKey:@"shadowRadius"]; };
  // 거리의 첫 글자가 지금 화면에 있는 자리.
  CGPoint (^first)(void) = ^CGPoint {
    CALayer *glyph = host.sublayers.lastObject.sublayers.firstObject;
    return (glyph.presentationLayer ?: glyph).position;
  };
  void (^sample)(void) = ^{
    [CATransaction flush];
    if (!motion()) return;
    BOOL pending = [view valueForKey:@"maneuverTitle"] == nil;
    UILabel *shown = pending ? (view.mapDetached ? browsing : driving) : view.mapDetached ? browsingDistance : source;
    CGFloat moved = (host.presentationLayer ?: host).opacity, real = (shown.layer.presentationLayer ?: shown.layer).opacity;
    // 시간이 다 된 전환은 치워지기 전에도 이미 실제 라벨로 바뀌어 있다.
    if (moved < .01 && real > .99) return;
    frames++;
    if (moved < .99) fail(@"옮기는 글자가 안 보임");
    if (real > .01) fail(@"거리가 두 벌");
    shown = view.mapDetached ? browsing : driving;
    if ((shown.layer.presentationLayer ?: shown.layer).opacity > .01 && ![[view valueForKey:@"maneuverLeaving"] boolValue]) fail(@"문구가 두 벌");
    if ((source.alpha > 0) + (browsingDistance.alpha > 0) != !pending) fail(@"VoiceOver가 읽는 거리 수");
    CAShapeLayer *seen = mask.presentationLayer ?: mask;
    CGRect card = CGRectOffset(CGPathGetBoundingBox(seen.path), CGRectGetMinX(mask.frame), CGRectGetMinY(mask.frame));
    // 카드의 둥근 모서리(14)와 검색 버튼(지름 48) 사이. 앱이 그리는 버튼은 카드보다 20~60ms 늦다(NAV-211).
    for (NSInteger lag = 20; portrait && lag <= 60; lag += 20) {
      CGFloat progress = 0;
      for (NSArray<NSNumber *> *move in shortcutMoves) {
        progress += move[1].doubleValue * ShortcutProgressForTest(CACurrentMediaTime() - move[0].doubleValue - lag / 1000.0, move[1].doubleValue > 0);
      }
      CGFloat dx = MAX(0, shortcutX - (CGRectGetMaxX(card) - 14)), dy = MAX(0, shortcutY + 68 * MIN(1, MAX(0, progress)) - (CGRectGetMaxY(card) - 14));
      CGFloat space = hypot(dx, dy) - 14 - 24;
      NSString *key = [step stringByAppendingString:@" 버튼 간격"];
      measured[key] = @(MIN([measured[key] ?: @(CGFLOAT_MAX) doubleValue], space));
      if (space < 3) fail(@"검색 버튼에 닿음");
    }
    // 보이는 다음 회전은 움직이는 카드 아랫변에 붙어 있다(나타날 때 최대 5pt 위에서 내려온다).
    CALayer *next = view.nextDirView.layer.presentationLayer ?: view.nextDirView.layer;
    CGFloat gap = CGRectGetMinY([view convertRect:next.frame toView:banner]) - CGRectGetMaxY(card);
    if ((nextBacking.presentationLayer ?: nextBacking).opacity > .02 && next.opacity > .02 && (gap > .7 || gap < -5.7)) {
      fail(@"다음 회전과 틈");
      measured[[step stringByAppendingString:@" 틈"]] = @(gap);
    }
    NSArray<CALayer *> *glyphs = host.sublayers.lastObject.sublayers;
    // 한 글자의 두 서체 가운데 하나는 늘 완전히 보인다.
    for (NSUInteger i = 0; i < glyphs.count / 2; i++) {
      CGFloat a = (glyphs[i].presentationLayer ?: glyphs[i]).opacity, b = (glyphs[i + glyphs.count / 2].presentationLayer ?: glyphs[i + glyphs.count / 2]).opacity;
      if (MAX(a, b) < .97) fail([NSString stringWithFormat:@"거리가 흐려짐 %.2f/%.2f", a, b]);
    }
    for (CALayer *line in host.sublayers) for (CALayer *glyph in line.sublayers) {
      CALayer *g = glyph.presentationLayer ?: glyph;
      if (g.opacity * (line.presentationLayer ?: line).opacity < .1) continue;
      CGFloat half = (g.bounds.size.width / 2 - 5) * [[g valueForKeyPath:@"transform.scale.x"] doubleValue];
      CGFloat sx = [[g valueForKeyPath:@"transform.scale.x"] doubleValue], sy = [[g valueForKeyPath:@"transform.scale.y"] doubleValue];
      if (fabs(sx - sy) > .001) fail(@"글자 비율");
      if (g.position.x + half > CGRectGetMaxX(card) + .5 || g.position.x - half < CGRectGetMinX(card) - .5 ||
          g.position.y > CGRectGetMaxY(card) - 1) {
        fail(@"글자가 카드 밖");
        measured[[step stringByAppendingString:@" 카드 밖"]] = [NSString stringWithFormat:@"%@ %@", NSStringFromCGPoint(g.position), NSStringFromCGRect(card)];
      }
    }
  };
  // 끝난 뒤 남은 층(보이지 않음)은 도착 자리에 있다. 실제 라벨과 글자 자리가 같아야 바뀌는 순간이 보이지 않는다.
  void (^landed)(UILabel *, UILabel *) = ^(UILabel *distance, UILabel *maneuver) {
    if (motion() || [distance.layer animationForKey:@"motomapDirectionTextHold"] || [maneuver.layer animationForKey:@"motomapDirectionTextHold"]) fail(@"끝난 뒤 남은 전환");
    if (reduced) { if (host.sublayers.count) fail(@"동작 줄이기에 옮기는 글자"); return; }
    NSArray<UILabel *> *labels = @[maneuver, distance];
    if (host.sublayers.count != 2) { fail(@"옮긴 줄 수"); return; }
    for (NSUInteger i = 0; i < 2; i++) {
      UILabel *label = labels[i];
      CGRect frame = [label.superview convertRect:label.frame toView:banner];
      CGSize size = CGSizeMake(CGRectGetMaxX(frame) + 20, CGRectGetMaxY(frame) + 20);
      CGRect real = WhiteInk(size, ^(CGContextRef context) { CGContextTranslateCTM(context, frame.origin.x, frame.origin.y); [label.layer renderInContext:context]; });
      CGRect moved = WhiteInk(size, ^(CGContextRef context) { [host.sublayers[i] renderInContext:context]; });
      measured[[NSString stringWithFormat:@"%@ %@", step, i ? @"거리" : @"문구"]] = [NSString stringWithFormat:@"%@ 라벨 %@ 옮긴 글자 %@", label.text, NSStringFromCGRect(real), NSStringFromCGRect(moved)];
      if (CGRectIsNull(real) || CGRectIsNull(moved) || fabs(CGRectGetMinX(real) - CGRectGetMinX(moved)) > 1 || fabs(CGRectGetMaxX(real) - CGRectGetMaxX(moved)) > 1 ||
          fabs(CGRectGetMinY(real) - CGRectGetMinY(moved)) > 1 || fabs(CGRectGetMaxY(real) - CGRectGetMaxY(moved)) > 1) fail(i ? @"거리 도착 자리" : @"문구 도착 자리");
    }
  };
  void (^started)(void) = ^{
    if (reduced ? motion() != nil : fabs(motion().duration - [mask animationForKey:@"path"].duration) > .001) fail(@"카드와 다른 시간");
  };
  NSTimer *timer = [NSTimer scheduledTimerWithTimeInterval:1.0 / 120 repeats:YES block:^(NSTimer *unused) { sample(); }];
  show(@"우회전");
  after(600, ^{
    // 배치하기 전에 갔다 돌아오면 보이는 상태가 그대로이므로 움직이지 않는다.
    step = @"두 번 바뀜";
    [view naviMapView:view.mapView mapState:MapState_Panning]; [view naviMapView:view.mapView mapState:MapState_CurPos]; lay();
    if (motion() || [mask animationForKey:@"path"]) fail(@"없던 전환");
    step = @"둘러보기"; map(MapState_Panning); started();
    after(600, ^{
      landed(browsingDistance, browsing);
      step = @"복귀"; map(MapState_CurPos); started();
      after(800, ^{
        landed(source, driving);
        step = @"되돌리기"; map(MapState_Panning);
        after(130, ^{
          [CATransaction flush];
          CGPoint before = first();
          map(MapState_CurPos); started(); [CATransaction flush];
          CGPoint now = first();
          measured[@"되돌리는 순간 거리 글자"] = [NSString stringWithFormat:@"%@ → %@", NSStringFromCGPoint(before), NSStringFromCGPoint(now)];
          // 왼쪽으로 가던 글자가 되돌리는 순간 뒤(오른쪽)로 튀지 않는다. 배치하는 동안 가던 만큼은 더 간다.
          if (!reduced && (now.x > before.x + .7 || now.x < before.x - 20)) fail([NSString stringWithFormat:@"튐 %@ %@", NSStringFromCGPoint(before), NSStringFromCGPoint(now)]);
          after(60, ^{
            // 짧게 되돌린 뒤 다시 끌어도 문구가 비지 않는다.
            step = @"다시 끌기"; map(MapState_Panning); started(); [CATransaction flush];
            CALayer *line = host.sublayers.firstObject;
            if (!reduced && (line.presentationLayer ?: line).opacity < .99) fail(@"문구가 빔");
            after(60, ^{
              // 화면 시계가 뒤로 가도 남은 시간이 한없이 늘지 않는다.
              NSArray *steps = [view valueForKey:@"motionSteps"];
              id step0 = steps.firstObject, begin0 = [step0 valueForKey:@"begin"];
              if (!reduced) {
                [step0 setValue:@([begin0 doubleValue] + 1e6) forKey:@"begin"];
                lay();
                if ([[view valueForKey:@"motionSteps"] containsObject:step0] || [mask animationForKey:@"path"].duration > .28) fail(@"시계가 바뀐 움직임");
                [step0 setValue:begin0 forKey:@"begin"];
                [view setValue:steps forKey:@"motionSteps"];
              }
              // 옮기는 도중 숫자가 바뀌면 같은 시간표로 새 숫자를 옮긴다.
              step = @"거리 변경";
              CFTimeInterval ends = motion().beginTime + motion().duration;
              CGPoint before = first();
              NSString *text = [source.attributedText.string isEqualToString:@"70m"] ? @"60m" : @"70m";
              MoveDirectionDistanceForTest(source, text); lay();
              if (!reduced && (![[view valueForKeyPath:@"movingText.distance.string"] isEqual:browsingDistance.attributedText.string] ||
                               fabs(motion().beginTime + motion().duration - ends) > .002)) fail(@"새 숫자나 시간표");
              [CATransaction flush];
              CGPoint now = first();
              if (!reduced && fabs(before.y - now.y) > 5) fail(@"높이가 튐");
              after(600, ^{
                landed(browsingDistance, browsing);
                step = @"복귀 중 문구 변경"; map(MapState_CurPos);
                after(100, ^{
                  [CATransaction flush];
                  CALayer *old = ((CALayer *)host.sublayers.firstObject).sublayers.firstObject;
                  CGPoint before = (old.presentationLayer ?: old).position;
                  show(@"강남순환고속도로 진입로 앞"); [CATransaction flush];
                  CGPoint now = (old.presentationLayer ?: old).position;
                  measured[@"복귀 중 문구 변경 이전 문구"] = [NSString stringWithFormat:@"%@ → %@", NSStringFromCGPoint(before), NSStringFromCGPoint(now)];
                  if (!reduced && (now.y < before.y - .7 || now.y > before.y + 25)) fail(@"이전 문구가 튐");
                  if (!reduced && ![[view valueForKey:@"maneuverLeaving"] boolValue]) fail(@"이전 문구가 사라지지 않음");
                  after(800, ^{
                    if (motion() || ![driving.text isEqualToString:@"강남순환고속도로 진입로 앞"]) fail(@"마지막 문구");
                    step = @"긴 문구"; map(MapState_Panning); started();
                    after(600, ^{
                      landed(browsingDistance, browsing);
                      step = @"폭 전환 중 끌기"; show(@"강남순환고속도로 앞"); map(MapState_CurPos);
                      after(800, ^{
                        show(@"우회전");
                        after(80, ^{
                          map(MapState_Panning); started();
                          after(600, ^{
                            landed(browsingDistance, browsing);
                            step = @"상태 문구"; map(MapState_CurPos);
                            [view setValue:KNNaviReroutingStatus forKey:@"maneuverStatus"]; show(nil);
                            if (motion()) fail(@"상태로 바뀔 때 남은 전환");
                            after(600, ^{
                              map(MapState_Panning); started();
                              if (!reduced && host.sublayers.count != 1) fail(@"거리 없이 옮긴 줄 수");
                              after(600, ^{
                                map(MapState_CurPos);
                                [view setValue:nil forKey:@"maneuverStatus"];
                                // 맞는 그림이 없어 화살표 없이 거리와 이름만 있는 카드도 같은 길을 간다.
                                step = @"화살표 없음"; [view setValue:@YES forKey:@"maneuverArrowHidden"]; show(@"목적지");
                                after(600, ^{
                                map(MapState_Panning); started();
                                after(600, ^{
                                landed(browsingDistance, browsing);
                                step = @"화살표 없는 복귀"; map(MapState_CurPos); started();
                                after(800, ^{
                                landed(source, driving);
                                [view setValue:@NO forKey:@"maneuverArrowHidden"]; [view setValue:savedFallback forKey:@"maneuverFallback"];
                                [view setValue:savedTitle forKey:@"maneuverTitle"]; lay();
                                after(800, ^{
                                  [timer invalidate];
                                  imp_removeBlock(method_setImplementation(update, liveUpdate));
                                  if (!reduced && frames < 30) [failed addObject:[NSString stringWithFormat:@"확인한 프레임 %ld", (long)frames]];
                                  complete(@{@"passed": @(failed.count == 0), @"failed": failed.array, @"frames": @(frames), @"measured": measured});
                                });
                                });
                                });
                                });
                              });
                            });
                          });
                        });
                      });
                    });
                  });
                });
              });
            });
          });
        });
      });
    });
  });
}

static void CheckTurnMotion(KNNaviRouteView *view, NSString *orientation, void (^complete)(NSDictionary *)) {
  CheckCardResize(view, orientation, ^(NSDictionary *resize) {
    CheckNextTurnGhost(view, orientation, ^(NSDictionary *ghost) {
      CheckDirectionTextMotion(view, orientation, ^(NSDictionary *text) {
        NSMutableDictionary *result = ghost.mutableCopy;
        result[@"cardResize"] = resize;
        result[@"textMotion"] = text;
        result[@"passed"] = @([ghost[@"passed"] boolValue] && [resize[@"passed"] boolValue] && [text[@"passed"] boolValue]);
        complete(result);
      });
    });
  });
}

static void BeginFollowReturn(KNNaviRouteView *routeView, dispatch_block_t started) {
  [routeView naviMapView:routeView.mapView mapState:MapState_Panning];
  [routeView layoutIfNeeded];
  dispatch_after(dispatch_time(DISPATCH_TIME_NOW, 65 * NSEC_PER_MSEC), dispatch_get_main_queue(), ^{
    [routeView naviMapView:routeView.mapView mapState:MapState_CurPos];
    [routeView layoutIfNeeded];
    started();
  });
}

static void CheckReturnTeardown(KNNaviRouteView *routeView, void (^complete)(BOOL)) {
  BeginFollowReturn(routeView, ^{
    BOOL reduced = UIAccessibilityIsReduceMotionEnabled();
    dispatch_after(dispatch_time(DISPATCH_TIME_NOW, 252 * NSEC_PER_MSEC), dispatch_get_main_queue(), ^{
      UIView *next = routeView.nextDirView;
      CAShapeLayer *backing = [routeView valueForKey:@"nextDirectionBacking"];
      BOOL fading = [next.layer animationForKey:@"motomapNextDirectionFade"] != nil;
      [routeView naviMapView:routeView.mapView mapState:MapState_Zoom];
      [routeView layoutIfNeeded];
      dispatch_after(dispatch_time(DISPATCH_TIME_NOW, 45 * NSEC_PER_MSEC), dispatch_get_main_queue(), ^{
        BOOL cancelled = NextTurnPresentationOpacity(next.layer) < .01 && NextTurnPresentationOpacity(backing) < .01 &&
            ![next.layer animationForKey:@"motomapNextDirectionFade"];
        [routeView naviMapView:routeView.mapView mapState:MapState_CurPos];
        [routeView layoutIfNeeded];
        dispatch_after(dispatch_time(DISPATCH_TIME_NOW, 252 * NSEC_PER_MSEC), dispatch_get_main_queue(), ^{
          BOOL retryFading = [next.layer animationForKey:@"motomapNextDirectionFade"] != nil;
          UIView *host = routeView.superview;
          [routeView removeFromSuperview];
          dispatch_after(dispatch_time(DISPATCH_TIME_NOW, 340 * NSEC_PER_MSEC), dispatch_get_main_queue(), ^{
            BOOL torn = !routeView.window &&
                ![next.layer animationForKey:@"motomapNextDirectionFade"] && next.alpha == 0 && backing.opacity == 0 &&
                cancelled && fading == !reduced && retryFading == !reduced;
            // 경로 미리보기에서 돌아올 때처럼 회전이 그대로인 채 다시 붙으면 다음 안내 줄도 바로 보인다.
            [host addSubview:routeView]; [host layoutIfNeeded];
            BOOL restored = next.alpha == 1 && backing.opacity == 1 && ![next.layer animationForKey:@"motomapNextDirectionFade"];
            // 떨어져 있는 동안 다음 안내가 없어졌으면 빈 줄을 만들지 않는다.
            [routeView removeFromSuperview];
            [routeView setValue:@YES forKey:@"nextDirectionUnconfirmed"];
            [host addSubview:routeView]; [host layoutIfNeeded];
            BOOL empty = next.alpha == 0 && backing.opacity == 0;
            [routeView removeFromSuperview];
            [routeView setValue:@NO forKey:@"nextDirectionUnconfirmed"];
            if (!restored || !empty) NSLog(@"FAIL next turn after reattach restored=%d empty=%d", restored, empty);
            complete(torn && restored && empty);
          });
        });
      });
    });
  });
}

@interface ProbeScene : UIResponder <UIWindowSceneDelegate>
@property(nonatomic,strong) UIWindow *window;
@property(nonatomic,strong) NSTimer *timer;
@property(nonatomic) NSInteger samples;
@property(nonatomic, strong) KNRoute *otherRoute;
@end
@implementation ProbeScene
- (void)write:(NSDictionary *)value file:(NSString *)file {
 NSData *json=[NSJSONSerialization dataWithJSONObject:value options:0 error:nil];
 NSString *dir=NSSearchPathForDirectoriesInDomains(NSDocumentDirectory,NSUserDomainMask,YES).firstObject;
 [json writeToFile:[dir stringByAppendingPathComponent:file] atomically:YES];
}
- (void)fail:(NSString *)phase code:(NSString *)code { [self write:@{@"result":@"ERROR",@"phase":phase,@"code":code?:@"unknown"} file:@"traffic-result.json"]; }
- (void)scene:(UIScene *)scene willConnectToSession:(UISceneSession *)session options:(UISceneConnectionOptions *)options {
 Method sdkDraw = class_getInstanceMethod(NSClassFromString(@"KNLaneView"), @selector(drawLanes:type:nightMode:));
 if (!sdkDraw) { [self fail:@"lane renderer" code:@"missing"]; return; }
 OriginalSDKLaneDraw = (SDKLaneFixtureDraw)method_getImplementation(sdkDraw);
 self.window=[[UIWindow alloc] initWithWindowScene:(UIWindowScene *)scene]; self.window.rootViewController=[UIViewController new]; [self.window makeKeyAndVisible];
 NSDictionary *config=[NSDictionary dictionaryWithContentsOfFile:[NSBundle.mainBundle pathForResource:@"ProbeConfig" ofType:@"plist"]];
 [KNSDKBridge setLocationUseAllowed:YES];
 [KNSDKBridge initializeWithAppKey:config[@"key"] clientVersion:@"1.2.11" completion:^(NSString *code,NSString *error){
 dispatch_async(dispatch_get_main_queue(),^{
  if(error){[self fail:@"auth" code:code];return;}
  KNSDK *sdk=KNSDK.sharedInstance;
  IntPoint start=[sdk convertWGS84ToKATECWithLongitude:127.0276 latitude:37.4977];
  IntPoint goal=[sdk convertWGS84ToKATECWithLongitude:127.0592 latitude:37.5081];
  KNPOI *origin=[[KNPOI alloc] initWithName:@"Probe origin" x:start.x y:start.y];
  KNPOI *destination=[[KNPOI alloc] initWithName:@"Probe goal" x:goal.x y:goal.y];
  [sdk makeTripWithStart:origin goal:destination vias:nil completion:^(KNError *error,KNTrip *trip){
   if(error||!trip){[self fail:@"trip" code:[KNSDKBridge errorCodeOf:error]];return;}
   trip.routeConfig=[[KNRouteConfiguration alloc] initWithCarType:KNCarType_Bike];
   [trip routeWithPriority:KNRoutePriority_Recommand avoidOptions:KNRouteAvoidOption_None completion:^(KNError *error,NSArray<KNRoute *> *routes){
    dispatch_async(dispatch_get_main_queue(),^{
     if(error||!routes.count){[self fail:@"route" code:[KNSDKBridge errorCodeOf:error]];return;}
     // 교통 막대 테스트는 독립 UIKit 앱에서 RN 준비 신호를 대체한다.
     [KNNaviBottomPanel setSurfaceFactory:^UIView *(NSDictionary *props) {
       dispatch_async(dispatch_get_main_queue(), ^{
         [KNNaviBottomPanel surfaceRendered:props[@"token"] menu:[props[@"menu"] boolValue]];
       });
       return [UIView new];
     } event:nil];
     StationaryTrafficController *host=[StationaryTrafficController new];
     [host setValue:trip forKey:@"trip"]; [host setValue:@NO forKey:@"preview"];
     self.window.rootViewController=host; [self.window makeKeyAndVisible];
     [sdk makeTripWithStart:destination goal:origin vias:nil completion:^(KNError *otherError, KNTrip *otherTrip) {
       if (otherError || !otherTrip) { [self fail:@"reverse trip" code:[KNSDKBridge errorCodeOf:otherError]]; return; }
       otherTrip.routeConfig = [[KNRouteConfiguration alloc] initWithCarType:KNCarType_Bike];
       [otherTrip routeWithPriority:KNRoutePriority_Recommand avoidOptions:KNRouteAvoidOption_None completion:^(KNError *reverseError, NSArray<KNRoute *> *reverseRoutes) {
         dispatch_async(dispatch_get_main_queue(), ^{
           if (reverseError || !reverseRoutes.count) { [self fail:@"reverse route" code:[KNSDKBridge errorCodeOf:reverseError]]; return; }
           self.otherRoute = reverseRoutes.firstObject;
           self.timer=[NSTimer scheduledTimerWithTimeInterval:1 repeats:YES block:^(NSTimer *timer){[self sample];}];
         });
       }];
     }];
    });
   }];
  }];
 });
 }];
}
- (void)sample {
 StationaryTrafficController *host=(id)self.window.rootViewController;
 KNGuidance *guidance=[host valueForKey:@"guidance"];
 KNGuide_Location *guide=guidance.locationGuide;
 KNGPSData *gps=guide.gpsOrigin;
 KNNaviTrafficBar *bar=[host valueForKey:@"trafficBar"];
 id panel=[host valueForKey:@"bottomPanel"];
 id stored=[host valueForKey:@"trafficLocationGuide"];
 id matchedRoute=[host valueForKey:@"trafficMatchedRoute"];
 KNRoute *route=guidance.routesOnGuide.firstObject;
 KNLocation *origin=route.mainRoadList.firstObject.fromLocation;
 NSMutableDictionary *d=[@{@"samples":@(++self.samples),@"callbacks":@(host.locationCallbacks),@"firstCallbackHadBar":@(host.firstCallbackHadBar),
 @"barExists":@(bar!=nil),@"barHidden":@(bar.hidden),@"states":@(bar.states.count),@"barFrame":NSStringFromCGRect(bar.frame),
 @"panelReady":[panel valueForKey:@"ready"]?:@NO,@"panelExpanded":[panel valueForKey:@"expanded"]?:@NO,
 @"controlsHidden":[host valueForKey:@"mapControlsHidden"],@"mapDetached":[host valueForKey:@"mapDetached"],
 @"screenState":[host valueForKey:@"naviScreenState"],@"hasScreenState":[host valueForKey:@"hasNaviScreenState"],
 @"routeChanging":[host valueForKey:@"trafficRouteChanging"],@"guideState":@(guidance.guideState),
 @"primaryExists":@(guide.locationForPrimaryRoute!=nil),@"locationExists":@(guide.location!=nil),@"storedGuide":@(stored!=nil),
 @"sameRoute":@(matchedRoute!=nil&&matchedRoute==guidance.routesOnGuide.firstObject),@"routeCount":@(guidance.routesOnGuide.count),@"originExists":@(origin!=nil),@"originIsRouteStart":@(origin&&llabs((int64_t)[route remainDistFromLocation:origin]-route.totalDist)<=3),@"routeGetterStable":@(route==guidance.routesOnGuide.firstObject),
 @"gpsValid":@(gps.valid),@"gpsTrusted":@(gps.posTrust),@"gpsFresh":@(gps.timestamp&&fabs(gps.timestamp.timeIntervalSinceNow)<=10),
 @"active":@(UIApplication.sharedApplication.applicationState==UIApplicationStateActive)} mutableCopy];
 [self write:d file:@"traffic-state.json"];
 if(self.samples>=20){
  [self.timer invalidate];
  d[@"originProfileCount"]=@(origin?KNNaviTrafficStates(origin,[route remainDistFromLocation:origin]).count:0);
  BOOL visible=bar && !bar.hidden && bar.states.count;
  BOOL colorMatched=visible && CheckVehicleGPSColors(host, bar);
  KNNaviRouteView *routeView=[host valueForKey:@"naviView"];
  // 이 앱에는 GPS가 오지 않는다. 10초가 지난 지금도 회전과 거리, 다음 회전이 보여야 한다.
  UILabel *turnDistance=(UILabel *)routeView.curDirView.subviews[2];
  BOOL keptDistance=[[routeView valueForKey:@"maneuverTitle"] length] && turnDistance.text.length && turnDistance.alpha==1 && !turnDistance.hidden;
  d[@"cardWithoutGPS"]=@{@"title":[routeView valueForKey:@"maneuverTitle"]?:@"",@"status":[routeView valueForKey:@"maneuverStatus"]?:@"",@"distance":turnDistance.text?:@"",@"nextShown":@(((CALayer *)[routeView valueForKey:@"nextDirectionBacking"]).opacity>0),@"passed":@(keptDistance)};
  [host setValue:NSDate.date forKey:@"turnConfirmedAt"];
  [host performSelector:@selector(updateBottomPanel)];
  [NSTimer scheduledTimerWithTimeInterval:1 repeats:YES block:^(NSTimer *timer){[host setValue:NSDate.date forKey:@"turnConfirmedAt"];}];
  [routeView layoutIfNeeded];
  NSMutableArray *mixedLaneChecks = [NSMutableArray new];
  NSMutableArray *laneArtworkChecks = [NSMutableArray new];
  NSMutableArray *portraitLaneScaleChecks = [NSMutableArray new];
  NSMutableArray *portraitPocketTail = [NSMutableArray new];
  BOOL compactLane=CheckCompactLane(routeView, CGRectGetMaxY([panel frame])-KNNaviBottomCollapsedHeight,
                                   mixedLaneChecks, laneArtworkChecks);
  compactLane = CheckSDKLaneArrows(routeView, portraitLaneScaleChecks) && compactLane;
  compactLane = CheckTenPocketTail(routeView, portraitPocketTail) && compactLane;
  d[@"mixedLaneChecks"] = mixedLaneChecks;
  NSDictionary *portraitDistance = CheckLaneDistance(routeView, @"lane-distance-portrait");
  d[@"portraitLaneDistance"] = portraitDistance;
  NSDictionary *portraitAhead = CheckAheadLane(routeView, @"lane-ahead-portrait");
  d[@"portraitLaneAhead"] = portraitAhead;
  NSDictionary *portraitTaps = CheckReportTaps(routeView);
  d[@"portraitReportTaps"] = portraitTaps;
  d[@"laneArtworkChecks"] = laneArtworkChecks;
  d[@"portraitLaneScaleChecks"] = portraitLaneScaleChecks;
  d[@"portraitPocketTail"] = portraitPocketTail;
  BOOL compactDirection=CheckCompactDirection(routeView, route, self.otherRoute);
  d[@"sdkVehicleColorMatched"]=@(colorMatched);
  d[@"sdkCompactLaneMatched"]=@(compactLane);
  d[@"sdkCompactDirectionMatched"]=@(compactDirection);
  d[@"maneuverTextChecks"] = ManeuverTextChecks ?: @{};
  d[@"sdkNextTurnTextWhite"]=@(CheckNextDirectionColor(routeView));
  d[@"directionIconSize"]=NSStringFromCGSize(routeView.curDirView.subviews[1].frame.size);
  d[@"directionCard"]=NSStringFromCGRect(routeView.curDirView.layer.mask.frame);
  UILabel *maneuver = [routeView valueForKey:@"drivingManeuver"];
  d[@"directionManeuver"] = maneuver.text ?: @"";
  d[@"maneuverTitlesMatched"] = @(CheckManeuverTitles());
  d[@"result"]=visible?(colorMatched?(compactLane?@"VISIBLE":@"LANE_MISMATCH"):@"COLOR_MISMATCH"):@"INVISIBLE";
  if (visible && !keptDistance) d[@"result"]=@"TURN_DISTANCE_MISMATCH";
  if (![portraitAhead[@"passed"] boolValue] && [d[@"result"] isEqual:@"VISIBLE"]) d[@"result"] = @"PORTRAIT_LANE_AHEAD_MISMATCH";
  if (![portraitTaps[@"passed"] boolValue] && [d[@"result"] isEqual:@"VISIBLE"]) d[@"result"] = @"PORTRAIT_REPORT_TAP_MISMATCH";
  NSDictionary *sizePriority = CheckLandscapeJunctionSizePriority();
  d[@"landscapeJunctionSizePriority"] = sizePriority;
  NSDictionary *waypoint = CheckWaypointCard(routeView, route, @"waypoint-portrait.png");
  d[@"portraitWaypoint"] = waypoint;
  if (![waypoint[@"passed"] boolValue] && [d[@"result"] isEqual:@"VISIBLE"]) d[@"result"] = @"WAYPOINT_MISMATCH";
  if (![sizePriority[@"passed"] boolValue] && [d[@"result"] isEqual:@"VISIBLE"]) d[@"result"] = @"LANDSCAPE_JUNCTION_SIZE_MISMATCH";
  if (visible && colorMatched && compactLane && (!compactDirection || ![d[@"maneuverTitlesMatched"] boolValue])) d[@"result"]=@"DIRECTION_MISMATCH";
  CheckDirectionBrowsing(routeView, route, ^(BOOL directionBrowsing, NSDictionary *browsingChecks) {
    d[@"sdkDirectionBrowsingMatched"] = @(directionBrowsing);
    d[@"browsingChecks"] = browsingChecks;
    d[@"sdkSpeedGapMatched"] = @(CheckSpeedGap(routeView));
    if (visible && colorMatched && compactLane && compactDirection && !directionBrowsing) d[@"result"] = @"BROWSE_MISMATCH";
    if (![d[@"sdkNextTurnTextWhite"] boolValue] && [d[@"result"] isEqual:@"VISIBLE"]) d[@"result"] = @"NEXT_TEXT_MISMATCH";
    if (![d[@"sdkSpeedGapMatched"] boolValue] && [d[@"result"] isEqual:@"VISIBLE"]) d[@"result"] = @"SPEED_GAP_MISMATCH";
    if (!CaptureGuide(host.view, @"traffic-live.png")) d[@"result"] = @"CAPTURE_FAILED";
    CheckTurnMotion(routeView, @"portrait", ^(NSDictionary *portraitGhost) {
      d[@"portraitNextTurn"] = portraitGhost;
      if (![portraitGhost[@"passed"] boolValue] && [d[@"result"] isEqual:@"VISIBLE"]) d[@"result"] = @"NEXT_TURN_GHOST";
      CheckJunctionImage(routeView, host.view, panel, bar, origin, ^(NSDictionary *junction) {
        d[@"junction"] = junction;
        if (![junction[@"passed"] boolValue] && [d[@"result"] isEqual:@"VISIBLE"]) d[@"result"] = @"JUNCTION_MISMATCH";
        [host setNeedsUpdateOfSupportedInterfaceOrientations];
        UIWindowSceneGeometryPreferencesIOS *preferences = [[UIWindowSceneGeometryPreferencesIOS alloc]
            initWithInterfaceOrientations:UIInterfaceOrientationMaskLandscapeRight];
        [self.window.windowScene requestGeometryUpdateWithPreferences:preferences errorHandler:^(NSError *error) {
          d[@"landscapeRotationError"] = @(error.code);
        }];
        dispatch_after(dispatch_time(DISPATCH_TIME_NOW, NSEC_PER_SEC), dispatch_get_main_queue(), ^{
          NSMutableArray *landscapeLaneScaleChecks = [NSMutableArray new];
          if (!CheckSDKLaneArrows(routeView, landscapeLaneScaleChecks) && [d[@"result"] isEqual:@"VISIBLE"]) {
            d[@"result"] = @"LANDSCAPE_LANE_MISMATCH";
          }
          d[@"landscapeLaneScaleChecks"] = landscapeLaneScaleChecks;
          NSMutableArray *landscapePocketTail = [NSMutableArray new];
          if (!CheckTenPocketTail(routeView, landscapePocketTail) && [d[@"result"] isEqual:@"VISIBLE"]) {
            d[@"result"] = @"LANDSCAPE_POCKET_TAIL_MISMATCH";
          }
          d[@"landscapePocketTail"] = landscapePocketTail;
          NSDictionary *laneDistance = CheckLaneDistance(routeView, @"lane-distance-landscape");
          d[@"landscapeLaneDistance"] = laneDistance;
          if (![laneDistance[@"passed"] boolValue] && [d[@"result"] isEqual:@"VISIBLE"]) d[@"result"] = @"LANDSCAPE_LANE_DISTANCE_MISMATCH";
          NSDictionary *laneAhead = CheckAheadLane(routeView, @"lane-ahead-landscape");
          d[@"landscapeLaneAhead"] = laneAhead;
          if (![laneAhead[@"passed"] boolValue] && [d[@"result"] isEqual:@"VISIBLE"]) d[@"result"] = @"LANDSCAPE_LANE_AHEAD_MISMATCH";
          NSDictionary *laneFirst = CheckLaneBeforeJunction(routeView);
          d[@"landscapeLaneBeforeJunction"] = laneFirst;
          if (![laneFirst[@"passed"] boolValue] && [d[@"result"] isEqual:@"VISIBLE"]) d[@"result"] = @"LANDSCAPE_LANE_ORDER_MISMATCH";
          NSDictionary *centerTurn = CheckLandscapeCenterTurn(routeView);
          d[@"landscapeCenterTurn"] = centerTurn;
          if (![centerTurn[@"passed"] boolValue] && [d[@"result"] isEqual:@"VISIBLE"]) {
            d[@"result"] = @"LANDSCAPE_CENTER_TURN_MISMATCH";
          }
          NSDictionary *lost = CheckHeldTurnDistance(routeView, route, @"current-turn-lost-landscape.png");
          NSDictionary *emptied = CheckHiddenTurnCard(routeView, route, @"current-turn-hidden-landscape.png", @"current-turn-goal-landscape.png");
          d[@"landscapeHeldTurnDistance"] = lost;
          d[@"landscapeHiddenTurnCard"] = emptied;
          NSDictionary *longNames = CheckLongManeuvers(routeView, @"landscape");
          d[@"landscapeLongManeuvers"] = longNames;
          if (![longNames[@"passed"] boolValue] && [d[@"result"] isEqual:@"VISIBLE"]) d[@"result"] = @"LANDSCAPE_LONG_MANEUVER_MISMATCH";
          if (![emptied[@"passed"] boolValue] && [d[@"result"] isEqual:@"VISIBLE"]) d[@"result"] = @"LANDSCAPE_HIDDEN_TURN_CARD_MISMATCH";
          if (![lost[@"passed"] boolValue] && [d[@"result"] isEqual:@"VISIBLE"]) {
            d[@"result"] = @"LANDSCAPE_TURN_DISTANCE_MISMATCH";
          }
          NSDictionary *waypoint = CheckWaypointCard(routeView, route, @"waypoint-landscape.png");
          d[@"landscapeWaypoint"] = waypoint;
          if (![waypoint[@"passed"] boolValue] && [d[@"result"] isEqual:@"VISIBLE"]) d[@"result"] = @"LANDSCAPE_WAYPOINT_MISMATCH";
          NSDictionary *ended = CheckEndedGuidance(routeView, @"current-turn-ended-landscape.png");
          d[@"landscapeGuidanceEnded"] = ended;
          if (![ended[@"passed"] boolValue] && [d[@"result"] isEqual:@"VISIBLE"]) {
            d[@"result"] = @"LANDSCAPE_GUIDANCE_ENDED_MISMATCH";
          }
          NSDictionary *roadSigns = CheckRoadSigns(routeView);
          d[@"roadSigns"] = roadSigns;
          if (![roadSigns[@"passed"] boolValue] && [d[@"result"] isEqual:@"VISIBLE"]) d[@"result"] = @"ROAD_SIGNS_MISMATCH";
          NSDictionary *reportTaps = CheckReportTaps(routeView);
          d[@"reportTaps"] = reportTaps;
          if (![reportTaps[@"passed"] boolValue] && [d[@"result"] isEqual:@"VISIBLE"]) d[@"result"] = @"REPORT_TAP_MISMATCH";
          NSDictionary *pending = CheckUnconfirmedDirection(routeView, @"current-turn-pending-landscape.png");
          d[@"landscapeCurrentTurnPending"] = pending;
          if (![pending[@"passed"] boolValue] && [d[@"result"] isEqual:@"VISIBLE"]) {
            d[@"result"] = @"LANDSCAPE_CURRENT_TURN_PENDING_MISMATCH";
          }
          CheckTurnMotion(routeView, @"landscape", ^(NSDictionary *landscapeGhost) {
            d[@"landscapeNextTurn"] = landscapeGhost;
            if (![landscapeGhost[@"passed"] boolValue] && [d[@"result"] isEqual:@"VISIBLE"]) d[@"result"] = @"NEXT_TURN_GHOST";
            CheckLandscapeJunction(routeView, host.view, panel, bar, origin, ^(NSDictionary *landscape) {
              d[@"landscapeJunction"] = landscape;
              if (![landscape[@"passed"] boolValue] && [d[@"result"] isEqual:@"VISIBLE"]) d[@"result"] = @"LANDSCAPE_JUNCTION_MISMATCH";
              UIWindowSceneGeometryPreferencesIOS *portrait = [[UIWindowSceneGeometryPreferencesIOS alloc]
                  initWithInterfaceOrientations:UIInterfaceOrientationMaskPortrait];
              BeginFollowReturn(routeView, ^{
                d[@"rotatedDuringReturn"] = @([routeView.nextDirView.layer animationForKey:@"motomapNextDirectionFade"] != nil);
                [self.window.windowScene requestGeometryUpdateWithPreferences:portrait errorHandler:^(NSError *error) {
                  d[@"portraitRotationError"] = @(error.code);
                }];
                dispatch_after(dispatch_time(DISPATCH_TIME_NOW, NSEC_PER_SEC), dispatch_get_main_queue(), ^{
                  KNMapView *map = (KNMapView *)routeView.mapView.subviews.firstObject;
                  BOOL vehicleRestored = [routeView.vehicleImages isEqualToArray:[KNNaviTheme carImages]] &&
                      fabs(map.userLocation.icon.size.width - 56) < 0.5;
                  d[@"portraitVehicleRestored"] = @(vehicleRestored);
                  BOOL restored = CGRectGetWidth(host.view.bounds) < CGRectGetHeight(host.view.bounds) && vehicleRestored &&
                      CGRectEqualToRect(bar.frame, CGRectFromString(junction[@"fullRail"])) &&
                      CGRectEqualToRect(routeView.reservedJunctionArtworkFrame, CGRectFromString(junction[@"shifted"]));
                  d[@"portraitRestored"] = @(restored);
                  NSDictionary *distanceAfter = CheckLaneDistance(routeView, @"lane-distance-restored");
                  d[@"restoredLaneDistance"] = distanceAfter;
                  BOOL distanceRestored = [portraitDistance[@"passed"] boolValue] && [distanceAfter[@"checks"] isEqual:portraitDistance[@"checks"]];
                  d[@"laneDistanceRestored"] = @(distanceRestored);
                  if (!distanceRestored && [d[@"result"] isEqual:@"VISIBLE"]) d[@"result"] = @"PORTRAIT_LANE_DISTANCE_MISMATCH";
                  if (!restored && [d[@"result"] isEqual:@"VISIBLE"]) d[@"result"] = @"PORTRAIT_JUNCTION_MISMATCH";
                  CAShapeLayer *nextBacking = [routeView valueForKey:@"nextDirectionBacking"];
                  BOOL nextRestored = !routeView.mapDetached && !routeView.nextDirView.hidden &&
                      NextTurnPresentationOpacity(routeView.nextDirView.layer) > .99 &&
                      NextTurnPresentationOpacity(nextBacking) > .99;
                  d[@"nextRestoredAfterRotation"] = @(nextRestored);
                  BOOL rotationMode = [d[@"rotatedDuringReturn"] boolValue] != UIAccessibilityIsReduceMotionEnabled();
                  if ((!nextRestored || !rotationMode) && [d[@"result"] isEqual:@"VISIBLE"]) d[@"result"] = @"NEXT_TURN_ROTATION";
                  CheckReturnTeardown(routeView, ^(BOOL teardown) {
                    d[@"nextTurnTeardown"] = @(teardown);
                    if (!teardown && [d[@"result"] isEqual:@"VISIBLE"]) d[@"result"] = @"NEXT_TURN_TEARDOWN";
                    [self write:d file:@"traffic-result.json"];
                  });
                });
              });
            });
          });
        });
      });
    });
  });
 }
}
@end
@interface ProbeApp : UIResponder <UIApplicationDelegate> @end
@implementation ProbeApp
- (UISceneConfiguration *)application:(UIApplication *)application configurationForConnectingSceneSession:(UISceneSession *)session options:(UISceneConnectionOptions *)options {
 UISceneConfiguration *c=[[UISceneConfiguration alloc] initWithName:@"TrafficProbe" sessionRole:session.role]; c.delegateClass=ProbeScene.class; return c;
}
@end
int main(int argc,char *argv[]){@autoreleasepool{return UIApplicationMain(argc,argv,nil,NSStringFromClass(ProbeApp.class));}}
