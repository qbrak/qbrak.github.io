"""Bakes the driver: geometry, reduced rig, face shapes and textures. Usage: python3 bake.py outdir"""
import sys, json, os
from PIL import Image, ImageFilter
from person import *
out=sys.argv[1]; os.makedirs(out,exist_ok=True); rng=np.random.default_rng(7)
img=lambda p:Image.open(D+p)
P=shape()
# Rig: 163 bones down to those that move here. Every face bone goes to the head; the face moves with shapes instead.
F=[f'finger{i}-{j}' for i in range(1,6) for j in range(1,4)]
bones=[('hips',None,'spine05'),('spine','hips','spine03'),('chest','spine','spine02'),('neck','chest','neck01'),('head','neck','head'),('eyeL','head','eye.L'),('eyeR','head','eye.R')]
rename={'root':'hips','spine05':'hips','spine04':'spine','spine03':'spine','spine02':'chest','spine01':'chest','neck01':'neck','neck02':'neck','neck03':'neck','eye.L':'eyeL','eye.R':'eyeR'}
for s in 'LR':
    rename.update({f'pelvis.{s}':'hips',f'breast.{s}':'chest',f'clavicle.{s}':f'clav{s}',f'shoulder01.{s}':f'clav{s}',f'upperarm01.{s}':f'armA{s}',f'upperarm02.{s}':f'armB{s}',f'lowerarm01.{s}':f'foreA{s}',f'lowerarm02.{s}':f'foreB{s}',f'wrist.{s}':f'hand{s}',f'upperleg01.{s}':f'thighA{s}',f'upperleg02.{s}':f'thighB{s}',f'lowerleg01.{s}':f'shin{s}',f'lowerleg02.{s}':f'shin{s}',f'foot.{s}':f'foot{s}'})
    bones+=[(f'clav{s}','chest',f'clavicle.{s}'),(f'armA{s}',f'clav{s}',f'upperarm01.{s}'),(f'armB{s}',f'armA{s}',f'upperarm02.{s}'),(f'foreA{s}',f'armA{s}',f'lowerarm01.{s}'),(f'foreB{s}',f'foreA{s}',f'lowerarm02.{s}'),(f'hand{s}',f'foreA{s}',f'wrist.{s}')]
    for i in range(1,5): rename[f'metacarpal{i}.{s}']=f'hand{s}'
    for f in F: rename[f'{f}.{s}']=f'f{f[6]}{f[8]}{s}'; bones.append((f'f{f[6]}{f[8]}{s}',f'hand{s}' if f[8]=='1' else f'f{f[6]}{int(f[8])-1}{s}',f'{f}.{s}'))
    bones+=[(f'thighA{s}','hips',f'upperleg01.{s}'),(f'thighB{s}',f'thighA{s}',f'upperleg02.{s}'),(f'shin{s}',f'thighA{s}',f'lowerleg01.{s}'),(f'foot{s}',f'shin{s}',f'foot.{s}')]
    for i in range(1,6):
        for j in range(1,4): rename[f'toe{i}-{j}.{s}']=f'foot{s}'
