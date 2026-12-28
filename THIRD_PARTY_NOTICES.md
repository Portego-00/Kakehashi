# Third-party notices

These notices cover bundled data, build-time inputs, and runtime components
identified below. They do not change the MIT license of the rest of the
Kakehashi application.

## AnkiDroid API

The Android context-sentence export integration uses the AnkiDroid API:

- Project: https://github.com/ankidroid/Anki-Android
- API version: `api-v1.1.0`
- License: GNU Lesser General Public License, version 3 or later
- License copy: `licenses/MAKE_ME_A_HANZI_LGPL.txt`

The API is linked as a replaceable Gradle library and communicates with the
separately installed AnkiDroid application through its public content provider.

## Notebook editor

The web notebook uses the unmodified BlockNote core, React, and Mantine packages
(0.54.0), licensed under Mozilla Public License 2.0:

- Source: https://github.com/TypeCellOS/BlockNote
- License copy: `licenses/BLOCKNOTE_MPL_2_0.txt`

Its Mantine UI dependencies (9.6.0) are MIT licensed, copyright Vitaly Rtishchev:

- Source: https://github.com/mantinedev/mantine
- License copy: `licenses/MANTINE_MIT.txt`

Kakehashi adds its own vocabulary, sentence, and page integrations through the
editor's extension interfaces. No BlockNote XL packages are included.

## Notebook emoji catalog

The notebook emoji picker bundles English emoji names, keywords, shortcodes,
and Unicode characters from emojibase-data 17.0.0:

- Source: https://github.com/milesj/emojibase
- Copyright: Miles Johnson, 2017–2019
- License: MIT; copy: `licenses/EMOJIBASE_MIT.txt`

The underlying Unicode and CLDR data are covered by the Unicode data license:

- Source and license: https://www.unicode.org/license.txt
- License copy: `licenses/UNICODE_DATA_LICENSE.txt`

Kakehashi indexes this data locally and renders native emoji using the device's
fonts.

## Make Me a Hanzi

Most formation records are adapted from `dictionary.txt` in Make Me a Hanzi:

- Project: https://github.com/skishore/makemeahanzi
- Pinned revision: `bddc96d41bef78427ed0e034e9f7e31d71fd1b92`
- Source file: https://github.com/skishore/makemeahanzi/blob/bddc96d41bef78427ed0e034e9f7e31d71fd1b92/dictionary.txt
- License: GNU Lesser General Public License, version 3 or later
- License copy: `licenses/MAKE_ME_A_HANZI_LGPL.txt`

Kakehashi selects the WaniKani kanji subset, maps documented Japanese modern
forms to old forms where necessary, converts the source schema into concise
English formation notes, and omits unrelated Mandarin definitions,
pronunciations, and stroke data. The generated records derived from this source
remain under the source's LGPL terms. The pinned upstream `dictionary.txt` and
`scripts/generateKanjiEtymologyData.mjs` provide the corresponding,
replaceable source data and transformation.

## kyujipy

Japanese Shinjitai-to-Kyūjitai mappings used during generation are adapted from
kyujipy:

- Project: https://github.com/cjkvsoft/kyujipy
- Pinned revision: `11b9c6f2a9ec1e303cc6ca52cb0a417735e300c4`
- Source file: `kyujipy/data/kyujitai_simplified.cson`
- Copyright: Emmanuel Ternon, 2017–2025
- License: MIT
- License copy: `licenses/KYUJIPY_MIT.txt`

The mapping data is build-time input only; it is not shown as etymology.

## Chinese Lexicon

Fallback historical notes are adapted from Chinese Lexicon:

- Project: https://github.com/peterolson/chinese-lexicon
- Author: Peter Olson
- Pinned revision: `de64ca4c5d3fef6694a1270f943726c5f622bb03`
- Source directory: https://github.com/peterolson/chinese-lexicon/tree/de64ca4c5d3fef6694a1270f943726c5f622bb03/etymology
- License: ISC
- License copy: `licenses/CHINESE_LEXICON_ISC.txt`

