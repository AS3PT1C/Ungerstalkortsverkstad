"use strict";

let uppdateringPagar = false;
let uppdateringsstorlek = 0;

function megabyte(byte) { return String(Math.max(0, Math.round(byte / 1048576))); }
function visaUppdateringslage({ meddelande, framsteg = null, knappar }) {
  $("updateMessage").textContent = meddelande;
  $("updateProgress").hidden = framsteg === null;
  if (framsteg !== null) {
    const procent = Math.round(framsteg * 100);
    $("updateFill").style.width = `${procent}%`;
    $("updateBar").setAttribute("aria-valuenow", String(procent));
    $("updateCount").textContent = uppdateringsstorlek ? `${megabyte(framsteg * uppdateringsstorlek)} av ${megabyte(uppdateringsstorlek)} MB` : `${procent} %`;
  }
  $("updateActions").replaceChildren(...knappar.map(({ etikett, stil, gor }) => {
    const knapp = document.createElement("button");
    knapp.type = "button";
    knapp.className = `btn ${stil}`;
    knapp.textContent = etikett;
    knapp.addEventListener("click", gor);
    return knapp;
  }));
  $("updateActions").hidden = !knappar.length;
  $("updateActions").querySelector(".primary")?.focus();
}
function stangUppdatering() {
  if (uppdateringPagar) return;
  stangModal("updateModal");
}
async function installeraNu() {
  uppdateringPagar = true;
  visaUppdateringslage({ meddelande: "Hämtar den nya versionen. Appen stängs och öppnas igen när den är installerad.", framsteg: 0, knappar: [] });
  const svar = await window.talkortsBrygga.installeraUppdatering().catch((fel) => ({ fel: String(fel) }));
  uppdateringPagar = false;
  if (svar?.oppnaSida) {
    visaUppdateringslage({ meddelande: "Appen ligger i en mapp den inte får ändra i. Nedladdningssidan har öppnats i webbläsaren, installera den nya versionen därifrån.", knappar: [{ etikett: "Stäng", stil: "primary", gor: stangUppdatering }] });
  } else if (svar?.fel) {
    visaUppdateringslage({ meddelande: "Uppdateringen kunde inte hämtas. Kontrollera internetanslutningen och försök igen.", knappar: [{ etikett: "Senare", stil: "secondary", gor: stangUppdatering }, { etikett: "Försök igen", stil: "primary", gor: installeraNu }] });
  } else {
    uppdateringPagar = true;
    visaUppdateringslage({ meddelande: "Installerar. Appen öppnas igen om en liten stund.", framsteg: 1, knappar: [] });
  }
}
function visaUppdatering({ version, nuvarande, storlek }) {
  uppdateringsstorlek = Number(storlek) || 0;
  $("updateTitle").textContent = `Version ${version} finns`;
  $("updateFrom").textContent = `Du har ${nuvarande}`;
  oppnaModal("updateModal");
  visaUppdateringslage({
    meddelande: "Appen stängs, installerar den nya versionen och öppnas igen. Manus och inställningar ligger kvar.",
    knappar: [{ etikett: "Senare", stil: "secondary", gor: stangUppdatering }, { etikett: "Installera nu", stil: "primary", gor: installeraNu }]
  });
}
function kopplaUppdatering() {
  const brygga = window.talkortsBrygga;
  if (!brygga?.paUppdatering) return;
  brygga.paUppdatering(visaUppdatering);
  brygga.paUppdateringsframsteg((andel) => { if (uppdateringPagar) visaUppdateringslage({ meddelande: $("updateMessage").textContent, framsteg: andel, knappar: [] }); });
  document.addEventListener("keydown", (h) => {
    if (h.key !== "Escape" || !arOppen("updateModal")) return;
    h.preventDefault();
    h.stopImmediatePropagation();
    stangUppdatering();
  }, true);
}
