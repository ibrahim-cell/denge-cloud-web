import test from 'node:test';
import assert from 'node:assert/strict';
import {buildReconciliationRowsCore,summarizeReconciliationRowsCore,reconciliationCanCloseCore} from '../src/app/reconciliation-core.js';
const range={ysAccountName:'YS Cüzdan',startDate:'2026-12-15',endDate:'2026-12-17'};

test('müşteri tahsilatı YS listesinde tek Tahsilât satırıdır; mahsuplaşma kartına eklenmez',()=>{
 const rows=buildReconciliationRowsCore([{id:'c1',type:'ys_wallet',name:'Müşteri Nakit Tahsilatı',category:'Müşteri Tahsilatı',amount:-496.69,date:'2026-12-16',account:'YS Cüzdan',ysWalletAction:'customer_collection',physicalCash:500,ysCashAmount:496.69,cashDifference:3.31,ysReconciliationId:'r1'}],range);
 assert.deepEqual(rows.map(x=>x.category).sort(),['BAHSIS','TAHSILAT']);
 const sum=summarizeReconciliationRowsCore(rows);
 assert.equal(sum.tahsilat.total,496.69);assert.equal(sum.tahsilat.count,1);
 assert.equal(sum.mahsuplasma.total,0);assert.equal(sum.mahsuplasma.count,0);
 assert.equal(sum.bahsis.total,3.31);
 assert.equal(rows.find(x=>x.category==='TAHSILAT').amount,-496.69);
 assert.equal(rows.find(x=>x.category==='BAHSIS').amount,3.31);
});

test('haftalık mahsuplaşma yalnızca açıkça kaydedilmiş gerçek harekette sayılır',()=>{
 const tx=[
  {id:'c1',type:'ys_wallet',name:'Müşteri Nakit Tahsilatı',category:'Müşteri Tahsilatı',amount:-496.69,date:'2026-12-16',account:'YS Cüzdan',ysWalletAction:'customer_collection',physicalCash:500,ysCashAmount:496.69,cashDifference:3.31},
  {id:'s1',type:'ys_wallet',name:'Mahsuplaşma',category:'YS Haftalık Mahsuplaşma',amount:1269,date:'2026-12-16',account:'YS Cüzdan',ysWalletAction:'weekly_settlement'}
 ];
 const rows=buildReconciliationRowsCore(tx,range),sum=summarizeReconciliationRowsCore(rows);
 assert.equal(rows.filter(x=>x.category==='MAHSUPLASMA').length,1);
 assert.equal(sum.mahsuplasma.total,1269);assert.equal(sum.mahsuplasma.count,1);
});

test('firma ek bakiyesi ve nakit yükleme özel işlem olarak kalır; Para Yatırma toplamına karışmaz',()=>{
 const rows=buildReconciliationRowsCore([
  {id:'firm',type:'ys_wallet',name:'Firma Ek Bakiyesi',amount:1269,date:'2026-12-16',account:'YS Cüzdan',ysWalletAction:'company_credit',ysReconciliationId:'f1'},
  {id:'firm-cash',type:'income',amount:1269,date:'2026-12-16',account:'Nakit',ysCompanyCashIncome:true,ysReconciliationId:'f1'},
  {id:'topup',type:'ys_wallet',name:'Nakit Bakiye Yükle',amount:200,date:'2026-12-16',account:'YS Cüzdan',ysWalletAction:'cash_top_up',ysCashImpact:200}
 ],range);
 const sum=summarizeReconciliationRowsCore(rows);
 assert.deepEqual(rows.map(x=>x.category).sort(),['FIRMA_EK_BAKIYESI','NAKIT_YUKLEME']);
 assert.equal(sum.paraYatirma.total,0);assert.equal(sum.mahsuplasma.total,0);
});

test('gerçek YS Para Yatırma işlemi ayrı para yatırma kategorisidir',()=>{
 const rows=buildReconciliationRowsCore([{id:'d1',type:'ys_wallet',name:'Para Yatırma',category:'Para Yatırma',amount:1200,date:'2026-12-16',account:'YS Cüzdan',ysWalletAction:'wallet_deposit'}],range);
 assert.equal(rows.length,1);assert.equal(rows[0].category,'PARA_YATIRMA');
 assert.equal(summarizeReconciliationRowsCore(rows).paraYatirma.total,1200);
});

test('eski kayıt açıkça Mahsuplaşma olarak adlandırılmışsa haftalık hareket sayılır',()=>{
 const rows=buildReconciliationRowsCore([{id:'s2',type:'ys_wallet',name:'Mahsuplaşma',category:'Diğer',amount:900,date:'2026-12-16',account:'YS Cüzdan'}],range);
 assert.equal(rows[0].category,'MAHSUPLASMA');
});

test('YS transferi dört ana kategori toplamına karışmaz',()=>{
 const rows=buildReconciliationRowsCore([{id:'t1',type:'transfer',date:'2026-12-16',transferAmount:200,fromAccount:'Nakit',toAccount:'YS Cüzdan'}],range);
 assert.equal(rows.length,1);assert.equal(rows[0].category,'TRANSFER');
 assert.equal(summarizeReconciliationRowsCore(rows).paraYatirma.total,0);
});

test('sınıflandırılamayan eski YS hareketi beklemede kalır ve kapanışı engeller',()=>{
 const rows=buildReconciliationRowsCore([{id:'u1',type:'ys_wallet',account:'YS Cüzdan',amount:80,date:'2026-12-16'}],range);
 const sum=summarizeReconciliationRowsCore(rows);
 assert.equal(sum.pendingCount,1);
 assert.equal(reconciliationCanCloseCore({ysDifference:0,cashDifference:0,pendingCount:sum.pendingCount}),false);
});

test('YS ve Nakit farkları ayrı ayrı sıfır olmadan kapanış yapılamaz',()=>{
 assert.equal(reconciliationCanCloseCore({ysDifference:0,cashDifference:-100,pendingCount:0}),false);
 assert.equal(reconciliationCanCloseCore({ysDifference:0,cashDifference:0,pendingCount:0}),true);
});
