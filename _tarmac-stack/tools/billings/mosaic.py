import rasterio,numpy as np,os,re,urllib.request,concurrent.futures as cf
from rasterio.windows import from_bounds
os.environ.update(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR',CPL_VSIL_CURL_ALLOWED_EXTENSIONS='.tif');os.environ.setdefault('CURL_CA_BUNDLE',os.path.expanduser('~/.ccr/ca-bundle.crt'))
B='https://sentinel-cogs.s3.us-west-2.amazonaws.com/'
def find(z,s,days):
    t=urllib.request.urlopen(f'{B}?list-type=2&prefix=sentinel-s2-l2a-cogs/{z}/T/{s}/2025/10/&delimiter=/').read().decode()
    ids=re.findall(r'/(S2[ABC]_[^/<]+_L2A)/',t);return [i for d in days for i in ids if d in i]
def get(a):
    z,s=a;out=[]
    for i in find(z,s,('20251008','20251010','20251005','20251007'))[:3]:
        try:
            with rasterio.open(f'/vsicurl/{B}sentinel-s2-l2a-cogs/{z}/T/{s}/2025/10/{i}/TCI.tif') as d:
                n=1372;x=d.read(out_shape=(3,n,n));b=d.bounds
            np.savez_compressed(f't_{z}{s}_{len(out)}.npz',a=x,b=np.array([b.left,b.bottom,b.right,b.top]),z=z);out.append((i,round(float((x.max(0)>0).mean()),2)))
        except Exception as e:out.append((i,str(e)[:50]))
        if out and isinstance(out[-1][1],float) and out[-1][1]>.97:break
    return z,s,out
T=[(12,a) for a in('XR','XQ','WQ','WR','XS','WS','YR','YQ','YS','VQ','VR')]+[(13,a) for a in('BL','BK','BM','CL','CK','CM')]
with cf.ThreadPoolExecutor(9) as p:
    for r in p.map(get,T):print(r)
with rasterio.open(f'/vsicurl/{B}sentinel-s2-l2a-cogs/12/T/XR/2025/10/'+find(12,'XR',('20251008',))[0]+'/TCI.tif') as d:
    x,y=690868,5075628;b=(x-17500,y-17500,x+17500,y+17500);w=from_bounds(*b,d.transform);np.savez('near.npz',a=d.read(window=w),b=np.array(b))
