import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createBackupPayload,
  validateBackupPayload,
  sanitizeBackupData,
  analyzeRestoreIntegrity,
  applyDeletionTombstones,
  mergeDeletionMetadata,
  markDeleted,
  planAccountDeletion,
  applyAccountDeletion,
  validateTransactionEdit,
  mergeValue,
  resolveCloudConflict,
  createOfflineQueue,
  offlineSaveScenario,
  same,
  recoverPendingSnapshot
} from '../src/app/data-safety.js';

function sampleData(overrides = {}) {
  return {
    accounts: [
      { id: 'a1', name: 'Nakit', type: 'cash', openingBalance: 1000 },
      { id: 'a2', name: 'Banka', type: 'bank', openingBalance: 5000 },
      { id: 'a3', name: 'Kredi Kartı', type: 'credit', creditLimit: 10000, openingBalance: 10000 }
    ],
    transactions: [
      {
        id: 't1',
        type: 'income',
        name: 'Maaş',
        category: 'Maaş',
        amount: 20000,
        date: '2026-01-01',
        account: 'Banka'
      },
      {
        id: 't2',
        type: 'transfer',
        name: 'ATM',
        category: 'Transfer',
        amount: 0,
        transferAmount: 500,
        date: '2026-01-02',
        fromAccount: 'Banka',
        toAccount: 'Nakit',
        account: 'Nakit'
      },
      {
        id: 't3',
        type: 'debt',
        name: 'Ahmet ödeme',
        category: 'Borç',
        amount: -200,
        date: '2026-01-03',
        account: 'Nakit',
        debtId: 'd1'
      }
    ],
    categories: { income: ['Maaş'], expense: ['Market'] },
    debts: [
      {
        id: 'd1',
        person: 'Ahmet',
        direction: 'payable',
        amount: 1000,
        principalRemaining: 800,
        status: 'open'
      }
    ],
    goals: [{ id: 'g1', name: 'Tatil', targetAmount: 10000, savedAmount: 2000 }],
    recurring: [],
    budgets: {},
    settings: { theme: 'Açık', pin: '1234', security: true, profilePhoto: 'data:x' },
    creditPlans: [],
    _denge_deleted: {},
    ...overrides
  };
}

// ---------------------------------------------------------------------------
// Yedek alma ve geri yükleme
// ---------------------------------------------------------------------------

test('yedek: PIN ve güvenlik alanları dışa aktarılmaz', () => {
  const backup = createBackupPayload(sampleData());
  assert.equal(backup.app, 'Denge');
  assert.ok(backup.exportedAt);
  assert.equal(backup.settings.pin, undefined);
  assert.equal(backup.settings.security, undefined);
  assert.equal(backup.settings.profilePhoto, undefined);
  assert.equal(backup.settings.theme, 'Açık');
  assert.equal(backup.transactions.length, 3);
});

test('yedek: widget, bildirim, beklenen gelir ve geçmiş alanları korunur', () => {
  const source = sampleData({
    widgetNote: 'Yakıt bütçesi', notifications: [{ id: 'n1', title: 'Ödeme' }],
    netWorthHistory: [{ date: '2026-12-13', value: 1000 }],
    expectedIncomes: [{ id: 'e1', amount: 2500 }], reminders: [{ id: 'r1', title: 'Fatura' }],
    categoryIcons: { Yakıt: 'fuel' }
  });
  const backup = createBackupPayload(source);
  for (const key of ['widgetNote', 'notifications', 'netWorthHistory', 'expectedIncomes', 'reminders', 'categoryIcons']) assert.deepEqual(backup[key], source[key]);
  const restored = sanitizeBackupData(backup);
  for (const key of ['widgetNote', 'notifications', 'netWorthHistory', 'expectedIncomes', 'reminders', 'categoryIcons']) assert.deepEqual(restored[key], source[key]);
});

test('yedek: geçerli Denge payload doğrulanır', () => {
  const backup = createBackupPayload(sampleData());
  const result = validateBackupPayload(JSON.stringify(backup));
  assert.equal(result.ok, true);
  assert.equal(result.isFix, false);
});

test('yedek: bozuk JSON reddedilir', () => {
  const result = validateBackupPayload('{not json');
  assert.equal(result.ok, false);
  assert.match(result.error, /JSON/);
});

test('yedek: accounts/transactions eksik payload reddedilir', () => {
  const result = validateBackupPayload({ foo: 1 });
  assert.equal(result.ok, false);
});

