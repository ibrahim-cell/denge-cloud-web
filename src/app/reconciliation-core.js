import { roundMoney } from './finance-core.js';

const VALID_STATUSES = new Set(['matched', 'pending', 'diff']);
const TOLERANCE = 0.009;
function amountOf(value) { const number=Number(value); return Number.isFinite(number)?roundMoney(number):0; }
function dateOf(transaction) { return String(transaction&&(transaction.date||transaction.createdAt)||'').slice(0,10); }
function statusOf(transaction,fallback='matched') { const status=String(transaction&&transaction.status||''); return VALID_STATUSES.has(status)?status:fallback; }
function normalizedText(value) {
 return String(value||'').toLocaleLowerCase('tr-TR').normalize('NFKD')
  .replace(/[\u0300-\u036f]/g,'').replace(/ı/g,'i').trim();
}

/**
 * Read-only view of the existing YS wallet ledger.
 * A customer collection is one real YS Tahsilât row plus a separate cash-only Bahşiş row.
 * Weekly Mahsuplaşma is only included when the source record explicitly represents a settlement.
 */
export function buildReconciliationRowsCore(transactions,options={}) {
 const list=Array.isArray(transactions)?transactions:[],account=String(options.ysAccountName||''),from=String(options.startDate||''),to=String(options.endDate||''),rows=[];
 const inPeriod=t=>{const d=dateOf(t);return /^\d{4}-\d{2}-\d{2}$/.test(d)&&(!from||d>=from)&&(!to||d<=to)};
 const linked=(id,predicate)=>!!id&&list.some(x=>x&&String(x.ysReconciliationId||x.reconciliationId||'')===String(id)&&predicate(x));
 const add=(t,category,amount,title,description,status='matched')=>rows.push({
  id:String(t.id||t.ysReconciliationId||t.reconciliationId||rows.length),sourceId:String(t.id||''),
  reconciliationId:String(t.ysReconciliationId||t.reconciliationId||''),category,amount:roundMoney(amount),
  title,description:description||'',date:dateOf(t),time:String(t.time||''),
  status:statusOf(t,status),sourceType:t.type||''
 });
 list.forEach(t=>{
  if(!t||!inPeriod(t))return;
  if(t.type==='ys_wallet'&&String(t.account||'')===account){
   const action=normalizedText(t.ysWalletAction),name=normalizedText(t.name),category=normalizedText(t.category),words=name+' '+category;
   const id=String(t.ysReconciliationId||t.reconciliationId||'');

   // Preserve existing special workflows; do not classify them as Yemeksepeti "Para Yatırma".
   if(action==='company_credit'){
    const cashSide=linked(id,x=>x.type==='income'&&x.ysCompanyCashIncome===true&&Number(x.amount||0)>0);
    add(t,'FIRMA_EK_BAKIYESI',amountOf(t.amount),'Firma Ek Bakiyesi',t.note||'Firma tarafından eklenen tutar',cashSide?'matched':'pending');
    return;
   }
   if(action==='cash_top_up'){
    add(t,'NAKIT_YUKLEME',amountOf(t.amount),'YS Cüzdanına Nakit Yükleme',t.note||'Ana Nakit hesabından YS Cüzdanına aktarım');
    return;
   }

   // Actual YS wallet deposit.
   if(action==='wallet_deposit'||/para yatirma/.test(words)){
    add(t,'PARA_YATIRMA',amountOf(t.amount),t.name||'Para Yatırma',t.note||t.reference||'YS Cüzdanına yatırılan tutar');
    return;
   }

   // Explicit weekly settlement only; never derive this from daily customer cash collections.
   if(action==='weekly_settlement'||action==='settlement'||/mahsuplasma|weekly settlement/.test(words)){
    add(t,'MAHSUPLASMA',amountOf(t.amount),t.name||'Haftalık Mahsuplaşma',t.note||t.reference||'Yemeksepeti haftalık mahsuplaşma hareketi');
    return;
   }

   if(action==='customer_collection'||/musteri tahsilati|tahsilat/.test(words)){
    const physical=amountOf(t.physicalCash);
    const platform=Math.abs(amountOf(t.ysCashAmount!==undefined?t.ysCashAmount:t.amount));
    const difference=t.cashDifference!==undefined?amountOf(t.cashDifference):roundMoney(physical-platform);
    const valid=physical>0&&platform>0;
    const integrity=Math.abs(roundMoney(physical-platform-difference))<=TOLERANCE;
    const rowStatus=valid?(integrity?'matched':'diff'):'pending';
    const walletMovement=amountOf(t.amount)<0?amountOf(t.amount):-platform;
    if(platform>0||!valid){
     add(t,'TAHSILAT',walletMovement,'Müşteri Tahsilâtı','YS Cüzdanından düşülen gerçek tahsilât tutarı',rowStatus);
    }
    // This row reports only the physical-cash difference. It does not change YS wallet balance.
    if(Math.abs(difference)>TOLERANCE){
     add(t,'BAHSIS',difference,difference>0?'Bahşiş':'Eksik Tahsilat',
      difference>0?'Fiziksel nakit fazlası · Nakit etkisi':'Fiziksel nakit eksiği · Nakit etkisi',rowStatus);
    }
    return;
   }

   // Explicit legacy YS Tahsilât records, even if they predate the current action field.
   if(/tahsilat/.test(words)){
    add(t,'TAHSILAT',amountOf(t.amount),t.name||'Tahsilât',t.note||'YS Cüzdan tahsilât hareketi','matched');
    return;
   }
   add(t,'UNKNOWN',amountOf(t.amount),t.name||'YS Cüzdan Hareketi',
    t.note||'İşlem türü doğrulanamadı; kapanış öncesi kontrol edilmeli','pending');
   return;
  }

  if(t.type==='transfer'){
   const f=String(t.fromAccount||t.sourceAccount||''),toName=String(t.toAccount||t.targetAccount||t.account||'');
   if(f!==account&&toName!==account)return;
   const amount=Math.abs(amountOf(t.transferAmount!==undefined?t.transferAmount:t.amount)),direction=f===account?-1:1;
   const valid=!!f&&!!toName&&f!==toName&&amount>0;
   add(t,'TRANSFER',direction*amount,direction>0?'YS Cüzdanına Transfer':'YS Cüzdanından Transfer',f+' → '+toName,valid?'matched':'pending');
  }
 });
 return rows.sort((a,b)=>(b.date+' '+b.time).localeCompare(a.date+' '+a.time));
}

