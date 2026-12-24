import numpy as np,math
from pyproj import Geod
LAT,LON=45.8078,-108.5435;E0,N0=988,-480
lat0=LAT+N0/111132;lon0=LON+E0/(111320*math.cos(math.radians(LAT)))
G=Geod(ellps='WGS84');D={z:np.load(f'dem{z}.npz') for z in(9,11,13,14)}
def samp(z,la,lo):
    d=D[z];n=2.0**z;h=d['h'] if z not in C else C[z];C[z]=h
    x=((lo+180)/360*n-d['x0'])*256-.5;y=((1-np.arcsinh(np.tan(np.radians(la)))/np.pi)/2*n-d['y0'])*256-.5
    x=np.clip(x,0,h.shape[1]-1.01);y=np.clip(y,0,h.shape[0]-1.01);i=y.astype(int);j=x.astype(int);u=x-j;v=y-i
    return (h[i,j]*(1-u)+h[i,j+1]*u)*(1-v)+(h[i+1,j]*(1-u)+h[i+1,j+1]*u)*v
C={}
def elev(la,lo,r):
    o=samp(9,la,lo)
    for z,R0,R1 in((11,36000,42000),(13,9000,11000),(14,3000,3600)):
        t=np.clip((R1-r)/(R1-R0),0,1)
        if t.max()>0:o=np.where(t>0,samp(z,la,lo)*t+o*(1-t),o)
    return o
def grid(az,r):
    A,R=np.meshgrid(az,r);lo,la,_=G.fwd(np.full(A.shape,lon0),np.full(A.shape,lat0),np.degrees(A),R);return la,lo,A,R
H0=float(elev(np.array([lat0]),np.array([lon0]),np.array([0.]))[0])
