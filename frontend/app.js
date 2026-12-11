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

function renderRecommendation(data) {
  latestRecommendation = data;
  const welcomeStage = document.getElementById("agent-welcome-stage");
  if (welcomeStage) welcomeStage.classList.add("hidden");
  resultCard.classList.remove("hidden");

  document.getElementById("res-intent").textContent = data.intent;
  document.getElementById("res-confidence").textContent =
    `${Math.round(data.confidence * 100)}% match`;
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
    warningsBox.textContent = data.warnings.join("");
    warningsBox.classList.remove("hidden");
  } else {
    warningsBox.classList.add("hidden");
  }

  const itemsList = document.getElementById("res-items-list");
  itemsList.innerHTML = "";
  if (!data.items || data.items.length === 0) {
    itemsList.innerHTML =
      '<p class="empty-state">No specific items were selected for this query.</p>';
    document.getElementById("add-bundle-cart-btn").disabled = true;
  } else {
    document.getElementById("add-bundle-cart-btn").disabled = false;
    data.items.forEach((item) => {
      const row = document.createElement("div");
      row.className = "line-item";
      const thumbSrc = item.image_url || buildFallbackSvg(item.name);

      row.innerHTML = `
        <img onerror="this.onerror=null;this.src='data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='600' height='360' viewBox='0 0 600 360'><rect width='100%' height='100%' fill='%230e0624'/><text x='50%' y='50%' fill='%2300f0ff' font-family='sans-serif' font-size='20' text-anchor='middle' dominant-baseline='middle'>NEXUSGEAR HARDWARE</text></svg>';" src="${thumbSrc}" alt="${item.name}" class="line-item-thumb" />
        <div class="line-item-info">
          <h4>${item.name}</h4>
          <span class="product-sku">${item.sku}</span>
          <p class="line-item-reason">${item.reason}</p>
        </div>
        <div class="line-item-price">
          <strong>${formatUSD(item.subtotal_usd)}</strong><br/>
          <span class="product-sku">${item.quantity} × ${formatUSD(item.unit_price_usd)}</span>
        </div>
      `;
      row.querySelector("img").addEventListener("error", (e) => {
        e.target.src = buildFallbackSvg(item.name);
      });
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
    container.innerHTML =
      '<p class="empty-state">No queries in this session yet.</p>';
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
      <img onerror="this.onerror=null;this.src='data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='600' height='360' viewBox='0 0 600 360'><rect width='100%' height='100%' fill='%230e0624'/><text x='50%' y='50%' fill='%2300f0ff' font-family='sans-serif' font-size='20' text-anchor='middle' dominant-baseline='middle'>NEXUSGEAR HARDWARE</text></svg>';" src="${thumbSrc}" alt="${item.name}" class="line-item-thumb" />
      <div class="line-item-info">
        <h4>${item.name}</h4>
        <span class="product-sku">${item.sku} · ${formatUSD(item.unit_price_usd)} ea</span>
      </div>
      <div class="qty-controls">
        <button type="button" class="btn btn-small btn-ghost dec-btn">-</button>
        <strong>${item.quantity}</strong>
        <button type="button" class="btn btn-small btn-ghost inc-btn">+</button>
        <button type="button" class="btn btn-small btn-ghost del-btn">✕</button>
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
    showError("Could not connect to the NexusGear server.");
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
    btn.textContent = "Copy recommendation";
  }, 1500);
});

document.getElementById("add-bundle-cart-btn").addEventListener("click", () => {
  if (!latestRecommendation || !latestRecommendation.items) return;
  latestRecommendation.items.forEach((item) => addItemToCart(item));
  switchTab("cart");
});

document.getElementById("clear-cart-btn").addEventListener("click", () => {
  cart = [];
  document.getElementById("checkout-msg").classList.add("hidden");
  renderCart();
});

document.getElementById("checkout-btn").addEventListener("click", () => {
  const msg = document.getElementById("checkout-msg");
  msg.textContent = "order confirmed! Your gear is ready for shipment.";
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
    queryInput.value = card.dataset.query || "";
    budgetInput.value = card.dataset.budget || "";
    clearError();
    updateCharCounter();
    document.getElementById("assist-form").requestSubmit();
  });
});

document.getElementById("back-to-stage-btn").addEventListener("click", () => {
  resultCard.classList.add("hidden");
  const welcomeStage = document.getElementById("agent-welcome-stage");
  if (welcomeStage) welcomeStage.classList.remove("hidden");
  queryInput.value = "";
  budgetInput.value = "";
  clearError();
  updateCharCounter();
});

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
  const DISALLOWED_QUERY_CHARS = /[^A-Za-z0-9 .,?!$'\-]/g;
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
    const type = (el.getAttribute("type") || "text").toLowerCase();
    const hint = `${el.id || ""} ${el.name || ""} ${el.placeholder || ""}`.toLowerCase();

    if (type === "hidden" || type === "checkbox" || type === "radio" || type === "file") {
      return false;
    }

    const original = el.value;
    let sanitized = original;

    if (type === "number" || /budget|price|qty|quantity|amount/.test(hint)) {
      sanitized = original.replace(DISALLOWED_NUMBER_CHARS, "");
      const parts = sanitized.split(".");
      if (parts.length > 2) {
        sanitized = `${parts[0]}.${parts.slice(1).join("")}`;
      }
      if (sanitized.length > 9) {
        sanitized = sanitized.slice(0, 9);
      }
    } else if (tag === "textarea" || /query|prompt|assist|message|question/.test(hint)) {
      sanitized = original.replace(DISALLOWED_QUERY_CHARS, "");
      if (sanitized.length > 500) {
        sanitized = sanitized.slice(0, 500);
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

  // Capture-phase listeners run BEFORE the store's search filter handlers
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

  // Intercept outbound /api/v1/assist requests as defense-in-depth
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
