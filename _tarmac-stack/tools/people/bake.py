"""Bakes one person of the cast into a single mesh with one picture. Usage: MH=/path/to/makehuman/data/ python3 bake.py name outdir

Everything a person wears is one mesh, so that a person is one draw. All decisions about places on the body (where a brow, a stripe
or a beard goes) are made on the driver's shape, which has the same vertices, so the numbers hold for every build and age.
Lengths are in decimetres until `emit` turns them into the game's metres: x forward, y up from the soles, z to the right."""
import sys, json, os, pickle
from PIL import Image, ImageDraw, ImageFont
from scipy.ndimage import gaussian_filter
from scipy.spatial import cKDTree
from mh import *
from cast import CAST
import driver_shape, bake_cfg as B
name,out=sys.argv[1:3]; c=CAST[name]; who=name.split('-')[0]; os.makedirs(out,exist_ok=True); rng=np.random.default_rng(sum(map(ord,who)))
wear=set(c['wear']); fem=c['sex']=='female'
# ---- the body
C=driver_shape.shape()
def body():
    P=BASE.copy(); add=lambda n,w: P.__iadd__(target(n)*w) if w else None
    m,g=c['muscle'],c['weight']; M=[(('maxmuscle' if m>0 else 'minmuscle'),abs(m)),('averagemuscle',1-abs(m))]; G=[(('maxweight' if g>0 else 'minweight'),abs(g)),('averageweight',1-abs(g))]
    for age,w in(('young',1-c['old']),('old',c['old'])):
        add(f"macrodetails/{c['race']}-{c['sex']}-{age}",w)
        for a,wa in M:
            for b,wb in G:
                add(f"macrodetails/universal-{c['sex']}-{age}-{a}-{b}",w*wa*wb); add(f"macrodetails/height/{c['sex']}-{age}-{a}-{b}-{'max' if c['tall']>0 else 'min'}height",w*wa*wb*abs(c['tall'])*.42)
                add(f"macrodetails/proportions/{c['sex']}-{age}-{a}-{b}-idealproportions",w*wa*wb*.35)
    for k,w in c['face'].items():
        for s in ('l','r') if '#' in k else ('',): add(k.lstrip('#').replace('#',s),w)
    return P
P=body()
# ---- the rig: the driver's, with the fingers in three parts and a toe
F=[(i,j) for i in range(1,6) for j in range(1,4)]
bones=[('hips',None,'spine05'),('spine','hips','spine03'),('chest','spine','spine02'),('neck','chest','neck01'),('head','neck','head'),('eyeL','head','eye.L'),('eyeR','head','eye.R')]
ren={'root':'hips','spine05':'hips','spine04':'spine','spine03':'spine','spine02':'chest','spine01':'chest','neck01':'neck','neck02':'neck','neck03':'neck','eye.L':'eyeL','eye.R':'eyeR'}
for s in 'LR':
    ren.update({f'pelvis.{s}':'hips',f'breast.{s}':'chest',f'clavicle.{s}':f'clav{s}',f'shoulder01.{s}':f'clav{s}',f'upperarm01.{s}':f'armA{s}',f'upperarm02.{s}':f'armB{s}',f'lowerarm01.{s}':f'foreA{s}',f'lowerarm02.{s}':f'foreB{s}',f'wrist.{s}':f'hand{s}',f'upperleg01.{s}':f'thighA{s}',f'upperleg02.{s}':f'thighB{s}',f'lowerleg01.{s}':f'shin{s}',f'lowerleg02.{s}':f'shin{s}',f'foot.{s}':f'foot{s}'})
    for i in range(1,5): ren[f'metacarpal{i}.{s}']=f'hand{s}'
    for i,j in F: ren[f'finger{i}-{j}.{s}']=(f'thumbA{s}' if j==1 else f'thumbB{s}') if i==1 else (f'fingA{s}' if j==1 else f'fingB{s}')
    if c.get('fingers'):  # Hands that are looked at from close by: every finger by itself, with all its joints. The middle one keeps the names that the arms work with.
        for i,j in F: ren[f'finger{i}-{j}.{s}']=('thumb','index','fing','ring','small')[i-1]+'ABC'[j-1]+s
    for i in range(1,6):
        for j in range(1,4): ren[f'toe{i}-{j}.{s}']=f'toe{s}'
    bones+=[(f'clav{s}','chest',f'clavicle.{s}'),(f'armA{s}',f'clav{s}',f'upperarm01.{s}'),(f'armB{s}',f'armA{s}',f'upperarm02.{s}'),(f'foreA{s}',f'armA{s}',f'lowerarm01.{s}'),(f'foreB{s}',f'foreA{s}',f'lowerarm02.{s}'),(f'hand{s}',f'foreA{s}',f'wrist.{s}'),(f'fingA{s}',f'hand{s}',f'finger3-1.{s}'),(f'fingB{s}',f'fingA{s}',f'finger3-2.{s}'),(f'thumbA{s}',f'hand{s}',f'finger1-1.{s}'),(f'thumbB{s}',f'thumbA{s}',f'finger1-2.{s}'),
        (f'thighA{s}','hips',f'upperleg01.{s}'),(f'thighB{s}',f'thighA{s}',f'upperleg02.{s}'),(f'shin{s}',f'thighA{s}',f'lowerleg01.{s}'),(f'foot{s}',f'shin{s}',f'foot.{s}'),(f'toe{s}',f'foot{s}',f'toe3-1.{s}')]
    if c.get('fingers'): bones+=[(f'fingC{s}',f'fingB{s}',f'finger3-3.{s}'),(f'thumbC{s}',f'thumbB{s}',f'finger1-3.{s}')]+[(n+j+s,n+'AB'['BC'.index(j)]+s if j!='A' else f'hand{s}',f'finger{i}-{"ABC".index(j)+1}.{s}') for n,i in(('index',2),('ring',4),('small',5)) for j in 'ABC']