test('yedek: round-trip sanitize transfer amount=0 ve transferAmount korur', () => {
  const backup = createBackupPayload(sampleData());
  const sanitized = sanitizeBackupData(backup);
  const transfer = sanitized.transactions.find((t) => t.type === 'transfer');
  assert.ok(transfer);
  assert.equal(transfer.amount, 0);
  assert.equal(transfer.transferAmount, 500);
  assert.equal(transfer.fromAccount, 'Banka');
  assert.equal(transfer.toAccount, 'Nakit');
  assert.equal(sanitized.accounts.length, 3);
});

test('yedek: geri yükleme ilişki bütünlüğü sağlam veri için ok', () => {
  const sanitized = sanitizeBackupData(createBackupPayload(sampleData()));
  const report = analyzeRestoreIntegrity(sanitized);
  assert.equal(report.ok, true);
  assert.equal(report.transferOk, 1);
  assert.equal(report.transferBroken, 0);
  assert.equal(report.debtTxLinked, 1);
  assert.equal(report.debtTxOrphan, 0);
});

test('yedek: orphan transfer ve debt tx raporlanır', () => {
  const data = sanitizeBackupData(
    createBackupPayload(
      sampleData({
        transactions: [
          {
            id: 'bad-tr',
            type: 'transfer',
            amount: 0,
            transferAmount: 10,
            fromAccount: 'Yok',
            toAccount: 'Nakit',
            account: 'Nakit',
            date: '2026-01-01'
          },
          {
            id: 'bad-debt',
            type: 'debt',
            amount: -50,
            debtId: 'missing',
            account: 'Nakit',
            date: '2026-01-01'
          }
        ]
      })
    )
  );
  const report = analyzeRestoreIntegrity(data);
  assert.equal(report.ok, false);
  assert.equal(report.transferBroken, 1);
  assert.equal(report.debtTxOrphan, 1);
});

// ---------------------------------------------------------------------------
// Cloud çakışma
// ---------------------------------------------------------------------------

test('çakışma: aynı kayıt iki cihazda farklı alan → alan birleşir, yerel skaler kazanır', () => {
  const base = {
    transactions: [{ id: 't1', name: 'Market', amount: -100, note: '' }]
  };
  const local = {
    transactions: [{ id: 't1', name: 'Market', amount: -120, note: 'yerel' }]
  };
  const remote = {
    transactions: [{ id: 't1', name: 'Market XL', amount: -100, note: '' }]
  };
  const merged = mergeValue(base, local, remote);
  const tx = merged.transactions.find((t) => t.id === 't1');
  // amount local değişti, name remote değişti
  assert.equal(tx.amount, -120);
  assert.equal(tx.name, 'Market XL');
  assert.equal(tx.note, 'yerel');
});

test('çakışma: eski cihazda eksik kalan iade kaydı tombstone yoksa korunur', () => {
  const refund = {
    id: 'refund-1', type: 'refund', amount: 1429.10,
    account: 'Banka', refundOfTransactionId: 'expense-1'
  };
  const base = { transactions: [{ id: 'expense-1', type: 'expense', amount: -1429.10 }, refund] };
  const staleLocal = { transactions: [{ id: 'expense-1', type: 'expense', amount: -1429.10 }], _denge_deleted: {} };
  const remote = { transactions: [{ id: 'expense-1', type: 'expense', amount: -1429.10 }, refund], _denge_deleted: {} };
  const resolved = resolveCloudConflict(base, staleLocal, remote);
  assert.deepEqual(resolved.transactions.find((tx) => tx.id === 'refund-1'), refund);
});

test('çakışma: bir cihaz siler diğer düzenler → tombstone silmeyi korur', () => {
  const base = {
    transactions: [
      { id: 't1', type: 'expense', amount: -50 },
      { id: 't2', type: 'income', amount: 10 }
    ],
    _denge_deleted: {}
  };
  const local = markDeleted(base, 'transactions', 't1');
  const remote = {
    transactions: [
      { id: 't1', type: 'expense', amount: -80, name: 'düzenlendi' },
      { id: 't2', type: 'income', amount: 10 }
    ],
    _denge_deleted: {}
  };
  const resolved = resolveCloudConflict(base, local, remote);
  assert.ok(resolved._denge_deleted.transactions.t1);
  assert.equal(
    resolved.transactions.find((t) => t.id === 't1'),
    undefined
  );
  assert.ok(resolved.transactions.find((t) => t.id === 't2'));
});