Kakehashi selects only entries not covered with a formation note by Make Me a
Hanzi, normalizes whitespace and obvious typographical errors, and omits image,
pronunciation, and stroke-fragment metadata.

## English Wiktionary

The residual entries and the corrected traditional formation for `気` are
adapted from English Wiktionary:

- Project: https://en.wiktionary.org/
- Authors: the contributors to each linked page revision
- Pinned revisions: `scripts/data/wiktionary-kanji-fallback-revisions.json`
  and the exact `oldid` URL stored on each generated record
- License: Creative Commons Attribution-ShareAlike 4.0 International
- License URL: https://creativecommons.org/licenses/by-sa/4.0/

Kakehashi converts the source's character-formation templates and Ideographic
Description Sequences into short English descriptions. It omits dictionary
senses, pronunciations, examples, and unrelated language sections. Wording is
paraphrased where appropriate, and structural-only entries explicitly state
that modern glyph decomposition does not prove historical origin. Records
derived from Wiktionary remain available under CC BY-SA 4.0.

## WaniKani catalog snapshot

Coverage is based on the public kanji level pages:

- https://www.wanikani.com/kanji?difficulty=pleasant
- https://www.wanikani.com/kanji?difficulty=painful
- https://www.wanikani.com/kanji?difficulty=death
- https://www.wanikani.com/kanji?difficulty=hell
- https://www.wanikani.com/kanji?difficulty=paradise
- https://www.wanikani.com/kanji?difficulty=reality

The snapshot contains only the kanji character and level needed to prove
coverage. It contains no WaniKani mnemonics, readings, meanings, or vocabulary.
Kakehashi is not affiliated with WaniKani or Tofugu LLC.

## Manga import and OCR runtime

The web manga reader uses these permissively licensed runtime components:

- fflate 0.8.3 for capped CBZ/ZIP extraction (MIT): https://github.com/101arrowz/fflate
- PDF.js 4.10.38 for local PDF parsing and page rendering (Apache-2.0): https://github.com/mozilla/pdf.js
- ONNX Runtime Web 1.29.0 for in-browser inference (MIT): https://github.com/microsoft/onnxruntime
- Baberu OCR for manga speech-bubble recognition (Apache-2.0): https://huggingface.co/genshiai-daichi/baberu-ocr

The Baberu ONNX model and vocabulary are fetched on first OCR use from pinned
revision `d9cc13153e9a1cd8fdfa3b7b1cc329da2020aeae`. Manga page pixels stay in the
browser and are not sent to the model host.

## Local Japanese text-to-speech

Normal vocabulary context sentences can use an optional, entirely local voice:

- Supertonic browser inference example (MIT; `licenses/SUPERTONIC_MIT.txt`): https://github.com/supertone-inc/supertonic/tree/main/web
- Supertonic 3 model and F3 voice style (BigScience Open RAIL-M): https://huggingface.co/Supertone/supertonic-3
- ONNX Runtime Web 1.29.0 (MIT): https://github.com/microsoft/onnxruntime

The model, selected voice style, and model license are fetched only after the
user asks for them, directly from pinned revision
`3cadd1ee6394adea1bd021217a0e650ede09a323`, and are stored in the browser's
site data. Text and generated audio stay on the device. The model's Open
RAIL-M license includes use-based restrictions; the pinned license is included
in the browser download and remains available at the model link above.

## Immersion study

The data in `assets/immersion` has separate licenses from the application.
Open **Extra Study → Immersion → Info** for the source directory in the app.
The script `scripts/build-immersion.py` records source URLs and transformations.
`sources.json` contains SHA-256 hashes for the input versions. To reproduce
the pack, run `python3 scripts/build-immersion.py /path/to/empty-cache`.
For rolling downloads, obtain the exact versions matching the hashes first.
No endorsement by these providers is implied.

