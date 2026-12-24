"""Paints the textures. Usage: python3 paint.py dir"""
import sys
from PIL import Image, ImageFilter, ImageDraw, ImageFont
from person import *
import bake_cfg as B
o=sys.argv[1]; z=np.load(o+'/paint.npz'); rng=np.random.default_rng(11); AW,AH=2048,1664
src=lambda n:np.asarray(Image.open(D+n).convert('RGB')).astype(np.float32)
from scipy.ndimage import gaussian_filter
def blur(a,r): return gaussian_filter(a.astype(np.float32),(r,r)+(0,)*(a.ndim-2),truncate=3)
def sample(im,x,y):
    x=np.clip(x,0,im.shape[1]-1.01);y=np.clip(y,0,im.shape[0]-1.01);i=x.astype(int);j=y.astype(int);a=(x-i)[...,None];b=(y-j)[...,None]
    return im[j,i]*(1-a)*(1-b)+im[j,i+1]*a*(1-b)+im[j+1,i]*(1-a)*b+im[j+1,i+1]*a*b
mid=src('skins/textures/middleage_lightskinned_male_diffuse2.png'); old=src('skins/textures/old_lightskinned_male_diffuse2.png'); sk=mid*.62+old*.38
Y,X=np.mgrid[0:AH,0:AW].astype(np.float32)
col=np.zeros((AH,AW,3),np.float32)+sk[60:300,500:1000].mean((0,1))
h=Y<1144; col[h]=sample(sk,B.unwarp(1-np.clip((Y[h]-4)/(1140-8),0,1),*B.kx),B.unwarp(np.clip((X[h]-4)/(2048-8),0,1),*B.ky))
def box(x0,y0,x1,y1,sx0,sy0,sx1,sy1):
    k=(X>=x0)&(X<x1)&(Y>=y0)&(Y<y1); col[k]=sample(sk,sx0+(X[k]-x0)/(x1-x0)*(sx1-sx0),sy0+(Y[k]-y0)/(y1-y0)*(sy1-sy0))
