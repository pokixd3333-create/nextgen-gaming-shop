const HISTORY_KEY = "nexusgear_session_history_v1";
const MAX_HISTORY = 10;

let latestRecommendation = null;
let cart = [];

const queryInput = document.getElementById("query-input");
const budgetInput = document.getElementById("budget-input");
const submitBtn = document.getElementById("submit-btn");
const btnText = document.getElementById("btn-text");
const btnSpinner = document.getElementById("btn-spinner");
const charCounter = document.getElementById("char-counter");
const inputMeta = document.querySelector(".input-meta");
const errorBanner = document.getElementById("error-banner");
const resultCard = document.getElementById("result-card");

function formatUSD(amount) {
  return `$${Number(amount).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function setLoading(isLoading) {
  submitBtn.disabled = isLoading || queryInput.value.trim().length === 0;
  btnText.textContent = isLoading ? "Analyzing catalog..." : "Generate Recommendation";
  btnSpinner.classList.toggle("hidden", !isLoading);
}

function showError(message) {
  errorBanner.textContent = message;
  errorBanner.classList.remove("hidden");
}

function clearError() {
  errorBanner.textContent = "";
  errorBanner.classList.add("hidden");
}

function updateCharCounter() {
  const len = queryInput.value.length;
  const trimmedLen = queryInput.value.trim().length;
  charCounter.textContent = `${len.toLocaleString()} / 10,000`;

  inputMeta.classList.remove("warn", "danger");
  if (len > 10000) {
    inputMeta.classList.add("danger");
  } else if (len > 4000) {
    inputMeta.classList.add("warn");
  }

  submitBtn.disabled = trimmedLen === 0;
}

function renderRecommendation(data) {
  latestRecommendation = data;
  resultCard.classList.remove("hidden");

  document.getElementById("res-intent").textContent = data.intent;
  document.getElementById("res-confidence").textContent =
    `${Math.round(data.confidence * 100)}% confidence`;
  document.getElementById("res-title").textContent = data.bundle_title;
  document.getElementById("res-total").textContent = formatUSD(data.total_price_usd);
  document.getElementById("res-summary").textContent = data.summary;
  document.getElementById("res-reply").textContent = data.reply_message;

  const specialistBadge = document.getElementById("res-specialist-badge");
  specialistBadge.classList.toggle("hidden", !data.needs_specialist);

  const budgetBadge = document.getElementById("res-budget-badge");
  if (data.within_budget === null) {
    budgetBadge.classList.add("hidden");
  } else {
    budgetBadge.classList.remove("hidden", "badge-ok", "badge-warning");
    if (data.within_budget) {
      budgetBadge.textContent = "Within budget";
      budgetBadge.classList.add("badge-ok");
    } else {
      budgetBadge.textContent = "Exceeds budget";
      budgetBadge.classList.add("badge-warning");
    }
  }

  const warningsBox = document.getElementById("res-warnings");
  if (data.warnings && data.warnings.length > 0) {
    warningsBox.textContent = data.warnings.join(" ");
    warningsBox.classList.remove("hidden");
  } else {
    warningsBox.classList.add("hidden");
  }

  const itemsList = document.getElementById("res-items-list");
  itemsList.innerHTML = "";
  if (!data.items || data.items.length === 0) {
    itemsList.innerHTML =
      '<p class="empty-state">No specific items were added for this query.</p>';
    document.getElementById("add-bundle-cart-btn").disabled = true;
  } else {
    document.getElementById("add-bundle-cart-btn").disabled = false;
    data.items.forEach((item) => {
      const row = document.createElement("div");
      row.className = "line-item";
      row.innerHTML = `
        <div class="line-item-info">
          <h4>${item.name} <span class="sku-tag">[${item.sku}]</span></h4>
          <p class="line-item-reason">${item.reason}</p>
        </div>
        <div class="line-item-price">
          <strong>${formatUSD(item.subtotal_usd)}</strong><br/>
          <span class="sku-tag">${item.quantity} × ${formatUSD(item.unit_price_usd)}</span>
        </div>
      `;
      itemsList.appendChild(row);
    });
  }
}
function getHistory() {
  try {
    return JSON.parse(sessionStorage.getItem(HISTORY_KEY) || "[]");
  } catch {
    return [];
  }
}

function saveToHistory(query, response) {
  const history = getHistory();
  history.unshift({
    timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    query,
    response,
  });
  sessionStorage.setItem(HISTORY_KEY, JSON.stringify(history.slice(0, MAX_HISTORY)));
  renderHistory();
}

function renderHistory() {
  const container = document.getElementById("history-list");
  const history = getHistory();
  if (history.length === 0) {
    container.innerHTML = '<p class="empty-state">No queries in this session yet.</p>';
    return;
  }

  container.innerHTML = "";
  history.forEach((entry) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "history-item";
    btn.innerHTML = `
      <div class="history-item-top">
        <span>${entry.response.bundle_title}</span>
        <span>${formatUSD(entry.response.total_price_usd)} · ${entry.timestamp}</span>
      </div>
      <div class="history-item-query">${entry.query}</div>
    `;
    btn.addEventListener("click", () => {
      queryInput.value = entry.query;
      updateCharCounter();
      renderRecommendation(entry.response);
    });
    container.appendChild(btn);
  });
}

function addItemToCart(item) {
  const existing = cart.find((c) => c.sku === item.sku);
  if (existing) {
    existing.quantity += item.quantity || 1;
  } else {
    cart.push({
      sku: item.sku,
      name: item.name,
      unit_price_usd: item.unit_price_usd || item.price_usd,
      quantity: item.quantity || 1,
    });
  }
  renderCart();
}

function renderCart() {
  const container = document.getElementById("cart-items");
  const countEl = document.getElementById("cart-count");
  const totalEl = document.getElementById("cart-total");
  const checkoutBtn = document.getElementById("checkout-btn");

  const totalUnits = cart.reduce((acc, item) => acc + item.quantity, 0);
  const totalPrice = cart.reduce(
    (acc, item) => acc + item.unit_price_usd * item.quantity,
    0
  );

  countEl.textContent = String(totalUnits);
  totalEl.textContent = `${formatUSD(totalPrice)} USD`;
  checkoutBtn.disabled = cart.length === 0;

  if (cart.length === 0) {
    container.innerHTML = '<p class="empty-state">Your cart is empty.</p>';
    return;
  }

  container.innerHTML = "";
  cart.forEach((item, idx) => {
    const row = document.createElement("div");
    row.className = "cart-row";
    row.innerHTML = `
      <div>
        <strong>${item.name}</strong><br/>
        <span class="sku-tag">${item.quantity} × ${formatUSD(item.unit_price_usd)}</span>
      </div>
      <button type="button" class="btn btn-small btn-ghost" data-remove="${idx}">✕</button>
    `;
    row.querySelector("button").addEventListener("click", () => {
      cart.splice(idx, 1);
      renderCart();
    });
    container.appendChild(row);
  });
}

async function initStore() {
  renderHistory();
  renderCart();
  updateCharCounter();

  try {
    const [healthRes, catRes] = await Promise.all([
      fetch("/api/v1/health"),
      fetch("/api/v1/catalog"),
    ]);

    if (healthRes.ok) {
      const health = await healthRes.json();
      const pill = document.getElementById("health-pill");
      pill.textContent = `Online · ${health.model}`;
      pill.classList.add("online");
    }

    if (catRes.ok) {
      const items = await catRes.json();
      document.getElementById("catalog-count").textContent = String(items.length);
      const grid = document.getElementById("catalog-grid");
      grid.innerHTML = "";
      items.forEach((item) => {
        const card = document.createElement("div");
        card.className = "catalog-card";
        card.innerHTML = `
          <div>
            <span class="sku-tag">${item.sku} · ${item.category}</span>
            <h4>${item.name}</h4>
          </div>
          <div class="catalog-meta">
            <strong>${formatUSD(item.price_usd)}</strong>
            <span>Stock: ${item.stock}</span>
          </div>
          <button type="button" class="btn btn-small btn-neon-cyan">Add</button>
        `;
        card.querySelector("button").addEventListener("click", () => {
          addItemToCart({ ...item, quantity: 1 });
        });
        grid.appendChild(card);
      });
    }
  } catch {
    document.getElementById("health-pill").textContent = "API offline";
  }
}

document.querySelectorAll(".preset-chip").forEach((chip) => {
  chip.addEventListener("click", () => {
    queryInput.value = chip.dataset.query || "";
    budgetInput.value = chip.dataset.budget || "";
    clearError();
    updateCharCounter();
  });
});

queryInput.addEventListener("input", updateCharCounter);

document.getElementById("assist-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  clearError();

  const query = queryInput.value.trim();
  if (!query) return;

  const rawBudget = budgetInput.value.trim();
  const payload = {
    query,
    budget_usd: rawBudget ? Number(rawBudget) : null,
  };

  setLoading(true);
  try {
    const res = await fetch("/api/v1/assist", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    const data = await res.json();
    if (!res.ok) {
      const detail =
        typeof data.detail === "string"
          ? data.detail
          : "The query exceeds the allowed limits (check character length or budget).";
      showError(detail);
      return;
    }

    renderRecommendation(data);
    saveToHistory(query, data);
  } catch {
    showError("Could not connect to the NexusGear AI server.");
  } finally {
    setLoading(false);
  }
});

document.getElementById("copy-reply-btn").addEventListener("click", async () => {
  if (!latestRecommendation) return;
  await navigator.clipboard.writeText(latestRecommendation.reply_message);
  const btn = document.getElementById("copy-reply-btn");
  btn.textContent = "Copied!";
  setTimeout(() => {
    btn.textContent = "Copy response";
  }, 1500);
});

document.getElementById("add-bundle-cart-btn").addEventListener("click", () => {
  if (!latestRecommendation || !latestRecommendation.items) return;
  latestRecommendation.items.forEach((item) => addItemToCart(item));
});

document.getElementById("clear-cart-btn").addEventListener("click", () => {
  cart = [];
  document.getElementById("checkout-msg").classList.add("hidden");
  renderCart();
});

document.getElementById("checkout-btn").addEventListener("click", () => {
  const msg = document.getElementById("checkout-msg");
  msg.textContent = "Simulated order confirmed! Inventory reserved.";
  msg.classList.remove("hidden");
  cart = [];
  renderCart();
});

document.getElementById("clear-history-btn").addEventListener("click", () => {
  sessionStorage.removeItem(HISTORY_KEY);
  renderHistory();
});

const modal = document.getElementById("catalog-modal");
document.getElementById("toggle-catalog-btn").addEventListener("click", () => {
  modal.classList.remove("hidden");
});
document.getElementById("close-catalog-btn").addEventListener("click", () => {
  modal.classList.add("hidden");
});
modal.addEventListener("click", (e) => {
  if (e.target === modal) modal.classList.add("hidden");
});

initStore();
