"use strict";

const STORSTA_BILDSIDA = 2480;

let manusVantarPaRitning = false;
let ordraknareTimer = null;
function manusAndrat() {
  sparaManus();
  if (!arOppen("manusModal")) { schemalaggRitning(); return; }
  manusVantarPaRitning = true;
  clearTimeout(ordraknareTimer);
  ordraknareTimer = setTimeout(() => { $("modalStats").textContent = `${raknaOrd(manusText())} ord`; }, 150);
}
function installningAndrad() {
  sparaTillstand();
  schemalaggRitning();
}

function minstaGrundstorlek() {
  let minsta = Infinity;
  for (const block of hamtaBlock($("source"))) {
    if (arKortbrytning(block)) continue;
    for (const seg of lasSegment(block)) if (seg.typ === "text" && seg.text.trim()) minsta = Math.min(minsta, seg.stil.pt ?? standardstorlek(block));
  }
  return Number.isFinite(minsta) ? minsta : STANDARD_PT;
}
function visaMinstaStorlek() {
  if (document.activeElement !== $("minFont")) $("minFont").value = formateraPt(minstaGrundstorlek() * tillstand.textScale);
}
function tillampaTextskala(ny) {
  const rot = $("source");
  for (const element of rot.querySelectorAll("[data-pt], [style*='font-size']")) {
    if (!element.dataset.pt) {
      const pt = tolkaPt(element.style.fontSize);
      if (pt === null) continue;
      element.dataset.pt = String(avrunda(pt / tillstand.textScale, 4));
    }
    element.style.fontSize = `${avrunda(Number(element.dataset.pt) * ny, 3)}pt`;
  }
  tillstand.textScale = ny;
  rot.style.fontSize = rotstorlek();
}
function andraMinstaStorlek(skrivTillbakaVarde) {
  const varde = Number(String($("minFont").value).replace(",", "."));
  if (Number.isFinite(varde) && varde > 0) {
    tillampaTextskala(Math.max(0.5, Math.round(varde * 2) / 2) / minstaGrundstorlek());
    sparaManus();
    installningAndrad();
  }
  if (skrivTillbakaVarde) $("minFont").value = formateraPt(minstaGrundstorlek() * tillstand.textScale);
}

function kontrollAndrad(id, element, arAndring) {
  if (element.type === "checkbox") tillstand[id] = element.checked;
  else if (element.type === "number" || element.type === "range") {
    const tal = parseFloat(String(element.value).replace(",", "."));
    if (!Number.isFinite(tal)) return;
    tillstand[id] = tal;
  } else tillstand[id] = element.value;
  tillstand[id] = normaliseraTillstand({ ...tillstand })[id];
  if (arAndring && element.type === "number") element.value = String(tillstand[id]);
  if (id === "speakerMode" || id === "speakerCards") synkaTalarvariabel();
  visaKontrollinfo();
  installningAndrad();
}
function tillampaKontroller() {
  for (const id of KONTROLLIDN) {
    const element = $(id);
    if (element.type === "checkbox") element.checked = Boolean(tillstand[id]);
    else element.value = String(tillstand[id]);
  }
  $("source").style.fontSize = rotstorlek();
  visaMinstaStorlek();
  synkaTalarvariabel();
  visaKontrollinfo();
}
function visaKontrollinfo() {
  visaFargrutor();
  visaNummerposition();
  for (const [p, bild, status, ta, falt] of [["image", "cardImage", "frontImageStatus", "removeFrontImage", "frontImageSettings"], ["backImage", "backImage", "backImageStatus", "removeBackImage", "backImageSettings"]]) {
    $(`${p}OpacityValue`).value = String(tillstand[`${p}Opacity`]);
    $(status).textContent = tillstand[bild] ? "Bild vald" : "Ingen bild vald";
    $(ta).classList.toggle("hidden", !tillstand[bild]);
    $(falt).classList.toggle("hidden", !tillstand[bild]);
  }
  for (const element of $("backControls").querySelectorAll("button, input, select")) element.disabled = !tillstand.backEnabled;
}
function lasInstallningar(finns) {
  for (const del of document.querySelectorAll(".settings-content[data-las]")) {
    del.classList.toggle("is-locked", !finns);
    del.inert = !finns;
  }
  $("settingsStatus").textContent = finns ? "Ändringar syns direkt i förhandsvisningen" : "Skriv ett manus för att aktivera inställningarna";
}
function lasFilSomDataadress(fil) {
  return new Promise((los, avvisa) => {
    const lasare = new FileReader();
    lasare.onload = () => (typeof lasare.result === "string" ? los(lasare.result) : avvisa(new Error("Kunde inte läsa bilden")));
    lasare.onerror = () => avvisa(lasare.error || new Error("Kunde inte läsa bilden"));
    lasare.readAsDataURL(fil);
  });
}
async function lasBildfil(fil) {
  if (fil.type === "image/svg+xml") return lasFilSomDataadress(fil);
  const bild = await createImageBitmap(fil);
  const skala = Math.min(1, STORSTA_BILDSIDA / Math.max(bild.width, bild.height));
  const duk = document.createElement("canvas");
  duk.width = Math.round(bild.width * skala);
  duk.height = Math.round(bild.height * skala);
  duk.getContext("2d").drawImage(bild, 0, 0, duk.width, duk.height);
  bild.close();
  return fil.type === "image/jpeg" ? duk.toDataURL("image/jpeg", 0.9) : duk.toDataURL("image/png");
}
function kopplaInstallningar() {
  for (const id of KONTROLLIDN) {
    const element = $(id);
    element.addEventListener("input", () => kontrollAndrad(id, element, false));
    element.addEventListener("change", () => kontrollAndrad(id, element, true));
  }
  $("minFont").addEventListener("input", () => andraMinstaStorlek(false));
  $("minFont").addEventListener("change", () => andraMinstaStorlek(true));
  for (const [knapp, falt, nyckel, ta] of [["cardImageBtn", "cardImage", "cardImage", "removeFrontImage"], ["backImageBtn", "backImage", "backImage", "removeBackImage"]]) {
    klick(knapp, () => $(falt).click());
    $(falt).addEventListener("change", async () => {
      const fil = $(falt).files?.[0];
      $(falt).value = "";
      if (!fil) return;
      try { tillstand[nyckel] = await lasBildfil(fil); } catch { avisering("Bilden kunde inte läsas."); return; }
      visaKontrollinfo();
      installningAndrad();
    });
    klick(ta, () => { tillstand[nyckel] = ""; visaKontrollinfo(); installningAndrad(); });
  }
  klick("speakersOpenManus", oppnaManus);
  klick("resetBtn", async () => {
    if (!await fragaBekraftelse("Återställ inställningar?", "Alla inställningar får sina standardvärden. Manuset påverkas inte.", "Återställ")) return;
    const behall = { zoom: tillstand.zoom, recentFonts: tillstand.recentFonts, talkSpeed: tillstand.talkSpeed };
    tillampaTextskala(1);
    tillstand = normaliseraTillstand(behall);
    tillampaKontroller();
    sparaManus();
    installningAndrad();
  });
}

