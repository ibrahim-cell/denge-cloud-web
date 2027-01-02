import { roundMoney } from './finance-core.js';
const VALID_STATUSES=new Set(['matched','pending','diff']);
const TOLERANCE=0.009;
function amountOf(v){const n=Number(v);return Number.isFinite(n)?roundMoney(n):0}
function dateOf(t){return String(t&&(t.date||t.createdAt)||'').slice(0,10)}
function statusOf(t,fallback='matched'){const s=String(t&&t.status||'');return VALID_STATUSES.has(s)?s:fallback}
function normalizedText(v){return String(v||'').toLocaleLowerCase('tr-TR').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/ı/g,'i').trim()}
/**
 * Tek sınıflandırma kaynağı: yeni action değerlerini ve eski ad/kategori
 * etiketlerini aynı işlem türüne eşler. Detay, düzenleme ve özet bu sonucu kullanır.
 */
export function classifyYsWalletTransactionCore(transaction){
 const action=normalizedText(transaction&&transaction.ysWalletAction);
 const actionMap={
  'company_credit':'company_credit',
  'weekly_settlement':'weekly_settlement',
  'settlement':'weekly_settlement',
  'wallet_deposit':'wallet_deposit',
  'cash_top_up':'cash_top_up',
  'customer_collection':'customer_collection'
 };
 if(Object.prototype.hasOwnProperty.call(actionMap,action))return actionMap[action];
 const words=normalizedText(transaction&&transaction.name)+' '+normalizedText(transaction&&transaction.category);
 if(/firma ek bakiye|company credit/.test(words))return 'company_credit';
 if(/mahsuplasma|weekly settlement/.test(words))return 'weekly_settlement';
 if(/para yatirma|wallet deposit/.test(words))return 'wallet_deposit';
 if(/cuzdana bakiye ekle|cuzdanina bakiye ekle|nakit bakiye yukle|cash top up/.test(words))return 'cash_top_up';
 if(/musteri tahsilati|tahsilat/.test(words))return 'customer_collection';
 return 'unknown';
}
/** Read-only YS wallet projection: only a positive physical cash difference becomes a Nakit tip. */
export function buildReconciliationRowsCore(transactions,options={}){
 const list=Array.isArray(transactions)?transactions:[],account=String(options.ysAccountName||''),ysCash=String(options.ysCashAccountName||'YS Nakit'),mainCash=String(options.mainCashAccountName||'Ana Nakit'),from=String(options.startDate||''),to=String(options.endDate||''),rows=[];
 const inPeriod=t=>{const d=dateOf(t);return /^\d{4}-\d{2}-\d{2}$/.test(d)&&(!from||d>=from)&&(!to||d<=to)};
 const add=(t,category,amount,title,description,status='matched')=>rows.push({id:String(t.id||t.ysReconciliationId||t.reconciliationId||rows.length),sourceId:String(t.id||''),reconciliationId:String(t.ysReconciliationId||t.reconciliationId||''),category,amount:roundMoney(amount),title,description:description||'',date:dateOf(t),time:String(t.time||''),status:statusOf(t,status),sourceType:t.type||''});
 list.forEach(t=>{
  if(!t||!inPeriod(t))return;
  if(t.type==='ys_wallet'&&String(t.account||'')===account){
   const classification=classifyYsWalletTransactionCore(t);
   if(classification==='company_credit'||classification==='weekly_settlement'){
    add(t,'MAHSUPLASMA',amountOf(t.amount),'Mahsuplaşma',t.note||t.reference||'Firma tarafından haftalık olarak YS Cüzdanına yansıtılan mahsuplaşma tutarı');return;
   }
   if(classification==='cash_top_up'){
    add(t,'NAKIT_YUKLEME',amountOf(t.amount),'YS Cüzdanına Bakiye Ekle',t.note||'Yalnızca YS Cüzdanını artırır; Ana Nakit etkilenmez');return;
   }
   if(classification==='wallet_deposit'){
    const value=amountOf(t.amount);
    add(t,'PARA_YATIRMA',value,t.name||'Para Yatırma',t.note||t.reference||'YS Cüzdanına yatırılan gerçek tutar',value>0?'matched':'pending');return;
   }
   if(classification==='customer_collection'){
    const physical=amountOf(t.physicalCash),platform=Math.abs(amountOf(t.ysCashAmount!==undefined?t.ysCashAmount:t.amount));
    const difference=t.cashDifference!==undefined?amountOf(t.cashDifference):roundMoney(physical-platform);
    const valid=physical>0&&platform>0,integrity=Math.abs(roundMoney(physical-platform-difference))<=TOLERANCE,rowStatus=valid?(integrity?'matched':'diff'):'pending';
    const walletMovement=amountOf(t.amount)<0?amountOf(t.amount):-platform;
    if(platform>0||!valid)add(t,'TAHSILAT',walletMovement,'Müşteri Tahsilâtı','YS Cüzdanından düşülen gerçek tahsilât tutarı',rowStatus);
    if(difference>TOLERANCE)add(t,'BAHSIS',difference,'Bahşiş','Pozitif fiziksel nakit farkı Bahşiş Kutusu’nda bekler; aktarım onaylandığında Ana Nakit’e geçer',rowStatus);
    else if(difference< -TOLERANCE)add(t,'NAKIT_EKSIK',difference,'Eksik Tahsilat','Fiziksel nakit eksiği kontrol edilmeden dönem kapatılamaz; Ana Nakit azaltılmaz',rowStatus==='matched'?'diff':rowStatus);
    return;
   }
   add(t,'UNKNOWN',amountOf(t.amount),t.name||t.category||'YS Cüzdan Hareketi',t.note||t.reference||'İşlem türü doğrulanamadı; kapanış öncesi kontrol edilmeli','pending');return;
  }
  if(t.type==='transfer'){
   const f=String(t.fromAccount||t.sourceAccount||''),toName=String(t.toAccount||t.targetAccount||t.account||'');
   const a=Math.abs(amountOf(t.transferAmount!==undefined?t.transferAmount:t.amount)),valid=!!f&&!!toName&&f!==toName&&a>0;
   if((f===ysCash&&toName===mainCash)||(f===mainCash&&toName===ysCash)){
    const outbound=f===ysCash;
    add(t,'YS_NAKIT_AKTARIM',outbound?-a:a,outbound?'YS Nakit → Ana Nakit':'Ana Nakit → YS Nakit',f+' → '+toName,valid?'matched':'pending');
    return;
   }
   if(f===account&&toName===ysCash){
    add(t,'YS_CUZDAN_AKTARIM',a,'Pozitif YS Bakiye → YS Nakit','YS Cüzdanında müşteri tahsilatı sonrası kalan pozitif bakiye',valid?'matched':'pending');
    return;
   }
   if(f!==account&&toName!==account)return;
   const direction=f===account?-1:1;
   add(t,'TRANSFER',direction*a,direction>0?'YS Cüzdanına Transfer':'YS Cüzdanından Transfer',f+' → '+toName,valid?'matched':'pending');
  }
 });
 return rows.sort((a,b)=>(b.date+' '+b.time).localeCompare(a.date+' '+a.time));
}
export function summarizeReconciliationRowsCore(rows){
 const s={paraYatirma:{total:0,count:0},tahsilat:{total:0,count:0},mahsuplasma:{total:0,count:0},bahsis:{total:0,count:0},ysCuzdanAktarim:{total:0,count:0},ysNakitTransfer:{total:0,count:0},pendingCount:0,diffCount:0};
 (Array.isArray(rows)?rows:[]).forEach(r=>{if(!r)return;if(r.status==='pending')s.pendingCount++;if(r.status==='diff')s.diffCount++;const a=amountOf(r.amount);let target=null;
  switch(r.category){case'PARA_YATIRMA':target=s.paraYatirma;break;case'TAHSILAT':target=s.tahsilat;break;case'MAHSUPLASMA':target=s.mahsuplasma;break;case'BAHSIS':target=s.bahsis;break;case'YS_NAKIT_AKTARIM':target=s.ysNakitTransfer;break;case'YS_CUZDAN_AKTARIM':target=s.ysCuzdanAktarim;break;default:return}
  target.total=roundMoney(target.total+(['TAHSILAT','YS_NAKIT_AKTARIM','YS_CUZDAN_AKTARIM'].includes(r.category)?Math.abs(a):a));target.count++;
 });return s;
}
export function reconciliationDifferenceCore(actual,calculated){if(actual===null||actual===undefined||actual===''||calculated===null||calculated===undefined||calculated==='')return null;const a=Number(actual),c=Number(calculated);return Number.isFinite(a)&&Number.isFinite(c)?roundMoney(a-c):null}
export function reconciliationCanCloseCore({ysDifference,pendingCount=0,diffCount=0,ysCashBalance=0}={}){return ysDifference===0&&Number(pendingCount)===0&&Number(diffCount)===0&&Math.abs(Number(ysCashBalance)||0)<=0.009}


