/**
 * "Add the whole list to the Shufersal cart" – a bookmarklet the parent installs once in their browser.
 *
 * Shufersal has no public cart API, but its own site adds a whole shopping list in one request
 * (`miglog.cart.addBulk`, the same call behind "add list to cart" in the site's personal area).
 * The bookmarklet runs on shufersal.co.il, in the parent's own logged-in session, and calls exactly that:
 * one request for the whole list, then item by item for whatever didn't make it in.
 * The request "succeeds" even when products weren't added, so the result is read per product from
 * `miglog.cart.modifications` (statusCode success / noStock / …), which the site fills after each add.
 * Checked against Shufersal's terms (14.4.2025): private use of your own cart, no scanning or load on the site.
 *
 * The list travels in the page address (#bayit=…) and is also copied to the clipboard,
 * in case the address is lost on the way (e.g. after logging in) – the bookmarklet then asks to paste it.
 */
import type { ShoppingItem } from '../types'

export const shufersalHome = 'https://www.shufersal.co.il/online/he/'

/** Shufersal's online code: "P_" + barcode; old Israeli barcodes 7290000… use the short form (7290000066318 → P_66318). */
export function shufersalCode(barcode: string): string {
  const m = barcode.match(/^7290000(\d+)$/)
  return `P_${m ? m[1].replace(/^0+/, '') : barcode}`
}

export interface CartLine { c: string; q: number; n: string }

export const cartLines = (items: ShoppingItem[]): CartLine[] =>
  items.filter((i) => i.code).map((i) => ({ c: shufersalCode(i.code!), q: i.qty, n: i.name }))

export const cartCode = (lines: CartLine[]) => `BAYIT:${JSON.stringify(lines)}`
export const cartUrl = (lines: CartLine[]) => `${shufersalHome}#bayit=${encodeURIComponent(JSON.stringify(lines))}`

const source = `(async()=>{
const APP=__APP__,TOK=__TOK__;
const H='#bayit=';let s=location.hash.indexOf(H)===0?decodeURIComponent(location.hash.slice(H.length)):'';
if(!s)s=prompt('הדביקו כאן את קוד הרשימה מאפליקציית "הבית שלנו"\\n(או השאירו ריק כדי רק לעדכן קופונים)')||'';
s=s.trim();if(s.indexOf('BAYIT:')===0)s=s.slice(6);
let L=[];if(s){try{L=JSON.parse(s)}catch(e){alert('הקוד לא תקין. חזרו לאפליקציה ולחצו שוב על "להוסיף הכול לעגלה".');return}}
const C=window.miglog&&miglog.cart;if(!C||!C.addBulk||!window.ACC){alert('הכפתור עובד רק בתוך אתר שופרסל אונליין. פתחו את האתר ולחצו שוב.');return}
const X={openFrom:'LIST',recommendationType:'REGULAR'};
const E=i=>({productCode:i.c,frontQuantity:i.q,quantity:i.q,sellingMethod:null,comment:'',affiliateCode:''});
const W=t=>new Promise(r=>setTimeout(r,t));
const st={};
const A=async a=>{const m0=[];C.modifications=m0;
const ok=await new Promise(r=>C.addBulk(a.map(E),X).then(()=>r(1),()=>r(0)));
for(let k=0;k<30&&ok&&C.modifications===m0;k++)await W(100);
for(const x of C.modifications||[])if(x&&x.productCode)st[x.productCode]=x.statusCode};
if(L.length){await A(L);for(const i of L)if(!st[i.c]){await A([i]);if(!st[i.c])st[i.c]='missing'}}
const ok=[],none=[],other=[];
for(const i of L){const v=st[i.c];(v==='success'?ok:v==='noStock'?none:other).push(i.n+(v==='success'||v==='noStock'||v==='missing'?'':' ('+v+')'))}
history.replaceState(null,'',location.pathname+location.search);
const act=[];let all=[];
try{const P=ACC.config.encodedContextPath;
all=(await(await fetch(P+'/my-account/coupons/my-coupons',{headers:{Accept:'application/json'}})).json()).myCoupons||[];
for(let k=0;k<all.length;k+=4)await Promise.all(all.slice(k,k+4).map(async x=>{try{const t=await(await fetch(P+'/promotionPopup/'+x.promotionCode)).text();x.codes=[...new Set(t.match(/P_\\d+/g)||[])]}catch(e){x.codes=[]}}));
const want=new Set(L.map(i=>i.c));
for(const x of all){const d=new DOMParser().parseFromString(x.display||'','text/html').body;
const g=d.querySelector('img.pic');x.t=((g&&g.getAttribute('alt'))||'').replace(/<!--[^>]*-->/g,'').replace(/\\s+/g,' ').trim().slice(0,140);
x.ty=(x.couponType&&x.couponType.couponTypeTitle)||'';
if(!x.activated&&x.codes.some(c=>want.has(c))){
const r=await new Promise(res=>$.ajax({url:P+'/my-account/coupons/activate-coupon',type:'POST',data:JSON.stringify({couponCode:x.couponCode}),contentType:'application/json'}).then(d=>res(d&&d.activated),()=>res(0)));
if(r){x.activated=true;act.push(x.t)}}}
}catch(e){}
const cp=all.map(x=>({p:x.promotionCode,t:x.t,ty:x.ty,e:x.expiryDate,a:!!x.activated,c:x.codes}));
let sent=!APP||!cp.length;
if(!sent)sent=await Promise.race([fetch(APP+'/api/coupons',{method:'POST',mode:'no-cors',headers:{'Content-Type':'text/plain'},body:JSON.stringify({t:TOK,c:cp})}).then(()=>true,()=>false),W(5000).then(()=>false)]);
if(!sent){const b=document.createElement('button');b.textContent='🎟️ לשלוח את הקופונים לאפליקציה "הבית שלנו"';
b.style.cssText='position:fixed;bottom:24px;left:50%;transform:translateX(-50%);z-index:2147483647;background:#7c3aed;color:#fff;font:bold 18px sans-serif;padding:14px 22px;border:0;border-radius:16px;box-shadow:0 4px 24px rgba(0,0,0,.35);cursor:pointer';
b.onclick=()=>{window.open(APP+'/#coupons='+encodeURIComponent(JSON.stringify(cp)),'_blank');b.remove()};document.body.appendChild(b)}
alert((L.length?'🛒 נוספו לעגלה '+ok.length+' מתוך '+L.length+' מוצרים':'🎟️ נמצאו '+all.length+' קופונים בחשבון')
+(none.length?'\\n\\nאזלו במלאי באזור המשלוח שלכם:\\n'+none.join('\\n'):'')
+(other.length?'\\n\\nלא נכנסו לעגלה (צריך להוסיף ידנית):\\n'+other.join('\\n'):'')
+(act.length?'\\n\\n🎟️ הופעלו קופונים על מה שבעגלה:\\n'+act.join('\\n'):'')
+(sent?'':'\\n\\nכדי לראות את הקופונים באפליקציה – לחצו על הכפתור הסגול למטה.'));
})()`

/**
 * The bookmark's address. `app` = the family app's address (where the coupons found in the account are sent),
 * `token` = a key that only lets the bookmarklet post coupons (see /api/coupons on the server).
 */
export const bookmarklet = (app: string, token: string) =>
  'javascript:' + encodeURIComponent(source.replace('__APP__', JSON.stringify(app)).replace('__TOK__', JSON.stringify(token)).replace(/\n/g, ''))
