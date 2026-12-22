"""bitsat.db -> json/test_XX.json (one file per result screen), json/overview.json, csv/*.csv"""
import sqlite3,json,csv,pathlib,sys
cx=sqlite3.connect('bitsat.db');cx.row_factory=sqlite3.Row
q=lambda s,*a:[dict(r) for r in cx.execute(s,a)]
one=lambda s,*a:(q(s,*a) or [None])[0]
drop=lambda d,*k:{x:y for x,y in d.items() if x not in k}
J=pathlib.Path('json');J.mkdir(exist_ok=True);K=pathlib.Path('csv');K.mkdir(exist_ok=True)
for a in q('select * from attempts'):
    i=a['attempt_id'];hist={}
    for v in q('select * from visits where attempt_id=? order by visit_order',i):
        hist.setdefault(v['question_id'],[]).append(dict(visit=v['visit_no'],at=v['enter_clock'],at_sec=round(v['enter_sec'],1),spent_sec=round(v['spent_sec'],1),
            action=v['action'],option_before=v['option_on_enter'],option_after=v['option_on_leave'],marked=bool(v['marked_on_leave']),result_after=v['result_on_leave'],marks_change=v['marks_delta'],came_by=v['nav_method']))
    Q=[]
    for r in q('select q.*,r.* from questions q join responses r using(question_id) where r.attempt_id=? order by q_no',i):
        Q.append({**drop(r,'attempt_id','test_id'),'history':hist.get(r['question_id'],[])})
    rush=q('select * from rush_windows where attempt_id=?',i)
    for w in rush: w['answers']=q('select * from rush_window_answers where rush_id=? order by t_sec',w['rush_id'])
    imp=q('select * from impact_events where attempt_id=? order by t_sec',i)
    tr={}
    for t in q('select t.* from impact_trail t join impact_events e using(impact_id) where e.attempt_id=? order by step',i): tr.setdefault(t['impact_id'],[]).append(drop(t,'impact_id'))
    for e in imp: e['next_questions']=tr.get(e['impact_id'],[])
    d=dict(attempt=a,test=one('select * from tests where test_id=?',a['test_id']),summary=one('select * from attempt_summary where attempt_id=?',i),
        insights=[{**x,'evidence':json.loads(x['evidence'])} for x in q('select * from insights where attempt_id=? order by rank',i)],
        sections=q('select * from v_section_summary where attempt_id=?',i),questions=Q,movements=q('select * from v_movements where attempt_id=? order by step',i),
        minute_timeline=q('select * from minute_timeline where attempt_id=?',i),time_blocks=q('select * from time_blocks where attempt_id=?',i),
        last_hour=dict(summary=one('select * from last_hour where attempt_id=?',i),sections=q('select * from v_last_hour_sections where attempt_id=?',i)),
        rush=dict(windows=rush,confirmations=q('select * from guess_confirmations where attempt_id=?',i),strategy_confirmation=one('select * from strategy_confirmations where attempt_id=?',i),
                  bonus_strategy=one('select * from bonus_strategy where attempt_id=?',i)),
        impact=dict(summary=q('select * from v_impact_summary where attempt_id=?',i),events=imp))
    (J/f'test_{i:02d}.json').write_text(json.dumps(d,separators=(',',':')))
(J/'overview.json').write_text(json.dumps(dict(user=one('select * from users'),rules=q('select * from exam_rules'),rule_config=q('select * from rule_config'),
    tests=q('select t.*,s.* from tests t join attempts a using(test_id) join attempt_summary s using(attempt_id)'),bonus_strategy=q('select * from bonus_strategy'),last_hour=q('select * from last_hour'),
    last_hour_trend=q('select * from v_last_hour_trend'),impact_by_step=q('select * from v_impact_by_step'),chapters=q('select * from v_chapter_summary'),platform_features=q('select * from platform_features')),indent=1))
for t in q("select name from sqlite_master where type in('table','view') order by 1"):
    c=cx.execute(f"select * from {t['name']}")
    with open(K/f"{t['name']}.csv",'w',newline='',encoding='utf-8') as f: w=csv.writer(f);w.writerow([x[0] for x in c.description]);w.writerows(c)
for t in q("select name from sqlite_master where type='table' order by 1"): print(t['name'],cx.execute(f"select count(*) from {t['name']}").fetchone()[0])