test('çakışma: iki cihaz farklı yeni kayıt ekler → her ikisi kalır', () => {
  const base = { transactions: [{ id: 't0', amount: 1 }] };
  const local = {
    transactions: [
      { id: 't0', amount: 1 },
      { id: 't-local', amount: 2 }
    ]
  };
  const remote = {
    transactions: [
      { id: 't0', amount: 1 },
      { id: 't-remote', amount: 3 }
    ]
  };
  const merged = mergeValue(base, local, remote);
  const ids = merged.transactions.map((t) => t.id).sort();
  assert.deepEqual(ids, ['t-local', 't-remote', 't0']);
});

test('çakışma: remote base ile aynı, local değişti → local korunur', () => {
  const base = { settings: { theme: 'Açık', language: 'tr' } };
  const local = { settings: { theme: 'Koyu', language: 'tr' } };
  const remote = { settings: { theme: 'Açık', language: 'tr' } };
  const merged = mergeValue(base, local, remote);
  assert.equal(merged.settings.theme, 'Koyu');
});

// ---------------------------------------------------------------------------
// Silme ve düzenleme ilişkileri
// ---------------------------------------------------------------------------

test('silme: tombstone koleksiyondan çıkarır ve işaretler', () => {
  const data = sampleData();
  const next = markDeleted(data, 'transactions', 't1', '2026-06-01T00:00:00.000Z');
  assert.equal(next.transactions.find((t) => t.id === 't1'), undefined);
  assert.equal(next._denge_deleted.transactions.t1, '2026-06-01T00:00:00.000Z');
  assert.equal(next.transactions.length, 2);
});

test('silme: hesap silmede debt işlemleri korunur, transferler tombstone olur', () => {
  const data = sampleData();
  const plan = planAccountDeletion(data, 'Nakit');
  assert.ok(plan.relatedTransactionIds.includes('t2')); // transfer
  assert.ok(plan.relatedTransactionIds.includes('t1') === false);
  // debt t3 Nakit hesabında ama preserveDebtTx default true
  assert.equal(plan.relatedTransactionIds.includes('t3'), false);

  const after = applyAccountDeletion(data, 'Nakit');
  assert.equal(
    after.accounts.find((a) => a.name === 'Nakit'),
    undefined
  );
  assert.ok(after._denge_deleted.transactions.t2);
  // debt tx remains
  assert.ok(after.transactions.find((t) => t.id === 't3'));
});

test('düzenleme: transfer bütünlüğü kontrolü', () => {
  const names = new Set(['Nakit', 'Banka']);
  const bad = validateTransactionEdit(
    null,
    {
      type: 'transfer',
      amount: 100,
      transferAmount: 100,
      fromAccount: 'Nakit',
      toAccount: 'Nakit'
    },
    names
  );
  assert.equal(bad.ok, false);
  assert.ok(bad.issues.some((i) => /aynı/.test(i)));

  const good = validateTransactionEdit(
    null,
    {
      type: 'transfer',
      amount: 0,
      transferAmount: 100,
      fromAccount: 'Nakit',
      toAccount: 'Banka'
    },
    names
  );
  assert.equal(good.ok, true);
});

test('düzenleme: debtId değiştirilemez', () => {
  const result = validateTransactionEdit(
    { type: 'debt', debtId: 'd1' },
    { type: 'debt', debtId: 'd2', amount: -10 },
    new Set()
  );
  assert.equal(result.ok, false);
  assert.ok(result.issues.some((i) => /debtId/.test(i)));
});

test('silme metadata birleşimi her iki tarafın tombstone\'larını korur', () => {
  const a = markDeleted(sampleData(), 'transactions', 't1');
  const b = markDeleted(sampleData(), 'goals', 'g1');
  const merged = mergeDeletionMetadata(a, b);
  assert.ok(merged._denge_deleted.transactions.t1);
  assert.ok(merged._denge_deleted.goals.g1);
  assert.equal(merged.transactions.find((t) => t.id === 't1'), undefined);
  assert.equal(merged.goals.find((g) => g.id === 'g1'), undefined);
});

// ---------------------------------------------------------------------------
// Çevrimdışı işlem senaryoları
// ---------------------------------------------------------------------------

