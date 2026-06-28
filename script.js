// ===== FinSight Smart Expense Tracker =====

const STORAGE_KEY = "expense_tracker_v2";
const BUDGET_KEY = "expense_tracker_budget_v2";

const $ = (q, root = document) => root.querySelector(q);
const $$ = (q, root = document) => [...root.querySelectorAll(q)];

const CATEGORY_COLORS = {
  Food: "#22c55e",
  Transport: "#06b6d4",
  Shopping: "#8b5cf6",
  Bills: "#ef4444",
  Health: "#14b8a6",
  Education: "#f97316",
  Entertainment: "#ec4899",
  Income: "#10b981",
  Other: "#94a3b8",
};

const money = (n) =>
  new Intl.NumberFormat(undefined, {
    style: "currency",
    currency: "SAR",
    maximumFractionDigits: 0,
  }).format(Number(n || 0));

function pad2(x) {
  return String(x).padStart(2, "0");
}

function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function currentMonthValue() {
  const d = new Date();
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
}

function monthFromISODate(iso) {
  return iso.slice(0, 7);
}

function monthLabel(monthValue) {
  if (!monthValue) return "This month";
  const [year, month] = monthValue.split("-").map(Number);
  return new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric" }).format(
    new Date(year, month - 1, 1)
  );
}

function loadTransactions() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveTransactions(list) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
}

function loadBudget() {
  return Number(localStorage.getItem(BUDGET_KEY) || 0);
}

function saveBudget(value) {
  localStorage.setItem(BUDGET_KEY, String(value || 0));
}

function uid() {
  return crypto?.randomUUID ? crypto.randomUUID() : Math.random().toString(16).slice(2) + Date.now().toString(16);
}

