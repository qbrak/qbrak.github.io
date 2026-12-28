# Part of bake.py: clothes, cap, vest, glasses. Runs in its namespace.
cs='clothes/%s/%s'%((c['suit'],)*2); q=suit.fit(P); qc=suit.fit(C); a,b=tris(suit.fv,suit.fu); sw=np.maximum(suit.carry(W),0); sw/=sw.sum(1,keepdims=True)
def baggy(q,k):
    """Two sizes too large: wide sleeves and legs that hang in folds, and the shirt out of the trousers."""
    n=normals(q,a); n/=np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-6); cx_,cy_,cz_=qc.T; aw=sw[:,[i for m_,i in idx.items() if m_.startswith(('arm','fore','hand'))]].sum(1); s1=lambda a_,b_,v:np.clip((v-a_)/(b_-a_),0,1)**2*(3-2*np.clip((v-a_)/(b_-a_),0,1))
    al=np.abs(cx_)*.77-(cy_-4.6)*.64; low_=cy_<1.05; body_=.03+.42*s1(5.2,1.4,cy_); arm_=.06+.27*s1(1.6,3.4,al)*s1(6.6,5.6,al); leg_=.20+.24*s1(.6,-2.2,cy_)-.12*s1(-6.2,-7.4,cy_); leg_=leg_*(1-.6*s1(-.8,.5,cy_)); leg_=leg_*np.where(n[:,0]*cx_<0,1-.75*np.abs(n[:,0])*s1(-3.5,-.5,cy_),1)
    off=np.where(low_,leg_,body_*(1-aw)+arm_*aw); wav=lambda f,p_:np.sin(cy_*f+cx_*2.1*np.sign(cx_)+cz_*1.7+p_)
    fold=np.where(low_,.05*wav(3.1,0)+.10*wav(8.5,np.sin(cz_*2))*s1(-5.2,-6.9,cy_),(.055*np.sin(np.arctan2(cx_,cz_)*7+cy_*.8)*s1(4.6,1.6,cy_)+.03*wav(4,1))*(1-aw)+.06*np.sin(al*6.5+cz_*2)*aw*s1(1.8,2.8,al)*s1(6.5,5.9,al))
    q=q+n*((off+fold)*k)[:,None]; q[:,1]-=k*(.62+.10*np.sin(np.arctan2(cx_,cz_)*3))*s1(2.7,1.15,cy_)*(~low_)*(1-aw)+k*.10*aw*s1(2.2,3.6,al)*s1(6.6,5.4,al); return q
def parka(q):
    """A winter coat to the hips over the same shirt, stuffed, with sleeves gathered at the cuffs, and lined trousers."""
    n=normals(q,a); n/=np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-6); cx_,cy_,cz_=qc.T; aw=sw[:,[i for m_,i in idx.items() if m_.startswith(('arm','fore','hand'))]].sum(1); s1=lambda a_,b_,v:np.clip((v-a_)/(b_-a_),0,1)**2*(3-2*np.clip((v-a_)/(b_-a_),0,1))
    al=np.abs(cx_)*.77-(cy_-4.6)*.64; low_=cy_<1.05; body_=.16+.24*s1(5.4,3.6,cy_)+.06*s1(2.4,1.2,cy_); arm_=.20+.09*s1(1.4,2.6,al)-.17*s1(5.9,6.6,al); leg_=.10+.05*s1(.6,-2.2,cy_); leg_=leg_*np.where(n[:,0]*cx_<0,1-.75*np.abs(n[:,0])*s1(-3.5,-.5,cy_),1); leg_=leg_*(1-.9*s1(-.9,.3,cy_))
    puffs=np.abs(np.sin(np.where(aw>.5,al,cy_)*np.pi/c['quilt']))**.6*.11-.05 if 'quilt' in c else .035*np.sin(np.arctan2(cx_,cz_)*5+cy_*1.1)*(1-aw)+.045*np.sin(al*5.5+cz_*2)*aw*s1(1.6,2.8,al)*s1(6.5,5.9,al)
    q=q+n*np.where(low_,leg_,body_*(1-aw)+arm_*aw+puffs)[:,None]; q[:,1]-=.95*s1(2.6,1.15,cy_)*(~low_)*(1-aw)
    # An even hem: the row of corners where the shirt meets the trousers goes to one height, a little lower behind.
    lo3=low_[a]; mix_=lo3.any(1)&~lo3.all(1); hem=np.zeros(len(q),bool); hem[a[mix_].ravel()]=True; hem&=~low_; lvl=.10+.07*np.sin(np.arctan2(cx_,cz_)*2+1)-.10*(cz_<0); up=(~low_)&(aw<.4)&~hem; q[:,1]=np.where(hem,lvl,np.where(up,np.maximum(q[:,1],lvl+.10),q[:,1])); return q
if 'slim' in c:  # Cut closer to the body, but for the collar.
    bare_=(P[suit.ref]*suit.w[...,None]).sum(1); k_=(np.clip((qc[:,1]-.6)/.8,0,1)*(1-np.clip((qc[:,1]-5.35)/.35,0,1)*(np.abs(qc[:,0])<1.1)))[:,None]*c['slim']; q=q+(bare_-q)*k_; n=normals(q,a); q=q+n/np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-6)*.05*k_
if 'baggy' in c: q=baggy(q,c['baggy'])
if 'parka' in c: q=parka(q)
dense_=np.concatenate([q,q[a].mean(1)]+[(q[a[:,i]]+q[a[:,(i+1)%3]])/2 for i in range(3)]); armw_=sw[:,[i for n,i in idx.items() if n.startswith(('armB','fore','hand'))]].sum(1); armw_=np.concatenate([armw_,armw_[a].mean(1)]+[(armw_[a[:,i]]+armw_[a[:,(i+1)%3]])/2 for i in range(3)]); worn_=np.concatenate([q,q[a].mean(1)]); wornw=np.concatenate([sw,sw[a].mean(1)]); k=qc[a].mean(1)[:,1]>-7.6; emit('clothes',q,a[k],b[k],uvto('clothes',suit.uv),sw)
def places(uv,tu,tv,X,n):  # where each texel sits on the driver's body
    A=np.zeros((len(uv),3)); A[tu.ravel()]=X[tv.ravel()]; o,m=raster(uv,tu,A,n,n); return o,m
at,m=places(suit.uv,b,a,qc,640); arm=np.zeros((len(suit.uv),1)); arm[b.ravel(),0]=sw[a.ravel()][:,[i for n,i in idx.items() if n.startswith(('arm','fore','hand'))]].sum(1); arm=np.asarray(Image.fromarray(raster(suit.uv,b,arm,320,320)[0][...,0],'F').resize((640,640)))
big=lambda n:np.stack([np.asarray(Image.fromarray(np.asarray(i),'L').resize((640,640),Image.BOX)).astype(np.float32) for i in Image.open(D+n).convert('RGB').split()],-1)
t=big(cs+'_diffuse.png'); aof=D+cs+'_ao.png'; ao=np.asarray(Image.open(aof).convert('L').resize((640,640),Image.BOX)).astype(np.float32)/255 if os.path.exists(aof) else np.ones((640,640),np.float32)
nf=D+cs+'_normal.png'; N1=big(cs+'_normal.png') if os.path.exists(nf) else None
if N1 is not None: N1=128+(N1-128)*np.array([1,-1,1])  # green up in the source; the picture here runs downwards
l=lum(t); x,y,z=[at[...,i] for i in range(3)]; legs=(y<1.05)&(arm<.5); r=np.zeros((640,640),np.float32)+.9
def dye(region,col,soft=9,keep=.55,fold=.5):
    """New colour on the old folds: the broad shading and the weave stay, prints and fading go."""
    global t
    L=np.where(region,l,l[region].mean()); lo=blur(L,soft); base=lo[region].mean(); shade=1+fold*(np.clip(lo/base,.45,1.5)-1); fine=1+keep*np.clip((L-blur(L,2.2))/max(base,30),-.35,.35); t=np.where(region[...,None],np.array(col,np.float32)*(shade*fine)[...,None],t)
