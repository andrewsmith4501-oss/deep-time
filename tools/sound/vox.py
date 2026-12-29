# Dinosaur voices from real animals: slowed, cross-modulated and layered, then judged by a trained classifier.
import numpy as np,soundfile as sf,pickle,sys,os,json,re
os.environ['OMP_NUM_THREADS']='1'
from functools import lru_cache
from scipy.ndimage import uniform_filter1d,gaussian_filter1d,uniform_filter
from scipy.signal import butter,sosfilt,sosfiltfilt,stft,istft,resample
import ear
SR=44100; E='/home/claude/karolpiczak/esc-50/audio/'; EV=pickle.load(open('ev.pkl','rb'))
def bp(x,lo=None,hi=None,o=2):
    if lo: x=sosfiltfilt(butter(o,lo,'hp',fs=SR,output='sos'),x)
    if hi and hi<SR*.49: x=sosfiltfilt(butter(o,hi,'lp',fs=SR,output='sos'),x)
    return x
@lru_cache(64)
def clean(f,depth=22):
    x,sr=sf.read(E+f); x=x if x.ndim==1 else x.mean(1); x=bp(x,40)
    f_,t,Z=stft(x,SR,nperseg=1024,noverlap=768); M=np.abs(Z); fr=M.sum(0); ok=fr>fr.max()*1e-5; q=np.quantile(fr[ok],.12); N=np.median(M[:,ok&(fr<=max(q,1e-9))],1)[:,None] if ok.sum()>8 else np.zeros((M.shape[0],1))
    P=uniform_filter(M**2,(3,5)); g=np.clip(1-3.2*N**2/(P+1e-12),10**(-depth/20),1); g=uniform_filter(np.sqrt(g),(3,3)); _,y=istft(Z*g,SR,nperseg=1024,noverlap=768); return y[:len(x)]