function escapeHtml(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function csvEscape(v) {
  const s = String(v ?? "");
  if (/[,"\n]/.test(s)) return `"${s.replaceAll('"', '""')}"`;
  return s;
}

// State
let transactions = loadTransactions();
let budget = loadBudget();

// Elements
const yearEl = $("#year");
const txForm = $("#txForm");
const amountEl = $("#amount");
const descEl = $("#desc");
const categoryEl = $("#category");
const dateEl = $("#date");
const budgetForm = $("#budgetForm");
const budgetInput = $("#budgetInput");

const monthFilterEl = $("#monthFilter");
const categoryFilterEl = $("#categoryFilter");
const typeFilterEl = $("#typeFilter");
const searchFilterEl = $("#searchFilter");

const tbodyEl = $("#txTbody");
const emptyHintEl = $("#emptyHint");

const incomeTotalEl = $("#incomeTotal");
const expenseTotalEl = $("#expenseTotal");
const netTotalEl = $("#netTotal");
const budgetUsedEl = $("#budgetUsed");
const budgetSubEl = $("#budgetSub");
const budgetProgressEl = $("#budgetProgress");
const budgetProgressLabelEl = $("#budgetProgressLabel");
const budgetStatusEl = $("#budgetStatus");

const healthRingEl = $("#healthRing");
const healthScoreEl = $("#healthScore");
const healthTextEl = $("#healthText");

const categoryBarsEl = $("#categoryBars");
const topCategoryEl = $("#topCategory");
const donutChartEl = $("#donutChart");
const trendChartEl = $("#trendChart");
const smartInsightsEl = $("#smartInsights");
const selectedMonthLabelEl = $("#selectedMonthLabel");

const clearBtn = $("#clearBtn");
const exportBtn = $("#exportBtn");
const sampleBtn = $("#sampleBtn");
const clearFormBtn = $("#clearFormBtn");
const themeBtn = $("#themeBtn");

// Init
if (yearEl) yearEl.textContent = new Date().getFullYear();
if (dateEl) dateEl.value = todayISO();
if (monthFilterEl) monthFilterEl.value = currentMonthValue();
if (budgetInput && budget) budgetInput.value = budget;

function getSelectedType() {
  return document.querySelector('input[name="type"]:checked')?.value || "expense";
}

function getFilters() {
  return {
    month: monthFilterEl?.value || currentMonthValue(),
    category: categoryFilterEl?.value || "All",
    type: typeFilterEl?.value || "All",
    search: (searchFilterEl?.value || "").trim().toLowerCase(),
  };
}

function applyFilters(list, filters) {
  return list.filter((t) => {
    const mOk = !filters.month || filters.month === "All" ? true : monthFromISODate(t.date) === filters.month;
    const cOk = filters.category === "All" ? true : t.category === filters.category;
    const tOk = filters.type === "All" ? true : t.type === filters.type;
    const sOk =
      !filters.search ||
      t.desc.toLowerCase().includes(filters.search) ||
      t.category.toLowerCase().includes(filters.search) ||
      t.type.toLowerCase().includes(filters.search);

    return mOk && cOk && tOk && sOk;
  });
}

function getMonthList(monthValue = currentMonthValue()) {
  return transactions.filter((t) => monthFromISODate(t.date) === monthValue);
}

function computeTotals(list) {
  return list.reduce(
    (acc, t) => {
      if (t.type === "income") acc.income += t.amount;
      else acc.expense += t.amount;
      acc.net = acc.income - acc.expense;
      return acc;
    },
    { income: 0, expense: 0, net: 0 }
  );
}

function getCategoryTotals(list) {
  const expenseList = list.filter((t) => t.type === "expense");
  const totals = {};
  for (const t of expenseList) {
    totals[t.category] = (totals[t.category] || 0) + t.amount;
  }
  return Object.entries(totals)
    .map(([category, amount]) => ({ category, amount }))
    .sort((a, b) => b.amount - a.amount);
}

function calculateHealthScore(totals) {
  if (!transactions.length) return 0;

  const savingsRate = totals.income > 0 ? Math.max(0, totals.net / totals.income) : 0;
  const budgetPressure = budget > 0 ? Math.min(totals.expense / budget, 1.4) : 0.65;
  const hasIncome = totals.income > 0 ? 1 : 0.4;

  let score = 55;
  score += savingsRate * 35;
  score += hasIncome * 10;
  score -= Math.max(0, budgetPressure - 0.75) * 55;
  score -= totals.net < 0 ? 20 : 0;

  return Math.round(Math.max(0, Math.min(100, score)));
}

function renderTotals() {
  const monthValue = monthFilterEl?.value || currentMonthValue();
  const monthList = getMonthList(monthValue);
  const totals = computeTotals(monthList);
  const budgetPercent = budget > 0 ? Math.round((totals.expense / budget) * 100) : 0;

  incomeTotalEl.textContent = money(totals.income);
  expenseTotalEl.textContent = money(totals.expense);
  netTotalEl.textContent = money(totals.net);
  netTotalEl.classList.toggle("negative", totals.net < 0);
  netTotalEl.classList.toggle("positive", totals.net >= 0 && totals.income > 0);

  budgetUsedEl.textContent = budget > 0 ? `${budgetPercent}%` : "—";
  budgetSubEl.textContent = budget > 0 ? `${money(totals.expense)} of ${money(budget)}` : "Set a monthly budget";
  budgetProgressEl.style.width = `${Math.min(budgetPercent, 100)}%`;
  budgetProgressEl.classList.toggle("danger", budgetPercent >= 90);
  budgetProgressLabelEl.textContent = budget > 0 ? `${budgetPercent}%` : "0%";
  budgetStatusEl.textContent = budget > 0 ? money(budget) : "Not set";

  const score = calculateHealthScore(totals);
  healthScoreEl.textContent = score;
  healthRingEl.style.setProperty("--score", `${score}%`);
  healthTextEl.textContent = getHealthMessage(score, totals, budgetPercent);
  selectedMonthLabelEl.textContent = monthLabel(monthValue);
}

function getHealthMessage(score, totals, budgetPercent) {
  if (!transactions.length) return "Add transactions to unlock smart insights.";
  if (score >= 85) return "Excellent. Your income, spending, and budget balance look strong.";
  if (score >= 70) return "Good. You are doing well, but watch your top spending category.";
  if (score >= 50) return "Moderate. Your spending needs attention this month.";
  if (budgetPercent >= 100) return "Budget exceeded. Reduce non-essential expenses quickly.";
  if (totals.net < 0) return "Expenses are higher than income. Review spending immediately.";
  return "Low financial health. Set a budget and reduce repeated expenses.";
}

function rowHTML(t) {
  const badgeClass = t.type === "income" ? "badge income" : "badge expense";
  const typeLabel = t.type === "income" ? "Income" : "Expense";
  const sign = t.type === "income" ? "+" : "-";
  const icon = categoryIcon(t.category);

  return `
    <tr data-id="${t.id}">
      <td>${t.date}</td>
      <td>
        <div class="desc-cell">
          <span class="cat-icon">${icon}</span>
          <span>${escapeHtml(t.desc)}</span>
        </div>
      </td>
      <td>${escapeHtml(t.category)}</td>
      <td><span class="${badgeClass}">${typeLabel}</span></td>
      <td class="num ${t.type === "income" ? "positive" : "negative"}">${sign}${money(t.amount)}</td>
      <td class="actions">
        <button class="icon-btn" type="button" data-delete aria-label="Delete transaction">🗑</button>
      </td>
    </tr>
  `;
}

function categoryIcon(category) {
  return {
    Food: "🍽",
    Transport: "🚗",
    Shopping: "🛍",
    Bills: "🧾",
    Health: "⚕",
    Education: "🎓",
    Entertainment: "🎬",
    Income: "💰",
    Other: "•",
  }[category] || "•";
}

function renderTable() {
  const filters = getFilters();
  const sorted = [...transactions].sort((a, b) => (a.date < b.date ? 1 : -1));
  const filtered = applyFilters(sorted, filters);

  tbodyEl.innerHTML = filtered.map(rowHTML).join("");
  emptyHintEl.style.display = filtered.length ? "none" : "block";
}

function renderCategoryBars() {
  const monthValue = monthFilterEl?.value || currentMonthValue();
  const categoryTotals = getCategoryTotals(getMonthList(monthValue));
  const totalExpense = categoryTotals.reduce((sum, item) => sum + item.amount, 0);

  if (!categoryTotals.length) {
    categoryBarsEl.innerHTML = `<p class="muted small">No expense categories yet.</p>`;
    topCategoryEl.textContent = "—";
    donutChartEl.style.background = "conic-gradient(rgba(255,255,255,.10) 0 100%)";
    return;
  }

  topCategoryEl.textContent = categoryTotals[0].category;

  categoryBarsEl.innerHTML = categoryTotals
    .map((item) => {
      const percent = totalExpense ? Math.round((item.amount / totalExpense) * 100) : 0;
      const color = CATEGORY_COLORS[item.category] || CATEGORY_COLORS.Other;
      return `
        <div class="category-row">
          <div class="category-row-top">
            <span><i style="background:${color}"></i>${escapeHtml(item.category)}</span>
            <strong>${money(item.amount)} · ${percent}%</strong>
          </div>
          <div class="mini-track"><div class="mini-fill" style="width:${percent}%; background:${color}"></div></div>
        </div>
      `;
    })
    .join("");

  let start = 0;
  const gradientParts = categoryTotals.slice(0, 6).map((item) => {
    const percent = totalExpense ? (item.amount / totalExpense) * 100 : 0;
    const end = start + percent;
    const color = CATEGORY_COLORS[item.category] || CATEGORY_COLORS.Other;
    const part = `${color} ${start}% ${end}%`;
    start = end;
    return part;
  });
  donutChartEl.style.background = `conic-gradient(${gradientParts.join(", ")}, rgba(255,255,255,.10) ${start}% 100%)`;
}

function renderInsights() {
  const monthValue = monthFilterEl?.value || currentMonthValue();
  const monthList = getMonthList(monthValue);
  const totals = computeTotals(monthList);
  const categoryTotals = getCategoryTotals(monthList);
  const budgetPercent = budget > 0 ? Math.round((totals.expense / budget) * 100) : 0;

  if (!transactions.length) {
    smartInsightsEl.innerHTML = `<div class="insight empty">Add transactions to see smart insights.</div>`;
    return;
  }

  const insights = [];

  if (categoryTotals[0]) {
    const top = categoryTotals[0];
    const share = totals.expense ? Math.round((top.amount / totals.expense) * 100) : 0;
    insights.push({
      title: "Top spending category",
      text: `${top.category} is your largest expense at ${money(top.amount)} (${share}% of spending).`,
    });
  }

  if (budget > 0) {
    if (budgetPercent >= 100) {
      insights.push({ title: "Budget alert", text: `You exceeded your budget by ${money(totals.expense - budget)}.` });
    } else if (budgetPercent >= 80) {
      insights.push({ title: "Budget warning", text: `You used ${budgetPercent}% of your monthly budget.` });
    } else {
      insights.push({ title: "Budget status", text: `You still have ${money(budget - totals.expense)} before reaching your budget.` });
    }
  } else {
    insights.push({ title: "Budget tip", text: "Set a monthly budget to activate budget pressure scoring." });
  }

  if (totals.income > 0) {
    const savingsRate = Math.round((totals.net / totals.income) * 100);
    insights.push({
      title: "Savings rate",
      text: savingsRate >= 0 ? `You kept ${savingsRate}% of your income this month.` : `You spent more than your income this month.`,
    });
  } else {
    insights.push({ title: "Income missing", text: "Add income entries to calculate savings rate and net health." });
  }

  smartInsightsEl.innerHTML = insights
    .slice(0, 4)
    .map(
      (item) => `
      <div class="insight">
        <strong>${escapeHtml(item.title)}</strong>
        <span>${escapeHtml(item.text)}</span>
      </div>
    `
    )
    .join("");
}

function renderTrendChart() {
  const months = getLastMonths(6);
  const rows = months.map((month) => {
    const totals = computeTotals(getMonthList(month.value));
    return { ...month, ...totals };
  });

  const max = Math.max(1, ...rows.map((r) => Math.max(r.income, r.expense)));
  trendChartEl.innerHTML = rows
    .map((r) => {
      const incomeHeight = Math.round((r.income / max) * 100);
      const expenseHeight = Math.round((r.expense / max) * 100);
      return `
        <div class="trend-month">
          <div class="trend-bars">
            <span class="trend-bar income-bar" style="height:${incomeHeight}%"></span>
            <span class="trend-bar expense-bar" style="height:${expenseHeight}%"></span>
          </div>
          <strong>${r.label}</strong>
        </div>
      `;
    })
    .join("");
}

function getLastMonths(count) {
  const now = new Date();
  return Array.from({ length: count }, (_, index) => {
    const d = new Date(now.getFullYear(), now.getMonth() - (count - 1 - index), 1);
    return {
      value: `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`,
      label: new Intl.DateTimeFormat(undefined, { month: "short" }).format(d),
    };
  });
}

function renderAll() {
  renderTotals();
  renderTable();
  renderCategoryBars();
  renderInsights();
  renderTrendChart();
}

function addTransaction(tx) {
  transactions.push(tx);
  saveTransactions(transactions);
  renderAll();
}

function deleteTransaction(id) {
  transactions = transactions.filter((t) => t.id !== id);
  saveTransactions(transactions);
  renderAll();
}

function clearAll() {
  transactions = [];
  saveTransactions(transactions);
  renderAll();
}

function loadSampleData() {
  const now = new Date();
  const m = (offset, day) => {
    const d = new Date(now.getFullYear(), now.getMonth() + offset, day);
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  };

  transactions = [
    { id: uid(), type: "income", amount: 4500, desc: "Monthly allowance", category: "Income", date: m(0, 1), createdAt: Date.now() },
    { id: uid(), type: "expense", amount: 420, desc: "Groceries", category: "Food", date: m(0, 3), createdAt: Date.now() },
    { id: uid(), type: "expense", amount: 180, desc: "Coffee and snacks", category: "Food", date: m(0, 8), createdAt: Date.now() },
    { id: uid(), type: "expense", amount: 260, desc: "Uber rides", category: "Transport", date: m(0, 11), createdAt: Date.now() },
    { id: uid(), type: "expense", amount: 520, desc: "New shoes", category: "Shopping", date: m(0, 15), createdAt: Date.now() },
    { id: uid(), type: "expense", amount: 300, desc: "Mobile bill", category: "Bills", date: m(0, 18), createdAt: Date.now() },
    { id: uid(), type: "expense", amount: 220, desc: "Cinema night", category: "Entertainment", date: m(0, 22), createdAt: Date.now() },
    { id: uid(), type: "income", amount: 800, desc: "Freelance task", category: "Income", date: m(-1, 20), createdAt: Date.now() },
    { id: uid(), type: "expense", amount: 700, desc: "Course subscription", category: "Education", date: m(-1, 10), createdAt: Date.now() },
    { id: uid(), type: "expense", amount: 330, desc: "Health checkup", category: "Health", date: m(-2, 12), createdAt: Date.now() },
  ];
  budget = budget || 3000;
  saveBudget(budget);
  saveTransactions(transactions);
  if (budgetInput) budgetInput.value = budget;
  renderAll();
}

// Events
txForm?.addEventListener("submit", (e) => {
  e.preventDefault();

  const type = getSelectedType();
  const amount = Number(amountEl?.value || 0);
  const desc = (descEl?.value || "").trim();
  const category = type === "income" && categoryEl.value === "Other" ? "Income" : categoryEl?.value || "Other";
  const date = dateEl?.value || todayISO();

  if (!desc) return;
  if (!Number.isFinite(amount) || amount <= 0) return;

  addTransaction({
    id: uid(),
    type,
    amount: Math.round(amount * 100) / 100,
    desc,
    category,
    date,
    createdAt: Date.now(),
  });

  amountEl.value = "";
  descEl.value = "";
  amountEl.focus();
});

budgetForm?.addEventListener("submit", (e) => {
  e.preventDefault();
  budget = Math.max(0, Number(budgetInput?.value || 0));
  saveBudget(budget);
  renderAll();
});

clearFormBtn?.addEventListener("click", () => {
  txForm.reset();
  $("#typeExpense").checked = true;
  dateEl.value = todayISO();
});

tbodyEl?.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-delete]");
  if (!btn) return;
  const tr = e.target.closest("tr");
  const id = tr?.dataset?.id;
  if (!id) return;
  deleteTransaction(id);
});

