"""OSM + LiDAR -> public/world/*. Local frame: x=east, z=south, y=metres above sea level minus BASE."""
import json, math, os, shutil, sys, time, numpy as np
from collections import defaultdict
from pyproj import Transformer
from scipy import ndimage as ndi
from rasterio.features import rasterize
from rasterio.transform import from_origin
from shapely.geometry import Polygon, LineString, MultiPolygon, box
from shapely.ops import polygonize, unary_union, linemerge
BASE=230.0
OUT=sys.argv[1] if len(sys.argv)>1 else 'public/world'; TMP='data/build'; os.makedirs(OUT,exist_ok=True); os.makedirs(TMP,exist_ok=True)  # files are written to TMP and swapped in whole at the end
F=json.load(open('data/raw/frame.json')); H=F['half']; e0,n0=F['e0'],F['n0']
T=Transformer.from_crs(4326,2169,always_xy=True)
L=lambda k: json.load(open(f'data/raw/{k}.json',encoding='utf8'))['elements']
dtm=np.load('data/raw/MNT.npy')-BASE; dsm=np.load('data/raw/MNS.npy')-BASE
N=2400
def loc(g):
    e,n=T.transform([p['lon'] for p in g],[p['lat'] for p in g]); return np.c_[np.array(e)-e0, n0-np.array(n)]
def gy(x,z):
    x=np.asarray(x,float); z=np.asarray(z,float)
    v=ndi.map_coordinates(dtm,[np.atleast_1d((z+H)/2-.5),np.atleast_1d((x+H)/2-.5)],order=1,mode='nearest')
    return v if x.ndim else v[0]
A1=from_origin(-H,H,1,1); A2=from_origin(-H,H,2,2)           # rasterio y-up => pass -z
flip=lambda P:[(float(x),float(-z)) for x,z in P]
r2=lambda a:[round(float(v),2) for v in np.asarray(a).ravel()]
dom=box(-H+4,-H+4,H-4,H-4)
def polys(el):
    """element -> list of (shapely polygon) in local coordinates"""
    if el['type']=='way':
        g=el.get('geometry') or []
        if len(g)<4 or (g[0]['lat'],g[0]['lon'])!=(g[-1]['lat'],g[-1]['lon']): return []
        p=Polygon(loc(g)).buffer(0)
    else:
        o,i=[],[]
        for m in el.get('members',[]):
            if m.get('geometry') and len(m['geometry'])>1: (i if m.get('role')=='inner' else o).append(LineString(loc(m['geometry'])))
        P=lambda ls: unary_union(list(polygonize(unary_union(ls)))) if ls else Polygon()
        p=P(o).difference(P(i))
    return [q for q in (p.geoms if hasattr(p,'geoms') else [p]) if q.geom_type=='Polygon' and q.area>1]
# ---------- buildings
B=[]
for el in L('buildings'):
    t=el.get('tags',{})
    for q in polys(el):
        if dom.contains(q) and q.area>6: B.append((el,t,q.simplify(.15)))
nd=dsm-np.repeat(np.repeat(dtm,2,0),2,1)
best=None                                                     # datum check: footprints vs LiDAR roofs
mask=rasterize([(Polygon(flip(q.exterior.coords)),1) for _,_,q in B],(4800,4800),transform=A1,dtype='uint8')
hi=(nd>2.5)
res={(dx,dz):float(hi[20:-20,20:-20][np.roll(mask,(dz,dx),(0,1))[20:-20,20:-20]>0].mean()) for dx in range(-6,7,2) for dz in range(-6,7,2)}
best=max(res,key=res.get); print('alignment: best shift',best,round(res[best],3),'at zero',round(res[(0,0)],3))
lab=rasterize([(Polygon(flip(q.exterior.coords),[flip(r.coords) for r in q.interiors]),i+1) for i,(_,_,q) in enumerate(B)],(4800,4800),transform=A1,dtype='int32')
inner=ndi.minimum_filter(lab,3)==lab
sl=ndi.find_objects(lab,max_label=len(B)); out=[]; KEEP=('name','building','building:part','building:levels','height','min_height','roof:shape','roof:material','roof:colour','building:material','building:colour','amenity','shop','tourism','historic','start_date','architect','religion','addr:street')
for i,(el,t,q) in enumerate(B):
    s=sl[i]; ring=np.array(q.exterior.coords)[:-1]
    if Polygon(ring).exterior.is_ccw: ring=ring[::-1]
    g=gy(ring[:,0],ring[:,1]); base=float(g.min()); gmax=float(g.max())
    v=np.array([])
    if s is not None:
        m=(lab[s]==i+1); mi=m&inner[s]; v=dsm[s][mi if mi.sum()>=8 else m]
    if len(v)>=4: eave,ridge=np.percentile(v,18),np.percentile(v,94); est=0
    else: eave=ridge=base+7; est=1
    if eave-gmax<2.2:
        lv=float(str(t.get('building:levels','0')).split(';')[0].replace(',','.') or 0) if str(t.get('building:levels','0')).replace('.','').isdigit() else 0
        eave=max(eave,gmax+(lv*3.1 if lv else 2.6)); ridge=max(ridge,eave); est=1
    rec=dict(i=el['id'],p=r2(ring),b=round(base,2),g=round(gmax,2),e=round(float(eave),2),r=round(float(ridge),2),a=round(q.area))
    if q.interiors: rec['h']=[r2(np.array(r.coords)[:-1]) for r in q.interiors if Polygon(r).area>4]
    if est: rec['est']=1
    tt={k:t[k] for k in KEEP if k in t}
    if tt.get('building')=='yes': del tt['building']
    if tt: rec['t']=tt
    out.append(rec)
