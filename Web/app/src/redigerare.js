"use strict";

let senasteRot = null;
let sparadMarkering = null;
let vantande = null;
const historik = new WeakMap();

function hittaRot(nod) {
  const element = nod?.nodeType === 1 ? nod : nod?.parentElement;
  return element?.closest?.("[data-redigerare]") || null;
}
function verktygsytan() {
  return { manusToolbarHome: $("source"), cardToolbarHost: $("cardEditorContent"), formatToolbarHost: $("numberFormat") }[$("manusToolbar").parentElement?.id] || null;
}
function aktuellMarkering() {
  const m = rakMarkering();
  return m && verktygsytan()?.contains(m.rot) ? m : null;
}
function rakMarkering() {
  const sel = getSelection();
  if (sel.rangeCount) {
    const r = sel.getRangeAt(0);
    const rot = hittaRot(r.startContainer);
    if (rot && rot.contains(r.endContainer)) {
      const fran = positionFranDom(rot, r.startContainer, r.startOffset);
      const till = r.collapsed ? fran : positionFranDom(rot, r.endContainer, r.endOffset);
      if (fran && till) return { rot, fran, till, kollapsad: r.collapsed || (fran.block === till.block && fran.off === till.off) };
    }
  }
  const s = sparadMarkering;
  if (s && s.rot.isConnected && s.fran.block.isConnected && s.till.block.isConnected) return s;
  return null;
}
function sammaPosition(a, b) { return a && b && a.block === b.block && a.off === b.off; }
function aterstallMarkering(m) {
  m.rot.focus({ preventScroll: true });
  sattMarkering(m.fran, m.kollapsad ? m.fran : m.till, !m.kollapsad);
}
function efterAndring(rot) {
  rot.dispatchEvent(new Event("input", { bubbles: true }));
  uppdateraVerktygsrad();
}

function ogonblick(rot) {
  const m = aktuellMarkering();
  const block = hamtaBlock(rot);
  const pos = m && m.rot === rot ? { fi: block.indexOf(m.fran.block), fo: m.fran.off, ti: block.indexOf(m.till.block), to: m.till.off } : null;
  return { html: rot.innerHTML, pos };
}
function sparaHistorik(rot, typ = "format") {
  if (!historik.has(rot)) historik.set(rot, { fore: [], efter: [], senast: null });
  const h = historik.get(rot);
  const nu = Date.now();
  if (typ === "skriv" && h.senast?.typ === "skriv" && nu - h.senast.tid < 1500) { h.senast.tid = nu; return; }
  h.fore.push(ogonblick(rot));
  if (h.fore.length > 200) h.fore.shift();
  h.efter = [];
  h.senast = { typ, tid: nu };
}
function aterstallOgonblick(rot, o) {
  rot.innerHTML = o.html;
  const block = hamtaBlock(rot);
  if (o.pos && block[o.pos.fi] && block[o.pos.ti]) {
    rot.focus({ preventScroll: true });
    sattMarkering({ block: block[o.pos.fi], off: o.pos.fo }, o.pos.fi === o.pos.ti && o.pos.fo === o.pos.to ? undefined : { block: block[o.pos.ti], off: o.pos.to });
  }
  vantande = null;
  efterAndring(rot);
}
function angra(rot = senasteRot) {
  const h = rot && historik.get(rot);
  if (!h?.fore.length) return;
  h.efter.push(ogonblick(rot));
  h.senast = null;
  aterstallOgonblick(rot, h.fore.pop());
}
function gorOm(rot = senasteRot) {
  const h = rot && historik.get(rot);
  if (!h?.efter.length) return;
  h.fore.push(ogonblick(rot));
  h.senast = null;
  aterstallOgonblick(rot, h.efter.pop());
}

