/**
 * Denge ortak hesaplama motoru (Aşama 2)
 * ------------------------------------------------------------
 * Tek bakiye kaynağı, transfer çift taraflı bütünlük,
 * kredi kartı kullanılabilir limit standardı, kuruş hassasiyeti.
 * Ekranlar ve özetler bu fonksiyonları kullanmalı; yerel formül
 * kopyalanmamalıdır.
 */

/** Kuruş hassasiyeti: 2 ondalık, banka yuvarlama (half-up via EPSILON). */
/**
 * Start a fresh physical YS cash ledger without moving historical tips into
 * Ana Nakit a second time. The earliest legacy cutoff is preserved so the
 * historical Ana Nakit calculation remains unchanged.
 */
/**
 * Set a new current balance baseline for a bank account without deleting or
 * rewriting its underlying transaction ledger.
 */
export function reconcileBankBalanceCore(account, value, reconciledAt) {
  const timestamp = Date.parse(String(reconciledAt || ''));
  const amount = Number(value);
  if (!account || String(account.type || '') !== 'bank' ||
      !Number.isFinite(timestamp) || !Number.isFinite(amount) || amount < 0) return null;
  const reconciledIso = new Date(timestamp).toISOString();
  const history = Array.isArray(account.balanceReconciliationHistory)
    ? account.balanceReconciliationHistory.slice()
    : [];
  const previous = cashReconciliationBaselineCore(account);
  if (previous.active &&
      !history.some((entry) => Date.parse(String(entry && entry.at || '')) === previous.at)) {
    history.push({ at: new Date(previous.at).toISOString(), value: previous.value });
  }
  return {
    ...account,
    balanceReconciliationHistory: history,
    balanceReconciledAt: reconciledIso,
    balanceReconciledValue: roundMoney(amount)
  };
}

export function resetYsCashLedgerCore(account, resetAt) {
  const timestamp = Date.parse(String(resetAt || ''));
  if (!account || !Number.isFinite(timestamp)) return null;
  const resetIso = new Date(timestamp).toISOString();
  const legacyTipStartAt =
    account.ysCashLegacyTipStartAt ||
    account.ysCashLedgerStartAt ||
    resetIso;
  return {
    ...account,
    openingBalance: 0,
    balance: 0,
    ysCashLedgerStartAt: resetIso,
    ysCashLegacyTipStartAt: legacyTipStartAt,
    ysCashLedgerResetVersion: Math.max(2, (Number(account.ysCashLedgerResetVersion) || 1) + 1),
    cashBalanceReconciledAt: null,
    cashBalanceReconciledValue: null
  };
}


/**
 * Start a fresh personal physical-cash ledger at zero.
 * Historical transactions remain intact and continue to appear in history;
 * the new reconciliation baseline excludes them from the current balance.
 * Courier-managed YS Nakit must use its dedicated reset flow.
 */
export function resetCashLedgerCore(account, resetAt) {
  const timestamp = Date.parse(String(resetAt || ''));
  if (!account || !Number.isFinite(timestamp)) return null;
  const name = String(account.name || '').trim().toLocaleLowerCase('tr-TR');
  if (!['nakit', 'ana nakit'].includes(name) || String(account.type || 'cash') !== 'cash') return null;
  const resetIso = new Date(timestamp).toISOString();
  const baselineHistory = Array.isArray(account.cashBalanceReconciliationHistory)
    ? account.cashBalanceReconciliationHistory.slice()
    : [];
  const previousBaseline = cashReconciliationBaselineCore(account);
  if (previousBaseline.active &&
      !baselineHistory.some((entry) => Date.parse(String(entry && entry.at || '')) === previousBaseline.at)) {
    baselineHistory.push({ at: new Date(previousBaseline.at).toISOString(), value: previousBaseline.value });
  }
  return {
    ...account,
    cashBalanceReconciliationHistory: baselineHistory,
    cashBalanceReconciledAt: resetIso,
    cashBalanceReconciledValue: 0,
    cashLedgerResetAt: resetIso,
    cashLedgerResetVersion: Math.max(1, (Number(account.cashLedgerResetVersion) || 0) + 1)
  };
}

export function isAfterLedgerStartCore(transaction, startAt) {
  const cutoff = Date.parse(String(startAt || ''));
  if (!Number.isFinite(cutoff)) return true;
  const timestamp = Date.parse(String(transaction && (transaction.createdAt || transaction.editedAt || transaction.timestamp) || ''));
  if (Number.isFinite(timestamp)) return timestamp >= cutoff;
  const startDate = new Date(cutoff).toISOString().slice(0, 10);
  const txDate = String(transaction && transaction.date || '').slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(txDate) && txDate > startDate;
}
export function isYsCashHistoryTransactionCore(transaction) {
  return !!transaction && transaction.ysTipTransfer !== true && transaction.ysTipIncome !== true && transaction.ysTipExpense !== true;
}