json.dump(out,open(TMP+'/buildings.json','w',encoding='utf8'),separators=(',',':'),ensure_ascii=False)
# ---------- roads (+ bridge decks solved over the bridge graph)
W=dict(motorway=11,motorway_link=6,trunk=11,trunk_link=6,primary=9.5,primary_link=5.5,secondary=8.5,secondary_link=5.5,tertiary=7,tertiary_link=5,unclassified=6,residential=6,living_street=5.5,service=3.6,pedestrian=6,track=2.8,cycleway=2.6,footway=2.2,path=1.6,steps=2.4,rail=3.2,tram=2.8,funicular=2.6)
ways=[]; use=defaultdict(int)
for el in L('roads'):
    t=el['tags']; k=t.get('highway')or t.get('railway')
    if k not in W or t.get('area')=='yes' and k!='pedestrian' or 'geometry' not in el: continue
    w=W[k]
    try: w=min(24,max(1.2,float(t['width'].split()[0].replace(',','.'))))
    except Exception:
        if t.get('lanes','').isdigit() and k not in('service','rail','tram'): w=max(w*.6,int(t['lanes'])*3.1)
    P=loc(el['geometry']); ids=el['nodes']
    if len(ids)!=len(P): continue
    ok=(np.abs(P)<H-4).all(1); a=None                          # split at the domain edge
    for j in range(len(P)+1):
        if j<len(P) and ok[j]:
            if a is None: a=j
        elif a is not None:
            if j-a>1: ways.append(dict(el=el,t=t,k=k,w=w,P=P[a:j],ids=ids[a:j]))
            a=None
isb=lambda t:t.get('bridge','no')!='no' and '_shaft' not in t or '_stair' in t; ist=lambda t:t.get('tunnel','no')not in('no','building_passage') or '_shaft' in t
STAIRS={983299472,983299473,983299474,983299475,983299476,52094231,761553912,761553913}   # stairs from the station platforms up to the two footbridges
for w in ways:
    if w['el']['id'] in STAIRS: w['t']={**w['t'],'_stair':1}
    if w['el']['id'] in (868329928,433292708): w['t']={**w['t'],'_shaft':1}   # the vertical ride inside the Pfaffenthal lift tower, mapped as two bridge paths
ground_nodes=set(n for w in ways if not isb(w['t']) and not ist(w['t']) for n in w['ids'])
# Bridge ends: bare earth often falls into the valley before the mapped bridge starts. Take the deck height from the
# LiDAR surface there and raise the approach road to it, like a real abutment.
node_ways=defaultdict(list); bnodes=defaultdict(int); npos={}
for w in ways:
    for j,n in enumerate(w['ids']): npos[n]=w['P'][j]
    if isb(w['t']):
        for n in w['ids']: bnodes[n]+=1
    elif not ist(w['t']) and w['k']!='steps':
        for j,n in enumerate(w['ids']): node_ways[n].append((w,j))
def surf(x,z,r=1):
    i,j=int(z+H),int(x+H); q=dsm[max(0,i-r):i+r+1,max(0,j-r):j+r+1]; return float(np.median(q)),float(np.ptp(q))
# The surface model sees whole decks. Read the deck height a few metres in from each end, where parapets and slopes do not confuse it.
top_way=np.full((4800,4800),-1,'int32'); lay=lambda w:int(w['t'].get('layer','1') or 1) if w['t'].get('layer','1').lstrip('-').isdigit() else 1
bw=sorted((i for i,w in enumerate(ways) if isb(w['t'])),key=lambda i:(lay(ways[i]),ways[i]['w'])); rasterize([(LineString(flip(ways[i]['P'])).buffer(max(1.,ways[i]['w']/2-.4),cap_style=2),i) for i in bw],(4800,4800),transform=A1,out=top_way)
def walk(P,rev,mx):
    d=0.; Q=P[::-1] if rev else P
    for a,b in zip(Q,Q[1:]):
        sL=float(np.hypot(*(b-a)))
        for q in np.arange(0,sL,1.): yield d+q,*(a+(b-a)*q/max(sL,.01))
        d+=sL
        if d>mx: return
def deck_end(i,rev):
    w=ways[i]; got=[]
    for d,x,z in walk(w['P'],rev,16):
        r,c=int(z+H),int(x+H); q=dsm[r-1:r+2,c-1:c+2]
        if d>.9 and lab[r,c]==0 and np.ptp(q)<.36 and top_way[r,c]>=0 and lay(ways[top_way[r,c]])==lay(w) and np.median(q)-gy(x,z)>.5: got.append((d,float(np.median(q))))
        if len(got)==5: break
    if len(got)<3: return None
    d,v=np.array(got).T; m,c=np.polyfit(d,v,1)                  # follow the deck's own slope out to its end
    return float(min(c,np.median(v)+.1)) if np.abs(v-m*d-c).max()<.12 and abs(m)<.2 else None
def onward(w,j,step_,mx):                                      # walk away from node j, then on along the straightest ground way: (d,x,z,width)
    seen={id(w)}; d0=0.
    while True:
        P=w['P'][j:] if step_>0 else w['P'][:j+1][::-1]
        if len(P)<2: return
        for d,x,z in walk(P,False,mx-d0): yield d0+d,x,z,w['w']
        d0+=float(np.hypot(*(P[1:]-P[:-1]).T).sum()); u=P[-1]-P[-2]; n=w['ids'][-1 if step_>0 else 0]; best=None
        if d0>=mx: return
        for w2,j2 in node_ways.get(n,[]):
            for s2 in (1,-1):
                if id(w2) in seen or w2['ids'][0]==w2['ids'][-1] or not 0<=j2+s2<len(w2['P']): continue
                v=w2['P'][j2+s2]-w2['P'][j2]; c=float(u@v/max(np.hypot(*u)*np.hypot(*v),.01))
                if c>-.2 and (best is None or c>best[0]): best=(c,w2,j2,s2)
        if best is None: return
        _,w,j,step_=best; seen.add(id(w))
