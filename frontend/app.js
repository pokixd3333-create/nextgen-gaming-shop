const HISTORY_KEY = "nexusgear_session_history_v2";
const MAX_HISTORY = 10;

let catalogProducts = [];
let activeCategory = "all";
let searchTerm = "";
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

function buildFallbackSvg(label) {
  const safeLabel = encodeURIComponent(label.slice(0, 22));
  return `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="400" height="240" viewBox="0 0 400 240"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="%23190736"/><stop offset="100%" stop-color="%23ff2a85"/></linearGradient></defs><rect width="400" height="240" fill="url(%23g)"/><text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" fill="%2300f0ff" font-family="sans-serif" font-size="18" font-weight="bold">${safeLabel}</text></svg>`;
}

/* =========================================
   TAB NAVIGATION
   ========================================= */
function switchTab(tabName) {
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    const isActive = btn.dataset.tab === tabName;
    btn.classList.toggle("active", isActive);
    btn.setAttribute("aria-selected", String(isActive));
  });

  document.querySelectorAll(".tab-panel").forEach((panel) => {
    panel.classList.toggle("hidden", panel.id !== `tab-${tabName}`);
  });
}

document.querySelectorAll(".tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => switchTab(btn.dataset.tab));
});

document.getElementById("cta-open-agent").addEventListener("click", () => {
  switchTab("agent");
  queryInput.focus();
});

/* =========================================
   STORE CATALOG WITH PHOTOS AND FILTERS
   ========================================= */
function renderStoreGrid() {
  const grid = document.getElementById("store-grid");
  const filtered = catalogProducts.filter((item) => {
    const matchesCat =
      activeCategory === "all" || item.category === activeCategory;
    const haystack =
      `${item.name} ${item.sku} ${item.specs.join(" ")} ${item.tags.join(" ")}`.toLowerCase();
    const matchesSearch = haystack.includes(searchTerm.toLowerCase());
    return matchesCat && matchesSearch;
  });

  if (filtered.length === 0) {
    grid.innerHTML =
      '<p class="empty-state">No products match that filter. Try another category or ask the Assistant.</p>';
    return;
  }

  grid.innerHTML = "";
  filtered.forEach((item) => {
    const card = document.createElement("article");
    card.className = "product-card";
    const imgSrc = item.image_url || buildFallbackSvg(item.name);

    card.innerHTML = `
      <div class="product-img-wrap">
        <img onerror="this.onerror=null;this.src='data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='600' height='360' viewBox='0 0 600 360'><rect width='100%' height='100%' fill='%230e0624'/><text x='50%' y='50%' fill='%2300f0ff' font-family='sans-serif' font-size='20' text-anchor='middle' dominant-baseline='middle'>NEXUSGEAR HARDWARE</text></svg>';" src="${imgSrc}" alt="${item.name}" loading="lazy" />
        <span class="product-cat-badge">${item.category}</span>
      </div>
      <div class="product-body">
        <span class="product-sku">${item.sku}</span>
        <h3 class="product-title">${item.name}</h3>
        <div class="spec-tags">
          ${item.specs.slice(0, 3).map((s) => `<span class="spec-tag">${s}</span>`).join("")}
        </div>
        <div class="product-footer">
          <div>
            <span class="product-price">${formatUSD(item.price_usd)}</span>
            <span class="product-stock">${item.stock} in stock</span>
          </div>
          <button type="button" class="btn btn-small btn-neon-cyan add-btn">
            + Cart
          </button>
        </div>
      </div>
    `;

    const imgEl = card.querySelector("img");
    imgEl.addEventListener("error", () => {
      imgEl.src = buildFallbackSvg(item.name);
    });

    const addBtn = card.querySelector(".add-btn");
    addBtn.addEventListener("click", () => {
      addItemToCart({ ...item, quantity: 1 });
      addBtn.textContent = "✓ Added";
      setTimeout(() => {
        addBtn.textContent = "+ Cart";
      }, 1100);
    });

    grid.appendChild(card);
  });
}

document.querySelectorAll(".filter-chip").forEach((chip) => {
  chip.addEventListener("click", () => {
    document
      .querySelectorAll(".filter-chip")
      .forEach((c) => c.classList.remove("active"));
    chip.classList.add("active");
    activeCategory = chip.dataset.category;
    renderStoreGrid();
  });
});

document.getElementById("store-search").addEventListener("input", (e) => {
  searchTerm = e.target.value.trim();
  renderStoreGrid();
});
/* =========================================
   AI ASSISTANT SECTION
   ========================================= */
