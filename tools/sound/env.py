import numpy as np,soundfile as sf,os,subprocess,json,ear; from vox import SR,bp,slow,clean,E,env as envl,lufs; from scipy.signal import resample
B='/home/claude/rafaelmardojai/blanket/data/resources/sounds/'; os.makedirs('out',exist_ok=True); rg=np.random.default_rng(7)
def bk(n,a,L): x,sr=sf.read(B+n+'.ogg',start=int(a*44100),frames=int(L*44100)); return x.T
def esc(n,a=0,b=5,cl=0): x=clean(n+'.wav',cl) if cl else sf.read(E+n+'.wav')[0]; return x[int(a*SR):int(b*SR)].copy()
def wrap(x,f):
    # crossfade the end into the beginning so the loop has no seam
    n=int(f*SR); w=np.sin(np.linspace(0,np.pi/2,n)); y=x[:,:-n].copy(); y[:,:n]=y[:,:n]*w+x[:,-n:]*w[::-1]; return y
def level(x,w=3.0):
    # hold a slow, even level: field recordings drift, a bed should not
    e=np.sqrt(np.convolve((x**2).mean(0),np.ones(int(w*SR))/int(w*SR),'same')+1e-10); return x*(np.sqrt((x**2).mean())/e)**.7
def tex(src,L,c=1.6,width=1):
    # lay overlapping stretches of a short steady recording into a longer stereo one, never the same join twice
    n=int(L*SR); o=np.zeros((2,n+SR*3)); 
    for ch in range(2):
        p=0; k=0
        while p<n+SR:
            s=src[rg.integers(len(src))]; l=min(len(s)-10,int(c*SR*rg.uniform(.8,1.5))); a=rg.integers(0,len(s)-l); w=np.sin(np.linspace(0,np.pi,l)); m=min(len(w),o.shape[1]-p); o[ch,p:p+m]+=(s[a:a+l]*w)[:m]; p+=l//2
    return o[:,SR//2:n+SR//2]
norm=lambda x,db=-20:x*10**((db-20*np.log10(np.sqrt((x**2).mean())+1e-9))/20)
def lim(x,t=.89): m=np.abs(x).max(); return x if m<t else np.sign(x)*np.where(np.abs(x)<t*.7,np.abs(x),t*.7+t*.3*np.tanh((np.abs(x)-t*.7)/(t*.3)))
def hp(x,lo=None,hi=None): return np.stack([bp(c,lo,hi) for c in x])
def st(x): return np.stack([x,x])
beds={}
beds['day']=wrap(level(hp(bk('birds',47,36),190)),3)
beds['night']=wrap(level(hp(bk('summer-night',14,25),160)),3)
beds['insects']=wrap(tex([norm(bp(esc('4-195707-A-13'),900)),norm(bp(esc('1-59102-A-13'),900))*.35],15),2)
beds['brook']=wrap(hp(bk('stream',3,19),120),2)
riv=np.stack([slow(c,.55) for c in bk('stream',70,13)]); w=bk('waves',36,22); m=min(riv.shape[1],w.shape[1]); beds['river']=wrap(norm(riv[:,:m])+norm(hp(w[:,:m],50))*.55,2.5)
surf=[norm(bp(esc(n),35)) for n in ['4-182613-A-11','4-182613-B-11','5-208810-A-11','5-208810-B-11','2-133863-A-11','2-125966-A-11']]
# breakers: whole waves laid over one another, each with its own place across the shore
n=int(34*SR); o=np.zeros((2,n)); p=0
while p<n:
    s=surf[rg.integers(len(surf))]; s=slow(s,rg.uniform(.62,.92)); L=len(s); w_=np.sin(np.linspace(0,np.pi,L))**.7; q=rg.uniform(.25,.75); g=rg.uniform(.6,1.1); idx=(np.arange(p,p+L))%n; o[0,idx]+=s*w_*g*(1-q)*1.6; o[1,idx]+=s*w_*g*q*1.6; p+=int(rg.uniform(2.2,3.6)*SR)
wv=bk('waves',40,36); beds['sea']=norm(o)+norm(np.stack([c[:n] for c in wrap(wv[:,:n+SR*2],2)]))*.35
beds['rain']=wrap(hp(bk('rain',72,20),90),2)
bw=bk('wind',4,10.5).mean(0); wind=[norm(bp(esc('1-47709-A-16'),60)),norm(bp(esc('4-163608-B-16'),60)),norm(bp(bw,60))*.8]; beds['wind']=wrap(tex(wind,24,3.0),2.5)
beds['leaves']=wrap(tex([norm(bp(esc('1-69760-A-16'),450)),norm(bp(esc('1-51035-A-16'),450))*.8,norm(bp(esc('1-29532-A-16'),900))*.35],20,2.6),2)
beds['frogs']=wrap(np.stack([np.concatenate([esc('5-187201-B-4'),esc('5-187201-A-4')*1.6,esc('5-187201-B-4')[::1]]),np.roll(np.concatenate([esc('5-187201-B-4'),esc('5-187201-A-4')*1.6,esc('5-187201-B-4')]),int(3.7*SR))]),1.5); beds['frogs']=hp(beds['frogs'],140)
meta={'beds':{}}
def mp3(x,name,br):
    sf.write('/tmp/_o.wav',x.T,SR,subtype='FLOAT'); subprocess.run(['ffmpeg','-y','-loglevel','error','-i','/tmp/_o.wav','-codec:a','libmp3lame','-b:a',br,'-joint_stereo','1','out/'+name+'.mp3'],check=True)
for k,x in (beds.items() if __name__=='__main__' else ()):
    x=lim(norm(x,{'day':-28,'frogs':-25,'night':-22,'sea':-23,'rain':-22,'brook':-23,'river':-23}.get(k,-20))); L=x.shape[1]; pre=int(.25*SR); y=np.concatenate([x[:,-pre:],x,x[:,:pre*2]],1); mp3(y,'b_'+k,'112k'); meta['beds'][k]=round(L/SR,4)
    print(f'{k:8s}{L/SR:5.1f}s A{lufs(x.mean(0)):.0f} pk{np.abs(x).max():.2f} seam{abs(x[0,0]-x[0,-1]):.3f}',' · '.join(f"{a.split(' ',1)[1][:16]} {b}" for a,b in ear.ear(x.T,SR,6)))
if __name__=='__main__': json.dump(meta,open('out/meta.json','w'))
