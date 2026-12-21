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

## Embedded data

The questions are embedded in the HTML files above (from the Vajiram & Ravi and InsightsIAS daily-quiz JSON exports for 2026), so no separate JSON files are needed to use the quizzes. Each HTML file covers one coaching only, so there is no source selector — just pick a month, date or topic.

| Coaching | Period embedded | Questions | Range |
|---|---|---:|---|
| InsightsIAS | Jan–Jul 2026 export | 1,540 | 1 Jan 2026 – 7 Jul 2026 (154 quiz days) |
| InsightsIAS | Jul–Nov 2026 export | 1,091 | 7 Jul 2026 – 20 Nov 2026 (109 quiz days) |
| InsightsIAS | Nov–Dec 2026 export | 220 | 16 Nov 2026 – 10 Dec 2026 (22 quiz days) |
| Vajiram | 2026 export | 2,512 | 2 Jan 2026 – 10 Dec 2026 (253 quiz days) |

Note: the InsightsIAS exports overlap on 7 Jul 2026 and on 16–20 Nov 2026, so a few questions from those days appear twice in the embedded quiz. Month totals above are the counts as embedded.

## Notes

- To extend coverage later, embed newer quiz JSON exports into these HTML files (the embedded-data block just before the main script).
