const round = (value) => Math.round((Number(value) || 0) * 100) / 100;
const moneyNumber = (value) => {
  const raw = String(value ?? "").trim().replace(/₺|TL/gi, "").replace(/\s/g, "");
  if (!raw) return NaN;
  const normalized = raw.includes(",") ? raw.replace(/\./g, "").replace(",", ".") : raw;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : NaN;
};
const dateOnly = (value) => String(value || "").slice(0, 10);
const monthKey = (date) => dateOnly(date).slice(0, 7);
const validDate = (value) => /^\d{4}-\d{2}-\d{2}$/.test(dateOnly(value));
const dateLabel = (value) => {
  if (!validDate(value)) return "Vade girilmedi";
  return new Date(dateOnly(value) + "T12:00:00").toLocaleDateString("tr-TR", {
    day: "2-digit", month: "short", year: "numeric"
  });
};
const categoryLabel = (value) => ({
  tax: "Vergi & Harç",
  sgk: "SGK",
  bill: "Fatura",
  other: "Diğer"
})[value] || "Diğer";
const categoryTitle = (value) => ({
  tax: "Vergi",
  sgk: "SGK",
  bill: "Fatura",
  other: "Diğer"
})[value] || "Diğer";

export function paymentObligationRemaining(record) {
  const paid = (Array.isArray(record?.payments) ? record.payments : [])
    .reduce((sum, payment) => sum + Math.max(0, Number(payment?.amount) || 0), 0);
  return Math.max(0, round(Number(record?.amount) - paid));
}

export function paymentCalendarStatus(dueDate, remaining, today) {
  if (remaining <= 0.009) return "paid";
  if (validDate(dueDate) && dateOnly(dueDate) < dateOnly(today)) return "late";
  if (validDate(dueDate)) {
    const days = Math.round(
      (new Date(dateOnly(dueDate) + "T12:00:00").getTime() -
       new Date(dateOnly(today) + "T12:00:00").getTime()) / 86400000
    );
    if (days <= 7) return "soon";
  }
  return "planned";
}

