/** Cloudflare Worker ESM; mount handleApi only for /api paths. */
const COOKIE = '__Host-gifts_guest';
const GUEST_AGE = 180 * 24 * 60 * 60;
const MAX_AMOUNT = 1_000_000;
const MAX_BALANCE = 10_000_000;
const MAX_OPERATIONS = 4096;
const MAX_BODY = 2048;
const MAX_THREAD = 500;
const PAGE = 50;
const MAX_GIFT_BATCH = 100;
const MAX_GIFT_INBOX = 5000;
// Audited literal from r4 giftData; never accept pricing from the request.
const giftPrices = Object.freeze({
  "5170145012310081615":15,"5170233102089322756":15,"5170250947678437525":25,"5168103777563050263":25,"5170144170496491616":50,
  "5170314324215857265":50,"5170564780938756245":50,"5168043875654172773":100,"5170690322832818290":100,"5170521118301225164":100,
  "6028601630662853006":50,"5936013938331222567":2000,"5868455043362980631":10000,"5933629604416717361":500,"5915521180483191380":1000,
  "5882125812596999035":100,"5868220813026526561":500,"5933671725160989227":1000,"5868503709637411929":1000,"5936043693864651359":100,
  "5837059369300132790":25,"5915502858152706668":25,"5846226946928673709":50,"6003373314888696650":10,"6003767644426076664":10,
  "6001538689543439169":15,"5841336413697606412":15,"5825480571261813595":15,"5837063436634161765":15,"5983484377902875708":15,
  "5825801628657124140":15,"5933590374185435592":15,"5845776576658015084":15,"5170594532177215681":15,"6003643167683903930":15,
  "5913442287462908725":15,"5821261908354794038":15,"5836780359634649414":15,"5821384757304362229":15,"5846192273657692751":25,
  "5821205665758053411":25,"6003735372041814769":25,"5825895989088617224":25,"6001473264306619020":25,"6028426950047957932":25,
  "5841632504448025405":25,"6023917088358269866":25,"5167939598143193218":25,"5839038009193792264":25,"6023679164349940429":25,
  "5936017773737018241":25,"5841391256135008713":25,"5983259145522906006":25,"5882252952218894938":50,"6028283532500009446":50,
  "5935936766358847989":50,"5915733223018594841":50,"6005564615793050414":50,"5856973938650776169":50,"5983471780763796287":50,
  "5841689550203650524":50,"6023752243218481939":50,"5933543975653737112":50,"5773791997064119815":75,"5981132629905245483":75,
  "5898012527257715797":75,"5807641025165919973":100,"5960747083030856414":100,"6003456431095808759":100,"5895603153683874485":100,
  "6006064678835323371":100,"5900177027566142759":100,"5843762284240831056":100,"5915550639663874519":100,"5998981470310368313":100,
  "5935877878062253519":100,"5830323722413671504":100,"5980789805615678057":100,"5857140566201991735":100,"5913351908466098791":100,
  "5999277561060787166":150,"5832371318007268701":150,"5782988952268964995":150,"5897607679345427347":150,"5933737850477478635":150,
  "5832325860073407546":150,"5936085638515261992":150,"5773725897517433693":150,"5773668482394620318":200,"5933770397739647689":200,
  "5870972044522291836":200,"6005880141270483700":200,"5897581235231785485":200,"5870784783948186838":200,"5981026247860290310":200,
  "6014591077976114307":200,"6042113507581755979":200,"5999298447486747746":250,"5871002671934079382":250,"5963238670868677492":250,
  "5882260270843168924":250,"5895544372761461960":300,"6005659564635063386":300,"5870862540036113469":300,"5832644211639321671":300,
  "5870947077877400011":300,"5830340739074097859":300,"5782984811920491178":350,"5933531623327795414":350,"5868595669182186720":400,
  "5868561433997870501":500,"5859442703032386168":500,"5775966332847654507":500,"5783075783622787539":500,"5879737836550226478":500,
  "5886756255493523118":500,"5913517067138499193":500,"5834918435477259676":500,"6012607142387778152":500,"5818708013426410448":500,
  "5872744075014177223":500,"5956308547863052791":500,"5933937398953018107":1000,"5868348541058942091":1000,"6012435906336654262":1000,
  "5886387158889005864":1000,"5897593557492957738":1000,"5868659926187901653":2500,"5933793770951673155":2500,"5832497899283415733":2500,
  "5882129648002794519":2500,"5839094187366024301":2900,"6005797617768858105":5000,"5902339509239940491":5000,"5870661333703197240":5000,
  "5884080014126745057":5000,"5776227780391864916":5000,"5832279504491381684":5000,"5895328365971244193":5000,"6014675319464657779":5000,
  "5999116401002939514":5000,"6001229799790478558":10000,"6001425315291727333":10000,"5895518353849582541":10000,"5870720080265871962":10000,
  "6014697240977737490":10000,"5775955135867913556":15000,"6050827940390765935":20000,"6046499901846586791":20000,"5834651202612102354":30000,
  "6003477390536213997":41000
});
const GUEST_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const CODE = /^[0-9A-HJKMNP-TV-Z]{12}$/;
const KEY = /^[A-Za-z0-9_-]{8,96}$/;
const TOKEN = /^[0-9a-f]{64}$/;
const utf8 = new TextEncoder();
const now = () => Math.floor(Date.now()/1000);
const asDate = (seconds) => new Date(seconds * 1000).toISOString();
const validAmount = (v) => Number.isSafeInteger(v) && v >= 1 && v <= MAX_AMOUNT;
const validKey = (v) => typeof v === 'string' && KEY.test(v);
const normalizedCode = (v) => {
  if(typeof v !== 'string' || v.length > 32) return '';
  const c = v.trim().toUpperCase().replace(/[- ]/g,'');
  return CODE.test(c) ? c : '';
};
const hex = (b) => Array.from(b,x=>x.toString(16).padStart(2,'0')).join('');
const random = (n) => crypto.getRandomValues(new Uint8Array(n));
const digest = async (value) => hex(new Uint8Array(await crypto.subtle.digest('SHA-256',utf8.encode(value))));
const randomCode = () => Array.from(random(12),v=>GUEST_ALPHABET[v & 31]).join('');
const json = (body,status=200,extra={}) => new Response(JSON.stringify(body),{status,headers:{
  'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store, max-age=0',
  'X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin',
  'Referrer-Policy':'no-referrer',...extra
}});
const error = (code,status,extra) => json({error:code},status,extra);
const activeSql = 'SELECT g.id,g.code,g.balance,g.created_at,p.username,p.display_name,p.default_username FROM guests g LEFT JOIN guest_profiles p ON p.guest_id=g.id WHERE g.token_hash=? AND g.expires_at>?';
const defaultDisplayName = 'Гость';
const randomUsername = () => 'guest_'+randomCode().toLowerCase();
const profileFields = guest => ({username:guest.username,name:guest.display_name ?? defaultDisplayName});
const selfFields = guest => {
  const {username,name:displayName}=profileFields(guest);
  return {code:guest.code,balance:guest.balance,username,displayName};
};
function normalizedUsername(value) {
  if(typeof value!=='string' || value.length>48) return '';
  const trimmed=value.trim().replace(/^@/,'');
  return /^[A-Za-z0-9_]{3,30}$/.test(trimmed) ? trimmed.toLowerCase() : '';
}
function safeDisplayName(value) {
  if(typeof value!=='string' || value.length>72) return '';
  const name=value.trim().normalize('NFC');
  if(!name || Array.from(name).length>32 || /[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/u.test(name)) return '';
  return /[^\p{Z}\p{M}]/u.test(name) ? name : '';
}
const chatSelect = 'SELECT seq AS id,sender,text,created_at FROM guest_chat WHERE guest_id=? AND seq>? ORDER BY seq LIMIT ?';
const limits = (from,amount) => from === 'grant' ? MAX_BALANCE-amount : amount;

function originAllowed(request,env,write) {
  let target = new URL(request.url).origin;
  if (typeof env.PUBLIC_ORIGIN==='string' && env.PUBLIC_ORIGIN) {
    try {const u=new URL(env.PUBLIC_ORIGIN);if(!['http:','https:'].includes(u.protocol))return false;target=u.origin;}
    catch {return false;}
  }
  const supplied = request.headers.get('Origin');
  const fetchSite = request.headers.get('Sec-Fetch-Site');
  if (fetchSite === 'cross-site') return false;
  return supplied ? supplied === target : (!write && fetchSite !== 'same-site');
}

async function body(request) {
  const type = (request.headers.get('Content-Type') || '').split(';',1)[0].trim().toLowerCase();
  if (type !== 'application/json') throw new RequestError(415,'json_required');
  const announced = request.headers.get('Content-Length');
  if (announced !== null && (!/^\d+$/.test(announced) || Number(announced)>MAX_BODY)) throw new RequestError(413,'body_too_large');
  if (!request.body) throw new RequestError(400,'invalid_json');
  const reader = request.body.getReader();
  const bytes = new Uint8Array(MAX_BODY);
  let length = 0;
  try {
    for (;;) {
      const {done,value} = await reader.read();
      if(done) break;
      if(length+value.length>MAX_BODY) {await reader.cancel();throw new RequestError(413,'body_too_large');}
      bytes.set(value,length); length+=value.length;
    }
  } finally {reader.releaseLock();}
  try {
    const data = JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(0,length)));
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error();
    return data;
  } catch {throw new RequestError(400,'invalid_json');}
}
class RequestError extends Error {constructor(status,code){super(code);this.status=status;this.code=code;}}

