import ExpoModulesCore
import Expo
import React

// KNSDK 코드를 reject 코드 뒤에 붙인다 — JS 는 문구가 아니라 이 코드로 분기한다
// (예: E_KNSDK_ROUTE_20413). SDK 밖에서 난 실패는 접미사 없이 그대로.
private func rejectCode(_ base: String, _ knCode: String?) -> String {
  guard let knCode, !knCode.isEmpty else { return base }
  return "\(base)_\(knCode)"
}

// 카카오내비 SDK 브리지. 우선 초기화(인증)만 노출해 앱 키·번들 ID 조합이
// 통과하는지 확인한다 — 여기서 막히면 길안내 화면을 붙일 이유가 없다.
// KNSDK 호출은 KNSDKBridge(ObjC)를 거친다. 이유는 그 헤더 주석 참고.
public class KakaoNaviModule: Module {
  public func definition() -> ModuleDefinition {
    Name("KakaoNavi")

    // JS가 앱 버전 문자열을 추측하지 않고 실제 바이너리 기능을 확인한다.
    // 기능을 추가·삭제하거나 wire 계약이 바뀌면 bridgeVersion을 올린다.
    Constants([
      "bridgeVersion": 139,
      "features": [
        "bike_route_preview",
        "guide_options",
        "custom_car_image_guard",
        "app_lifecycle_forwarding",
        "accessibility_nil_guard",
        "location_privacy_stop",
        "guide_rn_bottom",
        "guide_route_editing",
        "guide_lookup_overlay",
        "guide_poi_tap",
        "guide_poi_sheet_update",
        "guide_via_tap",
        "guide_arrival_record",
        "guide_arrival_confirmation",
        "native_ui_controls",
        "native_segmented_controls",
        "map_marker_appear",
      ],
    ])

    AsyncFunction("initialize") { (appKey: String, promise: Promise) in
      let version = Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "1.0.0"
      KNSDKBridge.initialize(withAppKey: appKey, clientVersion: version) { errorCode, errorMessage in
        if let errorMessage {
          promise.reject(rejectCode("E_KNSDK_INIT", errorCode), errorMessage)
        } else {
          promise.resolve(true)
        }
      }
    }.runOnQueue(.main)

    AsyncFunction("setLocationUseAllowed") { (allowed: Bool) in
      KNSDKBridge.setLocationUseAllowed(allowed)
    }.runOnQueue(.main)

    AsyncFunction("stopLocationUse") { (promise: Promise) in
      KNNaviPresenter.stopLocationUse {
        promise.resolve(nil)
      }
    }.runOnQueue(.main)

    // 이륜차 경로 — 길안내 전 미리보기용. 안내와 같은 엔진이라 결과가 일치한다.
    AsyncFunction("requestBikeRoute") {
      (startLng: Double, startLat: Double, goalLng: Double, goalLat: Double, vias: [Double],
       priority: Int, promise: Promise) in
      KNSDKBridge.requestBikeRoute(
        fromLng: startLng, lat: startLat, toLng: goalLng, lat: goalLat,
        vias: vias.map { NSNumber(value: $0) }, priority: priority
      ) { errorCode, errorMessage, distance, duration, polyline in
        if let errorMessage {
          promise.reject(rejectCode("E_KNSDK_ROUTE", errorCode), errorMessage)
        } else {
          promise.resolve([
            "distance": distance,
            "duration": duration,
            "polyline": polyline ?? [],
          ])
        }
      }
    }.runOnQueue(.main)

    // 길안내는 네이티브 전체화면으로 띄운다(이유는 KNNaviPresenter.h 참고).
    // 경로 탐색이 비동기라 결과는 이벤트로 알린다.
    Events("onGuideStarted", "onGuideArrival", "onGuideEnd", "onGuideFailed", "onGuideMenu", "onGuidePoiTap", "onGuideViaTap", "onIOSGuidePanel")

    AsyncFunction("connectIOSGuidePanel") { (token: String, menu: Bool, promise: Promise) in
      MainActor.assumeIsolated {
        promise.resolve(KNNaviBottomPanel.connect(token: token, menu: menu))
      }
    }.runOnQueue(.main)

    AsyncFunction("iosGuidePanelRendered") { (token: String, menu: Bool) in
      MainActor.assumeIsolated { KNNaviBottomPanel.rendered(token: token, menu: menu) }
    }.runOnQueue(.main)

    AsyncFunction("iosGuidePanelAction") { (token: String, action: String, value: Double?) in
      MainActor.assumeIsolated {
        KNNaviBottomPanel.handle(token: token, action: action, value: value.map { NSNumber(value: $0) })
      }
    }.runOnQueue(.main)

    AsyncFunction("getGuideLookupContext") { (includeRoute: Bool) -> [AnyHashable: Any]? in
      KNNaviPresenter.guideLookupContext(includeRoute: includeRoute)
    }.runOnQueue(.main)

    // 등록된 JS 패널이 없는 구 번들은 SDK UI를 사용한다.
    AsyncFunction("enableIOSGuidePanel") {
      MainActor.assumeIsolated {
        let factory = (UIApplication.shared.delegate as? ExpoReactNativeFactoryProvider)?.reactNativeFactory?.rootViewFactory
        KNNaviBottomPanel.setSurfaceFactory({ [weak factory, weak self] props in
          guard self != nil, let factory else { return nil }
          return KNNaviGuideSurface.make(rootFactory: factory, props: props)
        }, event: { [weak self] payload in
          self?.sendEvent("onIOSGuidePanel", payload)
        })
      }
    }.runOnQueue(.main)

    // 안내 시작·재개 직전에 도착 카드에 쓸 목적지 주소를 받는다. 주소는 로그에 남기지 않는다.
    AsyncFunction("setGuideGoalAddress") { (address: String?, lng: Double, lat: Double) in
      KNNaviPresenter.setGoalAddress(address, lng: lng, lat: lat)
    }.runOnQueue(.main)

    AsyncFunction("startGuide") {
      (startLng: Double, startLat: Double, goalLng: Double, goalLat: Double, goalName: String,
       vias: [Double], priority: Int, preview: Bool) in
      KNNaviPresenter.present(
        fromLng: startLng, lat: startLat, toLng: goalLng, lat: goalLat, name: goalName,
        vias: vias.map { NSNumber(value: $0) },
        priority: priority,
        preview: preview,
        onStarted: { [weak self] in
          self?.sendEvent("onGuideStarted", [:])
        },
        onMenu: { [weak self] menuId in
          self?.sendEvent("onGuideMenu", ["id": menuId])
        },
        onPoiTap: { [weak self] name, lng, lat in
          self?.sendEvent("onGuidePoiTap", ["name": name, "longitude": lng, "latitude": lat])
        },
        onViaTap: { [weak self] via in
          self?.sendEvent("onGuideViaTap", [
            "name": via["name"], "longitude": via["longitude"], "latitude": via["latitude"],
          ])
        },
        onArrival: { [weak self] event in
          self?.sendEvent("onGuideArrival", [
            "latitude": event["latitude"], "longitude": event["longitude"],
            "name": event["name"], "distance": event["distance"],
          ])
        },
        onDismiss: { [weak self] in
          self?.sendEvent("onGuideEnd", [:])
        },
        onError: { [weak self] code, message in
          self?.sendEvent("onGuideFailed", ["code": code as Any, "message": message, "preserveActive": code == "ACTIVE_GUIDE"])
        }
      )
    }.runOnQueue(.main)

    AsyncFunction("openGuidePreview") { (promise: Promise) in
      KNNaviPresenter.openGuidePreview { snapshot, error in
        if let error { promise.reject("E_KNSDK_PREVIEW", error) }
        else { promise.resolve(snapshot) }
      }
    }.runOnQueue(.main)

    AsyncFunction("prepareGuidePreview") { (promise: Promise) in
      KNNaviPresenter.prepareGuidePreview { snapshot, error in
        if let error { promise.reject("E_KNSDK_PREVIEW", error) }
        else { promise.resolve(snapshot) }
      }
    }.runOnQueue(.main)

    AsyncFunction("presentGuidePreview") { (token: Int, promise: Promise) in
      KNNaviPresenter.presentGuidePreview(token) { presented in promise.resolve(presented) }
    }.runOnQueue(.main)

    AsyncFunction("returnToGuide") { (token: Int, promise: Promise) in
      KNNaviPresenter.returnToGuide(token) { restored in promise.resolve(restored) }
    }.runOnQueue(.main)

    AsyncFunction("resumeGuide") { (token: Int, lng: Double, lat: Double, name: String,
      vias: [Double], priority: Int, promise: Promise) in
      KNNaviPresenter.resumeGuide(token, toLng: lng, lat: lat, name: name,
        vias: vias.map { NSNumber(value: $0) }, priority: priority) { result, error in
        if let error {
          let failure = error as NSError
          promise.reject(failure.domain, failure.localizedDescription)
        }
        else { promise.resolve(result) }
      }
    }.runOnQueue(.main)

    // 안내 화면 위 액션시트 — JS 가 항목을 채우고, 고른 인덱스를 받는다(취소 -1)
    AsyncFunction("showGuideOptions") { (title: String, labels: [String], promise: Promise) in
      KNNaviPresenter.showOptions(withTitle: title, labels: labels) { picked in
        promise.resolve(picked)
      }
    }

    AsyncFunction("updateGuidePoiOptions") { (title: String?, detail: String?) in
      KNNaviPresenter.updatePoiOptions(title: title, detail: detail)
    }.runOnQueue(.main)

    AsyncFunction("showGuidePoiOptions") { (title: String, canAddVia: Bool, promise: Promise) in
      KNNaviPresenter.showPoiOptions(title: title, canAddVia: canAddVia) { picked in promise.resolve(picked) }
    }.runOnQueue(.main)

    AsyncFunction("showGuideViaOptions") { (title: String, promise: Promise) in
      KNNaviPresenter.showViaOptions(title: title) { picked in promise.resolve(picked) }
    }.runOnQueue(.main)

    AsyncFunction("showGuideHazardOptions") { (options: [[String: String]], promise: Promise) in
      KNNaviPresenter.showHazardOptions(options) { picked in promise.resolve(picked) }
    }.runOnQueue(.main)

    AsyncFunction("getGuideGasContext") { () -> [AnyHashable: Any]? in
      return KNNaviPresenter.guideGasContext()
    }.runOnQueue(.main)
    AsyncFunction("takeGuideGasSelection") { () -> [AnyHashable: Any]? in
      return KNNaviPresenter.takeGuideGasSelection()
    }.runOnQueue(.main)
    AsyncFunction("updateGuideGasStations") { (json: String) in
      KNNaviPresenter.updateGuideGasStations(json)
    }.runOnQueue(.main)

    AsyncFunction("showGuideToast") { (message: String) in
      KNNaviPresenter.showToast(message)
    }.runOnQueue(.main)

    AsyncFunction("showGuideNotice") { (message: String) in
      KNNaviPresenter.showNotice(message)
    }

    AsyncFunction("changeGuideDestination") {
      (lng: Double, lat: Double, name: String, priority: Int, goalAddress: String?, promise: Promise) in
      // 옛 JS는 주소를 보내지 않는다. 주소는 좌표로 짝지어 두므로 탐색이 실패하면 이전 목적지의 주소가 그대로 보인다.
      if let goalAddress { KNNaviPresenter.setGoalAddress(goalAddress, lng: lng, lat: lat) }
      KNNaviPresenter.changeDestination(toLng: lng, lat: lat, name: name, priority: priority) {
        errorCode, errorMessage in
        if let errorMessage {
          promise.reject(rejectCode("E_KNSDK_DEST", errorCode), errorMessage)
        } else {
          promise.resolve(true)
        }
      }
    }.runOnQueue(.main)
  }
}
