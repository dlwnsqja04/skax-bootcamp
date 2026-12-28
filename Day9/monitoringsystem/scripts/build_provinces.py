"""Natural Earth 시도 경계에서 대한민국 17개 시도만 잘라 한글 이름만 남긴다.

사용법: python build_provinces.py <ne_10m_admin_1_states_provinces.geojson> <public 폴더>
"""
import json, sys
from pathlib import Path

# 원본에 옛 이름으로 들어 있는 곳
RENAMED = {'강원도': '강원특별자치도', '전라북도': '전북특별자치도'}


def rounded(value):
    return [rounded(v) for v in value] if isinstance(value, list) else round(value, 5)


features = []
for f in json.loads(Path(sys.argv[1]).read_text())['features']:
    if f['properties'].get('adm0_a3') != 'KOR':
        continue
    name = f['properties']['name_ko']
    features.append({'type': 'Feature', 'properties': {'name': RENAMED.get(name, name)}, 'geometry': {'type': f['geometry']['type'], 'coordinates': rounded(f['geometry']['coordinates'])}})
# 시도 원본에 독도가 빠져 있어, 대한민국 관점판 국경에서 가져와 경상북도에 넣는다
korea = json.loads((Path(sys.argv[2]) / 'data/korea.geojson').read_text())['features'][0]['geometry']['coordinates']
dokdo = [polygon for polygon in korea if all(131.8 < lon < 131.95 and 37.2 < lat < 37.3 for lon, lat in polygon[0])]
assert dokdo
next(f for f in features if f['properties']['name'] == '경상북도')['geometry']['coordinates'] += dokdo
assert len(features) == 17, len(features)
features.sort(key=lambda f: f['properties']['name'])
path = Path(sys.argv[2]) / 'data/provinces.geojson'
path.write_text(json.dumps({'type': 'FeatureCollection', 'features': features}, ensure_ascii=False, separators=(',', ':')))
print(f'{path.stat().st_size / 1000:.0f}KB', [f['properties']['name'] for f in features])
