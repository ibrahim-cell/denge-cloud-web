import { accountBalanceAtDateCore, accountSummaryTotalsCore, creditLimitAtDateCore, debtAccruedInterestCore, debtOutstandingCore, debtPrincipalRemainingCore } from './finance-core.js';
import { mountAccessibleModal, releaseAccessibleModal, releaseAllAccessibleModals } from './modal-accessibility.js';

(function(){
const KEY='denge-v3';
const initial={widgetNote:'',notifications:[],netWorthHistory:[],expectedIncomes:[],creditPlans:[],transactions:[],accounts:[{id:1,name:'Nakit',type:'cash',balance:0},{id:2,name:'Banka',type:'bank',balance:0},{id:3,name:'Kredi Kartı',type:'credit',balance:0}],categories:{income:['Maaş','Ek Gelir','Yatırım','Freelance','Diğer'],expense:['Market','Fatura','Ulaşım','Yemek','Alışveriş','Eğlence','Sağlık','Diğer']},budgets:{},settings:{theme:'Açık',notifications:true,quickActionNotification:true,currency:'TRY',security:false,pin:'',profileName:'',profilePhoto:'',language:'tr',recurringReminders:true,recurringReminderDays:1,recurringReminderTime:'09:00',debtDueReminders:true,debtReminderDays:3,noSpendReminder:false,noSpendReminderTime:'20:00',budgetAlert80:true,budgetAlert100:true,expectedPaymentReminders:true,goalContributionReminders:true,syncErrorReminders:true,quietHoursStart:'22:00',quietHoursEnd:'08:00'},debts:[],goals:[],recurring:[],reminders:[]};
let data;try{let stored=localStorage.getItem(KEY);if(!stored&&window.AndroidBridge&&typeof AndroidBridge.consumeLegacyData==='function'){const legacy=AndroidBridge.consumeLegacyData();if(legacy){try{JSON.parse(legacy);localStorage.setItem(KEY,legacy);stored=legacy;if(typeof AndroidBridge.acknowledgeLegacyData==='function')AndroidBridge.acknowledgeLegacyData()}catch(_){}}}data=stored?JSON.parse(stored):initial}catch(e){data=initial}const legacyCloudLanguage=data.settings&&data.settings['sync'+'Language'];const hasAppLanguage=!!(data.settings&&data.settings.language);data.settings=Object.assign({theme:'Açık',notifications:true,quickActionNotification:true,currency:'TRY',security:false,pin:'',profileName:'',profilePhoto:'',language:'tr',recurringReminders:true,recurringReminderDays:1,recurringReminderTime:'09:00',debtDueReminders:true,debtReminderDays:3,noSpendReminder:false,noSpendReminderTime:'20:00',budgetAlert80:true,budgetAlert100:true,expectedPaymentReminders:true,goalContributionReminders:true,syncErrorReminders:true,quietHoursStart:'22:00',quietHoursEnd:'08:00',quietHoursEnabled:true,dailyRoutineMorningEnabled:true,dailyRoutineMorningTime:'09:00',dailyRoutineEveningEnabled:true,dailyRoutineEveningTime:'21:00',notificationCategories:{financial:true,app:true,system:true,security:true}},data.settings||{});if(legacyCloudLanguage&&!hasAppLanguage)data.settings.language=legacyCloudLanguage;data.settings.notificationCategories=Object.assign({financial:true,app:true,system:true,security:true},data.settings.notificationCategories||{});delete data.settings['sync'+'Language'];data.categories=data.categories||{income:[],expense:[]};data.categoryIcons=data.categoryIcons||{};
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

// Geçersiz işlem tiplerini ve eski migration meta verisini temizle; borç/alacak korunur.
if(Array.isArray(data.transactions)){data.transactions=data.transactions.filter(t=>t&&(['income','expense','transfer','debt','ys_wallet'].includes(t.type)));}
if(!Array.isArray(data.debts)) data.debts=[];
if(!Array.isArray(data.recurring)) data.recurring=[];
if(!Array.isArray(data.goals)) data.goals=[];
if(!Array.isArray(data.reminders)) data.reminders=[];
if(!Array.isArray(data.netWorthHistory)) data.netWorthHistory=[];
if(!Array.isArray(data.expectedIncomes)) data.expectedIncomes=[];
if(!Array.isArray(data.creditPlans)) data.creditPlans=[];
if(!Array.isArray(data.notifications)) data.notifications=[];
delete data.migration;
data.accounts=(data.accounts||[]).filter(a=>String(a?.name||'').trim().toLowerCase()!=='hesap belirtilmemiş');
try{migrateFutureIncomeTransactions()}catch(error){console.warn('Gelecek tarihli gelir göçü başarısız:',error)}
(data.accounts||[]).forEach(a=>{if(a.openingBalance===undefined)a.openingBalance=0;if(a.balance===undefined)a.balance=0;if(!a.type)a.type=inferAccountType(a.name);});
pruneDeletedDebtOrigins();
(data.debts||[]).forEach(d=>{if(d&&d.dueDate)syncDebtReminder(d)});
save();
const currentMonth=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')};
try{processRecurring()}catch(e){}
try{processGoalContributions()}catch(e){console.warn('Otomatik hedef katkısı işlenemedi:',e)}
let page='home',addOriginPage='home',hide=false,q='',filter='activity',searchOpen=false,analysisMonth=currentMonth(),analysisMode='expense',budgetMonth=currentMonth();
let notificationCenterOrigin={page:'home',scrollY:0};
let notificationHistoryOrigin='notificationCenter';
let reportPeriod='month';
let reportWeekStart=(()=>{const d=new Date();d.setHours(12,0,0,0);d.setDate(d.getDate()-((d.getDay()+6)%7));return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')})();
let reportDrilldown=null;
let netWorthAsOfDate=localDateISO();
let recurringView='all';
let transactionsView='history';
let transactionLimit=30;
let transactionFiltersOpen=false;
let transactionDateFrom='',transactionDateTo='';
let transactionAccountFilter='all',transactionCategoryFilter='all';
let notificationFilter='all';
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
function save(){invalidateTransactionSortCache();try{migrateFutureIncomeTransactions()}catch(e){console.warn('Gelecek tarihli gelir göçü başarısız:',e)}if(typeof recordNetWorthSnapshot==='function')recordNetWorthSnapshot();try{refreshSmartNotifications({persist:false})}catch(e){console.warn('Bildirim merkezi güncellenemedi:',e)}localStorage.setItem(KEY,JSON.stringify(data));try{if(window.DengeCloud&&typeof window.DengeCloud.localSave==='function')window.DengeCloud.localSave(data)}catch(e){console.warn('Denge Cloud kuyruğu güncellenemedi:',e)}try{syncNativeFinanceSchedule();checkBudgetThresholdAlerts();checkExpectedIncomeAlerts();syncNativeHomeWidget()}catch(e){console.warn('Denge Android widget güncellenemedi:',e)}}
function cloneDengeData(value){return JSON.parse(JSON.stringify(value==null?{}:value))}
window.__dengeCloudBridge={
 getData:()=>data,
 defaultData:()=>cloneDengeData(initial),
 setData:(incoming,options)=>{
  const opts=options||{},currentSettings=data&&data.settings?data.settings:{};
  const next=cloneDengeData(incoming||{});
  next.settings=Object.assign({theme:'Açık',notifications:true,quickActionNotification:true,currency:'TRY',security:false,pin:'',profileName:'',profilePhoto:'',language:'tr',recurringReminders:true,recurringReminderDays:1,recurringReminderTime:'09:00',debtDueReminders:true,debtReminderDays:3,noSpendReminder:false,noSpendReminderTime:'20:00',budgetAlert80:true,budgetAlert100:true,expectedPaymentReminders:true,goalContributionReminders:true,syncErrorReminders:true},next.settings||{});
  if(opts.preserveDeviceSettings!==false){next.settings.security=!!currentSettings.security;next.settings.pin=currentSettings.pin||'';next.settings.profilePhoto=next.settings.profilePhoto||currentSettings.profilePhoto||'';next.settings.quickActionNotification=currentSettings.quickActionNotification!==false;}
  else if(opts.deviceSettings){next.settings.security=!!opts.deviceSettings.security;next.settings.pin=opts.deviceSettings.pin||'';next.settings.profilePhoto=next.settings.profilePhoto||opts.deviceSettings.profilePhoto||'';next.settings.quickActionNotification=opts.deviceSettings.quickActionNotification!==false;}
  next.transactions=Array.isArray(next.transactions)?next.transactions:[];
  next.expectedIncomes=Array.isArray(next.expectedIncomes)?next.expectedIncomes:cloneDengeData(data&&Array.isArray(data.expectedIncomes)?data.expectedIncomes:[]);
  next.creditPlans=Array.isArray(next.creditPlans)?next.creditPlans:[];
  next.debts=Array.isArray(next.debts)?next.debts:[];
  next.goals=Array.isArray(next.goals)?next.goals:[];
  next.recurring=Array.isArray(next.recurring)?next.recurring:[];
  next.reminders=Array.isArray(next.reminders)?next.reminders:[];
  next.netWorthHistory=Array.isArray(next.netWorthHistory)?next.netWorthHistory:[];
  next.notifications=mergeNotificationHistory(next.notifications,data&&data.notifications);
  
  next.accounts=Array.isArray(next.accounts)?next.accounts:cloneDengeData(initial.accounts);
  next.categories=next.categories||cloneDengeData(initial.categories);
  next.budgets=next.budgets||{};
  next.categoryIcons=next.categoryIcons||{};
  next.widgetNote=String(next.widgetNote||'').slice(0,100);
  data=next;
  try{migrateFutureIncomeTransactions()}catch(error){console.warn('Gelecek tarihli gelirler beklenen gelire taşınamadı:',error)}
  try{pruneDeletedDebtOrigins()}catch(error){console.warn('Silinen borç kayıtları temizlenemedi:',error)}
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
 if(!data.recurring.length)return;
 const now=new Date(),today=localDateISO(),currentYear=now.getFullYear(),currentMonthIndex=now.getMonth();
 const currentKey=currentYear+'-'+String(currentMonthIndex+1).padStart(2,'0');
 const todayDate=new Date(currentYear,currentMonthIndex,now.getDate());
 let changed=false;
 data.recurring.forEach(r=>{
  if(!r||r.active===false||r.id==null)return;
  const day=normalizeRecurringDay(r.dayOfMonth,1);
  if(!Array.isArray(r.generatedMonths)){r.generatedMonths=[];changed=true}
  if(!Array.isArray(r.expectedMonths)){r.expectedMonths=[];changed=true}
  if(!r.createdAt){r.createdAt=now.toISOString();changed=true}
  const rawCreated=new Date(r.createdAt),createdDate=Number.isNaN(rawCreated.getTime())?todayDate:new Date(rawCreated.getFullYear(),rawCreated.getMonth(),rawCreated.getDate());
  const monthOffsets=[0,1];
  monthOffsets.forEach(offset=>{
   const monthDate=new Date(currentYear,currentMonthIndex+offset,1);
   const ym=monthDate.getFullYear()+'-'+String(monthDate.getMonth()+1).padStart(2,'0');
   const dueDate=recurringDateForMonth(monthDate.getFullYear(),monthDate.getMonth(),day);
   if(createdDate>dueDate)return;
   const iso=dueDate.getFullYear()+'-'+String(dueDate.getMonth()+1).padStart(2,'0')+'-'+String(dueDate.getDate()).padStart(2,'0');
   const existingTransaction=data.transactions.some(t=>String(t.recurringId)===String(r.id)&&String(t.date||'').slice(0,7)===ym);
   if(r.type==='income'){
    if(existingTransaction){if(!r.generatedMonths.includes(ym)){r.generatedMonths.push(ym);changed=true}return}
    if(r.generatedMonths.includes(ym))return;
    const existingExpected=data.expectedIncomes.find(x=>x&&String(x.recurringId)===String(r.id)&&String(x.recurringMonth||String(x.date||'').slice(0,7))===ym);
    if(existingExpected){if(!r.expectedMonths.includes(ym)){r.expectedMonths.push(ym);changed=true}return}
    if(r.expectedMonths.includes(ym))return;
    createExpectedIncomeRecord({
     id:'expected-recurring-'+encodeURIComponent(String(r.id))+'-'+ym,
     recurringId:r.id,recurringMonth:ym,
     name:r.name||'Beklenen gelir',amount:Math.abs(Number(r.amount)||0),
     category:r.category||'Diğer',account:r.account||((data.accounts||[])[0]||{}).name||'',
     date:iso,status:'pending',source:'recurring',createdAt:new Date().toISOString()
    });
    r.expectedMonths.push(ym);changed=true;return;
   }
   // Expenses are only queued; account balances change after explicit payment confirmation.
   if(r.generatedMonths.includes(ym))return;
   const leadDays=[1,3].includes(Number(data.settings.recurringPendingDays))?Number(data.settings.recurringPendingDays):1;
   const activationDate=new Date(dueDate.getFullYear(),dueDate.getMonth(),dueDate.getDate()-leadDays);
   if(todayDate<activationDate)return;
   const deleted=data._denge_deleted&&data._denge_deleted.transactions;
   const legacyId='recurring-'+encodeURIComponent(String(r.id))+'-'+ym;
   if(existingTransaction||(deleted&&Object.prototype.hasOwnProperty.call(deleted,String(legacyId)))){r.generatedMonths.push(ym);changed=true;return}
   const pendingId='expected-expense-recurring-'+encodeURIComponent(String(r.id))+'-'+ym;
   const existingPending=data.expectedIncomes.find(x=>x&&((String(x.id)===pendingId)||(String(x.recurringId)===String(r.id)&&String(x.recurringMonth||String(x.date||'').slice(0,7))===ym&&x.status!=='cancelled')));
   if(existingPending){if(existingPending.status==='paid'||existingPending.status==='cancelled'){r.generatedMonths.push(ym);changed=true}return}
   createExpectedIncomeRecord({id:pendingId,kind:'expense',recurringId:r.id,recurringMonth:ym,name:r.name||'Tekrarlayan gider',amount:Math.abs(Number(r.amount)||0),category:r.category||'Diğer',account:r.account||((data.accounts||[])[0]||{}).name||'',date:iso,status:'pending',source:'recurring-expense',createdAt:new Date().toISOString()});
   changed=true;
  });
 });
 if(changed)save();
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
function isAccountShownInNetBalance(account){return !!account&&account.showInNetBalance!==false;}
function setAccountNetBalanceVisibility(accountName,visible){const account=(data.accounts||[]).find(a=>String(a.name)===String(accountName));if(!account)return false;account.showInNetBalance=!!visible;save();return true;}
function accountTypeDescription(type){return ({cash:'Elde bulunan fiziksel nakdi takip eder. Nakit gelirleri artırır; harcamalar ve bankaya yatırılan tutarlar bakiyeyi azaltır.',bank:'Banka hesabındaki gerçek bakiyeyi takip eder. Para yatırma ve çekme işlemlerini transfer olarak kaydet.',credit:'Kart limitini, yapılan harcamaları ve kalan borcu takip eder. Kart borcu ödemesini ikinci kez gider yazma.',saving:'Birikim ve vadeli hesaplarında ayırdığın parayı takip eder. Kendi hesapların arasındaki hareketleri transfer olarak kaydet.',investment:'Yatırım hesabındaki nakit ve varlık hareketlerini takip eder. Alım-satım ve değer değişimlerini birbirinden ayrı tut.',crypto:'Kripto varlıklarını ve bu hesapta izlediğin bakiyeyi takip et. Alım-satım hareketlerini uygun işlem türüyle kaydet.',prepaid:'Önceden yüklenen kart bakiyesini takip eder. Yükleme transferdir; karttan yapılan gerçek alışveriş giderdir.'})[type]||'Bu hesabın bakiyesini ve hareketlerini takip et.';}
function accountGuidance(account){if(isYsCourierAccount(account))return 'Firma ek bakiyesi bu cüzdana eklenir. Müşteri nakit tahsilatında YS’de mahsuplaşan tutar bu bakiyeden düşer; pozitif bakiyenin karşıladığı bölüm Ek Gelir, fiziksel nakit ile YS tutarı arasındaki fark Bahşiş olarak Ana Nakit’e aktarılır. YS bakiyesi eksiye düşerse açık YS Cüzdanı’nda kalır; müşteriden eksik alınan nakit farkı Ana Nakit’ten düşülür.';return accountTypeDescription(accountTypeOf(account));}

function accountBalanceSummary(){
 const balances=computedAccountBalances();let assets=0,liabilities=0,creditCardDebt=0;
 (data.accounts||[]).filter(a=>isRealAccount(a.name)).forEach(a=>{
  const value=Number(balances[a.name]||0),type=accountTypeOf(a);
  if(isYsCourierAccount(a)&&!isAccountShownInNetBalance(a))return;
  if(type==='credit'){
   const limit=Math.max(0,Number(a.creditLimit)||0),debt=limit>0?Math.max(0,limit-value):Math.max(0,-value);
   creditCardDebt+=debt;liabilities+=debt;return;
  }
  if(value>=0)assets+=value;else liabilities+=Math.abs(value);
 });
 // Kişisel borç/alacak defteri Net Varlık'a dahil edilir: alacaklar varlık, borçlar yükümlülük.
 const personalReceivables=(data.debts||[]).filter(d=>d&&d.status!=='closed'&&debtDirectionOf(d)==='receivable').reduce((s,d)=>s+debtOutstanding(d),0);
 const personalPayables=(data.debts||[]).filter(d=>d&&d.status!=='closed'&&debtDirectionOf(d)==='payable').reduce((s,d)=>s+debtOutstanding(d),0);
 assets+=Math.max(0,personalReceivables);
 liabilities+=Math.max(0,personalPayables);
 const loanLiability=creditLoanLiabilityAsOf(localDateISO());
 // Net Varlık: hesap bakiyeleri + kişisel alacaklar − kart/eksi hesap − kişisel borçlar − kredi yükümlülükleri.
 const totals=accountSummaryTotalsCore(assets,liabilities,loanLiability);
 return {...totals,creditCardDebt,otherLiabilities:Math.max(0,totals.liabilities-creditCardDebt),personalReceivables:creditRound(personalReceivables),personalPayables:creditRound(personalPayables),balances};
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
function transferAmountOf(transaction){
 const raw=transaction&&transaction.transferAmount!==undefined&&transaction.transferAmount!==null&&transaction.transferAmount!==''?transaction.transferAmount:transaction&&transaction.amount;
 const amount=Number(raw);
 return Number.isFinite(amount)?Math.abs(amount):0;
}
function transferAccountsOf(transaction){
 return {
  from:String(transaction&&(transaction.fromAccount||transaction.sourceAccount)||''),
  to:String(transaction&&(transaction.toAccount||transaction.targetAccount||transaction.account)||'')
 };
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
function isYsCashTransferAccounts(from,to){
 const cashAccount=(data.accounts||[]).find(a=>String(a.name||'').trim().toLocaleLowerCase('tr-TR')==='nakit');
 const ysAccount=(data.accounts||[]).find(a=>isYsCourierAccount(a)&&[String(from),String(to)].includes(String(a.name||'')));
 if(!cashAccount||!ysAccount)return false;
 const cashName=String(cashAccount.name),ysName=String(ysAccount.name);
 return (String(from)===cashName&&String(to)===ysName)||(String(from)===ysName&&String(to)===cashName);
}
function isYsCashTransfer(transaction){
 const accounts=transferAccountsOf(transaction||{});
 return isYsCashTransferAccounts(accounts.from,accounts.to);
}
function computedAccountBalances(){
 const out={};
 (data.accounts||[]).forEach(a=>{const name=String(a.name||''),type=accountTypeOf(a),limit=Math.max(0,Number(a.creditLimit)||0);let opening=Number(a.openingBalance!==undefined?a.openingBalance:((data.migration&&data.migration.sourceApp)?0:Number(a.balance||0)))||0;
  if(type==='credit'&&a.creditOpeningBalanceSet!==true&&limit>0&&opening===0&&Number(a.balance||0)===0)opening=limit;
  out[name]=opening;
 });
 (data.transactions||[]).forEach(t=>{
  const txDate=String(t&&t.date||'').slice(0,10);
  if(/^\d{4}-\d{2}-\d{2}$/.test(txDate)&&txDate>localDateISO())return;
  const type=t.type||((t.sourceType||'').toLowerCase()==='transfer'?'transfer':'');
  if(type==='transfer'){
   const amount=transferAmountOf(t),accounts=transferAccountsOf(t);
   if(isYsCashTransfer(t)){
    const ysAccount=(data.accounts||[]).find(a=>isYsCourierAccount(a)&&[String(accounts.from),String(accounts.to)].includes(String(a.name||'')));
    const ysName=String(ysAccount&&ysAccount.name||'');
    if(accounts.from===ysName&&out[ysName]!==undefined)out[ysName]-=amount;
    if(accounts.to===ysName&&out[ysName]!==undefined)out[ysName]+=amount;
    return;
   }
   if(accounts.from&&out[accounts.from]!==undefined)out[accounts.from]-=amount;
   if(accounts.to&&out[accounts.to]!==undefined)out[accounts.to]+=amount;
   return;
  }
  const account=String(t.account||'');
  // YS cüzdan hareketleri yalnızca YS Cüzdan hesabını etkiler; eski/bozuk kayıtlarda hesap Nakit görünse bile fiziksel nakde yazılmaz.
  if(type==='ys_wallet'){
   const walletAccount=(data.accounts||[]).find(a=>String(a.name||'')===account&&isYsCourierAccount(a));
   if(walletAccount&&out[account]!==undefined)out[account]+=Number(t.amount||0);
   if(walletAccount&&t.ysWalletAction==='cash_top_up'){
    const cashAccount=(data.accounts||[]).find(a=>String(a.name||'').trim().toLocaleLowerCase('tr-TR')==='nakit');
    const cashImpact=Number(t.ysCashImpact!==undefined?t.ysCashImpact:t.amount||0);
    if(cashAccount&&out[cashAccount.name]!==undefined)out[cashAccount.name]-=cashImpact;
   }
   return;
  }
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
 return accountBalanceAtDateCore(
  account,date,data.transactions,accountOpeningBalanceOf(account),
  accountTypeOf,transferAmountOf,transferAccountsOf,
  (transaction,accountName)=>isYsCashTransfer(transaction)&&String(accountName)===(data.accounts||[]).find(a=>String(a.name||'').trim().toLocaleLowerCase('tr-TR')==='nakit')?.name
 );
}
function accountBalanceSummaryAsOf(date){
 const balances={};let assets=0,liabilities=0,creditCardDebt=0;
 (data.accounts||[]).filter(a=>isRealAccount(a.name)).forEach(a=>{
  const value=accountBalanceAtDate(a,date);if(value===null)return;balances[a.name]=value;
  if(isYsCourierAccount(a)&&!isAccountShownInNetBalance(a))return;
  if(accountTypeOf(a)==='credit'){
   const limit=creditLimitAtDate(a,date),debt=limit>0?Math.max(0,limit-value):Math.max(0,-value);
   creditCardDebt+=debt;liabilities+=debt;
  }else if(value>=0)assets+=value;else liabilities+=Math.abs(value);
 });
 // Tarihli Net Varlık'a da kişisel borç/alacak eklenir (oluşturma tarihi o güne kadar olanlar).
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
 const loanLiability=creditLoanLiabilityAsOf(date);liabilities=creditRound(liabilities+loanLiability);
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
 const baseSettings={theme:'Açık',notifications:true,quickActionNotification:true,currency:'TRY',security:false,pin:'',profileName:'',profilePhoto:'',language:'tr',recurringReminders:true,recurringReminderDays:1,recurringReminderTime:'09:00',debtDueReminders:true,debtReminderDays:3,noSpendReminder:false,noSpendReminderTime:'20:00',budgetAlert80:true,budgetAlert100:true,expectedPaymentReminders:true,goalContributionReminders:true,syncErrorReminders:true};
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
 return {widgetNote:String(src.widgetNote||'').slice(0,100),transactions:tx,accounts,categories:{income:Array.isArray(src.categories?.income)?src.categories.income:(sourceIsFix?['Maaş','Ek Gelir','Yatırım','Freelance','Diğer']:[]),expense:Array.isArray(src.categories?.expense)?src.categories.expense:(sourceIsFix?['Market','Fatura','Ulaşım','Yemek','Alışveriş','Eğlence','Sağlık','Diğer']:[])},budgets:src.budgets||{},settings:Object.assign(baseSettings,src.settings||{}),debts:Array.isArray(src.debts)?src.debts:[],goals:Array.isArray(src.goals)?src.goals:[],recurring:Array.isArray(src.recurring)?src.recurring:[],reminders:Array.isArray(src.reminders)?src.reminders:[],netWorthHistory:Array.isArray(src.netWorthHistory)?src.netWorthHistory:[],expectedIncomes:Array.isArray(src.expectedIncomes)?src.expectedIncomes:[],creditPlans:Array.isArray(src.creditPlans)?src.creditPlans:[]};
}
function __applyImportedBackup(raw){try{
 const imported=typeof raw==='string'?JSON.parse(raw):raw;
 const validFix=imported&&imported.app==='Fix Finans'&&Array.isArray(imported.transactions);
 const validDenge=imported&&Array.isArray(imported.transactions)&&Array.isArray(imported.accounts)&&imported.categories&&Array.isArray(imported.categories.income)&&Array.isArray(imported.categories.expense);
 if(!validFix&&!validDenge)throw new Error('Geçersiz yedek');
 data=sanitizeDengeData(imported);save();applyTheme();showAlertCard('Yedek yüklendi. Gelir, gider, transfer ve borç/alacak kayıtları aktarıldı.','Yedek başarıyla yüklendi','success');render();return true;
 }catch(e){showAlertCard('Yedek dosyası geçersiz.','Yedek yüklenemedi','error');return false}}
window.__dengeRestoreFromText=__applyImportedBackup;
function nav(p){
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
function txRow(t,del=false){
 const isTransfer=t.type==='transfer',isDebt=t.type==='debt',isYsWallet=t.type==='ys_wallet';
 const cls=isTransfer?'transfer':isDebt?'debt':isYsWallet?'ys-wallet':(t.amount>0?'income':'expense');
 const icon=isTransfer?'⇄':isDebt?'₺':isYsWallet?'YS':getCategoryIcon(t.category);
 const accounts=isTransfer?transferAccountsOf(t):null;
 const meta=isTransfer?(esc(accounts.from||'—')+' → '+esc(accounts.to||'—')):(isDebt?(esc(t.person||'')+' · '+esc(t.debtTypeLabel||'Borç/Alacak')):(isYsWallet?(t.ysWalletAction==='company_credit'?'Firma ek bakiyesi':('Fiziksel '+money(t.physicalCash)+' · YS mahsuplaşması '+money(t.ysCashAmount))):(esc(t.category||'')+' · '+esc(t.time||''))));
 const amountLabel=isTransfer?money(transferAmountOf(t)):money(Math.abs(Number(t.amount)||0));
 return '<div class="tx-action"><div class="txrow '+cls+'" data-detail="'+esc(String(t.id))+'"><div class="caticon">'+icon+'</div><div class="txmain"><b>'+esc(t.name||t.category||'Transfer')+'</b><span>'+meta+'</span></div><strong class="'+cls+'">'+(isTransfer?'':(t.amount>0?'+':'−'))+amountLabel+'</strong></div></div>';
}
function header(title,back,add){return '<div class="header"><button class="iconbtn" data-nav="'+(back||'')+'">'+(back?'‹':'')+'</button><h1>'+title+'</h1><span class="header-actions">'+(add?'<button class="round" data-nav="add">＋</button>':'')+'</span></div>'}
function quickAddFab(){return '<button type="button" class="quick-add-fab" id="quickAddFab" aria-label="Hızlı işlem ekle" title="Hızlı işlem ekle">'+sicon('plus')+'</button>'}
function bottom(activePage=page){return '<nav class="bottom" aria-label="Ana menü"><button class="navitem '+(activePage==='home'?'active':'')+'" data-nav="home"><span class="navicon">'+navSvg('home')+'</span><span>Ana Sayfa</span></button><button class="navitem '+(activePage==='transactions'?'active':'')+'" data-nav="transactions"><span class="navicon">'+navSvg('transactions')+'</span><span>İşlemler</span></button><button class="navitem '+(activePage==='analysis'?'active':'')+'" data-nav="analysis"><span class="navicon">'+navSvg('analysis')+'</span><span>Analiz</span></button><button class="navitem '+(activePage==='profile'?'active':'')+'" data-nav="profile"><span class="navicon">'+navSvg('profile')+'</span><span>Profil</span></button></nav>'}
function navSvg(name){const a={home:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 10.8 12 4l8.5 6.8v8.2a1.5 1.5 0 0 1-1.5 1.5h-14A1.5 1.5 0 0 1 3.5 19z"/><path d="M9.2 20.5v-6h5.6v6"/></svg>',transactions:'<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="4.5" width="14" height="15" rx="2.5"/><path d="M8.5 9h7M8.5 12.5h7M8.5 16h4"/></svg>',analysis:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 19V10M12 19V5M19 19v-7"/><path d="M3.5 19.5h17"/></svg>',settings:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 8.7a3.3 3.3 0 1 0 0 6.6 3.3 3.3 0 0 0 0-6.6Z"/><path d="m19.2 13.3 1.2 1-.9 1.6-1.5-.5a7.3 7.3 0 0 1-1.8 1l-.2 1.6h-1.9l-.4-1.5a7.5 7.5 0 0 1-2.1 0l-.4 1.5h-1.9l-.2-1.6a7.3 7.3 0 0 1-1.8-1l-1.5.5-.9-1.6 1.2-1a7.3 7.3 0 0 1 0-2.6l-1.2-1 .9-1.6 1.5.5a7.3 7.3 0 0 1 1.8-1l.2-1.6h1.9l.4 1.5a7.5 7.5 0 0 1 2.1 0l.4-1.5h1.9l.2 1.6a7.3 7.3 0 0 1 1.8 1l1.5-.5.9 1.6-1.2 1a7.3 7.3 0 0 1 0 2.6Z"/></svg>',profile:'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="3.2"/><path d="M5 20a7 7 0 0 1 14 0"/></svg>'};return a[name]||a.home}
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
 const summary=accountBalanceSummary(),balances=summary.balances||{};
 const net=Number(summary.net||0);
 const visibleBalanceAccounts=(data.accounts||[]).filter(a=>isRealAccount(a.name)&&isAccountShownInNetBalance(a));
 const monthKey=currentMonth(),monthTx=data.transactions.filter(t=>String(t.date||'').slice(0,7)===monthKey),income=monthTx.filter(t=>t.type==='income'&&!t.isRefund&&Number(t.amount||0)>0).reduce((a,t)=>a+Number(t.amount||0),0),expenseGross=-monthTx.filter(t=>t.type==='expense'&&Number(t.amount||0)<0).reduce((a,t)=>a+Number(t.amount||0),0),expense=Math.max(0,expenseGross-monthTx.filter(t=>t.type==='refund'&&Number(t.amount||0)>0).reduce((a,t)=>a+Number(t.amount||0),0));
 const date=new Intl.DateTimeFormat('tr-TR',{day:'numeric',month:'long',year:'numeric'}).format(new Date()),recent=sortTransactionsNewestFirst(data.transactions).filter(t=>t.type!=='ys_wallet').slice(0,4),catIcon=t=>t.category==='Market'?'tag':t.category==='Yemek'?'tag':t.category==='Ulaşım'?'card':t.category==='Maaş'?'wallet':'card';
 const profileName=String(data.settings&&data.settings.profileName||'').trim(),hour=new Date().getHours();
 const greeting=hour>=5&&hour<12?'Günaydın':hour>=12&&hour<18?'İyi günler':hour>=18&&hour<23?'İyi akşamlar':'İyi geceler';
 const greetingEmoji=hour>=5&&hour<12?'☀️':hour>=12&&hour<18?'👋':hour>=18&&hour<23?'🌙':'🌙';
 const greetingTitle=greeting+(profileName?', '+esc(profileName):'');
 const balanceStatusArrow=value=>{
  const state=value>0?'positive':value<0?'negative':'neutral';
  const paths={
   positive:'M4 35 14 19 22 26 36 7 31 5 47 1 45 17 41 13 23 33 15 26 8 40Z',
   negative:'M4 11 14 27 22 20 36 39 31 41 47 45 45 29 41 33 23 13 15 20 8 8Z',
   neutral:'M5 21h29l-5-5 3-3 12 11-12 11-3-3 5-5H5Z'
  };
  return '<svg viewBox="0 0 48 48" aria-hidden="true" focusable="false"><path d="'+paths[state]+'"/></svg>';
 };
 const accountItem=account=>{const type=accountTypeOf(account),balance=Number(balances[account.name]||0),credit=type==='credit',limit=Math.max(0,Number(account.creditLimit)||0),amount=credit?(limit>0?Math.max(0,limit-balance):Math.max(0,-balance)):balance;return '<div class="home-balance-item"><span class="home-balance-icon '+type+'">'+accountSvg(type)+'</span><span class="home-balance-label">'+esc(account.name)+'</span><strong class="'+((credit||amount<0)?'home-balance-negative':'')+'">'+(hide?'••••••':money(amount))+'</strong></div>'};
 return '<div class="home-head"><div class="brand-lockup"><img class="brand-lockup-logo" src="./assets/brand/denge-lotus-192.png" alt="Denge logo"><div><div class="brand-lockup-name">DENGE</div><span class="brand-lockup-tag">Kolay Finans, Güzel Yaşam</span></div></div><button type="button" class="home-notification-button" data-open-notification-center aria-label="Bildirim Merkezi" title="Bildirim Merkezi">'+sicon('bell')+(unreadNotificationCount()?'<i>'+Math.min(99,unreadNotificationCount())+'</i>':'')+'</button><h1 class="home-greeting">'+greetingTitle+' '+greetingEmoji+'</h1><p class="home-greeting-subtitle">Finansın dengede, kontrol sende.</p><p class="home-date">'+date+'</p></div><section class="balance home-balance" data-home-accounts role="button" tabindex="0" aria-label="Hesaplar sayfasını aç"><div class="balance-top"><div class="muted">Net bakiye</div></div><div class="balance-main"><strong>'+(hide?'••••••':money(net))+'</strong><span class="balance-direction '+(net>0?'positive':net<0?'negative':'neutral')+'" aria-label="'+(net>0?'Pozitif bakiye':net<0?'Negatif bakiye':'Dengede')+'">'+balanceStatusArrow(net)+'</span><button type="button" class="balance-eye" id="hide" aria-label="Bakiyeyi gizle" title="Bakiyeyi gizle">' + (hide?sicon('eyeOff'):sicon('eye')) + '</button></div><div class="home-balance-breakdown">'+(visibleBalanceAccounts.length?visibleBalanceAccounts.map(accountItem).join(''):'<div class="home-balance-empty">Net Bakiye kartında göstermek istediğin hesapları Hesaplar bölümünden seçebilirsin.</div>')+'</div><div class="home-balance-footer"><span>Hesap detaylarını görüntüle</span><span class="home-balance-footer-arrow">↗</span></div></section><button type="button" class="expected-income-home" data-home-expected-income aria-label="Bekleyen İşlemler, yaklaşan gelir ve ödemeler"><span class="expected-income-home-icon" aria-hidden="true"><svg viewBox="0 0 48 48" focusable="false"><path d="M29 5H12a3 3 0 0 0-3 3v32a3 3 0 0 0 3 3h17"/><path d="M15 14h18M15 20h14M15 26h10M35 8h3a2 2 0 0 1 2 2v13"/><circle cx="31" cy="32" r="11.5"/><path d="M31 25v7l5 3.5"/></svg></span><span class="expected-income-home-copy"><b>Bekleyen İşlemler</b><small>Yaklaşan gelir ve ödemeler</small></span>'+(hide?'<strong class="expected-income-home-count" aria-label="Sayı gizli">••</strong>':(expectedIncomePendingTotals().count>0?'<strong class="expected-income-home-count">'+expectedIncomePendingTotals().count+'</strong>':''))+'<svg class="expected-income-home-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></button><div class="home-money-grid"><div class="money-card money-income"><div><small>Bu ay gelir</small><b>'+(hide?'••••••':money(income))+'</b></div></div><div class="money-card money-expense"><div><small>Bu ay gider</small><b>'+(hide?'••••••':money(expense))+'</b></div></div></div><div class="home-actions"><button class="home-action income-action" data-home-add="income"><span>'+sicon('plus')+'</span><b>Gelir</b></button><button class="home-action expense-action" data-home-add="expense"><span>'+sicon('minus')+'</span><b>Gider</b></button></div><section class="widget-note-card"><div class="widget-note-head"><span>'+sicon('edit')+'</span><div><b>Widget hızlı notu</b><small>Kısa notunu kaydet; destekleyen widget köprüsüne de aktarılır.</small></div></div><div class="widget-note-entry"><input id="widgetNoteInput" maxlength="100" value="'+esc(data.widgetNote||'')+'" placeholder="Örn. Bu hafta yakıt bütçesini aşma"><button type="button" id="saveWidgetNote">Kaydet</button></div></section>'+(recent.length?'<section class="recent-home"><div class="section-title"><h2>Son İşlemler</h2><button type="button" class="recent-see-all" data-home-all-transactions>Tümünü göster <span aria-hidden="true">›</span></button></div><div class="recent-list">'+recent.map(t=>homeRecentRow(t,catIcon)).join('')+'</div></section>':emptyState('wallet','Henüz işlem yok','Gelir veya gider ekleyerek finans takibine başla.','Gelir Ekle','data-home-add="income"'))+'';
}
function transactions(){
 // YS tools belong to the signed-in user's own YS courier account. Cloud data is already scoped per authenticated user.
 const hasYsWallet=(data.accounts||[]).some(isYsCourierAccount);
 if(!hasYsWallet&&filter==='ys_wallet')filter='activity';
 const hasActiveTransactionFilters=!!(q||filter!=='activity'||transactionDateFrom||transactionDateTo||transactionAccountFilter!=='all'||transactionCategoryFilter!=='all');
 const categoryOptions=[...new Set([...(data.categories?.income||[]),...(data.categories?.expense||[]),...(data.transactions||[]).map(t=>String(t.category||'')).filter(Boolean)])].sort((a,b)=>a.localeCompare(b,'tr'));
 const accountOptions=[...new Set((data.accounts||[]).map(a=>String(a.name||'').trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'tr'));
 const searchTerm=q?q.toLocaleLowerCase('tr-TR'):'';
 let arr=sortTransactionsNewestFirst(data.transactions).filter(t=>{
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
   if(t.type==='transfer'){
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
 const pageTitle=transactionsView==='recurring'?'Düzenli Ödemeler':transactionsView==='expected'?'Bekleyen İşlemler':'İşlemler';
 const pageTop='<div class="header transactions-header"><button class="iconbtn" data-nav="home">‹</button><h1>'+pageTitle+'</h1><div class="transactions-header-actions">'+(transactionsView==='history'?searchButton:'')+(transactionsView==='history'&&hasYsWallet?'<button type="button" class="ys-reconcile-trigger" data-ys-reconcile="'+esc(String((data.accounts||[]).find(isYsCourierAccount)?.name||''))+'">'+sicon('bike')+' YS Mutabakatı</button>':'')+(transactionsView==='history'?'<button type="button" class="desktop-new-transaction" data-nav="add"><span>'+sicon('plus')+'</span>Yeni işlem</button>':'')+'</div></div>';
 if(transactionsView==='recurring')return pageTop+viewSwitch+recurring(true);
 if(transactionsView==='expected')return pageTop+viewSwitch+expectedIncomePage(true);
 const filterLabels={activity:'Gelir + Gider',income:'Gelir',expense:'Gider',transfer:'Transfer',ys_wallet:'Mutabakat',debt:'Borç',all:'Tüm işlemler'};
 const filterActiveCount=(filter!=='activity'?1:0)+(transactionAccountFilter!=='all'?1:0)+(transactionCategoryFilter!=='all'?1:0)+(transactionDateFrom?1:0)+(transactionDateTo?1:0);
 const filterIcon='<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 5h16l-6.5 7.2v5.1l-3 1.7v-6.8L4 5Z"/></svg>';
 const filterToolbar='<div class="transaction-filter-toolbar"><span class="transaction-filter-current">'+esc(filterLabels[filter]||'Gelir + Gider')+'</span><button type="button" class="transaction-filter-toggle '+(transactionFiltersOpen||filterActiveCount?'active':'')+'" data-toggle-transaction-filters aria-expanded="'+(transactionFiltersOpen?'true':'false')+'">'+filterIcon+'<span>Filtreler</span>'+(filterActiveCount?'<i>'+filterActiveCount+'</i>':'')+'</button></div>';
 const filterPanel='<div class="transaction-filter-panel" '+(transactionFiltersOpen?'':'hidden')+'><div class="seg transaction-filter-seg" aria-label="İşlem türü filtresi"><button class="'+(filter==='activity'?'on':'')+'" data-filter="activity">Gelir + Gider</button><button class="'+(filter==='income'?'on':'')+'" data-filter="income">Gelir</button><button class="'+(filter==='expense'?'on':'')+'" data-filter="expense">Gider</button><button class="'+(filter==='transfer'?'on':'')+'" data-filter="transfer">Transfer</button>'+(hasYsWallet?'<button class="'+(filter==='ys_wallet'?'on':'')+'" data-filter="ys_wallet">YS Cüzdan</button>':'')+'<button class="'+(filter==='debt'?'on':'')+'" data-filter="debt">Borç</button><button class="'+(filter==='all'?'on':'')+'" data-filter="all">Tümü</button></div>'+advancedFilters+dateFilter+'</div>';
 return pageTop+viewSwitch+search+filterToolbar+filterPanel+body+pager;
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
 const transferFromDefault=data.accounts[0]?.name||'';
 const transferToDefault=data.accounts.find(account=>account.name!==transferFromDefault)?.name||'';

 return '<div class="add-page"><div class="add-header"><button class="add-back" data-nav="home" aria-label="Geri">‹</button><h1>İşlem Ekle</h1><span></span></div>'
 +'<div class="type-switch four-types"><button type="button" id="incomeBtn" class="type-btn income-type '+active('income')+'"><span class="type-svg">'+sicon('income')+'</span><b>Gelir</b></button><button type="button" id="expenseBtn" class="type-btn expense-type '+active('expense')+'"><span class="type-svg">'+sicon('expense')+'</span><b>Gider</b></button><button type="button" id="transferBtn" class="type-btn transfer-type '+active('transfer')+'"><span class="type-svg">'+sicon('transfer')+'</span><b>Transfer</b></button><button type="button" id="mutabakatBtn" class="type-btn debt-type"><span class="type-svg">'+sicon('scale')+'</span><b>Mutabakat</b></button></div><button type="button" id="debtBtn" hidden></button>'
 +'<div class="add-form" id="addForm"><div id="normalFields"><label>Tutar</label><div class="amount-field"><span>₺</span><input id="amount" inputmode="decimal" placeholder="0"><small class="amount-expression-hint">Birden fazla tutarı + ile toplayabilirsin</small></div><label>Kategori</label><div class="select-wrap picker-wrap"><span class="field-icon">'+sicon('category')+'</span><select id="category" class="field picker-hidden">'+catList.map(x=>'<option>'+esc(x)+'</option>').join('')+'</select><button type="button" id="categoryPicker" class="picker-trigger field"><span class="picker-value">'+esc(catList[0]||'Kategori seç')+'</span><span class="chevron">›</span></button></div><label>Hesap</label><div class="select-wrap picker-wrap"><span class="field-icon">'+sicon('account')+'</span><select id="account" class="field picker-hidden">'+data.accounts.map(x=>'<option>'+esc(x.name)+'</option>').join('')+'</select><button type="button" id="accountPicker" class="picker-trigger field"><span class="picker-value">'+esc(data.accounts[0]?.name||'Hesap seç')+'</span><span class="chevron">›</span></button></div></div>'
 +'<div id="incomePlanFields" class="expected-income-entry" hidden><label>Gelir durumu</label><select id="incomeEntryMode" class="field"><option value="actual">Gerçekleşen gelir · Bakiyeye ekle</option><option value="expected">Beklenen gelir · Henüz bakiyeye ekleme</option></select><small class="expected-income-hint">Beklenen gelir, onaylanana kadar banka ve net bakiyeyi değiştirmez.</small></div>'
 +'<div id="transferFields" class="special-fields" hidden><div class="special-title"><span class="special-ico">'+sicon('transfer')+'</span><div><b>Para transferi</b><small>Hesaplar arasında para taşır; gelir veya gider oluşturmaz.</small></div></div><label>Transfer türü</label><div class="transfer-mode-choice"><button type="button" class="active" data-transfer-mode="between">Hesaplar arası</button><button type="button" data-transfer-mode="withdraw">Nakit çekme</button><button type="button" data-transfer-mode="deposit">Para yatırma</button></div><small class="transfer-mode-hint" id="transferModeHint">Kaynak ve hedef hesapları seçerek transfer yap.</small><label>Nereden</label>'+styledSelectMarkup('fromAccount',data.accounts.map(x=>x.name),transferFromDefault,'Kaynak hesap seç','account','Hesap seç')+'<label>Nereye</label>'+styledSelectMarkup('toAccount',data.accounts.map(x=>x.name),transferToDefault,'Hedef hesap seç','account','Hesap seç')+'<label>Tutar</label><div class="amount-field"><span>₺</span><input id="transferAmount" inputmode="decimal" placeholder="0"></div></div>'
 +'<div id="debtFields" class="special-fields" hidden><div class="special-title debt-title"><span class="special-ico">'+sicon('debt')+'</span><div><b>Borç / Alacak</b><small>Verme, alma, tahsilat ve geri ödemeyi ayrı hareketler olarak kaydet.</small></div></div><label>İşlem türü</label><div class="debt-choice"><button type="button" data-debt-kind="verildi" class="active">Borç Verdim</button><button type="button" data-debt-kind="alindi">Borç Aldım</button><button type="button" data-debt-kind="tahsilat">Tahsilat Al</button><button type="button" data-debt-kind="geriOdeme">Geri Ödeme Yap</button></div><div class="debt-action-hint" id="debtActionHint">Para hesabından çıkar; karşı taraf sana borçlanır ve alacağın oluşur.</div><div id="debtCreateFields"><label>Kişi</label><input id="debtPerson" class="field" placeholder="Örn: Kişi adı"></div><div id="debtPaymentFields" hidden><label>İlgili açık kayıt</label>'+styledSelectMarkup('debtTargetRecord',[{value:'',label:'Açık kayıt seç'}],'','İlgili borç / alacak kaydını seç','debt','Açık kayıt seç')+'<small class="debt-target-hint" id="debtTargetHint">Ödeme yapılacak borç / alacak kaydını seç.</small></div><label id="debtAmountLabel">Tutar</label><div class="amount-field"><span>₺</span><input id="debtAmount" inputmode="decimal" placeholder="0"></div><label>Para hareketinin hesabı</label>'+styledSelectMarkup('debtAccount',data.accounts.map(x=>x.name),data.accounts[0]?.name||'','Para hareketinin hesabını seç','account','Hesap seç')+'</div>'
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
 daily.set(today,{date:today,value:current,updatedAt:new Date().toISOString(),_live:true});
 const all=Array.from(daily.values()).sort((a,b)=>a.date.localeCompare(b.date));
 const range=window.netWorthRange||'30',days=range==='7'?7:range==='365'?365:range==='all'?null:30;
 const cutoff=new Date();if(days){cutoff.setHours(0,0,0,0);cutoff.setDate(cutoff.getDate()-days+1)}
 const points=days?all.filter(x=>new Date(x.date+'T00:00:00')>=cutoff):all;