"""Fill verified archive gaps via the publisher's documented exact-document-ID TGS endpoint."""
import argparse,base64,collections,concurrent.futures as cf,gzip,hashlib,json,pathlib,re,runpy,shutil,subprocess
from urllib.parse import urlparse
M=runpy.run_path(str(pathlib.Path(__file__).with_name('build_motion.py')))
jsobject,ENC,safe=M['jsobject'],M['ENC'],M['safe']
def grab(i):
    gid,doc,source=i
    image=urlparse(source or '')
    cdn=image.geturl().replace('/png/','/',1).removesuffix('.png')+'.tgs'
    fallback='https://api.changes.tg/document/'+doc+'.tgs'
    primary=cdn if image.scheme=='https' and image.netloc=='cdn.changes.tg' and image.path.startswith('/gifts/models/') and image.path.endswith('.png') else fallback
    def request(url):
        r=subprocess.run(['curl','-fsSL','--connect-timeout','4','--max-time','10',url],capture_output=True,timeout=13)
        if r.returncode:return None,r.stderr.decode(errors='replace')[-130:].strip()
        try:return base64.b64encode(safe(r.stdout)).decode(),''
        except Exception as e:return None,str(e) or type(e).__name__
    try:
        data,err=request(primary)
        if not data and '404' in err and primary!=fallback:data,err=request(fallback)
        return gid,doc,data,err
    except Exception as e:return gid,doc,None,str(e)
def main():
    p=argparse.ArgumentParser()
    p.add_argument('--assets',type=pathlib.Path,required=True)
    p.add_argument('--stage',type=pathlib.Path,required=True)
    p.add_argument('--output',type=pathlib.Path,required=True)
    p.add_argument('--cache',type=pathlib.Path,required=True)
    p.add_argument('--workers',type=int,default=16)
    a=p.parse_args()
    idx=json.loads((a.stage/'motion-index.json').read_text())
    known={(gid,id) for gid,(_,ids) in idx.items() for id in ids}
    rows=jsobject(a.assets/'core-modelData.js')
    for f in sorted(a.assets.glob('tg-model-pack-*.js')):
        for gid,part in jsobject(f).items():rows.setdefault(gid,[]).extend(part)
    for f in sorted(a.assets.glob('tg-animation-pack-*.js')):
        for gid,part in jsobject(f).items():
            for e in part:
                if e.get('tgs'):known.add((gid,e['id']))
    jobs=[(gid,e['id'],e.get('source')) for gid,rs in rows.items() for e in rs if not e.get('tgs') and (gid,e['id']) not in known]
    a.cache.mkdir(parents=True,exist_ok=True)
    todo=[j for j in jobs if not (a.cache/j[1]).exists()]
    print('Remaining exact IDs',len(jobs),'new',len(todo),flush=True)
    failures=[]
    with cf.ThreadPoolExecutor(a.workers) as pool:
        for i,(gid,id,data,err) in enumerate(pool.map(grab,todo),1):
            if data:(a.cache/id).write_text(data)
            else:failures.append((gid,id,err))
            if i%50==0:print('Checked',i,'fails',len(failures),flush=True)
    additional=collections.defaultdict(dict)
    for gid,id,_ in jobs:
        path=a.cache/id
        if path.exists():additional[gid][id]=path.read_text()
    report=json.loads((a.stage/'motion-coverage.json').read_text())
    out=a.output;(out/'motion').mkdir(parents=True,exist_ok=True)
    for gid in sorted(set(idx)|set(additional)):
        original=idx.get(gid)
        prev=(a.stage/original[0]) if original else None
        add=additional.get(gid)
        if not add:
            shutil.copyfile(prev,out/original[0]);continue
        part={}
        if prev:
            code=prev.read_text()
            prefix='window.__tgMotionDeliver?.('+ENC(gid)+','
            assert code.startswith(prefix) and code.endswith(');\n')
            part=json.loads(code[len(prefix):-3]);report['files'].pop(original[0])
        part.update(add)
        code=('window.__tgMotionDeliver?.('+ENC(gid)+','+ENC(part)+');\n').encode()
        sha=hashlib.sha256(code).hexdigest()
        rel='motion/'+gid+'-'+sha[:12]+'.js'
        assert len(code)<23*1048576
        (out/rel).write_bytes(code)
        idx[gid]=[rel,sorted(part)]
        report['files'][rel]=dict(bytes=len(code),sha256=sha)
    n=sum(map(len,additional.values()))
    report.update(additionalFromPublicCDN=n,addedTgs=report['addedTgs']+n,animatedCollections=len(idx),
      bytes=sum(x['bytes'] for x in report['files'].values()),largest=max(x['bytes'] for x in report['files'].values()),
      unavailable=len(jobs)-n, unavailableCollections=sorted(set(rows)-({g for g,_ in known}|set(idx))))
    (out/'motion-index.json').write_text(ENC(idx)+'\n')
    (out/'motion-coverage.json').write_text(json.dumps(report,indent=2,ensure_ascii=False)+'\n')
    (out/'unavailable.json').write_text(json.dumps(failures,indent=2,ensure_ascii=False)+'\n')
    print({k:v for k,v in report.items() if k!='files'},flush=True)
if __name__=='__main__':main()
