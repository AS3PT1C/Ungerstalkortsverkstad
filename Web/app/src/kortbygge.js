"use strict";

let matNod = null;
let kortlek = [];

function kortmatt() {
  const bredd = (210 - 2 * tillstand.marginX - (tillstand.cols - 1) * tillstand.gapX) / tillstand.cols;
  const hojd = (297 - 2 * tillstand.marginY - (tillstand.rows - 1) * tillstand.gapY) / tillstand.rows;
  return { breddMm: Math.max(4, bredd), hojdMm: Math.max(4, hojd), perSida: tillstand.cols * tillstand.rows };
}
function rotstorlek() { return `${avrunda(STANDARD_PT * tillstand.textScale, 3)}pt`; }
function matningsnod() {
  if (matNod?.isConnected) return matNod;
  matNod = document.createElement("div");
  matNod.className = "card-text";
  matNod.setAttribute("aria-hidden", "true");
  matNod.style.cssText = "position:absolute;left:-100000px;top:0;visibility:hidden;font-family:Inter,sans-serif;";
  document.body.appendChild(matNod);
  return matNod;
}
const matcache = new Map();
function tomMatcache() { matcache.clear(); }
function mataNoder(noder, breddPx) {
  const html = noder.map((n) => n.outerHTML ?? n.textContent).join("");
  const nyckel = `${breddPx}|${rotstorlek()}|${html}`;
  if (matcache.has(nyckel)) return matcache.get(nyckel);
  const nod = matningsnod();
  nod.style.width = `${breddPx}px`;
  nod.style.fontSize = rotstorlek();
  nod.replaceChildren(...noder.map((n) => n.cloneNode(true)));
  const hojd = nod.getBoundingClientRect().height;
  nod.replaceChildren();
  if (matcache.size > 5000) matcache.clear();
  if (!html.includes("<img")) matcache.set(nyckel, hojd);
  return hojd;
}
function nummerreserv(matt) {
  const namn = talarnamnTillgangligt() ? tillstand.speakers.map(talarnamn).sort((a, b) => b.length - a.length)[0] || "" : "";
  const prov = nummeretikettNoder(88, namn);
  if (!prov.length) return 0;
  const nod = matningsnod();
  nod.style.width = `${matt.breddMm * MM_TILL_PX * 0.82}px`;
  const etikett = document.createElement("div");
  etikett.className = "card-number";
  etikett.style.cssText = `position:static;font-size:${tillstand.numberSize}pt`;
  etikett.append(...prov);
  nod.replaceChildren(etikett);
  const hojd = etikett.getBoundingClientRect().height / MM_TILL_PX;
  nod.replaceChildren();
  return Math.max(0, 3 + hojd + 0.6 - tillstand.padding);
}

