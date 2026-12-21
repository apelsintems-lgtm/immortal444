let webPending=false, webCode='', webFirst=true, webChatTimer=null, webChatBusy=false, webChatCursor=0;
function webText(tag,text,cls=''){const e=document.createElement(tag);e.className=cls;e.textContent=text;return e;}
async function webApi(path,body=null){
 const options={cache:'no-store',credentials:'same-origin',headers:{Accept:'application/json'}};
 if(body){options.method='POST';options.headers['Content-Type']='application/json';options.body=JSON.stringify(body);}
 const r=await fetch(path,options);let d={};try{d=await r.json();}catch{}
 if(!r.ok){const e=new Error(d.error??'Сервис временно недоступен');e.status=r.status;throw e;}return d;
}
function webValid(p){return p&&typeof p.code==='string'&&/^[A-Za-z0-9_-]{6,80}$/.test(p.code)&&Number.isSafeInteger(p.balance)&&p.balance>=0;}
function webRefreshBalance(d){
 if(!webValid(d))return;
 const switched=webFirst||webCode!==d.code;
 if(switched){
  webFirst=false;webCode=d.code;key='gifts-web-profile-v1:'+d.code;state=initial();restore();
 }
 if(state.stars!==d.balance){const next=structuredClone(state);next.stars=d.balance;save(next);}
 else if(switched||!$('screenTitle').textContent)render();
 if($('guestProfileCode'))$('guestProfileCode').textContent=webCode;
}
async function webSync(){try{const p=await webApi('/api/me');if(!webPending)webRefreshBalance(p);}catch{if(webFirst)tell('Не удалось открыть профиль. Обнови страницу.');}}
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
