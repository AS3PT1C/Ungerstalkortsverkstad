"use strict";

const VARIABLER = {
  nummer: { tecken: VAR_NUMMER, etikett: "Kortnummer" },
  talare: { tecken: VAR_TALARE, etikett: "Talarnamn" }
};
const VARIABEL_FOR_TECKEN = { [VAR_NUMMER]: "nummer", [VAR_TALARE]: "talare" };

function nummeretikett(nummer, talare = "") {
  return tillstand.numberFormat.replaceAll(VAR_NUMMER, String(nummer)).replaceAll(VAR_TALARE, talare).trim();
}
const FORMATBLOCK = { tagName: "P", dataset: { format: "1" } };
function nummeretikettNoder(nummer, talare = "") {
  const varde = { [VAR_NUMMER]: String(nummer), [VAR_TALARE]: talare };
  const tecken = [...tillstand.numberFormat];
  const forsta = tecken.findIndex((t) => (varde[t] ?? t).trim());
  if (forsta < 0) return [];
  let sista = tecken.length - 1;
  while (!(varde[tecken[sista]] ?? tecken[sista]).trim()) sista--;
  const bitar = [];
  for (let i = forsta; i <= sista; i++) {
    const stil = tillstand.numberStyles[i];
    const text = varde[tecken[i]] ?? tecken[i];
    const forra = bitar[bitar.length - 1];
    if (forra && lika(forra.stil, stil)) forra.text += text; else bitar.push({ text, stil });
  }
  return bitar.map((b) => {
    const span = document.createElement("span");
    sattSpannStil(span, b.stil, FORMATBLOCK);
    span.textContent = b.text;
    return span;
  });
}
function sattFormat(text, stilar) {
  tillstand.numberFormat = text;
  tillstand.numberStyles = stilar;
}
function skapaBricka(variabel) {
  const bricka = document.createElement("span");
  bricka.className = "format-chip";
  bricka.contentEditable = "false";
  bricka.dataset.var = variabel;
  bricka.textContent = VARIABLER[variabel].etikett;
  if (variabel === "talare" && !talarnamnTillgangligt()) {
    bricka.setAttribute("aria-disabled", "true");
    bricka.title = "Slå på talarfärger och separata kort per talare för att använda talarnamn";
  }
  bricka.addEventListener("pointerdown", (h) => borjaDraBricka(h, bricka));
  return bricka;
}
function formatblock() {
  const falt = $("numberFormat");
  let block = falt.querySelector("p");
  if (!block) { block = document.createElement("p"); falt.replaceChildren(block); }
  block.dataset.format = "1";
  return block;
}
function lasFormatFalt() {
  let text = "";
  const stilar = [];
  for (const block of hamtaBlock($("numberFormat"))) {
    block.dataset.format = "1";
    for (const seg of utanAvslutandeBr(lasSegment(block))) {
      const delar = seg.typ === "text" ? [...seg.text.replace(/[\r\n]/g, " ")] : seg.typ === "var" ? [VARIABLER[seg.var].tecken] : [];
      for (const t of delar) { text += t; stilar.push(normaliseraNummerstil(seg.stil)); }
    }
  }
  return { text, stilar };
}
function formatSegment() {
  const ut = [];
  [...tillstand.numberFormat].forEach((t, i) => {
    const stil = tillstand.numberStyles[i];
    if (VARIABEL_FOR_TECKEN[t]) ut.push({ typ: "var", var: VARIABEL_FOR_TECKEN[t], stil });
    else ut.push({ typ: "text", text: t, stil });
  });
  return ut;
}
function visaNummerformat() {
  const falt = $("numberFormat");
  falt.style.fontSize = `${tillstand.numberSize}pt`;
  const nu = lasFormatFalt();
  const samma = nu.text === tillstand.numberFormat && nu.stilar.every((s, i) => lika(s, tillstand.numberStyles[i]));
  if (!samma || !falt.contains(document.activeElement)) skrivSegment(formatblock(), formatSegment());
  visaVariabler();
}
function visaVariabler() {
  const lediga = tillstand.variableOrder.filter((v) => !tillstand.numberFormat.includes(VARIABLER[v].tecken));
  $("formatVariables").replaceChildren(...lediga.map(skapaBricka));
  $("formatVariables").hidden = !lediga.length;
  $("formatAllUsed").hidden = Boolean(lediga.length);
}
const FORMAT_UTAN_TALARE = `Kort ${VAR_NUMMER}`;
const FORMAT_MED_TALARE = `Kort ${VAR_NUMMER} - ${VAR_TALARE}`;
function synkaTalarvariabel() {
  if (!tillstand.numberFormatCustom && [FORMAT_UTAN_TALARE, FORMAT_MED_TALARE].includes(tillstand.numberFormat)) {
    const nytt = talarnamnTillgangligt() ? FORMAT_MED_TALARE : FORMAT_UTAN_TALARE;
    sattFormat(nytt, [...nytt].map(() => ({ ...(tillstand.numberStyles[0] || NUMMERSTIL) })));
    tillstand.numberFormatMemory = null;
    visaNummerformat();
    return;
  }
  const format = tillstand.numberFormat;
  const index = format.indexOf(VAR_TALARE);
  if (!talarnamnTillgangligt() && index >= 0) {
    tillstand.numberFormatMemory = { index, before: format.slice(Math.max(0, index - 2), index), after: format.slice(index + 1, index + 3), stil: tillstand.numberStyles[index] };
    const behall = [...format].map((t, i) => t !== VAR_TALARE && i).filter((i) => i !== false);
    sattFormat(behall.map((i) => format[i]).join(""), behall.map((i) => tillstand.numberStyles[i]));
  } else if (talarnamnTillgangligt() && index < 0 && tillstand.numberFormatMemory) {
    const { index: gammalt, before, after, stil } = tillstand.numberFormatMemory;
    tillstand.numberFormatMemory = null;
    const sammanhang = before + after;
    let basta = -1;
    for (let i = format.indexOf(sammanhang); i >= 0; i = format.indexOf(sammanhang, i + 1)) {
      if (basta < 0 || Math.abs(i + before.length - gammalt) < Math.abs(basta + before.length - gammalt)) basta = i;
      if (!sammanhang) break;
    }
    if (basta >= 0) {
      const plats = basta + before.length;
      const stilar = tillstand.numberStyles;
      sattFormat(format.slice(0, plats) + VAR_TALARE + format.slice(plats), [...stilar.slice(0, plats), normaliseraNummerstil(stil || stilar[plats - 1] || stilar[plats]), ...stilar.slice(plats)]);
    }
  }
  visaNummerformat();
}

