// V-Guide Frontend: Auth, Produkte, Warenkorb, Checkout, Chatbot
const FX_RATE_USD_TO_EUR = 0.93;
const SERVICE_FEE_RATE = 0.07;
const MAX_PACKAGE_WEIGHT_KG = 8;
const CART_KEY = "vguide_cart_v1";
const TOKEN_KEY = "vguide_token";
const USER_KEY = "vguide_user";

let cart = [];
let authToken = null;
let currentUser = null;

function formatCurrencyEUR(v) {
  if (typeof v !== "number" || isNaN(v)) return "-";
  try {
    return new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" }).format(v);
  } catch {
    return v.toFixed(2) + " EUR";
  }
}

function saveCart() {
  try { localStorage.setItem(CART_KEY, JSON.stringify(cart)); } catch {}
}
function loadCart() {
  try {
    const raw = localStorage.getItem(CART_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch { return []; }
}

function saveAuth(token, user) {
  authToken = token;
  currentUser = user;
  try {
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(USER_KEY, JSON.stringify(user));
  } catch {}
  updateAuthUI();
}

function loadAuth() {
  try {
    const token = localStorage.getItem(TOKEN_KEY);
    const userRaw = localStorage.getItem(USER_KEY);
    if (!token || !userRaw) return;
    authToken = token;
    currentUser = JSON.parse(userRaw);
  } catch {
    authToken = null;
    currentUser = null;
  }
  updateAuthUI();
}

function clearAuth() {
  authToken = null;
  currentUser = null;
  try {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  } catch {}
  updateAuthUI();
}

function updateAuthUI() {
  const trigger = document.getElementById("authTrigger");
  const hint = document.getElementById("checkoutUserHint");
  if (trigger) {
    trigger.textContent = currentUser ? currentUser.email : "Login / Registrierung";
  }
  if (hint) {
    hint.textContent = currentUser ? "Eingeloggt als " + currentUser.email : "Du bist aktuell nicht eingeloggt.";
  }
}

document.addEventListener("DOMContentLoaded", () => {
  const yearEl = document.getElementById("year");
  if (yearEl) yearEl.textContent = new Date().getFullYear();

  const navToggle = document.getElementById("navToggle");
  const mainNav = document.getElementById("mainNav");
  if (navToggle && mainNav) {
    navToggle.addEventListener("click", () => mainNav.classList.toggle("show"));
  }

  loadAuth();
  initAuthModal();
  initChatbot();
  initProductsPage();
});

function initAuthModal() {
  const trigger = document.getElementById("authTrigger");
  const modal = document.getElementById("authModal");
  const closeBtn = document.getElementById("authClose");
  const tabs = document.querySelectorAll("[data-auth-tab]");
  const loginForm = document.getElementById("loginForm");
  const registerForm = document.getElementById("registerForm");
  const authMsg = document.getElementById("authMessage");
  if (!trigger || !modal || !closeBtn || !loginForm || !registerForm || !authMsg) return;
  const backdrop = modal.querySelector(".modal-backdrop");

  trigger.addEventListener("click", () => {
    modal.classList.remove("hidden");
    modal.setAttribute("aria-hidden", "false");
  });
  const close = () => {
    modal.classList.add("hidden");
    modal.setAttribute("aria-hidden", "true");
    authMsg.textContent = "";
  };
  closeBtn.addEventListener("click", close);
  if (backdrop) backdrop.addEventListener("click", close);

  tabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      tabs.forEach((t) => t.classList.remove("modal-tab-active"));
      tab.classList.add("modal-tab-active");
      const target = tab.getAttribute("data-auth-tab");
      if (target === "login") {
        loginForm.classList.remove("hidden");
        registerForm.classList.add("hidden");
      } else {
        registerForm.classList.remove("hidden");
        loginForm.classList.add("hidden");
      }
      authMsg.textContent = "";
    });
  });

  loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    authMsg.textContent = "";
    const email = document.getElementById("loginEmail").value.trim();
    const password = document.getElementById("loginPassword").value;
    if (!email || !password) return;
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password })
      });
      const data = await res.json();
      if (!res.ok) {
        authMsg.textContent = data.message || "Login fehlgeschlagen.";
        return;
      }
      saveAuth(data.token, { email: data.email });
      authMsg.textContent = "Login erfolgreich.";
      setTimeout(close, 400);
    } catch {
      authMsg.textContent = "Serverfehler beim Login.";
    }
  });

  registerForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    authMsg.textContent = "";
    const email = document.getElementById("registerEmail").value.trim();
    const password = document.getElementById("registerPassword").value;
    if (!email || !password || password.length < 6) {
      authMsg.textContent = "Bitte E-Mail und Passwort (min. 6 Zeichen) angeben.";
      return;
    }
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password })
      });
      const data = await res.json();
      if (!res.ok) {
        authMsg.textContent = data.message || "Registrierung fehlgeschlagen.";
        return;
      }
      saveAuth(data.token, { email: data.email });
      authMsg.textContent = "Registrierung erfolgreich.";
      setTimeout(close, 400);
    } catch {
      authMsg.textContent = "Serverfehler bei der Registrierung.";
    }
  });
}

