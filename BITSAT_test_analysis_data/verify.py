"""Independent checks. Re-reads raw events with separate code and compares with the derived tables."""
import sqlite3,sys,collections as C
cx=sqlite3.connect(sys.argv[1] if len(sys.argv)>1 else 'bitsat.db');f=lambda q,*a:cx.execute(q,a).fetchall();n=0
def ok(name,c):
    global n;n+=1;print('PASS' if c else 'FAIL',name);assert c,name
ok('10 tests x 142 questions',f('select count(*),count(distinct test_id) from questions')==[(1420,10)])
ok('section split 30/30/10/20/40 + 3/3/3/3',all(dict(((s,b),k) for s,b,k in f('select section,is_bonus,count(*) from questions where test_id=? group by 1,2',t))==
   {('Physics',0):30,('Chemistry',0):30,('English',0):10,('Logical Reasoning',0):20,('Mathematics',0):40,('Physics',1):3,('Chemistry',1):3,('Mathematics',1):3,('Logical Reasoning',1):3} for t in range(1,11)))
ok('142 response rows per attempt',set(k for _,k in f('select attempt_id,count(*) from responses group by 1'))=={142})
key=dict(f('select question_id,correct_option from questions'));bon=dict(f('select question_id,is_bonus from questions'))
for i in range(1,11):
    ev=f('select t_ms,event_type,question_id,option_before,option_after,seq,palette_before,palette_after from events where attempt_id=? order by seq',i)
    ok(f'T{i} time never goes back, ends by 180:00',all(a[0]<=b[0] for a,b in zip(ev,ev[1:])) and ev[-1][0]<=10800000 and [e[5] for e in ev]==list(range(1,len(ev)+1)))
    opt={};open_=None;spent=C.Counter();vis=C.Counter();t0=0;unlock=None;bad=0;pal={}
    for t,ty,q,b,o,_,pb,pa in ev:
        if ty=='Q_ENTER': bad+=open_ is not None;open_=q;t0=t;vis[q]+=1
        if ty=='Q_LEAVE': bad+=open_!=q;spent[q]+=t-t0;open_=None
        if ty.startswith('OPTION'): bad+=open_!=q or opt.get(q)!=b;opt[q]=o
        if q: bad+=pal.get(q,'not_visited')!=pb;pal[q]=pa
        if ty=='BONUS_UNLOCK': unlock=t;bad+=any(not opt.get(k) for k in key if k[:3]==f'T{i:02d}' and not bon[k])
        if q: bad+=(bon[q]==1)!=(unlock is not None and t>=unlock)
    ok(f'T{i} log replays cleanly; bonus only after all 130; main locked after unlock',bad==0)
    sc=sum(3 if key[q]==o else -1 for q,o in opt.items() if o)
    s=f('select main_score+bonus_score,total_score,correct*3-wrong,main_score,correct+wrong+unattempted from attempt_summary where attempt_id=?',i)[0]
    ok(f'T{i} score {sc} matches everywhere',sc==s[0]==s[1] and s[2]==s[3] and s[4]==130 and sc==f('select sum(marks) from responses where attempt_id=?',i)[0][0]
       ==f('select live_score from minute_timeline where attempt_id=? and minute=180',i)[0][0]==f('select sum(net_marks) from time_blocks where attempt_id=?',i)[0][0]==f('select sum(marks_delta) from visits where attempt_id=?',i)[0][0])
    r={q:(v,t) for q,v,t in f('select question_id,visits,total_sec from responses where attempt_id=?',i)}
    ok(f'T{i} visits and time match raw log',all(r[q][0]==vis[q] and abs(r[q][1]-spent[q]/1000)<.01 for q in r))
    gap=ev[-1][0]/1000-sum(spent.values())/1000
    ok(f'T{i} every second accounted for (bonus prompt {gap:.0f}s)',0<=gap<=20.1)
    L=f('select marks_last_hour,marks_solving+marks_guessing+marks_changes+marks_bonus,min_new+min_revisit+min_rush_guess+min_bonus+min_no_output from last_hour where attempt_id=?',i)[0]
    ok(f'T{i} last-hour parts add up',L[0]==L[1] and -.7<L[2]-(ev[-1][0]/60000-120)<.4)
    for rid,st,a,b,k in f('select rush_id,status,start_sec,end_sec,random_answers from rush_windows where attempt_id=?',i):
        ts=[x for x, in f('select t_sec from rush_window_answers where rush_id=? order by 1',rid)]
        if st=='RUSH': ok(f'T{i} rush rule: >=6 in 10 min, inside last 45',any(sum(0<=y-x<=600 for y in ts)>=6 for x in ts) and min(ts)>=8100)
        if st=='outside_last_45': ok(f'T{i} outside-zone rush kept separate',max(ts)<8100)
        if st=='below_threshold': ok(f'T{i} {k} guesses stays below the rule',k<6)