function stilVid(pos) {
  if (arKortbrytning(pos.block)) return tomStil(null);
  const lista = utanAvslutandeBr(lasSegment(pos.block));
  const [fore, efter] = delaSegment(lista, pos.off);
  const arStilbar = (s) => s.typ === "text" || s.typ === "var";
  const kalla = [...fore].reverse().find(arStilbar) || efter.find(arStilbar);
  return kalla ? { ...kalla.stil } : tomStil(pos.block);
}
function markeradeTextbitar(m) {
  const alla = hamtaBlock(m.rot);
  const a = alla.indexOf(m.fran.block);
  const b = alla.indexOf(m.till.block);
  const bitar = [];
  for (let i = a; i <= b; i++) {
    const block = alla[i];
    if (arKortbrytning(block)) continue;
    let lista = utanAvslutandeBr(lasSegment(block));
    if (i === b) lista = delaSegment(lista, m.till.off)[0];
    if (i === a) lista = delaSegment(lista, m.fran.off)[1];
    for (const seg of lista) if ((seg.typ === "text" && seg.text) || seg.typ === "var") bitar.push({ block, stil: seg.stil });
  }
  return bitar;
}
function markeradeBlock(m) {
  const alla = hamtaBlock(m.rot);
  return alla.slice(alla.indexOf(m.fran.block), alla.indexOf(m.till.block) + 1).filter((b) => !arKortbrytning(b));
}
function blockJustering(block) {
  const j = block.style.textAlign;
  return j === "center" || j === "right" || j === "justify" ? j : "left";
}
function blockLista(block) { return block.tagName === "LI" ? (block.dataset.lista || (block.parentElement?.tagName === "OL" ? "ol" : "ul")) : ""; }
function markeringslage() {
  let m = aktuellMarkering();
  if (!m && verktygsytan() === $("numberFormat")) {
    const block = hamtaBlock($("numberFormat"))[0];
    if (block) m = { rot: $("numberFormat"), fran: { block, off: blockLangd(block) }, till: { block, off: blockLangd(block) }, kollapsad: true };
  }
  if (!m) return null;
  let bitar;
  let block;
  if (m.kollapsad) {
    const stil = { ...stilVid(m.fran), ...(vantande && vantande.rot === m.rot && sammaPosition(vantande.pos, m.fran) ? vantande.stil : {}) };
    bitar = [{ block: m.fran.block, stil }];
    block = [m.fran.block];
  } else {
    bitar = markeradeTextbitar(m);
    block = markeradeBlock(m);
    if (!bitar.length) bitar = [{ block: m.fran.block, stil: stilVid(m.fran) }];
  }
  const enhetlig = (lista) => (lista.every((v) => v === lista[0]) ? lista[0] : null);
  const visadPt = (b) => avrunda((b.stil.pt ?? standardstorlek(b.block)) * textskala(b.block), 2);
  const lage = {
    b: bitar.every((x) => x.stil.b), i: bitar.every((x) => x.stil.i), u: bitar.every((x) => x.stil.u), s: bitar.every((x) => x.stil.s),
    font: enhetlig(bitar.map((x) => x.stil.font || STANDARD_TYPSNITT)),
    pt: enhetlig(bitar.map(visadPt)),
    color: enhetlig(bitar.map((x) => x.stil.color)),
    hl: enhetlig(bitar.map((x) => x.stil.hl)),
    align: enhetlig(block.map(blockJustering)),
    lista: enhetlig(block.map(blockLista))
  };
  if (m.kollapsad && vantande && vantande.rot === m.rot && sammaPosition(vantande.pos, m.fran)) {
    if ("align" in vantande.block) lage.align = vantande.block.align;
    if ("lista" in vantande.block) lage.lista = vantande.block.lista;
  }
  return lage;
}