function borjaDraBricka(h, bricka) {
  if (h.button !== 0) return;
  if (bricka.getAttribute("aria-disabled") === "true") return;
  h.preventDefault();
  const falt = $("numberFormat");
  const variabler = $("formatVariables");
  const start = { x: h.clientX, y: h.clientY };
  let skugga = null;
  let giltig = true;
  const flytta = (e) => {
    if (!skugga) {
      if (Math.hypot(e.clientX - start.x, e.clientY - start.y) < 4) return;
      skugga = bricka.cloneNode(true);
      skugga.classList.add("drag-ghost");
      document.body.appendChild(skugga);
      bricka.classList.add("is-placeholder");
      variabler.hidden = false;
    }
    skugga.style.left = `${e.clientX - 14}px`;
    skugga.style.top = `${e.clientY - 11}px`;
    const under = document.elementFromPoint(e.clientX, e.clientY);
    giltig = true;
    if (under && falt.contains(under)) {
      const annan = under.closest(".format-chip");
      if (annan && annan !== bricka) {
        const b = annan.getBoundingClientRect();
        annan.parentNode.insertBefore(bricka, e.clientX < b.left + b.width / 2 ? annan : annan.nextSibling);
        return;
      }
      const omrade = document.caretRangeFromPoint(e.clientX, e.clientY);
      if (omrade && falt.contains(omrade.startContainer) && !bricka.contains(omrade.startContainer)) omrade.insertNode(bricka);
      else if (under === falt) formatblock().appendChild(bricka);
    } else if (under && variabler.contains(under)) {
      const andra = [...variabler.querySelectorAll(".format-chip")].filter((x) => x !== bricka);
      const fore = andra.find((x) => { const b = x.getBoundingClientRect(); return e.clientX < b.left + b.width / 2; });
      variabler.insertBefore(bricka, fore || null);
    } else giltig = Boolean(under && (under.closest(".format-input") || under.closest(".format-variables")));
  };
  const slapp = () => {
    removeEventListener("pointermove", flytta);
    removeEventListener("pointerup", slapp);
    removeEventListener("pointercancel", slapp);
    skugga?.remove();
    bricka.classList.remove("is-placeholder");
    if (skugga && giltig) {
      if (!falt.querySelector("p")?.contains(bricka) && falt.contains(bricka)) formatblock().appendChild(bricka);
      const { text, stilar } = lasFormatFalt();
      sattFormat(text, stilar);
      const iVariabler = [...variabler.querySelectorAll(".format-chip")].map((x) => x.dataset.var);
      tillstand.variableOrder = [...iVariabler, ...tillstand.variableOrder.filter((v) => !iVariabler.includes(v))];
      tillstand.numberFormatMemory = null;
      tillstand.numberFormatCustom = true;
      installningAndrad();
    }
    visaNummerformat();
  };
  addEventListener("pointermove", flytta);
  addEventListener("pointerup", slapp);
  addEventListener("pointercancel", slapp);
}

