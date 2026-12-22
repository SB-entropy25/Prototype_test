"""Simulates user A sitting 10 full BITSAT mocks. Writes ONLY reference + raw tables (+ sim_truth).
   No internet, standard library only.   python3 generate.py bitsat.db"""
import json, math, random, sqlite3, sys, pathlib
import time_rules as TR

HERE = pathlib.Path(__file__).parent
END = 10_800_000                      # 3 h in ms
P, C, E, L, M = 'Physics', 'Chemistry', 'English', 'Logical Reasoning', 'Mathematics'
LAYOUT = [(P, 30), (C, 30), (E, 10), (L, 20), (M, 40)]
IDEAL = {P: (45, 80, 125), C: (25, 45, 75), E: (18, 28, 42), L: (38, 62, 95), M: (60, 100, 150)}
CHAPTERS = {
 P: ['Kinematics','Laws of Motion','Work Power Energy','Rotational Motion','Gravitation','Fluids','Thermodynamics','SHM and Waves',
     'Electrostatics','Current Electricity','Magnetism','EMI and AC','Ray Optics','Wave Optics','Modern Physics','Semiconductors'],
 C: ['Mole Concept','Atomic Structure','Chemical Bonding','Thermochemistry','Equilibrium','Electrochemistry','Chemical Kinetics','Solutions',
     'Periodic Table','d and f Block','Coordination Compounds','p Block','GOC','Hydrocarbons','Alcohols and Ethers','Carbonyl Compounds','Amines','Biomolecules'],
 E: ['Synonyms and Antonyms','Sentence Correction','Reading Comprehension','Para Jumbles','Fill in the Blanks'],
 L: ['Number Series','Analogy','Figure Pattern','Coding Decoding','Blood Relations','Syllogism','Venn Diagrams'],
 M: ['Quadratic Equations','Complex Numbers','Sequences and Series','Binomial Theorem','Permutations and Combinations','Probability','Matrices and Determinants',
     'Limits and Continuity','Differentiation','Applications of Derivatives','Indefinite Integration','Definite Integration','Differential Equations',
     'Straight Lines','Circles','Conic Sections','Vectors','3D Geometry','Trigonometry','Statistics']}
WEAK = {'Rotational Motion': -.7, 'EMI and AC': -.5, 'Permutations and Combinations': -.8, 'Conic Sections': -.6, 'Coordination Compounds': -.4,
        'Para Jumbles': -.6, 'Modern Physics': .5, 'Chemical Kinetics': .5, 'Matrices and Determinants': .6, 'Vectors': .5, 'GOC': .3}
BASE = {P: 1.15, C: 1.55, E: 1.55, L: 1.35, M: 1.0}

# One planned story per test. rush = minute the student starts filling blanks at random.
S = [
 dict(level='Moderate', order=[P,C,E,L,M], a=-.30, speed=1.12, rush=None, bonus=False, rng=(130,180), story='Runs out of time, many blanks'),
 dict(level='Moderate', order=[P,C,E,L,M], a=-.20, speed=1.04, rush=171,  bonus=False, leave=4, rng=(145,200), story='Rush at the end but a few left blank, so bonus never opens'),
 dict(level='Moderate', order=[C,E,L,P,M], a=.05,  speed=.90,  rush=157,  bonus=True,  g=(9,14), rng=(180,235), story='First rush-to-bonus'),
 dict(level='Hard',     order=[C,E,L,P,M], a=-.05, speed=.95,  rush=165,  bonus=True,  g=(15,22), rng=(150,215), story='Huge rush, very little time for bonus'),
 dict(level='Moderate', order=[C,E,L,M,P], a=.25,  speed=.94,  rush=None, bonus=False, mid=(112,7), rng=(195,245), story='7 quick guesses at minute 112, outside the last 45 min (edge case)'),
 dict(level='Moderate', order=[C,E,L,M,P], a=.35,  speed=.84,  rush=156,  bonus=True,  g=(7,10), rng=(215,262), story='Controlled rush, good time for bonus'),
 dict(level='Easy',     order=[C,E,L,P,M], a=.50,  speed=.80,  rush=160,  bonus=True,  g=(3,5), rng=(230,280), story='Only a few guesses, below the 6-answer rule (edge case)'),
 dict(level='Hard',     order=[M,P,C,E,L], a=.20,  speed=.92,  rush=168,  bonus=True,  g=(12,20), rng=(185,240), story='Changed section order, panic rush'),
 dict(level='Moderate', order=[C,E,L,P,M], a=.70,  speed=.80,  rush=154,  bonus=True,  g=(6,9), rng=(250,295), story='Small rush, long bonus'),
 dict(level='Moderate', order=[C,E,L,P,M], a=.95,  speed=.74,  rush=None, bonus=True,  clean=True, rng=(275,335), story='Finishes all 130 without a rush'),
]
DATES = ['2026-10-11','2026-10-18','2026-10-25','2026-11-01','2026-11-08','2026-11-15','2026-11-22','2026-11-29','2026-12-06','2026-12-13']

