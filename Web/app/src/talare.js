"use strict";

const IKON_DRA = '<svg viewBox="0 0 10 14" aria-hidden="true"><circle cx="2.5" cy="2.5" r="1.3"/><circle cx="7.5" cy="2.5" r="1.3"/><circle cx="2.5" cy="7" r="1.3"/><circle cx="7.5" cy="7" r="1.3"/><circle cx="2.5" cy="11.5" r="1.3"/><circle cx="7.5" cy="11.5" r="1.3"/></svg>';
const IKON_KRYSS = '<path d="M6 6l12 12M18 6 6 18"/>';
const IKON_OGA = '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>';
const IKON_OGA_DOLT = '<path d="M2.5 12S6 5.5 12 5.5c2 0 3.7.7 5.1 1.7M21.5 12s-3.5 6.5-9.5 6.5c-2 0-3.7-.7-5.1-1.7M4 20 20 4"/>';
const IKON_SOPTUNNA = '<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13M10 11v5.5M14 11v5.5"/>';

function talarId(hl) { return hl ? `farg-${hl.slice(1)}` : "tom"; }
function hittaTalare(id) { return tillstand.speakers.find((t) => t.id === id) || null; }
function talarfarg(t) { return t.id === "tom" ? tillstand.bgColor : t.color; }
function talarnamn(t) { return t?.name?.trim() || "Talare"; }
function rotTalarId(id) { const t = hittaTalare(id); return t?.parentId || id; }
function talarnamnTillgangligt() { return tillstand.speakerMode && tillstand.speakerCards; }

function ordnaTalare() {
  const lista = tillstand.speakers;
  const ut = [];
  for (const t of lista) {
    if (t.parentId) continue;
    ut.push(t, ...lista.filter((b) => b.parentId === t.id));
  }
  tillstand.speakers = ut;
}
function forstaLedigaNamn() {
  const tagna = new Set(tillstand.speakers.map((t) => t.name.trim()));
  let n = 1;
  while (tagna.has(`Talare ${n}`)) n++;
  return `Talare ${n}`;
}
function synkaTalare() {
  const ordning = [];
  for (const block of hamtaBlock($("source"))) {
    if (arKortbrytning(block)) continue;
    for (const seg of lasSegment(block)) {
      if (seg.typ !== "text" || !seg.text.trim()) continue;
      const id = talarId(seg.stil.hl);
      if (!ordning.includes(id)) ordning.push(id);
    }
  }
  const fore = JSON.stringify(tillstand.speakers);
  for (const t of tillstand.speakers) {
    if (ordning.includes(t.id)) continue;
    tillstand.speakerArchive[t.id] = { name: t.name, hidden: t.hidden };
    for (const barn of tillstand.speakers) if (barn.parentId === t.id) barn.parentId = "";
  }
  tillstand.speakers = tillstand.speakers.filter((t) => ordning.includes(t.id));
  for (const id of ordning) {
    if (hittaTalare(id)) continue;
    const arkiv = tillstand.speakerArchive[id];
    delete tillstand.speakerArchive[id];
    tillstand.speakers.push({ id, color: id === "tom" ? "" : `#${id.slice(5)}`, name: arkiv?.name || forstaLedigaNamn(), parentId: "", hidden: Boolean(arkiv?.hidden) });
  }
  ordnaTalare();
  return JSON.stringify(tillstand.speakers) !== fore;
}

function bytMarkeringsfarg(franFarg, tillFarg) {
  const rot = $("source");
  sparaHistorik(rot);
  for (const block of hamtaBlock(rot)) {
    if (arKortbrytning(block)) continue;
    const lista = utanAvslutandeBr(lasSegment(block));
    if (!lista.some((s) => s.typ === "text" && s.stil.hl === franFarg)) continue;
    skrivSegment(block, lista.map((s) => (s.typ === "text" && s.stil.hl === franFarg ? { ...s, stil: { ...s.stil, hl: tillFarg } } : s)));
  }
  manusAndrat();
}

async function rensaTalare(id) {
  const t = hittaTalare(id);
  if (!t || id === "tom") return;
  const svar = await fragaVal({
    rubrik: `Rensa ${talarnamn(t)}`,
    meddelande: "Är du säker på att du vill rensa talaren?",
    knappar: [{ etikett: "Avbryt", varde: null }, { etikett: "Rensa", varde: true, stil: "danger", ikon: IKON_SOPTUNNA }]
  });
  if (!svar) return;
  bytMarkeringsfarg(t.color, "");
}
function vaxlaDold(id) {
  const t = hittaTalare(id);
  if (!t) return;
  t.hidden = !t.hidden;
  ritaTalare();
  installningAndrad();
}
function bytTalarfarg(id, nyFarg) {
  const t = hittaTalare(id);
  if (!t || !nyFarg || nyFarg === t.color) return;
  const gammalFarg = t.color;
  const nyttId = talarId(nyFarg);
  if (!hittaTalare(nyttId)) {
    for (const barn of tillstand.speakers) if (barn.parentId === t.id) barn.parentId = nyttId;
    Object.assign(t, { id: nyttId, color: nyFarg });
  }
  bytMarkeringsfarg(gammalFarg, nyFarg);
}

