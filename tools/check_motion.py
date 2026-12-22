"""Integrity/compatibility checks for a locally staged animation release."""
import hashlib, json, pathlib, re, runpy, subprocess, sys
d=pathlib.Path(sys.argv[1])
before=pathlib.Path(sys.argv[2]).read_text()
after=pathlib.Path(sys.argv[3]).read_text()
base=runpy.run_path(str(pathlib.Path(__file__).with_name('build_motion.py')))
def take(w):
    m=re.search(r'^const SITE_HOME=(.*);$',w,re.M)
    return w[:m.start(1)],json.loads(m[1]),w[m.end(1):]
prefix,_,suffix=take(before)
p,h,s=take(after)
assert (prefix,suffix)==(p,s), 'API, auth, creator/export or D1 code changed'
p=json.loads((d/'motion-coverage.json').read_text())
idx=json.loads((d/'motion-index.json').read_text())
entries=[(g,tag,f,ids) for g,batches in idx.items() for tag,f,ids in ([[None,*batches]] if isinstance(batches[0],str) else batches)]
assert sum(len(ids) for _,_,_,ids in entries)==p['addedTgs']
assert set(p['files'])=={f for _,_,f,_ in entries}
for gid,tag,rel,ids in entries:
    raw=(d/rel).read_bytes()
    assert p['files'][rel]['sha256']==hashlib.sha256(raw).hexdigest()
    assert p['files'][rel]['bytes']==len(raw)<25*1024*1024
    prefix='window.__tgMotionDeliver?.('+json.dumps(gid)+','+(json.dumps(tag)+',' if tag else '')
    text=raw.decode()
    assert text.startswith(prefix) and text.endswith(');\n')
    obj=json.loads(text[len(prefix):-3])
    assert sorted(obj)==ids and ids
    for ident in {ids[0],ids[len(ids)//2],ids[-1]}:
        from base64 import b64decode
        base['safe'](b64decode(obj[ident],validate=True))
for cid in ['5832279504491381684','5775966332847654507','5782988952268964995']:
    assert cid in h
parts=[x for x in re.findall(r'<script(?:\s[^>]*)?>(.*?)</script>',h,re.S) if x.strip() and 'function' in x]
for source in parts:
    subprocess.run(['node','--check','--input-type=commonjs'],input=source.encode(),check=True)
print('Verified:',p['baseAnimated'],'base TGS;',p['builtInModels']+p['addedTgs'],'of',p['models'],'collectible TGS;',len(idx),'lazy bundles; unchanged non-UI Worker.')