s_=c['suit']
if s_=='male_casualsuit05':
    # A jacket over a shirt: the shirt is the reddish part between the lapels.
    red=t[...,0]-t[...,1]; shirt=blur(((red>14)|((np.abs(x)<.38)&(z>.3)&(y>2)&(l<40))).astype(np.float32),5)>.16; shirt&=(y>1.0)&(arm<.4)&~((red>14)&(l>62)&(l<100)&(t[...,1]>t[...,2]*1.35)); jacket=~legs&~shirt; dye(jacket,c['top'],7,.9,.75); dye(shirt,c['under'],16,.10,.25)
    if who=='neil': r=np.where(jacket,.52,r)
elif s_=='male_casualsuit03':
    top=~legs; dye(top,c['top'],10,0,.55)
    if 'grime' in c: dye(legs,c['legs'],10,.35,.6)  # Before the dirt, which would lose its colour.
    # Buffalo plaid, woven in from the place on the body so that it hangs straight.
    al=np.where(arm>.5,np.abs(x)*.77-(y-4.6)*.64,y); ac=np.where(arm>.5,z*1.0,np.where(z>0,x,-x)); g=lambda v:(np.sin(v*np.pi/.46)>0).astype(np.float32); k=blur((g(al)+g(ac))/2,.7); t=np.where(top[...,None],t*(1-(.10 if 'plain' in c else .74)*k)[...,None],t)
    if 'grime' in c:  # Years of oil, coffee and lunch, worst down the front and on the knees and cuffs.
        n1=blur(rng.normal(size=(640,640)).astype(np.float32),26)*60; n2_=blur(rng.normal(size=(640,640)).astype(np.float32),6)*20; d_=np.clip(n1*.5+.35,0,1)*.38+np.clip(n2_-1.5,0,1)*.32*(z>0); t*=(1-min(1,c['grime'])*np.clip(d_,0,.7))[...,None]*np.array([.97,.95,.88]); r=np.clip(r-.12*d_,.3,1)
        if c['grime']>1:  # Not washed since spring: mud on the knees and the seat, black cuffs and hem, dinner down the front.
            nn=lambda r_,k_:blur(rng.normal(size=(640,640)).astype(np.float32),r_)*k_; patch=np.clip(.5+nn(9,14)+nn(3,3.5),0,1); al=np.abs(x)*.77-(y-4.6)*.64
            mud=np.maximum(np.exp(-((y+3.2)/.85)**2)*(z>-.1)*legs,np.maximum(st(-5.7,-7.3,y)*legs,.7*np.exp(-((y-.1)/.8)**2)*(z<0)*legs)); k_=(np.clip(mud*1.5+patch-1.05,0,1)*.62)[...,None]; t=t*(1-k_)+k_*np.array([122,102,76])*(l/l[legs].mean()).clip(.75,1.25)[...,None]
            k_=(np.clip(nn(12,22)-.55,0,1)*legs*.45)[...,None]; t=t*(1-k_)+k_*np.array([26,23,20])
            soot=np.maximum(st(4.7,6.0,al)*(arm>.5),st(2.0,1.1,y)*~legs*(arm<.5)*.8); t*=(1-.6*np.clip(soot*1.4+patch-.95,0,1))[...,None]
            wx,wy=nn(9,1.9),nn(9,1.9); ed=nn(3,1.3)
            for sx,sy,sr,dk in((.30,3.1,.40,.42),(-.45,2.4,.30,.34),(.05,4.35,.19,.4),(-.75,3.6,.17,.36),(.6,1.75,.34,.3),(-.2,1.9,.14,.4)):
                d2=np.hypot(x-sx+wx,(y-sy)*.7+wy)/sr+ed; k_=st(1.1,.7,d2)*(z>0)*(arm<.5)*~legs; t*=(1-(dk*k_+.16*np.exp(-((d2-.95)/.12)**2)*(z>0)*(arm<.5)*~legs)[...,None]*np.array([.85,1,1.15])); r=r-.15*k_
    if 'parka' in c:
        al=np.abs(x)*.77-(y-4.6)*.64; body_=(arm<.5)&~legs; line=lambda d,w_:np.exp(-(d/w_)**2); nn=lambda r_,k_:blur(rng.normal(size=(640,640)).astype(np.float32),r_)*k_; t=np.where(top[...,None],np.array(c['top'],np.float32)*(.93+.10*np.clip(l/np.maximum(blur(l,14),1),.6,1.4))[...,None]*(1+nn(1.2,.16)+nn(20,2.0))[...,None],t)
        front=body_&(z>.3); flap=line(np.abs(x-.10)-.16,.022)*front; zip_=line(x-.10,.03)*front; H=np.zeros((640,640),np.float32); seam=flap*.8
        if 'quilt' in c: v_=np.where(arm>.5,al,y); d_=np.abs((v_/c['quilt']+.5)%1-.5)*c['quilt']; seam=np.maximum(seam,line(d_,.035)*top); H=H+1.2*np.sqrt(np.clip(d_/(c['quilt']/2),0,1))+.35*nn(3,9)*line(d_,.14)
        else:
            for sx in(-1,1):  # A pocket with a flap on each side of the zip, and a yoke over the shoulders.
                u_,v_=x*sx-1.02,y-2.0; ins=(np.abs(u_)<.50)&(np.abs(v_)<.48)&front; ed=np.minimum(.48-np.abs(u_),.46-np.abs(v_)); seam=np.maximum(seam,line(ed,.025)*ins); seam=np.maximum(seam,line(v_-.20,.03)*ins*1.2); H=H+.6*ins*(v_>.20)+.35*ins
            seam=np.maximum(seam,line(y-(4.35+.12*np.abs(x)),.025)*body_*.7); seam=np.maximum(seam,line(al-6.05,.03)*(arm>.5))
        H=H+.5*nn(5,14)-.8*seam; t*=np.clip(1+.10*(H-blur(H,6)),.75,1.2)[...,None]; t*=(1-.38*np.clip(seam,0,1))[...,None]; t=np.where((zip_>.5)[...,None],np.array([70,70,72]),t); gy_,gx_=np.gradient(blur(H,.7)); N0=N1 if N1 is not None else np.full((640,640,3),128.); N1=np.clip(np.stack([np.where(top,128-gx_*150,N0[...,0]),np.where(top,128-gy_*150,N0[...,1]),N0[...,2]],-1),8,248); r=np.where(top,.55 if 'quilt' in c else .92,r)
        if 'rain' in c:  # Coated cloth, with a bright band round the chest, one below it, and two on each sleeve.
            bnd=np.where(arm>.5,np.minimum(np.abs(al-3.15),np.abs(al-4.95)),np.where(body_,np.minimum(np.abs(y-3.55),np.abs(y-2.35)),9)); edge_=st(.34,.31,bnd); tape_=st(.20,.17,bnd); t=t*(1-edge_[...,None])+np.array([236,92,26])*edge_[...,None]; t=t*(1-tape_[...,None])+np.array([188,194,198])*tape_[...,None]; r=np.where(top,.42-.08*tape_,r)
        if c.get('grime',0)>1: soot=np.maximum(st(4.7,6.0,al)*(arm>.5),st(2.2,1.1,y)*body_*.8); t*=(1-.55*np.clip(soot*1.2+nn(9,14)-.2,0,1)*top)[...,None]*np.where(top,1-.28*np.clip(nn(26,60)*.5+.35,0,1),1)[...,None]
    if 'worn' in c:  # A shirt that has been slept in: folds from a noise that lives on the body, so they run on over the seams.
        def folds(px_,py,pz,n=26):
            f_=0
            for _ in range(n): k_=rng.normal(size=3); k_/=np.linalg.norm(k_); f_=f_+np.cos(px_*k_[0]*3+py*k_[1]*3+pz*k_[2]*3+rng.uniform(0,6.3))
            return f_/np.sqrt(n/2)
        ridge=lambda v:np.exp(-(v/.42)**2)
        along=np.abs(x)*.77-(y-4.6)*.64; el=np.abs(joint(C,SK['bones']['lowerarm01.L']['head']))@np.array([.77,-.64,0])+4.6*.64; wr=np.abs(joint(C,SK['bones']['wrist.L']['head']))@np.array([.77,-.64,0])+4.6*.64
        body_=(arm<.5)&~legs; bunch=st(3.6,1.3,y)*.9+.25; diag=y+.45*np.abs(x)
        H=np.where(body_,ridge(folds(x*.55,diag*1.9,z*.55))*bunch,0)+np.where((arm>=.5),ridge(folds(x*.4+along*1.7,along*2.2,z*1.0))*(.25+1.0*np.exp(-((along-el)/.75)**2)+.8*np.exp(-((along-wr+.25)/.4)**2)),0)
        knee=-3.2; H=H+np.where(legs,ridge(folds(x*.8,y*1.5,z*.8))*(.25+.8*np.exp(-((y-knee)/.8)**2)+.9*np.exp(-((y-.3)/.7)**2)+.8*st(-5.6,-7.2,y)),0); H=blur(H,1.1)
        # Placket, buttons, a pocket.
        front=(z>.3)&body_; line=lambda d,w:np.exp(-(d/w)**2); seam=line(np.abs(x-.02)-.17,.018)*front; px0,px1,py0,py1=.62,1.42,3.35,4.25; inp=(x>px0-.05)&(x<px1+.05)&(y>py0-.05)&(y<py1+.05)&front; edge=np.minimum(np.minimum(np.abs(x-px0),np.abs(x-px1)),np.minimum(np.abs(y-py0),np.abs(y-py1))); seam=np.maximum(seam,line(edge,.02)*inp); seam=np.maximum(seam,line(y-(py1-.24),.02)*inp); H=H-.5*blur(seam,.6)
        t*=np.clip(1+.30*c['worn']*(H-blur(H,7)),.55,1.4)[...,None]; t*=(1-.42*seam*c.get('seam',1))[...,None]
        for by in np.arange(1.75,5.2,.62): d=np.hypot(x-.02,y-by); k=(d<.062)&front; t=np.where(k[...,None],np.array([150,140,118])*(.75+.3*(d<.045))[...,None],t); H=H+.5*k
        gy_,gx_=np.gradient(blur(H,.8)); amp=np.where(legs,190,230)*c['worn']; N0=N1 if N1 is not None else np.full((640,640,3),128.); N1=np.clip(np.stack([N0[...,0]-gx_*amp,N0[...,1]-gy_*amp,N0[...,2]],-1),8,248)
        wornk=np.exp(-((y-knee)/.7)**2)*(z>0)*legs+.7*np.exp(-((along-el)/.5)**2)*(arm>.5); t=t*(1+.16*wornk[...,None])
