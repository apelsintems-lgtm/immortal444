from pathlib import Path
from urllib.request import urlopen
import json, hashlib
root=Path(__file__).resolve().parents[1]
manifest=json.loads((root/'assets.json').read_text())
out=root/'assets'
out.mkdir(exist_ok=True)
for a in manifest:
 dest=out/a['file']
 if dest.exists() and hashlib.sha256(dest.read_bytes()).hexdigest()==a['sha256']:
  print('Already verified:',dest.name)
  continue
 with urlopen(a['url'],timeout=90) as r:
  data=r.read(a['bytes']+1)
 if len(data)!=a['bytes'] or hashlib.sha256(data).hexdigest()!=a['sha256']:
  raise RuntimeError(f'Asset verification failed: {dest.name}')
 pending=dest.with_suffix(dest.suffix+'.tmp')
 pending.write_bytes(data);pending.replace(dest)
 print('Verified:',dest.name)