function delTillNod(block, fran, till, { utanMarkering = false, listIndex = 0 } = {}) {
  const [, rest] = delaSegment(utanAvslutandeBr(lasSegment(block)), fran);
  let [mitt] = delaSegment(rest, till - fran);
  if (utanMarkering) mitt = mitt.map((s) => ({ ...s, stil: { ...s.stil, hl: "" } }));
  const element = klonaBlock(block, mitt);
  if (element.tagName === "LI") {
    element.value = listIndex + 1;
    if (fran > 0) element.style.listStyle = "none";
  }
  return element;
}
function grupperaListor(noder) {
  const ut = [];
  for (const nod of noder) {
    if (nod.tagName !== "LI") { ut.push(nod); continue; }
    const typ = nod.dataset.lista === "ol" ? "OL" : "UL";
    let lista = ut[ut.length - 1];
    if (lista?.tagName !== typ) { lista = document.createElement(typ); ut.push(lista); }
    lista.appendChild(nod);
  }
  return ut;
}
function listposition(block) { return block.tagName === "LI" ? [...block.parentElement.children].indexOf(block) : 0; }
function slutarMedMening(text) { return /[.!?…]["”’')\]]*\s*$/.test(text.trim()); }
function ordgranser(text, fran, till) {
  const granser = [];
  const re = /\S+\s*/g;
  re.lastIndex = fran;
  for (let m = re.exec(text); m && m.index < till; m = re.exec(text)) granser.push(Math.min(till, m.index + m[0].length));
  return granser;
}

function lasDelar(medTalare) {
  const block = hamtaBlock($("source"));
  const delar = [];
  let bryt = false;
  block.forEach((b, bi) => {
    if (arKortbrytning(b)) { bryt = true; return; }
    const lista = utanAvslutandeBr(lasSegment(b));
    if (!lista.some((s) => (s.typ === "text" && s.text.trim()) || s.typ === "img")) return;
    const ids = lista.map((s) => (s.typ === "text" && s.text.trim() ? (medTalare ? rotTalarId(talarId(s.stil.hl)) : (normaliseraFarg(s.stil.hl) || "tom")) : null));
    const forsta = ids.find(Boolean) ?? (delar[delar.length - 1]?.talare || "tom");
    let aktuell = forsta;
    let pos = 0;
    for (let i = 0; i < lista.length; i++) {
      const id = ids[i] || aktuell;
      const langd = segmentLangd(lista[i]);
      const sista = delar[delar.length - 1];
      if (sista && sista.bi === bi && sista.talare === id) sista.till += langd;
      else delar.push({ bi, block: b, fran: pos, till: pos + langd, talare: id, brytFore: bryt });
      bryt = false;
      aktuell = id;
      pos += langd;
    }
  });
  for (const d of delar) {
    d.text = blocketsText(d.block).slice(d.fran, d.till);
    d.ord = raknaOrd(d.text);
  }
  return delar;
}

function enhetsNoder(enhet) {
  const post = document.createElement("div");
  post.className = "talkort-entry";
  const lage = tillstand.speakerTextMode;
  if (enhet.cue) {
    const cue = document.createElement("div");
    cue.className = "talkort-cue";
    if (lage === "previous" || lage === "both") cue.style.cssText = markeringsstil(enhet.cue.talare);
    const namn = document.createElement("span");
    namn.className = "talkort-cue-name";
    namn.textContent = `${talarnamn(hittaTalare(enhet.cue.talare))}: `;
    cue.append(namn, ...enhet.cue.noder.map((n) => n.cloneNode(true)));
    post.appendChild(cue);
  }
  const egen = document.createElement("div");
  egen.className = "talkort-own";
  if (lage === "own" || lage === "both") egen.style.cssText = markeringsstil(enhet.tur);
  egen.append(...delNoder(enhet.delar));
  post.appendChild(egen);
  return [post];
}
function markeringsstil(id, utanTalare = false) {
  const t = utanTalare ? null : hittaTalare(id);
  const farg = utanTalare ? (id === "tom" ? tillstand.bgColor : id) : (t ? talarfarg(t) : "#bfc5cc");
  return `background-color:${rgbaFranHex(farg, utanTalare ? 0.45 : 0.23)};border-left:2px solid ${farg};padding-left:2px;box-decoration-break:clone;-webkit-box-decoration-break:clone;`;
}
function slaIhopDelar(delar) {
  const ut = [];
  for (const d of delar) {
    const sista = ut[ut.length - 1];
    if (sista && sista.block === d.block && sista.till === d.fran && sista.talare === d.talare) ut[ut.length - 1] = { ...sista, till: d.till };
    else ut.push(d);
  }
  return ut;
}
function delNoder(delar) { return grupperaListor(slaIhopDelar(delar).map((d) => delTillNod(d.block, d.fran, d.till, { utanMarkering: true, listIndex: listposition(d.block) }))); }
function slaIhopEnheter(enheter) {
  const ut = [];
  for (const e of enheter) {
    const sista = ut[ut.length - 1];
    if (sista && e.grupp && sista.grupp === e.grupp) sista.delar.push(...e.delar);
    else ut.push({ ...e, delar: [...e.delar] });
  }
  return ut;
}
function kortetsNoder(enheter) {
  if (enheter.some((e) => e.tur)) return slaIhopEnheter(enheter).flatMap(enhetsNoder);
  const grupper = [];
  for (const d of enheter.flatMap((e) => e.delar)) {
    const sista = grupper[grupper.length - 1];
    if (sista?.talare === d.talare) sista.delar.push(d);
    else grupper.push({ talare: d.talare, delar: [d] });
  }
  return grupper.map((g) => {
    const post = document.createElement("div");
    post.className = "talkort-entry";
    const egen = document.createElement("div");
    egen.className = "talkort-own";
    egen.style.cssText = markeringsstil(g.talare, !tillstand.speakerMode);
    egen.append(...delNoder(g.delar));
    post.appendChild(egen);
    return post;
  });
}
function enhetensOrd(e) { return e.delar.reduce((s, d) => s + d.ord, 0) + (e.cue ? raknaOrd(e.cue.text) : 0); }

function storstaBorjan(del, ryms) {
  const granser = ordgranser(blocketsText(del.block), del.fran, del.till);
  let lag = 0;
  let hog = granser.length - 1;
  let basta = null;
  while (lag <= hog) {
    const mitt = (lag + hog) >> 1;
    if (ryms({ ...del, till: granser[mitt] })) { basta = granser[mitt]; lag = mitt + 1; } else hog = mitt - 1;
  }
  return { till: basta, forstaOrdet: granser[0] ?? del.till };
}
function bitAv(del, fran, till) {
  const text = blocketsText(del.block).slice(fran, till);
  return { ...del, fran, till, text, ord: raknaOrd(text), brytFore: fran === del.fran && del.brytFore };
}
function rymsEnheter(enheter, matt) { return mataNoder(kortetsNoder(enheter), matt.textBredd) <= matt.textHojd; }
function delaStoraEnheter(enheter, matt) {
  const ut = [];
  for (const enhet of enheter) {
    if (rymsEnheter([enhet], matt)) { ut.push(enhet); continue; }
    let aktuell = { ...enhet, delar: [] };
    for (const del of enhet.delar) {
      let rest = del;
      while (rest) {
        const med = (d) => ({ ...aktuell, delar: [...aktuell.delar, d] });
        if (rymsEnheter([med(rest)], matt)) { aktuell = med(rest); break; }
        let { till, forstaOrdet } = storstaBorjan(rest, (d) => rymsEnheter([med(d)], matt));
        if (till === null && aktuell.delar.length) { ut.push(aktuell); aktuell = { ...enhet, cue: null, delar: [] }; continue; }
        if (till === null) till = forstaOrdet;
        ut.push(med(bitAv(rest, rest.fran, till)));
        aktuell = { ...enhet, cue: null, delar: [] };
        rest = till < rest.till ? bitAv(rest, till, rest.till) : null;
      }
    }
    if (aktuell.delar.length) ut.push(aktuell);
  }
  return ut;
}
function meningsbitar(del) {
  const granser = [...del.text.matchAll(/[.!?…]["”’')\]]*\s+(?=\S)/g)].map((m) => del.fran + m.index + m[0].length);
  if (!granser.length) return [del];
  return [del.fran, ...granser].map((fran, i, alla) => bitAv(del, fran, alla[i + 1] ?? del.till));
}
function gransPoang(a, b) {
  if (!b) return 0;
  const sista = a.delar[a.delar.length - 1];
  let poang = slutarMedMening(sista.text) ? 4 : -6;
  if (sista.bi !== b.delar[0].bi || b.delar[0].brytFore) poang += 5;
  if (a.grupp ? a.grupp !== b.grupp : tillstand.speakerMode && a.talare !== b.talare) poang += 6;
  return poang;
}
function packa(enheter, matt) {
  const n = enheter.length;
  const ryms = (i, j) => j - i === 1 || rymsEnheter(enheter.slice(i, j), matt);
  const tak = [];
  for (let i = 0, j = 1; i < n; i++) {
    j = Math.max(j, i + 1);
    while (j < n && !enheter[j].delar[0].brytFore && ryms(i, j + 1)) j++;
    tak[i] = j;
  }
  const ord = [0];
  enheter.forEach((e, i) => { ord[i + 1] = ord[i] + enhetensOrd(e); });
  const basta = [];
  basta[n] = { kort: 0, poang: 0 };
  for (let i = n - 1; i >= 0; i--) {
    const fullt = Math.max(1, ord[tak[i]] - ord[i]);
    for (let j = tak[i]; j > i; j--) {
      const kort = basta[j].kort + 1;
      const poang = basta[j].poang + gransPoang(enheter[j - 1], enheter[j]) - 20 * (ord[tak[i]] - ord[j]) / fullt;
      const nu = basta[i];
      if (!nu || kort < nu.kort || (kort === nu.kort && poang > nu.poang)) basta[i] = { kort, poang, slut: j };
    }
  }
  const kort = [];
  for (let i = 0; i < n; i = basta[i].slut) kort.push(enheter.slice(i, basta[i].slut));
  return kort;
}

function sistaMeningen(del) {
  const text = del.text;
  const slut = [...text.matchAll(/[.!?…]["”’')\]]*(?=\s|$)/g)].map((m) => m.index + m[0].length);
  const efterSista = text.slice(slut[slut.length - 1] || 0).trim();
  let fran = efterSista ? (slut[slut.length - 1] || 0) : (slut.length > 1 ? slut[slut.length - 2] : 0);
  const till = efterSista ? text.length : slut[slut.length - 1];
  while (fran < till && /\s/.test(text[fran])) fran++;
  const [, rest] = delaSegment(utanAvslutandeBr(lasSegment(del.block)), del.fran + fran);
  const [mitt] = delaSegment(rest, till - fran);
  const behallare = document.createElement("span");
  skrivSegment(behallare, mitt.filter((s) => s.typ === "text").map((s) => ({ ...s, stil: { ...s.stil, hl: "" } })));
  behallare.lastChild?.nodeName === "BR" && behallare.lastChild.remove();
  return { noder: [...behallare.childNodes], text: text.slice(fran, till) };
}
function byggKortlek() {
  const m = kortmatt();
  const reserv = nummerreserv(m);
  const matt = { ...m, reserv, textBredd: Math.max(4, (m.breddMm - 2 * tillstand.padding) * MM_TILL_PX), textHojd: Math.max(4, (m.hojdMm - 2 * tillstand.padding - reserv) * MM_TILL_PX) };
  const separata = tillstand.speakerMode && tillstand.speakerCards;
  const delar = lasDelar(tillstand.speakerMode);
  const kort = [];
  if (!separata) {
    const enheter = delaStoraEnheter(delar.flatMap(meningsbitar).map((d) => ({ delar: [d], talare: d.talare })), matt);
    packa(enheter, matt).forEach((enheterPaKort, i) => kort.push({ enheter: enheterPaKort, talare: null, nummer: i + 1 }));
  } else {
    const turer = [];
    for (const d of delar) {
      const sista = turer[turer.length - 1];
      if (sista && sista.talare === d.talare && !d.brytFore) sista.delar.push(d);
      else turer.push({ talare: d.talare, delar: [d] });
    }
    turer.forEach((tur, i) => {
      const forra = turer.slice(0, i).reverse().find((t) => t.talare !== tur.talare);
      tur.cue = forra && turer[i - 1].talare !== tur.talare ? { talare: forra.talare, ...sistaMeningen(forra.delar[forra.delar.length - 1]) } : null;
    });
    for (const t of tillstand.speakers) {
      if (t.parentId || t.hidden) continue;
      const enheter = turer.filter((tur) => tur.talare === t.id).flatMap((tur) => tur.delar.flatMap(meningsbitar).map((d, i) => ({ tur: tur.talare, grupp: tur, talare: tur.talare, cue: i ? null : tur.cue, delar: [d] })));
      if (!enheter.length) continue;
      packa(delaStoraEnheter(enheter, matt), matt).forEach((enheterPaKort, i) => kort.push({ enheter: enheterPaKort, talare: t.id, nummer: i + 1 }));
    }
  }
  for (const k of kort) {
    k.talarnamn = k.talare && talarnamnTillgangligt() ? talarnamn(hittaTalare(k.talare)) : "";
    k.etikett = nummeretikett(k.nummer, k.talarnamn);
    k.ord = k.enheter.reduce((s, e) => s + enhetensOrd(e), 0);
    k.poster = separata
      ? slaIhopEnheter(k.enheter).map((e) => ({ cue: e.cue, fran: { bi: e.delar[0].bi, off: e.delar[0].fran }, till: { bi: e.delar[e.delar.length - 1].bi, off: e.delar[e.delar.length - 1].till } }))
      : [{ cue: null, fran: { bi: k.enheter[0].delar[0].bi, off: k.enheter[0].delar[0].fran }, till: { bi: k.enheter[k.enheter.length - 1].delar.at(-1).bi, off: k.enheter[k.enheter.length - 1].delar.at(-1).till } }];
  }
  kortlek = kort;
  return { kort, matt };
}

function bildlager(bak) {
  const p = bak ? "backImage" : "image";
  const bild = bak ? tillstand.backImage : tillstand.cardImage;
  if (!bild) return null;
  const lager = document.createElement("div");
  lager.className = "card-image";
  const skala = tillstand[`${p}Scale`] / 100;
  Object.assign(lager.style, {
    backgroundImage: `url("${bild}")`,
    backgroundSize: tillstand[`${p}Fit`],
    backgroundPosition: `${tillstand[`${p}X`]}% ${tillstand[`${p}Y`]}%`,
    transform: `scale(${skala * (tillstand[`${p}MirrorX`] ? -1 : 1)}, ${skala * (tillstand[`${p}MirrorY`] ? -1 : 1)})`,
    transformOrigin: `${tillstand[`${p}X`]}% ${tillstand[`${p}Y`]}%`,
    opacity: String(1 - tillstand[`${p}Opacity`] / 100)
  });
  return lager;
}
function skapaKortcell(kort, index, bak, matt) {
  const cell = document.createElement("div");
  cell.className = "card";
  if (!kort) return cell;
  cell.style.background = bak ? tillstand.backColor : tillstand.bgColor;
  const bild = bildlager(bak);
  if (bild) cell.appendChild(bild);
  if (bak) cell.classList.add("back-card");
  else {
    const innehall = document.createElement("div");
    innehall.className = "card-content";
    innehall.style.padding = `${tillstand.padding}mm`;
    if (matt.reserv) innehall.style[tillstand.numberPos.includes("t") ? "paddingTop" : "paddingBottom"] = `${tillstand.padding + matt.reserv}mm`;
    const text = document.createElement("div");
    text.className = "card-text";
    text.style.fontSize = rotstorlek();
    text.append(...kortetsNoder(kort.enheter));
    innehall.appendChild(text);
    cell.appendChild(innehall);
    if (kort.etikett) {
      const nummer = document.createElement("div");
      nummer.className = "card-number";
      nummer.append(...nummeretikettNoder(kort.nummer, kort.talarnamn));
      nummer.style.fontSize = `${tillstand.numberSize}pt`;
      nummer.style[tillstand.numberPos.includes("t") ? "top" : "bottom"] = "3mm";
      nummer.style[tillstand.numberPos.includes("r") ? "right" : "left"] = "3mm";
      cell.appendChild(nummer);
    }
    cell.classList.add("editable-card");
    cell.dataset.cardIndex = String(index);
    cell.title = "Klicka för att redigera talkortet";
  }
  const bredd = bak ? tillstand.backOutlineWidth : tillstand.outlineWidth;
  if (bredd > 0) {
    const kontur = document.createElement("div");
    kontur.className = "outline";
    kontur.style.border = `${bredd}mm solid ${bak ? tillstand.backOutlineColor : tillstand.outlineColor}`;
    cell.appendChild(kontur);
  }
  return cell;
}
function skapaSida(kortPaSida, start, bak, matt) {
  const sida = document.createElement("div");
  sida.className = "page";
  sida.dataset.side = bak ? "back" : "front";
  Object.assign(sida.style, {
    gridTemplateColumns: `repeat(${tillstand.cols}, minmax(0, 1fr))`,
    gridTemplateRows: `repeat(${tillstand.rows}, minmax(0, 1fr))`,
    padding: `${tillstand.marginY}mm ${tillstand.marginX}mm`,
    gap: `${tillstand.gapY}mm ${tillstand.gapX}mm`
  });
  for (let plats = 0; plats < matt.perSida; plats++) {
    const rad = Math.floor(plats / tillstand.cols);
    const kolumn = plats % tillstand.cols;
    const logisk = bak ? rad * tillstand.cols + (tillstand.cols - 1 - kolumn) : plats;
    sida.appendChild(skapaKortcell(kortPaSida[logisk] || null, start + logisk, bak, matt));
  }
  return sida;
}