### Attribution-ShareAlike

The following data and our adaptations are available under
[Creative Commons Attribution-ShareAlike 4.0](https://creativecommons.org/licenses/by-sa/4.0/).

- The `words` table uses the [JMdict](https://www.edrdg.org/jmdict/j_jmdict.html)
  and JMnedict dictionary files. These files are the property of the
  [Electronic Dictionary Research and Development Group](https://www.edrdg.org/)
  and are used in conformance with the [Group’s licence](https://www.edrdg.org/edrdg/licence.html).
  We selected common and study headwords, place names, readings and shortened
  English definitions from [Shirabe's pack](https://shirabe.org/credits)
  revision 519273dd2d845fd2. Spanish adaptations, pitch and audio are excluded.
- `ranks.json` contains selected ranks by spelling and reading from
  [Jiten](https://jiten.moe/guides/yomitan-frequency-dictionaries), combining
  anime and global lists with ambiguous ranks omitted. Live episode selection
  uses [Jiten decks](https://jiten.moe/guides/deck-licensing). The underlying
  works remain the property of their respective owners.
- The `family` and `sounds` tables select and regroup phonetic series,
  homophones and kun readings from [Kanji Database by uball](https://github.com/uball/kanji-db-data/tree/a0ca332b153a7538d1f8fd93d515dea4088e87f6/data).
  See [all upstream credits](https://github.com/uball/kanji-db-data/blob/a0ca332b153a7538d1f8fd93d515dea4088e87f6/ATTRIBUTION.md).
  They include KANJIDIC2 and JMdict © EDRDG, KRADFILE/RADKFILE by Michael
  Raine, James Breen and EDRDG, and [IDS by Yi Bai](https://github.com/yi-bai/ids).
  The notice below applies to IDS.

    MIT License

    Copyright (c) 2021 Yi Bai

    Permission is hereby granted, free of charge, to any person obtaining a copy
    of this software and associated documentation files (the "Software"), to deal
    in the Software without restriction, including without limitation the rights
    to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
    copies of the Software, and to permit persons to whom the Software is
    furnished to do so, subject to the following conditions:

    The above copyright notice and this permission notice shall be included in all
    copies or substantial portions of the Software.

    THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
    IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
    FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
    AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
    LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
    OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
    SOFTWARE.

### Attribution

The following material and the selected, reformatted tables are available
under [Creative Commons Attribution 4.0](https://creativecommons.org/licenses/by/4.0/).

- `verbs` uses selected examples and readings from NINJAL's
  [Basic Verbs database](https://doi.org/10.15084/0002000614),
  Prashant Pardeshi and Yuriko Sunakawa (February 2026).
- `cases` uses selected sentences, phrases and labels from NINJAL's
  [Case Particles database](https://doi.org/10.15084/0002000644),
  Prashant Pardeshi and Hideki Kishimoto (April 2026).
  The practice questions and English explanations were written for Kakehashi.
- `compounds` uses words, readings and definitions by the
  [Kanji alive team](https://github.com/kanjialive/kanji-data-media/tree/e1e24d39fc43e839948a8c7e99743b0994dedad5).
  Pronunciations stream from Kanji alive on demand. No fonts, mnemonic
  hints or textbook mappings are bundled with this feature.

### Online services and local files

[Tatoeba](https://tatoeba.org/en/downloads) text credits, licenses and links
are displayed alongside results, including
[CC BY 2.0 FR](https://creativecommons.org/licenses/by/2.0/fr/).
ImmersionKit provides online sentence lookup and playback. No third-party
clips are included in this data pack. Nadeshiko, Tadoku (NPO多言語多読) and
Irodori (The Japan Foundation) open on their publishers' sites.
The local importer reads text from user-selected SRT and
[Mokuro](https://github.com/kha-white/mokuro) files.