def crest(n):
    """A deck end drawn on the falling bank: if the path a few metres back is level and higher, that is the real deck height."""
    x,z=npos[n]; g=float(gy(x,z)); best=None
    for w,j in node_ways[n]:
        for st in (1,-1):
            pts=[(d,float(gy(px,pz))) for d,px,pz,_ in onward(w,j,st,13)]; near=[h for d,h in pts if 1<=d<=6]; far=[h for d,h in pts if 6<d<=12]
            if len(near)<3 or len(far)<4: continue
            c=max(near)
            if c-g>.35 and max(abs(h-c) for h in far)<.9 and (best is None or c>best): best=c
    if best is None: return None
    seen_=[]
    for i in bw:                                               # the surface model must not show the deck lower than that
        if n in (ways[i]['ids'][0],ways[i]['ids'][-1]):
            for d,px,pz in walk(ways[i]['P'],ways[i]['ids'][-1]==n,8):
                m,_=surf(px,pz)
                if d>1.5 and m-gy(px,pz)>1: seen_.append(m)
    return best if not seen_ or np.median(seen_)>best-.45 else None
byid=defaultdict(list)
for i,w in enumerate(ways): byid[w['el']['id']].append(i)
stair_nodes={n for w in ways if w['k']=='steps' for n in w['ids']}; force={}; bdir={}                                              # node -> known deck height; node -> direction into the bridge
for i in bw:
    w=ways[i]
    for n,a,b in ((w['ids'][0],w['P'][0],w['P'][1]),(w['ids'][-1],w['P'][-1],w['P'][-2])): u=b-a; bdir.setdefault(n,[]).append(u/max(np.hypot(*u),.01))
# Pavements and cycle lanes that share a bridge with a road lie level with it. Their mapped ends start beside the wall, metres lower.
for low,main in ((482638042,26774765),(474205154,643093752),(333423243,9278124),(768592737,9278124)):
    w=ways[byid[low][0]]; m=ways[byid[main][0]]; P=m['P']
    for k in (0,-1):
        x,z=w['P'][k]; e=min((0,-1),key=lambda e:np.hypot(*(P[e]-w['P'][k]))); ye=surf(*P[e])[0]; force[w['ids'][k]]=surf(x,z,2)[0] if surf(x,z,2)[1]<.4 else ye
force.update({ways[byid[i][0]]['ids'][k]:60.55 for i,k in ((333423243,-1),(768592737,0))})   # wall top as the surface model shows it
# The footbridges over the station tracks stand one floor up (34 to 40 steps above the platforms). They are roofed, and are reached by stairs and lifts,
# so neither bare earth nor the surface model shows their deck.
aloft=set()
for y_,ids_ in ((59.6,(942964243,983299477,217815041,1265506151,1265506152,1265506153,1265506154,1265506155)),(59.3,(761553914,))):
    for i_ in ids_:
        for n in ways[byid[i_][0]]['ids']: force[n]=y_; aloft.add(n)
aloft|={n for i_ in STAIRS|{217850507,849935833,362239330,549587590} for n in ways[byid[i_][0]]['ids']}
aloft.discard(ways[byid[362239330][0]]['ids'][0])            # its foot stands on a bump of the bank: let the ramp step level that
# Pfaffenthal lift: a level footbridge from the lift tower (its mapped tower end lies in the valley below) to the upper town
lb=ways[byid[347619032][0]]; force.update({lb['ids'][0]:77.96,lb['ids'][1]:77.8,lb['ids'][-1]:76.62})
WALLED={333423246,768592736}                                   # ramps beside the Viaduc: on a retaining wall that bare earth cuts away
# Walk along the top of the Bock casemates: mapped on the very edge, where bare earth already shows the foot of the cliff
CLIFF=((1287196542,51.6,52.4),(1287196541,52.4,53.0),(1287196540,53.0,53.0),(453737292,53.0,54.2)); force.update({ways[byid[453737295][0]]['ids'][k]:53. for k in (0,-1)})
# Beinchen, west end lies on the river bank in bare earth; the lane behind it and the far end are both at about 14 m
bn=ways[byid[39378700][0]]; force[bn['ids'][int(np.argmin(bn['P'][:,0]))]]=13.6
lift=dtm.copy(); raised=0; cgx=(np.arange(N)+.5)*2-H
centres=[]; reach=[]
def stamp(x,z,y,r,clip=()):
    centres.append((x,z)); reach.append(r-1.3)
    i0,i1=int((z-r+H)/2),int((z+r+H)/2)+1; j0,j1=int((x-r+H)/2),int((x+r+H)/2)+1; i0=max(i0,0);j0=max(j0,0)
    sub=lift[i0:i1+1,j0:j1+1]; dd=np.hypot(cgx[i0:i0+sub.shape[0]][:,None]-z,cgx[j0:j0+sub.shape[1]][None]-x); ok=dd<=r
    for ax,az,ux,uz in clip: gx_,gz_=cgx[j0:j0+sub.shape[1]][None]-ax,cgx[i0:i0+sub.shape[0]][:,None]-az; ok&=~((gx_*ux+gz_*uz>2.2)&(np.hypot(gx_,gz_)<14))   # never fill the space under the bridge itself
    np.maximum(sub,np.where(ok,y,-1e9),out=sub)
