"""Conservative EasyList -> Chromium DNR conversion, and scoped CSS index.
Only supported, faithfully convertible syntax is installed. No remote code.
"""
import json,re,collections,pathlib
ROOT=pathlib.Path(__file__).resolve().parents[1]
SRC=ROOT/'training/filter-sources/easylist.txt'
OUT=ROOT/'extension/rules'
types={'script':'script','image':'image','stylesheet':'stylesheet','object':'object','xmlhttprequest':'xmlhttprequest','subdocument':'sub_frame','font':'font','media':'media','ping':'ping','websocket':'websocket','other':'other'}
all_types=list(types.values())
host_re=re.compile(r'^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$',re.I)
bare_re=re.compile(r'^\|\|([a-z0-9.-]+)\^$',re.I)
def hosts(text):
    included=[];excluded=[]
    for h in text.split('|'):
        target=excluded if h.startswith('~') else included
        h=h.lstrip('~').lower()
        if not host_re.fullmatch(h):return None
        target.append(h)
    return included,excluded
def network(line):
    exception=line.startswith('@@')
    if exception:line=line[2:]
    pattern,sep,opts=line.partition('$')
    if not pattern or len(pattern)>500 or not pattern.isascii() or pattern.startswith('/') and pattern.endswith('/') or '\\' in pattern:return None
    if any(c.isspace() for c in pattern):return None
    config={};pos=set();neg=set();document=False;popup=False
    for opt in opts.split(',') if sep else []:
        if opt in types:pos.add(types[opt])
        elif opt.startswith('~') and opt[1:] in types:neg.add(types[opt[1:]])
        elif opt in ('third-party','~third-party','first-party'):
            config['domainType']='thirdParty' if opt=='third-party' else 'firstParty'
        elif opt.startswith('domain='):
            h=hosts(opt[7:])
            if h is None:return None
            if h[0]:config['initiatorDomains']=h[0]
            if h[1]:config['excludedInitiatorDomains']=h[1]
        elif opt=='match-case':config['isUrlFilterCaseSensitive']=True
        elif opt=='document' and exception:document=True
        elif opt=='popup':popup=True
        else:return None
    bare=bare_re.fullmatch(pattern)
    if popup:
        # Popup-only rules are not general main-frame rules.
        if bare and not exception and not config and not pos and not neg and host_re.fullmatch(bare[1]):return ('popup',bare[1].lower())
        if not pos:return None
    if document:
        if pos or neg:return None
        config['resourceTypes']=['main_frame','sub_frame']
        action='allowAllRequests'
    else:
        config['resourceTypes']=sorted((pos or set(all_types))-neg)
        if not config['resourceTypes']:return None
        action='allow' if exception else 'block'
    if bare and host_re.fullmatch(bare[1]) and not config.get('isUrlFilterCaseSensitive'):
        return ('group',action,config,bare[1].lower())
    # DNR urlFilter grammar is similar; reject non-anchored tiny/generic strings and regexes.
    if not pattern.startswith('||') and not exception and (len(pattern)<9 or not (pos or config.get('initiatorDomains') or config.get('domainType'))):return None
    if not pattern.strip('|^*') or pattern.startswith('||') and not re.match(r'^\|\|[a-zA-Z0-9]',pattern):return None
    config['urlFilter']=pattern
    return ('path',action,config)
def clean_css(s):
    # Reject procedural ABP operators and broad document/body matching.
    if not s or len(s)>450 or any(x in s for x in ['{','}',';','::','\\',':has(',':contains(',':has-text(',':matches-',':xpath(',':upward(',':remove(',':style(',':-abp-']):return False
    if any(x.strip().lower() in ('*','html','body','main','div','section','article','iframe','video','a','img','p','span','header','footer','nav') for x in s.split(',')):return False
    return True