sig = lambda x: 1/(1+math.exp(-x))
def clock(ms):
    s = ms//1000; return f'{s//3600}:{s//60%60:02d}:{s%60:02d}'

def make_paper(tid, rnd, level):
    qs, n = [], 0
    mix = {'Easy': (.40,.45,.15), 'Moderate': (.32,.48,.20), 'Hard': (.22,.50,.28)}[level]
    def q(sec, no, bonus):
        d = rnd.choices([0,1,2], mix)[0]
        if bonus: d = max(d, rnd.choice([0,1]))
        ideal = int(IDEAL[sec][d]*rnd.uniform(.88,1.12))
        return dict(id=f'T{tid:02d}-B{no-130:02d}' if bonus else f'T{tid:02d}-Q{no:03d}', test=tid, no=no, bonus=bonus, sec=sec,
                    ch=None, d=d, key=rnd.choice('ABCD'), ideal=ideal, top=int(ideal*rnd.uniform(.62,.9)),
                    coh=round(min(.95,max(.08,[.72,.50,.28][d]+rnd.gauss(0,.08))),3))
    for sec, k in LAYOUT:
        chs = [];
        while len(chs) < k: chs += rnd.sample(CHAPTERS[sec], len(CHAPTERS[sec]))
        for i in range(k):
            n += 1; x = q(sec, n, 0); x['ch'] = chs[i]; qs.append(x)
    for sec in (P, C, M, L):
        for ch in rnd.sample(CHAPTERS[sec], 3):
            n += 1; x = q(sec, n, 1); x['ch'] = ch; qs.append(x)
    return qs

class Full(Exception): pass