const VAXLAR = ["b", "i", "u", "s"];
function nyStil(stil, andring, mal, block) {
  if (andring.rensa) return tomStil(block);
  const ny = { ...stil };
  for (const k of VAXLAR) if (k in mal) ny[k] = mal[k];
  if ("font" in andring) ny.font = andring.font.toLowerCase() === STANDARD_TYPSNITT.toLowerCase() ? "" : andring.font;
  if ("pt" in andring) ny.pt = andring.pt;
  if ("ptSteg" in andring) {
    const visad = (ny.pt ?? standardstorlek(block)) * textskala(block);
    ny.pt = Math.max(0.5, Math.round((visad + andring.ptSteg) * 2) / 2) / textskala(block);
  }
  if ("color" in andring) ny.color = andring.color;
  if ("hl" in andring) ny.hl = andring.hl;
  return ny;
}
function formateraInline(andring) {
  const m = aktuellMarkering();
  if (!m) return;
  const lage = markeringslage();
  const mal = {};
  for (const k of VAXLAR) if (k in andring) mal[k] = !lage[k];
  if (m.kollapsad) {
    if (!vantande || vantande.rot !== m.rot || !sammaPosition(vantande.pos, m.fran)) vantande = { rot: m.rot, pos: m.fran, stil: {}, block: {} };
    const bas = { ...stilVid(m.fran), ...vantande.stil };
    const ny = nyStil(bas, andring, mal, m.fran.block);
    for (const k of Object.keys(ny)) if (ny[k] !== stilVid(m.fran)[k] || k in vantande.stil) vantande.stil[k] = ny[k];
    aterstallMarkering(m);
    uppdateraVerktygsrad();
    return;
  }
  sparaHistorik(m.rot);
  const alla = hamtaBlock(m.rot);
  const a = alla.indexOf(m.fran.block);
  const b = alla.indexOf(m.till.block);
  for (let i = a; i <= b; i++) {
    const block = alla[i];
    if (arKortbrytning(block)) continue;
    const lista = utanAvslutandeBr(lasSegment(block));
    const slut = i === b ? m.till.off : segmentlistansLangd(lista);
    const start = i === a ? m.fran.off : 0;
    const [fore, resten] = delaSegment(lista, start);
    const [mitt, efter] = delaSegment(resten, slut - start);
    skrivSegment(block, [...fore, ...mitt.map((s) => ({ ...s, stil: nyStil(s.stil, andring, mal, block) })), ...efter]);
  }
  aterstallMarkering(m);
  efterAndring(m.rot);
}
function ersattBlockElement(gammalt, tagg, lista) {
  const mall = document.createElement(tagg);
  if (gammalt.style.textAlign) mall.style.textAlign = gammalt.style.textAlign;
  if (gammalt.style.marginLeft) mall.style.marginLeft = gammalt.style.marginLeft;
  if (lista) mall.dataset.lista = lista;
  const ny = klonaBlock(mall, utanAvslutandeBr(lasSegment(gammalt)));
  gammalt.replaceWith(ny);
  return ny;
}
function formateraBlock(typ, varde) {
  const m = aktuellMarkering();
  if (!m) return;
  if (m.kollapsad) {
    if (!vantande || vantande.rot !== m.rot || !sammaPosition(vantande.pos, m.fran)) vantande = { rot: m.rot, pos: m.fran, stil: {}, block: {} };
    const nu = typ === "align" ? blockJustering(m.fran.block) : blockLista(m.fran.block);
    const aktuellt = typ in vantande.block ? vantande.block[typ] : nu;
    const nytt = typ === "lista" && aktuellt === varde ? "" : varde;
    if (nytt === nu) delete vantande.block[typ]; else vantande.block[typ] = nytt;
    aterstallMarkering(m);
    uppdateraVerktygsrad();
    return;
  }
  sparaHistorik(m.rot);
  const block = markeradeBlock(m);
  const ersatt = new Map();
  if (typ === "align") {
    for (const b of block) b.style.textAlign = varde === "left" ? "" : varde;
  } else {
    const allaRedan = block.every((b) => blockLista(b) === varde);
    for (const b of block) ersatt.set(b, ersattBlockElement(b, allaRedan ? "p" : "li", allaRedan ? "" : varde));
    normaliseraListor(m.rot);
  }
  const fran = { block: ersatt.get(m.fran.block) || m.fran.block, off: m.fran.off };
  const till = { block: ersatt.get(m.till.block) || m.till.block, off: m.till.off };
  aterstallMarkering({ ...m, fran, till });
  efterAndring(m.rot);
}
function andraIndrag(steg) {
  const m = aktuellMarkering();
  if (!m) return;
  sparaHistorik(m.rot);
  for (const b of markeradeBlock(m)) {
    const nu = parseFloat(b.style.marginLeft) || 0;
    const nytt = begransa(nu + steg * 2, 0, 12);
    b.style.marginLeft = nytt ? `${nytt}em` : "";
  }
  aterstallMarkering(m);
  efterAndring(m.rot);
}
function infogaKortbrytning() {
  const m = aktuellMarkering();
  if (!m || m.rot.dataset.redigerare === "format") return;
  sparaHistorik(m.rot);
  const utfall = ersattOmrade(m.rot, m.fran, m.till, [skapaKortbrytning()], { slaIhop: false });
  m.rot.focus({ preventScroll: true });
  if (utfall.efter?.block?.isConnected) sattMarkering(utfall.efter);
  vantande = null;
  efterAndring(m.rot);
}
function klistraInHtml(html, text = "") {
  const m = aktuellMarkering();
  if (!m) return;
  if (m.rot.dataset.redigerare === "format") {
    aterstallMarkering(m);
    document.execCommand("insertText", false, text.trim().replace(/[\r\n]+/g, " "));
    return;
  }
  const block = html ? kanonisera(html, { losTypsnitt: true }) : textTillBlock(text);
  if (!block.length) return;
  sparaHistorik(m.rot, "klistra");
  const utfall = ersattOmrade(m.rot, m.fran, m.till, block);
  m.rot.focus({ preventScroll: true });
  if (utfall.efter?.block?.isConnected) sattMarkering(utfall.efter, utfall.efter, false);
  vantande = null;
  laddaTypsnittIManus();
  efterAndring(m.rot);
}
async function klistraInFranUrklipp() {
  let data;
  try {
    if (window.talkortsBrygga?.lasUrklipp) data = await window.talkortsBrygga.lasUrklipp();
    else if (navigator.clipboard?.read) {
      const poster = await navigator.clipboard.read();
      const post = poster[0];
      data = {
        html: post?.types.includes("text/html") ? await (await post.getType("text/html")).text() : "",
        text: post?.types.includes("text/plain") ? await (await post.getType("text/plain")).text() : ""
      };
    }
  } catch { data = null; }
  if (!data) { avisering("Urklippet kunde inte läsas. Klistra in med tangentbordet i stället."); return; }
  if (!data.html && !data.text) { avisering("Urklippet är tomt."); return; }
  klistraInHtml(data.html, data.text);
}

