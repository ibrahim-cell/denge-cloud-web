import test from 'node:test';
import assert from 'node:assert/strict';
import {
  accountBalanceAtDateCore,
  computedBalancesCore,
  accountSummaryTotalsCore,
  creditLoanPrincipalAsOfCore,
  creditLimitAtDateCore,
  debtAccruedInterestCore,
  debtOutstandingCore,
  debtPrincipalRemainingCore,
  ysCompanyCreditAllocationCore,
  ysWalletBalanceBreakdownCore,
  visibleTransactionHistoryCore,
  isAfterLedgerStartCore,
  ysTipJarBalanceCore,
  isYsCashHistoryTransactionCore,
  resetYsCashLedgerCore,
  resetCashLedgerCore,
  cashTransactionsAfterReconciliationCore,
  cashReconciliationBaselineCore,
  reconcileBankBalanceCore,
  ysWalletCycleStateCore
} from '../src/app/finance-core.js';

const accountTypeOf = (account) => account.type;
const transferAmountOf = (transaction) => Math.abs(Number(transaction.transferAmount ?? transaction.amount) || 0);
const transferAccountsOf = (transaction) => ({
  from: String(transaction.fromAccount || transaction.sourceAccount || ''),
  to: String(transaction.toAccount || transaction.targetAccount || transaction.account || '')
});

test('kredi kartı borç ödemesi iptali ters transfer ile iki bakiyeyi geri alır ve gider oluşturmaz', () => {
  const accounts = [
    { name: 'Banka', type: 'bank', openingBalance: 10000, createdAt: '2026-01-01' },
    { name: 'Kredi Kartı', type: 'credit', creditLimit: 5000, openingBalance: 5000, creditOpeningBalanceSet: true, createdAt: '2026-01-01' }
  ];
  const before = computedBalancesCore(accounts, [], { today: '2026-01-31' });
  const transactions = [
    { id: 'payment', date: '2026-01-10', type: 'transfer', transferAmount: 2000, fromAccount: 'Banka', toAccount: 'Kredi Kartı' },
    { id: 'reversal', date: '2026-01-11', type: 'transfer', transferAmount: 2000, fromAccount: 'Kredi Kartı', toAccount: 'Banka' }
  ];
  const after = computedBalancesCore(accounts, transactions, { today: '2026-01-31' });
  assert.equal(after.Banka, before.Banka);
  assert.equal(after['Kredi Kartı'], before['Kredi Kartı']);
  assert.equal(transactions.some(transaction => transaction.type === 'expense'), false);
});

test('transaction history groups split card payment fragments and hides paired reversal rows while preserving ledger', () => {
  const first = { id: 'payment-1a', type: 'transfer', creditCardDebtPayment: true, creditCardPaymentBatchId: 'batch-1', fromAccount: 'Banka', toAccount: 'Kredi Kartı', transferAmount: 250 };
  const second = { id: 'payment-1b', type: 'transfer', creditCardDebtPayment: true, creditCardPaymentBatchId: 'batch-1', fromAccount: 'Banka', toAccount: 'Kredi Kartı', transferAmount: 150 };
  const reverseFirst = { id: 'reverse-1a', type: 'transfer', creditCardDebtPaymentReversal: true, reversesCreditCardPaymentTransactionId: 'payment-1a', fromAccount: 'Kredi Kartı', toAccount: 'Banka', transferAmount: 250 };
  const reverseSecond = { id: 'reverse-1b', type: 'transfer', creditCardDebtPaymentReversal: true, reversesCreditCardPaymentTransactionId: 'payment-1b', fromAccount: 'Kredi Kartı', toAccount: 'Banka', transferAmount: 150 };
  const other = { id: 'ordinary', type: 'expense', amount: -25 };
  const ledger = [reverseFirst, first, second, reverseSecond, other];
  const visible = visibleTransactionHistoryCore(ledger);
  assert.deepEqual(visible.map(item => item.id), ['payment-1a', 'ordinary']);
  assert.equal(first.transferAmount + second.transferAmount, 400);
  assert.equal(ledger.length, 5);
  assert.equal(ledger.includes(reverseFirst), true);
  assert.equal(ledger.includes(reverseSecond), true);
});

test('transaction history groups legacy split card payments without batch metadata', () => {
  const base = { type: 'transfer', creditCardDebtPayment: true, date: '2026-12-17', time: '01:30', name: 'Kart borç ödemesi', fromAccount: 'Banka', toAccount: 'Kart' };
  const first = { ...base, id: 'legacy-a', transferAmount: 70 };
  const second = { ...base, id: 'legacy-b', transferAmount: 30 };
  assert.deepEqual(visibleTransactionHistoryCore([first, second]).map(item => item.id), ['legacy-a']);
});

test('transaction history keeps an unpaired reversal visible for reconciliation', () => {
  const orphan = { id: 'reverse-orphan', type: 'transfer', creditCardDebtPaymentReversal: true, reversesCreditCardPaymentTransactionId: 'missing' };
  assert.deepEqual(visibleTransactionHistoryCore([orphan]).map(item => item.id), ['reverse-orphan']);
});

test('account balance at date includes opening balance, income, expense and transfers only up to that date', () => {
  const account = { name: 'Nakit', type: 'cash', createdAt: '2026-01-01' };
  const transactions = [
    { date: '2026-01-03', type: 'income', account: 'Nakit', amount: 500 },
    { date: '2026-01-04', type: 'expense', account: 'Nakit', amount: -150 },
    { date: '2026-01-05', type: 'transfer', transferAmount: 200, fromAccount: 'Nakit', toAccount: 'Banka' },
    { date: '2026-01-08', type: 'income', account: 'Nakit', amount: 900 }
  ];
  const balance = accountBalanceAtDateCore(
    account, '2026-01-06', transactions, 1000,
    accountTypeOf, transferAmountOf, transferAccountsOf
  );
  assert.equal(balance, 1150);
});

test('account balance includes incoming transfers and excludes accounts created after the requested date', () => {
  const account = { name: 'Banka', type: 'bank', createdAt: '2026-02-01' };
  const balance = accountBalanceAtDateCore(
    account,
    '2026-02-05',
    [{ date: '2026-02-03', type: 'transfer', amount: 250, fromAccount: 'Nakit', toAccount: 'Banka' }],
    400,
    accountTypeOf, transferAmountOf, transferAccountsOf
  );
  assert.equal(balance, 650);
  assert.equal(accountBalanceAtDateCore(
    { name: 'Yeni', type: 'bank', createdAt: '2026-03-01' },
    '2026-02-28', [], 0, accountTypeOf, transferAmountOf, transferAccountsOf
  ), null);
});

