"""Train/export a tiny, auditable browser-side text classifier (stdlib only)."""
import csv, re, math, json, collections, pathlib, unicodedata
ROOT=pathlib.Path(__file__).resolve().parents[1]
def tokens(s):
    words="".join(ch if ch=="_" or unicodedata.category(ch)[0] in "LMN" else " " for ch in s.lower()).split()
    return set(words+[a+" "+b for a,b in zip(words,words[1:])])
# Original dataset heavily repeats near-identical examples. Deduplicate text
# before learning. Metadata is assessed separately by the browser's rules.
samples=set()
with open(ROOT/'training/original_dataset.csv',encoding='utf-8-sig') as f:
    for r in csv.DictReader(f):
        if r['text'].strip(): samples.add((r['text'].strip().lower(),int(r['label'])))
with open(ROOT/'training/supplemental.tsv',encoding='utf8') as f:
    for line in f:
        if line.strip():
            a,b=line.rstrip('\n').split('\t',1);samples.add((b.lower(),int(a)))
# Bernoulli evidence for PRESENT features only. Balanced priors; smoothing.
counts=[collections.Counter(),collections.Counter()];n=[0,0]
for s,y in sorted(samples):
    n[y]+=1;counts[y].update(tokens(s))
weights={}
for t in sorted(counts[0].keys()|counts[1].keys()):
    weights[t]=round(math.log(((counts[1][t]+1)/(n[1]+2))/((counts[0][t]+1)/(n[0]+2))),5)
model={'version':'1.0','method':'smoothed lexical log-likelihood','examples':n[0]+n[1],
       'positive':n[1],'negative':n[0],'weights':weights}
(ROOT/'extension/model.js').write_text('globalThis.AB_MODEL = '+json.dumps(model,ensure_ascii=False,separators=(',',':'))+';\n',encoding='utf8')
print('Exported',model['examples'],'unique labeled texts;',len(weights),'features')
