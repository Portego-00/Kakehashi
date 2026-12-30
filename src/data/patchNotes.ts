import { Platform } from "react-native";
import { supportsIndividualWidgetContent } from "../widgets/widgetCapabilities";

export type PatchNoteChangeType = "feature" | "improvement" | "fix" | "design";

export type PatchNoteChange = {
  type: PatchNoteChangeType;
  title: string;
  description?: string;
  image?: {
    source: number;
    alt: string;
  };
  link?: {
    route: string;
    params?: Record<string, string>;
    label: string;
  };
};

export type PatchNote = {
  version: string;
  date: string; // ISO date string
  changes: PatchNoteChange[];
};

// Color and icon configuration for each change type
export const CHANGE_TYPE_CONFIG: Record<
  PatchNoteChangeType,
  { icon: string; label: string; color: string; backgroundColor: string }
> = {
  feature: {
    icon: "sparkles",
    label: "New",
    color: "#9333EA",
    backgroundColor: "rgba(147, 51, 234, 0.15)",
  },
  improvement: {
    icon: "trending-up",
    label: "Improved",
    color: "#3B82F6",
    backgroundColor: "rgba(59, 130, 246, 0.15)",
  },
  fix: {
    icon: "bug",
    label: "Fixed",
    color: "#22C55E",
    backgroundColor: "rgba(34, 197, 94, 0.15)",
  },
  design: {
    icon: "color-palette",
    label: "Design",
    color: "#EC4899",
    backgroundColor: "rgba(236, 72, 153, 0.15)",
  },
};

// Get the current patch notes version (latest version)
export const getCurrentPatchNotesVersion = (): string => {
  return PATCH_NOTES[0]?.version ?? "0.0.0";
};