function oppnaManus() {
  flyttaVerktygsrad("manusToolbarHome");
  oppnaModal("manusModal");
  setTimeout(() => { if (!$("source").contains(document.activeElement)) $("source").focus(); uppdateraVerktygsrad(); }, 20);
}
function stangManus() {
  stangFargvaljare();
  stangTypsnittsmeny();
  sparaManus(true);
  stangModal("manusModal");
  flyttaVerktygsrad("formatToolbarHost");
  manusVantarPaRitning = false;
  schemalaggRitning();
}
function kopplaManus() {
  $("source").dataset.redigerare = "manus";
  klick("manusBtn", oppnaManus);
  klick("closeManus", stangManus);
  $("manusModal").addEventListener("click", (h) => { if (h.target === $("manusModal")) stangManus(); });
  $("source").addEventListener("input", manusAndrat);
  klick("clearManus", async () => {
    if (!await fragaBekraftelse("Töm manus?", "All text i manuset tas bort.", "Töm manus", true)) return;
    sparaHistorik($("source"));
    $("source").innerHTML = "<p><br></p>";
    manusAndrat();
  });
}

function stangProjektmeny() {
  $("projectMenu").classList.add("hidden");
  $("projectMenuBtn").setAttribute("aria-expanded", "false");
}
async function sparaProjekt() {
  const projekt = { format: "talkort", version: 3, state: structuredClone(tillstand), manuscript: $("source").innerHTML };
  if (window.talkortsBrygga?.sparaProjekt) {
    const svar = await window.talkortsBrygga.sparaProjekt(projekt);
    if (!svar?.avbruten) avisering("Projekt sparat");
    return;
  }
  const adress = URL.createObjectURL(new Blob([JSON.stringify(projekt, null, 2)], { type: "application/json" }));
  const lank = document.createElement("a");
  lank.href = adress;
  lank.download = "Talkort.talkort";
  lank.click();
  setTimeout(() => URL.revokeObjectURL(adress), 1000);
  avisering("Projekt sparat");
}
function tillampaProjekt(projekt) {
  if (!projekt || typeof projekt !== "object" || typeof projekt.manuscript !== "string") throw new Error("Filen innehåller inget projekt");
  tillstand = normaliseraTillstand({ ...projekt.state, recentFonts: tillstand.recentFonts });
  laddaManusHtml(projekt.manuscript);
  laddaTypsnittIManus();
  tillampaKontroller();
  sparaTillstand();
  sparaManus(true);
  ritaUpp();
}
async function oppnaProjekt() {
  const felText = "Filen kunde inte öppnas. Välj en .talkort-fil som sparats från appen.";
  if (window.talkortsBrygga?.oppnaProjekt) {
    const svar = await window.talkortsBrygga.oppnaProjekt().catch(() => null);
    if (svar?.avbruten) return;
    try { tillampaProjekt(svar?.projekt); avisering("Projekt öppnat"); } catch { avisering(felText); }
    return;
  }
  const falt = document.createElement("input");
  falt.type = "file";
  falt.accept = ".talkort";
  if (matchMedia("(pointer: coarse)").matches) falt.removeAttribute("accept");
  falt.addEventListener("change", async () => {
    const fil = falt.files?.[0];
    if (!fil) return;
    try { tillampaProjekt(JSON.parse(await fil.text())); avisering("Projekt öppnat"); } catch { avisering(felText); }
  }, { once: true });
  falt.click();
}
function kopplaProjekt() {
  klick("projectMenuBtn", () => {
    const oppna = $("projectMenu").classList.contains("hidden");
    $("projectMenu").classList.toggle("hidden", !oppna);
    $("projectMenuBtn").setAttribute("aria-expanded", String(oppna));
  });
  document.addEventListener("mousedown", (h) => { if (!h.target.closest("#projectMenuWrap")) stangProjektmeny(); });
  klick("newBtn", async () => {
    stangProjektmeny();
    if (!await fragaBekraftelse("Nytt projekt?", "Manus och inställningar återställs. Spara projektet först om du vill behålla det.", "Nytt projekt", true)) return;
    tillampaProjekt({ manuscript: "", state: { zoom: tillstand.zoom, talkSpeed: tillstand.talkSpeed } });
  });
  klick("loadBtn", () => { stangProjektmeny(); return oppnaProjekt(); });
  klick("saveBtn", () => { stangProjektmeny(); return sparaProjekt(); });
}