[monthFilterEl, categoryFilterEl, typeFilterEl].forEach((el) => {
  el?.addEventListener("change", renderAll);
});

searchFilterEl?.addEventListener("input", renderTable);

clearBtn?.addEventListener("click", () => {
  if (!transactions.length) return;
  const ok = confirm("Clear all transactions? This cannot be undone.");
  if (ok) clearAll();
});

sampleBtn?.addEventListener("click", () => {
  const ok = !transactions.length || confirm("Replace current transactions with demo data?");
  if (ok) loadSampleData();
});

exportBtn?.addEventListener("click", () => {
  const headers = ["date", "type", "category", "amount", "description"];
  const rows = transactions
    .slice()
    .sort((a, b) => (a.date > b.date ? 1 : -1))
    .map((t) => [t.date, t.type, t.category, String(t.amount), t.desc]);

  const csv = [headers, ...rows].map((r) => r.map(csvEscape).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);

  const a = document.createElement("a");
  a.href = url;
  a.download = "finsight-transactions.csv";
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
});

themeBtn?.addEventListener("click", () => {
  const root = document.documentElement;
  root.dataset.theme = root.dataset.theme === "light" ? "dark" : "light";
  themeBtn.textContent = root.dataset.theme === "light" ? "☀" : "☾";
});