for n in [n for n in bnodes if n in node_ways and n not in aloft]:
    x,z=npos[n]; y,rg=surf(x,z); g=float(gy(x,z)); known=n in force
    if known: y=force[n]
    elif not 1.2<y-g<16 or rg>1.2:                             # trees and roofs are rough, decks are flat
        c=[v for v in (deck_end(i,ways[i]['ids'][-1]==n) for i in bw if n in (ways[i]['ids'][0],ways[i]['ids'][-1])) if v is not None]
        k=crest(n)
        if (not c or max(c)<g+.5) and k is not None: c=[k]
        if not c or not .3<max(c)-g<16: continue
        y=max(c); print('  deck end from surface model:',[ways[i]['el']['id'] for i in bw if n in ways[i]['ids']],np.round((x,z)),round(g,1),'->',round(y,1))
    clip=[(x,z,u[0],u[1]) for u in bdir.get(n,[])]
    for w,j in node_ways[n]:
        for step_ in (1,-1):
            wall=w['el']['id'] in WALLED; path=[]; end=None
            if w['ids'][0]==w['ids'][-1]: continue             # the outline of a square, not a way out
            for d,px,pz,pw in onward(w,j,step_,130 if wall else 60):
                path.append((d,px,pz,pw))
                if d>.5 and (np.hypot(*(np.array((px,pz))-npos[w['ids'][-1 if step_>0 else 0]]))<1.1 if wall else gy(px,pz)>=y-.35-.06*d): end=path[-1]; break
            if end is None or end[0]<.5: continue
            ye=float(gy(end[1],end[2]))
            for dd_,px,pz,pw in path: stamp(px,pz,y+(ye-y)*dd_/end[0],pw/2+2.2,clip)
            raised+=1; force[n]=y
for i_,ya,yb in CLIFF:
    P=ways[byid[i_][0]]['P']; q=list(walk(P,False,99)); [stamp(px,pz,ya+(yb-ya)*d/max(q[-1][0],1),2.6) for d,px,pz in q]
print('raised approaches:',raised,'max fill',round(float((lift-dtm).max()),1),'m, cells',int((lift-dtm>.3).sum()))
def link(a,b,reach_=9.5):                                     # pave the gap between two ways that run side by side at the same level
    Q=list(walk(ways[b]['P'],False,1e9)); xy=np.array([q[1:] for q in Q])
    for d,x,z in walk(ways[a]['P'],False,1e9):
        dd=np.hypot(xy[:,0]-x,xy[:,1]-z); k=int(dd.argmin())
        if dd[k]>reach_: continue
        read=lambda px,pz: float(ndi.map_coordinates(lift,[[(pz+H)/2-.5],[(px+H)/2-.5]],order=1)[0])
        ya,yb=read(x,z),read(*xy[k])
        if abs(ya-yb)>1.5: continue
        for t in np.arange(0,1.01,1/max(1,dd[k])): px,pz=x+(xy[k][0]-x)*t,z+(xy[k][1]-z)*t; stamp(px,pz,ya+(yb-ya)*t-.03,1.5); paved.append((px,pz))
paved=[]; cyc=byid[768592736][0]; link(cyc,byid[333423246][0])
for i_ in (739744837,50012022,353420219,52542577):
    for j_ in byid[i_]: link(cyc,j_,7.5)
# A path that runs along the foot of a raised approach, or under the bridge, keeps its own ground
from scipy.spatial import cKDTree
ctree=cKDTree(np.array(centres)); top_nodes={n for w in ways if not ist(w['t']) for n,p_ in zip(w['ids'],w['P']) if ctree.query(p_)[0]<.8}; kept=0
for w in ways:
    if isb(w['t']) or ist(w['t']) or top_nodes&set(w['ids']): continue
    for d,x,z in walk(w['P'],False,1e9):
        if ctree.query((x,z))[0]>9: continue
        r=w['w']/2+1.2; i0,j0=max(0,int((z-r+H)/2)),max(0,int((x-r+H)/2))
        for i in range(i0,min(N,i0+int(r)+2)):
            for j in range(j0,min(N,j0+int(r)+2)):
                e=float(np.hypot(cgx[j]-x,cgx[i]-z))
                if e<=r and lift[i,j]-dtm[i,j]>.4 and e<(q:=ctree.query((cgx[j],cgx[i])))[0] and q[0]>reach[q[1]]: lift[i,j]=dtm[i,j]; kept+=1
print('cells kept low for paths beside raised approaches:',kept)
dtm[:]=lift
# Ramps: where the ground beside a bridge end is still steeper than a street can be, cut and fill the approach to an even grade.
# Banks that stay steep for more than 45 m, or need more than 3 m of earthwork, are real slopes and are left alone.
def even(pts,r,clip):                                         # set the ground along a line of (x,z,y)
    Q=np.array(pts); i0,i1=max(0,int((Q[:,1].min()-r+H)/2)),int((Q[:,1].max()+r+H)/2)+2; j0,j1=max(0,int((Q[:,0].min()-r+H)/2)),int((Q[:,0].max()+r+H)/2)+2
    sub=dtm[i0:i1,j0:j1]; X=cgx[j0:j0+sub.shape[1]][None,:,None]-Q[:,0]; Z=cgx[i0:i0+sub.shape[0]][:,None,None]-Q[:,1]; D=np.hypot(X,Z); k=D.argmin(2); ok=D.min(2)<=r
    for ax,az,ux,uz in clip: gx_,gz_=cgx[j0:j0+sub.shape[1]][None]-ax,cgx[i0:i0+sub.shape[0]][:,None]-az; ok&=~(gx_*ux+gz_*uz>2.2)
    sub[ok]=Q[k,2][ok]
