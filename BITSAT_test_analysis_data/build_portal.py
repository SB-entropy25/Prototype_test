"""Adds the portal tables to bitsat.db and writes ../portal/data.js for the analysis page.
   Standard library only, no internet.      python build_portal.py
   Students, scores and class figures are DUMMY data. Cutoffs are the official closing scores of the year each paper is based on (cutoffs.py)."""
import sqlite3, json, math, random, pathlib, sys, statistics as st
from collections import Counter, defaultdict

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import bonus_call as bc          # the bonus decision lives there, and only there
import cutoffs as CO             # official closing scores, year by year
import time_rules as TR          # too slow / too fast: the class and the student's own average, never a fixed time
DB = HERE / 'bitsat.db'
OUT = HERE.parent / 'portal' / 'data.js'
DEMO = [2, 5, 6]                 # attempts shown in the portal as Mock 1, 2, 3 (rising 194 -> 221 -> 254)
LAST45 = 135 * 60                # last 45 minutes start here (sec)
PHASES = [('start', 'Smart start', 0, 30), ('settle', 'Settling in', 30, 60), ('middle', 'The long middle', 60, 120),
          ('push', 'Second-last 30', 120, 150), ('final', 'Final 30', 150, 180)]

# ── reference data ──────────────────────────────────────────────────────────
TARGETS = ['PIL-CS', 'HYD-CS', 'GOA-ECE']
PATTERNS = {1:'BITSAT 2024 · Session 1',2:'BITSAT 2024 · Session 2',3:'BITSAT 2025 · Session 1',4:'BITSAT 2025 · Session 2',
            5:'BITSAT 2023 · Session 1',6:'BITSAT 2025 · Session 2',7:'BITSAT 2026 · Session 1',8:'BITSAT 2024 · Session 1',
            9:'BITSAT 2026 · Session 2',10:'BITSAT 2026 · Session 1'}

YEAR = {k: int(v.split()[1]) for k, v in PATTERNS.items()}      # a mock is judged by the cutoffs of its own paper's year

SUB = {  # chapter -> subsection
 **{c:'Mechanics' for c in ['Kinematics','Laws of Motion','Work Power Energy','Rotational Motion','Gravitation','Fluids']},
 **{c:'Heat & Waves' for c in ['Thermodynamics','SHM and Waves']},
 **{c:'Electricity & Magnetism' for c in ['Electrostatics','Current Electricity','Magnetism','EMI and AC']},
 **{c:'Optics & Modern' for c in ['Ray Optics','Wave Optics','Modern Physics','Semiconductors']},
 **{c:'Physical (PC)' for c in ['Mole Concept','Atomic Structure','Thermochemistry','Equilibrium','Electrochemistry','Chemical Kinetics','Solutions']},
 **{c:'Inorganic (IOC)' for c in ['Chemical Bonding','Periodic Table','d and f Block','Coordination Compounds','p Block']},
 **{c:'Organic (OC)' for c in ['GOC','Hydrocarbons','Alcohols and Ethers','Carbonyl Compounds','Amines','Biomolecules']},
}
MATH_SUB = {'Algebra':['Quadratic Equations','Complex Numbers','Sequences and Series','Binomial Theorem','Permutations and Combinations','Probability','Matrices and Determinants'],
            'Calculus':['Limits and Continuity','Differentiation','Applications of Derivatives','Indefinite Integration','Definite Integration','Differential Equations'],
            'Coordinate & 3D':['Straight Lines','Circles','Conic Sections','Vectors','3D Geometry'],'Trig & Stats':['Trigonometry','Statistics']}
for k, v in MATH_SUB.items(): SUB.update({c: k for c in v})

def qtype(sec, ch, r):
    if sec == 'Physics':
        return {'Current Electricity':'Circuit problems','EMI and AC':r.choice(['Circuit problems','AC & induction']),
                'Rotational Motion':'Rolling & torque','Electrostatics':'Field & potential','Magnetism':'Field & force',
                'Modern Physics':'Formula-direct','Semiconductors':'Formula-direct','Ray Optics':'Optics diagrams','Wave Optics':'Optics diagrams',
                'Thermodynamics':'Graph-based','SHM and Waves':'Graph-based'}.get(ch, 'Mechanics numericals')
    if sec == 'Chemistry':
        if ch in ('Carbonyl Compounds','Alcohols and Ethers','Amines','Hydrocarbons'): return r.choice(['Named reactions','Named reactions','Reagent → product'])
        return {'GOC':'Stability & acidity order','Biomolecules':'NCERT fact recall','Coordination Compounds':'Isomerism & CFT',
                'Chemical Bonding':'Hybridisation & shape','p Block':'NCERT fact recall','d and f Block':'NCERT fact recall',
                'Periodic Table':'Trends & order'}.get(ch, 'PC numericals')
    if sec == 'English':
        return {'Synonyms and Antonyms':'Vocabulary','Reading Comprehension':'Reading comprehension'}.get(ch, 'Grammar & usage')
    if sec == 'Logical Reasoning':
        return {'Figure Pattern':'Figure series','Number Series':'Series & coding','Analogy':'Series & coding','Coding Decoding':'Series & coding'}.get(ch, 'Verbal logic')
    return {'Permutations and Combinations':'Counting & probability','Probability':'Counting & probability','Conic Sections':'Conics & circles',
            'Circles':'Conics & circles','Definite Integration':'Integration','Indefinite Integration':'Integration',
            'Matrices and Determinants':'Matrices','Vectors':'Vectors & 3D','3D Geometry':'Vectors & 3D'}.get(ch, 'Formula-direct maths')

def calc_heavy(sec, sub, qt, r):
    p = {'Physics':.65,'Mathematics':.55,'English':0,'Logical Reasoning':.15}.get(sec)
    if sec == 'Chemistry': p = .8 if sub == 'Physical (PC)' else .05
    if qt in ('Circuit problems','PC numericals','Integration'): p = .9
    if qt in ('Formula-direct','NCERT fact recall','Vocabulary'): p = .15 if sec != 'English' else 0
    return int(r.random() < p)

FORMATS = {  # section -> weights for how a question is asked
 'Physics': {'Direct MCQ':50,'Diagram / graph':22,'Statement I & II':12,'Multi-statement':8,'Match the list':8},
 'Chemistry': {'Direct MCQ':44,'Statement I & II':16,'Multi-statement':16,'Match the list':12,'Order / sequence':12},
 'English': {'Direct MCQ':70,'Order / sequence':30},
 'Logical Reasoning': {'Direct MCQ':50,'Multi-statement':20,'Order / sequence':30},
 'Mathematics': {'Direct MCQ':70,'Diagram / graph':12,'Statement I & II':10,'Multi-statement':8}}
BANDS = {  # band -> (target score, typical bonus inside it, share of easy/medium/hard attempted, how far its time sits from class towards 300+)
 'class': (lambda a, sd: a, 1, (.93, .84, .66), 0), 't25': (lambda a, sd: a + 1.271 * sd, 5, (.98, .94, .82), .35),
 't10': (lambda a, sd: a + 1.755 * sd, 9, (.99, .97, .88), .65), 's300': (lambda a, sd: 314, 17, (.995, .985, .94), 1)}
sig = lambda z: 1 / (1 + math.exp(-z))
logit = lambda p: math.log(p / (1 - p))
phi = lambda z: .5 * (1 + math.erf(z / 2 ** .5))

def solve_shift(qs, base, att, want):
    """qs: [(id, difficulty index)]. The one ability shift that makes the group's main-paper total equal `want`."""
    score = lambda sh: sum(att[d] * (4 * min(.985, sig(base[k] + sh)) - 1) for k, d in qs)
    lo, hi = -6, 9
    for _ in range(50):
        mid = (lo + hi) / 2
        if score(mid) < want: lo = mid
        else: hi = mid
    return lo

