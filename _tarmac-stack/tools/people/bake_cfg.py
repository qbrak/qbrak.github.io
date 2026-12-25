import numpy as np
def warp(a,lo,hi,c0,c1,gain):
    x=np.linspace(lo,hi,2001); s=lambda t:1/(1+np.exp(-t/14)); dens=1+(gain-1)*s(x-c0)*s(c1-x); c=np.concatenate([[0],np.cumsum((dens[1:]+dens[:-1])/2)]); return np.interp(a,x,c/c[-1])
def unwarp(t,*k): x=np.linspace(k[0],k[1],2001); return np.interp(t,warp(x,*k),x)
kx,ky=(1290,2047,1690,2010,3.2),(360,1744,800,1270,3.2); hands=(720,1650,1560,2030); neck=(330,40,1200,620)
