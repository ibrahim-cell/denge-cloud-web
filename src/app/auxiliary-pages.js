// Lazy-loaded secondary screens that are not needed for the initial dashboard.
export function createAuxiliaryPages(api) {
function about(){
 const webVersion='1.1.5';
 const nativeVersion=api.isNativeAndroidBridge()&&typeof AndroidBridge.getAppVersionName==='function'?AndroidBridge.getAppVersionName():'';
 const appVersion=nativeVersion||webVersion;
 const platformLabel=api.isNativeAndroidBridge()?'Android APK · WebView':(/Android/i.test(navigator.userAgent)?'Android · Chrome / PWA':(/Windows|Macintosh|Linux/i.test(navigator.userAgent)?'PC · Web / Chrome':'Web · Chrome / PWA'));
 return '<div class="header"><button class="iconbtn" data-nav="profile">‹</button><h1>Hakkında</h1><span></span></div>'
 +'<section class="about-hero"><img class="about-logo" src="/assets/brand/denge-wallet-192.png?v=20261230-edge-clean" alt="Denge logo"><h2>Denge</h2><p>Kolay Finans, Güzel Yaşam</p><div class="about-quote">“Finansal denge, daha özgür bir yaşam.”</div></section>'
 +'<section class="about-card"><div class="about-card-head"><span class="about-icon">'+api.sicon('info')+'</span><h3>Denge nedir?</h3></div><p>Denge; gelirlerini, giderlerini, hesaplarını, transferlerini, borçlarını ve finansal hedeflerini tek bir yerde yönetmek için tasarlanan kişisel finans uygulamasıdır.</p></section>'
 +'<section class="about-card"><div class="about-owner"><div class="about-owner-mark">İS</div><div><b>İbrahim Soylu</b><span>Kurucu · Proje Sahibi · Tasarım & Geliştirme</span></div></div></section>'
 +'<section class="about-card"><div class="about-card-head"><span class="about-icon">'+api.sicon('chart')+'</span><h3>Proje Kimliği</h3></div><div class="about-table"><div class="about-line"><span>Proje</span><b>Denge</b></div><div class="about-line"><span>Proje sahibi</span><b>İbrahim Soylu</b></div><div class="about-line"><span>Ürün</span><b>Kişisel Finans Yönetimi</b></div><div class="about-line"><span>Sürüm</span><b>'+api.esc(appVersion)+'</b></div><div class="about-line"><span>Platform</span><b>'+api.esc(platformLabel)+'</b></div></div></section>'
 +(nativeVersion==='1.3.1'?'<section class="about-card about-changelog"><div class="about-card-head"><span class="about-icon">'+api.sicon('info')+'</span><h3>Bu sürümde · 1.3.1</h3></div><div class="about-table"><div class="about-line"><span>Performans</span><b>Ekran kabuğu render sırasında korunur.</b></div><div class="about-line"><span>Güvenlik</span><b>Release R8 ve kaynak küçültme etkin.</b></div><div class="about-line"><span>Hatırlatmalar</span><b>Finans takvimi yeniden başlatma sonrası kurulur.</b></div><div class="about-line"><span>Çevrimdışı</span><b>Uygulama APK içindeki web paketiyle açılır.</b></div></div></section>':'') +'<section class="about-card"><div class="about-card-head"><span class="about-icon">'+api.sicon('rocket')+'</span><h3>Vizyon</h3></div><p><b>Finansı karmaşıklaştırmadan yönetilebilir hale getirmek.</b></p></section>'
 +'<section class="about-card"><div class="about-card-head"><span class="about-icon">'+api.sicon('shield')+'</span><h3>Veri & Gizlilik</h3></div><p>Finansal verilerin kontrolünün kullanıcıda kalması ve uygulamanın sade, güvenilir bir deneyim sunması hedeflenmektedir.</p></section>'
 +'<section class="about-card"><div class="about-card-head"><span class="about-icon">'+api.sicon('heart')+'</span><h3>Denge’nin Hikâyesi</h3></div><p>Bir fikirle başladı. Günlük gelir-gider takibini daha kolay, anlaşılır ve kişisel hale getirmek için geliştiriliyor.</p></section>'
 +'<div class="about-footer"><img src="/assets/brand/denge-wallet-192.png?v=20261230-edge-clean" alt=""><br><b>Denge</b><br>Kolay Finans, Güzel Yaşam<br><br>© 2026 İbrahim Soylu<br>Denge projesi. Tüm hakları saklıdır.</div>';
}
function reminders(){
 api.data.reminders=Array.isArray(api.data.reminders)?api.data.reminders:[];
 const list=api.data.reminders.slice().sort((a,b)=>String(a.date||'').localeCompare(String(b.date||''))).map(r=>{
  const active=r.active!==false,info=api.reminderNextInfo(r);
  return '<div class="reminder-card '+(active?'':'paused')+'"><span class="reminder-icon">'+api.sicon('bell')+'</span><div class="reminder-main"><b>'+api.esc(r.title||'Ödeme hatırlatması')+'</b><small>'+api.esc(r.repeatMonthly?'Her ay':'Tek sefer')+' · '+api.esc(r.time||'09:00')+' · '+(Number(r.daysBefore)===0?'Aynı gün':Number(r.daysBefore)+' gün önce')+'</small><span class="reminder-due">'+(active?'Sonraki tarih: '+api.esc(info.date)+' · '+api.esc(info.label):'Duraklatıldı')+(Number(r.amount)>0?' · '+api.money(r.amount):'')+'</span></div><div class="reminder-actions"><button type="button" class="reminder-action toggle" data-reminder-toggle="'+api.esc(String(r.id))+'" title="'+(active?'Duraklat':'Etkinleştir')+'">'+(active?api.sicon('pause'):api.sicon('play'))+'</button><button type="button" class="reminder-action" data-reminder-edit="'+api.esc(String(r.id))+'" title="Düzenle">'+api.sicon('edit')+'</button><button type="button" class="reminder-action delete" data-reminder-del="'+api.esc(String(r.id))+'" title="Sil">'+api.sicon('trash')+'</button></div></div>';
 }).join('');
 return api.header('Hatırlatmalar','profile')+'<div class="reminders-intro"><b>Ödeme ve özel günlerini unutma.</b><span>Android APK içinde yerel zamanlayıcı hatırlatmaları uygulama kapalıyken de kontrol eder. Web/PWA sürümünde arka plan bildirimi için ayrıca Push servisi gerekir.</span></div><button type="button" class="primary reminders-add" id="addReminder">+ Hatırlatma Ekle</button>'+(list||api.emptyState('bell','Henüz hatırlatma yok','Fatura, kira veya önemli ödeme tarihlerini ekleyebilirsin.','Hatırlatma Ekle','id="addReminderEmpty"'));
}
function recurring(embedded=false){
 api.data.recurring=Array.isArray(api.data.recurring)?api.data.recurring:[];
 const records=api.data.recurring;
 const activeExpenses=records.filter(r=>r&&r.active!==false&&r.type!=='income');
 const monthlyTotal=activeExpenses.reduce((sum,r)=>sum+(Number(r.amount)||0),0);
 const subscriptionCount=activeExpenses.filter(r=>r.recurringKind==='subscription').length;
 const fixedCount=activeExpenses.filter(r=>r.recurringKind==='fixed').length;
 const subscriptionRecordsCount=records.filter(r=>r.recurringKind==='subscription').length;
 const fixedRecordsCount=records.filter(r=>r.recurringKind==='fixed').length;
 const activeCount=records.filter(r=>r&&r.active!==false).length;
 const tabs=[['all','Tümü'],['subscription','Abonelikler'],['fixed','Sabit giderler'],['other','Diğer']];
 const counts={all:records.length,subscription:subscriptionRecordsCount,fixed:fixedRecordsCount,other:records.filter(r=>!['subscription','fixed'].includes(r.recurringKind)).length};
 const visible=records.filter(r=>api.recurringView==='all'||(api.recurringView==='other'?!['subscription','fixed'].includes(r.recurringKind):r.recurringKind===api.recurringView));
 const list=visible.length?visible.map(r=>{
   const amt=Number(r.amount)||0;
   const cls=r.type==='income'?'income':'expense';
   const isActive=r.active!==false;
   const nextPayment=isActive?api.recurringNextPaymentInfo(r):null;
   const kind=r.recurringKind==='subscription'?'Abonelik':r.recurringKind==='fixed'?'Sabit gider':'Diğer';
   const billingDates=[r.statementDay?'Fatura kesim: '+r.statementDay+'. gün':'',r.paymentDueDay?'Son ödeme: '+r.paymentDueDay+'. gün':''].filter(Boolean).join(' · ');
   const dueSoon=isActive&&r.type!=='income'&&nextPayment&&nextPayment.days<=1;
   const dueToday=dueSoon&&nextPayment.days===0;
   return '<div class="recurring-card '+(isActive?'':'recurring-paused')+(dueToday?' recurring-due-today':'')+'" data-recurring-id="'+api.esc(String(r.id))+'"><span class="rc-icon" aria-hidden="true">'+api.getCategoryIcon(r.category)+'</span><div class="rc-main"><b>'+api.esc(r.name||'İşlem')+' <span class="recurring-badge">'+api.esc(kind)+'</span></b><small>'+api.esc(r.category||'')+' · Her ayın '+api.esc(String(r.dayOfMonth||1))+'. günü · '+api.esc(r.account||'')+'</small>'+(billingDates?'<small class="rc-billing-dates">'+api.esc(billingDates)+'</small>':'')+'<span class="rc-status '+(isActive?'active':'paused')+'">'+(isActive?'Aktif':'Duraklatıldı')+'</span>'+(isActive?'<span class="rc-next"><b>Sonraki ödeme:</b> '+api.esc(nextPayment.dateLabel)+' <em>'+api.esc(nextPayment.countdown)+'</em></span>':'<span class="rc-next paused">Ödeme takvimi duraklatıldı</span>')+'</div><span class="rc-amt '+cls+'">'+(r.type==='income'?'+':'-')+api.money(Math.abs(amt))+'</span><div class="rc-actions">'+(dueSoon?'<button type="button" class="rc-action pay primary" data-recurring-pay="'+api.esc(String(r.id))+'" aria-label="Öde" title="Öde">Öde</button>':'')+'<button type="button" class="rc-action toggle" data-recurring-toggle="'+api.esc(String(r.id))+'" aria-label="'+(isActive?'Duraklat':'Etkinleştir')+'" title="'+(isActive?'Duraklat':'Etkinleştir')+'">'+(isActive?api.sicon('pause'):api.sicon('play'))+'</button><button type="button" class="rc-action edit" data-recurring-edit="'+api.esc(String(r.id))+'" aria-label="Düzenle" title="Düzenle">'+api.sicon('edit')+'</button><button type="button" class="rc-action delete" data-recurring-del="'+api.esc(String(r.id))+'" aria-label="Sil" title="Sil">'+api.sicon('trash')+'</button></div></div>';
 }).join(''):api.emptyState('calendar',records.length?'Bu grupta kayıt yok':'Tekrarlayan işlem yok',records.length?'Başka bir görünüm seçebilir veya yeni kayıt ekleyebilirsin.':'Maaş, kira ve abonelik gibi düzenli işlemlerini ekle; ödeme günü geldiğinde mevcut sistem otomatik kaydeder.',records.length?null:'Ekle',records.length?null:'id="addRecurringEmpty"');
 const tabsHtml=tabs.map(([key,label])=>'<button type="button" class="recurring-filter '+(api.recurringView===key?'active':'')+'" data-recurring-view="'+key+'">'+label+' <span>'+counts[key]+'</span></button>').join('');
 return (embedded?'':api.header('Düzenli Ödemeler','profile'))
  +'<div class="recurring-overview"><div class="recurring-overview-main"><small>Aylık tekrarlayan gider</small><strong>'+api.money(monthlyTotal)+'</strong><span>Yıllık tahmini: '+api.money(monthlyTotal*12)+'</span></div><div class="recurring-overview-stats"><div><b>'+activeCount+'</b><small>Aktif kayıt</small></div><div><b>'+subscriptionCount+'</b><small>Abonelik</small></div><div><b>'+fixedCount+'</b><small>Sabit gider</small></div></div></div>'
  +'<div class="recurring-pending-setting"><label for="recurringPendingDays">Bekleyenlere aktarım zamanı</label><select id="recurringPendingDays" class="field"><option value="1" '+(Number(api.data.settings?.recurringPendingDays)===3?'':'selected')+'>1 gün önce</option><option value="3" '+(Number(api.data.settings?.recurringPendingDays)===3?'selected':'')+'>3 gün önce</option></select><small>Ödeme vadesi yaklaşınca gider, Bekleyen İşlemler listesine otomatik eklenir. Ödeme onaylanana kadar hesap bakiyen değişmez.</small></div>'
  +'<div class="recurring-toolbar"><div class="recurring-filters">'+tabsHtml+'</div><button type="button" class="primary" id="addRecurring">+ Ekle</button></div>'
  +(records.some(r=>!r.recurringKind)?'<div class="recurring-classify-note">Önceden eklediğin tekrarlayan kayıtlar korunuyor. Abonelik veya sabit gider olarak sınıflandırmak için kaydı düzenleyebilirsin.</div>':'')
  +list;
}
  return { about, reminders, recurring };
}
