/* ==========================================================================
   HOLA BROWNIE — storefront app
   Depends on data.js (window.HB). No build step.
   ========================================================================== */
(() => {
"use strict";
const { CONFIG, list, placeOrder, subscribe, read, write } = HB;

const $  = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));
const money = v => CONFIG.CURRENCY + Math.round(Number(v) || 0).toLocaleString("en-IN");
const FALLBACK = "https://images.unsplash.com/photo-1606313564200-e75d5e30476c?auto=format&fit=crop&w=800&q=80";
const REDUCE = matchMedia("(prefers-reduced-motion: reduce)").matches;
const isDesk = () => innerWidth >= 900;

/* ── state ─────────────────────────────────────────────────────────────── */
const S = {
  products: [], categories: [], settings: { ...HB.SEED.settings },
  gallery: [], testimonials: [],
  cart: read("cart", []) || [],
  wish: read("wish", []) || [],
  coupon: null, q: "", cat: "All", occ: "All", sort: "featured", galIndex: 0
};
const save = () => { write("cart", S.cart); write("wish", S.wish); };
const byId = id => S.products.find(p => p.id === id);

/* ── ui helpers ────────────────────────────────────────────────────────── */
let toastT;
function toast(msg) {
  const el = $("#toast"); el.textContent = msg; el.classList.add("on");
  clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove("on"), 2100);
}
const open = id => { const d = $(id); if (d && !d.open) d.showModal(); };
const close = id => { const d = $(id); if (d && d.open) d.close(); };
const closeAll = () => $$("dialog[open]").forEach(d => d.close());

/* ── settings → copy ───────────────────────────────────────────────────── */
function applySettings() {
  const s = S.settings || {};
  if (s.announcement) { $("#annText").textContent = s.announcement; $("#annText2").textContent = s.announcement; }
  if (s.banner) { const b = $("#bannerText"); b.textContent = s.banner; b.hidden = false; }
  if (s.heroSub) $("#heroSub").textContent = s.heroSub;
  if (s.heroTitle) {
    const t = esc(s.heroTitle).replace(/make you/i, "<em>Make you</em>").replace(/melt\.?/i, "melt.");
    $("#heroTitle").innerHTML = t;
  }
  $("#factFee").textContent = money(CONFIG.DELIVERY);
  $("#factFree").textContent = money(CONFIG.FREE_OVER);
  if (s.hours) { $("#factHours").textContent = s.hours.replace(/\s/g, ""); $("#hoursText").textContent = s.hours; }
  if (s.deliveryAreas) $("#areasText").textContent = s.deliveryAreas;
  if (s.preorderDays) $("#dateText").textContent = `Same day or up to ${s.preorderDays} days ahead.`;
  $("#feeText").textContent = money(CONFIG.DELIVERY);
  $("#freeText").textContent = money(CONFIG.FREE_OVER);
  const bq = CONFIG.BUNDLE_QTY || 6, bo = CONFIG.BUNDLE_OFF || 15;
  $("#cBoxLabel").textContent = `${bq}+ treats · ${bo}% off`;
  const today = new Date(); const max = new Date(Date.now() + (s.preorderDays || 7) * 864e5);
  const d = $("#cDate"); if (d) { d.min = today.toISOString().slice(0, 10); d.max = max.toISOString().slice(0, 10); }
  $("#year").textContent = new Date().getFullYear();
  if (CONFIG.NEWSLETTER_ENDPOINT) $("#newsForm").hidden = false;
  else $("#newsForm").hidden = true;
}

/* ── filters ───────────────────────────────────────────────────────────── */
function renderFilters() {
  const cats = ["All", ...S.categories.map(c => c.name)];
  const counts = Object.fromEntries(S.categories.map(c => [c.name, S.products.filter(p => p.category === c.name).length]));
  $("#railCats").innerHTML = cats.map(c => `
    <button type="button" data-cat="${esc(c)}" class="${S.cat === c ? "on" : ""}">
      <span>${esc(c)}</span>${c === "All" ? `<em>${S.products.length}</em>` : `<em>${counts[c] || 0}</em>`}
    </button>`).join("");
  $("#catChips").innerHTML = cats.map(c => `
    <button class="chip ${S.cat === c ? "on" : ""}" type="button" data-cat="${esc(c)}">${esc(c)}</button>`).join("");

  const occs = ["All", ...new Set(S.products.flatMap(p => p.occasions || []))].slice(0, 7);
  $("#occChips").innerHTML = occs.map(o => `
    <button class="chip ${S.occ === o ? "on" : ""}" type="button" data-occ="${esc(o)}">${esc(o === "All" ? "Any" : o)}</button>`).join("");
}

