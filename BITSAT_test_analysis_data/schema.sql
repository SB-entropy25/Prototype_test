-- BITSAT test-analysis database (SQLite). To port to Postgres, rewrite SUM(x='y') in the views as COUNT(*) FILTER (WHERE ...)
-- Layer 1 REFERENCE : exam_rules, rule_config, users, tests, questions, platform_features
-- Layer 2 RAW       : attempts, events            <- your live test screen writes only these
-- Layer 3 DERIVED   : everything else             <- analyze.py rebuilds these from layer 1 + 2
-- Layer 4 SIM ONLY  : sim_truth                   <- answer key for testing your detector; never exists for real users

PRAGMA foreign_keys = ON;

-- ───────────── 1. REFERENCE ─────────────
CREATE TABLE exam_rules (
  key TEXT PRIMARY KEY, value TEXT NOT NULL, note TEXT
);
CREATE TABLE rule_config (              -- thresholds used by analyze.py; change and re-run
  key TEXT PRIMARY KEY, value REAL NOT NULL, meaning TEXT NOT NULL
);
CREATE TABLE users (
  user_id TEXT PRIMARY KEY, display_name TEXT NOT NULL, target_score INTEGER, target_branch TEXT
);
CREATE TABLE tests (
  test_id INTEGER PRIMARY KEY, name TEXT NOT NULL, test_date TEXT NOT NULL,
  paper_level TEXT NOT NULL,
  cohort_size INTEGER, cohort_avg REAL, cohort_sd REAL, topper_score INTEGER   -- synthetic
);
CREATE TABLE questions (
  question_id TEXT PRIMARY KEY,         -- T03-Q045, T03-B02
  test_id INTEGER NOT NULL REFERENCES tests(test_id),
  q_no INTEGER NOT NULL,                -- 1-130 main, 131-142 bonus
  is_bonus INTEGER NOT NULL CHECK (is_bonus IN (0,1)),
  section TEXT NOT NULL CHECK (section IN ('Physics','Chemistry','English','Logical Reasoning','Mathematics')),
  chapter TEXT NOT NULL,
  difficulty TEXT NOT NULL CHECK (difficulty IN ('Easy','Medium','Hard')),
  correct_option TEXT NOT NULL CHECK (correct_option IN ('A','B','C','D')),
  ideal_sec INTEGER NOT NULL,
  topper_avg_sec INTEGER NOT NULL,      -- synthetic
  cohort_accuracy REAL NOT NULL,        -- synthetic, 0-1
  UNIQUE (test_id, q_no)
);
CREATE TABLE platform_features (        -- what public pages of other test series say they show
  platform TEXT, feature TEXT, where_in_this_db TEXT, source_url TEXT, note TEXT
);

-- ───────────── 2. RAW ─────────────
CREATE TABLE attempts (
  attempt_id INTEGER PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(user_id),
  test_id INTEGER NOT NULL REFERENCES tests(test_id),
  started_at TEXT NOT NULL,             -- ISO, IST
  duration_sec INTEGER NOT NULL DEFAULT 10800,
  section_order TEXT NOT NULL,          -- order the student planned
  UNIQUE (user_id, test_id)
);
CREATE TABLE events (                   -- append-only log. Nothing here knows the right answer.
  event_id INTEGER PRIMARY KEY,
  attempt_id INTEGER NOT NULL REFERENCES attempts(attempt_id),
  seq INTEGER NOT NULL,
  t_ms INTEGER NOT NULL,                -- ms since test start
  clock TEXT NOT NULL,                  -- h:mm:ss elapsed
  event_type TEXT NOT NULL CHECK (event_type IN
    ('TEST_START','SECTION_SWITCH','Q_ENTER','OPTION_SELECT','OPTION_CHANGE','OPTION_CLEAR',
     'MARK_REVIEW','UNMARK_REVIEW','Q_LEAVE','BONUS_ELIGIBLE','BONUS_UNLOCK','TEST_SUBMIT')),
  question_id TEXT REFERENCES questions(question_id),
  option_before TEXT, option_after TEXT,
  palette_before TEXT, palette_after TEXT,   -- not_visited | not_answered | answered | marked | answered_marked
  nav_method TEXT,                      -- next | previous | palette | section_tab (on Q_ENTER)
  meta TEXT,                            -- JSON
  UNIQUE (attempt_id, seq)
);
CREATE INDEX ix_events_q ON events(attempt_id, question_id, t_ms);
CREATE INDEX ix_events_t ON events(attempt_id, t_ms);

