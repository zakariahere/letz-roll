"""Read only the city window of ACT's CC0 2024 LiDAR COGs (terrain=MNT 2 m, surface=MNS 1 m)."""
import json, sys, numpy as np, rasterio
from concurrent.futures import ThreadPoolExecutor
from pyproj import Transformer
from rasterio.windows import Window
HALF=2400; T=Transformer.from_crs(4326,2169,always_xy=True)
e0,n0=T.transform(6.143,49.616); e0=round(e0/2)*2+0.5; n0=round(n0/2)*2
URL='/vsicurl/https://download.data.public.lu/resources/bd-l-lidar2024-releve-3d-du-territoire-luxembourgeois/20241223-093912/{}_Lidar2024.tif'
K=8
def tile(a):
    name,step,i,j=a; px=int(2*HALF/0.5); s=px//K; n=s*0.5/step
    with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR',GDAL_HTTP_TIMEOUT=60,GDAL_HTTP_MAX_RETRY=5,GDAL_HTTP_RETRY_DELAY=2,GDAL_HTTP_MERGE_CONSECUTIVE_RANGES='YES',VSI_CACHE=True):
        with rasterio.open(URL.format(name)) as d:
            c0=round((e0-HALF-d.bounds.left)/0.5); r0=round((d.bounds.top-(n0+HALF))/0.5)
            return i,j,d.read(1,window=Window(c0+j*s,r0+i*s,s,s),out_shape=(int(n),int(n))).astype('f4')
for name,step in (('MNT',2),('MNS',1)):
    N=int(2*HALF/step); out=np.zeros((N,N),'f4'); m=N//K
    with ThreadPoolExecutor(8) as ex:
        for i,j,a in ex.map(tile,[(name,step,i,j) for i in range(K) for j in range(K)]): out[i*m:(i+1)*m,j*m:(j+1)*m]=a
    np.save(f'data/raw/{name}.npy',out); print(name,out.shape,out.min(),out.max(),flush=True)
json.dump(dict(e0=e0,n0=n0,half=HALF),open('data/raw/frame.json','w')); print(e0,n0)
