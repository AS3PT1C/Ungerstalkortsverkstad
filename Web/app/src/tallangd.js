"use strict";

const TEMPON = [
  { till: 79, namn: "Sjörapporten" },
  { till: 104, namn: "Godnattsaga" },
  { till: 129, namn: "Eftertänksam" },
  { till: 150, namn: "Normal" },
  { till: 175, namn: "Engagerad" },
  { till: 205, namn: "Pratkvarn" },
  { till: Infinity, namn: "Bipacksedeln" }
];
const ENHETER = [
  [86400, "dag", "dagar"],
  [3600, "timme", "timmar"],
  [60, "minut", "minuter"],
  [1, "sekund", "sekunder"]
];

function formateraTallangd(sekunder) {
  let kvar = Math.max(0, Math.round(sekunder));
  const delar = [];
  for (const [langd, en, flera] of ENHETER) {
    const antal = Math.floor(kvar / langd);
    kvar -= antal * langd;
    if (antal) delar.push(`${antal} ${antal === 1 ? en : flera}`);
  }
  return delar.join(" ") || "0 sekunder";
}
function tempoNamn(ordPerMinut) { return TEMPON.find((t) => ordPerMinut <= t.till).namn; }
function visaTallangd() {
  const ord = raknaOrd(manusText());
  const hastighet = tillstand.talkSpeed;
  $("talkResult").innerHTML = `<span class="talk-words">${ord} ord =</span> ${formateraTallangd((ord / hastighet) * 60)}`;
  $("talkLabel").textContent = tempoNamn(hastighet);
  $("talkSpeed").value = String(Math.min(240, hastighet));
  if (document.activeElement !== $("talkSpeedInput")) $("talkSpeedInput").value = String(hastighet);
}
function sattTalhastighet(varde) {
  tillstand.talkSpeed = Math.round(begransa(varde, 40, 400));
  sparaTillstand();
  visaTallangd();
}
function kopplaTallangd() {
  klick("talkLengthBtn", () => { visaTallangd(); oppnaModal("talkModal"); $("talkSpeed").focus(); });
  klick("closeTalk", () => stangModal("talkModal"));
  $("talkModal").addEventListener("click", (h) => { if (h.target === $("talkModal")) stangModal("talkModal"); });
  $("talkSpeed").addEventListener("input", () => {
    const varde = Number($("talkSpeed").value);
    sattTalhastighet(Math.abs(varde - STANDARD_TALHASTIGHET) <= 6 ? STANDARD_TALHASTIGHET : varde);
    $("talkSpeedInput").value = String(tillstand.talkSpeed);
  });
  $("talkSpeedInput").addEventListener("change", () => {
    const varde = Number($("talkSpeedInput").value);
    if (Number.isFinite(varde) && varde > 0) sattTalhastighet(varde);
    $("talkSpeedInput").value = String(tillstand.talkSpeed);
  });
}
