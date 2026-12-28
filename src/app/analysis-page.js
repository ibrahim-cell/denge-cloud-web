// Lazy-loaded analytics screen. Shared state is supplied by the application runtime.
export function createAnalysisPage({ state, getData, creditRound, currentMonth, esc, localDateISO, money }) {
function analysis(){
 const ym=/^\d{4}-\d{2}$/.test(state.analysisMonth)?state.analysisMonth:currentMonth(),year=Number(ym.slice(0,4));
 const key=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
 const dt=k=>new Date(String(k)+'T12:00:00');
 const day=(k,n)=>{const d=dt(k);d.setDate(d.getDate()+n);return key(d)};
 const month=(k,n)=>{const p=k.split('-').map(Number),d=new Date(p[0],p[1]-1+n,1);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')};
 const monday=k=>{const d=dt(k);d.setDate(d.getDate()-((d.getDay()+6)%7));return key(d)};
 if(!/^\d{4}-\d{2}-\d{2}$/.test(state.reportWeekStart||''))state.reportWeekStart=monday(localDateISO());
 const ws=monday(state.reportWeekStart),we=day(ws,6);
 const monthName=k=>{const p=k.split('-');return new Intl.DateTimeFormat('tr-TR',{month:'long',year:'numeric'}).format(new Date(+p[0],+p[1]-1,1))};
 const dateText=k=>new Intl.DateTimeFormat('tr-TR',{day:'2-digit',month:'short'}).format(dt(k));
 const metrics=(from,to)=>{
  const all=(getData().transactions||[]).filter(t=>{const d=String(t.date||'').slice(0,10);return d>=from&&d<=to});
  const tx=all.filter(t=>t.type!=='transfer'&&t.type!=='debt'&&Number(t.amount||0)!==0);
  const refundTx=tx.filter(t=>t.type==='refund'&&Number(t.amount||0)>0);
  const incomeTx=tx.filter(t=>t.type==='income'&&!t.isRefund&&Number(t.amount||0)>0),grossExpenseTx=tx.filter(t=>t.type==='expense'&&Number(t.amount||0)<0);
  const refundTotal=refundTx.reduce((a,t)=>a+Number(t.amount||0),0);
  const expenseGross=-grossExpenseTx.reduce((a,t)=>a+Number(t.amount||0),0);
  const income=creditRound(incomeTx.reduce((a,t)=>a+Number(t.amount||0),0)),expense=creditRound(Math.max(0,expenseGross-refundTotal));
  const expenseTx=grossExpenseTx.concat(refundTx);
  const principalTx=all.filter(t=>t.creditPaymentKind==='loanPrincipal'),cardTx=all.filter(t=>t.creditPaymentKind==='card');
  const principal=creditRound(principalTx.reduce((a,t)=>a+Math.abs(Number(t.amount)||0),0)),cardPay=creditRound(cardTx.reduce((a,t)=>a+Math.abs(Number(t.transferAmount)||0),0));
  return {income,expense,net:creditRound(income-expense),incomeTx,expenseTx,tx,principalTx,cardTx,principal,cardPay,count:tx.length};
 };
 const range=state.reportPeriod==='year'?{a:year+'-01-01',b:year+'-12-31'}:state.reportPeriod==='week'?{a:ws,b:we}:{a:ym+'-01',b:ym+'-'+String(new Date(year,+ym.slice(5,7),0).getDate()).padStart(2,'0')};
 const active=metrics(range.a,range.b);
 const priorRange=state.reportPeriod==='year'?{a:(year-1)+'-01-01',b:(year-1)+'-12-31'}:state.reportPeriod==='week'?{a:day(ws,-7),b:day(we,-7)}:(()=>{const k=month(ym,-1),p=k.split('-').map(Number);return {a:k+'-01',b:k+'-'+String(new Date(p[0],p[1],0).getDate()).padStart(2,'0')}})();
 const prior=metrics(priorRange.a,priorRange.b);
 const summarize=(tx,isExpense=false)=>{const grouped=tx.reduce((a,t)=>{const k=t.category||'Diğer';if(!a[k])a[k]={amount:0,count:0,tx:[]};a[k].amount+=(isExpense&&t.type==='refund'?-1:1)*Math.abs(Number(t.amount)||0);a[k].count++;a[k].tx.push(t);return a},{});return Object.entries(grouped).map(([category,v])=>({category,amount:creditRound(Math.max(0,v.amount)),count:v.count,tx:v.tx})).filter(x=>x.amount>0).sort((a,b)=>b.amount-a.amount)};
 const incomes=summarize(active.incomeTx),expenses=summarize(active.expenseTx,true);
 const colors=['#6d5dfc','#ef6b77','#55c7a0','#f1b55b','#7b9cf5','#d48bdc','#6bc4d4','#9d8af2','#d88f5c','#4da9a0'];
 const total=state.analysisMode==='income'?active.income:state.analysisMode==='expense'?active.expense:active.net;
 const modeLabel=state.analysisMode==='income'?'Gelir kaynakları':state.analysisMode==='expense'?'Gider kategorileri':'Gelir / gider dengesi';
 const amountClass=state.analysisMode==='income'?'income':state.analysisMode==='expense'||total<0?'expense':'income';
 const visual=state.analysisMode==='income'?incomes.map(x=>({name:x.category,value:x.amount})):state.analysisMode==='expense'?expenses.map(x=>({name:x.category,value:x.amount})):[{name:'Gelir',value:active.income},{name:'Gider',value:active.expense}].filter(x=>x.value>0);
 const visualTotal=visual.reduce((a,x)=>a+x.value,0);let angle=0;
 const gradient=visual.length?'conic-gradient('+visual.map((x,i)=>{const deg=visualTotal?x.value/visualTotal*360:0,p=colors[i%colors.length]+' '+angle+'deg '+(angle+deg)+'deg';angle+=deg;return p}).join(',')+')':'conic-gradient(#343748 0 360deg)';
 const centerValue=state.analysisMode==='net'?(active.income?Math.round(active.expense/active.income*100)+'%':'—'):String(state.analysisMode==='income'?incomes.length:expenses.length);
 const centerLabel=state.analysisMode==='net'?'Gider / gelir':state.analysisMode==='income'?'kaynak':'kategori';
 const legend=visual.map((x,i)=>'<div class="analysis-legend-row"><i class="analysis-dot" style="background:'+colors[i%colors.length]+'"></i><span>'+esc(x.name)+'</span><b>'+money(x.value)+'</b><small>'+Math.round(x.value/(visualTotal||1)*100)+'%</small></div>').join('');
 const categoryList=(rows,type,sum)=>{
  if(!rows.length)return '<div class="ios-category-empty">Bu dönemde '+(type==='income'?'gelir':'gider')+' kaydı bulunmuyor.</div>';
  const shown=rows.slice(0,6),rest=rows.slice(6),other=rest.reduce((v,r)=>v+r.amount,0);
  const chartRows=other>0?[...shown,{category:'Diğer',amount:other,count:rest.reduce((v,r)=>v+r.count,0),isOther:true}]:shown;
  return '<div class="ios-category-list">'+chartRows.map((row,index)=>{
   const share=sum?row.amount/sum*100:0,color=colors[index%colors.length];
   const inner='<span class="ios-category-color" style="background:'+color+'"></span><span class="ios-category-main"><span class="ios-category-heading"><b>'+esc(row.category)+'</b><small>'+row.count+' işlem · %'+share.toLocaleString('tr-TR',{maximumFractionDigits:1})+'</small></span><span class="ios-category-track"><i style="width:'+Math.min(100,share)+'%;background:'+color+'"></i></span></span><strong>'+money(row.amount)+'</strong>';
   return row.isOther?'<div class="ios-category-row is-other">'+inner+'</div>':'<button class="ios-category-row" type="button" data-report-category="'+esc(row.category)+'" data-report-type="'+type+'">'+inner+'<span class="ios-category-chevron">›</span></button>';
  }).join('')+'</div>';
 };
 const drillRows=state.reportDrilldown?(state.reportDrilldown.type==='income'?incomes:expenses):[],drill=drillRows.find(x=>x.category===state.reportDrilldown?.category);
 const drillHtml=drill?'<section class="report-drilldown"><div class="report-drilldown-head"><div><b>'+esc(drill.category)+'</b><small>'+(state.reportDrilldown.type==='income'?'Gelir':'Gider')+' işlemleri · '+drill.count+' kayıt</small></div><strong>'+money(drill.amount)+'</strong><button type="button" data-report-close>×</button></div><div>'+drill.tx.slice().sort((a,b)=>String(b.date||'').localeCompare(String(a.date||''))).map(t=>'<button class="report-detail-row" type="button" data-detail="'+esc(String(t.id))+'"><span><b>'+esc(t.name||t.category||'İşlem')+'</b><small>'+dateText(String(t.date||'').slice(0,10))+' · '+esc(t.account||'Hesap belirtilmedi')+'</small></span><strong class="'+(Number(t.amount)>0?'income':'expense')+'">'+money(Math.abs(Number(t.amount)||0))+'</strong><span>›</span></button>').join('')+'</div></section>':'';
 const monthMetrics=k=>{const p=k.split('-').map(Number);return metrics(k+'-01',k+'-'+String(new Date(p[0],p[1],0).getDate()).padStart(2,'0'))};
 const keys=state.reportPeriod==='year'?Array.from({length:12},(_,i)=>year+'-'+String(i+1).padStart(2,'0')):Array.from({length:6},(_,i)=>month(ym,i-5));
 const trend=state.reportPeriod==='week'?Array.from({length:7},(_,i)=>{const k=day(ws,i),m=metrics(k,k);return {label:['Pzt','Sal','Çar','Per','Cum','Cmt','Paz'][i],income:m.income,expense:m.expense}}):keys.map(k=>{const m=monthMetrics(k);return {label:k.slice(5,7)+'.'+k.slice(2,4),income:m.income,expense:m.expense}});
 const maxTrend=Math.max(1,...trend.flatMap(x=>[x.income,x.expense]));
 const chartWidth=360,chartTop=14,chartBottom=132,chartHeight=chartBottom-chartTop,groupWidth=chartWidth/trend.length,barWidth=Math.min(13,groupWidth*.22);
 const gridLines=[0,.33,.66,1].map(ratio=>{const y=chartBottom-ratio*chartHeight;return '<line x1="8" y1="'+y.toFixed(1)+'" x2="352" y2="'+y.toFixed(1)+'" class="ios-chart-grid"/>'}).join('');
 const trendBars=trend.map((x,i)=>{
  const center=groupWidth*(i+.5),incomeHeight=Math.max(x.income>0?2:0,x.income/maxTrend*chartHeight),expenseHeight=Math.max(x.expense>0?2:0,x.expense/maxTrend*chartHeight);
  const incomeY=chartBottom-incomeHeight,expenseY=chartBottom-expenseHeight;
  return '<g class="ios-trend-group"><title>'+esc(x.label)+' · Gelir '+money(x.income)+' · Gider '+money(x.expense)+'</title><rect class="ios-trend-bar income" x="'+(center-barWidth-2).toFixed(1)+'" y="'+incomeY.toFixed(1)+'" width="'+barWidth.toFixed(1)+'" height="'+incomeHeight.toFixed(1)+'" rx="5"/><rect class="ios-trend-bar expense" x="'+(center+2).toFixed(1)+'" y="'+expenseY.toFixed(1)+'" width="'+barWidth.toFixed(1)+'" height="'+expenseHeight.toFixed(1)+'" rx="5"/><text class="ios-trend-label" x="'+center.toFixed(1)+'" y="153" text-anchor="middle">'+esc(x.label)+'</text></g>';
 }).join('');
 const trendHtml='<div class="ios-trend-chart-wrap"><svg class="ios-trend-chart" viewBox="0 0 360 164" preserveAspectRatio="none" role="img" aria-label="Dönemlere göre gelir ve gider sütun grafiği">'+gridLines+trendBars+'</svg></div>';
 const comparisonLabel=state.reportPeriod==='year'?'Geçen yıl':state.reportPeriod==='week'?'Önceki hafta':'Geçen ay';
 const comparison=['income','expense'].map(type=>{const now=active[type],before=prior[type],change=creditRound(now-before),good=type==='income'?change:-change,detail=prior.count===0?'Önceki dönem verisi yok':before>0?(change>0?'+':'')+Math.round(change/before*100)+'% · '+(change>0?'+':'')+money(change):(change>0?'Yeni · +':'')+money(change);return '<div><small>'+(type==='income'?'Gelir':'Gider')+'</small><strong>'+money(now)+'</strong><em class="'+(good>0?'report-down':good<0?'report-up':'report-neutral')+'">'+detail+'</em><small>'+comparisonLabel+': '+money(before)+'</small></div>'}).join('');
 const ratio=active.income?active.expense/active.income*100:0;
 const summary='<div class="report-summary-grid"><div class="report-summary-card"><small>Toplam gelir</small><b class="income">'+money(active.income)+'</b><span>'+active.incomeTx.length+' işlem</span></div><div class="report-summary-card"><small>Toplam gider</small><b class="expense">'+money(active.expense)+'</b><span>'+active.expenseTx.length+' işlem</span></div><div class="report-summary-card"><small>Gelir – gider farkı</small><b class="'+(active.net<0?'expense':'income')+'">'+(active.net>0?'+':'')+money(active.net)+'</b><span>'+(active.net>=0?'Dönem fazlası':'Dönem açığı')+'</span></div><div class="report-summary-card"><small>Gider / gelir oranı</small><b class="'+(ratio>100?'expense':'')+'">'+(active.income?('%'+ratio.toLocaleString('tr-TR',{maximumFractionDigits:1})):'—')+'</b><span>'+(active.income?'Gelirin ne kadarı harcandı':'Gelir kaydı yok')+'</span></div></div>';
 const finance=(active.principal||active.cardPay)?'<section class="report-section"><div class="report-section-title"><b>Borç ve kart ödemeleri</b><span>Gider toplamına ikinci kez eklenmez</span></div><div class="card report-finance-breakdown">'+(active.principal?'<div><span><b>Kredi anapara ödemeleri</b><small>'+active.principalTx.length+' işlem · borç azalımı</small></span><strong>'+money(active.principal)+'</strong></div>':'')+(active.cardPay?'<div><span><b>Kredi kartı borç transferleri</b><small>'+active.cardTx.length+' işlem · banka → karta</small></span><strong>'+money(active.cardPay)+'</strong></div>':'')+'</div></section>':'';
 const monthOptions=Array.from({length:12},(_,i)=>year+'-'+String(i+1).padStart(2,'0'));
 const periodControl=state.reportPeriod==='week'?'<div class="report-week-picker"><button type="button" data-week-shift="-1">‹</button><div><b>'+dateText(ws)+' – '+dateText(we)+' '+we.slice(0,4)+'</b><small>Haftalık · Pazartesi – Pazar</small></div><button type="button" data-week-shift="1">›</button><button type="button" data-week-current>Bu hafta</button></div>':'<div class="month-picker"><button type="button" id="monthTrigger" class="month-trigger" aria-expanded="false">'+esc(monthName(ym))+'</button><div id="monthMenu" class="month-menu" hidden>'+monthOptions.map(k=>'<button type="button" data-month="'+k+'" class="'+(k===ym?'selected':'')+'">'+esc(monthName(k).replace(' '+year,''))+'</button>').join('')+'</div></div>';
 const forecastBase=[-3,-2,-1].map(n=>{const m=monthMetrics(month(localDateISO().slice(0,7),n));return {expense:m.expense,hasData:m.count>0}}),observed=forecastBase.filter(x=>x.hasData),average=observed.length?observed.reduce((a,x)=>a+x.expense,0)/observed.length:0;
 const forecastRows=[1,2,3].map(n=>'<div class="report-year-row"><span>'+esc(monthName(month(localDateISO().slice(0,7),n)))+'</span><strong>'+money(average)+'</strong><small>Tahmin</small></div>').join('');
 const showForecast=state.reportPeriod!=='week';
 return '<div class="analysis-page ios-finance-page ios-analysis-rebuild analysis-mode-'+state.analysisMode+'">'+
 '<header class="ios-analysis-title"><div><span class="ios-screen-eyebrow">FİNANSAL GÖRÜNÜM</span><h1>Analiz</h1><p>Gelirini, giderini ve birikimini tek ekranda izle.</p></div><button class="analysis-back" data-nav="home" aria-label="Ana sayfa">‹</button></header>'+
 '<section class="ios-analysis-controls"><div class="ios-analysis-period"><div class="report-period-switch report-period-three"><button type="button" data-report-period="week" class="'+(state.reportPeriod==='week'?'active':'')+'">Hafta</button><button type="button" data-report-period="month" class="'+(state.reportPeriod==='month'?'active':'')+'">Ay</button><button type="button" data-report-period="year" class="'+(state.reportPeriod==='year'?'active':'')+'">Yıl</button></div>'+periodControl+'</div>'+
 '<div class="analysis-tabs"><button type="button" class="'+(state.analysisMode==='income'?'active':'')+'" data-analysis-mode="income">Gelir</button><button type="button" class="'+(state.analysisMode==='expense'?'active':'')+'" data-analysis-mode="expense">Gider</button><button type="button" class="'+(state.analysisMode==='net'?'active':'')+'" data-analysis-mode="net">Net</button></div></section>'+
 '<section class="ios-analysis-summary"><div class="ios-analysis-section-heading"><div><span class="ios-screen-eyebrow">DÖNEM ÖZETİ</span><h2>'+esc(state.reportPeriod==='week'?'Haftalık görünüm':state.reportPeriod==='year'?'Yıllık görünüm':'Aylık görünüm')+'</h2></div><span class="ios-analysis-date">'+esc(state.reportPeriod==='week'?dateText(ws)+' – '+dateText(we):monthName(ym))+'</span></div>'+summary+'</section>'+
 (state.analysisMode==='net'?'<section class="ios-net-insight"><div class="ios-net-insight-head"><span><small>NET HAREKET</small><b>Gelir ve gider dengesi</b></span><strong class="'+(active.net>=0?'income':'expense')+'">'+(active.net>0?'+':'')+money(active.net)+'</strong></div><div class="ios-net-ratio"><span><i class="income" style="width:'+(visualTotal?Math.max(0,active.income/visualTotal*100):0)+'%"></i></span><span><i class="expense" style="width:'+(visualTotal?Math.max(0,active.expense/visualTotal*100):0)+'%"></i></span></div><div class="ios-net-legend"><span><i class="income"></i>Gelir <b>'+money(active.income)+'</b></span><span><i class="expense"></i>Gider <b>'+money(active.expense)+'</b></span></div></section>':'')+
 '<div class="ios-analysis-grid"><section class="ios-analysis-panel ios-trend-panel"><div class="ios-analysis-section-heading"><div><span class="ios-screen-eyebrow">NAKİT AKIŞI</span><h2>'+(state.reportPeriod==='week'?'Günlük gelir / gider':state.reportPeriod==='year'?'Aylık gelir / gider':'Son 6 ay gelir / gider')+'</h2></div><div class="ios-chart-legend"><span><i class="income"></i>Gelir</span><span><i class="expense"></i>Gider</span></div></div><div class="ios-trend-chart-wrap"><svg class="ios-trend-chart" viewBox="0 0 360 164" preserveAspectRatio="none" role="img" aria-label="Gelir ve gider grafiği">'+gridLines+trendBars+'</svg></div></section>'+
 (state.analysisMode==='income'?'<section class="ios-analysis-panel ios-category-panel"><div class="ios-analysis-section-heading"><div><span class="ios-screen-eyebrow">GELİR DAĞILIMI</span><h2>Gelir kaynakları</h2></div><strong class="ios-panel-total income">'+money(active.income)+'</strong></div>'+categoryList(incomes,'income',active.income)+'</section>':'')+
 (state.analysisMode==='expense'?'<section class="ios-analysis-panel ios-category-panel"><div class="ios-analysis-section-heading"><div><span class="ios-screen-eyebrow">HARCAMA DAĞILIMI</span><h2>Gider kategorileri</h2></div><strong class="ios-panel-total expense">'+money(active.expense)+'</strong></div>'+categoryList(expenses,'expense',active.expense)+'</section>':'')+
 '</div>'+ ' '+drillHtml+
 '<section class="ios-analysis-panel ios-comparison-panel"><div class="ios-analysis-section-heading"><div><span class="ios-screen-eyebrow">DÖNEMSEL DEĞİŞİM</span><h2>Önceki dönem</h2></div><span class="ios-comparison-label">'+comparisonLabel+'</span></div><div class="report-comparison">'+comparison+'</div></section>'+
 (state.analysisMode==='net'?' <section class="ios-analysis-panel ios-net-composition"><div class="ios-analysis-section-heading"><div><span class="ios-screen-eyebrow">GELİR / GİDER ORANI</span><h2>Dönem dengesi</h2></div></div><div class="analysis-main-card"><div class="analysis-card-body"><div class="analysis-donut" style="background:'+gradient+'"><div class="analysis-donut-inner"><b>'+esc(centerValue)+'</b><span>'+esc(centerLabel)+'</span></div></div><div class="analysis-legend">'+(legend||'<div class="muted">Bu dönem veri yok</div>')+'</div></div><p class="report-chart-note">Net fark, toplam gelirden toplam gider çıkarılarak hesaplanır.</p></div></section>':'')+
 ' '+finance+
 (showForecast?'<section class="ios-analysis-panel ios-forecast-panel"><div class="ios-analysis-section-heading"><div><span class="ios-screen-eyebrow">ÖNGÖRÜ</span><h2>Önümüzdeki 3 ay</h2></div></div><div class="report-forecast"><small>Öngörülen toplam gider</small><strong>'+money(average*3)+'</strong><small>Aylık ortalama: '+money(average)+' · Son 3 tamamlanmış ay baz alınır.</small>'+(observed.length?forecastRows:'<p>Henüz yeterli geçmiş veri yok.</p>')+'</div></section>':'')+
 '</div>';
}
  return analysis;
}