idx={b[0]:i for i,b in enumerate(bones)}; W=np.zeros((len(P),len(bones)))
for b,v in WEIGHTS.items(): W[v[:,0].astype(int),idx[rename.get(b,'head')]]+=v[:,1]
W/=np.maximum(W.sum(1,keepdims=True),1e-9)
# Game axes: x forward, y up, z right. Metres, with the hip joints' midpoint as origin.
hipc=(bone(P,'upperleg01.L')[0]+bone(P,'upperleg01.R')[0])/2; G=lambda p:(np.stack([p[...,2]-hipc[2],p[...,1]-hipc[1],-p[...,0]],-1)*.1); Gd=lambda d:np.stack([d[...,2],d[...,1],-d[...,0]],-1)*.1
rig=[dict(name=n,parent=idx[p] if p else -1,head=G(bone(P,m)[0]).round(5).tolist(),tail=G(bone(P,m)[1]).round(5).tolist()) for n,p,m in bones]
# Face shapes, mixed from the artist-made units.
u=lambda **k:sum(target(U+n.replace('_','-'))*w for n,w in k.items())
MORPH=dict(
 smile=u(mouth_corner_puller=1.0,mouth_upward_retraction=.22,mouth_retraction=.2,nose_left_elevation=.12,nose_right_elevation=.12)+.18*target('cheek/l-cheek-trans-up')+.18*target('cheek/r-cheek-trans-up')+.25*target('cheek/l-cheek-volume-incr')+.25*target('cheek/r-cheek-volume-incr'),
 part=u(mouth_part_later=.3,mouth_parling=.3,mouth_elevation=.8),
 jaw=u(mouth_open=.5),
 press=u(mouth_compression=.8,mouth_corner_puller=-.1),
 blinkL=u(eye_left_closure=1),blinkR=u(eye_right_closure=1),
 squint=u(eye_left_slit=.6,eye_right_slit=.6),
 wide=u(eye_left_opened_up=.6,eye_right_opened_up=.6),
 browUp=u(eyebrows_left_up=.6,eyebrows_right_up=.6,eyebrows_left_inner_up=.45,eyebrows_right_inner_up=.45),browDown=u(eyebrows_left_down=.8,eyebrows_right_down=.8))
MN=list(MORPH)
meshes={}
def emit(name,pos,tv,tu,uv,w,morphs=None,smooth=None):
    """pos/w/morphs per source vertex; one output vertex per vertex-uv pair, with normals kept smooth across uv seams."""
    v,t,T=weld(tv,tu); g=G(pos); n=normals(g,tv if smooth is None else smooth); W4=w[v]; o=np.argsort(-W4,1)[:,:4]; q=np.take_along_axis(W4,o,1); q/=q.sum(1,keepdims=True)
    q8=np.floor(q*255+.5).astype(int); q8[:,0]+=255-q8.sum(1)
    m=dict(P=g[v],N=n[v],U=uv[t],J=o.astype(np.uint8),W=q8.astype(np.uint8),I=T,M={},src=v)
    for k,d in (morphs or {}).items():
        dg=Gd(d); n2=normals(g+dg,tv if smooth is None else smooth); dn=n2-n; h=np.nonzero((np.abs(dg[v]).max(1)>2e-5)|(np.abs(dn[v]).max(1)>.012))[0]
        if len(h) and np.abs(dg).max()>1e-4: m['M'][k]=(h,dg[v][h],dn[v][h])
    meshes[name]=m; print(name,len(v),'verts',len(T),'tris',{k:len(x[0]) for k,x in m['M'].items()}); return m
# ---- skin: whatever the clothes and shoes leave showing
shirt=Proxy('clothes/male_casualsuit01/male_casualsuit01'); shoes=Proxy('clothes/shoes04/shoes04')
hide=np.zeros(len(P),bool); hide[shirt.delete]=hide[shoes.delete]=True
body=GROUP==0; f=body&~hide[FV].all(1); cy=P[FV].mean(1); cw=W[FV].mean(1); armish=cw[:,[idx[b] for b in idx if b.startswith(('hand','f1','f2','f3','f4','f5','foreB'))]].sum(1)
f&=((cy[:,1]>5.4)&(np.abs(cy[:,0])<1.5))|(armish>.5)
tv,tu=tris(FV[f],FU[f]); full,_=tris(FV[body],FU[body])
# Atlas: the head is turned on its side and the face is given most of the texels.
AW,AH=2048,1664
def warp(a,lo,hi,c0,c1,gain):
    x=np.linspace(lo,hi,2001); s=lambda t:1/(1+np.exp(-t/14)); dens=1+(gain-1)*s(x-c0)*s(c1-x); c=np.concatenate([[0],np.cumsum((dens[1:]+dens[:-1])/2)]); return np.interp(a,x,c/c[-1])