function filtered() {
  const q = S.q.trim().toLowerCase();
  let rows = S.products.filter(p => {
    if (S.cat !== "All" && p.category !== S.cat) return false;
    if (S.occ !== "All" && !(p.occasions || []).includes(S.occ)) return false;
    if (q && !(`${p.name} ${p.category} ${p.tag || ""} ${p.desc || ""}`.toLowerCase().includes(q))) return false;
    return true;
  });
  if (S.sort === "low") rows = rows.sort((a, b) => a.price - b.price);
  else if (S.sort === "high") rows = rows.sort((a, b) => b.price - a.price);
  else if (S.sort === "az") rows = rows.sort((a, b) => a.name.localeCompare(b.name));
  return rows;
}

/* ── cards ─────────────────────────────────────────────────────────────── */
function footHTML(p) {
  const line = S.cart.find(x => x.id === p.id);
  const wished = S.wish.includes(p.id);
  const heart = `<button class="wish ${wished ? "on" : ""}" type="button" data-wish="${esc(p.id)}"
      aria-label="${wished ? "Remove from" : "Save"} ${esc(p.name)}" aria-pressed="${wished}">
      <svg class="i" aria-hidden="true"><use href="#i-heart"/></svg></button>`;
  if (p.sold_out) return heart + `<span class="add-out">Sold out</span>`;
  if (line) return heart + `<div class="stepper">
      <button type="button" data-dec="${esc(p.id)}" aria-label="One less ${esc(p.name)}"><svg class="i" aria-hidden="true"><use href="#i-minus"/></svg></button>
      <span aria-live="polite">${line.qty}</span>
      <button type="button" data-inc="${esc(p.id)}" aria-label="One more ${esc(p.name)}"><svg class="i" aria-hidden="true"><use href="#i-plus"/></svg></button>
    </div>`;
  return heart + `<button class="btn-add" type="button" data-add="${esc(p.id)}">Add<svg class="i" aria-hidden="true"><use href="#i-plus"/></svg></button>`;
}
function cardHTML(p) {
  return `<article class="card ${p.sold_out ? "is-out" : ""}" data-id="${esc(p.id)}">
    <button class="card-media" type="button" data-open="${esc(p.id)}" aria-label="View ${esc(p.name)}">
      <img src="${esc(p.img || FALLBACK)}" alt="${esc(p.name)}" loading="lazy" decoding="async" width="600" height="750"
           onerror="this.src='${FALLBACK}'">
      ${p.tag ? `<span class="tag">${esc(p.tag)}</span>` : ""}
      ${p.sold_out ? `<span class="stamp">Sold out</span>` : ""}
      <span class="price">${money(p.price)}</span>
    </button>
    <div class="card-body">
      <h3>${esc(p.name)}</h3>
      <p class="meta">${esc(p.category)}</p>
      ${p.desc ? `<p class="desc">${esc(p.desc)}</p>` : ""}
      <div class="card-foot">${footHTML(p)}</div>
    </div>
  </article>`;
}
function renderMenu() {
  const rows = filtered();
  const grid = $("#productGrid");
  grid.setAttribute("aria-busy", "false");
  grid.innerHTML = rows.length ? rows.map(cardHTML).join("")
    : `<p class="cart-empty" style="grid-column:1/-1">Nothing matches that. Try another flavour or clear the filters.</p>`;
  const note = $("#resultNote");
  const parts = [];
  if (S.q) parts.push(`“${S.q}”`);
  if (S.cat !== "All") parts.push(S.cat);
  if (S.occ !== "All") parts.push(S.occ);
  note.textContent = rows.length
    ? `${rows.length} ${rows.length === 1 ? "treat" : "treats"}${parts.length ? " · " + parts.join(" · ") : ""}`
    : "";
}
function refreshCard(id) {
  const card = $(`.card[data-id="${CSS.escape(id)}"]`);
  const p = byId(id);
  if (!card || !p) return renderMenu();
  card.querySelector(".card-foot").innerHTML = footHTML(p);
}

