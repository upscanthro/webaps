# Monthly Current Affairs Quiz

Two self-contained HTML quizzes with the questions embedded in the page — just open an HTML file in a browser, no JSON upload and no server needed. Pick a month, date or topic, set the number of questions and the time per question, and start. An unfinished test is saved in the browser so you can resume it; scoring is +2 / −2⁄3 / 0, with answers shown only after submission.

## Files

| File | Coaching / source | Questions embedded | Coverage |
|---|---|---:|---|
| [vajiram_monthly_quiz.html](vajiram_monthly_quiz.html) | Vajiram & Ravi | 2,512 | 2 Jan 2026 – 10 Dec 2026 |
| [insightsias_monthly_quiz.html](insightsias_monthly_quiz.html) | InsightsIAS (Insights on India) | 2,851 | 1 Jan 2026 – 10 Dec 2026 |

Both cover **2026 only** — there are no 2025 (or earlier) questions in these files.

## Months covered

### Vajiram & Ravi — `vajiram_monthly_quiz.html`

2 Jan 2026 to 10 Dec 2026 · 2,512 questions · 253 distinct quiz days.

| Month | Questions |
|---|---:|
| Jan 2026 | 239 |
| Feb 2026 | 235 |
| Mar 2026 | 215 |
| Apr 2026 | 240 |
| May 2026 | 220 |
| Jun 2026 | 250 |
| Jul 2026 | 219 |
| Aug 2026 | 220 |
| Sep 2026 | 240 |
| Oct 2026 | 214 |
| Nov 2026 | 160 |
| Dec 2026 | 60 |

### InsightsIAS — `insightsias_monthly_quiz.html`

1 Jan 2026 to 10 Dec 2026 · 2,851 questions · 279 distinct quiz days.

| Month | Questions |
|---|---:|
| Jan 2026 | 240 |
| Feb 2026 | 220 |
| Mar 2026 | 280 |
| Apr 2026 | 260 |
| May 2026 | 240 |
| Jun 2026 | 250 |
| Jul 2026 | 260 |
| Aug 2026 | 240 |
| Sep 2026 | 261 |
| Oct 2026 | 220 |
| Nov 2026 | 290 |
| Dec 2026 | 90 |

## Source JSON files

The original JSON stays in [`../jsonquzes/`](../jsonquzes/) and is embedded above:

| Coaching | Source file | Questions | Range |
|---|---|---:|---|
| InsightsIAS | `insights_upsc_quiz_2026-01-01_to_2026-07-07.json` | 1,540 | 1 Jan 2026 – 7 Jul 2026 (154 quiz days) |
| InsightsIAS | `insightsias_7_7__15_11_2026.json` | 1,091 | 7 Jul 2026 – 20 Nov 2026 (109 quiz days) |
| InsightsIAS | `insightsias_16_11__10_12_2026.json` | 220 | 16 Nov 2026 – 10 Dec 2026 (22 quiz days) |
| Vajiram | `vajiram_upsc_quiz_2026.json` | 2,512 | 2 Jan 2026 – 10 Dec 2026 (253 quiz days) |

Note: the InsightsIAS files overlap on 7 Jul 2026 and on 16–20 Nov 2026 (the file named `..._7_7__15_11_2026` actually runs to 20 Nov), so a few questions from those days appear twice in the source data and in the embedded quiz. Month totals above are the counts as embedded.

## Notes

- The generic loader at [`../upsc_monthly_quiz_local_file.html`](../upsc_monthly_quiz_local_file.html) is unchanged and can still import any JSON files/URLs and mix sources in one bank.
- To update coverage later, re-embed the new JSON from `../jsonquzes/` into these HTML files (or just load the new JSON in the generic loader).
