export function recurringMonthKey(date) {
  const year = date.getFullYear();
  return String(year) + '-' + String(date.getMonth() + 1).padStart(2, '0');
}

export function recurringDateISO(date) {
  return String(date.getFullYear()) + '-' +
    String(date.getMonth() + 1).padStart(2, '0') + '-' +
    String(date.getDate()).padStart(2, '0');
}

export function recurringDueDate(year, monthIndex, requestedDay) {
  const parsed = Number.parseInt(requestedDay, 10);
  const day = Number.isInteger(parsed) ? Math.min(31, Math.max(1, parsed)) : 1;
  const lastDay = new Date(year, monthIndex + 1, 0).getDate();
  return new Date(year, monthIndex, Math.min(lastDay, day), 12, 0, 0, 0);
}

export function recurringActivationDate(dueDate, leadDays = 1) {
  const lead = [1, 3].includes(Number(leadDays)) ? Number(leadDays) : 1;
  return new Date(dueDate.getFullYear(), dueDate.getMonth(), dueDate.getDate() - lead, 12, 0, 0, 0);
}

function localDay(value) {
  if (value instanceof Date) return new Date(value.getFullYear(), value.getMonth(), value.getDate(), 12);
  const text = String(value || '').slice(0, 10);
  const parts = text.split('-').map(Number);
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) return null;
  return new Date(parts[0], parts[1] - 1, parts[2], 12);
}

export function shouldQueueRecurringExpense({ record, dueDate, today, leadDays = 1 }) {
  if (!record || record.active === false || record.id == null || !dueDate) return false;
  const current = localDay(today);
  const due = localDay(dueDate);
  if (!current || !due) return false;

  const created = record.createdAt ? localDay(record.createdAt) : current;
  if (created && created > due) return false;

  return current >= recurringActivationDate(due, leadDays);
}

export function isRecurringOccurrenceCompleted(record) {
  return !!record && ['paid', 'received', 'cancelled'].includes(String(record.status || ''));
}

export function mergePendingRecurringRecord(existing, recurring, monthKey, dueDate) {
  if (!existing || existing.status !== 'pending' || !recurring) return null;

  return {
    ...existing,
    kind: recurring.type === 'expense' ? 'expense' : 'income',
    recurringId: recurring.id,
    recurringMonth: monthKey,
    name: String(recurring.name || (recurring.type === 'expense' ? 'Tekrarlayan gider' : 'Beklenen gelir')),
    amount: Math.round(Math.abs(Number(recurring.amount) || 0) * 100) / 100,
    category: String(recurring.category || 'Diğer'),
    account: String(recurring.account || ''),
    date: recurringDateISO(dueDate),
    status: 'pending',
    source: recurring.type === 'expense' ? 'recurring-expense' : 'recurring'
  };
}

export function buildRecurringExpectedRecord(recurring, monthKey, dueDate) {
  if (!recurring || recurring.id == null) throw new TypeError('Geçerli bir tekrarlayan kayıt gerekli.');
  return {
    id: (recurring.type === 'expense' ? 'expected-expense-recurring-' : 'expected-recurring-') +
      encodeURIComponent(String(recurring.id)) + '-' + monthKey,
    kind: recurring.type === 'expense' ? 'expense' : 'income',
    recurringId: recurring.id,
    recurringMonth: monthKey,
    name: String(recurring.name || (recurring.type === 'expense' ? 'Tekrarlayan gider' : 'Beklenen gelir')),
    amount: Math.round(Math.abs(Number(recurring.amount) || 0) * 100) / 100,
    category: String(recurring.category || 'Diğer'),
    account: String(recurring.account || ''),
    date: recurringDateISO(dueDate),
    status: 'pending',
    source: recurring.type === 'expense' ? 'recurring-expense' : 'recurring',
    createdAt: new Date().toISOString()
  };
}