export function ysTipJarBalanceCore(transactions, startAt) {
  let earned = 0, transferred = 0;
  (Array.isArray(transactions) ? transactions : []).forEach((transaction) => {
    if (!transaction || !isAfterLedgerStartCore(transaction, startAt)) return;
    if (transaction.type === 'ys_wallet' && transaction.ysWalletAction === 'customer_collection') earned += Math.max(0, Number(transaction.cashDifference) || 0);
    if ((transaction.type === 'transfer' || transaction.type === 'income') && transaction.ysTipTransfer === true) transferred += Math.abs(Number(transaction.transferAmount !== undefined ? transaction.transferAmount : transaction.amount) || 0);
  });
  return roundMoney(Math.max(0, earned - transferred));
}
export function roundMoney(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/**
 * A company wallet top-up is two sides of one real cash event:
 * the full received amount improves the YS wallet and is added to physical cash.
 * The YS wallet may remain negative; that does not reduce the physical cash received.
 */
export function ysCompanyCreditAllocationCore(ysBalanceBefore, cashBalanceBefore, firmAmount) {
  const amount = roundMoney(firmAmount);
  const ysBefore = roundMoney(ysBalanceBefore);
  const cashBefore = roundMoney(cashBalanceBefore);
  if (!(amount > 0)) {
    return { valid: false, amount, ysBalanceAfter: ysBefore, cashIncome: 0, cashBalanceAfter: cashBefore };
  }
  return {
    valid: true,
    amount,
    ysBalanceAfter: roundMoney(ysBefore + amount),
    cashIncome: amount,
    cashBalanceAfter: roundMoney(cashBefore + amount)
  };
}

/**
 * Physical-cash reconciliation is a new ledger baseline, not an extra
 * transaction. Only movements strictly after the reconciliation timestamp
 * are applied on top of the reconciled physical amount.
 */
export function cashReconciliationBaselineCore(account, asOfDate = null) {
  if (!account) return { active: false, at: null, value: null };
  const candidates = [];
  const addHistory = (history) => {
    (Array.isArray(history) ? history : []).forEach((entry) => {
      const at = Date.parse(String(entry && (entry.at || entry.date) || ''));
      const value = Number(entry && entry.value);
      if (Number.isFinite(at) && Number.isFinite(value) && value >= 0) candidates.push({ at, value: roundMoney(value) });
    });
  };
  addHistory(account.cashBalanceReconciliationHistory);
  addHistory(account.balanceReconciliationHistory);
  [
    [account.cashBalanceReconciledAt, account.cashBalanceReconciledValue],
    [account.balanceReconciledAt, account.balanceReconciledValue]
  ].forEach(([rawAt, rawValue]) => {
    const at = Date.parse(String(rawAt || ''));
    const value = Number(rawValue);
    if (Number.isFinite(at) && Number.isFinite(value) && value >= 0) candidates.push({ at, value: roundMoney(value) });
  });
  const cutoffDate = String(asOfDate || '').slice(0, 10);
  const eligible = candidates
    .filter((entry) => !cutoffDate || new Date(entry.at).toISOString().slice(0, 10) <= cutoffDate)
    .sort((left, right) => left.at - right.at);
  if (!eligible.length) return { active: false, at: null, value: null };
  return { active: true, at: eligible[eligible.length - 1].at, value: eligible[eligible.length - 1].value };
}
/** Resolve a ledger event timestamp without mutating its source record. */
export function cashTransactionTimestampCore(transaction) {
  if (!transaction) return null;
  const createdAt = Date.parse(String(transaction.createdAt || ''));
  if (Number.isFinite(createdAt)) return createdAt;
  const id = Number(transaction.id);
  if (Number.isFinite(id) && id >= 1e12) return id;
  const date = String(transaction.date || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const time = String(transaction.time || '00:00').slice(0, 5);
  const localDate = Date.parse(date + 'T' + (/^\d{2}:\d{2}$/.test(time) ? time : '00:00') + ':00');
  return Number.isFinite(localDate) ? localDate : null;
}

/** True only for movements after the last physical-cash reconciliation. */
export function isAfterCashReconciliationCore(account, transaction, asOfDate = null) {
  const baseline = cashReconciliationBaselineCore(account, asOfDate);
  if (!baseline.active) return true;
  const eventAt = cashTransactionTimestampCore(transaction);
  return eventAt !== null && eventAt > baseline.at;
}
/** Return only ledger events after the current cash baseline. */
export function cashTransactionsAfterReconciliationCore(account, transactions, asOfDate = null) {
  const list = Array.isArray(transactions) ? transactions : [];
  const baseline = cashReconciliationBaselineCore(account, asOfDate);
  if (!baseline.active) return list.slice();
  return list.filter((transaction) => {
    const eventAt = cashTransactionTimestampCore(transaction);
    return eventAt !== null && eventAt > baseline.at;
  });
}
/** Parse money-like input to kuruş-safe number (TR format tolerant). */

/**
 * Rebuild the YS wallet balance chronologically and identify the most recent
 * non-negative settlement point inside the active YS cash ledger period.
 *
 * YS Nakit represents customer cash collected since the wallet last returned
 * to zero/positive. Once the YS wallet is positive, prior customer collections
 * are settled and must not reappear after a later negative cycle.
 */
export function ysWalletCycleStateCore(walletAccount, transactions, ledgerStartAt = null, asOfDate = null) {
  if (!walletAccount) return { balance: 0, cycleStartAt: null };
  const walletName = String(walletAccount.name || '');
  let balance = Number(
    walletAccount.openingBalance !== undefined
      ? walletAccount.openingBalance
      : Number(walletAccount.balance || 0)
  ) || 0;
  const startAt = Date.parse(String(ledgerStartAt || ''));
  const hasLedgerStart = Number.isFinite(startAt);
  const cutoffDate = String(asOfDate || '').slice(0, 10);
  const events = (Array.isArray(transactions) ? transactions : [])
    .filter((transaction) => transaction && transaction.type === 'ys_wallet' &&
      String(transaction.account || '') === walletName)
    .map((transaction) => ({ transaction, at: cashTransactionTimestampCore(transaction) }))
    .filter(({ transaction, at }) => {
      if (!Number.isFinite(at)) return false;
      if (!cutoffDate) return true;
      const txDate = String(transaction.date || new Date(at).toISOString()).slice(0, 10);
      return txDate <= cutoffDate;
    })
    .sort((left, right) => left.at - right.at);

  if (!hasLedgerStart) {
    events.forEach(({ transaction }) => {
      balance = roundMoney(balance + Number(transaction.amount || 0));
    });
    return { balance: roundMoney(balance), cycleStartAt: null };
  }

  // Reconstruct the wallet balance immediately before the new physical-cash
  // ledger starts. A positive opening wallet means the first post-reset
  // customer collection begins a new cash cycle.
  events.forEach(({ transaction, at }) => {
    if (at < startAt) balance = roundMoney(balance + Number(transaction.amount || 0));
  });
  let cycleStartAt = balance >= -0.009 ? new Date(startAt).toISOString() : null;

  events.forEach(({ transaction, at }) => {
    if (at < startAt) return;
    balance = roundMoney(balance + Number(transaction.amount || 0));
    if (balance >= -0.009) cycleStartAt = new Date(at + 1).toISOString();
  });

  return { balance: roundMoney(balance), cycleStartAt };
}

/**
 * Reconstruct the YS Wallet balance immediately after every wallet event.
 * The physical YS Nakit ledger uses this event-level balance to calculate
 * whether a positive wallet remainder is moved into YS Nakit after collection.
 * Transfer events are included so later collections start from the true wallet balance.
 */
export function ysWalletBalanceAfterMapCore(walletAccount, transactions, asOfDate = null) {
  const result = new Map();
  if (!walletAccount) return result;
  const walletName = String(walletAccount.name || '');
  let balance = Number(
    walletAccount.openingBalance !== undefined
      ? walletAccount.openingBalance
      : Number(walletAccount.balance || 0)
  ) || 0;
  const cutoffDate = String(asOfDate || '').slice(0, 10);
  const events = (Array.isArray(transactions) ? transactions : [])
    .map((transaction, index) => {
      const at = cashTransactionTimestampCore(transaction);
      const type = String(transaction && transaction.type || '');
      let delta = 0;
      if (type === 'ys_wallet' && String(transaction.account || '') === walletName) {
        delta = Number(transaction.amount || 0);
      } else if (type === 'transfer') {
        const pair = transferAccountsOfCore(transaction);
        const amount = transferAmountOfCore(transaction);
        if (pair.from === walletName) delta = -amount;
        else if (pair.to === walletName) delta = amount;
        else return null;
      } else {
        return null;
      }
      return { transaction, index, at, delta };
    })
    .filter((event) => {
      if (!event || !Number.isFinite(event.at)) return false;
      const txDate = String(event.transaction.date || new Date(event.at).toISOString()).slice(0, 10);
      return !cutoffDate || txDate <= cutoffDate;
    })
    .sort((left, right) => left.at - right.at || left.index - right.index);
  events.forEach(({ transaction, delta }) => {
    balance = roundMoney(balance + delta);
    result.set(transaction, balance);
  });
  return result;
}

export function parseMoneyCore(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : NaN;
  let x = String(value ?? '').replace(/₺|TL/gi, '').replace(/\s/g, '').trim();
  if (!x) return NaN;
  if (x.includes(',')) x = x.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(?:\.\d{3})+$/.test(x)) x = x.replace(/\./g, '');
  const n = Number(x);
  return Number.isFinite(n) ? n : NaN;
}

// ---------------------------------------------------------------------------
// Transfer: çift taraflı bütünlük
// ---------------------------------------------------------------------------

/**
 * Transfer tutarı her zaman pozitif, kuruş yuvarlanmış.
 * transferAmount öncelikli; yoksa amount mutlak değeri.
 */
export function transferAmountOfCore(transaction) {
  if (!transaction) return 0;
  const raw =
    transaction.transferAmount !== undefined &&
    transaction.transferAmount !== null &&
    transaction.transferAmount !== ''
      ? transaction.transferAmount
      : transaction.amount;
  const amount = Number(raw);
  return Number.isFinite(amount) ? Math.abs(roundMoney(amount)) : 0;
}

/**
 * Transfer hesap çiftleri: from / to.
 * Eksik alanlar boş string; bütünlük kontrolü ayrıdır.
 */
export function transferAccountsOfCore(transaction) {
  return {
    from: String(
      (transaction && (transaction.fromAccount || transaction.sourceAccount)) || ''
    ),
    to: String(
      (transaction &&
        (transaction.toAccount || transaction.targetAccount || transaction.account)) ||
        ''
    )
  };
}

/**
 * Transfer kaydını normalize eder: amount=0, transferAmount pozitif,
 * from/to tutarlı, account=to (görüntüleme uyumu).
 * Çift taraflı bütünlük: from !== to, tutar > 0.
 */
export function normalizeTransferCore(transaction) {
  const amount = transferAmountOfCore(transaction);
  const accounts = transferAccountsOfCore(transaction);
  const from = String(accounts.from || '').trim();
  const to = String(accounts.to || '').trim();
  return {
    ...transaction,
    type: 'transfer',
    amount: 0,
    transferAmount: amount,
    fromAccount: from,
    toAccount: to,
    sourceAccount: from,
    targetAccount: to,
    account: to,
    _transferIntegrity: {
      ok: !!from && !!to && from !== to && amount > 0,
      from,
      to,
      amount
    }
  };
}

/**
 * Transferin çift taraflı bütünlüğünü doğrular.
 * accountNames: mevcut gerçek hesap adı kümesi (Set veya dizi).
 */
export function validateTransferIntegrityCore(transaction, accountNames) {
  const amount = transferAmountOfCore(transaction);
  const { from, to } = transferAccountsOfCore(transaction);
  const names = accountNames instanceof Set
    ? accountNames
    : new Set(Array.isArray(accountNames) ? accountNames.map(String) : []);
  const issues = [];
  if (!(amount > 0)) issues.push('Tutar sıfırdan büyük olmalı');
  if (!from) issues.push('Kaynak hesap gerekli');
  else if (names.size && !names.has(from)) issues.push('Kaynak hesap bulunamadı');
  if (!to) issues.push('Hedef hesap gerekli');
  else if (names.size && !names.has(to)) issues.push('Hedef hesap bulunamadı');
  if (from && to && from === to) issues.push('Kaynak ve hedef aynı olamaz');
  return { ok: issues.length === 0, issues, from, to, amount: roundMoney(amount) };
}

/**
 * Transferin bakiye etkisini uygular (çift taraflı).
 * balances: { [accountName]: number } mutasyona uğrar; kuruş yuvarlanır.
 */
export function applyTransferToBalancesCore(
  balances,
  transaction,
  isTransferSideExcluded = null
) {
  const amount = transferAmountOfCore(transaction);
  const { from, to } = transferAccountsOfCore(transaction);
  if (!(amount > 0) || !from || !to || from === to) return balances;
  if (
    balances[from] !== undefined &&
    !(typeof isTransferSideExcluded === 'function' &&
      isTransferSideExcluded(transaction, from, 'from'))
  ) {
    balances[from] = roundMoney(Number(balances[from] || 0) - amount);
  }
  if (
    balances[to] !== undefined &&
    !(typeof isTransferSideExcluded === 'function' &&
      isTransferSideExcluded(transaction, to, 'to'))
  ) {
    balances[to] = roundMoney(Number(balances[to] || 0) + amount);
  }
  return balances;
}

// ---------------------------------------------------------------------------
// Kredi kartı: kullanılabilir limit standardı
// ---------------------------------------------------------------------------

/**
 * Belirli tarihteki toplam kart limiti (limit geçmişi uygulanmış).
 */
export function creditLimitAtDateCore(account, date) {
  let limit =
    Number(
      account && account.creditLimitInitial !== undefined
        ? account.creditLimitInitial
        : account && account.creditLimit
    ) || 0;
  const events = (
    Array.isArray(account && account.creditLimitHistory)
      ? account.creditLimitHistory
      : []
  )
    .slice()
    .sort((left, right) =>
      String(left.createdAt || left.date || '').localeCompare(
        String(right.createdAt || right.date || '')
      )
    );
  for (const event of events) {
    const eventDate = String((event && (event.date || event.createdAt)) || '').slice(0, 10);
    const next = Number(event && event.limit);
    if (eventDate && eventDate <= date && Number.isFinite(next)) limit = next;
  }
  return Math.max(0, roundMoney(limit));
}

/**
 * Kredi kartı bakiyesi = kullanılabilir limit (pozitif).
 * Borç = max(0, limit - available). Limit 0 ise borç = max(0, -balance).
 */
export function creditAvailableCore(balance, limit) {
  const lim = Math.max(0, Number(limit) || 0);
  const bal = Number(balance) || 0;
  // Standart: kullanılabilir limit asla negatif raporlanmaz; aşım borç tarafında.
  if (lim > 0) return Math.max(0, roundMoney(bal));
  return roundMoney(bal);
}

export function creditDebtCore(balance, limit) {
  const lim = Math.max(0, Number(limit) || 0);
  const bal = Number(balance) || 0;
  if (lim > 0) return Math.max(0, roundMoney(lim - bal));
  return Math.max(0, roundMoney(-bal));
}

export function creditMetricsAtDateCore(account, balance, date) {
  const limit = creditLimitAtDateCore(account, date || '9999-12-31');
  const available = creditAvailableCore(balance, limit);
  const debt = creditDebtCore(balance, limit);
  return {
    limit: roundMoney(limit),
    available: roundMoney(available),
    debt: roundMoney(debt),
    overLimit: limOver(balance, limit)
  };
}

function limOver(balance, limit) {
  const lim = Math.max(0, Number(limit) || 0);
  const bal = Number(balance) || 0;
  if (lim <= 0) return bal < 0;
  return bal < 0;
}

// ---------------------------------------------------------------------------
// Tek bakiye kaynağı
// ---------------------------------------------------------------------------

/**
 * Hesabın belirli tarihteki bakiyesi (tek kaynak).
 * openingBalance + işlemler + (kredi ise) limit delta geçmişi.
 */
/**
 * Explain the dated YS wallet balance without mutating transaction history.
 * Splits the same signed ledger into opening, wallet, transfer and legacy movements.
 */
export function ysWalletBalanceBreakdownCore(
  account,
  date,
  transactions,
  openingBalance,
  accountTypeOf,
  transferAmountOf = transferAmountOfCore,
  transferAccountsOf = transferAccountsOfCore
) {
  const name = String((account && account.name) || '');
  const createdDate = String((account && account.createdAt) || '').slice(0, 10);
  if (createdDate && /^\d{4}-\d{2}-\d{2}$/.test(createdDate) && createdDate > date) {
    return { active: false, opening: 0, walletMovements: 0, transferIn: 0, transferOut: 0, otherMovements: 0, total: null, counts: { wallet: 0, transfers: 0, other: 0 } };
  }
  let walletMovements = 0, transferIn = 0, transferOut = 0, otherMovements = 0;
  const counts = { wallet: 0, transfers: 0, other: 0 };
  (Array.isArray(transactions) ? transactions : []).forEach((transaction) => {
    if (!transaction || transaction.ysCompanyCashIncome === true || transaction.ysWalletReleaseIncome === true || transaction.ysTipExpense === true) return;
    const txDate = String(transaction.date || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(txDate) || txDate > date) return;
    const type = transaction.type || (String(transaction.sourceType || '').toLowerCase() === 'transfer' ? 'transfer' : '');
    if (type === 'transfer') {
      const amount = Math.abs(Number(transferAmountOf(transaction)) || 0);
      const pair = transferAccountsOf(transaction);
      if (pair.to === name) { transferIn = roundMoney(transferIn + amount); counts.transfers += 1; }
      if (pair.from === name) { transferOut = roundMoney(transferOut + amount); counts.transfers += 1; }
      return;
    }
    if (String(transaction.account || '') !== name) return;
    if (type === 'ys_wallet') {
      walletMovements = roundMoney(walletMovements + (Number(transaction.amount) || 0));
      counts.wallet += 1;
    } else {
      otherMovements = roundMoney(otherMovements + (Number(transaction.amount) || 0));
      counts.other += 1;
    }
  });
  const opening = roundMoney(openingBalance);
  const total = roundMoney(opening + walletMovements + transferIn - transferOut + otherMovements);
  return { active: true, opening, walletMovements, transferIn, transferOut, otherMovements, total, counts };
}

export function accountBalanceAtDateCore(
  account,
  date,
  transactions,
  openingBalance,
  accountTypeOf,
  transferAmountOf,
  transferAccountsOf,
  isTransferSideExcluded = null,
  ysCashLedgerStartAt = null,
  ysCashLegacyTipStartAt = null,
  ysWalletAccountName = 'YS Cüzdan',
  ysWalletOpeningBalance = 0
) {
  const createdDate = String((account && account.createdAt) || '').slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(createdDate) && createdDate > date) return null;

  let balance = Number(openingBalance) || 0;
  const name = String((account && account.name) || '');
  const creditLimit = Math.max(0, Number(account && account.creditLimit) || 0);
  const accountType = accountTypeOf(account);
  if (
    accountType === 'credit' &&
    account.creditOpeningBalanceSet !== true &&
    creditLimit > 0 &&
    balance === 0 &&
    Number(account.balance || 0) === 0
  ) {
    balance = Math.max(
      0,
      Number(
        account.creditLimitInitial !== undefined
          ? account.creditLimitInitial
          : creditLimit
      ) || 0
    );
  }

  const amountOf =
    typeof transferAmountOf === 'function' ? transferAmountOf : transferAmountOfCore;
  const accountsOf =
    typeof transferAccountsOf === 'function' ? transferAccountsOf : transferAccountsOfCore;
  const isYsCashTarget = name.trim().toLocaleLowerCase('tr-TR') === 'ys nakit';
  const effectiveYsCashLedgerStartAt = ysCashLedgerStartAt;
  const walletBalancesAfter = ysWalletBalanceAfterMapCore(
    { name: ysWalletAccountName, openingBalance: ysWalletOpeningBalance },
    transactions,
    date
  );

  (Array.isArray(transactions) ? transactions : []).forEach((transaction) => {
    const txDate = String((transaction && transaction.date) || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(txDate) || txDate > date) return;
    const type =
      transaction.type ||
      ((transaction.sourceType || '').toLowerCase() === 'transfer' ? 'transfer' : '');
    if (type === 'transfer') {
      if (isYsCashTarget && effectiveYsCashLedgerStartAt &&
          !isAfterLedgerStartCore(transaction, effectiveYsCashLedgerStartAt)) return;
      const amount = amountOf(transaction);
      const accounts = accountsOf(transaction);
      if (
        accounts.from === name &&
        !(
          typeof isTransferSideExcluded === 'function' &&
          isTransferSideExcluded(transaction, name, 'from')
        )
      ) {
        balance -= amount;
      }
      if (
        accounts.to === name &&
        !(
          typeof isTransferSideExcluded === 'function' &&
          isTransferSideExcluded(transaction, name, 'to')
        )
      ) {
        balance += amount;
      }
    } else if (type === 'ys_wallet') {
      if (String(transaction.account || '') === name) {
        balance += Number(transaction.amount || 0);
      }
      if (
        transaction.ysWalletAction === 'cash_top_up' &&
        String(transaction.ysCashAccountName || 'YS Nakit') === name
      ) {
        balance -= Number(
          transaction.ysCashImpact !== undefined
            ? transaction.ysCashImpact
            : transaction.amount || 0
        );
      }
      // A real YS wallet deposit is funded from the courier's physical YS Nakit.
      // Keep the wallet credit and cash debit as the two sides of one event.
      if (
        transaction.ysWalletAction === 'wallet_deposit' &&
        String(transaction.ysCashAccountName || 'YS Nakit') === name &&
        (!effectiveYsCashLedgerStartAt || isAfterLedgerStartCore(transaction, effectiveYsCashLedgerStartAt))
      ) {
        balance -= Math.abs(Number(
          transaction.ysCashImpact !== undefined ? transaction.ysCashImpact : transaction.amount || 0
        ) || 0);
      }
      // A customer pays physical cash to the courier while the platform
      // deducts its own amount from the YS wallet. Apply the full physical
      // amount to the cash account as the second side of that same event.
      if (
        transaction.ysWalletAction === 'customer_collection' &&
        transaction.ysPhysicalCashToCash === true &&
        String(transaction.ysCashAccountName || 'YS Nakit') === name
      ) {
        const physical = Math.max(0, Number(transaction.physicalCash) || 0);
        const cashImpact = Math.max(0, Number(
          transaction.ysCashImpact !== undefined ? transaction.ysCashImpact : physical
        ) || 0);
        if (!effectiveYsCashLedgerStartAt || isAfterLedgerStartCore(transaction, effectiveYsCashLedgerStartAt)) {
          balance += cashImpact;
        }
      }
      const personalCashName = name.trim().toLocaleLowerCase('tr-TR');
      const tipAccountName = String(transaction.ysTipAccountName || 'Nakit');
      if ((personalCashName === 'nakit' || personalCashName === 'ana nakit') &&
          (tipAccountName === name || (tipAccountName === 'Nakit' && personalCashName === 'ana nakit')) &&
          (!(ysCashLegacyTipStartAt || ysCashLedgerStartAt) ||
            !isAfterLedgerStartCore(transaction, ysCashLegacyTipStartAt || ysCashLedgerStartAt))) {
        balance += Math.max(0, Number(transaction.cashDifference) || 0);
      }
    } else if (String(transaction.account || '') === name) {
      if (isYsCashTarget && transaction.ysTipIncome === true) return;
      balance += Number(transaction.amount || 0);
    }
  });

  if (accountType === 'credit') {
    const events = (
      Array.isArray(account.creditLimitHistory) ? account.creditLimitHistory : []
    )
      .slice()
      .sort((left, right) =>
        String(left.createdAt || left.date || '').localeCompare(
          String(right.createdAt || right.date || '')
        )
      );
    let previous =
      Number(
        account.creditLimitInitial !== undefined
          ? account.creditLimitInitial
          : account.creditLimit
      ) || 0;
    events.forEach((event) => {
      const eventDate = String((event && (event.date || event.createdAt)) || '').slice(
        0,
        10
      );
      const next = Number(event && event.limit);
      if (eventDate && eventDate <= date && Number.isFinite(next)) {
        const delta = Number.isFinite(Number(event.delta))
          ? Number(event.delta)
          : next - previous;
        balance += delta;
        previous = next;
      }
    });
  }

  return roundMoney(balance);
}