async function slappTalare(id, mal) {
  const dragen = hittaTalare(id);
  if (!dragen) return;
  if (mal.typ === "pa") {
    const malTalare = hittaTalare(mal.malId);
    if (!malTalare || malTalare.id === id || malTalare.parentId) return;
    const svar = await fragaVal({
      rubrik: `Lägg ${talarnamn(dragen)} under ${talarnamn(malTalare)}`,
      meddelande: "Slå samman ger talarna samma färg i manuset. Underordna behåller färgerna i manuset, men på korten räknas texten som en och samma talare.",
      knappar: [{ etikett: "Avbryt", varde: null }, { etikett: "Underordna talaren", varde: "under" }, { etikett: "Slå samman talarna", varde: "samman", stil: "primary" }]
    });
    if (svar === "samman") {
      for (const barn of tillstand.speakers) if (barn.parentId === id) barn.parentId = malTalare.id;
      bytMarkeringsfarg(dragen.color, malTalare.color);
    } else if (svar === "under") {
      for (const t of tillstand.speakers) if (t.id === id || t.parentId === id) t.parentId = malTalare.id;
      const ovriga = tillstand.speakers.filter((t) => t.parentId !== malTalare.id);
      const grupp = tillstand.speakers.filter((t) => t.parentId === malTalare.id);
      const plats = ovriga.indexOf(malTalare) + 1;
      tillstand.speakers = [...ovriga.slice(0, plats), ...grupp.filter((t) => t.id !== id), dragen, ...ovriga.slice(plats)];
      ordnaTalare();
      ritaTalare();
      installningAndrad();
    }
    return;
  }
  const lista = tillstand.speakers;
  const flyttas = lista.filter((t) => t.id === id || t.parentId === id);
  const harBarn = flyttas.length > 1;
  let under = lista.slice(mal.index).find((t) => !flyttas.includes(t)) || null;
  if (harBarn && under?.parentId) under = lista.slice(lista.indexOf(under)).find((t) => !t.parentId && !flyttas.includes(t)) || null;
  dragen.parentId = !harBarn && under?.parentId ? under.parentId : "";
  const rest = lista.filter((t) => !flyttas.includes(t));
  const plats = under ? rest.indexOf(under) : rest.length;
  tillstand.speakers = [...rest.slice(0, plats), ...flyttas, ...rest.slice(plats)];
  ordnaTalare();
  ritaTalare();
  installningAndrad();
}

let talarsignatur = "";
function ritaTalare(tvinga = false) {
  const signatur = JSON.stringify([tillstand.speakers.map(({ name, ...rest }) => rest), tillstand.bgColor, tillstand.speakerCards]);
  if (!tvinga && signatur === talarsignatur) {
    for (const falt of $("speakers").querySelectorAll(".speaker-name")) {
      const t = hittaTalare(falt.closest(".speaker").dataset.speakerId);
      if (t && falt !== document.activeElement && falt.value !== t.name) falt.value = t.name;
    }
    return;
  }
  talarsignatur = signatur;
  const lista = $("speakers");
  lista.replaceChildren(...tillstand.speakers.map((t) => {
    const rad = document.createElement("div");
    rad.className = `speaker${t.parentId ? " child-speaker" : ""}${t.hidden ? " is-hidden" : ""}`;
    rad.dataset.speakerId = t.id;
    rad.setAttribute("role", "listitem");
    const doljbar = !t.parentId;
    rad.innerHTML = `<span class="speaker-drag" title="Dra för att flytta eller lägga under en annan talare">${IKON_DRA}</span>`
      + `<button type="button" class="color-swatch" style="--swatch:${sakerText(talarfarg(t))}" aria-label="Byt färg för ${sakerText(talarnamn(t))}"></button>`
      + `<input class="speaker-name" type="text" value="${sakerText(t.name)}" aria-label="Talarens namn" spellcheck="false">`
      + (t.id === "tom" ? "<span></span>" : `<button type="button" class="icon-btn speaker-remove" aria-label="Rensa ${sakerText(talarnamn(t))}" title="Rensa talaren">${svgIkon(IKON_KRYSS)}</button>`)
      + (doljbar ? `<button type="button" class="icon-btn speaker-hide" aria-pressed="${t.hidden}" aria-label="${t.hidden ? "Visa" : "Dölj"} talarens kort" title="${t.hidden ? "Talaren får inga egna kort" : "Dölj talarens egna kort"}" ${tillstand.speakerCards ? "" : "disabled"}>${svgIkon(t.hidden ? IKON_OGA_DOLT : IKON_OGA)}</button>` : "<span></span>");
    const namn = rad.querySelector(".speaker-name");
    namn.addEventListener("input", () => { t.name = namn.value; });
    namn.addEventListener("change", () => { if (!namn.value.trim()) { t.name = forstaLedigaNamn(); namn.value = t.name; } installningAndrad(); });
    namn.addEventListener("keydown", (h) => { if (h.key === "Enter") namn.blur(); });
    const ruta = rad.querySelector(".color-swatch");
    ruta.addEventListener("click", () => oppnaFargvaljare(ruta, { lage: "fyllning", valt: talarfarg(t), valj: (farg) => bytTalarfarg(t.id, farg) }));
    rad.querySelector(".speaker-remove")?.addEventListener("click", () => rensaTalare(t.id));
    rad.querySelector(".speaker-hide")?.addEventListener("click", () => vaxlaDold(t.id));
    rad.querySelector(".speaker-drag").addEventListener("pointerdown", (h) => borjaDraTalare(h, t.id, rad));
    return rad;
  }));
}

