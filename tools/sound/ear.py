import numpy as np, onnxruntime as o, soundfile as sf
from scipy.signal import resample_poly
from math import gcd
Y='/home/claude/choise-ieee/yamnet_onnx_cpp_audio_speech_classification/'
_o=o.SessionOptions(); _o.intra_op_num_threads=1; _o.inter_op_num_threads=1; _o.log_severity_level=3
S=o.InferenceSession(Y+'yamnet_3s.onnx',_o)
C=[]
for l in open(Y+'yamnet_class_map.txt',encoding='utf8'):
    l=l.strip()
    if l: C.append(l)
def ear(x,sr,top=5,full=False):
    x=np.asarray(x,np.float32); x=x if x.ndim==1 else x.mean(1)
    if sr!=16000: g=gcd(sr,16000); x=resample_poly(x,16000//g,sr//g)
    x=x/(np.abs(x).max()+1e-9)*.6; P=[]
    for s in range(0,max(1,len(x)-8000),48000):
        b=x[s:s+48000]; b=np.pad(b,(0,48000-len(b))) ; sc=S.run(['scores'],{'new_input':b[None].astype(np.float32)})[0]
        k=int(np.ceil(min(len(x)-s,48000)/8000)); P.append(sc[:max(1,k)])
    P=np.concatenate(P); m=P.max(0)
    if full: return m
    return [(C[i],round(float(m[i]),2)) for i in np.argsort(-m)[:top]]
