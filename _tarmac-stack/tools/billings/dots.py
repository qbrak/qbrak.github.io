# Trees and houses of the town: places taken from green and bright satellite pixels.
from polar import *
from pyproj import Transformer
import base64
d=np.load('near.npz');a=d['a'].astype('f4');b=d['b'];n=a.shape[2]
rng=np.random.default_rng(4);N=600000;r=330*(9500/330)**rng.random(N);t=np.radians(90+rng.random(N)*195)  # east round by south to west-north-west
lo,la,_=G.fwd(np.full(N,lon0),np.full(N,lat0),np.degrees(t),r);X,Y=Transformer.from_crs(4326,32612,always_xy=True).transform(lo,la)
u=((X-b[0])/(b[2]-b[0])*n).astype(int).clip(0,n-1);v=((b[3]-Y)/(b[3]-b[1])*n).astype(int).clip(0,n-1);R_,Gc,B=a[:,v,u];h=elev(la,lo,r)-H0
low=h<-45;tree=low&(Gc>R_*1.05)&(Gc<95)&(Gc>B*1.05);white=low&(np.minimum(np.minimum(R_,Gc),B)>125)
print(tree.sum(),white.sum())
def pack(m,k):
    i=np.flatnonzero(m)[:k];x=-np.sin(t[i])*r[i];z=np.cos(t[i])*r[i];print(len(i),np.percentile(r[i],[10,50,90]));return base64.b64encode(np.stack([x,z],1).round().astype('<i2').tobytes()).decode()
open('billings-data.ts','a').write(f"/** Trees, then light roofs, in the town below the rims: x, z pairs. */\nexport const DOTS = {{ trees: '{pack(tree,7000)}', roofs: '{pack(white,3000)}' }};\n")