function skrivVantande(rot, pos, text) {
  sparaHistorik(rot, "format");
  let block = pos.block;
  let off = pos.off;
  const blockAndring = vantande.block;
  if ("align" in blockAndring || "lista" in blockAndring) {
    const lista = "lista" in blockAndring ? blockAndring.lista : blockLista(pos.block);
    const mall = document.createElement(lista ? "li" : (/^H[1-6]$/.test(pos.block.tagName) ? pos.block.tagName : "p"));
    if (lista) mall.dataset.lista = lista;
    const justering = "align" in blockAndring ? blockAndring.align : blockJustering(pos.block);
    if (justering !== "left") mall.style.textAlign = justering;
    const tomtBlock = blockLangd(pos.block) === 0;
    if (tomtBlock) {
      block = ersattBlockElement(pos.block, mall.tagName.toLowerCase(), lista);
      block.style.textAlign = mall.style.textAlign;
      normaliseraListor(rot);
    } else {
      skrivSegment(mall, []);
      const utfall = ersattOmrade(rot, pos, pos, [mall], { slaIhop: false });
      const alla = hamtaBlock(rot);
      block = utfall.forsta && blockLangd(utfall.forsta) === 0 ? utfall.forsta : alla[alla.indexOf(utfall.forsta) + 1];
    }
    off = 0;
  }
  const bas = stilVid(pos);
  const stil = { ...bas, ...vantande.stil };
  const [fore, efter] = delaSegment(utanAvslutandeBr(lasSegment(block)), off);
  skrivSegment(block, [...fore, { typ: "text", text, stil }, ...efter]);
  vantande = null;
  rot.focus({ preventScroll: true });
  sattMarkering({ block, off: off + text.length }, undefined, false);
  efterAndring(rot);
}