test('credit limit history changes the credit-card available balance only from its effective date', () => {
  const account = {
    name: 'Kredi Kartı', type: 'credit', createdAt: '2026-01-01',
    creditLimit: 2000, creditLimitInitial: 1500,
    creditOpeningBalanceSet: false, balance: 0,
    creditLimitHistory: [{ date: '2026-02-01', limit: 2000, delta: 500 }]
  };
  const transactions = [{ date: '2026-01-15', type: 'expense', account: 'Kredi Kartı', amount: -100 }];
  const calc = (date) => accountBalanceAtDateCore(
    account, date, transactions, 0, accountTypeOf, transferAmountOf, transferAccountsOf
  );
  assert.equal(calc('2026-01-31'), 1400);
  assert.equal(calc('2026-02-02'), 1900);
  assert.equal(creditLimitAtDateCore(account, '2026-01-31'), 1500);
  assert.equal(creditLimitAtDateCore(account, '2026-02-02'), 2000);
});

test('debt principal is clamped at zero and explicit principal remaining takes precedence', () => {
  assert.equal(debtPrincipalRemainingCore({ amount: 700, principalRemaining: 320 }), 320);
  assert.equal(debtPrincipalRemainingCore({ amount: 100, principalRemaining: -4 }), 0);
});

test('debt interest and outstanding balance are deterministic and closed debts stay at zero', () => {
  const now = new Date('2026-02-01T00:00:00.000Z');
  const debt = {
    remaining: 400, interestBalance: 10, interestRateMonthly: 2,
    interestLastCalculatedAt: '2026-01-01T00:00:00.000Z'
  };
  const accrued = debtAccruedInterestCore(debt, now);
  assert.ok(accrued > 18 && accrued < 19);
  assert.equal(debtOutstandingCore(debt, now), Math.round((400 + accrued) * 100) / 100);
  assert.equal(debtOutstandingCore({ ...debt, status: 'closed' }, now), 0);
});


test('net worth includes cash and all asset accounts, then subtracts card and negative-wallet liabilities', () => {
  const totals = accountSummaryTotalsCore(2120.13 + 23805.90 + 2083.79, 889.88 + 180.43, 0);
  assert.deepEqual(totals, { assets: 28009.82, liabilities: 1070.31, loanLiability: 0, net: 26939.51 });
});

test('net worth subtracts long-term loan liabilities exactly once', () => {
  const totals = accountSummaryTotalsCore(28009.82, 1070.31, 5000);
  assert.equal(totals.liabilities, 6070.31);
  assert.equal(totals.net, 21939.51);
});


test('signed ledger preserves positive income, negative expense and allows a real negative account balance', () => {
  const account = { name: 'Nakit', type: 'cash', createdAt: '2026-01-01' };
  const transactions = [
    { date: '2026-01-02', type: 'income', account: 'Nakit', amount: 120 },
    { date: '2026-01-03', type: 'expense', account: 'Nakit', amount: -175 }
  ];
  const balance = accountBalanceAtDateCore(
    account, '2026-01-03', transactions, 0,
    accountTypeOf, transferAmountOf, transferAccountsOf
  );
  assert.equal(balance, -55);
});

test('signed YS wallet movements retain their direction without clamping negative balance', () => {
  const account = { name: 'YS Cüzdan', type: 'cash', createdAt: '2026-01-01' };
  const transactions = [
    { date: '2026-01-02', type: 'ys_wallet', account: 'YS Cüzdan', amount: 40 },
    { date: '2026-01-03', type: 'ys_wallet', account: 'YS Cüzdan', amount: -75 }
  ];
  const balance = accountBalanceAtDateCore(
    account, '2026-01-03', transactions, 0,
    accountTypeOf, transferAmountOf, transferAccountsOf
  );
  assert.equal(balance, -35);
});


test('Nakit → YS Cüzdan transferi iki hesabı da zıt yönde günceller', () => {
  const accounts = [
    { name: 'Nakit', type: 'cash', openingBalance: 2000 },
    { name: 'YS Cüzdan', type: 'cash', openingBalance: -1683.28 }
  ];
  const transactions = [
    { id: 'transfer-1', date: '2026-12-16', type: 'transfer', transferAmount: 1200, fromAccount: 'Nakit', toAccount: 'YS Cüzdan' }
  ];
  const balances = computedBalancesCore(accounts, transactions, {
    isYsCourierAccount: (account) => account.name === 'YS Cüzdan',
    today: '2026-12-16'
  });
  assert.equal(balances.Nakit, 800);
  assert.equal(balances['YS Cüzdan'], -483.28);
});

test('YS Cüzdan → Nakit transferi iki hesabı da zıt yönde günceller', () => {
  const accounts = [
    { name: 'Nakit', type: 'cash', openingBalance: 2000 },
    { name: 'YS Cüzdan', type: 'cash', openingBalance: -1683.28 }
  ];
  const transactions = [
    { id: 'transfer-2', date: '2026-12-16', type: 'transfer', transferAmount: 1200, fromAccount: 'YS Cüzdan', toAccount: 'Nakit' }
  ];
  const balances = computedBalancesCore(accounts, transactions, {
    isYsCourierAccount: (account) => account.name === 'YS Cüzdan',
    today: '2026-12-16'
  });
  assert.equal(balances.Nakit, 3200);
  assert.equal(balances['YS Cüzdan'], -2883.28);
});

test('tarihli bakiye Nakit → YS Cüzdan transferinin iki tarafını da içerir', () => {
  const cash = { name: 'Nakit', type: 'cash', createdAt: '2026-01-01' };
  const wallet = { name: 'YS Cüzdan', type: 'cash', createdAt: '2026-01-01' };
  const transactions = [
    { date: '2026-12-16', type: 'transfer', transferAmount: 1200, fromAccount: 'Nakit', toAccount: 'YS Cüzdan' }
  ];
  const cashBalance = accountBalanceAtDateCore(
    cash, '2026-12-16', transactions, 2000, accountTypeOf, transferAmountOf, transferAccountsOf
  );
  const walletBalance = accountBalanceAtDateCore(
    wallet, '2026-12-16', transactions, -1683.28, accountTypeOf, transferAmountOf, transferAccountsOf
  );
  assert.equal(cashBalance, 800);
  assert.equal(walletBalance, -483.28);
});