@lru_cache(512)
def seg(i):
    d=EV[i]; x=clean(d['f']); a=max(0,int((d['a']-.02)*SR)); b=min(len(x),int((d['b']+.05)*SR)); y=x[a:b].copy(); e=np.sqrt(uniform_filter1d(y*y,900)+1e-12); on=np.flatnonzero(e>e.max()*.12); y=y[max(0,on[0]-300):on[-1]+900]
    n=min(400,len(y)//8); y[:n]*=np.linspace(0,1,n); m=min(2200,len(y)//4); y[-m:]*=np.linspace(1,0,m)**1.5; return y/(np.sqrt((y**2).mean())+1e-9)*.1
def slow(x,rate,bend=0,fall=0,rng=None):
    # varispeed with a moving hand: the pitch leans up into the call and sags at the end
    x=resample(np.pad(x,(256,256)),2*(len(x)+512)); n=int((len(x)-1024)/2/rate); u=np.linspace(0,1,n); r=rate*2*(1+bend*np.sin(np.pi*np.minimum(1,u*1.25))-fall*np.clip(u-.55,0,1)/.45)
    if rng is not None: w=gaussian_filter1d(rng.standard_normal(n//256+8),6); w=np.interp(np.arange(n)/256,np.arange(len(w)),w/ (np.abs(w).max()+1e-9)); r=r*(1+.02*w)
    p=512+np.cumsum(r); p=p[p<len(x)-2]; k=p.astype(int); fr=p-k; return x[k]*(1-fr)+x[k+1]*fr
def env(x,ms=12): return np.sqrt(uniform_filter1d(x*x,max(3,int(ms*SR/1000)))+1e-12)
def fit(x,n,rng=None):
    if len(x)>=n: y=x[:n].copy(); m=min(n//3,int(.25*SR)); y[-m:]*=np.linspace(1,0,m)**1.4; return y
    return np.pad(x,(0,n-len(x)))
def loop(x,n):
    # carry a texture on past its own length with crossfaded repeats
    if len(x)>=n: return x[:n]
    f=min(len(x)//3,int(.18*SR)); o=np.zeros(n+len(x)); p=0; w=np.sin(np.linspace(0,np.pi/2,f))
    while p<n: y=x.copy(); y[:f]*=w; y[-f:]*=w[::-1]; o[p:p+len(y)]+=y; p+=len(y)-f
    return o[:n]
def lufs(x):
    f=np.fft.rfftfreq(len(x),1/SR); X=np.fft.rfft(x); w=(12194**2*f**4)/((f**2+20.6**2)*np.sqrt((f**2+107.7**2)*(f**2+737.9**2))*(f**2+12194**2)+1e-9)*1.2589; y=np.fft.irfft(X*np.sqrt(w),len(x)); # half-way between A and flat: the lows count, as they do to an ear at this level
    e=uniform_filter1d(y*y,int(.2*SR)); return 10*np.log10(e.max()+1e-12)
def sat(x,d): m=np.abs(x).max()+1e-9; y=resample(x,2*len(x)); y=np.tanh(y/m*d)/np.tanh(d); return resample(y,len(x))*m
BD=((0,60),(60,250),(250,1000),(1000,3500),(3500,16000))
def match(o,T):
    # pull the five broad bands towards a target tilt, never more than a mixer would
    f=np.fft.rfftfreq(o.shape[1],1/SR); X=np.fft.rfft(o,axis=1); P=(np.abs(X)**2).sum(0); tot=P.sum()+1e-12; g=[]
    for (a,b),t in zip(BD,T): s=P[(f>=a)&(f<b)].sum()/tot; g.append(np.clip(10*np.log10((t+1e-4)/(s+1e-4)),-9,9)*.8)
    c=np.log2([35,125,500,1900,6500]); G=np.interp(np.log2(f+8),c,g); return np.fft.irfft(X*10**(G/20),o.shape[1],axis=1)
def build(R,rng):
    """R: body [(ev,rate)], grit, edge, air, sub with gains; returns stereo"""
    B=[slow(seg(i),r,R.get('bend',.06),R.get('fall',.12),rng) for i,r in R['body']]; n=max(len(b) for b in B)
    if R.get('len'): n=int(R['len']*SR)
    b0=np.zeros(n); off=0
    for k,b in enumerate(B):
        if k==0: m0=len(b)
        if k==1 and R.get('len') and m0<n*.8: # a second surge carries the call on
            f=int(min(m0,len(b))*.4); at=m0-f; w=np.sin(np.linspace(0,np.pi/2,f)); b=b.copy(); b[:f]*=w; b0[max(0,m0-f):min(n,m0)]*=w[::-1][:max(0,min(n,m0)-max(0,m0-f))]; b0+=fit(np.pad(b,(at,0)),n)*R.get('b2',.6)**.4
            continue
        b=fit(b,n) if k==0 else fit(np.pad(b,(int(rng.uniform(.01,.06)*SR),0)),n); b0+=b*(1 if k==0 else R.get('b2',.6))
    e=env(b0,60); e/=e.max(); L=b0.copy(); Rr=b0.copy()
    if R.get('grit'):
        i,r,g,am=R['grit']; q=slow(seg(i),r,0,0,rng); q=q[int(.04*len(q)):int(.96*len(q))]; q=loop(q,n); fe=env(q,3)/(env(q,90)+1e-6); fe=np.clip(fe/ (np.percentile(fe,92)+1e-9),0,1.35)
        b0=b0*(1-am+am*fe); q2=np.roll(q,int(.021*SR)); L=b0+q*g*e**.8; Rr=b0+q2*g*e**.8
    if R.get('edge'):
        i,r,g=R['edge']; q=bp(slow(seg(i),r,.04,.1,rng),500); pk=int(np.argmax(uniform_filter1d(e,2000))); at=int(np.clip(pk-len(q)*rng.uniform(.3,.6),0,max(0,n-len(q)))); q=np.pad(q,(at,max(0,n-len(q)-at)))[:n]; m=min(n//4,int(.2*SR)); q[-m:]*=np.linspace(1,0,m); # one cry riding on the loudest part
        L=L+q*g*e**1.3; Rr=Rr+np.roll(q,int(.009*SR))*g*e**1.3*.9
    if R.get('sub'):
        g,div=R['sub']; s=slow(seg(R['body'][0][0]),R['body'][0][1]*div,.03,.1,rng); s=bp(fit(loop(s,n),n),26,105); s*= .1/(np.sqrt((s**2).mean())+1e-9); L=L+s*g*e; Rr=Rr+s*g*e
    o=np.stack([L,Rr]); d=R.get('drive',1.5); a=min(n//3,int(R.get('att',.03)*SR)); T=np.ones(n); T[:a]=np.sin(np.linspace(0,np.pi/2,a)); z=min(int(n*.6),int(R.get('rel',.35)*SR)); T[-z:]*=np.cos(np.linspace(0,np.pi/2,z))**R.get('rc',1.6)
    o=np.stack([bp(sat(c*T,d),R.get('lo',32),R.get('hi')) for c in o]); 
    if R.get('tilt'): o=match(o,R['tilt'])
    if R.get('mono'): o=o.mean(0,keepdims=True)
    return o/(np.abs(o).max()+1e-9)*.9
IDX={re.sub(r'^\d+ ','',c).split(',')[0].split(' (')[0]:i for i,c in enumerate(ear.C)}
def judge(o,want,avoid):
    m=ear.ear(o.mean(0),SR,full=True); return sum(m[IDX[k]]*v for k,v in want.items())/sum(want.values())-sum(m[IDX[k]]*v for k,v in avoid.items()),m
