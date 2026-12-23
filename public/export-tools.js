(function(){
'use strict';
const XLSX_MIME='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',ZIP_MIME='application/zip',enc=new TextEncoder();
const COLORS={navy:'202938',cream:'F5F1E8',green:'198754',red:'C94C4C',blue:'4472C4',gold:'D8A84E',muted:'586273',line:'D9DEE5',light:'F5F7F9',white:'FFFFFF'};
function getData(){const b=window.__dengeCloudBridge;if(!b||typeof b.getData!=='function')throw new Error('Denge verilerine erişilemiyor. Sayfayı yenileyin.');return b.getData()||{}}
function val(v){if(v==null)return '';if(typeof v==='object'){try{return JSON.stringify(v)}catch(_){return '[veri]'}}if(typeof v==='boolean')return v?'Evet':'Hayır';return String(v)}
function num(v){const n=Number(v);return Number.isFinite(n)?n:0}
function round(v){return Math.round((num(v)+Number.EPSILON)*100)/100}
function keys(rows,preferred){const out=[],seen=new Set();(preferred||[]).forEach(k=>{if(!seen.has(k)){seen.add(k);out.push(k)}});(rows||[]).forEach(r=>Object.keys(r||{}).forEach(k=>{if(k[0]==='_'||/password|token|session|secret|pin|securityHash/i.test(k))return;if(!seen.has(k)){seen.add(k);out.push(k)}}));return out}
const labels={id:'Kayıt ID',type:'Tür',name:'Ad',title:'Hatırlatma',note:'Not',daysBefore:'Kaç Gün Önce',time:'Saat',repeatMonthly:'Her Ay Tekrarla',category:'Kategori',amount:'Tutar (₺)',transferAmount:'Transfer Tutarı (₺)',date:'Tarih',account:'Hesap',fromAccount:'Gönderen Hesap',toAccount:'Alıcı Hesap',person:'Kişi',debtType:'Borç Türü',debtTypeLabel:'Borç Açıklaması',recurringId:'Tekrarlayan Kayıt ID',openingBalance:'Başlangıç Bakiyesi (₺)',balance:'Kayıtlı Bakiye (₺)',currentBalance:'Güncel Bakiye (₺)',remaining:'Kalan Tutar (₺)',status:'Durum',targetAmount:'Hedef Tutarı (₺)',savedAmount:'Biriken Tutar (₺)',targetDate:'Hedef Tarihi',dayOfMonth:'Ayın Günü',active:'Durum',monthlyBudget:'Aylık Bütçe (₺)',index:'Sıra',icon:'İkon'};
const types={income:'Gelir',expense:'Gider',transfer:'Transfer',debt:'Borç / Alacak',ys_wallet:'YS Cüzdan',refund:'İade'};
function rowValue(k,v){if(k==='type')return types[v]||v;if(k==='active')return v===false?'Duraklatıldı':'Aktif';if(k==='status')return v==='closed'?'Kapalı':v==='open'?'Açık':v==='pending'?'Bekliyor':v;if(k==='amount'&&v!=null)return num(v);return v}
function recordsTable(rows,preferred){const f=keys(rows,preferred);return {headers:f.map(k=>labels[k]||k),rows:(rows||[]).map(r=>f.map(k=>rowValue(k,r&&r[k])))}}
function balances(d){
 const o={};(d.accounts||[]).forEach(a=>o[String(a.name||'')]=num(a.openingBalance!==undefined?a.openingBalance:a.balance));
 (d.transactions||[]).forEach(t=>{const typ=String(t&&t.type||'');if(typ==='transfer'){const n=Math.abs(num(t.transferAmount!==undefined?t.transferAmount:t.amount)),from=t.fromAccount||t.sourceAccount,to=t.toAccount||t.targetAccount||t.account;if(from&&Object.prototype.hasOwnProperty.call(o,from))o[from]=round(o[from]-n);if(to&&Object.prototype.hasOwnProperty.call(o,to))o[to]=round(o[to]+n)}else{const a=String(t&&t.account||'');if(a&&Object.prototype.hasOwnProperty.call(o,a))o[a]=round(o[a]+num(t.amount));if(typ==='ys_wallet'&&t.ysWalletAction==='customer_collection'&&t.ysPhysicalCashToCash===true){const cash=String(t.ysCashAccountName||'Nakit'),physical=Math.max(0,num(t.ysCashImpact!==undefined?t.ysCashImpact:t.physicalCash));if(Object.prototype.hasOwnProperty.call(o,cash))o[cash]=round(o[cash]+physical)}}});
 return o
}
function dateText(v){return String(v||'').slice(0,10)}
function inPeriod(t,from,to){const dt=dateText(t&&t.date);return !dt||dt<from||dt>to?(!dt):true}
function transactionDateFilter(all,from,to){return (all||[]).filter(t=>{const dt=dateText(t&&t.date);return !dt||(dt>=from&&dt<=to)}).sort((a,b)=>dateText(a.date).localeCompare(dateText(b.date))||String(a.time||'').localeCompare(String(b.time||'')))}
function monthLabel(key){const p=String(key).split('-');return new Date(Number(p[0]),Number(p[1])-1,1).toLocaleDateString('tr-TR',{month:'long',year:'numeric'})}
function normalizeText(v){return String(v||'').toLocaleLowerCase('tr-TR').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/ı/g,'i').trim()}
function buildReconciliationRows(transactions,ysAccount,from,to){
 const rows=[];
 const add=(t,category,amount,title,description,status)=>{
  rows.push({date:dateText(t.date),time:String(t.time||''),category,amount:round(amount),title,description:description||'',status:status||'matched',account:String(t.account||''),sourceId:String(t.id||''),reconciliationId:String(t.ysReconciliationId||t.reconciliationId||'')});
 };
 (transactions||[]).forEach(t=>{
  if(!t||!inPeriod(t,from,to))return;
  if(t.type==='ys_wallet'&&String(t.account||'')===ysAccount){
   const action=normalizeText(t.ysWalletAction),words=normalizeText(t.name)+' '+normalizeText(t.category);
   if(action==='company_credit'){add(t,'MAHSUPLASMA',t.amount,'Mahsuplaşma',t.note||'Firma tarafından haftalık olarak YS Cüzdanına yansıtılan mahsuplaşma tutarı','matched');return}
   if(action==='cash_top_up'){add(t,'NAKIT_YUKLEME',t.amount,'YS Cüzdanına Bakiye Ekle',t.note||'Yalnızca YS Cüzdanını artırır; Ana Nakit etkilenmez','matched');return}
   if(action==='wallet_deposit'||/para yatirma/.test(words)){add(t,'PARA_YATIRMA',t.amount,t.name||'Para Yatırma',t.note||t.reference||'YS Cüzdanına yatırılan gerçek tutar','matched');return}
   if(action==='weekly_settlement'||action==='settlement'||/mahsuplasma|weekly settlement/.test(words)){add(t,'MAHSUPLASMA',t.amount,t.name||'Haftalık Mahsuplaşma',t.note||t.reference||'Yemeksepeti haftalık mahsuplaşma hareketi','matched');return}
   if(action==='customer_collection'||/musteri tahsilati|tahsilat/.test(words)){
    const physical=round(t.physicalCash),platform=Math.abs(round(t.ysCashAmount!==undefined?t.ysCashAmount:t.amount)),difference=t.cashDifference!==undefined?round(t.cashDifference):round(physical-platform),valid=physical>0&&platform>0,integrity=Math.abs(round(physical-platform-difference))<=0.009,status=valid?(integrity?'matched':'diff'):'pending',walletMovement=round(t.amount)<0?round(t.amount):-platform;
    if(platform>0||!valid)add(t,'TAHSILAT',walletMovement,'Müşteri Tahsilâtı','YS Cüzdanından düşülen gerçek tahsilât tutarı',status);
    if(difference>0.009)add(t,'BAHSIS',difference,'Bahşiş','Yalnızca pozitif fiziksel nakit farkı Ana Nakit’e gelir yazılır',status);
    else if(difference< -0.009)add(t,'NAKIT_EKSIK',difference,'Eksik Tahsilat','Fiziksel nakit eksiği yalnızca izlenir; Ana Nakit azaltılmaz',status);
    return;
   }
   if(/tahsilat/.test(words)){add(t,'TAHSILAT',t.amount,t.name||'Tahsilât',t.note||'YS Cüzdan tahsilât hareketi','matched');return}
   add(t,'UNKNOWN',t.amount,t.name||'YS Cüzdan Hareketi',t.note||'İşlem türü doğrulanamadı; kapanış öncesi kontrol edilmeli','pending');return;
  }
  if(t.type==='transfer'){
   const f=String(t.fromAccount||t.sourceAccount||''),toName=String(t.toAccount||t.targetAccount||t.account||'');
   if(f!==ysAccount&&toName!==ysAccount)return;
   const amount=Math.abs(round(t.transferAmount!==undefined?t.transferAmount:t.amount)),direction=f===ysAccount?-1:1,valid=!!f&&!!toName&&f!==toName&&amount>0;
   add(t,'TRANSFER',direction*amount,direction>0?'YS Cüzdanına Transfer':'YS Cüzdanından Transfer',f+' → '+toName,valid?'matched':'pending');
  }
 });
 return rows.sort((a,b)=>(a.date+' '+a.time).localeCompare(b.date+' '+b.time));
}
function buildSheets(d,from,to){
 const all=Array.isArray(d.transactions)?d.transactions:[],tx=transactionDateFilter(all,from,to),currency=(d.settings&&d.settings.currency)||'TRY';
 const incomeTx=tx.filter(t=>t.type==='income'),expenseTx=tx.filter(t=>t.type==='expense'),refundTx=tx.filter(t=>t.type==='refund'||t.refundOfTransactionId);
 const income=round(incomeTx.reduce((s,t)=>s+Math.max(0,num(t.amount)),0)),expense=round(expenseTx.reduce((s,t)=>s+Math.abs(Math.min(0,num(t.amount))),0)),net=round(income-expense),bal=balances(d);
 const expected=(Array.isArray(d.expectedIncomes)?d.expectedIncomes:[]).filter(v=>{const date=String(v&&v.date||'');return !date||(date>=from&&date<=to)}),pendingExpected=expected.filter(v=>v&&v.status==='pending'),expectedAmount=round(pendingExpected.reduce((s,v)=>s+Math.max(0,num(v.amount)),0));
 const openDebt=(d.debts||[]).filter(x=>x&&x.status!=='closed').reduce((s,x)=>s+Math.max(0,num(x.remaining!==undefined?x.remaining:x.amount)),0),accounts=(d.accounts||[]).filter(a=>String(a.name||'').trim()&&String(a.name).trim().toLowerCase()!=='hesap belirtilmemiş');
 const accountRows=accounts.map(a=>Object.assign({},a,{currentBalance:round(bal[a.name])}));
 const catIncome=new Map(),catExpense=new Map(),monthly=new Map(),accountAgg=new Map();
 function addMap(map,key,amount){key=String(key||'Kategorisiz');map.set(key,round((map.get(key)||0)+amount))}
 tx.forEach(t=>{
  const date=dateText(t.date),month=date.slice(0,7);
  if(/^\d{4}-\d{2}$/.test(month)){if(!monthly.has(month))monthly.set(month,{income:0,expense:0,incomeCount:0,expenseCount:0});const m=monthly.get(month)}
  if(t.type==='income'){addMap(catIncome,t.category,Math.max(0,num(t.amount)));if(accountRows.some(a=>a.name===t.account)){const a=accountAgg.get(t.account)||{income:0,expense:0,count:0};a.income=round(a.income+Math.max(0,num(t.amount)));a.count++;accountAgg.set(t.account,a)}}
  if(t.type==='expense'){addMap(catExpense,t.category,Math.abs(Math.min(0,num(t.amount))));if(accountRows.some(a=>a.name===t.account)){const a=accountAgg.get(t.account)||{income:0,expense:0,count:0};a.expense=round(a.expense+Math.abs(num(t.amount)));a.count++;accountAgg.set(t.account,a)}}
  if(monthly.has(month)){const m=monthly.get(month);if(t.type==='income'){m.income=round(m.income+Math.max(0,num(t.amount)));m.incomeCount++}if(t.type==='expense'){m.expense=round(m.expense+Math.abs(Math.min(0,num(t.amount))));m.expenseCount++}}
 });
 const monthRows=Array.from(monthly.entries()).sort((a,b)=>a[0].localeCompare(b[0])).map(([key,m])=>[monthLabel(key),m.income,m.expense,round(m.income-m.expense),m.incomeCount,m.expenseCount]);
 const catIncomeRows=Array.from(catIncome.entries()).filter(x=>x[1]>0).sort((a,b)=>b[1]-a[1]),catExpenseRows=Array.from(catExpense.entries()).filter(x=>x[1]>0).sort((a,b)=>b[1]-a[1]),catMax=Math.max(catIncomeRows.length,catExpenseRows.length);
 const categoryRows=[];for(let i=0;i<catMax;i++){const e=catExpenseRows[i],n=catIncomeRows[i];categoryRows.push([e?e[0]:'',e?e[1]:'',e?round(e[1]/expense):'',n?n[0]:'',n?n[1]:'',n?round(n[1]/income):''])}
 const accountSummary=Array.from(accountAgg.entries()).map(([name,a])=>[name,a.income,a.expense,round(a.income-a.expense),a.count]).sort((a,b)=>a[0].localeCompare(b[0],'tr'));
 const incomeRows=incomeTx.map(t=>[dateText(t.date),t.time||'',t.name||'',t.category||'',t.account||'',Math.abs(num(t.amount)),t.person||'',t.note||'']);
 const expenseRows=expenseTx.map(t=>[dateText(t.date),t.time||'',t.name||'',t.category||'',t.account||'',Math.abs(num(t.amount)),t.person||'',t.note||'']);
 const refundRows=refundTx.map(t=>[dateText(t.date),t.time||'',t.name||'',t.category||'',t.account||'',Math.abs(num(t.amount)),t.refundOfName||'',t.refundNote||t.note||'']);
 const transactionHeaders=['Kayıt ID','Tür','Açıklama','Kategori','Tutar (₺)','Transfer Tutarı (₺)','Tarih','Saat','Hesap','Gönderen Hesap','Alıcı Hesap','Kişi','Borç Türü','Borç Açıklaması'];
 const transactionRows=tx.map(t=>[String(t.id||''),types[t.type]||t.type||'',t.name||t.title||'',t.category||'',num(t.amount),t.transferAmount==null?'':num(t.transferAmount),dateText(t.date),t.time||'',t.account||'',t.fromAccount||t.sourceAccount||'',t.toAccount||t.targetAccount||'',t.person||'',t.debtType||'',t.debtTypeLabel||'']);
 const rawHeaders=keys(tx,[]),rawRows=tx.map(t=>rawHeaders.map(k=>rowValue(k,t[k])));
 const allRawHeaders=keys(all,[]),allRawRows=tx.map(t=>allRawHeaders.map(k=>rowValue(k,t[k])));
 const cats=[];['income','expense'].forEach(k=>((d.categories||{})[k]||[]).forEach((name,i)=>cats.push({type:k,name,index:i+1,icon:(d.categoryIcons||{})[name]||''})));
 const catRows=cats.map(r=>[types[r.type],r.name,r.index,r.icon]);
 const budgetRows=Object.entries(d.budgets||{}).map(([category,amount])=>[category,num(amount),currency]);
 const debts=(d.debts||[]),goals=(d.goals||[]),recurring=(d.recurring||[]),reminders=(d.reminders||[]);
 const ysAccount=(accounts.find(a=>normalizeText(a.name).includes('ys cüzdan'))||{}).name||'YS Cüzdan',recon=buildReconciliationRows(all,ysAccount,from,to);
 const reconTotals={deposit:0,collection:0,company:0,tip:0,pending:0,diff:0};
 recon.forEach(r=>{if(r.status==='pending')reconTotals.pending++;if(r.status==='diff')reconTotals.diff++;if(r.category==='PARA_YATIRMA')reconTotals.deposit=round(reconTotals.deposit+Math.abs(r.amount));if(r.category==='TAHSILAT')reconTotals.collection=round(reconTotals.collection+Math.abs(r.amount));if(r.category==='MAHSUPLASMA')reconTotals.company=round(reconTotals.company+r.amount);if(r.category==='BAHSIS')reconTotals.tip=round(reconTotals.tip+r.amount)});
 const cashAccount=accounts.find(a=>normalizeText(a.name)==='nakit')||{},cashBaseline=Number(cashAccount.cashBalanceReconciledValue??cashAccount.cashBalanceResetValue??0)||0,ysBalance=round(bal[ysAccount]||0);
 const reconSummaryRows=[
  ['Para Yatırma',reconTotals.deposit,recon.filter(r=>r.category==='PARA_YATIRMA').length,'YS Cüzdanına yatırılan tutar'],
  ['Tahsilat',reconTotals.collection,recon.filter(r=>r.category==='TAHSILAT').length,'Müşteri nakit tahsilatı; YS Cüzdan hareketi'],
  ['Mahsuplaşma / Firma Ek Bakiye',reconTotals.company,recon.filter(r=>r.category==='MAHSUPLASMA').length,'Firma/haftalık mahsuplaşma kayıtları'],
  ['Pozitif Bahşiş',reconTotals.tip,recon.filter(r=>r.category==='BAHSIS').length,'Yalnızca pozitif nakit farkı Ana Nakit içindir'],
  ['Güncel YS Cüzdan',ysBalance,1,'Hesap bakiyesidir; Ana Nakit ile birleştirilmez'],
  ['Ana Nakit başlangıç mutabakatı',cashBaseline,1,'Kayıtlı fiziksel nakit başlangıç referansı']
 ];
 const reconRows=recon.map(r=>[r.date,r.time,({PARA_YATIRMA:'Para Yatırma',TAHSILAT:'Tahsilat',MAHSUPLASMA:'Mahsuplaşma',BAHSIS:'Bahşiş',NAKIT_EKSIK:'Eksik Tahsilat',NAKIT_YUKLEME:'YS Cüzdanına Bakiye Ekle',TRANSFER:'Transfer',UNKNOWN:'Kontrol Gerekli'})[r.category]||r.category,r.title,r.amount,r.status==='matched'?'Eşleşti':r.status==='pending'?'Bekliyor':'Fark Var',r.description,r.account,r.sourceId,r.reconciliationId]);
 const exportDate=new Date().toLocaleString('tr-TR');
 const overviewRows=[
  ['Dışa aktarma zamanı',exportDate],['İşlem tarih aralığı',from+' – '+to],['Para birimi',currency],['İşlem sayısı',tx.length],
  ['Toplam gelir',income],['Toplam gider',expense],['Net nakit akışı',net],['Beklenen gelir (bakiyeye dahil değil)',expectedAmount],
  ['Beklenen gelir kayıt sayısı',expected.length],['Nakit bakiye',num(bal.Nakit)],['Banka bakiye',num(bal.Banka)],
  ['Tüm hesapların net bakiyesi',round(Object.values(bal).reduce((s,v)=>s+num(v),0))],['Açık borç / alacak kalan toplamı',round(openDebt)],
  ['Transfer sayısı',tx.filter(t=>t.type==='transfer').length],['İade toplamı (gelirden ayrı)',round(refundRows.reduce((s,r)=>s+num(r[5]),0))]
 ];
 const summaryRows=[
  ['TOPLAM GELİR',income],['TOPLAM GİDER',expense],['NET GELİR – GİDER',net],['GELİR İŞLEMİ',incomeTx.length],['GİDER İŞLEMİ',expenseTx.length],
  ['AYRI İZLENEN İADE',round(refundRows.reduce((s,r)=>s+num(r[5]),0))],['YS CÜZDAN BAKİYESİ',ysBalance],['AÇIK BORÇ / ALACAK',round(openDebt)]
 ];
 const monthHeaders=['Ay','Toplam Gelir (₺)','Toplam Gider (₺)','Net Fark (₺)','Gelir İşlem Adedi','Gider İşlem Adedi'];
 const categoryHeaders=['Gider Kategorisi','Toplam Gider (₺)','Gider Payı (%)','Gelir Kategorisi','Toplam Gelir (₺)','Gelir Payı (%)'];
 const sheets=[
  {name:'Rapor Özeti',title:'DENGE | FİNANSAL RAPOR',subtitle:'Dönem: '+from+' – '+to+' | Otomatik oluşturulmuş güncel rapor',tabColor:COLORS.navy,blocks:[{startRow:4,headers:['Gösterge','Değer'],rows:summaryRows}],widths:[38,24]},
  {name:'Gelirler',title:'GELİR RAPORU',subtitle:'Seçilen tarih aralığındaki gelir işlemleri. İadeler ve YS Cüzdan hareketleri gelir toplamına dahil edilmez.',tabColor:COLORS.green,blocks:[{startRow:4,headers:['Tarih','Saat','Açıklama','Kategori','Hesap','Tutar (₺)','Kişi','Not'],rows:incomeRows}],widths:[14,9,30,20,18,17,20,34]},
  {name:'Giderler',title:'GİDER RAPORU',subtitle:'Seçilen tarih aralığındaki gider işlemleri. Gider tutarları kolay karşılaştırma için pozitif gösterilir; ham işaret korunur.',tabColor:COLORS.red,blocks:[{startRow:4,headers:['Tarih','Saat','Açıklama','Kategori','Hesap','Tutar (₺)','Kişi','Not'],rows:expenseRows}],widths:[14,9,30,20,18,17,20,34]},
  {name:'Aylık Analiz',title:'AYLIK GELİR – GİDER ANALİZİ',subtitle:'Gelir ve gider işlemleri aylara göre gruplanır. Transfer, borç/alacak, YS Cüzdan ve iadeler faaliyet toplamlarına dahil değildir.',tabColor:COLORS.blue,blocks:[{startRow:4,headers:monthHeaders,rows:monthRows}],widths:[22,20,20,18,20,20]},
  {name:'Kategori Analizi',title:'KATEGORİ ANALİZİ',subtitle:'Kategori bazındaki toplamlar seçilen tarih aralığına göre hesaplanır; gelir ve gider kategorileri ayrı tutulur.',tabColor:COLORS.blue,blocks:[{startRow:4,headers:categoryHeaders,rows:categoryRows}],widths:[25,20,16,25,20,16]},
  {name:'Hesap Özeti',title:'HESAP BAZINDA GELİR – GİDER',subtitle:'Bu sayfa hesap bakiyesi değildir; yalnızca dönem içindeki gelir eksi gider hareketini gösterir. YS Cüzdan mutabakat sayfasında ayrıdır.',tabColor:COLORS.blue,blocks:[{startRow:4,headers:['Hesap','Gelir (₺)','Gider (₺)','Net Hareket (₺)','İşlem Adedi'],rows:accountSummary}],widths:[22,20,20,20,18]},
  {name:'İadeler',title:'İADE RAPORU',subtitle:'İade hareketleri gelir ve gider toplamlarından ayrı izlenir; ilgili işlem bağlantısı korunur.',tabColor:COLORS.gold,blocks:[{startRow:4,headers:['Tarih','Saat','Açıklama','Kategori','Hesap','İade Tutarı (₺)','İade Edilen İşlem','Not'],rows:refundRows}],widths:[14,9,28,20,18,18,28,34]},
  {name:'Özet',title:'KAYNAK VERİ ÖZETİ',subtitle:'Denge kayıtlarından oluşturulan dışa aktarma özeti.',tabColor:COLORS.navy,blocks:[{startRow:4,headers:['Bilgi','Değer'],rows:overviewRows}],widths:[42,30]},
  {name:'İşlemler - Ham',title:'İŞLEMLER | HAM VERİ',subtitle:'Teknik alanlar dahil tüm işlem kayıtları. Günlük kullanımda sade İşlemler sekmesini tercih edin. Gizli PIN/oturum/güvenlik alanları dışa aktarılmaz.',tabColor:COLORS.muted,blocks:[{startRow:4,headers:allRawHeaders.map(k=>labels[k]||k),rows:allRawRows}],widths:allRawHeaders.map(k=>Math.min(26,Math.max(15,(labels[k]||k).length+3))),freezeCols:3,zoom:75},
  {name:'Hesaplar',title:'HESAPLAR',subtitle:'Hesap tanımları ve dışa aktarma anındaki hesap bakiyeleri.',tabColor:COLORS.blue,blocks:[recordsTable(accountRows,['id','name','openingBalance','balance','currentBalance','type','showInNetBalance','creditLimit','ysAppBalance'])],widths:[22,22,20,20,20,16,20,18,20]},
  {name:'Kategoriler',title:'KATEGORİLER',subtitle:'Gelir ve gider kategori tanımları.',tabColor:COLORS.blue,blocks:[{startRow:4,headers:['Tür','Kategori','Sıra','İkon'],rows:catRows}],widths:[18,28,12,14]},
  {name:'Bütçeler',title:'BÜTÇELER',subtitle:'Kayıtlı kategori bütçeleri.',tabColor:COLORS.blue,blocks:[{startRow:4,headers:['Kategori','Aylık Bütçe (₺)','Para Birimi'],rows:budgetRows}],widths:[28,22,18]},
  {name:'Borçlar',title:'BORÇ / ALACAK',subtitle:'Kayıtlı borç ve alacak listesi. Kapanmış kayıtlar da arşiv amacıyla korunur.',tabColor:COLORS.blue,blocks:[recordsTable(debts,['id','person','debtType','amount','remaining','status','account','date','note'])],widths:[24,22,20,18,18,16,18,14,32]},
  {name:'Hedefler',title:'HEDEFLER',subtitle:'Finansal hedefler, hedef tutarları ve birikimler.',tabColor:COLORS.blue,blocks:[recordsTable(goals,['id','name','targetAmount','savedAmount','targetDate','icon','note'])],widths:[24,28,20,20,18,14,32]},
  {name:'Tekrarlayan',title:'TEKRARLAYAN İŞLEMLER',subtitle:'Tekrarlayan işlem kuralları ve etkinlik durumları.',tabColor:COLORS.blue,blocks:[recordsTable(recurring,['id','name','type','amount','category','account','dayOfMonth','active'])],widths:[24,28,18,18,22,20,16,16]},
  {name:'Hatırlatmalar',title:'HATIRLATMALAR',subtitle:'Ödeme ve işlem hatırlatma kayıtları.',tabColor:COLORS.blue,blocks:[recordsTable(reminders,['id','title','date','amount','daysBefore','time','repeatMonthly','note','active'])],widths:[24,30,16,18,16,14,18,34,16]},
  {name:'İşlemler',title:'İŞLEMLER | KULLANICI GÖRÜNÜMÜ',subtitle:'Günlük kontrol için sade işlem listesi. Tüm orijinal teknik alanlar İşlemler - Ham sekmesinde korunur.',tabColor:COLORS.blue,blocks:[{startRow:4,headers:transactionHeaders,rows:transactionRows}],widths:[24,16,30,20,18,18,14,10,18,20,20,20,18,24],freezeCols:2},
  {name:'Mutabakat',title:'DENGE | MUTABAKAT RAPORU',subtitle:'YS Cüzdan para yatırma, tahsilat, mahsuplaşma ve pozitif bahşiş hareketleri. Ana Nakit ile YS Cüzdan ayrı izlenir.',tabColor:COLORS.gold,blocks:[{startRow:4,headers:['Mutabakat Kalemi','Toplam Tutar (₺)','Kayıt Adedi','Açıklama'],rows:reconSummaryRows},{startRow:14,sectionTitle:'MUTABAKAT HAREKETLERİ',headers:['Tarih','Saat','Hareket','Açıklama','Tutar (₺)','Durum','Detay','Hesap','Kaynak Kayıt ID','Mutabakat ID'],rows:reconRows}],widths:[16,10,22,30,18,16,48,18,28,30],filterBlock:1},
  {name:'Analiz-Grafik',title:'DENGE | ANALİZ & GRAFİKLER',subtitle:'Gelir, gider ve kategori dağılımlarını görsel olarak inceleyin. Grafikler seçilen tarih aralığındaki güncel Denge verilerinden üretilir.',tabColor:COLORS.blue,widths:[16,16,16,16,16,16,16,16,16,16,16,16,16,16],columnCount:14,maxRows:50,freezeRows:2,zoom:85,
   blocks:[{startRow:4,headers:['Gösterge','Değer (₺)'],rows:[['Toplam Gelir',income],['Toplam Gider',expense],['Net Gelir – Gider',net],['İadeler (ayrı)',round(refundRows.reduce((s,r)=>s+num(r[5]),0))]]},{startRow:48,sectionTitle:'RAPORLAMA NOTU',headers:['Not'],rows:[['Aylık grafik faaliyet türü Gelir ve Gider kayıtlarını karşılaştırır.'],['İade ve YS Cüzdan hareketleri gelir/gider toplamlarına karıştırılmaz.'],['Hesap grafiği dönem içi gelir eksi gider hareketini gösterir; bakiye değildir.'],['YS Cüzdan mutabakatı ayrı sayfada izlenir.']]}],
   charts:[
    {type:'bar',title:'Aylık Gelir ve Gider',categoriesFormula:"'Aylık Analiz'!$A$5:$A$"+Math.max(5,4+monthRows.length),categories:monthRows.map(r=>r[0]),series:[{name:'Gelir',formula:"'Aylık Analiz'!$B$5:$B$"+Math.max(5,4+monthRows.length),values:monthRows.map(r=>r[1]),color:COLORS.green},{name:'Gider',formula:"'Aylık Analiz'!$C$5:$C$"+Math.max(5,4+monthRows.length),values:monthRows.map(r=>r[2]),color:COLORS.red}],anchor:{fromCol:0,fromRow:10,toCol:7,toRow:28}},
    {type:'bar',title:'Kategori Bazında Gider',categoriesFormula:"'Kategori Analizi'!$A$5:$A$"+Math.max(5,4+catExpenseRows.length),categories:catExpenseRows.map(x=>x[0]),series:[{name:'Gider',formula:"'Kategori Analizi'!$B$5:$B$"+Math.max(5,4+catExpenseRows.length),values:catExpenseRows.map(x=>x[1]),color:COLORS.red}],barDir:'bar',anchor:{fromCol:7,fromRow:10,toCol:13,toRow:28}},
    {type:'pie',title:'Gelirlerin Kategori Dağılımı',categoriesFormula:"'Kategori Analizi'!$D$5:$D$"+Math.max(5,4+catIncomeRows.length),categories:catIncomeRows.map(x=>x[0]),series:[{name:'Gelir',formula:"'Kategori Analizi'!$E$5:$E$"+Math.max(5,4+catIncomeRows.length),values:catIncomeRows.map(x=>x[1]),color:COLORS.green}],anchor:{fromCol:0,fromRow:28,toCol:7,toRow:46}},
    {type:'bar',title:'Hesap Bazında Net Hareket',categoriesFormula:"'Hesap Özeti'!$A$5:$A$"+Math.max(5,4+accountSummary.length),categories:accountSummary.map(x=>x[0]),series:[{name:'Net Hareket',formula:"'Hesap Özeti'!$D$5:$D$"+Math.max(5,4+accountSummary.length),values:accountSummary.map(x=>x[3]),color:COLORS.blue}],anchor:{fromCol:7,fromRow:28,toCol:13,toRow:46},barDir:'bar'}
   ]}
 ];
 return sheets;
}
function xml(v){return val(v).replace(/[\u0000-\u0008\u000B\u000C\u000E\u0010-\u001F]/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;')}
function col(n){let s='';while(n){s=String.fromCharCode(65+(n-1)%26)+s;n=Math.floor((n-1)/26)}return s}
function serialDate(s){const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s||''));if(!m)return null;const d=Date.UTC(Number(m[1]),Number(m[2])-1,Number(m[3]));return (d-Date.UTC(1899,11,30))/86400000}
function styleFor(header,value,rowIndex){const h=String(header||'').toLocaleLowerCase('tr-TR');if(/tarih|date/.test(h)&&typeof value==='string'&&serialDate(value)!==null)return 8;if(/tutar|gelir|gider|bakiye|hareket|nakit|bahşiş|mahsuplaşma|iade|bütçe|limit|fark|\(₺\)|₺/.test(h)&&typeof value==='number')return value<0?10:7;if(/payı|oran|yüzde|\(%\)/.test(h)&&typeof value==='number')return 11;return rowIndex%2?6:5}
function cellXml(ref,value,style){
 if(value==null||value==='')return '<c r="'+ref+'"'+(style?' s="'+style+'"':'')+'/>';
 if(typeof value==='number'&&Number.isFinite(value))return '<c r="'+ref+'" t="n"'+(style?' s="'+style+'"':'')+'><v>'+value+'</v></c>';
 return '<c r="'+ref+'" t="inlineStr"'+(style?' s="'+style+'"':'')+'><is><t xml:space="preserve">'+xml(value)+'</t></is></c>';
}
function sheetXml(sheet,index){
 const blocks=sheet.blocks||[{startRow:4,headers:sheet.headers||[],rows:sheet.rows||[]}],maxCols=Math.max(sheet.columnCount||1,1,...blocks.map(b=>(b.headers||[]).length)),lastCol=col(maxCols),cells=new Map(),merges=['A1:'+lastCol+'1','A2:'+lastCol+'2'],rowHeights=new Map([[1,36],[2,32]]),filterBlock=sheet.filterBlock==null?0:sheet.filterBlock;
 function put(r,c,str){if(!cells.has(r))cells.set(r,[]);cells.get(r)[c-1]=str}
 put(1,1,cellXml('A1',sheet.title||sheet.name,1));put(2,1,cellXml('A2',sheet.subtitle||'',2));
 blocks.forEach((b,bi)=>{
  const headers=b.headers||[],rows=b.rows||[],start=b.startRow||4,headerRow=b.sectionTitle?start+1:start,dataStart=headerRow+1;
  if(b.sectionTitle){put(start,1,cellXml('A'+start,b.sectionTitle,3));merges.push('A'+start+':'+col(Math.max(sheet.columnCount||1,headers.length))+start);rowHeights.set(start,25)}
  rowHeights.set(headerRow,30);
  headers.forEach((h,j)=>put(headerRow,j+1,cellXml(col(j+1)+headerRow,h,4)));
  rows.forEach((row,ri)=>{const rn=dataStart+ri;rowHeights.set(rn,21);(row||[]).forEach((v,j)=>{const st=styleFor(headers[j],v,ri);put(rn,j+1,cellXml(col(j+1)+rn,v,st))})});
  if(bi===filterBlock&&rows.length&&headers.length){sheet._filterRef=col(1)+headerRow+':'+col(headers.length)+(dataStart+rows.length-1)}
 });
 const ordered=Array.from(cells.keys()).sort((a,b)=>a-b),lastRow=Math.max(sheet.maxRows||2,...ordered),rowXml=[];
 ordered.forEach(r=>{const arr=cells.get(r)||[],parts=[];for(let i=0;i<arr.length;i++)if(arr[i])parts.push(arr[i]);rowXml.push('<row r="'+r+'"'+(rowHeights.has(r)?' ht="'+rowHeights.get(r)+'" customHeight="1"':'')+'>'+parts.join('')+'</row>')});
 const widths=sheet.widths||[],cols=[];for(let i=0;i<maxCols;i++){const w=widths[i]||18;cols.push('<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+w+'" customWidth="1"/>')}
 const ySplit=sheet.freezeRows||4,xSplit=sheet.freezeCols||0,topLeft=col(xSplit+1)+(ySplit+1),pane=xSplit&&ySplit?'<pane xSplit="'+xSplit+'" ySplit="'+ySplit+'" topLeftCell="'+topLeft+'" activePane="bottomRight" state="frozen"/>':ySplit?'<pane ySplit="'+ySplit+'" topLeftCell="A'+(ySplit+1)+'" activePane="bottomLeft" state="frozen"/>':'';
 const chartDrawing=sheet.charts&&sheet.charts.length?'<drawing r:id="rId1"/>':'';
 const filter=sheet._filterRef?'<autoFilter ref="'+sheet._filterRef+'"/>':'';
 const mergesXml=merges.length?'<mergeCells count="'+merges.length+'">'+merges.map(x=>'<mergeCell ref="'+x+'"/>').join('')+'</mergeCells>':'';
 const tab=sheet.tabColor||COLORS.blue;
 return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
 '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'+
 '<sheetPr><tabColor rgb="FF'+tab+'"/><pageSetUpPr fitToPage="1"/></sheetPr>'+
 '<dimension ref="A1:'+lastCol+lastRow+'"/><sheetViews><sheetView workbookViewId="0" showGridLines="0" zoomScale="'+(sheet.zoom||90)+'">'+pane+'</sheetView></sheetViews>'+
 '<sheetFormatPr defaultRowHeight="20"/><cols>'+cols.join('')+'</cols><sheetData>'+rowXml.join('')+'</sheetData>'+filter+mergesXml+chartDrawing+
 '<pageMargins left="0.25" right="0.25" top="0.5" bottom="0.5" header="0.2" footer="0.2"/><pageSetup orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>';
}
function stylesXml(){
 const fonts=[
  '<font><sz val="10"/><name val="Aptos"/><color rgb="FF202938"/></font>',
  '<font><b/><sz val="18"/><name val="Aptos Display"/><color rgb="FFFFFFFF"/></font>',
  '<font><i/><sz val="10"/><name val="Aptos"/><color rgb="FF586273"/></font>',
  '<font><b/><sz val="10"/><name val="Aptos"/><color rgb="FFFFFFFF"/></font>',
  '<font><b/><sz val="10"/><name val="Aptos"/><color rgb="FFFFFFFF"/></font>',
  '<font><sz val="10"/><name val="Aptos"/><color rgb="FF202938"/></font>',
  '<font><sz val="10"/><name val="Aptos"/><color rgb="FF202938"/></font>',
  '<font><sz val="10"/><name val="Aptos"/><color rgb="FF198754"/></font>',
  '<font><sz val="10"/><name val="Aptos"/><color rgb="FF202938"/></font>',
  '<font><sz val="10"/><name val="Aptos"/><color rgb="FF202938"/></font>',
  '<font><sz val="10"/><name val="Aptos"/><color rgb="FFC94C4C"/></font>',
  '<font><sz val="10"/><name val="Aptos"/><color rgb="FF202938"/></font>'
 ].join('');
 const fills=[
  '<fill><patternFill patternType="none"/></fill>','<fill><patternFill patternType="gray125"/></fill>',
  '<fill><patternFill patternType="solid"><fgColor rgb="FF202938"/><bgColor indexed="64"/></patternFill></fill>',
  '<fill><patternFill patternType="solid"><fgColor rgb="FFF5F1E8"/><bgColor indexed="64"/></patternFill></fill>',
  '<fill><patternFill patternType="solid"><fgColor rgb="FF4472C4"/><bgColor indexed="64"/></patternFill></fill>',
  '<fill><patternFill patternType="solid"><fgColor rgb="FFF8F9FA"/><bgColor indexed="64"/></patternFill></fill>',
  '<fill><patternFill patternType="solid"><fgColor rgb="FFFFFFFF"/><bgColor indexed="64"/></patternFill></fill>'
 ].join('');
 const borders=[
  '<border><left/><right/><top/><bottom/><diagonal/></border>',
  '<border><left/><right/><top/><bottom style="hair"><color rgb="FFD9DEE5"/></bottom><diagonal/></border>',
  '<border><left/><right/><top style="medium"><color rgb="FFD8A84E"/></top><bottom/><diagonal/></border>'
 ].join('');
 const xfs=[
  '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>',
  '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center"/></xf>',
  '<xf numFmtId="0" fontId="2" fillId="3" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>',
  '<xf numFmtId="0" fontId="3" fillId="2" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>',
  '<xf numFmtId="0" fontId="4" fillId="4" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>',
  '<xf numFmtId="0" fontId="5" fillId="6" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>',
  '<xf numFmtId="0" fontId="5" fillId="5" borderId="1" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>',
  '<xf numFmtId="165" fontId="7" fillId="6" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>',
  '<xf numFmtId="164" fontId="8" fillId="6" borderId="1" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>',
  '<xf numFmtId="166" fontId="8" fillId="6" borderId="1" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>',
  '<xf numFmtId="165" fontId="10" fillId="6" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>',
  '<xf numFmtId="10" fontId="11" fillId="6" borderId="1" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>'
 ].join('');
 return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
 '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'+
 '<numFmts count="3"><numFmt numFmtId="164" formatCode="dd.mm.yyyy"/><numFmt numFmtId="165" formatCode="#,##0.00 &quot;₺&quot;;[Red]-#,##0.00 &quot;₺&quot;"/><numFmt numFmtId="166" formatCode="hh:mm"/></numFmts>'+
 '<fonts count="12">'+fonts+'</fonts><fills count="7">'+fills+'</fills><borders count="3">'+borders+'</borders>'+
 '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'+
 '<cellXfs count="12">'+xfs+'</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>'+
 '<tableStyles count="0" defaultTableStyle="TableStyleMedium2" defaultPivotStyle="PivotStyleLight16"/></styleSheet>';
}
function crc32(bytes){let c=-1;for(let i=0;i<bytes.length;i++){c^=bytes[i];for(let j=0;j<8;j++)c=(c>>>1)^((c&1)?0xEDB88320:0)}return(c^-1)>>>0}
function cat(parts){const n=parts.reduce((s,p)=>s+p.length,0),o=new Uint8Array(n);let at=0;parts.forEach(p=>{o.set(p,at);at+=p.length});return o}
function zip(files){
 const local=[],central=[];let offset=0;const d=new Date(),tm=(d.getHours()<<11)|(d.getMinutes()<<5)|Math.floor(d.getSeconds()/2),dt=((Math.max(1980,d.getFullYear())-1980)<<9)|((d.getMonth()+1)<<5)|d.getDate();
 files.forEach(f=>{const name=enc.encode(f.name),data=typeof f.data==='string'?enc.encode(f.data):f.data,crc=crc32(data),lh=new Uint8Array(30+name.length),lv=new DataView(lh.buffer);lv.setUint32(0,0x04034b50,true);lv.setUint16(4,20,true);lv.setUint16(6,0x0800,true);lv.setUint16(8,0,true);lv.setUint16(10,tm,true);lv.setUint16(12,dt,true);lv.setUint32(14,crc,true);lv.setUint32(18,data.length,true);lv.setUint32(22,data.length,true);lv.setUint16(26,name.length,true);lv.setUint16(28,0,true);lh.set(name,30);local.push(lh,data);
  const ch=new Uint8Array(46+name.length),cv=new DataView(ch.buffer);cv.setUint32(0,0x02014b50,true);cv.setUint16(4,20,true);cv.setUint16(6,20,true);cv.setUint16(8,0x0800,true);cv.setUint16(10,0,true);cv.setUint16(12,tm,true);cv.setUint16(14,dt,true);cv.setUint32(16,crc,true);cv.setUint32(20,data.length,true);cv.setUint32(24,data.length,true);cv.setUint16(28,name.length,true);cv.setUint16(30,0,true);cv.setUint16(32,0,true);cv.setUint16(34,0,true);cv.setUint16(36,0,true);cv.setUint32(38,0,true);cv.setUint32(42,offset,true);ch.set(name,46);central.push(ch);offset+=lh.length+data.length});
 const lb=cat(local),cb=cat(central),end=new Uint8Array(22),v=new DataView(end.buffer);v.setUint32(0,0x06054b50,true);v.setUint16(8,files.length,true);v.setUint16(10,files.length,true);v.setUint32(12,cb.length,true);v.setUint32(16,lb.length,true);return cat([lb,cb,end])
}
function chartTitle(text){return '<c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr lang="tr-TR" sz="1200" b="1"/></a:pPr><a:r><a:rPr lang="tr-TR" sz="1200" b="1"/><a:t>'+xml(text)+'</a:t></a:r><a:endParaRPr lang="tr-TR"/></a:p></c:rich></c:tx><c:overlay val="0"/></c:title>'}
function strCache(values){return '<c:strCache><c:ptCount val="'+values.length+'"/>'+values.map((v,i)=>'<c:pt idx="'+i+'"><c:v>'+xml(v)+'</c:v></c:pt>').join('')+'</c:strCache>'}
function numCache(values){return '<c:numCache><c:formatCode>#,##0.00</c:formatCode><c:ptCount val="'+values.length+'"/>'+values.map((v,i)=>'<c:pt idx="'+i+'"><c:v>'+num(v)+'</c:v></c:pt>').join('')+'</c:numCache>'}
function seriesXml(s,index,chart){
 const tx='<c:tx><c:v>'+xml(s.name)+'</c:v></c:tx>',cat='<c:cat><c:strRef><c:f>'+xml(chart.categoriesFormula)+'</c:f>'+strCache(chart.categories.length?chart.categories:['Veri yok'])+'</c:strRef></c:cat>',values=s.values.length?s.values:[0],valXml='<c:val><c:numRef><c:f>'+xml(s.formula)+'</c:f>'+numCache(values)+'</c:numRef></c:val>',sp='<c:spPr><a:solidFill><a:srgbClr val="'+(s.color||COLORS.blue)+'"/></a:solidFill><a:ln><a:noFill/></a:ln></c:spPr>';
 return '<c:ser><c:idx val="'+index+'"/><c:order val="'+index+'"/>'+tx+sp+cat+valXml+'</c:ser>';
}
function chartXml(chart){
 const cats=chart.categories.length?chart.categories:['Veri yok'],series=chart.series.map((s,i)=>seriesXml(s,i,{categoriesFormula:chart.categoriesFormula,categories:cats})).join('');
 const title=chartTitle(chart.title);
 let plot='';
 if(chart.type==='pie'){
  const dp=(chart.series[0].values.length?chart.series[0].values:[0]).map((_,i)=>'<c:dPt><c:idx val="'+i+'"/><c:spPr><a:solidFill><a:srgbClr val="'+['198754','4472C4','D8A84E','C94C4C','6F7D91','8D6AB8','2D9C9C'][i%7]+'"/></a:solidFill></c:spPr></c:dPt>').join('');
  plot='<c:pieChart><c:varyColors val="1"/>'+series.replace('</c:ser>',dp+'<c:dLbls><c:showLegendKey val="0"/><c:showVal val="0"/><c:showPercent val="1"/><c:showLeaderLines val="1"/></c:dLbls></c:ser>')+'<c:firstSliceAng val="0"/></c:pieChart>';
 }else{
  const barDir=chart.barDir||'col',catAxis='<c:catAx><c:axId val="100"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="b"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:crossAx val="200"/><c:crosses val="autoZero"/><c:auto val="1"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/></c:catAx>',valAxis='<c:valAx><c:axId val="200"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="'+(barDir==='bar'?'l':'l')+'"/><c:majorGridlines><c:spPr><a:ln><a:solidFill><a:srgbClr val="E5E7EB"/></a:solidFill></a:ln></c:spPr></c:majorGridlines><c:numFmt formatCode="#,##0" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:crossAx val="100"/><c:crosses val="autoZero"/><c:crossBetween val="between"/></c:valAx>';
  plot='<c:barChart><c:barDir val="'+barDir+'"/><c:grouping val="clustered"/><c:varyColors val="0"/>'+series+'<c:gapWidth val="120"/><c:overlap val="0"/><c:axId val="100"/><c:axId val="200"/></c:barChart>'+catAxis+valAxis;
 }
 const legend=chart.type==='pie'||chart.series.length>1?'<c:legend><c:legendPos val="b"/><c:layout/><c:overlay val="0"/></c:legend>':'';
 return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
 '<c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><c:date1904 val="0"/><c:lang val="tr-TR"/><c:roundedCorners val="1"/><c:chart>'+title+'<c:plotArea><c:layout/>'+plot+'</c:plotArea>'+legend+'<c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/></c:chart><c:printSettings><c:headerFooter/><c:pageMargins b="0.5" l="0.5" r="0.5" t="0.5" header="0.3" footer="0.3"/><c:pageSetup/></c:printSettings></c:chartSpace>';
}
function drawingXml(charts){
 return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
 '<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'+
 charts.map((ch,i)=>'<xdr:twoCellAnchor editAs="oneCell"><xdr:from><xdr:col>'+ch.anchor.fromCol+'</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>'+ch.anchor.fromRow+'</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from><xdr:to><xdr:col>'+ch.anchor.toCol+'</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>'+ch.anchor.toRow+'</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:to><xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="'+(i+2)+'" name="Chart '+(i+1)+'"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr><xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart"><c:chart r:id="rId'+(i+1)+'"/></a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:twoCellAnchor>').join('')+'</xdr:wsDr>';
}
function makeXlsx(sheets){
 const files=[],chartsSheetIndex=sheets.findIndex(s=>s.charts&&s.charts.length),charts=chartsSheetIndex>=0?sheets[chartsSheetIndex].charts:[];
 const overrides=sheets.map((s,i)=>'<Override PartName="/xl/worksheets/sheet'+(i+1)+'.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join('')+
  (charts.length?'<Override PartName="/xl/drawings/drawing1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>'+charts.map((c,i)=>'<Override PartName="/xl/charts/chart'+(i+1)+'.xml" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/>').join(''):'');
 files.push({name:'[Content_Types].xml',data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>'+overrides+'</Types>'});
 files.push({name:'_rels/.rels',data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/></Relationships>'});
 files.push({name:'docProps/core.xml',data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>Denge Finansal Raporu</dc:title><dc:creator>Denge</dc:creator><dc:description>19 sekmeli güncel finansal rapor</dc:description></cp:coreProperties>'});
 files.push({name:'docProps/app.xml',data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes"><Application>Denge</Application><TitlesOfParts><vt:vector size="'+sheets.length+'" baseType="lpstr">'+sheets.map(s=>'<vt:lpstr>'+xml(s.name)+'</vt:lpstr>').join('')+'</vt:vector></TitlesOfParts></Properties>'});
 files.push({name:'xl/workbook.xml',data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView activeTab="0"/></bookViews><sheets>'+sheets.map((s,i)=>'<sheet name="'+xml(s.name)+'" sheetId="'+(i+1)+'" r:id="rId'+(i+1)+'"/>').join('')+'</sheets><calcPr calcId="191029" fullCalcOnLoad="1" forceFullCalc="1"/></workbook>'});
 files.push({name:'xl/_rels/workbook.xml.rels',data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+sheets.map((s,i)=>'<Relationship Id="rId'+(i+1)+'" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet'+(i+1)+'.xml"/>').join('')+'<Relationship Id="rId'+(sheets.length+1)+'" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'});
 files.push({name:'xl/styles.xml',data:stylesXml()});
 sheets.forEach((s,i)=>files.push({name:'xl/worksheets/sheet'+(i+1)+'.xml',data:sheetXml(s,i)}));
 if(charts.length){
  files.push({name:'xl/worksheets/_rels/sheet'+(chartsSheetIndex+1)+'.xml.rels',data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing1.xml"/></Relationships>'});
  files.push({name:'xl/drawings/drawing1.xml',data:drawingXml(charts)});
  files.push({name:'xl/drawings/_rels/drawing1.xml.rels',data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+charts.map((c,i)=>'<Relationship Id="rId'+(i+1)+'" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/chart" Target="../charts/chart'+(i+1)+'.xml"/>').join('')+'</Relationships>'});
  charts.forEach((c,i)=>files.push({name:'xl/charts/chart'+(i+1)+'.xml',data:chartXml(c)}));
 }
 return zip(files);
}
function csvZip(sheets){
 const files=sheets.map(s=>{const blocks=s.blocks||[{headers:s.headers||[],rows:s.rows||[]}],rows=[];blocks.forEach(b=>{if(b.sectionTitle)rows.push([b.sectionTitle]);rows.push(b.headers||[]);(b.rows||[]).forEach(r=>rows.push(r));rows.push([])});return {name:s.name+'.csv',data:'\uFEFF'+rows.map(r=>r.map(v=>{let t=val(v);if(/^[=+\-@\t\r]/.test(t))t="'"+t;return '"'+t.replace(/"/g,'""')+'"'}).join(';')).join('\r\n')}});
 files.push({name:'BILGI.txt',data:'Denge finansal veri aktarımı. Tarih aralığı işlem, gelir, gider, analiz ve mutabakat hareketlerine uygulanır. Diğer tanımların tamamı aktarılır. CSV ayırıcı: noktalı virgül. PIN/oturum/güvenlik bilgileri dışa aktarılmaz.'});return zip(files)
}
function b64(bytes){let out='',step=0x8000;for(let i=0;i<bytes.length;i+=step)out+=String.fromCharCode.apply(null,bytes.subarray(i,Math.min(i+step,bytes.length)));return btoa(out)}
function download(name,mime,bytes){
 if(window.AndroidBridge&&typeof AndroidBridge.exportFileBase64==='function'){window.AndroidBridge.exportFileBase64(name,mime,b64(bytes));return}
 const blob=new Blob([bytes],{type:mime}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.style.display='none';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000)
}
function open(){
 const d=getData(),dates=(d.transactions||[]).map(t=>String(t.date||'')).filter(x=>/^\d{4}-\d{2}-\d{2}$/.test(x)).sort(),now=new Date(),today=now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0')+'-'+String(now.getDate()).padStart(2,'0'),fromDefault=dates[0]||today;
 document.getElementById('dengeExportModal')?.remove();
 const html='<div class="settings-modal export-modal-overlay" id="dengeExportModal"><section class="settings-modal-card export-modal-card" role="dialog" aria-modal="true" aria-labelledby="dengeExportTitle"><div class="export-head"><span class="export-icon">⇩</span><div><h3 id="dengeExportTitle">Finansal verileri dışa aktar</h3><p>Profesyonel Excel raporu veya CSV paketi indir.</p></div></div><div class="export-field"><label for="exportStart">Başlangıç tarihi</label><input id="exportStart" type="date" value="'+fromDefault+'"></div><div class="export-field"><label for="exportEnd">Bitiş tarihi</label><input id="exportEnd" type="date" value="'+today+'"></div><div class="export-info">XLSX raporu 19 sekme, biçimlendirilmiş tablolar, filtreler, aylık/kategori analizleri ve grafikler içerir. Tarih aralığı işlem, gelir, gider, analiz ve mutabakat hareketlerine uygulanır; hesaplar ve diğer tanımların tamamı aktarılır. PIN ve oturum bilgileri dosyaya eklenmez. Bu Excel raporu, geri yükleme için kullanılan JSON yedeğinin yerine geçmez.</div><div class="export-actions"><button type="button" class="export-xlsx" id="exportXlsx">Profesyonel Excel (.xlsx) indir</button><button type="button" class="export-csv" id="exportCsv">CSV paketi (.zip) indir</button><button type="button" class="export-cancel" id="exportCancel">Kapat</button></div><div class="export-feedback" id="exportFeedback" aria-live="polite"></div></section></div>';
 document.body.insertAdjacentHTML('beforeend',html);const modal=document.getElementById('dengeExportModal'),start=document.getElementById('exportStart'),end=document.getElementById('exportEnd'),feedback=document.getElementById('exportFeedback');
 function run(kind){const from=start.value,to=end.value;if(!from||!to||from>to){feedback.textContent='Geçerli başlangıç ve bitiş tarihi seç.';return}const xb=document.getElementById('exportXlsx'),cb=document.getElementById('exportCsv');xb.disabled=cb.disabled=true;feedback.textContent='Rapor hazırlanıyor…';try{const sheets=buildSheets(getData(),from,to),tag=from+'-'+to,bytes=kind==='xlsx'?makeXlsx(sheets):csvZip(sheets);download('denge-finansal-rapor-'+tag+(kind==='xlsx'?'.xlsx':'-csv.zip'),kind==='xlsx'?XLSX_MIME:ZIP_MIME,bytes);feedback.textContent='Dosya hazır. Kaydetme konumunu seç.'}catch(e){console.error(e);feedback.textContent=e.message||'Dışa aktarma tamamlanamadı.'}finally{xb.disabled=cb.disabled=false}}
 document.getElementById('exportXlsx').onclick=()=>run('xlsx');document.getElementById('exportCsv').onclick=()=>run('csv');document.getElementById('exportCancel').onclick=()=>modal.remove();modal.onclick=e=>{if(e.target===modal)modal.remove()}
}
window.__dengeExportTools={open,buildSheets,makeXlsx,csvZip};
})();