elif s_=='male_worksuit01':
    blue=(t[...,2]-t[...,0]>14)|legs; blue=blur(blue.astype(np.float32),1.2)>.45; tee=~blue; dye(tee&(l>70),c['top'],8,.5,.5); keep=t.copy(); dye(blue&(l>30),c['legs'],8,1.0,.8)
    gr=blur(rng.normal(size=(640,640)).astype(np.float32),7)*20; stain=np.clip(gr-.9,0,1)*(z>0)*blue; t*=(1-.5*stain)[...,None]
elif s_=='male_elegantsuit01':
    suitc=(l<75); t=t*.95+3; t=np.where((l>120)[...,None],np.array([226,228,232])*(l/ l[l>120].mean())[...,None].clip(.7,1.08),t); r=np.where(suitc,.82,.75)
    along=np.abs(x)*.77-(y-4.6)*.64; hand=np.abs(joint(C,SK['bones']['wrist.L']['head']))@np.array([.77,-.64,0])+4.6*.64
    if 'bars' in wear:
        for i in range(4): d=np.abs(along-(hand-.42-i*.17)); k=(arm>.5)&(d<.045); t=np.where(k[...,None],np.array([206,164,74])*(1+.12*np.sin(along*90))[...,None],t); r=np.where(k,.4,r)
else:
    top=~legs; 
    if s_=='male_casualsuit02':  # the print on the chest goes
        pr=(z>.3)&(np.abs(x)<1.3)&(y>2.2)&(y<5.2); l=np.where(pr,np.minimum(blur(np.where(pr,np.median(l[pr&(l<110)]),l),6),120),l)
    dye(top,c['top'],9,.5,.6)
    if who=='dot': rib=.5+.5*np.sin(np.where(arm>.5,z*46,np.where(np.abs(z)>.9,x,z)*46)); t=np.where(top[...,None],t*(.9+.12*rib)[...,None],t)
if c['legs'] is not None and s_!='male_worksuit01' and 'grime' not in c:
    dye(legs,c['legs'],10,.35 if who not in('cody','merle','marlene') else 1.0,.6)