test('YS cüzdan transferi iki hesap bakiyesini günceller; ayrı nakit yüklemesi yalnızca net nakit etkisini uygular', () => {
  const cash = { name: 'Nakit', type: 'cash', createdAt: '2026-01-01' };
  const transactions = [
    { date: '2026-01-02', type: 'transfer', transferAmount: 500, fromAccount: 'Nakit', toAccount: 'YS Cüzdan' },
    { date: '2026-01-03', type: 'transfer', transferAmount: 350, fromAccount: 'YS Cüzdan', toAccount: 'Nakit' },
    { date: '2026-01-04', type: 'ys_wallet', account: 'YS Cüzdan', amount: 900, ysWalletAction: 'cash_top_up', ysCashAccountName: 'Nakit', ysCashImpact: 125 }
  ];
  const balance = accountBalanceAtDateCore(
    cash, '2026-01-04', transactions, 1000,
    accountTypeOf, transferAmountOf, transferAccountsOf
  );
  assert.equal(balance, 725);
});


test('net worth loan liability uses remaining principal, not the sum of future installments', () => {
  const plan = {
    kind: 'loan', status: 'active', createdAt: '2026-01-01', initialPrincipal: 10000,
    schedule: [
      { principal: 3000, balanceAfter: 7000, payments: [{ date: '2026-02-01', principalPaid: 3000 }] },
      { principal: 3000, payments: [{ date: '2026-03-01', principalPaid: 1000 }] },
      { principal: 4000, payments: [] }
    ]
  };
  assert.equal(creditLoanPrincipalAsOfCore(plan, '2026-03-15'), 6000);
  assert.equal(creditLoanPrincipalAsOfCore(plan, '2026-02-15'), 7000);
  assert.equal(creditLoanPrincipalAsOfCore(plan, '2026-01-15'), 10000);
  assert.equal(creditLoanPrincipalAsOfCore(plan, '2025-12-31'), 0);
});

test('net worth loan liability ignores future interest and subtracts principal exactly once', () => {
  const plan = {
    kind: 'loan', status: 'active', createdAt: '2026-01-01', initialPrincipal: 10000,
    schedule: [{ principal: 10000, amount: 12500, payments: [] }]
  };
  const remainingPrincipal = creditLoanPrincipalAsOfCore(plan, '2026-02-01');
  const totals = accountSummaryTotalsCore(8000, 0, remainingPrincipal);
  assert.equal(remainingPrincipal, 10000);
  assert.equal(totals.liabilities, 10000);
  assert.equal(totals.net, -2000);
});


test('YS firma ek bakiyesi mahsuplaşırken alınan tutarın tamamı Ana Nakit’e eklenir', () => {
  const result = ysCompanyCreditAllocationCore(-1683.28, 511.72, 1269);
  assert.equal(result.valid, true);
  assert.equal(result.ysBalanceAfter, -414.28);
  assert.equal(result.cashIncome, 1269);
  assert.equal(result.cashBalanceAfter, 1780.72);
});

test('YS firma ek bakiyesi pozitif cüzdanda da yalnızca alınan gerçek tutarı Ana Nakit’e ekler', () => {
  const result = ysCompanyCreditAllocationCore(300, 2000, 500);
  assert.equal(result.ysBalanceAfter, 800);
  assert.equal(result.cashIncome, 500);
  assert.equal(result.cashBalanceAfter, 2500);
});

test('YS firma ek bakiyesi sıfır veya negatif tutarı kabul etmez', () => {
  const result = ysCompanyCreditAllocationCore(-100, 250, 0);
  assert.equal(result.valid, false);
  assert.equal(result.ysBalanceAfter, -100);
  assert.equal(result.cashBalanceAfter, 250);
});

test('YS bakiye dökümü açılış, cüzdan hareketi ve transferleri ayrı gösterip ana hesaplamayla eşleşir', () => {
  const account = { name: 'YS Cüzdan', type: 'cash', createdAt: '2026-01-01' };
  const transactions = [
    { date: '2026-01-02', type: 'ys_wallet', account: 'YS Cüzdan', amount: -1016.59 },
    { date: '2026-01-03', type: 'ys_wallet', account: 'YS Cüzdan', amount: 300 },
    { date: '2026-01-04', type: 'transfer', transferAmount: 200, fromAccount: 'Nakit', toAccount: 'YS Cüzdan' },
    { date: '2026-01-05', type: 'transfer', transferAmount: 50, fromAccount: 'YS Cüzdan', toAccount: 'Nakit' },
    { date: '2026-01-06', type: 'income', account: 'YS Cüzdan', amount: 10 },
    { date: '2026-01-07', type: 'ys_wallet', account: 'YS Cüzdan', amount: 999, ysWalletReleaseIncome: true },
    { date: '2026-01-09', type: 'ys_wallet', account: 'YS Cüzdan', amount: 999 }
  ];
  const breakdown = ysWalletBalanceBreakdownCore(
    account, '2026-01-08', transactions, -500,
    accountTypeOf, transferAmountOf, transferAccountsOf
  );
  // Match the runtime normalizer: automatic mirror rows are excluded before ledger calculation.
  const normalized = transactions.filter((transaction) => transaction
    && transaction.ysCompanyCashIncome !== true
    && transaction.ysWalletReleaseIncome !== true
    && transaction.ysTipExpense !== true);
  const calculated = accountBalanceAtDateCore(
    account, '2026-01-08', normalized, -500,
    accountTypeOf, transferAmountOf, transferAccountsOf
  );
  assert.equal(breakdown.opening, -500);
  assert.equal(breakdown.walletMovements, -716.59);
  assert.equal(breakdown.transferIn, 200);
  assert.equal(breakdown.transferOut, 50);
  assert.equal(breakdown.otherMovements, 10);
  assert.equal(breakdown.total, calculated);
  assert.equal(breakdown.total, -1056.59);
});


