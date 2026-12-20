"use strict";

const VARIABLER = {
  nummer: { tecken: VAR_NUMMER, etikett: "Kortnummer" },
  talare: { tecken: VAR_TALARE, etikett: "Talarnamn" }
};
const VARIABEL_FOR_TECKEN = { [VAR_NUMMER]: "nummer", [VAR_TALARE]: "talare" };

function nummeretikett(nummer, talare = "") {
  return tillstand.numberFormat.replaceAll(VAR_NUMMER, String(nummer)).replaceAll(VAR_TALARE, talare).trim();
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
function lasFormatFalt() {
  let text = "";
  for (const nod of $("numberFormat").childNodes) {
    if (nod.nodeType === 3) text += nod.nodeValue;
    else if (nod.dataset?.var) text += VARIABLER[nod.dataset.var].tecken;
    else if (nod.nodeName !== "BR") text += nod.textContent;
  }
  return text.replace(/[\r\n]/g, " ");
}
function visaNummerformat() {
  const falt = $("numberFormat");
  const noder = [];
  let text = "";
  for (const tecken of tillstand.numberFormat) {
    if (!VARIABEL_FOR_TECKEN[tecken]) { text += tecken; continue; }
    if (text) noder.push(document.createTextNode(text));
    text = "";
    noder.push(skapaBricka(VARIABEL_FOR_TECKEN[tecken]));
  }
  if (text) noder.push(document.createTextNode(text));
  if (document.activeElement !== falt || falt.childNodes.length !== noder.length || lasFormatFalt() !== tillstand.numberFormat) falt.replaceChildren(...noder);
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
    tillstand.numberFormat = talarnamnTillgangligt() ? FORMAT_MED_TALARE : FORMAT_UTAN_TALARE;
    tillstand.numberFormatMemory = null;
    visaNummerformat();
    return;
  }
  const format = tillstand.numberFormat;
  const index = format.indexOf(VAR_TALARE);
  if (!talarnamnTillgangligt() && index >= 0) {
    tillstand.numberFormatMemory = { index, before: format.slice(Math.max(0, index - 2), index), after: format.slice(index + 1, index + 3) };
    tillstand.numberFormat = format.replaceAll(VAR_TALARE, "");
  } else if (talarnamnTillgangligt() && index < 0 && tillstand.numberFormatMemory) {
    const { index: gammalt, before, after } = tillstand.numberFormatMemory;
    tillstand.numberFormatMemory = null;
    const sammanhang = before + after;
    let basta = -1;
    for (let i = format.indexOf(sammanhang); i >= 0; i = format.indexOf(sammanhang, i + 1)) {
      if (basta < 0 || Math.abs(i + before.length - gammalt) < Math.abs(basta + before.length - gammalt)) basta = i;
      if (!sammanhang) break;
    }
    if (basta >= 0) {
      const plats = basta + before.length;
      tillstand.numberFormat = format.slice(0, plats) + VAR_TALARE + format.slice(plats);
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
      else if (under === falt) falt.appendChild(bricka);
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
      falt.normalize();
      tillstand.numberFormat = lasFormatFalt();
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

function kopplaNumrering() {
  const falt = $("numberFormat");
  falt.addEventListener("input", () => {
    tillstand.numberFormat = lasFormatFalt();
    tillstand.numberFormatCustom = true;
    visaVariabler();
    installningAndrad();
  });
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