belt=(np.abs(y-1.12)<.13)&(arm<.4)&('baggy' not in c)&('parka' not in c)&(s_ not in('male_worksuit01','male_elegantsuit01','male_casualsuit05','male_casualsuit02')); t=np.where(belt[...,None],np.array([44,32,26]),t); r=np.where(belt,.5,r)
if 'parka' in c: ao=np.where(top&(arm<.5),np.maximum(ao,.86),ao)  # Where the hem is cut away the layer behind it is coat too, not a dark hole.
put('clothes',np.clip(t,0,255)*(.42+.58*ao)[...,None],rough=r,normal=N1)
swatches=[]
def swatch(col,rough=.6):
    i=len(swatches); swatches.append(col); X,Y,w_,h_s=RECT['swatch']; s=24; x0,y0=X+(i%8)*s,Y+(i//8)*s; atlas[y0:y0+s,x0:x0+s,:3]=col; nrm[y0//2:(y0+s)//2,x0//2:(x0+s)//2]=[128,128,rough*255]; return np.array([(x0+s/2)/AW,(y0+s/2)/AH])
def solid(nm,V,T,uv0,bone_,morph=False): V=np.asarray(V,float); T=np.asarray(T,int); emit(nm,V,T,np.zeros_like(T),np.asarray([uv0]),np.repeat(only(bone_)[None],len(V),0))
def tube(path,rad,n=6,closed=False):
    path=np.asarray(path,float); m=len(path); tg=np.roll(path,-1,0)-np.roll(path,1,0) if closed else np.gradient(path,axis=0); tg/=np.linalg.norm(tg,axis=1,keepdims=True); up=np.array([0,0,1.]) if np.abs(tg[:,2]).max()<.9 else np.array([0,1.,0]); a_=np.cross(tg,up); a_/=np.maximum(np.linalg.norm(a_,axis=1,keepdims=True),1e-6); b_=np.cross(tg,a_); th=np.linspace(0,2*np.pi,n,endpoint=False)
    V=(path[:,None]+rad*(np.cos(th)[None,:,None]*a_[:,None]+np.sin(th)[None,:,None]*b_[:,None])).reshape(-1,3); T=[]
    for i in range(m if closed else m-1):
        for j in range(n): A,B_,C_,D_=i*n+j,i*n+(j+1)%n,((i+1)%m)*n+j,((i+1)%m)*n+(j+1)%n; T+=[[A,B_,C_],[B_,D_,C_]]
    return V,np.array(T)
def join(l):
    V,T,o=[],[],0
    for v,t_ in l: V.append(v); T.append(np.asarray(t_)+o); o+=len(v)
    return np.concatenate(V),np.concatenate(T)
# ---- glasses
earP=P[target('ears/l-ear-scale-incr').any(1).nonzero()[0]].mean(0); noseR=P[np.abs(P[:,0])<.12]
if wear&{'glasses','aviators'}:
    av='aviators' in wear; col,rx,ry,tb=((70,66,60),.0265,.0235,.0009) if av else c['glasses']; rx,ry,tb=rx*10,ry*10,tb*10; ez=eyeP[2]+.29; cy0=eyeP[1]-(.05 if av else .035); parts=[]; lens=[]
    for s in(1,-1):
        th=np.linspace(0,2*np.pi,26,endpoint=False); e_=2.6 if not av else 2.3; cx_=np.sign(np.cos(th))*np.abs(np.cos(th))**(2/e_); sy=np.sign(np.sin(th))*np.abs(np.sin(th))**(2/e_)
        drop=np.where(sy<0,1.18+.0*cx_,.86) if av else 1; X=s*(eyeP[0]+.02)+rx*cx_*(1-.1*(sy<0)*av); Y=cy0+ry*sy*drop; Z=ez-.16*np.maximum(0,(np.abs(X)-eyeP[0])/rx)**2-.02*np.abs(sy); ring=np.stack([X,Y,Z],1); parts.append(tube(ring,tb,5,True))
        out_=s*(eyeP[0]+.02+rx); parts.append(tube([[out_,cy0+ry*.35,ez-.17],[s*(abs(out_)+.07),cy0+ry*.35,ez-.3],[s*(abs(earP[0])-.02),earP[1]+.18,earP[2]+.12],[s*(abs(earP[0])-.05),earP[1]-.02,earP[2]-.18]],tb*1.1,5))
        cen=np.array([[s*(eyeP[0]+.02),cy0-.02,ez+.05]]); lens.append((np.concatenate([ring,cen]),[[i,(i+1)%26,26] for i in range(26)]))
    inn_=eyeP[0]+.02-rx; parts.append(tube([[inn_,cy0+ry*.3,ez-.02],[0,cy0+ry*.42,ez+.05],[-inn_,cy0+ry*.3,ez-.02]],tb,5)); 
    if av: parts.append(tube([[inn_+.05,cy0+ry*.72,ez],[0,cy0+ry*.74,ez+.05],[-inn_-.05,cy0+ry*.72,ez]],tb,5))
    solid('glasses',*join(parts),swatch(col,.3 if not av else .22),'head')
    if av: solid('lenses',*join(lens),swatch((20,22,20),.06),'head')
# ---- cap
squash=None; hatkeep=None
if 'cap' in wear:
    scalp=P[np.unique(FV[bodyf])]; scalp=scalp[scalp[:,1]>eyeP[1]-.3]; top_=scalp[:,1].max(); cc=np.array([0,eyeP[1]+.42,scalp[:,2].mean()*.5+(scalp[:,2].max()+scalp[:,2].min())*.25]); d=scalp-cc; rd=np.linalg.norm(d,axis=1); dn=d/rd[:,None]
    ears_=np.abs(scalp[:,0])>np.abs(scalp[(scalp[:,1]>eyeP[1]+.75)])[:,0].max()+.02; dn,rd=dn[~ears_],rd[~ears_]
    nA,nT=48,11; az=np.linspace(0,2*np.pi,nA,endpoint=False)
    def low(a_): return -.10+.16*np.cos(a_)**3-.05*(np.cos(a_)<-.2)  # elevation of the edge: higher over the brow, lower behind
    def radius(u_):
        k=u_@dn.T; w_=np.where(k>.955,np.exp((k-1)*160),0); s=w_.sum(-1); return np.where(s>1e-6,(w_*rd).sum(-1)/np.maximum(s,1e-9),np.nan)
    Vv=[];
    for i in range(nT):
        for a_ in az: el=low(a_)+(np.pi/2-low(a_))*(i/(nT-1))*.985; Vv.append([np.cos(el)*np.sin(a_),np.sin(el),np.cos(el)*np.cos(a_)])
    Vv=np.array(Vv); R_=radius(Vv).reshape(nT,nA); R_=np.where(np.isnan(R_),np.nanmean(R_,1,keepdims=True),R_); R_=np.maximum(R_,(np.roll(R_,1,1)+np.roll(R_,-1,1))/2); R_=gaussian_filter(R_,(0.7,1.1),mode=('nearest','wrap'))
    u1=np.linspace(0,1,nT)[:,None]; bulge=.075+.05*np.sin(np.pi*np.minimum(1,u1*1.2))+.16*np.maximum(0,np.cos(az))[None]**2*np.sin(np.pi*np.clip(u1*.95+.03,0,1)); R_=R_+bulge; R_[-1]=R_[-1].mean(); capV=cc+Vv*R_.reshape(-1,1)
    Tt=[]; Tu=[]; capUV=[]
    for i in range(nT):
        for j in range(nA+1): capUV.append([j/nA,.34+.66*i/(nT-1)])
    for i in range(nT-1):
        for j in range(nA): A,B_,C_,D_=i*nA+j,i*nA+(j+1)%nA,(i+1)*nA+j,(i+1)*nA+(j+1)%nA; q_=[i*(nA+1)+j,i*(nA+1)+j+1,(i+1)*(nA+1)+j,(i+1)*(nA+1)+j+1]; Tt+=[[A,B_,C_],[B_,D_,C_]]; Tu+=[[q_[0],q_[1],q_[2]],[q_[1],q_[3],q_[2]]]
    # the bill
    nb,nd=15,5; o=len(capV); ou=len(capUV); fr=np.linspace(-1.02,1.02,nb); BV=[]; edge=lambda a_:cc+np.array([np.cos(low(a_))*np.sin(a_),np.sin(low(a_)),np.cos(low(a_))*np.cos(a_)])*np.interp(a_%(2*np.pi),np.r_[az,2*np.pi],np.r_[R_[0],R_[0,0]])
    for i in range(nd):
        g_=i/(nd-1)
        for a_ in fr: e0=edge(a_)-np.array([0,0,.03]); ln=.78*np.sqrt(np.maximum(0,1-(a_/1.09)**4)); tip=e0+np.array([.10*np.sin(a_)*ln,-.17*ln-.10*g_*ln,ln]); v=e0+(tip-e0)*g_; v[1]-=.13*(a_/1.02)**2*g_; BV.append(v); capUV.append([.03+.94*(a_+1.02)/2.04,.30-.27*g_])
    for i in range(nd-1):
        for j in range(nb-1): A=i*nb+j; Tt+=[[o+A,o+A+nb,o+A+1],[o+A+1,o+A+nb,o+A+nb+1]]; Tu+=[[ou+A,ou+A+nb,ou+A+1],[ou+A+1,ou+A+nb,ou+A+nb+1]]
    capV=np.concatenate([capV,BV]); Tt,Tu=np.array(Tt),np.array(Tu); emit('cap',capV,Tt,Tu,uvto('cap',np.array(capUV)),np.repeat(only('head')[None],len(capV),0))
    tex=np.zeros((512,512,3),np.float32)+np.array(c['cap'][0]); tex[int(512*(1-.32)):]=c['cap'][1]; Y,X=np.mgrid[0:512,0:512]
    seam=np.zeros((512,512))
    for i in range(6): seam=np.maximum(seam,np.exp(-(((X-(i+.5)*512/6+256)%512-256)/2.2)**2)*(Y<512*.66))
    for i in range(5): seam=np.maximum(seam,.5*np.exp(-((Y-512*(.74+.05*i))/1.5)**2)*(Y>512*.7))
    tex*=1-.35*seam[...,None]; tex*=1+.03*rng.normal(size=(512,512,1)); im=Image.fromarray(np.clip(tex,0,255).astype(np.uint8)); logo=Image.new('RGBA',(160,150),(0,0,0,0)); dr=ImageDraw.Draw(logo); fnt=lambda s:ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',s)
    if who=='merle': dr.text((80,44),'HALVORSEN',font=fnt(23),fill=(52,76,44),anchor='mm'); dr.text((80,84),'AG AIR',font=fnt(32),fill=(52,76,44),anchor='mm')
    else: dr.polygon([(80,4),(150,72),(80,140),(10,72)],fill=(236,230,210)); dr.polygon([(80,16),(138,72),(80,128),(22,72)],fill=tuple(c['cap'][0])); dr.text((80,72),'J',font=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf',74),fill=(236,230,210),anchor='mm')
    logo=logo.resize((92,96)); 
    for ox in(0,512): im.paste(logo,(ox-46,512-int(512*.60)-30),logo)
    put('cap',np.asarray(im).astype(np.float32),rough=.88)
    ring_=lambda a_:np.interp(a_%(2*np.pi),np.r_[az,2*np.pi],np.r_[R_[1],R_[1,0]])
    def squash(q):
        d=q-cc; r0=np.linalg.norm(d,axis=1); a_=np.arctan2(d[:,0],d[:,2]); el=np.arcsin(np.clip(d[:,1]/np.maximum(r0,1e-6),-1,1)); over=el>low(a_)-.02; mx=ring_(a_)-.09; k=np.where(over&(r0>mx),mx/r0,1); near_=(el>low(a_)-.35)&~over; k=np.where(near_&(r0>mx+.12),(mx+.12)/r0,k); return cc+d*k[:,None]
    def hatkeep(q,a,p): d=q-cc; r0=np.linalg.norm(d,axis=1); return ((np.arcsin(np.clip(d[:,1]/r0,-1,1))<low(np.arctan2(d[:,0],d[:,2]))+.18)[a]).any(1)
# ---- a knitted hat, two sizes too large: down to the brows and over the tops of the ears, and the rest hangs off the back
if 'beanie' in wear:
    scalp=P[np.unique(FV[bodyf])]; scalp=scalp[scalp[:,1]>eyeP[1]-.45]; cc=np.array([0,eyeP[1]+.42,(scalp[:,2].max()+scalp[:,2].min())*.42]); d=scalp-cc; rd=np.linalg.norm(d,axis=1); dn=d/rd[:,None]
    snug='snug' in c; loose=.12 if snug else 1.; nA=64; az=np.linspace(0,2*np.pi,nA,endpoint=False); low=lambda a_:-.46+(.42 if snug else .33)*np.maximum(0,np.cos(a_))**1.6-.10*np.maximum(0,-np.cos(a_))+.05*np.sin(a_)
    def radius(u_): k=u_@dn.T; w_=np.where(k>.93,np.exp((k-1)*140),0); s=w_.sum(-1); return np.where(s>1e-6,np.maximum((w_*rd).sum(-1)/np.maximum(s,1e-9),np.where(k>.994,rd,0).max(-1)-.02),np.nan)
    unit=lambda a_,e_:np.stack([np.cos(e_)*np.sin(a_),np.sin(e_),np.cos(e_)*np.cos(a_)],-1); nE=24; els=np.linspace(-.8,np.pi/2,nE); grid=radius(unit(*np.meshgrid(az,els)).reshape(-1,3)).reshape(nE,nA); grid=np.where(np.isnan(grid),np.nanmean(grid,1,keepdims=True),grid)
    grid=np.maximum(grid,np.maximum(np.roll(grid,1,1),np.roll(grid,-1,1))); grid=gaussian_filter(grid,(.8,1.6),mode=('nearest','wrap')); from scipy.ndimage import map_coordinates
    skull=lambda a_,e_:map_coordinates(np.c_[grid,grid[:,:1]],[np.clip((np.asarray(e_)+.8)/(np.pi/2+.8)*(nE-1),0,nE-1),(np.asarray(a_)%(2*np.pi))/(2*np.pi)*nA],order=1)
    # The turned-up edge, from inside its lower rim over the outside to where it lies on the hat; then the hat.
    prof=[(.05,.02),(-.01,.09),(0,.17),(.10,.215),(.24,.22),(.38,.205),(.47,.16),(.46,.10)]; V=[]; vv=[]
    for e_,g_ in prof: el=low(az)+e_; wob=.018*np.sin(az*5+1)+.012*np.sin(az*9); V.append(cc+unit(az,el)*(skull(az,el)+g_+wob)[:,None]); vv.append(.04+.30*np.clip(e_/.47,0,1))
    nT=17; e0=low(az)+.46
    for i in range(1,nT):
        t_=i/(nT-1); el=e0+(np.pi/2-e0)*t_; r_=skull(az,el)+.10+(.12 if snug else .30)*np.sin(np.pi*min(1,t_*1.15))+(.35 if snug else 1.)*(.07*np.sin(az*4+t_*5)+.04*np.sin(az*7-t_*3))*np.sin(np.pi*t_); v=cc+unit(az,el)*r_[:,None]; w_=t_**1.5; back_=np.maximum(0,-np.cos(az))*np.sin(np.pi*t_)
        v=v+np.array([.34,.10,-1.02])*w_*loose+np.array([.10,-.48,-.52])*back_[:,None]*loose; v[:,1]+=.05*np.sin(v[:,2]*8+v[:,0]*3)*np.sin(np.pi*t_)
        d=v-cc; rr_=np.linalg.norm(d,axis=1); need=skull(np.arctan2(d[:,0],d[:,2]),np.arcsin(np.clip(d[:,1]/rr_,-1,1)))+.07; v=cc+d*np.maximum(1,need/rr_)[:,None]; V.append(v); vv.append(.36+.62*t_)
    V[-1]=np.repeat(V[-1].mean(0)[None],nA,0); m=len(V); V=np.concatenate(V); Tt=[]; Tu=[]; cuv=np.array([[j/nA,v_] for v_ in vv for j in range(nA+1)])
    for i in range(m-1):
        for j in range(nA): A,B_,C_,D_=i*nA+j,i*nA+(j+1)%nA,(i+1)*nA+j,(i+1)*nA+(j+1)%nA; e_=i*(nA+1)+j; f_=e_+nA+1; Tt+=[[A,B_,C_],[B_,D_,C_]]; Tu+=[[e_,e_+1,f_],[e_+1,f_+1,f_]]
    emit('cap',V,np.array(Tt),np.array(Tu),uvto('cap',cuv),np.repeat(only('head')[None],len(V),0))
    Y,X=np.mgrid[0:512,0:512]; rib=.5+.5*np.cos(X/512*2*np.pi*42); stitch=.5+.5*np.cos(Y*2*np.pi/9+np.cos(X/512*2*np.pi*42)*1.2); nz_=lambda r_,k_:gaussian_filter(rng.normal(size=(512,512)).astype(np.float32),r_,mode='wrap')*k_
    tex=np.array(c['beanie'],np.float32)*((.62+.42*rib)*(.90+.12*stitch))[...,None]*(1+nz_(2,.25))[...,None]; dirt=np.clip(.15+nz_(30,60)*.6,0,1)*.6+np.clip(nz_(10,26)-.7,0,1)*.6; rim=np.exp(-((Y-512*.93)/26)**2)*.4+np.exp(-((Y-512*.66)/14)**2)*.45; g_=np.clip((dirt+rim)*(.12 if snug else 1),0,.8)[...,None]; tex=tex*(1-g_)+g_*np.array([50,42,33])*(.6+.5*rib)[...,None]
    hh=rib*1.0+.3*stitch; gy_,gx_=np.gradient(hh); put('cap',np.clip(tex,0,255),rough=.95,normal=np.stack([128-gx_*330,128-gy_*200],-1).clip(20,235))
    def squash(q): d=q-cc; r0=np.linalg.norm(d,axis=1); a_=np.arctan2(d[:,0],d[:,2]); el=np.arcsin(np.clip(d[:,1]/np.maximum(r0,1e-6),-1,1)); mx=skull(a_,el)+np.where(el>low(a_)-.06,.03,.03+(low(a_)-.06-el)*.5); return cc+d*np.minimum(1,mx/r0)[:,None]
    def hatkeep(q,a,p): d=q-cc; r0=np.linalg.norm(d,axis=1); return ((np.arcsin(np.clip(d[:,1]/r0,-1,1))<low(np.arctan2(d[:,0],d[:,2]))+.12)[a]).any(1)
# ---- the hood of a rain jacket, up: from the brow back over the head and down on to the shoulders, open round the face
if 'hood' in wear:
    from scipy.ndimage import map_coordinates
    scalp=P[np.unique(FV[bodyf])]; scalp=scalp[scalp[:,1]>eyeP[1]-.45]; cc=np.array([0,eyeP[1]+.42,(scalp[:,2].max()+scalp[:,2].min())*.42]); d=scalp-cc; rd=np.linalg.norm(d,axis=1); dn=d/rd[:,None]; nA=64; nE=24; az=np.linspace(0,2*np.pi,nA,endpoint=False); els=np.linspace(-.8,np.pi/2,nE)
    unit=lambda a_,e_:np.stack([np.cos(e_)*np.sin(a_),np.sin(e_),np.cos(e_)*np.cos(a_)],-1)
    def radius(u_): k=u_@dn.T; w_=np.where(k>.93,np.exp((k-1)*140),0); s=w_.sum(-1); return np.where(s>1e-6,(w_*rd).sum(-1)/np.maximum(s,1e-9),np.nan)
    grid=radius(unit(*np.meshgrid(az,els)).reshape(-1,3)).reshape(nE,nA); grid=np.where(np.isnan(grid),np.nanmean(grid,1,keepdims=True),grid); grid=gaussian_filter(np.maximum(grid,np.maximum(np.roll(grid,1,1),np.roll(grid,-1,1))),(1.2,2.4),mode=('nearest','wrap'))
    skull=lambda a_,e_:map_coordinates(np.c_[grid,grid[:,:1]],[np.clip((np.asarray(e_)+.8)/(np.pi/2+.8)*(nE-1),0,nE-1),(np.asarray(a_)%(2*np.pi))/(2*np.pi)*nA],order=1)
    # Rows run from the crown down, columns from one edge of the opening round the back to the other.
    nC=44; bot=eyeP[1]-1.95; rows=[('e',e_) for e_ in np.linspace(1.35,-.25,11)]+[('y',k_) for k_ in np.linspace(.15,1,8)]; V=[]; vv=[]; brow=.30
    for i,(m_,k_) in enumerate(rows):
        if m_=='e': op=0 if k_>brow else 1.02*np.sqrt(np.clip((brow-k_)/.42,0,1)); a_=np.linspace(op,2*np.pi-op,nC); r_=skull(a_,np.full(nC,k_))+.17+.05*np.maximum(0,-np.cos(a_)); v=cc+unit(a_,np.full(nC,k_))*r_[:,None]; last=v; aw_=a_
        else:
            op=1.02-.72*st(.25,1,k_); a_=np.linspace(op,2*np.pi-op,nC); y_=last[:,1].mean()+(bot-last[:,1].mean())*k_; r0=skull(a_,np.full(nC,-.25))*np.cos(.25)+.19; r1=np.full(nC,1.12)+.34*np.abs(np.sin(a_))**2+.10*np.maximum(0,-np.cos(a_)); q_=r0+(r1-r0)*st(0,1,k_)-.16*np.sin(np.pi*k_)*np.maximum(0,-np.cos(a_)); cz_=cc[2]-.16*k_; v=np.stack([q_*np.sin(a_),np.full(nC,y_)+.05*np.sin(a_*3),cz_+q_*np.cos(a_)],1)
        fr_=np.maximum(0,np.cos(a_))*(np.exp(-((v[:,1]-(eyeP[1]+.95))/.45)**2)); v[:,2]+=.26*fr_; v+=(.022*np.sin(a_*7+i*.9)+.02*np.sin(a_*4-i*1.7))[:,None]*np.stack([np.sin(a_),0*a_,np.cos(a_)],1); V.append(v); vv.append(1-i/(len(rows)-1))
    top_=np.repeat((V[0].mean(0)+np.array([0,.06,0]))[None],nC,0); V=[top_]+V; vv=[1.0]+vv; m=len(V); g_=np.stack(V); rim=g_.copy()
    for j,k_ in((0,1),(-1,-2)): e_=g_[:,k_]-g_[:,j]; e_/=np.maximum(np.linalg.norm(e_,axis=1,keepdims=True),1e-6); c_=cc-g_[:,j]; c_[:,1]=0; c_/=np.maximum(np.linalg.norm(c_,axis=1,keepdims=True),1e-6); rim[:,j]=g_[:,j]+e_*.10+c_*.09
    full_=np.concatenate([rim[:,:1],g_,rim[:,-1:]],1); nK=full_.shape[1]; V=full_.reshape(-1,3); Tt=[]; cuv=np.array([[.03+.94*j/(nK-1),.03+.94*v_] for v_ in vv for j in range(nK)])
    for i in range(m-1):
        for j in range(nK-1): A,B_,C_,D_=i*nK+j,i*nK+j+1,(i+1)*nK+j,(i+1)*nK+j+1; Tt+=[[A,C_,B_],[B_,C_,D_]]
    lowk=np.clip((eyeP[1]-.75-V[:,1])/1.2,0,1)[:,None]; lowk=lowk*lowk*(3-2*lowk); Tt=np.array(Tt); emit('cap',V,Tt,Tt,uvto('cap',cuv),only('head')[None]*(1-lowk)+(only('neck')[None]*.35+only('chest')[None]*.65)*lowk)
    Y,X=np.mgrid[0:512,0:512]; nz_=lambda r_,k_:gaussian_filter(rng.normal(size=(512,512)).astype(np.float32),r_,mode='wrap')*k_; hh=nz_(9,16)+nz_(22,30); ln_=np.exp(-((X-256)/3.)**2)+np.exp(-(np.minimum(np.abs(X-34),np.abs(X-478))/3.)**2); tex=np.array(c['top'],np.float32)*(1+.10*(hh-gaussian_filter(hh,14))+nz_(1.2,.12)-.35*ln_)[...,None]; gy_,gx_=np.gradient(gaussian_filter(hh,2)-.6*ln_); put('cap',np.clip(tex,0,255),rough=.42,normal=np.stack([128-gx_*150,128-gy_*150],-1).clip(20,235))
    def squash(q): d=q-cc; r0=np.linalg.norm(d,axis=1); a_=np.arctan2(d[:,0],d[:,2]); el=np.arcsin(np.clip(d[:,1]/np.maximum(r0,1e-6),-1,1)); return cc+d*np.minimum(1,(skull(a_,el)+.05)/r0)[:,None]
    def hatkeep(q,a,p): d=q-cc; r0=np.linalg.norm(d,axis=1); an_=np.abs(np.arctan2(d[:,0],d[:,2])); return ((an_[a].max(1)<1.5)&(d[a][:,:,1].min(1)>-1.0))
# ---- a neck warmer in the wool of the hat
if 'parka' in c:
    nj,hj=bone(P,'neck01')[0],bone(P,'head')[0]; np_=P[np.unique(FV[bodyf])]; y1=(bone(P,'oris05')[1][1]+bone(P,'oris01')[1][1])/2-.60; y0=y1-(1.25 if 'rain' in c else .78); nA_=40; aa=np.linspace(0,2*np.pi,nA_,endpoint=False); ax_=lambda y_:nj+(hj-nj)*np.clip((y_-nj[1])/(hj[1]-nj[1]),-.6,1.2); RV=[]; vv=[]; ww_=[]
    def neckr(y_):
        o=ax_(y_); s=np_[(np.abs(np_[:,1]-y_)<.16)&(np.hypot(np_[:,0],np_[:,2]-o[2])<1.15)]; d=s-o; an_=np.arctan2(d[:,0],d[:,2]); rr_=np.hypot(d[:,0],d[:,2]); return np.array([np.percentile(rr_[np.abs(np.arctan2(np.sin(an_-a_),np.cos(an_-a_)))<.3],85) if (np.abs(np.arctan2(np.sin(an_-a_),np.cos(an_-a_)))<.3).any() else .62 for a_ in aa])
    base=[gaussian_filter(np.minimum(neckr(y_),.98),1.2,mode='wrap') for y_ in np.linspace(y0,y1,7)]; prof_=[(i/6,.10+.09*np.sin(np.pi*i/6)+.03*np.sin(i*2.6)) for i in range(7)]+[(.99,.02),(.86,-.02)]
    for f_,g_ in prof_:
        y_=y0+(y1-y0)*f_; o=ax_(y_); r_=base[min(6,int(round(f_*6)))]+g_; tilt=.10*np.cos(aa)+.10*np.cos(aa)*f_; RV.append(np.stack([o[0]+np.sin(aa)*r_,np.full(nA_,y_)-tilt+.02*np.sin(aa*3+f_*5),o[2]+np.cos(aa)*r_],1)); vv.append(.42+.5*f_ if len(vv)<7 else .92); ww_+=[f_]*nA_
    RV=np.concatenate(RV); cu=np.array([[j/nA_,v_] for v_ in vv for j in range(nA_+1)]); Tt=[]; Tu=[]
    for i in range(len(prof_)-1):
        for j in range(nA_): A,B_,C_,D_=i*nA_+j,i*nA_+(j+1)%nA_,(i+1)*nA_+j,(i+1)*nA_+(j+1)%nA_; e_=i*(nA_+1)+j; f_=e_+nA_+1; Tt+=[[A,B_,C_],[B_,D_,C_]]; Tu+=[[e_,e_+1,f_],[e_+1,f_+1,f_]]
    ww_=np.array(ww_)[:,None]; emit('scarf',RV,np.array(Tt),np.array(Tu),uvto('cap',cu),only('chest')[None]*(1-ww_)*.8+only('neck')[None]*(1-(1-ww_)*.8)); print('scarf',round(y0,2),round(y1,2),round(float(RV[:,2].max()),2))
# ---- hair
hs,hc=c['hair']
if c.get('loose'): exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'hair.py')).read())
if True:
  if hs=='bob02':  # Its fringe hangs over one eye. Combed to the side, round the edge of the face.
      _sq=squash
      def squash(q):
          q=(_sq(q) if _sq else q).copy(); dy=q[:,1]-eyeP[1]; x0,z0=q[:,0],q[:,2]; e0=np.interp(dy,[-.8,-.6,-.4,-.2,0,.2,.6,.8],[-.5,-.53,-.3,-.18,.09,.13,.12,.3]); e1=np.interp(dy,[-.8,-.5,-.2,.1,.3,.45,.6,.72,.8],[-.5,-.58,-.64,-.62,-.55,-.44,-.24,.02,.3]); O=-.97
          env=lambda v:np.interp(v,[-.97,-.86,-.78,-.7,-.6,-.5,-.3,0,.2],[.76,1.0,1.12,1.22,1.33,1.40,1.50,1.60,1.55]); t=np.clip((x0-O)/(e0-O),0,1); x1=np.where(x0<e0+.3,O+t*(e1-O),x0); k=st(.75,1.0,z0)*(x0<np.interp(dy,[.5,.8],[.45,.3])); q[:,0]=x0+(x1-x0)*k; q[:,2]=z0+(env(x1)-env(x0)-.14*st(.02,.3,x0-x1))*k; return q
  if 'hood' in wear:  # Pressed flat, or it comes through the hood.
      _sh=squash
      def squash(q):
          q=(_sh(q) if _sh else q).copy(); d=q-cc; r_=np.maximum(np.linalg.norm(d,axis=1),1e-6); e_=np.arcsin(np.clip(d[:,1]/r_,-1,1)); lim=skull(np.arctan2(d[:,0],d[:,2]),e_)+.09+.5*st(.2,.7,-e_); return cc+d*np.minimum(1,lim/r_)[:,None]
  if 'snug' in c and 'hood' not in wear:  # Under a wool hat only the sides and the back show.
      _hk=hatkeep
      def hatkeep(q,a,p): d=q-cc; an_=np.abs(np.arctan2(d[:,0],d[:,2])); return _hk(q,a,p)&(an_[a].min(1)>1.0)
  fitted('hair','hair/%s/%s'%(hs,hs),'hair',w='head' if hs not in('braid01','ponytail01','long01') else None,morph=False,keep=hatkeep,squash=squash)
  h=np.asarray(Image.open(D+'hair/%s/%s_diffuse.png'%(hs,'afro' if hs=='afro01' else hs)).convert('RGBA')).astype(np.float32); A_=h[...,3]/255; L=lum(h[...,:3]); mean=(L*A_).sum()/A_.sum(); v=np.clip(.5+.62*(L/mean-0.2),.35,1.75); v=v*A_+(1-A_)*.9; col=np.array(hc,np.float32)*v[...,None]
  if c.get('temples'): print('temples')
  put('hair',np.clip(col,0,255),np.clip(A_*1.15,0,1),rough=.62)
