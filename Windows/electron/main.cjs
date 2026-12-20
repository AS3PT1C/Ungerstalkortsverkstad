const { app: program, BrowserWindow: fonsterhanterare, ipcMain: ipcHuvudprocess, dialog: dialogruta, Menu: programMeny, clipboard: urklipp } = require("electron");
const sokvag = require("path");
const filsystem = require("fs");

let huvudfonster;
const webbmapp = program.isPackaged ? sokvag.join(__dirname, "..", "web") : sokvag.join(__dirname, "..", "..", "Web", "app");
program.setPath("userData", sokvag.join(program.getPath("appData"), "ungers-talkortsverkstad"));
if (process.platform === "win32") program.setAppUserModelId("se.ungers.talkortsverkstad");
programMeny.setApplicationMenu(process.platform === "darwin"
  ? programMeny.buildFromTemplate([{ role: "appMenu" }, { role: "editMenu" }, { role: "windowMenu" }])
  : null);

function skapaFonster() {
  huvudfonster = new fonsterhanterare({
    width: 1540,
    height: 980,
    minWidth: 920,
    minHeight: 680,
    backgroundColor: "#f8f9fa",
    autoHideMenuBar: true,
    ...(process.platform === "linux" ? { icon: sokvag.join(__dirname, "ikon.png") } : {}),
    webPreferences: {
      preload: sokvag.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });
  huvudfonster.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  huvudfonster.webContents.on("will-navigate", (handelse, malAdress) => {
    if (!malAdress.startsWith("file://")) handelse.preventDefault();
  });
  huvudfonster.loadFile(sokvag.join(webbmapp, "index.html"));
}

ipcHuvudprocess.handle("skriv-ut-pdf", async (handelse) => {
  const agarFonster = fonsterhanterare.fromWebContents(handelse.sender);
  const resultat = await dialogruta.showSaveDialog(agarFonster, {
    title: "Spara talkort som PDF",
    defaultPath: "Ungers-Talkortsverkstad.pdf",
    filters: [{ name: "PDF", extensions: ["pdf"] }]
  });
  if (resultat.canceled || !resultat.filePath) return { avbruten: true };
  const pdf = await handelse.sender.printToPDF({
    printBackground: true,
    landscape: false,
    pageSize: "A4",
    margins: { marginType: "none" },
    preferCSSPageSize: true
  });
  filsystem.writeFileSync(resultat.filePath, pdf);
  return { avbruten: false, filsokvag: resultat.filePath };
});

ipcHuvudprocess.handle("hamta-skrivare", async (handelse) => {
  const skrivare = await handelse.sender.getPrintersAsync();
  return skrivare.map((s) => ({ name: s.name, displayName: s.displayName || s.name, isDefault: Boolean(s.isDefault) }));
});

ipcHuvudprocess.handle("skriv-ut", async (handelse, val) => {
  const tillatna = ["deviceName", "copies", "pageSize", "landscape", "color", "duplexMode", "margins", "pagesPerSheet", "scaleFactor", "pageRanges"];
  const installningar = { silent: true, printBackground: true };
  for (const nyckel of tillatna) if (val && val[nyckel] !== undefined) installningar[nyckel] = val[nyckel];
  return new Promise((los) => {
    handelse.sender.print(installningar, (lyckad, orsak) => los({ lyckad, fel: lyckad ? "" : String(orsak || "") }));
  });
});

ipcHuvudprocess.handle("las-urklipp", () => ({ html: urklipp.readHTML(), text: urklipp.readText() }));

ipcHuvudprocess.handle("spara-projekt", async (handelse, projekt) => {
  const agarFonster = fonsterhanterare.fromWebContents(handelse.sender);
  const resultat = await dialogruta.showSaveDialog(agarFonster, {
    title: "Spara talkortsprojekt",
    defaultPath: "Mitt-talkortsprojekt.talkort",
    filters: [{ name: "Talkortsprojekt", extensions: ["talkort"] }]
  });
  if (resultat.canceled || !resultat.filePath) return { avbruten: true };
  filsystem.writeFileSync(resultat.filePath, JSON.stringify(projekt, null, 2), "utf8");
  return { avbruten: false, filsokvag: resultat.filePath };
});

ipcHuvudprocess.handle("oppna-projekt", async (handelse) => {
  const agarFonster = fonsterhanterare.fromWebContents(handelse.sender);
  const resultat = await dialogruta.showOpenDialog(agarFonster, {
    title: "Öppna talkortsprojekt",
    properties: ["openFile"],
    filters: [{ name: "Talkortsprojekt", extensions: ["talkort"] }]
  });
  if (resultat.canceled || !resultat.filePaths.length) return { avbruten: true };
  const text = filsystem.readFileSync(resultat.filePaths[0], "utf8");
  return { avbruten: false, projekt: JSON.parse(text), filsokvag: resultat.filePaths[0] };
});

program.whenReady().then(() => {
  skapaFonster();
  program.on("activate", () => {
    if (fonsterhanterare.getAllWindows().length === 0) skapaFonster();
  });
});

program.on("window-all-closed", () => {
  if (process.platform !== "darwin") program.quit();
});