/* ── cart ──────────────────────────────────────────────────────────────── */
function add(id) {
  const p = byId(id); if (!p || p.sold_out) return;
  const line = S.cart.find(x => x.id === id);
  if (line) line.qty++; else S.cart.push({ id: p.id, name: p.name, price: p.price, img: p.img, qty: 1 });
  save(); refreshCard(id); renderCart(); toast(`${p.name} added`);
}
function step(id, d) {
  const line = S.cart.find(x => x.id === id); if (!line) return;
  line.qty += d;
  if (line.qty <= 0) S.cart = S.cart.filter(x => x.id !== id);
  save(); refreshCard(id); renderCart();
}
function totals() {
  const sub = S.cart.reduce((a, l) => a + l.price * l.qty, 0);
  const qty = S.cart.reduce((a, l) => a + l.qty, 0);
  const bq = CONFIG.BUNDLE_QTY || 6, bo = CONFIG.BUNDLE_OFF || 15;
  const boxOff = qty >= bq ? Math.round(sub * bo / 100) : 0;
  let coupOff = 0, freeShip = false;
  if (S.coupon) {
    if (S.coupon.type === "percent") coupOff = Math.round((sub - boxOff) * S.coupon.value / 100);
    else freeShip = true;
  }
  const after = Math.max(0, sub - boxOff - coupOff);
  const del = after === 0 ? 0 : (after >= CONFIG.FREE_OVER || freeShip ? 0 : CONFIG.DELIVERY);
  return { sub, qty, boxOff, coupOff, del, total: after + del, freeShip, after };
}
function renderCart() {
  const t = totals();
  const box = $("#cartItems");

  box.innerHTML = S.cart.length ? S.cart.map(l => `
    <div class="line" id="line">
      <img src="${esc(l.img || FALLBACK)}" alt="">
      <div class="g">
        <b>${esc(l.name)}</b>
        <small>${money(l.price)} each</small>
        <div class="stepper">
          <button type="button" data-dec="${esc(l.id)}" aria-label="One less"><svg class="i" aria-hidden="true"><use href="#i-minus"/></svg></button>
          <span>${l.qty}</span>
          <button type="button" data-inc="${esc(l.id)}" aria-label="One more"><svg class="i" aria-hidden="true"><use href="#i-plus"/></svg></button>
        </div>
        <button class="line-rm" type="button" data-rm="${esc(l.id)}">Remove</button>
      </div>
      <b>${money(l.price * l.qty)}</b>
    </div>`).join("")
    : `<p class="cart-empty">Your bag is empty.<br>Add something warm from the menu.</p>`;

  const bq = CONFIG.BUNDLE_QTY || 6;
  const left = Math.max(0, bq - t.qty);
  const need = Math.max(0, CONFIG.FREE_OVER - t.after);
  $("#freeNote").textContent = t.sub === 0 ? `Free delivery over ${money(CONFIG.FREE_OVER)}`
    : need === 0 ? "Free delivery unlocked." : `${money(need)} more for free delivery`;
  $("#freeBar").style.width = `${Math.min(100, (t.after / CONFIG.FREE_OVER) * 100)}%`;

  $("#cGross").textContent = money(t.sub);
  $("#cBoxRow").hidden = t.boxOff === 0;
  $("#cBox").textContent = "−" + money(t.boxOff);
  $("#cCouponRow").hidden = t.coupOff === 0;
  $("#cCoupon").textContent = "−" + money(t.coupOff);
  $("#cDel").textContent = t.del === 0 ? "Free" : money(t.del);
  $("#cTot").textContent = money(t.total);
  $("#cartFoot").hidden = S.cart.length === 0;

  const min = Number(S.settings.minOrder || 0);
  const below = t.sub > 0 && t.sub < min;
  $("#minNote").hidden = !below;
  if (below) $("#minNote").textContent = `Minimum order is ${money(min)} — add ${money(min - t.sub)} more.`;

  const ck = $("#checkoutBtn");
  ck.disabled = S.cart.length === 0 || below;
  ck.textContent = t.qty >= bq && t.boxOff ? `Continue · you saved ${money(t.boxOff)}` : "Continue to delivery details";

  $("#cCouponLabel").textContent = S.coupon ? `Coupon ${S.coupon.code}` : "Coupon";

  $$("#cartCount, #tabCount, #bagbarCount").forEach(el => {
    if (el) { el.textContent = t.qty; el.hidden = t.qty === 0; }
  });
  $("#bagbar").hidden = t.qty === 0;
  $("#bagbarTotal").textContent = money(t.total);
  const bag = $("#bagbar"); if (bag) bag.dataset.n = t.qty;
  const wishBadges = $$("#wishCount, #tabWishCount");
  wishBadges.forEach(el => { el.textContent = S.wish.length; el.hidden = S.wish.length === 0; });
  $("#tabCart").classList.toggle("on", false);
}
function syncTabs(active) {
  $$(".tabbar a, .tabbar button").forEach(el => el.classList.remove("on"));
  if (active) $(`.tabbar [data-spy="${active}"], .tabbar #tab${active === "wish" ? "Wish" : "Cart"}`)?.classList.add("on");
}