function setLoading(isLoading) {
  submitBtn.disabled = isLoading || queryInput.value.trim().length === 0;
  btnText.textContent = isLoading
    ? "Analyzing setup..."
    : "Ask Assistant";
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

let activeChatId = null;
let chatTurns = [];

const followupForm = document.getElementById("followup-form");
const followupInput = document.getElementById("followup-input");
const followupSubmitBtn = document.getElementById("followup-submit-btn");
const followupBtnText = document.getElementById("followup-btn-text");
const followupBtnSpinner = document.getElementById("followup-btn-spinner");
const followupErrorBanner = document.getElementById("followup-error-banner");

function esc(val) {
  if (typeof window.nxEscapeHtml === "function") {
    return window.nxEscapeHtml(val);
  }
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function nowTimeLabel() {
  return new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function showFollowupError(message) {
  if (!followupErrorBanner) {
    showError(message);
    return;
  }
  followupErrorBanner.textContent = message;
  followupErrorBanner.classList.remove("hidden");
}

function clearFollowupError() {
  if (!followupErrorBanner) return;
  followupErrorBanner.textContent = "";
  followupErrorBanner.classList.add("hidden");
}

function setFollowupLoading(isLoading) {
  if (!followupSubmitBtn) return;
  followupSubmitBtn.disabled = isLoading || followupInput.value.trim().length === 0;
  followupInput.disabled = isLoading;
  if (followupBtnText) followupBtnText.textContent = isLoading ? "Sending..." : "Send";
  if (followupBtnSpinner) followupBtnSpinner.classList.toggle("hidden", !isLoading);
}

function updateFollowupButtonState() {
  if (!followupSubmitBtn || !followupInput) return;
  followupSubmitBtn.disabled = followupInput.value.trim().length === 0;
}

function autoResizeFollowupInput() {
  if (!followupInput) return;
  followupInput.style.height = "auto";
  followupInput.style.height = `${Math.min(followupInput.scrollHeight, 130)}px`;
}

function scrollChatThreadToBottom(smooth = true) {
  const thread = document.getElementById("chat-thread");
  if (!thread) return;
  thread.scrollTo({
    top: thread.scrollHeight,
    behavior: smooth ? "smooth" : "auto",
  });
}

function openChatWorkspace() {
  const welcomeStage = document.getElementById("agent-welcome-stage");
  const workspace = document.getElementById("chat-workspace");
  if (welcomeStage) welcomeStage.classList.add("hidden");
  if (workspace) workspace.classList.remove("hidden");
}

function buildConversationHistoryPayload() {
  const turns = [];
  chatTurns.forEach((turn) => {
    if (turn.role === "user" && turn.query) {
      turns.push({ role: "user", content: turn.query.slice(0, 4000) });
    } else if (turn.role === "assistant" && turn.response) {
      const itemsSummary = (turn.response.items || [])
        .map((it) => `${it.name} (${it.sku}, $${it.unit_price_usd})`)
        .join("; ");
      const summaryText = `${turn.response.reply_message} [Recommended: ${turn.response.bundle_title} - Total $${turn.response.total_price_usd}${itemsSummary ? " | Items: " + itemsSummary : ""}]`;
      turns.push({ role: "assistant", content: summaryText.slice(0, 4000) });
    }
  });
  return turns.slice(-10);
}

function createAssistantBundleCard(data) {
  const wrapper = document.createElement("div");
  wrapper.className = "chat-msg chat-msg-assistant";

  let budgetBadgeHtml = "";
  if (data.within_budget !== null && data.within_budget !== undefined) {
    budgetBadgeHtml = data.within_budget
      ? '<span class="badge badge-ok">Within budget</span>'
      : '<span class="badge badge-warning">Exceeds budget</span>';
  }

  const specialistBadgeHtml = data.needs_specialist
    ? '<span class="badge badge-warning">Human specialist required</span>'
    : "";

  const warningsHtml =
    data.warnings && data.warnings.length > 0
      ? `<div class="alert alert-warning">${esc(data.warnings.join(" "))}</div>`
      : "";

  const hasItems = Array.isArray(data.items) && data.items.length > 0;

  wrapper.innerHTML = `
    <div class="chat-msg-meta">
      <span class="chat-sender-ai">? NexusGear AI</span>
      <span>${nowTimeLabel()}</span>
    </div>
    <div class="card glass-card chat-bundle-card">
      <div class="result-top">
        <div>
          <div class="badges-row">
            <span class="badge badge-intent">${esc(data.intent)}</span>
            <span class="badge badge-confidence">${Math.round((data.confidence || 0) * 100)}% match</span>
            ${budgetBadgeHtml}
            ${specialistBadgeHtml}
          </div>
          <h3 class="bundle-title">${esc(data.bundle_title)}</h3>
        </div>
        <div class="total-box">
          <span class="total-label">BUNDLE TOTAL</span>
          <span class="total-amount">${formatUSD(data.total_price_usd)}</span>
        </div>
      </div>

      <div class="concierge-box assistant-callout">
        <div class="concierge-header">
          <span class="concierge-label">Assistant Recommendation</span>
          <button type="button" class="btn btn-small btn-ghost chat-copy-btn">Copy note</button>
        </div>
        <p class="reply-text">${esc(data.reply_message)}</p>
      </div>

      <p class="res-summary">${esc(data.summary)}</p>
      ${warningsHtml}
      <div class="items-list chat-items-list"></div>

      <div class="result-actions">
        <button type="button" class="btn btn-primary chat-add-bundle-btn" ${hasItems ? "" : "disabled"}>
          Add Full Bundle to Cart ?
        </button>
      </div>
    </div>
  `;

  const itemsList = wrapper.querySelector(".chat-items-list");
  if (!hasItems) {
    itemsList.innerHTML =
      '<p class="empty-state">No specific items were selected for this message.</p>';
  } else {
    data.items.forEach((item) => {
      const row = document.createElement("div");
      row.className = "line-item";
      const thumbSrc = item.image_url || buildFallbackSvg(item.name);

      row.innerHTML = `
        <img src="${esc(thumbSrc)}" alt="${esc(item.name)}" class="line-item-thumb" />
        <div class="line-item-info">
          <h4>${esc(item.name)}</h4>
          <span class="product-sku">${esc(item.sku)}</span>
          <p class="line-item-reason">${esc(item.reason)}</p>
        </div>
        <div class="line-item-price">
          <strong>${formatUSD(item.subtotal_usd)}</strong><br/>
          <span class="product-sku">${item.quantity} &middot; ${formatUSD(item.unit_price_usd)}</span>
        </div>
      `;
      row.querySelector("img").addEventListener("error", (e) => {
        e.target.src = buildFallbackSvg(item.name);
      });
      itemsList.appendChild(row);
    });
  }

  wrapper.querySelector(".chat-copy-btn").addEventListener("click", async (e) => {
    await navigator.clipboard.writeText(data.reply_message || "");
    const btn = e.currentTarget;
    btn.textContent = "Copied!";
    setTimeout(() => {
      btn.textContent = "Copy note";
    }, 1500);
  });

  wrapper.querySelector(".chat-add-bundle-btn").addEventListener("click", () => {
    if (!data.items) return;
    data.items.forEach((item) => addItemToCart(item));
    switchTab("cart");
  });

  return wrapper;
}

function appendUserMessageBubble(query, budgetUsd, timestamp = nowTimeLabel()) {
  openChatWorkspace();
  const thread = document.getElementById("chat-thread");

  const bubble = document.createElement("div");
  bubble.className = "chat-msg chat-msg-user";
  const budgetTag =
    budgetUsd !== null && budgetUsd !== undefined && budgetUsd !== ""
      ? `<span class="chat-budget-pill">Budget: ${formatUSD(Number(budgetUsd))}</span>`
      : "";

  bubble.innerHTML = `
    <div class="chat-msg-meta">
      <span>You</span>
      <span>${esc(timestamp)}</span>
    </div>
    <div class="chat-user-bubble">
      <p>${esc(query)}</p>
      ${budgetTag}
    </div>
  `;
  thread.appendChild(bubble);
  scrollChatThreadToBottom(true);
}

function appendTypingIndicator() {
  const thread = document.getElementById("chat-thread");
  removeTypingIndicator();
  const typing = document.createElement("div");
  typing.id = "chat-typing-indicator";
  typing.className = "chat-msg chat-msg-assistant";
  typing.innerHTML = `
    <div class="chat-typing-bubble">
      <span class="chat-typing-dot"></span>
      <span class="chat-typing-dot"></span>
      <span class="chat-typing-dot"></span>
      <span>Checking live stock &amp; assembling options...</span>
    </div>
  `;
  thread.appendChild(typing);
  scrollChatThreadToBottom(true);
}

function removeTypingIndicator() {
  const existing = document.getElementById("chat-typing-indicator");
  if (existing) existing.remove();
}

function renderRecommendation(data) {
  latestRecommendation = data;
  openChatWorkspace();
  const thread = document.getElementById("chat-thread");
  removeTypingIndicator();

  const cardEl = createAssistantBundleCard(data);
  thread.appendChild(cardEl);
  scrollChatThreadToBottom(true);
}

function resetChatSession() {
  activeChatId = null;
  chatTurns = [];
  latestRecommendation = null;
  removeTypingIndicator();

  const thread = document.getElementById("chat-thread");
  if (thread) thread.innerHTML = "";

  const workspace = document.getElementById("chat-workspace");
  if (workspace) workspace.classList.add("hidden");

  const welcomeStage = document.getElementById("agent-welcome-stage");
  if (welcomeStage) welcomeStage.classList.remove("hidden");

  queryInput.value = "";
  budgetInput.value = "";
  if (followupInput) {
    followupInput.value = "";
    autoResizeFollowupInput();
  }
  clearError();
  clearFollowupError();
  updateCharCounter();
  updateFollowupButtonState();
}

function getHistory() {
  try {
    return JSON.parse(sessionStorage.getItem(HISTORY_KEY) || "[]");
  } catch {
    return [];
  }
}

function saveSessionToHistory() {
  if (chatTurns.length === 0) return;
  const sessions = getHistory();
  if (!activeChatId) {
    activeChatId = `chat_${Date.now()}`;
  }
  const firstUser = chatTurns.find((t) => t.role === "user");
  const lastAssistant = [...chatTurns].reverse().find((t) => t.role === "assistant");
  const sessionRecord = {
    id: activeChatId,
    timestamp: nowTimeLabel(),
    title: lastAssistant?.response?.bundle_title || "Active Chat",
    total_price_usd: lastAssistant?.response?.total_price_usd || 0,
    first_query: firstUser?.query || "",
    turns: chatTurns,
  };

  const filtered = sessions.filter((s) => s.id !== activeChatId);
  filtered.unshift(sessionRecord);
  sessionStorage.setItem(HISTORY_KEY, JSON.stringify(filtered.slice(0, MAX_HISTORY)));
  renderHistory();
}

function restoreChatSession(sessionEntry) {
  const thread = document.getElementById("chat-thread");
  thread.innerHTML = "";
  clearError();
  clearFollowupError();

  if (!Array.isArray(sessionEntry.turns) && sessionEntry.query && sessionEntry.response) {
    activeChatId = `legacy_${Date.now()}`;
    chatTurns = [
      { role: "user", query: sessionEntry.query, budget_usd: null, timestamp: sessionEntry.timestamp },
      { role: "assistant", response: sessionEntry.response, timestamp: sessionEntry.timestamp },
    ];
  } else {
    activeChatId = sessionEntry.id || `chat_${Date.now()}`;
    chatTurns = sessionEntry.turns || [];
  }

  if (chatTurns.length === 0) {
    resetChatSession();
    return;
  }

  openChatWorkspace();
  let lastBudget = "";

  chatTurns.forEach((turn) => {
    if (turn.role === "user") {
      appendUserMessageBubble(turn.query, turn.budget_usd, turn.timestamp);
      if (turn.budget_usd !== null && turn.budget_usd !== undefined && turn.budget_usd !== "") {
        lastBudget = String(turn.budget_usd);
      }
    } else if (turn.role === "assistant" && turn.response) {
      latestRecommendation = turn.response;
      thread.appendChild(createAssistantBundleCard(turn.response));
    }
  });

  thread.scrollTop = thread.scrollHeight;
  thread.lastElementChild?.scrollIntoView({ behavior: "smooth", block: "end" });
  followupInput?.focus();
}

function renderHistory() {
  const container = document.getElementById("history-list");
  const history = getHistory();
  if (history.length === 0) {
    container.innerHTML =
      '<p class="empty-state">No queries in this session yet.</p>';
    return;
  }

  container.innerHTML = "";
  history.forEach((entry) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "history-item";
    const title = entry.title || entry.response?.bundle_title || "Assistant Chat";
    const price = entry.total_price_usd ?? entry.response?.total_price_usd ?? 0;
    const preview = entry.first_query || entry.query || "";
    const msgCount = Array.isArray(entry.turns)
      ? ` &middot; ${Math.ceil(entry.turns.length / 2)} msg`
      : "";

    btn.innerHTML = `
      <div class="history-item-top">
        <span>${esc(title)}</span>
        <span>${formatUSD(price)} &middot; ${esc(entry.timestamp || "")}${msgCount}</span>
      </div>
      <div class="history-item-query">${esc(preview)}</div>
    `;
    btn.addEventListener("click", () => {
      restoreChatSession(entry);
    });
    container.appendChild(btn);
  });
}

async function runAssistantTurn({ query, budgetVal, isFollowUp }) {
  if (!isFollowUp) {
    // Left-rail Agent launcher or Guided Build always starts a clean session
    activeChatId = null;
    chatTurns = [];
    latestRecommendation = null;
    const thread = document.getElementById("chat-thread");
    if (thread) thread.innerHTML = "";
    clearError();
    clearFollowupError();
  } else {
    clearFollowupError();
  }

  const historyPayload = isFollowUp ? buildConversationHistoryPayload() : [];
  const payload = {
    query,
    budget_usd: budgetVal,
    history: historyPayload,
  };

  const turnTime = nowTimeLabel();
  appendUserMessageBubble(query, budgetVal, turnTime);
  chatTurns.push({
    role: "user",
    query,
    budget_usd: budgetVal,
    timestamp: turnTime,
  });
  saveSessionToHistory();

  if (isFollowUp && followupInput) {
    followupInput.value = "";
    autoResizeFollowupInput();
    updateFollowupButtonState();
  } else {
    queryInput.value = "";
    updateCharCounter();
  }

  appendTypingIndicator();
  if (isFollowUp) {
    setFollowupLoading(true);
  } else {
    setLoading(true);
  }

  try {
    const res = await fetch("/api/v1/assist", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    const data = await res.json();
    removeTypingIndicator();

    if (!res.ok) {
      const detail =
        typeof data.detail === "string"
          ? data.detail
          : "The query exceeds the allowed limits (check character length or budget).";
      if (isFollowUp) {
        showFollowupError(detail);
      } else {
        showError(detail);
      }
      return;
    }

    renderRecommendation(data);
    chatTurns.push({
      role: "assistant",
      response: data,
      timestamp: nowTimeLabel(),
    });
    saveSessionToHistory();
  } catch {
    removeTypingIndicator();
    const netMsg = "Could not connect to the NexusGear server.";
    if (isFollowUp) {
      showFollowupError(netMsg);
    } else {
      showError(netMsg);
    }
  } finally {
    if (isFollowUp) {
      setFollowupLoading(false);
    } else {
      setLoading(false);
    }
    if (window.matchMedia("(pointer: fine)").matches) {
      followupInput?.focus({ preventScroll: true });
    }
  }
}

/* =========================================
   SHOPPING CART
   ========================================= */
function addItemToCart(item) {
  const existing = cart.find((c) => c.sku === item.sku);
  if (existing) {
    existing.quantity += item.quantity || 1;
  } else {
    cart.push({
      sku: item.sku,
      name: item.name,
      image_url: item.image_url || "",
      unit_price_usd: item.unit_price_usd || item.price_usd,
      quantity: item.quantity || 1,
    });
  }
  renderCart();
}

function renderCart() {
  const container = document.getElementById("cart-items");
  const navCountEl = document.getElementById("nav-cart-count");
  const summaryUnitsEl = document.getElementById("summary-units");
  const totalEl = document.getElementById("cart-total");
  const checkoutBtn = document.getElementById("checkout-btn");

  const totalUnits = cart.reduce((acc, item) => acc + item.quantity, 0);
  const totalPrice = cart.reduce(
    (acc, item) => acc + item.unit_price_usd * item.quantity,
    0
  );

  navCountEl.textContent = String(totalUnits);
  summaryUnitsEl.textContent = String(totalUnits);
  totalEl.textContent = `${formatUSD(totalPrice)} USD`;
  checkoutBtn.disabled = cart.length === 0;

  if (cart.length === 0) {
    container.innerHTML =
      '<p class="empty-state">Your cart is empty. Explore the store or ask the Assistant for a bundle.</p>';
    return;
  }

  container.innerHTML = "";
  cart.forEach((item, idx) => {
    const row = document.createElement("div");
    row.className = "cart-row-full";
    const thumbSrc = item.image_url || buildFallbackSvg(item.name);

    row.innerHTML = `
      <img src="${esc(thumbSrc)}" alt="${esc(item.name)}" class="line-item-thumb" />
      <div class="line-item-info">
        <h4>${esc(item.name)}</h4>
        <span class="product-sku">${esc(item.sku)} &middot; ${formatUSD(item.unit_price_usd)} ea</span>
      </div>
      <div class="qty-controls">
        <button type="button" class="btn btn-small btn-ghost dec-btn">-</button>
        <strong>${item.quantity}</strong>
        <button type="button" class="btn btn-small btn-ghost inc-btn">+</button>
        <button type="button" class="btn btn-small btn-ghost del-btn">&times;</button>
      </div>
    `;

    row.querySelector("img").addEventListener("error", (e) => {
      e.target.src = buildFallbackSvg(item.name);
    });
    row.querySelector(".dec-btn").addEventListener("click", () => {
      if (item.quantity > 1) {
        item.quantity -= 1;
      } else {
        cart.splice(idx, 1);
      }
      renderCart();
    });
    row.querySelector(".inc-btn").addEventListener("click", () => {
      item.quantity += 1;
      renderCart();
    });
    row.querySelector(".del-btn").addEventListener("click", () => {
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
  updateFollowupButtonState();

  try {
    const [healthRes, catRes] = await Promise.all([
      fetch("/api/v1/health"),
      fetch("/api/v1/catalog"),
    ]);

    if (healthRes.ok) {
      const pill = document.getElementById("health-pill");
      pill.textContent = "Store Online";
      pill.classList.add("online");
    }

    if (catRes.ok) {
      catalogProducts = await catRes.json();
      renderStoreGrid();
    }
  } catch {
    document.getElementById("health-pill").textContent = "Offline";
  }
}

document.querySelectorAll(".preset-chip").forEach((chip) => {
  chip.addEventListener("click", () => {
    queryInput.value = chip.dataset.query || "";
    budgetInput.value = chip.dataset.budget || "";
    clearError();
    updateCharCounter();
    queryInput.focus();
  });
});

queryInput.addEventListener("input", updateCharCounter);

// Initial Agent Launcher Form -> starts a fresh session
document.getElementById("assist-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const query = queryInput.value.trim();
  if (!query) return;
  const rawBudget = budgetInput.value.trim();
  const budgetVal = rawBudget ? Number(rawBudget) : null;
  await runAssistantTurn({ query, budgetVal, isFollowUp: false });
});

// Dedicated Follow-Up Chat Composer -> continues active conversation
if (followupInput) {
  followupInput.addEventListener("input", () => {
    updateFollowupButtonState();
    autoResizeFollowupInput();
  });

  followupInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (followupInput.value.trim().length > 0 && !followupSubmitBtn.disabled) {
        followupForm.requestSubmit();
      }
    }
  });
}

if (followupForm) {
  followupForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const query = followupInput.value.trim();
    if (!query) return;
    await runAssistantTurn({ query, budgetVal: null, isFollowUp: true });
  });
}

document.getElementById("clear-cart-btn").addEventListener("click", () => {
  cart = [];
  document.getElementById("checkout-msg").classList.add("hidden");
  renderCart();
});

document.getElementById("checkout-btn").addEventListener("click", () => {
  const msg = document.getElementById("checkout-msg");
  msg.textContent = "Order confirmed! Your gear is ready for shipment.";
  msg.classList.remove("hidden");
  cart = [];
  renderCart();
});

document.getElementById("clear-history-btn").addEventListener("click", () => {
  sessionStorage.removeItem(HISTORY_KEY);
  renderHistory();
});

document.querySelectorAll(".stage-starter-card").forEach((card) => {
  card.addEventListener("click", () => {
    const query = (card.dataset.query || "").trim();
    const rawBudget = (card.dataset.budget || "").trim();
    const budgetVal = rawBudget ? Number(rawBudget) : null;
    if (!query) return;
    runAssistantTurn({ query, budgetVal, isFollowUp: false });
  });
});

const newChatBtn = document.getElementById("new-chat-btn");
if (newChatBtn) {
  newChatBtn.addEventListener("click", () => {
    resetChatSession();
  });
}

initStore();

/* === PRODUCT_DETAIL_MODAL_JS_START === */
(() => {
  const FALLBACK_IMAGE =
    "data:image/svg+xml;utf8," +
    "<svg xmlns='http://www.w3.org/2000/svg' width='640' height='400' viewBox='0 0 640 400'>" +
    "<rect width='100%' height='100%' fill='%230e0624'/>" +
    "<text x='50%' y='50%' fill='%2300f0ff' font-family='sans-serif' font-size='22'" +
    "text-anchor='middle' dominant-baseline='middle'>NEXUSGEAR HARDWARE</text>" +
    "</svg>";

  let catalogCache = [];
  let catalogPromise = null;
  let activeProduct = null;
  let activeCardElement = null;

  async function ensureCatalogLoaded() {
    if (catalogCache.length > 0) return catalogCache;
    if (catalogPromise) return catalogPromise;

    catalogPromise = (async () => {
      try {
        const response = await fetch("/api/v1/catalog?in_stock_only=false");
        if (!response.ok) return [];
        const data = await response.json();
        catalogCache = Array.isArray(data) ? data : (data.items || []);
      } catch (_err) {
        catalogCache = [];
      } finally {
        catalogPromise = null;
      }
      return catalogCache;
    })();

    return catalogPromise;
  }

  function matchSingleProductInElement(el, products) {
    if (!el || !products.length) return null;
    const text = (el.textContent || "").toLowerCase();
    if (!text) return null;

    // 1. Direct SKU match inside this element
    const skuHits = products.filter((p) => text.includes(p.sku.toLowerCase()));
    if (skuHits.length === 1) return skuHits[0];
    if (skuHits.length > 1) return null;

    // 2. Product name match inside this element
    const nameHits = products.filter((p) => text.includes(p.name.trim().toLowerCase()));
    if (nameHits.length === 1) return nameHits[0];
    if (nameHits.length > 1) return null;

    // 3. Image alt/src match inside this element
    const imgs = el.querySelectorAll("img");
    if (imgs.length === 1) {
      const img = imgs[0];
      const alt = (img.alt || "").trim().toLowerCase();
      const src = (img.getAttribute("src") || "").trim();
      const imgHit = products.find(
        (p) =>
          (alt && alt === p.name.trim().toLowerCase()) ||
          (src && p.image_url && src === p.image_url)
      );
      if (imgHit) return imgHit;
    }

    return null;
  }

  function tagProductCards() {
    if (!catalogCache.length) return;

    const candidates = document.querySelectorAll(
      "main article, main li, main section div, #catalogGrid > *, #storeGrid > *, #productsGrid > *, [class*='grid'] > div, [class*='catalog'] > div, [class*='store'] > div"
    );

    candidates.forEach((el) => {
      if (el.closest("#productDetailModal")) return;
      if (el.querySelectorAll("img").length > 2) return;

      const matched = matchSingleProductInElement(el, catalogCache);
      if (!matched) return;

      const alreadyTaggedAncestor = el.parentElement?.closest("[data-nx-product-sku]");
      if (alreadyTaggedAncestor && alreadyTaggedAncestor.dataset.nxProductSku === matched.sku) {
        return;
      }

      el.querySelectorAll("[data-nx-product-sku]").forEach((child) => {
        delete child.dataset.nxProductSku;
      });

      el.dataset.nxProductSku = matched.sku;
      el.style.cursor = "pointer";
      if (!el.getAttribute("title")) {
        el.setAttribute("title", "Click to view product details & specs");
      }
    });
  }

  function formatLabel(rawKey) {
    return rawKey
      .replace(/_/g, "")
      .split("")
      .filter(Boolean)
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join("");
  }

  function buildFeatureItems(product) {
    const items = [];

    if (product.specs && typeof product.specs === "object" && !Array.isArray(product.specs)) {
      for (const [key, val] of Object.entries(product.specs)) {
        items.push({ label: formatLabel(key), value: String(val) });
      }
    } else if (Array.isArray(product.specs)) {
      product.specs.forEach((entry, idx) => {
        items.push({ label: `Spec ${idx + 1}`, value: String(entry) });
      });
    }

    if (Array.isArray(product.tags) && product.tags.length > 0) {
      items.push({
        label: "Highlights",
        value: product.tags.map((t) => String(t).replace(/-/g, "")).join("|"),
      });
    }

    if (items.length === 0 && product.description) {
      const clauses = product.description
        .split(/[,;.]/)
        .map((s) => s.trim())
        .filter((s) => s.length > 3);
      clauses.slice(0, 4).forEach((clause, idx) => {
        items.push({
          label: idx === 0 ? "Core Highlight" : `Feature ${idx + 1}`,
          value: clause.charAt(0).toUpperCase() + clause.slice(1),
        });
      });
    }

    items.push({ label: "Catalog SKU", value: product.sku });
    items.push({ label: "Department", value: product.category });
    return items;
  }

  function closeProductModal() {
    const modal = document.getElementById("productDetailModal");
    if (!modal || modal.hidden) return;
    modal.hidden = true;
    document.body.style.overflow = "";
    activeProduct = null;
    activeCardElement = null;
  }

  function openProductModal(product, cardEl = null) {

    const modal = document.getElementById("productDetailModal");
    if (!modal || !product) return;

    activeProduct = product;
    activeCardElement = cardEl;

    const imgEl = document.getElementById("nxModalImage");
    const catEl = document.getElementById("nxModalCategory");
    const skuEl = document.getElementById("nxModalSku");
    const stockEl = document.getElementById("nxModalStock");
    const titleEl = document.getElementById("nxModalTitle");
    const priceEl = document.getElementById("nxModalPrice");
    const descEl = document.getElementById("nxModalDescription");
    const specsListEl = document.getElementById("nxModalSpecsList");
    const addBtn = document.getElementById("nxModalAddToCartBtn");

    imgEl.onerror = () => {
      imgEl.onerror = null;
      imgEl.src = FALLBACK_IMAGE;
    };
    imgEl.src = product.image_url || FALLBACK_IMAGE;
    imgEl.alt = product.name;

    catEl.textContent = product.category || "Hardware";
    skuEl.textContent = `SKU: ${product.sku}`;

    const inStock = Number(product.stock) > 0;
    stockEl.textContent = inStock
      ? `In Stock (${product.stock} available)`
      : "Out of Stock";
    stockEl.classList.toggle("is-out", !inStock);

    titleEl.textContent = product.name;
    const rawPrice = product.unit_price ?? product.price ?? product.price_usd ?? 0;
    const numericPrice = Number(rawPrice);
    priceEl.textContent = Number.isFinite(numericPrice) ? `$${numericPrice.toFixed(2)}` : "$0.00";
    descEl.textContent = product.description || "Verified NexusGear gaming hardware.";

    specsListEl.innerHTML = "";
    for (const feat of buildFeatureItems(product)) {
      const li = document.createElement("li");
      const strong = document.createElement("strong");
      strong.textContent = `${feat.label}:`;
      li.appendChild(strong);
      li.appendChild(document.createTextNode(feat.value));
      specsListEl.appendChild(li);
    }

    addBtn.disabled = !inStock;
    addBtn.textContent = inStock ? "Add to Cart" : "Out of Stock";

    modal.hidden = false;
    document.body.style.overflow = "hidden";
    document.getElementById("nxModalCloseBtn")?.focus();
  }

  function triggerAddToCartFromModal() {
    if (!activeProduct) return;
    const addBtn = document.getElementById("nxModalAddToCartBtn");

    if (typeof window.addToCart === "function") {
      window.addToCart(activeProduct.sku);
    } else if (activeCardElement) {
      const cardBtn = Array.from(activeCardElement.querySelectorAll("button")).find((btn) =>
        /add|cart|\+/i.test(btn.textContent || "")
      );
      if (cardBtn) cardBtn.click();
    }

    if (addBtn) {
      addBtn.textContent = "Added to Cart [OK]";
      setTimeout(() => {
        if (activeProduct && Number(activeProduct.stock) > 0) {
          addBtn.textContent = "Add to Cart";
        }
      }, 1100);
    }
  }

  document.addEventListener("DOMContentLoaded", async () => {
    await ensureCatalogLoaded();
    tagProductCards();

    const observer = new MutationObserver(() => {
      tagProductCards();
    });
    observer.observe(document.body, { childList: true, subtree: true });

    const modal = document.getElementById("productDetailModal");
    const closeBtn = document.getElementById("nxModalCloseBtn");
    const secondaryCloseBtn = document.getElementById("nxModalSecondaryCloseBtn");
    const addToCartBtn = document.getElementById("nxModalAddToCartBtn");

    closeBtn?.addEventListener("click", closeProductModal);
    secondaryCloseBtn?.addEventListener("click", closeProductModal);
    addToCartBtn?.addEventListener("click", triggerAddToCartFromModal);

    modal?.addEventListener("click", (event) => {
      if (event.target === modal) closeProductModal();
    });

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") closeProductModal();
    });

    document.addEventListener(
      "click",
      async (event) => {
        if (event.target.closest("#productDetailModal")) return;
        if (event.target.closest("button, a, input, select, textarea")) return;

        await ensureCatalogLoaded();
        let cardEl = event.target.closest("[data-nx-product-sku]");
        if (!cardEl) {
          tagProductCards();
          cardEl = event.target.closest("[data-nx-product-sku]");
        }
        if (!cardEl) return;

        const sku = cardEl.dataset.nxProductSku;
        const product = catalogCache.find((p) => p.sku === sku);
        if (product) {
          event.preventDefault();
          openProductModal(product, cardEl);
        }
      },
      true
    );
  });
})();
/* === PRODUCT_DETAIL_MODAL_JS_END === */