/**
 * Resolve the exact transaction group for a YS deletion.
 * A missing reconciliation id means the record is standalone; it must never
 * act as a wildcard that matches every other id-less YS wallet movement.
 */
export function ysTransactionDeletionGroupCore(transactions, transactionId) {
 const list = Array.isArray(transactions) ? transactions : [];
 const target = list.find(item => item && String(item.id) === String(transactionId));
 if (!target) return [];
 const key = String(target.ysReconciliationId || target.reconciliationId || '').trim();
 if (!key) return [target];
 return list.filter(item =>
  item &&
  (
   String(item.id) === String(target.id) ||
   String(item.ysReconciliationId || item.reconciliationId || '').trim() === key
  )
 );
}

/** True for records owned by the YS courier reconciliation ledger. */
export function isYsReconciliationTransactionCore(transaction,options={}){
 if(!transaction)return false;
 const ysCash=String(options.ysCashAccountName||'YS Nakit');
 const ysWallet=String(options.ysWalletAccountName||'YS Cüzdan');
 if(transaction.ysCompanyCashIncome===true||transaction.ysWalletReleaseIncome===true||
    transaction.ysTipExpense===true||transaction.ysTipIncome===true||transaction.ysTipTransfer===true)return true;
 const account=String(transaction.account||'');
 if(account===ysCash||account===ysWallet)return true;
 if(transaction.type==='ys_wallet'&&String(transaction.ysCashAccountName||'')===ysCash)return true;
 if(transaction.type==='transfer'){
  const from=String(transaction.fromAccount||transaction.sourceAccount||'');
  const to=String(transaction.toAccount||transaction.targetAccount||transaction.account||'');
  return [from,to].includes(ysCash)||[from,to].includes(ysWallet);
 }
 return false;
}
