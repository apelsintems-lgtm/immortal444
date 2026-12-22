/* Embedded by tools/apply_motion.py after the model lookup is initialized. */
const giftMotionIndex = __GIFT_MOTION_INDEX__;
const giftMotionByCollection=new Map(), giftMotionByTag=new Map();
for(const [gid,bundles] of Object.entries(giftMotionIndex)){
 const batches=typeof bundles[0]==='string'?[[gid,bundles[0],bundles[1]]]:bundles;
 const docs=new Map();
 for(const [tag,file,ids] of batches){
  const info={gid,tag,file,ids:new Set(ids)};
  giftMotionByTag.set(tag,info);
  for(const id of ids)docs.set(id,info);
 }
 giftMotionByCollection.set(gid,docs);
}
const giftMotionCache = new Map();
const giftMotionLoading = new Map();
const giftMotionRetry = new Map();
const giftMotionMaxPacks = 6;
const giftMotionLocation = __GIFT_MOTION_ORIGIN__;
const giftMotionKey = (g,asset) => asset===g ? g.id : g.id+'|'+asset.id;
function hasGiftMotion(key) {
 if(animations.get(key)?.tgs)return true;
 const [gid,id]=String(key).split('|');
 return Boolean(id && giftMotionByCollection.get(gid)?.has(id));
}
window.__tgMotionDeliver=(gid,tag,part)=>{
 if(typeof tag!=='string'){part=tag;tag=gid;}
 const info=giftMotionByTag.get(tag);
 if(!info||info.gid!==gid||!giftMotionLoading.has(tag)||!part||typeof part!=='object')return;
 const accepted=new Map();
 for(const [id,tgs] of Object.entries(part)){
  if(info.ids.has(id)&&typeof tgs==='string'&&tgs.length<=650000&&/^[A-Za-z0-9+/]+={0,2}$/.test(tgs))accepted.set(id,tgs);
 }
 if(!accepted.size)return;
 giftMotionCache.delete(tag);giftMotionCache.set(tag,accepted);
 while(giftMotionCache.size>giftMotionMaxPacks)giftMotionCache.delete(giftMotionCache.keys().next().value);
};
function loadGiftMotionPack(info) {
 const gid=info.tag;
 if(giftMotionLoading.has(gid))return giftMotionLoading.get(gid);
 if((giftMotionRetry.get(gid)??0)>Date.now())return Promise.resolve();
 const script=document.createElement('script');
 script.async=true;
 script.referrerPolicy='no-referrer';
 script.src=new URL(info.file,info.file.startsWith('/motion-overflow/')?location.origin:giftMotionLocation+'/').href;
 let timer=null;
 const pending=new Promise(resolve=>{
  function finish(){
   clearTimeout(timer);
   script.onload=script.onerror=null;script.remove();
   if(giftMotionLoading.get(gid)===pending)giftMotionLoading.delete(gid);
   if(!giftMotionCache.has(gid))giftMotionRetry.set(gid,Date.now()+25000);
   else giftMotionRetry.delete(gid);
   resolve();
  }
  timer=setTimeout(finish,8500);
  script.onload=script.onerror=finish;
 });
 giftMotionLoading.set(gid,pending);
 document.head.append(script);
 return pending;
}
async function decodeGiftMotion(key) {
 let tgs=animations.get(key)?.tgs;
 if(!tgs){
  const [gid,id]=String(key).split('|'),info=giftMotionByCollection.get(gid)?.get(id);
  if(!info)throw Error('No archived animation');
  if(!giftMotionCache.has(info.tag))await loadGiftMotionPack(info);
  const cached=giftMotionCache.get(info.tag);
  if(cached){giftMotionCache.delete(info.tag);giftMotionCache.set(info.tag,cached);}
  tgs=cached?.get(id);
 }
 if(!tgs)throw Error('Archived animation unavailable');
 const bytes=Uint8Array.from(atob(tgs),s=>s.charCodeAt(0));
 return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json();
}
