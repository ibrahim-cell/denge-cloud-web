import { roundMoney } from './finance-core.js';
const VALID_STATUSES=new Set(['matched','pending','diff']);
const TOLERANCE=0.009;
function amountOf(v){const n=Number(v);return Number.isFinite(n)?roundMoney(n):0}
function dateOf(t){return String(t&&(t.date||t.createdAt)||'').slice(0,10)}
function statusOf(t,fallback='matched'){const s=String(t&&t.status||'');return VALID_STATUSES.has(s)?s:fallback}
function normalizedText(v){return String(v||'').toLocaleLowerCase('tr-TR').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/ı/g,'i').trim()}
/** Read-only YS wallet projection: only a positive physical cash difference becomes a Nakit tip. */
export function buildReconciliationRowsCore(transactions,options={}){
 const list=Array.isArray(transactions)?transactions:[],account=String(options.ysAccountName||''),from=String(options.startDate||''),to=String(options.endDate||''),rows=[];
 const inPeriod=t=>{const d=dateOf(t);return /^\d{4}-\d{2}-\d{2}$/.test(d)&&(!from||d>=from)&&(!to||d<=to)};
 const add=(t,category,amount,title,description,status='matched')=>rows.push({id:String(t.id||t.ysReconciliationId||t.reconciliationId||rows.length),sourceId:String(t.id||''),reconciliationId:String(t.ysReconciliationId||t.reconciliationId||''),category,amount:roundMoney(amount),title,description:description||'',date:dateOf(t),time:String(t.time||''),status:statusOf(t,status),sourceType:t.type||''});
 list.forEach(t=>{
  if(!t||!inPeriod(t))return;
  if(t.type==='ys_wallet'&&String(t.account||'')===account){
   const action=normalizedText(t.ysWalletAction),words=normalizedText(t.name)+' '+normalizedText(t.category);
   if(action==='company_credit'){add(t,'MAHSUPLASMA',amountOf(t.amount),'Mahsuplaşma',t.note||'Firma tarafından haftalık olarak YS Cüzdanına yansıtılan mahsuplaşma tutarı');return}
   if(action==='cash_top_up'){add(t,'NAKIT_YUKLEME',amountOf(t.amount),'YS Cüzdanına Bakiye Ekle',t.note||'Yalnızca YS Cüzdanını artırır; Ana Nakit etkilenmez');return}
   if(action==='wallet_deposit'||/para yatirma/.test(words)){add(t,'PARA_YATIRMA',amountOf(t.amount),t.name||'Para Yatırma',t.note||t.reference||'YS Cüzdanına yatırılan gerçek tutar');return}
   if(action==='weekly_settlement'||action==='settlement'||/mahsuplasma|weekly settlement/.test(words)){add(t,'MAHSUPLASMA',amountOf(t.amount),t.name||'Haftalık Mahsuplaşma',t.note||t.reference||'Yemeksepeti haftalık mahsuplaşma hareketi');return}
   if(action==='customer_collection'||/musteri tahsilati|tahsilat/.test(words)){
    const physical=amountOf(t.physicalCash),platform=Math.abs(amountOf(t.ysCashAmount!==undefined?t.ysCashAmount:t.amount));
    const difference=t.cashDifference!==undefined?amountOf(t.cashDifference):roundMoney(physical-platform);
    const valid=physical>0&&platform>0,integrity=Math.abs(roundMoney(physical-platform-difference))<=TOLERANCE,rowStatus=valid?(integrity?'matched':'diff'):'pending';
    const walletMovement=amountOf(t.amount)<0?amountOf(t.amount):-platform;
    if(platform>0||!valid)add(t,'TAHSILAT',walletMovement,'Müşteri Tahsilâtı','YS Cüzdanından düşülen gerçek tahsilât tutarı',rowStatus);
    if(difference>TOLERANCE)add(t,'BAHSIS',difference,'Bahşiş','Yalnızca pozitif fiziksel nakit farkı Ana Nakit’e gelir yazılır',rowStatus);
    else if(difference< -TOLERANCE)add(t,'NAKIT_EKSIK',difference,'Eksik Tahsilat','Fiziksel nakit eksiği yalnızca izlenir; Ana Nakit azaltılmaz',rowStatus);
    return;
   }
   if(/tahsilat/.test(words)){add(t,'TAHSILAT',amountOf(t.amount),t.name||'Tahsilât',t.note||'YS Cüzdan tahsilât hareketi','matched');return}
   add(t,'UNKNOWN',amountOf(t.amount),t.name||'YS Cüzdan Hareketi',t.note||'İşlem türü doğrulanamadı; kapanış öncesi kontrol edilmeli','pending');return;
  }
  if(t.type==='transfer'){
   const f=String(t.fromAccount||t.sourceAccount||''),toName=String(t.toAccount||t.targetAccount||t.account||'');
   if(f!==account&&toName!==account)return;
   const a=Math.abs(amountOf(t.transferAmount!==undefined?t.transferAmount:t.amount)),direction=f===account?-1:1,valid=!!f&&!!toName&&f!==toName&&a>0;
   add(t,'TRANSFER',direction*a,direction>0?'YS Cüzdanına Transfer':'YS Cüzdanından Transfer',f+' → '+toName,valid?'matched':'pending');
  }
 });
 return rows.sort((a,b)=>(b.date+' '+b.time).localeCompare(a.date+' '+a.time));
}
export function summarizeReconciliationRowsCore(rows){
 const s={paraYatirma:{total:0,count:0},tahsilat:{total:0,count:0},mahsuplasma:{total:0,count:0},bahsis:{total:0,count:0},pendingCount:0,diffCount:0};
 (Array.isArray(rows)?rows:[]).forEach(r=>{if(!r)return;if(r.status==='pending')s.pendingCount++;if(r.status==='diff')s.diffCount++;const a=amountOf(r.amount);let target=null;
  switch(r.category){case'PARA_YATIRMA':target=s.paraYatirma;break;case'TAHSILAT':target=s.tahsilat;break;case'MAHSUPLASMA':target=s.mahsuplasma;break;case'BAHSIS':target=s.bahsis;break;default:return}
  target.total=roundMoney(target.total+(r.category==='MAHSUPLASMA'?a:Math.abs(a)));target.count++;
 });return s;
}
export function reconciliationDifferenceCore(actual,calculated){if(actual===null||actual===undefined||actual===''||calculated===null||calculated===undefined||calculated==='')return null;const a=Number(actual),c=Number(calculated);return Number.isFinite(a)&&Number.isFinite(c)?roundMoney(a-c):null}
export function reconciliationCanCloseCore({ysDifference,pendingCount=0}={}){return ysDifference===0&&Number(pendingCount)===0}