ramps=[]
for n in [n for n in bnodes if n in node_ways and n not in aloft]:
    x,z=npos[n]; y=force.get(n,float(gy(x,z))); clip=[(x,z,u[0],u[1]) for u in bdir.get(n,[])]
    for w,j in node_ways[n]:
        gmax=.09 if w['k']=='rail' else .15
        for step_ in (1,-1):
            pts=[(d,px,pz,float(gy(px,pz))) for d,px,pz,_ in onward(w,j,step_,45)]
            if w['el']['id']==51768373 or len(pts)<4 or not any(1.5<d<14 and abs(h-y)/d>gmax+.03 for d,_,_,h in pts): continue
            e=next((k for k,(d,_,_,h) in enumerate(pts) if d>3 and abs(h-y)<=gmax*d and all(abs(h2-h)<=.25*(d2-d)+.15 for d2,_,_,h2 in pts[k+1:k+5])),None)
            if e is None: ramps.append((w['el']['id'],'left steep',(round(x),round(z)))); continue
            q=[(px,pz,y+(pts[e][3]-y)*d/pts[e][0]) for d,px,pz,_ in pts[:e+1]]; work=max(abs(a[2]-b[3]) for a,b in zip(q,pts))
            if work>3: ramps.append((w['el']['id'],'left, work %.1f'%work,(round(x),round(z)))); continue
            even(q,w['w']/2+1.6,clip); ramps.append((w['el']['id'],'graded %.0f m, work %.1f'%(pts[e][0],work),(round(x),round(z))))
for q in ramps: print('  ramp',*q)
fy={}
for sel,name in ((isb,'bridge'),(ist,'tunnel')):
    adj=defaultdict(list); pos={}
    for w in ways:
        if not sel(w['t']): continue
        for a,b,p,q in zip(w['ids'],w['ids'][1:],w['P'],w['P'][1:]):
            d=max(.3,float(np.hypot(*(p-q)))); adj[a].append((b,1/d)); adj[b].append((a,1/d)); pos[a]=p; pos[b]=q
    y={n:float(gy(*pos[n])) for n in adj}; fix={n for n in adj if n in ground_nodes or len(adj[n])==1}
    if name=='bridge':
        y.update({n:v for n,v in force.items() if n in adj})
        for n in adj:                                          # a dead end is a door or a lift landing: level with the deck, not down on the valley floor
            if len(adj[n])==1 and n not in ground_nodes and n not in force and n not in stair_nodes: fix.discard(n)
        fix|=set(force)&set(adj)
    if name=='bridge':                                         # stairs joining mid-span must not pin the deck to the valley floor
        for n in list(fix):
            i,j=int(pos[n][1]+H),int(pos[n][0]+H)
            if len(adj[n])>1 and n not in force and np.median(nd[max(0,i-1):i+2,max(0,j-1):j+2])>3: fix.discard(n)
        seen=set()                                             # every connected deck keeps at least one anchor
        for n0_ in adj:
            if n0_ in seen: continue
            st,comp=[n0_],[]; seen.add(n0_)
            while st:
                a=st.pop(); comp.append(a)
                for m,_ in adj[a]:
                    if m not in seen: seen.add(m); st.append(m)
            if not fix&set(comp): fix|={m for m in comp if m in ground_nodes or len(adj[m])==1} or {comp[0]}
    free=[n for n in adj if n not in fix]
    if free:
        from scipy.sparse import lil_matrix; from scipy.sparse.linalg import spsolve
        ix={n:i for i,n in enumerate(free)}; M=lil_matrix((len(free),)*2); rhs=np.zeros(len(free))
        for n in free:
            i=ix[n]; M[i,i]=sum(c for _,c in adj[n])+1e-9
            for m,c in adj[n]:
                if m in ix: M[i,ix[m]]-=c
                else: rhs[i]+=c*y[m]
        s=spsolve(M.tocsr(),rhs); y.update({n:float(s[ix[n]]) for n in free})
    for n in adj: fy[(name,n)]=y[n]
# a deck that dips under a bump of its own bank gets the bump cut away
cut=0; groundroads=rasterize([(LineString(flip(w['P'])).buffer(w['w']/2+.7),i) for i,w in enumerate(ways) if not isb(w['t']) and not ist(w['t'])],(N,N),transform=A2,fill=-1,dtype='int32'); before=dtm.copy()
for w in ways:
    if not isb(w['t']): continue
    P=w['P']; Y=[fy[('bridge',n)] for n in w['ids']]; S=np.r_[0,np.cumsum(np.hypot(*(P[1:]-P[:-1]).T))]; r=w['w']/2+1.5; D=np.linspace(0,S[-1],max(3,int(S[-1]/.5))); qx,qz,qy=(np.interp(D,S,v) for v in (P[:,0],P[:,1],Y)); E=np.minimum(D,S[-1]-D)
    for i0 in range(max(0,int((qz.min()-r+H)/2)),min(N,int((qz.max()+r+H)/2)+1)):
        near_=np.nonzero(np.abs(qz-cgx[i0])<=r)[0]
        if not len(near_): continue
        for j0 in range(max(0,int((qx[near_].min()-r+H)/2)),min(N,int((qx[near_].max()+r+H)/2)+1)):
            dd=np.hypot(qx-cgx[j0],qz-cgx[i0]); k=int(dd.argmin())
            if dd[k]>r or k in (0,len(D)-1) and w['ids'][0 if k==0 else -1] in ground_nodes: continue
            y=qy[k]-.12*min(1,E[k]/2.5)
            if y<dtm[i0,j0]<y+3.2 and (E[k]<4 or dtm[i0,j0]<y+.8 or groundroads[i0,j0]<0 or set(ways[groundroads[i0,j0]]['ids'])&set(w['ids'])): dtm[i0,j0]=y
print('bank cells cut under decks:',int((before-dtm>.02).sum()),'deepest',round(float((before-dtm).max()),1))
# Steps in streets. Bare earth drops a street that stands on a vault or an archway into the hole below it, heaps earth into arched passages, and shows a
# wall that a street only skirts as a step across it. Follow the surface model where it shows the carriageway, clear the passages, ease what is left.
RAIL=('rail','tram','funicular'); CARRIAGE=('motorway','trunk','primary','secondary','tertiary','unclassified','residential','living_street','service','pedestrian','cycleway','motorway_link','trunk_link','primary_link','secondary_link','tertiary_link'); pinned=set(bnodes)|{n for w in ways if ist(w['t']) for n in w['ids']}; pin=cKDTree(np.array([npos[n] for n in pinned if n in npos]))
def line(w):                                                   # samples every metre: x, z, distance
    P=w['P']; S=np.r_[0,np.cumsum(np.hypot(*(P[1:]-P[:-1]).T))]; D=np.linspace(0,S[-1],max(2,int(round(S[-1]))+1)); return np.interp(D,S,P[:,0]),np.interp(D,S,P[:,1]),D,S
