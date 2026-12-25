# Part of bake.py: skin, brows, stubble, moustache and beard. Runs in its namespace.
def sample(im,x,y):
    x=np.clip(x,0,im.shape[1]-1.01);y=np.clip(y,0,im.shape[0]-1.01);i=x.astype(int);j=y.astype(int);a=(x-i)[...,None];b=(y-j)[...,None]
    return im[j,i]*(1-a)*(1-b)+im[j,i+1]*a*(1-b)+im[j+1,i]*(1-a)*b+im[j+1,i+1]*a*b
sk=sum(src('skins/textures/%s.png'%n)*w for n,w in c['skin']); Y,X=np.mgrid[0:SH,0:SW].astype(np.float32)
col=np.zeros((SH,SW,3),np.float32)+sk[60:300,500:1000].mean((0,1)); h=Y<1144; col[h]=sample(sk,B.unwarp(1-np.clip((Y[h]-4)/1132,0,1),*B.kx),B.unwarp(np.clip((X[h]-4)/2040,0,1),*B.ky))
def box(x0,y0,x1,y1,sx0,sy0,sx1,sy1): k=(X>=x0)&(X<x1)&(Y>=y0)&(Y<y1); col[k]=sample(sk,sx0+(X[k]-x0)/(x1-x0)*(sx1-sx0),sy0+(Y[k]-y0)/(y1-y0)*(sy1-sy0))
a=B.hands; fx=(a[2]-a[0])/(bx[2]-bx[0]); box(0,1144,1156,1664,a[0]-4*fx,a[1]-4*fx,a[0]+1152*fx,a[1]+516*fx); box(1160,1148,2044,1448,*B.neck[:2],*B.neck[2:]); box(1160,1462,1340,1642,0,0,2048,2048)
so=np.zeros((len(SUV),3)); so[tu.ravel()]=C[tv.ravel()]; at,mask=raster(SUV,tu,so,SW//2,SH//2); up=lambda a:np.asarray(Image.fromarray(a.astype(np.float32),'F').resize((SW,SH),Image.BILINEAR)); x,y,zz=[up(at[...,i]) for i in range(3)]; ax=np.abs(x); head=(Y<1144)&(y>6.6)
g=lambda px_,py,sx,sy:np.exp(-((ax-px_)/sx)**2-((y-py)/sy)**2)*(zz>.6); lm=col.mean(-1); red=col[...,0]-col[...,1]; dark=lm[head&(zz>1)].mean()<120
lip=st(8,22,(red-blur(red,60)))*np.exp(-(ax/.34)**4-((y-mouthY)/.17)**4)*(zz>1.2)*head if not dark else np.exp(-(ax/.30)**6-((y-mouthY)/.10)**6)*(zz>1.2)*head; lip=blur(lip,3)
if 'lipstick' in c:  # Where the shape itself has lips.
    lv_=sum(np.linalg.norm(target('mouth/mouth-%slip-volume-incr'%k),axis=1)/np.linalg.norm(target('mouth/mouth-%slip-volume-incr'%k),axis=1).max() for k in('upper','lower')); la_=np.zeros((len(SUV),1)); la_[tu.ravel(),0]=lv_[tv.ravel()]; lip=blur(np.maximum(st(.07,.36,up(raster(SUV,tu,la_,SW//2,SH//2)[0][...,0])),np.exp(-(ax/.27)**6-((y-mouthY)/.03)**4))*head*(zz>1),3.5)
# Work outdoors: warmer nose, cheeks and ears.
fairness=0 if dark else 1; warm=(g(.42,7.86,.22,.18)*.55+g(0,7.72,.17,.14)*.6+g(0,8.5,.5,.12)*.15)*head*(c.get('blush',.75 if not fem else .45)); warm+=((ax>.68)&(zz<1)&(zz>.1)&(y>7.55)&(y<8.4)&head)*.25
col=col*np.array(c['tint']); col*=1-warm[...,None]*(np.array([.02,.17,.17]) if fairness else np.array([.0,.08,.09]))
# Evenness: the source photos carry their own light on one side; take the broad part out.
if 'even' in c: lo_=np.stack([blur(col[...,i_]*head,70)/(blur(head.astype(np.float32),70)+1e-3) for i_ in range(3)],-1); gl_=np.array([c['glow']],np.float32); k_=(c['even']*blur((head&(zz>.2)).astype(np.float32),10))[...,None]; md_=np.stack([blur(col[...,i_]*head,22)/(blur(head.astype(np.float32),22)+1e-3) for i_ in range(3)],-1); col=col*(1-k_)+k_*(col/np.maximum(md_,30)*(md_*.12+.88*gl_)); wb_=(g(.46,7.82,.27,.22)*.5+g(0,7.74,.13,.10)*.12)*head; col*=1-blur(wb_,8)[...,None]*np.array([.0,.12,.09]); k2_=1-blur((head&(zz>.2)).astype(np.float32),10)[...,None]; col=col*(1-k2_*c['even']*.8)+k2_*c['even']*.8*(col/np.maximum(np.stack([blur(col[...,i_],30) for i_ in range(3)],-1),30)*gl_*.97)
nz=lambda r,k:blur(rng.normal(size=(SH,SW)).astype(np.float32),r)*k; n2,n3=nz(1.1,3.2),nz(7,16); col*=(1+.016*n2+.012*n3)[...,None]
fk=c.get('freckles',.35+.5*c['old'])*fairness; sp=np.zeros((SH,SW),np.float32); ys,xs=np.nonzero(head&(zz>.7)&(y>7.5)&(y<8.95))
for i in rng.choice(len(ys),int(260*fk)): r_=rng.uniform(1.5,4.4); yy_,xx_=ys[i],xs[i]; k=np.s_[max(0,yy_-12):yy_+13,max(0,xx_-12):xx_+13]; sp[k]=np.maximum(sp[k],np.exp(-((Y[k]-yy_)**2+(X[k]-xx_)**2)/r_**2)*rng.uniform(.08,.28))
col*=1-sp[...,None]*np.array([.6,1,1.2])
# Beard shadow and single hairs, thin on the cheeks, clear of the lips.
bt=np.where(ax<.33,7.66,7.66)+st(.33,.75,ax)*.25; bd=st(.1,-.09,y-bt)*st(.05,.45,zz)*st(6.75,7.05,y)*head; bd*=1-st(.24,.33,ax)*st(7.3,7.5,y)*st(.62,.5,ax)*.75; bd*=1-st(.70,.77,ax)*st(7.3,7.5,y)*('stubble' in c); nl=1-np.clip(lip*1.6,0,1); bd*=nl
tache=np.exp(-((y-(mouthY+.17))/.075)**4-(ax/.36)**4)*(zz>1.3)*head*nl; chin=np.exp(-((y-(mouthY-.3))/.17)**4-(ax/.27)**4)*(zz>1)*head*nl; bd=np.clip(np.maximum(bd*.8,np.maximum(tache,chin)),0,1)
tuv,tvv=tu.ravel(),tv.ravel(); vy=(1-SUV[:,1])*SH; uvh=vy<1144; isN=(~uvh)&(vy<1455)&(SUV[:,0]*SW>1155); seam=np.intersect1d(tvv[uvh[tuv]],tvv[isN[tuv]]); ds=cKDTree(C[seam]).query(np.stack([x[::4,::4],y[::4,::4],zz[::4,::4]],-1).reshape(-1,3),workers=2)[0].reshape(x[::4,::4].shape); ds=np.asarray(Image.fromarray(ds.astype(np.float32),'F').resize((SW,SH),Image.BILINEAR)); bd*=st(.02,.55,ds)
hc_=np.array(c.get('stubble',c.get('tache',tuple(np.array(c['hair'][1])*.55))),np.float32)
if c['beard']>.02:
    im=Image.new('L',(SW,SH),0); dr=ImageDraw.Draw(im); ys,xs=np.nonzero(bd>.08); pick=rng.choice(len(ys),min(len(ys),int(30000*min(1,c['beard']*1.4))),replace=False)
    for i in pick:
        if rng.random()>bd[ys[i],xs[i]]: continue
        L=rng.uniform(2.5,6); an=rng.normal(0,.5); dr.line([xs[i],ys[i],xs[i]+L*np.cos(an),ys[i]+L*np.sin(an)],fill=int(rng.uniform(90,220)),width=1)
    hr=np.clip(blur(np.asarray(im).astype(np.float32)/255,.55)*1.25,0,1); s=min(1,c['beard']*1.5); tone=np.array([.27,.23,.17]) if hc_.mean()<130 else np.array([.10,.09,.05]); tone=np.array([.50,.44,.36]) if 'stubble' in c else tone; col=col*(1-bd[...,None]*tone*s*(1 if fairness else .8)); col=col*(1-hr[...,None]*.7)+hr[...,None]*.7*hc_*.9
    if 'stubble' in c:  # Days old and mostly white: pale bristles over the dark ones.
        im=Image.new('L',(SW,SH),0); dr=ImageDraw.Draw(im)
        for i in rng.choice(len(ys),min(len(ys),26000),replace=False):
            if rng.random()<bd[ys[i],xs[i]]: L=rng.uniform(4,9); an=rng.normal(-1.57,.6); dr.line([xs[i],ys[i],xs[i]+L*np.cos(an),ys[i]+L*np.sin(an)],fill=int(rng.uniform(120,255)),width=1)
        hr=np.clip(blur(np.asarray(im).astype(np.float32)/255,.6)*1.3,0,1)[...,None]*.75; col=col*(1-hr)+hr*np.array(c['tache'],np.float32)*1.15
if c['beard']<=.02 and not fem or fem: pass
lipc=np.array([172,98,84]) if not fem else np.array({'dot':(178,72,84),'marlene':(164,94,86),'roz':(158,84,72)}.get(who,c.get('lips',(120,62,56)))); lk=.4 if not fem else .55; lk=.35 if dark else c.get('lipstick',lk); col=col*(1-lip[...,None]*lk)+lipc*(lm/max(1,lm[lip>.3].mean() if (lip>.3).any() else 150))[...,None]*lip[...,None]*lk
# ---- brows: the hair cards laid onto the skin, so that they move with it
bp=Proxy('eyebrows/%s/%s'%((c['brow'][0],)*2)); bq=bp.fit(C); ba,bb=tris(bp.fv,bp.fu); bim=[f for f in os.listdir(D+'eyebrows/'+c['brow'][0]) if f.endswith('.png')][0]; bi=np.asarray(Image.open(D+'eyebrows/%s/%s'%(c['brow'][0],bim)).convert('RGBA').resize((512,512),Image.BOX)).astype(np.float32)[...,3]/255
bA=np.zeros((len(bp.uv),3)); bA[bb.ravel()]=bq[ba.ravel()]; bpos,bm=raster(bp.uv,bb,bA,512,512,pad=1); flat=np.array([1,1,.22]); tr=cKDTree(bpos[bm]*flat); k=head&(zz>.5)&(np.abs(y-(eyeC[1]+.28))<.45)&(ax<1.0); dd,ii=tr.query(np.stack([x[k],y[k],zz[k]],1)*flat,k=3,workers=2); wt=1/(dd+.002); al=(bi[bm][ii]*wt).sum(1)/wt.sum(1)*st(.10,.05,dd[:,0]); brow=np.zeros((SH,SW),np.float32); brow[k]=al; 
if 'arch' in c:  # Drawn here hair by hair: straight at first, a soft arch, then thin.
    t_=(ax-(eyeC[0]-.19))/.42; mid_=eyeC[1]+c['arch']+.075*np.sin(np.pi*np.clip(t_,0,1)**1.25*.86); half=.040*np.clip(1-t_,0,1)**.55*(.72+.28*st(0,.2,t_))+.004; hairs=.72+.28*np.sin((ax*95-(y-mid_)*150*(1-t_*1.3))+3*n2); brow=blur((st(1.15,.55,np.abs(y-mid_)/half)*st(-.03,.10,t_)*st(1.02,.88,t_)*hairs*head*(zz>.5)).astype(np.float32),.9)
brow=np.clip(brow*1.25*c['brow'][2],0,1)[...,None]*.92; col=col*(1-brow)+np.array(c['brow'][1])*(1+.1*n2)[...,None]*brow
# Scalp under the hair takes the hair's colour, so that no skin shines through.
if not (wear&{'cap'} and False):
    # Only well inside the hairline: the hair itself draws the edge.
    hp_=Proxy('hair/%s/%s'%((c['hair'][0],)*2)); hq=hp_.fit(C); ht=cKDTree(hq); k=(Y<1144)&(y>(7.2 if 'loose' not in c else 7.8))&((zz<1.0)|(y>8.75)); dd=np.full((SH,SW),9.,np.float32); sub=np.zeros_like(k); sub[::3,::3]=True; q_=k&sub; dd[q_]=ht.query(np.stack([x[q_],y[q_],zz[q_]],1),workers=2)[0]; dl=dd[::3,::3]; dl=np.asarray(Image.fromarray(dl,'F').resize((SW,SH),Image.BILINEAR)); s=blur(st(.42,.16,dl)*k*np.maximum(st(8.55,8.95,y),st(.55,.05,zz))*(1-((ax>.70)&(y<8.35)&(zz>-.1))),7)[...,None]*.85; col=col*(1-s)+np.array(c['hair'][1])*.42*s
if 'smooth' in c: clear_=(1-np.clip(lip*1.5,0,1))*(1-np.clip(g(eyeC[0],eyeC[1],.30,.17)*1.6,0,1))*(1-np.clip(np.exp(-(ax/.20)**4-((y-7.88)/.10)**4)*1.2,0,1)); k_=blur((np.maximum(st(ey_:=eyeC[1]+.30,ey_+.12,y),.8*clear_)*(1-brow[...,0])*head*(zz>.4)).astype(np.float32),3)*c['smooth']; w_=blur((head&(zz>.3)&(y<9.1)).astype(np.float32),14)+1e-3; low=np.stack([blur((col[...,i_]*(head&(zz>.3)&(y<9.1))).astype(np.float32),14)/w_ for i_ in range(3)],-1); col=col*(1-k_[...,None])+low*k_[...,None]  # Young skin.
lv=blur(col.mean(-1),.8); hgt=np.clip(lv-blur(lv,5),-14,14)*.03*(1-bd*.5*(c['beard']>.1))*(1-brow[...,0])+n2*(.14*head+.1)
def crease(pts,w,depth):
    global hgt,col
    pts=np.array(pts,float); s=np.linspace(0,1,40); q_=np.stack([np.interp(s,np.linspace(0,1,len(pts)),pts[:,i]) for i in range(2)],1); k=head&(zz>.55)&(ax<pts[:,0].max()+.1)&(ax>pts[:,0].min()-.1)&(np.abs(y-pts[:,1].mean())<np.ptp(pts[:,1])/2+.1); X2=np.stack([ax[k],y[k]],1); dd,ii=cKDTree(q_).query(X2,workers=2); v=np.exp(-(dd/w)**2)*np.sin(np.pi*(.06+.88*ii/39)); hgt[k]-=v*depth; col[k]*=1-v[:,None]*depth*.04*np.array([.8,1.1,1.2])
o_=c['old']; ex,ey=eyeC[0]+.2,eyeC[1]
if o_>.25:
    for a0,b0 in((.02,.10),(.0,.02),(-.03,-.07)): crease([(ex+.06,ey+a0),(ex+.15,ey+(a0+b0)/2),(ex+.25,ey+b0-.02)],.0075,3.2*o_)
    for i,yy_ in enumerate((8.47,8.58,8.69)): crease([(0,yy_),(.2,yy_+.012),(.42,yy_+.035-.01*i)],.011,(2.8-.3*i)*o_)
    crease([(eyeC[0]-.1,ey-.17),(eyeC[0]+.02,ey-.21),(eyeC[0]+.15,ey-.17)],.012,1.8*o_)
if 'smudge' in c: v=np.clip(nz(16,34)-.4,0,1)*np.exp(-((x-.5)/.2)**2-((y-7.85)/.14)**2)*head*(zz>.7); col*=1-v[...,None]*.62; v=np.clip(nz(26,52)-.2,0,1)*(Y>1144)*(X<1156); col*=1-v[...,None]*.22
if fem and who!='lou': v=blur((g(eyeC[0]+.02,ey+.055,.15,.035)*head).astype(np.float32),2); col*=1-v[...,None]*c.get('liner',.28)
if 'tee' in c:  # An undershirt in the open collar, white once.
    lineY=c['tee'][1]+.30*np.clip(ax-.15,0,2); k=blur(((y<lineY)&(ax<1.9)&(y>2.5)&~((Y<1144)&(y>6.4))).astype(np.float32),.8); rib=np.exp(-((y-lineY+.11)/.02)**2); col=col*(1-k[...,None])+np.array(c['tee'][0])*(1+.012*n3-.22*rib)[...,None]*k[...,None]; hgt=hgt*(1-k)-2.2*rib*k
ny,nxx=np.gradient(hgt); ln=np.sqrt((nxx*2)**2+(ny*2)**2+1); nmap=np.stack([128-nxx*2/ln*127,128-ny*2/ln*127],-1); rgh=np.clip(.60-.10*np.clip(g(0,7.85,.16,.3)+g(0,8.55,.4,.16),0,1)*head-.16*lip+.1*bd*(c['beard']>.1)-.02*n3+.15*brow[...,0],.3,.95); mo=(X>=1155)&(Y>=1456)&(X<1345)&(Y<1648); col[mo]*=np.array([.42,.36,.36])
put('skin',col,rough=rgh,normal=nmap)
# ---- hair with some depth on the face: the skin under it, cut out, raised and drawn as strands
if wear&{'tache','fullbeard'}:
    full_='fullbeard' in wear; fh=bodyf&(C[FV].mean(1)[:,1]>6.5)&(C[FV].mean(1)[:,1]<8.1)&(C[FV].mean(1)[:,2]>.0)&(np.abs(C[FV].mean(1)[:,0])<.95); bt_,_=tris(FV[fh],FU[fh]); Pn=normals(P,full); Cn=normals(C,full); ids,inv=np.unique(bt_,return_inverse=True); T=inv.reshape(-1,3); V=dict(P=P[ids],C=C[ids],N=Pn[ids],W=W[ids],**{'m_'+k:d[ids] for k,d in MORPH.items()},Cn=Cn[ids])
    def thick(p_):
        X_,Y_,Z_=np.abs(p_[:,0]),p_[:,1],p_[:,2]; droop=mouthY+.055-.30*st(.20,.40,X_); top__=mouthY+.23-.26*st(.12,.44,X_)
        big_=c.get('bigtache',1)
        if big_>1: droop=mouthY+.03-.15*st(.10,.34,X_); top__=mouthY+.25-.20*st(.14,.46,X_)  # A walrus: over the lip, and past the corners of the mouth.
        t_=st(0,.06,Y_-droop)*st(0,.07,top__-Y_)*st(.45*big_**.4,.36*big_**.4,X_)*(Z_>1.05)*st(1.69,1.62,Z_)*(.115*big_ if not full_ else .075)
        if full_:
            line=7.62+st(.33,.75,X_)*.48; b_=st(0,.26,line-Y_)*st(.34,.74,Z_)*st(6.78,7.02,Y_)*.095*(1-st(.60,.68,X_)*st(7.42,7.56,Y_)); b_*=1-np.exp(-(X_/.27)**6-((Y_-mouthY+.01)/.125)**6); b_*=1-st(mouthY-.02,mouthY+.1,Y_)*st(.40,.34,X_); t_=np.maximum(t_*.85,b_)
        return t_
    keep=thick(V['C'])[T].max(1)>0; near=np.isin(T,np.unique(T[keep])).any(1); T=T[near]
    for _ in range(2):
        E_=np.sort(np.concatenate([T[:,[0,1]],T[:,[1,2]],T[:,[2,0]]]),1); ue,iv=np.unique(E_,axis=0,return_inverse=True); iv=iv.ravel()+len(V['P']); V={k:np.concatenate([v,(v[ue[:,0]]+v[ue[:,1]])/2]) for k,v in V.items()}; m=len(T); e0,e1,e2=iv[:m],iv[m:2*m],iv[2*m:]; T=np.concatenate([np.stack([T[:,0],e0,e2],1),np.stack([e0,T[:,1],e1],1),np.stack([e2,e1,T[:,2]],1),np.stack([e0,e1,e2],1)])
    th=thick(V['C']); T=T[th[T].max(1)>.004]; ids,inv=np.unique(T,return_inverse=True); T=inv.reshape(-1,3); V={k:v[ids] for k,v in V.items()}; th=th[ids]; n_=V['N']/np.linalg.norm(V['N'],axis=1,keepdims=True); pos=V['P']+n_*(th+.006)[:,None]
    if c.get('bigtache'):  # Hair bridges the folds at the corners of the mouth.
        e_=np.unique(np.sort(np.concatenate([T[:,[0,1]],T[:,[1,2]],T[:,[2,0]]]),1),axis=0); cnt=np.bincount(e_.ravel(),minlength=len(pos))[:,None]
        for _ in range(14): m_=np.zeros_like(pos); np.add.at(m_,e_[:,0],pos[e_[:,1]]); np.add.at(m_,e_[:,1],pos[e_[:,0]]); pos=pos+(m_/np.maximum(cnt,1)-pos)*.55*np.clip(th/.03,0,1)[:,None]
    ang_=np.arctan2(V['C'][:,0],np.maximum(V['C'][:,2]-.15,.05)); hy=V['C'][:,1]; y0_,y1_=(6.75,8.12) if full_ else (mouthY-.34,mouthY+.36); wd=1.45 if full_ else .40; ruv=np.stack([.5+.5*ang_/wd,(hy-y0_)/(y1_-y0_)],1); ruv=np.clip(ruv,0.004,.996)
    emit('beard',pos,T,T,uvto('beard',ruv),V['W'],{k:V['m_'+k] for k in MORPH})
    n_b=512; im=Image.new('L',(n_b,n_b),70); ia=Image.new('L',(n_b,n_b),0); dr,da=ImageDraw.Draw(im),ImageDraw.Draw(ia); ths=np.zeros((n_b,n_b),np.float32); th2,_=raster(ruv,T,th[:,None],n_b,n_b,pad=0); th2=th2[...,0]; lim=np.clip(th2/.045,0,1)
    for _ in range(16000 if full_ else 9000):
        px_,py_=rng.integers(0,n_b,2); 
        if rng.random()>lim[py_,px_]**.7: continue
        s=np.sign(px_-n_b/2); L=rng.uniform(16,40)*(1 if not full_ else .7); an=(s*rng.uniform(.25,.75) if not full_ else s*.18+rng.normal(0,.2)); pts=[(px_+np.sin(an*(1+.3*j))*L*j/4,py_+np.cos(an)*L*j/4) for j in range(5)]; dr.line(pts,fill=int(rng.uniform(70,255)),width=1); da.line(pts,fill=255,width=2)
    sh=np.asarray(im).astype(np.float32)/255; al=np.clip(np.maximum(blur(np.asarray(ia).astype(np.float32)/255,.7)*st(.05,.5,lim),st(.45,.85,lim)),0,1); put('beard',np.array(c['tache'],np.float32)*(.45+.75*sh)[...,None],al,rough=.7)
