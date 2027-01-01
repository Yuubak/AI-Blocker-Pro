import json, pathlib, re
from html.parser import HTMLParser
ROOT=pathlib.Path(__file__).resolve().parents[1]/'extension'
M=json.loads((ROOT/'manifest.json').read_text())
assert M['manifest_version']==3
files=[M['background']['service_worker'],M['action']['default_popup'],M['options_page'],*M['icons'].values(),*M['action']['default_icon'].values()]
files.extend(p for rule in M['declarative_net_request']['rule_resources'] for p in [rule['path']])
files.extend(p for cs in M['content_scripts'] for p in cs['js'])
for file in files:assert (ROOT/file).is_file(),file
for rule in M['declarative_net_request']['rule_resources']:
    data=json.loads((ROOT/rule['path']).read_text())
    assert len({r['id'] for r in data})==len(data)
    if rule['id']=='publisher':
        expected=json.loads((ROOT/'rules/publisher-sites.json').read_text())
        assert len(data)==len(expected)
        for r,e in zip(data,expected):
            assert r['action']=={'type':'block'} and r['priority']==1
            assert r['condition']=={'urlFilter':'||'+e['assetHost']+e['path'],'initiatorDomains':[e['site']],'resourceTypes':['image']}
        continue
    if rule['id']=='easylist':
        assert len(data)<28501
        assert all(r['action']['type'] in ('block','allow','allowAllRequests') and ('requestDomains' in r['condition'] or 'urlFilter' in r['condition']) for r in data)
        assert all(r['priority']<100 for r in data)
        assert any(r['action']['type']=='allow' for r in data)
        continue
    assert all(r['action']['type']=='block' and ('requestDomains' in r['condition'] or 'urlFilter' in r['condition']) for r in data)
    hosts={h for r in data for h in r['condition'].get('requestDomains',[])}
    path_file=ROOT/'rules'/(rule['id']+'-paths.txt')
    filters={r['condition']['urlFilter'] for r in data if 'urlFilter' in r['condition']}
    if path_file.exists():
        expected_filters={line.strip() for line in path_file.read_text().splitlines() if line.strip() and not line.strip().startswith('#')}
        assert filters==expected_filters
        assert all(f.startswith('||') and '/' in f[2:] for f in filters)
    else: assert not filters
    assert all('main_frame' not in r['condition']['resourceTypes'] for r in data)
    expected={line.strip() for line in (ROOT/'rules'/(rule['id']+'.txt')).read_text().splitlines() if line.strip() and not line.strip().startswith('#')}
    assert hosts==expected,(hosts^expected)
class Check(HTMLParser):
    def __init__(self):super().__init__();self.ids=set()
    def handle_starttag(self,tag,attrs):
        a=dict(attrs)
        if "id" in a:
            assert a['id'] not in self.ids,"Duplicate id "+a['id']
            self.ids.add(a['id'])
        for key in ["src","href"]:
            if key in a and not a[key].startswith(("#","http","mailto")):
                assert (ROOT/a[key]).is_file(),a[key]
        if tag=='script':assert 'src' in a,'Inline extension script'
        assert not any(k.startswith('on') for k in a),'Inline event handler'
for name in ['popup','dashboard']:
    p=Check();p.feed((ROOT/(name+'.html')).read_text())
    js=(ROOT/(name+'.js')).read_text()
    for id in re.findall(r'\$\("([^"]+)"\)',js):
        assert id in p.ids,(name,id)
print('PASS: manifest, DNR rules, UI links, element IDs, MV3 CSP-safe HTML')