function borjaDraTalare(h, id, rad) {
  if (h.button !== 0) return;
  h.preventDefault();
  const lista = $("speakers");
  const start = { x: h.clientX, y: h.clientY };
  let skugga = null;
  let linje = null;
  let mal = null;
  const rensa = () => {
    lista.querySelectorAll(".drop-target").forEach((element) => element.classList.remove("drop-target"));
    linje?.remove();
    linje = null;
  };
  const flytta = (e) => {
    if (!skugga) {
      if (Math.hypot(e.clientX - start.x, e.clientY - start.y) < 4) return;
      skugga = rad.cloneNode(true);
      skugga.classList.add("drag-ghost");
      skugga.style.width = `${rad.offsetWidth}px`;
      document.body.appendChild(skugga);
      rad.classList.add("is-dragging");
    }
    skugga.style.left = `${e.clientX - 12}px`;
    skugga.style.top = `${e.clientY - 14}px`;
    rensa();
    const rader = [...lista.querySelectorAll(".speaker")];
    const dragen = hittaTalare(id);
    const harBarn = tillstand.speakers.some((t) => t.parentId === id);
    const over = rader.find((r) => { const b = r.getBoundingClientRect(); return e.clientY >= b.top && e.clientY <= b.bottom; });
    if (over && over !== rad) {
      const b = over.getBoundingClientRect();
      const t = hittaTalare(over.dataset.speakerId);
      const iMitten = e.clientY > b.top + b.height * 0.28 && e.clientY < b.bottom - b.height * 0.28;
      if (iMitten && !t.parentId && t.id !== dragen.parentId && !harBarn) {
        over.classList.add("drop-target");
        mal = { typ: "pa", malId: t.id };
        return;
      }
    }
    let index = rader.length;
    for (let i = 0; i < rader.length; i++) {
      const b = rader[i].getBoundingClientRect();
      if (e.clientY < b.top + b.height / 2) { index = i; break; }
    }
    mal = { typ: "linje", index };
    linje = document.createElement("div");
    linje.className = "drop-line";
    if (rader[index]) {
      linje.style.marginLeft = rader[index].classList.contains("child-speaker") ? "22px" : "";
      lista.insertBefore(linje, rader[index]);
    } else lista.appendChild(linje);
  };
  const slapp = () => {
    removeEventListener("pointermove", flytta);
    removeEventListener("pointerup", slapp);
    removeEventListener("pointercancel", slapp);
    rensa();
    skugga?.remove();
    rad.classList.remove("is-dragging");
    if (skugga && mal) slappTalare(id, mal);
  };
  addEventListener("pointermove", flytta);
  addEventListener("pointerup", slapp);
  addEventListener("pointercancel", slapp);
}

function visaTalarpanel(harManus) {
  $("speakersOpenManus").hidden = harManus;
  $("speakerControls").hidden = !harManus;
  $("speakerSettings").hidden = !tillstand.speakerMode;
  $("speakerTextMode").disabled = !tillstand.speakerCards;
  $("speakerTextMode").closest("#speakerSettings").querySelector('label[for="speakerTextMode"]').classList.toggle("is-disabled", !tillstand.speakerCards);
  if (tillstand.speakerMode) ritaTalare();
}