/* ── wishlist ──────────────────────────────────────────────────────────── */
function renderWish() {
  $("#wishBody").innerHTML = S.wish.length ? S.wish.map(id => {
    const p = byId(id); if (!p) return "";
    return `<div class="line" id="line">
      <img src="${esc(p.img || FALLBACK)}" alt="">
      <div class="g"><b>${esc(p.name)}</b><small>${money(p.price)} · ${esc(p.category)}</small>
        <button class="line-rm" type="button" data-rmwish="${esc(p.id)}">Remove</button></div>
      <button class="btn btn-cocoa btn-sm" type="button" data-add="${esc(p.id)}">Add</button>
    </div>`;
  }).join("") : `<p class="cart-empty">Nothing saved yet. Tap the heart on anything you like.</p>`;
  $$("#wishCount, #tabWishCount").forEach(el => { el.textContent = S.wish.length; el.hidden = S.wish.length === 0; });
}

/* ── preview ───────────────────────────────────────────────────────────── */
function preview(id) {
  const p = byId(id); if (!p) return;
  const line = S.cart.find(x => x.id === id);
  $("#pvName").textContent = p.name;
  $("#pvBody").innerHTML = `
    <div class="pv-img"><img src="${esc(p.img || FALLBACK)}" alt="${esc(p.name)}"></div>
    <div>
      <p class="kicker">${esc(p.category)}${p.tag ? " · " + esc(p.tag) : ""}</p>
      <h3 style="margin-top:8px">${esc(p.name)}</h3>
      <p class="price-tag">${money(p.price)}</p>
      ${p.desc ? `<p class="desc" style="margin-top:10px">${esc(p.desc)}</p>` : ""}
      <dl style="margin-top:16px">
        ${p.ingredients?.length ? `<dt>Inside</dt><dd>${esc(p.ingredients.join(", "))}</dd>` : ""}
        ${p.allergens?.length ? `<dt>Allergens</dt><dd>${esc(p.allergens.join(", "))}</dd>` : ""}
        ${p.occasions?.length ? `<dt>Good for</dt><dd>${esc(p.occasions.join(", "))}</dd>` : ""}
      </dl>
    </div>
    <div class="pv-acts">
      ${p.sold_out ? `<span class="small">Sold out today — back soon.</span>` : line
        ? `<div class="stepper">
             <button type="button" data-dec="${esc(p.id)}" aria-label="One less"><svg class="i" aria-hidden="true"><use href="#i-minus"/></svg></button>
             <span>${line.qty}</span>
             <button type="button" data-inc="${esc(p.id)}" aria-label="One more"><svg class="i" aria-hidden="true"><use href="#i-plus"/></svg></button>
           </div><button class="btn btn-line" type="button" data-close>Done</button>`
        : `<button class="btn btn-cocoa" type="button" data-add="${esc(p.id)}">Add to bag · ${money(p.price)}</button>
           <button class="wish ${S.wish.includes(p.id) ? "on" : ""}" type="button" data-wish="${esc(p.id)}" aria-label="Save"><svg class="i" aria-hidden="true"><use href="#i-heart"/></svg></button>`}
    </div>`;
  open("#pvSheet");
}

/* ── coupon ────────────────────────────────────────────────────────────── */
async function applyCoupon() {
  const code = $("#coupon").value.trim().toUpperCase();
  const msg = $("#couponMsg");
  if (!code) { S.coupon = null; msg.textContent = ""; return renderCart(); }
  let rows = [];
  try { rows = await list("coupons"); } catch {}
  const c = (rows || []).find(x => (x.code || "").toUpperCase() === code && x.active !== false);
  if (!c) { S.coupon = null; msg.textContent = "That code isn't valid."; msg.classList.add("warn"); return renderCart(); }
  const t = totals();
  if (t.sub < Number(c.min_order || 0)) {
    S.coupon = null;
    msg.textContent = `Add ${money(Number(c.min_order) - t.sub)} more to use ${code}.`;
    msg.classList.add("warn");
    return renderCart();
  }
  S.coupon = c;
  msg.classList.remove("warn");
  msg.textContent = c.type === "shipping" ? `${code} applied — free delivery.` : `${code} applied — ${c.value}% off.`;
  renderCart(); toast("Coupon applied");
}

