"""지구 사진, 대한민국 경계, 대구 구 경계를 화면에서 쓸 파일로 바꾼다.

사용법: python build_basemap.py <원본 폴더> <public 폴더>   (필요: pillow, shapely)
"""
import json, sys
from pathlib import Path
from PIL import Image
from shapely.geometry import LineString, mapping
from shapely.ops import polygonize, unary_union

raw, public = Path(sys.argv[1]), Path(sys.argv[2])
Image.MAX_IMAGE_PIXELS = None


def rounded(value, digits=5):
    if isinstance(value, (list, tuple)):
        return [rounded(v, digits) for v in value]
    return round(value, digits)


def save(name, data):
    path = public / 'data' / name
    path.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')))
    print(name, f'{path.stat().st_size / 1e6:.2f}MB')


# 1. 한반도 확대용 지구 사진: 고해상도 7월판 D1 조각(동경 90~180도, 북위 0~90도)에서 잘라 낸다
W, E_, S_, N = 118, 138, 28, 44
tile = Image.open(raw / 'D1.jpg')
k = tile.width / 90
crop = tile.crop([round(v) for v in ((W - 90) * k, (90 - N) * k, (E_ - 90) * k, (90 - S_) * k)]).convert('RGB')
crop.resize((4096, round(4096 * crop.height / crop.width)), Image.LANCZOS).save(public / 'textures/earth-korea-july.jpg', quality=90)
print('한반도 사진', crop.size)

# 2. 대한민국 경계와 시도별 표시 위치
kor = json.loads((raw / 'kor.geojson').read_text())
features = [f for f in kor['features'] if f['properties'].get('ADM0_A3') == 'KOR']
save('korea.geojson', {
    'type': 'FeatureCollection',
    'features': [{'type': 'Feature', 'properties': {'name': '대한민국'}, 'geometry': {'type': f['geometry']['type'], 'coordinates': rounded(f['geometry']['coordinates'], 4)}} for f in features],
})

# 3. 대구 구 경계
osm = json.loads((raw / 'dist.json').read_text())
districts, polygons = [], []
for rel in osm['elements']:
    lines = [LineString([(p['lon'], p['lat']) for p in m['geometry']]) for m in rel['members'] if m['type'] == 'way' and m['role'] in ('outer', '')]
    shape = unary_union(list(polygonize(unary_union(lines))))
    if rel['tags']['admin_level'] == '4':
        city = shape
        continue
    center = shape.representative_point()
    districts.append({'type': 'Feature', 'properties': {'name': rel['tags']['name'], 'center': rounded([center.x, center.y])}, 'geometry': {'type': shape.geom_type, 'coordinates': rounded(mapping(shape.simplify(0.0001))['coordinates'])}})
    polygons.append(shape)
print('구·군', len(districts), '| 시 경계와 면적 비율', round(unary_union(polygons).area / city.area, 4))
save('daegu-districts.geojson', {'type': 'FeatureCollection', 'features': districts})