// Patch notes data - add new entries at the TOP of this array
export const PATCH_NOTES: PatchNote[] = [
  {
    version: "1.6.11",
    date: "2026-12-31",
    changes: [
      {
        type: "feature",
        title: "Pin anime examples",
        description:
          "Press and hold a card, then tap “Pin example” to keep it at the top. You can pin several per word.",
      },
    ],
  },
  {
    version: "1.6.10",
    date: "2026-12-30",
    changes: [
      {
        type: "feature",
        title: "Bunpro on mobile",
        description:
          "Add your API key in Settings → Bunpro to bring lessons and reviews to Home. Study grammar and vocabulary on their own or mix reviews with WaniKani. Choose Combined in Review Forecast to plan your week, then tap the Analytics heading to see your Bunpro progress.",
        link: { route: "/settings", params: { category: "bunpro" }, label: "Open Bunpro settings" },
        image: {
          source: require("../../assets/images/patch-notes/bunpro-review.png"),
          alt: "A Bunpro grammar review marks つもり correct in 来年、日本に行くつもりです。 (I intend to go to Japan next year.)",
        },
      },
    ],
  },
  {
    version: "1.6.9",
    date: "2026-12-27",
    changes: [
      {
        type: "feature",
        title: "In-Review Settings",
        description:
          "Tap the gear to change settings during a WaniKani review or Extra Study quiz.",
      },
      {
        type: "improvement",
        title: "Lesson Picker",
        description:
          "Search and filters now share one row in Choose Lessons. Tap ••• to sort by level, highest or lowest first.",
      },
      {
        type: "fix",
        title: "Bunpro Beginner 0 Reviews",
        description:
          "On mobile and web, a wrong first answer now counts as a mistake even if you get it right on a later try.",
      },
      {
        type: "fix",
        title: "Furigana in Anime Examples",
        description:
          "Anime examples no longer repeat a reading in parentheses when it already appears above the kanji.",
      },
    ],
  },
  {
    version: "1.6.8",
    date: "2026-12-23",
    changes: [
      {
        type: "feature",
        title: "Match WaniKani's Lessons",
        description:
          "Choose this option under Lesson Order on mobile or web for a mix of radicals, kanji, and vocabulary similar to Today’s Lessons on WaniKani.",
        link: { route: "/lesson-order-settings", label: "Open Lesson Order" },
      },
    ],
  },
  {
    version: "1.6.7",
    date: "2026-12-18",
    changes: [
      {
        type: "feature",
        title: "Extra Study Tab",
        description:
          "Move Extra Study from Home to its own tab to browse exercises grouped by skill.",
        link: { route: "/tab-settings", label: "Customize Tabs" },
      },
      {
        type: "fix",
        title: "Lesson Card Swipes",
        description:
          "Swiping between lesson tabs on Android no longer skips to another card. Swipe over the character to switch cards, or turn on “Limit Lesson Card Swipes” to allow this only on the last tab.",
        link: {
          route: "/settings",
          params: { category: "lessons" },
          label: "Open Lesson Settings",
        },
      },
      {
        type: "improvement",
        title: "iPhone Duo and Other Foldables",
        description:
          "Lessons and reviews now adjust to the space above the keyboard on both the cover screen and the larger inner display.",
      },
      {
        type: "fix",
        title: "Anki SRS Feedback",
        description:
          "With Undo on, the previous card’s SRS popup no longer appears after a wrong answer.",
      },
      {
        type: "fix",
        title: "Buttonless Anki Mode",
        description:
          "Undo now sits in the top-right corner, away from both grading areas.",
      },
    ],
  },
  {
    version: "1.6.6",
    date: "2026-12-14",
    changes: [
      {
        type: "feature",
        title: "Require Typing Before Burn",
        description:
          "Turn on “Require typing before burn” to type each answer for Enlightened items in WaniKani reviews, even with grouped Anki cards. It’s off by default on mobile and web.",
        link: { route: "/anki-settings", label: "Open Anki Settings" },
      },
    ],
  },
  {
    version: "1.6.5",
    date: "2026-12-13",
    changes: [
      {
        type: "feature",
        title: "Study Filters",
        description:
          "Set your own accuracy cutoff for Critical Items. In custom lessons and reviews, open Filters → List display to hide meanings or sort a list by date added.",
      },
      {
        type: "improvement",
        title: "Review Controls",
        description:
          "Show kana above kanji when you reveal grouped Anki cards, turn off Anki shortcuts, or convert romaji on submit." +
          (Platform.OS === "android" ? " Back now asks before you leave mid-review." : ""),
      },
      ...(supportsIndividualWidgetContent
        ? [{
            type: "feature" as const,
            title: "Home Screen Widgets",
            description:
              "Use Edit Widget to choose reviews, Critical Items, or your streak for each Home Screen widget.",
          }]
        : []),
      {
        type: "improvement",
        title: "Kanji and Radicals",
        description:
          "Jump between matching kanji and radicals. You can turn these links off in Subject Details. Galaxy now groups irregular readings separately.",
      },
      {
        type: "improvement",
        title: "Listening Practice",
        description:
          "Anime images and audio clips load more reliably. In Japanese Voice, adjust JLPT sentence pauses" +
          (Platform.OS === "ios" ? " or choose an installed voice." : "."),
      },
    ],
  },
  {
    version: "1.6.4",
    date: "2026-12-11",
    changes: [
      {
        type: "feature",
        title: "Search Kanji by Radical",
        description:
          "Type a radical’s name or character, like “tree” or 木, to find kanji that contain it. A blue badge shows the matching radical. Select “By radical” to see only those kanji.",
        link: {
          route: "/(app)/(tabs)/search",
          label: "Open Search",
        },
      },
    ],
  },
  {
    version: "1.6.3",
    date: "2026-12-10",
    changes: [
      {
        type: "feature",
        title: "Undo Your Last Anki Answer",
        description:
          "Turn on “Undo last answer” in Anki Settings to regrade your last flashcard in WaniKani reviews and Extra Study on mobile and web. You can also undo the final answer from the results screen.",
        link: {
          route: "/anki-settings",
          label: "Open Anki Settings",
        },
      },
    ],
  },
  {
    version: "1.6.2",
    date: "2026-12-08",
    changes: [
      {
        type: "feature",
        title: "Vocabulary Review Exclusions",
        description:
          "Skip vocabulary you excluded in Tsurukame or Takashika. You can turn this off in Review Settings.",
      },
      {
        type: "feature",
        title: "Settings Import and Export",
        description:
          "Use Settings Transfer to back up your preferences or move them to another mobile device.",
      },
      {
        type: "improvement",
        title: "Jitai Fonts for Context Sentences",
        description:
          "Turn on Match context sentence font in Review Settings to use the same Jitai font for a vocabulary word and its Japanese example sentences.",
      },
      {
        type: "fix",
        title: "Paused Review Controls",
        description:
          "Floating review buttons no longer cover the next-card button when subject details are open after an answer.",
      },
      {
        type: "fix",
        title: "Custom Lesson Quizzes",
        description:
          "Mobile quizzes now retry missed or skipped prompts and finish correctly across multiple lesson batches.",
      },
    ],
  },
  {
    version: "1.6.1",
    date: "2026-11-10",
    changes: [
      {
        type: "fix",
        title: "Anime Context Media",
        description: "Anime screenshots retry when loading fails. Listening Practice keeps scenes visible after answers and lets you retry failed clips on mobile.",
      },
      {
        type: "fix",
        title: "Burned Critical Items",
        description: "Burned items no longer appear in Critical Items lists or widgets.",
      },
    ],
  },
  {
    version: "1.6.0",
    date: "2026-10-29",
    changes: [
      {
        type: "feature",
        title: "iPhone Duo Support",
        description:
          "Layouts adapt as you open, close, and rotate iPhone Duo. In the partially folded song player, video sits above the hinge with lyrics and playback controls below.",
      },
    ],
  },
  {
    version: "1.5.8",
    date: "2026-10-23",
    changes: [
      {
        type: "improvement",
        title: "Custom Review Date Filters",
        description:
          "Filter subjects by lesson completion or unlock date, then review your selection or save it to Subject Lists.",
      },
    ],
  },
  {
    version: "1.5.7",
    date: "2026-10-22",
    changes: [
      {
        type: "improvement",
        title: "Crossword Grid Input",
        description:
          "Tap a square and type directly in the crossword. Crossing kana count automatically, and unfinished letters stay when switching clues.",
      },
    ],
  },
  {
    version: "1.5.6",
    date: "2026-10-19",
    changes: [
      {
        type: "fix",
        title: "Review Forecast Scrolling",
        description:
          "Switching between hourly and daily charts now resets the plot to the start so bars stay visible.",
      },
      {
        type: "fix",
        title: "SRS Review Ordering",
        description:
          "Reviews sorted by SRS now shuffle items within each stage when Group by item type is off, on mobile and web.",
      },
    ],
  },
  {
    version: "1.5.5",
    date: "2026-10-18",
    changes: [
      {
        type: "feature",
        title: "Lesson Unlock Counts",
        description:
          "See same-level kanji unlocks on radicals and vocabulary unlocks on kanji. Tap a number badge to view the subjects.",
        link: {
          route: "/settings",
          params: { category: "lessons" },
          label: "Open Lesson Settings",
        },
      },
    ],
  },
  {
    version: "1.5.4",
    date: "2026-10-17",
    changes: [
      {
        type: "feature",
        title: "Optional Translation Packages",
        description:
          "Import translated meanings and example sentences under Appearance → Advanced settings.",
        link: {
          route: "/settings",
          params: { category: "appearance" },
          label: "Open Appearance Settings",
        },
      },
      {
        type: "feature",
        title: "Learning Pages",
        description:
          "Create filtered versions of Home under Appearance → Advanced settings. Filter by subject type, level, JLPT, SRS stage, or critical items, then switch pages at the top of Home.",
        link: {
          route: "/settings",
          params: { category: "appearance" },
          label: "Open Learning Pages Settings",
        },
      },
    ],
  },
  {
    version: "1.5.3",
    date: "2026-10-16",
    changes: [
      {
        type: "fix",
        title: "Review Details Shortcut",
        description:
          "Press D to open and close review details, including in the Mac app.",
      },
    ],
  },
  {
    version: "1.5.2",
    date: "2026-10-12",
    changes: [
      {
        type: "feature",
        title: "Redo Reviews",
        description:
          "Tap the Redo icon after mobile reviews or custom reviews to practice the whole session again.",
      },
    ],
  },
  {
    version: "1.5.1",
    date: "2026-10-10",
    changes: [
      {
        type: "design",
        title: "Settings Screen Revamp",
        description:
          "Refreshed mobile and web settings with clearer sections, new icons, visual choices, quick navigation, and search.",
        link: { route: "/settings", label: "Open Settings" },
      },
    ],
  },
  {
    version: "1.5.0",
    date: "2026-10-09",
    changes: [
      {
        type: "feature",
        title: "Android Home Screen Widgets",
        description:
          "Add Reviews, Critical Items, or Streak widgets to your Android home screen in small or medium sizes, with the same artwork and color themes as iOS. Choose your widget content and colors in Widgets settings.",
        link: { route: "/widget-settings", label: "Open Widgets Settings" },
      },
    ],
  },
  {
    version: "1.4.24",
    date: "2026-10-08",
    changes: [
      {
        type: "feature",
        title: "Review Presets",
        description:
          "Save up to 3 presets with custom batch sizes and review orders, then select one from the Home review card. Enable Review Presets under Review Batch Size in advanced Review Settings.",
        link: {
          route: "/settings",
          params: { scrollTo: "reviews" },
          label: "Open Review Settings",
        },
      },
    ],
  },
  {
    version: "1.4.23",
    date: "2026-10-07",
    changes: [
      {
        type: "improvement",
        title: "Multiple Choice Keyboard Shortcuts",
        description:
          "Use 1–4 to select multiple choice answers with an external keyboard on mobile and iPad, or in the web app.",
      },
    ],
  },
  {
    version: "1.4.22",
    date: "2026-10-05",
    changes: [
      {
        type: "feature",
        title: "Level Goals",
        description:
          "Set a target level, timeframe, or calendar date with a guided setup, then track your progress on the Level screen. Update or remove your goal through Edit goal.",
        link: { route: "/(app)/(tabs)/progress", label: "Set a Level Goal" },
      },
      {
        type: "feature",
        title: "Plan Your Pace",
        description:
          "Link your level pace and daily lessons, preview estimated reviews, and choose a review session size in Review forecast. Apply your daily plan or use its target date for your goal. Enable Plan your pace under Review forecast in Home Customization; off by default.",
        link: {
          route: "/home-customization-settings",
          label: "Enable Plan Your Pace",
        },
      },
    ],
  },
  {
    version: "1.4.21",
    date: "2026-10-02",
    changes: [
      {
        type: "feature",
        title: "Save News Articles",
        description:
          "Save stories for later, even after they leave the feed. Find them in Saved articles or use the Saved only filter.",
      },
    ],
  },
  {
    version: "1.4.20",
    date: "2026-09-30",
    changes: [
      {
        type: "feature",
        title: "Transfer Selected Subjects",
        description:
          "Select subjects in the In List tab to copy or move them to another list.",
      },
    ],
  },
  {
    version: "1.4.19",
    date: "2026-09-27",
    changes: [
      {
        type: "feature",
        title: "More Tabs",
        description:
          "Enable more tabs in Customize Tabs. Extra tabs appear in a More menu when your tab bar is full.",
        link: {
          route: "/tab-settings",
          label: "Customize Tabs",
        },
      },
      {
        type: "fix",
        title: "Reliable Stroke Order Animation",
        description:
          "Fixed kanji stroke order animations skipping or stopping unexpectedly in details and lessons, including when replaying an animation.",
      },
    ],
  },
  {
    version: "1.4.18",
    date: "2026-09-24",
    changes: [
      {
        type: "feature",
        title: "Mark News as Read",
        description:
          "Keep track of read stories and filter for unread news. Saved on your device.",
      },
    ],
  },
  {
    version: "1.4.17",
    date: "2026-09-22",
    changes: [
      {
        type: "improvement",
        title: "Optional Jitai Font Cycling",
        description:
          "Cycle through all selected Jitai fonts with a new option in advanced Review Settings. Off by default.",
        link: {
          route: "/settings",
          params: { scrollTo: "reviews" },
          label: "Open Review Settings",
        },
      },
      {
        type: "feature",
        title: "Critical Items Widgets",
        description:
          "Keep your lowest-accuracy items on your iPhone home screen: one in the small widget or up to three in medium, with readings, meanings, and accuracy. Starts below 75% accuracy and expands to 80%, 85%, then 90% only if needed. Uses your widget background colors with readable text.",
        link: {
          route: "/widget-settings",
          label: "Customize Home Widget",
        },
      },
    ],
  },
  {
    version: "1.4.16",
    date: "2026-09-20",
    changes: [
      {
        type: "improvement",
        title: "Continuous Voice Review Answers",
        description:
          "On iOS, tap the mic once to keep answering consecutive review questions, with an animated listening indicator that responds to your voice. Listening pauses during pronunciation playback. Tap the mic again to stop.",
      },
    ],
  },
  {
    version: "1.4.15",
    date: "2026-09-15",
    changes: [
      {
        type: "improvement",
        title: "General Improvements for Android",
        description:
          "Improved text layouts, audio playback, Spotify sign-in, and attachment uploads on Android.",
      },
      {
        type: "feature",
        title: "Apple Watch App (Beta)",
        description:
          "Review on your Apple Watch and check upcoming reviews, with progress synced through your iPhone.",
      },
      {
        type: "improvement",
        title: "More Reliable Offline Studying",
        description:
          "Study from cached reviews, save answers locally, and sync your progress when you're back online.",
      },
    ],
  },
  {
    version: "1.4.14",
    date: "2026-09-13",
    changes: [
      {
        type: "fix",
        title: "Vocabulary Crash",
        description:
          "Fixed a crash when reviewing or opening details for kana-vocabulary words like ドキドキ.",
      },
    ],
  },
  {
    version: "1.4.13",
    date: "2026-09-12",
    changes: [
      {
        type: "feature",
        title: "Fully Hidden Translations",
        description:
          "Added a Japanese-only option that removes translations and reveal buttons from context sentences, media examples, and patterns of use in vocabulary details and lessons.",
      },
      {
        type: "fix",
        title: "Multiple Choice Answers",
        description:
          "Multiple choice reviews now fill missing options with answers from learned items, while keeping similar choices first.",
      },
    ],
  },
  {
    version: "1.4.12",
    date: "2026-09-08",
    changes: [
      {
        type: "feature",
        title: "Advanced Note Editor Setting",
        description:
          "Notes use plain text by default. Enable formatting and subject links in Settings → Notes; existing formatted notes keep rich editing.",
      },
      {
        type: "improvement",
        title: "Smoother Note Editing",
        description:
          "More writing space, controls closer to the keyboard, and cleaner scrolling. Cursor position is preserved when switching modes or editing links.",
      },
      {
        type: "improvement",
        title: "More Flexible Note Links",
        description:
          "Optionally add Japanese text when linking a selection, with your choice remembered. Toggle linked typing without removing the existing link.",
      },
    ],
  },
  {
    version: "1.4.11",
    date: "2026-09-07",
    changes: [
      {
        type: "feature",
        title: "Vocabulary Type Filters",
        description:
          "Filter vocabulary by parts of speech, including proper nouns and verbal nouns, across Search, subject lists, and study pickers.",
      },
    ],
  },
  {
    version: "1.4.10",
    date: "2026-09-05",
    changes: [
      {
        type: "feature",
        title: "Multiple Choice Reviews",
        description:
          "Enable Multiple Choice in Review Settings to choose from similar readings and related meanings instead of typing.",
      },
      {
        type: "feature",
        title: "Lesson Search Button",
        description:
          "Look up subjects from lesson cards without losing your place. Enable in advanced Lesson Settings; off by default.",
      },
      {
        type: "improvement",
        title: "Audio Vocab Answers",
        description:
          "Audio Vocab quizzes now reveal the English meaning and Japanese reading together on mobile and web.",
      },
    ],
  },
  {
    version: "1.4.9",
    date: "2026-09-03",
    changes: [
      {
        type: "feature",
        title: "Audio Vocab",
        description:
          "Listen to WaniKani recordings or text-to-speech context sentences and recall the target word’s English meaning in Extra Study.",
        link: {
          route: "/audio-vocab",
          label: "Open Audio Vocab",
        },
      },
      {
        type: "fix",
        title: "JLPT Quiz Results",
        description:
          "Fixed a crash when finishing JLPT quizzes in the mobile app.",
      },
    ],
  },
  {
    version: "1.4.8",
    date: "2026-08-31",
    changes: [
      {
        type: "feature",
        title: "JLPT Quizzes",
        description:
          "Practice N5 through N1 with quick mixed-skill quizzes or timed mock exams, including listening, detailed results, and weak-area review.",
        link: {
          route: "/jlpt",
          label: "Open JLPT Quizzes",
        },
      },
      {
        type: "feature",
        title: "Personal Context Sentences",
        description:
          "Add your own Japanese and English examples from the + button in Context Sentences, with automatic translation, kana, audio, and dedicated review practice. Sentences are saved locally on this device.",
      },
      {
        type: "feature",
        title: "News Furigana Default",
        description:
          "News articles can now open with furigana hidden by default when using No Study Mode.",
      },
    ],
  },
  {
    version: "1.4.7",
    date: "2026-08-30",
    changes: [
      {
        type: "feature",
        title: "Word Search",
        description:
          "Find Japanese vocabulary hidden in a grid by matching kanji clues to kana readings, or kana clues to written words.",
        link: {
          route: "/word-search-config",
          label: "Play Word Search",
        },
      },
    ],
  },
  {
    version: "1.3.1",
    date: "2026-08-23",
    changes: [
      {
        type: "feature",
        title: "Full NHK News",
        description:
          "Read full Standard NHK News stories with images and study highlighting, using Easy, Standard, or Both sources.",
      },
    ],
  },
  {
    version: "1.3.0",
    date: "2026-08-22",
    changes: [
      {
        type: "feature",
        title: "Formatted Notes",
        description:
          "Select note text to make it bold, italic, or underlined across subject details, lessons, and reviews.",
      },
      {
        type: "improvement",
        title: "All-Level Subject List Practice",
        description:
          "Extra Study quizzes now include selected Subject List items above your current level unless you enable a custom level range.",
      },
    ],
  },
  {
    version: "1.2.99",
    date: "2026-08-19",
    changes: [
      {
        type: "feature",
        title: "Subject List Transfers",
        description:
          "Copy or move every subject from one Subject List to another using the new Transfer List action under Browse.",
        link: {
          route: "/subject-lists",
          label: "Open Subject Lists",
        },
      },
      {
        type: "feature",
        title: "Custom Review Frequency Filters",
        description:
          "Combine any Custom Review SRS stages with a maximum word-frequency rank you choose. First-time checks are cached and resume automatically if Jiten asks the app to pause.",
        link: {
          route: "/custom-review-selection",
          label: "Open Custom Review",
        },
      },
      {
        type: "fix",
        title: "Lesson Answer Controls",
        description:
          "Fixed an issue where the answer button and Enter key could stop responding after an incorrect or skipped question, especially near the end of a lesson.",
      },
    ],
  },
  {
    version: "1.2.98",
    date: "2026-08-17",
    changes: [
      {
        type: "improvement",
        title: "English to Japanese Synonyms",
        description:
          "English to Japanese quizzes now accept matching Japanese words that share the prompted meaning.",
      },
      {
        type: "improvement",
        title: "Similar Kanji Readings",
        description:
          "Similar Kanji Match now shows each kanji’s reading after you submit a round.",
      },
    ],
  },
  {
    version: "1.2.97",
    date: "2026-08-10",
    changes: [
      {
        type: "fix",
        title: "Anki Pitch Accent Placement",
        description:
          "Pitch accent now appears only on reading cards or combined cards, so meaning cards no longer reveal the reading.",
      },
      {
        type: "fix",
        title: "Android Review Counts",
        description:
          "Review counts now refresh more reliably when opening the app and returning from a review session.",
      },
      {
        type: "fix",
        title: "Android Offline Audio",
        description:
          "Vocabulary audio now starts more responsively while offline audio downloads continue in the background.",
      },
      {
        type: "improvement",
        title: "Filled Bookmark Indicators",
        description:
          "Bookmark icons now appear filled when a subject is already saved to one of your lists.",
      },
      {
        type: "feature",
        title: "Lesson Frequency Filters",
        description:
          "Filter available vocabulary lessons by common frequency-rank ranges.",
      },
      {
        type: "feature",
        title: "Review Input Size",
        description:
          "Added an advanced review setting to adjust the answer input text size.",
        link: {
          route: "/settings",
          params: { scrollTo: "reviews" },
          label: "Open Review Settings",
        },
      },
      {
        type: "fix",
        title: "Anki Keyboard Shortcuts",
        description:
          "Bluetooth keyboard shortcuts now work in Anki-style reviews.",
      },
      {
        type: "improvement",
        title: "Japanese Keyboard Switching",
        description:
          "Crossword, Wordle, and Bunpro answers now switch to a Japanese keyboard when enabled.",
      },
    ],
  },
  {
    version: "1.2.96",
    date: "2026-08-01",
    changes: [
      {
        type: "feature",
        title: "SRS Lesson Thresholds",
        description:
          "Set Apprentice and Guru item thresholds to pause home-page lessons until reviews bring those counts back down.",
        link: {
          route: "/settings",
          params: { scrollTo: "lessons" },
          label: "Open Lesson Settings",
        },
      },
    ],
  },
  {
    version: "1.2.95",
    date: "2026-07-29",
    changes: [
      {
        type: "feature",
        title: "Kanji Reading Speech",
        description:
          "Optionally tap On’yomi, Kun’yomi, and Nanori readings to hear them with your device’s Japanese voice in kanji details and lessons.",
        link: {
          route: "/settings",
          params: { scrollTo: "kanji" },
          label: "Open Kanji Settings",
        },
      },
    ],
  },
  {
    version: "1.2.94",
    date: "2026-07-28",
    changes: [
      {
        type: "fix",
        title: "Scrollable Review Context Sentences",
        description:
          "Context sentences in vocabulary reviews can now be scrolled into view while the keyboard is open.",
      },
      {
        type: "feature",
        title: "Kanji Etymology",
        description:
          "Added an optional setting to show sourced character origins and formation notes in kanji details and lessons.",
        link: {
          route: "/settings",
          params: { scrollTo: "kanji" },
          label: "Open Kanji Settings",
        },
      },
    ],
  },
  {
    version: "1.2.93",
    date: "2026-07-27",
    changes: [
      {
        type: "improvement",
        title: "Crossword JLPT and Kana Audio",
        description:
          "Added JLPT word filters and audio replay for kana-only words in crossword statistics.",
      },
    ],
  },
  {
    version: "1.2.92",
    date: "2026-07-25",
    changes: [
      {
        type: "feature",
        title: "Kanji Examples by Reading",
        description:
          "Added a setting to group vocabulary examples by On’yomi, Kun’yomi, and Nanori.",
        link: {
          route: "/settings",
          params: { scrollTo: "kanji" },
          label: "Open Kanji Settings",
        },
      },
      {
        type: "feature",
        title: "Subject List Review Shortcuts",
        description:
          "Use the shortcut on a subject list row, or open the study menu from the list editor and Custom Review headers, to choose Standard Review, Kanji Match, Custom Lessons, Random Test, Similar Kanji, or Kanji Writing.",
        link: {
          route: "/subject-lists",
          label: "Open Subject Lists",
        },
      },
    ],
  },
  {
    version: "1.2.91",
    date: "2026-07-24",
    changes: [
      {
        type: "feature",
        title: "Custom Jitai Fonts",
        description:
          "Import TTF or OTF font files into the Jitai randomizer, with new downloadable Japanese calligraphy fonts also available.",
        link: {
          route: "/jitai-font-settings",
          label: "Manage Jitai Fonts",
        },
      },
    ],
  },
  {
    version: "1.2.90",
    date: "2026-07-23",
    changes: [
      {
        type: "feature",
        title: "Combined JLPT Filters",
        description:
          "Filter Custom Reviews and Subject Lists by one or more JLPT levels.",
      },
      {
        type: "feature",
        title: "Vocabulary Frequency",
        description:
          "Optionally show vocabulary frequency ranks in lessons, reviews, and subject details.",
      },
      {
        type: "feature",
        title: "Inline Radical Reminders",
        description:
          "Optionally view radical mnemonics and illustrations directly from kanji details.",
        link: {
          route: "/settings",
          params: { scrollTo: "kanji" },
          label: "Open Kanji Settings",
        },
      },
    ],
  },
  {
    version: "1.2.89",
    date: "2026-07-20",
    changes: [
      {
        type: "feature",
        title: "Song Lyrics Quiz",
        description: "Added a level-aware fill-in-the-blank mode for songs.",
      },
      {
        type: "improvement",
        title: "Crossword Reinforcement",
        description: "Added optional kanji-first solutions and audio hints.",
      },
      {
        type: "feature",
        title: "Weekend Lesson Reminders",
        description: "Added an option to turn off lesson reminders on weekends.",
      },
    ],
  },
  {
    version: "1.2.88",
    date: "2026-06-26",
    changes: [
      {
        type: "feature",
        title: "Similar Kanji Match",
        description:
          "Added a new Extra Study mode for practicing visually similar kanji by matching them to their meanings.",
      },
      {
        type: "fix",
        title: "Level Timing Exclusions",
        description:
          "Level Timing now keeps excluded bars saved more reliably across refreshes, reloads, and app restarts.",
      },
      {
        type: "feature",
        title: "Japanese Text Analysis",
        description:
          "Paste Japanese text in Extra Study to analyze its grammar and vocabulary, with optional English translation.",
      },
    ],
  },
  {
    version: "1.2.87",
    date: "2026-06-23",
    changes: [
      {
        type: "fix",
        title: "Radical Name Questions",
        description:
          "Radical review and lesson quiz prompts now ask for the radical name instead of calling it a meaning question.",
      },
    ],
  },
  {
    version: "1.2.86",
    date: "2026-06-22",
    changes: [
      {
        type: "feature",
        title: "Anki Pitch Accent Numbers",
        description:
          "Added Anki settings to show compact pitch accent labels, numbers, and an optional mini graph after revealing vocabulary cards.",
        link: {
          route: "/anki-settings",
          label: "Open Anki Settings",
        },
      },
    ],
  },
  {
    version: "1.2.85",
    date: "2026-06-21",
    changes: [
      {
        type: "improvement",
        title: "Expanded App Text Size",
        description:
          "Added 200% and 300% app text size options for more comfortable reading on Mac and other large displays.",
      },
    ],
  },
  {
    version: "1.2.84",
    date: "2026-06-20",
    changes: [
      {
        type: "feature",
        title: "Compact Subject Lists",
        description:
          "Made Subject Lists easier to manage with tap-to-enter cards, rename from the edit icon, optional item previews, saved manual list ordering, and a settings menu for compact view controls.",
        link: {
          route: "/subject-lists",
          label: "Open Subject Lists",
        },
      },
      {
        type: "fix",
        title: "Context Sentence Choices",
        description:
          "Multiple-choice context sentence practice now prefers answer choices with matching parts of speech, making distractors less obvious from grammar alone.",
      },
    ],
  },
  {
    version: "1.2.83",
    date: "2026-06-19",
    changes: [
      {
        type: "feature",
        title: "Recent Mistakes Subject Lists",
        description:
          "Added an Add to Subject List action to Recent Mistakes so the current mistake batch can be saved into custom subject lists for mixed review sessions.",
      },
      {
        type: "fix",
        title: "Lesson Order Level Priority",
        description:
          "Fixed interleaved lessons so lowest-level-first ordering finishes older-level items before newly unlocked level items.",
      },
    ],
  },
  {
    version: "1.2.82",
    date: "2026-06-18",
    changes: [
      {
        type: "feature",
        title: "App Text Size",
        description:
          "Added a setting to increase app text size for more comfortable reading on larger displays.",
      },
      {
        type: "fix",
        title: "WaniKani Mnemonic Tags",
        description:
          "Fixed WaniKani mnemonic rendering so malformed reading tags no longer show tag fragments in review and subject details.",
      },
    ],
  },
  {
    version: "1.2.81",
    date: "2026-06-17",
    changes: [
      {
        type: "fix",
        title: "Review Wrap Up Toggle",
        description:
          "Fixed Wrap Up in reviews, custom reviews, and recent lesson reviews so tapping the wrapping-up pill restores the full remaining queue.",
      },
    ],
  },
  {
    version: "1.2.80",
    date: "2026-06-15",
    changes: [
      {
        type: "fix",
        title: "Paused Review Note Editing",
        description:
          "Fixed meaning and reading note cards in paused review details so they can be opened and saved after an incorrect answer.",
      },
    ],
  },
  {
    version: "1.2.79",
    date: "2026-06-14",
    changes: [
      {
        type: "feature",
        title: "Vocabulary Context Sentence Hints",
        description:
          "Added an optional review setting that shows vocabulary context sentence hints during reviews, with English translations hidden until you reveal them from the hint.",
      },
    ],
  },
  {
    version: "1.2.78",
    date: "2026-06-11",
    changes: [
      {
        type: "feature",
        title: "Study Time Tracking",
        description:
          "The app now saves how long you spend on reviews, lessons, extra study, NHK news, songs, reading, and videos each day. Check daily, weekly, and monthly totals with averages from the new Study Time card in Analytics.",
        link: {
          route: "/study-time",
          label: "Open Study Time",
        },
      },
      {
        type: "fix",
        title: "Resume Lessons Stale Items",
        description:
          "Resuming a saved lesson session no longer shows items you already completed on the WaniKani website or another client.",
      },
      {
        type: "improvement",
        title: "Resume or Start Fresh",
        description:
          "Opening lessons with a saved session now asks whether to resume it or discard it and start fresh, instead of always resuming.",
      },
    ],
  },
  {
    version: "1.2.77",
    date: "2026-06-09",
    changes: [
      {
        type: "fix",
        title: "Katakana Typing in Reviews",
        description:
          "Reading inputs now preserve caps-based katakana conversion, so typing romaji with caps produces katakana instead of being forced back to hiragana.",
      },
    ],
  },
  {
    version: "1.2.76",
    date: "2026-06-08",
    changes: [
      {
        type: "improvement",
        title: "Custom Review Order",
        description:
          "Custom reviews and custom lesson quizzes now have their own review order setting, defaulting to random so regular review ordering stays separate.",
        link: {
          route: "/review-order-settings",
          label: "Open Review Order Settings",
        },
      },
      {
        type: "improvement",
        title: "Subject List Sorting",
        description:
          "Custom subject lists now remember your selected item sort, including newest-added and oldest-added ordering.",
        link: {
          route: "/subject-lists",
          label: "Open Subject Lists",
        },
      },
    ],
  },
  {
    version: "1.2.75",
    date: "2026-06-04",
    changes: [
      {
        type: "feature",
        title: "Resumable Lesson Sessions",
        description:
          "Started lesson sessions can now be resumed if you leave the lesson flow or return after switching tasks.",
      },
      {
        type: "feature",
        title: "Lesson Batch Type Minimums",
        description:
          "Added an option to include at least one radical and one kanji in each lesson batch when available.",
      },
    ],
  },
  {
    version: "1.2.74",
    date: "2026-06-03",
    changes: [
      {
        type: "feature",
        title: "Spotify Playback and Playlists",
        description:
          "Added Spotify account connection, Spotify playback from song lyrics, and playlist importing for Spotify and Apple Music.",
      },
      {
        type: "fix",
        title: "Level-Up Estimate Exclusions",
        description:
          "Level Up In estimates now respect levels ignored in Level Timing, keeping long outliers from skewing the countdown.",
      },
      {
        type: "fix",
        title: "Fresher Random Tests",
        description:
          "Random Test now avoids reusing subjects from recent tests when enough fresh items are available.",
      },
    ],
  },
  {
    version: "1.2.73",
    date: "2026-06-02",
    changes: [
      {
        type: "feature",
        title: "Song Lyrics Timing Offset",
        description:
          "Synced song lyrics now include an optional per-song delay control for matching videos with intros or timing differences.",
      },
    ],
  },
  {
    version: "1.2.72",
    date: "2026-06-01",
    changes: [
      {
        type: "improvement",
        title: "Fresher Crossword Puzzles",
        description:
          "Crosswords now avoid reusing recent words as often while still keeping puzzle quality high.",
      },
      {
        type: "fix",
        title: "Lesson Pattern Audio",
        description:
          "Patterns of Use examples in lessons now include a play button for hearing Japanese sentences.",
      },
    ],
  },
  {
    version: "1.2.71",
    date: "2026-05-31",
    changes: [
      {
        type: "fix",
        title: "Practice Mistakes Navigation",
        description:
          "Constellation exit no longer ends Practice Mistakes review.",
      },
      {
        type: "feature",
        title: "Reader Tooltip Reveal Settings",
        description:
          "Added tap-to-reveal settings for tooltip meanings and readings.",
      },
    ],
  },
  {
    version: "1.2.70",
    date: "2026-05-29",
    changes: [
      {
        type: "feature",
        title: "Offline Lessons and Reviews",
        description:
          "Lessons and reviews now keep working without a connection. Progress is saved locally, synced when you're back online.",
      },
    ],
  },
  {
    version: "1.2.68",
    date: "2026-05-25",
    changes: [
      {
        type: "feature",
        title: "Kakehashi is Open Source",
        description:
          "Kakehashi is now open source, with a new GitHub entry in Settings for reading the code, starring the repo, or contributing.",
      },
    ],
  },
  {
    version: "1.2.67",
    date: "2026-05-24",
    changes: [
      {
        type: "fix",
        title: "Skipped Review Ordering",
        description:
          "Skipped reviews now keep meaning and reading questions spaced out unless back-to-back mode is enabled.",
      },
    ],
  },
  {
    version: "1.2.66",
    date: "2026-05-21",
    changes: [
      {
        type: "fix",
        title: "Review Type Ordering",
        description:
          "Most overdue reviews now stay grouped by radical, kanji, and vocabulary when item type order is enabled.",
      },
    ],
  },
  {
    version: "1.2.65",
    date: "2026-05-19",
    changes: [
      {
        type: "feature",
        title: "Lock Screen Review Widget",
        description:
          "Added a Lock Screen widget for checking available reviews at a glance.",
      },
      {
        type: "feature",
        title: "Android Japanese Keyboard Switching",
        description:
          "Added Android support for automatically requesting a Japanese keyboard for reading and writing inputs, matching the existing iOS behavior.",
      },
      {
        type: "feature",
        title: "Review Character Size",
        description:
          "Added a review setting to adjust the size of the large Japanese prompt while keeping the current size as the default.",
        link: {
          route: "/settings",
          params: { scrollTo: "reviews" },
          label: "Open Review Settings",
        },
      },
    ],
  },
  {
    version: "1.2.64",
    date: "2026-05-16",
    changes: [
      {
        type: "feature",
        title: "Review Answer Pause Details",
        description:
          "Added a review setting to show subject details below the answer field when reviews stop after correct, close, or incorrect answers.",
        link: {
          route: "/settings",
          params: { scrollTo: "reviews" },
          label: "Open Review Settings",
        },
      },
    ],
  },
  {
    version: "1.2.63",
    date: "2026-05-15",
    changes: [
      {
        type: "fix",
        title: "Today's Study Counts",
        description:
          "Today's Study now keeps completed lessons from increasing the reviews count.",
      },
      {
        type: "feature",
        title: "Single-Kanji Vocab Similar Kanji",
        description:
          "Added an optional setting to show visually similar kanji on single-kanji vocabulary details and lessons.",
      },
    ],
  },
  {
    version: "1.2.62",
    date: "2026-05-14",
    changes: [
      {
        type: "improvement",
        title: "Subject Lists Shortcuts",
        description:
          "Added quicker entry points for managing Subject Lists from Extra Study and as an optional Home dashboard widget.",
      },
    ],
  },
  {
    version: "1.2.61",
    date: "2026-05-11",
    changes: [
      {
        type: "improvement",
        title: "Easier Settings Navigation",
        description:
          "Settings navigation is now easier to use, even with many options.",
      },
      {
        type: "feature",
        title: "Lesson Picker View Mode Setting",
        description:
          "Added a lesson setting to choose card or list view for the lesson picker.",
        link: {
          route: "/settings",
          params: { scrollTo: "lessons" },
          label: "Open Lesson Settings",
        },
      },
    ],
  },
  {
    version: "1.2.60",
    date: "2026-05-08",
    changes: [
      {
        type: "design",
        title: "Context Sentence Practice Redesign",
        description:
          "Redesigned Context Sentence Practice with a centered sentence + translation layout, Bunpro-style writing input, optional JPDB sentence breakdown, and stop-after-answer review flow.",
      },
      {
        type: "improvement",
        title: "Writing Mode Kana Support",
        description:
          "Writing mode now accepts hiragana input for vocabulary answers, even when not using a Japanese keyboard.",
      },
      {
        type: "improvement",
        title: "Review Forecast Table Now Row",
        description:
          "Review Forecast table mode now includes a Now row so current available reviews are shown as a clear anchor.",
      },
    ],
  },
  {
    version: "1.2.59",
    date: "2026-05-07",
    changes: [
      {
        type: "feature",
        title: "Hiragana Vocab Quiz",
        description:
          "Added a new Extra Study mode that shows vocabulary prompts in hiragana and asks for the English meaning.",
      },
    ],
  },
  {
    version: "1.2.58",
    date: "2026-05-03",
    changes: [
      {
        type: "feature",
        title: "Crossword Extra Study Mode",
        description:
          "Added a new Crossword mode in Extra Study where you solve hiragana clues from English meanings.",
      },
    ],
  },
  {
    version: "1.2.57",
    date: "2026-04-30",
    changes: [
      {
        type: "feature",
        title: "Interleave Lesson Types",
        description:
          "Added a Lesson Order option to proportionally mix radicals, kanji, and vocabulary through the queue.",
      },
      {
        type: "feature",
        title: "Review Search Button Setting",
        description:
          "Added a review setting to show a Search button below Wrap Up, opening a dedicated search screen with standard back navigation.",
      },
    ],
  },
  {
    version: "1.2.56",
    date: "2026-04-28",
    changes: [
      {
        type: "feature",
        title: "Review Forecast SRS Breakdown Mode",
        description:
          "Review Forecast charts can now be color-split by SRS stage groups (Apprentice, Guru, Master, Enlightened).",
      },
    ],
  },
  {
    version: "1.2.55",
    date: "2026-04-27",
    changes: [
      {
        type: "feature",
        title: "Continue Later for Extra Study",
        description:
          "Extra Study sessions can now be suspended with Continue Later and resumed next time, with a prompt to resume or discard saved progress.",
      },
    ],
  },
  {
    version: "1.2.54",
    date: "2026-04-26",
    changes: [
      {
        type: "feature",
        title: "Constellation Pinch Zoom",
        description: "Constellation view now supports pinch-to-zoom.",
      },
    ],
  },
  {
    version: "1.2.53",
    date: "2026-04-24",
    changes: [
      {
        type: "feature",
        title: "Hide Kana Vocabulary in Lessons",
        description:
          "Added a lesson setting to exclude kana vocabulary from lessons and lesson counts.",
        link: {
          route: "/settings",
          params: { scrollTo: "lessons" },
          label: "Open Lesson Settings",
        },
      },
      {
        type: "improvement",
        title: "Level + SRS Stage in Selection Lists",
        description:
          "Custom Review, Custom Lessons, and Subject List search rows now show each item as Level • SRS stage",
      },
    ],
  },
  {
    version: "1.2.52",
    date: "2026-04-22",
    changes: [
      {
        type: "feature",
        title: "Video Caption Analysis (Beta)",
        description:
          "Added a Video tab for subtitle-driven analysis and history. Enable it in Customize Tabs. For full JPDB parsing/grammar quality, add your JPDB API key in Settings (without it, fallback WaniKani matching is used).",
        link: {
          route: "/tab-settings",
          label: "Customize Tabs",
        },
      },
      {
        type: "fix",
        title: "Kana Input Long Vowel Space Mapping",
        description:
          "In review kana input, typed spaces now convert to ー (long vowel mark) during romaji-to-kana conversion.",
      },
    ],
  },
  {
    version: "1.2.51",
    date: "2026-04-18",
    changes: [
      {
        type: "feature",
        title: "Pause on Close Answer",
        description:
          "Added a review setting to pause on fuzzy-close meaning answers so you can mark them correct or incorrect.",
      },
      {
        type: "design",
        title: "Review Forecast Redesign",
        description:
          "Updated card styling and chart bars to match the new analytics look.",
      },
      {
        type: "feature",
        title: "Split SRS Breakdown Widgets",
        description:
          "You can now split SRS Breakdown into separate graph and breakdown widgets.",
      },
      {
        type: "feature",
        title: "Lesson Order Settings",
        description:
          "Added lesson order settings so you can choose how upcoming lessons are prioritized.",
      },
    ],
  },
  {
    version: "1.2.50",
    date: "2026-04-16",
    changes: [
      {
        type: "feature",
        title: "Review Stats by Level",
        description:
          "Review Stats now lets you check exact meaning, reading, and total accuracy for individual WaniKani levels.",
      },
      {
        type: "feature",
        title: "Arrow Key Lesson Navigation",
        description:
          "You can now move through lessons with arrow keys when using an external keyboard or on macOS.",
      },
      {
        type: "feature",
        title: "Spreadsheet Export for Summaries",
        description:
          "Level and subject summaries can now be exported to a spreadsheet from the settings screen.",
      },
    ],
  },
  {
    version: "1.2.49",
    date: "2026-04-13",
    changes: [
      {
        type: "feature",
        title: "SRS Stage Grouping Toggle",
        description:
          "Active Item Spread now supports grouping Apprentice I-IV and Guru I-II with an in-card toggle. Grouping is reflected in the graph, in-card Details, and the SRS details page.",
      },
    ],
  },
  {
    version: "1.2.48",
    date: "2026-04-10",
    changes: [
      {
        type: "feature",
        title: "Anki Replay Button Setting",
        description:
          "Added an Anki setting to show a Replay button after reveal, so you can replay vocabulary audio again when available.",
        link: {
          route: "/anki-settings",
          label: "Open Anki Settings",
        },
      },
    ],
  },
  {
    version: "1.2.47",
    date: "2026-04-09",
    changes: [
      {
        type: "feature",
        title: "Critical Items Quick Study Menu",
        description:
          "Added a tap menu in Critical Items to start Re-do lessons or Review Items using your currently filtered critical subjects.",
      },
      {
        type: "feature",
        title: "Skip Quiz in Custom Lessons",
        description: "Added a setting to skip the quiz step in custom lessons.",
        link: {
          route: "/settings",
          params: { scrollTo: "lessons" },
          label: "Open Lesson Settings",
        },
      },
      {
        type: "design",
        title: "SRS Breakdown Redesign",
        description:
          "Redesigned the SRS Breakdown in Analytics into a compact single-card widget with stage icons, dynamic graph scaling, per-bar values, and an animated in-card Details view.",
      },
      {
        type: "feature",
        title: "Learned Items Progress Rings",
        description:
          "Added a new Learned Items card under SRS Breakdown in Analytics, showing Radical/Kanji/Vocabulary Guru I+.",
      },
      {
        type: "improvement",
        title: "Level Timing Exclusions",
        description:
          "You can now tap completed level bars in Level Timing to exclude them from average, median, fastest, and slowest stats. Excluded levels are saved.",
      },
    ],
  },
  {
    version: "1.2.46",
    date: "2026-04-07",
    changes: [
      {
        type: "feature",
        title: "News Sorting Options",
        description:
          "Added sorting for Other News in the News tab: sort by Date (newest first) or Known Kanji % (highest first).",
      },
      {
        type: "feature",
        title: "Kanji Grid Heatmap",
        description:
          "Added a new Kanji Grid heatmap in Analytics to view all kanji sorted by SRS strength with color-coded progress.",
      },
    ],
  },
  {
    version: "1.2.45",
    date: "2026-04-06",
    changes: [
      {
        type: "fix",
        title: "Last-Answer Feedback Before Results",
        description:
          "Random Test, Meaning→Reading Test, Listening Practice, and Context Sentence Practice now wait briefly before opening results so you can see whether the final answer was correct or incorrect.",
      },
    ],
  },
  {
    version: "1.2.44",
    date: "2026-04-04",
    changes: [
      {
        type: "feature",
        title: "JPDB Lyrics Translation",
        description:
          "Song lyrics can now be translated line-by-line to English using your JPDB API key.",
      },
    ],
  },
  {
    version: "1.2.43",
    date: "2026-04-03",
    changes: [
      {
        type: "feature",
        title: "Similar Vocabulary Toggle",
        description:
          "Added a setting to show similar vocabulary in meaning and reading sections.",
        link: {
          route: "/settings",
          params: { scrollTo: "vocabContext" },
          label: "Open Settings",
        },
      },
      {
        type: "improvement",
        title: "Improved Vocabulary Parsing",
        description:
          "Upgraded vocabulary parsing for study readers with better vocabulary token detection using JPDB. Create an account at JPDB, set your API key in Settings, and you'll get better Vocabulary matches in News, EPUB reader, and Song lyrics, as well as optional grammar analysis.",
      },
      {
        type: "improvement",
        title: "Constellation Meaning Grouping",
        description:
          "Constellation now groups vocabulary around kanji reading clusters.",
      },
    ],
  },
  {
    version: "1.2.42",
    date: "2026-03-31",
    changes: [
      {
        type: "feature",
        title: "Buttonless Anki Mode",
        description:
          "Added an Anki option to hide action buttons after reveal: tap left to mark incorrect, tap right to mark correct, swipe up for details, and swipe down to skip.",
        link: {
          route: "/anki-settings",
          label: "Open Anki Settings",
        },
      },
      {
        type: "feature",
        title: "English to Japanese Kanji Option",
        description:
          "Meaning Reading Test now supports kanji subjects as an optional question type.",
      },
      {
        type: "feature",
        title: "Save Session Mistakes to Lists",
        description:
          "Review results now lets you add all mistakes to saved lists or create a new list in one tap.",
      },
    ],
  },
  {
    version: "1.2.41",
    date: "2026-03-30",
    changes: [
      {
        type: "improvement",
        title: "Automatic OTA Before Dashboard Load",
        description:
          "To avoid rate limits caused by loading the dashboard twice, OTA updates are now checked and applied automatically before the dashboard loads.",
      },
      {
        type: "design",
        title: "Critical Review Count Border",
        description:
          "Reviews count now gets a visible border when critical items are ready.",
      },
    ],
  },
  {
    version: "1.2.40",
    date: "2026-03-29",
    changes: [
      {
        type: "improvement",
        title: "Verb Conjugation Recognition",
        description:
          "Improved vocabulary recognition for conjugated verbs in News, Songs, Translator, and EPUB, with better tooltip/modal linking to the base WaniKani entry.",
      },
    ],
  },
  {
    version: "1.2.39",
    date: "2026-03-28",
    changes: [
      {
        type: "feature",
        title: "Mnemonic Illustrations Toggle",
        description:
          "Added a new setting to enable or disable radical mnemonic illustrations in subject details and lessons.",
      },
    ],
  },
  {
    version: "1.2.38",
    date: "2026-03-27",
    changes: [
      {
        type: "feature",
        title: "Subject Lists Device Sync",
        description: "Custom subject lists now sync across your devices.",
      },
      {
        type: "fix",
        title: "Anki SRS Indicator Alignment",
        description:
          "SRS indicator now stays aligned with the bottom Anki overlay row and avoids card overlap.",
      },
    ],
  },
  {
    version: "1.2.37",
    date: "2026-03-26",
    changes: [
      {
        type: "feature",
        title: "Review Item Level + SRS Stage",
        description:
          "New optional review setting to show each item's level and current SRS stage during reviews and extra study quizzes.",
        link: {
          route: "/settings",
          params: { scrollTo: "reviews" },
          label: "Open Review Settings",
        },
      },
      {
        type: "improvement",
        title: "Review Heatmap Past Year View",
        description:
          "Added a rolling Past year page between current and previous year, now shown by default in Review Activity.",
      },
      {
        type: "fix",
        title: "Anki Part-of-Speech Display",
        description:
          "Anki cards now show WaniKani part-of-speech info after reveal when enabled in Anki Settings.",
        link: {
          route: "/anki-settings",
          label: "Open Anki Settings",
        },
      },
      {
        type: "fix",
        title: "Random Test Progress Count",
        description:
          "Random Test now shows the correct selected test size in the top progress header instead of counting expanded meaning/reading prompts.",
      },
    ],
  },
  {
    version: "1.2.36",
    date: "2026-03-25",
    changes: [
      {
        type: "improvement",
        title: "Random Test Review-Style Results",
        description:
          "Random Test now uses review-style results with a mistakes tab, includes both meaning and reading when available, and follows your review grouping/back-to-back question settings.",
      },
    ],
  },
  {
    version: "1.2.35",
    date: "2026-03-24",
    changes: [
      {
        type: "feature",
        title: "Home Customization",
        description:
          "Customize your Home layout with widget ordering, visibility, and per-widget settings.",
        link: {
          route: "/home-customization-settings",
          label: "Open Home Customization",
        },
      },
      {
        type: "fix",
        title: "Level Timing Reset Markers",
        description:
          "Level timing now handles account resets correctly and shows reset markers on the chart.",
      },
    ],
  },
  {
    version: "1.2.34",
    date: "2026-03-23",
    changes: [
      {
        type: "fix",
        title: "Kana->Kanji Anki Reveal",
        description: "Shows kanji instead of reading in Anki mode.",
      },
      {
        type: "feature",
        title: "Anki Extra Answers Toggle",
        description:
          "Option to show other accepted answers and user synonyms on reveal.",
        link: {
          route: "/anki-settings",
          label: "Open Anki Settings",
        },
      },
      {
        type: "feature",
        title: "EPUB Reader (Beta)",
        description:
          "Added a new beta EPUB reader to read books inside the app.",
        link: {
          route: "/tab-settings",
          label: "Customize Tabs",
        },
      },
    ],
  },
  {
    version: "1.2.33",
    date: "2026-03-22",
    changes: [
      {
        type: "feature",
        title: "Patreon Support Option",
        description: "Added Patreon to the Support page for recurring support.",
      },
      {
        type: "fix",
        title: "Reviews Widget Live Refresh",
        description: "Reviews widget now updates correctly with new reviews.",
      },
      {
        type: "fix",
        title: "Single-Kanji Vocab Reading",
        description:
          "Single-kanji vocab now warns when you enter a kanji reading instead of the vocab reading.",
      },
      {
        type: "feature",
        title: "Kanji Pitch Accent Support",
        description:
          "Kanji Reading tab now shows pitch accents for On'yomi, Kun'yomi, and Nanori, with swipe navigation when multiple patterns are available.",
      },
      {
        type: "feature",
        title: "Vocabulary Patterns of Use",
        description:
          "Added optional Patterns of Use with selectable usage chips in Vocabulary details and lesson Context tabs.",
        link: {
          route: "/settings",
          params: { scrollTo: "vocabContext" },
          label: "Open Settings",
        },
      },
    ],
  },
  {
    version: "1.2.32",
    date: "2026-03-20",
    changes: [
      {
        type: "feature",
        title: "Configurable Review Wrap Up",
        description: "Set Wrap Up target to 5, 10, 15, or 20 subjects.",
        link: {
          route: "/settings",
          params: { scrollTo: "reviews" },
          label: "Open Review Settings",
        },
      },
      {
        type: "fix",
        title: "Paused Wrong-Answer Button Order",
        description:
          "Swapped Mark Incorrect and Mark Correct positions in stop-on-incorrect mode to match Anki layout.",
      },
      {
        type: "improvement",
        title: "Paused Review Skip Action",
        description:
          "Changed Ask Again to Skip in paused incorrect state and requeue without counting a wrong answer.",
      },
      {
        type: "feature",
        title: "Global Haptic Feedback Toggle",
        description:
          "Added a toggle to enable or disable haptic feedback across the app.",
      },
    ],
  },
  {
    version: "1.2.31",
    date: "2026-03-18",
    changes: [
      {
        type: "feature",
        title: "Subject Color Customization",
        description: "Set custom colors for radicals, kanji, and vocabulary.",
      },
      {
        type: "feature",
        title: "Card Style Customization",
        description: "Customize lesson, review, and streak card styles.",
      },
      {
        type: "improvement",
        title: "Level-Up Kanji Indicator",
        description:
          "Added a segmented bar for remaining kanji to Guru (90%) before level up.",
      },
      {
        type: "fix",
        title: "Daily Lesson Limit Step Alignment",
        description:
          "Daily lesson limit now snaps to your lesson batch size increments.",
      },
      {
        type: "improvement",
        title: "Lesson Reading Autoplay",
        description:
          "Added a setting to autoplay vocabulary audio when opening the Reading tab during lessons.",
      },
      {
        type: "fix",
        title: "Anki Skip Button Placement",
        description:
          "Moved the pre-reveal Skip button above the card to avoid overlap with answer actions.",
      },
      {
        type: "fix",
        title: "Anki Previous Answer Mini-Card",
        description:
          "Added the previous-answer mini-card in Anki mode after answering.",
      },
    ],
  },
  {
    version: "1.2.30",
    date: "2026-03-17",
    changes: [
      {
        type: "fix",
        title: "Intentional Exit for Study Sessions",
        description:
          "Disabled swipe-back in lessons, reviews, and extra study quizzes.",
      },
      {
        type: "feature",
        title: "Review Key Shortcuts (External Keyboard)",
        description:
          "Added customizable external-keyboard shortcuts for paused review states (mark incorrect/correct, ask again, add synonym, etc.).",
        link: {
          route: "/settings",
          params: { scrollTo: "reviews" },
          label: "Open Review Settings",
        },
      },
      {
        type: "improvement",
        title: "Replay Audio During Paused Reviews",
        description:
          "Paused review cards now include a replay button with a replaying state indicator and shortcut support.",
      },
      {
        type: "feature",
        title: "Daily Reminder Notifications",
        description:
          "New daily review reminder notifications are now available in Settings.",
      },
      {
        type: "fix",
        title: "Lyrics Override in Error State",
        description:
          "Manual lyrics/video selection now works immediately even when auto-lyrics lookup fails.",
      },
    ],
  },
  {
    version: "1.2.29",
    date: "2026-03-16",
    changes: [
      {
        type: "feature",
        title: "Anki Answer Visibility",
        description: "Choose blurred or fully hidden answers in Anki mode.",
        link: {
          route: "/anki-settings",
          label: "Open Anki Settings",
        },
      },
      {
        type: "fix",
        title: "Vocabulary Type Filter",
        description: "Vocabulary filter now also includes kana vocabulary.",
      },
      {
        type: "fix",
        title: "Review Back Navigation Focus",
        description:
          "Fixed iPad/macOS focus mismatch when returning from subject details.",
      },
    ],
  },
  {
    version: "1.2.28",
    date: "2026-03-15",
    changes: [
      {
        type: "fix",
        title: "Recent Mistakes 24h Filter",
        description:
          "Fixed stale review-stat sync that could hide very recent mistakes from the 24h tab.",
      },
      {
        type: "fix",
        title: "Home Widget Theme Rendering",
        description:
          "Fixed home widget styling issues in Clear and Tinted theme modes.",
      },
      {
        type: "fix",
        title: "Lesson Picker Daily Limit",
        description:
          "Lesson Picker now shows all available lessons and warns when your selection goes over your daily limit.",
      },
    ],
  },
  {
    version: "1.2.27",
    date: "2026-03-14",
    changes: [
      {
        type: "feature",
        title: "iOS Home Screen Widgets (Beta)",
        description:
          "Added beta widgets on iOS so you can quickly check review timing, totals, and streaks.",
        link: {
          route: "/widget-settings",
          label: "Open Widget Settings",
        },
      },
      {
        type: "fix",
        title: "Background Audio Playback",
        description:
          "Other apps can now keep playing audio while Kakehashi plays audio.",
      },
      {
        type: "fix",
        title: "iPad Windowed Layout",
        description:
          "Fixed iPad split-view/window mode sizing so all buttons stay visible and tappable.",
      },
      {
        type: "improvement",
        title: "Question Order Override",
        description:
          "Added an option to always ask meaning-first or reading-first.",
        link: {
          route: "/review-order-settings",
          label: "Open Review Order",
        },
      },
      {
        type: "design",
        title: "New Themes: Sepia and Midnight",
        description: "Added two new theme presets: Sepia and Midnight.",
        link: {
          route: "/settings",
          label: "Open Settings",
        },
      },
    ],
  },
  {
    version: "1.2.26",
    date: "2026-03-11",
    changes: [
      {
        type: "feature",
        title: "Skip in Extra Study and Anki",
        description:
          "Skip now works in supported extra study sessions and Anki mode.",
        link: {
          route: "/settings",
          params: { scrollTo: "reviews" },
          label: "Open Review Settings",
        },
      },
      {
        type: "improvement",
        title: "Swipeable Detail Tabs",
        description:
          "You can now switch tabs by swiping in Radical, Kanji, and Vocabulary details.",
      },
    ],
  },
  {
    version: "1.2.25",
    date: "2026-03-10",
    changes: [
      {
        type: "feature",
        title: "More Vocabulary Audio Voice Modes",
        description:
          "Added Random and Both options for vocabulary autoplay voice selection.",
        link: {
          route: "/settings",
          label: "Open Settings",
        },
      },
      {
        type: "fix",
        title: "Constellation Radical Icons",
        description: "Fixed radical SVG fallback in constellation details.",
      },
    ],
  },
  {
    version: "1.2.24",
    date: "2026-03-09",
    changes: [
      {
        type: "feature",
        title: "Subject Lists",
        description:
          "You can now create and manage custom subject lists to use in extra study modes.",
        link: {
          route: "/settings",
          params: { scrollTo: "subjectLists" },
          label: "Open Settings",
        },
      },
    ],
  },
  {
    version: "1.2.23",
    date: "2026-03-08",
    changes: [
      {
        type: "feature",
        title: "Pitch Accent Visualization",
        description:
          "Added a pitch accent graph for vocabulary details and lesson pages, including accent type and downstep pattern.",
        link: {
          route: "/settings",
          params: { scrollTo: "vocabContext" },
          label: "Open Settings",
        },
      },
      {
        type: "feature",
        title: "Skip Reviews Setting",
        description:
          "Added an optional review setting to skip the current item (resets meaning/reading and moves it to the end).",
        link: {
          route: "/settings",
          params: { scrollTo: "reviews" },
          label: "Open Review Settings",
        },
      },
      {
        type: "fix",
        title: "Notification Sync Crash on Some Devices",
        description:
          "Fixed a race condition in review badge/notification sync that could freeze navigation or crash the app on some non-iOS devices and iOS-on-Mac builds.",
      },
      {
        type: "improvement",
        title: "Extra Study Results",
        description:
          "Vocab Reading and Kana to Kanji now use the detailed review-style results screen with mistakes and item links.",
      },
      {
        type: "design",
        title: "Results Cards",
        description:
          "Now results show both reading and meaning. You can hide them to quickly re-quiz yourself on your mistakes.",
      },
      {
        type: "improvement",
        title: "Custom Study Queue Defaults",
        description:
          "Custom Review now defaults search to your current level range, and Custom Review/Lessons now respect review ordering and back-to-back settings.",
      },
      {
        type: "fix",
        title: "Vocabulary Audio Reading Filter",
        description:
          "Fixed hidden reading audio being picked and improved voice consistency.",
      },
    ],
  },
  {
    version: "1.2.22",
    date: "2026-03-07",
    changes: [
      {
        type: "improvement",
        title: "App loading improvements",
        description: "The app now loads faster.",
      },
    ],
  },
  {
    version: "1.2.21",
    date: "2026-03-06",
    changes: [
      {
        type: "feature",
        title: "Unguided Writing Test",
        description:
          "Added an unguided kanji writing mode that grades your answer only after you submit.",
        link: {
          route: "/writing-practice-config",
          label: "Open Writing Practice",
        },
      },
      {
        type: "fix",
        title: "Android UI Fixes",
        description: "Fixed several Android-only UI issues.",
      },
    ],
  },
  {
    version: "1.2.20",
    date: "2026-03-05",
    changes: [
      {
        type: "feature",
        title: "Review Ordering Settings",
        description:
          "Added a dedicated Review Order screen with multiple queue ordering modes, plus optional type grouping.",
        link: {
          route: "/settings",
          params: { scrollTo: "reviews" },
          label: "Open Review Settings",
        },
      },
    ],
  },
  {
    version: "1.2.19",
    date: "2026-03-04",
    changes: [
      {
        type: "feature",
        title: "Context Sentence Audio Playback Mode",
        description:
          "Added a new setting to choose manual or auto-play sentence audio in Context Sentence Practice (default is manual).",
        link: {
          route: "/context-sentence-practice-config",
          label: "Open Context Practice",
        },
      },
      {
        type: "feature",
        title: "Daily Lesson Limit",
        description:
          "Added a Lesson Settings option to cap how many lessons you can do per day.",
        link: {
          route: "/settings",
          params: { scrollTo: "lessons" },
          label: "Open Lesson Settings",
        },
      },
    ],
  },
  {
    version: "1.2.18",
    date: "2026-03-03",
    changes: [
      {
        type: "feature",
        title: "Listening Practice Audio Speed Control",
        description:
          "Added playback speed controls to listening questions (when Context Audio Speed Control is enabled in Settings).",
        link: {
          route: "/settings",
          label: "Open Settings",
        },
      },
      {
        type: "feature",
        title: "Context Sentence Practice Sentence Assist",
        description:
          "Added options to auto-play sentence TTS and hide translations until tap in Context Sentence Practice.",
        link: {
          route: "/context-sentence-practice-config",
          label: "Open Context Practice",
        },
      },
    ],
  },
  {
    version: "1.2.17",
    date: "2026-03-02",
    changes: [
      {
        type: "improvement",
        title: "Smarter Search",
        description:
          "Search now uses fuzzy matching and improved ranking in the Search tab.",
      },
    ],
  },
  {
    version: "1.2.16",
    date: "2026-03-01",
    changes: [
      {
        type: "fix",
        title: "Reading Autoplay Audio Coverage",
        description:
          "Autoplay vocabulary audio now works consistently in Recent Lessons Review and extra study reading sessions.",
      },
      {
        type: "fix",
        title: "Separate Meaning/Reading Notes on Subject Tabs",
        description:
          "Kanji and vocabulary detail pages now show note cards by tab: Meaning tab shows meaning notes and Reading tab shows reading notes, each saved independently.",
      },
      {
        type: "fix",
        title: "Kanji/Vocabulary Lesson Note Cards",
        description:
          "Lessons now support editable study notes: Meaning tabs show a meaning note card and Reading tabs show a reading note card for kanji and vocabulary.",
      },
      {
        type: "fix",
        title: "Kanji Lesson Similar Card Placement",
        description:
          "In kanji lessons, the Visually Similar Kanji section now appears directly under Radicals and above Stroke Order.",
      },
      {
        type: "feature",
        title: "Anki Mode Scope Selector",
        description:
          "Added a review setting to choose where Anki card mode applies: Both, Meaning only, or Reading only.",
        link: {
          route: "/settings",
          params: { scrollTo: "reviews" },
          label: "Open Review Settings",
        },
      },
      {
        type: "feature",
        title: "Hide Context Translations",
        description:
          "Added a vocabulary context setting to blur English translations in details and lessons until you tap to reveal.",
        link: {
          route: "/settings",
          label: "Open Settings",
        },
      },
      {
        type: "feature",
        title: "Context Sentence Audio Speed Control",
        description:
          "Added optional per-sentence playback speed controls for vocabulary context audio, including regular and media context sentences.",
        link: {
          route: "/settings",
          label: "Open Settings",
        },
      },
    ],
  },
  {
    version: "1.2.15",
    date: "2026-02-27",
    changes: [
      {
        type: "fix",
        title: "Lesson Review Autoplay Audio",
        description:
          "When vocabulary autoplay audio is enabled, lesson review questions now play pronunciation audio after a correct answer.",
      },
    ],
  },
  {
    version: "1.2.14",
    date: "2026-02-26",
    changes: [
      {
        type: "feature",
        title: "Voice Review Answers (Beta)",
        description:
          "New beta setting to answer review questions with speech recognition. Includes reading-focused recognition hints, stop-and-submit/retry controls while recording, and delayed auto-submit so detected answers remain visible briefly before grading.",
        link: {
          route: "/settings",
          params: { scrollTo: "reviews" },
          label: "Open Review Settings",
        },
      },
    ],
  },
  {
    version: "1.2.13",
    date: "2026-02-24",
    changes: [
      {
        type: "feature",
        title: "Pause on Correct Answer",
        description:
          "Added a new review setting to pause after correct answers and show accepted answers before moving on.",
        link: {
          route: "/settings",
          params: { scrollTo: "reviews" },
          label: "Open Review Settings",
        },
      },
      {
        type: "fix",
        title: "Recent Mistakes Hidden During Vacation Mode",
        description:
          "The dashboard now hides Recent Mistakes while vacation mode is active.",
      },
    ],
  },
  {
    version: "1.2.12",
    date: "2026-02-23",
    changes: [
      {
        type: "feature",
        title: "Level-Up Time Remaining",
        description:
          "Added expected time remaining to level up in the Level tab.",
      },
    ],
  },
  {
    version: "1.2.11",
    date: "2026-02-22",
    changes: [
      {
        type: "fix",
        title: "Context Sentence Cloze Matching",
        description:
          "Fixed cloze blanking for vocabulary forms that differ from sentence text, including entries with leading/trailing 〜 and common verb/adjective conjugations like 受かる → 受かった.",
      },
      {
        type: "fix",
        title: "Redesigned Stop on Wrong Popup",
        description:
          "The stop on wrong popup now shows a specific button to mark as incorrect.",
      },
    ],
  },
  {
    version: "1.2.10",
    date: "2026-02-21",
    changes: [
      {
        type: "feature",
        title: "Context Sentences Extra Study",
        description:
          "Added a new Extra Study mode that shows a sentence with one missing vocabulary word plus translation, and lets you answer in multiple choice or writing mode using WaniKani context sentences.",
        link: {
          route: "/context-sentence-practice-config",
          label: "Try Context Sentences",
        },
      },
      {
        type: "improvement",
        title: "Persistent Extra Study Configs",
        description:
          "All Extra Study mode settings now persist between sessions, and each mode keeps its own independent configuration.",
      },
    ],
  },
  {
    version: "1.2.8",
    date: "2026-02-20",
    changes: [
      {
        type: "feature",
        title: "Listening Practice Answer Mode",
        description:
          "Listening Practice now supports two vocabulary answer modes: multiple choice or writing. Writing mode requires Japanese keyboard switching and checks for the exact vocabulary form.",
        link: {
          route: "/listening-practice-config",
          label: "Open Listening Practice",
        },
      },
      {
        type: "fix",
        title: "Radical Lesson Synonyms",
        description:
          "In lessons, radical subjects now let you add and manage user synonyms directly from the first tab.",
      },
    ],
  },
  {
    version: "1.2.7",
    date: "2026-02-19",
    changes: [
      {
        type: "fix",
        title: "Accepted Answers Show User Synonyms",
        description:
          'When "Accept user synonyms as answers" is enabled, paused review cards now include your custom synonyms in the accepted meaning list.',
        link: {
          route: "/settings",
          params: { scrollTo: "reviews" },
          label: "Open Review Settings",
        },
      },
      {
        type: "improvement",
        title: "Clearer Review Input Placeholders",
        description:
          'Review answer fields now show "Your Response" for meaning questions and "答え" for reading questions.',
      },
    ],
  },
  {
    version: "1.2.6",
    date: "2026-02-17",
    changes: [
      {
        type: "feature",
        title: "Kana to Kanji Extra Study",
        description:
          "Added a new Extra Study mode where you see kana prompts and answer with vocabulary containing kanji. Kana-only vocabulary is excluded from this mode.",
        link: {
          route: "/kana-kanji-config",
          label: "Try Kana to Kanji",
        },
      },
      {
        type: "feature",
        title: "Auto Switch to Japanese Keyboard",
        description:
          "New setting to automatically switch to a Japanese keyboard for reading input, useful for kanji-focused study modes.",
        link: {
          route: "/settings",
          params: { scrollTo: "reviews" },
          label: "Open Review Settings",
        },
      },
    ],
  },
  {
    version: "1.2.5",
    date: "2026-02-16",
    changes: [
      {
        type: "feature",
        title: "Apple Music Sync Setting",
        description:
          "Added a new music playback setting to sync songs with Apple Music, including Apple Music login/refresh support in Settings.",
        link: {
          route: "/settings",
          label: "Open Music Settings",
        },
      },
    ],
  },
  {
    version: "1.2.4",
    date: "2026-02-15",
    changes: [
      {
        type: "feature",
        title: "Speech Recognition in Translator",
        description:
          "The speech recognition experience has been refreshed and integrated into the new Translator page, replacing the previous standalone flow.",
        link: {
          route: "/translator",
          label: "Try Translator",
        },
      },
    ],
  },
  {
    version: "1.2.3",
    date: "2026-02-12",
    changes: [
      {
        type: "feature",
        title: "App Usage Streak + Freeze",
        description:
          "New dashboard streak widget tracks daily app usage, adds a 1-per-7-days streak freeze with reload countdown, and includes the updated streak card visuals.",
      },
      {
        type: "improvement",
        title: "Tap to Copy Subject Characters",
        description:
          'Tap radical, kanji, and vocabulary characters in detail pages and lesson flow to copy them instantly, with a subtle animated "Copied!" tooltip confirmation.',
      },
    ],
  },
  {
    version: "1.2.2",
    date: "2026-02-11",
    changes: [
      {
        type: "feature",
        title: "Jitai Font Pool Management",
        description:
          "Choose exactly which fonts are used for randomized review text, and manage them from a dedicated Jitai fonts screen.",
        link: {
          route: "/settings",
          params: { scrollTo: "reviews" },
          label: "Open Review Settings",
        },
      },
      {
        type: "feature",
        title: "Downloadable Jitai Fonts",
        description:
          "Install additional Jitai fonts on demand and keep them saved locally, so the app bundle stays smaller.",
        link: {
          route: "/settings",
          params: { scrollTo: "reviews" },
          label: "Manage Fonts",
        },
      },
      {
        type: "improvement",
        title: "Quick Font Toggle During Reviews",
        description:
          "When Jitai is enabled, use the new icon under Wrap Up to temporarily show the default font for the current question, then switch back without re-rolling.",
      },
      {
        type: "fix",
        title: "Anki Autoplay Trigger Timing",
        description:
          "In Anki mode with vocabulary autoplay enabled, audio now plays when you reveal the answer instead of waiting until you tap Correct.",
      },
      {
        type: "improvement",
        title: "SRS Search Filtering",
        description: "Search and custom selection filters now show SRS.",
      },
    ],
  },
  {
    version: "1.2.1",
    date: "2026-02-10",
    changes: [
      {
        type: "feature",
        title: "AniList Sync",
        description:
          "Sync your AniList watched anime to filter Immersion Kit sentences. Works alongside MyAnimeList sync with reliable ID-based matching.",
        link: {
          route: "/immersion-kit-settings",
          params: { showSection: "anilist" },
          label: "Try AniList Sync",
        },
      },
      {
        type: "feature",
        title: "Niai Similar Kanji",
        description:
          "Switch to the Niai community database for visually similar kanji. Often more comprehensive than WaniKani's built-in data, especially for kanji that don't have similar kanji in WaniKani.",
        link: {
          route: "/settings",
          params: { scrollTo: "kanji" },
          label: "Try in Settings",
        },
      },
    ],
  },
  {
    version: "1.2.0",
    date: "2026-02-09",
    changes: [
      {
        type: "feature",
        title: "Level Rewind",
        description:
          "Celebrate leveling up with an animated recap of your journey. See your time, accuracy, most missed items, star performers, and watch your radicals and kanji rain down.",
        link: {
          route: "/settings",
          params: { scrollTo: "levelRecap" },
          label: "View in Settings",
        },
      },
      {
        type: "feature",
        title: "Review Batch Size",
        description:
          "Limit how many reviews are loaded into each session. Choose a batch size from 5 to 100 to keep sessions manageable.",
        link: {
          route: "/settings",
          params: { scrollTo: "reviews" },
          label: "Enable in Settings",
        },
      },
      {
        type: "feature",
        title: "Listening Practice Auto-Play Toggle",
        description:
          "New setting to disable automatic audio playback between questions. Press play manually when you're ready.",
        link: {
          route: "/listening-practice-config",
          label: "Try Listening Practice",
        },
      },
      {
        type: "design",
        title: "Listening Practice Session Results",
        description:
          "Completely redesigned summary screen with detailed cards for each question — replay audio, see the anime screenshot, highlighted vocabulary in context, and your answers at a glance.",
      },
    ],
  },
  {
    version: "1.0.8",
    date: "2026-02-06",
    changes: [
      {
        type: "feature",
        title: "SRS Progression Indicator",
        description:
          "See your SRS level change in real-time when completing review items. Shows the new level and time until next review.",
      },
      {
        type: "improvement",
        title: "Smooth Lesson Navigation",
        description:
          "Swipe between lesson subjects with smooth transitions. When on the last tab, swiping continues to the next subject seamlessly.",
      },
      {
        type: "feature",
        title: "Single Page Lesson View",
        description:
          "New opt-in setting to display all lesson content in one scrollable page instead of tabs.",
        link: {
          route: "/settings",
          params: { scrollTo: "lessons" },
          label: "Enable in Settings",
        },
      },
    ],
  },
  {
    version: "1.0.7",
    date: "2026-02-05",
    changes: [
      {
        type: "feature",
        title: "Customizable Tab Bar",
        description:
          "Choose which tabs to show in your navigation bar. Show Items and Analytics as separate tabs, or keep them grouped in the Level tab.",
        link: {
          route: "/tab-settings",
          label: "Customize Tabs",
        },
      },
    ],
  },
  {
    version: "1.0.6",
    date: "2026-02-04",
    changes: [
      {
        type: "feature",
        title: "Follow System Appearance",
        description:
          "New theme option to automatically switch between light and dark mode based on your device settings.",
        link: {
          route: "/settings",
          label: "Try it in Settings",
        },
      },
      {
        type: "fix",
        title: "Lesson Quiz Repeating Questions",
        description:
          "Fixed a bug where questions would repeat indefinitely during lesson quizzes, even when answered correctly.",
      },
    ],
  },
  {
    version: "1.0.5",
    date: "2026-02-03",
    changes: [
      {
        type: "feature",
        title: "Stroke Strictness Setting",
        description:
          "Customize how strict stroke recognition is during writing practice.",
        link: {
          route: "/settings",
          params: { scrollTo: "kanji" },
          label: "Adjust in Settings",
        },
      },
      {
        type: "feature",
        title: "Back-to-Back Questions",
        description:
          "Skip the result screen and jump straight to the next question for faster review sessions.",
        link: {
          route: "/settings",
          params: { scrollTo: "reviews" },
          label: "Enable in Settings",
        },
      },
      {
        type: "feature",
        title: "Context in English→Japanese Quiz",
        description:
          "Now shows context sentences when practicing from English to Japanese.",
      },
      {
        type: "fix",
        title: "Cache Reliability",
        description:
          "Fixed issues that could cause cached data to become corrupted.",
      },
    ],
  },
  {
    version: "1.0.4",
    date: "2026-02-02",
    changes: [
      {
        type: "feature",
        title: "Katakana Madness",
        description:
          "Display on'yomi readings in katakana instead of hiragana for a more authentic experience.",
        link: {
          route: "/settings",
          params: { scrollTo: "reviews" },
          label: "Enable in Settings",
        },
      },
      {
        type: "feature",
        title: "Kanji Writing Practice",
        description:
          "Practice writing kanji with stroke order guidance and handwriting recognition.",
        link: {
          route: "/writing-practice-config",
          label: "Try Writing Practice",
        },
      },
    ],
  },
  {
    version: "1.0.3",
    date: "2026-01-31",
    changes: [
      {
        type: "feature",
        title: "User Synonyms",
        description:
          "Add your own synonyms to vocabulary items for more personalized learning.",
        link: {
          route: "/settings",
          params: { scrollTo: "reviews" },
          label: "Configure in Settings",
        },
      },
      {
        type: "fix",
        title: "Empty Review Card",
        description:
          "When there are no reviews left, show time till next review.",
      },
    ],
  },
  {
    version: "1.0.2",
    date: "2026-01-30",
    changes: [
      {
        type: "feature",
        title: "Recent Mistakes Widget",
        description:
          "New dashboard widget showing your recently missed items for quick review.",
      },
    ],
  },
  {
    version: "1.0.1",
    date: "2026-01-29",
    changes: [
      {
        type: "feature",
        title: "Customizable Lesson Batch Size",
        description:
          "Choose how many lessons to do at once to match your learning pace.",
        link: {
          route: "/settings",
          params: { scrollTo: "lessons" },
          label: "Adjust in Settings",
        },
      },
      {
        type: "feature",
        title: "Disable Auto-Progress on Wrong",
        description:
          "Option to manually advance after wrong answers for more thorough review.",
        link: {
          route: "/settings",
          params: { scrollTo: "reviews" },
          label: "Enable in Settings",
        },
      },
      {
        type: "design",
        title: "Improved Input UI",
        description:
          "Redesigned answer input based on user feedback for better usability.",
      },
    ],
  },
  {
    version: "1.0.0",
    date: "2026-01-28",
    changes: [
      {
        type: "feature",
        title: "Stroke Order Animation",
        description:
          "See animated stroke order for kanji to learn proper writing technique.",
      },
      {
        type: "fix",
        title: "Immersion Kit Anime Selection",
        description:
          "Fixed issues with selecting animes for context sentences.",
      },
      {
        type: "fix",
        title: "Cache Improvements",
        description: "Improved data caching for better offline experience.",
      },
    ],
  },
];