def unwarp(t,*k): x=np.linspace(k[0],k[1],2001); return np.interp(t,warp(x,*k),x)
kx,ky=(1290,2047,1690,2010,3.2),(360,1744,800,1270,3.2)
HX,HY,HW,HH=0,0,2048,1140; hands=(720,1650,1560,2030); neck=(330,40,1200,620)
uvpx=np.stack([UV[:,0]*2048,(1-UV[:,1])*2048],1); nu=np.zeros_like(uvpx); ishead=np.zeros(len(uvpx),bool)
hx=(uvpx[:,0]>1290)&(uvpx[:,1]>360)&(uvpx[:,1]<1744); isH=(uvpx[:,1]>=1645)&(uvpx[:,0]>715)&(uvpx[:,0]<1565)
nu[hx]=np.stack([HX+4+warp(uvpx[hx,1],*ky)*(HW-8),HY+4+(1-warp(uvpx[hx,0],*kx))*(HH-8)],1)
bx=(4,1148,1150,1148+508); nu[isH]=np.stack([bx[0]+(uvpx[isH,0]-hands[0])/(hands[2]-hands[0])*(bx[2]-bx[0]),bx[1]+(uvpx[isH,1]-hands[1])/(hands[3]-hands[1])*(bx[3]-bx[1])],1)
nx=~hx&~isH; cx=(1160,1148,2044,1148+300); nu[nx]=np.stack([cx[0]+(uvpx[nx,0]-neck[0])/(neck[2]-neck[0])*(cx[2]-cx[0]),cx[1]+(uvpx[nx,1]-neck[1])/(neck[3]-neck[1])*(cx[3]-cx[1])],1)
inn=nx&((uvpx[:,1]>620)|(uvpx[:,0]<330)|(uvpx[:,0]>1200)); nu[inn]=np.stack([1160+uvpx[inn,0]/2048*180,1462+uvpx[inn,1]/2048*180],1)
used=np.unique(tu); print('uv outside neck box',((uvpx[used][:,0]<neck[0])&nx[used]).sum(),((uvpx[used][:,1]>neck[3])&nx[used]).sum()); 
SUV=np.stack([nu[:,0]/AW,1-nu[:,1]/AH],1)
hd=P[tv].mean(1)[:,1]>5.0; hd&=np.abs(P[tv].mean(1)[:,0])<2.2
skin=emit('face',P,tv[hd],tu[hd],SUV,W,MORPH,full); emit('hands',P,tv[~hd],tu[~hd],SUV,W,None,full)
# ---- the pieces fitted onto the body
def piece(name,path,morph=True,w=None):
    p=Proxy(path); q=p.fit(P); a,b=tris(p.fv,p.fu); ms={k:p.fit(P+d)-q for k,d in MORPH.items()} if morph else None; ww=p.carry(W) if w is None else np.eye(len(bones))[np.full(len(q),idx[w])]; return p,q,a,b,np.maximum(ww,0),ms
def fitted(name,path,**k):
    p,q,a,b,w,ms=piece(name,path,**k); return emit(name,q,a,b,p.uv,w,ms)
p,q,a,b,w,ms=piece('eyes','eyes/high-poly/high-poly',morph=False); keep=~((p.uv[b][:,:,0]>.86)&(p.uv[b][:,:,1]<.14)).all(1); a,b=a[keep],b[keep]; w=np.zeros_like(w); w[q[:,0]>0,idx['eyeL']]=1; w[q[:,0]<=0,idx['eyeR']]=1; emit('eyes',q,a,b,p.uv,w)
p,q,a,b,w,ms=piece('teeth','teeth/teeth_base/teeth_base',w='head'); k=q[a].mean(1)[:,2]>q[:,2].max()-.42; emit('teeth',q,a[k],b[k],p.uv,w,ms); fitted('tongue','tongue/tongue01/tongue01',w='head')
fitted('brows','eyebrows/eyebrow001/eyebrow001',w='head'); p,q,a,b,w,ms=piece('lashes','eyelashes/eyelashes01/eyelashes01',w='head'); ye=bone(P,'eye.L')[0][1]; cc=np.zeros(len(q),int)-1
for i in range(len(q)):  # islands: keep the upper rows whole, drop the lower ones
    if cc[i]<0:
        todo=[i]
        while todo:
            j=todo.pop()
            if cc[j]<0: cc[j]=i; todo+=list(set(a[(a==j).any(1)].ravel()))
up={i:q[cc==i][:,1].mean() for i in set(cc)}; print('lash rows',{k:round(v-ye,3) for k,v in up.items()}); k=np.array([up[cc[t[0]]]>ye-.02 for t in a]); emit('lashes',q,a[k],b[k],p.uv,w,ms)