STEP_UP, LADDER_UP = 20, 2      # "next target" = your score + 20, or 2 cutoffs above the campus you are predicted, whichever is higher
def next_target(score, year):
    L = CO.ladder(year); up = sorted({c[0] for c in L if c[0] > score})      # the same ladder the page predicts from
    two = up[min(LADDER_UP, len(up)) - 1] if up else None
    goal = max(score + STEP_UP, two or 0)
    name = lambda v: max(c for c in L if c[0] == v)[2]      # same score at two campuses: the first one in the list
    opens = [v for v in up if v <= goal]
    return dict(score=goal, plus=score + STEP_UP, two=two, two_code=name(two) if two else None, why='cutoff' if two and two > score + STEP_UP else 'plus', opens=name(max(opens)) if opens else None)

def target_group(B, main, avg, sd, goal):
    """The students who score `goal`, question by question: read off between the two nearest known groups, so their total is exactly `goal`."""
    known = sorted((BANDS[b][0](avg, sd), b) for b in BANDS)
    lo = max((k for k in known if k[0] <= goal), default=None); hi = min((k for k in known if k[0] > goal), default=None)
    bon = {b: BANDS[b][1] for b in BANDS}
    if lo and hi:
        w = (goal - lo[0]) / (hi[0] - lo[0]); mix = lambda f: (1 - w) * f(lo[1]) + w * f(hi[1])
        return {x['question_id']: {k: mix(lambda b: B[b][x['question_id']][k]) for k in ('p_right', 'p_wrong', 'avg_sec')} for x in main}, mix(lambda b: bon[b])
    edge = (lo or hi)[1]; ref = B[edge]; ix = {'Easy': 0, 'Medium': 1, 'Hard': 2}; att = BANDS[edge][2]      # above the 300+ group or below the class average
    bonus = min(33, bon[edge] + .25 * (goal - (lo or hi)[0])) if lo else max(0, bon[edge] - 1)
    base = {x['question_id']: logit(min(.985, max(.02, ref[x['question_id']]['p_right'] / att[ix[x['difficulty']]]))) for x in main}
    sh = solve_shift([(x['question_id'], ix[x['difficulty']]) for x in main], base, att, goal - bonus)
    out = {}
    for x in main:
        k = x['question_id']; a, p = att[ix[x['difficulty']]], min(.985, sig(base[k] + sh)); out[k] = dict(p_right=a * p, p_wrong=a * (1 - p), avg_sec=ref[k]['avg_sec'])
    return out, bonus

def setup_bands(cx):
    """Per-question results for 4 groups. One shift per group and test, solved so the group's total equals its target score."""
    rows, dx = [], {'Easy': 0, 'Medium': 1, 'Hard': 2}
    for tid, avg, sd in cx.execute('SELECT test_id, cohort_avg, cohort_sd FROM tests').fetchall():
        qs = cx.execute('''SELECT question_id, is_bonus, difficulty, cohort_accuracy, class_avg_sec, s300_avg_sec FROM questions JOIN question_timing USING(question_id) WHERE test_id=?''', (tid,)).fetchall()
        for band, (target, bon, att, near) in BANDS.items():
            base = {q[0]: logit(min(.95, max(.05, q[3]))) + random.Random(f'band-{band}-{q[0]}').gauss(0, .25) for q in qs}
            lo = solve_shift([(q[0], dx[q[2]]) for q in qs if not q[1]], base, att, target(avg, sd) - bon)
            for q in qs:
                p, a = min(.985, sig(base[q[0]] + lo)), att[dx[q[2]]]
                rows.append((q[0], band, round(a * p, 4), round(a * (1 - p), 4), round(q[4] - near * (q[4] - q[5]))))
    cx.executemany('INSERT INTO question_band VALUES (?,?,?,?,?)', rows)

def setup(cx):
    cx.executescript((HERE / 'portal_schema.sql').read_text(encoding='utf-8'))
    for t in ('question_tags','test_patterns','question_timing','question_format','question_band'): cx.execute(f'DELETE FROM {t}')
    cx.executemany('INSERT INTO campus_programmes VALUES (?,?,?,?)', [p[:4] for p in CO.PROGRAMMES])
    cx.executemany('INSERT INTO campus_cutoffs VALUES (?,?,?,?)', [(p[0], y, v, CO.SOURCE) for p in CO.PROGRAMMES for y, v in p[4].items()])
    cx.executemany('INSERT INTO user_targets VALUES (?,?,?)', [('A', i + 1, c) for i, c in enumerate(TARGETS)])
    cx.executemany('INSERT INTO test_patterns VALUES (?,?,?)', [(k, v, 'mock modelled on memory-based paper') for k, v in PATTERNS.items()])
    rows = []
    for qid, sec, ch in cx.execute('SELECT question_id, section, chapter FROM questions'):
        r = random.Random('tag-' + qid); sub = SUB.get(ch, sec); qt = qtype(sec, ch, r)
        rows.append((qid, sub, qt, calc_heavy(sec, sub, qt, r)))
    cx.executemany('INSERT INTO question_tags VALUES (?,?,?,?)', rows)
    tm = []   # dummy class / 300+ timings: class is slower than ideal, more so on hard or low-accuracy questions; 300+ sits between topper and class
    for qid, d, ideal, top, ca in cx.execute('SELECT question_id, difficulty, ideal_sec, topper_avg_sec, cohort_accuracy FROM questions'):
        r = random.Random('time-' + qid)
        cls = round(ideal * r.uniform(1.0, 1.3) * {'Easy': 1.0, 'Medium': 1.1, 'Hard': 1.25}[d] * (1 + (.6 - ca) * .4))
        cls = max(cls, top + 6)
        tm.append((qid, cls, round(top + (cls - top) * r.uniform(.3, .5))))
    cx.executemany('INSERT INTO question_timing VALUES (?,?,?)', tm)
    fm = []
    for qid, sec, ch in cx.execute('SELECT question_id, section, chapter FROM questions'):
        w = FORMATS[sec]; r = random.Random('fmt-' + qid)
        fm.append((qid, 'Diagram / graph' if ch == 'Figure Pattern' else r.choices(list(w), list(w.values()))[0]))
    cx.executemany('INSERT INTO question_format VALUES (?,?)', fm)
    setup_bands(cx)
    cx.commit()

# ── per-test analysis ───────────────────────────────────────────────────────
def acc(c, w): return round(c / (c + w), 3) if c + w else None

BONUS_SECTIONS = ('Physics', 'Chemistry', 'Mathematics', 'Logical Reasoning')      # 3 bonus questions each (exam_rules), no English
WHAT_IF = (.45, .55, .65, .75, .85)      # other accuracies the page can try