-- ───────────── 3. DERIVED ─────────────
CREATE TABLE visits (                   -- one row each time a question is opened
  visit_id INTEGER PRIMARY KEY,
  attempt_id INTEGER NOT NULL REFERENCES attempts(attempt_id),
  question_id TEXT NOT NULL REFERENCES questions(question_id),
  visit_order INTEGER NOT NULL,         -- nth screen of the test
  visit_no INTEGER NOT NULL,            -- nth visit to THIS question
  enter_sec REAL NOT NULL, leave_sec REAL NOT NULL, spent_sec REAL NOT NULL,
  enter_clock TEXT NOT NULL,
  nav_method TEXT,
  option_on_enter TEXT, option_on_leave TEXT,
  first_click_sec REAL,                 -- seconds into the visit before first option click
  option_clicks INTEGER NOT NULL,
  action TEXT NOT NULL CHECK (action IN
    ('viewed_only','answered','changed','cleared','re_confirmed','left_blank')),
  marked_on_leave INTEGER NOT NULL,
  result_on_leave TEXT NOT NULL CHECK (result_on_leave IN ('correct','wrong','blank')),
  marks_delta INTEGER NOT NULL          -- change in live score caused by this visit
);
CREATE INDEX ix_visits_q ON visits(attempt_id, question_id, visit_no);

CREATE TABLE option_moves (             -- every click that changed the stored option
  move_id INTEGER PRIMARY KEY, attempt_id INTEGER NOT NULL, question_id TEXT NOT NULL, visit_id INTEGER NOT NULL,
  t_sec REAL NOT NULL, clock TEXT NOT NULL, from_option TEXT, to_option TEXT,
  transition TEXT NOT NULL,             -- blank>correct, wrong>correct, correct>wrong, wrong>wrong ...
  marks_delta INTEGER NOT NULL, live_score INTEGER NOT NULL
);

CREATE TABLE responses (                -- final state: 142 rows per attempt
  attempt_id INTEGER NOT NULL REFERENCES attempts(attempt_id),
  question_id TEXT NOT NULL REFERENCES questions(question_id),
  status TEXT NOT NULL CHECK (status IN ('correct','wrong','unattempted','not_visited','bonus_locked')),
  final_option TEXT, first_option TEXT, marks INTEGER NOT NULL,
  visits INTEGER NOT NULL, total_sec REAL NOT NULL, time_vs_ideal REAL NOT NULL,   -- vs the allotted time: shown only, decides nothing
  first_seen_sec REAL, first_answer_sec REAL, last_answer_sec REAL,
  option_changes INTEGER NOT NULL, change_effect TEXT,   -- wrong>correct etc, first vs final
  marked_at_end INTEGER NOT NULL,
  answer_visit_sec REAL,                -- length of the visit in which it was first answered
  guess_score REAL, suspected_guess INTEGER NOT NULL, guess_type TEXT, -- blind | after_effort
  time_bucket TEXT NOT NULL, mistake_type TEXT,
  time_vs_class REAL, time_vs_you REAL, -- total_sec / class average for this question, / own subject average in this test (time_rules.py decides from these)
  PRIMARY KEY (attempt_id, question_id)
);

CREATE TABLE attempt_summary (
  attempt_id INTEGER PRIMARY KEY REFERENCES attempts(attempt_id),
  main_score INTEGER, bonus_score INTEGER, total_score INTEGER,
  correct INTEGER, wrong INTEGER, unattempted INTEGER, main_accuracy REAL,
  bonus_unlocked INTEGER, bonus_unlock_sec REAL, bonus_correct INTEGER, bonus_wrong INTEGER, bonus_blank INTEGER,
  first_look_sec REAL,                  -- time when the last unseen main question was first opened
  first_look_accuracy REAL,
  negative_marks INTEGER, marks_lost_on_changes INTEGER, marks_gained_on_changes INTEGER,
  total_visits INTEGER, palette_jumps INTEGER, dead_time_sec REAL, -- time on main Qs that ended blank
  submit_sec REAL, submit_type TEXT,
  percentile REAL, est_rank INTEGER     -- synthetic
);

