"use strict";

let ritningVantar = false;
let senasteMatt = null;

function manusText() { return hamtaBlock($("source")).filter((b) => !arKortbrytning(b)).map(blocketsText).join("\n").replace(/\u00a0/g, " "); }
function harManus() { return Boolean(manusText().trim()) || Boolean($("source").querySelector("img")); }

function ritaUpp() {
  if (tillstand.speakerMode && synkaTalare()) sparaTillstand();
  const finns = harManus();
  visaTalarpanel(finns);
  lasInstallningar(finns);
  const { kort, matt } = byggKortlek();
  senasteMatt = matt;
  const sidor = $("pages");
  sidor.replaceChildren();
  if (!kort.length) {
    const tom = document.createElement("div");
    tom.className = "empty";
    tom.innerHTML = "<strong>Inga talkort än</strong><p>Skriv eller klistra in manuset, så delas det upp på kort här. Färgar du texten per talare kan varje talare få egna kort.</p>";
    const knapp = document.createElement("button");
    knapp.type = "button";
    knapp.className = "btn primary";
    knapp.textContent = "Öppna manus";
    knapp.addEventListener("click", oppnaManus);
    tom.appendChild(knapp);
    sidor.appendChild(tom);
  }
  for (let start = 0; start < kort.length; start += matt.perSida) {
    const paSida = kort.slice(start, start + matt.perSida);
    sidor.appendChild(sidram(skapaSida(paSida, start, false, matt)));
    if (tillstand.backEnabled) sidor.appendChild(sidram(skapaSida(paSida, start, true, matt)));
  }
  const antalSidor = sidor.querySelectorAll(".page").length;
  const ord = raknaOrd(manusText());
  $("statPagesValue").textContent = String(antalSidor);
  $("statPagesLabel").textContent = antalSidor === 1 ? "sida" : "sidor";
  $("statCardsValue").textContent = String(kort.length);
  $("statWordsValue").textContent = String(ord);
  $("modalStats").textContent = `${ord} ord`;
  visaMinstaStorlek();
  tillampaZoom();
  if (redigering) flyttaKortredigerare();
  if (arOppen("talkModal")) visaTallangd();
}
function schemalaggRitning() {
  if (ritningVantar) return;
  ritningVantar = true;
  requestAnimationFrame(() => {
    ritningVantar = false;
    try { ritaUpp(); } catch (fel) { console.error(fel); avisering("Layouten kunde inte uppdateras."); }
  });
}

function sidram(sida) {
  const ram = document.createElement("div");
  ram.className = "page-frame";
  ram.appendChild(sida);
  return ram;
}
function tillampaZoom() {
  const zoom = tillstand.zoom;
  $("zoomLabel").textContent = `${Math.round(zoom * 100)}%`;
  for (const ram of document.querySelectorAll(".page-frame")) {
    ram.style.width = `${210 * MM_TILL_PX * zoom}px`;
    ram.style.height = `${297 * MM_TILL_PX * zoom}px`;
    ram.firstChild.style.transform = `scale(${zoom})`;
  }
  $("fitBtn").disabled = Math.abs(zoom - anpassadZoom()) < 0.005;
}
function anpassadZoom() {
  const yta = $("workscroll");
  const bredd = Math.max(160, yta.clientWidth - (yta.clientWidth < 700 ? 18 : 44)) / (210 * MM_TILL_PX);
  const hojd = Math.max(200, yta.clientHeight - 44) / (297 * MM_TILL_PX);
  return avrunda(begransa(yta.clientWidth < 700 ? bredd : Math.min(bredd, hojd), 0.25, 1.5), 4);
}
function sattZoom(varde) {
  tillstand.zoom = avrunda(begransa(varde, 0.25, 1.5), 4);
  tillampaZoom();
  sparaTillstand();
}

let redigering = null;
let tillbakaTimer = null;

