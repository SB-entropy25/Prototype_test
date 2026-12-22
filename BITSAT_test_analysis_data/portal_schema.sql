-- Portal additions to bitsat.db (run by build_portal.py; safe to re-run).
-- Students and class figures are DUMMY. Cutoffs are the official BITS closing scores, copied from cutoffs.py.

DROP TABLE IF EXISTS user_targets;               -- the three tables below are rebuilt from the scripts every time
DROP TABLE IF EXISTS campus_cutoffs;
DROP TABLE IF EXISTS campus_programmes;

CREATE TABLE campus_programmes (                 -- what a score buys: one row per campus x programme
  code TEXT PRIMARY KEY,                          -- PIL-CS, GOA-ECE ...
  campus TEXT NOT NULL CHECK (campus IN ('Pilani','Goa','Hyderabad')),
  programme TEXT NOT NULL,                        -- B.E. Computer Science ...
  short TEXT NOT NULL                             -- CS, ECE, EEE ...
);

CREATE TABLE campus_cutoffs (                    -- official closing score, one row per programme and year
  code TEXT NOT NULL REFERENCES campus_programmes(code),
  year INTEGER NOT NULL,                          -- BITSAT year. A mock uses the year of the paper it is based on
  cutoff INTEGER NOT NULL CHECK (cutoff BETWEEN 1 AND 390),
  source TEXT NOT NULL,
  PRIMARY KEY (code, year)
);

CREATE TABLE user_targets (                      -- the student's dream top 3, editable in the portal
  user_id TEXT NOT NULL REFERENCES users(user_id),
  pref INTEGER NOT NULL CHECK (pref BETWEEN 1 AND 3),
  code TEXT NOT NULL REFERENCES campus_programmes(code),
  PRIMARY KEY (user_id, pref)
);

CREATE TABLE IF NOT EXISTS question_tags (        -- finer tags the portal needs
  question_id TEXT PRIMARY KEY REFERENCES questions(question_id),
  subsection TEXT NOT NULL,                       -- Chemistry: Physical / Organic / Inorganic; Physics: Mechanics ...
  qtype TEXT NOT NULL,                            -- Circuit problems, Named reactions, Figure series ...
  calc_heavy INTEGER NOT NULL CHECK (calc_heavy IN (0,1))
);

CREATE TABLE IF NOT EXISTS test_patterns (        -- which real paper each mock is modelled on
  test_id INTEGER PRIMARY KEY REFERENCES tests(test_id),
  based_on TEXT NOT NULL,                         -- 'BITSAT 2025 · Session 1'
  note TEXT
);

CREATE TABLE IF NOT EXISTS question_timing (      -- how long others took on each question (DUMMY until real cohort data)
  question_id TEXT PRIMARY KEY REFERENCES questions(question_id),
  class_avg_sec INTEGER NOT NULL,                 -- mean time of all students who attempted it
  s300_avg_sec INTEGER NOT NULL                   -- mean time of students who scored 300+ in that mock
);

CREATE TABLE IF NOT EXISTS question_format (      -- how the question is asked, not what it asks (DUMMY tags)
  question_id TEXT PRIMARY KEY REFERENCES questions(question_id),
  fmt TEXT NOT NULL                               -- Direct MCQ, Statement I & II, Multi-statement, Match the list, Diagram / graph, Order / sequence
);

CREATE TABLE IF NOT EXISTS question_band (        -- how four groups of students did on each question (DUMMY, fitted to each test's real average and spread)
  question_id TEXT NOT NULL REFERENCES questions(question_id),
  band TEXT NOT NULL CHECK (band IN ('class','t25','t10','s300')),   -- whole class, top 25%, top 10%, scored 300+
  p_right REAL NOT NULL,                          -- share of the group that got it right
  p_wrong REAL NOT NULL,                          -- share that got it wrong (the rest left it blank)
  avg_sec INTEGER NOT NULL,
  PRIMARY KEY (question_id, band)
);