function initChatbot() {
  const toggleBtn = document.getElementById("chatbot-toggle");
  const closeBtn = document.getElementById("chatbot-close");
  const windowEl = document.getElementById("chatbot-window");
  const messagesEl = document.getElementById("chatbot-messages");
  const formEl = document.getElementById("chatbot-form");
  const inputEl = document.getElementById("chatbot-input");
  if (!toggleBtn || !windowEl || !messagesEl || !formEl || !inputEl) return;

  const addMessage = (text, sender = "bot") => {
    const wrap = document.createElement("div");
    wrap.className = "chatbot-message " + sender;
    const bubble = document.createElement("span");
    bubble.textContent = text;
    wrap.appendChild(bubble);
    messagesEl.appendChild(wrap);
    messagesEl.scrollTop = messagesEl.scrollHeight;
  };

  if (!messagesEl.dataset.initialized) {
    addMessage("Hi, ich bin der V-Guide Support Bot. Ich erkläre dir unseren Service. Für individuelle Details nutze bitte die Kontakt-E-Mail.", "bot");
    messagesEl.dataset.initialized = "true";
  }

  toggleBtn.addEventListener("click", () => windowEl.classList.toggle("hidden"));
  if (closeBtn) closeBtn.addEventListener("click", () => windowEl.classList.add("hidden"));

  formEl.addEventListener("submit", async (e) => {
    e.preventDefault();
    const text = inputEl.value.trim();
    if (!text) return;
    addMessage(text, "user");
    inputEl.value = "";
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text })
      });
      const data = await res.json();
      if (!res.ok || !data.reply) {
        addMessage("Der KI-Chat ist gerade nicht erreichbar. Bitte versuch es später erneut.", "bot");
        return;
      }
      addMessage(data.reply, "bot");
    } catch {
      addMessage("Der KI-Chat ist gerade nicht erreichbar. Bitte versuch es später erneut.", "bot");
    }
  });
}