function sessionToken(request) {
  const raw=request.headers.get('Cookie') || '';
  if (raw.length>8192) return '';
  const values=raw.split(';').map(c=>c.trim()).filter(c=>c.startsWith(COOKIE+'='));
  if(values.length !== 1) return '';
  const token=values[0].slice(COOKIE.length+1);
  return TOKEN.test(token) ? token : '';
}
async function guestSession(request,db,ts) {
  const token=sessionToken(request);
  if(!token) return null;
  const tokenHash=await digest(token);
  const guest=await db.prepare(activeSql).bind(tokenHash,ts).first();
  return guest ? {guest,tokenHash} : null;
}

function networkKey(request) {
  // The host-provided IP is used only transiently by an optional edge rate limiter.
  const ip=request.headers.get('CF-Connecting-IP');
  return ip && /^[0-9a-f:.]{3,48}$/i.test(ip) ? ip : 'unknown';
}
async function allowed(binding,key) {
  if (!binding || typeof binding.limit !== 'function') return true;
  try {return (await binding.limit({key})).success === true;}
  catch {return false;}
}
const throttled=()=>error('rate_limited',429,{'Retry-After':'60'});

async function ensureGuestProfile(db,guest) {
  if(guest.username) return guest;
  for(let n=0;n<4;n++) {
    const username=randomUsername();
    const p=await db.prepare(
      'INSERT INTO guest_profiles(guest_id,default_username,username,display_name) VALUES(?,?,?,?) '+
      'ON CONFLICT DO NOTHING RETURNING default_username,username,display_name'
    ).bind(guest.id,username,username,defaultDisplayName).first();
    if(p) return {...guest,...p};
    const existing=await db.prepare('SELECT default_username,username,display_name FROM guest_profiles WHERE guest_id=?').bind(guest.id).first();
    if(existing) return {...guest,...existing};
  }
  throw new Error('guest profile unavailable');
}

