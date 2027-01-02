import test from 'node:test';
import assert from 'node:assert/strict';
import {buildReconciliationRowsCore,summarizeReconciliationRowsCore,reconciliationCanCloseCore,ysTransactionDeletionGroupCore,isYsReconciliationTransactionCore} from '../src/app/reconciliation-core.js';
const range={ysAccountName:'YS Cüzdan',startDate:'2026-12-15',endDate:'2026-12-17'};
test('müşteri tahsilatı tek YS Tahsilât satırı ve pozitif Bahşiş oluşturur',()=>{
 const rows=buildReconciliationRowsCore([{id:'c1',type:'ys_wallet',name:'Müşteri Nakit Tahsilatı',category:'Müşteri Tahsilatı',amount:-496.69,date:'2026-12-16',account:'YS Cüzdan',ysWalletAction:'customer_collection',physicalCash:500,ysCashAmount:496.69,cashDifference:3.31}],range),sum=summarizeReconciliationRowsCore(rows);
 assert.deepEqual(rows.map(x=>x.category).sort(),['BAHSIS','TAHSILAT']);assert.equal(sum.tahsilat.total,496.69);assert.equal(sum.mahsuplasma.total,0);assert.equal(sum.bahsis.total,3.31);
});
test('negatif fark Bahşiş veya Ana Nakit gideri değildir',()=>{
 const rows=buildReconciliationRowsCore([{id:'c2',type:'ys_wallet',name:'Müşteri Nakit Tahsilatı',amount:-420,date:'2026-12-16',account:'YS Cüzdan',ysWalletAction:'customer_collection',physicalCash:415,ysCashAmount:420,cashDifference:-5}],range);
 assert.equal(rows.find(x=>x.category==='NAKIT_EKSIK').amount,-5);assert.equal(summarizeReconciliationRowsCore(rows).bahsis.total,0);
});
test('haftalık mahsuplaşma günlük tahsilattan bağımsız sayılır',()=>{
 const rows=buildReconciliationRowsCore([{id:'c1',type:'ys_wallet',name:'Müşteri Nakit Tahsilatı',amount:-500,date:'2026-12-16',account:'YS Cüzdan',ysWalletAction:'customer_collection',physicalCash:500,ysCashAmount:500,cashDifference:0},{id:'s1',type:'ys_wallet',name:'Mahsuplaşma',amount:1269,date:'2026-12-16',account:'YS Cüzdan',ysWalletAction:'weekly_settlement'}],range);
 assert.equal(rows.filter(x=>x.category==='MAHSUPLASMA').length,1);assert.equal(summarizeReconciliationRowsCore(rows).mahsuplasma.total,1269);
});
test('eski Firma Ek Bakiyesi kayıtları haftalık MAHSUPLAŞMA olarak sınıflandırılır',()=>{
 const rows=buildReconciliationRowsCore([{id:'f',type:'ys_wallet',name:'Firma Ek Bakiyesi',amount:1269,date:'2026-12-16',account:'YS Cüzdan',ysWalletAction:'company_credit'}],range),sum=summarizeReconciliationRowsCore(rows);
 assert.deepEqual(rows.map(x=>x.category),['MAHSUPLASMA']);assert.equal(rows[0].title,'Mahsuplaşma');assert.equal(sum.mahsuplasma.total,1269);assert.equal(sum.mahsuplasma.count,1);
});
test('gerçek YS Para Yatırma ayrıdır',()=>{const rows=buildReconciliationRowsCore([{id:'d',type:'ys_wallet',name:'Para Yatırma',amount:1200,date:'2026-12-16',account:'YS Cüzdan',ysWalletAction:'wallet_deposit'}],range);assert.equal(rows[0].category,'PARA_YATIRMA');assert.equal(summarizeReconciliationRowsCore(rows).paraYatirma.total,1200)});
test('eski açık Mahsuplaşma etiketli YS kaydı gerçek haftalık mahsuplaşma kabul edilir',()=>{const rows=buildReconciliationRowsCore([{id:'s',type:'ys_wallet',name:'Mahsuplaşma',amount:900,date:'2026-12-16',account:'YS Cüzdan'}],range);assert.equal(rows[0].category,'MAHSUPLASMA')});
test('bilinmeyen YS hareketi kapanışı engeller',()=>{const rows=buildReconciliationRowsCore([{id:'u',type:'ys_wallet',account:'YS Cüzdan',amount:80,date:'2026-12-16'}],range),sum=summarizeReconciliationRowsCore(rows);assert.equal(sum.pendingCount,1);assert.equal(reconciliationCanCloseCore({ysDifference:0,pendingCount:sum.pendingCount}),false)});
test('kapanış YS farkı sıfır, bekleyen ve fiziksel fark yok ve YS Nakit aktarılmışsa yapılır',()=>{
 assert.equal(reconciliationCanCloseCore({ysDifference:0,pendingCount:0,diffCount:0,ysCashBalance:0}),true);
 assert.equal(reconciliationCanCloseCore({ysDifference:0.01,pendingCount:0,diffCount:0,ysCashBalance:0}),false);
 assert.equal(reconciliationCanCloseCore({ysDifference:0,pendingCount:1,diffCount:0,ysCashBalance:0}),false);
 assert.equal(reconciliationCanCloseCore({ysDifference:0,pendingCount:0,diffCount:1,ysCashBalance:0}),false);
 assert.equal(reconciliationCanCloseCore({ysDifference:0,pendingCount:0,diffCount:0,ysCashBalance:25}),false);
});

