"use strict";

const KATEGORIER = ["Sans serif", "Serif", "Display", "Handskrift", "Monospace"];
const typsnittPerNamn = new Map(GOOGLE_FONTS.map((f) => [f[0].toLowerCase(), f]));
const laddadeTypsnitt = new Set(["inter"]);

function googleTypsnitt(namn) { return typsnittPerNamn.get(String(namn || "").toLowerCase()) || null; }
function typsnittsadress(post, text = "") {
  const familj = encodeURIComponent(post[0]).replace(/%20/g, "+");
  return `https://fonts.googleapis.com/css2?family=${familj}:ital,wght@${post[2]}&display=swap${text ? `&text=${encodeURIComponent(text)}` : ""}`;
}
function laggTillLank(href) {
  const lank = document.createElement("link");
  lank.rel = "stylesheet";
  lank.href = href;
  document.head.appendChild(lank);
}
function laddaTypsnitt(namn) {
  const post = googleTypsnitt(namn);
  if (!post || laddadeTypsnitt.has(post[0].toLowerCase())) return;
  laddadeTypsnitt.add(post[0].toLowerCase());
  laggTillLank(typsnittsadress(post));
}
function typsnittIManus() {
  const ord = new Map();
  for (const block of hamtaBlock($("source"))) {
    if (arKortbrytning(block)) continue;
    for (const seg of lasSegment(block)) {
      if (seg.typ !== "text" || !seg.text.trim()) continue;
      const namn = seg.stil.font || STANDARD_TYPSNITT;
      ord.set(namn, (ord.get(namn) || 0) + raknaOrd(seg.text));
    }
  }
  return [...ord.entries()].sort((a, b) => b[1] - a[1]).map(([namn]) => namn);
}
function laddaTypsnittIManus() {
  for (const namn of typsnittIManus()) laddaTypsnitt(namn);
  for (const stil of tillstand.numberStyles) if (stil.font) laddaTypsnitt(stil.font);
}

function losTypsnittVidInklistring(lov) {
  const kanda = new Map();
  const perStorlek = new Map();
  const storlek = (l) => avrunda(l.stil.pt ?? standardstorlek({ tagName: l.tagg }), 2);
  for (const l of lov) {
    const post = googleTypsnitt(l.stil.font);
    if (post) l.stil.font = post[0];
    if (!post || !l.text.trim()) continue;
    const antal = raknaOrd(l.text);
    kanda.set(post[0], (kanda.get(post[0]) || 0) + antal);
    const nyckel = storlek(l);
    if (!perStorlek.has(nyckel)) perStorlek.set(nyckel, new Map());
    perStorlek.get(nyckel).set(post[0], (perStorlek.get(nyckel).get(post[0]) || 0) + antal);
  }
  if (!kanda.size) return;
  const flest = (karta) => [...karta.entries()].sort((a, b) => b[1] - a[1])[0][0];
  for (const l of lov) {
    if (!l.stil.font || googleTypsnitt(l.stil.font)) continue;
    const iSammaStorlek = perStorlek.get(storlek(l));
    l.stil.font = iSammaStorlek ? flest(iSammaStorlek) : flest(kanda);
  }
  for (const l of lov) if (l.stil.font.toLowerCase() === STANDARD_TYPSNITT.toLowerCase()) l.stil.font = "";
}

function menyRad(namn, sektion, valt) {
  const knapp = document.createElement("button");
  knapp.type = "button";
  knapp.className = "menu-item";
  knapp.dataset.font = namn;
  knapp.setAttribute("role", "menuitemradio");
  knapp.setAttribute("aria-checked", String(namn === valt));
  knapp.style.fontFamily = fontStack(namn);
  knapp.textContent = namn;
  knapp.addEventListener("click", () => valjTypsnitt(namn, { franMeny: sektion }));
  return knapp;
}
function ritaTypsnittsmeny() {
  const meny = $("fontMenu");
  const valt = markeringslage()?.font ?? null;
  const delar = [];
  const sektion = (namn, rubrik, lista) => {
    if (!lista.length) return;
    const grupp = document.createElement("div");
    grupp.dataset.sektion = namn;
    grupp.innerHTML = `<div class="menu-heading">${rubrik}</div>`;
    for (const typsnitt of lista) { laddaTypsnitt(typsnitt); grupp.appendChild(menyRad(typsnitt, namn, valt)); }
    delar.push(grupp);
  };
  sektion("aktuellt", "Aktuellt", typsnittIManus());
  sektion("senaste", "Senaste", tillstand.recentFonts);
  const avdelare = document.createElement("div");
  avdelare.className = "menu-divider";
  const mer = document.createElement("button");
  mer.type = "button";
  mer.id = "fontMore";
  mer.className = "menu-item menu-more";
  mer.textContent = "Visa fler";
  mer.addEventListener("click", oppnaTypsnittskatalog);
  meny.replaceChildren(...delar, avdelare, mer);
}
function stangTypsnittsmeny() {
  $("fontMenu").classList.add("hidden");
  $("fontButton").setAttribute("aria-expanded", "false");
}
function vaxlaTypsnittsmeny() {
  const oppen = !$("fontMenu").classList.contains("hidden");
  if (oppen) { stangTypsnittsmeny(); return; }
  stangFargvaljare();
  ritaTypsnittsmeny();
  $("fontMenu").classList.remove("hidden");
  $("fontButton").setAttribute("aria-expanded", "true");
}
function valjTypsnitt(namn) {
  laddaTypsnitt(namn);
  tillstand.recentFonts = [namn, ...tillstand.recentFonts.filter((x) => x !== namn)].slice(0, 5);
  sparaTillstand();
  stangTypsnittsmeny();
  stangModal("fontModal");
  formateraInline({ font: namn });
  ritaTypsnittsmeny();
}

