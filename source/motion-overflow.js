/** Fixed public media only. No cookies, credentials, query strings, or client-selected origins are forwarded. */
const GIFT_MOTION_HOST = __OVERFLOW_ORIGIN__;
const GIFT_MOTION_FILES = Object.freeze(__OVERFLOW_FILES__);
async function serveGiftMotion(request,url,ctx) {
  const match=/^\/motion-overflow\/(\d{10,22}-\d+-[a-f0-9]{12}\.js)$/.exec(url.pathname);
  const leaf=match?.[1];
  if(!leaf||!Object.hasOwn(GIFT_MOTION_FILES,leaf))return new Response('Not found',{status:404});
  const [size,sha]=GIFT_MOTION_FILES[leaf];
  const headers={'Content-Type':'text/javascript; charset=utf-8','Cache-Control':'public, max-age=31536000, immutable',
    'X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin'};
  if(request.method==='HEAD')return new Response(null,{headers});
  const cache=globalThis.caches?.default;
  const key=new Request(url.origin+url.pathname);
  try {
    try {const hit=cache&&await cache.match(key);if(hit)return hit;}catch{}
    const remote=await fetch(GIFT_MOTION_HOST+'/motion/'+leaf,{
      method:'GET',redirect:'error',headers:{Accept:'text/javascript'},signal:AbortSignal.timeout(7500)
    });
    if(!remote.ok||!remote.body||!/(?:java|ecma)script/i.test(remote.headers.get('Content-Type')??''))return new Response('Animation unavailable',{status:502});
    const bytes=new Uint8Array(size);
    const reader=remote.body.getReader();
    let n=0;
    try {
      for(;;){
        const {done,value}=await reader.read();
        if(done)break;
        if(n+value.byteLength>size){await reader.cancel();return new Response('Animation unavailable',{status:502});}
        bytes.set(value,n);n+=value.byteLength;
      }
    }finally{reader.releaseLock();}
    if(n!==size)return new Response('Animation unavailable',{status:502});
    const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
    const hash=Array.from(digest,x=>x.toString(16).padStart(2,'0')).join('');
    if(hash!==sha)return new Response('Animation unavailable',{status:502});
    const response=new Response(bytes,{headers});
    if(cache&&ctx?.waitUntil)ctx.waitUntil(cache.put(key,response.clone()).catch(()=>{}));
    return response;
  }catch{return new Response('Animation unavailable',{status:502});}
}