# ---- sleeves of the mechanic's undershirt: the arm itself, a few millimetres larger
if 'sleeves' in wear:
    aw=W[:,[i for n,i in idx.items() if n.startswith(('armA','armB','foreA','foreB'))]].sum(1); fa=bodyf&(aw[FV].mean(1)>.62); ta,_=tris(FV[fa],FU[fa]); nn=normals(P,full); wr=np.minimum(np.linalg.norm(C-joint(C,SK['bones']['wrist.L']['head']),axis=1),np.linalg.norm(C-joint(C,SK['bones']['wrist.R']['head']),axis=1)); wob=.05*np.sin(C[:,0]*9+C[:,1]*4)*np.sin(C[:,2]*7); sv=P+nn*(.085+wob*.6)[:,None]
    suv=np.stack([.02+.96*((np.abs(C[:,0])-1.5)/6)%1,.02+.96*np.clip((C[:,2]+1.2)/2.4,0,1)],1); emit('sleeves',sv,ta,ta,uvto('beard',suv),W); Y,X=np.mgrid[0:256,0:256]; wf=.5+.5*np.sin(X*np.pi/4)*np.sin(Y*np.pi/4); put('beard',np.array(c['sleeve'])*(.86+.2*wf+.12*blur(rng.normal(size=(256,256)).astype(np.float32),9)*20)[...,None],rough=.95)
