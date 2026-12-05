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
const H='#bayit=';let s=location.hash.indexOf(H)===0?decodeURIComponent(location.hash.slice(H.length)):'';
if(!s)s=prompt('הדביקו כאן את קוד הרשימה מאפליקציית "הבית שלנו"')||'';
s=s.trim();if(!s)return;if(s.indexOf('BAYIT:')===0)s=s.slice(6);
let L;try{L=JSON.parse(s)}catch(e){alert('הקוד לא תקין. חזרו לאפליקציה ולחצו שוב על "להוסיף הכול לעגלה".');return}
const C=window.miglog&&miglog.cart;if(!C||!C.addBulk){alert('הכפתור עובד רק בתוך אתר שופרסל אונליין. פתחו את האתר ולחצו שוב.');return}
const X={openFrom:'LIST',recommendationType:'REGULAR'};
const E=i=>({productCode:i.c,frontQuantity:i.q,quantity:i.q,sellingMethod:null,comment:'',affiliateCode:''});
const W=t=>new Promise(r=>setTimeout(r,t));
const st={};
const A=async a=>{const m0=[];C.modifications=m0;
const ok=await new Promise(r=>C.addBulk(a.map(E),X).then(()=>r(1),()=>r(0)));
for(let k=0;k<30&&ok&&C.modifications===m0;k++)await W(100);
for(const x of C.modifications||[])if(x&&x.productCode)st[x.productCode]=x.statusCode};
await A(L);
for(const i of L)if(!st[i.c]){await A([i]);if(!st[i.c])st[i.c]='missing'}
const ok=[],none=[],other=[];
for(const i of L){const v=st[i.c];(v==='success'?ok:v==='noStock'?none:other).push(i.n+(v==='success'||v==='noStock'||v==='missing'?'':' ('+v+')'))}
history.replaceState(null,'',location.pathname+location.search);
alert('🛒 נוספו לעגלה '+ok.length+' מתוך '+L.length+' מוצרים'
+(none.length?'\\n\\nאזלו במלאי באזור המשלוח שלכם:\\n'+none.join('\\n'):'')
+(other.length?'\\n\\nלא נכנסו לעגלה (צריך להוסיף ידנית):\\n'+other.join('\\n'):''));
})()`

/** The bookmark's address. */
export const bookmarklet = 'javascript:' + encodeURIComponent(source.replace(/\n/g, ''))