export function createPaymentCalendar(api) {
  let activeFilter = "all";

  const getData = () => api.data;
  const manualRecords = () => {
    const data = getData();
    data.paymentObligations = Array.isArray(data.paymentObligations) ? data.paymentObligations : [];
    return data.paymentObligations;
  };
  const today = () => api.localDateISO();
  const manualPaidThisMonth = (record, month) =>
    (Array.isArray(record.payments) ? record.payments : [])
      .filter((payment) => monthKey(payment.date) === month)
      .reduce((sum, payment) => sum + Math.max(0, Number(payment.amount) || 0), 0);
  const debtPaidThisMonth = (debt, month) =>
    (Array.isArray(debt.payments) ? debt.payments : [])
      .filter((payment) => monthKey(payment.date) === month)
      .reduce((sum, payment) => sum + Math.max(0, Number(payment.amount) || 0), 0);
  const creditPaidThisMonth = (row, month) => {
    const payments = (Array.isArray(row.payments) ? row.payments : [])
      .filter((payment) => monthKey(payment.date) === month)
      .reduce((sum, payment) => sum + Math.max(0, Number(payment.amount) || 0), 0);
    const imported = monthKey(row.importedPaidDate) === month
      ? Math.max(0, Number(row.importedPaidAmount) || 0) : 0;
    return round(payments + imported);
  };

  function buildItems() {
    const data = getData();
    const currentMonth = monthKey(today());
    const items = [];

    (Array.isArray(data.creditPlans) ? data.creditPlans : [])
      .filter((plan) => plan && plan.status !== "cancelled" && plan.status !== "restructured")
      .forEach((plan) => {
        (Array.isArray(plan.schedule) ? plan.schedule : []).forEach((row) => {
          const paid = Math.max(0, Number(row.amount) - api.creditDue(row));
          const remaining = api.creditDue(row);
          const paidThisMonth = creditPaidThisMonth(row, currentMonth);
          if (remaining <= 0.009 && paidThisMonth <= 0.009) return;
          items.push({
            id: "credit:" + plan.id + ":" + row.id,
            kind: "credit",
            title: plan.name || "Kredi / kart taksiti",
            subtitle: (api.creditLoan(plan) ? "Banka kredisi" : "Kredi kartı") +
              " · " + Number(row.number || 1) + ". taksit",
            date: dateOnly(row.dueDate),
            amount: Math.max(0, Number(row.amount) || 0),
            paid,
            remaining,
            paidThisMonth,
            planId: plan.id,
            rowId: row.id,
            direction: "outgoing"
          });
        });
      });

    const currentCards = typeof api.currentCardDebts === "function" ? api.currentCardDebts() : [];
    currentCards.forEach((card) => {
      const amount = Math.max(0, Number(card.amount) || 0);
      if (amount <= 0.009) return;
      items.push({
        id: "card-current:" + card.name,
        kind: "cardCurrent",
        title: card.name + " · Güncel borç",
        subtitle: "Kredi kartı mevcut borcu · Vade tarihi ayrıca belirlenmeli",
        date: dateOnly(card.dueDate),
        amount,
        paid: 0,
        remaining: amount,
        paidThisMonth: 0,
        direction: "outgoing"
      });
    });

    (Array.isArray(data.debts) ? data.debts : [])
      .filter((debt) => debt && debt.status !== "closed" && api.debtOutstanding(debt) > 0.009)
      .forEach((debt) => {
        const direction = api.debtDirectionOf(debt);
        const remaining = api.debtOutstanding(debt);
        items.push({
          id: "debt:" + debt.id,
          kind: "debt",
          title: debt.person || "Şahsi borç",
          subtitle: direction === "payable" ? "Geri ödenecek şahsi borç" : "Tahsil edilecek alacak",
          date: dateOnly(debt.dueDate),
          amount: round(Number(debt.principalAmount ?? debt.amount) || remaining),
          paid: Math.max(0, round(Number(debt.principalAmount ?? debt.amount) - remaining)),
          remaining,
          paidThisMonth: debtPaidThisMonth(debt, currentMonth),
          debtId: debt.id,
          direction: direction === "payable" ? "outgoing" : "incoming"
        });
      });

    manualRecords().forEach((record) => {
      const remaining = paymentObligationRemaining(record);
      const paidThisMonth = manualPaidThisMonth(record, currentMonth);
      if (remaining <= 0.009 && paidThisMonth <= 0.009) return;
      items.push({
        id: "manual:" + record.id,
        kind: "manual",
        title: record.name || "Ödeme",
        subtitle: categoryTitle(record.category) + " · Manuel vade kaydı",
        date: dateOnly(record.dueDate),
        amount: Math.max(0, Number(record.amount) || 0),
        paid: Math.max(0, round(Number(record.amount) - remaining)),
        remaining,
        paidThisMonth,
        recordId: record.id,
        direction: "outgoing",
        category: record.category,
        sourcePlanId: record.sourcePlanId || null,
        sourceTaxOffice: record.sourceTaxOffice || null,
        sourceTaxType: record.sourceTaxType || null,
        sourceTaxPeriod: record.sourceTaxPeriod || null,
        sourceDocumentNo: record.sourceDocumentNo || null
      });
    });

    (Array.isArray(data.expectedIncomes) ? data.expectedIncomes : [])
      .filter((record) => record && record.kind === "expense" && record.status === "pending")
      .forEach((record) => {
        const amount = Math.max(0, Number(record.amount) || 0);
        if (amount <= 0.009) return;
        items.push({
          id: "expected:" + record.id,
          kind: "expected",
          title: record.name || "Bekleyen ödeme",
          subtitle: (record.category || "Planlanan gider") + " · Bekleyen işlem",
          date: dateOnly(record.date),
          amount,
          paid: 0,
          remaining: amount,
          paidThisMonth: 0,
          expectedId: record.id,
          direction: "outgoing"
        });
      });

    return items.sort((a, b) => {
      const aDate = validDate(a.date) ? a.date : "9999-12-31";
      const bDate = validDate(b.date) ? b.date : "9999-12-31";
      return aDate.localeCompare(bDate) || a.title.localeCompare(b.title, "tr");
    });
  }

  function statusFor(item) {
    if (item.remaining <= 0.009) return "paid";
    if (item.paid > 0.009) return "partial";
    const status = paymentCalendarStatus(item.date, item.remaining, today());
    return status === "late" ? "late" : status === "soon" ? "soon" : "planned";
  }

  function statusText(status) {
    return ({
      paid: "Ödendi",
      partial: "Kısmi ödendi",
      late: "Gecikmiş",
      soon: "Yaklaşıyor",
      planned: "Bekliyor"
    })[status] || "Bekliyor";
  }

  function statusClass(status) {
    return status === "paid" ? "is-paid" :
      status === "late" ? "is-late" :
      status === "soon" ? "is-soon" :
      status === "partial" ? "is-partial" : "";
  }

  function itemMarkup(item) {
    const status = statusFor(item);
    const isIncoming = item.direction === "incoming";
    const action = item.remaining > 0.009
      ? item.kind === "credit"
        ? '<button type="button" class="pc-action" data-pc-pay-credit="' + api.esc(String(item.planId)) + '|' + api.esc(String(item.rowId)) + '">Ödeme yap</button>'
        : item.kind === "cardCurrent"
          ? '<button type="button" class="pc-action" data-pc-pay-current-card>Güncel borcu öde</button>'
          : item.kind === "debt"
            ? '<button type="button" class="pc-action" data-pc-pay-debt="' + api.esc(String(item.debtId)) + '">' + (isIncoming ? "Tahsilat al" : "Geri öde") + '</button>'
            : item.kind === "manual"
            ? '<button type="button" class="pc-action" data-pc-pay-manual="' + api.esc(String(item.recordId)) + '">Ödeme kaydet</button>'
            : '<button type="button" class="pc-action pc-action-muted" data-pc-open-expected>Bekleyen işlemleri aç</button>'
      : '<span class="pc-paid-mark">✓ Tamamlandı</span>';

    return '<article class="pc-item ' + statusClass(status) + '">' +
      '<div class="pc-date"><b>' + (validDate(item.date) ? item.date.slice(8, 10) : "—") + '</b><small>' +
        (validDate(item.date) ? new Date(item.date + "T12:00:00").toLocaleDateString("tr-TR", { month: "short" }) : "Vade yok") +
      '</small></div>' +
      '<div class="pc-main"><div class="pc-item-title">' + api.esc(item.title) + '</div>' +
        '<div class="pc-item-subtitle">' + api.esc(item.subtitle) + '</div>' +
        '<div class="pc-item-meta"><span>' + dateLabel(item.date) + '</span>' +
          (item.paid > 0.009 ? '<span>Ödenen ' + api.money(item.paid) + '</span>' : '') +
        '</div></div>' +
      '<div class="pc-item-side"><strong class="' + (isIncoming ? "is-incoming" : "") + '">' +
        (isIncoming ? "+" : "") + api.money(item.remaining > 0.009 ? item.remaining : item.amount) +
      '</strong><span class="pc-status ' + statusClass(status) + '">' + statusText(status) + '</span>' + action +
      '</div></article>';
  }

  function openAddModal() {
    const accounts = api.paymentAccounts();
    if (!accounts.length) {
      api.toast("Ödeme kaydı için YS hesapları dışında Nakit veya Banka hesabı oluştur.", "error");
      return;
    }
    document.getElementById("paymentObligationModal")?.remove();
    const defaultAccount = accounts.includes("Banka") ? "Banka" : accounts[0];
    const html =
      '<div class="settings-modal pc-modal" id="paymentObligationModal"><section class="settings-modal-card pc-modal-card" role="dialog" aria-modal="true" aria-labelledby="pcAddTitle">' +
        '<div class="pc-modal-head"><div><h3 id="pcAddTitle">Yeni ödeme kaydı</h3><p>Vergi, SGK, fatura veya diğer vadeli ödemeni ekle.</p></div><button type="button" class="pc-close" data-pc-close aria-label="Kapat">×</button></div>' +
        '<label>Ödeme adı</label><input id="pcName" class="field" maxlength="90" placeholder="Örn. Motorlu taşıtlar vergisi">' +
        '<label>Kategori</label><select id="pcCategory" class="field"><option value="tax">Vergi</option><option value="sgk">SGK</option><option value="bill">Fatura</option><option value="other">Diğer</option></select>' +
        '<label>Tutar</label><input id="pcAmount" class="field" inputmode="decimal" placeholder="0,00">' +
        '<label>Son ödeme tarihi</label><input id="pcDueDate" class="field" type="date" value="' + api.localDateISO() + '">' +
        '<label>Ödeme hesabı</label><select id="pcAccount" class="field">' + accounts.map(name => '<option value="' + api.esc(name) + '"' + (name === defaultAccount ? " selected" : "") + '>' + api.esc(name) + '</option>').join("") + '</select>' +
        '<label>Not · isteğe bağlı</label><textarea id="pcNote" class="field pc-note" rows="2" maxlength="240" placeholder="Açıklama"></textarea>' +
        '<div class="pc-modal-actions"><button type="button" class="secondary" data-pc-close>Vazgeç</button><button type="button" class="primary" id="pcSaveNew">Kaydı oluştur</button></div>' +
      '</section></div>';
    document.body.insertAdjacentHTML("beforeend", html);
    const modal = document.getElementById("paymentObligationModal");
    modal.querySelectorAll("[data-pc-close]").forEach((button) => button.addEventListener("click", () => modal.remove()));
    modal.addEventListener("click", (event) => { if (event.target === modal) modal.remove(); });
    modal.querySelector("#pcSaveNew").onclick = () => {
      const name = modal.querySelector("#pcName").value.trim();
      const category = modal.querySelector("#pcCategory").value;
      const amount = moneyNumber(modal.querySelector("#pcAmount").value);
      const dueDate = modal.querySelector("#pcDueDate").value;
      const account = modal.querySelector("#pcAccount").value;
      if (!name || !Number.isFinite(amount) || amount <= 0 || !validDate(dueDate) || !accounts.includes(account)) {
        api.toast("Ad, tutar, vade ve ödeme hesabını kontrol et.", "error");
        return;
      }
      const id = "obligation-" + Date.now() + "-" + Math.random().toString(36).slice(2, 7);
      const record = {
        id, name, category, amount: round(amount), dueDate, account,
        note: modal.querySelector("#pcNote").value.trim(),
        status: "planned", payments: [], createdAt: new Date().toISOString()
      };
      manualRecords().push(record);
      const data = getData();
      data.reminders = Array.isArray(data.reminders) ? data.reminders : [];
      data.reminders = data.reminders.filter((reminder) => String(reminder.id) !== "payment-obligation-" + id);
      data.reminders.push({
        id: "payment-obligation-" + id,
        source: "paymentObligation",
        sourceId: String(id),
        title: record.name,
        date: dueDate,
        amount: record.amount,
        daysBefore: Number(data.settings?.debtReminderDays ?? 3),
        time: String(data.settings?.recurringReminderTime || "09:00"),
        repeatMonthly: false,
        active: true,
        note: "Denge ödeme takvimi"
      });
      api.save();
      modal.remove();
      api.render();
      api.toast("Ödeme kaydı eklendi.");
    };
  }

  function openManualPayment(recordId) {
    const record = manualRecords().find((entry) => String(entry.id) === String(recordId));
    if (!record) return;
    const left = paymentObligationRemaining(record);
    if (left <= 0.009) return;
    const accounts = api.paymentAccounts();
    if (!accounts.length) {
      api.toast("Ödeme için YS hesapları dışında Nakit veya Banka hesabı gerekli.", "error");
      return;
    }
    const defaultAccount = accounts.includes(record.account) ? record.account : accounts.includes("Banka") ? "Banka" : accounts[0];
    document.getElementById("paymentObligationPayModal")?.remove();
    const html =
      '<div class="settings-modal pc-modal" id="paymentObligationPayModal"><section class="settings-modal-card pc-modal-card" role="dialog" aria-modal="true" aria-labelledby="pcPayTitle">' +
        '<div class="pc-modal-head"><div><h3 id="pcPayTitle">Ödeme kaydet</h3><p>' + api.esc(record.name) + ' · Kalan ' + api.money(left) + '</p></div><button type="button" class="pc-close" data-pc-pay-close aria-label="Kapat">×</button></div>' +
        '<label>Ödenen tutar</label><input id="pcPayAmount" class="field" inputmode="decimal" value="' + String(left).replace(".", ",") + '">' +
        '<label>Gerçek ödeme tarihi</label><input id="pcPayDate" class="field" type="date" value="' + api.localDateISO() + '" max="' + api.localDateISO() + '">' +
        '<label>Ödeme hesabı</label><select id="pcPayAccount" class="field">' + accounts.map(name => '<option value="' + api.esc(name) + '"' + (name === defaultAccount ? " selected" : "") + '>' + api.esc(name) + '</option>').join("") + '</select>' +
        '<p class="pc-payment-note">Bu işlem yalnızca ödeme gerçekleştiğinde tek bir gider hareketi oluşturur. Planlanan borç tutarı önceden bakiyeden düşülmez.</p>' +
        '<div class="pc-modal-actions"><button type="button" class="secondary" data-pc-pay-close>Vazgeç</button><button type="button" class="primary" id="pcSavePayment">Ödemeyi kaydet</button></div>' +
      '</section></div>';
    document.body.insertAdjacentHTML("beforeend", html);
    const modal = document.getElementById("paymentObligationPayModal");
    modal.querySelectorAll("[data-pc-pay-close]").forEach((button) => button.addEventListener("click", () => modal.remove()));
    modal.addEventListener("click", (event) => { if (event.target === modal) modal.remove(); });
    modal.querySelector("#pcSavePayment").onclick = () => {
      const amount = moneyNumber(modal.querySelector("#pcPayAmount").value);
      const date = modal.querySelector("#pcPayDate").value;
      const account = modal.querySelector("#pcPayAccount").value;
      if (!Number.isFinite(amount) || amount <= 0 || amount > left + 0.009 ||
          !validDate(date) || date > api.localDateISO() || !accounts.includes(account)) {
        api.toast("Ödenen tutar, tarih ve hesabı kontrol et.", "error");
        return;
      }
      const paymentId = "obligation-payment-" + Date.now();
      const transactionId = "tx-" + paymentId;
      const transaction = {
        id: transactionId,
        type: "expense",
        name: record.name + " · Ödeme",
        category: categoryLabel(record.category),
        amount: -round(amount),
        date,
        time: new Date().toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" }),
        account,
        paymentObligationId: String(record.id),
        paymentObligationPaymentId: paymentId
      };
      record.payments = Array.isArray(record.payments) ? record.payments : [];
      record.payments.push({ id: paymentId, amount: round(amount), date, account, transactionId });
      record.status = paymentObligationRemaining(record) <= 0.009 ? "paid" : "partial";
      const data = getData();
      data.transactions = Array.isArray(data.transactions) ? data.transactions : [];
      data.transactions.unshift(transaction);
      const reminder = (data.reminders || []).find((entry) => String(entry.id) === "payment-obligation-" + String(record.id));
      if (reminder) {
        reminder.amount = paymentObligationRemaining(record);
        reminder.active = reminder.amount > 0.009;
      }
      api.save();
      modal.remove();
      api.render();
      api.toast(record.status === "paid" ? "Ödeme tamamlandı." : "Kısmi ödeme kaydedildi.");
    };
  }

  function render() {
    const items = buildItems();
    const currentMonth = monthKey(today());
    const outgoing = items.filter((item) => item.direction === "outgoing");
    const dueThisMonth = outgoing
      .filter((item) => monthKey(item.date) === currentMonth)
      .reduce((sum, item) => sum + item.remaining, 0);
    const paidThisMonth = outgoing.reduce((sum, item) => sum + item.paidThisMonth, 0);
    const remainingAll = outgoing.reduce((sum, item) => sum + item.remaining, 0);
    const overdue = outgoing
      .filter((item) => validDate(item.date) && item.date < today())
      .reduce((sum, item) => sum + item.remaining, 0);
    const incoming = items.filter((item) => item.direction === "incoming");
    const receivableTotal = incoming.reduce((sum, item) => sum + item.remaining, 0);
    const filtered = items.filter((item) => {
      const status = statusFor(item);
      if (activeFilter === "late") return status === "late";
      if (activeFilter === "soon") return status === "soon";
      if (activeFilter === "paid") return item.paidThisMonth > 0.009 && item.remaining <= 0.009;
      if (activeFilter === "incoming") return item.direction === "incoming";
      return activeFilter === "all" || item.direction === "outgoing";
    });
    const rendered = [];
    const taxGroups = new Map();
    filtered.forEach(item => {
      if (item.kind === "manual" && item.category === "tax" && item.sourcePlanId) {
        const key = String(item.sourcePlanId);
        if (!taxGroups.has(key)) taxGroups.set(key, []);
        taxGroups.get(key).push(item);
      } else {
        rendered.push({ date: item.date, html: itemMarkup(item) });
      }
    });
    taxGroups.forEach((group, planId) => {
      const ordered = group.slice().sort((a,b) => String(a.date).localeCompare(String(b.date)));
      const remaining = round(ordered.reduce((sum,item) => sum + item.remaining, 0));
      const original = round(ordered.reduce((sum,item) => sum + item.amount, 0));
      const paid = round(ordered.reduce((sum,item) => sum + item.paid, 0));
      const lateCount = ordered.filter(item => statusFor(item) === "late").length;
      const next = ordered.find(item => item.remaining > 0.009);
      const first = ordered[0];
      const title = [first.sourceTaxOffice, first.sourceTaxType].filter(Boolean).join(" · ") || first.title || "Vergi borcu";
      const details = ordered.map(itemMarkup).join("");
      const html = '<details class="pc-tax-plan-group">' +
        '<summary><span class="pc-tax-plan-icon">₺</span><span class="pc-tax-plan-main"><b>' + api.esc(title) + '</b><small>' +
        api.esc(planId) + (first.sourceDocumentNo ? ' · Belge ' + api.esc(first.sourceDocumentNo) : '') +
        ' · ' + ordered.length + ' taksit' + (next ? ' · Sonraki vade ' + dateLabel(next.date) : '') +
        '</small></span><span class="pc-tax-plan-side"><b>' + api.money(remaining) + '</b><small>' +
        (lateCount ? lateCount + ' gecikmiş' : paid > 0.009 ? api.money(paid) + ' ödendi' : 'Kalan borç') +
        '</small></span><span class="pc-tax-plan-chevron">⌄</span></summary>' +
        '<div class="pc-tax-plan-meta"><span>Plan toplamı <b>' + api.money(original) + '</b></span><span>Ödenen <b>' + api.money(paid) + '</b></span><span>Kalan <b>' + api.money(remaining) + '</b></span></div>' +
        '<div class="pc-tax-plan-items">' + details + '</div></details>';
      rendered.push({ date: next?.date || ordered[0]?.date || "9999-12-31", html });
    });
    rendered.sort((a,b) => String(a.date).localeCompare(String(b.date)));
    const list = rendered.length
      ? rendered.map(entry => entry.html).join("")
      : '<div class="pc-empty"><span>✓</span><b>Bu görünümde ödeme yok</b><small>Mevcut kredi planları, borçlar ve yeni vade kayıtları burada listelenir.</small></div>';
    return '<section class="pc-page">' +
      '<header class="pc-header"><div><p class="pc-kicker">DENGE · FİNANS PLANI</p><h1>Ödeme Takvimi</h1><p>Vadeler, taksitler ve gerçekleşen ödemeler tek yerde.</p></div><button type="button" class="primary pc-add" id="pcAdd">＋ Yeni ödeme</button></header>' +
      '<div class="pc-summary">' +
        '<article><small>Bu ay ödenecek</small><strong>' + api.money(dueThisMonth) + '</strong></article>' +
        '<article><small>Bu ay ödenen</small><strong>' + api.money(paidThisMonth) + '</strong></article>' +
        '<article><small>Kalan ödeme yükü</small><strong>' + api.money(remainingAll) + '</strong></article>' +
        '<article class="pc-summary-alert"><small>Gecikmiş ödemeler</small><strong>' + api.money(overdue) + '</strong></article>' +
      '</div>' +
      (receivableTotal > 0.009 ? '<div class="pc-receivable"><span><b>Tahsil edilecek alacaklar</b><small>Şahsi alacak kayıtlarının kalan toplamı</small></span><strong>' + api.money(receivableTotal) + '</strong><button type="button" data-pc-filter-incoming>Görüntüle</button></div>' : '') +
      '<div class="pc-toolbar"><div><b>Ödeme listesi</b><small>' + filtered.length + ' kayıt</small></div><nav aria-label="Ödeme filtreleri">' +
        [['all','Tümü'],['soon','Yaklaşıyor'],['late','Gecikmiş'],['paid','Bu ay ödenen'],['incoming','Alacaklar']].map(([key,label]) => '<button type="button" data-pc-filter="' + key + '" class="' + (activeFilter === key ? 'active' : '') + '">' + label + '</button>').join("") +
      '</nav></div>' +
      '<div class="pc-list">' + list + '</div>' +
      '<p class="pc-footnote">Planlanan taksit ve vadeler mevcut hesap bakiyelerini değiştirmez. Ödeme kaydı yalnızca gerçekleştiği gün oluşturulur. Kredi ve şahsi borç ödemeleri mevcut Denge ödeme akışlarını kullanır; Net Varlık formülü değiştirilmez.</p>' +
    '</section>';
  }

  function bind() {
    document.getElementById("pcAdd")?.addEventListener("click", openAddModal);
    document.querySelectorAll("[data-pc-filter]").forEach((button) => {
      button.onclick = () => { activeFilter = button.dataset.pcFilter || "all"; api.render(); };
    });
    document.querySelector("[data-pc-filter-incoming]")?.addEventListener("click", () => {
      activeFilter = "incoming"; api.render();
    });
    document.querySelectorAll("[data-pc-pay-credit]").forEach((button) => {
      button.onclick = () => {
        const [planId, rowId] = String(button.dataset.pcPayCredit || "").split("|");
        if (planId && rowId) api.payCredit(planId, rowId);
      };
    });
    document.querySelectorAll("[data-pc-pay-debt]").forEach((button) => {
      button.onclick = () => api.payDebt(button.dataset.pcPayDebt);
    });
    document.querySelector("[data-pc-pay-current-card]")?.addEventListener("click", api.payCurrentCardDebt);
    document.querySelectorAll("[data-pc-pay-manual]").forEach((button) => {
      button.onclick = () => openManualPayment(button.dataset.pcPayManual);
    });
    document.querySelector("[data-pc-open-expected]")?.addEventListener("click", api.openExpectedExpenses);
  }

  return { render, bind, openManualPayment };
}
