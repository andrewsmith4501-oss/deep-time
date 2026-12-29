import sys,numpy as np,pickle,vox,cast; from vox import SR; from scipy.signal import lfilter
def tube(o,f,g):
    # a hollow crest or a metres-long neck: the call rings in its own pipe
    d=int(SR/(2*f)); y=o.copy()
    for c in range(len(o)):
        b=np.zeros(d+1); b[0]=1; a=np.zeros(d+1); a[0]=1; a[-1]=-g; a[-2]=-g*.35; w=lfilter([1],a/ (1+0*g),o[c]) if g*1.35<.98 else o[c]; y[c]=.45*o[c]+.75*w*(1-g)
    return y/np.abs(y).max()*.9
MO={ # takes, pool, rate factor, length factor or fixed, grit, edge, options
 'call':(3,'long',1,None,.9,.45,{}), 'idle':(3,'low',1.0,(.45,.60),.0,0,dict(drive=1.2,rel=.3)), 'threat':(3,'low',1.05,(.75,1.05),1.0,.18,dict(att=.18,drive=2.2,rel=.5)),
 'attack':(3,'short',1.10,(.35,.9),1.1,.7,dict(att=.008,drive=2.8,rel=.14)), 'hurt':(3,'short',1.38,(.3,.8),.6,.9,dict(att=.008,rel=.18,fall=.25)), 'alarm':(2,'short',1.22,(.45,.95),.5,.6,dict(att=.012,rel=.2,bend=.12)), 'die':(1,'long',.92,None,.8,.35,dict(fall=.45,rel=1.2,bend=0)) }
def cand(id,mood,rg):
    s=cast.S[id]; tk,pool,rf,ln,gk,ek,op=MO[mood]; P=s[pool]; lo,hi=s['len']; L=rg.uniform(lo,hi)*(1.05 if mood=='die' else 1) if ln is None else None
    if ln: a,b=ln; L=float(np.clip(rg.uniform(a,b)*(lo**.75),.22 if s['j'] in('sml','rap') else .4,2.6))
    r=s['r']*rf*rg.uniform(.88,1.13); nb=1 if mood in('idle','hurt') else 2; ids=[int(i) for i in rg.choice(P,min(nb,len(P)),replace=False)]; q=(lambda i:cast.RM.get(i,1) if s['j']=='rap' else 1); r0=r; body=[(ids[0],r*q(ids[0]))]+[(i,r*q(i)*rg.uniform(.88,1.18)) for i in ids[1:]]; r=r*q(ids[0])
    # make sure the main voice is long enough: slow a short grunt no further than the species allows
    R=dict(body=body,len=min(L,sum(len(vox.seg(i))/SR/r for i in ids)*.8) if mood in('call','die') else min(L,max(.25,len(vox.seg(ids[0]))/SR/r*1.05)) if mood not in('threat','idle') else min(L,len(vox.seg(ids[0]))/SR/r*1.02),b2=rg.uniform(.3,.9)*s.get('b2',1),bend=s.get('bend',.06),fall=.12,lo=s['lo'],drive=s['drive'],att=.035,rel=.45 if lo>1.5 else .16)
    sm=s['j'] in('sml','rap')
    if sm and mood in('attack','hurt','alarm'): R['len']=float(min(max(L*1.7,.35),len(vox.seg(ids[0]))/SR/r*1.05))
    if rg.random()<(.45 if sm else .25): R['body']=R['body'][:1]; R['len']=min(R['len'],len(vox.seg(ids[0]))/SR/r*1.05)
    if s['grit'] and gk and rg.random()>(.4 if sm else .1): g=int(rg.choice(s['grit'])); R['grit']=(g,r*rg.uniform(.95,1.5),gk*rg.uniform(.3,1.0),rg.uniform(.25,.85))
    if s['edge'] and ek and rg.random()>(.5 if sm else .3): R['edge']=(int(rg.choice(s['edge'])),r*rg.uniform(.9,1.5),ek*rg.uniform(.3,1.4))
    if s['sub']: R['sub']=(s['sub'][0]*rg.uniform(.5,1.1)*(.6 if mood in('hurt','alarm') else 1),s['sub'][1])
    if rg.random()<s.get('simple',0) and mood!='threat': [R.pop(k,None) for k in('grit','edge')]; R['body']=R['body'][:1]; R['len']=min(max(L,.45),len(vox.seg(ids[0]))/SR/r*1.05); R['bend']*=.4
    R.update(op); R['tilt']=dict(car=(.10,.42,.32,.13,.03),her=(.08,.42,.35,.13,.02),sau=(.16,.50,.27,.06,.01),rap=(.01,.17,.40,.36,.06)).get(s['j'])
    if mood in('call','die'): R['rel']=R['len']*(.5 if mood=='call' else .62); R['rc']=1.15; R['att']=min(.16,R['len']*.05)
    R['drive']=(1.1 if 'edge' not in R and 'grit' not in R and s.get('simple') else R['drive'])*(s['drive']/2)**.5
    if s.get('mono') : R['mono']=1
    return R
