"""Every "too slow", "too fast" and "looks like a guess" rule, in one place. analyze.py and build_portal.py both use it.

There is no fixed number of seconds here. A time is only ever compared with two things from the SAME paper:
    own    this student's own average for that subject in this test
    cls    the class average for that exact question
The allotted time (questions.ideal_sec) is shown to the student, but it decides nothing: it often does not match the real question.

    overtime    over 2x own AND slower than the class, OR over 1.75x cls
                (a question that is long for everyone is not your overtime: one second past the class is enough to count)
    rushed      under 0.75x own, AND under 0.5x cls     both needed, so a subject you are quick in is not "rushed"
    panic move  an easy one right after overtime, wrong in under 0.6x own
    worked on   at least a quarter of cls; anything less was only a glance
    your clock  half of own: no method yet? leave it for round 2.  Then: solving? carry on.  At the overtime limit: stop.
    guess       points for speed, both needed: under 0.35x own and 0.2x cls, or half marks under 0.5x own and 0.35x cls

Change a number here, then run  analyze.py  and  build_portal.py."""
import statistics as st

OVER_YOU, OVER_CLASS = 2.0, 1.75
LOOK_YOU = .5                      # no method by this share of the student's own average: leave the question for round 2
RUSH_YOU, RUSH_CLASS = .75, .5
PANIC_YOU = .6                     # an easy one right after a long fight, wrong in under this x own average
WORKED = .25                       # share of cls
TRIED = .5                         # share of cls that counts as a real try
FAST_YOU, FAST_CLASS = .35, .2     # a click this fast had no time for solving
QUICK_YOU, QUICK_CLASS = .5, .35
BLINK_YOU = .25

RULES = [('overtime_you', OVER_YOU, "Overtime: longer than this x the student's own subject average in this test, and slower than the class on that question"),
         ('overtime_class', OVER_CLASS, '...or longer than this x the class average for that question'),
         ('look_you', LOOK_YOU, "No method by this x the student's own subject average: leave it for round 2"),
         ('rushed_you', RUSH_YOU, "Rushed: shorter than this x the student's own subject average"),
         ('rushed_class', RUSH_CLASS, '...and shorter than this x the class average for that question'),
         ('panic_you', PANIC_YOU, 'Panic move after overtime: easy one wrong in under this x own subject average'),
         ('worked_on_class', WORKED, 'Worked on: at least this x the class average, less is a glance'),
         ('guess_fast_you', FAST_YOU, 'Guess, very fast: shorter than this x own average (real tries only)'),
         ('guess_fast_class', FAST_CLASS, '...and shorter than this x the class average'),
         ('guess_quick_you', QUICK_YOU, 'Guess, fairly fast: shorter than this x own average (real tries only)'),
         ('guess_quick_class', QUICK_CLASS, '...and shorter than this x the class average'),
         ('guess_blink_you', BLINK_YOU, 'Guess, extra points: shorter than this x own average (real tries only)')]
RETIRED = ('fast_ratio', 'fast_abs_sec', 'time_sink_ratio')      # old rules that used the allotted time or fixed seconds


def own_average(rows, only_tried=False):
    """rows: (subject, seconds spent, class average) for every main question the student opened. Returns {subject: seconds}.
    only_tried leaves glances and quick guesses out, otherwise a paper full of guesses would make every guess look normal."""
    out = {}
    for sec in dict.fromkeys(r[0] for r in rows):
        mine = [r for r in rows if r[0] == sec]; real = [r[1] for r in mine if r[1] >= TRIED * r[2]]
        out[sec] = st.mean(r[1] for r in mine) if not only_tried else st.mean(real) if len(real) >= 3 else st.mean(r[2] for r in mine)
    return out


def overtime(sec, own, cls):
    """None, or which limit was passed: 'you', 'class', 'both'."""
    y, c = sec > OVER_YOU * own and sec > cls, sec > OVER_CLASS * cls
    return 'both' if y and c else 'you' if y else 'class' if c else None


def limit(own, cls): return min(max(OVER_YOU * own, cls), OVER_CLASS * cls)
def rushed(sec, own, cls): return sec < RUSH_YOU * own and sec < RUSH_CLASS * cls
def worked_on(sec, cls): return sec >= WORKED * cls
def look_by(own): return LOOK_YOU * own           # can you see the method by now? if not, leave it for round 2
def full_look(own, cls): return min(own, cls)     # a whole question's worth of time: leaving only after this was leaving late
def very_fast(sec, own, cls): return sec <= FAST_YOU * own and sec <= FAST_CLASS * cls


def speed_points(sec, own, cls):
    """The speed part of the guess score."""
    fast = .45 if very_fast(sec, own, cls) else .25 if sec <= QUICK_YOU * own and sec <= QUICK_CLASS * cls else 0
    return fast + (.20 if sec <= BLINK_YOU * own else 0)
