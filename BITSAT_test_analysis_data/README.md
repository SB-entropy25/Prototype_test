# BITSAT test-analysis database: user "A", 10 full tests

Everything here is **made-up data**, except the cutoffs (see below). Questions have a section, chapter, difficulty and answer key, but no question text.

## Files
| File | Use |
|---|---|
| `bitsat.db` | SQLite database, all tables and views |
| `json/test_01.json` ... `test_10.json` | One file per result screen; every question has its `history` list |
| `json/overview.json` | Cross-test data: scores, chapters, last-hour trend, rules |
| `csv/` | Every table and view as CSV |
| `schema.sql` | Table definitions with comments |
| `analyze.py` | Rebuilds all analysis from raw events. Run it on real attempts too |
| `generate.py`, `verify.py`, `export.py` | Simulator, 85 checks, JSON/CSV export. Standard Python, no installs, no internet |
| `cutoffs.py` | Official BITS closing scores, 2023 to 2026, one column per year |
| `build_portal.py` | Writes `portal/data.js` for the analysis page |

## Your 7 points: where they live
| You asked for | Table / view | In the JSON |
|---|---|---|
| 1. Status of 130 + bonus | `responses` (142 rows per test) | `questions[]` |
| 2. Visit history per question | `visits`, `v_question_history` | `questions[].history[]` |
| 3. Full test movement | `events` (raw), `v_movements` | `movements[]` |
| 4. Effect after a wrong answer etc. | `impact_events`, `impact_trail`, `v_impact_by_step` | `impact` |
| 5. Rush answers, then bonus | `rush_windows`, `rush_window_answers`, `guess_confirmations`, `bonus_strategy` | `rush` |
| 6. Last hour | `last_hour`, `time_blocks`, `v_last_hour_sections`, `v_last_hour_trend` | `last_hour`, `time_blocks` |
| 7. Other platforms | `platform_features` | `overview.json` |

## How it fits together
`events` (raw log) -> `analyze.py` -> everything else.
Your live test screen only needs to write `attempts` and `events`. The raw log never stores whether an answer was right.

## The rules
**Time rules live in `time_rules.py`**, in one place. A time is only compared with two things from the same paper: the student's own average for that subject, and the class average for that exact question. No fixed seconds. The allotted time (`ideal_sec`) is shown per question and decides nothing.

| Label | Rule |
|---|---|
| Overtime | over 2x own subject average **and** slower than the class on that question (even by a second), **or** over 1.75x the class time for that question |
| Too fast (rushed) | wrong, under 0.75x own average **and** under 0.5x the class time |
| Time sink | wrong and overtime |
| Your own clock | no method by half your subject average: leave it for round 2. Solving: carry on. Overtime limit: stop |
| Worked on, left blank | at least 0.25x the class time; less is a glance |

Change a number there, then run `analyze.py` and `build_portal.py`. `analyze.py` copies the values into `rule_config`. The other thresholds are in `rule_config` itself: change one and run `python3 analyze.py bitsat.db`.

**Cutoffs** follow the paper. Each mock is based on a real year (`test_patterns.based_on`) and is judged only by the official closing scores of that year: Mock 1 by 2024, Mock 2 by 2023, Mock 3 by 2025. A programme not offered that year borrows the nearest year, and the page says so. Next year: add a column in `cutoffs.py`. Source: https://admissions.bits-pilani.ac.in/FD/BITSAT_cutOffs.html, read on 22 December 2026.

**Biggest loss** on the page = the larger of the subject furthest behind the next target and the habit that cost the most marks. It is worked out for each mock.

**Retest** (on the page): a test made from one mock's own wrong answers, right answers that were guesses, and, if chosen, the blanks. The timer is the class time for those questions added up. A question counts as fixed only if it is right and not marked as a guess. Results stay in the browser (`canvas.rt.<attempt>`) and never change the mock's score. The data has no question text yet: give a question in `data.js` a `text` and four `opts`, and the test shows them.

**Suspected guess** (score 0 to 1, flagged at 0.60). Uses behaviour only, never whether the answer was right:
very fast (under 0.35x own average and 0.2x class time) +0.45, fairly fast (0.5x and 0.35x) +0.25, under a quarter of own average +0.20, seen earlier but left blank +0.15, hard question +0.10, neighbours also very fast +0.10, same letter as the last fast answer +0.10.

**Rush** = 6 or more suspected guesses within 10 minutes, inside the last 45 minutes.

**Did guess-then-bonus work?**
- `strategy_marks` = guess marks + bonus marks
- `alt_marks` = expected marks if the same minutes went into solving those blanks
- `gain_vs_alt` = what happened. `decision_gain` = the same with guess luck removed
- A blind guess is worth (1/4 x 3) - (3/4 x 1) = **0** marks on average. So the strategy pays only through the bonus.

**Impact** = accuracy on the next 5 questions minus the accuracy expected for that section and difficulty.

**Last hour**: judge by `fatigue_gap`, not raw marks. Maths last always gives fewer marks per hour. Test 8 started with Maths and shows the opposite.

## What each test is for
| Test | Score | Scenario to test your screen with |
|---|---|---|
| 1 | 175 | Time runs out, 13 blank, no bonus |
| 2 | 194 | 9 rushed answers, but 4 blank, so the bonus stays locked |
| 3 | 219 | Rush, then bonus with 21 min left: works |
| 4 | 206 | 17 guesses, bonus with 11 min left: backfires |
| 5 | 221 | **Edge case:** 6 fast guesses at 1:52, outside the last 45 min. Must not count as a rush |
| 6 | 254 | 7 guesses lose 3 marks, the bonus still makes it worth it |
| 7 | 239 | **Edge case:** 5 guesses, below your limit of 6. Must not count as a rush |
| 8 | 225 | Maths first, then 14 guesses and under 10 min of bonus: backfires |
| 9 | 282 | Exactly 6 guesses, 25 min of bonus: works |
| 10 | 322 | All 130 done without a rush, 28 min of bonus |

## Useful queries
```sql
SELECT * FROM v_question_history WHERE attempt_id=3 AND q_no=83;
SELECT * FROM bonus_strategy;
SELECT * FROM v_impact_by_step WHERE trigger_type='AFTER_TIME_SINK';
SELECT minute, live_score, answered FROM minute_timeline WHERE attempt_id=4;
```

## Know before you build
- **Patterns were planted.** Time sinks, late fatigue and guessing habits were written into the simulator. They test your screen; they say nothing about real students.
- **Guess detection looks better than it will be.** It finds 73 of 76 guesses here because the same author wrote both sides. Re-tune it on real attempts.
- **Faked for now:** percentile, rank, cohort average, topper times, and A's replies in `guess_confirmations`.
- `sim_truth` is the answer key for testing your detector. Real users will not have it.
- Exam rules are from the BITSAT-2026 brochure. Check them when the 2027 brochure is out.
- **Moving to Postgres/Supabase:** tables port almost as they are. Views use `SUM(x='y')`, which is SQLite-only; use `COUNT(*) FILTER (WHERE x='y')`.
