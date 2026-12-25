# Part of bake.py: loose hair at the front of a ready ponytail, made here: a side parting, swept over the temples and behind the ears, and a few short strands at the face. Runs in its namespace.
# Every lock is a strip that starts at the parting, lies over the head and hangs from there. `path` gives its middle line by the side of the head it hangs on.
head_=P[np.unique(FV[bodyf])]; top_=head_[:,1].max(); hc0=np.array([0,eyeP[1]+.22,(head_[head_[:,1]>eyeP[1]][:,2].max()+head_[head_[:,1]>eyeP[1]][:,2].min())/2]); sk_=head_[head_[:,1]>eyeP[1]-1.6]; d_=sk_-hc0; rd_=np.linalg.norm(d_,axis=1); dn_=d_/rd_[:,None]; notear=~((np.abs(sk_[:,0])>.62)&(np.abs(sk_[:,2]-earP_z)<.35)&(sk_[:,1]<eyeP[1]+.35)) if (earP_z:=P[target('ears/l-ear-scale-incr').any(1).nonzero()[0]].mean(0)[2]) is not None else None
def reach(u_):  # how far the head goes in a direction, without its ears
    k=u_@dn_[notear].T; w_=np.exp((k-1)*220); return (w_*rd_[notear]).sum(-1)/w_.sum(-1)
unit=lambda v:v/np.linalg.norm(v,axis=-1,keepdims=True)
PART=.30  # of the way to her left
front_=np.array([PART,hc0[1]+.90,hc0[2]+.93]); crown_=np.array([PART*.35,hc0[1]+1.25,hc0[2]-.62])
def path(A,lift,length,wave,ph,n=15,curl=1.):
    """A: where it hangs, radians from the front, right side negative. Middle points from the parting to the tip."""
    a_=abs(A); s_=np.sign(A) if A else 1; back=st(1.15,2.7,a_); root=unit(front_*(1-back)+crown_*back-hc0); side=unit(np.array([np.sin(A),-.02,np.cos(A)])); t=np.linspace(0,1,n); T1=.52; u=np.minimum(t/T1,1); th=np.arccos(np.clip(root@side,-1,1)); u_=u**.92
    D=(np.sin((1-u_)*th)[:,None]*root+np.sin(u_*th)[:,None]*side)/np.sin(th)
    if a_<1.9: D=unit(D+np.array([0,.0,1.])*(np.sin(np.pi*np.minimum(u,1))*(.22 if s_>0 else .46)*st(1.9,1.0,a_))[:,None]+np.array([0,1.,0])*(np.sin(np.pi*u)*(.16 if s_>0 else .02)*st(1.9,1.1,a_))[:,None])  # A soft swoop over the forehead.
    R=reach(D)+lift*(.6+.4*st(0,.22,u))+.05*np.sin(np.pi*u)**2; X=hc0+D*R[:,None]
    v=np.clip((t-T1)/(1-T1),0,1); e_=X[np.argmax(t>=T1)-1] if t[-1]>T1 else X[-1]; out=np.array([np.sin(A),0,np.cos(A)]); hang=t>T1
    e_=hc0+side*(reach(side[None])[0]+lift+0.0); tan_=np.array([np.cos(A),0,-np.sin(A)])
    X[hang]=(e_+np.array([0,-1.,0])*(v*length)[:,None]+out*(-.10*np.sin(np.pi*np.minimum(1,v*1.25))*st(1.2,2.6,a_)-.05*np.sin(np.pi*v)+.10*curl*v**3)[:,None])[hang]
    w_=wave*st(.35,.95,t); X=X+out*(w_*np.sin(t*12+ph))[:,None]*.8+tan_*(w_*np.cos(t*12+ph))[:,None]
    # The front locks come round the cheek at the tip.
    X=X+np.array([0,0,1.])*(.16*st(1.75,1.1,a_)*v**1.5)[:,None]
    for _ in range(3): X[1:-1]+=.5*((X[:-2]+X[2:])/2-X[1:-1])
    return X
