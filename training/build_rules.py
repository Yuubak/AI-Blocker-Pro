"""Compile small, curated host-based lists. No remotely executed code."""
import json, pathlib
ROOT=pathlib.Path(__file__).resolve().parents[1]/'extension/rules'
types=['sub_frame','script','image','stylesheet','xmlhttprequest','media','font','ping','websocket','other']
for name in ['advertising','tracking','diagnostics']:
    hosts=[l.strip() for l in (ROOT/(name+'.txt')).read_text().splitlines() if l.strip() and not l.strip().startswith('#')]
    rules=[{'id':i+1,'priority':1,'action':{'type':'block'},'condition':{'requestDomains':[host],'resourceTypes':types}} for i,host in enumerate(sorted(set(hosts)))]
    if name != 'advertising':
        # Keep navigation and unrelated CSS/fonts/media available.
        privacy_types=['script','xmlhttprequest','image','ping','other','websocket','sub_frame']
        for rule in rules: rule['condition']['resourceTypes']=privacy_types
        path_file=ROOT/(name+'-paths.txt')
        paths=sorted({l.strip() for l in path_file.read_text().splitlines() if l.strip() and not l.strip().startswith('#')})
        for url_filter in paths:
            rules.append({'id':len(rules)+1,'priority':1,'action':{'type':'block'},'condition':{'urlFilter':url_filter,'resourceTypes':['script','xmlhttprequest','other']}})
    (ROOT/(name+'.json')).write_text(json.dumps(rules,indent=2)+'\n')
    print(name,len(rules))

(ROOT.parent/"hosts.js").write_text("globalThis.AB_HOSTS = "+json.dumps(sorted({l.strip() for l in (ROOT/"advertising.txt").read_text().splitlines() if l.strip() and not l.strip().startswith("#")}))+";\n")
