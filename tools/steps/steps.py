"""Renders the footstep set: recorded footsteps (Kenney Impact Sounds, CC0) and soft bass drum hits (VSCO 2 CE, CC0), reshaped so weight rolls in instead of clicking."""
import glob,json,subprocess,numpy as np
from scipy.signal import butter,sosfilt
SR=44100; K='/tmp/ext2/kenney-impact-sounds-for-godot/'; V='/tmp/ext/vsco/Percussion/'; R=np.random.default_rng(4)
def load(f):
    x=np.frombuffer(subprocess.run(['ffmpeg','-v','error','-i',f,'-f','f32le','-ac','1','-ar',str(SR),'-'],capture_output=True).stdout,'<f4').astype(float); k=np.argmax(np.abs(x)>.03*np.abs(x).max()); x=x[k:]; return x/np.sqrt((x[:int(.25*SR)]**2).mean())
g=lambda p:[load(f) for f in sorted(glob.glob(p,recursive=True))]
GR=g(K+'**/footstep_grass_*.ogg'); SN=g(K+'**/footstep_snow_*.ogg'); CO=g(K+'**/footstep_concrete_*.ogg'); SO=g(K+'**/impact_soft_heavy_*.ogg'); BD=[load(V+f'BDrumNewhit_v{v}_rr{r}_Sum.wav') for v in (1,2,3) for r in (1,2)]
def rate(x,r): n=int(len(x)/r); return np.interp(np.arange(n)*r,np.arange(len(x)),x)
def filt(x,f,kind='low',o=2): return sosfilt(butter(o,f,kind,fs=SR,output='sos'),x)
def put(y,x,t,a):
    i=int(t*SR); x=x[:len(y)-i]; y[i:i+len(x)]+=x*a
def soften(x,ms):
    n=int(ms*SR/1000); x=x.copy(); x[:n]*=np.sin(np.linspace(0,np.pi/2,n))**2; return x
#        size:  tiny  small  mid   heavy giant
LEN=[.34,.46,.70,1.00,1.40]; PIT=[1.35,1.08,.84,.62,.46]; ATK=[5,8,13,22,34]; THUD=[.0,.10,.42,.85,1.15]; TR=[1.7,1.4,1.05,.80,.60]; LP=[7500,6200,4600,3300,2500]; ROLL=[.03,.045,.07,.11,.16]
SURF=('soft','rock','water'); NV=6; out=[]; idx={}
pos=0.
for k in range(5):
    for s in SURF:
        for v in range(NV):
            n=int(LEN[k]*SR); L=np.zeros(n); Rr=np.zeros(n); j=lambda a=.07:1+R.uniform(-a,a); pk=lambda A:A[R.integers(len(A))]
            for ch,y in ((0,L),(1,Rr)):
                if s=='soft':
                    put(y,soften(rate(pk(GR),PIT[k]*j()),ATK[k]),.0,.55); put(y,soften(rate(pk(SN),PIT[k]*.9*j()),ATK[k]*2),ROLL[k]*j(.3),.42)   # heel, then the foot rolls through the litter
                    if k>2: put(y,soften(rate(pk(GR),PIT[k]*1.5*j()),ATK[k]),ROLL[k]*2.1*j(.2),.22)
                elif s=='rock':
                    put(y,soften(rate(pk(CO),PIT[k]*.95*j()),ATK[k]*.6),.0,.36); put(y,soften(rate(pk(SN),PIT[k]*1.25*j()),ATK[k]),ROLL[k]*j(.3),.30)
                else:
                    m=int(n*.9); w=filt(filt(R.normal(size=m),1500-190*k),220-28*k,'high'); u=np.arange(m)/m; put(y,w/w.std()*np.sin(np.minimum(1,u*7)*np.pi/2)**2*np.exp(-u*5),0.,.55)
                    for _ in range(9+3*k):
                        L_=int(R.uniform(.02,.06)*SR); f=R.uniform(420,1300)/(1+k*.22); uu=np.arange(L_)/L_; put(y,np.sin(2*np.pi*np.cumsum(f*(1+.7*uu*uu))/SR)*np.sin(np.pi*uu)*(1-uu),R.uniform(.03,LEN[k]*.65),R.uniform(.08,.3))
            if THUD[k]:
                d=soften(filt(rate(pk(BD),TR[k]*j(.05)),170+60*(4-k)),ATK[k]*1.2); q=np.zeros(n); put(q,d,.0,THUD[k]*(.75 if s=='water' else 1)); 
                if k>2: put(q,soften(filt(rate(pk(SO),.5*j()),240),ATK[k]),ROLL[k]*.8,.25*THUD[k])
                L+=q; Rr+=q
            Y=np.stack([L,Rr],1); mid=Y.mean(1,keepdims=True); Y=mid*.62+Y*.38; Y=np.stack([filt(filt(Y[:,c],LP[k]*(1.25 if s=='rock' else 1)),26,'high') for c in (0,1)],1)
            Y=np.tanh(Y/np.abs(Y).max()*1.5)            # rounds off the last sharp peaks
            e=np.ones(n); f=int(n*.35); e[-f:]=np.cos(np.linspace(0,np.pi/2,f))**2; Y*=e[:,None]
            sm=np.convolve((Y**2).mean(1),np.ones(int(.06*SR))/int(.06*SR),'same').max()**.5; Y*=.21/sm; Y*=min(1,.9/np.abs(Y).max())
            idx.setdefault(s,[[] for _ in range(5)])[k].append([round(pos,3),LEN[k]]); out.append(Y); gap=np.zeros((int(.05*SR),2)); out.append(gap); pos+=(n+len(gap))/SR
Y=np.concatenate(out); subprocess.run(['ffmpeg','-y','-v','error','-f','f32le','-ac','2','-ar',str(SR),'-i','-','-c:a','libmp3lame','-b:a','112k','/home/claude/dino/g/music/steps.mp3'],input=Y.astype('<f4').tobytes(),check=True)
import os; print(round(len(Y)/SR,1),'s',os.path.getsize('/home/claude/dino/g/music/steps.mp3')//1024,'KB')
def desc(Y): m=Y.mean(1); pk=np.abs(m).max(); a=np.argmax(np.abs(m)>.7*pk)/SR*1000; rms=(m**2).mean()**.5; F=np.abs(np.fft.rfft(m))**2; fr=np.fft.rfftfreq(len(m),1/SR); d=np.convolve(np.abs(m),np.ones(441)/441,'same'); t=len(d)-np.argmax(d[::-1]>.1*d.max()); return f'peak {pk:.2f} crest {pk/rms:.1f} rise {a:.0f}ms audible {t/SR*1000:.0f}ms centre {(F*fr).sum()/F.sum():.0f}Hz'
for k in range(5):
    for i,s in enumerate(SURF): print(k,s,desc(out[2*(k*18+i*6)]))