def analyse(cx, i, past):
    q = lambda s, *a: [dict(r) for r in cx.execute(s, a)]
    one = lambda s, *a: (q(s, *a) or [None])[0]
    a = one('SELECT * FROM attempts WHERE attempt_id=?', i)
    t = one('SELECT t.*, p.based_on FROM tests t LEFT JOIN test_patterns p USING(test_id) WHERE test_id=?', a['test_id'])
    s = one('SELECT * FROM attempt_summary WHERE attempt_id=?', i)
    Q = {r['question_id']: r for r in q('''SELECT q.*, g.subsection, g.qtype, g.calc_heavy, f.fmt, qt.class_avg_sec, qt.s300_avg_sec, r.status, r.marks, r.total_sec, r.visits,
            r.option_changes, r.change_effect, r.suspected_guess, r.first_answer_sec, r.time_bucket, r.mistake_type,
            r.final_option, r.marked_at_end, r.first_seen_sec, r.last_answer_sec FROM questions q JOIN question_tags g USING(question_id) JOIN question_format f USING(question_id) JOIN question_timing qt USING(question_id)
            JOIN responses r ON r.question_id=q.question_id AND r.attempt_id=? WHERE q.test_id=?''', i, a['test_id'])}
    V = q('SELECT * FROM visits WHERE attempt_id=? ORDER BY visit_order', i)
    main = [x for x in Q.values() if not x['is_bonus']]
    done = lambda x: x['status'] in ('correct', 'wrong')

    # sections incl. chemistry split (the "scoreable" view)
    def block(xs):
        c = sum(x['status'] == 'correct' for x in xs); w = sum(x['status'] == 'wrong' for x in xs)
        return dict(n=len(xs), correct=c, wrong=w, blank=len(xs) - c - w, acc=acc(c, w), marks=3 * c - w,
                    lost=4 * w + 3 * (len(xs) - c - w), minutes=round(sum(x['total_sec'] for x in xs) / 60, 1))
    zones = []
    for name, f in [('English', lambda x: x['section'] == 'English'), ('Logical Reasoning', lambda x: x['section'] == 'Logical Reasoning'),
                    ('Inorganic (IOC)', lambda x: x['subsection'] == 'Inorganic (IOC)'), ('Organic (OC)', lambda x: x['subsection'] == 'Organic (OC)'),
                    ('Physical (PC)', lambda x: x['subsection'] == 'Physical (PC)'), ('Physics', lambda x: x['section'] == 'Physics'),
                    ('Mathematics', lambda x: x['section'] == 'Mathematics')]:
        zones.append(dict(name=name, **block([x for x in main if f(x)])))

    # question types
    types = defaultdict(list)
    for x in main: types[(x['section'], x['qtype'])].append(x)
    qtypes = sorted([dict(section=k[0], type=k[1], **block(v)) for k, v in types.items() if sum(map(done, v)) >= 2],
                    key=lambda d: (-d['n'], d['type']))

    # calculation-heavy, easy
    calc = block([x for x in main if x['calc_heavy']]); noncalc = block([x for x in main if not x['calc_heavy']])
    calc['avg_sec'] = round(st.mean([x['total_sec'] for x in main if x['calc_heavy'] and done(x)] or [0]))
    noncalc['avg_sec'] = round(st.mean([x['total_sec'] for x in main if not x['calc_heavy'] and done(x)] or [0]))
    easy = [x for x in main if x['difficulty'] == 'Easy']
    easy_wrong = [x['q_no'] for x in easy if x['status'] == 'wrong']; easy_blank = [x['q_no'] for x in easy if not done(x)]

    # time: overtime vs YOUR average for that section, and what it did to the next 2 questions
    sec_avg = {sec: st.mean(x['class_avg_sec'] for x in main if x['section'] == sec) for sec in dict.fromkeys(x['section'] for x in main)}      # a subject never opened: the class average stands in
    sec_avg.update(TR.own_average([(x['section'], x['total_sec'], x['class_avg_sec']) for x in main if x['visits']]))
    # overtime = either rule: over 2x YOUR average for that subject, or over 1.75x the CLASS average for that exact question
    OT_YOU, OT_CLASS = TR.OVER_YOU, TR.OVER_CLASS
    def ot_reason(x, sec_spent): return TR.overtime(sec_spent, sec_avg[x['section']], x['class_avg_sec'])
    def ot_limit(x): return TR.limit(sec_avg[x['section']], x['class_avg_sec'])
    def hasty(x): return TR.rushed(x['total_sec'], sec_avg[x['section']], x['class_avg_sec'])
    for x in main: x['path'] = []
    for m in q('SELECT question_id, from_option, to_option FROM option_moves WHERE attempt_id=? ORDER BY t_sec', i): Q[m['question_id']].setdefault('path', []).append(m['to_option'])
    for x in main: x['otr'] = ot_reason(x, x['total_sec']) if x['visits'] else None
    over = [x for x in main if x['otr']]
    first = [v for v in V if v['visit_no'] == 1 and not Q[v['question_id']]['is_bonus']]
    base_ans = [v for v in first if v['action'] == 'answered']
    base_acc = acc(sum(v['result_on_leave'] == 'correct' for v in base_ans), sum(v['result_on_leave'] == 'wrong' for v in base_ans))
    base_skip = round(sum(v['action'] != 'answered' for v in first) / len(first), 3)
    nxt, panic = [], []
    for k, v in enumerate(first):
        qq = Q[v['question_id']]
        if not ot_reason(qq, v['spent_sec']): continue
        for y in first[k + 1:k + 3]:
            nxt.append(y); qy = Q[y['question_id']]
            easyish = qy['difficulty'] == 'Easy' or qy['cohort_accuracy'] >= .55
            skipped = y['action'] != 'answered' and not TR.worked_on(y['spent_sec'], qy['class_avg_sec'])
            rushed = y['action'] == 'answered' and y['result_on_leave'] == 'wrong' and y['spent_sec'] < TR.PANIC_YOU * sec_avg[qy['section']]
            if easyish and (skipped or rushed):
                panic.append(dict(kind='skipped' if skipped else 'rushed', after=qq['q_no'], after_sec=round(v['spent_sec']), q=qy['q_no'], section=qy['section'], chapter=qy['chapter'],
                                  difficulty=qy['difficulty'], glance_sec=round(y['spent_sec']), cohort=round(100 * qy['cohort_accuracy']),
                                  final=qy['status']))
    na = [y for y in nxt if y['action'] == 'answered']
    ripple = dict(triggers=sum(1 for v in first if ot_reason(Q[v['question_id']], v['spent_sec'])), next_n=len(nxt),
                  next_acc=acc(sum(y['result_on_leave'] == 'correct' for y in na), sum(y['result_on_leave'] == 'wrong' for y in na)),
                  next_skip=round(sum(y['action'] != 'answered' for y in nxt) / len(nxt), 3) if nxt else None,
                  base_acc=base_acc, base_skip=base_skip, n_ans=len(na))
    # the next two may simply be harder: shift the expectation by how the class did on them
    coh = lambda vs: st.mean(Q[y['question_id']]['cohort_accuracy'] for y in vs) if vs else 0
    ripple['expected'] = round(min(.98, max(.05, base_acc + coh(na) - coh(base_ans))), 3) if na and base_acc is not None else None
    overtime = dict(n=len(over), minutes=round(sum(x['total_sec'] for x in over) / 60), acc=acc(sum(x['status'] == 'correct' for x in over), sum(x['status'] == 'wrong' for x in over)),
                    marks=sum(x['marks'] for x in over), qs=[x['q_no'] for x in sorted(over, key=lambda x: -x['total_sec'] / x['class_avg_sec'])],
                    sec_avg={k: round(v) for k, v in sec_avg.items()}, rule_you=OT_YOU, rule_class=OT_CLASS,
                    by_you=sum(x['otr'] == 'you' for x in over), by_class=sum(x['otr'] == 'class' for x in over), by_both=sum(x['otr'] == 'both' for x in over),
                    excess_min=round(sum(x['total_sec'] - ot_limit(x) for x in over) / 60, 1))

    # speed: marks per minute by section, first look
    speed = []
    for sec in ['English', 'Logical Reasoning', 'Chemistry', 'Physics', 'Mathematics']:
        xs = [x for x in main if x['section'] == sec]; mins = sum(x['total_sec'] for x in xs) / 60
        speed.append(dict(section=sec, marks=sum(x['marks'] for x in xs), minutes=round(mins, 1), per_min=round(sum(x['marks'] for x in xs) / mins, 2) if mins else 0))

    # last 45 minutes: rush, bonus, recheck loop
    rush = one("SELECT * FROM rush_windows WHERE attempt_id=? AND status='RUSH' ORDER BY random_answers DESC", i)
    rush_q = [r['question_id'] for r in q('SELECT question_id FROM rush_window_answers WHERE rush_id=?', rush['rush_id'])] if rush else []
    bs = one('SELECT * FROM bonus_strategy WHERE attempt_id=?', i)
    end_main = s['bonus_unlock_sec'] or s['submit_sec']      # main paper stays open until the bonus is opened (then it locks) or the bell
    zone = [v for v in V if LAST45 <= v['enter_sec'] < end_main and not Q[v['question_id']]['is_bonus']]
    is_new = lambda v: v['action'] == 'answered' and v['question_id'] not in rush_q      # quick guesses are not "solving new"
    is_old = lambda v: bool(v['option_on_enter'])
    first_ans = lambda x: x['first_answer_sec'] if x['first_answer_sec'] else 1e9
    blanks_after = lambda sec: sum(first_ans(x) > sec for x in main)
    # ── bonus: go or stay? one state per minute, then one verdict (rules in bonus_call.py) ──
    real = [x for x in main if done(x) and not x['suspected_guess']]
    share = lambda xs: sum(x['status'] == 'correct' for x in xs) / len(xs) if xs else .5
    by_sec = {k: [x for x in real if x['section'] == k] for k in BONUS_SECTIONS}
    acc_today, acc_bonus = share(real), st.mean(share(v) for v in by_sec.values())
    past.append((acc_today, acc_bonus))                       # only mocks up to this one: the advice never uses the future
    sec_q = st.mean(st.mean([x['total_sec'] for x in v] or [x['class_avg_sec'] for x in main if x['section'] == k]) for k, v in by_sec.items())
    prof = bc.profile(acc_today, st.mean(z[0] for z in past), acc_bonus, st.mean(z[1] for z in past), sec_q)
    quick = lambda v: v['action'] == 'answered' and Q[v['question_id']]['suspected_guess']
    seen_at = lambda x: 1e9 if x['first_seen_sec'] is None else x['first_seen_sec']
    mainV = [v for v in V if not Q[v['question_id']]['is_bonus']]
    F = []
    for m in range(105, 181):
        t1 = m * 60; W = [v for v in mainV if t1 - 60 * bc.WINDOW < v['leave_sec'] <= t1]; O = [v for v in W if is_old(v)]
        F.append(dict(min=m, seen=sum(seen_at(x) <= t1 for x in main), unseen=sum(seen_at(x) > t1 for x in main), blanks=blanks_after(t1),
                      new=sum(v['action'] == 'answered' and not quick(v) for v in W), old=len(O), old_min=round(sum(v['spent_sec'] for v in O) / 60, 1),
                      fix=sum(v['marks_delta'] == 4 for v in O), broke=sum(v['marks_delta'] == -4 for v in O), old_net=sum(v['marks_delta'] for v in O),
                      guessed=sum(bool(x['suspected_guess']) and (x['last_answer_sec'] or 1e9) <= t1 for x in main), after=sum(v['marks_delta'] for v in V if v['leave_sec'] > t1)))
    opened = s['bonus_unlock_sec'] / 60 if s['bonus_unlock_sec'] else None
    if opened and rush and rush['start_sec'] / 60 <= opened: opened = rush['start_sec'] / 60      # you decided when the guesses started
    ver = bc.judge(F, prof, None if opened is None else int(opened), s['bonus_score'])
    show = [f for f in F if f['min'] >= 120 and (opened is None or f['min'] <= opened)]
    def lane(pr): return dict(tier=pr['tier'], p=round(pr['p'], 3), each=round(pr['each'], 2), per10=round(pr['per10'], 1), line=round(bc.DRY * pr['per10'], 1), need=round(pr['need_min']),
                              rows=[[d['code'], d['fits'], round(d['jump']), round(d['window'], 1), int(d['dry'])] for d in bc.walk(show, pr)])
    seen110 = next((f['min'] for f in F if f['seen'] >= bc.SEEN), None)
    if seen110 == F[0]['min']: seen110 = math.ceil(sorted(map(seen_at, main))[bc.SEEN - 1] / 60)
    stay = ver['at']['after'] if opened is None and ver['go'] else bs['alt_marks'] if opened is not None and bs['alt_marks'] is not None else bc.stay_value(ver['at'], prof)
    slim = lambda d: None if d is None else {k: round(v, 1) if isinstance(v, float) else v for k, v in d.items()}
    at_rush = bc.decide(next(f for f in F if f['min'] == int(rush['start_sec'] / 60)), prof) if rush and F[0]['min'] <= rush['start_sec'] / 60 < 180 else None
    call = dict(verdict=ver['verdict'], gain=round(ver['gain']), stay=round(stay), at=slim(ver['at']), go=slim(ver['go']), decided=None if opened is None else int(opened),
                today=round(acc_today, 3), avg=round(prof['avg'], 3), mocks=len(past), bonus_today=round(acc_bonus, 3), p=round(prof['p'], 3), tier=prof['tier'], each=round(prof['each'], 2), sec_q=round(sec_q),
                per10=round(prof['per10'], 1), need=round(prof['need_min']), latest=int(180 - prof['need_min'] - 1), seen110=seen110,
                dry_new=math.ceil(bc.DRY * prof['per10'] / max(.2, bc.value(acc_today))), rush_fits=at_rush and at_rush['fits'],
                bars=dict(strong=bc.STRONG, decent=bc.DECENT, seen=bc.SEEN, left=bc.EARLY_LEFT, fit=bc.MIN_FIT, tired=bc.TIRED),
                rows=[[f[k] for k in ('min', 'seen', 'unseen', 'blanks', 'new', 'old', 'fix', 'broke')] for f in show],
                lanes={'you': lane(prof), **{str(round(100 * w)): lane(bc.profile(w, w, w, w, sec_q)) for w in WHAT_IF}})
    # recheck loop ("saturation"): earliest moment in the last 45 min after which old answers get
    # at least twice the visits that new questions get (and at least 6 of them)
    loop_t = None
    for v in zone:
        rest = [y for y in zone if y['enter_sec'] >= v['enter_sec']]
        n_new, n_old = sum(map(is_new, rest)), sum(map(is_old, rest))
        if n_old >= 6 and n_old >= 2 * max(1, n_new): loop_t = v['enter_sec']; break
    t0 = loop_t if loop_t is not None else LAST45
    late = [v for v in zone if v['enter_sec'] >= t0]
    new_ans, revisits = [v for v in late if is_new(v)], [v for v in late if is_old(v)]
    changes = [v for v in late if v['action'] == 'changed']
    right = lambda o, v: o == Q[v['question_id']]['correct_option']
    eff = Counter(f"{'correct' if right(v['option_on_enter'], v) else 'wrong'}>{v['result_on_leave']}" for v in changes)
    zr = [v for v in zone if is_old(v)]
    old_min = sum(v['spent_sec'] for v in revisits) / 60
    # rechecks are judged by what they changed, not by how many there were
    per_min = prof['per10'] / 10
    def ledger(vs):
        mins, net = sum(v['spent_sec'] for v in vs) / 60, sum(v['marks_delta'] for v in vs)
        return dict(n=len(vs), qs=len({v['question_id'] for v in vs}), minutes=round(mins, 1), net=net, fixed=sum(v['marks_delta'] == 4 for v in vs), broke=sum(v['marks_delta'] == -4 for v in vs),
                    still=sum(v['action'] == 'changed' and v['marks_delta'] == 0 for v in vs), per10=round(10 * net / mins, 1) if mins else 0, grade=bc.recheck_grade(net, mins, per_min))
    grade = ledger(revisits)['grade']
    level = None if loop_t is None or grade not in ('dry', 'hurt') else 'strong' if len(revisits) >= 15 or grade == 'hurt' else 'mild'
    recheck = dict(on=level is not None, level=level, late=ledger(revisits), last45=ledger(zr), new_min=round(sum(v['spent_sec'] for v in new_ans) / 60, 1), start_min=round(t0 / 60), start_sec=round(t0), end_sec=round(end_main), window_min=round((end_main - t0) / 60),
                   new_answers=len(new_ans), unique_old=len({v['question_id'] for v in revisits}), new_marks=sum(v['marks_delta'] for v in new_ans),
                   revisits=len(revisits), revisit_min=round(sum(v['spent_sec'] for v in revisits) / 60, 1), changes=len(changes),
                   guesses_inside=sum(v['action'] == 'answered' and v['question_id'] in rush_q for v in late),
                   change_marks=sum(v['marks_delta'] for v in changes), change_effects=dict(eff), blanks_at_end=s['unattempted'],
                   qs=sorted({Q[v['question_id']]['q_no'] for v in revisits}), change_qs=[Q[v['question_id']]['q_no'] for v in changes],
                   all45=dict(revisits=len(zr), minutes=round(sum(v['spent_sec'] for v in zr) / 60, 1), changes=sum(v['action'] == 'changed' for v in zr),
                              new=sum(map(is_new, zone)), net=sum(v['marks_delta'] for v in zr)))
    # after the guess burst: did you finish the job?
    after_rush = None
    if rush:
        ar = [v for v in zone if v['enter_sec'] > rush['start_sec'] and is_old(v)]
        after_rush = dict(revisits=len(ar), minutes=round(sum(v['spent_sec'] for v in ar) / 60, 1), changes=sum(v['action'] == 'changed' for v in ar),
                          net=sum(v['marks_delta'] for v in ar), blanks=s['unattempted'])
    rush_d = None
    if rush:
        rush_d = dict(n=rush['random_answers'], start=rush['start_clock'], mins_left=rush['minutes_left_at_start'], avg_sec=rush['avg_sec'],
                      correct=rush['correct'], wrong=rush['wrong'], net=rush['net_marks'], same_option=rush['most_used_option'],
                      same_share=rush['most_used_option_share'], qs=[Q[x]['q_no'] for x in rush_q], led_to_bonus=rush['led_to_bonus'])
    bonus = dict(unlocked=bool(s['bonus_unlocked']), mins_left=bs['minutes_left_at_unlock'], attempted=bs['bonus_attempted'],
                 correct=bs['bonus_correct'], marks=s['bonus_score'], route=bs['route'], strategy=bs['strategy_marks'],
                 alt=bs['alt_marks'], gain=bs['gain_vs_alt'], verdict=bs['result_verdict'], blanks_left=s['unattempted'], opened_min=round(s['bonus_unlock_sec'] / 60) if s['bonus_unlock_sec'] else None)

    # minute-by-minute track for the timeline strip
    track = []
    for v in V:
        x = Q[v['question_id']]
        kind = ('bonus' if x['is_bonus'] else 'rush' if v['question_id'] in rush_q and v['action'] == 'answered' else
                'change' if v['action'] == 'changed' else 'answer' if v['action'] == 'answered' else 'recheck' if v['option_on_enter'] else 'skip')
        track.append([round(v['enter_sec']), round(v['spent_sec']), kind, v['result_on_leave'][0], x['q_no']])

    # ── the 3 hours in phases: what got attempted, and how well ──
    phases = []
    for key, name, lo, hi in PHASES:
        win = [v for v in V if lo * 60 <= v['leave_sec'] < hi * 60 + (1 if hi == 180 else 0)]
        new = [v for v in win if v['action'] == 'answered']
        nm = [v for v in new if not Q[v['question_id']]['is_bonus']]
        nb = [v for v in new if Q[v['question_id']]['is_bonus']]
        by_d = {d: dict(n=sum(Q[v['question_id']]['difficulty'] == d for v in nm),
                        c=sum(Q[v['question_id']]['difficulty'] == d and v['result_on_leave'] == 'correct' for v in nm)) for d in ('Easy', 'Medium', 'Hard')}
        c_ = sum(v['result_on_leave'] == 'correct' for v in nm)
        phases.append(dict(key=key, name=name, start=lo, end=hi, attempted=len(nm), correct=c_, wrong=len(nm) - c_, acc=acc(c_, len(nm) - c_),
                           guessed=sum(Q[v['question_id']]['suspected_guess'] for v in nm), diff=by_d,
                           bonus=len(nb), bonus_correct=sum(v['result_on_leave'] == 'correct' for v in nb),
                           changes=sum(v['action'] == 'changed' for v in win), marks=sum(v['marks_delta'] for v in win),
                           pace=round(len(new) / (hi - lo) * 10, 1)))
    # ── two rounds, subject by subject: quick ones first, long ones on the way back ──
    slow_look = lambda x, sec: sec > TR.full_look(sec_avg[x['section']], x['class_avg_sec'])      # left it, but only after a full question's worth of time
    vis_of = defaultdict(list)
    for v in mainV: vis_of[v['question_id']].append(v)
    rounds = []
    for sec in [z.strip() for z in a['section_order'].split('>')]:
        xs = [x for x in main if x['section'] == sec and vis_of[x['question_id']]]
        one_go = [x for x in xs if vis_of[x['question_id']][0]['action'] == 'answered' and not x['suspected_guess']]
        left = [x for x in xs if vis_of[x['question_id']][0]['action'] != 'answered']
        back = [x for x in left if done(x) and not x['suspected_guess']]
        look = lambda x: vis_of[x['question_id']][0]['spent_sec']
        again = lambda x: sum(v['spent_sec'] for v in vis_of[x['question_id']][1:])
        right = lambda vs: sum(x['status'] == 'correct' for x in vs)
        m1, m2 = sum(map(look, one_go)) / 60, sum(map(again, back)) / 60
        r1 = sum(vis_of[x['question_id']][0]['marks_delta'] for x in one_go); r2 = 4 * right(back) - len(back)
        stuck = [x for x in one_go if look(x) > ot_limit(x)]; slow = [x for x in left if slow_look(x, look(x))]
        lost = len(left) - len(back)              # left, then guessed or blank
        if lost >= 3 and lost > len(back): g = 'unfinished'
        elif len(back) >= 3: g = 'worked' if r2 > 0 and 2 * right(back) >= len(back) else 'little' if r2 > 0 else 'nogain'
        else: g = 'fought' if len(stuck) >= 2 else 'one'
        rounds.append(dict(sec=sec, n=len(xs), one=len(one_go), one_right=sum(vis_of[x['question_id']][0]['result_on_leave'] == 'correct' for x in one_go), one_min=round(m1, 1), one_marks=r1,
                           left=len(left), back=len(back), back_right=right(back), back_min=round(m2, 1), back_marks=r2, heavy=sum(bool(x['calc_heavy']) or x['difficulty'] == 'Hard' for x in back),
                           guessed=sum(bool(x['suspected_guess']) for x in left), blank=sum(not done(x) for x in left), grade=g, at=round(min((vis_of[x['question_id']][1]['enter_sec'] for x in back), default=0)),
                           qs=[x['q_no'] for x in back], lost_qs=[x['q_no'] for x in left if x not in back], stuck=[x['q_no'] for x in stuck], stuck_over=round(sum(look(x) - ot_limit(x) for x in stuck) / 60, 1),
                           stuck_right=right(stuck), slow=[x['q_no'] for x in slow], slow_min=round(sum(map(look, slow)) / 60, 1), slow_right=right(slow)))

    # ── confusion: reopening is fine. A second full fight that ends in overtime, or going back and forth between options, is not ──
    FIRST, AGAIN, FLIPS = .5, .75, 2             # shares of the class average for that question / option changes
    for x in main:
        vs, k = vis_of[x['question_id']], None
        tried = next((n for n, v in enumerate(vs) if v['spent_sec'] >= FIRST * x['class_avg_sec']), None)
        x['fight'] = [round(vs[tried]['spent_sec']), round(sum(v['spent_sec'] for v in vs[tried + 1:]))] if tried is not None else None
        twice = bool(x['fight']) and x['fight'][1] >= AGAIN * x['class_avg_sec'] and bool(x['otr']); flip = x['option_changes'] >= FLIPS
        x['conf'] = 'both' if twice and flip else 'again' if twice else 'flip' if flip else None
    cf = [x for x in main if x['conf']]
    confusion = dict(n=len(cf), again=sum(x['conf'] != 'flip' for x in cf), flip=sum(x['conf'] != 'again' for x in cf), right=sum(x['status'] == 'correct' for x in cf),
                     minutes=round(sum(x['total_sec'] for x in cf) / 60, 1), extra=round(sum(x['fight'][1] for x in cf if x['conf'] != 'flip') / 60, 1), marks=sum(x['marks'] for x in cf),
                     qs=[dict(q=x['q_no'], kind=x['conf'], fight=x['fight'], path=[z for z in x['path']]) for x in sorted(cf, key=lambda x: -x['total_sec'])])

    # ── Quizrr-style sub-insights, our own definitions ──
    # attempt quality: each main question lands in exactly one bucket
    qual = defaultdict(list)
    for x in main:
        if x['suspected_guess'] and done(x): k = 'guess'
        elif done(x) and x['conf']: k = 'confused'
        elif x['status'] == 'correct': k = 'overtime' if x['otr'] else 'perfect'
        elif x['status'] == 'wrong': k = 'wasted' if x['mistake_type'] == 'rushed' else 'overtime' if x['otr'] else 'plain_wrong'
        else: k = 'dead' if TR.worked_on(x['total_sec'], x['class_avg_sec']) else 'skipped'
        x['quality'] = k; qual[k].append(x['q_no'])
    quality = {k: dict(n=len(v), qs=v, marks=sum(Q_by_no[q]['marks'] for q in v) if (Q_by_no := {y['q_no']: y for y in main}) else 0,
                       minutes=round(sum(Q_by_no[q]['total_sec'] for q in v) / 60, 1)) for k, v in qual.items()}
    wrong_main = [x for x in main if x['status'] == 'wrong']
    mist = defaultdict(list)
    for x in wrong_main: mist[x['mistake_type'] or 'concept'].append(x['q_no'])
    diff = {d: block([x for x in main if x['difficulty'] == d]) for d in ('Easy', 'Medium', 'Hard')}
    class_easy = [dict(q=x['q_no'], cohort=round(100 * x['cohort_accuracy']), status=x['status'], chapter=x['chapter'], section=x['section'])
                  for x in sorted(main, key=lambda x: -x['cohort_accuracy']) if x['cohort_accuracy'] >= .7 and x['status'] != 'correct']
    vs_topper = []
    for sec in ['Physics', 'Chemistry', 'English', 'Logical Reasoning', 'Mathematics']:
        xs = [x for x in main if x['section'] == sec and x['visits']]      # same question set for everyone: the ones you opened
        m = lambda k: round(st.mean(x[k] for x in xs))
        if xs: vs_topper.append(dict(section=sec, you=m('total_sec'), cls=m('class_avg_sec'), s300=m('s300_avg_sec'), topper=m('topper_avg_sec'), ideal=m('ideal_sec'), n=len(xs)))
    time_split = [dict(section=sp['section'], minutes=sp['minutes']) for sp in speed]
    time_split.append(dict(section='Bonus', minutes=round(sum(x['total_sec'] for x in Q.values() if x['is_bonus']) / 60, 1)))
    dead_min = round(sum(x['total_sec'] for x in main if not done(x)) / 60, 1)
    # quick-guess bursts away from the end: a guess is only worth making when it opens the bonus
    bursts = []
    for r in q("SELECT * FROM rush_windows WHERE attempt_id=? AND status<>'RUSH' AND random_answers>=4", i):
        ids = [z['question_id'] for z in q('SELECT question_id FROM rush_window_answers WHERE rush_id=?', r['rush_id'])]
        bursts.append(dict(n=r['random_answers'], clock=r['start_clock'][:4], sec=round(r['start_sec']), correct=r['correct'], wrong=r['wrong'], net=r['net_marks'],
                           avg_sec=r['avg_sec'], qs=[Q[z]['q_no'] for z in ids if not Q[z]['is_bonus']]))
    burst_q = {n for b_ in bursts for n in b_['qs']}
    # changing answers: while still solving, or on coming back
    chg = {k: dict(n=0, fixed=0, broke=0, still=0, net=0, qs=[]) for k in ('during', 'back')}
    enter_opt = {v['visit_id']: v['option_on_enter'] for v in V}
    for m in q('SELECT * FROM option_moves WHERE attempt_id=? AND from_option IS NOT NULL AND to_option IS NOT NULL ORDER BY t_sec', i):
        x = Q[m['question_id']]
        if x['is_bonus']: continue
        k = chg['back' if enter_opt[m['visit_id']] else 'during']; a_, b_ = m['from_option'] == x['correct_option'], m['to_option'] == x['correct_option']
        k['n'] += 1; k['fixed'] += b_ and not a_; k['broke'] += a_ and not b_; k['still'] += not a_ and not b_; k['net'] += m['marks_delta']; k['qs'].append(x['q_no'])
    # marked for review: does your doubt mean something, and did you act on it?
    mk_ids = {v['question_id'] for v in V if v['marked_on_leave'] and not Q[v['question_id']]['is_bonus']}
    mk, un = [Q[z] for z in mk_ids], [x for x in main if x['question_id'] not in mk_ids and done(x)]
    for x in Q.values(): x['marked'] = x['question_id'] in mk_ids
    cw = lambda xs: (sum(x['status'] == 'correct' for x in xs), sum(x['status'] == 'wrong' for x in xs))
    marked = dict(n=len(mk), right=cw(mk)[0], wrong=cw(mk)[1], blank=len(mk) - sum(cw(mk)), acc=acc(*cw(mk)), other_acc=acc(*cw(un)),
                  never=sorted(x['q_no'] for x in mk if x['visits'] == 1), left_marked=sum(x['marked_at_end'] for x in mk), qs=sorted(x['q_no'] for x in mk))
    # the last 15 minutes, if you did not go to the bonus: a good time to recheck, if you recheck the right ones.
    # "right ones" uses only what you could know in the hall: answered in a rush, or marked for review
    T15 = 165 * 60; last15 = None
    if not s['bonus_unlocked']:
        Z = [v for v in mainV if v['enter_sec'] >= T15]; O = [v for v in Z if is_old(v)]; opened15 = {v['question_id'] for v in O}
        before = [x for x in main if x['first_answer_sec'] is not None and x['first_answer_sec'] < T15 and not x['suspected_guess']]
        at15 = lambda x: next((v['result_on_leave'] for v in reversed(vis_of[x['question_id']]) if v['leave_sec'] <= T15), 'blank')
        doubt = [x for x in before if x['question_id'] in mk_ids or hasty(x)]; rest = [x for x in before if x not in doubt]
        bad = lambda xs: sum(at15(x) == 'wrong' for x in xs)
        last15 = dict(ledger(O), new=sum(v['action'] == 'answered' and not quick(v) for v in Z), new_net=sum(v['marks_delta'] for v in Z if v['action'] == 'answered' and not quick(v)),
                      guess=sum(map(quick, Z)), guess_net=sum(v['marks_delta'] for v in Z if quick(v)), total=sum(v['marks_delta'] for v in Z), was_right=sum(v['option_on_enter'] == Q[v['question_id']]['correct_option'] for v in O),
                      doubt=len(doubt), doubt_wrong=bad(doubt), rest=len(rest), rest_wrong=bad(rest), doubt_opened=sum(x['question_id'] in opened15 for x in doubt),
                      doubt_qs=[x['q_no'] for x in doubt if x['question_id'] not in opened15])
    # easy marks you met too late (after 2:00)
    late_easy = [dict(q=x['q_no'], at=None if x['first_seen_sec'] is None else round(x['first_seen_sec']), status=x['status'], guess=x['suspected_guess'], section=x['section'], chapter=x['chapter'])
                 for x in sorted(main, key=lambda x: 1e9 if x['first_seen_sec'] is None else x['first_seen_sec']) if (x['difficulty'] == 'Easy' or x['cohort_accuracy'] >= .7) and (1e9 if x['first_seen_sec'] is None else x['first_seen_sec']) >= 7200]
    # the route: subject stops in order; runs of tiny hops are bundled
    raw = []
    for v in V:
        x = Q[v['question_id']]; sec = 'Bonus' if x['is_bonus'] else x['section']
        if not raw or raw[-1]['sec'] != sec: raw.append(dict(sec=sec, at=round(v['enter_sec']), min=0, qs=0, ans=0, right=0, hops=1))
        r = raw[-1]; r['min'] += v['spent_sec'] / 60; r['qs'] += 1; r['ans'] += v['action'] == 'answered'; r['right'] += v['action'] == 'answered' and v['result_on_leave'] == 'correct'
    route = []
    for r in raw:
        tiny = r['min'] < 1.5 and r['qs'] <= 2
        if tiny and route and route[-1].get('tiny'):
            z = route[-1]; z['hops'] += 1; z['subs'].append(r['sec'])
            for k in ('min', 'qs', 'ans', 'right'): z[k] += r[k]
        else: route.append(dict(r, tiny=tiny, subs=[r['sec']]))
    for r in route: r['min'] = round(r['min'], 1); r['tiny'] = r['tiny'] and r['hops'] > 1
    route = dict(stops=route, switches=len(raw) - 1)

    # ── marks left on the table: every question sits in at most one step ──
    honest = {}
    for d in ('Easy', 'Medium', 'Hard'):       # your accuracy and time per question when you actually solve, by difficulty
        xs = [x for x in main if x['difficulty'] == d and done(x) and not x['suspected_guess']]
        honest[d] = (sum(x['status'] == 'correct' for x in xs) + 3 * (base_acc or .6)) / (len(xs) + 3), st.median([x['total_sec'] for x in xs] or [x['class_avg_sec'] for x in main if x['difficulty'] == d])
    unlocked = bool(s['bonus_unlocked'])
    # a) only if going was really the better move (see bonus_call.py). Everything you touched after that minute then belongs to this step.
    b_net = round(ver['gain']) if ver['verdict'] == 'missed' else 0
    b_from = ver['go']['min'] * 60 if b_net >= 3 else 1e9
    early = lambda x: (x['last_answer_sec'] or 0) <= b_from
    kinds = lambda k: [x['q_no'] for x in wrong_main if x['mistake_type'] == k and early(x) and x['q_no'] not in burst_q and x['q_no'] not in redo_q]
    steps, redo_q = [], set()
    # guessed a big part of the paper with time in hand: what solving those was worth, best ones first, until the clock runs out
    if ver['verdict'] == 'redo':
        G_ = [x for x in main if x['suspected_guess']]; by_ = max(x['last_answer_sec'] or 0 for x in G_); left_ = 10800 - by_; pick_ = []
        ev_ = lambda x: 4 * honest[x['difficulty']][0] - 1
        for x in sorted(G_, key=lambda x: -ev_(x) / honest[x['difficulty']][1]):
            if ev_(x) > 0 and left_ >= honest[x['difficulty']][1]: left_ -= honest[x['difficulty']][1]; pick_.append(x)
        worth_, net_ = round(sum(map(ev_, pick_))), sum(x['marks'] for x in pick_)
        call['redo'] = dict(n=len(G_), by=round(by_ / 60), solve=len(pick_), net=sum(x['marks'] for x in G_)); call['stay'] = worth_
        redo_q = {x['q_no'] for x in G_}
        if worth_ - net_ >= 3: steps.append(dict(key='redo', marks=worth_ - net_, qs=sorted(x['q_no'] for x in pick_)))
    if b_net >= 3: steps.append(dict(key='bonus', marks=b_net, qs=[x['q_no'] for x in main if not done(x)]))
    silly = kinds('silly')
    if silly: steps.append(dict(key='silly', marks=4 * len(silly), qs=silly))
    flip = kinds('changed_correct_to_wrong')
    if flip: steps.append(dict(key='flip', marks=4 * len(flip), qs=flip))
    rushed = kinds('rushed')
    if rushed: steps.append(dict(key='rushed', marks=round(4 * len(rushed) * (base_acc or .6)), qs=rushed, acc=base_acc))
    for b_ in bursts:
        if redo_q: break                                      # already counted in 'redo'
        cost = 0
        for n_ in b_['qs']:
            x = next(y for y in main if y['q_no'] == n_); o = None
            for m in q('SELECT t_sec, to_option FROM option_moves WHERE attempt_id=? AND question_id=? ORDER BY t_sec', i, x['question_id']):
                if m['t_sec'] <= b_from: o = m['to_option']
            cost += 0 if not o else -3 if o == x['correct_option'] else 1
        b_['cost'] = cost
        if cost > 0: steps.append(dict(key='burst', marks=cost, qs=b_['qs'], burst=b_))
    # b) overtime: stop at the limit. You lose what those extra minutes earned, and get the minutes back for questions you guessed or left.
    freed, forgone = 0, 0
    for x in over:
        lim, cum, late_ans = ot_limit(x), 0, False
        freed += x['total_sec'] - lim
        for v in V:
            if v['question_id'] != x['question_id']: continue
            if v['option_clicks'] and v['first_click_sec'] is not None: last_click = cum + max([m['t_sec'] for m in q('SELECT t_sec FROM option_moves WHERE visit_id=?', v['visit_id'])] or [v['enter_sec']]) - v['enter_sec']; late_ans = last_click > lim
            cum += v['spent_sec']
        x['late_ans'] = late_ans
        if late_ans: forgone += x['marks']
    pool = [x for x in main if (not done(x)) or x['suspected_guess'] or first_ans(x) > b_from]
    pool = [x for x in pool if not x['otr'] and x['q_no'] not in redo_q]
    gain = lambda x: 4 * honest[x['difficulty']][0] - 1 - (0 if x['q_no'] in burst_q or first_ans(x) > b_from else x['marks'])
    left, bought, worth = freed, [], 0
    for x in sorted(pool, key=lambda x: -gain(x) / honest[x['difficulty']][1]):
        need_s = honest[x['difficulty']][1]
        if gain(x) > 0 and left >= need_s: left -= need_s; bought.append(x['q_no']); worth += gain(x)
    t_net = round(worth - forgone)
    calm = [x for x in main if done(x) and not x['otr'] and not x['suspected_guess']]      # your pace on questions you didn't fight
    overtime['pace_normal'] = round(sum(x['marks'] for x in calm) / (sum(x['total_sec'] for x in calm) / 60), 2)
    overtime['pace_extra'] = round(forgone / (freed / 60), 2) if freed else 0
    overtime.update(freed_min=round(freed / 60), forgone=forgone, late_right=sum(x['late_ans'] and x['status'] == 'correct' for x in over),
                    late_wrong=sum(x['late_ans'] and x['status'] == 'wrong' for x in over), buys=bought, pool=len(pool), worth=round(worth), net=t_net,
                    dead=[x['q_no'] for x in over if not done(x)], dead_min=round(sum(x['total_sec'] for x in over if not done(x)) / 60))
    if t_net >= 3: steps.append(dict(key='time', marks=t_net, qs=overtime['qs'], buys=bought))
    steps.sort(key=lambda x: -x['marks'])
    potential = dict(steps=steps, total=s['total_score'] + sum(x['marks'] for x in steps))

    # ── you against four groups of students (dummy cohort) ──
    B = defaultdict(dict)
    for r in q('SELECT b.* FROM question_band b JOIN questions USING(question_id) WHERE test_id=?', a['test_id']): B[r['band']][r['question_id']] = r
    def grp(xs, band):
        R_ = sum(B[band][x['question_id']]['p_right'] for x in xs); W_ = sum(B[band][x['question_id']]['p_wrong'] for x in xs)
        return dict(right=round(R_, 1), wrong=round(W_, 1), blank=round(len(xs) - R_ - W_, 1), acc=round(R_ / (R_ + W_), 3), marks=round(3 * R_ - W_, 1),
                    sec=round(st.mean(B[band][x['question_id']]['avg_sec'] for x in xs)))
    def mine(xs):
        k = block(xs); return dict(right=k['correct'], wrong=k['wrong'], blank=k['blank'], acc=k['acc'], marks=k['marks'], sec=round(st.mean(x['total_sec'] for x in xs)))
    cuts = dict([('All', main)] + [(sec, [x for x in main if x['section'] == sec]) for sec in ('Physics', 'Chemistry', 'English', 'Logical Reasoning', 'Mathematics')]
                + [(d, [x for x in main if x['difficulty'] == d]) for d in ('Easy', 'Medium', 'Hard')])
    compare = dict(you={k: mine(xs) for k, xs in cuts.items()}, **{bd: {k: grp(xs, bd) for k, xs in cuts.items()} for bd in BANDS})
    for bd, (_, bon, _, _) in BANDS.items(): compare[bd]['bonus'] = bon
    compare['you']['bonus'] = s['bonus_score']
    # the group worth chasing next: not the top 10%, but the students one step above this score
    nt = next_target(s['total_score'], YEAR[a['test_id']]); B['goal'], gb = target_group(B, main, t['cohort_avg'], t['cohort_sd'], nt['score'])
    compare['goal'] = dict({k: grp(xs, 'goal') for k, xs in cuts.items()}, bonus=round(gb, 1), target=nt); del compare['t10']
    for x in Q.values(): x['p300'] = B['s300'][x['question_id']]['p_right']
    # subject percentiles: section spread scaled so five correlated sections (r = .6) add up to the test's real spread
    w_ = {sec: (3 * len(cuts[sec])) ** .8 for sec in list(cuts)[1:6]}
    k_ = t['cohort_sd'] / math.sqrt(sum(v * v for v in w_.values()) + .6 * sum(w_[p] * w_[r] for p in w_ for r in w_ if p != r))
    subjects = [dict(section=sec, max=3 * len(cuts[sec]), pct=round(100 * phi((compare['you'][sec]['marks'] - compare['class'][sec]['marks']) / (k_ * w_[sec]))), **compare['you'][sec])
                for sec in w_]
    fm = defaultdict(list)
    for x in main: fm[x['fmt']].append(x)
    formats = sorted([dict(fmt=k, s300=grp(v, 's300')['acc'], cls=grp(v, 'class')['acc'], **block(v)) for k, v in fm.items()], key=lambda d: -d['n'])
    # full answer sheet with every visit (question journey)
    # every option click, so a correct pick that was later changed (even inside one visit) is visible
    clicks = defaultdict(list)
    for e in q("SELECT question_id, t_ms, event_type, option_before, option_after FROM events WHERE attempt_id=? AND event_type IN ('OPTION_SELECT','OPTION_CHANGE','OPTION_CLEAR') ORDER BY seq", i):
        clicks[e['question_id']].append((e['t_ms'] / 1000, {'OPTION_SELECT': 'pick', 'OPTION_CHANGE': 'change', 'OPTION_CLEAR': 'clear'}[e['event_type']], e['option_before'], e['option_after']))
    hist_by = defaultdict(list)
    for v in V:
        cl = [[round(ts), k, b, a] for ts, k, b, a in clicks[v['question_id']] if v['enter_sec'] - .5 <= ts <= v['leave_sec'] + .5]
        hist_by[v['question_id']].append([round(v['enter_sec']), round(v['spent_sec']), v['option_on_enter'], v['option_on_leave'], v['action'], v['marked_on_leave'], cl])
    def held(qid, key):   # [first sec the correct option was held, seconds held, sec it was given up]
        cur, since, got, tot, lost = None, None, None, 0, None
        for ts, k, b, a in clicks[qid]:
            if cur == key: tot += ts - since; lost = ts
            cur, since = a, ts
            if cur == key and got is None: got = ts
        if cur == key: tot += s['submit_sec'] - since; lost = None
        return [round(got), round(tot), round(lost) if lost else None] if got is not None else None
    sheet = []
    for x in sorted(Q.values(), key=lambda x: x['q_no']):
        sheet.append(dict(n=x['q_no'], sec=x['section'], ch=x['chapter'], sub=x['subsection'], d=x['difficulty'][0], st=x['status'], m=x['marks'],
                          t=round(x['total_sec']), ideal=x['ideal_sec'], top=x['topper_avg_sec'], cls=x['class_avg_sec'], s3=x['s300_avg_sec'], otr=x.get('otr'), hs=int(not x['is_bonus'] and bool(x['visits']) and hasty(x)), coh=round(100 * x['cohort_accuracy']), v=x['visits'],
                          ql=x.get('quality'), mt=x['mistake_type'], ty=x['qtype'], fmt=x['fmt'], mk=int(x['marked']), p3=round(100 * x['p300']), seen=round(x['first_seen_sec']) if x['first_seen_sec'] is not None else None, calc=x['calc_heavy'], g=x['suspected_guess'], chg=x['option_changes'],
                          ce=x['change_effect'], cf=x.get('conf'), lim=None if x['is_bonus'] else round(ot_limit(x), 1), lv=None if x['is_bonus'] else round(TR.full_look(sec_avg[x['section']], x['class_avg_sec']), 1), key=x['correct_option'], fin=x['final_option'], h=hist_by.get(x['question_id'], []), had=held(x['question_id'], x['correct_option'])))
    # this student's own clock per subject: see the method by 'look' or leave, carry on while solving, stop at 'stop'
    paces = {}
    for sec, own in sec_avg.items():
        cls = st.mean(x['class_avg_sec'] for x in main if x['section'] == sec and (x['visits'] or not any(y['visits'] for y in main if y['section'] == sec)))
        paces[sec] = dict(own=round(own), cls=round(cls), look=round(TR.look_by(own)), stop=round(TR.limit(own, cls)))
    rank = dict(percentile=s['percentile'], rank=s['est_rank'], of=t['cohort_size'], avg=t['cohort_avg'], topper=t['topper_score'])

    c, w = s['correct'], s['wrong']
    return dict(paces=paces, typical=round(st.median(x['class_avg_sec'] for x in main)), rounds=rounds, confusion=confusion, last15=last15, phases=phases, quality=quality, mistakes={k: v for k, v in mist.items()}, difficulty=diff, class_easy=class_easy, vs_topper=vs_topper,
                time_split=time_split, dead_min=dead_min, potential=potential, call=call, after_rush=after_rush, bursts=bursts, changing=chg, marked=marked,
                late_easy=late_easy, route=route, compare=compare, subjects=subjects, formats=formats, sheet=sheet, rank=rank, used_min=round(s['submit_sec'] / 60),
                bonus_q=sum(1 for x in Q.values() if x['is_bonus'] and done(x)),
                positive=3 * (c + sum(1 for x in Q.values() if x['is_bonus'] and x['status'] == 'correct')),
                negatives_all=sum(1 for x in Q.values() if x['status'] == 'wrong'),attempt=i, test_id=a['test_id'], date=t['test_date'], level=t['paper_level'], pattern=t['based_on'], year=YEAR[a['test_id']], order=a['section_order'],
                score=dict(total=s['total_score'], main=s['main_score'], bonus=s['bonus_score'], correct=c, wrong=w, blank=s['unattempted'],
                           acc=s['main_accuracy'], attempted=c + w, negative=w, percentile=s['percentile']),
                zones=zones, qtypes=qtypes[:10], calc=calc, noncalc=noncalc,
                easy=dict(n=len(easy), wrong=easy_wrong, blank=easy_blank, lost=4 * len(easy_wrong)),
                overtime=overtime, ripple=ripple, panic=panic, speed=speed,
                first_look_min=round(s['first_look_sec'] / 60) if s['first_look_sec'] else None,
                rush=rush_d, bonus=bonus, recheck=recheck, track=track,
                changes=dict(gained=s['marks_gained_on_changes'], lost=s['marks_lost_on_changes']))

def main():
    cx = sqlite3.connect(DB); cx.row_factory = sqlite3.Row
    setup(cx)
    past = []                     # accuracy of each mock so far, oldest first
    tests = [analyse(cx, i, past) for i in DEMO]
    for n, x in enumerate(tests, 1): x['mock'] = n
    cut = [dict(code=p[0], campus=p[1], programme=p[2], short=p[3], be=int(CO.is_be(p)), y=p[4]) for p in CO.PROGRAMMES]
    user = dict(cx.execute('SELECT * FROM users').fetchone())
    data = dict(user=dict(name='Aarav', id=user['user_id']), targets=TARGETS, cutoffs=cut, tests=tests,
                generated='dummy data · build_portal.py')
    OUT.parent.mkdir(exist_ok=True)
    OUT.write_text('window.PORTAL = ' + json.dumps(data, separators=(',', ':')) + ';\n', encoding='utf-8')
    cx.close()
    for x in tests:
        print(f"Mock {x['mock']} (T{x['test_id']}) {x['score']['total']} -> {x['potential']['total']}  " + '  '.join(f"{y['key']} +{y['marks']}" for y in x['potential']['steps']))
    print('wrote', OUT, OUT.stat().st_size // 1024, 'KB')

if __name__ == '__main__': main()
