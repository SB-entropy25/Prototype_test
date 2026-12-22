"""Checks the bonus advice on made-up students.   python test_bonus_call.py"""
import bonus_call as bc


def student(acc, sec=75, seen110=125, new_until=160, rate=7, fix=None, broke=None, blanks_end=5, avg=None):
    """One state per minute. new_until: when new answers dry up. rate: new answers per 10 min before that.
    fix / broke: (from_min, to_min, how many answers) changed by rechecks."""
    pr = bc.profile(acc, avg or acc, acc, avg or acc, sec)
    def per(z, m): return z[2] / (z[1] - z[0]) if z and z[0] <= m < z[1] else 0
    new = {m: rate / 10 if m < new_until else 0 for m in range(90, 180)}
    old = {m: 4 * per(fix, m) - 4 * per(broke, m) for m in range(90, 180)}
    F = []
    for m in range(105, 180):
        seen = min(130, max(0, 110 + round((m - seen110) * 1.4)))
        F.append(dict(min=m, seen=seen, unseen=130 - seen, blanks=round(blanks_end + sum(new[k] for k in range(m, 180))),
                      new=round(sum(new[k] for k in range(m - 10, m))), old_net=round(sum(old[k] for k in range(m - 10, m))),
                      after=round(sum(new[k] * bc.value(acc) + old[k] for k in range(m, 180)))))
    return F, pr


def check(name, want, got, extra=''):
    ok = got in want if isinstance(want, tuple) else got == want
    print(('ok    ' if ok else 'FAIL  ') + f'{name}: {got} {extra}'); return ok


def main():
    R = []
    run = lambda *a, op=None, got=None, **k: bc.judge(*student(*a, **k), op, got)
    say = lambda r: f"(go {r['go']['min'] if r['go'] else '-'}, gain {r['gain']:.0f})"

    r = run(.85, seen110=120, new_until=150); R.append(check('85% accurate, 110 seen with 60 min left, dries up', 'missed', r['verdict'], say(r)))
    r = run(.85, seen110=140, new_until=175); R.append(check('85%, 40 min left at 110, new answers never dry up', ('missed', 'must_try'), r['verdict'], say(r)))
    r = run(.85, sec=110, seen110=145, new_until=180); R.append(check('85%, 35 min left at 110, but too slow for the bonus', 'must_try', r['verdict'], say(r)))
    r = run(.70, new_until=155); R.append(check('70%, saturated at 2:35', 'missed', r['verdict'], say(r)))
    r = run(.70, new_until=180); R.append(check('70%, still solving till the bell', 'stay_new', r['verdict'], say(r)))
    r = run(.45, new_until=150); R.append(check('45%, saturated', 'skip', r['verdict'], say(r)))
    r = run(.45, sec=60, new_until=140); R.append(check('45% but very fast', 'skip', r['verdict'], say(r)))
    r = run(.85, avg=.50, new_until=150); R.append(check('85% today, 50% average so far', 'skip', r['verdict'], say(r)))
    r = run(.70, sec=130, seen110=162, new_until=180); R.append(check('70% but slow: 110 seen at 2:42', 'slow', r['verdict'], say(r)))
    r = run(.70, new_until=150, fix=(150, 160, 5)); R.append(check('70%, saturated, then rechecks fix 5 answers in 10 min', True, r['go'] is None or r['go']['min'] >= 160, say(r)))
    r = run(.70, new_until=145, fix=(150, 178, 14)); R.append(check('70%, rechecks keep fixing till the end', ('stay_recheck', 'stay_paid'), r['verdict'], say(r)))
    r = run(.70, new_until=150, broke=(155, 178, 3)); R.append(check('70%, saturated, rechecks only break answers', 'missed', r['verdict'], say(r)))
    r = run(.70, new_until=180, op=150, got=4); R.append(check('70%, opened the bonus while still solving', 'wrong_go', r['verdict']))
    F, pr = student(.70, new_until=180, blanks_end=12)      # guesses every blank at 2:46 while still solving, opens at 2:48
    for f in F:
        if f['min'] > 166: f['blanks'] = f['new'] = 0
    R.append(check('70%, guessed all blanks while still solving: judged before the guesses', 'wrong_go', bc.judge(F, pr, 166, 4)['verdict']))
    r = run(.70, new_until=145, op=157, got=18); R.append(check('70%, opened it once saturated', 'right_go', r['verdict']))
    r = run(.45, new_until=145, op=157, got=2); R.append(check('45%, opened it anyway', 'wrong_go', r['verdict']))

    F, pr = student(.70, seen110=70, new_until=105, blanks_end=0)      # clicked through 40 questions, then sat there
    for f in F: f['guessed'] = 40
    R.append(check('70%, 40 early guesses and nothing blank', 'redo', bc.judge(F, pr)['verdict']))
    for f in F: f['guessed'] = 6
    R.append(check('70%, only 6 guesses and dried up', 'missed', bc.judge(F, pr)['verdict']))

    F, pr = student(.70, new_until=180)                     # a 2-minute lull in the middle of steady solving
    for f in F:
        if f['min'] in (150, 151): f['new'] = 1
    R.append(check('70%, two quiet minutes are not saturation', 'stay_new', bc.judge(F, pr)['verdict']))

    # more accuracy must never turn "go" into "skip", and less must never turn "skip" into "go"
    F, _ = student(.70, new_until=150); order = []
    for p in (.40, .50, .59, .60, .70, .80, .90): order.append(any(bc.decide(f, bc.profile(p, p, p, p, 75))['code'] == 'go' for f in F))
    R.append(check('advice only gets bolder as accuracy rises', True, order == sorted(order), str(order)))
    slow = [sum(bc.decide(f, bc.profile(.7, .7, .7, .7, s))['code'] == 'go' for f in F) for s in (50, 75, 100, 150, 220)]
    R.append(check('slower students get a shorter window', True, slow[-1] < slow[0], str(slow)))
    g = [bc.recheck_grade(20, 10, 1.1), bc.recheck_grade(0, 8, 1.1), bc.recheck_grade(0, 1.5, 1.1), bc.recheck_grade(-8, 5, 1.1), bc.recheck_grade(4, 12, 1.1)]
    R.append(check('rechecks: +20 in 10 min, 0 in 8, 0 in 1.5, -8 in 5, +4 in 12', ['paid', 'dry', 'light', 'hurt', 'slow'], g))
    print(f'\n{sum(R)} of {len(R)} passed'); return all(R)


if __name__ == '__main__': raise SystemExit(0 if main() else 1)
