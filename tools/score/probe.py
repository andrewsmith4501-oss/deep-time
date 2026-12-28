import os,re,glob,json,numpy as np,subprocess
import soundfile as sf
R='/tmp/ext/vsco/'
D={'vln':'Strings/Violin Section/susVib','vlnT':'Strings/Violin Section/Trem','vlnP':'Strings/Violin Section/Pizz','vlnS':'Strings/Violin Section/Spic','vla':'Strings/Viola Section/susvib','vlaT':'Strings/Viola Section/trem','vlaS':'Strings/Viola Section/spic','vc':'Strings/Cello Section/susvib','vcT':'Strings/Cello Section/trem','vcS':'Strings/Cello Section/spic','vcP':'Strings/Cello Section/pizzT','cb':'Strings/Solo Contrabass/SusVib','cbS':'Strings/Solo Contrabass/Spic','harp':'Strings/Harp','hn':'Brass/F Horn/sus','hnS':'Brass/F Horn/stac','tbn':'Brass/Tenor Trombone/sus','tbnV':'Brass/Tenor Trombone/vib','tbnS':'Brass/Tenor Trombone/stac','tba':'Brass/Tuba/sus','tbaS':'Brass/Tuba/stac','tpt':'Brass/Trumpet/sus','fl':'Woodwinds/Flute/susvib','flE':'Woodwinds/Flute/expvib','ob':'Woodwinds/Oboe/Vib','cl':'Woodwinds/Clarinet/susLong','bn':'Woodwinds/Bassoon/vib','glk':'Percussion/Glock','timp':'Percussion/Timpani','mar':'Percussion/Marimba'}
N=dict(C=0,D=2,E=4,F=5,G=7,A=9,B=11)
def f0(x,sr,guess):
    n=min(len(x),int(sr*1.2)); a=int(min(len(x)*.12,sr*.25)); y=x[a:a+n]; y=y*np.hanning(len(y)); F=np.abs(np.fft.rfft(y,2**18)); fr=np.fft.rfftfreq(2**18,1/sr)
    best=(-1,0)
    for o in (-24,-12,0,12,24):
        for c in np.arange(-70,71,5):
            f=guess*2**((o+c/100)/12)
            if f<24 or f>7000: continue
            s=0
            for h in range(1,7):
                i=int(f*h/fr[1]); 
                if i+3<len(F): s+=np.log1p(200*F[max(i-2,0):i+3].max()/F.max())/h**.5
            # subharmonic penalty
            for h in (.5,1.5,2.5):
                i=min(int(f*h/fr[1]),len(F)-8); s-=.55*np.log1p(200*F[max(i-2,0):i+3].max()/F.max())
            if s>best[0]: best=(s,o,c)
    return best[1],best[2]
out={}
for k,p in D.items():
    L=[]
    for f in sorted(glob.glob(R+p+'/**/*.wav',recursive=True)):
        b=os.path.basename(f); m=re.search(r'[_\-]([A-G])(#?)(\d)[_.\-]',b)
        if not m: continue
        midi=N[m[1]]+(1 if m[2] else 0)+12*(int(m[3])+1); x,sr=sf.read(f,always_2d=True); mono=x.mean(1); g=440*2**((midi-69)/12); o,c=f0(mono,sr,g); v=re.search(r'_v(\d)',b); v=int(v[1]) if v else {'p':1,'mp':1,'mf':2,'f':3}.get(re.search(r'_(p|mp|mf|f)\.wav',b)[1] if re.search(r'_(p|mp|mf|f)\.wav',b) else 'mf',2)
        L.append([f,midi,v,int(o),float(c),round(len(x)/sr,2),float(np.sqrt((mono**2).mean())),sr])
    if not L: print(k,'NONE',os.listdir(R+p)[:4] if os.path.isdir(R+p) else 'nodir'); continue
    from collections import Counter
    oc=Counter(l[3] for l in L); off=oc.most_common(1)[0][0]; out[k]={'off':off,'s':L}
    ds=[l[5] for l in L]; ms=[l[1]+off for l in L]
    print(k,len(L),'oct',dict(oc),'range',min(ms),max(ms),'n',len(set(ms)),'vel',sorted(set(l[2] for l in L)),'len',min(ds),np.median(ds),max(ds),'tune',round(float(np.std([l[4] for l in L if l[3]==off])),1),'ch/sr',L[0][7])
json.dump(out,open('map.json','w'))
