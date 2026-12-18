import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cashReconciliationBaselineCore,
  cashTransactionsAfterReconciliationCore
} from '../src/app/finance-core.js';

const account = {
  name: 'Nakit',
  type: 'cash',
  openingBalance: 0,
  cashBalanceReconciledAt: '2026-12-17T00:13:00.756Z',
  cashBalanceReconciledValue: 1420
};

test('cash reconciliation amount becomes the baseline without replaying earlier YS settlements', () => {
  const transactions = [
    {
      id: 'before-firm-release',
      date: '2026-12-16',
      time: '20:10',
      createdAt: '2026-12-16T17:10:50.899Z',
      type: 'income',
      amount: 440.48,
      account: 'Nakit',
      ysWalletReleaseIncome: true
    },
    {
      id: 1797504469599.5366,
      date: '2026-12-17',
      time: '13:47',
      type: 'expense',
      amount: -600,
      account: 'Nakit'
    },
    {
      id: 'positive-tip',
      date: '2026-12-17',
      time: '23:43',
      createdAt: '2026-12-17T20:43:24.369Z',
      type: 'income',
      amount: 1.01,
      account: 'Nakit',
      ysTipIncome: true
    },
    {
      id: 1797581145204.3677,
      date: '2026-12-18',
      time: '11:05',
      type: 'expense',
      amount: -500,
      account: 'Nakit'
    },
    {
      id: 'wallet-only',
      date: '2026-12-18',
      time: '12:00',
      createdAt: '2026-12-18T09:00:00.000Z',
      type: 'ys_wallet',
      amount: -900,
      account: 'YS Cüzdan'
    }
  ];

  const baseline = cashReconciliationBaselineCore(account);
  assert.equal(baseline.active, true);
  assert.equal(baseline.value, 1420);

  const after = cashTransactionsAfterReconciliationCore(account, transactions);
  assert.equal(after.length, 4);
  const cashMovements = after
    .filter((tx) => tx.account === 'Nakit' && tx.type !== 'ys_wallet')
    .filter((tx) => tx.ysTipIncome !== true || Number(tx.amount) > 0)
    .filter((tx) => tx.ysCompanyCashIncome !== true && tx.ysWalletReleaseIncome !== true && tx.ysTipExpense !== true)
    .reduce((sum, tx) => sum + Number(tx.amount || 0), 0);

  assert.equal(Math.round((baseline.value + cashMovements) * 100) / 100, 321.01);
});

test('cash events at or before the reconciliation timestamp are excluded', () => {
  const transactions = [
    { id: 'same-time', createdAt: '2026-12-17T00:13:00.756Z', date: '2026-12-17', time: '03:13', amount: -10, account: 'Nakit', type: 'expense' },
    { id: 'one-ms-later', createdAt: '2026-12-17T00:13:00.757Z', date: '2026-12-17', time: '03:13', amount: -5, account: 'Nakit', type: 'expense' }
  ];
  assert.deepEqual(
    cashTransactionsAfterReconciliationCore(account, transactions).map((tx) => tx.id),
    ['one-ms-later']
  );
});

test('accounts without a valid reconciliation retain the complete transaction history', () => {
  const noBaseline = { name: 'Banka', openingBalance: 50 };
  const transactions = [{ id: 'legacy', date: '2026-12-01', amount: -10, account: 'Banka' }];
  assert.equal(cashReconciliationBaselineCore(noBaseline).active, false);
  assert.equal(cashTransactionsAfterReconciliationCore(noBaseline, transactions).length, 1);
});