test('YS tahsilatında pozitif kalan YS Cüzdan bakiyesi fiziksel nakitle birlikte YS Nakit’e aktarılır', () => {
  const accounts = [
    { name: 'Nakit', type: 'cash', openingBalance: 200 },
    { name: 'YS Nakit', type: 'cash', openingBalance: 0, ysCashLedgerStartAt: '2026-12-20T00:00:00.000Z' },
    { name: 'YS Cüzdan', type: 'cash', openingBalance: 300 }
  ];
  const settlement = {
    id: 'settlement-1', date: '2026-12-20', type: 'ys_wallet',
    account: 'YS Cüzdan', ysWalletAction: 'weekly_settlement', amount: 1000,
    createdAt:'2026-12-20T08:00:00.000Z'
  };
  const collection = {
    id: 'collection-1', date: '2026-12-21', type: 'ys_wallet',
    account: 'YS Cüzdan', ysWalletAction: 'customer_collection',
    amount: -408.99, physicalCash: 410, ysCashAmount: 408.99,
    ysCashAccountName: 'YS Nakit', ysCashImpact: 410,
    cashDifference: 1.01, ysPhysicalCashToCash: true,
    ysBalanceBefore:1300,ysBalanceAfter:891.01,ysPositiveBalanceTransferred:891.01,
    ysReconciliationId:'collection-1',createdAt: '2026-12-21T10:00:00.000Z'
  };
  const sweep = {
    id:'collection-1-sweep',type:'transfer',fromAccount:'YS Cüzdan',toAccount:'YS Nakit',
    transferAmount:891.01,amount:0,ysPositiveBalanceSweep:true,ysReconciliationId:'collection-1',
    date:'2026-12-21',createdAt:'2026-12-21T10:00:00.001Z'
  };
  const isYsCourierAccount = (account) => account.name === 'YS Cüzdan';
  const transactions=[settlement,collection,sweep];
  const afterSettlement = computedBalancesCore(accounts, [settlement], {
    today: '2026-12-22', accountTypeOf, isYsCourierAccount
  });
  assert.equal(afterSettlement['YS Cüzdan'], 1300);
  assert.equal(afterSettlement.Nakit, 200);

  const afterCollection = computedBalancesCore(accounts, transactions, {
    today: '2026-12-22', accountTypeOf, isYsCourierAccount
  });
  assert.equal(afterCollection['YS Cüzdan'], 0);
  assert.equal(afterCollection['YS Nakit'], 1301.01);
  assert.equal(afterCollection.Nakit, 200);

  const cashAsOf = accountBalanceAtDateCore(
    accounts[0], '2026-12-22', transactions, 200,
    accountTypeOf, transferAmountOf, transferAccountsOf, null,
    '2026-12-20T00:00:00.000Z'
  );
  assert.equal(cashAsOf, 200);
});
test('YS tahsilat açığı YS Nakit hesabına alınır ve Ana Nakit bakiyesini etkilemez', () => {
  const accounts = [
    { name: 'Nakit', type: 'cash', openingBalance: 200 },
    { name: 'YS Nakit', type: 'cash', openingBalance: 0 },
    { name: 'YS Cüzdan', type: 'cash', openingBalance: 300 }
  ];
  const collection = {
    date: '2026-12-21', type: 'ys_wallet', account: 'YS Cüzdan',
    ysWalletAction: 'customer_collection', amount: -420,
    physicalCash: 415, ysCashAmount: 420, cashDifference: -5,
    ysCashAccountName: 'YS Nakit', ysCashImpact: 415,
    ysTipAccountName: 'Nakit', ysPhysicalCashToCash: true
  };
  const balances = computedBalancesCore(accounts, [collection], {
    today: '2026-12-22', accountTypeOf,
    isYsCourierAccount: (account) => account.name === 'YS Cüzdan'
  });
  assert.equal(balances['YS Cüzdan'], -120);
  assert.equal(balances['YS Nakit'], 415);
  assert.equal(balances.Nakit, 200);
});

test('önceki YS müşteri tahsilatları yeni fiziki nakit aktarımını otomatik devralmaz', () => {
  const accounts = [
    { name: 'Nakit', type: 'cash', openingBalance: 200 },
    { name: 'YS Cüzdan', type: 'cash', openingBalance: 300 }
  ];
  const legacyCollection = {
    date: '2026-12-20', type: 'ys_wallet', account: 'YS Cüzdan',
    ysWalletAction: 'customer_collection', amount: -408.99,
    physicalCash: 410, ysCashAmount: 408.99
  };
  const balances = computedBalancesCore(accounts, [legacyCollection], {
    today: '2026-12-22', accountTypeOf,
    isYsCourierAccount: (account) => account.name === 'YS Cüzdan'
  });
  assert.equal(balances.Nakit, 200);
  assert.equal(balances['YS Cüzdan'], -108.99);
});

test('YS Nakit başlangıç tarihi eski kayıtları dışarıda bırakır, yeni zaman damgasını dahil eder',()=>{
 const s='2026-12-28T03:00:00.000Z';
 assert.equal(isAfterLedgerStartCore({date:'2026-12-28'},s),false);
 assert.equal(isAfterLedgerStartCore({date:'2026-12-28',createdAt:'2026-12-28T03:01:00.000Z'},s),true);
});
test('Bahşiş Kutusu yalnız yeni dönemin pozitif farkını toplar ve kısmi aktarımları düşer',()=>{
 const s='2026-12-28T03:00:00.000Z',txs=[
  {type:'ys_wallet',ysWalletAction:'customer_collection',cashDifference:10,createdAt:'2026-12-28T02:59:00.000Z'},
  {type:'ys_wallet',ysWalletAction:'customer_collection',cashDifference:3.31,createdAt:'2026-12-28T03:10:00.000Z'},
  {type:'ys_wallet',ysWalletAction:'customer_collection',cashDifference:-5,createdAt:'2026-12-28T03:20:00.000Z'},
  {type:'ys_wallet',ysWalletAction:'customer_collection',cashDifference:2,createdAt:'2026-12-28T03:30:00.000Z'},
  {type:'transfer',transferAmount:1.31,ysTipTransfer:true,createdAt:'2026-12-28T03:40:00.000Z'}
 ];
 assert.equal(ysTipJarBalanceCore(txs,s),4);
});
test('YS Nakit sıfırlamasından önceki tahsilatlar YS Nakit’e taşınmaz, eski bahşiş Ana Nakit’te korunur',()=>{
 const s='2026-12-28T03:00:00.000Z',a=[
  {name:'Nakit',type:'cash',openingBalance:200},
  {name:'YS Nakit',type:'cash',openingBalance:0,ysCashLedgerStartAt:s},
  {name:'YS Cüzdan',type:'cash',openingBalance:300}
 ];
 const t={date:'2026-12-28',type:'ys_wallet',account:'YS Cüzdan',ysWalletAction:'customer_collection',amount:-408.99,physicalCash:410,ysCashAmount:408.99,cashDifference:1.01,ysCashAccountName:'YS Nakit',ysCashImpact:410,ysPhysicalCashToCash:true,createdAt:'2026-12-28T02:59:00.000Z'};
 const b=computedBalancesCore(a,[t],{today:'2026-12-28',accountTypeOf,isYsCourierAccount:x=>x.name==='YS Cüzdan'});
 assert.equal(b['YS Nakit'],0);assert.equal(b.Nakit,201.01);
});
test('YS Nakit Ana Nakite aktarılınca yalnızca iki hesap transfer kadar değişir, YS Cüzdan korunur', () => {
  const ledgerStart = '2026-12-28T00:00:00.000Z';
  const accounts = [
    { name: 'Nakit', type: 'cash', openingBalance: 200 },
    { name: 'YS Nakit', type: 'cash', openingBalance: 2867.09, ysCashLedgerStartAt: ledgerStart },
    { name: 'YS Cüzdan', type: 'cash', openingBalance: -100 }
  ];
  const transfer = {
    id: 'ys-cash-to-ana-cash', date: '2026-12-28', type: 'transfer',
    transferAmount: 2867.09, fromAccount: 'YS Nakit', toAccount: 'Nakit',
    createdAt: '2026-12-28T12:00:00.000Z'
  };
  const laterSettlement = {
    id: 'later-wallet-settlement', date: '2026-12-28', type: 'ys_wallet',
    account: 'YS Cüzdan', ysWalletAction: 'weekly_settlement', amount: 200,
    createdAt: '2026-12-28T13:00:00.000Z'
  };
  const balances = computedBalancesCore(accounts, [transfer, laterSettlement], {
    today: '2026-12-28', accountTypeOf, isYsCourierAccount: account => account.name === 'YS Cüzdan'
  });
  assert.equal(balances['YS Nakit'], 0);
  assert.equal(balances.Nakit, 3067.09);
  assert.equal(balances['YS Cüzdan'], 100);
});