const TON_UNIT=1_000_000_000;
const TON_ONE_MAX=10_000*TON_UNIT;
const TON_ACCOUNT_MAX=100_000*TON_UNIT;
function decimalTon(n){
  const value=Number.isSafeInteger(n)&&n>=0?n:0;
  const fraction=String(value%TON_UNIT).padStart(9,'0').replace(/0+$/,'');
  return String(Math.floor(value/TON_UNIT))+(fraction?'.'+fraction:'');
}
function parseTon(raw){
  if(typeof raw!=='string')return null;
  const m=/^(\d{1,5})(?:[.,](\d{1,9}))?$/.exec(raw.trim());
  if(!m)return null;
  const result=Number(m[1])*TON_UNIT+Number((m[2]??'').padEnd(9,'0'));
  return Number.isSafeInteger(result)&&result>=1&&result<=TON_ONE_MAX?result:null;
}
async function selfTonFields(db,guest){
  const out=selfFields(await ensureGuestProfile(db,guest));
  const row=await db.prepare('SELECT COALESCE(SUM(amount_nano),0) AS balance FROM ton_grants WHERE guest_id=?').bind(guest.id).first();
  return {...out,tonBalance:decimalTon(row?.balance??0)};
}
async function grantTon(request,env,ts){
  const {code,idempotencyKey,amount}=await body(request);
  const target=normalizedCode(code),nano=parseTon(amount);
  if(!target||!validKey(idempotencyKey)||nano===null)return error('invalid_operation',400);
  const statements=[
    env.DB.prepare("INSERT INTO ton_grants(request_key,guest_id,amount_nano,created_at) SELECT ?,id,?,? FROM guests WHERE code=? AND expires_at>? AND (SELECT COALESCE(SUM(amount_nano),0) FROM ton_grants WHERE guest_id=guests.id)<=? AND (SELECT COUNT(*) FROM ton_grants WHERE guest_id=guests.id)<? ON CONFLICT DO NOTHING")
      .bind(idempotencyKey,nano,ts,target,ts,TON_ACCOUNT_MAX-nano,MAX_OPERATIONS),
    env.DB.prepare("SELECT (SELECT COALESCE(SUM(amount_nano),0) FROM ton_grants WHERE guest_id=g.id) AS balance,e.amount_nano AS applied,e.guest_id AS applied_guest,g.id AS target_id FROM guests g LEFT JOIN ton_grants e ON e.request_key=? WHERE g.code=? AND g.expires_at>?")
      .bind(idempotencyKey,target,ts)
  ];
  const batch=await env.DB.batch(statements),row=batch[1].results[0];
  if(!row)return error('guest_not_found',404);
  if(row.applied==null)return error('balance_limit',409);
  return row.applied===nano&&row.applied_guest===row.target_id?json({code:target,tonBalance:decimalTon(row.balance)}):error('idempotency_conflict',409);
}

