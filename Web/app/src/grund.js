"use strict";

const $ = (id) => document.getElementById(id);
const MM_TILL_PX = 96 / 25.4;
const TILLSTANDSNYCKEL = "talkort-state-v2";
const MANUSNYCKEL = "talkort-manus-v2";
const GAMLA_NYCKLAR = ["talkort-edited-deck-v1", "talkort-state"];
const VAR_NUMMER = "\uE000";
const VAR_TALARE = "\uE001";
const STANDARD_TALHASTIGHET = 140;

const STANDARDINSTALLNINGAR = {
  cols: 3, rows: 3, marginX: 8, marginY: 8, gapX: 2, gapY: 2, padding: 5,
  textScale: 1,
  speakerMode: false, speakerCards: true, speakerTextMode: "both", speakers: [], speakerArchive: {},
  numberFormat: `Kort ${VAR_NUMMER}`, numberStyles: [], numberFormatCustom: false, numberFormatMemory: null, numberSize: 9, variableOrder: ["nummer", "talare"], numberPos: "tr",
  outlineColor: "#091726", outlineWidth: 0.4, bgColor: "#ffffff",
  cardImage: "", imageFit: "cover", imageScale: 100, imageX: 50, imageY: 50, imageOpacity: 0, imageMirrorX: false, imageMirrorY: false,
  backEnabled: false, backOutlineColor: "#091726", backOutlineWidth: 0.4, backColor: "#ffffff",
  backImage: "", backImageFit: "cover", backImageScale: 100, backImageX: 50, backImageY: 50, backImageOpacity: 0, backImageMirrorX: false, backImageMirrorY: false,
  recentFonts: ["Inter", "Roboto", "Lora", "Merriweather", "Montserrat"],
  talkSpeed: STANDARD_TALHASTIGHET,
  zoom: 0.7
};
const KONTROLLIDN = [
  "cols", "rows", "marginX", "marginY", "gapX", "gapY", "padding",
  "speakerMode", "speakerCards", "speakerTextMode", "numberPos",
  "outlineColor", "outlineWidth", "bgColor", "imageFit", "imageScale", "imageX", "imageY", "imageOpacity", "imageMirrorX", "imageMirrorY",
  "backEnabled", "backOutlineColor", "backOutlineWidth", "backColor", "backImageFit", "backImageScale", "backImageX", "backImageY", "backImageOpacity", "backImageMirrorX", "backImageMirrorY"
];

let tillstand = structuredClone(STANDARDINSTALLNINGAR);

