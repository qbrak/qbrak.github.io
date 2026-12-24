import rasterio,numpy as np,os,concurrent.futures as cf
from rasterio.windows import from_bounds
from pyproj import Transformer
from PIL import Image
os.environ.update(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR',CPL_VSIL_CURL_ALLOWED_EXTENSIONS='.tif')
if not os.environ.get('CURL_CA_BUNDLE'): os.environ['CURL_CA_BUNDLE']=os.path.expanduser('~/.ccr/ca-bundle.crt')
T=Transformer.from_crs(4326,32612,always_xy=True)
x,y=T.transform(-108.5435,45.8078);print(x,y)
U='/vsicurl/https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/12/T/XR/2026/8/S2A_12TXR_20260831_1_L2A/'
def rd(b,r,res):
    with rasterio.open(U+b+'.tif') as d:
        w=from_bounds(x-r,y-r,x+r,y+r,d.transform);n=int(2*r/res);print(b,d.bounds,d.overviews(1));return d.read(window=w,out_shape=(d.count,n,n),boundless=False)
a=rd('TCI',2500,10);Image.fromarray(a.transpose(1,2,0)).resize((1500,1500),3).save('satnear.png')
b=rd('TCI',9000,10);np.save('sat18.npy',b);Image.fromarray(b.transpose(1,2,0)).resize((1500,1500)).save('sat18.png')