CREATE TABLE minute_timeline (          -- state at the end of every minute (chart-ready)
  attempt_id INTEGER, minute INTEGER, live_score INTEGER, answered INTEGER, correct INTEGER, wrong INTEGER,
  marked INTEGER, seen INTEGER, on_question TEXT, section TEXT, in_bonus INTEGER,
  PRIMARY KEY (attempt_id, minute)
);
CREATE TABLE time_blocks (              -- 18 blocks of 10 min
  attempt_id INTEGER, block_no INTEGER, start_min INTEGER, end_min INTEGER, in_last_hour INTEGER,
  first_answers INTEGER, solved INTEGER, guessed INTEGER, correct INTEGER, accuracy REAL, solved_accuracy REAL,
  net_marks INTEGER, changes INTEGER, change_marks INTEGER,
  avg_sec_per_answer REAL, pace_vs_class REAL,
  sec_new REAL, sec_revisit REAL, sec_rush_guess REAL, sec_bonus REAL, sec_no_output REAL,
  PRIMARY KEY (attempt_id, block_no)
);
CREATE TABLE last_hour (
  attempt_id INTEGER PRIMARY KEY, score_at_120 INTEGER, final_score INTEGER, marks_last_hour INTEGER,
  marks_per_hour_before REAL,
  raw_rate_change_pct REAL,             -- CAREFUL: depends on section order (Maths last = fewer marks/hour). Use fatigue_gap to judge.
  time_vs_class_before REAL, time_vs_class_last REAL,   -- median solve time / class average time
  answers INTEGER, solved INTEGER, guessed INTEGER, solved_accuracy REAL, solved_accuracy_before REAL,
  expected_solved_accuracy REAL,        -- same section+difficulty mix, before 120 min, all tests
  fatigue_gap REAL,                     -- solved_accuracy - expected
  marks_solving INTEGER, marks_guessing INTEGER, marks_changes INTEGER, marks_bonus INTEGER,
  min_new REAL, min_revisit REAL, min_rush_guess REAL, min_bonus REAL, min_no_output REAL,
  best_block TEXT, worst_block TEXT, pattern TEXT
);

CREATE TABLE impact_events (            -- "what happened to the next 5 questions after X?"
  impact_id INTEGER PRIMARY KEY, attempt_id INTEGER NOT NULL, trigger_type TEXT NOT NULL,
  visit_id INTEGER NOT NULL, question_id TEXT NOT NULL, t_sec REAL NOT NULL, clock TEXT NOT NULL,
  next_n INTEGER, next_answered INTEGER, next_correct INTEGER,
  next_accuracy REAL, expected_accuracy REAL, accuracy_impact REAL,   -- actual - expected
  time_ratio REAL, normal_time_ratio REAL, pace_impact_pct REAL,      -- negative = started rushing
  marks_impact REAL                     -- 4 x (correct - expected correct) over next_answered
);
CREATE TABLE impact_trail (             -- the +1 ... +5 questions behind every impact_event
  impact_id INTEGER NOT NULL REFERENCES impact_events(impact_id), step INTEGER NOT NULL,
  visit_id INTEGER NOT NULL, question_id TEXT NOT NULL, result TEXT NOT NULL,
  expected_accuracy REAL, time_ratio REAL,
  PRIMARY KEY (impact_id, step)
);