document.addEventListener("pointermove", (event) => {
  const glow = $(".cursor-glow");
  if (!glow) return;
  glow.style.left = `${event.clientX}px`;
  glow.style.top = `${event.clientY}px`;
});

function setupReveal() {
  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) entry.target.classList.add("in-view");
      });
    },
    { threshold: 0.12 }
  );

  $$(".reveal").forEach((el) => observer.observe(el));
}

function setupCanvas() {
  const canvas = $("#bgCanvas");
  const ctx = canvas.getContext("2d");
  let width, height, particles;

  function resize() {
    width = canvas.width = window.innerWidth * devicePixelRatio;
    height = canvas.height = window.innerHeight * devicePixelRatio;
    canvas.style.width = `${window.innerWidth}px`;
    canvas.style.height = `${window.innerHeight}px`;
    particles = Array.from({ length: Math.min(88, Math.floor(window.innerWidth / 16)) }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.32 * devicePixelRatio,
      vy: (Math.random() - 0.5) * 0.32 * devicePixelRatio,
      r: (Math.random() * 1.6 + 0.6) * devicePixelRatio,
    }));
  }

  function draw() {
    ctx.clearRect(0, 0, width, height);
    const isLight = document.documentElement.dataset.theme === "light";
    const dot = isLight ? "rgba(47,58,120,.30)" : "rgba(255,255,255,.32)";
    const line = isLight ? "rgba(47,58,120,.10)" : "rgba(6,182,212,.12)";

    particles.forEach((p) => {
      p.x += p.vx;
      p.y += p.vy;
      if (p.x < 0 || p.x > width) p.vx *= -1;
      if (p.y < 0 || p.y > height) p.vy *= -1;

      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = dot;
      ctx.fill();
    });

    for (let i = 0; i < particles.length; i++) {
      for (let j = i + 1; j < particles.length; j++) {
        const a = particles[i];
        const b = particles[j];
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const max = 135 * devicePixelRatio;
        if (dist < max) {
          ctx.globalAlpha = 1 - dist / max;
          ctx.strokeStyle = line;
          ctx.lineWidth = devicePixelRatio;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
          ctx.globalAlpha = 1;
        }
      }
    }

    requestAnimationFrame(draw);
  }

  resize();
  draw();
  window.addEventListener("resize", resize);
}

renderAll();
setupReveal();
setupCanvas();
