// Stormcrest UI: scroll stages, pointer, estimate, colors, form. The 3D scene is optional;
// every task on the page works without it.
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const params = new URLSearchParams(location.search);
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches || params.has("reduced");
const mobileMQ = matchMedia("(max-width: 860px)");
const coarse = matchMedia("(pointer: coarse)").matches;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = t => t * t * (3 - 2 * t);
const gsapReady = () => typeof window.gsap !== "undefined";

let api = null;
const status = { webgl: false, ready: false, error: null };
window.__storm = { status, get stats() { return api ? api.stats() : null; }, get api() { return api; } };

// ---------- scroll stages (where the house sits for each section) ----------
const STAGES = {
  desktop: {
    storm:    { rotY: -0.55, explode: 0, houseX: -1.0, houseY: -0.45, scale: 0.88, camDist: 16.5, camY: 3.4 },
    layers:   { rotY: 0.55,  explode: 1, houseX: -3.5, houseY: -0.9,  scale: 0.72, camDist: 15.5, camY: 5.0 },
    colors:   { rotY: -0.85, explode: 0, houseX: 2.7,  houseY: -0.2,  scale: 0.86, camDist: 15.5, camY: 3.6 },
    estimate: { rotY: 1.25,  explode: 0, houseX: 2.7,  houseY: -0.2,  scale: 0.88,  camDist: 16,   camY: 3.2 },
    work:     { rotY: -0.25, explode: 0, houseX: -2.7, houseY: -0.2,  scale: 0.9,  camDist: 16,   camY: 3.8 },
    contact:  { rotY: -0.95, explode: 0, houseX: 2.7,  houseY: -0.2,  scale: 0.85, camDist: 16,   camY: 3.6 },
  },
  mobile: {
    storm:    { rotY: -0.55, explode: 0, houseX: 0, houseY: 2.4, scale: 0.68, camDist: 21, camY: 3.6 },
    layers:   { rotY: 0.45,  explode: 1, houseX: -0.6, houseY: 3.4, scale: 0.6,  camDist: 21, camY: 5.0 },
    colors:   { rotY: -0.85, explode: 0, houseX: 0, houseY: 3.6, scale: 0.82, camDist: 21, camY: 3.8 },
    estimate: { rotY: 1.3,   explode: 0, houseX: 0, houseY: 3.6, scale: 0.82, camDist: 21, camY: 3.6 },
    work:     { rotY: -0.25, explode: 0, houseX: 0, houseY: 3.6, scale: 0.8,  camDist: 21, camY: 3.8 },
    contact:  { rotY: -0.95, explode: 0, houseX: 0, houseY: 3.8, scale: 0.75, camDist: 21, camY: 3.8 },
  },
};
const sections = $$("[data-section]");
let areaScale = 1;

function applyScroll() {
  const vh = innerHeight;
  const set = mobileMQ.matches ? STAGES.mobile : STAGES.desktop;
  const out = { ...set.storm };
  for (let i = 1; i < sections.length; i++) {
    const top = sections[i].getBoundingClientRect().top;
    const t = smooth(clamp(1 - top / vh));
    if (t <= 0) break;
    const st = set[sections[i].dataset.section];
    for (const k in out) out[k] += (st[k] - out[k]) * t;
  }
  out.scale *= areaScale;
  if (api) Object.assign(api.state, out);
  document.documentElement.classList.toggle("scrolled", scrollY > 40);
  return out;
}

// ---------- boot the 3D ----------
function hasWebGL() {
  if (params.has("nowebgl")) return false;
  try { const c = document.createElement("canvas"); return !!(c.getContext("webgl2") || c.getContext("webgl")); } catch { return false; }
}

async function boot3D() {
  if (!hasWebGL()) { status.error = "no-webgl"; return; }
  status.webgl = true;
  try {
    const { createScene } = await import("./scene.js");
    const canvas = $("[data-stage]");
    api = createScene(canvas, { reduced, mobile: mobileMQ.matches || coarse });
    applyScroll();
    api.start();
    canvas.classList.add("is-ready");
    document.documentElement.classList.add("has-3d");
    status.ready = true;
    api.onBolt(flashDom);
    wirePointer();
  } catch (err) {
    status.error = String(err && err.message || err);
    console.warn("3D scene unavailable, showing the illustration instead.", err);
  }
}

// lightning also hits the page: flash overlay + the outlined word fills in
function flashDom() {
  const f = $(".flash");
  if (gsapReady()) {
    gsap.fromTo(f, { opacity: 0 }, { opacity: 1, duration: 0.05, yoyo: true, repeat: 3, ease: "none", onComplete: () => gsap.to(f, { opacity: 0, duration: 0.3 }) });
  }
  document.documentElement.classList.add("flashing");
  setTimeout(() => document.documentElement.classList.remove("flashing"), 260);
}