test('YS Nakit → Ana Nakit transferi iki hesabı dengeler; YS Cüzdan bakiyesi değişmez', () => {
  const accounts = [
    { name: 'Ana Nakit', type: 'cash', openingBalance: 200 },
    { name: 'YS Nakit', type: 'cash', openingBalance: 674.49, ysCashLedgerStartAt: '2026-12-28T00:00:00.000Z' },
    { name: 'YS Cüzdan', type: 'cash', openingBalance: 299.86 }
  ];
  const transfer = {
    id: 'ys-cash-transfer-balance-check',
    type: 'transfer',
    date: '2026-12-28',
    transferAmount: 674.49,
    fromAccount: 'YS Nakit',
    toAccount: 'Ana Nakit',
    createdAt: '2026-12-28T12:00:00.000Z'
  };
  const balances = computedBalancesCore(accounts, [transfer], {
    today: '2026-12-28',
    accountTypeOf,
    isYsCourierAccount: (account) => account.name === 'YS Cüzdan'
  });
  assert.equal(balances['YS Nakit'], 0);
  assert.equal(balances['Ana Nakit'], 874.49);
  assert.equal(balances['YS Cüzdan'], 299.86);
});

test('Eski YS Nakit transferleri yeni YS bakiyesine dahil edilmez, karşı hesap geçmişi korunur',()=>{
 const a=[{name:'Nakit',type:'cash',openingBalance:200},{name:'YS Nakit',type:'cash',openingBalance:0,ysCashLedgerStartAt:'2026-12-28T03:00:00.000Z'},{name:'YS Cüzdan',type:'cash',openingBalance:300}];
 const t={type:'transfer',amount:0,transferAmount:50,fromAccount:'YS Nakit',toAccount:'Nakit',date:'2026-12-27',createdAt:'2026-12-27T12:00:00.000Z'};
 const b=computedBalancesCore(a,[t],{today:'2026-12-28'});
 assert.equal(b['YS Nakit'],0);assert.equal(b.Nakit,250);
});


test('YS Nakit yeni dönem sıfırlaması eski hareketleri dışarıda bırakır ve Ana Nakit eski bahşişini yeniden eklemez', () => {
  const oldLedgerStart = '2026-12-01T00:00:00.000Z';
  const resetAt = '2026-12-29T00:00:00.000Z';
  const original = {
    name: 'YS Nakit', type: 'cash', openingBalance: 90, balance: 90,
    ysCashLedgerStartAt: oldLedgerStart, ysCashLedgerResetVersion: 1,
    cashBalanceReconciledAt: '2026-12-20T00:00:00.000Z',
    cashBalanceReconciledValue: 90
  };
  const reset = resetYsCashLedgerCore(original, resetAt);
  assert.equal(reset.openingBalance, 0);
  assert.equal(reset.balance, 0);
  assert.equal(reset.ysCashLedgerStartAt, resetAt);
  assert.equal(reset.ysCashLegacyTipStartAt, oldLedgerStart);
  assert.equal(reset.cashBalanceReconciledAt, null);
  assert.equal(reset.cashBalanceReconciledValue, null);
  assert.equal(original.openingBalance, 90);
});

test('Normal Nakit geçmişi sıfırlanınca eski kayıtlar korunur ancak yeni bakiyeye katılmaz', () => {
  const original = {
    id: 1, name: 'Nakit', type: 'cash', openingBalance: 800, balance: 800,
    cashBalanceReconciledAt: '2026-12-24T10:53:16.879Z',
    cashBalanceReconciledValue: 308.35
  };
  const resetAt = '2026-12-29T03:00:00.000Z';
  const reset = resetCashLedgerCore(original, resetAt);
  assert.equal(reset.cashBalanceReconciledAt, resetAt);
  assert.equal(reset.cashBalanceReconciledValue, 0);
  assert.equal(reset.openingBalance, 800);
  assert.equal(original.cashBalanceReconciledAt, '2026-12-24T10:53:16.879Z');
  assert.equal(reset.cashLedgerResetVersion, 1);
  assert.deepEqual(reset.cashBalanceReconciliationHistory, [
    { at: '2026-12-24T10:53:16.879Z', value: 308.35 }
  ]);
  assert.deepEqual(cashReconciliationBaselineCore(reset, '2026-12-25'), {
    active: true, at: Date.parse('2026-12-24T10:53:16.879Z'), value: 308.35
  });
  assert.deepEqual(cashReconciliationBaselineCore(reset, '2026-12-29'), {
    active: true, at: Date.parse(resetAt), value: 0
  });
  assert.equal(resetCashLedgerCore({ name: 'YS Nakit', type: 'cash' }, resetAt), null);
  assert.equal(resetCashLedgerCore({ name: 'Banka', type: 'bank' }, resetAt), null);

  const history = [
    { id: 'old-income', type: 'income', account: 'Nakit', amount: 1000, date: '2026-12-28', createdAt: '2026-12-28T12:00:00.000Z' },
    { id: 'old-expense', type: 'expense', account: 'Nakit', amount: -200, date: '2026-12-28', createdAt: '2026-12-28T13:00:00.000Z' },
    { id: 'new-income', type: 'income', account: 'Nakit', amount: 75, date: '2026-12-29', createdAt: '2026-12-29T03:01:00.000Z' }
  ];
  const retained = cashTransactionsAfterReconciliationCore(reset, history);
  assert.deepEqual(retained.map(tx => tx.id), ['new-income']);
  assert.equal(history.length, 3);
});

