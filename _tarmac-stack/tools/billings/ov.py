import sys,os,json,s3fs,pyarrow.dataset as ds,pyarrow.compute as pc,shapely
fs=s3fs.S3FileSystem(anon=True,client_kwargs={'region_name':'us-west-2'},config_kwargs={'proxies':{'https':os.environ['HTTPS_PROXY']},'max_pool_connections':50})
th,ty,b=sys.argv[1:4];w,s,e,n=map(float,b.split(','))
d=ds.dataset(f'overturemaps-us-west-2/release/2026-12-16.0/theme={th}/type={ty}/',filesystem=fs,format='parquet')
f=(pc.field('bbox','xmin')<e)&(pc.field('bbox','xmax')>w)&(pc.field('bbox','ymin')<n)&(pc.field('bbox','ymax')>s)
c=[x for x in('id','height','num_floors','class','subtype','names','geometry','surface','roof_shape','facade_color') if x in d.schema.names]
t=d.to_table(columns=c,filter=f).to_pylist()
with open(ty+'.json','w') as o:
  for r in t:
    r['name']=(r.pop('names',None) or {}).get('primary');r['g']=shapely.geometry.mapping(shapely.from_wkb(r.pop('geometry')));o.write(json.dumps(r,default=str)+'\n')
print(ty,len(t))