/* ── order ─────────────────────────────────────────────────────────────── */
let lastOrder = null, lastURL = "";
function orderMessage(o) {
  const t = totals();
  const L = [];
  L.push("*Hola Brownie — order request*");
  L.push("");
  L.push(`Name: ${o.customer.name}`);
  if (o.customer.phone) L.push(`Phone: ${o.customer.phone}`);
  L.push(`Address: ${o.customer.address}`);
  if (o.schedule.date) L.push(`Date: ${o.schedule.date} · ${o.schedule.slot}`);
  else L.push(`Slot: ${o.schedule.slot}`);
  if (o.gift?.on) L.push(`Gift: yes${o.gift.msg ? " — “" + o.gift.msg + "”" : ""}`);
  if (o.notes) L.push(`Notes: ${o.notes}`);
  L.push("");
  L.push("*Items*");
  S.cart.forEach(l => L.push(`• ${l.qty} × ${l.name} — ${money(l.price * l.qty)}`));
  L.push("");
  L.push(`Subtotal: ${money(t.sub)}`);
  if (t.boxOff) L.push(`Bag discount: −${money(t.boxOff)}`);
  if (t.coupOff) L.push(`Coupon ${S.coupon.code}: −${money(t.coupOff)}`);
  L.push(`Delivery (est.): ${t.del === 0 ? "Free" : money(t.del)}`);
  L.push(`*Total (est.): ${money(t.total)}*`);
  return L.join("\n");
}
function validate() {
  const rules = [
    ["#cName", "#eName", v => v.length >= 2, "Please enter your name."],
    ["#cAddr", "#eAddr", v => v.length >= 8, "Please enter a full delivery address."],
    ["#cPhone", "#ePhone", v => !v || /^[+0-9 ()-]{7,20}$/.test(v), "That number looks short."]
  ];
  let ok = true;
  rules.forEach(([f, e, test, msg]) => {
    const el = $(f), err = $(e), good = test(el.value.trim());
    err.hidden = good; err.textContent = good ? "" : msg;
    el.setAttribute("aria-invalid", String(!good));
    if (!good) { ok = false; if (!document.querySelector('[aria-invalid="true"]:focus')) el.focus(); }
  });
  return ok;
}
async function submitOrder(e) {
  e.preventDefault();
  if (!S.cart.length) return;
  if (!validate()) return;
  const btn = $("#sendBtn");
  btn.disabled = true; btn.textContent = "Preparing your message…";

  const o = {
    customer: { name: $("#cName").value.trim(), phone: $("#cPhone").value.trim(), address: $("#cAddr").value.trim() },
    items: S.cart.map(l => ({ id: l.id, name: l.name, price: l.price, qty: l.qty })),
    totals: (() => { const t = totals(); return { sub: t.sub, boxOff: t.boxOff, coupOff: t.coupOff, delivery: t.del, total: t.total }; })(),
    coupon: S.coupon?.code || null,
    schedule: { date: $("#cDate").value, slot: $("#cSlot").value },
    gift: { on: $("#giftOn").checked, msg: $("#giftMsg").value.trim() },
    notes: $("#cNote").value.trim()
  };
  const msg = orderMessage(o);
  const url = `https://wa.me/${CONFIG.WHATSAPP}?text=${encodeURIComponent(msg)}`;
  lastOrder = o; lastURL = url;

  window.open(url, "_blank", "noopener");
  const sent = $("#sentPanel"); sent.hidden = false;
  $("#waAgain").href = url;
  $("#logNote").hidden = false;
  btn.disabled = false;
  btn.innerHTML = `<svg class="i" aria-hidden="true"><use href="#i-wa"/></svg>Send again on WhatsApp`;
  try { await placeOrder(o); $("#logNote").textContent = "Saved to our order log — we'll follow up."; }
  catch { $("#logNote").textContent = "Saved on this device — send the WhatsApp message to confirm."; }
  sent.scrollIntoView({ behavior: REDUCE ? "auto" : "smooth", block: "nearest" });
  toast("WhatsApp opened with your order");
}

