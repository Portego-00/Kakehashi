import WidgetKit
import SwiftUI
import AppIntents
internal import ExpoWidgets

// AppIntent
@available(iOS 17.0, *)
struct KakehashiHomeWidgetConfigurationAppIntent: WidgetConfigurationIntent {
  static var title: LocalizedStringResource = "Kakehashi Configuration"

  @Parameter(title: "Home Screen content", default: KakehashiHomeWidgetContentEnum.appDefault)
  var content: KakehashiHomeWidgetContentEnum

  func perform() async throws -> some IntentResult {
    return .result()
  }
}

enum KakehashiHomeWidgetContentEnum: String, CaseIterable, AppEnum {
  case appDefault
  case reviews
  case critical
  case streak

  static var typeDisplayRepresentation = TypeDisplayRepresentation(name: "Home Screen content")

  static var caseDisplayRepresentations: [KakehashiHomeWidgetContentEnum: DisplayRepresentation] = [
    .appDefault: DisplayRepresentation(title: "App Default"),
    .reviews: DisplayRepresentation(title: "Reviews"),
    .critical: DisplayRepresentation(title: "Critical Items"),
    .streak: DisplayRepresentation(title: "Streak")
  ]
}

@available(iOS 17.0, *)
struct KakehashiHomeWidgetTimelineEntry: TimelineEntry {
  let date: Date
  public let name: String
  public let props: [String: Any]?
  public let entryIndex: Int?
  let configuration: KakehashiHomeWidgetConfigurationAppIntent
}

@available(iOS 17.0, *)
struct KakehashiHomeWidgetTimelineProvider: AppIntentTimelineProvider {
  func placeholder(in context: Context) -> KakehashiHomeWidgetTimelineEntry {
    KakehashiHomeWidgetTimelineEntry(date: Date(), name: "KakehashiHomeWidget", props: WidgetsLayoutRegistry.initialProps(for: "KakehashiHomeWidget"), entryIndex: nil, configuration: KakehashiHomeWidgetConfigurationAppIntent())
  }

  func snapshot(for configuration: KakehashiHomeWidgetConfigurationAppIntent, in context: Context) async -> KakehashiHomeWidgetTimelineEntry {
    let entries = parseTimeline(configuration: configuration)
    return entries.first ?? KakehashiHomeWidgetTimelineEntry(date: Date(), name: "KakehashiHomeWidget", props: WidgetsLayoutRegistry.initialProps(for: "KakehashiHomeWidget"), entryIndex: nil, configuration: configuration)
  }

  func timeline(for configuration: KakehashiHomeWidgetConfigurationAppIntent, in context: Context) async -> Timeline<KakehashiHomeWidgetTimelineEntry> {
    let entries = self.parseTimeline(configuration: configuration)
    let timeline = Timeline<KakehashiHomeWidgetTimelineEntry>(entries: entries, policy: .atEnd)
    return timeline
  }

  func parseTimeline(configuration: KakehashiHomeWidgetConfigurationAppIntent) -> [KakehashiHomeWidgetTimelineEntry] {
    guard let timeline = WidgetsStorage.getArray(forKey: "__expo_widgets_KakehashiHomeWidget_timeline") else {
      return [KakehashiHomeWidgetTimelineEntry(date: Date(), name: "KakehashiHomeWidget", props: WidgetsLayoutRegistry.initialProps(for: "KakehashiHomeWidget"), entryIndex: nil, configuration: configuration)]
    }
    let entries: [KakehashiHomeWidgetTimelineEntry?] = timeline.enumerated().map { index, entry in
      guard let entry = entry as? [String: Any], let timestamp = entry["timestamp"] as? Int, let props = entry["props"] as? [String: Any] else {
        return nil
      }
      return KakehashiHomeWidgetTimelineEntry(
        date: Date(timeIntervalSince1970: Double(timestamp) / 1000),
        name: "KakehashiHomeWidget",
        props: props,
        entryIndex: index,
        configuration: configuration
      )
    }

    return entries.compactMap(\.self)
  }
}

@available(iOS 17.0, *)
struct KakehashiHomeWidgetEntryView: View {
  @Environment(\.self) var environment
  var entry: KakehashiHomeWidgetTimelineProvider.Entry

  init(entry: KakehashiHomeWidgetTimelineProvider.Entry) {
    self.entry = entry
  }

  private var widgetEnvironment: [String: Any] {
    var env: [String: Any] = getWidgetEnvironment(environment: environment)
    env["timestamp"] = Int(entry.date.timeIntervalSince1970 * 1000)
    env["configuration"] = [
        "content": entry.configuration.content.rawValue
    ]
    return env
  }

  private var widgetEnvironmentString: String? {
    guard let data = try? JSONSerialization.data(withJSONObject: widgetEnvironment),
          let jsonString = String(data: data, encoding: .utf8) else {
        return nil
    }
    return jsonString
  }

  public var body: some View {
    if let layout = WidgetsLayoutRegistry.layout(for: entry.name) {
      let node = evaluateLayout(layout: layout, props: entry.props, environment: widgetEnvironment)
      WidgetsDynamicView(name: entry.name, kind: .widget, node: node, entryIndex: entry.entryIndex, environmentString: widgetEnvironmentString)
    } else {
      EmptyWidgetView()
    }
  }
}


@available(iOS 17.0, *)
struct KakehashiHomeWidget: Widget {
  let name: String = "KakehashiHomeWidget"

  var body: some WidgetConfiguration {
    return AppIntentConfiguration(kind: name, intent: KakehashiHomeWidgetConfigurationAppIntent.self, provider: KakehashiHomeWidgetTimelineProvider()) { entry in
      KakehashiHomeWidgetEntryView(entry: entry)
    }
    .configurationDisplayName("Kakehashi")
    .description("Review, critical, and streak stats")
    .supportedFamilies([.systemSmall, .systemMedium, .accessoryCircular, .accessoryRectangular, .accessoryInline])
    .contentMarginsDisabled()
  }
}

// Keep the same kind for installed widgets on iOS 16.
struct LegacyKakehashiHomeWidget: Widget {
  let name: String = "KakehashiHomeWidget"

  var body: some WidgetConfiguration {
    StaticConfiguration(kind: name, provider: WidgetsTimelineProvider(name: name)) { entry in
      WidgetsEntryView(entry: entry)
    }
    .configurationDisplayName("Kakehashi")
    .description("Review, critical, and streak stats")
    .supportedFamilies([.systemSmall, .systemMedium, .accessoryCircular, .accessoryRectangular, .accessoryInline])
    .contentMarginsDisabled()
  }
}