if 'rag' in wear:
    hp=joint(P,SK['bones']['upperleg01.R']['head']); n_=7; RV=[]; RT=[]
    for i in range(n_):
        for j in range(4): RV.append([hp[0]-.55+.17*j+.05*np.sin(i*1.3),hp[1]+.35-.27*i,0])
    RV=np.array(RV); back=q[(np.abs(q[:,0]-hp[0])<.9)&(np.abs(q[:,1]-hp[1])<1.4)]; tr_=cKDTree(back[back[:,2]<hp[2]][:,:2]); bz=back[back[:,2]<hp[2]][:,2]; RV[:,2]=bz[tr_.query(RV[:,:2],k=6)[1]].min(1)-.10-.05*np.sin(np.arange(len(RV))*1.9)
    for i in range(n_-1):
        for j in range(3): A=i*4+j; RT+=[[A,A+1,A+4],[A+1,A+5,A+4]]
    solid('rag',RV,RT,swatch((168,34,30),.95),'hips')
# ---- hi-vis vest: the driver's, cut from a dense shirt and pushed out
if 'vest' in wear:
    vs=Proxy('clothes/male_casualsuit01/male_casualsuit01'); vq=vs.fit(P); vc=vs.fit(C); a,b=tris(vs.fv,vs.fu); w=np.maximum(vs.carry(W),0); w/=w.sum(1,keepdims=True); aw=w[:,[i for n,i in idx.items() if n.startswith(('arm','fore','hand'))]].sum(1); cm=vc[a].mean(1); k=(cm[:,1]>.95)&(aw[a].mean(1)<.8)&(cm[:,1]<6.9); par=np.arange(len(vs.uv))
    while True:
        m=par[b].min(1); new=par.copy(); [np.minimum.at(new,b[:,j],m) for j in range(3)]; new=new[new]
        if (new==par).all(): break
        par=new
    k&=par[b[:,0]]!=0; vt=a[k]; ids,inv=np.unique(vt,return_inverse=True); vt=inv.reshape(-1,3); vw=w[ids]; E2=np.concatenate([vt[:,[0,1]],vt[:,[1,2]],vt[:,[2,0]]]); E2=np.unique(np.concatenate([E2,E2[:,::-1]]),axis=0); dg=np.bincount(E2[:,0],minlength=len(ids))[:,None]
    def lap(x,n,l=.6):
        for _ in range(n): s=np.zeros_like(x); np.add.at(s,E2[:,0],x[E2[:,1]]); x=x+l*(s/dg-x)
        return x
    def puff(X,more): v0=X[ids].copy(); n0=lap(normals(v0,vt),12); n0/=np.linalg.norm(n0,axis=1,keepdims=True); v1=lap(v0,14); g=lap(np.maximum(0,((v0-v1)*n0).sum(1,keepdims=True)),3)*1.25+more; return v1+n0*g
    vp=puff(vq,.24 if s_=='male_casualsuit02' else .19); vp2=puff(vc,.16)
    # Over the shoulders it lies on whatever is worn under it, and moves with that.
    tw_=cKDTree(worn_); vn=lap(normals(vp,vt),4); vn/=np.linalg.norm(vn,axis=1,keepdims=True); dd,ii=tw_.query(vp,k=4); gap=((vp-worn_[ii].mean(1))*vn).sum(1,keepdims=True); hug=np.ones((len(vp),1)) if 'parka' in c else st(4.2,4.9,vc[ids][:,1])[:,None]; vp=vp+vn*lap((.085-gap)*hug,3);
    if 'parka' in c:  # A coat has folds, pockets and a flared hem. Wherever one still stands out through the vest, the vest gives way.
        body_=dense_[armw_<.3]; near_=cKDTree(body_); vn=lap(normals(vp,vt),8); vn/=np.linalg.norm(vn,axis=1,keepdims=True); n_=np.concatenate([vn,vn[vt].mean(1)]); was_=vp
        for _ in range(8):
            at_=np.concatenate([vp,vp[vt].mean(1)]); d_=body_[near_.query(at_,k=16)[1]]-at_[:,None]; al_=(d_*n_[:,None]).sum(2); sd_=np.linalg.norm(d_-al_[...,None]*n_[:,None],axis=2)
            up=np.where((sd_<.15)&(al_<.25),al_+.06,0).max(1).clip(0,.1); more=up[:len(vp)].copy(); [np.maximum.at(more,vt[:,i],up[len(vp):]) for i in range(3)]; out_=((vp-was_)*vn).sum(1)+np.maximum(more,lap(more[:,None],2)[:,0]); vp=was_+vn*np.minimum(out_,.3)[:,None]
    vw=wornw[ii].mean(1); vw=lap(vw,2); YR,ZR,RR=4.7,.15,1.35; fz=(vp2[:,2]-ZR)[vt].mean(1)>0; X6=vp2[vt].reshape(-1,3); sg=np.repeat(np.where(fz,1,-1),3); an=np.arctan2(X6[:,1]-YR,(X6[:,2]-ZR)*sg); vv=np.where(X6[:,1]>YR,YR+RR*an,X6[:,1]); lo,hi=1.0,YR+RR*2.0; xs=np.abs(X6[:,0]).max()+.02
    vuv=np.stack([np.where(sg>0,.25,.75)+X6[:,0]/xs*.24,np.clip((vv-lo)/(hi-lo),0,1)],1); uq,ui=np.unique(np.stack([vt.ravel(),sg],1),axis=0,return_inverse=True); ui=ui.ravel(); first=np.zeros(len(uq),int); first[ui]=np.arange(len(ui)); emit('vest',vp,vt,ui.reshape(-1,3),uvto('vest',vuv[first]),vw)
    A=vp2[uq[:,0]]; at,m=raster(vuv[first],ui.reshape(-1,3),A,1024,512,pad=8); x,y,z=[at[...,i] for i in range(3)]; ax=np.abs(x); fr=z>.25; hue=dict(walt=(196,226,40),lou=(255,98,22),cody=(255,98,22))[who]; tr_=(255,120,30) if who=='walt' else (222,232,58)
    t=np.zeros((512,1024,3),np.float32)+np.array(hue); worn=blur(rng.normal(size=(512,1024)).astype(np.float32),9)*24; t*=(1+(.05 if who=='walt' else .025)*worn)[...,None]; t*=(1-(.24 if who=='walt' else .1)*st(2.6,1.0,y))[...,None]; band=lambda v,w_:st(w_+.03,w_-.01,np.abs(v))
    tape=np.maximum(np.maximum(band(y-2.1,.25),band(y-3.45,.25)),band(ax-.98,.25)*(y>3.45)); trim=np.maximum(np.maximum(band(y-2.1,.42),band(y-3.45,.42)),band(ax-.98,.40)*(y>3.45)); t=t*(1-trim[...,None])+np.array(tr_)*trim[...,None]; t=t*(1-tape[...,None])+np.array([186,192,195])*(1+.05*np.sin((x+y)*60)*np.sin((x-y)*60))[...,None]*tape[...,None]
    vee=np.where(fr,4.55+np.maximum(0,ax-.06)*2.1,5.75+.45*st(.3,.9,ax)); edge=np.minimum(vee-y,9.)*np.where(fr,.45,.8); hole=np.where(y>4.2,1.72-ax,9.); hole=np.where((y>4.0)&(y<=4.45),np.maximum(hole,(4.45-y)*2),hole); edge=np.where(fr,edge,(np.hypot(ax/.76,np.maximum(0,6.35-y)/.8)-1)*.7); edge=np.where(fr&(y>5.9),np.minimum(edge,ax-.71),edge); row=np.mgrid[0:512,0:1024][0]; edge=np.where(fr&(row<142),np.minimum(edge,(ax-(.78+.46*st(142,96,row)))*.8),edge); sd=np.minimum(np.minimum(edge,hole),y-1.22); zd=np.where(fr&(ax<.4),ax,9.); t[zd<.05]=[44,44,48]
    bd=st(.13,.10,sd); t=t*(1-bd[...,None])+np.array(tr_)*.9*bd[...,None]
    # On the back, as on most ramps: the company, in capitals.
    if who!='cody':
        lab=Image.new('L',(300,60),0); ImageDraw.Draw(lab).text((150,30),"JACOB'S",font=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',50),fill=255,anchor='mm'); lab=np.asarray(lab).astype(np.float32)/255; ux=((-x/.92)*.5+.5)*299; uy=((4.55-y)/.36*.5+.5)*59; k=(~fr)&(ux>0)&(ux<299)&(uy>0)&(uy<59); lv=np.where(k,lab[np.clip(uy,0,59).astype(int),np.clip(ux,0,299).astype(int)],0); t=t*(1-lv[...,None])+np.array([34,36,40])*lv[...,None]
    put('vest',np.clip(t,0,255),np.clip(sd/.04,0,1)*m,rough=.88-.5*tape)
    if 'parka' in c:  # What the vest covers is not drawn, so it can never show through when they bend.
        u_=np.clip((np.stack([vuv[first][:,0],1-vuv[first][:,1]],1)*[1023,511]).astype(int),0,[1023,511]); inn=np.zeros(len(vp)); inn[uq[:,0]]=sd[u_[:,1],u_[:,0]]
        cl=[q_ for q_ in pieces if q_['name']=='clothes'][0]; dd,ii=cKDTree(Gm(vp)).query(cl['P'],k=3); under=(inn[ii].min(1)>.22)&(dd[:,0]<.03); gone=under[cl['I']].all(1); cl['I']=cl['I'][~gone]; print('covered',gone.sum())
