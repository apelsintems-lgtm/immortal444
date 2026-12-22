"""Insert the fixed allowlisted public asset route and regenerate the Worker CSP."""
import base64,hashlib,json,pathlib,re,runpy,sys
root=pathlib.Path(__file__).resolve().parents[1]
baseline=pathlib.Path(sys.argv[1]).read_text()
m=json.loads(pathlib.Path(sys.argv[2]).read_text())
source=json.loads(pathlib.Path(sys.argv[3]).read_text())
dest=pathlib.Path(sys.argv[4])
overflow=set(m['secondaryFiles'])
allowed={pathlib.PurePosixPath(rel).name:[m['files'][rel]['bytes'],m['files'][rel]['sha256']] for rel in overflow}
assert len(allowed)==len(overflow)
for bundles in source.values():
 for batch in bundles:
  if batch[1].startswith(m['secondaryBase']+'/'):
   leaf=pathlib.PurePosixPath(batch[1]).name
   assert leaf in allowed
   batch[1]='/motion-overflow/'+leaf
worker=runpy.run_path(str(root/'tools/apply_motion.py'))['patch'](baseline,source,m['base'])
h=json.loads(re.search(r'^const SITE_HOME=(.*);$',worker,re.M)[1])
scripts=[b for a,b in re.findall(r'<script([^>]*)>(.*?)</script>',h,re.S) if not re.search(r'\bsrc\s*=',a) and b.strip() and 'application/json' not in a]
csp="default-src 'none'; script-src 'self' "+m['base']+" "+m['secondaryBase']+" "+" ".join("'sha256-"+base64.b64encode(hashlib.sha256(s.encode()).digest()).decode()+"'" for s in scripts)+"; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: "+m['base']+" "+m['secondaryBase']+"; font-src 'self' data:; connect-src 'self'; media-src 'self' data: blob:; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"
needle="'X-Robots-Tag':'noindex, nofollow','X-Frame-Options':'DENY'"
assert worker.count(needle)==1
worker=worker.replace(needle,needle+",\n   ...(u.pathname==='/'?{'Content-Security-Policy':"+json.dumps(csp)+"}:{})")
helper=(root/'source/motion-overflow.js').read_text().replace('__OVERFLOW_ORIGIN__',json.dumps(m['secondaryBase'])).replace('__OVERFLOW_FILES__',json.dumps(dict(sorted(allowed.items())),separators=(',',':')))
assert worker.count("export default { async fetch(request,env) {")==1
worker=worker.replace("export default { async fetch(request,env) {",helper+"\nexport default { async fetch(request,env,ctx) {")
needle=" if(request.method!=='GET'&&request.method!=='HEAD')return new Response('Method not allowed',{status:405,headers:{Allow:'GET, HEAD'}});"
assert worker.count(needle)==1
worker=worker.replace(needle,needle+"\n if(u.pathname.startsWith('/motion-overflow/'))return serveGiftMotion(request,u,ctx);")
dest.write_text(worker)