function initProductsPage() {
  cart = loadCart();
  const productGrid = document.getElementById("productGrid");
  const cartEmpty = document.getElementById("cartEmpty");
  const cartContainer = document.getElementById("cartContainer");
  const cartItems = document.getElementById("cartItems");
  const sumProducts = document.getElementById("sumProducts");
  const sumServiceFee = document.getElementById("sumServiceFee");
  const sumTotal = document.getElementById("sumTotal");
  const sumWeight = document.getElementById("sumWeight");
  const weightHint = document.getElementById("weightHint");
  const clearCartBtn = document.getElementById("clearCart");
  const linkForm = document.getElementById("linkForm");
  const cnLinkInput = document.getElementById("cnLink");
  const customForm = document.getElementById("customProductForm");
  const customName = document.getElementById("customName");
  const customPriceUsd = document.getElementById("customPriceUsd");
  const customWeight = document.getElementById("customWeight");
  const customNotes = document.getElementById("customNotes");
  const customAddToCart = document.getElementById("customAddToCart");
  const checkoutForm = document.getElementById("checkoutForm");
  const orderSummary = document.getElementById("orderSummary");
  const sendMailBtn = document.getElementById("sendMail");

  if (productGrid) {
    fetch("/api/products")
      .then((res) => res.json())
      .then((data) => {
        if (!Array.isArray(data)) return;
        renderProductGrid(productGrid, data);
      })
      .catch(() => {});

    productGrid.addEventListener("click", (event) => {
      const btn = event.target.closest("[data-add-product-id]");
      if (!btn) return;
      const id = btn.getAttribute("data-add-product-id");
      fetch("/api/products")
        .then((res) => res.json())
        .then((data) => {
          const product = data.find((p) => p.id === id);
          if (!product) return;
          addProductToCartFromCatalog(product);
          renderCart();
        })
        .catch(() => {});
    });
  }

  function renderCart() {
    if (!cartItems || !cartEmpty || !cartContainer || !sumProducts || !sumServiceFee || !sumTotal || !sumWeight) return;
    if (!cart.length) {
      cartEmpty.classList.remove("hidden");
      cartContainer.classList.add("hidden");
      sumProducts.textContent = "-";
      sumServiceFee.textContent = "-";
      sumTotal.textContent = "-";
      sumWeight.textContent = "-";
      if (weightHint) weightHint.textContent = "";
      return;
    }
    cartEmpty.classList.add("hidden");
    cartContainer.classList.remove("hidden");
    cartItems.innerHTML = "";
    let totalProducts = 0;
    let totalService = 0;
    let totalWeight = 0;

    cart.forEach((item) => {
      const itemProducts = item.priceEur * item.quantity;
      const itemServiceFee = itemProducts * SERVICE_FEE_RATE;
      const itemWeight = item.weightKg * item.quantity;
      totalProducts += itemProducts;
      totalService += itemServiceFee;
      totalWeight += itemWeight;

      const row = document.createElement("div");
      row.className = "cart-item";
      const left = document.createElement("div");
      const title = document.createElement("div");
      title.className = "cart-item-title";
      title.textContent = item.name;
      const sub = document.createElement("div");
      sub.className = "cart-item-sub";
      sub.textContent = `${item.quantity} × ${formatCurrencyEUR(item.priceEur)} • ${item.source || ""}`;
      left.appendChild(title);
      left.appendChild(sub);

      const right = document.createElement("div");
      right.className = "cart-item-right";
      const amount = document.createElement("div");
      amount.textContent = formatCurrencyEUR(itemProducts + itemServiceFee);
      const weight = document.createElement("div");
      weight.className = "cart-item-sub";
      weight.textContent = itemWeight ? `${itemWeight.toFixed(2)} kg` : "-";

      const actions = document.createElement("div");
      actions.className = "cart-item-actions";
      const minus = document.createElement("button");
      minus.textContent = "–";
      minus.addEventListener("click", () => {
        if (item.quantity > 1) item.quantity -= 1;
        else cart = cart.filter((c) => c.id !== item.id);
        saveCart(); renderCart();
      });
      const plus = document.createElement("button");
      plus.textContent = "+";
      plus.addEventListener("click", () => {
        item.quantity += 1;
        saveCart(); renderCart();
      });
      const remove = document.createElement("button");
      remove.textContent = "Entfernen";
      remove.addEventListener("click", () => {
        cart = cart.filter((c) => c.id !== item.id);
        saveCart(); renderCart();
      });
      actions.appendChild(minus);
      actions.appendChild(plus);
      actions.appendChild(remove);

      right.appendChild(amount);
      right.appendChild(weight);
      right.appendChild(actions);
      row.appendChild(left);
      row.appendChild(right);
      cartItems.appendChild(row);
    });

    sumProducts.textContent = formatCurrencyEUR(totalProducts);
    sumServiceFee.textContent = formatCurrencyEUR(totalService);
    sumTotal.textContent = formatCurrencyEUR(totalProducts + totalService);
    sumWeight.textContent = `${totalWeight.toFixed(2)} kg`;
    if (weightHint) {
      weightHint.textContent = totalWeight > MAX_PACKAGE_WEIGHT_KG
        ? "Hinweis: Dein Warenkorb überschreitet aktuell die 8 kg Grenze – wir würden mehrere Pakete planen."
        : `Du liegst innerhalb des geplanten Maximalgewichts von ${MAX_PACKAGE_WEIGHT_KG} kg.`;
    }
  }
  renderCart();

  if (clearCartBtn) {
    clearCartBtn.addEventListener("click", () => {
      if (!cart.length) return;
      if (confirm("Warenkorb wirklich leeren?")) {
        cart = []; saveCart(); renderCart();
      }
    });
  }

  if (linkForm && cnLinkInput && customForm && customName && customPriceUsd && customWeight && customNotes && customAddToCart) {
    linkForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const link = cnLinkInput.value.trim();
      if (!link) return;
      try {
        const res = await fetch("/api/cn/lookup", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url: link })
        });
        const data = await res.json();
        customForm.classList.remove("hidden");
        if (res.ok && data && data.name) {
          customName.value = data.name || "";
          customPriceUsd.value = data.priceUsd != null ? data.priceUsd.toFixed(2) : "";
          customWeight.value = data.weightKg != null ? data.weightKg.toFixed(2) : "";
          customNotes.value = data.notes || "";
        } else {
          customName.value = "";
          customPriceUsd.value = "";
          customWeight.value = "";
          customNotes.value = "";
        }
      } catch {
        customForm.classList.remove("hidden");
      }
    });

    customAddToCart.addEventListener("click", () => {
      const url = cnLinkInput.value.trim();
      const name = customName.value.trim();
      const priceUsd = parseFloat(customPriceUsd.value.replace(",", "."));
      const weightKg = parseFloat(customWeight.value.replace(",", ".")) || 0;
      const notes = customNotes.value.trim();
      if (!url || !name || isNaN(priceUsd)) {
        alert("Bitte Link, Produktname und Preis (USD) angeben.");
        return;
      }
      const priceEur = priceUsd * FX_RATE_USD_TO_EUR;
      const item = {
        id: "custom-" + Date.now().toString(36),
        name,
        cnUrl: url,
        priceEur,
        currency: "EUR",
        quantity: 1,
        weightKg,
        source: notes || "Eigener CN-Fans-Link"
      };
      cart.push(item);
      saveCart();
      renderCart();
      alert("Produkt wurde dem Warenkorb hinzugefügt.");
    });
  }

  if (checkoutForm && orderSummary && sendMailBtn) {
    checkoutForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!cart.length) {
        alert("Bitte zuerst Produkte in den Warenkorb legen.");
        return;
      }
      const fullName = document.getElementById("fullName").value.trim();
      const email = document.getElementById("email").value.trim();
      const street = document.getElementById("street").value.trim();
      const zip = document.getElementById("zip").value.trim();
      const city = document.getElementById("city").value.trim();
      const country = document.getElementById("country").value.trim();
      const contactHandle = document.getElementById("contactHandle").value.trim();
      const acceptTerms = document.getElementById("acceptTerms").checked;
      const acceptDelay = document.getElementById("acceptDelay").checked;
      if (!fullName || !email || !street || !zip || !city) {
        alert("Bitte alle Pflichtfelder im Checkout ausfüllen.");
        return;
      }
      if (!acceptTerms || !acceptDelay) {
        alert("Bitte AGB akzeptieren und Laufzeit-Hinweis bestätigen.");
        return;
      }

      try {
        await fetch("/api/orders", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(authToken ? { Authorization: "Bearer " + authToken } : {})
          },
          body: JSON.stringify({
            customer: { fullName, email, street, zip, city, country, contactHandle },
            cart
          })
        });
      } catch {}

      let totalProducts = 0;
      let totalService = 0;
      let totalWeight = 0;
      const lines = [];
      lines.push("V-Guide Bestellanfrage");
      lines.push("======================");
      lines.push("");
      lines.push("Kundendaten:");
      lines.push(`Name: ${fullName}`);
      lines.push(`E-Mail: ${email}`);
      lines.push(`Adresse: ${street}, ${zip} ${city}, ${country}`);
      if (contactHandle) lines.push(`Kontakt-Handle: ${contactHandle}`);
      if (currentUser) lines.push(`V-Guide Account: ${currentUser.email}`);
      lines.push("");
      lines.push("Produkte:");

      cart.forEach((item, index) => {
        const itemProducts = item.priceEur * item.quantity;
        const itemService = itemProducts * SERVICE_FEE_RATE;
        const itemWeight = item.weightKg * item.quantity;
        totalProducts += itemProducts;
        totalService += itemService;
        totalWeight += itemWeight;
        lines.push(`${index + 1}. ${item.name} – ${item.quantity} × ${formatCurrencyEUR(item.priceEur)} (Quelle: ${item.source || "n/a"})`);
        if (item.cnUrl) lines.push(`   CN-Fans Link: ${item.cnUrl}`);
        if (itemWeight) lines.push(`   Gewicht (geschätzt): ${itemWeight.toFixed(2)} kg`);
      });

      lines.push("");
      lines.push(`Summe Produkte: ${formatCurrencyEUR(totalProducts)}`);
      lines.push(`Service Fee (7 %): ${formatCurrencyEUR(totalService)}`);
      lines.push(`Zwischensumme (ohne Versand): ${formatCurrencyEUR(totalProducts + totalService)}`);
      lines.push(`Gesamtgewicht (geschätzt): ${totalWeight.toFixed(2)} kg`);
      lines.push("");
      lines.push("Versandkosten (CN-Fans → V-Guide & V-Guide → Kunde) sind hier noch nicht enthalten und werden von V-Guide kalkuliert.");
      lines.push("");
      lines.push("Ich bestätige, dass ich die AGB gelesen habe und mir bewusst ist, dass Sammelbestellungen ca. 3–5 Tage zusätzliche Laufzeit bedeuten.");
      lines.push("");
      lines.push("Viele Grüße,");
      lines.push(fullName);

      const summaryText = lines.join("\\n");
      orderSummary.value = summaryText;
      sendMailBtn.disabled = false;
      alert("Bestellanfrage wurde vorbereitet. Du kannst sie jetzt als E-Mail senden.");
    });

    sendMailBtn.addEventListener("click", () => {
      if (!orderSummary.value.trim().length) {
        alert("Bitte zuerst die Bestellanfrage über den Checkout erzeugen.");
        return;
      }
      const subject = encodeURIComponent("V-Guide Bestellanfrage");
      const body = encodeURIComponent(orderSummary.value);
      const addr = "Patrick-Schnei-at-icloud.com".replace("-at-", "@");
      window.location.href = `mailto:${addr}?subject=${subject}&body=${body}`;
    });
  }
}

