/* Denge PWA update center — release metadata is served by version.json. */
(function(){
'use strict';
const APP_VERSION='1.1.5';
const META_URL='./version.json';
const DISMISSED_KEY='denge-update-dismissed-version-v1';
const SEEN_KEY='denge-update-seen-version-v1';
let registration=null,metadata=null,modalOpen=false,reloadOnControllerChange=false;
const tr=navigator.language&&navigator.language.toLowerCase().startsWith('tr');
const copy={
 title:tr?'Denge güncellendi':'Denge updated',
 subtitle:tr?'Yeni özellikler ve iyileştirmeler hazır.':'New features and improvements are ready.',
 update:tr?'Şimdi Güncelle':'Update now',
 later:tr?'Daha sonra':'Later',
 whatsNew:tr?'Yenilikler ve Güncellemeler':'What’s new & updates',
 check:tr?'Güncellemeleri kontrol et':'Check for updates',
 current:tr?'Güncel sürüm':'Current version',
 version:tr?'Sürüm':'Version',
 noUpdate:tr?'Denge güncel. Yeni bir sürüm bulunamadı.':'Denge is up to date. No new version found.',
 offline:tr?'Güncelleme kontrol edilemedi. İnternet bağlantını kontrol et.':'Could not check for updates. Check your connection.',
 close:tr?'Kapat':'Close',
 required:tr?'Bu sürüm önemli bir düzeltme içeriyor. Devam etmek için güncelle.':'This release contains an important fix. Update to continue.'
};
function compare(a,b){const aa=String(a||'0').split('.').map(Number),bb=String(b||'0').split('.').map(Number);for(let i=0;i<3;i++){const x=aa[i]||0,y=bb[i]||0;if(x>y)return 1;if(x<y)return -1;}return 0;}
function safe(v){return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function addStyles(){if(document.getElementById('denge-update-style'))return;const s=document.createElement('style');s.id='denge-update-style';s.textContent=`
#denge-update-entry{display:flex;align-items:center;gap:12px;width:100%;margin:12px 0 0;padding:14px 15px;border:1px solid #e6e2ff;border-radius:18px;background:linear-gradient(135deg,#f0edff,#f4fbf7);color:#26243d;text-align:left;font:inherit;cursor:pointer}
#denge-update-entry .du-icon{width:38px;height:38px;display:grid;place-items:center;border-radius:13px;background:#e2ddff;color:#6658e9;font-size:20px;flex:none}
#denge-update-entry b{display:block;font-size:13px}#denge-update-entry small{display:block;margin-top:3px;color:#81869a;font-size:11px}
#denge-update-entry .du-chevron{margin-left:auto;color:#8175e8;font-size:22px}
#denge-update-modal{position:fixed;inset:0;z-index:10050;display:flex;align-items:center;justify-content:center;padding:20px;background:#11132675;backdrop-filter:blur(7px)}
#denge-update-modal .du-card{width:min(100%,390px);max-height:min(82vh,680px);overflow:auto;padding:22px;border-radius:26px;background:#fff;color:#20243a;box-shadow:0 24px 80px #0003}
#denge-update-modal .du-head{display:flex;align-items:center;gap:12px;margin-bottom:17px}
#denge-update-modal .du-logo{width:48px;height:48px;border-radius:16px;background:#efecff;display:grid;place-items:center;color:#6758ef;font-size:23px}
#denge-update-modal h2{font-size:20px;margin:0 0 4px;font-weight:850}
#denge-update-modal .du-sub{font-size:12px;color:#858b9b;margin:0;line-height:1.5}
#denge-update-modal .du-version{display:inline-block;padding:6px 10px;border-radius:10px;background:#f1efff;color:#6558df;font-size:11px;font-weight:800;margin:3px 0 14px}
#denge-update-modal .du-notes{display:grid;gap:9px;margin:0 0 18px;padding:0;list-style:none}
#denge-update-modal .du-notes li{display:flex;gap:9px;font-size:13px;line-height:1.45;color:#50566a}
#denge-update-modal .du-notes li:before{content:'✓';display:grid;place-items:center;width:20px;height:20px;flex:none;border-radius:7px;background:#e8f8ef;color:#159866;font-weight:900}
#denge-update-modal .du-actions{display:grid;gap:8px}
#denge-update-modal button{width:100%;padding:13px;border:0;border-radius:15px;font:inherit;font-size:13px;font-weight:800;cursor:pointer}
#denge-update-modal .du-primary{background:linear-gradient(135deg,#6758ef,#8976f5);color:#fff;box-shadow:0 8px 18px #6758ef25}
#denge-update-modal .du-secondary{background:#f2f1f7;color:#6b7082}
#denge-update-modal .du-status{font-size:11px;color:#858b9b;line-height:1.45;margin:10px 0 0;text-align:center}
.dark #denge-update-entry{background:linear-gradient(135deg,#24203e,#1a3029);border-color:#383255;color:#f1efff}
.dark #denge-update-entry .du-icon{background:#332d55;color:#b4a8ff}
.dark #denge-update-modal .du-card{background:#191b29;color:#f1efff}
.dark #denge-update-modal .du-sub,.dark #denge-update-modal .du-notes li,.dark #denge-update-modal .du-status{color:#aab0c3}
.dark #denge-update-modal .du-version{background:#302b4b;color:#b6aaff}
.dark #denge-update-modal .du-secondary{background:#292c3c;color:#d0d4e1}
@media(prefers-reduced-motion:no-preference){#denge-update-modal .du-card{animation:du-enter .2s ease-out}@keyframes du-enter{from{transform:translateY(12px);opacity:0}to{transform:none;opacity:1}}}
`;document.head.appendChild(s);}
function getMeta(){return fetch(META_URL,{cache:'no-store',headers:{'Cache-Control':'no-cache'}}).then(r=>{if(!r.ok)throw Error('metadata');return r.json();}).then(v=>{metadata=v;return v;});}
function closeModal(){const el=document.getElementById('denge-update-modal');if(el)el.remove();modalOpen=false;}
function showModal({available=false,force=false,notes=null,status='',checkButton=false}={}){
 addStyles();closeModal();modalOpen=true;
 const m=metadata||{version:APP_VERSION,notes:[]};
 const list=(notes||m.notes||[]).map(n=>'<li>'+safe(n)+'</li>').join('');
 const title=available?copy.title:copy.whatsNew;
 const ver=available?(m.version||APP_VERSION):APP_VERSION;
 const action=available?copy.update:(checkButton?copy.check:copy.close);
 const html='<div id="denge-update-modal" role="dialog" aria-modal="true" aria-labelledby="du-title"><div class="du-card"><div class="du-head"><div class="du-logo" aria-hidden="true">↻</div><div><h2 id="du-title">'+safe(title)+'</h2><p class="du-sub">'+safe(available?copy.subtitle:(m.summary||copy.current))+'</p></div></div><span class="du-version">'+safe(copy.version+' '+ver)+'</span><ul class="du-notes">'+(list||'<li>'+safe(copy.noUpdate)+'</li>')+'</ul><div class="du-actions">'+(available?'<button class="du-primary" id="du-update">'+safe(action)+'</button>':(checkButton?'<button class="du-primary" id="du-check">'+safe(action)+'</button>':'<button class="du-secondary" id="du-close">'+safe(action)+'</button>'))+(available&&!force?'<button class="du-secondary" id="du-later">'+safe(copy.later)+'</button>':(!force?'<button class="du-secondary" id="du-close2">'+safe(copy.close)+'</button>':''))+'</div><p class="du-status" id="du-status">'+safe(status||(force?copy.required:''))+'</p></div></div>';
 document.body.insertAdjacentHTML('beforeend',html);
 const root=document.getElementById('denge-update-modal');
 root.addEventListener('click',e=>{if(e.target===root&&!force)closeModal();});
 const close=document.getElementById('du-close')||document.getElementById('du-close2');if(close)close.onclick=closeModal;
 const later=document.getElementById('du-later');if(later)later.onclick=()=>{try{localStorage.setItem(DISMISSED_KEY,m.version||'');}catch(_){}closeModal();};
 const update=document.getElementById('du-update');if(update)update.onclick=applyUpdate;
 const check=document.getElementById('du-check');if(check)check.onclick=checkNow;
}
function showAvailable(force=false){if(!metadata)return;const version=metadata.version||APP_VERSION;let dismissed='';try{dismissed=localStorage.getItem(DISMISSED_KEY)||'';}catch(_){}if(!force&&dismissed===version)return;showModal({available:true,force,notes:metadata.notes});try{localStorage.setItem(SEEN_KEY,version);}catch(_){}}
async function checkNow(){const status=document.getElementById('du-status');if(status)status.textContent=copy.check;try{const m=await getMeta();if(compare(m.version,APP_VERSION)>0){showAvailable(!!m.required);}else{showModal({available:false,checkButton:false,status:copy.noUpdate,notes:m.notes});}}catch(_){showModal({available:false,checkButton:false,status:copy.offline,notes:[]});}}
async function applyUpdate(){const button=document.getElementById('du-update'),status=document.getElementById('du-status');if(button){button.disabled=true;button.textContent=tr?'Güncelleme hazırlanıyor…':'Preparing update…';}if(status)status.textContent=tr?'Yeni sürüm yükleniyor. Uygulama yeniden açılacak.':'Installing the update. The app will reopen.';
 try{if(!registration&&'serviceWorker'inavigator)registration=await navigator.serviceWorker.getRegistration();if(registration){await registration.update();if(registration.waiting){reloadOnControllerChange=true;registration.waiting.postMessage({type:'SKIP_WAITING'});return;}}}catch(e){console.warn('Denge update:',e);}
 // If the server is already updated but no waiting worker exists, reload through network-first navigation.
 location.reload();
}
function injectAboutEntry(){
 const footer=document.querySelector('.about-footer');if(!footer||document.getElementById('denge-update-entry'))return;
 const b=document.createElement('button');b.id='denge-update-entry';b.type='button';b.innerHTML='<span class="du-icon" aria-hidden="true">↻</span><span><b>'+safe(copy.whatsNew)+'</b><small>'+safe(copy.current)+' · '+APP_VERSION+'</small></span><span class="du-chevron" aria-hidden="true">›</span>';
 b.onclick=()=>showModal({available:false,notes:(metadata&&metadata.notes)||[],checkButton:true});
 footer.insertAdjacentElement('beforebegin',b);
}
function boot(){
 addStyles();
 if(!('serviceWorker'in navigator))return;
 navigator.serviceWorker.addEventListener('controllerchange',()=>{if(reloadOnControllerChange){reloadOnControllerChange=false;location.reload();}});
 navigator.serviceWorker.getRegistration().then(reg=>{registration=reg;if(reg){reg.update().catch(()=>{});if(reg.waiting)getMeta().then(()=>showAvailable(!!metadata.required)).catch(()=>{});reg.addEventListener('updatefound',()=>{const worker=reg.installing;if(!worker)return;worker.addEventListener('statechange',()=>{if(worker.state==='installed'&&navigator.serviceWorker.controller){registration=reg;getMeta().then(()=>showAvailable(!!metadata.required)).catch(()=>showModal({available:true,notes:[]}));}});}}).catch(()=>{});
 getMeta().then(m=>{if(compare(m.version,APP_VERSION)>0){const dismissed=(()=>{try{return localStorage.getItem(DISMISSED_KEY)||'';}catch(_){return '';}})();if(m.required||dismissed!==m.version){setTimeout(()=>{if(!modalOpen&&!document.querySelector('input:focus,textarea:focus,select:focus'))showAvailable(!!m.required);},1800);}}).catch(()=>{});
 const observer=new MutationObserver(injectAboutEntry);observer.observe(document.body,{childList:true,subtree:true});injectAboutEntry();
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'){if(registration)registration.update().catch(()=>{});getMeta().then(m=>{if(compare(m.version,APP_VERSION)>0)showAvailable(!!m.required);}).catch(()=>{});}});
 window.DengeUpdates={open:()=>metadata?showModal({available:false,notes:metadata.notes,checkButton:true}):getMeta().then(m=>showModal({available:false,notes:m.notes,checkButton:true})),check:checkNow,version:APP_VERSION};
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})();