test('Banka 2.000 TL olarak mutabıklaştırılınca eski işlemler ve geçmiş tarihli bakiye korunur', () => {
  const bank = { name: 'Banka', type: 'bank', openingBalance: 0 };
  const transactions = [
    { id: 'old-income', type: 'income', account: 'Banka', amount: 1000,
      date: '2026-12-28', createdAt: '2026-12-28T10:00:00.000Z' },
    { id: 'old-expense', type: 'expense', account: 'Banka', amount: -524.23,
      date: '2026-12-28', createdAt: '2026-12-28T11:00:00.000Z' },
    { id: 'new-expense', type: 'expense', account: 'Banka', amount: -100,
      date: '2026-12-29', createdAt: '2026-12-29T03:01:00.000Z' }
  ];
  const before = computedBalancesCore([bank], transactions, { today: '2026-12-28', accountTypeOf });
  assert.equal(before.Banka, 475.77);

  const reconciledAt = '2026-12-29T03:00:00.000Z';
  const reconciled = reconcileBankBalanceCore(bank, 2000, reconciledAt);
  assert.equal(reconciled.balanceReconciledValue, 2000);
  assert.equal(reconciled.balanceReconciledAt, reconciledAt);
  assert.equal(bank.balanceReconciledAt, undefined);

  const after = computedBalancesCore([reconciled], transactions, { today: '2026-12-29', accountTypeOf });
  assert.equal(after.Banka, 1900);
  const historical = computedBalancesCore([reconciled], transactions, { today: '2026-12-28', accountTypeOf });
  assert.equal(historical.Banka, 475.77);
  assert.equal(transactions.length, 3);
  assert.equal(reconcileBankBalanceCore({ name: 'Kredi Kartı', type: 'credit' }, 2000, reconciledAt), null);
  assert.equal(reconcileBankBalanceCore({ name: 'Banka', type: 'bank' }, -1, reconciledAt), null);
});

test('Nakit reseti diğer hesap ve kurye hesaplarının geçmiş başlangıçlarını değiştirmez', () => {
  const reset = resetCashLedgerCore({ name: 'Nakit', type: 'cash', openingBalance: 0 }, '2026-12-29T03:00:00.000Z');
  const bank = { name: 'Banka', type: 'bank', openingBalance: 500 };
  const ysCash = { name: 'YS Nakit', type: 'cash', openingBalance: 0, ysCashLedgerStartAt: '2026-12-28T04:56:35.732Z' };
  assert.equal(reset.cashBalanceReconciledValue, 0);
  assert.equal(bank.openingBalance, 500);
  assert.equal(ysCash.ysCashLedgerStartAt, '2026-12-28T04:56:35.732Z');
});

test('YS Nakit reseti sonrası yalnız yeni tahsilatın fiziksel nakdi ve pozitif cüzdan kalanı YS Nakit’e geçer', () => {
  const resetAt = '2026-12-29T00:00:00.000Z';
  const legacyTipCutoff = '2026-12-01T00:00:00.000Z';
  const accounts = [
    { name: 'Ana Nakit', type: 'cash', openingBalance: 200 },
    { name: 'YS Nakit', type: 'cash', openingBalance: 0, ysCashLedgerStartAt: resetAt, ysCashLegacyTipStartAt: legacyTipCutoff },
    { name: 'YS Cüzdan', type: 'cash', openingBalance: 300 }
  ];
  const transactions = [
    { id:'old-collection',type:'ys_wallet',account:'YS Cüzdan',ysWalletAction:'customer_collection',amount:-100,
      physicalCash:100,ysCashAmount:100,ysCashImpact:100,ysCashAccountName:'YS Nakit',
      ysPhysicalCashToCash:true,cashDifference:20,createdAt:'2026-12-20T10:00:00.000Z',date:'2026-12-20' },
    { id:'new-collection',type:'ys_wallet',account:'YS Cüzdan',ysWalletAction:'customer_collection',amount:-80,
      physicalCash:80,ysCashAmount:80,ysCashImpact:80,ysCashAccountName:'YS Nakit',
      ysPhysicalCashToCash:true,cashDifference:10,ysBalanceBefore:200,ysBalanceAfter:120,
      ysPositiveBalanceTransferred:120,ysReconciliationId:'new-collection',
      createdAt:'2026-12-29T00:05:00.000Z',date:'2026-12-29' },
    { id:'new-positive-sweep',type:'transfer',fromAccount:'YS Cüzdan',toAccount:'YS Nakit',
      transferAmount:120,amount:0,ysPositiveBalanceSweep:true,ysReconciliationId:'new-collection',
      createdAt:'2026-12-29T00:05:00.001Z',date:'2026-12-29' }
  ];
  const balances = computedBalancesCore(accounts, transactions, {
    today: '2026-12-29',
    accountTypeOf,
    isYsCourierAccount: account => account.name === 'YS Cüzdan'
  });
  assert.equal(balances['YS Nakit'], 200);
  assert.equal(balances['YS Cüzdan'], 0);
  assert.equal(balances['Ana Nakit'], 200);
});
test('tarihli Ana Nakit bakiyesi reset öncesindeki legacy bahşişleri korur ama reset aralığını tekrar taşımaz', () => {
  const resetAt = '2026-12-29T00:00:00.000Z';
  const legacyTipCutoff = '2026-12-01T00:00:00.000Z';
  const cash = { name: 'Ana Nakit', type: 'cash', openingBalance: 200 };
  const transactions = [
    { type: 'ys_wallet', account: 'YS Cüzdan', ysWalletAction: 'customer_collection', amount: -50,
      ysCashAccountName: 'YS Nakit', ysPhysicalCashToCash: true, physicalCash: 50, cashDifference: 15,
      createdAt: '2026-11-25T10:00:00.000Z', date: '2026-11-25' },
    { type: 'ys_wallet', account: 'YS Cüzdan', ysWalletAction: 'customer_collection', amount: -60,
      ysCashAccountName: 'YS Nakit', ysPhysicalCashToCash: true, physicalCash: 60, cashDifference: 25,
      createdAt: '2026-12-20T10:00:00.000Z', date: '2026-12-20' }
  ];
  const balance = accountBalanceAtDateCore(
    cash, '2026-12-29', transactions, 200, accountTypeOf,
    transferAmountOf, transferAccountsOf, null, resetAt, legacyTipCutoff
  );
  assert.equal(balance, 215);
});