function kopplaRedigerare() {
  try { document.execCommand("defaultParagraphSeparator", false, "p"); } catch { }
  document.addEventListener("beforeinput", (h) => {
    const rot = hittaRot(h.target);
    if (!rot) return;
    const typ = h.inputType;
    if (typ === "historyUndo") { h.preventDefault(); angra(rot); return; }
    if (typ === "historyRedo") { h.preventDefault(); gorOm(rot); return; }
    if (typ.startsWith("format")) {
      h.preventDefault();
      const karta = { formatBold: "b", formatItalic: "i", formatUnderline: "u", formatStrikeThrough: "s" };
      if (karta[typ]) formateraInline({ [karta[typ]]: "vaxla" });
      return;
    }
    if (typ === "insertFromPaste" || typ === "insertFromDrop") return;
    if (rot.dataset.redigerare === "format" && (typ === "insertParagraph" || typ === "insertLineBreak")) { h.preventDefault(); return; }
    const m = aktuellMarkering();
    if ((typ === "insertText" || typ === "insertReplacementText") && h.data && m?.kollapsad && vantande && vantande.rot === rot && sammaPosition(vantande.pos, m.fran)) {
      h.preventDefault();
      skrivVantande(rot, m.fran, h.data);
      return;
    }
    if (typ === "insertParagraph" && vantande && vantande.rot === rot) {
      const sparat = vantande;
      setTimeout(() => {
        const ny = aktuellMarkering();
        if (!ny?.kollapsad) return;
        vantande = { ...sparat, pos: ny.fran };
        if ("align" in sparat.block || "lista" in sparat.block) {
          if (blockLangd(ny.fran.block) === 0) {
            const lista = "lista" in sparat.block ? sparat.block.lista : blockLista(ny.fran.block);
            let b = ny.fran.block;
            if (lista !== blockLista(b)) { b = ersattBlockElement(b, lista ? "li" : "p", lista); normaliseraListor(rot); }
            if ("align" in sparat.block) b.style.textAlign = sparat.block.align === "left" ? "" : sparat.block.align;
            vantande.block = {};
            sattMarkering({ block: b, off: 0 });
            vantande.pos = { block: b, off: 0 };
          }
        }
        if (!Object.keys(vantande.stil).length && !Object.keys(vantande.block).length) vantande = null;
        uppdateraVerktygsrad();
      }, 0);
    }
    sparaHistorik(rot, "skriv");
  });
  document.addEventListener("input", (h) => {
    const rot = hittaRot(h.target);
    if (!rot || rot !== h.target) return;
    const m = aktuellMarkering();
    const pos = m && m.rot === rot ? { fi: hamtaBlock(rot).indexOf(m.fran.block), fo: m.fran.off } : null;
    if (sakerstallStruktur(rot) && pos) {
      const b = hamtaBlock(rot)[pos.fi];
      if (b) sattMarkering({ block: b, off: Math.min(pos.fo, blockLangd(b)) });
    }
  }, true);
  document.addEventListener("paste", (h) => {
    const rot = hittaRot(h.target);
    if (!rot) return;
    h.preventDefault();
    klistraInHtml(h.clipboardData.getData("text/html"), h.clipboardData.getData("text/plain"));
  });
  document.addEventListener("keydown", (h) => {
    const rot = hittaRot(h.target);
    if (!rot || !(h.ctrlKey || h.metaKey) || h.altKey) return;
    const tangent = h.key.toLowerCase();
    const karta = { b: "b", i: "i", u: "u" };
    if (karta[tangent] && !h.shiftKey) { h.preventDefault(); formateraInline({ [karta[tangent]]: "vaxla" }); }
    else if (tangent === "z" && !h.shiftKey) { h.preventDefault(); angra(rot); }
    else if (tangent === "y" || (tangent === "z" && h.shiftKey)) { h.preventDefault(); gorOm(rot); }
    else if (tangent === "enter") { h.preventDefault(); infogaKortbrytning(); }
  });
  document.addEventListener("selectionchange", () => {
    const sel = getSelection();
    if (!sel.rangeCount) return;
    const r = sel.getRangeAt(0);
    const rot = hittaRot(r.startContainer);
    if (!rot || !rot.contains(r.endContainer)) return;
    const m = rakMarkering();
    if (!m) return;
    senasteRot = rot;
    sparadMarkering = m;
    if (vantande && (vantande.rot !== rot || !m.kollapsad || !sammaPosition(vantande.pos, m.fran))) vantande = null;
    uppdateraVerktygsrad();
  });
  kopplaVerktygsrad();
}

