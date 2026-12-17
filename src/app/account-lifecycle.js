export function isAccountClosedCore(account){
  return !!account && (account.status === 'closed' || account.closed === true);
}

export function canUseAccountForNewTransactionsCore(account){
  return !!account && !!String(account.name || '').trim() && !isAccountClosedCore(account);
}