test('eski firma ek bakiyesi etiketi action alanı olmadan mahsuplaşma olarak tanınır',()=>{
 const rows=buildReconciliationRowsCore([{id:'legacy-firm',type:'ys_wallet',name:'Firma Ek Bakiyesi',amount:840,date:'2026-12-16',account:'YS Cüzdan'}],range);
 assert.equal(rows[0].category,'MAHSUPLASMA');
 assert.equal(summarizeReconciliationRowsCore(rows).mahsuplasma.total,840);
});
test('eski Para Yatırma etiketi action alanı olmadan aynı kategoride açılır',()=>{
 const rows=buildReconciliationRowsCore([{id:'legacy-deposit',type:'ys_wallet',name:'Para Yatırma',amount:650,date:'2026-12-16',account:'YS Cüzdan'}],range);
 assert.equal(rows[0].category,'PARA_YATIRMA');
 assert.equal(rows[0].title,'Para Yatırma');
});
test('negatif para yatırma hareketi özet tutarında pozitif gösterilmez ve kontrol bekler',()=>{
 const rows=buildReconciliationRowsCore([{id:'bad-deposit',type:'ys_wallet',name:'Para Yatırma',amount:-125,date:'2026-12-16',account:'YS Cüzdan',ysWalletAction:'wallet_deposit'}],range);
 const sum=summarizeReconciliationRowsCore(rows);
 assert.equal(rows[0].status,'pending');
 assert.equal(sum.paraYatirma.total,-125);
 assert.equal(sum.pendingCount,1);
});
test('YS cüzdanına bakiye ekleme para yatırmadan ayrı sınıflandırılır',()=>{
 const rows=buildReconciliationRowsCore([{id:'topup',type:'ys_wallet',name:'YS Cüzdanına Bakiye Ekle',amount:300,date:'2026-12-16',account:'YS Cüzdan'}],range);
 assert.equal(rows[0].category,'NAKIT_YUKLEME');
 assert.equal(summarizeReconciliationRowsCore(rows).paraYatirma.total,0);
});


