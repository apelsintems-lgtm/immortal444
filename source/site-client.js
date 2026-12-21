let webPending=false, webCode='', webFirst=true, webTonBalance='0', webChatTimer=null, webChatBusy=false, webChatCursor=0;
function webText(tag,text,cls=''){const e=document.createElement(tag);e.className=cls;e.textContent=text;return e;}
async function webApi(path,body=null){
 const options={cache:'no-store',credentials:'same-origin',headers:{Accept:'application/json'}};
 if(body){options.method='POST';options.headers['Content-Type']='application/json';options.body=JSON.stringify(body);}
 const r=await fetch(path,options);let d={};try{d=await r.json();}catch{}
 if(!r.ok){const e=new Error(d.error??'Сервис временно недоступен');e.status=r.status;throw e;}return d;
}
function webValid(p){return p&&typeof p.code==='string'&&/^[A-Za-z0-9_-]{6,80}$/.test(p.code)&&Number.isSafeInteger(p.balance)&&p.balance>=0;}
function webIdentity(data){
 const username=String(data?.username??'').trim();
 const name=String(data?.displayName??data?.name??'').trim().slice(0,32);
 return /^[a-zA-Z0-9_]{3,30}$/.test(username)&&name?{username,name}:null;
}
function webRefreshBalance(d){
 if(!webValid(d))return;
 const switched=webFirst||webCode!==d.code;
 if(switched){webFirst=false;webCode=d.code;key='gifts-web-profile-v1:'+d.code;state=initial();restore();}
 const rawTon=typeof d.tonBalance==='string'&&/^\d{1,6}(?:\.\d{1,9})?$/.test(d.tonBalance)?d.tonBalance:'0';
 const tonChanged=webTonBalance!==rawTon;webTonBalance=rawTon;
 if($('webTonBalanceReadOnly'))$('webTonBalanceReadOnly').textContent=tonAmount()+' TON';
 const identity=webIdentity(d);
 const changed=identity&&(state.profile?.name!==identity.name||state.profile?.username!==identity.username);
 if(state.stars!==d.balance||changed){
  const next=structuredClone(state);next.stars=d.balance;
  if(identity)next.profile={...next.profile,...identity};
  save(next);
 } else if(switched||tonChanged||!$('screenTitle').textContent)render();
 if($('guestProfileCode'))$('guestProfileCode').textContent=webCode;
}
async function webSaveProfile(e,name,username){
 const form=e.target, error=$('profileError'), submit=form.querySelector('button[type=submit]');
 if(!webCode){error.textContent='Профиль ещё подключается. Попробуй снова.';return;}
 const data={bio:form.elements.bio.value.trim().slice(0,90),tone:avatarDraft,photo:profilePhotoDraft,cover:profileCoverDraft};
 submit.disabled=true;error.textContent='';
 try{
  const result=await webApi('/api/profile',{username,name});
  const identity=webIdentity(result);if(!identity)throw Error('profile_invalid');
  const next=structuredClone(state);next.profile={...next.profile,...data,...identity};
  dismiss();save(next);tell('Профиль обновлён');
 }catch(e){
  if(error.isConnected)error.textContent=e.status===409?'Это имя пользователя уже занято.':e.status===400?'Проверь @имя: 3–30 латинских букв, цифр или знаков _.':'Не удалось сохранить профиль. Попробуй снова.';
 }finally{if(submit.isConnected)submit.disabled=false;}
}
function openWebLookup(){
 sheet('Найти по @имени','<form id="webLookupForm" class="web-lookup"><label for="webLookupInput">Имя пользователя</label>'+
 '<div class="web-lookup-controls"><input id="webLookupInput" name="username" required maxlength="31" placeholder="@username" autocomplete="off">'+
 '<button type="submit" class="blue-button">Найти</button></div><div id="webLookupResult" aria-live="polite"></div></form>',null);
 $('webLookupForm').addEventListener('submit',async e=>{
  e.preventDefault();const form=e.target,res=$('webLookupResult'),button=form.querySelector('button');
  const value=form.elements.username.value.trim();
  res.replaceChildren();
  if(!/^@?[a-zA-Z0-9_]{3,30}$/.test(value)){res.textContent='Введи полное @имя.';return;}
  button.disabled=true;res.textContent='Ищу…';
  try{const found=webIdentity(await webApi('/api/lookup?username='+encodeURIComponent(value)));if(!res.isConnected)return;if(!found)throw Error('lookup_invalid');
   res.replaceChildren(webText('strong',found.name,'web-lookup-name'),webText('small','@'+found.username,'web-lookup-id'));
  }catch(e){if(res.isConnected)res.textContent=e.status===404?'Пользователь не найден.':'Не удалось выполнить поиск.';}
  finally{if(button.isConnected)button.disabled=false;}
 });
 $('webLookupInput').focus();
}
async function webSync(){try{const p=await webApi('/api/me');if(!webPending){webRefreshBalance(p);await syncGiftInbox();}}catch{if(webFirst)tell('Не удалось открыть профиль. Обнови страницу.');}}
function webConnect(){
 render();webSync();
 window.addEventListener('focus',webSync);
 setInterval(()=>{if(!document.hidden&&!webPending)webSync();},14000);
}
function webBusy(on){
 $('modal').toggleAttribute('aria-busy',on);
 if(on)$('modal').querySelectorAll('[data-confirm], #payGifts').forEach(b=>b.disabled=true);
}
async function webSpend(amount,commit,fail){
 if(webPending||!webCode)return false;
 webPending=true;webBusy(true);
 const payload={amount,idempotencyKey:crypto.randomUUID()};
 try{
  let result;
  try{result=await webApi('/api/spend',payload);}catch(e){if(e.status)throw e;result=await webApi('/api/spend',payload);}
  if(!Number.isSafeInteger(result.balance)||result.balance<0)throw Error('Не удалось проверить остаток');
  commit({balance:result.balance});
 }catch(e){try{webRefreshBalance(await webApi('/api/me'));}catch{}if(fail)fail();tell(e.status===409?'Недостаточно звёзд.':'Покупка не подтверждена. Проверь баланс.');}
 finally{webPending=false;webBusy(false);}
 return true;
}
function webGiftBuy(lines,fromBasket,n){
 const total=lines.reduce((a,x)=>a+x.g.cost*x.q,0);
 return webSpend(total,receipt=>purchaseLines(lines,fromBasket,receipt),()=>{
  if(fromBasket)openBasket();else if(lines.length===1){buy(lines[0].g);if($('giftQuantity')){$('giftQuantity').value=String(n);updateBulkBuy(lines[0].g);}}
 });
}
function webUpgrade(i,g,sign){return webSpend(g.upgrade,receipt=>upgrade(i,g,sign,receipt),()=>item(i.serial));}
function webGuestCode(){
 sheet('Мои звёзды','<div class="web-guest-code"><b>'+fmt(state.stars)+' звёзд</b><p>Чтобы получить звёзды, отправь создателю свой код профиля или напиши ему в чат.</p><code id="guestProfileCode">'+esc(webCode||'Подключение…')+'</code>'+
 '<button class="blue-button" data-web-chat>Чат с создателем</button></div>',null);
}
function appendGuestChatRows(messages){
 const list=$('webGuestChatList');if(!list)return;
 for(const m of messages){
  if(!Number.isSafeInteger(m.id)||m.id<=webChatCursor||typeof m.text!=='string')continue;
  const row=webText('p',m.text,'web-chat-message '+(m.from==='guest'?'mine':''));
  row.prepend(webText('span',m.from==='guest'?'Ты':'Создатель','web-chat-author'));
  list.append(row);webChatCursor=m.id;
 }
 list.scrollTop=list.scrollHeight;
}
async function refreshGuestChat(){
 if(webChatBusy||!$('webGuestChatList'))return;
 webChatBusy=true;
 try{const r=await webApi('/api/chat?after='+webChatCursor);appendGuestChatRows(r.messages??[]);if(r.hasMore)setTimeout(refreshGuestChat,50);}
 catch{if($('webGuestChatStatus'))$('webGuestChatStatus').textContent='Не удалось обновить чат.';}
 finally{webChatBusy=false;}
}
function openGuestChat(){
 if(!webCode){tell('Подожди, пока откроется профиль.');return;}
 clearInterval(webChatTimer);webChatCursor=0;
 sheet('Чат с создателем','<div class="web-guest-chat"><p class="web-chat-label">Здесь только сообщения, которые ты и создатель отправляете друг другу.</p>'+
 '<div id="webGuestChatList" role="log" aria-label="Сообщения"></div><form id="webGuestChatForm"><label for="webGuestChatText" class="sr-web">Сообщение создателю</label><textarea id="webGuestChatText" required maxlength="400" placeholder="Написать сообщение"></textarea><button type="submit" class="blue-button">Отправить</button></form><p id="webGuestChatStatus" aria-live="polite"></p></div>',null);
 $('webGuestChatForm').addEventListener('submit',async e=>{
  e.preventDefault();const input=$('webGuestChatText'),error=$('webGuestChatStatus'),button=e.target.querySelector('button');const text=input.value.trim();
  if(!text)return;
  button.disabled=true;error.textContent='';
  try{await webApi('/api/chat',{text});if(input.isConnected)input.value='';await refreshGuestChat();}
  catch{if(error.isConnected)error.textContent='Не удалось отправить. Попробуй ещё раз.';}
  finally{if(button.isConnected)button.disabled=false;}
 });
 refreshGuestChat();webChatTimer=setInterval(()=>{if(!$('webGuestChatList')){clearInterval(webChatTimer);return;}if(!document.hidden)refreshGuestChat();},5000);
}