/* === INPUT_SECURITY_HARDENING_START === */
(() => {
  const DISALLOWED_QUERY_CHARS = /[^A-Za-z0-9 .,?!$'\-\r\n]/g;
  const DISALLOWED_TOKEN_CHARS = /[^A-Za-z0-9 ._\-]/g;
  const DISALLOWED_NUMBER_CHARS = /[^0-9.]/g;
  let toastTimer = null;

  window.nxEscapeHtml = function nxEscapeHtml(unsafeValue) {
    return String(unsafeValue ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  };

  function showGuardNotice(message) {
    let toast = document.getElementById("nxInputGuardToast");
    if (!toast) {
      toast = document.createElement("div");
      toast.id = "nxInputGuardToast";
      toast.className = "nx-input-guard-toast";
      toast.setAttribute("role", "status");
      toast.setAttribute("aria-live", "polite");
      document.body.appendChild(toast);
    }
    toast.textContent = message;
    toast.classList.add("is-visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.classList.remove("is-visible");
    }, 2200);
  }

  function sanitizeFieldValue(el) {
    if (!el || el.readOnly || el.disabled) return false;
    const tag = el.tagName.toLowerCase();
    const inputType = (el.type || el.getAttribute("type") || "text").toLowerCase();

    if (
      inputType === "hidden" ||
      inputType === "checkbox" ||
      inputType === "radio" ||
      inputType === "file"
    ) {
      return false;
    }

    const original = el.value;
    let sanitized = original;

    if (tag === "input" && inputType === "number") {
      sanitized = original.replace(DISALLOWED_NUMBER_CHARS, "");
      const parts = sanitized.split(".");
      if (parts.length > 2) {
        sanitized = `${parts[0]}.${parts.slice(1).join("")}`;
      }
      if (sanitized.length > 9) {
        sanitized = sanitized.slice(0, 9);
      }
    } else if (tag === "textarea") {
      sanitized = original.replace(DISALLOWED_QUERY_CHARS, "");
      if (sanitized.length > 4000) {
        sanitized = sanitized.slice(0, 4000);
      }
    } else {
      sanitized = original.replace(DISALLOWED_TOKEN_CHARS, "");
      if (sanitized.length > 120) {
        sanitized = sanitized.slice(0, 120);
      }
    }

    if (sanitized !== original) {
      const cursor = el.selectionStart;
      el.value = sanitized;
      if (typeof cursor === "number") {
        const nextPos = Math.max(0, cursor - (original.length - sanitized.length));
        try {
          el.setSelectionRange(nextPos, nextPos);
        } catch (_err) {
          // Ignore selection errors on number inputs
        }
      }
      showGuardNotice("Special characters blocked: only alphanumeric characters are permitted.");
      return true;
    }
    return false;
  }

  function bindAttributesToElement(el) {
    if (!el || el.dataset.nxHardened === "1") return;
    el.dataset.nxHardened = "1";
    el.setAttribute("autocomplete", "off");
    el.setAttribute("spellcheck", "false");
  }

  function scanAndHardenInputs(root = document) {
    root.querySelectorAll("input, textarea").forEach(bindAttributesToElement);
  }

  document.addEventListener(
    "input",
    (event) => {
      const target = event.target;
      if (!(target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement)) {
        return;
      }
      if (target.dataset.nxSanitizing === "1") return;
      bindAttributesToElement(target);
      sanitizeFieldValue(target);
    },
    true
  );

  document.addEventListener(
    "change",
    (event) => {
      const target = event.target;
      if (!(target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement)) {
        return;
      }
      bindAttributesToElement(target);
      sanitizeFieldValue(target);
    },
    true
  );

  document.addEventListener(
    "paste",
    (event) => {
      const target = event.target;
      if (!(target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement)) {
        return;
      }
      bindAttributesToElement(target);
      requestAnimationFrame(() => {
        if (sanitizeFieldValue(target)) {
          target.dataset.nxSanitizing = "1";
          target.dispatchEvent(new Event("input", { bubbles: true }));
          delete target.dataset.nxSanitizing;
        }
      });
    },
    true
  );

  const nativeFetch = window.fetch.bind(window);
  window.fetch = async function hardenedFetch(resource, init) {
    try {
      const url = typeof resource === "string" ? resource : resource?.url || "";
      if (url.includes("/api/v1/assist") && init && typeof init.body === "string") {
        const payload = JSON.parse(init.body);
        if (typeof payload.query === "string") {
          payload.query = payload.query
            .replace(DISALLOWED_QUERY_CHARS, "")
            .replace(/\s{2,}/g, " ")
            .trim()
            .slice(0, 500);
        }
        if (typeof payload.category === "string") {
          payload.category = payload.category
            .replace(DISALLOWED_TOKEN_CHARS, "")
            .trim()
            .slice(0, 60);
        }
        init = { ...init, body: JSON.stringify(payload) };
      }
    } catch (_err) {
      // Let backend Pydantic validator reject malformed payloads
    }
    return nativeFetch(resource, init);
  };

  document.addEventListener("DOMContentLoaded", () => {
    scanAndHardenInputs(document);
    const observer = new MutationObserver(() => scanAndHardenInputs(document));
    observer.observe(document.body, { childList: true, subtree: true });
  });
})();
/* === INPUT_SECURITY_HARDENING_END === */

/* === HERO_MINIMIZE_JS_START === */
(() => {
  function initHeroMinimizeToggle() {
    const STORAGE_KEY = "nx_hero_minimized";
    const card = document.getElementById("assistant-hero-card");
    const btn = document.getElementById("toggle-hero-btn");
    if (!card || !btn) return;

    const applyState = (minimized) => {
      card.classList.toggle("is-minimized", minimized);
      btn.setAttribute("aria-expanded", String(!minimized));
      btn.setAttribute("aria-label", minimized ? "Expand header" : "Minimize header");
      btn.title = minimized ? "Expand header" : "Minimize header";
    };

    applyState(sessionStorage.getItem(STORAGE_KEY) === "1");

    btn.addEventListener("click", () => {
      const next = !card.classList.contains("is-minimized");
      sessionStorage.setItem(STORAGE_KEY, next ? "1" : "0");
      applyState(next);
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initHeroMinimizeToggle);
  } else {
    initHeroMinimizeToggle();
  }
})();
/* === HERO_MINIMIZE_JS_END === */

/* === AI_MODAL_GUARD_START === */
(() => {
  const MODAL_ID = "";
  const AI_SCOPE_SELECTOR = '[data-ai-section="1"], #chat-thread, #assistant-hero-card';
  let lastClickInAiSection = false;

  function isInsideAiWorkspace(el) {
    if (!el || typeof el.closest !== "function") return false;
    if (el.closest(AI_SCOPE_SELECTOR)) return true;
    const activeAssistantTab = document.querySelector(
      '[data-tab="assistant"].active, #tab-assistant.active, [aria-selected="true"][id*="assistant"]'
    );
    return Boolean(activeAssistantTab && !el.closest("#catalog-grid, #cart-section, #cart-panel"));
  }

  function isAllowedAiControl(target) {
    const btn = target.closest("button, a, input, textarea, select, label");
    if (!btn) return false;
    if (btn.matches("input, textarea, select, label")) return true;
    const labelText = (btn.textContent || "").trim().toLowerCase();
    if (
      btn.matches(
        '[data-add-to-cart], .add-to-cart, .add-cart-btn, #new-chat-btn, #toggle-hero-btn, [type="submit"], .copy-note-btn, .prompt-chip, .quick-prompt'
      ) ||
      labelText.includes("add to cart") ||
      labelText.includes("copy") ||
      labelText.includes("new chat")
    ) {
      return true;
    }
    return false;
  }

  document.addEventListener(
    "click",
    (event) => {
      const target = event.target;
      const inAi = isInsideAiWorkspace(target);
      lastClickInAiSection = inAi;
      if (!inAi) return;
      if (isAllowedAiControl(target)) return;

      const productTrigger = target.closest(
        '[data-sku], [data-product-id], .product-card, .concierge-item, .rec-card, .item-card, img'
      );
      if (productTrigger) {
        event.stopImmediatePropagation();
        event.preventDefault();
      }
    },
    true
  );

  function attachModalObserver() {
    const modalEl =
      (MODAL_ID && document.getElementById(MODAL_ID)) ||
      Array.from(document.querySelectorAll('[id*="modal" i], .modal-backdrop, .modal')).find((el) =>
        (el.textContent || "").includes("KEY FEATURES & SPECIFICATIONS")
      );
    if (!modalEl) return;

    const closeIfFromAi = () => {
      if (!lastClickInAiSection) return;
      const isHidden =
        modalEl.hidden ||
        modalEl.classList.contains("hidden") ||
        modalEl.getAttribute("aria-hidden") === "true" ||
        window.getComputedStyle(modalEl).display === "none";
      if (!isHidden) {
        modalEl.classList.add("hidden");
        modalEl.classList.remove("open", "active", "is-open");
        modalEl.setAttribute("aria-hidden", "true");
        modalEl.style.display = "none";
      }
    };

    const observer = new MutationObserver(closeIfFromAi);
    observer.observe(modalEl, { attributes: true, attributeFilter: ["class", "style", "hidden", "aria-hidden"] });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", attachModalObserver);
  } else {
    attachModalObserver();
  }
})();
/* === AI_MODAL_GUARD_END === */
