# compares the raw lines of two acceptance runs, wall-clock fields left out
import json,sys,os
A,B=sys.argv[1:3]
T={'slowestHour','heavyHours','slow','heavy','ms','p50','p95','hour50','hour95','startMs','firstTickMs','worst','tickMs','wallMs','secs','msPerDay'}
def strip(x):
  if isinstance(x,dict): return {k:strip(v) for k,v in x.items() if k not in T and not k.lower().endswith('ms')}
  if isinstance(x,list): return [strip(v) for v in x]
  return x
def load(p):
  t=open(p).read()
  try: return [json.loads(t)]
  except Exception: return [json.loads(l) for l in t.splitlines() if l.strip()]
def key(r):
  return json.dumps([r.get(k) for k in ('name','tpl','template','seed','st','id')]) if isinstance(r,dict) else ''
tot=same=0
for f in sorted(os.listdir(B)):
  if not '.json' in f or not (f.startswith('natural-') or f.startswith('ai-')) or not os.path.exists(f'{A}/{f}'): continue
  a={key(r):strip(r) for r in load(f'{A}/{f}')}; b={key(r):strip(r) for r in load(f'{B}/{f}')}
  d=[k for k in a if a[k]!=b.get(k)]
  tot+=len(a); same+=len(a)-len(d)
  print(f,len(a),'of',len(b),'same',len(a)-len(d),d[:4])
  for k in d[:1]:
    if k in b: print('   ',[x for x in a[k] if a[k][x]!=b[k].get(x)] if isinstance(a[k],dict) else '')
print('TOTAL',same,'/',tot)