def spans(flag):                                               # runs of True as (first,last)
    e=np.flatnonzero(np.diff(np.r_[0,flag.astype(int),0])); return list(zip(e[::2],e[1::2]-1))
walked=[w for w in ways if not isb(w['t']) and not ist(w['t']) and w['k'] not in RAIL and w['t'].get('area')!='yes']; stepped=[]; before=dtm.copy()
wx,wz,wi=(np.concatenate(c) for c in zip(*[(x,z,np.full(len(x),i)) for i,w in enumerate(walked) for x,z,_,_ in [line(w)]])); wtree=cKDTree(np.c_[wx,wz])
dx_,dz_,di=(np.concatenate(c) for c in zip(*[(x,z,np.full(len(x),i)) for i in bw for x,z,_,_ in [line(ways[i])]])); dtree=cKDTree(np.c_[dx_,dz_])
for turn in range(3):
    for i,w in enumerate(walked):
        if w['k']=='steps': continue
        x,z,D,S=line(w); h=gy(x,z); jump=np.abs(np.diff(h))>.55
        if len(h)<4 or not jump.any(): continue
        t=h.copy(); yl=np.interp(D,S,gy(w['P'][:,0],w['P'][:,1])); near_=np.zeros(len(h),bool)
        if w['t'].get('tunnel')=='building_passage' or w['t'].get('covered','no')!='no': t=np.where(t>yl+.4,yl,t)
        elif w['k'] in CARRIAGE:                               # carried over a hole: flat, and where the mapped line expects it
            q=[surf(a,b) for a,b in zip(x,z)]; sy=ndi.median_filter(np.array([v for v,_ in q]),9); on=(sy-h>1.5)&(np.abs(sy-yl)<1.8)&(ndi.median_filter(np.array([r for _,r in q]),9)<.8)
            on=ndi.binary_closing(np.r_[np.zeros(6,bool),on,np.zeros(6,bool)],iterations=5)[6:-6]
            for a,b in spans(on):
                if b-a>5: t[a:b+1]=sy[a:b+1]
        k=.26; g=np.abs(D[:,None]-D[None])*k; e=((t[None]-g).max(1)+(t[None]+g).min(1))/2        # the gentlest line between the two envelopes
        pd=pin.query(np.c_[x,z])[0]; held=np.flatnonzero(pd<.7)
        for p in held: e=np.clip(e,h[p]-.3*np.abs(D-D[p]),h[p]+.3*np.abs(D-D[p]))                    # a bridge end or tunnel mouth stays where it is
        bad=np.flatnonzero((np.abs(np.diff(t))>.55)|(np.abs(np.diff(h))>.55)); todo=np.zeros(len(h),bool)
        for a,b in spans(np.abs(e-h)>.06):
            if ((bad>=a-1)&(bad<=b+1)).any(): todo[a:b+1]=True
        filled=np.abs(t-h)>.4; ease_=(4.7 if len(held) else 3.2) if w['k'] in CARRIAGE else 1.7; hard=np.abs(e-t)>ease_; known=np.abs(t-h)>.4
        for a,b in spans(todo):
            if hard[a:b+1].any() and not filled[a:b+1].any(): todo[a:b+1]=False                    # a real cliff: leave it
        todo&=(pd>.7)&((pd>2.5)|(len(held)>0))
        if not todo.any(): continue
        r=w['w']/2+(3.4 if (known&(t>h)).any() and w['k'] in CARRIAGE else 1.3); lt=cKDTree(np.c_[x,z]); cells={}
        for a in np.flatnonzero(todo):
            for ii in range(max(0,int((z[a]-r+H)/2)),min(N,int((z[a]+r+H)/2)+1)):
                for jj in range(max(0,int((x[a]-r+H)/2)),min(N,int((x[a]+r+H)/2)+1)): cells[ii,jj]=1
        ids=set(w['ids'])
        for ii,jj in cells:
            c=(cgx[jj],cgx[ii]); d,a=lt.query(c)
            if d>r or not todo[a] or d>w['w']/2+1.3 and not (known[a] and t[a]>h[a]): continue
            if any(not ids&set(ways[di[m]]['ids']) and np.hypot(dx_[m]-c[0],dz_[m]-c[1])<ways[di[m]]['w']/2+1.4 for m in dtree.query_ball_point(c,8)): continue   # the ends of a bridge that only passes by
            o=[m for m in wtree.query_ball_point(c,3.2) if wi[m]!=i and np.hypot(wx[m]-c[0],wz[m]-c[1])<min(d,walked[wi[m]]['w']/2+.8) and not ids&set(walked[wi[m]]['ids'])]
            if abs(e[a]-dtm[ii,jj])>(12.5 if known[a] else ease_+.6): continue                              # the bank beside a path is not the path
            if any(abs(before[int((wz[m]+H)/2),int((wx[m]+H)/2)]-e[a])>1 for m in o): continue       # another street on its own level
            dtm[ii,jj]=e[a]
        stepped.append((w['el']['id'],turn,round(float(np.abs(np.diff(h)).max()),1),round(float(np.abs(np.diff(gy(x,z))).max()),1)))