test('haftalık YS döngüsü: mahsuplaşma YS Nakit bakiyesini silmez; YS Nakit → Ana Nakit transferi kapatır', () => {
  const start = '2026-12-28T00:00:00.000Z';
  const accounts = [
    { name: 'Ana Nakit', type: 'cash', openingBalance: 200 },
    { name: 'YS Nakit', type: 'cash', openingBalance: 0, ysCashLedgerStartAt: start },
    { name: 'YS Cüzdan', type: 'cash', openingBalance: -100 }
  ];
  const transactions = [
    { id:'collection', type:'ys_wallet', account:'YS Cüzdan', ysWalletAction:'customer_collection',
      amount:-20, physicalCash:20, ysCashAmount:20, ysCashImpact:20, ysCashAccountName:'YS Nakit',
      ysPhysicalCashToCash:true, ysBalanceAfter:-120, date:'2026-12-28', createdAt:'2026-12-28T10:00:00.000Z' },
    { id:'settlement', type:'ys_wallet', account:'YS Cüzdan', ysWalletAction:'weekly_settlement',
      amount:200, date:'2026-12-29', createdAt:'2026-12-29T09:00:00.000Z' }
  ];
  const settled = computedBalancesCore(accounts, transactions, {
    today:'2026-12-29', accountTypeOf,
    isYsCourierAccount: account => account.name==='YS Cüzdan'
  });
  assert.equal(settled['YS Cüzdan'],80);
  assert.equal(settled['YS Nakit'],20);
  assert.equal(settled['Ana Nakit'],200);

  transactions.push({
    id:'cash-close', type:'transfer', transferAmount:20, fromAccount:'YS Nakit',
    toAccount:'Ana Nakit', date:'2026-12-29', createdAt:'2026-12-29T10:00:00.000Z'
  });
  const closed = computedBalancesCore(accounts, transactions, {
    today:'2026-12-29', accountTypeOf,
    isYsCourierAccount: account => account.name==='YS Cüzdan'
  });
  assert.equal(closed['YS Cüzdan'],80);
  assert.equal(closed['YS Nakit'],0);
  assert.equal(closed['Ana Nakit'],220);
});

test('YS Cüzdan pozitif kalırken YS Nakit önceki alacak ve uygulama tahsilatını alır', () => {
  const accounts=[
    {name:'YS Nakit',type:'cash',openingBalance:75,ysCashLedgerStartAt:'2026-12-28T00:00:00.000Z'},
    {name:'YS Cüzdan',type:'cash',openingBalance:500}
  ];
  const transactions=[
    {id:'settlement-only',type:'ys_wallet',account:'YS Cüzdan',ysWalletAction:'weekly_settlement',amount:200,createdAt:'2026-12-29T01:05:00.000Z',date:'2026-12-29'},
    {id:'positive-collection',type:'ys_wallet',account:'YS Cüzdan',ysWalletAction:'customer_collection',amount:-100,
      ysBalanceBefore:700,ysBalanceAfter:600,physicalCash:113,ysCashAmount:100,ysCashImpact:800,
      ysCashAccountName:'YS Nakit',ysPhysicalCashToCash:true,cashDifference:13,
      ysPriorReceivableToCash:700,createdAt:'2026-12-29T01:10:00.000Z',date:'2026-12-29'}
  ];
  const balances=computedBalancesCore(accounts,transactions,{
    today:'2026-12-29',accountTypeOf,isYsCourierAccount:a=>a.name==='YS Cüzdan'
  });
  assert.equal(balances['YS Cüzdan'],600);
  assert.equal(balances['YS Nakit'],875);
});
test('YS Nakit önceki pozitif alacak ile uygulama tahsilatını alır; YS Cüzdan bakiyesi korunur', () => {
  const accounts = [
    { name:'YS Nakit',type:'cash',openingBalance:0,ysCashLedgerStartAt:'2026-12-28T00:00:00.000Z' },
    { name:'YS Cüzdan',type:'cash',openingBalance:299.86 },
    { name:'Ana Nakit',type:'cash',openingBalance:200 }
  ];
  const collection = {
    id:'collection-299',type:'ys_wallet',account:'YS Cüzdan',ysWalletAction:'customer_collection',
    amount:-686.99,physicalCash:700,ysCashAmount:686.99,ysCashImpact:986.85,
    ysCashAccountName:'YS Nakit',ysPhysicalCashToCash:true,cashDifference:13.01,
    ysBalanceBefore:299.86,ysBalanceAfter:-387.13,ysBalanceFinalAfter:-387.13,
    ysPriorReceivableToCash:299.86,ysReconciliationId:'collection-299',
    date:'2026-12-29',createdAt:'2026-12-29T01:00:00.000Z'
  };
  const balances=computedBalancesCore(accounts,[collection],{
    today:'2026-12-29',accountTypeOf,isYsCourierAccount:a=>a.name==='YS Cüzdan'
  });
  assert.equal(balances['YS Nakit'],986.85);
  assert.equal(balances['YS Cüzdan'],-387.13);
  assert.equal(balances['Ana Nakit'],200);
});
test('YS Cüzdan eksiye düşerken YS Nakit önceki alacak ve uygulama tahsilatını alır; bahşiş dışarıda kalır', () => {
  const accounts=[
    {name:'YS Nakit',type:'cash',openingBalance:0,ysCashLedgerStartAt:'2026-12-28T00:00:00.000Z'},
    {name:'YS Cüzdan',type:'cash',openingBalance:299.86}
  ];
  const collection={
    id:'negative-collection',type:'ys_wallet',account:'YS Cüzdan',ysWalletAction:'customer_collection',
    amount:-686.99,ysBalanceBefore:299.86,ysBalanceAfter:-387.13,
    physicalCash:700,ysCashAmount:686.99,ysCashImpact:986.85,
    ysCashAccountName:'YS Nakit',ysPhysicalCashToCash:true,cashDifference:13.01,
    ysPriorReceivableToCash:299.86,date:'2026-12-29',createdAt:'2026-12-29T01:00:00.000Z'
  };
  const balances=computedBalancesCore(accounts,[collection],{
    today:'2026-12-29',accountTypeOf,isYsCourierAccount:a=>a.name==='YS Cüzdan'
  });
  assert.equal(balances['YS Cüzdan'],-387.13);
  assert.equal(balances['YS Nakit'],986.85);
});
test('legacy tip transfers never reduce YS Nakit and remain credited to Ana Nakit', () => {
  const accounts = [
    { name: 'YS Nakit', type: 'cash', openingBalance: 0, ysCashLedgerStartAt: '2026-12-01T00:00:00.000Z' },
    { name: 'Ana Nakit', type: 'cash', openingBalance: 200 }
  ];
  const legacyTipTransfer = {
    id: 'legacy-tip-transfer', type: 'transfer', date: '2026-12-30',
    transferAmount: 2867.09, fromAccount: 'YS Nakit', toAccount: 'Ana Nakit',
    ysTipTransfer: true, createdAt: '2026-12-30T12:00:00.000Z'
  };
  const balances = computedBalancesCore(accounts, [legacyTipTransfer], { today: '2026-12-31', accountTypeOf });
  assert.equal(balances['YS Nakit'], 0);
  assert.equal(balances['Ana Nakit'], 3067.09);
});

