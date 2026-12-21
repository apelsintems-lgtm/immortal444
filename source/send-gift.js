let webInboxBusy=false;
async function syncGiftInbox(){
 if(webInboxBusy||!webCode)return;
 webInboxBusy=true;const sourceKey=key;
 try{
  for(let page=0;page<4;page++){
   const after=Number.isSafeInteger(state.giftInboxAfter)?state.giftInboxAfter:0;
   const reply=await webApi('/api/gifts/inbox?after='+after);
   if(sourceKey!==key||!Array.isArray(reply.deliveries)||!reply.deliveries.length)break;
   const next=structuredClone(state);let updated=false;const fresh=[];
   for(const d of reply.deliveries){
    if(!Number.isSafeInteger(d.id)||d.id<=(next.giftInboxAfter??0))continue;
    const g=giftBy(d.giftId);
    if(!g||!Number.isSafeInteger(d.quantity)||d.quantity<1||d.quantity>100||!Number.isSafeInteger(next.next+d.quantity))break;
    const from=/^[a-zA-Z0-9_]{3,30}$/.test(d.fromUsername??'')?d.fromUsername:'';
    const serials=[];
    for(let n=0;n<d.quantity;n++){
     const serial=next.next++;serials.push(serial);
     fresh.push({id:g.id,serial,traits:null,receivedVia:d.id,receivedFrom:from});
    }
    const label='Вам прислали '+g.title+(d.quantity>1?' × '+fmt(d.quantity):'')+(from?' от @'+from:'');
    const ts=Date.parse(d.createdAt);
    next.messages.push({kind:'gift-received',text:label,mine:false,time:stamp(),at:Number.isFinite(ts)?ts:Date.now(),giftId:g.id,quantity:d.quantity,giftSerials:serials,fromUsername:from});
    next.giftInboxAfter=d.id;updated=true;
   }
   if(!updated)break;
   next.items=[...fresh.reverse(),...next.items];next.messages=next.messages.slice(-100);
   save(next);
   if(!reply.hasMore)break;
  }
 }catch{}finally{webInboxBusy=false;}
}
function incomingGiftMessage(m,q,last){
 const g=giftBy(m.giftId);if(!g||!Array.isArray(m.giftSerials)||!m.giftSerials.length)return '';
 const i=m.quantity===1?state.items.find(i=>i.id===g.id&&i.serial===m.giftSerials[0]):null;
 const heading=g.title+(m.quantity>1?' × '+fmt(m.quantity):'');
 const service='От '+(m.fromUsername?'@'+m.fromUsername:'другого пользователя');
 const action=i?'data-item="'+i.serial+'"':'data-gift-inbox-detail="'+m.giftSerials[0]+'"';
 return nativeGiftBubble({g,i,m,q,last,kind:'purchased',heading,mini:'Полученный подарок',label:'Получен подарок: '+heading,
  service:esc(service),button:'<button class="chat-gift-open purchase-open" '+action+'>Посмотреть</button>'});
}
function showGiftDelivery(first){
 const m=state.messages.find(x=>x.kind==='gift-received'&&x.giftSerials?.[0]===first),g=m&&giftBy(m.giftId);
 if(!g)return;
 const ids=new Set(m.giftSerials),items=state.items.filter(i=>i.id===g.id&&ids.has(i.serial));
 sheet('Полученные подарки','<div class="profile profile-ios"><div class="giftgrid profile-collection">'+items.map((i,n)=>profileGiftCard(g,i,n)).join('')+'</div></div>',null);
}
function sendGiftForm(g,q=1){
 if(!g||g.cost<=0)return;
 if(!webCode){tell('Подожди, пока откроется профиль.');return;}
 const body=box(g)+'<form id="sendOtherForm" class="web-lookup"><label for="otherUser">Кому: @имя пользователя</label><input id="otherUser" name="username" required maxlength="31" placeholder="@username" autocomplete="off">'+
 '<label for="otherGiftQty">Количество (от 1 до 100)</label><input id="otherGiftQty" name="quantity" required inputmode="numeric" min="1" max="100" type="number" step="1" value="'+q+'">'+
 '<p id="otherGiftTotal" class="gift-send-total"></p><button class="blue-button" type="submit">Проверить получателя</button><div id="giftSendStatus" aria-live="polite"></div></form>';
 sheet('Отправить подарок',body,null);
 const form=$('sendOtherForm'),status=$('giftSendStatus'),qty=form.elements.quantity,amount=$('otherGiftTotal'),btn=form.querySelector('button');
 const update=()=>{const n=Number(qty.value);amount.textContent=Number.isSafeInteger(n)&&n>=1&&n<=100?'Итого: '+starsObjectPhrase(g.cost*n):'Итого: —';};
 update();qty.addEventListener('input',update);
 form.addEventListener('submit',async e=>{
  e.preventDefault();const n=Number(qty.value),name=form.elements.username.value.trim();
  if(!/^@?[a-zA-Z0-9_]{3,30}$/.test(name)||!Number.isSafeInteger(n)||n<1||n>100){status.textContent='Проверь @имя и количество.';return;}
  if(n*g.cost>state.stars){status.textContent='На балансе не хватает звёзд.';return;}
  if(name.replace(/^@/,'').toLowerCase()===userProfile().username.toLowerCase()){status.textContent='Для себя воспользуйся обычной покупкой из каталога.';return;}
  btn.disabled=true;status.textContent='Проверяю…';
  try{
   const who=webIdentity(await webApi('/api/lookup?username='+encodeURIComponent(name)));
   if(!status.isConnected)return;if(!who)throw Error('lookup_invalid');
   const total=n*g.cost,key=crypto.randomUUID();
   sheet('Подтвердить отправку','<div class="web-lookup"><strong>'+esc(who.name)+' · @'+esc(who.username)+'</strong><p>'+esc(g.title)+' × '+fmt(n)+'</p><p>С твоего баланса спишется '+starsObjectPhrase(total)+'.</p>'+buttons(primary('Отправить за '+starsObjectPhrase(total)))+'<button type="button" class="link" data-sheet-close>Отмена</button></div>',
    ()=>commitSendGift(g,n,who.username,key));
  }catch(e){if(status.isConnected)status.textContent=e.status===404?'Пользователь не найден.':'Не удалось проверить получателя.';}
  finally{if(btn.isConnected)btn.disabled=false;}
 });
 $('otherUser').focus();
}
async function commitSendGift(g,n,username,idempotencyKey){
 if(webPending)return;
 webPending=true;webBusy(true);
 const data={username,giftId:g.id,quantity:n,idempotencyKey};
 try{
  let result;try{result=await webApi('/api/gifts/send',data);}catch(e){if(e.status)throw e;result=await webApi('/api/gifts/send',data);}
  if(!Number.isSafeInteger(result.balance)||result.balance<0)throw Error('invalid_balance');
  const next=structuredClone(state);
  change(next,'Отправлено: '+g.title,-g.cost*n,false);
  Object.assign(next.log[0],{giftId:g.id,quantity:n});
  next.stars=result.balance;
  message(next,'Ты отправил '+g.title+(n>1?' × '+fmt(n):'')+' пользователю @'+username,false);
  dismiss();save(next);tell('Подарок отправлен');
 }catch(e){
  try{webRefreshBalance(await webApi('/api/me'));}catch{}
  const note=e.status===404?'Получатель больше не найден.':e.status===409?'Отправка не завершена. Проверь баланс.':'Не удалось подтвердить отправку. Проверь баланс и чат.';
  if(e.status){dismiss();tell(note);}
  else sheet('Отправка не подтверждена','<p class="sheet-note">'+note+'</p>'+buttons(primary('Проверить отправку повторно')),()=>commitSendGift(g,n,username,idempotencyKey));
 }finally{webPending=false;webBusy(false);}
}
