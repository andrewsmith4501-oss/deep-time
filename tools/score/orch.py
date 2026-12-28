"""Tiny orchestral sampler: plays note lists through VSCO 2 CE (CC0) samples, seats them on a stage, adds a hall."""
import json,re,itertools,subprocess,numpy as np,soundfile as sf
from scipy.signal import fftconvolve,butter,sosfilt
from scipy.ndimage import map_coordinates
SR=44100; M=json.load(open('map.json')); P='/tmp/ext/vsco/Percussion/'; rnd=np.random.default_rng(5)
N=dict(C=0,D=2,E=4,F=5,G=7,A=9,B=11)
def mid(s): m=re.match(r'([A-G])([#b]?)(-?\d)$',s); return N[m[1]]+{'#':1,'b':-1,'':0}[m[2]]+12*(int(m[3])+1)
# seat: pan (-1..1), depth (0 near..1 far), loudness, release
SEAT=dict(vln=(-.55,.35,1,.45),vlnT=(-.55,.45,.9,.4),vlnP=(-.5,.3,.8,.3),vlnS=(-.5,.35,1,.18),vla=(.22,.4,.9,.45),vlaT=(.2,.45,.8,.4),vlaS=(.2,.38,1,.18),vc=(.48,.35,1.05,.5),vcT=(.48,.45,.8,.4),vcS=(.48,.35,1.1,.2),vcP=(.45,.3,.9,.4),cb=(.68,.45,1,.5),cbS=(.65,.42,1.1,.25),harp=(-.32,.3,.75,1.4),hn=(-.28,.7,1.05,.45),hnS=(-.28,.7,1,.2),tbn=(.42,.75,.95,.4),tbnS=(.42,.7,1,.2),tba=(.55,.75,.95,.4),tbaS=(.55,.7,1,.2),tpt=(.2,.75,.75,.35),fl=(-.12,.45,.62,.3),flE=(-.12,.45,.62,.35),ob=(.08,.45,.55,.3),cl=(-.06,.5,.62,.35),bn=(.14,.5,.62,.35),glk=(-.4,.6,.32,1.5),mar=(.3,.5,.55,.8))
C={}
def load(f):
    if f in C: return C[f]
    x,sr=sf.read(f,always_2d=True,dtype='float32'); x=np.repeat(x,2,1) if x.shape[1]==1 else x[:,:2]
    if sr!=SR: x=np.stack([np.interp(np.arange(int(len(x)*SR/sr))*sr/SR,np.arange(len(x)),x[:,c]) for c in (0,1)],1).astype('float32')
    e=np.abs(x).max(1); k=np.argmax(e>.04*e.max()); x=x[max(0,k-220):]; C[f]=x; return x
def pick(ins,m,v):
    S=M[ins]; vs=sorted({s[2] for s in S['s']}); want=vs[min(len(vs)-1,int(v*len(vs)*.999))]; best=[]
    for s in S['s']:
        root=s[1]+S['off']; c=s[4] if abs(s[4])<=35 and s[3]==S['off'] else 0; best.append((abs(root-m)+abs(s[2]-want)*2.2+rnd.random()*.5,s,root+c/100))
    return min(best,key=lambda b:b[0])
