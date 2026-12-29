# Pista instrumental original sintetizada (sin derechos de terceros)
import numpy as np, wave, sys
SR=44100; BPM=118; DUR=float(sys.argv[2]); out=sys.argv[1]
beat=60/BPM; n=int(SR*(DUR+1)); L=np.zeros(n); R=np.zeros(n)
rng=np.random.default_rng(7)
def add(sig,t,pan=0.0,g=1.0):
    i=int(t*SR); s=sig[:max(0,min(len(sig),n-i))]*g
    L[i:i+len(s)]+=s*(1-pan)/1; R[i:i+len(s)]+=s*(1+pan)/1
def env(d,a=0.005,r=None):
    m=int(d*SR); e=np.ones(m); ai=max(1,int(a*SR)); e[:ai]=np.linspace(0,1,ai)
    rr=int((r or d*0.6)*SR); e[-rr:]*=np.linspace(1,0,rr)**2; return e
def lp(x,a): # one-pole lowpass
    y=np.empty_like(x); acc=0.0
    for i,v in enumerate(x): acc+=a*(v-acc); y[i]=acc
    return y
t=lambda d: np.arange(int(d*SR))/SR
def kick():
    tt=t(0.35); f=48+90*np.exp(-tt*28); ph=2*np.pi*np.cumsum(f)/SR
    return np.sin(ph)*np.exp(-tt*9)*0.9
def clap():
    tt=t(0.25); x=rng.standard_normal(len(tt)); x=lp(x,0.35); x=x-lp(x,0.08); return x*np.exp(-tt*20)*0.45
def hat(open_=False):
    tt=t(0.2 if open_ else 0.05); x=rng.standard_normal(len(tt)); x=x-lp(x,0.5)
    return x*np.exp(-tt*(18 if open_ else 70))*0.07
def saw(f,d):
    tt=t(d); return sum(np.sin(2*np.pi*f*k*tt)/k for k in range(1,9))
def mtof(m): return 440*2**((m-69)/12)
K,C,H,HO=kick(),clap(),hat(),hat(True)
# Am F C G
chords=[[57,60,64],[53,57,60],[48,52,55],[55,59,62]]
roots=[45,41,48,43]
bar=4*beat; nb=int(DUR/bar)+2
pad_cache={}
for b in range(nb):
    t0=b*bar; ci=b%4; sec=t0
    intro = sec<3.4; outro = sec>DUR-6.5
    # pad
    p=sum(saw(mtof(m),bar) for m in chords[ci])*env(bar,0.3,0.5)
    p=lp(p,0.06)*0.10
    add(p,t0,-0.3,1); add(p,t0+0.012,0.3,0.8)
    if intro: 
        # pluck arpeggio only
        pass
    # arpeggio plucks (eighths)
    arp=chords[ci]+[chords[ci][0]+12]
    for e in range(8):
        m=arp[[0,1,2,3,2,1,2,3][e]]+12
        d=beat/2; s=lp(saw(mtof(m),d)*env(d,0.002,d*0.9),0.25)*0.05
        add(s,t0+e*d,0.4 if e%2 else -0.4)
    if intro: continue
    for q in range(4):
        tq=t0+q*beat
        if not (outro and b>=nb-2): add(K,tq,0,1)
        if q in (1,3): add(C,tq,0.1,1)
        add(H,tq+beat/2,0.5,1); add(H,tq+beat/4*3,0.5,0.6)
        # bass (offbeat pumping)
        d=beat/2; bs=np.sin(2*np.pi*mtof(roots[ci]-12)*t(d))
        bs+=0.4*np.sin(2*np.pi*mtof(roots[ci])*t(d)); add(bs*env(d,0.01,d*0.5)*0.32,tq+beat/2,0,1)
    if b%2==1: add(HO,t0+3.5*beat,-0.2,1)
mix=np.stack([L,R],1)[:int(DUR*SR)]
# fade in/out
fi=int(1.0*SR); fo=int(2.5*SR)
mix[:fi]*=np.linspace(0,1,fi)[:,None]; mix[-fo:]*=np.linspace(1,0,fo)[:,None]**1.5
mix=np.tanh(mix*1.2); mix/=np.abs(mix).max()*1.12
w=wave.open(out,'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
w.writeframes((mix*32767).astype('<i2').tobytes()); w.close(); print('ok',out)