LV=[];LT=[];LU=[];LF=[]; NV=8
def lock(A,w,lift,length,wave,ph,var,n=18,tuck=.05,curl=1.):
    dA=w/1.0; cols=[path(A+k*dA/2,lift-(tuck if k else 0),length-(.05 if k else 0),wave,ph,n,curl) for k in(-1,-.5,0,.5,1)]; X=np.stack(cols,1); mid=X[:,2:3]; tt=np.linspace(0,1,n); thin=(1-.45*st(.72,1,tt)); X=mid+(X-mid)*thin[:,None,None]; o=sum(len(x) for x in LV); m=X.shape[1]
    LV.append(X.reshape(-1,3)); LU.append(np.stack([np.broadcast_to((var+.06+.88*np.linspace(0,1,m))/NV,(n,m)),np.broadcast_to((1-tt)[:,None],(n,m))],-1).reshape(-1,2))
    for i in range(n-1):
        for j in range(m-1): a=o+i*m+j; LT.extend([[a,a+m,a+1],[a+1,a+m,a+m+1]])
hr_=np.random.default_rng(11)
for s_ in(-1,1):
    for i,(A,w,lift,l_,v_) in enumerate(((1.92,.36,.085,.02,2),(1.72,.38,.09,.10,3),(1.52,.36,.095,.16,4),(1.62,.22,.12,.12,6),(1.42,.20,.12,.10,5),(1.80,.20,.115,.06,7))): lock(s_*A,w,lift,l_,.02,i+A,v_,curl=-1.)
    lock(s_*1.16,.10,.13,.62,.07,A*2+s_,5,curl=.4); lock(s_*1.26,.09,.14,.86,.09,A*2+1+s_,6,curl=.6)  # Loose ones at the face.
V_=np.concatenate(LV); T_=np.array(LT); U_=np.concatenate(LU); emit('locks',V_,T_,T_,uvto('cap',U_),np.repeat(only('head')[None],len(V_),0))
# The picture: eight strips of strands, dark ones for underneath first.
n_=512; cw=n_//NV; val=np.zeros((n_,n_),np.float32); alp=np.zeros((n_,n_),np.float32); base=np.array(hc,np.float32); im=Image.new('L',(n_,n_),0); ia=Image.new('L',(n_,n_),0); dr=ImageDraw.Draw(im); da=ImageDraw.Draw(ia)
for q_ in range(NV):
    for i in range(520 if q_>1 else 700):
        x0=hr_.uniform(.03,.97); mid_=(x0-.5); L0=hr_.uniform(.80,1.0) if q_<6 else hr_.uniform(.72,1.0); L0=min(L0,1-.10*abs(mid_)*2*hr_.uniform(0,1.4)); a0=hr_.uniform(0,6.28); am=hr_.uniform(0,.018); pts=[((q_+np.clip(.5+mid_*(1-.12*s**3)+am*np.sin(s*7+a0),.02,.98))*cw,s*L0*n_) for s in np.linspace(0,1,14)]; g_=hr_.normal(150,34); w_=int(hr_.integers(1,4)); dr.line(pts,fill=int(np.clip(g_,60,250)),width=w_); da.line(pts,fill=255,width=w_+1)
S_=np.asarray(im).astype(np.float32)/255; al_=blur(np.asarray(ia).astype(np.float32)/255,.8); yy_=np.linspace(0,1,n_)[:,None]; xx_=(np.arange(n_)%cw/cw)[None]; edge_=st(0,.12,xx_)*st(1,.88,xx_)
S_=np.where(np.asarray(ia)>0,S_,.5); S_=S_*.75+.25*blur(S_,2.5); shade=np.array([.60,.68,.82,.92,1.0,1.06,1.12,1.0])[np.arange(n_)//cw][None]; gold=np.array([0,0,.1,.25,.2,.55,.8,.35])[np.arange(n_)//cw][None]
sheen=.30*np.exp(-((yy_-.20)/.07)**2)+.20*np.exp(-((yy_-.66)/.09)**2)+.12*np.exp(-((yy_-.88)/.05)**2); tone=(.48+.94*S_)*shade*(.74+.26*st(0,.10,yy_))*(1+sheen*(.55+.9*S_)*shade)*(.80+.20*edge_)
rgb=tone[...,None]*(base*(1-gold[...,None]*st(.05,.6,yy_)[...,None]*.45)+np.array(c.get('lights',(196,140,86)),np.float32)*gold[...,None]*st(.05,.6,yy_)[...,None]*.45)
hg=blur(S_,.9); gx=np.gradient(hg,axis=1)*9; ln=np.sqrt(gx**2+1); put('cap',np.clip(rgb,0,255),np.clip(al_*1.1*np.where(yy_<.75,np.maximum(.0,edge_**.5)*1.2,1),0,1),rough=.45,normal=np.stack([128-gx/ln*127,np.full((n_,n_),128.)],-1))
