"""Bonus: go or stay?  The one place where that decision is made (build_portal.py and test_bonus_call.py use it).

The bonus is a trade-off, not a default. Opening it locks the first 130 and forces a guess on every blank, so it is
only right when you are accurate enough, fast enough, and your own paper has stopped paying.

    skip     accuracy under 60% (today or on average): a fixed mistake is worth +4, a bonus question far less
    early    fewer than 110 questions seen
    unseen   questions you never opened are left: they pay the same +3 as a bonus question
    redo     more than 10 of your answers were quick guesses: solving those again pays at least as much, risk free
    late     no time for at least 6 bonus questions at your speed
    recheck  rechecks are fixing mistakes faster than the bonus would pay: stay
    busy     new answers are still coming: stay
    go       80%+ and the last minute that still fits all 12, or 60%+ and saturated

Standard library only. Change the numbers below to tune the advice."""

STRONG, DECENT = .80, .60        # accuracy bars, applied to the LOWER of today's accuracy and the average so far
SEEN = 110                       # questions seen before the bonus is worth thinking about
EARLY_LEFT = 30                  # minutes left at that point that count as "fast"
MAX_UNSEEN = 3                   # unopened questions allowed when you jump
MAX_GUESSED = 10                 # quick guesses allowed before the bonus; more than that and you gave up on your own paper
MIN_FIT, BONUS_N = 6, 12         # bonus questions that must fit / exist
LULL = 3                         # minutes in a row it must look dry
WINDOW = 10                      # minutes looked back to judge saturation
DRY = .5                         # saturated = the last 10 min paid under half of what the bonus would pay
TIRED = .05                      # bonus accuracy is taken 5 points lower: it comes last and you cannot go back
GUESS_SHARE = .1                 # guessing one blank takes a tenth of your own time per question


def value(p):
    """Average marks from one question answered at accuracy p (+3 right, -1 wrong)."""
    return 4 * p - 1


def profile(acc_today, acc_avg, bonus_acc_today, bonus_acc_avg, sec_q):
    """acc_*: real answers only, quick guesses left out. bonus_acc_*: the same in the four bonus subjects."""
    acc = min(acc_today, acc_avg)
    p = max(.05, min(bonus_acc_today, bonus_acc_avg) - TIRED)
    per10 = max(0, value(p)) * 600 / sec_q
    return dict(today=acc_today, avg=acc_avg, acc=acc, tier='strong' if acc >= STRONG else 'decent' if acc >= DECENT else 'low',
                p=p, each=value(p), sec_q=sec_q, per10=per10, need_min=BONUS_N * sec_q / 60)


def fits(f, pr):
    """Bonus questions you could do if you guessed every blank at this minute."""
    return max(0, min(BONUS_N, int(((180 - f['min']) * 60 - GUESS_SHARE * pr['sec_q'] * f['blanks']) / pr['sec_q'])))


def window_value(f, pr):
    """What your own paper is still paying per 10 minutes: new answers at your accuracy, plus what rechecks really changed.
    New answers cannot outnumber the blanks that are left, however fast you were going."""
    return min(f['new'], f['blanks']) * value(pr['today']) + f['old_net']


def decide(f, pr):
    """f: the state at one minute (min, seen, unseen, blanks, new, old_net of the last 10 min). Returns code and numbers."""
    n = fits(f, pr); jump = n * pr['each']; w = window_value(f, pr)
    dry = w < DRY * pr['per10']
    last = n == BONUS_N and fits(dict(f, min=f['min'] + 1), pr) < BONUS_N      # the last minute that still fits all 12
    if pr['tier'] == 'low': code = 'skip'
    elif f['seen'] < SEEN: code = 'early'
    elif f['unseen'] > MAX_UNSEEN: code = 'unseen'
    elif f.get('guessed', 0) > MAX_GUESSED: code = 'redo'
    elif n < MIN_FIT: code = 'late'
    elif f['old_net'] >= 4 and w >= pr['per10']: code = 'recheck'
    elif dry: code = 'go'
    elif pr['tier'] == 'strong' and (last or n < BONUS_N): code = 'go'
    elif f['old_net'] >= 4 and f['old_net'] >= f['new'] * value(pr['today']): code = 'recheck'
    else: code = 'busy'
    return dict(code=code, fits=n, jump=jump, window=w, dry=dry)


