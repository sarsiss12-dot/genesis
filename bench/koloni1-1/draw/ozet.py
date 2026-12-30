import json,glob,os,sys,statistics as st
O=sys.argv[1]; A,B,PRE=sys.argv[2],sys.argv[3],sys.argv[4]
keys=['p50','p95','p99','max','coldP95','tickP50','tickP95','tickMax']
R={}
for f in sorted(glob.glob(O+'/*-1.jsonl')):
  n=os.path.basename(f)[:-8]
  if os.path.basename(f).startswith('places')!=(PRE=='places'): continue
  r={A:[],B:[]}
  for p in (f,f.replace('-1.jsonl','-2.jsonl'),f.replace('-1.jsonl','-1-2.jsonl')):
    if os.path.exists(p):
      for l in open(p):
        d=json.loads(l); r[d['build']].append(d)
  if n.startswith('places')==(PRE=='places'): R[n]=r
print('scene'.ljust(20),*[k.rjust(13) for k in keys])
D=[]
for n,r in R.items():
  if n.startswith('live'): continue
  m=lambda b,k: st.mean(d[k] for d in r[b])
  print(n.ljust(20),*[f"{m(A,k):.1f}/{m(B,k):.1f}".rjust(13) for k in keys])
  D.append([m(B,k)/max(.01,m(A,k)) for k in ('p50','p95','p99')]); 
print('ratio mean p50,p95,p99',[round(st.mean(x),3) for x in zip(*D)],'max',[round(max(x),3) for x in zip(*D)])
# spread between orders of the same build
S=[abs(r[b][0]['p95']-r[b][1]['p95'])/r[b][0]['p95'] for n,r in R.items() if not n.startswith('live') for b in r if len(r[b])>1]
print('same build, other order p95 spread mean/max',round(st.mean(S),3),round(max(S),3))
for n,r in R.items():
  if n.startswith('live'): print(n,{b:[{k:d.get(k) for k in ('fps','heapMB','heap','p50','p95','p99','max','mean') if k in d} for d in r[b]] for b in r})
