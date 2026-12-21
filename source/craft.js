const webCraftCollections=new Set(['5956308547863052791','5782988952268964995','6001473264306619020','5775966332847654507','5832279504491381684']);
const craftAttrRates=[[],[100],[80,400],[70,350,700],[60,300,600,1000]];
let crafting=null;
function realCraftModels(g){
 return webCraftCollections.has(g.id)?collectionModelList(g).filter(m=>m.crafted===true):[];
}
const canCraftGift=(i,g)=>Boolean(i?.traits&&realCraftModels(g).length);
function craftChance(n){return Math.max(0,Math.min(4,n))*25;}
function craftContext(){
 if(!crafting)return null;
 const g=giftBy(crafting.id);if(!g||!realCraftModels(g).length)return null;
 const available=state.items.filter(i=>i.id===g.id&&i.traits);
 const ids=new Map(available.map(i=>[i.serial,i]));
 const selected=crafting.serials.map(x=>ids.get(x)).filter(Boolean).slice(0,4);
 return {g,available,selected};
}
function craftAttrs(i,g){
 return {backdrop:getBackdrop(g,i)?.name??'',pattern:getPattern(g,i)?.name??''};
}
function craftAttrSteps(set,key){
 const counts=new Map();
 for(const x of set){if(x[key])counts.set(x[key],(counts.get(x[key])??0)+1);}
 const rates=craftAttrRates[set.length]??[];
 return [...counts].map(([name,n])=>({name,p:rates[n-1]??0})).filter(x=>x.p>0).sort((a,b)=>b.p-a.p);
}
function pickCraftAttr(set,key,otherwise){
 let seed=Math.random()*1000;
 for(const row of craftAttrSteps(set,key)){seed-=row.p;if(seed<0)return row.name;}
 return otherwise;
}
function webCraftStart(serial){
 const item=state.items.find(i=>i.serial===serial&&i.traits),g=item&&giftBy(item.id);
 if(!canCraftGift(item,g))return;
 crafting={id:g.id,serials:[serial],original:serial};
 renderCraft();
}
function renderCraft(){
 const c=craftContext();if(!c){dismiss();return;}
 const {g,available,selected}=c, set=new Set(selected.map(i=>i.serial));
 const tile=(i,clickable)=>'<button type="button" class="craft-input-gift '+(set.has(i.serial)?'is-selected':'')+'"'+(clickable?' data-craft-toggle="'+i.serial+'" aria-pressed="'+set.has(i.serial)+'"':' disabled')+' aria-label="'+esc(g.collection+' #'+noFor(i))+'" style="'+themeStyle(getBackdrop(g,i))+'">'+
 stampField(getBackdrop(g,i),getPattern(g,i))+imageFor(g,i)+'<b>#'+fmt(noFor(i))+'</b></button>';
 const slots='<div class="craft-slots">'+selected.map(i=>tile(i,true)).join('')+Array.from({length:4-selected.length},()=>'<span class="craft-slot-empty" aria-hidden="true">+</span>').join('')+'</div>';
 const attr=selected.map(i=>craftAttrs(i,g));
 const hints=[['Фон','backdrop'],['Символ','pattern']].map(([label,key])=>{
  const steps=craftAttrSteps(attr,key);return steps[0]?'<span>'+label+': '+esc(steps[0].name)+' · '+fmt(steps[0].p/10)+'%</span>':'';
 }).join('');
 const options='<div class="craft-choose" aria-label="Коллекционные подарки той же серии">'+available.map(i=>tile(i,true)).join('')+'</div>';
 const body='<div class="craft-page"><div class="craft-head"><button type="button" data-craft-exit aria-label="Назад">'+icon('back')+'</button><h2>Крафт подарка</h2><button type="button" data-sheet-close aria-label="Закрыть">'+icon('close')+'</button></div>'+
 '<div class="craft-intro"><strong>'+esc(g.collection)+'</strong><p>Выбери от 1 до 4 коллекционных подарков одной серии. Они расходуются при попытке.</p></div>'+
 slots+'<p class="craft-count">'+selected.length+' из 4 · '+craftChance(selected.length)+'% шанс успеха в проекте</p>'+
 (hints?'<div class="craft-attrs">'+hints+'</div>':'')+options+
 '<button type="button" class="link craft-show" data-craft-list>Посмотреть крафтовые модели</button>'+
 '<button type="button" class="blue-button" data-craft-review '+(selected.length?'':'disabled')+'>Скрафтить · '+craftChance(selected.length)+'%</button></div>';
 sheet('Крафт подарка',body,null,'special');
}
function craftChange(n){
 const c=craftContext();if(!c||!c.available.some(i=>i.serial===n))return;
 const ix=crafting.serials.indexOf(n);if(ix>=0)crafting.serials.splice(ix,1);else if(crafting.serials.length<4)crafting.serials.push(n);else{tell('Можно выбрать до четырёх подарков');return;}
 renderCraft();
 const matches=$('body').querySelectorAll('[data-craft-toggle="'+n+'"]');matches[matches.length-1]?.focus({preventScroll:true});
}
function craftList(){
 const c=craftContext();if(!c)return;
 const items=realCraftModels(c.g);
 sheet('Крафтовые модели','<div class="craft-page"><div class="craft-head"><button data-craft-home aria-label="Назад">'+icon('back')+'</button><h2>Крафтовые модели</h2><button data-sheet-close aria-label="Закрыть">'+icon('close')+'</button></div><p class="craft-count">'+items.length+' моделей · '+esc(c.g.collection)+'</p><div class="variants-grid">'+items.map((m,i)=>'<button class="variant-card" data-craft-model="'+i+'" aria-label="'+esc(m.name)+'">'+imageForModel(c.g,m)+'<b>'+esc(m.name)+'</b></button>').join('')+'</div></div>',null,'special');
}
function craftModelPreview(idx){
 const c=craftContext(),m=c&&realCraftModels(c.g)[idx];if(!m)return;
 const bd=c.selected.length?getBackdrop(c.g,c.selected[0]):localBackdrop();
 sheet('Крафтовая модель','<div class="gift-hero" style="'+themeStyle(bd)+'">'+heroArt(c.g,null,m)+'<h2>'+esc(m.name)+'</h2><p class="hero-sub">Крафтовая модель · '+esc(c.g.collection)+'</p></div><div class="gift-body"><button class="blue-button" data-craft-list>К моделям</button></div>',null,'special');
}
function craftReview(){
 const c=craftContext();if(!c||!c.selected.length)return;
 const serials=c.selected.map(i=>i.serial),pct=craftChance(serials.length);
 sheet('Подтвердить крафт','<div class="craft-page"><h2>Расходовать '+giftCount(serials.length)+'?</h2><p class="sheet-note">Шанс успеха в проекте: '+pct+'%. Если крафт не удастся, выбранные подарки пропадут. Действие нельзя отменить.</p>'+buttons(primary('Подтвердить крафт'))+'<button class="link craft-show" data-craft-home>Вернуться к выбору</button></div>',()=>commitCraft(c.g.id,serials));
}
function commitCraft(gid,serials){
 if(serials.length<1||serials.length>4||new Set(serials).size!==serials.length)return;
 const g=giftBy(gid),cms=g&&realCraftModels(g);
 const picked=serials.map(n=>state.items.find(i=>i.serial===n&&i.id===gid&&i.traits));
 if(!cms?.length||picked.some(x=>!x))return;
 const n=structuredClone(state),spent=new Set(serials),success=Math.random()*100<craftChance(picked.length);
 n.items=n.items.filter(i=>!spent.has(i.serial));
 if(spent.has(n.worn))n.worn=null;
 let result=null;
 if(success){
  const created=newTraits(g),product=pickArchival(cms),inputs=picked.map(i=>craftAttrs(i,g));
  created.modelId=product.id;created.backdrop=pickCraftAttr(inputs,'backdrop',created.backdrop);created.pattern=pickCraftAttr(inputs,'pattern',created.pattern);
  result={...picked[0],traits:created,crafted:true,craftInputCount:picked.length,craftedAt:Date.now()};
  delete result.signedBy;
  mint(n,result);n.items.unshift(result);
  message(n,'Вы создали крафтовый подарок: '+g.collection+' #'+fmt(noFor(result)),false);
  Object.assign(n.messages.at(-1),{kind:'gift-crafted',giftId:g.id,giftSerial:result.serial});
 }else{
  message(n,'Крафт не удался: '+g.collection+' · израсходовано '+giftCount(picked.length),false);
 }
 crafting=null;dismiss();save(n);
 if(result){item(result.serial,true);tell('Крафт удался');}
 else sheet('Крафт не удался','<div class="craft-page"><p class="sheet-note">Попытка не удалась. Выбранные подарки израсходованы.</p><button class="blue-button" data-sheet-close>Готово</button></div>',null);
}