function vaxlaInstallningspanel(visa = !document.body.classList.contains("visa-installningar")) {
  document.body.classList.toggle("visa-installningar", visa);
  $("settingsBtn").setAttribute("aria-expanded", String(visa));
  $("settingsBack").hidden = !visa;
}
function kopplaInstallningspanel() {
  klick("settingsBtn", () => vaxlaInstallningspanel());
  $("settingsBack").addEventListener("click", () => vaxlaInstallningspanel(false));
}
function kopplaTangenter() {
  document.addEventListener("keydown", (h) => {
    if (h.key !== "Escape") return;
    if (!$("fontMenu").classList.contains("hidden")) stangTypsnittsmeny();
    else if (!$("colorPopover").hidden) stangFargvaljare();
    else if (!$("projectMenu").classList.contains("hidden")) stangProjektmeny();
    else if (arOppen("fontModal")) stangModal("fontModal");
    else if (arOppen("talkModal")) stangModal("talkModal");
    else if (arOppen("printModal")) stangModal("printModal");
    else if (arOppen("cardEditModal")) stangKortredigerare();
    else if (arOppen("manusModal")) stangManus();
    else if (document.body.classList.contains("visa-installningar")) vaxlaInstallningspanel(false);
    else return;
    h.preventDefault();
  });
}

function laddaSparat() {
  const sparat = hamtaLagradData(TILLSTANDSNYCKEL);
  if (sparat) { try { tillstand = normaliseraTillstand(JSON.parse(sparat)); } catch { tillstand = structuredClone(STANDARDINSTALLNINGAR); } }
  laddaManusHtml(hamtaLagradData(MANUSNYCKEL) || "");
  for (const nyckel of GAMLA_NYCKLAR) taBortLagradData(nyckel);
}
function startaApp() {
  try {
    kopplaDialog();
    kopplaRedigerare();
    kopplaTypsnitt();
    kopplaFargvaljare();
    kopplaNumrering();
    kopplaForhandsvisning();
    kopplaTallangd();
    kopplaUtskrift();
    kopplaInstallningar();
    kopplaManus();
    kopplaProjekt();
    kopplaInstallningspanel();
    kopplaTangenter();
    kopplaUppdatering();
    laddaSparat();
    laddaTypsnittIManus();
    tillampaKontroller();
    flyttaVerktygsrad("formatToolbarHost");
    ritaUpp();
    requestAnimationFrame(() => sattZoom(anpassadZoom()));
    document.fonts?.ready.then(schemalaggRitning);
    addEventListener("beforeunload", () => { sparaManus(true); sparaTillstand(); });
  } catch (fel) {
    console.error(fel);
    avisering("Talkortsverkstaden kunde inte starta korrekt.");
  }
}
startaApp();