def walk(F, pr):
    """decide() for every minute. Going quiet for a minute or two is a lull, not saturation, so a short 'go' counts as busy
    unless it runs into the end or into 'late'."""
    D = [dict(f, **decide(f, pr)) for f in F]
    i = 0
    while i < len(D):
        j = i
        while j < len(D) and D[j]['code'] == D[i]['code']: j += 1
        if D[i]['code'] == 'go' and j - i < LULL and j < len(D) and D[j]['code'] != 'late':
            for d in D[i:j]: d['code'] = 'busy'
        i = j
    return D


def stay_value(f, pr):
    """What the rest of the test was worth at the pace of the last 10 minutes."""
    k = (180 - f['min']) / WINDOW
    return min(f['new'] * k, f['blanks']) * value(pr['today']) + f['old_net'] * k


def judge(F, pr, opened=None, actual_bonus=None):
    """The verdict for a whole test. F: one state per minute, each with `after` = marks really made from that minute on.
    opened: the minute you decided on the bonus, if you opened it. That is the minute the last guesses STARTED:
    once the blanks are guessed, everybody looks finished."""
    if opened is not None: F = [f for f in F if f['min'] <= opened]
    D = walk(F, pr)
    go = next((d for d in D if d['code'] == 'go'), None)
    fast = next((d for d in D if d['seen'] >= SEEN), None)
    must = pr['tier'] == 'strong' and fast is not None and fast['min'] <= 180 - EARLY_LEFT      # 80%+ and 110 seen with 30 min left
    if opened is not None:
        at = D[-1]; c = at['code']
        good = c == 'go' or (go is not None and c != 'skip')
        v = 'right_go' if good else 'lucky_go' if actual_bonus is not None and actual_bonus >= .75 * at['jump'] and c != 'skip' else 'wrong_go'
        return dict(verdict=v, at=at, go=go, gain=0, rows=D)
    if go is None and pr['tier'] != 'low' and D[-1]['code'] == 'redo':
        return dict(verdict='redo', at=next(d for d in D if d['code'] == 'redo'), go=None, gain=0, rows=D)
    if go is None:
        end = [d for d in D if d['seen'] >= SEEN]
        live = [d for d in end if d['code'] != 'late']; codes = [d['code'] for d in live]
        slow = not live or live[0]['min'] > 180 - EARLY_LEFT or codes[-1] in ('early', 'unseen')
        v = 'skip' if pr['tier'] == 'low' else 'slow' if slow else 'stay_recheck' if codes.count('recheck') > codes.count('busy') else 'stay_new'
        if must and v != 'stay_recheck': v = 'must_try'
        at = live[-1] if live else D[-1]
        if v == 'skip' and end: at = [d for d in end if d['fits'] == max(e['fits'] for e in end)][-1]      # the bonus at its best, to show how little it was
        return dict(verdict=v, at=at, go=None, gain=0, rows=D)
    gain = go['jump'] - go['after']
    v = 'missed' if gain >= 3 else 'close' if gain > -3 else 'must_try' if must else 'stay_paid'
    return dict(verdict=v, at=go, go=go, gain=gain, rows=D)


def recheck_grade(net, minutes, per_min_bonus):
    """Rechecks are judged by what they changed, never by how many there were."""
    if net <= -4: return 'hurt'
    if net >= 4: return 'paid' if minutes == 0 or net / minutes >= per_min_bonus else 'slow'
    return 'light' if minutes < 3 else 'dry'
