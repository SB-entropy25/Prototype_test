/* Canvas · BITSAT mock analysis. Reads window.PORTAL (built by build_portal.py). No libraries, no network. */
(() => {
const D = window.PORTAL;
const $ = s => document.querySelector(s);
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('canvas.' + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('canvas.' + k, JSON.stringify(v)); } catch {} },
};
const S = { mock: D.tests.length, targets: store.get('targets', D.targets), filter: null, sel: null, chAll: true, band: store.get('band2', 'goal') };

/* ── helpers ── */
const clock = sec => { sec = Math.round(sec); return `${Math.floor(sec / 3600)}:${String(Math.floor(sec / 60) % 60).padStart(2, '0')}`; };
const hms = sec => `${clock(sec)}:${String(Math.round(sec) % 60).padStart(2, '0')}`;
const mmss = sec => { sec = Math.round(sec); return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`; };
const pct = a => a == null ? '–' : Math.round(a * 100) + '%';
const sg = n => (n > 0 ? '+' : n < 0 ? '−' : '±') + Math.abs(Math.round(n));
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const dt = s => new Date(s + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
const accCol = a => a == null ? 'var(--c-b8b4ab)' : a < .5 ? 'var(--c-c0392b)' : a < .65 ? 'var(--c-d9822b)' : a < .8 ? 'var(--c-86a33a)' : 'var(--c-2e7a4b)';
const CAP = ['var(--c-f2c230)', 'var(--c-3d8b52)', 'var(--c-3a66b5)'];
const SEC = { Physics: 'var(--c-3f6fb0)', Chemistry: 'var(--c-2f8a7a)', English: 'var(--c-c2703a)', 'Logical Reasoning': 'var(--c-8b62b3)', Mathematics: 'var(--c-b38f2a)' };
const short = s => ({ Bonus: 'Bonus', 'Logical Reasoning': 'LR', Mathematics: 'Maths', Chemistry: 'Chem', Physics: 'Phy', English: 'Eng' }[s] || s);
const secOf = n => n <= 30 ? 'Physics' : n <= 60 ? 'Chemistry' : n <= 70 ? 'English' : n <= 90 ? 'Logical Reasoning' : n <= 130 ? 'Mathematics'
  : ['Physics', 'Chemistry', 'Mathematics', 'Logical Reasoning'][Math.floor((n - 131) / 3)];
const qn = n => n > 130 ? 'B' + (n - 130) : 'Q' + n;
const chip = (n, cls = '') => `<button class="q ${cls}" data-q="${n}">${qn(n)}</button>`;
/* official BITS cutoffs. A mock is judged by the year its paper is based on; a programme not offered that year borrows the nearest year, and says so */
const cutoffsOf = (t = T()) => t.cuts = t.cuts || D.cutoffs.map(c => { const yr = c.y[t.year] ? t.year : Object.keys(c.y).map(Number).sort((a, b) => Math.abs(a - t.year) - Math.abs(b - t.year))[0]; return { ...c, yr, off: yr !== t.year, cutoff: c.y[yr] }; });
const cut = (code, t) => cutoffsOf(t).find(c => c.code === code), dreams = t => S.targets.map(c => cut(c, t)).filter(Boolean);
const cutL = c => c.cutoff + (c.off ? ` (${c.yr})` : '');
const T = () => D.tests[S.mock - 1];
const prevT = () => D.tests[S.mock - 2];
const QUAL = {
  perfect: ['Perfect', 'var(--c-2e7a4b)', 'Right, and inside both time limits'], overtime: ['Took too long', 'var(--c-d9822b)', 'Over 2× your subject average and slower than the class, or over 1.75× the class time for that question'],
  confused: ['Went back and forth', 'var(--c-8b62b3)', 'A second full fight, or 2+ option changes'], wasted: ['Rushed, wrong', 'var(--c-e0796b)', 'Wrong in under half the class time, and well under your own average'],
  plain_wrong: ['Wrong', 'var(--c-c0392b)', 'Wrong, but not from rushing'], guess: ['Guessed', 'var(--c-d0467f)', 'Answered so fast it looks like a guess'],
  dead: ['Time spent, left blank', 'var(--c-8f9198)', 'Worked on it, then left it blank'], skipped: ['Skipped', 'var(--c-d6d0c3)', 'Left blank after a glance'],
};
const MIST = { misread: ['Misread the question', 'You told us you misread it'], unstudied: ['Not studied yet', 'You told us this chapter is still pending'], silly: ['Silly mistakes', 'Easy question, wrong'], concept: ['Concept gap', 'Normal time, still wrong'], rushed: ['Rushed', 'Wrong in under half the class time, and well under your own average'],
  time_sink: ['Long fight, still wrong', 'Fought it long, still wrong'], changed_correct_to_wrong: ['Changed a right answer', 'You had it right first'], guess: ['Guessed', 'Looked like a guess'] };

function predict(score, t = T()) {
  const all = cutoffsOf(t).filter(c => !c.off).sort((a, b) => b.cutoff - a.cutoff), be = all.filter(c => c.be), ok = be.filter(c => c.cutoff <= score), up = be.filter(c => c.cutoff > score);
  const near = up.filter(c => c.cutoff === up[up.length - 1].cutoff)[0], best = ok[0] || all.filter(c => c.cutoff <= score)[0] || null;
  return { best, also: ok.slice(1, 3), near, margin: best ? score - best.cutoff : null };
}
const HAND = 'font-family="Ink Free,Segoe Print,cursive"';

/* ── header + tabs ── */
function renderTabs() {
  $('#who').innerHTML = `<b>${D.user.name[0]}</b>${D.user.name} · BITSAT 2027`;
  $('#tabs').innerHTML = D.tests.map(t => `<button class="tab" role="tab" aria-selected="${t.mock === S.mock}" data-mock="${t.mock}">Mock ${t.mock}<b>${t.score.total}</b><small>${dt(t.date)}</small></button>`).join('');
}

/* hover breakdown for Earned / Lost */
function marksTip(t, kind) {
  const avg = t.overtime.sec_avg, right = kind === 'right';
  const qs = t.sheet.filter(x => x.st === (right ? 'correct' : 'wrong'));
  const min = a => a.reduce((s, x) => s + x.t, 0) / 60, ot = qs.filter(x => x.otr);
  const row = (k, v) => `<div class="tr"><span>${k}</span><b>${v}</b></div>`;
  const by = {}; qs.forEach(x => by[short(x.sec)] = (by[short(x.sec)] || 0) + 1);
  const subj = Object.entries(by).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(' · ');
  const m = min(qs);
  let h = `<b>${right ? `+${3 * qs.length} from ${qs.length} right answers` : `−${qs.length} from ${qs.length} wrong answers`}</b><div class="sep"></div>`
    + row('Time spent on them', `${Math.round(m)} min`) + row('Average per question', mmss(qs.length ? m * 60 / qs.length : 0))
    + row('Overtimed', `${ot.length} Qs · ${Math.round(min(ot))} min`);
  if (right) {
    const onT = qs.filter(x => !x.otr).length, fast = qs.filter(x => x.t < x.top).length;
    h += row('Marks from overtimed ones', `+${3 * ot.length}`) + row('Inside both time limits', `${onT} Qs`) + row('Faster than the topper', `${fast} Qs`);
  } else {
    const gs = qs.filter(x => x.gx).length, easy = qs.filter(x => x.d === 'E').length;
    h += row('Lost in overtimed ones', `−${ot.length} <small>(−${4 * ot.length} real)</small>`) + row('Guesses among them', `${gs} Qs`) + row('Easy ones among them', `${easy} Qs`)
      + row('Real cost (missed +3 too)', `−${4 * qs.length}`);
  }
  return h + `<div class="sep"></div><div class="sm">${subj}</div><div class="sm">Click to see them</div>`;
}

/* ── question sets: every insight is a named set of questions, so any card can open its questions and link to the others ── */
const catOf = x => x.ch, SUBJ = ['Physics', 'Chemistry', 'English', 'Logical Reasoning', 'Mathematics'];
const missed = x => x.st !== 'correct', isMain = x => x.n <= 130, isBlank = x => x.st === 'unattempted' || x.st === 'not_visited';
function getSet(key, t = T()) {
  if (key.includes('~')) { const [a, b] = key.split('~').map(k => getSet(k, t)); return { title: `${a.title} + ${b.title}`, fn: x => a.fn(x) && b.fn(x), go: a.go }; }
  const i = key.indexOf(':'), k = i < 0 ? key : key.slice(0, i), v = i < 0 ? '' : key.slice(i + 1);
  const nos = a => { const s = new Set(a); return x => s.has(x.n); }, k9 = t.recheck;
  const step = k === 'st' ? t.potential.steps.find(s => s.key === v) : null;
  switch (k) {
    case 'all': return { title: 'All questions', fn: () => true, go: '#answers' };
    case 'right': return { title: 'Right answers', fn: x => x.st === 'correct', go: '#answers' };
    case 'wrong': return { title: 'Wrong answers', fn: x => x.st === 'wrong', go: '#mistakes' };
    case 'blank': return { title: 'Left blank', why: 'Even one of these keeps the bonus locked. That only matters once your own paper has dried up.', fn: x => isMain(x) && isBlank(x), go: '#bonusCard' };
    case 'guess': return { title: 'Guesses', why: 'Marked by you, or answered far faster than the question needs.', fn: x => x.gx, go: '#c-guess' };
    case 'mine': return { title: 'Guesses you marked', fn: x => x.mine, go: '#c-guess' };
    case 'unsaid': return { title: 'Looks like a guess', why: 'Answered far faster than the question needs. Tell us if you guessed.', fn: x => x.gx && !x.mine, go: '#c-guess' };
    case 'sure': return { title: 'Wrong, and you never doubted it', why: 'Not marked, not changed, not guessed. You walked out thinking these were right.', fn: x => isMain(x) && x.st === 'wrong' && !x.mk && !x.chg && !x.gx, go: '#told' };
    case 'slips': return { title: 'Careless ones', why: 'Silly mistakes, misreads and rushed clicks. You could have had these.', fn: x => isMain(x) && x.st === 'wrong' && !x.gx && ['silly', 'misread', 'rushed'].includes(x.mt), go: '#told' };
    case 'nys': return { title: 'From chapters you haven’t studied', why: 'You told us these are pending. They need a first read, not a fix.', fn: x => !!x.nys, go: '#told' };
    case 'leftb': return { title: 'Worked on, left blank', why: 'You really worked on it, then left it. With 2 options ruled out, a pick is worth +1 on average.', fn: x => isMain(x) && isBlank(x) && !glance(x) && !x.nys, go: '#told' };
    case 'again': return { title: 'Same chapters, wrong again', why: 'These chapters cost you marks in the last mock too.', fn: (s => x => isMain(x) && x.st !== 'correct' && s.has(x.ch))(new Set(((againOf(t) || {}).again || []).map(c => c.ch))), go: '#againCard' };
    case 'redo': return { title: 'Solve these again', why: 'You got them wrong, but most of the class got them right. Solve each one with the solution closed.', fn: nos(redoList(t)), go: '#next' };
    case 'redoleft': { const R = rtOf(t).runs || []; return { title: 'Still to fix', why: 'You have not solved these in a retest yet.', fn: nos(redoList(t).filter(n => !R.some(r => r.qs.includes(n) && rtRes(t, { ...r, qs: [n] }).fixed))), go: '#next' }; }
    case 'fx': case 'fxl': case 'fxe': { const F = k === 'fx' ? new Set() : fixedOf(t), L = t.sheet.filter(x => FXT[v][2](x) && !F.has(x.n)); return { title: FXT[v][0], why: FXT[v][1], fn: nos((k === 'fxe' ? easyFirst(L).slice(0, 10) : L).map(x => x.n)), go: '#redoBox' }; }
    case 'lucky': return { title: 'Right, but by a guess', why: 'You got the mark without knowing it. Revise these like wrong ones.', fn: x => x.gx && x.st === 'correct', go: '#c-guess' };
    case 'pk': { const [a, b] = v.split('|'); return { title: KIND[a][0] + (b ? ': ' + b : ''), why: { quick: 'Not hard, and the class needs under 1:23. Take these on sight.', long: 'Not hard, but over 1:23 for the class. Save these for round 2.', hard: 'Rated hard, or under 40% of the class got it. Leave fast, try last.' }[a], fn: x => isMain(x) && kindOf(x) === a && (!b || x.sec === b), go: '#pickCard' }; }
    case 'pkx': return { title: 'Quick ones missed' + (v ? ': ' + v : ''), why: 'Not hard and not long. You guessed, got it wrong or left it.', fn: x => isMain(x) && kindOf(x) === 'quick' && (missed(x) || x.gx) && (!v || x.sec === v), go: '#pickCard' };
    case 'reach': return { title: 'Quick ones left blank', why: 'Not hard and not long. You never answered them.', fn: x => isMain(x) && isBlank(x) && kindOf(x) === 'quick', go: '#pickCard' };
    case 'pkl': return { title: 'Long ones that should have waited', why: 'Simple but long. On the first look they came out wrong or over time.', fn: trap, go: '#pickCard' };
    case 'pkt': return { title: 'Quick ones that waited past 2:00', fn: x => isMain(x) && kindOf(x) === 'quick' && (x.seen == null || x.seen >= 7200), go: '#pickCard' };
    case 'chg': return { title: 'Answers you changed', fn: x => x.chg > 0, go: '#c-change' };
    case 'ot': return v === 'you' ? { title: 'Too long for you', why: 'Over 2× your own average for that subject, and slower than the class.', fn: x => x.otr === 'you' || x.otr === 'both', go: '#c-over' } : { title: 'Too long against the class', why: 'Over 1.75× the class time for that exact question.', fn: x => x.otr === 'class' || x.otr === 'both', go: '#c-over' };
    case 'over': return { title: 'Long fights', why: 'Over 2× your subject average and slower than the class, or over 1.75× the class time for that question.', fn: x => !!x.otr, go: '#c-over' };
    case 'easy': return { title: 'Easy ones missed', fn: x => x.d === 'E' && isMain(x) && missed(x), go: '#c-diff' };
    case 'class': return { title: 'Class got it, you didn’t', why: '70% or more of the class got these right.', fn: x => x.coh >= 70 && isMain(x) && missed(x), go: '#c-class' };
    case 'calc': return { title: 'Calculation-heavy', fn: x => x.calc, go: '#c-calc' };
    case 'mark': return { title: 'Marked for review', fn: x => x.mk, go: '#c-marked' };
    case 'never': return { title: 'Marked, never reopened', fn: nos(t.marked.never), go: '#c-marked' };
    case 'late': return { title: 'Easy ones met after 2:00', why: 'Easy, or 70%+ of the class gets them right. You first opened them after 2:00.', fn: nos(t.late_easy.map(e => e.q)), go: '#routeCard' };
    case 'loop': return { title: 'Reopened while rechecking', fn: nos(k9.on ? k9.qs : []), go: '#loopCard' };
    case 'loopchg': return { title: 'Changed in the last 45 min', fn: nos(k9.change_qs), go: '#loopCard' };
    case 'rush': return { title: 'Your quick guesses', fn: nos(t.rush ? t.rush.qs : []), go: '#bonusCard' };
    case 'burst': return { title: 'Guessed too early', why: 'Guessed long before the bonus could be opened.', fn: nos(t.bursts.flatMap(b => b.qs)), go: '#timeline' };
    case 'r2': return { title: 'Answered in round 2' + (v ? ': ' + v : ''), why: 'Left on the first look, answered properly later.', fn: nos(t.rounds.filter(r => !v || r.sec === v).flatMap(r => r.qs)), go: '#roundCard' };
    case 'r2lost': return { title: 'Left, then guessed or blank', why: 'Left on the first look and never properly answered.', fn: nos(t.rounds.flatMap(r => r.lost_qs)), go: '#roundCard' };
    case 'left': return { title: 'Left on the first look: ' + v, fn: nos(t.rounds.filter(r => r.sec === v).flatMap(r => [...r.qs, ...r.lost_qs])), go: '#roundCard' };
    case 'conf': return { title: 'Went back and forth', why: 'A second long fight on the same question, or 2+ option changes.', fn: x => !!x.cf, go: '#c-conf' };
    case 'sig': return { title: 'Worth a recheck, not reopened', why: 'Answered very fast or marked for review, and not opened in the last 15 minutes.', fn: nos(t.last15 ? t.last15.doubt_qs : []), go: '#loopCard' };
    case 'panic': return { title: 'Lost right after a long fight', fn: nos(t.panic.map(p => p.q)), go: '#c-ripple' };
    case 'chgd': return { title: 'Changed while solving', fn: nos(t.changing.during.qs), go: '#c-change' };
    case 'chgb': return { title: 'Changed on coming back', fn: nos(t.changing.back.qs), go: '#c-change' };
    case 'l45': { const s = new Set(t.track.filter(v => v[0] >= 8100).map(v => v[4])); return { title: 'Opened in the last 45 min', fn: x => s.has(x.n), go: '#timeline' }; }
    case 'dead': return { title: 'Time spent, left blank', fn: x => isMain(x) && isBlank(x) && !glance(x), go: '#c-over' };
    case 'st': return { title: step && step.added ? 'Careless ones, wrong' : (STEP[v] || [v])[0], why: step && step.added ? 'Easy ones you lost, plus the ones you told us you could have had.' : STEP[v] && STEP[v][1], fn: nos(step ? stepQs(t, step) : []), go: '#fixes' };
    case 'ql': return { title: QUAL[v][0], why: QUAL[v][2], fn: x => x.ql === v, go: '#c-quality' };
    case 'mt': return { title: (MIST[v] || [v])[0], why: (MIST[v] || [])[1], fn: x => isMain(x) && x.st === 'wrong' && (x.mt || 'concept') === v, go: '#c-mist' };
    case 'sec': return { title: v, fn: x => isMain(x) && x.sec === v, go: '#zones' };
    case 'sub': return { title: v, fn: x => isMain(x) && (x.sub === v || x.sec === v), go: '#zones' };
    case 'ch': return { title: v, fn: x => isMain(x) && x.ch === v, go: '#heat', chapter: v };
    case 'ty': return { title: v, fn: x => isMain(x) && x.ty === v, go: '#types' };
    case 'fmt': return { title: v, fn: x => isMain(x) && x.fmt === v, go: '#types' };
    case 'd': return { title: { E: 'Easy', M: 'Medium', H: 'Hard' }[v] + ' questions', fn: x => isMain(x) && x.d === v, go: '#c-diff' };
    case 'q': return { title: v.split(',').map(n => qn(+n)).join(', '), fn: nos(v.split(',').map(Number)), go: '#answers', plain: true };
  }
  return { title: key, fn: () => false, go: '#answers' };
}
const STEP = { bonus: ['Blanks that locked the bonus', 'These blanks kept the 12 bonus questions shut.'], redo: ['Guessed with time left', 'You clicked through these early. There was time to solve them.'], silly: ['Silly mistakes', 'Easy questions, normal time, still wrong.'], flip: ['Right first, then changed', 'You had the correct option and changed it.'],
  rushed: ['Rushed answers', 'Wrong in under half the class time, and well under your own average.'], burst: ['Guessed too early', 'Guessed long before the bonus could be opened.'], time: ['Long fights', 'Each one went past your limit. The extra minutes were worth more elsewhere.'] };
/* one count per habit, everywhere: the marks stop where the bonus number takes over, the count does not */
const KINDN = { flip: 'changed_correct_to_wrong', rushed: 'rushed', silly: 'silly' };
const stepQs = (t, s) => !KINDN[s.key] || !t.potential.steps.some(z => z.key === 'bonus') ? s.qs : [...new Set([...s.qs, ...t.sheet.filter(x => isMain(x) && x.st === 'wrong' && !x.mine && !x.out && x.mtb === KINDN[s.key]).map(x => x.n)])].sort((a, b) => a - b);
const LINKKEYS = ['over', 'pkx', 'pkl', 'mine', 'conf', 'r2', 'r2lost', 'mark', 'class', 'panic', 'late', 'loop', 'loopchg', 'rush', 'burst', 'mt:changed_correct_to_wrong', 'mt:silly', 'mt:rushed', 'mt:concept', 'mt:time_sink', 'calc', 'blank'];
const tagsOf = x => LINKKEYS.filter(k => getSet(k).fn(x));
/* what else is true of these questions? the strongest overlaps become links */
function overlaps(key, qs) {
  if (qs.length < 3 || key.includes('~')) return [];
  const own = getSet(key), me = new Set(qs.map(x => x.n)), out = [];
  const cand = [...LINKKEYS, ...SUBJ.map(s => 'sec:' + s), 'd:E', 'd:H'].filter(k => k !== key && !(key.startsWith('sec:') && k.startsWith('sec:')));
  cand.forEach(k => { const st = getSet(k); if (st.title === own.title) return; const c = T().sheet.filter(x => me.has(x.n) && st.fn(x)).length, base = T().sheet.filter(x => isMain(x) && st.fn(x)).length / 130;
    if (c >= 2 && c < qs.length && c / qs.length >= .25) out.push([k, c, st.title, (c / qs.length) / (base + .05)]); });
  return out.sort((a, b) => b[3] - a[3]).slice(0, 4);
}
const rel = (...L) => `<div class="rel"><span>See also</span>${L.filter(Boolean).map(([h, l]) => h[0] === '#' ? `<a href="${h}">${l}</a>` : `<button data-set="${h}">${l}</button>`).join('')}</div>`;
/* which overtime rule did it break: your own subject average (2x, and slower than the class), the class time for that question (1.75x), or both */
const otWhy = (x, t = T()) => { const a = t.overtime.sec_avg[x.sec] || 0, you = a ? x.t / a : 0, cls = x.t / x.cls; return { avg: a, you, cls, byYou: x.otr === 'you' || x.otr === 'both', byCls: x.otr === 'class' || x.otr === 'both' }; };
const otText = (x, t) => { const w = otWhy(x, t), y = `<b>${w.you.toFixed(1)}×</b> your ${short(x.sec)} average (${mmss(w.avg)})`, c = `<b>${w.cls.toFixed(1)}×</b> the class time (${mmss(x.cls)})`; return w.byYou && w.byCls ? `${y} and ${c}` : w.byYou ? `${y}, and slower than the class (${mmss(x.cls)})` : `${c}. By your own average it is fine: ${w.you.toFixed(1)}×`; };
const openBtn = (key, label) => `<button class="open" data-set="${key}">${label}</button>`;
const NEW = '<span class="new">New</span>';
const cmin = m => clock(m * 60);
const small = matchMedia('(max-width:640px)');
const secs = s => s < 60 ? Math.round(s) + 's' : mmss(s);
/* your own clock, from this mock: 'look' = half your usual time (no method by then? leave it), 'stop' = the overtime limit. No fixed seconds */
const glance = x => x.t < .25 * x.cls;
const at5 = s => mmss(5 * Math.round(s / 5));
const byPace = (t, k, subs = ['Mathematics', 'Physics']) => subs.map(s => `${short(s)} ${at5(t.paces[s][k])}`).join(', ');
const lookRule = (t, subs) => `No method by half your usual time (${byPace(t, 'look', subs)})? Leave it for round 2.`;
const roundOne = t => `One full round of quick ones first. ${lookRule(t)}`;

/* ── the tiles under “More insights”: each carries its own number ── */
function renderNav() {
  const t = T(), p = prevT(), hab = ['silly', 'misread', 'rushed', 'changed_correct_to_wrong', 'guess'].reduce((n, k) => n + (t.mistakes[k] || []).length, 0);
  const N = [['fixes', 'Marks you can win back', t.potential.total > t.score.total ? `${plural(t.potential.total - t.score.total, 'mark')}, explained` : 'nothing big to fix'], ['mistakes', 'Why you lost marks', `${hab} of ${t.sheet.filter(x => isMain(x) && x.st === 'wrong').length} were habits`], ['sections', 'Weak chapters', `${short(studyOf(t).s)} needs you most`], ['time', 'Time management', `${plural(t.overtime.n, 'long fight')}`], ['last45', 'Last 45 minutes', t.bonus.unlocked ? `bonus gave ${sg(t.bonus.marks)}` : { 'right to stay': 'right to skip the bonus' }[callOf(t).nav[0]] || callOf(t).nav[0]],
    ['hours', 'Paper strategy', `${t.phases[0].correct} right in 30 min`], ['compare', `You vs ${t.compare.goal.target.score} scorers`, 'subject by subject'], ['answers', 'Question by question', 'every click you made'], ['progress', 'Mock-to-mock progress', p ? `${sg(t.score.total - p.score.total)} since Mock ${p.mock}` : 'starts with your next mock'],
    ['score', 'Full scorecard', `${t.rank.percentile.toFixed(1)} percentile`], !$('#told').hidden && ['you', 'What you felt', 'vs what you did']].filter(Boolean);
  $('#jump').innerHTML = N.map(([id, l, v]) => `<button data-deep="${id}" aria-expanded="${S.deep === id}"><em hidden>★ Must see</em><b>${l}</b><span>${v}</span></button>`).join('');
  $('#compare h2').textContent = `You vs ${t.compare.goal.target.score} scorers`;
}

/* ═════ guesses. Your word beats ours: a mark by you counts, "I solved it" clears ours, and everything below follows ═════ */
const gStore = t => store.get('guess.' + t.attempt, {}), isAns = x => x.st === 'correct' || x.st === 'wrong';      // {question: 'me' | 'bonus' | 'no'}
const ckOf = t => store.get('chk.' + t.attempt, {});      // check-in answers: {gut, plan, end, feel, slip, why: {question: 'slip' | 'read' | 'hurry' | 'dk'}, ch: [chapters not studied yet]}
function applyGuesses(t, clean) {      // clean = as if the student had told us nothing
  const ck = clean ? {} : ckOf(t), WHY = ck.why || {}; t.nys = new Set(ck.ch || []);
  const m = clean ? {} : gStore(t), notRush = !clean && store.get('ans.' + t.attempt, null) === 'no' ? new Set(t.rush ? t.rush.qs : []) : new Set();
  t.potential0 = t.potential0 || t.potential;
  t.sheet.forEach(x => {
    if (x.ql0 === undefined) { x.ql0 = x.ql; x.mt0 = x.mt; }
    x.gm = m[x.n] || (notRush.has(x.n) ? 'no' : null); x.mine = isAns(x) && (x.gm === 'me' || x.gm === 'bonus'); x.gx = isAns(x) && (x.mine || (!!x.g && x.gm !== 'no'));
    x.ql = !x.ql0 ? x.ql0 : x.mine ? 'guess' : x.ql0 !== 'guess' || x.gx ? x.ql0 : x.cf ? 'confused' : x.st === 'correct' ? (x.otr ? 'overtime' : 'perfect') : x.hs ? 'wasted' : x.otr ? 'overtime' : 'plain_wrong';
    x.mt = x.st !== 'wrong' ? x.mt0 : x.mine ? 'guess' : x.mt0 === 'guess' && !x.gx ? (x.hs ? 'rushed' : x.otr ? 'time_sink' : x.d === 'E' ? 'silly' : 'concept') : x.mt0;
    // then the student's own reason: it beats ours, and a chapter not studied yet is not a mistake
    x.mtb = x.mt; x.nys = isMain(x) && t.nys.has(x.ch); x.why = isMain(x) && x.st === 'wrong' && !x.gx ? WHY[x.n] || null : null;
    if (x.why && x.why !== 'dk') x.mt = WHYS[x.why][1]; else if (isMain(x) && x.st === 'wrong' && !x.gx && (x.nys || x.why)) x.mt = x.nys ? 'unstudied' : 'concept';
    x.out = x.mt !== x.mtb && (x.mt === 'concept' || x.mt === 'unstudied');
    if (isMain(x) && x.st === 'wrong') x.ql = x.mt === 'rushed' ? 'wasted' : x.ql === 'wasted' ? 'plain_wrong' : x.ql;      // 'too fast' is one list, wherever the page counts it
  });
  const main = t.sheet.filter(isMain), Q = {}, M = {};
  main.forEach(x => { const q = Q[x.ql] = Q[x.ql] || { n: 0, qs: [], marks: 0, minutes: 0 }; q.n++; q.qs.push(x.n); q.marks += x.m; q.minutes += x.t / 60; if (x.st === 'wrong') (M[x.mt || 'concept'] = M[x.mt || 'concept'] || []).push(x.n); });
  t.quality = Q; t.mistakes = M; t.rounds = roundsOf(t);
  // a guess is not a slip: marks we called fixable leave the total once you say you guessed them
  const steps = t.potential0.steps.map(s => { if (s.key === 'redo') { const qs = s.qs.filter(n => t.sheet[n - 1].gx); return { ...s, qs, marks: Math.round(s.marks * qs.length / s.qs.length) }; } if (!['silly', 'flip', 'rushed'].includes(s.key)) return s; const qs = s.qs.filter(n => !t.sheet[n - 1].mine && !t.sheet[n - 1].out); return { ...s, qs, marks: s.key === 'rushed' ? Math.round(4 * qs.length * s.acc) : 4 * qs.length }; });
  // and the other way round: we called it a concept gap, you say you knew it. Not if another step already counts that time
  const late = t.potential0.steps.some(s => s.key === 'bonus') ? t.call.go.min * 60 : 1e9, busy = new Set(t.potential0.steps.filter(s => s.key !== 'bonus').flatMap(s => s.qs));
  const add = main.filter(x => x.why && x.why !== 'dk' && ['concept', 'time_sink', null].includes(x.mtb) && !busy.has(x.n) && (firstAt(x) ?? 0) < late).map(x => x.n);
  if (add.length) { const s = steps.find(z => z.key === 'silly'), qs = [...(s ? s.qs : []), ...add].sort((a, b) => a - b), n = { key: 'silly', ...s, qs, marks: 4 * qs.length, added: add.length }; s ? steps.splice(steps.indexOf(s), 1, n) : steps.push(n); }
  for (let i = steps.length; i--;) if (steps[i].marks <= 0) steps.splice(i, 1);
  steps.sort((a, b) => b.marks - a.marks);
  t.potential = { steps, total: t.score.total + steps.reduce((a, s) => a + s.marks, 0) };
}
const solvedAcc = t => { const a = t.sheet.filter(x => isMain(x) && isAns(x) && !x.gx); return a.length ? a.filter(x => x.st === 'correct').length / a.length : 0; };
/* two rounds, from the visits: [enter, spent, option before, option after, action, marked, clicks] */
function roundsOf(t) {
  return t.order.split('>').map(s => s.trim()).map(sec => {
    const xs = t.sheet.filter(x => isMain(x) && x.sec === sec && x.h.length), look = x => x.h[0][1], again = x => x.h.slice(1).reduce((a, h) => a + h[1], 0), first = x => x.h[0][4] === 'answered', ok = a => a.filter(x => x.st === 'correct').length, ns = a => a.map(x => x.n);
    const one = xs.filter(x => first(x) && !x.gx), left = xs.filter(x => !first(x)), back = left.filter(x => isAns(x) && !x.gx), firstOk = x => x.h[0][3] === x.key, add = (a, f) => a.reduce((n, x) => n + f(x), 0);
    const stuck = one.filter(x => look(x) > x.lim), slow = left.filter(x => look(x) > x.lv), late = left.filter(x => look(x) > t.paces[sec].look), lost = left.length - back.length, r2 = 4 * ok(back) - back.length;
    const grade = lost >= 3 && lost > back.length ? 'unfinished' : back.length >= 3 ? (r2 > 0 && 2 * ok(back) >= back.length ? 'worked' : r2 > 0 ? 'little' : 'nogain') : stuck.length >= 2 ? 'fought' : 'one';
    return { sec, n: xs.length, one: one.length, one_right: one.filter(firstOk).length, one_min: add(one, look) / 60, one_marks: add(one, x => firstOk(x) ? 3 : -1), left: left.length, back: back.length, back_right: ok(back), back_min: add(back, again) / 60, back_marks: r2,
      heavy: back.filter(x => x.calc || x.d === 'H').length, guessed: left.filter(x => x.gx).length, blank: left.filter(x => !isAns(x)).length, grade, qs: ns(back), lost_qs: ns(left.filter(x => !back.includes(x))), stuck: ns(stuck), stuck_over: add(stuck, x => look(x) - x.lim) / 60, stuck_right: ok(stuck), slow: ns(slow), slow_min: add(slow, look) / 60, slow_right: ok(slow), late: ns(late), late_min: add(late, look) / 60, late_right: ok(late) };
  });
}
function markGuess(ns, v) { const t = T(), m = gStore(t); ns.forEach(n => { if (v) m[n] = v; else delete m[n]; }); store.set('guess.' + t.attempt, m); }
/* redraw what guesses touch, keeping the tapped spot where it was */
function regrade(el) {
  const box = el && !el.closest('#drawer') && el.closest('article[id],aside[id]'), id = box && box.id, y = box ? box.getBoundingClientRect().top : 0, inDr = el && el.closest('#drawer');
  applyGuesses(T()); renderSheet(); renderStrip(); renderFelt(); renderNav(); renderBoard(); renderPhases(); renderPick(); renderRounds(); renderCall(); renderBonus(); renderTime(); renderMistakes(); renderZones(); renderTakes(); renderOMR(); renderJourney(); renderGoals(); renderTrend(); renderAgain(); renderHabits(); renderRetest(); renderTop(); renderHabit(); renderNext(); tidy();
  if (S.dr) { if (T().sheet.filter(getSet(S.dr.key).fn).length) renderDrawer(); else closeDrawer(); }
  if (id) scrollBy({ top: document.getElementById(id).getBoundingClientRect().top - y, behavior: 'instant' });
  const wy = el && el.dataset.why; const f = wy && $(`${inDr ? '#drawer' : '#' + id} [data-why="${wy}"]`) || $(`${inDr ? '#drawer' : id ? '#' + id : 'main'} .gm button, ${inDr ? '#drawer .x' : 'none'}`); if (f && (inDr || el.closest('.gm, .wy'))) f.focus({ preventScroll: true });
}
function guessUI(x) {
  if (!isAns(x)) return '';
  const b = (v, l) => `<button data-g="${v}" data-n="${x.n}">${l}</button>`, lucky = x.gx && x.st === 'correct' ? ' Right by luck, so revise it like a wrong one.' : '';
  return `<div class="gm ${x.mine ? 'on' : ''}">${x.mine ? `<span><b>Marked as your guess.</b>${x.gm === 'bonus' && store.get('ans.' + T().attempt, null) === 'yes' ? ' To open the bonus.' : ''}${lucky}</span>${b('', 'Remove mark')}`
    : x.gx ? `<span><b>Looks like a guess</b> (${secs(x.t)} in all). Was it?</span>${b('me', 'Yes, I guessed')}${b('no', 'No, I solved it')}` : `<span>${x.gm === 'no' ? 'You said you solved this.' : 'Not sure when you marked it?'}</span>${b('me', 'I guessed this')}`}</div>`;
}
/* any wrong answer can be corrected later too, from its own page */
function whyUI(x) {
  if (!isMain(x) || x.st !== 'wrong' || x.gx) return '';
  const now = x.why || { silly: 'slip', misread: 'read', rushed: 'hurry', concept: 'dk', unstudied: 'dk' }[x.mt || 'concept'];
  return `<div class="wy"><span>${x.why ? '<b>You said</b>' : 'What went wrong?'}</span>${Object.entries(WHYS).map(([w, [l]]) => `<button data-why="${w}" data-n="${x.n}" aria-pressed="${now === w}" class="${x.why ? '' : 'our'}" ${!x.why && now === w ? 'data-tip="Our guess"' : ''}>${l}</button>`).join('')}</div>`;
}
function guessCard(t) {
  const G = t.sheet.filter(x => x.gx), mine = G.filter(x => x.mine), ask = G.filter(x => !x.mine), r = G.filter(x => x.st === 'correct'), w = G.length - r.length, a = solvedAcc(t);
  return `<h4>Did your guesses pay? ${NEW}</h4>${G.length ? `<p class="lead"><b>${G.length}</b> guessed: ${r.length} right, ${w} wrong, <b class="${3 * r.length - w < 0 ? 'red' : 'green'}">${sg(3 * r.length - w)}</b>. On the ones you really solved, your accuracy is <b>${pct(a)}</b>${Math.abs(a - t.score.acc) >= .01 ? `, not ${pct(t.score.acc)}` : ''}.</p>
     <div class="stackbar" style="margin-bottom:6px">${[[mine.length, 'var(--c-d0467f)', 'marked by you'], [ask.length, 'var(--c-eba9c6);color:var(--c-5b1836)', 'look like guesses']].filter(z => z[0]).map(([v, c, l]) => `<span style="flex:${v};background:${c}" data-tip="<b>${v}</b> ${l}">${v}</span>`).join('')}</div>
     <div class="legend"><span><i style="background:var(--c-d0467f)"></i>marked by you</span><span><i style="background:var(--c-eba9c6)"></i>looks like a guess</span></div>
     ${ask.length ? `<div class="gm"><span><b>${ask.length}</b> ${ask.length === 1 ? 'looks like a guess. Was it?' : 'look like guesses. Were they?'}</span><button data-gall="me">Yes, mark ${ask.length === 1 ? 'it' : 'all ' + ask.length}</button><button data-gall="no">No, I solved them</button></div>` : ''}
     ${r.length ? `<div class="whatif"><b>${r.length}</b> came right by luck. Revise ${r.length === 1 ? 'it' : 'them'} like wrong ones.<div class="chips" data-in="lucky" style="margin-top:8px">${r.slice(0, 9).map(x => chip(x.n, 'c')).join('')}</div></div>` : ''}`
    : `<p class="lead">None. Everything you answered, you worked out.</p>`}
     <p class="small" style="margin:10px 0 0">We missed one? Open the question and tap “I guessed this”.</p>
     ${rel(mine.length && ['mine', `Marked as guesses: ${mine.length}`], ask.length && ['unsaid', `To confirm: ${ask.length}`], ['#bonusCard', 'Guessed for the bonus?'], ['#heat', 'Chapters you guess in'])}`;
}

/* ═════ easy first: did you judge quick, long and hard ones right? ═════ */
D.tests.forEach(t => t.sheet.forEach(x => { x.typ = t.typical; }));      // class time on the middle question of that paper
const KIND = { quick: ['Quick ones', 'var(--c-2e7a4b)', 'Take on sight'], long: ['Simple but long', 'var(--c-d9822b)', 'Save for round 2'], hard: ['Hard', 'var(--c-c0392b)', 'Leave fast, try last'] };
const kindOf = x => x.d === 'H' || x.coh < 40 ? 'hard' : x.cls > x.typ ? 'long' : 'quick';
const took = x => x.h.length && x.h[0][4] === 'answered' && !x.gx;                          // answered the first time you opened it
const trap = x => kindOf(x) === 'long' && isMain(x) && !x.gx && x.h.length > 0 && (took(x) ? x.h[0][1] > x.lim || x.st === 'wrong' : x.h[0][1] > x.lv);      // a long one that pulled you in on the first look
function pickOf(t) {
  const main = t.sheet.filter(isMain), of = (k, sec) => { const X = main.filter(x => kindOf(x) === k && (!sec || x.sec === sec)), r = X.filter(x => x.st === 'correct' && !x.gx), min = sum(X, x => x.t) / 60, marks = sum(X, x => x.m);
    return { k, X, n: X.length, right: r.length, first: r.filter(took).length, wrong: X.filter(x => x.st === 'wrong' && !x.gx).length, guess: X.filter(x => x.gx).length, blank: X.filter(x => !isAns(x)).length, spotted: X.filter(took).length, min, marks, per10: min > .5 ? 10 * marks / min : 0 }; };
  const traps = main.filter(trap), hour = { quick: 0, long: 0, hard: 0 };
  main.forEach(x => x.h.forEach(h => { if (h[0] < 3600) hour[kindOf(x)] += Math.min(h[1], 3600 - h[0]) / 60; }));
  return { of, quick: of('quick'), long: of('long'), hard: of('hard'), traps, hour, late: main.filter(x => kindOf(x) === 'quick' && (x.seen == null || x.seen >= 7200)) };
}
function renderPick() {
  const t = T(), P = pickOf(t), { quick: q, long: l, hard: h } = P, st = studyOf(t);
  const see = q.n ? q.spotted / q.n : 1, qa = q.right + q.wrong ? q.right / (q.right + q.wrong) : 0, tr = l.n ? P.traps.length / l.n : 0, walked = q.n - q.spotted, unseen = q.X.filter(x => !x.h.length).length;
  const lostMin = sum(h.X.filter(x => x.st !== 'correct'), x => x.t) / 60;
  const head = unseen >= 4 ? [`${unseen} quick ones never got opened`, 'bad'] : see < .8 ? [`You walked past ${walked} quick ones`, 'bad'] : qa < .75 ? ['You find the quick ones, then get them wrong', 'bad'] : tr > .25 ? ['You spot quick ones well. Long ones still pull you in', 'meh'] : ['Good judging: quick ones first, long ones later', 'good'];
  const col = { first: 'var(--c-2e7a4b)', later: 'var(--c-b9d5c1);color:var(--on-pale)', wrong: 'var(--c-c0392b)', guess: 'var(--c-d0467f)', blank: 'var(--c-85888f)' };
  const bar = z => `<span class="stackbar">${[[z.first, 'first', 'right on the first look'], [z.right - z.first, 'later', 'right on coming back'], [z.wrong, 'wrong', 'wrong'], [z.guess, 'guess', 'guessed'], [z.blank, 'blank', 'left blank']].filter(a => a[0]).map(([n, c, s]) => `<span style="flex:${n};background:${col[c]}" data-tip="<b>${n}</b> ${s}">${n}</span>`).join('')}</span>`;
  const V = { quick: unseen >= 4 ? [`${unseen} never opened`, 'bad'] : walked >= .1 * q.n && walked >= 3 ? [`missed ${walked} on sight`, see < .8 ? 'bad' : 'meh'] : qa < .75 ? ['spotted, but wrong', 'meh'] : ['well picked', 'good'],
    long: !l.n ? ['none here', 'n'] : tr > .4 ? ['pulled you in', 'bad'] : tr > .25 ? ['some traps', 'meh'] : ['well judged', 'good'], hard: !h.n ? ['none here', 'n'] : lostMin >= 25 ? ['fought too long', 'bad'] : lostMin >= 15 ? ['a bit long', 'meh'] : ['under control', 'good'] };
  const say = { quick: `<b>${q.right} of ${q.n}</b> right${q.wrong ? `, ${q.wrong} wrong (−${4 * q.wrong})` : ''}`, long: P.traps.length ? `<b>${P.traps.length} of ${l.n}</b> should have waited: wrong or over time at first look` : `<b>${l.right} of ${l.n}</b> right`, hard: `<b>${h.right} of ${h.n}</b> right. <b>${Math.round(lostMin)} min</b> went to the ones you didn't get` };
  const mx = Math.max(q.per10, l.per10, h.per10, 1), row = z => `<button class="krow" data-set="pk:${z.k}" ${z.n ? '' : 'disabled'}><span class="kn"><b>${KIND[z.k][0]}</b><small>${KIND[z.k][2]}</small></span><span class="kb">${bar(z)}<em>${say[z.k]}</em></span>
      <span class="kp" data-tip="Marks you made every 10 minutes on these"><i style="width:${Math.max(3, 100 * Math.max(0, z.per10) / mx)}%;background:${KIND[z.k][1]}"></i><b>${Math.round(z.per10)}</b></span><span class="pill ${V[z.k][1]}">${V[z.k][0]}</span></button>`;
  const cell = (s, k) => { const z = P.of(k, s); return z.n ? `<td><button data-set="pk:${k}|${s}" style="color:${z.right / z.n < .5 ? 'var(--c-c0392b)' : z.right / z.n >= .8 ? 'var(--c-2e7a4b)' : 'inherit'}">${z.right}<small>/${z.n}</small></button></td>` : '<td class="muted">–</td>'; };
  const B = P.of('quick', st.s), H = P.of('hard', st.s), L = P.of('long', st.s), miss = B.X.filter(x => x.st !== 'correct' || x.gx), nm = short(st.s);
  const tough = !B.n ? `<p>No quick ones in ${st.s} this time. Take it last.</p>` : miss.length >= 2 ? `<p><b>${B.n} quick ones</b> were in it, worth ${3 * B.n} marks. You solved ${B.right}. ${H.min >= B.min && H.n ? `Meanwhile its hard ones took <b>${Math.round(H.min)} min for ${H.marks < 0 ? '−' + -H.marks : plural(H.marks, 'mark')}</b>.` : ''}</p><div class="chips" data-in="pkx:${st.s}">${miss.slice(0, 8).map(x => chip(x.n, x.st === 'wrong' ? 'w' : '')).join('')}</div>`
    : `<p>You solved <b>${B.right} of its ${B.n}</b> quick ones: good judging.${L.n >= 3 ? ` The marks now sit in the long ones, ${L.right} of ${L.n} right.` : ''}</p>`;
  const hourAll = P.hour.quick + P.hour.long + P.hour.hard, tips = [P.late.length >= 3 && `<li><b>${P.late.length} quick ones waited past 2:00.</b> <button class="linkbtn" data-set="pkt">See them</button>. Reach them in the first round.</li>`,
    hourAll && P.hour.hard / hourAll > .3 && `<li><b>${Math.round(P.hour.hard)} min of your first hour</b> went to hard ones. That hour is for quick marks.</li>`,
    P.traps.length >= 4 && `<li><b>Long ones cost ${Math.round(sum(P.traps, x => x.t) / 60)} min</b> on these ${P.traps.length}, for ${sg(sum(P.traps, x => x.m))}. <button class="linkbtn" data-set="pkl">See them</button></li>`].filter(Boolean).slice(0, 2);
  const rule = `First pass is only for quick ones. In ${st.s}, pick those first, then move on. Long, hard, or no method by ${at5(t.paces[st.s].look)} (half your usual time)? Mark it and leave.`;
  $('#pickCard').innerHTML = `<h4>Did you pick the easy ones first? ${NEW}</h4>
    <p class="lead bigl" style="margin:4px 0 6px;max-width:none">${head[0]} <span class="pill ${head[1]}">${{ good: 'good', meh: 'almost', bad: 'fix this' }[head[1]]}</span></p>
    <p class="lead">This paper had <b>${q.n} quick ones, worth ${3 * q.n} marks</b>. The class needs about ${Math.round(sum(q.X, x => x.cls) / 60)} minutes for all of them.${l.per10 + h.per10 > 0 && q.per10 > 1.5 * Math.max(l.per10, h.per10) ? ` They paid you <b>${(q.per10 / Math.max(l.per10, h.per10, 1)).toFixed(1)}×</b> more per minute than ${l.per10 > h.per10 ? 'long' : 'hard'} ones.` : ''}</p>
    <div class="krows"><div class="krow hd"><span></span><span></span><span>marks per 10 min</span><span></span></div>${row(q)}${row(l)}${row(h)}</div>
    <div class="legend">${[['first', 'right, first look'], ['later', 'right, came back'], ['wrong', 'wrong'], ['guess', 'guessed'], ['blank', 'blank']].map(([c, s]) => `<span><i style="background:${col[c].split(';')[0]}"></i>${s}</span>`).join('')}</div>
    <div class="split2" style="margin-top:16px"><div><div class="sub">Solved right, by subject</div><table class="cmpt picks"><thead><tr><th></th><th>Quick</th><th>Long</th><th>Hard</th></tr></thead><tbody>${SUBJ.map(s => `<tr class="${s === st.s ? 'on' : ''}"><td>${s}${s === st.s ? ' <span class="pill bad">toughest</span>' : ''}</td>${['quick', 'long', 'hard'].map(k => cell(s, k)).join('')}</tr>`).join('')}</tbody></table></div>
      <div><div class="toughb"><h5>${st.s} is your toughest. Did you find its easy ones?</h5>${tough}</div>${tips.length ? `<ul class="tips one">${tips.join('')}</ul>` : ''}</div></div>
    <div class="fix" style="margin-top:14px"><b>Next mock:</b> ${rule} <button class="linkbtn" data-note="${rule}">Add to my notes</button></div>
    <details class="more"><summary>How we sort questions</summary><p><b>Hard:</b> rated hard, or under 40% of the class got it. <b>Quick:</b> the rest, if the class needs no more than ${mmss(t.typical)}, its time on the middle question of this paper. <b>Simple but long:</b> the rest that need more. “Toughest” is the subject furthest behind ${st.vs}.</p></details>
    ${rel(['#roundCard', 'What you did on coming back'], ['#c-over', 'Long fights'], ['#c-calc', 'Long calculations'], miss.length > 0 && [`pkx:${st.s}`, `Quick ones missed in ${nm}`], ['pkx', 'All quick ones missed'])}`;
}

/* ═════ weak spots and practice spots: two different problems, two different fixes ═════ */
const spotOf = c => T().nys.has(c.ch) ? 'new' : c.n < 2 ? null : c.no > c.n / 2 ? 'weak' : c.sw > c.sr ? 'prac' : null;
const spotsIn = (all, sec) => chapterRows(all).map(c => ({ ...c, spot: spotOf(c) })).filter(c => c.spot && (!sec || c.sec === sec)).sort((a, b) => (b.spot === 'new') - (a.spot === 'new') || (b.no > b.n / 2) - (a.no > a.n / 2) || b.lost - a.lost);
function spotsHTML(all) {
  const A = spotsIn(all), dots = c => `<i class="r"></i>`.repeat(c.sr) + `<i class="w"></i>`.repeat(c.sw) + `<i class="o"></i>`.repeat(c.no);
  const box = (k, h, d, todo, none) => { const L = A.filter(c => c.spot === k); return `<div class="spot ${k}"><h5>${h} <b>${L.length}</b></h5><p>${d}</p>${L.length ? L.slice(0, 4).map(c => `<button data-set="ch:${c.ch}"><span>${c.ch}<small>${short(c.sec)}</small></span><span class="dts" data-tip="${c.sr} right · ${c.sw} wrong · ${c.no} left or guessed, of ${c.n}">${dots(c)}</span><em>${c.lost ? '−' + c.lost : '0'}</em></button>`).join('') + (L.length > 4 ? `<div class="small">and ${L.slice(4).map(c => `<button class="linkbtn" data-set="ch:${c.ch}">${c.ch}</button>`).join(', ')}</div>` : '') + `<div class="do"><b>Do this:</b> ${todo}</div>` : `<div class="do">${none}</div>`}</div>`; };
  const nw = A.some(c => c.spot === 'new');
  return `<div class="spots${nw ? ' three' : ''}">${nw ? box('new', 'Not studied yet', 'You told us. These are not mistakes, just pending.', 'finish the chapter first. Until then, skip its questions on sight.', '') : ''}${box('weak', 'Weak spots', 'More than half left blank or guessed. You avoid these.', 'learn the basics first, then 10 easy questions. No timer yet.', 'None. You really try something from every chapter.')}${box('prac', 'Practice spots', 'You try them, but get more wrong than right.', '15 timed questions, then redo the ones you got wrong.', 'None. Where you try, you mostly get it.')}</div>
    <div class="legend"><span><i style="background:var(--c-2e7a4b);border-radius:50%"></i>right</span><span><i style="background:var(--c-c0392b);border-radius:50%"></i>wrong</span><span><i class="dho"></i>left blank or guessed</span><span>chapters with 2+ questions</span></div>`;
}

/* ═════ what kind of mock was this, and the plan for the next one ═════ */
function typeOf(t) {
  const a = solvedAcc(t), A = t.sheet.filter(x => isMain(x) && isAns(x) && !x.gx).length, un = 130 - A, q = pickOf(t).quick, k = (t.potential.steps[0] || {}).key, blank = t.sheet.filter(x => isMain(x) && isBlank(x)).length, R = t.call.redo;
  if (R && t.sheet.filter(x => isMain(x) && x.gx).length > 10) return ['Gave up too early', `You guessed ${R.n} questions by ${cmin(R.by)}, with ${hleft(R.by)} still on the clock. You get ${pct(a)} right when you really solve.`];
  if (a >= .8 && A >= 110) return ['Fast and accurate', `${pct(a)} on ${A} solved. The level is there. Now it is the bonus and zero silly mistakes.`];
  if (a < .6 && A >= 105 && blank <= 10) return ['Fast, but loose', `You reach everything, but ${pct(1 - a)} of it goes wrong. Slow down on quick ones and leave more hard ones.`];
  if (a < .6) return ['Still building', `Forget the hard ones for now. The ${q.n} quick ones alone are worth ${3 * q.n} marks. You have ${3 * q.right} of them.`];
  if (A < 110) return [a >= .75 ? 'Careful, but slow' : 'Slow paper', `${pct(a)} right on what you solved, but ${un} questions never got a real try. Speed is your next marks.`];
  const n0 = k ? stepQs(t, t.potential.steps[0]).length : 0;
  return { silly: ['Good pace, silly mistakes', `You reach the easy ones, then lose them: ${n0} this time. Reread before you click.`], rushed: ['Quick hand, hasty clicks', `Your speed is fine. But ${plural(n0, 'answer')} went in under half the class time and came out wrong. Reread those before you click.`], flip: ['Right first, then doubt', `You had ${n0} right and changed them. Trust your first answer unless you find the mistake.`],
    bonus: ['Ready for the bonus, but stayed', 'Your own paper dried up and you stayed. Next time, go.'], burst: ['Guessed too early', 'Guesses belong right before the bonus, not in the middle.'], time: ['Stuck in long fights', 'Cap each question and move on.'] }[k] || ['Steady', 'No big leak. Now it is speed and more chapters.'];
}
function planHTML(t) {
  const { st, f0, fast, aim, seen, by } = paceOf(t), ty = typeOf(t), P = pickOf(t), z = r2Of(t), C = t.call, B = P.of('quick', st.s);
  const V = [['0:00 – 0:30', 'Fast start', `Open with <b>${fast.join(' and ')}</b>. They pay you fast. Quick ones only.`, f0.attempted < START_MIN ? `20–25 attempted, ${aim} right (you had ${f0.attempted} and ${f0.correct})` : aim > f0.correct ? `${aim} right (you had ${f0.correct})` : `${aim} right again`],
    [`0:30 – ${by}`, 'Round 1, all subjects', `Quick ones everywhere. ${st.s} is your toughest${B.n ? `: find its easy ones first, about ${B.n} in this paper` : ', so keep it for last'}. ${lookRule(t)} Already solving? Carry on.`, seen],
    ['Then', 'Round 2', z.lost > z.back && z.lost >= 3 ? `Go back to the long ones you left. Last time ${z.lost} of ${z.left} ended as a guess or blank.` : z.back >= 3 ? `Go back to the long ones you left. It gave you ${sg(z.marks)} this time.` : 'You rarely come back. Leave the long ones on purpose, then return.', t.confusion.again >= 2 ? 'one fight per question' : `${z.lost > z.back ? 'keep 25 minutes' : 'one subject at a time'}`],
    ['Last stretch', 'Bonus or recheck', callOf(t).rule + (C.tier === 'low' || ['skip', 'slow', 'redo'].includes(C.verdict) ? '' : ' <b>Once the bonus opens, your 130 lock.</b>'), C.tier === 'low' || C.verdict === 'skip' ? 'no bonus yet' : C.verdict === 'slow' ? '110 seen first' : C.redo ? 'no early guesses' : `decide by ${cmin(C.latest)}`]];
  const f = feelOf(t), pd = pendingOf(t), pl = planOf(t), dq = doubtOf(t), en = endOf(t), own = [en && !en.rule && [en.v === 'no' ? `You solved those quick ones` : `${en.head.replace(/^You said: (.*)$/, 'You said “$1”')}`, en.fix], pl && !pl.ok && [pl.na ? 'You had no real plan this time' : `You said “${pl.name.toLowerCase()}”. Your clicks ${pl.half ? 'partly agree' : pl.ours === 'two' ? 'show two rounds' : pl.p === 'two' ? 'show one go' : 'differ'}`, pl.fix], dq && !dq.ok && [`With two options left you ${{ pick: 'picked one', mark: 'marked it', leave: 'left it blank', fight: 'kept solving' }[dq.d]}`, dq.fix], f && !(f.f === 'fine' && f.ok) && [f.ok ? `You said “${f.name.toLowerCase()}”, and your clicks agree` : f.half ? `You said “${f.name.toLowerCase()}”, and your clicks partly agree` : f.f === 'fine' ? 'It felt fine to you' : f.ours === 'fine' ? `You said “${f.name.toLowerCase()}”. Your clicks don’t show it` : `You said “${f.name.toLowerCase()}”. Your clicks point to ${FEEL[f.ours][2]}`, f.tip.fix], pd && pd.poor && [`${pd.ch.slice(0, 2).join(', ')}${pd.ch.length > 2 ? ` and ${pd.ch.length - 2} more` : ''} not studied yet`, 'Skip on sight till they are done.']].filter(Boolean);
  const note = V.map(v => `${v[1]}: ${v[3]}`).join('; ') + '.' + own.map(o => ' ' + o[1]).join('');
  return `<article class="paper plan" id="planCard"><div class="ph0"><div><small>This mock you were</small><h3>${ty[0]}</h3></div><p>${ty[1]}</p></div>
    <h4>Your full plan for Mock ${t.mock + 1} ${NEW}</h4><ol>${V.map(v => `<li><small>${v[0]}</small><b>${v[1]}</b><p>${v[2]}</p><em>Aim: ${v[3]}</em></li>`).join('')}</ol>
    ${own.length ? `<div class="planq">${own.map(o => `<p><small>${o[0]}</small>${o[1]}</p>`).join('')}</div>` : ''}
    <div class="rel"><span>Built from</span><a href="#phaseCard">Your start</a><a href="#pickCard">Easy ones first</a><a href="#roundCard">Second round</a><a href="#callCard">The bonus decision</a><button data-note="${note}">Save to my notes</button></div></article>`;
}

/* ═════ 1. the first screen: how it went, what went wrong, what next. One line each. The reasons and the maths live in “More insights” ═════ */
const COST = { silly: 'Silly mistakes', rushed: 'Rushing', flip: 'Changing answers', bonus: 'The missed bonus', time: 'Long fights', redo: 'Guessing early', burst: 'Guessing early', speed: 'Slow speed' };
const nice = s => s === 'Mathematics' ? 'Maths' : s;
const minus = v => String(Math.round(v)).replace('-', '−');
const vbars = L => { const m = Math.max(1, ...L.map(r => r[1])); return `<div class="vb">${L.map(([l, v, txt, c]) => `<span>${l}</span><i><u class="${c}" style="width:${Math.max(3, 100 * Math.max(0, v) / m)}%"></u></i><b>${txt}</b>`).join('')}</div>`; };
const vchips = (Q, set) => `<div class="vq" data-in="${set}">${Q.slice(0, 7).map(x => chip(x.n, x.st === 'correct' ? 'c' : x.st === 'wrong' ? 'w' : '')).join('')}${Q.length > 7 ? `<span>+${Q.length - 7}</span>` : ''}</div>`;
/* every leak of this mock as one short card, biggest first: a subject, a habit or speed. leadOf() ranks them the same way */
function leaksOf(t) {
  const st = studyOf(t), rc = reachOf(t), C = t.call, p = D.tests[t.mock - 2], sq = pickOf(t).of('quick', st.s), avg = (Q, f) => sum(Q, f) / Q.length, out = [];
  const V = {
    silly: Q => { const by = [...new Set(Q.map(x => x.sec))]; return [`<b>${Math.round(avg(Q, x => x.coh))}% of the class</b> got ${Q.length === 1 ? 'it' : 'these'} right.${by.length === 1 && Q.length > 2 ? ` All in ${short(by[0])}.` : ''}`, vchips(Q, 'st:silly')]; },
    rushed: Q => [`Wrong, in <b>under half</b> the class time.`, vbars([['You', avg(Q, x => x.t), mmss(avg(Q, x => x.t)), 'r'], ['Class', avg(Q, x => x.cls), mmss(avg(Q, x => x.cls)), 'g']])],
    flip: Q => ['You had <b>the right option</b> first.', `<div class="vf">${Q.slice(0, 4).map(x => `<button data-q="${x.n}">${qn(x.n)} <b class="g">${x.key}</b>→<b class="r">${x.fin || '–'}</b></button>`).join('')}</div>`],
    bonus: () => ['Your own paper had <b>dried up</b>. You stayed.', vbars([['Go', C.go.jump, sg(C.go.jump), 'g'], ['You stayed', C.go.after, sg(C.go.after), 'r']])],
    redo: () => [`You still had <b>${hleft(C.redo.by)}</b> left.`, vbars([['Solving', C.stay, sg(C.stay), 'g'], ['Guessing', C.redo.net, sg(C.redo.net), 'r']])],
    time: Q => [`<b>${t.overtime.freed_min} min</b> went past your limit.`, vbars([['You', avg(Q, x => x.t), mmss(avg(Q, x => x.t)), 'r'], ['Limit', avg(Q, x => x.lim), mmss(avg(Q, x => x.lim)), 'g']])],
    burst: (Q, s) => [`Only <b>${s.burst.correct} right</b>, with over an hour left.`, vchips(Q, 'burst')],
  };
  const FIX = { bonus: () => `New answers dry up? Open the bonus by ${cmin(C.latest)}.`, time: () => 'Past your limit? Mark it and move on.' }, TITLE = { bonus: () => `Bonus missed at ${cmin(C.go.min)}` };
  if (rc) out.push({ key: 'speed', marks: rc.worth, unit: 'marks', title: `${rc.q} quick ones left blank`, why: `The class needs only <b>${rc.need} min</b> for all of them.`, viz: vbars([['You', rc.me, mmss(rc.me), 'r'], ['Class', rc.cl, mmss(rc.cl), 'g']]), fix: 'One fast round of quick ones first. Long ones later.', set: 'reach', n: rc.q });
  story(t).forEach(s => { const Q = t.sheet.filter(getSet(s.set, t).fn), v = V[s.key](Q, t.potential.steps.find(z => z.key === s.key));
    out.push({ key: s.key, marks: s.marks, unit: 'marks', title: (TITLE[s.key] || (() => s.title))(), why: v[0], viz: v[1], fix: (FIX[s.key] || (() => s.fix))(), set: s.set, n: Q.length, go: ['bonus', 'redo'].includes(s.key) && '#callCard' }); });
  if (st.gap >= 5) { const left = st.blank > st.wrong, c = st.concept, w = st.wrong;
    out.push({ key: 'study', marks: Math.round(st.gap), unit: `vs ${st.vs}`, st, title: `${nice(st.s)}: ${minus(st.me.marks)} of ${st.max}`, why: left ? `<b>${st.blank} left blank</b>, ${w} wrong.` : 2 * c >= w ? `<b>${c} of ${w}</b> wrong ones are concept gaps.` : `<b>${w - c} of ${w}</b> wrong ones are habits, not concepts.`,
      viz: vbars([p && [`Mock ${p.mock}`, p.compare.you[st.s].marks, minus(p.compare.you[st.s].marks), 'n'], ['You now', st.me.marks, minus(st.me.marks), 'r'], [st.vs.replace(' scorers', ' club'), st.me.marks + st.gap, minus(st.me.marks + st.gap), 'g']].filter(Boolean)),
      fix: sq.n >= 3 ? `Take its ${sq.n} quick ones first. You got ${sq.right} this time.` : `Start with ${list2(st.worst.map(x => x[0]).slice(0, 2)) || 'its easy ones'}.`, set: `sec:${st.s}~${left ? 'blank' : 'wrong'}`, n: left ? st.blank : w }); }
  return out.sort((a, b) => b.marks - a.marks);      // a tie keeps the order above: speed, habit, subject
}
/* the whole mock in one drawing: what you got, what was already yours, and the rest of the paper */
function ring(sc, tot) {
  const R = 58, C = 2 * Math.PI * R, a = Math.max(0, sc) / 390, b = Math.max(0, tot - sc) / 390, arc = (from, len, cls) => len > 0 ? `<circle class="${cls}" cx="70" cy="70" r="${R}" stroke-dasharray="${(len * C).toFixed(1)} ${C.toFixed(1)}" stroke-dashoffset="${(-from * C).toFixed(1)}"/>` : '';
  return `<svg class="t-ring" viewBox="0 0 140 140" role="img" aria-label="${sc} of 390${tot > sc ? `, ${tot} with the fixable marks` : ''}"><g fill="none" stroke-width="13" transform="rotate(-90 70 70)"><circle class="r0" cx="70" cy="70" r="${R}"/>${arc(0, a, 'r1')}${arc(a, b, 'r2')}</g><text x="70" y="78" text-anchor="middle" class="rn">${sc}</text><text x="70" y="97" text-anchor="middle" class="ro">of 390</text></svg>`;
}
/* the same leak, mock after mock */
const REP = { silly: z => (z.mistakes.silly || []).length, rushed: z => (z.mistakes.rushed || []).length, flip: z => (z.mistakes.changed_correct_to_wrong || []).length, time: z => z.overtime.n };
function repOf(t, c) {
  const Ts = D.tests.slice(0, t.mock), f = REP[c.key]; if (Ts.length < 2) return '';
  if (c.key === 'study') { let n = 1; for (let i = Ts.length - 2; i >= 0 && studyOf(Ts[i]).s === c.st.s; i--) n++; return n > 1 ? `<p class="t-rep bad"><b>${n === 2 ? '2nd' : n === 3 ? '3rd' : n + 'th'} mock in a row</b></p>` : ''; }
  if (!f) return ''; const V = Ts.map(f), b = V[V.length - 1], a = V[V.length - 2];
  return `<p class="t-rep ${b > a ? 'bad' : b < a ? 'good' : ''}"><span>Mock by mock</span>${V.join(' → ')} <b>${b > a ? 'rising' : b < a ? 'falling' : 'same again'}</b></p>`;
}
const WFN = { silly: 'Silly', rushed: 'Rushed', flip: 'Changed', bonus: 'Bonus', time: 'Long fights', redo: 'Early guesses', burst: 'Early guesses' };
/* the fixes left out of the what-if score. The smallest one starts off, so it is clear the chips can be tapped. A student's own taps last until another mock is opened */
const wfOff = t => { if (S.wf && S.wf.at !== t.attempt) S.wf = null; const k = t.potential.steps.map(z => z.key); return S.wf ? S.wf.off : k.length > 1 ? k.slice(-1) : []; };
function renderTop() {
  const t = T(), s = t.score, p = prevT(), L = leaksOf(t), a = L[0], fix = t.potential.total - s.total, off = wfOff(t), tot = s.total + sum(t.potential.steps.filter(z => !off.includes(z.key)), z => z.marks), pr = predict(s.total), rk = t.rank, tg = dreams(t).slice().sort((x, y) => x.cutoff - y.cutoff), old = D.tests.slice(0, t.mock - 1).map(z => z.score.total);
  const how = !p ? 'First mock done.' : s.total > Math.max(...old) ? 'Your best mock yet.' : s.total >= p.score.total ? 'Moving up again.' : `${p.score.total - s.total} below your last mock.`;
  const cost = !a ? 'No big leak this time.' : `<mark>${a.key === 'study' ? nice(a.st.s) : COST[a.key]}</mark> cost you the most.`;
  const lo = Math.min(...t.subjects.map(x => x.pct)), hi = Math.max(...t.subjects.map(x => x.pct)), nx = pr.near, gap = nx ? nx.cutoff - s.total : 99, nf = Math.ceil(gap / 4), F = fixedOf(t), fk = fxNow(t, F), nB = fk ? t.sheet.filter(x => FXT[fk][2](x) && !F.has(x.n)).length : 0;
  $('#now').innerHTML = `<div class="t-hero">${ring(s.total, tot).replace('class="t-ring"', `class="t-ring${S.wf ? ' still' : ''}"`)}
      <div class="t-say"><p class="t-eye">Mock ${t.mock} · ${dt(t.date)} · ${t.pattern.split(' · ')[0]} pattern</p><h1>${how} ${cost}</h1>
        ${gap <= 12 ? `<p class="t-near">${pen(plural(gap, 'mark'))} short of <b>${nx.campus} ${nx.short}</b>. ${['', 'One fixed mistake clears', 'Two fixed mistakes clear', 'Three fixed mistakes clear'][nf]} it.</p>` : ''}
        <p class="t-fix">${fix > 0 ? `<i></i><b>${plural(fix, 'mark')}</b> ${fix === 1 ? 'was' : 'were'} already yours. No new study needed.` : 'Your habits are clean. New marks now come from study and speed.'}</p>
        <p class="t-meta">${p ? `<span class="${s.total >= p.score.total ? 'up' : 'dn'}">${sg(s.total - p.score.total)} since Mock ${p.mock}</span>` : ''}<span>Rank #${rk.rank}</span><span>${pct(s.acc)} accuracy</span>${pr.best ? `<span class="up">✓ Clears ${pr.best.campus} ${pr.best.short}</span>` : ''}</p></div>
      <div class="t-dream"><p class="t-eye">${fix > 0 ? 'With these fixed <small>tap to add or remove</small>' : 'Your dream colleges'}</p>${fix > 0 ? `<p class="t-jump">${s.total} <i>→</i> <b>${tot}</b></p><div class="t-wf" role="group" aria-label="Fixes counted in this score">${t.potential.steps.map(z => `<button data-wf="${z.key}" aria-pressed="${!off.includes(z.key)}"><i aria-hidden="true">${off.includes(z.key) ? '+' : '✓'}</i>${WFN[z.key]} <b>+${z.marks}</b></button>`).join('')}</div>` : ''}
        <ul>${tg.map(c => { const g = c.cutoff - s.total; return `<li class="${g <= 0 ? 'ok' : c.cutoff <= tot ? 'near' : ''}"><span>${c.campus} ${c.short}</span><em>${g <= 0 ? '✓ cleared' : c.cutoff <= tot ? '✓ yours' : `${c.cutoff - tot} short`}</em></li>`; }).join('')}</ul><a href="#goals">Change colleges</a></div></div>
    <div class="t-subs">${t.subjects.map(x => `<button data-set="sec:${x.section}" class="${x.pct === lo ? 'lo' : x.pct === hi ? 'hi' : ''}" data-tip="${x.right} right · ${x.wrong} wrong${x.blank ? ` · ${x.blank} blank` : ''}"><span>${short(x.section)}</span><b>${minus(x.marks)}<small>/${x.max}</small></b><i><u style="width:${Math.max(2, 100 * x.marks / x.max)}%"></u></i><em>ahead of ${Math.min(99, x.pct)}%</em></button>`).join('')}</div>
    <nav class="t-use" aria-label="How to use this page"><b>How to use this</b><a href="#must"><i>1</i>See what cost you</a><a href="#redoBox"><i>2</i>${!fk ? 'All mistakes fixed ✓' : `Redo ${{ blunder: plural(nB, 'blunder'), gap: plural(nB, 'concept gap'), guess: nB === 1 ? '1 guess' : `${nB} guesses`, blank: `the ${nB} you left` }[fk]}${fk === 'blunder' ? ' today' : ' next'}`}</a><a href="#routePlan"><i>3</i>Follow your route in Mock ${t.mock + 1}</a><button class="t-show" data-tour>Show me step by step</button></nav>`;
  const three = L.slice(0, 3), rest = L.slice(3), again = c => c.go ? 0 : t.sheet.filter(getSet(c.set, t).fn).filter(x => rtMiss(x) || rtOpen0(x)).length;
  $('#must').innerHTML = `<header><h2>${three.length ? 'What went wrong' : 'Nothing big went wrong'}</h2>${three.length ? `<p>Your ${three.length === 1 ? 'biggest leak' : `${three.length} biggest leaks`}, in order.</p><a class="t-all" href="#fixes">How we count this →</a>` : ''}</header>
    <div class="t-cards">${three.map((c, i) => { const k = again(c); return `<article class="t-card k-${c.key}"><p class="t-no"><i>${i + 1}</i>${i ? '' : '<em>Fix this first</em>'}${i ? `<b>−${c.marks}</b>` : pen(`<b>−${c.marks}</b>`)}<small>${c.unit}</small></p><h3>${c.title}</h3><p class="t-why">${c.why}</p>${c.viz}${repOf(t, c)}<p class="t-do"><b>Fix</b>${c.fix}</p><p class="t-ft">${c.go ? `<a class="t-link" href="${c.go}">See why →</a>` : `<button class="t-link" data-set="${c.set}">See ${c.n === 1 ? 'the question' : `the ${c.n}`} →</button>`}${k ? `<button class="t-re" data-rt="these" data-k="${c.set}">Redo ${k === 1 ? 'it' : `${k === c.n ? 'these' : 'the'} ${k}`}</button>` : ''}</p></article>`; }).join('')}</div>
    ${rest.length ? `<p class="t-rest"><span>Smaller ones</span>${rest.map(c => `<button data-set="${c.set}">${c.title} <b>−${c.marks}</b></button>`).join('')}</p>` : ''}`;
}
/* the long plan in “Marks you can win back” is built from the same route */
function paceOf(t) {
  const st = studyOf(t), f0 = t.phases[0], C = t.call, R = routeOf(t), aim = f0.correct >= 40 ? f0.correct : Math.min(40, f0.correct + Math.max(2, Math.round(.15 * f0.correct)));
  return { st, f0, fast: R.stops.slice(0, 2).map(z => nice(z.s)), aim, by: cmin(R.r1), seen: `all 130 seen by ${cmin(R.r1)}`, none: R.none, slow: R.slow, redo: R.redo, latest: cmin(R.latest) };
}
/* ═════ 1b. how this student sits a paper, read across every mock so far. Each pattern brings its own proof and one thing to do ═════ */
const PEN = '<svg viewBox="0 0 120 56" preserveAspectRatio="none" aria-hidden="true"><path pathLength="1" d="M34 9C62 1 104 3 113 22c8 19-26 30-58 30C24 52 3 42 6 25 9 9 45 2 86 7"/></svg>';
const pen = h => `<span class="pen">${h}${PEN}</span>`;
const cols = L => { const m = Math.max(1e-9, ...L.map(r => r[1])); return `<div class="cols" role="img" aria-label="${L.map(r => `${r[0]}: ${r[2]}`).join(', ')}">${L.map(([l, v, txt, c]) => `<span class="${c || ''}"><b>${txt}</b><i style="height:${Math.max(3, 42 * Math.max(0, v) / m).toFixed(0)}px"></i><em>${l}</em></span>`).join('')}</div>`; };
/* how the three hours really went: the first go at each subject, then everything after it, then the bonus */
function dayOf(t) {
  const L = [], seen = new Set(), was = {}; let end = 0;
  t.route.stops.forEach(r => { if (!r.tiny && SUBJ.includes(r.sec) && r.min >= 2 && !seen.has(r.sec)) { seen.add(r.sec); end = r.at / 60 + r.min; } });
  const op = t.bonus.unlocked ? t.bonus.opened_min : t.used_min, stop = Math.min(end, op);
  t.route.stops.forEach(r => { if (r.at / 60 >= stop - .01) return; const z = L[L.length - 1]; if (r.tiny || r.min < 2 || !SUBJ.includes(r.sec)) return; z && r.sec === z.s ? z.min += r.min : L.push({ s: r.sec, min: r.min }); });
  L.forEach(z => { was[z.s] = Math.round((was[z.s] || 0) + z.min); });
  return { L, was, end: stop, r2: Math.max(0, Math.round(op - stop)), bonus: t.bonus.unlocked ? Math.round(t.used_min - op) : 0, spare: Math.round(180 - t.used_min) };
}
/* the route for the next paper. BITSAT has no section timer and no section cutoff, so the order is marks per minute (all mocks so far). Each cap is this student's own first round, had they stopped at their own limits */
const QUICKER = { Chemistry: 1.15, English: 1.1, 'Logical Reasoning': 1.2, Physics: 1, Mathematics: 1 };      // near a tie, the subject with shorter questions goes first
function routeOf(t) {
  const Ts = D.tests.slice(0, t.mock), C = t.call, day = dayOf(t);
  const P = Object.fromEntries(SUBJ.map(s => { const a = Ts.map(z => z.speed.find(v => v.section === s)).filter(Boolean), m = sum(a, v => v.minutes); return [s, m > 1 ? Math.max(.01, sum(a, v => v.marks) / m) : .01]; }));
  const own = t.order.split('>').map(s => s.trim()).filter(s => SUBJ.includes(s)), fine = own.length === SUBJ.length && own.every((s, i) => own.slice(i + 1).every(z => P[s] >= .6 * P[z]));
  const order = fine ? own : SUBJ.slice().sort((a, b) => P[b] * QUICKER[b] - P[a] * QUICKER[a]);
  const raw = s => sum(t.sheet.filter(x => isMain(x) && x.sec === s), x => !x.h.length ? t.paces[s].look : Math.min(x.h[0][1], took(x) ? x.lim : x.lv)) / 60, k = Math.min(1, 140 / sum(order, raw)); let at = 0;
  const stops = order.map(s => { const z = { s, at, min: Math.max(5, 5 * Math.round(raw(s) * k / 5)), look: Math.max(10, 5 * Math.round(t.paces[s].look / 5)), was: day.was[s] || 0 }; at += z.min; return z; });
  const none = C.tier === 'low' || C.verdict === 'skip', latest = none ? 165 : Math.max(at + 10, Math.min(170, C.latest));
  return { order, own, fine, pay: P, stops, r1: at, latest, none, slow: C.verdict === 'slow', redo: !!C.redo, day };
}
const RUSHN = t => { const A = t.sheet.filter(x => isMain(x) && isAns(x) && !x.gx), f = A.filter(x => x.t < .5 * x.cls), n = A.filter(x => x.t >= .5 * x.cls), a = L => L.length ? L.filter(x => x.st === 'correct').length / L.length : 0; return { n: f.length, f: a(f), r: a(n) }; };
function patternsOf(t, R) {
  const Ts = D.tests.slice(0, t.mock), k = Ts.length, p = D.tests[t.mock - 2], S1 = t.phases[0], S2 = t.phases[1], top3 = leaksOf(t).slice(0, 3).map(c => c.key), out = [], two = R.stops.slice(0, 2).map(z => nice(z.s)).join(' and ');
  const trend = (f, c) => Ts.map((z, i) => [k > 3 ? 'M' + z.mock : 'Mock ' + z.mock, f(z), minus(f(z)), i === k - 1 ? c : '']), way = (a, b) => b > a ? ['Getting worse', 'bad'] : b < a ? ['Better, not gone', 'meh'] : ['Still there', 'bad'], add = (bad, w, key, title, say, fix, viz, tag, go) => out.push({ bad, w, key, title, say, fix, viz, tag, go });
  // the opening half hour
  if (S1.attempted < START_MIN || (S1.acc ?? 1) < .6) { const slow = Object.keys(R.pay).sort((a, b) => R.pay[a] - R.pay[b])[0]; add(1, 30, 'start', 'Your start is slow', `<b>${S1.correct} right</b> in the first 30 minutes, ${S2.correct} in the next 30. You opened with ${nice(R.own[0])}${R.own[0] === slow ? ', your slowest subject' : ''}.`, `Open with ${two}.`, cols([['First 30', S1.correct, S1.correct, 'r'], ['Next 30', S2.correct, S2.correct, 'g']]), ['Watch this', 'bad'], '#phaseCard'); }
  else if (S1.correct >= 25 && S1.acc >= .65) add(0, 12, 'start', 'You start fast', `<b>${S1.correct} right</b> in the first 30 minutes${p && S1.correct > p.phases[0].correct ? `, up from ${p.phases[0].correct}` : ''}.`, `${two} first. Keep that.`, cols(trend(z => z.phases[0].correct, 'g')), ['Your strength', 'good'], '#phaseCard');
  // long ones on the first look
  const TR = pickOf(t).traps, nT = z => pickOf(z).traps.length;
  if (TR.length >= 6) { const min = Math.round(sum(TR, x => x.t) / 60), mk = sum(TR, x => x.m); add(1, min / 2 - mk, 'long', 'Long questions pull you in', `<b>${TR.length}</b> should have waited. They took <b>${min} min</b> and gave ${sg(mk)}.`, 'Looks long? Mark it, move on.', cols(trend(nT, 'r')), p ? way(nT(p), TR.length) : ['Watch this', 'bad'], '#pickCard'); }
  // hard questions: how much of the paper they take, and how little they pay
  const HD = q => { const f = L => ({ n: L.length, min: sum(L, x => x.t) / 60, m: sum(L, x => x.m) }), M = q.sheet.filter(isMain), a = f(M.filter(x => x.d === 'H')), b = f(M.filter(x => x.d !== 'H')); return { ...a, r: a.m / Math.max(1, a.min), b, br: b.m / Math.max(1, b.min) }; }, hd = HD(t), hk = q => { const z = HD(q); return z.min >= 40 && z.r <= .55 * z.br; };
  if (hk(t)) add(1, 12, 'hard', `Hard ones eat ${hd.min >= 55 && hd.min <= 70 ? 'an hour' : `${Math.round(hd.min)} minutes`}`, `<b>${Math.round(hd.min)} min</b> on hard ones for ${plural(hd.m, 'mark').replace('-', '−')}. The rest gave <b>${hd.b.m}</b> in ${Math.round(hd.b.min)}.`, 'Hard one? Keep it for Round 2.', cols([['Rest', hd.br, s1(hd.br).replace('+', ''), 'g'], ['Hard', hd.r, s1(hd.r).replace('+', ''), 'r']]) + '<small class="cu">marks a minute</small>', k > 1 && Ts.every(hk) ? ['Every mock', 'bad'] : ['Watch this', 'bad'], '#c-diff');
  // the two questions after a long fight
  const E = z => z.ripple.expected ?? z.ripple.base_acc, an = sum(Ts, z => z.ripple.n_ans), got = sum(Ts, z => Math.round((z.ripple.next_acc || 0) * z.ripple.n_ans)), ex = sum(Ts, z => E(z) * z.ripple.n_ans), off = z => Math.round(E(z) * z.ripple.n_ans) - Math.round((z.ripple.next_acc || 0) * z.ripple.n_ans), eased = k > 1 && off(t) < 2;
  if (an >= 12 && got / an <= ex / an - .1) add(1, 4 * (ex - got) / k, 'next2', 'A long fight spoils your next 2 questions', `<b>${got} of ${an}</b> right just after one${k > 1 ? `, over ${k} mocks` : ''}. Your normal is ${Math.round(ex)}.${eased ? ` Better this time: ${Math.round((t.ripple.next_acc || 0) * t.ripple.n_ans)} of ${t.ripple.n_ans}.` : ''}`, 'Breathe for 5 seconds, then read.', cols([['Normal', ex / an, pct(ex / an), 'g'], ['After', got / an, pct(got / an), 'r']]), eased ? ['Better, not gone', 'meh'] : k > 1 && Ts.every(z => off(z) >= 2) ? ['Every mock', 'bad'] : ['Watch this', 'bad'], '#c-ripple');
  // answers changed on a second visit
  const ch = f => sum(Ts, f), cf = ch(z => z.changing.back.fixed), cb = ch(z => z.changing.back.broke), df = ch(z => z.changing.during.fixed), db = ch(z => z.changing.during.broke);
  if (t.changing.back.broke && cb > cf && cb >= 3) add(1, 2 * (cb - cf) + 4, 'change', 'Late changes hurt you', `Coming back: <b>${cf} fixed, ${cb} broken</b>. While still solving: ${df} fixed, ${db} broken.`, 'Coming back? Change only if you find the mistake.', cols([['Fixed', cf, cf, 'g'], ['Broken', cb, cb, 'r']]), k > 1 ? [`Over ${k} mocks`, 'bad'] : ['Watch this', 'bad'], '#c-change');
  // the second round
  const z = r2Of(t), room = R.latest - R.r1;
  if (z.lost > z.back && z.lost >= 5) add(1, z.lost, 'r2', 'You leave questions, then never return', `You left <b>${z.left}</b> for later. Only <b>${z.back}</b> got a real second try.`, R.day.r2 >= room - 5 ? 'In Round 2, open these first. Old answers last.' : `Keep ${room} minutes for them.`, cols([['Left', z.left, z.left, ''], ['Went back', z.back, z.back, 'r']]), ['Watch this', 'bad'], '#roundCard');
  else if (z.back >= 6 && z.marks > 0) add(0, 8, 'r2', 'Your second round pays', `You went back to <b>${z.back}</b> and got ${z.right} right: <b>${sg(z.marks)}</b>.`, `Give it ${room} minutes${R.day.r2 < room - 5 ? `. You gave it ${R.day.r2}` : ''}.`, cols(trend(q => r2Of(q).marks, 'g')), ['Your strength', 'good'], '#roundCard');
  // very quick answers, unless a card above already says it
  const H = RUSHN(t); if (H.n >= 8 && H.r - H.f >= .08 && !top3.includes('rushed')) add(1, 3 * H.n * (H.r - H.f), 'rush', 'Your quickest clicks go wrong', `Under half the class time: <b>${pct(H.f)}</b> right. At a normal pace: ${pct(H.r)}.`, 'Done early? Read it once more.', cols([['Normal', H.r, pct(H.r), 'g'], ['Rushed', H.f, pct(H.f), 'r']]), k > 1 && Ts.every(q => RUSHN(q).f < RUSHN(q).r) ? ['Every mock', 'bad'] : ['Watch this', 'bad'], '#c-mist');
  // marking for review
  const mk = Ts.flatMap(q => q.sheet.filter(x => isMain(x) && isAns(x))), a = L => L.length ? L.filter(x => x.st === 'correct').length / L.length : 0, M1 = mk.filter(x => x.mk), M0 = mk.filter(x => !x.mk);
  if (M1.length >= 12 && a(M0) - a(M1) >= .1) add(0, 6, 'doubt', 'Your doubt is worth trusting', `Marked for review: <b>${pct(a(M1))}</b> right. The rest: ${pct(a(M0))}.`, 'Rechecking? Open the marked ones first.', cols([['The rest', a(M0), pct(a(M0)), 'g'], ['Marked', a(M1), pct(a(M1)), 'r']]), ['Your strength', 'good'], '#c-marked');
  const bad = out.filter(q => q.bad).sort((x, y) => y.w - x.w), good = out.filter(q => !q.bad).sort((x, y) => y.w - x.w), nb = Math.min(bad.length, good.length ? 3 : 4);
  return [...bad.slice(0, nb), ...good.slice(0, 4 - nb)];
}
/* the honest line: the subject that takes the time against the one that gives the marks */
function talkOf(t, R) {
  const V = t.speed.filter(s => SUBJ.includes(s.section) && s.minutes > 1), b = V.filter(s => s.minutes >= 20).sort((x, y) => x.per_min - y.per_min)[0], g = V.filter(s => s.marks >= 30).sort((x, y) => y.per_min - x.per_min)[0], c = b && R.stops.find(z => z.s === b.section), L = R.day.L.map(z => z.s), i = b ? L.indexOf(b.section) : -1, me = b && nice(b.section);
  const next = c && ((R.day.was[b.section] || 0) >= c.min + 5 ? `leave ${me} after ${c.min} and come back later` : i >= 0 && i < L.length - 2 && R.stops[R.stops.length - 1].s === b.section ? `keep ${me} for last` : `do only the quick ${me} ones first`);
  return b && g && g.per_min >= 1.5 * b.per_min ? `${nice(b.section)} took <b>${Math.round(b.minutes)} minutes</b> for ${plural(b.marks, 'mark').replace('-', '−')}. ${nice(g.section)} gave <b>${g.marks}</b> in ${Math.round(g.minutes)}. Next time, ${next}.` : typeOf(t)[1];
}
function sugarOf(t) {
  const V = D.tests.slice(0, t.mock).map(z => z.score.total), n = V.length, mx = Math.max(...V), K = keepOf(t)[0];
  return n > 1 && V.every((v, i) => !i || v > V[i - 1]) ? `<b>${V.join(' → ')}</b>. ${n > 2 ? 'Up in every mock.' : 'You are moving up.'}` : n > 1 && V[n - 1] < mx ? `You have already scored <b>${mx}</b>. One lower mock is normal.` : K ? `${K[0]}. ${K[1]}` : 'Every mock you finish makes this page sharper.';
}
/* what got better since the last mock: proof that fixing works */
function winsOf(t, P) {
  const p = D.tests[t.mock - 2], W = []; if (!p) return keepOf(t).slice(1, 3).map(([a, , h]) => [a, h]);
  const n = (z, k) => (z.mistakes[k] || []).length, down = (w, a, b, l, go, min = 2) => { if (a - b >= min) W.push([w * (a - b) / a, `${l}: ${a} → ${b}`, go]); };
  if (callOf(t).grade[1] > callOf(p).grade[1]) W.push([2, t.bonus.unlocked ? 'Bonus opened on time' : 'Right call on the bonus', '#callCard']);
  if (p.panic.length > 1 && !t.panic.length && !P.some(z => z.key === 'next2')) W.push([1.2, 'No panic after a long fight', '#c-ripple']);
  if (p.bursts.length && !t.bursts.length) W.push([1.1, 'No early guessing', '#c-guess']);
  if (p.recheck.late.net < 0 && t.recheck.late.net >= 0) W.push([1, 'Late rechecks stopped costing you', '#loopCard']);
  if (p.changing.back.broke && !t.changing.back.broke) W.push([1.05, 'No late change went wrong', '#c-change']);
  down(1, n(p, 'silly'), n(t, 'silly'), 'Silly mistakes', '#c-mist'); down(1, n(p, 'changed_correct_to_wrong'), n(t, 'changed_correct_to_wrong'), 'Right answers changed', '#c-change'); down(1, p.confusion.n, t.confusion.n, 'Went back and forth', '#c-conf', 3);
  down(.8, p.route.switches, t.route.switches, 'Subject jumps', '#routeCard', 8); down(.6, p.overtime.n, t.overtime.n, 'Long fights', '#c-over', 3);
  const L = W.sort((a, b) => b[0] - a[0]).slice(0, 4).map(w => [w[1], w[2]]); return L.length ? L : keepOf(t).slice(0, 3).map(([a, , h]) => [a, h]);
}
function renderHabit() {
  const t = T(), p = prevT(), R = routeOf(t), P = patternsOf(t, R), W = winsOf(t, P), Ts = D.tests.slice(0, t.mock), v = sum(Ts, z => sum(z.sheet, x => x.h.length)), c = sum(Ts, z => sum(z.sheet, x => sum(x.h, h => h[6].length)));
  $('#habit').innerHTML = `<header><h2>Your exam habits</h2><p>Read from your ${v} question visits and ${c} clicks${Ts.length > 1 ? ` in ${Ts.length} mocks` : ''}.</p><a class="t-all" href="#habits">All habits →</a></header>
    <div class="t-hab"><article class="t-me"><small>In Mock ${t.mock} you were</small><h3>${typeOf(t)[0]}</h3><p><b>Straight talk</b>${talkOf(t, R)}</p><p class="ok"><b>The good part</b>${sugarOf(t)}</p></article>
    <div class="t-pats">${P.map(z => `<article class="t-pat"><div><span class="t-tag ${z.tag[1]}">${z.tag[0]}</span><h3>${z.title}</h3><p>${z.say}</p></div><div class="t-viz">${z.viz}</div><p class="t-try"><b>${z.bad ? 'Do this' : 'Keep it'}</b><span>${z.fix}</span><a href="${z.go}" aria-label="See more: ${z.title}">See it →</a></p></article>`).join('')}</div></div>
    ${W.length ? `<p class="t-keep"><b>${p && W[0][0] !== (keepOf(t)[0] || [])[0] ? `Fixed since Mock ${p.mock}` : 'Keep doing'}</b>${W.map(([a, h]) => `<a href="${h}">✓ ${a}</a>`).join('')}</p>` : ''}`;
}

/* ═════ 1c. what to do next: redo today, learn this week, follow the route in the next mock ═════ */
const FXT = {
  blunder: ['Blunders', 'You could have had these: silly mistakes, rushed clicks and changed answers.', x => x.st === 'wrong' && !x.gx && RTHAD.includes(x.mt)],
  gap: ['Concept gaps', 'Real effort, still wrong. Read the solution once, close it, then solve.', x => x.st === 'wrong' && !x.gx && !RTHAD.includes(x.mt)],
  guess: ['Guessed', 'You clicked without solving. Can you solve them now?', x => x.gx],
  blank: ['Not attempted', 'No negative, but no marks either.', x => !isAns(x)],
};
const fixedOf = t => { const F = new Set(); (rtOf(t).runs || []).forEach(r => rtRes(t, r).R.forEach(z => { if (z.k === 'fixed') F.add(z.n); })); return F; };
/* the type to work on now: the first one with something left to fix */
const fxNow = (t, F) => Object.keys(FXT).find(k => t.sheet.some(x => FXT[k][2](x) && !F.has(x.n)));
const easyFirst = L => L.slice().sort((a, b) => b.coh - a.coh || a.n - b.n), fxLost = x => x.st === 'wrong' ? 4 : isAns(x) ? 0 : 3;
const whyWent = x => !isAns(x) ? (!isMain(x) ? 'Bonus, never opened' : !x.h.length ? 'Never opened' : `Left blank after ${secs(x.t)}`) : x.gx ? (x.st === 'correct' ? 'Right, but by luck' : `Guessed in ${secs(x.t)}`)
  : { silly: 'Easy one, silly mistake', misread: 'You misread it', rushed: `Rushed: ${mmss(x.t)}, class ${mmss(x.cls)}`, changed_correct_to_wrong: 'You had it right first', time_sink: `Fought ${mmss(x.t)}, still wrong`, unstudied: 'Not studied yet' }[x.mt] || `Took ${mmss(x.t)}, still wrong`;
function redoHTML(t, tick) {
  const F = fixedOf(t), G = Object.fromEntries(Object.entries(FXT).map(([k, v]) => [k, easyFirst(t.sheet.filter(v[2]))])), all = Object.values(G).flat(), done = all.filter(x => F.has(x.n)).length, left0 = all.length - done, o = rtOf(t).live, keys = Object.keys(FXT), now = fxNow(t, F);
  const k = S.fx && S.fx.at === t.attempt && G[S.fx.k].length ? S.fx.k : now || keys.find(q => G[q].length) || 'blunder', L = G[k].slice().sort((a, b) => F.has(a.n) - F.has(b.n)), left = L.filter(x => !F.has(x.n)), n0 = small.matches ? 3 : 6, open = S.fx && S.fx.all && S.fx.at === t.attempt, show = open ? L : L.slice(0, n0), many = left.length > 14, test = many ? left.slice(0, 10) : left.length ? left : L;
  if (!all.length) return '';
  const nb = k === 'blank' ? L.filter(x => !isMain(x)).length : 0;
  return `<article class="t-box ${tick.on ? 'on' : ''}" id="redoBox"><div class="t-bh">${tick.b}<div><small>Today</small><h3>Redo your mistakes</h3></div><p class="t-prog"><b>${done} of ${all.length}</b> fixed<i><u style="width:${100 * done / all.length}%"></u></i></p></div>
    <div class="t-types" role="group" aria-label="Type of mistake">${keys.map(q => { const n = G[q].length, m = sum(G[q], fxLost), d = G[q].filter(x => F.has(x.n)).length; return `<button data-fx="${q}" aria-pressed="${q === k}" ${n ? '' : 'disabled'}><span>${FXT[q][0]}${q === now ? `<em>${all.length === left0 ? 'start here' : 'do next'}</em>` : ''}</span><b>${n}</b><small>${!n ? 'none, well done' : d === n ? 'all fixed ✓' : d ? `${d} fixed` : m ? `worth ${m} marks` : 'lucky marks'}</small></button>`; }).join('')}</div>
    <p class="t-say2">${FXT[k][1]}${nb ? ` ${nb} of them are the bonus you never opened.` : ''}</p>
    <div class="t-ml" data-in="fx:${k}">${show.map(x => `<button class="t-m ${F.has(x.n) ? 'fx' : ''}" data-q="${x.n}"><span class="q ${F.has(x.n) ? 'c' : x.st === 'wrong' ? 'w' : x.st === 'correct' ? 'c' : ''}">${qn(x.n)}</span><span><b>${x.ch}</b><small>${F.has(x.n) ? 'Fixed in your retest ✓' : whyWent(x)}</small></span><em>${x.coh}%<small>got it</small></em></button>`).join('')}</div>
    <div class="t-acts">${o && Object.values(o.a).some(rtDone) ? `<button class="t-go" data-rt="resume">Continue: ${Object.values(o.a).filter(rtDone).length} of ${o.qs.length} done</button>` : ''}<button class="t-go ${left.length ? '' : 'alt'}" data-rt="these" data-k="${!left.length ? 'fx' : many ? 'fxe' : 'fxl'}:${k}">${!left.length ? 'Do them once more' : many ? 'Redo the easiest 10' : left.length < L.length ? `Redo the ${left.length} left` : L.length === 1 ? 'Redo this one' : `Redo these ${L.length}`}</button><span>about ${mins(rtCls(test))}, timed</span>${many ? `<button class="linkbtn" data-rt="these" data-k="fxl:${k}">Redo all ${left.length}</button>` : ''}${L.length > n0 ? `<button class="linkbtn" data-fxall>${open ? 'Show less' : `See all ${L.length}`}</button>` : ''}<a href="#retest">Build my own test</a></div></article>`;
}
/* how to study each subject for BITSAT: speed on the basics beats depth */
const LEARN = { Physics: 'Formulas and NCERT examples first. Then 15 quick ones, timed.', Chemistry: 'NCERT lines and exercises first. Then 15 quick ones, timed.', Mathematics: 'Formulas first. Then 15 easy and medium ones, timed. Skip the tough ones.', 'Logical Reasoning': 'One timed set a day.', English: 'Ten minutes a day, not more.' };
function weekHTML(t, st, tick) {
  const w = st.worst, c0 = w[0], pcm = !['English', 'Logical Reasoning'].includes(st.s), verb = c0 && (c0[1].spot === 'new' ? 'Finish' : c0[1].spot === 'weak' || !c0[1].r ? 'Learn' : 'Practise');
  return `<article class="t-box t-week ${tick.on ? 'on' : ''}" id="weekBox"><div class="t-bh">${tick.b}<div><small>This week</small><h3>${c0 ? `${verb} ${c0[0]}` : `Revise ${st.s}`}</h3></div></div>
    <p class="t-say2">${LEARN[st.s]}</p>
    <div class="t-chs">${w.map(([c, v], i) => `<button data-set="ch:${c}"><i>${i + 1}</i><b>${c}</b><small>${v.r} of ${v.n} right</small></button>`).join('')}</div>
    ${pcm ? '<p class="t-day1"><b>Every day</b>10 minutes of English and 1 LR set. The rest goes to Physics, Chemistry and Maths: 100 of the 130.</p>' : ''}<a class="t-link" href="#heat">All chapters →</a></article>`;
}
const RULE = R => ({ long: ['Looks long?', 'Mark it and move on. Round 2 is for those.'], silly: ['Feels easy?', 'Check what it asks before you click.'], rushed: ['Done in half the time?', 'Read the question once more, then click.'], flip: ['Want to change an answer?', 'Only if you can see the mistake.'], time: ['Past your limit?', 'Pick your best option, mark it, move on.'],
  bonus: ['New answers stopped coming?', `Fill the blanks and open the bonus by ${cmin(R.latest)}.`], burst: ['Feel like guessing?', 'Skip it. Guess only just before the bonus.'], next2: ['Just fought a long one?', 'Breathe for 5 seconds, then read.'] });
function rulesOf(t, P, R) {
  const K = RULE(R), L = [], add = k => { if (K[k] && !L.includes(k)) L.push(k); };
  if (P.some(z => z.key === 'long')) add('long'); t.potential.steps.forEach(s => add(s.key === 'redo' ? 'burst' : s.key)); if (P.some(z => z.key === 'next2')) add('next2'); ['time', 'silly', 'long'].forEach(add);
  return L.slice(0, 3).map(k => K[k]);
}
/* a target worth believing: half of the habit marks back */
const aimOf = t => { const s = t.score.total, f = t.potential.total - s; return Math.max(s + 5, 5 * Math.round((s + (f > 0 ? f / 2 : 10)) / 5)); };
function routeHTML(t, R, st) {
  const day = R.day, W = Math.min(1076, document.documentElement.clientWidth - (small.matches ? 28 : 44)) - 36 - (small.matches ? 0 : 92), aim = aimOf(t), s = t.score.total, hit = dreams(t).filter(c => c.cutoff > s && c.cutoff <= aim).sort((a, b) => b.cutoff - a.cutoff)[0] || (b => b && b.cutoff > s ? b : null)(predict(aim).best);
  const seg = ([l, m, c, tip]) => { const px = W * m / 180 - 8, cw = small.matches ? 6.2 : 6.8, a = `${l} ${m}`; return m > 0 ? `<span class="${c}" style="flex:${m} 0 0" data-tip="<b>${tip || l}</b><br>${m} min">${a.length * cw <= px ? `${l} <b>${m}</b>` : l.length * cw <= px ? l : ''}</span>` : ''; };
  const was = [...day.L.map(z => { const m = Math.round(z.min), cap = R.stops.find(q => q.s === z.s).min; return [nice(short(z.s)), m, m - cap >= 5 ? 'over' : '', z.s]; }), ['Round 2', day.r2, 'r2'], ['Bonus', day.bonus, 'bo'], ['Unused', day.spare >= 3 ? day.spare : 0, 'un']];
  const plan = [...R.stops.map(z => [short(z.s), z.min, 'pl', z.s]), ['Round 2', R.latest - R.r1, 'r2'], [R.none ? 'Recheck' : 'Bonus', 180 - R.latest, 'bo']];
  const note = (z, i) => { const me = t.compare.you[z.s], mx = 3 * t.sheet.filter(x => isMain(x) && x.sec === z.s).length, q = z.s === st.s || i === R.stops.length - 1 ? 'Quick ones only. ' : ''; return z.was - z.min >= 5 ? `${q}You gave it ${z.was}.` : i === 0 ? `Pays you fast: ${minus(me.marks)} of ${mx}.` : z.s === 'English' ? (me.marks < mx / 2 ? `${minus(me.marks)} of ${mx} last time. Read each one fully.` : `Quick marks: ${me.marks} of ${mx}.`) : `${q}${minus(me.marks)} of ${mx} last time.`; };
  const L = [...R.stops.map((z, i) => [clock(z.at * 60), z.s === 'Logical Reasoning' ? 'LR' : nice(z.s), `${z.min} min`, note(z, i), z.look, '']), [cmin(R.r1), 'Round 2', `${R.latest - R.r1} min`, day.r2 < R.latest - R.r1 - 5 ? `The long ones you left. You gave it ${day.r2}.` : 'The long ones you left. Easiest first.', 0, 'r2'],
    R.none ? [cmin(R.latest), 'Recheck', `${180 - R.latest} min`, 'Only fast and marked ones. No bonus yet.', 0, 'bo'] : [cmin(R.latest), 'Bonus', `${180 - R.latest} min`, R.slow ? 'See 110 questions first. Then think of it.' : R.redo ? 'Only if nothing is left to solve. It locks your 130.' : 'When new answers stop. It locks your 130.', 0, 'bo']];
  const rules = rulesOf(t, patternsOf(t, R), R), memo = `Mock ${t.mock + 1} route: ${R.stops.map(z => `${nice(short(z.s))} ${clock(z.at * 60)}`).join(', ')}, Round 2 ${cmin(R.r1)}, ${R.none ? 'recheck' : 'bonus by'} ${cmin(R.latest)}. ${rules.map(r => r.join(' ')).join(' ')}`;
  return `<article class="t-box t-route" id="routePlan"><div class="t-bh"><span class="t-ic" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M6 21V4m0 1c4-3 7 3 12 0v9c-5 3-8-3-12 0" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></span><div><small>In Mock ${t.mock + 1}</small><h3>Your BITSAT route</h3></div><p class="t-aim"><span>Aim for</span>${pen(`<b>${aim}</b>`)}${hit ? `<em>clears ${hit.campus} ${hit.short}</em>` : `<em>half of your ${t.potential.total - s} back</em>`}</p></div>
    <p class="t-say2">No section timer, only the total counts. So ${R.fine ? 'your order stays: what pays fastest goes first' : 'what pays you fastest goes first'}, and long ones wait.</p>
    <div class="t-days"><b>Mock ${t.mock}</b><div class="t-day was">${was.map(seg).join('')}</div><b>Mock ${t.mock + 1}</b><div class="t-day">${plan.map(seg).join('')}</div><i></i><div class="t-ax"><span>0:00</span><span>1:00</span><span>2:00</span><span>3:00</span></div></div>
    <ol class="t-stops">${L.map(z => `<li class="${z[5]}"><time>${z[0]}</time><b>${z[1]}</b><em>${z[2]}</em><span>${z[3]}</span></li>`).join('')}</ol>
    <p class="t-leg"><b>No method by then? Leave it for Round 2.</b>${R.stops.map(z => `<span>${nice(short(z.s))} <b>${z.look} s</b></span>`).join('')}</p>
    <div class="t-rules"><h4>3 rules for this paper</h4><ul>${rules.map(([a, b]) => `<li><b>${a}</b>${b}</li>`).join('')}</ul></div>
    <div class="t-acts"><button class="t-go alt" data-note="${memo}">Save to my notes</button><a href="#planCard">Full plan</a><a href="#callCard">When to open the bonus</a></div></article>`;
}
const didOf = t => store.get('did.' + t.attempt, []);
function renderNext() {
  const t = T(), R = routeOf(t), st = studyOf(t), did = didOf(t), F = fixedOf(t), B = t.sheet.filter(FXT.blunder[2]);
  const tick = (k, auto) => { const on = !!auto || did.includes(k); return { on, b: `<button class="t-tick" data-did="${k}" aria-pressed="${on}" aria-label="Mark as done" data-tip="${on ? 'Done' : 'Tick it when it is done'}" ${auto ? 'disabled' : ''}>${on ? '✓' : ''}</button>` }; };
  $('#next').innerHTML = `<header><h2>Your plan for Mock ${t.mock + 1}</h2><p>Three steps. Start with the first one today.</p></header>
    <div class="t-two">${redoHTML(t, tick('redo', B.length && B.every(x => F.has(x.n))))}${weekHTML(t, st, tick('study'))}</div>${routeHTML(t, R, st)}`;
}
/* the depth: one topic open at a time, so the page stays short */
function showDeep(id, go) {
  const was = S.deep; S.deep = id && !(id === 'you' && $('#told').hidden) ? id : null; document.querySelectorAll('.deep').forEach(e => e.hidden = e.id !== S.deep);
  document.querySelectorAll('#jump button').forEach(b => b.setAttribute('aria-expanded', b.dataset.deep === S.deep)); if (was !== S.deep && [was, S.deep].includes('last45')) renderTimeline();      // it measures itself, so it needs to be on screen
  if (go) { const e = $(S.deep ? '#' + S.deep : '#more'); e.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
}

/* ═════ 2. every fix, with the reason (one of the deeper topics) ═════ */
function story(t) {
  const P = t.potential.steps, S0 = k => P.find(s => s.key === k), C = t.call, out = [];
  const topSec = qs => { const by = {}; qs.forEach(q => { const s = t.sheet.find(x => x.n === q).sec; by[s] = (by[s] || 0) + 1; }); return Object.entries(by).sort((a, b) => b[1] - a[1])[0]; };
  const rowsOf = qs => qs.map(q => t.sheet.find(x => x.n === q));
  const b = S0('bonus');
  if (b) {
    const c = callOf(t), g = C.go;
    out.push({ key: 'bonus', marks: b.marks, set: t.sheet.some(x => isMain(x) && isBlank(x)) ? 'blank' : 'l45', go: '#callCard', goL: 'Why go, not stay', title: c.head, body: c.body,
      calc: [[`Go at ${cmin(g.min)}`, `guess ${plural(g.blanks, 'blank')}`], [`${g.fits} bonus questions at ${p100(C.p)}%`, `≈ ${sg(g.jump)}`], ['What you really made after that', sg(g.after)], ['Even if every guess was wrong', sg(C.gain - g.blanks)]],
      fix: c.rule });
  }
  // the student's own reasons rewrite the note and its fix
  const told = (s, base) => { const W = rowsOf(s.qs).filter(x => x.why), k = {}; W.forEach(x => k[x.why] = (k[x.why] || 0) + 1); const K = Object.entries(k).sort((a, b) => b[1] - a[1]); const gen = ckOf(t).feel === 'slip' && SLIP[ckOf(t).slip] && (s.key === 'rushed') === (ckOf(t).slip === 'hurry') ? SLIP[ckOf(t).slip] : null; if (!K.length || W.length * 2 < s.qs.length) return gen ? { ...base, body: `You told us it is mostly <b>${gen[1]}</b>. ${base.body}`, fix: gen[2] } : base;
    const L = { slip: n => plural(n, 'silly mistake'), read: n => `${n} misread`, hurry: n => `${n} rushed` };
    return { ...base, body: `You told us: <b>${K.map(([w, n]) => L[w](n)).join(', ')}</b>. ${base.body}`, fix: { read: 'Read the last line twice and ask “what do they want?” before you see the options.', slip: 'Redo your last step once before you click.', hurry: 'Reread once before you click, even on the easy ones. You have the time.' }[K[0][0]] }; };
  const late = s => { const n = stepQs(t, s).length - s.qs.length; return n > 0 ? ` ${n} of them came after ${cmin(C.go.min)}, so ${n === 1 ? 'its marks sit' : 'their marks sit'} under the bonus.` : ''; };
  const more = {
    silly: s => { const Q = stepQs(t, s), R = rowsOf(Q), all = R.every(x => x.d === 'E'), tm = R.reduce((a, x) => a + x.t / x.cls, 0) / R.length, ts = topSec(Q);
      return { set: 'st:silly', go: '#c-mist', goL: 'All mistake types', title: all ? `${plural(Q.length, 'easy question')} slipped away` : `${plural(Q.length, 'question')} you could do slipped away`, body: `${ts[1] >= 3 || ts[1] === Q.length ? `${ts[1] === Q.length ? 'All' : ts[1]} in <b>${short(ts[0])}</b>. ` : ''}${tm >= .9 ? `You weren't rushing (${tm.toFixed(1)}× the class time), so this is reading or a careless step, not speed.` : `You were quicker than the class (${tm.toFixed(1)}× their time). Spend those spare seconds rereading.`}${late(s)}`, fix: 'Easy one? Reread what it asks before you click.' }; },
    rushed: s => { const Q = stepQs(t, s), R = rowsOf(Q), me = R.reduce((a, x) => a + x.t, 0) / R.length, cl = R.reduce((a, x) => a + x.cls, 0) / R.length;
      return { set: 'st:rushed', go: '#c-mist', goL: 'All mistake types', title: `${plural(Q.length, 'answer')} given too fast`, body: `About <b>${secs(me)}</b> each. The class takes ${secs(cl)} on the same ones. At your usual ${pct(s.acc)}, normal time was worth about +${s.marks}.${late(s)}`, fix: R.filter(x => x.calc).length * 2 >= R.length ? 'Done in half the usual time? Recheck one step before you mark.' : 'Read all four options before you mark, even when the first looks right.' }; },
    flip: s => ({ set: 'st:flip', go: '#c-change', goL: 'When changing pays', title: `${plural(stepQs(t, s).length, 'right answer')} changed to wrong`, body: `You had ${stepQs(t, s).map(qn).join(', ')} right first. ${t.changing.during.net > 0 && t.changing.back.net <= 0 ? `Changing <b>while solving</b> helped you (${sg(t.changing.during.net)}); on a second visit it gave ${sg(t.changing.back.net)}.` : `All your changes together: ${t.changing.during.fixed + t.changing.back.fixed} fixed, ${t.changing.during.broke + t.changing.back.broke} broken.`}${late(s)}`, fix: 'Change an answer only when you can point to the mistake.' }),
    redo: s => ({ set: 'st:redo', go: '#callCard', goL: 'Why solve, not guess', title: `${C.redo.n} questions guessed by ${cmin(C.redo.by)}`, body: `You still had <b>${hleft(C.redo.by)}</b>. That was enough to solve about ${s.qs.length} of them, and you get ${p100(C.today)}% right when you solve.`, fix: 'Stuck? Leave it blank, come back, and guess only in the last few minutes.' }),
    time: s => ({ set: 'st:time', go: '#c-over', goL: 'All overtime', title: `${plural(s.qs.length, 'long fight')} went past the limit`, body: `Stopping at the limit frees <b>${t.overtime.freed_min} min</b>. That is time for ${plural(s.buys.length, 'question')} you guessed, rushed or left.${t.overtime.dead.length ? ` ${t.overtime.dead.length} of the fights ended blank anyway.` : ''}`, fix: `At your limit (${byPace(t, 'stop', [...new Set(rowsOf(s.qs).map(x => x.sec))].filter(z => t.paces[z]).slice(0, 2))}), mark it and move on.` }),
    burst: s => ({ set: 'burst', go: '#simCard', goL: 'When to guess', title: `${s.burst.n} guesses at ${s.burst.clock}, ${s.burst.correct} right`, body: `Over an hour was still left. A blind guess is worth 0 on average; it only makes sense as the <b>last step before the bonus</b>.`, fix: 'Skip and mark. Guess only when you are about to open the bonus.' }),
  };
  P.filter(s => s.key !== 'bonus').forEach(s => { const z = more[s.key](s); out.push({ key: s.key, marks: s.marks, ...(s.key === 'silly' || s.key === 'rushed' ? told(s, z) : z) }); });
  return out;
}
/* the subject that needs study, not strategy: biggest gap to the students one step above you */
function studyOf(t) {
  const by = k => SUBJ.map(s => ({ s, gap: t.compare[k][s].marks - t.compare.you[s].marks, me: t.compare.you[s], max: 3 * t.sheet.filter(x => isMain(x) && x.sec === s).length })).sort((a, b) => b.gap - a.gap)[0];
  let g = by('goal'), vs = `${t.compare.goal.target.score} scorers`; if (g.gap < 5) { g = by('s300'); vs = '300+ scorers'; }
  const w = t.sheet.filter(x => isMain(x) && x.sec === g.s && x.st === 'wrong'), concept = w.filter(x => ['concept', 'time_sink', 'unstudied', null].includes(x.mt)).length, pend = w.filter(x => x.mt === 'unstudied').length;
  const p = D.tests[t.mock - 2], was = p ? p.compare.you[g.s].marks : null;
  const ch = {}; t.sheet.filter(x => isMain(x) && x.sec === g.s).forEach(x => { const c = ch[x.ch] = ch[x.ch] || { n: 0, r: 0 }; c.n++; c.r += x.st === 'correct'; });
  const sp = spotsIn(true, g.s).slice(0, 3).map(c => [c.ch, { n: c.n, r: c.sr, spot: c.spot }]);
  const worst = sp.length ? sp : Object.entries(ch).filter(([, c]) => c.n >= 2 && c.r / c.n < .5).sort((a, b) => (b[1].n - b[1].r) - (a[1].n - a[1].r)).slice(0, 3);
  return { ...g, vs, blank: t.sheet.filter(x => isMain(x) && x.sec === g.s && isBlank(x)).length, wrong: w.length, concept, pend, was, worst };
}
/* what cost this student the most in this mock: a subject, a habit, or speed. It opens the board and the score sheet */
function leadOf(t) {
  const a = story(t)[0], st = studyOf(t), rc = reachOf(t), g = Math.round(st.gap), m = a ? a.marks : 0;
  if (rc && rc.worth >= m && rc.worth >= g) return { kind: 'speed', marks: rc.worth, title: `${rc.q} quick ones left blank` };
  if (g >= 5 && g > m) return { kind: 'study', marks: g, st, title: `${short(st.s) === 'Maths' ? 'Maths' : st.s} ${String(st.me.marks).replace('-', '−')} of ${st.max}${st.was != null && Math.abs(st.me.marks - st.was) >= 10 ? `, ${st.me.marks < st.was ? 'down' : 'up'} from ${st.was}` : ''}` };
  return a ? { kind: 'habit', marks: m, key: a.key, title: a.title } : null;
}
const KEYCARD = { silly: 'c-mist', rushed: 'c-mist', flip: 'c-change', bonus: 'callCard', redo: 'callCard', burst: 'c-guess', time: 'c-over' };
/* the few deeper cards that carry this mock's biggest losses get a mark, so the depth stays but the eye knows where to go */
function markKeys() {
  const t = T(), st = studyOf(t), k = [st.gap >= 5 && 'heat', reachOf(t) && 'pickCard', ...story(t).filter(s => s.marks >= 6).map(s => KEYCARD[s.key]), ['avoid'].includes(callOf(t).tone) && 'callCard'].filter(Boolean), K = new Set([...new Set(k)].slice(0, 4));
  document.querySelectorAll('main .card[id]').forEach(e => e.classList.toggle('keyc', K.has(e.id)));
  const top = new Set([...K].map(id => ($('#' + id) || document.body).closest('.deep')).filter(Boolean).map(e => e.id).slice(0, 3)); document.querySelectorAll('#jump [data-deep]').forEach(b => { b.querySelector('em').hidden = !top.has(b.dataset.deep); });
}
/* one plain sentence on top of every section: read only these and you know your mock */
function renderTakes() {
  const t = T(), p = prevT(), C = t.call, c = callOf(t), o = t.overtime, st = studyOf(t), f = t.phases[0], q = pickOf(t).quick, M = t.mistakes, tot = sum(Object.values(M), a => a.length), H = ['silly', 'misread', 'rushed', 'changed_correct_to_wrong', 'guess'], hab = sum(H, k => (M[k] || []).length);
  const top = H.filter(k => M[k]).sort((a, b) => M[b].length - M[a].length)[0], near = dreams(t).filter(z => z.cutoff > t.score.total).sort((a, b) => a.cutoff - b.cutoff)[0], w = st.worst.map(z => z[0]);
  const X = {
    last45: [`<b>${c.head.replace(/\.$/, '')}.</b> ${t.bonus.unlocked ? `The bonus gave you ${sg(t.bonus.marks)}.` : { missed: `Going was worth about ${sg((C.go || C.at).jump)}. Staying made you ${sg((C.go || C.at).after)}.`, redo: `Solving them was worth about ${sg(C.stay)}.`, must_try: `It was worth about ${sg(C.at.jump)} to you.`, skip: `${plural(Math.max(1, Math.ceil(C.at.jump / 4)), 'fixed mistake')} in your own paper pays the same.` }[C.verdict] || (t.recheck.late.net < 0 ? `Late rechecks then cost you ${-t.recheck.late.net} marks: ${t.recheck.late.fixed} fixed, ${t.recheck.late.broke} broken.` : '')}`, t.recheck.late.net < 0 && C.verdict.startsWith('stay') ? '#loopCard' : '#callCard'],
    hours: [`<b>${f.attempted} tried, ${f.correct} right in your first 30 minutes.</b> ${f.attempted < START_MIN ? 'Aim for 20–25 tries. ' : ''}You got ${q.right} of the ${q.n} quick ones in this paper.`, f.attempted < START_MIN || (f.acc ?? 1) < .6 ? '#phaseCard' : '#pickCard'],
    time: [o.n ? `<b>${plural(o.n, 'question')} ran past your limit, by ${o.freed_min} min in all.</b> ${o.pace_extra < o.pace_normal ? `That extra time paid ${s0(o.pace_extra)} marks a minute. Your normal is ${s0(o.pace_normal)}.` : 'That extra time paid you, so just keep it short.'}` : '<b>Nothing went past your limit.</b>', '#c-over'],
    mistakes: [tot ? `<b>${hab} of your ${tot} wrong answers were habits, not concepts.</b>${top ? ` The most common: ${{ silly: 'silly mistakes on easy ones', misread: 'misread questions', rushed: 'answers given too fast', changed_correct_to_wrong: 'right answers you changed', guess: 'guesses' }[top]} (${M[top].length}).` : ''}` : '', '#c-mist'],
    compare: [st.gap >= 5 ? `<b>${st.vs} are ${Math.round(st.gap)} marks ahead of you in ${st.s}.</b> ${((o) => o ? `You are ${Math.round(o[1])} ahead of them in ${o[0]}.` : '')(SUBJ.map(z => [z, t.compare.you[z].marks - t.compare[st.vs.startsWith('300+') ? 's300' : 'goal'][z].marks]).filter(z => z[1] >= 5).sort((a, b) => b[1] - a[1])[0])}` : '<b>No subject is far behind this group.</b>', '#gapCard'],
    sections: [w.length ? `<b>Start with ${list2(w.slice(0, 2))}.</b> ${st.s} has the most marks waiting.` : `<b>${st.s} has the most marks waiting.</b>`, '#heat'],
    progress: [`<b>${p ? `${sg(t.score.total - p.score.total)} since Mock ${p.mock}.` : `Your first mock: ${t.score.total}.`}</b>${near ? ` ${near.campus} ${near.short} is ${plural(near.cutoff - t.score.total, 'mark')} away.` : ' All three dream colleges cleared.'}`, '#trend'],
  };
  Object.entries(X).forEach(([id, [h, go]]) => { const e = $(`#${id} .take`); if (e) { e.innerHTML = `<span>Must know</span><p>${h}</p><a href="${go}" aria-label="See the details">See why ↓</a>`; e.hidden = !h; } });
}
/* the shortest way to the next dream, in this student's own questions */
function closeBy(t, need) {
  const P = t.potential.steps, fix = t.potential.total - t.score.total, nm = qs => { const s = new Set(qs.map(n => t.sheet[n - 1].sec)); return s.size === 1 ? short([...s][0]) + ' ' : ''; };
  const W = { silly: (n, s) => `${n} of your ${s.qs.length} silly mistakes${nm(s.qs) ? ' in ' + nm(s.qs).trim() : ''}`, rushed: (n, s) => `${n} of your ${s.qs.length} too-fast ${nm(s.qs)}answers, at normal pace,`, flip: (n, s) => `${n} of the ${s.qs.length} right answers you changed` };
  const one = P.filter(s => W[s.key]).map(s => ({ s, n: Math.ceil(need * s.qs.length / s.marks), per: s.marks / s.qs.length })).filter(o => o.n <= o.s.qs.length).sort((a, b) => a.n - b.n || b.per - a.per)[0];
  if (one) return `<b>${W[one.s.key](one.n === 1 ? 'One' : one.n, one.s)}</b> ${one.n === 1 ? 'was' : 'were'} enough to reach it.`;
  if (fix >= need) { const take = []; let run = 0; for (const s of P) { if (run >= need) break; run += s.marks; take.push(`${STEP[s.key][0].toLowerCase()} (+${s.marks})`); } return `<b>All ${need} were already in this paper</b>: ${take.join(', ')}.`; }
  return fix > 0 ? `<b>${fix} of the ${need}</b> are habits you can fix now. The rest is study, starting with ${studyOf(t).s}.` : `About <b>${plural(Math.ceil(need / 4), 'wrong answer')}</b> turned right. Start with ${studyOf(t).s}.`;
}
function keepOf(t) {
  const out = [], p = D.tests[t.mock - 2], st = t.phases[0], best = t.subjects.slice().sort((a, b) => b.pct - a.pct)[0];
  const V = t.call.verdict, L = t.recheck.late;
  if (V === 'right_go') out.push([`Bonus opened at the right time, ${cmin(t.bonus.opened_min)}`, `${t.call.at.dry ? 'Your own paper had dried up.' : 'Your own paper was done.'} ${t.bonus.correct} of ${t.bonus.attempted} right, ${sg(t.bonus.marks)}.`, '#callCard']);
  if (V === 'stay_new') out.push(['You did not rush to the bonus', `At ${cmin(t.call.at.min)} new answers were still coming: ${t.call.at.new} in 10 minutes.`, '#callCard']);
  const z2 = r2Of(t); if (z2.back >= 6 && z2.marks > 0 && z2.lost <= z2.back) out.push([`Second round: ${sg(z2.marks)}`, `You came back for ${z2.back} and got ${z2.right} right.`, '#roundCard']);
  if (L.grade === 'paid') out.push([`Rechecks that paid: ${sg(L.net)}`, `${L.fixed} fixed, ${L.broke} broken in ${L.minutes} min.`, '#loopCard']);
  if (p) { if (p.bursts.length && !t.bursts.length) out.push(['No mid-test guessing this time', `Last mock it cost ${p.bursts[0].cost}.`, '#habits']);
    if (p.recheck.level === 'strong' && t.recheck.level !== 'strong') out.push(['No more going round old answers', `${p.recheck.all45.revisits} late rechecks last time, ${t.recheck.all45.revisits} now.`, '#loopCard']); }
  if (st.attempted >= 35 && st.acc >= .68) out.push([`Fast start: ${st.correct} right in 30 min`, `${st.attempted} attempted at ${pct(st.acc)}.`, '#phaseCard']);
  if (t.changing.during.net >= 12) out.push([`Fixing mistakes mid-solve: ${sg(t.changing.during.net)}`, `${t.changing.during.fixed} answers corrected before you moved on.`, '#c-change']);
  if (best.pct >= 80) out.push([`${best.section}: ahead of ${Math.min(99, best.pct)}% of the class`, `${best.marks} of ${best.max} marks.`, '#zones']);
  return out.slice(0, 3);
}
function road(t) {
  const sc = t.score.total, P = story(t), tot = t.potential.total, tg = dreams(t);
  const W = small.matches ? 400 : 1000, L = small.matches ? 16 : 30, R = W - L, Y = 52, LBL = small.matches ? 118 : 130, near = tg.filter(c => c.cutoff > sc - 25);
  const lo = sc - 12, hi = Math.max(tot, ...near.map(c => c.cutoff)) + 10, x = v => L + (R - L) * (v - lo) / (hi - lo);
  const G = ['var(--c-2e7a4b)', 'var(--c-4f9367)', 'var(--c-75ad87)', 'var(--c-9cc6a9)', 'var(--c-c0dcc8)'];
  let g = `<line x1="${L}" x2="${R}" y1="${Y}" y2="${Y}" stroke="var(--c-d9d0bd)" stroke-width="14" stroke-linecap="round"/>`, run = sc;
  P.forEach((s, i) => { const a = x(run), b = x(run + s.marks); run += s.marks; const w = b - a;
    g += `<rect x="${a + 1}" y="${Y - 10}" width="${Math.max(3, w - 2)}" height="20" rx="4" fill="${G[i]}" data-set="${s.set}" style="cursor:pointer" data-tip="<b>+${s.marks}</b> ${s.title}"/>
      ${w > (i === P.length - 1 ? 46 : 26) ? `<text x="${(a + b) / 2}" y="${Y + 5}" text-anchor="middle" font-family="Bahnschrift" font-size="13" font-weight="600" fill="${i < 2 ? 'var(--c-fff)' : 'var(--c-17321f)'}" pointer-events="none">+${s.marks}</text>` : ''}
      ${w > 26 && i < 3 ? `<circle cx="${Math.min((a + b) / 2, x(tot) - 30)}" cy="${Y - 23}" r="9" fill="var(--c-23262d)"/><text x="${Math.min((a + b) / 2, x(tot) - 30)}" y="${Y - 19}" text-anchor="middle" font-family="Bahnschrift" font-size="11.5" fill="var(--c-fff)">${i + 1}</text>` : ''}`; });
  g += `<circle cx="${x(sc)}" cy="${Y}" r="11" fill="var(--c-23262d)" stroke="var(--c-fbf8f1)" stroke-width="3"/><text x="${x(sc)}" y="${Y - 20}" text-anchor="middle" font-family="Bahnschrift" font-size="19" font-weight="700" fill="var(--c-23262d)">${sc}</text>
    <circle cx="${x(tot)}" cy="${Y}" r="11" fill="var(--c-fbf8f1)" stroke="var(--c-2e7a4b)" stroke-width="4"/><text x="${x(tot)}" y="${Y - 20}" text-anchor="middle" font-family="Bahnschrift" font-size="19" font-weight="700" fill="var(--c-2e7a4b)">${tot}</text>`;
  const ends = []; let rows = 1;
  near.map((c, i) => [c, tg.indexOf(c)]).sort((a, b) => a[0].cutoff - b[0].cutoff).forEach(([c, i]) => { const px = x(c.cutoff), end = px > R - 60, ok = c.cutoff <= tot, a = end ? px - LBL : px - LBL / 2; let row = 0; while (ends[row] > a) row++; ends[row] = a + LBL + 4; rows = Math.max(rows, row + 1);
    g += `<line x1="${px}" x2="${px}" y1="${Y + 10}" y2="${Y + 27 + row * 18}" stroke="var(--c-85888f)" stroke-width="1.5"/><path d="M${px} ${Y + 14} l7 8 l-7 8 l-7 -8 z" fill="${CAP[i]}" stroke="var(--c-fbf8f1)" stroke-width="1.5"/>
      <text x="${px}" y="${Y + 43 + row * 18}" text-anchor="${end ? 'end' : 'middle'}" font-size="13" fill="var(--c-23262d)">${c.campus} ${c.short} <tspan font-family="Bahnschrift" fill="var(--c-5a5e67)">${c.cutoff}${ok && c.cutoff > sc ? ' ✓' : ''}</tspan></text>`; });
  return `<div class="roadx"><svg viewBox="0 0 ${W} ${102 + Math.max(0, rows - 1) * 18}" role="img" aria-label="From ${sc} today to ${tot} with the fixable marks">${g}</svg></div>`;
}
/* a careful but slow student has few bad habits: the leak is the questions they never reached */
function reachOf(t) {
  const B = t.sheet.filter(x => isMain(x) && isBlank(x)), Q = B.filter(x => kindOf(x) === 'quick'), a = solvedAcc(t); if (B.length < 12 || Q.length < 3 || a < .6) return null;
  const D = t.sheet.filter(x => isMain(x) && isAns(x) && !x.gx), me = sum(D, x => x.t) / D.length, cl = sum(D, x => x.cls) / D.length;
  return { n: B.length, q: Q.length, worth: Math.round(Q.length * (4 * a - 1)), a, me, cl, need: Math.round(sum(Q, x => x.cls) / 60) };
}
function renderBoard() {
  const t = T(), A = story(t), st = studyOf(t), K = keepOf(t), sc = t.score.total, tot = t.potential.total, rc = reachOf(t), top3 = rc ? 2 : 3, small = A.slice(top3), LD = leadOf(t) || {}, big = LD.kind === 'study';
  const crossed = dreams(t).filter(c => c.cutoff > sc && c.cutoff <= tot);
  const C = t.call, HOW = { bonus: () => `At ${cmin(C.go.min)} your last 10 minutes paid under half of what the bonus would. Guess every blank (0 on average), then ${C.go.fits} bonus questions fit at ${C.sec_q}s each. At ${p100(C.p)}% accuracy each is worth ${s1(C.each)}. Subtract the ${sg(C.go.after)} you really made after that minute. The ${p100(C.p)}% is the lower of this mock and your average so far, minus 5 points for tiredness.`,
    silly: s => `Easy questions wrong at a normal pace${s.added ? `, plus ${s.added} you told us you could have had,` : ''} × 4: the 3 you missed and the 1 you lost.`, rushed: () => 'Wrong in under half the class time and well under your own average. × 4 × your usual accuracy, because extra time does not guarantee the answer.',
    flip: () => 'First answer right, final answer wrong × 4.', burst: () => 'Quick guesses long before the bonus: the negatives they were still costing.',
    redo: s => `Use the time you had left on the guesses that suit you best, at your own accuracy for easy, medium and hard. Minus what the guesses really gave.`,
    time: () => `Stop every long fight at the limit. You lose the ${t.overtime.forgone} marks those extra minutes earned, and use the ${t.overtime.freed_min} min on questions you guessed or left, at your own accuracy for easy, medium and hard.` };
  const held = k => { const s = t.potential.steps.find(z => z.key === k), n = stepQs(t, s).length - s.qs.length; return n > 0 ? ` ${n} more came after ${cmin(C.go.min)}, so ${n === 1 ? 'it is' : 'they are'} already inside the bonus number.` : ''; };
  const card = (c, i) => `<article class="paper note n${i + 1} ${i ? '' : 'lead1'} ${!i && LD.kind === 'habit' ? 'top1' : ''}" style="--g:${['var(--c-2e7a4b)', 'var(--c-4f9367)', 'var(--c-75ad87)'][i]}"><div class="nh"><span class="nl"><span class="no">${i + 1}</span>${!i && LD.kind === 'habit' ? '<span class="lbl r">Biggest loss</span>' : ''}</span><span class="stake">+${c.marks}<small>marks</small></span></div>
      <h3>${c.title}</h3><p>${c.body}</p>
      ${c.calc ? `<dl class="calc">${c.calc.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>` : ''}
      ${c.calc ? '' : i ? `<div class="chips" data-in="${c.set}" style="margin-bottom:12px">${t.sheet.filter(getSet(c.set).fn).slice(0, 8).map(x => chip(x.n, x.st === 'correct' ? 'c' : x.st === 'wrong' ? 'w' : '')).join('')}</div>`
        : `<div class="dlist" data-in="${c.set}" style="margin:0 0 12px">${t.sheet.filter(getSet(c.set).fn).slice(0, 5).map(x => `<div>${chip(x.n, 'w')}<span>${x.ch}</span><b>${mmss(x.t)}</b><span class="muted">${x.coh}% got it</span></div>`).join('')}</div>`}
      <div class="fix"><b>Next mock:</b> ${c.fix}</div>
      <div class="acts">${openBtn(c.set, `See the ${plural(t.sheet.filter(getSet(c.set).fn).length, 'question')}`)}<a href="${c.go}">${c.goL} →</a><button class="pinit" data-note="${c.fix.replace(/<[^>]+>/g, '')}" data-tip="Add to my notes" aria-label="Add to my notes">＋</button></div></article>`;
  const sw = st.worst[0], prev = D.tests[t.mock - 2], sq = pickOf(t).of('quick', st.s), bar = (l, v, c) => `<span>${l}</span><span class="bar"><span style="width:${Math.max(1, 100 * Math.max(0, v) / st.max)}%;background:${c}"></span></span><span class="v">${String(Math.round(v)).replace('-', '−')}</span>`;
  const week = !sw ? '' : { new: `Finish ${sw[0]} first.`, weak: `Learn the basics of ${sw[0]}, then 10 easy questions without a timer.` }[sw[1].spot] || `15 timed questions from ${sw[0]}, then redo the ones you got wrong.`;
  const study = `<article class="paper note study ${big ? 'top1 wide' : ''}"><div class="nh"><span class="nl"><span class="lbl ${big ? 'r' : ''}">${big ? 'Biggest loss' : 'Study first'}</span></span><span class="stake">−${Math.round(st.gap)}<small>vs ${st.vs}</small></span></div>
        <div class="sg"><div><h3>${st.s}: ${String(st.me.marks).replace('-', '−')} of ${st.max}${st.was != null && Math.abs(st.me.marks - st.was) >= 10 ? `, ${st.me.marks < st.was ? 'down' : 'up'} from ${st.was}` : ''}</h3>
        <p>${st.wrong} wrong${st.blank >= 5 ? ` and <b>${st.blank} blank</b>` : ''} here. ${((w, c) => !w ? '' : !c ? 'None of the wrong ones are concept gaps, they are habits (silly mistakes, rushing, changed answers, guesses).' : c === w ? (w === 1 ? 'The wrong one is a concept gap.' : `All ${w} wrong ones are concept gaps.`) : `<b>${c}</b> ${c === 1 ? 'is a concept gap' : 'are concept gaps'}, the other ${w - c === 1 ? 'one is a habit' : `${w - c} are habits`}.`)(st.wrong, st.concept)}${st.pend ? ` ${st.pend} ${st.pend === 1 ? 'is' : 'are'} from chapters you haven’t studied yet.` : ''}${big && sq.n >= 3 ? ` You solved ${sq.right} of its ${sq.n} quick ones.` : ''}${st.worst.length ? ' Start with:' : ''}</p>
        ${st.worst.length ? `<div class="chips">${st.worst.map(([c, v]) => `<button class="ch" style="border-color:var(--c-c0392b)" data-set="ch:${c}">${v.spot ? `<small>${{ new: 'not studied', weak: 'learn' }[v.spot] || 'practise'}</small> ` : ''}${c} <b>${v.r}/${v.n}</b></button>`).join('')}</div>` : ''}</div>
        ${big ? `<div><div class="cmp">${prev ? bar(`Mock ${prev.mock}`, prev.compare.you[st.s].marks, 'var(--c-b8b4ab)') : ''}${bar('This mock', st.me.marks, 'var(--c-c0392b)')}${bar(st.vs, st.me.marks + st.gap, 'var(--c-2e7a4b)')}</div>${week ? `<div class="fix"><b>This week:</b> ${week}</div>` : ''}</div>` : ''}</div>
        <div class="acts">${st.blank > st.wrong ? openBtn('sec:' + st.s + '~blank', `See the ${st.blank} blank`) : openBtn('sec:' + st.s + '~wrong', `See the ${st.wrong} wrong`)}<a href="#compare">Where the gap is →</a></div></article>`;
  $('#board').innerHTML = `<div class="bh"><p>${big ? `<b>${st.s}</b> cost you the most. ` : ''}${tot - sc <= 0 ? `Your habits are clean. What is missing is <b>${rc ? 'speed' : 'study'}</b>` : `<b>${tot - sc} marks</b> ${big ? 'across the paper ' : ''}were yours without studying anything new`}${crossed.length ? `. Enough for <b>${crossed.map(c => c.campus + ' ' + c.short).join(' and ')}</b>` : ''}.</p></div>
    ${big ? study : ''}
    <div class="paper roadp">${road(t)}<div class="small roadc">Your score, plus each fix below. Official BITSAT ${t.year} cutoffs, the year this paper is based on.</div>
      ${small.length ? `<div class="alsos">Smaller ones: ${small.map(s => `<button data-set="${s.set}"><b>+${s.marks}</b> ${s.title}</button>`).join('')}</div>` : ''}
      ${A.length ? `<details class="more"><summary>The logic behind each number</summary>${A.map((s, i) => `<p><b>${i + 1}. ${s.title} (+${s.marks}).</b> ${HOW[s.key](t.potential.steps.find(z => z.key === s.key))}${held(s.key)}</p>`).join('')}<p>No question is counted twice. Concept gaps are left out, because those need study. Estimates, not promises.</p></details>` : ''}</div>
    <div class="notes3">${rc ? `<article class="paper note reach" style="--g:var(--c-2a4b97)"><div class="nh"><span class="lbl b">Speed</span><span class="stake">${rc.n}<small>left blank</small></span></div>
      <h3>${rc.q} quick ones were still waiting</h3><p>At your <b>${pct(rc.a)}</b> they were worth about <b>${sg(rc.worth)}</b>, and the class needs only ${rc.need} min for all of them. You take ${mmss(rc.me)} a question${rc.me > rc.cl * 1.1 ? `, the class takes ${mmss(rc.cl)} on the same ones` : ''}.</p>
      <div class="chips" data-in="reach" style="margin-bottom:12px">${t.sheet.filter(getSet('reach').fn).slice(0, 12).map(x => chip(x.n, '')).join('')}</div>
      <div class="fix"><b>Next mock:</b> ${roundOne(t)}</div>
      <div class="acts">${openBtn('reach', `See the ${rc.q} questions`)}<a href="#pickCard">Easy ones first? →</a><button class="pinit" data-note="${roundOne(t)}" data-tip="Add to my notes" aria-label="Add to my notes">＋</button></div></article>` : ''}${A.slice(0, top3).map(card).join('')}</div>
    <div class="notes2 ${big ? 'one' : ''}">
      ${big ? '' : study}
      <article class="paper note keep"><div class="nh"><span class="lbl g">Keep doing</span></div>
        <ul>${K.map(([a, b, h]) => `<li><b>${a}</b><span>${b}</span><a href="${h}" aria-label="More about ${a}">→</a></li>`).join('') || '<li><b>Every mock you finish adds to your pattern</b><span>Strengths show up here once they repeat.</span></li>'}</ul></article>
    </div>
    ${planHTML(t)}`;
}

/* ═════ 3a. bonus: go or stay? Every word about the bonus on this page comes from t.call, which bonus_call.py decides ═════ */
const CODE = { skip: ['avoid', 'var(--c-c0392b)'], early: ['too early', 'var(--c-c9c2b3)'], unseen: ['new ones first', 'var(--c-a9aab0)'], redo: ['solve your guesses', 'var(--c-d98bb0)'], busy: ['stay', 'var(--c-2e7a4b)'], recheck: ['stay: rechecks pay', 'var(--c-86a33a)'], go: ['go', 'var(--c-2a4b97)'], late: ['too late', 'var(--c-d9822b)'] };
const hleft = m => { const v = 180 - m, h = Math.floor(v / 60), r = v % 60; return h ? `${h} h${r ? ` ${r} min` : ''}` : `${r} min`; };
const p100 = v => Math.round(v * 100), s1 = v => (v < 0 ? '−' : '+') + Math.abs(v).toFixed(1);
function callOf(t) {
  const C = t.call, a = C.at, g = C.go, b = t.bonus, R = C.rows, end = R[R.length - 1], at = cmin(a.min), left = 180 - a.min, bar = p100(C.bars.decent), top = p100(C.bars.strong);
  const lastTen = end[0] === 180 && end[7] - end[6] >= 1 ? ` The leak came after that: in the last 10 minutes you reopened ${plural(end[5], 'old answer')}, fixed ${end[6]} and broke ${end[7]}.` : '';
  const acc = `${p100(C.today)}% today${C.mocks > 1 ? `, ${p100(C.avg)}% on average` : ''}`, even = Math.abs(a.jump - C.stay) <= 3;
  const after = t.track.filter(v => v[0] >= a.min * 60 && v[4] <= 130), nNew = after.filter(v => v[2] === 'answer').length, nOld = after.filter(v => v[2] === 'recheck' || v[2] === 'change').length;
  const mist = Math.max(1, Math.ceil(a.jump / 4));
  const V = {
    missed: () => ['go', `You ran dry at ${at}. That was bonus time.`, `${a.seen >= 130 ? 'All 130' : `${a.seen} of 130`} seen, ${a.blanks ? `only <b>${a.blanks} blank</b>` : '<b>nothing blank</b>'}, and ${a.new ? `just <b>${plural(a.new, 'new answer')}</b>` : '<b>no new answers</b>'} in 10 minutes. Your accuracy (${acc}) was good enough. You stayed, reopened ${plural(nOld, 'old answer')}, solved ${nNew} new, and made <b>${sg(a.after)}</b>.`,
      `Seen all 130 and new answers dry up? Guess the last few and open the bonus, by ${cmin(C.latest)} at your speed.`],
    must_try: () => ['go', `${top}%+ and time in hand: go for the bonus`, `You had 110 questions seen by ${cmin(C.seen110)} and your accuracy is ${acc}. That is exactly who the bonus is for. Speed up on the last few new ones so all 12 still fit.`, `110 seen with 30 minutes left? Move faster, finish the unseen ones, then open the bonus by ${cmin(C.latest)}.`],
    close: () => ['meh', `Close call at ${at}: either was fine`, `Going was worth about ${sg(a.jump)}, staying made you ${sg(a.after)}. Too close to matter.`, `Finish your new questions by ${cmin(C.latest)} and the bonus becomes worth it.`],
    stay_paid: () => ['stay', 'Staying paid more', `You slowed down at ${at}, but the rest of your paper still gave ${sg(a.after)}. The bonus was worth about ${sg(a.jump)}.`, 'While your own paper pays more than the bonus, stay.'],
    stay_new: () => ['stay', 'Staying was right: you were still solving', `At ${at} you still had <b>${a.blanks} blank</b> and had solved <b>${a.new} new</b> in 10 minutes. ${even ? `The bonus was about even on points (${sg(a.jump)} against ${sg(C.stay)})` : `The bonus was worth ${sg(a.jump)} against ${sg(C.stay)}`}, but it meant ${plural(a.blanks, 'blind guess').replace('guesss', 'guesses')} and locking your first 130.${lastTen}`,
      'Still getting new answers? Stay with them. Use the last 15 minutes to recheck only what you answered fast or marked.'],
    stay_recheck: () => ['stay', 'Staying was right: your rechecks were paying', `You fixed <b>${t.recheck.late.fixed}</b> and broke ${t.recheck.late.broke} in ${t.recheck.late.minutes} minutes: <b class="green">${sg(t.recheck.late.net)}</b>. That beats what the bonus would have given in the same time.`, 'Keep rechecking while it fixes answers. Go when it stops.'],
    slow: () => ['avoid', 'Speed first, bonus later', `${C.seen110 ? `You reached 110 questions at ${cmin(C.seen110)}` : 'You did not reach 110 questions'}, so there was no room for the bonus. Questions you never opened pay the same +3.`, 'Aim to see 110 questions by 2:30. ' + lookRule(t)],
    redo: () => ['stay', 'Your own questions first, not the bonus', `You had <b>${C.redo.n} guesses</b> in by ${cmin(C.redo.by)} and ${hleft(C.redo.by)} left. They gave <b>${sg(C.redo.net)}</b>. Solving ${C.redo.solve} of them at your own accuracy was worth about <b>${sg(C.stay)}</b>.`, 'Never guess to finish early. Solve first, and guess only the last few, right before the bonus.'],
    skip: () => ['avoid', 'Skip the bonus for now', `Your accuracy is ${acc}. Below ${bar}%, all ${a.fits || 12} bonus questions together are worth only about <b>${sg(a.jump)}</b>. Fixing <b>${plural(mist, 'mistake')}</b> in your own paper is worth the same, and opening the bonus locks them.`, `Skip the bonus until you are above ${bar}%. Use the last 15 minutes to recheck fast and marked answers.`],
    right_go: () => ['go', 'You went at the right time', `${a.dry ? `By ${cmin(g ? g.min : a.min)} your own paper had ${a.new >= 5 ? 'slowed down' : 'dried up'}: ${plural(a.new, 'new answer')} in 10 minutes and ${a.old_net > 0 ? `${sg(a.old_net)} from rechecks` : 'nothing from rechecks'}.` : `By ${cmin(a.min)} ${a.blanks ? `only ${plural(a.blanks, 'question')} ${a.blanks === 1 ? 'was' : 'were'} blank` : 'nothing was blank'}, and at your accuracy there is no reason to wait.`} With ${acc}, ${plural(a.fits, 'bonus question')} still fitted. You got <b>${b.correct} of ${b.attempted}</b>.`,
      `Same again: finish the new ones, look once, then open the bonus by ${cmin(C.latest)}.`],
    lucky_go: () => ['meh', 'It paid, but you left a little early', `At ${at} you were still solving ${a.new} new every 10 minutes, with ${a.blanks} blank. The bonus went well (${sg(b.marks)}), but those blanks were real marks too.`, 'Take the bonus once new answers slow down, not before.'],
    wrong_go: () => a.code === 'skip' ? ['avoid', 'The bonus was not for this mock', `Your accuracy is ${acc}. Below ${bar}% the bonus is worth very little, and it locked answers you could still fix. It gave ${sg(b.marks)}.`, `Get above ${bar}% first, then think about the bonus.`]
      : ['meh', 'You left while your paper was still paying', `At ${at} you ${a.unseen > 3 ? `had ${a.unseen} questions never opened` : `were solving ${a.new} new every 10 minutes`} with ${a.blanks} blank. You guessed those and the bonus gave ${sg(b.marks)}.`, 'Finish the questions you can solve. The bonus comes after that.'],
  }[C.verdict]();
  const nav = { missed: [`go at ${at}`, 'bad'], must_try: ['try bonus', 'bad'], skip: ['skip bonus', ''], slow: ['speed up', 'bad'], redo: ['solve first', 'bad'], close: ['close call', ''], wrong_go: ['too early', 'bad'] }[C.verdict] || (b.unlocked ? [sg(b.marks), 'ok'] : ['right to stay', 'ok']);
  const grade = { right_go: ['went, right', 2], lucky_go: ['went early', 1], wrong_go: ['went, wrong', 0], missed: ['missed', 0], must_try: ['missed', 0], slow: ['too slow', 0], redo: ['gave up early', 0], close: ['close call', 1] }[C.verdict] || ['stayed, right', 2];
  return { tone: V[0], head: V[1], body: V[2], rule: V[3], nav, grade, left };
}
function renderCall() {
  const t = T(), C = t.call, a = C.at, v = callOf(t), b = t.bonus, L = t.recheck.late, bar = p100(C.bars.decent), top = p100(C.bars.strong), low = Math.min(C.today, C.avg), op = b.unlocked;
  const word = { go: ['GO', 'var(--c-2a4b97)'], stay: ['STAY', 'var(--c-2e7a4b)'], meh: ['CLOSE', 'var(--c-a86412)'], avoid: ['AVOID', 'var(--c-c0392b)'] }[v.tone];
  const row = (l, n, val, pill, c) => `<li><span class="ckl"><b>${l}</b><small>${n}</small></span><span class="ckv">${val}</span><span class="pill ${c}">${pill}</span></li>`;
  const accBar = (n, x) => `<span class="ab"><em>${n}</em><i><u style="width:${p100(x)}%;background:${x < C.bars.decent ? 'var(--c-c0392b)' : x < C.bars.strong ? 'var(--c-86a33a)' : 'var(--c-2e7a4b)'}"></u><s style="left:${bar}%"></s><s style="left:${top}%"></s></i><b>${p100(x)}%</b></span>`;
  const s110 = C.seen110, l110 = s110 && 180 - s110;
  const rows = [
    row('110 questions seen', s110 ? `${l110} min left. 30 or more is fast.` : 'Not reached in this mock.', s110 ? cmin(s110) : '–', !s110 ? 'not yet' : l110 >= C.bars.left ? 'fast enough' : 'too late', !s110 || l110 < C.bars.left ? 'bad' : 'good'),
    `<li class="acc"><span class="ckl"><b>Accuracy</b><small>${accBar('This mock', C.today)}${C.mocks > 1 ? accBar(`Average of ${C.mocks}`, C.avg) : ''}Quick guesses left out. Under ${bar}% avoid, ${top}%+ go.</small></span><span class="ckv"></span><span class="pill ${low < C.bars.decent ? 'bad' : low < C.bars.strong ? 'meh' : 'good'}">${low < C.bars.decent ? 'avoid' : low < C.bars.strong ? 'only when dry' : 'go for it'}</span></li>`,
    row('Speed', `All 12 need about ${C.need} min at your pace.`, `${C.sec_q}s a Q`, `${a.fits} of 12 fit`, a.fits >= 12 ? 'good' : a.fits >= C.bars.fit ? 'meh' : 'bad'),
    row('Has your paper dried up?', `New answers in the 10 min before ${cmin(a.min)}. Under ${C.dry_new} is dry.`, `${a.new} new`, a.dry ? 'dried up' : 'still paying', a.dry ? 'blue' : 'good'),
    row('Rechecks', L.n ? `${plural(L.n, 'old answer')} reopened in ${L.minutes} min: ${L.fixed} fixed, ${L.broke} broken.` : 'None in the last 45 min.', L.n ? sg(L.net) : '–', { paid: 'paying: stay', slow: 'helps a little', light: 'quick check', dry: 'no gain', hurt: 'losing marks' }[L.grade], { paid: 'good', slow: 'meh', light: 'good', dry: 'blue', hurt: 'bad' }[L.grade]),
  ];
  const mineA = solvedAcc(t), tierN = v => v < C.bars.decent ? 0 : v < C.bars.strong ? 1 : 2, moved = Math.abs(mineA - C.today) >= .005, t0 = tierN(low), t1 = tierN(Math.min(mineA, C.avg));
  const own = moved ? `<p class="small own"><b>With your own guess marks</b> this mock is ${pct(mineA)}, not ${pct(C.today)}. ${t0 === t1 ? 'The advice stays the same.' : t1 === 0 ? `That is under ${bar}%, so avoid the bonus for now.` : t1 > t0 ? 'That is a level higher, so aim for the bonus more freely.' : 'That is a level lower: go only when your paper has dried up.'}</p>` : '';
  const gu = gutOf(t), feelN = gu && gu.kind !== 'right' ? `<p class="small own g"><b>Don’t decide this by feel.</b> You read this paper at least ${Math.abs(gu.off)} marks too ${gu.kind === 'over' ? 'high' : 'low'}. Use the checks above.</p>` : '';
  const real = !op && C.go, skip = C.verdict === 'skip', goV = op ? b.strategy ?? b.marks : a.jump, stV = skip ? 4 * Math.max(1, Math.ceil(a.jump / 4)) : C.stay, goWins = !skip && goV > stV + 2, stWins = skip || stV > goV + 2;
  $('#callCard').innerHTML = `<div class="split2 call"><div>
      <div class="callh"><span class="stamp" style="--c:${word[1]}">${word[0]}</span><div><small>${op ? 'Did you open the bonus at the right time?' : 'Should you have opened the bonus?'} ${NEW}</small><h3>${v.head}</h3></div></div>
      <p class="lead">${v.body}</p>
      <p class="lockw"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10V7a5 5 0 0 1 10 0v3" fill="none" stroke="currentColor" stroke-width="2.4"/><rect x="4" y="10" width="16" height="11" rx="2.5" fill="currentColor"/></svg><span><b>Open the bonus and your 130 are locked.</b> You can't go back to any of them. ${op ? (nv => nv.length ? `You opened it at ${cmin(b.opened_min)} with ${list2(nv.slice(0, 2).map(qn))}${nv.length > 2 ? ` and ${nv.length - 2} more` : ''} still marked, never reopened.` : `You opened it at ${cmin(b.opened_min)} with nothing pending. That is how to do it.`)(t.marked.never) : 'Finish every recheck first.'}</span></p>
      ${C.verdict === 'slow' ? '' : `<div class="scale"><div class="${stWins ? 'win' : ''}"><span>${C.redo ? `Solving ${C.redo.solve} of your guesses` : skip ? `Fixing ${plural(stV / 4, 'mistake')} of your own` : real ? 'You stayed and made' : op ? 'Staying would have made' : 'Staying, at that pace'}</span><b>${real || skip ? '' : '≈ '}${sg(stV)}</b></div><i>vs</i>
        <div class="${goWins ? 'win' : ''}"><span>${op ? 'Going made you' : skip ? 'The whole bonus' : `Going at ${cmin(a.min)}`}</span><b>${op ? '' : '≈ '}${sg(goV)}</b></div></div>
      <p class="small" style="margin:8px 0 0">${op ? `Bonus ${sg(b.marks)}${t.rush ? `, guesses ${sg(t.rush.net)}` : ''}.` : `${plural(a.fits, 'bonus question')} × ${s1(C.each)} each at ${p100(C.p)}% accuracy. ${a.blanks ? `${plural(a.blanks, 'blank')} guessed: 0 on average, −${a.blanks} at worst.` : 'Nothing was blank, so no guessing needed.'}`}</p>`}
      <div class="fix" style="margin-top:12px"><b>Next mock:</b> ${v.rule} <button class="linkbtn" data-note="${v.rule}">Add to my notes</button></div>
    </div><div>
      <h4>What decides it</h4><ul class="checks">${rows.join('')}</ul>${(e => e && !op && e.kind === 'locked' ? `<p class="small own g"><b>${e.head}.</b> ${e.say}</p>` : '')(endOf(t))}${own}${feelN}
      <details class="more"><summary>The rule, in order</summary>
        <p><b>1. Accuracy under ${bar}%:</b> avoid. Your own mistakes are worth more. <b>2. Fewer than 110 seen, unopened questions left, or more than 10 quick guesses:</b> do those first, they pay the same +3.</p>
        <p><b>3. 110 seen with 30+ min left:</b> speed up and finish the new ones. <b>4. ${bar}–${top}%:</b> go once the last 10 minutes pay under half of what the bonus would. <b>5. ${top}%+:</b> always aim for it, at the latest while all 12 still fit.</p>
        <p><b>6. Rechecks that keep fixing answers:</b> stay, that is good work. The lower of today's and your average accuracy counts, minus 5 points because the bonus comes when you are tired. Estimates, not promises.</p></details>
    </div></div>${rel(['#simCard', 'Minute by minute'], ['#loopCard', 'Your rechecks'], b.blanks_left && ['blank', `The ${plural(b.blanks_left, 'blank')}`], ['#habits', 'Bonus calls across mocks'])}`;
}

/* ═════ 3b. the same decision for every minute, and for other accuracies ═════ */
function renderSim() {
  const t = T(), C = t.call, R = C.rows, op = t.bonus.unlocked, key = S.lane && C.lanes[S.lane] ? S.lane : 'you', lane = C.lanes[key], A = lane.rows, n = A.length, ph = small.matches;
  const W = ph ? 350 : 520, L = 30, Rr = W - 8, top = 16, bot = 122, x = m => L + (Rr - L) * (m - 120) / 60, m0 = R[0][0], mE = R[n - 1][0];
  const ws = A.map(r => r[3]), lo = Math.min(0, Math.floor(Math.min(...ws) / 5) * 5), hi = Math.max(10, Math.ceil(Math.max(...ws, lane.line) / 5) * 5), y = v => bot - (bot - top) * (v - lo) / (hi - lo), st = hi - lo > 30 ? 10 : 5;
  let g = ''; for (let v = lo; v <= hi; v += st) g += `<line x1="${L}" x2="${Rr}" y1="${y(v)}" y2="${y(v)}" stroke="${v ? 'var(--c-ece6d8)' : 'var(--c-cfc6b3)'}"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end" font-size="11" fill="var(--c-6d7079)">${v < 0 ? '−' + -v : v}</text>`;
  const runs = []; A.forEach((r, i) => { const z = runs[runs.length - 1]; if (z && z[0] === r[0]) z[2] = R[i][0]; else runs.push([r[0], R[i][0], R[i][0]]); });
  runs.forEach((r, i) => { const a = x(r[1]), e = x(i + 1 < runs.length ? runs[i + 1][1] : Math.min(180, r[2])), w = Math.max(3, e - a), [lb, c] = CODE[r[0]], s0 = lb.split(':')[0], s = r[0] === 'late' && w < 60 ? 'late' : s0, dark = r[0] === 'early' || r[0] === 'unseen';
    if (r[0] === 'go') g += `<rect x="${a}" y="${top}" width="${w}" height="${bot - top}" fill="var(--c-2a4b97)" opacity=".09"/>`;
    g += `<rect x="${a}" y="${bot + 8}" width="${Math.max(2, w - 2)}" height="20" rx="4" fill="${c}" data-tip="<b>${lb}</b><br>${cmin(r[1])} – ${cmin(r[2])}"/>${w > s.length * 6.4 + 8 ? `<text x="${a + w / 2 - 1}" y="${bot + 22}" text-anchor="middle" font-size="12" font-weight="600" fill="${dark ? 'var(--c-23262d)' : 'var(--c-fff)'}" pointer-events="none">${s}</text>` : ''}`; });
  if (op && mE < 180) g += `<rect x="${x(mE)}" y="${bot + 8}" width="${Rr - x(mE)}" height="20" rx="4" fill="var(--c-dfe5f3)"/><text x="${(x(mE) + Rr) / 2}" y="${bot + 22}" text-anchor="middle" font-size="12" fill="var(--c-2a4b97)">${ph ? 'bonus' : 'you were in the bonus'}</text>`;
  g += `<line x1="${L}" x2="${Rr}" y1="${y(lane.line)}" y2="${y(lane.line)}" stroke="var(--c-2a4b97)" stroke-width="1.6" stroke-dasharray="5 4"/>
    <path d="${A.map((r, i) => (i ? 'L' : 'M') + x(R[i][0]).toFixed(1) + ' ' + y(r[3]).toFixed(1)).join('')}" fill="none" stroke="var(--c-23262d)" stroke-width="2" stroke-linejoin="round"/><g id="simMark"></g>`;
  for (let m = 120; m <= 180; m += 15) g += `<text x="${x(m)}" y="${bot + 43}" text-anchor="${m === 180 ? 'end' : m === 120 ? 'start' : 'middle'}" font-size="11.5" fill="var(--c-5a5e67)">${m === 180 ? 'bell' : cmin(m)}</text>`;
  const gos = runs.filter(r => r[0] === 'go'), who = key === 'you' ? 'you' : `someone ${key}% accurate`, all12 = Math.round(12 * lane.each);
  const line = lane.tier === 'low' ? `<b>${key === 'you' ? 'For you' : `At ${key}%`}, avoid it at every minute.</b> All 12 together are worth about ${sg(all12)}. ${Math.ceil(all12 / 4)} fixed mistakes are worth that too.`
    : gos.length ? `<b>${key === 'you' ? 'Your' : `At ${key}%, the`} window: ${cmin(gos[0][1])} to ${cmin(gos[gos.length - 1][2])}.</b> ${lane.tier === 'strong' ? 'This accurate, always aim for the bonus.' : 'Before that, your own paper paid better.'}`
      : `<b>${key === 'you' ? 'No minute said go.' : `At ${key}%, still no go.`}</b> There were new ones left to open, or new answers were still coming.`;
  const start = S.simMock === t.mock && S.sim ? S.sim : C.at.min, cur = Math.max(m0, Math.min(mE, start));
  $('#simCard').innerHTML = `<h4>Best minute to open the bonus</h4>
    <p class="lead">Slide the time. The solid line is what your own paper paid in the last 10 minutes. Under the dashed line it has <b>dried up</b>.</p>
    <div class="what"><span>If your accuracy was</span>${Object.keys(C.lanes).map(k => `<button data-lane="${k}" aria-pressed="${k === key}">${k === 'you' ? `You ${p100(Math.min(C.today, C.avg))}%` : k + '%'}</button>`).join('')}</div>
    <svg class="simsvg" viewBox="0 0 ${W} 170" role="img" aria-label="For each minute from 2:00: whether ${who} should stay, go to the bonus or avoid it">${g}</svg>
    <input type="range" min="120" max="180" value="${cur}" id="simR" style="width:calc(${100 * (Rr - L) / W}% + 16px);margin-left:calc(${100 * L / W}% - 8px)" aria-label="Minute of the test">
    <div class="simout six" id="simO"></div><div class="whatif" id="simW"></div>
    <p class="lead" style="margin:10px 0 0">${line}</p>
    <div class="legend"><span><i style="background:var(--c-23262d);height:3px;vertical-align:3px"></i>marks per 10 min from your paper</span><span><i style="background:var(--c-2a4b97);height:3px;vertical-align:3px"></i>dry line: half of what the bonus pays (${lane.line})</span></div>
    ${rel(['#callCard', 'The verdict'], ['#loopCard', 'Your rechecks'], ['#timeline', 'Replay it'])}`;
  const upd = () => { let m = +$('#simR').value; if (m > mE) $('#simR').value = m = mE; const i = m - m0, r = R[i], q = A[i], [code, fit, jump, win] = q; S.sim = m; S.simMock = t.mock;
    const [, seen, unseen, blanks, nw, old, fix, broke] = r, net = 4 * (fix - broke);
    const why = { skip: `<b>Avoid.</b> At this accuracy a bonus question is worth about ${s1(lane.each)}. A fixed mistake is worth +4.`, early: `<b>Too early.</b> ${seen} of 130 seen. Open the rest first.`, unseen: `<b>New ones first.</b> ${unseen} questions never opened, and each pays the same +3.`,
      busy: `<b>Stay.</b> ${nw} new in 10 minutes${net ? `, rechecks ${sg(net)}` : ''}. Your paper still pays.${lane.tier === 'strong' ? ' Speed up, the bonus is next.' : ''}`, recheck: `<b>Stay.</b> Rechecks fixed ${fix} and broke ${broke} in 10 minutes. That is good work.`,
      go: `<b>Go.</b> ${q[4] ? `Only ${nw} new in 10 minutes${old ? `, rechecks ${sg(net)}` : ''}.` : 'Any later and all 12 will not fit.'} Guess the ${plural(blanks, 'blank')} and open the bonus.`,
      redo: `<b>Solve your guesses first.</b> ${C.redo ? `${C.redo.n} answers were` : 'Too many answers are'} quick guesses. Solving one pays as much as a bonus question, and nothing gets locked.`,
      late: fit ? `<b>Too late.</b> Only ${plural(fit, 'bonus question')} would fit. Use the time on your blanks and a short recheck.` : '<b>Too late</b> for even one bonus question.' }[code];
    $('#simMark').innerHTML = `<line x1="${x(m)}" x2="${x(m)}" y1="${top - 6}" y2="${bot + 30}" stroke="var(--c-23262d)" stroke-width="1.4"/><circle cx="${x(m)}" cy="${y(win)}" r="5.5" fill="${CODE[code][1]}" stroke="var(--c-fbf8f1)" stroke-width="2"/>`;
    $('#simO').innerHTML = [[cmin(m), 'on the clock'], [blanks, 'still blank'], [nw, 'new in 10 min'], [old ? sg(net) : '–', 'from rechecks'], [fit, 'bonus Qs fit'], [`≈ ${sg(jump)}`, 'bonus is worth']].map(([v, l]) => `<div><b>${v}</b><span>${l}</span></div>`).join('');
    $('#simW').innerHTML = why; $('#simW').style.borderLeft = `4px solid ${CODE[code][1]}`; };
  $('#simR').oninput = upd; $('#simCard').onclick = e => { const k = e.target.dataset.lane; if (k) { S.lane = k; renderSim(); } }; upd();
}

/* ═════ 3c. rechecks: judged by what they fixed, not by how many there were ═════ */
function renderLoop() {
  const t = T(), k = t.recheck, C = t.call, L = k.late, a = k.all45, ar = t.after_rush;
  const seq = t.track.filter(([s, d, , , q]) => s >= (k.on ? k.start_sec - 1 : 8100) && s < k.end_sec && q <= 130);
  const kind = { answer: ['var(--c-2e7a4b)', 'solved new'], rush: ['var(--c-d0467f)', 'quick guess'], change: ['var(--c-d9822b)', 'old answer changed'], recheck: ['var(--c-a9aab0)', 'old answer reopened'], skip: ['var(--c-e2dccf)', 'looked, moved on'] };
  const strip = `<div class="seqs" aria-label="Every question you opened, in order">${seq.map(([s, d, c, r, q]) => `<button class="sq" data-q="${q}" style="background:${kind[c][0]}" data-tip="<b>${qn(q)}</b> · ${kind[c][1]}${c === 'answer' || c === 'change' ? ', ' + { c: 'right', w: 'wrong', b: 'blank' }[r] : ''}<br>${hms(s)} for ${d}s"></button>`).join('')}</div>
    <div class="legend">${Object.values(kind).map(([c, l]) => `<span><i style="background:${c}"></i>${l}</span>`).join('')}<span class="muted">one square = one question opened, in order</span></div>`;
  const need = Math.max(1, Math.round(C.per10 / 4)), rule = `Rechecking is worth it while it fixes about <b>${plural(need, 'answer')} every 10 minutes</b>. That matches the bonus at your accuracy. Below that it is only a safety check.`;
  if (L.grade === 'light') {
    $('#loopCard').innerHTML = `<h4>Rechecks: a quick, healthy check</h4><p class="lead">In the last 45 min you solved <b>${a.new} new</b> and gave old answers only ${plural(L.n, 'quick look')} (${L.minutes.toFixed(1)} min).</p>${strip}<p class="small" style="margin:10px 0 0">${rule}</p>${last15HTML(t)}
      ${rel(['#callCard', 'The bonus decision'], ['#c-change', 'When changing pays'], ['#habits', 'Rechecks across mocks'])}`;
    return;
  }
  const at0 = C.rows.find(r => r[0] >= k.start_min) || C.rows[0], could = Math.min(Math.floor(L.minutes * 60 / C.sec_q), at0[3]), worth = Math.round(could * (4 * C.today - 1));
  const rate = [['Rechecking old', L.per10, 'var(--c-8f9198)'], ['Solving new', k.new_min ? 10 * k.new_marks / k.new_min : 0, 'var(--c-2e7a4b)'], ['Bonus, estimated', C.per10, 'var(--c-2a4b97)']], mx = Math.max(...rate.map(r => Math.abs(r[1])), 1);
  const lastRush = Math.max(0, ...t.track.filter(z => z[2] === 'rush').map(z => z[0])), newAfter = t.track.filter(v => v[2] === 'answer' && v[0] > lastRush && v[4] <= 130).length;
  const [head, pill, say] = { paid: ['Good rechecking: it paid', 'good', 'Worth staying for. Go to the bonus only when the fixes stop.'], slow: ['Rechecks helped, but slowly', 'meh', 'One checking pass is enough. Then new questions, or the bonus.'],
    dry: ['Going round old answers for no gain', 'meh', 'Rechecking is good until it stops fixing things. Here it had stopped.'], hurt: ['Rechecks cost you marks', 'bad', 'Change an answer only when you can point to the mistake.'] }[L.grade];
  $('#loopCard').innerHTML = `<div class="split2"><div><h4>${head} <span class="pill ${pill}">${sg(L.net)}</span></h4>
    <p class="lead">${k.on ? `From <b>${cmin(k.start_min)}</b> to the bell` : 'In the last 45 min'} you reopened old answers <b>${plural(L.n, 'time')}</b> in ${L.minutes} min: <b>${L.fixed} fixed</b>, <b>${L.broke} broken</b>${L.still ? `, ${L.still} changed but still wrong` : ''}. In the same stretch you solved <b>${k.new_answers} new</b>${k.guesses_inside ? ` and guessed ${k.guesses_inside}` : ''}.</p>${strip}
    <div class="verdict ${L.grade === 'paid' ? 'green' : 'red'}">${say}</div></div>
    <div><div class="small" style="margin-bottom:6px">Marks for every 10 minutes spent</div>
    <div class="cmp">${rate.map(([n, v, c]) => `<span>${n}</span><span class="bar"><span style="width:${v < 0 ? 0 : Math.max(2, 100 * v / mx)}%;background:${c}"></span></span><span class="v ${v < 0 ? 'red' : ''}">${v < 0 ? '−' : ''}${Math.abs(v).toFixed(0)}</span>`).join('')}</div>
    <div class="whatif">${rule}${L.grade !== 'paid' && could >= 1 ? `<br><br>Those ${L.minutes} minutes were enough for <b>${plural(could, 'new question')}</b>, about <b class="green">${sg(worth)}</b> at your accuracy.${ar && ar.revisits >= 8 && ar.blanks ? ` After the guesses at ${t.rush.start.slice(0, 4)} you made ${ar.revisits} rechecks, solved ${newAfter} new and left ${ar.blanks} blank.` : ''}` : ''}</div>
    ${rel(['loop', `${L.qs} reopened`].slice(0, k.on ? 2 : 0).length && ['loop', `${L.qs} reopened`], k.changes && ['loopchg', `${k.changes} changed`], ['#callCard', 'The bonus decision'], ['#c-change', 'When changing pays'], ['#c-conf', 'Fought twice'])}</div></div>${last15HTML(t)}`;
}

/* ═════ 4a. two rounds: quick ones first, the longer calculation ones on the way back ═════ */
const sum = (a, f) => a.reduce((n, x) => n + f(x), 0);
const r2Of = t => { const R = t.rounds; return { left: sum(R, r => r.left), back: sum(R, r => r.back), right: sum(R, r => r.back_right), marks: sum(R, r => r.back_marks), min: sum(R, r => r.back_min), heavy: sum(R, r => r.heavy), lost: sum(R, r => r.lost_qs.length) }; };
function renderRounds() {
  const t = T(), R = t.rounds, z = r2Of(t), p1 = 10 * sum(R, r => r.one_marks) / sum(R, r => r.one_min), p2 = z.min ? 10 * z.marks / z.min : 0;
  const head = z.lost > z.back ? [`One round, not two: ${z.lost} of the ${z.left} you left ended as a guess or a blank`, 'bad'] : z.back >= 6 && z.marks > 0 ? [`Your second round worked`, 'good', sg(z.marks)] : z.back >= 3 && z.marks <= 0 ? ['You came back, but it gave nothing', 'meh', sg(z.marks)] : ['You solved almost everything in one go', 'meh'];
  const P = { worked: ['worked', 'good'], little: ['small gain', 'meh'], nogain: ['no gain', 'bad'], unfinished: ['not finished', 'bad'], fought: ['fought too long', 'meh'], one: ['one go', 'n'] };
  const rows = R.map(r => { const w = r.back - r.back_right, g1 = r.n - r.one - r.left, c = [[r.one, 'var(--c-b9d5c1)', 'solved on the first look'], [r.back_right, 'var(--c-2e7a4b)', 'round 2, right'], [w, 'var(--c-c0392b)', 'round 2, wrong'], [r.guessed + g1, 'var(--c-d0467f)', g1 && r.guessed ? 'guessed, now or later' : g1 ? 'guessed on the first look' : 'left, then guessed'], [r.blank, 'var(--c-85888f)', 'left, blank at the bell']].filter(a => a[0]);
    const txt = [r.back ? `Back for ${r.back}: <b>${r.back_right} right, ${sg(r.back_marks)}</b> in ${r.back_min < 1 ? 'under a minute' : Math.round(r.back_min) + ' min'}` : '', g1 ? `${g1} guessed on the first look` : '', r.guessed ? `${r.guessed} guessed` : '', r.blank ? `${r.blank} blank` : ''].filter(Boolean).join(' · ') || 'Nothing left for later';
    return `<button class="rrow" ${r.left ? `data-set="left:${r.sec}"` : 'disabled'}><b>${short(r.sec)}</b><span class="stackbar">${c.map(([n, col, l]) => `<span style="flex:${n};background:${col}${col === 'var(--c-b9d5c1)' ? ';color:var(--on-pale)' : ''}" data-tip="<b>${n}</b> ${l}">${n}</span>`).join('')}</span><span class="rt">${txt}</span><span class="pill ${P[r.grade][1]}">${P[r.grade][0]}</span></button>`; }).join('');
  const lateN = sum(R, r => r.late.length), lateMin = sum(R, r => r.late_min), lateR = sum(R, r => r.late_right), lateQ = R.flatMap(r => r.late).map(n => t.sheet[n - 1]).sort((a, b) => b.h[0][1] - a.h[0][1]);
  const lost = R.filter(r => r.lost_qs.length >= 3).sort((a, b) => b.lost_qs.length - a.lost_qs.length)[0];
  const stuck = sum(R, r => r.stuck.length), over = sum(R, r => r.stuck_over);
  const tips = [lateN >= 3 && lateMin >= 8 && `<li><b>Let go sooner.</b> Of the ${z.left} you left, ${z.left - lateN} went within half your usual time. The other <b>${lateN} held you for ${Math.round(lateMin)} min</b> first, and ${lateR ? `${lateR} came right in the end` : 'none came right'}. Longest: ${lateQ.slice(0, 3).map(x => chip(x.n, x.st === 'correct' ? 'c' : x.st === 'wrong' ? 'w' : '')).join(' ')}</li>`,
    lost && `<li><b>Go back for real.</b> ${plural(lost.lost_qs.length, lost.sec + ' question')} you left ended as ${lost.blank && lost.guessed ? 'guesses or blanks' : lost.blank ? 'blanks' : 'guesses'}. Keep 10 minutes for them.</li>`,
    stuck >= 3 && `<li><b>${stuck} became long fights on the first look</b>, ${over.toFixed(1)} min past the limit. Those belong in round 2.</li>`,
    z.back >= 3 && z.min >= 3 && `<li><b>Quick ones first is right.</b> Round 1 paid ${Math.round(p1)} marks every 10 minutes, round 2 paid ${Math.round(p2)}.</li>`].filter(Boolean).slice(0, 3);
  const rule = `Quick ones first. Looks long, or no method by half your usual time (${byPace(t, 'look')})? Leave it and come back at the end of that subject. Already solving? Carry on, up to your limit (${byPace(t, 'stop')}).`;
  $('#roundCard').innerHTML = `<h4>Did your second round work? ${NEW}</h4>
    <p class="lead bigl" style="margin:4px 0 6px">${head[0]} ${head[2] ? `<span class="pill ${head[1]}">${head[2]}</span>` : ''}</p>
    <p class="lead">You left <b>${z.left}</b> on the first look and came back to answer <b>${z.back}</b> of them properly${z.back ? `: ${z.right} right in ${Math.round(z.min)} min` : ''}.${z.back >= 3 ? ` ${z.heavy} of those were long or hard ones, which is what round 2 is for.` : ''}</p>
    ${(p => p && p.p !== 'best' ? `<p class="small own g">You said “${p.name.toLowerCase()}”. ${p.na ? 'This is what your clicks did.' : p.ok ? 'Your clicks agree.' : p.half ? 'Your clicks agree, partly.' : 'Your clicks don’t show it.'}</p>` : '')(planOf(t))}
    <div class="rrows">${rows}</div>
    <div class="legend">${[['var(--c-b9d5c1)', 'first look'], ['var(--c-2e7a4b)', 'round 2, right'], ['var(--c-c0392b)', 'round 2, wrong'], ['var(--c-d0467f)', 'guessed'], ['var(--c-85888f)', 'left blank']].map(([c, l]) => `<span><i style="background:${c}"></i>${l}</span>`).join('')}</div>
    ${tips.length ? `<ul class="tips">${tips.join('')}</ul>` : ''}
    <div class="fix" style="margin-top:14px"><b>Next mock:</b> ${rule} <button class="linkbtn" data-note="${rule}">Add to my notes</button></div>
    ${rel(['#pickCard', 'Quick, long or hard?'], z.back && ['r2', `The ${z.back} from round 2`], z.lost && ['r2lost', `${z.lost} guessed or blank`], ['#c-calc', 'Long calculations'], ['#c-conf', 'Fought twice'], ['#routeCard', 'Your subject order'])}`;
}
function confHTML(t) {
  const c = t.confusion, say = z => { const x = t.sheet[z.q - 1], p = z.path.join(' → '); return `<div>${chip(z.q, x.st === 'correct' ? 'c' : x.st === 'wrong' ? 'w' : '')}<span>${z.kind !== 'flip' ? `${mmss(z.fight[0])}, then <b>${mmss(z.fight[1])}</b> more` : `switched <b>${p}</b>`}</span><span class="muted">${{ correct: 'right', wrong: 'wrong' }[x.st] || 'blank'}</span></div>`; };
  return `<h4>Went back and forth ${NEW}</h4>${c.n ? `<p class="lead">Coming back to check is fine. ${c.n === 1 ? 'This one is' : `These <b>${c.n}</b> are`} different: ${[c.again && `a second full fight (${c.again})`, c.flip && `going back and forth between options (${c.flip})`].filter(Boolean).join(' or ')}.</p>
     <div class="dlist conf" data-in="conf">${c.qs.slice(0, 5).map(say).join('')}</div>
     <div class="whatif"><b>${Math.round(c.minutes)} min</b> went here, ${c.right} of ${c.n} right.${c.extra >= 1 ? ` The second fights alone took <b>${Math.round(c.extra)} min</b>.` : ''} ${c.again ? 'Still stuck a minute after coming back? Pick your best option and move.' : 'Switch only when you find the mistake.'}</div>`
    : '<p class="lead">None this time. When you came back to a question, you decided quickly.</p>'}
     <details class="more"><summary>When does it count?</summary><p>You gave it a real try, came back for another 0.75× the class average or more, and it ran past your limit. Or you changed the option 2 or more times. A short check never counts.</p></details>
     ${rel(c.n > 1 && ['conf', `All ${c.n}`], ['#c-over', 'Long fights'], ['#loopCard', 'Good and bad rechecks'])}`;
}
function last15HTML(t) {
  const L = t.last15; if (!L) return ''; const a = L.doubt ? L.doubt_wrong / L.doubt : 0, b = L.rest ? L.rest_wrong / L.rest : 0;
  return `<div class="l15"><h4>The last 15 minutes <span class="pill ${L.total > 0 ? 'good' : L.total < 0 ? 'bad' : 'meh'}">${sg(L.total)}</span></h4>
    <p class="lead">${t.call.verdict === 'missed' ? 'Here the bonus was worth more. But if you stay, rechecking is the right use of this time.' : 'Not going for the bonus? Then rechecking here is a good plan.'} You got <b class="${L.net < 0 ? 'red' : L.net > 0 ? 'green' : ''}">${sg(L.net)}</b> from ${plural(L.n, 'recheck')} (${L.fixed} fixed, ${L.broke} broken), ${sg(L.new_net)} from new ones${L.guess ? ` and ${sg(L.guess_net)} from guesses` : ''}.${L.n >= 5 ? ` <b>${L.was_right} of ${L.n}</b> were already right when you reopened them.` : ''}</p>
    ${L.doubt >= 5 && a > b + .05 ? `<div class="whatif"><b>Recheck these first:</b> answers you gave very fast or marked for review. <b>${pct(a)}</b> of them were wrong, against ${pct(b)} of the rest. You reopened ${L.doubt_opened} of ${L.doubt}. <button class="linkbtn" data-set="sig">See the ${L.doubt_qs.length} you didn't</button></div>` : ''}</div>`;
}

/* ═════ 4b. the route: which subject, when, how long ═════ */
function renderRoute() {
  const t = T(), R = t.route.stops, seen = {}, pay = t.speed.slice().sort((a, b) => b.per_min - a.per_min), first = R[0].sec;
  const html = R.map(r => { if (r.tiny) return `<div class="stopx hop"><b>${r.hops} quick hops</b><span>${r.min < 1 ? Math.round(r.min * 60) + 's' : Math.round(r.min) + ' min'}, ${r.ans} answered</span><small>${clock(r.at)}</small><em>${r.subs.slice(0, 14).map(s => `<i style="background:${SEC[s] || 'var(--c-2a4b97)'}" data-tip="${s}"></i>`).join('')}</em></div>`;
    seen[r.sec] = (seen[r.sec] || 0) + 1; const a = r.ans ? r.right / r.ans : null;
    return `<div class="stopx" style="--c:${SEC[r.sec] || 'var(--c-2a4b97)'};flex:0 0 ${Math.round(Math.min(230, 112 + r.min * 1.9))}px"><b>${r.sec === 'Logical Reasoning' ? 'LR' : r.sec}${seen[r.sec] > 1 ? ` <u>back, ${seen[r.sec] === 2 ? '2nd' : seen[r.sec] === 3 ? '3rd' : seen[r.sec] + 'th'} time</u>` : ''}</b><span><strong>${r.min < 1 ? Math.round(r.min * 60) + 's' : Math.round(r.min) + ' min'}</strong> · ${r.ans} answered</span><small>${clock(r.at)}${r.ans ? ` · ${r.right} right` : ''}</small></div>`; }).join('<span class="lnk"></span>');
  const fp = pay.find(s => s.section === first), rank = pay.indexOf(fp) + 1, sameStart = D.tests.slice(0, S.mock).map(x => [x.mock, x.route.stops[0].sec, x.phases[0]]);
  const starts = {}; sameStart.forEach(([m, s, p]) => (starts[s] = starts[s] || []).push(p)); const sk = Object.keys(starts);
  const avg = a => Math.round(a.reduce((x, p) => x + p.correct, 0) / a.length);
  const le = t.late_easy, leSec = [...new Set(le.map(e => short(e.section)))].join(' and '), leR = le.filter(e => e.status === 'correct').length;
  const tips = [
    rank >= 4 ? `<li><b>Wrong opener.</b> You began with ${first} (${fp.per_min.toFixed(1)} marks a minute). <b>${pay[0].section}</b> pays ${pay[0].per_min.toFixed(1)} and <b>${pay[1].section}</b> ${pay[1].per_min.toFixed(1)}.</li>` : `<li><b>Good opener.</b> ${first} pays ${fp.per_min.toFixed(1)} marks a minute, your ${['', 'best', '2nd best', '3rd best'][rank]} rate in this mock.</li>`,
    sk.length > 1 ? `<li><b>Your start, by opener:</b> ${sk.map(s => `${s} first gave ${avg(starts[s])} right in 30 min${starts[s].length > 1 ? ` (average of ${starts[s].length})` : ''}`).join('; ')}.</li>` : '',
    le.length ? `<li><b>${plural(le.length, 'easy question')} waited past 2:00</b> (all ${leSec}). ${leR === le.length ? 'You got them all. Meet them earlier next time, so a long fight can’t cost you one.' : `${le.length - leR} of them went wrong.`} <button class="linkbtn" data-set="late">see them</button></li>` : '',
    `<li><b>${t.route.switches} subject switches.</b> ${t.route.switches > 24 ? 'Most came at the end, hopping between old answers.' : 'A clean route.'}</li>`].join('');
  $('#routeCard').innerHTML = `<h4>Your subject order ${NEW}</h4><p class="lead">Every subject stop in order, wider where you stayed longer. Drag sideways.</p>
    <div class="routex" tabindex="0" aria-label="Subject route">${html}</div><ul class="tips">${tips}</ul>${rel(['#c-speed', 'Which subject pays fastest'], ['#timeline', 'Minute by minute'], ['late', 'Easy ones met late'])}`;
}

/* ═════ 5. time ═════ */
function renderTime() {
  const t = T(), o = t.overtime, rp = t.ripple, c = t.calc, n = t.noncalc;
  const bars = rows => `<div class="cmp">${rows.map(([l, v, col]) => `<span>${l}</span><span class="bar"><span style="width:${Math.round(100 * (v || 0))}%;background:${col}"></span></span><span class="v">${pct(v)}</span>`).join('')}</div>`;
  const usual = rp.expected ?? rp.base_acc, drop0 = rp.next_acc != null ? rp.next_acc - usual : 0, got = Math.round((rp.next_acc || 0) * rp.n_ans), was = Math.round(usual * rp.n_ans), drop = Math.abs(got - was) >= 2 ? drop0 : 0;
  const sp = t.speed.slice().sort((a, b) => b.per_min - a.per_min), spMax = Math.max(...sp.map(s => s.per_min), .1);
  const Qk = Object.keys(QUAL).filter(k => t.quality[k]), qTot = Qk.reduce((a, k) => a + t.quality[k].n, 0);
  const vt = t.vs_topper, vMax = Math.max(...vt.map(v => Math.max(v.you, v.cls, v.s300, v.topper))) * 1.06;
  const ots = t.sheet.filter(x => x.otr).sort((a, b) => b.t / b.lim - a.t / a.lim), oMark = ots.filter(x => x.mk).length;
  const faster = vt.filter(v => v.you <= v.cls), gap300 = vt.slice().sort((a, b) => (b.you - b.s300) - (a.you - a.s300))[0];
  const cards = [
    ['c-over', '2 r2', `<h4>Questions that ate your time</h4><div class="big">${o.n} <small>${o.minutes} min</small></div>
     <p class="lead" style="margin-top:6px">${pct(o.acc)} right, net ${sg(o.marks)}. The last <b>${o.freed_min} min</b> of that was past the limit.</p>
     <div class="otrules"><button data-set="ot:you">over 2× your subject average, and slower than the class <b>${o.by_you + o.by_both}</b></button><button data-set="ot:class">over 1.75× the class time for that question <b>${o.by_class + o.by_both}</b></button></div>
     <div class="otlist"><div class="oth"><span></span><span>you</span><span>your subject</span><span>class</span></div>${ots.slice(0, 14).map(x => { const w = otWhy(x, t); return `<div>${chip(x.n, x.st === 'correct' ? 'c' : x.st === 'wrong' ? 'w' : '')}<span class="tm">${mmss(x.t)}</span><span class="${w.byYou ? 'pill bad' : 'ok'}" data-tip="${short(x.sec)} average ${mmss(w.avg)}. It counts past 2×, if you were also slower than the class.">${w.you.toFixed(Math.abs(w.you - 2) < .05 ? 2 : 1)}× <i>your </i>${short(x.sec)}</span><span class="${w.byCls ? 'pill bad' : 'ok'}" data-tip="Class average on this one ${mmss(x.cls)}. The limit is 1.75×.">${w.cls.toFixed(1)}× class</span></div>`; }).join('')}</div>
     <p class="small" style="margin:7px 0 0"><span class="pill bad">red</span> is the reason it counts.${ots.length > 14 ? ` <button class="linkbtn" data-set="over">${ots.length - 14} more</button>` : ''}</p>
     <div class="whatif"><b>Worth it?</b> Past the limit you made <b>${o.pace_extra.toFixed(1)}</b> marks a minute. On questions you didn't fight: <b>${o.pace_normal.toFixed(1)}</b>.${o.dead.length ? ` ${o.dead.map(qn).join(', ')} took ${o.dead_min} min and stayed blank.` : ''}</div>
     ${(f => { const n = ots.filter(x => x.nys).length; return (f && f.f === 'stuck' ? `<p class="small own g">You said you got stuck on long questions. ${f.verdict}</p>` : '') + (n ? `<p class="small own g"><b>${n}</b> of these ${n === 1 ? 'is' : 'are'} from chapters you haven’t studied yet. <button class="linkbtn" data-set="nys~over">See ${n === 1 ? 'it' : 'them'}</button></p>` : ''); })(feelOf(t))}
     <details class="more"><summary>When is it a long fight?</summary><p>When <b>either</b> is true: more than <b>2×</b> your own average for that subject in this mock <b>and</b> slower than the class on that question (even by a second), or more than <b>1.75×</b> the class average for that exact question. A question that is long for everyone does not count. Both: ${o.by_both}, only yours: ${o.by_you}, only class: ${o.by_class}. The allotted time is not used.</p><table class="cmpt clockt"><thead><tr><th>Your own clock</th><th>Your average</th><th>No method? Leave by</th><th>Solving? Stop at</th></tr></thead><tbody>${SUBJ.map(s => `<tr><td>${s}</td><td>${mmss(t.paces[s].own)}</td><td>${at5(t.paces[s].look)}</td><td>${at5(t.paces[s].stop)}</td></tr>`).join('')}</tbody></table><p>Leave = half your average, if you still don’t see how to solve it. Stop = the overtime limit for that subject.</p></details>
     ${rel(['over', `All ${o.n}`], t.confusion.again && ['#c-conf', `${t.confusion.again} fought twice`], oMark >= 2 && ['over~mark', `${oMark} you'd marked for review`], ['#c-ripple', 'What came next'])}`],
    ['c-ripple', 2, `<h4>What a long fight does to your next 2</h4>
     <p class="lead">${rp.n_ans < 8 ? 'Too few to judge this time.' : drop <= -.08 ? `You got <b>${got} of ${rp.n_ans}</b> right here. About ${was} was normal for you on these. The long fight may have followed you into them.` : drop >= .05 ? `You bounced back: <b>${got} of ${rp.n_ans}</b> right, when about ${was} was normal for you.` : `<b>${got} of ${rp.n_ans}</b> right, about normal for you on these.`}${t.mock > 1 ? (L => { const n = sum(L, z => z.ripple.n_ans), g = sum(L, z => Math.round((z.ripple.next_acc || 0) * z.ripple.n_ans)), e = Math.round(sum(L, z => (z.ripple.expected ?? z.ripple.base_acc) * z.ripple.n_ans)); return n >= 12 ? ` Over ${L.length} mocks: <b>${g} of ${n}</b>, when about ${e} was normal.` : ''; })(D.tests.slice(0, t.mock)) : ''}</p>
     ${bars([['Expected', usual, 'var(--c-8f9198)'], ['You got', rp.next_acc, drop <= -.08 ? 'var(--c-c0392b)' : 'var(--c-2e7a4b)']])}
     ${t.panic.length ? `<div class="sub">Panic moves: easy ones lost right after</div>
     <div class="panic">${t.panic.slice(0, 3).map(p => `<div>${chip(p.after)} took <b>${mmss(p.after_sec)}</b> → ${chip(p.q, p.final === 'correct' ? 'c' : 'w')} ${p.kind === 'skipped' ? `skipped after ${p.glance_sec}s${p.final === 'correct' ? ', got it later' : ''}` : `rushed in ${p.glance_sec}s, wrong`}<br><span class="muted">${p.chapter} · ${p.cohort}% of the class got it</span></div>`).join('')}</div>
     <div class="verdict red" style="font-size:16.5px">Breathe for 5 seconds before the next one.</div>` : `<p class="small" style="margin-top:12px">No panic moves: you didn't skip or rush an easy one after a long fight.</p>`}
     <details class="more"><summary>How we judge this</summary><p>${rp.triggers} long fights, ${rp.n_ans} answers in the next two. Expected = your usual first-try accuracy (${pct(rp.base_acc)}), adjusted for how hard the class found those questions. You skipped ${pct(rp.next_skip)} of them against ${pct(rp.base_skip)} normally.</p></details>
     ${rel(['over', 'The long fights'], t.panic.length && ['panic', 'The ones you lost'])}`],
    ['c-speed', 2, `<h4>Which subject pays you fastest</h4>
     <div class="cmp" style="grid-template-columns:52px 1fr 36px">${sp.map(s => `<span>${short(s.section)}</span><span class="bar"><span style="width:${Math.max(2, 100 * Math.max(0, s.per_min) / spMax)}%;background:${SEC[s.section]}"></span></span><span class="v">${s.per_min.toFixed(1)}</span>`).join('')}</div>
     <p class="lead" style="margin-top:10px">${t.order.split(' > ')[0] === sp[sp.length - 1].section ? `You opened with your <b>slowest</b> earner. Bank ${short(sp[0].section)} and ${short(sp[1].section)} first.` : `Bank <b>${short(sp[0].section)}</b> and <b>${short(sp[1].section)}</b> early: they pay the most for your time.`}</p>
     ${t.first_look_min ? `<p class="firstlook"><b>Saw all 130 by ${clock(t.first_look_min * 60)}</b>${t.first_look_min > 120 ? '. Aim for 2:00, so no easy one waits.' : ''}</p>` : ''}
     <details class="more"><summary>Where the 3 hours went</summary><p>${t.time_split.map(s => `${short(s.section)} ${Math.round(s.minutes)} min`).join(' · ')}${t.dead_min ? ` · <b>${Math.round(t.dead_min)} min</b> on questions left blank` : ''}.${t.used_min < 178 ? ` You submitted at ${clock(t.used_min * 60)}, ${180 - t.used_min} min early.` : ''}</p></details>
     ${rel(['#routeCard', 'Your subject order'])}`],
    ['c-pace', 4, `<h4>Your speed vs toppers</h4>
     <p class="lead">Faster than the class average in <b>${faster.length} of ${vt.length}</b> subjects.${gap300.you > gap300.s300 + 5 ? ` Biggest gap to the 300+ scorers: <b>${gap300.section}</b>, ${mmss(gap300.you)} vs ${mmss(gap300.s300)} a question.` : ' You are already at the 300+ pace everywhere.'}</p>
     <div class="sttab"><div class="h"><span>Subject</span><span>You</span><span>Class</span><span>300+</span><span>Topper</span><span></span></div>
     ${vt.map(v => { const X = s => (3 + 94 * s / vMax).toFixed(1) + '%', dot = (s, c, r = 5) => `<circle cx="${X(s)}" cy="11" r="${r}" fill="${c}" stroke="var(--c-fbf8f1)" stroke-width="1.5"/>`;
       return `<div class="r"><span>${short(v.section)}</span><b class="${v.you > v.cls ? 'red' : ''}">${mmss(v.you)}</b><span>${mmss(v.cls)}</span><span>${mmss(v.s300)}</span><span>${mmss(v.topper)}</span>
        <svg data-tip="<b>${v.section}</b> · ${v.n} questions you opened<br>You ${mmss(v.you)} · class ${mmss(v.cls)} · 300+ ${mmss(v.s300)} · topper ${mmss(v.topper)}"><line x1="${X(Math.min(v.you, v.topper))}" x2="${X(Math.max(v.you, v.cls))}" y1="11" y2="11" stroke="var(--c-e2dacb)" stroke-width="3"/>
        ${dot(v.cls, 'var(--c-9a968c)')}${dot(v.s300, 'var(--c-2e7a4b)')}${dot(v.topper, 'var(--c-2a4b97)')}${dot(v.you, 'var(--c-c0392b)', 6)}</svg></div>`; }).join('')}</div>
     <div class="legend"><span><i style="background:var(--c-c0392b);border-radius:50%"></i>you</span><span><i style="background:var(--c-9a968c);border-radius:50%"></i>class average</span><span><i style="background:var(--c-2e7a4b);border-radius:50%"></i>300+ scorers</span><span><i style="background:var(--c-2a4b97);border-radius:50%"></i>topper</span><span class="muted">Averages over the questions you opened. Class, 300+ and topper times are dummy.</span></div>${doit(paceSave(t))}`],
    ['c-calc', 2, `<h4>Long calculations</h4>
     <p class="lead">${c.acc != null && n.acc != null && c.acc < n.acc - .08 ? `Calculations cost you: <b>${pct(c.acc)}</b> right vs ${pct(n.acc)} on the rest.` : `Calculations are holding up: ${pct(c.acc)} vs ${pct(n.acc)} on the rest.`}</p>
     ${bars([['Calc-heavy', c.acc, 'var(--c-d9822b)'], ['Others', n.acc, 'var(--c-8f9198)']])}
     <p class="small" style="margin:10px 0 0">${c.n} calc-heavy questions · ${mmss(c.avg_sec)} each${calcDo(t).cls ? `, the class takes ${mmss(calcDo(t).cls)}` : ''}</p>${doit(calcDo(t).txt)}${rel(['#roundCard', 'Leave them for round 2'], ['calc~wrong', 'Long calculations, wrong'], ['calc~over', 'Long calculations that ate time'])}`],
    ['c-quality', 4, `<h4>How good were your attempts?</h4><p class="lead"><b>${pct(t.quality.perfect ? t.quality.perfect.n / qTot : 0)}</b> of your 130 were perfect attempts: right, on time. Tap a tile to see those questions.</p>
     <div class="qbar">${Qk.map(k => `<span style="flex:${t.quality[k].n};background:${QUAL[k][1]}" data-tip="<b>${QUAL[k][0]}: ${t.quality[k].n}</b><br>${QUAL[k][2]}"></span>`).join('')}</div>
     <div class="qtiles">${Qk.map(k => `<button class="qtile" data-set="ql:${k}" style="border-color:${QUAL[k][1]}"><b>${t.quality[k].n}</b><span>${QUAL[k][0]}</span><em>${sg(t.quality[k].marks)} · ${Math.round(t.quality[k].minutes)} min</em></button>`).join('')}</div>${(R => R.length ? `<p class="small" style="margin:8px 0 0">Each question sits in one tile. ${sum(R, r => r[1])} more long fights are under ${R.map(r => `${r[0]} (${r[1]})`).join(', ')}.</p>` : '')(Qk.filter(k => k !== 'overtime').map(k => [QUAL[k][0], ots.filter(x => x.ql === k).length]).filter(r => r[1]))}${doit(qualDo(t))}`],
  ];
  $('#timeCards').innerHTML = cards.map(([id, sp, h]) => `<article class="paper card s${sp}" id="${id}">${h}</article>`).join('');
}

/* ═════ 6. mistakes, second thoughts, review marks ═════ */
function renderMistakes() {
  const t = T(), M = Object.entries(t.mistakes).sort((a, b) => b[1].length - a[1].length), mx = Math.max(...M.map(m => m[1].length), 1);
  const easyGift = t.easy.wrong.length, total = M.reduce((a, m) => a + m[1].length, 0);
  const pend = (t.mistakes.unstudied || []).length, conf = t.sheet.filter(x => x.why).length;
  const fixable = ['silly', 'misread', 'rushed', 'changed_correct_to_wrong', 'guess'].reduce((a, k) => a + (t.mistakes[k] || []).length, 0);
  const DF = t.difficulty, dmx = Math.max(...Object.values(DF).map(d => d.n)), hard = DF.Hard, he = hard.acc != null ? 4 * hard.acc - 1 : 0;
  const ce = t.sheet.filter(getSet('class').fn).map(x => ({ q: x.n, cohort: x.coh, chapter: x.ch, section: x.sec, status: x.st })).sort((a, b) => b.cohort - a.cohort), ch = t.changing, m = t.marked;
  const two = [['While still solving', ch.during, 'chgd'], ['On coming back later', ch.back, 'chgb']];
  $('#mistakeCards').innerHTML = `
   <article class="paper card s2" id="c-mist"><h4>Types of mistakes</h4><p class="lead"><b>${fixable} of ${total}</b> wrong answers were habits (silly mistakes, rushing, changed answers, guesses), not concepts. ${pend ? `<b>${pend}</b> ${pend === 1 ? 'is' : 'are'} from chapters you haven’t studied yet. ` : ''}${conf ? `You told us the reason for ${conf}. ` : ''}${(f => f && f.f === 'slip' ? `You said silly mistakes hurt you the most. ${f.verdict} ` : '')(feelOf(t))}Tap a row.</p>
     ${M.map(([k, qs]) => `<div class="mrow" role="button" tabindex="0" data-set="mt:${k}" data-tip="${(MIST[k] || [k, ''])[1]}"><span>${(MIST[k] || [k])[0]}</span><span class="bar"><span style="width:${100 * qs.length / mx}%"></span></span><span class="n">${qs.length}</span><span class="l">−${qs.length * 4}</span></div>`).join('')}
     ${M.length && M[0][1].length ? doit(kindDo(t, ...M[0])) : ''}
     <details class="more"><summary>How we decide</summary><p>Silly = an easy question wrong. Too fast = under half the class time for that question, and under three-quarters of your own subject average. Long fight = past your limit, still wrong. Changed = your first answer was right. Everything else wrong at a normal pace is a concept gap. Your own word always wins: open a question to change its reason. Each wrong answer costs 4 (the 3 you missed + 1 negative).</p></details></article>
   <article class="paper card s2" id="c-diff"><h4>Easy vs medium vs hard</h4><p class="lead">${easyGift ? `<b>${plural(easyGift, 'easy one')}</b> wrong (−${t.easy.lost}). ` : 'No easy one lost. '}Hard: each attempt was worth <b>${he >= .05 ? '+' : he <= -.05 ? '−' : ''}${Math.abs(he).toFixed(1)}</b> marks. ${he >= .6 ? 'Worth trying, after the easy and medium ones.' : he >= .05 ? 'Barely above zero: leave more of them for last.' : he > -.05 ? 'They gave you nothing: leave most of them for last.' : 'They cost you marks: leave them till everything else is done.'}</p>
     <div class="dm">${['Easy', 'Medium', 'Hard'].map(d => { const x = DF[d]; const seg = (v, c, l) => v ? `<span style="flex:${v};background:${c}" data-tip="${d}: ${v} ${l}">${v}</span>` : '';
       return `<button class="linkbtn" data-set="d:${d[0]}">${d}</button><span class="stackbar" style="width:${100 * x.n / dmx}%">${seg(x.correct, 'var(--c-2e7a4b)', 'right')}${seg(x.wrong, 'var(--c-c0392b)', 'wrong')}${seg(x.blank, 'var(--c-85888f)', 'blank')}</span><span class="v" style="font-family:var(--num);font-weight:600;text-align:right">${pct(x.acc)}</span>`; }).join('')}</div>
     <div class="legend"><span><i style="background:var(--c-2e7a4b)"></i>right</span><span><i style="background:var(--c-c0392b)"></i>wrong</span><span><i style="background:var(--c-85888f)"></i>blank</span></div>
     <details class="more"><summary>When is a guess worth it?</summary><p>+3 and −1 means you break even at 25% sure. Blind guess: 0. One option ruled out: +0.3. Two ruled out: +1. So rule out options first, and use blind guesses only to open the bonus.</p></details>
     ${(d => d && d.d !== 'mark' ? `<p class="small own g">With two options left you ${{ pick: 'pick one', leave: 'leave it blank', fight: 'keep solving' }[d.d]}. ${d.fix}</p>` : '')(doubtOf(t))}
     ${rel(['easy', 'Easy ones missed'], ['late', 'Easy ones met late'])}</article>
   <article class="paper card s2" id="c-class"><h4>The class got these. You didn't.</h4><p class="lead"><b>${ce.length}</b> ${ce.length === 1 ? 'question' : 'questions'} that 70%+ of the class got right. The cheapest marks on the paper.</p>
     <div style="display:flex;flex-direction:column;gap:6px">${ce.slice(0, 5).map(c => `<div style="display:flex;gap:10px;align-items:center;font-size:13px">${chip(c.q, c.status === 'wrong' ? 'w' : '')}<span style="flex:1">${c.chapter}</span><span class="pill meh">${c.cohort}%</span></div>`).join('')}</div>
     ${ce.length ? doit(`Solve ${ce.length === 1 ? 'it' : ce.length > 12 ? 'the first 12' : `these ${ce.length}`} again today. Most of the class can, so can you.`) : ''}
     ${rel(['class', `All ${ce.length}`], ['#c-mist', 'Why they went wrong'])}</article>
   <article class="paper card s3" id="c-change"><h4>Should you change answers? ${NEW}</h4>
     <p class="lead">${ch.back.net < 0 ? `Yes while solving, no on a second visit. Coming back later <b class="red">lost</b> you marks.` : ch.back.n && ch.during.net > ch.back.net ? `Changing while you're still solving works for you. Coming back later added ${ch.back.net ? sg(ch.back.net) : 'nothing'}.` : `${plural(ch.during.fixed + ch.back.fixed, 'answer')} fixed, ${ch.during.broke + ch.back.broke} broken: changing gave you nothing this time.`}</p>
     <div class="chgt">${two.map(([l, c, s]) => `<button data-set="${s}" ${c.n ? '' : 'disabled'}><span>${l}</span><span class="dots">${'<i style="background:var(--c-2e7a4b)"></i>'.repeat(c.fixed)}${'<i style="background:var(--c-c0392b)"></i>'.repeat(c.broke)}${'<i style="background:var(--c-b8b4ab)"></i>'.repeat(c.still)}</span><b class="${c.net < 0 ? 'red' : c.net > 0 ? 'green' : ''}">${sg(c.net)}</b></button>`).join('')}</div>
     <div class="legend"><span><i style="background:var(--c-2e7a4b)"></i>wrong → right</span><span><i style="background:var(--c-c0392b)"></i>right → wrong</span><span><i style="background:var(--c-b8b4ab)"></i>wrong → wrong</span></div>
     ${doit(changeDo(ch))}
     ${rel(['mt:changed_correct_to_wrong', 'Right → wrong'], ['#loopCard', 'Late rechecks'], ['#c-conf', 'Kept switching'])}</article>
   <article class="paper card s3" id="c-conf">${confHTML(t)}</article>
   <article class="paper card s3" id="c-guess">${guessCard(t)}</article>
   <article class="paper card s3" id="c-marked"><h4>Marked for review: were you right to doubt? ${NEW}</h4>
     <p class="lead">You marked <b>${m.n}</b>. ${m.acc != null && m.other_acc - m.acc >= .08 ? `Your doubt means something: <b>${pct(m.acc)}</b> right on marked ones, ${pct(m.other_acc)} on the rest.` : `Marked ones did about as well as the rest (${pct(m.acc)} vs ${pct(m.other_acc)}), so trust yourself more.`}</p>
     <div class="stackbar" style="margin-bottom:6px">${[[m.right, 'var(--c-2e7a4b)', 'right'], [m.wrong, 'var(--c-c0392b)', 'wrong'], [m.blank, 'var(--c-85888f)', 'left blank']].filter(a => a[0]).map(([v, c, l]) => `<span style="flex:${v};background:${c}" data-tip="${v} ${l}">${v}</span>`).join('')}</div>
     <div class="legend"><span><i style="background:var(--c-2e7a4b)"></i>right</span><span><i style="background:var(--c-c0392b)"></i>wrong</span><span><i style="background:var(--c-85888f)"></i>blank</span></div>
     <p class="lead" style="margin:10px 0 0">${m.never.length ? `<b>${m.never.length}</b> you marked and never reopened. A mark only helps if you come back.` : 'You came back to every one of them.'}</p>
     ${(d => d && d.d === 'mark' ? `<p class="small own g">You said you mark a question when two options are left. ${d.ok ? 'Your clicks agree.' : d.half ? 'Your clicks agree, partly.' : 'Your clicks don’t show it.'}</p>` : '')(doubtOf(t))}${m.n ? doit(markDo(m)) : ''}
     ${rel(['mark', `All ${m.n}`], m.never.length && ['never', `${m.never.length} never reopened`], ['mark~over', 'Marked, and took too long'])}</article>`;
}

/* ═════ 7. you vs the ones ahead ═════ */
const BAND = { class: 'Class average', t25: 'Top 25%', goal: 'Next target', s300: '300+ scorers' };
const cname = code => (c => c ? `${c.campus} ${c.short}` : '')(cut(code));
function goalLine(t) {
  const g = t.compare.goal.target, sc = t.score.total, need = g.score - sc, o = g.opens && cut(g.opens), fixable = t.potential.total - sc, take = []; let run = 0;
  for (const s of t.potential.steps) { if (run >= need) break; run += s.marks; take.push(s); }
  return `<div class="goalb"><span class="gs"><small>Next target</small><b>${g.score}</b></span><div><p><b>${g.why === 'cutoff' ? `2 cutoffs above today: ${cname(g.two_code)}, on ${t.year} cutoffs` : `Your ${sc} + 20`}</b>${g.why === 'cutoff' && need > 60 ? `. First step on the way: <b>${g.plus}</b>` : ''}${o && !(g.why === 'cutoff' && g.opens === g.two_code) ? `. It clears <b>${cname(g.opens)}</b> (${o.cutoff})` : ''}.</p>
    <p>${run >= need ? `You already had these ${need} marks: ${take.map(s => `<button class="linkbtn" data-set="${s.key === 'bonus' ? 'blank' : s.key === 'burst' ? 'burst' : 'st:' + s.key}">${STEP[s.key][0].toLowerCase()} (+${s.marks})</button>`).join(' and ')}.` : fixable > 0 ? `Your fixable marks cover <a href="#must">${fixable} of the ${need}</a>. The rest is ${studyOf(t).s}.` : `These ${need} come from study, not habits. Start with ${studyOf(t).s}.`}</p></div></div>`;
}
function renderCompare() {
  const t = T(), C = t.compare, b = S.band = C[S.band] && BAND[S.band] ? S.band : 'goal', G = C[b], Y = C.you, tot = c => c.All.marks + c.bonus, nameOf = k => k === 'goal' ? `${C.goal.target.score} scorers` : BAND[k], order = Object.keys(BAND).sort((p, q) => tot(C[p]) - tot(C[q]));
  const rows = [...SUBJ.map(s => [s, G[s].marks - Y[s].marks, 'sec:' + s]), ['Bonus', G.bonus - Y.bonus, null]], all = tot(G) - tot(Y);
  const mx = Math.max(...rows.map(r => Math.abs(r[1])), 5), behind = rows.filter(r => r[1] > 0).sort((a, c) => c[1] - a[1]), ahead = rows.filter(r => r[1] < 0).sort((a, c) => a[1] - c[1]);
  const lead = all <= 0 ? `You are <b>${Math.round(-all)} marks ahead</b> of this group.${behind[0] && behind[0][1] >= 8 ? ` ${behind[0][0]} is the one place they beat you (${Math.round(behind[0][1])}).` : ''}`
    : `<b>${Math.round(all)} marks</b> between you and them. You lose ${Math.round(behind[0][1])} in <b>${behind[0][0]}</b>${behind[1] && behind[1][1] >= 8 ? ` and ${Math.round(behind[1][1])} in <b>${behind[1][0]}</b>` : ''}${ahead[0] && ahead[0][1] <= -5 ? `, and win ${Math.round(-ahead[0][1])} back in ${ahead[0][0] === 'Bonus' ? 'the bonus' : ahead[0][0]}` : ''}.`;
  const M = [['Score', tot(Y), tot(G), v => Math.round(v), 1], ['Accuracy', Y.All.acc, G.All.acc, pct, 1], ['Wrong answers', Y.All.wrong, G.All.wrong, v => Math.round(v), -1], ['Easy: accuracy', Y.Easy.acc, G.Easy.acc, pct, 1], ['Medium: accuracy', Y.Medium.acc, G.Medium.acc, pct, 1], ['Hard: accuracy', Y.Hard.acc, G.Hard.acc, pct, 1], ['Time per question', Y.All.sec, G.All.sec, mmss, -1]];
  const dg = ['Easy', 'Medium', 'Hard'].map(d => [d, G[d].marks - Y[d].marks]).sort((a, c) => c[1] - a[1])[0];
  $('#gapCard').innerHTML = `<div class="tlhead"><p class="lead bigl" style="margin:0">${lead}</p><div class="seg" role="group" aria-label="Compare with">${order.map(k => `<button data-band="${k}" aria-pressed="${k === b}">${k === 'goal' ? `Next target: ${C.goal.target.score}` : BAND[k]}</button>`).join('')}</div></div>${b === 'goal' ? goalLine(t) : ''}
    <div class="split2" style="margin-top:14px"><div><div class="sub">Marks, subject by subject</div>
      <div class="gap">${rows.map(([s, g, k]) => `<${k ? 'button' : 'div'} class="gr" ${k ? `data-set="${k}~wrong"` : ''} data-tip="<b>${s}</b><br>You ${s === 'Bonus' ? Y.bonus : Math.round(Y[s].marks)} · ${nameOf(b)} ${Math.round(s === 'Bonus' ? G.bonus : G[s].marks)}"><span>${short(s)}</span><span class="ax"><i class="${g > 0 ? 'b' : 'a'}" style="width:${50 * Math.abs(g) / mx}%"></i></span><b>${Math.abs(g) < .5 ? '±0' : g > 0 ? '−' + Math.round(g) : '+' + Math.round(-g)}</b></${k ? 'button' : 'div'}>`).join('')}</div>
      <div class="legend"><span><i style="background:var(--c-c0392b)"></i>they are ahead</span><span><i style="background:var(--c-2e7a4b)"></i>you are ahead</span></div></div>
    <div><div class="sub">What they do differently</div><table class="cmpt"><thead><tr><th></th><th>You</th><th>${nameOf(b)}</th></tr></thead><tbody>
      ${M.map(([l, y, g, f, d]) => { const w = d * (y - g) < -(Math.abs(g) * .04); return `<tr><td>${l}</td><td class="${w ? 'red' : 'green'}"><b>${f(y)}</b></td><td>${f(g)}</td></tr>`; }).join('')}</tbody></table>
      ${dg[1] > 3 ? `<p class="lead" style="margin:10px 0 0">Most of their lead is in <b>${dg[0].toLowerCase()}</b> questions (${Math.round(dg[1])} marks)${dg[0] === 'Hard' ? '' : ', not the hard ones'}.</p>` : ''}</div></div>
    ${rel(['#c-pace', 'Their time per question'], ['#heat', 'Chapters to revise'], behind[0] && behind[0][0] !== 'Bonus' && [`sec:${behind[0][0]}~wrong`, `Your wrong ones in ${short(behind[0][0])}`])}
    <p class="small" style="margin:8px 0 0">Group figures are dummy, fitted to this mock's class average and spread.</p>`;
  $('#gapCard .seg').onclick = e => { const k = e.target.dataset.band; if (k) { S.band = k; store.set('band2', k); renderCompare(); } };
}

/* ═════ 8. sections, types, formats, chapters ═════ */
function chapterRows(all = S.chAll) {      // no = left blank or guessed: you did not really try it
  const T_ = all ? D.tests.slice(0, S.mock) : [T()], by = {};
  T_.forEach(t => t.sheet.filter(isMain).forEach(x => { const c = by[x.ch] = by[x.ch] || { ch: x.ch, sec: x.sec, sub: x.sub, n: 0, r: 0, w: 0, b: 0, no: 0, sr: 0, sw: 0 }; c.n++; x.st === 'correct' ? c.r++ : x.st === 'wrong' ? c.w++ : c.b++; !isAns(x) || x.gx ? c.no++ : x.st === 'correct' ? c.sr++ : c.sw++; }));
  return Object.values(by).map(c => ({ ...c, acc: c.r + c.w ? c.r / (c.r + c.w) : null, lost: 4 * c.w + 3 * c.b }));
}
function renderZones() {
  const t = T(), scoreable = new Set(['English', 'Logical Reasoning', 'Inorganic (IOC)']);
  const nm = { 'Inorganic (IOC)': 'IOC<small>Inorganic chem</small>', 'Organic (OC)': 'OC<small>Organic chem</small>', 'Physical (PC)': 'PC<small>Physical chem</small>' };
  const sLost = t.zones.filter(z => scoreable.has(z.name)).reduce((a, z) => a + z.lost, 0);
  $('#zones').innerHTML = `<h4>Accuracy by subject</h4><p class="lead">The scoreable three <span class="scoreable">✎</span> (English, LR, IOC) still held <b>${sLost} marks</b>. Tap a row for its questions.</p>
    <div class="zones">${t.zones.map(z => `<button class="zone" data-set="sub:${z.name}"><span class="nm">${(nm[z.name] || z.name).replace(/(<small|$)/, (scoreable.has(z.name) ? '<span class="scoreable">✎</span>' : '') + '$1')}</span>
      <span class="track" data-tip="<b>${z.name}</b><br>${z.correct} right · ${z.wrong} wrong · ${z.blank} blank<br>${z.marks} of ${3 * z.n} marks · ${Math.round(z.minutes)} min"><span style="width:${Math.round(100 * (z.acc || 0))}%;background:${accCol(z.acc)}"></span></span>
      <span class="acc">${pct(z.acc)}</span><span class="lost">${z.lost ? `−${z.lost} lost` : 'nothing lost'}</span></button>`).join('')}</div>${doit(zoneDo(t, scoreable))}${rel(['#compare', 'Against the ones ahead'], ['#subjT', 'Subjects across mocks'])}`;
  const asked = S.typ !== 'fmt', F = t.formats.slice().sort((a, b) => a.acc - b.acc), weak = F.filter(f => f.n >= 6 && f.s300 - f.acc >= .2)[0];
  $('#types').innerHTML = `<div class="tlhead" style="align-items:flex-start"><h4>Question types</h4><div class="seg" role="group" aria-label="Group by"><button data-typ="ty" aria-pressed="${asked}">What it asked</button><button data-typ="fmt" aria-pressed="${!asked}">How it asked ${NEW}</button></div></div>
    ${asked ? `<p class="lead">Weakest kinds first, from this mock. ${typeStuck(t)}</p><div class="types">${t.qtypes.slice().sort((a, b) => a.acc - b.acc).slice(0, 8).map(q => `<button class="type" data-set="ty:${q.type}"><span class="s">${short(q.section)}</span><span class="t">${q.type}</span>
      <span class="f">${q.correct}/${q.n}</span><span class="pill ${q.acc >= .8 ? 'good' : q.acc < .5 ? 'bad' : 'meh'}" style="min-width:46px;text-align:center">${pct(q.acc)}</span></button>`).join('')}</div>`
    : `<p class="lead">${weak ? `<b>${weak.fmt}</b> is where the format itself trips you: ${pct(weak.acc)} against ${pct(weak.s300)} for 300+ scorers.` : 'No format trips you up badly. The chapter matters more than how it is asked.'}</p>
      <div class="types"><div class="type hd"><span class="t"></span><span class="f">right</span><span class="f w">you</span><span class="f w">300+</span></div>${F.map(q => `<button class="type" data-set="fmt:${q.fmt}"><span class="t">${q.fmt}</span><span class="f">${q.correct}/${q.n}</span><span class="pill w ${q.acc >= .8 ? 'good' : q.acc < .5 ? 'bad' : 'meh'}">${pct(q.acc)}</span><span class="f w">${pct(q.s300)}</span></button>`).join('')}</div>`}`;
  $('#types .seg').onclick = e => { const b = e.target.closest('[data-typ]'); if (b) { S.typ = b.dataset.typ; renderZones(); } };
  const C = chapterRows(), by = {}; C.forEach(c => (by[c.sec] = by[c.sec] || []).push(c));
  $('#heat').innerHTML = `<div class="tlhead"><h4>What to learn, what to practise ${NEW}</h4>${S.mock > 1 ? `<div class="seg" role="group" aria-label="Which mocks"><button data-chall="" aria-pressed="${!S.chAll}">This mock</button><button data-chall="1" aria-pressed="${!!S.chAll}">Mocks 1–${S.mock}</button></div>` : ''}</div>
    ${spotsHTML(S.chAll)}
    <div class="sub" style="margin-top:18px">Every chapter</div>
    <p class="lead">Weakest first in each subject. Tap a chapter for its questions.</p>
    <div class="heat">${SUBJ.filter(s => by[s]).map(s => `<div class="row"><span>${s}</span><div class="chips">${by[s].sort((a, b) => (a.acc ?? -1) - (b.acc ?? -1)).map(c =>
      `<button class="ch" data-set="ch:${c.ch}" style="border-color:${accCol(c.acc)};background:color-mix(in srgb,${accCol(c.acc)} 12.157%,transparent)" data-tip="<b>${c.ch}</b> (${c.sub})<br>${c.r} right · ${c.w} wrong · ${c.b} blank of ${c.n} asked${c.no > c.b ? `<br>${c.no - c.b} of them guessed` : ''}">${{ prac: '<i class="al">▲</i>', weak: '<i class="al o">○</i>', new: '<i class="al nw">◆</i>' }[spotOf(c)] || ''}${c.ch} <b>${pct(c.acc)}</b></button>`).join('')}</div></div>`).join('')}</div>
    <div class="key">${[['var(--c-c0392b)', 'under 50%'], ['var(--c-d9822b)', '50–65%'], ['var(--c-86a33a)', '65–80%'], ['var(--c-2e7a4b)', '80%+']].map(([c, l]) => `<span><i style="background:${c}"></i>${l}</span>`).join('')}<span><b class="al">▲</b> practice spot</span><span><b class="al o">○</b> weak spot</span>${t.nys.size ? '<span><b class="al nw">◆</b> not studied yet</span>' : ''}</div>`;
  const sg_ = $('#heat .seg'); if (sg_) sg_.onclick = e => { const v = e.target.dataset.chall; if (v != null) { S.chAll = !!v; renderZones(); } };
}

/* ═════ 10b. are the habits getting fixed? + subject table ═════ */
function renderHabits() {
  const Ts = D.tests, n = (t, k) => (t.mistakes[k] || []).length;
  const H = [['Bonus call', t => callOf(t).grade[0], t => callOf(t).grade[1], 1, '#callCard'], ['Right in the first 30 min', t => t.phases[0].correct, null, 1, '#phaseCard'], ['Saw all 130 by', t => clock(t.first_look_min * 60), t => t.first_look_min, -1, '#c-speed'],
    ['Silly mistakes', t => n(t, 'silly'), null, -1, '#c-mist'], ['Rushed answers', t => n(t, 'rushed'), null, -1, '#c-mist'], ['Right answers changed', t => n(t, 'changed_correct_to_wrong'), null, -1, '#c-change'],
    ['Second round gave', t => sg(r2Of(t).marks), t => r2Of(t).marks, 1, '#roundCard'], ['Long ones that pulled you in', t => t.sheet.filter(trap).length, null, -1, '#pickCard'], ['Long fights', t => t.overtime.n, null, -1, '#c-over'], ['Went back and forth', t => t.confusion.n, null, -1, '#c-conf'], ['Late rechecks gave', t => `${sg(t.recheck.late.net)} <small>from ${t.recheck.late.n}</small>`, t => t.recheck.late.net, 1, '#loopCard'], ['Blanks at the bell', t => t.score.blank, null, -1, '#bonusCard']];
  const val = (h, t) => (h[2] || h[1])(t), cur = T(), p = prevT();
  const better = p ? H.filter(h => h[3] * (val(h, cur) - val(h, p)) > 0) : [], worse = p ? H.filter(h => h[3] * (val(h, cur) - val(h, p)) < 0) : [];
  $('#habits').innerHTML = `<h4>Are your habits improving? ${NEW}</h4><p class="lead">${p ? `Since Mock ${p.mock}: <b class="green">${better.length} better</b>, <b class="red">${worse.length} worse</b>, ${H.length - better.length - worse.length} the same.` : 'Your first mock sets the starting line.'}</p>
    <div class="scrollx"><table class="hab"><thead><tr><th></th>${Ts.map(t => `<th class="${t.mock === S.mock ? 'on' : ''}">Mock ${t.mock}</th>`).join('')}</tr></thead><tbody>
    ${H.map(h => `<tr><td><a href="${h[4]}">${h[0]}</a></td>${Ts.map((t, i) => { const d = i ? h[3] * (val(h, t) - val(h, Ts[i - 1])) : 0; return `<td class="${t.mock === S.mock ? 'on' : ''}">${h[1](t)}${i ? d > 0 ? ' <i class="green" aria-label="better">▲</i>' : d < 0 ? ' <i class="red" aria-label="worse">▼</i>' : ' <i class="muted" aria-label="same">=</i>' : ''}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div>
    <p class="small" style="margin:8px 0 0">▲ better than the mock before · ▼ worse. Tap a habit to see its insight.</p>`;
  $('#subjT').innerHTML = `<h4>Marks by subject ${NEW}</h4><p class="lead">Marks in each subject. The bar is how much of the subject you took.</p>
    <div class="scrollx"><table class="hab subj"><thead><tr><th></th>${Ts.map(t => `<th class="${t.mock === S.mock ? 'on' : ''}">Mock ${t.mock}</th>`).join('')}</tr></thead><tbody>
    ${SUBJ.map(s => `<tr><td>${s}</td>${Ts.map(t => { const x = t.subjects.find(z => z.section === s); return `<td class="${t.mock === S.mock ? 'on' : ''}" data-tip="<b>${s}, Mock ${t.mock}</b><br>${x.right} right · ${x.wrong} wrong · ${x.blank} blank<br>ahead of ${Math.min(99, x.pct)}% of the class"><b>${x.marks}</b><small>/${x.max}</small><span class="mb"><i style="width:${Math.max(0, 100 * x.marks / x.max)}%;background:${SEC[s]}"></i></span></td>`; }).join('')}</tr>`).join('')}
    <tr class="tot"><td>Bonus</td>${Ts.map(t => `<td class="${t.mock === S.mock ? 'on' : ''}"><b>${t.score.bonus}</b>${t.bonus.unlocked ? '' : '<small> locked</small>'}</td>`).join('')}</tr><tr class="tot"><td>Total</td>${Ts.map(t => `<td class="${t.mock === S.mock ? 'on' : ''}"><b>${t.score.total}</b></td>`).join('')}</tr></tbody></table></div>`;
}
/* ═════ the drawer: any insight's questions, without losing your place ═════ */
let back = null;
function openSet(key, n) {
  const t = T(), st = getSet(key, t), qs = t.sheet.filter(st.fn); if (!qs.length) { toast('No questions in this one.'); return; }
  if (!S.dr) back = document.activeElement;
  S.dr = { key, n: n && qs.some(x => x.n === n) ? n : (qs.find(missed) || qs[0]).n }; renderDrawer();
  $('#drawer').classList.add('on'); $('#scrim').classList.add('on'); $('#drawer').setAttribute('aria-hidden', 'false'); $('#drawer .x').focus({ preventScroll: true });
}
function closeDrawer() { if (!S.dr) return; S.dr = null; $('#drawer').classList.remove('on'); $('#scrim').classList.remove('on'); $('#drawer').setAttribute('aria-hidden', 'true'); if (back && back.focus) back.focus({ preventScroll: true }); back = null; }
function renderDrawer() {
  const t = T(), { key, n } = S.dr, st = getSet(key, t), qs = t.sheet.filter(st.fn), x = qs.find(z => z.n === n) || qs[0], i = qs.indexOf(x), ov = st.plain ? [] : overlaps(key, qs), rq = qs.filter(z => rtMiss(z) || rtOpen0(z));
  const r = qs.filter(z => z.st === 'correct').length, w = qs.filter(z => z.st === 'wrong').length, mins = qs.reduce((a, z) => a + z.t, 0) / 60;
  const other = st.chapter ? D.tests.filter(z => z.mock !== t.mock).map(z => { const q = z.sheet.filter(y => isMain(y) && y.ch === st.chapter); return q.length ? `Mock ${z.mock}: ${q.filter(y => y.st === 'correct').length} of ${q.length}` : null; }).filter(Boolean) : [];
  $('#drawer').innerHTML = `<div class="dh"><div><h3>${st.title}</h3>${st.plain ? '' : `<div class="small">${plural(qs.length, 'question')} · <b class="green">${r} right</b> · <b class="red">${w} wrong</b>${qs.length - r - w ? ` · ${qs.length - r - w} blank` : ''} · ${Math.round(mins)} min</div>`}</div><button class="x" data-close aria-label="Close">✕</button></div>
    ${st.why ? `<p class="lead" style="margin:0 0 8px">${st.why}</p>` : ''}${other.length ? `<p class="small" style="margin:0 0 8px">Same chapter in ${other.join(' · ')}</p>` : ''}
    ${ov.length ? `<div class="ov"><span>Of these</span>${ov.map(([k, c, l]) => `<button data-set="${key}~${k}"><b>${c}</b> ${l[0].toLowerCase() + l.slice(1)}</button>`).join('')}</div>` : ''}
    ${qs.length > 1 ? `<div class="dq" data-in="${key}">${qs.map(z => `<button class="q ${z.st === 'correct' ? 'c' : z.st === 'wrong' ? 'w' : ''} ${z === x ? 'cur' : ''}" data-q="${z.n}">${qn(z.n)}</button>`).join('')}</div>` : ''}
    <div class="dj">${rtLine(t, x.n)}${journeyHTML(x, key)}</div>
    <div class="df">${qs.length > 1 ? `<button data-step="-1" ${i ? '' : 'disabled'}>← Previous</button><span class="small">${i + 1} of ${qs.length}</span><button data-step="1" ${i < qs.length - 1 ? '' : 'disabled'}>Next →</button>` : ''}${rq.length ? `<button class="rtb" data-rt="these" data-k="${key}">${rq.length === 1 ? 'Try it again' : `Retest ${rq.length === qs.length ? 'these' : 'the'} ${rq.length}${rq.length === qs.length ? '' : ' you missed'}`}</button>` : ''}<a href="${st.go}" data-close>${st.go === '#answers' ? 'Answer sheet' : 'Go to the insight'}</a></div>`;
  const c = $('#drawer .dq .cur'); if (c) c.scrollIntoView({ block: 'nearest' });
}
let toastT; const toast = (m, undo) => { const e = $('#toast'); e.textContent = m; e.classList.toggle('act', !!undo); if (undo) { const b = document.createElement('button'); b.textContent = 'Undo'; b.onclick = undo; e.append(b); } e.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('on', 'act'), undo ? 8000 : 2200); };

/* ═════ 3. last 45: wide, scrollable timeline with a live score and a replay ═════ */
const pan = { el: null, down: null, dragged: false };
addEventListener('pointermove', e => { const p = pan.down; if (!p) return; const dx = e.clientX - p.x;
  if (Math.abs(dx) > 4) { pan.dragged = true; pan.el.classList.add('drag'); } if (pan.dragged) pan.el.scrollLeft = p.sl - dx; });
addEventListener('pointerup', () => { if (!pan.down) return; pan.down = null; if (pan.el) pan.el.classList.remove('drag'); setTimeout(() => pan.dragged = false, 0); });
addEventListener('resize', () => S.tlSync && S.tlSync());
small.addEventListener('change', () => { renderNext(); renderBoard(); renderTimeline(); renderSim(); });
/* the whole test as a stream: score, blanks and what you were doing at any second */
function streamOf(t) {
  if (t._s) return t._s;
  const val = (o, x) => o == null ? 0 : o === x.key ? 3 : -1, ev = [], firsts = [];
  t.sheet.forEach(x => { let f = null; x.h.forEach(h => h[6].forEach(([ts, , b, a]) => { ev.push([ts, val(a, x) - val(b, x), x.n]); if (f == null && a) f = ts; })); if (x.n <= 130) firsts.push(f == null ? 1e9 : f); });
  ev.sort((a, b) => a[0] - b[0]); firsts.sort((a, b) => a - b);
  let run = 0; const pts = ev.map(([s, d, q]) => [s, run += d, d, q]);
  const scoreAt = s => { let lo = 0, hi = pts.length; while (lo < hi) { const m = (lo + hi) >> 1; pts[m][0] <= s ? lo = m + 1 : hi = m; } return lo ? pts[lo - 1][1] : 0; };
  const blanksAt = s => firsts.filter(f => f > s).length, visitAt = s => { let r = null; for (const v of t.track) { if (v[0] > s) break; r = v; } return r; };
  return t._s = { pts, scoreAt, blanksAt, visitAt };
}
function renderTimeline() {
  if (S.play) { cancelAnimationFrame(S.play); S.play = 0; }
  const t = T(), zoom = S.tlZoom !== false, lo = zoom ? 8100 : 0, hi = 10800, st = streamOf(t), endS = t.bonus.unlocked ? t.track[t.track.length - 1][0] + t.track[t.track.length - 1][1] : hi;
  const pps = zoom ? 1 : 14 / 60, padL = 14, padR = 34, Wc = Math.round(padL + (hi - lo) * pps + padR), LW = small.matches ? 84 : 118, LF = small.matches ? 11 : 12.5;
  const vis = t.track.filter(([s, d]) => s + d > lo && s < hi);
  const ALL = [['answer', 'Solved new'], ['skip', small.matches ? 'Moved on' : 'Tried, moved on'], ['recheck', small.matches ? 'Rechecked' : 'Rechecked old'], ['rush', 'Quick guesses'], ['bonus', 'Bonus']];
  const base = k => k === 'change' ? 'recheck' : k, lanes = ALL.filter(l => vis.some(v => base(v[2]) === l[0]));      // empty rows are left out
  const laneOf = k => lanes.findIndex(l => l[0] === base(k));
  const col = (k, r) => k === 'answer' || k === 'bonus' ? (r === 'c' ? (k === 'bonus' ? 'var(--c-2a4b97)' : 'var(--c-2e7a4b)') : r === 'w' ? 'var(--c-c0392b)' : 'var(--c-b8b4ab)')
    : k === 'change' ? 'var(--c-d9822b)' : k === 'recheck' ? 'var(--c-8f9198)' : k === 'rush' ? 'var(--c-d0467f)' : 'var(--c-d3ccbd)';
  const what = { answer: 'solved', skip: 'tried, moved on', recheck: 'rechecked, kept', change: 'changed answer', rush: 'quick guess', bonus: 'bonus question' }, res = { c: 'right', w: 'wrong', b: 'blank' };
  const x = s => padL + (Math.max(lo, Math.min(hi, s)) - lo) * pps, xf = s => 1000 * s / 10800;
  // flags above the chart, packed into as many rows as they need
  const ev = [], k = t.recheck, C = t.call;
  if (k.on) ev.push([k.start_sec, `rechecks start: ${sg(k.late.net)} in all`, 'var(--c-85503a)']);
  if (C.go) ev.push([C.go.min * 60, t.bonus.unlocked ? 'paper dried up, time to go' : `dried up: bonus time, ${plural(C.go.blanks, 'blank')}`, 'var(--c-2a4b97)']);
  const rs = t.track.filter(z => z[2] === 'rush'); if (rs.length) ev.push([rs[0][0], `${rs.length} quick guesses, ~${Math.round(t.rush.avg_sec)}s each`, 'var(--c-b0306a)']);
  if (!zoom) t.bursts.forEach(b => ev.push([b.sec, `${b.n} guesses, ${b.correct} right`, 'var(--c-b0306a)']));
  if (t.bonus.unlocked) ev.push([10800 - t.bonus.mins_left * 60, `bonus opens, ${sg(t.bonus.marks)}`, 'var(--c-2a4b97)']); else ev.push([10800, t.bonus.blanks_left ? `bell: ${plural(t.bonus.blanks_left, 'blank')}` : 'bell: bonus not opened', C.verdict === 'missed' ? 'var(--c-c0392b)' : 'var(--c-5a5e67)']);
  ev.sort((p, q) => p[0] - q[0]);
  const rows = []; const flags = ev.map(([s, label, c]) => { const px = x(s), w = label.length * 7.6 + 16, end = px + w > Wc - 6, a = end ? px - w : px, b = end ? px : px + w; let r = 0; while (rows[r] && rows[r].some(([p, q]) => a < q + 14 && b > p - 14)) r++; (rows[r] = rows[r] || []).push([a, b]); return { px, label, c, end, r }; });
  const lh = 22, gap = 9, routeY = 12 + rows.length * 20 + 8, top = routeY + 32, bot = top + lanes.length * (lh + gap) - gap, sTop = bot + 22, sBot = sTop + 58, H = sBot + 28;
  // running score
  const s0 = st.scoreAt(lo), inWin = st.pts.filter(p => p[0] > lo), vals = [s0, ...inWin.map(p => p[1])], mn = Math.min(...vals), mxv = Math.max(...vals), sy = v => sBot - 6 - (sBot - sTop - 16) * (v - mn) / Math.max(1, mxv - mn);
  let cur = s0, path = `M${x(lo)} ${sy(s0)}`; inWin.forEach(([s, v]) => { path += `H${x(s).toFixed(1)}V${sy(v).toFixed(1)}`; cur = v; }); path += `H${x(endS)}`;
  const l45 = st.pts.filter(p => p[0] >= 8100), at215 = st.scoreAt(8100); let peak = [8100, at215]; l45.forEach(p => { if (p[1] > peak[1]) peak = [p[0], p[1]]; });
  const final = t.score.total, gave = peak[1] - final;
  let dry = [0, 0, 0], prev = 8100; [...l45.filter(p => p[2] > 0).map(p => p[0]), endS].forEach(s => { if (s - prev > dry[0]) dry = [s - prev, prev, s]; prev = s; });
  // fixed label column
  let lab = `<text x="${LW - 8}" y="${routeY + 15}" text-anchor="end" font-size="${LF}" fill="var(--c-23262d)" font-weight="600">Subject</text>`;
  lab += lanes.map((l, i) => `<text x="${LW - 8}" y="${top + i * (lh + gap) + lh / 2 + 4}" text-anchor="end" font-size="${LF}" fill="var(--c-5a5e67)">${l[1]}</text>`).join('');
  lab += `<text x="${LW - 8}" y="${sTop + 24}" text-anchor="end" font-size="${LF}" fill="var(--c-23262d)" font-weight="600">Your score</text><text x="${LW - 8}" y="${sTop + 42}" text-anchor="end" font-size="${LF}" font-family="Bahnschrift" fill="var(--c-5a5e67)">${s0} → ${final}</text>`;
  // scrolling chart
  let g = '';
  if (!zoom) g += `<rect x="${x(8100)}" y="${routeY - 4}" width="${x(10800) - x(8100)}" height="${sBot - routeY + 8}" fill="url(#hatch)"/><text x="${x(8100) + 6}" y="${routeY - 8}" font-size="11" fill="var(--c-8a6a22)">last 45 →</text>`;
  if (k.on) { const a = x(k.start_sec), e = x(k.end_sec), li = laneOf('recheck'); g += `<rect x="${a}" y="${top + li * (lh + gap) - 4}" width="${e - a}" height="${lh + 8}" fill="var(--c-eadfc8)" rx="5"/>`; }
  const minor = zoom ? 60 : 600, major = zoom ? 300 : 1800;
  for (let s = lo; s <= hi; s += minor) { const mj = s % major === 0;
    g += `<line x1="${x(s)}" x2="${x(s)}" y1="${routeY}" y2="${sBot}" stroke="${mj ? 'var(--c-e2dacb)' : 'var(--c-f0ebe0)'}"/>`
      + `<text x="${x(s)}" y="${H - 8}" text-anchor="middle" font-size="${mj ? 12 : 10.5}" fill="${mj ? 'var(--c-5a5e67)' : 'var(--c-85888f)'}" ${mj ? 'font-weight="600"' : ''}>${zoom && !mj ? ':' + String(Math.floor(s / 60) % 60).padStart(2, '0') : clock(s)}</text>`; }
  const runs = []; vis.forEach(([s, d, , , q], i) => { const sec = q > 130 ? 'Bonus' : secOf(q), nx = vis[i + 1] ? vis[i + 1][0] : s + d, r = runs[runs.length - 1];
    if (r && r.sec === sec) r.e = nx; else runs.push({ sec, s, e: nx }); });
  g += runs.map(r => { const a = x(r.s), w = Math.max(1, x(r.e) - a), lb = w >= r.sec.length * 6.6 + 12 ? r.sec : w >= 40 ? short(r.sec) : w >= 15 ? short(r.sec)[0] : '';
    return `<rect x="${a.toFixed(1)}" y="${routeY}" width="${w.toFixed(1)}" height="20" fill="${SEC[r.sec] || 'var(--c-2a4b97)'}" fill-opacity=".28" stroke="var(--c-fbf8f1)" stroke-width="1.5" data-tip="<b>${r.sec}</b><br>${hms(r.s)} – ${hms(r.e)}"/>
      ${lb ? `<text x="${a + w / 2}" y="${routeY + 14}" text-anchor="middle" font-size="11.5" font-weight="600" fill="var(--c-23262d)" pointer-events="none">${lb}</text>` : ''}`; }).join('');
  g += lanes.map((l, i) => `<line x1="0" x2="${Wc}" y1="${top + i * (lh + gap) + lh / 2}" y2="${top + i * (lh + gap) + lh / 2}" stroke="var(--c-e6dfd0)"/>`).join('');
  g += vis.map(([s, d, kk, r, q]) => { const a = x(s), w = Math.max(3, x(s + d) - a - 1), yy = top + laneOf(kk) * (lh + gap), f = t.sheet[q - 1], never = kk === 'skip' && isBlank(f);
    return `<g class="tb" data-kind="${base(kk)}"><rect x="${a.toFixed(1)}" y="${yy}" width="${w.toFixed(1)}" height="${lh}" rx="3" fill="${never ? 'url(#dead)' : col(kk, r)}"
      data-q="${q}" style="cursor:pointer" data-tip="<b>${qn(q)}</b> · ${never ? 'tried, blank at the bell' : what[kk]}${kk === 'answer' || kk === 'change' || kk === 'rush' || kk === 'bonus' ? ' · ' + res[r] : ''}<br>${f.ch}<br>at ${hms(s)} for ${mmss(d)}${d > f.cls * 1.75 ? ' · class average ' + mmss(f.cls) : ''}"/>
      ${w >= 22 ? `<text x="${a + w / 2}" y="${yy + lh / 2 + 4}" text-anchor="middle" font-size="10.5" font-family="Bahnschrift,sans-serif" fill="${kk === 'skip' ? 'var(--c-23262d)' : 'var(--c-fff)'}" ${never ? 'stroke="var(--c-efe9dc)" stroke-width="3" paint-order="stroke"' : ''} pointer-events="none">${q > 130 ? 'B' + (q - 130) : q}${w > 120 ? ' · ' + mmss(d) : ''}</text>` : ''}</g>`; }).join('');
  // score strip
  if (dry[0] >= 360) { const a = x(dry[1]), e = x(dry[2]); g += `<rect x="${a}" y="${sTop - 4}" width="${e - a}" height="${sBot - sTop + 4}" fill="var(--c-c0392b)" opacity=".07"/>${e - a > 170 ? `<text x="${(a + e) / 2}" y="${sBot - 5}" text-anchor="middle" ${HAND} font-size="15" fill="var(--c-c0392b)">dry spell: ${Math.round(dry[0] / 60)} min, no right answer</text>` : ''}`; }
  g += `<line x1="0" x2="${Wc}" y1="${sBot}" y2="${sBot}" stroke="var(--c-d9d0bd)"/><path d="${path}" fill="none" stroke="var(--c-23262d)" stroke-width="2"/>`;
  if (gave >= 3) g += `<circle cx="${x(peak[0])}" cy="${sy(peak[1])}" r="5" fill="var(--c-2e7a4b)" stroke="var(--c-fbf8f1)" stroke-width="2"/><text x="${x(peak[0]) + (x(peak[0]) > Wc - 190 ? -9 : 9)}" y="${sy(peak[1]) - 4}" text-anchor="${x(peak[0]) > Wc - 190 ? 'end' : 'start'}" ${HAND} font-size="16" fill="var(--c-2e7a4b)" stroke="var(--c-fbf8f1)" stroke-width="4" paint-order="stroke">peak ${peak[1]} at ${clock(peak[0])}</text>`;
  g += `<circle cx="${x(endS)}" cy="${sy(final)}" r="4.5" fill="var(--c-23262d)" stroke="var(--c-fbf8f1)" stroke-width="2"/><text x="${x(endS) - 8}" y="${sy(final) + (gave >= 3 ? 15 : -7)}" text-anchor="end" font-family="Bahnschrift" font-size="13" font-weight="600" fill="var(--c-23262d)" stroke="var(--c-fbf8f1)" stroke-width="4" paint-order="stroke">${final}</text>`;
  flags.forEach(({ px, label, c, end, r }) => { const ty = 10 + r * 20;
    g += `<line x1="${px}" x2="${px}" y1="${ty + 4}" y2="${bot + 3}" stroke="${c}" stroke-width="1.5" stroke-dasharray="4 3" pointer-events="none"/><circle cx="${px}" cy="${ty + 4}" r="3.5" fill="${c}"/>
      <text x="${end ? px - 8 : px + 8}" y="${ty + 9}" text-anchor="${end ? 'end' : 'start'}" ${HAND} font-size="16.5" fill="${c}" stroke="var(--c-fbf8f1)" stroke-width="4" paint-order="stroke">${label}</text>`; });
  g += `<g id="ph" pointer-events="none"><line y1="${routeY - 4}" y2="${sBot}" stroke="var(--c-23262d)" stroke-width="1.6"/><path d="M-6 ${routeY - 11} h12 l-6 8 z" fill="var(--c-23262d)"/><circle id="phd" r="4.5" fill="var(--c-c0392b)" stroke="var(--c-fbf8f1)" stroke-width="2"/></g>`;
  const mm = t.track.map(([s, d, kk, r]) => `<rect x="${xf(s).toFixed(1)}" y="0" width="${Math.max(.8, xf(s + d) - xf(s)).toFixed(1)}" height="14" fill="${col(kk, r)}"/>`).join('');
  // where the last 45 minutes went
  const L45 = t.track.filter(([s]) => s >= 8100), pick = (...ks) => L45.filter(z => ks.includes(z[2])), mins = a => a.reduce((n, z) => n + z[1], 0) / 60;
  const nw = pick('answer'), rc = pick('recheck', 'change'), sk = pick('skip'), dead = sk.filter(z => isBlank(t.sheet[z[4] - 1]) && z[4] <= 130), deadQ = [...new Set(dead.map(z => z[4]))];
  const parts = [['answer', 'Solving new', mins(nw), 'var(--c-2e7a4b)', `${nw.length} Qs · ${nw.filter(z => z[3] === 'c').length} right`],
    ['skip', 'Tried, moved on', mins(sk), 'var(--c-d3ccbd)', `${plural(sk.length, 'visit')}${deadQ.length ? ` · ${deadQ.length} never answered` : ''}`],
    ['recheck', 'Rechecking old', mins(rc), 'var(--c-8f9198)', `${rc.length} visits · ${rc.filter(z => z[2] === 'change').length} changed`],
    ['rush', 'Quick guesses', mins(pick('rush')), 'var(--c-d0467f)', t.rush ? `${t.rush.n} Qs · ${sg(t.rush.net)}` : ''], ['bonus', 'Bonus', mins(pick('bonus')), 'var(--c-2a4b97)', `${t.bonus.correct}/${t.bonus.attempted} right · ${sg(t.bonus.marks)}`]].filter(p => p[2] > .05);
  const used = parts.reduce((a, p) => a + p[2], 0), tot = Math.max(45, used), good = mins(nw) + mins(pick('bonus')), lostT = mins(sk) + mins(rc), early = Math.round((10800 - endS) / 60);
  const verdict = [gave >= 3 ? `You peaked at ${peak[1]} at ${clock(peak[0])}. The last ${Math.round((endS - peak[0]) / 60)} minutes gave back ${gave}.` : dry[0] >= 600 ? `Not one right answer for ${Math.round(dry[0] / 60)} minutes, from ${clock(dry[1])} to ${clock(dry[2])}.` : `Your score was still climbing at the end: ${sg(final - at215)} in the last 45.`,
    mins(dead) >= 5 ? `${Math.round(mins(dead))} minutes went on ${deadQ.length === 1 ? qn(deadQ[0]) : deadQ.map(qn).join(', ')}, blank at the bell. By your limit (${byPace(t, 'stop', [...new Set(deadQ.map(n => t.sheet[n - 1].sec))].slice(0, 2))}), decide: solve, guess or move.` : lostT >= 12 ? `${Math.round(lostT)} of the 45 minutes added nothing new: ${Math.round(mins(sk))} on questions you left, ${Math.round(mins(rc))} on old answers.` : `${Math.round(good)} minutes went to new questions and the bonus. That's the right place.${early >= 3 ? ` You also finished ${early} min early.` : ''}`];
  const stat = [[at215, 'score at 2:15'], [gave >= 3 ? peak[1] : final, gave >= 3 ? `peak, at ${clock(peak[0])}` : 'final score'], [gave >= 3 ? final : sg(final - at215), gave >= 3 ? 'final score' : 'gained in the last 45'], [`${Math.round(dry[0] / 60)} min`, `without a right answer, from ${clock(dry[1])}`]];
  const leg = [['var(--c-2e7a4b)', 'right'], ['var(--c-c0392b)', 'wrong'], ['var(--c-d3ccbd)', 'moved on'], ['repeating-linear-gradient(45deg,var(--c-c9bfab) 0 3px,var(--c-efe9dc) 3px 6px)', 'blank at the bell', () => vis.some(v => v[2] === 'skip' && isBlank(t.sheet[v[4] - 1]))], ['var(--c-8f9198)', 'rechecked, kept'], ['var(--c-d9822b)', 'changed', () => vis.some(v => v[2] === 'change')], ['var(--c-d0467f)', 'quick guess', () => rs.length], ['var(--c-2a4b97)', 'bonus right', () => t.bonus.unlocked], ['var(--c-eadfc8)', 'recheck loop', () => k.on]].filter(l => !l[2] || l[2]());
  $('#timeline').innerHTML = `<div class="tlhead"><div><h4 class="tlt">Replay your last 45 minutes ${NEW}</h4><p class="lead" style="margin:0">Each block is one visit to a question, as wide as the time it took. Press play, or move over the chart.</p></div>
      <div class="seg" role="group" aria-label="Timeline range"><button data-zoom="1" aria-pressed="${zoom}">Last 45 min</button><button data-zoom="0" aria-pressed="${!zoom}">Full 3 hours</button></div></div>
    <div class="hud"><button class="play" id="play" aria-label="Replay">▶</button><div><b id="hT"></b><span>test clock</span></div><div><b id="hS"></b><span>score so far</span></div><div><b id="hB"></b><span>still blank</span></div><div class="now"><b id="hQ"></b><span id="hD"></span></div></div>
    <div class="mmrow"><span>Whole test</span><div class="mm" title="Click to jump there"><svg viewBox="0 0 1000 14" preserveAspectRatio="none">${mm}</svg><div class="mmbox"></div></div></div>
    <div class="jumps"><span>Jump to</span>${[...(zoom ? [] : [[8100, 'last 45 starts', 'var(--c-b08a3a)']]), ...ev, ...(gave >= 3 ? [[peak[0], 'peak score', 'var(--c-2e7a4b)']] : [])].sort((a, b) => a[0] - b[0]).map(([sec, label, c]) => `<button data-jump="${sec}" style="--c:${c}">${clock(sec)} ${label.split(/[,:]/)[0]}</button>`).join('')}</div>
    <div class="tlwrap" data-in="${zoom ? 'l45' : 'all'}"><svg class="tllab" width="${LW}" height="${H}">${lab}</svg>
      <div class="tlr"><div class="tlx" tabindex="0"><svg width="${Wc}" height="${H}" role="img" aria-label="Every question you opened, ${zoom ? 'last 45 minutes' : 'across 3 hours'}, with your running score">
        <defs><pattern id="hatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="8" height="8" fill="var(--c-fbf3e2)"/><line y2="8" stroke="var(--c-f3e8cf)" stroke-width="3"/></pattern>
        <pattern id="dead" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="var(--c-efe9dc)"/><line y2="6" stroke="var(--c-c9bfab)" stroke-width="5"/></pattern></defs>${g}</svg></div></div></div>
    <div class="legend">${leg.map(([c, l]) => `<span><i style="background:${c}"></i>${l}</span>`).join('')}</div>
    <div class="went"><div class="went4">${stat.map(([v, l]) => `<div><b>${v}</b><span>${l}</span></div>`).join('')}</div>
      <h4>Where your last 45 minutes went <span class="small" style="font-weight:400">tap one to light it up in the chart</span></h4>
      <div class="wbar">${parts.map(p => `<span style="flex:${p[2]};background:${p[3]}" data-tip="<b>${p[1]}</b>: ${p[2].toFixed(1)} min<br>${p[4]}"></span>`).join('')}${tot > used + .3 ? `<span style="flex:${tot - used};background:repeating-linear-gradient(45deg,var(--c-eee7d8) 0 4px,var(--c-f8f4ea) 4px 8px)" data-tip="${early >= 3 ? 'Submitted early' : 'Moving between questions'}"></span>` : ''}</div>
      <div class="wkey" style="--n:${parts.length}">${parts.map(p => `<button data-hl="${p[0]}" aria-pressed="false"><i style="background:${p[3]}"></i><b>${Math.round(p[2])} min</b><span>${p[1]}</span><small>${p[4]}</small></button>`).join('')}</div>
      <div class="hand wv">${verdict.map(v => `<div>${v}</div>`).join('')}</div>
      ${rel(['#simCard', 'The bonus decision'], ['#loopCard', 'Your late rechecks'], deadQ.length && ['dead', 'Time spent, left blank'], ['#routeCard', 'Your subject order'])}</div>`;
  const box = $('#timeline .mmbox'), tlx = $('#timeline .tlx'), mmEl = $('#timeline .mm'), play = $('#play');
  const sync = S.tlSync = () => { const a = Math.max(0, lo + (tlx.scrollLeft - padL) / pps), b = Math.min(10800, a + tlx.clientWidth / pps);
    box.style.left = (100 * a / 10800) + '%'; box.style.width = (100 * (b - a) / 10800) + '%';
    tlx.parentElement.classList.toggle('atEnd', tlx.scrollLeft + tlx.clientWidth >= tlx.scrollWidth - 2); tlx.parentElement.classList.toggle('atStart', tlx.scrollLeft <= 2); };
  let at = lo;
  const seek = sec => { at = Math.max(lo, Math.min(endS, sec)); const v = st.visitAt(at), sc = st.scoreAt(at), nb = st.blanksAt(at);
    $('#ph').setAttribute('transform', `translate(${x(at)} 0)`); $('#phd').setAttribute('cy', sy(sc));
    $('#hT').textContent = hms(at); $('#hS').textContent = sc; $('#hB').textContent = nb; $('#hB').className = nb ? '' : 'green';
    if (v) { const f = t.sheet[v[4] - 1]; $('#hQ').textContent = `${qn(v[4])} · ${what[v[2]]}`; $('#hD').textContent = `${short(v[4] > 130 ? 'Bonus' : f.sec)} · ${f.ch} · ${mmss(v[1])} on it`; } };
  const stop = () => { cancelAnimationFrame(S.play); S.play = 0; play.textContent = '▶'; play.setAttribute('aria-label', 'Replay'); };
  play.onclick = () => { if (S.play) { stop(); return; } if (at >= endS - 1) seek(lo); play.textContent = '❚❚'; play.setAttribute('aria-label', 'Pause'); let last = 0; const speed = zoom ? 90 : 240;
    const tick = now => { if (last) { seek(at + (now - last) / 1000 * speed); tlx.scrollLeft = x(at) - tlx.clientWidth * .45; } last = now; if (at >= endS - .5) { stop(); return; } S.play = requestAnimationFrame(tick); }; S.play = requestAnimationFrame(tick); };
  tlx.addEventListener('pointermove', e => { if (S.play || pan.down) return; seek(lo + (e.clientX - tlx.getBoundingClientRect().left + tlx.scrollLeft - padL) / pps); });
  tlx.addEventListener('keydown', e => { const d = { ArrowRight: 15, ArrowLeft: -15 }[e.key]; if (d) { e.preventDefault(); seek(at + d); tlx.scrollLeft = x(at) - tlx.clientWidth / 2; } });
  const goTo = sec => { tlx.scrollLeft = x(sec) - tlx.clientWidth / 2; sync(); };
  tlx.addEventListener('scroll', sync, { passive: true });
  tlx.addEventListener('pointerdown', e => { if (e.button || e.pointerType === 'touch') return; if (S.play) stop(); pan.el = tlx; pan.down = { x: e.clientX, sl: tlx.scrollLeft }; });
  tlx.addEventListener('click', e => { if (pan.dragged) { e.stopPropagation(); e.preventDefault(); } }, true);
  $('#timeline .jumps').onclick = e => { const sec = e.target.dataset.jump; if (sec == null) return; if (S.play) stop(); seek(+sec); tlx.scrollTo({ left: x(+sec) - Math.min(260, tlx.clientWidth / 2), behavior: 'smooth' }); };
  mmEl.onclick = e => { const r = mmEl.getBoundingClientRect(), sec = 10800 * (e.clientX - r.left) / r.width;
    if (zoom && sec < lo) { S.tlZoom = false; S.tlJump = sec; renderTimeline(); return; } seek(sec); goTo(sec); };
  $('#timeline .tlhead .seg').onclick = e => { const z = e.target.dataset.zoom; if (z != null) { S.tlZoom = z === '1'; renderTimeline(); } };
  $('#timeline .wkey').onclick = e => { const b = e.target.closest('[data-hl]'); if (!b) return; const on = b.getAttribute('aria-pressed') !== 'true', kk = b.dataset.hl;
    document.querySelectorAll('#timeline [data-hl]').forEach(z => z.setAttribute('aria-pressed', on && z === b)); document.querySelectorAll('#timeline .tb').forEach(z => z.style.opacity = on && z.dataset.kind !== kk ? .14 : 1);
    if (on) { const f = vis.find(v => base(v[2]) === kk && v[0] >= Math.max(lo, 8100)); if (f) tlx.scrollTo({ left: x(f[0]) - 60, behavior: 'smooth' }); } };
  if (S.tlJump != null) { seek(S.tlJump); goTo(S.tlJump); S.tlJump = null; } else { seek(lo); tlx.scrollLeft = 0; }
  sync();
}

/* ═════ 1. the marked paper ═════ */
function renderSheet() {
  const t = T(), p = prevT(), s = t.score, pr = predict(s.total), rk = t.rank;
  const delta = p ? s.total - p.score.total : null;
  $('#sheet').innerHTML = `<div class="meta">Mock ${t.mock} · ${dt(t.date)} · ${t.level} paper<br><span class="pat" title="Which real paper this mock is modelled on">Pattern: ${t.pattern}</span></div>
    <div class="scoreRow">
      <div class="score">
        <span class="n">${s.total}</span><span class="of">/390</span>
        ${delta != null ? `<span class="delta ${delta < 0 ? 'red' : 'green'}">${sg(delta)} since Mock ${p.mock}</span>` : ''}
        <div class="split">${s.main} main ${s.bonus ? `+ ${s.bonus} bonus` : '· bonus not opened'}</div>
      </div>
      <div class="kv"><span class="k">Accuracy</span><span class="v">${pct(s.acc)}</span><span class="s">${s.correct} right · ${s.wrong} wrong · ${s.blank} blank${t.sheet.some(x => isMain(x) && x.gx) ? `<br><a href="#c-guess">${pct(solvedAcc(t))} without guesses</a>` : ''}</span></div>
    </div>
    <div class="subs">${t.subjects.map(x => `<button data-set="sec:${x.section}" data-tip="<b>${x.section}</b><br>${x.right} right · ${x.wrong} wrong${x.blank ? ` · ${x.blank} blank` : ''}<br>Ahead of ${Math.min(99, x.pct)}% of the class (dummy)"><span>${short(x.section)}</span><b>${x.marks}<small>/${x.max}</small></b><span class="mb"><i style="width:${Math.max(0, 100 * x.marks / x.max)}%;background:${SEC[x.section]}"></i></span><em class="${x.pct < 40 ? 'red' : ''}">${Math.min(99, x.pct)} %ile</em></button>`).join('')}</div>
    <div class="kpis">
      <div class="kv" data-tip="Estimated among ${rk.of.toLocaleString('en-IN')} Canvas students who took this mock (dummy)."><span class="k">Rank</span><span class="v">#${rk.rank}</span><span class="s">${rk.percentile.toFixed(1)} percentile</span></div>
      <div class="kv hov" data-set="right" data-tip="${marksTip(t, 'right').replace(/"/g, '&quot;')}"><span class="k">Earned ⓘ</span><span class="v green">+${t.positive}</span><span class="s">from right answers</span></div>
      <div class="kv hov" data-set="wrong" data-tip="${marksTip(t, 'wrong').replace(/"/g, '&quot;')}"><span class="k">Lost ⓘ</span><span class="v red">−${t.negatives_all}</span><span class="s">to negatives</span></div>
      <div class="kv"><span class="k">Class</span><span class="v">${Math.round(rk.avg)}</span><span class="s">average · topper ${rk.topper}</span></div>
    </div>
    <div class="stampWrap">
      ${pr.best ? `<div class="stamp"><small>On BITSAT ${t.year} cutoffs</small><b>${pr.best.campus} · ${pr.best.short}</b><small>cleared by ${pr.margin}${pr.margin < 6 ? ', just' : ''}</small></div>` : ''}
      <div class="also">${pr.also.length ? `Also cleared: <b>${pr.also.map(c => c.campus + ' ' + c.short).join('</b>, <b>')}</b>.` : ''}
        ${pr.near ? `${pr.also.length ? '<br>' : ''}Next B.E. up: <b>${pr.near.campus} ${pr.near.short}</b>, ${plural(pr.near.cutoff - s.total, 'mark')} away.` : ''}
        <br><span class="small">Official BITS cutoffs of ${t.year}, the year this paper is based on.</span></div>
    </div>`;
}

/* ═════ 1b. dream three as highway milestones ═════ */
function stone(c, i, score) {
  const gap = c.cutoff - score, ok = gap <= 0, campus = c.campus.toUpperCase();
  return `<div class="stone" data-tip="<b>${c.campus} · ${c.programme}</b><br>${Object.entries(c.y).map(([y, v]) => `${y}: ${+y === c.yr ? `<b>${v}</b>` : v}`).join(' · ')}<br>${c.off ? `Not offered in ${T().year}, so ${c.yr} is used` : `This paper is based on ${c.yr}`}"><svg viewBox="0 0 100 132" role="img" aria-label="${c.campus} ${c.short}: ${ok ? 'crossed by ' + -gap : gap + ' marks to go'}">
      <path d="M8 128 V50 A42 42 0 0 1 92 50 V128 Z" fill="var(--c-fdfcf8)" stroke="var(--c-bdb6a6)" stroke-width="1.5"/>
      <path d="M8 58 V50 A42 42 0 0 1 92 50 V58 Z" fill="${CAP[i]}"/>
      <text x="50" y="44" text-anchor="middle" font-family="Bahnschrift,sans-serif" font-size="${campus.length > 7 ? 10.5 : 13}" font-weight="700" fill="${i === 0 ? 'var(--c-2b2205)' : 'var(--c-fff)'}">${campus}</text>
      <text x="50" y="78" text-anchor="middle" font-family="Constantia,Georgia,serif" font-size="15" font-weight="700" fill="var(--c-23262d)">${c.short}</text>
      <text x="50" y="106" text-anchor="middle" font-family="Bahnschrift,sans-serif" font-size="25" font-weight="600" fill="${ok ? 'var(--c-2e7a4b)' : 'var(--c-23262d)'}">${ok ? '✓' : gap}</text>
      <text x="50" y="121" text-anchor="middle" font-family="Segoe UI,sans-serif" font-size="9.5" fill="var(--c-6a6d74)">${ok ? 'crossed by ' + -gap : gap === 1 ? 'mark to go' : 'marks to go'}</text>
      <rect x="2" y="126" width="96" height="6" rx="2" fill="var(--c-9b968b)"/></svg><div class="lab">#${i + 1} · cutoff ${cutL(c)}</div></div>`;
}
function renderGoals() {
  const t = T(), sc = t.score.total, tg = dreams(t), pot = t.potential.total;
  const opts = sel => cutoffsOf(t).slice().sort((a, b) => b.cutoff - a.cutoff).map(c => `<option value="${c.code}" ${c.code === sel ? 'selected' : ''}>${c.campus} · ${c.programme} (${c.off ? `${c.cutoff} in ${c.yr}` : c.cutoff})</option>`).join('');
  const closest = tg.filter(c => c.cutoff > sc).sort((a, b) => a.cutoff - b.cutoff)[0];
  const unlocked = tg.filter(c => c.cutoff > sc && c.cutoff <= pot);
  $('#goals').innerHTML = `<h3>Your dream colleges</h3><div class="sub">Distance from today's ${sc}, on official BITSAT ${t.year} cutoffs</div>
    <div class="stones">${tg.map((c, i) => stone(c, i, sc)).join('')}</div>
    <div class="road"></div>
    <div class="you"><span>${closest ? `<span class="hand" style="font-size:18px;color:var(--ink)">Next stop: ${closest.campus} ${closest.short}, ${plural(closest.cutoff - sc, 'mark')} away</span><br>${closeBy(t, closest.cutoff - sc)}` : '<span class="hand green" style="font-size:17px">All three crossed!</span>'}</span>
      <button class="linkbtn" id="editT">change</button></div>
    <div class="picker" id="picker">${[0, 1, 2].map(i => `<label>#${i + 1}<select data-i="${i}">${opts(S.targets[i])}</select></label>`).join('')}</div>
    <div class="potline">Fix only what was fixable and this paper was <b>${pot}</b>${unlocked.length ? `, enough for <b>${unlocked.map(c => c.campus + ' ' + c.short).join(' & ')}</b>` : ''}. <a href="#fixes">See how →</a></div>`;
  $('#editT').onclick = () => $('#picker').classList.toggle('open');
  $('#picker').onchange = e => { S.targets[+e.target.dataset.i] = e.target.value; store.set('targets', S.targets); renderGoals(); renderTop(); renderNext(); renderBoard(); renderTrend(); renderTakes(); tidy(); $('#picker').classList.add('open'); };
}

/* ═════ 2b. the 3 hours, stop by stop ═════ */
const START_MIN = 20;      // questions to attempt in the first 30 minutes, at the very least
function renderPhases() {
  const t = T(), P = t.phases, total = 180, col = ['var(--c-2f8a7a)', 'var(--c-3f6fb0)', 'var(--c-b38f2a)', 'var(--c-d9822b)', 'var(--c-c0392b)'];
  const WHY = { start: 'bank the easy, quick marks', settle: 'find your rhythm', middle: 'the bulk of the paper', push: 'close the gaps', final: 'solve, recheck or bonus?' };
  const rate = p => p.marks / (p.end - p.start);
  const best = P.reduce((a, b) => rate(b) > rate(a) ? b : a);
  const D3 = [['E', 'Easy', 'var(--c-2e7a4b)'], ['M', 'Medium', 'var(--c-d9822b)'], ['H', 'Hard', 'var(--c-c0392b)']];
  const rail = `<div class="rail"><div class="line"></div>
    ${[0, 30, 60, 120, 150, 180].map(m => `<span class="stop ${best.start === m ? 'best' : ''}" style="left:${100 * m / total}%"></span><span class="t" style="left:${100 * m / total}%">${clock(m * 60)}</span>`).join('')}
    ${t.first_look_min ? `<span class="pin" style="left:${100 * t.first_look_min / total}%">saw all 130 by ${clock(t.first_look_min * 60)}</span>` : ''}</div>`;
  const cards = P.map((p, i) => {
    const mx = Math.max(1, ...D3.map(([, d]) => p.diff[d].n));
    return `<div class="ph ${p === best ? 'best' : ''}" style="border-color:${col[i]}">
      <div class="nm">${p.name}${p === best ? ' ★' : ''}</div><div class="when">${clock(p.start * 60)} – ${clock(p.end * 60)} · ${p.end - p.start} min</div>
      <div class="why">${WHY[p.key]}</div>
      <div class="att"><b>${p.attempted}</b><span>attempted</span></div>
      <div class="right"><b>${p.correct}</b> right · <span class="pill ${p.acc >= .75 ? 'good' : p.acc < .5 ? 'bad' : 'meh'}">${pct(p.acc)}</span></div>
      ${p.key === 'start' && p.attempted < START_MIN ? '<span class="tag warn">low: aim for 20–25+</span>' : ''}
      <div class="emh">${D3.map(([k, d, c]) => `<span>${k}</span><span class="tr" data-tip="<b>${d}</b>: ${p.diff[d].c} right of ${p.diff[d].n} attempted"><i style="width:${100 * p.diff[d].n / mx}%;background:${c}"></i><u style="width:${100 * p.diff[d].c / mx}%;background:${c}"></u></span><span>${p.diff[d].c}/${p.diff[d].n}</span>`).join('')}</div>
      ${p.guessed ? `<span class="tag">${p.guessed} quick guesses</span> ` : ''}${p.bonus ? `<span class="tag b">bonus ${p.bonus_correct}/${p.bonus}</span>` : ''}
      <div class="foot"><span>${sg(p.marks)} ${Math.abs(p.marks) === 1 ? 'mark' : 'marks'}</span><span>${p.pace} per 10 min</span></div></div>`;
  }).join('');
  // two handwritten takeaways
  const st = P[0], fin = P[P.length - 1], notes = [];
  const shaky = st.acc != null && st.acc < .6, early = shaky && st.diff.Hard.n >= 3 ? ` ${st.diff.Hard.n} hard ones this early (${st.diff.Hard.c} right). Save those for later.` : '';
  if (st.attempted < START_MIN) notes.push(`Only ${st.attempted} attempted in the first 30 min. Aim for at least 20–25, and more when they are easy.${shaky ? ` And just ${st.correct} right.` : ''}${early}`);
  else if (shaky) notes.push(`Shaky start: ${st.attempted} in 30 min at ${pct(st.acc)}.${early}`);
  else if (st.attempted < 25) notes.push(`Steady start: ${st.attempted} in the first 30 min, ${st.correct} right. 25 or more is a strong one.`);
  else notes.push(`Smart start: ${st.attempted} in the first 30 min, ${st.correct} right. That is the tone to set.`);
  const worst = P.filter(p => p.attempted >= 8).reduce((a, b) => (b.acc ?? 1) < (a.acc ?? 1) ? b : a);
  if (worst !== st && worst.acc != null && worst.acc < .6)
    notes.push(`${worst.name} dipped to ${pct(worst.acc)}${worst.diff.Hard.n >= worst.attempted / 2 ? `: mostly hard ones (${worst.diff.Hard.n} of ${worst.attempted})` : ''}${worst.guessed ? `, ${worst.guessed} of them quick guesses` : ''}.`);
  notes.push(`Best stretch: ${best.name}, ${sg(best.marks)} in ${best.end - best.start} min.`);
  const fe = feelOf(t); if (fe && (fe.f === 'tired' || fe.f === 'nerv')) notes.unshift(`You said “${fe.name.toLowerCase()}”. ${fe.verdict} ${fe.me.say}`);
  $('#phaseCard').innerHTML = `<p class="lead" style="margin-bottom:0">Questions you <b>answered for the first time</b> in each stretch, how many were right, and the easy / medium / hard mix. The solid part of each bar is what you got right.</p>
    ${rail}<div class="phases">${cards}</div><div class="phnote">${notes.map(n => `<div>${n}</div>`).join('')}</div>${rel(['#pickCard', 'Easy ones first?'], ['#roundCard', 'Your second round'], ['#routeCard', 'Your subject order'], ['#c-diff', 'Easy vs medium vs hard'])}`;
}

/* ═════ 3b. bonus run card ═════ */
function renderBonus() {
  const t = T(), r = t.rush, b = t.bonus, C = t.call, key = 'ans.' + t.attempt, said = store.get(key, null), shift = store.get('shift.' + t.attempt, null), moved = r ? r.qs.filter(n => t.sheet[n - 1].mine).length : 0;
  let h;
  if (r) {
    h = `<h4>Did you guess a few to open the bonus?</h4>
      <div class="ask"><p>At ${r.start.slice(0, 4)} (${Math.round(r.mins_left)} min left) you answered <b>${r.n} questions in about ${Math.round(r.avg_sec)}s each</b>${r.same_share >= .5 ? `, ${Math.round(r.same_share * 100)}% of them option ${r.same_option}` : ''}. Were these to reach the bonus?</p>
        <div class="btns"><button data-say="yes" aria-pressed="${said === 'yes'}">Yes, to reach bonus</button><button data-say="guess" aria-pressed="${said === 'guess'}">Guessed, but not for the bonus</button><button data-say="no" aria-pressed="${said === 'no'}">No, I'd worked them out</button></div>
        ${said === 'yes' ? `<div class="step2"><p>Move these ${r.n} to your marked guesses?</p><div class="btns"><button data-shift="yes" aria-pressed="${shift === 'yes'}">Yes, mark all ${r.n}</button><button data-shift="no" aria-pressed="${shift === 'no'}">No, leave them</button></div></div>` : ''}
        ${said ? `<div class="reply">${said === 'no' ? 'Noted. They count as solved now, everywhere on this page.' : said === 'guess' ? 'Marked as your guesses. A blind guess is worth 0 on average, so keep them for opening the bonus.' : shift === 'yes' ? `${plural(moved, 'question')} marked as your ${moved === 1 ? 'guess' : 'guesses'}. <button class="linkbtn" data-set="mine">See them</button> Change your answer and the marks go away.` : 'Fair. Below is whether it paid off.'}</div>` : ''}</div>
      <table class="sum">
        <tr><td>Quick answers: ${r.correct} right, ${r.wrong} wrong</td><td class="${r.net < 0 ? 'red' : 'green'}">${sg(r.net)}</td></tr>
        <tr><td>${b.unlocked ? `Bonus: ${b.correct} of ${b.attempted} right, opened with ${Math.round(b.mins_left)} min left` : `Bonus never opened${b.blanks_left ? `: ${b.blanks_left} still blank` : ''}`}</td><td class="${b.marks > 0 ? 'green' : ''}">${sg(b.marks)}</td></tr>
        <tr class="tot"><td>What the move earned</td><td>${sg(b.strategy)}</td></tr></table>
      <div class="verdict ${b.verdict === 'effective' ? 'green' : b.verdict === 'backfired' ? 'red' : ''}">${b.unlocked
        ? (b.gain >= 3 ? `Worth it. Solving those ${r.n} the slow way would have given about ${sg(b.alt)}.` : C.verdict === 'wrong_go' ? `Didn't pay: your own paper was still giving more.` : `Didn't pay this time.`)
        : C.rush_fits != null && C.rush_fits < C.bars.fit ? `Didn't pay, and it was late: at ${r.start.slice(0, 4)} only ${plural(C.rush_fits, 'bonus question')} would have fitted. Solve what you can instead.` : b.blanks_left ? `Didn't pay. ${b.blanks_left} were still blank, so the bonus stayed shut. Guess all of them, or none.` : C.redo ? 'Too early. These were worth solving, and there was time.' : C.verdict === 'skip' ? `Lucky or not, a blind guess is worth 0 on average. Under ${p100(C.bars.decent)}% you don't need the bonus yet, so there was no reason to fill them.` : 'You filled everything and then never opened the bonus. That is the worst of both.'}</div>
      ${!b.unlocked && t.after_rush && t.after_rush.revisits >= 5 ? `<p class="lead" style="margin:8px 0 0">Instead of guessing the last ${b.blanks_left}, you reopened ${t.after_rush.revisits} old answers: <b class="red">${sg(t.after_rush.net)}</b>.</p>` : ''}
      <div class="chips" data-in="rush" style="margin-top:10px">${r.qs.map(q => { const x = t.sheet[q - 1]; return chip(q, x.st === 'correct' ? 'c' : 'w'); }).join('')}</div>
      <details class="more"><summary>Why guessing alone never pays</summary><p>A blind 1-in-4 guess is worth exactly 0 on average: +3 × ¼ − 1 × ¾. So guessing only makes sense as the last step before the bonus, and only if you are accurate: at ${p100(C.p)}% a bonus question is worth about <b>${s1(C.each)}</b>.</p></details>${rel(['#callCard', 'The bonus decision'], ['blank', 'What stayed blank'].slice(0, b.unlocked ? 0 : 2).length && ['blank', 'What stayed blank'], ['#timeline', 'See it minute by minute'])}`;
  } else if (b.unlocked) {
    h = `<h4>Bonus opened cleanly</h4><p class="lead">All 130 done with ${Math.round(b.mins_left)} min left, no guess burst.</p>
      <div class="big green">${sg(b.marks)}</div><p class="lead">${b.correct} of ${b.attempted} bonus questions right.</p>`;
  } else {
    h = `<h4>No bonus this time</h4><p class="lead">${b.blanks_left ? `${plural(b.blanks_left, 'question')} still blank at the bell, so the 12 bonus questions stayed locked.` : 'You answered all 130, so the 12 bonus questions were yours to open. You never went in.'}</p>
      <table class="sum"><tr><td>Blank at the end</td><td>${b.blanks_left}</td></tr>
        ${b.blanks_left ? `<tr><td>Guessing them: worst case</td><td class="red">−${b.blanks_left}</td></tr><tr><td>Guessing them: on average</td><td>±0</td></tr>` : ''}
        <tr class="tot"><td>12 bonus questions, at your accuracy</td><td>≈ ${sg(12 * C.each)}</td></tr></table>
      <div class="verdict ${C.verdict === 'missed' || C.verdict === 'must_try' ? 'red' : ''}">${C.verdict === 'missed' ? `${b.blanks_left ? `${plural(b.blanks_left, 'blank')} kept it shut.` : 'One click away.'} From ${cmin(C.go.min)} it was worth about ${sg(C.go.jump)} to you.` : { skip: 'That is fine for now. Accuracy first, bonus later.', must_try: 'You had the accuracy and the time for it. Open it next time.', close: 'It made little difference here.', slow: 'There was no time for it. Speed first.', redo: 'Your guessed questions were worth more. Solve those first.' }[C.verdict] || 'That is fine here. Your own paper was worth more.'}</div>
      <div class="dlist" data-in="blank">${t.sheet.filter(x => isMain(x) && isBlank(x)).map(x => `<div>${chip(x.n)}<span>${x.ch}</span><b>${mmss(x.t)}</b><span class="muted">${plural(x.v, 'visit')}</span></div>`).join('')}</div>
      ${rel(['#callCard', 'The bonus decision'], ['blank', 'The blanks'], t.bursts.length && ['burst', 'Guesses spent too early'])}`;
  }
  $('#bonusCard').innerHTML = h;
  $('#bonusCard').onclick = e => { const s = e.target.dataset.say, v = e.target.dataset.shift; if (!s && !v) return;
    const G = gStore(t), auto = r.qs.filter(n => G[n] === 'bonus');
    if (s) { if (s === said) return; store.set(key, s); store.set('shift.' + t.attempt, null); s === 'guess' ? markGuess(r.qs.filter(n => G[n] !== 'me'), 'bonus') : markGuess(auto, null); }                       // changed your mind: the marks we moved go away, yours stay
    else { store.set('shift.' + t.attempt, v); v === 'yes' ? markGuess(r.qs.filter(n => G[n] !== 'me'), 'bonus') : markGuess(auto, null); }
    regrade($('#bonusCard .ask')); const f = $(`#bonusCard [data-${s ? 'say' : 'shift'}="${s || v}"]`); if (f) f.focus({ preventScroll: true }); };
}

/* ═════ 7. answer sheet (OMR) + question journey ═════ */
const FILTERS = [
  ['all', 'All', () => true], ['right', 'Right', x => x.st === 'correct'], ['wrong', 'Wrong', x => x.st === 'wrong'], ['blank', 'Blank', x => x.st === 'unattempted' || x.st === 'not_visited'],
  ['guess', 'Guessed', x => x.gx], ['mine', 'Marked guess', x => x.mine], ['chg', 'Changed answer', x => x.chg > 0], ['mark', 'Marked for review', x => x.mk], ['over', 'Long fight', x => !!x.otr],
  ['easy', 'Easy missed', x => x.d === 'E' && x.n <= 130 && x.st !== 'correct'], ['class', 'Class-easy missed', x => x.coh >= 70 && x.n <= 130 && x.st !== 'correct'], ['calc', 'Calc-heavy', x => x.calc],
];
function filterFn() {
  const f = S.filter || 'all';
  if (f.startsWith('ql:')) return [`${QUAL[f.slice(3)][0]}`, x => x.ql === f.slice(3)];
  if (f.startsWith('mt:')) return [`${(MIST[f.slice(3)] || [f.slice(3)])[0]}`, x => x.st === 'wrong' && (x.mt || 'concept') === f.slice(3)];
  const F = FILTERS.find(z => z[0] === f) || FILTERS[0]; return [F[1], F[2]];
}
function renderOMR() {
  const t = T(), [flabel, fn] = filterFn();
  const extra = S.filter && (S.filter.startsWith('ql:') || S.filter.startsWith('mt:')) ? `<button aria-pressed="true" data-f="${S.filter}">${flabel}<b>${t.sheet.filter(fn).length}</b></button>` : '';
  const blocks = [['Physics', 1, 30], ['Chemistry', 31, 60], ['English', 61, 70], ['Logical Reasoning', 71, 90], ['Mathematics', 91, 130], ['Bonus', 131, 142]];
  $('#omr').innerHTML = `<div class="filters">${FILTERS.map(([k, l, f]) => `<button data-f="${k}" aria-pressed="${(S.filter || 'all') === k}">${l}<b>${t.sheet.filter(f).length}</b></button>`).join('')}${extra}</div>
    ${blocks.map(([nm, a, b]) => `<div class="blk"><h5><i style="background:${SEC[nm] || 'var(--c-2a4b97)'}"></i>${nm} · ${a > 130 ? 'B1–B12' : a + '–' + b}</h5><div class="bubbles">${t.sheet.filter(x => x.n >= a && x.n <= b).map(x =>
      `<button class="bub ${x.st} ${x.mine ? 'g' : x.gx ? 'g2' : ''} ${x.chg ? 'chg' : ''} ${x.mk ? 'mk' : ''} ${fn(x) ? '' : 'dim'} ${S.sel === x.n ? 'sel' : ''}" data-q="${x.n}" data-tip="<b>${qn(x.n)}</b> · ${x.ch}<br>${x.st.replace('_', ' ')}${x.v ? ` · you ${mmss(x.t)} · class ${mmss(x.cls)}` : ''}${x.otr ? `<br><b>too long:</b> ${(w => [w.byYou && `${w.you.toFixed(1)}× your ${short(x.sec)} average`, w.byCls && `${w.cls.toFixed(1)}× class`].filter(Boolean).join(', '))(otWhy(x))}` : ''}${x.mk ? '<br>marked for review' : ''}${x.mine ? '<br>your marked guess' : x.gx ? '<br>looks like a guess' : ''}">${x.n > 130 ? 'B' + (x.n - 130) : x.n}</button>`).join('')}</div></div>`).join('')}
    <div class="legend"><span><i style="background:var(--green);border-radius:50%"></i>right</span><span><i style="background:var(--red);border-radius:50%"></i>wrong</span><span><i style="border:2px solid var(--c-b9b2a2);border-radius:50%;width:8px;height:8px"></i>blank</span>
      <span><i style="box-shadow:0 0 0 2px var(--rush);border-radius:50%;background:var(--c-fff)"></i>guess, marked by you</span><span><i style="box-shadow:0 0 0 2px var(--c-eba9c6);border-radius:50%;background:var(--c-fff)"></i>looks like a guess</span><span><i style="background:var(--amber);border-radius:50%"></i>changed</span><span><i class="mki"></i>marked for review</span></div>`;
}
/* the option you were holding, visit by visit (gaps between visits compressed) */
function answerStrip(x) {
  const col = o => o == null ? 'var(--c-e5dfd2)' : o === x.key ? 'var(--c-2e7a4b)' : 'var(--c-c0392b)';
  const parts = x.h.map((h, i) => {
    const [en, sp, start] = h, end = en + Math.max(1, sp); let cur = start, from = en; const seg = [];
    h[6].forEach(([ts, , , a]) => { if (ts > from) seg.push([from, ts, cur]); cur = a; from = Math.max(from, ts); });
    seg.push([from, end, cur]);
    const gap = i ? en - (x.h[i - 1][0] + x.h[i - 1][1]) : 0;
    return (i ? `<span class="gapx" title="${mmss(gap)} later">${gap >= 3600 ? Math.floor(gap / 3600) + 'h ' + Math.round(gap % 3600 / 60) + 'm' : gap >= 60 ? Math.round(gap / 60) + ' min' : gap + 's'}</span>` : '')
      + `<span class="av" style="flex:${Math.max(sp, 25)}">${seg.map(([a, b, o]) => { const w = 100 * (b - a) / (end - en);
        return `<i style="width:${w}%;background:${col(o)}" data-tip="${o ? 'Holding <b>' + o + '</b>' + (o === x.key ? ' (correct)' : ' (wrong)') : 'No answer'}<br>${hms(a)} – ${hms(b)}">${o && w > 22 ? o : ''}</i>`; }).join('')}</span>`;
  }).join('');
  return `<div class="astrip-h">What you were holding <span class="muted">· each block is one visit; gaps squeezed</span></div><div class="astrip">${parts}</div>
    <div class="legend" style="margin-top:4px"><span><i style="background:var(--c-2e7a4b)"></i>correct option</span><span><i style="background:var(--c-c0392b)"></i>wrong option</span><span><i style="background:var(--c-e5dfd2)"></i>no answer</span></div>`;
}
function renderJourney() {
  const t = T();
  if (S.sel == null) { const f = t.sheet.find(x => x.d === 'E' && x.st === 'wrong') || t.sheet.find(x => x.st === 'wrong'); S.sel = f ? f.n : 1; }
  const x = t.sheet.find(z => z.n === S.sel); if (!x) return;
  $('#journey').innerHTML = journeyHTML(x);
}
function journeyHTML(x, inKey) {
  const t = T();
  const stTxt = x.st === 'correct' ? `<span class="pill good">Right +3</span>` : x.st === 'wrong' ? `<span class="pill bad">Wrong −1</span>` : x.st === 'bonus_locked' ? `<span class="pill meh">Locked</span>` : `<span class="pill meh">Blank</span>`;
  const ownA = t.overtime.sec_avg[x.sec], mx = Math.max(x.t, x.cls, x.s3, x.top, x.ideal, ownA || 0, 1);
  const act = h => { const [, , b, a, ac] = h; const ok = a && a === x.key ? ' ✓' : a ? ' ✗' : '';
    return ac === 'answered' ? `picked <b>${a}</b>${ok}` : ac === 'changed' ? `changed <b>${b} → ${a}</b>${ok}` : ac === 'cleared' ? `cleared ${b}` : ac === 're_confirmed' ? `kept <b>${a}</b>${ok}` : ac === 'viewed_only' ? (b ? `looked, kept ${b}` : 'just looked') : 'read it, left blank'; };
  const D_ = { E: 'Easy', M: 'Medium', H: 'Hard' }[x.d];
  return `<div class="jh"><div><h4 style="font-size:22px">${qn(x.n)} <span class="muted" style="font-size:14px;font-weight:400">· ${x.sec}</span></h4>
      <div class="small">${x.ch} · ${x.ty}</div></div>${stTxt}</div>
    ${guessUI(x)}${whyUI(x)}
    <div class="facts"><span>${D_}</span>${isMain(x) && kindOf(x) !== 'hard' ? `<span>${{ quick: 'quick one', long: 'simple but long' }[kindOf(x)]}</span>` : ''}${x.calc ? '<span>calc-heavy</span>' : ''}<span>${x.coh}% of class got it</span>${isMain(x) ? `<span>${x.p3}% of 300+ got it</span>` : ''}<span>${x.fmt}</span>${x.ql ? `<span><i class="qd" style="background:${QUAL[x.ql][1]}"></i>${QUAL[x.ql][0]}</span>` : ''}${x.mt ? `<span class="red">${(MIST[x.mt] || [x.mt])[0]}</span>` : ''}</div>
    ${x.st === 'wrong' && x.had ? `<div class="hadit"><b>You had this right.</b> You picked <b>${x.key}</b> at ${hms(x.had[0])}${x.had[2] ? `, held it ${x.had[1] < 120 ? x.had[1] + 's' : Math.round(x.had[1] / 60) + ' min'}, then changed to <b>${x.fin}</b> at ${hms(x.had[2])}` : ''}. That flip cost 4 marks.</div>`
      : x.st === 'correct' && x.h.some(h => h[6].some(c => c[3] && c[3] !== x.key)) ? `<div class="hadit good"><b>Good fix.</b> You had a wrong option first and changed it to <b>${x.key}</b>.</div>`
      : x.fin && x.st === 'wrong' ? `<p class="lead" style="margin:0 0 10px">You marked <b>${x.fin}</b>. Answer: <b>${x.key}</b>.</p>` : ''}
    <div class="cmp" style="grid-template-columns:88px 1fr 40px">${[['You', x.t, x.otr ? 'var(--c-c0392b)' : 'var(--c-23262d)'], ownA && [`Your ${short(x.sec)} avg`, ownA, 'var(--c-7d8494)'], ['Class, this Q', x.cls, 'var(--c-9a968c)'], ['Allotted', x.ideal, 'var(--c-d3c6a6)'], ['300+ avg', x.s3, 'var(--c-2e7a4b)'], ['Topper', x.top, 'var(--c-2a4b97)']].filter(Boolean).map(([l, v, c]) =>
      `<span>${l}</span><span class="bar"><span style="width:${100 * v / mx}%;background:${c}"></span></span><span class="v">${mmss(v)}</span>`).join('')}</div>
    ${x.v ? x.st !== 'correct' && x.st !== 'wrong' && glance(x) ? `<p class="small" style="margin:6px 0 0">Only a ${secs(x.t)} look. The class takes ${mmss(x.cls)} on this one.</p>` : `<p class="small" style="margin:6px 0 0">${x.otr ? `<b class="red">Why it was too long:</b> ${otText(x)}` : x.mt === 'rushed' && x.hs ? `<b class="red">Why rushed:</b> only <b>${(x.t / x.cls).toFixed(1)}×</b> the class time (${mmss(x.cls)}) and <b>${(x.t / ownA).toFixed(1)}×</b> your ${short(x.sec)} average (${mmss(ownA)})` : `${(x.t / x.cls).toFixed(1)}× the class average for this question${T().overtime.sec_avg[x.sec] ? ` and ${(x.t / T().overtime.sec_avg[x.sec]).toFixed(1)}× your ${short(x.sec)} average (${mmss(T().overtime.sec_avg[x.sec])})` : ''}${T().overtime.sec_avg[x.sec] && x.t > 2 * T().overtime.sec_avg[x.sec] ? '. You were faster than the class, so the question itself is long' : '. Within your limit'}`}. <span class="muted">Allotted time is only a guide.</span></p>` : ''}
    ${x.cf ? (z => `<p class="small" style="margin:6px 0 0"><b class="red">Confusion:</b> ${[z.kind !== 'flip' && `${mmss(z.fight[0])} on the first real try, then ${mmss(z.fight[1])} more`, z.kind !== 'again' && `switched ${z.path.join(' → ')}`].filter(Boolean).join('; ')}.</p>`)(t.confusion.qs.find(q => q.q === x.n)) : ''}
    ${(tg => tg.length ? `<div class="tags"><span>Part of</span>${tg.map(k => `<button data-set="${k}" data-at="${x.n}">${getSet(k).title}</button>`).join('')}<button data-set="ch:${x.ch}" data-at="${x.n}">${x.ch}</button></div>` : '')(isMain(x) ? tagsOf(x).filter(k => k !== inKey) : [])}
    <h4 style="font-size:15px;margin-top:16px">Its journey · ${plural(x.v, 'visit')}</h4>
    ${x.h.length ? answerStrip(x) + `<ol class="visits">${x.h.map((h, i) => `<li class="${h[3] ? (h[3] === x.key ? 'c' : 'w') : ''}">Visit ${i + 1}: ${h[6].length > 1 || (h[6].length && h[4] === 'viewed_only') ? `${plural(h[6].length, 'click')}, left on ${h[3] ? '<b>' + h[3] + '</b>' + (h[3] === x.key ? ' ✓' : ' ✗') : 'blank'}` : act(h)}${h[5] ? ' · marked for review' : ''}<small>at ${hms(h[0])} · ${h[1]}s</small>
      ${h[6].length > 1 || (h[6].length && h[4] === 'viewed_only') ? `<div class="clicks">${h[6].map(c => `<div class="${c[3] ? (c[3] === x.key ? 'ok' : 'no') : ''}"><span>${hms(c[0])}</span>${c[1] === 'pick' ? `picked <b>${c[3]}</b>` : c[1] === 'change' ? `changed <b>${c[2]} → ${c[3]}</b>` : `cleared ${c[2]}`}${c[3] ? (c[3] === x.key ? ' <em>✓ correct</em>' : ' ✗') : ''}</div>`).join('')}</div>` : ''}</li>`).join('')}</ol>` : '<p class="lead">Never opened.</p>'}`;
}
/* ═════ 8. trend, to-do, notes ═════ */
function renderTrend() {
  const W = 640, H = 266, L = 46, R = 500, top = 22, bot = 210, tg = S.targets.map(c => D.tests.map(t => cut(c, t))).filter(a => a[0]);
  const vals = D.tests.map(t => t.score.total).concat(tg.flat().map(c => c.cutoff), D.tests.map(t => t.potential.total));
  const lo = Math.floor((Math.min(...vals) - 20) / 20) * 20, hi = Math.ceil((Math.max(...vals) + 10) / 20) * 20;
  const x = i => L + 34 + (R - L - 68) * (D.tests.length === 1 ? .5 : i / (D.tests.length - 1)), y = v => bot - (bot - top) * (v - lo) / (hi - lo);
  let g = '';
  for (let v = lo; v <= hi; v += 20) g += `<line x1="${L}" x2="${R + 10}" y1="${y(v)}" y2="${y(v)}" stroke="var(--c-ece6d8)"/><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end" font-size="11" fill="var(--c-85888f)">${v}</text>`;
  const below = (a, k) => tg.some(b => b !== a && b[k].cutoff > a[k].cutoff && y(a[k].cutoff) - y(b[k].cutoff) < 13);
  const nT = D.tests.length, edge = k => k <= 0 ? L : k >= nT ? R + 10 : (x(k - 1) + x(k)) / 2, ends = [];
  tg.map((a, i) => [a, i, y(a[nT - 1].cutoff)]).sort((a, b) => a[2] - b[2]).forEach(([a, i, ly]) => { ends.push(Math.max(ly, ends.length ? ends[ends.length - 1] + 15 : 0));
    g += `<path d="${a.map((c, k) => `${k ? 'L' : 'M'}${edge(k)} ${y(c.cutoff)} L${edge(k + 1)} ${y(c.cutoff)}`).join(' ')}" fill="none" stroke="${CAP[i]}" stroke-width="2" stroke-dasharray="6 5"/>${a.slice(0, -1).map((c, k) => `<text x="${edge(k) + 5}" y="${y(c.cutoff) + (below(a, k) ? 13 : -5)}" font-size="11" font-family="Bahnschrift,sans-serif" fill="var(--c-5a5e67)" stroke="var(--c-fbf8f1)" stroke-width="3.5" paint-order="stroke">${c.cutoff}</text>`).join('')}
      <text x="${R + 16}" y="${ends[ends.length - 1] + 4}" font-size="12" fill="var(--c-23262d)">${a[0].campus} ${a[0].short} <tspan fill="var(--c-5a5e67)">${a[nT - 1].cutoff}</tspan></text>`; });
  g += `<path d="${D.tests.map((t, i) => (i ? 'L' : 'M') + x(i) + ' ' + y(t.potential.total)).join('')}" fill="none" stroke="var(--c-2e7a4b)" stroke-width="2" stroke-dasharray="3 4"/>`;
  { const k = D.tests.length - 1, pv = D.tests[k].potential.total, off = [-9, 18].map(o => [o, Math.min(...tg.map(a => Math.abs(y(a[k].cutoff) - (y(pv) + o - 5))), Math.abs(y(D.tests[k].score.total) - (y(pv) + o - 5)))]).sort((a, b) => b[1] - a[1])[0][0]; g += `<text x="${x(k)}" y="${y(pv) + off}" text-anchor="middle" ${HAND} font-size="15" fill="var(--c-2e7a4b)" stroke="var(--c-fbf8f1)" stroke-width="4" paint-order="stroke">potential ${pv}</text>`; }
  g += `<path d="${D.tests.map((t, i) => (i ? 'L' : 'M') + x(i) + ' ' + y(t.score.total)).join('')}" fill="none" stroke="var(--c-23262d)" stroke-width="2.2"/>`;
  D.tests.forEach((t, i) => {
    const on = t.mock === S.mock, pr = predict(t.score.total, t);
    g += `<circle cx="${x(i)}" cy="${y(t.score.total)}" r="14" fill="transparent" style="cursor:pointer" data-mock="${t.mock}" data-tip="<b>Mock ${t.mock}</b> · ${dt(t.date)}<br>Score <b>${t.score.total}</b> · potential ${t.potential.total}<br>Accuracy ${pct(t.score.acc)} · ${pr.best ? `cleared ${pr.best.campus} ${pr.best.short}` : 'no cutoff cleared'} (${t.year})"/>
      <circle cx="${x(i)}" cy="${y(t.score.total)}" r="${on ? 7 : 5}" fill="${on ? 'var(--c-c0392b)' : 'var(--c-23262d)'}" stroke="var(--c-fbf8f1)" stroke-width="2" pointer-events="none"/>
      <text x="${x(i)}" y="${y(t.score.total) + 22}" text-anchor="middle" font-family="Bahnschrift,sans-serif" font-size="14" font-weight="600" fill="var(--c-23262d)" stroke="var(--c-fbf8f1)" stroke-width="4" paint-order="stroke" pointer-events="none">${t.score.total}</text>
      <text x="${x(i)}" y="${bot + 18}" text-anchor="middle" font-size="12" fill="${on ? 'var(--c-23262d)' : 'var(--c-85888f)'}">Mock ${t.mock}</text>
      <text x="${x(i)}" y="${bot + 34}" text-anchor="middle" font-size="11" fill="var(--c-85888f)">${pct(t.score.acc)} acc</text>
      <text x="${x(i)}" y="${bot + 49}" text-anchor="middle" font-size="11" fill="var(--c-85888f)">${t.year} paper</text>`;
  });
  const first = D.tests[0].score.total, last = D.tests[D.tests.length - 1].score.total;
  $('#trend').innerHTML = `<h4>Your score vs your dream colleges</h4><p class="lead">${D.tests.length < 2 ? 'Your first point.' : `<b>${D.tests.map(t => t.score.total).join(' → ')}</b>: ${last > first ? `up ${last - first}` : last < first ? `down ${first - last}` : 'level'} over ${D.tests.length} mocks.`} Each mock is set against the cutoffs of its own paper’s year, so the coloured lines step. The dotted green line is your score with the fixable leaks plugged.</p>
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Score across mocks against target cutoffs">${g}</svg>`;
}
function renderNotes() {
  const t = T(), key = 'notes.' + t.attempt;
  $('#notes').innerHTML = `<h4>My notes from Mock ${t.mock}</h4><p class="small" style="margin:0 0 6px">Write up to 3. They stay on this device.</p><textarea id="noteTxt" placeholder="1. …">${store.get(key, '')}</textarea>`;
  $('#noteTxt').oninput = e => store.set(key, e.target.value);
}
function addNote(txt) { const key = 'notes.' + T().attempt, cur = store.get(key, ''); if (cur.includes(txt)) { toast('Already in your notes.'); return; } store.set(key, (cur ? cur.trimEnd() + '\n' : '') + '• ' + txt); renderNotes(); toast('Saved to your notes.'); }

/* ═════ 0. the one-minute check-in. The clicks show what happened, only the student knows why. Every answer goes back into applyGuesses(), so the whole page follows ═════ */
const GUT = [[0, 99, 'Under 100'], [100, 149], [150, 199], [200, 249], [250, 299], [300, 349], [350, 450, '350+']], gutL = g => g[2] || `${g[0]}–${g[1]}`;
const FEEL = { slip: ['Silly mistakes', 'I knew these', 'silly mistakes'], stuck: ['Stuck on long questions', 'I could not let go', 'long fights'], rush: ['Ran out of time', 'Some never got a fair try', 'running out of time'], nerv: ['Nervous at the start', 'Took time to settle', 'a shaky start'], tired: ['Tired by the end', 'My head gave up', 'a tired finish'], fine: ['Nothing much', 'It went fine', 'nothing big'] };
const PLAN = { two: ['Two rounds', 'Easy ones first, then came back for the rest'], one: ['One go', 'Finished each question before the next'], best: ['Strong subjects first', 'Weak ones at the end'], none: ['No real plan', 'Went with the flow'] };
const SLIP = { read: ['Misread it', 'misreading the question', 'Read the last line twice and ask “what do they want?” before you see the options.'], slip: ['Calculation mistake', 'calculation mistakes', 'Redo your last step once before you click.'], hurry: ['Went too fast', 'going too fast', 'Reread once before you click, even on the easy ones. You have the time.'] };
const DOUBT = { pick: ['Picked one and moved on', 'Took the chance'], mark: ['Marked it for later', 'Planned to come back'], leave: ['Left it blank', 'Didn’t want the −1'], fight: ['Kept solving till I was sure', 'However long it took'] };
const REDO = { all: ['Yes, most of them', 'Found out why each one went wrong'], few: ['A few of them', 'Only some subjects'], no: ['Not really', 'Saw the score and moved on'] };
const WHYS = { slip: ['Silly mistake', 'silly'], read: ['Misread it', 'misread'], hurry: ['Rushed it', 'rushed'], dk: ['Didn’t know', 'concept'] }, STUDY = ['Physics', 'Chemistry', 'Mathematics'];
/* nobody remembers question numbers after three hours. So the check-in only asks what a student does remember: the plan, the last stretch, the feeling, the chapters */
function ckLists(t) {
  const by = {}; t.sheet.filter(x => isMain(x) && STUDY.includes(x.sec)).forEach(x => { const c = by[x.ch] = by[x.ch] || { ch: x.ch, sec: x.sec, n: 0, r: 0, no: 0 }; c.n++; c.r += x.st === 'correct' && !x.gx; c.no += !isAns(x) || x.gx; });
  const p = D.tests[t.mock - 2], old = new Set([...(ckOf(t).ch || []), ...(p && ckOf(p).ch || [])]), all = Object.values(by).sort((a, b) => old.has(b.ch) - old.has(a.ch) || (b.n - b.r) - (a.n - a.r) || b.no - a.no);
  return { all, C: all.filter(c => old.has(c.ch) || 2 * c.r <= c.n).slice(0, 8), old };
}
/* gut score against the real one */
function gutOf(t) {
  const g = ckOf(t).gut; if (g == null || !GUT[g]) return null;
  const [lo, hi] = GUT[g], s = t.score.total, off = s < lo ? lo - s : s > hi ? hi - s : 0, sure = t.sheet.filter(getSet('sure').fn).length;
  return { g, label: gutL(GUT[g]), off, sure, kind: off > 10 ? 'over' : off < -10 ? 'under' : 'right' };
}
const firstAt = x => { for (const h of x.h) for (const e of h[6]) if (e[3]) return e[0]; return null; };
/* the plan they had against the way they really moved */
function planOf(t) {
  const p = ckOf(t).plan; if (!PLAN[p]) return null;
  const z = r2Of(t), ours = z.back >= 6 && z.lost <= z.back ? 'two' : z.left >= 8 && z.lost > z.back ? 'half' : 'one', won = `came back for ${z.back} and got ${z.right} right: <b>${sg(z.marks)}</b> in ${Math.max(1, Math.round(z.min))} min`, left = `You left <b>${z.left}</b> on the first look`, lost = `${z.lost} ended as guesses or blanks`;
  const S = { go: '#roundCard', goL: 'Your second round' }, o = t.overtime.n, good = t.score.blank <= 5 && solvedAcc(t) >= .75;      // good = one go already works at this speed
  if (p === 'two') Object.assign(S, ours === 'two' ? { ok: 1, say: `${left}, ${won}.`, fix: z.marks <= 0 ? 'Keep the two rounds, but go back only to the ones you nearly had.' : z.lost >= 3 && t.call.verdict !== 'right_go' ? `Keep it, and start round 2 ten minutes earlier. ${z.lost} you left never got a real second try.` : 'Same plan again. It pays you.' }
    : ours === 'half' ? { half: 1, say: `${left}, but ${z.back ? `only ${z.back} got a real second try` : 'none got a real second try'}. ${lost}.`, fix: 'See all 130 by 2:15, so round 2 gets 25 minutes.' } : { say: `${z.left ? `You left only <b>${z.left}</b> on the first look` : 'You left nothing on the first look'}. That is closer to one go.`, fix: good ? 'One go works at your speed. Keep it.' : `${lookRule(t)} That is what makes a round 2.` });
  else if (p === 'one') Object.assign(S, ours === 'one' ? { ok: 1, say: `You solved almost everything on the first look${o ? `, and ${plural(o, 'question')} ran past your limit` : ''}.`, fix: good ? `It works at your speed. Keep it, and stop long ones at your limit: ${byPace(t, 'stop')}.` : `Try two rounds once. ${lookRule(t)}` }
    : ours === 'half' ? { half: 1, say: `${left}. ${z.back ? `${z.back} got a second try, ` : ''}${lost}.`, fix: 'Plan a real second round. Keep 25 minutes for it.' } : { say: `It was really two rounds. ${left}, ${won}.`, fix: z.marks > 0 ? 'It worked, so do it on purpose next time.' : 'If you go back, go to the ones you nearly had.' });
  else if (p === 'best') {
    const O = t.order.split('>').map(x => x.trim()), V = t.speed.filter(x => x.minutes > 1).sort((a, b) => b.per_min - a.per_min).map(x => x.section), a = V.indexOf(O[0]) + 1, w = V[V.length - 1], b = O.indexOf(w) + 1, th = ['', 'best', '2nd best', '3rd best', '4th best', 'slowest'][a] || 'slowest';
    const early = a > 0 && a <= 2, late = b >= O.length - 1; S.go = '#routeCard'; S.goL = 'Your route'; S.ok = +(early && late); S.half = +(early !== late);
    S.say = `You opened with ${O[0]}, your ${th} for marks per minute.${w === O[0] ? '' : ` ${w}, your slowest, came ${b === O.length ? 'last' : b === O.length - 1 ? 'near the end' : `${['', 'first', '2nd', '3rd', '4th'][b]} of ${O.length}`}.`}${ours === 'two' && z.marks > 0 ? ` You also did a second round, worth ${sg(z.marks)}.` : ''}`;
    S.fix = early && late ? 'Keep this order.' + (ours === 'two' || good ? '' : ' Now add a second round for the long ones.') : `Open with ${V.slice(0, 2).join(' or ')}. ${w} goes last.`; }
  else Object.assign(S, { na: 1, say: ours === 'two' ? `Still, you did two rounds. ${left}, ${won}.` : ours === 'half' ? `${left}, and ${lost}.` : `You solved almost everything on the first look${o ? `, and ${plural(o, 'question')} ran past your limit` : ''}.`, fix: ours === 'two' ? (z.marks > 0 ? 'Make it your plan: quick ones first, then a second round.' : 'Make it a plan: quick ones first, then go back only to the ones you nearly had.') : ours === 'one' && good ? `It worked. Make it your plan: one go, long ones stopped at your limit (${byPace(t, 'stop')}).` : 'Pick this one before you start: quick ones first, all 130 seen by 2:15, then the rest.' });
  return { p, ours, name: PLAN[p][0], ...S };
}
const s0 = v => Math.abs(v) < .05 ? '0' : s1(v);
/* two options left and not sure: the moment that decides most negative marks. A pick is worth +1 there, a blind one 0 */
function doubtOf(t) {
  const d = ckOf(t).doubt; if (!DOUBT[d]) return null;
  const left = t.sheet.filter(getSet('leftb').fn).length, m = t.marked, nv = m.never.length, o = t.overtime, S = { go: '#c-diff', goL: 'When a guess is worth it' }, pay = o.pace_extra >= o.pace_normal;
  if (d === 'pick') Object.assign(S, left >= 3 ? { half: 1, say: `Right call: with 2 options out, a pick is worth <b>+1</b> on average. But <b>${left}</b> you worked on still stayed blank.`, fix: 'Do it every time. 2 options out? Answer it.', go: 'leftb', goL: `The ${left} you left` } : { ok: 1, say: `Right call: with 2 options out, a pick is worth <b>+1</b> on average. ${left ? `Only ${left} you worked on stayed blank.` : 'Nothing you worked on stayed blank.'}`, fix: 'Keep it for 2 options out. With no idea at all, a pick is worth 0.' });
  else if (d === 'mark') Object.assign(S, { go: '#c-marked', goL: 'Your marked ones', fix: 'Tick your best pick while you mark it. If time runs out, it still counts.' }, !m.n ? { say: 'You marked none this time.' } : nv ? { ok: +(nv <= m.n / 4), half: +(nv > m.n / 4 && nv <= .6 * m.n), say: `You marked <b>${m.n}</b>, and ${nv === m.n ? 'reopened none of them' : `never reopened <b>${nv}</b>`}.` } : { ok: 1, say: `You marked <b>${m.n}</b> and went back to all of them. ${m.right} came right.` });
  else if (d === 'leave') Object.assign(S, { ok: +(left >= 3), say: left >= 3 ? `<b>${left}</b> you worked on stayed blank. Each one that was down to 2 options was worth about <b>+1</b>.` : `${left ? `Only ${left} you worked on` : 'Nothing you worked on'} stayed blank. You answered more than you remember.`, fix: '2 options out? Answer it. A blank is 0, a pick there is +1 on average.' }, left ? { go: 'leftb', goL: left === 1 ? 'The one you left' : `The ${left} you left` } : {});
  else Object.assign(S, { go: '#c-over', goL: 'Your long fights', ok: +(o.freed_min >= 8), half: +(o.freed_min >= 4 && o.freed_min < 8) }, o.freed_min >= 4 ? { say: `${plural(o.n, 'long fight')} took <b>${o.freed_min} min</b> past the limit, at ${s0(o.pace_extra)} marks a minute. Your normal is ${s0(o.pace_normal)}.`, fix: pay && t.score.blank >= 15 ? `They pay, but ${t.score.blank} questions stayed blank. Quick ones first, long fights after.` : pay ? `It pays you, so keep it. Just stop at your limit: ${byPace(t, 'stop')}.` : `Down to 2 options at your limit (${byPace(t, 'stop')})? Pick the better one, mark it, move.` } : { say: `Only ${o.freed_min} min went past the limit. You moved on faster than you remember.`, fix: 'Keep that pace.' });
  return { d, name: DOUBT[d][0], ...S };
}
/* chapters that cost marks last mock and were asked again: clean now, or the same story? Counts only, because one mock is too little for a trend */
function againOf(t) {
  const p = D.tests[t.mock - 2]; if (!p) return null;
  const by = z => { const k = {}; z.sheet.filter(x => isMain(x) && !t.nys.has(x.ch)).forEach(x => { const c = k[x.ch] = k[x.ch] || { ch: x.ch, sec: x.sec, n: 0, bad: 0, lost: 0 }; c.n++; if (x.st !== 'correct') { c.bad++; c.lost += x.st === 'wrong' ? 4 : 3; } }); return k; };
  const a = by(p), b = by(t), L = Object.values(b).filter(c => a[c.ch] && a[c.ch].lost).map(c => ({ ...c, was: a[c.ch] })), again = L.filter(c => c.lost).sort((x, y) => (y.lost + y.was.lost) - (x.lost + x.was.lost) || y.lost - x.lost);
  return { p, n: L.length, clean: L.filter(c => !c.lost).sort((x, y) => y.was.lost - x.was.lost), again, lost: sum(again, c => c.lost) };
}
function redoOf(t) {
  const r = ckOf(t).redo, A = REDO[r] && againOf(t); if (!A || !A.n) return null;
  const top = list2(A.again.slice(0, 2).map(c => c.ch)), k = A.again.length;
  return { r, na: 1, name: REDO[r][0], A, say: `${plural(A.n, 'chapter')} from Mock ${A.p.mock}’s mistakes came again: <b>${A.clean.length}</b> clean now, <b>${k}</b> cost you marks again${k ? ` (−${A.lost})` : ''}.`, go: '#againCard', goL: 'Did they come back?',
    fix: !k ? 'Do the same with this mock’s wrong ones.' : r === 'all' ? 'Solve them once more after two days, with the solution closed.' : `${r === 'few' ? 'Do all of them this time' : 'Solve every wrong one again first'}. Start with ${top}.` };
}
/* the last stretch. What we can ask depends on what happened there */
function endAsk(t) {
  const r = t.rush, b = t.bonus, C = t.call, M = t.sheet.filter(isMain), bl = M.filter(isBlank), n = bl.length, B = [...t.bursts].sort((x, y) => y.n - x.n)[0], G = M.filter(x => isAns(x) && x.g);
  const span = (n, s) => { const v = n * s; return v < 55 ? 'under a minute' : v < 90 ? 'about a minute' : `about ${Math.round(v / 60)} minutes`; };
  const most = qs => { const k = {}; qs.forEach(q => { const s = t.sheet[q - 1].sec; k[s] = (k[s] || 0) + 1; }); const [s, v] = Object.entries(k).sort((x, y) => y[1] - x[1])[0]; return qs.length > 2 && v * 2 > qs.length ? `, ${v === qs.length ? 'all' : 'mostly'} ${s}` : ''; };
  if (r) return { kind: 'rush', qs: r.qs, h: b.unlocked ? 'Did you guess to open the bonus?' : 'Were you guessing to open the bonus?', sub: `At ${r.start.slice(0, 4)}, with ${Math.round(r.mins_left)} min left, you filled ${r.n} answers in ${span(r.n, r.avg_sec)}${most(r.qs)}. ${b.unlocked ? 'Then the bonus opened.' : n ? `${n} stayed blank, so the bonus never opened.` : 'But you never went into the bonus.'}`,
    opts: { yes: ['Yes, to open the bonus', b.unlocked ? 'Quick guesses to finish all 130' : 'But it didn’t work out'], guess: ['Guessed, but not for the bonus', 'Just didn’t want blanks'], no: ['No, I had solved them', 'Only marked them late'] } };
  if (B && B.n >= 8) return { kind: 'early', qs: B.qs, B, h: `What happened around ${B.clock}?`, sub: `You filled ${B.n} answers in ${span(B.n, B.avg_sec)}${most(B.qs)}, with ${hleft(Math.round(B.sec / 60))} still left.`, opts: { quit: ['I gave up on them', 'They looked too hard'], yes: ['I wanted the bonus early', 'So I guessed the rest'], no: ['No, I had solved them', 'Only marked them together'] } };
  if (!b.unlocked && n > 15) return { kind: 'blank', n, un: bl.filter(x => !x.h.length).length, h: `${n} questions stayed blank. Mostly why?`, sub: 'Go with the biggest reason.', opts: { time: ['Never really got to them', 'Time went elsewhere'], dk: ['Didn’t know how', 'Looked, then left'], fear: ['Had an idea, but not sure', 'Didn’t want to risk −1'] } };
  if (!b.unlocked) return { kind: 'locked', n, h: n ? 'The bonus never opened. What happened?' : 'You finished all 130 but skipped the bonus. Why?', sub: n ? `${plural(n, 'question')} ${n === 1 ? 'was' : 'were'} still blank at the bell. ${n === 1 ? 'That' : 'Even one'} keeps it locked.` : 'It was open to you. Any reason is fine.',
    opts: n ? { fear: ['I didn’t want to guess', 'Scared of the −1'], late: ['I thought of it too late', 'No time left by then'], still: ['I was still solving', 'My own paper came first'], forgot: ['I forgot about it', 'Or didn’t know all 130 must be done'] } : { fear: ['Scared of losing marks', 'The bonus has −1 too'], late: ['No time left', 'Finished just before the bell'], still: ['I was rechecking', 'My own paper came first'], forgot: ['I forgot about it', 'Or didn’t know it was open'] } };
  if (G.length >= 3) return { kind: 'quick', qs: G.map(x => x.n), h: 'Did you guess a few to open the bonus?', sub: `${G.length} answers went in within seconds${most(G.map(x => x.n))}. The bonus opened at ${cmin(b.opened_min)}.`, opts: { yes: ['Yes, to open the bonus', 'Quick guesses to finish all 130'], guess: ['Guessed, but not for the bonus', 'Just didn’t want blanks'], no: ['No, I had solved them', 'They were quick ones'] } };
  return { kind: 'time', h: `You opened the bonus at ${cmin(b.opened_min)}. Right time?`, sub: 'All 130 were done, no guessing. Think of how it felt.', opts: { right: ['Right time', 'My own paper was done'], early: ['Too early', 'I wanted to check a few more'], late: ['Too late', 'The bonus felt rushed'] } };
}
const endVal = t => t.rush ? store.get('ans.' + t.attempt, null) : ckOf(t).end || null;      // the bonus card asks the same thing, so both share one answer
function endOf(t) {
  if (!(ckOf(t).did || []).includes('end')) return null;
  const A = endAsk(t), v = endVal(t); if (!A.opts[v]) return null;
  const C = t.call, a = C.at, b = t.bonus, V = callOf(t), want = ['missed', 'must_try'].includes(C.verdict), skip = C.verdict === 'skip', o = { v, kind: A.kind, name: A.opts[v][0].replace(/^(Yes|No), /, ''), go: '#callCard', goL: 'The bonus decision', fix: V.rule, rule: 1 };
  const own = fix => { o.fix = fix; o.rule = 0; }, half = 'If you can rule out 2 options, guess. That is worth +1 on average.', Q = A.qs ? A.qs.map(n => t.sheet[n - 1]) : [], ok = Q.filter(x => x.st === 'correct').length, net = sum(Q, x => x.m), worth = want ? ` The bonus was worth about <b>${sg(C.go ? C.go.jump : a.jump)}</b> to you.` : skip ? ` At ${p100(C.today)}% the bonus is not for you yet, so you lost little.` : '';
  if (A.qs) {
    if (v === 'no') { o.ok = 0; o.head = `You solved those ${Q.length}`; o.say = `We took them for guesses. They count as solved now: ${ok} of ${Q.length} right.`; own(2 * ok < Q.length ? 'Mark each answer as you solve it. A rush at the end costs you.' : 'Mark each answer as you solve it, so nothing waits for the end.'); o.go = '#bonusCard'; o.goL = 'Those quick answers'; return o; }
    o.ok = 1; o.head = v === 'quit' ? `You gave up on ${Q.length}` : v === 'yes' ? `You guessed ${Q.length} to open the bonus` : `You guessed ${Q.length}, not for the bonus`;
    if (v === 'quit') o.say = `They gave <b>${sg(net)}</b>. You get ${pct(solvedAcc(t))} right when you really solve${C.redo ? `, so ${C.redo.solve < Q.length ? `trying ${C.redo.solve} of them` : 'really trying them'} was worth about <b>${sg(C.stay)}</b>` : ''}.`;
    else if (v === 'guess') { o.say = `They gave <b>${sg(net)}</b>. A blind guess is worth 0 on average.`; own(half + ' No idea at all? Only as the last step before the bonus.'); }
    else if (b.unlocked) o.say = `Guesses <b>${sg(net)}</b>, bonus <b>${sg(b.marks)}</b>. ${net + b.marks <= (b.alt ?? 0) + 2 ? 'The move didn’t pay this time.' : C.verdict === 'wrong_go' ? 'It came out ahead, but your own paper still had easier marks.' : 'The move paid.'}`;
    else { o.say = `The guesses gave <b>${sg(net)}</b>${b.blanks_left ? `, and ${plural(b.blanks_left, 'blank')} kept it shut` : ', and you never went in'}.${skip ? worth : ''}`; if (!skip && !C.redo && b.blanks_left) own(`Decide by ${cmin(C.latest)}: fill every blank and go in, or keep solving.`); }
    return o;
  }
  o.head = `You said: ${o.name[0].toLowerCase() === 'i' && o.name[1] === ' ' ? o.name : o.name[0].toLowerCase() + o.name.slice(1)}`; o.na = 1;
  if (A.kind === 'blank') { const seen = A.n - A.un, ours = A.un * 2 > A.n ? 'time' : 'dk', K = {}; t.sheet.filter(x => isMain(x) && isBlank(x)).forEach(x => K[x.ch] = (K[x.ch] || 0) + 1 + STUDY.includes(x.sec) / 2); const chs = Object.entries(K).sort((x, y) => y[1] - x[1]).slice(0, 2).map(x => x[0]); o.go = 'blank'; o.goL = `The ${A.n} blanks`;
    if (v === 'fear') { o.say = `No idea at all is worth 0 on average, so leaving those is fine. But with 2 options ruled out, a guess is worth <b>+1</b>.`; own('Ruled out 2 options? Answer it.'); }
    else { o.na = 0; o.ok = +(v === ours); o.say = ours === 'time' ? `<b>${A.un} of the ${A.n}</b> were never opened.` : A.un ? `You opened <b>${seen} of the ${A.n}</b> and moved on.` : `You opened <b>all ${A.n}</b> and moved on.`; own(ours === 'time' ? `Quick ones first, everywhere. Leave any question at your limit: ${byPace(t, 'stop')}.` : v === 'time' ? 'Leave long ones sooner, so there is time to come back.' : `Learn the basics first: ${chs.join(', ')}.`); } }
  else if (A.kind === 'locked') {
    if (v === 'fear') { o.say = A.n ? `Guessing ${A.n === 1 ? 'it' : `those ${A.n}`} costs −${A.n} at worst and 0 on average.${worth}` : `At ${p100(C.p)}% accuracy a bonus question gives about ${s1(C.each)} marks, even with the −1.${worth}`; if (want) own(A.n ? 'All seen and new answers dry up? Guess the last few and open it.' : `All 130 done? Go in by ${cmin(C.latest)}.`); else if (A.n && !C.redo) own(half); }
    else if (v === 'late') { o.say = C.seen110 ? `All 12 still fitted until <b>${cmin(C.latest)}</b>.${worth}` : `There was no room for it this time.${worth}`; if (!skip && C.verdict !== 'slow') own(A.n ? 'Look at the clock at 2:30. Count your blanks and decide.' : `All 130 done? Go in by ${cmin(C.latest)}.`); }
    else if (v === 'forgot') { o.say = A.n ? `The 12 bonus questions open only when all 130 are answered.${worth}` : `Once all 130 are answered, 12 bonus questions open.${worth}`; if (want || !skip) own(A.n ? 'At 2:30, count your blanks. Few left and nothing new coming? Fill them and go.' : `All 130 done? Go in by ${cmin(C.latest)}.`); }
    else { o.na = 0; o.ok = +!want; o.say = want ? `Your paper had slowed down by <b>${cmin(C.go ? C.go.min : a.min)}</b>. After that it gave ${sg(a.after)}.${worth}` : skip ? `Good call.${worth}` : `Good call. ${a.new >= 3 ? `${plural(a.new, 'new answer')} came in the 10 minutes before ${cmin(a.min)}.` : 'Your own paper was worth more.'}`; } }
  else { const early = C.verdict !== 'right_go'; o.na = 0; const got = `It gave <b>${sg(b.marks)}</b>, ${b.correct} of ${b.attempted} right.`;
    if (v === 'right') { o.ok = +!early; o.say = early ? `Your own paper was still paying: ${plural(a.new, 'new answer')} in the 10 minutes before.` : got; if (!early && b.attempted < 12) { o.say += ` ${12 - b.attempted} never got a try.`; own(`A little earlier, by ${cmin(C.latest)}, and all 12 fit.`); } }
    else if (v === 'early') { o.ok = +early; o.say = early ? `Yes. You were still getting ${plural(a.new, 'new answer')} every 10 minutes.` : a.dry ? `It was time: new answers had slowed to ${a.new} in 10 minutes. ${got}` : `Nothing was blank, and at ${p100(C.today)}% there is no reason to wait. ${got}`; }
    else { o.ok = +(b.attempted < 12); o.say = b.attempted < 12 ? `${plural(12 - b.attempted, 'bonus question')} never got a try. ${got}` : `You still tried all 12. ${got}`; if (b.attempted < 12) own(`Open it by ${cmin(C.latest)}, so all 12 fit.`); } }
  return o;
}
/* what the clicks say about each feeling. Later questions can be harder, so accuracy is compared after allowing for how the class did on the same ones */
function clicksOf(t) {
  const A = t.sheet.filter(x => isMain(x) && isAns(x) && !x.gx).map(x => [firstAt(x), x]).filter(a => a[0] != null);
  const part = f => { const q = A.filter(a => f(a[0])).map(a => a[1]), n = q.length || 1; return { n: q.length, acc: q.filter(x => x.st === 'correct').length / n, exp: sum(q, x => x.coh) / n / 100 }; };
  const s1_ = part(s => s < 1800), s2 = part(s => s >= 1800), e1 = part(s => s < 7200), e2 = part(s => s >= 7200), dip = (a, b) => a.n >= 6 && b.n >= 6 ? (b.acc - b.exp) - (a.acc - a.exp) : 0;
  const o = t.overtime, M = t.sheet.filter(isMain), un = M.filter(x => !x.h.length).length, bl = M.filter(isBlank).length, late = pickOf(t).late.length, d1 = dip(s2, s1_), d2 = dip(e1, e2);
  const few = (a, w) => a.n < 6 ? (a.n ? `You only solved ${a.n} ${w}, too few to tell.` : `You solved nothing new ${w}.`) : null;
  const sl = t.sheet.filter(x => isMain(x) && x.st === 'wrong' && !x.gx && ['silly', 'misread', 'rushed'].includes(x.mt)).length, sk = SLIP[ckOf(t).slip];
  const R = {
    slip: { v: sl / 7, say: sl ? `<b>${plural(sl, 'wrong answer')}</b> ${sl === 1 ? 'was a silly mistake or a rushed click' : 'were silly mistakes or rushed clicks'}, not ${sl === 1 ? 'a gap' : 'gaps'}.${sk ? ` You said it is mostly ${sk[1]}.` : ''}` : 'We found no careless ones. Your wrong answers were hard or slow.', go: sl ? 'slips' : '#c-mist', goL: sl ? `The ${plural(sl, 'careless one')}` : 'Types of mistakes', fix: sk ? sk[2] : SLIP.read[2] },
    stuck: { v: o.freed_min / 14, say: `${plural(o.n, 'long fight')} took <b>${o.freed_min} min</b> past the limit.`, go: '#c-over', goL: 'Your long fights', fix: `At your limit (${byPace(t, 'stop')}), mark it and move on.` },
    rush: { v: Math.max(bl / 10, un / 5, late / 7), say: un >= 3 ? `<b>${un} questions</b> were never opened.` : bl >= 5 ? `<b>${bl} blank</b> at the bell.` : late >= 3 ? `You opened everything, but <b>${late} quick ones</b> waited past 2:00.` : `You saw all 130${t.first_look_min ? ` by <b>${cmin(t.first_look_min)}</b>` : ''}, ${bl ? plural(bl, 'blank') : 'nothing blank'}.`, go: '#pickCard', goL: 'Easy ones first?', fix: 'Round 1 is quick ones only. Anything long waits.' },
    nerv: { v: -d1 / .12, say: few(s1_, 'in the first 30 minutes') || `<b>${pct(s1_.acc)}</b> right in the first 30 minutes, ${pct(s2.acc)} after that.`, go: '#phaseCard', goL: 'Your first 30 minutes', fix: `Open with 5 easy ones from ${t.speed.filter(s => s.minutes > 1).sort((a, b) => b.per_min - a.per_min)[0]?.section || 'your best subject'}. No clock till they are done.` },
    tired: { v: -d2 / .12, say: few(e2, 'after 2:00') || `<b>${pct(e2.acc)}</b> right after 2:00, ${pct(e1.acc)} before.`, go: '#phaseCard', goL: 'Hour by hour', fix: 'Give full 3-hour mocks at your exam slot. At 2:00, close your eyes for 20 seconds.' },
  };
  const top = Object.entries(R).sort((a, b) => b[1].v - a[1].v)[0], ours = top[1].v >= 1 ? top[0] : 'fine';
  const lead = story(t)[0];      // nothing in the clicks: point to the biggest leak on the page instead
  R.fine = { v: ours === 'fine' ? 1 : 0, say: lead ? `Your biggest leak: <b>${lead.title.replace(/\.$/, '')}</b>.` : 'No single thing stands out.', go: '#must', goL: 'What went wrong', fix: lead ? lead.fix : 'Keep the same routine.' };
  return { R, ours };
}
function feelOf(t) {
  const f = ckOf(t).feel; if (!FEEL[f]) return null;
  const { R, ours } = clicksOf(t), ok = R[f].v >= .8, half = !ok && f !== 'fine' && R[f].v >= .5, tip = ok || half ? R[f] : R[ours];
  return { f, ours, ok, half, tip, me: R[f], us: R[ours], name: FEEL[f][0], verdict: ok ? 'Your clicks agree.' : half ? 'Your clicks agree, partly.' : 'Your clicks don’t show it.' };
}
/* chapters still pending: what they cost, and whether trying them was worth it */
function pendingOf(t) {
  if (!t.nys.size) return null;
  const X = t.sheet.filter(x => x.nys), S_ = t.sheet.filter(x => isMain(x) && !x.nys && isAns(x) && !x.gx), min = sum(X, x => x.t) / 60, marks = sum(X, x => x.m), back = sum(X, x => Math.max(0, x.t - 20)) / 60;
  return { ch: [...t.nys], X, n: X.length, right: X.filter(x => x.st === 'correct').length, wrong: X.filter(x => x.st === 'wrong').length, min, marks, back, acc: S_.length ? S_.filter(x => x.st === 'correct').length / S_.length : 0, poor: min >= 3 && marks / min < .5 * t.score.main / Math.max(1, t.used_min) };
}
const hasInput = t => Object.keys(gStore(t)).length > 0 || !!store.get('ans.' + t.attempt, null) || !!ckOf(t).done || Object.keys(ckOf(t).why || {}).length > 0;
/* how many of their answers the clicks back up. A reason only they can know is not counted */
function agreeOf(t) { const L = [planOf(t), doubtOf(t), endOf(t), feelOf(t)].filter(o => o && !o.na); return { n: L.length, ok: L.filter(o => o.ok).length }; }
const agreeSay = a => !a.n ? '' : a.n === a.ok ? (a.n === 1 ? 'Your answer matches your clicks.' : 'Your memory matches your clicks.') : !a.ok ? (a.n === 1 ? 'Your clicks show something different.' : 'Your clicks tell a different story.') : `${a.ok} of your ${a.n} answers match your clicks.`;
const snapOf = t => ({ acc: solvedAcc(t), fix: t.potential.total - t.score.total, study: studyOf(t), top: (story(t)[0] || {}).title });

/* the strip above the score: invite before, edit and reset after */
function renderStrip() {
  const t = T(), c = ckOf(t), a = agreeOf(t), n = hasInput(t);
  $('#checkin').className = 'ckstrip' + (c.done ? ' on' : '');
  $('#checkin').innerHTML = c.done ? `<span class="hand">Checked by you</span><p>${agreeSay(a) || 'Your answers are part of this page now.'}${a.n ? ' <a href="#told">See both</a>' : ''}</p><button data-ck="open">Edit answers</button><button data-ck="reset" class="q0">Reset</button>`
    : `<span class="hand">Rested now?</span><p>${n ? 'You corrected a few things here.' : 'Tell us how it felt, and this analysis fits you better. Optional.'}</p><button data-ck="open">1-minute check-in</button>${hasInput(t) ? '<button data-ck="reset" class="q0">Reset</button>' : ''}`;
}
const lowI = s => s.replace(/\bI was\b/, 'you were').replace(/^./, c => c.toLowerCase());
/* what they said next to what the clicks say */
function renderFelt() {
  const t = T(), g = gutOf(t), P = planOf(t), e = endOf(t), f = feelOf(t), p = pendingOf(t), dq = doubtOf(t), rd = redoOf(t), box = $('#told'), C = [], pill = o => o.na ? '' : ` <span class="pill ${o.ok ? 'good' : 'meh'}">${o.ok ? 'clicks agree' : o.half ? 'clicks partly agree' : 'clicks differ'}</span>`;
  const link = (h, l) => h ? (h[0] === '#' ? `<a href="${h}">${l}</a>` : t.sheet.some(getSet(h).fn) ? `<button data-set="${h}">${l}</button>` : '') : '', row = (l, tag, h, say, fix, a, o) => C.push([o && (o.ok || o.na) ? 1 : 0, `<div><div><small>${l}</small>${tag}<h4>${h}</h4></div><p>${say} <span class="do"><b>Next mock:</b> ${fix}</span></p><nav>${a}</nav></div>`]);
  if (g) row('Your gut score', '', `You thought ${g.label.replace('Under', 'under')}. You got ${t.score.total}.`, g.kind === 'over' ? `At least <b>${g.off} lower</b> than it felt.${g.sure ? ` <b>${plural(g.sure, 'wrong answer')}</b> never gave you a doubt.` : ''}` : g.kind === 'under' ? 'You did <b>better than it felt</b>. A bad feeling in the hall is not a reason to start guessing.' : 'You read your own paper well.',
    g.kind === 'over' ? 'Mark even a small doubt, so your last 15 minutes go to the right ones.' : g.kind === 'under' ? 'Stay calm when it feels bad, and keep solving.' : ['skip', 'slow', 'redo'].includes(t.call.verdict) ? 'Use that feeling: when a question feels shaky, leave it and move on.' : 'Trust that feeling when you decide on the bonus.', g.kind === 'over' && g.sure ? link('sure', `The ${g.sure} you were sure of`) : link('#callCard', 'The bonus decision'));
  if (P) row('Your plan', pill(P), `You said: ${P.name.toLowerCase()}`, P.say, P.fix, link(P.go, P.goL), P);
  if (dq) row('Two options left', pill(dq), `You said: ${lowI(dq.name)}`, dq.say, dq.fix, link(dq.go, dq.goL), dq);
  if (e) row(e.kind === 'early' ? 'Halfway through' : 'The last stretch', e.v === 'no' ? ' <span class="pill meh">corrected</span>' : pill(e), e.head, e.say, e.fix, link(e.go, e.goL), e.v === 'no' ? 0 : e);
  if (f) row('What hurt the most', pill(f), `You said: ${f.name.toLowerCase()}`, f.f === 'fine' ? (f.ok ? `Your clicks look steady too. ${f.me.say}` : `It felt fine, but one thing cost you. ${f.us.say}`) : f.ok ? f.me.say : `${f.me.say}${f.ours !== 'fine' ? ` This cost you more: ${f.us.say.replace(/^You /, 'you ')}` : ` ${f.us.say}`}`, f.tip.fix, link(f.tip.go, f.tip.goL), f);
  if (rd) row(`Mistakes from Mock ${rd.A.p.mock}`, '', rd.r === 'no' ? 'You didn’t solve them again' : `You solved ${rd.r === 'all' ? 'most' : 'a few'} of them again`, rd.say, rd.fix, link(rd.go, rd.goL));
  if (p) row('Not studied yet', '', `${p.ch.slice(0, 3).join(', ')}${p.ch.length > 3 ? ` and ${p.ch.length - 3} more` : ''}`, `${plural(p.n, 'question')} came from ${p.ch.length === 1 ? 'it' : 'these'}: ${Math.round(p.min)} min for <b>${sg(p.marks)}</b>. Leave ${p.ch.length === 1 ? 'it' : 'them'} out and your accuracy is <b>${pct(p.acc)}</b>.`,
    p.poor ? `Skip ${p.ch.length === 1 ? 'it' : 'these'} on sight until you study ${p.ch.length === 1 ? 'the chapter' : 'them'}. That gives back about ${Math.max(1, Math.round(p.back))} min.` : 'You still made marks here. Try the easy ones, leave the rest.', link('nys', `The ${plural(p.n, 'question')}`));
  // what differs is worth reading first. The rest folds away, so the must-see insights stay close
  const O = C.length > 4 ? [...C.filter(c => !c[0]), ...C.filter(c => c[0])] : C, top = O.slice(0, 3), more = O.slice(3), wrap = L => `<div class="feltg">${L.map(c => c[1]).join('')}</div>`, was = box.querySelector('details');
  box.hidden = !C.length; box.innerHTML = C.length ? `<h3>Your answers, next to your clicks</h3>${more.length > 1 ? `${wrap(top)}<details class="more"${was && was.open ? ' open' : ''}><summary>${more.length} more of your answers</summary>${wrap(more)}</details>` : wrap(O)}` : '';
}

/* ── the check-in itself ── */
const TAPS = ['gut', 'plan', 'doubt', 'end', 'feel', 'redo'];      // one tap and on to the next
function ckOpen() {
  const t = T(), c = ckOf(t), L = ckLists(t);
  closeDrawer(); back = document.activeElement;
  S.ck = { i: 0, L, A: endAsk(t), steps: ['gut', 'plan', 'doubt', 'end', 'feel', (againOf(t) || {}).n >= 3 && 'redo', L.C.length && 'ch'].filter(Boolean), gut: c.gut ?? null, plan: c.plan || null, end: endVal(t), doubt: c.doubt || null, redo: c.redo || rtRedo(D.tests[t.mock - 2]), feel: c.feel || null, slip: c.slip || null, ch: new Set((c.ch || (D.tests[t.mock - 2] && ckOf(D.tests[t.mock - 2]).ch) || []).filter(h => L.all.some(z => z.ch === h))),
    did: new Set((c.did || []).filter(k => TAPS.includes(k) || k === 'ch')), edit: !!c.done };
  $('.wrap').inert = $('.bar').inert = true; document.documentElement.classList.add('ckon'); $('#ck').classList.add('on'); $('#ck').setAttribute('aria-hidden', 'false'); renderCk();
}
function ckClose() { S.ck = null; $('#ck').classList.remove('on'); $('#ck').setAttribute('aria-hidden', 'true'); $('.wrap').inert = $('.bar').inert = false; document.documentElement.classList.remove('ckon'); if (back && back !== document.body && back.isConnected) back.focus({ preventScroll: true }); else { const b = $('#checkin button'); if (b) b.focus({ preventScroll: true }); } back = null; }
function ckBody(k) {
  const c = S.ck, L = c.L, list = (O, k) => Object.entries(O).map(([v, [a, b]], i) => `<button class="ckopt" data-pick="${k}" data-v="${v}" aria-pressed="${c[k] === v}"><i>${'ABCDEF'[i]}</i><span><b>${a}</b><small>${b}</small></span></button>${k === 'feel' && v === 'slip' && c.feel === 'slip' ? `<div class="ckfu"><p>Mostly what?</p><div class="ckseg">${Object.entries(SLIP).map(([w, [l]]) => `<button data-pick="slip" data-v="${w}" aria-pressed="${c.slip === w}">${l}</button>`).join('')}</div></div>` : ''}`).join('');
  if (k === 'gut') return ['When you finished, what did you think you had scored?', '', `<div class="ckgut">${GUT.map((g, i) => `<button data-pick="gut" data-v="${i}" aria-pressed="${c.gut === i}">${gutL(g)}</button>`).join('')}</div>`];
  if (k === 'plan') return ['What was your strategy in this paper?', 'Pick the closest one.', `<div class="ckopts">${list(PLAN, 'plan')}</div>`];
  if (k === 'end') return [c.A.h, c.A.sub, `<div class="ckopts">${list(c.A.opts, 'end')}</div>`];
  if (k === 'feel') return ['What hurt you the most in there?', 'Go with your first feeling. We check it against your clicks.', `<div class="ckopts">${list(FEEL, 'feel')}</div>`];
  if (k === 'doubt') return ['Down to two options and not sure. What did you mostly do?', 'This is where −1s are made or saved.', `<div class="ckopts">${list(DOUBT, 'doubt')}</div>`];
  if (k === 'redo') return [`Did you solve your wrong questions from Mock ${T().mock - 1} again?`, rtRedo(D.tests[T().mock - 2]) && !ckOf(T()).redo ? 'Filled in from your retest here. Change it if you did more on paper.' : 'Be honest, nobody else sees this. We check if those mistakes came back.', `<div class="ckopts">${list(REDO, 'redo')}</div>`];
  const X = c.allch ? L.all : L.C;
  return ['Any of these you haven’t studied yet?', 'A wrong answer there is not a mistake. It is just pending.', `<div class="ckcs chs">${X.map(z => `<button class="ckc" data-ckch="${z.ch}" aria-pressed="${c.ch.has(z.ch)}">${z.ch}<small>${short(z.sec)}</small></button>`).join('')}</div>${!c.allch && L.all.length > L.C.length ? '<button class="linkbtn" data-ck="allch">Show every chapter</button>' : ''}`];
}
function renderCk(keep) {
  const c = S.ck, t = T(), k = c.steps[c.i], N = c.steps.length, el = $('#ck'), last = c.i === N - 1, scr = $('#ck .ckb') ? $('#ck .ckb').scrollTop : 0;
  if (c.res) { el.innerHTML = ckResult(); $('#ck h2').focus({ preventScroll: true }); return; }
  const [h, sub, body] = ckBody(k), tap = TAPS.includes(k), act = document.activeElement, sel = keep && act && el.contains(act) ? [...act.attributes].filter(a => a.name.startsWith('data-')).map(a => `[${a.name}="${a.value}"]`).join('') : '';
  const yes = c.ch.size ? `${c.ch.size === 1 ? 'This one is' : `These ${c.ch.size} are`} pending` : 'I’ve studied them all';
  el.innerHTML = `<div class="ckp paper"><div class="ckt"><span class="ckd" aria-label="Question ${c.i + 1} of ${N}">${c.steps.map((s, i) => `<i class="${i < c.i ? 'f' : i === c.i ? 'c' : ''}"></i>`).join('')}</span><button class="linkbtn" data-ck="quit">${c.edit ? 'Cancel' : c.did.size ? 'Skip the rest' : 'Close'}</button></div>
    <div class="ckb">${!c.i && !c.edit ? `<p class="ckhi"><b>Mock ${t.mock}, one quick look back.</b>${N} quick taps, about a minute. Your clicks show what happened. Only you know why.</p>` : ''}
    <h2 tabindex="-1" id="ckT">${h}</h2>${sub ? `<p class="cks">${sub}</p>` : ''}${body}</div>
    <div class="ckf">${c.i ? '<button class="linkbtn" data-ck="back">Back</button>' : '<span class="small">Stays on this device</span>'}<span></span>${tap && c[k] == null ? `<button class="linkbtn" data-ck="skip">${k === 'gut' ? 'No idea' : k === 'feel' ? 'Not sure' : 'Don’t remember'}</button>` : `${tap ? '' : '<button class="linkbtn" data-ck="skip">Not sure</button>'}<button class="ckgo" data-ck="next">${tap ? 'Next' : yes}</button>`}</div></div>`;
  const f = sel && $('#ck ' + sel); if (keep) { $('#ck .ckb').scrollTop = scr; if (f) f.focus({ preventScroll: true }); } else $('#ck h2').focus({ preventScroll: true });
}
function ckGo(skip) {
  const c = S.ck, k = c.steps[c.i]; clearTimeout(c.tm);
  if (skip) { c.did.delete(k); if (k !== 'ch') c[k] = null; } else c.did.add(k);
  if (c.i < c.steps.length - 1) { c.i++; renderCk(); } else ckFinish();
}
/* store what was answered, then let the page work itself out again */
function ckSave() {
  const t = T(), c = S.ck, m = gStore(t), a = t.attempt, inp = k => c.did.has(k), old = ckOf(t), had = k => (old.did || []).includes(k), qs = c.A.qs, v = inp('end') ? c.end : null;
  // the bonus answer also marks those quick answers as guessed or solved. The card on the page shares the same answer
  if (qs && (inp('end') || had('end'))) {
    qs.forEach(n => { if (!v || (t.rush && v === 'no')) delete m[n]; else m[n] = v === 'no' ? 'no' : 'bonus'; }); store.set('guess.' + a, m);
    if (t.rush) { store.set('ans.' + a, v); store.set('shift.' + a, v === 'yes' ? 'yes' : null); }
  }
  const keep = k => inp(k) ? c[k] : null;
  store.set('chk.' + a, { [c.did.size ? 'done' : 'skip']: 1, did: [...c.did], gut: keep('gut'), plan: keep('plan'), doubt: keep('doubt'), redo: keep('redo'), end: keep('end'), feel: keep('feel'), slip: inp('feel') && c.feel === 'slip' ? c.slip : null, why: old.why || {}, ch: inp('ch') ? [...c.ch] : [] });
  applyGuesses(t);
}
function ckFinish() {
  const t = T(), c = S.ck;
  if (!c.did.size) { ckSave(); ckClose(); render(); return; }
  applyGuesses(t, true); const was = snapOf(t), types = Object.fromEntries(t.sheet.map(x => [x.n, x.mt])); ckSave(); const now = snapOf(t);
  c.res = { was, now, types }; render(); renderCk();
}
function ckResult() {
  const c = S.ck, t = T(), { was, now, types } = c.res, a = agreeOf(t), g = gutOf(t), P = planOf(t), e = endOf(t), f = feelOf(t), p = pendingOf(t), dq = doubtOf(t), rd = redoOf(t), L = [], M = t.sheet.filter(isMain), line = (ok, h, na) => L.push([ok || na ? 1 : 0, `<li class="${ok ? 'y' : 'n'}">${h}</li>`]);
  if (P) line(P.ok, `You said “${P.name.toLowerCase()}”. ${P.say}`);
  if (dq) line(dq.ok, `With two options left you ${{ pick: 'picked one', mark: 'marked it', leave: 'left it blank', fight: 'kept solving' }[dq.d]}. ${dq.say}`);
  if (e) line(e.ok, e.kind === 'time' || e.kind === 'locked' || e.kind === 'blank' ? `${e.head.replace(/^You said: (.*)$/, 'You said “$1”')}. ${e.say}` : `${e.head}. ${e.say}`);
  if (f) line(f.ok, f.f === 'fine' ? (f.ok ? `It felt fine, and your clicks agree. ${f.me.say}` : `It felt fine, but look at this: ${f.us.say}`) : `You said “${f.name.toLowerCase()}”. ${f.verdict} ${f.me.say}`);
  if (rd) line(!rd.A.again.length, rd.say, rd.A.clean.length > rd.A.again.length);
  if (p) { const n = M.filter(x => x.nys && x.mt === 'unstudied' && types[x.n] !== 'unstudied').length; line(0, `${p.ch.length === 1 ? `${p.ch[0]} is` : `${p.ch.length} chapters are`} pending.${n ? ` ${plural(n, 'wrong answer')} there ${n === 1 ? 'is' : 'are'} not counted as ${n === 1 ? 'a mistake' : 'mistakes'} now.` : ''}`); }
  const show = L.length > 4 ? L.map((l, i) => [l, i]).sort((x, y) => x[0][0] - y[0][0] || x[1] - y[1]).slice(0, 4).sort((x, y) => x[1] - y[1]).map(l => l[0]) : L;      // four lines at most, the surprising ones first
  const nx = f && f.f !== 'fine' ? f.tip.fix : P && !P.ok ? P.fix : e ? e.fix : P ? P.fix : f ? f.tip.fix : '';      // one thing to carry into the next mock
  const tile = (l, x, y) => x === y ? '' : `<div><small>${l}</small><b><s>${x}</s> ${y}</b></div>`, st = s => s.study.worst.slice(0, 1).map(w => w[0])[0] || s.study.s;
  const tiles = tile('Marks you can win back', '+' + was.fix, '+' + now.fix) + tile('Accuracy when you solve', pct(was.acc), pct(now.acc)) + tile('Study first', st(was), st(now));
  return `<div class="ckp paper res"><div class="ckb">
    ${g ? `<div class="ckrev"><p>You thought</p><b>${g.label}</b><p>You got</p><b class="sc">${t.score.total}</b></div><p class="cks" style="text-align:center">${g.kind === 'over' ? 'Lower than it felt. That gap is what this page is for.' : g.kind === 'under' ? 'Better than it felt. Take that in for a second.' : 'You read your own paper well.'}</p>` : ''}
    <h2 tabindex="-1" id="ckT">${agreeSay(a) || 'Saved. This analysis is yours now.'}</h2>
    <ul class="ckch">${show.map(l => l[1]).join('')}</ul>${L.length > show.length ? `<p class="small ckmo">${L.length - show.length} more on your page, next to your clicks.</p>` : ''}${nx ? `<p class="cknx"><small>One thing for your next mock</small>${nx}</p>` : ''}
    ${tiles ? `<p class="ckln">Changed on your page:</p><div class="cktiles">${tiles}</div>` : ''}</div>
    <div class="ckf"><button class="linkbtn" data-ck="back">Back</button><span></span><button class="ckgo" data-ck="done">Open my analysis</button></div></div>`;
}
/* one tap: this mock goes back to the original analysis. Notes and dream targets stay */
const INPUTS = ['chk', 'guess', 'ans', 'shift'];
function ckReset() {
  const a = T().attempt, old = INPUTS.map(k => [k + '.' + a, store.get(k + '.' + a, null)]);
  INPUTS.forEach(k => store.set(k + '.' + a, k === 'chk' ? { skip: 1 } : null)); applyGuesses(T());
  const y = scrollY; render(); scrollTo({ top: y, behavior: 'instant' });
  toast('Reset. This is the original analysis.', () => { old.forEach(([k, v]) => store.set(k, v)); D.tests.forEach(z => applyGuesses(z)); render(); toast('Your answers are back.'); });
  const b = $('#checkin button'); if (b) b.focus({ preventScroll: true });
}
$('#ck').addEventListener('click', e => {
  const b = e.target.closest('button'), c = S.ck; if (!b || !c) return; const d = b.dataset;
  if (d.pick) { const k = d.pick; c[k] = k === 'gut' ? +d.v : d.v; renderCk(true); clearTimeout(c.tm); if (k === 'feel' && d.v === 'slip') { const f = $('#ck .ckfu'); if (f) f.scrollIntoView({ block: 'nearest' }); return; } c.tm = setTimeout(() => S.ck === c && ckGo(), 320); return; }
  if (d.ckch) { c.ch.has(d.ckch) ? c.ch.delete(d.ckch) : c.ch.add(d.ckch); renderCk(true); return; }
  switch (d.ck) {
    case 'allch': c.allch = true; renderCk(true); return;
    case 'next': ckGo(); return;
    case 'skip': ckGo(true); return;
    case 'back': clearTimeout(c.tm); if (c.res) { c.res = null; c.edit = true; } else c.i--; renderCk(); return;
    case 'quit': ckQuit(); return;
    case 'done': ckClose(); scrollTo({ top: 0, behavior: 'instant' });
  }
});
function ckQuit() {
  const c = S.ck, t = T(); clearTimeout(c.tm);
  if (c.res) { ckClose(); return; }
  if (c.edit) { ckClose(); return; }
  if (c.did.size) { ckSave(); ckClose(); render(); toast('Saved what you answered.'); return; }
  store.set('chk.' + t.attempt, { ...ckOf(t), skip: 1 });
  ckClose(); renderStrip();
}

/* ═════ one clear next step per card ═════ */
/* chapter names can carry their own “and” */
function list2(a) { return a.length < 2 ? a.join('') : a.some(s => / and /.test(s)) ? `${a[0]}, then ${a[1]}` : a.join(' and '); }
const doit = h => h ? `<p class="doit">${h}</p>` : '';
/* what matching the 300+ pace would free up */
function paceSave(t) {
  const V = t.vs_topper.map(v => ({ s: v.section, min: Math.max(0, v.you - v.s300) * v.n / 60 })).sort((a, b) => b.min - a.min), min = sum(V, v => v.min), n = sum(t.vs_topper, v => v.n), avg = sum(t.vs_topper, v => v.you * v.n) / Math.max(1, n), k = Math.floor(min * 60 / avg), bl = t.score.blank;
  if (min < 4) return bl >= 5 ? `Your pace is fine. The ${bl} blanks come from where the time went, not from how fast you solve.` : solvedAcc(t) >= .85 ? 'Nothing to fix here. Your pace is already where it should be.' : 'Your pace is not the problem. Work on accuracy now.';
  return `Match the 300+ pace and you save about <b>${Math.round(min)} min</b>${V[0].min > min / 2 ? `, most of it in ${V[0].s}` : ''}. ${bl >= 5 ? k >= bl ? `That is time for all ${bl} blanks.` : `That is time for about ${k} of your ${bl} blanks.` : t.bonus.unlocked && t.bonus.attempted >= 12 ? 'That is time for a calm recheck.' : t.call.tier === 'low' || ['skip', 'slow', 'redo', 'stay_new'].includes(t.call.verdict) ? 'That is a full second round.' : 'That is enough for the bonus.'}`;
}
function calcDo(t) {
  const X = t.sheet.filter(x => isMain(x) && x.calc && !glance(x)), you = sum(X, x => x.t) / Math.max(1, X.length), cls = sum(X, x => x.cls) / Math.max(1, X.length), slow = you > cls * 1.05, weak = t.calc.acc != null && (t.calc.acc < .6 || (t.noncalc.acc != null && t.calc.acc < t.noncalc.acc - .08));
  return { cls, txt: X.length < 5 ? '' : weak ? (slow ? 'Look at the options before you calculate. Far apart? Round off and save the long division.' : 'You are quicker than the class on these, and it costs you. Write every step, then check the units.') : slow ? 'Right, but slow. If the options are far apart, round off early.' : 'A strength. Keep doing them the same way.' };
}
const KINDDO = { silly: 'Read the last line twice, and redo your last step once.', misread: 'Read the last line twice and ask “what do they want?” before you see the options.', rushed: 'Reread once before you click on the ones you know. Speed comes from leaving hard ones, not from rushing easy ones.', concept: 'need study, not better speed.', time_sink: 'You fought long and still lost.', changed_correct_to_wrong: 'Change an answer only when you can say what was wrong with the first one.', guess: 'Guess only with 2 options ruled out, or as the last step before the bonus.', unstudied: 'Finish these chapters first. Until then, skip their questions on sight.' };
function kindDo(t, k, qs) {
  if (k === 'time_sink') return `${KINDDO[k]} At your limit (${byPace(t, 'stop', [...new Set(qs.map(n => t.sheet[n - 1].sec))].filter(s => t.paces[s]).slice(0, 2))}), mark it and move on.`;
  if (k !== 'concept' && k !== 'unstudied') return KINDDO[k] || '';
  const c = {}; qs.forEach(n => { const x = t.sheet[n - 1]; c[x.ch] = (c[x.ch] || 0) + 1; }); const top = Object.entries(c).sort((a, b) => b[1] - a[1]).filter(e => e[1] > 1).slice(0, 2);
  return k === 'unstudied' ? KINDDO[k] : `These ${qs.length} ${KINDDO[k]} ${top.length ? `Start with ${list2(top.map(e => e[0]))}, ${top.length > 1 ? `${sum(top, e => e[1])} between them` : `${top[0][1]} from there`}.` : `They are spread over ${Object.keys(c).length} chapters, so solve each one again instead of re-reading one chapter.`}`;
}
/* the rule for changing answers depends on what changing did for them */
const changeDo = c => c.during.net > 0 && c.back.n && c.back.net <= 0 ? 'Check while it is fresh. Later, change only when you can say what was wrong with the first answer.' : c.during.net + c.back.net > 0 ? 'Your changes help. Keep one rule: know what was wrong with the first answer before you switch.' : 'Change an answer only when you can say what was wrong with the first one.';
const markDo = m => m.never.length ? `Keep the last 10 minutes for your marked ones${m.blank ? ', and tick your best pick while you mark. It still counts if time runs out' : ''}.` : m.blank ? 'Tick your best pick while you mark it. If time runs out, it still counts.' : (m.acc ?? 1) < .5 ? 'You come back to them all, but most stay wrong. Go first to the ones with 2 options left.' : 'You come back to them all. Keep it, and start with the ones down to 2 options.';
function zoneDo(t, S) {
  const L = t.zones.slice().sort((a, b) => b.lost - a.lost), z = L.find(x => S.has(x.name)), o = L.find(x => !S.has(x.name)), nm = x => ({ 'Inorganic (IOC)': 'Inorganic', 'Organic (OC)': 'Organic', 'Physical (PC)': 'Physical chemistry' }[x.name] || x.name);
  return !z ? '' : z.lost < 12 && o ? `Those three are nearly full. The bigger leak is <b>${nm(o)}</b>: ${o.lost} marks.` : `Start with <b>${nm(z)}</b>: ${z.lost} marks. ${ZONEDO[z.name]}`;
}
function qualDo(t) {
  const q = t.quality, n = k => q[k] ? q[k].n : 0, m = k => q[k] ? Math.round(q[k].minutes) : 0, ok = t.sheet.filter(x => isMain(x) && x.ql === 'overtime' && x.st === 'correct').length;
  const L = [[4 * n('wasted'), `${plural(n('wasted'), 'answer')} went in too fast and came out wrong. Slow down only there: read once more, then click.`], [m('overtime') > 25 ? m('overtime') : 0, `${plural(n('overtime'), 'long fight')} took ${m('overtime')} min: ${ok} right, ${n('overtime') - ok} wrong. ${ok ? `Practise the ${ok === 1 ? 'right one' : `${ok} right ones`} for speed, you already know ${ok === 1 ? 'it' : 'them'}.` : 'Stop at your limit next time.'}`], [m('dead') * 2, `${m('dead')} min went on questions you left blank. ${lookRule(t)}`]].filter(a => a[0] > 0).sort((a, b) => b[0] - a[0]);
  return L.length ? L[0][1] : n('plain_wrong') ? `Your pace is clean. The ${plural(n('plain_wrong'), 'wrong answer')} came at a normal speed, so that is study, not speed.` : '';
}
/* a kind of question that stays weak mock after mock is a pattern, one bad paper is not */
function typeStuck(t) {
  const Ts = D.tests.slice(0, t.mock); if (Ts.length < 2) return '';
  const L = t.qtypes.map(q => { const R = Ts.map(z => z.qtypes.find(y => y.type === q.type && y.section === q.section)).filter(Boolean); return { q, R, n: sum(R, y => y.n), c: sum(R, y => y.correct), lost: sum(R, y => y.lost) }; }).filter(o => o.R.length === Ts.length && o.R.every(y => y.n >= 3 && (y.acc ?? 0) < .7) && o.c / o.n < .6).sort((a, b) => b.lost - a.lost);
  return L.length ? `<b>${L[0].q.type}</b> stayed under 70% in ${Ts.length === 2 ? 'both mocks' : `all ${Ts.length} mocks`}: ${L[0].c} right of ${L[0].n}, ${L[0].lost} marks lost. That is a pattern, not a bad day.` : '';
}
const ZONEDO = { English: 'Mostly grammar and words: ten minutes a day.', 'Logical Reasoning': 'One short set a day keeps it warm.', 'Inorganic (IOC)': 'Mostly memory: read the NCERT lines again.' };
/* wrong ones that were within reach: the best half hour after any mock */
const redoList = t => { const W = t.sheet.filter(x => isMain(x) && x.st === 'wrong' && !x.nys).sort((a, b) => b.coh - a.coh), A = W.filter(x => x.d === 'E' || x.coh >= 70); return (A.length >= 4 ? A : W).slice(0, 12).map(x => x.n); };
/* did last mock's mistakes come back? */
function renderAgain() {
  const t = T(), A = againOf(t), el = $('#againCard'), rd = redoOf(t); el.hidden = !A || A.n < 3; if (el.hidden) { el.innerHTML = ''; return; }
  const c = A.clean.length, k = A.again.length, top = A.again.slice(0, 5), better = A.again.filter(x => x.lost < x.was.lost).length;
  el.innerHTML = `<h4>Did Mock ${A.p.mock}’s mistakes come back? ${NEW}</h4>
    <p class="lead"><b>${plural(A.n, 'chapter')}</b> cost you marks last time and came again. ${c ? `<b class="green">${c} clean</b> this time` : 'None came clean this time'}${k ? `, <b class="red">${k} cost you again</b> (−${A.lost}).` : '. Every one of them. Well done.'}</p>
    <div class="stackbar" style="margin-bottom:6px">${[[c, 'var(--c-2e7a4b)', 'clean now'], [k, 'var(--c-c0392b)', 'cost you again']].filter(a => a[0]).map(([v, col, l]) => `<span style="flex:${v};background:${col}" data-tip="${plural(v, 'chapter')} ${l}">${v}</span>`).join('')}</div>
    <div class="legend"><span><i style="background:var(--c-2e7a4b)"></i>clean this time</span><span><i style="background:var(--c-c0392b)"></i>cost you again</span></div>
    ${rd ? `<p class="small own g">${rd.r === 'no' ? 'You didn’t solve them again after that mock.' : `You solved ${rd.r === 'all' ? 'most' : 'a few'} of them again after that mock.`} ${c > k ? 'More came clean than came back.' : rd.r === 'all' ? 'They have not stuck yet, so give them one more try after two days.' : 'Do all of them this time, and see how this bar moves.'}</p>` : ''}
    ${top.length ? `<div class="agl"><div class="h"><span>Lost marks</span><span>Mock ${A.p.mock}</span><span>now</span></div>${top.map(x => `<button data-set="ch:${x.ch}"><span>${x.ch}<small>${short(x.sec)}</small></span><b>−${x.was.lost}</b><b class="${x.lost < x.was.lost ? '' : 'red'}">−${x.lost}</b></button>`).join('')}</div>` : ''}
    ${doit(k ? 'Solve each wrong one again with the solution closed. Do it today, then once more after two days.' : 'Do the same with this mock’s wrong ones.')}
    ${rel(k && ['again', `The ${plural(t.sheet.filter(getSet('again').fn).length, 'question')}`], ['#heat', 'What to learn'])}`;
}
/* ═════ the retest: this mock's own wrong, guessed and blank questions, as a short test. The mock's score never changes ═════ */
/* saved as rt.<attempt>: { live: a paused test, runs: finished ones }. A test = { at, name, qs, limit (seconds, 0 = no timer), used, i, mk: [marked], a: { question: { o: option, s: seconds, g: guessed } } } */
const rtOf = t => store.get('rt.' + t.attempt, {}), rtPut = (t, o) => store.set('rt.' + t.attempt, { ...rtOf(t), ...o });
const rtMiss = x => x.st === 'wrong' || (x.st === 'correct' && x.gx), rtOpen0 = x => !isAns(x), mins = s => { const m = Math.max(1, Math.round(s / 60)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`; };
const rtPick = t => S.rtc && S.rtc.at === t.attempt ? S.rtc : S.rtc = { at: t.attempt, mode: 'miss', sec: '', size: 0, timer: 1, bonus: 0, skip: 0 };
const rtCls = L => sum(L, x => x.cls), rtDone = a => !!(a && a.o);
function rtPool(t, c, all) {      // all = every subject, before the size is cut
  let L = t.sheet.filter(x => (c.mode !== 'blank' && rtMiss(x)) || (c.mode !== 'miss' && rtOpen0(x) && (isMain(x) || c.bonus))).filter(x => !(c.skip && x.nys));
  if (all) return L; if (c.sec) L = L.filter(x => x.sec === c.sec);
  return c.size && L.length > c.size ? L.slice().sort((a, b) => b.coh - a.coh).slice(0, c.size).sort((a, b) => a.n - b.n) : L;
}
const RTC = { fixed: ['fixed', 'var(--c-2e7a4b)'], luck: ['right, but guessed', 'var(--c-d9a02b)'], wrong: ['still wrong', 'var(--c-c0392b)'], blank: ['left blank', 'var(--c-b8b4ab)'] };
/* what one finished retest says */
function rtRes(t, r) {
  const R = r.qs.map(n => { const x = t.sheet[n - 1], a = r.a[n] || {}; return { x, n, o: a.o || null, s: a.s || 0, g: !!a.g, k: !a.o ? 'blank' : a.o !== x.key ? 'wrong' : a.g ? 'luck' : 'fixed' }; }), n = k => R.filter(z => z.k === k).length;
  const back = sum(R.filter(z => z.k === 'fixed'), z => 3 - z.x.m), lost = R.filter(z => z.k === 'wrong' && !isAns(z.x)).length;
  return { R, fixed: n('fixed'), luck: n('luck'), wrong: n('wrong'), blank: n('blank'), back, lost, net: back - lost, left: R.filter(z => z.k !== 'fixed').map(z => z.n) };
}
const RTHAD = ['silly', 'misread', 'rushed', 'changed_correct_to_wrong'];
function rtSay(t, E) {      // the two or three things this retest proves
  const L = [], was = z => z.x.gx ? 'guess' : !isAns(z.x) ? 'blank' : RTHAD.includes(z.x.mt) ? 'had' : 'gap', G = k => E.R.filter(z => was(z) === k && z.k !== 'blank'), ok = a => a.filter(z => z.k === 'fixed').length;
  const qs = a => a.slice(0, 5).map(z => qn(z.n)).join(', ') + (a.length > 5 ? ` and ${a.length - 5} more` : ''), topCh = a => { const c = {}; a.forEach(z => c[z.x.ch] = (c[z.x.ch] || 0) + 1); return list2(Object.entries(c).sort((x, y) => y[1] - x[1]).slice(0, 2).map(e => e[0])); }, bad = a => a.filter(z => z.k !== 'fixed');
  const same = E.R.filter(z => z.k === 'wrong' && z.o === z.x.fin), had = G('had'), gap = G('gap'), gs = G('guess'), bl = G('blank'), slow = E.R.filter(z => z.k === 'fixed' && z.x.lim && z.s > z.x.lim);
  if (same.length) L.push([90 + same.length, 0, `<b>Same wrong option again</b> in ${qs(same)}. That is a wrong idea, not a silly mistake. Read the solution before you try ${same.length === 1 ? 'it' : 'them'} once more.`]);
  if (had.length) L.push([had.length * 2, ok(had) * 5 >= had.length * 3, ok(had) * 5 >= had.length * 3 ? `<b>${ok(had)} of ${had.length} careless ones</b> came right. You knew ${ok(had) === 1 ? 'it' : 'them'}. Reading and speed cost you those marks, not the chapter.` : `Only <b>${ok(had)} of ${had.length} careless ones</b> came right. Some of these are gaps, not silly mistakes. Study ${topCh(bad(had))}.`]);
  if (gap.length) L.push([gap.length, ok(gap) * 5 >= gap.length * 3, ok(gap) * 5 >= gap.length * 3 ? `<b>${ok(gap)} of ${gap.length} concept gaps</b> came right today.${bad(gap).length ? ` Still open: ${topCh(bad(gap))}.` : ''} Check them once more after two days.` : `<b>${bad(gap).length} of ${gap.length} concept gaps</b> are still open. Start with ${topCh(bad(gap))}.`]);
  if (gs.length) L.push([gs.length, ok(gs) * 2 >= gs.length, ok(gs) ? `You guessed ${gs.length} of these in the mock. <b>${ok(gs)}</b> you can really solve.` : `You guessed ${gs.length === 1 ? qs(gs) : `${gs.length} of these`} in the mock, and still can’t solve ${gs.length === 1 ? 'it' : 'them'}. Study ${topCh(gs)}.`]);
  if (bl.length) L.push([bl.length * 1.5, ok(bl) * 2 >= bl.length, ok(bl) * 2 >= bl.length ? `<b>${ok(bl)} of ${bl.length}</b> you had left blank came right. You needed time there, not study.` : `Only <b>${ok(bl)} of ${bl.length}</b> you had left blank came right. Time was not the problem. Study ${topCh(bad(bl))}.`]);
  if (slow.length >= 2) L.push([slow.length, 0, `<b>${slow.length} came right but past your limit.</b> You know them, not fast enough yet: ${qs(slow)}.`]);
  return L.sort((a, b) => b[0] - a[0]).slice(0, 4);
}
const rtBar = E => `<div class="stackbar rtbar">${Object.entries(RTC).filter(([k]) => E[k]).map(([k, [l, c]]) => `<span style="flex:${E[k]};background:${c}${k === 'blank' ? ';color:var(--c-23262d)' : ''}" data-tip="<b>${E[k]}</b> ${l}">${E[k]}</span>`).join('')}</div><div class="legend">${Object.entries(RTC).filter(([k]) => E[k]).map(([k, [l, c]]) => `<span><i style="background:${c}"></i>${l}</span>`).join('')}</div>`;
const rtHead = E => `<b>${E.fixed} of ${E.R.length}</b> fixed`, rtNet = (t, E) => E.net > 0 ? `Worth <b class="green">+${E.net} marks</b>: this paper would have been <b>${t.score.total + E.net}</b>, not ${t.score.total}.${E.lost ? ` (−${E.lost} for ${E.lost === 1 ? 'a blank' : 'blanks'} that came out wrong.)` : ''}` : 'No marks won back this time. Read the solutions first, then try again.';
const rtSays = L => L.length ? `<ul class="ckch">${L.map(l => `<li class="${l[1] ? 'y' : 'n'}">${l[2]}</li>`).join('')}</ul>` : '';

function renderRetest() {
  const t = T(), c = rtPick(t), o = rtOf(t), live = o.live, runs = o.runs || [], all = { miss: rtPool(t, { ...c, mode: 'miss' }, 1).length, both: rtPool(t, { ...c, mode: 'both' }, 1).length, blank: rtPool(t, { ...c, mode: 'blank' }, 1).length };
  const W = t.sheet.filter(x => x.st === 'wrong' && !(c.skip && x.nys)).length, G = t.sheet.filter(x => x.gx && x.st === 'correct' && !(c.skip && x.nys)).length, gw = t.sheet.filter(x => x.gx && x.st === 'wrong').length, bl = t.sheet.filter(x => isMain(x) && rtOpen0(x)).length, bb = t.sheet.filter(x => !isMain(x) && rtOpen0(x)).length, ny = t.sheet.filter(x => x.nys && (rtMiss(x) || rtOpen0(x))).length;
  if (!all[c.mode]) c.mode = 'miss'; const A = rtPool(t, c, 1); if (c.sec && !A.some(x => x.sec === c.sec)) c.sec = '';
  const base = c.sec ? A.filter(x => x.sec === c.sec) : A; if (c.size >= base.length) c.size = 0; const L = rtPool(t, c), sz = [15, 30].filter(n => n < base.length);
  const M = [['miss', 'My mistakes', `${W} wrong${gw ? ` (${gw} of them guessed)` : ''}${G ? ` + ${G} right by a guess` : ''}`], ['both', 'Mistakes and unattempted', all.both === all.miss ? 'You left nothing blank here' : `Everything you didn’t earn`], ['blank', 'Only unattempted', bl ? `${bl} you left blank` : bb ? `None blank in the 130${c.bonus ? '' : '. Add the bonus ones below'}` : 'You left nothing blank here']];
  const off = m => !all[m] || (m === 'both' && all.both === all.miss), rows = SUBJ.map(s => [s, A.filter(x => x.sec === s).length]).filter(r => r[1]), mx = Math.max(1, ...rows.map(r => r[1]));
  const last = runs[runs.length - 1], E = last && rtRes(t, last), seg = (k, V) => `<div class="ckseg">${V.map(([v, l]) => `<button data-rt="set" data-k="${k}" data-v="${v}" aria-pressed="${c[k] === v}">${l}</button>`).join('')}</div>`;
  $('#rtCard').innerHTML = `${live ? `<div class="rtlive"><p><b>${live.name} is paused.</b> ${Object.values(live.a).filter(rtDone).length} of ${live.qs.length} answered${live.limit ? `, ${mins(live.limit - live.used)} left` : ''}.</p><button class="ckgo" data-rt="resume">Continue</button><button class="linkbtn" data-rt="drop">Discard</button></div>` : ''}
    ${E ? `<div class="rtlast"><div><p class="small">Your last retest · ${dt(new Date(last.at - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10))} · ${last.name.toLowerCase()}</p><p class="rtbig">${rtHead(E)}</p>${rtBar(E)}<p class="lead" style="margin:12px 0 0">${rtNet(t, E)}</p></div>
      <div>${rtSays(rtSay(t, E))}<div class="acts">${E.left.length ? `<button class="open" data-rt="left">Try the ${E.left.length === 1 ? 'last one' : E.left.length + ' left'} again</button>` : '<span class="lbl g">All fixed</span>'}<button class="linkbtn" data-rt="show">See every question</button></div>${runs.length > 1 ? `<p class="small" style="margin:12px 0 0">Your retests of this mock: ${runs.slice(-5).map(r => { const e = rtRes(t, r); return `${e.fixed} of ${e.R.length}`; }).join(' → ')} fixed</p>` : ''}</div></div>` : ''}
    <div class="rtg2"><div><p class="ckq" style="margin-top:0">What should be in it?</p><div class="ckopts">${M.map(([m, a, b]) => `<button class="ckopt" data-rt="set" data-k="mode" data-v="${m}" aria-pressed="${c.mode === m}" ${off(m) ? 'disabled' : ''}><i>${off(m) ? 0 : all[m]}</i><span><b>${a}</b><small>${b}</small></span></button>`).join('')}</div>
      ${bb || ny ? `<div class="ckseg rtx1">${bb ? `<button data-rt="set" data-k="bonus" data-v="${c.bonus ? 0 : 1}" aria-pressed="${!!c.bonus}">${c.bonus ? '✓ ' : '+ '}${bb} bonus you never opened</button>` : ''}${ny ? `<button data-rt="set" data-k="skip" data-v="${c.skip ? 0 : 1}" aria-pressed="${!!c.skip}">${c.skip ? '✓ ' : ''}Leave out chapters not studied yet</button>` : ''}</div>` : ''}</div>
    <div><p class="ckq" style="margin-top:0">Which subject?</p><div class="rtsub">${[['', 'All', A.length], ...rows.map(r => [r[0], r[0], r[1]])].map(([v, l, n]) => `<button data-rt="set" data-k="sec" data-v="${v}" aria-pressed="${c.sec === v}"><span>${l}</span><i><u style="width:${v ? 100 * n / mx : 100}%;background:${SEC[v] || 'var(--c-23262d)'}"></u></i><b>${n}</b></button>`).join('')}</div>
      ${sz.length ? `<p class="ckq">How many?</p>${seg('size', [...sz.map(n => [n, `Easiest ${n}`]), [0, `All ${base.length}`]])}` : ''}
      <p class="ckq">Timer</p>${seg('timer', [[1, `Class pace: ${mins(rtCls(L))}`], [0, 'No timer']])}</div></div>
    <div class="rtgo"><p>${c.timer ? `The class took ${mins(rtCls(L))} on ${L.length === 1 ? 'this question' : `these ${L.length}`}. You get the same.` : 'No limit. We still note the time you take on each one.'}</p><button class="ckgo" data-rt="start" ${L.length ? '' : 'disabled'}>Start: ${plural(L.length, 'question')}</button></div>`;
}

/* ── the test itself ── */
function rtStart(qs, name, timer = 1) {
  const t = T(), o = rtOf(t); if (!qs.length) return;
  const run = { at: Date.now(), name, qs, limit: timer ? Math.round(rtCls(qs.map(n => t.sheet[n - 1]))) : 0, used: 0, i: 0, mk: [], a: {} };
  if (o.live && Object.values(o.live.a).some(rtDone)) { rtShow({ ask: run, run: o.live }); return; }
  rtBegin(run);
}
function rtBegin(run) { rtPut(T(), { live: run }); rtShow({ run }); }
function rtShow(s) {
  closeDrawer(); S.rtBack = S.rtBack || document.activeElement; S.rt = { ...s, t0: Date.now() }; $('.wrap').inert = $('.bar').inert = true; document.documentElement.classList.add('ckon'); const e = $('#rt'); e.classList.add('on'); e.setAttribute('aria-hidden', 'false'); clearInterval(S.rtI); if (!s.res && !s.ask) S.rtI = setInterval(rtTick, 500); renderRt();
}
function rtHide() {
  clearInterval(S.rtI); S.rt = null; $('#rt').classList.remove('on'); $('#rt').setAttribute('aria-hidden', 'true'); $('.wrap').inert = $('.bar').inert = false; document.documentElement.classList.remove('ckon'); renderRetest(); renderNext(); tidy();
  const b = S.rtBack && S.rtBack.isConnected && S.rtBack !== document.body ? S.rtBack : $('#rtCard .ckgo'); S.rtBack = null; if (b) b.focus({ preventScroll: true });
}
const rtTicking = () => S.rt && !S.rt.res && !S.rt.ask, rtNow = () => (Date.now() - S.rt.t0) / 1000;
function rtFlush() {      // bank the seconds on the open question
  const r = S.rt.run, n = r.qs[r.i], d = rtNow(); S.rt.t0 = Date.now(); if (!S.rt.end) { const a = r.a[n] = r.a[n] || { o: null, s: 0 }; a.s = Math.round((a.s + d) * 10) / 10; } r.used = Math.round((r.used + d) * 10) / 10; rtPut(T(), { live: r });
}
function rtClock() { const r = S.rt.run, u = r.used + rtNow(); return r.limit ? Math.max(0, r.limit - u) : u; }
function rtTick() {
  if (!rtTicking()) return; const r = S.rt.run, v = rtClock(), e = $('#rtT'); if (r.limit && v <= 0) { toast('Time is up.'); rtFinish(); return; }
  if (e) { e.textContent = mmss(v); e.classList.toggle('low', !!r.limit && v < r.limit * .1); }
}
function rtFinish() { rtFlush(); const t = T(), r = S.rt.run, o = rtOf(t); rtPut(t, { live: null, runs: [...(o.runs || []), r].slice(-10) }); clearInterval(S.rtI); S.rt = { run: r, res: 1 }; renderRt(); }
function rtGo(i) { const r = S.rt.run; rtFlush(); S.rt.end = false; r.i = Math.max(0, Math.min(r.qs.length - 1, i)); rtPut(T(), { live: r }); renderRt(); }
function renderRt(keep) {
  const t = T(), s = S.rt, r = s.run, el = $('#rt'), N = r.qs.length, act = document.activeElement, sel = keep && act && el.contains(act) ? [...act.attributes].filter(a => a.name.startsWith('data-')).map(a => `[${a.name}="${a.value}"]`).join('') : '', shell = (a, b, c, k = '') => `<div class="ckp paper rtp ${k}">${a}${b}${c}</div>`;
  if (s.ask) el.innerHTML = shell('', `<div class="ckb"><h2 tabindex="-1" id="rtH">You have a retest paused</h2><p class="cks">${r.name}: ${Object.values(r.a).filter(rtDone).length} of ${N} answered. Starting a new one removes it.</p></div>`, '<div class="ckf"><button class="linkbtn" data-rt="hide">Not now</button><span></span><button class="linkbtn" data-rt="fresh">Start the new one</button><button class="ckgo" data-rt="resume">Continue the paused one</button></div>');
  else if (s.res) {
    const E = rtRes(t, r), say = rtSays(rtSay(t, E)), row = z => `<tr><td><span class="q ${z.k === 'fixed' ? 'c' : z.k === 'wrong' ? 'w' : ''}">${qn(z.n)}</span></td><td class="l">${z.x.ch}<small>${short(z.x.sec)}</small></td><td>${z.x.fin || '–'}</td><td class="${z.k === 'fixed' ? 'green' : z.k === 'wrong' ? 'red' : ''}">${z.o || '–'}${z.g ? '<small> guess</small>' : ''}</td><td><b>${z.x.key}</b></td><td>${mmss(z.s)}<small> / ${mmss(z.x.cls)}</small></td></tr>`;
    el.innerHTML = shell('', `<div class="ckb"><p class="small" style="margin:0">Retest of Mock ${t.mock} · ${r.name.toLowerCase()} · ${mins(r.used)}</p><h2 tabindex="-1" id="rtH" class="rtbig">${rtHead(E)}</h2>${rtBar(E)}<p class="cks" style="margin-top:12px">${rtNet(t, E)}</p>${say}
      <details class="more" ${s.open ? 'open' : ''}><summary>Every question, with the right answer</summary><div class="scrollx"><table class="rtt"><thead><tr><th></th><th class="l">Chapter</th><th>Mock</th><th>Now</th><th>Key</th><th>You / class</th></tr></thead><tbody>${E.R.map(row).join('')}</tbody></table></div></details><p class="small">Your mock score stays ${t.score.total}. This is practice.</p></div>`, `<div class="ckf">${E.left.length ? `<button class="linkbtn" data-rt="left">Try the ${E.left.length === 1 ? 'last one' : E.left.length + ' left'} again</button>` : ''}<span></span><span></span><button class="ckgo" data-rt="hide">Back to my analysis</button></div>`, 'res');
  } else {
    const n = r.qs[r.i], x = t.sheet[n - 1], a = r.a[n] || {}, done = r.qs.filter(q => rtDone(r.a[q])).length, mk = r.mk.includes(n);
    const top = `<div class="ckt rtt0"><b id="rtT" role="timer" aria-label="${r.limit ? 'Time left' : 'Time taken'}">${mmss(rtClock())}</b><span class="small">${r.limit ? 'left' : 'so far'} · ${done} of ${N} answered</span><span></span><button class="linkbtn" data-rt="pause">Pause</button><button class="linkbtn" data-rt="end">Finish</button></div>`;
    if (s.end) el.innerHTML = shell(top, `<div class="ckb"><h2 tabindex="-1" id="rtH">Finish this retest?</h2><p class="cks">${done} answered${N - done ? `, <b>${N - done} blank</b>` : ''}${r.mk.length ? `, ${r.mk.length} marked for later` : ''}.${N - done && r.limit ? ' You still have time for the blank ones.' : ''}</p></div>`, '<div class="ckf"><button class="linkbtn" data-rt="stay">Go back</button><span></span><button class="ckgo" data-rt="finish">Finish and see results</button></div>');
    else el.innerHTML = shell(top, `<div class="rtpal" aria-label="Questions">${r.qs.map((q, i) => `<button class="q ${rtDone(r.a[q]) ? 'dn' : ''} ${r.mk.includes(q) ? 'mk' : ''} ${i === r.i ? 'cur' : ''}" data-rt="go" data-i="${i}" ${i === r.i ? 'aria-current="true"' : ''}>${qn(q)}</button>`).join('')}</div>
      <div class="ckb"><p class="rtm"><b tabindex="-1" id="rtH">${qn(n)}</b>${x.sec} · ${x.ch}</p>${x.text ? `<div class="rtx">${x.text}</div>` : `<div class="rtx no"><b>Open ${qn(n)} in your Mock ${t.mock} paper.</b>The question itself will show here once your question bank is connected.</div>`}
      <div class="rto">${'ABCD'.split('').map((l, i) => `<button class="ckopt" data-rt="opt" data-v="${l}" aria-pressed="${a.o === l}"><i>${l}</i><span>${x.opts ? x.opts[i] : 'Option ' + l}</span></button>`).join('')}</div>
      <div class="ckseg rtk"><button data-rt="guess" aria-pressed="${!!a.g}" ${a.o ? '' : 'disabled'}>I’m guessing</button><button data-rt="mark" aria-pressed="${mk}">Mark for later</button>${a.o ? '<button data-rt="clear">Clear</button>' : ''}</div></div>`,
      `<div class="ckf">${r.i ? '<button class="linkbtn" data-rt="prev">Previous</button>' : ''}<span></span><span></span><span class="small">${r.i + 1} of ${N}</span><button class="ckgo" data-rt="${r.i < N - 1 ? 'next' : 'end'}">${r.i < N - 1 ? 'Next' : 'Finish'}</button></div>`);
    const cu = $('#rt .rtpal .cur'); if (cu) { const p = cu.parentElement; p.scrollLeft = cu.offsetLeft - p.clientWidth / 2; p.scrollTop = cu.offsetTop - p.clientHeight / 2; }
  }
  const f = sel && $('#rt ' + sel); (f || $('#rtH')).focus({ preventScroll: true });
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-rt]'); if (!b || b.disabled) return; const t = T(), s = S.rt, r = s && s.run, d = b.dataset, a = r && !s.res && !s.ask ? r.a[r.qs[r.i]] = r.a[r.qs[r.i]] || { o: null, s: 0 } : null, save = () => { rtPut(t, { live: r }); renderRt(true); };
  switch (d.rt) {
    case 'set': { const c = rtPick(t); c[d.k] = ['mode', 'sec'].includes(d.k) ? d.v : +d.v; if (d.k === 'bonus' && c.bonus && c.mode === 'miss') c.mode = t.sheet.some(x => isMain(x) && rtOpen0(x)) ? 'both' : 'blank'; renderRetest(); const f = $(`#rtCard [data-k="${d.k}"]${d.k === 'bonus' || d.k === 'skip' ? '' : `[data-v="${d.v}"]`}`); if (f) f.focus({ preventScroll: true }); return; }
    case 'start': { const c = rtPick(t), L = rtPool(t, c); rtStart(L.map(x => x.n), `${{ miss: 'Mistakes', both: 'Mistakes and unattempted', blank: 'Unattempted' }[c.mode]}${c.sec ? `, ${short(c.sec)}` : ''}${c.size ? `, easiest ${c.size}` : ''}`, c.timer); return; }
    case 'these': { const L = t.sheet.filter(getSet(d.k, t).fn).filter(x => rtMiss(x) || rtOpen0(x)); rtStart(L.map(x => x.n), getSet(d.k, t).title); return; }
    case 'left': { const q = s && s.res ? r : (rtOf(t).runs || []).slice(-1)[0]; if (q) rtStart(rtRes(t, q).left, 'The ones left', q.limit ? 1 : 0); return; }
    case 'show': { const q = (rtOf(t).runs || []).slice(-1)[0]; if (q) rtShow({ run: q, res: 1, open: 1 }); return; }
    case 'resume': { const l = rtOf(t).live; if (l) rtShow({ run: l }); return; }
    case 'fresh': rtBegin(s.ask); return;
    case 'drop': { const l = rtOf(t).live; rtPut(t, { live: null }); renderRetest(); toast('Paused retest removed.', () => { rtPut(t, { live: l }); renderRetest(); toast('It is back.'); }); return; }
    case 'hide': rtHide(); return;
    case 'pause': rtFlush(); rtHide(); toast('Paused. Continue any time.'); return;
    case 'opt': a.o = a.o === d.v ? null : d.v; if (!a.o) delete a.g; save(); return;
    case 'guess': a.g ? delete a.g : a.g = 1; save(); return;
    case 'mark': { const n = r.qs[r.i]; r.mk = r.mk.includes(n) ? r.mk.filter(q => q !== n) : [...r.mk, n]; save(); return; }
    case 'clear': a.o = null; delete a.g; save(); return;
    case 'prev': rtGo(r.i - 1); return;
    case 'next': rtGo(r.i + 1); return;
    case 'go': rtGo(+d.i); return;
    case 'end': rtFlush(); s.end = true; renderRt(); return;
    case 'stay': s.end = false; s.t0 = Date.now(); renderRt(); return;
    case 'finish': rtFinish();
  }
});
function rtKey(e) {
  const s = S.rt, k = e.key; if (k === 'Tab') { const F = [...$('#rt').querySelectorAll('button:not(:disabled),summary')], i = F.indexOf(document.activeElement); if (F.length && (e.shiftKey ? i <= 0 : i === F.length - 1)) { e.preventDefault(); F[e.shiftKey ? F.length - 1 : 0].focus(); } return; }
  const hit = q => { const b = $('#rt ' + q); if (b && !b.disabled) { e.preventDefault(); b.click(); } };
  if (k === 'Escape') { hit(rtTicking() ? '[data-rt="pause"]' : '[data-rt="hide"]'); return; } if (!rtTicking() || s.end || e.ctrlKey || e.metaKey || e.altKey) return;
  if (/^[a-dA-D]$/.test(k)) hit(`[data-rt="opt"][data-v="${k.toUpperCase()}"]`); else if (/^[1-4]$/.test(k)) hit(`[data-rt="opt"][data-v="${'ABCD'[k - 1]}"]`); else if (k === 'ArrowRight') hit('[data-rt="next"]'); else if (k === 'ArrowLeft') hit('[data-rt="prev"]');
}
/* the retest seen from one question, and from the next mock's check-in */
const rtLine = (t, n) => { const r = (rtOf(t).runs || []).filter(q => q.qs.includes(n)).slice(-1)[0]; if (!r) return ''; const z = rtRes(t, { ...r, qs: [n] }).R[0]; return `<p class="rtl ${z.k}"><b>In your retest:</b> ${{ fixed: 'right', luck: 'right, but a guess', wrong: z.o === z.x.fin ? 'the same wrong option again' : 'still wrong', blank: 'left blank' }[z.k]}${z.o ? `, in ${mmss(z.s)}` : ''}.</p>`; };
const rtRedo = p => { if (!p) return null; const seen = new Set((rtOf(p).runs || []).flatMap(r => r.qs.filter(n => rtDone(r.a[n])))), W = p.sheet.filter(x => isMain(x) && x.st === 'wrong'), k = W.filter(x => seen.has(x.n)).length; return !k ? null : 2 * k > W.length ? 'all' : 'few'; };
/* ═════ wire up ═════ */
function render() {
  closeDrawer(); renderTabs(); renderTop(); renderHabit(); renderNext(); renderStrip(); renderSheet(); renderGoals(); renderFelt(); renderNav(); renderBoard(); renderPhases(); renderPick(); renderRounds(); renderRoute(); renderTimeline(); renderCall(); renderBonus(); renderSim(); renderLoop();
  renderTime(); renderMistakes(); renderCompare(); renderZones(); renderTakes(); renderOMR(); renderJourney(); renderTrend(); renderAgain(); renderHabits(); renderRetest(); renderNotes(); tidy(); showDeep(S.deep);
}
/* a button that would open an empty list goes away (links) or goes quiet (rows) */
function tidy() {
  markKeys();
  const t = T(), seen = {}, empty = k => seen[k] ?? (seen[k] = !t.sheet.some(getSet(k, t).fn));
  document.querySelectorAll('main button[data-set]').forEach(b => { if (!empty(b.dataset.set)) return; b.closest('.rel, .acts') ? b.remove() : b.disabled = true; });
}
const phone = () => innerWidth <= 1000;
document.addEventListener('click', e => {
  const on = s => e.target.closest(s); let el;
  if (el = on('[data-mock]')) { S.mock = +el.dataset.mock; S.sel = null; S.filter = null; S.sim = null; render(); return; }
  if (el = on('[data-deep]')) { const id = el.dataset.deep; showDeep(id === S.deep ? '' : id, true); return; }
  if (el = on('[data-did]')) { const t = T(), k = el.dataset.did, d = didOf(t); store.set('did.' + t.attempt, d.includes(k) ? d.filter(x => x !== k) : [...d, k]); renderNext(); tidy(); $(`[data-did="${k}"]`).focus({ preventScroll: true }); return; }
  if (el = on('[data-fx]')) { S.fx = { at: T().attempt, k: el.dataset.fx }; renderNext(); tidy(); $(`[data-fx="${el.dataset.fx}"]`).focus({ preventScroll: true }); return; }
  if (el = on('[data-fxall]')) { const t = T(), k = $('#redoBox [aria-pressed=true][data-fx]').dataset.fx; S.fx = { at: t.attempt, k, all: !(S.fx && S.fx.at === t.attempt && S.fx.all) }; renderNext(); tidy(); $('[data-fxall]').focus({ preventScroll: true }); return; }
  if (el = on('[data-wf]')) { const t = T(), k = el.dataset.wf, o = wfOff(t); S.wf = { at: t.attempt, off: o.includes(k) ? o.filter(z => z !== k) : [...o, k] }; renderTop(); tidy(); $(`[data-wf="${k}"]`).focus({ preventScroll: true }); return; }
  if (el = on('[data-g]')) { markGuess([+el.dataset.n], el.dataset.g || null); regrade(el); toast({ me: 'Marked as your guess.', no: 'Counted as solved.' }[el.dataset.g] || 'Mark removed.'); return; }
  if (el = on('[data-gall]')) { const v = el.dataset.gall, ns = T().sheet.filter(getSet('unsaid').fn).map(x => x.n); markGuess(ns, v); regrade(el); toast(v === 'me' ? `${plural(ns.length, 'question')} marked as ${ns.length === 1 ? 'your guess' : 'your guesses'}.` : 'Counted as solved.'); return; }
  if (el = on('#checkin [data-ck]')) { el.dataset.ck === 'reset' ? ckReset() : ckOpen(); return; }
  if (el = on('[data-why]')) { const t = T(), c = ckOf(t), W = { ...(c.why || {}) }, n = el.dataset.n, w = el.dataset.why; if (W[n] === w) delete W[n]; else W[n] = w; store.set('chk.' + t.attempt, { ...c, why: W }); regrade(el); toast(W[n] ? 'Got it. The page follows your reason now.' : 'Back to our guess.'); return; }
  if (el = on('[data-note]')) { addNote(el.dataset.note); return; }
  if (el = on('[data-step]')) { const qs = T().sheet.filter(getSet(S.dr.key).fn), i = qs.findIndex(x => x.n === S.dr.n) + +el.dataset.step; if (qs[i]) { S.dr.n = qs[i].n; renderDrawer(); $('#drawer').scrollTop = 0; } return; }
  if (el = on('[data-f]')) { S.filter = el.dataset.f === 'all' ? null : el.dataset.f; renderOMR(); return; }
  if (el = on('[data-set]')) { openSet(el.dataset.set, el.dataset.at ? +el.dataset.at : null); return; }
  if (el = on('[data-q]')) { const n = +el.dataset.q, box = on('[data-in]');
    if (on('#omr')) { S.sel = n; renderOMR(); renderJourney(); if (phone()) openSet(S.filter || 'q:' + n, n); }
    else if (on('#drawer')) { S.dr.n = n; renderDrawer(); } else openSet(box ? box.dataset.in : 'q:' + n, n); return; }
  if (el = on('a[href^="#"]')) { const to = document.getElementById(el.getAttribute('href').slice(1)); closeDrawer(); if (to) { e.preventDefault(); const dp = to.closest('.deep'); if (dp) showDeep(dp.id); to.scrollIntoView({ behavior: 'smooth', block: 'start' });
    if (!to.matches('.sec, .hero, .t-sec, .t-now')) { to.classList.remove('flash'); void to.offsetWidth; to.classList.add('flash'); } } return; }
  if (on('[data-close]') || on('#scrim')) closeDrawer();
});
document.addEventListener('keydown', e => { if ($('#vid').open) return; if (S.rt) { rtKey(e); return; } if (S.ck) { if (e.key === 'Escape') ckQuit(); return; } if (e.key === 'Escape') closeDrawer(); if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('.mrow')) { e.preventDefault(); e.target.click(); }
  if (S.dr && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) { const b = $(`#drawer [data-step="${e.key === 'ArrowRight' ? 1 : -1}"]`); if (b && !b.disabled) b.click(); } });
const tip = $('#tip');
document.addEventListener('mousemove', e => {
  const el = e.target.closest('[data-tip]');
  if (!el) { tip.style.opacity = 0; return; }
  tip.innerHTML = el.dataset.tip; tip.style.opacity = 1;
  const x = Math.min(e.clientX + 14, innerWidth - tip.offsetWidth - 8), y = e.clientY + 16 + tip.offsetHeight > innerHeight ? e.clientY - tip.offsetHeight - 10 : e.clientY + 16;
  tip.style.left = x + 'px'; tip.style.top = y + 'px';
});
/* dark mode: one attribute on the page, remembered on this device. The head script sets it before the first paint */
const isDark = () => document.documentElement.dataset.theme === 'dark', themeUI = () => { const b = $('#theme'), d = isDark(); b.setAttribute('aria-pressed', d); b.setAttribute('aria-label', 'Dark mode'); b.title = d ? 'Switch to light' : 'Switch to dark'; b.querySelector('span').textContent = d ? 'Light' : 'Dark'; };
$('#theme').addEventListener('click', () => { if (isDark()) delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = 'dark'; store.set('theme', isDark() ? 'dark' : 'light'); themeUI(); });
themeUI();
/* the walkthrough video: nothing loads until it is opened */
function openVid() { store.set('vidSeen', 1); noteOff(); clearTimeout(S.ck && S.ck.tm); const v = $('#vid video'); $('#vid').showModal(); v.focus(); v.play().catch(() => {}); }
// Space or K: play and pause. Left and right: 5 seconds back and ahead. They work wherever the focus is inside the window
$('#vid').addEventListener('keydown', e => { const v = $('#vid video'), d = { ArrowRight: 5, ArrowLeft: -5 }[e.key]; if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest('button') && e.key === ' ') return; if (d) v.currentTime = Math.max(0, Math.min((v.duration || 0) - .1, v.currentTime + d)); else if (e.key === ' ' || e.key === 'k') { if (v.paused) v.play().catch(() => {}); else v.pause(); } else return; e.preventDefault(); e.stopPropagation(); }, true);
{ let t; for (const n of ['seeked', 'volumechange']) $('#vid video').addEventListener(n, () => { clearTimeout(t); t = setTimeout(() => { if ($('#vid').open) $('#vid video').focus(); }, 250); }); }      // the browser's own sliders keep the keys to themselves, so hand the focus back
// two voices, one picture: switching keeps the moment, and the choice is remembered on this device
const VOICE = { indian: 'walkthrough-indian.mp4?v=58', universal: 'walkthrough.mp4?v=58' }; let vidAt = 0;
function vidVoice(k) { const v = $('#vid video'), was = !v.paused; if (v.readyState) vidAt = v.currentTime; document.querySelectorAll('#vid [data-voice]').forEach(b => b.setAttribute('aria-pressed', b.dataset.voice === k)); if (v.getAttribute('src') === VOICE[k]) return; if (vidAt) v.preload = 'metadata'; v.src = VOICE[k]; if (was) v.play().catch(() => {}); }
$('#vid video').addEventListener('loadedmetadata', e => { if (vidAt) e.target.currentTime = vidAt; vidAt = 0; });
document.querySelectorAll('#vid [data-voice]').forEach(b => b.addEventListener('click', () => { store.set('voice', b.dataset.voice); vidVoice(b.dataset.voice); }));
vidVoice(VOICE[store.get('voice')] ? store.get('voice') : 'universal');
// the parts of the film: label, start in seconds. A tap jumps there and plays, in either voice, even before the video has loaded
const CHAPTERS = [['Your score', 10.6], ['What went wrong', 27.7], ['Your exam habits', 42.8], ['Redo your mistakes', 66.4], ['Your BITSAT route', 80.6], ['Go deeper', 102.9], ['After every mock', 123.2]];
$('#vidCh').innerHTML = CHAPTERS.map(([l, s], i) => `<button data-ch="${i}" title="${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}">${l}</button>`).join('');
function vidMark(at) { const row = $('#vidCh'), n = CHAPTERS.reduce((a, c, i) => at >= c[1] - .05 ? i : a, -1); if (row.dataset.n === String(n)) return; row.dataset.n = n; [...row.children].forEach((b, i) => i === n ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current')); const b = row.children[n]; row.scrollLeft = b ? b.offsetLeft - row.offsetLeft - (row.clientWidth - b.offsetWidth) / 2 : 0; }
$('#vidCh').addEventListener('click', e => { const b = e.target.closest('[data-ch]'); if (!b) return; const v = $('#vid video'), at = CHAPTERS[b.dataset.ch][1]; if (v.readyState) v.currentTime = at; else { vidAt = at; v.preload = 'metadata'; } vidMark(at); v.play().catch(() => {}); });
for (const n of ['timeupdate', 'seeking']) $('#vid video').addEventListener(n, e => { if (e.target.readyState && !vidAt) vidMark(e.target.currentTime); });
for (const id of ['#vidTop', '#vidOpen']) $(id).addEventListener('click', openVid);
$('#vidX').addEventListener('click', () => $('#vid').close()); $('#vid').addEventListener('close', () => $('#vid video').pause()); $('#vid').addEventListener('click', e => { if (e.target.id === 'vid') $('#vid').close(); });
D.tests.forEach(t => applyGuesses(t));
render();
/* the pencil note at the video button: drawn when the page is first seen, gone after 15 seconds or once the video or the guide opens. Whoever has opened the video once on this device never sees it again */
const noteOff = () => document.body.classList.remove('vnote');
{ const at = () => { const b = $('#vidTop').getBoundingClientRect(), w = $('.wrap').getBoundingClientRect(); $('.vn-w').style.left = Math.round(b.left + b.width / 2 - w.left) + 'px'; };
  const on = () => { if (document.hidden) return; document.removeEventListener('visibilitychange', on); at(); document.body.classList.add('vnote'); setTimeout(noteOff, 15000); };
  if (!store.get('vidSeen')) { document.addEventListener('visibilitychange', on); on(); addEventListener('resize', at); } }

/* the step-by-step guide: one small box per part of the page, with Back and Next. It lights up the part it talks about */
const TOUR = [
  { on: ['.t-ring, .t-say, .t-say > *'], t: () => 'Start with this', p: () => 'Your score, how near your next college is, and the marks you should have had.' },
  { on: ['.t-dream'], live: '.t-wf button', t: () => $('.t-wf') ? 'What if you fix these?' : 'Your dream colleges', p: () => $('.t-wf') ? 'Tap a mistake to add or remove it. Your score changes at once. Try one now.' : 'See which ones this score clears, and how far the others are.' },
  { on: ['#must .t-cards', '#must .t-card:first-child'], t: () => 'What went wrong', p: () => `Your biggest leaks, worst first. Every card ends with its fix.${small.matches ? ' Swipe to see them all.' : ''}` },
  { on: ['#habit .t-me, #habit .t-pats', '#habit .t-pats', '#habit .t-me'], t: () => 'Your exam habits', p: () => 'What you keep doing in the exam without noticing, and what to do about it.' },
  { on: ['#redoBox', '#redoBox .t-bh, #redoBox .t-types'], t: () => 'Redo your mistakes', p: () => 'Start with blunders, the easiest marks to win back. The Redo button makes a short timed test.' },
  { on: ['#routePlan', '#routePlan .t-bh, #routePlan .t-days, #routePlan .t-stops', '#routePlan .t-bh, #routePlan .t-days'], t: () => `Your route for Mock ${T().mock + 1}`, p: () => 'What to attempt first and when to move on, planned from how this mock went.' },
  { on: ['#jump', '#jump button:nth-child(-n+4)'], t: () => 'Want to go deeper?', p: () => 'Open the ones marked ★ Must see first. The rest can wait.' },
  { on: ['#tabs'], t: () => 'Come back after every mock', p: () => 'Switch mocks here and check that the same mistakes are going away.' }
];
{ const tour = $('#tour'), hole = $('.tr-hole'), box = $('.tr-box'), beak = $('.tr-beak'), go = $('.tr-go'), calm = matchMedia('(prefers-reduced-motion:reduce)'); let n = -1, cur = null, run = 0, from = null, side = '';
  const barH = () => $('.bar').offsetHeight, clamp = (v, a, b) => Math.max(a, Math.min(v, b));
  // the frame around everything a step points at, as it would sit on the screen with the page scrolled to y
  const frame = (sel, y = scrollY) => { let l = 1e9, t = 1e9, r = -1e9, b = -1e9; document.querySelectorAll(sel).forEach(e => { const q = e.getBoundingClientRect(); if (q.width && q.height) { l = Math.min(l, q.left); t = Math.min(t, q.top); r = Math.max(r, q.right); b = Math.max(b, q.bottom); } });
    const W = document.documentElement.clientWidth, d = $(sel.split(',')[0]).closest('.bar') ? 0 : scrollY - y; l = Math.max(5, l - 8); r = Math.min(W - 5, r + 8); return { l, t: t + d - 8, w: r - l, h: b - t + 16 }; };
  const put = f => { hole.style.cssText = `left:${f.l}px;top:${f.t}px;width:${f.w}px;height:${f.h}px`; cur = f; };
  const seat = f => { const W = document.documentElement.clientWidth, H = innerHeight, w = box.offsetWidth, h = box.offsetHeight, g = 15, mid = f.l + f.w / 2, my = f.t + f.h / 2; let x = clamp(mid - w / 2, 10, W - w - 10), y;
    if (f.t + f.h + g + h <= H - 8) { side = 'b'; y = f.t + f.h + g; } else if (f.t - g - h >= 8) { side = 't'; y = f.t - g - h; }
    else if (f.l + f.w + g + w <= W - 10) { side = 'r'; x = f.l + f.w + g; y = clamp(my - h / 2, 10, H - h - 10); } else if (f.l - g - w >= 10) { side = 'l'; x = f.l - g - w; y = clamp(my - h / 2, 10, H - h - 10); }
    else { side = ''; x = clamp(f.l + f.w - w - 14, 10, W - w - 10); y = H - h - 10; }
    box.style.left = x + 'px'; box.style.top = y + 'px'; box.dataset.side = side; beak.style.left = side === 'b' || side === 't' ? clamp(mid - x, 24, w - 24) + 'px' : ''; beak.style.top = side === 'l' || side === 'r' ? clamp(my - y, 24, h - 24) + 'px' : ''; };
  const pick = () => { const room = innerHeight - barH() - box.offsetHeight - 40, S1 = TOUR[n].on; return S1.find(s => frame(s).h <= room) || S1[S1.length - 1]; };
  const sync = () => { if (n < 0 || run) return; const f = frame(TOUR[n].now); put(f); seat(f); };
  function step(i) { const s = TOUR[n = i], me = ++step.id; $('#trN').textContent = `${i + 1} of ${TOUR.length}`; $('#trT').textContent = s.t(); $('#trP').textContent = s.p(); $('.tr-dots').innerHTML = TOUR.map((_, k) => `<i${k === i ? ' class="on"' : ''}></i>`).join('');
    $('.tr-b').hidden = !i; go.textContent = i === TOUR.length - 1 ? 'Done' : 'Next'; s.now = pick();
    const max = document.documentElement.scrollHeight - innerHeight, top0 = frame(s.now, 0), y1 = $(s.now.split(',')[0]).closest('.bar') || top0.t + top0.h + box.offsetHeight + 24 <= innerHeight ? 0 : clamp(top0.t - barH() - 8, 0, max), y0 = scrollY, a = cur || frame(s.now), b = frame(s.now, y1), ms = calm.matches || document.hidden ? 0 : cur ? Math.min(620, 340 + Math.abs(y1 - y0) / 6) : 260, t0 = performance.now();
    box.classList.remove('in'); run = me; clearTimeout(step.tm);
    const end = () => { if (me !== step.id || run !== me) return; run = 0; clearTimeout(step.tm); scrollTo({ top: y1, behavior: 'instant' }); sync(); box.classList.add('in'); go.focus({ preventScroll: true }); };
    const tick = now => { if (me !== step.id || run !== me) return; const k = Math.min(1, (now - t0) / ms), e = k < .5 ? 4 * k ** 3 : 1 - (2 - 2 * k) ** 3 / 2; if (k >= 1) return end(); scrollTo({ top: y0 + (y1 - y0) * e, behavior: 'instant' }); put({ l: a.l + (b.l - a.l) * e, t: a.t + (b.t - a.t) * e, w: a.w + (b.w - a.w) * e, h: a.h + (b.h - a.h) * e }); requestAnimationFrame(tick); };
    if (ms) { requestAnimationFrame(tick); step.tm = setTimeout(end, ms + 250); } else end(); }
  step.id = 0;
  const open = by => { if (n >= 0) return; from = by; noteOff(); closeDrawer(); cur = null; tour.hidden = false; document.body.classList.add('touring'); step(0); };
  const shut = () => { if (n < 0) return; n = -1; run = 0; step.id++; clearTimeout(step.tm); tour.hidden = true; box.classList.remove('in'); document.body.classList.remove('touring'); const f = from && from.isConnected ? from : $('#guide'); f.focus({ preventScroll: true }); };
  const next = d => { const i = n + d; if (i >= TOUR.length) shut(); else if (i >= 0) step(i); };
  // while the guide is open only its own box works, plus the buttons a step invites you to try
  addEventListener('click', e => { const o = e.target.closest && e.target.closest('[data-tour]'); if (n < 0) { if (o) open(o); return; } if (e.target.closest('.tr-x')) shut(); else if (e.target.closest('.tr-go')) next(1); else if (e.target.closest('.tr-b')) next(-1);
    else if (TOUR[n].live && e.target.closest(TOUR[n].live)) { setTimeout(sync, 0); setTimeout(sync, 260); return; } e.preventDefault(); e.stopPropagation(); }, true);
  addEventListener('keydown', e => { if (n < 0) return; const k = e.key; if (k === 'Tab') { const L = [...box.querySelectorAll('button:not([hidden])'), ...(TOUR[n].live ? document.querySelectorAll(TOUR[n].live) : [])], i = L.indexOf(document.activeElement); L[(i + (e.shiftKey ? -1 : 1) + L.length) % L.length].focus({ preventScroll: true }); }
    else if (k === 'Escape') shut(); else if (k === 'ArrowRight') { if (n < TOUR.length - 1) next(1); } else if (k === 'ArrowLeft') next(-1); else { e.stopPropagation(); return; } e.preventDefault(); e.stopPropagation(); }, true);
  addEventListener('scroll', sync, { passive: true }); addEventListener('resize', () => { if (n >= 0) { cur = null; TOUR[n].now = pick(); run = 0; step.id++; box.classList.add('in'); sync(); } });
  addEventListener('scroll', () => $('#guide').classList.toggle('mini', scrollY > 160), { passive: true }); }
// the check-in never opens by itself: right after three hours nobody wants a form. It waits at the end of the page
})();