async function me(request,env,ts) {
  const seen=await guestSession(request,env.DB,ts);
  if(seen) return json(await selfTonFields(env.DB,seen.guest));
  if(!(await allowed(env.GUEST_CREATE_LIMITER,networkKey(request)))) return throttled();
  for(let n=0;n<3;n++) {
    const token=hex(random(32)),code=randomCode(),hash=await digest(token);
    const q=await env.DB.prepare(
      'INSERT INTO guests(code,token_hash,created_at,expires_at) VALUES(?,?,?,?) ON CONFLICT DO NOTHING RETURNING id,code,balance'
    ).bind(code,hash,ts,ts+GUEST_AGE).first();
    if(q) return json(await selfTonFields(env.DB,q),200,{
      'Set-Cookie':COOKIE+'='+token+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age='+GUEST_AGE
    });
  }
  return error('unavailable',503);
}

function normalizedEmail(value) {
  return typeof value==='string' && value.length<=254 && /^[^\s@,]+@[^\s@,]+$/.test(value.trim()) ? value.trim().toLowerCase() : '';
}
async function adminAuthorized(request,env) {
  if(env.SITES_TRUST_AUTH==='1') {
    const id=request.headers.get('oai-authenticated-user-id');
    const email=normalizedEmail(request.headers.get('oai-authenticated-user-email'));
    const owner=normalizedEmail(env.OWNER_EMAIL);
    if(id && id.length<=256 && !/[,\s]/.test(id) && email && email===owner) return true;
  }
  const header=request.headers.get('Authorization') || '';
  const expected=env.ADMIN_TOKEN;
  if(typeof expected!=='string' || !/^[A-Za-z0-9_~+./=-]{32,256}$/.test(expected)) return false;
  const match=/^Bearer ([A-Za-z0-9_~+./=-]{32,256})$/i.exec(header);
  if(!match) return false;
  // Standard Web Crypto HMAC verification provides fixed-length native comparison.
  const keyAlgorithm={name:'HMAC',hash:'SHA-256'};
  const a=await crypto.subtle.importKey('raw',utf8.encode(match[1]),keyAlgorithm,false,['sign']);
  const b=await crypto.subtle.importKey('raw',utf8.encode(expected),keyAlgorithm,false,['verify']);
  const context=utf8.encode('gifts-admin-authorization-v1');
  return await crypto.subtle.verify('HMAC',b,await crypto.subtle.sign('HMAC',a,context),context);
}