class Sitting:
    def __init__(s, idx, cfg, qs, rnd):
        s.i, s.c, s.q, s.r, s.t = idx, cfg, qs, rnd, 0
        s.ev, s.opt, s.pal, s.truth, s.plant = [], {}, {q['id']:'not_visited' for q in qs}, {}, {}
        s.tilt, s.cur, s.seen = 0., None, {}
        s.tiltp = .26 - .014*idx            # how badly a setback hurts; shrinks as A matures
        s.fat = max(.02, .10 - .009*idx)    # accuracy loss late in the test
        s.unlock = None
        s.log('TEST_START')
    def log(s, typ, q=None, at=None, **k):
        s.ev.append(dict(t=s.t if at is None else at, typ=typ, q=q and q['id'], **k))
    def prob(s, q):
        x = BASE[q['sec']] + s.c['a'] + [1.15,.1,-1.05][q['d']] + WEAK.get(q['ch'],0)
        if 'z' not in q: q['z'] = s.r.gauss(0,.75)
        return sig(x+q['z'])
    def visit(s, q, sec, acts=(), nav=None):
        """acts: list of (fraction_of_visit, kind, value)"""
        if s.t >= END: raise Full
        if s.cur is None or s.cur['sec'] != q['sec']: s.log('SECTION_SWITCH', meta={'to': q['sec']})
        if nav is None:
            d = 99 if s.cur is None else q['no']-s.cur['no']
            nav = 'section_tab' if (s.cur is None or s.cur['sec']!=q['sec']) else 'next' if d==1 else 'previous' if d==-1 else 'palette'
        qid = q['id']; p0 = s.pal[qid]
        if p0 == 'not_visited': s.pal[qid] = 'not_answered'
        s.log('Q_ENTER', q, pb=p0, pa=s.pal[qid], ob=s.opt.get(qid), oa=s.opt.get(qid), nav=nav)
        t0, dur = s.t, max(1500, int(sec*1000)); stop = min(END, t0+dur)
        for f, kind, val in acts:
            at = t0+int(dur*f)
            if at >= stop: break
            b, pb = s.opt.get(qid), s.pal[qid]; mk = 'marked' in pb
            if kind == 'opt':
                if val == b: continue
                s.opt[qid] = val
                typ = 'OPTION_CLEAR' if val is None else 'OPTION_CHANGE' if b else 'OPTION_SELECT'
            else: mk = val; typ = 'MARK_REVIEW' if val else 'UNMARK_REVIEW'
            o = s.opt.get(qid)
            s.pal[qid] = ('answered_marked' if mk else 'answered') if o else ('marked' if mk else 'not_answered')
            s.log(typ, q, at, pb=pb, pa=s.pal[qid], ob=b, oa=o)
        s.log('Q_LEAVE', q, stop, pb=s.pal[qid], pa=s.pal[qid], ob=s.opt.get(qid), oa=s.opt.get(qid))
        s.t, s.cur = stop, q; s.seen[qid] = s.seen.get(qid,0)+1
        if s.t >= END: raise Full
    def pick(s, q, ok):
        if ok: return q['key']
        w = [o for o in 'ABCD' if o != q['key']]
        return s.r.choices(w, [.55,.28,.17])[0]
    def late(s): return s.fat*max(0, min(1, (s.t/60000-115)/40))
    def blanks(s): return [q for q in s.q if not q['bonus'] and not s.opt.get(q['id'])]
    def settle(s, hit): s.tilt = min(1.3, s.tilt*.62 + hit)

    def attempt(s, q, back=False):
        r, p = s.r, s.prob(q); feel = p + r.gauss(0,.11)
        fast = s.c['speed']*(1-.22*s.tilt)
        base = q['ideal']*fast*r.lognormvariate(0,.27)*(.78 if back else 1)
        pe = max(.05, p - s.tiltp*s.tilt - s.late() + (.05 if back else 0))
        if not back and feel < .40 and r.random() < .72:                       # glance and skip
            s.visit(q, r.uniform(7,19), [(.8,'mark',True)] if r.random()<.45 else []); s.settle(0); return
        if q['d'] > 0 and r.random() < (.115-.006*s.i)*(1.7 if feel<.6 else .6):  # time sink
            dur = q['ideal']*r.uniform(2.0,3.1)
            if r.random() < .5: s.visit(q, dur, [(.95,'mark',True)]); s.truth[q['id']]='blank'
            else: s.solve(q, dur, pe*.85)
            s.plant[q['id']] = 'time_sink'; s.settle(1.0); return
        if feel < .5 and r.random() < (.42 if back else .30):                  # tries, leaves
            s.visit(q, base*r.uniform(.55,.95), [(.93,'mark',True)] if r.random()<.75 else []); s.settle(.30); return
        s.settle(.0 if s.solve(q, base, pe) else .22)
    def solve(s, q, dur, pe):
        r = s.r; ok = r.random() < pe; final = s.pick(q, ok); acts = []
        if r.random() < .06: acts.append((r.uniform(.45,.65),'opt', q['key'] if not ok and r.random()<.5 else r.choice([o for o in 'ABCD' if o!=final])))
        acts.append((r.uniform(.84,.96),'opt',final))
        if r.random() < (.16 if not ok else .06): acts.append((.975,'mark',True))
        s.visit(q, dur, acts); s.truth[q['id']] = 'solved'; return ok
    def guess(s, q, habit='C'):
        r = s.r
        if r.random() < .28: how, ok, d = 'eliminated_options', r.random()<.42, r.uniform(9,21)
        else: how, ok, d = 'blind_guess', None, r.uniform(3.5,11)
        o = s.pick(q, ok) if ok is not None else (habit if r.random()<.45 else r.choice('ABCD'))
        s.visit(q, d, [(r.uniform(.6,.9),'opt',o)]); s.truth[q['id']] = how
    def review(s, q):
        r, cur = s.r, s.opt[q['id']]; right = cur == q['key']
        d = q['ideal']*r.uniform(.2,.6)
        if r.random() < (.17 if right else .36):
            new = s.pick(q, False) if right else (q['key'] if r.random()<.48 else r.choice([o for o in 'ABCD' if o not in (cur,q['key'])]))
            s.visit(q, d, [(.8,'opt',new),(.9,'mark',False)])
        else: s.visit(q, min(d, r.uniform(6,25)), [(.9,'mark',False)] if r.random()<.6 else [])

    def run(s):
        c, r = s.c, s.r
        try: s.main(); s.submit('manual' if s.t < END else 'auto')
        except Full: s.submit('auto')
        return s
    def submit(s, how): s.t = min(s.t, END); s.log('TEST_SUBMIT', meta={'type': how})
    def rushing(s): return s.c['rush'] and s.t >= s.c['rush']*60000
    def do_mid(s):
        mid = s.c.get('mid')
        if mid and not getattr(s,'mid_done',0) and s.t >= mid[0]*60000:
            s.mid_done = 1
            for q in s.blanks()[:mid[1]]: s.guess(q)
    def main(s):
        c, r = s.c, s.r
        for sec in c['order']:                                                 # first pass
            for q in [q for q in s.q if q['sec']==sec and not q['bonus']]:
                if s.rushing(): break
                s.do_mid()
                if s.opt.get(q['id']): continue
                s.attempt(q)
                if r.random() < .018 and s.cur['no']>1:                        # flick back to check the last one
                    pv = s.q[s.cur['no']-2]
                    if s.seen.get(pv['id']): s.visit(pv, r.uniform(3,9))
        rounds = 0
        while not s.rushing():                                                 # later passes
            s.do_mid(); rounds += 1
            todo = s.blanks(); todo.sort(key=lambda q: -s.prob(q)+r.gauss(0,.15))
            chk = [q for q in s.q if s.pal[q['id']]=='answered_marked']
            if not todo and (not chk or rounds > 3): break
            if rounds == 1: todo = sorted(todo + chk[:8], key=lambda q: (c['order'].index(q['sec']), q['no']))
            elif rounds > (1 if c.get('mid') else 4) and not c.get('clean'): break
            for q in todo:
                if s.rushing(): break
                s.do_mid()
                if s.opt.get(q['id']): s.review(q)
                elif rounds >= 3 and c.get('clean'): s.visit(q, q['ideal']*r.uniform(.5,.9), [(.9,'opt',s.pick(q, r.random()<.45))]); s.truth[q['id']]='eliminated_options'
                else: s.attempt(q, True)
        todo = s.blanks()
        if s.rushing():
            s.n_rush = len(todo); s.rush_at = s.t
            k = len(todo)-c.get('leave',0)
            for q in todo[:max(0,k)]: s.guess(q)
        if not s.blanks():
            s.log('BONUS_ELIGIBLE', meta={'minutes_left': round((END-s.t)/60000,1)})
            if c['bonus']:
                s.t += int(r.uniform(8,20)*1000); s.unlock = s.t
                s.log('BONUS_UNLOCK', meta={'main_locked': True, 'minutes_left': round((END-s.t)/60000,1)})
                s.bonus()
        else:                                                                  # stay till the bell
            while True:
                bl = [q for q in s.blanks() if s.seen.get(q['id'],0) < 4]
                if bl and r.random() < .12: s.attempt(r.choice(bl), True)
                else: s.review(r.choice([q for q in s.q[:130] if s.opt.get(q['id'])]))
    def bonus(s):
        r = s.r; later = []
        for q in s.q[130:]:
            left = (END-s.t)/1000
            if left < 60: s.guess(q) if r.random()<.6 else s.visit(q, 5); continue
            p = s.prob(q)
            if p < .42 or q['ideal']*s.c['speed'] > left*.5: s.visit(q, r.uniform(7,15)); later.append(q); continue
            s.solve(q, q['ideal']*s.c['speed']*r.lognormvariate(0,.22)*1.02, max(.05, p-.07-s.late()))
        for q in later:
            left = (END-s.t)/1000
            if left < 25: break
            if r.random() < .55: s.solve(q, min(left*.8, q['ideal']*r.uniform(.7,1.1)), max(.05, s.prob(q)-.07-s.late()))