const KNAPPLAGE = {
  bold: (l) => l.b, italic: (l) => l.i, underline: (l) => l.u, strike: (l) => l.s,
  "align-left": (l) => l.align === "left", "align-center": (l) => l.align === "center", "align-right": (l) => l.align === "right", "align-justify": (l) => l.align === "justify",
  ul: (l) => l.lista === "ul", ol: (l) => l.lista === "ol"
};
function formateraPt(tal) { return String(avrunda(tal, 2)).replace(/\.0+$/, ""); }
function uppdateraVerktygsrad() {
  const lage = markeringslage();
  for (const [kommando, test] of Object.entries(KNAPPLAGE)) {
    const knapp = document.querySelector(`[data-kommando="${kommando}"]`);
    knapp?.setAttribute("aria-pressed", String(Boolean(lage && test(lage))));
  }
  if (!lage) return;
  $("fontButtonLabel").textContent = lage.font ?? "";
  $("fontButtonLabel").style.fontFamily = lage.font ? fontStack(lage.font) : "";
  if (document.activeElement !== $("fontSize")) $("fontSize").value = lage.pt === null ? "" : formateraPt(lage.pt);
  const satt = (id, farg, standard) => {
    const linje = $(id);
    linje.classList.toggle("is-mixed", farg === null);
    linje.style.setProperty("--farg", farg === null ? "transparent" : (farg || standard));
  };
  satt("textColorLine", lage.color, "#202124");
  satt("highlightLine", lage.hl, "transparent");
}
function kopplaVerktygsrad() {
  const rad = $("manusToolbar");
  rad.addEventListener("mousedown", (h) => { if (h.target.closest("button")) h.preventDefault(); });
  const kommandon = {
    undo: () => angra(), redo: () => gorOm(),
    bold: () => formateraInline({ b: "vaxla" }), italic: () => formateraInline({ i: "vaxla" }),
    underline: () => formateraInline({ u: "vaxla" }), strike: () => formateraInline({ s: "vaxla" }),
    "align-left": () => formateraBlock("align", "left"), "align-center": () => formateraBlock("align", "center"),
    "align-right": () => formateraBlock("align", "right"), "align-justify": () => formateraBlock("align", "justify"),
    ul: () => formateraBlock("lista", "ul"), ol: () => formateraBlock("lista", "ol"),
    indent: () => andraIndrag(1), outdent: () => andraIndrag(-1),
    break: infogaKortbrytning, clear: () => formateraInline({ rensa: true }), paste: klistraInFranUrklipp
  };
  for (const knapp of rad.querySelectorAll("[data-kommando]")) {
    knapp.addEventListener("click", () => kommandon[knapp.dataset.kommando]?.());
  }
  const storlek = $("fontSize");
  const anvandStorlek = () => {
    const tal = Number(String(storlek.value).replace(",", "."));
    if (!Number.isFinite(tal) || tal <= 0) { uppdateraVerktygsrad(); return; }
    const pt = Math.max(0.5, Math.round(tal * 2) / 2);
    formateraInline({ pt: pt / textskala(aktuellMarkering()?.fran.block) });
    storlek.value = formateraPt(pt);
  };
  storlek.addEventListener("change", anvandStorlek);
  storlek.addEventListener("keydown", (h) => {
    if (h.key === "Enter") { h.preventDefault(); anvandStorlek(); }
    if (h.key === "ArrowUp" || h.key === "ArrowDown") { h.preventDefault(); formateraInline({ ptSteg: h.key === "ArrowUp" ? 0.5 : -0.5 }); storlek.focus(); }
  });
  $("fontSizeUp").addEventListener("click", () => formateraInline({ ptSteg: 0.5 }));
  $("fontSizeDown").addEventListener("click", () => formateraInline({ ptSteg: -0.5 }));
}
