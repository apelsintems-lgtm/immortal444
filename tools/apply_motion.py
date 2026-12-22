"""Inject real-motion playback into the original SITE_HOME only, keeping API and creator page unchanged."""
import argparse,json,pathlib,re
ROOT=pathlib.Path(__file__).resolve().parents[1]
def patch(worker,motion_index,origin):
    m=re.search(r'^const SITE_HOME=(.*);$',worker,re.M);assert m
    s=json.loads(m[1])
    if 'const giftMotionByCollection' in s:raise ValueError('Use the unpatched baseline Worker')
    def rp(a,b):
        nonlocal s
        assert s.count(a)==1,(a[:150],s.count(a))
        s=s.replace(a,b,1)
    impl=(ROOT/'source/motion.js').read_text().replace('__GIFT_MOTION_INDEX__',json.dumps(motion_index,separators=(',',':'))).replace('__GIFT_MOTION_ORIGIN__',json.dumps(origin))
    rp("const byModel=(id,k)=>",impl+"\nconst byModel=(id,k)=>")
    rp('</style>',(ROOT/'source/motion.css').read_text()+'</style>')
    rp("const preview=variants.find(v=>v.tgs)??null;","const preview=variants.find(v=>hasGiftMotion(giftMotionKey(g,v)))??null;")
    rp(" const pic=tab==='models'?imageForModel(g,v):tab==='backdrops'?",''' const mid=tab==='models'?giftMotionKey(g,v):'';
 const motion=mid&&hasGiftMotion(mid);
 const modelArt=tab==='models'?imageForModel(g,v):'';
 const pic=tab==='models'?(motion?'<span class="variant-motion-frame">'+modelArt+'<span class="grid-gift-motion" aria-hidden="true"></span></span>':modelArt):tab==='backdrops'?''')
    rp("""return '<button class="variant-card" data-variant-index="'+k+'" aria-label=""","""return '<button class="variant-card" data-variant-index="'+k+'" '+(motion?'data-card-motion="'+esc(mid)+'" ':'')+'aria-label=""")
    rp(" const list=$('body').querySelector('.variants-grid');if(list)list.scrollTop=prev;"," const list=$('body').querySelector('.variants-grid');if(list){list.scrollTop=prev;wireMotionCards(list);}")
    rp("let thumbPlayed=new Set();","let thumbPlayed=new Set(),thumbVisible=new Set();")
    rp("  if(restore)card.classList.remove('anim-thumb');","  if(restore)card.classList.remove('anim-thumb');") if False else None
    rp(" if(restore)card.classList.remove('anim-thumb');"," if(restore)card.classList.remove('anim-thumb');\n queueMicrotask(pumpThumbnails);")
    rp(" thumbGeneration++;thumbObserver?.disconnect();thumbObserver=null;"," thumbGeneration++;thumbVisible.clear();thumbObserver?.disconnect();thumbObserver=null;")
    rp("function observeThumbnails(screen){","""function pumpThumbnails(){
 if(reduced())return;
 for(const card of thumbVisible){
  if(activeThumbnails.size>=2)break;
  if(card.isConnected&&!thumbPlayed.has(card.dataset.buy))startThumbnail(card);
 }
}
function observeThumbnails(screen){""")
    rp("""  for(const entry of es){
   if(entry.isIntersecting&&activeThumbnails.size<2&&!thumbPlayed.has(entry.target.dataset.buy))startThumbnail(entry.target);
  }""","""  for(const entry of es){
   if(entry.isIntersecting)thumbVisible.add(entry.target);else thumbVisible.delete(entry.target);
  }
  pumpThumbnails();""")
    rp(" const g=giftBy(id);if(!g?.tgs)return;"," if(!hasGiftMotion(id))return;")
    rp("""  const bytes=Uint8Array.from(atob(g.tgs),s=>s.charCodeAt(0));
  const decoded=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json();""","   const decoded=await decodeGiftMotion(id);")
    rp(" const start=asset?.tgs?", " const motion=hasGiftMotion(id);\n const start=motion?")
    rp("+(asset?.tgs?'</button>':'</div>');","+(motion?'</button>':'</div>');")
    rp(" const g=animations.get(art.dataset.playGift);\n if(!g?.tgs)return;"," const mid=art.dataset.playGift;\n if(!hasGiftMotion(mid))return;")
    rp("""  const bytes=Uint8Array.from(atob(g.tgs),x=>x.charCodeAt(0));
  const decoded=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json();""","   const decoded=await decodeGiftMotion(mid);")
    rp(" const asset=animations.get(card.dataset.cardMotion);if(!asset?.tgs)return;"," const mid=card.dataset.cardMotion;if(!hasGiftMotion(mid))return;")
    rp("""   const bytes=Uint8Array.from(atob(asset.tgs),x=>x.charCodeAt(0));
   const anim=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json();""","    const anim=await decodeGiftMotion(mid);")
    rp("function wireProfileCards(screen){","function wireProfileCards(screen){wireMotionCards(screen.querySelector('.profile-collection'));}\nfunction wireMotionCards(scope){")
    rp(" screen.querySelector('.profile-collection')?.addEventListener('pointerover',e=>{"," scope?.addEventListener('pointerover',e=>{")
    rp(" screen.querySelector('.profile-collection')?.addEventListener('focusin',e=>{"," scope?.addEventListener('focusin',e=>{")
    rp("'+imageForModel(c.g,m)+'<b>'+esc(m.name)", "'+giftCraftMotionArt(c.g,m)+'<b>'+esc(m.name)")
    rp('\'<button class="variant-card" data-craft-model="\'+i+\'" aria-label=','\'<button class="variant-card" data-craft-model="\'+i+\'" \'+(hasGiftMotion(giftMotionKey(c.g,m))?\'data-card-motion="\'+esc(giftMotionKey(c.g,m))+\'" \':\'\')+\'aria-label=')
    rp("function craftModelPreview(idx){",'function giftCraftMotionArt(g,m){\n const image=imageForModel(g,m);\n return hasGiftMotion(giftMotionKey(g,m))?\'<span class="variant-motion-frame">\'+image+\'<span class="grid-gift-motion" aria-hidden="true"></span></span>\':image;\n}\nfunction craftModelPreview(idx){')
    rp("</div></div>',null,'special');\n}\nfunction giftCraftMotionArt","</div></div>',null,'special');\n wireMotionCards($('body').querySelector('.variants-grid'));\n}\nfunction giftCraftMotionArt")
    rp(" const asset=renderingAsset(g,i);const mid=asset?.tgs?(asset===g?g.id:g.id+'|'+asset.id):'';"," const motionKey=giftMotionKey(g,renderingAsset(g,i));const mid=hasGiftMotion(motionKey)?motionKey:'';")
    rp(" const root=$('profileStatusMotion'),model=renderingAsset(g,i);\n if(!root||!model?.tgs||"," const root=$('profileStatusMotion'),mid=giftMotionKey(g,renderingAsset(g,i));\n if(!root||!hasGiftMotion(mid)||")
    rp("""   const bytes=Uint8Array.from(atob(model.tgs),s=>s.charCodeAt(0));
   const anim=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json();""","    const anim=await decodeGiftMotion(mid);")
    rp(" const g=animations.get(root.dataset.animation);if(!g?.tgs)return;"," const mid=root.dataset.animation;if(!hasGiftMotion(mid))return;")
    rp("""  const b=Uint8Array.from(atob(g.tgs),s=>s.charCodeAt(0));
  const decoded=await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).json();""","   const decoded=await decodeGiftMotion(mid);")
    return worker[:m.start(1)]+json.dumps(s,ensure_ascii=True,separators=(',',':'))+worker[m.end(1):]
if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('--worker',type=pathlib.Path,required=True)
    p.add_argument('--index',type=pathlib.Path,required=True)
    p.add_argument('--output',type=pathlib.Path,required=True)
    p.add_argument('--origin',default='https://desktop-gifts-assets.safecalf8192.chatgpt.site')
    a=p.parse_args()
    a.output.write_text(patch(a.worker.read_text(),json.loads(a.index.read_text()),a.origin))
