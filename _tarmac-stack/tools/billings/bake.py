# Bakes everything the game needs from the downloaded sources.
from polar import *
from pyproj import Transformer
from PIL import Image,ImageFilter
from shapely.geometry import shape,Polygon,LineString,box,Point
from shapely.ops import unary_union
import json,base64,io,glob
R0,R1=40.,175000.
def ypos(la,lo,R): return elev(la,lo,R)-H0-R*R*.87/2/6371000
# --- terrain grids. azimuth is clockwise from true north
def hidden(az,r,y):
    A,R=np.meshgrid(az,r);vis=np.zeros(y.shape,bool)
    for e in(2,5,10,20,35,60):
        s=(y-e)/R;m=np.maximum.accumulate(s,0);vis|=s>=m-math.tan(math.radians(.12))
    k=vis.copy()
    for d in(-1,1):k|=np.roll(vis,d,1)
    q=k.copy();q[1:]|=k[:-1];q[:-1]|=k[1:];return ~q
an=np.arange(240)*2*np.pi/240;rn=np.geomspace(40,3200,46)
af=np.arange(720)*2*np.pi/720;rf=np.geomspace(2800,R1,64)
la,lo,A,R=grid(an,rn);yn=ypos(la,lo,R)
# far: take the max over a little fan so ridges keep their peaks
la,lo,A,R=grid(af,rf);yf=ypos(la,lo,R)
fine_r=np.geomspace(40,R1,1000);la,lo,A,R=grid(af,fine_r);yy=ypos(la,lo,R);hf=hidden(af,fine_r,yy)
hid=np.array([hf[max(0,np.searchsorted(fine_r,q*.965)):np.searchsorted(fine_r,q*1.035)+1].all(0) for q in rf])
print('far cells kept',(~hid).mean(),(~hid).sum())
Yn=np.round(yn*20).astype('<i2');Yf=np.round(yf*8).clip(-32000,32000).astype('<i2');Yf[hid]=-32768
# --- colour, azimuth by log distance
W,Hh=4096,896;ra=np.geomspace(R0,R1,Hh);aa=(np.arange(W)+.5)*2*np.pi/W
la,lo,A,R=grid(aa,ra);col=np.zeros((Hh,W,3),'f4');got=np.zeros((Hh,W),bool)
def put(a,b,z,mask_r):
    X,Y=Transformer.from_crs(4326,32600+z,always_xy=True).transform(lo,la);n=a.shape[2];m=a.shape[1]
    fu=(X-b[0])/(b[2]-b[0])*n-.5;fv=(b[3]-Y)/(b[3]-b[1])*m-.5
    ok=(fu>=0)&(fu<n-1)&(fv>=0)&(fv<m-1)&~got&mask_r;fu=fu[ok];fv=fv[ok];u=fu.astype(int);v=fv.astype(int);p=(fu-u)[:,None];q=(fv-v)[:,None];p=p*p*(3-2*p);q=q*q*(3-2*q);A=lambda i,j:a[:,i,j].T.astype('f4');z0=A(v,u).max(1)>0
    c=(A(v,u)*(1-p)+A(v,u+1)*p)*(1-q)+(A(v+1,u)*(1-p)+A(v+1,u+1)*p)*q;g=z0&(c.max(1)>0);idx=np.argwhere(ok)[g];col[idx[:,0],idx[:,1]]=c[g];got[idx[:,0],idx[:,1]]=True