export function summarizeReconciliationRowsCore(rows){
 const s={paraYatirma:{total:0,count:0},tahsilat:{total:0,count:0},mahsuplasma:{total:0,count:0},bahsis:{total:0,count:0},pendingCount:0,diffCount:0};
 (Array.isArray(rows)?rows:[]).forEach(r=>{
  if(!r)return;if(r.status==='pending')s.pendingCount++;if(r.status==='diff')s.diffCount++;
  const a=amountOf(r.amount);let target=null;
  switch(r.category){case'PARA_YATIRMA':target=s.paraYatirma;break;case'TAHSILAT':target=s.tahsilat;break;case'MAHSUPLASMA':target=s.mahsuplasma;break;case'BAHSIS':target=s.bahsis;break;default:return}
  target.total=roundMoney(target.total+(r.category==='MAHSUPLASMA'||r.category==='BAHSIS'?a:Math.abs(a)));
  target.count++;
 });
 return s;
}
export function reconciliationDifferenceCore(actual,calculated){
 if(actual===null||actual===undefined||actual===''||calculated===null||calculated===undefined||calculated==='')return null;
 const a=Number(actual),c=Number(calculated);
 return Number.isFinite(a)&&Number.isFinite(c)?roundMoney(a-c):null;
}
export function reconciliationCanCloseCore({ysDifference,cashDifference,pendingCount=0}={}){
 return ysDifference===0&&cashDifference===0&&Number(pendingCount)===0;
}
