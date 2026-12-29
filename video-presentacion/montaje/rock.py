# Pista de rock instrumental original, sintetizada (sin derechos de terceros)
# Uso: python3 rock.py salida.wav duracion_segundos
import numpy as np, wave, sys
from scipy.signal import butter, sosfilt
SR=44100; BPM=140; DUR=float(sys.argv[2]); out=sys.argv[1]
beat=60/BPM; bar=4*beat; n=int(SR*(DUR+3))
L=np.zeros(n); R=np.zeros(n); rng=np.random.default_rng(11)
def flt(x,kind,f,o=2): return sosfilt(butter(o,f,kind,fs=SR,output='sos'),x)
def add(sig,t,pan=0.0,g=1.0):
    i=int(t*SR)
    if i>=n: return
    s=sig[:n-i]*g; L[i:i+len(s)]+=s*(1-pan); R[i:i+len(s)]+=s*(1+pan)
T=lambda d: np.arange(int(d*SR))/SR
def mtof(m): return 440*2**((m-69)/12)
def env(d,a=0.003,dec=None):
    tt=T(d); e=np.minimum(1,tt/a)
    if dec: e*=np.exp(-tt*dec)
    r=min(len(tt),int(0.02*SR)); e[-r:]*=np.linspace(1,0,r); return e
# --- batería
def kick():
    tt=T(0.4); f=50+110*np.exp(-tt*35)
    s=np.sin(2*np.pi*np.cumsum(f)/SR)*np.exp(-tt*8)
    s+=flt(rng.standard_normal(len(tt)),'highpass',2000)*np.exp(-tt*200)*0.3
    return np.tanh(s*1.5)*0.9
def snare():
    tt=T(0.35); tone=np.sin(2*np.pi*185*tt)*np.exp(-tt*25)*0.5
    nz=flt(rng.standard_normal(len(tt)),'bandpass',[1200,7000])*np.exp(-tt*14)*0.7
    return np.tanh((tone+nz)*1.4)*0.6
def hat(d=0.06,dec=60): tt=T(d); return flt(rng.standard_normal(len(tt)),'highpass',7000)*np.exp(-tt*dec)*0.16
def crash(): tt=T(2.5); return flt(rng.standard_normal(len(tt)),'highpass',4000)*np.exp(-tt*1.6)*0.22
K,S,H,HO,CR=kick(),snare(),hat(),hat(0.3,9),crash()
# --- guitarra distorsionada
def guitar(root,d,mute=False,seed=0):
    tt=T(d); r=np.random.default_rng(seed); x=np.zeros(len(tt))
    for m in (root,root+7,root+12):
        for det in (-0.08,0.08):
            f=mtof(m+det*0.1)*(1+r.uniform(-0.002,0.002)); ph=r.uniform(0,1)
            x+=2*((tt*f+ph)%1)-1
    x=flt(x,'highpass',90)
    x=np.tanh(x*(5 if mute else 7))
    x=flt(x,'lowpass',1400 if mute else 3800,4)
    x=x+0.6*flt(x,'bandpass',[1500,2800])
    e=env(d,0.002,18 if mute else 0.9)
    return x*e*(0.22 if mute else 0.2)
def bass(root,d):
    tt=T(d); f=mtof(root-12); x=2*((tt*f)%1)-1
    x=flt(np.tanh(x*2),'lowpass',700,2); return x*env(d,0.003,3)*0.38
# progresión: Mi, Do, Sol, Re (acordes de quinta)
prog=[40,36,43,38]
nb=int(DUR/bar)
def section(b):
    t0=b*bar
    if b<2: return 'intro'
    if t0>DUR-5.5: return 'fin'
    blk=(b-2)//8
    return 'estribillo' if blk%2==1 else 'estrofa'
last=None; final_b=None
for b in range(nb+1):
    t0=b*bar; sec=section(b); root=prog[b%4]
    if sec=='fin':
        final_b=b; break
    if sec!=last and sec!='intro': add(CR,t0,0.3)
    last=sec
    if sec=='intro':
        add(guitar(root,bar*0.98,seed=b),t0,-0.5,0.8); add(guitar(root,bar*0.98,seed=b+50),t0+0.015,0.5,0.8)
        if b==1:  # redoble de entrada
            for k in range(8): add(S,t0+2*beat+k*beat/4,0,0.35+0.08*k)
        continue
    if sec=='estrofa':
        for e in range(8):
            d=beat/2; acc=e in (0,3,6)
            g=guitar(root,d*0.95,mute=not acc,seed=b*8+e)
            add(g,t0+e*d,-0.55,1); add(g,t0+e*d+0.012,0.55,0.95)
    else:
        for h in range(2):
            d=bar/2; add(guitar(root,d*0.97,seed=b*2+h),t0+h*d,-0.6,1)
            add(guitar(root,d*0.97,seed=b*2+h+999),t0+h*d+0.014,0.6,1)
    for e in range(8):
        add(bass(root,beat/2*0.95),t0+e*beat/2,0,1)
        add(HO if sec=='estribillo' and e%2==0 else H, t0+e*beat/2, 0.35, 1)
    for q in range(4):
        tq=t0+q*beat
        if q in (0,2) or (sec=='estribillo') : add(K,tq,0,1)
        if q==2 and sec=='estrofa': add(K,tq+beat/2,0,0.8)
        if q in (1,3): add(S,tq,0.05,1)
    if b%8==7:  # redoble al final de cada bloque
        for k in range(4): add(S,t0+3*beat+k*beat/4,-0.1,0.5+0.12*k)
# golpe final
tf=final_b*bar
add(K,tf,0,1.1); add(CR,tf,0.3,1.3); add(CR,tf,-0.3,1.0)
g=guitar(40,4.5,seed=7); add(g,tf,-0.6,1.1); add(guitar(40,4.5,seed=8),tf+0.014,0.6,1.1); add(bass(40,3.0),tf,0,1)
mix=np.stack([L,R],1)[:int(DUR*SR)]
fi=int(0.3*SR); fo=int(1.5*SR)
mix[:fi]*=np.linspace(0,1,fi)[:,None]; mix[-fo:]*=np.linspace(1,0,fo)[:,None]**1.5
mix=np.tanh(mix*1.1); mix/=np.abs(mix).max()*1.1
w=wave.open(out,'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
w.writeframes((mix*32767).astype('<i2').tobytes()); w.close(); print('ok',out,'final en',round(tf,1))
