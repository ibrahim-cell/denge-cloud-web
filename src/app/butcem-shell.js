// Bütçem-style navigation shell for Denge's existing finance runtime.
// This module is presentation-only: it never reads or writes financial records.
const ICONS = {
 home:'<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
 accounts:'<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M3 9h18M7 14h3"/>',
 transactions:'<path d="M6 7h12M6 12h12M6 17h7"/><path d="m16 16 2 2 3-3"/>',
 reconciliation:'<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M7 9h10M7 13h5m3 2 2 2 3-4"/>',
 analytics:'<path d="M4 20V5M4 20h17"/><rect x="8" y="12" width="3" height="6" rx="1"/><rect x="14" y="8" width="3" height="10" rx="1"/>',
 more:'<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
 bell:'<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/>',
 settings:'<circle cx="12" cy="12" r="3"/><path d="m19 13 2 1-2 4-2-1-2 1v2H9v-2l-2-1-2 1-2-4 2-1v-2l-2-1 2-4 2 1 2-1V4h6v2l2 1 2-1 2 4-2 1z"/>',
 budget:'<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8 9h8M8 13h8M8 17h4"/>',
 debt:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18M8 15h3"/>',
 networth:'<path d="M4 19V5M4 19h17M7 15l4-5 3 2 6-7"/><path d="M16 5h4v4"/>',
 calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18M8 14h3m-3 3h6"/>',
 categories:'<path d="m12 3 9 9-9 9-9-9z"/><circle cx="12" cy="12" r="2"/>',
 backup:'<path d="M12 3v12m-5-5 5 5 5-5M4 18v3h16v-3"/>',
 profile:'<circle cx="12" cy="8" r="3.2"/><path d="M5 20a7 7 0 0 1 14 0"/>',
 archive:'<rect x="3" y="4" width="18" height="5" rx="1"/><path d="M5 9v11h14V9m-9 4h4"/>',
 };
