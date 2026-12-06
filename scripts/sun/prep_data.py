import json, math, sys
import pyarrow.parquet as pq
from shapely import wkb
from shapely.geometry import Polygon, MultiPolygon, LineString, MultiLineString
LAT0, LON0 = 40.7210, -73.9860
KX = math.cos(math.radians(LAT0))*111320.0; KY = 110574.0
def P(lon,lat): return ((lon-LON0)*KX, (lat-LAT0)*KY)
def q(v): return int(round(v*10))  # decimeters
out = sys.argv[1]
# buildings
B=[]; noh=0
for r in pq.read_table('/tmp/dl/ov/les.parquet').to_pylist():
    g = wkb.loads(r['geometry'])
    h = r['height']
    est = 0
    if h is None:
        h = (r['num_floors']*3.2) if r['num_floors'] else 12.0; est = 1; noh+=1
    polys = [g] if isinstance(g, Polygon) else (list(g.geoms) if isinstance(g, MultiPolygon) else [])
    for p in polys:
        p = p.simplify(0.0000035)  # ~0.3 m
        pts = [P(x,y) for x,y in list(p.exterior.coords)[:-1]]
        if len(pts) < 3: continue
        flat=[]; px=py=0
        for x,y in pts:
            ix,iy=q(x),q(y); flat += [ix-px, iy-py]; px,py=ix,iy
        B.append([q(h), est] + flat)
json.dump(B, open(out+'/buildings.json','w'), separators=(',',':'))
print('buildings', len(B), 'noheight', noh)
# trees
c = json.load(open('/tmp/dl/dash/data/census.json'))
sp = {}; T=[]
for r in c:
    if r['status'] not in ('Full',): continue
    try: lat=float(r['latitude']); lon=float(r['longitude']); d=float(r['tree_dbh'] or 0)
    except: continue
    name = (r['spc_common'] or 'Unknown').strip()
    name = name[0].upper()+name[1:] if name else 'Unknown'
    i = sp.setdefault(name, len(sp))
    x,y = P(lon,lat)
    T.append([q(x), q(y), int(round(d)), i, 1 if r['tree_type']=='street' else 0, r['tree_id']])
json.dump({'species': list(sp), 'trees': T}, open(out+'/trees.json','w'), separators=(',',':'))
print('trees', len(T))
# streets & parks
S=[]
for r in pq.read_table('/tmp/dl/ov/seg.parquet').to_pylist():
    if r['subtype']!='road' or r['class'] not in ('residential','primary','secondary','tertiary','trunk','motorway','unclassified','living_street','pedestrian'): continue
    g = wkb.loads(r['geometry'])
    nm = (r['names'] or {}).get('primary') if r['names'] else None
    pts=[P(x,y) for x,y in g.coords]
    flat=[]; px=py=0
    for x,y in pts:
        ix,iy=round(x),round(y); flat += [ix-px, iy-py]; px,py=ix,iy
    S.append([nm or '', {'motorway':3,'trunk':3,'primary':2,'secondary':2}.get(r['class'],1)] + flat)
G=[]
for r in pq.read_table('/tmp/dl/ov/lu.parquet').to_pylist():
    if r['subtype'] not in ('park','horticulture','managed','recreation'): continue
    g = wkb.loads(r['geometry'])
    polys = [g] if isinstance(g, Polygon) else (list(g.geoms) if isinstance(g, MultiPolygon) else [])
    for p in polys:
        p=p.simplify(0.00001)
        pts=[P(x,y) for x,y in list(p.exterior.coords)[:-1]]
        if len(pts)<3: continue
        flat=[]; px=py=0
        for x,y in pts:
            ix,iy=round(x),round(y); flat += [ix-px, iy-py]; px,py=ix,iy
        G.append([1 if r['subtype']=='park' else 0]+flat)
W=[]
for r in pq.read_table('/tmp/dl/ov/water.parquet').to_pylist():
    g = wkb.loads(r['geometry'])
    polys = [g] if isinstance(g, Polygon) else (list(g.geoms) if isinstance(g, MultiPolygon) else [])
    for p in polys:
        p=p.simplify(0.00002)
        pts=[P(x,y) for x,y in list(p.exterior.coords)[:-1]]
        if len(pts)<3: continue
        flat=[]; px=py=0
        for x,y in pts:
            ix,iy=round(x),round(y); flat += [ix-px, iy-py]; px,py=ix,iy
        W.append(flat)
json.dump({'streets':S,'green':G,'water':W}, open(out+'/base.json','w'), separators=(',',':'))
print('streets',len(S),'green',len(G),'water',len(W))