async function spend(request,env,ts) {
  const session=await guestSession(request,env.DB,ts);
  if(!session) return error('guest_required',401);
  if(!(await allowed(env.GUEST_SPEND_LIMITER,session.tokenHash))) return throttled();
  const {idempotencyKey,amount}=await body(request);
  if(!validKey(idempotencyKey) || !validAmount(amount)) return error('invalid_operation',400);
  const id=session.guest.id;
  const statements=[
    env.DB.prepare("INSERT INTO wallet_events(guest_id,kind,request_key,amount,created_at) SELECT id,'spend',?,?,? FROM guests WHERE id=? AND expires_at>? AND balance>=? AND (SELECT COUNT(*) FROM wallet_events WHERE guest_id=?)<? ON CONFLICT DO NOTHING")
      .bind(idempotencyKey,amount,ts,id,ts,limits('spend',amount),id,MAX_OPERATIONS),
    env.DB.prepare("SELECT g.balance,e.amount AS applied, (SELECT COUNT(*) FROM wallet_events WHERE guest_id=g.id) AS operations FROM guests g LEFT JOIN wallet_events e ON e.guest_id=g.id AND e.kind='spend' AND e.request_key=? WHERE g.id=? AND g.expires_at>?")
      .bind(idempotencyKey,id,ts)
  ];
  const result=await env.DB.batch(statements);
  const row=result[1].results[0];
  if(!row) return error('guest_required',401);
  if(row.applied!=null) return row.applied===amount ? json({balance:row.balance}) : error('idempotency_conflict',409);
  return row.operations>=MAX_OPERATIONS ? error('operation_limit',409) : json({error:'insufficient_balance',balance:row.balance},409);
}

async function grant(request,env,ts) {
  const {code,idempotencyKey,amount}=await body(request);
  const target=normalizedCode(code);
  if(!target||!validKey(idempotencyKey)||!validAmount(amount)) return error('invalid_operation',400);
  const statements=[
    env.DB.prepare("INSERT INTO wallet_events(guest_id,kind,request_key,amount,created_at) SELECT id,'grant',?,?,? FROM guests WHERE code=? AND expires_at>? AND balance<=? AND (SELECT COUNT(*) FROM wallet_events WHERE guest_id=guests.id)<? ON CONFLICT DO NOTHING")
      .bind(idempotencyKey,amount,ts,target,ts,limits('grant',amount),MAX_OPERATIONS),
    env.DB.prepare("SELECT g.balance,e.amount AS applied, applied_guest.code AS appliedCode,(SELECT COUNT(*) FROM wallet_events WHERE guest_id=g.id) AS operations FROM guests g LEFT JOIN wallet_events e ON e.kind='grant' AND e.request_key=? LEFT JOIN guests applied_guest ON applied_guest.id=e.guest_id WHERE g.code=? AND g.expires_at>?")
      .bind(idempotencyKey,target,ts)
  ];
  const result=await env.DB.batch(statements);
  const row=result[1].results[0];
  if(!row) return error('guest_not_found',404);
  if(row.applied!=null) return row.applied===amount && row.appliedCode===target
    ? json({code:target,balance:row.balance}) : error('idempotency_conflict',409);
  return row.operations>=MAX_OPERATIONS ? error('operation_limit',409) : error('balance_limit',409);
}

