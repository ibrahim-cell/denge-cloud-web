/**
 * Denge veri güvenliği (Aşama 3)
 * ------------------------------------------------------------
 * Yedek doğrulama / geri yükleme, üç yönlü bulut birleştirme,
 * silme tombstone'ları, ilişki bütünlüğü, çevrimdışı kuyruk.
 * Tüm fonksiyonlar saf: DOM / localStorage bağımlılığı yok.
 */

export const TOMBSTONE_COLLECTIONS = [
  'transactions',
  'debts',
  'goals',
  'recurring',
  'accounts'
];

export const BACKUP_SCHEMA_VERSION = 2;

function clone(value) {
  return value == null ? value : JSON.parse(JSON.stringify(value));
}

function stableValue(value) {
  if (value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map(stableValue);
  const out = {};
  Object.keys(value)
    .sort()
    .forEach((k) => {
      out[k] = stableValue(value[k]);
    });
  return out;
}

export function same(a, b) {
  return JSON.stringify(stableValue(a)) === JSON.stringify(stableValue(b));
}

/**
 * Restore the last complete local snapshot saved to the sync outbox.
 * The outbox is written synchronously with every local save and is newer
 * than the per-user cache, which is only a cache and may lag behind.
 */
export function recoverPendingSnapshot(current, envelope) {
  const fallback = clone(current || {});
  if (envelope == null) {
    return { found: false, valid: true, payload: fallback };
  }
  if (
    typeof envelope !== 'object' ||
    !envelope.payload ||
    typeof envelope.payload !== 'object' ||
    Array.isArray(envelope.payload)
  ) {
    return { found: true, valid: false, payload: fallback };
  }
  const pending = clone(envelope.payload);
  if (!Array.isArray(pending.accounts) || !Array.isArray(pending.transactions)) {
    return { found: true, valid: false, payload: fallback };
  }
  return {
    found: true,
    valid: true,
    payload: pending,
    savedAt: envelope.savedAt || null
  };
}

export function roundMoney(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

// ---------------------------------------------------------------------------
// Yedek alma / geri yükleme
// ---------------------------------------------------------------------------

/**
 * Yedek dosyası oluşturur. PIN / güvenlik / profil fotoğrafı çıkarılır.
 */
export function createBackupPayload(data, meta = {}) {
  const source = clone(data || {});
  if (source.settings) {
    delete source.settings.pin;
    delete source.settings.security;
    delete source.settings.profilePhoto;
  }
  delete source.migration;
  return Object.assign({}, source, {
    app: 'Denge',
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: meta.exportedAt || new Date().toISOString(),
    deviceId: meta.deviceId || null,
    accounts: Array.isArray(source.accounts) ? source.accounts : [],
    transactions: Array.isArray(source.transactions) ? source.transactions : [],
    categories: source.categories || { income: [], expense: [] },
    debts: Array.isArray(source.debts) ? source.debts : [],
    goals: Array.isArray(source.goals) ? source.goals : [],
    recurring: Array.isArray(source.recurring) ? source.recurring : [],
    budgets: source.budgets || {},
    settings: source.settings || {},
    creditPlans: Array.isArray(source.creditPlans) ? source.creditPlans : [],
    paymentObligations: Array.isArray(source.paymentObligations) ? source.paymentObligations : [],
    _denge_deleted: source._denge_deleted && typeof source._denge_deleted === 'object' ? source._denge_deleted : {}
  });
}

/**
 * Yedek / içe aktarma payload doğrulaması.
 * Fix Finans legacy formatı da kabul edilir.
 */
export function validateBackupPayload(raw) {
  let payload = raw;
  if (typeof raw === 'string') {
    try {
      payload = JSON.parse(raw);
    } catch {
      return { ok: false, error: 'JSON ayrıştırılamadı', payload: null };
    }
  }
  if (!payload || typeof payload !== 'object') {
    return { ok: false, error: 'Geçersiz yedek gövdesi', payload: null };
  }
  const isFix =
    payload.app === 'Fix Finans' && Array.isArray(payload.transactions);
  const isDenge =
    Array.isArray(payload.transactions) &&
    Array.isArray(payload.accounts) &&
    payload.categories &&
    Array.isArray(payload.categories.income) &&
    Array.isArray(payload.categories.expense);
  if (!isFix && !isDenge) {
    return {
      ok: false,
      error: 'Yedek Denge veya Fix Finans formatında değil',
      payload: null
    };
  }
  return { ok: true, error: null, payload, isFix: !!isFix };
}

/**
 * Sanitize: transfer amount=0 + transferAmount, boş hesap adları, tip filtresi.
 * (UI bağımlı accountTypeOf olmadan sadeleştirilmiş sürüm.)
 */
export function sanitizeBackupData(src) {
  const source = clone(src || {});
  const isFix =
    source.app === 'Fix Finans' &&
    Array.isArray(source.transactions) &&
    !source.accounts;

  let transactions = [];
  if (isFix) {
    transactions = (source.transactions || [])
      .filter(
        (x) =>
          Array.isArray(x) &&
          ['Gelir', 'Gider', 'Transfer'].includes(String(x[4] || ''))
      )
      .map((x, i) => {
        const kind = String(x[4] || '');
        const date = String(x[6] || '');
        if (kind === 'Transfer') {
          const from = String(x[8] || '');
          const to = String(x[9] || '');
          const amount = Math.abs(Number(x[10] || 0)) || 0;
          return {
            id: 'fix-import-' + i,
            type: 'transfer',
            name: String(x[5] || 'Transfer').trim() || 'Transfer',
            category: 'Transfer',
            amount: 0,
            transferAmount: amount,
            date,
            account: to,
            fromAccount: from,
            toAccount: to
          };
        }
        return {
          id: 'fix-import-' + i,
          type: kind === 'Gelir' ? 'income' : 'expense',
          name: String(x[5] || x[0] || 'İşlem').trim() || 'İşlem',
          category: String(x[0] || 'Diğer'),
          amount: Number(x[1]) || 0,
          date,
          account: String(x[7] || '')
        };
      });
  } else {
    transactions = (Array.isArray(source.transactions)
      ? source.transactions
      : []
    )
      .filter((t) => {
        const type = t && t.type;
        return (
          type === 'income' ||
          type === 'expense' ||
          type === 'refund' ||
          type === 'transfer' ||
          type === 'debt' ||
          type === 'ys_wallet'
        );
      })
      .map((t) => {
        const x = Object.assign({}, t);
        if (x.type === 'transfer') {
          x.amount = 0;
          x.transferAmount =
            Math.abs(
              Number(x.transferAmount !== undefined ? x.transferAmount : 0)
            ) || 0;
        } else {
          x.amount = Number(x.amount) || 0;
        }
        if (
          String(x.account || '')
            .trim()
            .toLowerCase() === 'hesap belirtilmemiş'
        ) {
          x.account = '';
        }
        return x;
      });
  }

  const accounts = [];
  (Array.isArray(source.accounts) ? source.accounts : []).forEach((a) => {
    const name = String((a && a.name) || '').trim();
    if (!name || name.toLowerCase() === 'hesap belirtilmemiş') return;
    if (!accounts.some((x) => x.name === name)) {
      accounts.push(
        Object.assign({}, a, {
          id: a.id || 'acc-' + name,
          name,
          type: String((a && a.type) || 'cash'),
          openingBalance: Number(
            a.openingBalance !== undefined ? a.openingBalance : a.balance || 0
          ) || 0
        })
      );
    }
  });

  const categories = {
    income: Array.isArray(source.categories && source.categories.income)
      ? source.categories.income.slice()
      : [],
    expense: Array.isArray(source.categories && source.categories.expense)
      ? source.categories.expense.slice()
      : []
  };

  const normalized = Object.assign({}, isFix ? {} : source, {
    accounts,
    transactions,
    categories,
    debts: Array.isArray(source.debts) ? source.debts : [],
    goals: Array.isArray(source.goals) ? source.goals : [],
    recurring: Array.isArray(source.recurring) ? source.recurring : [],
    budgets: source.budgets || {},
    settings: source.settings || {},
    creditPlans: Array.isArray(source.creditPlans) ? source.creditPlans : [],
    paymentObligations: Array.isArray(source.paymentObligations) ? source.paymentObligations : [],
    _denge_deleted: source._denge_deleted && typeof source._denge_deleted === 'object' ? source._denge_deleted : {}
  });
  if (normalized.settings) {
    delete normalized.settings.pin;
    delete normalized.settings.security;
    delete normalized.settings.profilePhoto;
  }
  delete normalized.migration;
  return normalized;
}

/**
 * Geri yükleme öncesi ilişki raporu: orphan transfer, debt link, tombstone.
 */
export function analyzeRestoreIntegrity(data) {
  const accountNames = new Set(
    (data.accounts || []).map((a) => String(a.name || ''))
  );
  const issues = [];
  let transferOk = 0;
  let transferBroken = 0;
  (data.transactions || []).forEach((t) => {
    if (!t || t.type !== 'transfer') return;
    const from = String(t.fromAccount || t.sourceAccount || '');
    const to = String(t.toAccount || t.targetAccount || t.account || '');
    const amount = Math.abs(Number(t.transferAmount || t.amount || 0));
    if (!from || !to || from === to || !(amount > 0)) {
      transferBroken += 1;
      issues.push({
        kind: 'transfer_integrity',
        id: t.id,
        detail: 'Eksik veya geçersiz transfer çifti'
      });
      return;
    }
    if (!accountNames.has(from) || !accountNames.has(to)) {
      transferBroken += 1;
      issues.push({
        kind: 'transfer_orphan_account',
        id: t.id,
        detail: `Hesap yok: ${!accountNames.has(from) ? from : to}`
      });
      return;
    }
    transferOk += 1;
  });

  const debtIds = new Set(
    (data.debts || []).filter((d) => d && d.id != null).map((d) => String(d.id))
  );
  let debtTxLinked = 0;
  let debtTxOrphan = 0;
  (data.transactions || []).forEach((t) => {
    if (!t || t.type !== 'debt') return;
    const debtId = t.debtId != null ? String(t.debtId) : '';
    if (debtId && !debtIds.has(debtId)) {
      debtTxOrphan += 1;
      issues.push({
        kind: 'debt_tx_orphan',
        id: t.id,
        detail: 'Borç kaydı bulunamayan işlem'
      });
    } else if (debtId) {
      debtTxLinked += 1;
    }
  });

  return {
    transferOk,
    transferBroken,
    debtTxLinked,
    debtTxOrphan,
    issues,
    ok: transferBroken === 0 && debtTxOrphan === 0
  };
}

// ---------------------------------------------------------------------------
// Tombstone / silme
// ---------------------------------------------------------------------------

export function applyDeletionTombstones(source) {
  const out = clone(source || {});
  const map =
    out._denge_deleted && typeof out._denge_deleted === 'object'
      ? out._denge_deleted
      : {};
  for (const collection of TOMBSTONE_COLLECTIONS) {
    const deleted =
      map[collection] && typeof map[collection] === 'object'
        ? map[collection]
        : {};
    if (Array.isArray(out[collection])) {
      out[collection] = out[collection].filter(
        (item) =>
          !item ||
          item.id == null ||
          !Object.prototype.hasOwnProperty.call(deleted, String(item.id))
      );
    }
  }
  out._denge_deleted = map;
  return out;
}

export function mergeDeletionMetadata(target, source) {
  const out = clone(target || {});
  const a =
    out._denge_deleted && typeof out._denge_deleted === 'object'
      ? out._denge_deleted
      : {};
  const b =
    source &&
    source._denge_deleted &&
    typeof source._denge_deleted === 'object'
      ? source._denge_deleted
      : {};
  const combined = {};
  for (const collection of TOMBSTONE_COLLECTIONS) {
    combined[collection] = Object.assign(
      {},
      a[collection] || {},
      b[collection] || {}
    );
  }
  out._denge_deleted = combined;
  return applyDeletionTombstones(out);
}

/**
 * Silinen öğeyi tombstone olarak işaretler; koleksiyondan çıkarır.
 */
export function markDeleted(data, collection, id, deletedAt = null) {
  if (!TOMBSTONE_COLLECTIONS.includes(collection)) {
    throw new Error('Desteklenmeyen koleksiyon: ' + collection);
  }
  const out = clone(data || {});
  out._denge_deleted =
    out._denge_deleted && typeof out._denge_deleted === 'object'
      ? out._denge_deleted
      : {};
  out._denge_deleted[collection] = Object.assign(
    {},
    out._denge_deleted[collection] || {},
    { [String(id)]: deletedAt || new Date().toISOString() }
  );
  if (Array.isArray(out[collection])) {
    out[collection] = out[collection].filter(
      (item) => !(item && String(item.id) === String(id))
    );
  }
  return out;
}

/**
 * Hesap silme ilişkileri: bağlı transfer/gider/gelir tombstone + borç ilişkisi.
 * debtType işlemleri korunur (Aşama 1 ile uyumlu).
 */
export function planAccountDeletion(data, accountName, options = {}) {
  const name = String(accountName || '');
  const preserveDebtTx = options.preserveDebtTx !== false;
  const related = (data.transactions || []).filter((t) => {
    if (!t) return false;
    if (preserveDebtTx && t.type === 'debt') return false;
    if (t.type === 'transfer') {
      const from = String(t.fromAccount || t.sourceAccount || '');
      const to = String(t.toAccount || t.targetAccount || t.account || '');
      return from === name || to === name;
    }
    return String(t.account || '') === name;
  });
  const account = (data.accounts || []).find(
    (a) => String(a.name || '') === name
  );
  return {
    account,
    relatedTransactionIds: related
      .filter((t) => t.id != null)
      .map((t) => String(t.id)),
    relatedCount: related.length
  };
}

export function applyAccountDeletion(data, accountName, options = {}) {
  const plan = planAccountDeletion(data, accountName, options);
  let out = clone(data);
  const deletedAt = options.deletedAt || new Date().toISOString();
  plan.relatedTransactionIds.forEach((id) => {
    out = markDeleted(out, 'transactions', id, deletedAt);
  });
  if (plan.account && plan.account.id != null) {
    out = markDeleted(out, 'accounts', plan.account.id, deletedAt);
  } else if (Array.isArray(out.accounts)) {
    out.accounts = out.accounts.filter((a) => String(a.name || '') !== String(accountName));
  }
  return out;
}

/**
 * İşlem düzenleme ilişkisi: transfer çift alanları tutarlı mı?
 */
export function validateTransactionEdit(before, after, accountNames) {
  const issues = [];
  if (!after || !after.type) {
    issues.push('Tip gerekli');
    return { ok: false, issues };
  }
  const names =
    accountNames instanceof Set
      ? accountNames
      : new Set(Array.isArray(accountNames) ? accountNames.map(String) : []);

  if (after.type === 'transfer') {
    const from = String(after.fromAccount || after.sourceAccount || '').trim();
    const to = String(
      after.toAccount || after.targetAccount || after.account || ''
    ).trim();
    const amount = Math.abs(
      Number(
        after.transferAmount !== undefined ? after.transferAmount : after.amount
      ) || 0
    );
    if (!(amount > 0)) issues.push('Transfer tutarı geçersiz');
    if (!from || !to) issues.push('Kaynak ve hedef hesap gerekli');
    if (from && to && from === to) issues.push('Kaynak ve hedef aynı olamaz');
    if (names.size) {
      if (from && !names.has(from)) issues.push('Kaynak hesap yok');
      if (to && !names.has(to)) issues.push('Hedef hesap yok');
    }
    if (Number(after.amount || 0) !== 0) {
      issues.push('Transfer amount alanı 0 olmalı (transferAmount kullan)');
    }
  }

  if (after.type === 'debt' && before && before.debtId && after.debtId) {
    if (String(before.debtId) !== String(after.debtId)) {
      issues.push('Borç bağlantısı (debtId) değiştirilemez');
    }
  }

  return { ok: issues.length === 0, issues };
}

// ---------------------------------------------------------------------------
// Üç yönlü birleştirme (cloud çakışma)
// ---------------------------------------------------------------------------

export function mergeValue(base, local, remote) {
  if (same(local, remote)) return clone(local);
  if (base !== undefined && same(local, base)) return clone(remote);
  // Do not return the whole local snapshot when remote equals base: the local
  // array may be stale and omit records. Merge by ID so absent rows survive.

  if (Array.isArray(local) || Array.isArray(remote)) {
    const lArr = Array.isArray(local) ? local : [];
    const rArr = Array.isArray(remote) ? remote : [];
    const bArr = Array.isArray(base) ? base : [];
    const hasIds =
      [...lArr, ...rArr, ...bArr].filter((x) => x && x.id != null).length > 0;
    if (hasIds) {
      const byId = new Map();
      for (const item of bArr) {
        if (item && item.id != null) byId.set(String(item.id), { b: item });
      }
      for (const item of lArr) {
        if (!item || item.id == null) continue;
        const key = String(item.id);
        const cur = byId.get(key) || {};
        cur.l = item;
        byId.set(key, cur);
      }
      for (const item of rArr) {
        if (!item || item.id == null) continue;
        const key = String(item.id);
        const cur = byId.get(key) || {};
        cur.r = item;
        byId.set(key, cur);
      }
      const merged = [];
      for (const { b, l, r } of byId.values()) {
        if (!l && !r) continue;
        // Absence from a full snapshot is not proof of deletion: a device
        // may be stale or have restored an older local cache. Explicit
        // _denge_deleted tombstones are applied after this merge and are the
        // only authoritative deletion signal.
        if (!l) {
          if (r) merged.push(clone(r));
          continue;
        }
        if (!r) {
          merged.push(clone(l));
          continue;
        }
        merged.push(mergeValue(b, l, r));
      }
      // id'siz yerel ekler
      for (const item of lArr) {
        if (item && item.id == null) merged.push(clone(item));
      }
      return merged;
    }
    return [
      ...clone(rArr),
      ...clone(lArr).filter((v) => !rArr.some((r) => same(r, v)))
    ];
  }

  if (
    local &&
    remote &&
    typeof local === 'object' &&
    typeof remote === 'object' &&
    !Array.isArray(local) &&
    !Array.isArray(remote)
  ) {
    const bObj =
      base && typeof base === 'object' && !Array.isArray(base) ? base : {};
    const out = {};
    const keys = new Set([
      ...Object.keys(bObj),
      ...Object.keys(local),
      ...Object.keys(remote)
    ]);
    for (const key of keys) {
      const hasL = Object.prototype.hasOwnProperty.call(local, key);
      const hasR = Object.prototype.hasOwnProperty.call(remote, key);
      const hasB = Object.prototype.hasOwnProperty.call(bObj, key);
      if (!hasL && !hasR) continue;
      if (!hasL) {
        if (hasB && same(remote[key], bObj[key])) continue;
        out[key] = clone(remote[key]);
        continue;
      }
      if (!hasR) {
        if (hasB && same(local[key], bObj[key])) continue;
        out[key] = clone(local[key]);
        continue;
      }
      out[key] = mergeValue(hasB ? bObj[key] : undefined, local[key], remote[key]);
    }
    return out;
  }

  // Aynı skaler alan: yerel kazanır
  return clone(local);
}

/**
 * Cloud çakışma çözümlemesi: base + local + remote → birleşik payload.
 */
export function resolveCloudConflict(base, local, remote) {
  const localClean = clone(local || {});
  const remoteClean = clone(remote || {});
  const baseClean = base ? clone(base) : {};
  let merged = mergeValue(baseClean, localClean, remoteClean);
  merged = mergeDeletionMetadata(merged, remoteClean);
  merged = mergeDeletionMetadata(merged, localClean);
  return applyDeletionTombstones(merged);
}

// ---------------------------------------------------------------------------
// Çevrimdışı kuyruk
// ---------------------------------------------------------------------------

/**
 * Çevrimdışı bekleyen değişiklik kuyruğu (bellek içi simülasyon / test).
 */
export function createOfflineQueue() {
  const items = [];
  return {
    enqueue(payload, meta = {}) {
      items.push({
        payload: clone(payload),
        savedAt: meta.savedAt || new Date().toISOString(),
        attempts: 0
      });
      return items.length;
    },
    peek() {
      return items.length ? clone(items[0]) : null;
    },
    size() {
      return items.length;
    },
    /** online=true ise kuyruk flush edilir; false ise bekler */
    flush(isOnline, pushFn) {
      if (!isOnline) {
        return { flushed: 0, remaining: items.length, reason: 'offline' };
      }
      let flushed = 0;
      const errors = [];
      while (items.length) {
        const next = items[0];
        try {
          pushFn(next.payload);
          items.shift();
          flushed += 1;
        } catch (e) {
          next.attempts += 1;
          errors.push(String(e && e.message ? e.message : e));
          break;
        }
      }
      return { flushed, remaining: items.length, errors };
    },
    clear() {
      items.length = 0;
    }
  };
}

/**
 * Çevrimdışı senaryo: yerel kayıt her zaman kalır; online olunca kuyruk işler.
 */
export function offlineSaveScenario({ localData, mutation, isOnline, queue, remoteStore }) {
  const next = typeof mutation === 'function' ? mutation(clone(localData)) : clone(mutation);
  // Yerel her zaman yazılır
  const localAfter = clone(next);
  if (!isOnline) {
    queue.enqueue(localAfter);
    return {
      local: localAfter,
      remote: remoteStore ? clone(remoteStore) : null,
      queued: true,
      synced: false
    };
  }
  // Online: doğrudan remote + kuyruk boşalt
  if (remoteStore && typeof remoteStore === 'object') {
    Object.keys(localAfter).forEach((k) => {
      remoteStore[k] = clone(localAfter[k]);
    });
  }
  queue.enqueue(localAfter);
  const result = queue.flush(true, (payload) => {
    if (remoteStore) {
      Object.keys(payload).forEach((k) => {
        remoteStore[k] = clone(payload[k]);
      });
    }
  });
  return {
    local: localAfter,
    remote: remoteStore ? clone(remoteStore) : null,
    queued: result.remaining > 0,
    synced: result.remaining === 0,
    flush: result
  };
}