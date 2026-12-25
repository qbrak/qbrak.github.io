"""Loaders for the MakeHuman CC0 assets, plus small geometry tools. Units: decimetres in, metres out."""
import numpy as np, json, re
import os
D=os.environ.get('MH','/root/w/mh/deb/usr/share/makehuman/data/')
_b=np.load(D+'3dobjs/base.npz'); _t=np.load(D+'targets.npz')
BASE=_b['coord'].astype(float); FV=_b['fvert'].astype(int); FU=_b['fuvs'].astype(int); UV=_b['texco'].astype(float)
GROUP=_b['group']; _n=_b['fgstr'].tobytes().decode('latin1'); _i=list(_b['fgidx'])+[len(_b['fgstr'])]; NAMES=[_n[a:b] for a,b in zip(_i,_i[1:])]
def target(name):
    d=np.zeros_like(BASE); i=_t[f'targets/{name}.index']; d[i]=_t[f'targets/{name}.vector']*1e-3; return d
def ranges(s):
    out=[]; q=s.split(); i=0
    while i<len(q):
        if i+2<len(q) and q[i+1]=='-': out+=range(int(q[i]),int(q[i+2])+1); i+=3
        else: out.append(int(q[i])); i+=1
    return out
class Proxy:
    def __init__(s,path):
        z=np.load(D+path+'.npz'); s.fv=z['fvert'].astype(int); s.fu=z['fuvs'].astype(int); s.uv=z['texco'].astype(float); s.nf=z['nfaces']
        L=[l.strip() for l in open(D+path+'.mhclo') if not l.startswith('#')]; s.scale={}; s.delete=[]; mode=''; V=[]
        for l in L:
            if not l: continue
            q=l.split()
            if q[0] in('x_scale','y_scale','z_scale'): s.scale[q[0][0]]=(int(q[1]),int(q[2]),float(q[3]))
            elif q[0]=='verts': mode='v'
            elif q[0]=='delete_verts': mode='d'
            elif mode=='v' and re.match(r'^-?\d',q[0]): V.append([float(x) for x in q] if len(q)>=9 else [float(q[0])]*3+[1,0,0,0,0,0])
            elif mode=='d' and re.match(r'^\d',q[0]): s.delete+=ranges(l)
            elif q[0]!='material' and not re.match(r'^-?\d',q[0]): mode=''
        V=np.array(V); s.ref=V[:,:3].astype(int); s.w=V[:,3:6]; s.off=V[:,6:9]
        assert len(V)==len(z['coord']),(path,len(V),len(z['coord']))
    def fit(s,P):
        k=np.ones(3)
        for i,a in enumerate('xyz'):
            if a in s.scale: v1,v2,r=s.scale[a]; k[i]=abs(P[v1,i]-P[v2,i])/r
        return (P[s.ref]*s.w[...,None]).sum(1)+s.off*k
    def carry(s,A):  # carry a per-base-vertex attribute (weights, deltas)
        return np.einsum('ij,ij...->i...',s.w,A[s.ref])
def tris(fv,fu):
    a=np.concatenate([fv[:,[0,1,2]],fv[:,[0,2,3]]]); b=np.concatenate([fu[:,[0,1,2]],fu[:,[0,2,3]]]); ok=(a[:,0]!=a[:,1])&(a[:,1]!=a[:,2])&(a[:,0]!=a[:,2]); return a[ok],b[ok]
def normals(P,T):
    n=np.cross(P[T[:,1]]-P[T[:,0]],P[T[:,2]]-P[T[:,0]]); o=np.zeros_like(P)
    for k in range(3): np.add.at(o,T[:,k],n)
    return o/np.maximum(np.linalg.norm(o,axis=1,keepdims=True),1e-12)
def weld(tv,tu):
    """Unique (vertex, uv) pairs. Returns vertex ids, uv ids, triangles."""
    q=np.stack([tv.ravel(),tu.ravel()],1); u,inv=np.unique(q,axis=0,return_inverse=True); return u[:,0],u[:,1],inv.reshape(-1,3)
def raster(uv,T,A,W,H,pad=6):
    """Interpolate per-vertex attributes A over a W x H texture. uv v is up. Returns image and mask."""
    out=np.zeros((H,W,A.shape[1]),np.float32); m=np.zeros((H,W),bool); p=np.stack([uv[:,0]*W-.5,(1-uv[:,1])*H-.5],1)
    for t in T:
        a,b,c=p[t]; x0,x1=int(max(0,np.floor(min(a[0],b[0],c[0])))),int(min(W-1,np.ceil(max(a[0],b[0],c[0])))); y0,y1=int(max(0,np.floor(min(a[1],b[1],c[1])))),int(min(H-1,np.ceil(max(a[1],b[1],c[1]))))
        d=(b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1])
        if abs(d)<1e-9 or x1<x0 or y1<y0: continue
        X,Y=np.meshgrid(np.arange(x0,x1+1),np.arange(y0,y1+1)); v=((X-a[0])*(c[1]-a[1])-(c[0]-a[0])*(Y-a[1]))/d; w=((b[0]-a[0])*(Y-a[1])-(X-a[0])*(b[1]-a[1]))/d; u=1-v-w
        k=(u>-1e-3)&(v>-1e-3)&(w>-1e-3)
        if k.any(): val=u[k][:,None]*A[t[0]]+v[k][:,None]*A[t[1]]+w[k][:,None]*A[t[2]]; out[Y[k],X[k]]=val; m[Y[k],X[k]]=True
    for _ in range(pad):
        n=np.zeros_like(out); c=np.zeros((H,W),np.float32)
        for dy,dx in((0,1),(0,-1),(1,0),(-1,0)): s=np.roll(m,(dy,dx),(0,1)); n+=np.roll(out,(dy,dx),(0,1))*s[...,None]; c+=s
        k=~m&(c>0); out[k]=n[k]/c[k][:,None]; m|=k
    return out,m
SK=json.load(open(D+'rigs/default.mhskel')); _w=json.load(open(D+'rigs/default_weights.mhw'))['weights']
def joint(P,n): return P[SK['joints'][n]].mean(0)
def bone(P,b): return joint(P,SK['bones'][b]['head']),joint(P,SK['bones'][b]['tail'])
WEIGHTS={b:np.array(v) for b,v in _w.items() if len(v)}