CREATE TABLE rush_windows (
  rush_id INTEGER PRIMARY KEY, attempt_id INTEGER NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('RUSH','below_threshold','outside_last_45')),
  start_sec REAL, end_sec REAL, start_clock TEXT, end_clock TEXT, minutes_left_at_start REAL,
  random_answers INTEGER, max_in_10min INTEGER, correct INTEGER, wrong INTEGER, net_marks INTEGER,
  avg_sec REAL, most_used_option TEXT, most_used_option_share REAL,
  led_to_bonus INTEGER                  -- bonus opened after this window
);
CREATE TABLE rush_window_answers (
  rush_id INTEGER NOT NULL REFERENCES rush_windows(rush_id), question_id TEXT NOT NULL, t_sec REAL, sec_spent REAL,
  option TEXT, result TEXT, guess_score REAL, guess_type TEXT, PRIMARY KEY (rush_id, question_id)
);
CREATE TABLE guess_confirmations (      -- asked on the result screen for each suspected guess
  attempt_id INTEGER NOT NULL, question_id TEXT NOT NULL, asked_at TEXT,
  system_says TEXT NOT NULL, user_says TEXT NOT NULL CHECK (user_says IN
    ('blind_guess','eliminated_options','knew_it','no_reply')),
  agrees INTEGER, PRIMARY KEY (attempt_id, question_id)
);
CREATE TABLE strategy_confirmations (   -- one question per test: "did you guess to open the bonus?"
  attempt_id INTEGER PRIMARY KEY, question TEXT, user_says TEXT, asked_at TEXT
);
CREATE TABLE bonus_strategy (           -- did "guess the rest, then open bonus" pay?
  attempt_id INTEGER PRIMARY KEY, route TEXT NOT NULL,   -- rush_to_bonus | bonus_no_rush | rush_no_bonus | no_bonus
  blanks_before_rush INTEGER, random_answers INTEGER, confirmed_guesses INTEGER,
  guess_correct INTEGER, guess_wrong INTEGER, guess_marks INTEGER,
  guess_marks_expected REAL,            -- blind 1-in-4 guess at +3/-1 is worth exactly 0
  minutes_left_at_unlock REAL, bonus_attempted INTEGER, bonus_correct INTEGER, bonus_marks INTEGER,
  strategy_marks INTEGER,               -- guess_marks + bonus_marks
  minutes_used REAL,                    -- rush start -> submit
  alt_questions INTEGER, alt_marks REAL,-- expected marks if the same minutes went into solving the blanks
  gain_vs_alt REAL,                     -- strategy_marks - alt_marks : what happened
  decision_gain REAL,                   -- bonus_marks + expected guess marks - alt_marks : luck removed
  result_verdict TEXT, decision_verdict TEXT
);
CREATE TABLE insights (                 -- ready-to-show cards, text built from the numbers above
  attempt_id INTEGER, rank INTEGER, kind TEXT, tone TEXT, title TEXT, detail TEXT, evidence TEXT,
  PRIMARY KEY (attempt_id, rank)
);

-- ───────────── 4. SIMULATION ONLY ─────────────
CREATE TABLE sim_truth (
  attempt_id INTEGER, question_id TEXT, how_answered TEXT, -- solved | blind_guess | eliminated_options | blank
  planted TEXT, PRIMARY KEY (attempt_id, question_id)
);

-- ───────────── VIEWS ─────────────
CREATE VIEW v_movements AS              -- full path through the paper
SELECT v.attempt_id, v.visit_order AS step, v.enter_clock AS clock,
  LAG(q.q_no) OVER w AS from_q, q.q_no AS to_q,
  LAG(q.section) OVER w AS from_section, q.section AS to_section,
  q.q_no - LAG(q.q_no) OVER w AS jump, v.nav_method, v.visit_no, ROUND(v.spent_sec,1) AS spent_sec, v.action
FROM visits v JOIN questions q USING (question_id)
WINDOW w AS (PARTITION BY v.attempt_id ORDER BY v.visit_order);

CREATE VIEW v_question_history AS       -- readable history line per visit
SELECT v.attempt_id, q.q_no, q.section, v.visit_no, v.enter_clock AS at, ROUND(v.spent_sec,1) AS spent_sec,
  COALESCE(v.option_on_enter,'-')||' > '||COALESCE(v.option_on_leave,'-') AS option_path, v.action, v.result_on_leave, v.marks_delta
FROM visits v JOIN questions q USING (question_id) ORDER BY v.attempt_id, q.q_no, v.visit_no;