function jamforPos(a, b) { return a.bi - b.bi || a.off - b.off; }
function klonaOmrade(fran, till) {
  const block = hamtaBlock($("source"));
  const noder = [];
  for (let bi = fran.bi; bi <= till.bi && bi < block.length; bi++) {
    const b = block[bi];
    if (arKortbrytning(b)) { noder.push(skapaKortbrytning()); continue; }
    const lista = utanAvslutandeBr(lasSegment(b));
    const slut = bi === till.bi ? till.off : segmentlistansLangd(lista);
    const start = bi === fran.bi ? fran.off : 0;
    const [, rest] = delaSegment(lista, start);
    noder.push(klonaBlock(b, delaSegment(rest, slut - start)[0]));
  }
  const behallare = document.createElement("div");
  behallare.append(...noder);
  normaliseraListor(behallare);
  return [...behallare.childNodes];
}
function oppnaKortredigerare(index, markor = null) {
  const kort = kortlek[index];
  if (!kort) return;
  clearTimeout(tillbakaTimer);
  flyttaVerktygsrad("cardToolbarHost");
  const innehall = $("cardEditorContent");
  innehall.replaceChildren();
  redigering = { index, poster: [] };
  for (const post of kort.poster) {
    if (post.cue) {
      const cue = document.createElement("div");
      cue.className = "talkort-cue";
      cue.contentEditable = "false";
      const namn = document.createElement("span");
      namn.className = "talkort-cue-name";
      namn.textContent = `${talarnamn(hittaTalare(post.cue.talare))}: `;
      cue.append(namn, ...post.cue.noder.map((n) => n.cloneNode(true)));
      innehall.appendChild(cue);
    }
    const yta = document.createElement("div");
    yta.className = "talkort-own";
    yta.contentEditable = "true";
    yta.spellcheck = true;
    yta.dataset.redigerare = "kort";
    yta.append(...klonaOmrade(post.fran, post.till));
    const postRedigering = { fran: { ...post.fran }, till: { ...post.till }, yta, andrad: false };
    yta.addEventListener("input", () => {
      postRedigering.andrad = true;
      clearTimeout(tillbakaTimer);
      tillbakaTimer = setTimeout(skrivTillbaka, 250);
    });
    innehall.appendChild(yta);
    redigering.poster.push(postRedigering);
  }
  const varOppen = arOppen("cardEditModal");
  oppnaModal("cardEditModal");
  storleKortredigerare();
  visaKortredigerarinfo();
  const mal = markor ? hittaYtpunkt(markor) : null;
  const yta = mal?.yta || redigering.poster[redigering.poster.length - 1]?.yta;
  if (!yta) return;
  yta.focus({ preventScroll: true });
  if (mal) sattMarkering(mal.pos);
  else if (!varOppen) { const b = hamtaBlock(yta).at(-1); sattMarkering({ block: b, off: blockLangd(b) }); }
}
function storleKortredigerare() {
  const matt = senasteMatt || kortmatt();
  const bredd = matt.breddMm * MM_TILL_PX;
  const hojd = matt.hojdMm * MM_TILL_PX;
  const scen = $("cardEditorStage");
  const skala = Math.max(0.5, Math.min((scen.clientWidth - 28) / bredd, (scen.clientHeight - 28) / hojd, 2.6));
  const innehall = $("cardEditorContent");
  Object.assign(innehall.style, {
    width: `${bredd}px`,
    minHeight: `${hojd}px`,
    padding: `${tillstand.padding}mm`,
    fontSize: rotstorlek(),
    transform: `scale(${skala})`,
    background: tillstand.bgColor
  });
  if (matt.reserv) innehall.style[tillstand.numberPos.includes("t") ? "paddingTop" : "paddingBottom"] = `${tillstand.padding + matt.reserv}mm`;
  $("cardEditorCanvas").style.width = `${bredd * skala}px`;
  $("cardEditorCanvas").style.height = `${Math.max(hojd, innehall.offsetHeight) * skala}px`;
}
function visaKortredigerarinfo() {
  const kort = kortlek[redigering.index];
  const ord = raknaOrd(redigering.poster.map((p) => p.yta.innerText).join(" "));
  $("cardEditorStats").textContent = [`${ord} ord`, kort?.etikett].filter(Boolean).join(" · ");
}
function manusPunkt(post, ytpunkt) {
  const index = hamtaBlock(post.yta).indexOf(ytpunkt.block);
  return { bi: post.fran.bi + index, off: index === 0 ? post.fran.off + ytpunkt.off : ytpunkt.off };
}
function hittaYtpunkt(pos) {
  for (const post of redigering.poster) {
    if (jamforPos(pos, post.fran) < 0 || jamforPos(pos, post.till) > 0) continue;
    const index = pos.bi - post.fran.bi;
    const block = hamtaBlock(post.yta)[index];
    if (block) return { yta: post.yta, pos: { block, off: Math.min(index === 0 ? pos.off - post.fran.off : pos.off, blockLangd(block)) } };
  }
  return null;
}
function skrivTillbaka() {
  clearTimeout(tillbakaTimer);
  if (!redigering) return;
  const rot = $("source");
  let andrat = false;
  for (let i = 0; i < redigering.poster.length; i++) {
    const post = redigering.poster[i];
    if (!post.andrad) continue;
    post.andrad = false;
    if (!andrat) sparaHistorik(rot, "kort");
    andrat = true;
    const block = hamtaBlock(rot);
    const fore = block.length;
    const utfall = ersattOmrade(rot, { block: block[post.fran.bi], off: post.fran.off }, { block: block[post.till.bi], off: post.till.off }, hamtaBlock(post.yta));
    const efter = hamtaBlock(rot);
    const nyttTill = utfall.efter?.block?.isConnected ? { bi: efter.indexOf(utfall.efter.block), off: utfall.efter.off } : { bi: post.till.bi + efter.length - fore, off: post.till.off };
    for (const senare of redigering.poster.slice(i + 1)) {
      for (const nyckel of ["fran", "till"]) {
        const p = senare[nyckel];
        if (p.bi > post.till.bi) p.bi += efter.length - fore;
        else if (p.bi === post.till.bi) senare[nyckel] = { bi: nyttTill.bi, off: p.off - post.till.off + nyttTill.off };
      }
    }
    post.till = nyttTill;
  }
  if (andrat) manusAndrat();
}
function flyttaKortredigerare() {
  const m = aktuellMarkering();
  const post = m && redigering.poster.find((p) => p.yta === m.rot);
  const pos = post ? manusPunkt(post, m.fran) : redigering.poster[0]?.fran;
  if (!pos) return;
  const innehaller = (k) => k.poster.some((p) => jamforPos(pos, p.fran) >= 0 && jamforPos(pos, p.till) <= 0);
  let index = innehaller(kortlek[redigering.index] || { poster: [] }) ? redigering.index : kortlek.findIndex(innehaller);
  if (index < 0) index = Math.min(redigering.index, kortlek.length - 1);
  const kort = kortlek[index];
  if (!kort) { stangKortredigerare(); return; }
  const samma = kort.poster.length === redigering.poster.length && kort.poster.every((p, i) => !jamforPos(p.fran, redigering.poster[i].fran) && !jamforPos(p.till, redigering.poster[i].till));
  if (samma) { redigering.index = index; visaKortredigerarinfo(); storleKortredigerare(); return; }
  oppnaKortredigerare(index, post ? pos : null);
}
function stangKortredigerare() {
  skrivTillbaka();
  redigering = null;
  stangFargvaljare();
  stangTypsnittsmeny();
  stangModal("cardEditModal");
  flyttaVerktygsrad("formatToolbarHost");
  schemalaggRitning();
}
function flyttaVerktygsrad(vardId) {
  const rad = $("manusToolbar");
  if (rad.parentElement !== $(vardId)) $(vardId).appendChild(rad);
  rad.classList.toggle("format-lage", vardId === "formatToolbarHost");
  uppdateraVerktygsrad();
}