bx=(4,1148,1150,1656); m=6; a=B.hands; fx=(a[2]-a[0])/(bx[2]-bx[0]); box(0,1144,1156,1664,a[0]-4*fx,a[1]-4*fx,a[0]+1152*fx,a[1]+516*fx)
box(1160,1148,2044,1448,*B.neck[:2],*B.neck[2:]); box(1160,1462,1340,1642,0,0,2048,2048)
# Where each texel sits on the driver, so features go on by position rather than by guesswork.
P=z['P']; pos,mask=raster(z['SUV'],z['tu'],np.zeros((len(z['SUV']),1)),8,8) if 0 else (None,None)
src_of=np.zeros((len(z['SUV']),3)); src_of[z['tu'].ravel()]=P[z['tv'].ravel()]; NP=normals(P,tris(FV[GROUP==0],FU[GROUP==0])[0]); nn=np.zeros_like(src_of); nn[z['tu'].ravel()]=NP[z['tv'].ravel()]
S=2; at,mask=raster(z['SUV'],z['tu'],np.concatenate([src_of,nn],1),AW//S,AH//S)
up=lambda a:np.asarray(Image.fromarray(a.astype(np.float32),'F').resize((AW,AH),Image.BILINEAR)); x,y,zz,nX,nY,nZ=[up(at[...,i]) for i in range(6)]; ax=np.abs(x); head=(Y<1144)&(y>6.6)
eye=bone(P,'eye.L')[0]; J=lambda n:np.array(n); g=lambda px,py,sx,sy:np.exp(-((ax-px)/sx)**2-((y-py)/sy)**2)*(zz>.6)
st=lambda a,b,v:np.clip((v-a)/(b-a),0,1)**2*(3-2*np.clip((v-a)/(b-a),0,1))
ly=joint(P,'oris05____head') if 'oris05____head' in SK['joints'] else None
from collections import namedtuple
lipU,lipL=bone(P,'oris05')[1],bone(P,'oris01')[1]; mouthY=(lipU[1]+lipL[1])/2; noseY=bone(P,'special01')[1][1]; print('eye',eye,'lips',lipU,lipL,'chin',bone(P,'jaw')[1],'special01',bone(P,'special01'))
lum=col.mean(-1); red=col[...,0]-col[...,1]; base=blur(col,26)
lip=st(8,22,(red-blur(red,60)))*np.exp(-(ax/.34)**4-((y-mouthY)/.17)**4)*(zz>1.2)*head; lip=blur(lip,2)
# Tan from working outside: warmer, a touch darker, less on the neck and under the chin.
col=col*np.array([.93,.835,.75]); warm=(g(.42,7.86,.2,.17)*.5+g(0,7.72,.16,.13)*.55+g(.0,8.5,.5,.12)*.18)*head; earz=(ax>.68)&(zz<1.0)&(zz>.1)&(y>7.55)&(y<8.4)&head; warm+=earz*.25
col*=1-warm[...,None]*np.array([.02,.15,.17])
n1=rng.normal(size=(AH,AW)).astype(np.float32); n2=blur(n1,1.1)*3.2; n3=blur(rng.normal(size=(AH,AW)).astype(np.float32),7)*16; n4=blur(rng.normal(size=(AH//4,AW//4)).astype(np.float32),8)*26; n4=np.asarray(Image.fromarray(n4,'F').resize((AW,AH),Image.BILINEAR))
col*=(1+.018*n2+.012*n3)[...,None]; col*=1+n4[...,None]*np.array([.008,.018,.018])*head[...,None]
# Freckles and sun spots over cheeks, nose and forehead.
sp=np.zeros((AH,AW),np.float32); ys,xs=np.nonzero(head&(zz>.8)&(y>7.6)&(y<8.9)); 
for i in rng.choice(len(ys),150): r=rng.uniform(1.5,4.2); yy,xx=ys[i],xs[i]; k=np.s_[max(0,yy-12):yy+13,max(0,xx-12):xx+13]; sp[k]=np.maximum(sp[k],np.exp(-((Y[k]-yy)**2+(X[k]-xx)**2)/r**2)*rng.uniform(.06,.22))
col*=1-sp[...,None]*np.array([.6,1,1.2])
# Two days of stubble: individual hairs over a cool shadow, thin on the cheeks, clear of the lips.
beardTop=np.where(ax<.33,7.66,7.66-.0*ax)+st(.33,.75,ax)*.25; jawZ=st(.05,.45,zz); beard=st(.1,-.09,y-beardTop)*jawZ*st(6.75,7.05,y)*head; beard*=1-st(.24,.33,ax)*st(7.3,7.5,y)*st(.62,.5,ax)*.75
beard*=1-np.clip(lip*1.6,0,1); tache=np.exp(-((y-(mouthY+.17))/.075)**4-(ax/.36)**4)*(zz>1.3)*head*(1-np.clip(lip*1.6,0,1)); chin=np.exp(-((y-(mouthY-.3))/.17)**4-(ax/.27)**4)*(zz>1)*head*(1-np.clip(lip*1.6,0,1)); beard=np.clip(np.maximum(beard*.8,np.maximum(tache,chin)),0,1)
# Let the beard and the head's own tint fade out before the neck seam.
from scipy.spatial import cKDTree
uvh=(1-z['SUV'][:,1])*AH<1144; tv_,tu_=z['tv'].ravel(),z['tu'].ravel(); nk=(1-z['SUV'][:,1])*AH; isN=(~uvh)&(nk<1455)&(z['SUV'][:,0]*AW>1155); seam=np.intersect1d(tv_[uvh[tu_]],tv_[isN[tu_]]); dseam=cKDTree(P[seam]).query(np.stack([x[::4,::4],y[::4,::4],zz[::4,::4]],-1).reshape(-1,3),workers=-1)[0].reshape(x[::4,::4].shape); dseam=np.asarray(Image.fromarray(dseam.astype(np.float32),'F').resize((AW,AH),Image.BILINEAR)); beard=beard*st(.02,.55,dseam); print('seam',len(seam))
im=Image.new('L',(AW,AH),0); d=ImageDraw.Draw(im); ys,xs=np.nonzero(beard>.08); pick=rng.choice(len(ys),min(len(ys),26000),replace=False)
for i in pick:
    if rng.random()>beard[ys[i],xs[i]]: continue
    L=rng.uniform(2.5,6); an=rng.normal(0,.5)  # the head lies on its side in the atlas, so hairs run along x
    d.line([xs[i],ys[i],xs[i]+L*np.cos(an),ys[i]+L*np.sin(an)],fill=int(rng.uniform(90,220)),width=1)
hr=blur(np.asarray(im).astype(np.float32)/255,.55)*1.25; hr=np.clip(hr,0,1)
col=col*(1-beard[...,None]*np.array([.27,.23,.17])); col=col*(1-hr[...,None]*.72)+hr[...,None]*.72*np.array([62,47,39])
grey=(rng.random((AH,AW))<.0); lipc=np.array([172,98,84]); col=col*(1-lip[...,None]*.45)+lipc*(lum/ (lum[lip>.3].mean() if (lip>.3).any() else 150))[...,None]*lip[...,None]*.45
# Height for the normal map: pores, creases that show when he grins, forehead lines.
lumv=blur(col.mean(-1),.8); height=np.clip((lumv-blur(lumv,5)),-14,14)*.035*(1-beard*.5)-hr*.0+n2*.16*head+n2*.1
def crease(pts,w,depth):
    global height,col
    pts=np.array(pts,float); t=np.linspace(0,1,40); q=np.stack([np.interp(t,np.linspace(0,1,len(pts)),pts[:,i]) for i in range(2)],1); dist=np.full((AH,AW),9.,np.float32); k=head&(zz>.55)
    X2=np.stack([ax[k],y[k]],1); dd=np.full(len(X2),9.); taper=np.ones(len(X2))
    for i,p in enumerate(q): e=np.hypot(X2[:,0]-p[0],X2[:,1]-p[1]); m_=e<dd; dd[m_]=e[m_]; taper[m_]=np.sin(np.pi*(.06+.88*i/39))
    v=np.exp(-(dd/w)**2)*taper; height[k]-=v*depth; c=col[k]; col[k]=c*(1-v[:,None]*depth*.035*np.array([.8,1.1,1.2]))
ex,ey=eye[0]+.2,eye[1]
for a0,b0 in((.02,.10),(.0,.02),(-.03,-.07)): crease([(ex+.06,ey+a0),(ex+.15,ey+(a0+b0)/2),(ex+.25,ey+b0-.02)],.0065,2.6)
for i,yy in enumerate((8.47,8.58,8.69)): crease([(0,yy),(.2,yy+.012),(.42,yy+.035-.01*i)],.011,2.2-.3*i)
crease([(eye[0]-.1,ey-.17),(eye[0]+.02,ey-.21),(eye[0]+.15,ey-.17)],.012,1.6)
dn=2.0; gy,gx=np.gradient(height); nmx=-gx*dn; nmy=gy*dn; ln=np.sqrt(nmx**2+nmy**2+1); nm=np.stack([nmx/ln,nmy/ln,1/ln],-1)*.5+.5
# Roughness: oily nose, forehead and lips; dry stubble. Stored in green, as three.js reads it.
rough=.62-.12*np.clip(g(0,7.85,.16,.3)+g(0,8.55,.4,.16),0,1)*head-.18*lip+.1*beard-.02*n3; ao=np.ones_like(rough)
sv=lambda a,n,q,size=None:(lambda i:(i.resize(size,Image.LANCZOS) if size else i).save(o+'/'+n,quality=q,method=6))(Image.fromarray(np.clip(a,0,255).astype(np.uint8)))
mouth=(X>=1155)&(Y>=1456)&(X<1345)&(Y<1648); col[mouth]*=np.array([.42,.36,.36]); sv(col,'skin.webp',84); sv(nm*255,'skinN.webp',82,(1024,832)); sv(np.stack([ao,rough,0*ao],-1)*255,'skinR.webp',60,(512,416))
Image.fromarray(np.clip(col,0,255).astype(np.uint8)).resize((1024,832)).save(o+'/skin.png'); 
# Shirt and jeans
c=src('clothes/male_casualsuit01/male_casualsuit01_diffuse.png'); ao=src('clothes/male_casualsuit01/male_casualsuit01_ao.png')/255; c*=.35+.65*ao
at,m=raster(z['cU'],z['cu'],z['cP'][z['cv'].ravel()][np.argsort(z['cu'].ravel(),kind='stable')][np.unique(np.sort(z['cu'].ravel()),return_index=True)[1]] if 0 else (lambda A:(A.__setitem__(z['cu'].ravel(),z['cP'][z['cv'].ravel()]),A)[1])(np.zeros((len(z['cU']),3))),1024,1024); at=np.kron(at,np.ones((2,2,1),np.float32)); m=np.kron(m,np.ones((2,2)))>0
# Work trousers instead of torn jeans: keep the weave and folds, drop the fading and the holes.
l=c.mean(-1); fold=blur(np.minimum(l,95),14)/70; fine=np.clip((l-blur(l,4)),-14,14)/90; leg=m&(at[...,1]<1.25); hole=l>120
tr=np.array([50,54,61])*(np.clip(.62+.45*fold,.6,1.25)+np.where(hole,0,fine))[...,None]; knee=leg&(at[...,2]>.2)&(at[...,1]>-4.1)&(at[...,1]<-2.0); kd=np.minimum(at[...,1]+4.1,-2.0-at[...,1]); tr=np.where((knee)[...,None],tr*.78,tr); tr=np.where((knee&(np.abs(kd-.07)<.014))[...,None],tr*1.6,tr); belt=leg&(at[...,1]>.93)&(l<45); c=np.where((leg&~belt)[...,None],tr,c); sv(c,'clothes.webp',82,(1024,1024))
im=Image.open(D+'clothes/male_casualsuit01/male_casualsuit01_normal.png').convert('RGB'); im.resize((1024,1024),Image.LANCZOS).save(o+'/clothesN.webp',quality=82,method=6)
c=src('clothes/shoes04/shoes04_diffuse.png'); sock=c.mean(-1,keepdims=True)>110; c=np.where(sock,c*np.array([.34,.34,.36]),c*np.array([.95,.78,.62])+6); sv(c,'shoes.webp',78,(512,512))
def rgba(n,out_,size,tint=1,q=85):
    i=np.asarray(Image.open(D+n).convert('RGBA')).astype(np.float32); a=i[...,3:]/255; c=i[...,:3]; r=8; cb=blur(c*a,r)/np.maximum(blur(a[...,0],r)[...,None],1e-3); c=np.where(a>.02,c,cb)*tint
    Image.fromarray(np.concatenate([np.clip(c,0,255),a*255],-1).astype(np.uint8)).resize(size,Image.LANCZOS).save(o+'/'+out_,quality=q,method=6,exact=True)
rgba('hair/short02/short02_diffuse.png','hair.webp',(1024,1024),np.array([.9,.78,.68])); rgba('eyebrows/eyebrow001/eyebrow001.png','brows.webp',(512,512),np.array([1.0,.8,.66])*1.0); rgba('eyelashes/eyelashes01/eyelashes01.png','lashes.webp',(256,256))
c=src('eyes/materials/brownlight_eye.png'); sv(c,'eyes.webp',88,(512,512)); 
c=src('teeth/materials/teeth.png'); g1=c.mean(-1,keepdims=True); tooth=st(60,20,c[...,:1]-c[...,1:2]); c=c*(1-tooth)+tooth*(g1*.55+88)*np.array([1,.94,.82]); sv(c,'teeth.webp',82,(512,512)); sv(src('tongue/tongue01/tongue01_diffuse.png'),'tongue.webp',75,(128,128))
# Vest pattern, drawn by position on the body
vp,VUV,T,s=z['vp'],z['VUV'],z['vestT'],z['vsrc']; V=1024; at,m=raster(VUV,T,vp[s],V,V,pad=10); x,y,zz=[at[...,i] for i in range(3)]; ax=np.abs(x); fr=zz>.25
c=np.zeros((V,V,3),np.float32)+np.array([255,98,22]); weave=np.sin(np.mgrid[0:V,0:V][1]*np.pi/2)*np.sin(np.mgrid[0:V,0:V][0]*np.pi/2); c*=1+.05*weave[...,None]; nz=blur(rng.normal(size=(V,V)).astype(np.float32),9)*24; c*=1+.025*nz[...,None]; c*=(1-.12*st(2.4,1.0,y))[...,None]
def band(v,w): return st(w+.02,w-.0,np.abs(v))
tape=np.maximum(band(y-2.1,.25),band(y-3.45,.25)); strap=band(ax-.98,.25)*(y>3.45); tape=np.maximum(tape,strap); trim=np.maximum(np.maximum(band(y-2.1,.42),band(y-3.45,.42)),band(ax-.98,.40)*(y>3.45)); c=c*(1-trim[...,None])+np.array([222,232,58])*trim[...,None]; hx_=(np.sin((x+y)*60)*np.sin((x-y)*60)); c=c*(1-tape[...,None])+np.array([196,202,205])*(1+.07*hx_)[...,None]*tape[...,None]
neckY=5.95; vee=np.where(fr,4.55+np.maximum(0,ax-.06)*2.1,5.75+.45*st(.3,.9,ax)); edge=np.minimum(vee-y,9.)*np.where(fr,.45,.8); hole=np.where(y>4.2,1.72+.0*y-ax,9.); hole=np.where((y>4.0)&(y<=4.45),np.maximum(hole,(4.45-y)*2),hole); bottom=(y-1.22); edge=np.where(fr,edge,(np.hypot(ax/.76,np.maximum(0,6.35-y)/.8)-1)*.7); edge=np.where(fr&(y>5.9),np.minimum(edge,ax-.71),edge); sd=np.minimum(np.minimum(edge,hole),bottom); zipm=fr&(ax<.05)
zipd=np.where(fr&(ax<.4),ax,9.); c[zipd<.055]=[38,38,42]; k=(zipd<.03)&(np.mgrid[0:V,0:V][0]%4<2); c[k]=[150,152,155]
binding=st(.13,.10,sd); c=c*(1-binding[...,None])+np.array([222,232,58])*.94*binding[...,None]; stitch=np.exp(-((sd-.17)/.015)**2)*.35; c*=1-stitch[...,None]
pk=(x>.35)&(x<.72)&(y>3.85)&(y<4.5)&fr; pd=np.minimum(np.minimum(x-.35,.72-x),np.minimum(y-3.85,4.5-y)); 
a=np.clip(sd/.03,0,1)*m; Image.fromarray(np.concatenate([np.clip(c,0,255),a[...,None]*255],-1).astype(np.uint8)).save(o+'/vest.webp',quality=84,method=6,exact=True)
sv(np.stack([1+0*tape,.86-.52*tape,.0+.55*tape],-1)*255,'vestR.webp',60,(512,512))
import os; print({f:os.path.getsize(o+'/'+f)//1024 for f in os.listdir(o) if f.endswith('webp')})