# time labels: re-checked here from scratch. Only two yardsticks: own subject average in this test, and the class average for that question
cls=dict(f('select question_id,class_avg_sec from question_timing'));meta={q:(s,b) for q,s,b in f('select question_id,section,is_bonus from questions')}
for i in range(1,11):
    R=f('select question_id,status,total_sec,visits,suspected_guess,change_effect,time_bucket,mistake_type from responses where attempt_id=?',i);by=C.defaultdict(list)
    for q,st_,t,v,*_ in R:
        if v and not meta[q][1]: by[meta[q][0]].append(t)
    own={s:sum(x)/len(x) for s,x in by.items()};bad=0
    for q,st_,t,v,g,ce,tb,mt in R:
        if meta[q][1] or not v: continue
        o,c=own[meta[q][0]],cls[q];over=(t>2*o and t>c) or t>1.75*c;rush=t<.75*o and t<.5*c
        if st_=='correct' and not g: bad+=(tb=='overtime_correct')!=over or (tb=='perfect')==over
        if st_=='wrong' and not g: bad+=(tb=='overtime_wrong')!=over or (tb=='wasted')!=rush
        if st_=='wrong' and not g and ce!='correct>wrong': bad+=(mt=='time_sink')!=over or (mt=='rushed')!=rush
        if st_=='unattempted': bad+=(tb=='time_lost_blank')!=(t>=.25*c)
    ok(f'T{i} overtime, rushed and blank labels follow own average and class time only',bad==0)
ok('no rule uses the allotted time or fixed seconds',not f("select 1 from rule_config where key in ('fast_ratio','fast_abs_sec','time_sink_ratio') or meaning like '%ideal%'"))
ok('no overtime flag on a question you did faster than the class',not f("select 1 from responses r join question_timing t using(question_id) where r.time_bucket like 'overtime%' and r.total_sec<=t.class_avg_sec"))
Yr={t:int(b.split()[1]) for t,b in f('select test_id,based_on from test_patterns')};have={y for y, in f('select distinct year from campus_cutoffs')}
ok('every mock has the official cutoffs of its own paper year',set(Yr.values())<=have and f('select count(*) from campus_cutoffs where cutoff not between 1 and 390')==[(0,)])
ok('spot check against the BITS list',dict(((c,y),v) for c,y,v in f("select code,year,cutoff from campus_cutoffs where code in ('PIL-CS','GOA-ECE','HYD-CS')"))=={('PIL-CS',2023):331,('PIL-CS',2024):327,('PIL-CS',2025):304,('PIL-CS',2026):308,('GOA-ECE',2023):267,('GOA-ECE',2024):287,('GOA-ECE',2025):255,('GOA-ECE',2026):261,('HYD-CS',2023):284,('HYD-CS',2024):298,('HYD-CS',2025):270,('HYD-CS',2026):272})
d=f("select r.suspected_guess,t.how_answered in ('blind_guess','eliminated_options'),count(*) from responses r join sim_truth t using(attempt_id,question_id) where r.status in ('correct','wrong') group by 1,2");m={(a,b):c for a,b,c in d}
print(f"\nguess detector vs answer key: caught {m[1,1]} of {m[1,1]+m[0,1]} guesses, {m.get((1,0),0)} false alarms in {m.get((1,0),0)+m[0,0]} solved answers")
print(f'{n} checks passed')
