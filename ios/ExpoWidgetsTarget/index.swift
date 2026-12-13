import WidgetKit
import SwiftUI
internal import ExpoWidgets

// WidgetBundleBuilder cannot express alternative widget types with if/else.
// Register the same kind exactly once on both sides of the iOS 17 boundary.
@main
enum KakehashiWidgets {
  static func main() {
    if #available(iOS 17.0, *) {
      ConfigurableWidgets.main()
    } else {
      LegacyWidgets.main()
    }
  }
}

@available(iOS 17.0, *)
struct ConfigurableWidgets: WidgetBundle {
  var body: some Widget {
    KakehashiHomeWidget()
    WidgetLiveActivity()
  }
}

struct LegacyWidgets: WidgetBundle {
  var body: some Widget {
    LegacyKakehashiHomeWidget()
    WidgetLiveActivity()
  }
}
