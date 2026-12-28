"""대구시 전체의 높이 지도와 바닥 지도를 만든다.

사용법: python build_city.py <원본 폴더> <public 폴더>   (필요: pillow, numpy, shapely, osmium)
원본 폴더: terr/<x>_<y>.png (AWS Terrarium 타일, 확대 12단계), kr.osm.pbf (Geofabrik 한국 OSM)
"""
import json, math, sys
from pathlib import Path
import numpy as np
import osmium
from osmium.filter import KeyFilter
from PIL import Image
from shapely import wkb
from shapely.geometry import mapping, shape as read_shape
from shapely.ops import unary_union
from shapely.prepared import prep

raw, data = Path(sys.argv[1]), Path(sys.argv[2]) / 'data'
LAT, LON = 35.843, 128.588 # 화면 좌표의 가운데
KM_LAT = math.pi / 180 * 6371
KM_LON = KM_LAT * math.cos(math.radians(LAT))
CELL, Z = 0.0625, 12 # 지형 점 사이의 간격(km), 타일 확대 단계

districts = json.loads((data / 'daegu-districts.geojson').read_text())['features']
city = unary_union([read_shape(f['geometry']).buffer(0) for f in districts])
W, S, E, N = city.bounds

# 1. 높이 지도: 그림의 한 점이 지형 모형의 점 하나다. 대구를 둘러싼 네모 안을 CELL 간격으로 잰다
x0, x1 = math.floor((W - LON) * KM_LON / CELL) - 2, math.ceil((E - LON) * KM_LON / CELL) + 2
z0, z1 = math.floor((LAT - N) * KM_LAT / CELL) - 2, math.ceil((LAT - S) * KM_LAT / CELL) + 2
n = 2**Z * 256
px = lambda lon: (lon + 180) / 360 * n
py = lambda lat: (1 - np.arcsinh(np.tan(np.radians(lat))) / math.pi) / 2 * n
xs, ys = px(LON + np.arange(x0, x1 + 1) * CELL / KM_LON), py(LAT - np.arange(z0, z1 + 1) * CELL / KM_LAT)
tx0, tx1, ty0, ty1 = int(xs.min() // 256), int(xs.max() // 256), int(ys.min() // 256), int(ys.max() // 256)
mosaic = np.zeros(((ty1 - ty0 + 1) * 256, (tx1 - tx0 + 1) * 256))
for x in range(tx0, tx1 + 1):
    for y in range(ty0, ty1 + 1):
        t = np.asarray(Image.open(raw / f'terr/{x}_{y}.png').convert('RGB')).astype(float)
        mosaic[(y - ty0) * 256:(y - ty0 + 1) * 256, (x - tx0) * 256:(x - tx0 + 1) * 256] = t[..., 0] * 256 + t[..., 1] + t[..., 2] / 256 - 32768
# 주변보다 크게 튀는 점은 원본 오류라서 둘레의 중간값으로 바꾼다
pad = np.pad(mosaic, 3, mode='edge')
around = np.median(np.stack([pad[3 + b:pad.shape[0] - 3 + b, 3 + a:pad.shape[1] - 3 + a] for b in (-3, 0, 3) for a in (-3, 0, 3)]), axis=0)
bad = np.abs(mosaic - around) > 90
mosaic[bad] = around[bad]
u, v = xs - tx0 * 256 - 0.5, ys - ty0 * 256 - 0.5
i, j = np.floor(u).astype(int), np.floor(v).astype(int)
a, b = (u - i)[None, :], (v - j)[:, None]
g = lambda dj, di: mosaic[np.ix_(j + dj, i + di)]
h = (g(0, 0) * (1 - a) + g(0, 1) * a) * (1 - b) + (g(1, 0) * (1 - a) + g(1, 1) * a) * b
code = np.round((h + 32768) * 4).astype(np.int64) * 64 # 0.25m 단위로 적어 파일을 줄인다
Image.fromarray(np.stack([code >> 16, (code >> 8) & 255, code & 255], -1).astype(np.uint8)).save(data / 'daegu-terrain.png', optimize=True)
(data / 'daegu-terrain.json').write_text(json.dumps({'encoding': 'terrarium', 'center': [LON, LAT], 'cellKm': CELL, 'x0': x0, 'z0': z0, 'width': len(xs), 'height': len(ys)}))
print('높이', round(h.min()), '~', round(h.max()), 'm, 점', h.shape, '고친 점', int(bad.sum()), (data / 'daegu-terrain.png').stat().st_size // 1024, 'KB')

# 2. 바닥 지도: 도로, 숲과 공원, 하천
area = city.buffer(0.001).simplify(0.0003) # 경계선 위의 길이 잘리지 않게 조금 넓힌다
near = prep(area)
ROADS = {'motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street'}
factory, features = osmium.geom.WKBFactory(), []


def rounded(value):
    return [rounded(q) for q in value] if isinstance(value, (list, tuple)) else round(value, 5)


def add(shape, wanted, **properties):
    if not shape.is_valid:
        shape = shape.buffer(0)
    if not near.intersects(shape):
        return
    cut = shape if near.contains(shape) else shape.intersection(area)
    for part in getattr(cut, 'geoms', [cut]):
        if part.geom_type == wanted and not part.is_empty:
            part = part.simplify(0.00001)
            features.append({'type': 'Feature', 'properties': properties, 'geometry': {'type': wanted, 'coordinates': rounded(mapping(part)['coordinates'])}})


source = osmium.FileProcessor(str(raw / 'kr.osm.pbf')).with_areas(KeyFilter('landuse', 'natural', 'leisure', 'waterway')).with_filter(KeyFilter('highway', 'landuse', 'natural', 'leisure', 'waterway'))
for o in source:
    if o.is_node() or o.is_relation():
        continue
    tags = o.tags
    if o.is_way():
        road, link = (tags.get('highway') or ''), False
        if road.endswith('_link'):
            road, link = road[:-5], True
        stream = tags.get('waterway') in ('river', 'stream', 'canal')
        if (road not in ROADS and not stream) or tags.get('tunnel') in ('yes', 'culvert'):
            continue
        try:
            shape = wkb.loads(factory.create_linestring(o), hex=True)
        except (RuntimeError, osmium.InvalidLocationError):
            continue
    else:
        water = tags.get('natural') == 'water' or tags.get('waterway') == 'riverbank'
        green = tags.get('landuse') == 'forest' or tags.get('natural') == 'wood' or tags.get('leisure') == 'park'
        if not (water or green):
            continue
        try:
            shape = wkb.loads(factory.create_multipolygon(o), hex=True)
        except (RuntimeError, osmium.InvalidLocationError):
            continue
    q = shape.bounds
    if q[0] > E or q[2] < W or q[1] > N or q[3] < S:
        continue
    if o.is_way():
        if road in ROADS:
            add(shape, 'LineString', kind='road', level=road, **({'link': True} if link else {}))
        else:
            add(shape, 'LineString', kind='stream', level=tags.get('waterway'))
    else:
        add(shape, 'Polygon', kind='water' if water else 'green')
path = data / 'daegu-map.geojson'
path.write_text(json.dumps({'type': 'FeatureCollection', 'features': features}, separators=(',', ':')))
count = {}
for f in features:
    key = f['properties'].get('level') or f['properties']['kind']
    count[key] = count.get(key, 0) + 1
print(f'daegu-map.geojson {path.stat().st_size / 1e6:.1f}MB', count)
