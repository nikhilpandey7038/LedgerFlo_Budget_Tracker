(function () {
  "use strict";

  const STORAGE_KEY = "ledgerflow_budget_entries_v1";

  const CATEGORIES = {
    expense: [
      "Rent & Housing",
      "Food & Groceries",
      "Transport",
      "Utilities & Bills",
      "Health",
      "Shopping",
      "Entertainment",
      "Education",
      "Other Expense"
    ],
    income: [
      "Salary",
      "Freelance",
      "Bonus",
      "Investment Return",
      "Gift",
      "Refund",
      "Other Income"
    ]
  };

  const CATEGORY_COLORS = {
    "Rent & Housing": "#c2410c",
    "Food & Groceries": "#d97706",
    "Transport": "#0f766e",
    "Utilities & Bills": "#2563eb",
    "Health": "#be123c",
    "Shopping": "#7c3aed",
    "Entertainment": "#4f46e5",
    "Education": "#0891b2",
    "Other Expense": "#475569"
  };

  const moneyFormatter = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });

  const dateFormatter = new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric"
  });

  // Single source of truth for application state
  let entries = [];
  let editingId = null;
  let activeTypeFilter = "all";
  let activeCategoryFilter = "all";
  let activeSearchQuery = "";
  let undoState = null;
  let toastTimer = null;

  // Cached DOM references
  const dom = {
    totalBalance: document.getElementById("total-balance"),
    balanceCard: document.getElementById("balance-card"),
    balanceStatus: document.getElementById("balance-status"),
    balanceFootnote: document.getElementById("balance-footnote"),
    totalIncome: document.getElementById("total-income"),
    incomeCount: document.getElementById("income-count"),
    totalExpenses: document.getElementById("total-expenses"),
    expenseCount: document.getElementById("expense-count"),

    formPanel: document.querySelector(".form-panel"),
    formHeading: document.getElementById("form-heading"),
    formSubtitle: document.getElementById("form-subtitle"),
    editingIndicator: document.getElementById("editing-indicator"),
    form: document.getElementById("entry-form"),
    typeRadios: document.querySelectorAll('input[name="type"]'),
    typeExpense: document.getElementById("type-expense"),
    typeIncome: document.getElementById("type-income"),
    categorySelect: document.getElementById("entry-category"),
    dateInput: document.getElementById("entry-date"),
    amountInput: document.getElementById("entry-amount"),
    noteInput: document.getElementById("entry-note"),
    submitBtn: document.getElementById("submit-btn"),
    cancelEditBtn: document.getElementById("cancel-edit-btn"),

    typeError: document.getElementById("type-error"),
    categoryError: document.getElementById("category-error"),
    dateError: document.getElementById("date-error"),
    amountError: document.getElementById("amount-error"),

    chartTotal: document.getElementById("chart-total"),
    categoryChart: document.getElementById("category-chart"),
    chartSummary: document.getElementById("chart-summary"),
    ratioIncomeLabel: document.getElementById("ratio-income-label"),
    ratioExpenseLabel: document.getElementById("ratio-expense-label"),
    ratioBarIncome: document.getElementById("ratio-bar-income"),
    ratioBarExpense: document.getElementById("ratio-bar-expense"),
    ratioSvgDesc: document.getElementById("ratio-svg-desc"),
    ratioSummary: document.getElementById("ratio-summary"),

    entriesMeta: document.getElementById("entries-meta"),
    entriesList: document.getElementById("entries-list"),
    emptyState: document.getElementById("empty-state"),
    emptyTitle: document.getElementById("empty-title"),
    emptyDescription: document.getElementById("empty-description"),
    emptyActionBtn: document.getElementById("empty-action-btn"),

    loadSampleBtn: document.getElementById("load-sample-btn"),
    clearAllBtn: document.getElementById("clear-all-btn"),
    clearConfirmBar: document.getElementById("clear-confirm-bar"),
    confirmClearBtn: document.getElementById("confirm-clear-btn"),
    cancelClearBtn: document.getElementById("cancel-clear-btn"),

    filterPills: document.querySelectorAll(".filter-pill"),
    filterCategory: document.getElementById("filter-category"),
    filterSearch: document.getElementById("filter-search"),

    srAnnouncer: document.getElementById("sr-announcer"),
    toast: document.getElementById("toast"),
    toastMessage: document.getElementById("toast-message"),
    toastUndoBtn: document.getElementById("toast-undo-btn"),
    toastCloseBtn: document.getElementById("toast-close-btn")
  };

  /* -------------------- Money & Date Utilities -------------------- */

  // Convert a rupee value to exact integer paise to prevent floating-point drift.
  function toPaise(amount) {
    return Math.round(Number(amount) * 100);
  }

  function fromPaise(paise) {
    return paise / 100;
  }

  function formatMoneyFromPaise(paise) {
    return moneyFormatter.format(fromPaise(paise));
  }

  function getTodayISO() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function formatDisplayDate(isoDate) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
    if (!match) return isoDate;
    const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    return Number.isNaN(date.getTime()) ? isoDate : dateFormatter.format(date);
  }

  function isValidISODate(value) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    if (!match) return false;
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    if (year < 2000 || year > 2100) return false;
    const dt = new Date(year, month - 1, day);
    return dt.getFullYear() === year && dt.getMonth() === month - 1 && dt.getDate() === day;
  }

  function createId() {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      return crypto.randomUUID();
    }
    return `entry-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
  }

  /* -------------------- Sample Data (10 Invented Entries) -------------------- */

  function createSampleEntries() {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const maxDay = now.getDate();

    const dayStr = (offsetDaysAgo) => {
      const targetDay = Math.max(1, maxDay - offsetDaysAgo);
      return `${year}-${month}-${String(targetDay).padStart(2, "0")}`;
    };

    const baseTime = Date.now();

    return [
      { id: "sample-10", type: "income", category: "Salary", amount: 58000, date: dayStr(18), note: "Monthly stipend & salary", createdAt: baseTime - 10000 },
      { id: "sample-09", type: "expense", category: "Rent & Housing", amount: 16500, date: dayStr(16), note: "Apartment rent", createdAt: baseTime - 9000 },
      { id: "sample-08", type: "expense", category: "Utilities & Bills", amount: 2850.5, date: dayStr(14), note: "Electricity & broadband", createdAt: baseTime - 8000 },
      { id: "sample-07", type: "expense", category: "Food & Groceries", amount: 4620.75, date: dayStr(12), note: "Supermarket groceries", createdAt: baseTime - 7000 },
      { id: "sample-06", type: "expense", category: "Transport", amount: 1840, date: dayStr(10), note: "Metro pass & fuel", createdAt: baseTime - 6000 },
      { id: "sample-05", type: "income", category: "Freelance", amount: 12500, date: dayStr(8), note: "Landing page UI project", createdAt: baseTime - 5000 },
      { id: "sample-04", type: "expense", category: "Education", amount: 2499, date: dayStr(6), note: "Web development course", createdAt: baseTime - 4000 },
      { id: "sample-03", type: "expense", category: "Entertainment", amount: 1320, date: dayStr(4), note: "Weekend movie & dinner", createdAt: baseTime - 3000 },
      { id: "sample-02", type: "expense", category: "Health", amount: 960.25, date: dayStr(2), note: "Pharmacy & checkup", createdAt: baseTime - 2000 },
      { id: "sample-01", type: "expense", category: "Food & Groceries", amount: 1180, date: dayStr(0), note: "Fresh vegetables & coffee", createdAt: baseTime - 1000 }
    ];
  }

  /* -------------------- Storage (try/catch safe) -------------------- */

  function sanitizeEntry(raw) {
    if (!raw || typeof raw !== "object") return null;
    const type = raw.type === "income" || raw.type === "expense" ? raw.type : null;
    const category = typeof raw.category === "string" ? raw.category.trim() : "";
    const amount = Number(raw.amount);
    const date = typeof raw.date === "string" ? raw.date.trim() : "";

    if (!type || !category || !Number.isFinite(amount) || amount <= 0 || !isValidISODate(date)) {
      return null;
    }

    return {
      id: typeof raw.id === "string" && raw.id.trim() ? raw.id.trim() : createId(),
      type,
      category,
      amount: fromPaise(toPaise(amount)),
      date,
      note: typeof raw.note === "string" ? raw.note.trim().slice(0, 60) : "",
      createdAt: Number.isFinite(Number(raw.createdAt)) ? Number(raw.createdAt) : 0
    };
  }

  function loadEntries() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw === null) {
        // First visit: seed 10 sample entries so the dashboard & chart are immediately meaningful
        const seeded = createSampleEntries();
        saveEntries(seeded);
        return seeded;
      }

      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) {
        return [];
      }

      return parsed.map(sanitizeEntry).filter(Boolean);
    } catch (err) {
      console.warn("Could not read entries from localStorage:", err);
      showToast("Saved data could not be loaded. Starting fresh.", false);
      return [];
    }
  }

  function saveEntries(list) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
    } catch (err) {
      console.warn("Could not save entries to localStorage:", err);
      showToast("Storage is full or unavailable. Changes may not persist.", false);
    }
  }

  /* -------------------- Calculations (reduce + integer paise) -------------------- */

  function computeTotals(list) {
    return list.reduce(
      (acc, entry) => {
        const paise = toPaise(entry.amount);
        if (entry.type === "income") {
          acc.incomePaise += paise;
          acc.incomeCount += 1;
        } else {
          acc.expensePaise += paise;
          acc.expenseCount += 1;
        }
        acc.balancePaise = acc.incomePaise - acc.expensePaise;
        return acc;
      },
      { incomePaise: 0, expensePaise: 0, balancePaise: 0, incomeCount: 0, expenseCount: 0 }
    );
  }

  function computeSpendingByCategory(list) {
    const map = list
      .filter((entry) => entry.type === "expense")
      .reduce((acc, entry) => {
        acc[entry.category] = (acc[entry.category] || 0) + toPaise(entry.amount);
        return acc;
      }, {});

    return Object.keys(map)
      .map((category) => ({ category, paise: map[category] }))
      .sort((a, b) => b.paise - a.paise || a.category.localeCompare(b.category));
  }

  function getSortedFilteredEntries() {
    const query = activeSearchQuery.trim().toLowerCase();

    return entries
      .filter((entry) => {
        if (activeTypeFilter !== "all" && entry.type !== activeTypeFilter) return false;
        if (activeCategoryFilter !== "all" && entry.category !== activeCategoryFilter) return false;
        if (query) {
          const hay = `${entry.category} ${entry.note} ${entry.type} ${entry.date}`.toLowerCase();
          if (!hay.includes(query)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (a.date !== b.date) return b.date.localeCompare(a.date);
        return (b.createdAt || 0) - (a.createdAt || 0);
      });
  }

  /* -------------------- Form Helpers & Validation -------------------- */

  function getSelectedType() {
    return dom.typeIncome.checked ? "income" : "expense";
  }

  function populateCategoryOptions(type, selectedValue) {
    const options = CATEGORIES[type] || [];
    dom.categorySelect.innerHTML = "";

    const placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.textContent = "Select a category";
    dom.categorySelect.appendChild(placeholder);

    options.forEach((cat) => {
      const opt = document.createElement("option");
      opt.value = cat;
      opt.textContent = cat;
      dom.categorySelect.appendChild(opt);
    });

    if (selectedValue && options.includes(selectedValue)) {
      dom.categorySelect.value = selectedValue;
    } else if (selectedValue) {
      // Preserve legacy/custom category when editing
      const custom = document.createElement("option");
      custom.value = selectedValue;
      custom.textContent = selectedValue;
      dom.categorySelect.appendChild(custom);
      dom.categorySelect.value = selectedValue;
    } else {
      dom.categorySelect.value = "";
    }
  }

  function populateCategoryFilterDropdown() {
    const previousValue = activeCategoryFilter;
    const usedCategories = Array.from(new Set(entries.map((entry) => entry.category))).sort((a, b) =>
      a.localeCompare(b)
    );

    dom.filterCategory.innerHTML = "";
    const allOption = document.createElement("option");
    allOption.value = "all";
    allOption.textContent = "All categories";
    dom.filterCategory.appendChild(allOption);

    usedCategories.forEach((cat) => {
      const opt = document.createElement("option");
      opt.value = cat;
      opt.textContent = cat;
      dom.filterCategory.appendChild(opt);
    });

    if (previousValue !== "all" && usedCategories.includes(previousValue)) {
      dom.filterCategory.value = previousValue;
    } else {
      activeCategoryFilter = "all";
      dom.filterCategory.value = "all";
    }
  }

  function clearFieldError(inputEl, errorEl) {
    errorEl.textContent = "";
    if (inputEl) {
      inputEl.removeAttribute("aria-invalid");
    }
  }

  function clearAllErrors() {
    clearFieldError(null, dom.typeError);
    clearFieldError(dom.categorySelect, dom.categoryError);
    clearFieldError(dom.dateInput, dom.dateError);
    clearFieldError(dom.amountInput, dom.amountError);
  }

  function setFieldError(inputEl, errorEl, message) {
    errorEl.textContent = message;
    if (inputEl) {
      inputEl.setAttribute("aria-invalid", "true");
    }
  }

  function validateForm() {
    clearAllErrors();
    let isValid = true;
    let firstInvalidEl = null;

    const type = dom.typeIncome.checked ? "income" : dom.typeExpense.checked ? "expense" : "";
    const category = dom.categorySelect.value.trim();
    const date = dom.dateInput.value.trim();
    const rawAmount = dom.amountInput.value.trim();

    if (!type) {
      setFieldError(null, dom.typeError, "Choose either Expense or Income.");
      isValid = false;
      firstInvalidEl = firstInvalidEl || dom.typeExpense;
    }

    if (!category) {
      setFieldError(dom.categorySelect, dom.categoryError, "Please choose a category.");
      isValid = false;
      firstInvalidEl = firstInvalidEl || dom.categorySelect;
    }

    if (!date || !isValidISODate(date)) {
      setFieldError(dom.dateInput, dom.dateError, "Enter a valid date (YYYY-MM-DD).");
      isValid = false;
      firstInvalidEl = firstInvalidEl || dom.dateInput;
    }

    if (!rawAmount) {
      setFieldError(dom.amountInput, dom.amountError, "Enter an amount greater than 0.");
      isValid = false;
      firstInvalidEl = firstInvalidEl || dom.amountInput;
    } else {
      const parsed = Number(rawAmount);
      if (!Number.isFinite(parsed) || parsed <= 0) {
        setFieldError(dom.amountInput, dom.amountError, "Amount must be a positive number.");
        isValid = false;
        firstInvalidEl = firstInvalidEl || dom.amountInput;
      } else if (!/^\d+(\.\d{1,2})?$/.test(rawAmount)) {
        setFieldError(dom.amountInput, dom.amountError, "Use up to 2 decimal places (for example, 250.50).");
        isValid = false;
        firstInvalidEl = firstInvalidEl || dom.amountInput;
      } else if (parsed > 999999999) {
        setFieldError(dom.amountInput, dom.amountError, "Amount is too large. Enter less than 100 crore.");
        isValid = false;
        firstInvalidEl = firstInvalidEl || dom.amountInput;
      }
    }

    if (!isValid && firstInvalidEl) {
      firstInvalidEl.focus();
    }

    return {
      isValid,
      data: {
        type,
        category,
        amount: fromPaise(toPaise(rawAmount)),
        date,
        note: dom.noteInput.value.trim().slice(0, 60)
      }
    };
  }

  function resetFormToAddMode() {
    editingId = null;
    dom.form.reset();
    dom.typeExpense.checked = true;
    populateCategoryOptions("expense", "");
    dom.dateInput.value = getTodayISO();
    clearAllErrors();

    dom.formPanel.classList.remove("is-editing");
    dom.formHeading.textContent = "Add Entry";
    dom.formSubtitle.textContent = "Record an income or expense item";
    dom.editingIndicator.hidden = true;
    dom.submitBtn.textContent = "Add Entry";
    dom.cancelEditBtn.hidden = true;
  }

  function enterEditMode(id) {
    const entry = entries.find((item) => item.id === id);
    if (!entry) return;

    editingId = entry.id;
    dom.typeIncome.checked = entry.type === "income";
    dom.typeExpense.checked = entry.type === "expense";
    populateCategoryOptions(entry.type, entry.category);
    dom.dateInput.value = entry.date;
    dom.amountInput.value = String(entry.amount);
    dom.noteInput.value = entry.note || "";
    clearAllErrors();

    dom.formPanel.classList.add("is-editing");
    dom.formHeading.textContent = "Edit Entry";
    dom.formSubtitle.textContent = `Updating ${entry.category} (${formatDisplayDate(entry.date)})`;
    dom.editingIndicator.hidden = false;
    dom.submitBtn.textContent = "Save Changes";
    dom.cancelEditBtn.hidden = false;

    renderEntries();
    dom.formPanel.scrollIntoView({ behavior: "smooth", block: "nearest" });
    dom.amountInput.focus();
    announce(`Editing ${entry.type} entry for ${entry.category}.`);
  }

  /* -------------------- Rendering Functions -------------------- */

  function renderSummary(totals) {
    dom.totalBalance.textContent = formatMoneyFromPaise(totals.balancePaise);
    dom.totalIncome.textContent = formatMoneyFromPaise(totals.incomePaise);
    dom.totalExpenses.textContent = formatMoneyFromPaise(totals.expensePaise);

    dom.incomeCount.textContent = `${totals.incomeCount} ${totals.incomeCount === 1 ? "income entry" : "income entries"}`;
    dom.expenseCount.textContent = `${totals.expenseCount} ${totals.expenseCount === 1 ? "expense entry" : "expense entries"}`;

    dom.balanceCard.classList.toggle("is-negative", totals.balancePaise < 0);

    if (totals.incomeCount === 0 && totals.expenseCount === 0) {
      dom.balanceStatus.textContent = "No Data";
      dom.balanceFootnote.textContent = "Add an income or expense entry to begin.";
    } else if (totals.balancePaise > 0) {
      const savingsRate = totals.incomePaise > 0
        ? Math.round((totals.balancePaise / totals.incomePaise) * 100)
        : 0;
      dom.balanceStatus.textContent = "Surplus";
      dom.balanceFootnote.textContent = totals.incomePaise > 0
        ? `Keeping ${savingsRate}% of total income`
        : "Positive net balance across all entries";
    } else if (totals.balancePaise < 0) {
      dom.balanceStatus.textContent = "Deficit";
      dom.balanceFootnote.textContent = `Spending exceeds income by ${formatMoneyFromPaise(Math.abs(totals.balancePaise))}`;
    } else {
      dom.balanceStatus.textContent = "Break-even";
      dom.balanceFootnote.textContent = "Income exactly matches total spending";
    }
  }

  function renderRatioChart(totals) {
    const combined = totals.incomePaise + totals.expensePaise;

    if (combined === 0) {
      dom.ratioIncomeLabel.textContent = "Income: 0%";
      dom.ratioExpenseLabel.textContent = "Expenses: 0%";
      dom.ratioBarIncome.setAttribute("width", "0");
      dom.ratioBarExpense.setAttribute("width", "0");
      dom.ratioBarExpense.setAttribute("x", "0");
      dom.ratioSvgDesc.textContent = "No entries recorded yet. Income and expenses are both 0%.";
      dom.ratioSummary.textContent = "Add entries to compare income against expenses.";
      return;
    }

    const incomePct = Math.round((totals.incomePaise / combined) * 100);
    const expensePct = 100 - incomePct;
    const totalWidth = 400;
    const incomeWidth = Math.round((totals.incomePaise / combined) * totalWidth);
    const expenseWidth = totalWidth - incomeWidth;

    dom.ratioIncomeLabel.textContent = `Income: ${incomePct}%`;
    dom.ratioExpenseLabel.textContent = `Expenses: ${expensePct}%`;

    dom.ratioBarIncome.setAttribute("x", "0");
    dom.ratioBarIncome.setAttribute("width", String(incomeWidth));

    dom.ratioBarExpense.setAttribute("x", String(incomeWidth));
    dom.ratioBarExpense.setAttribute("width", String(expenseWidth));

    const desc = `Out of ${formatMoneyFromPaise(combined)} in total cash flow, income is ${formatMoneyFromPaise(totals.incomePaise)} (${incomePct}%) and expenses are ${formatMoneyFromPaise(totals.expensePaise)} (${expensePct}%).`;
    dom.ratioSvgDesc.textContent = desc;
    dom.ratioSummary.textContent = `Income accounts for ${incomePct}% and expenses account for ${expensePct}% of total cash flow.`;
  }

  function renderCategoryChart(totals) {
    const categories = computeSpendingByCategory(entries);
    dom.chartTotal.textContent = formatMoneyFromPaise(totals.expensePaise);
    dom.categoryChart.innerHTML = "";

    if (categories.length === 0) {
      const empty = document.createElement("p");
      empty.className = "chart-empty";
      empty.textContent = "No expense categories to display yet.";
      dom.categoryChart.appendChild(empty);
      dom.chartSummary.textContent = "No expenses recorded yet. Add an expense entry to visualize spending by category.";
      return;
    }

    const maxPaise = categories[0].paise || 1;
    const fallbackPalette = ["#c2410c", "#d97706", "#0f766e", "#2563eb", "#7c3aed", "#be123c", "#475569"];

    categories.forEach((item, index) => {
      const widthPct = Math.max(2, (item.paise / maxPaise) * 100);
      const sharePct = totals.expensePaise > 0
        ? Math.round((item.paise / totals.expensePaise) * 100)
        : 0;
      const barColor = CATEGORY_COLORS[item.category] || fallbackPalette[index % fallbackPalette.length];

      const row = document.createElement("div");
      row.className = "bar-row";
      row.setAttribute("role", "listitem");

      const meta = document.createElement("div");
      meta.className = "bar-row-meta";

      const nameWrap = document.createElement("span");
      nameWrap.className = "bar-cat-name";

      const swatch = document.createElement("span");
      swatch.className = "bar-swatch";
      swatch.style.backgroundColor = barColor;
      swatch.setAttribute("aria-hidden", "true");

      const nameText = document.createTextNode(item.category);
      nameWrap.append(swatch, nameText);

      const values = document.createElement("span");
      values.className = "bar-values";

      const amountSpan = document.createElement("span");
      amountSpan.className = "bar-amount";
      amountSpan.textContent = formatMoneyFromPaise(item.paise);

      const shareSpan = document.createElement("span");
      shareSpan.className = "bar-share";
      shareSpan.textContent = `${sharePct}%`;

      values.append(amountSpan, shareSpan);
      meta.append(nameWrap, values);

      const track = document.createElement("div");
      track.className = "bar-track";
      track.setAttribute("role", "img");
      track.setAttribute(
        "aria-label",
        `${item.category}: ${formatMoneyFromPaise(item.paise)}, ${sharePct}% of total spending`
      );

      const fill = document.createElement("div");
      fill.className = "bar-fill";
      fill.style.width = `${widthPct.toFixed(2)}%`;
      fill.style.backgroundColor = barColor;

      track.appendChild(fill);
      row.append(meta, track);
      dom.categoryChart.appendChild(row);
    });

    const top = categories[0];
    const topShare = totals.expensePaise > 0
      ? Math.round((top.paise / totals.expensePaise) * 100)
      : 0;
    dom.chartSummary.textContent = `Summary: ${categories.length} expense ${categories.length === 1 ? "category" : "categories"} totaling ${formatMoneyFromPaise(totals.expensePaise)}. Highest spending is ${top.category} at ${formatMoneyFromPaise(top.paise)} (${topShare}% of spending).`;
  }

  function renderEntries() {
    const filtered = getSortedFilteredEntries();
    dom.entriesList.innerHTML = "";
    dom.entriesMeta.textContent = `Showing ${filtered.length} of ${entries.length} ${entries.length === 1 ? "entry" : "entries"} · Newest first`;
    dom.clearAllBtn.disabled = entries.length === 0;

    if (filtered.length === 0) {
      dom.emptyState.hidden = false;
      if (entries.length === 0) {
        dom.emptyTitle.textContent = "No entries yet";
        dom.emptyDescription.textContent = "Add your first income or expense entry using the form, or load 10 sample entries to explore.";
        dom.emptyActionBtn.textContent = "Load 10 Sample Entries";
        dom.emptyActionBtn.dataset.action = "load-sample";
      } else {
        dom.emptyTitle.textContent = "No matching entries";
        dom.emptyDescription.textContent = "Try clearing your search text or changing the active type and category filters.";
        dom.emptyActionBtn.textContent = "Reset Filters";
        dom.emptyActionBtn.dataset.action = "reset-filters";
      }
      return;
    }

    dom.emptyState.hidden = true;

    const fragment = document.createDocumentFragment();

    filtered.forEach((entry) => {
      const isIncome = entry.type === "income";
      const li = document.createElement("li");
      li.className = `entry-item ${isIncome ? "is-income" : "is-expense"}${editingId === entry.id ? " is-being-edited" : ""}`;
      li.dataset.id = entry.id;

      // Directional icon chip (not relying on color alone)
      const chip = document.createElement("div");
      chip.className = `entry-type-chip ${isIncome ? "chip-income" : "chip-expense"}`;
      chip.setAttribute("aria-hidden", "true");
      chip.textContent = isIncome ? "↗" : "↙";

      // Main details
      const main = document.createElement("div");
      main.className = "entry-main";

      const top = document.createElement("div");
      top.className = "entry-top";

      const category = document.createElement("span");
      category.className = "entry-category";
      category.textContent = entry.category;

      const kind = document.createElement("span");
      kind.className = `entry-kind-text ${isIncome ? "kind-income" : "kind-expense"}`;
      kind.textContent = isIncome ? "Income" : "Expense";

      top.append(category, kind);

      const meta = document.createElement("p");
      meta.className = "entry-meta";

      const dateSpan = document.createElement("time");
      dateSpan.dateTime = entry.date;
      dateSpan.textContent = formatDisplayDate(entry.date);
      meta.appendChild(dateSpan);

      if (entry.note) {
        const dot = document.createElement("span");
        dot.setAttribute("aria-hidden", "true");
        dot.textContent = "·";
        const noteSpan = document.createElement("span");
        noteSpan.className = "entry-note";
        noteSpan.textContent = entry.note;
        noteSpan.title = entry.note;
        meta.append(dot, noteSpan);
      }

      main.append(top, meta);

      // Amount with explicit +/- prefix for clarity beyond color
      const amount = document.createElement("div");
      amount.className = `entry-amount ${isIncome ? "amount-income" : "amount-expense"}`;
      const sign = isIncome ? "+" : "−";
      amount.textContent = `${sign}${formatMoneyFromPaise(toPaise(entry.amount))}`;

      // Actions
      const actions = document.createElement("div");
      actions.className = "entry-actions";

      const editBtn = document.createElement("button");
      editBtn.type = "button";
      editBtn.className = "action-btn action-edit";
      editBtn.textContent = editingId === entry.id ? "Editing…" : "Edit";
      editBtn.dataset.action = "edit";
      editBtn.dataset.id = entry.id;
      editBtn.setAttribute("aria-label", `Edit ${entry.type} entry for ${entry.category}`);

      const deleteBtn = document.createElement("button");
      deleteBtn.type = "button";
      deleteBtn.className = "action-btn action-delete";
      deleteBtn.textContent = "Delete";
      deleteBtn.dataset.action = "delete";
      deleteBtn.dataset.id = entry.id;
      deleteBtn.setAttribute("aria-label", `Delete ${entry.type} entry for ${entry.category}`);

      actions.append(editBtn, deleteBtn);
      li.append(chip, main, amount, actions);
      fragment.appendChild(li);
    });

    dom.entriesList.appendChild(fragment);
  }

  function renderAll() {
    const totals = computeTotals(entries);
    populateCategoryFilterDropdown();
    renderSummary(totals);
    renderRatioChart(totals);
    renderCategoryChart(totals);
    renderEntries();
  }

  function commitAndRender() {
    saveEntries(entries);
    renderAll();
  }

  /* -------------------- Notifications -------------------- */

  function announce(message) {
    dom.srAnnouncer.textContent = "";
    window.setTimeout(() => {
      dom.srAnnouncer.textContent = message;
    }, 30);
  }

  function hideToast() {
    if (toastTimer) {
      clearTimeout(toastTimer);
      toastTimer = null;
    }
    dom.toast.hidden = true;
    dom.toastUndoBtn.hidden = true;
    undoState = null;
  }

  function showToast(message, allowUndo) {
    if (toastTimer) {
      clearTimeout(toastTimer);
    }
    dom.toastMessage.textContent = message;
    dom.toastUndoBtn.hidden = !allowUndo;
    dom.toast.hidden = false;
    announce(message);

    toastTimer = window.setTimeout(() => {
      hideToast();
    }, allowUndo ? 6000 : 3500);
  }

  /* -------------------- Event Handlers -------------------- */

  function handleFormSubmit(event) {
    event.preventDefault();
    const { isValid, data } = validateForm();
    if (!isValid) return;

    if (editingId) {
      entries = entries.map((entry) =>
        entry.id === editingId
          ? { ...entry, ...data }
          : entry
      );
      const updatedLabel = `${data.category} (${formatMoneyFromPaise(toPaise(data.amount))})`;
      resetFormToAddMode();
      commitAndRender();
      showToast(`Updated ${updatedLabel}.`, false);
    } else {
      const newEntry = {
        id: createId(),
        ...data,
        createdAt: Date.now()
      };
      entries = [...entries, newEntry];
      dom.clearConfirmBar.hidden = true;
      resetFormToAddMode();
      commitAndRender();
      showToast(`Added ${data.type} entry: ${data.category}.`, false);
    }
  }

  function handleEntriesListClick(event) {
    const button = event.target.closest("button[data-action]");
    if (!button) return;

    const { action, id } = button.dataset;
    if (action === "edit") {
      enterEditMode(id);
    } else if (action === "delete") {
      deleteEntry(id);
    }
  }

  function deleteEntry(id) {
    const index = entries.findIndex((entry) => entry.id === id);
    if (index === -1) return;

    const removed = entries[index];
    undoState = { entry: removed, index };
    entries = entries.filter((entry) => entry.id !== id);

    if (editingId === id) {
      resetFormToAddMode();
    }

    commitAndRender();
    showToast(`Deleted ${removed.category} (${formatMoneyFromPaise(toPaise(removed.amount))}).`, true);
  }

  function handleUndoDelete() {
    if (!undoState) return;
    const restored = undoState.entry;
    const copy = [...entries];
    copy.splice(Math.min(undoState.index, copy.length), 0, restored);
    entries = copy;
    undoState = null;
    hideToast();
    commitAndRender();
    showToast(`Restored ${restored.category}.`, false);
  }

  function handleLoadSampleEntries() {
    entries = createSampleEntries();
    activeTypeFilter = "all";
    activeCategoryFilter = "all";
    activeSearchQuery = "";
    dom.filterSearch.value = "";
    updateFilterPillUI();
    dom.clearConfirmBar.hidden = true;
    resetFormToAddMode();
    commitAndRender();
    showToast("Loaded 10 sample entries.", false);
  }

  function handleConfirmClearAll() {
    entries = [];
    dom.clearConfirmBar.hidden = true;
    resetFormToAddMode();
    commitAndRender();
    showToast("All entries cleared from this browser.", false);
  }

  function updateFilterPillUI() {
    dom.filterPills.forEach((pill) => {
      const active = pill.dataset.filter === activeTypeFilter;
      pill.classList.toggle("is-active", active);
      pill.setAttribute("aria-pressed", String(active));
    });
  }

  function resetFilters() {
    activeTypeFilter = "all";
    activeCategoryFilter = "all";
    activeSearchQuery = "";
    dom.filterSearch.value = "";
    dom.filterCategory.value = "all";
    updateFilterPillUI();
    renderEntries();
  }

  function bindEvents() {
    dom.typeRadios.forEach((radio) => {
      radio.addEventListener("change", () => {
        clearFieldError(null, dom.typeError);
        populateCategoryOptions(getSelectedType(), "");
        clearFieldError(dom.categorySelect, dom.categoryError);
      });
    });

    dom.categorySelect.addEventListener("change", () => clearFieldError(dom.categorySelect, dom.categoryError));
    dom.dateInput.addEventListener("input", () => clearFieldError(dom.dateInput, dom.dateError));
    dom.amountInput.addEventListener("input", () => clearFieldError(dom.amountInput, dom.amountError));

    dom.form.addEventListener("submit", handleFormSubmit);
    dom.cancelEditBtn.addEventListener("click", () => {
      resetFormToAddMode();
      renderEntries();
      announce("Edit cancelled.");
    });

    dom.entriesList.addEventListener("click", handleEntriesListClick);

    dom.loadSampleBtn.addEventListener("click", handleLoadSampleEntries);
    dom.clearAllBtn.addEventListener("click", () => {
      if (entries.length === 0) return;
      dom.clearConfirmBar.hidden = !dom.clearConfirmBar.hidden;
    });
    dom.confirmClearBtn.addEventListener("click", handleConfirmClearAll);
    dom.cancelClearBtn.addEventListener("click", () => {
      dom.clearConfirmBar.hidden = true;
    });

    dom.emptyActionBtn.addEventListener("click", () => {
      if (dom.emptyActionBtn.dataset.action === "reset-filters") {
        resetFilters();
      } else {
        handleLoadSampleEntries();
      }
    });

    dom.filterPills.forEach((pill) => {
      pill.addEventListener("click", () => {
        activeTypeFilter = pill.dataset.filter;
        updateFilterPillUI();
        renderEntries();
      });
    });

    dom.filterCategory.addEventListener("change", () => {
      activeCategoryFilter = dom.filterCategory.value;
      renderEntries();
    });

    dom.filterSearch.addEventListener("input", () => {
      activeSearchQuery = dom.filterSearch.value;
      renderEntries();
    });

    dom.toastUndoBtn.addEventListener("click", handleUndoDelete);
    dom.toastCloseBtn.addEventListener("click", hideToast);
  }

  /* -------------------- Initialization -------------------- */

  function init() {
    entries = loadEntries();
    resetFormToAddMode();
    bindEvents();
    renderAll();
  }

  init();
})();
