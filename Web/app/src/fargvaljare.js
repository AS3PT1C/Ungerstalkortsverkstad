"use strict";

const FARGPALETT = [
  ["#000000", "#434343", "#666666", "#999999", "#b7b7b7", "#cccccc", "#d9d9d9", "#efefef", "#f3f3f3", "#ffffff"],
  ["#980000", "#ff0000", "#ff9900", "#ffff00", "#00ff00", "#00ffff", "#4a86e8", "#0000ff", "#9900ff", "#ff00ff"],
  ["#e6b8af", "#f4cccc", "#fce5cd", "#fff2cc", "#d9ead3", "#d0e0e3", "#c9daf8", "#cfe2f3", "#d9d2e9", "#ead1dc"],
  ["#dd7e6b", "#ea9999", "#f9cb9c", "#ffe599", "#b6d7a8", "#a2c4c9", "#a4c2f4", "#9fc5e8", "#b4a7d6", "#d5a6bd"],
  ["#cc4125", "#e06666", "#f6b26b", "#ffd966", "#93c47d", "#76a5af", "#6d9eeb", "#6fa8dc", "#8e7cc3", "#c27ba0"],
  ["#a61c00", "#cc0000", "#e69138", "#f1c232", "#6aa84f", "#45818e", "#3c78d8", "#3d85c6", "#674ea7", "#a64d79"],
  ["#85200c", "#990000", "#b45f06", "#bf9000", "#38761d", "#134f5c", "#1155cc", "#0b5394", "#351c75", "#741b47"],
  ["#5b0f00", "#660000", "#783f04", "#7f6000", "#274e13", "#0c343d", "#1c4587", "#073763", "#20124d", "#4c1130"]
];

let fargAnkare = null;
let fargVal = null;

