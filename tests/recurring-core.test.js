import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  recurringMonthKey,
  recurringDateISO,
  recurringDueDate,
  recurringActivationDate,
  shouldQueueRecurringExpense,
  isRecurringOccurrenceCompleted,
  mergePendingRecurringRecord,
  buildRecurringExpectedRecord
} from '../src/app/recurring-core.js';

test('tekrarlayan vade: 29/30/31 günleri kısa aylarda ay sonuna sabitlenir', () => {
  assert.equal(recurringDateISO(recurringDueDate(2028, 1, 31)), '2028-02-29');
  assert.equal(recurringDateISO(recurringDueDate(2027, 1, 31)), '2027-02-28');
  assert.equal(recurringDateISO(recurringDueDate(2027, 3, 31)), '2027-04-30');
});

test('tekrarlayan vade: ay anahtarı yerel tarihten doğru üretilir', () => {
  const due = recurringDueDate(2026, 11, 15);
  assert.equal(recurringMonthKey(due), '2026-12');
  assert.equal(recurringDateISO(due), '2026-12-15');
});

test('bekleyen gider: varsayılan bir gün önce ve seçilen üç gün önce kuyruğa girer', () => {
  const due = new Date(2026, 11, 20, 12);
  const record = { id: 'rent-1', active: true, createdAt: '2026-01-01T12:00:00.000Z' };
  assert.equal(recurringDateISO(recurringActivationDate(due, 1)), '2026-12-19');
  assert.equal(shouldQueueRecurringExpense({ record, dueDate: due, today: '2026-12-18', leadDays: 1 }), false);
  assert.equal(shouldQueueRecurringExpense({ record, dueDate: due, today: '2026-12-19', leadDays: 1 }), true);
  assert.equal(shouldQueueRecurringExpense({ record, dueDate: due, today: '2026-12-17', leadDays: 3 }), true);
  assert.equal(shouldQueueRecurringExpense({ record, dueDate: due, today: '2026-12-16', leadDays: 3 }), false);
});

test('bekleyen gider: kayıt vade tarihinden sonra oluşturulduysa geçmiş aya borç üretmez', () => {
  const due = new Date(2026, 11, 10, 12);
  const record = { id: 'late-plan', active: true, createdAt: '2026-12-11T09:00:00.000Z' };
  assert.equal(shouldQueueRecurringExpense({ record, dueDate: due, today: '2026-12-29', leadDays: 1 }), false);
});

test('eski tip alanı eksik düzenli kayıtlar gider olarak korunur', () => {
  const record = { id: 'legacy-rent', name: 'Eski kira', amount: 500, category: 'Kira', account: 'Banka' };
  const pending = buildRecurringExpectedRecord(record, '2026-12', new Date(2026, 11, 5, 12));
  assert.equal(pending.kind, 'expense');
  assert.match(pending.id, /^expected-expense-recurring-/);
});

test('tekrarlayan kayıt: aynı ay için deterministik bir bekleyen kimliği üretir', () => {
  const record = { id: 'rent/1', type: 'expense', name: 'Kira', amount: 12000, category: 'Kira', account: 'Banka' };
  const due = new Date(2026, 11, 5, 12);
  const first = buildRecurringExpectedRecord(record, '2026-12', due);
  const second = buildRecurringExpectedRecord(record, '2026-12', due);
  assert.equal(first.id, 'expected-expense-recurring-rent%2F1-2026-12');
  assert.equal(first.id, second.id);
  assert.equal(first.status, 'pending');
  assert.equal(first.kind, 'expense');
});

test('düzenli plan düzenlenince yalnızca bekleyen kayıt yeni bilgilerle güncellenir', () => {
  const existing = {
    id: 'expected-expense-1', status: 'pending', createdAt: '2026-11-01T08:00:00.000Z',
    recurringId: 'rent-1', recurringMonth: '2026-12', name: 'Eski kira',
    amount: 10000, category: 'Diğer', account: 'Nakit', date: '2026-12-20',
    deferCount: 1
  };
  const updatedPlan = { id: 'rent-1', type: 'expense', name: 'Yeni kira', amount: 12500, category: 'Kira', account: 'Banka' };
  const merged = mergePendingRecurringRecord(existing, updatedPlan, '2026-12', new Date(2026, 11, 22, 12));
  assert.equal(merged.id, existing.id);
  assert.equal(merged.createdAt, existing.createdAt);
  assert.equal(merged.status, 'pending');
  assert.equal(merged.deferCount, 1);
  assert.equal(merged.name, 'Yeni kira');
  assert.equal(merged.amount, 12500);
  assert.equal(merged.account, 'Banka');
  assert.equal(merged.category, 'Kira');
  assert.equal(merged.date, '2026-12-22');
});

test('ödenmiş veya iptal edilmiş dönem kaydı yeniden açılmaz', () => {
  for (const status of ['paid', 'received', 'cancelled']) {
    const existing = { id: 'one', status };
    assert.equal(isRecurringOccurrenceCompleted(existing), true);
    assert.equal(mergePendingRecurringRecord(existing, { id: 'r1', type: 'expense' }, '2026-12', new Date(2026, 11, 20)), null);
  }
});