/**
 * Tüm hesaplar için bakiyeleri tek kaynaktan üretir.
 * options:
 *  - asOfDate: YYYY-MM-DD (varsayılan: tüm geçmiş işlemler, gelecek hariç)
 *  - isYsCourierAccount(account)
 *  - isYsCashTransfer(transaction)
 *  - accountTypeOf(account)
 */
export function computedBalancesCore(accounts, transactions, options = {}) {
  const {
    asOfDate = null,
    isYsCourierAccount = () => false,
    accountTypeOf = (a) => String((a && a.type) || 'cash'),
    today = null
  } = options;
  const cutoff = asOfDate || today;
  const out = {};
  const list = Array.isArray(accounts) ? accounts : [];
  const txs = Array.isArray(transactions) ? transactions : [];
  const accountBaselines = new Map();
  const ysCashAccount = list.find((account) => String(account && account.name || '').trim().toLocaleLowerCase('tr-TR') === 'ys nakit');
  const ysCashLedgerStartAt = ysCashAccount && ysCashAccount.ysCashLedgerStartAt;
  const ysCashLegacyTipStartAt = ysCashAccount && (ysCashAccount.ysCashLegacyTipStartAt || ysCashLedgerStartAt);
  const ysWalletAccount = list.find((account) => isYsCourierAccount(account));
  const ysWalletBalancesAfter = ysWalletAccount
    ? ysWalletBalanceAfterMapCore(ysWalletAccount, txs, cutoff)
    : new Map();
  list.forEach((a) => {
    const name = String(a.name || '');
    const type = accountTypeOf(a);
    const limit = Math.max(0, Number(a.creditLimit) || 0);
    let opening =
      Number(
        a.openingBalance !== undefined
          ? a.openingBalance
          : Number(a.balance || 0)
      ) || 0;
    if (
      type === 'credit' &&
      a.creditOpeningBalanceSet !== true &&
      limit > 0 &&
      opening === 0 &&
      Number(a.balance || 0) === 0
    ) {
      opening = limit;
    }
    const baseline = cashReconciliationBaselineCore(a, cutoff);
    if (baseline.active) {
      opening = baseline.value;
      accountBaselines.set(name, a);
    }
    out[name] = opening;
  });

  txs.forEach((t) => {
    const txDate = String((t && t.date) || '').slice(0, 10);
    if (cutoff && /^\d{4}-\d{2}-\d{2}$/.test(txDate) && txDate > cutoff) return;
    const type =
      t.type || ((t.sourceType || '').toLowerCase() === 'transfer' ? 'transfer' : '');
    if (type === 'transfer') {
      applyTransferToBalancesCore(out, t, (transaction, accountName) =>
        !!(
          (transaction && transaction.ysTipTransfer === true &&
            String(accountName) === String(transferAccountsOfCore(transaction).from || '')) ||
          (accountBaselines.has(String(accountName)) &&
            !isAfterCashReconciliationCore(accountBaselines.get(String(accountName)), transaction, cutoff)) ||
          (ysCashAccount &&
            String(accountName) === String(ysCashAccount.name || '') &&
            ysCashLedgerStartAt &&
            !isAfterLedgerStartCore(transaction, ysCashLedgerStartAt))
        )
      )
      return;
    }
    const account = String(t.account || '');
    if (accountBaselines.has(account) &&
        !isAfterCashReconciliationCore(accountBaselines.get(account), t, cutoff)) return;
    if (type === 'ys_wallet') {
      const walletAccount = list.find(
        (a) => String(a.name || '') === account && isYsCourierAccount(a)
      );
      if (walletAccount && out[account] !== undefined) {
        out[account] = roundMoney(out[account] + Number(t.amount || 0));
      }
      if (walletAccount && t.ysWalletAction === 'cash_top_up') {
        const cashName = String(t.ysCashAccountName || 'YS Nakit');
        const cashImpact = Number(
          t.ysCashImpact !== undefined ? t.ysCashImpact : t.amount || 0
        );
        if (out[cashName] !== undefined &&
            (!ysCashLedgerStartAt || isAfterLedgerStartCore(t, ysCashLedgerStartAt))) {
          out[cashName] = roundMoney(out[cashName] - cashImpact);
        }
      }
      if (walletAccount && t.ysWalletAction === 'wallet_deposit') {
        const cashName = String(t.ysCashAccountName || 'YS Nakit');
        const cashImpact = Math.abs(Number(
          t.ysCashImpact !== undefined ? t.ysCashImpact : t.amount || 0
        ) || 0);
        const baseline = accountBaselines.get(cashName);
        if (out[cashName] !== undefined &&
            (!ysCashLedgerStartAt || isAfterLedgerStartCore(t, ysCashLedgerStartAt)) &&
            (!baseline || isAfterCashReconciliationCore(baseline, t, cutoff))) {
          out[cashName] = roundMoney(out[cashName] - cashImpact);
        }
      }
      if (
        walletAccount &&
        t.ysWalletAction === 'customer_collection' &&
        t.ysPhysicalCashToCash === true
      ) {
        const cashName = String(t.ysCashAccountName || 'YS Nakit');
        const physical = Math.max(0, Number(t.physicalCash) || 0);
        const cashImpact = Math.max(0, Number(
          t.ysCashImpact !== undefined ? t.ysCashImpact : physical
        ) || 0);
        const withinNewLedger = !ysCashLedgerStartAt || isAfterLedgerStartCore(t, ysCashLedgerStartAt);
        if (withinNewLedger && out[cashName] !== undefined) {
          out[cashName] = roundMoney(out[cashName] + cashImpact);
        }
        const isLegacyTip = !withinNewLedger &&
          (!ysCashLegacyTipStartAt || !isAfterLedgerStartCore(t, ysCashLegacyTipStartAt));
        if (isLegacyTip) {
          const tipAccountName = String(t.ysTipAccountName || 'Nakit');
          const targetCashName = out[tipAccountName] !== undefined ? tipAccountName :
            (out.Nakit !== undefined ? 'Nakit' : (out['Ana Nakit'] !== undefined ? 'Ana Nakit' : ''));
          if (targetCashName) out[targetCashName] = roundMoney(out[targetCashName] + Math.max(0, Number(t.cashDifference) || 0));
        }
      }
      return;
    }
    if (account && out[account] !== undefined &&
        !(ysCashAccount && account === String(ysCashAccount.name || '') && t.ysTipIncome === true)) {
      out[account] = roundMoney(out[account] + Number(t.amount || 0));
    }
  });

  list.forEach((a) => {
    if (accountTypeOf(a) !== 'credit') return;
    const events = (
      Array.isArray(a.creditLimitHistory) ? a.creditLimitHistory : []
    )
      .slice()
      .sort((x, y) =>
        String(x.createdAt || x.date || '').localeCompare(
          String(y.createdAt || y.date || '')
        )
      );
    let previous =
      Number(
        a.creditLimitInitial !== undefined ? a.creditLimitInitial : a.creditLimit
      ) || 0;
    events.forEach((event) => {
      const eventDate = String((event && (event.date || event.createdAt)) || '').slice(
        0,
        10
      );
      if (cutoff && eventDate && eventDate > cutoff) return;
      const next = Number(event && event.limit);
      if (!Number.isFinite(next)) return;
      const delta = Number.isFinite(Number(event.delta))
        ? Number(event.delta)
        : next - previous;
      const name = String(a.name || '');
      out[name] = roundMoney(Number(out[name] || 0) + delta);
      previous = next;
    });
  });
Object.keys(out).forEach((name) => {
    out[name] = roundMoney(out[name]);
  });
  return out;
}

