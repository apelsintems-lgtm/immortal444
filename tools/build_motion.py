"""Generate lazy, per-collection TGS bundles from a public exact-document-ID archive."""
import argparse, base64, collections, gzip, hashlib, io, json, pathlib, re, tarfile
ROOT=pathlib.Path(__file__).resolve().parents[1]
ENC=lambda o:json.dumps(o,ensure_ascii=True,separators=(',',':'),allow_nan=False)
def jsobject(path):
    s=path.read_text()
    if s.startswith('window.__tgCoreData'):
        return json.loads(s.split(']=',1)[1].strip().rstrip(';'))
    return json.loads(s.split('})(',1)[1].strip()[:-2])
def members(tar):
    with tarfile.open(tar,'r|gz') as f:
        for m in f:
            if not m.isfile() or not (0<m.size<480000):continue
            bits=m.name.split('/',1)
            if len(bits)<2 or not re.fullmatch(r'models/[^/]+/(?:config\.json|[^/]+\.tgs)',bits[1]):continue
            yield bits[1],f.extractfile(m).read()
def safe(raw):
    assert raw.startswith(b'\x1f\x8b') and 0<len(raw)<450000
    with gzip.GzipFile(fileobj=io.BytesIO(raw)) as stream:b=stream.read(8_000_001)
    assert len(b)<8_000_001
    v=json.loads(b);assert isinstance(v,dict) and isinstance(v.get('layers'),list)
    assert 0<v.get('w',0)<=1024 and 0<v.get('h',0)<=1024
    assert 0<v.get('fr',0)<=120 and 0<v.get('op',0)-v.get('ip',0)<=960
    changed=False
    def clean(x):
        nonlocal changed
        if isinstance(x,dict):
            if isinstance(x.get('x'),str):
                del x['x'];changed=True
            if 'ks' in x and 'ind' in x and type(x.get('ty')) is int and x.get('ty') not in (0,1,3,4):raise ValueError('unsupported layer')
            if isinstance(x.get('p'),str) and ('u' in x or '.' in x['p'] or '/' in x['p']):raise ValueError('external file')
            for z in x.values():clean(z)
        elif isinstance(x,list):
            for z in x:clean(z)
    clean(v)
    return gzip.compress(ENC(v).encode(),compresslevel=5,mtime=0) if changed else raw
def main():
    p=argparse.ArgumentParser()
    p.add_argument('--archive',type=pathlib.Path,required=True)
    p.add_argument('--assets',type=pathlib.Path,default=ROOT/'assets')
    p.add_argument('--output',type=pathlib.Path,required=True)
    a=p.parse_args()
    models=jsobject(a.assets/'core-modelData.js')
    for f in sorted(a.assets.glob('tg-model-pack-*.js')):
        for gid,rows in jsobject(f).items():models.setdefault(gid,[]).extend(rows)
    existing={(gid,r['id']) for gid,rows in models.items() for r in rows if r.get('tgs')}
    for f in sorted(a.assets.glob('tg-animation-pack-*.js')):
        for gid,rows in jsobject(f).items():
            for r in rows:
                if r.get('tgs'):existing.add((gid,r['id']))
    lookup={r['id']:gid for gid,rows in models.items() for r in rows}
    assert len(lookup)==sum(len(rows) for rows in models.values()) and len(lookup)>=8059
    paths=collections.defaultdict(set);raw_by_path={}
    for path,data in members(a.archive):
        if path.endswith('/config.json'):
            rows=json.loads(data)
            if not isinstance(rows,list):continue
            for r in rows:
                if not isinstance(r,dict):continue
                doc=str(r.get('telegram_document_id') or r.get('model_id') or '')
                if doc not in lookup or (lookup[doc],doc) in existing:continue
                tgs=r.get('tgs_path')
                if isinstance(tgs,str) and tgs.startswith(path.rsplit('/',1)[0]+'/') and tgs.endswith('.tgs'):paths[doc].add(tgs)
        else:raw_by_path[path]=data
    print('Exact archive matches:',len(paths),'/',len(lookup), 'existing',len(existing),flush=True)
    packs=collections.defaultdict(dict);bad=collections.Counter()
    for i,(doc,ps) in enumerate(paths.items(),1):
        try:
            if len(ps)!=1:raise ValueError('ambiguous exact document')
            path=next(iter(ps))
            raw=raw_by_path.get(path)
            if not raw:raise ValueError('TGS absent in archive')
            data=safe(raw)
            packs[lookup[doc]][doc]=base64.b64encode(data).decode()
        except Exception as e:bad[str(e) or type(e).__name__]+=1
        if i%500==0:print('Checked',i,flush=True)
    out=a.output;motion=out/'motion'
    motion.mkdir(parents=True,exist_ok=True)
    files={};index={}
    for gid,part in sorted(packs.items()):
        code='window.__tgMotionDeliver?.('+ENC(gid)+','+ENC(part)+');\n'
        code=code.encode()
        sha=hashlib.sha256(code).hexdigest()
        name=gid+'-'+sha[:12]+'.js'
        assert len(code)<23*1048576
        (motion/name).write_bytes(code)
        rel='motion/'+name
        index[gid]=[rel,sorted(part)]
        files[rel]=dict(bytes=len(code),sha256=sha)
    original=jsobject(a.assets/'core-giftData.js')
    report=dict(models=len(lookup),base=len(original),baseAnimated=sum(bool(r.get('tgs')) for r in original),
        builtInModels=len(existing),addedTgs=sum(len(m) for m in packs.values()),animatedCollections=len(packs),
        bytes=sum(f['bytes'] for f in files.values()),largest=max(f['bytes'] for f in files.values()),rejected=bad,files=files)
    (out/'motion-index.json').write_text(ENC(index)+'\n')
    (out/'motion-coverage.json').write_text(json.dumps(report,indent=2,ensure_ascii=False)+'\n')
    print({k:v for k,v in report.items() if k!='files'},flush=True)
if __name__=='__main__':main()