idx={b[0]:i for i,b in enumerate(bones)}; W=np.zeros((len(P),len(bones)))
for b,v in WEIGHTS.items(): W[v[:,0].astype(int),idx[ren.get(b,'head')]]+=v[:,1]
W/=np.maximum(W.sum(1,keepdims=True),1e-9); only=lambda n:np.eye(len(bones))[idx[n]]
shoes=Proxy('clothes/%s/%s'%((c['shoes'][0],)*2)); SOLE=shoes.fit(P)[:,1].min(); hipz=(bone(P,'upperleg01.L')[0]+bone(P,'upperleg01.R')[0])[2]/2
Gm=lambda p:np.stack([p[...,2]-hipz,p[...,1]-SOLE,-p[...,0]],-1)*.1; Gd=lambda d:np.stack([d[...,2],d[...,1],-d[...,0]],-1)*.1
rig=[dict(name=n,parent=idx[p] if p else -1,head=Gm(bone(P,m)[0]).round(5).tolist()) for n,p,m in bones]
U='expression/units/%s/'%c['race']; u=lambda **k:sum(target(U+n.replace('_','-'))*w for n,w in k.items())
MORPH=dict(
 smile=u(mouth_corner_puller=1.0,mouth_upward_retraction=.22,mouth_retraction=.2,nose_left_elevation=.12,nose_right_elevation=.12)+.18*target('cheek/l-cheek-trans-up')+.18*target('cheek/r-cheek-trans-up')+.25*target('cheek/l-cheek-volume-incr')+.25*target('cheek/r-cheek-volume-incr'),
 jaw=u(mouth_open=.5,mouth_part_later=.12),press=u(mouth_compression=.8,mouth_corner_puller=-.25),
 blink=u(eye_left_closure=1,eye_right_closure=1),squint=u(eye_left_slit=.6,eye_right_slit=.6),
 browUp=u(eyebrows_left_up=.7,eyebrows_right_up=.7,eyebrows_left_inner_up=.45,eyebrows_right_inner_up=.45),browDown=u(eyebrows_left_down=.85,eyebrows_right_down=.85))