// ---------------------------------------------------------------------------
// Borç / özet
// ---------------------------------------------------------------------------

export function debtPrincipalRemainingCore(debt) {
  const fallback =
    Number(
      debt && debt.remaining !== undefined
        ? debt.remaining
        : debt && debt.amount
    ) || 0;
  return Math.max(
    0,
    Number(
      debt && debt.principalRemaining !== undefined
        ? debt.principalRemaining
        : fallback
    ) || 0
  );
}

export function debtAccruedInterestCore(debt, now = new Date()) {
  const rate = Math.max(0, Number(debt && debt.interestRateMonthly) || 0);
  const start = new Date(
    (debt && (debt.interestLastCalculatedAt || debt.createdAt)) || now
  );
  if (!rate || Number.isNaN(start.getTime())) {
    return Math.max(0, Number(debt && debt.interestBalance) || 0);
  }
  const elapsed = Math.max(
    0,
    (now.getTime() - start.getTime()) / (86400000 * 30.4375)
  );
  const base = debtPrincipalRemainingCore(debt);
  return Math.max(
    0,
    roundMoney(
      Number((debt && debt.interestBalance) || 0) + (base * rate) / 100 * elapsed
    )
  );
}

export function debtOutstandingCore(debt, now = new Date()) {
  if (!debt || debt.status === 'closed') return 0;
  return roundMoney(
    debtPrincipalRemainingCore(debt) + debtAccruedInterestCore(debt, now)
  );
}