const chatDisplay = (row) => ({id:row.id,from:row.sender,text:row.text,createdAt:asDate(row.created_at)});
function chatCursor(url) {
  const value=url.searchParams.get('after');
  if(value===null) return 0;
  if(!/^(?:0|[1-9][0-9]{0,2})$/.test(value) || Number(value)>MAX_THREAD) throw new RequestError(400,'invalid_cursor');
  return Number(value);
}
async function readChat(db,id,url) {
  const after=chatCursor(url);
  const result=await db.prepare(chatSelect).bind(id,after,PAGE+1).all();
  const page=result.results.slice(0,PAGE).map(chatDisplay);
  return json({messages:page,nextAfter:page.length?page[page.length-1].id:after,hasMore:result.results.length>PAGE});
}
function chatText(raw) {
  if(typeof raw!=='string' || raw.length>800) return '';
  const clean=raw.trim();
  if(!clean || Array.from(clean).length>400 || /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(clean)) return '';
  return clean;
}
async function writeChat(db,id,from,text,ts) {
  if(!text) return error('invalid_message',400);
  const row=await db.prepare(
    'INSERT INTO guest_chat(guest_id,seq,sender,text,created_at) SELECT ?,n+1,?,?,? FROM (SELECT COALESCE(MAX(seq),0) AS n FROM guest_chat WHERE guest_id=?) WHERE n<? RETURNING seq AS id,sender,text,created_at'
  ).bind(id,from,text,ts,id,MAX_THREAD).first();
  return row ? json({message:chatDisplay(row)},201) : error('thread_limit',409);
}
async function guestChat(request,env,ts,url) {
  const session=await guestSession(request,env.DB,ts);
  if(!session) return error('guest_required',401);
  if(request.method==='GET') return readChat(env.DB,session.guest.id,url);
  if(!(await allowed(env.GUEST_CHAT_LIMITER,session.tokenHash))) return throttled();
  const data=await body(request);
  return writeChat(env.DB,session.guest.id,'guest',chatText(data.text),ts);
}
async function adminChat(request,env,ts,url) {
  const data=request.method==='POST' ? await body(request) : null;
  const code=normalizedCode(data?data.code:url.searchParams.get('code'));
  if(!code) return error('invalid_code',400);
  const guest=await env.DB.prepare('SELECT id FROM guests WHERE code=? AND expires_at>?').bind(code,ts).first();
  if(!guest) return error('guest_not_found',404);
  return data ? writeChat(env.DB,guest.id,'owner',chatText(data.text),ts) : readChat(env.DB,guest.id,url);
}
async function updateProfile(request,env,ts) {
  const session=await guestSession(request,env.DB,ts);
  if(!session) return error('guest_required',401);
  if(!(await allowed(env.GUEST_PROFILE_LIMITER,session.tokenHash))) return throttled();
  const data=await body(request);
  const username=normalizedUsername(data.username),name=safeDisplayName(data.name);
  if(!username||!name) return error('invalid_profile',400);
  const guest=await ensureGuestProfile(env.DB,session.guest);
  if(username.startsWith('guest_') && username!==guest.default_username) return error('reserved_username',400);
  const updated=await env.DB.prepare(
    'UPDATE guest_profiles SET username=?,display_name=? WHERE guest_id=? AND NOT EXISTS '+
    '(SELECT 1 FROM guest_profiles WHERE username=? AND guest_id<>?) RETURNING username,display_name'
  ).bind(username,name,guest.id,username,guest.id).first();
  return updated ? json({username:updated.username,name:updated.display_name}) : error('username_taken',409);
}
async function lookupProfile(request,env,ts,url,admin) {
  const username=normalizedUsername(url.searchParams.get('username'));
  if(!username) return error('invalid_username',400);
  if(!admin && !(await allowed(env.PUBLIC_LOOKUP_LIMITER,networkKey(request)))) return throttled();
  const fields = admin ? 'g.code,g.balance,g.created_at,p.username,p.display_name' : 'p.username,p.display_name';
  const found=await env.DB.prepare('SELECT '+fields+' FROM guest_profiles p JOIN guests g ON g.id=p.guest_id WHERE p.username=? AND g.expires_at>?')
    .bind(username,ts).first();
  if(!found) return error('profile_not_found',404);
  const published={username:found.username,name:found.display_name};
  return admin ? json({...published,code:found.code,balance:found.balance,createdAt:asDate(found.created_at)}) : json(published);
}
async function listGuests(db,ts,url) {
  const after=url.searchParams.get('after');
  let cursor=0;
  if(after!==null) {
    const code=normalizedCode(after);
    if(!code) return error('invalid_cursor',400);
    const prior=await db.prepare('SELECT id FROM guests WHERE code=?').bind(code).first();
    if(!prior) return error('invalid_cursor',400);
    cursor=prior.id;
  }
  const result=await db.prepare('SELECT code,balance,created_at FROM guests WHERE expires_at>? AND id>? ORDER BY id LIMIT ?').bind(ts,cursor,PAGE+1).all();
  const rows=result.results.slice(0,PAGE);
  return json({guests:rows.map(r=>({code:r.code,balance:r.balance,createdAt:asDate(r.created_at)})),
    nextAfter:result.results.length>PAGE ? rows[rows.length-1].code : null});
}