function begransa(varde, minsta, storsta) {
  const tal = Number(varde);
  return Number.isFinite(tal) ? Math.max(minsta, Math.min(storsta, tal)) : minsta;
}
function avrunda(tal, decimaler = 3) { const f = 10 ** decimaler; return Math.round(tal * f) / f; }
function sakerText(varde) {
  return String(varde).replace(/[&<>"']/g, (t) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[t]);
}
function raknaOrd(text) { return String(text || "").trim().split(/\s+/).filter(Boolean).length; }
function svgIkon(vagar) { return `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${vagar}</svg>`; }

function normaliseraFarg(varde) {
  const text = String(varde || "").trim().toLowerCase();
  if (!text || text === "transparent" || text === "none" || /^rgba\(.*,\s*0\)$/.test(text)) return "";
  const hex = text.match(/^#([0-9a-f]{6})$/);
  if (hex) return `#${hex[1]}`;
  const kort = text.match(/^#([0-9a-f]{3})$/);
  if (kort) return `#${kort[1].split("").map((x) => x + x).join("")}`;
  const rgb = text.match(/rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/);
  if (rgb) return `#${rgb.slice(1, 4).map((n) => Math.min(255, Number(n)).toString(16).padStart(2, "0")).join("")}`;
  if (/^[a-z]+$/.test(text)) {
    const prov = document.createElement("span");
    prov.style.color = text;
    if (!prov.style.color) return "";
    document.body.appendChild(prov);
    const losad = getComputedStyle(prov).color;
    prov.remove();
    return normaliseraFarg(losad);
  }
  return "";
}
function rgbaFranHex(hex, alfa) {
  const f = normaliseraFarg(hex) || "#bfc5cc";
  return `rgba(${parseInt(f.slice(1, 3), 16)}, ${parseInt(f.slice(3, 5), 16)}, ${parseInt(f.slice(5, 7), 16)}, ${alfa})`;
}

function normaliseraTillstand(indata) {
  const n = { ...structuredClone(STANDARDINSTALLNINGAR), ...(indata && typeof indata === "object" ? indata : {}) };
  if (indata && !("numberFormat" in indata) && "showNumbers" in indata) {
    n.numberFormat = indata.showNumbers === false ? "" : `${indata.numberPrefix ?? ""}${VAR_NUMMER}${indata.numberSuffix ?? ""}`;
  }
  if (indata && !("backEnabled" in indata) && indata.backMode) n.backEnabled = indata.backMode !== "none";
  n.cols = Math.round(begransa(n.cols, 1, 10));
  n.rows = Math.round(begransa(n.rows, 1, 12));
  for (const [k, max] of [["marginX", 70], ["marginY", 100], ["gapX", 30], ["gapY", 30], ["padding", 20]]) n[k] = begransa(n[k], 0, max);
  n.textScale = begransa(n.textScale, 0.05, 20);
  n.outlineWidth = begransa(n.outlineWidth, 0, 3);
  n.backOutlineWidth = begransa(n.backOutlineWidth, 0, 3);
  for (const p of ["image", "backImage"]) {
    n[`${p}Scale`] = Math.round(begransa(n[`${p}Scale`], 10, 500));
    n[`${p}X`] = begransa(n[`${p}X`], 0, 100);
    n[`${p}Y`] = begransa(n[`${p}Y`], 0, 100);
    n[`${p}Opacity`] = Math.round(begransa(n[`${p}Opacity`], 0, 100));
    if (!["cover", "contain"].includes(n[`${p}Fit`])) n[`${p}Fit`] = "cover";
  }
  n.zoom = begransa(n.zoom, 0.25, 1.5);
  n.numberSize = avrunda(begransa(n.numberSize, 6, 20), 1);
  n.talkSpeed = Math.round(begransa(n.talkSpeed, 40, 400));
  if (!["tr", "tl", "br", "bl"].includes(n.numberPos)) n.numberPos = "tr";
  if (!["own", "previous", "both", "none"].includes(n.speakerTextMode)) n.speakerTextMode = "both";
  for (const k of ["numberFormatCustom", "speakerMode", "speakerCards", "backEnabled", "imageMirrorX", "imageMirrorY", "backImageMirrorX", "backImageMirrorY"]) n[k] = Boolean(n[k]);
  for (const k of ["outlineColor", "bgColor", "backOutlineColor", "backColor"]) n[k] = normaliseraFarg(n[k]) || STANDARDINSTALLNINGAR[k];
  for (const k of ["cardImage", "backImage"]) if (typeof n[k] !== "string") n[k] = "";
  n.numberFormat = String(n.numberFormat ?? "").replace(/[\r\n]/g, " ").slice(0, 120);
  const stilar = Array.isArray(n.numberStyles) ? n.numberStyles : [];
  n.numberStyles = [...n.numberFormat].map((_, i) => normaliseraNummerstil(stilar[i] ?? stilar[stilar.length - 1]));
  if (!Array.isArray(n.variableOrder) || n.variableOrder.length !== 2 || !n.variableOrder.includes("nummer") || !n.variableOrder.includes("talare")) n.variableOrder = ["nummer", "talare"];
  if (!Array.isArray(n.recentFonts)) n.recentFonts = [...STANDARDINSTALLNINGAR.recentFonts];
  n.recentFonts = [...new Set(n.recentFonts.map(String))].slice(0, 5);
  if (!n.speakerArchive || typeof n.speakerArchive !== "object") n.speakerArchive = {};
  const sedda = new Set();
  n.speakers = (Array.isArray(n.speakers) ? n.speakers : []).map((t) => {
    const farg = normaliseraFarg(t?.color || t?.sourceColor || "");
    const id = t?.id === "tom" ? "tom" : (farg ? `farg-${farg.slice(1)}` : "");
    return { id, color: id === "tom" ? "" : farg, name: String(t?.name || "").slice(0, 100), parentId: String(t?.parentId || ""), hidden: Boolean(t?.hidden) };
  }).filter((t) => t.id && !sedda.has(t.id) && sedda.add(t.id));
  const ids = new Set(n.speakers.map((t) => t.id));
  for (const t of n.speakers) {
    const foralder = n.speakers.find((p) => p.id === t.parentId);
    if (!ids.has(t.parentId) || t.parentId === t.id || foralder?.parentId) t.parentId = "";
  }
  for (const gammal of ["minFont", "autoBreak", "preferSpeaker", "shrinkText", "keepParagraphs", "showNumbers", "showSpeakerName", "numberPrefix", "numberSuffix", "speakerNamePrefix", "speakerNameSuffix", "backMode", "duplex", "bgImage", "sourceHtml"]) delete n[gammal];
  return n;
}

const NUMMERSTIL = { b: true, i: false, u: false, s: false, font: "", pt: null, color: "", hl: "" };
function normaliseraNummerstil(stil) {
  if (!stil || typeof stil !== "object") return { ...NUMMERSTIL };
  const pt = Number(stil.pt);
  return {
    b: Boolean(stil.b), i: Boolean(stil.i), u: Boolean(stil.u), s: Boolean(stil.s),
    font: typeof stil.font === "string" ? stil.font.slice(0, 80) : "",
    pt: stil.pt === null || stil.pt === undefined || !Number.isFinite(pt) ? null : begransa(pt, 0.5, 200),
    color: normaliseraFarg(stil.color), hl: normaliseraFarg(stil.hl)
  };
}

function hamtaLagradData(nyckel) { try { return localStorage.getItem(nyckel); } catch { return null; } }
let sparfelVisades = 0;
function sparaLagradData(nyckel, varde) {
  try { localStorage.setItem(nyckel, varde); } catch {
    if (Date.now() - sparfelVisades > 15000) {
      sparfelVisades = Date.now();
      avisering("Kunde inte spara automatiskt. Spara projektet som fil via Projekt → Spara projekt.");
    }
  }
}
function taBortLagradData(nyckel) { try { localStorage.removeItem(nyckel); } catch { } }
function sparaTillstand() { sparaLagradData(TILLSTANDSNYCKEL, JSON.stringify(tillstand)); }
let manusSparTimer = null;
function sparaManus(direkt = false) {
  clearTimeout(manusSparTimer);
  const spara = () => sparaLagradData(MANUSNYCKEL, $("source").innerHTML);
  if (direkt) spara(); else manusSparTimer = setTimeout(spara, 350);
}

let aviseringTimer = null;
function avisering(meddelande) {
  const element = $("toast");
  if (!element) return;
  element.textContent = meddelande;
  element.classList.add("show");
  clearTimeout(aviseringTimer);
  aviseringTimer = setTimeout(() => element.classList.remove("show"), Math.max(2300, meddelande.length * 60));
}

let dialogLosare = null;
let dialogForraFokus = null;
function fragaVal({ rubrik, meddelande = "", knappar }) {
  if (dialogLosare) avslutaDialog(null);
  $("confirmTitle").textContent = rubrik;
  $("confirmMessage").textContent = meddelande;
  const rad = $("confirmActions");
  rad.replaceChildren(...knappar.map((k) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = `btn ${k.stil || "secondary"}`;
    b.innerHTML = `${k.ikon ? svgIkon(k.ikon) : ""}<span>${sakerText(k.etikett)}</span>`;
    b.addEventListener("click", () => avslutaDialog(k.varde));
    return b;
  }));
  dialogForraFokus = document.activeElement;
  $("confirmModal").classList.remove("hidden");
  $("confirmModal").setAttribute("aria-hidden", "false");
  rad.querySelector("button")?.focus();
  return new Promise((los) => { dialogLosare = los; });
}
function avslutaDialog(varde) {
  if (!dialogLosare) return;
  $("confirmModal").classList.add("hidden");
  $("confirmModal").setAttribute("aria-hidden", "true");
  const los = dialogLosare;
  dialogLosare = null;
  los(varde ?? null);
  dialogForraFokus?.focus?.();
  dialogForraFokus = null;
}
async function fragaBekraftelse(rubrik, meddelande, godta = "Bekräfta", destruktiv = false) {
  const svar = await fragaVal({ rubrik, meddelande, knappar: [
    { etikett: "Avbryt", varde: null },
    { etikett: godta, varde: true, stil: destruktiv ? "danger" : "primary" }
  ] });
  return svar === true;
}
function kopplaDialog() {
  $("confirmModal").addEventListener("click", (h) => { if (h.target === $("confirmModal")) avslutaDialog(null); });
  document.addEventListener("keydown", (h) => {
    if (!dialogLosare) return;
    if (h.key === "Escape") { h.preventDefault(); h.stopImmediatePropagation(); avslutaDialog(null); }
  }, true);
}

function oppnaModal(id) { $(id).classList.remove("hidden"); $(id).setAttribute("aria-hidden", "false"); }
function stangModal(id) { $(id).classList.add("hidden"); $(id).setAttribute("aria-hidden", "true"); }
function arOppen(id) { return !$(id).classList.contains("hidden"); }
function klick(id, funktion) {
  $(id)?.addEventListener("click", async (h) => {
    h.preventDefault();
    try { await funktion(h); } catch (fel) { console.error(fel); avisering("Åtgärden kunde inte genomföras."); }
  });
}