export function creditLoanPrincipalAsOfCore(plan, date) {
  if (!plan || !['loan', 'restructure'].includes(String(plan.kind || '')) || plan.status !== 'active') return 0;
  const cutoff = String(date || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(cutoff)) return 0;
  const created = String(plan.createdAt || '').slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(created) && created > cutoff) return 0;
  let balance = Math.max(0, Number(plan.initialPrincipal) || 0);
  const history = [];
  (Array.isArray(plan.schedule) ? plan.schedule : []).forEach((row) => {
    const importedDate = String(row && row.importedPaidDate || '').slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(importedDate) && importedDate <= cutoff) {
      const importedBalance = Number(row.balanceAfter);
      history.push({ date: importedDate, balance: Number.isFinite(importedBalance) ? Math.max(0, importedBalance) : null, principal: Math.max(0, Number(row.principal) || 0) });
    }
    (Array.isArray(row && row.payments) ? row.payments : []).forEach((payment) => {
      const paymentDate = String(payment && payment.date || '').slice(0, 10);
      if (/^\d{4}-\d{2}-\d{2}$/.test(paymentDate) && paymentDate <= cutoff) {
        history.push({ date: paymentDate, balance: null, principal: Math.max(0, Number(payment.principalPaid) || 0) });
      }
    });
  });
  history.sort((a, b) => a.date.localeCompare(b.date));
  history.forEach((item) => { balance = item.balance !== null ? item.balance : Math.max(0, balance - item.principal); });
  return roundMoney(balance);
}

