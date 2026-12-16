import { roundMoney } from './finance-core.js';
const VALID_STATUSES=new Set(['matched','pending','diff']);
function safeAmount(v){const n=Number(v);return Number.isFinite(n)?roundMoney(n):0}
function txDate(t){return String(t&&(t.date||t.createdAt)||'').slice(0,10)}
function statusOverride(t){const s=String(t&&t.status||'');return VALID_STATUSES.has(s)?s:null}
/** Project existing YS ledger entries into summary rows without counting linked Nakit entries a second time. */
export function buildReconciliationRowsCore(transactions,options={}){
 const list=Array.isArray(transactions)?transactions:[],account=String(options.ysAccountName||''),from=String(options.startDate||''),to=String(options.endDate||''),rows=[];
 const inside=t=>{const d=txDate(t);return /^\d{4}-\d{2}-\d{2}$/.test(d)&&(!from||d>=from)&&(!to||d<=to)};
 const linked=(id,pred)=>!!id&&list.some(x=>x&&String(x.ysReconciliationId||x.reconciliationId||'')===String(id)&&pred(x));
 const add=(t,category,amount,title,description,status)=>rows.push({id:String(t.id||t.ysReconciliationId||t.reconciliationId||rows.length),sourceId:String(t.id||''),reconciliationId:String(t.ysReconciliationId||t.reconciliationId||''),category,amount:roundMoney(amount),title,description:description||'',date:txDate(t),time:String(t.time||''),status:statusOverride(t)||status||'pending',sourceType:t.type||''});
 list.forEach(t=>{
  if(!t||!inside(t))return;
  if(t.type==='ys_wallet'&&String(t.account||'')===account){
   const action=String(t.ysWalletAction||''),id=String(t.ysReconciliationId||t.reconciliationId||''),override=statusOverride(t);
   if(action==='company_credit'){
    const pair=linked(id,x=>x.type==='income'&&x.ysCompanyCashIncome===true&&Number(x.amount||0)>0);
    add(t,'PARA_YATIRMA',Math.abs(safeAmount(t.amount)),'Firma Ek Bakiyesi',t.note||'Firma eklemesi · YS Cüzdanı',override||(pair?'matched':'pending'));return;
   }
   if(action==='cash_top_up'){add(t,'PARA_YATIRMA',Math.abs(safeAmount(t.amount)),'YS Cüzdan Nakit Yükleme',t.note||'Nakit hesabından YS Cüzdanına yükleme',override||'matched');return}
   if(action==='customer_collection'){
    const physical=safeAmount(t.physicalCash),platform=Math.abs(safeAmount(t.ysCashAmount!==undefined?t.ysCashAmount:t.amount));
    const diff=t.cashDifference!==undefined?safeAmount(t.cashDifference):roundMoney(physical-platform),valid=physical>0&&platform>0;
    const status=override||(!valid?'pending':Math.abs(roundMoney(physical-platform-diff))<=0.009?'matched':'diff');
    if(physical>0||!valid)add(t,'TAHSILAT',physical,'Müşteri Nakit Tahsilatı',t.note||'Fiziksel tahsilat',status);
    if(platform>0||!valid)add(t,'MAHSUPLASMA',-platform,'YS Mahsuplaşması','YS uygulamasındaki mahsuplaşan tutar',status);
    if(Math.abs(diff)>0.009)add(t,'BAHSIS',diff,diff>0?'Bahşiş':'Eksik Tahsilat',diff>0?'Fiziksel nakit fazlası':'Fiziksel nakit eksiği',status);
    return;
   }
   add(t,'UNKNOWN',safeAmount(t.amount),t.name||'YS Cüzdan Hareketi',t.note||'İşlem türü otomatik sınıflandırılamadı',override||'pending');return;
  }
  if(t.type==='transfer'){
   const f=String(t.fromAccount||t.sourceAccount||''),toName=String(t.toAccount||t.targetAccount||t.account||'');
   if(f!==account&&toName!==account)return;
   const amount=Math.abs(safeAmount(t.transferAmount!==undefined?t.transferAmount:t.amount)),direction=f===account?-1:1,valid=!!f&&!!toName&&f!==toName&&amount>0;
   add(t,'TRANSFER',direction*amount,direction>0?'YS Cüzdanına Transfer':'YS Cüzdanından Transfer',f+' → '+toName,statusOverride(t)||(valid?'matched':'pending'));
  }
 });
 return rows.sort((a,b)=>(b.date+' '+b.time).localeCompare(a.date+' '+a.time));
}
export function summarizeReconciliationRowsCore(rows){
 const s={paraYatirma:{total:0,count:0},tahsilat:{total:0,count:0},mahsuplasma:{total:0,count:0},bahsis:{total:0,count:0},pendingCount:0,diffCount:0};
 (Array.isArray(rows)?rows:[]).forEach(r=>{if(!r)return;if(r.status==='pending')s.pendingCount++;if(r.status==='diff')s.diffCount++;
  const a=safeAmount(r.amount);let target=null;switch(r.category){case'PARA_YATIRMA':target=s.paraYatirma;break;case'TAHSILAT':target=s.tahsilat;break;case'MAHSUPLASMA':target=s.mahsuplasma;break;case'BAHSIS':target=s.bahsis;break;default:return}
  target.total=roundMoney(target.total+(r.category==='MAHSUPLASMA'||r.category==='BAHSIS'?a:Math.abs(a)));target.count++;
 });return s;
}
export function reconciliationDifferenceCore(actual,calculated){if(actual===null||actual===undefined||actual===''||calculated===null||calculated===undefined||calculated==='')return null;const a=Number(actual),c=Number(calculated);return Number.isFinite(a)&&Number.isFinite(c)?roundMoney(a-c):null}
export function reconciliationCanCloseCore({ysDifference,cashDifference,pendingCount=0}={}){return ysDifference===0&&cashDifference===0&&Number(pendingCount)===0}