// Webbläsaren låter inte en musmarkering sluta inuti en bricka, så den tas med som en bokstav när musen passerar dess mitt.
let markeringsmus = null;
function snappaTillBricka() {
  const sel = getSelection();
  if (!markeringsmus || !sel.rangeCount) return;
  const bricka = document.elementFromPoint(markeringsmus.clientX, markeringsmus.clientY)?.closest("#numberFormat .format-chip");
  if (!bricka) return;
  const r = bricka.getBoundingClientRect();
  const index = [...bricka.parentNode.childNodes].indexOf(bricka) + (markeringsmus.clientX > r.left + r.width / 2 ? 1 : 0);
  if (sel.focusNode !== bricka.parentNode || sel.focusOffset !== index) sel.setBaseAndExtent(sel.anchorNode, sel.anchorOffset, bricka.parentNode, index);
}
// Egen markering: webbläsarens band är lägre än variabelbrickan, så hela raden målas i ett jämnt band.
function visaFormatmarkering() {
  snappaTillBricka();
  const falt = $("numberFormat");
  const lager = $("formatMarkering");
  const sel = getSelection();
  const omrade = sel.rangeCount && !sel.isCollapsed && falt.contains(sel.anchorNode) && falt.contains(sel.focusNode) ? sel.getRangeAt(0) : null;
  for (const bricka of falt.querySelectorAll(".format-chip")) bricka.classList.toggle("is-selected", Boolean(omrade) && sel.containsNode(bricka, false));
  const rader = [];
  for (const r of omrade ? omrade.getClientRects() : []) {
    if (!r.width) continue;
    const rad = rader.find((x) => r.top < x.botten && r.bottom > x.topp);
    if (rad) Object.assign(rad, { v: Math.min(rad.v, r.left), h: Math.max(rad.h, r.right), topp: Math.min(rad.topp, r.top), botten: Math.max(rad.botten, r.bottom) });
    else rader.push({ v: r.left, h: r.right, topp: r.top, botten: r.bottom });
  }
  const bas = lager.getBoundingClientRect();
  lager.replaceChildren(...rader.map(({ v, h, topp, botten }) => {
    const hojd = Math.max(22, botten - topp);
    const band = document.createElement("div");
    band.style.cssText = `left:${v - bas.left}px;top:${(topp + botten - hojd) / 2 - bas.top}px;width:${h - v}px;height:${hojd}px`;
    return band;
  }));
}
function kopplaNumrering() {
  const falt = $("numberFormat");
  document.addEventListener("selectionchange", visaFormatmarkering);
  addEventListener("resize", visaFormatmarkering);
  falt.addEventListener("mousedown", (e) => { if (e.button === 0 && !e.target.closest(".format-chip")) markeringsmus = e; });
  document.addEventListener("mousemove", (e) => { if (markeringsmus) { markeringsmus = e; requestAnimationFrame(snappaTillBricka); } });
  document.addEventListener("mouseup", () => { markeringsmus = null; });
  falt.dataset.redigerare = "format";
  falt.addEventListener("input", () => {
    const { text, stilar } = lasFormatFalt();
    if (text !== tillstand.numberFormat) tillstand.numberFormatCustom = true;
    sattFormat(text, stilar);
    for (const t of new Set(stilar.map((s) => s.font).filter(Boolean))) laddaTypsnitt(t);
    visaVariabler();
    installningAndrad();
  });
  falt.addEventListener("focusin", () => { if (!arOppen("manusModal") && !arOppen("cardEditModal")) flyttaVerktygsrad("formatToolbarHost"); });
  falt.addEventListener("keydown", (h) => { if (h.key === "Enter") h.preventDefault(); });
  falt.addEventListener("paste", (h) => {
    h.preventDefault();
    document.execCommand("insertText", false, h.clipboardData.getData("text/plain").replace(/[\r\n]+/g, " "));
  });
  falt.addEventListener("drop", (h) => h.preventDefault());
  for (const knapp of document.querySelectorAll(".position-option")) {
    knapp.addEventListener("click", () => {
      $("numberPos").value = knapp.dataset.position;
      $("numberPos").dispatchEvent(new Event("change", { bubbles: true }));
    });
  }
}
function visaNummerposition() {
  for (const knapp of document.querySelectorAll(".position-option")) knapp.setAttribute("aria-pressed", String(knapp.dataset.position === tillstand.numberPos));
}