def main():
    groups=collections.defaultdict(set);pathrules=[];popup=set();scoped=collections.defaultdict(list);exceptions=collections.defaultdict(list);generic=[];skips=0;disable_generic=set();disable_all=set()
    metadata={}
    for line in SRC.read_text(encoding='utf8').splitlines():
        line=line.strip()
        if line.startswith('! Version:'):metadata['version']=line.split(':',1)[1].strip()
        if line.startswith('! Last modified:'):metadata['modified']=line.split(':',1)[1].strip()
        if not line or line[0] in '[!':continue
        if '#@#' in line or '##' in line:
            sep='#@#' if '#@#' in line else '##';d,s=line.split(sep,1)
            if not clean_css(s):skips+=1;continue
            ds=d.split(',') if d else []
            if any(not host_re.fullmatch(x) for x in ds):skips+=1;continue
            if not ds:
                if sep=='#@#':exceptions['*'].append(s)
                # Only simple, explicitly ad-named generic selectors.
                elif re.fullmatch(r'[.#][\w-]+',s) and re.search(r'(^[.#](?:ad[-_]|ads[-_]|advert|sponsored[-_]|adslot|adunit|adsbygoogle)|[-_]ad(?:s)?[-_]|[-_]advert)',s,re.I):generic.append(s)
            else:
                for d in ds:(exceptions if sep=='#@#' else scoped)[d.lower()].append(s)
            continue
        if any(x in line for x in ('#?#','#$#','#%#','#$?#')):skips+=1;continue
        if line.startswith("@@"):
            ex=re.fullmatch(r"@@\|\|([a-zA-Z0-9.-]+)\^\$(generichide|elemhide)",line)
            if ex and host_re.fullmatch(ex[1]):
                (disable_generic if ex[2]=="generichide" else disable_all).add(ex[1].lower());continue
        n=network(line)
        if not n:skips+=1;continue
        if n[0]=='popup':popup.add(n[1])
        elif n[0]=='group':groups[(n[1],json.dumps(n[2],sort_keys=True))].add(n[3])
        else:pathrules.append((n[1],n[2]))
    rules=[]
    for (action,encoded),domains in sorted(groups.items()):
        d=sorted(domains); cond=json.loads(encoded)
        for i in range(0,len(d),200):rules.append((action,{**cond,'requestDomains':d[i:i+200]}))
    rules.extend(pathrules)
    # Keep all supported exceptions, then blocks up to the reserved quota.
    unique={json.dumps((a,c),sort_keys=True):(a,c) for a,c in rules}
    ordered=sorted(unique.values(),key=lambda r:(r[0]=='block',not bool(r[1].get('requestDomains')),json.dumps(r[1],sort_keys=True)))
    ordered=ordered[:28500]
    data=[{'id':i+1,'priority':20 if a!='block' else 2,'action':{'type':a},'condition':c} for i,(a,c) in enumerate(ordered)]
    (OUT/'easylist.json').write_text(json.dumps(data,separators=(',',':')))
    css={'generic':sorted(set(generic)),'scoped':{k:sorted(set(v)) for k,v in scoped.items()},'exceptions':{k:sorted(set(v)) for k,v in exceptions.items()},'disableGeneric':sorted(disable_generic),'disableAll':sorted(disable_all)}
    (OUT/'easylist-cosmetic.json').write_text(json.dumps(css,separators=(',',':')))
    (OUT/'popup-hosts.json').write_text(json.dumps(sorted(popup)))
    # JS data for known popup destinations only. No code from the source list is executed.
    metadata.update(networkRules=len(data),hostEntries=sum(len(r['condition'].get('requestDomains',[])) for r in data),scopedSelectors=sum(map(len,css['scoped'].values())),genericSelectors=len(css['generic']),popupHosts=len(popup),unsupportedSkipped=skips,source='https://easylist.to/easylist/easylist.txt')
    (OUT/'easylist-meta.json').write_text(json.dumps(metadata,indent=2))
    print(json.dumps(metadata,indent=2))
if __name__=='__main__':main()
