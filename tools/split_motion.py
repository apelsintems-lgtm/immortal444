"""Repack verified per-collection files into smaller immutable runtime batches."""
import hashlib,json,pathlib,sys
source,target=map(pathlib.Path,sys.argv[1:3])
index=json.loads((source/'motion-index.json').read_text())
report=json.loads((source/'motion-coverage.json').read_text())
new={};files={};total=0
(target/'motion').mkdir(parents=True,exist_ok=True)
enc=lambda v:json.dumps(v,ensure_ascii=True,separators=(',',':'))
for gid,(rel,ids) in sorted(index.items()):
    raw=(source/rel).read_bytes()
    assert hashlib.sha256(raw).hexdigest()==report['files'][rel]['sha256']
    prefix='window.__tgMotionDeliver?.('+enc(gid)+','
    decoded=raw.decode()
    assert decoded.startswith(prefix) and decoded.endswith(');\n')
    data=json.loads(decoded[len(prefix):-3])
    assert sorted(data)==ids
    batches=[];pieces=[];n=0
    def add(part):
        tag=gid+':'+str(len(batches)+1)
        payload=(prefix+enc(tag)+','+enc(dict(part))+');\n').encode()
        digest=hashlib.sha256(payload).hexdigest()
        leaf=gid+'-'+str(len(batches)+1)+'-'+digest[:12]+'.js'
        assert len(payload)<800000
        rel='motion/'+leaf
        (target/rel).write_bytes(payload)
        files[rel]=dict(bytes=len(payload),sha256=digest)
        batches.append([tag,rel,[r for r,_ in part]])
    for r in ids:
        tgs=data[r]
        if n+len(tgs)+40>=735000 and pieces:add(pieces);pieces=[];n=0
        pieces.append((r,tgs));n+=len(tgs)+40
    if pieces:add(pieces)
    new[gid]=batches;total+=len(ids)
assert total==report['addedTgs']
report.update(files=files,bytes=sum(o['bytes'] for o in files.values()),largest=max(o['bytes'] for o in files.values()),batches=len(files))
(target/'motion-index.json').write_text(enc(new)+'\n')
(target/'motion-coverage.json').write_text(json.dumps(report,indent=2,ensure_ascii=False)+'\n')
print({k:v for k,v in report.items() if k!='files'})
