const roundMoney = (value) => Math.round((Number(value) || 0) * 100) / 100;

export function creditLimitAtDateCore(account, date) {
  let limit = Number(
    account && account.creditLimitInitial !== undefined
      ? account.creditLimitInitial
      : account && account.creditLimit
  ) || 0;
  const events = (Array.isArray(account && account.creditLimitHistory)
    ? account.creditLimitHistory
    : []
  ).slice().sort((left, right) =>
    String(left.createdAt || left.date || '').localeCompare(String(right.createdAt || right.date || ''))
  );
  for (const event of events) {
    const eventDate = String(event && (event.date || event.createdAt) || '').slice(0, 10);
    const next = Number(event && event.limit);
    if (eventDate && eventDate <= date && Number.isFinite(next)) limit = next;
  }
  return Math.max(0, limit);
}

export function accountBalanceAtDateCore(
  account,
  date,
  transactions,
  openingBalance,
  accountTypeOf,
  transferAmountOf,
  transferAccountsOf,
  isTransferSideExcluded = null
) {
  const createdDate = String(account && account.createdAt || '').slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(createdDate) && createdDate > date) return null;

  let balance = Number(openingBalance) || 0;
  const name = String(account && account.name || '');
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
      Number(account.creditLimitInitial !== undefined ? account.creditLimitInitial : creditLimit) || 0
    );
  }

  (Array.isArray(transactions) ? transactions : []).forEach((transaction) => {
    const txDate = String(transaction && transaction.date || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(txDate) || txDate > date) return;
    const type = transaction.type || ((transaction.sourceType || '').toLowerCase() === 'transfer' ? 'transfer' : '');
    if (type === 'transfer') {
      const amount = transferAmountOf(transaction);
      const accounts = transferAccountsOf(transaction);
      if (accounts.from === name && !(typeof isTransferSideExcluded === 'function' && isTransferSideExcluded(transaction, name, 'from'))) balance -= amount;
      if (accounts.to === name && !(typeof isTransferSideExcluded === 'function' && isTransferSideExcluded(transaction, name, 'to'))) balance += amount;
    } else if (type === 'ys_wallet') {
      if (String(transaction.account || '') === name) balance += Number(transaction.amount || 0);
      if (transaction.ysWalletAction === 'cash_top_up' && String(transaction.ysCashAccountName || 'Nakit') === name) balance -= Number(transaction.ysCashImpact !== undefined ? transaction.ysCashImpact : transaction.amount || 0);
    } else if (String(transaction.account || '') === name) {
      balance += Number(transaction.amount || 0);
    }
  });

  if (accountType === 'credit') {
    const events = (Array.isArray(account.creditLimitHistory) ? account.creditLimitHistory : [])
      .slice().sort((left, right) =>
        String(left.createdAt || left.date || '').localeCompare(String(right.createdAt || right.date || ''))
      );
    let previous = Number(
      account.creditLimitInitial !== undefined ? account.creditLimitInitial : account.creditLimit
    ) || 0;
    events.forEach((event) => {
      const eventDate = String(event && (event.date || event.createdAt) || '').slice(0, 10);
      const next = Number(event && event.limit);
      if (eventDate && eventDate <= date && Number.isFinite(next)) {
        const delta = Number.isFinite(Number(event.delta)) ? Number(event.delta) : next - previous;
        balance += delta;
        previous = next;
      }
    });
  }

  return roundMoney(balance);
}

export function debtPrincipalRemainingCore(debt) {
  const fallback = Number(debt && debt.remaining !== undefined ? debt.remaining : debt && debt.amount) || 0;
  return Math.max(0, Number(debt && debt.principalRemaining !== undefined
    ? debt.principalRemaining
    : fallback) || 0);
}

export function debtAccruedInterestCore(debt, now = new Date()) {
  const rate = Math.max(0, Number(debt && debt.interestRateMonthly) || 0);
  const start = new Date(debt && (debt.interestLastCalculatedAt || debt.createdAt) || now);
  if (!rate || Number.isNaN(start.getTime())) return Math.max(0, Number(debt && debt.interestBalance) || 0);
  const elapsed = Math.max(0, (now.getTime() - start.getTime()) / (86400000 * 30.4375));
  const base = debtPrincipalRemainingCore(debt);
  return Math.max(0, roundMoney(Number(debt && debt.interestBalance || 0) + base * rate / 100 * elapsed));
}

export function debtOutstandingCore(debt, now = new Date()) {
  if (!debt || debt.status === 'closed') return 0;
  return roundMoney(debtPrincipalRemainingCore(debt) + debtAccruedInterestCore(debt, now));
}

export function accountSummaryTotalsCore(assets, accountLiabilities, loanLiability = 0) {
  const totalAssets = roundMoney(Math.max(0, Number(assets) || 0));
  const totalLiabilities = roundMoney(
    Math.max(0, Number(accountLiabilities) || 0) + Math.max(0, Number(loanLiability) || 0)
  );
  return {
    assets: totalAssets,
    liabilities: totalLiabilities,
    loanLiability: roundMoney(Math.max(0, Number(loanLiability) || 0)),
    net: roundMoney(totalAssets - totalLiabilities)
  };
}
