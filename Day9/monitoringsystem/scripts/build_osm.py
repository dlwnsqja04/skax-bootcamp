"""한국 OSM 파일에서 대구의 건물과 동 위치를 뽑는다.

사용법: python build_osm.py <south-korea-latest.osm.pbf> <public 폴더>   (필요: osmium, shapely)
"""
import json, re, sys
from pathlib import Path
import osmium
from osmium.filter import KeyFilter
from shapely import wkb
from shapely.geometry import Point, box, mapping, shape
from shapely.ops import unary_union
from shapely.prepared import prep

pbf, data = sys.argv[1], Path(sys.argv[2]) / 'data'
districts = [(f['properties']['name'], shape(f['geometry'])) for f in json.loads((data / 'daegu-districts.geojson').read_text())['features']]
city = unary_union([area for _, area in districts]).buffer(0)
inside, frame = prep(city), city.bounds
factory = osmium.geom.WKBFactory()


def rounded(value, digits):
    if isinstance(value, (list, tuple)):
        return [rounded(v, digits) for v in value]
    return round(value, digits)


def number(text):
    found = re.match(r'\s*(\d+(\.\d+)?)', text or '')
    return float(found[1]) if found else None


def near(bounds):
    return bounds[0] < frame[2] and bounds[2] > frame[0] and bounds[1] < frame[3] and bounds[3] > frame[1]


def feature(geometry, digits=6, **properties):
    return {'type': 'Feature', 'properties': {k: v for k, v in properties.items() if v is not None}, 'geometry': {'type': geometry.geom_type, 'coordinates': rounded(mapping(geometry)['coordinates'], digits)}}


def polygons(geometry):
    return [g for g in getattr(geometry, 'geoms', [geometry]) if g.geom_type == 'Polygon' and g.area > 0]


buildings = []
places = {'충혼탑': [128.58374, 35.83224]}  # 동 이름이 아닌 측정소는 직접 적는다
wanted = KeyFilter('building', 'place', 'boundary')
source = osmium.FileProcessor(pbf).with_areas(KeyFilter('building', 'boundary')).with_filter(wanted)

for o in source:
    tags = o.tags
    if o.is_node():
        point = Point(o.location.lon, o.location.lat)
        if not near(point.bounds) or not inside.contains(point):
            continue
        name = tags.get('name')
        if tags.get('place') in ('suburb', 'quarter', 'neighbourhood', 'town', 'village') and name:
            places.setdefault(name, rounded([point.x, point.y], 5))
        continue
    if o.is_relation() or o.is_way():
        continue

    # 여기부터는 면(건물, 행정동)
    admin = tags.get('boundary') == 'administrative' and tags.get('admin_level') in ('8', '10')
    built = tags.get('building') not in (None, 'no')
    if not (admin or built):
        continue
    try:
        area = wkb.loads(factory.create_multipolygon(o), hex=True)
    except (RuntimeError, osmium.InvalidLocationError):
        continue
    if not near(area.bounds):
        continue
    if admin:
        point = area.representative_point()
        if inside.contains(point) and tags.get('name'):
            places[tags.get('name')] = rounded([point.x, point.y], 5)
    elif built:
        # 산업단지 전체가 건물 한 채로 잘못 등록된 것(약 0.2km² 이상)은 뺀다
        if not inside.contains(area.representative_point()) or area.area > 2e-5:
            continue
        for part in polygons(area):
            buildings.append(feature(part.simplify(0.000003), levels=number(tags.get('building:levels')), height=number(tags.get('height')), name=tags.get('name')))

for name, content in {
    'daegu-buildings.geojson': {'type': 'FeatureCollection', 'features': buildings},
    'daegu-places.json': places,
}.items():
    path = data / name
    path.write_text(json.dumps(content, ensure_ascii=False, separators=(',', ':')))
    print(name, f'{path.stat().st_size / 1e6:.1f}MB')
print('건물', len(buildings), '층수 있음', sum('levels' in f['properties'] for f in buildings), '동', len(places))