print('streets with steps eased:',len({a for a,*_ in stepped}),'cells',int((np.abs(before-dtm)>.02).sum()),'max fill/cut',round(float((dtm-before).max()),1),round(float((before-dtm).max()),1))
for q in stepped: print('  step',*q)
assert np.isfinite(dtm).all() and all(np.isfinite(v) for v in fy.values())
nid={}; R=[]
for w in ways:
    t=w['t']; b,u=isb(t),ist(t); P=w['P']
    Y=[fy[('bridge' if b else 'tunnel',n)] if b or u else float(v) for n,v in zip(w['ids'],gy(P[:,0],P[:,1]))]
    PP=np.c_[P[:,0],Y,P[:,1]]
    r=dict(i=w['el']['id'],k=w['k'],w=round(w['w'],1),p=r2(PP),n=[nid.setdefault(n,len(nid)) for n in w['ids']])
    if b:r['bridge']=1
    if u:r['tunnel']=1
    if t.get('tunnel')=='building_passage' or t.get('covered','no')!='no':r['passage']=1
    for k in('name','surface','oneway','layer','lanes','maxspeed','cycleway','bicycle','sidewalk','service','area','incline','step_count'):
        if k in t:r[k]=t[k]
    R.append(r)
json.dump(R,open(TMP+'/roads.json','w',encoding='utf8'),separators=(',',':'),ensure_ascii=False)
# ---------- areas / lines
def akind(t):
    if t.get('natural')=='water' or t.get('waterway')in('riverbank','dock') or t.get('landuse') in('basin','reservoir'): return'water'
    if t.get('natural')=='wood' or t.get('landuse')=='forest': return'forest'
    if t.get('natural')=='scrub': return'scrub'
    if t.get('leisure') in('pitch','playground','park','garden'): return t['leisure']
    if t.get('landuse') in('grass','village_green','meadow','farmland','allotments','cemetery','construction','railway','industrial','orchard','vineyard','flowerbed'): return{'village_green':'grass'}.get(t['landuse'],t['landuse'])
    if t.get('natural')=='grassland': return'meadow'
    if t.get('man_made')=='bridge': return'bridge'
    if t.get('historic') and t.get('building') is None: return'historic'
    if t.get('place')=='square': return'square'
AR=[];LN=[]
for el in L('areas'):
    t=el.get('tags',{}); lk=t.get('barrier') or t.get('waterway') or(t.get('natural')if t.get('natural')=='cliff'else None)
    if lk and el['type']=='way' and lk not in('riverbank','dock','kerb'):
        P=loc(el['geometry']); P=P[(np.abs(P)<H-4).all(1)]
        if len(P)>1: LN.append(dict(i=el['id'],k=lk,p=r2(np.c_[P[:,0],gy(P[:,0],P[:,1]),P[:,1]]),**({'name':t['name']}if'name'in t else{}),**({'tunnel':1}if t.get('tunnel','no')!='no'else{}),**({'height':t['height']}if'height'in t else{})))
        continue
    k=akind(t)
    if not k: continue
    for q in polys(el):
        q=q.intersection(dom)
        for s in(q.geoms if hasattr(q,'geoms')else[q]):
            if s.geom_type!='Polygon' or s.area<8: continue
            c=np.array(s.exterior.coords)[:-1]; a=dict(i=el['id'],k=k,p=r2(c),y=round(float(np.percentile(gy(c[:,0],c[:,1]),10)),2),a=round(s.area))
            if s.interiors:a['h']=[r2(np.array(r.coords)[:-1])for r in s.interiors]
            for f in('name','sport','historic','surface'):
                if f in t:a[f]=t[f]
            AR.append(a)
json.dump(dict(areas=AR,lines=LN),open(TMP+'/areas.json','w',encoding='utf8'),separators=(',',':'),ensure_ascii=False)
# ---------- points
PT=[];tr=[]
for el in L('points'):
    t=el['tags']; x,z=loc([el])[0]
    if abs(x)>H-4 or abs(z)>H-4: continue
    if t.get('natural')=='tree': tr.append((x,z,t.get('leaf_type','')=='needleleaved')); continue
    for g in('amenity','shop','highway','railway','tourism','historic','place'):
        if g in t:
            r=dict(k=g,v=t[g],x=round(x,2),y=round(float(gy(x,z)),2),z=round(z,2))
            for f in('name','cuisine','capacity','ref','network','direction','artwork_type'):
                if f in t:r[f]=t[f]
            PT.append(r);break
json.dump(PT,open(TMP+'/points.json','w',encoding='utf8'),separators=(',',':'),ensure_ascii=False)
# ---------- landcover raster, 2 m, painter's order (also a road mask for tree filtering)
C=dict(urban=0,grass=1,forest=2,water=3,asphalt=4,pavement=5,cobble=6,rock=7,farmland=8,pitch=9,rail=10,garden=11,dirt=12,building=13)
sh=[]; am=dict(farmland='farmland',industrial='urban',railway='rail',construction='dirt',cemetery='grass',meadow='grass',grass='grass',park='grass',garden='garden',flowerbed='garden',allotments='garden',orchard='grass',vineyard='farmland',scrub='forest',forest='forest',playground='dirt',pitch='pitch',square='cobble',water='water')
for k in am:
    for a in AR:
        if a['k']==k: sh.append((Polygon(np.array(a['p']).reshape(-1,2),[np.array(h).reshape(-1,2)for h in a.get('h',[])]),C[am[k]]))
def strip(ks,c,grow=0):
    for r in R:
        if r['k']in ks and not r.get('bridge') and not r.get('tunnel'):
            p=np.array(r['p']).reshape(-1,3)[:,[0,2]]; g=LineString(p).buffer(r['w']/2+grow,cap_style=1)
            if r.get('area')and len(p)>3: g=Polygon(p).buffer(0)
            if not g.is_empty: sh.append((g,C['cobble']if r.get('surface')in('sett','cobblestone','paving_stones','unhewn_cobblestone')and c!='rail'else C[c]))
