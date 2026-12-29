# cut each usable clip into single events, measure and classify them
import json,numpy as np,soundfile as sf,ear,pickle
from scipy.ndimage import uniform_filter1d
from scipy.signal import butter,sosfiltfilt
E='/home/claude/karolpiczak/esc-50/audio/'; cc=json.load(open('/home/claude/src/cc0.json')); D=[]
for k in ['cow','pig','sheep','dog','cat','crow','rooster','hen','snoring']:
    for f,n,a,u in cc.get(k,[]):
        x,sr=sf.read(E+f,dtype='float32'); x=x if x.ndim==1 else x.mean(1)
        x=sosfiltfilt(butter(2,45,'hp',fs=sr,output='sos'),x); e=np.sqrt(uniform_filter1d(x*x,int(.03*sr)))+1e-6; db=20*np.log10(e); nzb=db[np.abs(x)>1e-5]; fl=np.percentile(nzb,10) if len(nzb) else -90; pk=db.max(); th=max(fl+8,pk-26)
        on=db>th; idx=np.flatnonzero(np.diff(np.r_[0,on.astype(int),0])); seg=[[a,b] for a,b in zip(idx[::2],idx[1::2])]
        m=[]
        for s in seg:
            if m and s[0]-m[-1][1]<.09*sr: m[-1][1]=s[1]
            else: m.append(s)
        for a0,b0 in m:
            if (b0-a0)/sr<.14 or db[a0:b0].max()<pk-14: continue
            a1=max(0,a0-int(.02*sr)); b1=min(len(x),b0+int(.06*sr)); y=x[a1:b1]; F=np.abs(np.fft.rfft(y))**2; fr=np.fft.rfftfreq(len(y),1/sr); c=np.cumsum(F)/F.sum(); t=[q for q in ear.ear(y,sr,6) if not q[0].endswith('Silence')][:3]
            D.append(dict(k=k,f=f,a=a1/sr,b=b1/sr,snr=float(db[a0:b0].max()-fl),clip=float((np.abs(y)>.98).mean()),med=float(fr[np.searchsorted(c,.5)]),top=t,name=n))
pickle.dump(D,open('ev.pkl','wb'))
for i,d in enumerate(D):
    print(i,d['k'],d['f'][:-4],f"{d['a']:.2f}-{d['b']:.2f} snr{d['snr']:.0f} c{d['clip']:.2f} m{d['med']:.0f}",' · '.join(f"{a.split(' ',1)[1][:14]} {b}" for a,b in d['top']))