def bands(o):
    x=o.mean(0); F=np.abs(np.fft.rfft(x))**2; f=np.fft.rfftfreq(len(x),1/SR); T=F.sum()+1e-12; return [F[(f>=a)&(f<b)].sum()/T for a,b in((0,60),(60,250),(250,1000),(1000,3500),(3500,22050))]
def run(id,N=70):
    s=cast.S[id]; W,A=cast.J[s['j']]; out={}
    for mood,(tk,*_) in MO.items():
        N2=N*(2 if s['j'] in('rap','sml') else 1); rg=np.random.default_rng(abs(hash((id,mood)))%2**32 if 0 else sum(map(ord,id+mood))*977); C=[]
        for k in range(N2):
            R=cand(id,mood,rg); sd=int(rg.integers(1e9)); o=vox.build(R,np.random.default_rng(sd))
            tg=rg.uniform(.3,1.1)
            if s.get('tube') and mood not in('threat',): o=tube(o,s['tube'][0],s['tube'][1]*tg)
            sc,m=vox.judge(o,W,A); b=bands(o); x=o.mean(0); e=vox.env(x,40); 
            sc-=max(0,b[0]-.45)*1.2; hf=b[3]+b[4]; sc-=max(0,(.012 if s['j'] in('sau',) else .03)-hf)*6; sc-=max(0,b[4]-.25)*1.5 # must have weight without being only a rumble, presence without being only hiss
            sc-=.25*max(0,.10-np.percentile(e/e.max(),30))/.10*(mood in('call','threat')); sc-=max(0,s['len'][0]*.85-o.shape[1]/SR)/s['len'][0]*1.5*(mood in('call','die')); C.append((sc,k,R,sd,m,b,o,tg))
        C.sort(key=lambda c:-c[0]); T=[]; used=[]
        for c in C:
            key=c[2]['body'][0][0]
            if used.count(key)>=(1 if len(set(s[MO[mood][1]]))>tk else 2): continue
            used.append(key); T.append(c)
            if len(T)==tk: break
        out[mood]=[dict(tg=c[7],R=c[2],seed=c[3],score=float(c[0]),b=c[5],o=c[6].astype(np.float32),top=[(vox.ear.C[i].split(' ',1)[1][:14],round(float(c[4][i]),2)) for i in np.argsort(-c[4])[:5] if not vox.ear.C[i].endswith('Silence')][:3]) for c in T]
    pickle.dump(out,open(f'vo/{id}.pkl','wb')); 
    for mood,T in out.items(): print(f'{id:8s}{mood:7s}',' | '.join(f"{t['score']:.2f} {t['o'].shape[1]/SR:.1f}s "+','.join(f'{a} {b}' for a,b in t['top']) for t in T),flush=True)
if __name__=='__main__':
    import os; os.makedirs('vo',exist_ok=True)
    for id in sys.argv[1:]: run(id)