/* ── gallery + reviews ─────────────────────────────────────────────────── */
function renderGallery() {
  if (!S.gallery.length) return;
  $("#gallery").hidden = false;
  $("#gal").innerHTML = S.gallery.map((g, i) => `
    <figure data-gal="${i}">
      <img src="${esc(g.url)}" alt="${esc(g.caption || "Hola Brownie")}" loading="lazy" decoding="async" onerror="this.src='${FALLBACK}'">
      ${g.caption ? `<figcaption>${esc(g.caption)}</figcaption>` : ""}
    </figure>`).join("");
}
function lightbox(i) {
  S.galIndex = (i + S.gallery.length) % S.gallery.length;
  const g = S.gallery[S.galIndex];
  $("#lbImg").src = g.url; $("#lbImg").alt = g.caption || "";
  $("#lbCap").textContent = g.caption || "";
  open("#lightbox");
}
function renderReviews() {
  if (!S.testimonials.length) return;
  $("#reviewsSec").hidden = false;
  $("#reviews").innerHTML = S.testimonials.map(t => `
    <article>
      <p class="stars" aria-label="${t.rating || 5} out of 5">${"★".repeat(t.rating || 5)}</p>
      <p>${esc(t.text)}</p>
      <footer><b>${esc(t.name)}</b>${t.role ? " · " + esc(t.role) : ""}</footer>
    </article>`).join("");
}

/* ── search ────────────────────────────────────────────────────────────── */
function runSearch(q) {
  const term = q.trim().toLowerCase();
  const rows = !term ? S.products.slice(0, 6) : S.products.filter(p =>
    `${p.name} ${p.category} ${p.tag || ""} ${p.desc || ""} ${(p.ingredients || []).join(" ")}`.toLowerCase().includes(term));
  $("#searchResults").innerHTML = rows.length ? `<div class="sres">${rows.map(p => `
    <a href="#menu" data-goto="${esc(p.id)}">
      <img src="${esc(p.img || FALLBACK)}" alt="">
      <span><b>${esc(p.name)}</b><small>${esc(p.category)} · ${money(p.price)}</small></span>
    </a>`).join("")}</div>` : `<p class="cart-empty">No match for “${esc(q)}”.</p>`;
}

/* ── legal pages ───────────────────────────────────────────────────────── */
const PAGES = {
  help: ["Contact & help", `<p>We're a small kitchen in Mangaluru. The fastest way to reach us is WhatsApp — we usually reply within a couple of hours during opening hours.</p>
    <h3>WhatsApp</h3><p><a href="https://wa.me/917902770041">+91 79027 70041</a></p>
    <h3>Email</h3><p><a href="mailto:holabrowniemglr@gmail.com">holabrowniemglr@gmail.com</a></p>
    <h3>Instagram</h3><p><a href="https://www.instagram.com/holabrownie_mangalore/" target="_blank" rel="noopener">@holabrownie_mangalore</a></p>
    <h3>Opening hours</h3><p>Every day, 9:00 – 21:00.</p>`],
  refund: ["Cancellation & refunds", `<p>Nothing is charged on this website. Your order is a request until we confirm it on WhatsApp.</p>
    <h3>Cancelling</h3><p>Message us before we start baking — usually up to 3 hours before your slot. Pre-orders can be cancelled up to 24 hours ahead.</p>
    <h3>If something's wrong</h3><p>Send us a photo within 24 hours of delivery and we'll replace the item or refund the value, whichever you prefer.</p>`],
  shipping: ["Delivery", `<p>We deliver across Mangaluru city and nearby areas. A flat ${CONFIG.CURRENCY}${CONFIG.DELIVERY} applies, free over ${CONFIG.CURRENCY}${CONFIG.FREE_OVER}.</p>
    <h3>Slots</h3><p>Morning 9–12, afternoon 12–4, evening 4–8. Pick one at checkout.</p>
    <h3>Pre-orders</h3><p>You can order up to a week ahead — handy for birthdays and gifting.</p>`],
  privacy: ["Privacy", `<p>We keep this simple. Your name, phone and address are used only to deliver your order and follow up on it.</p>
    <h3>What's stored</h3><p>Your bag and saved treats live in your own browser storage. Order requests are kept in our order log. We don't sell or share your details.</p>`],
  terms: ["Terms", `<p>By ordering you agree that the order is a request until we confirm it on WhatsApp, and that prices and delivery fees are confirmed in that conversation.</p>
    <h3>Allergens</h3><p>Our kitchen handles milk, gluten, egg and nuts. Tell us about allergies before ordering.</p>`]
};
function openPage(key) {
  const p = PAGES[key]; if (!p) return;
  $("#pageTitle").textContent = p[0];
  $("#pageBody").innerHTML = p[1];
  open("#page");
}

