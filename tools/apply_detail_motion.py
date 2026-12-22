"""Add genuine detail artwork and a compact/mobile-safe wide desktop profile."""
import base64,hashlib,json,pathlib,re,sys
r=pathlib.Path(__file__).resolve().parents[1]
def patch(w):
 m=re.search(r'^const SITE_HOME=(.*);$',w,re.M);assert m
 h=json.loads(m[1])
 def rp(a,b):
  nonlocal h
  assert h.count(a)==1,(a[:120],h.count(a))
  h=h.replace(a,b,1)
 css=(r/'source/detail-motion.css').read_text()
 data=(r/'source/detail-motion-data.json').read_text().strip()
 rp('</style>',css+'</style>')
 a="for(const [id,rows] of Object.entries(modelData))for(const model of rows)animations.set(id+'|'+model.id,model);"
 rp(a,a+"""
for(const [key,tgs] of Object.entries("""+data+""")){
 const model=animations.get(key);
 if(model&&!model.tgs)model.tgs=tgs;
}
""")
 a="""return '<div class="hero-model"><div class="animation" data-animation="'+esc(id)+'"><div class="anim-picture">'+image+'</div><div class="anim-layer"></div></div></div>';"""
 b="""const playback=hasGiftMotion(id);
 const start=playback?'<button type="button" class="animation hero-art-replay" data-hero-replay aria-label="Повторить анимацию"':'<div class="animation"';
 return '<div class="hero-model">'+start+' data-animation="'+esc(id)+'"><div class="anim-picture">'+image+'</div><div class="anim-layer"></div>'+(playback?'</button>':'</div>')+'</div>';"""
 rp(a,b)
 a=h.index('async function playAnimation(){');b=h.index('const buttons=inner',a)
 h=h[:a]+"""async function playAnimation(manual=false){
 const root=$('body').querySelector('[data-animation]');
 if(!root||!globalThis.lottie||!globalThis.DecompressionStream||(!manual&&reduced()))return;
 const mid=root.dataset.animation;if(!hasGiftMotion(mid))return;
 if(manual&&anim){anim.goToAndPlay(0,true);return;}
 const token=++animToken;
 try {
  const decoded=await decodeGiftMotion(mid);
  if(token!==animToken||!root.isConnected)return;
  anim=globalThis.lottie.loadAnimation({container:root.querySelector('.anim-layer'),renderer:'svg',animationData:decoded,loop:root.hasAttribute('data-hero-replay')&&!reduced(),autoplay:true,rendererSettings:{preserveAspectRatio:'xMidYMid meet'}});
  anim.addEventListener('DOMLoaded',()=>{if(token===animToken&&root.isConnected)root.classList.add('playing');});
  anim.addEventListener('data_failed',()=>{if(token===animToken){root.classList.remove('playing');stopAnimation();}});
 }catch{if(token===animToken)root.classList.remove('playing');}
}
$('body').addEventListener('click',e=>{
 const button=e.target.closest('button[data-hero-replay]');
 if(button){e.preventDefault();playAnimation(true);}
});
"""+h[b:]
 w=w[:m.start(1)]+json.dumps(h,ensure_ascii=True,separators=(',',':'))+w[m.end(1):]
 hashset=["'sha256-"+base64.b64encode(hashlib.sha256(b.encode()).digest()).decode()+"'" for a,b in re.findall(r'<script([^>]*)>(.*?)</script>',h,re.S) if not re.search(r'\bsrc\s*=',a) and b.strip() and 'application/json' not in a]
 raw=re.search(r"'Content-Security-Policy':(\"[^\n]*?\")\}",w)
 assert raw
 csp=json.loads(raw[1])
 csp=re.sub(r"(script-src [^;]*?)\s+'sha256-[^;]+",lambda m:m[1]+' '+' '.join(hashset),csp,count=1)
 return w[:raw.start(1)]+json.dumps(csp)+w[raw.end(1):]
if __name__=='__main__':
 p=pathlib.Path(sys.argv[1]);q=pathlib.Path(sys.argv[2]);q.write_text(patch(p.read_text()))