test('ID alanı olmayan YS mahsuplaşması silinirken diğer ID alanı olmayan YS hareketlerine dokunulmaz',()=>{
 const settlement={id:'settlement-to-delete',type:'ys_wallet',account:'YS Cüzdan',ysWalletAction:'weekly_settlement',amount:1000};
 const oldCollection={id:'older-collection',type:'ys_wallet',account:'YS Cüzdan',ysWalletAction:'customer_collection',amount:-450};
 const oldDeposit={id:'older-deposit',type:'ys_wallet',account:'YS Cüzdan',ysWalletAction:'wallet_deposit',amount:500};
 const rows=[settlement,oldCollection,oldDeposit];
 assert.deepEqual(ysTransactionDeletionGroupCore(rows,settlement.id),[settlement]);
 assert.equal(rows.length,3);
});

test('mutabakat ID alanı olan müşteri tahsilatında yalnızca aynı ID ile bağlı satırlar silinir',()=>{
 const collection={id:'collection-root',type:'ys_wallet',ysReconciliationId:'rec-1',account:'YS Cüzdan',ysWalletAction:'customer_collection',amount:-400};
 const linkedMirror={id:'collection-mirror',type:'income',ysReconciliationId:'rec-1',account:'Nakit',amount:450};
 const unrelated={id:'unrelated-collection',type:'ys_wallet',account:'YS Cüzdan',ysWalletAction:'customer_collection',amount:-100};
 const rows=[collection,linkedMirror,unrelated];
 assert.deepEqual(ysTransactionDeletionGroupCore(rows,collection.id),[collection,linkedMirror]);
 assert.equal(rows.length,3);
});

test('YS kaydı bulunamazsa silme grubu boş döner',()=>{
 assert.deepEqual(ysTransactionDeletionGroupCore([], 'missing'),[]);
});

test('YS Nakit → Ana Nakit transferi mutabakat listesinde ayrı kapanış hareketi olarak görünür',()=>{
 const rows=buildReconciliationRowsCore([
  {id:'cash-out',type:'transfer',fromAccount:'YS Nakit',toAccount:'Ana Nakit',transferAmount:674.49,date:'2026-12-16'}
 ],{...range,ysCashAccountName:'YS Nakit',mainCashAccountName:'Ana Nakit'});
 const sum=summarizeReconciliationRowsCore(rows);
 assert.equal(rows.length,1);
 assert.equal(rows[0].category,'YS_NAKIT_AKTARIM');
 assert.equal(rows[0].amount,-674.49);
 assert.equal(sum.ysNakitTransfer.total,674.49);
});

test('YS mutabakat temizliği kişisel diğer işlemleri korur ve yalnız YS kayıtlarını seçer',()=>{
 const rows=[
  {id:'wallet',type:'ys_wallet',account:'YS Cüzdan'},
  {id:'yscash',type:'expense',account:'YS Nakit'},
  {id:'cash-transfer',type:'transfer',fromAccount:'YS Nakit',toAccount:'Ana Nakit'},
  {id:'tip-transfer',type:'income',account:'Ana Nakit',ysTipTransfer:true},
  {id:'personal',type:'expense',account:'Ana Nakit',amount:-50}
 ];
 assert.equal(rows.filter(t=>isYsReconciliationTransactionCore(t)).length,4);
 assert.equal(isYsReconciliationTransactionCore(rows[4]),false);
});

test('pozitif YS Cüzdan bakiyesinin YS Nakit’e aktarımı ayrı mutabakat hareketi olarak görünür',()=>{
 const rows=buildReconciliationRowsCore([
  {id:'ys-wallet-sweep',type:'transfer',fromAccount:'YS Cüzdan',toAccount:'YS Nakit',transferAmount:213.01,date:'2026-12-16',ysPositiveBalanceSweep:true}
 ],range);
 const summary=summarizeReconciliationRowsCore(rows);
 assert.equal(rows.length,1);
 assert.equal(rows[0].category,'YS_CUZDAN_AKTARIM');
 assert.equal(rows[0].amount,213.01);
 assert.equal(summary.ysCuzdanAktarim.total,213.01);
});