/* ── install prompt ────────────────────────────────────────────────────── */
let deferred = null;
const standalone = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
const iOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
function showInstall(ios) {
  if (standalone() || read("install_no", false)) return;
  $("#installText").textContent = ios
    ? "Tap the Share button, then “Add to Home Screen”."
    : "Open it like an app — menu, saved treats and your bag, one tap away.";
  $("#installGo").textContent = ios ? "Got it" : "Install";
  $("#installGo").dataset.ios = ios ? "1" : "";
  const el = $("#installPop");
  el.hidden = false;
  clearTimeout(el._t);
  el._t = setTimeout(() => { el.hidden = true; write("install_no", true); }, 16000);
}
addEventListener("beforeinstallprompt", e => {
  e.preventDefault(); deferred = e; showInstall(false);
});
addEventListener("appinstalled", () => { $("#installPop").hidden = true; toast("Installed. See you on the home screen."); });

/* ── events ────────────────────────────────────────────────────────────── */
document.addEventListener("click", async e => {
  const t = e.target;
  const hit = sel => t.closest(sel);

  const add_ = hit("[data-add]");      if (add_) return add(add_.dataset.add);
  const inc  = hit("[data-inc]");      if (inc)  return step(inc.dataset.inc, 1);
  const dec  = hit("[data-dec]");      if (dec)  return step(dec.dataset.dec, -1);
  const rm   = hit("[data-rm]");       if (rm)   { S.cart = S.cart.filter(x => x.id !== rm.dataset.rm); save(); renderMenu(); renderCart(); return; }
  const rw   = hit("[data-rmwish]");   if (rw)   { S.wish = S.wish.filter(x => x !== rw.dataset.rmwish); save(); renderWish(); renderMenu(); return; }
  const wish = hit("[data-wish]");
  if (wish) {
    const id = wish.dataset.wish;
    S.wish = S.wish.includes(id) ? S.wish.filter(x => x !== id) : [...S.wish, id];
    save(); renderWish(); renderMenu();
    if ($("#pvSheet").open) preview(id);
    return toast(S.wish.includes(id) ? "Saved" : "Removed from saved");
  }
  const op = hit("[data-open]");  if (op)  return preview(op.dataset.open);
  const cat = hit("[data-cat]");  if (cat) { S.cat = cat.dataset.cat; renderFilters(); renderMenu(); return; }
  const occ = hit("[data-occ]");  if (occ) { S.occ = occ.dataset.occ; renderFilters(); renderMenu(); return; }
  const gal = hit("[data-gal]");  if (gal) return lightbox(Number(gal.dataset.gal));
  const go = hit("[data-goto]");
  if (go) { close("#searchSheet"); setTimeout(() => preview(go.dataset.goto), 120); return; }

  if (hit("[data-close]") || t.classList.contains("bd2")) { const d = t.closest("dialog"); if (d) d.close(); return; }

  const id = t.id || t.closest("button")?.id;
  switch (id) {
    case "cartBtn": case "tabCart": case "bagbar": open("#cartSheet"); return;
    case "wishBtn": case "tabWish": case "wishLink": renderWish(); open("#wishSheet"); return;
    case "searchBtn": case "mSearch": open("#searchSheet"); setTimeout(() => $("#searchInput").focus(), 60); $("#mnav").hidden = true; return;
    case "checkoutBtn": close("#cartSheet"); setTimeout(() => open("#orderSheet"), 120); return;
    case "applyCoupon": return applyCoupon();
    case "copyMsg":
      try { await navigator.clipboard.writeText(orderMessage(lastOrder || {})); toast("Message copied"); }
      catch { toast("Select and copy from WhatsApp"); }
      return;
    case "clearAfter": S.cart = []; S.coupon = null; save(); renderMenu(); renderCart(); close("#orderSheet"); toast("Bag cleared"); return;
    case "lbPrev": return lightbox(S.galIndex - 1);
    case "lbNext": return lightbox(S.galIndex + 1);
    case "installGo":
      if ($("#installGo").dataset.ios) { $("#installPop").hidden = true; write("install_no", true); return; }
      if (deferred) { deferred.prompt(); await deferred.userChoice; deferred = null; }
      $("#installPop").hidden = true; write("install_no", true); return;
    case "installNo": $("#installPop").hidden = true; write("install_no", true); return;
    case "clubInstall": showInstall(iOS()); $("#installPop").hidden = false; return;
    case "themeBtn": case "mTheme": return setTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark");
    case "burger": {
      const nav = $("#mnav"), open_ = nav.hidden;
      nav.hidden = !open_;
      $("#burger").setAttribute("aria-expanded", String(open_));
      return;
    }
  }
  const link = hit(".mnav a"); if (link) { $("#mnav").hidden = true; $("#burger").setAttribute("aria-expanded", "false"); }
});

