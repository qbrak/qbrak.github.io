"""First half of the crowd: takes the ten people of tools/people and makes their pictures colourless where cloth and hair are, so that
one shape can wear any colours. Usage: python3 pictures.py people-dir out-dir   (needs numpy, scipy, pillow)

Writes name.webp at half size and name.zones.json, which tells the second half (bake.ts) what each corner of the shape belongs to.
In cloth and hair the picture holds light and shade around 0.5; the alpha of cloth says how much of it takes the colour."""
import sys, json, base64, numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import distance_transform_edt, gaussian_filter
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
src, out = sys.argv[1:3]
RECT = dict(skin=(0,0,1024,832),clothes=(0,832,640,640),hair=(640,832,384,384),shoes=(640,1216,128,128),eyes=(768,1216,128,128),teeth=(896,1216,128,128),lashes=(640,1344,192,128),swatch=(832,1344,192,128),vest=(0,1472,512,256),cap=(512,1472,256,256),beard=(768,1472,256,256))
OWN, TOP, LEGS, HAIR, SHOES, CAP, VEST, SKIN = range(8)
lin = lambda c: np.where(c <= .04045, c/12.92, ((c+.055)/1.055)**2.4); srgb = lambda c: np.where(c <= .0031308, c*12.92, 1.055*np.maximum(c, 1e-9)**(1/2.4)-.055)
lum = lambda a: a @ np.array([.2126,.7152,.0722])
for name in ['marlene','dot','walt','lou','cody','roz','vance','merle','neil','dartin']:
    d = json.load(open(f'{src}/{name}.json')); h = d['head']; b = base64.b64decode(d['data']); n = h['n']
    P = np.frombuffer(b, np.int16, n*3, h['P'][0]).reshape(-1,3)*2.2/32767; U = np.frombuffer(b, np.uint16, n*2, h['U'][0]).reshape(-1,2)/65535; I = np.frombuffer(b, np.uint16, h['L'][0][1], h['L'][0][0]).reshape(-1,3).astype(int)
    im = Image.open(f'{src}/{name}.webp').convert('RGBA'); H = im.height; uv = U*[1024, H]; hip = h['rig'][0]['head'][1]
    isle = connected_components(coo_matrix((np.ones(len(I)*2), (np.r_[I[:,0],I[:,1]], np.r_[I[:,1],I[:,2]])), (n,n)), False)[1]
    zone = np.zeros(n, np.uint8); rect = np.zeros(n, int); names = list(RECT)
    for k,(x,y,w,q) in enumerate(RECT.values()): rect[(uv[:,0]>=x)&(uv[:,0]<=x+w)&(uv[:,1]>=y)&(uv[:,1]<=y+q)] = k
    R = lambda r: rect == names.index(r)
    zone[R('hair')] = HAIR; zone[R('shoes')] = SHOES; zone[R('cap')] = CAP; zone[R('vest')] = VEST; zone[R('skin')] = SKIN; zone[R('beard')] = TOP if name == 'roz' else HAIR
    for i in np.unique(isle[R('clothes')]):
        v = isle == i; y = P[v,1]; mid = (y.min()+y.max())/2
        zone[v] = LEGS if mid < hip*1.0 or name == 'roz' and y.min() < .2 else TOP
    # ---- the picture at half size
    a = np.asarray(im.resize((512, H//2), Image.BOX)).astype(np.float64)/255; rgb = lin(a[...,:3]); al = a[...,3].copy(); Y = lum(rgb)
    tag = Image.new('L', (512, H//2), 255); dr = ImageDraw.Draw(tag)
    for t in I: dr.polygon([tuple(p) for p in uv[t]/2], fill=int(zone[t[0]]), outline=int(zone[t[0]]))
    tag = np.asarray(tag); real = tag < 255; near = distance_transform_edt(tag == 255, return_distances=False, return_indices=True); tag = tag[tuple(near)]
    box = lambda r: tuple(np.s_[RECT[r][1]//2:(RECT[r][1]+RECT[r][3])//2, RECT[r][0]//2:(RECT[r][0]+RECT[r][2])//2])
    cloth = np.zeros(tag.shape, bool); cloth[box('clothes')] = True
    if name == 'roz': cloth[box('beard')] = True
    own = np.zeros(tag.shape)
    if name == 'vance':  # Collar and tie stay; the bars on the sleeves go.
        c = a[...,:3]; gold = (c[...,0]-c[...,2] > .2) & cloth; gold = gaussian_filter(gold.astype(float), 1.5) > .08; rgb[gold] = np.median(rgb[cloth & ~gold], 0); Y = lum(rgb); own = np.where(cloth & ((Y > .16) | (c[...,2]-c[...,0] > .06)), 1., 0.)
    if name in ('marlene','neil'):  # The shirt under the jacket stays as it is.
        c = a[...,:3]; own = np.where(cloth & (Y > .32) & (np.ptp(c, axis=-1) < .13), 1., 0.); own[tag == LEGS] = 0; own = (gaussian_filter(own, 1.2) > .4)*1.
    if name == 'roz':  # Clean overalls and hands for somebody on holiday.
        z = np.s_[285:412, 0:285]; w = lin(a[z][...,:3]); s = np.stack([gaussian_filter(w[...,i], 9) for i in range(3)], -1); a[z][...,:3] = srgb(np.clip(w/s*np.median(w.reshape(-1,3), 0), 0, 1)); z = box('clothes'); s = gaussian_filter(Y[z], 14); Y[z] = Y[z]/np.maximum(s, 1e-3)*np.median(s[s > .02])
    if name == 'roz': z = box('beard'); Y[z] *= np.median(Y[cloth & real & (tag == TOP) & (np.arange(H//2)[:,None] < 736)])/np.median(Y[z])  # Both parts of the shirt alike.
    for z in (TOP, LEGS):
        m = cloth & (tag == z) & (own < .5); core = m & real
        if m.any(): k = np.clip(Y/np.median(Y[core]), .8 if name == 'roz' and z == LEGS else 0, 2.2); k = 1+(k-1)*(.75 if name == 'merle' else 1); g = srgb(np.clip(k*.5, 0, 1)); a[m,:3] = g[m][:,None]; al[m] = 1
    m = cloth & ((tag == OWN) | (own > .5)); al[m] = .6
    for r in ['hair']+(['beard'] if name in ('walt','merle','dartin') else []):  # Strands
        z = box(r); s = al[z] > .5; med = np.median(Y[z][s]); a[z][...,:3] = srgb(np.clip(Y[z]/med*.5, 0, 1))[...,None]
    if name in ('walt','cody','merle'):
        z = box('cap'); a[z][...,:3] = srgb(np.clip(Y[z]/np.median(Y[z])*.5, 0, 1))[...,None]
    if name in ('walt','lou','cody'):  # No company name on the vest.
        x0,y0,w,q = [v//2 for v in RECT['vest']]; V = a[y0:y0+q, x0:x0+w, :3]; V[int(.38*q):int(.60*q), int(.695*w):int(.885*w)] = V[int(.30*q), int(.79*w)]
    skin = srgb(np.median(rgb[box('skin')][300//2:380//2, 200:300].reshape(-1,3), 0)); a[...,3] = al
    Image.fromarray((np.clip(a,0,1)*255+.5).astype(np.uint8), 'RGBA').save(f'{out}/{name}.webp', quality=80, method=6)
    json.dump(dict(zone=zone.tolist(), skin=skin.round(3).tolist()), open(f'{out}/{name}.zones.json','w')); print(name, np.bincount(zone, minlength=8), skin.round(2))
