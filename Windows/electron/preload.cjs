const { contextBridge: kontextBrygga, ipcRenderer: ipcVisningsprocess } = require("electron");

kontextBrygga.exposeInMainWorld("talkortsBrygga", {
  skrivUtPdf: () => ipcVisningsprocess.invoke("skriv-ut-pdf"),
  hamtaSkrivare: () => ipcVisningsprocess.invoke("hamta-skrivare"),
  skrivUt: (val) => ipcVisningsprocess.invoke("skriv-ut", val),
  lasUrklipp: () => ipcVisningsprocess.invoke("las-urklipp"),
  sparaProjekt: (projekt) => ipcVisningsprocess.invoke("spara-projekt", projekt),
  oppnaProjekt: () => ipcVisningsprocess.invoke("oppna-projekt"),
  paUppdatering: (funktion) => ipcVisningsprocess.on("uppdatering-finns", (_, data) => funktion(data)),
  paUppdateringsframsteg: (funktion) => ipcVisningsprocess.on("uppdatering-framsteg", (_, andel) => funktion(andel)),
  installeraUppdatering: () => ipcVisningsprocess.invoke("installera-uppdatering")
});