const ITEMS = [
 ['home','Genel Bakış','Ana sayfa'],['accounts','Hesaplar','Hesaplar'],['transactions','İşlemler','İşlemler'],
 ['mutabakat','Mutabakat','Mutabakat'],['analysis','Analiz','Analiz'],
 ['budget','Bütçeler','Bütçe'],['debtOverview','Borç / Alacak','Borçlar'],['creditCenter','Kredi Merkezi','Kredi'],
 ['networth','Net Varlık','Net Varlık'],['recurring','Düzenli İşlemler','Düzenli'],['reminders','Hatırlatmalar','Hatırlatma'],
 ['notificationCenter','Bildirimler','Bildirimler'],['profile','Profil','Profil'],['categories','Kategoriler','Kategoriler'],
 ['backup','Yedekleme','Yedek'],['settings','Ayarlar','Ayarlar'],['about','Hakkında','Hakkında']
];
const PATHS = {
 home:'/dashboard',accounts:'/dashboard/accounts',transactions:'/dashboard/transactions',mutabakat:'/dashboard/mutabakat',
 analysis:'/dashboard/analytics',budget:'/dashboard/budgets',debtOverview:'/dashboard/debts',creditCenter:'/dashboard/debts',
 networth:'/dashboard/net-worth',recurring:'/dashboard/recurring',reminders:'/dashboard/recurring',
 notificationCenter:'/dashboard/notifications',categories:'/dashboard/settings',backup:'/dashboard/backup',
 settings:'/dashboard/settings',profile:'/dashboard/settings',about:'/dashboard/settings'
};
function icon(name){return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(ICONS[name]||ICONS.more)+'</svg>'}
function navButton(key,label,active,desktop=false){
 return '<button type="button" class="premium-nav-link '+(active?'active':'')+'" data-nav="'+key+'" aria-current="'+(active?'page':'false')+'"><span class="nav-icon-wrap">'+icon(key==='home'?'home':key==='accounts'?'accounts':key==='transactions'?'transactions':key==='mutabakat'?'reconciliation':key==='analysis'?'analytics':key==='budget'?'budget':key==='debtOverview'||key==='creditCenter'?'debt':key==='networth'?'networth':key==='recurring'||key==='reminders'?'calendar':key==='notificationCenter'?'bell':key==='categories'?'categories':key==='backup'?'backup':key==='settings'?'settings':key==='profile'?'profile':'archive')+'</span><span class="premium-nav-label">'+label+'</span></button>';
}
export function buildButcemShell({content,page,unreadCount=0,profileName='Denge Kullanıcısı',quickAdd=''}) {
 const active=page==='notificationPreferences'||page==='notificationHistory'?'settings':page;
 const main=[['home','Genel Bakış'],['accounts','Hesaplar'],['transactions','İşlemler'],['mutabakat','Mutabakat'],['analysis','Analiz']];
 const planning=[['budget','Bütçeler'],['debtOverview','Borç / Alacak'],['creditCenter','Kredi Merkezi'],['networth','Net Varlık'],['recurring','Düzenli İşlemler'],['reminders','Hatırlatmalar']];
 const tools=[['notificationCenter','Bildirimler'],['profile','Profil'],['categories','Kategoriler'],['backup','Yedekleme'],['settings','Ayarlar'],['about','Hakkında']];
 const menu=[main[4],...planning,...tools];
 const desktopGroup=(title,items)=>'<div class="premium-nav-section">'+title+'</div><nav class="premium-nav">'+items.map(([k,l])=>navButton(k,l,active===k,true)).join('')+'</nav>';
 const mobileMenu=menu.map(([k,l])=>'<button type="button" data-nav="'+k+'" class="premium-more-link"><span class="nav-icon-wrap">'+icon(k==='budget'?'budget':k==='debtOverview'||k==='creditCenter'?'debt':k==='networth'?'networth':k==='recurring'||k==='reminders'?'calendar':k==='notificationCenter'?'bell':k==='analysis'?'analytics':k==='categories'?'categories':k==='backup'?'backup':k==='settings'?'settings':k==='profile'?'profile':'archive')+'</span>'+l+'</button>').join('');
 const logo='<span class="premium-brand-mark"><img src="./assets/brand/denge-icon-48.png" alt=""></span><span class="premium-brand-copy"><strong>Denge</strong><small>Kolay Finans, Güzel Yaşam</small></span>';
 const initials=String(profileName||'D').trim().slice(0,1).toLocaleUpperCase('tr-TR');
 return '<div class="premium-dashboard app has-quick-add">'+
 '<aside class="premium-sidebar"><div class="premium-sidebar-head"><div class="premium-brand">'+logo+'</div></div>'+
 '<div class="premium-sidebar-scroll">'+desktopGroup('ANA MENÜ',main)+desktopGroup('FİNANS YÖNETİMİ',planning)+desktopGroup('ARAÇLAR',tools)+'</div>'+
 '<div class="premium-sidebar-bottom"><div class="premium-user"><span class="premium-user-avatar">'+initials+'</span><span class="premium-user-copy"><strong>'+profileName+'</strong><small>Kişisel finans alanı</small></span></div></div></aside>'+
 '<header class="premium-mobile-topbar"><div class="premium-mobile-topbar-left"><div class="premium-brand">'+logo+'</div></div><div class="premium-mobile-topbar-right"><button type="button" class="premium-icon-button" data-nav="notificationCenter" aria-label="Bildirimler">'+icon('bell')+(unreadCount?'<i>'+Math.min(99,unreadCount)+'</i>':'')+'</button><button type="button" class="premium-icon-button" data-nav="settings" aria-label="Ayarlar">'+icon('settings')+'</button><button type="button" class="premium-mobile-avatar" data-nav="profile" aria-label="Profil">'+initials+'</button></div></header>'+
 '<main class="premium-main dashboard-route-content"><div class="premium-content-inner">'+content+'</div></main>'+
 '<nav class="premium-mobile-nav" aria-label="Ana navigasyon">'+main.slice(0,4).map(([k,l])=>'<button type="button" class="navitem '+(active===k?'selected':'')+'" data-nav="'+k+'"><span>'+icon(k==='mutabakat'?'reconciliation':k)+'</span><small>'+({home:'Ana sayfa',accounts:'Hesaplar',transactions:'İşlemler',mutabakat:'Mutabakat'}[k])+'</small></button>').join('')+
 '<button type="button" data-more-toggle class="'+(menu.some(([k])=>active===k)?'selected':'')+'"><span>'+icon('more')+'</span><small>Daha Fazla</small></button></nav>'+
 '<div class="premium-more-root mobile-more-root" id="premiumMoreRoot"><button class="premium-more-backdrop mobile-more-backdrop" type="button" data-more-close aria-label="Menüyü kapat"></button><section class="premium-more-sheet mobile-more-sheet" role="dialog" aria-modal="true" aria-label="Daha Fazla"><div class="premium-more-handle mobile-more-handle"></div><header><div><span>MENÜ</span><h2>Daha Fazla</h2></div><button type="button" data-more-close aria-label="Kapat">×</button></header><nav class="mobile-more-grid">'+mobileMenu+'</nav></section></div>'+quickAdd+'</div>';
}
export function bindButcemShell(){
 const root=document.getElementById('premiumMoreRoot');
 const setOpen=open=>{root?.classList.toggle('is-open',open);document.body.style.overflow=open?'hidden':''};
 document.querySelectorAll('[data-more-toggle]').forEach(button=>button.onclick=()=>setOpen(!root?.classList.contains('is-open')));
 document.querySelectorAll('[data-more-close]').forEach(button=>button.onclick=()=>setOpen(false));
 document.querySelectorAll('.premium-more-link').forEach(button=>{if(button.dataset.moreBound==='1')return;button.dataset.moreBound='1';button.addEventListener('click',()=>setOpen(false))});

}