function kopplaForhandsvisning() {
  $("pages").addEventListener("click", (h) => {
    const kort = h.target.closest(".editable-card");
    if (kort) oppnaKortredigerare(Number(kort.dataset.cardIndex));
  });
  $("cardEditorContent").addEventListener("mousedown", (h) => {
    const yta = h.target === h.currentTarget && redigering?.poster.at(-1)?.yta;
    if (!yta) return;
    h.preventDefault();
    const block = hamtaBlock(yta).at(-1);
    yta.focus({ preventScroll: true });
    sattMarkering({ block, off: blockLangd(block) });
  });
  klick("zoomIn", () => sattZoom(Math.round((tillstand.zoom + 0.1) * 10) / 10));
  klick("zoomOut", () => sattZoom(Math.round((tillstand.zoom - 0.1) * 10) / 10));
  klick("fitBtn", () => sattZoom(anpassadZoom()));
  klick("closeCardEdit", stangKortredigerare);
  $("cardEditModal").addEventListener("click", (h) => { if (h.target === $("cardEditModal")) stangKortredigerare(); });
  $("cardEditorContent").addEventListener("input", () => { visaKortredigerarinfo(); storleKortredigerare(); });
  addEventListener("resize", () => { tillampaZoom(); if (redigering) storleKortredigerare(); });
}
