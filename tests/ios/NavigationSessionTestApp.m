#import <UIKit/UIKit.h>
#import "KNNaviAudioFocus.h"

extern int RunKNNaviSessionTests(void);
extern void RunKNNaviResumeRouteTests(void (^completion)(int));
extern int RunKNNaviArrivalPromptTests(void);
extern int RunKNNaviTrafficBarTests(UIWindow *window);
extern void RunKNNaviArrivalPresentationTests(UIWindow *window, void (^completion)(int));
extern int RunKNNaviPoiSheetTests(void);
extern int RunKNNaviFinishRotationTests(void);
extern void RunKNNaviGasTests(UIWindow *window, void (^completion)(int));
extern void RunKNNaviHazardSheetTests(UIWindow *window, void (^completion)(int));
extern void RunKNNaviBottomTests(UIWindow *window, void (^completion)(int));

@interface NavigationSessionTestScene : UIResponder <UIWindowSceneDelegate>
@property(nonatomic, strong) UIWindow *window;
@property(nonatomic) BOOL ran;
@end
@implementation NavigationSessionTestScene
- (void)scene:(UIScene *)scene willConnectToSession:(UISceneSession *)session options:(UISceneConnectionOptions *)options {
  self.window = [[UIWindow alloc] initWithWindowScene:(UIWindowScene *)scene];
  self.window.rootViewController = [UIViewController new];
  [self.window makeKeyAndVisible];
}
- (void)sceneDidBecomeActive:(UIScene *)scene {
  if(self.ran)return;self.ran=YES;
  dispatch_async(dispatch_get_main_queue(), ^{
    int failures = RunKNNaviSessionTests()+RunKNNaviPoiSheetTests()+RunKNNaviArrivalPromptTests()+RunKNNaviFinishRotationTests()+RunKNNaviTrafficBarTests(self.window);
    RunKNNaviResumeRouteTests(^(int resumeFailures) {
    RunKNNaviBottomTests(self.window, ^(int bottomFailures) {
    RunKNNaviHazardSheetTests(self.window, ^(int hazardFailures) {
    RunKNNaviGasTests(self.window, ^(int gasFailures) {
    RunKNNaviArrivalPresentationTests(self.window, ^(int arrivalFailures) {
    int total = failures + resumeFailures + bottomFailures + hazardFailures + gasFailures + arrivalFailures;
    NSString *result = [NSString stringWithFormat:@"NAV_SESSION_RESULT failures=%d done=1\n", total];
    NSString *path = [NSSearchPathForDirectoriesInDomains(NSDocumentDirectory, NSUserDomainMask, YES).firstObject
        stringByAppendingPathComponent:@"session-result.txt"];
    [result writeToFile:path atomically:YES encoding:NSUTF8StringEncoding error:nil];
    NSLog(@"%@", result);
    });
    });
    });
    });
    });
  });
}
@end
@interface NavigationSessionTestApp : UIResponder <UIApplicationDelegate> @end
@implementation NavigationSessionTestApp
- (UISceneConfiguration *)application:(UIApplication *)application
    configurationForConnectingSceneSession:(UISceneSession *)session options:(UISceneConnectionOptions *)options {
  UISceneConfiguration *configuration = [[UISceneConfiguration alloc] initWithName:@"SessionTests" sessionRole:session.role];
  configuration.delegateClass = NavigationSessionTestScene.class;
  return configuration;
}
@end
int main(int argc, char *argv[]) {
  @autoreleasepool { return UIApplicationMain(argc, argv, nil, NSStringFromClass(NavigationSessionTestApp.class)); }
}
