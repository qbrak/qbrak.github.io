"""Turns one baked person into raw arrays for lod.mjs. Usage: python3 raw.py dir name"""
import sys,json,pickle,numpy as np
from PIL import Image
d,n=sys.argv[1:3]; z=pickle.load(open(f'{d}/{n}.pkl','rb')); blob=bytearray(); H={k:z[k] for k in('name','rig','morphs','ears','palm','eye','tall')}; H['pieces']=[]
def put(a,t):
    a=np.ascontiguousarray(a).astype(t); q=[len(blob),int(a.size)]; blob.extend(a.tobytes()); return q
for p in z['pieces']: H['pieces'].append(dict(name=p['name'],n=len(p['P']),P=put(p['P'],'<f4'),N=put(p['N'],'<f4'),U=put(p['U'],'<f4'),J=put(p['J'],'<u4'),W=put(p['W'],'<u4'),I=put(p['I'],'<u4'),M={k:[put(v[0],'<f4'),put(v[1],'<f4')] for k,v in p['M'].items() if np.abs(v[0]).max()>1e-4}))
open(f'{d}/{n}.raw','wb').write(blob); json.dump(H,open(f'{d}/{n}.json','w'))
i=Image.open(f'{d}/{n}.png'); i.save(f'{d}/{n}.webp',quality=86,method=6,exact=True,alpha_quality=90); Image.open(f'{d}/{n}N.png').save(f'{d}/{n}N.webp',quality=84,method=6)
