"""Fix stale checkout controls; keep all wallet API and D1 authorization unchanged."""
import base64,hashlib,json,pathlib,re,sys
def patch(w):
 m=re.search(r'^const SITE_HOME=(.*);$',w,re.M)[1];h=json.loads(m)
 def rp(a,b):
  nonlocal h
  assert h.count(a)==1,(a[:120],h.count(a))
  h=h.replace(a,b,1)
 rp("const batchLimit=100;","""const batchLimit=100;
const selfPurchaseMax=1000000; // Matches the existing /api/spend ledger bound.
function checkoutLimitText(){return 'За одну покупку можно потратить не больше '+starsObjectPhrase(selfPurchaseMax)+'. Уменьши количество.';}
function refreshCheckout(){
 const own=$('payGifts');
 if(own){const g=giftBy(own.dataset.giftPriceId);if(g)updateBulkBuy(g);}
 const basketPay=$('basket-payment');
 if(basketPay) {
  const total=[...basket].reduce((sum,[id,n])=>sum+(giftBy(id)?.cost??0)*n,0);
  basketPay.innerHTML=basketPayment(total);
 }
}
function basketPayment(total) {
 if(total>selfPurchaseMax)return '<p class="sheet-note" role="status">'+checkoutLimitText()+'</p>';
 if(state.stars<total)return insufficient;
 return buttons('<button class="blue-button" data-confirm '+(webPending?'disabled':'')+'>'+esc('Купить за '+starsObjectPhrase(total))+'</button>');
}""")
 rp("button.disabled=total===null||total>state.stars;","button.disabled=webPending||total===null||total>selfPurchaseMax||total>state.stars;")
 rp("error.textContent=n===null?'Введи число от 1 до '+batchLimit+'.':total>state.stars?", "error.textContent=n===null?'Введи число от 1 до '+batchLimit+'.':total>selfPurchaseMax?checkoutLimitText():total>state.stars?")
 rp("$('fundBulk').hidden=!(total!==null&&total>state.stars);","$('fundBulk').hidden=!(total!==null&&total<=selfPurchaseMax&&total>state.stars);")
 rp(" if(!webReceipt)return webGiftBuy(groups,fromBasket,n);"," if(!webReceipt){if(total>selfPurchaseMax){tell(checkoutLimitText());return false;}return webGiftBuy(groups,fromBasket,n);}")
 rp("""  (state.stars<total?insufficient:buttons(primary('Купить за '+starsObjectPhrase(total)))):'<p class="sheet-note">Корзина пуста.</p>';""",
    """  '<div id="basket-payment">'+basketPayment(total)+'</div>':'<p class="sheet-note">Корзина пуста.</p>';""")
 rp(""" sheet('Корзина','<div class="basket-list">'+lines+footer+'</div>',()=>purchaseLines(entries,true));""",""" sheet('Корзина','<div class="basket-list">'+lines+footer+'</div>',()=>purchaseLines(entries,true));
 void webSync();""")
 rp(""" $('giftQuantity').addEventListener('input',()=>updateBulkBuy(g));""",""" $('payGifts').dataset.giftPriceId=g.id;
 $('giftQuantity').addEventListener('input',()=>updateBulkBuy(g));""")
 rp(""" $('giftQuantity').addEventListener('keydown',e=>{if(e.key==='Enter'&&!$('payGifts').disabled){e.preventDefault();$('payGifts').click();}});""",""" $('giftQuantity').addEventListener('keydown',e=>{if(e.key==='Enter'&&!$('payGifts').disabled){e.preventDefault();$('payGifts').click();}});
 void webSync();""")
 rp(""" if(state.stars!==d.balance||changed){
  const next=structuredClone(state);next.stars=d.balance;""",""" const balanceChanged=state.stars!==d.balance;
 if(balanceChanged||changed){
  const next=structuredClone(state);next.stars=d.balance;""")
 rp(""" if($('guestProfileCode'))$('guestProfileCode').textContent=webCode;""",""" if($('guestProfileCode'))$('guestProfileCode').textContent=webCode;
 if(balanceChanged)refreshCheckout();""")
 rp(""" if(on)$('modal').querySelectorAll('[data-confirm], #payGifts').forEach(b=>b.disabled=true);""",""" if(on)$('modal').querySelectorAll('[data-confirm], #payGifts').forEach(b=>b.disabled=true);
 else refreshCheckout();""")
 rp("""if(fail)fail();tell(e.status===409?'Недостаточно звёзд.':'Покупка не подтверждена. Проверь баланс.');""","""if(fail)fail();tell(e.message==='insufficient_balance'?'Недостаточно звёзд.':
  e.message==='operation_limit'?'Достигнут лимит операций этого профиля.':
  e.message==='guest_required'?'Сессия истекла. Обнови страницу.':
  e.message==='origin_rejected'?'Открой сайт напрямую в отдельной вкладке и попробуй снова.':
  'Покупка не подтверждена. Проверь баланс.');""")
 rp("""  if(n*g.cost>state.stars){status.textContent='На балансе не хватает звёзд.';return;}""","""  if(n*g.cost>state.stars){
   btn.disabled=true;await webSync();
   if(!status.isConnected)return;
   btn.disabled=false;
   if(n*g.cost>state.stars){status.textContent='На балансе не хватает звёзд.';return;}
  }""")
 output=re.sub(r'^const SITE_HOME=.*;$',lambda _: 'const SITE_HOME='+json.dumps(h,ensure_ascii=True,separators=(',',':'))+';',w,count=1,flags=re.M)
 hashes=["'sha256-"+base64.b64encode(hashlib.sha256(b.encode()).digest()).decode()+"'" for a,b in re.findall(r'<script([^>]*)>(.*?)</script>',h,re.S) if not re.search(r'\bsrc\s*=',a) and b.strip() and 'application/json' not in a]
 raw=re.search(r"'Content-Security-Policy':(\"[^\n]*?\")\}",output);assert raw
 csp=json.loads(raw[1])
 csp=re.sub(r"(script-src [^;]*?)\s+'sha256-[^;]+",lambda mo:mo[1]+' '+' '.join(hashes),csp,count=1)
 return output[:raw.start(1)]+json.dumps(csp)+output[raw.end(1):]
if __name__=='__main__':
 source,target=map(pathlib.Path,sys.argv[1:3])
 target.write_text(patch(source.read_text()))