test('çevrimdışı: kayıt yerel ve kuyruğa yazılır, remote değişmez', () => {
  const queue = createOfflineQueue();
  const remote = { transactions: [] };
  const local = { transactions: [] };
  const result = offlineSaveScenario({
    localData: local,
    mutation: (d) => {
      d.transactions.push({ id: 'off1', amount: 5 });
      return d;
    },
    isOnline: false,
    queue,
    remoteStore: remote
  });
  assert.equal(result.queued, true);
  assert.equal(result.synced, false);
  assert.equal(result.local.transactions.length, 1);
  assert.equal(remote.transactions.length, 0);
  assert.equal(queue.size(), 1);
});

test('çevrimdışı → online: kuyruk flush ile remote eşitlenir', () => {
  const queue = createOfflineQueue();
  const remote = { transactions: [] };
  offlineSaveScenario({
    localData: { transactions: [] },
    mutation: (d) => {
      d.transactions.push({ id: 'off2', amount: 9 });
      return d;
    },
    isOnline: false,
    queue,
    remoteStore: remote
  });
  assert.equal(queue.size(), 1);
  const flush = queue.flush(true, (payload) => {
    remote.transactions = payload.transactions.slice();
  });
  assert.equal(flush.flushed, 1);
  assert.equal(flush.remaining, 0);
  assert.equal(remote.transactions[0].id, 'off2');
});

test('çevrimdışı: flush online değilken işlemmez', () => {
  const queue = createOfflineQueue();
  queue.enqueue({ x: 1 });
  const result = queue.flush(false, () => {
    throw new Error('should not run');
  });
  assert.equal(result.flushed, 0);
  assert.equal(result.remaining, 1);
  assert.equal(result.reason, 'offline');
});

test('çevrimdışı: online kayıt doğrudan senkron sayılır', () => {
  const queue = createOfflineQueue();
  const remote = { transactions: [] };
  const result = offlineSaveScenario({
    localData: { transactions: [] },
    mutation: (d) => {
      d.transactions.push({ id: 'on1', amount: 1 });
      return d;
    },
    isOnline: true,
    queue,
    remoteStore: remote
  });
  assert.equal(result.synced, true);
  assert.equal(remote.transactions[0].id, 'on1');
});

test('same: deterministik karşılaştırma', () => {
  assert.equal(same({ a: 1, b: 2 }, { b: 2, a: 1 }), true);
  assert.equal(same({ a: 1 }, { a: 2 }), false);
});

test('eşitleme açılışı: bekleyen yerel anlık görüntü eski cihaz önbelleğinden geri yüklenir', () => {
  const current = {
    accounts: [{ id: 'bank', name: 'Banka', openingBalance: 1000 }],
    transactions: [{ id: 'expense-1', type: 'expense', amount: -1429.10, account: 'Banka' }]
  };
  const pending = {
    savedAt: '2026-12-14T20:00:00.000Z',
    payload: {
      accounts: [{ id: 'bank', name: 'Banka', openingBalance: 1000 }],
      transactions: [
        { id: 'expense-1', type: 'expense', amount: -1429.10, account: 'Banka' },
        { id: 'refund-1', type: 'refund', amount: 1429.10, account: 'Banka', refundOfTransactionId: 'expense-1' }
      ]
    }
  };
  const recovered = recoverPendingSnapshot(current, pending);
  assert.equal(recovered.found, true);
  assert.equal(recovered.valid, true);
  assert.equal(recovered.payload.transactions.length, 2);
  assert.equal(recovered.payload.transactions.find((tx) => tx.type === 'refund').amount, 1429.10);
});

test('eşitleme açılışı: bozuk bekleyen paket sessizce eski veriyle değiştirilmez', () => {
  const current = { accounts: [], transactions: [{ id: 'local-1' }] };
  const recovered = recoverPendingSnapshot(current, { payload: { transactions: [] } });
  assert.equal(recovered.found, true);
  assert.equal(recovered.valid, false);
  assert.deepEqual(recovered.payload, current);
});

test('yedek temizleme: iade işlemi pozitif tutarı ve bağlantılı gider kimliğini korur', () => {
  const source = sampleData({
    transactions: [
      { id: 'expense-1', type: 'expense', name: 'Isıtıcı', amount: -1429.10, account: 'Banka', date: '2026-12-01' },
      { id: 'refund-1', type: 'refund', name: 'İade', amount: 1429.10, account: 'Banka', date: '2026-12-14', refundOfTransactionId: 'expense-1' }
    ]
  });
  const sanitized = sanitizeBackupData(source);
  const refund = sanitized.transactions.find((tx) => tx.id === 'refund-1');
  assert.ok(refund);
  assert.equal(refund.amount, 1429.10);
  assert.equal(refund.refundOfTransactionId, 'expense-1');
});