test('dated YS Nakit balance also excludes old Bahşiş Kutusu transfers', () => {
  const ysCash = { name: 'YS Nakit', type: 'cash', createdAt: '2026-01-01' };
  const legacyTipTransfer = {
    id: 'legacy-tip-transfer', type: 'transfer', date: '2026-12-30',
    transferAmount: 2867.09, fromAccount: 'YS Nakit', toAccount: 'Ana Nakit',
    ysTipTransfer: true
  };
  const balance = accountBalanceAtDateCore(
    ysCash, '2026-12-31', [legacyTipTransfer], 0,
    accountTypeOf, transferAmountOf, transferAccountsOf,
    (transaction, accountName) => transaction.ysTipTransfer === true && accountName === transferAccountsOf(transaction).from,
    '2026-12-01T00:00:00.000Z'
  );
  assert.equal(balance, 0);
});

test('YS Nakit history excludes Bahşiş Kutusu mirror and transfer rows but keeps real customer collections', () => {
  assert.equal(isYsCashHistoryTransactionCore({
    type: 'transfer', ysTipTransfer: true, fromAccount: 'YS Nakit', toAccount: 'Ana Nakit'
  }), false);
  assert.equal(isYsCashHistoryTransactionCore({
    type: 'income', ysTipIncome: true, account: 'YS Nakit', amount: 5
  }), false);
  assert.equal(isYsCashHistoryTransactionCore({
    type: 'expense', ysTipExpense: true, account: 'YS Nakit', amount: -5
  }), false);
  assert.equal(isYsCashHistoryTransactionCore({
    type: 'ys_wallet', ysWalletAction: 'customer_collection', account: 'YS Cüzdan', amount: -408.99
  }), true);
});


test('legacy tip-only income rows are not included in YS Nakit balances', () => {
  const ysCash = { name: 'YS Nakit', type: 'cash', openingBalance: 0, createdAt: '2026-01-01' };
  const tipMirror = {
    id: 'legacy-tip-mirror', type: 'income', date: '2026-12-30',
    account: 'YS Nakit', amount: 106.65, ysTipIncome: true
  };
  const current = computedBalancesCore([ysCash], [tipMirror], { today: '2026-12-31', accountTypeOf });
  assert.equal(current['YS Nakit'], 0);
  const historical = accountBalanceAtDateCore(
    ysCash, '2026-12-31', [tipMirror], 0,
    accountTypeOf, transferAmountOf, transferAccountsOf, null,
    '2026-12-01T00:00:00.000Z'
  );
  assert.equal(historical, 0);
});

test('YS Para Yatırma YS Cüzdanı artırırken aynı tutarı YS Nakit hesabından düşer', () => {
  const accounts = [
    { name: 'YS Nakit', type: 'cash', openingBalance: 986.85, ysCashLedgerStartAt: '2027-01-01T00:00:00.000Z' },
    { name: 'YS Cüzdan', type: 'cash', openingBalance: 212.87 }
  ];
  const transactions = [{
    id: 'deposit-600', date: '2027-01-02', createdAt: '2027-01-02T10:00:00.000Z',
    type: 'ys_wallet', account: 'YS Cüzdan', ysWalletAction: 'wallet_deposit', amount: 600
  }];
  const options = { isYsCourierAccount: (a) => a.name === 'YS Cüzdan', accountTypeOf, today: '2027-01-02' };
  const balances = computedBalancesCore(accounts, transactions, options);
  assert.equal(balances['YS Nakit'], 386.85);
  assert.equal(balances['YS Cüzdan'], 812.87);
  assert.equal(accountBalanceAtDateCore(
    accounts[0], '2027-01-02', transactions, 986.85,
    accountTypeOf, transferAmountOf, transferAccountsOf, null,
    accounts[0].ysCashLedgerStartAt
  ), 386.85);
});

test('YS Para Yatırma eski nakit defteri başlangıcından önce YS Nakit bakiyesini geriye dönük değiştirmez', () => {
  const accounts = [
    { name: 'YS Nakit', type: 'cash', openingBalance: 50, ysCashLedgerStartAt: '2027-01-03T00:00:00.000Z' },
    { name: 'YS Cüzdan', type: 'cash', openingBalance: 0 }
  ];
  const transactions = [{
    date: '2027-01-02', createdAt: '2027-01-02T10:00:00.000Z',
    type: 'ys_wallet', account: 'YS Cüzdan', ysWalletAction: 'wallet_deposit', amount: 100
  }];
  const balances = computedBalancesCore(accounts, transactions, {
    isYsCourierAccount: (a) => a.name === 'YS Cüzdan', accountTypeOf, today: '2027-01-03'
  });
  assert.equal(balances['YS Nakit'], 50);
  assert.equal(balances['YS Cüzdan'], 100);
});