async function sendCatalogGift(request,env,ts) {
  const session=await guestSession(request,env.DB,ts);
  if(!session) return error('guest_required',401);
  if(!(await allowed(env.GUEST_GIFT_SEND_LIMITER ?? env.GUEST_SPEND_LIMITER,session.tokenHash))) return throttled();
  const data=await body(request),username=normalizedUsername(data.username);
  const {giftId,quantity,idempotencyKey}=data;
  if(!username || typeof giftId!=='string' || !Object.hasOwn(giftPrices,giftId) ||
     !Number.isSafeInteger(quantity) || quantity<1 || quantity>MAX_GIFT_BATCH || !validKey(idempotencyKey)) {
    return error('invalid_operation',400);
  }
  const guest=await ensureGuestProfile(env.DB,session.guest),unit=giftPrices[giftId],amount=unit*quantity,id=guest.id;
  const statements=[
    env.DB.prepare(
      'INSERT INTO guest_gift_deliveries(recipient_id,inbox_id,sender_id,request_key,target_username,from_username,gift_id,quantity,unit_cost,created_at) '+
      'SELECT r.id,COALESCE((SELECT MAX(inbox_id) FROM guest_gift_deliveries WHERE recipient_id=r.id),0)+1,'+
      's.id,?,rp.username,sp.username,?,?,?,? FROM guests s JOIN guest_profiles sp ON sp.guest_id=s.id '+
      'JOIN guest_profiles rp ON rp.username=? JOIN guests r ON r.id=rp.guest_id '+
      'WHERE s.id=? AND s.id<>r.id AND s.expires_at>? AND r.expires_at>? AND s.balance>=? '+
      'AND (SELECT COUNT(*) FROM guest_gift_deliveries WHERE sender_id=s.id)<? '+
      'AND COALESCE((SELECT MAX(inbox_id) FROM guest_gift_deliveries WHERE recipient_id=r.id),0)<? '+
      'ON CONFLICT DO NOTHING'
    ).bind(idempotencyKey,giftId,quantity,unit,ts,username,id,ts,ts,amount,MAX_OPERATIONS,MAX_GIFT_INBOX),
    env.DB.prepare(
      'SELECT s.balance, d.target_username,d.gift_id,d.quantity, r.id AS target_id,'+
      '(SELECT COUNT(*) FROM guest_gift_deliveries WHERE sender_id=s.id) AS sent_count,'+
      'COALESCE((SELECT MAX(inbox_id) FROM guest_gift_deliveries WHERE recipient_id=r.id),0) AS inbox_end '+
      'FROM guests s LEFT JOIN guest_gift_deliveries d ON d.sender_id=s.id AND d.request_key=? '+
      'LEFT JOIN guest_profiles rp ON rp.username=? LEFT JOIN guests r ON r.id=rp.guest_id AND r.expires_at>? '+
      'WHERE s.id=? AND s.expires_at>?'
    ).bind(idempotencyKey,username,ts,id,ts)
  ];
  const batch=await env.DB.batch(statements),row=batch[1].results[0];
  if(!row) return error('guest_required',401);
  if(row.gift_id!=null) return row.target_username===username && row.gift_id===giftId && row.quantity===quantity
    ? json({balance:row.balance}) : error('idempotency_conflict',409);
  if(row.target_id==null) return error('recipient_not_found',404);
  if(row.target_id===id) return error('cannot_send_to_self',400);
  if(row.balance<amount) return json({error:'insufficient_balance',balance:row.balance},409);
  return row.sent_count>=MAX_OPERATIONS || row.inbox_end>=MAX_GIFT_INBOX
    ? error('delivery_limit',409) : error('unavailable',503);
}
async function giftInbox(request,env,ts,url) {
  const guest=await guestSession(request,env.DB,ts);
  if(!guest) return error('guest_required',401);
  const param=url.searchParams.get('after') ?? '0';
  if(!/^(?:0|[1-9][0-9]{0,3})$/.test(param) || Number(param)>MAX_GIFT_INBOX) return error('invalid_cursor',400);
  const after=Number(param);
  const rows=(await env.DB.prepare(
    'SELECT inbox_id AS id,gift_id AS giftId,quantity,from_username AS fromUsername,created_at FROM guest_gift_deliveries '+
    'WHERE recipient_id=? AND inbox_id>? ORDER BY inbox_id LIMIT ?'
  ).bind(guest.guest.id,after,PAGE+1).all()).results;
  const deliveries=rows.slice(0,PAGE).map(d=>({id:d.id,giftId:d.giftId,quantity:d.quantity,fromUsername:d.fromUsername,createdAt:asDate(d.created_at)}));
  return json({deliveries,nextAfter:deliveries.length?deliveries[deliveries.length-1].id:after,hasMore:rows.length>PAGE});
}

