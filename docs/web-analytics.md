# Web analytics

The [dashboard layout](../web/src/features/progress/analytics-layout.ts) defines the
widgets, their default sizes and the Overview, Study habits and Deep dive presets.
The [progress modules](../web/src/features/progress) calculate the values that the
widgets display.

## Reading the charts

| Chart | How to interpret it |
| --- | --- |
| Review history | A day before recording began has an unknown review count. The first day of recording can be partial. Lifetime accuracy can still be available from cumulative answer statistics. |
| Study activity | Lesson and burn dates come from assignments. A schedule change can update an assignment without the learner studying, so its update time cannot establish a review date. |
| Review forecast | Scheduled reviews come from current assignments. Estimates for later reviews depend on SRS intervals, lesson pace and assumed accuracy. |
| Current level | A kanji that previously reached Guru still counts toward level progress after a demotion. Coverage uses the current stage at the selected threshold. |
| Reading readiness | Occurrence coverage counts every appearance of a kanji. Unique coverage counts each character once. For example, knowing 日 alone covers three of the four characters in 日日日月, but only one of the two distinct kanji. |

## History, backups and sharing

The [review ledger](../web/src/features/progress/analytics-review-ledger.ts) keeps
up to 20,000 successful review records per account in this browser. When it drops
older records, it stores the cutoff so the chart can show where coverage begins.

A [daily SRS backup](../web/src/features/progress/analytics-snapshots.ts) contains
stage totals for up to 365 days. Importing it requires a matching account and
restores those totals without adding individual reviews.

A [shared progress link](../web/src/features/progress/analytics-public-share.ts)
contains a fixed snapshot in the URL fragment. Anyone with the link can read
the included statistics. The learner can hide their username and study duration
before copying the link. The snapshot excludes credentials and review records.

## Verification

Run the unit tests and the browser suite from the repository root. The browser
tests use demo data and run against the web app on port 3210.

```sh
npm --prefix web test -- src/features/progress/analytics-
npm --prefix web run test:e2e -- --config=playwright.analytics.config.ts
```