export function accountSummaryTotalsCore(assets, accountLiabilities, loanLiability = 0) {
  const totalAssets = roundMoney(Math.max(0, Number(assets) || 0));
  const totalLiabilities = roundMoney(
    Math.max(0, Number(accountLiabilities) || 0) +
      Math.max(0, Number(loanLiability) || 0)
  );
  return {
    assets: totalAssets,
    liabilities: totalLiabilities,
    loanLiability: roundMoney(Math.max(0, Number(loanLiability) || 0)),
    net: roundMoney(totalAssets - totalLiabilities)
  };
}

/**
 * Keep the original credit-card payment as the single history row.
 * A matching reversal remains in the ledger for balance calculations, but is
 * not rendered as a second independent user-facing transaction.
 */
export function visibleTransactionHistoryCore(transactions) {
  const list = Array.isArray(transactions) ? transactions : [];
  const paymentIds = new Set(
    list
      .filter((item) => item && item.creditCardDebtPayment === true && item.id != null)
      .map((item) => String(item.id))
  );
  const seenPaymentGroups = new Set();
  return list.filter((item) => {
    if (!item) return false;
    if (item.creditCardDebtPaymentReversal === true) {
      return !paymentIds.has(String(item.reversesCreditCardPaymentTransactionId || ''));
    }
    if (item.creditCardDebtPayment === true) {
      const batchId = String(item.creditCardPaymentBatchId || '');
      const legacyKey = [
        String(item.date || ''),
        String(item.time || ''),
        String(item.name || ''),
        String(item.fromAccount || item.sourceAccount || ''),
        String(item.toAccount || item.targetAccount || item.account || '')
      ].join('|');
      const key = batchId ? 'batch:' + batchId : 'legacy:' + legacyKey;
      if (seenPaymentGroups.has(key)) return false;
      seenPaymentGroups.add(key);
    }
    return true;
  });
}