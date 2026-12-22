"""Makes the dummy click log behave more like a real aspirant's. DUMMY data, invented by hand, not taken from any real student.

    python realistic_edits.py && python analyze.py bitsat.db && python verify.py && python build_portal.py

Two things were missing from the log: nobody left long questions for a second round, and nobody flip-flopped between options.
  1. Second round: some long-looking questions get a short first look and are solved at the end of that subject instead.
  2. Flip-flops: on a few of the slowest questions the option goes A, B, back to A.
Which questions change depends only on how they LOOK (difficulty, calculation, time), never on whether the answer was right.
No final answer and no second of total time changes, so scores stay the same.
Always starts from backup/bitsat.before_rounds.db, so running it twice gives the same result. generate.py undoes it."""
import pathlib, random, sqlite3
HERE = pathlib.Path(__file__).resolve().parent
DB, OLD = HERE / 'bitsat.db', HERE / 'backup' / 'bitsat.before_rounds.db'
PLAN = {   # attempt: subjects solved in two rounds with the chance a (medium, hard) calculation question is left for later; number of flip-flops
    2: dict(rounds={}, flips=3),                                                        # first mock: everything in one go
    5: dict(rounds={'Mathematics': (.25, .45)}, flips=3),                               # starts trying it in Maths
    6: dict(rounds={'Mathematics': (.40, .70), 'Physics': (.40, .70)}, flips=1)}        # does it properly
COLS = ['t_ms', 'event_type', 'question_id', 'option_before', 'option_after', 'palette_before', 'palette_after', 'nav_method', 'meta']
clk = lambda ms: f'{ms // 3600000}:{ms // 60000 % 60:02d}:{ms // 1000 % 60:02d}'


def blocks(ev):
    """The log as a list of blocks: one block per opened question, one per other event. Times become offsets."""
    out, prev = [], 0
    for e in ev:
        if e['question_id'] and e['event_type'] != 'Q_ENTER': out[-1]['ev'].append(dict(e, t_ms=e['t_ms'] - out[-1]['t0']))
        else: out.append(dict(q=e['question_id'], t0=e['t_ms'], gap=e['t_ms'] - prev, ev=[dict(e, t_ms=0)]))
        prev = e['t_ms']
    for b in out: b['dur'] = b['ev'][-1]['t_ms']
    return out


def edit(ev, plan, Q, rnd):
    B = blocks(ev); note = []
    seen = {}
    for n, b in enumerate(B):
        if b['q']: seen.setdefault(b['q'], []).append(n)
    for sec, (pm, ph) in plan['rounds'].items():
        first = [v[0] for q, v in seen.items() if Q[q]['section'] == sec and not Q[q]['is_bonus']]
        end = max(first); later = []
        for n in sorted(first)[:-1]:
            b = B[n]; q = Q[b['q']]; clicks = [e['t_ms'] for e in b['ev'][1:-1]]
            if len([x for x in seen[b['q']] if x <= end]) > 1 or not any(e['event_type'] == 'OPTION_SELECT' for e in b['ev']): continue
            if not q['calc_heavy'] or q['difficulty'] == 'Easy' or b['dur'] < 60000: continue
            if rnd.random() > (ph if q['difficulty'] == 'Hard' else pm): continue
            look = min(rnd.randint(11, 27) * 1000, min(clicks) - 4000)
            if look < 8000: continue
            later.append((n, look))
        second = []
        for n, look in later:
            b = B[n]; en, lv = b['ev'][0], b['ev'][-1]
            blank = dict(option_before=None, option_after=None, palette_before='not_answered', palette_after='not_answered')
            tail = [dict(en, **{**blank, 'nav_method': 'palette'})] + [dict(e, t_ms=e['t_ms'] - look) for e in b['ev'][1:]]
            second.append(dict(q=b['q'], gap=0, dur=b['dur'] - look, ev=tail))
            b['ev'] = [en, dict(lv, t_ms=look, **blank)]; b['dur'] = look
            note.append(f"{sec[:4]} Q{Q[b['q']]['q_no']}")
        B[end]['then'] = second
    B = [x for b in B for x in (b, *b.pop('then', []))]
    count = {}
    for b in B:
        if b['q']: count[b['q']] = count.get(b['q'], 0) + 1
    slow = [b for b in B if b['q'] and count[b['q']] == 1 and not Q[b['q']]['is_bonus'] and b['dur'] >= 80000 and [e['event_type'] for e in b['ev']] == ['Q_ENTER', 'OPTION_SELECT', 'Q_LEAVE']]
    for b in sorted(slow, key=lambda b: -b['dur'] / Q[b['q']]['ideal_sec'])[:plan['flips']]:
        en, se, lv = b['ev']; o = se['option_after']; x = 'ABCD'[('ABCD'.index(o) + 1) % 4]; t = se['t_ms']
        ch = lambda ms, f, to: dict(se, t_ms=int(ms), event_type='OPTION_CHANGE', option_before=f, option_after=to, palette_before='answered', palette_after='answered')
        b['ev'] = [en, dict(se, t_ms=int(t * .55)), ch(t * .78, o, x), ch(t, x, o), lv]
        note.append(f"flip Q{Q[b['q']]['q_no']}")
    out, now = [], 0
    for b in B:
        now += b['gap'] if b['ev'][0]['event_type'] != 'Q_ENTER' or b['gap'] else 0
        out += [dict(e, t_ms=now + e['t_ms']) for e in b['ev']]; now += b['dur']
    return out, note


def main():
    src = sqlite3.connect(f'file:{OLD.as_posix()}?mode=ro', uri=True); src.row_factory = sqlite3.Row
    cx = sqlite3.connect(DB)
    Q = {r['question_id']: dict(r) for r in src.execute('SELECT q.*, g.calc_heavy FROM questions q JOIN question_tags g USING(question_id)')}
    for i, plan in PLAN.items():
        rows = [dict(r) for r in src.execute('SELECT * FROM events WHERE attempt_id=? ORDER BY seq', (i,))]
        new, note = edit(rows, plan, Q, random.Random(f'rounds-{i}'))
        assert new[-1]['t_ms'] == rows[-1]['t_ms'], (i, new[-1]['t_ms'], rows[-1]['t_ms'])          # not one second added or lost
        last = lambda ev: {e['question_id']: e['option_after'] for e in ev if e['question_id']}
        assert last(new) == last(rows)                                                             # every final answer is the same
        cx.execute('DELETE FROM events WHERE attempt_id=?', (i,))
        base = i * 1000000
        cx.executemany(f"INSERT INTO events (event_id, attempt_id, seq, clock, {', '.join(COLS)}) VALUES ({','.join('?' * (4 + len(COLS)))})",
                       [(base + n, i, n, clk(e['t_ms']), *(e[c] for c in COLS)) for n, e in enumerate(new, 1)])
        print(f'attempt {i}: {len(note)} edits:', ', '.join(note) or 'none')
    cx.commit()


if __name__ == '__main__': main()