# ---- the picture
extra=bool(wear&{'vest','cap','beanie','hood','tache','fullbeard','sleeves'}) or 'loose' in c; AW,AH=1024,1728 if extra else 1472
RECT=dict(skin=(0,0,1024,832),clothes=(0,832,640,640),hair=(640,832,384,384),shoes=(640,1216,128,128),eyes=(768,1216,128,128),teeth=(896,1216,128,128),lashes=(640,1344,192,128),swatch=(832,1344,192,128),vest=(0,1472,512,256),cap=(512,1472,256,256),beard=(768,1472,256,256))
atlas=np.zeros((AH,AW,4),np.float32); atlas[...,3]=255; nrm=np.zeros((AH//2,AW//2,3),np.float32)+np.array([128,128,220])
def uvto(r,uv):
    x,y,w,h=RECT[r]; m=.75; return np.stack([(x+m+np.clip(uv[:,0],0,1)*(w-2*m))/AW,(y+m+(1-np.clip(uv[:,1],0,1))*(h-2*m))/AH],1)  # v runs down, as three.js reads it with flipY off
def put(r,rgb,a=None,rough=.9,normal=None):
    x,y,w,h=RECT[r]; im=lambda v,W,H:np.stack([np.asarray(Image.fromarray(v[...,i].astype(np.float32),'F').resize((W,H),Image.BOX if v.shape[1]>=W else Image.BICUBIC)) for i in range(v.shape[2])],-1)
    rgb=np.asarray(rgb,np.float32)
    if a is not None: k=np.maximum(a[...,None],.004); atlas[y:y+h,x:x+w,:3]=im(rgb*k,w,h)/im(k,w,h); atlas[y:y+h,x:x+w,3]=im(a[...,None],w,h)[...,0]*255
    else: atlas[y:y+h,x:x+w,:3]=im(rgb,w,h)
    s=np.s_[y//2:(y+h)//2,x//2:(x+w)//2]; n=nrm[s]
    if normal is not None: n[...,:2]=im(normal[...,:2],w//2,h//2)
    n[...,2]=(im(np.asarray(rough,np.float32)[...,None],w//2,h//2)[...,0] if np.ndim(rough) else rough)*255
src=lambda n:np.asarray(Image.open(D+n).convert('RGB')).astype(np.float32)
blur=lambda a,r:gaussian_filter(a.astype(np.float32),(r,r)+(0,)*(a.ndim-2),truncate=3)
st=lambda a,b,v:np.clip((v-a)/(b-a),0,1)**2*(3-2*np.clip((v-a)/(b-a),0,1))
lum=lambda a:(a*np.array([.3,.59,.11],np.float32)).sum(-1)
# ---- pieces
pieces=[]
def emit(nm,pos,tv,tu,uv,w,morphs=None,smooth=None,flat=False):
    v,t,T=weld(tv,tu); g=Gm(pos); n=normals(g,tv if smooth is None else smooth); W4=w[v]; o=np.argsort(-W4,1)[:,:4]; q=np.take_along_axis(W4,o,1); q=q/np.maximum(q.sum(1,keepdims=True),1e-9)
    q8=np.floor(q*255+.5).astype(int); q8[:,0]+=255-q8.sum(1); M={}
    for k,d in (morphs or {}).items():
        dg=Gd(d); n2=normals(g+dg,tv if smooth is None else smooth); M[k]=(dg[v],(n2-n)[v])
    pieces.append(dict(name=nm,P=g[v],N=n[v],U=uv[t],J=o.astype(np.uint8),W=q8.astype(np.uint8),I=T,M=M)); print(name,nm,len(v),len(T))
def fitted(nm,path,rect,w=None,morph=True,keep=None,squash=None):
    p=Proxy(path); q=p.fit(P); a,b=tris(p.fv,p.fu); ww=np.maximum(p.carry(W),0) if w is None else np.repeat(only(w)[None],len(q),0)
    if squash is not None: q=squash(q)
    if keep is not None: k=keep(q,a,p); a,b=a[k],b[k]
    emit(nm,q,a,b,uvto(rect,p.uv),ww,{k:p.carry(d) for k,d in MORPH.items()} if morph else None)
suit=Proxy('clothes/%s/%s'%((c['suit'],)*2)); hide=np.zeros(len(P),bool); hide[suit.delete]=hide[shoes.delete]=True
bodyf=GROUP==0; cy=C[FV].mean(1); arms=[idx[b] for b in idx if b.startswith(('hand','fing','thumb','foreB','index','ring','small'))]; armish=W[FV].mean(1)[:,arms].sum(1)
f=bodyf&~hide[FV].all(1); f&=((cy[:,1]>5.2+(.9*np.maximum(0,np.abs(cy[:,0])-.35) if c['suit']=='male_casualsuit01' else 0))&(np.abs(cy[:,0])<1.5))|(armish>.5); tv,tu=tris(FV[f],FU[f]); full,_=tris(FV[bodyf],FU[bodyf])
# skin map: the driver's layout at 2048 x 1664, halved into the picture
SW,SH=2048,1664; px=np.stack([UV[:,0]*2048,(1-UV[:,1])*2048],1); nu=np.zeros_like(px)
hx=(px[:,0]>1290)&(px[:,1]>360)&(px[:,1]<1744); isH=(px[:,1]>=1645)&(px[:,0]>715)&(px[:,0]<1565); nx=~hx&~isH
nu[hx]=np.stack([4+B.warp(px[hx,1],*B.ky)*2040,4+(1-B.warp(px[hx,0],*B.kx))*1132],1)
bx=(4,1148,1150,1656); h_=B.hands; nu[isH]=np.stack([bx[0]+(px[isH,0]-h_[0])/(h_[2]-h_[0])*(bx[2]-bx[0]),bx[1]+(px[isH,1]-h_[1])/(h_[3]-h_[1])*(bx[3]-bx[1])],1)
cx=(1160,1148,2044,1448); k_=B.neck; nu[nx]=np.stack([cx[0]+(px[nx,0]-k_[0])/(k_[2]-k_[0])*(cx[2]-cx[0]),cx[1]+(px[nx,1]-k_[1])/(k_[3]-k_[1])*(cx[3]-cx[1])],1)
inn=nx&((px[:,1]>620)|(px[:,0]<330)|(px[:,0]>1200)); nu[inn]=np.stack([1160+px[inn,0]/2048*180,1462+px[inn,1]/2048*180],1); SUV=np.stack([nu[:,0]/SW,1-nu[:,1]/SH],1)
def gloved(X):
    k=W[:,[i for n,i in idx.items() if n.startswith(('hand','fing','thumb'))]].sum(1,keepdims=True); n=normals(X,full); return X+n/np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-6)*k*np.where(np.isin(np.argmax(W,1),[idx[i+s] for i in('fingA','fingB','thumbA','thumbB') for s in 'LR'])[:,None],.055,.085)
hd=(C[tv].mean(1)[:,1]>4.8)&(np.abs(C[tv].mean(1)[:,0])<2.2)
emit('head',P,tv[hd],tu[hd],uvto('skin',SUV),W,MORPH,full); emit('hands',gloved(P) if 'gloves' in c else P,tv[~hd],tu[~hd],uvto('skin',SUV),W,None,full)
eyeC=bone(C,'eye.L')[0]; eyeP=bone(P,'eye.L')[0]; lips=[bone(C,'oris05')[1],bone(C,'oris01')[1]]; mouthY=(lips[0][1]+lips[1][1])/2
# eyes: the front of each ball, unrolled from the direction it looks in
p=Proxy('eyes/high-poly/high-poly'); q=p.fit(P); a,b=tris(p.fv,p.fu); ew=np.zeros((len(q),len(bones))); left=q[:,0]>0; ew[left,idx['eyeL']]=1; ew[~left,idx['eyeR']]=1; euv=np.zeros((len(q),2)); ang=np.zeros(len(q)); er=0
ball={}
for s,l in(('L',left),('R',~left)):
    A_=np.c_[2*q[l],np.ones(l.sum())]; ball[s]=np.linalg.lstsq(A_,(q[l]**2).sum(1),rcond=None)[0][:3]; d=q[l]-ball[s]; r_=np.linalg.norm(d,axis=1); er=np.median(r_); an=np.arctan2(np.hypot(d[:,0],d[:,1]),d[:,2]); t=np.arctan2(d[:,1],d[:,0]); ang[l]=an; k=np.minimum(an/1.12,1)*.5; euv[l]=np.stack([.5+k*np.cos(t),.5+k*np.sin(t)],1)
from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
part=connected_components(coo_matrix((np.ones(len(a)*2),(np.r_[a[:,0],a[:,1]],np.r_[a[:,1],a[:,2]])),(len(q),)*2),False)[1]; far_=[q[part==i][:,2].max() for i in range(part.max()+1)]; side_=[q[part==i][:,0].mean()>0 for i in range(part.max()+1)]; shell=np.isin(part,[max((i for i in range(len(far_)) if side_[i]==s),key=lambda i:far_[i]) for s in(True,False)]); k=(ang[a]<1.45).all(1)&shell[a].all(1); emit('eyes',q,a[k],a[k],uvto('eyes',euv),ew)
im=np.asarray(Image.open(D+'eyes/materials/%s_eye.png'%c['eye']).convert('RGB').resize((1024,1024),Image.LANCZOS)).astype(np.float32); cxe,cye=int(.7075*1024),int(.295*1024); R=int(.285*1024); e=im[cye-R:cye+R,cxe-R:cxe+R]; yy,xx=np.mgrid[-1:1:e.shape[0]*1j,-1:1:e.shape[1]*1j]; rr=np.hypot(xx,yy)
if 'eyetint' in c: e=np.where((rr<.44)[...,None],e*np.array(c['eyetint']),e)
iris=(rr<.44)[...,None]; bright=c.get('bright',0); g_=e.mean(-1,keepdims=True); e=np.where(iris,(g_+(e-g_)*(.42 if 'blue' in c['eye'] or c['eye']=='green' else .9))*.74,e); e=e*np.where(rr<.42,1.0+1.1*bright*(rr>.17)*st(.44,.2,rr)*st(-.35,.35,yy),.88+.42*bright)[...,None]*(1-(.55-.25*bright)*st(-.1,-.62,yy))[...,None]*(1-.35*st(.45,1,np.abs(xx)))[...,None]; hl=np.exp(-(((xx+.13)/.055)**2+((yy+.13)/.055)**2)**2); e=e*(1-hl[...,None]*.9)+255*.9*hl[...,None]; put('eyes',e,rough=.1)
fitted('teeth','teeth/teeth_base/teeth_base','teeth',w='head',keep=lambda q,a,p:q[a].mean(1)[:,2]>q[:,2].max()-.36,squash=(lambda q:q-np.array([0,c['teeth'],.02])) if 'teeth' in c else None)
t=src('teeth/materials/teeth.png'); g1=t.mean(-1,keepdims=True); tooth=st(60,20,t[...,:1]-t[...,1:2]); t=t*(1-tooth)+tooth*(g1*.5+80)*np.array([1,.94,.82])*(1-.12*c['old'])
if 'teeth' in c: k_=st(.2,.5,blur(tooth[...,0].astype(np.float32),2.2))[...,None]; t=t*(1-k_)+k_*np.array([214,206,190])*(.86+.14*np.clip(g1/160,0,1))  # Whole and clean, without dark gaps.
put('teeth',t*.9,rough=.3)
def lash(q,a,p):
    cc=np.arange(len(q))
    while True:
        n=cc.copy(); m=cc[a].min(1); [np.minimum.at(n,a[:,j],m) for j in range(3)]
        if (n==cc).all(): break
        cc=n
    return np.array([q[cc==cc[t[0]]][:,1].mean()>eyeP[1]-.02 for t in a])
ln_=c.get('lashes','eyelashes01'); fitted('lashes','eyelashes/%s/%s'%(ln_,ln_),'lashes',w='head',keep=lash)
i=np.asarray(Image.open(D+'eyelashes/%s/%s.png'%(ln_,ln_)).convert('RGBA')).astype(np.float32); put('lashes',np.zeros(i.shape[:2]+(3,),np.float32)+np.array([44,30,24] if c['eye']!='lightblue' else [90,70,56]),np.clip(blur(i[...,3]/255,2)*c.get('lash',1.7 if fem else 1.15),0,1),rough=.8)
fitted('shoes','clothes/%s/%s'%((c['shoes'][0],)*2),'shoes',morph=False); t=src('clothes/%s/%s_diffuse.png'%((c['shoes'][0],)*2)); sock=(t.mean(-1,keepdims=True)>110)&(np.ptp(t,axis=-1)[...,None]<30); put('shoes',np.where(sock&(c['shoes'][0]!='shoes06'),t*.36,t*np.array(c['shoes'][1])),rough=.55)
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'wear.py')).read())
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'face.py')).read())
if 'gloves' in c:  # Leather or knit over the hands: their creases stay, their colour goes.
    y0,y1,x0,x1=575,829,1,576; g_=lum(atlas[y0:y1,x0:x1,:3]); g_=.82+1.1*(g_/np.maximum(blur(g_,9),1)-1); atlas[y0:y1,x0:x1,:3]=np.array(c['gloves'],np.float32)*(g_.clip(.6,1.25)*(1+.05*blur(rng.normal(size=g_.shape).astype(np.float32),1.2)*4))[...,None]; nrm[y0//2:y1//2,x0//2:x1//2,2]=205
Image.fromarray(np.clip(atlas,0,255).astype(np.uint8)).save(out+f'/{name}.png'); Image.fromarray(np.clip(nrm,0,255).astype(np.uint8)).save(out+f'/{name}N.png')
def palm(s):
    f=lambda n:joint(P,SK['bones'][n+'.'+s]['head']); w,k=f('wrist'),f('finger3-1'); F_=Gd(k-w); A_=Gd(f('finger2-1')-f('finger5-1')); N_=np.cross(A_,F_) if s=='R' else np.cross(F_,A_); return (N_/np.linalg.norm(N_)).round(4).tolist()
ears=[Gm(P[target('ears/'+s+'-ear-scale-incr').any(1).nonzero()[0]].mean(0)).round(4).tolist() for s in 'lr']
pickle.dump(dict(name=name,rig=rig,morphs=list(MORPH),pieces=pieces,ears=ears,palm=dict(L=palm('L'),R=palm('R')),eye=Gm(eyeP).round(4).tolist(),tall=float(Gm(P[bodyf.nonzero()[0].clip(0,1)] if 0 else P[FV[bodyf]].reshape(-1,3))[:,1].max())),open(out+f'/{name}.pkl','wb')); print(name,'height',round(float(Gm(P[FV[bodyf]].reshape(-1,3))[:,1].max()),3))