const allowedMethods=new Map([
  ['/api/me',['GET']],['/api/spend',['POST']],['/api/chat',['GET','POST']],['/api/gifts/send',['POST']],['/api/gifts/inbox',['GET']],
  ['/api/admin/check',['GET']],['/api/admin/grant',['POST']],['/api/admin/ton/grant',['POST']],['/api/admin/guests',['GET']],
  ['/api/admin/chat',['GET','POST']],['/api/profile',['POST']],['/api/lookup',['GET']],['/api/admin/lookup',['GET']]
]);
export async function handleApi(request,env={}) {
  const url=new URL(request.url),path=url.pathname,methods=allowedMethods.get(path);
  if(!methods) return error('not_found',404);
  if(!methods.includes(request.method)) return error('method_not_allowed',405,{'Allow':methods.join(', ')});
  if(!originAllowed(request,env,request.method==='POST')) return error('origin_rejected',403);
  const ts=now(),admin=path.startsWith('/api/admin/');
  try {
    if(admin) {
      // Rate-limit attempted credential checks, before touching the database.
      if(!(await allowed(env.ADMIN_LIMITER,networkKey(request)))) return throttled();
      if(!(await adminAuthorized(request,env))) return error('admin_required',401);
      if(path==='/api/admin/check') return json({ok:true});
    }
    if(!env.DB || typeof env.DB.prepare!=='function') return error('unavailable',503);
    if(path==='/api/me') return await me(request,env,ts);
    if(path==='/api/spend') return await spend(request,env,ts);
    if(path==='/api/gifts/send') return await sendCatalogGift(request,env,ts);
    if(path==='/api/gifts/inbox') return await giftInbox(request,env,ts,url);
    if(path==='/api/chat') return await guestChat(request,env,ts,url);
    if(path==='/api/profile') return await updateProfile(request,env,ts);
    if(path==='/api/lookup'||path==='/api/admin/lookup') return await lookupProfile(request,env,ts,url,admin);
    if(path==='/api/admin/grant') return await grant(request,env,ts);
    if(path==='/api/admin/ton/grant') return await grantTon(request,env,ts);
    if(path==='/api/admin/chat') return await adminChat(request,env,ts,url);
    return await listGuests(env.DB,ts,url);
  } catch (e) {
    return e instanceof RequestError ? error(e.code,e.status) : error('unavailable',503);
  }
}
export default {fetch:handleApi};
