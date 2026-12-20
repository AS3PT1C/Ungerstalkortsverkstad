const { contextBridge: kontextBrygga, ipcRenderer: ipcVisningsprocess } = require("electron");

kontextBrygga.exposeInMainWorld("talkortsBrygga", {
  skrivUtPdf: () => ipcVisningsprocess.invoke("skriv-ut-pdf"),
  hamtaSkrivare: () => ipcVisningsprocess.invoke("hamta-skrivare"),
  skrivUt: (val) => ipcVisningsprocess.invoke("skriv-ut", val),
  lasUrklipp: () => ipcVisningsprocess.invoke("las-urklipp"),
  sparaProjekt: (projekt) => ipcVisningsprocess.invoke("spara-projekt", projekt),
  oppnaProjekt: () => ipcVisningsprocess.invoke("oppna-projekt")
});
