"use strict";

const PAPPER_MM = { A4: [210, 297], A3: [297, 420], A5: [148, 210], Letter: [215.9, 279.4], Legal: [215.9, 355.6] };

function tolkaSidor(text, antal) {
  const sidor = new Set();
  for (const del of String(text).split(",")) {
    const m = del.trim().match(/^(\d+)(?:\s*-\s*(\d+))?$/);
    if (!m) continue;
    const fran = Number(m[1]);
    const till = Number(m[2] || m[1]);
    for (let s = Math.max(1, fran); s <= Math.min(antal, till); s++) sidor.add(s);
  }
  return [...sidor].sort((a, b) => a - b);
}
function valdaSidor() {
  const antal = document.querySelectorAll("#pages .page").length;
  if ($("printPagesMode").value !== "custom") return Array.from({ length: antal }, (_, i) => i + 1);
  return tolkaSidor($("printPages").value, antal);
}
function ritaUtskriftsforhandsvisning() {
  const sidor = [...document.querySelectorAll("#pages .page")];
  const valda = valdaSidor();
  const [pb, ph] = PAPPER_MM[$("printPaper").value] || PAPPER_MM.A4;
  const liggande = $("printLayout").value === "landscape";
  const arkBredd = (liggande ? ph : pb) * MM_TILL_PX;
  const arkHojd = (liggande ? pb : ph) * MM_TILL_PX;
  const visning = Math.min(1, 340 / arkBredd);
  const perArk = Number($("printPerSheet").value) || 1;
  const kolumner = Math.ceil(Math.sqrt(perArk * (arkBredd / arkHojd) / (210 / 297)));
  const rader = Math.ceil(perArk / kolumner);
  const marginal = $("printMargins").value === "none" ? 0 : $("printMargins").value === "printableArea" ? 4 * MM_TILL_PX : 10 * MM_TILL_PX;
  const ark = [];
  for (let i = 0; i < valda.length; i += perArk) {
    const element = document.createElement("div");
    element.className = `print-sheet${$("printColor").value === "bw" ? " is-bw" : ""}`;
    element.style.width = `${arkBredd * visning}px`;
    element.style.height = `${arkHojd * visning}px`;
    const platsB = (arkBredd - 2 * marginal) / kolumner;
    const platsH = (arkHojd - 2 * marginal) / rader;
    valda.slice(i, i + perArk).forEach((sidnummer, j) => {
      const plats = document.createElement("div");
      plats.className = "print-slot";
      Object.assign(plats.style, { left: `${(marginal + (j % kolumner) * platsB) * visning}px`, top: `${(marginal + Math.floor(j / kolumner) * platsH) * visning}px`, width: `${platsB * visning}px`, height: `${platsH * visning}px` });
      let skala = Math.min(platsB / (210 * MM_TILL_PX), platsH / (297 * MM_TILL_PX));
      if ($("printScaleMode").value === "100" && perArk === 1) skala = Math.min(skala, 1);
      if ($("printScaleMode").value === "custom") skala = Math.min(skala, (Number($("printScale").value) || 100) / 100);
      const kopia = sidor[sidnummer - 1].cloneNode(true);
      Object.assign(kopia.style, { transform: `scale(${skala * visning})`, boxShadow: "none" });
      const ram = document.createElement("div");
      Object.assign(ram.style, { position: "relative", width: `${210 * MM_TILL_PX * skala * visning}px`, height: `${297 * MM_TILL_PX * skala * visning}px`, overflow: "hidden" });
      ram.appendChild(kopia);
      plats.appendChild(ram);
      element.appendChild(plats);
    });
    ark.push(element);
  }
  $("printPreview").replaceChildren(...ark);
  const antal = ark.length * Math.max(1, Number($("printCopies").value) || 1);
  $("printSheetCount").textContent = `${antal} ark · ${valda.length} ${valda.length === 1 ? "sida" : "sidor"}`;
  $("printGo").disabled = !valda.length || !$("printPrinter").value;
}
async function oppnaUtskrift() {
  if (!document.querySelector("#pages .page")) { avisering("Det finns inga talkort att skriva ut."); return; }
  if (!window.talkortsBrygga?.hamtaSkrivare) { window.print(); return; }
  $("printStatus").textContent = "";
  const skrivare = await window.talkortsBrygga.hamtaSkrivare().catch(() => []);
  const lista = $("printPrinter");
  const forra = lista.value;
  lista.replaceChildren(...skrivare.map((s) => new Option(s.displayName || s.name, s.name)));
  lista.value = skrivare.some((s) => s.name === forra) ? forra : (skrivare.find((s) => s.isDefault) || skrivare[0])?.name || "";
  if (!skrivare.length) $("printStatus").textContent = "Ingen skrivare hittades.";
  $("printPaper").value = "A4";
  $("printMargins").value = "none";
  oppnaModal("printModal");
  ritaUtskriftsforhandsvisning();
}
async function skrivUt() {
  const valda = valdaSidor();
  const skalning = $("printScaleMode").value;
  const val = {
    deviceName: $("printPrinter").value,
    copies: Math.max(1, Math.round(Number($("printCopies").value) || 1)),
    pageSize: $("printPaper").value,
    landscape: $("printLayout").value === "landscape",
    color: $("printColor").value === "color",
    duplexMode: $("printDuplex").value,
    margins: { marginType: $("printMargins").value },
    pagesPerSheet: Number($("printPerSheet").value) || 1,
    printBackground: true
  };
  if (skalning === "100") val.scaleFactor = 100;
  if (skalning === "custom") val.scaleFactor = begransa(Number($("printScale").value) || 100, 10, 200);
  if ($("printPagesMode").value === "custom") val.pageRanges = valda.map((s) => ({ from: s - 1, to: s - 1 }));
  $("printGo").disabled = true;
  $("printStatus").textContent = "Skickar till skrivaren…";
  const svar = await window.talkortsBrygga.skrivUt(val).catch(() => ({ lyckad: false }));
  $("printGo").disabled = false;
  if (svar?.lyckad) { stangModal("printModal"); avisering("Utskriften skickades till skrivaren"); }
  else $("printStatus").textContent = "Utskriften kunde inte startas.";
}
async function exporteraPdf() {
  if (!document.querySelector("#pages .page")) { avisering("Det finns inga talkort att exportera."); return; }
  if (!window.talkortsBrygga?.skrivUtPdf) {
    avisering("Välj \"Spara som PDF\" som skrivare i utskriftsdialogen.");
    setTimeout(() => window.print(), 400);
    return;
  }
  const svar = await window.talkortsBrygga.skrivUtPdf();
  if (svar && !svar.avbruten) avisering("PDF sparad");
}
function kopplaUtskrift() {
  klick("printNowBtn", oppnaUtskrift);
  klick("printBtn", exporteraPdf);
  klick("printCancel", () => stangModal("printModal"));
  klick("printGo", skrivUt);
  $("printModal").addEventListener("click", (h) => { if (h.target === $("printModal")) stangModal("printModal"); });
  $("printPagesMode").addEventListener("change", () => { $("printPages").hidden = $("printPagesMode").value !== "custom"; });
  $("printScaleMode").addEventListener("change", () => { $("printScale").hidden = $("printScaleMode").value !== "custom"; });
  for (const id of ["printPrinter", "printPagesMode", "printPages", "printCopies", "printLayout", "printColor", "printDuplex", "printPaper", "printPerSheet", "printMargins", "printScaleMode", "printScale"]) {
    $(id).addEventListener("input", ritaUtskriftsforhandsvisning);
    $(id).addEventListener("change", ritaUtskriftsforhandsvisning);
  }
}
