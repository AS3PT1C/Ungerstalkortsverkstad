const { app: program, BrowserWindow: fonsterhanterare, ipcMain: ipcHuvudprocess, dialog: dialogruta, Menu: programMeny, clipboard: urklipp, net: natet, shell: skal } = require("electron");
const sokvag = require("path");
const filsystem = require("fs");
const kryptering = require("crypto");
const operativ = require("os");
const { spawn: starta, spawnSync: koraKlart } = require("child_process");

const REPO = "AS3PT1C/Ungerstalkortsverkstad";
const SENASTE_RELEASE = `https://api.github.com/repos/${REPO}/releases/latest`;
const NEDLADDNINGAR = `https://github.com/${REPO}/releases/download/`;
const NEDLADDNINGSSIDA = `https://github.com/${REPO}/releases/latest`;
let uppdatering = null;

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
  huvudfonster.webContents.once("did-finish-load", () => sokUppdatering().catch(() => {}));
  huvudfonster.loadFile(sokvag.join(webbmapp, "index.html"));
}

function versionsdelar(text) { return String(text).replace(/^v/i, "").split(".").map((del) => parseInt(del, 10) || 0); }
function arNyare(ny, nu) {
  const [a, b] = [versionsdelar(ny), versionsdelar(nu)];
  for (let i = 0; i < 3; i++) if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) > (b[i] || 0);
  return false;
}
function linuxInstallation() {
  const mapp = sokvag.dirname(process.execPath);
  return mapp.startsWith("/opt/") ? { typ: "deb", mapp } : { typ: "tar", mapp };
}
function paketnamn() {
  if (process.platform === "win32") return "Ungerstalkortsverkstad-Windows.exe";
  if (process.platform === "darwin") return process.arch === "arm64" ? "Ungerstalkortsverkstad-macOS-Apple-Silicon.zip" : "Ungerstalkortsverkstad-macOS-Intel.zip";
  return linuxInstallation().typ === "deb" ? "Ungerstalkortsverkstad-Linux.deb" : "Ungerstalkortsverkstad-Linux.tar.gz";
}
async function sokUppdatering() {
  const svar = await natet.fetch(SENASTE_RELEASE, { headers: { Accept: "application/vnd.github+json", "User-Agent": "Ungers-Talkortsverkstad" } });
  if (!svar.ok) return;
  const release = await svar.json();
  const fil = release.assets?.find((tillgang) => tillgang.name === paketnamn());
  if (!fil || !String(fil.browser_download_url).startsWith(NEDLADDNINGAR) || !arNyare(release.tag_name, program.getVersion())) return;
  uppdatering = {
    version: String(release.tag_name).replace(/^v/i, ""),
    adress: fil.browser_download_url,
    namn: fil.name,
    storlek: Number(fil.size) || 0,
    sha256: /^sha256:[0-9a-f]{64}$/.test(fil.digest || "") ? fil.digest.slice(7) : ""
  };
  huvudfonster?.webContents.send("uppdatering-finns", { version: uppdatering.version, nuvarande: program.getVersion(), storlek: uppdatering.storlek });
}
async function hamtaUppdatering(mottagare) {
  const mal = sokvag.join(operativ.tmpdir(), `talkortsverkstad-${uppdatering.version}-${uppdatering.namn}`);
  const svar = await natet.fetch(uppdatering.adress);
  if (!svar.ok || !svar.body) throw new Error(`Nedladdningen svarade ${svar.status}`);
  const totalt = Number(svar.headers.get("content-length")) || uppdatering.storlek || 1;
  const kontroll = kryptering.createHash("sha256");
  const ut = filsystem.createWriteStream(mal);
  const lasare = svar.body.getReader();
  let fatt = 0;
  let senast = 0;
  try {
    for (let del = await lasare.read(); !del.done; del = await lasare.read()) {
      kontroll.update(del.value);
      fatt += del.value.length;
      if (!ut.write(del.value)) await new Promise((los) => ut.once("drain", los));
      if (Date.now() - senast > 120) { senast = Date.now(); mottagare.send("uppdatering-framsteg", Math.min(1, fatt / totalt)); }
    }
  } finally {
    await new Promise((los, avvisa) => ut.end((fel) => (fel ? avvisa(fel) : los())));
  }
  if (uppdatering.storlek && fatt !== uppdatering.storlek) throw new Error("Filen blev ofullständig");
  if (uppdatering.sha256 && kontroll.digest("hex") !== uppdatering.sha256) throw new Error("Filen stämmer inte med releasen");
  mottagare.send("uppdatering-framsteg", 1);
  return mal;
}
function skalcitat(text) { return `'${String(text).replace(/'/g, "'\\''")}'`; }
function startaEfterAvslut(rader) {
  const skript = sokvag.join(operativ.tmpdir(), `talkortsverkstad-uppdatera-${Date.now()}.sh`);
  filsystem.writeFileSync(skript, ["#!/bin/sh", `while kill -0 ${process.pid} 2>/dev/null; do sleep 0.3; done`, ...rader, ""].join("\n"), { mode: 0o755 });
  starta("/bin/sh", [skript], { detached: true, stdio: "ignore" }).unref();
  program.quit();
}
function kanSkriva(mapp) {
  try { filsystem.accessSync(mapp, filsystem.constants.W_OK); return true; } catch { return false; }
}
function packaUpp(kommando, argument) {
  const mal = filsystem.mkdtempSync(sokvag.join(operativ.tmpdir(), "talkortsverkstad-"));
  const resultat = koraKlart(kommando, argument(mal), { stdio: "ignore" });
  if (resultat.status !== 0) throw new Error("Paketet kunde inte packas upp");
  return mal;
}
function installeraUppdatering(fil) {
  if (process.platform === "win32") {
    const kommando = `"start "" /wait "${fil}" --updated /S & start "" "${process.execPath}""`;
    starta("cmd.exe", ["/d", "/s", "/c", kommando], { detached: true, stdio: "ignore", windowsHide: true, windowsVerbatimArguments: true }).unref();
    program.quit();
    return {};
  }
  if (process.platform === "darwin") {
    const appen = sokvag.resolve(process.execPath, "..", "..", "..");
    if (!kanSkriva(sokvag.dirname(appen)) || !kanSkriva(appen)) return { oppnaSida: true };
    const uppackat = packaUpp("/usr/bin/ditto", (mal) => ["-x", "-k", fil, mal]);
    const ny = filsystem.readdirSync(uppackat).find((namn) => namn.endsWith(".app"));
    if (!ny) throw new Error("Paketet saknar appen");
    const nyApp = sokvag.join(uppackat, ny);
    startaEfterAvslut([`rm -rf ${skalcitat(appen)} && mv ${skalcitat(nyApp)} ${skalcitat(appen)} && xattr -cr ${skalcitat(appen)}`, `open ${skalcitat(appen)}`]);
    return {};
  }
  const { typ, mapp } = linuxInstallation();
  const korbar = skalcitat(process.execPath);
  if (typ === "deb") {
    startaEfterAvslut([
      `if command -v pkexec >/dev/null 2>&1; then pkexec apt-get install -y ${skalcitat(fil)} || pkexec dpkg -i ${skalcitat(fil)}; ${korbar} & else xdg-open ${skalcitat(fil)}; fi`
    ]);
    return {};
  }
  if (!kanSkriva(sokvag.dirname(mapp)) || !kanSkriva(mapp)) return { oppnaSida: true };
  const uppackat = packaUpp("tar", (mal) => ["-xzf", fil, "-C", mal]);
  const ny = filsystem.readdirSync(uppackat).map((namn) => sokvag.join(uppackat, namn)).find((sti) => filsystem.statSync(sti).isDirectory());
  if (!ny) throw new Error("Paketet saknar appen");
  startaEfterAvslut([`rm -rf ${skalcitat(mapp)} && mv ${skalcitat(ny)} ${skalcitat(mapp)}`, `${korbar} &`]);
  return {};
}

ipcHuvudprocess.handle("installera-uppdatering", async (handelse) => {
  if (!uppdatering) return { fel: "Ingen uppdatering hittades." };
  try {
    const svar = installeraUppdatering(await hamtaUppdatering(handelse.sender));
    if (svar.oppnaSida) skal.openExternal(NEDLADDNINGSSIDA);
    return svar;
  } catch (fel) {
    return { fel: String(fel?.message || fel) };
  }
});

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

ipcHuvudprocess.handle("las-urklipp", async () => {
  const [post] = await urklipp.read();
  const las = async (typ) => (post?.types.includes(typ) ? (await post.getType(typ)).text() : "");
  return { html: await las("text/html"), text: await las("text/plain") };
});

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