d=np.load('near.npz');a=d['a'];put(a,d['b'],12,R<5500)
s=np.stack([np.asarray(Image.fromarray(q).resize((q.shape[1]//3,q.shape[0]//3),Image.BOX)) for q in a]);put(s,d['b'],12,R<17000)
for f in('12XR_0','12XQ_0','12WQ_0','12WR_0','12XS_0','12WS_0','12WS_1','12YR_0','12YR_1','12YQ_0','12YQ_1','12YS_0','13CL_1','13CK_1','13CM_1','12VQ_0','12VR_0'):
    d=np.load(f't_{f}.npz');put(d['a'],d['b'],int(d['z']),R<1e9)
print('coloured',got.mean())
v=col/255;lin=v*.3558;w=np.clip((v.min(2,keepdims=True)-.82)/.15,0,1);lin=lin*(1+w*1.2)
g=lin.mean(2,keepdims=True);lin=np.clip((g+(lin-g)*1.15)*1.25,0,.9)
hidt=np.array([hf[max(0,i-3):i+4].all(0) for i in np.searchsorted(fine_r,ra).clip(0,999)]);hidt=hidt[:,(np.arange(W)*len(af)//W)]
hidt|=~got
# fill what can't be seen with the row below so it costs nothing to store
for i in range(1,Hh):
    q=hidt[i];lin[i][q]=lin[i-1][q]*.97+.03*lin[i-1].mean(0)
srgb=np.where(lin<.0031308,lin*12.92,1.055*np.maximum(lin,1e-6)**(1/2.4)-.055)
im=Image.fromarray((srgb*255).clip(0,255).astype('u1'));im.save('polar.png')
for q in(50,62,75):
    b=io.BytesIO();im.save(b,'webp',quality=q,method=6);print(q,len(b.getvalue()))
    if q==62:tex=b.getvalue()
# --- mapped things, in game coordinates: x west, z north
KX=111320*math.cos(math.radians(LAT))
def loc(c):return(-((c[0]-LON)*KX-E0),(c[1]-LAT)*111132-N0)
def polys(g):
    g=shape(g);return[Polygon([loc(c) for c in p.exterior.coords]) for p in(g.geoms if g.geom_type=='MultiPolygon' else[g] if g.geom_type=='Polygon' else[])]
def lines(g):
    g=shape(g);return[LineString([loc(c) for c in l.coords]) for l in(g.geoms if g.geom_type.startswith('Multi') else[g] if g.geom_type=='LineString' else[])]
def rnd(p,t):
    p=p.simplify(t);c=list(p.exterior.coords)[:-1] if p.geom_type=='Polygon' else list(p.coords);return[round(v,1) for q in c for v in q]
I=[json.loads(l) for l in open('infrastructure.json')];S=[json.loads(l) for l in open('segment.json')];Bd=[json.loads(l) for l in open('building.json')]
view=box(-1500,-1200,1500,1200);O={'apron':[],'taxi':[],'lane':[],'runway':[],'road':[],'park':[],'near':[],'city':[]}
for x in I:
    k={'apron':'apron','taxiway':'taxi','taxilane':'lane','runway':'runway','parking':'park'}.get(x['class'])
    if not k:continue
    for p in polys(x['g']) if x['g']['type'].endswith('Polygon') else lines(x['g']):
        if p.intersects(view):O[k].append(rnd(p,.8))
for x in S:
    if x['class'] in('footway','path','steps','cycleway','track'):continue
    for p in lines(x['g']):
        if p.intersects(view) and p.length>25:O['road'].append([{'primary':14,'secondary':12,'trunk':16,'tertiary':10}.get(x['class'],7)]+rnd(p,1.2))
keep=box(-1500,-190,1500,1200)
for x in Bd:
    for p in polys(x['g']):
        c=p.centroid;r=math.hypot(c.x,c.y)
        if keep.contains(c) and r<1500 and p.area>60 and c.y<200:
            y=float(np.interp(0,[0],[0]));O['near'].append([round(p.area)]+rnd(p,1.0))
        elif c.y<-300 and r<9000 and((x['height'] or 0)>=14 or p.area>1800):
            m=p.minimum_rotated_rectangle;q=list(m.exterior.coords);e1=(q[1][0]-q[0][0],q[1][1]-q[0][1]);e2=(q[2][0]-q[1][0],q[2][1]-q[1][1]);h=x['height'] or (x['num_floors'] or 0)*3.5 or 8
            O['city']+=[round(c.x),round(c.y),round(math.hypot(*e1)),round(math.hypot(*e2)),round(math.atan2(-e1[1],e1[0])*100),round(h)]
print({k:len(v) for k,v in O.items()},len(json.dumps(O,separators=(',',':'))))
for n in O['near']:
    if n[0]>600:
        xs=n[1::2];zs=n[2::2];print(n[0],'x',min(xs),max(xs),'z',min(zs),max(zs),len(xs))
b64=lambda b:base64.b64encode(b).decode()
import os
os.makedirs('out',exist_ok=True)
json.dump({'n':b64(Yn.tobytes()),'f':b64(Yf.tobytes()),'t':b64(tex),'O':O},open('baked.json','w'));print('sizes',len(b64(Yn.tobytes())),len(b64(Yf.tobytes())),len(b64(tex)))