def score(s, bonus=None):
    k = {q['id']: q for q in s.q}; t = 0
    for i, o in s.opt.items():
        if o and (bonus is None or k[i]['bonus']==bonus): t += 3 if o==k[i]['key'] else -1
    return t

def accept(s, c):
    tot = score(s); n = getattr(s,'n_rush',0)
    if not c['rng'][0] <= tot <= c['rng'][1]: return False
    if c['bonus'] != bool(s.unlock): return False
    if 'g' in c and not c['g'][0] <= n <= c['g'][1]: return False
    if c.get('leave') and not 10 <= n <= 18: return False
    if c.get('mid') and not (getattr(s,'mid_done',0) and 3 <= len(s.blanks()) <= 9): return False
    if c.get('clean') and not 148 <= s.unlock/60000 <= 166: return False
    if c['rush'] is None and not c['bonus'] and not c.get('mid') and len(s.blanks()) < 12: return False
    return True

def main(db):
    p = pathlib.Path(db); p.unlink(missing_ok=True)
    cx = sqlite3.connect(db); cx.executescript((HERE/'schema.sql').read_text())
    ins = lambda tb, rows: cx.executemany(f"INSERT INTO {tb} VALUES ({','.join('?'*len(rows[0]))})", rows)
    src = 'BITSAT-2026 official brochure (2027 brochure not out as of 2026-12-20)'
    ins('exam_rules', [('main_questions','130',src),('duration_min','180','No break, no per-section limit. '+src),
        ('split','Physics 30, Chemistry 30, English 10, Logical Reasoning 20, Mathematics 40',src),
        ('marking','+3 correct, -1 wrong, 0 blank',src),('bonus_questions','12 = 3 each Physics, Chemistry, Maths, Logical Reasoning',src),
        ('bonus_unlock','All 130 answered with time left; main answers lock permanently once bonus is opened',src),
        ('max_score','390 main, 426 with bonus','Arithmetic from the rules above'),
        ('reference_cutoff','308 / 390','BITS Pilani B.E. Computer Science, 2026 closing score')])
    ins('rule_config', [('rush_min_random',6,'Random answers needed to call it a rush'),('rush_window_min',10,'...inside this many minutes'),
        ('rush_zone_last_min',45,'...and only in this many final minutes'),('guess_cutoff',.60,'guess_score at or above this = suspected guess'),
        *TR.RULES,('impact_window',5,'Questions tracked after each trigger'),
        ('last_hour_start_min',120,'Start of last-hour analysis'),('verdict_margin',3,'Marks needed to call a strategy effective or backfired')])
    ins('users', [('A','A',308,'B.E. Computer Science, Pilani')])
    ev_id = 0
    for i, (c, date) in enumerate(zip(S, DATES), 1):
        for k in range(40000):
            rnd = random.Random(f'bitsat-{i}-{k}'); qs = make_paper(i, rnd, c['level'])
            s = Sitting(i, c, qs, rnd).run()
            if accept(s, c): break
        else: raise SystemExit(f'no sitting found for test {i}')
        avg = {'Easy':196,'Moderate':172,'Hard':149}[c['level']]+rnd.randint(-6,6)
        ins('tests', [(i,f'BITSAT Full Test {i:02d}',date,c['level'],rnd.randint(3600,5200),avg,rnd.randint(54,62),rnd.randint(342,378))])
        ins('questions', [(q['id'],i,q['no'],q['bonus'],q['sec'],q['ch'],['Easy','Medium','Hard'][q['d']],q['key'],q['ideal'],q['top'],q['coh']) for q in qs])
        ins('attempts', [(i,'A',i,f'{date}T09:00:00+05:30',10800,' > '.join(c['order']))])
        rows = []
        for n, e in enumerate(s.ev, 1):
            ev_id += 1; g = e.get
            rows.append((ev_id,i,n,e['t'],clock(e['t']),e['typ'],e['q'],g('ob'),g('oa'),g('pb'),g('pa'),g('nav'),json.dumps(g('meta')) if g('meta') else None))
        ins('events', rows)
        ins('sim_truth', [(i,q['id'],s.truth.get(q['id'],'blank') if s.opt.get(q['id']) else 'blank',s.plant.get(q['id'])) for q in qs])
        print(f"T{i:02d} try {k:5d} total {score(s):4d} main {score(s,0):4d} bonus {score(s,1):3d} rush_n {getattr(s,'n_rush',0):2d} blanks {len(s.blanks()):2d} "
              f"unlock {s.unlock/60000 if s.unlock else 0:6.1f}  events {len(s.ev)}  | {c['story']}")
    QZ,ES,AK,CV,AL,MO,TB = ('https://quizrr.in/bitsat-test-series','https://www.esaral.com/jee-test-series-ai-powered-mock-test-analysis/',
        'https://www.aakash.ac.in/aakash-cbt/help/test-feedback-analysis','https://www.canvasclasses.in/','https://allen.in/jee/online-test-series-1',
        'https://motion.ac.in/examinfo/motion-test-series-for-jee-neet-online-preparation/','https://sathee.iitk.ac.in/time-management-analysis/')
    ins('platform_features', [
        ('Quizrr','Time per question','responses.total_sec, visits',QZ,'From a student testimonial; the 15-page report needs JavaScript, so its sections were not checked'),
        ('Quizrr','12 bonus questions in exam flow','events BONUS_UNLOCK, questions.is_bonus',QZ,None),
        ('Quizrr','Fix mistakes / revision notebook','responses.mistake_type',QZ,None),
        ('eSaral','Time vs allotted time (shown only)','questions.ideal_sec, responses.time_vs_ideal',ES,None),
        ('eSaral','Speed vs topper','questions.topper_avg_sec',ES,None),
        ('eSaral','Silly vs conceptual mistakes','responses.mistake_type',ES,None),
        ('eSaral','Subject and chapter accuracy','v_section_summary, v_chapter_summary',ES,None),
        ('eSaral','Trend over recent tests','attempt_summary',ES,None),
        ('Aakash','Quick answers that may be guesses','responses.guess_score, suspected_guess',AK,'Aakash leaves guess vs confident open; here the student confirms'),
        ('Aakash','Perfect / wasted / overtime attempts','responses.time_bucket',AK,None),
        ('Aakash','First look time and accuracy','attempt_summary.first_look_sec, first_look_accuracy',AK,None),
        ('Aakash','Time on questions never attempted','attempt_summary.dead_time_sec',AK,None),
        ('Canvas Classes','Revise / practise / retry plan after each test','insights, responses.mistake_type',CV,None),
        ('Canvas Classes','Silly-mistake alerts','responses.mistake_type',CV,None),
        ('Allen','Strengths and weaknesses report','v_chapter_summary',AL,None),
        ('Motion','Repeated mistakes','v_chapter_summary across attempts',MO,None),
        ('Motion','Accuracy and time per question','responses',MO,None),
        ('SATHEE (IIT Kanpur)','Section, difficulty and topic-wise time vs topper','time_blocks, questions.topper_avg_sec',TB,None)])
    cx.commit(); cx.close()
if __name__ == '__main__': main(sys.argv[1] if len(sys.argv)>1 else 'bitsat.db')