/* filters + search */
["input", "change"].forEach(ev => document.addEventListener(ev, e => {
  if (e.target.id === "menuSearch" || e.target.id === "menuSearchM") {
    S.q = e.target.value;
    const other = e.target.id === "menuSearch" ? "#menuSearchM" : "#menuSearch";
    if ($(other)) $(other).value = S.q;
    renderMenu();
  }
  if (e.target.id === "sortSel") { S.sort = e.target.value; renderMenu(); }
  if (e.target.id === "searchInput") runSearch(e.target.value);
}));

/* order form */
document.addEventListener("change", e => { if (e.target.id === "giftOn") $("#giftBox").hidden = !e.target.checked; });
$("#orderForm").addEventListener("submit", submitOrder);

/* theme */
function setTheme(v) {
  document.documentElement.dataset.theme = v;
  write("theme", v);
  const txt = $("#mThemeTxt"); if (txt) txt.textContent = v === "dark" ? "Light theme" : "Dark theme";
}
setTheme(read("theme", matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"));

/* sticky header + scroll spy */
const bar = $("#topbar");
let raf;
addEventListener("scroll", () => {
  if (raf) return;
  raf = requestAnimationFrame(() => { bar.classList.toggle("solid", scrollY > 24); raf = null; });
}, { passive: true });

const spySections = $$("main section[id]");
const navLinks = $$('[data-spy]');
const spy = new IntersectionObserver(entries => {
  entries.forEach(en => {
    if (!en.isIntersecting) return;
    const id = en.target.id;
    navLinks.forEach(a => a.classList.toggle("on", a.dataset.spy === id));
    $$(".tabbar a").forEach(a => a.classList.toggle("on", a.dataset.spy === id));
  });
}, { rootMargin: "-45% 0px -50% 0px" });
spySections.forEach(s => spy.observe(s));

/* keyboard */
addEventListener("keydown", e => {
  if (e.key === "Escape") { $("#mnav").hidden = true; }
  if ($("#lightbox").open) {
    if (e.key === "ArrowRight") lightbox(S.galIndex + 1);
    if (e.key === "ArrowLeft") lightbox(S.galIndex - 1);
  }
  if (e.key === "/" && !/input|textarea|select/i.test(document.activeElement.tagName)) {
    e.preventDefault(); open("#searchSheet"); setTimeout(() => $("#searchInput").focus(), 60);
  }
});

/* hash routes */
function route() {
  const h = location.hash;
  if (h.startsWith("#/")) { openPage(h.slice(2)); history.replaceState(null, "", location.pathname + location.search); }
}
addEventListener("hashchange", route);

/* newsletter */
$("#newsForm").addEventListener("submit", async e => {
  e.preventDefault();
  const email = $("#newsEmail").value.trim();
  if (!/^\S+@\S+\.\S+$/.test(email)) { $("#newsMsg").textContent = "That email looks off."; return; }
  $("#newsBtn").disabled = true;
  try {
    await fetch(CONFIG.NEWSLETTER_ENDPOINT, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }) });
    $("#newsMsg").textContent = "You're on the list.";
    $("#newsForm").reset();
  } catch { $("#newsMsg").textContent = "Couldn't reach the list — try again later."; }
  $("#newsBtn").disabled = false;
});

/* ── boot ──────────────────────────────────────────────────────────────── */
async function load() {
  const [products, categories, settings, gallery, testimonials] = await Promise.all([
    list("products"), list("categories"), list("settings"), list("gallery"), list("testimonials")
  ]);
  S.products = (products || []).filter(p => p.active !== false).sort((a, b) => (a.sort || 0) - (b.sort || 0));
  S.categories = (categories || []).slice().sort((a, b) => (a.sort || 0) - (b.sort || 0));
  if (settings && settings.heroTitle) S.settings = settings;
  S.gallery = gallery || [];
  S.testimonials = (testimonials || []).filter(t => t.active !== false);
  S.cart = S.cart.filter(l => S.products.some(p => p.id === l.id && !p.sold_out));
  applySettings(); renderFilters(); renderMenu(); renderCart(); renderWish(); renderGallery(); renderReviews();
}
load().then(route);
subscribe(() => load().catch(() => {}));

if ("serviceWorker" in navigator) {
  addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
}
})();
