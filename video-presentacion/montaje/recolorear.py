# Pasa las capturas de la app de registro (azules) al color de acento del centro.
# Uso: python3 montaje/recolorear.py <id>
import sys, re, glob, os, colorsys
import numpy as np
from PIL import Image
R=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'); cid=sys.argv[1]
js=open(f'{R}/centros/{cid}.js',encoding='utf8').read()
hx=re.search(r"blue:'#(\w{6})'",js).group(1); ac=np.array([int(hx[i:i+2],16) for i in (0,2,4)],float)
navy=np.array([28,69,135.]); white=np.full(3,255.); dark=ac*0.35
out=f'{R}/capturas/{cid}/gym'; os.makedirs(out,exist_ok=True)
for f in sorted(glob.glob(f'{R}/capturas/gym/*.png')):
    a=np.asarray(Image.open(f).convert('RGB')).astype(float)
    mx,mn=a.max(2),a.min(2); azul=(a[...,2]>=a[...,1])&(a[...,1]>=a[...,0])&(mx-mn>18)   # solo tonos azules
    lum=a@[.299,.587,.114]; ln=navy@[.299,.587,.114]
    k=((lum-ln)/(255-ln)).clip(0,1)[...,None]; n=ac+(white-ac)*k
    osc=(lum/ln).clip(0,1)[...,None]; n=np.where(lum[...,None]<ln,dark+(ac-dark)*osc,n)
    a=np.where(azul[...,None],n,a)
    # la línea de marca de la cabecera (portada y feedback) se tapa con el color de la cabecera
    if np.abs(a[15,585]-ac).max()<3 and re.search(r'/(01|02|15|16|17|18)_',f): a[30:100,:]=ac
    Image.fromarray(a.round().astype('uint8')).save(f'{out}/{os.path.basename(f)}')
print('OK',out)
