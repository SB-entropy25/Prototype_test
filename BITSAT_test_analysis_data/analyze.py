"""Rebuilds every derived table from questions + attempts + events + rule_config.
   Works the same on real attempts: insert your raw events, then   python3 analyze.py bitsat.db
   sim_truth is used in ONE place only: to fake user A's replies to the guess-confirmation question."""
import sqlite3, sys, json, random, statistics as st
import time_rules as TR      # too slow / too fast / looks like a guess: compared with the class and with the student's own average, never a fixed time
from collections import defaultdict, Counter

def clk(s): s=int(s); return f'{s//3600}:{s//60%60:02d}:{s%60:02d}'
def rd(x,n=3): return None if x is None else round(x,n)
def div(a,b): return a/b if b else None
def phi(z):
    import math; return .5*(1+math.erf(z/2**.5))

def run(db):
    cx=sqlite3.connect(db); cx.row_factory=sqlite3.Row; cx.execute('PRAGMA foreign_keys=OFF')
    for t in ('visits','option_moves','responses','attempt_summary','minute_timeline','time_blocks','last_hour','impact_trail','impact_events',
              'rush_window_answers','rush_windows','guess_confirmations','strategy_confirmations','bonus_strategy','insights'): cx.execute(f'DELETE FROM {t}')
    put=lambda t,rows: rows and cx.executemany(f"INSERT INTO {t} VALUES ({','.join('?'*len(rows[0]))})",rows)
    cx.executemany('DELETE FROM rule_config WHERE key=?',[(k,) for k in TR.RETIRED]); cx.executemany('INSERT OR REPLACE INTO rule_config VALUES (?,?,?)',TR.RULES)
    if not cx.execute("SELECT 1 FROM sqlite_master WHERE name='question_timing'").fetchone():      # new database: class times are made by the portal setup
        import build_portal; build_portal.setup(cx)
    R={r['key']:r['value'] for r in cx.execute('SELECT * FROM rule_config')}
    CLS={r['question_id']:r['class_avg_sec'] for r in cx.execute('SELECT * FROM question_timing')}
    Q={r['question_id']:dict(r) for r in cx.execute('SELECT * FROM questions')}
    T={r['test_id']:dict(r) for r in cx.execute('SELECT * FROM tests')}
    truth={(r['attempt_id'],r['question_id']):r['how_answered'] for r in cx.execute('SELECT * FROM sim_truth')}
    res=lambda q,o: 'blank' if not o else 'correct' if o==Q[q]['correct_option'] else 'wrong'
    MK={'correct':3,'wrong':-1,'blank':0}
    A={}; vid=mid=0
    LH=R['last_hour_start_min']*60

    # ── pass 1: events -> visits, option_moves, responses ──
    for a in cx.execute('SELECT * FROM attempts ORDER BY attempt_id').fetchall():
        a=dict(a); i=a['attempt_id']; D=a['duration_sec']
        ev=cx.execute('SELECT * FROM events WHERE attempt_id=? ORDER BY seq',(i,)).fetchall()
        V=[];moves=[];cnt=Counter();cur=None;live=0;unlock=None;submit=None;pal={}
        for e in ev:
            t=e['t_ms']/1000;ty=e['event_type'];q=e['question_id']
            if ty=='Q_ENTER':
                cnt[q]+=1;vid+=1
                cur=dict(id=vid,q=q,order=len(V)+1,no=cnt[q],t0=t,nav=e['nav_method'],o0=e['option_before'],first=None,clicks=0,moves=[])
            elif ty in('OPTION_SELECT','OPTION_CHANGE','OPTION_CLEAR'):
                b,o=res(q,e['option_before']),res(q,e['option_after']);d=MK[o]-MK[b];live+=d;mid+=1
                cur['clicks']+=1
                if cur['first'] is None: cur['first']=t-cur['t0']
                m=dict(id=mid,q=q,v=cur['id'],t=t,f=e['option_before'],o=e['option_after'],tr=f'{b}>{o}',d=d,live=live);moves.append(m);cur['moves'].append(m)
            elif ty=='Q_LEAVE':
                cur.update(t1=t,dur=t-cur['t0'],o1=e['option_after'],mark=int('marked' in e['palette_after']))
                r0,r1=res(q,cur['o0']),res(q,cur['o1']);cur['res']=r1;cur['delta']=MK[r1]-MK[r0]
                o0,o1=cur['o0'],cur['o1']
                cur['act']=('answered' if o1 and not o0 else 'cleared' if o0 and not o1 else 'changed' if o0!=o1 else 're_confirmed' if o0 and cur['clicks']
                            else 'viewed_only' if o0 or not TR.worked_on(cur['dur'],CLS[q]) else 'left_blank')
                V.append(cur)
            elif ty=='BONUS_UNLOCK': unlock=t
            elif ty=='TEST_SUBMIT': submit=t;how=json.loads(e['meta'])['type']
            if q and e['palette_after']: pal[q]=e['palette_after']
        a.update(V=V,moves=moves,unlock=unlock,submit=submit,how=how,pal=pal,ev=ev); A[i]=a
        qs=[q for q in Q.values() if q['test_id']==a['test_id']]; a['qs']=qs; by=defaultdict(list)
        for v in V: by[v['q']].append(v)
        a['by']=by; a['r']={}
        # guess scoring: only behaviour, never correctness
        commits=[]
        for v in V:
            fm=next((m for m in v['moves'] if not m['f']),None)
            if fm and v['o1']: commits.append((fm['t'],v))
        opened=[(q['section'],sum(v['dur'] for v in by[q['question_id']]),CLS[q['question_id']]) for q in qs if not q['is_bonus'] and by.get(q['question_id'])]
        OWN=TR.own_average(opened); TRY=TR.own_average(opened,only_tried=True); a['own']=OWN
        fill=lambda d,q: d.get(q['section'],CLS[q['question_id']])      # a subject never opened has no average of its own
        fast=lambda v: TR.very_fast(v['dur'],fill(TRY,Q[v['q']]),CLS[v['q']])
        last_commit={v['q']:k for k,(t,v) in enumerate(commits)}
        a['commits']=commits
        for q in qs:
            k=q['question_id'];vs=by.get(k,[]);tot=sum(v['dur'] for v in vs);o=vs[-1]['o1'] if vs else None
            ms=[m for m in moves if m['q']==k];f=next((m['o'] for m in ms if m['o']),None)
            s=res(k,o); stat=s if s!='blank' else 'bonus_locked' if q['is_bonus'] and not unlock else 'unattempted' if vs else 'not_visited'
            g=None;sus=0;gt=None;av=None
            if o and k in last_commit:
                j=last_commit[k];_,v=commits[j];av=v['dur']
                prior=sum(x['dur'] for x in vs if x['order']<v['order'])
                near=[commits[x][1] for x in (j-1,j+1) if 0<=x<len(commits)]
                g=TR.speed_points(av,fill(TRY,q),CLS[k])
                g+=.15 if v['no']>1 else 0
                g+=.10 if q['difficulty']=='Hard' else 0
                g+=.10 if near and all(fast(x) for x in near) else 0
                g+=.10 if j and commits[j-1][1]['o1']==o and fast(commits[j-1][1]) and fast(v) else 0
                g=round(min(1,g),2)
                if g>=R['guess_cutoff']: sus=1;gt='after_effort' if prior>=TR.TRIED*CLS[k] else 'blind'
            ratio=tot/q['ideal_sec'];own=fill(OWN,q);slow=bool(vs) and TR.overtime(tot,own,CLS[k]);quick=TR.rushed(tot,own,CLS[k]);nch=sum(1 for m in ms if m['f'])
            eff=f'{res(k,f)}>{s}' if nch else None
            bucket=('bonus_locked' if stat=='bonus_locked' else 'not_seen' if stat=='not_visited' else
                    'guess' if sus else 'overtime_correct' if s=='correct' and slow else 'perfect' if s=='correct' else
                    'wasted' if s=='wrong' and quick else 'overtime_wrong' if s=='wrong' and slow else 'normal_wrong' if s=='wrong' else
                    'time_lost_blank' if TR.worked_on(tot,CLS[k]) else 'skipped')
            mt=None
            if s=='wrong': mt=('guess' if sus else 'changed_correct_to_wrong' if eff=='correct>wrong' else 'rushed' if quick else 'time_sink' if slow
                               else 'silly' if q['difficulty']=='Easy' else 'concept')
            a['r'][k]=dict(q=k,stat=stat,o=o,f=f,m=MK[s],n=len(vs),tot=tot,ratio=ratio,seen=vs[0]['t0'] if vs else None,
                fa=next((m['t'] for m in ms if m['o']),None),la=ms[-1]['t'] if ms and o else None,nch=nch,eff=eff,mark=int('marked' in pal.get(k,'')),
                av=av,g=g,sus=sus,gt=gt,b=bucket,mt=mt,rc=tot/CLS[k],ro=tot/own,bonus=q['is_bonus'])
        put('visits',[(v['id'],i,v['q'],v['order'],v['no'],v['t0'],v['t1'],rd(v['dur']),clk(v['t0']),v['nav'],v['o0'],v['o1'],rd(v['first']),v['clicks'],v['act'],v['mark'],v['res'],v['delta']) for v in V])
        put('option_moves',[(m['id'],i,m['q'],m['v'],m['t'],clk(m['t']),m['f'],m['o'],m['tr'],m['d'],m['live']) for m in moves])
        put('responses',[(i,k,r['stat'],r['o'],r['f'],r['m'],r['n'],rd(r['tot']),rd(r['ratio']),r['seen'],r['fa'],r['la'],r['nch'],r['eff'],r['mark'],rd(r['av']),r['g'],r['sus'],r['gt'],r['b'],r['mt'],rd(r['rc']),rd(r['ro'])) for k,r in a['r'].items()])

    # visits that were an honest solve (opened blank, answered, not a suspected guess)
    solved=lambda a,v: v['act']=='answered' and not a['r'][v['q']]['sus']
    key=lambda q: (Q[q]['section'],Q[q]['difficulty'])
    # ── baselines: pooled over all tests, shrunk to the difficulty average when thin ──
    def table(sel):
        n,c,tr=Counter(),Counter(),defaultdict(list)
        for a in A.values():
            for v in a['V']:
                if solved(a,v) and not Q[v['q']]['is_bonus'] and sel(v):
                    for kk in (key(v['q']),Q[v['q']]['difficulty']): n[kk]+=1;c[kk]+=v['res']=='correct';tr[kk].append(v['dur']/CLS[v['q']])
        def acc(q):
            d=Q[q]['difficulty'];p=(c[d]+1)/(n[d]+2);k=key(q);return (c[k]+8*p)/(n[k]+8)
        return acc,lambda q: st.median(tr[Q[q]['difficulty']]) if tr[Q[q]['difficulty']] else 1
    acc_all,tr_all=table(lambda v:True); acc_early,_=table(lambda v:v['t0']<LH); acc_back,tr_back=table(lambda v:v['no']>1)
    # each test has its own level, so shift expected accuracy by that test's own average gap
    shift={}
    for i,a in A.items():
        x=[((v['res']=='correct')-acc_all(v['q'])) for v in a['V'] if solved(a,v) and not Q[v['q']]['is_bonus']]; shift[i]=sum(x)/len(x)
    exp=lambda i,q,f=acc_all: min(.98,max(.05,f(q)+shift[i]))

    iid=rid=0; summary={}
    for i,a in A.items():
        V,rr,moves,D=a['V'],a['r'],a['moves'],a['duration_sec']; unlock,submit=a['unlock'],a['submit']
        main=[r for r in rr.values() if not r['bonus']];bon=[r for r in rr.values() if r['bonus']]
        c=sum(r['stat']=='correct' for r in main);w=sum(r['stat']=='wrong' for r in main)
        ms_,bs=sum(r['m'] for r in main),sum(r['m'] for r in bon);tot=ms_+bs
        fl=max([r['seen'] for r in main if r['seen'] is not None]);seen_all=all(r['seen'] is not None for r in main)
        f1=[v for v in V if v['no']==1 and v['act']=='answered' and not Q[v['q']]['is_bonus']]
        chg=[r for r in rr.values() if r['nch']]
        lost=sum(4 for r in chg if r['eff']=='correct>wrong');gain=sum(4 for r in chg if r['eff']=='wrong>correct')
        tst=T[a['test_id']];pct=100*phi((tot-tst['cohort_avg'])/tst['cohort_sd'])
        put('attempt_summary',[(i,ms_,bs,tot,c,w,130-c-w,rd(c/(c+w)),int(bool(unlock)),unlock,sum(r['stat']=='correct' for r in bon),sum(r['stat']=='wrong' for r in bon),
            sum(r['stat']=='unattempted' or r['stat']=='not_visited' for r in bon),fl if seen_all else None,rd(sum(v['res']=='correct' for v in f1)/len(f1)),
            sum(r['stat']=='wrong' for r in rr.values()),lost,gain,len(V),sum(v['nav']=='palette' for v in V),
            rd(sum(r['tot'] for r in main if r['stat']=='unattempted'),1),submit,a['how'],rd(pct,2),max(1,round(tst['cohort_size']*(1-pct/100))))])
        # ── minute timeline ──
        rows=[];ei=0;opt={};pal={};on=None
        for m in range(1,181):
            while ei<len(a['ev']) and a['ev'][ei]['t_ms']<=m*60000:
                e=a['ev'][ei];ei+=1
                if e['event_type']=='Q_ENTER': on=e['question_id']
                if e['question_id']:
                    opt[e['question_id']]=e['option_after'];pal[e['question_id']]=e['palette_after']
            x=Counter(res(q,o) for q,o in opt.items());end=m*60>submit
            rows.append((i,m,3*x['correct']-x['wrong'],x['correct']+x['wrong'],x['correct'],x['wrong'],sum('marked' in p for p in pal.values()),len(pal),
                         None if end else on,None if end else Q[on]['section'],int(bool(unlock and m*60>=unlock and not end))))
        put('minute_timeline',rows)

        # ── rush windows ──
        commit={v['q']:(t,v) for t,v in a['commits']}
        sus=sorted((commit[r['q']][0],r['q']) for r in main if r['sus'])
        win=R['rush_window_min']*60;zone=D-R['rush_zone_last_min']*60
        def groups(items,need):          # union of all windows holding >= need guesses
            keep=set()
            for x,(t,_) in enumerate(items):
                w_=[y for y in range(x,len(items)) if items[y][0]-t<=win]
                if len(w_)>=need: keep|=set(w_)
            out=[]
            for y in sorted(keep):
                if out and items[y][0]-items[out[-1][-1]][0]<=win: out[-1].append(y)
                else: out.append([y])
            fin=[]
            for g in out:                # drop stray early/late guesses (>3 min gap) if the core alone meets the rule
                parts=[[g[0]]]
                for y in g[1:]:
                    if items[y][0]-items[parts[-1][-1]][0]>180: parts.append([y])
                    else: parts[-1].append(y)
                core=max(parts,key=len); fin.append(core if len(core)>=need else g)
            return [[items[y] for y in g] for g in fin]
        need=int(R['rush_min_random']);inz=[x for x in sus if x[0]>=zone];outz=[x for x in sus if x[0]<zone]
        found=[('RUSH',g) for g in groups(inz,need)]+[('outside_last_45',g) for g in groups(outz,need)]
        used={q for _,g in found for _,q in g}
        found+=[('below_threshold',g) for g in groups([x for x in inz if x[1] not in used],3)]
        rush=None
        for status,g in sorted(found,key=lambda x:x[1][0][0]):
            rid+=1;qs_=[q for _,q in g];s0=commit[qs_[0]][1]['t0'];s1=commit[qs_[-1]][1]['t1']
            cc=sum(rr[q]['stat']=='correct' for q in qs_);oo=Counter(rr[q]['o'] for q in qs_).most_common(1)[0]
            mx=max(sum(0<=t2-t<=win for t2,_ in g) for t,_ in g)
            put('rush_windows',[(rid,i,status,s0,s1,clk(s0),clk(s1),rd((D-s0)/60,1),len(g),mx,cc,len(g)-cc,3*cc-(len(g)-cc),
                rd(sum(rr[q]['av'] for q in qs_)/len(g),1),oo[0],rd(oo[1]/len(g),2),int(bool(unlock and unlock>=s0)))])
            put('rush_window_answers',[(rid,q,t,rd(rr[q]['av'],1),rr[q]['o'],rr[q]['stat'],rr[q]['g'],rr[q]['gt']) for t,q in g])
            if status=='RUSH' and (rush is None or len(g)>len(rush['q'])): rush=dict(q=qs_,s0=s0,s1=s1,id=rid,mx=mx)
        a['rush']=rush; small=[q for s_,g in found if s_=='below_threshold' for _,q in g]
        # ── confirmations (user's reply; simulated here, real answer from UI later) ──
        rnd=random.Random(f'confirm-{i}');asked=f"{tst['test_date']}T12:20:00+05:30"; said={}
        for r in rr.values():
            if not r['sus']: continue
            tr=truth.get((i,r['q']),'solved');u='no_reply' if rnd.random()<.07 else {'solved':'knew_it'}.get(tr,tr)
            said[r['q']]=u
            put('guess_confirmations',[(i,r['q'],asked,f"{r['gt']} guess",u,None if u=='no_reply' else int(u!='knew_it'))])
        # ── bonus strategy ──
        gq=rush['q'] if rush else small if unlock else []
        route=('rush_to_bonus' if rush and unlock else 'rush_no_bonus' if rush else 'bonus_no_rush' if unlock else 'no_bonus')
        put('strategy_confirmations',[(i,'Did you fill answers at random so that the bonus section would open?',
             {'rush_to_bonus':'yes','rush_no_bonus':'yes_but_ran_out','bonus_no_rush':'no','no_bonus':'no'}[route],asked)])
        gc=sum(rr[q]['stat']=='correct' for q in gq);gw=len(gq)-gc;gm=3*gc-gw
        start=commit[gq[0]][1]['t0'] if gq else unlock
        blanks0=sum(1 for r in main if r['fa'] is None or r['fa']>=start) if start else 130-c-w
        alt_n=alt=None;mins=None
        if gq:
            # same minutes spent solving the guessed questions properly, best value first
            mins=(submit-start)/60;left=submit-start;alt_n=0;alt=0.
            cand=sorted(((4*exp(i,q,acc_back)-1,CLS[q]*tr_back(q)) for q in gq),key=lambda x:-x[0]/x[1])
            for val,sec in cand:
                if val>0 and sec<=left: left-=sec;alt_n+=1;alt+=val
        strat=gm+bs if gq or unlock else None
        gv=strat-alt if gq else None; dg=bs-alt if gq else None   # expected blind-guess marks = 0
        vd=lambda x: None if x is None else 'effective' if x>=R['verdict_margin'] else 'backfired' if x<=-R['verdict_margin'] else 'neutral'
        put('bonus_strategy',[(i,route,blanks0,len(gq),sum(said.get(q) in('blind_guess','eliminated_options') for q in gq),gc,gw,gm,0.0 if gq else None,
            rd((D-unlock)/60,1) if unlock else None,sum(r['stat'] in('correct','wrong') for r in bon),sum(r['stat']=='correct' for r in bon),bs,strat,rd(mins,1),alt_n,rd(alt,1),rd(gv,1),rd(dg,1),vd(gv),vd(dg))])
        # ── 10-minute blocks + last hour ──
        guess_q={r['q'] for r in rr.values() if r['sus']};rs=set(gq)
        def slice_(lo,hi):
            F=[v for v in V if lo<=next((m['t'] for m in v['moves']),-1)<hi and v['act']=='answered']
            mv=[m for m in moves if lo<=m['t']<hi];ch=[m for m in mv if m['f']]
            S_=[v for v in F if v['q'] not in guess_q];tm=Counter()
            for v in V:
                ov=max(0,min(hi,v['t1'])-max(lo,v['t0']))
                if not ov: continue
                k=('bonus' if Q[v['q']]['is_bonus'] else 'rush' if v['q'] in rs and v['act']=='answered' else 'none' if rr[v['q']]['stat']=='unattempted'
                   else 'new' if v['no']==1 else 'revisit'); tm[k]+=ov
            return F,S_,ch,mv,tm
        blocks=[]
        for b in range(18):
            lo,hi=b*600,(b+1)*600+(1 if b==17 else 0);F,S_,ch,mv,tm=slice_(lo,hi)
            cc=sum(v['res']=='correct' for v in F);sc=sum(v['res']=='correct' for v in S_)
            row=(i,b+1,b*10,b*10+10,int(b>=12),len(F),len(S_),len(F)-len(S_),cc,rd(div(cc,len(F))),rd(div(sc,len(S_))),sum(m['d'] for m in mv),len(ch),sum(m['d'] for m in ch),
                 rd(div(sum(v['dur'] for v in F),len(F)),1),rd(div(sum(v['dur']/CLS[v['q']] for v in S_),len(S_)),2),*(rd(tm[k],1) for k in('new','revisit','rush','bonus','none')))
            blocks.append(row)
        put('time_blocks',blocks)
        F,S_,ch,mv,tm=slice_(LH,D+1);_,S0,_,mv0,_=slice_(0,LH)
        at=sum(m['d'] for m in mv0);lhm=tot-at;before=at/(LH/3600)
        pc_=lambda s: st.median(v['dur']/CLS[v['q']] for v in s) if s else None
        ac=lambda s: div(sum(v['res']=='correct' for v in s),len(s))
        smain=[v for v in S_ if not Q[v['q']]['is_bonus']];ex=st.mean(exp(i,v['q'],acc_early) for v in smain) if smain else None
        fat=ac(smain)-ex if smain else None
        isb=lambda m: Q[m['q']]['is_bonus'];chm=sum(m['d'] for m in ch if not isb(m))
        gmk=sum(m['d'] for m in mv if not m['f'] and not isb(m) and m['q'] in guess_q);bm=sum(m['d'] for m in mv if isb(m));sol=lhm-chm-gmk-bm
        L6=blocks[12:];lab=lambda r:f'{r[2]}-{r[3]} min ({r[11]:+d})'
        pat=('fatigue: accuracy fell' if fat is not None and fat<-.08 else 'held up well' if fat is not None and fat>=0 else
             'bonus carried the hour' if lhm>0 and bm>=.35*lhm else 'guess-heavy finish' if len(gq)>=10 else 'slight fade')
        put('last_hour',[(i,at,tot,lhm,rd(before,1),rd(100*(lhm/before-1),1),rd(pc_(S0),2),rd(pc_(S_),2),len(F),len(S_),len(F)-len(S_),rd(ac(smain)),rd(ac(S0)),rd(ex),rd(fat),sol,gmk,chm,bm,
            *(rd(tm[k]/60,1) for k in('new','revisit','rush','bonus','none')),lab(max(L6,key=lambda r:r[11])),lab(min(L6,key=lambda r:r[11])),pat)])
        # ── impact after a wrong / sink / blank / guess / correct ──
        eff=[v for v in V if v['act'] in('answered','left_blank') and not Q[v['q']]['is_bonus']]
        N=int(R['impact_window']);streak=0
        own=[v['dur']/CLS[v['q']]/tr_all(v['q']) for v in eff if solved(a,v)];own=st.median(own)
        for x,v in enumerate(eff):
            g=v['q'] in guess_q;tg=[]
            if v['act']=='answered' and not g:
                streak=streak+1 if v['res']=='wrong' else 0
                tg.append('AFTER_WRONG' if v['res']=='wrong' else 'AFTER_CORRECT')
                if streak==2: tg.append('AFTER_2_WRONG_IN_ROW')
            if TR.overtime(v['dur'],a['own'].get(Q[v['q']]['section'],CLS[v['q']]),CLS[v['q']]): tg.append('AFTER_TIME_SINK')
            if v['act']=='left_blank': tg.append('AFTER_EFFORT_LEFT_BLANK')
            nx=[y for y in eff[x+1:x+1+N] if y['q'] not in guess_q and y['t0']-v['t1']<900]
            if not nx: continue
            an=[y for y in nx if y['act']=='answered']
            for t_ in tg:
                iid+=1;e_=[exp(i,y['q']) for y in an];k=sum(y['res']=='correct' for y in an)
                tr=st.median(y['dur']/CLS[y['q']]/tr_all(y['q']) for y in nx)
                put('impact_events',[(iid,i,t_,v['id'],v['q'],v['t1'],clk(v['t1']),len(nx),len(an),k,rd(div(k,len(an))),rd(st.mean(e_)) if e_ else None,
                    rd(k/len(an)-st.mean(e_)) if e_ else None,rd(tr,2),rd(own,2),rd(100*(tr/own-1),1),rd(4*(k-sum(e_)),2) if e_ else None)])
                put('impact_trail',[(iid,n+1,y['id'],y['q'],y['res'],rd(exp(i,y['q'])),rd(y['dur']/CLS[y['q']],2)) for n,y in enumerate(nx)])
        summary[i]=dict(tot=tot,route=route,gq=gq,gm=gm,bs=bs,strat=strat,alt=alt,gv=gv,dg=dg,mins=mins,fat=fat,lhm=lhm,before=before,lost=lost,gain=gain,
                        unlock=unlock,blanks=130-c-w,main=main,start=start,pat=pat,ex=ex,acl=ac(smain),D=D)
    # ── insight cards ──
    for i,s in summary.items():
        K=[];add=lambda *x:K.append(x);g=len(s['gq'])
        if s['route']=='rush_to_bonus':
            v='effective' if s['gv']>=3 else 'backfired' if s['gv']<=-3 else 'neutral'
            add('rush_bonus',{'effective':'good','backfired':'bad'}.get(v,'info'),f"Guess-then-bonus {dict(effective='worked',backfired='backfired',neutral='made little difference')[v]}: {s['strat']:+d} marks",
                f"{g} random answers gave {s['gm']:+d}, the bonus gave {s['bs']:+d}. Solving those blanks for the same {s['mins']:.0f} minutes was worth about {s['alt']:+.0f}.",
                dict(guess_marks=s['gm'],bonus_marks=s['bs'],alt_marks=rd(s['alt'],1)))
            if abs(s['gm'])>=4: add('luck','info',f"{abs(s['gm'])} of those marks were {'good' if s['gm']>0 else 'bad'} luck","A blind 1-in-4 guess is worth exactly 0 on average (+3 x 1/4 - 1 x 3/4).",dict(guess_marks=s['gm'],expected=0))
        elif s['route']=='rush_no_bonus':
            add('rush_bonus','bad',f"Rushed {g} answers but the bonus never opened",f"{s['blanks']} questions were still blank at the bell. The guesses gave {s['gm']:+d}.",dict(blanks=s['blanks'],guess_marks=s['gm']))
        elif s['route']=='bonus_no_rush':
            add('rush_bonus','good',f"Bonus opened without a rush: {s['bs']:+d} marks",f"{(s['D']-s['unlock'])/60:.0f} minutes were left when it opened. Guesses before it: {g}.",dict(bonus_marks=s['bs'],guesses=g))
        else: add('rush_bonus','info',f"No bonus: {s['blanks']} questions left blank","All 130 must be answered before the 12 bonus questions open.",dict(blanks=s['blanks']))
        add('last_hour','info' if s['fat'] is None else 'good' if s['fat']>=0 else 'bad' if s['fat']<-.08 else 'info',f"Last hour: {s['lhm']:+d} marks"+('' if s['fat'] is None else f", accuracy {100*s['fat']:+.0f} points vs your normal"),
            f"Pattern: {s['pat']}. "+(f"Accuracy on solved questions was {100*s['acl']:.0f}% against an expected {100*s['ex']:.0f}%." if s['ex'] else ''),dict(marks=s['lhm'],before=rd(s['before'],1)))
        im={r['trigger_type']:r for r in cx.execute('SELECT * FROM v_impact_summary WHERE attempt_id=?',(i,))}
        sk=im.get('AFTER_TIME_SINK')
        if sk and sk['next_answered'] and sk['next_answered']>=8 and sk['accuracy_impact']<=-.05:
            add('impact','bad',f"After a time sink, accuracy dropped {abs(100*sk['accuracy_impact']):.0f} points",f"{sk['times']} sinks. Next-5 accuracy was {100*sk['next_accuracy']:.0f}% against an expected {100*sk['expected_accuracy']:.0f}%.",dict(n=sk['next_answered']))
        if s['lost'] or s['gain']:
            net=s['gain']-s['lost'];add('changes','good' if net>0 else 'bad' if net<0 else 'info',f"Changing answers: {net:+d} marks",f"Gained {s['gain']}, lost {s['lost']}.",dict(gained=s['gain'],lost=s['lost']))
        dead=sum(r['tot'] for r in s['main'] if r['stat']=='unattempted')
        if dead>300: add('dead_time','bad',f"{dead/60:.0f} minutes went to questions left blank","This time produced no marks.",dict(sec=rd(dead,0)))
        put('insights',[(i,n+1,k,t_,h,d,json.dumps(e)) for n,(k,t_,h,d,e) in enumerate(K)])
    cx.commit();cx.execute('PRAGMA foreign_keys=ON');bad=cx.execute('PRAGMA foreign_key_check').fetchall();cx.close();assert not bad,bad[:3]
if __name__=='__main__': run(sys.argv[1] if len(sys.argv)>1 else 'bitsat.db')
