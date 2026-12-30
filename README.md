# Kakehashi

Kakehashi is an unofficial mobile companion app for
[WaniKani](https://www.wanikani.com), the kanji learning platform. It provides a
native iOS and Android experience for reviews, lessons, progress tracking, study
tools, listening practice, song and lyrics helpers, OCR/text utilities, and home
screen widgets.

Kakehashi is free and community-built. It requires a WaniKani account and is not
affiliated with WaniKani or Tofugu LLC.

## Offline study and widgets

When cached assignments are available, review sessions open without waiting for
a network check. Completed reviews are saved on the device before the next
question appears, and queued results sync with WaniKani when a connection is
available. Background refresh keeps the selected review batch stable, replacing
only unstarted reviews that are no longer due. Requests that reach an
unresponsive connection time out instead of holding the app indefinitely.

On iOS, widget refresh uses two background tasks. Expo's processing task runs
the JavaScript sync, but iOS only runs processing tasks occasionally, usually
while the device is idle. A native app refresh task
(`com.kakehashi.reviewdata.refresh`, registered in `AppDelegate.swift`) runs
more often and calls the native WaniKani fetch, so widgets pick up reviews
completed on the web or another device. Keep both `fetch` and `processing` in
`UIBackgroundModes`, and keep both `com.expo.modules.backgroundtask.processing`
and `com.kakehashi.reviewdata.refresh` in `BGTaskSchedulerPermittedIdentifiers`
in both `app.json` and the checked-in native `Info.plist` when regenerating the
iOS project.

Every root view in the iOS widget layout must declare a widget container
background. Without one, iOS draws the widget blank.

## Vocabulary review exclusions

The Android/iOS app recognizes vocabulary marked with `#tsurukameExclude` in
WaniKani meaning notes, including exclusions made in Tsurukame or Takashika.
**Settings → Review Settings → Honor Vocabulary Exclusions** is enabled by default;
turn it off to review marked items without deleting the markers.

Existing exclusions must have synced to WaniKani before another app can import them.

Exclusions apply when starting a formal WaniKani review session (including mixed
sessions), and to unstarted items during live queue reconciliation. They do not
change SRS stages, lessons, extra study, or WaniKani's own review queue. Dashboard
review counts, learning-page counts and forecasts honor the same preference.
The first import needs a connection; a complete cached note collection supports
offline filtering afterward. If exclusions cannot be loaded on first use, reviews
report a load error instead of silently including marked items.

This change covers the shared mobile app. The separate `web/` application,
Apple Watch reviewer, and native background notification/widget fetchers are not
changed; their independently fetched counts can still include excluded items.

## Saved news

Tap the bookmark on a news card or in the article reader, then find it in **Saved
articles** below **Other News**, or turn on **Saved only** in the top filter menu. Easy and Standard stories keep their available article
text separately from the rotating news cache. Bookmarks stay on the current
device or browser and do not sync between the mobile and web apps. Images and
audio still need a connection unless already cached; clearing app or browser
data removes saved articles.

<p>
  <a href="https://apps.apple.com/app/kakehashi-wanikani-companion/id6757765444">
    <img src="https://developer.apple.com/assets/elements/badges/download-on-the-app-store.svg" alt="Download on the App Store" height="48" />
  </a>
  <a href="https://play.google.com/store/apps/details?id=com.portego00.kakehashi">
    <img src="https://upload.wikimedia.org/wikipedia/commons/7/78/Google_Play_Store_badge_EN.svg" alt="Get it on Google Play" height="48" />
  </a>
</p>

## Building Kakehashi

If this is your first time working with React Native or Expo, start with Expo's
[Set up your environment](https://docs.expo.dev/get-started/set-up-your-environment/?platform=ios&device=simulated&mode=development-build)
guide. Kakehashi uses native iOS and Android projects, so make sure your
simulator or emulator, Xcode/Android Studio, and local tooling are ready before
continuing.

Install dependencies:

```bash
npm install
```

Install iOS pods:

```bash
cd ios
pod install
cd ..
```

Run the app on a simulator or emulator:

```bash
npm run ios
npm run android
```

Run on a connected device:

```bash
npx expo run:ios --device
npx expo run:android --device
```

Run common checks:

```bash
npm run lint
npm test
```

## Sort levels when picking lessons

In **Choose Lessons** on mobile, tap **•••** beside the search bar and choose
**Highest level first** or **Lowest level first**. On the web, use
**Level order** in **Pick lessons**.

The picker remembers your choice on that device. Switching the order keeps
your selections and leaves your automatic **Lesson Order** settings unchanged.

## Match WaniKani's Lessons

In **Settings → Lessons → Lesson Order**, choose **Match WaniKani's Lessons**
on mobile or web. Kakehashi uses the [published Today's Lessons examples](https://community.wanikani.com/t/today%E2%80%99s-lessons-lesson-picker/64740/223)
to approximate WaniKani's mix of radicals, kanji and vocabulary. The exact
order within a batch can differ. Kana-only words share the vocabulary order
unless you hide them.

The app plans the mix using your remaining daily allowance. With no daily
limit, it plans three batches at a time and you can keep going. **Next batch**
continues that plan. For the closest match, use the same batch size and daily
limit as on WaniKani.

This order ignores type grouping, interleaving, batch minimums and critical
item priority for lessons. Your saved preferences still apply when you switch
back to another order. Critical item priority still applies to reviews.

## Require typing before burn

Turn on **Require typing before burn** in Review Settings on mobile or Reviews
on the web. If you use Anki cards, look under **Anki Advanced Settings** on iOS,
**Anki Settings & Export** on Android, or **Anki mode** on the web.

The setting is off by default. When enabled, Enlightened items in WaniKani
reviews require a typed meaning and, when applicable, a separate typed reading.
This also applies to the WaniKani portion of mixed reviews. Other stages,
lessons, and Extra Study keep your usual answer mode.

## Kanji composition in Anki reviews

Enable **Settings → Anki Advanced Settings → Show Kanji Composition** to see a
vocabulary word's component kanji and their primary meanings alongside its
revealed answer in compact cards. Tap a card to open that kanji's details;
returning keeps the review answer revealed. On Android, the settings entry is
**Anki Settings & Export**.
The option is off by default and works with grouped, meaning, and reading Anki
cards. Components appear in word order, using the saved subject catalog for
offline review; unavailable components are omitted.

## Subject list word frequency

When creating or editing a mobile Subject List, open **Browse → Filters → Word
Frequency** and enter a maximum rank. The list editor uses the same frequency
filter as Custom Review, including kana vocabulary. **Select Filtered** adds all
confirmed matches, including those beyond the displayed results. Cached ranks
work offline; remaining words can be checked with Jiten and retried if interrupted.

## Custom Review dates

In **Custom Review → Filters → Date**, choose **Lesson completed** or **Unlocked**,
then pick a **Start** and **End** date. Both options default to the last 7 days.
Dates include both selected days in your local time. Select individual subjects or **Select Filtered**, then use the study
button to review them or **Add to Lists** to save them to Subject Lists. Recent
Lessons keeps its existing shortcut behavior.

## Review character size

Use **Settings → Review Settings → Review Character Size** on mobile, or
**Settings → Reviews → Review character size** on the web, to shrink review
prompts down to 30% in 10% steps. The default is 100%; answer fields and other
app text keep their own sizes. On the web, you can also change **Question text
size** from the review session's settings button, including on a phone with the
keyboard open.

On mobile, **SRS progression display → Full** keeps the prompt centered when
there is room for the progression card below it. On short screens or with a
tall keyboard, the card can shrink to keep the prompt and answer visible.

## Multiple choice controls

Turn **Multiple choice** on or off in Settings. Anki questions keep their
selected answer mode.

Choose **I don't know** to reveal the answer and count a mistake. Correct
multiple-choice answers follow **Stop on correct**: with it off, reviews advance
automatically; with it on, use **Mark Wrong** on mobile or **Mark Incorrect** on
the web to correct an accidentally correct selection before continuing.

## Review keyboard shortcuts

In the native app, including on a Mac with a keyboard, press **D** to open
subject details from an Anki review, then press **D** again to return to the
revealed review. If you customize the details shortcut, that key also returns
to the review. The shortcut pauses while editing a note or using another dialog.

On the web, press **D** after revealing an answer to open or close subject
details, including while a details button, tab, or link has keyboard focus.
Closing details returns focus to the review so you can continue grading from
the keyboard. This also works with a custom details key set in **Custom study
keys**. Typing in notes and other editable fields keeps its normal behavior.

## Learning pages

Use **Settings → Appearance → Advanced settings → Learning Pages** to add filtered
versions of Home, such as one page for radicals and kanji and another for vocabulary. Pages
filter by item type, level range, JLPT level, SRS stage and critical items. A
switcher at the top of Home moves between **All** and your pages; each page's
counts, forecast, lessons and reviews include only matching items. Without any
pages, Home is unchanged.

## Connecting Spotify

The mobile app includes a personal Spotify setup guide in **Settings → Music
Playback → Spotify connection**. See the [Spotify setup guide](docs/spotify-personal-setup.md)
for Premium requirements, developer app settings, and the Client ID setup.
Song search uses the app’s catalog credentials independently of account linking.
Music discovery works over Wi-Fi or mobile data. Empty categories show that no
songs were found; failed requests offer **Try again** for that category.

## Contributing

Contributions are welcome. Please read [CONTRIBUTING.md](CONTRIBUTING.md)
before opening an issue or pull request.