// ---------- pointer ----------
const interactive = "a, button, input, select, label, textarea, .card";
function toNdc(e) { return [(e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1]; }
function wirePointer() {
  addEventListener("pointermove", e => {
    if (e.pointerType !== "mouse" || !api) return;
    const [x, y] = toNdc(e); api.setPointer(x, y);
  }, { passive: true });
  document.addEventListener("pointerleave", () => api && api.clearPointer());
  addEventListener("pointerup", e => {
    if (!api || e.target.closest(interactive)) return;
    if (e.pointerType !== "mouse" && Math.abs(e.clientY - (downY ?? e.clientY)) > 10) return; // a scroll, not a tap
    const [x, y] = toNdc(e);
    const hitRoof = api.poke(x, y);
    if (!hitRoof && !reduced) api.strike();
    if (e.pointerType !== "mouse") setTimeout(() => api.clearPointer(), 600);
  });
  let downY = null;
  addEventListener("pointerdown", e => { downY = e.clientY; }, { passive: true });
}
if (coarse) $("[data-hint-text]").textContent = "Tap the roof. Tap the sky.";

// ---------- labels that float next to the exploded layers ----------
const labels = Object.fromEntries($$("[data-label]").map(el => [el.dataset.label, el]));
function placeLabels() {
  if (!api) return;
  const st = api.stats();
  const o = clamp((st.explode - 0.55) * 3);
  if (o <= 0) { for (const el of Object.values(labels)) el.style.opacity = 0; return; }
  const a = api.anchors();
  const card = $("#layers .card").getBoundingClientRect();
  const limit = card.left > innerWidth / 2 ? card.left - 8 : innerWidth - 8;
  for (const [k, el] of Object.entries(labels)) {
    const p = a[k]; if (!p) continue;
    // flip to the left of the roof when the label would run off-screen (phones)
    const w = el.offsetWidth, flip = p.x + 30 + w > limit;
    el.classList.toggle("flip", flip);
    el.style.transform = `translate(${Math.round(flip ? p.x - 30 - w : p.x + 30)}px, ${Math.round(p.y - 12)}px)`;
    el.style.opacity = el.classList.contains("dim") ? o * 0.35 : o;
  }
}
$$("[data-layer]").forEach(li => {
  const on = () => { $$("[data-layer]").forEach(x => x.classList.toggle("is-hot", x === li)); for (const [k, el] of Object.entries(labels)) el.classList.toggle("dim", k !== li.dataset.layer); };
  const off = () => { li.classList.remove("is-hot"); for (const el of Object.values(labels)) el.classList.remove("dim"); };
  li.addEventListener("pointerenter", on); li.addEventListener("pointerleave", off);
  li.tabIndex = 0; li.addEventListener("focus", on); li.addEventListener("blur", off);
});

// ---------- frame loop for DOM sync ----------
function tick() {
  applyScroll();
  placeLabels();
  requestAnimationFrame(tick);
}

// ---------- HUD index ----------
const indexLinks = Object.fromEntries($$("[data-index-link]").map(a => [a.dataset.indexLink, a]));
const io = new IntersectionObserver(entries => {
  for (const en of entries) if (en.isIntersecting) {
    for (const a of Object.values(indexLinks)) { a.classList.remove("is-active"); a.removeAttribute("aria-current"); }
    const a = indexLinks[en.target.dataset.section]; if (a) { a.classList.add("is-active"); a.setAttribute("aria-current", "true"); }
  }
}, { rootMargin: "-45% 0px -45% 0px" });
sections.forEach(s => io.observe(s));

// ---------- colors ----------
$$("[data-swatches] button").forEach(btn => {
  btn.addEventListener("click", () => {
    $$("[data-swatches] button").forEach(b => b.setAttribute("aria-checked", String(b === btn)));
    if (api) api.setColor(btn.dataset.color);
    if (gsapReady() && !reduced) gsap.fromTo(btn.querySelector("i"), { rotate: -8 }, { rotate: 0, duration: 0.6, ease: "elastic.out(1, 0.4)" });
  });
});
$("[data-swatches]").addEventListener("keydown", e => {
  if (!["ArrowRight", "ArrowLeft", "ArrowDown", "ArrowUp"].includes(e.key)) return;
  const all = $$("[data-swatches] button"); const i = all.indexOf(document.activeElement);
  const n = all[(i + (e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : all.length - 1)) % all.length];
  n.focus(); n.click(); e.preventDefault();
});

// ---------- estimate ----------
const RATES = { arch: [4.0, 6.5], designer: [6.0, 9.0], metal: [10, 16] }; // $ per sq ft of roof, example only
const money = n => "$" + Math.round(n).toLocaleString("en-US");
const shown = { low: 0, high: 0 };
function calc(animate = true) {
  const area = +$("[data-in=area]").value, pitch = +$("[data-in=pitch]").value;
  const line = $("[data-seg] input:checked").value;
  const roof = area * 1.12 * Math.sqrt(1 + (pitch / 12) ** 2);
  const [r0, r1] = RATES[line];
  const low = Math.round(roof * r0 / 100) * 100, high = Math.round(roof * r1 / 100) * 100;
  $("[data-out=area]").textContent = area.toLocaleString("en-US") + " sq ft";
  $("[data-out=pitch]").textContent = pitch + "/12";
  $("[data-squares]").textContent = (roof / 100).toFixed(1) + " squares";
  $$("input[type=range]").forEach(i => i.style.setProperty("--fill", ((i.value - i.min) / (i.max - i.min) * 100) + "%"));
  const paint = () => { $("[data-low]").textContent = money(shown.low); $("[data-high]").textContent = money(shown.high); };
  if (animate && gsapReady() && !reduced) gsap.to(shown, { low, high, duration: 0.5, ease: "power2.out", onUpdate: paint, overwrite: true });
  else { shown.low = low; shown.high = high; paint(); }
  areaScale = 0.86 + (area - 800) / (3600 - 800) * 0.3;
  if (api) api.state.pitch = pitch;
}
$("[data-calc]").addEventListener("input", () => calc());
// while a slider is held, the card goes see-through so the roof change is visible behind it (matters on phones)
$$("[data-calc] input[type=range]").forEach(r => {
  r.addEventListener("pointerdown", () => document.documentElement.classList.add("peek"));
  addEventListener("pointerup", () => document.documentElement.classList.remove("peek"));
  r.addEventListener("blur", () => document.documentElement.classList.remove("peek"));
});
calc(false);

// ---------- storm toggle ----------
$("[data-storm-toggle]").addEventListener("click", e => {
  const btn = e.currentTarget, on = btn.getAttribute("aria-pressed") !== "true";
  btn.setAttribute("aria-pressed", String(on));
  if (api) { api.state.storm = on ? 1 : 0; api.state.autoBolt = on; }
});
if (reduced) { const t = $("[data-storm-toggle]"); t.setAttribute("aria-pressed", "false"); }

// ---------- contact form (demo: nothing is sent) ----------
$("[data-contact]").addEventListener("submit", e => {
  e.preventDefault();
  const f = e.currentTarget, err = $("[data-form-error]");
  const bad = [];
  const name = f.name.value.trim(), phone = f.phone.value.replace(/\D/g, ""), zip = f.zip.value.trim();
  f.name.setAttribute("aria-invalid", String(!name)); if (!name) bad.push("your name");
  f.phone.setAttribute("aria-invalid", String(phone.length < 10)); if (phone.length < 10) bad.push("a 10-digit phone number");
  f.zip.setAttribute("aria-invalid", String(!/^\d{5}$/.test(zip))); if (!/^\d{5}$/.test(zip)) bad.push("a 5-digit ZIP code");
  if (bad.length) { err.textContent = "Add " + bad.join(", ") + " so we can call you back."; err.hidden = false; return; }
  err.hidden = true;
  const btn = $("[data-submit]");
  btn.classList.add("is-done"); $("[data-submit-label]").textContent = "Request received";
  $("[data-form-done]").hidden = false;
  if (api && !reduced) api.strike();
});

// ---------- magnetic buttons ----------
if (!coarse && !reduced) $$("[data-magnetic]").forEach(b => {
  b.addEventListener("pointermove", e => { const r = b.getBoundingClientRect(); b.style.setProperty("--mx", ((e.clientX - r.left) / r.width - 0.5) * 10 + "px"); b.style.setProperty("--my", ((e.clientY - r.top) / r.height - 0.5) * 8 + "px"); });
  b.addEventListener("pointerleave", () => { b.style.setProperty("--mx", "0px"); b.style.setProperty("--my", "0px"); });
});

// ---------- GSAP: opening sequence + giant type parallax ----------
function intro() {
  if (!gsapReady() || reduced) return;
  gsap.registerPlugin(ScrollTrigger);
  const tl = gsap.timeline({ defaults: { ease: "expo.out" } });
  tl.from("[data-word-a]", { yPercent: 60, opacity: 0, duration: 1.4 }, 0.1)
    .from("[data-word-b]", { yPercent: -60, opacity: 0, duration: 1.4 }, 0.35)
    .from("[data-hero-copy]", { y: 24, opacity: 0, duration: 1 }, 1.2)
    .from("[data-hero-actions] > *", { y: 20, opacity: 0, duration: 0.9, stagger: 0.08 }, 1.35)
    .from(".hud-top, .hud-index, .hud-bottom", { opacity: 0, duration: 1 }, 0.9);
  const mm = gsap.matchMedia();
  mm.add("(min-width: 861px)", () => {
    gsap.to("[data-word-a]", { xPercent: -18, opacity: 0.12, ease: "none", scrollTrigger: { trigger: "#storm", start: "top top", end: "bottom top", scrub: true } });
    gsap.to("[data-word-b]", { xPercent: 18, opacity: 0.12, ease: "none", scrollTrigger: { trigger: "#storm", start: "top top", end: "bottom top", scrub: true } });
  });
  mm.add("(max-width: 860px)", () => {
    gsap.to("[data-word-a], [data-word-b]", { opacity: 0.1, ease: "none", scrollTrigger: { trigger: "#storm", start: "top top", end: "bottom top", scrub: true } });
  });
}

function whenGsap(cb, tries = 0) {
  if (gsapReady() && window.ScrollTrigger) return cb();
  if (tries > 40) return; // GSAP blocked: the page still works, just without the opening sequence
  setTimeout(() => whenGsap(cb, tries + 1), 50);
}

boot3D();
whenGsap(intro);
requestAnimationFrame(tick);
