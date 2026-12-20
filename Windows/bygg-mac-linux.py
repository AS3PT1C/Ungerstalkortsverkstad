import hashlib
import io
import json
import os
import plistlib
import re
import shutil
import stat
import struct
import subprocess
import tarfile
import tempfile
import time
import zipfile

from PIL import Image, ImageDraw, ImageFilter

HAR = os.path.dirname(os.path.abspath(__file__))
ROT = os.path.dirname(HAR)
PAKET = json.load(open(os.path.join(HAR, "package.json"), encoding="utf-8"))
NAMN = PAKET["productName"]
VERSION = PAKET["version"]
APP_ID = PAKET["build"]["appId"]
KORBAR = PAKET["name"]
UPPHOVSRATT = PAKET["build"]["copyright"]
MAC_UT = os.path.join(ROT, "MacOS")
LINUX_UT = os.path.join(ROT, "Linux")
WEBBAPP = os.path.join(ROT, "Web", "app")
LOGO = os.path.join(WEBBAPP, "bilder", "logotype.png")
NU = time.time()
DATUM = time.localtime(NU)[:6]
DEB_MAPP = f"opt/{NAMN}"


def node(kod, *argument):
    return subprocess.run(["node", "-e", kod, *argument], cwd=HAR, check=True, capture_output=True, text=True).stdout


def hamta_electron():
    kod = """
const { downloadArtifact } = require('@electron/get');
const version = require('electron/package.json').version;
(async () => {
  const ut = {};
  for (const mal of ['darwin-arm64', 'darwin-x64', 'linux-x64']) {
    const [platform, arch] = mal.split('-');
    ut[mal] = await downloadArtifact({ version, platform, arch, artifactName: 'electron' });
  }
  console.log(JSON.stringify(ut));
})().catch((fel) => { console.error(fel); process.exit(1); });"""
    return json.loads(node(kod))


def bygg_asar(tillfallig):
    scen = os.path.join(tillfallig, "app")
    utan_dolda = shutil.ignore_patterns(".*")
    shutil.copytree(os.path.join(HAR, "electron"), os.path.join(scen, "electron"), ignore=utan_dolda)
    shutil.copytree(WEBBAPP, os.path.join(scen, "web"), ignore=utan_dolda)
    appens_paket = {
        "name": KORBAR,
        "productName": NAMN,
        "version": VERSION,
        "description": PAKET["description"],
        "main": PAKET["main"],
        "desktopName": f"{APP_ID}.desktop",
    }
    with open(os.path.join(scen, "package.json"), "w", encoding="utf-8") as fil:
        json.dump(appens_paket, fil, ensure_ascii=False, indent=2)
    asar = os.path.join(tillfallig, "app.asar")
    kod = """
const asar = require('@electron/asar');
const crypto = require('crypto');
(async () => {
  const [kalla, mal] = process.argv.slice(1);
  await asar.createPackage(kalla, mal);
  const lista = asar.listPackage(mal).map((s) => s.replace(/\\\\/g, '/'));
  for (const behovs of ['/package.json', '/electron/main.cjs', '/electron/preload.cjs', '/electron/ikon.png', '/web/index.html'])
    if (!lista.includes(behovs)) throw new Error('saknas i app.asar: ' + behovs);
  console.log(crypto.createHash('sha256').update(asar.getRawHeader(mal).headerString).digest('hex'));
})().catch((fel) => { console.error(fel); process.exit(1); });"""
    return asar, node(kod, scen, asar).strip()


