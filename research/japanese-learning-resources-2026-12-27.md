# Japanese learning resources for Kakehashi

27 December 2026 · Mobile and web · Research against checkout `59a91a47`

**Build a five-word warm-up for an episode the learner picks.** Jiten supplies the episode vocabulary, Kakehashi can choose words from the learner's own reviews, and NINJAL supplies examples of how verbs work with particles. Offer Nadeshiko when someone wants to hear a grammar pattern in a scene. All three can start with **$0 in provider fees**.

There is a concrete reason to add another source of scenes. *SPY × FAMILY* was absent from the [ImmersionKit index](https://apiv2.immersionkit.com/index_meta) I checked. [Nadeshiko lists 3,892 sentences across its first 12 episodes](https://nadeshiko.co/en/media/spy-family). [Jiten's first episode](https://api.jiten.moe/api/media-deck/8767/vocabulary?limit=100&sortBy=deckFreq) gave 42 matches to the WaniKani catalog in its first 100 entries. Eight were also in NINJAL's particle data. A learner could practise 出る before watching, see how it takes を when leaving a place, then listen for it. No episode video needs to be hosted.

## Tier list

I ranked the **specific use** in the table for a free app. S is ready for a small pilot, A is worth building with a named constraint, B is for an interested subset or a test, and C is a poor use of engineering time or money today. The order weighs unique learner benefit, actual overlap, permission to deliver the feature, setup friction, reliability and recurring expense. Free means no identified provider fee for that use. Engineering, editorial work, storage and traffic still cost money.

| Tier | Resource | What the learner gets | Access and decision |
| --- | --- | --- | --- |
| **S** | [Jiten media decks and ranks](#jiten) | Study words from the next episode and filter lists by anime frequency | Free public reads and downloadable lists. First build. |
| **S** | [Nadeshiko 3.1](#nadeshiko) | Hear a grammar point in anime, drama, YouTube or audiobooks, even when the verb is contracted | Free link first. Optional personal read key for in-app search. |
| **S** | [NINJAL Basic Verbs and Case Particles](#ninjal) | Understand why a verb takes が, を or に and practise it offline | Free CC BY 4.0 data. Start with a human-reviewed set. |
| **A** | [Tatoeba](#tatoeba) | More short bilingual examples for words without good context, especially private decks | Free versioned API and weekly files. Use text first. |
| **A** | [Kanji alive](#kanji-alive) | Hear native speakers pronounce related compounds from a kanji page | Free attributed files. Check each reading and recording. |
| **A** | [Kanji Database](#kanji-database) | Learn sound families and distinguish same-sounding words in context | Free attributed, share-alike tables. Verify readings. |
| **A** | [JMdict, JMnedict and Shirabe](#offline-lookup) | Look up unfamiliar words and names in a book or manga without a personal JPDB key | Free offline option. Test device storage and language quality. |
| **A** | [Personal library search and Mokuro](#personal-library) | Find a review word in a previously read book or subtitle and jump back to it | No provider or key. Build locally. |
| **A** | [ImmersionKit drama and games](#existing-media) | Broader listening with the service already connected | No new vendor. Confirm media scope and test playback. |
| **A** | [Tadoku and Irodori](#reading-and-listening) | Beginner reading with audio and everyday listening tasks | Free outbound links. Keep the materials on the provider's site. |
| **B** | [Aozora Bunko, Japan Foundation and specialist references](#reading-and-listening) | Literature, character speech, collocations and conjugated pitch | Free discovery or selected licensed files. Audience and rights vary. |
| **B** | [OpenJLPT, Kamiya Codec, Lindera and ML Kit](#other-tools) | Extra grammar references, conjugation drills, local parsing or handwritten search | Evaluate separately. They overlap different parts of the app. |
| **B** | [YouGlish and Kanji Study](#existing-media) | More everyday video and Android writing shortcuts | Link out. YouGlish mobile embedding needs permission. |
| **B** | [Azure Pronunciation Assessment and Forvo](#paid-options) | Feedback while shadowing or a second speaker for rare words | Pilot only if a real gap remains. Azure is my first paid test. |
| **C** | [Paid OCR, premium content and account bridges](#paid-options) | Potentially stronger OCR, explanations or cross-app convenience | Hold until accuracy, partner rights or subscriber demand justify it. |
| **C** | [Duplicate lookups and caption extraction](#low-priority) | Little incremental value or no supported access to the desired material | Skip for now. |

## What changes the ranking for this app

- The [mobile](../src/services/immersionKitService.ts) and [web](../web/src/features/study/immersion-kit.ts) code already uses ImmersionKit. [AniList](../src/services/aniListService.ts) and [MyAnimeList](../src/services/myAnimeListService.ts) already retain series IDs. Both include titles in progress, so a series match cannot establish which episodes a learner has seen.
- The [mobile frequency service](../src/services/vocabularyFrequencyService.ts) and [web route](../web/src/app/api/study/vocabulary-frequency/route.ts) already look up individual Jiten ranks. [Vocabulary details](../src/components/VocabularyDetails.tsx) already show usage patterns and matching readings. [Extra Study](../src/utils/similarKanjiQuiz.ts) already drills visually similar kanji.
- The [reader](../web/src/features/content/annotation.ts) has JPDB and WaniKani paths. [JPDB on mobile](../src/utils/jpdbApi.ts) uses the learner's own key. The app already has [pitch accents](../src/utils/pitchAccent.ts), [local web OCR and speech](../THIRD_PARTY_NOTICES.md), [native speech synthesis](../src/utils/azureSpeech.ts) and [freehand stroke checks](../src/components/KanjiFreehandQuiz.tsx).
- All 565 [built-in custom words](../research/custom-vocabulary-context-sentence-research.md) already have at least two original bilingual examples. [Private decks](../docs/personal-vocabulary.md) are a stronger target for missing examples. [Anki export](../docs/anki-export.md) currently sends sentence text and translation. Treat each new source's export rights separately. Code in this checkout can be gated or undeployed.

## Jiten

**Start with the episode selector and a five-word list.** Resolve one chosen series, verify the season against its AniList or MAL ID when available, and ask for an episode. Rank eligible words by occurrences, recent mistakes and review stage. Offer a separate way to explore unfamiliar words. Keep the review schedule unchanged. Never guess episode progress from the series status.

### A small live test

I requested the first 100 vocabulary rows ordered by episode frequency from three episode-one decks, including particles and names. I stripped Jiten's inline reading marks to recover the spelling, reconstructed the kana reading from those marks and remaining kana, and required the exact spelling and one listed reading in the [6,797 visible WaniKani vocabulary subjects](../research/data/wanikani-vocabulary-exclusions.snapshot.json). The final column also requires an exact headword and reading in the [NINJAL particle list](https://repository.ninjal.ac.jp/record/2000644/files/headwords.txt).

| Episode one | Jiten unique entries in episode | Matched in first 100 | Of those, WK levels 1–10 | Also in particle data, all levels |
| --- | ---: | ---: | ---: | ---: |
| [Polar Bear Café](https://api.jiten.moe/api/media-deck/10383/vocabulary?limit=100&sortBy=deckFreq) | 458 | 36 | 20 | 8 |
| [SPY × FAMILY](https://api.jiten.moe/api/media-deck/8767/vocabulary?limit=100&sortBy=deckFreq) | 922 | 42 | 29 | 8 |
| [Frieren](https://api.jiten.moe/api/media-deck/40964/vocabulary?limit=100&sortBy=deckFreq) | 550 | 32 | 23 | 9 |

The numbers measure candidates for study. They say nothing about the percentage of dialogue an individual understands. Only a selected sample of three episodes was tested. For *Frieren*, 魔法 appeared seven times and 見える five times. The [series response](https://api.jiten.moe/api/media-deck/40963/detail) returned both tracker links and 28 child items, with 25 in the first page. [Polar Bear Café](https://api.jiten.moe/api/media-deck/10382/detail) and [SPY × FAMILY](https://api.jiten.moe/api/media-deck/8766/detail) also included both IDs.

### A cheaper improvement to existing filters

Jiten explicitly publishes [global and per-medium CSVs](https://jiten.moe/guides/yomitan-frequency-dictionaries). I joined the [global](https://api.jiten.moe/api/frequency-list/download?downloadType=csv) and [anime](https://api.jiten.moe/api/frequency-list/download?downloadType=csv&mediaType=1) files to the same snapshot by literal Word + Form against spelling + any reading. I kept exactly one matching row per subject for the size test.

| File | One match | Multiple rows | No match | Gzip size of ID → rank only |
| --- | ---: | ---: | ---: | ---: |
| Global | 6,241 | 292 | 264 | 30,828 bytes |
| Anime | 6,277 | 152 | 368 | 30,869 bytes |

**Anime frequency changes which words get studied.** Among 6,140 subjects with a single match in both files, 99 entered the top 5,000 when switching to anime and 264 left it. 頑張れ moved from 5,762 to 2,396 and 妖怪 from 8,481 to 4,728. Keep global as the default. Add an anime option in Subject Lists and Custom Review. Refresh a versioned file periodically and retain live resolution for ambiguous, missing or newer subjects. The measured JSON omits licenses, indexes and source IDs. The CSV lacks the word ID and reading index expected by the current cache, so use a separate rank-only lookup.

### Access and limits

The [API guide](https://jiten.moe/guides/using-the-api) documents anonymous media browsing, detail, vocabulary and frequency downloads. Anonymous limits include 120 standard and 20 heavy requests per minute, 10 downloads per minute, and 50 distinct decks per UTC day for vocabulary, kanji and deck downloads. Unknown IDs can return an empty HTTP 200. Honor 429 and Retry-After. Avoid taking an account key for this feature because it grants broad write access.

The test request for series detail with the web app's origin returned 200 without an allow-origin header. Test in a browser before relying on direct calls. For web, evaluate a narrow, rate-limited endpoint and verify shared quota treatment with Jiten before a large rollout. The [usage policy](https://jiten.moe/guides/api-and-scraping) welcomes complementary tools, prohibits systematic collection and paid API relays, and gives no stability guarantee. [CC BY-SA 4.0](https://jiten.moe/guides/deck-licensing) covers decks, ranks and derived statistics. It excludes example sentences and media text. Credit Jiten and publish adapted data under the same license. Keep learner assignments and watch history local to the matching step.

## Nadeshiko

**Best new source for people who like ImmersionKit.** The [16 December release](https://nadeshiko.co/en/blog/nadeshiko-v3-1-0) added about 500 grammar patterns. A learner can look for ながら attached specifically to 食べる, or find contractions of てしまう attached to 忘れる. The [public two-pattern search](https://nadeshiko.co/en/search?grammar=nagara,tai) returned episode and time links, with machine translations explicitly flagged in some results. Carry those flags into the UI. The [catalog](https://nadeshiko.co/en) includes live action, YouTube and audiobooks alongside anime.

- **First version** — Link from a few manually matched Bunpro grammar points and from vocabulary Context. The [current Bunpro media component](../src/components/bunpro/BunproContext.tsx) serves vocabulary. Put grammar actions on the [grammar detail surface](../src/components/bunpro/bunpro-native-details.tsx) too. Check titles and ambiguous patterns by hand. A selection of examples in the external service gives a useful feature without key setup.
- **Optional in-app search** — The [30 November terms](https://nadeshiko.co/en/terms-and-conditions) expressly allow qualifying personal educational integrations. Each learner creates and can revoke a read-only `READ_MEDIA` key. Send requests directly from the client. Never pool keys, send them to Kakehashi servers, use the [ImmersionKit proxy](../web/src/app/api/study/immersion/route.ts), index the corpus or keep results beyond the session. Credit Nadeshiko and link its terms and [DMCA policy](https://nadeshiko.co/dmca). Disable saving, automatic downloads, shared notes and Kakehashi exports for those results. Users can use Nadeshiko's own tools there.
- **Safety and relevance** — Explicitly request `SAFE` and check returned ratings. Without a filter the API includes explicit material. Use episode restrictions for spoilers. The schema exposes nullable tracker IDs and separate provider media IDs. Match on confirmed IDs and ask the learner to choose if a translated title is ambiguous.
- **Quota** — The [API reference](https://nadeshiko.co/docs/api/index.html) specifies 150 requests/minute per key and a 10,000/month free allowance. Handle monthly and burst 429s differently. Its SearchFilters schema allows one pattern, with membership or a limited trial for combinations and exclusions. The [website lists five free grammar searches daily](https://nadeshiko.co/en/plus). Keep these limits separate. A 403 for a paid filter should lead back to a single pattern.

For a first technical test, send this body to `POST https://api.nadeshiko.co/v1/search` from the user's client. The schema supports each field. An unauthenticated browser preflight for the Kakehashi origin returned 204 and allowed Authorization and Content-Type. I did not use a key or verify authenticated playback.

```json
{
  "filters": {
    "grammar": ["nagara"],
    "grammarWords": { "nagara": "食べる" },
    "contentRating": ["SAFE"]
  },
  "sort": { "mode": "DIFFICULTY_ASC" },
  "take": 5
}
```

## NINJAL

**Best new offline teaching material.** The [Basic Verb Bank](https://www2.ninjal.ac.jp/basicverbbank/about.html) identifies two separate downloadable databases. Both database readmes specify **CC BY 4.0**. The verb files give senses, examples, difficulty and furigana markup. The particle files add grammatical patterns, roles and text ranges. Preserve editor credits, version, DOI, license link and changes in the data pack.

| Release | XML files | Example records | WaniKani vocabulary matched | Example records in matching files |
| --- | ---: | ---: | ---: | ---: |
| [Basic verbs, February](https://doi.org/10.15084/0002000614) · [readme and license](https://repository.ninjal.ac.jp/record/2000614/files/readme.txt) | 800 | 9,713 | 609 | 7,723 |
| [Case particles, April](https://doi.org/10.15084/0002000644) · [readme and license](https://repository.ninjal.ac.jp/record/2000644/files/readme.txt) | 754 | 9,257 | 587 | 7,426 |

I parsed the [verb XML archive](https://repository.ninjal.ac.jp/record/2000614/files/nihongo_kihon_doushi_database_202602.zip) and the [particle XML archive](https://repository.ninjal.ac.jp/record/2000644/files/nihongo_kakujoshi_database_20260430.zip), split spelling variants on ・ and matched the filename reading plus spelling exactly. One entry can group multiple spellings and senses. The two datasets overlap heavily. Do not sum the counts or assign every example in a file to every spelling.

For the matched particle files I compared annotated text against the indicated sentence span after removing ASCII spaces inside the annotation. **8,567 of 8,609** nonempty case spans matched. Of those, **6,281** were in sentences of at most 30 characters and ended in the expected が, を, に, で, と, へ or から. These are candidate spans, sometimes several per example. Reject mismatches and review for alternative valid particles.

A first exercise could contrast **授業が始まる** with **授業を始める**. Explain who starts the class and what begins. Another could distinguish 会う, 合う and 遭う. Use Japanese explanations with optional furigana and original reviewed translations. The [current cloze service](../src/services/contextSentencePracticeService.ts) discards examples missing an English translation. Start with a separate practice card in Patterns of Use, so this material stays out of graded reviews until it has been checked.

## Tatoeba

Use it when the learner wants **another bilingual example**. A [live 学校 query](https://api.tatoeba.org/v1/sentences?lang=jpn&q=%E5%AD%A6%E6%A0%A1&trans:lang=eng&trans:is_direct=yes&is_unapproved=no&sort=relevance&limit=3) worked without a key and included IDs, owners and licenses for both sides. The [v1 guide](https://en.wiki.tatoeba.org/articles/show/api-migration-v1) explains how to require direct translations and filter native speakers. Check approval, meaning, register and naturalness on both sides. Carry the IDs, authors and licenses through any save or export. Follow the [text attribution guidance](https://en.wiki.tatoeba.org/articles/show/faq).

I intersected the [26 December Japanese sentence and direct English link files](https://downloads.tatoeba.org/exports/per_language/jpn/) with the [Japanese word index](https://downloads.tatoeba.org/exports/jpn_indices.tar.bz2). There were 232,922 Japanese sentence IDs with an English link. I stripped the reading, sense and inflection annotations from index tokens, then required both an exact indexed headword and its written form in the Japanese sentence. I counted distinct Japanese sentence IDs at most 30 characters long.

| Candidate coverage | At least one short example | At least three |
| --- | ---: | ---: |
| 6,797 visible WaniKani words | 4,984 | 3,616 |
| [565 Kakehashi custom words](../web/src/features/custom-srs/catalog.generated.json) | 472 | 367 |

This deliberately misses many inflections. It does not resolve homographs or prove that a translation is suitable. The [download rules](https://tatoeba.org/en/downloads) distinguish text, generally CC BY 2.0 FR, from recordings. Of **6,420 Japanese audio rows**, 5,111 had blank license fields and cannot be reused externally, 1,282 said CC BY-NC 4.0, and only 27 said CC BY 4.0. Use a labeled local voice for licensed text if needed. Do not promise a library of reusable native recordings.

## Kanji alive

The [Kanji alive team's data and media](https://github.com/kanjialive/kanji-data-media) include native compound pronunciations, hand-drawn stroke animations and radical history graphics. The collection is CC BY 4.0 with separate font licenses. Textbook mappings and mnemonic hints are excluded. The [hosted API](https://app.kanjialive.com/api/docs) needs a RapidAPI account. The downloadable files avoid that dependency.

I matched its [example CSV](https://github.com/kanjialive/kanji-data-media/blob/e1e24d39fc43e839948a8c7e99743b0994dedad5/language-data/ka_data.csv) literally against spelling and reading. All **1,235 kanji** were in the [2,101-character snapshot](../research/data/wanikani-kanji-levels.snapshot.json). **2,836 WaniKani words and 122 of 565 custom words** matched examples. These counts establish metadata overlap. Map the romanized prefix and example order to [audio filenames](https://github.com/kanjialive/kanji-data-media/tree/master/examples-audio), then check recording, accent and sense before release. One sample MP3 URL answered a header request. No audio was downloaded or evaluated.

The best use is a small **Hear this reading in other words** section. [Tofugu's older WaniKani recordings](https://github.com/tofugu/japanese-vocabulary-pronunciation-audio) are also available under CC BY-SA 4.0 with Tofugu and WaniKani attribution. The [archive filenames](https://api.github.com/repos/tofugu/japanese-vocabulary-pronunciation-audio/git/trees/9725e0e7d628ab616e8b14e126d3daa33eba8d36?recursive=1) matched 6,301 visible WaniKani words but **zero** custom words by exact spelling and reading. Keep this as an alternate voice option at most.

## Kanji Database

The [November revision](https://github.com/uball/kanji-db-data/tree/a0ca332b153a7538d1f8fd93d515dea4088e87f6/data) has useful tables beyond visual similarity. Keep the [upstream credits](https://github.com/uball/kanji-db-data/blob/main/ATTRIBUTION.md) and CC BY-SA 4.0 terms with any adapted data.

- **Sound families.** Grouping the phonetic table by component and reading, then requiring at least two catalog kanji, left **143 groups covering 387 distinct kanji**. For example, 町, 庁 and 頂 share 丁 and the reading ちょう. Show familiar examples first. Check each reading against taught words. This is a memory aid, with exceptions, and does not establish historical derivation.
- **Same sound, different use.** Exact spelling and reading matches left **213 homophone groups** and **157 kun-reading groups** with at least two WaniKani words. The tables overlap. Pair an approved example with choices such as 厚い, 暑い and 熱い, then explain the distinction. [Vocabulary details](../src/components/VocabularyDetails.tsx) already find words with matching readings. The new value is a contextual question and explanation.

## Offline lookup

**Start with a tap on a selected word in a book or manga.** Keep the learner's text on the device. Offer dictionary choices for private words and let the learner pick the sense. Add automatic segmentation only after the lookup path works well.

| Option | Evidence and trade-off |
| --- | --- |
| [JMdict](https://www.edrdg.org/jmdict/j_jmdict.html) with a separate names pack from JMnedict | The [27 December English file](https://www.edrdg.org/pub/Nihongo/JMdict_e.gz) gave one candidate entry for 6,451 WaniKani subjects, multiple for 90 and none for 256. For custom words the split was 528, 37 and 0. I counted distinct entry IDs across listed readings, applied [reading restrictions](https://www.edrdg.org/jmdict/jmdict_dtd_h.html) and allowed a literal kana reading as the headword. Sense and usage restrictions still matter. Reuse the [existing custom catalog ID checks](../web/src/features/custom-srs/catalog-jmdict-integrity.test.ts). |
| [Shirabe dictionary pack](https://shirabe.org/api/v1/dictionary-packs/current) | The public manifest for 21 December, revision `519273dd2d845fd2`, listed 51,666,174 compressed bytes, 962,458 term records including names, 13,108 kanji and **zero sentences**. English and Spanish are listed, with AI-assisted Spanish adaptations. This is an optional download to test against a smaller JMdict build. Measure installation size, memory and cold lookup on a mid-range phone. I inspected the manifest only. |
| [Shirabe API](https://shirabe.org/docs) | The [API schema](https://shirabe.org/openapi.yaml) includes word identification, parsing and consent-based study access. Start with dictionary reads only. Third-party OAuth registration is by request, with request and character budgets. Public operations share 30 requests/minute/IP. [Terms](https://shirabe.org/en/terms) defer to the underlying data licenses. Verify pack delivery and audio rights separately. |
| [Jiten short-text parse](https://jiten.moe/guides/using-the-api) | A [keyless test of 食べちゃった](https://api.jiten.moe/api/vocabulary/parse?text=%E9%A3%9F%E3%81%B9%E3%81%A1%E3%82%83%E3%81%A3%E3%81%9F) returned a word ID, reading index and conjugation chain. Consider a user-triggered explanation of one form. It requires a network request, exposes the text in a URL and can [misparse](https://community.jiten.moe/t/megathread-misparses-reports/29). Avoid automatically forwarding private reading material. |

[EDRDG's terms](https://www.edrdg.org/edrdg/licence.html) cover commercial use under CC BY-SA 4.0 with specific attribution, documentation and screen requirements. Keep adapted dictionary data separately licensed. Preserve the additional notices for any Shirabe sources. Keep dictionary suggestions out of accepted review answers until deliberately approved.

## Personal library

[Aobana](https://github.com/Wyzmic/Aobana) demonstrates local search across subtitles, ebooks, OCR and timed audio. [Mokuro](https://github.com/kha-white/mokuro) produces a companion file with OCR text and positions. Both projects publish GPL-3.0 code. Use these as workflow and format references. Independently implement import of the learner's files and avoid bundling either codebase without reviewing license compatibility.

A practical first version indexes existing [subtitle cues](../web/src/features/content/video.tsx) and [ebook locations](../src/services/epubLibraryService.ts) on the device. From a missed word, show **Where you saw it** and jump to a cue with the [saved timing adjustment](../shared/subtitleTiming.ts) or a book location. Add [manga](../web/src/features/content/manga.tsx) later. Imported Mokuro results could save users from cropping the same page again. Remove the index when the source is removed, keep it account-scoped, and exclude third-party search responses and protected streams.

## Existing media

- **ImmersionKit** — The [live index](https://apiv2.immersionkit.com/index_meta) matched all 97 [bundled IDs](../shared/immersion-kit-decks.json), spanning 80 anime, 14 dramas and 3 games. A [single 学校 search](https://apiv2.immersionkit.com/search?q=%E5%AD%A6%E6%A0%A1&exact_match=true&limit=1&offset=0) returned 302 anime, 57 drama and 8 game rows despite the requested limit of one. Drama rows had image and sound fields. Game rows had sound only. [Native listening](../src/services/listeningPracticeService.ts) specifies anime and the [web builder](../web/src/features/study/immersion-kit.ts) discards other categories. Test a drama opt-in and audio-only game cards, keeping anime watch filters separate. The [drama](https://apiv2.immersionkit.com/search?q=%E5%AD%A6%E6%A0%A1&exact_match=true&limit=1&offset=0&category=drama) and [game](https://apiv2.immersionkit.com/search?q=%E5%AD%A6%E6%A0%A1&exact_match=true&limit=1&offset=0&category=games) filters returned HTTP 200 on direct retest with 57 and 8 rows respectively, after earlier 403s. Verify playback and usage rights, and handle unavailable clips. The [public documentation](https://docs.immersionkit.com/public%20api/search/) describes an older route. A responding endpoint does not settle permission to store or redistribute clips.
- **YouGlish** — The [October review](./additional-app-integration-provider-research-2026-10-23.md) recommended external lookup. This checkout now contains a [restricted player](../docs/youglish-context.md). The [current developer policy](https://youglish.com/api/doc/js-api) still requires explicit permission for mobile embedding and commercial use. Keep the gate until that is settled. A learner-initiated [Japanese lookup](https://youglish.com/pronounce/%E5%AE%B6%E6%97%8F/japanese) is the inexpensive version.
- **Kanji Study** — The [developer changelog](https://kanjistudyapp.com/changelog.html) documents Android info, search and drawing links. An installed-app shortcut is reasonable. Test the current version and preserve the built-in writing path. No progress exchange was established.

## Reading and listening

| Resource | First useful version | Constraint |
| --- | --- | --- |
| [NPO多言語多読 free books](https://tadoku.org/japanese/en/free-books-en/) | Give beginners a first illustrated story with audio, such as [すみません](https://tadoku.org/japanese/book/5509/). Open it on the provider's site and let the learner mark it finished. | The [guide](https://tadoku.org/japanese/en/free-books-en/note-en/) welcomes credited links and specifies CC BY-NC-ND 4.0. Avoid adapting books into quizzes or annotated copies. |
| [Japan Foundation Irodori](https://www.irodori.jpf.go.jp/en/about.html) | Link a topic such as shopping to a [lesson with audio](https://www.irodori.jpf.go.jp/en/elementary01/pdf.html). Useful for learners who want everyday speech alongside anime. | [Site terms](https://www.irodori.jpf.go.jp/en/privacy.html) restrict reproduction and commercial uses. Keep audio and worksheets there. |
| [Aozora Bunko](https://www.aozora.gr.jp/) | Offer a short shelf of literature, ranked by unfamiliar words. I found 10,480 distinct work IDs with modern characters and kana, a no-copyright flag and an HTML link in the [extended CSV](https://www.aozora.gr.jp/index_pages/list_person_all_extended_utf8.zip). The retrieved file's newest publication date was 20 August 2026. | [Catalog metadata is CC BY 4.0](https://www.aozora.gr.jp/guide/kijyunn.html). Verify the work, translation, edition and distribution territory individually. Keep provenance. Modern spelling can still be difficult prose. |
| [Japanese in Anime & Manga](https://anime-manga.jp/en/about_anime-manga/) | Follow a scene with an explanation of character speech, formality or onomatopoeia. The Japan Foundation provides audio and character-type comparisons. | Link to the provider. Its [policy](https://anime-manga.jp/en/about_anime-manga/sitepolicy/) restricts reproduction and flags some mature expressions. |
| [OJAD](https://gavo.t.u-tokyo.ac.jp/ojad/eng/pages/home) | Show learners where to compare male and female recordings of conjugated forms. This extends the app's dictionary-form pitch view. | Educational reference only. The [project asks users to avoid for-profit use](https://gavo.t.u-tokyo.ac.jp/ojad/eng/pages/notes). No general audio redistribution permission established. |
| [NINJAL and Tsukuba collocation search](https://tsukubawebcorpus.jp/en/) | An advanced learner can see which nouns commonly accompany a verb. Use it as an external reference for natural combinations. | Automated analysis can be wrong. The frequency download is restricted to educational and research use. No embedded results feed verified. |

## Other tools

| Tool | Where it adds something | Decision |
| --- | --- | --- |
| [OpenJLPT](https://github.com/evanclan/OpenJLPT) | The project reports 526 grammar points with formation and contrast notes. Compare against uncovered grammar and offer selected explanations to learners without Bunpro. | Treat levels as estimates. Review the [field-level notices](https://github.com/evanclan/OpenJLPT/blob/main/NOTICE.md) and CC BY-SA 4.0 terms. Preserve the [existing editorial review](../docs/jlpt-editorial-workflow.md). |
| [Kamiya Codec](https://github.com/fasiha/kamiya-codec) | Generate short verb and adjective transformations using words the learner already knows. Dependency-free JavaScript/TypeScript, Unlicense. | Start with a few forms and explicit verb classes. Test 行く, 来る, する, いい and ambiguous る endings. Keep formal grading separate. |
| [Lindera](https://github.com/lindera/lindera) | Segment text locally before dictionary lookup. Browser WebAssembly bindings exist. | MIT library, separate dictionary terms. Benchmark startup, memory, Japanese offsets and ambiguous segmentations. Browser support alone does not establish React Native compatibility. |
| [Google ML Kit Digital Ink](https://developers.google.com/ml-kit/vision/digital-ink-recognition/) | Turn a drawn unknown character into ranked search suggestions in notebooks or the dictionary. The [free mobile SDK](https://developers.google.com/ml-kit/guides) supports [Japanese](https://developers.google.com/ml-kit/vision/digital-ink-recognition/base-models) offline after model download. | Native iOS and Android. Preserve existing stroke feedback. A recognized character alone does not establish correct stroke order. |
| [Japanese WordNet](https://bond-lab.github.io/wnja/eng/index.html) | Suggest related words when exploring a particular sense. The project permits reuse with its license retained. | Use editorially first. Automatically accepting synonyms would introduce grading errors. |

## Paid options

Prices are public list prices checked on 27 December. The estimates below assume the stated volume, exclude tax and separate a learner's subscription from Kakehashi's own bill. No paid plan was purchased or benchmarked.

### What Kakehashi might pay for

| Product | Price and example bill | What would justify it |
| --- | --- | --- |
| **B · [Azure Pronunciation Assessment](https://learn.microsoft.com/en-us/azure/ai-services/speech-service/how-to-pronunciation-assessment)** | Basic assessment follows standard speech-to-text pricing. [East US retail S1](https://prices.azure.com/api/retail/prices?%24filter=armRegionName%20eq%20%27eastus%27%20and%20productName%20eq%20%27Azure%20Speech%27%20and%20meterName%20eq%20%27S1%20Speech%20To%20Text%27%20and%20priceType%20eq%20%27Consumption%27) returned **$1/audio hour**. At eight billable seconds per attempt, 10,000 attempts cost **$22.22**. At 1,000 daily users doing five attempts for 30 days, **$333.33**. | Worth the first small paid experiment for opt-in scripted shadowing. [Japanese is supported](https://learn.microsoft.com/en-us/azure/ai-services/speech-service/language-support?tabs=pronunciation-assessment#pronunciation-assessment). Microsoft's [prosody scoring is English-only](https://learn.microsoft.com/en-us/azure/ai-services/speech-service/how-to-pronunciation-assessment). Never label the result Japanese pitch accuracy. Compare feedback to teacher judgments and simple record/replay. Ask before sending voice off-device. |
| **B · [Forvo API](https://api.forvo.com/plans-and-pricing/)** | **$2/month** for eligible non-profit use, 500 requests/day. **$28.95/month** commercial small business, 10,000/day. One lookup plus one play gives at most 250 or 5,000 such sessions/day respectively. | Useful for rare words or alternate speakers only after measuring missing audio. [Each play counts](https://api.forvo.com/documentation/general-information/), links last two hours, caching audio is prohibited, one app key is required and user-supplied keys are forbidden. Both plans require attribution and lack an SLA. A free app alone does not establish non-profit eligibility. |
| **C · [Google Cloud Vision](https://cloud.google.com/vision/pricing)** | [Japanese OCR](https://docs.cloud.google.com/vision/docs/languages) is available. One text-detection feature per image, first 1,000 units/month free, then $1.50 per 1,000 at the listed standard tier. 10,000 images cost **$13.50**, 100,000 cost **$148.50**. | Consider only for user-requested retries where [local manga OCR](../docs/manga-ocr-research.md) fails. Test difficult vertical and stylized text on material cleared for upload. Count corrected crops and editing time. A low unit price alone cannot justify uploading private pages. |

### What learners might pay for

| Service | Retail offer | Recommendation for Kakehashi |
| --- | --- | --- |
| [Nadeshiko Plus](https://nadeshiko.co/en/plus) | $5 / $10 / $20 monthly for 15k / 30k / 60k monthly API requests, versus 10k free. Paid website tools include unlimited grammar and i+1 searches, which look for one unfamiliar word. | $5 can help a frequent grammar miner. Higher tiers mainly make sense for heavier usage or supporting the project. Each key belongs to one person. At 20 ordinary requests/day a learner uses about 600/month. The feature limits matter sooner than total calls. |
| [Jiten+](https://jiten.moe/jiten-plus) | €5/month, €50/year or €180 lifetime. Custom frequency lists, immersion plans, voices and transcription are among the extras. | Worth considering for someone already studying heavily inside Jiten. The proposed public deck and frequency features need no paid subscription. |
| [Outlier Essentials](https://www.outlier-linguistics.com/products/kanji-dictionary-essentials) / [Expert](https://www.outlier-linguistics.com/products/kanji-dictionary-expert) | $29.99 / $59.99 retail as Yomiwa add-ons. The [status page](https://www.outlier-linguistics.com/pages/dictionary-status) lists 3,087 Japanese form explanations. | Historical depth could benefit advanced learners beyond [existing formation notes](../src/data/kanjiEtymology.ts). Retail pricing grants no verified app distribution rights. A separate content agreement and price would be needed. |
| [Satori Reader](https://www.satorireader.com/account/subscription/new?isNewUser=True) and [MaruMori](https://knowledge.marumori.io/article/433031109/) | Satori's standard page displayed $9/month or $89/year. [Contextual definitions and audio](https://satorireader.com/features) are genuine learner benefits. MaruMori's known-kanji import into Satori requires Plus or Lifetime. | That specific token flow establishes a precedent for known-kanji personalization. Kakehashi access, approved scopes and content rights remain unverified. Avoid treating either subscription as a licensed story feed or two-way review API. |

## Low priority

- [KanjiAPI.dev](https://kanjiapi.dev/) answered a [public 峠 lookup](https://kanjiapi.dev/v1/kanji/%E5%B3%A0) with readings, stroke count and meanings. It could fill occasional out-of-catalog gaps. It adds less once an offline dictionary is available.
- [YouTube captions.download](https://developers.google.com/youtube/data/reference/rest/v3/captions/download) requires permission to edit the video's captions. Keep user-supplied subtitle import. Ordinary public video playback does not supply a general caption-mining API.
- Extra tracker sync is secondary. Match already selected series and avoid bulk prefetching. [AniList's terms](https://docs.anilist.co/guide/terms-of-use) restrict data hoarding, competing services and some commercial uses. Recheck terms if monetization changes.

## What to try first

1. **Smallest release** — Add credited beginner links and a Nadeshiko handoff for a small set of manually mapped grammar points. Track whether learners return and use the feature again. Keep media access optional.
2. **Highest-value build** — Add the offline anime frequency choice and a five-word episode list. Test ten varied shows, including seasons with similar titles. Check how often five eligible items survive reading, sense and spoiler checks. Use only a chosen title and episode for remote matching.
3. **Teaching pilot** — Hand-check 50 NINJAL questions across common verbs. Have a second reader flag plausible alternative particles. Check whether learners can answer a fresh sentence later. Keep practice separate from regular review outcomes.
4. **Spending decision** — Start at $0 in vendor fees. If learners ask for speaking feedback, compare 100 consented eight-second shadowing attempts with human feedback. At the quoted rate that is about **$0.22 in base speech processing**. Do not expand if feedback rejects acceptable Japanese or fails to give a useful correction.

### Scope of verification

Public provider pages, schemas, anonymous read requests and downloadable text data were inspected. Counts refer to these snapshots and the repo's September WaniKani catalogs. They can change. Matching counts possible candidates. Accuracy and learning outcomes remain unmeasured. The checks did not use learner accounts, private media or paid credentials, play recordings, verify production deployment or obtain individual licensing approvals. No app behavior changed.
