import numpy as np,json,ear,sys; from env import esc,norm,SR,bp,mp3,bk; from vox import slow,env as en,lufs,sat; from scipy.ndimage import uniform_filter1d
rg=np.random.default_rng(11)
def cut(x,a,b,fi=.004,fo=.05): y=x[int(a*SR):int(b*SR)].copy(); n=max(8,int(fi*SR)); m=min(len(y)//2,int(fo*SR)); y[:n]*=np.linspace(0,1,n); y[-m:]*=np.linspace(1,0,m)**1.5; return y/(np.abs(y).max()+1e-9)
def hits(x,k,gap=.12,pre=.006,L=.4,th=.25):
    # find the k cleanest separate attacks in a recording
    e=np.abs(x); e=uniform_filter1d(e,int(.004*SR)); d=np.maximum(0,np.diff(uniform_filter1d(np.log(e+1e-4),int(.006*SR)),prepend=0)); s=d*e; P=[]; s=s.copy()
    while len(P)<k and s.max()>0:
        i=int(s.argmax()); 
        if e[i:i+800].max()<th*e.max(): s[max(0,i-200):i+200]=0; continue
        P.append(i); s[max(0,i-int(gap*SR)):i+int(gap*SR)]=0
    return [cut(x,max(0,i/SR-pre),min(len(x)/SR,i/SR+L),.002,L*.6) for i in sorted(P)]
def mix(L,*parts):
    o=np.zeros(int(L*SR))
    for x,at,g in parts: i=int(at*SR); m=min(len(x),len(o)-i); o[i:i+m]+=x[:m]*g
    f=int(.06*SR); o[-f:]*=np.linspace(1,0,f); return o/(np.abs(o).max()+1e-9)*.9
R=lambda a,b: rg.uniform(a,b); pick=lambda L: L[rg.integers(len(L))]; dec=lambda x,t: x*np.exp(-np.arange(len(x))/SR/t)
clap=hits(esc('2-76408-C-22'),12,.3,L=.3)+hits(esc('2-76408-A-22'),8,.3,L=.3); knock=hits(esc('1-81001-A-30'),7,.15,L=.35); crack=hits(esc('3-103401-A-33'),12,.08,L=.22)+hits(esc('2-123712-A-33'),4,.3,L=.2)
wood=esc('4-117630-A-25'); leaf=esc('3-94342-A-25'); grav=esc('4-117627-A-25'); munch=esc('5-127990-A-2'); chewA=bp(esc('5-204114-A-29'),120); chewB=bp(esc('3-169907-A-29'),120); air=bp(esc('1-51035-A-16'),90); sl=lambda x,r: slow(x/np.abs(x).max(),r)
wet=hits(chewA,12,.25,L=.30)+hits(chewB,9,.25,L=.32)+hits(bp(esc('2-122763-B-29'),90),3,.5,L=.3); crun=hits(esc('5-244310-A-25'),8,.35,L=.3)+hits(grav,8,.3,L=.3); step=hits(wood,8,.35,L=.5)+hits(leaf,6,.35,L=.5)
stone=esc('4-174797-A-15'); big=[cut(stone,.78,2.6,fo=.8),cut(stone,3.45,4.95,fo=.8)]; small=[cut(esc('3-164594-A-15'),.05,.75,fo=.3),cut(esc('3-164593-A-15'),.05,.8,fo=.3),cut(esc('3-164595-A-15'),0,.9,fo=.3),cut(esc('3-164592-A-15'),0,.7,fo=.3),cut(esc('5-241846-A-15'),3.15,3.8,fo=.3)]
def swish(L,lo,hi,p=1.7): x=norm(air); a=rg.integers(0,len(x)-int(L*SR)-1); y=bp(x[a:a+int(L*SR)],lo,hi); u=np.linspace(0,1,len(y)); return y*np.sin(np.pi*u**R(.7,1.0))**p/np.abs(y).max()
F={}
HUM=[i for i,c in enumerate(ear.C) if c.split(' ',1)[1].split(',')[0] in('Speech','Cough','Throat clearing','Groan','Grunt','Burping','Fart','Child speech','Pig','Oink','Whispering','Sneeze','Gunshot','Explosion','Fireworks','Glass','Machine gun')]
def best(f,k,n=26): L=[(float(ear.ear(x,SR,full=True)[HUM].max()),i,x) for i,x in enumerate(f() for _ in range(n))]; L.sort(key=lambda q:q[:2]); return [q[2] for q in L[:k]] # keep the takes with no hint of a person in them
F['hit']=best(lambda:mix(.55,(sl(bp(pick(clap),None,5200),R(.38,.55)),0,1),(bp(sl(pick(knock),R(.34,.46)),30,420),0,1.15),(bp(sl(pick(step),.6),200),.01,.22)),6)
F['crunch']=best(lambda:mix(.62,(sl(pick(crack),R(.55,.9)),0,.9),(sl(pick(crack),R(.5,1)),R(.05,.1),.65),(sl(pick(crack),R(.7,1.2)),R(.13,.22),.45),(sl(pick(crun),R(.6,.85)),.0,.7),(sl(pick(wet),R(.55,.75)),.02,.6),(bp(sl(pick(knock),.5),40,500),0,.5)),6)
F['chew']=best(lambda:mix(.55,(sl(pick(wet),R(.6,.85)),0,1),(sl(pick(wet),R(.6,.9)),R(.12,.2),.6),(sl(pick(crack),R(.8,1.2)),R(.05,.2),.18)),7)
F['gulp']=[mix(.6,(sl(cut(esc(n),a,b),r),0,1)) for n,a,b,r in (('5-243635-A-29',.55,.85,.62),('5-243635-A-29',1.25,1.7,.72),('1-56270-A-29',.95,1.2,.62),('2-122763-B-29',1.45,1.8,.75),('1-56270-A-29',2.55,2.95,.68))]
F['tear']=[mix(.7,(dec(sl(cut(leaf,a,a+.35,.05),R(.75,1.1))[::-1].copy()[::-1],.35),0,.9),(sl(pick(wet),R(.5,.7)),.02,.8),(sl(pick(crack),R(1.0,1.5)),R(.04,.12),.35),(sl(cut(grav,a+.2,a+.6),R(.9,1.3)),.03,.35)) for a in (.1,1.35,2.05,2.8,3.5)]
F['snap']=[mix(.32,(sl(bp(pick(knock),300),R(1.1,1.5)),0,1),(sl(pick(clap),R(.7,.95)),.006,.6),(sl(pick(crack),R(1,1.4)),.012,.4)) for _ in range(5)]
F['fall']=[mix(2.0,(bp(sl(pick(knock),R(.20,.27)),24,300),0,1.5),(sl(bp(pick(clap),None,3000),R(.28,.36)),.004,.8),(bp(sl(pick(knock),R(.26,.34)),30,400),R(.12,.2),.7),(sl(pick(step),R(.42,.6)),.02,.75),(sl(pick(step),R(.5,.75)),R(.18,.3),.5),(sl(pick(step),R(.55,.8)),R(.42,.6),.28),(sl(pick(crack),R(.5,.8)),R(.05,.25),.32),(sl(pick(crack),R(.6,1)),R(.2,.5),.18)) for _ in range(6)]
F['splash']=[mix(2.2,(sl(big[k%2],R(.55,.8)),0,1),(sl(pick(small),R(.4,.6)),R(.0,.05),.5),(sl(pick(small),R(.45,.8)),R(.25,.5),.3),(sl(pick(small),R(.6,.9)),R(.6,1.0),.16)) for k in range(6)]
F['rustle']=[cut(sl(s,R(.8,1.05)),0,.5,.01,.25)*.9 for s in step[:8]]
F['creak']=[mix(L,(sl(cut(esc(n),a,b,.05,.2),r),0,1)) for n,a,b,r,L in (('2-91912-B-33',.35,1.05,.62,1.3),('2-91912-B-33',2.3,3.5,.7,1.7),('2-91912-B-33',.35,1.05,.9,.9),('3-103401-A-33',.15,.9,.5,1.6),('3-103401-A-33',3.4,4.1,.55,1.4))]
F['flap']=[mix(.6,(swish(.5,60,1500,2.0),0,1),(bp(sl(pick(clap),R(.3,.42)),40,1400),R(.2,.25),.55)) for _ in range(5)]
F['whoosh']=[swish(R(.5,.7),140,3800)*.9 for _ in range(5)]
snow=hits(bp(esc('5-263501-A-25'),90),8,.4,L=.42); wetf=hits(bp(esc('1-51147-A-25'),90),6,.3,L=.3); lf=hits(bp(leaf,250),9,.33,L=.42); gr=hits(bp(grav,300),9,.3,L=.3); wd=hits(bp(wood,220),9,.35,L=.42)
F['litter']=best(lambda:mix(.46,(pick(lf),0,1),(pick(wd),R(0,.02),.6),(sl(pick(crack),R(1.1,1.7)),R(.01,.08),.12)),7)
F['swish']=[(lambda y: y/np.abs(y).max()*.9)(swish(R(.32,.42),900,6500,1.5)) for _ in range(5)]
F['squelch']=best(lambda:mix(.6,(sl(pick(snow),R(.6,.8)),0,1),(sl(pick(wet),R(.5,.65)),R(.2,.28),.35),(bp(sl(pick(wetf),.6),None,1800),.0,.5)),6)
F['grit']=[mix(.32,(pick(gr),0,1),(pick(gr),R(.02,.06),.4)) for _ in range(6)]
F['munch']=best(lambda:mix(.72,(sl(pick(crun),R(.8,1.05)),0,.9),(sl(pick(wet),R(.75,.95)),.03,.4),(sl(pick(crun),R(.75,1.0)),R(.24,.30),.75),(sl(pick(lf),R(.9,1.2)),R(.1,.35),.35)),7)
F['gulp']=[mix(1.1,(sl(pick(small),R(.75,1.0)),0,.55),(sl(pick(small),R(.8,1.1)),R(.12,.22),.3),(g,.42,.95)) for g in F['gulp']]
def th(n,a,b,r,g=.8):
    x=norm(bp(esc(n),28)); y=cut(x,a,b,.01,1.6); t=sl(cut(x,min(a+1.2,b-2),b,.6,2.2),r); return mix(8.5,(y,0,1),(t,max(.6,(b-a)-1.9),g),(sl(t,.8),max(.6,(b-a)-1.9)+2.2,g*.5))
F['thunder']=[th('5-156999-A-19',1.0,5,.62),th('4-161519-A-19',1.8,5,.6),th('3-144891-A-19',.6,5,.65),th('4-156993-A-19',.6,5,.6)]
# the valley's own small animals, one phrase each
F['song']=[cut(bp(esc('2-122616-A-14'),1200),0,1.35),cut(bp(esc('2-122616-A-14'),1200),2.45,4.3),cut(bp(esc('4-187769-B-14',cl=14),1500),.8,2.3),cut(bp(esc('4-187769-B-14',cl=14),1500),3.2,4.9),cut(bp(esc('4-223127-A-14',cl=16),1500),1.55,2.4),cut(bp(esc('3-181132-A-14',cl=16),1500),.3,1.35),cut(bp(esc('3-181132-A-14',cl=16),1500),3.95,4.5)]
F['croak']=[cut(esc('1-75162-A-9',cl=20),.0,1.0),cut(esc('1-75162-A-9',cl=20),1.0,2.6),cut(esc('4-188287-A-9',cl=20),0,1.65),cut(esc('4-188287-A-9',cl=20),1.75,3.05)]
fr=bp(esc('5-187201-B-4',cl=8),180); F['ribbit']=[cut(fr,a,b,.01,.08) for a,b in ((.05,.45),(.72,1.02),(1.35,1.6),(2.0,2.35),(2.75,3.05),(3.1,3.4))]
cr=bp(esc('3-134802-A-13',cl=16),1500); F['cricket']=[cut(cr,a,b,.01,.06) for a,b in ((.62,.98),(1.18,1.5),(1.68,2.0),(2.18,2.5),(3.65,3.98))]
F['buzz']=[cut(bp(esc(n),110),a,b,.4,.5) for n,a,b in (('4-191246-A-7',.2,1.9),('4-191246-A-7',1.9,3.7),('5-195517-A-7',.7,2.2),('1-46938-A-7',1.4,2.7),('1-46938-A-7',2.7,4.9))]
G={'foley':['hit','crunch','chew','gulp','tear','snap','fall','splash','rustle','creak','flap','whoosh','litter','swish','squelch','grit','munch'],'wild':['song','croak','ribbit','cricket','buzz'],'thunder':['thunder']}
T={'litter':-16,'swish':-18,'squelch':-16,'grit':-17,'munch':-16,'hit':-14,'crunch':-14,'chew':-15,'gulp':-15,'tear':-14,'snap':-14,'fall':-13,'splash':-14,'rustle':-16,'creak':-17,'flap':-15,'whoosh':-16,'thunder':-13,'song':-15,'croak':-15,'ribbit':-15,'cricket':-17,'buzz':-17}
meta=json.load(open('out/meta.json')); meta['sprites']={}
for g,names in G.items():
    at=.05; out=[np.zeros(int(.05*SR))]; meta['sprites'][g]={}
    for n in names:
        P=[]
        for x in F[n]:
            k=10**((T[n]-lufs(x))/20); x=x*k; pk=np.abs(x).max(); x=x*min(1,.92/pk) if pk<1.6 else sat(x/pk*1.25,1.6)/1.0*.92/np.abs(sat(x/pk*1.25,1.6)).max(); P.append([round(at,4),round(len(x)/SR,4)]); out+=[x,np.zeros(int(.08*SR))]; at+=len(x)/SR+int(.08*SR)/SR
        meta['sprites'][g][n]=P
        print(f'{n:8s}{len(P)}',' | '.join(','.join(f"{a.split(' ',1)[1][:12]} {b}" for a,b in [q for q in ear.ear(x,SR,4) if 'Silence' not in q[0]][:2]) for x in F[n]))
    x=np.concatenate(out); mp3(np.stack([x,x]) if g=='thunder' and 0 else x[None],g,'80k' if g!='wild' else '72k')
json.dump(meta,open('out/meta.json','w'))