def mac_ikon():
    storlek, platta, marginal, radie = 1024, 824, 100, 185
    duk = Image.new("RGBA", (storlek, storlek), (0, 0, 0, 0))
    form = Image.new("L", (storlek, storlek), 0)
    ImageDraw.Draw(form).rounded_rectangle((marginal, marginal, marginal + platta, marginal + platta), radie, fill=255)
    skugga = Image.new("RGBA", (storlek, storlek), (0, 0, 0, 0))
    skugga.putalpha(form.point(lambda v: v * 0.22).filter(ImageFilter.GaussianBlur(14)))
    duk.alpha_composite(skugga, (0, 10))
    vit = Image.new("RGBA", (storlek, storlek), (255, 255, 255, 255))
    vit.putalpha(form)
    duk.alpha_composite(vit)
    logo = Image.open(LOGO).convert("RGBA")
    logo = logo.crop(logo.getbbox())
    skala = 560 / max(logo.size)
    logo = logo.resize((round(logo.width * skala), round(logo.height * skala)), Image.LANCZOS)
    duk.alpha_composite(logo, ((storlek - logo.width) // 2, (storlek - logo.height) // 2))
    return duk


def icns(bild):
    typer = [("icp4", 16), ("icp5", 32), ("icp6", 64), ("ic07", 128), ("ic08", 256), ("ic09", 512),
             ("ic10", 1024), ("ic11", 32), ("ic12", 64), ("ic13", 256), ("ic14", 512)]
    delar = []
    for typ, px in typer:
        png = io.BytesIO()
        bild.resize((px, px), Image.LANCZOS).save(png, "PNG", optimize=True)
        delar.append(typ.encode() + struct.pack(">I", 8 + len(png.getvalue())) + png.getvalue())
    innehall = b"".join(delar)
    return b"icns" + struct.pack(">I", 8 + len(innehall)) + innehall


def png(px):
    ut = io.BytesIO()
    Image.open(os.path.join(HAR, "electron", "ikon.png")).resize((px, px), Image.LANCZOS).save(ut, "PNG", optimize=True)
    return ut.getvalue()


def mac_sokvag(namn):
    if not namn.startswith("Electron.app/"):
        return None
    delar = namn.split("/")
    delar[0] = f"{NAMN}.app"
    if delar[1:3] == ["Contents", "Resources"] and len(delar) > 3 and delar[3] in ("default_app.asar", "electron.icns"):
        return None
    if delar[1:3] == ["Contents", "MacOS"] and len(delar) > 3 and delar[3] == "Electron":
        delar[3] = NAMN
    if delar[1:3] == ["Contents", "Frameworks"] and len(delar) > 3:
        traff = re.fullmatch(r"Electron Helper(.*)\.app", delar[3])
        if traff:
            tillagg = traff.group(1)
            delar[3] = f"{NAMN} Helper{tillagg}.app"
            if delar[4:6] == ["Contents", "MacOS"] and len(delar) > 6 and delar[6] == f"Electron Helper{tillagg}":
                delar[6] = f"{NAMN} Helper{tillagg}"
    return "/".join(delar)


def bundle_id(text):
    return re.sub(r"[^a-zA-Z0-9.-]", "", text.replace(" ", "-"))


def mac_plist(sokvag, data, asar_hash):
    lista = plistlib.loads(data)
    if sokvag == f"{NAMN}.app/Contents/Info.plist":
        lista.update({
            "CFBundleDisplayName": NAMN,
            "CFBundleExecutable": NAMN,
            "CFBundleName": NAMN,
            "CFBundleIdentifier": APP_ID,
            "CFBundleShortVersionString": VERSION,
            "CFBundleVersion": VERSION,
            "CFBundleIconFile": "icon.icns",
            "LSApplicationCategoryType": "public.app-category.productivity",
            "NSHumanReadableCopyright": UPPHOVSRATT,
            "ElectronAsarIntegrity": {"Resources/app.asar": {"algorithm": "SHA256", "hash": asar_hash}},
        })
    else:
        traff = re.search(r"/Frameworks/" + re.escape(NAMN) + r" Helper(.*)\.app/Contents/Info\.plist$", sokvag)
        tillagg = traff.group(1)
        lista.update({
            "CFBundleExecutable": f"{NAMN} Helper{tillagg}",
            "CFBundleName": f"{NAMN} Helper{tillagg}",
            "CFBundleDisplayName": f"{NAMN} Helper{tillagg}",
            "CFBundleIdentifier": bundle_id(f"{APP_ID}.helper{'.' + tillagg.strip() if tillagg else ''}"),
            "CFBundleVersion": VERSION,
        })
    return plistlib.dumps(lista)


def zip_post(namn, lage):
    info = zipfile.ZipInfo(namn, DATUM)
    info.create_system = 3
    info.external_attr = (stat.S_IFREG | lage) << 16
    info.compress_type = zipfile.ZIP_DEFLATED
    return info


def bygg_mac(kalla, ut, asar, asar_hash, ikon):
    with zipfile.ZipFile(kalla) as zin, zipfile.ZipFile(ut, "w", zipfile.ZIP_DEFLATED) as zut:
        for info in zin.infolist():
            ny = mac_sokvag(info.filename)
            if ny is None:
                continue
            post = zipfile.ZipInfo(ny, info.date_time)
            post.create_system = 3
            post.external_attr = info.external_attr
            lage = info.external_attr >> 16
            symlank = stat.S_ISLNK(lage)
            post.compress_type = zipfile.ZIP_STORED if info.is_dir() or symlank else zipfile.ZIP_DEFLATED
            if ny.endswith("/Contents/Info.plist"):
                zut.writestr(post, mac_plist(ny, zin.read(info), asar_hash))
            else:
                with zin.open(info) as lasare, zut.open(post, "w") as skrivare:
                    shutil.copyfileobj(lasare, skrivare, 1 << 20)
        resurser = f"{NAMN}.app/Contents/Resources/"
        with open(asar, "rb") as lasare, zut.open(zip_post(resurser + "app.asar", 0o644), "w") as skrivare:
            shutil.copyfileobj(lasare, skrivare, 1 << 20)
        zut.writestr(zip_post(resurser + "icon.icns", 0o644), ikon)
        zut.writestr(zip_post(resurser + "LICENSE.electron.txt", 0o644), zin.read("LICENSE"))
        zut.writestr(zip_post(resurser + "LICENSES.chromium.html", 0o644), zin.read("LICENSES.chromium.html"))


def kontrollera_mac(kalla, ut, asar_hash):
    with zipfile.ZipFile(kalla) as zin, zipfile.ZipFile(ut) as z:
        namn = set(z.namelist())
        app = f"{NAMN}.app/Contents/"
        assert not any("Electron.app" in n or "Electron Helper" in n for n in namn), "gamla Electron-namn kvar"
        programfil = z.getinfo(app + "MacOS/" + NAMN)
        assert stat.S_IMODE(programfil.external_attr >> 16) == 0o755, "programfilen är inte körbar"
        assert app + "Resources/app.asar" in namn and app + "Resources/icon.icns" in namn
        assert app + "Resources/default_app.asar" not in namn
        lankar_fore = {mac_sokvag(i.filename): zin.read(i) for i in zin.infolist() if stat.S_ISLNK(i.external_attr >> 16)}
        lankar_efter = {i.filename: z.read(i) for i in z.infolist() if stat.S_ISLNK(i.external_attr >> 16)}
        assert lankar_fore == lankar_efter and len(lankar_efter) == 14, "symboliska länkar ändrade"
        huvud = plistlib.loads(z.read(app + "Info.plist"))
        assert huvud["CFBundleName"] == NAMN and huvud["CFBundleExecutable"] == NAMN
        assert huvud["ElectronAsarIntegrity"]["Resources/app.asar"]["hash"] == asar_hash
        hjalpare = [n for n in namn if re.fullmatch(re.escape(app) + r"Frameworks/[^/]+ Helper[^/]*\.app/Contents/Info\.plist", n)]
        assert len(hjalpare) == 4, hjalpare
        for plist in hjalpare:
            korbar = plistlib.loads(z.read(plist))["CFBundleExecutable"]
            assert plist.replace("Info.plist", "MacOS/" + korbar) in namn, f"hjälpappens programfil saknas: {korbar}"
            assert korbar.startswith(NAMN + " Helper")


def tar_info(namn, typ=tarfile.REGTYPE, lage=0o644, storlek=0):
    info = tarfile.TarInfo(namn)
    info.type, info.mode, info.size, info.mtime = typ, lage, storlek, int(NU)
    info.uid = info.gid = 0
    info.uname = info.gname = "root"
    return info


def linux_poster(zin, asar, apparmor):
    poster = []
    for info in zin.infolist():
        if info.is_dir() or info.filename in ("resources/default_app.asar", "version"):
            continue
        namn = KORBAR if info.filename == "electron" else info.filename
        lage = stat.S_IMODE(info.external_attr >> 16) or 0o644
        poster.append((namn, lage, info.file_size, lambda i=info: zin.open(i)))
    asar_storlek = os.path.getsize(asar)
    poster.append(("resources/app.asar", 0o644, asar_storlek, lambda: open(asar, "rb")))
    poster.append(("resources/apparmor-profile", 0o644, len(apparmor), lambda: io.BytesIO(apparmor)))
    return poster


def mappar_for(sokvagar):
    mappar = set()
    for sokvag in sokvagar:
        delar = sokvag.split("/")[:-1]
        for i in range(1, len(delar) + 1):
            mappar.add("/".join(delar[:i]))
    return sorted(mappar)


class Hashlasare:
    def __init__(self, fil):
        self.fil, self.md5 = fil, hashlib.md5()

    def read(self, n=-1):
        data = self.fil.read(n)
        self.md5.update(data)
        return data


def bygg_tar_gz(zin, ut, asar, apparmor):
    rot = f"{KORBAR}-{VERSION}"
    poster = linux_poster(zin, asar, apparmor)
    with tarfile.open(ut, "w:gz", format=tarfile.GNU_FORMAT) as tar:
        tar.addfile(tar_info(rot, tarfile.DIRTYPE, 0o755))
        for mapp in mappar_for(p[0] for p in poster):
            tar.addfile(tar_info(f"{rot}/{mapp}", tarfile.DIRTYPE, 0o755))
        for namn, lage, storlek, oppna in poster:
            with oppna() as fil:
                tar.addfile(tar_info(f"{rot}/{namn}", lage=lage, storlek=storlek), fil)


def mall(text):
    return text.replace("${executable}", KORBAR).replace("${sanitizedProductName}", NAMN)


def bygg_deb(zin, ut, asar, tillfallig):
    mallar = os.path.join(HAR, "node_modules", "app-builder-lib", "templates", "linux")
    lasa = lambda fil: mall(open(os.path.join(mallar, fil), encoding="utf-8").read()).encode()
    apparmor = lasa("apparmor-profile.tpl")
    skrivbordsfil = "\n".join([
        "[Desktop Entry]",
        f"Name={NAMN}",
        "Comment=Skapa, redigera och skriv ut talkort",
        f'Exec="/{DEB_MAPP}/{KORBAR}" %U',
        "Terminal=false",
        "Type=Application",
        f"Icon={KORBAR}",
        f"StartupWMClass={APP_ID}",
        "Categories=Office;",
        "",
    ]).encode()
    poster = [(f"{DEB_MAPP}/{n}", l, s, o) for n, l, s, o in linux_poster(zin, asar, apparmor)]
    poster.append((f"usr/share/applications/{APP_ID}.desktop", 0o644, len(skrivbordsfil), lambda: io.BytesIO(skrivbordsfil)))
    for px in (128, 256, 512):
        bild = png(px)
        poster.append((f"usr/share/icons/hicolor/{px}x{px}/apps/{KORBAR}.png", 0o644, len(bild), lambda b=bild: io.BytesIO(b)))

    data = os.path.join(tillfallig, "data.tar.xz")
    md5 = []
    with tarfile.open(data, "w:xz", format=tarfile.GNU_FORMAT) as tar:
        tar.addfile(tar_info(".", tarfile.DIRTYPE, 0o755))
        for mapp in mappar_for(p[0] for p in poster):
            tar.addfile(tar_info(f"./{mapp}", tarfile.DIRTYPE, 0o755))
        for namn, lage, storlek, oppna in poster:
            with oppna() as fil:
                lasare = Hashlasare(fil)
                tar.addfile(tar_info(f"./{namn}", lage=lage, storlek=storlek), lasare)
                md5.append(f"{lasare.md5.hexdigest()}  {namn}\n")

    installerad_kib = sum(p[2] for p in poster) // 1024 + 1
    kontroll = "\n".join([
        f"Package: {KORBAR}",
        f"Version: {VERSION}",
        "Architecture: amd64",
        f"Maintainer: {NAMN}",
        f"Installed-Size: {installerad_kib}",
        "Depends: libgtk-3-0, libnotify4, libnss3, libxss1, libxtst6, xdg-utils, libatspi2.0-0, libuuid1, libsecret-1-0",
        "Section: misc",
        "Priority: optional",
        "Description: Skapa, redigera och skriv ut talkort",
        "",
    ]).encode()
    kontrollfiler = [("control", 0o644, kontroll), ("md5sums", 0o644, "".join(md5).encode()),
                     ("postinst", 0o755, lasa("after-install.tpl")), ("postrm", 0o755, lasa("after-remove.tpl"))]
    kontroll_tar = io.BytesIO()
    with tarfile.open(fileobj=kontroll_tar, mode="w:gz", format=tarfile.GNU_FORMAT) as tar:
        tar.addfile(tar_info(".", tarfile.DIRTYPE, 0o755))
        for namn, lage, innehall in kontrollfiler:
            tar.addfile(tar_info(f"./{namn}", lage=lage, storlek=len(innehall)), io.BytesIO(innehall))

    def medlem(fil, namn, storlek):
        fil.write(f"{namn:<16}{int(NU):<12}{0:<6}{0:<6}{'100644':<8}{storlek:<10}`\n".encode())

    with open(ut, "wb") as fil:
        fil.write(b"!<arch>\n")
        for namn, innehall in (("debian-binary", b"2.0\n"), ("control.tar.gz", kontroll_tar.getvalue())):
            medlem(fil, namn, len(innehall))
            fil.write(innehall + (b"\n" if len(innehall) % 2 else b""))
        storlek = os.path.getsize(data)
        medlem(fil, "data.tar.xz", storlek)
        with open(data, "rb") as lasare:
            shutil.copyfileobj(lasare, fil, 1 << 20)
        if storlek % 2:
            fil.write(b"\n")
    return apparmor


def las_ar(sokvag):
    medlemmar = {}
    with open(sokvag, "rb") as fil:
        assert fil.read(8) == b"!<arch>\n"
        while huvud := fil.read(60):
            assert huvud[58:60] == b"`\n", "trasigt ar-huvud"
            namn, storlek = huvud[:16].decode().strip(), int(huvud[48:58])
            medlemmar[namn] = fil.read(storlek)
            if storlek % 2:
                fil.read(1)
    return medlemmar


def kontrollera_linux(deb, tar_gz):
    medlemmar = las_ar(deb)
    assert list(medlemmar) == ["debian-binary", "control.tar.gz", "data.tar.xz"]
    with tarfile.open(fileobj=io.BytesIO(medlemmar["control.tar.gz"])) as tar:
        kontroll = tar.extractfile("./control").read().decode()
        assert f"Package: {KORBAR}\n" in kontroll and f"Version: {VERSION}\n" in kontroll
        assert tar.getmember("./postinst").mode == 0o755
    with tarfile.open(fileobj=io.BytesIO(medlemmar["data.tar.xz"])) as tar:
        filer = {m.name: m for m in tar.getmembers()}
        programfil = filer[f"./{DEB_MAPP}/{KORBAR}"]
        assert programfil.mode == 0o755 and programfil.uid == 0
        assert filer[f"./{DEB_MAPP}/chrome-sandbox"].uid == 0
        assert f"./{DEB_MAPP}/resources/app.asar" in filer
        assert f"./usr/share/applications/{APP_ID}.desktop" in filer
        assert f"./{DEB_MAPP}/resources/default_app.asar" not in filer
        assert all(f"./{m}" in filer for m in mappar_for(n[2:] for n in filer)), "mapp saknas i paketet"
    with tarfile.open(tar_gz) as tar:
        assert tar.getmember(f"{KORBAR}-{VERSION}/{KORBAR}").mode == 0o755


def main():
    os.makedirs(MAC_UT, exist_ok=True)
    os.makedirs(LINUX_UT, exist_ok=True)
    electron = hamta_electron()
    with tempfile.TemporaryDirectory() as tillfallig:
        asar, asar_hash = bygg_asar(tillfallig)
        ikon = icns(mac_ikon())
        for arkitektur, etikett in (("arm64", "Apple-Silicon"), ("x64", "Intel")):
            ut = os.path.join(MAC_UT, f"Ungerstalkortsverkstad-macOS-{etikett}.zip")
            bygg_mac(electron[f"darwin-{arkitektur}"], ut, asar, asar_hash, ikon)
            kontrollera_mac(electron[f"darwin-{arkitektur}"], ut, asar_hash)
            print("klar:", ut)
        deb = os.path.join(LINUX_UT, "Ungerstalkortsverkstad-Linux.deb")
        tar_gz = os.path.join(LINUX_UT, "Ungerstalkortsverkstad-Linux.tar.gz")
        with zipfile.ZipFile(electron["linux-x64"]) as zin:
            apparmor = bygg_deb(zin, deb, asar, tillfallig)
            bygg_tar_gz(zin, tar_gz, asar, apparmor)
        kontrollera_linux(deb, tar_gz)
        print("klar:", deb)
        print("klar:", tar_gz)


if __name__ == "__main__":
    main()