let katalogKategori = -1;
let forhandsObservator = null;
let vantandeForhandsvisningar = [];
function hamtaForhandsvisningar() {
  const poster = vantandeForhandsvisningar;
  vantandeForhandsvisningar = [];
  if (!poster.length) return;
  const familjer = poster.map((p) => `family=${encodeURIComponent(p[0]).replace(/%20/g, "+")}:ital,wght@${p[2].split(";")[0]}`).join("&");
  const tecken = [...new Set(poster.map((p) => p[0]).join(""))].join("");
  laggTillLank(`https://fonts.googleapis.com/css2?${familjer}&display=swap&text=${encodeURIComponent(tecken)}`);
}
function byggKatalog() {
  const lista = $("fontList");
  if (lista.childElementCount) return;
  forhandsObservator = new IntersectionObserver((poster) => {
    for (const post of poster) {
      if (!post.isIntersecting) continue;
      const rad = post.target;
      forhandsObservator.unobserve(rad);
      const typsnitt = googleTypsnitt(rad.dataset.font);
      if (!laddadeTypsnitt.has(typsnitt[0].toLowerCase())) {
        if (!vantandeForhandsvisningar.length) setTimeout(hamtaForhandsvisningar, 150);
        vantandeForhandsvisningar.push(typsnitt);
      }
      rad.querySelector(".font-sample").style.fontFamily = fontStack(typsnitt[0]);
    }
  }, { root: lista, rootMargin: "200px" });
  const fragment = document.createDocumentFragment();
  for (const [namn, kategori] of GOOGLE_FONTS) {
    const rad = document.createElement("button");
    rad.type = "button";
    rad.className = "font-row";
    rad.dataset.font = namn;
    rad.dataset.kategori = String(kategori);
    rad.setAttribute("role", "option");
    rad.innerHTML = `<span class="font-sample">${sakerText(namn)}</span><small>${KATEGORIER[kategori]}</small>`;
    rad.addEventListener("click", () => valjTypsnitt(namn));
    fragment.appendChild(rad);
    forhandsObservator.observe(rad);
  }
  lista.appendChild(fragment);
  const kategorier = $("fontCategories");
  kategorier.replaceChildren(...["Alla", ...KATEGORIER].map((etikett, i) => {
    const b = document.createElement("button");
    b.type = "button";
    b.setAttribute("role", "radio");
    b.setAttribute("aria-checked", String(i === 0));
    b.textContent = etikett;
    b.addEventListener("click", () => {
      katalogKategori = i - 1;
      for (const k of kategorier.children) k.setAttribute("aria-checked", String(k === b));
      filtreraKatalog();
    });
    return b;
  }));
}
function filtreraKatalog() {
  const sok = $("fontSearch").value.trim().toLowerCase();
  let antal = 0;
  for (const rad of $("fontList").children) {
    const visa = (!sok || rad.dataset.font.toLowerCase().includes(sok)) && (katalogKategori < 0 || Number(rad.dataset.kategori) === katalogKategori);
    rad.hidden = !visa;
    if (visa) antal++;
  }
  $("fontCount").textContent = `${antal} teckensnitt`;
}
function oppnaTypsnittskatalog() {
  stangTypsnittsmeny();
  byggKatalog();
  oppnaModal("fontModal");
  filtreraKatalog();
  $("fontSearch").focus();
}
function kopplaTypsnitt() {
  $("fontButton").addEventListener("mousedown", (h) => h.preventDefault());
  $("fontButton").addEventListener("click", vaxlaTypsnittsmeny);
  $("fontMenu").addEventListener("mousedown", (h) => h.preventDefault());
  $("fontSearch").addEventListener("input", filtreraKatalog);
  klick("closeFontModal", () => stangModal("fontModal"));
  (window.requestIdleCallback || ((f) => setTimeout(f, 1500)))(() => byggKatalog(), { timeout: 4000 });
  $("fontModal").addEventListener("click", (h) => { if (h.target === $("fontModal")) stangModal("fontModal"); });
  document.addEventListener("mousedown", (h) => { if (!h.target.closest(".font-picker")) stangTypsnittsmeny(); });
  document.fonts?.addEventListener("loadingdone", (h) => {
    const anvanda = new Set(typsnittIManus().map((n) => n.toLowerCase()));
    if (![...(h.fontfaces || [])].some((f) => anvanda.has(String(f.family).replace(/["']/g, "").toLowerCase()))) return;
    tomMatcache();
    schemalaggRitning();
  });
}
