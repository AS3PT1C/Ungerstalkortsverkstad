"use strict";

const STANDARD_PT = 12;
const STANDARD_TYPSNITT = "Inter";
const RUBRIK_EM = { H1: 2, H2: 1.5, H3: 1.17, H4: 1, H5: 0.83, H6: 0.67 };
const BLOCKTAGGAR = new Set(["P", "H1", "H2", "H3", "H4", "H5", "H6", "LI"]);
const OSAKRA_TAGGAR = new Set(["SCRIPT", "IFRAME", "OBJECT", "EMBED", "FORM", "INPUT", "BUTTON", "TEXTAREA", "SELECT", "VIDEO", "AUDIO", "LINK", "META", "BASE", "TITLE", "NOSCRIPT", "SVG", "MATH", "TEMPLATE"]);
const MARKERINGSGUL = "#ffff00";

function arKortbrytning(element) { return element?.nodeType === 1 && element.classList.contains("kortbrytning"); }
function arBlock(element) { return element?.nodeType === 1 && (BLOCKTAGGAR.has(element.tagName) || arKortbrytning(element)); }
function skapaKortbrytning() {
  const element = document.createElement("div");
  element.className = "kortbrytning";
  element.contentEditable = "false";
  return element;
}

function tomStil(block) { return { b: /^H[1-6]$/.test(block?.tagName || ""), i: false, u: false, s: false, font: "", pt: null, color: "", hl: "" }; }
function arFormatBlock(block) { return Boolean(block?.dataset?.format); }
function standardstorlek(block) { return arFormatBlock(block) ? tillstand.numberSize : STANDARD_PT * (RUBRIK_EM[block?.tagName] || 1); }
function textskala(block) { return arFormatBlock(block) ? 1 : tillstand.textScale; }
function forstaTypsnitt(lista) {
  const namn = String(lista || "").split(",")[0]?.trim().replace(/^["']|["']$/g, "") || "";
  return /^(inherit|initial|unset|serif|sans-serif|monospace|cursive|fantasy|system-ui)$/i.test(namn) ? "" : namn;
}
function tolkaPt(varde) {
  const m = String(varde || "").trim().match(/^([\d.]+)(pt|px)$/i);
  if (!m) return null;
  return m[2].toLowerCase() === "px" ? Number(m[1]) * 0.75 : Number(m[1]);
}
function lasStil(nod, block) {
  const stil = tomStil(block);
  const kedja = [];
  for (let element = nod.nodeType === 1 ? nod : nod.parentElement; element && element !== block; element = element.parentElement) kedja.unshift(element);
  for (const element of kedja) {
    const t = element.tagName;
    if (t === "B" || t === "STRONG") stil.b = true;
    if (t === "I" || t === "EM") stil.i = true;
    if (t === "U" || t === "INS") stil.u = true;
    if (t === "S" || t === "STRIKE" || t === "DEL") stil.s = true;
    if (t === "MARK") stil.hl = MARKERINGSGUL;
    if (t === "FONT") {
      if (element.getAttribute("face")) stil.font = forstaTypsnitt(element.getAttribute("face"));
      if (element.getAttribute("color")) stil.color = normaliseraFarg(element.getAttribute("color"));
    }
    const s = element.style;
    if (!s) continue;
    const vikt = s.fontWeight;
    if (vikt) stil.b = vikt === "bold" || vikt === "bolder" || Number(vikt) >= 600;
    if (s.fontStyle) stil.i = s.fontStyle === "italic" || s.fontStyle === "oblique";
    const dek = `${s.textDecorationLine || ""} ${s.textDecoration || ""}`;
    if (/underline/.test(dek)) stil.u = true;
    if (/line-through/.test(dek)) stil.s = true;
    if (s.fontFamily) stil.font = forstaTypsnitt(s.fontFamily);
    if (element.dataset?.pt) stil.pt = Number(element.dataset.pt);
    else if (s.fontSize && tolkaPt(s.fontSize) !== null) stil.pt = avrunda(tolkaPt(s.fontSize) / textskala(block), 4);
    if (s.color) stil.color = normaliseraFarg(s.color);
    const bg = normaliseraFarg(s.backgroundColor || s.background || "");
    if (bg) stil.hl = bg;
  }
  if (stil.font.toLowerCase() === STANDARD_TYPSNITT.toLowerCase()) stil.font = "";
  if (normaliseraFarg(stil.color) === "#202124") stil.color = "";
  return stil;
}
function lika(a, b) { return a.b === b.b && a.i === b.i && a.u === b.u && a.s === b.s && a.font === b.font && a.pt === b.pt && a.color === b.color && a.hl === b.hl; }
function arStandardStil(stil, block) { return lika(stil, tomStil(block)); }
function fontStack(namn) { return `"${namn}", Inter, sans-serif`; }
function sattSpannStil(span, stil, block) {
  const s = span.style;
  if (stil.b !== tomStil(block).b) s.fontWeight = stil.b ? "700" : "400";
  if (stil.i) s.fontStyle = "italic";
  const linjer = [stil.u && "underline", stil.s && "line-through"].filter(Boolean).join(" ");
  if (linjer) s.textDecorationLine = linjer;
  if (stil.font) s.fontFamily = fontStack(stil.font);
  if (stil.pt !== null) { span.dataset.pt = String(avrunda(stil.pt, 4)); s.fontSize = `${avrunda(stil.pt * textskala(block), 3)}pt`; }
  if (stil.color) s.color = stil.color;
  if (stil.hl) s.backgroundColor = stil.hl;
}

function lasSegment(block) {
  const ut = [];
  const besok = (nod) => {
    if (nod.nodeType === 3) { if (nod.nodeValue) ut.push({ typ: "text", text: nod.nodeValue, stil: lasStil(nod, block) }); return; }
    if (nod.nodeType !== 1) return;
    if (nod.tagName === "BR") { ut.push({ typ: "br", stil: lasStil(nod, block) }); return; }
    if (nod.dataset.var) { ut.push({ typ: "var", var: nod.dataset.var, stil: lasStil(nod, block) }); return; }
    if (nod.tagName === "IMG") { ut.push({ typ: "img", element: nod.cloneNode(false), stil: lasStil(nod, block) }); return; }
    for (const barn of nod.childNodes) besok(barn);
  };
  for (const barn of block.childNodes) besok(barn);
  return ut;
}
function segmentLangd(seg) { return seg.typ === "text" ? seg.text.length : 1; }
function segmentlistansLangd(lista) { return lista.reduce((s, x) => s + segmentLangd(x), 0); }
function delaSegment(lista, off) {
  const fore = [];
  const efter = [];
  let pos = 0;
  for (const seg of lista) {
    const langd = segmentLangd(seg);
    if (pos + langd <= off) fore.push(seg);
    else if (pos >= off) efter.push(seg);
    else {
      const del = off - pos;
      fore.push({ ...seg, text: seg.text.slice(0, del) });
      efter.push({ ...seg, text: seg.text.slice(del) });
    }
    pos += langd;
  }
  return [fore, efter];
}
function skrivSegment(block, lista) {
  const barn = [];
  let forra = null;
  for (const seg of lista) {
    if (seg.typ === "text" && !seg.text) continue;
    if (seg.typ === "text" && forra?.typ === "text" && lika(forra.stil, seg.stil)) { forra.text += seg.text; continue; }
    forra = seg.typ === "text" ? { ...seg } : seg;
    barn.push(forra);
  }
  const noder = barn.map((seg) => {
    let nod = seg.typ === "text" ? document.createTextNode(seg.text) : seg.typ === "br" ? document.createElement("br") : seg.typ === "var" ? skapaBricka(seg.var) : seg.element.cloneNode(false);
    if (seg.typ !== "br" && !arStandardStil(seg.stil, block)) {
      const span = document.createElement("span");
      sattSpannStil(span, seg.stil, block);
      span.appendChild(nod);
      nod = span;
    }
    return nod;
  });
  if (!noder.length || barn[barn.length - 1].typ === "br") noder.push(document.createElement("br"));
  block.replaceChildren(...noder);
}
function blocketsText(block) { return lasSegment(block).map((s) => (s.typ === "text" ? s.text : s.typ === "br" ? "\n" : " ")).join(""); }
function blockLangd(block) {
  const lista = lasSegment(block);
  if (lista.length && lista[lista.length - 1].typ === "br") lista.pop();
  return segmentlistansLangd(lista);
}

function hamtaBlock(rot) {
  return [...rot.querySelectorAll("p, h1, h2, h3, h4, h5, h6, li, div.kortbrytning")]
    .filter((element) => !element.parentElement.closest("p, h1, h2, h3, h4, h5, h6, li, .kortbrytning") || element.parentElement === rot);
}
function narmasteBlock(rot, nod) {
  for (let element = nod?.nodeType === 1 ? nod : nod?.parentElement; element && element !== rot; element = element.parentElement) if (arBlock(element)) return element;
  return null;
}
function arAtom(n) { return n.tagName === "BR" || n.tagName === "IMG" || Boolean(n.dataset?.var); }
function domTillOff(block, nod, offset) {
  const bricka = (nod.nodeType === 1 ? nod : nod.parentElement)?.closest?.("[data-var]");
  if (bricka && bricka !== nod && block.contains(bricka)) { nod = bricka.parentNode; offset = [...nod.childNodes].indexOf(bricka) + 1; }
  let pos = 0;
  let klar = false;
  const besok = (n) => {
    if (klar) return;
    if (n === nod && n.nodeType === 3) { pos += offset; klar = true; return; }
    if (n === nod) {
      for (let i = 0; i < offset && i < n.childNodes.length; i++) besok(n.childNodes[i]);
      klar = true;
      return;
    }
    if (n.nodeType === 3) { pos += n.nodeValue.length; return; }
    if (n.nodeType !== 1) return;
    if (arAtom(n)) { pos += 1; return; }
    for (const barn of n.childNodes) { besok(barn); if (klar) return; }
  };
  if (nod === block) { for (let i = 0; i < offset && i < block.childNodes.length; i++) besok(block.childNodes[i]); return pos; }
  for (const barn of block.childNodes) { besok(barn); if (klar) break; }
  return pos;
}
function offTillDom(block, off, foredraSenare = false) {
  let kvar = off;
  let sista = null;
  const lov = [];
  const besok = (n) => {
    if (n.nodeType === 3) { lov.push(n); return; }
    if (n.nodeType !== 1) return;
    if (arAtom(n)) { lov.push(n); return; }
    for (const barn of n.childNodes) besok(barn);
  };
  for (const barn of block.childNodes) besok(barn);
  for (const n of lov) {
    const langd = n.nodeType === 3 ? n.nodeValue.length : 1;
    if (n.nodeType === 3 && (kvar < langd || (kvar === langd && !foredraSenare))) return [n, kvar];
    if (n.nodeType !== 3 && kvar === 0) return [n.parentNode, [...n.parentNode.childNodes].indexOf(n)];
    kvar -= langd;
    sista = n;
  }
  if (sista && sista.nodeType === 3) return [sista, sista.nodeValue.length];
  if (sista) return [sista.parentNode, [...sista.parentNode.childNodes].indexOf(sista) + 1];
  return [block, 0];
}
function positionFranDom(rot, nod, offset) {
  let block = narmasteBlock(rot, nod);
  if (!block && (nod === rot || rot.contains(nod))) {
    const lista = hamtaBlock(rot);
    if (!lista.length) return null;
    const barn = nod === rot ? rot.childNodes[offset] : null;
    block = (barn && lista.find((b) => b === barn || b.contains(barn) || barn.contains?.(b))) || lista[lista.length - 1];
    return { block, off: barn ? 0 : blockLangd(block) };
  }
  return block ? { block, off: domTillOff(block, nod, offset) } : null;
}
function sattMarkering(fran, till = fran, foredraSenare = true) {
  const r = document.createRange();
  const [a, ao] = offTillDom(fran.block, fran.off, foredraSenare);
  r.setStart(a, ao);
  if (till !== fran) { const [b, bo] = offTillDom(till.block, till.off, false); r.setEnd(b, bo); }
  else r.collapse(true);
  const sel = getSelection();
  sel.removeAllRanges();
  sel.addRange(r);
}

function sakerstallStruktur(rot) {
  let andrad = false;
  let lopande = null;
  for (const nod of [...rot.childNodes]) {
    const arInline = nod.nodeType === 3 || (nod.nodeType === 1 && !arBlock(nod) && !["UL", "OL", "DIV", "BLOCKQUOTE", "H1", "H2", "H3", "H4", "H5", "H6"].includes(nod.tagName));
    if (arInline) {
      if (nod.nodeType === 3 && !nod.nodeValue.trim() && !lopande) { if (/\n/.test(nod.nodeValue) || !nod.nodeValue) { nod.remove(); andrad = true; } continue; }
      if (!lopande) { lopande = document.createElement("p"); rot.insertBefore(lopande, nod); }
      lopande.appendChild(nod);
      andrad = true;
      continue;
    }
    lopande = null;
    if (nod.tagName === "DIV" && !arKortbrytning(nod)) {
      const p = document.createElement("p");
      if (nod.style.textAlign) p.style.textAlign = nod.style.textAlign;
      p.append(...nod.childNodes);
      nod.replaceWith(p);
      andrad = true;
    }
  }
  if (!rot.firstChild) { const p = document.createElement("p"); p.appendChild(document.createElement("br")); rot.appendChild(p); andrad = true; }
  return andrad;
}
function normaliseraListor(rot) {
  for (const lista of [...rot.querySelectorAll("ul, ol")]) {
    for (const barn of [...lista.children]) {
      if (barn.tagName === "LI") continue;
      const efter = lista.cloneNode(false);
      let n = barn.nextSibling;
      while (n) { const nasta = n.nextSibling; efter.appendChild(n); n = nasta; }
      lista.after(barn);
      if (efter.childNodes.length) barn.after(efter);
    }
    for (const li of lista.children) li.dataset.lista = lista.tagName.toLowerCase();
  }
  for (const li of [...rot.querySelectorAll("li")]) {
    if (li.parentElement && /^(UL|OL)$/.test(li.parentElement.tagName)) continue;
    const typ = li.dataset.lista === "ol" ? "ol" : "ul";
    const forra = li.previousElementSibling;
    if (forra && forra.tagName === typ.toUpperCase()) forra.appendChild(li);
    else { const ny = document.createElement(typ); li.before(ny); ny.appendChild(li); }
  }
  for (const lista of [...rot.querySelectorAll("ul, ol")]) {
    if (!lista.children.length) { lista.remove(); continue; }
    const nasta = lista.nextElementSibling;
    if (nasta && nasta.tagName === lista.tagName) { lista.append(...nasta.childNodes); nasta.remove(); }
  }
}

function klonaBlock(mall, segment) {
  const ny = document.createElement(mall.tagName === "DIV" ? "p" : mall.tagName);
  if (mall.style?.textAlign) ny.style.textAlign = mall.style.textAlign;
  if (mall.style?.marginLeft) ny.style.marginLeft = mall.style.marginLeft;
  if (mall.dataset?.lista) ny.dataset.lista = mall.dataset.lista;
  if (mall.dataset?.format) ny.dataset.format = mall.dataset.format;
  if (ny.tagName === "LI" && !ny.dataset.lista && mall.parentElement) ny.dataset.lista = mall.parentElement.tagName === "OL" ? "ol" : "ul";
  skrivSegment(ny, segment);
  return ny;
}
function utanAvslutandeBr(lista) { return lista.length && lista[lista.length - 1].typ === "br" ? lista.slice(0, -1) : lista; }

function ersattOmrade(rot, fran, till, nyaBlock, { slaIhop = true } = {}) {
  const alla = hamtaBlock(rot);
  const startIndex = alla.indexOf(fran.block);
  const slutIndex = alla.indexOf(till.block);
  const fore = arKortbrytning(fran.block) ? [] : delaSegment(utanAvslutandeBr(lasSegment(fran.block)), fran.off)[0];
  const efter = arKortbrytning(till.block) ? [] : delaSegment(utanAvslutandeBr(lasSegment(till.block)), till.off)[1];
  const nya = nyaBlock.map((b) => (arKortbrytning(b) ? skapaKortbrytning() : klonaBlock(b, utanAvslutandeBr(lasSegment(b)))));
  const resultat = [];
  let efterPos = null;
  const kanSlas = (b) => b && !arKortbrytning(b) && slaIhop;
  if (!nya.length) {
    const b = klonaBlock(arKortbrytning(fran.block) ? document.createElement("p") : fran.block, [...fore, ...efter]);
    resultat.push(b);
    efterPos = { block: b, off: segmentlistansLangd(fore) };
  } else {
    if (fore.length && kanSlas(nya[0])) nya[0] = klonaBlock(fran.block, [...fore, ...utanAvslutandeBr(lasSegment(nya[0]))]);
    else if (fore.length) resultat.push(klonaBlock(fran.block, fore));
    resultat.push(...nya);
    const sista = resultat[resultat.length - 1];
    const sistaLangd = arKortbrytning(sista) ? 0 : blockLangd(sista);
    if (efter.length && kanSlas(sista)) {
      resultat[resultat.length - 1] = klonaBlock(sista, [...utanAvslutandeBr(lasSegment(sista)), ...efter]);
      efterPos = { block: resultat[resultat.length - 1], off: sistaLangd };
    } else if (efter.length || arKortbrytning(sista)) {
      const svans = klonaBlock(arKortbrytning(till.block) ? document.createElement("p") : till.block, efter);
      if (efter.length || !alla[slutIndex + 1] || arKortbrytning(alla[slutIndex + 1])) resultat.push(svans);
      efterPos = arKortbrytning(sista) ? null : { block: sista, off: sistaLangd };
      if (!efterPos) efterPos = resultat[resultat.length - 1] !== sista ? { block: resultat[resultat.length - 1], off: 0 } : { block: alla[slutIndex + 1], off: 0 };
    } else efterPos = { block: sista, off: sistaLangd };
  }
  let ankare = fran.block;
  if (/^(UL|OL)$/.test(ankare.parentElement?.tagName) && ankare.parentElement !== rot) {
    const lista = ankare.parentElement;
    if (ankare.previousElementSibling) {
      const ny = lista.cloneNode(false);
      let n = ankare;
      while (n) { const nasta = n.nextSibling; ny.appendChild(n); n = nasta; }
      lista.after(ny);
      ankare = ny;
    } else ankare = lista;
  }
  for (const b of resultat) ankare.parentNode.insertBefore(b, ankare);
  for (const b of alla.slice(startIndex, slutIndex + 1)) b.remove();
  normaliseraListor(rot);
  return { efter: efterPos, forsta: resultat[0] };
}

const SPARR = { font: "zz-ingen-font", px: 13.37, color: "rgb(1, 2, 3)" };
function rensaHtml(html) {
  const mall = document.createElement("template");
  mall.innerHTML = String(html || "");
  for (const element of [...mall.content.querySelectorAll("*")]) {
    if (OSAKRA_TAGGAR.has(element.tagName.toUpperCase())) { element.remove(); continue; }
    for (const attr of [...element.attributes]) {
      const namn = attr.name.toLowerCase();
      if (namn.startsWith("on") || namn === "srcdoc" || namn === "href" || namn === "action") element.removeAttribute(attr.name);
      if (namn === "src" && !/^data:image\//i.test(attr.value.trim())) element.removeAttribute(attr.name);
    }
    if (element.tagName === "IMG" && !element.getAttribute("src")) element.remove();
  }
  return mall.content;
}
function kanonisera(html, { losTypsnitt: losa = false } = {}) {
  const innehall = rensaHtml(html);
  const vard = document.createElement("div");
  vard.style.cssText = `position:fixed;left:-20000px;top:0;width:800px;visibility:hidden;font-family:${SPARR.font};font-size:${SPARR.px}px;color:${SPARR.color};font-weight:400;font-style:normal;line-height:1.2`;
  document.body.appendChild(vard);
  const skugga = vard.attachShadow({ mode: "open" });
  skugga.appendChild(innehall);
  const arBlockVisning = (element) => {
    if (arKortbrytning(element)) return true;
    const d = getComputedStyle(element).display;
    return /^(block|list-item|table-cell|table-caption|flex|grid|flow-root)$/.test(d) || BLOCKTAGGAR.has(element.tagName) || element.tagName === "DIV";
  };
  const lov = [];
  const besok = (nod, block) => {
    if (nod.nodeType === 3) { if (nod.nodeValue) lov.push({ nod, block }); return; }
    if (nod.nodeType !== 1 || nod.tagName === "STYLE") return;
    if (arKortbrytning(nod)) { lov.push({ brytning: true }); return; }
    if (nod.tagName === "BR" || nod.tagName === "IMG") { lov.push({ nod, block }); return; }
    const nyttBlock = arBlockVisning(nod) ? nod : block;
    for (const barn of nod.childNodes) besok(barn, nyttBlock);
  };
  for (const barn of skugga.childNodes) besok(barn, null);
  const pxTillPt = (px) => avrunda(px * 0.75, 2);
  const lovMedStil = lov.map((l) => {
    if (l.brytning) return l;
    const element = l.nod.nodeType === 1 ? l.nod : l.nod.parentElement;
    const cs = getComputedStyle(element);
    const blockTagg = l.block ? utTagg(l.block) : "P";
    const stil = { b: Number(cs.fontWeight) >= 600, i: /italic|oblique/.test(cs.fontStyle), u: false, s: false, font: "", pt: null, color: "", hl: "" };
    for (let a = element; a && a !== vard && a.nodeType === 1; a = a.parentElement || a.getRootNode().host) {
      if (a === vard) break;
      const acs = getComputedStyle(a);
      if (/underline/.test(acs.textDecorationLine)) stil.u = true;
      if (/line-through/.test(acs.textDecorationLine)) stil.s = true;
      if (a === l.block) break;
      if (!stil.hl) stil.hl = normaliseraFarg(acs.backgroundColor);
      if (stil.pt === null && a.dataset?.pt) stil.pt = Number(a.dataset.pt);
    }
    const font = forstaTypsnitt(cs.fontFamily);
    stil.font = font.toLowerCase() === SPARR.font ? "" : font;
    const px = parseFloat(cs.fontSize);
    const vantatPx = SPARR.px * (RUBRIK_EM[blockTagg] || 1);
    if (stil.pt === null && Math.abs(px - vantatPx) > 0.05) stil.pt = avrunda(pxTillPt(px) / tillstand.textScale, 4);
    stil.color = cs.color === SPARR.color ? "" : normaliseraFarg(cs.color);
    if (stil.color === "#202124" || stil.color === "#000000") stil.color = "";
    return { ...l, stil, text: l.nod.nodeType === 3 ? l.nod.nodeValue.replace(/\s+/g, (m) => (m.includes("\u00a0") ? m : " ")) : "", tagg: blockTagg };
  });
  if (losa) losTypsnittVidInklistring(lovMedStil.filter((l) => !l.brytning && l.nod.nodeType === 3));
  const ut = [];
  let aktuellt = null;
  let aktuelltKalla = undefined;
  for (const l of lovMedStil) {
    if (l.brytning) { ut.push({ brytning: true }); aktuellt = null; aktuelltKalla = undefined; continue; }
    if (!aktuellt || l.block !== aktuelltKalla) {
      aktuelltKalla = l.block;
      const cs = l.block ? getComputedStyle(l.block) : null;
      aktuellt = { tagg: l.tagg, align: cs && /^(center|right|justify|end)$/.test(cs.textAlign) ? cs.textAlign.replace("end", "right") : "", lista: l.tagg === "LI" ? (l.block.closest("ol") ? "ol" : "ul") : "", segment: [] };
      ut.push(aktuellt);
    }
    if (l.nod.nodeType === 3) aktuellt.segment.push({ typ: "text", text: l.text, stil: l.stil });
    else if (l.nod.tagName === "BR") aktuellt.segment.push({ typ: "br", stil: l.stil });
    else aktuellt.segment.push({ typ: "img", element: l.nod.cloneNode(false), stil: l.stil });
  }
  vard.remove();
  const block = [];
  for (const b of ut) {
    if (b.brytning) { block.push(skapaKortbrytning()); continue; }
    const seg = b.segment;
    if (seg[0]?.typ === "text") seg[0] = { ...seg[0], text: seg[0].text.replace(/^ +/, "") };
    const sist = seg[seg.length - 1];
    if (sist?.typ === "text") seg[seg.length - 1] = { ...sist, text: sist.text.replace(/ +$/, "") };
    if (seg.length && !seg.some((s) => s.typ !== "text" || s.text) && ut.length > 1) continue;
    const element = document.createElement(b.tagg);
    if (b.align) element.style.textAlign = b.align;
    if (b.lista) element.dataset.lista = b.lista;
    skrivSegment(element, seg);
    block.push(element);
  }
  return block;
}
function utTagg(element) {
  if (/^H[1-6]$/.test(element.tagName)) return element.tagName;
  if (element.tagName === "LI" || getComputedStyle(element).display === "list-item") return "LI";
  return "P";
}
function textTillBlock(text) {
  return String(text || "").replace(/\r\n?/g, "\n").split("\n").map((rad) => {
    const p = document.createElement("p");
    skrivSegment(p, rad ? [{ typ: "text", text: rad, stil: tomStil(p) }] : []);
    return p;
  });
}
function laddaManusHtml(html) {
  const rot = $("source");
  rot.replaceChildren(...kanonisera(html));
  sakerstallStruktur(rot);
  normaliseraListor(rot);
}