CREATE VIEW v_section_summary AS
SELECT r.attempt_id, q.section, q.is_bonus, COUNT(*) AS questions,
  SUM(r.status='correct') AS correct, SUM(r.status='wrong') AS wrong,
  SUM(r.status NOT IN ('correct','wrong')) AS blank, SUM(r.marks) AS marks,
  ROUND(1.0*SUM(r.status='correct')/NULLIF(SUM(r.status IN ('correct','wrong')),0),3) AS accuracy,
  ROUND(SUM(r.total_sec)/60,1) AS minutes
FROM responses r JOIN questions q USING (question_id) GROUP BY 1,2,3;

CREATE VIEW v_chapter_summary AS
SELECT a.user_id, q.section, q.chapter, COUNT(*) AS asked, SUM(r.status='correct') AS correct, SUM(r.status='wrong') AS wrong,
  ROUND(1.0*SUM(r.status='correct')/NULLIF(SUM(r.status IN ('correct','wrong')),0),3) AS accuracy,
  ROUND(AVG(r.time_vs_class),2) AS avg_time_vs_class, SUM(r.marks) AS marks
FROM responses r JOIN questions q USING (question_id) JOIN attempts a USING (attempt_id)
WHERE r.status<>'bonus_locked' GROUP BY 1,2,3;

CREATE VIEW v_impact_summary AS
SELECT attempt_id, trigger_type, COUNT(*) AS times, SUM(next_answered) AS next_answered,
  ROUND(1.0*SUM(next_correct)/NULLIF(SUM(next_answered),0),3) AS next_accuracy,
  ROUND(SUM(expected_accuracy*next_answered)/NULLIF(SUM(next_answered),0),3) AS expected_accuracy,
  ROUND(SUM(accuracy_impact*next_answered)/NULLIF(SUM(next_answered),0),3) AS accuracy_impact,
  ROUND(AVG(pace_impact_pct),1) AS pace_impact_pct
FROM impact_events GROUP BY 1,2;

CREATE VIEW v_impact_by_step AS         -- how many questions until recovery
SELECT e.trigger_type, t.step, COUNT(*) AS n, ROUND(AVG(t.result='correct'),3) AS accuracy,
  ROUND(AVG(t.expected_accuracy),3) AS expected, ROUND(AVG(t.result='correct')-AVG(t.expected_accuracy),3) AS impact
FROM impact_trail t JOIN impact_events e USING (impact_id) WHERE t.result<>'blank' GROUP BY 1,2;

CREATE VIEW v_last_hour_sections AS    -- same section, before vs inside the last hour: removes the section-order effect
SELECT v.attempt_id, q.section, CASE WHEN v.enter_sec>=7200 THEN 'last_hour' ELSE 'before' END AS phase,
  COUNT(*) AS solved, SUM(v.result_on_leave='correct') AS correct, ROUND(AVG(v.result_on_leave='correct'),3) AS accuracy,
  ROUND(AVG(v.spent_sec/qt.class_avg_sec),2) AS time_vs_class
FROM visits v JOIN questions q USING (question_id) JOIN question_timing qt USING (question_id) JOIN responses r ON r.attempt_id=v.attempt_id AND r.question_id=v.question_id
WHERE v.action='answered' AND r.suspected_guess=0 AND q.is_bonus=0 GROUP BY 1,2,3;

CREATE VIEW v_last_hour_trend AS       -- each 10-min slice of the final hour, all tests of a user together
SELECT a.user_id, b.start_min||'-'||b.end_min AS slice, SUM(b.solved) AS solved, SUM(b.guessed) AS guessed,
  ROUND(SUM(b.solved_accuracy*b.solved)/NULLIF(SUM(b.solved),0),3) AS solved_accuracy,
  ROUND(AVG(b.net_marks),1) AS avg_net_marks, ROUND(AVG(b.sec_no_output)/60,1) AS avg_min_no_output,
  ROUND(AVG(b.sec_bonus)/60,1) AS avg_min_bonus
FROM time_blocks b JOIN attempts a USING (attempt_id) WHERE b.in_last_hour=1 GROUP BY a.user_id, b.start_min;

CREATE VIEW v_answer_changes AS
SELECT attempt_id, change_effect, COUNT(*) AS n FROM responses
WHERE option_changes>0 AND change_effect IS NOT NULL GROUP BY 1,2;
