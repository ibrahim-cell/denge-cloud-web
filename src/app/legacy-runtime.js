import { accountBalanceAtDateCore, accountSummaryTotalsCore, creditLoanPrincipalAsOfCore, creditLimitAtDateCore, creditAvailableCore, creditDebtCore, creditMetricsAtDateCore, computedBalancesCore, debtAccruedInterestCore, debtOutstandingCore, debtPrincipalRemainingCore, normalizeTransferCore, parseMoneyCore, roundMoney, transferAmountOfCore, transferAccountsOfCore, validateTransferIntegrityCore, applyTransferToBalancesCore, visibleTransactionHistoryCore, cashReconciliationBaselineCore, isAfterCashReconciliationCore, isAfterLedgerStartCore, ysTipJarBalanceCore, isYsCashHistoryTransactionCore, cashTransactionsAfterReconciliationCore, ysWalletBalanceBreakdownCore, resetYsCashLedgerCore, resetCashLedgerCore, reconcileBankBalanceCore, ysWalletCycleStateCore } from './finance-core.js';
import { analyzeRestoreIntegrity, validateBackupPayload, sanitizeBackupData as sanitizeBackupDataCore, createBackupPayload, recoverPendingSnapshot } from './data-safety.js';
import { mountAccessibleModal, releaseAccessibleModal, releaseAllAccessibleModals } from './modal-accessibility.js';
import { recurringMonthKey, recurringDueDate as buildRecurringDueDate, shouldQueueRecurringExpense, isRecurringOccurrenceCompleted, mergePendingRecurringRecord, buildRecurringExpectedRecord } from './recurring-core.js';
import { buildReconciliationRowsCore, summarizeReconciliationRowsCore, reconciliationDifferenceCore, reconciliationCanCloseCore, classifyYsWalletTransactionCore, ysTransactionDeletionGroupCore, isYsReconciliationTransactionCore } from './reconciliation-core.js';
import { isAccountClosedCore, canUseAccountForNewTransactionsCore } from './account-lifecycle.js';
import { buildButcemShell, bindButcemShell } from './butcem-shell.js';

(function(){
const KEY='denge-v3';
const initial={widgetNote:'',notifications:[],reconciliationPeriods:[],reconciliationDrafts:[],currentReconciliation:null,netWorthHistory:[],expectedIncomes:[],creditPlans:[],paymentObligations:[],transactions:[],accounts:[{id:1,name:'Nakit',type:'cash',balance:0},{id:2,name:'Banka',type:'bank',balance:0},{id:3,name:'Kredi Kartı',type:'credit',balance:0}],categories:{income:['Maaş','Ek Gelir','Yatırım','Freelance','Diğer'],expense:['Market','Fatura','Ulaşım','Yemek','Alışveriş','Eğlence','Sağlık','Diğer']},budgets:{},settings:{theme:'Açık',notifications:true,quickActionNotification:true,currency:'TRY',security:false,pin:'',profileName:'',profilePhoto:'',language:'tr',recurringReminders:true,recurringPendingDays:1,recurringReminderDays:1,recurringReminderTime:'09:00',debtDueReminders:true,debtReminderDays:3,noSpendReminder:false,noSpendReminderTime:'20:00',budgetAlert80:true,budgetAlert100:true,expectedPaymentReminders:true,goalContributionReminders:true,syncErrorReminders:true,quietHoursStart:'22:00',quietHoursEnd:'08:00'},debts:[],goals:[],recurring:[],reminders:[]};
let data;try{let stored=localStorage.getItem(KEY);if(!stored&&window.AndroidBridge&&typeof AndroidBridge.consumeLegacyData==='function'){const legacy=AndroidBridge.consumeLegacyData();if(legacy){try{JSON.parse(legacy);localStorage.setItem(KEY,legacy);stored=legacy;if(typeof AndroidBridge.acknowledgeLegacyData==='function')AndroidBridge.acknowledgeLegacyData()}catch(_){}}}data=stored?JSON.parse(stored):initial}catch(e){data=initial}const legacyCloudLanguage=data.settings&&data.settings['sync'+'Language'];const hasAppLanguage=!!(data.settings&&data.settings.language);data.settings=Object.assign({theme:'Açık',notifications:true,quickActionNotification:true,currency:'TRY',security:false,pin:'',profileName:'',profilePhoto:'',language:'tr',recurringReminders:true,recurringPendingDays:1,recurringReminderDays:1,recurringReminderTime:'09:00',debtDueReminders:true,debtReminderDays:3,noSpendReminder:false,noSpendReminderTime:'20:00',budgetAlert80:true,budgetAlert100:true,expectedPaymentReminders:true,goalContributionReminders:true,syncErrorReminders:true,quietHoursStart:'22:00',quietHoursEnd:'08:00',quietHoursEnabled:true,dailyRoutineMorningEnabled:true,dailyRoutineMorningTime:'09:00',dailyRoutineEveningEnabled:true,dailyRoutineEveningTime:'21:00',notificationCategories:{financial:true,app:true,system:true,security:true}},data.settings||{});if(legacyCloudLanguage&&!hasAppLanguage)data.settings.language=legacyCloudLanguage;data.settings.notificationCategories=Object.assign({financial:true,app:true,system:true,security:true},data.settings.notificationCategories||{});delete data.settings['sync'+'Language'];data.categories=data.categories||{income:[],expense:[]};data.categoryIcons=data.categoryIcons||{};
// Add the recommended core categories without replacing user data or reordering existing categories.
const recommendedCategoryDefaults={
 income:['Kurye Geliri','Bahşiş','Prim & Bonus','Kira Geliri','Satış Geliri'],
 expense:['Kurye Ekipmanı','Otopark & Geçiş','Ev & Yaşam','Sigorta','Vergi & Harç','Abonelik','Eğitim','Seyahat','Hediye & Bağış','Kredi Kartı Borç Ödeme','Kredi Taksiti']
};
const categoryKey=value=>String(value||'').trim().toLocaleLowerCase('tr').normalize('NFD').replace(/\p{Diacritic}/gu,'').replace(/ı/g,'i').replace(/[^a-z0-9]+/g,' ').trim();
const categoryAliases={
 'yakit':['akaryakit','yakit'],
 'motor bakimi':['arac bakimi','motor bakimi'],
 'telefon internet':['telefon','internet','telefon internet'],
 'otopark gecis':['otopark','kopru otoyol','otopark gecis'],
 'hediye bagis':['hediye','bagis','hediye bagis'],
 'prim bonus':['prim','bonus','prim bonus'],
 'faiz geliri':['faiz','temettu','faiz temettu'],
 'iade geri odeme':['iade','geri odeme','iade geri odeme']
};
for(const kind of ['income','expense']){
 if(!Array.isArray(data.categories[kind]))data.categories[kind]=[];
 const existing=new Set(data.categories[kind].map(categoryKey));
 const existingAliases=new Set([...existing]);
 for(const aliases of Object.values(categoryAliases))if(aliases.some(alias=>existing.has(alias)))aliases.forEach(alias=>existingAliases.add(alias));
 for(const name of recommendedCategoryDefaults[kind]){
  const key=categoryKey(name),aliases=categoryAliases[key]||[];
  if(existingAliases.has(key)||aliases.some(alias=>existingAliases.has(alias)))continue;
  data.categories[kind].push(name);existingAliases.add(key);aliases.forEach(alias=>existingAliases.add(alias));
 }
}

// YS cüzdan hareketlerinden otomatik oluşturulmuş Nakit yan kayıtlarını temizle.
function normalizeYsCashEffects(transactions){
 const list=Array.isArray(transactions)?transactions:[];
 return list.filter(t=>t&&t.ysCompanyCashIncome!==true&&t.ysWalletReleaseIncome!==true&&t.ysTipExpense!==true).map(t=>{
  if(t.type==='ys_wallet'&&t.ysWalletAction==='cash_top_up')t.ysCashImpact=0;
  if(t.type==='ys_wallet'&&t.ysWalletAction==='company_credit'){t.ysCashImpact=0;t.ysCashTransferAuto=false}
  // Historical customer collection rows remain unchanged; only new entries join the YS Nakit ledger.
  return t;
 });
}

if(Array.isArray(data.transactions)){data.transactions=data.transactions.filter(t=>t&&(['income','expense','transfer','debt','ys_wallet'].includes(t.type)));}
data.transactions=normalizeYsCashEffects(data.transactions);
if(!Array.isArray(data.debts)) data.debts=[];
if(!Array.isArray(data.paymentObligations)) data.paymentObligations=[];
if(!Array.isArray(data.recurring)) data.recurring=[];
if(!Array.isArray(data.goals)) data.goals=[];
if(!Array.isArray(data.reminders)) data.reminders=[];
if(!Array.isArray(data.netWorthHistory)) data.netWorthHistory=[];
if(!Array.isArray(data.expectedIncomes)) data.expectedIncomes=[];
if(!Array.isArray(data.creditPlans)) data.creditPlans=[];
if(!Array.isArray(data.notifications)) data.notifications=[];
if(!Array.isArray(data.reconciliationPeriods)) data.reconciliationPeriods=[];
if(!Array.isArray(data.reconciliationDrafts)) data.reconciliationDrafts=[];
if(!data.currentReconciliation||typeof data.currentReconciliation!=='object')data.currentReconciliation=null;
delete data.migration;
data.accounts=(data.accounts||[]).filter(a=>String(a?.name||'').trim().toLowerCase()!=='hesap belirtilmemiş');
try{migrateFutureIncomeTransactions()}catch(error){console.warn('Gelecek tarihli gelir göçü başarısız:',error)}
(data.accounts||[]).forEach(a=>{if(a.openingBalance===undefined)a.openingBalance=0;if(a.balance===undefined)a.balance=0;if(!a.type)a.type=inferAccountType(a.name);});
let ysCashAccount=(data.accounts||[]).find(a=>String(a.name||'').trim().toLocaleLowerCase('tr-TR')==='ys nakit');
if((data.accounts||[]).some(isYsCourierAccount)&&!ysCashAccount){
 const nextId=Math.max(0,...(data.accounts||[]).map(a=>Number(a.id)||0))+1;
 ysCashAccount={id:nextId,name:'YS Nakit',type:'cash',openingBalance:0,balance:0,showInNetBalance:true,systemManaged:true};
 data.accounts.push(ysCashAccount);
}
if(ysCashAccount&&!ysCashAccount.ysCashLedgerStartAt){
 ysCashAccount.ysCashLedgerStartAt=new Date().toISOString();
 ysCashAccount.ysCashLedgerResetVersion=1;
 ysCashAccount.openingBalance=0;ysCashAccount.balance=0;
 delete ysCashAccount.cashBalanceReconciledAt;delete ysCashAccount.cashBalanceReconciledValue;
}
pruneDeletedDebtOrigins();
(data.debts||[]).forEach(d=>{if(d&&d.dueDate)syncDebtReminder(d)});
save();
const currentMonth=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')};
try{processRecurring()}catch(e){console.warn('İlk düzenli ödeme kontrolü başarısız:',e)}
startRecurringMaintenance();
try{processGoalContributions()}catch(e){console.warn('Otomatik hedef katkısı işlenemedi:',e)}
let dashboardMonth=currentMonth();
let page=(window.location&&window.location.pathname.replace(/^\/+|\/+$/g,'')==='mutabakat'?'mutabakat':'home'),addOriginPage='home',hide=false,q='',filter='activity',searchOpen=false,analysisMonth=currentMonth(),analysisMode='expense',budgetMonth=currentMonth();
let notificationCenterOrigin={page:'home',scrollY:0};
let notificationHistoryOrigin='notificationCenter';
let reportPeriod='month';
let reportWeekStart=(()=>{const d=new Date();d.setHours(12,0,0,0);d.setDate(d.getDate()-((d.getDay()+6)%7));return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')})();
let reportDrilldown=null;
let netWorthAsOfDate=localDateISO();
let recurringView='all';
let reconciliationPreset='last3',reconciliationCustomFrom='',reconciliationCustomTo='',reconciliationFilter='all',reconciliationMobileTab='system';
let transactionsView='history';
let transactionLimit=30;
let transactionFiltersOpen=false;
let transactionDateFrom='',transactionDateTo='';
let transactionAccountFilter='all',transactionCategoryFilter='all';
let notificationFilter='all';
const analysisPageState={
 get analysisMode(){return analysisMode},set analysisMode(value){analysisMode=value},
 get analysisMonth(){return analysisMonth},set analysisMonth(value){analysisMonth=value},
 get reportDrilldown(){return reportDrilldown},set reportDrilldown(value){reportDrilldown=value},
 get reportPeriod(){return reportPeriod},set reportPeriod(value){reportPeriod=value},
 get reportWeekStart(){return reportWeekStart},set reportWeekStart(value){reportWeekStart=value}
};
let analysisPageRenderer=null,analysisPageLoadPromise=null;
let paymentCalendar=null,paymentCalendarLoadPromise=null;
let pendingTaxPaymentRecordId=null;
function getAuxiliaryPagesApi(){
 return {
  get data(){return data},
  get recurringView(){return recurringView},set recurringView(value){recurringView=value},
  isNativeAndroidBridge,sicon,esc,header,emptyState,reminderNextInfo,money,recurringNextPaymentInfo,getCategoryIcon
 };
}
let auxiliaryPages=null,auxiliaryPagesLoadPromise=null;
const money=n=>{const v=Number(n)||0;const hasFrac=Math.abs(v%1)>1e-9;return new Intl.NumberFormat('tr-TR',{style:'currency',currency:data?.settings?.currency||'TRY',minimumFractionDigits:hasFrac?2:0,maximumFractionDigits:2}).format(v)};
window.__dengeWidgetReady=true;
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const CATEGORY_ICON_DEFAULTS={
'Market':'market','Fatura':'invoice','Ulaşım':'transport','Yemek':'food','Alışveriş':'shopping',
'Eğlence':'game','Sağlık':'health','Diğer':'dots','Kira':'home','Maaş':'wallet','Ek Gelir':'trendUp',
'Yatırım':'chart','Freelance':'edit','Yakıt':'fuel','Eczane':'pharmacy','Kahve':'coffee',
'Bakım':'tool','Yıkama':'carwash','Trafik cezası':'ticket','Kredi':'card','Kredi Kartı Borç Ödeme':'walletCards','Kredi Taksiti':'handCoins','Banka':'bank',
'Çamaşır':'home','Giyim':'shopping','Abonelik':'invoice','Eğitim':'invoice','Hediye':'heart',
'Spor':'heart','Pet':'heart','Teknoloji':'monitor','Seyahat':'transport','Vergi':'invoice',
'Prim':'wallet','Bonus':'trendUp','Kira Geliri':'home','Faiz':'chart','Komisyon':'currency',
'Elektrik':'lightbulb','Su':'droplet','Doğalgaz':'flame','İnternet':'internet','Telefon':'phone',
'Ev Eşyası':'sofa','Mobilya':'sofa','Beyaz Eşya':'laundry','Temizlik':'cleaning','Ev Bakımı':'tool',
'Akaryakıt':'fuel','Otopark':'parking','Araç Bakımı':'wrench','Motor Bakımı':'motorcycle','Toplu Taşıma':'bus',
'Taksi':'car','Uçak':'plane','Tren':'train','Konaklama':'bed','Tatil':'travel',
'Giyim':'shirt','Ayakkabı':'shoppingBag','Çocuk':'baby','Bebek':'baby','Veteriner':'paw','Evcil Hayvan':'paw',
'Diş':'tooth','Hastane':'hospital','Spor':'dumbbell','Kitap':'book','Kırtasiye':'book','Okul':'graduation',
'Ofis':'briefcase','Bilgisayar':'laptop','Elektronik':'monitor','Yazılım':'laptop','Müzik':'music','Sinema':'film',
'Bağış':'donation','Vergi':'tax','Sigorta':'shield','Birikim':'piggyBank','Tasarruf':'piggyBank',
'Nakit':'cash','Maaş':'banknote','Prim':'award','İade':'receipt','Satış':'store',
'Kira Geliri':'housePlus','Danışmanlık':'handCoins','Ek İş':'briefcaseBusiness','Kripto':'bitcoin','Döviz':'currency',
'Temettü':'coins','Yatırım Getirisi':'chartLine','Faiz Geliri':'banknoteUp','Hediye':'gift','Bayram':'gift',
'Maaş':'banknoteUp','Ek Gelir':'handCoins','Yatırım':'chartLine','Freelance':'briefcaseBusiness','Bonus':'award','Komisyon':'badgeLira','Kurye Geliri':'motorcycle','Kurye Ödemesi':'motorcycle','Kurye Ekipmanı':'motorcycle','Bahşiş':'coins','Prim & Bonus':'award','Faiz Geliri':'banknoteUp','Faiz & Temettü':'coins','İade / Geri Ödeme':'receipt','Satış Geliri':'store','Hizmet Geliri':'handshake','Otopark & Geçiş':'parking','Ev & Yaşam':'sofa','Telefon & İnternet':'internet','Vergi & Harç':'tax','Hediye & Bağış':'gift','İş Geliri':'building','Kira':'housePlus','Banka Faizi':'banknoteUp','Temettü Geliri':'coins','İşletme Geliri':'store','Online Satış':'smartphoneNfc','İade Geliri':'receipt',
'Doğum Günü':'cake','Düğün':'gift','Kişisel Bakım':'health','Kuaför':'scissors'
};
const CATEGORY_ICON_KEYS=['home','apartment','bed','sofa','lightbulb','droplet','plug','wifi','phone','shoppingCart','market','shopping','shoppingBag','package','shirt','laundry','food','pizza','coffee','cake','transport','car','motorcycle','bike','bus','train','plane','fuel','parking','carwash','tool','hammer','wrench','briefcase','bank','wallet','card','cash','coins','piggyBank','banknote','receipt','invoice','percent','currency','bitcoin','chart','chartPie','calculator','trendUp','investment','tag','edit','bell','monitor','laptop','printer','book','graduation','baby','health','pharmacy','hospital','tooth','paw','gift','heart','dumbbell','football','music','film','game','ticket','travel','suitcase','map','leaf','tree','sun','umbrella','shield','key','lock','cleaning','water','internet','donation','tax','flame','scissors','handCoins','banknoteUp','chartLine','walletCards','handshake','store','building','smartphoneNfc','housePlus','award','badgeLira','briefcaseBusiness','arrowUpCircle','dots'];
const FALLBACK_ICONS=['tag','home','shopping','food','transport','game','health','wallet','chart','coffee','card','bank','invoice','tool','heart','currency'];
function getCategoryIconKey(name){
  const n=String(name||'').trim();
  if(!n) return 'tag';
  if(data.categoryIcons&&CATEGORY_ICON_KEYS.includes(data.categoryIcons[n])) return data.categoryIcons[n];
  if(CATEGORY_ICON_DEFAULTS[n]&&CATEGORY_ICON_KEYS.includes(CATEGORY_ICON_DEFAULTS[n])) return CATEGORY_ICON_DEFAULTS[n];
  // deterministic fallback from name (not always dots)
  let h=0; for(let i=0;i<n.length;i++) h=(h*31+n.charCodeAt(i))>>>0;
  return FALLBACK_ICONS[h%FALLBACK_ICONS.length];
}
function suggestCategoryIcon(name){
 const raw=String(name||'').trim();
 if(!raw)return null;
 const norm=v=>String(v||'').toLocaleLowerCase('tr').normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').replace(/ı/g,'i').replace(/[^a-z0-9]+/g,' ').trim();
 const n=norm(raw);
 const aliases={
  elektrik:'lightbulb','elektrik faturasi':'lightbulb',su:'droplet','su faturasi':'droplet',dogalgaz:'flame',gaz:'flame',internet:'internet',wifi:'wifi',telefon:'phone','telefon faturasi':'phone',
  kira:'home',konut:'home',ev:'home',apartman:'apartment',market:'market',alisveris:'shopping',gida:'food',yemek:'food',restoran:'food',kahve:'coffee',akaryakit:'fuel',yakit:'fuel',benzin:'fuel',mazot:'fuel',motor:'motorcycle',motosiklet:'motorcycle',ulasim:'transport',taksi:'car',otobus:'bus',ucak:'plane',
  maas:'banknoteUp',prim:'award',bonus:'award','ek gelir':'handCoins',freelance:'briefcaseBusiness',yatirim:'chartLine',temettu:'coins',faiz:'banknoteUp',komisyon:'badgeLira',satis:'store',hediye:'gift',iade:'receipt',kurye:'motorcycle'
 };
 if(aliases[n])return aliases[n];
 const exact=Object.keys(CATEGORY_ICON_DEFAULTS).find(k=>norm(k)===n);
 if(exact)return CATEGORY_ICON_DEFAULTS[exact];
 const partial=Object.keys(aliases).find(k=>k.startsWith(n)||n.startsWith(k));
 if(partial)return aliases[partial];
 const mapped=Object.keys(CATEGORY_ICON_DEFAULTS).find(k=>norm(k).startsWith(n));
 return mapped?CATEGORY_ICON_DEFAULTS[mapped]:null;
}
function getCategoryIcon(name){return sicon(getCategoryIconKey(name))}
function icoIcon(k){return getCategoryIcon(k);} // legacy helper
function save(options={}){invalidateTransactionSortCache();try{migrateFutureIncomeTransactions()}catch(e){console.warn('Gelecek tarihli gelir göçü başarısız:',e)}if(options.skipNetWorthSnapshot!==true&&typeof recordNetWorthSnapshot==='function')recordNetWorthSnapshot();try{refreshSmartNotifications({persist:false})}catch(e){console.warn('Bildirim merkezi güncellenemedi:',e)}localStorage.setItem(KEY,JSON.stringify(data));try{if(window.DengeCloud&&typeof window.DengeCloud.localSave==='function')window.DengeCloud.localSave(data)}catch(e){console.warn('Denge Cloud kuyruğu güncellenemedi:',e)}try{syncNativeFinanceSchedule();checkBudgetThresholdAlerts();checkExpectedIncomeAlerts();syncNativeHomeWidget()}catch(e){console.warn('Denge Android widget güncellenemedi:',e)}}
function cloneDengeData(value){return JSON.parse(JSON.stringify(value==null?{}:value))}
window.__dengeCloudBridge={
 getData:()=>data,
 defaultData:()=>cloneDengeData(initial),
 recoverPendingSnapshot:(current,pending)=>recoverPendingSnapshot(current,pending),
 setData:(incoming,options)=>{
  const opts=options||{},currentSettings=data&&data.settings?data.settings:{};
  const next=cloneDengeData(incoming||{});
  next.settings=Object.assign({theme:'Açık',notifications:true,quickActionNotification:true,currency:'TRY',security:false,pin:'',profileName:'',profilePhoto:'',language:'tr',recurringReminders:true,recurringPendingDays:1,recurringReminderDays:1,recurringReminderTime:'09:00',debtDueReminders:true,debtReminderDays:3,noSpendReminder:false,noSpendReminderTime:'20:00',budgetAlert80:true,budgetAlert100:true,expectedPaymentReminders:true,goalContributionReminders:true,syncErrorReminders:true},next.settings||{});
  if(opts.preserveDeviceSettings!==false){next.settings.security=!!currentSettings.security;next.settings.pin=currentSettings.pin||'';next.settings.profilePhoto=next.settings.profilePhoto||currentSettings.profilePhoto||'';next.settings.quickActionNotification=currentSettings.quickActionNotification!==false;}
  else if(opts.deviceSettings){next.settings.security=!!opts.deviceSettings.security;next.settings.pin=opts.deviceSettings.pin||'';next.settings.profilePhoto=next.settings.profilePhoto||opts.deviceSettings.profilePhoto||'';next.settings.quickActionNotification=opts.deviceSettings.quickActionNotification!==false;}
  next.transactions=Array.isArray(next.transactions)?next.transactions:[];
  next.expectedIncomes=Array.isArray(next.expectedIncomes)?next.expectedIncomes:cloneDengeData(data&&Array.isArray(data.expectedIncomes)?data.expectedIncomes:[]);
  next.creditPlans=Array.isArray(next.creditPlans)?next.creditPlans:[];
  next.paymentObligations=Array.isArray(next.paymentObligations)?next.paymentObligations:[];
  next.debts=Array.isArray(next.debts)?next.debts:[];
  next.goals=Array.isArray(next.goals)?next.goals:[];
  next.recurring=Array.isArray(next.recurring)?next.recurring:[];
  next.reminders=Array.isArray(next.reminders)?next.reminders:[];
  next.netWorthHistory=Array.isArray(next.netWorthHistory)?next.netWorthHistory:[];
  next.notifications=opts.authoritativeRestore===true?(Array.isArray(next.notifications)?next.notifications:[]):mergeNotificationHistory(next.notifications,data&&data.notifications);
  next.reconciliationPeriods=Array.isArray(next.reconciliationPeriods)?next.reconciliationPeriods:(Array.isArray(data&&data.reconciliationPeriods)?cloneDengeData(data.reconciliationPeriods):[]);
  next.reconciliationDrafts=Array.isArray(next.reconciliationDrafts)?next.reconciliationDrafts:(Array.isArray(data&&data.reconciliationDrafts)?cloneDengeData(data.reconciliationDrafts):[]);
  if(!Object.prototype.hasOwnProperty.call(next,'currentReconciliation'))next.currentReconciliation=data&&data.currentReconciliation?cloneDengeData(data.currentReconciliation):null;
  else next.currentReconciliation=next.currentReconciliation&&typeof next.currentReconciliation==='object'?next.currentReconciliation:null;
  
  next.accounts=Array.isArray(next.accounts)?next.accounts:cloneDengeData(initial.accounts);
  next.categories=next.categories||cloneDengeData(initial.categories);
  next.budgets=next.budgets||{};
  next.categoryIcons=next.categoryIcons||{};
  next.widgetNote=String(next.widgetNote||'').slice(0,100);
  next.transactions=normalizeYsCashEffects(next.transactions);
  data=next;
  try{migrateFutureIncomeTransactions()}catch(error){console.warn('Gelecek tarihli gelirler beklenen gelire taşınamadı:',error)}
  try{pruneDeletedDebtOrigins()}catch(error){console.warn('Silinen borç kayıtları temizlenemedi:',error)}
  try{processRecurring()}catch(error){console.warn('Bulut verisi sonrası düzenli ödemeler hazırlanamadı:',error)}
  localStorage.setItem(KEY,JSON.stringify(data));
  if(typeof render==='function')render();
  try{syncNativeFinanceSchedule();checkBudgetThresholdAlerts();checkExpectedIncomeAlerts();syncNativeHomeWidget()}catch(e){}
 }
};
/* PIN security helpers — SHA-256 hash, never store plain PIN */
const PIN_SALT='denge-pin-v1';
async function hashPin(pin){
  const enc=new TextEncoder();
  const buf=await crypto.subtle.digest('SHA-256',enc.encode(PIN_SALT+':'+String(pin||'')));
  return Array.from(new Uint8Array(buf)).map(b=>b.toString(16).padStart(2,'0')).join('');
}
function isPlainPin(v){return typeof v==='string'&&/^\d{4}$/.test(v)}
async function verifyPin(input){
  const stored=data.settings.pin||'';
  if(!stored) return false;
  if(isPlainPin(stored)){
    // migrate legacy plain PIN on successful match
    if(input===stored){data.settings.pin=await hashPin(input);save();return true}
    return false;
  }
  const h=await hashPin(input);
  return h===stored;
}
function emptyState(icon,title,desc,ctaLabel,ctaAttr){
  return '<div class="empty-state"><div class="empty-ico">'+sicon(icon||'wallet')+'</div><h3>'+esc(title)+'</h3><p>'+esc(desc)+'</p>'
    +(ctaLabel?'<button type="button" class="empty-cta" '+ctaAttr+'>'+esc(ctaLabel)+'</button>':'')+'</div>';
}
function normalizeRecurringDay(value,fallback=1){
 const parsed=Number.parseInt(value,10);
 return Number.isInteger(parsed)?Math.min(31,Math.max(1,parsed)):fallback;
}
function recurringDateForMonth(year,monthIndex,day){
 const maxDay=new Date(year,monthIndex+1,0).getDate();
 return new Date(year,monthIndex,Math.min(maxDay,normalizeRecurringDay(day,1)));
}
function optionalRecurringDayValue(value){
 if(value===null||value===undefined||String(value).trim()==='')return null;
 const parsed=Number(value);
 return Number.isInteger(parsed)&&parsed>=1&&parsed<=31?parsed:NaN;
}
function createExpectedIncomeRecord(values){
 data.expectedIncomes=Array.isArray(data.expectedIncomes)?data.expectedIncomes:[];
 const input=values||{},id=input.id||('expected-income-'+Date.now()+'-'+Math.random().toString(36).slice(2,8));
 const existing=data.expectedIncomes.find(x=>x&&String(x.id)===String(id));
 if(existing){Object.assign(existing,input,{id:existing.id});return existing}
 const record=Object.assign({id,status:'pending',createdAt:new Date().toISOString()},input,{id});
 record.amount=Math.round(Math.abs(Number(record.amount)||0)*100)/100;
 record.status=record.status||'pending';
 data.expectedIncomes.push(record);
 return record;
}
function migrateFutureIncomeTransactions(){
 data.expectedIncomes=Array.isArray(data.expectedIncomes)?data.expectedIncomes:[];
 data.transactions=Array.isArray(data.transactions)?data.transactions:[];
 const today=localDateISO(),remaining=[];
 let changed=false;
 data.transactions.forEach(t=>{
  const date=String(t&&t.date||'').slice(0,10);
  if(t&&t.type==='income'&&/^\d{4}-\d{2}-\d{2}$/.test(date)&&date>today){
   const sourceId=String(t.id==null?'':t.id),linked=t.expectedIncomeId!=null?data.expectedIncomes.find(x=>String(x.id)===String(t.expectedIncomeId)):null,existing=linked||data.expectedIncomes.find(x=>x&&((sourceId&&String(x.sourceTransactionId||'')===sourceId)||String(x.id||'')==='expected-migrated-'+encodeURIComponent(sourceId)));
   if(existing){
    Object.assign(existing,{name:String(t.name||t.category||'Beklenen gelir'),amount:Math.round(Math.abs(Number(t.amount)||0)*100)/100,category:String(t.category||'Diğer'),account:String(t.account||''),date,updatedAt:new Date().toISOString()});
    if(linked){
     existing.status='pending';
     delete existing.realizedTransactionId;delete existing.receivedAmount;delete existing.receivedDate;delete existing.receivedAt;
    }
   }else{
    const migrated=createExpectedIncomeRecord({
     id:'expected-migrated-'+encodeURIComponent(sourceId||('legacy-'+Date.now())),
     sourceTransactionId:sourceId||undefined,
     name:String(t.name||t.category||'Beklenen gelir'),
     amount:Math.abs(Number(t.amount)||0),
     category:String(t.category||'Diğer'),
     account:String(t.account||''),
     date,
     status:'pending',
     source:'future-transaction-migration',
     originalTransactionDate:date,
     recurringId:t.recurringId==null?undefined:t.recurringId,
     recurringMonth:date.slice(0,7)
    });
    if(migrated.recurringId!=null){
     const recurring=(data.recurring||[]).find(r=>String(r.id)===String(migrated.recurringId));
     if(recurring){recurring.expectedMonths=Array.isArray(recurring.expectedMonths)?recurring.expectedMonths:[];if(!recurring.expectedMonths.includes(migrated.recurringMonth))recurring.expectedMonths.push(migrated.recurringMonth)}
    }
   }
   changed=true;
   return;
  }
  remaining.push(t);
 });
 if(changed)data.transactions=remaining;
 return changed;
}
function processRecurring(){
 data.recurring=Array.isArray(data.recurring)?data.recurring:[];
 data.expectedIncomes=Array.isArray(data.expectedIncomes)?data.expectedIncomes:[];
 data.transactions=Array.isArray(data.transactions)?data.transactions:[];
 if(!data.recurring.length)return;
 const now=new Date(),today=localDateISO(),currentYear=now.getFullYear(),currentMonthIndex=now.getMonth();
 let changed=false;
 const addMonthMarker=(record,key,field)=>{
  record[field]=Array.isArray(record[field])?record[field]:[];
  if(!record[field].includes(key)){record[field].push(key);changed=true}
 };
 const applyPendingPlan=(existing,record,key,dueDate)=>{
  const merged=mergePendingRecurringRecord(existing,record,key,dueDate);
  if(!merged)return false;
  if(JSON.stringify(existing)!==JSON.stringify(merged)){Object.assign(existing,merged);changed=true}
  return true;
 };
 data.recurring.forEach(record=>{
  if(!record||record.active===false||record.id==null)return;
  const linkedAccount=(data.accounts||[]).find(account=>String(account.name)===String(record.account));
  if(isAccountClosed(linkedAccount))return;
  if(!Array.isArray(record.generatedMonths)){record.generatedMonths=[];changed=true}
  if(!Array.isArray(record.expectedMonths)){record.expectedMonths=[];changed=true}
  if(!record.createdAt){record.createdAt=now.toISOString();changed=true}
  [0,1].forEach(offset=>{
   const monthDate=new Date(currentYear,currentMonthIndex+offset,1,12);
   const monthKey=recurringMonthKey(monthDate);
   const dueDate=buildRecurringDueDate(monthDate.getFullYear(),monthDate.getMonth(),record.dayOfMonth);
   const dueIso=localDateISO(dueDate);
   const createdAt=new Date(record.createdAt);
   const createdDay=Number.isNaN(createdAt.getTime())?null:localDateISO(createdAt);
   if(createdDay&&createdDay>dueIso)return;

   const relatedExpected=data.expectedIncomes.find(item=>item&&String(item.recurringId)===String(record.id)&&String(item.recurringMonth||String(item.date||'').slice(0,7))===monthKey);
   const existingTransaction=data.transactions.find(tx=>String(tx.recurringId)===String(record.id)&&String(tx.date||'').slice(0,7)===monthKey);

   if(existingTransaction){
    if(relatedExpected&&relatedExpected.status==='pending'){
     relatedExpected.status=record.type==='expense'?'paid':'received';
     relatedExpected.realizedTransactionId=existingTransaction.id;
     relatedExpected.updatedAt=now.toISOString();
     if(record.type==='expense')relatedExpected.paidAt=now.toISOString();else relatedExpected.receivedAt=now.toISOString();
     changed=true;
    }
    addMonthMarker(record,monthKey,'generatedMonths');
    if(record.type!=='expense')addMonthMarker(record,monthKey,'expectedMonths');
    return;
   }

   if(relatedExpected){
    if(relatedExpected.status==='pending'){
     applyPendingPlan(relatedExpected,record,monthKey,dueDate);
    }else if(isRecurringOccurrenceCompleted(relatedExpected)){
     addMonthMarker(record,monthKey,record.type==='expense'?'generatedMonths':'expectedMonths');
    }
    return;
   }

   if(record.type==='income'){
    if(record.generatedMonths.includes(monthKey))return;
    // Recover a missing expected row even when a stale expectedMonths marker
    // survived an earlier cloud merge. Deterministic IDs keep this idempotent.
    createExpectedIncomeRecord(buildRecurringExpectedRecord(record,monthKey,dueDate));
    addMonthMarker(record,monthKey,'expectedMonths');
    changed=true;
    return;
   }

   // A paid/cancelled occurrence is terminal for the month. Existing pending
   // rows are checked above first so edits can update them without duplicates.
   if(record.generatedMonths.includes(monthKey))return;
   const deleted=data._denge_deleted&&data._denge_deleted.transactions;
   const legacyId='recurring-'+encodeURIComponent(String(record.id))+'-'+monthKey;
   if(deleted&&Object.prototype.hasOwnProperty.call(deleted,String(legacyId))){
    addMonthMarker(record,monthKey,'generatedMonths');return;
   }
   const leadDays=[1,3].includes(Number(data.settings&&data.settings.recurringPendingDays))?Number(data.settings.recurringPendingDays):1;
   if(!shouldQueueRecurringExpense({record,dueDate,today,leadDays}))return;
   createExpectedIncomeRecord(buildRecurringExpectedRecord(record,monthKey,dueDate));
   changed=true;
  });
 });
 if(changed)save();
}
function startRecurringMaintenance(){
 if(window.__dengeRecurringMaintenanceStarted)return;
 window.__dengeRecurringMaintenanceStarted=true;
 const check=()=>{
  if(document.visibilityState==='hidden')return;
  try{processRecurring()}catch(error){console.warn('Düzenli ödeme takvimi kontrol edilemedi:',error)}
 };
 window.setInterval(check,60*1000);
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')check()});
 window.addEventListener('focus',check);
 window.addEventListener('pageshow',check);
}

function inferAccountType(name){
 const n=String(name||'').trim().toLocaleLowerCase('tr-TR');
 if(n.includes('kredi kart'))return 'credit';
 if(n.includes('kripto')||n.includes('bitcoin')||n.includes('btc'))return 'crypto';
 if(n.includes('yatırım')||n.includes('hisse')||n.includes('fon')||n.includes('altın'))return 'investment';
 if(n.includes('birikim')||n.includes('tasarruf')||n.includes('vadeli'))return 'saving';
 if(n.includes('banka')||n.includes('iban'))return 'bank';
 return 'cash';
}
function accountTypeOf(account){const type=String(account&&account.type||'');return ['cash','bank','credit','saving','investment','crypto','prepaid'].includes(type)?type:inferAccountType(account&&account.name)}
function accountTypeLabel(type){return ({cash:'Nakit',bank:'Banka',credit:'Kredi kartı',saving:'Birikim',investment:'Yatırım',crypto:'Kripto',prepaid:'Ön ödemeli kart'})[type]||'Nakit'}
function isYsCourierAccount(account){const name=String(account&&account.name||'').toLocaleLowerCase('tr-TR');return name.includes('ys cüzdan')||name.includes('ys cuzdan')||name.includes('yemeksepeti');}
function isAccountClosed(account){return isAccountClosedCore(account)}
function selectableAccounts(){return (data.accounts||[]).filter(account=>isRealAccount(account&&account.name)&&canUseAccountForNewTransactionsCore(account))}
function isAccountShownInNetBalance(account){return !!account&&account.showInNetBalance!==false;}
function setAccountNetBalanceVisibility(accountName,visible){const account=(data.accounts||[]).find(a=>String(a.name)===String(accountName));if(!account)return false;account.showInNetBalance=!!visible;save();return true;}
function accountTypeDescription(type){return ({cash:'Elde bulunan fiziksel nakdi takip eder. Nakit gelirleri artırır; harcamalar ve bankaya yatırılan tutarlar bakiyeyi azaltır.',bank:'Banka hesabındaki gerçek bakiyeyi takip eder. Para yatırma ve çekme işlemlerini transfer olarak kaydet.',credit:'Kart limitini, yapılan harcamaları ve kalan borcu takip eder. Kart borcu ödemesini ikinci kez gider yazma.',saving:'Birikim ve vadeli hesaplarında ayırdığın parayı takip eder. Kendi hesapların arasındaki hareketleri transfer olarak kaydet.',investment:'Yatırım hesabındaki nakit ve varlık hareketlerini takip eder. Alım-satım ve değer değişimlerini birbirinden ayrı tut.',crypto:'Kripto varlıklarını ve bu hesapta izlediğin bakiyeyi takip et. Alım-satım hareketlerini uygun işlem türüyle kaydet.',prepaid:'Önceden yüklenen kart bakiyesini takip eder. Yükleme transferdir; karttan yapılan gerçek alışveriş giderdir.'})[type]||'Bu hesabın bakiyesini ve hareketlerini takip et.';}
function accountGuidance(account){const name=String(account&&account.name||'').trim().toLocaleLowerCase('tr-TR');if(name==='ys nakit')return 'Müşteri tahsilatında alınan fiziksel nakit, işlem kaydedildiğinde bu hesaba geçer. YS Cüzdanından düşülen tutar ayrı izlenir. Eski dönem hareketleri YS Nakit geçmişini sıfırladığında yeni bakiyeye taşınmaz.';if(isYsCourierAccount(account))return 'Müşteriden alınan fiziksel nakit her tahsilat kaydında YS Nakit’e geçer. YS Cüzdanı uygulamada düşülen tutar kadar azalır. Firma tarafından haftalık yansıtılan tutarlar Mahsuplaşma olarak kaydedilir. Pozitif bahşiş yalnızca Bahşiş Kutusu üzerinden Ana Nakit’e aktarılır.';return accountTypeDescription(accountTypeOf(account));}

function accountBalanceSummary(){
 const balances=computedAccountBalances();let assets=0,liabilities=0,creditCardDebt=0;
 (data.accounts||[]).filter(a=>isRealAccount(a.name)).forEach(a=>{
  const value=Number(balances[a.name]||0),type=accountTypeOf(a);
  if(isYsCourierAccount(a)&&!isAccountShownInNetBalance(a))return;
  if(type==='credit'){
   const limit=Math.max(0,Number(a.creditLimit)||0);
   const debt=creditDebtCore(value,limit);
   creditCardDebt+=debt;liabilities+=debt;return;
  }
  if(value>=0)assets+=value;else liabilities+=Math.abs(value);
 });
 // Kişisel borç/alacak defteri Net Varlık'a dahil edilir: alacaklar varlık, borçlar yükümlülük.
 const personalReceivables=(data.debts||[]).filter(d=>d&&d.status!=='closed'&&debtDirectionOf(d)==='receivable').reduce((s,d)=>s+debtOutstanding(d),0);
 const personalPayables=(data.debts||[]).filter(d=>d&&d.status!=='closed'&&debtDirectionOf(d)==='payable').reduce((s,d)=>s+debtOutstanding(d),0);
 assets+=Math.max(0,personalReceivables);
 liabilities+=Math.max(0,personalPayables);
 // Kredi ve yapılandırma planı anaparaları Net Varlık'tan ayrıca düşülmez.
 // Gerçekleşen taksit ödemeleri zaten hesap hareketlerine yansır; yeniden düşmek çift sayım oluşturur.
 const loanLiability=0;
 // Net Varlık: işlem geçmişinden hesaplanan varlıklar + kişisel alacaklar − gerçek kart/eksi hesap borçları − kişisel borçlar.
 const totals=accountSummaryTotalsCore(assets,liabilities,loanLiability);
 const cutoff=localDateISO();
 const activeLoans=creditPlans().filter(p=>p&&creditLoan(p)&&p.status==='active'&&String(p.createdAt||'').slice(0,10)<=cutoff);
 const loanPrincipalLiability=creditRound(activeLoans.filter(p=>p.kind==='loan'&&!creditPlanIsCardRestructure(p)).reduce((sum,p)=>sum+creditLoanPrincipalAsOf(p,cutoff),0));
 const restructuringLiability=creditRound(activeLoans.filter(p=>p.kind==='restructure'||creditPlanIsCardRestructure(p)).reduce((sum,p)=>sum+creditLoanPrincipalAsOf(p,cutoff),0));
 const cardScheduleFuture=creditRound(creditPlans().filter(p=>p&&p.status==='active'&&!creditLoan(p)).reduce((sum,p)=>sum+creditFuture(p),0));
 const ysAccounts=(data.accounts||[]).filter(a=>isRealAccount(a.name)&&isYsCourierAccount(a));
 const ysWalletBalance=creditRound(ysAccounts.reduce((sum,a)=>sum+Number(balances[a.name]||0),0));
 const ysWalletIncluded=ysAccounts.some(a=>isAccountShownInNetBalance(a));
 const ysWalletLiability=ysWalletIncluded?creditRound(ysAccounts.reduce((sum,a)=>sum+Math.max(0,-Number(balances[a.name]||0)),0)):0;
 const otherAccountLiabilities=creditRound((data.accounts||[]).filter(a=>isRealAccount(a.name)&&accountTypeOf(a)!=='credit'&&!isYsCourierAccount(a)).reduce((sum,a)=>sum+Math.max(0,-Number(balances[a.name]||0)),0));
 return {...totals,creditCardDebt,otherLiabilities:Math.max(0,totals.liabilities-creditCardDebt),personalReceivables:creditRound(personalReceivables),personalPayables:creditRound(personalPayables),loanPrincipalLiability,restructuringLiability,cardScheduleFuture,ysWalletBalance,ysWalletIncluded,ysWalletLiability,otherAccountLiabilities,balances};
}
function budgetMetricsForMonth(ym){
 const tx=(data.transactions||[]).filter(t=>String(t.date||'').slice(0,7)===ym&&t.type!=='transfer'&&t.type!=='debt');
 const income=tx.filter(t=>t.type==='income'&&!t.isRefund&&Number(t.amount||0)>0).reduce((s,t)=>s+Number(t.amount||0),0);
 const expenseGross=-tx.filter(t=>t.type==='expense'&&Number(t.amount||0)<0).reduce((s,t)=>s+Number(t.amount||0),0);
 const refundTotal=tx.filter(t=>t.type==='refund'&&Number(t.amount||0)>0).reduce((s,t)=>s+Number(t.amount||0),0);
 const expense=Math.max(0,expenseGross-refundTotal);
 const byCategory={};tx.filter(t=>t.type==='expense'&&Number(t.amount||0)<0).forEach(t=>{const k=String(t.category||'Diğer');byCategory[k]=(byCategory[k]||0)+Math.abs(Number(t.amount)||0)});
 tx.filter(t=>t.type==='refund'&&Number(t.amount||0)>0).forEach(t=>{const k=String(t.category||'Diğer');byCategory[k]=Math.max(0,(byCategory[k]||0)-Number(t.amount||0))});
 const entries=Object.entries(data.budgets||{}).filter(([,v])=>Number(v)>0);
 const budgetRemaining=entries.reduce((s,[k,v])=>s+(Number(v||0)-Number(byCategory[k]||0)),0);
 const cashflowRemaining=income-expense;
 const available=entries.length?Math.max(0,Math.min(cashflowRemaining,budgetRemaining)):Math.max(0,cashflowRemaining);
 const now=new Date(),isCurrent=ym===now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0');
 const daysLeft=isCurrent?new Date(now.getFullYear(),now.getMonth()+1,0).getDate()-now.getDate()+1:new Date(Number(ym.slice(0,4)),Number(ym.slice(5,7)),0).getDate();
 return {income,expense,byCategory,budgetRemaining,cashflowRemaining,available,daysLeft,dailyAvailable:daysLeft>0?available/daysLeft:0};
}
function debtPrincipalRemaining(debt){return debtPrincipalRemainingCore(debt);}
function debtAccruedInterest(debt,now=new Date()){return debtAccruedInterestCore(debt,now);}
function debtOutstanding(debt,now=new Date()){return debtOutstandingCore(debt,now);}
function syncDebtReminder(debt){
 if(!debt||debt.id==null)return;
 data.reminders=Array.isArray(data.reminders)?data.reminders:[];
 const id='debt-due-'+String(debt.id);
 let reminder=data.reminders.find(r=>String(r.id)===id);
 if(!debt.dueDate){
  if(reminder)data.reminders=data.reminders.filter(r=>String(r.id)!==id);
  return;
 }
 if(!reminder){reminder={id,source:'debt',sourceId:String(debt.id)};data.reminders.push(reminder)}
 reminder.title=(debt.direction==='payable'?'Borç ödeme vadesi: ':'Alacak tahsilat vadesi: ')+String(debt.person||'Kişi');
 reminder.date=String(debt.dueDate);reminder.amount=debtOutstanding(debt);
 reminder.daysBefore=Math.max(0,Number(debt.reminderDays??3));reminder.time=String(debt.reminderTime||'09:00');
 reminder.repeatMonthly=false;reminder.active=data.settings.debtDueReminders!==false&&debt.status!=='closed'&&reminder.amount>0;
 reminder.note='Denge borç/alacak vade hatırlatması';
}
function isDebtPaymentTransaction(tx){
 if(!tx||tx.type!=='debt')return false;
 if(tx.debtPaymentId||tx.debtAction==='payment')return true;
 return ['Tahsilat','Ödeme','Borç tahsilatı','Borç geri ödemesi'].includes(String(tx.debtTypeLabel||tx.name||''));
}
function recalculateDebtLedger(debt){
 if(!debt)return {ok:false,reason:'missing'};
 const principalBase=Math.max(0,Number(debt.principalAmount!==undefined?debt.principalAmount:debt.amount)||0);
 const rate=Math.max(0,Number(debt.interestRateMonthly)||0);
 let principal=principalBase,interest=0,last=new Date(debt.createdAt||localDateISO()+'T12:00:00');
 if(Number.isNaN(last.getTime()))last=new Date(localDateISO()+'T12:00:00');
 const payments=(Array.isArray(debt.payments)?debt.payments:[]).slice().sort((a,b)=>String(a.date||'').localeCompare(String(b.date||'')));
 for(const payment of payments){
  const when=new Date(String(payment.date||localDateISO()).slice(0,10)+'T12:00:00');
  if(Number.isNaN(when.getTime()))return {ok:false,reason:'invalid-date'};
  if(when<last)when.setTime(last.getTime());
  const elapsed=Math.max(0,(when.getTime()-last.getTime())/(86400000*30.4375));
  interest=Math.max(0,interest+principal*rate/100*elapsed);
  const amount=Math.max(0,Number(payment.amount)||0);
  if(amount>principal+interest+0.01)return {ok:false,reason:'overpayment',payment,available:principal+interest};
  const interestPaid=Math.min(amount,interest);
  const principalPaid=Math.min(principal,Math.max(0,amount-interestPaid));
  payment.interestPaid=Math.round(interestPaid*100)/100;
  payment.principalPaid=Math.round(principalPaid*100)/100;
  interest=Math.max(0,Math.round((interest-interestPaid)*100)/100);
  principal=Math.max(0,Math.round((principal-principalPaid)*100)/100);
  last=when;
 }
 debt.principalAmount=principalBase;
 debt.principalRemaining=Math.round(principal*100)/100;
 debt.interestBalance=Math.round(interest*100)/100;
 debt.interestLastCalculatedAt=last.toISOString();
 debt.remaining=Math.round((debt.principalRemaining+debt.interestBalance)*100)/100;
 debt.status=debt.remaining<=0.01?'closed':'open';
 return {ok:true};
}
function markTransactionDeleted(id){
 if(id==null)return;
 data._denge_deleted=data._denge_deleted&&typeof data._denge_deleted==='object'?data._denge_deleted:{};
 data._denge_deleted.transactions=data._denge_deleted.transactions&&typeof data._denge_deleted.transactions==='object'?data._denge_deleted.transactions:{};
 data._denge_deleted.transactions[String(id)]=new Date().toISOString();
}
function debtOriginIds(debt){
 const ids=[];
 if(debt&&debt.openingTransactionId!=null)ids.push(String(debt.openingTransactionId));
 if(debt&&debt.id!=null){
  ids.push('tx-'+String(debt.id));
  ids.push(String(debt.id).replace(/^debt-/,''));
 }
 return [...new Set(ids)];
}
function findDebtOriginTransaction(debt){
 if(!debt)return null;
 const transactions=data.transactions||[];
 if(debt.openingTransactionId){
  const exact=transactions.find(t=>String(t.id)===String(debt.openingTransactionId));
  if(exact)return exact;
 }
 const linked=transactions.find(t=>String(t.debtId||'')===String(debt.id)&&!isDebtPaymentTransaction(t));
 if(linked)return linked;
 const expected=debtDirectionOf(debt)==='payable'?'Borç Alındı':'Borç Verildi';
 const amount=Math.abs(Number(debt.principalAmount!==undefined?debt.principalAmount:debt.amount)||0);
 const created=String(debt.createdAt||'').slice(0,10);
 const matches=transactions.filter(t=>{
  if(t.type!=='debt'||isDebtPaymentTransaction(t)||t.debtId)return false;
  if(String(t.person||'').trim().toLocaleLowerCase('tr-TR')!==String(debt.person||'').trim().toLocaleLowerCase('tr-TR'))return false;
  const label=String(t.debtTypeLabel||t.name||'').toLocaleLowerCase('tr-TR');
  const directionMatch=debtDirectionOf(debt)==='payable'?(label.includes('alındı')||label.includes('aldım')):(label.includes('verildi')||label.includes('verdim'));
  if(!directionMatch||Math.abs(Number(t.amount)||0)!==amount)return false;
  return !created||String(t.date||'').slice(0,10)===created;
 });
 return matches.length===1?matches[0]:null;
}
function findDebtForTransaction(tx){
 if(!tx||tx.type!=='debt')return null;
 if(tx.debtId){
  const direct=(data.debts||[]).find(d=>String(d.id)===String(tx.debtId));
  if(direct)return direct;
 }
 const byOrigin=(data.debts||[]).find(d=>{const origin=findDebtOriginTransaction(d);return origin&&String(origin.id)===String(tx.id)});
 if(byOrigin)return byOrigin;
 if(isDebtPaymentTransaction(tx)){
  const personMatches=(data.debts||[]).filter(d=>String(d.person||'').trim().toLocaleLowerCase('tr-TR')===String(tx.person||'').trim().toLocaleLowerCase('tr-TR'));
  const exact=personMatches.filter(d=>(d.payments||[]).some(p=>String(p.date||'')===String(tx.date||'')&&Math.abs(Number(p.amount)||0)===Math.abs(Number(tx.amount)||0)));
  if(exact.length===1)return exact[0];
  const direction=tx.debtDirection||((String(tx.debtTypeLabel||'').toLocaleLowerCase('tr-TR').includes('tahsilat'))?'receivable':'payable');
  const byDirection=personMatches.filter(d=>debtDirectionOf(d)===direction);
  return byDirection.length===1?byDirection[0]:null;
 }
 return null;
}
function pruneDeletedDebtOrigins(){
 const deleted=data._denge_deleted&&data._denge_deleted.transactions||{};
 if(!Array.isArray(data.debts))return;
 data.debts=data.debts.filter(debt=>{
  if(!debt)return false;
  const debtId=String(debt.id),candidates=debtOriginIds(debt);
  const deletedOrigin=candidates.some(id=>Object.prototype.hasOwnProperty.call(deleted,id));
  if(deletedOrigin){
   data.transactions=(data.transactions||[]).filter(tx=>String(tx.debtId||'')!==debtId&&!candidates.includes(String(tx.id)));
   data.reminders=(data.reminders||[]).filter(reminder=>String(reminder.id)!=='debt-due-'+debtId);
   return false;
  }
  const origin=findDebtOriginTransaction(debt);
  if(origin){debt.openingTransactionId=String(origin.id);origin.debtId=debtId;origin.openingTransactionId=String(origin.id);return true}
  return true;
 });
}
function processGoalContributions(){
 data.goals=Array.isArray(data.goals)?data.goals:[];
 const today=localDateISO(),ym=today.slice(0,7),day=Number(today.slice(8,10));let changed=false;
 data.goals.forEach(goal=>{
  const amount=Math.max(0,Number(goal.autoContributionAmount)||0);
  if(!amount||goal.autoContributionActive===false)return;
  if(!Array.isArray(goal.generatedMonths)){goal.generatedMonths=[];changed=true}
  if(goal.generatedMonths.includes(ym))return;
  const dueDay=Math.min(28,Math.max(1,Number(goal.autoContributionDay||1))),createdDay=String(goal.createdAt||today).slice(0,10);
  const dueDate=ym+'-'+String(dueDay).padStart(2,'0');
  if(createdDay>dueDate){goal.generatedMonths.push(ym);changed=true;return}
  if(day<dueDay)return;
  const target=Math.max(0,Number(goal.targetAmount||goal.target)||0),saved=Math.max(0,Number(goal.savedAmount??goal.saved??0));
  const contribution=Math.min(amount,Math.max(0,target-saved));
  if(contribution>0){
   goal.savedAmount=Math.round((saved+contribution)*100)/100;
   goal.contributions=Array.isArray(goal.contributions)?goal.contributions:[];
   goal.contributions.push({id:'goal-auto-'+goal.id+'-'+ym,amount:contribution,date:today,automatic:true});
  }
  goal.generatedMonths.push(ym);changed=true;
 });
 if(changed)save();
}

function isRealAccount(name){return String(name||'').trim()!==''&&String(name||'').trim().toLowerCase()!=='hesap belirtilmemiş'}
function parseMoneyInput(value){
 const raw=String(value??'').trim().replace(/\s+/g,'').replace(/₺/g,'');
 if(!raw)return NaN;
 const normalized=raw.includes(',')?raw.replace(/\./g,'').replace(',','.'):raw;
 const amount=Number(normalized);
 return Number.isFinite(amount)?amount:NaN;
}
function transferAmountOf(transaction){return transferAmountOfCore(transaction);}
function transferAccountsOf(transaction){return transferAccountsOfCore(transaction);}
function normalizeTransfer(transaction){return normalizeTransferCore(transaction);}
function validateTransferIntegrity(transaction){
 const names=new Set((data.accounts||[]).filter(a=>isRealAccount(a&&a.name)).map(a=>String(a.name)));
 return validateTransferIntegrityCore(transaction,names);
}
function accountReferenceIssues(){
 const accounts=new Set((data.accounts||[]).filter(a=>isRealAccount(a&&a.name)).map(a=>String(a.name)));
 return (data.transactions||[]).filter(Boolean).reduce((issues,t)=>{
  const type=t.type||((t.sourceType||'').toLowerCase()==='transfer'?'transfer':'');
  if(type==='transfer'){
   const refs=transferAccountsOf(t),missing=[];
   if(!refs.from||!accounts.has(refs.from))missing.push('Kaynak hesap');
   if(!refs.to||!accounts.has(refs.to))missing.push('Hedef hesap');
   if(missing.length)issues.push({transaction:t,isTransfer:true,missing,refs});
  }else{
   const account=String(t.account||'');
   if(!account||!accounts.has(account))issues.push({transaction:t,isTransfer:false,missing:['Hesap'],account});
  }
  return issues;
 },[]);
}
function showAccountIssueRepair(transactionId){
 const t=(data.transactions||[]).find(item=>String(item&&item.id)===String(transactionId));
 if(!t)return;
 const accounts=(data.accounts||[]).filter(a=>isRealAccount(a&&a.name));
 if(!accounts.length){showAlertCard('Önce Hesaplar bölümünden en az bir hesap oluşturmalısın.','Hesap gerekli','error');return}
 const type=t.type||((t.sourceType||'').toLowerCase()==='transfer'?'transfer':'');
 const isTransfer=type==='transfer',current= isTransfer?transferAccountsOf(t):{account:String(t.account||'')};
 if(isTransfer&&accounts.length<2){showAlertCard('Bir transferi eşleştirmek için en az iki hesap oluşturmalısın.','İki hesap gerekli','error');return}
 const names=accounts.map(a=>String(a.name));
 const optionList=selected=>'<option value="">Hesap seç</option>'+names.map(name=>'<option value="'+esc(name)+'" '+(name===selected?'selected':'')+'>'+esc(name)+'</option>').join('');
 const title=String(t.name||t.category||(isTransfer?'Transfer':'İşlem'));
 const html='<div class="settings-modal" id="accountIssueRepairModal"><div class="settings-modal-card goal-modal-card"><div class="picker-title"><span class="picker-modal-icon">'+sicon('account')+'</span><div><h3>İşlem hesabını eşleştir</h3><p>'+esc(title)+' · '+esc(t.date||'Tarih yok')+'</p></div></div>'
  +(isTransfer?'<label>Kaynak hesap</label><select id="repairFromAccount" class="field" style="width:100%;margin-bottom:10px">'+optionList(names.includes(current.from)?current.from:'')+'</select><label>Hedef hesap</label><select id="repairToAccount" class="field" style="width:100%;margin-bottom:10px">'+optionList(names.includes(current.to)?current.to:'')+'</select>'
   :'<label>İşlemin hesabı</label><select id="repairAccount" class="field" style="width:100%;margin-bottom:10px">'+optionList(names.includes(current.account)?current.account:'')+'</select>')
  +'<div class="goal-actions"><button type="button" class="goal-cancel" id="accountIssueCancel">Vazgeç</button><button type="button" class="goal-primary" id="accountIssueSave">Hesabı eşleştir</button></div></div></div>';
 document.body.insertAdjacentHTML('beforeend',html);
 const modal=document.getElementById('accountIssueRepairModal'),close=()=>modal&&modal.remove();
 modal.querySelector('#accountIssueCancel').onclick=close;
 modal.querySelector('#accountIssueSave').onclick=()=>{
  if(isTransfer){
   const from=modal.querySelector('#repairFromAccount').value,to=modal.querySelector('#repairToAccount').value;
   if(!names.includes(from)||!names.includes(to)){showAlertCard('Kaynak ve hedef hesapların ikisini de seç.','Hesap seçilmedi','error');return}
   if(from===to){showAlertCard('Kaynak ve hedef hesap aynı olamaz.','Transfer eşleştirilemedi','error');return}
   t.type='transfer';t.transferAmount=transferAmountOf(t);t.fromAccount=from;t.toAccount=to;t.account=to;
  }else{
   const account=modal.querySelector('#repairAccount').value;
   if(!names.includes(account)){showAlertCard('İşlemin bağlı olacağı hesabı seç.','Hesap seçilmedi','error');return}
   t.account=account;
   if(type==='debt'){
    const debt=(data.debts||[]).find(item=>String(item&&item.id)===String(t.debtId));
    if(debt){
     if(t.debtPaymentId){
      const payment=(debt.payments||[]).find(item=>String(item&&item.id)===String(t.debtPaymentId));
      if(payment)payment.account=account;
     }else if(!isDebtPaymentTransaction(t)){
      debt.account=account;
     }else{
      const payment=(debt.payments||[]).find(item=>String(item&&item.date||'')===String(t.date||'')&&Math.abs(Number(item.amount)||0)===Math.abs(Number(t.amount)||0));
      if(payment)payment.account=account;
     }
    }
   }
  }
  save();close();render();toast('İşlem hesabı eşleştirildi. Bakiye yeniden hesaplandı.');
 };
 modal.onclick=e=>{if(e.target===modal)close()};
}
function accountReferenceIssuesMarkup(issues,accountCount){
 if(!issues.length)return '';
 const rows=issues.map(issue=>{
  const t=issue.transaction,isTransfer=issue.isTransfer;
  const details=isTransfer
   ?'Kaynak: '+(issue.refs.from||'Seçilmemiş')+' · Hedef: '+(issue.refs.to||'Seçilmemiş')+' · Eksik: '+issue.missing.join(', ')
   :'Hesap: '+(issue.account||'Seçilmemiş');
  const amount=isTransfer?transferAmountOf(t):Math.abs(Number(t.amount)||0);
  const sign=isTransfer?'':Number(t.amount)>0?'+':Number(t.amount)<0?'−':'';
  const canRepair=isTransfer?accountCount>=2:accountCount>=1;
  return '<div class="account-issue-row"><div class="account-issue-copy"><b>'+esc(t.name||t.category||(isTransfer?'Transfer':t.type==='debt'?'Borç / Alacak':'İşlem'))+'</b><span>'+esc(t.date||'Tarih yok')+' · '+esc(details)+'</span></div><strong class="account-issue-amount">'+sign+money(amount)+'</strong><button type="button" class="account-issue-action" data-account-issue-repair="'+esc(String(t.id))+'" '+(canRepair?'':'disabled')+'>'+(canRepair?'Hesap ata':'Hesap oluştur')+'</button></div>';
 }).join('');
 const transferBlocked=issues.some(issue=>issue.isTransfer)&&accountCount<2;
 return '<section class="account-issues card"><div class="account-issues-head"><div><b>Hesap bağlantısı bekleyen işlemler</b><span>'+issues.length+' işlem bakiyelere dahil değil</span></div><span class="account-issues-count">'+issues.length+'</span></div><p>Bu işlemlerin hesabı boş veya artık kayıtlı değil. Doğru hesabı eşleştirene kadar toplam bakiyelerde görünmezler; hiçbir işlem otomatik olarak başka hesaba aktarılmaz.</p><div class="account-issues-list">'+rows+'</div>'+(transferBlocked?'<small>Transferleri eşleştirmek için en az iki hesap bulunmalı.</small>':'')+'</section>';
}
// Used only to group/show transfers related to YS reconciliation. This classification
// must never suppress either side of the financial balance movement.
function isYsCashTransferAccounts(from,to){
 const cashAccount=(data.accounts||[]).find(a=>String(a.name||'').trim().toLocaleLowerCase('tr-TR')==='ys nakit');
 const ysAccount=(data.accounts||[]).find(a=>isYsCourierAccount(a)&&[String(from),String(to)].includes(String(a.name||'')));
 if(!cashAccount||!ysAccount)return false;
 const cashName=String(cashAccount.name),ysName=String(ysAccount.name);
 return (String(from)===cashName&&String(to)===ysName)||(String(from)===ysName&&String(to)===cashName);
}
function isYsCashTransfer(transaction){
 const accounts=transferAccountsOf(transaction||{});
 if(isYsCashTransferAccounts(accounts.from,accounts.to))return true;
 const cash=ysNakitAccount(),main=anaNakitAccount();
 return !!(cash&&main&&accounts.from===String(cash.name)&&accounts.to===String(main.name));
}
function ysNakitAccount(){return (data.accounts||[]).find(a=>String(a.name||'').trim().toLocaleLowerCase('tr-TR')==='ys nakit')||null;}
function anaNakitAccount(){const a=data.accounts||[];return a.find(x=>String(x.name||'').trim().toLocaleLowerCase('tr-TR')==='ana nakit')||a.find(x=>String(x.name||'').trim().toLocaleLowerCase('tr-TR')==='nakit')||null;}
function ysNakitLedgerTransactions(transactions,account=ysNakitAccount()){
 if(!account||!account.ysCashLedgerStartAt)return Array.isArray(transactions)?transactions:[];
 return (Array.isArray(transactions)?transactions:[]).filter(t=>{
  const pair=t&&t.type==='transfer'?transferAccountsOf(t):null;
  const affects=String(t&&t.account||'')===String(account.name)||(t&&t.type==='ys_wallet'&&String(t.ysCashAccountName||'YS Nakit')===String(account.name))||(pair&&(pair.from===String(account.name)||pair.to===String(account.name)));
  return !affects||isAfterLedgerStartCore(t,account.ysCashLedgerStartAt);
 });
}
function ysTipJarBalance(){const a=ysNakitAccount();return a?ysTipJarBalanceCore(data.transactions,a.ysCashLedgerStartAt):0;}
function ysTipTransferableBalance(){return roundMoney(Math.max(0,ysTipJarBalance()));}

function computedAccountBalances(){
 const ysCashAccount=ysNakitAccount();
 const ysWalletAccount=(data.accounts||[]).find(isYsCourierAccount)||null;
 const out={},cashBaselines=new Map(),physicalCashNames=new Set((data.accounts||[]).filter(a=>accountTypeOf(a)==='cash'&&!isYsCourierAccount(a)).map(a=>String(a.name||'')));
 (data.accounts||[]).forEach(a=>{
  const name=String(a.name||''),type=accountTypeOf(a),limit=Math.max(0,Number(a.creditLimit)||0);
  const cashBaseline=cashReconciliationBaselineCore(a);
  let opening=Number(a.openingBalance!==undefined?a.openingBalance:((data.migration&&data.migration.sourceApp)?0:Number(a.balance||0)))||0;
  if(cashBaseline.active){opening=cashBaseline.value;cashBaselines.set(name,a);}
  if(type==='credit'&&a.creditOpeningBalanceSet!==true&&limit>0&&opening===0&&Number(a.balance||0)===0)opening=limit;
  out[name]=opening;
 });
 (data.transactions||[]).forEach(t=>{
  if(t&&(t.ysCompanyCashIncome===true||t.ysWalletReleaseIncome===true||t.ysTipExpense===true))return;
  const txDate=String(t&&t.date||'').slice(0,10);
  if(/^\d{4}-\d{2}-\d{2}$/.test(txDate)&&txDate>localDateISO())return;
  const type=t.type||((t.sourceType||'').toLowerCase()==='transfer'?'transfer':'');
  if(type==='transfer'){
   applyTransferToBalancesCore(out,t,(transaction,accountName)=>(
    (transaction&&transaction.ysTipTransfer===true&&
     String(accountName)===String(transferAccountsOfCore(transaction).from||''))||
    (ysCashAccount&&String(accountName)===String(ysCashAccount.name)&&
     !!ysCashAccount.ysCashLedgerStartAt&&!isAfterLedgerStartCore(transaction,ysCashAccount.ysCashLedgerStartAt))||
    (cashBaselines.has(String(accountName))&&!isAfterCashReconciliationCore(cashBaselines.get(String(accountName)),transaction))
   ));
   return;
  }
  const account=String(t.account||'');
  if(ysCashAccount&&account===String(ysCashAccount.name)&&
     ysCashAccount.ysCashLedgerStartAt&&!isAfterLedgerStartCore(t,ysCashAccount.ysCashLedgerStartAt))return;
  if(type==='ys_wallet'){
   const walletAccount=(data.accounts||[]).find(a=>String(a.name||'')===account&&isYsCourierAccount(a));
   if(walletAccount&&out[account]!==undefined)out[account]+=Number(t.amount||0);
   if(walletAccount&&t.ysWalletAction==='customer_collection'){
    const cashName=String(t.ysCashAccountName||'YS Nakit'),cashImpact=Math.max(0,Number(t.ysCashImpact!==undefined?t.ysCashImpact:t.physicalCash)||0),cashBaseline=cashBaselines.get(cashName);
    const fresh=!ysCashAccount||isAfterLedgerStartCore(t,ysCashAccount.ysCashLedgerStartAt);
    if(t.ysPhysicalCashToCash===true&&fresh&&out[cashName]!==undefined&&(!cashBaseline||isAfterCashReconciliationCore(cashBaseline,t)))out[cashName]=roundMoney(out[cashName]+cashImpact);
    const legacyTipCutoff=ysCashAccount&&(ysCashAccount.ysCashLegacyTipStartAt||ysCashAccount.ysCashLedgerStartAt)||null;
    const isLegacyTip=!fresh&&(!legacyTipCutoff||!isAfterLedgerStartCore(t,legacyTipCutoff));
    if(isLegacyTip){
     const tipName=String(t.ysTipAccountName||'Nakit');
     const target=out[tipName]!==undefined?tipName:(out.Nakit!==undefined?'Nakit':(out['Ana Nakit']!==undefined?'Ana Nakit':''));
     const tipBaseline=target?cashBaselines.get(target):null;
     if(target&&(!tipBaseline||isAfterCashReconciliationCore(tipBaseline,t)))
      out[target]=roundMoney(out[target]+Math.max(0,Number(t.cashDifference)||0));
    }
   }
   return;
  }
  const cashAccount=cashBaselines.get(account);
  if(cashAccount&&!isAfterCashReconciliationCore(cashAccount,t))return;
  if(t&&t.ysTipIncome===true&&(!(Number(t.amount||0)>0&&physicalCashNames.has(account))||(ysCashAccount&&account===String(ysCashAccount.name))))return;
  if(account&&out[account]!==undefined)out[account]+=Number(t.amount||0);
 });
 (data.accounts||[]).forEach(a=>{
  if(accountTypeOf(a)!=='credit')return;
  const events=(Array.isArray(a.creditLimitHistory)?a.creditLimitHistory:[]).slice().sort((x,y)=>String(x.createdAt||x.date||'').localeCompare(String(y.createdAt||y.date||'')));
  let previous=Number(a.creditLimitInitial!==undefined?a.creditLimitInitial:a.creditLimit)||0;
  events.forEach(event=>{
   const next=Number(event&&event.limit);if(!Number.isFinite(next))return;
   const delta=Number.isFinite(Number(event.delta))?Number(event.delta):next-previous;
   out[String(a.name||'')]=(Number(out[String(a.name||'')]||0)||0)+delta;previous=next;
  });
 });
 Object.keys(out).forEach(name=>{out[name]=Math.round(Number(out[name]||0)*100)/100});
 return out;
}
function accountOpeningBalanceOf(account){
 return Number(account&&account.openingBalance!==undefined?account.openingBalance:((data.migration&&data.migration.sourceApp)?0:Number(account&&account.balance||0)))||0;
}
function creditLimitAtDate(account,date){return creditLimitAtDateCore(account,date);}
function accountBalanceAtDate(account,date){
 const cashBaseline=cashReconciliationBaselineCore(account,date);
 const useCashBaseline=cashBaseline.active;
 let transactions=useCashBaseline?cashTransactionsAfterReconciliationCore(account,data.transactions,date):data.transactions;
 const isYsCash=String(account&&account.name||'').trim().toLocaleLowerCase('tr-TR')==='ys nakit';
 const openingBalance=useCashBaseline?cashBaseline.value:accountOpeningBalanceOf(account),ysCash=ysNakitAccount();
 const ysWalletAccount=(data.accounts||[]).find(isYsCourierAccount)||null;
 const ysWalletOpening=ysWalletAccount?accountOpeningBalanceOf(ysWalletAccount):0;
 return accountBalanceAtDateCore(account,date,normalizeYsCashEffects(transactions),openingBalance,accountTypeOf,transferAmountOf,transferAccountsOf,(transaction,accountName)=>transaction&&transaction.ysTipTransfer===true&&String(accountName)===String(transferAccountsOf(transaction).from||''),ysCash&&ysCash.ysCashLedgerStartAt||null,ysCash&&(ysCash.ysCashLegacyTipStartAt||ysCash.ysCashLedgerStartAt)||null,ysWalletAccount&&ysWalletAccount.name||'YS Cüzdan',ysWalletOpening);
}
function accountBalanceSummaryAsOf(date){
 const balances={};let assets=0,liabilities=0,creditCardDebt=0;
 (data.accounts||[]).filter(a=>isRealAccount(a.name)).forEach(a=>{
  const value=accountBalanceAtDate(a,date);if(value===null)return;balances[a.name]=value;
  if(isYsCourierAccount(a)&&!isAccountShownInNetBalance(a))return;
  if(accountTypeOf(a)==='credit'){
   const limit=creditLimitAtDate(a,date);
   const debt=creditDebtCore(value,limit);
   creditCardDebt+=debt;liabilities+=debt;
  }else if(value>=0)assets+=value;else liabilities+=Math.abs(value);
 });
 // Tarihli Net Varlık'ta da kredi/yapılandırma anaparası ayrıca düşülmez; taksit hareketleri tarihli hesap bakiyesine dahildir.
 const personalReceivables=(data.debts||[]).filter(d=>{
  if(!d||d.status==='closed'||debtDirectionOf(d)!=='receivable')return false;
  const created=String(d.createdAt||d.date||'').slice(0,10);
  return !created||created<=date;
 }).reduce((s,d)=>s+debtOutstanding(d),0);
 const personalPayables=(data.debts||[]).filter(d=>{
  if(!d||d.status==='closed'||debtDirectionOf(d)!=='payable')return false;
  const created=String(d.createdAt||d.date||'').slice(0,10);
  return !created||created<=date;
 }).reduce((s,d)=>s+debtOutstanding(d),0);
 assets=creditRound(assets+Math.max(0,personalReceivables));
 liabilities=creditRound(liabilities+Math.max(0,personalPayables));
 const loanLiability=0;
 return {assets,liabilities,creditCardDebt,loanLiability,otherLiabilities:Math.max(0,liabilities-creditCardDebt),personalReceivables:creditRound(personalReceivables),personalPayables:creditRound(personalPayables),net:assets-liabilities,balances};
}
function totalRealAccountBalance(){return accountBalanceSummary().net}
function syncNativeHomeWidget(){
 if(!window.__dengeWidgetReady||!isNativeAndroidBridge()||typeof AndroidBridge.updateHomeWidget!=='function')return;
 const balances=computedAccountBalances(),month=localDateISO().slice(0,7);
 const monthTx=(data.transactions||[]).filter(t=>String(t.date||'').slice(0,7)===month&&t.type!=='transfer'&&t.type!=='debt');
 const income=monthTx.filter(t=>t.type==='income'&&!t.isRefund&&Number(t.amount||0)>0).reduce((sum,t)=>sum+Number(t.amount||0),0);
 const expenseGross=-monthTx.filter(t=>t.type==='expense'&&Number(t.amount||0)<0).reduce((sum,t)=>sum+Number(t.amount||0),0);
 const expense=Math.max(0,expenseGross-monthTx.filter(t=>t.type==='refund'&&Number(t.amount||0)>0).reduce((sum,t)=>sum+Number(t.amount||0),0));
 const accountSummary=accountBalanceSummary(),budgetSummary=budgetMetricsForMonth(month);
 const receivables=(data.debts||[]).filter(d=>d&&d.status!=='closed'&&debtDirectionOf(d)==='receivable').reduce((s,d)=>s+debtOutstanding(d),0);
 const payables=(data.debts||[]).filter(d=>d&&d.status!=='closed'&&debtDirectionOf(d)==='payable').reduce((s,d)=>s+debtOutstanding(d),0);
 const activeGoals=(data.goals||[]).filter(g=>g&&Number(g.targetAmount||g.target)>0);
 const goalTarget=activeGoals.reduce((s,g)=>s+Math.max(0,Number(g.targetAmount||g.target)||0),0);
 const goalSaved=activeGoals.reduce((s,g)=>s+Math.max(0,Number(g.savedAmount??g.saved??0)||0),0);
 const payload={
  balance:money(totalRealAccountBalance()),
  cash:money(Number(balances.Nakit||0)),
  bank:money(Number(balances.Banka||0)),
  income:money(income),
  expense:money(expense),
  assets:money(accountSummary.assets),
  liabilities:money(accountSummary.liabilities),
  netWorth:money(accountSummary.net),
  availableToSpend:money(budgetSummary.available),
  debtReceivables:money(receivables),
  debtPayables:money(payables),
  goalsCompleted:activeGoals.filter(g=>Number(g.savedAmount??g.saved??0)>=Number(g.targetAmount||g.target)).length,
  goalProgressPercent:goalTarget?Math.round(goalSaved/goalTarget*100):0,
  quickNote:String(data.widgetNote||'').slice(0,100),
  currency:String(data.settings.currency||'TRY'),
  theme:effectiveTheme()==='Koyu'?'dark':'light',
  updatedAt:new Date().toISOString()
 };
 try{AndroidBridge.updateHomeWidget(JSON.stringify(payload))}
 catch(error){console.warn('Denge ana ekran widget verisi gönderilemedi:',error)}
}
function recordNetWorthSnapshot(){
 if(!data||!Array.isArray(data.accounts))return;
 data.netWorthHistory=Array.isArray(data.netWorthHistory)?data.netWorthHistory:[];
 const now=new Date(),date=now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0')+'-'+String(now.getDate()).padStart(2,'0');
 const value=Number(accountBalanceSummaryAsOf(date).net)||0;
 const last=data.netWorthHistory[data.netWorthHistory.length-1];
 if(last&&last.date===date){last.value=value;last.updatedAt=now.toISOString();return}
 data.netWorthHistory.push({date,value,updatedAt:now.toISOString()});
 data.netWorthHistory.sort((a,b)=>String(a.date).localeCompare(String(b.date)));
 if(data.netWorthHistory.length>730)data.netWorthHistory=data.netWorthHistory.slice(-730);
}

function sanitizeDengeData(src){
 const baseSettings={theme:'Açık',notifications:true,quickActionNotification:true,currency:'TRY',security:false,pin:'',profileName:'',profilePhoto:'',language:'tr',recurringReminders:true,recurringPendingDays:1,recurringReminderDays:1,recurringReminderTime:'09:00',debtDueReminders:true,debtReminderDays:3,noSpendReminder:false,noSpendReminderTime:'20:00',budgetAlert80:true,budgetAlert100:true,expectedPaymentReminders:true,goalContributionReminders:true,syncErrorReminders:true};
 const sourceIsFix=src&&src.app==='Fix Finans'&&Array.isArray(src.transactions)&&(!src.accounts);
 let tx=[];
 if(sourceIsFix){
   tx=src.transactions.filter(x=>Array.isArray(x)&&['Gelir','Gider','Transfer'].includes(String(x[4]||''))).map((x,i)=>{
     const kind=String(x[4]||'');
     const date=String(x[6]||'');
     const iso=String(x[8]||'');
     const time=/T(\d{2}:\d{2})/.exec(iso)?.[1]||'';
     if(kind==='Transfer'){
       const transferFrom=String(x[8]||'');
       const transferTo=String(x[9]||'');
       const amount=Math.abs(Number(x[10]||0))||0;
       return {id:'fix-import-'+i,type:'transfer',name:String(x[5]||'Transfer').trim()||'Transfer',category:'Transfer',amount:0,transferAmount:amount,date,time,account:transferTo,fromAccount:transferFrom,toAccount:transferTo};
     }
     const account=['Nakit','Banka','Kredi Kartı'].includes(String(x[7]||''))?String(x[7]):'';
     return {id:'fix-import-'+i,type:kind==='Gelir'?'income':'expense',name:String(x[5]||x[0]||'İşlem').trim()||'İşlem',category:String(x[0]||'Diğer'),amount:Number(x[1])||0,date,time,account};
   });
 }else{
   tx=(Array.isArray(src.transactions)?src.transactions:[]).filter(t=>{const type=t&&t.type;return type==='income'||type==='expense'||type==='refund'||type==='transfer'||type==='debt'||type==='ys_wallet';}).map(t=>{
     const x=Object.assign({},t);
     if(x.type==='transfer'){x.amount=0;x.transferAmount=Math.abs(Number(x.transferAmount!==undefined?x.transferAmount:0))||0;}
     else{x.amount=Number(x.amount)||0;}
     if(String(x.account||'').trim().toLowerCase()==='hesap belirtilmemiş')x.account='';
     return x;
   });
 }
 const accounts=[];
 const rawAccounts=Array.isArray(src.accounts)?src.accounts:[];
 rawAccounts.forEach(a=>{
   const name=String(a&&a.name||'').trim();
   if(!name||name.toLowerCase()==='hesap belirtilmemiş')return;
   if(!accounts.some(x=>x.name===name))accounts.push(Object.assign({},a,{id:a.id||Date.now()+Math.random(),name,type:accountTypeOf(a),openingBalance:Number(a.openingBalance)||0,balance:0,showInNetBalance:a.showInNetBalance===undefined?!isYsCourierAccount({name}):a.showInNetBalance!==false}));
 });
 ['Nakit','Banka','Kredi Kartı'].forEach((name,i)=>{if(!accounts.some(a=>a.name===name))accounts.splice(i,0,{id:i+1,name,openingBalance:0,balance:0,showInNetBalance:true});});
 return {widgetNote:String(src.widgetNote||'').slice(0,100),transactions:tx,accounts,categories:{income:Array.isArray(src.categories?.income)?src.categories.income:(sourceIsFix?['Maaş','Ek Gelir','Yatırım','Freelance','Diğer']:[]),expense:Array.isArray(src.categories?.expense)?src.categories.expense:(sourceIsFix?['Market','Fatura','Ulaşım','Yemek','Alışveriş','Eğlence','Sağlık','Diğer']:[])},budgets:src.budgets||{},settings:Object.assign(baseSettings,src.settings||{}),debts:Array.isArray(src.debts)?src.debts:[],goals:Array.isArray(src.goals)?src.goals:[],recurring:Array.isArray(src.recurring)?src.recurring:[],reminders:Array.isArray(src.reminders)?src.reminders:[],netWorthHistory:Array.isArray(src.netWorthHistory)?src.netWorthHistory:[],expectedIncomes:Array.isArray(src.expectedIncomes)?src.expectedIncomes:[],creditPlans:Array.isArray(src.creditPlans)?src.creditPlans:[],notifications:Array.isArray(src.notifications)?src.notifications:[],categoryIcons:src.categoryIcons&&typeof src.categoryIcons==='object'?src.categoryIcons:{},_denge_deleted:src._denge_deleted&&typeof src._denge_deleted==='object'?src._denge_deleted:{}};
}
async function __applyImportedBackup(raw){const previous=cloneDengeData(data);try{
 const check=validateBackupPayload(raw);
 if(!check.ok)throw new Error(check.error||'Geçersiz yedek');
 const restored=sanitizeDengeData(check.payload);
 try{
  const report=analyzeRestoreIntegrity(restored);
  if(!report.ok&&report.issues&&report.issues.length)console.warn('Yedek ilişki uyarıları:',report.issues);
 }catch(err){console.warn('Yedek ilişki analizi atlandı',err)}
 if(!window.DengeCloud||typeof window.DengeCloud.restoreAuthoritative!=='function')throw new Error('Güvenli bulut geri yükleme servisi hazır değil. Veriler değiştirilmedi.');
 await window.DengeCloud.restoreAuthoritative(restored);
 data=restored;
 applyTheme();
 render();
 showAlertCard('Yedek Supabase’e kaydedildi ve doğrulandı. Diğer cihazlar yeni veriyi eşitleyecek.','Yedek başarıyla geri yüklendi','success');
 return true;
 }catch(e){
  data=previous;
  try{localStorage.setItem(KEY,JSON.stringify(data));render()}catch(_){}
  showAlertCard((e&&e.message)||'Yedek dosyası geri yüklenemedi. Mevcut veriler korundu.','Yedek yüklenemedi','error');
  return false;
 }}
window.__dengeRestoreFromText=__applyImportedBackup;
function nav(p){
 const targetPath=p==='mutabakat'?'/mutabakat':'/';
 if(window.history&&window.location&&window.location.pathname!==targetPath)window.history.pushState({dengePage:p},'',targetPath);
 const requested=p;
 if(p==='notificationHistory'&&page!=='notificationHistory')notificationHistoryOrigin=page;
 if(p==='add'){
  if(page!=='add')addOriginPage=page;
 }else if(p==='home'&&page==='add'){
  p=addOriginPage||'home';
 }
 const notificationDestinations=['notificationCenter','notificationPreferences','notificationHistory'];
 if(notificationDestinations.includes(p)&&!notificationDestinations.includes(page)){
  notificationCenterOrigin={
   page:page==='add'?(addOriginPage||'home'):page,
   scrollY:typeof window!=='undefined'?(window.scrollY||window.pageYOffset||0):0
  };
 }
 const returningFromNotificationCenter=notificationDestinations.includes(page)&&p===notificationCenterOrigin.page;
 const restoreNotificationScroll=returningFromNotificationCenter?notificationCenterOrigin.scrollY:0;
 const leavingAdd=page==='add'&&p!=='add';
 page=p;render(true);
 if(requested!=='add'&&!leavingAdd){
  if(returningFromNotificationCenter){
   requestAnimationFrame(()=>window.scrollTo(0,restoreNotificationScroll));
  }else scrollTo(0,0);
 }
}
window.addEventListener('popstate',()=>{const route=window.location.pathname.replace(/^\/+|\/+$/g,'');const nextPage=route==='mutabakat'?'mutabakat':'home';if(page!==nextPage){page=nextPage;render(true)}});
function creditCardPaymentCancellationState(tx){
 if(!tx||tx.creditCardDebtPayment!==true)return {group:[],reversals:[],cancelled:false};
 const group=creditCardPaymentGroup(tx);
 const reversalByOriginal=new Map((data.transactions||[]).filter(item=>item&&item.creditCardDebtPaymentReversal===true).map(item=>[String(item.reversesCreditCardPaymentTransactionId||''),item]));
 const reversals=group.map(item=>reversalByOriginal.get(String(item.id))).filter(Boolean);
 const cancelled=group.length>0&&group.every(item=>!!item.creditCardDebtPaymentCancelled||reversalByOriginal.has(String(item.id)));
 return {group,reversals,cancelled};
}
function txRow(t,del=false){
 const isTransfer=t.type==='transfer',isDebt=t.type==='debt',isYsWallet=t.type==='ys_wallet',isCardPayment=t.creditCardDebtPayment===true;
 const paymentState=isCardPayment?creditCardPaymentCancellationState(t):null;
 const cancelled=!!(paymentState&&paymentState.cancelled);
 const cls=(isTransfer?'transfer':isDebt?'debt':isYsWallet?'ys-wallet':(t.amount>0?'income':'expense'))+(cancelled?' credit-card-payment-cancelled':'');
 const icon=isTransfer?'⇄':isDebt?'₺':isYsWallet?'YS':getCategoryIcon(t.category);
 const accounts=isTransfer?transferAccountsOf(t):null;
 const meta=isTransfer?(esc(accounts.from||'—')+' → '+esc(accounts.to||'—')+(cancelled?' · <i class="tx-inline-status cancelled">İptal edildi</i>':'')):(isDebt?(esc(t.person||'')+' · '+esc(t.debtTypeLabel||'Borç/Alacak')):(isYsWallet?(t.ysWalletAction==='company_credit'?'Haftalık mahsuplaşma':('Fiziksel '+money(t.physicalCash)+' · YS mahsuplaşması '+money(t.ysCashAmount))):(esc(t.category||'')+' · '+esc(t.time||''))));
 const amountValue=isCardPayment?paymentState.group.reduce((sum,item)=>sum+Math.abs(Number(transferAmountOf(item))||0),0):isTransfer?transferAmountOf(t):Math.abs(Number(t.amount)||0),amountLabel=money(amountValue),txTitle=isCardPayment?'Kredi Kartı borç ödemesi':isYsWallet&&t.ysWalletAction==='company_credit'?'Haftalık Mahsuplaşma':(t.name||t.category||'Transfer');
 return '<div class="tx-action"><div class="txrow '+cls+'" data-detail="'+esc(String(t.id))+'"><div class="caticon">'+icon+'</div><div class="txmain"><b>'+esc(txTitle)+'</b><span>'+meta+'</span></div><strong class="'+(cancelled?'cancelled-amount':cls)+'">'+(isTransfer?'':(t.amount>0?'+':'−'))+amountLabel+'</strong></div></div>';
}
function header(title,back,add){return '<div class="header"><button class="iconbtn" data-nav="'+(back||'')+'">'+(back?'‹':'')+'</button><h1>'+title+'</h1><span class="header-actions">'+(add?'<button class="round" data-nav="add">＋</button>':'')+'</span></div>'}
function quickAddFab(){return '<button type="button" class="quick-add-fab" id="quickAddFab" aria-label="Hızlı işlem ekle" title="Hızlı işlem ekle">'+sicon('plus')+'</button>'}
function showQuickAddChooser(){
 if(document.getElementById('quickAddChooser'))return;
 const html='<div class="quick-add-chooser-backdrop" id="quickAddChooser"><section class="quick-add-chooser" role="dialog" aria-modal="true" aria-labelledby="quickAddChooserTitle"><div class="quick-add-chooser-handle"></div><div class="quick-add-chooser-head"><div><h3 id="quickAddChooserTitle">Yeni işlem</h3><p>Ne eklemek istiyorsun?</p></div><button type="button" class="quick-add-chooser-close" aria-label="Kapat">×</button></div><div class="quick-add-chooser-options"><button type="button" class="quick-add-choice income" data-quick-kind="income"><span class="quick-add-choice-icon">'+sicon('income')+'</span><span><b>Gelir</b><small>Yeni gelir kaydı oluştur</small></span><span class="quick-add-choice-arrow">›</span></button><button type="button" class="quick-add-choice expense" data-quick-kind="expense"><span class="quick-add-choice-icon">'+sicon('expense')+'</span><span><b>Gider</b><small>Yeni gider kaydı oluştur</small></span><span class="quick-add-choice-arrow">›</span></button></div></section></div>';
 document.body.insertAdjacentHTML('beforeend',html);
 const modal=document.getElementById('quickAddChooser'),close=()=>{modal.classList.add('closing');setTimeout(()=>modal.remove(),180)};
 modal.querySelector('.quick-add-chooser-close').onclick=close;
 modal.onclick=e=>{if(e.target===modal)close()};
 modal.querySelectorAll('[data-quick-kind]').forEach(btn=>btn.onclick=()=>{const kind=btn.dataset.quickKind;modal.remove();window.homeAddType=kind;nav('add')});
 const onKey=e=>{if(e.key==='Escape'&&document.getElementById('quickAddChooser')){close();document.removeEventListener('keydown',onKey)}};
 document.addEventListener('keydown',onKey);
}
function navSvg(name){const a={home:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 10.8 12 4l8.5 6.8v8.2a1.5 1.5 0 0 1-1.5 1.5h-14A1.5 1.5 0 0 1 3.5 19z"/><path d="M9.2 20.5v-6h5.6v6"/></svg>',transactions:'<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="4.5" width="14" height="15" rx="2.5"/><path d="M8.5 9h7M8.5 12.5h7M8.5 16h4"/></svg>',analysis:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 19.5h17" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><rect x="5" y="12" width="3.2" height="6" rx="1.1" fill="currentColor" opacity=".55" stroke="none"/><rect x="10.4" y="8.5" width="3.2" height="9.5" rx="1.1" fill="currentColor" opacity=".72" stroke="none"/><rect x="15.8" y="5" width="3.2" height="13" rx="1.1" fill="currentColor" opacity=".9" stroke="none"/><path d="m4.8 9.8 4.1-2.7 3.4 1.6 6-5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M15.8 3.7h2.7v2.7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',settings:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 8.7a3.3 3.3 0 1 0 0 6.6 3.3 3.3 0 0 0 0-6.6Z"/><path d="m19.2 13.3 1.2 1-.9 1.6-1.5-.5a7.3 7.3 0 0 1-1.8 1l-.2 1.6h-1.9l-.4-1.5a7.5 7.5 0 0 1-2.1 0l-.4 1.5h-1.9l-.2-1.6a7.3 7.3 0 0 1-1.8-1l-1.5.5-.9-1.6 1.2-1a7.3 7.3 0 0 1 0-2.6l-1.2-1 .9-1.6 1.5.5a7.3 7.3 0 0 1 1.8-1l.2-1.6h1.9l.4 1.5a7.5 7.5 0 0 1 2.1 0l.4-1.5h1.9l.2 1.6a7.3 7.3 0 0 1 1.8 1l1.5-.5.9 1.6-1.2 1a7.3 7.3 0 0 1 0 2.6Z"/></svg>',profile:'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="3.2"/><path d="M5 20a7 7 0 0 1 14 0"/></svg>'};return a[name]||a.home}
var transactionSortCacheSource=null,transactionSortCache=null;
function invalidateTransactionSortCache(){transactionSortCacheSource=null;transactionSortCache=null;}
function sortTransactionsNewestFirst(records){
 const source=Array.isArray(records)?records:[];
 const dateKey=value=>String(value&&value.date||'').slice(0,10);
 const timeKey=value=>{
  const explicit=String(value&&value.time||'').trim();
  if(/^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(explicit))return explicit.slice(0,8).padEnd(8,':00');
  const stamp=Date.parse(value&&value.createdAt||'');
  if(Number.isFinite(stamp)){const d=new Date(stamp);return [String(d.getHours()).padStart(2,'0'),String(d.getMinutes()).padStart(2,'0'),String(d.getSeconds()).padStart(2,'0')].join(':')}
  return '';
 };
 const compare=(a,b)=>{
  const byDate=dateKey(b).localeCompare(dateKey(a));if(byDate)return byDate;
  const byTime=timeKey(b).localeCompare(timeKey(a));if(byTime)return byTime;
  const at=Date.parse(a&&a.createdAt||''),bt=Date.parse(b&&b.createdAt||'');
  if(Number.isFinite(at)&&Number.isFinite(bt)&&at!==bt)return bt-at;
  return String(b&&b.id||'').localeCompare(String(a&&a.id||''));
 };
 if(source===data.transactions){
  if(transactionSortCacheSource!==source||!transactionSortCache){
   transactionSortCacheSource=source;
   transactionSortCache=source.slice().sort(compare);
  }
  return transactionSortCache;
 }
 return source.slice().sort(compare);
}
function homeRecentRow(t,catIcon){
 const isTransfer=t.type==='transfer';
 const accounts=isTransfer?transferAccountsOf(t):null;
 const title=t.name||t.category||(isTransfer?'Transfer':'İşlem');
 const meta=isTransfer
  ?(esc(accounts.from||'—')+' → '+esc(accounts.to||'—')+' · Transfer · '+esc(t.time||''))
  :(esc(t.category||'')+' · '+esc(t.time||''));
 const amount=isTransfer?transferAmountOf(t):Math.abs(Number(t.amount)||0);
 const amountClass=isTransfer?'transfer':(t.amount>=0?'income':'expense');
 const amountPrefix=isTransfer?'':(t.amount>=0?'+':'−');
 const icon=isTransfer?sicon('transfer'):sicon(catIcon(t));
 return '<div class="recent-item" data-detail="'+esc(String(t.id))+'"><span class="recent-icon">'+icon+'</span><div class="recent-main"><b>'+esc(title)+'</b><span>'+meta+'</span></div><span class="recent-amount '+amountClass+'">'+amountPrefix+money(amount)+'</span></div>';
}
function home(){
 const summary=accountBalanceSummary(),balances=summary.balances||{},net=Number(summary.net||0);
 const visibleBalanceAccounts=(data.accounts||[]).filter(a=>isRealAccount(a.name)&&isAccountShownInNetBalance(a));
 const monthKey=/^\d{4}-\d{2}$/.test(dashboardMonth)?dashboardMonth:currentMonth(),monthTx=data.transactions.filter(t=>String(t.date||'').slice(0,7)===monthKey);
 const income=monthTx.filter(t=>t.type==='income'&&!t.isRefund&&Number(t.amount||0)>0).reduce((a,t)=>a+Number(t.amount||0),0);
 const expenseGross=-monthTx.filter(t=>t.type==='expense'&&Number(t.amount||0)<0).reduce((a,t)=>a+Number(t.amount||0),0);
 const expense=Math.max(0,expenseGross-monthTx.filter(t=>t.type==='refund'&&Number(t.amount||0)>0).reduce((a,t)=>a+Number(t.amount||0),0));
 const date=new Intl.DateTimeFormat('tr-TR',{day:'numeric',month:'long',year:'numeric'}).format(new Date());
 const recent=visibleTransactionHistoryCore(sortTransactionsNewestFirst(data.transactions)).filter(t=>t.type!=='ys_wallet').slice(0,5);
 const profileName=String(data.settings&&data.settings.profileName||'').trim(),hour=new Date().getHours();
 const greeting=hour>=5&&hour<12?'Günaydın':hour>=12&&hour<18?'İyi günler':hour>=18&&hour<23?'İyi akşamlar':'İyi geceler';
 const greetingTitle=greeting+(profileName?', '+esc(profileName):'');
 const accountItem=account=>{
  const type=accountTypeOf(account),balance=Number(balances[account.name]||0),credit=type==='credit',limit=Math.max(0,Number(account.creditLimit)||0);
  const amount=credit?(limit>0?Math.max(0,limit-balance):Math.max(0,-balance)):balance,negative=credit||amount<0;
  return '<div class="premium-account-row"><span class="premium-account-icon '+type+'">'+accountSvg(type)+'</span><span class="premium-account-copy"><b>'+esc(account.name)+'</b><small>'+esc(account.type||type)+'</small></span><strong class="'+(negative?'negative':'')+'">'+(hide?'••••••':money(amount))+'</strong></div>';
 };
 const pending=expectedIncomePendingTotals();
 return '<section class="premium-home-content">'+
 '<div class="premium-overview-header dashboard-overview-header"><div class="dashboard-overview-copy"><p class="premium-kicker">GENEL BAKIŞ</p><h1>Finansal Özet</h1><p class="premium-muted">'+greetingTitle+' · '+date+'</p></div><div class="premium-overview-actions dashboard-toolbar"><div class="dashboard-period-group"><label class="dashboard-period-control"><span class="dashboard-period-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M7.5 3.5v3M16.5 3.5v3M3.5 9.5h17M8 13h2M8 16.5h2"/></svg></span><input id="dashboardMonthPicker" type="month" value="'+esc(monthKey)+'" aria-label="Ay ve yıl seç"></label><button type="button" class="dashboard-period-apply" data-dashboard-month-apply>Göster</button></div><button type="button" class="dashboard-toolbar-button pending" data-home-expected-income><span class="dashboard-toolbar-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3 2"/></svg></span><span class="dashboard-button-label">Bekleyenler</span><b>'+pending.count+'</b><span class="dashboard-chevron">›</span></button><button type="button" class="dashboard-toolbar-button analysis" data-nav="analysis"><span class="dashboard-toolbar-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 19.5h16M6.5 16V11M11.5 16V7M16.5 16V4.5"/></svg></span><span class="dashboard-button-label">Detaylı analiz</span></button></div></div>'+
 '<section class="premium-net-card" data-home-accounts role="button" tabindex="0" aria-label="Hesapları aç"><div class="premium-net-top"><span>TOPLAM NET BAKİYE</span><button type="button" id="hide" class="premium-eye" aria-label="Bakiyeyi gizle">'+(hide?sicon('eyeOff'):sicon('eye'))+'</button></div><strong class="premium-net-value">'+(hide?'••••••':money(net))+'</strong><div class="premium-net-foot"><span>Seçilen ay net hareket</span><b class="'+(income-expense>=0?'positive':'negative')+'">'+(hide?'••••••':(income-expense>0?'+':income-expense<0?'−':'')+money(Math.abs(income-expense)))+'</b></div></section>'+
 '<section class="premium-summary-grid dashboard-summary-grid"><article class="premium-summary-card income"><span class="premium-summary-label">AYLIK GELİR</span><strong>'+(hide?'••••••':money(income))+'</strong><small>Gerçekleşen gelir</small></article><article class="premium-summary-card expense"><span class="premium-summary-label">AYLIK GİDER</span><strong>'+(hide?'••••••':money(expense))+'</strong><small>Gerçekleşen gider</small></article></section>'+
 '<div class="premium-quick-actions"><button type="button" class="premium-quick-action income" data-home-add="income"><span>＋</span><b>Gelir ekle</b></button><button type="button" class="premium-quick-action expense" data-home-add="expense"><span>−</span><b>Gider ekle</b></button><button type="button" class="premium-quick-action transfer" data-home-add="transfer"><span>⇄</span><b>Transfer</b></button></div>'+
 ''+
 '<section class="premium-dashboard-grid"><article class="premium-panel dashboard-panel"><div class="premium-panel-heading"><div><p class="premium-kicker">HESAPLAR</p><h2>Hesap bakiyeleri</h2></div><button type="button" class="premium-text-link" data-nav="accounts">Tümünü gör →</button></div>'+
 (visibleBalanceAccounts.length?'<div class="premium-account-list">'+visibleBalanceAccounts.slice(0,6).map(accountItem).join('')+'</div>':'<div class="premium-empty">Henüz hesap bulunmuyor.</div>')+
 '</article><article class="premium-panel dashboard-panel premium-recent-panel"><div class="premium-panel-heading"><div><p class="premium-kicker">HAREKETLER</p><h2>Son işlemler</h2></div><button type="button" class="premium-text-link" data-home-all-transactions>Tümünü gör →</button></div>'+
 (recent.length?'<div class="premium-recent-list">'+recent.map(t=>homeRecentRow(t,()=> 'card')).join('')+'</div>':'<div class="premium-empty">Henüz işlem yok. Gelir veya gider ekleyerek başlayabilirsin.</div>')+
 '</article></section></section>';
}
function transactions(){
 // Refresh due recurring items whenever Bekleyen İşlemler or Düzenli Ödemeler opens.
 try{processRecurring()}catch(error){console.warn('İşlem ekranı açılırken düzenli ödemeler kontrol edilemedi:',error)}
 // YS tools belong to the signed-in user's own YS courier account. Cloud data is already scoped per authenticated user.
 const hasYsWallet=(data.accounts||[]).some(isYsCourierAccount);
 if(!hasYsWallet&&filter==='ys_wallet')filter='activity';
 const hasActiveTransactionFilters=!!(q||filter!=='activity'||transactionDateFrom||transactionDateTo||transactionAccountFilter!=='all'||transactionCategoryFilter!=='all');
 const categoryOptions=[...new Set([...(data.categories?.income||[]),...(data.categories?.expense||[]),...(data.transactions||[]).map(t=>String(t.category||'')).filter(Boolean)])].sort((a,b)=>a.localeCompare(b,'tr'));
 const accountOptions=[...new Set((data.accounts||[]).map(a=>String(a.name||'').trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'tr'));
 const searchTerm=q?q.toLocaleLowerCase('tr-TR'):'';
 let arr=visibleTransactionHistoryCore(sortTransactionsNewestFirst(data.transactions)).filter(t=>{
  if(searchTerm&&!Object.values(t||{}).map(v=>String(v??'')).join(' ').toLocaleLowerCase('tr-TR').includes(searchTerm))return false;
  if(filter==='activity'&&(t.type==='transfer'||t.type==='debt'||t.type==='ys_wallet'||Number(t.amount||0)===0))return false;
  if(filter==='income'&&!(t.type!=='transfer'&&t.type!=='debt'&&t.type!=='ys_wallet'&&Number(t.amount||0)>0))return false;
  if(filter==='expense'&&!(t.type!=='transfer'&&t.type!=='debt'&&t.type!=='ys_wallet'&&Number(t.amount||0)<0))return false;
  if(filter==='transfer'&&t.type!=='transfer')return false;
  if(filter==='debt'&&t.type!=='debt')return false;
  if(filter==='ys_wallet'&&t.type!=='ys_wallet'&&!(t.type==='transfer'&&isYsCashTransfer(t)))return false;
  const txDate=String(t.date||'');
  if(transactionDateFrom&&txDate<transactionDateFrom)return false;
  if(transactionDateTo&&txDate>transactionDateTo)return false;
  if(transactionAccountFilter!=='all'){
   if(transactionAccountFilter==='YS Nakit'){
    if(!isYsCashHistoryTransactionCore(t))return false;
    const ysCash=ysNakitAccount();
    if(t.type==='ys_wallet'&&t.ysWalletAction==='customer_collection'){
     if(!ysCash||!isAfterLedgerStartCore(t,ysCash.ysCashLedgerStartAt))return false;
    }else if(t.type==='transfer'){
     if(!Object.values(transferAccountsOf(t)).includes(transactionAccountFilter))return false;
     if(!ysCash||!isAfterLedgerStartCore(t,ysCash.ysCashLedgerStartAt))return false;
    }else if(String(t.account||'')===transactionAccountFilter){
     if(!ysCash||!isAfterLedgerStartCore(t,ysCash.ysCashLedgerStartAt))return false;
    }else return false;
   }else if(t.type==='transfer'){
    if(!Object.values(transferAccountsOf(t)).includes(transactionAccountFilter))return false;
   }else if(String(t.account||'')!==transactionAccountFilter)return false;
  }
  if(transactionCategoryFilter!=='all'&&String(t.category||'Diğer')!==transactionCategoryFilter)return false;
  return true;
 });
 const totalMatches=arr.length;
 const visibleTransactions=arr.slice(0,transactionLimit);
 const groups={}; visibleTransactions.forEach(t=>{(groups[t.date]||(groups[t.date]=[])).push(t)});
 const dates=Object.keys(groups);
 const today=new Date(); today.setHours(0,0,0,0);
 const dayLabel=(d)=>{const x=new Date(d+'T00:00:00');const diff=Math.round((today-x)/86400000);const ds=x.toLocaleDateString('tr-TR',{day:'numeric',month:'long',year:'numeric'});return diff===0?'Bugün • '+ds:diff===1?'Dün • '+ds:ds};
 const search=(q||searchOpen)?'<div class="search"><span class="search-svg">'+sicon('search')+'</span><input id="search" value="'+esc(q)+'" placeholder="İşlem ara..."></div>':'';
 const searchButton='<button class="iconbtn search-trigger" id="openSearch" aria-label="Ara">'+sicon('search')+'</button>';
 const dateFilter='<div class="transaction-date-filter"><label><span>Başlangıç</span><input type="date" id="transactionDateFrom" value="'+esc(transactionDateFrom)+'" aria-label="Başlangıç tarihi"></label><span class="transaction-date-separator">—</span><label><span>Bitiş</span><input type="date" id="transactionDateTo" value="'+esc(transactionDateTo)+'" aria-label="Bitiş tarihi"></label>'+(hasActiveTransactionFilters?'<button type="button" class="transaction-date-clear" data-date-clear>Filtreleri temizle</button>':'')+'</div>';
 const advancedFilters='<div class="transaction-advanced-filters"><label><span>Hesap</span><select id="transactionAccountFilter" aria-label="Hesaba göre filtrele"><option value="all">Tüm hesaplar</option>'+accountOptions.map(name=>'<option value="'+esc(name)+'" '+(transactionAccountFilter===name?'selected':'')+'>'+esc(name)+'</option>').join('')+'</select></label><label><span>Kategori</span><select id="transactionCategoryFilter" aria-label="Kategoriye göre filtrele"><option value="all">Tüm kategoriler</option>'+categoryOptions.map(name=>'<option value="'+esc(name)+'" '+(transactionCategoryFilter===name?'selected':'')+'>'+esc(name)+'</option>').join('')+'</select></label></div>';
 const body=dates.length?dates.map(d=>'<div class="day-title">'+dayLabel(d)+'</div><div class="card list day-list">'+groups[d].map(t=>txRow(t,false)).join('')+'</div>').join(''):(hasActiveTransactionFilters?emptyState('search','Sonuç yok','Arama veya filtreye uygun işlem bulunamadı.'):emptyState('wallet','İşlem geçmişi boş','İlk gelir veya giderini ekleyerek başla.','İşlem Ekle','data-nav="add"'));
 const pager=totalMatches>0&&totalMatches>30?'<div class="transaction-pager">'+(transactionLimit>30?'<button type="button" data-transactions-less>Daha az <span aria-hidden="true">↑</span></button>':'')+(transactionLimit<totalMatches?'<button type="button" data-transactions-more>Daha fazla <span aria-hidden="true">↓</span></button>':'')+'</div>':'';
 const viewSwitch='<div class="transactions-view-switch" role="tablist" aria-label="İşlem bölümü"><button type="button" role="tab" aria-selected="'+(transactionsView==='history'?'true':'false')+'" class="'+(transactionsView==='history'?'active':'')+'" data-transactions-view="history"><span class="transactions-view-icon">'+sicon('transactions')+'</span><span>İşlem Geçmişi</span></button><button type="button" role="tab" aria-selected="'+(transactionsView==='expected'?'true':'false')+'" class="'+(transactionsView==='expected'?'active':'')+'" data-transactions-view="expected"><span class="transactions-view-icon">'+sicon('calendar')+'</span><span>Bekleyen İşlemler</span></button><button type="button" role="tab" aria-selected="'+(transactionsView==='recurring'?'true':'false')+'" class="'+(transactionsView==='recurring'?'active':'')+'" data-transactions-view="recurring"><span class="transactions-view-icon">'+sicon('calendar')+'</span><span>Düzenli Ödemeler</span></button></div>';
 const filterLabels={activity:'Gelir + Gider',income:'Gelir',expense:'Gider',transfer:'Transfer',ys_wallet:'Mutabakat',debt:'Borç',all:'Tüm işlemler'};
 const filterActiveCount=(filter!=='activity'?1:0)+(transactionAccountFilter!=='all'?1:0)+(transactionCategoryFilter!=='all'?1:0)+(transactionDateFrom?1:0)+(transactionDateTo?1:0);
 const filterIcon='<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 5h16l-6.5 7.2v5.1l-3 1.7v-6.8L4 5Z"/></svg>';
 const filterToolbar='<div class="transaction-filter-toolbar"><span class="transaction-filter-current">'+esc(filterLabels[filter]||'Gelir + Gider')+'</span><button type="button" class="transaction-filter-toggle '+(transactionFiltersOpen||filterActiveCount?'active':'')+'" data-toggle-transaction-filters aria-expanded="'+(transactionFiltersOpen?'true':'false')+'">'+filterIcon+'<span>Filtreler</span>'+(filterActiveCount?'<i>'+filterActiveCount+'</i>':'')+'</button></div>';
 const pageTitle=transactionsView==='recurring'?'Düzenli Ödemeler':transactionsView==='expected'?'Bekleyen İşlemler':'İşlemler';
 const pageTop='<div class="header transactions-header"><button class="iconbtn" data-nav="home">‹</button><h1>'+pageTitle+'</h1><div class="transactions-header-actions">'+(transactionsView==='history'?searchButton+filterToolbar:'')+(transactionsView==='history'?'<button type="button" class="desktop-new-transaction" data-nav="add"><span>'+sicon('plus')+'</span>Yeni işlem</button>':'')+'</div></div>';
 if(transactionsView==='recurring'){
  if(!auxiliaryPages){
    if(!auxiliaryPagesLoadPromise){
      auxiliaryPagesLoadPromise=import('./auxiliary-pages.js').then(({createAuxiliaryPages})=>{auxiliaryPages=createAuxiliaryPages(getAuxiliaryPagesApi())}).catch(error=>{console.error('Ek ekranlar yüklenemedi:',error);toast('Düzenli ödemeler şu anda yüklenemiyor.')}).finally(()=>{auxiliaryPagesLoadPromise=null;if(page==='transactions'&&transactionsView==='recurring'&&auxiliaryPages)render(true)});
    }
    return pageTop+viewSwitch+'<div class="empty-state"><div class="empty-ico">'+sicon('calendar')+'</div><h3>Yükleniyor…</h3><p>Düzenli ödemeler hazırlanıyor.</p></div>';
  }
  return pageTop+viewSwitch+auxiliaryPages.recurring(true);
}
 if(transactionsView==='expected')return pageTop+viewSwitch+expectedIncomePage(true);
 const filterPanel='<div class="transaction-filter-panel" '+(transactionFiltersOpen?'':'hidden')+'><div class="seg transaction-filter-seg" aria-label="İşlem türü filtresi"><button class="'+(filter==='activity'?'on':'')+'" data-filter="activity">Gelir + Gider</button><button class="'+(filter==='income'?'on':'')+'" data-filter="income">Gelir</button><button class="'+(filter==='expense'?'on':'')+'" data-filter="expense">Gider</button><button class="'+(filter==='transfer'?'on':'')+'" data-filter="transfer">Transfer</button>'+(hasYsWallet?'<button class="'+(filter==='ys_wallet'?'on':'')+'" data-filter="ys_wallet">YS Cüzdan</button>':'')+'<button class="'+(filter==='debt'?'on':'')+'" data-filter="debt">Borç</button><button class="'+(filter==='all'?'on':'')+'" data-filter="all">Tümü</button></div>'+advancedFilters+dateFilter+'</div>';
 return pageTop+viewSwitch+search+filterPanel+body+pager;
}
function parseMoneyExpression(raw){
 const input=String(raw==null?'':raw).replace(/[₺\s]/g,'').replace(/[×xX]/g,'*').replace(/[÷]/g,'/');
 if(!input)return NaN;
 const tokenPattern=/\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d+(?:[.,]\d+)?|[()+*/-]/gy;
 const tokens=[];let pos=0;
 while(pos<input.length){tokenPattern.lastIndex=pos;const match=tokenPattern.exec(input);if(!match)return NaN;let token=match[0];pos=tokenPattern.lastIndex;
  if(/[0-9]/.test(token)){if(token.includes(','))token=token.replace(/\./g,'').replace(',','.');else if(/^\d{1,3}(?:\.\d{3})+$/.test(token))token=token.replace(/\./g,'');else token=token.replace(',','.');const value=Number(token);if(!Number.isFinite(value))return NaN;tokens.push(value)}else tokens.push(token)}
 let index=0;
 function primary(){const token=tokens[index++];if(token==='+'||token==='-'){const value=primary();return token==='-'?-value:value}if(token==='('){const value=expression();if(tokens[index++]!==')')throw Error('paren');return value}if(typeof token==='number')return token;throw Error('number')}
 function term(){let value=primary();while(tokens[index]==='*'||tokens[index]==='/'){const op=tokens[index++],right=primary();if(op==='/'&&right===0)throw Error('zero');value=op==='*'?value*right:value/right}return value}
 function expression(){let value=term();while(tokens[index]==='+'||tokens[index]==='-'){const op=tokens[index++],right=term();value=op==='+'?value+right:value-right}return value}
 try{const result=expression();if(index!==tokens.length||!Number.isFinite(result))return NaN;return Math.round((result+Number.EPSILON)*100)/100}catch(_){return NaN}
}
function add(){
 const initialType=window.homeAddType||'expense'; const today=localDateISO(); const catList=initialType==='income'?data.categories.income:data.categories.expense; const active=x=>initialType===x?'active':'';
 const activeAccountList=selectableAccounts();
 const transferFromDefault=activeAccountList[0]?.name||'';
 const transferToDefault=activeAccountList.find(account=>account.name!==transferFromDefault)?.name||'';

 return '<div class="add-page"><div class="add-header"><button class="add-back" data-nav="home" aria-label="Geri">‹</button><h1 id="quickAddTitle">İşlem Ekle</h1><span></span></div>'
 +'<div class="type-switch three-types"><button type="button" id="incomeBtn" class="type-btn income-type '+active('income')+'"><span class="type-svg">'+sicon('income')+'</span><b>Gelir</b></button><button type="button" id="expenseBtn" class="type-btn expense-type '+active('expense')+'"><span class="type-svg">'+sicon('expense')+'</span><b>Gider</b></button><button type="button" id="transferBtn" class="type-btn transfer-type '+active('transfer')+'"><span class="type-svg">'+sicon('transfer')+'</span><b>Transfer</b></button></div><button type="button" id="debtBtn" hidden></button>'
 +'<div class="add-form" id="addForm"><div id="normalFields"><label>Tutar</label><div class="amount-field"><span>₺</span><input id="amount" inputmode="decimal" placeholder="0"><small class="amount-expression-hint">Birden fazla tutarı + ile toplayabilirsin</small></div><label>Kategori</label><div class="select-wrap picker-wrap"><span class="field-icon">'+sicon('category')+'</span><select id="category" class="field picker-hidden">'+catList.map(x=>'<option>'+esc(x)+'</option>').join('')+'</select><button type="button" id="categoryPicker" class="picker-trigger field"><span class="picker-value">'+esc(catList[0]||'Kategori seç')+'</span><span class="chevron">›</span></button></div><label>Hesap</label><div class="select-wrap picker-wrap"><span class="field-icon">'+sicon('account')+'</span><select id="account" class="field picker-hidden">'+activeAccountList.map(x=>'<option>'+esc(x.name)+'</option>').join('')+'</select><button type="button" id="accountPicker" class="picker-trigger field"><span class="picker-value">'+esc(activeAccountList[0]?.name||'Hesap seç')+'</span><span class="chevron">›</span></button></div></div>'
 +'<div id="incomePlanFields" class="expected-income-entry" hidden><label>Gelir durumu</label><select id="incomeEntryMode" class="field"><option value="actual">Gerçekleşen gelir · Bakiyeye ekle</option><option value="expected">Beklenen gelir · Henüz bakiyeye ekleme</option></select><small class="expected-income-hint">Beklenen gelir, onaylanana kadar banka ve net bakiyeyi değiştirmez.</small></div>'
 +'<div id="transferFields" class="special-fields" hidden><div class="special-title"><span class="special-ico">'+sicon('transfer')+'</span><div><b>Para transferi</b><small>Hesaplar arasında para taşır; gelir veya gider oluşturmaz.</small></div></div><label>Transfer türü</label><div class="transfer-mode-choice"><button type="button" class="active" data-transfer-mode="between">Hesaplar arası</button><button type="button" data-transfer-mode="withdraw">Nakit çekme</button><button type="button" data-transfer-mode="deposit">Para yatırma</button></div><small class="transfer-mode-hint" id="transferModeHint">Kaynak ve hedef hesapları seçerek transfer yap.</small><label>Nereden</label>'+styledSelectMarkup('fromAccount',activeAccountList.map(x=>x.name),transferFromDefault,'Kaynak hesap seç','account','Hesap seç')+'<label>Nereye</label>'+styledSelectMarkup('toAccount',activeAccountList.map(x=>x.name),transferToDefault,'Hedef hesap seç','account','Hesap seç')+'<label>Tutar</label><div class="amount-field"><span>₺</span><input id="transferAmount" inputmode="decimal" placeholder="0"></div></div>'
 +'<div id="debtFields" class="special-fields" hidden><div class="special-title debt-title"><span class="special-ico">'+sicon('debt')+'</span><div><b>Borç / Alacak</b><small>Verme, alma, tahsilat ve geri ödemeyi ayrı hareketler olarak kaydet.</small></div></div><label>İşlem türü</label><div class="debt-choice"><button type="button" data-debt-kind="verildi" class="active">Borç Verdim</button><button type="button" data-debt-kind="alindi">Borç Aldım</button><button type="button" data-debt-kind="tahsilat">Tahsilat Al</button><button type="button" data-debt-kind="geriOdeme">Geri Ödeme Yap</button></div><div class="debt-action-hint" id="debtActionHint">Para hesabından çıkar; karşı taraf sana borçlanır ve alacağın oluşur.</div><div id="debtCreateFields"><label>Kişi</label><input id="debtPerson" class="field" placeholder="Örn: Kişi adı"></div><div id="debtPaymentFields" hidden><label>İlgili açık kayıt</label>'+styledSelectMarkup('debtTargetRecord',[{value:'',label:'Açık kayıt seç'}],'','İlgili borç / alacak kaydını seç','debt','Açık kayıt seç')+'<small class="debt-target-hint" id="debtTargetHint">Ödeme yapılacak borç / alacak kaydını seç.</small></div><label id="debtAmountLabel">Tutar</label><div class="amount-field"><span>₺</span><input id="debtAmount" inputmode="decimal" placeholder="0"></div><label>Para hareketinin hesabı</label>'+styledSelectMarkup('debtAccount',activeAccountList.map(x=>x.name),activeAccountList[0]?.name||'','Para hareketinin hesabını seç','account','Hesap seç')+'</div>'
 +'<div id="commonFields"><label>Tarih</label><div class="select-wrap date-wrap"><span class="field-icon">'+sicon('calendar')+'</span><input id="txDate" type="hidden" value="'+today+'"><button type="button" id="datePickerBtn" class="field picker-trigger date-trigger"><span class="picker-value" id="datePickerLabel">'+formatDateTR(today)+'</span><span class="chevron">›</span></button></div><label>Açıklama <small>(isteğe bağlı)</small></label><input id="name" class="field description-field" placeholder="Örn: Eylül maaşı"></div><button id="saveTx" class="primary save-tx">Kaydet</button></div></div>'
}

function networth(){
 // Aynı güne ait birden fazla snapshot grafikte sahte dikey sıçrama oluşturmasın.
 // Her gün için en güncel kayıt tutulur; eksik günler tahmin edilerek doldurulmaz.
 const daily=new Map();
 (Array.isArray(data.netWorthHistory)?data.netWorthHistory:[]).forEach((item,index)=>{
  const date=String(item&&item.date||''),value=Number(item&&item.value);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(value))return;
  const previous=daily.get(date);
  const stamp=String(item.updatedAt||'');
  const previousStamp=String(previous&&previous.updatedAt||'');
  if(!previous||stamp>=previousStamp)daily.set(date,{date,value,updatedAt:stamp,_index:index});
 });
 const today=localDateISO();
 const summary=accountBalanceSummary();
 const current=creditRound(summary.net);
 // Bugünün snapshot'ı eski kalmış veya bulut eşitlemesi sonrası eksik olabilir.
 // Grafiğin son noktası her zaman ekranda gösterilen güncel net varlıkla aynı olmalı.
 daily.set(today,{date:today,value:current,updatedAt:new Date().toISOString(),_live:true}); const all=Array.from(daily.values()).sort((a,b)=>a.date.localeCompare(b.date));
 const range=window.netWorthRange||'30',days=range==='7'?7:range==='365'?365:range==='all'?null:30;
 const cutoff=new Date();if(days){cutoff.setHours(0,0,0,0);cutoff.setDate(cutoff.getDate()-days+1)}
 const rangePoints=days?all.filter(x=>new Date(x.date+'T00:00:00')>=cutoff):all;
 // 1 yıllık görünümde her ayın son mevcut snapshot'ını kullan; 7/30 gün ve Tümü günlük kalır.
 const points=range==='365'?Array.from(rangePoints.reduce((map,item)=>{const key=item.date.slice(0,7),prev=map.get(key);if(!prev||item.date>prev.date)map.set(key,item);return map},new Map()).values()):rangePoints;
 const first=points[0],last=points[points.length-1],delta=first&&last?creditRound(Number(last.value)-Number(first.value)):0;
 const selectedDate=/^\d{4}-\d{2}-\d{2}$/.test(netWorthAsOfDate)?netWorthAsOfDate:today,historical=accountBalanceSummaryAsOf(selectedDate);
 const fmt=d=>new Intl.DateTimeFormat('tr-TR',range==='365'?{month:'short',year:'2-digit'}:{day:'numeric',month:'short'}).format(new Date(d+'T00:00:00'));
 let chart='<div class="nw-empty">Günlük geçmiş kayıtları biriktikçe grafik burada görünecek.</div>';
 if(points.length){
  const vals=points.map(x=>Number(x.value)),min=Math.min(0,...vals),max=Math.max(0,...vals),span=max-min||1;
  const coords=points.map((x,i)=>({x:12+(points.length===1?148:i/(points.length-1)*296),y:112-((Number(x.value)-min)/span)*92}));
  const line=coords.map(p=>p.x.toFixed(1)+','+p.y.toFixed(1)).join(' ');
  const area='12,132 '+line+' '+coords[coords.length-1].x.toFixed(1)+',132';chart='<div class="nw-chart-wrap"><svg class="nw-chart" viewBox="0 0 320 142" role="img" aria-label="Net varlık geçmişi"><defs><linearGradient id="nwAreaFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stop-color="#8B78FF" stop-opacity=".34"/><stop offset="100%" stop-color="#35D8C0" stop-opacity=".015"/></linearGradient></defs><path d="M '+area+' Z" fill="url(#nwAreaFill)"/><path d="M '+line+'" fill="none" stroke="#8B78FF" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>'+coords.map((p,i)=>i===coords.length-1?'<circle cx="'+p.x+'" cy="'+p.y+'" r="8" fill="#8B78FF" fill-opacity=".20"/><circle cx="'+p.x+'" cy="'+p.y+'" r="4.5" fill="#C4B8FF" stroke="#0E1D2A" stroke-width="2"/>':'').join('')+'</svg><div class="nw-chart-labels"><span>'+fmt(points[0].date)+'</span><span>'+fmt(points[points.length-1].date)+'</span></div></div>';
 }
 const ranges=[['7','7 Gün'],['30','30 Gün'],['365','1 Yıl'],['all','Tümü']],typeTotals={};
 (data.accounts||[]).filter(a=>isRealAccount(a.name)).forEach(a=>{
  const type=accountTypeOf(a),value=Number(summary.balances[a.name]||0);
  const contribution=type==='credit'?-Math.max(0,(Math.max(0,Number(a.creditLimit)||0)>0?Math.max(0,(Number(a.creditLimit)||0)-value):Math.max(0,-value))):(value>=0?value:-Math.abs(value));
  typeTotals[type]=(typeTotals[type]||0)+contribution;
 });
 if(summary.loanLiability>0)typeTotals.loan=-summary.loanLiability;
 const typeRows=Object.entries(typeTotals).map(([type,value])=>'<div class="report-year-row"><span>'+(type==='loan'?'Banka kredileri':accountTypeLabel(type))+'</span><strong class="'+(value<0?'expense':'')+'">'+money(value)+'</strong><small>'+(value<0?'Borç':'Varlık')+'</small></div>').join('');
 const historicalRows=(data.accounts||[]).filter(a=>isRealAccount(a.name)&&historical.balances[a.name]!==undefined).map(a=>{
  const value=Number(historical.balances[a.name]||0),type=accountTypeOf(a),credit=type==='credit';
  if(credit){
   const limit=creditLimitAtDate(a,selectedDate),debt=creditDebtCore(value,limit);
   return '<div class="report-year-row"><span>'+esc(a.name)+'</span><strong class="'+(debt>0?'expense':'')+'">'+(hide?'••••••':money(debt))+'</strong><small>Limit borcu · '+(hide?'••••••':money(value))+' kullanılabilir / '+(hide?'••••••':money(limit))+' limit</small></div>';
  }
  return '<div class="report-year-row"><span>'+esc(a.name)+'</span><strong class="'+(value<0?'expense':'')+'">'+(hide?'••••••':money(value))+'</strong><small>'+accountTypeLabel(type)+(value<0?' · Eksi bakiye':'')+'</small></div>';
 }).join('');
 const legacyAccounts=(data.accounts||[]).filter(a=>isRealAccount(a.name)&&!/^\d{4}-\d{2}-\d{2}/.test(String(a.createdAt||''))).length;
 const historyNote=legacyAccounts?' '+legacyAccounts+' eski hesabın oluşturulma tarihi kaydedilmediğinden, bu hesapların başlangıç bakiyesi seçilen tarihten önce var kabul edilir.':' Hesap açılış tarihleri kayıtlı olduğu için seçilen tarihten sonra açılan hesaplar dışarıda bırakılır.';
 return '<div class="nw-page"><div class="nw-header"><button class="nw-back" data-nav="profile">‹</button><h1>Net Varlık Geçmişi</h1><span></span></div>'
 +'<section class="nw-hero"><span>Net varlık</span><strong>'+(hide?'••••••':money(current))+'</strong><small>Toplam varlık eksi toplam borç</small></section>'
 +'<section class="networth-breakdown"><div><small>Toplam varlık</small><b>'+(hide?'••••••':money(summary.assets))+'</b></div><div class="liability"><small>Toplam borç / eksi bakiye</small><b>'+(hide?'••••••':money(summary.liabilities))+'</b></div></section>'
 +'<section class="nw-card"><div class="nw-card-head"><b>Net varlık değişimi</b><strong class="'+(delta>=0?'nw-up':'nw-down')+'">'+(first&&last?(delta>0?'+':'')+money(delta):'—')+'</strong></div><div class="nw-ranges">'+ranges.map(([v,l])=>'<button data-networth-range="'+v+'" class="'+(range===v?'active':'')+'">'+l+'</button>').join('')+'</div>'+chart+'</section>'
 +'<section class="nw-card nw-info"><div class="nw-card-head"><b>Tarihe göre hesap bakiyeleri</b><input id="netWorthAsOfDate" class="field" type="date" max="'+today+'" value="'+selectedDate+'" aria-label="Bakiye tarihi"></div>'
 +'<section class="networth-breakdown"><div><small>Varlık</small><b>'+(hide?'••••••':money(historical.assets))+'</b></div><div class="liability"><small>Borç</small><b>'+(hide?'••••••':money(historical.liabilities))+'</b></div></section><div class="report-year-row"><span>Seçilen tarihte net varlık</span><strong class="'+(historical.net<0?'expense':'')+'">'+(hide?'••••••':money(historical.net))+'</strong></div>'
 +'<div class="report-year-list">'+(historicalRows||'<p>Bu tarihte gösterilecek hesap bulunmuyor.</p>')+'</div><p>'+esc('Seçilen tarihteki işlem defteri ve o tarihe kadar geçerli kart limiti esas alınır.')+esc(historyNote)+'</p></section>'
 +'<section class="nw-card nw-info"><b>Hesap türlerine göre dağılım</b>'+(typeRows||'<p>Henüz hesap kaydı yok.</p>')+'</section>'
 +'<section class="networth-net-card"><small>Hesap bakiyelerinin net etkisi</small><strong>'+(hide?'••••••':money(current))+'</strong></section>'
 +'<section class="nw-card nw-info"><b>Geçmiş kayıtları</b><p>Denge her gün açıldığında ve finansal kayıtlar kaydedildiğinde o günün net varlık değeri güncellenir. Borç ve alacak kişisel kayıtları bu hesap toplamına ayrıca eklenmez.</p></section></div>';
}
function analysisCategoryIcon(k){return getCategoryIcon(k)}

function categories(){
 const catType=window.catType||'expense',list=data.categories[catType]||[],kindLabel=catType==='income'?'Gelir':'Gider';
 return '<div class="category-page">'+header('Kategoriler','profile')
 +'<div class="cat-head"><div><b>Kategori yönetimi</b><small>'+list.length+' '+(catType==='income'?'gelir':'gider')+' kategorisi · Sıralamak için tutup sürükle</small></div><button class="cat-add" id="addCategory" data-category-add="'+catType+'"><span>＋</span> '+kindLabel+' kategorisi ekle</button></div>'
 +'<div class="cat-tabs" role="tablist" aria-label="Kategori türü"><button type="button" class="'+(catType==='expense'?'on':'')+'" data-cat-type="expense" role="tab" aria-selected="'+(catType==='expense'?'true':'false')+'">Gider <small>'+((data.categories.expense||[]).length)+'</small></button><button type="button" class="'+(catType==='income'?'on':'')+'" data-cat-type="income" role="tab" aria-selected="'+(catType==='income'?'true':'false')+'">Gelir <small>'+((data.categories.income||[]).length)+'</small></button></div>'
 +'<div class="card cat-list" id="catList">'+(list.length?list.map((x,i)=>'<div class="cat-row" data-cat-name="'+esc(x)+'" data-cat-index="'+i+'"><button type="button" class="cat-drag" aria-label="Sırayı değiştirmek için sürükle" title="Sürükle">⠿</button><span class="caticon">'+getCategoryIcon(x)+'</span><b class="cat-name">'+esc(x)+'</b><button type="button" class="cat-menu-trigger" data-cat-menu="'+esc(x)+'" aria-label="'+esc(x)+' işlemleri">'+sicon('dots')+'</button></div>').join(''):'<div class="cat-empty"><span>'+sicon(catType==='income'?'banknoteUp':'tag')+'</span><b>Henüz '+(catType==='income'?'gelir':'gider')+' kategorisi yok</b><small>Bu listeye özel kategori ekleyerek başlayabilirsin.</small><button type="button" class="cat-empty-add" data-category-empty-add="'+catType+'">＋ '+kindLabel+' kategorisi ekle</button></div>')+'</div></div>';
}
function accountSvg(type){
 const common='viewBox="0 0 24 24" aria-hidden="true"';
 if(type==='cash')return '<svg '+common+'><rect x="3" y="6" width="18" height="12" rx="3"/><circle cx="12" cy="12" r="2.5"/><path d="M6 9h.01M18 15h.01"/></svg>';
 if(type==='bank')return '<svg '+common+'><path d="M3 9h18L12 4 3 9Z"/><path d="M5 10v7M9 10v7M15 10v7M19 10v7M3 19h18"/></svg>';
 if(type==='credit')return '<svg '+common+'><rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M3 9h18M7 14h4"/></svg>';
 if(type==='saving')return '<svg '+common+'><path d="M5 8.5A5.5 5.5 0 0 1 15.5 6 4.5 4.5 0 0 1 19 14H8a4 4 0 0 1-3-5.5Z"/><path d="M9 14v3M13 14v3M7 19h8"/></svg>';
 if(type==='investment')return '<svg '+common+'><path d="M4 19V5M4 19h17"/><path d="m7 15 4-4 3 2 5-7M15 6h4v4"/></svg>';
 if(type==='crypto')return '<svg '+common+'><path d="M12 3v18M8 6.5h6a3 3 0 0 1 0 6H8h7a3 3 0 0 1 0 6H8"/><path d="M7 4v16"/></svg>';
 if(type==='prepaid')return '<svg '+common+'><path d="M6 21V4a2 2 0 0 1 2-2h7v19M6 7h9M15 6h3l2 3v8h-5M9 11h3M9 15h3"/><path d="M18 17v2"/></svg>';
 return '<svg '+common+'><path d="M5 19V10M10 19V6M15 19v-8M20 19V4"/><path d="M4 20h17"/></svg>';
}
function showAccountModal(){
 const html='<div class="settings-modal form-editor-overlay" id="accountModal"><section class="quick-add-sheet form-editor-sheet" role="dialog" aria-modal="true"><div class="form-editor-handle" aria-hidden="true"></div><div class="settings-modal-card goal-modal-card form-editor-card"><div class="picker-title"><span class="picker-modal-icon">'+sicon('card')+'</span><div><h3>Hesap ekle</h3><p>Nakit, banka, kredi kartı, yatırım veya ön ödemeli kart tanımla.</p></div></div><div class="goal-fields"><div class="goal-field"><label>Hesap adı</label><input id="accountName" maxlength="50" placeholder="Örn. Günlük banka"></div><div class="goal-field"><label>Hesap türü</label><select id="accountType" class="account-type-field"><option value="cash">Nakit</option><option value="bank">Banka</option><option value="credit">Kredi kartı</option><option value="saving">Birikim / Vadeli</option><option value="investment">Yatırım</option><option value="crypto">Kripto</option><option value="prepaid">Ön ödemeli kart</option></select><small class="account-type-help" id="accountTypeHelp">Elde bulunan fiziksel nakdi takip eder. Nakit gelirleri artırır; harcamalar ve bankaya yatırılan tutarlar bakiyeyi azaltır.</small></div><label class="account-net-balance-option"><span><b>Net Bakiye kartında göster</b><small>Kapalıysa yalnızca hesap dağılımından gizlenir; toplam Net Bakiye değişmez.</small></span><span class="account-net-switch"><input type="checkbox" id="accountShowInNetBalance" checked><i></i></span></label><div class="goal-field" id="accountOpeningField"><label>Başlangıç bakiyesi</label><input id="accountOpening" inputmode="decimal" placeholder="0"></div><div id="accountCreditFields" hidden><div class="goal-field"><label>Kredi kartı toplam limiti</label><input id="accountCreditLimit" inputmode="decimal" placeholder="Örn. 15000"></div><div class="goal-field"><label>Mevcut kart borcu</label><input id="accountCreditDebt" inputmode="decimal" placeholder="Borç yoksa 0" value="0"></div></div></div><div class="goal-actions"><button class="goal-cancel" id="accountCancel">Vazgeç</button><button class="goal-primary" id="accountSave">Hesabı kaydet</button></div></div></section></div>'
 const m=mountAccessibleModal(html),typeSelect=m.querySelector('#accountType'),openingField=m.querySelector('#accountOpeningField'),creditFields=m.querySelector('#accountCreditFields');
 const balanceInput=document.getElementById('accountOpening'),limitInput=document.getElementById('accountCreditLimit'),debtInput=document.getElementById('accountCreditDebt');
 const accountNameInput=m.querySelector('#accountName'),showInNetBalanceInput=m.querySelector('#accountShowInNetBalance');
 const updateAccountInput=()=>{const credit=typeSelect.value==='credit';openingField.hidden=credit;creditFields.hidden=!credit;const help=m.querySelector('#accountTypeHelp');if(help)help.textContent=accountTypeDescription(typeSelect.value)};
 typeSelect.onchange=updateAccountInput;updateAccountInput();
 document.getElementById('accountCancel').onclick=()=>m.remove();
 document.getElementById('accountSave').onclick=()=>{
  const name=document.getElementById('accountName').value.trim(),type=typeSelect.value;
  const parseAmount=input=>Number(String(input.value||'0').trim().replace(',','.'));
  if(!name){showAlertCard('Hesap adı girin.','Hesap eklenemedi','error');return}
  if((data.accounts||[]).some(a=>String(a.name||'').trim().toLocaleLowerCase('tr-TR')===name.toLocaleLowerCase('tr-TR'))){showAlertCard('Bu isimde bir hesap zaten var.','Hesap eklenemedi','error');return}
  data.accounts=data.accounts||[];
  let account;
  if(type==='credit'){
   const limit=parseAmount(limitInput),debt=parseAmount(debtInput);
   if(!Number.isFinite(limit)||limit<=0){showAlertCard('Kredi kartının toplam limitini sıfırdan büyük girin.','Geçersiz kart limiti','error');return}
   if(!Number.isFinite(debt)||debt<0){showAlertCard('Mevcut kart borcu sıfır veya daha büyük olmalı.','Geçersiz kart borcu','error');return}
   if(debt>limit){showAlertCard('Mevcut kart borcu, toplam kart limitinden büyük olamaz.','Kart borcu limitten fazla','error');return}
   const available=Math.round((limit-debt)*100)/100;
   account={id:'account-'+Date.now(),name,type,createdAt:new Date().toISOString(),creditLimit:limit,creditLimitInitial:limit,creditLimitHistory:[],openingBalance:available,balance:available,creditOpeningBalanceSet:true};
  }else{
   const balance=parseAmount(balanceInput);
   if(!Number.isFinite(balance)||balance<0){showAlertCard('Sıfır veya daha büyük geçerli bir başlangıç bakiyesi girin.','Geçersiz bakiye','error');return}
   account={id:'account-'+Date.now(),name,type,createdAt:new Date().toISOString(),openingBalance:balance,balance};
  }
  account.showInNetBalance=!!showInNetBalanceInput.checked;
  m.remove();
  showBackupGate('Yeni hesap oluşturmadan önce',name+' hesabı oluşturulacak. Mevcut finansal kayıtların korunması için devam etmeden önce yedek alabilirsin.',()=>{
   data.accounts=data.accounts||[];
   if(data.accounts.some(a=>String(a.name||'').trim().toLocaleLowerCase('tr-TR')===name.toLocaleLowerCase('tr-TR'))){showAlertCard('Bu isimde bir hesap zaten var.','Hesap eklenemedi','error');return}
   data.accounts.push(account);save();render();toast('Hesap eklendi.');
  });
 };
 m.onclick=e=>{if(e.target===m)m.remove()};
}
function showAccountEditModal(accountName){
 const account=(data.accounts||[]).find(a=>String(a.name)===String(accountName));if(!account)return;
 const isCredit=accountTypeOf(account)==='credit',limit=Math.max(0,Number(account.creditLimit)||0);
 const html='<div class="settings-modal form-editor-overlay" id="accountEditModal"><section class="quick-add-sheet form-editor-sheet" role="dialog" aria-modal="true"><div class="form-editor-handle" aria-hidden="true"></div><div class="settings-modal-card goal-modal-card form-editor-card"><div class="picker-title"><span class="picker-modal-icon">'+sicon('edit')+'</span><div><h3>Hesabı düzenle</h3><p>Hesap adını ve kredi kartı limitini güncelle.</p></div></div><div class="goal-fields"><div class="goal-field"><label>Hesap adı</label><input id="accountEditName" maxlength="50" value="'+esc(account.name)+'"></div><div class="goal-field"><label>Hesap türü</label><select id="accountEditType" class="account-type-field"><option value="cash">Nakit</option><option value="bank">Banka</option><option value="credit">Kredi kartı</option><option value="saving">Birikim / Vadeli</option><option value="investment">Yatırım</option><option value="crypto">Kripto</option><option value="prepaid">Ön ödemeli kart</option></select></div><label class="account-net-balance-option"><span><b>Net Bakiye kartında göster</b><small>Kapalıysa yalnızca hesap dağılımından gizlenir; toplam Net Bakiye değişmez.</small></span><span class="account-net-switch"><input type="checkbox" id="accountEditShowInNetBalance"' + (isAccountShownInNetBalance(account)?'checked':'') + '><i></i></span></label><div class="goal-field" id="accountEditLimitField" '+(isCredit?'':'hidden')+'><label>Kredi kartı toplam limiti</label><input id="accountEditLimit" inputmode="decimal" value="'+(limit||'')+'" placeholder="Örn. 10000"></div></div><div class="goal-actions"><button class="goal-cancel" id="accountEditCancel">Vazgeç</button><button class="goal-primary" id="accountEditSave">Değişiklikleri kaydet</button></div></div></section></div>'
 const modal=mountAccessibleModal(html),type=modal.querySelector('#accountEditType'),limitField=modal.querySelector('#accountEditLimitField');
 const showInNetBalance=modal.querySelector('#accountEditShowInNetBalance');
 type.value=accountTypeOf(account);type.onchange=()=>{limitField.hidden=type.value!=='credit'};
 document.getElementById('accountEditCancel').onclick=()=>modal.remove();
 document.getElementById('accountEditSave').onclick=()=>{
  const name=document.getElementById('accountEditName').value.trim(),newType=type.value,newLimit=Number(String(document.getElementById('accountEditLimit').value||'0').replace(',','.'));
  const oldType=accountTypeOf(account),oldLimit=Math.max(0,Number(account.creditLimit)||0);
  if(!name){showAlertCard('Hesap adı boş bırakılamaz.','Hesap güncellenemedi','error');return}
  if(newType==='credit'&&(!Number.isFinite(newLimit)||newLimit<=0)){showAlertCard('Kredi kartı limiti sıfırdan büyük olmalı.','Geçersiz kart limiti','error');return}
  if((oldType==='credit')!==(newType==='credit')){showAlertCard('Kredi kartı hesabının türü doğrudan değiştirilemez. Mevcut kart borcu ve limit geçmişi bozulmasın diye yeni hesap oluştur.','Hesap türü değiştirilemedi','error');return}
  if((data.accounts||[]).some(a=>a!==account&&String(a.name||'').trim().toLocaleLowerCase('tr-TR')===name.toLocaleLowerCase('tr-TR'))){showAlertCard('Bu isimde bir hesap zaten var.','Hesap güncellenemedi','error');return}
  const oldName=String(account.name);
  const applyChanges=()=>{
   account.name=name;account.type=newType;
   account.showInNetBalance=!!showInNetBalance.checked;
   if(newType==='credit'&&newLimit!==oldLimit){
    if(account.creditOpeningBalanceSet!==true&&Number(account.openingBalance||0)===0&&Number(account.balance||0)===0){account.openingBalance=oldLimit;account.balance=oldLimit;account.creditOpeningBalanceSet=true;}
    if(account.creditLimitInitial===undefined)account.creditLimitInitial=oldLimit;
    account.creditLimitHistory=Array.isArray(account.creditLimitHistory)?account.creditLimitHistory:[];
    account.creditLimitHistory.push({date:localDateISO(),createdAt:new Date().toISOString(),limit:newLimit,delta:Math.round((newLimit-oldLimit)*100)/100});
    account.creditLimit=newLimit;
   }else if(newType!=='credit')delete account.creditLimit;
   if(oldName!==name){(data.transactions||[]).forEach(t=>{['account','fromAccount','toAccount','sourceAccount','targetAccount'].forEach(k=>{if(t[k]===oldName)t[k]=name})});(data.recurring||[]).forEach(r=>{if(r.account===oldName)r.account=name})}
   save();modal.remove();render();toast('Hesap güncellendi.');
  };
  if(newType==='credit'&&newLimit!==oldLimit){
   const currentAvailable=Number(computedAccountBalances()[oldName]||0),currentDebt=Math.max(0,oldLimit-currentAvailable);
   const nextAvailable=Math.round((currentAvailable+newLimit-oldLimit)*100)/100;
   if(nextAvailable<-.009){
    showBalanceWarning('Kart borcu '+money(currentDebt)+' seviyesinde. Yeni limit '+money(newLimit)+' olduğunda kullanılabilir limit '+money(nextAvailable)+' olacak ve kart limiti aşılacak. Yine de kaydetmek istiyor musun?',applyChanges,'Kart limiti aşılacak');
    return;
   }
  }
  applyChanges();
 };
 modal.onclick=e=>{if(e.target===modal)modal.remove()};
}

function accounts(){
 const summary=accountBalanceSummary(),realAccounts=(data.accounts||[]).filter(a=>isRealAccount(a.name)),accountIssues=accountReferenceIssues();
 const closedAccounts=realAccounts.filter(isAccountClosed),openAccounts=realAccounts.filter(a=>!isAccountClosed(a));
 const ysAccounts=realAccounts.filter(isYsCourierAccount);
 const personalAccounts=openAccounts.filter(a=>!isYsCourierAccount(a));
 const assetAccounts=personalAccounts.filter(a=>accountTypeOf(a)!=='credit'&&Number(summary.balances[a.name]||0)>=0);
 const liabilityAccounts=personalAccounts.filter(a=>accountTypeOf(a)==='credit'||Number(summary.balances[a.name]||0)<0);
 const renderAccountCard=a=>{
  const type=accountTypeOf(a),balance=Number(summary.balances[a.name]||0),credit=type==='credit',closed=isAccountClosed(a);
  const limit=Math.max(0,Number(a.creditLimit)||0),debt=credit?(limit>0?Math.max(0,limit-balance):Math.max(0,-balance)):0;
  const available=credit?Math.max(0,balance):0;
  const sub=closed?'Kart kapatıldı · borç takibi sürüyor':isYsCourierAccount(a)?'Kurye operasyon hesabı':credit?(limit>0?'Kullanılabilir '+money(available)+' / '+money(limit):'Kart limiti tanımlanmamış'):accountTypeLabel(type);
  return '<article class="account '+(closed?'account-is-closed':'')+'" data-account-card="'+esc(String(a.name))+'" data-account-name="'+esc(String(a.name))+'" tabindex="0" role="button" aria-label="'+esc(a.name)+(closed?' kapalı kart':'')+' hesap detayları">'
   +'<span class="account-icon '+type+'">'+accountSvg(type)+'</span>'
   +'<div class="account-copy"><b>'+esc(a.name)+(closed?'<small class="account-status-badge">Kapalı</small>':'')+'</b><span class="account-type-label">'+esc(sub)+'</span></div>'
   +'<div class="account-balance"><strong class="'+((credit||balance<0)?'expense':'')+'">'+money(credit?debt:balance)+'</strong><small>'+(credit?'Kart borcu':balance<0?'Eksi bakiye':'Bakiye')+'</small></div>'
   +'<button type="button" class="account-action more" data-account-menu="'+esc(String(a.name))+'" aria-label="'+esc(a.name)+' hesap işlemleri">'+sicon('dots')+'</button>'
   +'</article>';
 };
 const section=(title,amount,kind,items)=>'<section class="account-group '+kind+'"><div class="account-section-head"><b>'+title+'</b><strong>'+money(amount)+'</strong></div><div class="accounts">'+(items.length?items.map(renderAccountCard).join(''):'<div class="account-empty">Bu bölümde henüz hesap yok.</div>')+'</div></section>';
 const assetTotal=assetAccounts.reduce((sum,a)=>sum+Math.max(0,Number(summary.balances[a.name]||0)),0);
 const liabilityTotal=liabilityAccounts.reduce((sum,a)=>sum+(accountTypeOf(a)==='credit'?Math.max(0,(Number(a.creditLimit)||0)-Number(summary.balances[a.name]||0)):Math.abs(Math.min(0,Number(summary.balances[a.name]||0)))),0);
 const closedTotal=closedAccounts.reduce((sum,a)=>{const value=Number(summary.balances[a.name]||0);return sum+(accountTypeOf(a)==='credit'?creditDebtCore(value,Number(a.creditLimit)||0):Math.max(0,-value))},0);
 return '<div class="account-header">'+header('Hesaplar','profile')+'</div>'
 +'<section class="account-net-hero"><div><small>TOPLAM NET VARLIK</small><strong>'+money(summary.net)+'</strong><span>Toplam varlıklar − borçlar</span></div><span class="account-net-icon">'+sicon('chart')+'</span></section>'
 +'<div class="account-summary-grid"><div><small>Toplam varlık</small><b>'+money(summary.assets)+'</b></div><div class="liability"><small>Kredi kartı mevcut borcu</small><b>'+money(summary.creditCardDebt)+'</b></div><div class="liability"><small>Diğer borçlar</small><b>'+money(summary.otherLiabilities)+'</b></div></div>'
 +'<details class="account-liability-compact"><summary><span class="account-liability-summary-title"><b>Borçlarım</b><small>Kaynak dökümü · '+(summary.ysWalletIncluded?'YS Cüzdan dahil':'YS Cüzdan hariç')+'</small></span><strong>'+money(summary.otherLiabilities)+'</strong><span class="account-liability-chevron" aria-hidden="true">⌄</span></summary>'
 +'<div class="account-liability-details"><div class="account-liability-row"><span>Banka kredileri</span><b>'+money(summary.loanPrincipalLiability)+'</b></div>'
 +'<div class="account-liability-row"><span>Yapılandırma planları</span><b>'+money(summary.restructuringLiability)+'</b></div>'
 +'<div class="account-liability-row"><span>Kişisel ödenecek borçlar</span><b>'+money(summary.personalPayables)+'</b></div>'
 +'<div class="account-liability-row"><span>Diğer hesaplardaki eksi bakiyeler</span><b>'+money(summary.otherAccountLiabilities)+'</b></div>'
 +'<div class="account-liability-row"><span>YS Cüzdan eksi bakiye</span><b>'+money(summary.ysWalletLiability)+'</b></div>'
 +'<div class="account-liability-row account-liability-info"><span>Gelecek kart taksitleri · bilgi</span><b>'+money(summary.cardScheduleFuture)+'</b></div>'
 +'<small class="account-liability-note">Gelecek taksitler Net Varlık toplamına eklenmez; mevcut kart borcuyla mükerrer sayılmaz.</small>'
 +'<button type="button" class="account-credit-open" data-nav="creditCenter">Kredi detayları ve ödeme planları <span aria-hidden="true">›</span></button></div></details>'
 +'<section class="account-ys-compact"><span><b>YS Cüzdan mutabakatı</b><small>'+(summary.ysWalletIncluded?'Net Varlık hesabına dahil':'Net Varlık hesabına dahil değil')+'</small></span><strong class="'+(summary.ysWalletBalance<0?'negative':'')+'">'+money(summary.ysWalletBalance)+'</strong></section>'
 +accountReferenceIssuesMarkup(accountIssues,realAccounts.length)
 +'<div class="account-section-head account-main-head"><b>Hesaplarım <small>'+realAccounts.length+' hesap · '+openAccounts.length+' açık · '+closedAccounts.length+' kapalı</small></b></div>'
 +section('Varlık hesapları',assetTotal,'account-assets',assetAccounts)
 +(ysAccounts.length?section('Özel Cüzdan',ysAccounts.reduce((sum,a)=>sum+Number(summary.balances[a.name]||0),0),'account-operations',ysAccounts):'')
 +section('Borç ve eksi bakiyeler',liabilityTotal,'account-liabilities',liabilityAccounts)
 +(closedAccounts.length?section('Kapalı hesaplar',closedTotal,'account-closed',closedAccounts):'')
 +'<section class="account-actions-panel" aria-label="Hesap işlemleri"><div class="account-actions-head"><b>Hesap İşlemleri</b><span aria-hidden="true">→</span></div><div class="account-actions-grid"><button type="button" class="account-action-tile" id="accountActionAdd"><span class="account-action-icon add">'+sicon('plus')+'</span><b>Hesap ekle</b></button><button type="button" class="account-action-tile" id="accountActionTransfer"><span class="account-action-icon transfer">'+sicon('transfer')+'</span><b>Transfer</b></button><button type="button" class="account-action-tile" id="accountActionAnalysis"><span class="account-action-icon analysis">'+sicon('chart')+'</span><b>Hesap analizi</b></button></div></section>'
 +'<button type="button" class="account-info-trigger" id="accountInfoTrigger">'+sicon('info')+' Hesap ve kredi kartı bakiyesi nasıl hesaplanır?</button>';
}
function showAccountInfoModal(){
 const html='<div class="settings-modal account-modal-overlay" id="accountInfoModal"><section class="settings-modal-card account-info-card" role="dialog" aria-modal="true"><div class="account-info-title">'+sicon('info')+'<h3>Hesap bakiyeleri</h3></div><p><b>Toplam varlık:</b> Nakit, banka, birikim, yatırım ve diğer pozitif hesap bakiyelerinin toplamıdır.</p><p><b>Kredi kartı:</b> Kullanılmayan kart limiti varlık sayılmaz. Kart borcu, toplam limitten kullanılabilir limit çıkarılarak hesaplanır ve net varlıktan düşülür.</p><p><b>Diğer borç:</b> Negatif hesap bakiyeleri borç olarak değerlendirilir.</p><p><b>Çifte gider önleme:</b> Daha önce gider kaydedilmiş kart alışverişinin kart borcu ödemesi ayrıca gider sayılmaz; ödeme hesaplar arasında transfer olarak kaydedilmelidir.</p><button type="button" class="account-action-cancel" id="accountInfoClose">Anladım</button></section></div>';
 const modal=mountAccessibleModal(html);modal.querySelector('#accountInfoClose').onclick=()=>modal.remove();modal.onclick=e=>{if(e.target===modal)modal.remove()};
}
function fuelCardAnalytics(accountName){
 const transactions=Array.isArray(data.transactions)?data.transactions:[];
 const account=(data.accounts||[]).find(a=>String(a.name)===String(accountName));
 const accountKeys=new Set([accountName,account&&account.id].filter(value=>value!==undefined&&value!==null).map(String));
 const belongsToAccount=tx=>accountKeys.has(String(tx&&tx.account||''))||accountKeys.has(String(tx&&tx.accountId||''))||accountKeys.has(String(tx&&tx.accountName||''));
 const expenses=transactions.filter(tx=>tx&&tx.type==='expense'&&belongsToAccount(tx)&&Number.isFinite(Number(tx.amount))&&Math.abs(Number(tx.amount))>0);
 const expenseById=new Map(expenses.map(tx=>[String(tx.id),tx]));
 const refundByExpense=new Map();
 transactions.forEach(tx=>{
  if(!tx||tx.type!=='refund'||!tx.refundOfTransactionId)return;
  const key=String(tx.refundOfTransactionId);
  if(!expenseById.has(key))return;
  refundByExpense.set(key,(refundByExpense.get(key)||0)+Math.max(0,Number(tx.amount)||0));
 });
 const byDate={},countByDate={};
 expenses.forEach(tx=>{
  const date=String(tx.date||'').slice(0,10);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date))return;
  const gross=Math.abs(Number(tx.amount)||0);
  const refunded=Math.min(gross,refundByExpense.get(String(tx.id))||0);
  const net=Math.max(0,Math.round((gross-refunded)*100)/100);
  byDate[date]=(byDate[date]||0)+net;
  countByDate[date]=(countByDate[date]||0)+1;
 });
 const today=new Date();today.setHours(12,0,0,0);
 const monday=new Date(today);monday.setDate(monday.getDate()-((monday.getDay()+6)%7));
 const toISO=date=>date.getFullYear()+'-'+String(date.getMonth()+1).padStart(2,'0')+'-'+String(date.getDate()).padStart(2,'0');
 const weeks=[];
 for(let i=4;i>=1;i--){
  const from=new Date(monday);from.setDate(from.getDate()-7*i);
  const to=new Date(from);to.setDate(to.getDate()+6);
  const fromKey=toISO(from),toKey=toISO(to);
  let total=0,transactionCount=0;
  Object.entries(byDate).forEach(([date,value])=>{
   if(date>=fromKey&&date<=toKey){total+=value;transactionCount+=countByDate[date]||0}
  });
  weeks.push({from:fromKey,to:toKey,total:Math.round(total*100)/100,transactionCount});
 }
 const total4=Math.round(weeks.reduce((sum,week)=>sum+week.total,0)*100)/100;
 const weeklyAverage=total4/4;
 const dailyAverage=total4/28;
 const summary=accountBalanceSummary(),balance=Number(summary.balances[accountName]||0);
 const daysLeft=dailyAverage>0?Math.max(0,balance)/dailyAverage:null;
 const loadedPerWeek=2000;
 const weeksWithData=weeks.filter(week=>week.transactionCount>0).length;
 return {weeks,total4,weeklyAverage,dailyAverage,balance,daysLeft,loadedPerWeek,weeklyDifference:loadedPerWeek-weeklyAverage,weeksWithData};
}

function showYsReconciliationModal(accountName){
 const ysAccount=(data.accounts||[]).find(a=>isYsCourierAccount(a)&&(!accountName||String(a.name)===String(accountName)));
 const cashAccount=(data.accounts||[]).find(a=>String(a.name||'').trim().toLocaleLowerCase('tr-TR')==='ys nakit');
 if(!ysAccount){showAlertCard('Önce YS Cüzdan hesabını oluştur.','YS Cüzdan gerekli','error');return}
 if(!cashAccount){showAlertCard('YS Nakit hesabı bulunamadı.','YS Nakit hesabı gerekli','error');return}
 const balanceBefore=Number(computedAccountBalances()[ysAccount.name]||0);
 const html='<div class="settings-modal ys-reconcile-overlay" id="ysReconcileModal"><section class="settings-modal-card ys-reconcile-card" role="dialog" aria-modal="true" aria-labelledby="ysReconcileTitle"><div class="ys-reconcile-head"><span class="ys-reconcile-icon">'+sicon('bike')+'</span><div><h3 id="ysReconcileTitle">Müşteri Nakit Tahsilatı</h3><p>Önceki YS Cüzdan bakiyesi artı veya eksi olabilir. Tahsilat sonrası pozitif kalan bakiye, fiziksel nakitle birlikte YS Nakit’e aktarılır.</p></div><button type="button" class="account-detail-close" id="ysReconcileClose" aria-label="Kapat">×</button></div><div class="ys-reconcile-account"><span>İşlem öncesi YS Cüzdanı</span><b>'+money(balanceBefore)+'</b></div><label for="ysPhysicalCash">Müşteriden aldığın fiziksel nakit</label><div class="ys-reconcile-input"><span>₺</span><input id="ysPhysicalCash" inputmode="decimal" placeholder="Örn. 700,00" autocomplete="off"></div><label for="ysPlatformCash">YS uygulamasında cüzdandan düşülen tutar</label><div class="ys-reconcile-input"><span>₺</span><input id="ysPlatformCash" inputmode="decimal" placeholder="Örn. 686,99" autocomplete="off"></div><small class="ys-reconcile-help">YS Cüzdanın önceki bakiyesi her zaman hesaba katılır. İşlem sonrası pozitif kalan tutar YS Cüzdan’dan YS Nakit’e aktarılır; negatif kalan tutar YS Cüzdan’da borç olarak kalır. Pozitif fiziksel nakit farkı Bahşiş Kutusu’nda ayrıca izlenir.</small><div class="ys-reconcile-preview" id="ysReconcilePreview"></div><label for="ysReconcileDate">İşlem tarihi</label><input id="ysReconcileDate" class="field" type="date" value="'+localDateISO()+'"><label for="ysReconcileNote">Açıklama <small>(isteğe bağlı)</small></label><input id="ysReconcileNote" class="field" maxlength="100" placeholder="Örn. Akşam kurye tahsilatları"><div class="ys-reconcile-footnote">YS Nakit’e fiziksel nakdin tamamı ve varsa işlem sonrası pozitif YS Cüzdan bakiyesi eklenir. Pozitif kalan tutar YS Cüzdan’dan düşülerek ayrı transfer kaydı oluşturulur; aynı bakiye iki hesapta sayılmaz. Bahşiş farkı ayrıca Bahşiş Kutusu’nda bekler.</div><div class="ys-reconcile-actions"><button type="button" class="goal-cancel" id="ysReconcileCancel">Vazgeç</button><button type="button" class="goal-primary" id="ysReconcileSave" disabled>Tahsilatı kaydet</button></div></section></div>';
 const modal=mountAccessibleModal(html);
 const physicalInput=modal.querySelector('#ysPhysicalCash'),platformInput=modal.querySelector('#ysPlatformCash'),dateInput=modal.querySelector('#ysReconcileDate'),preview=modal.querySelector('#ysReconcilePreview'),saveButton=modal.querySelector('#ysReconcileSave');
 const calculate=()=>{
  const physical=parseMoneyInput(physicalInput.value),platform=parseMoneyInput(platformInput.value),valid=Number.isFinite(physical)&&Number.isFinite(platform)&&physical>0&&platform>0&&!!dateInput.value;
  const difference=valid?roundMoney(physical-platform):0,tip=valid&&difference>0.009?difference:0;
  const balanceAfter=valid?roundMoney(balanceBefore-platform):balanceBefore;
  const positiveCarry=valid?roundMoney(Math.max(0,balanceAfter)):0;
  const finalWalletBalance=roundMoney(balanceAfter-positiveCarry);
  const ysCashIncoming=valid?roundMoney(physical+positiveCarry):0;
  preview.innerHTML='<div class="ys-reconcile-preview-line"><span>YS bakiyesi (önce)</span><b>'+money(balanceBefore)+'</b></div><div class="ys-reconcile-preview-line"><span>YS Cüzdanından düşülen</span><b class="negative">−'+money(valid?platform:0)+'</b></div><div class="ys-reconcile-preview-line"><span>Fiziksel nakit</span><b class="positive">+'+money(valid?physical:0)+'</b></div><div class="ys-reconcile-preview-line"><span>Fiziksel nakit farkı / Bahşiş</span><b class="'+(difference<-.009?'negative':'positive')+'">'+(difference>.009?'+':difference<-.009?'−':'')+money(Math.abs(difference))+'</b></div><div class="ys-reconcile-preview-line"><span>Tahsilat sonrası YS Cüzdanı</span><b class="'+(balanceAfter<0?'negative':'positive')+'">'+money(balanceAfter)+'</b></div><div class="ys-reconcile-preview-line"><span>Pozitif bakiye → YS Nakit</span><b class="positive">+'+money(positiveCarry)+'</b></div><div class="ys-reconcile-preview-result"><small>YS NAKİT’E TOPLAM GİRİŞ</small><strong>'+money(ysCashIncoming)+'</strong><span>İşlem sonrası YS Cüzdanı: '+money(finalWalletBalance)+'</span></div>';
  saveButton.disabled=!valid;
  return{valid,physical,platform,difference,tip,balanceAfter,positiveCarry,finalWalletBalance,ysCashIncoming};
 };
 [physicalInput,platformInput,dateInput].forEach(input=>{input.addEventListener('input',calculate);input.addEventListener('change',calculate)});
 const close=()=>modal.remove();modal.querySelector('#ysReconcileClose').onclick=close;modal.querySelector('#ysReconcileCancel').onclick=close;
 saveButton.onclick=()=>{
  const result=calculate(),date=dateInput.value;
  if(!result.valid){showAlertCard('Fiziksel nakit ve YS düşüş tutarlarını sıfırdan büyük gir.','Tutarları kontrol et','error');return}
  const reconciliationId='ysrec-'+Date.now()+'-'+Math.random().toString(36).slice(2,8),time=new Date().toLocaleTimeString('tr-TR',{hour:'2-digit',minute:'2-digit'}),note=modal.querySelector('#ysReconcileNote').value.trim(),createdAt=new Date().toISOString();
  const walletTransaction={id:'ys-wallet-'+reconciliationId,type:'ys_wallet',name:'Müşteri Nakit Tahsilatı',category:'Müşteri Tahsilatı',amount:-roundMoney(result.platform),date,time,account:String(ysAccount.name),ysWalletAction:'customer_collection',physicalCash:roundMoney(result.physical),ysCashAmount:roundMoney(result.platform),cashDifference:roundMoney(result.difference),companyAppliedAmount:0,mainCashIncome:0,ysCashAccountName:String(cashAccount.name),ysCashImpact:roundMoney(result.physical),ysPhysicalCashToCash:true,ysBalanceBefore:balanceBefore,ysBalanceAfter:result.balanceAfter,ysBalanceFinalAfter:result.finalWalletBalance,ysPositiveBalanceTransferred:result.positiveCarry,reconciliationId,ysReconciliationId:reconciliationId,note,createdAt};
  data.transactions.unshift(walletTransaction);
  let positiveSweep=null;
  if(result.positiveCarry>0.009){
   positiveSweep=normalizeTransfer({id:'ys-positive-sweep-'+reconciliationId,type:'transfer',name:'Pozitif YS Cüzdan Bakiyesi → YS Nakit',category:'YS Cüzdan Aktarımı',amount:0,transferAmount:result.positiveCarry,date,time,account:String(cashAccount.name),fromAccount:String(ysAccount.name),toAccount:String(cashAccount.name),sourceAccount:String(ysAccount.name),targetAccount:String(cashAccount.name),ysPositiveBalanceSweep:true,ysReconciliationId:reconciliationId,reconciliationId,note:'Müşteri tahsilatı sonrası pozitif kalan YS Cüzdan bakiyesi',createdAt:new Date(Date.parse(createdAt)+1).toISOString()});
   const integrity=validateTransferIntegrity(positiveSweep);
   if(!integrity.ok){data.transactions=data.transactions.filter(t=>t!==walletTransaction);showAlertCard(integrity.issues.join(' · '),'Pozitif bakiye aktarımı doğrulanamadı','error');return}
   data.transactions.unshift(positiveSweep);
  }
  save();close();filter='ys_wallet';transactionsView='history';nav('transactions');
  toast('Tahsilat kaydedildi. YS Nakit’e '+money(result.ysCashIncoming)+' aktarıldı.'+(result.positiveCarry>0.009?' Pozitif YS bakiyesi '+money(result.positiveCarry)+' cüzdandan düşüldü.':'')+' Bahşiş Kutusu’na '+money(Math.max(0,result.difference))+' eklendi.');
 };
 modal.onclick=e=>{if(e.target===modal)close()};calculate();
}
function showYsTipTransferModal(){
 const ysCash=ysNakitAccount(),mainCash=anaNakitAccount();
 if(!ysCash||!mainCash){showAlertCard('YS Nakit veya Ana Nakit hesabı bulunamadı.','Hesap gerekli','error');return}
 const available=ysTipTransferableBalance();if(!(available>0)){showAlertCard('Aktarılabilecek bahşiş bulunmuyor. Yeni tahsilatlardan sonra tekrar deneyebilirsin.','Bahşiş Kutusu boş','info');return}
 const today=localDateISO(),id='ystip-'+Date.now()+'-'+Math.random().toString(36).slice(2,8);
 const html='<div class="settings-modal ys-reconcile-overlay" id="ysTipTransferModal"><section class="settings-modal-card ys-reconcile-card ys-tip-transfer-card" role="dialog" aria-modal="true" aria-labelledby="ysTipTransferTitle"><div class="ys-reconcile-head"><span class="ys-reconcile-icon">'+sicon('sparkles')+'</span><div><h3 id="ysTipTransferTitle">Bahşiş Kutusu</h3><p>Biriken bahşişini Ana Nakit’e aktar.</p></div><button type="button" class="account-detail-close" id="ysTipTransferClose" aria-label="Kapat">×</button></div><div class="ys-reconcile-account"><span>Aktarılabilir bahşiş</span><b>'+money(available)+'</b></div><label for="ysTipTransferAmount">Aktarılacak tutar</label><div class="ys-reconcile-input"><span>₺</span><input id="ysTipTransferAmount" inputmode="decimal" value="'+String(available.toFixed(2)).replace('.',',')+'" autocomplete="off"></div><label for="ysTipTransferDate">İşlem tarihi</label><input id="ysTipTransferDate" class="field" type="date" value="'+today+'"><label for="ysTipTransferNote">Açıklama <small>(isteğe bağlı)</small></label><input id="ysTipTransferNote" class="field" maxlength="100" value="Bahşiş Kutusu → Ana Nakit"><div class="ys-reconcile-preview" id="ysTipTransferPreview"></div><div class="ys-reconcile-footnote">YS Nakit değişmez. Bahşiş Kutusu azalır ve Ana Nakit aynı tutarda artar. YS Cüzdan değişmez. Kısmi aktarım yapabilirsin.</div><div class="ys-reconcile-actions"><button type="button" class="goal-cancel" id="ysTipTransferCancel">Vazgeç</button><button type="button" class="goal-primary" id="ysTipTransferSave">Ana Nakit’e aktar</button></div></section></div>';
 const modal=mountAccessibleModal(html),amountInput=modal.querySelector('#ysTipTransferAmount'),dateInput=modal.querySelector('#ysTipTransferDate'),noteInput=modal.querySelector('#ysTipTransferNote'),preview=modal.querySelector('#ysTipTransferPreview'),saveButton=modal.querySelector('#ysTipTransferSave');
 const close=()=>modal.remove();modal.querySelector('#ysTipTransferClose').onclick=close;modal.querySelector('#ysTipTransferCancel').onclick=close;
 let latest=null;const calculate=()=>{const amount=parseMoneyInput(amountInput.value),currentAvailable=ysTipTransferableBalance(),valid=Number.isFinite(amount)&&amount>0.009&&amount<=currentAvailable+0.009&&!!dateInput.value;latest={valid,amount:valid?roundMoney(amount):0,currentAvailable};preview.innerHTML='<div class="ys-reconcile-preview-line"><span>YS Nakit bakiyesi (değişmez)</span><b>'+money(Number(computedAccountBalances()[ysCash.name]||0))+'</b></div><div class="ys-reconcile-preview-line"><span>YS Nakit’ten çıkacak</span><b>₺0,00</b></div><div class="ys-reconcile-preview-line"><span>Ana Nakit’e eklenecek</span><b class="positive">+'+money(latest.amount)+'</b></div><div class="ys-reconcile-preview-result"><small>AKTARIM SONRASI BAHŞİŞ</small><strong>'+money(Math.max(0,currentAvailable-latest.amount))+'</strong></div>';saveButton.disabled=!valid;return latest};
 [amountInput,dateInput].forEach(input=>{input.addEventListener('input',calculate);input.addEventListener('change',calculate)});
 saveButton.onclick=()=>{const result=calculate();if(!result.valid){showAlertCard('Aktarım tutarı mevcut bahşiş bakiyesini aşamaz.','Tutarı kontrol et','error');return}const date=dateInput.value,time=new Date().toLocaleTimeString('tr-TR',{hour:'2-digit',minute:'2-digit'}),note=noteInput.value.trim();data.transactions.unshift({id,type:'income',name:'Bahşiş Kutusu → Ana Nakit',category:'Bahşiş',amount:result.amount,date,time,account:String(mainCash.name),ysTipTransfer:true,transferAmount:result.amount,ysTipTransferId:id,note,createdAt:new Date().toISOString()});save();close();render(true);toast(money(result.amount)+' Ana Nakit’e aktarıldı.');};
 amountInput.addEventListener('blur',calculate);calculate();modal.onclick=e=>{if(e.target===modal)close()};
}
function showYsCashCycleTransferModal(){
 const ysCash=ysNakitAccount(),mainCash=anaNakitAccount();
 if(!ysCash||!mainCash){showAlertCard('YS Nakit veya Ana Nakit hesabı bulunamadı.','Hesap gerekli','error');return}
 const available=roundMoney(Number(computedAccountBalances()[ysCash.name]||0));
 if(!(available>0.009)){showAlertCard('YS Nakit hesabında aktarılabilir pozitif bakiye bulunmuyor.','Aktarım yapılamadı','info');return}
 const wallet=(data.accounts||[]).find(isYsCourierAccount),walletBalance=wallet?Number(computedAccountBalances()[wallet.name]||0):0;
 const today=localDateISO(),amount=available,id='ys-cash-close-'+Date.now()+'-'+Math.random().toString(36).slice(2,8);
 const html='<div class="settings-modal ys-reconcile-overlay" id="ysCashCycleTransferModal"><section class="settings-modal-card ys-reconcile-card" role="dialog" aria-modal="true" aria-labelledby="ysCashCycleTransferTitle"><div class="ys-reconcile-head"><span class="ys-reconcile-icon">'+sicon('arrow-left-right')+'</span><div><h3 id="ysCashCycleTransferTitle">YS Nakit → Ana Nakit</h3><p>Fiziksel nakit döngüsünü tam bakiye transferiyle kapat.</p></div><button type="button" class="account-detail-close" id="ysCashCycleTransferClose" aria-label="Kapat">×</button></div><div class="ys-reconcile-preview"><div class="ys-reconcile-preview-line"><span>YS Nakit mevcut bakiye</span><b>'+money(available)+'</b></div><div class="ys-reconcile-preview-line"><span>YS Nakit’ten çıkacak</span><b class="negative">−'+money(amount)+'</b></div><div class="ys-reconcile-preview-line"><span>Ana Nakit’e eklenecek</span><b class="positive">+'+money(amount)+'</b></div><div class="ys-reconcile-preview-result"><small>TRANSFER SONRASI YS NAKİT</small><strong>₺0,00</strong><span>YS Cüzdan bakiyesi değişmez: '+money(walletBalance)+'</span></div></div><label for="ysCashCycleTransferDate">İşlem tarihi</label><input id="ysCashCycleTransferDate" class="field" type="date" value="'+today+'"><label for="ysCashCycleTransferNote">Açıklama <small>(isteğe bağlı)</small></label><input id="ysCashCycleTransferNote" class="field" maxlength="100" value="YS Nakit → Ana Nakit dönem kapanışı"><div class="ys-reconcile-footnote">Bu işlem tek bir çift taraflı transfer oluşturur. YS Nakit azalır, Ana Nakit aynı tutarda artar. YS Cüzdan ve Bahşiş Kutusu değişmez.</div><div class="ys-reconcile-actions"><button type="button" class="goal-cancel" id="ysCashCycleTransferCancel">Vazgeç</button><button type="button" class="goal-primary" id="ysCashCycleTransferSave">Tamamını aktar</button></div></section></div>';
 const modal=mountAccessibleModal(html),dateInput=modal.querySelector('#ysCashCycleTransferDate'),noteInput=modal.querySelector('#ysCashCycleTransferNote');
 const close=()=>modal.remove();modal.querySelector('#ysCashCycleTransferClose').onclick=close;modal.querySelector('#ysCashCycleTransferCancel').onclick=close;
 modal.querySelector('#ysCashCycleTransferSave').onclick=()=>{
  const date=dateInput.value,current=roundMoney(Number(computedAccountBalances()[ysCash.name]||0));
  if(!date){toast('İşlem tarihini seç.');return}
  if(Math.abs(current-amount)>0.009){modal.remove();render(true);toast('YS Nakit bakiyesi değişti. Yeni tutarı kontrol ederek tekrar aktar.');return}
  const now=new Date().toISOString(),time=new Date().toLocaleTimeString('tr-TR',{hour:'2-digit',minute:'2-digit'});
  const raw={id,type:'transfer',name:'YS Nakit → Ana Nakit',category:'YS Nakit Aktarımı',amount:0,transferAmount:amount,date,time,account:String(mainCash.name),fromAccount:String(ysCash.name),toAccount:String(mainCash.name),sourceAccount:String(ysCash.name),targetAccount:String(mainCash.name),ysCashCycleClose:true,note:noteInput.value.trim(),createdAt:now};
  const transaction=normalizeTransfer(raw),integrity=validateTransferIntegrity(transaction);
  if(!integrity.ok){showAlertCard(integrity.issues.join(' · '),'Transfer bütünlüğü','error');return}
  data.transactions.unshift(transaction);save();close();render(true);toast(money(amount)+' Ana Nakit’e aktarıldı. YS Nakit döngüsü kapandı.');
 };
 modal.onclick=e=>{if(e.target===modal)close()};
}
function openYsMutabakatResetModal(){
 const ysCash=ysNakitAccount(),ysWallet=(data.accounts||[]).find(isYsCourierAccount);
 if(!ysCash||!ysWallet){showAlertCard('YS Nakit ve YS Cüzdan hesapları bulunamadı.','Hesap gerekli','error');return}
 const options={ysCashAccountName:String(ysCash.name),ysWalletAccountName:String(ysWallet.name)};
 const current=Array.isArray(data.transactions)?data.transactions:[];
 const ysRoots=current.filter(t=>isYsReconciliationTransactionCore(t,options));
 const ids=new Set(ysRoots.map(t=>String(t.ysReconciliationId||t.reconciliationId||'')).filter(Boolean));
 const remove=t=>isYsReconciliationTransactionCore(t,options)||ids.has(String(t&& (t.ysReconciliationId||t.reconciliationId)||''));
 const removalCount=current.filter(remove).length;
 const periodCount=(data.reconciliationPeriods||[]).length+(data.reconciliationDrafts||[]).length+(data.currentReconciliation?1:0);
 const html='<div class="settings-modal recon-modal" id="ysMutabakatResetModal"><section class="settings-modal-card" role="dialog" aria-modal="true" aria-labelledby="ysMutabakatResetTitle"><div class="recon-modal-head"><span>'+sicon('trash-2')+'</span><div><h3 id="ysMutabakatResetTitle">YS Mutabakatını sıfırla</h3><p>Yeni operasyon döngüsünü boş hesaplarla başlat.</p></div><button type="button" data-ys-reset-close>×</button></div><div class="recon-reset-summary"><b>'+removalCount+' eski YS hareketi</b><span>'+periodCount+' dönem/taslak kaydı temizlenecek.</span></div><p class="recon-modal-tip">YS Cüzdan, YS Nakit, müşteri tahsilatları, para yatırmalar, mahsuplaşmalar, Bahşiş Kutusu aktarımları ve YS Nakit → Ana Nakit transfer geçmişi silinir. İki YS hesabı ₺0,00 açılışla başlar. Ana Nakit’in YS kaynaklı eski transfer ve bahşiş girişleri de kaldırılır; diğer kişisel gelir, gider, banka, borç ve kredi kayıtları korunur. Bu işlem için yedeğin hazır olmalı.</p><div class="recon-modal-actions"><button type="button" class="secondary" data-ys-reset-close>Vazgeç</button><button type="button" class="danger" id="ysMutabakatResetConfirm">YS verilerini temizle</button></div></section></div>';
 const modal=mountAccessibleModal(html),close=()=>modal.remove();
 modal.querySelectorAll('[data-ys-reset-close]').forEach(b=>b.onclick=close);
 modal.querySelector('#ysMutabakatResetConfirm').onclick=()=>{
  const now=new Date().toISOString(),transactions=Array.isArray(data.transactions)?data.transactions:[];
  const linkedRoots=transactions.filter(t=>isYsReconciliationTransactionCore(t,options));
  const linkedIds=new Set(linkedRoots.map(t=>String(t.ysReconciliationId||t.reconciliationId||'')).filter(Boolean));
  data.transactions=transactions.filter(t=>!isYsReconciliationTransactionCore(t,options)&&!linkedIds.has(String(t&& (t.ysReconciliationId||t.reconciliationId)||'')));
  data.reconciliationPeriods=[];data.reconciliationDrafts=[];data.currentReconciliation=null;
  (data.accounts||[]).forEach(a=>{
   if(isYsCourierAccount(a)||String(a.name||'')===String(ysCash.name)){
    a.openingBalance=0;a.balance=0;
    ['cashBalanceReconciliationHistory','balanceReconciliationHistory','cashBalanceReconciledAt','cashBalanceReconciledValue','balanceReconciledAt','balanceReconciledValue'].forEach(key=>delete a[key]);
    if(String(a.name||'')===String(ysCash.name)){
     a.ysCashLedgerStartAt=now;a.ysCashLegacyTipStartAt=now;a.ysCashLedgerResetVersion=2;
    }
   }
  });
  data.settings=data.settings||{};data.settings.ysMutabakatModelVersion=2;
  reconciliationPreset='week';reconciliationCustomFrom='';reconciliationCustomTo='';reconciliationFilter='all';reconciliationMobileTab='system';
  save({skipNetWorthSnapshot:true});close();render(true);
  toast('Eski YS mutabakat verileri temizlendi. YS Nakit ve YS Cüzdan ₺0,00 ile yeni döngüye hazır.');
 };
 modal.onclick=e=>{if(e.target===modal)close()};
}
function showYsReconciliationEditModal(transaction){
 const key=String(transaction.ysReconciliationId||transaction.reconciliationId||''),classification=classifyYsWalletTransactionCore(transaction),isCompany=classification==='company_credit'||classification==='weekly_settlement',isDeposit=classification==='wallet_deposit'||classification==='cash_top_up';
 if(classification==='unknown'){showAlertCard('Bu YS hareketinin türü tanınamadı. Yanlış bakiye değişikliği olmaması için düzenleme durduruldu.','İşlem türü belirsiz','error');return}
 const cashAccount=ysNakitAccount(),cashName=cashAccount?String(cashAccount.name):'YS Nakit',walletName=String(transaction.account||'');
 const currentWalletBalance=Number(computedAccountBalances()[walletName]||0),oldWalletEffect=Number(transaction.amount)||0;
 const existingSweep=(data.transactions||[]).find(item=>item&&item.ysPositiveBalanceSweep===true&&String(item.ysReconciliationId||item.reconciliationId||'')===key);
 const oldSweepAmount=existingSweep?Number(existingSweep.transferAmount!==undefined?existingSweep.transferAmount:existingSweep.amount)||0:0;
 const storedBefore=Number(transaction.ysBalanceBefore);
 const walletBalanceBefore=Number.isFinite(storedBefore)?storedBefore:roundMoney(currentWalletBalance-oldWalletEffect+oldSweepAmount);
 const physical=Number(transaction.physicalCash)||0,platform=Number(transaction.ysCashAmount)||Math.abs(Number(transaction.amount)||0);
 const html='<div class="settings-modal ys-reconcile-overlay" id="ysReconcileEditModal"><section class="settings-modal-card ys-reconcile-card ys-reconcile-edit-card" role="dialog" aria-modal="true" aria-labelledby="ysReconcileEditTitle"><div class="ys-reconcile-head"><span class="ys-reconcile-icon">'+sicon('edit')+'</span><div><h3 id="ysReconcileEditTitle">'+(isCompany?'Mahsuplaşmayı düzenle':isDeposit?'Para yatırmayı düzenle':'Müşteri tahsilatını düzenle')+'</h3><p>YS Cüzdan bakiyesi ve pozitif bakiye transferi birlikte güncellenir.</p></div><button type="button" class="account-detail-close" id="ysReconcileEditClose" aria-label="Kapat">×</button></div>'+(isCompany?'<label for="ysEditCompanyAmount">Mahsuplaşma tutarı</label><div class="ys-reconcile-input"><span>₺</span><input id="ysEditCompanyAmount" inputmode="decimal" value="'+String(Number(transaction.amount)||0).replace('.',',')+'"></div>':isDeposit?'<label for="ysEditDepositAmount">Para yatırma tutarı</label><div class="ys-reconcile-input"><span>₺</span><input id="ysEditDepositAmount" inputmode="decimal" value="'+String(Math.abs(Number(transaction.amount)||0)).replace('.',',')+'"></div>':'<label for="ysEditPhysical">Müşteriden alınan fiziksel nakit</label><div class="ys-reconcile-input"><span>₺</span><input id="ysEditPhysical" inputmode="decimal" value="'+String(physical).replace('.',',')+'"></div><label for="ysEditPlatform">YS Cüzdanından düşülen tutar</label><div class="ys-reconcile-input"><span>₺</span><input id="ysEditPlatform" inputmode="decimal" value="'+String(platform).replace('.',',')+'"></div>')+'<div class="ys-reconcile-preview" id="ysReconcileEditPreview"></div><label for="ysReconcileEditDate">İşlem tarihi</label><input id="ysReconcileEditDate" class="field" type="date" value="'+esc(transaction.date||localDateISO())+'"><label for="ysReconcileEditNote">Açıklama <small>(isteğe bağlı)</small></label><input id="ysReconcileEditNote" class="field" maxlength="100" value="'+esc(transaction.note||'')+'" placeholder="Açıklama"><div class="ys-reconcile-footnote">İşlem sonrası pozitif kalan YS Cüzdan tutarı fiziksel nakde eklenerek YS Nakit’e aktarılır. Eksi kalan bakiye cüzdanda korunur. Bahşiş farkı ayrı tutulur.</div><div class="ys-reconcile-actions"><button type="button" class="goal-cancel" id="ysReconcileEditCancel">Vazgeç</button><button type="button" class="goal-primary" id="ysReconcileEditSave" disabled>Değişiklikleri kaydet</button></div></section></div>';
 const modal=mountAccessibleModal(html),dateInput=modal.querySelector('#ysReconcileEditDate'),noteInput=modal.querySelector('#ysReconcileEditNote'),saveButton=modal.querySelector('#ysReconcileEditSave'),preview=modal.querySelector('#ysReconcileEditPreview');
 const close=()=>modal.remove();modal.querySelector('#ysReconcileEditClose').onclick=close;modal.querySelector('#ysReconcileEditCancel').onclick=close;
 let latest=null;
 const calculate=()=>{
  if(isCompany){
   const amount=parseMoneyInput(modal.querySelector('#ysEditCompanyAmount').value),valid=Number.isFinite(amount)&&Math.abs(amount)>0.009&&!!dateInput.value;
   latest={valid,amount,after:roundMoney(currentWalletBalance-oldWalletEffect+(valid?amount:0))};
   preview.innerHTML='<div class="ys-reconcile-preview-result"><small>YENİ YS CÜZDAN BAKİYESİ</small><strong>'+money(latest.after)+'</strong><span>Ana Nakit etkisi: ₺0,00</span></div>';
  }else if(isDeposit){
   const amount=parseMoneyInput(modal.querySelector('#ysEditDepositAmount').value),valid=Number.isFinite(amount)&&amount>0.009&&!!dateInput.value;
   latest={valid,amount,after:roundMoney(currentWalletBalance-oldWalletEffect+(valid?amount:0))};
   preview.innerHTML='<div class="ys-reconcile-preview-result"><small>YENİ YS CÜZDAN BAKİYESİ</small><strong>'+money(latest.after)+'</strong><span>Ana Nakit etkisi: ₺0,00</span></div>';
  }else{
   const p=parseMoneyInput(modal.querySelector('#ysEditPhysical').value),y=parseMoneyInput(modal.querySelector('#ysEditPlatform').value),valid=Number.isFinite(p)&&p>=0&&Number.isFinite(y)&&y>0.009&&!!dateInput.value;
   const difference=valid?roundMoney(p-y):0,after=valid?roundMoney(walletBalanceBefore-y):walletBalanceBefore;
   const positiveCarry=valid?roundMoney(Math.max(0,after)):0,finalWalletBalance=roundMoney(after-positiveCarry),ysCashIncoming=valid?roundMoney(p+positiveCarry):0;
   latest={valid,physical:p,platform:y,difference,after,positiveCarry,finalWalletBalance,ysCashIncoming};
   preview.innerHTML='<div class="ys-reconcile-preview-line"><span>YS Cüzdanından düşülecek</span><b class="negative">−'+money(valid?y:0)+'</b></div><div class="ys-reconcile-preview-line"><span>Fiziksel nakit</span><b class="positive">+'+money(valid?p:0)+'</b></div><div class="ys-reconcile-preview-line"><span>Tahsilat sonrası YS Cüzdanı</span><b>'+money(after)+'</b></div><div class="ys-reconcile-preview-line"><span>Pozitif bakiye → YS Nakit</span><b class="positive">+'+money(positiveCarry)+'</b></div><div class="ys-reconcile-preview-result"><small>YS NAKİT’E TOPLAM GİRİŞ</small><strong>'+money(ysCashIncoming)+'</strong><span>İşlem sonrası YS Cüzdanı: '+money(finalWalletBalance)+' · Bahşiş: '+money(Math.max(0,difference))+'</span></div>';
  }
  saveButton.disabled=!latest.valid;return latest;
 };
 modal.querySelectorAll('input').forEach(input=>{input.addEventListener('input',calculate);input.addEventListener('change',calculate)});
 saveButton.onclick=()=>{
  const result=calculate(),date=dateInput.value;if(!result.valid||!date){toast('İşlem tutarını ve tarihini kontrol et.');return}
  const note=noteInput.value.trim(),time=transaction.time||new Date().toLocaleTimeString('tr-TR',{hour:'2-digit',minute:'2-digit'});
  transaction.date=date;transaction.note=note;transaction.editedAt=new Date().toISOString();
  if(isCompany){
   transaction.amount=roundMoney(result.amount);transaction.ysBalanceAfter=result.after;transaction.ysCashImpact=0;transaction.ysCashTransferAuto=false;
   data.transactions=data.transactions.filter(item=>!(item.ysCompanyCashIncome===true&&String(item.ysReconciliationId||'')===key));
  }else if(isDeposit){
   transaction.amount=roundMoney(result.amount);transaction.ysBalanceAfter=result.after;transaction.ysCashImpact=0;transaction.ysCashTransferAuto=false;
  }else{
   const baseCreatedAt=transaction.createdAt||new Date().toISOString(),sweepCreatedAt=new Date(Date.parse(baseCreatedAt)+1).toISOString();
   transaction.physicalCash=roundMoney(result.physical);transaction.ysCashAmount=roundMoney(result.platform);transaction.amount=-roundMoney(result.platform);
   transaction.cashDifference=roundMoney(result.difference);transaction.companyAppliedAmount=0;transaction.mainCashIncome=0;delete transaction.ysTipAccountName;
   transaction.ysCashAccountName=cashName;transaction.ysCashImpact=roundMoney(result.physical);transaction.ysPhysicalCashToCash=true;
   transaction.ysBalanceBefore=walletBalanceBefore;transaction.ysBalanceAfter=result.after;transaction.ysBalanceFinalAfter=result.finalWalletBalance;transaction.ysPositiveBalanceTransferred=result.positiveCarry;
   if(result.positiveCarry>0.009){
    if(existingSweep){
     existingSweep.transferAmount=roundMoney(result.positiveCarry);existingSweep.amount=0;existingSweep.date=date;existingSweep.time=time;existingSweep.createdAt=sweepCreatedAt;
     existingSweep.fromAccount=walletName;existingSweep.toAccount=cashName;existingSweep.sourceAccount=walletName;existingSweep.targetAccount=cashName;existingSweep.account=cashName;
     existingSweep.name='Pozitif YS Cüzdan Bakiyesi → YS Nakit';existingSweep.ysPositiveBalanceSweep=true;existingSweep.ysReconciliationId=key;existingSweep.reconciliationId=key;
    }else{
     const sweep=normalizeTransfer({id:'ys-positive-sweep-'+key,type:'transfer',name:'Pozitif YS Cüzdan Bakiyesi → YS Nakit',category:'YS Cüzdan Aktarımı',amount:0,transferAmount:result.positiveCarry,date,time,account:cashName,fromAccount:walletName,toAccount:cashName,sourceAccount:walletName,targetAccount:cashName,ysPositiveBalanceSweep:true,ysReconciliationId:key,reconciliationId:key,note:'Müşteri tahsilatı sonrası pozitif kalan YS Cüzdan bakiyesi',createdAt:sweepCreatedAt});
     const integrity=validateTransferIntegrity(sweep);if(!integrity.ok){showAlertCard(integrity.issues.join(' · '),'Pozitif bakiye aktarımı doğrulanamadı','error');return}
     data.transactions.unshift(sweep);
    }
   }else if(existingSweep){
    data.transactions=data.transactions.filter(item=>item!==existingSweep&&String(item.id)!==String(existingSweep.id));
   }
   data.transactions=data.transactions.filter(item=>!(String(item.ysReconciliationId||'')===key&&(item.ysWalletReleaseIncome===true||item.ysTipExpense===true||item.ysTipIncome===true)));
  }
  data.transactions=normalizeYsCashEffects(data.transactions);save();close();nav('mutabakat');toast('YS işlemi güncellendi. Pozitif bakiye aktarımı ve fiziksel nakit birlikte güncellendi; bahşiş ayrı tutuldu.');
 };
 const initial=calculate();saveButton.disabled=!initial.valid;modal.onclick=e=>{if(e.target===modal)close()};
}
function showYsReconciliationDetail(id,transaction){
 const key=String(transaction.ysReconciliationId||transaction.reconciliationId||''),walletTransaction=transaction.type==='ys_wallet'?transaction:(data.transactions||[]).find(item=>item.type==='ys_wallet'&&String(item.ysReconciliationId||item.reconciliationId||'')===key);
 if(!walletTransaction)return;
 const action=String(walletTransaction.ysWalletAction||''),classification=classifyYsWalletTransactionCore(walletTransaction),isCompany=classification==='company_credit'||classification==='weekly_settlement',isDeposit=classification==='wallet_deposit'||classification==='cash_top_up',currentWalletBalance=Number(computedAccountBalances()[String(walletTransaction.account||'')]||0),detailBalance=walletTransaction.ysBalanceAfter!==undefined&&walletTransaction.ysBalanceAfter!==null?Number(walletTransaction.ysBalanceAfter):currentWalletBalance;let title='',details='';
 if(isCompany){
  title='Haftalık Mahsuplaşma';
  details='<div class="ys-reconcile-detail-row"><span>İşlem öncesi YS bakiyesi</span><b>'+money(Number(walletTransaction.ysBalanceBefore)||0)+'</b></div><div class="ys-reconcile-detail-row"><span>YS Cüzdanına yansıyan tutar</span><b class="positive">+'+money(walletTransaction.amount)+'</b></div><div class="ys-reconcile-detail-row result"><span>İşlem sonrası YS bakiyesi</span><b>'+money(detailBalance)+'</b></div><div class="ys-reconcile-detail-income"><span>Ana Nakit etkisi</span><b>₺0,00</b></div>';
 }else if(isDeposit){
  title=classification==='cash_top_up'?'YS Cüzdanına Bakiye Ekle':'Para Yatırma';
  details='<div class="ys-reconcile-detail-row"><span>YS Cüzdanına eklenen tutar</span><b class="positive">+'+money(Math.abs(Number(walletTransaction.amount)||0))+'</b></div><div class="ys-reconcile-detail-row result"><span>İşlem sonrası YS bakiyesi</span><b>'+money(Number(walletTransaction.ysBalanceAfter)||0)+'</b></div><div class="ys-reconcile-detail-income"><span>Ana Nakit etkisi</span><b>₺0,00</b></div>';
 }else{
  title='Müşteri Nakit Tahsilatı';
  const physical=Number(walletTransaction.physicalCash)||0,platform=Number(walletTransaction.ysCashAmount)||Math.abs(Number(walletTransaction.amount)||0),cashAdded=Math.max(0,Number(walletTransaction.ysCashImpact!==undefined?walletTransaction.ysCashImpact:physical)||0),positiveCarry=Math.max(0,Number(walletTransaction.ysPositiveBalanceTransferred)||0),difference=Number(walletTransaction.cashDifference)||0,tip=Math.max(0,difference);
  details='<div class="ys-reconcile-detail-row"><span>Fiziksel alınan nakit</span><b>'+money(physical)+'</b></div><div class="ys-reconcile-detail-row"><span>YS Cüzdanından düşülen</span><b>−'+money(platform)+'</b></div><div class="ys-reconcile-detail-row"><span>Fiziksel nakit farkı</span><b>'+money(difference)+'</b></div><div class="ys-reconcile-detail-row"><span>Tahsilat sonrası YS Cüzdanı</span><b>'+money(Number(walletTransaction.ysBalanceAfter)||0)+'</b></div><div class="ys-reconcile-detail-income"><span>YS Nakit’e eklenen fiziksel nakit</span><b class="positive">'+money(cashAdded)+'</b></div><div class="ys-reconcile-detail-income"><span>Pozitif YS bakiyeden YS Nakit’e aktarılan</span><b class="positive">'+money(positiveCarry)+'</b></div><div class="ys-reconcile-detail-row result"><span>Aktarım sonrası YS Cüzdanı</span><b>'+money(walletTransaction.ysBalanceFinalAfter!==undefined?walletTransaction.ysBalanceFinalAfter:Number(walletTransaction.ysBalanceAfter)||0)+'</b></div><div class="ys-reconcile-detail-income"><span>Bahşiş Kutusu’nda bekleyen fark</span><b class="positive">'+money(tip)+'</b></div>';
 }
 const html='<div class="settings-modal ys-reconcile-overlay" id="ysReconcileDetailModal"><section class="settings-modal-card ys-reconcile-card ys-reconcile-detail" role="dialog" aria-modal="true"><div class="ys-reconcile-head"><span class="ys-reconcile-icon">'+sicon(isDeposit?'wallet':isCompany?'calendar':'bike')+'</span><div><h3>'+title+'</h3><p>'+esc(walletTransaction.date||'')+' · '+esc(walletTransaction.time||'')+'</p></div><button type="button" class="account-detail-close" id="ysReconcileDetailClose" aria-label="Kapat">×</button></div>'+details+(walletTransaction.note?'<p class="ys-reconcile-detail-note">'+esc(walletTransaction.note)+'</p>':'')+'<p class="ys-reconcile-footnote">'+(walletTransaction.ysPhysicalCashToCash===true?'YS Nakit’e fiziksel nakdin tamamı ve işlem sonrası pozitif kalan YS Cüzdan tutarı eklenir. Pozitif bakiye YS Cüzdan’dan düşülür; Ana Nakit’e yalnızca YS Nakit transferiyle geçer.':'Eski kayıtlarda Ana Nakit’e yalnızca pozitif bahşiş yansıtılmıştır.')+'</p><div class="ys-reconcile-actions ys-reconcile-detail-actions"><button type="button" class="goal-cancel" id="ysReconcileDetailCloseAlt">Kapat</button><button type="button" class="tx-edit-btn" id="ysReconcileDetailEdit">'+sicon('edit')+' Düzelt</button><button type="button" class="tx-delete-btn" id="ysReconcileDetailDelete">'+sicon('trash')+' Sil</button></div></section></div>';
 const modal=mountAccessibleModal(html),close=()=>modal.remove();
 modal.querySelector('#ysReconcileDetailClose').onclick=close;modal.querySelector('#ysReconcileDetailCloseAlt').onclick=close;
 modal.querySelector('#ysReconcileDetailEdit').onclick=()=>{close();showYsReconciliationEditModal(walletTransaction)};
 modal.querySelector('#ysReconcileDetailDelete').onclick=()=>{close();deleteTransactionAndSync(walletTransaction.id)};
 modal.onclick=e=>{if(e.target===modal)close()};
}
function setCreditCardClosed(accountName,closed){
 const account=(data.accounts||[]).find(item=>String(item.name)===String(accountName));
 if(!account||accountTypeOf(account)!=='credit'){showAlertCard('Bu işlem yalnızca kredi kartı hesaplarında kullanılabilir.','Hesap durumu değiştirilemedi','error');return}
 if(isAccountClosed(account)===!!closed)return;
 const balance=Number(accountBalanceSummary().balances[accountName]||0),limit=Math.max(0,Number(account.creditLimit)||0),debt=creditDebtCore(balance,limit);
 if(closed){
  showActionConfirm('Kredi kartını kullanıma kapat?',accountName+' yeni gelir/gider ve transfer işlemlerinde seçilemeyecek. '+money(debt)+' mevcut kart borcu Net Varlık ve hesaplarda kalacak; borç ödemelerini Kredi Merkezi üzerinden sürdürebileceksin. Hesap ve geçmiş hareketleri silinmeyecek.','Kartı kapat',()=>{
   account.status='closed';account.closedAt=new Date().toISOString();save();render();toast('Kredi kartı kullanıma kapatıldı. Borç ve geçmiş korundu.');
  },'lock');
 }else{
  showActionConfirm('Kredi kartını yeniden kullanıma aç?',accountName+' tekrar yeni işlem ve transfer hesaplarında seçilebilir olacak. Mevcut borç ve geçmiş kayıtları değişmeyecek.','Yeniden aç',()=>{
   account.status='active';delete account.closedAt;save();render();toast('Kredi kartı yeniden kullanıma açıldı.');
  },'unlock');
 }
}
function showAccountDetailModal(accountName){
 const account=(data.accounts||[]).find(a=>String(a.name)===String(accountName));if(!account)return;
 const summary=accountBalanceSummary(),type=accountTypeOf(account),balance=Number(summary.balances[accountName]||0),credit=type==='credit',closed=isAccountClosed(account),prepaid=type==='prepaid',limit=Math.max(0,Number(account.creditLimit)||0),debt=credit?creditDebtCore(balance,limit):0,available=credit?creditAvailableCore(balance,limit):0;
 const fuel=prepaid?fuelCardAnalytics(accountName):null,ysWallet=isYsCourierAccount(account);
 const weekRows=fuel?fuel.weeks.map((week,index)=>'<div class="fuel-week-row"><span> '+(index+1)+'. hafta <small>'+week.from.slice(5).replace('-','/')+' – '+week.to.slice(5).replace('-','/')+'</small></span><b>'+money(week.total)+'</b></div>').join(''):'';
 const fuelPanel=prepaid?'<section class="fuel-card-analytics"><div class="fuel-card-analytics-head"><div><b>Yakıt harcama analizi</b><small>Son 4 tamamlanmış hafta · İadeler düşülmüştür</small></div><span>'+sicon('fuel')+'</span></div><div class="fuel-card-metrics"><div><small>Haftalık ortalama</small><b>'+money(fuel.weeklyAverage)+'</b></div><div><small>Günlük ortalama</small><b>'+money(fuel.dailyAverage)+'</b></div><div><small>Bakiye tahmini</small><b>'+(fuel.daysLeft===null?'Veri bekleniyor':Math.floor(fuel.daysLeft)+' gün')+'</b></div><div><small>4 haftalık harcama</small><b>'+money(fuel.total4)+'</b></div></div><div class="fuel-card-section-title"><b>Haftalık harcamalar</b><small>'+fuel.weeksWithData+'/4 haftada işlem var</small></div>'+weekRows+'<div class="fuel-card-topup"><div><b>Haftalık yükleme hedefi</b><small>2.000 TL ile ortalama harcama arasındaki fark</small></div><strong class="'+(fuel.weeklyDifference>=0?'positive':'negative')+'">'+(fuel.weeklyDifference>=0?'+':'−')+money(Math.abs(fuel.weeklyDifference))+'</strong></div><p class="fuel-card-note">Yüklemeler harcama sayılmaz. Bu hesaptaki gider kayıtları esas alınır; iadeler ilgili harcamadan düşülür. İşlem olmayan haftalar ortalamada sıfır kabul edilir.</p></section>':'';
 const ysPanel='';
 const guidancePanel='<section class="account-guidance-panel"><div class="account-guidance-title">'+sicon('info')+'<b>Bu hesap nasıl kullanılır?</b></div><p>'+esc(accountGuidance(account))+'</p></section>';
 const html='<div class="settings-modal account-modal-overlay" id="accountDetailModal"><section class="settings-modal-card account-detail-card" role="dialog" aria-modal="true"><div class="account-detail-head"><span class="account-icon '+type+'">'+accountSvg(type)+'</span><div><h3>'+esc(account.name)+'</h3><small>'+accountTypeLabel(type)+'</small></div><button type="button" class="account-detail-close" id="accountDetailClose" aria-label="Kapat">×</button></div>'
 +(credit?'<div class="account-detail-primary"><small>'+(closed?'Kapatılmış kartın kalan borcu':'Güncel kart borcu')+'</small><strong>'+money(debt)+'</strong></div><div class="account-detail-grid">'+(closed?'<div><small>Son kart limiti</small><b>'+money(limit)+'</b></div><div><small>Kart durumu</small><b>Kapalı</b></div>':'<div><small>Kullanılabilir limit</small><b>'+money(available)+'</b></div><div><small>Toplam limit</small><b>'+money(limit)+'</b></div>')+'</div>'+(closed?'<div class="account-closed-note">'+sicon('lock')+' Kart kullanıma kapalı. Kalan borç ve geçmiş hareketler korunuyor; borç ödemeleri devam edebilir.</div>':''):'<div class="account-detail-primary"><small>Güncel bakiye</small><strong>'+money(balance)+'</strong></div>')
 +guidancePanel+ysPanel+fuelPanel+(String(account.name||'').trim().toLocaleLowerCase('tr-TR')==='nakit'?'<button type="button" class="ys-reconcile-detail-btn" id="accountCashReconcile">Fiziksel nakit bakiyesini düzelt</button>':'')+(ysWallet?'<button type="button" class="ys-reconcile-detail-btn" id="accountDetailYsReconcile">'+sicon('bike')+' YS Nakit Mutabakatı</button>':'')+(credit?'<button type="button" class="account-card-status-action" id="accountCardStatus">'+sicon(closed?'unlock':'lock')+' '+(closed?'Kartı yeniden kullanıma aç':'Kartı kullanıma kapat')+'</button>':'')+'<div class="account-detail-actions"><button type="button" id="accountDetailEdit">'+sicon('edit')+' Düzenle</button><button type="button" class="danger" id="accountDetailDelete">'+sicon('trash')+' Hesabı sil</button></div></section></div>';
 const modal=mountAccessibleModal(html);

 modal.querySelector('#accountDetailClose').onclick=()=>modal.remove();
 const ysReconcileButton=modal.querySelector('#accountDetailYsReconcile');if(ysReconcileButton)ysReconcileButton.onclick=()=>{modal.remove();showYsReconciliationModal(accountName)};const cashReconcileButton=modal.querySelector('#accountCashReconcile');if(cashReconcileButton)cashReconcileButton.onclick=()=>{const current=Number(computedAccountBalances()[accountName]||0);showInputCard('Fiziksel nakit düzeltme','Şu an elindeki fiziksel nakit toplamını gir. Mevcut hareketler silinmez; yalnızca açılış bakiyesi farkı düzeltilir.','Nakit tutarı (TL)',value=>{const target=parseMoneyInput(value);if(!Number.isFinite(target)||target<0){showAlertCard('Geçerli ve sıfırdan küçük olmayan bir nakit tutarı gir.','Geçersiz bakiye','error');return}const delta=Math.round((target-current)*100)/100;account.openingBalance=Math.round((Number(account.openingBalance||0)+delta)*100)/100;account.balance=account.openingBalance;account.cashBalanceReconciledAt=new Date().toISOString();account.cashBalanceReconciledValue=target;save();document.getElementById('inputCardWrap')?.remove();modal.remove();render();toast('Nakit bakiyesi '+money(target)+' olarak düzeltildi. İşlem geçmişi korundu.')},String(current.toFixed(2)).replace('.',','),'Kaydet','wallet')};
 const cardStatusAction=modal.querySelector('#accountCardStatus');if(cardStatusAction)cardStatusAction.onclick=()=>{modal.remove();setCreditCardClosed(accountName,!closed)};
 modal.querySelector('#accountDetailEdit').onclick=()=>{modal.remove();showAccountEditModal(accountName)};
 modal.querySelector('#accountDetailDelete').onclick=()=>{modal.remove();deleteAccountByName(accountName)};
 modal.onclick=e=>{if(e.target===modal)modal.remove()};
}
function showAccountActionsModal(accountName){
 const account=(data.accounts||[]).find(a=>String(a.name)===String(accountName));
 const normalizedName=String(account&&account.name||'').trim().toLocaleLowerCase('tr-TR');
 const canResetCashHistory=!!account&&accountTypeOf(account)==='cash'&&['nakit','ana nakit'].includes(normalizedName)&&!isYsCourierAccount(account);
 const canReconcileBank=!!account&&accountTypeOf(account)==='bank'&&normalizedName==='banka';
 const canToggleNetBalance=!!account,isShown=isAccountShownInNetBalance(account),isCredit=!!account&&accountTypeOf(account)==='credit',isClosed=isAccountClosed(account),isYsCash=normalizedName==='ys nakit';
 const canResetBalance=!!account&&accountTypeOf(account)!=='credit';
 const html='<div class="settings-modal account-modal-overlay" id="accountActionsModal"><section class="settings-modal-card account-actions-card" role="dialog" aria-modal="true"><h3>'+esc(accountName)+'</h3><button type="button" id="accountActionDetail">'+sicon('info')+' Hesap detayları</button><button type="button" id="accountActionEdit">'+sicon('edit')+' Düzenle</button>'+(isCredit?'<button type="button" id="accountActionCardStatus">'+sicon(isClosed?'unlock':'lock')+' '+(isClosed?'Kartı yeniden kullanıma aç':'Kartı kullanıma kapat')+'</button>':'')+(canResetCashHistory?'<button type="button" id="accountActionResetCashHistory">'+sicon('history')+' Nakit geçmişini sıfırla</button>':'')+(canReconcileBank?'<button type="button" id="accountActionReconcileBank">'+sicon('wallet')+' Banka bakiyesini 2.000 TL yap</button>':'')+(canResetBalance?'<button type="button" id="accountActionResetBalance">'+sicon('rotate-ccw')+' Bakiye sıfırla</button>':'')+(isYsCash?'<button type="button" id="accountActionResetYsCash">'+sicon('history')+' YS Nakit geçmişini sıfırla</button>':'')+(canToggleNetBalance?'<button type="button" id="accountActionNetBalance">'+sicon(isShown?'eyeOff':'eye')+' '+(isShown?'Net Bakiye’den kaldır':'Net Bakiye’de göster')+'</button>':'')+'<button type="button" id="accountActionUp">'+sicon('arrow-up')+' Bir sıra yukarı</button><button type="button" id="accountActionDown">'+sicon('arrow-down')+' Bir sıra aşağı</button><button type="button" class="danger" id="accountActionDelete">'+sicon('trash')+' Sil</button><button type="button" class="account-action-cancel" id="accountActionCancel">Kapat</button></section></div>';
 const modal=mountAccessibleModal(html);
 modal.querySelector('#accountActionCancel').onclick=()=>modal.remove();
 modal.querySelector('#accountActionDetail').onclick=()=>{modal.remove();showAccountDetailModal(accountName)};
 modal.querySelector('#accountActionEdit').onclick=()=>{modal.remove();showAccountEditModal(accountName)};
 const cardStatusAction=modal.querySelector('#accountActionCardStatus');if(cardStatusAction)cardStatusAction.onclick=()=>{modal.remove();setCreditCardClosed(accountName,!isClosed)};
 const reconcileBankAction=modal.querySelector('#accountActionReconcileBank');
 if(reconcileBankAction)reconcileBankAction.onclick=()=>{
  const current=Number(computedAccountBalances()[accountName]||0),target=2000,difference=roundMoney(target-current);
  modal.remove();
  showActionConfirm('Banka bakiyesini 2.000 TL yap',
   'Yedekteki işlemler Banka bakiyesini '+money(current)+' gösteriyor. Yeni güncel başlangıç bakiyesi 2.000,00 TL olarak kaydedilecek ('+(difference>=0?'+':'−')+money(Math.abs(difference))+' fark). Eski gelir, gider, borç ve transfer kayıtları silinmeyecek; geçmiş tarihli raporlar korunacak. Bundan sonraki Banka hareketleri 2.000 TL üzerinden hesaplanacak. Nakit, YS Nakit ve YS Cüzdan değişmeyecek.',
   'Banka bakiyesini 2.000 TL yap',
   ()=>{
    const latest=(data.accounts||[]).find(item=>String(item.name)===String(accountName));
    if(!latest){showAlertCard('Banka hesabı bulunamadı.','Düzeltme yapılamadı','error');return}
    const reconciled=reconcileBankBalanceCore(latest,target,new Date().toISOString());
    if(!reconciled){showAlertCard('Banka bakiyesi için yeni başlangıç noktası oluşturulamadı.','Düzeltme yapılamadı','error');return}
    Object.assign(latest,reconciled);
    save();render(true);
    toast('Banka bakiyesi 2.000 TL olarak düzeltildi. Geçmiş işlemler korundu.');
   },'wallet');
 };
 const resetCashHistoryAction=modal.querySelector('#accountActionResetCashHistory');
 if(resetCashHistoryAction)resetCashHistoryAction.onclick=()=>{
  const currentAccount=(data.accounts||[]).find(item=>String(item.name)===String(accountName));
  if(!currentAccount){modal.remove();showAlertCard('Nakit hesabı bulunamadı.','Sıfırlama yapılamadı','error');return}
  const current=Number(computedAccountBalances()[accountName]||0);
  modal.remove();
  showActionConfirm('Nakit geçmişini sıfırla',
   'Nakit hesabının bakiyesi 0 TL’den yeniden başlayacak. Eski gelir, gider, transfer ve bahşiş hareketleri işlem geçmişinde korunacak ancak yeni Nakit bakiyesine katılmayacak. Sıfırlamadan sonra yapılan yeni Nakit işlemleri normal şekilde hesaba yansıyacak. Banka, YS Nakit, YS Cüzdan ve diğer hesaplar değişmeyecek. Mevcut Nakit bakiyesi: '+money(current)+'.',
   'Nakit geçmişini sıfırla',
   ()=>{
    const latest=(data.accounts||[]).find(item=>String(item.name)===String(accountName));
    if(!latest){showAlertCard('Nakit hesabı bulunamadı.','Sıfırlama yapılamadı','error');return}
    const reset=resetCashLedgerCore(latest,new Date().toISOString());
    if(!reset){showAlertCard('Bu hesap normal Nakit hesabı değil veya sıfırlama zamanı geçersiz.','Sıfırlama yapılamadı','error');return}
    Object.assign(latest,reset);
    save();render(true);
    toast('Nakit geçmişi sıfırlandı. Yeni bakiye 0 TL’den başlayacak.');
   },'history');
 };
 const resetBalanceAction=modal.querySelector('#accountActionResetBalance');
 if(resetBalanceAction)resetBalanceAction.onclick=()=>{
  const current=Number(accountBalanceSummary().balances[accountName]||0);
  if(!Number.isFinite(current)){showAlertCard('Hesap bakiyesi okunamadı.','Bakiye sıfırlanamadı','error');return}
  if(Math.abs(current)<0.005){modal.remove();toast('Bu hesabın bakiyesi zaten sıfır.');return}
  modal.remove();
  showBackupGate('Hesabı ve geçmişini sıfırla',accountName+' hesabının bakiyesi sıfırlanacak ve bu hesaba bağlı gelir, gider, YS cüzdan ve transfer kayıtları temizlenecek. Transferlerin karşı hesabındaki eş hareketi de kaldırılabilir. Diğer hesapların ve genel Denge verilerinin geri kalanı korunur.',()=>{
   const related=(data.transactions||[]).filter(t=>{
    const type=String(t&&t.type||'');
    // Borç/alacak defteri ilişkilerini koru: type==='debt' kayıtları silinmez.
    if(type==='debt')return false;
    if(type==='transfer'){const refs=transferAccountsOf(t);return refs.from===accountName||refs.to===accountName||String(t.account||'')===accountName||String(t.fromAccount||t.sourceAccount||'')===accountName||String(t.toAccount||t.targetAccount||'')===accountName}
    return String(t&&t.account||'')===accountName||String(t&&t.walletAccount||'')===accountName||String(t&&t.sourceAccount||'')===accountName||String(t&&t.targetAccount||'')===accountName;
   });
   const deletedAt=new Date().toISOString();data._denge_deleted=data._denge_deleted&&typeof data._denge_deleted==='object'?data._denge_deleted:{};data._denge_deleted.transactions=Object.assign({},data._denge_deleted.transactions||{});
   related.forEach(t=>{if(t&&t.id!=null)data._denge_deleted.transactions[String(t.id)]=deletedAt});
   const removed=new Set(related);data.transactions=(data.transactions||[]).filter(t=>!removed.has(t));
   account.openingBalance=0;account.balance=0;account.balanceResetAt=deletedAt;account.balanceResetAdjustment=-current;
   if(Array.isArray(account.balanceHistory))account.balanceHistory=[];
   save();render();toast(accountName+' hesabı ve bağlı geçmişi sıfırlandı.');
  });
 };
 const resetYsCashAction=modal.querySelector('#accountActionResetYsCash');
 if(resetYsCashAction)resetYsCashAction.onclick=()=>{
  const target=ysNakitAccount();
  if(!target){modal.remove();showAlertCard('YS Nakit hesabı bulunamadı.','Hesap gerekli','error');return}
  const walletBalance=Object.entries(computedAccountBalances()).filter(([name])=>{
   const wallet=(data.accounts||[]).find(item=>String(item.name||'')===name);
   return wallet&&isYsCourierAccount(wallet);
  }).reduce((sum,[,value])=>sum+Number(value||0),0);
  modal.remove();
  showActionConfirm('YS Nakit geçmişini sıfırla',
   'YS Nakit bakiyesi 0 TL’den yeniden başlayacak. Eski tahsilat ve transfer hareketleri bu hesabın yeni dönem bakiyesine katılmayacak; genel işlem geçmişi, YS Cüzdanı ve Ana Nakit korunacak. Şu an YS Cüzdan toplamı '+money(walletBalance)+'. Yeni dönemde yalnızca işlem sonrası YS Cüzdanı eksiye geçen gerçek müşteri nakit tahsilatları YS Nakit’i artıracak.',
   'Geçmişi sıfırla',
   ()=>{
    const latest=ysNakitAccount();
    if(!latest){showAlertCard('YS Nakit hesabı bulunamadı.','Sıfırlama yapılamadı','error');return}
    const reset=resetYsCashLedgerCore(latest,new Date().toISOString());
    if(!reset){showAlertCard('YS Nakit başlangıç tarihi oluşturulamadı.','Sıfırlama yapılamadı','error');return}
    Object.assign(latest,reset);
    save();render(true);
    toast('YS Nakit geçmişi sıfırlandı. Yeni bakiye 0 TL’den başlayacak.');
   },'rotate-ccw');
 };
 const visibilityAction=modal.querySelector('#accountActionNetBalance');
 if(visibilityAction)visibilityAction.onclick=()=>{const next=!isAccountShownInNetBalance(account);setAccountNetBalanceVisibility(accountName,next);modal.remove();render();toast(next?'Hesap Net Bakiye kartında gösteriliyor.':'Hesap Net Bakiye kartından kaldırıldı.')};
 modal.querySelector('#accountActionDelete').onclick=()=>{modal.remove();deleteAccountByName(accountName)};
 modal.querySelector('#accountActionUp').onclick=()=>{modal.remove();moveAccountOrder(accountName,-1)};
 modal.querySelector('#accountActionDown').onclick=()=>{modal.remove();moveAccountOrder(accountName,1)};
 modal.onclick=e=>{if(e.target===modal)modal.remove()};
}
function deleteAccountByName(name){
 const used=(data.transactions||[]).some(t=>{const type=t.type||((t.sourceType||'').toLowerCase()==='transfer'?'transfer':'');if(type==='transfer'){const refs=transferAccountsOf(t);return refs.from===name||refs.to===name||String(t.account||'')===name}return String(t.account||'')===name});
 if(used){showAlertCard('Bu hesapta kayıtlı işlemler var. Önce bu işlemleri başka hesaba taşıyın veya silin.','Hesap silinemedi','error');return}
 data.accounts=(data.accounts||[]).filter(a=>String(a.name)!==String(name));save();render();toast('Hesap silindi.');
}
function moveAccountOrder(name,direction){
 const accounts=data.accounts||[],real=accounts.filter(a=>isRealAccount(a.name)),from=real.findIndex(a=>String(a.name)===String(name)),to=from+direction;
 if(from<0||to<0||to>=real.length)return;
 [real[from],real[to]]=[real[to],real[from]];
 let i=0;data.accounts=accounts.map(a=>isRealAccount(a.name)?real[i++]:a);
 save();render();toast('Hesap sırası güncellendi.');
}

function budget(){
 const ym=/^\d{4}-\d{2}$/.test(budgetMonth)?budgetMonth:currentMonth();
 const metrics=budgetMetricsForMonth(ym);
 const totalBudget=Object.values(data.budgets||{}).reduce((a,v)=>a+Math.max(0,Number(v)||0),0);
 const months=Array.from({length:12},(_,i)=>ym.slice(0,4)+'-'+String(i+1).padStart(2,'0'));
 const monthName=x=>{const [y,m]=x.split('-');return new Intl.DateTimeFormat('tr-TR',{month:'long',year:'numeric'}).format(new Date(Number(y),Number(m)-1,1));};
 const palette={Market:'#7aa7ff',Fatura:'#f5a06f',Ulaşım:'#55c99b',Yemek:'#ef70a1'};
 const icons={Market:sicon('market'),Fatura:sicon('invoice'),Ulaşım:sicon('transport'),Yemek:sicon('food')};
 data.goals=Array.isArray(data.goals)?data.goals:[];
 const goals=data.goals.map(g=>{
  const target=Math.max(0,Number(g.targetAmount||g.target||0)),saved=Math.max(0,Number(g.savedAmount??g.saved??0));
  const pct=target?Math.min(100,saved/target*100):0;
  const auto=Number(g.autoContributionAmount)||0;
  return '<article class="goal-card" data-goal-id="'+esc(String(g.id))+'"><div class="goal-top"><span class="goal-icon">'+sicon('target')+'</span><span class="goal-main"><b>'+esc(g.name||'Finansal Hedef')+'</b><small>'+(g.targetDate?'Hedef: '+esc(g.targetDate):'Hedef tarihi belirtilmedi')+(auto>0?' · Aylık otomatik '+money(auto):'')+'</small></span><span class="goal-amount"><b>'+money(saved)+'</b><small>/ '+money(target)+'</small></span></div><span class="goal-bar"><i style="width:'+pct+'%"></i></span><div class="goal-progress-meta"><span>%'+Math.round(pct)+' tamamlandı</span><span>Kalan: '+money(Math.max(0,target-saved))+'</span></div><div class="goal-card-actions"><button type="button" data-goal-contribute="'+esc(String(g.id))+'">＋ Katkı yap</button><button type="button" data-goal-auto="'+esc(String(g.id))+'">'+(auto>0&&g.autoContributionActive!==false?'Otomatik açık':'Otomatik katkı')+'</button><button type="button" data-goal-edit="'+esc(String(g.id))+'">Düzenle</button><button type="button" data-goal-delete="'+esc(String(g.id))+'">Sil</button></div></article>';
 }).join('');
 const rows=Object.entries(data.budgets||{}).map(([k,v])=>{
  const lim=Math.max(0,Number(v)||0),spent=Number(metrics.byCategory[k]||0),remaining=lim-spent,pct=lim?Math.min(100,spent/lim*100):0;
  const level=pct>=100?'over':pct>=80?'warn':'';
  return '<button type="button" class="budget-item '+level+'" data-budget-cat="'+esc(k)+'"><span class="budget-icon" style="background:'+((palette[k]||'#8d7cf4'))+'22;color:'+((palette[k]||'#6d5dfc'))+'">'+(icons[k]||sicon('tag'))+'</span><span class="budget-mid"><span class="budget-name">'+esc(k)+'</span><span class="budget-bar"><i style="width:'+pct+'%;background:'+((palette[k]||'#6d5dfc'))+'"></i></span><small class="budget-remaining-label">'+(remaining>=0?'Kalan: ':'Aşım: ')+money(Math.abs(remaining))+'</small></span><span class="budget-right"><b>'+money(spent)+'</b><small>/ '+money(lim)+'</small></span><span class="budget-chevron">›</span></button>';
 }).join('');
 const alerts=Object.entries(data.budgets||{}).map(([cat,limit])=>{
  const lim=Math.max(0,Number(limit)||0),spent=Number(metrics.byCategory[cat]||0),pct=lim?spent/lim*100:0;
  if(pct>=100)return {level:'over',cat,spent,lim,pct};
  if(pct>=80)return {level:'warn',cat,spent,lim,pct};
  return null;
 }).filter(Boolean);
 const alertHtml=alerts.map(a=>'<div class="budget-alert '+a.level+'"><div><b>'+(a.level==='over'?'Bütçe aşıldı':'Bütçe limitine yaklaşıldı')+': '+esc(a.cat)+'</b>'+money(a.spent)+' / '+money(a.lim)+' ('+Math.round(a.pct)+'%) · '+(a.level==='over'?'Limit '+money(a.spent-a.lim)+' aşıldı':'Limitin %'+Math.round(100-a.pct)+' kısmı kaldı')+'</div></div>').join('');
 return '<div class="budget-page">'
 +' <div class="budget-head"><button class="budget-back" data-nav="profile" aria-label="Geri">‹</button><h1>Hedefler & Bütçe</h1></div>'
 +' <div class="budget-month-picker"><button type="button" id="budgetMonthTrigger" class="budget-month-trigger" aria-expanded="false">'+esc(monthName(ym))+' <span>⌄</span></button><div id="budgetMonthMenu" class="budget-month-menu" hidden>'+months.map(m=>'<button type="button" data-budget-month="'+m+'" class="'+(m===ym?'selected':'')+'">'+esc(monthName(m).replace(' 2026',''))+'</button>').join('')+'</div></div>'
 +' <div class="budget-tools"><button type="button" class="budget-tool goal" id="addGoal">'+sicon('target')+'<span>Hedef Ekle</span></button><button type="button" class="budget-tool budget" id="addBudget">'+sicon('chart')+'<span>Bütçe Ekle</span></button></div>'
 +' <section class="budget-spendable" id="budgetSpendableSummary"><div><span>Bu ay ne kadar harcayabilirim?</span><strong>'+money(metrics.available)+'</strong><small>Günlük yaklaşık '+money(metrics.dailyAvailable)+' · '+metrics.daysLeft+' gün kaldı</small></div><div class="budget-spendable-icon">'+sicon('wallet')+'</div></section>'
 +alertHtml
 +' <section class="budget-summary"><div><span>Toplam kategori limiti</span><strong>'+money(totalBudget)+'</strong></div><div><span>Bu ay harcanan</span><strong>'+money(metrics.expense)+'</strong></div><div><span>Gelir − gider</span><strong class="'+(metrics.cashflowRemaining>=0?'remaining':'expense')+'">'+money(metrics.cashflowRemaining)+'</strong></div><div><span>Kategori limitlerinden kalan</span><strong class="'+(metrics.budgetRemaining>=0?'remaining':'expense')+'">'+money(metrics.budgetRemaining)+'</strong></div></section>'
 +' <div class="budget-section-head"><h2>Finansal Hedefler</h2><span>'+data.goals.length+' hedef</span></div>'
 +(goals?'<section class="goal-list">'+goals+'</section>':emptyState('target','Henüz hedef yok','Birikim veya ödeme hedefi ekleyerek ilerlemeni takip et.'))
 +' <div class="budget-section-head"><h2>Kategori Bütçeleri</h2><span>'+Object.keys(data.budgets||{}).length+' kategori</span></div>'
 +(rows?'<section class="budget-list">'+rows+'</section>':'<section class="budget-list empty-budget">Henüz kategori bütçesi yok. “Bütçe Ekle” ile başlayabilirsin.</section>')
 +' <p class="budget-footnote">Harcayabileceğin tutar; aylık gelir-gider farkı ile tanımlı kategori limitlerinden kalan tutarın düşük olanıdır. Hedef katkıları birikim takibidir; banka hesabından otomatik para transferi yapmaz.</p>'
 +' </div>';
}
function openEditCategoryModal(type,oldName){
  ensureCategorySuggestionStyles();
  const iconKeys=CATEGORY_ICON_KEYS;
  let selectedIcon=getCategoryIconKey(oldName);
  const html='<div class="settings-modal form-editor-overlay category-edit-overlay" id="editCatModal"><section class="quick-add-sheet form-editor-sheet category-edit-sheet" role="dialog" aria-modal="true"><div class="form-editor-handle" aria-hidden="true"></div><div class="settings-modal-card add-cat-card form-editor-card"><div class="picker-title"><span class="picker-modal-icon">'+sicon('edit')+'</span><div><h3>Kategoriyi düzenle</h3><p>İsim veya ikonu değiştir.</p></div></div><div class="goal-field"><label>Kategori adı</label><input id="editCatName" value="'+esc(oldName)+'" autocomplete="off"><small class="category-icon-suggestion" id="editIconSuggestion" aria-live="polite">Yazdıkça uygun ikon otomatik önerilir.</small></div><div class="goal-field"><label>İkon</label><div class="icon-picker-grid" id="editIconGrid">'+iconKeys.map(k=>'<button type="button" class="icon-pick-btn'+(k===selectedIcon?' active':'')+'" data-icon="'+k+'">'+sicon(k)+'</button>').join('')+'</div></div><div class="goal-actions"><button type="button" class="goal-cancel" id="editCatCancel">Vazgeç</button><button type="button" class="goal-primary" id="editCatSave">Kaydet</button></div></div></section></div>'
  document.getElementById('editCatModal')?.remove();
  document.body.insertAdjacentHTML('beforeend',html);
  const modal=document.getElementById('editCatModal');
  const grid=document.getElementById('editIconGrid'),nameInput=document.getElementById('editCatName'),suggestion=document.getElementById('editIconSuggestion');
  const originalIconOrder=Array.from(grid.querySelectorAll('.icon-pick-btn'));
  const restoreIconOrder=()=>originalIconOrder.forEach(btn=>grid.appendChild(btn));
  const applySuggestion=value=>{
    const key=suggestCategoryIcon(value);
    if(!key){restoreIconOrder();if(suggestion)suggestion.textContent='Uygun ikon için kategori adını yaz.';return;}
    const btn=grid.querySelector('[data-icon="'+key+'"]');
    if(!btn)return;
    grid.prepend(btn);
    selectedIcon=key;
    grid.querySelectorAll('.icon-pick-btn').forEach(b=>{b.classList.remove('active','suggested-match');b.setAttribute('aria-pressed','false');b.style.boxShadow='';b.style.transform=''});
    btn.classList.add('active','suggested-match');btn.setAttribute('aria-pressed','true');
    btn.style.boxShadow='0 0 0 2px var(--accent),0 0 22px rgba(124,92,255,.55)';
    btn.style.transform='translateY(-3px)';
    btn.scrollIntoView({behavior:'smooth',block:'nearest',inline:'nearest'});
    if(suggestion)suggestion.textContent='Önerilen ikon: '+key;
  };
  nameInput.addEventListener('input',()=>applySuggestion(nameInput.value));
  grid.querySelectorAll('.icon-pick-btn').forEach(btn=>{
    btn.onclick=()=>{selectedIcon=btn.dataset.icon;grid.querySelectorAll('.icon-pick-btn').forEach(b=>b.classList.remove('active'));btn.classList.add('active');};
  });
  document.getElementById('editCatCancel').onclick=()=>modal.remove();
  document.getElementById('editCatSave').onclick=()=>{
    const n=(document.getElementById('editCatName').value||'').trim();
    if(!n){showAlertCard('Kategori adı girin.','Eksik bilgi','error');return;}
    const list=data.categories[type]||[];
    if(n!==oldName&&list.includes(n)){showAlertCard('Bu isimde bir kategori zaten var.','Kayıt başarısız','error');return;}
    const idx=list.indexOf(oldName);
    if(idx>=0) list[idx]=n;
    data.categoryIcons=data.categoryIcons||{};
    if(n!==oldName){
      if(data.categoryIcons[oldName]){data.categoryIcons[n]=selectedIcon;delete data.categoryIcons[oldName];}
      else data.categoryIcons[n]=selectedIcon;
      (data.transactions||[]).forEach(t=>{if(t.category===oldName)t.category=n;});
      if(data.budgets&&data.budgets[oldName]!==undefined){data.budgets[n]=data.budgets[oldName];delete data.budgets[oldName];}
    } else {
      data.categoryIcons[n]=selectedIcon;
    }
    save();modal.remove();render();
  };
  modal.onclick=e=>{if(e.target===modal)modal.remove();};
  setTimeout(()=>{const inp=document.getElementById('editCatName');if(inp){inp.focus();inp.setSelectionRange(inp.value.length,inp.value.length);}},50);
}

function ensureCategorySuggestionStyles(){
 if(document.getElementById('categorySuggestionStyles'))return;
 const style=document.createElement('style');style.id='categorySuggestionStyles';
 style.textContent='.category-icon-suggestion{display:block;margin-top:7px;font-size:11px;color:var(--muted,#999);min-height:16px}.icon-pick-btn.suggested-match{border-color:var(--accent,#8b5cf6)!important;background:rgba(124,92,255,.18)!important;z-index:2}';
 document.head.appendChild(style);
}
function openCategoryActions(type,name){
 const html='<div class="settings-modal cat-action-modal" id="catActionModal"><div class="settings-modal-card cat-action-card"><div class="cat-action-heading"><span class="caticon">'+getCategoryIcon(name)+'</span><div><b>'+esc(name)+'</b><small>'+(type==='income'?'Gelir':'Gider')+' kategorisi</small></div></div><button type="button" class="cat-menu-option" id="catMenuEdit">'+sicon('edit')+'<span>Düzenle</span><i>›</i></button><button type="button" class="cat-menu-option danger" id="catMenuDelete">'+sicon('trash')+'<span>Sil</span><i>›</i></button><button type="button" class="modal-close" id="catMenuClose">Kapat</button></div></div>';
 document.getElementById('catActionModal')?.remove();document.body.insertAdjacentHTML('beforeend',html);
 const modal=document.getElementById('catActionModal');
 document.getElementById('catMenuEdit').onclick=()=>{modal.remove();openEditCategoryModal(type,name)};
 document.getElementById('catMenuDelete').onclick=()=>{modal.remove();confirmDeleteCategory(type,name)};
 document.getElementById('catMenuClose').onclick=()=>modal.remove();
 modal.onclick=e=>{if(e.target===modal)modal.remove()};
}
function moveCategory(type, fromIndex, toIndex){
  const list=data.categories[type]||[];
  if(fromIndex<0||toIndex<0||fromIndex>=list.length||toIndex>=list.length||fromIndex===toIndex) return;
  const item=list.splice(fromIndex,1)[0];
  list.splice(toIndex,0,item);
  data.categories[type]=list;
  save();
  render();
}
function bindCategoryReorder(){
 const type=window.catType||'expense',listEl=document.getElementById('catList');
 document.querySelectorAll('[data-cat-menu]').forEach(b=>b.onclick=e=>{e.stopPropagation();openCategoryActions(type,b.dataset.catMenu)});
 if(!listEl)return;
 let dragIndex=null,touchFrom=null,touchTo=null,touchTimer=null,touchActive=false;
 const rows=()=>[...listEl.querySelectorAll('.cat-row')];
 const clearTouch=()=>{if(touchTimer)clearTimeout(touchTimer);touchTimer=null;rows().forEach(r=>r.classList.remove('dragging','drag-over'));touchActive=false;touchFrom=null;touchTo=null};
 rows().forEach(row=>{
  row.draggable=true;
  row.ondragstart=e=>{dragIndex=Number(row.dataset.catIndex);row.classList.add('dragging');try{e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',String(dragIndex))}catch(_){}};
  row.ondragend=()=>{row.classList.remove('dragging');rows().forEach(r=>r.classList.remove('drag-over'))};
  row.ondragover=e=>{e.preventDefault();row.classList.add('drag-over')};
  row.ondragleave=()=>row.classList.remove('drag-over');
  row.ondrop=e=>{e.preventDefault();row.classList.remove('drag-over');const to=Number(row.dataset.catIndex),from=dragIndex!=null?dragIndex:Number(e.dataTransfer.getData('text/plain'));if(Number.isInteger(from)&&Number.isInteger(to)&&from!==to)moveCategory(type,from,to);dragIndex=null};
  const handle=row.querySelector('.cat-drag');if(!handle)return;
  handle.addEventListener('pointerdown',e=>{
   if(e.pointerType==='mouse')return;
   touchFrom=Number(row.dataset.catIndex);touchTo=touchFrom;
   touchTimer=setTimeout(()=>{touchActive=true;row.classList.add('dragging');},180);
  });
  handle.addEventListener('pointermove',e=>{
   if(!touchActive)return;
   e.preventDefault();
   const target=document.elementFromPoint(e.clientX,e.clientY)?.closest('.cat-row');
   rows().forEach(r=>r.classList.toggle('drag-over',r===target));
   if(target)touchTo=Number(target.dataset.catIndex);
  });
  handle.addEventListener('pointerup',()=>{
   if(touchActive&&Number.isInteger(touchFrom)&&Number.isInteger(touchTo)&&touchFrom!==touchTo)moveCategory(type,touchFrom,touchTo);
   clearTouch();
  });
  handle.addEventListener('pointercancel',clearTouch);
  handle.addEventListener('contextmenu',e=>e.preventDefault());
 });
}
function confirmDeleteCategory(type,name){
  if(name==='Diğer'){showAlertCard('"Diğer" kategorisi silinemez.','Silinemedi','error');return;}
  const used=(data.transactions||[]).filter(t=>t.category===name).length;
  const html='<div class="settings-modal" id="delCatModal"><div class="settings-modal-card confirm-card"><div class="confirm-icon">'+sicon('trash')+'</div><h3>Kategoriyi sil</h3><p><b>'+esc(name)+'</b> kategorisi silinecek.'+(used?' Bu kategoriye bağlı <b>'+used+'</b> işlem "Diğer" olarak güncellenecek.':'')+'</p><div class="confirm-actions"><button type="button" class="confirm-cancel" id="delCatCancel">Vazgeç</button><button type="button" class="confirm-danger" id="delCatConfirm">Sil</button></div></div></div>';
  document.getElementById('delCatModal')?.remove();
  document.body.insertAdjacentHTML('beforeend',html);
  const modal=document.getElementById('delCatModal');
  document.getElementById('delCatCancel').onclick=()=>modal.remove();
  document.getElementById('delCatConfirm').onclick=()=>{
    data.categories[type]=(data.categories[type]||[]).filter(x=>x!==name);
    if(data.categoryIcons) delete data.categoryIcons[name];
    if(data.budgets&&data.budgets[name]!==undefined) delete data.budgets[name];
    (data.transactions||[]).forEach(t=>{if(t.category===name)t.category='Diğer';});
    save();modal.remove();render();
  };
  modal.onclick=e=>{if(e.target===modal)modal.remove();};
}
function openAddCategoryModal(type){
  ensureCategorySuggestionStyles();
  const incomeIconPriority=['banknoteUp','handCoins','briefcaseBusiness','chartLine','walletCards','coins','award','housePlus','badgeLira','store','handshake','building','smartphoneNfc','arrowUpCircle','gift','receipt','motorcycle','bank','wallet','piggyBank'];
  const iconKeys=type==='income'?[...incomeIconPriority,...CATEGORY_ICON_KEYS.filter(k=>!incomeIconPriority.includes(k))]:CATEGORY_ICON_KEYS;
  let selectedIcon=type==='income'?'banknoteUp':'tag',viewportHandler=null,closed=false;
  const html='<div class="settings-modal form-editor-overlay category-editor-overlay" id="addCatModal"><section class="quick-add-sheet form-editor-sheet category-editor-sheet" role="dialog" aria-modal="true" aria-labelledby="addCatTitle"><div class="form-editor-handle" aria-hidden="true"></div><div class="settings-modal-card add-cat-card form-editor-card"><div class="picker-title"><span class="picker-modal-icon">'+sicon('tag')+'</span><div><h3 id="addCatTitle">'+(type==='income'?'Gelir':'Gider')+' kategorisi ekle</h3><p>İsim ve ikon seç.</p></div></div><div class="goal-field category-name-field"><label for="newCatName">Kategori adı</label><input id="newCatName" maxlength="40" placeholder="Örn: Elektrik, kira, yakıt" autocomplete="off" enterkeyhint="done"><small class="category-icon-suggestion" id="newIconSuggestion" aria-live="polite">Kategori adını yaz; uygun ikon otomatik öne çıksın.</small></div><div class="goal-field category-icon-field"><label>İkon</label><div class="icon-picker-grid" id="iconPickerGrid">'+iconKeys.map(k=>'<button type="button" class="icon-pick-btn'+(k===selectedIcon?' active':'')+'" data-icon="'+k+'" aria-label="'+k+'" aria-pressed="'+(k===selectedIcon?'true':'false')+'">'+sicon(k)+'</button>').join('')+'</div></div><div class="goal-actions category-editor-actions"><button type="button" class="goal-cancel" id="addCatCancel">Vazgeç</button><button type="button" class="goal-primary" id="addCatSave">Ekle</button></div></div></section></div>';
  document.getElementById('addCatModal')?.remove();
  document.body.insertAdjacentHTML('beforeend',html);
  const modal=document.getElementById('addCatModal'),sheet=modal.querySelector('.category-editor-sheet');
  const grid=document.getElementById('iconPickerGrid'),input=document.getElementById('newCatName'),suggestion=document.getElementById('newIconSuggestion');
  const originalIconOrder=Array.from(grid.querySelectorAll('.icon-pick-btn'));
  const restoreIconOrder=()=>originalIconOrder.forEach(btn=>grid.appendChild(btn));
  const applySuggestion=value=>{
    const key=suggestCategoryIcon(value);
    if(!key){restoreIconOrder();if(suggestion)suggestion.textContent='Uygun ikon için kategori adını yaz.';return;}
    const btn=grid.querySelector('[data-icon="'+key+'"]');
    if(!btn)return;
    grid.prepend(btn);
    selectedIcon=key;
    grid.querySelectorAll('.icon-pick-btn').forEach(b=>{b.classList.remove('active','suggested-match');b.setAttribute('aria-pressed','false');b.style.boxShadow='';b.style.transform=''});
    btn.classList.add('active','suggested-match');btn.setAttribute('aria-pressed','true');
    btn.style.boxShadow='0 0 0 2px var(--accent),0 0 22px rgba(124,92,255,.55)';
    btn.style.transform='translateY(-3px)';
    btn.scrollIntoView({behavior:'smooth',block:'nearest',inline:'nearest'});
    if(suggestion)suggestion.textContent='Önerilen ikon: '+key;
  };
  input.addEventListener('input',()=>applySuggestion(input.value));
  const close=()=>{if(closed)return;closed=true;if(window.visualViewport&&viewportHandler){window.visualViewport.removeEventListener('resize',viewportHandler);window.visualViewport.removeEventListener('scroll',viewportHandler)}modal.remove()};
  const syncKeyboardLayout=()=>{
    const vv=window.visualViewport;
    const viewportHeight=vv&&vv.height?vv.height:window.innerHeight;
    modal.style.setProperty('--category-viewport-height',Math.round(viewportHeight)+'px');
    modal.style.setProperty('--category-viewport-offset-top',Math.round(vv&&Number.isFinite(vv.offsetTop)?vv.offsetTop:0)+'px');
    const keyboardOpen=!!(document.activeElement===input&&vv&&window.innerHeight-vv.height>100);
    modal.classList.toggle('keyboard-open',keyboardOpen);
    if(keyboardOpen)requestAnimationFrame(()=>{input.scrollIntoView({block:'nearest',behavior:'instant'});});
  };
  viewportHandler=syncKeyboardLayout;
  if(window.visualViewport){window.visualViewport.addEventListener('resize',viewportHandler);window.visualViewport.addEventListener('scroll',viewportHandler)}
  input.addEventListener('focus',()=>{modal.classList.add('keyboard-open');syncKeyboardLayout()});
  input.addEventListener('blur',()=>{setTimeout(()=>{if(!closed){modal.classList.remove('keyboard-open');syncKeyboardLayout()}},120)});
  input.addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();input.blur()}});
  grid.querySelectorAll('.icon-pick-btn').forEach(btn=>{
    btn.onclick=()=>{
      selectedIcon=btn.dataset.icon;
      grid.querySelectorAll('.icon-pick-btn').forEach(b=>{b.classList.remove('active');b.setAttribute('aria-pressed','false')});
      btn.classList.add('active');btn.setAttribute('aria-pressed','true');
    };
  });
  document.getElementById('addCatCancel').onclick=close;
  document.getElementById('addCatSave').onclick=()=>{
    const n=(input.value||'').trim();
    if(!n){showAlertCard('Kategori adı girin.','Eksik bilgi','error');input.focus();return;}
    if((data.categories[type]||[]).includes(n)){showAlertCard('Bu kategori zaten var.','Kategori eklenemedi','error');input.focus();return;}
    data.categories[type].unshift(n);
    data.categoryIcons=data.categoryIcons||{};
    data.categoryIcons[n]=selectedIcon;
    save();close();render();
  };
  modal.onclick=e=>{if(e.target===modal)close()};
  syncKeyboardLayout();
}
function localDateISO(date=new Date()){
  const y=date.getFullYear();
  const m=String(date.getMonth()+1).padStart(2,'0');
  const d=String(date.getDate()).padStart(2,'0');
  return y+'-'+m+'-'+d;
}
function formatDateTR(iso){
  if(!iso) return '';
  const d=new Date(iso+'T00:00:00');
  if(isNaN(d)) return iso;
  const months=['Ocak','Şubat','Mart','Nisan','Mayıs','Haziran','Temmuz','Ağustos','Eylül','Ekim','Kasım','Aralık'];
  const days=['Paz','Pzt','Sal','Çar','Per','Cum','Cmt'];
  return d.getDate()+' '+months[d.getMonth()]+' '+d.getFullYear()+' · '+days[d.getDay()];
}
function styledSelectMarkup(id,values,selectedValue,title,iconKey='account',placeholder='Seç'){
 const options=(Array.isArray(values)?values:[]).map(item=>typeof item==='object'&&item!==null?{value:String(item.value??''),label:String(item.label??item.value??'')}:{value:String(item??''),label:String(item??'')}).filter(item=>item.value!=='');
 const selected=String(selectedValue??'');
 const current=options.find(item=>item.value===selected)||options[0]||null;
 const optionHtml=(current&&selected!==''?'<option value="">'+esc(placeholder)+'</option>':'<option value="" '+(!current?'selected':'')+'>'+esc(placeholder)+'</option>')+options.map(item=>'<option value="'+esc(item.value)+'" '+(current&&item.value===current.value?'selected':'')+'>'+esc(item.label)+'</option>').join('');
 return '<div class="select-wrap picker-wrap themed-picker-wrap"><select id="'+esc(id)+'" class="field picker-hidden">'+optionHtml+'</select><button type="button" class="field picker-trigger themed-picker-trigger" data-styled-select="'+esc(id)+'" data-select-title="'+esc(title)+'" data-select-icon="'+esc(iconKey)+'"><span class="picker-value">'+esc(current?current.label:placeholder)+'</span><span class="chevron">›</span></button></div>';
}
function syncStyledSelectLabel(id){
 const select=document.getElementById(id),trigger=document.querySelector('[data-styled-select="'+id+'"]');
 if(!select||!trigger)return;
 const option=select.options[select.selectedIndex],value=trigger.querySelector('.picker-value');
 if(value)value.textContent=option?option.textContent:(trigger.dataset.selectTitle||'Seç');
 trigger.disabled=!!select.disabled;
 trigger.setAttribute('aria-disabled',String(!!select.disabled));
}
function bindStyledSelects(root=document){
 if(!root)return;
 const triggers=[];
 if(root.matches&&root.matches('[data-styled-select]'))triggers.push(root);
 if(root.querySelectorAll)triggers.push(...root.querySelectorAll('[data-styled-select]'));
 triggers.forEach(trigger=>{
  if(trigger.dataset.styledSelectBound==='1')return;
  trigger.dataset.styledSelectBound='1';
  const source=document.getElementById(trigger.dataset.styledSelect);
  if(source&&!source.dataset.styledChangeBound){source.dataset.styledChangeBound='1';source.addEventListener('change',()=>syncStyledSelectLabel(source.id))}
  syncStyledSelectLabel(trigger.dataset.styledSelect);
  trigger.onclick=()=>{
   const select=document.getElementById(trigger.dataset.styledSelect);
   if(!select||select.disabled)return;
   const options=Array.from(select.options).filter(option=>option.value!=='');
   const title=trigger.dataset.selectTitle||'Seçim yap',iconKey=trigger.dataset.selectIcon||'account';
   const isCategory=/category|cat/i.test(select.id||'');
   const activeKind=document.getElementById('incomeBtn')?.classList.contains('active')?'income':document.getElementById('expenseBtn')?.classList.contains('active')?'expense':'neutral';
   const pickerKind=isCategory?' picker-kind-'+activeKind:'';
   const itemMarkup=option=>{
    const label=option.textContent;
    const itemIcon=isCategory?getCategoryIcon(label):sicon(iconKey==='account'?'wallet':iconKey);
    return '<button type="button" class="picker-item '+(option.value===select.value?'active':'')+'" data-styled-value="'+esc(option.value)+'"><span class="picker-item-main"><span class="picker-item-icon">'+itemIcon+'</span><span class="picker-item-label">'+esc(label)+'</span></span><span class="picker-check">'+(option.value===select.value?'✓':'')+'</span></button>';
   };
   const html='<div class="settings-modal picker-modal'+pickerKind+'" id="styledSelectModal"><div class="settings-modal-card picker-card"><div class="picker-title"><span class="picker-modal-icon">'+sicon(isCategory?'category':iconKey)+'</span><div><h3>'+esc(title)+'</h3><p>Bir seçim yap.</p></div></div><div class="picker-list">'+(options.length?options.map(itemMarkup).join(''):'<div class="picker-empty">Seçilebilecek kayıt bulunamadı.</div>')+'</div><button type="button" class="modal-close" id="styledSelectClose">Kapat</button></div></div>';
   document.getElementById('styledSelectModal')?.remove();
   document.body.insertAdjacentHTML('beforeend',html);
   const modal=document.getElementById('styledSelectModal');
   modal.querySelectorAll('[data-styled-value]').forEach(button=>button.onclick=()=>{
    select.value=button.dataset.styledValue;
    syncStyledSelectLabel(select.id);
    select.dispatchEvent(new Event('change',{bubbles:true}));
    modal.remove();
   });
   document.getElementById('styledSelectClose').onclick=()=>modal.remove();
   modal.onclick=event=>{if(event.target===modal)modal.remove()};
  };
 });
}
function nativeSelectTitle(select){
 const labels=[];
 if(select.labels&&select.labels.length)labels.push(...Array.from(select.labels).map(label=>label.textContent));
 const field=select.closest('.goal-field,.goal-field-row,.setting-field,.form-field');
 const nested=field&&field.querySelector('label');
 if(nested)labels.push(nested.textContent);
 const prev=select.previousElementSibling;
 if(prev&&prev.tagName==='LABEL')labels.push(prev.textContent);
 const text=labels.map(x=>String(x||'').trim()).find(Boolean);
 return text?text.replace(/[:：]$/,'')+' seç':'Seçim yap';
}
function nativeSelectIcon(select){
 const id=String(select.id||'').toLowerCase();
 if(/cat|kategori/.test(id))return 'category';
 if(/account|hesap/.test(id))return 'account';
 if(/remind|bildir|day/.test(id))return 'calendar';
 if(/direction|type|kind/.test(id))return 'dots';
 return 'category';
}
function enhanceNativeSelect(select){
 if(!select||select.tagName!=='SELECT'||select.dataset.dengePickerEnhanced==='1'||select.classList.contains('picker-hidden'))return;
 if(!select.id)select.id='denge-select-'+(++window.__dengeNativePickerId|| (window.__dengeNativePickerId=1));
 const id=select.id,title=nativeSelectTitle(select),icon=nativeSelectIcon(select),parent=select.parentNode;
 if(!parent)return;
 const wrapper=document.createElement('div');wrapper.className='select-wrap picker-wrap themed-picker-wrap native-select-control';
 const button=document.createElement('button');button.type='button';button.className='field picker-trigger themed-picker-trigger';
 button.dataset.styledSelect=id;button.dataset.selectTitle=title;button.dataset.selectIcon=icon;
 const value=document.createElement('span');value.className='picker-value';
 const selected=select.options[select.selectedIndex];value.textContent=selected?selected.textContent:title;
 const chevron=document.createElement('span');chevron.className='chevron';chevron.textContent='›';
 button.append(value,chevron);parent.insertBefore(wrapper,select);wrapper.append(select,button);
 select.classList.add('picker-hidden');select.dataset.dengePickerEnhanced='1';
 if(!select.dataset.styledChangeBound){select.dataset.styledChangeBound='1';select.addEventListener('change',()=>syncStyledSelectLabel(id))}
 syncStyledSelectLabel(id);
}
function nativeDateTitle(input){
 const labels=[];
 if(input.labels&&input.labels.length)labels.push(...Array.from(input.labels).map(label=>label.textContent));
 const field=input.closest('.goal-field,.goal-field-row,.setting-field,.form-field');
 const nested=field&&field.querySelector('label');
 if(nested)labels.push(nested.textContent);
 const prev=input.previousElementSibling;
 if(prev&&prev.tagName==='LABEL')labels.push(prev.textContent);
 return labels.map(x=>String(x||'').trim()).find(Boolean)||'Tarih seçin';
}
function enhanceNativeDate(input){
 if(!input||input.tagName!=='INPUT'||input.type!=='date'||input.dataset.dengeDateEnhanced==='1'||input.closest('.styled-date-control'))return;
 if(!input.id)input.id='denge-date-'+(++window.__dengeNativeDateId|| (window.__dengeNativeDateId=1));
 const title=nativeDateTitle(input),id=input.id,parent=input.parentNode;
 if(!parent)return;
 const wrapper=document.createElement('div');wrapper.className='styled-date-control native-date-control';
 const button=document.createElement('button');button.type='button';button.className='field picker-trigger date-trigger styled-date-trigger';
 button.dataset.styledDate=id;button.dataset.datePlaceholder=title;
 button.dataset.dateAllowEmpty=String(['goalDate','transactionDateFrom','transactionDateTo'].includes(id));
 const icon=document.createElement('span');icon.className='date-icon';icon.innerHTML=sicon('calendar');
 const label=document.createElement('span');label.className='date-label';label.textContent=input.value?formatDateTR(input.value):title;
 const chevron=document.createElement('span');chevron.className='chevron';chevron.textContent='›';
 button.append(icon,label,chevron);parent.insertBefore(wrapper,input);wrapper.append(input,button);
 input.classList.add('picker-hidden');input.dataset.dengeDateEnhanced='1';input.tabIndex=-1;input.setAttribute('aria-hidden','true');
 if(!input.dataset.styledDateChangeBound){input.dataset.styledDateChangeBound='1';input.addEventListener('change',()=>{label.textContent=input.value?formatDateTR(input.value):title})}
}
function enhanceNativePickers(root=document){
 if(!root)return;
 const selects=[],dates=[];
 if(root.matches&&root.matches('select'))selects.push(root);
 if(root.matches&&root.matches('input[type="date"]'))dates.push(root);
 if(root.querySelectorAll){selects.push(...root.querySelectorAll('select'));dates.push(...root.querySelectorAll('input[type="date"]'))}
 selects.forEach(enhanceNativeSelect);dates.forEach(enhanceNativeDate);
 bindStyledSelects(root);bindStyledDatePickers(root);
}
function installPickerObserver(){
 if(window.__dengePickerObserver)return;
 if(typeof MutationObserver==='undefined')return;
 const observer=new MutationObserver(mutations=>{
  mutations.forEach(m=>{
   if(m.type==='attributes'&&m.target&&m.target.tagName==='SELECT')syncStyledSelectLabel(m.target.id);
   if(m.type==='childList'){
    if(m.target&&m.target.tagName==='SELECT')syncStyledSelectLabel(m.target.id);
    m.addedNodes.forEach(node=>{if(node&&node.nodeType===1)enhanceNativePickers(node)});
   }
  });
 });
 observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['disabled']});
 window.__dengePickerObserver=observer;
}
function styledDatePickerMarkup(id,value,placeholder='Tarih seç',allowEmpty=false){
 const iso=String(value||'');
 return '<div class="styled-date-control"><input type="hidden" id="'+esc(id)+'" value="'+esc(iso)+'"><button type="button" class="field picker-trigger date-trigger styled-date-trigger" data-styled-date="'+esc(id)+'" data-date-placeholder="'+esc(placeholder)+'" data-date-allow-empty="'+(allowEmpty?'true':'false')+'"><span class="date-icon">'+sicon('calendar')+'</span><span class="date-label">'+esc(iso?formatDateTR(iso):placeholder)+'</span><span class="chevron">›</span></button></div>';
}
function bindStyledDatePickers(root=document){
 if(!root)return;
 const triggers=[];
 if(root.matches&&root.matches('[data-styled-date]'))triggers.push(root);
 if(root.querySelectorAll)triggers.push(...root.querySelectorAll('[data-styled-date]'));
 triggers.forEach(trigger=>{
  if(trigger.dataset.styledDateBound==='1')return;
  trigger.dataset.styledDateBound='1';
  trigger.onclick=()=>{
   const input=document.getElementById(trigger.dataset.styledDate);
   if(input)openDateCalendar(input,trigger.querySelector('.date-label'),{allowEmpty:trigger.dataset.dateAllowEmpty==='true',placeholder:trigger.dataset.datePlaceholder||'Tarih seç'});
  };
 });
}
function openDateCalendar(inputEl,labelEl,options){
  if(!inputEl)return;
  const config=options||{};
  const cur=inputEl.value||localDateISO();
  const parts=cur.split('-').map(Number);
  let view=new Date(parts[0],parts[1]-1,1,12);
  let selected=cur;
  const monthsTR=['Ocak','Şubat','Mart','Nisan','Mayıs','Haziran','Temmuz','Ağustos','Eylül','Ekim','Kasım','Aralık'];
  const daysTR=['Pzt','Sal','Çar','Per','Cum','Cmt','Paz'];
  const daysShort=['Paz','Pzt','Sal','Çar','Per','Cum','Cmt'];
  const monthStart=()=>new Date(view.getFullYear(),view.getMonth(),1,12);
  const dateParts=iso=>{const p=String(iso||'').split('-').map(Number);return p.length===3&&p.every(Number.isFinite)?p:null};
  const buildGrid=()=>{
    const y=view.getFullYear(),m=view.getMonth();
    const first=new Date(y,m,1,12);
    const start=(first.getDay()+6)%7;
    const daysIn=new Date(y,m+1,0,12).getDate();
    const prevDays=new Date(y,m,0,12).getDate();
    let cells='';
    const todayIso=localDateISO();
    for(let i=0;i<42;i++){
      let day,cls='cal-day',iso;
      if(i<start){
        day=prevDays-start+i+1;
        cls+=' muted';
        iso=localDateISO(new Date(y,m-1,day,12));
      }else if(i>=start+daysIn){
        day=i-start-daysIn+1;
        cls+=' muted';
        iso=localDateISO(new Date(y,m+1,day,12));
      }else{
        day=i-start+1;
        iso=localDateISO(new Date(y,m,day,12));
      }
      if(iso===selected)cls+=' selected';
      if(iso===todayIso)cls+=' today';
      cells+='<button type="button" class="'+cls+'" data-iso="'+iso+'" aria-pressed="'+(iso===selected?'true':'false')+'">'+day+'</button>';
    }
    return cells;
  };
  const html='<div class="cal-modal" id="calModal" role="dialog" aria-modal="true" aria-label="Tarih seç">'+
    '<div class="cal-card"><div class="cal-header"><div class="cal-year" id="calYear"></div><div class="cal-big" id="calSelectedLabel"></div></div>'+
    '<div class="cal-nav"><button type="button" class="cal-nav-btn" id="calPrev" aria-label="Önceki ay">‹</button><span class="cal-month-label" id="calMonthLabel"></span><button type="button" class="cal-nav-btn" id="calNext" aria-label="Sonraki ay">›</button></div>'+
    '<div class="cal-weekdays">'+daysTR.map(d=>'<span>'+d+'</span>').join('')+'</div>'+
    '<div class="cal-grid" id="calGrid"></div>'+
    '<div class="cal-actions"><button type="button" class="cal-clear" id="calClear">Temizle</button><button type="button" class="cal-cancel" id="calCancel">İptal</button><button type="button" class="cal-ok" id="calOk">Ayarla</button></div></div></div>';
  document.getElementById('calModal')?.remove();
  document.body.insertAdjacentHTML('beforeend',html);
  const modal=document.getElementById('calModal');
  const grid=document.getElementById('calGrid');
  const yearLabel=document.getElementById('calYear');
  const selectedLabel=document.getElementById('calSelectedLabel');
  const monthLabel=document.getElementById('calMonthLabel');
  const previousOverflow=document.body.style.overflow;
  let closed=false;
  const dateLabel=iso=>{
    const p=dateParts(iso);
    if(!p)return '';
    const d=new Date(p[0],p[1]-1,p[2],12);
    return d.getDate()+' '+monthsTR[d.getMonth()].slice(0,3)+' '+daysShort[d.getDay()];
  };
  const refreshHeader=()=>{
    const p=dateParts(selected);
    const d=p?new Date(p[0],p[1]-1,p[2],12):new Date();    yearLabel.textContent=String(view.getFullYear());
    selectedLabel.textContent=dateLabel(selected);
    monthLabel.textContent=monthsTR[view.getMonth()]+' '+view.getFullYear();
  };
  const refreshGrid=()=>{grid.innerHTML=buildGrid();};
  const refresh=()=>{refreshHeader();refreshGrid();};
  const close=()=>{
    if(closed)return;
    closed=true;
    modal.remove();
    document.body.style.overflow=previousOverflow;
  };
  const apply=()=>{
    if(closed)return;
    inputEl.value=selected;
    inputEl.setAttribute('value',selected);
    if(labelEl)labelEl.textContent=selected?formatDateTR(selected):(config.placeholder||'Tarih seç');
    try{
      inputEl.dispatchEvent(new Event('input',{bubbles:true}));
      inputEl.dispatchEvent(new Event('change',{bubbles:true}));
    }catch(_){}
    close();
  };
  document.body.style.overflow='hidden';
  refresh();
  const handleAction=e=>{
    const button=e.target&&e.target.closest?e.target.closest('button'):null;
    if(!button){
      if(e.target===modal){e.preventDefault();e.stopPropagation();close();}
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    if(button.dataset.iso){
      selected=button.dataset.iso;
      const p=dateParts(selected);
      if(p&&(button.classList.contains('muted')||p[0]!==view.getFullYear()||p[1]-1!==view.getMonth())){
        view=new Date(p[0],p[1]-1,1,12);
        refresh();
      }else{
        grid.querySelectorAll('.cal-day.selected').forEach(x=>{x.classList.remove('selected');x.setAttribute('aria-pressed','false')});
        button.classList.add('selected');
        button.setAttribute('aria-pressed','true');
        refreshHeader();
      }
      return;
    }
    if(button.id==='calPrev'){view=new Date(view.getFullYear(),view.getMonth()-1,1,12);refresh();return;}
    if(button.id==='calNext'){view=new Date(view.getFullYear(),view.getMonth()+1,1,12);refresh();return;}
    if(button.id==='calClear'){
      selected=config.allowEmpty?'':localDateISO();
      view=monthStart();
      apply();
      return;
    }
    if(button.id==='calCancel'){close();return;}
    if(button.id==='calOk'){apply();return;}
  };
  modal.addEventListener('click',e=>{
    e.preventDefault();
    e.stopPropagation();
    handleAction(e);
  });
  modal.addEventListener('contextmenu',e=>e.preventDefault());
}
function sicon(name){const a={'cache-clean':'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 15 8-8 5 5-8 8H4v-5Z"/><path d="m10 9 5 5M17 4l.8-2 .8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8ZM19 16l.6-1.5.6 1.5 1.5.6-1.5.6-.6 1.5-.6-1.5-1.5-.6 1.5-.6Z"/></svg>','rotate-ccw':'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12a9 9 0 1 0 2.64-6.36L3 8"/><path d="M3 3v5h5"/></svg>','export':'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 3.5h7l4 4V20a1.5 1.5 0 0 1-1.5 1.5h-8A1.5 1.5 0 0 1 6.5 20V5a1.5 1.5 0 0 1 1.5-1.5Z"/><path d="M13.5 3.5V8h4M12 11v6m-2.5-2.5L12 17l2.5-2.5M9 18.5h6"/></svg>',
'game':'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7.5 8h9A5.5 5.5 0 0 1 22 13.5v2.2a3.3 3.3 0 0 1-6.1 1.8L14.8 16H9.2l-1.1 1.5A3.3 3.3 0 0 1 2 15.7v-2.2A5.5 5.5 0 0 1 7.5 8Z"/><path d="M7 11v4M5 13h4M17 12h.01M19 14h.01"/></svg>',
'shopping':'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 8h14l-1 12H6L5 8Z"/><path d="M9 8a3 3 0 0 1 6 0"/></svg>',
'invoice':'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3Z"/><path d="M9 8h6M9 12h6M9 16h3"/></svg>',
'fuel':'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 20V5a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v15"/><path d="M5 20h13M8 7h6v4H8zM18 8l2 2v7a2 2 0 0 1-4 0v-2"/></svg>',
'food':'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3v8M4.5 3v5a2.5 2.5 0 0 0 5 0V3M7 11v10M17 3v18M17 3c2 2 3 4.5 3 7h-3"/></svg>',
'market':'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h16l-1 11H5L4 9Z"/><path d="M7 9V7a5 5 0 0 1 10 0v2M8 13h.01M12 13h.01M16 13h.01"/></svg>',
'health':'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20S4 15.5 4 9a4 4 0 0 1 7-2.6A4 4 0 0 1 20 9c0 6.5-8 11-8 11Z"/><path d="M9 11h6M12 8v6"/></svg>',
'pharmacy':'<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="3"/><path d="M12 8v8M8 12h8"/></svg>',
'home':'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 10 8-6 8 6v9a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-9Z"/><path d="M9 20v-6h6v6"/></svg>',
'coffee':'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 8h12v6a5 5 0 0 1-5 5H10a5 5 0 0 1-5-5V8Z"/><path d="M17 10h1.5a2.5 2.5 0 0 1 0 5H17M8 4c0 1 1 1 1 2M12 4c0 1 1 1 1 2"/></svg>',
'carwash':'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 17v-5l2-5h10l2 5v5"/><path d="M3 17h18M6 12h12M7 17v3M17 17v3M8 9h8"/></svg>',
'card':'<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M3 9h18M7 14h4"/></svg>',
'bank':'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9h18L12 4 3 9Z"/><path d="M5 10v7M9 10v7M15 10v7M19 10v7M3 19h18"/></svg>',
'transport':'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 16V8a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v8"/><path d="M4 16h16M7 19h2M15 19h2M7 10h10"/></svg>',
'tool':'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14 6 4 4M5 19l6-6M15 5a4 4 0 0 0 4 4l-7 7-4-4 7-7Z"/></svg>',
'ticket':'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16v4a2 2 0 0 0 0 4v4H4v-4a2 2 0 0 0 0-4V6Z"/><path d="M12 8v2M12 14v2"/></svg>',
'dots':'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="6" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="18" cy="12" r="1"/></svg>',
sun:'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/></svg>',
moon:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.5 15.2A8.5 8.5 0 0 1 8.8 3.5 8.5 8.5 0 1 0 20.5 15.2Z"/></svg>',
monitor:'<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8M12 17v4"/></svg>',
card:'<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 9h18M7 14h3"/></svg>',
tag:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m20.6 13.4-7.2 7.2a2 2 0 0 1-2.8 0L3.4 13.4a2 2 0 0 1-.6-1.4V5a2 2 0 0 1 2-2h7a2 2 0 0 1 1.4.6l7.4 7.4a2 2 0 0 1 0 2.4Z"/><circle cx="8" cy="8" r="1.4"/></svg>',
cloud:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 18h10a4 4 0 0 0 .5-8A6 6 0 0 0 6 8.7 4.6 4.6 0 0 0 7 18Z"/><path d="M12 11v7M9.5 13.5 12 11l2.5 2.5"/></svg>',
currency:'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M14.7 8.5c-.7-.7-1.7-1-2.8-1-1.7 0-2.8.8-2.8 2s1.1 1.7 2.8 2c1.7.3 2.8 1 2.8 2s-1.1 2-2.8 2c-1.1 0-2.1-.3-2.8-1M12 6v12"/></svg>',
shield:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 19 6v5c0 4.6-2.9 8-7 10-4.1-2-7-5.4-7-10V6l7-3Z"/><path d="M12 9v5M12 17h.01"/></svg>',
bell:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9ZM10 21h4"/></svg>',
edit:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 16.5-.8 4.3 4.3-.8L19 8.5a2.2 2.2 0 0 0-3.1-3.1L4 16.5Z"/><path d="m14.5 6.5 3 3"/></svg>',
wallet:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h14a3 3 0 0 1 3 3v8H6a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3h13"/><path d="M17 12h4v4h-4a2 2 0 0 1 0-4Z"/></svg>',
settings:'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-1.6 2.7-.1-.03a1.7 1.7 0 0 0-1.8.3l-.1.03h-3.2l-.05-.08a1.7 1.7 0 0 0-1.7-.55l-.08.02-1.6-2.7.06-.07a1.7 1.7 0 0 0-.3-1.9l-.08-.03v-2.9l.08-.03a1.7 1.7 0 0 0 .3-1.9l-.06-.07 1.6-2.7.08.02a1.7 1.7 0 0 0 1.7-.55l.05-.08h3.2l.1.03a1.7 1.7 0 0 0 1.8.3l.1-.03 1.6 2.7-.1.1a1.7 1.7 0 0 0-.3 1.9l.08.03v2.9z"/></svg>',
globe:'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a15 15 0 0 1 0 18M12 3a15 15 0 0 0 0 18"/></svg>',
info:'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 10v6M12 7h.01"/></svg>',rocket:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 4.5c2.4-1.2 4.6-1.1 5.2-.5.6.6.7 2.8-.5 5.2-1.1 2.2-3.3 4.8-6.5 6.8l-3.1-3.1c2-3.2 4.6-5.4 6.8-6.5Z"/><path d="M8.5 15.5 5 19M7 12l-3 1 3 3M12 17l-1 3 3-1"/><circle cx="16.5" cy="7.5" r="1.3"/></svg>',heart:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.8 8.8c0 5.3-8.8 10.2-8.8 10.2S3.2 14.1 3.2 8.8A4.8 4.8 0 0 1 12 6.1a4.8 4.8 0 0 1 8.8 2.7Z"/></svg>',trash:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M7 7l1 14h8l1-14M10 11v6M14 11v6"/></svg>',
plus:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',search:'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 5 5"/></svg>',target:'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r="1"/></svg>',chart:'<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="12" width="3" height="7" rx="1"/><rect x="10.5" y="8" width="3" height="11" rx="1"/><rect x="17" y="5" width="3" height="14" rx="1"/></svg>',eye:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z"/><circle cx="12" cy="12" r="2.5"/></svg>',eyeOff:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3l18 18"/><path d="M10.6 6.2A10.7 10.7 0 0 1 12 6c6 0 9.5 6 9.5 6a17.2 17.2 0 0 1-3 3.5M6.2 6.2C3.7 7.8 2.5 12 2.5 12s3.5 6 9.5 6c1.4 0 2.6-.3 3.7-.8"/></svg>',trendUp:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 16l6-6 4 4 6-7"/><path d="M15 7h5v5"/></svg>',plus:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14"/><path d="M5 12h14"/></svg>',minus:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14"/></svg>',arrowDown:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v15"/><path d="m6 13 6 6 6-6"/></svg>',
'trendDown':'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7l6 6 4-4 6 6"/><path d="M16 15h4v-4"/></svg>',
'trendFlat':'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h16"/><path d="M16 8l4 4-4 4"/></svg>',
'income':'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5"/><path d="m7 10 5-5 5 5"/><path d="M5 19h14"/></svg>',
'expense':'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14"/><path d="m7 14 5 5 5-5"/><path d="M5 5h14"/></svg>',
'transfer':'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 8h12"/><path d="m15 4 4 4-4 4"/><path d="M17 16H5"/><path d="m9 12-4 4 4 4"/></svg>',
'debt':'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M14.5 9.2c-.6-.7-1.5-1.1-2.5-1.1-1.5 0-2.5.7-2.5 1.8s1 1.5 2.5 1.8c1.5.3 2.5.9 2.5 1.9s-1 1.8-2.5 1.8c-1 0-1.9-.4-2.5-1.1"/><path d="M12 7v1.2M12 15.8V17"/></svg>',
'calendar':'<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2.5"/><path d="M3 10h18M8 3v4M16 3v4"/><path d="M8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01"/></svg>',
'category':'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h6l2 2h8v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7Z"/><path d="M4 7V5a2 2 0 0 1 2-2h3.5L12 5"/></svg>',
'account':'<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="6" width="18" height="13" rx="2.5"/><path d="M3 10h18M8 15h4"/></svg>'
};
a.wallet=a.account;a.chart=a.trendDown;a.coffee=a.food;a.heart=a.health;a.currency=a.debt;a.edit=a.tool;a.bell='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9Z"/><path d="M10 21h4"/></svg>';
a.notificationSettings='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 9a6 6 0 0 0-12 0c0 5.2-1.5 6.8-2.5 8.2-.4.6 0 1.3.8 1.3h8.1"/><path d="M10 21h2"/><circle cx="18" cy="17" r="3"/><path d="m18 12.8.7 1.1 1.3.2-.5 1.2.5 1.2-.5 1.2-1.3.2-.7 1.1-.7-1.1-1.3-.2.5-1.2-.5-1.2 1.3-.2.7-1.1Z"/></svg>';a.monitor=a.account;a.pharmacy=a.health;a.carwash=a.tool;a.trendUp=a.income;
a.apartment='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 21V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17M2 21h20M8 7h1M12 7h1M8 11h1M12 11h1M8 15h1M12 15h1M18 9h2v12"/></svg>';
a.bed='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 20V5M3 16h18v4M3 12h18a2 2 0 0 1 2 2v2M7 12V9a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v3"/></svg>';
a.sofa='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12V9a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v3M3 12a2 2 0 0 0-2 2v4h22v-4a2 2 0 0 0-2-2M5 18v3M19 18v3"/></svg>';
a.lightbulb='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18h6M10 22h4M8.2 14.5A7 7 0 1 1 15.8 14.5c-.9.7-1.3 1.5-1.5 2.5h-4.6c-.2-1-.6-1.8-1.5-2.5Z"/></svg>';
a.droplet='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3s7 7.2 7 12a7 7 0 0 1-14 0c0-4.8 7-12 7-12Z"/></svg>';
a.plug='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 7V3M15 7V3M7 7h10v4a5 5 0 0 1-5 5v5M12 16v5"/></svg>';
a.wifi='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9a14 14 0 0 1 18 0M6 12a9 9 0 0 1 12 0M9.5 15.5a4 4 0 0 1 5 0M12 19h.01"/></svg>';
a.phone='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z"/><path d="M10 18h4"/></svg>';
a.shoppingCart='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4h2l2.2 11.2a2 2 0 0 0 2 1.6h8.7a2 2 0 0 0 2-1.6L21 8H6"/><circle cx="10" cy="20" r="1"/><circle cx="18" cy="20" r="1"/></svg>';
a.shoppingBag='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 8h14l-1 13H6L5 8Z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/></svg>';
a.package='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="M3 8v9l9 5 9-5V8M12 13v9"/></svg>';
a.shirt='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m8 4 4 2 4-2 5 4-3 4-2-1v9H8v-9l-2 1-3-4 5-4Z"/></svg>';
a.laundry='<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="3" width="16" height="18" rx="2"/><circle cx="12" cy="13" r="5"/><path d="M8 6h.01M11 6h.01"/></svg>';
a.pizza='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 4 16 16C17 7 11 3 4 4Z"/><path d="m4 4 9 17M9 10h.01M13 14h.01"/></svg>';
a.cake='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h16v8H4zM3 12a3 3 0 0 1 6 0 3 3 0 0 1 6 0 3 3 0 0 1 6 0M8 4v3M12 3v4M16 4v3"/></svg>';
a.car='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 11 2-5h10l2 5M3 11h18v7H3zM6 18v2M18 18v2M6 14h.01M18 14h.01"/></svg>';
a.motorcycle='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="6" cy="17" r="3"/><circle cx="18" cy="17" r="3"/><path d="m6 17 4-7h4l4 7M10 10l-2-3H5M13 10l2-3h3"/></svg>';
a.bike='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="6" cy="17" r="3"/><circle cx="18" cy="17" r="3"/><path d="m6 17 5-8 4 8H6M10 9h3M15 7h2"/></svg>';
a.bus='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 18V6a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v12M5 10h14M5 16h14M8 21v-3M16 21v-3"/><circle cx="8" cy="14" r=".7"/><circle cx="16" cy="14" r=".7"/></svg>';
a.train='<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="3" width="14" height="16" rx="3"/><path d="M5 11h14M9 19l-2 3M15 19l2 3M9 7h.01M15 7h.01"/></svg>';
a.plane='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 11 18-7-7 18-3-8-8-3Z"/><path d="m11 14 5-5"/></svg>';
a.parking='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 21V3h7a6 6 0 0 1 0 12H6"/><path d="M10 7v4h3a2 2 0 0 0 0-4h-3"/></svg>';
a.hammer='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14 5 5 5M12 7l5-5 5 5-5 5M3 21l10-10"/></svg>';
a.wrench='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 6a5 5 0 0 0 6 6L10 22l-4-4L17 7a5 5 0 0 0-6-6"/></svg>';
a.briefcase='<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="7" width="18" height="14" rx="2"/><path d="M8 7V4h8v3M3 12h18M10 12v2h4v-2"/></svg>';
a.cash='<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2.5" y="5" width="19" height="14" rx="2"/><path d="M7 9h.01M17 15h.01M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z"/></svg>';
a.coins='<svg viewBox="0 0 24 24" aria-hidden="true"><ellipse cx="9" cy="6" rx="6" ry="3"/><path d="M3 6v5c0 1.7 2.7 3 6 3M3 11v5c0 1.7 2.7 3 6 3M15 10c3.3 0 6 1.3 6 3v5c0 1.7-2.7 3-6 3s-6-1.3-6-3v-5c0-1.7 2.7-3 6-3Z"/><path d="M9 13c0 1.7 2.7 3 6 3s6-1.3 6-3"/></svg>';
a.piggyBank='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 10a7 7 0 0 0-6-4H8a6 6 0 0 0-5 9l-1 3h4l1-2h7l1 2h3l-1-4a6 6 0 0 0 2-4Z"/><path d="M8 6V4M13 10h.01M19 8l2-2"/></svg>';
a.banknote='<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="5" width="20" height="14" rx="2"/><circle cx="12" cy="12" r="3"/><path d="M6 9h.01M18 15h.01"/></svg>';
a.percent='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="7" cy="7" r="3"/><circle cx="17" cy="17" r="3"/><path d="m19 5-14 14"/></svg>';
a.bitcoin='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4v16M15 4v16M7 7h7a3 3 0 0 1 0 6H7h8a3 3 0 0 1 0 6H7"/></svg>';
a.chartPie='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v9h9A9 9 0 1 1 12 3Z"/><path d="M15 3.5A8 8 0 0 1 20.5 9H15V3.5Z"/></svg>';
a.calculator='<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="2" width="16" height="20" rx="2"/><path d="M8 6h8v4H8zM8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01M16 18h.01"/></svg>';
a.investment='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 20h18M5 17l5-5 3 3 7-8M15 7h5v5"/></svg>';
a.laptop='<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="16" height="12" rx="2"/><path d="M2 20h20l-2-4H4l-2 4Z"/></svg>';
a.printer='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9V3h12v6M6 17H4a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2M6 14h12v7H6z"/></svg>';
a.book='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h13a3 3 0 0 1 3 3v13H7a3 3 0 0 1-3-3V4Z"/><path d="M4 17a3 3 0 0 1 3-3h13"/></svg>';
a.graduation='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m2 9 10-5 10 5-10 5L2 9Z"/><path d="M6 11v5c4 3 8 3 12 0v-5M22 9v6"/></svg>';
a.baby='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M8 14s1.5 2 4 2 4-2 4-2M9 9h.01M15 9h.01M9 4l-1-2M15 4l1-2"/></svg>';
a.hospital='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 21V5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v16M2 21h20M10 21v-5h4v5"/><path d="M12 6v6M9 9h6"/></svg>';
a.tooth='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3c-3-2-7 0-7 4 0 6 3 14 5 14 1 0 1-5 2-5s1 5 2 5c2 0 5-8 5-14 0-4-4-6-7-4Z"/></svg>';
a.paw='<svg viewBox="0 0 24 24" aria-hidden="true"><ellipse cx="12" cy="16" rx="5" ry="4"/><circle cx="5" cy="9" r="2"/><circle cx="10" cy="5" r="2"/><circle cx="15" cy="5" r="2"/><circle cx="20" cy="9" r="2"/></svg>';
a.gift='<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="9" width="18" height="12" rx="1"/><path d="M2 9h20v4H2zM12 9v12M12 9H8a2 2 0 1 1 2-2l2 2ZM12 9h4a2 2 0 1 0-2-2l-2 2Z"/></svg>';
a.dumbbell='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9v6M7 6v12M17 6v12M21 9v6M7 12h10"/></svg>';
a.football='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m12 7 3 2-1 4h-4l-1-4 3-2ZM8 4l1 5M16 4l-1 5M5 15l5-2M19 15l-5-2M9 20l2-7M15 20l-2-7"/></svg>';
a.music='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>';
a.film='<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4"/></svg>';
a.travel='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 3 8l9 4 9-4-9-5Z"/><path d="M3 8v8l9 5 9-5V8M12 12v9"/></svg>';
a.suitcase='<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="7" width="18" height="14" rx="2"/><path d="M8 7V4h8v3M3 12h18M10 12v2h4v-2"/></svg>';
a.map='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3V6Z"/><path d="M9 3v15M15 6v15"/></svg>';
a.leaf='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 4C10 4 4 8 4 15a5 5 0 0 0 5 5c7 0 11-6 11-16Z"/><path d="M4 20c3-5 7-8 12-11"/></svg>';
a.tree='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 22V13M7 17h10M12 2 5 12h14L12 2ZM7 12l-3 5h16l-3-5"/></svg>';
a.sun='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/></svg>';
a.umbrella='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12a9 9 0 0 1 18 0H3ZM12 12v7a2 2 0 0 0 4 0"/></svg>';
a.key='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="8" cy="15" r="4"/><path d="m11 12 9-9M16 7l2 2M18 5l2 2"/></svg>';
a.lock='<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/></svg>';
a.cleaning='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 20 8-8M10 6l8 8M14 4l6 6M3 21h7M5 3l3 3M4 7l4-4"/></svg>';
a.water='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3s7 7.2 7 12a7 7 0 0 1-14 0c0-4.8 7-12 7-12Z"/><path d="M9 16a3 3 0 0 0 3 2"/></svg>';
a.internet='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a15 15 0 0 1 0 18M12 3a15 15 0 0 0 0 18"/></svg>';
a.donation='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20s-8-4.5-8-10a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 5.5-8 10-8 10Z"/><path d="M12 9v6M9 12h6"/></svg>';a.flame='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 22a7 7 0 0 0 7-7c0-4-3-6-4-11-2 2-3 4-3 6-2-1-3-3-3-5-3 3-4 6-4 10a7 7 0 0 0 7 7Z"/><path d="M12 22a3 3 0 0 0 3-3c0-2-2-3-3-5-1 2-3 3-3 5a3 3 0 0 0 3 3Z"/></svg>';
a.scissors='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="m8.2 8.2 12 12M8.2 15.8 20 4M14 10l-3 3"/></svg>';
a.tax='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 3h14v18l-3-2-4 2-4-2-3 2V3Z"/><path d="M8 8h8M8 12h3M14 12h2M8 16h8"/></svg>';
a.handCoins='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v5a2 2 0 0 0 2 2h3"/><path d="M8 14h5l2-2a2 2 0 0 1 3 0l3 3-5 5H9l-5-4a2 2 0 0 1 2-3h2Z"/><circle cx="16" cy="7" r="3"/></svg>';
a.banknoteUp='<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="7" width="20" height="14" rx="2"/><path d="M12 17V3m-4 4 4-4 4 4M6 11h.01M18 17h.01"/></svg>';
a.chartLine='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3v18h18M6 15l5-5 4 3 6-7M16 6h5v5"/></svg>';
a.walletCards='<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 9h18M7 14h4M7 3h10"/></svg>';
a.handshake='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 12 4-4 4 1 2-1 4 1 4 4-3 3-3-2-3 2-4-2-2 2-3-4Z"/><path d="m7 8 3-3 4 1 2 2M9 14l3 2M13 13l3 2"/></svg>';
a.store='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 10h18l-2-6H5l-2 6ZM5 10v10h14V10M9 20v-6h6v6M3 10a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0"/></svg>';
a.building='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 21V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17M2 21h20M8 7h1M12 7h1M8 11h1M12 11h1M8 15h1M12 15h1M18 10h2v11"/></svg>';
a.smartphoneNfc='<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="2" width="14" height="20" rx="2"/><path d="M9 18h6M9 7a4 4 0 0 1 0 6M12 5a7 7 0 0 1 0 10"/></svg>';
a.housePlus='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-6M7 21v-7h6v7M17 15h6M20 12v6"/></svg>';
a.award='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="6"/><path d="m8 13-2 9 6-3 6 3-2-9M9 8l2 2 4-4"/></svg>';
a.badgeLira='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2 20 6v12l-8 4-8-4V6l8-4Z"/><path d="M10 6v12M8 9l7-3M8 12h7M8 15h6"/></svg>';
a.briefcaseBusiness='<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="7" width="18" height="14" rx="2"/><path d="M8 7V4h8v3M3 12h18M10 12v2h4v-2"/></svg>';
a.arrowUpCircle='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 17V7m-4 4 4-4 4 4"/></svg>';
a.historyBell='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9Z"/><path d="M10 21h4M17 3l2-1M19 5l2 0"/></svg>';
a.scale='<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 7.5h13a3 3 0 0 1 3 3V19H7a4 4 0 0 1-4-4V6a3 3 0 0 1 3-3h12"/><path d="M3.5 8H18"/><path d="M16.5 13.5h4.5v3h-4.5a1.5 1.5 0 0 1 0-3Z"/><path d="M8 11.5a3 3 0 0 1 4.8-2.4M12.8 9.1l-.1 2.2-2.1-.1M12.5 16a3 3 0 0 1-4.8 2.4M7.7 18.4l.1-2.2 2.1.1"/></svg>';
a['shield-check']='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 19 6v5.5c0 4.4-3 7.7-7 9.5-4-1.8-7-5.1-7-9.5V6l7-3Z"/><path d="m8.5 12 2.3 2.3 4.8-5"/></svg>';
a['list-checks']='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 6 1.5 1.5L8 5M11 6h9M4 12l1.5 1.5L8 11M11 12h9M4 18l1.5 1.5L8 17M11 18h9"/></svg>';
a['check-circle']='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m8 12 2.5 2.5L16.5 9"/></svg>';
a['arrow-down-left']='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 5 5 19M5 10v9h9"/></svg>';
a.sparkles='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 1.6 5.4L19 10l-5.4 1.6L12 17l-1.6-5.4L5 10l5.4-1.6L12 3Z"/><path d="m19 15 .8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15ZM5 3l.6 1.4L7 5l-1.4.6L5 7l-.6-1.4L3 5l1.4-.6L5 3Z"/></svg>';
a['arrow-left-right']='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h15l-4-4m4 4-4 4M20 16H5l4-4m-4 4 4 4"/></svg>';
a.inbox='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16l2 10v4H2v-4L4 5Z"/><path d="M2 14h5l2 3h6l2-3h5M12 7v6m-3-3 3 3 3-3"/></svg>';
a['calendar-plus']='<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18M12 13v5m-2.5-2.5h5"/></svg>';
return a[name]||a.info}
function debtDirectionOf(debt){return debt&&debt.direction==='payable'?'payable':'receivable'}
function showDebtRecordModal(debtId){
 const editing=debtId!=null,debt=editing?(data.debts||[]).find(d=>String(d.id)===String(debtId)):null;
 if(editing&&!debt)return;
 const source=debt||{},direction=debtDirectionOf(source),accounts=selectableAccounts().map(a=>a.name);
 const title=editing?'Borç / alacak kaydını düzenle':'Yeni borç / alacak kaydı';
 const html='<div class="settings-modal" id="debtRecordModal"><div class="settings-modal-card goal-modal-card"><div class="picker-title"><span class="picker-modal-icon">'+sicon('debt')+'</span><div><h3>'+title+'</h3><p>Paranın kimden kime geçtiğini seç.</p></div></div><div class="goal-fields"><div class="goal-field"><label>Durum</label><select id="debtDirection" class="account-type-field"><option value="receivable" '+(direction==='receivable'?'selected':'')+'>Alacağım var · Ben borç verdim</option><option value="payable" '+(direction==='payable'?'selected':'')+'>Borçluyum · Ben borç aldım</option></select></div><div class="goal-field"><label>Kişi</label><input id="debtRecordPerson" maxlength="70" placeholder="Kişi adı" value="'+esc(source.person||'')+'"></div><div class="goal-field"><label>Başlangıç anaparası</label><input id="debtRecordAmount" inputmode="decimal" value="'+(editing?esc(String(source.principalAmount!==undefined?source.principalAmount:source.amount||0)):'')+'" placeholder="0"></div><div class="goal-field"><label>Aylık basit faiz (%) · isteğe bağlı</label><input id="debtRecordRate" inputmode="decimal" value="'+(Number(source.interestRateMonthly)||'')+'" placeholder="0"></div><div class="goal-field"><label>Vade tarihi · isteğe bağlı</label>'+styledDatePickerMarkup('debtRecordDue',source.dueDate||'','Vade tarihi seç',true)+'</div><div class="goal-field"><label>Para hareketinin hesabı</label>'+styledSelectMarkup('debtRecordAccount',accounts,source.account||accounts[0]||'','Para hareketinin hesabını seç','account','Hesap seç')+'</div><div class="goal-field"><label>Vade hatırlatması</label><select id="debtRecordReminder" class="account-type-field">'+[0,1,3,7].map(n=>'<option value="'+n+'" '+(Number(source.reminderDays??3)===n?'selected':'')+'>'+(n===0?'Vade günü':n+' gün önce')+'</option>').join('')+'</select></div></div><div class="goal-actions"><button class="goal-cancel" id="debtRecordCancel">Vazgeç</button><button class="goal-primary" id="debtRecordSave">'+(editing?'Değişiklikleri kaydet':'Borç kaydını oluştur')+'</button></div></div></div>';
 const m=mountAccessibleModal(html);
 bindStyledSelects(m);bindStyledDatePickers(m);
 document.getElementById('debtRecordCancel').onclick=()=>m.remove();
 document.getElementById('debtRecordSave').onclick=()=>{
  const person=document.getElementById('debtRecordPerson').value.trim(),amount=Number(String(document.getElementById('debtRecordAmount').value||'').replace(',','.'));
  const rate=Number(String(document.getElementById('debtRecordRate').value||'0').replace(',','.')),newDirection=document.getElementById('debtDirection').value;
  const dueDate=document.getElementById('debtRecordDue').value,account=document.getElementById('debtRecordAccount').value,reminderDays=Number(document.getElementById('debtRecordReminder').value||0);
  if(!person||!Number.isFinite(amount)||amount<=0||!Number.isFinite(rate)||rate<0||rate>100){showAlertCard('Kişi, geçerli anapara ve %0–100 arası aylık faiz girin.','Kayıt oluşturulamadı','error');return}
  let record=debt,origin;
  if(editing){
   const snapshot=JSON.parse(JSON.stringify(debt));
   origin=findDebtOriginTransaction(debt);
   debt.person=person;debt.direction=newDirection;debt.amount=amount;debt.principalAmount=amount;
   debt.interestRateMonthly=rate;debt.dueDate=dueDate;debt.account=account;debt.reminderDays=reminderDays;
   const ledger=recalculateDebtLedger(debt);
   if(!ledger.ok){Object.keys(debt).forEach(k=>delete debt[k]);Object.assign(debt,snapshot);showAlertCard('Yeni anapara, mevcut ödemelerle uyuşmuyor. Ödeme geçmişini aşan daha düşük bir anapara giremezsin.','Borç bakiyesi korunuyor','error');return}
   if(!origin){
    origin={id:debt.openingTransactionId||'tx-'+debt.id,type:'debt',category:'Borç / Alacak',date:String(debt.createdAt||localDateISO()).slice(0,10),time:'00:00',debtId:String(debt.id)};
    data.transactions.unshift(origin);debt.openingTransactionId=String(origin.id);
   }
   origin.name=newDirection==='receivable'?'Borç verildi':'Borç alındı';
   origin.category='Borç / Alacak';origin.amount=newDirection==='receivable'?-amount:amount;
   origin.account=account;origin.person=person;origin.debtId=String(debt.id);origin.debtDirection=newDirection;
   origin.debtTypeLabel=newDirection==='receivable'?'Borç Verildi':'Borç Alındı';
   (debt.payments||[]).forEach(payment=>{
    const tx=data.transactions.find(t=>String(t.debtPaymentId||'')===String(payment.id)||String(t.debtId||'')===String(debt.id)&&isDebtPaymentTransaction(t)&&String(t.date||'')===String(payment.date||'')&&Math.abs(Number(t.amount)||0)===Number(payment.amount||0));
    if(tx){tx.account=account;tx.person=person;tx.debtDirection=newDirection;tx.amount=newDirection==='receivable'?Math.abs(Number(payment.amount)||0):-Math.abs(Number(payment.amount)||0);tx.name=newDirection==='receivable'?'Borç tahsilatı':'Borç geri ödemesi';tx.debtTypeLabel=newDirection==='receivable'?'Tahsilat':'Geri Ödeme'}
   });
  }else{
   const id='debt-'+Date.now(),createdAt=new Date().toISOString(),originId='tx-'+id;
   record={id,person,direction:newDirection,amount,principalAmount:amount,principalRemaining:amount,remaining:amount,status:'open',account,dueDate,interestRateMonthly:rate,interestBalance:0,interestLastCalculatedAt:createdAt,createdAt,reminderDays,payments:[],openingTransactionId:originId};
   data.debts=Array.isArray(data.debts)?data.debts:[];data.debts.push(record);
   origin={id:originId,type:'debt',name:newDirection==='receivable'?'Borç verildi':'Borç alındı',category:'Borç / Alacak',amount:newDirection==='receivable'?-amount:amount,date:localDateISO(),time:new Date().toLocaleTimeString('tr-TR',{hour:'2-digit',minute:'2-digit'}),account,person,debtId:String(record.id),debtDirection:newDirection,debtTypeLabel:newDirection==='receivable'?'Borç Verildi':'Borç Alındı'};
   data.transactions.unshift(origin);
  }
  syncDebtReminder(record);save();m.remove();render();toast(editing?'Borç / alacak kaydı güncellendi.':'Borç / alacak kaydı oluşturuldu.');
 };m.onclick=e=>{if(e.target===m)m.remove()};
}
function showDebtPaymentModal(debtId){
 const debt=(data.debts||[]).find(d=>String(d.id)===String(debtId));if(!debt)return;
 const outstanding=debtOutstanding(debt),interest=debtAccruedInterest(debt),direction=debtDirectionOf(debt);
 const verb=direction==='receivable'?'Tahsilat al':'Geri ödeme yap';
 const html='<div class="settings-modal" id="debtPaymentModal"><div class="settings-modal-card goal-modal-card"><div class="picker-title"><span class="picker-modal-icon">'+sicon('currency')+'</span><div><h3>'+verb+'</h3><p>'+esc(debt.person||'Kişi')+' · Kalan '+money(outstanding)+'</p></div></div><div class="goal-fields"><div class="goal-field"><label>'+(direction==='receivable'?'Tahsilat tutarı':'Geri ödeme tutarı')+'</label><input id="debtPaymentAmount" inputmode="decimal" placeholder="'+String(outstanding)+'"></div><div class="goal-field"><label>İşlem tarihi</label>'+styledDatePickerMarkup('debtPaymentDate',localDateISO(),'İşlem tarihi seç')+'</div><div class="goal-field"><label>Paranın hareket edeceği hesap</label>'+styledSelectMarkup('debtPaymentAccount',selectableAccounts().map(a=>a.name),selectableAccounts().some(a=>a.name===debt.account)?debt.account:(selectableAccounts()[0]?.name||''),'Para hareketinin hesabını seç','account','Hesap seç')+'</div><div class="goal-field"><small>Bugünkü tahmini birikmiş faiz: '+money(interest)+'. Ödeme önce faizi, sonra anaparayı azaltır.</small></div></div><div class="goal-actions"><button class="goal-cancel" id="debtPaymentCancel">Vazgeç</button><button class="goal-primary" id="debtPaymentSave">Kaydet</button></div></div></div>';
 const m=mountAccessibleModal(html);
 bindStyledSelects(m);bindStyledDatePickers(m);
 document.getElementById('debtPaymentCancel').onclick=()=>m.remove();
 document.getElementById('debtPaymentSave').onclick=()=>{
  const amount=Number(String(document.getElementById('debtPaymentAmount').value||'').replace(',','.')),date=document.getElementById('debtPaymentDate').value,account=document.getElementById('debtPaymentAccount').value;
  if(!Number.isFinite(amount)||amount<=0||amount>outstanding+0.01||!date){showAlertCard('Geçerli tarih ve kalan tutarı aşmayan ödeme girin.','Ödeme kaydedilemedi','error');return}
  const paymentId='payment-'+Date.now();
  debt.payments=Array.isArray(debt.payments)?debt.payments:[];
  debt.payments.push({id:paymentId,amount,date,account});
  const ledger=recalculateDebtLedger(debt);
  if(!ledger.ok){debt.payments.pop();showAlertCard('Ödeme borç bakiyesine uygulanamadı.','Ödeme kaydedilemedi','error');return}
  const txId='tx-'+paymentId;
  const transaction={id:txId,type:'debt',name:direction==='receivable'?'Borç tahsilatı':'Borç geri ödemesi',category:'Borç / Alacak',amount:direction==='receivable'?amount:-amount,date,time:new Date().toLocaleTimeString('tr-TR',{hour:'2-digit',minute:'2-digit'}),account,person:debt.person,debtId:String(debt.id),debtPaymentId:paymentId,debtAction:'payment',debtDirection:direction,debtTypeLabel:direction==='receivable'?'Tahsilat':'Geri Ödeme'};
  data.transactions.unshift(transaction);syncDebtReminder(debt);save();m.remove();render();toast(debt.status==='closed'?'Borç / alacak kapatıldı.':'Kısmi ödeme kaydedildi.');
 };m.onclick=e=>{if(e.target===m)m.remove()};
}
function showDebtPaymentEditModal(debtId,paymentId){
 const debt=(data.debts||[]).find(d=>String(d.id)===String(debtId));if(!debt)return;
 const payment=(debt.payments||[]).find(p=>String(p.id)===String(paymentId));if(!payment)return;
 const tx=(data.transactions||[]).find(t=>String(t.debtPaymentId||'')===String(payment.id));
 const direction=debtDirectionOf(debt);
 const html='<div class="settings-modal" id="debtPaymentEditModal"><div class="settings-modal-card goal-modal-card"><h3>Ödeme hareketini düzenle</h3><div class="goal-fields"><div class="goal-field"><label>Tutar</label><input id="debtPaymentEditAmount" inputmode="decimal" value="'+esc(String(payment.amount||0))+'"></div><div class="goal-field"><label>Tarih</label>'+styledDatePickerMarkup('debtPaymentEditDate',payment.date||localDateISO(),'Ödeme tarihi seç')+'</div><div class="goal-field"><label>Hesap</label>'+styledSelectMarkup('debtPaymentEditAccount',(data.accounts||[]).map(a=>a.name),(tx&&tx.account)||payment.account||debt.account||'','Para hareketinin hesabını seç','account','Hesap seç')+'</div></div><div class="goal-actions"><button class="goal-cancel" id="debtPaymentEditCancel">Vazgeç</button><button class="goal-primary" id="debtPaymentEditSave">Değişiklikleri kaydet</button></div></div></div>';
 const m=mountAccessibleModal(html);
 bindStyledSelects(m);bindStyledDatePickers(m);
 document.getElementById('debtPaymentEditCancel').onclick=()=>m.remove();
 document.getElementById('debtPaymentEditSave').onclick=()=>{
  const amount=Number(String(document.getElementById('debtPaymentEditAmount').value||'').replace(',','.')),date=document.getElementById('debtPaymentEditDate').value,account=document.getElementById('debtPaymentEditAccount').value;
  if(!Number.isFinite(amount)||amount<=0||!date){showAlertCard('Geçerli ödeme tutarı ve tarihi girin.','Ödeme güncellenemedi','error');return}
  const snapshot=JSON.parse(JSON.stringify(debt)),oldAmount=payment.amount,oldDate=payment.date;
  payment.amount=amount;payment.date=date;payment.account=account;
  const ledger=recalculateDebtLedger(debt);
  if(!ledger.ok){Object.keys(debt).forEach(k=>delete debt[k]);Object.assign(debt,snapshot);showAlertCard('Bu değişiklik kalan borçtan fazla ödeme oluşturuyor.','Ödeme güncellenemedi','error');return}
  let linked=tx;
  if(!linked){
   linked=(data.transactions||[]).find(t=>isDebtPaymentTransaction(t)&&String(t.person||'').trim().toLocaleLowerCase('tr-TR')===String(debt.person||'').trim().toLocaleLowerCase('tr-TR')&&String(t.date||'')===String(oldDate||'')&&Math.abs(Number(t.amount)||0)===Math.abs(Number(oldAmount)||0));
  }
  if(linked){linked.debtPaymentId=String(payment.id);linked.debtAction='payment';linked.date=date;linked.account=account;linked.person=debt.person;linked.debtDirection=direction;linked.amount=direction==='receivable'?amount:-amount;linked.name=direction==='receivable'?'Borç tahsilatı':'Borç geri ödemesi';linked.debtTypeLabel=direction==='receivable'?'Tahsilat':'Geri Ödeme'}
  syncDebtReminder(debt);save();m.remove();render();toast('Ödeme hareketi güncellendi.');
 };m.onclick=e=>{if(e.target===m)m.remove()};
}
function showDebtDeleteConfirm(debtId){
 const debt=(data.debts||[]).find(d=>String(d.id)===String(debtId));if(!debt)return;
 const wrap=document.createElement('div');wrap.className='alert-card-wrap';wrap.innerHTML='<div class="alert-card"><div class="alert-icon">'+sicon('trash')+'</div><h3>Borç / alacak kaydını sil</h3><p><b>'+esc(debt.person||'Kişi')+'</b> kaydı, bu kayda bağlı başlangıç ve ödeme hareketleriyle birlikte silinecek. Hesap bakiyeleri de bu hareketler çıkarılarak yeniden hesaplanır.</p><div class="alert-actions"><button class="alert-cancel" id="debtDeleteCancel">Vazgeç</button><button class="alert-danger" id="debtDeleteConfirm">Kaydı sil</button></div></div>';
 document.body.appendChild(wrap);wrap.querySelector('#debtDeleteCancel').onclick=()=>wrap.remove();
 wrap.querySelector('#debtDeleteConfirm').onclick=async()=>{
  wrap.remove();
  const origin=findDebtOriginTransaction(debt),personKey=String(debt.person||'').trim().toLocaleLowerCase('tr-TR');
  const linked=(data.transactions||[]).filter(t=>String(t.debtId||'')===String(debt.id)||origin&&String(t.id)===String(origin.id)||!t.debtId&&t.type==='debt'&&String(t.person||'').trim().toLocaleLowerCase('tr-TR')===personKey&&isDebtPaymentTransaction(t));
  linked.forEach(t=>markTransactionDeleted(t.id));
  debtOriginIds(debt).forEach(markTransactionDeleted);
  data.transactions=(data.transactions||[]).filter(t=>!linked.some(x=>String(x.id)===String(t.id)));
  data.debts=(data.debts||[]).filter(d=>String(d.id)!==String(debt.id));
  data.reminders=(data.reminders||[]).filter(r=>String(r.id)!=='debt-due-'+String(debt.id));
  save();render();
  const cloud=window.DengeCloud&&window.DengeCloud.getStatus?window.DengeCloud.getStatus():null;
  if(cloud&&cloud.userId&&navigator.onLine){try{await window.DengeCloud.syncNow();updateCloudPanel();toast('Borç / alacak kaydı ve hareketleri silindi.')}catch(error){showAlertCard('Kayıt cihazdan silindi ancak Cloud eşitlemesi tamamlanamadı.','Denge Cloud','error')}}else toast('Borç / alacak kaydı ve bağlı hareketleri silindi.');
 };
 wrap.onclick=e=>{if(e.target===wrap)wrap.remove()};
}
function debtOverview(){
 const all=(data.debts||[]).filter(d=>d&&d.status!=='closed'&&debtOutstanding(d)>0.009);
 const receivables=all.filter(d=>debtDirectionOf(d)==='receivable'),payables=all.filter(d=>debtDirectionOf(d)==='payable');
 const totalReceivable=receivables.reduce((s,d)=>s+debtOutstanding(d),0),totalPayable=payables.reduce((s,d)=>s+debtOutstanding(d),0);
 const renderRows=list=>list.map(d=>{
  const principal=debtPrincipalRemaining(d),interest=debtAccruedInterest(d),total=debtOutstanding(d);
  const due=d.dueDate?new Date(d.dueDate+'T00:00:00').toLocaleDateString('tr-TR'):'Vade yok',late=d.dueDate&&d.dueDate<localDateISO();
  return '<div class="debt-overview-row"><span class="debt-overview-avatar">'+esc(String(d.person||'?').trim().slice(0,1).toLocaleUpperCase('tr-TR'))+'</span><div class="debt-overview-main"><b>'+esc(d.person||'Kişi')+'</b><div class="debt-meta"><span class="debt-direction '+(debtDirectionOf(d)==='payable'?'payable':'')+'">'+(debtDirectionOf(d)==='payable'?'Borç aldın · Geri ödeyeceksin':'Borç verdin · Tahsil edeceksin')+'</span><span class="'+(late?'expense':'')+'">'+esc(due)+(late?' · Vadesi geçti':'')+'</span></div><small>Anapara: '+money(principal)+(interest>0?' · Faiz: '+money(interest):'')+(Number(d.interestRateMonthly)>0?' · Aylık %'+Number(d.interestRateMonthly):'')+'</small><div class="debt-row-actions"><button type="button" data-debt-payment="'+esc(String(d.id))+'">'+(debtDirectionOf(d)==='payable'?'Geri ödeme yap':'Tahsilat al')+'</button><button type="button" class="secondary" data-debt-history="'+esc(String(d.id))+'">Ödeme geçmişi ('+(Array.isArray(d.payments)?d.payments.length:0)+')</button><button type="button" class="secondary" data-debt-edit="'+esc(String(d.id))+'">Düzenle</button><button type="button" class="secondary danger" data-debt-delete="'+esc(String(d.id))+'">Sil</button></div></div><strong class="'+(debtDirectionOf(d)==='payable'?'expense':'')+'">'+money(total)+'</strong></div>';
 }).join('');
 return '<div class="debt-overview-page"><div class="header"><button class="iconbtn" data-nav="profile">‹</button><h1>Borç / Alacak</h1><span></span></div>'
 +'<section class="debt-overview-hero"><span>Net borç / alacak bakiyesi</span><strong>'+(hide?'••••••':money(totalReceivable-totalPayable))+'</strong><small>'+receivables.length+' alacak · '+payables.length+' borç kaydı</small></section>'
 +'<div class="account-summary-grid"><div><small>Tahsil edilecek</small><b>'+money(totalReceivable)+'</b></div><div class="liability"><small>Ödenecek</small><b>'+money(totalPayable)+'</b></div><div class="net"><small>Net fark</small><b>'+money(totalReceivable-totalPayable)+'</b></div></div>'
 +'<div class="debt-overview-actions"><button type="button" class="primary" id="addDetailedDebt">＋ Detaylı kayıt ekle</button><button type="button" class="secondary" id="debtOverviewAdd">Hızlı kayıt</button></div>'
 +'<div class="section-title"><h2>Açık alacaklar</h2></div>'+(receivables.length?'<section class="debt-overview-list">'+renderRows(receivables)+'</section>':emptyState('wallet','Açık alacak yok','Birine borç verdiğinde burada takip edebilirsin.'))
 +'<div class="section-title"><h2>Ödenecek borçlar</h2></div>'+(payables.length?'<section class="debt-overview-list">'+renderRows(payables)+'</section>':emptyState('wallet','Ödenecek borç yok','Birinden borç aldığında burada takip edebilirsin.'))
 +'<p class="budget-footnote">Borç verdiğinde para hesabından çıkar ve alacak oluşur. Borç aldığında hesabına para girer ve geri ödeme borcun oluşur. Tahsilat ve geri ödemeler ilgili kaydın içinden yapılır.</p></div>';
}
function ysMutabakatPage(account){
 const balances=computedAccountBalances(),balance=Number(balances[account.name]||0);
 const incomeDifference=(data.transactions||[]).filter(t=>t&&(t.ysTipIncome||t.ysTipExpense)).reduce((sum,t)=>sum+Number(t.amount||0),0);
 const history=sortTransactionsNewestFirst(data.transactions||[]).filter(t=>t.type==='ys_wallet'||(t.type==='transfer'&&isYsCashTransfer(t))).slice(0,3);
 const historyHtml=history.length?'<section class="debt-overview-list ys-mutabakat-history">'+history.map(t=>txRow(t,false)).join('')+'</section>':emptyState('wallet','Henüz YS hareketi yok','Para yatırma, müşteri tahsilatı veya haftalık mahsuplaşma kaydederek başla.');
 return '<style>.ys-mutabakat-page .ys-mutabakat-history{padding:8px 12px!important;gap:0!important}.ys-mutabakat-page .ys-mutabakat-history .tx-action{margin:0!important;padding:0!important}.ys-mutabakat-page .ys-mutabakat-history .txrow{min-height:0!important;padding:10px 4px!important;gap:10px!important}.ys-mutabakat-page .ys-mutabakat-history .caticon{width:40px!important;height:40px!important;min-width:40px!important;border-radius:13px!important;font-size:12px!important}.ys-mutabakat-page .ys-mutabakat-history .txmain{gap:3px!important}.ys-mutabakat-page .ys-mutabakat-history .txmain b{font-size:14px!important;line-height:1.25!important}.ys-mutabakat-page .ys-mutabakat-history .txmain span{font-size:11px!important;line-height:1.3!important}.ys-mutabakat-page .ys-mutabakat-history .txrow>strong{font-size:14px!important;white-space:nowrap}</style><div class="debt-overview-page mutabakat-page ys-mutabakat-page"><div class="header"><button class="iconbtn" data-nav="home">‹</button><h1>Mutabakat</h1><span></span></div><section class="debt-overview-hero"><span>YS Cüzdan bakiyesi</span><strong>'+(hide?'••••••':money(balance))+'</strong><small>Para yatırma, müşteri tahsilatı ve haftalık mahsuplaşma hareketleri</small></section><div class="account-summary-grid"><div><small>Mevcut YS bakiyesi</small><b>'+(hide?'••••••':money(balance))+'</b></div><div><small>Biriken bahşiş</small><b>'+(hide?'••••••':money(incomeDifference))+'</b></div><div><small>Hesap</small><b>'+esc(account.name)+'</b></div></div><div class="ys-mutabakat-actions" style="display:grid;grid-template-columns:minmax(0,1fr);gap:12px"><button type="button" class="primary" id="openYsMutabakat" style="min-height:64px">＋ Müşteri Nakit Tahsilatı</button><button type="button" class="secondary" id="openYsWeeklySettlement" style="min-height:58px">＋ Haftalık Mahsuplaşma Kaydet</button><button type="button" class="secondary ys-mutabakat-history-button" id="ysMutabakatHistory">Hareketleri gör</button></div><div class="section-title"><h2>Son hareketler</h2></div>'+historyHtml+'<p class="budget-footnote">Firma tarafından haftalık olarak YS Cüzdanına yansıtılan tutar Mahsuplaşma olarak kaydedilir ve YS Cüzdanı bakiyesine eklenir. Müşteri tahsilatında YS düşüşü kadar cüzdan azalır; fiziki nakdin tamamı Ana Nakit’e aktarılır.</p></div>';
}
function reconciliationAddDays(iso,days){
 const d=new Date(String(iso||localDateISO())+'T12:00:00');d.setDate(d.getDate()+Number(days||0));
 return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
}
function reconciliationDateLabel(iso){
 if(!iso)return '—';return new Intl.DateTimeFormat('tr-TR',{day:'2-digit',month:'short',year:'numeric'}).format(new Date(String(iso)+'T12:00:00'));
}
function reconciliationRangeBounds(){
 const today=localDateISO();
 if(reconciliationPreset==='today')return {startDate:today,endDate:today};
 if(reconciliationPreset==='week'){
  const d=new Date(today+'T12:00:00');d.setDate(d.getDate()-((d.getDay()+6)%7));
  return {startDate:d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'),endDate:today};
 }
 if(reconciliationPreset==='month')return {startDate:today.slice(0,8)+'01',endDate:today};
 if(reconciliationPreset==='custom'){
  const from=reconciliationCustomFrom||reconciliationAddDays(today,-2),to=reconciliationCustomTo||today;
  return from<=to?{startDate:from,endDate:to}:{startDate:to,endDate:from};
 }
 return {startDate:reconciliationAddDays(today,-2),endDate:today};
}
function reconciliationGetDraft(startDate,endDate){
 data.reconciliationDrafts=Array.isArray(data.reconciliationDrafts)?data.reconciliationDrafts:[];
 let draft=data.reconciliationDrafts.find(x=>x&&x.startDate===startDate&&x.endDate===endDate);
 if(!draft){
  draft={id:'recon-draft-'+Date.now()+'-'+Math.random().toString(36).slice(2,7),startDate,endDate,actualYsBalance:null,createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()};
  data.reconciliationDrafts.push(draft);
 }
 data.currentReconciliation=draft;return draft;
}
function reconciliationDateInput(value){return value===null||value===undefined||value===''?'':String(value).replace('.',',')}
function showYsWalletManualEntryModal(kind){
 const ysAccount=(data.accounts||[]).find(isYsCourierAccount);
 if(!ysAccount){showAlertCard('Önce Hesaplar bölümünden YS Cüzdan hesabını oluştur.','YS Cüzdan gerekli','error');return}
 const weekly=kind==='weekly_settlement',title=weekly?'Haftalık Mahsuplaşma':'YS Para Yatırma';
 const help=weekly?'Yemeksepeti’nin haftalık hesaplaşma sonucunda YS Cüzdanına yansıttığı tutarı işaretiyle birlikte gir. Firma ek bakiyesi bu mahsuplaşmanın içindedir; ayrıca kaydedilmez. Günlük müşteri tahsilatları buraya dahil edilmez.':'Yemeksepeti Cüzdan geçmişindeki gerçek Para Yatırma hareketini kaydet. Haftalık firma yansımasını bu formdan değil, Mahsuplaşma olarak kaydet.';
 const html='<div class="settings-modal ys-reconcile-overlay"><section class="settings-modal-card ys-reconcile-card" role="dialog" aria-modal="true" aria-labelledby="ysWalletManualTitle"><div class="ys-reconcile-head"><span class="ys-reconcile-icon">'+sicon(weekly?'calendar':'wallet')+'</span><div><h3 id="ysWalletManualTitle">'+title+'</h3><p>'+help+'</p></div><button type="button" class="account-detail-close" data-ys-manual-close aria-label="Kapat">×</button></div><div class="ys-reconcile-account"><span>Mevcut YS Cüzdanı</span><b>'+money(Number(computedAccountBalances()[ysAccount.name]||0))+'</b></div><label for="ysWalletManualAmount">İşlem tutarı</label><div class="ys-reconcile-input"><span>₺</span><input id="ysWalletManualAmount" inputmode="decimal" autocomplete="off" placeholder="'+(weekly?'Örn. 1.269,00':'Örn. 1.200,00')+'"></div><div class="ys-reconcile-preview" id="ysWalletManualPreview"></div><label for="ysWalletManualDate">İşlem tarihi</label><input id="ysWalletManualDate" class="field" type="date" value="'+localDateISO()+'"><label for="ysWalletManualReference">YS işlem referansı <small>(isteğe bağlı)</small></label><input id="ysWalletManualReference" class="field" maxlength="100" placeholder="YS işlem kodu"><label for="ysWalletManualNote">Açıklama <small>(isteğe bağlı)</small></label><input id="ysWalletManualNote" class="field" maxlength="100" placeholder="'+(weekly?'Haftalık YS mahsuplaşması':'YS cüzdan para yatırma')+'"><div class="ys-reconcile-footnote">'+(weekly?'Bu kayıt yalnızca gerçek haftalık YS mahsuplaşmasını temsil eder.':'Bu hareket yalnızca YS Cüzdan bakiyesini etkiler; Ana Nakit değişmez.')+'</div><div class="ys-reconcile-actions"><button type="button" class="goal-cancel" data-ys-manual-close>Vazgeç</button><button type="button" class="goal-primary" id="ysWalletManualSave" disabled>Kaydet</button></div></section></div>';
 const modal=mountAccessibleModal(html),amountInput=modal.querySelector('#ysWalletManualAmount'),dateInput=modal.querySelector('#ysWalletManualDate'),preview=modal.querySelector('#ysWalletManualPreview'),saveButton=modal.querySelector('#ysWalletManualSave');
 const before=Number(computedAccountBalances()[ysAccount.name]||0);
 const calculate=()=>{
  const amount=parseMoneyInput(amountInput.value),validAmount=weekly?Number.isFinite(amount)&&Math.abs(amount)>0.009:Number.isFinite(amount)&&amount>0;
  const after=validAmount?roundMoney(before+amount):before;
  preview.innerHTML='<div class="ys-reconcile-preview-line"><span>İşlem öncesi YS Cüzdanı</span><b>'+money(before)+'</b></div><div class="ys-reconcile-preview-line"><span>'+(weekly?'Haftalık mahsuplaşma':'Para yatırma')+'</span><b class="'+(amount>=0?'positive':'negative')+'">'+(validAmount&&amount>0?'+':validAmount&&amount<0?'−':'')+money(validAmount?Math.abs(amount):0)+'</b></div><div class="ys-reconcile-preview-result '+(after<0?'negative':'positive')+'"><small>İŞLEM SONRASI YS CÜZDANI</small><strong>'+money(after)+'</strong><span>Ana Nakit etkilenmez.</span></div>';
  saveButton.disabled=!validAmount||!dateInput.value;return{valid:validAmount&&!!dateInput.value,amount,after};
 };
 [amountInput,dateInput].forEach(input=>{input.addEventListener('input',calculate);input.addEventListener('change',calculate)});
 const close=()=>modal.remove();modal.querySelectorAll('[data-ys-manual-close]').forEach(button=>button.onclick=close);
 saveButton.onclick=()=>{
  const result=calculate();if(!result.valid){showAlertCard(weekly?'Geçerli bir haftalık mahsuplaşma tutarı gir.':'Pozitif bir YS Para Yatırma tutarı gir.','Tutarı kontrol et','error');return}
  const date=dateInput.value,time=new Date().toLocaleTimeString('tr-TR',{hour:'2-digit',minute:'2-digit'});
  const reference=modal.querySelector('#ysWalletManualReference').value.trim(),note=modal.querySelector('#ysWalletManualNote').value.trim();
  const id=(weekly?'ys-weekly-settlement-':'ys-wallet-deposit-')+Date.now()+'-'+Math.random().toString(36).slice(2,7);
  data.transactions.unshift({id,type:'ys_wallet',name:weekly?'Mahsuplaşma':'Para Yatırma',category:weekly?'YS Haftalık Mahsuplaşma':'YS Para Yatırma',amount:roundMoney(result.amount),date,time,account:String(ysAccount.name),ysWalletAction:weekly?'weekly_settlement':'wallet_deposit',ysBalanceBefore:before,ysBalanceAfter:result.after,reference,ysExternalReference:reference,note,createdAt:new Date().toISOString()});
  save();close();render(true);toast(weekly?'Haftalık YS mahsuplaşması kaydedildi.':'YS Para Yatırma kaydedildi.');
 };
 modal.onclick=e=>{if(e.target===modal)close()};calculate();
}
function mutabakat(){
 const ys=(data.accounts||[]).find(isYsCourierAccount);
 if(!ys)return '<div class="reconciliation-page"><div class="header recon-header"><div><p class="premium-kicker">HESAP KONTROLÜ</p><h1>Mutabakat</h1><p class="premium-muted">YS nakit ve cüzdan hareketlerini birlikte takip et.</p></div></div><section class="recon-empty"><span>'+sicon('scale')+'</span><h2>Hesap gerekli</h2><p>Mutabakat için YS Cüzdan hesabının bulunması gerekiyor.</p><button type="button" class="primary" data-nav="accounts">Hesapları aç</button></section></div>';
 const range=reconciliationRangeBounds(),startDate=range.startDate,endDate=range.endDate;
 const closed=(data.reconciliationPeriods||[]).find(x=>x&&x.startDate===startDate&&x.endDate===endDate&&x.status==='closed');
 const draft=closed?null:reconciliationGetDraft(startDate,endDate);
 const calculatedYs=Number(accountBalanceAtDate(ys,endDate)??0);
 const ysCashForPeriod=ysNakitAccount(),mainCashForPeriod=anaNakitAccount();
 const calculatedYsCash=ysCashForPeriod?Number(accountBalanceAtDate(ysCashForPeriod,endDate)??0):0;
 const rows=buildReconciliationRowsCore(data.transactions,{ysAccountName:ys.name,ysCashAccountName:ysCashForPeriod&&ysCashForPeriod.name||'YS Nakit',mainCashAccountName:mainCashForPeriod&&mainCashForPeriod.name||'Ana Nakit',startDate,endDate});
 const summary=summarizeReconciliationRowsCore(rows);
 const actualYs=closed?closed.actualYsBalance:draft.actualYsBalance;
 const ysDiff=reconciliationDifferenceCore(actualYs,calculatedYs);
 const canClose=!closed&&reconciliationCanCloseCore({ysDifference:ysDiff,pendingCount:summary.pendingCount,diffCount:summary.diffCount,ysCashBalance:calculatedYsCash});
 const statusText=closed?'Kapanış arşivlendi':canClose?'Mutabık':summary.pendingCount?'Kontrol bekliyor':summary.diffCount?'Fiziksel nakit farkı kontrol edilmeli':Math.abs(calculatedYsCash)>.009?'YS Nakit Ana Nakit’e aktarılmalı':(ysDiff===null?'YS gerçek bakiyesini gir':'Fark var');
 const statusClass=closed?'archived':canClose?'matched':'diff';
 const metrics=[['Para Yatırma',summary.paraYatirma.total,summary.paraYatirma.count,'deposit'],['Tahsilât',summary.tahsilat.total,summary.tahsilat.count,'collection'],['Mahsuplaşma',summary.mahsuplasma.total,summary.mahsuplasma.count,'offset'],['Bahşiş',summary.bahsis.total,summary.bahsis.count,'tip'],['Pozitif YS aktarımı',summary.ysCuzdanAktarim.total,summary.ysCuzdanAktarim.count,'wallet-sweep'],['YS Nakit aktarımı',summary.ysNakitTransfer.total,summary.ysNakitTransfer.count,'cash-transfer']];
 const metricHtml=metrics.map(item=>'<article class="recon-metric '+item[3]+'"><small>'+item[0]+'</small><strong>'+money(item[1])+'</strong><span>'+item[2]+' işlem</span></article>').join('');
 const filtered=rows.filter(row=>reconciliationFilter==='all'||row.category===reconciliationFilter);
 const rowHtml=filtered.map(row=>{
  const label={PARA_YATIRMA:'Para Yatırma',TAHSILAT:'Tahsilât',MAHSUPLASMA:'Mahsuplaşma',BAHSIS:'Bahşiş / Nakit Farkı',NAKIT_YUKLEME:'Nakit Bakiye Yükle',TRANSFER:'YS Cüzdan Transferi',YS_NAKIT_AKTARIM:'YS Nakit → Ana Nakit',YS_CUZDAN_AKTARIM:'Pozitif YS Bakiye → YS Nakit',NAKIT_EKSIK:'Eksik Tahsilat',UNKNOWN:'Kontrol Gerekli'}[row.category]||'Hareket';
  const status=row.status==='matched'?'Eşleşti':row.status==='diff'?'Fark var':'Bekliyor';
  const icon=row.category==='PARA_YATIRMA'?'arrow-down-left':row.category==='TAHSILAT'?'arrow-left-right':row.category==='MAHSUPLASMA'?'calendar':row.category==='BAHSIS'?'sparkles':row.category==='YS_NAKIT_AKTARIM'||row.category==='YS_CUZDAN_AKTARIM'?'arrow-up-right':row.category==='NAKIT_YUKLEME'||row.category==='TRANSFER'?'arrow-left-right':'alert-circle';
  const amount=Number(row.amount||0);
  return '<article class="recon-transaction-row" data-recon-source-id="'+esc(row.sourceId||'')+'" tabindex="0" role="button" aria-label="'+esc(row.title)+' işlemini aç"><span class="recon-transaction-icon '+row.category.toLowerCase()+'">'+sicon(icon)+'</span><span class="recon-transaction-main"><b>'+esc(row.title)+'</b><small>'+label+' · '+reconciliationDateLabel(row.date)+(row.time?' · '+esc(row.time):'')+'</small><small class="recon-transaction-description">'+esc(row.description)+'</small></span><span class="recon-transaction-end"><b class="'+(amount>=0?'positive':'negative')+'">'+(amount>=0?'+':'−')+money(Math.abs(amount))+'</b><small class="recon-status '+row.status+'"><i></i>'+status+'</small></span></article>';
 }).join('');
 const presets=[['last3','Son 3 gün'],['today','Bugün'],['week','Bu hafta'],['month','Bu ay'],['custom','Özel']];
 const periodButtons=presets.map(([key,label])=>'<button type="button" class="recon-period-chip '+(reconciliationPreset===key?'active':'')+'" data-recon-range="'+key+'">'+label+'</button>').join('');
 const customRange=reconciliationPreset==='custom'?'<div class="recon-custom-range"><label>Başlangıç<input type="date" id="reconCustomFrom" value="'+startDate+'"></label><label>Bitiş<input type="date" id="reconCustomTo" value="'+endDate+'"></label></div>':'';
 const filterButtons=[['all','Tümü'],['PARA_YATIRMA','Para Yatırma'],['TAHSILAT','Tahsilât'],['MAHSUPLASMA','Mahsuplaşma'],['BAHSIS','Bahşiş'],['YS_CUZDAN_AKTARIM','Pozitif YS aktarımı'],['YS_NAKIT_AKTARIM','YS Nakit aktarımı'],['NAKIT_EKSIK','Eksik tahsilat']];
 const filters=filterButtons.map(([key,label])=>'<button type="button" class="'+(reconciliationFilter===key?'active':'')+'" data-recon-filter="'+key+'">'+label+'</button>').join('');
 const inputYs=actualYs===null||actualYs===undefined?'':reconciliationDateInput(actualYs);
 const actualPanel='<div class="recon-comparison-values"><div class="recon-comparison-row"><span><b>YS Cüzdanı</b><small>Sistem bakiyesi: '+money(calculatedYs)+'</small></span><label><small>Yemeksepeti uygulamasındaki gerçek bakiye</small><input type="text" inputmode="decimal" placeholder="0,00" data-recon-actual="ys" value="'+inputYs+'" '+(closed?'disabled':'')+'></label><strong class="'+(ysDiff===0?'positive':ysDiff===null?'muted':'negative')+'">'+(ysDiff===null?'Girilmeli':money(ysDiff))+'</strong></div><div class="recon-comparison-row"><span><b>YS Nakit</b><small>Transfer sonrası sıfır olmalı</small></span><strong class="'+(Math.abs(calculatedYsCash)<=.009?'positive':'negative')+'">'+money(calculatedYsCash)+'</strong></div></div><p class="recon-comparison-footnote">YS Cüzdan bakiyesi para yatırma, tahsilat ve haftalık mahsuplaşmayla değişir. YS Nakit fiziksel tahsilat biriktirir; hafta döngüsü YS Nakit → Ana Nakit transferiyle kapanır. Bahşiş ayrı olarak Ana Nakit’e aktarılır.</p>';
 const history=(data.reconciliationPeriods||[]).slice().sort((a,b)=>String(b.closedAt||'').localeCompare(String(a.closedAt||''))).slice(0,3);
 const historyHtml=history.length?'<section class="recon-history"><div class="recon-section-heading"><b>Kapanış Geçmişi</b><small>'+data.reconciliationPeriods.length+' kayıt</small></div>'+history.map(x=>'<div class="recon-history-row"><span><b>'+reconciliationDateLabel(x.startDate)+' – '+reconciliationDateLabel(x.endDate)+'</b><small>'+reconciliationDateLabel(String(x.closedAt||x.endDate).slice(0,10))+'</small></span><strong>'+money(x.calculatedYsBalance)+'</strong><span class="recon-history-badge">Kapalı</span></div>').join('')+'</section>':'';
 const syncText=typeof navigator!=='undefined'&&navigator.onLine?'Çevrimiçi · Kapanış Denge Cloud ile eşitlenir':'Çevrimdışı · Kayıt cihazda saklanır, bağlantı gelince eşitlenir';

 const balanceNow=computedAccountBalances(),ysCash=ysNakitAccount(),mainCash=anaNakitAccount(),tipJar=ysTipJarBalance(),tipTransferable=ysTipTransferableBalance();
 const ysCashValue=ysCash?Number(balanceNow[ysCash.name]||0):0,mainCashValue=mainCash?Number(balanceNow[mainCash.name]||0):0,walletValue=Number(balanceNow[ys.name]||0);
 const balanceTile=(name,description,value,icon,tone)=>'<article class="recon-account-tile"><span class="recon-account-icon '+tone+'">'+sicon(icon)+'</span><span class="recon-account-copy"><b>'+name+'</b><small>'+description+'</small></span><strong>'+money(value)+'</strong></article>';
 const accountBalancePanel='<section class="recon-account-section"><div class="recon-section-heading"><b>Hesap bakiyeleri</b><button type="button" data-nav="accounts">Hesapları aç →</button></div><div class="recon-account-grid">'+balanceTile('YS Nakit','Transferle kapanacak fiziksel tutar',ysCashValue,'wallet','blue')+balanceTile('YS Cüzdan','Yemeksepeti uygulama bakiyesi',walletValue,'credit-card','blue')+balanceTile('Ana Nakit','Kişisel fiziksel nakit',mainCashValue,'banknote','purple')+'<article class="recon-tip-jar"><span class="recon-account-icon gold">'+sicon('sparkles')+'</span><span class="recon-account-copy"><b>Bahşiş Kutusu</b><small>Aktarılmamış bahşiş birikimin</small><strong>'+money(tipJar)+'</strong></span><button type="button" id="reconTipTransfer" '+(tipTransferable>0?'':'disabled')+'>'+sicon('arrow-up-right')+' Aktar</button></article></div><div class="recon-cash-cycle-action"><div><b>YS Nakit → Ana Nakit</b><small>Fiziksel nakit döngüsünü tam bakiye transferiyle kapat.</small></div><button type="button" id="reconYsCashTransfer" '+(ysCashValue>0.009?'':'disabled')+'>'+sicon('arrow-up-right')+' '+(ysCashValue>0.009?'Tamamını aktar':'Aktarılacak bakiye yok')+'</button></div></section>';
 const actionPanel='<section class="recon-entry-section"><div class="recon-section-heading"><b>YS Cüzdan hareketleri</b><small>Yalnızca üç ana işlem türü kaydedilir</small></div><div class="recon-entry-grid"><button type="button" class="recon-entry-button deposit" id="reconAddDeposit"><span>'+sicon('wallet')+'</span><b>Para Yatırma</b><small>YS Cüzdanına yatırılan gerçek tutar</small></button><button type="button" class="recon-entry-button collection" id="reconAddCollection"><span>'+sicon('bike')+'</span><b>Müşteri Tahsilatı</b><small>Fiziksel nakit ve YS düşüşü</small></button><button type="button" class="recon-entry-button settlement" id="reconAddWeeklySettlement"><span>'+sicon('calendar')+'</span><b>Mahsuplaşma</b><small>Haftalık cüzdana yansıyan tutar</small></button></div></section>';
 return '<div class="reconciliation-page"><div class="header recon-header"><div><p class="premium-kicker">HESAP KONTROLÜ</p><h1>Mutabakat</h1><p class="premium-muted">Müşteri tahsilatlarını, yatırmaları ve haftalık hakedişi tek yerde takip et.</p></div><button type="button" class="recon-new-period" id="reconNewPeriod" aria-label="Yeni dönem başlat">'+sicon('plus')+'</button></div>'+
 '<article class="recon-metric balance recon-top-balance"><small>Hesaplanan YS Bakiyesi</small><strong>'+(hide?'••••••':money(calculatedYs))+'</strong><span class="recon-main-status '+statusClass+'">'+statusText+'</span><span class="recon-difference-inline">YS farkı: '+(ysDiff===null?'—':money(ysDiff))+'</span><button type="button" class="recon-balance-detail-button" id="reconBalanceDetails">Bakiye dökümünü gör</button></article>'+
 '<section class="recon-intro"><div><b>YS Cüzdan kontrolü</b><p>YS uygulamasındaki gerçek cüzdan bakiyesini doğrula.</p></div><span>'+sicon('shield-check')+'</span></section>'+
 actionPanel+accountBalancePanel+
 '<section class="recon-period-section"><div class="recon-section-heading"><b>Dönem</b><span>'+reconciliationDateLabel(startDate)+' – '+reconciliationDateLabel(endDate)+'</span></div><div class="recon-period-chips">'+periodButtons+'</div>'+customRange+'</section>'+
 '<section class="recon-summary-grid">'+metricHtml+'</section>'+
 (closed?'<div class="recon-closed-note">'+sicon('lock')+' Bu dönem arşivlendi; kayıt yalnızca görüntülenebilir.</div>':'')+
 '<div class="recon-mobile-tabs"><button type="button" class="'+(reconciliationMobileTab==='system'?'active':'')+'" data-recon-tab="system">'+sicon('list-checks')+' Sistem İşlemleri</button><button type="button" class="'+(reconciliationMobileTab==='compare'?'active':'')+'" data-recon-tab="compare">'+sicon('scale')+' Karşılaştırma</button></div>'+
 '<div class="recon-panels"><section class="recon-panel" data-recon-panel="system" data-active="'+(reconciliationMobileTab==='system'?'true':'false')+'"><div class="recon-panel-heading"><div><b>Sistem İşlemleri</b><small>'+rows.length+' hareket · '+summary.pendingCount+' bekleyen kontrol</small></div>'+sicon('list-checks')+'</div><div class="recon-filter-chips">'+filters+'</div><div class="recon-transaction-list">'+(rowHtml||'<div class="recon-list-empty">'+sicon('inbox')+'<b>Bu dönemde hareket yok</b><small>Seçilen tarih aralığında YS hareketi bulunamadı.</small></div>')+'</div></section>'+
 '<section class="recon-panel" data-recon-panel="compare" data-active="'+(reconciliationMobileTab==='compare'?'true':'false')+'"><div class="recon-panel-heading"><div><b>Karşılaştırma</b><small>Sistem bakiyesi ile gerçek tutarı karşılaştır</small></div>'+sicon('scale')+'</div>'+actualPanel+'</section></div>'+
 '<section class="recon-footer"><div class="recon-sync-note">'+sicon('cloud')+syncText+'</div><div class="recon-actions"><button type="button" class="secondary" id="reconInspect">'+sicon('search')+' Farkı İncele</button><button type="button" class="primary" id="reconClosePeriod" '+(canClose?'':'disabled')+'>'+sicon('check-circle')+' '+(closed?'Kapanış Kaydedildi':'Kapanışı Onayla')+'</button></div></section>'+
 '<div class="recon-period-actions"><span>'+(summary.pendingCount?summary.pendingCount+' kontrol bekliyor':summary.diffCount?summary.diffCount+' fark kontrol edilmeli':'Bekleyen kontrol yok')+'</span><button type="button" id="reconStartNew">Yeni Dönem Başlat</button><button type="button" class="recon-reset-trigger" id="reconResetData">Mutabakatı sıfırla</button></div>'+historyHtml+'</div>';
}
function openReconciliationInspectModal(){
 const ys=(data.accounts||[]).find(isYsCourierAccount);if(!ys)return;
 const range=reconciliationRangeBounds(),closed=(data.reconciliationPeriods||[]).find(x=>x&&x.startDate===range.startDate&&x.endDate===range.endDate&&x.status==='closed');
 const draft=closed?null:reconciliationGetDraft(range.startDate,range.endDate),calculated=Number(accountBalanceAtDate(ys,range.endDate)??0),actual=closed?closed.actualYsBalance:draft.actualYsBalance,difference=reconciliationDifferenceCore(actual,calculated);
 const html='<div class="settings-modal recon-modal"><section class="settings-modal-card" role="dialog" aria-modal="true"><div class="recon-modal-head"><span>'+sicon('search')+'</span><div><h3>YS Cüzdan farkı</h3><p>'+reconciliationDateLabel(range.startDate)+' – '+reconciliationDateLabel(range.endDate)+'</p></div><button type="button" data-recon-modal-close>×</button></div><div class="recon-modal-lines"><div><span>YS hesaplanan</span><b>'+money(calculated)+'</b></div><div><span>YS gerçek bakiye</span><b>'+(actual===null||actual===undefined?'Girilmeli':money(actual))+'</b></div><div><span>YS farkı</span><b class="'+(difference===0?'positive':'negative')+'">'+(difference===null?'—':money(difference))+'</b></div></div><p class="recon-modal-tip">Ana Nakit YS bakiye kontrolünden ayrıdır; müşteri tahsilatında alınan fiziki nakdin tamamı Ana Nakit’e aktarılır.</p><button type="button" class="primary" data-recon-modal-close>Tamam</button></section></div>';
 const modal=mountAccessibleModal(html);modal.querySelectorAll('[data-recon-modal-close]').forEach(x=>x.onclick=()=>modal.remove());modal.onclick=e=>{if(e.target===modal)modal.remove()};
}
function openReconciliationCloseModal(){
 const ys=(data.accounts||[]).find(isYsCourierAccount),ysCash=ysNakitAccount(),mainCash=anaNakitAccount();if(!ys)return;
 const range=reconciliationRangeBounds(),closed=(data.reconciliationPeriods||[]).some(x=>x&&x.startDate===range.startDate&&x.endDate===range.endDate&&x.status==='closed');
 if(closed){toast('Bu dönem zaten kapatılmış.');return}
 const draft=reconciliationGetDraft(range.startDate,range.endDate),ysCalc=Number(accountBalanceAtDate(ys,range.endDate)??0),ysDiff=reconciliationDifferenceCore(draft.actualYsBalance,ysCalc),cashBalance=ysCash?Number(accountBalanceAtDate(ysCash,range.endDate)??0):0;
 const rows=buildReconciliationRowsCore(data.transactions,{ysAccountName:ys.name,ysCashAccountName:ysCash&&ysCash.name||'YS Nakit',mainCashAccountName:mainCash&&mainCash.name||'Ana Nakit',startDate:range.startDate,endDate:range.endDate}),summary=summarizeReconciliationRowsCore(rows);
 if(!reconciliationCanCloseCore({ysDifference:ysDiff,pendingCount:summary.pendingCount,diffCount:summary.diffCount,ysCashBalance:cashBalance})){
  toast('Kapanış için YS gerçek bakiyesi eşleşmeli, fiziksel nakit farkı kalmamalı ve YS Nakit’in tamamı Ana Nakit’e aktarılmalı.');return;
 }
 const openingDate=reconciliationAddDays(range.startDate,-1),record={id:'recon-close-'+Date.now()+'-'+Math.random().toString(36).slice(2,8),startDate:range.startDate,endDate:range.endDate,status:'closed',openingYsBalance:Number(accountBalanceAtDate(ys,openingDate)??0),calculatedYsBalance:ysCalc,actualYsBalance:Number(draft.actualYsBalance),ysDifference:ysDiff,ysCashEndingBalance:cashBalance,summary,transactionIds:[...new Set(rows.map(x=>x.sourceId).filter(Boolean))],pendingCount:summary.pendingCount,diffCount:summary.diffCount,closedAt:new Date().toISOString()};
 const html='<div class="settings-modal recon-modal"><section class="settings-modal-card" role="dialog" aria-modal="true"><div class="recon-modal-head"><span>'+sicon('shield-check')+'</span><div><h3>YS dönem kapanışını onayla</h3><p>'+reconciliationDateLabel(record.startDate)+' – '+reconciliationDateLabel(record.endDate)+'</p></div><button type="button" data-recon-cancel>×</button></div><div class="recon-close-summary"><div><span>YS gerçek bakiyesi</span><b>'+money(record.actualYsBalance)+'</b></div><div><span>YS Nakit kapanış bakiyesi</span><b>'+money(record.ysCashEndingBalance)+'</b></div><div><span>YS farkı</span><b class="positive">'+money(record.ysDifference)+'</b></div></div><p class="recon-modal-tip">Dönem yalnızca YS Cüzdan eşleştiğinde, fiziksel fark kalmadığında ve YS Nakit Ana Nakit’e aktarıldığında kapatılır. YS Cüzdan bakiyesi korunur.</p><div class="recon-modal-actions"><button type="button" class="secondary" data-recon-cancel>Vazgeç</button><button type="button" class="primary" id="reconConfirmClose">Kapanışı Kaydet</button></div></section></div>';
 const modal=mountAccessibleModal(html);modal.querySelectorAll('[data-recon-cancel]').forEach(x=>x.onclick=()=>modal.remove());
 modal.querySelector('#reconConfirmClose').onclick=()=>{
  data.reconciliationPeriods=Array.isArray(data.reconciliationPeriods)?data.reconciliationPeriods:[];
  if(data.reconciliationPeriods.some(x=>x&&x.startDate===record.startDate&&x.endDate===record.endDate&&x.status==='closed')){modal.remove();toast('Bu dönem zaten arşivlenmiş.');return}
  data.reconciliationPeriods.push(record);data.reconciliationDrafts=(data.reconciliationDrafts||[]).filter(x=>!(x&&x.startDate===record.startDate&&x.endDate===record.endDate));
  data.currentReconciliation=null;save();modal.remove();render(true);toast('YS haftalık operasyon döngüsü kapatıldı. YS Cüzdan bakiyesi korunuyor.');
 };
 modal.onclick=e=>{if(e.target===modal)modal.remove()};
}
function openReconciliationNewPeriod(){
 const latest=(data.reconciliationPeriods||[]).reduce((max,x)=>x&&x.endDate>max?x.endDate:max,''),today=localDateISO(),start=latest>=today?reconciliationAddDays(latest,1):today;
 const startPeriod=()=>{
  const draft={id:'recon-draft-'+Date.now()+'-'+Math.random().toString(36).slice(2,7),startDate:start,endDate:start,actualYsBalance:null,createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()};
  data.reconciliationDrafts=Array.isArray(data.reconciliationDrafts)?data.reconciliationDrafts:[];data.reconciliationDrafts.push(draft);data.currentReconciliation=draft;
  if(start===today)reconciliationPreset='today';else{reconciliationPreset='custom';reconciliationCustomFrom=start;reconciliationCustomTo=start}
  save();render(true);toast('Yeni mutabakat dönemi başlatıldı.');
 };
 const html='<div class="settings-modal recon-modal"><section class="settings-modal-card" role="dialog" aria-modal="true"><div class="recon-modal-head"><span>'+sicon('calendar-plus')+'</span><div><h3>Yeni dönem başlat</h3><p>'+reconciliationDateLabel(start)+'</p></div><button type="button" data-recon-cancel>×</button></div><p class="recon-modal-tip">Açılış bakiyesi bir önceki günün kapanışından otomatik hesaplanacak. Önceki taslaklar korunur.</p><div class="recon-modal-actions"><button type="button" class="secondary" data-recon-cancel>Vazgeç</button><button type="button" class="primary" id="reconNewConfirm">Başlat</button></div></section></div>';
 const modal=mountAccessibleModal(html);modal.querySelectorAll('[data-recon-cancel]').forEach(x=>x.onclick=()=>modal.remove());modal.querySelector('#reconNewConfirm').onclick=()=>{modal.remove();startPeriod()};modal.onclick=e=>{if(e.target===modal)modal.remove()};
}
function openReconciliationBalanceBreakdown(){
 const ys=(data.accounts||[]).find(isYsCourierAccount);if(!ys)return;
 const endDate=reconciliationRangeBounds().endDate;
 const breakdown=ysWalletBalanceBreakdownCore(ys,endDate,data.transactions,accountOpeningBalanceOf(ys),accountTypeOf,transferAmountOf,transferAccountsOf);
 const signed=value=>(Number(value)<0?'−':'+')+money(Math.abs(Number(value)||0));
 const row=(label,value,count)=>'<div class="recon-balance-breakdown-row"><span>'+label+(count!==undefined?'<small>'+count+' hareket</small>':'')+'</span><b class="'+(Number(value)<0?'negative':'positive')+'">'+signed(value)+'</b></div>';
 const html='<div class="settings-modal recon-modal"><section class="settings-modal-card recon-balance-breakdown-modal" role="dialog" aria-modal="true" aria-labelledby="reconBalanceBreakdownTitle"><div class="recon-modal-head"><span>'+sicon('calculator')+'</span><div><h3 id="reconBalanceBreakdownTitle">YS Cüzdan bakiye dökümü</h3><p>'+reconciliationDateLabel(endDate)+' tarihine kadar</p></div><button type="button" id="reconBalanceBreakdownClose" aria-label="Kapat">×</button></div>'+
 '<p class="recon-modal-tip">Negatif bakiye sıfırlanmaz. Açılış tutarı ve geçmiş hareketlerin etkisi ayrı gösterilir; hiçbir işlem kaydı değiştirilmez.</p>'+
 (breakdown.active?'<div class="recon-balance-breakdown-list">'+row('Açılış bakiyesi',breakdown.opening)+row('YS Cüzdan hareketleri (net)',breakdown.walletMovements,breakdown.counts.wallet)+row('YS Cüzdanına transfer girişleri',breakdown.transferIn)+row('YS Cüzdanından transfer çıkışları',-breakdown.transferOut)+row('Diğer hesap hareketleri',breakdown.otherMovements,breakdown.counts.other)+'</div><div class="recon-balance-breakdown-total"><span>Hesaplanan bakiye</span><b class="'+(breakdown.total<0?'negative':'positive')+'">'+money(breakdown.total)+'</b></div>':'<p class="recon-modal-tip">YS Cüzdanı seçilen tarihte henüz oluşturulmamış.</p>')+
 '<div class="recon-modal-actions"><button type="button" class="primary" id="reconBalanceBreakdownDone">Kapat</button></div></section></div>';
 const modal=mountAccessibleModal(html),close=()=>modal.remove();
 modal.querySelector('#reconBalanceBreakdownClose').onclick=close;modal.querySelector('#reconBalanceBreakdownDone').onclick=close;modal.onclick=e=>{if(e.target===modal)close()};
}
function bindMutabakatControls(){
 const tipTransfer=document.getElementById('reconTipTransfer');if(tipTransfer)tipTransfer.onclick=showYsTipTransferModal;
 const cashCycleTransfer=document.getElementById('reconYsCashTransfer');if(cashCycleTransfer&&!cashCycleTransfer.disabled)cashCycleTransfer.onclick=showYsCashCycleTransferModal;
 const resetButton=document.getElementById('reconResetData');if(resetButton)resetButton.onclick=openYsMutabakatResetModal;
 const balanceDetails=document.getElementById('reconBalanceDetails');if(balanceDetails)balanceDetails.onclick=openReconciliationBalanceBreakdown;
 document.querySelectorAll('.recon-transaction-row[data-recon-source-id]').forEach(row=>{const open=()=>{const id=row.dataset.reconSourceId;if(id)findTx(id)&&showTransactionDetail(id)};row.onclick=open;row.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();open()}}});
 document.querySelectorAll('[data-recon-range]').forEach(button=>button.onclick=()=>{reconciliationPreset=button.dataset.reconRange||'last3';if(reconciliationPreset==='custom'){const r=reconciliationRangeBounds();reconciliationCustomFrom=r.startDate;reconciliationCustomTo=r.endDate}render(true)});
 const from=document.getElementById('reconCustomFrom'),to=document.getElementById('reconCustomTo');
 if(from)from.onchange=()=>{reconciliationCustomFrom=from.value;reconciliationPreset='custom';render(true)};
 if(to)to.onchange=()=>{reconciliationCustomTo=to.value;reconciliationPreset='custom';render(true)};
 document.querySelectorAll('[data-recon-filter]').forEach(button=>button.onclick=()=>{reconciliationFilter=button.dataset.reconFilter||'all';render(true)});
 document.querySelectorAll('[data-recon-tab]').forEach(button=>button.onclick=()=>{reconciliationMobileTab=button.dataset.reconTab||'system';render(true)});
 document.querySelectorAll('[data-recon-actual]').forEach(input=>input.onchange=()=>{
  const value=parseMoneyCore(input.value),kind=input.dataset.reconActual,range=reconciliationRangeBounds();
  if((data.reconciliationPeriods||[]).some(x=>x&&x.startDate===range.startDate&&x.endDate===range.endDate&&x.status==='closed'))return;
  const draft=reconciliationGetDraft(range.startDate,range.endDate),next=input.value.trim()===''?null:(Number.isFinite(value)?roundMoney(value):NaN);
  if(next!==null&&!Number.isFinite(next)){toast('Geçerli bir tutar gir.');render(true);return}
  if(kind==='ys')draft.actualYsBalance=next;else if(kind==='cash')draft.actualCashBalance=next;
  draft.updatedAt=new Date().toISOString();data.currentReconciliation=draft;save();render(true);
 });
 const inspect=document.getElementById('reconInspect');if(inspect)inspect.onclick=openReconciliationInspectModal;
 const close=document.getElementById('reconClosePeriod');if(close&&!close.disabled)close.onclick=openReconciliationCloseModal;
 const start=document.getElementById('reconStartNew'),newBtn=document.getElementById('reconNewPeriod');if(start)start.onclick=openReconciliationNewPeriod;if(newBtn)newBtn.onclick=openReconciliationNewPeriod;
 const ysAccount=(data.accounts||[]).find(isYsCourierAccount);
 const deposit=document.getElementById('reconAddDeposit');if(deposit)deposit.onclick=()=>showYsWalletManualEntryModal('wallet_deposit');
 const weekly=document.getElementById('reconAddWeeklySettlement');if(weekly)weekly.onclick=()=>showYsWalletManualEntryModal('weekly_settlement');
 const collection=document.getElementById('reconAddCollection');if(collection&&ysAccount)collection.onclick=()=>showYsReconciliationModal(ysAccount.name);
 
}
function profile(){
 const catCount=(data.categories?.income?.length||0)+(data.categories?.expense?.length||0);
 const pName=(data.settings.profileName||'').trim();
 const pInitials=pName?pName.split(/\s+/).map(p=>p[0]).slice(0,2).join('').toUpperCase():'İS';
 const openDebtCount=(data.debts||[]).filter(d=>d&&d.status!=='closed'&&Number(d.remaining||0)>0).length;
 const activePlanCount=(data.creditPlans||[]).filter(p=>p&&p.status==='active').length;
 const count=(value,label)=>'<span class="setright profile-meta"><b>'+value+'</b><span>'+label+'</span><i aria-hidden="true">›</i></span>';
 return '<div class="profile-head"><div><h1>Profil</h1><p>Hesabını ve Denge tercihlerini yönet</p></div><button type="button" class="profile-settings" data-nav="settings" aria-label="Ayarlar"><span class="profile-settings-icon">'+navSvg('settings')+'</span><span>Ayarlar</span></button></div>'
 +'<section class="profile-hero"><div class="profile-identity"><button class="profile-avatar-wrap" id="profilePhotoBtn" type="button" aria-label="Profil fotoğrafını ayarla"><span class="profile-avatar">'+(data.settings.profilePhoto?'<img src="'+esc(data.settings.profilePhoto)+'" alt="Profil fotoğrafı">':esc(pInitials))+'</span><span class="profile-avatar-edit">'+sicon('edit')+'</span></button><div><b>'+esc(data.settings.profileName||'Denge Kullanıcısı')+'</b><span>Kişisel finans hesabın</span></div></div></section>'
 +'<div class="profile-section-title">Hesap yönetimi</div><div class="profile-menu"><div class="setting-group">'
 +'<button class="setting" data-nav="accounts"><span class="setleft"><span class="seticon">'+sicon('card')+'</span><span><b>Hesaplar</b></span></span>'+count(data.accounts.length,'hesap')+'</button>'
 +'<button class="setting" data-nav="categories"><span class="setleft"><span class="seticon">'+sicon('tag')+'</span><span><b>Kategoriler</b></span></span>'+count(catCount,'kategori')+'</button>'
 +'<button class="setting" data-nav="budget"><span class="setleft"><span class="seticon">'+sicon('chart')+'</span><span><b>Bütçe & Hedefler</b></span></span><span class="setright profile-link-arrow">›</span></button>'
 +'</div></div>'
 +'<div class="profile-section-title">Finans araçları</div><div class="profile-menu"><div class="setting-group">'
 +'<button class="setting" data-nav="networth"><span class="setleft"><span class="seticon">'+sicon('chart')+'</span><span><b>Net Varlık Geçmişi</b><small class="setting-sub">Varlık ve borç durumundaki değişimi geçmişten izle.</small></span></span><span class="setright profile-link-arrow">›</span></button>'
 +'<button class="setting" data-nav="debtOverview"><span class="setleft"><span class="seticon">'+sicon('debt')+'</span><span><b>Borç / Alacak</b><small class="setting-sub">Verdiğin ve aldığın borçları, tahsilat ve ödemeleri takip et.</small></span></span>'+count(openDebtCount,'açık kayıt')+'</button>'
 +'<button class="setting" data-nav="creditCenter"><span class="setleft"><span class="seticon">'+sicon('card')+'</span><span><b>Kredi ve Borç Yönetim Merkezi</b><small class="setting-sub">Kredi anaparası, kart taksitleri ve ödeme planlarını yönet.</small></span></span>'+count(activePlanCount,'aktif plan')+'</button>'
 +'<button class="setting" data-nav="reminders"><span class="setleft"><span class="seticon">'+sicon('bell')+'</span><span><b>Hatırlatmalar</b></span></span>'+count((data.reminders||[]).length,'kayıt')+'</button>'
 +'<button class="setting" data-nav="recurring"><span class="setleft"><span class="seticon">'+sicon('calendar')+'</span><span><b>Tekrarlayan İşlemler</b></span></span>'+count((data.recurring||[]).length,'kayıt')+'</button>'
 +'</div></div>'
 +'<div class="profile-section-title">Uygulama</div><div class="profile-menu"><button class="profile-about-card" data-nav="about"><img class="profile-about-logo" src="/assets/brand/denge-wallet-192.png?v=20261230-2" alt="Denge"><div><b>Denge hakkında</b><span>Sürüm ve uygulama bilgileri</span></div><span class="chev">›</span></button></div><div style="height:8px"></div>';
}

function showProfilePhotoModal(){
 const current=data.settings.profilePhoto||'';
 const name=data.settings.profileName||'';
 const initials=(name.trim()?name.trim().split(/\s+/).map(p=>p[0]).slice(0,2).join(''):'İS').toUpperCase();
 const preview=current?'<img src="'+esc(current)+'" alt="Profil fotoğrafı">':esc(initials);
 const html='<div class="profile-photo-modal" id="profilePhotoModal"><div class="profile-photo-card"><div class="photo-preview" id="photoPreviewBox">'+preview+'</div><h3>Profili ayarla</h3><p>Fotoğraf seç, kırp ve kaydet.</p><div class="profile-name-field"><label>Görünen ad</label><input id="profileNameInput" value="'+esc(name)+'" placeholder="Örn: Adın" autocomplete="off" maxlength="40"></div><div class="photo-actions"><button class="photo-action primary" id="chooseProfilePhoto" type="button">Fotoğraf seç</button><button class="photo-action remove" id="removeProfilePhoto" type="button"'+(current?'':' disabled style="opacity:.45"')+'>Fotoğrafı kaldır</button><button class="photo-action close" id="closeProfilePhoto" type="button">Kaydet & Kapat</button></div><input id="profilePhotoInput" type="file" accept="image/*" hidden></div></div>';
 document.getElementById('profilePhotoModal')?.remove();
 document.getElementById('photoCropModal')?.remove();
 const m=mountAccessibleModal(html), input=m.querySelector('#profilePhotoInput');
 const nameInput=document.getElementById('profileNameInput');
 const saveName=()=>{const n=(nameInput.value||'').trim();data.settings.profileName=n;save();};
 document.getElementById('chooseProfilePhoto').onclick=()=>{input.value='';input.click()};
 document.getElementById('removeProfilePhoto').onclick=()=>{data.settings.profilePhoto='';save();const box=document.getElementById('photoPreviewBox');const n=(nameInput.value||'').trim();const ini=(n?n.split(/\s+/).map(p=>p[0]).slice(0,2).join(''):'İS').toUpperCase();if(box)box.innerHTML=esc(ini);const rm=document.getElementById('removeProfilePhoto');if(rm){rm.disabled=true;rm.style.opacity='.45'}};
 document.getElementById('closeProfilePhoto').onclick=()=>{saveName();m.remove();render()};
 m.onclick=e=>{if(e.target===m){saveName();m.remove();render()}};
 input.onchange=()=>{const file=input.files&&input.files[0];if(!file)return;if(file.size>12*1024*1024){showAlertCard('Dosya çok büyük (max 12 MB).','Fotoğraf eklenemedi','error');return}const r=new FileReader();r.onload=()=>{const img=new Image();img.onload=()=>openPhotoCropEditor(img,()=>{saveName();const box=document.getElementById('photoPreviewBox');if(box&&data.settings.profilePhoto)box.innerHTML='<img src="'+data.settings.profilePhoto+'" alt="Profil fotoğrafı">';const rm=document.getElementById('removeProfilePhoto');if(rm){rm.disabled=false;rm.style.opacity='1'}}) ;img.onerror=()=>showAlertCard('Fotoğraf okunamadı.','Hata','error');img.src=String(r.result||'')};r.onerror=()=>showAlertCard('Dosya okunamadı.','Hata','error');r.readAsDataURL(file)};
}
function openPhotoCropEditor(sourceImg,onDone){
 document.getElementById('photoCropModal')?.remove();
 const html='<div class="photo-crop-modal" id="photoCropModal"><div class="photo-crop-card"><div class="crop-head"><h3>Fotoğrafı ayarla</h3><p>Sürükle ve yakınlaştır, ardından uygula.</p></div><div class="crop-stage" id="cropStage"><canvas id="cropCanvas"></canvas><div class="crop-ring" aria-hidden="true"></div></div><div class="crop-zoom-row"><span class="crop-zoom-ico">−</span><input type="range" id="cropZoom" min="100" max="300" value="100" step="1" aria-label="Yakınlaştır"><span class="crop-zoom-ico">+</span></div><div class="crop-actions"><button type="button" class="crop-btn ghost" id="cropCancel">Vazgeç</button><button type="button" class="crop-btn primary" id="cropApply">Uygula</button></div></div></div>';
 document.body.insertAdjacentHTML('beforeend',html);
 const modal=document.getElementById('photoCropModal');
 const stage=document.getElementById('cropStage');
 const canvas=document.getElementById('cropCanvas');
 const zoomEl=document.getElementById('cropZoom');
 const ctx=canvas.getContext('2d');
 const size=Math.min(280, Math.floor((Math.min(window.innerWidth||360,400)-48)));
 canvas.width=size; canvas.height=size;
 stage.style.width=size+'px'; stage.style.height=size+'px';
 const iw=sourceImg.naturalWidth||sourceImg.width, ih=sourceImg.naturalHeight||sourceImg.height;
 // cover scale at zoom=1
 const baseCover=Math.max(size/iw, size/ih);
 let zoom=1, ox=0, oy=0;
 let dragging=false, lastX=0, lastY=0;
 const draw=()=>{
   const s=baseCover*zoom;
   const dw=iw*s, dh=ih*s;
   // clamp offsets so image always covers circle area
   const maxOx=Math.max(0,(dw-size)/2), maxOy=Math.max(0,(dh-size)/2);
   ox=Math.max(-maxOx, Math.min(maxOx, ox));
   oy=Math.max(-maxOy, Math.min(maxOy, oy));
   ctx.clearRect(0,0,size,size);
   ctx.save();
   ctx.beginPath();
   ctx.arc(size/2,size/2,size/2,0,Math.PI*2);
   ctx.closePath();
   ctx.clip();
   ctx.fillStyle='#1a1c28';
   ctx.fillRect(0,0,size,size);
   ctx.drawImage(sourceImg, size/2-dw/2+ox, size/2-dh/2+oy, dw, dh);
   ctx.restore();
 };
 draw();
 zoomEl.oninput=()=>{zoom=Number(zoomEl.value)/100;draw()};
 const onDown=(x,y)=>{dragging=true;lastX=x;lastY=y};
 const onMove=(x,y)=>{if(!dragging)return;ox+=x-lastX;oy+=y-lastY;lastX=x;lastY=y;draw()};
 const onUp=()=>{dragging=false};
 canvas.addEventListener('mousedown',e=>{e.preventDefault();onDown(e.clientX,e.clientY)});
 window.addEventListener('mousemove',e=>{if(dragging)onMove(e.clientX,e.clientY)});
 window.addEventListener('mouseup',onUp);
 canvas.addEventListener('touchstart',e=>{if(!e.touches[0])return;e.preventDefault();onDown(e.touches[0].clientX,e.touches[0].clientY)},{passive:false});
 canvas.addEventListener('touchmove',e=>{if(!e.touches[0])return;e.preventDefault();onMove(e.touches[0].clientX,e.touches[0].clientY)},{passive:false});
 canvas.addEventListener('touchend',onUp);
 canvas.addEventListener('touchcancel',onUp);
 // pinch zoom
 let pinchDist=0;
 stage.addEventListener('touchstart',e=>{if(e.touches.length===2){const a=e.touches[0],b=e.touches[1];pinchDist=Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)}},{passive:true});
 stage.addEventListener('touchmove',e=>{if(e.touches.length===2&&pinchDist){const a=e.touches[0],b=e.touches[1];const d=Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY);const factor=d/pinchDist;pinchDist=d;zoom=Math.max(1,Math.min(3,zoom*factor));zoomEl.value=String(Math.round(zoom*100));draw()}},{passive:true});
 document.getElementById('cropCancel').onclick=()=>modal.remove();
 document.getElementById('cropApply').onclick=()=>{
   // export high-res circle crop to square jpeg
   const out=document.createElement('canvas');
   const OUT=512; out.width=OUT; out.height=OUT;
   const octx=out.getContext('2d');
   const s=baseCover*zoom*(OUT/size);
   const dw=iw*s, dh=ih*s;
   const ox2=ox*(OUT/size), oy2=oy*(OUT/size);
   octx.fillStyle='#1a1c28';
   octx.fillRect(0,0,OUT,OUT);
   octx.drawImage(sourceImg, OUT/2-dw/2+ox2, OUT/2-dh/2+oy2, dw, dh);
   const dataUrl=out.toDataURL('image/jpeg',0.9);
   data.settings.profilePhoto=dataUrl;
   save();
   modal.remove();
   if(typeof onDone==='function') onDone(dataUrl);
 };
 modal.onclick=e=>{if(e.target===modal)modal.remove()};
}

function recurringNextPaymentInfo(record){
 const now=new Date(),day=normalizeRecurringDay(record&&record.dayOfMonth,1);
 const monthKey=String(now.getFullYear())+'-'+String(now.getMonth()+1).padStart(2,'0');
 const createdThisMonth=(data.transactions||[]).some(t=>String(t.recurringId)===String(record.id)&&String(t.date||'').slice(0,7)===monthKey);
 const pendingThisMonth=(data.expectedIncomes||[]).some(item=>item&&String(item.recurringId)===String(record.id)&&item.status==='pending'&&String(item.recurringMonth||String(item.date||'').slice(0,7))===monthKey);
 let due=recurringDateForMonth(now.getFullYear(),now.getMonth(),day);
 if(createdThisMonth||(!pendingThisMonth&&now.getDate()>due.getDate()))due=recurringDateForMonth(now.getFullYear(),now.getMonth()+1,day);
 const todayUtc=Date.UTC(now.getFullYear(),now.getMonth(),now.getDate()),dueUtc=Date.UTC(due.getFullYear(),due.getMonth(),due.getDate());
 const days=Math.round((dueUtc-todayUtc)/86400000);
 const countdown=days<0?Math.abs(days)+' gün gecikti':days===0?'Bugün':days===1?'Yarın':days+' gün kaldı';
 const dateLabel=due.toLocaleDateString('tr-TR',{day:'numeric',month:'long'});
 return {dateLabel,countdown,days};
}
let expectedIncomeFilter='pending';
function expectedIncomeDateInfo(record){
 const date=String(record&&record.date||'').slice(0,10),parts=date.split('-').map(Number);
 if(parts.length!==3||!parts[0]||!parts[1]||!parts[2])return {days:null,label:'Tarih gerekli'};
 const due=new Date(parts[0],parts[1]-1,parts[2],12),now=new Date(),today=new Date(now.getFullYear(),now.getMonth(),now.getDate(),12);
 const days=Math.round((Date.UTC(due.getFullYear(),due.getMonth(),due.getDate())-Date.UTC(today.getFullYear(),today.getMonth(),today.getDate()))/86400000);
 return {days,label:days<0?Math.abs(days)+' gün gecikti':days===0?'Bugün':days===1?'Yarın':days+' gün kaldı'};
}
function expectedIncomeStatusLabel(record){
 if(record.status==='paid')return 'Ödendi';
 if(record.status==='received')return 'Gerçekleşti';
 if(record.status==='cancelled')return 'İptal edildi';
 const info=expectedIncomeDateInfo(record);
 return info.days!==null&&info.days<0?(record.kind==='expense'?'Gider gecikti':'Gelir gecikti'):'Bekleniyor';
}
function expectedIncomePendingTotals(){
 const records=(data.expectedIncomes||[]).filter(x=>x&&x.status==='pending');
 const income=records.filter(x=>x.kind!=='expense').reduce((sum,x)=>sum+Math.max(0,Number(x.amount)||0),0);
 const expense=records.filter(x=>x.kind==='expense').reduce((sum,x)=>sum+Math.max(0,Number(x.amount)||0),0);
 return {amount:income,expense,count:records.length,incomeCount:records.filter(x=>x.kind!=='expense').length,expenseCount:records.filter(x=>x.kind==='expense').length,overdue:records.filter(x=>expectedIncomeDateInfo(x).days<0).length};
}
function expectedIncomePage(embedded=false){
 try{processRecurring()}catch(error){console.warn('Bekleyen işlemler açılırken vade kontrolü başarısız:',error)}
 data.expectedIncomes=Array.isArray(data.expectedIncomes)?data.expectedIncomes:[];
 const records=data.expectedIncomes.slice().sort((a,b)=>String(a.date||'').localeCompare(String(b.date||''))),totals=expectedIncomePendingTotals();
 const tabs=[['pending','Bekleyen'],['received','Tamamlanan'],['cancelled','İptal'],['all','Tümü']];
 const visible=records.filter(x=>expectedIncomeFilter==='all'||(expectedIncomeFilter==='pending'?x.status==='pending':expectedIncomeFilter==='received'?(x.status==='received'||x.status==='paid'):x.status==='cancelled'));
 const cards=visible.map(x=>{
  const isExpense=x.kind==='expense',isCompleted=x.status==='received'||x.status==='paid';
  const info=expectedIncomeDateInfo(x),status=expectedIncomeStatusLabel(x),overdue=x.status==='pending'&&info.days<0;
  const actions=x.status==='pending'
   ?'<div class="expected-income-actions">'+(isExpense
     ?'<button type="button" class="receive" data-expected-income-pay="'+esc(String(x.id))+'">Ödendi</button><button type="button" data-expected-income-edit="'+esc(String(x.id))+'">Düzenle</button>'+(x.recurringId!=null?'<button type="button" data-recurring-edit="'+esc(String(x.recurringId))+'">Planı düzenle</button>':'')
     :'<button type="button" class="receive" data-expected-income-receive="'+esc(String(x.id))+'">Geldi</button><button type="button" data-expected-income-edit="'+esc(String(x.id))+'">Düzenle</button>')+
     '<button type="button" data-expected-income-defer="'+esc(String(x.id))+'">Ertele</button><button type="button" class="cancel" data-expected-income-cancel="'+esc(String(x.id))+'">İptal</button></div>'
   :isCompleted?'<div class="expected-income-actions"><button type="button" data-detail="'+esc(String(x.realizedTransactionId||''))+'">İşlemi gör</button></div>'
   :'<div class="expected-income-actions"><button type="button" data-expected-income-edit="'+esc(String(x.id))+'">Düzenle</button></div>';
  const shownAmount=isCompleted?(isExpense?(x.paidAmount??x.amount):(x.receivedAmount??x.amount)):(x.amount||0);
  return '<article class="expected-income-card"><span class="expected-income-icon">'+sicon(isExpense?'expense':'wallet')+'</span><div class="expected-income-main"><b>'+esc(x.name||(isExpense?'Beklenen gider':'Beklenen gelir'))+'</b><small>'+esc(x.date||'—')+' · '+esc(x.category||'Diğer')+' · '+esc(x.account||'Hesap seçilmedi')+'</small><span class="expected-income-state '+(overdue?'overdue':isCompleted?'received':'')+'">'+esc(status)+(x.status==='pending'?' · '+esc(info.label):'')+'</span></div><strong class="expected-income-amount '+(isExpense?'expense':'income')+'">'+(isExpense?'−':'+')+money(shownAmount)+'</strong>'+actions+'</article>';
 }).join('');
 const tabsHtml=tabs.map(([key,label])=>'<button type="button" class="expected-income-filter '+(expectedIncomeFilter===key?'active':'')+'" data-expected-income-filter="'+key+'">'+label+(key==='pending'?' '+totals.count:'')+'</button>').join('');
 return (embedded?'':'<div class="header"><button class="iconbtn" data-nav="home">‹</button><h1>Bekleyen İşlemler</h1><span></span></div>')
 +'<section class="expected-income-summary"><div><small>Beklenen gelir</small><b>'+money(totals.amount)+'</b></div><div><small>Planlanan gider</small><b>'+money(totals.expense)+'</b></div><div class="'+(totals.overdue?'overdue':'')+'"><small>Bekleyen / geciken</small><b>'+totals.count+' / '+totals.overdue+'</b></div></section>'
 +'<div class="expected-income-note">Bekleyen gelir ve giderler nakit, banka ve net bakiyeye dahil edilmez. Gelir hesabına geçtiğinde “Geldi”, gideri gerçekten ödediğinde “Ödendi” seç. Onay verilmeden gerçek işlem oluşturulmaz.</div>'
 +'<div class="expected-income-toolbar"><div class="expected-income-filters">'+tabsHtml+'</div><button type="button" class="primary expected-income-add" id="addExpectedIncome">+ Ekle</button></div>'
 +(cards||emptyState('wallet','Bekleyen işlem bulunamadı',expectedIncomeFilter==='pending'?'Yaklaşan gelir veya ödeme planı ekleyebilirsin.':'Bu filtrede gösterilecek kayıt bulunmuyor.','Bekleyen işlem ekle','id="addExpectedIncomeEmpty"'));
}
function showExpectedIncomeEditor(existing){
 const editing=!!existing,record=existing||{},accounts=selectableAccounts(),today=localDateISO(),initialKind=record.kind==='expense'?'expense':'income';
 const getCategories=kind=>data.categories&&Array.isArray(data.categories[kind])&&data.categories[kind].length?data.categories[kind]:['Diğer'];
 const categoryOptions=kind=>getCategories(kind).map(c=>'<option value="'+esc(c)+'" '+(c===(record.category||getCategories(kind)[0])?'selected':'')+'>'+esc(c)+'</option>').join('');
 const html='<div class="quick-add-overlay form-editor-overlay expected-income-modal" id="expectedIncomeEditor"><section class="quick-add-sheet form-editor-sheet" role="dialog" aria-modal="true" aria-labelledby="expectedEditorTitle"><div class="form-editor-handle" aria-hidden="true"></div><div class="settings-modal-card goal-modal-card form-editor-card"><div class="picker-title"><span class="picker-modal-icon">'+sicon('calendar')+'</span><div><h3 id="expectedEditorTitle">'+(editing?'Beklenen işlemi düzenle':'Beklenen işlem ekle')+'</h3><p>Gerçekleşene kadar hesap bakiyesine yansımaz.</p></div></div><label>İşlem türü</label><select id="expectedKind" class="field"><option value="income" '+(initialKind==='income'?'selected':'')+'>Beklenen gelir</option><option value="expense" '+(initialKind==='expense'?'selected':'')+'>Beklenen gider</option></select><label id="expectedNameLabel">'+(initialKind==='expense'?'Gider adı':'Gelir adı')+'</label><input id="expectedName" class="field" maxlength="70" placeholder="'+(initialKind==='expense'?'Örn. Fatura, yakıt, abonelik':'Örn. Maaş, prim, kurye ödemesi')+'" value="'+esc(record.name||'')+'"><label>Tutar</label><small class="amount-expression-hint">Birden fazla tutarı + ile toplayabilirsin</small><input id="expectedAmount" class="field" inputmode="decimal" placeholder="0" value="'+(record.amount!=null?esc(String(record.amount)):'')+'"><label>Kategori</label><select id="expectedCategory" class="field">'+categoryOptions(initialKind)+'</select><label id="expectedAccountLabel">'+(initialKind==='expense'?'Ödeme yapılacak hesap':'Hesaba yatacağı hesap')+'</label><select id="expectedAccount" class="field">'+accounts.map(a=>'<option value="'+esc(a.name)+'" '+(a.name===record.account?'selected':'')+'>'+esc(a.name)+'</option>').join('')+'</select><label>Beklenen tarih</label><input id="expectedDate" class="field" type="date" value="'+esc(record.date||today)+'"><div class="expected-income-modal-actions"><button type="button" class="secondary" id="expectedEditorCancel">Vazgeç</button><button type="button" class="primary" id="expectedEditorSave">'+(editing?'Kaydet':'Beklenen işlemi kaydet')+'</button></div></div></section></div>';
 document.getElementById('expectedIncomeEditor')?.remove();document.body.insertAdjacentHTML('beforeend',html);
 const modal=document.getElementById('expectedIncomeEditor'),kindSelect=document.getElementById('expectedKind'),categorySelect=document.getElementById('expectedCategory');
 const updateKindFields=kind=>{const expense=kind==='expense';document.getElementById('expectedEditorTitle').textContent=editing?(expense?'Beklenen gideri düzenle':'Beklenen geliri düzenle'):(expense?'Beklenen gider ekle':'Beklenen gelir ekle');document.getElementById('expectedNameLabel').textContent=expense?'Gider adı':'Gelir adı';document.getElementById('expectedName').placeholder=expense?'Örn. Fatura, yakıt, abonelik':'Örn. Maaş, prim, kurye ödemesi';document.getElementById('expectedAccountLabel').textContent=expense?'Ödeme yapılacak hesap':'Hesaba yatacağı hesap';categorySelect.innerHTML=getCategories(kind).map(c=>'<option value="'+esc(c)+'">'+esc(c)+'</option>').join('');if(getCategories(kind).includes(record.category))categorySelect.value=record.category};
 kindSelect.onchange=()=>updateKindFields(kindSelect.value);
 document.getElementById('expectedEditorCancel').onclick=()=>modal.remove();
 document.getElementById('expectedEditorSave').onclick=()=>{
  const kind=kindSelect.value,name=document.getElementById('expectedName').value.trim(),amount=parseMoneyExpression(document.getElementById('expectedAmount').value),category=categorySelect.value,account=document.getElementById('expectedAccount').value,expense=kind==='expense';
  const dateInput=document.getElementById('expectedDate');
  let date=String(dateInput?.value||'').trim();
  if(!date&&dateInput?.valueAsDate){const picked=dateInput.valueAsDate;date=localDateISO(new Date(picked.getUTCFullYear(),picked.getUTCMonth(),picked.getUTCDate()));}
  if(!name||!Number.isFinite(amount)||amount<=0){showAlertCard((expense?'Gider':'Gelir')+' adı ve sıfırdan büyük tutar gir.','Eksik bilgi','error');return}
  const dateMatch=/^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  let validExpectedDate=false;
  if(dateMatch){const year=Number(dateMatch[1]),month=Number(dateMatch[2]),day=Number(dateMatch[3]),check=new Date(year,month-1,day);validExpectedDate=check.getFullYear()===year&&check.getMonth()===month-1&&check.getDate()===day;}
  if(!validExpectedDate){showAlertCard('Geçerli bir beklenen ödeme tarihi seç.','Tarih gerekli','error');return}
  if(!accounts.some(a=>String(a.name)===String(account))){showAlertCard((expense?'Beklenen giderin ödeneceği':'Beklenen gelirin yatacağı')+' hesabı seç.','Hesap seçilmedi','error');return}
  data.expectedIncomes=Array.isArray(data.expectedIncomes)?data.expectedIncomes:[];
  if(editing){
   const latest=data.expectedIncomes.find(x=>String(x.id)===String(record.id));
   if(!latest||latest.status!=='pending'){showAlertCard('Bu beklenen işlem artık düzenlenebilir durumda değil.','Kayıt değişti','error');return}
   Object.assign(latest,{kind,name,amount:Math.round(amount*100)/100,category,account,date,updatedAt:new Date().toISOString()});
  }else createExpectedIncomeRecord({kind,name,amount,category,account,date,status:'pending',source:'manual'});
  save();modal.remove();expectedIncomeFilter='pending';transactionsView='expected';page='transactions';render(true);toast(editing?'Beklenen işlem güncellendi.':'Beklenen işlem kaydedildi. Bakiye değişmedi.');
 };
 modal.onclick=e=>{if(e.target===modal)modal.remove()};
}
function receiveExpectedIncome(id){
 const record=(data.expectedIncomes||[]).find(x=>String(x.id)===String(id));if(!record||record.status!=='pending')return;
 const today=localDateISO();
 if(!(data.accounts||[]).some(a=>isRealAccount(a.name)&&String(a.name)===String(record.account))){showAlertCard('Bu gelir için seçilen hesap artık mevcut değil. Önce hesabı güncelle.','Hesap bulunamadı','error');return}
 const transactionId='expected-income-realized-'+encodeURIComponent(String(record.id));
 const existing=(data.transactions||[]).find(t=>String(t.expectedIncomeId||'')===String(record.id)||String(t.id)===transactionId);
 if(existing){record.status='received';record.realizedTransactionId=existing.id;record.receivedAt=record.receivedAt||new Date().toISOString();save();render(true);toast('Bu gelir daha önce gerçekleşmiş olarak kaydedilmiş.');return}
 const html='<div class="settings-modal expected-income-modal" id="expectedIncomeReceive"><div class="settings-modal-card goal-modal-card"><div class="picker-title"><span class="picker-modal-icon">'+sicon('income')+'</span><div><h3>Gelir hesabına geçti mi?</h3><p>'+esc(record.name||'Beklenen gelir')+' · Beklenen '+money(record.amount)+'</p></div></div><label>Gerçekleşen tutar</label><small class="amount-expression-hint">Birden fazla tutarı + ile toplayabilirsin</small><input id="expectedReceivedAmount" class="field" inputmode="decimal" value="'+esc(String(record.amount))+'"><label>Hesaba geçtiği tarih</label><input id="expectedReceivedDate" type="date" class="field" value="'+today+'" max="'+today+'"><div class="expected-income-modal-actions"><button type="button" class="secondary" id="expectedReceiveCancel">Vazgeç</button><button type="button" class="primary" id="expectedReceiveConfirm">Geliri kaydet</button></div></div></div>';
 document.getElementById('expectedIncomeReceive')?.remove();document.body.insertAdjacentHTML('beforeend',html);
 const modal=document.getElementById('expectedIncomeReceive');
 document.getElementById('expectedReceiveCancel').onclick=()=>modal.remove();
 document.getElementById('expectedReceiveConfirm').onclick=()=>{
  const amount=parseMoneyExpression(document.getElementById('expectedReceivedAmount').value),date=document.getElementById('expectedReceivedDate').value;
  if(!Number.isFinite(amount)||amount<=0){showAlertCard('Gerçekleşen tutar sıfırdan büyük olmalı.','Geçersiz tutar','error');return}
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||date>today){showAlertCard('Gerçekleşen gelir için bugün veya daha eski bir tarih seç.','Geçersiz tarih','error');return}
  if((data.transactions||[]).some(t=>String(t.expectedIncomeId||'')===String(record.id)||String(t.id)===transactionId)){showAlertCard('Bu beklenen gelir zaten gerçek bir işleme dönüştürülmüş.','Çift kayıt engellendi','error');return}
  data.transactions.unshift({id:transactionId,expectedIncomeId:String(record.id),type:'income',name:record.name||'Beklenen gelir',category:record.category||'Diğer',amount:Math.round(amount*100)/100,date,time:new Date().toLocaleTimeString('tr-TR',{hour:'2-digit',minute:'2-digit'}),account:record.account});
  record.status='received';record.realizedTransactionId=transactionId;record.receivedAmount=Math.round(amount*100)/100;record.receivedDate=date;record.receivedAt=new Date().toISOString();
  if(record.recurringId!=null){const recurring=(data.recurring||[]).find(r=>String(r.id)===String(record.recurringId));if(recurring){recurring.generatedMonths=Array.isArray(recurring.generatedMonths)?recurring.generatedMonths:[];const month=String(record.recurringMonth||record.date||'').slice(0,7);if(month&&!recurring.generatedMonths.includes(month))recurring.generatedMonths.push(month)}}
  save();modal.remove();transactionsView='history';filter='income';page='transactions';render(true);toast(money(amount)+' gerçekleşen gelire eklendi.');
 };
 modal.onclick=e=>{if(e.target===modal)modal.remove()};
}
function payExpectedExpense(id){
 const record=(data.expectedIncomes||[]).find(x=>String(x.id)===String(id));if(!record||record.status!=='pending'||record.kind!=='expense')return;
 const paymentAccount=(data.accounts||[]).find(a=>isRealAccount(a.name)&&String(a.name)===String(record.account));if(!paymentAccount){showAlertCard('Bu gider için seçilen hesap artık mevcut değil. Önce tekrarlayan işlemi veya bekleyen kaydı güncelle.','Hesap bulunamadı','error');return}if(isAccountClosed(paymentAccount)){showAlertCard('Bu bekleyen giderin hesabı kapatılmış. Ödemeyi kaydetmeden önce bekleyen kaydı düzenleyip açık bir hesap seç.','Kapalı hesap kullanılamaz','error');return}
 const transactionId='expected-expense-paid-'+encodeURIComponent(String(record.id));
 const existing=(data.transactions||[]).find(t=>String(t.expectedExpenseId||'')===String(record.id)||String(t.id)===transactionId);
 if(existing){record.status='paid';record.realizedTransactionId=existing.id;record.paidAt=record.paidAt||new Date().toISOString();save();render(true);toast('Bu gider daha önce ödenmiş olarak kaydedilmiş.');return}
 const today=localDateISO();
 const html='<div class="settings-modal expected-income-modal" id="expectedExpensePay"><div class="settings-modal-card goal-modal-card"><div class="picker-title"><span class="picker-modal-icon">'+sicon('expense')+'</span><div><h3>Ödeme yapıldı mı?</h3><p>'+esc(record.name||'Beklenen gider')+' · Planlanan '+money(record.amount)+'</p></div></div><label>Ödenen tutar</label><small class="amount-expression-hint">Birden fazla tutarı + ile toplayabilirsin</small><input id="expectedPaidAmount" class="field" inputmode="decimal" value="'+esc(String(record.amount))+'"><label>Ödeme tarihi</label><input id="expectedPaidDate" type="date" class="field" value="'+today+'" max="'+today+'"><div class="expected-income-modal-actions"><button type="button" class="secondary" id="expectedPaidCancel">Vazgeç</button><button type="button" class="primary" id="expectedPaidConfirm">Ödemeyi kaydet</button></div></div></div>';
 document.getElementById('expectedExpensePay')?.remove();document.body.insertAdjacentHTML('beforeend',html);
 const modal=document.getElementById('expectedExpensePay');
 document.getElementById('expectedPaidCancel').onclick=()=>modal.remove();
 document.getElementById('expectedPaidConfirm').onclick=()=>{
  const amount=parseMoneyExpression(document.getElementById('expectedPaidAmount').value),date=document.getElementById('expectedPaidDate').value;
  if(!Number.isFinite(amount)||amount<=0){showAlertCard('Ödenen tutar sıfırdan büyük olmalı.','Geçersiz tutar','error');return}
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||date>today){showAlertCard('Ödeme için bugün veya daha eski bir tarih seç.','Geçersiz tarih','error');return}
  if((data.transactions||[]).some(t=>String(t.expectedExpenseId||'')===String(record.id)||String(t.id)===transactionId)){showAlertCard('Bu bekleyen gider zaten gerçek bir işleme dönüştürülmüş.','Çift kayıt engellendi','error');return}
  const amountRounded=Math.round(amount*100)/100;
  data.transactions.unshift({id:transactionId,expectedExpenseId:String(record.id),type:'expense',name:record.name||'Gider',category:record.category||'Diğer',amount:-amountRounded,date,time:new Date().toLocaleTimeString('tr-TR',{hour:'2-digit',minute:'2-digit'}),account:record.account,recurringId:record.recurringId});
  record.status='paid';record.realizedTransactionId=transactionId;record.paidAmount=amountRounded;record.paidDate=date;record.paidAt=new Date().toISOString();
  if(record.recurringId!=null){const recurring=(data.recurring||[]).find(r=>String(r.id)===String(record.recurringId));if(recurring){recurring.generatedMonths=Array.isArray(recurring.generatedMonths)?recurring.generatedMonths:[];const month=String(record.recurringMonth||record.date||'').slice(0,7);if(month&&!recurring.generatedMonths.includes(month))recurring.generatedMonths.push(month)}}
  save();modal.remove();transactionsView='history';filter='expense';page='transactions';render(true);toast(money(amountRounded)+' gerçekleşen gider olarak kaydedildi.');
 };
 modal.onclick=e=>{if(e.target===modal)modal.remove()};
}
function deferExpectedIncome(id){
 const record=(data.expectedIncomes||[]).find(x=>String(x.id)===String(id));if(!record||record.status!=='pending')return;
 const modal=document.createElement('div');modal.className='settings-modal expected-income-modal';
 modal.innerHTML='<div class="settings-modal-card goal-modal-card"><h3>'+(record.kind==='expense'?'Beklenen gideri ertele':'Beklenen geliri ertele')+'</h3><p>'+esc(record.name||(record.kind==='expense'?'Gider':'Gelir'))+' için yeni ödeme tarihi belirle.</p><label>Yeni tarih</label><input id="expectedDeferDate" type="date" class="field" value="'+esc(record.date||localDateISO())+'" min="'+localDateISO()+'"><div class="expected-income-modal-actions"><button type="button" class="secondary" id="expectedDeferCancel">Vazgeç</button><button type="button" class="primary" id="expectedDeferSave">Ertele</button></div></div>';
 document.body.appendChild(modal);
 modal.querySelector('#expectedDeferCancel').onclick=()=>modal.remove();
 modal.querySelector('#expectedDeferSave').onclick=()=>{const date=modal.querySelector('#expectedDeferDate').value;if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||date<localDateISO()){showAlertCard('Bugün veya ileri bir tarih seç.','Geçersiz tarih','error');return}record.date=date;record.deferCount=Number(record.deferCount||0)+1;record.updatedAt=new Date().toISOString();save();modal.remove();render(true);toast(record.kind==='expense'?'Beklenen gider ertelendi.':'Beklenen gelir ertelendi.')};
 modal.onclick=e=>{if(e.target===modal)modal.remove()};
}
function cancelExpectedIncome(id){
 const record=(data.expectedIncomes||[]).find(x=>String(x.id)===String(id));if(!record||record.status!=='pending')return;
 const modal=document.createElement('div');modal.className='settings-modal';
 modal.innerHTML='<div class="confirm-card"><div class="confirm-icon">'+sicon('alert')+'</div><h3>Beklenen işlemi iptal et</h3><p>'+esc(record.name||'Beklenen gelir')+' · '+money(record.amount)+' kaydı iptal edilecek. Hesap bakiyen değişmeyecek.</p><div class="confirm-actions"><button type="button" class="confirm-cancel" id="expectedCancelNo">Vazgeç</button><button type="button" class="confirm-danger" id="expectedCancelYes">İptal et</button></div></div>';
 document.body.appendChild(modal);modal.querySelector('#expectedCancelNo').onclick=()=>modal.remove();
 modal.querySelector('#expectedCancelYes').onclick=()=>{record.status='cancelled';record.cancelledAt=new Date().toISOString();save();modal.remove();render(true);toast(record.kind==='expense'?'Beklenen gider iptal edildi.':'Beklenen gelir iptal edildi.')};
 modal.onclick=e=>{if(e.target===modal)modal.remove()};
}

function reminderNextInfo(r){
 const now=new Date(),base=String(r.date||'').split('-').map(Number);
 if(base.length!==3||!base[0]||!base[1]||!base[2])return {date:'Tarih seçilmedi',days:0,label:'Tarih gerekli'};
 let due=new Date(base[0],base[1]-1,base[2],12,0,0);
 if(r.repeatMonthly){const day=base[2];due=new Date(now.getFullYear(),now.getMonth(),Math.min(day,new Date(now.getFullYear(),now.getMonth()+1,0).getDate()),12);if(due<new Date(now.getFullYear(),now.getMonth(),now.getDate(),0,0,0))due=new Date(now.getFullYear(),now.getMonth()+1,Math.min(day,new Date(now.getFullYear(),now.getMonth()+2,0).getDate()),12)}
 const today=Date.UTC(now.getFullYear(),now.getMonth(),now.getDate()),dueDay=Date.UTC(due.getFullYear(),due.getMonth(),due.getDate()),days=Math.max(0,Math.round((dueDay-today)/86400000));
 return {date:due.toLocaleDateString('tr-TR',{day:'numeric',month:'long',year:'numeric'}),days,label:days===0?'Bugün':days===1?'Yarın':days+' gün kaldı'};
}

function showReminderEditor(existing){
 const editing=!!(existing&&existing.id!==undefined&&existing.id!==null),r=editing?existing:{};
 const today=localDateISO(),html='<div class="quick-add-overlay form-editor-overlay" id="reminderEditor"><section class="quick-add-sheet form-editor-sheet" role="dialog" aria-modal="true" aria-labelledby="reminderEditorTitle"><div class="form-editor-handle" aria-hidden="true"></div><div class="settings-modal-card reminder-editor-card form-editor-card"><div class="picker-title"><span class="picker-modal-icon">'+sicon('bell')+'</span><div><h3 id="reminderEditorTitle">'+(editing?'Hatırlatmayı düzenle':'Hatırlatma ekle')+'</h3><p>Ödeme tarihini ve bildirim zamanını belirle.</p></div></div><label>Hatırlatma adı</label><input id="reminderTitle" class="field" maxlength="70" placeholder="Örn. Elektrik faturası" value="'+esc(r.title||'')+'"><label>Ödeme tarihi</label><input id="reminderDate" type="date" class="field" value="'+esc(r.date||today)+'"><label>Tutar (isteğe bağlı)</label><input id="reminderAmount" inputmode="decimal" class="field" placeholder="0" value="'+(Number(r.amount)>0?esc(String(r.amount)):'')+'"><label>Kaç gün önce bildirilsin?</label><select id="reminderDays" class="field"><option value="0" '+(Number(r.daysBefore)===0?'selected':'')+'>Aynı gün</option><option value="1" '+(Number(r.daysBefore??1)===1?'selected':'')+'>1 gün önce</option><option value="3" '+(Number(r.daysBefore)===3?'selected':'')+'>3 gün önce</option><option value="7" '+(Number(r.daysBefore)===7?'selected':'')+'>7 gün önce</option></select><label>Bildirim saati</label><input id="reminderTime" type="time" class="field" value="'+esc(r.time||'09:00')+'"><label class="reminder-check"><input type="checkbox" id="reminderMonthly" '+(r.repeatMonthly?'checked':'')+'> Her ay tekrarla</label><label>Açıklama (isteğe bağlı)</label><input id="reminderNote" class="field" maxlength="120" placeholder="Not ekle" value="'+esc(r.note||'')+'"><div class="pin-actions"><button type="button" class="pin-cancel" id="reminderCancel">Vazgeç</button><button type="button" class="pin-primary" id="reminderSave">Kaydet</button></div></div></section></div>';
 document.getElementById('reminderEditor')?.remove();document.body.insertAdjacentHTML('beforeend',html);
 const modal=document.getElementById('reminderEditor');
 document.getElementById('reminderCancel').onclick=()=>modal.remove();
 document.getElementById('reminderSave').onclick=()=>{
  const title=document.getElementById('reminderTitle').value.trim(),date=document.getElementById('reminderDate').value,amountRaw=document.getElementById('reminderAmount').value.trim(),amount=amountRaw?Number(amountRaw.replace(',','.')):0;
  if(!title||!/^\d{4}-\d{2}-\d{2}$/.test(date)){showAlertCard('Hatırlatma adı ve geçerli tarih gir.','Bilgi eksik','error');return}
  if(amountRaw&&(!Number.isFinite(amount)||amount<0)){showAlertCard('Geçerli tutar gir.','Tutar geçersiz','error');return}
  const item={id:editing?r.id:'rem-'+Date.now()+'-'+Math.random().toString(36).slice(2,7),title,date,amount,daysBefore:Number(document.getElementById('reminderDays').value),time:document.getElementById('reminderTime').value||'09:00',repeatMonthly:document.getElementById('reminderMonthly').checked,note:document.getElementById('reminderNote').value.trim(),active:editing?r.active!==false:true};
  data.reminders=Array.isArray(data.reminders)?data.reminders:[];
  if(editing){const i=data.reminders.findIndex(x=>String(x.id)===String(r.id));if(i>=0)data.reminders[i]=item;else data.reminders.push(item)}else data.reminders.push(item);
  save();modal.remove();page='reminders';render(true);toast(editing?'Hatırlatma güncellendi.':'Hatırlatma eklendi.');
 };
 modal.onclick=e=>{if(e.target===modal)modal.remove()};
}

function cloudStatusInfo(s){const en=data.settings.language==='en';const map=en?{notConfigured:['Configuration required','warn'],signedOut:['Signed out','warn'],offline:['Offline','warn'],syncing:['Syncing…','warn'],synced:['Synced','ok'],queued:['Waiting','warn'],confirmation:['Email confirmation required','warn'],error:['Connection issue','err']}:{notConfigured:['Yapılandırma bekleniyor','warn'],signedOut:['Oturum kapalı','warn'],offline:['Çevrimdışı','warn'],syncing:['Eşitleniyor…','warn'],synced:['Eşitlendi','ok'],queued:['Beklemede','warn'],confirmation:['E-posta doğrulaması gerekli','warn'],error:['Bağlantı sorunu','err']};return map[s&&s.state]||[en?'Checking status':'Durum kontrol ediliyor','warn']}
function cloudSettings(){return '';}
function isNativeAndroidBridge(){return !!(window.AndroidBridge&&typeof AndroidBridge.isNativeAndroid==='function'&&AndroidBridge.isNativeAndroid())}
function isNativeBiometricAvailable(){
 if(!isNativeAndroidBridge()||typeof AndroidBridge.isBiometricAvailable!=='function')return false;
 try{return AndroidBridge.isBiometricAvailable()}catch(e){return false}
}
window.__dengeAndroidBiometricResult=function(success,message){
 const modal=document.getElementById('pinLockModal');
 if(!modal)return;
 if(success){
   appLocked=false;setPinGateVisible(false);modal.remove();
   if(window.__dengeMaybeShowCloudAuth)setTimeout(window.__dengeMaybeShowCloudAuth,120);
 }else if(message){
   const err=document.getElementById('unlockErr');if(err)err.textContent=message;
 }
};
function sendFinanceNotification(title,body,tag){
 if(!data.settings.notifications||data.settings.notificationCategories?.financial===false)return false;
 const start=String(data.settings.quietHoursStart||'').trim(),end=String(data.settings.quietHoursEnd||'').trim();
 if(data.settings.quietHoursEnabled!==false&&/^([01]\d|2[0-3]):[0-5]\d$/.test(start)&&/^([01]\d|2[0-3]):[0-5]\d$/.test(end)&&start!==end){
  const now=new Date(),minutes=now.getHours()*60+now.getMinutes(),from=Number(start.slice(0,2))*60+Number(start.slice(3)),to=Number(end.slice(0,2))*60+Number(end.slice(3));
  const quiet=from<to?(minutes>=from&&minutes<to):(minutes>=from||minutes<to);
  if(quiet)return false;
 }
 try{
  if(isNativeAndroidBridge()&&typeof AndroidBridge.showTaggedLocalNotification==='function'){AndroidBridge.showTaggedLocalNotification(String(tag||'denge-finance'),String(title||'Denge'),String(body||''));return true}
  if(isNativeAndroidBridge()&&typeof AndroidBridge.showLocalNotification==='function'){AndroidBridge.showLocalNotification(String(title||'Denge'),String(body||''));return true}
  if(typeof Notification!=='undefined'&&Notification.permission==='granted'){
   if('serviceWorker' in navigator)navigator.serviceWorker.ready.then(reg=>reg.showNotification(title,{body,tag:tag||'denge-finance'})).catch(()=>new Notification(title,{body,tag:tag||'denge-finance'}));
   else new Notification(title,{body,tag:tag||'denge-finance'});
   return true;
  }
 }catch(e){console.warn('Denge bildirimi gösterilemedi:',e)}
 return false;
}
function clearExpectedIncomeAlertState(id){
 try{
  const key='denge-expected-income-alerts-v1',sent=JSON.parse(localStorage.getItem(key)||'{}')||{};
  Object.keys(sent).forEach(item=>{if(item.startsWith(String(id)+'|'))delete sent[item]});
  localStorage.setItem(key,JSON.stringify(sent));
 }catch(_){}
}

function mergeNotificationHistory(primary,secondary){
 const map=new Map();
 [...(Array.isArray(secondary)?secondary:[]),...(Array.isArray(primary)?primary:[])].forEach(item=>{
  if(!item||!item.id)return;
  const old=map.get(String(item.id));
  if(!old){map.set(String(item.id),item);return}
  const newer=String(item.updatedAt||item.createdAt||'')>=String(old.updatedAt||old.createdAt||'')?item:old;
  map.set(String(item.id),Object.assign({},old,newer,{readAt:old.readAt||item.readAt||null}));
 });
 return [...map.values()].sort((a,b)=>String(b.createdAt||'').localeCompare(String(a.createdAt||''))).slice(0,250);
}
function recordAppNotification(key,type,title,body,deepLink){
 data.notifications=Array.isArray(data.notifications)?data.notifications:[];
 const id='notice-'+String(key),now=new Date().toISOString();
 const nextTitle=String(title||'Denge bildirimi').slice(0,100),nextBody=String(body||'').slice(0,320),nextLink=String(deepLink||'/').slice(0,160);
 const existing=data.notifications.find(item=>item&&String(item.id)===id);
 if(existing){
  const changed=existing.title!==nextTitle||existing.body!==nextBody||existing.deepLink!==nextLink||existing.type!==String(type||'info');
  if(!changed)return false;
  Object.assign(existing,{key:String(key),type:String(type||'info'),title:nextTitle,body:nextBody,deepLink:nextLink,updatedAt:now});
  // Keep the original read state: refreshing a reminder must not create a new unread alert.
  return true;
 }
 const notice={id,key:String(key),type:String(type||'info'),title:nextTitle,body:nextBody,deepLink:nextLink,createdAt:now,updatedAt:now,readAt:null};
 data.notifications.unshift(notice);
 data.notifications=data.notifications.slice(0,250);
 // Mirror each newly-created inbox event into Android's native notification center.
 try{
  if(isNativeAndroidBridge()&&typeof AndroidBridge.logNotificationEvent==='function'&&data.settings.notifications!==false){
   const nativeCategory=['update','release'].includes(String(type))?'app':String(type)==='sync'?'system':String(type)==='security'?'security':'financial';
   const routeMap={budget:'budget',payment:'transactions',income:'transactions',goal:'budget',reminder:'reminders',sync:'settings',security:'profile',update:'home',release:'home'};
   const route=String(deepLink||routeMap[String(type)]||'home');
   AndroidBridge.logNotificationEvent(id,nativeCategory,notice.title,notice.body,route);
  }
 }catch(error){console.warn('Android bildirim aktarımı başarısız:',error)}
 return true;
}
function unreadNotificationCount(){return (data.notifications||[]).filter(item=>item&&!item.readAt).length}
function persistNotificationHistory(){
 try{localStorage.setItem(KEY,JSON.stringify(data))}catch(e){console.warn('Bildirim geçmişi yerel kayda yazılamadı:',e)}
 try{if(window.DengeCloud&&typeof window.DengeCloud.localSave==='function')window.DengeCloud.localSave(data)}catch(e){console.warn('Bildirim geçmişi Cloud kuyruğuna eklenemedi:',e)}
}
function refreshSmartNotifications(options={}){
 if(!data||!data.settings)return;
 let changed=false;
 const today=localDateISO(),todayDate=new Date(today+'T00:00:00'),month=today.slice(0,7);
 const fmt=value=>new Intl.NumberFormat('tr-TR',{style:'currency',currency:data.settings.currency||'TRY'}).format(Number(value)||0);
 const spent={};
 (data.transactions||[]).forEach(tx=>{if(String(tx.date||'').slice(0,7)!==month||tx.type==='transfer'||tx.type==='debt')return;const amount=Number(tx.amount)||0;if(amount<0){const cat=String(tx.category||'Diğer');spent[cat]=(spent[cat]||0)+Math.abs(amount)}});
 Object.entries(data.budgets||{}).forEach(([category,rawLimit])=>{
  const limit=Number(rawLimit)||0;if(limit<=0)return;const amount=Number(spent[category]||0),pct=amount/limit*100;
  if(pct>=100&&data.settings.budgetAlert100!==false)changed=recordAppNotification('budget|'+month+'|'+category+'|100','budget','Bütçe aşıldı: '+category,fmt(amount)+' / '+fmt(limit)+' harcandı. Kategori harcamalarını gözden geçir.','budget')||changed;
  else if(pct>=80&&data.settings.budgetAlert80!==false)changed=recordAppNotification('budget|'+month+'|'+category+'|80','budget','Bütçe limitine yaklaşıyor: '+category,fmt(amount)+' / '+fmt(limit)+' harcandı.','budget')||changed;
 });
 if(data.settings.expectedPaymentReminders!==false)(data.expectedIncomes||[]).filter(item=>item&&item.status==='pending').forEach(item=>{
  const date=String(item.date||'').slice(0,10);if(!/^\d{4}-\d{2}-\d{2}$/.test(date))return;
  const days=Math.round((new Date(date+'T00:00:00')-todayDate)/86400000),phase=days<0?'overdue':days===0?'today':days===1?'tomorrow':'';
  if(!phase)return;const expense=item.kind==='expense';
  const title=expense?(phase==='overdue'?'Beklenen gider gecikti':phase==='today'?'Beklenen gider bugün':'Beklenen gider yarın'):(phase==='overdue'?'Beklenen gelir gecikti':phase==='today'?'Beklenen gelir bugün':'Beklenen gelir yarın');
  changed=recordAppNotification('expected|'+item.id+'|'+date,expense?'payment':'income',title,(item.name||(expense?'Beklenen gider':'Beklenen gelir'))+' · '+fmt(item.amount)+' · '+(item.account||'Hesap bilgisini kontrol et.'),'transactions')||changed;
 });
 if(data.settings.debtDueReminders!==false)(data.debts||[]).filter(item=>item&&item.status!=='closed'&&item.dueDate&&debtOutstanding(item)>0.009).forEach(item=>{
  const date=String(item.dueDate).slice(0,10);if(!/^\d{4}-\d{2}-\d{2}$/.test(date))return;
  const days=Math.round((new Date(date+'T00:00:00')-todayDate)/86400000),lead=Math.max(0,Number(item.reminderDays??data.settings.debtReminderDays??3));if(days>lead)return;
  const phase=days<0?'overdue':'due';
  changed=recordAppNotification('debt|'+item.id+'|'+date+'|'+phase,'payment',phase==='overdue'?'Borç / alacak vadesi geçti':'Borç / alacak vadesi yaklaşıyor',(item.person||'Kişi')+' · '+fmt(debtOutstanding(item))+' · '+(phase==='overdue'?'Vade tarihi geçti.':days===0?'Vade bugün.':'Vade '+days+' gün sonra.'),'debtOverview')||changed;
 });
 (data.reminders||[]).filter(item=>item&&item.active!==false&&item.source!=='debt').forEach(item=>{
  const date=String(item.date||'').slice(0,10);if(!/^\d{4}-\d{2}-\d{2}$/.test(date))return;
  const days=Math.round((new Date(date+'T00:00:00')-todayDate)/86400000),lead=Math.max(0,Number(item.daysBefore)||0);if(days>lead)return;
  const phase=days<0?'overdue':'due';
  changed=recordAppNotification('reminder|'+item.id+'|'+date+'|'+phase,'reminder',phase==='overdue'?'Hatırlatma tarihi geçti':'Hatırlatma zamanı yaklaşıyor',(item.title||'Hatırlatma')+' · '+(item.amount>0?fmt(item.amount)+' · ':'')+(phase==='overdue'?'Tarihi kontrol et.':days===0?'Bugün.':days+' gün sonra.'),'reminders')||changed;
 });
 (data.recurring||[]).filter(item=>item&&item.active!==false&&item.type!=='income').forEach(item=>{
  const due=recurringDateForMonth(todayDate.getFullYear(),todayDate.getMonth(),normalizeRecurringDay(item.dayOfMonth,1)),dueIso=localDateISO(due),days=Math.round((due-todayDate)/86400000),lead=Math.max(0,Number(data.settings.recurringReminderDays??1));
  if(days<0||days>lead)return;
  changed=recordAppNotification('recurring|'+item.id+'|'+dueIso.slice(0,7),'payment','Düzenli ödeme yaklaşıyor: '+(item.name||'Ödeme'),fmt(item.amount)+' · '+(days===0?'Bugün ödeme günü.':'Ödeme '+days+' gün sonra.'),'recurring')||changed;
 });
 if(data.settings.goalContributionReminders!==false)(data.goals||[]).filter(item=>item&&Number(item.autoContributionAmount)>0).forEach(item=>{
  const day=Math.min(28,Math.max(1,Number(item.autoContributionDay)||1));if(todayDate.getDate()!==day)return;
  const goalTitle='Finansal hedef katkı günü',goalBody=(item.name||'Finansal hedef')+' için planlanan aylık katkı: '+fmt(item.autoContributionAmount)+'.';const goalAdded=recordAppNotification('goal|'+item.id+'|'+today,'goal',goalTitle,goalBody,'budget');changed=goalAdded||changed;
 });
 if(changed&&options.persist!==false)persistNotificationHistory();
}

let releaseInboxSyncInFlight=false,releaseInboxLastSync=0;
async function syncReleaseNotifications(){
 if(releaseInboxSyncInFlight||Date.now()-releaseInboxLastSync<300000||!window.DengeCloud||typeof window.DengeCloud.getAccessToken!=='function')return;
 const token=window.DengeCloud.getAccessToken();if(!token)return;
 releaseInboxSyncInFlight=true;releaseInboxLastSync=Date.now();
 try{
  const response=await fetch('/api/notifications/inbox',{headers:{Authorization:'Bearer '+token},cache:'no-store'});
  if(!response.ok)return;
  const payload=await response.json(),items=Array.isArray(payload.items)?payload.items:[];
  let changed=false;
  items.forEach(item=>{
   if(!item||!item.release_id)return;
   const type=/\b(v?\d+\.\d+)/i.test(String(item.title||''))?'release':'update';
   changed=recordAppNotification('release|'+item.release_id,type,item.title||'Denge güncellendi',item.body||'Denge için yeni bir güncelleme yayınlandı.',item.deep_link||'/')||changed;
  });
  if(changed){persistNotificationHistory();if(page==='notificationCenter')render(true)}
 }catch(error){console.warn('Denge duyuru geçmişi alınamadı:',error&&error.message?error.message:'unknown')}
 finally{releaseInboxSyncInFlight=false}
}
function notificationCenter(){
 const items=(data.notifications||[]).filter(item=>item&&!item.readAt&&(notificationFilter==='all'||(notificationFilter==='unread'&&!item.readAt)||(notificationFilter==='finance'&&['budget','payment','income','goal','reminder','sync','security'].includes(item.type))||(notificationFilter==='updates'&&['update','release'].includes(item.type)))).sort((a,b)=>String(b.createdAt||'').localeCompare(String(a.createdAt||'')));
 const unread=unreadNotificationCount(),total=items.length;
 const icons={budget:'chart',payment:'calendar',income:'income',goal:'target',reminder:'bell',sync:'cloud',security:'shield',update:'sparkles',release:'download',info:'bell'};
 const rows=items.map(item=>{
  const stamp=item.createdAt?new Date(item.createdAt).toLocaleString('tr-TR',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'}):'';
  return '<button type="button" class="notification-row '+(item.readAt?'is-read':'is-unread')+'" data-notification-read="'+esc(item.id)+'"><span class="notification-row-icon '+esc(item.type)+'">'+sicon(icons[item.type]||'bell')+'</span><span class="notification-row-copy"><b>'+esc(item.title)+'</b><span>'+esc(item.body)+'</span><small>'+esc(stamp)+'</small></span>'+(item.readAt?'':'<i class="notification-unread-dot" aria-label="Okunmadı"></i>')+'</button>';
 }).join('');
 return header('Bildirimler',notificationCenterOrigin.page||'home')
 +'<div class="notification-page-actions"><button type="button" class="secondary" data-open-notification-history>'+sicon('historyBell')+' Bildirim geçmişi</button><button type="button" class="secondary" data-nav="notificationPreferences">'+sicon('settings')+' Ayarlar</button></div>'
 +'<section class="notification-summary"><div><small>Toplam bildirim</small><b>'+total+'</b></div><div><small>Okunmamış</small><b>'+unread+'</b></div><button type="button" id="markAllNotificationsRead" '+(unread?'':'disabled')+'>Tümünü okundu işaretle</button></section>'
 +'<div class="notification-filters"><button type="button" data-notification-filter="all" class="'+(notificationFilter==='all'?'active':'')+'">Tümü</button><button type="button" data-notification-filter="unread" class="'+(notificationFilter==='unread'?'active':'')+'">Okunmamış</button><button type="button" data-notification-filter="finance" class="'+(notificationFilter==='finance'?'active':'')+'">Finans</button><button type="button" data-notification-filter="updates" class="'+(notificationFilter==='updates'?'active':'')+'">Güncellemeler</button></div>'
 +'<section class="notification-list">'+(rows||'<div class="notification-empty"><span>'+sicon('bell')+'</span><b>Henüz bildirim yok</b><small>Ödeme, bütçe, hedef ve güncelleme bildirimlerin burada görünecek.</small></div>')+'</section>';
}

function notificationHistory(){
 const items=(data.notifications||[]).filter(item=>item&&item.readAt).sort((a,b)=>String(b.createdAt||'').localeCompare(String(a.createdAt||'')));
 const icons={budget:'chart',payment:'calendar',income:'income',goal:'target',reminder:'bell',sync:'cloud',security:'shield',update:'sparkles',release:'download',info:'bell'};
 const rows=items.map(item=>{const stamp=item.createdAt?new Date(item.createdAt).toLocaleString('tr-TR',{day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'}):'';return '<div class="notification-row is-read"><span class="notification-row-icon '+esc(item.type)+'">'+sicon(icons[item.type]||'bell')+'</span><span class="notification-row-copy"><b>'+esc(item.title||'Denge bildirimi')+'</b><span>'+esc(item.body||'')+'</span><small>'+esc(stamp)+'</small></span><span class="notification-history-read">Okundu</span></div>'}).join('');
 return header('Bildirim Geçmişi','notificationCenter').replace('data-nav="notificationCenter"','data-notification-history-back')
 +'<div class="notification-page-actions"><span class="notification-history-count">'+items.length+' kayıtlı bildirim</span><button type="button" class="secondary danger" id="clearNotificationHistory" '+(items.length?'':'disabled')+'>'+sicon('trash')+' Geçmişi temizle</button></div>'
 +'<section class="notification-list">'+(rows||'<div class="notification-empty"><span>'+sicon('historyBell')+'</span><b>Geçmiş boş</b><small>Okundu olarak işaretlediğin bildirimler burada saklanır.</small></div>')+'</section>';
}

function notificationPreferences(){
 const categories=[
  ['financial','Finansal bildirimler','Borç, ödeme, bütçe ve hedef hatırlatmaları','wallet'],
  ['app','Uygulama bildirimleri','Yeni özellikler ve sürüm duyuruları','sparkles'],
  ['system','Sistem bildirimleri','Bulut eşitleme ve yedekleme durumları','cloud'],
  ['security','Güvenlik bildirimleri','Yeni cihaz ve hesap güvenliği uyarıları','shield']
 ];
 const rows=categories.map(([key,title,description,icon])=>'<button type="button" class="setting notification-preference-row" data-notification-category="'+key+'"><span class="setleft"><span class="seticon">'+sicon(icon)+'</span><span><b>'+title+'</b><small class="setting-sub">'+description+'</small></span></span><span class="switch '+(data.settings.notificationCategories[key]!==false?'on':'')+'"><i></i></span></button>').join('');
 const start=esc(data.settings.quietHoursStart||'22:00'),end=esc(data.settings.quietHoursEnd||'08:00');
 return header('Bildirim Ayarları','settings').replace('data-nav="settings"','data-notification-preferences-back')
 +'<p class="notification-preferences-intro">Hangi bildirimleri alacağını ve sessiz saatlerini buradan yönet.</p>'
 +'<div class="settings-section-label">Günlük finans rutini</div><div class="setting-group daily-routine-settings">'
 +'<div class="daily-routine-row" style="padding:10px 14px;border-bottom:1px solid var(--line)"><button type="button" class="setting" id="dailyRoutineMorningEnabled" style="min-height:42px;padding:2px 0;background:transparent;border:0"><span class="setleft"><span class="seticon">'+sicon('sun')+'</span><span><b>Sabah · Gelir ve gider</b><small class="setting-sub">Günlük işlemlerini kaydet</small></span></span><span class="switch '+(data.settings.dailyRoutineMorningEnabled!==false?'on':'')+'"><i></i></span></button><div style="display:flex;align-items:center;gap:8px;padding:7px 0 0 48px"><label style="display:flex;align-items:center;gap:7px;font-size:12px;color:var(--muted);font-weight:600">Saat<input type="time" class="field" id="dailyRoutineMorningTime" value="'+esc(data.settings.dailyRoutineMorningTime||'09:00')+'" style="width:112px;min-height:36px;padding:5px 10px;font-size:13px"></label><button type="button" class="daily-routine-test" id="testMorningRoutine" style="margin-left:auto;padding:8px 13px;border:1px solid var(--line);border-radius:999px;background:var(--surface-2);color:var(--text);font-size:12px;font-weight:650;white-space:nowrap">Test et</button></div></div>'
 +'<div class="daily-routine-row" style="padding:10px 14px"><button type="button" class="setting" id="dailyRoutineEveningEnabled" style="min-height:42px;padding:2px 0;background:transparent;border:0"><span class="setleft"><span class="seticon">'+sicon('moon')+'</span><span><b>Akşam · Rapor ve analiz</b><small class="setting-sub">Günün finansal durumunu incele</small></span></span><span class="switch '+(data.settings.dailyRoutineEveningEnabled!==false?'on':'')+'"><i></i></span></button><div style="display:flex;align-items:center;gap:8px;padding:7px 0 0 48px"><label style="display:flex;align-items:center;gap:7px;font-size:12px;color:var(--muted);font-weight:600">Saat<input type="time" class="field" id="dailyRoutineEveningTime" value="'+esc(data.settings.dailyRoutineEveningTime||'21:00')+'" style="width:112px;min-height:36px;padding:5px 10px;font-size:13px"></label><button type="button" class="daily-routine-test" id="testEveningRoutine" style="margin-left:auto;padding:8px 13px;border:1px solid var(--line);border-radius:999px;background:var(--surface-2);color:var(--text);font-size:12px;font-weight:650;white-space:nowrap">Test et</button></div></div>'
 +'<p class="settings-note" style="margin:0 14px 10px;font-size:10px;line-height:1.4">Test bildirimi planı değiştirmez. Hatırlatmalar uygulama kapalıyken de Android tarafından planlanır.</p></div>'
 +'<div class="settings-section-label">Genel bildirim izni</div><div class="setting-group">' + '<button class="setting" id="notify"><span class="setleft"><span class="seticon">'+sicon('bell')+'</span><span><b>Bildirimler</b><small class="setting-sub" id="notificationStatus">'+notificationStatusLabel()+'</small></span></span><span class="switch '+(data.settings.notifications&&notificationPermissionGranted()?'on':'')+'"><i></i></span></button>'+'</div>'
 +(isNativeAndroidBridge()?'<div class="settings-section-label">Android bildirim paneli</div><div class="setting-group"><button type="button" class="setting" id="quickActionNotification"><span class="setleft"><span class="seticon">'+sicon('zap')+'</span><span><b>Hızlı işlem kartı</b><small class="setting-sub">Bildirim panelinde Gelir ve Gider kısayollarını göster</small></span></span><span class="switch '+(data.settings.quickActionNotification!==false?'on':'')+'"><i></i></span></button></div>':'')
 +'<div class="settings-section-label">Hatırlatma ve uyarı tercihleri</div>'
 +'<div class="setting-group budget-notifications-group"><button type="button" class="budget-notifications-toggle" id="budgetNotificationsToggle" aria-expanded="false" aria-controls="budgetNotificationsPanel"><b>Bütçe ve ödeme uyarıları</b><svg class="budget-notifications-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></button><div class="budget-notifications-panel" id="budgetNotificationsPanel" hidden>'
 +'<button class="setting" id="budgetAlert80"><span class="setleft"><span class="seticon">'+sicon('chart')+'</span><span class="budget-setting-copy"><b>%80 uyarısı</b><small class="setting-sub">Bütçe limitine yaklaşınca</small></span></span><span class="switch '+(data.settings.budgetAlert80!==false?'on':'')+'"><i></i></span></button>'
 +'<button class="setting" id="budgetAlert100"><span class="setleft"><span class="seticon">'+sicon('alert')+'</span><span class="budget-setting-copy"><b>%100 bütçe aşımı</b><small class="setting-sub">Kategori bütçesi aşıldığında</small></span></span><span class="switch '+(data.settings.budgetAlert100!==false?'on':'')+'"><i></i></span></button>'
 +'<button class="setting" id="recurringReminders"><span class="setleft"><span class="seticon">'+sicon('calendar')+'</span><span class="budget-setting-copy"><b>Tekrarlayan ödeme hatırlatmaları</b><small class="setting-sub">Ödeme gününden önce bildirim</small></span></span><span class="switch '+(data.settings.recurringReminders!==false?'on':'')+'"><i></i></span></button>'
 +'<button type="button" class="setting" id="expectedPaymentReminders"><span class="setleft"><span class="seticon">'+sicon('calendar')+'</span><span class="budget-setting-copy"><b>Beklenen gelir / gider hatırlatmaları</b><small class="setting-sub">Beklenen tarihten önce ve vade gününde</small></span></span><span class="switch '+(data.settings.expectedPaymentReminders!==false?'on':'')+'"><i></i></span></button>'
 +'<button type="button" class="setting" id="goalContributionReminders"><span class="setleft"><span class="seticon">'+sicon('target')+'</span><span class="budget-setting-copy"><b>Finansal hedef katkı hatırlatmaları</b><small class="setting-sub">Planlanan aylık katkı gününde</small></span></span><span class="switch '+(data.settings.goalContributionReminders!==false?'on':'')+'"><i></i></span></button>'
 +'<button type="button" class="setting" id="syncErrorReminders"><span class="setleft"><span class="seticon">'+sicon('cloud')+'</span><span class="budget-setting-copy"><b>Cloud eşitleme hata uyarıları</b><small class="setting-sub">Önemli eşitleme hatalarında</small></span></span><span class="switch '+(data.settings.syncErrorReminders!==false?'on':'')+'"><i></i></span></button>'
 +'<div class="reminder-preferences"><label for="recurringReminderDays">Ödeme öncesi (tekrarlayan işlemler)</label><select id="recurringReminderDays" class="field"><option value="0" '+(Number(data.settings.recurringReminderDays)===0?'selected':'')+'>Ödeme günü</option><option value="1" '+(Number(data.settings.recurringReminderDays??1)===1?'selected':'')+'>1 gün önce</option><option value="3" '+(Number(data.settings.recurringReminderDays)===3?'selected':'')+'>3 gün önce</option><option value="7" '+(Number(data.settings.recurringReminderDays)===7?'selected':'')+'>7 gün önce</option></select><label for="recurringReminderTime">Tekrarlayan ödeme bildirimi saati</label><input id="recurringReminderTime" type="time" class="field" value="'+esc(data.settings.recurringReminderTime||'09:00')+'"><button type="button" class="setting" id="debtDueReminders"><span class="setleft"><span class="seticon">'+sicon('debt')+'</span><span><b>Borç / alacak vade uyarıları</b><small class="setting-sub">Kişi bazlı vade tarihinden önce</small></span></span><span class="switch '+(data.settings.debtDueReminders!==false?'on':'')+'"><i></i></span></button><label for="debtReminderDays">Vade öncesi hatırlatma</label><select id="debtReminderDays" class="field"><option value="0" '+(Number(data.settings.debtReminderDays??3)===0?'selected':'')+'>Vade günü</option><option value="1" '+(Number(data.settings.debtReminderDays??3)===1?'selected':'')+'>1 gün önce</option><option value="3" '+(Number(data.settings.debtReminderDays??3)===3?'selected':'')+'>3 gün önce</option><option value="7" '+(Number(data.settings.debtReminderDays??3)===7?'selected':'')+'>7 gün önce</option></select><button type="button" class="setting" id="noSpendReminder"><span class="setleft"><span class="seticon">'+sicon('bell')+'</span><span><b>Günlük nazik harcama hatırlatması</b><small class="setting-sub">O gün gider kaydı yoksa</small></span></span><span class="switch '+(data.settings.noSpendReminder?'on':'')+'"><i></i></span></button><label for="noSpendReminderTime">Nazik hatırlatma saati</label><input id="noSpendReminderTime" type="time" class="field" value="'+esc(data.settings.noSpendReminderTime||'20:00')+'">'
 +(isNativeAndroidBridge()&&data.settings.notifications&&typeof AndroidBridge.canScheduleExactAlarms==='function'&&!AndroidBridge.canScheduleExactAlarms()?'<button type="button" class="setting" id="exactAlarmPermission"><span class="setleft"><span class="seticon">'+sicon('alarm-clock')+'</span><span><b>Zamanında bildirim izni</b><small class="setting-sub">Android özel erişim ayarından açılır. İzin verilmezse WorkManager gecikmeli bildirim sağlar.</small></span></span><span class="setright">Aç ›</span></button>':'')
 +'</div></div></div>'

 +'<div class="settings-section-label">Bildirim kategorileri</div><div class="setting-group">'+rows+'</div>'
 +'<div class="settings-section-label">Sessiz saatler</div><div class="setting-group notification-quiet-card">'
 +'<button type="button" class="setting" id="notificationQuietEnabled"><span class="setleft"><span class="seticon">'+sicon('moon')+'</span><span><b>Sessiz saatleri etkinleştir</b><small class="setting-sub">Bu aralıkta yeni finansal bildirim gösterilmez.</small></span></span><span class="switch '+(data.settings.quietHoursEnabled!==false?'on':'')+'"><i></i></span></button>'
 +'<div class="notification-quiet-times"><label>Başlangıç<input type="time" class="field" id="notificationQuietStart" value="'+start+'"></label><label>Bitiş<input type="time" class="field" id="notificationQuietEnd" value="'+end+'"></label></div>'
 +'<p class="settings-note">Sessiz saatlerde bildirim geçmişi korunur. Süre sona erdiğinde bildirim gönderimi yeniden başlar.</p></div>'
 +'<button type="button" class="secondary notification-open-inbox" data-nav="notificationHistory">'+sicon('historyBell')+' Bildirim geçmişini görüntüle</button>';
}

function checkExpectedIncomeAlerts(){
 if(!data||!data.settings||data.settings.expectedPaymentReminders===false||!data.settings.notifications||!notificationPermissionGranted())return;
 const today=localDateISO(),todayDate=new Date(today+'T00:00:00');
 let sent={};try{sent=JSON.parse(localStorage.getItem('denge-expected-income-alerts-v1')||'{}')||{}}catch(_){}
 let changed=false;
 (data.expectedIncomes||[]).filter(x=>x&&x.status==='pending').forEach(record=>{
  const date=String(record.date||'').slice(0,10);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date))return;
  const due=new Date(date+'T00:00:00'),days=Math.round((due-todayDate)/86400000);
  const state=days<0?'overdue':days===0?'today':days===1?'tomorrow':'';
  if(!state)return;
  const key=String(record.id)+'|'+date+'|'+state;if(sent[key])return;
  const amount=new Intl.NumberFormat('tr-TR',{style:'currency',currency:data.settings.currency||'TRY'}).format(Number(record.amount)||0);
  const expense=record.kind==='expense';
  const title=expense?(state==='overdue'?'Beklenen gider gecikti':state==='today'?'Beklenen gider bugün':'Beklenen gider yarın'):(state==='overdue'?'Beklenen gelir gecikti':state==='today'?'Beklenen gelir bugün':'Beklenen gelir yarın');
  const body=(record.name||(expense?'Beklenen gider':'Beklenen gelir'))+' · '+amount+' · '+(state==='overdue'?'Tarihi kontrol et.':(record.account||'Hesabını kontrol et.'));
  if(sendFinanceNotification(title,body,(expense?'expected-expense-':'expected-income-')+encodeURIComponent(key))){sent[key]=true;changed=true}
 });
 if(changed){try{localStorage.setItem('denge-expected-income-alerts-v1',JSON.stringify(sent))}catch(_){}}
}
function syncNativeFinanceSchedule(){
 if(!isNativeAndroidBridge()||typeof AndroidBridge.syncFinanceReminderSchedule!=='function')return;
 const enabled=!!(data.settings.notifications&&notificationPermissionGranted());
 const dateNow=new Date(),budgetMonthKey=dateNow.getFullYear()+'-'+String(dateNow.getMonth()+1).padStart(2,'0'),spentByCategory={},fmtMoney=value=>new Intl.NumberFormat('tr-TR',{style:'currency',currency:data.settings.currency||'TRY'}).format(Number(value)||0);
 (data.transactions||[]).forEach(t=>{if(String(t.date||'').slice(0,7)!==budgetMonthKey||t.type==='transfer'||t.type==='debt')return;const amount=Number(t.amount)||0;if(amount<0){const category=String(t.category||'Diğer');spentByCategory[category]=(spentByCategory[category]||0)+Math.abs(amount)}});
 const payload={
  enabled,
  dailyRoutineMorningEnabled:data.settings.dailyRoutineMorningEnabled!==false,
  dailyRoutineMorningTime:data.settings.dailyRoutineMorningTime||'09:00',
  dailyRoutineEveningEnabled:data.settings.dailyRoutineEveningEnabled!==false,
  dailyRoutineEveningTime:data.settings.dailyRoutineEveningTime||'21:00',
  expectedPaymentReminders:data.settings.expectedPaymentReminders!==false,
  goalContributionReminders:data.settings.goalContributionReminders!==false,
  quietHoursEnabled:data.settings.quietHoursEnabled!==false,
  quietHoursStart:data.settings.quietHoursStart||'22:00',
  quietHoursEnd:data.settings.quietHoursEnd||'08:00',
  notificationCategories:data.settings.notificationCategories||{},
  expectedIncomes:(data.expectedIncomes||[]).filter(r=>r&&r.status==='pending').map(r=>({id:String(r.id),name:String(r.name||'Beklenen işlem'),date:String(r.date||''),kind:String(r.kind||'income'),amount:Number(r.amount)||0,amountLabel:fmtMoney(r.amount),account:String(r.account||'')})),
  goals:(data.goals||[]).filter(g=>g&&Number(g.autoContributionAmount)>0).map(g=>({id:String(g.id),name:String(g.name||'Finansal hedef'),autoContributionAmount:Number(g.autoContributionAmount)||0,amountLabel:fmtMoney(g.autoContributionAmount),autoContributionDay:Math.min(28,Math.max(1,Number(g.autoContributionDay)||1))})),
  recurringReminders:data.settings.recurringReminders!==false,
  recurringReminderDays:Number(data.settings.recurringReminderDays??1),
  recurringReminderTime:data.settings.recurringReminderTime||'09:00',
  debtDueReminders:data.settings.debtDueReminders!==false,
  debtReminderDays:Number(data.settings.debtReminderDays??3),
  noSpendReminder:!!data.settings.noSpendReminder,
  noSpendReminderTime:data.settings.noSpendReminderTime||'20:00',
  budgetMonth:budgetMonthKey,
  budgetAlert80:data.settings.budgetAlert80!==false,
  budgetAlert100:data.settings.budgetAlert100!==false,
  budgets:Object.entries(data.budgets||{}).map(([category,limit])=>({category,limit:Number(limit)||0,spent:Number(spentByCategory[category]||0),spentLabel:fmtMoney(spentByCategory[category]||0),limitLabel:fmtMoney(limit)})),
  reminders:(data.reminders||[]).filter(r=>r&&r.active!==false&&r.source!=='debt').map(r=>({id:String(r.id),title:String(r.title||'Ödeme hatırlatması'),date:String(r.date||''),amount:Number(r.amount)||0,amountLabel:Number(r.amount)>0?fmtMoney(r.amount):'',daysBefore:Number(r.daysBefore)||0,time:String(r.time||'09:00'),repeatMonthly:!!r.repeatMonthly,note:String(r.note||'')})),
  recurring:(data.recurring||[]).filter(r=>r&&r.active!==false).map(r=>({id:String(r.id),title:String(r.name||'Tekrarlayan ödeme'),amount:Number(r.amount)||0,amountLabel:fmtMoney(r.amount),type:String(r.type||'expense'),dayOfMonth:normalizeRecurringDay(r.dayOfMonth,1),statementDay:optionalRecurringDayValue(r.statementDay),paymentDueDay:optionalRecurringDayValue(r.paymentDueDay)})),
  debts:(data.debts||[]).filter(d=>d&&d.status!=='closed'&&d.dueDate&&debtOutstanding(d)>0).map(d=>({id:String(d.id),person:String(d.person||'Kişi'),direction:debtDirectionOf(d),remaining:Number(debtOutstanding(d))||0,remainingLabel:fmtMoney(debtOutstanding(d)),dueDate:String(d.dueDate).slice(0,10),reminderDays:Math.max(0,Number(d.reminderDays??data.settings.debtReminderDays??3)),closed:false})),
  spentToday:(data.transactions||[]).some(t=>String(t.date||'').slice(0,10)===localDateISO()&&t.type==='expense'&&Number(t.amount||0)<0),
  spentDates:Array.from(new Set((data.transactions||[]).filter(t=>t&&t.type==='expense'&&Number(t.amount||0)<0).map(t=>String(t.date||'').slice(0,10)).filter(d=>/^\d{4}-\d{2}-\d{2}$/.test(d)))).slice(-730)
 };
 try{AndroidBridge.syncFinanceReminderSchedule(JSON.stringify(payload))}catch(e){console.warn('Android hatırlatma takvimi aktarılamadı:',e)}
}
function checkBudgetThresholdAlerts(){
 if(!data.settings.notifications||!notificationPermissionGranted())return;
 // Native APK uses its persistent scheduler; debt reminders are included in its payload.
 if(isNativeAndroidBridge()&&typeof AndroidBridge.syncFinanceReminderSchedule==='function')return;
 const now=new Date(),today=localDateISO(),month=today.slice(0,7),spent={},format=value=>new Intl.NumberFormat('tr-TR',{style:'currency',currency:data.settings.currency||'TRY'}).format(Number(value)||0);
 (data.transactions||[]).forEach(t=>{
  if(String(t.date||'').slice(0,7)!==month||t.type==='transfer'||t.type==='debt')return;
  const amount=Number(t.amount)||0;if(amount<0){const category=String(t.category||'Diğer');spent[category]=(spent[category]||0)+Math.abs(amount)}
 });
 let budgetSent={};try{budgetSent=JSON.parse(localStorage.getItem('denge-budget-alert-state-v1')||'{}')||{}}catch(_){}
 let budgetChanged=false;
 Object.entries(data.budgets||{}).forEach(([category,limitValue])=>{
  const limit=Number(limitValue)||0;if(limit<=0)return;
  const pct=(spent[category]||0)/limit*100,keyBase=month+'|'+category+'|';
  if(pct>=100&&data.settings.budgetAlert100!==false){
   if(data.settings.budgetAlert80!==false)budgetSent[keyBase+'80']=true;
   if(!budgetSent[keyBase+'100']){
    const sent=sendFinanceNotification('Bütçe aşıldı: '+category,format(spent[category]||0)+' / '+format(limit)+' harcandı.','budget-'+month+'-'+category+'-100');
    if(sent)budgetSent[keyBase+'100']=true;budgetChanged=budgetChanged||sent;
   }
  }else if(pct>=80&&data.settings.budgetAlert80!==false&&!budgetSent[keyBase+'80']){
   const sent=sendFinanceNotification('Bütçe limitine yaklaşıyor: '+category,format(spent[category]||0)+' / '+format(limit)+' harcandı.','budget-'+month+'-'+category+'-80');
   if(sent)budgetSent[keyBase+'80']=true;budgetChanged=budgetChanged||sent;
  }
 });
 if(budgetChanged){try{localStorage.setItem('denge-budget-alert-state-v1',JSON.stringify(budgetSent))}catch(_){}}
 if(data.settings.debtDueReminders!==false){
  let dueSent={};try{dueSent=JSON.parse(localStorage.getItem('denge-debt-due-alert-state-v1')||'{}')||{}}catch(_){}
  let dueChanged=false;const todayDate=new Date(today+'T00:00:00');
  (data.debts||[]).filter(d=>d&&d.status!=='closed'&&d.dueDate&&debtOutstanding(d)>0).forEach(debt=>{
   const dueDate=new Date(String(debt.dueDate).slice(0,10)+'T00:00:00');if(Number.isNaN(dueDate.getTime()))return;
   const daysUntil=Math.round((dueDate-todayDate)/86400000),lead=Math.max(0,Number(debt.reminderDays??data.settings.debtReminderDays??3));
   if(daysUntil>lead)return;
   const phase=daysUntil<0?'overdue':'due',key=String(debt.id)+'|'+String(debt.dueDate)+'|'+phase;
   if(dueSent[key])return;
   const title=phase==='overdue'?'Borç / alacak vadesi geçti':'Borç / alacak vadesi yaklaşıyor';
   const body=(debt.person||'Kişi')+' · '+(debtDirectionOf(debt)==='payable'?'Ödenecek ':'Tahsil edilecek ')+format(debtOutstanding(debt))+(phase==='overdue'?' · Vade '+Math.abs(daysUntil)+' gün geçti':' · Vade '+(daysUntil===0?'bugün':daysUntil+' gün sonra'));
   const sent=sendFinanceNotification(title,body,'debt-due-'+debt.id+'-'+phase);
   if(sent){dueSent[key]=true;dueChanged=true}  });
  if(dueChanged){try{localStorage.setItem('denge-debt-due-alert-state-v1',JSON.stringify(dueSent))}catch(_){}}
 }
 if(data.settings.noSpendReminder){
  const raw=String(data.settings.noSpendReminderTime||'20:00'),parts=/^(\d{2}):(\d{2})$/.exec(raw);
  const reached=parts&& (now.getHours()*60+now.getMinutes()>=Number(parts[1])*60+Number(parts[2]));
  const spentToday=(data.transactions||[]).some(t=>String(t.date||'').slice(0,10)===today&&t.type==='expense'&&Number(t.amount||0)<0);
  if(reached&&!spentToday){
   let last='';try{last=localStorage.getItem('denge-soft-nospend-v1')||''}catch(_){}
   if(last!==today){
    const sent=sendFinanceNotification('Bugün harcama kaydı yok','Bugün için gider kaydı görünmüyor. Bu yalnızca nazik bir hatırlatmadır.','no-spend-'+today);
    if(sent){try{localStorage.setItem('denge-soft-nospend-v1',today)}catch(_){}}
   }
  }
 }
}
function notificationPermissionGranted(){
 if(isNativeAndroidBridge()&&typeof AndroidBridge.hasNotificationPermission==='function'){try{return AndroidBridge.hasNotificationPermission()}catch(e){return false}}
 return typeof Notification!=='undefined'&&Notification.permission==='granted';
}
function notificationStatusLabel(){
 if(isNativeAndroidBridge()){
   if(!notificationPermissionGranted())return 'Android cihaz bildirim izni gerekli';
   return data.settings.notifications?'Android bildirimi etkin':'İzin verildi, kapalı';
 }
 if(typeof Notification==='undefined')return 'Bu uygulama ortamında desteklenmiyor';
 if(Notification.permission==='granted')return data.settings.notifications?'İzin verildi':'İzin var, kapalı';
 if(Notification.permission==='denied')return 'Tarayıcı ayarlarından izin ver';
 return 'Açmak için cihaz izni gerekir';
}
window.__dengeAndroidExactAlarmPermissionResult=function(granted){
 if(granted){render();toast('Tam zamanlı bildirim izni etkin.')}
 else{render();toast('Zamanında bildirimler için WorkManager kullanılmaya devam edecek.')}
};
window.__dengeAndroidNotificationPermissionResult=function(granted){
 if(granted){
   data.settings.notifications=true;save();render();toast('Android bildirim izni etkinleştirildi.');
   try{if(window.AndroidBridge&&AndroidBridge.showLocalNotification)AndroidBridge.showLocalNotification('Denge bildirimleri etkin','Bildirim izni başarıyla açıldı.')}
   catch(e){console.warn('Denge test bildirimi gösterilemedi:',e)}
 }else{
   data.settings.notifications=false;save();render();
   showAlertCard('Android bildirim izni verilmedi. Telefon Ayarları > Uygulamalar > Denge > Bildirimler bölümünden izni açabilirsin.','Bildirim izni gerekli','error');
 }
};
async function setNotificationsEnabled(enabled){
 if(!enabled){data.settings.notifications=false;save();render();toast('Bildirimler kapatıldı.');return}
 if(isNativeAndroidBridge()&&typeof AndroidBridge.requestNotificationPermission==='function'){
   if(notificationPermissionGranted()){data.settings.notifications=true;save();render();toast('Android bildirimleri zaten etkin.');return}
   try{AndroidBridge.requestNotificationPermission();toast('Android bildirim izni isteniyor…')}
   catch(e){showAlertCard('Android bildirim izni istenemedi. Uygulama ayarlarından bildirim iznini kontrol et.','Bildirimler açılamadı','error')}
   return;
 }
 if(typeof Notification==='undefined'){
   data.settings.notifications=false;save();render();
   showAlertCard('Bu uygulama ortamı bildirim iznini desteklemiyor.','Bildirim desteklenmiyor','error');return;
 }
 let permission=Notification.permission;
 if(permission==='default'){try{permission=await Notification.requestPermission()}catch(e){permission='denied'}}
 if(permission==='granted'){data.settings.notifications=true;save();render();toast('Bildirim izni etkinleştirildi.')}
 else{data.settings.notifications=false;save();render();showAlertCard(permission==='denied'?'Bildirim izni reddedildi. Cihaz veya tarayıcı ayarlarından Denge için bildirimlere izin ver.':'Bildirim izni alınamadı.','Bildirimler açılamadı','error')}
}
function settings(){
 const legacyCreatedAtCount=(data.transactions||[]).filter(t=>t&&(!t.createdAt||!Number.isFinite(Date.parse(t.createdAt)))).length;
 const legacyLimitCount=(data.accounts||[]).filter(a=>a&&accountTypeOf(a)==='credit'&&a.creditLimit!=null&&a.creditLimitInitial===undefined&&(!Array.isArray(a.creditLimitHistory)||a.creditLimitHistory.length===0)).length;
 const migrationNotice=(legacyCreatedAtCount||legacyLimitCount)?'<div class="setting-group migration-check-group"><button type="button" class="setting" id="migrationDetailsToggle" aria-expanded="false" aria-controls="migrationDetailsPanel"><span class="setleft"><span class="seticon">'+sicon('info')+'</span><span><b>Eski veri kontrolü</b><small class="setting-sub">'+(legacyCreatedAtCount?legacyCreatedAtCount+' işlem':'')+(legacyCreatedAtCount&&legacyLimitCount?' · ':'')+(legacyLimitCount?legacyLimitCount+' kredi hesabı':'')+' incelenmeli</small></span></span><span class="setright">İncele ›</span></button><section class="migration-notice" id="migrationDetailsPanel" role="note" hidden><p>'+(legacyCreatedAtCount?legacyCreatedAtCount+' işlemde oluşturulma zamanı bulunmuyor. Bu kayıtların saatini otomatik tahmin etmiyoruz. ':'')+(legacyLimitCount?legacyLimitCount+' kredi hesabında geçmiş limit kaydı bulunmuyor. Eski limit hareketleri tahmin edilmeyecek. ':'')+'Mevcut kayıtlar korunur. Veri taşımadan önce yedek almanı öneririz.</p><button type="button" class="secondary" id="migrationBackupInfo">Yedekleme seçenekleri</button></section></div>':'';
 return header('Ayarlar','profile')+cloudSettings()
 +'<div class="settings-section-label">Görünüm</div><div class="setting-group">'
 +'<button class="setting" id="theme"><span class="setleft"><span class="seticon">'+sicon('moon')+'</span><b>Tema</b></span><span class="setright">'+esc(data.settings.theme||'Açık')+' ›</span></button>'
 +'<button class="setting" id="appLanguage"><span class="setleft"><span class="seticon">'+sicon('globe')+'</span><b>Dil</b></span><span class="setright">'+(data.settings.language==='en'?'English':'Türkçe')+' ›</span></button></div>'
 +'<div class="settings-section-label">Bildirimler</div><div class="setting-group"><button type="button" class="setting" data-nav="notificationPreferences"><span class="setleft"><span class="seticon">'+sicon('notificationSettings')+'</span><span><b>Bildirim ayarları</b><small class="setting-sub">Bildirim izinleri, kategoriler ve hatırlatma tercihleri</small></span></span><span class="setright">Aç ›</span></button></div>'
 +'<div class="settings-section-label">Finans tercihleri</div><div class="setting-group"><button class="setting" id="currency"><span class="setleft"><span class="seticon">'+sicon('currency')+'</span><b>Para birimi</b></span><span class="setright">'+esc(data.settings.currency||'TRY')+' ›</span></button></div>'
 +'<div class="settings-section-label">Güvenlik</div><div class="setting-group"><button class="setting" id="security"><span class="setleft"><span class="seticon">'+sicon('shield')+'</span><b>Güvenlik kilidi</b></span><span class="switch '+(data.settings.security?'on':'')+'"><i></i></span></button></div>'
 +'<div class="settings-section-label">Veri yönetimi</div><div class="setting-group"><button class="setting" id="exportData"><span class="setleft"><span class="seticon">'+sicon('export')+'</span><span><b>CSV / Excel dışa aktar</b><small class="setting-sub">İşlemler, hesaplar, bütçeler ve diğer tablolar</small></span></span><span class="setright">›</span></button></div>'
 +migrationNotice
 +'<div class="setting-group"><div class="backup-row"><button class="setting" id="backup"><span class="setleft"><span class="seticon">'+sicon('cloud')+'</span><b>Yedekle</b></span></button><button class="setting" id="restore"><span class="setleft"><span class="seticon">'+sicon('cloud')+'</span><b>Yedek yükle</b></span></button></div><div class="settings-note">Yedek dosyası JSON olarak dışa/içe aktarılır.</div></div>'
 +'<div class="setting-group"><button class="setting" id="clearCache"><span class="setleft"><span class="seticon">'+sicon('cache-clean')+'</span><span><b>Önbelleği temizle</b><small class="setting-sub">Geçici uygulama dosyalarını temizle</small></span></span><span class="setright">›</span></button></div>'
 +'<div class="setting-group"><button class="setting danger-setting" id="clearData"><span class="setleft"><span class="seticon">'+sicon('trash')+'</span><b>Veri temizle</b></span><span class="setright">›</span></button></div>'
 +'<div class="settings-section-label">Uygulama bilgisi</div><div class="setting-group"><button class="setting" data-nav="about"><span class="setleft"><span class="seticon">'+sicon('info')+'</span><b>Denge hakkında</b></span><span class="setright">›</span></button></div><input id="restoreFile" type="file" accept="application/json,.json" hidden>';
}

function updateCloudPanel(supplied){
 const s=supplied||(window.DengeCloud&&window.DengeCloud.getStatus?window.DengeCloud.getStatus():null);if(!s)return;
 const pill=document.getElementById('cloudStatePill'),msg=document.getElementById('cloudMessage'),email=document.getElementById('cloudUserEmail'),auth=document.getElementById('cloudAuthOpen'),sync=document.getElementById('cloudSyncNow'),out=document.getElementById('cloudSignOut'),last=document.getElementById('cloudLastSync'),prefs=s.syncPreferences||(window.DengeCloud&&window.DengeCloud.getSyncPreferences?window.DengeCloud.getSyncPreferences():{autoSync:true,retryMinutes:15}),toggle=document.getElementById('cloudAutoSyncToggle'),retry=document.getElementById('cloudRetryMinutes'),options=document.getElementById('cloudSyncPreferences'),hint=document.getElementById('cloudRetryHint'),en=data.settings.language==='en';
 const [label,cls]=cloudStatusInfo(s);
 if(pill){pill.textContent=label;pill.className='cloud-state '+cls}
 if(msg)msg.textContent=s.message||'';
 if(email){email.textContent=s.userEmail||'';email.hidden=!s.userId}
 if(auth)auth.hidden=!!s.userId;if(sync)sync.hidden=!s.userId;if(out)out.hidden=!s.userId;if(options)options.hidden=!s.userId;
 if(toggle){toggle.classList.toggle('on',prefs.autoSync!==false);toggle.setAttribute('aria-checked',prefs.autoSync!==false?'true':'false')}
 if(retry){retry.value=String(prefs.retryMinutes||15);retry.disabled=prefs.autoSync===false}
 if(hint)hint.textContent=prefs.autoSync===false?(en?'Automatic off · manual sync only':'Otomatik kapalı · manuel eşitleme'):(en?'6 attempts · pauses if all fail':'6 deneme · başarısızsa duraklatılır');
 if(last)last.textContent=s.lastSyncAt?(en?'Last successful sync: ':'Son başarılı eşitleme: ')+new Date(s.lastSyncAt).toLocaleString(en?'en-US':'tr-TR'):'';
}
function showCloudAuthModal(initialMode='login'){
 const status=window.DengeCloud&&window.DengeCloud.getStatus?window.DengeCloud.getStatus():null;
 if(!status||!status.configured){showAlertCard('Supabase bağlantı ayarı yüklenemedi. Lütfen sayfayı yenile.','Denge Cloud','error');return}
 let mandatoryAuth=false;
 try{mandatoryAuth=localStorage.getItem('denge-cloud-logout-lock-v1')==='1'}catch(_){}
 const setAppGate=locked=>{
  const appRoot=document.getElementById('app');
  if(appRoot){appRoot.inert=!!locked;appRoot.setAttribute('aria-hidden',locked?'true':'false');appRoot.style.pointerEvents=locked?'none':''}
 };
 setAppGate(mandatoryAuth);
 if(document.getElementById('cloudAuthModal'))return;
 const overlay=document.createElement('div');
 overlay.id='cloudAuthModal';
 overlay.className='settings-modal cloud-auth-overlay';
 overlay.innerHTML=`
  <section class="cloud-modal-card cloud-auth-card" role="dialog" aria-modal="true" aria-labelledby="cloudAuthTitle">
   <button type="button" class="cloud-auth-close" id="cloudAuthClose" aria-label="Kapat" ${mandatoryAuth?'hidden':''}>×</button>
   <div class="cloud-auth-emblem"><img src="/assets/brand/denge-wallet-192.png?v=20261230-2" alt="Denge"><span class="cloud-auth-lock"><svg viewBox="0 0 24 24"><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg></span></div>
   <div class="cloud-auth-brand">DENGE CLOUD</div>
   <h2 id="cloudAuthTitle">${mandatoryAuth?'Yeniden giriş yap':'Tekrar hoş geldin'}</h2>
   <p class="cloud-auth-intro" id="cloudAuthIntro">${mandatoryAuth?'Oturum kapatıldı. Finansal verilerine devam etmek için yeniden giriş yap.':'Telefonunda ve bilgisayarında aynı finans hesabını kullan.'}</p>
   <form class="cloud-auth-form" id="cloudAuthForm" novalidate>
    <div class="cloud-field" id="cloudNameWrap" hidden><label for="cloudName">Adın / kullanıcı adın</label><input id="cloudName" type="text" autocomplete="name" placeholder="Adını yaz"></div>
    <div class="cloud-field"><label for="cloudEmail">E-posta adresi</label><input id="cloudEmail" type="email" autocomplete="email" placeholder="ornek@eposta.com" required></div>
    <div class="cloud-field"><label for="cloudPassword">Şifre</label><div class="cloud-password-wrap"><input id="cloudPassword" type="password" autocomplete="current-password" minlength="8" placeholder="En az 8 karakter" required><button type="button" class="cloud-eye-toggle" data-password-toggle="cloudPassword" aria-label="Şifreyi göster" aria-pressed="false"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg></button></div></div>
    <div class="cloud-field" id="cloudConfirmWrap" hidden><label for="cloudPasswordConfirm">Şifreyi tekrar gir</label><div class="cloud-password-wrap"><input id="cloudPasswordConfirm" type="password" autocomplete="new-password" minlength="8" placeholder="Şifreni yeniden yaz"><button type="button" class="cloud-eye-toggle" data-password-toggle="cloudPasswordConfirm" aria-label="Şifreyi göster" aria-pressed="false"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg></button></div></div>
    <div class="cloud-auth-remember" id="cloudRememberWrap"><label><input id="cloudRemember" type="checkbox" checked> Beni hatırla</label><button type="button" class="cloud-auth-link" id="cloudForgot">Şifremi unuttum?</button></div>
    <div class="cloud-auth-error" id="cloudAuthError" role="alert" aria-live="polite"></div>
    <button type="submit" class="cloud-auth-submit" id="cloudSubmitBtn">GİRİŞ YAP</button>
   </form>
   <div class="cloud-auth-success" id="cloudAuthSuccess" hidden></div>
   <div class="cloud-auth-switch" id="cloudModeSwitch"></div>
   <button type="button" class="cloud-auth-offline" id="cloudAuthOffline" ${mandatoryAuth?'hidden':''}>Şimdilik çevrimdışı devam et</button>
  </section>`;
 document.body.appendChild(overlay);
 let mode=initialMode==='signup'?'signup':'login';
 let busy=false;
 const form=overlay.querySelector('#cloudAuthForm');
 const nameWrap=overlay.querySelector('#cloudNameWrap');
 const confirmWrap=overlay.querySelector('#cloudConfirmWrap');
 const rememberWrap=overlay.querySelector('#cloudRememberWrap');
 const success=overlay.querySelector('#cloudAuthSuccess');
 const error=overlay.querySelector('#cloudAuthError');
 const submit=overlay.querySelector('#cloudSubmitBtn');
 const switchLine=overlay.querySelector('#cloudModeSwitch');
 const title=overlay.querySelector('#cloudAuthTitle');
 const intro=overlay.querySelector('#cloudAuthIntro');
 const email=overlay.querySelector('#cloudEmail');
 const password=overlay.querySelector('#cloudPassword');
 const passwordConfirm=overlay.querySelector('#cloudPasswordConfirm');
 const name=overlay.querySelector('#cloudName');
 const remember=overlay.querySelector('#cloudRemember');
 const eyeOn='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>';
 const eyeOff='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 3 18 18"/><path d="M10.6 10.6a2 2 0 0 0 2.8 2.8"/><path d="M9.9 5.2A11.6 11.6 0 0 1 12 5c6.4 0 10 7 10 7a14.6 14.6 0 0 1-3 3.8M6.2 6.2C3.5 8 2 12 2 12s3.6 7 10 7c1.1 0 2.1-.2 3-.5"/></svg>';
 overlay.querySelectorAll('[data-password-toggle]').forEach(button=>{
  button.addEventListener('click',()=>{
   const input=overlay.querySelector('#'+button.dataset.passwordToggle);
   if(!input)return;
   const reveal=input.type==='password';
   input.type=reveal?'text':'password';
   button.innerHTML=reveal?eyeOff:eyeOn;
   button.setAttribute('aria-label',reveal?'Şifreyi gizle':'Şifreyi göster');
   button.setAttribute('aria-pressed',String(reveal));
   input.focus();
  });
 });
 const close=()=>{
  const current=window.DengeCloud&&window.DengeCloud.getStatus?window.DengeCloud.getStatus():null;
  if(mandatoryAuth&&!(current&&current.userId))return;
  window.__dengeCloudAuthDismissed=true;
  releaseAccessibleModal(overlay);
  overlay.remove();
  setAppGate(false);
 };
 const closeButton=overlay.querySelector('#cloudAuthClose');
 const offlineButton=overlay.querySelector('#cloudAuthOffline');
 if(closeButton)closeButton.onclick=close;
 if(offlineButton)offlineButton.onclick=event=>{
  event.preventDefault();
  event.stopPropagation();
  try{localStorage.setItem('denge-cloud-offline-mode-v1','1')}catch(_){}
  window.__dengeCloudAuthDismissed=true;
  // Explicitly release the modal stack before removing the auth layer. This
  // synchronously restores #app from inert, including on Android WebView.
  releaseAccessibleModal(overlay);
  overlay.remove();
  // Also clear stale modal entries left by an interrupted previous session.
  releaseAllAccessibleModals();
  document.querySelectorAll('.cloud-auth-overlay').forEach(node=>node.remove());
  setAppGate(false);
  const appRoot=document.getElementById('app');
  if(appRoot){
   appRoot.inert=false;
   appRoot.removeAttribute('inert');
   appRoot.removeAttribute('aria-hidden');
   appRoot.style.setProperty('pointer-events','auto','important');
  }
  document.body.style.removeProperty('overflow');
  updateCloudPanel();
  if(typeof render==='function')render(true);
  requestAnimationFrame(()=>{
   const root=document.getElementById('app');
   if(root){root.inert=false;root.removeAttribute('inert');root.removeAttribute('aria-hidden');root.style.setProperty('pointer-events','auto','important')}
  });
  toast('Çevrimdışı mod açıldı. Bu cihazdaki kayıtların kullanılabilir.');
 };
 overlay.addEventListener('keydown',e=>{if(e.key==='Escape'&&!mandatoryAuth)close()});
 function setMode(next){
  mode=next;
  form.hidden=false;
  success.hidden=true;
  nameWrap.hidden=mode!=='signup';
  confirmWrap.hidden=mode!=='signup';
  rememberWrap.hidden=mode==='signup';
  title.textContent=mode==='signup'?'Yeni hesap oluştur':'Tekrar hoş geldin';
  intro.textContent=mode==='signup'?'Denge hesabını oluştur; telefon ve bilgisayarında aynı kayıtları kullan.':'Telefonunda ve bilgisayarında aynı finans hesabını kullan.';
  password.autocomplete=mode==='signup'?'new-password':'current-password';
  submit.textContent=mode==='signup'?'HESAP OLUŞTUR':'GİRİŞ YAP';
  submit.disabled=false;
  error.textContent='';
  error.className='cloud-auth-error';
  switchLine.innerHTML=mode==='signup'?'Zaten hesabın var mı? <button type="button" id="cloudModeSwitchButton">Giriş yap</button>':'Hesabın yok mu? <button type="button" id="cloudModeSwitchButton">Hesap oluştur</button>';
  switchLine.querySelector('#cloudModeSwitchButton').onclick=()=>setMode(mode==='login'?'signup':'login');
  if(mode==='login')email.focus();else name.focus();
 }
 form.addEventListener('submit',async e=>{
  e.preventDefault();
  if(busy)return;
  const mail=email.value.trim();
  const pw=password.value;
  if(!mail||!/^\S+@\S+\.\S+$/.test(mail)){error.textContent='Geçerli bir e-posta adresi gir.';email.focus();return}
  if(pw.length<8){error.textContent='Şifre en az 8 karakter olmalı.';password.focus();return}
  const userName=name.value.trim();
  if(mode==='signup'){
   if(!userName){error.textContent='Adını veya kullanıcı adını gir.';name.focus();return}
   if(passwordConfirm.value!==pw){error.textContent='Şifreler birbiriyle eşleşmiyor.';passwordConfirm.focus();return}
  }
  busy=true;submit.disabled=true;submit.textContent=mode==='signup'?'HESAP OLUŞTURULUYOR…':'GİRİŞ YAPILIYOR…';error.textContent='';
  try{
   if(mode==='login'){
    await window.DengeCloud.signIn(mail,pw,remember.checked);
    try{localStorage.removeItem('denge-cloud-logout-lock-v1');localStorage.removeItem('denge-cloud-offline-mode-v1')}catch(_){}
    window.__dengeCloudAuthDismissed=false;
    close();updateCloudPanel();toast('Denge Cloud hesabına giriş yapıldı.');
   }else{
    const result=await window.DengeCloud.signUp(mail,pw,userName,true);
    if(result.confirmationRequired){
     form.hidden=true;
     switchLine.hidden=true;
     title.textContent='E-postanı doğrula';
     intro.textContent='Hesabın oluşturuldu. Devam etmek için e-posta adresini doğrula.';
     success.hidden=false;
     success.innerHTML='Doğrulama bağlantısını <b>'+esc(mail)+'</b> adresine gönderdik. E-postanı onayladıktan sonra giriş yapabilirsin.<button type="button" id="cloudBackToLogin">Giriş ekranına dön</button>';
     success.querySelector('#cloudBackToLogin').onclick=()=>{switchLine.hidden=false;email.value=mail;password.value='';passwordConfirm.value='';setMode('login')};
    }else{
     try{localStorage.removeItem('denge-cloud-logout-lock-v1');localStorage.removeItem('denge-cloud-offline-mode-v1')}catch(_){}
     window.__dengeCloudAuthDismissed=false;
     close();updateCloudPanel();toast('Denge Cloud hesabı oluşturuldu.');
    }
   }
  }catch(e){error.textContent=e.message||'İşlem tamamlanamadı.'}
  finally{busy=false;if(overlay.isConnected&&!form.hidden){submit.disabled=false;submit.textContent=mode==='signup'?'HESAP OLUŞTUR':'GİRİŞ YAP'}}
 });
 overlay.querySelector('#cloudForgot').onclick=async()=>{
  const mail=email.value.trim();
  if(!mail||!/^\S+@\S+\.\S+$/.test(mail)){error.textContent='Şifre sıfırlama bağlantısı için önce e-posta adresini gir.';email.focus();return}
  const forgot=overlay.querySelector('#cloudForgot');forgot.disabled=true;error.textContent='Sıfırlama bağlantısı gönderiliyor…';
  try{await window.DengeCloud.resetPassword(mail);error.className='cloud-auth-error success';error.textContent='Şifre sıfırlama bağlantısı e-posta adresine gönderildi.'}
  catch(e){error.className='cloud-auth-error';error.textContent=e.message||'Şifre sıfırlama bağlantısı gönderilemedi.'}
  finally{forgot.disabled=false}
 };
 setMode(mode);
}
function bindCloudUI(){
 const auth=document.getElementById('cloudAuthOpen'),sync=document.getElementById('cloudSyncNow'),out=document.getElementById('cloudSignOut'),toggle=document.getElementById('cloudAutoSyncToggle'),retry=document.getElementById('cloudRetryMinutes');
 if(auth)auth.onclick=showCloudAuthModal;
 if(toggle)toggle.onclick=()=>{
  const current=window.DengeCloud.getSyncPreferences();
  const enabled=!current.autoSync;
  window.DengeCloud.updateSyncPreferences({autoSync:enabled});
  updateCloudPanel();
  toast(enabled?'Otomatik eşitleme açıldı.':'Otomatik eşitleme kapatıldı. Bekleyen kayıtlar cihazda korunacak.');
 };
 if(retry)retry.onchange=()=>{
  window.DengeCloud.updateSyncPreferences({retryMinutes:Number(retry.value)});
  updateCloudPanel();
  toast('Yeniden deneme aralığı güncellendi.');
 };
 if(sync)sync.onclick=async()=>{sync.disabled=true;try{await window.DengeCloud.syncNow();toast(appText('Denge verileri eşitlendi.'))}catch(e){const msg=window.DengeCloud&&window.DengeCloud.getLocalizedError?window.DengeCloud.getLocalizedError(e):(e.message||'Eşitleme tamamlanamadı.');showAlertCard(msg,'Denge Cloud','error')}finally{sync.disabled=false;updateCloudPanel()}};
 if(out)out.onclick=async()=>{if(out.disabled)return;out.disabled=true;try{await window.DengeCloud.signOut();updateCloudPanel();window.__dengeCloudAuthDismissed=false;if(window.__dengeMaybeShowCloudAuth)window.__dengeMaybeShowCloudAuth();else showCloudAuthModal('login')}catch(e){showAlertCard(window.DengeCloud&&window.DengeCloud.getLocalizedError?window.DengeCloud.getLocalizedError(e):e.message||'Oturum kapatılamadı.','Denge Cloud','error')}finally{out.disabled=false}};
}
function effectiveTheme(){const t=data.settings.theme||'Açık';if(t==='Sistem'){if(window.AndroidBridge&&typeof AndroidBridge.isSystemDark==='function')return AndroidBridge.isSystemDark()?'Koyu':'Açık';return window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches?'Koyu':'Açık'}return t==='Koyu'?'Koyu':'Açık'}
let lastNativeThemeApplied=null;
function applyTheme(){const theme=effectiveTheme()==='Koyu'?'dark':'light',dark=theme==='dark',bodyClass=dark?'dark':'';if(document.body.className!==bodyClass)document.body.className=bodyClass;const meta=document.querySelector('meta[name=theme-color]'),color=dark?'#090c13':'#f3efe6';if(meta&&meta.content!==color)meta.content=color;if(window.AndroidBridge&&typeof AndroidBridge.setTheme==='function'&&lastNativeThemeApplied!==theme){AndroidBridge.setTheme(theme);lastNativeThemeApplied=theme}}
const APP_EN={"Ana Sayfa":"Home","İşlemler":"Transactions","Analiz":"Analysis","Profil":"Profile","Kolay Finans, Güzel Yaşam":"Easy Finance, Better Life","Finansını dengede tut 👋":"Keep your finances balanced 👋","Toplam bakiye":"Total balance","Gelir":"Income","Gider":"Expense","Bu ay":"This month","Net durum":"Net position","Gelirin harcanan kısmı":"Share of income spent","Pozitif":"Positive","Negatif":"Negative","Henüz işlem yok":"No transactions yet","Gelir veya gider ekleyerek finans takibine başla.":"Start tracking by adding income or expenses.","Gelir Ekle":"Add income","Gider Ekle":"Add expense","Hesabını ve Denge tercihlerini yönet":"Manage your account and Denge preferences","Denge Kullanıcısı":"Denge user","Denge kullanıcısı · Finansını yönet":"Denge user · Manage your finances","Toplam işlem":"Total transactions","Hesap":"Account","Kategori":"Category","Hesabım":"My account","Hesaplarım":"My accounts","Finansal hedef & bütçe":"Financial goals & budget","Uygulama":"App","Görünüm ve tercihler":"Appearance & preferences","Güvenlik & yedekleme":"Security & backup","Denge hakkında":"About Denge","Uygulama bilgisi ve proje kimliği":"App information and project details","Ayarlar":"Settings","Dil":"Language","Bildirimler":"Notifications","Kategoriler":"Categories","Hesaplar":"Accounts","Bütçe":"Budget","Tekrarlayan İşlemler":"Recurring transactions","Para birimi":"Currency","Güvenlik":"Security","Yedekle":"Back up","Yedek yükle":"Restore backup","Veri temizle":"Clear data","Denge Cloud":"Denge Cloud","E-posta ile giriş / kayıt":"Sign in / create account","Şimdi eşitle":"Sync now","Oturumu kapat":"Sign out","Eşitlendi":"Synced","Eşitleniyor…":"Syncing…","Çevrimdışı":"Offline","Oturum kapalı":"Signed out","Sırada bekliyor":"Queued","Yapılandırma bekleniyor":"Configuration required","Bağlantı sorunu":"Connection issue","Toplam gelir":"Total income","Toplam gider":"Total expenses","Kapat":"Close","Tamam":"OK","Açık":"Light","Koyu":"Dark","Sistem":"System","İşlem ekle":"Add transaction","Yeni işlem":"New transaction","Tarih":"Date","Tutar":"Amount","Kaydet":"Save","Vazgeç":"Cancel","Şifre":"Password","Hesap oluştur":"Create account","Giriş yap":"Sign in","Son eşitleme:":"Last sync:","E-posta adresi":"Email address","Tekrar hoş geldin":"Welcome back","Yeni hesap oluştur":"Create a new account","Uygulama dili":"App language","Uygulama Türkçe görüntülenir.":"Display the app in Turkish.","Use Denge in English.":"Use Denge in English.","Dil tercihi güncellendi.":"Language preference updated.","Denge verileri eşitlendi.":"Denge data synchronized.","Oturum kapatıldı. Cihazdaki veriler korundu.":"Signed out. Device data has been preserved.","Hedef adı":"Goal name","Hedef tutarı":"Target amount","Ara":"Search","Tüm işlemler":"All transactions","İşlem bulunamadı":"No transactions found","Filtrele":"Filter","Tümünü gör":"See all","Bugün":"Today","Bu hafta":"This week","Bu yıl":"This year","Son işlemler":"Recent transactions","Harcama dağılımı":"Expense breakdown","Gelir dağılımı":"Income breakdown","Ay seç":"Select month","Kategori seç":"Choose category","Hesap seç":"Choose account","Şifreyi tekrar gir":"Confirm password","Adın / kullanıcı adın":"Your name / username","Beni hatırla":"Remember me","Şifremi unuttum?":"Forgot password?","Şimdilik çevrimdışı devam et":"Continue offline for now","Tekrarlayan işlem yok":"No recurring transactions","Finansal hedef ekle":"Add financial goal","Bütçe ekle":"Add budget","Denge nedir?":"What is Denge?","Vizyon":"Vision","Veri & Gizlilik":"Data & Privacy","Bekleyen değişiklikler cihazda saklanıyor.":"Pending changes are saved on this device.","Eşitleme beklemede:":"Sync pending:","İşlem silindi ve Denge Cloud ile eşitlendi.":"Transaction deleted and synchronized with Denge Cloud.","İşlem cihazdan silindi. İnternet gelince Cloud ile eşitlenecek.":"Transaction deleted on this device. It will sync with Denge Cloud when you are back online.","İşlem cihazdan silindi. Cloud eşitlemesi için giriş yapmalısın.":"Transaction deleted on this device. Sign in to Denge Cloud to synchronize it.","İşlem silindi ancak Cloud eşitlemesi tamamlanamadı.":"Transaction deleted, but Cloud synchronization could not be completed."};
function appLanguage(){return data.settings.language==='en'?'en':'tr'}
function appText(value){
 const raw=String(value==null?'':value);if(appLanguage()!=='en')return raw;
 const trimmed=raw.trim();let translated=APP_EN[trimmed]||trimmed;
 let match=trimmed.match(/^(\d+)\\s+hesap\\s+›$/);if(match)translated=match[1]+' accounts ›';
 match=trimmed.match(/^(\d+)\\s+kategori\\s+›$/);if(match)translated=match[1]+' categories ›';
 if(trimmed.startsWith('Son eşitleme: '))translated='Last sync: '+trimmed.slice('Son eşitleme: '.length);
 return raw.replace(trimmed,translated);
}
function applyAppLanguage(){
 const lang=appLanguage();document.documentElement.lang=lang;
 const root=document.getElementById('app');if(!root||lang!=='en')return;
 const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);let node;
 while((node=walker.nextNode()))if(node.nodeValue&&node.nodeValue.trim())node.nodeValue=appText(node.nodeValue);
 root.querySelectorAll('[placeholder],[aria-label],[title]').forEach(el=>['placeholder','aria-label','title'].forEach(attr=>{if(el.hasAttribute(attr))el.setAttribute(attr,appText(el.getAttribute(attr)))}));
}


function creditPlans(){data.creditPlans=Array.isArray(data.creditPlans)?data.creditPlans:[];return data.creditPlans}
function creditUID(p){return p+'-'+Date.now()+'-'+Math.random().toString(36).slice(2,8)}
function creditRound(v){return roundMoney(v)}
function creditDate(v){
 if(typeof v==='number'&&Number.isFinite(v)&&v>=20000&&v<=80000){
  const d=new Date(Date.UTC(1899,11,30)+Math.round(v)*86400000);
  return d.getUTCFullYear()+'-'+String(d.getUTCMonth()+1).padStart(2,'0')+'-'+String(d.getUTCDate()).padStart(2,'0');
 }
 if(v instanceof Date&&!Number.isNaN(v.getTime()))return v.getFullYear()+'-'+String(v.getMonth()+1).padStart(2,'0')+'-'+String(v.getDate()).padStart(2,'0');
 const x=String(v??'').trim();let m=/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/.exec(x);
 if(m){const d=new Date(+m[3],+m[2]-1,+m[1]);return d.getFullYear()===+m[3]&&d.getMonth()===+m[2]-1&&d.getDate()===+m[1]?m[3]+'-'+m[2].padStart(2,'0')+'-'+m[1].padStart(2,'0'):''}
 m=/^(\d{4})-(\d{2})-(\d{2})/.exec(x);if(m){const d=new Date(+m[1],+m[2]-1,+m[3]);return d.getFullYear()===+m[1]&&d.getMonth()===+m[2]-1&&d.getDate()===+m[3]?m[1]+'-'+m[2]+'-'+m[3]:''}return '';
}
function creditMonth(iso,n){const p=creditDate(iso);if(!p)return '';const y=+p.slice(0,4),m=+p.slice(5,7)-1,d=+p.slice(8,10),x=new Date(y,m+n,1);return x.getFullYear()+'-'+String(x.getMonth()+1).padStart(2,'0')+'-'+String(Math.min(d,new Date(x.getFullYear(),x.getMonth()+1,0).getDate())).padStart(2,'0')}
function creditDateText(iso){const p=creditDate(iso);return p?new Date(p+'T12:00:00').toLocaleDateString('tr-TR',{day:'2-digit',month:'short',year:'numeric'}):'—'}
function creditNumber(v){if(typeof v==='number')return Number.isFinite(v)?v:NaN;let x=String(v??'').replace(/₺|TL/gi,'').replace(/\s/g,'').trim();if(!x)return NaN;if(x.includes(','))x=x.replace(/\./g,'').replace(',','.');else if(/^\d{1,3}(?:\.\d{3})+$/.test(x))x=x.replace(/\./g,'');const n=Number(x);return Number.isFinite(n)?n:NaN}
function creditLoan(p){return !!p&&(p.kind==='loan'||p.kind==='restructure')}
function creditPlanIsCardRestructure(p){
 const name=String(p&&p.name||'').normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').toLocaleLowerCase('tr-TR');
 return name.replace(/ı/g,'i').includes('yapi kredi gold kart');
}
function creditRows(p){return (Array.isArray(p?.schedule)?p.schedule:[]).slice().sort((a,b)=>String(a.dueDate||'').localeCompare(String(b.dueDate||''))||Number(a.number||0)-Number(b.number||0))}
function creditPaid(r){return creditRound((r?.payments||[]).reduce((s,p)=>s+Math.max(0,Number(p.amount)||0),0)+Number(r?.importedPaidAmount||0))}
function creditDue(r){return Math.max(0,creditRound(Number(r?.amount||0)-creditPaid(r)))}
function creditNext(p){return creditRows(p).find(r=>creditDue(r)>0.009)||null}
function creditFuture(p){return creditRound(creditRows(p).reduce((s,r)=>s+creditDue(r),0))}
function creditLoanPrincipalAsOf(p,date){
 if(!creditLoan(p))return 0;
 return creditLoanPrincipalAsOfCore(p,creditDate(date)||localDateISO());
}
function creditLoanLiabilityAsOf(date){
 const cutoff=creditDate(date)||localDateISO();
 // Net Varlık gelecekteki faizleri değil, ödeme geçmişine göre kalan anaparayı düşer.
 return creditRound(creditPlans().filter(p=>creditLoan(p)&&p.status==='active'&&String(p.createdAt||'').slice(0,10)<=cutoff).reduce((sum,p)=>sum+creditLoanPrincipalAsOf(p,cutoff),0));
}
function creditPayAccounts(){return (data.accounts||[]).filter(a=>isRealAccount(a.name)&&accountTypeOf(a)!=='credit').map(a=>a.name)}
function creditCards(){return (data.accounts||[]).filter(a=>isRealAccount(a.name)&&accountTypeOf(a)==='credit').map(a=>a.name)}
function creditOptions(list,value){return list.map(x=>'<option value="'+esc(x)+'" '+(String(x)===String(value)?'selected':'')+'>'+esc(x)+'</option>').join('')}
function creditReminder(p){
 if(!p||p.id==null)return;data.reminders=Array.isArray(data.reminders)?data.reminders:[];
 const id='credit-plan-'+String(p.id),next=creditNext(p);let r=data.reminders.find(x=>String(x.id)===id);
 if(!next||p.status!=='active'){if(r)data.reminders=data.reminders.filter(x=>String(x.id)!==id);return}
 if(!r){r={id,source:'creditPlan',sourceId:String(p.id)};data.reminders.push(r)}
 r.title=(creditLoan(p)?'Kredi taksiti: ':'Kart ödemesi: ')+String(p.name||'Finansman planı');r.date=String(next.dueDate||'');r.amount=creditDue(next);r.daysBefore=Number(data.settings.creditReminderDays??3);r.time=String(data.settings.creditReminderTime||'09:00');r.active=true;r.repeatMonthly=false;r.note='Kredi ve Borç Yönetim Merkezi';
}
function creditLoanSchedule(principal,payment,count,first,rate,kkdf,bsmv){
 let bal=creditRound(principal),rows=[];
 for(let i=0;i<count;i++){if(bal<=0.009)break;const interest=creditRound(bal*rate/100),k=creditRound(interest*kkdf/100),b=creditRound(interest*bsmv/100);let part=rate>0?creditRound(payment-interest-k-b):creditRound(principal/count);if(part<=0&&bal>0)throw new Error('Taksit, faiz ve vergileri karşılamıyor.');part=Math.min(bal,Math.max(0,part));let amount=creditRound(payment);if(i===count-1&&part>=bal-0.009)amount=creditRound(bal+interest+k+b);bal=creditRound(Math.max(0,bal-part));rows.push({id:creditUID('installment'),number:i+1,dueDate:creditMonth(first,i),amount,principal:part,interest,kkdf:k,bsmv:b,balanceAfter:bal,status:'planned',payments:[]})}
 return rows;
}
function creditCenter(){
 const plans=creditPlans().filter(p=>p&&p.status!=='cancelled'&&p.status!=='restructured'),loans=plans.filter(p=>creditLoan(p)&&!creditPlanIsCardRestructure(p)),cardRestructures=plans.filter(p=>creditLoan(p)&&creditPlanIsCardRestructure(p)),cards=plans.filter(p=>!creditLoan(p)),bal=computedAccountBalances();
 const taxRecords=(Array.isArray(data.paymentObligations)?data.paymentObligations:[]).filter(record=>record&&record.category==='tax');
 const taxPlanMap=new Map();
 taxRecords.forEach(record=>{
  const name=String(record.name||''),nameMatch=/^(P\d+)\s*[-–]/i.exec(name);
  const key=String(record.sourcePlanId||record.sourceDocumentNo||(nameMatch&&nameMatch[1])||'');
  if(!key)return;
  if(!taxPlanMap.has(key))taxPlanMap.set(key,[]);
  taxPlanMap.get(key).push(record);
 });
 const taxPlans=Array.from(taxPlanMap.entries()).map(([planId,records])=>{
  const ordered=records.slice().sort((a,b)=>String(a.dueDate||'').localeCompare(String(b.dueDate||''))||Number(a.sourceInstallmentNumber||0)-Number(b.sourceInstallmentNumber||0));
  const paidAmount=record=>creditRound((Array.isArray(record.payments)?record.payments:[]).reduce((sum,payment)=>sum+Math.max(0,Number(payment.amount)||0),0));
  const remaining=record=>Math.max(0,creditRound(Number(record.amount||0)-paidAmount(record)));
  const total=creditRound(ordered.reduce((sum,record)=>sum+Number(record.amount||0),0));
  const paid=creditRound(ordered.reduce((sum,record)=>sum+paidAmount(record),0));
  const left=creditRound(ordered.reduce((sum,record)=>sum+remaining(record),0));
  const next=ordered.find(record=>remaining(record)>0.009)||null;
  const first=ordered[0]||{};
  const lateCount=ordered.filter(record=>remaining(record)>0.009&&record.dueDate<localDateISO()).length;
  return {planId,records:ordered,total,paid,left,next,lateCount,office:first.sourceTaxOffice||'',taxType:first.sourceTaxType||'',documentNo:first.sourceDocumentNo||'',period:first.sourceTaxPeriod||''};
 }).sort((a,b)=>String(a.next?.dueDate||'9999-12-31').localeCompare(String(b.next?.dueDate||'9999-12-31')));
 const taxPlanSection=taxPlans.length?'<section class="credit-plans-section credit-tax-plans-section"><div class="section-title"><h2>Vergi borç planları</h2><span>'+taxPlans.length+' ayrı plan · '+taxPlans.reduce((sum,plan)=>sum+plan.records.length,0)+' taksit</span></div>'+taxPlans.map(plan=>{
  const heading=[plan.office,plan.taxType].filter(Boolean).join(' · ')||'Vergi borcu';
  const rows=plan.records.map(record=>{
   const paid=creditRound((Array.isArray(record.payments)?record.payments:[]).reduce((sum,payment)=>sum+Math.max(0,Number(payment.amount)||0),0));
   const left=Math.max(0,creditRound(Number(record.amount||0)-paid));
   const status=left<=0.009?'paid':record.dueDate<localDateISO()?'late':'';
   const label=left<=0.009?'Ödendi':status==='late'?'Gecikmiş':'Bekliyor';
   const number=Number(record.sourceInstallmentNumber||(/(\d+)\.\s*taksit/i.exec(record.name||'')||[])[1]||0)||1;
   return '<div class="credit-tax-installment"><div><b>'+number+'. taksit</b><small>'+creditDateText(record.dueDate)+'</small></div><div><strong>'+money(left>0.009?left:record.amount)+'</strong><small>'+esc(record.sourceDocumentNo||plan.documentNo||'Vergi ödemesi')+'</small></div><span class="credit-state '+status+'">'+label+'</span>'+(left>0.009?'<button type="button" class="credit-tax-pay-btn" data-credit-tax-pay="'+esc(String(record.id))+'">Öde</button>':'')+'</div>';
  }).join('');
  return '<article class="credit-plan-card credit-tax-plan-card"><div class="credit-plan-top"><span class="credit-plan-icon tax">'+sicon('tax')+'</span><div class="credit-plan-heading"><b>'+esc(plan.planId)+' · '+esc(heading)+'</b><small>'+esc(plan.documentNo||'Belge no yok')+(plan.period?' · '+esc(plan.period):'')+'</small></div><span class="credit-plan-badge">'+plan.records.length+' taksit</span></div><div class="credit-plan-metrics"><div><small>Plan toplamı</small><b>'+money(plan.total)+'</b></div><div><small>Kalan borç</small><b>'+money(plan.left)+'</b></div><div><small>Sonraki vade</small><b>'+(plan.next?creditDateText(plan.next.dueDate):'—')+'</b></div></div><div class="credit-plan-foot"><span>'+plan.records.filter(record=>{const paid=creditRound((Array.isArray(record.payments)?record.payments:[]).reduce((sum,payment)=>sum+Math.max(0,Number(payment.amount)||0),0));return Number(record.amount||0)-paid<=0.009}).length+'/'+plan.records.length+' ödendi</span><span>'+(plan.lateCount?plan.lateCount+' gecikmiş':'Vergi borcu · Ayrı takip')+'</span></div><details class="credit-schedule-details"><summary>Vergi taksit çizelgesi · '+plan.records.length+' dönem <span>Görüntüle</span></summary><div class="credit-tax-installments">'+rows+'</div></details></article>';
 }).join('')+'</section>':'<section class="credit-plans-section credit-tax-plans-section"><div class="section-title"><h2>Vergi borç planları</h2><span>0 plan</span></div><div class="credit-empty">Henüz içe aktarılmış ayrı vergi planı bulunmuyor.</div></section>';
 const loanDebt=creditRound(loans.filter(p=>p.status==='active').reduce((sum,p)=>sum+creditLoanPrincipalAsOf(p,localDateISO()),0)),cardDebt=creditCards().reduce((s,n)=>{const a=(data.accounts||[]).find(x=>x.name===n),v=Number(bal[n]||0),limit=Math.max(0,Number(a?.creditLimit)||0);return s+(limit?Math.max(0,limit-v):Math.max(0,-v))},0),cardFuture=creditRound(cards.reduce((s,p)=>s+creditFuture(p),0));
 const upcoming=plans.flatMap(p=>creditRows(p).filter(r=>creditDue(r)>0.009).map(row=>({p,row}))).sort((a,b)=>String(a.row.dueDate||'').localeCompare(String(b.row.dueDate||''))).slice(0,6);
 const dueHtml=upcoming.map(x=>'<div class="credit-upcoming-row"><div><b>'+creditDateText(x.row.dueDate)+'</b><small>'+(creditLoan(x.p)?'Kredi':'Kart')+' · '+Number(x.row.number||1)+'. dönem</small></div><div><b>'+esc(x.p.name||'Ödeme planı')+'</b><small>'+esc(x.p.lender||x.p.cardAccount||'')+'</small></div><strong>'+money(creditDue(x.row))+'</strong><span class="credit-state '+(x.row.dueDate<localDateISO()?'late':'')+'">'+(x.row.dueDate<localDateISO()?'Gecikti':'Planlandı')+'</span></div>').join('');
 const renderPlan=p=>{
  const loan=creditLoan(p),cardRestructure=creditPlanIsCardRestructure(p),rows=creditRows(p),next=creditNext(p);
  const rowHtml=rows.map(r=>{const left=creditDue(r),paid=left<=0.009,late=!paid&&r.dueDate<localDateISO(),partial=!paid&&left<Number(r.amount||0)-0.009,label=paid?'Ödendi':partial?'Kısmi ödendi':late?'Gecikti':'Bekliyor',detail=loan?'Anapara '+money(r.principal||0)+' · Faiz '+money(r.interest||0)+' · Vergi '+money((Number(r.kkdf)||0)+(Number(r.bsmv)||0)):(r.statementDate?'Kesim '+creditDateText(r.statementDate):'Planlanan ödeme');return '<div class="credit-installment-row"><div><b>'+Number(r.number||1)+'. taksit</b><small>'+creditDateText(r.dueDate)+'</small></div><div><strong>'+money(paid?r.amount:left)+'</strong><small>'+esc(detail)+'</small></div><span class="credit-state '+(paid?'paid':partial?'partial':late?'late':'')+'">'+label+'</span>'+(paid?'':'<button class="credit-pay-btn" type="button" data-credit-pay="'+esc(String(p.id))+'|'+esc(String(r.id))+'">Öde</button>')+'</div>'}).join('');
  const value=loan?creditLoanPrincipalAsOf(p,localDateISO()):creditFuture(p);
  return '<article class="credit-plan-card"><div class="credit-plan-top"><span class="credit-plan-icon '+(loan&&!cardRestructure?'loan':'card')+'">'+sicon(cardRestructure?'card':loan?'bank':'card')+'</span><div class="credit-plan-heading"><b>'+esc(p.name||'Ödeme planı')+'</b><small>'+esc(p.lender||'')+' · '+(cardRestructure?'Yapılandırılmış kredi kartı borcu':loan?'Banka kredisi':'Kart taksitleri')+'</small></div><span class="credit-plan-badge">'+(p.status==='completed'?'Tamamlandı':'Aktif')+'</span></div><div class="credit-plan-metrics"><div><small>'+(loan?'Kalan anapara':'Gelecek taksit yükü')+'</small><b>'+money(value)+'</b></div><div><small>Sonraki vade</small><b>'+(next?creditDateText(next.dueDate):'—')+'</b></div><div><small>Sonraki taksit</small><b>'+(next?money(creditDue(next)):'—')+'</b></div></div><div class="credit-plan-foot"><span>'+esc(loan?p.paymentAccount||'Ödeme hesabı yok':p.cardAccount||'Kart hesabı yok')+'</span><span>'+rows.filter(r=>creditDue(r)<=0.009).length+'/'+rows.length+' ödendi</span></div><details class="credit-schedule-details"><summary>Ödeme çizelgesi · '+rows.length+' dönem <span>Görüntüle</span></summary><div class="credit-schedule-list">'+rowHtml+'</div></details>'+(loan&&p.status==='active'?'<button class="credit-plan-action" type="button" data-credit-restructure="'+esc(String(p.id))+'">Yapılandırma oluştur</button>':'')+((p.sourceFingerprint||(p.status==='active'&&!rows.some(r=>(r.payments||[]).length||r.importedPaidDate)))?'<button class="credit-plan-delete" type="button" data-credit-delete="'+esc(String(p.id))+'">'+(p.sourceFingerprint?'İçe aktarılan kaydı sil':'Kaydı sil')+'</button>':'')+'</article>';
 };
 return '<div class="credit-center-page"><div class="credit-center-head"><button class="iconbtn" data-nav="profile">‹</button><div><h1>Kredi ve Borç Yönetim Merkezi</h1><p>Krediler, kart taksitleri ve yapılandırma</p></div></div><section class="credit-center-hero"><div class="credit-center-hero-main"><div class="credit-center-hero-heading"><span class="credit-center-hero-icon">'+sicon('bank')+'</span><span class="credit-center-hero-copy"><b class="credit-center-hero-title">Kredi yükümlülüğü</b><small class="credit-center-hero-caption">Aktif kredilerin kalan ödemeleri</small></span></div><strong>'+money(loanDebt)+'</strong><small class="credit-center-hero-footnote">Bankalara kalan toplam ödeme yükümlülüğü</small></div><button class="credit-center-toggle" id="creditCenterToggle" type="button" aria-expanded="true" aria-controls="creditCenterContent" aria-label="Kredi ayrıntılarını gizle"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></button></section><div class="credit-center-content" id="creditCenterContent"><div class="credit-center-summary"><div class="credit-center-summary-card" '+(cardDebt>0.009?'':'hidden')+'><small>Kredi kartı mevcut borcu</small><b>'+money(cardDebt)+'</b><button type="button" class="credit-summary-pay-btn" id="creditPayCurrentDebt">'+sicon('wallet')+'<span>Borcu öde</span></button></div><div class="credit-center-summary-card" '+(cardFuture>0.009?'':'hidden')+'><small>Gelecek kart taksit yükü</small><b>'+money(cardFuture)+'</b></div><div class="credit-center-summary-card"><small>Aktif plan</small><b>'+plans.filter(p=>p.status==='active').length+'</b></div></div><div class="credit-center-actions"><button id="creditAddLoan" type="button"><span>'+sicon('bank')+'</span><b>Kredi ekle</b></button><button id="creditAddCard" type="button"><span>'+sicon('card')+'</span><b>Kart taksiti</b></button><button id="creditAddStatement" type="button"><span>'+sicon('invoice')+'</span><b>Ekstre borcu</b></button><button id="creditImport" type="button"><span>'+sicon('cloud')+'</span><b>PDF / Excel aktar</b></button></div><section class="credit-upcoming-section"><div class="section-title"><h2>Yaklaşan ödemeler</h2><span>En yakın 6 vade</span></div>'+(dueHtml||'<div class="credit-empty">Yaklaşan ödeme bulunmuyor.</div>')+'</section>'+taxPlanSection+'<section class="credit-plans-section"><div class="section-title"><h2>Banka kredileri</h2><span>'+loans.length+' plan</span></div>'+(loans.length?loans.map(renderPlan).join(''):'<div class="credit-empty">Henüz banka kredisi yok. Manuel kayıt veya PDF/Excel aktarımıyla başlayabilirsin.</div>')+'</section><section class="credit-plans-section"><div class="section-title"><h2>Yapılandırılmış kredi kartı borçları</h2><span>'+cardRestructures.length+' plan</span></div>'+(cardRestructures.length?cardRestructures.map(renderPlan).join(''):'<div class="credit-empty">Yapılandırılmış kredi kartı borcu bulunmuyor.</div>')+'</section><section class="credit-plans-section"><div class="section-title"><h2>Kredi kartı çizelgeleri</h2><span>'+cards.length+' plan</span></div>'+(cards.length?cards.map(renderPlan).join(''):'<div class="credit-empty">Henüz kart taksit veya ekstre çizelgesi yok.</div>')+'</section><p class="credit-center-note">Planlanan taksitler hesabı değiştirmez. Banka kredisi ve yapılandırılmış kredi kartı ödemelerinde anapara yükümlülüğü azaltır; faiz ve masraflar giderdir. Kart alışverişi taksit ödemeleri banka hesabından karta transferdir ve ikinci kez gider yazılmaz.</p></div></div>';
}
function showCreditLoanModal(oldId){
 const accounts=creditPayAccounts();if(!accounts.length){showAlertCard('Ödeme için Nakit veya Banka hesabı oluştur.','Hesap gerekli','error');return}
 const old=oldId?creditPlans().find(p=>String(p.id)===String(oldId)):null,today=localDateISO();
 const html='<div class="settings-modal" id="creditLoanModal"><div class="settings-modal-card credit-editor-card"><h3>'+(old?'Krediyi yapılandır':'Banka kredisi ekle')+'</h3><label>Kredi adı</label><input id="creditLoanName" class="field" placeholder="İhtiyaç kredisi" value="'+esc(old?'Yapılandırma · '+old.name:'')+'"><label>Banka</label><input id="creditLoanBank" class="field" placeholder="Banka adı" value="'+esc(old?.lender||'')+'"><div class="credit-form-grid"><div><label>Kalan / başlangıç anapara</label><input id="creditLoanPrincipal" class="field" inputmode="decimal" placeholder="50000" value="'+(old?creditLoanPrincipalAsOf(old,today):'')+'"></div><div><label>Aylık taksit</label><input id="creditLoanInstallment" class="field" inputmode="decimal" placeholder="2882,06"></div><div><label>Taksit sayısı</label><input id="creditLoanCount" type="number" class="field" min="1" max="600" value="12"></div><div><label>Aylık faiz (%)</label><input id="creditLoanRate" class="field" inputmode="decimal" placeholder="Bilinmiyorsa 0"></div><div><label>KKDF (%)</label><input id="creditLoanKKDF" class="field" inputmode="decimal" placeholder="0"></div><div><label>BSMV (%)</label><input id="creditLoanBSMV" class="field" inputmode="decimal" placeholder="0"></div></div><label>İlk taksit vadesi</label><input id="creditLoanFirst" class="field" type="date" value="'+(old&&creditNext(old)?.dueDate||today)+'"><label>Ödeme hesabı</label><select id="creditLoanAccount" class="field">'+creditOptions(accounts,old?.paymentAccount&&accounts.includes(old.paymentAccount)?old.paymentAccount:accounts.includes('Banka')?'Banka':accounts[0])+'</select><p class="credit-form-hint">Faiz/vergi bilinmiyorsa eşit anapara varsayımıyla tahmini çizelge oluşur. Kesin dağılım için banka PDF/Excel planını aktar.</p><div class="expected-income-modal-actions"><button id="creditLoanCancel" type="button" class="secondary">Vazgeç</button><button id="creditLoanSave" type="button" class="primary">Çizelgeyi oluştur</button></div></div></div>';
 document.body.insertAdjacentHTML('beforeend',html);const m=document.getElementById('creditLoanModal');m.querySelector('#creditLoanCancel').onclick=()=>m.remove();
 m.querySelector('#creditLoanSave').onclick=()=>{
  const name=m.querySelector('#creditLoanName').value.trim(),bank=m.querySelector('#creditLoanBank').value.trim(),principal=parseMoneyExpression(m.querySelector('#creditLoanPrincipal').value),payment=parseMoneyExpression(m.querySelector('#creditLoanInstallment').value),count=Number(m.querySelector('#creditLoanCount').value),rate=parseMoneyExpression(m.querySelector('#creditLoanRate').value||'0'),kkdf=parseMoneyExpression(m.querySelector('#creditLoanKKDF').value||'0'),bsmv=parseMoneyExpression(m.querySelector('#creditLoanBSMV').value||'0'),first=creditDate(m.querySelector('#creditLoanFirst').value),account=m.querySelector('#creditLoanAccount').value;
  if(!name||!Number.isFinite(principal)||principal<=0||!Number.isFinite(payment)||payment<=0||!Number.isInteger(count)||count<1||count>600||!first||[rate,kkdf,bsmv].some(x=>!Number.isFinite(x)||x<0)){showAlertCard('Kredi bilgilerini kontrol et.','Eksik veya geçersiz bilgi','error');return}
  let schedule;try{schedule=creditLoanSchedule(principal,payment,count,first,rate,kkdf,bsmv)}catch(e){showAlertCard(e.message,'Çizelge oluşturulamadı','error');return}
  if(old)old.status='restructured';
  const p={id:creditUID('credit'),kind:old?'restructure':'loan',name,lender:bank,paymentAccount:account,initialPrincipal:creditRound(principal),installmentAmount:creditRound(payment),installmentCount:count,schedule,source:'manual',status:'active',createdAt:new Date().toISOString(),restructuredFrom:old?String(old.id):null,estimatedBreakdown:!(rate>0)};
  creditPlans().push(p);creditReminder(p);save();m.remove();page='creditCenter';render(true);toast(old?'Yeni yapılandırma planı oluşturuldu.':'Kredi ödeme çizelgesi oluşturuldu.');
 };m.onclick=e=>{if(e.target===m)m.remove()};
}
function showCreditCardPlanModal(){
 const cards=creditCards().filter(name=>{const account=(data.accounts||[]).find(item=>String(item.name)===String(name));return !!account&&!isAccountClosed(account)}),accounts=creditPayAccounts();if(!cards.length||!accounts.length){showAlertCard('Kredi kartı ve Nakit/Banka hesabı oluştur.','Hesap gerekli','error');return}
 const today=localDateISO(),html='<div class="settings-modal" id="creditCardPlanModal"><div class="settings-modal-card credit-editor-card"><h3>Kart alışveriş taksiti ekle</h3><label>Alışveriş açıklaması</label><input id="creditCardName" class="field" placeholder="Telefon, beyaz eşya"><div class="credit-form-grid"><div><label>Toplam tutar</label><input id="creditCardTotal" class="field" inputmode="decimal" placeholder="12000"></div><div><label>Taksit sayısı</label><input id="creditCardCount" type="number" class="field" min="1" max="120" value="6"></div></div><label>Kredi kartı hesabı</label><select id="creditCardAccount" class="field">'+creditOptions(cards,cards[0])+'</select><label>İlk hesap kesim tarihi</label><input id="creditCardStatement" type="date" class="field" value="'+today+'"><label>İlk son ödeme tarihi</label><input id="creditCardDue" type="date" class="field" value="'+creditMonth(today,1)+'"><label>Ödeme hesabı</label><select id="creditCardPayment" class="field">'+creditOptions(accounts,accounts.includes('Banka')?'Banka':accounts[0])+'</select><label class="credit-checkbox"><input id="creditCardRecord" type="checkbox" checked> Alışverişi karta bir kez gider olarak kaydet</label><p class="credit-form-hint">Kart borcu ilk alışverişte artar. Sonraki taksit ödemeleri bankadan karta transfer edilir; ikinci kez gider yazılmaz.</p><div class="expected-income-modal-actions"><button id="creditCardCancel" type="button" class="secondary">Vazgeç</button><button id="creditCardSave" type="button" class="primary">Planı oluştur</button></div></div></div>';
 document.body.insertAdjacentHTML('beforeend',html);const m=document.getElementById('creditCardPlanModal');m.querySelector('#creditCardCancel').onclick=()=>m.remove();
 m.querySelector('#creditCardSave').onclick=()=>{
  const name=m.querySelector('#creditCardName').value.trim(),total=parseMoneyExpression(m.querySelector('#creditCardTotal').value),count=Number(m.querySelector('#creditCardCount').value),card=m.querySelector('#creditCardAccount').value,account=m.querySelector('#creditCardPayment').value,statement=creditDate(m.querySelector('#creditCardStatement').value),due=creditDate(m.querySelector('#creditCardDue').value);
  if(!name||!Number.isFinite(total)||total<=0||!Number.isInteger(count)||count<1||count>120||!statement||!due){showAlertCard('Açıklama, tutar, taksit sayısı ve tarihleri kontrol et.','Eksik bilgi','error');return}
  const part=creditRound(total/count),schedule=[];for(let i=0;i<count;i++){const amount=i===count-1?creditRound(total-part*(count-1)):part;schedule.push({id:creditUID('installment'),number:i+1,statementDate:creditMonth(statement,i),dueDate:creditMonth(due,i),amount,principal:amount,payments:[],status:'planned'})}
  const p={id:creditUID('credit'),kind:'cardPurchase',name,lender:'Kart alışverişi',cardAccount:card,paymentAccount:account,totalAmount:total,installmentCount:count,schedule,source:'manual',status:'active',createdAt:new Date().toISOString()};
  if(m.querySelector('#creditCardRecord').checked){const tx=creditUID('tx');p.purchaseTransactionId=tx;data.transactions.unshift({id:tx,type:'expense',name,category:'Alışveriş',amount:-creditRound(total),date:localDateISO(),time:new Date().toLocaleTimeString('tr-TR',{hour:'2-digit',minute:'2-digit'}),account:card,creditPlanId:String(p.id),creditPurchase:true})}
  creditPlans().push(p);creditReminder(p);save();m.remove();page='creditCenter';render(true);toast('Kart taksit çizelgesi oluşturuldu.');
 };m.onclick=e=>{if(e.target===m)m.remove()};
}
function showCreditStatementModal(){
 const cards=creditCards(),accounts=creditPayAccounts();if(!cards.length||!accounts.length){showAlertCard('Kredi kartı ve Nakit/Banka hesabı oluştur.','Hesap gerekli','error');return}
 const today=localDateISO(),html='<div class="settings-modal" id="creditStatementModal"><div class="settings-modal-card credit-editor-card"><h3>Kredi kartı ekstresi ekle</h3><label>Ekstre dönemi</label><input id="creditStatementName" class="field" placeholder="Aralık 2026 ekstresi"><label>Kart</label><select id="creditStatementCard" class="field">'+creditOptions(cards,cards[0])+'</select><label>Ekstre tutarı</label><input id="creditStatementAmount" class="field" inputmode="decimal" placeholder="0"><label>Asgari ödeme</label><input id="creditStatementMinimum" class="field" inputmode="decimal" placeholder="İsteğe bağlı"><label>Hesap kesim tarihi</label><input id="creditStatementDate" class="field" type="date" value="'+today+'"><label>Son ödeme tarihi</label><input id="creditStatementDue" class="field" type="date" value="'+creditMonth(today,1)+'"><label>Ödeme hesabı</label><select id="creditStatementPayment" class="field">'+creditOptions(accounts,accounts.includes('Banka')?'Banka':accounts[0])+'</select><p class="credit-form-hint">Bu çizelge mevcut kart borcunu ikinci kez artırmaz; ödeme bankadan karta transfer olur.</p><div class="expected-income-modal-actions"><button id="creditStatementCancel" type="button" class="secondary">Vazgeç</button><button id="creditStatementSave" type="button" class="primary">Kaydet</button></div></div></div>';
 document.body.insertAdjacentHTML('beforeend',html);const m=document.getElementById('creditStatementModal');m.querySelector('#creditStatementCancel').onclick=()=>m.remove();
 m.querySelector('#creditStatementSave').onclick=()=>{
  const amount=parseMoneyExpression(m.querySelector('#creditStatementAmount').value),min=parseMoneyExpression(m.querySelector('#creditStatementMinimum').value||'0'),statement=creditDate(m.querySelector('#creditStatementDate').value),due=creditDate(m.querySelector('#creditStatementDue').value);
  if(!Number.isFinite(amount)||amount<=0||!statement||!due||due<statement){showAlertCard('Ekstre tutarı ve tarihleri kontrol et.','Eksik bilgi','error');return}
  const p={id:creditUID('credit'),kind:'cardStatement',name:m.querySelector('#creditStatementName').value.trim()||'Kart ekstresi',cardAccount:m.querySelector('#creditStatementCard').value,paymentAccount:m.querySelector('#creditStatementPayment').value,schedule:[{id:creditUID('installment'),number:1,statementDate:statement,dueDate:due,amount,minimumAmount:Number.isFinite(min)&&min>0?min:0,payments:[]}],source:'manual',status:'active',createdAt:new Date().toISOString()};
  creditPlans().push(p);creditReminder(p);save();m.remove();page='creditCenter';render(true);toast('Ekstre çizelgesi kaydedildi.');
 };m.onclick=e=>{if(e.target===m)m.remove()};
}
function showCreditPaymentModal(planId,rowId){
 const p=creditPlans().find(x=>String(x.id)===String(planId));if(!p)return;const row=creditRows(p).find(x=>String(x.id)===String(rowId));if(!row)return;
 const left=creditDue(row),accounts=creditPayAccounts();if(left<=0.009)return;if(!accounts.length){showAlertCard('Ödeme için Nakit/Banka hesabı oluştur.','Hesap gerekli','error');return}
 const selected=accounts.includes(p.paymentAccount)?p.paymentAccount:accounts.includes('Banka')?'Banka':accounts[0];
 const html='<div class="settings-modal" id="creditPaymentModal"><div class="settings-modal-card credit-editor-card"><h3>'+(creditLoan(p)?'Kredi taksiti öde':'Kart taksiti / ekstresi öde')+'</h3><p>'+esc(p.name||'Ödeme planı')+' · '+Number(row.number||1)+'. dönem</p><div class="credit-payment-due"><small>Kalan tutar</small><strong>'+money(left)+'</strong><span>Vade: '+creditDateText(row.dueDate)+'</span></div><label>Ödenen tutar</label><input id="creditPaymentAmount" class="field" inputmode="decimal" value="'+String(left).replace('.',',')+'"><label>Gerçek ödeme tarihi</label><input id="creditPaymentDate" type="date" class="field" value="'+localDateISO()+'" max="'+localDateISO()+'"><label>Ödeme hesabı</label><select id="creditPaymentAccount" class="field">'+creditOptions(accounts,selected)+'</select><p class="credit-form-hint">'+(creditLoan(p)?'Ödeme banka hesabından nakit çıkışı olarak kaydedilir; kalan kredi anaparası ayrıca azalır.':'Ödeme bankadan kredi kartına transfer olur ve kart borcunu azaltır; ikinci gider oluşmaz.')+'</p><div class="expected-income-modal-actions"><button id="creditPaymentCancel" type="button" class="secondary">Vazgeç</button><button id="creditPaymentSave" type="button" class="primary">Ödemeyi kaydet</button></div></div></div>';
 document.body.insertAdjacentHTML('beforeend',html);const m=document.getElementById('creditPaymentModal');m.querySelector('#creditPaymentCancel').onclick=()=>m.remove();
 m.querySelector('#creditPaymentSave').onclick=()=>{
  const amount=parseMoneyExpression(m.querySelector('#creditPaymentAmount').value),date=creditDate(m.querySelector('#creditPaymentDate').value),account=m.querySelector('#creditPaymentAccount').value;
  if(!Number.isFinite(amount)||amount<=0||amount>left+0.01||!date||date>localDateISO()||!accounts.includes(account)){showAlertCard('Ödenen tutar, tarih ve hesabı kontrol et.','Geçersiz ödeme','error');return}
  if(!creditLoan(p)&&!creditCards().includes(String(p.cardAccount||''))){showAlertCard('Bu planın kart hesabı bulunamadı.','Kart hesabı gerekli','error');return}
  const ratio=Math.min(1,amount/Math.max(0.01,left)),past=row.payments||[],principalLeft=Math.max(0,Number(row.principal||0)-past.reduce((s,x)=>s+Number(x.principalPaid||0),0)),interestLeft=Math.max(0,Number(row.interest||0)-past.reduce((s,x)=>s+Number(x.interestPaid||0),0)),kkdfLeft=Math.max(0,Number(row.kkdf||0)-past.reduce((s,x)=>s+Number(x.kkdfPaid||0),0)),bsmvLeft=Math.max(0,Number(row.bsmv||0)-past.reduce((s,x)=>s+Number(x.bsmvPaid||0),0));
  const paymentId=creditUID('payment'),time=new Date().toLocaleTimeString('tr-TR',{hour:'2-digit',minute:'2-digit'}),transactionIds=[];
  const principalPaid=creditLoan(p)?creditRound(principalLeft*ratio):0,interestPaid=creditLoan(p)?creditRound(interestLeft*ratio):0,kkdfPaid=creditLoan(p)?creditRound(kkdfLeft*ratio):0,bsmvPaid=creditLoan(p)?creditRound(bsmvLeft*ratio):0;
  if(creditLoan(p)){
   // Anapara kredi yükümlülüğünü azaltır; yalnızca faiz/vergi/kalan finansman maliyeti gider olur.
   if(principalPaid>0.009){const principalTx=creditUID('tx');transactionIds.push(principalTx);data.transactions.unshift({id:principalTx,type:'debt',name:(p.name||'Kredi')+' · '+row.number+'. taksit · Anapara',category:'Kredi Anaparası',amount:-principalPaid,date,time,account,person:p.name||p.lender||'Kredi',debtTypeLabel:'Kredi anapara azaltımı',creditPlanId:String(p.id),creditInstallmentId:String(row.id),creditPaymentKind:'loanPrincipal'});}
   const financeCost=creditRound(Math.max(0,amount-principalPaid));
   if(financeCost>0.009){const costTx=creditUID('tx');transactionIds.push(costTx);data.transactions.unshift({id:costTx,type:'expense',name:(p.name||'Kredi')+' · '+row.number+'. taksit · Faiz ve masraflar',category:'Finansman Maliyeti',amount:-financeCost,date,time,account,creditPlanId:String(p.id),creditInstallmentId:String(row.id),creditPaymentKind:'loanCost'});}
   if(!transactionIds.length){const zeroTx=creditUID('tx');transactionIds.push(zeroTx);data.transactions.unshift({id:zeroTx,type:'expense',name:(p.name||'Kredi')+' · '+row.number+'. taksit',category:'Finansman Maliyeti',amount:-creditRound(amount),date,time,account,creditPlanId:String(p.id),creditInstallmentId:String(row.id),creditPaymentKind:'loanCost'});}
  }else{
   const cardTx=creditUID('tx');transactionIds.push(cardTx);data.transactions.unshift({id:cardTx,type:'transfer',name:(p.name||'Kart ödemesi')+' · '+row.number+'. dönem',category:'Transfer',amount:0,transferAmount:creditRound(amount),date,time,account:p.cardAccount,fromAccount:account,toAccount:p.cardAccount,creditPlanId:String(p.id),creditInstallmentId:String(row.id),creditPaymentKind:'card'});
  }
  row.payments=Array.isArray(row.payments)?row.payments:[];row.payments.push({id:paymentId,amount:creditRound(amount),date,transactionId:transactionIds[0],transactionIds,account,principalPaid,interestPaid,kkdfPaid,bsmvPaid,estimatedCost:creditLoan(p)?creditRound(Math.max(0,amount-principalPaid-interestPaid-kkdfPaid-bsmvPaid)):0});
  row.status=creditDue(row)<=0.009?'paid':'partial';if(creditRows(p).every(r=>creditDue(r)<=0.009)&&(!creditLoan(p)||creditLoanPrincipalAsOf(p,date)<=0.009))p.status='completed';
  creditReminder(p);save();m.remove();page='creditCenter';render(true);toast(creditLoan(p)?'Kredi taksiti kaydedildi.':'Kart ödemesi transfer olarak kaydedildi.');
 };m.onclick=e=>{if(e.target===m)m.remove()};

}
function showCreditCurrentDebtPaymentModal(){
 const balances=computedAccountBalances(),accounts=creditPayAccounts();
 const cards=creditCards().filter(name=>{
  const card=(data.accounts||[]).find(a=>String(a.name)===String(name));
  return card&&!isAccountClosed(card)&&creditDebtCore(Number(balances[name]||0),Math.max(0,Number(card.creditLimit)||0))>0.009;
 });
 if(!cards.length){showAlertCard('Ödenecek mevcut kart borcu bulunmuyor.','Kart borcu yok','info');return}
 if(!accounts.length){showAlertCard('Ödeme için Nakit veya Banka hesabı oluştur.','Hesap gerekli','error');return}
 const debtOf=name=>{
  const card=(data.accounts||[]).find(a=>String(a.name)===String(name));
  return creditRound(creditDebtCore(Number(computedAccountBalances()[name]||0),Math.max(0,Number(card?.creditLimit)||0)));
 };
 const firstCard=cards[0],firstDebt=debtOf(firstCard),today=localDateISO();
 const defaultAccount=accounts.includes('Banka')?'Banka':accounts[0];
 const html='<div class="settings-modal" id="creditCurrentDebtModal"><div class="settings-modal-card credit-editor-card"><h3>Kredi kartı borcu öde</h3><p>Güncel kart borcunu Nakit veya Banka hesabından kapat.</p><label>Kredi kartı</label><select id="creditCurrentCard" class="field">'+creditOptions(cards,firstCard)+'</select><div class="credit-payment-due"><small>Güncel ödenmemiş borç</small><strong id="creditCurrentDebtValue">'+money(firstDebt)+'</strong><span>Ödeme kadar kart borcu azalır.</span></div><label>Ödeme tutarı</label><input id="creditCurrentAmount" class="field" inputmode="decimal" value="'+String(firstDebt).replace('.',',')+'"><label>Ödeme hesabı</label><select id="creditCurrentAccount" class="field">'+creditOptions(accounts,defaultAccount)+'</select><label>Ödeme tarihi</label><input id="creditCurrentDate" class="field" type="date" value="'+today+'" max="'+today+'"><p class="credit-form-hint">Bu işlem gider değildir; seçilen hesaptan karta transfer kaydı oluşturur. Net bakiye ikinci kez düşmez. Kayıtlı ekstre planı varsa ödeme o planın kalanına da işlenir.</p><div class="expected-income-modal-actions"><button id="creditCurrentCancel" type="button" class="secondary">Vazgeç</button><button id="creditCurrentSave" type="button" class="primary">Ödemeyi gerçekleştir</button></div></div></div>';
 document.body.insertAdjacentHTML('beforeend',html);
 const m=document.getElementById('creditCurrentDebtModal'),cardField=m.querySelector('#creditCurrentCard'),amountField=m.querySelector('#creditCurrentAmount'),debtValue=m.querySelector('#creditCurrentDebtValue');
 m.querySelector('#creditCurrentCancel').onclick=()=>m.remove();
 cardField.onchange=()=>{const value=debtOf(cardField.value);debtValue.textContent=money(value);amountField.value=String(value).replace('.',',')};
 m.querySelector('#creditCurrentSave').onclick=()=>{
  const card=cardField.value,account=m.querySelector('#creditCurrentAccount').value,date=creditDate(m.querySelector('#creditCurrentDate').value),amount=parseMoneyExpression(amountField.value);
  const latestBalances=computedAccountBalances(),selectedCard=(data.accounts||[]).find(a=>String(a.name)===String(card));
  const debt=selectedCard?creditRound(creditDebtCore(Number(latestBalances[card]||0),Math.max(0,Number(selectedCard.creditLimit)||0))):0;
  if(!selectedCard||!cards.includes(card)||!accounts.includes(account)||!date||date>today||!Number.isFinite(amount)||amount<=0){showAlertCard('Kartı, ödeme hesabını, tarihi ve tutarı kontrol et.','Geçersiz ödeme','error');return}
  if(amount>debt+0.009){showAlertCard('Ödeme tutarı güncel kart borcunu aşamaz. Kalan borç: '+money(debt),'Tutar fazla','error');return}
  const sourceAfter=creditRound(Number(latestBalances[account]||0)-amount);
  const commit=()=>{
   let remaining=creditRound(amount),created=0;
   const paymentBatchId=creditUID('cardpayment');
   const statementPlans=creditPlans().filter(plan=>plan&&plan.kind==='cardStatement'&&plan.status==='active'&&String(plan.cardAccount||'')===String(card));
   const rows=statementPlans.flatMap(plan=>creditRows(plan).filter(row=>creditDue(row)>0.009).map(row=>({plan,row}))).sort((a,b)=>String(a.row.dueDate||'').localeCompare(String(b.row.dueDate||'')));
   const time=new Date().toLocaleTimeString('tr-TR',{hour:'2-digit',minute:'2-digit'});
   const addTransfer=(value,plan,row)=>{
    const txId=creditUID('tx'),tx={id:txId,type:'transfer',name:card+' borç ödemesi',category:'Transfer',amount:0,transferAmount:creditRound(value),date,time,account:card,fromAccount:account,toAccount:card,creditCardDebtPayment:true,creditCardPaymentBatchId:paymentBatchId};
    if(plan&&row){tx.creditPlanId=String(plan.id);tx.creditInstallmentId=String(row.id);tx.creditPaymentKind='card';row.payments=Array.isArray(row.payments)?row.payments:[];row.payments.push({id:creditUID('payment'),amount:creditRound(value),date,transactionId:txId,transactionIds:[txId],account,principalPaid:0,interestPaid:0,kkdfPaid:0,bsmvPaid:0,estimatedCost:0,batchId:paymentBatchId});row.status=creditDue(row)<=0.009?'paid':'partial';}
    data.transactions.unshift(tx);created++;
   };
   rows.forEach(({plan,row})=>{
    if(remaining<=0.009)return;
    const part=creditRound(Math.min(remaining,creditDue(row)));
    if(part<=0.009)return;
    addTransfer(part,plan,row);remaining=creditRound(remaining-part);
    if(creditRows(plan).every(item=>creditDue(item)<=0.009))plan.status='completed';
    creditReminder(plan);
   });
   if(remaining>0.009)addTransfer(remaining,null,null);
   save();m.remove();page='creditCenter';render(true);
   toast(money(amount)+' kart borcu ödemesi kaydedildi. '+(created>1?'Ödeme ekstre planlarına dağıtıldı.':''));
  };
  if(sourceAfter<-.009){showBalanceWarning(account+' hesabının ödeme sonrası bakiyesi '+money(sourceAfter)+' olacak. Devam etmek istiyor musun?',commit,'Ödeme hesabı eksiye düşecek');return}
  commit();
 };
 m.onclick=e=>{if(e.target===m)m.remove()};
}
function creditCardPaymentGroup(tx){
 const batchId=String(tx&&tx.creditCardPaymentBatchId||'');
 if(batchId)return (data.transactions||[]).filter(item=>item.creditCardDebtPayment&&String(item.creditCardPaymentBatchId||'')===batchId);
 // Backward compatibility: earlier builds split one payment over several statement rows
 // but did not persist a batch ID. Group only matching same-minute transfer fragments.
 const legacy=(data.transactions||[]).filter(item=>item.creditCardDebtPayment&&!item.creditCardPaymentBatchId&&String(item.date||'')===String(tx.date||'')&&String(item.time||'')===String(tx.time||'')&&String(item.name||'')===String(tx.name||'')&&String(item.fromAccount||'')===String(tx.fromAccount||'')&&String(item.toAccount||'')===String(tx.toAccount||''));
 return legacy.length?legacy:[tx];
}
function showCreditCardDebtPaymentDetail(tx){
 const state=creditCardPaymentCancellationState(tx),group=state.group;
 const amount=creditRound(group.reduce((sum,item)=>sum+Math.abs(Number(transferAmountOf(item))||0),0));
 const reversedAmount=creditRound(state.reversals.reduce((sum,item)=>sum+Math.abs(Number(transferAmountOf(item))||0),0));
 const netEffect=creditRound(amount-reversedAmount),accounts=transferAccountsOf(tx),cancelled=state.cancelled;
 const reverseDates=[...new Set(state.reversals.map(item=>String(item.date||'')).filter(Boolean))];
 const cancellationBreakdown=state.reversals.length?'<div class="credit-cancelled-breakdown"><div><span>İlk ödeme</span><b>'+money(amount)+'</b></div><div><span>İptal / ters transfer</span><b>'+money(reversedAmount)+'</b></div><div class="net"><span>Net bakiye etkisi</span><b>'+money(netEffect)+'</b></div><small>İptal tarihi: '+esc(reverseDates.join(', ')||'—')+'</small></div>':'';
 const action=cancelled?'<p class="credit-form-hint">Bu ödeme iptal edildi. Orijinal ödeme ve ters transfer geçmişte birlikte korunuyor; Gider kaydı oluşturulmadı.</p>':'<div class="tx-modal-actions"><button class="tx-delete-btn" id="creditCardDebtCancel" type="button">'+sicon('undo')+' Ödemeyi iptal et</button></div>';
 const modal=document.createElement('div');modal.className='tx-detail-modal';modal.id='creditCardDebtPaymentDetail';
 modal.innerHTML='<div class="tx-modal-card"><div class="tx-modal-head"><span class="tx-modal-icon">'+sicon('card')+'</span><div><h3>Kredi kartı borç ödemesi</h3><p>'+esc(tx.date||'')+' · '+esc(tx.time||'')+'</p></div><button class="tx-close" id="creditCardDebtClose" type="button">×</button></div><div class="tx-detail-amount transfer">'+money(amount)+'</div><div class="tx-detail-grid"><div class="tx-detail-cell"><small>Kaynak hesap</small><b>'+esc(accounts.from||'—')+'</b></div><div class="tx-detail-cell"><small>Kredi kartı</small><b>'+esc(accounts.to||tx.account||'—')+'</b></div><div class="tx-detail-cell"><small>İşlem</small><b>Gider değil · Transfer</b></div><div class="tx-detail-cell"><small>Durum</small><b>'+ (cancelled?'İptal edildi':'Ödendi')+'</b></div><div class="tx-detail-cell"><small>Bağlı ekstre satırı</small><b>'+group.filter(item=>item.creditPlanId!=null).length+'</b></div></div>'+cancellationBreakdown+action+'</div>';
 document.body.appendChild(modal);
 const close=()=>modal.remove();modal.querySelector('#creditCardDebtClose').onclick=close;modal.onclick=e=>{if(e.target===modal)close()};
 const cancel=modal.querySelector('#creditCardDebtCancel');if(cancel)cancel.onclick=()=>{close();showTransactionDelete(tx.id)};
}
async function cancelCreditCardDebtPayment(id){
 const selected=findTx(id);if(!selected||!selected.creditCardDebtPayment)return;
 const group=creditCardPaymentGroup(selected);
 const activeGroup=group.filter(item=>!item.creditCardDebtPaymentCancelled&&
  !(data.transactions||[]).some(candidate=>candidate.creditCardDebtPaymentReversal&&String(candidate.reversesCreditCardPaymentTransactionId||'')===String(item.id)));
 if(!activeGroup.length){showAlertCard('Bu ödeme daha önce iptal edilmiş.','İşlem zaten iptal edildi','info');return}
 const invalidTransfer=activeGroup.some(item=>{const pair=transferAccountsOf(item);return !(transferAmountOf(item)>0)||!pair.from||!pair.to||pair.from===pair.to});
 if(invalidTransfer){showAlertCard('Ödeme tutarı veya hesap bağlantısı doğrulanamadı. Hiçbir kayıt değiştirilmedi.','İptal edilemedi','error');return}
 const activeIds=new Set(activeGroup.map(item=>String(item.id)));
 const batchId=String(selected.creditCardPaymentBatchId||'');
 const touchedPlans=new Set();
 (data.creditPlans||[]).forEach(plan=>{
  creditRows(plan).forEach(row=>{
   const payments=Array.isArray(row.payments)?row.payments:[];
   const kept=[];
   let changed=false;
   payments.forEach(payment=>{
    const paymentIds=(Array.isArray(payment.transactionIds)&&payment.transactionIds.length?payment.transactionIds:[payment.transactionId]).filter(value=>value!=null).map(String);
    const belongs=(batchId&&String(payment.batchId||'')===batchId)||paymentIds.some(value=>activeIds.has(value));
    if(belongs){changed=true;}else kept.push(payment);
   });
   if(changed){row.payments=kept;row.status=creditDue(row)<=0.009?'paid':creditPaid(row)>0.009?'partial':'planned';touchedPlans.add(plan);}
  });
  if(touchedPlans.has(plan)){
   if(plan.status==='completed'&&creditRows(plan).some(row=>creditDue(row)>0.009))plan.status='active';
   creditReminder(plan);
  }
 });
 const now=localDateISO(),time=new Date().toLocaleTimeString('tr-TR',{hour:'2-digit',minute:'2-digit'});
 const reversals=[];
 activeGroup.forEach(original=>{
  const accounts=transferAccountsOf(original),amount=creditRound(transferAmountOf(original));
  if(!(amount>0)||!accounts.from||!accounts.to||accounts.from===accounts.to)return;
  const reversalId=creditUID('tx');
  const reversal={id:reversalId,type:'transfer',name:'İptal · '+String(original.name||'Kredi kartı borç ödemesi'),category:'Transfer',amount:0,transferAmount:amount,date:now,time,account:accounts.from,fromAccount:accounts.to,toAccount:accounts.from,creditCardDebtPaymentReversal:true,reversesCreditCardPaymentTransactionId:String(original.id),creditCardDebtPaymentBatchId:original.creditCardPaymentBatchId||null,createdAt:new Date().toISOString()};
  original.creditCardDebtPaymentCancelled=true;
  original.creditCardDebtPaymentCancelledAt=new Date().toISOString();
  original.creditCardDebtPaymentCancellationId=reversalId;
  data.transactions.unshift(reversal);reversals.push(reversal);
 });
 if(!reversals.length){showAlertCard('Ödeme hareketinin kaynak ve hedef hesapları doğrulanamadı. Kayıt değiştirilmedi.','İptal edilemedi','error');return}
 save();render(true);
 const amount=creditRound(reversals.reduce((sum,item)=>sum+Math.abs(Number(transferAmountOf(item))||0),0));
 const cloud=window.DengeCloud&&window.DengeCloud.getStatus?window.DengeCloud.getStatus():null;
 if(!cloud||!cloud.userId){toast(money(amount)+' ödeme iptal kaydı oluşturuldu. Bakiyeler geri alındı; gider eklenmedi. Cloud eşitlemesi için giriş yapmalısın.');return}
 if(!navigator.onLine){toast(money(amount)+' ödeme iptal kaydı oluşturuldu. Bakiyeler geri alındı; internet gelince Cloud ile eşitlenecek.');return}
 try{
  await window.DengeCloud.syncNow();updateCloudPanel();
  toast(money(amount)+' kart borcu ödemesi iptal edildi. Ters transfer kaydedildi; ekstre planı geri açıldı, gider oluşturulmadı.');
 }catch(error){
  updateCloudPanel();
  const detail=window.DengeCloud&&window.DengeCloud.getLocalizedError?window.DengeCloud.getLocalizedError(error):(error&&error.message?error.message:'');
  showAlertCard('Ödeme iptali kaydedildi ve yerel bakiyeler geri alındı; Cloud eşitlemesi tamamlanamadı.'+(detail?' '+detail:''),'Denge Cloud','error');
 }
}
function deleteCreditPaymentTransaction(id){
 const tx=data.transactions.find(x=>String(x.id)===String(id)&&x.creditPlanId!=null);if(!tx)return;
 const p=creditPlans().find(x=>String(x.id)===String(tx.creditPlanId)),row=p&&creditRows(p).find(x=>String(x.id)===String(tx.creditInstallmentId));
 let linkedIds=[String(id)];
 if(row){
  const payment=(row.payments||[]).find(x=>String(x.transactionId)===String(id)||(Array.isArray(x.transactionIds)&&x.transactionIds.some(txId=>String(txId)===String(id))));
  if(payment){linkedIds=(Array.isArray(payment.transactionIds)&&payment.transactionIds.length?payment.transactionIds:[payment.transactionId||id]).map(String);row.payments=row.payments.filter(x=>x!==payment);}
  row.status=creditDue(row)<=0.009?'paid':creditPaid(row)>0.009?'partial':'planned';if(p.status==='completed')p.status='active';creditReminder(p);
 }
 if(typeof markTransactionDeleted==='function')linkedIds.forEach(txId=>markTransactionDeleted(txId));
 data.transactions=data.transactions.filter(x=>!linkedIds.includes(String(x.id)));save();page='creditCenter';render(true);toast('Ödeme hareketleri silindi; taksit yeniden açıldı.');
}
function showCreditPaymentDetail(tx){
 const p=creditPlans().find(x=>String(x.id)===String(tx.creditPlanId)),row=p&&creditRows(p).find(x=>String(x.id)===String(tx.creditInstallmentId));if(!p||!row)return;
 const payment=(row.payments||[]).find(x=>String(x.transactionId)===String(tx.id)||(Array.isArray(x.transactionIds)&&x.transactionIds.some(id=>String(id)===String(tx.id))));
 const amount=payment?Number(payment.amount||0):Math.abs(Number(tx.type==='transfer'?tx.transferAmount:tx.amount)||0);
 const m=document.createElement('div');m.className='tx-detail-modal';m.innerHTML='<div class="tx-modal-card"><div class="tx-modal-head"><span class="tx-modal-icon">'+sicon('calendar')+'</span><div><h3>'+esc(tx.name||'Finansman ödemesi')+'</h3><p>'+esc(tx.date||'')+' · '+esc(tx.account||'')+'</p></div><button class="tx-close" type="button">×</button></div><div class="tx-detail-amount">'+money(amount)+'</div><div class="tx-detail-grid"><div class="tx-detail-cell"><small>Plan</small><b>'+esc(p.name||'Kredi / kart')+'</b></div><div class="tx-detail-cell"><small>Dönem</small><b>'+Number(row.number||1)+'. taksit</b></div><div class="tx-detail-cell"><small>Anapara payı</small><b>'+money(payment?.principalPaid||0)+'</b></div><div class="tx-detail-cell"><small>Faiz ve vergiler</small><b>'+money((Number(payment?.interestPaid)||0)+(Number(payment?.kkdfPaid)||0)+(Number(payment?.bsmvPaid)||0)+(Number(payment?.estimatedCost)||0))+'</b></div></div><div class="tx-modal-actions"><button class="tx-delete-btn" id="creditDeletePayment">Ödeme hareketini sil</button></div></div>';
 document.body.appendChild(m);const close=()=>m.remove();m.querySelector('.tx-close').onclick=close;m.onclick=e=>{if(e.target===m)close()};m.querySelector('#creditDeletePayment').onclick=()=>{const w=document.createElement('div');w.className='alert-card-wrap';w.innerHTML='<div class="alert-card"><h3>Ödeme hareketini sil?</h3><p>Taksit yeniden bekleyen duruma döner.</p><div class="alert-actions"><button class="alert-cancel">Vazgeç</button><button class="alert-danger">Sil</button></div></div>';document.body.appendChild(w);w.querySelector('.alert-cancel').onclick=()=>w.remove();w.querySelector('.alert-danger').onclick=()=>{w.remove();close();deleteCreditPaymentTransaction(tx.id)}};
}
function showCreditDeletePlan(id){
 const p=creditPlans().find(x=>String(x.id)===String(id));if(!p)return;if(data.transactions.some(t=>String(t.creditPlanId||'')===String(p.id)&&t.creditPaymentKind)){showAlertCard('Gerçekleşmiş ödemesi olan plan silinemez.','Plan korunuyor','error');return}
 const w=document.createElement('div');w.className='alert-card-wrap';w.innerHTML='<div class="alert-card"><h3>Planı sil?</h3><p>'+esc(p.name||'Ödeme planı')+' silinecek.</p><div class="alert-actions"><button class="alert-cancel">Vazgeç</button><button class="alert-danger">Sil</button></div></div>';document.body.appendChild(w);w.querySelector('.alert-cancel').onclick=()=>w.remove();w.querySelector('.alert-danger').onclick=()=>{w.remove();if(p.purchaseTransactionId){if(typeof markTransactionDeleted==='function')markTransactionDeleted(p.purchaseTransactionId);data.transactions=data.transactions.filter(t=>String(t.id)!==String(p.purchaseTransactionId))}data.creditPlans=data.creditPlans.filter(x=>String(x.id)!==String(p.id));data.reminders=(data.reminders||[]).filter(x=>String(x.id)!=='credit-plan-'+String(p.id));save();render(true);toast('Plan silindi.')};
}
function creditLoadScript(src,name){if(window[name])return Promise.resolve(window[name]);window.__creditScripts=window.__creditScripts||{};if(window.__creditScripts[src])return window.__creditScripts[src];window.__creditScripts[src]=new Promise((resolve,reject)=>{const e=document.createElement('script');e.src=src;e.async=true;e.onload=()=>window[name]?resolve(window[name]):reject(new Error('Dosya okuma aracı yüklenemedi.'));e.onerror=()=>reject(new Error('Dosya okuma aracı açılamadı. İnternet bağlantısını kontrol et.'));document.head.appendChild(e)});return window.__creditScripts[src]}
function creditGridRows(rows){
 let kind='',out=[],taxColumns=null;
 const normalizeHeader=value=>String(value??'').toLocaleLowerCase('tr-TR').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ı/g,'i').replace(/\s+/g,' ').trim();
 (rows||[]).forEach(row=>{
  if(!Array.isArray(row))return;
  const a=row.map(v=>v??''),headers=a.map(normalizeHeader),joined=headers.join(' ');
  const hasTaxHeaders=headers.some(v=>v==='asil borc')&&headers.some(v=>v==='gecikme zammı'||v==='gecikme zammi')&&headers.some(v=>v==='indirim')&&headers.some(v=>v==='taksit toplami'||v==='toplam');
  if(hasTaxHeaders){
   const exact=(...names)=>headers.findIndex(v=>names.includes(v));
   taxColumns={
    planId:exact('plan id'),
    office:exact('vergi dairesi'),
    taxType:exact('vergi turu'),
    taxPeriod:exact('vergi donemi'),
    documentNo:exact('belge no'),
    number:exact('taksit no','taksit'),
    date:exact('vade tarihi','vade'),
    principal:exact('asil borc'),
    delay:exact('gecikme zammi'),
    discount:exact('indirim'),
    amount:exact('taksit toplami','toplam')
   };
   if([taxColumns.number,taxColumns.date,taxColumns.principal,taxColumns.delay,taxColumns.discount,taxColumns.amount].every(i=>i>=0))kind='tax';
   return;
  }
  if(kind==='tax'&&taxColumns){
   const c=taxColumns,number=Number(a[c.number]),dueDate=creditDate(a[c.date]),principal=creditNumber(a[c.principal]),delay=creditNumber(a[c.delay]),discount=creditNumber(a[c.discount]),amount=creditNumber(a[c.amount]);
   if(Number.isInteger(number)&&number>0&&dueDate&&[principal,delay,discount,amount].every(Number.isFinite)&&amount>0&&principal>=0&&delay>=0&&discount>=0){
    out.push({kind:'tax',number,dueDate,principal:creditRound(principal),delay:creditRound(delay),discount:creditRound(discount),amount:creditRound(amount),
     planId:c.planId>=0?String(a[c.planId]??'').trim():'',
     taxOffice:c.office>=0?String(a[c.office]??'').trim():'',
     taxType:c.taxType>=0?String(a[c.taxType]??'').trim():'',
     taxPeriod:c.taxPeriod>=0?String(a[c.taxPeriod]??'').trim():'',
     documentNo:c.documentNo>=0?String(a[c.documentNo]??'').trim():''
    });
   }
   return;
  }
  if(!kind&&(joined.includes('kalan anapara')||joined.includes('taksit no')))kind='loan';
  if(!kind&&(joined.includes('hesap kesim')||joined.includes('son odeme tarihi')))kind='card';
  const dates=[];a.forEach((v,i)=>{const d=creditDate(v);if(d)dates.push({i,d})});if(!dates.length)return;
  const nums=[];for(let i=dates[0].i+1;i<a.length;i++){if(creditDate(a[i]))continue;const n=creditNumber(a[i]);if(Number.isFinite(n))nums.push(n)}
  if((kind==='loan'||(!kind&&nums.length>=5))&&nums.length>=5)out.push({kind:'loan',number:out.length+1,dueDate:dates[0].d,paidDate:dates[1]?.d||'',amount:nums[0],interest:nums[1],kkdf:nums[2],bsmv:nums[3],balanceAfter:nums[4]});else if((kind==='card'||(!kind&&dates.length>=2))&&dates.length>=2&&nums.length)out.push({kind:'card',number:out.length+1,statementDate:dates[0].d,dueDate:dates[1].d,amount:nums[0]});
 });
 if(kind==='tax'){
  const grouped=new Map();
  out.forEach(row=>{const key=row.planId||row.documentNo||row.taxOffice||'Vergi';const group=grouped.get(key)||{planId:row.planId,documentNo:row.documentNo,taxOffice:row.taxOffice,taxType:row.taxType,taxPeriod:row.taxPeriod,installmentCount:0,total:0};group.installmentCount++;group.total=creditRound(group.total+row.amount);grouped.set(key,group)});
  return {kind:'tax',rows:out,plans:Array.from(grouped.values())};
 }
 return {kind:kind||out[0]?.kind||'',rows:out};
}
function creditTextRows(text){
 const x=String(text||'').replace(/\r/g,''),low=x.toLocaleLowerCase('tr-TR'),normalized=low.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ı/g,'i'),out=[];
 const taxDocument=normalized.includes('borc taksitli detay listesi')||normalized.includes('vergi turu');
 const taxRowPattern=/(?<!\d)(\d{1,2})\s+(\d{8})\s+([\d.,]+)\s+([\d.,]+)\s+([\d.,]+)\s+([\d.,]+)(?!\d)/g;
 if(taxDocument){
  x.split(/\r?\n/).forEach(line=>{
   for(const match of line.matchAll(taxRowPattern)){
    const number=Number(match[1]),rawDate=match[2];
    const dueDate=creditDate(rawDate.slice(6,8)+'/'+rawDate.slice(4,6)+'/'+rawDate.slice(0,4));
    const values=match.slice(3,7).map(creditNumber);
    if(!Number.isInteger(number)||number<1||number>600||!dueDate||values.some(value=>!Number.isFinite(value)))continue;
    const [principal,delay,discount,amount]=values;
    if(amount<=0||principal<0||delay<0||discount<0)continue;
    out.push({kind:'tax',number,dueDate,principal:creditRound(principal),delay:creditRound(delay),discount:creditRound(discount),amount:creditRound(amount)});
   }
  });
  if(out.length)return {kind:'tax',rows:out};
 }
 const loanHint=/kalan anapara|krediler odeme plani|kredi odeme plani|odeme plani/.test(normalized);
 const cardHint=/hesap kesim tarihi|gelecek donem taksitleri|son odeme tarihi/.test(normalized);
 const datePattern=/\b(?:\d{4}-\d{1,2}-\d{1,2}|\d{1,2}[./-]\d{1,2}[./-]\d{4}|\d{8})\b/g;
 const numberPattern=/(?<![\d])(?:\d{1,3}(?:[ .]\d{3})+|\d+)(?:[,.]\d{1,2})?(?!\d)/g;
 const parseOcrNumber=value=>{
  let v=String(value??'').replace(/[^\d,.-]/g,'').trim();
  if(!v)return NaN;
  const comma=v.lastIndexOf(','),dot=v.lastIndexOf('.');
  if(comma>=0&&dot>=0){
   if(comma>dot)v=v.replace(/\./g,'').replace(',','.');
   else v=v.replace(/,/g,'');
  }else if(comma>=0){
   if(/,\d{1,2}$/.test(v))v=v.replace(',','.');else v=v.replace(/,/g,'');
  }else if(dot>=0&&/\.\d{3}$/.test(v)){
   v=v.replace(/\./g,'');
  }
  const n=Number(v);return Number.isFinite(n)?n:NaN;
 };
 x.split(/\r?\n/).forEach(line=>{
  const dates=Array.from(line.matchAll(datePattern)).map(m=>{
   const raw=m[0];
   if(/^\d{8}$/.test(raw))return creditDate(raw.slice(6,8)+'/'+raw.slice(4,6)+'/'+raw.slice(0,4));
   return creditDate(raw);
  }).filter(Boolean);
  if(!dates.length)return;
  const rowStart=/^\s*(\d{1,3})[.)]?\s+/.exec(line);
  if(!rowStart)return;
  const number=Number(rowStart[1]);
  if(!Number.isInteger(number)||number<1||number>600)return;
  const withoutDates=line.replace(datePattern,' ').replace(/^\s*\d{1,3}[.)]?\s+/,' ');
  const values=Array.from(withoutDates.matchAll(numberPattern)).map(m=>parseOcrNumber(m[0])).filter(Number.isFinite);
  if((loanHint||values.length>=5)&&values.length>=5){
   out.push({kind:'loan',number,dueDate:dates[0],paidDate:dates[1]||'',amount:creditRound(values[0]),interest:creditRound(values[1]),kkdf:creditRound(values[2]),bsmv:creditRound(values[3]),balanceAfter:creditRound(values[4])});
  }else if(cardHint&&dates.length>=2&&values.length){
   out.push({kind:'card',number:out.length+1,statementDate:dates[0],dueDate:dates[1],amount:creditRound(values[0])});
  }
 });
 const kind=out[0]?.kind||'';
 return {kind,rows:out.filter(row=>row.kind===kind)};
}
function creditDelimited(text){const lines=String(text||'').replace(/\r/g,'').split('\n').filter(x=>x.trim()),sep=lines[0]?.includes('\t')?'\t':lines[0]?.includes(';')?';':',';
 return lines.map(line=>{const a=[];let v='',q=false;for(let i=0;i<line.length;i++){const ch=line[i];if(ch==='"'){if(q&&line[i+1]==='"'){v+='"';i++}else q=!q}else if(ch===sep&&!q){a.push(v.trim());v=''}else v+=ch}a.push(v.trim());return a})}
function creditImportedPlan(parsed,meta){
 const rows=parsed.rows.slice().sort((a,b)=>String(a.dueDate).localeCompare(String(b.dueDate)));
 if(parsed.kind==='loan'){
  const schedule=rows.map((r,i)=>{const paid=creditDate(r.paidDate);return {id:creditUID('installment'),number:Number(r.number||i+1),dueDate:r.dueDate,amount:creditRound(r.amount),principal:creditRound(Math.max(0,r.amount-r.interest-r.kkdf-r.bsmv)),interest:creditRound(r.interest),kkdf:creditRound(r.kkdf),bsmv:creditRound(r.bsmv),balanceAfter:creditRound(r.balanceAfter),status:paid&&paid<=localDateISO()?'paid':'planned',importedPaidDate:paid&&paid<=localDateISO()?paid:null,importedPaidAmount:paid&&paid<=localDateISO()?creditRound(r.amount):0,payments:[]}});
  const first=schedule[0],initial=creditRound(Number(first.balanceAfter||0)+Number(first.principal||0));return {id:creditUID('credit'),kind:'loan',name:meta.name||'Banka kredisi ödeme planı',lender:meta.lender||'Banka',paymentAccount:meta.paymentAccount,initialPrincipal:initial,installmentAmount:first.amount,installmentCount:schedule.length,schedule,source:meta.source,sourceFile:meta.file,sourceFingerprint:meta.fingerprint,status:'active',createdAt:new Date().toISOString()};
 }
 const schedule=rows.map((r,i)=>({id:creditUID('installment'),number:Number(r.number||i+1),statementDate:r.statementDate,dueDate:r.dueDate,amount:creditRound(r.amount),status:'planned',payments:[]}));
 return {id:creditUID('credit'),kind:'cardSchedule',name:meta.name||'Kredi kartı gelecek dönem taksitleri',lender:meta.lender||'Kredi kartı',cardAccount:meta.cardAccount,paymentAccount:meta.paymentAccount,installmentCount:schedule.length,schedule,source:meta.source,sourceFile:meta.file,sourceFingerprint:meta.fingerprint,status:'active',createdAt:new Date().toISOString()};
}
function showCreditImportModal(){
 const cards=creditCards(),accounts=creditPayAccounts(),html='<div class="settings-modal" id="creditImportModal"><div class="settings-modal-card credit-editor-card"><h3>PDF / Excel ödeme planı aktar</h3><label>PDF / Excel / CSV dosyası</label><input id="creditImportFile" type="file" class="field" accept=".pdf,.xlsx,.xls,.csv,.txt"><label>Veya tabloyu yapıştır</label><textarea id="creditImportPaste" class="field" rows="4" placeholder="Taksit no · Vade · Taksit tutarı · Faiz · KKDF · BSMV · Kalan anapara"></textarea><button class="credit-import-read" id="creditImportRead" type="button">Tabloyu oku</button><div id="creditImportStatus" class="credit-form-hint">PDF/Excel dosyaları cihaz üzerinde işlenir; dosyanın kendisi sunucuya gönderilmez. Okuyucu kütüphanesi ilk kullanımda internetten yüklenir.</div><div id="creditImportPreview" hidden></div><div id="creditImportFields" hidden><label>Plan adı</label><input id="creditImportName" class="field" placeholder="Ödeme planı"><label>Banka / kart</label><input id="creditImportLender" class="field"><div id="creditImportLoanFields"><label>Kredi ödeme hesabı</label><select id="creditImportLoanAccount" class="field">'+creditOptions(accounts,accounts.includes('Banka')?'Banka':accounts[0]||'')+'</select></div><div id="creditImportCardFields" hidden><label>Kredi kartı hesabı</label><select id="creditImportCardAccount" class="field">'+creditOptions(cards,cards[0]||'')+'</select><label>Ödeme hesabı</label><select id="creditImportCardPayment" class="field">'+creditOptions(accounts,accounts.includes('Banka')?'Banka':accounts[0]||'')+'</select></div></div><div class="expected-income-modal-actions"><button id="creditImportCancel" class="secondary" type="button">Kapat</button><button id="creditImportConfirm" class="primary" type="button" disabled>Planı aktar</button></div></div></div>';
 document.body.insertAdjacentHTML('beforeend',html);const m=document.getElementById('creditImportModal'),status=m.querySelector('#creditImportStatus'),preview=m.querySelector('#creditImportPreview'),fields=m.querySelector('#creditImportFields'),confirm=m.querySelector('#creditImportConfirm');let parsed=null,meta=null;m.querySelector('#creditImportCancel').onclick=()=>m.remove();
 async function readFile(file){
  const ext=file.name.split('.').pop().toLowerCase();
  if(ext==='pdf'){
   await creditLoadScript('https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js','pdfjsLib');
   const lib=window.pdfjsLib;lib.GlobalWorkerOptions.workerSrc='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
   const doc=await lib.getDocument({data:new Uint8Array(await file.arrayBuffer())}).promise,lines=[];
   for(let i=1;i<=doc.numPages;i++){
    const page=await doc.getPage(i),content=await page.getTextContent(),groups={};
    content.items.forEach(item=>{if(!item.str||!item.str.trim())return;const y=Math.round(Number(item.transform?.[5]||0)*2)/2;(groups[y]||(groups[y]=[])).push({x:Number(item.transform?.[4]||0),text:item.str})});
    Object.keys(groups).sort((a,b)=>Number(b)-Number(a)).forEach(y=>lines.push(groups[y].sort((a,b)=>a.x-b.x).map(t=>t.text).join(' ')));
   }
   const extracted=creditTextRows(lines.join(String.fromCharCode(10)));if(extracted.rows.length)return extracted;
   status.textContent='Taranmış PDF algılandı. OCR ile tablo okunuyor…';
   await creditLoadScript('https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js','Tesseract');
   const worker=await window.Tesseract.createWorker('eng',1,{logger:event=>{if(event.status==='recognizing text')status.textContent='PDF OCR okunuyor… '+Math.round((event.progress||0)*100)+'%'}});
   try{
    const rows=[];
    for(let i=1;i<=doc.numPages;i++){
     const page=await doc.getPage(i),viewport=page.getViewport({scale:3}),canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
     canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
     await page.render({canvasContext:ctx,viewport}).promise;
     const result=await worker.recognize(canvas);
     const parsedPage=creditTextRows(result.data.text);
     if(parsedPage.rows.length)rows.push(...parsedPage.rows);
    }
    const unique=[],seen=new Set();
    rows.forEach(row=>{const key=row.kind+'|'+row.number+'|'+row.dueDate+'|'+row.amount;if(!seen.has(key)){seen.add(key);unique.push(row)}});
    if(unique.length){
     const kind=unique[0].kind;
     return {kind,rows:unique.filter(row=>row.kind===kind)};
    }
    throw new Error('PDF OCR tamamlandı ancak taksit tablosu güvenilir biçimde okunamadı. Daha net PDF veya Excel yükleyin.');
   }finally{await worker.terminate()}
  }
  if(ext==='xlsx'||ext==='xls'){
    await creditLoadScript('https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js','XLSX');
    const wb=window.XLSX.read(await file.arrayBuffer(),{type:'array',cellDates:true});
    const normalizeName=name=>String(name||'').toLocaleLowerCase('tr-TR').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ı/g,'i').trim();
    const allSheets=wb.SheetNames||[],preferred=allSheets.find(name=>normalizeName(name)==='tum taksitler');
    const selectedSheets=preferred?[preferred]:allSheets,rows=[];
    selectedSheets.forEach(name=>{const sh=wb.Sheets[name];if(sh)rows.push(...window.XLSX.utils.sheet_to_json(sh,{header:1,raw:true,defval:''}))});
    return creditGridRows(rows);
   }
  const text=await file.text(),grid=creditGridRows(creditDelimited(text));return grid.rows.length?grid:creditTextRows(text);
 }
 function previewResult(result,file){
  if(!result?.rows?.length)throw new Error('Taksit satırları tanınamadı. PDF tablosu okunamadı veya desteklenmeyen biçimde.');
  if(result.kind!=='tax'){
   const seen=new Set();result.rows=result.rows.filter(r=>{const key=r.dueDate+'|'+Number(r.amount).toFixed(2);if(seen.has(key))return false;seen.add(key);return true});
  }
  parsed=result;
  meta={file:file?.name||'Yapıştırılan çizelge',fingerprint:file?file.name+'|'+file.size+'|'+file.lastModified:'paste|'+JSON.stringify(result.rows.slice(0,2)),source:result.kind==='tax'?(file?.name.toLowerCase().match(/\.xlsx?$/)?'tax-excel':'tax-pdf'):file?.name.toLowerCase().endsWith('.pdf')?'pdf':file?.name.toLowerCase().match(/\.xlsx?$/)?'excel':'table'};
  const total=creditRound(result.rows.reduce((sum,row)=>sum+Number(row.amount||0),0));
  const taxPlans=result.kind==='tax'?(result.plans||[]):[];
  const detail=taxPlans.length>1?taxPlans.map(plan=>'<div class="credit-import-preview-row"><span><b>'+esc(plan.planId||'Plan')+'</b> · '+esc(plan.taxOffice||'Vergi dairesi')+' · '+Number(plan.installmentCount||0)+' taksit</span><b>'+money(plan.total)+'</b></div>').join(''):result.rows.slice(0,6).map((row,index)=>'<div class="credit-import-preview-row"><span>'+(result.kind==='tax'?'Vergi taksiti '+(index+1):Number(row.number||1)+'.')+' · '+creditDateText(row.dueDate)+'</span><b>'+money(row.amount)+'</b></div>').join('');
  const heading=result.kind==='tax'?(taxPlans.length+' ayrı plan · '+result.rows.length+' taksit algılandı'):result.rows.length+' taksit algılandı';
  preview.hidden=false;preview.innerHTML='<div class="credit-import-preview-head"><b>'+heading+'</b><span>'+money(total)+' toplam</span></div>'+detail;
  const loan=result.kind==='loan',tax=result.kind==='tax';
  fields.hidden=tax;
  m.querySelector('#creditImportLoanFields').hidden=!loan;
  m.querySelector('#creditImportCardFields').hidden=loan||tax;
  confirm.disabled=tax?false:loan?!accounts.length:(!cards.length||!accounts.length);
  status.textContent=tax?(taxPlans.length>1?taxPlans.length+' ayrı belge planı algılandı. Plan kimlikleri korunacak.':'Vergi dairesi tecil/taksit planı algılandı. Ödemeler Vergi kategorisinde ayrı kayıtlar olarak aktarılacak.'):loan?'Banka kredisi ödeme planı algılandı.':'Kredi kartı gelecek dönem çizelgesi algılandı.';
 }
 m.querySelector('#creditImportRead').onclick=async()=>{const file=m.querySelector('#creditImportFile').files[0],paste=m.querySelector('#creditImportPaste').value.trim();if(!file&&!paste){status.textContent='Dosya seç veya tabloyu yapıştır.';return}confirm.disabled=true;status.textContent='Dosya okunuyor…';try{previewResult(file?await readFile(file):creditTextRows(paste),file)}catch(e){parsed=null;fields.hidden=true;preview.hidden=true;status.textContent=e.message||'Dosya okunamadı.'}};
 confirm.onclick=()=>{
  if(!parsed||!parsed.rows.length)return;
  if(creditPlans().some(plan=>plan.sourceFingerprint&&plan.sourceFingerprint===meta.fingerprint)||(data.paymentObligations||[]).some(record=>record.sourceFingerprint&&record.sourceFingerprint===meta.fingerprint)){
   showAlertCard('Bu belge daha önce aktarılmış.','Mükerrer belge','error');return;
  }
  if(parsed.kind==='tax'){
    data.paymentObligations=Array.isArray(data.paymentObligations)?data.paymentObligations:[];
    const importedAt=new Date().toISOString(),baseName=m.querySelector('#creditImportName').value.trim()||'Vergi taksit planı';
    parsed.rows.forEach((row,index)=>{
     const id=creditUID('tax-payment'),planTitle=[row.planId,row.taxOffice,row.taxType].filter(Boolean).join(' · ')||baseName;
     data.paymentObligations.push({
      id,name:planTitle+' · '+Number(row.number||index+1)+'. taksit',category:'tax',amount:creditRound(row.amount),dueDate:row.dueDate,
      note:(meta.source==='tax-excel'?'Excel aktarımı':'PDF aktarımı')+' · Belge '+(row.documentNo||'—')+(row.taxPeriod?' · Dönem '+row.taxPeriod:'')+' · Asıl borç '+money(row.principal)+' · Gecikme zammı '+money(row.delay)+' · İndirim '+money(row.discount),
      status:'planned',payments:[],source:meta.source==='tax-excel'?'tax-excel':'tax-pdf',sourceFile:meta.file,sourceFingerprint:meta.fingerprint,
      sourcePlanId:row.planId||null,sourceDocumentNo:row.documentNo||null,sourceTaxOffice:row.taxOffice||null,sourceTaxType:row.taxType||null,sourceTaxPeriod:row.taxPeriod||null,
      sourceInstallmentNumber:row.number,createdAt:importedAt
     });
    });
    save();m.remove();page='paymentCalendar';render(true);toast(parsed.rows.length+' vergi taksiti, '+((parsed.plans||[]).length||1)+' ayrı plan grubu olarak ödeme takvimine aktarıldı.');return;
   }
   const loan=parsed.kind==='loan',details={name:m.querySelector('#creditImportName').value.trim(),lender:m.querySelector('#creditImportLender').value.trim(),file:meta.file,fingerprint:meta.fingerprint,source:meta.source};
  if(loan)details.paymentAccount=m.querySelector('#creditImportLoanAccount').value;else{details.cardAccount=m.querySelector('#creditImportCardAccount').value;details.paymentAccount=m.querySelector('#creditImportCardPayment').value}
  if(!details.paymentAccount||(!loan&&!details.cardAccount)){showAlertCard('Ödeme ve kart hesaplarını seç.','Hesap gerekli','error');return}
  const plan=creditImportedPlan(parsed,details);creditPlans().push(plan);creditReminder(plan);save();m.remove();page='creditCenter';render(true);toast(plan.schedule.length+' taksit aktarıldı.');
 };
 m.onclick=e=>{if(e.target===m)m.remove()};
}
function creditBindActions(){
 const liabilityToggle=document.getElementById('creditCenterToggle'),liabilityContent=document.getElementById('creditCenterContent');
 if(liabilityToggle&&liabilityContent)liabilityToggle.onclick=()=>{const expanded=liabilityToggle.getAttribute('aria-expanded')!=='true';liabilityToggle.setAttribute('aria-expanded',String(expanded));liabilityToggle.setAttribute('aria-label',expanded?'Kredi ayrıntılarını gizle':'Kredi ayrıntılarını göster');liabilityContent.hidden=!expanded;};
 const currentDebtPay=document.getElementById('creditPayCurrentDebt');if(currentDebtPay)currentDebtPay.onclick=showCreditCurrentDebtPaymentModal;
 const a=document.getElementById('creditAddLoan');if(a)a.onclick=()=>showCreditLoanModal();const b=document.getElementById('creditAddCard');if(b)b.onclick=()=>showCreditCardPlanModal();const c=document.getElementById('creditAddStatement');if(c)c.onclick=()=>showCreditStatementModal();const d=document.getElementById('creditImport');if(d)d.onclick=()=>showCreditImportModal();
 document.querySelectorAll('[data-credit-pay]').forEach(x=>x.onclick=()=>{const pair=String(x.dataset.creditPay||'').split('|');if(pair.length===2)showCreditPaymentModal(pair[0],pair[1])});
 document.querySelectorAll('[data-credit-restructure]').forEach(x=>x.onclick=()=>showCreditLoanModal(x.dataset.creditRestructure));
 document.querySelectorAll('[data-credit-delete]').forEach(x=>x.onclick=()=>showCreditDeletePlan(x.dataset.creditDelete));
 document.querySelectorAll('[data-credit-tax-pay]').forEach(button=>button.onclick=()=>{const id=button.dataset.creditTaxPay;if(!id)return;if(paymentCalendar){paymentCalendar.openManualPayment(id);return}pendingTaxPaymentRecordId=id;page='paymentCalendar';render(true)});
}

function scheduleDengeSplashDismiss(){const splash=document.getElementById('dengeSplash');if(!splash||splash.dataset.dismissScheduled==='1')return;splash.dataset.dismissScheduled='1';const reduced=window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;const hold=reduced?650:1250;setTimeout(()=>{if(!splash.isConnected)return;splash.classList.add('hide');setTimeout(()=>splash.remove(),reduced?0:320)},hold)}
function render(force=false){scheduleDengeSplashDismiss();try{applyTheme();if(!force&&page==='add'&&document.querySelector('#app .add-page'))return;const isAddSheet=page==='add',displayPage=isAddSheet?(addOriginPage||'home'):page;
if(['about','reminders','recurring'].includes(displayPage)&&!auxiliaryPages){
 if(!auxiliaryPagesLoadPromise){
  auxiliaryPagesLoadPromise=import('./auxiliary-pages.js').then(({createAuxiliaryPages})=>{auxiliaryPages=createAuxiliaryPages(getAuxiliaryPagesApi())}).catch(error=>{console.error('Ek ekranlar yüklenemedi:',error);toast('Sayfa şu anda yüklenemiyor.')}).finally(()=>{auxiliaryPagesLoadPromise=null;if(['about','reminders','recurring'].includes(page)&&auxiliaryPages)render(true)});
 }
 return;
}
if(displayPage==='paymentCalendar'&&!paymentCalendar){
 if(!paymentCalendarLoadPromise){
  paymentCalendarLoadPromise=import('./payment-calendar.js').then(({createPaymentCalendar})=>{
   paymentCalendar=createPaymentCalendar({
    get data(){return data},money,esc,sicon,localDateISO,
    creditDue,creditLoan,debtOutstanding,debtDirectionOf,
    paymentAccounts:()=>creditPayAccounts().filter(name=>!/^ys\b/i.test(String(name).trim())),
    currentCardDebts:()=>{const balances=computedAccountBalances();return creditCards().map(name=>{const account=(data.accounts||[]).find(item=>String(item.name)===String(name));return {name,amount:creditDebtCore(Number(balances[name]||0),Math.max(0,Number(account?.creditLimit)||0)),dueDate:account?.paymentDueDate||account?.dueDate||''}})},
    payCurrentCardDebt:()=>showCreditCurrentDebtPaymentModal(),
    payCredit:(planId,rowId)=>showCreditPaymentModal(planId,rowId),
    payDebt:(debtId)=>showDebtPaymentModal(debtId),
    openExpectedExpenses:()=>{transactionsView='expected';expectedIncomeFilter='pending';nav('transactions')},
    save,render:()=>render(true),toast
   });
  }).catch(error=>{console.error('Ödeme takvimi yüklenemedi:',error);toast('Ödeme takvimi şu anda yüklenemiyor.')}).finally(()=>{paymentCalendarLoadPromise=null;if(page==='paymentCalendar'&&paymentCalendar){render(true);if(pendingTaxPaymentRecordId){const id=pendingTaxPaymentRecordId;pendingTaxPaymentRecordId=null;paymentCalendar.openManualPayment(id)}}});
 }
 return;
}
if(displayPage==='analysis'&&!analysisPageRenderer){
 if(!analysisPageLoadPromise){
  analysisPageLoadPromise=import('./analysis-page.js').then(({createAnalysisPage})=>{
   analysisPageRenderer=createAnalysisPage({state:analysisPageState,getData:()=>data,creditRound,currentMonth,esc,localDateISO,money});
  }).catch(error=>{console.error('Analiz ekranı yüklenemedi:',error);toast('Analiz ekranı şu anda yüklenemiyor.')}).finally(()=>{analysisPageLoadPromise=null;if(page==='analysis'&&analysisPageRenderer)render(true)});
 }
 return;
}
let content=displayPage==='paymentCalendar'?paymentCalendar.render():displayPage==='home'?home():displayPage==='transactions'?transactions():displayPage==='analysis'?analysisPageRenderer():displayPage==='networth'?networth():displayPage==='mutabakat'?mutabakat():displayPage==='debtOverview'?debtOverview():displayPage==='creditCenter'?creditCenter():displayPage==='profile'?profile():displayPage==='about'?auxiliaryPages.about():displayPage==='categories'?categories():displayPage==='accounts'?accounts():displayPage==='budget'?budget():displayPage==='recurring'?auxiliaryPages.recurring():displayPage==='reminders'?auxiliaryPages.reminders():displayPage==='notificationCenter'?notificationCenter():displayPage==='notificationPreferences'?notificationPreferences():displayPage==='notificationHistory'?notificationHistory():settings();const root=document.getElementById('app');
 // Recover stale interaction/scroll locks only when the application is visibly unlocked.
 // PIN lock keeps #app hidden, so this does not bypass the security gate.
 if(root&&root.style.visibility!=='hidden'){
  root.style.setProperty('pointer-events','auto','important');
  root.inert=false;root.removeAttribute('inert');root.removeAttribute('aria-hidden');
  const blockingLayer=root.querySelector('.quick-add-overlay,.bottom-sheet-root.is-open,.premium-more-root.is-open');
  const externalModal=document.querySelector('.settings-modal:not([hidden]),.tx-detail-modal,.tx-menu-modal,.cal-modal,#pinLockModal,.cloud-auth-overlay');
  if(!blockingLayer&&!externalModal)document.body.style.removeProperty('overflow');
 }
 let appShell=root.querySelector('.premium-dashboard');const existingMain=appShell&&appShell.querySelector('.premium-content-inner');const navPage=displayPage==='notificationPreferences'||displayPage==='notificationHistory'?'settings':displayPage;
if(!appShell||!existingMain){
 root.innerHTML=buildButcemShell({content,page:displayPage,unreadCount:unreadNotificationCount(),profileName:esc(data.settings.profileName||'Denge Kullanıcısı'),quickAdd:quickAddFab()});
 appShell=root.querySelector('.premium-dashboard');
}else{
 existingMain.innerHTML=content;
 appShell.querySelectorAll('[data-nav]').forEach(item=>{
  const active=item.dataset.nav===navPage;
  if(item.classList.contains('premium-nav-link')||item.closest('.premium-mobile-nav'))item.classList.toggle('active',active);
  if(item.classList.contains('premium-more-link'))item.classList.toggle('selected',active);
  if(item.closest('.premium-mobile-nav'))item.classList.toggle('selected',active);
 });
 const moreButton=appShell.querySelector('[data-more-toggle]');if(moreButton)moreButton.classList.toggle('selected',['analysis','budget','debtOverview','creditCenter','networth','recurring','reminders','paymentCalendar','notificationCenter','profile','categories','backup','settings','about'].includes(navPage));
 const topBell=appShell.querySelector('.premium-mobile-actions [data-nav="notificationCenter"]');
 if(topBell){const count=unreadNotificationCount();topBell.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></svg>'+(count?'<i>'+Math.min(99,count)+'</i>':'')}
}
if(appShell){
 appShell.classList.toggle('category-management-page',displayPage==='categories');
 appShell.classList.toggle('settings-page',displayPage==='settings');
 appShell.classList.toggle('notification-preferences-page',displayPage==='notificationPreferences');
 appShell.classList.toggle('notification-history-page',displayPage==='notificationHistory');
 const addOverlay=appShell.querySelector('#quickAddOverlay');
 if(isAddSheet){if(addOverlay){const sheet=addOverlay.querySelector('.quick-add-sheet');if(sheet)sheet.innerHTML='<div class="quick-add-sheet-handle" aria-hidden="true"></div>'+add()}else appShell.insertAdjacentHTML('beforeend','<div class="quick-add-overlay" id="quickAddOverlay"><section class="quick-add-sheet" role="dialog" aria-modal="true" aria-labelledby="quickAddTitle"><div class="quick-add-sheet-handle" aria-hidden="true"></div>'+add()+'</section></div>')}
 else if(addOverlay)addOverlay.remove();
}applyAppLanguage();bind();bindCloudUI();syncReleaseNotifications();bindButcemShell()}catch(error){console.error('Denge ekranı çizilemedi:',error);const root=document.getElementById('app');if(root){root.innerHTML='<div class="app"><main class="shell"><section style="margin:18vh auto 0;max-width:360px;text-align:center;background:#fff;border:1px solid #e8e5f3;border-radius:24px;padding:24px 18px;box-shadow:0 12px 32px #332a5812"><div style="font-size:34px;margin-bottom:10px">🌿</div><h2 style="margin:0 0 8px;color:#172033;font-size:20px">Denge açılamadı</h2><p style="margin:0 0 18px;color:#81889a;font-size:13px;line-height:1.6">Uygulama yüklenirken beklenmeyen bir hata oluştu. Finans kayıtların bu ekrandan silinmez.</p><button id="dengeRetry" type="button" style="background:#6957ef;color:#fff;border-radius:14px;padding:12px 20px;font-weight:700">Tekrar dene</button></section></main></div>';const retry=document.getElementById('dengeRetry');if(retry)retry.onclick=()=>location.reload()}}}
// Narrow entry point for native home-widget quick actions. Keep page/render
// private inside this IIFE while exposing only the validated action selector.
window.__dengeHandleWidgetAction = function(action) {
 if(action==='settings') {
  page='settings';
 } else if(action==='income' || action==='expense') {
  window.homeAddType=action;
  if(page!=='add')addOriginPage=page;
  page='add';
 } else {
  return false;
 }
 render(true);
 return action==='settings'
  ? page==='settings' && !!document.querySelector('#app .setting-group')
  : page==='add' && !!document.querySelector('#app .add-page');
};

window.__dengeSystemThemeChanged=()=>{if(data.settings.theme==='Sistem'){applyTheme();render()}};if(window.matchMedia){const mq=window.matchMedia('(prefers-color-scheme: dark)');const onSystemThemeChange=()=>{if(data.settings.theme==='Sistem')window.__dengeSystemThemeChanged()};if(mq.addEventListener)mq.addEventListener('change',onSystemThemeChange);else if(mq.addListener)mq.addListener(onSystemThemeChange)}
function toast(message,type='success'){
 const prior=document.getElementById('dengeToast');if(prior)prior.remove();
 const el=document.createElement('div');el.id='dengeToast';el.className='denge-toast'+(type==='error'?' error':'');
 el.setAttribute('role','status');el.setAttribute('aria-live','polite');el.textContent=appText(message);
 document.body.appendChild(el);requestAnimationFrame(()=>el.classList.add('show'));
 setTimeout(()=>{el.classList.remove('show');setTimeout(()=>el.remove(),220)},2600);
}
function showBalanceWarning(message,onContinue,title='Bakiye uyarısı'){
 if(document.activeElement&&typeof document.activeElement.blur==='function')document.activeElement.blur();
 const html='<div class="settings-modal" id="balanceWarningModal"><div class="confirm-card"><div class="confirm-icon">'+sicon('alert')+'</div><h3>'+esc(title)+'</h3><p>'+esc(message)+'</p><div class="confirm-actions"><button type="button" class="confirm-cancel" id="balanceWarningCancel">Vazgeç</button><button type="button" class="goal-primary" id="balanceWarningContinue">Yine de devam et</button></div></div></div>';
 document.getElementById('balanceWarningModal')?.remove();
 const modal=mountAccessibleModal(html);
 document.getElementById('balanceWarningCancel').onclick=()=>modal.remove();
 document.getElementById('balanceWarningContinue').onclick=()=>{modal.remove();if(typeof onContinue==='function')onContinue()};
 modal.onclick=e=>{if(e.target===modal)modal.remove()};
}
function createValidatedBackupFile(){
 const payload=createBackupPayload(data);
 const json=JSON.stringify(payload,null,2);
 if(!json||typeof json!=='string')throw new Error('Yedek JSON dosyası oluşturulamadı.');
 const parsed=JSON.parse(json);
 const checked=validateBackupPayload(parsed);
 if(!checked||!checked.ok)throw new Error('Oluşturulan yedek doğrulanamadı: '+String(checked&&checked.error||'Bilinmeyen doğrulama hatası'));
 const counts={transactions:Array.isArray(parsed.transactions)?parsed.transactions.length:0,accounts:Array.isArray(parsed.accounts)?parsed.accounts.length:0};
 return {json,filename:'denge-yedek-'+new Date().toISOString().slice(0,10)+'.json',counts};
}
async function downloadDengeBackup(){
 const file=createValidatedBackupFile();
 const blob=new Blob([file.json],{type:'application/json;charset=utf-8'});
 // Prefer the browser's native save picker. Do not call a partial/unsupported
 // Android bridge merely because WebView exposes a JavaScript proxy.
 if(typeof window.showSaveFilePicker==='function'){
  try{
   const handle=await window.showSaveFilePicker({suggestedName:file.filename,types:[{description:'Denge JSON yedeği',accept:{'application/json':['.json']}}]});
   const writable=await handle.createWritable();
   try{await writable.write(blob);await writable.close()}catch(error){try{await writable.abort()}catch{}throw error}
   return {saved:true,method:'picker',filename:handle.name||file.filename,counts:file.counts};
  }catch(error){if(error&&error.name==='AbortError')throw new Error('Dosya kaydetme işlemi iptal edildi.');throw error}
 }
 // Android's native bridge is optional. A WebView may expose the object but
 // not implement exportBackup; ignore that incomplete bridge and use web APIs.
 if(navigator.share&&typeof File==='function'){
  const backupFile=new File([blob],file.filename,{type:'application/json'});
  if(!navigator.canShare||navigator.canShare({files:[backupFile]})){
   try{
    await navigator.share({files:[backupFile],title:'Denge yedeği',text:'Denge uygulama yedeği'});
    return {saved:true,method:'share',filename:file.filename,counts:file.counts};
   }catch(error){if(error&&error.name==='AbortError')throw new Error('Dosya paylaşımı iptal edildi.');}
  }
 }
 // Last-resort browser download. A download link cannot confirm the user's
 // final filesystem write, so report it as started, never as saved.
 const url=URL.createObjectURL(blob);
 const a=document.createElement('a');a.href=url;a.download=file.filename;a.style.display='none';
 document.body.appendChild(a);
 try{a.click()}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000)}
 return {saved:false,started:true,method:'download',filename:file.filename,counts:file.counts};
}
function setBackupModalLayer(active){
 const nodes=document.querySelectorAll('#quickAddFab,.quick-add-fab,.fab,[data-role="floating-action"]');
 nodes.forEach(node=>{if(active){if(!node.hasAttribute('data-backup-prev-display'))node.setAttribute('data-backup-prev-display',node.style.display||'');node.style.setProperty('display','none','important')}else if(node.hasAttribute('data-backup-prev-display')){const previous=node.getAttribute('data-backup-prev-display');node.style.removeProperty('display');if(previous)node.style.setProperty('display',previous);node.removeAttribute('data-backup-prev-display')}});
 document.body.classList.toggle('denge-backup-modal-open',!!active);
}
function showBackupGate(title,message,onContinue){
 const id='accountBackupGate';document.getElementById(id)?.remove();
 const html='<div class="settings-modal backup-gate-overlay" id="'+id+'"><section class="backup-gate-card" role="dialog" aria-modal="true" aria-labelledby="backupGateTitle" aria-describedby="backupGateMessage"><button type="button" class="backup-gate-close" id="backupGateClose" aria-label="Kapat">×</button><div class="backup-gate-icon">'+sicon('cloud')+'</div><h3 id="backupGateTitle">'+esc(title)+'</h3><p id="backupGateMessage">'+esc(message)+'</p><div class="backup-gate-note"><span class="backup-gate-note-icon">'+sicon('shield-check')+'</span><div><b>Önce yedek almanı öneririz</b><small>Yedek dosyasını cihazına kaydet. Sıfırlama sonrasında temizlenen hareketler geri getirilemeyebilir.</small></div></div><div class="backup-gate-actions"><button type="button" class="backup-gate-secondary" id="backupGateCancel">Vazgeç</button><button type="button" class="backup-gate-danger-soft" id="backupGateSkip">Yedeksiz devam</button><button type="button" class="backup-gate-primary" id="backupGateDownload">'+sicon('download')+'<span>Yedek al</span></button></div></section></div>';
 setBackupModalLayer(true);const modal=mountAccessibleModal(html);
 const closeGate=()=>{releaseAccessibleModal(modal);modal.remove();setBackupModalLayer(false)};
 const returnToGate=()=>{closeGate();showBackupGate(title,message,onContinue)};
 const showFinalConfirm=(heading,copy,label,successLabel)=>{
  const panel=modal.querySelector('.backup-gate-card');
  panel.innerHTML='<button type="button" class="backup-gate-close" id="backupFinalClose" aria-label="Kapat">×</button><div class="backup-gate-icon backup-gate-icon-safe">'+sicon('shield-check')+'</div><h3>'+esc(heading)+'</h3><p>'+esc(copy)+'</p><div class="backup-gate-actions backup-gate-final-actions"><button type="button" class="backup-gate-secondary" id="backupFinalCancel">Geri dön</button><button type="button" class="backup-gate-danger" id="backupFinalOk">'+esc(label)+'</button></div>';
  panel.querySelector('#backupFinalCancel').onclick=returnToGate;
  panel.querySelector('#backupFinalClose').onclick=closeGate;
  panel.querySelector('#backupFinalOk').onclick=()=>{closeGate();if(typeof onContinue==='function')onContinue()};
 };
 modal.querySelector('#backupGateClose').onclick=closeGate;
 modal.querySelector('#backupGateCancel').onclick=closeGate;
 modal.querySelector('#backupGateDownload').onclick=()=>{
  const ok=downloadDengeBackup();
  if(ok)showFinalConfirm('Yedek dosyanı kontrol et','Yedek dosyasının cihazına indirildiğini veya kaydedildiğini doğrula. Ardından hesap sıfırlama işlemine devam edebilirsin.','Yedeği aldım, sıfırla');
  else showFinalConfirm('Yedek oluşturulamadı','Yedek dosyası oluşturulamadı. Veri kaybını önlemek için sıfırlamayı iptal et.','Pencereyi kapat');
 };
 modal.querySelector('#backupGateSkip').onclick=()=>showFinalConfirm('Yedeksiz devam edilsin mi?','Yedek almadan devam edersen bu hesaba bağlı temizlenen işlem geçmişini geri getiremeyebilirsin. Diğer hesapların ve genel Denge verilerin korunur.','Yedeksiz sıfırla');
 modal.onclick=e=>{if(e.target===modal)closeGate()};
}
function showActionConfirm(title,message,confirmLabel,onConfirm,icon='info'){
 const id='actionConfirmModal';document.getElementById(id)?.remove();
 const html='<div class="settings-modal" id="'+id+'"><section class="settings-modal-card confirm-card" role="dialog" aria-modal="true" aria-labelledby="actionConfirmTitle"><div class="confirm-icon">'+sicon(icon)+'</div><h3 id="actionConfirmTitle">'+esc(title)+'</h3><p>'+esc(message)+'</p><div class="confirm-actions"><button type="button" class="confirm-cancel" id="actionConfirmCancel">Vazgeç</button><button type="button" class="goal-primary" id="actionConfirmOk">'+esc(confirmLabel||'Onayla')+'</button></div></section></div>';
 const modal=mountAccessibleModal(html),close=()=>modal.remove();
 modal.querySelector('#actionConfirmCancel').onclick=close;
 modal.querySelector('#actionConfirmOk').onclick=()=>{close();if(typeof onConfirm==='function')onConfirm()};
 modal.onclick=e=>{if(e.target===modal)close()};
 const onKey=e=>{if(e.key==='Escape'){close();document.removeEventListener('keydown',onKey)}};document.addEventListener('keydown',onKey);
}
function showAlertCard(message,title='Bilgi',type='info'){
 message=appText(message);title=appText(title);
 const icon=type==='error'?'alert':type==='success'?'check':'info';
 document.getElementById('alertCardWrap')?.remove();
 const html='<div class="alert-card-wrap" id="alertCardWrap"><div class="alert-card"><div class="alert-icon">'+sicon(icon)+'</div><h3>'+esc(title)+'</h3><p>'+esc(message)+'</p><div class="alert-actions"><button class="alert-primary" id="alertOk">'+appText('Tamam')+'</button></div></div></div>';
 const w=mountAccessibleModal(html),close=()=>w.remove();
 w.querySelector('#alertOk').onclick=close;
 w.onclick=e=>{if(e.target===w)close()};
}
function showInputCard(title,description,placeholder,callback,initialValue='',confirmLabel='Devam',icon='edit'){
 document.getElementById('inputCardWrap')?.remove();
 const html='<div class="alert-card-wrap" id="inputCardWrap"><div class="alert-card"><div class="alert-icon">'+sicon(icon)+'</div><h3>'+esc(title)+'</h3><p>'+esc(description||'')+'</p><input id="alertInput" class="alert-input" inputmode="decimal" autocomplete="off" placeholder="'+esc(placeholder||'')+'" value="'+esc(initialValue==null?'':String(initialValue))+'"><div class="alert-actions"><button class="alert-cancel" id="inputCancel">Vazgeç</button><button class="alert-primary" id="inputOk">'+esc(confirmLabel||'Devam')+'</button></div></div></div>';
 const w=mountAccessibleModal(html),i=w.querySelector('#alertInput'),close=()=>w.remove();
 w.querySelector('#inputCancel').onclick=close;
 w.querySelector('#inputOk').onclick=()=>{const v=i.value;close();callback(v)};
 i.onkeydown=e=>{if(e.key==='Enter')w.querySelector('#inputOk').click()};
 i.focus();
}
const appAlert=(message,title='Bilgi')=>showAlertCard(message,title,message.toLowerCase().includes('geçerli')||message.toLowerCase().includes('geçersiz')?'error':'info');

function findTx(id){return data.transactions.find(t=>String(t.id)===String(id))}
function showDebtTransactionDetail(id,tx,debt){
 const payment=isDebtPaymentTransaction(tx);
 const modal=document.createElement('div');modal.className='tx-detail-modal';modal.id='txDetailModal';
 const person=esc(tx.person||debt&&debt.person||'Kişi');
 modal.innerHTML='<div class="tx-modal-card"><div class="tx-modal-head"><span class="tx-modal-icon">'+sicon('debt')+'</span><div><h3>'+esc(tx.name||'Borç / Alacak hareketi')+'</h3><p>'+person+' · '+esc(tx.date||'')+' · '+esc(tx.time||'')+'</p></div><button class="tx-close" id="txDetailClose">×</button></div><div class="tx-detail-amount '+(Number(tx.amount)>=0?'income':'expense')+'">'+(Number(tx.amount)>=0?'+':'−')+money(Math.abs(Number(tx.amount)||0))+'</div><div class="tx-detail-grid"><div class="tx-detail-cell"><small>Hareket</small><b>'+(payment?(debtDirectionOf(debt)==='receivable'?'Tahsilat':'Geri ödeme'):(debtDirectionOf(debt)==='receivable'?'Borç verdin':'Borç aldın'))+'</b></div><div class="tx-detail-cell"><small>Hesap</small><b>'+esc(tx.account||'—')+'</b></div><div class="tx-detail-cell"><small>Bağlı kayıt</small><b>'+person+'</b></div><div class="tx-detail-cell"><small>Tarih</small><b>'+esc(tx.date||'—')+'</b></div></div><div class="tx-modal-actions"><button class="tx-edit-btn" id="txEditBtn">'+sicon('edit')+' '+(payment?'Ödemeyi düzenle':'Borç kaydını düzenle')+'</button><button class="tx-delete-btn" id="txDeleteBtn">'+sicon('trash')+' '+(payment?'Hareketi sil':'Borç kaydını ve hareketlerini sil')+'</button></div></div>';
 document.body.appendChild(modal);
 const close=()=>modal.remove();modal.querySelector('#txDetailClose').onclick=close;modal.onclick=e=>{if(e.target===modal)close()};
 modal.querySelector('#txEditBtn').onclick=()=>{close();if(payment){const paymentId=tx.debtPaymentId||(debt.payments||[]).find(p=>String(p.date||'')===String(tx.date||'')&&Math.abs(Number(p.amount)||0)===Math.abs(Number(tx.amount)||0))?.id;if(paymentId)showDebtPaymentEditModal(debt.id,paymentId)}else showDebtRecordModal(debt.id)};
 modal.querySelector('#txDeleteBtn').onclick=()=>{close();showTransactionDelete(id)};
}
function showTransactionDetail(id){
 const t=findTx(id);if(!t)return;
 if(t.type==='ys_wallet'||t.ysReconciliationId){showYsReconciliationDetail(id,t);return}
 if(t.creditCardDebtPaymentReversal){showCreditCardDebtPaymentReversalDetail(t);return}
 if(t.creditCardDebtPayment){showCreditCardDebtPaymentDetail(t);return}
 if(t.creditPlanId!=null){showCreditPaymentDetail(t);return}
 if(t.type==='debt'){
  const debt=findDebtForTransaction(t);
  if(debt){showDebtTransactionDetail(id,t,debt);return}
 }
 const isTransfer=t.type==='transfer';
 const accounts=isTransfer?transferAccountsOf(t):null;
 const amount=isTransfer?transferAmountOf(t):Math.abs(Number(t.amount)||0);
 const amountClass=isTransfer?'transfer':(Number(t.amount)>=0?'income':'expense');
 const amountPrefix=isTransfer?'':(Number(t.amount)>=0?'+':'−');
 const headerCategory=isTransfer?'Transfer':(t.category||'');
 const detailGrid=isTransfer
  ?'<div class="tx-detail-grid"><div class="tx-detail-cell"><small>Kaynak hesap</small><b>'+esc(accounts.from||'—')+'</b></div><div class="tx-detail-cell"><small>Hedef hesap</small><b>'+esc(accounts.to||'—')+'</b></div><div class="tx-detail-cell"><small>Tarih</small><b>'+esc(t.date||'—')+'</b></div><div class="tx-detail-cell"><small>Saat</small><b>'+esc(t.time||'—')+'</b></div></div>'
  :'<div class="tx-detail-grid"><div class="tx-detail-cell"><small>Kategori</small><b>'+esc(t.category||'—')+'</b></div><div class="tx-detail-cell"><small>Hesap</small><b>'+esc(t.account||'—')+'</b></div><div class="tx-detail-cell"><small>Tarih</small><b>'+esc(t.date||'—')+'</b></div><div class="tx-detail-cell"><small>Saat</small><b>'+esc(t.time||'—')+'</b></div></div>';
 const refundable=!isTransfer&&t.type==='expense'&&Number(t.amount)<0;
 const linkedRefunds=(data.transactions||[]).filter(x=>x.type==='refund'&&String(x.refundOfTransactionId||'')===String(t.id));
 const refunded=linkedRefunds.reduce((sum,x)=>sum+Math.max(0,Number(x.amount)||0),0);
 const refundInfo=refundable?'<div class="tx-detail-grid"><div class="tx-detail-cell"><small>İade edilen</small><b>'+money(refunded)+'</b></div><div class="tx-detail-cell"><small>Kalan iade hakkı</small><b>'+money(Math.max(0,Math.abs(Number(t.amount)||0)-refunded))+'</b></div></div>':'';
 const refundButton=refundable?'<button class="tx-edit-btn" id="txRefundBtn">'+sicon('undo')+' İade et</button>':'';
 const html='<div class="tx-detail-modal" id="txDetailModal"><div class="tx-modal-card"><div class="tx-modal-head"><span class="tx-modal-icon">'+sicon(isTransfer?'transfer':(t.amount>=0?'wallet':'tag'))+'</span><div><h3>'+esc(t.name||headerCategory)+'</h3><p>'+esc(headerCategory)+' · '+esc(t.date||'')+' · '+esc(t.time||'')+'</p></div><button class="tx-close" id="txDetailClose">×</button></div><div class="tx-detail-amount '+amountClass+'">'+amountPrefix+money(amount)+'</div>'+detailGrid+refundInfo+'<div class="tx-modal-actions">'+refundButton+'<button class="tx-edit-btn" id="txEditBtn">'+sicon('edit')+' Düzenle</button><button class="tx-delete-btn" id="txDeleteBtn">'+sicon('trash')+' Sil</button></div></div></div>';
 document.body.insertAdjacentHTML('beforeend',html);
 const modal=document.getElementById('txDetailModal');
 document.getElementById('txDetailClose').onclick=()=>modal.remove();
 modal.onclick=e=>{if(e.target===modal)modal.remove()};
 document.getElementById('txEditBtn').onclick=()=>{modal.remove();showEditTransaction(id)};
 document.getElementById('txDeleteBtn').onclick=()=>{modal.remove();showTransactionDelete(id)};
 const refundBtn=document.getElementById('txRefundBtn');if(refundBtn)refundBtn.onclick=()=>{modal.remove();showExpenseRefundModal(id)};
}
function showExpenseRefundModal(expenseId){
 const expense=findTx(expenseId);if(!expense||expense.type!=='expense'||Number(expense.amount)>=0)return;
 const gross=Math.abs(Number(expense.amount)||0);
 const already=(data.transactions||[]).filter(t=>t.type==='refund'&&String(t.refundOfTransactionId||'')===String(expense.id)).reduce((sum,t)=>sum+Math.max(0,Number(t.amount)||0),0);
 const remaining=Math.max(0,Math.round((gross-already)*100)/100);
 if(remaining<=0.009){showAlertCard('Bu giderin iade edilebilir tutarının tamamı zaten kaydedilmiş.','İade tamamlandı','info');return}
 const accounts=(data.accounts||[]).filter(a=>isRealAccount(a.name));
 const defaultAccount=accounts.some(a=>String(a.name)===String(expense.account))?expense.account:(accounts[0]?.name||'');
 const html='<div class="settings-modal" id="expenseRefundModal"><div class="settings-modal-card goal-modal-card"><div class="picker-title"><span class="picker-modal-icon">'+sicon('undo')+'</span><div><h3>Gider iadesi</h3><p>'+esc(expense.name||expense.category||'Gider')+' · Kalan iade '+money(remaining)+'</p></div></div><div class="goal-fields"><div class="goal-field"><label>İade tutarı</label><input id="refundAmount" class="field" inputmode="decimal" value="'+esc(String(remaining))+'"></div><div class="goal-field"><label>İadenin yatırıldığı hesap</label>'+styledSelectMarkup('refundAccount',accounts.map(a=>a.name),defaultAccount,'İade hesabını seç','account','Hesap seç')+'</div><div class="goal-field"><label>İade tarihi</label>'+styledDatePickerMarkup('refundDate',localDateISO(),'İade tarihi seç')+'</div><div class="goal-field"><label>Açıklama · isteğe bağlı</label><input id="refundNote" class="field" maxlength="100" placeholder="Örn. Ürün iadesi"></div></div><div class="goal-actions"><button class="goal-cancel" id="refundCancel">Vazgeç</button><button class="goal-primary" id="refundSave">İadeyi kaydet</button></div></div></div>';
 const modal=mountAccessibleModal(html);bindStyledSelects(modal);bindStyledDatePickers(modal);
 modal.querySelector('#refundCancel').onclick=()=>modal.remove();
 modal.querySelector('#refundSave').onclick=()=>{
  const amount=parseMoneyExpression(modal.querySelector('#refundAmount').value),account=modal.querySelector('#refundAccount').value,date=modal.querySelector('#refundDate').value,note=modal.querySelector('#refundNote').value.trim();
  const latest=findTx(expenseId);
  const alreadyNow=(data.transactions||[]).filter(t=>t.type==='refund'&&String(t.refundOfTransactionId||'')===String(expenseId)).reduce((sum,t)=>sum+Math.max(0,Number(t.amount)||0),0);
  const left=Math.max(0,Math.round((Math.abs(Number(latest&&latest.amount)||0)-alreadyNow)*100)/100);
  if(!latest||latest.type!=='expense'||!Number.isFinite(amount)||amount<=0||amount>left+0.009){showAlertCard('İade tutarı kalan iade hakkını aşamaz.','İade kaydedilemedi','error');return}
  if(!accounts.some(a=>String(a.name)===String(account))){showAlertCard('İadenin yatırıldığı hesabı seç.','Hesap gerekli','error');return}
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||date>localDateISO()){showAlertCard('Bugün veya daha eski geçerli bir iade tarihi seç.','Tarih geçersiz','error');return}
  const transaction={id:'refund-'+Date.now()+'-'+Math.random().toString(36).slice(2,7),type:'refund',name:note||('İade · '+(latest.name||latest.category||'Gider')),category:latest.category||'Diğer',amount:Math.round(amount*100)/100,date,time:new Date().toLocaleTimeString('tr-TR',{hour:'2-digit',minute:'2-digit'}),account,refundOfTransactionId:String(latest.id),refundOfName:String(latest.name||latest.category||'Gider'),refundNote:note,createdAt:new Date().toISOString()};
  data.transactions.unshift(transaction);save();modal.remove();render(true);toast(money(amount)+' iade olarak '+account+' hesabına eklendi.');
 };
 modal.onclick=e=>{if(e.target===modal)modal.remove()};
}
function showCreditCardDebtPaymentReversalDetail(tx){
 const original=findTx(tx.reversesCreditCardPaymentTransactionId);
 if(original&&original.creditCardDebtPayment){showCreditCardDebtPaymentDetail(original);return}
 const accounts=transferAccountsOf(tx),amount=transferAmountOf(tx);
 const modal=document.createElement('div');modal.className='tx-detail-modal';
 modal.innerHTML='<div class="tx-modal-card"><div class="tx-modal-head"><span class="tx-modal-icon">'+sicon('undo')+'</span><div><h3>Kredi kartı ödeme iptali</h3><p>'+esc(tx.date||'')+' · '+esc(tx.time||'')+'</p></div><button class="tx-close" type="button">×</button></div><div class="tx-detail-amount transfer">'+money(amount)+'</div><div class="tx-detail-grid"><div class="tx-detail-cell"><small>Kaynak hesap</small><b>'+esc(accounts.from||'—')+'</b></div><div class="tx-detail-cell"><small>Hedef hesap</small><b>'+esc(accounts.to||'—')+'</b></div><div class="tx-detail-cell"><small>Bağlı ödeme</small><b>'+esc(original&&original.name||'Ödeme hareketi')+'</b></div><div class="tx-detail-cell"><small>Muhasebe etkisi</small><b>Ters transfer · Gider yok</b></div></div><p class="credit-form-hint">Bu hareket, önceki kredi kartı borç ödemesini iptal etmek için oluşturuldu. Geçmiş ve hesap mutabakatı için korunur.</p></div>';
 document.body.appendChild(modal);const close=()=>modal.remove();modal.querySelector('.tx-close').onclick=close;modal.onclick=e=>{if(e.target===modal)close()};
}
async function deleteTransactionAndSync(id){
 const deletedTx=(data.transactions||[]).find(item=>String(item.id)===String(id));
 if(!deletedTx)return;
 if(deletedTx.creditCardDebtPaymentReversal){showAlertCard('Ödeme iptal hareketi geçmiş ve bakiye mutabakatı için korunur; doğrudan silinemez.','İptal kaydı korunuyor','info');return}
 if(deletedTx.creditCardDebtPaymentCancelled){showAlertCard('Bu ödeme zaten iptal edilmiş.','İşlem zaten iptal edildi','info');return}
 if(deletedTx.creditCardDebtPayment){await cancelCreditCardDebtPayment(id);return}
 if(deletedTx.creditPlanId!=null){deleteCreditPaymentTransaction(id);return}
 const isYsReconciliation=deletedTx.type==='ys_wallet'||!!deletedTx.ysReconciliationId;
 const debt=deletedTx.type==='debt'?findDebtForTransaction(deletedTx):null;
 if(isYsReconciliation){
  const linked=ysTransactionDeletionGroupCore(data.transactions,id);
  const linkedIds=new Set(linked.map(item=>String(item.id)));
  linked.forEach(item=>markTransactionDeleted(item.id));
  data.transactions=(data.transactions||[]).filter(item=>!linkedIds.has(String(item.id)));
 }else if(debt){
  const isOrigin=String(debt.openingTransactionId||'')===String(deletedTx.id)||!isDebtPaymentTransaction(deletedTx);
  if(isOrigin){
   const origin=findDebtOriginTransaction(debt);
   const personKey=String(debt.person||'').trim().toLocaleLowerCase('tr-TR');
   const linked=(data.transactions||[]).filter(tx=>String(tx.debtId||'')===String(debt.id)||origin&&String(tx.id)===String(origin.id)||!tx.debtId&&tx.type==='debt'&&String(tx.person||'').trim().toLocaleLowerCase('tr-TR')===personKey&&isDebtPaymentTransaction(tx));
   linked.forEach(t=>markTransactionDeleted(t.id));
   debtOriginIds(debt).forEach(markTransactionDeleted);
   data.transactions=(data.transactions||[]).filter(tx=>!linked.some(t=>String(t.id)===String(tx.id)));
   data.debts=(data.debts||[]).filter(item=>String(item.id)!==String(debt.id));
   data.reminders=(data.reminders||[]).filter(reminder=>String(reminder.id)!=='debt-due-'+String(debt.id));
  }else{
   const paymentId=String(deletedTx.debtPaymentId||'');
   const payments=Array.isArray(debt.payments)?debt.payments:[];
   let index=paymentId?payments.findIndex(payment=>String(payment.id)===paymentId):-1;
   if(index<0){
    index=payments.findIndex(payment=>String(payment.date||'')===String(deletedTx.date||'')&&Math.abs(Number(payment.amount)||0)===Math.abs(Number(deletedTx.amount)||0));
   }
   if(index>=0)payments.splice(index,1);
   else{
    // Legacy quick repayments did not store a payment array; reverse their
    // principal reduction so removing the movement restores the outstanding debt.
    const amount=Math.abs(Number(deletedTx.amount)||0);
    const principalBase=Math.max(0,Number(debt.principalAmount!==undefined?debt.principalAmount:debt.amount)||0);
    const principalNow=debtPrincipalRemaining(debt);
    debt.principalRemaining=Math.min(principalBase,principalNow+amount);
    debt.remaining=Math.max(debt.principalRemaining,Number(debt.remaining||0)+amount);
   }
   debt.payments=payments;
   const recalculated=payments.length||Number(debt.interestRateMonthly)>0?recalculateDebtLedger(debt):{ok:true};
   if(!recalculated.ok){showAlertCard('Ödeme silindi ancak borç bakiyesi yeniden hesaplanamadı. Kayıt korunuyor.','Borç kaydı kontrol edilmeli','error');return}
   syncDebtReminder(debt);
   markTransactionDeleted(deletedTx.id);
   data.transactions=(data.transactions||[]).filter(item=>String(item.id)!==String(id));
  }
 }else{
  if(deletedTx.recurringId!=null){
   const month=String(deletedTx.date||'').slice(0,7);
   const recurring=(data.recurring||[]).find(r=>String(r.id)===String(deletedTx.recurringId));
   if(recurring&&month.length===7&&month[4]==='-'){
    if(!Array.isArray(recurring.generatedMonths))recurring.generatedMonths=[];
    if(!recurring.generatedMonths.includes(month))recurring.generatedMonths.push(month);
   }
  }
  if(deletedTx.expectedIncomeId!=null){
   const expected=(data.expectedIncomes||[]).find(item=>String(item.id)===String(deletedTx.expectedIncomeId));
   if(expected&&expected.status==='received'){
    expected.status='pending';delete expected.realizedTransactionId;delete expected.receivedAmount;delete expected.receivedDate;delete expected.receivedAt;
    expected.updatedAt=new Date().toISOString();clearExpectedIncomeAlertState(expected.id);
   }
  }
  if(deletedTx.type==='expense'){
   const linkedRefunds=(data.transactions||[]).filter(tx=>tx.type==='refund'&&String(tx.refundOfTransactionId||'')===String(deletedTx.id));
   linkedRefunds.forEach(tx=>markTransactionDeleted(tx.id));
   data.transactions=(data.transactions||[]).filter(tx=>!linkedRefunds.some(refund=>String(refund.id)===String(tx.id)));
  }
  markTransactionDeleted(id);
  data.transactions=(data.transactions||[]).filter(item=>String(item.id)!==String(id));
 }
 save();render();
 const cloud=window.DengeCloud&&window.DengeCloud.getStatus?window.DengeCloud.getStatus():null;
 if(!cloud||!cloud.userId){toast(appText('İşlem cihazdan silindi. Cloud eşitlemesi için giriş yapmalısın.'));return}
 if(!navigator.onLine){toast(appText('İşlem cihazdan silindi. İnternet gelince Cloud ile eşitlenecek.'));return}
 try{
  await window.DengeCloud.syncNow();updateCloudPanel();
  toast(appText(debt&&String(deletedTx.id)!==String(debt.openingTransactionId)?'Ödeme silindi, borç bakiyesi güncellendi.':'İşlem silindi ve Denge Cloud ile eşitlendi.'));
 }catch(error){
  updateCloudPanel();
  const detail=window.DengeCloud&&window.DengeCloud.getLocalizedError?window.DengeCloud.getLocalizedError(error):(error&&error.message?error.message:'');
  showAlertCard(appText('İşlem silindi ancak Cloud eşitlemesi tamamlanamadı.')+(detail?' '+detail:''),'Denge Cloud','error');
 }
}
function showTransactionDelete(id){
 const t=findTx(id);if(!t)return;
 if(t.creditCardDebtPaymentReversal){showAlertCard('Ödeme iptal hareketi geçmiş ve bakiye mutabakatı için korunur; doğrudan silinemez.','İptal kaydı korunuyor','info');return}
 if(t.creditCardDebtPaymentCancelled){showAlertCard('Bu ödeme zaten iptal edilmiş.','İşlem zaten iptal edildi','info');return}
 const cardDebtPayment=!!t.creditCardDebtPayment;
 const debt=t.type==='debt'?findDebtForTransaction(t):null;
 const payment=debt&&isDebtPaymentTransaction(t);
 const isTransfer=t.type==='transfer';
 const description=cardDebtPayment?'Bu ödeme iptal edilecek. Ödeme tutarı kaynak Nakit/Banka hesabına geri döner, kredi kartı borcu aynı tutarda yeniden artar. Bağlı ekstre taksiti bekleyen duruma alınır. Gider kaydı oluşturulmaz.':payment?'Bu ödeme hareketi silinecek ve kalan borç yeniden hesaplanacak.':debt?'Bu borç / alacak kaydı ve bağlı tüm ödeme hareketleri silinecek. Hesap bakiyeleri de güncellenecek.':isTransfer?'Bu transfer silinecek. Kaynak ve hedef hesap bakiyeleri işlem kayıtlarından otomatik olarak yeniden hesaplanacak.':(t.name||t.category)+' işlemini silmek istediğine emin misin? Bu işlem geri alınamaz.';
 const title=cardDebtPayment?'Kredi kartı ödemesini iptal et':payment?'Ödeme hareketini sil':debt?'Borç / alacak kaydını sil':isTransfer?'Transferi sil':'İşlemi sil';
 const actionLabel=cardDebtPayment?'Ödemeyi iptal et':'Sil';
 const html='<div class="alert-card-wrap" id="txDeleteWrap"><div class="alert-card"><div class="alert-icon">'+sicon(cardDebtPayment?'undo':'trash')+'</div><h3>'+title+'</h3><p>'+esc(description)+'</p><div class="alert-actions"><button class="alert-cancel" id="txDelCancel">Vazgeç</button><button class="alert-danger" id="txDelOk">'+actionLabel+'</button></div></div></div>';
 document.body.insertAdjacentHTML('beforeend',html);const modal=document.getElementById('txDeleteWrap');
 document.getElementById('txDelCancel').onclick=()=>modal.remove();
 document.getElementById('txDelOk').onclick=()=>{modal.remove();if(cardDebtPayment)cancelCreditCardDebtPayment(id);else deleteTransactionAndSync(id)};
 modal.onclick=e=>{if(e.target===modal)modal.remove()};
}
function showEditTransaction(id){
 const t=findTx(id);if(!t)return;
 if(t.creditCardDebtPayment||t.creditCardDebtPaymentReversal){showAlertCard('Kredi kartı ödeme hareketi doğrudan düzenlenemez. Hatalı ödemeyi iptal edip doğru tutarla yeniden kaydet.','Ödeme hareketi korunuyor','info');return}
 if(t.type==='transfer'){
  const accountNames=[...new Set((data.accounts||[]).map(account=>String(account&&account.name||'').trim()).filter(Boolean))];
  const current=transferAccountsOf(t);
  const from=accountNames.includes(current.from)?current.from:(accountNames[0]||'');
  const to=accountNames.includes(current.to)&&current.to!==from?current.to:(accountNames.find(name=>name!==from)||'');
  const transferAmount=transferAmountOf(t);
  const html='<div class="tx-detail-modal" id="txEditModal"><div class="tx-modal-card"><div class="tx-modal-head"><span class="tx-modal-icon">'+sicon('transfer')+'</span><div><h3>Transferi düzenle</h3><p>Kaynak, hedef hesap ve tutarı güncelle.</p></div><button class="tx-close" id="txEditClose">×</button></div><div class="tx-edit-form"><label>Transfer tutarı</label><input id="editTransferAmount" class="edit-field" inputmode="decimal" value="'+esc(String(transferAmount))+'"><label>Açıklama</label><input id="editTransferName" class="edit-field" value="'+esc(t.name||'Transfer')+'"><label>Kaynak hesap</label>'+styledSelectMarkup('editTransferFrom',accountNames,from,'Kaynak hesap seç','account','Hesap seç')+'<label>Hedef hesap</label>'+styledSelectMarkup('editTransferTo',accountNames,to,'Hedef hesap seç','account','Hesap seç')+'<label>Tarih</label>'+styledDatePickerMarkup('editTransferDate',t.date||localDateISO(),'Tarih seç')+'<div class="tx-edit-actions"><button class="tx-cancel" id="txEditCancel">Vazgeç</button><button class="tx-save" id="txEditSave">Kaydet</button></div></div></div></div>';
  document.body.insertAdjacentHTML('beforeend',html);
  const modal=document.getElementById('txEditModal');
  bindStyledSelects(modal);bindStyledDatePickers(modal);
  const close=()=>modal.remove();
  document.getElementById('txEditClose').onclick=close;
  document.getElementById('txEditCancel').onclick=close;
  modal.onclick=e=>{if(e.target===modal)close()};
  document.getElementById('txEditSave').onclick=()=>{
   const amount=parseMoneyInput(document.getElementById('editTransferAmount').value);
   const name=document.getElementById('editTransferName').value.trim();
   const fromAccount=document.getElementById('editTransferFrom').value;
   const toAccount=document.getElementById('editTransferTo').value;
   const date=document.getElementById('editTransferDate').value;
   if(!Number.isFinite(amount)||amount<=0){showAlertCard('Geçerli bir transfer tutarı girin.','Geçersiz tutar','error');return}
   if(!fromAccount||!toAccount||!accountNames.includes(fromAccount)||!accountNames.includes(toAccount)){showAlertCard('Kaynak ve hedef hesapları seçin.','Hesap seçilmedi','error');return}
   if(fromAccount===toAccount){showAlertCard('Kaynak ve hedef hesap aynı olamaz.','Transfer güncellenemedi','error');return}
   if(!date){showAlertCard('Tarih seçin.','Tarih gerekli','error');return}
   const currentBalances=computedAccountBalances(),oldAccounts=transferAccountsOf(t),oldAmount=transferAmountOf(t);
   const currentFrom=Number(currentBalances[fromAccount]||0),oldImpact=oldAccounts.from===fromAccount?-oldAmount:(oldAccounts.to===fromAccount?oldAmount:0);
   const afterFrom=Math.round((currentFrom-oldImpact-amount)*100)/100;
   const commitTransferEdit=()=>{
    t.type='transfer';t.amount=0;t.transferAmount=Math.round(amount*100)/100;t.name=name||'Transfer';t.category='Transfer';
    t.fromAccount=fromAccount;t.toAccount=toAccount;t.account=toAccount;t.date=date;
    save();close();render();toast('Transfer güncellendi. Hesap bakiyeleri yeniden hesaplandı.');
   };
   if(afterFrom<-.009){showBalanceWarning(fromAccount+' hesabının transfer düzenlemesinden sonraki bakiyesi '+money(afterFrom)+' olacak. Eksi bakiyeye izin vermek istiyor musun?',commitTransferEdit,'Kaynak hesap eksiye düşecek');return}
   commitTransferEdit();
  };
  return;
 }
 let type=t.amount>=0?'income':'expense';let cats=data.categories[type]||[];
 const html='<div class="tx-detail-modal" id="txEditModal"><div class="tx-modal-card"><div class="tx-modal-head"><span class="tx-modal-icon">'+sicon('edit')+'</span><div><h3>İşlemi düzenle</h3><p>Bilgilerini güncelle.</p></div><button class="tx-close" id="txEditClose">×</button></div><div class="tx-edit-form"><label>İşlem türü</label><div class="type-switch edit-type-switch"><button type="button" id="editIncomeType" class="type-btn income-type '+(type==='income'?'active':'')+'"><span class="type-svg">'+sicon('income')+'</span><b>Gelir</b></button><button type="button" id="editExpenseType" class="type-btn expense-type '+(type==='expense'?'active':'')+'"><span class="type-svg">'+sicon('expense')+'</span><b>Gider</b></button></div><label>Tutar</label><small class="amount-expression-hint">Birden fazla tutarı + ile toplayabilirsin</small><input id="editAmount" class="edit-field" inputmode="decimal" value="'+esc(String(Math.abs(Number(t.amount)||0)))+'"><label>Açıklama</label><input id="editName" class="edit-field" value="'+esc(t.name||'')+'"><label>Kategori</label><button type="button" id="editCategory" class="edit-field edit-picker-trigger"><span>'+esc(t.category||cats[0]||'Kategori seç')+'</span><span class="chev">›</span></button><label>Hesap</label><button type="button" id="editAccount" class="edit-field edit-picker-trigger"><span>'+esc(t.account||data.accounts[0]?.name||'Hesap seç')+'</span><span class="chev">›</span></button><label>Tarih</label><input id="editDate" class="edit-field" type="date" value="'+esc(t.date||localDateISO())+'"><div class="tx-edit-actions"><button class="tx-cancel" id="txEditCancel">Vazgeç</button><button class="tx-save" id="txEditSave">Kaydet</button></div></div></div></div>';
 document.body.insertAdjacentHTML('beforeend',html);
 const m=document.getElementById('txEditModal'),catBtn=document.getElementById('editCategory'),accBtn=document.getElementById('editAccount'),incomeTypeBtn=document.getElementById('editIncomeType'),expenseTypeBtn=document.getElementById('editExpenseType');let category=t.category||cats[0]||'';let account=t.account||data.accounts[0]?.name||'';
 const setEditType=nextType=>{
  if(nextType!=='income'&&nextType!=='expense')return;
  type=nextType;cats=Array.isArray(data.categories&&data.categories[type])?data.categories[type]:[];
  if(!cats.includes(category))category=cats[0]||'';
  catBtn.querySelector('span').textContent=category||'Kategori seç';
  incomeTypeBtn.classList.toggle('active',type==='income');expenseTypeBtn.classList.toggle('active',type==='expense');
 };
 incomeTypeBtn.onclick=()=>setEditType('income');expenseTypeBtn.onclick=()=>setEditType('expense');
 const picker=(kind)=>{
  const items=kind==='category'?(data.categories[type]||[]):data.accounts.map(a=>a.name);const current=kind==='category'?category:account;
  const title=kind==='category'?'Kategori seç':'Hesap seç';const icon=kind==='category'?sicon('tag'):sicon('card');const pickerTone=kind==='category'?' picker-kind-'+type:'';
  const p='<div class="settings-modal picker-modal'+pickerTone+'" id="editPicker"><div class="settings-modal-card picker-card"><div class="picker-title"><span class="picker-modal-icon">'+icon+'</span><div><h3>'+title+'</h3><p>Bir seçim yap.</p></div></div><div class="picker-list">'+items.map(x=>'<button type="button" class="picker-item '+(x===current?'active':'')+'" data-edit-pick="'+esc(x)+'">'+(kind==='category'?'<span class="picker-category-icon">'+getCategoryIcon(x)+'</span>':'')+'<span class="picker-item-label">'+esc(x)+'</span><span class="picker-check">'+(x===current?'✓':'')+'</span></button>').join('')+'</div><button type="button" class="modal-close" id="editPickerClose">Kapat</button></div></div>';
  document.body.insertAdjacentHTML('beforeend',p);const pm=document.getElementById('editPicker');pm.querySelectorAll('[data-edit-pick]').forEach(b=>b.onclick=()=>{if(kind==='category'){category=b.dataset.editPick;catBtn.querySelector('span').textContent=category}else{account=b.dataset.editPick;accBtn.querySelector('span').textContent=account}pm.remove()});document.getElementById('editPickerClose').onclick=()=>pm.remove();pm.onclick=e=>{if(e.target===pm)pm.remove()}
 };
 catBtn.onclick=()=>picker('category');accBtn.onclick=()=>picker('account');
 const close=()=>m.remove();document.getElementById('txEditClose').onclick=close;document.getElementById('txEditCancel').onclick=close;m.onclick=e=>{if(e.target===m)close()};
 document.getElementById('txEditSave').onclick=()=>{
  const n=parseMoneyExpression(document.getElementById('editAmount').value),name=document.getElementById('editName').value.trim(),date=document.getElementById('editDate').value;
  if(!Number.isFinite(n)||n<=0){showAlertCard('Geçerli bir tutar girin.','Geçersiz tutar','error');return}
  if(!date){showAlertCard('Tarih seçin.','Tarih gerekli','error');return}
  if(!(data.accounts||[]).some(a=>isRealAccount(a.name)&&String(a.name)===String(account))){showAlertCard('İşlemin bağlı olacağı hesabı seçin.','Hesap seçilmedi','error');return}
  const nextAmount=Math.round((type==='income'?n:-n)*100)/100;
  const linkedRefundTotal=(data.transactions||[]).filter(x=>x.type==='refund'&&String(x.refundOfTransactionId||'')===String(t.id)).reduce((sum,x)=>sum+Math.max(0,Number(x.amount)||0),0);
  if(linkedRefundTotal>0&&(type!=='expense'||Math.abs(nextAmount)+0.009<linkedRefundTotal)){showAlertCard('Gider tutarı, daha önce kaydedilen iade toplamından düşük olamaz. Önce bağlı iadeleri kontrol et.','İşlem güncellenemedi','error');return}
  const currentBalance=Number(computedAccountBalances()[account]||0);
  const oldContribution=String(t.account||'')===String(account)?Number(t.amount||0):0;
  const afterBalance=Math.round((currentBalance-oldContribution+nextAmount)*100)/100;
  const commitTransactionEdit=()=>{
   const expected=t.expectedIncomeId!=null?(data.expectedIncomes||[]).find(item=>String(item.id)===String(t.expectedIncomeId)):null;
   t.amount=nextAmount;t.type=type;t.name=name||category;t.category=category;t.account=account;t.date=date;
   if(expected){
    if(type==='income'){
     expected.status='received';expected.receivedAmount=Math.abs(nextAmount);expected.receivedDate=date;expected.realizedTransactionId=t.id;expected.receivedAt=expected.receivedAt||new Date().toISOString();
    }else{
     expected.status='pending';delete expected.realizedTransactionId;delete expected.receivedAmount;delete expected.receivedDate;delete expected.receivedAt;expected.updatedAt=new Date().toISOString();
     delete t.expectedIncomeId;clearExpectedIncomeAlertState(expected.id);
    }
   }
   save();close();render();toast('İşlem güncellendi. Hesap bakiyesi yeniden hesaplandı.')
  };
  if(nextAmount<0&&afterBalance<-.009){
   const selectedAccount=(data.accounts||[]).find(a=>String(a.name)===String(account)),isCredit=accountTypeOf(selectedAccount)==='credit';
   showBalanceWarning(isCredit?'Bu düzenleme kredi kartının kullanılabilir limitini '+money(Math.abs(afterBalance))+' kadar aşacak. Devam etmek istiyor musun?':account+' hesabının düzenleme sonrası bakiyesi '+money(afterBalance)+' olacak. Eksi bakiyeye izin vermek istiyor musun?',commitTransactionEdit,isCredit?'Kredi kartı limiti aşılacak':'Hesap bakiyesi eksiye düşecek');return;
  }
  commitTransactionEdit();
 };
}

function showAddRecurring(existingRecord){
 const editing=!!(existingRecord&&typeof existingRecord==='object'&&existingRecord.id!==undefined&&existingRecord.id!==null);
 existingRecord=editing?existingRecord:null;
 const accounts=selectableAccounts();
 const cats=[...(data.categories?.expense||[]),...(data.categories?.income||[])];
 const record=existingRecord||{};
 const escVal=v=>esc(String(v==null?'':v));
 const html='<div class="quick-add-overlay form-editor-overlay" id="recurringModal"><section class="quick-add-sheet form-editor-sheet" role="dialog" aria-modal="true" aria-labelledby="recurringEditorTitle"><div class="form-editor-handle" aria-hidden="true"></div><div class="pin-modal-card form-editor-card" style="text-align:left"><h3 id="recurringEditorTitle" style="margin-top:0">'+(editing?'Tekrarlayan İşlemi Düzenle':'Tekrarlayan İşlem Ekle')+'</h3>'
  +'<label class="muted" style="font-size:11px">Tür</label><div class="debt-choice" style="margin-bottom:8px"><button type="button" data-rec-type="expense" class="'+(record.type==='income'?'':'active')+'">Gider</button><button type="button" data-rec-type="income" class="'+(record.type==='income'?'active':'')+'">Gelir</button></div>'
  +'<label class="muted" style="font-size:11px">Ödeme grubu</label><select id="recKind" class="field" style="width:100%;margin-bottom:8px"><option value="other" '+(record.recurringKind==='other'||!record.recurringKind?'selected':'')+'>Diğer tekrarlayan işlem</option><option value="subscription" '+(record.recurringKind==='subscription'?'selected':'')+'>Abonelik (Netflix, Spotify vb.)</option><option value="fixed" '+(record.recurringKind==='fixed'?'selected':'')+'>Sabit gider (kira, fatura vb.)</option></select>'
  +'<label class="muted" style="font-size:11px">Ad</label><input id="recName" class="field" placeholder="Örn: Netflix, Kira, Maaş" value="'+escVal(record.name)+'" style="width:100%;margin-bottom:8px">'
  +'<label class="muted" style="font-size:11px">Tutar</label><div class="amount-field" style="margin-bottom:8px"><span>₺</span><small class="amount-expression-hint">Birden fazla tutarı + ile toplayabilirsin</small><input id="recAmount" inputmode="decimal" placeholder="0" value="'+(record.amount!=null?escVal(record.amount):'')+'"></div>'
  +'<label class="muted" style="font-size:11px">Kategori</label><select id="recCat" class="field" style="width:100%;margin-bottom:8px">'+cats.map(c=>'<option value="'+esc(c)+'" '+(c===record.category?'selected':'')+'>'+esc(c)+'</option>').join('')+'</select>'
  +'<label class="muted" style="font-size:11px">Hesap</label><select id="recAccount" class="field" style="width:100%;margin-bottom:8px">'+accounts.map(a=>'<option value="'+esc(a.name)+'" '+(a.name===record.account?'selected':'')+'>'+esc(a.name)+'</option>').join('')+'</select>'
  +'<label class="muted" style="font-size:11px">Ayın günü (1-31)</label><input id="recDay" class="field" type="number" min="1" max="31" step="1" inputmode="numeric" value="'+(record.dayOfMonth||1)+'" style="width:100%;margin-bottom:5px">'
  +'<small class="muted" style="display:block;font-size:10px;margin:-1px 0 10px">29, 30 veya 31 seçildiğinde, daha kısa aylarda ayın son günü kullanılır.</small>'
  +'<label class="muted" style="font-size:11px">Fatura kesim günü (1-31) · isteğe bağlı</label><input id="recStatementDay" class="field" type="number" min="1" max="31" step="1" inputmode="numeric" placeholder="Örn. 15" value="'+(record.statementDay!=null?escVal(record.statementDay):'')+'" style="width:100%;margin-bottom:8px">'
  +'<label class="muted" style="font-size:11px">Son ödeme günü (1-31) · isteğe bağlı</label><input id="recPaymentDueDay" class="field" type="number" min="1" max="31" step="1" inputmode="numeric" placeholder="Örn. 28" value="'+(record.paymentDueDay!=null?escVal(record.paymentDueDay):'')+'" style="width:100%;margin-bottom:12px">'
  +'<div class="pin-actions"><button class="pin-cancel" id="recCancel">Vazgeç</button><button class="pin-primary" id="recSave">'+(editing?'Değişiklikleri Kaydet':'Kaydet')+'</button></div></div></section></div>';
 document.body.insertAdjacentHTML('beforeend',html);
 const m=document.getElementById('recurringModal');
 let type=record.type==='income'?'income':'expense';
 const recKindSelect=document.getElementById('recKind');
 if(recKindSelect)recKindSelect.disabled=type==='income';
 document.querySelectorAll('[data-rec-type]').forEach(b=>b.onclick=()=>{type=b.dataset.recType;document.querySelectorAll('[data-rec-type]').forEach(x=>x.classList.remove('active'));b.classList.add('active');if(recKindSelect){recKindSelect.disabled=type==='income';if(type==='income')recKindSelect.value='other';syncStyledSelectLabel('recKind')}});
 document.getElementById('recCancel').onclick=()=>m.remove();
 document.getElementById('recSave').onclick=()=>{
   if(m.dataset.saving==='1')return;
   const name=document.getElementById('recName').value.trim();
   const recurringKind=type==='income'?'other':(document.getElementById('recKind')?.value||'other');
   const amount=parseMoneyExpression(document.getElementById('recAmount').value);
   const category=document.getElementById('recCat').value;
   const account=document.getElementById('recAccount').value;
   const dayOfMonth=Number(document.getElementById('recDay').value);
   const statementDay=optionalRecurringDayValue(document.getElementById('recStatementDay').value);
   const paymentDueDay=optionalRecurringDayValue(document.getElementById('recPaymentDueDay').value);
   if(!name||!Number.isFinite(amount)||amount<=0){showAlertCard('Ad ve geçerli tutar girin.','Eksik bilgi','error');return}
   if(!Number.isInteger(dayOfMonth)||dayOfMonth<1||dayOfMonth>31){showAlertCard('Ayın günü 1 ile 31 arasında olmalıdır.','Geçersiz gün','error');return}
   if(Number.isNaN(statementDay)||Number.isNaN(paymentDueDay)){showAlertCard('Fatura kesim ve son ödeme günleri 1 ile 31 arasında olmalıdır.','Geçersiz fatura tarihi','error');return}
   data.recurring=Array.isArray(data.recurring)?data.recurring:[];
   const normalizedName=name.toLocaleLowerCase('tr-TR').replace(/\s+/g,' ').trim();
   const duplicate=data.recurring.find(r=>{
     if(!r|| (editing&&String(r.id)===String(record.id)))return false;
     const sameName=String(r.name||'').toLocaleLowerCase('tr-TR').replace(/\s+/g,' ').trim()===normalizedName;
     return sameName&&String(r.type||'expense')===type&&Math.abs(Number(r.amount||0)-amount)<0.005&&String(r.category||'')===String(category||'')&&String(r.account||'')===String(account||'')&&Number(r.dayOfMonth||1)===dayOfMonth&&String(r.statementDay??'')===String(statementDay??'')&&String(r.paymentDueDay??'')===String(paymentDueDay??'')&&r.active!==false;
   });
   if(duplicate){
     m.remove();
     toast('Bu tekrarlayan işlem zaten kayıtlı. Aynı kayıt yeniden eklenmedi.');
     return;
   }
   m.dataset.saving='1';
   const saveButton=document.getElementById('recSave');
   if(saveButton){saveButton.disabled=true;saveButton.textContent='Kaydediliyor…'}
   if(editing){
     // Cloud sync may replace the in-memory data object while this editor is open.
     // Re-find by stable ID; if the remote refresh temporarily omitted it, restore
     // the edited snapshot rather than discarding the user's form submission.
     const recurringId=record.id;
     const targetIndex=data.recurring.findIndex(r=>String(r.id)===String(recurringId));
     const latest=targetIndex>=0?data.recurring[targetIndex]:null;
     const previousType=latest&&latest.type||record.type;
     const updated=Object.assign({},record,latest||{},{id:recurringId,name,amount,type,category,account,dayOfMonth,statementDay,paymentDueDay,recurringKind,active:latest?latest.active!==false:record.active!==false});
     if(targetIndex>=0)data.recurring[targetIndex]=updated;
     else data.recurring.push(updated);
     if(previousType==='income'||updated.type==='income'){
      (data.expectedIncomes||[]).filter(item=>String(item.recurringId)===String(recurringId)&&item.status==='pending').forEach(item=>{
       if(updated.type!=='income'){item.status='cancelled';item.cancelledAt=new Date().toISOString();return}
       const month=String(item.recurringMonth||item.date||'').slice(0,7).split('-').map(Number);
       Object.assign(item,{name:updated.name,amount:Math.round(Math.abs(Number(updated.amount)||0)*100)/100,category:updated.category||'Diğer',account:updated.account,updatedAt:new Date().toISOString()});
       if(month.length===2&&month[0]&&month[1]){const due=recurringDateForMonth(month[0],month[1]-1,updated.dayOfMonth);item.date=localDateISO(due)}
      });
     }
   }else{
     data.recurring.push({id:'rec-'+Date.now()+'-'+Math.random().toString(36).slice(2,8),name,amount,type,category,account,dayOfMonth,statementDay,paymentDueDay,recurringKind,active:true,createdAt:new Date().toISOString(),generatedMonths:[],expectedMonths:[]});
   }
   save();m.remove();
   try{processRecurring()}catch(error){console.warn('Düzenli ödeme güncellenemedi:',error)}
   recurringView=recurringKind;
   page=transactionsView==='recurring'?'transactions':'recurring';render();toast(editing?'Tekrarlayan işlem güncellendi.':'Tekrarlayan işlem eklendi.');
 };
 m.onclick=e=>{if(e.target===m)m.remove()};
}
let monthMenuOutsideClickInstalled=false;
function installMonthMenuOutsideClick(){
 if(monthMenuOutsideClickInstalled)return;
 monthMenuOutsideClickInstalled=true;
 document.addEventListener('click',event=>{
  const mt=document.getElementById('monthTrigger'),mm=document.getElementById('monthMenu');
  if(mt&&mm&&!mm.contains(event.target)&&event.target!==mt){mm.hidden=true;mt.setAttribute('aria-expanded','false')}
  const bmt=document.getElementById('budgetMonthTrigger'),bmm=document.getElementById('budgetMonthMenu');
  if(bmt&&bmm&&!bmm.contains(event.target)&&event.target!==bmt){bmm.hidden=true;bmt.setAttribute('aria-expanded','false')}
 });
}
function bind(){
 // Keep primary navigation and home actions responsive even if an optional
 // enhancement later in this large binder fails on a particular browser.
 const bindPrimaryActions=()=>{
  // One capture-phase interaction bridge keeps the new Bütçem shell and the
  // legacy Denge finance runtime in sync, including after innerHTML rerenders.
  if(!window.__dengePrimaryClickBridge){
   window.__dengePrimaryClickBridge=true;
   document.addEventListener('click',event=>{
    const target=event.target instanceof Element?event.target:null;
    if(!target)return;
    const monthApplyButton=target.closest('[data-dashboard-month-apply]');
    if(monthApplyButton){
     event.preventDefault();event.stopImmediatePropagation();
     const monthInput=document.getElementById('dashboardMonthPicker'),value=String(monthInput&&monthInput.value||'');
     if(/^\d{4}-\d{2}$/.test(value)){dashboardMonth=value;render(true)}else toast('Geçerli bir ay seç.','error');
     return;
    }
    const navButton=target.closest('[data-nav]');
    if(navButton&&navButton.dataset.nav){
     event.preventDefault();event.stopImmediatePropagation();
     const moreRoot=document.getElementById('premiumMoreRoot');
     if(navButton.classList.contains('premium-more-link')||navButton.closest('.mobile-more-grid')){
      moreRoot?.classList.remove('is-open');document.body.style.overflow='';
     }
     nav(navButton.dataset.nav);return;
    }
    const addButton=target.closest('[data-home-add]');
    if(addButton){
     event.preventDefault();event.stopImmediatePropagation();
     window.homeAddType=addButton.dataset.homeAdd;nav('add');return;
    }
    if(target.closest('[data-home-accounts]')&&!target.closest('#hide')){
     event.preventDefault();event.stopImmediatePropagation();nav('accounts');return;
    }
    if(target.closest('[data-home-expected-income]')){
     event.preventDefault();event.stopImmediatePropagation();
     transactionsView='expected';expectedIncomeFilter='pending';page='transactions';render(true);return;
    }
    if(target.closest('[data-home-all-transactions]')){
     event.preventDefault();event.stopImmediatePropagation();
     transactionsView='history';filter='activity';q='';searchOpen=false;nav('transactions');return;
    }
    if(target.closest('#quickAddFab')){
     event.preventDefault();event.stopImmediatePropagation();showQuickAddChooser();
    }
   },true);
  }
  document.querySelectorAll('[data-nav]').forEach(b=>b.onclick=()=>{if(b.dataset.nav)nav(b.dataset.nav)});
  document.querySelectorAll('[data-home-add]').forEach(b=>b.onclick=()=>{window.homeAddType=b.dataset.homeAdd;nav('add')});
  const balanceDetails=document.querySelector('[data-home-balance-details]');if(balanceDetails)balanceDetails.onclick=()=>nav('accounts');
  const expected=document.querySelector('[data-home-expected-income]');
  if(expected)expected.onclick=()=>{transactionsView='expected';expectedIncomeFilter='pending';page='transactions';render(true)};
  const fab=document.getElementById('quickAddFab');
  if(fab)fab.onclick=()=>showQuickAddChooser();
  const noteSave=document.getElementById('saveWidgetNote');
  if(noteSave)noteSave.onclick=()=>{const input=document.getElementById('widgetNoteInput');data.widgetNote=String(input&&input.value||'').trim().slice(0,100);save();render();toast(data.widgetNote?'Widget notu kaydedildi.':'Widget notu temizlendi.')};
 };
 bindPrimaryActions();
 if(page==='mutabakat')bindMutabakatControls();
 const mutabakatIntroContinue=document.getElementById('mutabakatIntroContinue');
 if(mutabakatIntroContinue)mutabakatIntroContinue.onclick=()=>{data.settings=data.settings||{};data.settings.mutabakatIntroSeen=true;save();const welcome=document.getElementById('mutabakatWelcome');if(welcome)welcome.remove()};
 const mutabakatWelcome=document.getElementById('mutabakatWelcome');
 if(mutabakatWelcome)mutabakatWelcome.onclick=e=>{if(e.target===mutabakatWelcome){data.settings=data.settings||{};data.settings.mutabakatIntroSeen=true;save();mutabakatWelcome.remove()}};
 const ysAccountForActions=(data.accounts||[]).find(isYsCourierAccount);const openYsWeeklySettlement=document.getElementById('openYsWeeklySettlement');if(openYsWeeklySettlement&&ysAccountForActions)openYsWeeklySettlement.onclick=()=>showYsWalletManualEntryModal('weekly_settlement');const openYsMutabakat=document.getElementById('openYsMutabakat');if(openYsMutabakat&&ysAccountForActions)openYsMutabakat.onclick=()=>showYsReconciliationModal(ysAccountForActions.name);
 const ysMutabakatHistory=document.getElementById('ysMutabakatHistory');if(ysMutabakatHistory)ysMutabakatHistory.onclick=()=>{filter='ys_wallet';transactionsView='history';nav('transactions')};
 installMonthMenuOutsideClick();enhanceNativePickers(document.getElementById('app'));installPickerObserver();creditBindActions();if(page==='paymentCalendar'&&paymentCalendar)paymentCalendar.bind();document.querySelectorAll('[data-transactions-more]').forEach(b=>b.onclick=()=>{transactionLimit+=30;render()});document.querySelectorAll('[data-transactions-less]').forEach(b=>b.onclick=()=>{transactionLimit=Math.max(30,transactionLimit-30);render()});document.querySelectorAll('[data-home-all-transactions]').forEach(b=>b.onclick=()=>{transactionsView='history';filter='activity';q='';searchOpen=false;nav('transactions')});document.querySelectorAll('[data-notification-filter]').forEach(button=>button.onclick=()=>{notificationFilter=button.dataset.notificationFilter||'all';render(true)});document.querySelectorAll('[data-notification-read]').forEach(button=>button.onclick=()=>{const item=(data.notifications||[]).find(entry=>String(entry.id)===String(button.dataset.notificationRead));if(item&&!item.readAt){item.readAt=new Date().toISOString();item.updatedAt=item.readAt;persistNotificationHistory();render(true)}});document.querySelectorAll('[data-notification-category]').forEach(button=>button.onclick=()=>{const key=button.dataset.notificationCategory;if(!key||!(key in data.settings.notificationCategories))return;data.settings.notificationCategories[key]=data.settings.notificationCategories[key]===false;save();render(true);toast('Bildirim kategorisi tercihi kaydedildi.')});const notificationQuietEnabled=document.getElementById('notificationQuietEnabled');if(notificationQuietEnabled)notificationQuietEnabled.onclick=()=>{data.settings.quietHoursEnabled=data.settings.quietHoursEnabled===false;save();render(true);toast(data.settings.quietHoursEnabled?'Sessiz saatler etkinleştirildi.':'Sessiz saatler kapatıldı.')};['notificationQuietStart','notificationQuietEnd'].forEach(id=>{const field=document.getElementById(id);if(field)field.onchange=()=>{const key=id==='notificationQuietStart'?'quietHoursStart':'quietHoursEnd';if(/^([01]\\d|2[0-3]):[0-5]\\d$/.test(field.value)){data.settings[key]=field.value;save();toast('Sessiz saat ayarı kaydedildi.')}}});const markAllNotificationsRead=document.getElementById('markAllNotificationsRead');if(markAllNotificationsRead)markAllNotificationsRead.onclick=()=>{const now=new Date().toISOString();(data.notifications||[]).forEach(item=>{if(item&&!item.readAt){item.readAt=now;item.updatedAt=now}});persistNotificationHistory();render(true);toast('Bildirimler okundu olarak işaretlendi.')};const clearNotificationHistory=document.getElementById('clearNotificationHistory');if(clearNotificationHistory)clearNotificationHistory.onclick=()=>{const count=(data.notifications||[]).filter(item=>item&&item.readAt).length;if(!count)return;if(!window.confirm('Okunmuş '+count+' bildirim geçmişten kalıcı olarak silinsin mi?'))return;data.notifications=(data.notifications||[]).filter(item=>item&&!item.readAt);persistNotificationHistory();render(true);toast('Okunmuş bildirim geçmişi temizlendi.')};const budgetNotificationsToggle=document.getElementById('budgetNotificationsToggle'),budgetNotificationsPanel=document.getElementById('budgetNotificationsPanel');if(budgetNotificationsToggle&&budgetNotificationsPanel){budgetNotificationsToggle.onclick=()=>{const expanded=budgetNotificationsToggle.getAttribute('aria-expanded')!=='true';budgetNotificationsToggle.setAttribute('aria-expanded',String(expanded));budgetNotificationsPanel.hidden=!expanded;}}document.querySelectorAll('[data-networth-range]').forEach(b=>b.onclick=()=>{window.netWorthRange=b.dataset.networthRange;render(true)});const netWorthDateInput=document.getElementById('netWorthAsOfDate');if(netWorthDateInput)netWorthDateInput.onchange=()=>{if(/^\d{4}-\d{2}-\d{2}$/.test(netWorthDateInput.value)){netWorthAsOfDate=netWorthDateInput.value;render(true)}};const debtOverviewAdd=document.getElementById('debtOverviewAdd');if(debtOverviewAdd)debtOverviewAdd.onclick=()=>{window.homeAddType='debt';nav('add')};
 const addDetailedDebt=document.getElementById('addDetailedDebt');if(addDetailedDebt)addDetailedDebt.onclick=()=>showDebtRecordModal();
 document.querySelectorAll('[data-debt-payment]').forEach(b=>b.onclick=()=>showDebtPaymentModal(b.dataset.debtPayment));
 document.querySelectorAll('[data-debt-edit]').forEach(b=>b.onclick=()=>showDebtRecordModal(b.dataset.debtEdit));
 document.querySelectorAll('[data-debt-delete]').forEach(b=>b.onclick=()=>showDebtDeleteConfirm(b.dataset.debtDelete));
 document.querySelectorAll('[data-debt-history]').forEach(b=>b.onclick=()=>{
  const debt=(data.debts||[]).find(d=>String(d.id)===String(b.dataset.debtHistory));if(!debt)return;
  const rows=(debt.payments||[]).map(p=>{
   const tx=(data.transactions||[]).find(t=>String(t.debtPaymentId||'')===String(p.id))||(data.transactions||[]).find(t=>String(t.debtId||'')===String(debt.id)&&isDebtPaymentTransaction(t)&&String(t.date||'')===String(p.date||'')&&Math.abs(Number(t.amount)||0)===Math.abs(Number(p.amount)||0));
   return '<div class="report-year-row"><span>'+esc(p.date||'')+'</span><strong>'+money(p.amount||0)+'</strong><small>Faiz '+money(p.interestPaid||0)+' · Anapara '+money(p.principalPaid||0)+'</small><div class="debt-row-actions"><button type="button" class="secondary" data-payment-edit="'+esc(String(p.id))+'">Düzenle</button>'+(tx?'<button type="button" class="secondary danger" data-payment-delete="'+esc(String(tx.id))+'">Sil</button>':'')+'</div></div>';
  }).join('');
  const modal=document.createElement('div');modal.className='settings-modal';modal.innerHTML='<div class="settings-modal-card goal-modal-card"><h3>'+esc(debt.person||'Kişi')+' · Ödeme geçmişi</h3>'+(rows||'<p>Henüz ödeme hareketi yok.</p>')+'<button type="button" class="modal-close" id="debtHistoryClose">Kapat</button></div>';document.body.appendChild(modal);
  modal.querySelector('#debtHistoryClose').onclick=()=>modal.remove();
  modal.querySelectorAll('[data-payment-edit]').forEach(button=>button.onclick=()=>{modal.remove();showDebtPaymentEditModal(debt.id,button.dataset.paymentEdit)});
  modal.querySelectorAll('[data-payment-delete]').forEach(button=>button.onclick=()=>{const tx=findTx(button.dataset.paymentDelete);modal.remove();if(tx)showTransactionDelete(tx.id)});
  modal.onclick=e=>{if(e.target===modal)modal.remove()};
 });const debtOverviewHistory=document.getElementById('debtOverviewHistory');if(debtOverviewHistory)debtOverviewHistory.onclick=()=>{filter='debt';transactionsView='history';nav('transactions')};const saveWidgetNote=document.getElementById('saveWidgetNote');if(saveWidgetNote)saveWidgetNote.onclick=()=>{const input=document.getElementById('widgetNoteInput');data.widgetNote=String(input&&input.value||'').trim().slice(0,100);save();render();toast(data.widgetNote?'Widget notu kaydedildi.':'Widget notu temizlendi.')};const expectedHomeButton=document.querySelector('[data-home-expected-income]');if(expectedHomeButton)expectedHomeButton.onclick=()=>{transactionsView='expected';expectedIncomeFilter='pending';page='transactions';render(true)};const quickAddFabButton=document.getElementById('quickAddFab');if(quickAddFabButton)quickAddFabButton.onclick=()=>{window.homeAddType=null;nav('add')};const quickAddOverlay=document.getElementById('quickAddOverlay');if(quickAddOverlay){quickAddOverlay.onclick=e=>{if(e.target===quickAddOverlay)nav('home')};const quickAddSheet=quickAddOverlay.querySelector('.quick-add-sheet');if(quickAddSheet){quickAddSheet.onclick=e=>e.stopPropagation();const handle=quickAddSheet.querySelector('.quick-add-sheet-handle');if(handle&&handle.dataset.gestureBound!=='1'){handle.dataset.gestureBound='1';let startY=0,lastY=0,pointerId=null;const resetDrag=()=>{pointerId=null;quickAddSheet.style.transition='transform .2s cubic-bezier(.2,.8,.2,1)';quickAddSheet.style.transform=''};handle.addEventListener('pointerdown',e=>{if(e.button!==undefined&&e.button!==0)return;pointerId=e.pointerId;startY=e.clientY;lastY=startY;quickAddSheet.style.transition='none';if(handle.setPointerCapture)handle.setPointerCapture(pointerId)});handle.addEventListener('pointermove',e=>{if(pointerId!==e.pointerId)return;lastY=e.clientY;const offset=Math.max(0,lastY-startY);quickAddSheet.style.transform='translateY('+Math.min(offset,260)+'px)'});handle.addEventListener('pointerup',e=>{if(pointerId!==e.pointerId)return;const dismiss=lastY-startY>96;pointerId=null;quickAddSheet.style.transition='transform .2s cubic-bezier(.2,.8,.2,1)';if(dismiss){quickAddSheet.style.transform='translateY(100%)';setTimeout(()=>{if(page==='add')nav('home')},180)}else quickAddSheet.style.transform=''});handle.addEventListener('pointercancel',resetDrag)}}}document.querySelectorAll('[data-nav]').forEach(b=>b.onclick=()=>{if(b.dataset.nav)nav(b.dataset.nav)});document.querySelectorAll('[data-open-notification-center]').forEach(b=>b.onclick=e=>{e.preventDefault();e.stopPropagation();notificationFilter='all';nav('notificationCenter')});document.querySelectorAll('[data-open-notification-history]').forEach(b=>b.onclick=e=>{e.preventDefault();e.stopPropagation();nav('notificationHistory')});document.querySelectorAll('[data-notification-preferences-back]').forEach(b=>b.onclick=e=>{e.preventDefault();e.stopPropagation();nav('settings')});document.querySelectorAll('[data-notification-history-back]').forEach(b=>b.onclick=e=>{e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();notificationFilter='all';nav('notificationCenter')});
 const addReminder=document.getElementById('addReminder')||document.getElementById('addReminderEmpty');if(addReminder)addReminder.onclick=()=>showReminderEditor();
 document.querySelectorAll('[data-reminder-toggle]').forEach(b=>b.onclick=()=>{const r=(data.reminders||[]).find(x=>String(x.id)===String(b.dataset.reminderToggle));if(!r)return;r.active=r.active===false;save();render(true);toast(r.active?'Hatırlatma etkinleştirildi.':'Hatırlatma duraklatıldı.')});
 document.querySelectorAll('[data-reminder-edit]').forEach(b=>b.onclick=()=>{const r=(data.reminders||[]).find(x=>String(x.id)===String(b.dataset.reminderEdit));if(r)showReminderEditor(r)});
 document.querySelectorAll('[data-reminder-del]').forEach(b=>b.onclick=()=>{const id=b.dataset.reminderDel,r=(data.reminders||[]).find(x=>String(x.id)===String(id));if(!r)return;const modal=document.createElement('div');modal.className='settings-modal';modal.innerHTML='<div class="pin-modal-card"><div class="pin-modal-icon">'+sicon('trash')+'</div><h3>Hatırlatmayı sil?</h3><p>'+esc(r.title||'Hatırlatma')+' kaydı silinecek.</p><div class="pin-actions"><button class="pin-cancel" id="remDeleteCancel">Vazgeç</button><button class="pin-primary" id="remDeleteOk">Sil</button></div></div>';document.body.appendChild(modal);modal.querySelector('#remDeleteCancel').onclick=()=>modal.remove();modal.querySelector('#remDeleteOk').onclick=()=>{data.reminders=(data.reminders||[]).filter(x=>String(x.id)!==String(id));save();modal.remove();render(true);toast('Hatırlatma silindi.')};modal.onclick=e=>{if(e.target===modal)modal.remove()}});
 document.querySelectorAll('[data-transactions-view]').forEach(b=>b.onclick=()=>{transactionsView=['history','expected','recurring'].includes(b.dataset.transactionsView)?b.dataset.transactionsView:'history';render(true);scrollTo(0,0)});
 document.querySelectorAll('[data-expected-income-filter]').forEach(b=>b.onclick=()=>{expectedIncomeFilter=b.dataset.expectedIncomeFilter||'pending';render(true)});
 const addExpected=document.getElementById('addExpectedIncome')||document.getElementById('addExpectedIncomeEmpty');if(addExpected)addExpected.onclick=()=>showExpectedIncomeEditor();
 document.querySelectorAll('[data-expected-income-edit]').forEach(b=>b.onclick=()=>{const item=(data.expectedIncomes||[]).find(x=>String(x.id)===String(b.dataset.expectedIncomeEdit));if(item)showExpectedIncomeEditor(item)});
 document.querySelectorAll('[data-expected-income-receive]').forEach(b=>b.onclick=()=>receiveExpectedIncome(b.dataset.expectedIncomeReceive)); document.querySelectorAll('[data-expected-income-pay]').forEach(b=>b.onclick=()=>payExpectedExpense(b.dataset.expectedIncomePay));
 document.querySelectorAll('[data-expected-income-defer]').forEach(b=>b.onclick=()=>deferExpectedIncome(b.dataset.expectedIncomeDefer));
 document.querySelectorAll('[data-expected-income-cancel]').forEach(b=>b.onclick=()=>cancelExpectedIncome(b.dataset.expectedIncomeCancel));
 document.querySelectorAll('[data-recurring-view]').forEach(b=>b.onclick=()=>{recurringView=b.dataset.recurringView||'all';render(true)});
 const addRecurringBtn=document.getElementById('addRecurring')||document.getElementById('addRecurringEmpty');
 if(addRecurringBtn)addRecurringBtn.onclick=()=>showAddRecurring();
 const recurringPendingDays=document.getElementById('recurringPendingDays');if(recurringPendingDays)recurringPendingDays.onchange=()=>{data.settings.recurringPendingDays=[1,3].includes(Number(recurringPendingDays.value))?Number(recurringPendingDays.value):1;save();try{processRecurring()}catch(e){console.warn('Bekleyen giderler güncellenemedi:',e)}render(true);toast('Bekleyenlere aktarım zamanı güncellendi.')};
 document.querySelectorAll('[data-recurring-pay]').forEach(b=>b.onclick=()=>{
   const recurringId=String(b.dataset.recurringPay||'');
   try{processRecurring()}catch(error){console.warn('Düzenli ödeme hazırlanamadı:',error)}
   const pending=(data.expectedIncomes||[]).find(item=>item&&String(item.recurringId)===recurringId&&item.kind==='expense'&&item.status==='pending');
   if(!pending){toast('Bu vade için bekleyen ödeme kaydı bulunamadı. Bekleyen İşlemler bölümünü kontrol et.');return}
   payExpectedExpense(pending.id);
 });
 document.querySelectorAll('[data-recurring-toggle]').forEach(b=>b.onclick=()=>{
   const record=(data.recurring||[]).find(r=>String(r.id)===String(b.dataset.recurringToggle));
   if(!record)return;
   record.active=record.active===false;
   save();render();toast(record.active?'Tekrarlayan işlem etkinleştirildi.':'Tekrarlayan işlem duraklatıldı.');
 });
 document.querySelectorAll('[data-recurring-edit]').forEach(b=>b.onclick=()=>{
   const record=(data.recurring||[]).find(r=>String(r.id)===String(b.dataset.recurringEdit));
   if(record)showAddRecurring(record);
 });
 document.querySelectorAll('[data-recurring-del]').forEach(b=>b.onclick=()=>{
   const id=b.dataset.recurringDel;
   const record=(data.recurring||[]).find(r=>String(r.id)===String(id));
   if(!record)return;
   const modalHtml='<div class="settings-modal" id="recurringDeleteModal"><div class="pin-modal-card" style="text-align:left;max-width:330px"><div class="confirm-icon">'+sicon('trash')+'</div><h3>Tekrarlayan işlemi sil</h3><p><b>'+esc(record.name||'İşlem')+'</b> tekrar listesinden kaldırılacak. Daha önce oluşturulmuş işlemler silinmeyecek.</p><div class="pin-actions"><button type="button" class="pin-cancel" id="recDeleteCancel">Vazgeç</button><button type="button" class="pin-primary" id="recDeleteConfirm">Sil</button></div></div></div>';
   document.getElementById('recurringDeleteModal')?.remove();
   document.body.insertAdjacentHTML('beforeend',modalHtml);
   const modal=document.getElementById('recurringDeleteModal');
   document.getElementById('recDeleteCancel').onclick=()=>modal.remove();
   document.getElementById('recDeleteConfirm').onclick=()=>{
     data.recurring=(data.recurring||[]).filter(r=>String(r.id)!==String(id));
     save();modal.remove();render();toast('Tekrarlayan işlem silindi.');
   };
   modal.onclick=e=>{if(e.target===modal)modal.remove()};
 });
 const addGoalEmpty=document.getElementById('addGoalEmpty');
 if(addGoalEmpty){const ag=document.getElementById('addGoal');if(ag)addGoalEmpty.onclick=()=>ag.click();}
const profilePhotoBtn=document.getElementById('profilePhotoBtn');if(profilePhotoBtn)profilePhotoBtn.onclick=showProfilePhotoModal;document.querySelectorAll('[data-detail]').forEach(b=>b.onclick=()=>showTransactionDetail(b.dataset.detail));document.querySelectorAll('[data-analysis-mode]').forEach(b=>b.onclick=()=>{analysisMode=b.dataset.analysisMode;render()});
 document.querySelectorAll('[data-report-period]').forEach(b=>b.onclick=()=>{reportPeriod=['week','month','year'].includes(b.dataset.reportPeriod)?b.dataset.reportPeriod:'month';reportDrilldown=null;render()});document.querySelectorAll('[data-week-shift]').forEach(b=>b.onclick=()=>{const d=new Date(reportWeekStart+'T12:00:00');d.setDate(d.getDate()+Number(b.dataset.weekShift||0)*7);reportWeekStart=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');reportDrilldown=null;render()});const weekCurrent=document.querySelector('[data-week-current]');if(weekCurrent)weekCurrent.onclick=()=>{const d=new Date();d.setHours(12,0,0,0);d.setDate(d.getDate()-((d.getDay()+6)%7));reportWeekStart=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');reportDrilldown=null;render()};document.querySelectorAll('[data-report-category]').forEach(b=>b.onclick=()=>{reportDrilldown={type:b.dataset.reportType==='income'?'income':'expense',category:b.dataset.reportCategory};render()});const reportClose=document.querySelector('[data-report-close]');if(reportClose)reportClose.onclick=()=>{reportDrilldown=null;render()};const mt=document.getElementById('monthTrigger'),mm=document.getElementById('monthMenu');if(mt&&mm){mt.onclick=e=>{e.stopPropagation();mm.hidden=!mm.hidden;mt.setAttribute('aria-expanded',String(!mm.hidden))};mm.querySelectorAll('[data-month]').forEach(b=>b.onclick=()=>{analysisMonth=b.dataset.month;render()});}const bmt=document.getElementById('budgetMonthTrigger'),bmm=document.getElementById('budgetMonthMenu');if(bmt&&bmm){bmt.onclick=e=>{e.stopPropagation();bmm.hidden=!bmm.hidden;bmt.setAttribute('aria-expanded',String(!bmm.hidden))};bmm.querySelectorAll('[data-budget-month]').forEach(b=>b.onclick=()=>{budgetMonth=b.dataset.budgetMonth;render()});}const addGoal=document.getElementById('addGoal');if(addGoal)addGoal.onclick=()=>showGoalModal();
 document.querySelectorAll('[data-goal-contribute]').forEach(b=>b.onclick=()=>showGoalContributionModal(b.dataset.goalContribute));
 document.querySelectorAll('[data-goal-auto]').forEach(b=>b.onclick=()=>toggleGoalAutoContribution(b.dataset.goalAuto));
 document.querySelectorAll('[data-goal-edit]').forEach(b=>b.onclick=()=>showGoalEditModal(b.dataset.goalEdit));
 document.querySelectorAll('[data-goal-delete]').forEach(b=>b.onclick=()=>deleteGoalRecord(b.dataset.goalDelete));const addBudget=document.getElementById('addBudget');if(addBudget)addBudget.onclick=()=>showBudgetModal();document.querySelectorAll('[data-budget-cat]').forEach(b=>b.onclick=()=>showBudgetModal(b.dataset.budgetCat));document.querySelectorAll('[data-home-add]').forEach(b=>b.onclick=()=>{window.homeAddType=b.dataset.homeAdd;nav('add')});document.querySelectorAll('[data-filter]').forEach(b=>b.onclick=()=>{if(b.dataset.filter==='ys_wallet'&&!(data.accounts||[]).some(isYsCourierAccount))return;filter=b.dataset.filter;transactionLimit=30;render()});const transactionFilterToggle=document.querySelector('[data-toggle-transaction-filters]');if(transactionFilterToggle)transactionFilterToggle.onclick=()=>{transactionFiltersOpen=!transactionFiltersOpen;render()};
 document.querySelectorAll('[data-ys-reconcile]').forEach(b=>b.onclick=()=>{const ownedYsAccount=(data.accounts||[]).find(a=>isYsCourierAccount(a)&&String(a.name)===String(b.dataset.ysReconcile));if(ownedYsAccount)showYsReconciliationModal(ownedYsAccount.name)});const dateFrom=document.getElementById('transactionDateFrom'),dateTo=document.getElementById('transactionDateTo'),accountFilterSelect=document.getElementById('transactionAccountFilter'),categoryFilterSelect=document.getElementById('transactionCategoryFilter');if(dateFrom)dateFrom.onchange=()=>{transactionDateFrom=dateFrom.value;transactionLimit=30;render()};if(dateTo)dateTo.onchange=()=>{transactionDateTo=dateTo.value;transactionLimit=30;render()};if(accountFilterSelect)accountFilterSelect.onchange=()=>{transactionAccountFilter=accountFilterSelect.value;transactionLimit=30;render()};if(categoryFilterSelect)categoryFilterSelect.onchange=()=>{transactionCategoryFilter=categoryFilterSelect.value;transactionLimit=30;render()};document.querySelectorAll('[data-date-clear]').forEach(b=>b.onclick=()=>{filter='activity';transactionDateFrom='';transactionDateTo='';transactionAccountFilter='all';transactionCategoryFilter='all';q='';searchOpen=false;transactionLimit=30;render()});document.querySelectorAll('[data-del]').forEach(b=>b.onclick=()=>deleteTransactionAndSync(b.dataset.del));document.querySelectorAll('[data-cat-type]').forEach(b=>b.onclick=()=>{window.catType=b.dataset.catType;render()});const addCategory=document.getElementById('addCategory');if(addCategory)addCategory.onclick=()=>openAddCategoryModal(addCategory.dataset.categoryAdd||window.catType||'expense');document.querySelectorAll('[data-category-empty-add]').forEach(b=>b.onclick=()=>openAddCategoryModal(b.dataset.categoryEmptyAdd||window.catType||'expense'));
document.querySelectorAll('[data-cat-edit]').forEach(b=>b.onclick=e=>{e.stopPropagation();openEditCategoryModal(window.catType||'expense',b.dataset.catEdit);});
document.querySelectorAll('[data-cat-delete]').forEach(b=>b.onclick=e=>{e.stopPropagation();confirmDeleteCategory(window.catType||'expense',b.dataset.catDelete);});
bindCategoryReorder();
const openSearch=document.getElementById('openSearch');if(openSearch)openSearch.onclick=()=>{searchOpen=true;render();setTimeout(()=>{const x=document.getElementById('search');if(x)x.focus()},0)};const s=document.getElementById('search');if(s){s.oninput=e=>{q=e.target.value;transactionLimit=30;searchOpen=true;render();const x=document.getElementById('search');if(x){x.focus();x.setSelectionRange(x.value.length,x.value.length)}}}const h=document.getElementById('hide');if(h)h.onclick=e=>{e.preventDefault();e.stopPropagation();hide=!hide;render()};const homeAccounts=document.querySelector('[data-home-accounts]');if(homeAccounts){homeAccounts.addEventListener('click',e=>{if(e.target.closest('#hide'))return;nav('accounts')});homeAccounts.addEventListener('keydown',e=>{if(e.target===homeAccounts&&(e.key==='Enter'||e.key===' ')){e.preventDefault();nav('accounts')}})}const appLanguageButton=document.getElementById('appLanguage');if(appLanguageButton)appLanguageButton.onclick=()=>showAppLanguage();const theme=document.getElementById('theme');if(theme)theme.onclick=()=>showTheme();const notify=document.getElementById('notify');if(notify)notify.onclick=()=>setNotificationsEnabled(!(data.settings.notifications&&notificationPermissionGranted()));const quickActionNotification=document.getElementById('quickActionNotification');if(quickActionNotification)quickActionNotification.onclick=()=>{data.settings.quickActionNotification=data.settings.quickActionNotification===false;save();try{if(isNativeAndroidBridge()&&typeof AndroidBridge.setQuickActionNotificationEnabled==='function')AndroidBridge.setQuickActionNotificationEnabled(data.settings.quickActionNotification)}catch(error){console.warn('Android hızlı işlem bildirimi ayarlanamadı:',error)}render();toast(data.settings.quickActionNotification?'Bildirim paneli hızlı işlem kartı açıldı.':'Bildirim paneli hızlı işlem kartı kapatıldı.')};const budget80=document.getElementById('budgetAlert80');if(budget80)budget80.onclick=()=>{data.settings.budgetAlert80=data.settings.budgetAlert80===false;save();render();toast(data.settings.budgetAlert80?'%80 bütçe uyarısı açıldı.':'%80 bütçe uyarısı kapatıldı.')};const budget100=document.getElementById('budgetAlert100');if(budget100)budget100.onclick=()=>{data.settings.budgetAlert100=data.settings.budgetAlert100===false;save();render();toast(data.settings.budgetAlert100?'Bütçe aşım uyarısı açıldı.':'Bütçe aşım uyarısı kapatıldı.')};const recurringReminders=document.getElementById('recurringReminders');if(recurringReminders)recurringReminders.onclick=()=>{data.settings.recurringReminders=data.settings.recurringReminders===false;save();render();toast(data.settings.recurringReminders?'Tekrarlayan ödeme hatırlatmaları açıldı.':'Tekrarlayan ödeme hatırlatmaları kapatıldı.')};const expectedPaymentReminders=document.getElementById('expectedPaymentReminders');if(expectedPaymentReminders)expectedPaymentReminders.onclick=()=>{data.settings.expectedPaymentReminders=data.settings.expectedPaymentReminders===false;save();render();toast(data.settings.expectedPaymentReminders?'Beklenen gelir / gider hatırlatmaları açıldı.':'Beklenen gelir / gider hatırlatmaları kapatıldı.')};const goalContributionReminders=document.getElementById('goalContributionReminders');if(goalContributionReminders)goalContributionReminders.onclick=()=>{data.settings.goalContributionReminders=data.settings.goalContributionReminders===false;save();render();toast(data.settings.goalContributionReminders?'Hedef katkı hatırlatmaları açıldı.':'Hedef katkı hatırlatmaları kapatıldı.')};const syncErrorReminders=document.getElementById('syncErrorReminders');if(syncErrorReminders)syncErrorReminders.onclick=()=>{data.settings.syncErrorReminders=data.settings.syncErrorReminders===false;save();render();toast(data.settings.syncErrorReminders?'Cloud eşitleme uyarıları açıldı.':'Cloud eşitleme uyarıları kapatıldı.')};const sendDailyRoutineTest=kind=>{if(!isNativeAndroidBridge()||typeof AndroidBridge.sendDailyRoutineTest!=='function'){toast('Test bildirimi yalnızca Android uygulamasında gönderilebilir.');return;}try{const ok=AndroidBridge.sendDailyRoutineTest(kind);toast(ok?'Test bildirimi Android bildirim çubuğuna gönderildi.':'Test bildirimi gönderilemedi. Bildirim iznini kontrol et.');}catch(error){toast('Android test bildirimi çağrısı başarısız oldu.');}};const testMorningRoutine=document.getElementById('testMorningRoutine');if(testMorningRoutine)testMorningRoutine.onclick=()=>sendDailyRoutineTest('morning');const testEveningRoutine=document.getElementById('testEveningRoutine');if(testEveningRoutine)testEveningRoutine.onclick=()=>sendDailyRoutineTest('evening');const dailyRoutineMorningEnabled=document.getElementById('dailyRoutineMorningEnabled');if(dailyRoutineMorningEnabled)dailyRoutineMorningEnabled.onclick=()=>{data.settings.dailyRoutineMorningEnabled=data.settings.dailyRoutineMorningEnabled===false;save();render();toast(data.settings.dailyRoutineMorningEnabled?'Sabah finans hatırlatması açıldı.':'Sabah finans hatırlatması kapatıldı.')};const dailyRoutineEveningEnabled=document.getElementById('dailyRoutineEveningEnabled');if(dailyRoutineEveningEnabled)dailyRoutineEveningEnabled.onclick=()=>{data.settings.dailyRoutineEveningEnabled=data.settings.dailyRoutineEveningEnabled===false;save();render();toast(data.settings.dailyRoutineEveningEnabled?'Akşam rapor hatırlatması açıldı.':'Akşam rapor hatırlatması kapatıldı.')};[['dailyRoutineMorningTime','dailyRoutineMorningTime'],['dailyRoutineEveningTime','dailyRoutineEveningTime']].forEach(([id,key])=>{const field=document.getElementById(id);if(field)field.onchange=()=>{if(/^([01]\\d|2[0-3]):[0-5]\\d$/.test(field.value)){data.settings[key]=field.value;save();toast('Günlük finans rutini saati kaydedildi.')}}});const reminderLead=document.getElementById('recurringReminderDays');if(reminderLead)reminderLead.onchange=()=>{data.settings.recurringReminderDays=Number(reminderLead.value);save();toast('Ödeme hatırlatma süresi güncellendi.')};const recurringTime=document.getElementById('recurringReminderTime');if(recurringTime)recurringTime.onchange=()=>{data.settings.recurringReminderTime=recurringTime.value||'09:00';save();toast('Bildirim saati güncellendi.')};
['quietHoursStart','quietHoursEnd'].forEach(id=>{const field=document.getElementById(id);if(field)field.onchange=()=>{data.settings[id]=field.value||(id==='quietHoursStart'?'22:00':'08:00');save();toast('Sessiz saatler kaydedildi.')}});const debtDueReminders=document.getElementById('debtDueReminders');if(debtDueReminders)debtDueReminders.onclick=()=>{data.settings.debtDueReminders=data.settings.debtDueReminders===false; (data.debts||[]).forEach(syncDebtReminder);save();render();toast(data.settings.debtDueReminders?'Borç vade uyarıları açıldı.':'Borç vade uyarıları kapatıldı.')};
const debtReminderDays=document.getElementById('debtReminderDays');if(debtReminderDays)debtReminderDays.onchange=()=>{data.settings.debtReminderDays=Number(debtReminderDays.value);(data.debts||[]).forEach(d=>{if(d&&d.dueDate){d.reminderDays=data.settings.debtReminderDays;syncDebtReminder(d)}});save();toast('Borç vade hatırlatma süresi güncellendi.')};
const noSpendReminder=document.getElementById('noSpendReminder');if(noSpendReminder)noSpendReminder.onclick=()=>{data.settings.noSpendReminder=!data.settings.noSpendReminder;save();render();toast(data.settings.noSpendReminder?'Nazik günlük hatırlatma açıldı.':'Nazik günlük hatırlatma kapatıldı.')};
const noSpendReminderTime=document.getElementById('noSpendReminderTime');if(noSpendReminderTime)noSpendReminderTime.onchange=()=>{data.settings.noSpendReminderTime=noSpendReminderTime.value||'20:00';save();toast('Nazik hatırlatma saati güncellendi.')};const exactAlarmPermission=document.getElementById('exactAlarmPermission');if(exactAlarmPermission)exactAlarmPermission.onclick=()=>{try{AndroidBridge.requestExactAlarmPermission();toast('Tam zamanlı bildirim izni için Android ayarları açılıyor…')}catch(e){showAlertCard('Tam zamanlı bildirim ayarı açılamadı. Android uygulama ayarlarından Özel uygulama erişimi bölümünü kontrol et.','Denge bildirimleri','error')}};const currency=document.getElementById('currency');if(currency)currency.onclick=()=>showCurrency();const security=document.getElementById('security');if(security)security.onclick=()=>{if(data.settings.security){showPinConfirm('Güvenlik kilidini kapat','PIN korumasını kapatmak için mevcut PIN’ini gir.',pin=>{data.settings.security=false;data.settings.pin='';save();render();toast('Güvenlik kilidi kapatıldı.')})}else{showPinCreate()}};const clearCache=document.getElementById('clearCache');if(clearCache)clearCache.onclick=()=>showActionConfirm('Önbelleği temizle','Yalnızca geçici uygulama dosyaları temizlenecek. Finans kayıtların, hesapların, oturumun ve bekleyen bulut eşitleme kayıtların korunacak.','Temizle',async()=>{try{if(!('caches'in window))throw new Error('Bu cihaz önbellek temizlemeyi desteklemiyor.');const keys=await caches.keys();const appCaches=keys.filter(key=>key.startsWith('denge-static-'));await Promise.all(appCaches.map(key=>caches.delete(key)));toast('Uygulama önbelleği temizlendi.');setTimeout(()=>location.reload(),500)}catch(error){showAlertCard('Önbellek temizlenemedi: '+String(error&&error.message||error),'Önbellek temizliği','error')}},'cache-clean');const clearData=document.getElementById('clearData');if(clearData)clearData.onclick=()=>showClearDataConfirm();const migrationDetailsToggle=document.getElementById('migrationDetailsToggle');if(migrationDetailsToggle)migrationDetailsToggle.onclick=()=>{const panel=document.getElementById('migrationDetailsPanel');if(!panel)return;const expanded=migrationDetailsToggle.getAttribute('aria-expanded')==='true';migrationDetailsToggle.setAttribute('aria-expanded',expanded?'false':'true');panel.hidden=expanded;};const migrationBackupInfo=document.getElementById('migrationBackupInfo');if(migrationBackupInfo)migrationBackupInfo.onclick=()=>{const exportButton=document.getElementById('exportData');if(exportButton)exportButton.click();else showAlertCard('Ayarlar > Veri yönetimi bölümünden yedekleme yapabilirsin.','Yedekleme','info')};const exportData=document.getElementById('exportData');if(exportData)exportData.onclick=()=>{if(window.__dengeExportTools)window.__dengeExportTools.open();else showAlertCard('Dışa aktarma modülü yüklenemedi. Sayfayı yenileyin.','Denge','error')};const backup=document.getElementById('backup');if(backup)backup.onclick=async()=>{if(backup.disabled)return;const original=backup.innerHTML;backup.disabled=true;backup.setAttribute('aria-busy','true');backup.innerHTML='<span class="setleft"><span class="seticon">'+sicon('cloud')+'</span><b>Yedek hazırlanıyor…</b></span>';try{const result=await downloadDengeBackup();if(result.saved)toast('Yedek dosyası kaydedildi/paylaşıldı. '+result.counts.transactions+' işlem, '+result.counts.accounts+' hesap.');else showAlertCard('JSON yedeği indirilmeye gönderildi. Dosyanın kaydedildiğini henüz doğrulayamıyoruz; İndirilenler klasörünü kontrol et. Dosya görünmüyorsa tarayıcının indirme iznini kontrol et.','İndirme başlatıldı','info');}catch(error){showAlertCard('Yedek kaydedilemedi: '+String(error&&error.message||error),'Yedekleme','error')}finally{backup.disabled=false;backup.removeAttribute('aria-busy');backup.innerHTML=original}};const restore=document.getElementById('restore'),restoreFile=document.getElementById('restoreFile');if(restore&&restoreFile){restore.onclick=()=>{if(window.AndroidBridge&&AndroidBridge.openRestore){AndroidBridge.openRestore()}else restoreFile.click()};restoreFile.onchange=()=>{const file=restoreFile.files&&restoreFile.files[0];if(!file)return;const r=new FileReader();r.onload=()=>{window.__dengeRestoreFromText(String(r.result||''))};r.readAsText(file)}}document.querySelectorAll('[data-account-issue-repair]').forEach(b=>b.onclick=()=>showAccountIssueRepair(b.dataset.accountIssueRepair));document.querySelectorAll('[data-account-menu]').forEach(b=>b.onclick=e=>{e.stopPropagation();showAccountActionsModal(b.dataset.accountMenu)});document.querySelectorAll('[data-account-card]').forEach(card=>{const open=()=>showAccountDetailModal(card.dataset.accountName);card.addEventListener('click',e=>{if(e.target.closest('button'))return;open()});card.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target===card){e.preventDefault();open()}})});const accountInfoTrigger=document.getElementById('accountInfoTrigger');if(accountInfoTrigger)accountInfoTrigger.onclick=()=>showAccountInfoModal();const addAccount=document.getElementById('addAccount');if(addAccount)addAccount.onclick=()=>showAccountModal();const accountActionAdd=document.getElementById('accountActionAdd');if(accountActionAdd)accountActionAdd.onclick=()=>showAccountModal();const accountActionTransfer=document.getElementById('accountActionTransfer');if(accountActionTransfer)accountActionTransfer.onclick=()=>{window.homeAddType='transfer';nav('add')};const accountActionAnalysis=document.getElementById('accountActionAnalysis');if(accountActionAnalysis)accountActionAnalysis.onclick=()=>nav('analysis');const saveTx=document.getElementById('saveTx');if(saveTx){let type=window.homeAddType||'expense';window.homeAddType=null;const normal=document.getElementById('normalFields'),tf=document.getElementById('transferFields'),df=document.getElementById('debtFields'),incomePlanFields=document.getElementById('incomePlanFields'),incomeEntryMode=document.getElementById('incomeEntryMode'),cat=document.getElementById('category'),categoryPicker=document.getElementById('categoryPicker'),accountPicker=document.getElementById('accountPicker');const updateModeCategories=m=>{if(m!=='income'&&m!=='expense')return;const categories=Array.isArray(data.categories&&data.categories[m])?data.categories[m]:[],previous=cat.value;cat.innerHTML=categories.map(name=>'<option>'+esc(name)+'</option>').join('');cat.value=categories.includes(previous)?previous:(categories[0]||'');const value=categoryPicker&&categoryPicker.querySelector('.picker-value');if(value)value.textContent=cat.value||'Kategori seç'};const setMode=m=>{type=m;document.querySelectorAll('.four-types .type-btn').forEach(x=>x.classList.remove('active'));const activeButton=document.getElementById(m==='income'?'incomeBtn':m==='expense'?'expenseBtn':m==='transfer'?'transferBtn':'debtBtn');if(activeButton)activeButton.classList.add('active');normal.hidden=m==='transfer'||m==='debt';tf.hidden=m!=='transfer';df.hidden=m!=='debt';if(incomePlanFields)incomePlanFields.hidden=m!=='income';if(m==='income'||m==='expense')updateModeCategories(m);if(m==='income'&&incomeEntryMode){const selectedDate=document.getElementById('txDate')?.value||localDateISO();incomeEntryMode.value=window.homeIncomeEntryMode||(selectedDate>localDateISO()?'expected':'actual')}saveTx.textContent=m==='transfer'?'Transferi Kaydet':m==='debt'?'Borç Kaydet':'Kaydet'};['income','expense','transfer','debt'].forEach(m=>{const x=document.getElementById(m==='income'?'incomeBtn':m==='expense'?'expenseBtn':m==='transfer'?'transferBtn':'debtBtn');if(x)x.onclick=()=>setMode(m)});setMode(type);const openPicker=kind=>{const sel=kind==='category'?cat:document.getElementById('account');if(!sel)return;const items=[...sel.options].map(o=>o.value);const pickerTone=kind==='category'?' picker-kind-'+(type==='income'?'income':'expense'):'';const html='<div class="settings-modal picker-modal'+pickerTone+'" id="pickerModal"><div class="settings-modal-card picker-card"><div class="picker-title"><span class="picker-modal-icon">'+(kind==='category'?sicon('category'):sicon('account'))+'</span><div><h3>'+(kind==='category'?'Kategori seç':'Hesap seç')+'</h3><p>Bir seçim yap.</p></div></div><div class="picker-list">'+items.map((x,i)=>'<button type="button" class="picker-item '+(sel.selectedIndex===i?'active':'')+'" data-picker-index="'+i+'">'+(kind==='category'?'<span class="picker-category-icon">'+getCategoryIcon(x)+'</span>':'')+'<span class="picker-item-label">'+esc(x)+'</span><span class="picker-check">'+(sel.selectedIndex===i?'✓':'')+'</span></button>').join('')+'</div><button type="button" class="modal-close" id="pickerClose">Kapat</button></div></div>';document.body.insertAdjacentHTML('beforeend',html);const m=document.getElementById('pickerModal');m.querySelectorAll('[data-picker-index]').forEach(b=>b.onclick=()=>{sel.selectedIndex=Number(b.dataset.pickerIndex);if(kind==='category')categoryPicker.querySelector('.picker-value').textContent=sel.value;else accountPicker.querySelector('.picker-value').textContent=sel.value;m.remove()});document.getElementById('pickerClose').onclick=()=>m.remove();m.onclick=e=>{if(e.target===m)m.remove()}};if(categoryPicker)categoryPicker.onclick=()=>openPicker('category');if(accountPicker)accountPicker.onclick=()=>openPicker('account');
const datePickerBtn=document.getElementById('datePickerBtn'),txDateInput=document.getElementById('txDate');
if(datePickerBtn)datePickerBtn.onclick=()=>openDateCalendar(txDateInput,document.getElementById('datePickerLabel'));
if(txDateInput)txDateInput.addEventListener('change',()=>{if(type==='income'&&incomeEntryMode&&!window.homeIncomeEntryMode)incomeEntryMode.value=txDateInput.value>localDateISO()?'expected':'actual'});
bindStyledSelects(document.getElementById('addForm'));
let transferMode='between';
const transferModeButtons=[...document.querySelectorAll('[data-transfer-mode]')];
const transferFromSelect=document.getElementById('fromAccount'),transferToSelect=document.getElementById('toAccount');
const setTransferAccount=(select,value)=>{if(!select||!value)return;select.value=value;syncStyledSelectLabel(select.id);select.dispatchEvent(new Event('change',{bubbles:true}))};
const findAccountName=(pattern)=>{const item=(data.accounts||[]).find(a=>isRealAccount(a.name)&&pattern.test(String(a.name)));return item?String(item.name):''};
const setTransferMode=mode=>{
 transferMode=['between','withdraw','deposit'].includes(mode)?mode:'between';
 transferModeButtons.forEach(button=>button.classList.toggle('active',button.dataset.transferMode===transferMode));
 const bank=findAccountName(/banka|bank/i),cash=findAccountName(/^nakit$/i);
 const hint=document.getElementById('transferModeHint');
 if(transferMode==='withdraw'){
  if(bank&&cash){setTransferAccount(transferFromSelect,bank);setTransferAccount(transferToSelect,cash);if(hint)hint.textContent='Bankadaki para azalır, nakit bakiyen artar. Net bakiye değişmez.'}
  else if(hint)hint.textContent='Bu işlem için hesaplarında Banka ve Nakit hesapları bulunmalı.';
 }else if(transferMode==='deposit'){
  if(bank&&cash){setTransferAccount(transferFromSelect,cash);setTransferAccount(transferToSelect,bank);if(hint)hint.textContent='Nakit azalır, banka bakiyen artar. Net bakiye değişmez.'}
  else if(hint)hint.textContent='Bu işlem için hesaplarında Banka ve Nakit hesapları bulunmalı.';
 }else if(hint)hint.textContent='YS Cüzdan, banka veya diğer hesapların arasında transfer yap. Net bakiye değişmez.';
};
transferModeButtons.forEach(button=>button.onclick=()=>setTransferMode(button.dataset.transferMode));

bindStyledDatePickers(document.getElementById('addForm'));
const debtKindButtons=[...document.querySelectorAll('[data-debt-kind]')],debtPersonField=document.getElementById('debtPerson'),debtCreateFields=document.getElementById('debtCreateFields'),debtPaymentFields=document.getElementById('debtPaymentFields'),debtTargetRecord=document.getElementById('debtTargetRecord'),debtActionHint=document.getElementById('debtActionHint'),debtAmountLabel=document.getElementById('debtAmountLabel');let debtKind='verildi';const debtKindMeta={verildi:{hint:'Para hesabından çıkar; karşı taraf sana borçlanır ve alacağın oluşur.',label:'Verdiğin tutar',button:'Borç Ver',placeholder:'0'},alindi:{hint:'Para hesabına girer; sen karşı tarafa borçlanırsın.',label:'Aldığın tutar',button:'Borç Al',placeholder:'0'},tahsilat:{hint:'Para hesabına girer; seçtiğin alacağın azalır.',label:'Tahsilat tutarı',button:'Tahsilat Al',placeholder:'0'},geriOdeme:{hint:'Para hesabından çıkar; seçtiğin borcun azalır.',label:'Geri ödeme tutarı',button:'Geri Ödemeyi Yap',placeholder:'0'}};const refreshDebtTargets=kind=>{if(!debtTargetRecord)return;const direction=kind==='tahsilat'?'receivable':'payable';const records=(data.debts||[]).filter(d=>d&&debtDirectionOf(d)===direction&&d.status!=='closed'&&debtOutstanding(d)>0.009);debtTargetRecord.innerHTML='<option value="">Açık kayıt seç</option>'+records.map(d=>'<option value="'+esc(String(d.id))+'">'+esc(d.person||'Kişi')+' · Kalan '+esc(money(debtOutstanding(d)))+'</option>').join('');if(debtTargetRecord)debtTargetRecord.value=records[0]?String(records[0].id):'';syncStyledSelectLabel('debtTargetRecord');const hint=document.getElementById('debtTargetHint');if(hint)hint.textContent=records.length?(kind==='tahsilat'?'Tahsilat yapılacak alacak kaydını seç.':'Geri ödeme yapılacak borç kaydını seç.'):(kind==='tahsilat'?'Açık alacak bulunamadı. Önce Borç Verdim kaydı oluştur.':'Açık borç bulunamadı. Önce Borç Aldım kaydı oluştur.');};const setDebtKind=kind=>{debtKind=debtKindMeta[kind]?kind:'verildi';debtKindButtons.forEach(button=>button.classList.toggle('active',button.dataset.debtKind===debtKind));const meta=debtKindMeta[debtKind],isPayment=debtKind==='tahsilat'||debtKind==='geriOdeme';if(debtCreateFields)debtCreateFields.hidden=isPayment;if(debtPaymentFields)debtPaymentFields.hidden=!isPayment;if(debtActionHint)debtActionHint.textContent=meta.hint;if(debtAmountLabel)debtAmountLabel.textContent=meta.label;const amountInput=document.getElementById('debtAmount');if(amountInput)amountInput.placeholder=meta.placeholder;if(type==='debt')saveTx.textContent=meta.button+' Kaydet';if(isPayment)refreshDebtTargets(debtKind);};debtKindButtons.forEach(button=>button.onclick=()=>setDebtKind(button.dataset.debtKind));setDebtKind(debtKind);const debtModeButton=document.getElementById('debtBtn');if(debtModeButton)debtModeButton.onclick=()=>{setMode('debt');setDebtKind(debtKind)};saveTx.onclick=()=>{const date=document.getElementById('txDate').value;if(!date){showAlertCard('Tarih seçin.','Tarih gerekli','error');return}const id=Date.now()+Math.random();if(type==='transfer'){const amount=parseMoneyInput(document.getElementById('transferAmount').value),from=document.getElementById('fromAccount').value,to=document.getElementById('toAccount').value;if(!Number.isFinite(amount)||amount<=0){showAlertCard('Geçerli bir tutar girin.','Geçersiz tutar','error');return}const validAccounts=new Set((data.accounts||[]).filter(a=>isRealAccount(a.name)).map(a=>String(a.name)));if(!from||!to||!validAccounts.has(from)||!validAccounts.has(to)){showAlertCard('Transfer için kayıtlı kaynak ve hedef hesapları seçin.','Hesap seçilmedi','error');return}if(from===to){showAlertCard('Kaynak ve hedef hesap aynı olamaz.','Transfer oluşturulamadı','error');return}const commitTransfer=()=>{const rawTx={id,type:'transfer',name:document.getElementById('name').value.trim()||'Transfer',category:'Transfer',amount:0,transferAmount:amount,date,time:new Date().toLocaleTimeString('tr-TR',{hour:'2-digit',minute:'2-digit'}),account:to,fromAccount:from,toAccount:to,ysReconciliationTransfer:isYsCashTransferAccounts(from,to)};const normalized=normalizeTransfer(rawTx);const integrity=validateTransferIntegrity(normalized);if(!integrity.ok){showAlertCard(integrity.issues.join(' · '),'Transfer bütünlüğü','error');return}data.transactions.unshift(normalized);save();nav('transactions')};const afterTransfer=Math.round((Number(computedAccountBalances()[from]||0)-amount)*100)/100;if(afterTransfer<-.009){showBalanceWarning(from+' hesabından '+money(amount)+' transfer edilecek. İşlem sonrası bakiye '+money(afterTransfer)+' olacak. Devam etmek istiyor musun?',commitTransfer,'Kaynak hesap eksiye düşecek');return}commitTransfer();return}if(type==='debt'){
 const amount=Number(String(document.getElementById('debtAmount').value).replace(',','.'));
 const account=document.getElementById('debtAccount').value;
 const note=document.getElementById('name').value.trim();
 if(!(data.accounts||[]).some(a=>isRealAccount(a.name)&&String(a.name)===String(account))){showAlertCard('Borç hareketi için kayıtlı bir hesap seçin.','Hesap seçilmedi','error');return}
 if(!Number.isFinite(amount)||amount<=0){showAlertCard('Geçerli bir tutar girin.','Borç bilgisi eksik','error');return}
 const time=new Date().toLocaleTimeString('tr-TR',{hour:'2-digit',minute:'2-digit'});
 if(debtKind==='tahsilat'||debtKind==='geriOdeme'){
  const targetId=debtTargetRecord&&debtTargetRecord.value;
  const debt=(data.debts||[]).find(d=>String(d.id)===String(targetId));
  const expectedDirection=debtKind==='tahsilat'?'receivable':'payable';
  if(!debt||debtDirectionOf(debt)!==expectedDirection||debt.status==='closed'){showAlertCard('Ödeme yapılacak açık borç / alacak kaydını seçin.','Kayıt seçilmedi','error');return}
  const outstanding=debtOutstanding(debt);
  if(amount>outstanding+0.01){showAlertCard('Tutar, seçilen kaydın kalan tutarından büyük olamaz.','Tutar fazla','error');return}
  const createdDay=String(debt.createdAt||debt.date||'').slice(0,10);
  if(createdDay&&date<createdDay){showAlertCard('Tahsilat veya geri ödeme tarihi, borcun başlangıç tarihinden önce olamaz.','Tarih geçersiz','error');return}
  const paymentId='payment-'+Date.now()+'-'+Math.random().toString(36).slice(2,7);
  debt.payments=Array.isArray(debt.payments)?debt.payments:[];
  debt.payments.push({id:paymentId,amount,date,account,note});
  const ledger=recalculateDebtLedger(debt);
  if(!ledger.ok){debt.payments.pop();showAlertCard('Hareket kalan borca uygulanamadı. Tutarı ve tarihi kontrol et.','Kayıt güncellenemedi','error');return}
  const isReceivable=expectedDirection==='receivable';
  data.transactions.unshift({id:'tx-'+paymentId,type:'debt',name:note||(isReceivable?'Tahsilat alındı':'Borç geri ödemesi'),category:'Borç / Alacak',amount:isReceivable?amount:-amount,date,time,account,person:debt.person,debtId:String(debt.id),debtPaymentId:paymentId,debtAction:'payment',debtDirection:expectedDirection,debtTypeLabel:isReceivable?'Tahsilat':'Geri Ödeme'});
  syncDebtReminder(debt);save();nav('debtOverview');toast(debt.status==='closed'?'Borç / alacak tamamen kapandı.':(isReceivable?'Tahsilat kaydedildi.':'Geri ödeme kaydedildi.'));return
 }
 const person=debtPersonField&&debtPersonField.value.trim();
 if(!person){showAlertCard('Kişi adı girin.','Borç bilgisi eksik','error');return}
 const direction=debtKind==='alindi'?'payable':'receivable';
 const debtId='debt-'+Date.now(),createdAt=new Date(date+'T12:00:00').toISOString(),openingTransactionId='tx-'+debtId;
 const debt={id:debtId,person,direction,amount,principalAmount:amount,principalRemaining:amount,remaining:amount,status:'open',account,dueDate:'',interestRateMonthly:0,interestBalance:0,interestLastCalculatedAt:createdAt,createdAt,reminderDays:Number(data.settings.debtReminderDays??3),payments:[],openingTransactionId,note};
 data.debts=Array.isArray(data.debts)?data.debts:[];data.debts.push(debt);
 data.transactions.unshift({id:openingTransactionId,type:'debt',name:note||(direction==='receivable'?'Borç verildi':'Borç alındı'),category:'Borç / Alacak',amount:direction==='receivable'?-amount:amount,date,time,account,person,debtId:String(debt.id),openingTransactionId,debtDirection:direction,debtTypeLabel:direction==='receivable'?'Borç Verildi':'Borç Alındı'});
 syncDebtReminder(debt);save();nav('debtOverview');toast(direction==='receivable'?'Borç verme kaydedildi.':'Borç alma kaydedildi.');return
}const n=parseMoneyExpression(document.getElementById('amount').value),name=document.getElementById('name').value.trim(),account=document.getElementById('account').value;if(!Number.isFinite(n)||n<=0){showAlertCard('Geçerli bir tutar girin.','Geçersiz tutar','error');return}if(!(data.accounts||[]).some(a=>isRealAccount(a.name)&&String(a.name)===String(account))){showAlertCard('Gelir veya gider kaydetmek için kayıtlı bir hesap seçin. Hesabın yoksa önce Hesaplar bölümünden oluştur.','Hesap seçilmedi','error');return}const sign=type==='expense'?-n:n;const incomeMode=type==='income'?(incomeEntryMode&&incomeEntryMode.value||'actual'):'actual';if(type==='income'&&(incomeMode==='expected'||date>localDateISO())){createExpectedIncomeRecord({id:'expected-manual-'+Date.now()+'-'+Math.random().toString(36).slice(2,7),name:name||cat.value,amount:Math.round(n*100)/100,category:cat.value,account,date,status:'pending',source:'manual'});save();transactionsView='expected';expectedIncomeFilter='pending';page='transactions';render(true);toast('Beklenen gelir kaydedildi. Banka ve net bakiye değişmedi.');return}const commitTransaction=()=>{if(type==='expense'&&date>localDateISO()){const pendingId='expected-expense-manual-'+Date.now()+'-'+Math.random().toString(36).slice(2,7);createExpectedIncomeRecord({id:pendingId,kind:'expense',name:name||cat.value,amount:Math.abs(sign),category:cat.value,account,date,status:'pending',source:'manual-expense',createdAt:new Date().toISOString()});save();transactionsView='expected';expectedIncomeFilter='pending';page='transactions';render(true);toast('Gelecek tarihli gider bekleyen işlemlere eklendi. Bakiye değişmedi.');return}data.transactions.unshift({id,name:name||cat.value,category:cat.value,amount:sign,date,time:new Date().toLocaleTimeString('tr-TR',{hour:'2-digit',minute:'2-digit'}),account,type});save();nav('transactions')};const afterTransaction=Math.round((Number(computedAccountBalances()[account]||0)+sign)*100)/100;if(afterTransaction<-.009){const selectedAccount=(data.accounts||[]).find(a=>String(a.name)===String(account)),isCredit=accountTypeOf(selectedAccount)==='credit';showBalanceWarning(isCredit?'Bu gider kartın kullanılabilir limitini '+money(Math.abs(afterTransaction))+' kadar aşacak. Yine de kaydetmek istiyor musun?':account+' hesabının bakiyesi bu işlemden sonra '+money(afterTransaction)+' olacak. Eksi bakiyeye izin vermek istiyor musun?',commitTransaction,isCredit?'Kredi kartı limiti aşılacak':'Hesap bakiyesi eksiye düşecek');return}commitTransaction()}}}
let appLocked=false;
function setPinGateVisible(locked){
 const root=document.getElementById('app');
 if(!root)return;
 root.style.visibility=locked?'hidden':'';
 root.style.pointerEvents=locked?'none':'';
}
function showPinCreate(){
 const html='<div class="settings-modal" id="pinModal"><div class="pin-modal-card"><div class="pin-modal-icon">'+sicon('shield')+'</div><h3>Güvenlik PIN’i oluştur</h3><p>Denge’yi açtığında finansal verilerini korumak için 4 haneli bir PIN kullanılır.</p><input id="pin1" class="pin-field" inputmode="numeric" maxlength="4" type="password" placeholder="••••" autocomplete="off"><div class="pin-error" id="pinErr"></div><div class="pin-actions"><button class="pin-cancel" id="pinCancel">Vazgeç</button><button class="pin-primary" id="pinSave">PIN’i Aktif Et</button></div></div></div>';
 document.body.insertAdjacentHTML('beforeend',html);const m=document.getElementById('pinModal'),i=document.getElementById('pin1'),err=document.getElementById('pinErr');
 i.focus();document.getElementById('pinCancel').onclick=()=>m.remove();document.getElementById('pinSave').onclick=async()=>{const pin=i.value.trim();if(!/^\d{4}$/.test(pin)){err.textContent='PIN tam 4 rakamdan oluşmalı.';i.focus();return}try{data.settings.security=true;data.settings.pin=await hashPin(pin);save();m.remove();render();toast('Güvenlik PIN’i aktif edildi.');}catch(e){err.textContent='PIN kaydedilemedi.';}};i.onkeydown=e=>{if(e.key==='Enter')document.getElementById('pinSave').click()};
}
function showPinConfirm(title,desc,onOk){
 const html='<div class="settings-modal" id="pinModal"><div class="pin-modal-card"><div class="pin-modal-icon">'+sicon('shield')+'</div><h3>'+esc(title)+'</h3><p>'+esc(desc)+'</p><input id="pin1" class="pin-field" inputmode="numeric" maxlength="4" type="password" placeholder="••••" autocomplete="off"><div class="pin-error" id="pinErr"></div><div class="pin-actions"><button class="pin-cancel" id="pinCancel">Vazgeç</button><button class="pin-primary" id="pinSave">Devam</button></div></div></div>';
 document.body.insertAdjacentHTML('beforeend',html);const m=document.getElementById('pinModal'),i=document.getElementById('pin1'),err=document.getElementById('pinErr');i.focus();document.getElementById('pinCancel').onclick=()=>m.remove();document.getElementById('pinSave').onclick=async()=>{try{const ok=await verifyPin(i.value.trim());if(!ok)throw new Error('PIN yanlış.');await onOk(i.value.trim());m.remove()}catch(e){err.textContent=e.message||'PIN yanlış.';i.value='';i.focus()}};i.onkeydown=e=>{if(e.key==='Enter')document.getElementById('pinSave').click()};
}
function showPinUnlock(){
 if(document.getElementById('pinLockModal')) return;
 if(!data.settings.security||!data.settings.pin||appLocked===false&&window.__pinBootDone)return;
 appLocked=true;window.__pinBootDone=true;setPinGateVisible(true);
 const nativeBio=isNativeBiometricAvailable();
 const html='<div class="settings-modal lock-premium-overlay" id="pinLockModal"><div class="pin-modal-card lock-premium-card"><div class="lock-brand-mark"><img src="/assets/brand/denge-wallet-192.png?v=20261230-2" alt="Denge"></div><div class="lock-brand-name">DENGE</div><div class="lock-premium-subtitle">Finansal güvenliğin parmaklarının ucunda</div><h3>Denge kilitli</h3><p>Kimliğini doğrulayarak güvenli şekilde devam et.</p><button type="button" class="lock-biometric-button" id="unlockBiometricBtn" '+(nativeBio?'':'hidden')+'><span class="lock-fingerprint-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a9 9 0 0 0-9 9"/><path d="M7 12a5 5 0 0 1 10 0c0 3.2-.5 5.7-1.5 8"/><path d="M10 12a2 2 0 0 1 4 0c0 4-.3 6.4-1 8"/><path d="M5 16c.2 1.6.7 3.1 1.5 4.5"/><path d="M19 16c-.1 1.3-.4 2.6-.8 3.8"/></svg></span><span><b>Parmak izinle aç</b><small>Android biyometrik doğrulaması</small></span><span class="lock-biometric-arrow">›</span></button><div class="pin-error" id="unlockErr"></div><button type="button" class="lock-pin-toggle" id="showPinEntry">PIN ile giriş yap</button><div class="lock-pin-entry" id="pinEntry" hidden><input id="unlockPin" class="pin-field" inputmode="numeric" maxlength="4" type="password" placeholder="••••" autocomplete="off"><button class="pin-primary lock-pin-submit" id="unlockBtn">Kilidi Aç</button></div><div class="lock-security-note">Güvenli doğrulama Android tarafından yapılır</div></div></div>';
 document.body.insertAdjacentHTML('beforeend',html);
 const modal=document.getElementById('pinLockModal'),i=document.getElementById('unlockPin'),err=document.getElementById('unlockErr'),entry=document.getElementById('pinEntry');
 const revealPin=()=>{entry.hidden=false;document.getElementById('showPinEntry').hidden=true;if(i)i.focus()};
 const unlock=async()=>{const ok=await verifyPin(i.value);if(ok){appLocked=false;setPinGateVisible(false);modal.remove();if(window.__dengeMaybeShowCloudAuth)setTimeout(window.__dengeMaybeShowCloudAuth,120);}else{err.textContent='PIN yanlış. Tekrar deneyin.';i.value='';i.focus()}};
 document.getElementById('unlockBtn').onclick=unlock;
 document.getElementById('showPinEntry').onclick=revealPin;
 i.onkeydown=e=>{if(e.key==='Enter')unlock()};
 const bioBtn=document.getElementById('unlockBiometricBtn');
 if(bioBtn)bioBtn.onclick=()=>{try{AndroidBridge.authenticateBiometric()}catch(e){revealPin();err.textContent='Biyometrik doğrulama başlatılamadı. PIN ile devam et.'}};
 window.__dengeAndroidBiometricResult=function(success,message){
  if(!document.getElementById('pinLockModal'))return;
  if(success){appLocked=false;setPinGateVisible(false);modal.remove();if(window.__dengeMaybeShowCloudAuth)setTimeout(window.__dengeMaybeShowCloudAuth,120)}
  else if(message==='fallback'){revealPin()}
  else if(message){revealPin();err.textContent=message}
 };
 if(nativeBio){setTimeout(()=>{if(document.getElementById('pinLockModal')){try{AndroidBridge.authenticateBiometric()}catch(e){revealPin();err.textContent='Parmak izi başlatılamadı. PIN ile devam et.'}}},650)}
 else revealPin();
}
function showClearDataConfirm(){
 const en=data.settings.language==='en';
 const title=en?'Clear all financial data':'Tüm finansal verileri sıfırla';
 const description=en
  ?'This permanently clears transactions, accounts, balances, credit plans, debts, budgets, goals, reminders, notification history and reconciliation records on this device. App appearance and language preferences stay.'
  :'Bu işlem cihazdaki tüm finansal kayıtları temizler: işlemler, hesaplar ve bakiyeler, kredi planları, borç/alacaklar, bütçeler, hedefler, hatırlatmalar, bildirim geçmişi ve mutabakat kayıtları. Tema, dil ve uygulama tercihlerin korunur.';
 const html='<div class="settings-modal" id="clearDataModal"><div class="confirm-card"><div class="confirm-icon">'+sicon('trash')+'</div><h3>'+title+'</h3><p>'+description+'</p><div class="confirm-actions"><button type="button" class="confirm-cancel" id="clearCancel">'+(en?'Cancel':'Vazgeç')+'</button><button type="button" class="confirm-danger" id="clearConfirm">'+(en?'Clear all data':'Hepsini sıfırla')+'</button></div></div></div>';
 document.body.insertAdjacentHTML('beforeend',html);
 const modal=document.getElementById('clearDataModal'),button=document.getElementById('clearConfirm');
 document.getElementById('clearCancel').onclick=()=>modal.remove();
 button.onclick=()=>{
  if(button.disabled)return;
  button.disabled=true;
  const previous=data.settings||{};
  data={
   widgetNote:'',
   transactions:[],
   expectedIncomes:[],
   netWorthHistory:[],
   creditPlans:[],
   notifications:[],
   reconciliationPeriods:[],
   reconciliationDrafts:[],
   currentReconciliation:null,
   accounts:[
    {id:1,name:'Nakit',type:'cash',balance:0,openingBalance:0},
    {id:2,name:'Banka',type:'bank',balance:0,openingBalance:0},
    {id:3,name:'Kredi Kartı',type:'credit',balance:0,openingBalance:0,creditLimit:0}
   ],
   categories:{income:['Maaş','Ek Gelir','Yatırım','Freelance','Diğer'],expense:['Market','Fatura','Ulaşım','Yemek','Alışveriş','Eğlence','Sağlık','Diğer']},
   budgets:{},
   debts:[],
   goals:[],
   recurring:[],
   reminders:[],
   categoryIcons:{},
   _denge_deleted:{},
   settings:Object.assign({},previous,{security:false,pin:''})
  };
  try{
   localStorage.removeItem('denge-expected-income-alerts-v1');
   localStorage.removeItem('denge-budget-alert-state-v1');
  }catch(error){console.warn('Eski bildirim sayaçları temizlenemedi:',error)}
  // Do not create a fresh net-worth history point as part of the reset itself.
  save({skipNetWorthSnapshot:true});
  modal.remove();
  page='home';
  render(true);
  toast(en?'All financial data was reset on this device.':'Tüm finansal veriler bu cihazda sıfırlandı.');
 };
 modal.onclick=e=>{if(e.target===modal)modal.remove()};
}
function showGoalModal(){
 const html='<div class="settings-modal form-editor-overlay" id="goalModal"><section class="quick-add-sheet form-editor-sheet" role="dialog" aria-modal="true"><div class="form-editor-handle" aria-hidden="true"></div><div class="settings-modal-card goal-modal-card form-editor-card"><div class="picker-title"><span class="picker-modal-icon">'+sicon('target')+'</span><div><h3>Finansal hedef ekle</h3><p>Hedefini belirle, düzenli katkı planla.</p></div></div><div class="goal-fields"><div class="goal-field"><label>Hedef adı</label><input id="goalName" maxlength="70" placeholder="Örn. Yeni telefon"></div><div class="goal-field"><label>Hedef tutarı</label><input id="goalTarget" inputmode="decimal" placeholder="2.000"></div><div class="goal-field"><label>Mevcut birikim</label><input id="goalSaved" inputmode="decimal" placeholder="0"></div><div class="goal-field"><label>Hedef tarihi</label><input id="goalDate" type="date"></div><div class="goal-field"><label>Otomatik aylık katkı (isteğe bağlı)</label><input id="goalAutoAmount" inputmode="decimal" placeholder="0"></div><div class="goal-field"><label>Her ay hangi gün katkı işlensin?</label><input id="goalAutoDay" type="number" min="1" max="28" value="1"></div></div><div class="goal-actions"><button type="button" class="goal-cancel" id="goalCancel">Vazgeç</button><button type="button" class="goal-primary" id="goalSave">Hedefi Kaydet</button></div></div></section></div>'
 document.body.insertAdjacentHTML('beforeend',html);const m=document.getElementById('goalModal');
 document.getElementById('goalCancel').onclick=()=>m.remove();
 document.getElementById('goalSave').onclick=()=>{
  const name=document.getElementById('goalName').value.trim(),target=Number(String(document.getElementById('goalTarget').value).replace(',','.'));
  const saved=Number(String(document.getElementById('goalSaved').value||'0').replace(',','.')),date=document.getElementById('goalDate').value;
  const autoAmount=Number(String(document.getElementById('goalAutoAmount').value||'0').replace(',','.')),autoDay=Math.min(28,Math.max(1,Number(document.getElementById('goalAutoDay').value||1)));
  if(!name||!Number.isFinite(target)||target<=0||!Number.isFinite(saved)||saved<0||!Number.isFinite(autoAmount)||autoAmount<0){showAlertCard('Hedef adı ve geçerli tutarlar girin.','Hedef eklenemedi','error');return}
  const id='goal-'+Date.now();data.goals=data.goals||[];
  data.goals.push({id,name,targetAmount:target,savedAmount:saved,targetDate:date||'',icon:'target',createdAt:new Date().toISOString(),autoContributionAmount:autoAmount,autoContributionDay:autoDay,autoContributionActive:autoAmount>0,generatedMonths:[],contributions:[]});
  save();m.remove();render();toast('Finansal hedef eklendi.');
 };m.onclick=e=>{if(e.target===m)m.remove()};
}
function showGoalEditModal(goalId){
 const goal=(data.goals||[]).find(g=>String(g.id)===String(goalId));if(!goal)return;
 const target=Number(goal.targetAmount||goal.target||0),saved=Number(goal.savedAmount??goal.saved??0);
 const html='<div class="settings-modal form-editor-overlay" id="goalEditModal"><section class="quick-add-sheet form-editor-sheet" role="dialog" aria-modal="true"><div class="form-editor-handle" aria-hidden="true"></div><div class="settings-modal-card goal-modal-card form-editor-card"><div class="picker-title"><span class="picker-modal-icon">'+sicon('target')+'</span><div><h3>Hedefi düzenle</h3><p>Hedef ve katkı planını güncelle.</p></div></div><div class="goal-fields"><div class="goal-field"><label>Hedef adı</label><input id="goalEditName" maxlength="70" value="'+esc(goal.name||'')+'"></div><div class="goal-field"><label>Hedef tutarı</label><input id="goalEditTarget" inputmode="decimal" value="'+target+'"></div><div class="goal-field"><label>Mevcut birikim</label><input id="goalEditSaved" inputmode="decimal" value="'+saved+'"></div><div class="goal-field"><label>Hedef tarihi</label><input id="goalEditDate" type="date" value="'+esc(goal.targetDate||'')+'"></div><div class="goal-field"><label>Aylık otomatik katkı</label><input id="goalEditAuto" inputmode="decimal" value="'+Math.max(0,Number(goal.autoContributionAmount)||0)+'"></div><div class="goal-field"><label>Her ay hangi gün katkı işlensin?</label><input id="goalEditDay" type="number" min="1" max="28" value="'+Math.min(28,Math.max(1,Number(goal.autoContributionDay||1)))+'"></div></div><div class="goal-actions"><button type="button" class="goal-cancel" id="goalEditCancel">Vazgeç</button><button type="button" class="goal-primary" id="goalEditSave">Değişiklikleri kaydet</button></div></div></section></div>'
 document.body.insertAdjacentHTML('beforeend',html);const m=document.getElementById('goalEditModal');
 document.getElementById('goalEditCancel').onclick=()=>m.remove();
 document.getElementById('goalEditSave').onclick=()=>{
  const name=document.getElementById('goalEditName').value.trim(),newTarget=Number(String(document.getElementById('goalEditTarget').value||'').replace(',','.')),newSaved=Number(String(document.getElementById('goalEditSaved').value||'').replace(',','.')),auto=Number(String(document.getElementById('goalEditAuto').value||'0').replace(',','.')),day=Math.min(28,Math.max(1,Number(document.getElementById('goalEditDay').value||1))),date=document.getElementById('goalEditDate').value;
  if(!name||!Number.isFinite(newTarget)||newTarget<=0||!Number.isFinite(newSaved)||newSaved<0||!Number.isFinite(auto)||auto<0){showAlertCard('Hedef adı ve geçerli tutarlar girin.','Hedef güncellenemedi','error');return}
  goal.name=name;goal.targetAmount=newTarget;goal.savedAmount=newSaved;goal.targetDate=date||'';goal.autoContributionAmount=auto;goal.autoContributionDay=day;
  if(auto<=0)goal.autoContributionActive=false;else if(goal.autoContributionActive===undefined)goal.autoContributionActive=true;
  goal.generatedMonths=Array.isArray(goal.generatedMonths)?goal.generatedMonths:[];
  save();m.remove();render();toast('Hedef güncellendi.');
 };m.onclick=e=>{if(e.target===m)m.remove()};
}
function deleteGoalRecord(goalId){
 const goal=(data.goals||[]).find(g=>String(g.id)===String(goalId));if(!goal)return;
 const html='<div class="settings-modal" id="goalDeleteModal"><div class="settings-modal-card confirm-card"><div class="confirm-icon">'+sicon('trash')+'</div><h3>Hedefi sil</h3><p><b>'+esc(goal.name||'Finansal hedef')+'</b> ve bu hedefin katkı geçmişi silinecek. Hesap bakiyeleri değişmeyecek.</p><div class="confirm-actions"><button type="button" class="confirm-cancel" id="goalDeleteCancel">Vazgeç</button><button type="button" class="confirm-danger" id="goalDeleteConfirm">Sil</button></div></div></div>';
 document.getElementById('goalDeleteModal')?.remove();document.body.insertAdjacentHTML('beforeend',html);const m=document.getElementById('goalDeleteModal');
 document.getElementById('goalDeleteCancel').onclick=()=>m.remove();
 document.getElementById('goalDeleteConfirm').onclick=()=>{data.goals=(data.goals||[]).filter(g=>String(g.id)!==String(goalId));save();m.remove();render();toast('Hedef silindi.')};
 m.onclick=e=>{if(e.target===m)m.remove()};
}
function showGoalContributionModal(goalId){
 const goal=(data.goals||[]).find(g=>String(g.id)===String(goalId));if(!goal)return;
 const html='<div class="settings-modal" id="goalContributionModal"><div class="settings-modal-card goal-modal-card"><h3>Hedefe katkı yap</h3><p>'+esc(goal.name||'Finansal hedef')+' için ek katkı tutarını gir.</p><div class="goal-fields"><div class="goal-field"><label>Katkı tutarı</label><input id="goalContributionAmount" inputmode="decimal" placeholder="0"></div></div><div class="goal-actions"><button class="goal-cancel" id="goalContributionCancel">Vazgeç</button><button class="goal-primary" id="goalContributionSave">Katkıyı ekle</button></div></div></div>';
 document.body.insertAdjacentHTML('beforeend',html);const m=document.getElementById('goalContributionModal');
 document.getElementById('goalContributionCancel').onclick=()=>m.remove();
 document.getElementById('goalContributionSave').onclick=()=>{
  const amount=Number(String(document.getElementById('goalContributionAmount').value||'').replace(',','.'));
  if(!Number.isFinite(amount)||amount<=0){showAlertCard('Geçerli bir katkı tutarı girin.','Katkı eklenemedi','error');return}
  const target=Math.max(0,Number(goal.targetAmount||goal.target)||0),saved=Math.max(0,Number(goal.savedAmount??goal.saved??0)),applied=Math.min(amount,Math.max(0,target-saved));
  if(applied<=0){showAlertCard('Bu hedef zaten tamamlanmış.','Hedef tamamlandı','info');return}
  goal.savedAmount=Math.round((saved+applied)*100)/100;goal.contributions=Array.isArray(goal.contributions)?goal.contributions:[];
  goal.contributions.push({id:'goal-manual-'+Date.now(),amount:applied,date:localDateISO(),automatic:false});
  save();m.remove();render();toast('Hedef katkısı kaydedildi.');
 };m.onclick=e=>{if(e.target===m)m.remove()};
}
function toggleGoalAutoContribution(goalId){
 const goal=(data.goals||[]).find(g=>String(g.id)===String(goalId));if(!goal)return;
 if(!(Number(goal.autoContributionAmount)>0)){showInputCard('Aylık otomatik katkı','Her ay hedef ilerlemesine eklenecek tutarı gir. Bu işlem banka hesabına transfer yapmaz.','Örn. 500',raw=>{
  const amount=Number(String(raw||'').replace(',','.'));if(!Number.isFinite(amount)||amount<=0){showAlertCard('Geçerli bir tutar girin.','Katkı ayarlanamadı','error');return}
  goal.autoContributionAmount=amount;goal.autoContributionDay=goal.autoContributionDay||1;goal.autoContributionActive=true;goal.generatedMonths=Array.isArray(goal.generatedMonths)?goal.generatedMonths:[];save();render();toast('Otomatik hedef katkısı ayarlandı.');
 });return}
 goal.autoContributionActive=goal.autoContributionActive===false;save();render();toast(goal.autoContributionActive?'Otomatik hedef katkısı açıldı.':'Otomatik hedef katkısı duraklatıldı.');
}
function showBudgetModal(category){
 const cats=(data.categories?.expense||[]).filter(Boolean),selected=category||cats[0]||'Market',existing=Number((data.budgets||{})[selected]||0);
 const html='<div class="settings-modal form-editor-overlay" id="budgetEditModal"><section class="quick-add-sheet form-editor-sheet" role="dialog" aria-modal="true"><div class="form-editor-handle" aria-hidden="true"></div><div class="settings-modal-card goal-modal-card form-editor-card"><div class="picker-title"><span class="picker-modal-icon">'+sicon('chart')+'</span><div><h3>Kategori bütçesi</h3><p>Aylık kategori limitini tanımla veya güncelle.</p></div></div><div class="goal-fields"><div class="goal-field"><label>Kategori</label><select id="budgetCat">'+cats.map(x=>'<option value="'+esc(x)+'" '+(x===selected?'selected':'')+'>'+esc(x)+'</option>').join('')+'</select></div><div class="goal-field"><label>Aylık bütçe</label><input id="budgetAmount" inputmode="decimal" value="'+(existing?String(existing):'')+'" placeholder="5.000"></div></div><div class="goal-actions"><button type="button" class="goal-cancel" id="budgetCancel">Vazgeç</button>'+(existing?'<button type="button" class="goal-cancel" id="budgetDelete">Bütçeyi kaldır</button>':'')+'<button type="button" class="goal-primary" id="budgetSave">Bütçeyi Kaydet</button></div></div></section></div>'
 document.body.insertAdjacentHTML('beforeend',html);const m=document.getElementById('budgetEditModal'),cat=document.getElementById('budgetCat'),amount=document.getElementById('budgetAmount');
 cat.onchange=()=>{amount.value=String(Number((data.budgets||{})[cat.value]||'' )||'')};
 document.getElementById('budgetCancel').onclick=()=>m.remove();
 const deleteBudget=document.getElementById('budgetDelete');if(deleteBudget)deleteBudget.onclick=()=>{delete data.budgets[selected];save();m.remove();render();toast('Kategori bütçesi kaldırıldı.')};
 document.getElementById('budgetSave').onclick=()=>{
  const categoryName=cat.value,value=Number(String(amount.value).replace(',','.'));
  if(!categoryName||!Number.isFinite(value)||value<=0){showAlertCard('Geçerli bir kategori ve bütçe girin.','Bütçe eklenemedi','error');return}
  data.budgets=data.budgets||{};data.budgets[categoryName]=value;save();m.remove();render();toast('Kategori bütçesi kaydedildi.');
 };m.onclick=e=>{if(e.target===m)m.remove()};
}
function showAppLanguage(){
 const current=data.settings.language==='en'?'en':'tr',en=current==='en';
 const options=[{value:'tr',label:'Türkçe',desc:'Uygulama Türkçe görüntülenir.'},{value:'en',label:'English',desc:'Use Denge in English.'}];
 const title=en?'App language':'Uygulama dili';
 const intro=en?'Choose the language used throughout Denge and in Cloud notifications.':'Denge arayüzünde ve Cloud bildirimlerinde kullanılacak dili seç.';
 const html='<div class="settings-modal" id="appLanguageModal"><div class="settings-modal-card theme-modal-card"><h3>'+title+'</h3><p>'+intro+'</p><div class="theme-options">'+options.map(o=>'<button type="button" data-app-language="'+o.value+'" class="theme-option '+(current===o.value?'active':'')+'"><span class="theme-option-icon">'+sicon('globe')+'</span><span><b>'+o.label+'</b><small>'+o.desc+'</small></span><span class="theme-check">'+(current===o.value?'✓':'')+'</span></button>').join('')+'</div><button type="button" class="modal-close" id="appLanguageClose">'+(en?'Close':'Kapat')+'</button></div></div>';
 document.body.insertAdjacentHTML('beforeend',html);
 const modal=document.getElementById('appLanguageModal');
 modal.querySelectorAll('[data-app-language]').forEach(button=>button.onclick=()=>{
  data.settings.language=button.dataset.appLanguage==='en'?'en':'tr';
  save();modal.remove();
  if(window.DengeCloud&&typeof window.DengeCloud.refreshLanguage==='function')window.DengeCloud.refreshLanguage();
  render();toast(appText('Dil tercihi güncellendi.'));
 });
 document.getElementById('appLanguageClose').onclick=()=>modal.remove();
}
function showTheme(){const options=[['Açık','sun','Açık tema'],['Koyu','moon','Koyu tema'],['Sistem','monitor','Cihaz ayarını kullan']];const html='<div class="settings-modal" id="themeModal"><div class="settings-modal-card theme-modal-card"><h3>Tema</h3><p>Denge’nin görünümünü seç.</p><div class="theme-options">'+options.map(([v,ic,d])=>'<button type="button" data-theme-value="'+v+'" class="theme-option '+(data.settings.theme===v?'active':'')+'"><span class="theme-option-icon">'+sicon(ic)+'</span><span><b>'+v+'</b><small>'+d+'</small></span><span class="theme-check">'+(data.settings.theme===v?'✓':'')+'</span></button>').join('')+'</div><button type="button" class="modal-close" id="themeClose">Kapat</button></div></div>';document.body.insertAdjacentHTML('beforeend',html);const m=document.getElementById('themeModal');m.querySelectorAll('[data-theme-value]').forEach(b=>b.onclick=()=>{data.settings.theme=b.dataset.themeValue;save();m.remove();render()});document.getElementById('themeClose').onclick=()=>m.remove()}

function showCurrency(){const options=['TRY','USD','EUR','GBP'];const labels={TRY:'₺ Türk Lirası',USD:'$ ABD Doları',EUR:'€ Euro',GBP:'£ İngiliz Sterlini'};const html='<div class="settings-modal" id="currencyModal"><div class="settings-modal-card"><h3>Para birimi</h3><p>Tutarların gösterileceği para birimini seç.</p><div class="currency-grid">'+options.map(c=>'<button type="button" data-currency="'+c+'" class="'+(data.settings.currency===c?'active':'')+'">'+labels[c]+'</button>').join('')+'</div><button type="button" class="modal-close" id="currencyClose">Kapat</button></div></div>';document.body.insertAdjacentHTML('beforeend',html);const m=document.getElementById('currencyModal');m.querySelectorAll('[data-currency]').forEach(b=>b.onclick=()=>{data.settings.currency=b.dataset.currency;save();m.remove();render()});document.getElementById('currencyClose').onclick=()=>m.remove()}

if(data.settings.security&&data.settings.pin){appLocked=true;window.__pinBootDone=true;setPinGateVisible(true)}
try{if(isNativeAndroidBridge()&&typeof AndroidBridge.setQuickActionNotificationEnabled==='function')AndroidBridge.setQuickActionNotificationEnabled(data.settings.quickActionNotification!==false)}catch(error){console.warn('Android hızlı işlem tercihi eşitlenemedi:',error)}
render();
// Show the latest feature guide once per installation; defer when the PIN gate is active.

// Restore the native alarm timeline from persisted local data at every Android launch.
// This is important after reinstall/update, permission return, or a device restart.
try{syncNativeFinanceSchedule();syncNativeHomeWidget()}catch(error){console.warn('Android finans takvimi başlatılamadı:',error)}
window.__dengeCloudStateChanged=(state)=>{updateCloudPanel(state);if(state&&state.userId)syncReleaseNotifications();if(state&&state.state==='error'&&data.settings.syncErrorReminders!==false){const key='sync-error|'+localDateISO()+'|'+String(state.message||'').slice(0,80);if(recordAppNotification(key,'sync','Veri eşitleme sorunu',state.message||'Denge Cloud eşitlemesi tamamlanamadı. İnternet bağlantını ve eşitleme durumunu kontrol et.','settings'))persistNotificationHistory()}};
window.__dengeCloudAuthDismissed=false;
window.__dengeMaybeShowCloudAuth=()=>{
 const s=window.DengeCloud&&window.DengeCloud.getStatus?window.DengeCloud.getStatus():null;
 let logoutLocked=false,offlineMode=false;try{logoutLocked=localStorage.getItem('denge-cloud-logout-lock-v1')==='1';offlineMode=localStorage.getItem('denge-cloud-offline-mode-v1')==='1'}catch(_){}
 if(s&&s.configured&&!s.userId&&(logoutLocked||(!offlineMode&&!window.__dengeCloudAuthDismissed))&&!document.getElementById('cloudAuthModal')&&!document.getElementById('pinLockModal'))showCloudAuthModal('login');
};
if(window.DengeCloud&&typeof window.DengeCloud.init==='function'){
 window.DengeCloud.init().then(()=>setTimeout(window.__dengeMaybeShowCloudAuth,250)).catch(e=>{console.warn('Denge Cloud başlatılamadı:',e);setTimeout(window.__dengeMaybeShowCloudAuth,250)});
}
// Mobile pull-to-refresh: only starts at the top of the page and never inside forms/modals.
(function(){
 const isMobile=()=>window.matchMedia&&window.matchMedia('(max-width: 699px)').matches;
 const indicator=document.createElement('div');
 indicator.className='mobile-refresh-indicator';
 indicator.setAttribute('role','status');
 indicator.setAttribute('aria-live','polite');
 indicator.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 7v5h-5"/><path d="M4 17v-5h5"/><path d="M5.6 9A7 7 0 0 1 18 6l2 6"/><path d="M18.4 15A7 7 0 0 1 6 18l-2-6"/></svg><span>Yenilemek için aşağı çek</span>';
 document.body.appendChild(indicator);
 let startY=0,startX=0,pull=0,tracking=false;
 const threshold=92,maxPull=126;
 const scrollTop=()=>window.scrollY||document.documentElement.scrollTop||document.body.scrollTop||0;
 const blocked=target=>!!(target&&target.closest&&target.closest('input,textarea,select,button,a,[contenteditable="true"],.add-page,.cal-modal,[role="dialog"],.modal,.sheet,.picker-modal'));
 const reset=()=>{tracking=false;pull=0;indicator.classList.remove('visible','refreshing');indicator.style.transform='translate(-50%,-150%)';};
 document.addEventListener('touchstart',e=>{
   if(!isMobile()||e.touches.length!==1||scrollTop()>2||blocked(e.target))return;
   startY=e.touches[0].clientY;startX=e.touches[0].clientX;pull=0;tracking=true;
 },{passive:true});
 document.addEventListener('touchmove',e=>{
   if(!tracking||e.touches.length!==1)return;
   const dx=e.touches[0].clientX-startX,dy=e.touches[0].clientY-startY;
   if(dy<0||Math.abs(dx)>Math.abs(dy)*.8){if(Math.abs(dx)>18||dy<0)reset();return;}
   if(scrollTop()>2){reset();return;}
   pull=Math.min(maxPull,dy*.58);
   if(dy>8){indicator.classList.add('visible');indicator.style.transform='translate(-50%,'+Math.max(0,pull-54)+'px)';}
   const label=indicator.querySelector('span');
   if(label)label.textContent=pull>=threshold*.58?'Bırakarak yenile':'Yenilemek için aşağı çek';
 },{passive:true});
 document.addEventListener('touchend',()=>{
   if(!tracking)return;
   const shouldRefresh=pull>=threshold*.58;
   if(shouldRefresh){
     tracking=false;indicator.classList.add('visible','refreshing');
     indicator.style.transform='translate(-50%,8px)';
     const label=indicator.querySelector('span');if(label)label.textContent='Sayfa yenileniyor…';
     setTimeout(()=>location.reload(),120);
   }else reset();
 },{passive:true});
 document.addEventListener('touchcancel',reset,{passive:true});
})();
if('serviceWorker' in navigator&&location.protocol==='https:'){navigator.serviceWorker.register('./service-worker.js').then(reg=>reg.update()).catch(e=>console.warn('Çevrimdışı önbellek güncellenemedi:',e));}
if(data.settings.security&&data.settings.pin){window.__pinBootDone=true;appLocked=true;setTimeout(()=>{window.__pinBootDone=false;showPinUnlock()},80)}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')syncReleaseNotifications()});
window.addEventListener('online',()=>{releaseInboxLastSync=0;syncReleaseNotifications()});
setInterval(()=>{if(document.visibilityState==='visible'){try{checkExpectedIncomeAlerts()}catch(_){}try{syncReleaseNotifications()}catch(_){}}},5*60*1000);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'){try{checkExpectedIncomeAlerts()}catch(_){}}const active=document.activeElement;const editingAddForm=page==='add'&&!!(active&&active.closest&&active.closest('.add-page')&&/^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName));if(document.visibilityState==='hidden'&&data.settings.security&&!editingAddForm){appLocked=true;setPinGateVisible(true)}if(document.visibilityState==='visible'&&data.settings.security&&appLocked&&!editingAddForm){setPinGateVisible(true);setTimeout(showPinUnlock,80)}});
})();