function stangFargvaljare() {
  $("colorPopover").hidden = true;
  fargAnkare?.setAttribute("aria-expanded", "false");
  fargAnkare = null;
  fargVal = null;
}
function fargrutnat(rader, valt) {
  const rutnat = document.createElement("div");
  rutnat.className = "palette-grid";
  for (const farg of rader.flat()) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "palette-swatch";
    b.dataset.color = farg;
    b.style.setProperty("--swatch", farg);
    b.setAttribute("aria-label", farg);
    b.setAttribute("aria-pressed", String(farg === valt));
    rutnat.appendChild(b);
  }
  return rutnat;
}
function rubrik(text) {
  const element = document.createElement("div");
  element.className = "palette-heading";
  element.textContent = text;
  return element;
}
function anvandaMarkeringar() {
  if (tillstand.speakerMode && synkaTalare()) sparaTillstand();
  const ordning = [];
  for (const block of hamtaBlock($("source"))) {
    if (arKortbrytning(block)) continue;
    for (const seg of lasSegment(block)) if (seg.typ === "text" && seg.text.trim() && !ordning.includes(seg.stil.hl)) ordning.push(seg.stil.hl);
  }
  if (!tillstand.speakerMode) return ordning.filter(Boolean).map((farg) => ({ farg, visad: farg, namn: farg.toUpperCase() }));
  return tillstand.speakers
    .filter((t) => ordning.includes(t.color))
    .map((t) => ({ farg: t.color, visad: talarfarg(t), namn: talarnamn(t) }));
}
function oppnaFargvaljare(ankare, { lage, valt = "", valj }) {
  if (fargAnkare === ankare) { stangFargvaljare(); return; }
  stangFargvaljare();
  stangTypsnittsmeny();
  const ruta = $("colorPopover");
  const delar = [];
  if (lage === "markering") {
    const anvanda = anvandaMarkeringar();
    if (anvanda.length) {
      const lista = document.createElement("div");
      lista.className = "palette-used";
      lista.dataset.sektion = "anvands";
      for (const { farg, visad, namn } of anvanda) {
        const rad = document.createElement("button");
        rad.type = "button";
        rad.className = "palette-used-row";
        rad.dataset.color = farg;
        rad.innerHTML = `<span class="dot" style="--swatch:${sakerText(visad)}"></span><span>${sakerText(namn)}</span>`;
        lista.appendChild(rad);
      }
      delar.push(rubrik("Används"), lista);
    }
  }
  delar.push(rubrik("Temafärger"), fargrutnat([FARGPALETT[0], ...FARGPALETT.slice(2)], valt));
  delar.push(rubrik("Standardfärger"), fargrutnat([FARGPALETT[1]], valt));
  if (lage !== "fyllning") {
    const ingen = document.createElement("button");
    ingen.type = "button";
    ingen.className = "palette-action";
    ingen.dataset.color = "";
    ingen.innerHTML = `<span class="dot">${svgIkon(lage === "text" ? '<path d="m6.5 16 5.5-12 5.5 12M8.6 11.5h6.8"/>' : '<path d="M5 19 19 5"/>')}</span><span>${lage === "text" ? "Automatisk" : "Ingen färg"}</span>`;
    delar.push(ingen);
  }
  const egen = document.createElement("label");
  egen.className = "palette-action";
  egen.innerHTML = `<span class="dot">${svgIkon('<path d="M12 5v14M5 12h14"/>')}</span><span>Anpassad färg…</span><input type="color" value="${normaliseraFarg(valt) || "#000000"}">`;
  egen.querySelector("input").addEventListener("change", (h) => anvandFarg(h.target.value));
  delar.push(egen);
  ruta.replaceChildren(...delar);
  fargAnkare = ankare;
  fargVal = valj;
  ankare.setAttribute("aria-expanded", "true");
  ruta.hidden = false;
  const r = ankare.getBoundingClientRect();
  const bredd = ruta.offsetWidth;
  const hojd = ruta.offsetHeight;
  ruta.style.left = `${begransa(r.left, 8, innerWidth - bredd - 8)}px`;
  ruta.style.top = `${r.bottom + 6 + hojd > innerHeight - 8 ? Math.max(8, r.top - hojd - 6) : r.bottom + 6}px`;
}
function anvandFarg(farg) {
  const valj = fargVal;
  stangFargvaljare();
  valj?.(normaliseraFarg(farg));
}
function kopplaFargvaljare() {
  const ruta = $("colorPopover");
  ruta.addEventListener("mousedown", (h) => { if (!h.target.closest("label, input")) h.preventDefault(); });
  ruta.addEventListener("click", (h) => {
    const knapp = h.target.closest("button[data-color]");
    if (knapp) anvandFarg(knapp.dataset.color);
  });
  document.addEventListener("mousedown", (h) => {
    if (fargAnkare && !ruta.contains(h.target) && !fargAnkare.contains(h.target)) stangFargvaljare();
  });
  for (const [id, lage, nyckel] of [["textColorBtn", "text", "color"], ["highlightBtn", "markering", "hl"]]) {
    $(id).addEventListener("mousedown", (h) => h.preventDefault());
    $(id).addEventListener("click", () => {
      const lageNu = markeringslage();
      oppnaFargvaljare($(id), { lage, valt: lageNu?.[nyckel] || "", valj: (farg) => formateraInline({ [nyckel]: farg }) });
    });
  }
  for (const ruta of document.querySelectorAll(".color-swatch[data-color-input]")) {
    const falt = $(ruta.dataset.colorInput);
    ruta.addEventListener("click", () => oppnaFargvaljare(ruta, {
      lage: "fyllning",
      valt: falt.value,
      valj: (farg) => {
        if (!farg) return;
        falt.value = farg;
        falt.dispatchEvent(new Event("input", { bubbles: true }));
        falt.dispatchEvent(new Event("change", { bubbles: true }));
      }
    }));
  }
}
function visaFargrutor() {
  for (const ruta of document.querySelectorAll(".color-swatch[data-color-input]")) ruta.style.setProperty("--swatch", $(ruta.dataset.colorInput).value);
}