class Score:
    def __init__(s,bpm,bars,beats=4,tail=5): s.spb=60/bpm; s.b=beats; s.len=bars*beats*s.spb; n=int((s.len+tail)*SR); s.dry=np.zeros((n,2),'float32'); s.wet=np.zeros((n,2),'float32'); s.dyn=lambda b:1.
    def put(s,x,t,pan,dep,g):
        i=int(max(0,t)*SR); x=x[:max(0,len(s.dry)-i)]
        if not len(x): return
        mo=x.mean(1,keepdims=True); w=.55; x=mo*(1-w)+x*w; a=(pan+1)*np.pi/4; y=x*np.array([np.cos(a),np.sin(a)],'float32')*1.35*g; s.dry[i:i+len(y)]+=y*(1-dep*.45); s.wet[i:i+len(y)]+=y*(.45+dep*.75)
    def note(s,ins,beat,dur,m,v=.6,rel=None,att=None,swell=0,g=1):
        if isinstance(m,str): m=mid(m)
        _,smp,root=pick(ins,m,v); x=load(smp[0]); r=2**((m-root)/12); pan,dep,lv,rl=SEAT[ins]; rl=rel or rl; sus=ins in('vln','vlnT','vla','vlaT','vc','vcT','cb','hn','tbn','tba','tpt','fl','flE','ob','cl','bn'); T=dur*s.spb+(.05 if sus else 0); n=min(int((T+rl)*SR),int(len(x)/r)-4)
        if n<200: return
        p=np.arange(n)*r; y=np.stack([map_coordinates(x[:int(n*r)+4,c],[p],order=2,mode='nearest',prefilter=True) for c in (0,1)],1).astype('float32')
        head=y[:SR*2]; k=.12/(np.sqrt((head**2).mean())+1e-5) if sus else .55/(np.abs(head).max()+1e-5); t=np.arange(n)/SR; e=np.clip((T+rl-t)/rl,0,1)**1.6 if (sus or ins in('harp','glk','mar')) else np.clip((T+rl-t)/rl,0,1)
        if att: e=e*np.clip(t/att,0,1)**1.3
        if swell: e=e*(1+swell*np.sin(np.clip(t/T,0,1)*np.pi))
        end=len(x)/r/SR
        if sus and T+rl>end: e=e*np.clip((n/SR-t)/.5,0,1)
        jit=rnd.normal(0,.009) if sus else rnd.normal(0,.006); s.put(y*e[:,None].astype('float32'),beat*s.spb-(.06 if sus else 0)+jit+.05,pan,dep,k*lv*g*v**1.35*s.dyn(beat)*(1+rnd.normal(0,.05)))
    def line(s,ins,beat,txt,v=.6,oct=0,**k):
        ins=[ins] if isinstance(ins,str) else ins
        for w in txt.replace('|',' ').split():
            a=w.split(':'); d=float(a[1]); 
            if a[0]!='-':
                for i in ins: s.note(i,beat,d,mid(a[0])+12*oct,v*(float(a[2]) if len(a)>2 else 1),**k)
            beat+=d
        return beat
    def hit(s,f,beat,g=1,pan=0,dep=.7,rate=1,end=None,fade=.4):
        x=load(P+f); n=int(len(x)/rate)-3; p=np.arange(n)*rate; y=np.stack([map_coordinates(x[:,c],[p],order=1) for c in (0,1)],1).astype('float32')
        if end: n=min(n,int(end*s.spb*SR)); y=y[:n]*np.clip((n-np.arange(n))/(fade*SR),0,1)[:,None].astype('float32')
        s.put(y/(np.abs(y).max()+1e-5)*.6,beat*s.spb+.05,pan,dep,g*s.dyn(beat))
    def timp(s,beat,m,g=.7,roll=0):
        m=mid(m) if isinstance(m,str) else m; k,root=(1,41.8) if m<44 else (2,47.6); r=2**((m-root)/12)
        if roll: s.hit(f'Timpani/Rolls/Timpani{k}_Roll_v5_rr1_Sum.wav',beat,g,.1,.7,r,roll)
        else: s.hit(f'Timpani/Timpani{k}_Hit_v3_rr{rnd.integers(1,3)}_Sum.wav',beat,g,.1,.7,r)
    def swellcym(s,beat,g=.3,kind='Short'):
        x=load(P+f'susCymb1-cresc-{kind}_v1.wav'); pk=np.argmax(np.convolve(np.abs(x[:,0]),np.ones(4000)/4000,'same'))/SR; s.hit(f'susCymb1-cresc-{kind}_v1.wav',beat-pk/s.spb,g,-.2,.8)
    def pads(s,beat,chords,v=.4,parts=(('cb',28,43),('vc',38,55),('vla',53,67),('vln',62,76),('vln',67,83)),each=4,**k):
        prev=None
        for c in chords:
            d=each
            if isinstance(c,tuple): c,d=c
            m=re.match(r'([A-G][#b]?)([a-z0-9]*)(?:/([A-G][#b]?))?$',c); R=(N[m[1][0]]+{'#':1,'b':-1}.get(m[1][1:],0))%12; q={'':(0,4,7),'m':(0,3,7),'m7':(0,3,7,10),'maj7':(0,4,7,11),'add9':(0,2,4,7),'sus2':(0,2,7),'sus4':(0,5,7),'madd9':(0,2,3,7),'dim':(0,3,6),'7':(0,4,7,10),'m9':(0,2,3,7,10)}[m[2]]; pcs=[(R+i)%12 for i in q]; B=(N[m[3][0]]+{'#':1,'b':-1}.get(m[3][1:],0))%12 if m[3] else R
            opts=[]
            for j,(ins,lo,hi) in enumerate(parts): opts.append([p for p in range(lo,hi+1) if p%12==(B if j==0 else None)] if j==0 else [p for p in range(lo,hi+1) if p%12 in ((B,(R+7)%12) if j==1 else pcs)])
            best=None
            for co in itertools.product(*opts):
                if any(a>=b for a,b in zip(co,co[1:])): continue
                miss=len(set(pcs)-{p%12 for p in co}); mv=sum(abs(a-b)+(.5 if a!=b else 0) for a,b in zip(co,prev)) if prev else sum(abs(a-(lo+hi)/2) for a,(i,lo,hi) in zip(co,parts))*.5; sc=miss*9+mv+sum(1.5 for a,b in zip(co[1:],co[2:]) if b-a<3)+.12*sum(abs(a-(lo+hi)/2) for a,(i,lo,hi) in zip(co,parts))
                if best is None or sc<best[0]: best=(sc,co)
            prev=best[1]
            for p,(ins,_,_) in zip(prev,parts): s.note(ins,beat,d,p,v,swell=k.get('swell',.18),att=k.get('att',.25),g=k.get('g',1))
            beat+=d
        return beat
    def master(s,name,lufs=-19,tail=None,br='128k',loop=False):
        n=int(2.9*SR); t=np.arange(n)/SR; r=np.random.default_rng(3); ir=r.normal(size=(n,2)).astype('float32'); lo=sosfilt(butter(2,1700,fs=SR,output='sos'),ir,axis=0); mi=sosfilt(butter(2,[1700,5200],'band',fs=SR,output='sos'),ir,axis=0); hi=sosfilt(butter(2,5200,'high',fs=SR,output='sos'),ir,axis=0); ir=(lo*np.exp(-t*2.5)[:,None]*1.0+mi*np.exp(-t*3.4)[:,None]*.8+hi*np.exp(-t*6.5)[:,None]*.45)*np.clip(t/.02,0,1)[:,None]; ir=np.concatenate([np.zeros((int(.022*SR),2)),ir]); 
        for ms,g in((17,.5),(29,.42),(41,.36),(53,.25),(71,.2)): ir[int(ms*SR/1000),0]+=g*18; ir[int(ms*1.13*SR/1000),1]+=g*18
        ir/=np.sqrt((ir**2).sum(0)); w=sosfilt(butter(1,110,'high',fs=SR,output='sos'),s.wet,axis=0); y=s.dry+np.stack([fftconvolve(w[:,c],ir[:,c])[:len(w)] for c in (0,1)],1)*.62
        y=sosfilt(butter(2,28,'high',fs=SR,output='sos'),y,axis=0); L=int(s.len*SR)
        if loop: L+=int(.05*SR)*0; z=y[L:].copy(); y=y[:L]; y[:len(z)]+=z[:L]
        else: f=int(3.5*SR); y[-f:]*=(np.linspace(1,0,f)**1.5)[:,None]
        if not loop: k=np.nonzero(np.abs(y).max(1)>np.abs(y).max()*.0012)[0][-1]+1; y=y[:k]; f=min(k,int(1.2*SR)); y[-f:]*=np.linspace(1,0,f)[:,None]
        y=y/np.abs(y).max()*.5; sf.write('/tmp/m.wav',y.astype('float32'),SR,subtype='FLOAT')
        q=subprocess.run(['ffmpeg','-hide_banner','-i','/tmp/m.wav','-af','ebur128=peak=true','-f','null','-'],capture_output=True,text=True).stderr; I=float(re.findall(r'I:\s+(-?[\d.]+) LUFS',q)[-1]); g=lufs-I
        subprocess.run(['ffmpeg','-y','-v','error','-i','/tmp/m.wav','-af',f'equalizer=f=280:t=q:w=1:g=-1.5,equalizer=f=3200:t=q:w=.8:g=1.8,highshelf=f=7000:g=3.5,volume={g}dB,alimiter=limit=0.84:level=0:attack=4:release=120','-ar','44100','-c:a','libmp3lame','-b:a',br,f'out/{name}.mp3'],check=True)
        if 0: subprocess.run(['ffmpeg','-y','-v','error','-i','/tmp/m.wav','-af',f'volume={g}dB,alimiter=limit=0.84:level=0:latency=1','-ar','44100',f'out/{name}.wav'],check=True)
        import os; print(name,round(len(y)/SR,1),'s  in',round(I,1),'LUFS  gain',round(g,1),' ',os.path.getsize(f'out/{name}.mp3')//1024,'KB')