fitted('hair','hair/short02/short02',morph=False,w='head'); fitted('shoes','clothes/shoes04/shoes04',morph=False)
q=shirt.fit(P); a,b=tris(shirt.fv,shirt.fu); sw=np.maximum(shirt.carry(W),0); sw/=sw.sum(1,keepdims=True)
sy=q[a].mean(1)[:,1]; k=sy>-7.0; clothes=emit('clothes',q,a[k],b[k],shirt.uv,sw)
# ---- hi-vis vest: the shirt's torso, smoothed and pushed out, cut to a pattern by its texture
arm=sw[:,[i for n,i in idx.items() if n.startswith(('arm','fore','hand'))]].sum(1); c=q[a].mean(1); k=(c[:,1]>.95)&(arm[a].mean(1)<.8)&(c[:,1]<6.9)
par=np.arange(len(shirt.uv))
while True:
    m=par[b].min(1); new=par.copy(); [np.minimum.at(new,b[:,j],m) for j in range(3)]; new=new[new]
    if (new==par).all(): break
    par=new
k&=par[b[:,0]]!=0  # not the collar
vt=a[k]; ids,inv=np.unique(vt,return_inverse=True); vt=inv.reshape(-1,3); vp=q[ids].copy(); base=vp.copy(); vw=sw[ids]
E2=np.concatenate([vt[:,[0,1]],vt[:,[1,2]],vt[:,[2,0]]]); E2=np.unique(np.concatenate([E2,E2[:,::-1]]),axis=0); deg=np.bincount(E2[:,0],minlength=len(ids))[:,None]
def lap(x,n,l=.6):
    for _ in range(n): s=np.zeros_like(x); np.add.at(s,E2[:,0],x[E2[:,1]]); x=x+l*(s/deg-x)
    return x
n0=lap(normals(base,vt),12); n0/=np.linalg.norm(n0,axis=1,keepdims=True); vp=lap(vp,14)
gap=lap(np.maximum(0,((base-vp)*n0).sum(1,keepdims=True)),3)*1.25+.16; vp=vp+n0*gap
vw=lap(vw,6); th=np.arctan2(vp[:,0],vp[:,2]-.25); y0,y1=vp[:,1].min(),vp[:,1].max()
# Unfolded front and back, following the shoulders over the top so the pattern isn't squeezed there.
YR,ZR,RR=4.7,.15,1.35; fz=(vp[:,2]-ZR)[vt].mean(1)>0; X6=vp[vt].reshape(-1,3); sg=np.repeat(np.where(fz,1,-1),3); an=np.arctan2(X6[:,1]-YR,(X6[:,2]-ZR)*sg); vv=np.where(X6[:,1]>YR,YR+RR*an,X6[:,1]); lo,hi=1.0,YR+RR*2.0; xs=np.abs(X6[:,0]).max()+.02
VUV=np.stack([np.where(sg>0,.25,.75)+X6[:,0]/xs*.24,np.clip((vv-lo)/(hi-lo),0,1)],1); key=np.stack([vt.ravel(),sg],1); uq,ui=np.unique(key,axis=0,return_inverse=True); ui=ui.ravel(); first=np.zeros(len(uq),int); first[ui]=np.arange(len(ui)); vest=emit('vest',vp,vt,ui.reshape(-1,3),VUV[first],vw)
json.dump(dict(rig=rig,morphs=MN,ears=[G(P[target('ears/'+s+'-ear-scale-incr').any(1).nonzero()[0]].mean(0)).tolist() for s in 'lr'],eyes=[G(bone(P,'eye.'+s)[0]).tolist() for s in 'LR'],top=G(np.array([0,P[:,1].max(),0.])).tolist()),open(out+'/rig.json','w'))
import pickle; pickle.dump(dict(meshes=meshes,rig=rig,morphs=MN),open(out+'/geo.pkl','wb'))
np.savez(out+'/paint.npz',P=P,SUV=SUV,tv=tv,tu=tu,vp=vp,VUV=VUV[first],vestT=vest['I'],vsrc=vest['src'],cP=q,cU=shirt.uv,cv=a,cu=b,smile=MORPH['smile'])