cars=('motorway','trunk','primary','secondary','tertiary','unclassified','residential','living_street','motorway_link','trunk_link','primary_link','secondary_link','tertiary_link')
strip(('track','path'),'dirt');strip(cars[3:],'pavement',2.2);strip(cars[:4],'pavement',2.6);strip(('footway','steps'),'pavement');strip(('cycleway',),'asphalt');strip(('pedestrian',),'cobble');strip(('rail',),'rail',.6);strip(('service',)+cars,'asphalt')
gz,gx=np.gradient(ndi.gaussian_filter(dtm,.7),2); steep=np.hypot(gx,gz)
from shapely.affinity import scale
ff=lambda g: scale(g,1,-1,origin=(0,0))
lc=rasterize([(ff(g),c)for g,c in sh],(N,N),transform=A2,fill=0,dtype='uint8')
bm=rasterize([(ff(q),1)for _,_,q in B],(N,N),transform=A2,fill=0,dtype='uint8')
# unmapped ground away from buildings is green; steep ground is rock/forest floor
far=ndi.distance_transform_edt(bm==0)*2; lc[(lc==0)&(far>9)]=C['grass']; lc[(steep>1.25)&np.isin(lc,(0,1,2,11,12))]=C['rock']; lc[bm>0]=C['building']
# Place d'Armes is paved from wall to wall, but the map has no area for it, only the ways round it
q=lc[int((500+H)/2):int((562+H)/2),int((-1024+H)/2):int((-940+H)/2)]; q[np.isin(q,(0,1))]=C['cobble']
for px,pz in paved:
    i_,j_=int((pz+H)/2),int((px+H)/2)
    if lc[i_,j_] in (0,1,2,7,11,12): lc[i_,j_]=C['pavement']
lc.tofile(TMP+'/landcover.bin')
q=np.clip(np.round(dtm*100),0,65535).astype('<u2'); q.tofile(TMP+'/terrain.bin')
# ---------- trees: mapped + LiDAR crown maxima
bm1=ndi.binary_dilation(mask,iterations=2); rm=rasterize([(ff(LineString(np.array(r['p']).reshape(-1,3)[:,[0,2]]).buffer(max(2.2,r['w']/2+.3))),1)for r in R if not r.get('tunnel') and (r['k']in cars or r['k'] in('rail','tram','service','pedestrian') or r.get('bridge'))],(4800,4800),transform=A1,dtype='uint8')
nn=ndi.gaussian_filter(np.where(bm1,0,nd),1.0); pk=(ndi.maximum_filter(nn,7)==nn)&(nn>3.5)&(nn<42)&~bm1&(rm==0)
rough=ndi.generic_laplace(nd.astype('f4'),lambda a,ax,o,m,c:ndi.correlate1d(a,[1,-2,1],ax,o,m,c)); rough=ndi.uniform_filter(np.abs(rough),5); pk&=rough>.6   # vegetation is noisy, decks/roofs are not
zi,xi=np.nonzero(pk); X=xi+.5-H; Z=zi+.5-H; HH=nn[zi,xi]
from scipy.spatial import cKDTree
tr=np.array(tr,float); ti=np.clip((tr[:,:2]+H).astype(int),0,4799); th=ndi.maximum_filter(nn,5)[ti[:,1],ti[:,0]]; th=np.where(th<3.5,6,np.clip(th,4,32))
d,_=cKDTree(tr[:,:2]).query(np.c_[X,Z]); k=d>5; X,Z,HH=X[k],Z[k],HH[k]
allx=np.r_[tr[:,0],X];allz=np.r_[tr[:,1],Z];hh=np.r_[th,HH]; fl=np.r_[tr[:,2]+2,np.zeros(len(X))]   # bit0 needle, bit1 mapped street tree
o=np.stack([np.round(allx*10),np.round(allz*10),np.round(hh*10),fl],1).astype('<i2'); o.tofile(TMP+'/trees.bin')
meta=dict(half=H,cell=2,n=N,base=BASE,terrainScale=.01,landcover=C,trees=len(o),origin=dict(lon=6.143,lat=49.616),counts=dict(buildings=len(out),roads=len(R),areas=len(AR),lines=len(LN),points=len(PT)))
json.dump(meta,open(TMP+'/meta.json','w'),indent=1); print(meta)
br=[r for r in R if r.get('bridge')and r.get('name')]; 
for nme in('Pont Adolphe','Pont Grande-Duchesse Charlotte','Passerelle','Avenue de la Gare','Boulevard Robert Schuman'):
    for r in br:
        if nme.lower()in r['name'].lower(): P=np.array(r['p']).reshape(-1,3); print(r['name'],r['k'],P[0],P[-1],'ground below',gy(P[:,0],P[:,2]).min().round(1)); break
names=defaultdict(int)
for r in br:names[r['name']]+=1
print(dict(names)); print('roof kinds: pitched',sum(o['r']-o['e']>1.8 for o in out),'est',sum('est'in o for o in out))
from PIL import Image
pal=np.array([[170,165,158],[120,160,80],[60,100,50],[70,120,170],[70,70,75],[190,185,175],[200,180,150],[140,125,110],[200,190,120],[80,170,90],[110,90,80],[150,180,100],[160,130,90],[200,90,70]],'u1')
hs=np.clip(.75+(gx-gz)*.4,.3,1.3)[...,None]; im=np.clip(pal[lc]*hs,0,255).astype('u1'); Image.fromarray(im).resize((1200,1200)).save('data/preview.png' if len(sys.argv)<2 else OUT+'/../preview.png')
for f in os.listdir(TMP):
    for k in range(20):
        try: os.replace(TMP+'/'+f,OUT+'/'+f); break
        except PermissionError: time.sleep(.1)                 # somebody is reading it right now
    else: shutil.copyfile(TMP+'/'+f,OUT+'/'+f); os.remove(TMP+'/'+f)   # held open for a long time (a dev server): write through instead