function renderProductGrid(container, products) {
  container.innerHTML = "";
  products.forEach((p) => {
    const card = document.createElement("article");
    card.className = "product-card";
    const thumb = document.createElement("div");
    thumb.className = "product-thumb";
    const title = document.createElement("h3");
    title.className = "product-title";
    title.textContent = p.name;
    const meta = document.createElement("div");
    meta.className = "product-meta";
    const approxEur = p.priceUsd * FX_RATE_USD_TO_EUR;
    meta.innerHTML = `<div>ca. ${formatCurrencyEUR(approxEur)} (Basis: ${p.priceUsd.toFixed(2)} USD)</div>
      <div>${(p.weightKg || 0).toFixed(2)} kg • ${p.tag || ""}</div>`;
    const actions = document.createElement("div");
    actions.className = "product-actions";
    const badge = document.createElement("span");
    badge.className = "badge-soft";
    badge.textContent = "CN-Fans";
    const btn = document.createElement("button");
    btn.className = "btn btn-secondary";
    btn.textContent = "In den Warenkorb";
    btn.setAttribute("data-add-product-id", p.id);
    actions.appendChild(badge);
    actions.appendChild(btn);
    card.appendChild(thumb);
    card.appendChild(title);
    card.appendChild(meta);
    card.appendChild(actions);
    container.appendChild(card);
  });
}

function addProductToCartFromCatalog(p) {
  const priceEur = p.priceUsd * FX_RATE_USD_TO_EUR;
  const existing = cart.find((item) => item.catalogId === p.id);
  if (existing) {
    existing.quantity += 1;
  } else {
    cart.push({
      id: "catalog-" + p.id,
      catalogId: p.id,
      name: p.name,
      cnUrl: p.cnUrl,
      priceEur,
      currency: "EUR",
      quantity: 1,
      weightKg: p.weightKg || 0,
      source: p.tag || "Katalogprodukt"
    });
  }
  saveCart();
}
