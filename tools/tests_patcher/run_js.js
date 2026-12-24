// Applique les patchs générés par test_patcher.py avec le vrai code de patcher.js.
// Usage : node run_js.js <chemin patcher.js> <dossier de cas>
// manifest.txt : kind <tab> nom <tab> format [<tab> extra]
//   ok   : le patch s'applique et le résultat égale nom.exp
//   err  : PatchError dont le message correspond à new RegExp(extra, "i")
//   note : le patch s'applique et sourceCheck(format, patch) === extra (nom.exp comparé s'il existe)
//   slot : ignoré (cas d'interface, pas de moteur)
const fs = require("fs");
const path = require("path");
const E = require(path.resolve(process.argv[2]));
// RUP et BDF : fichiers chargés par la page après patcher.js, ici avec le même objet.
for (const f of ["rup", "bdf"]) {
    const code = fs.readFileSync(path.join(path.dirname(path.resolve(process.argv[2])), "formats", f + ".js"), "utf8");
    new Function("self", "module", code)({ GrimoirePatcher: E }, undefined);
}
const dir = process.argv[3];
const rd = (n) => new Uint8Array(fs.readFileSync(path.join(dir, n)));
const has = (n) => fs.existsSync(path.join(dir, n));
const same = (a, b) => a.length === b.length && Buffer.compare(Buffer.from(a), Buffer.from(b)) === 0;
let fails = 0;
function report(ok, label, info) {
    console.log("  [" + (ok ? "OK" : "ECHEC") + "] " + label + (info ? " " + info : ""));
    if (!ok) fails++;
}

for (const line of fs.readFileSync(path.join(dir, "manifest.txt"), "utf8").split("\n")) {
    if (!line.trim()) continue;
    const [kind, name, fmt, extra] = line.replace(/\r$/, "").split("\t");
    if (kind === "slot") continue;
    const src = rd(name + ".src"), patch = rd(name + ".patch");
    const detected = E.detectFormat(patch.subarray(0, 16), "inconnu.bin");
    let ok, info = "";
    try {
        const out = E.applyPatch(fmt, src, patch);
        if (kind === "ok") {
            ok = same(out, rd(name + ".exp"));
        } else if (kind === "note") {
            const sc = E.sourceCheck(fmt, patch);
            ok = sc === extra;
            if (!ok) info = "sourceCheck=" + sc + " attendu=" + extra;
            if (ok && has(name + ".exp")) ok = same(out, rd(name + ".exp"));
        } else { ok = false; info = "aucune erreur"; }
    } catch (e) {
        if (kind === "err") {
            ok = e instanceof E.PatchError && new RegExp(extra || "", "i").test(e.message);
            info = e.message;
            if (!(e instanceof E.PatchError)) info = "pas une PatchError : " + info;
        } else { ok = false; info = String(e && e.stack || e); }
    }
    if (detected !== fmt && !(kind === "err" && detected === null)) { ok = false; info += " détection=" + detected; }
    report(ok, name, info);
}

// ---------- Contrôles directs ----------
const B = (...a) => new Uint8Array(a);
const ascii = (s) => Uint8Array.from(Buffer.from(s, "latin1"));
function expectPatchError(label, fn, re) {
    try { fn(); report(false, label, "aucune erreur"); }
    catch (e) {
        report(e instanceof E.PatchError && (!re || re.test(e.message)), label, e instanceof E.PatchError ? "" : "pas une PatchError : " + e);
    }
}

// sniff
report(E.sniff(B(0x50, 0x4B, 3, 4), "a.bin") === "archive", "sniff zip");
report(E.sniff(B(0x37, 0x7A, 0xBC, 0xAF, 0x27, 0x1C), "a") === "archive", "sniff 7z");
report(E.sniff(ascii("Rar!"), "a") === "archive", "sniff rar");
report(E.sniff(B(0x1F, 0x8B, 8), "a") === "archive", "sniff gzip");
report(E.sniff(ascii("CISO"), "a.iso") === "cso", "sniff cso");
report(E.sniff(B(0, 0, 0, 0), "Jeu.ISO") === "jeu", "sniff extension iso");
report(E.sniff(B(0, 0, 0, 0), "x.gba") === "jeu", "sniff extension gba");
report(E.sniff(B(0, 0, 0, 0), "x.ngp") === "jeu", "sniff extension ngp");
report(E.sniff(B(0, 0, 0, 0), "x.txt") === null, "sniff inconnu");
report(E.sniff(B(), "noext") === null, "sniff sans extension");

// isVcdiff
report(E.isVcdiff(B(0xD6, 0xC3, 0xC4, 0)) === true, "isVcdiff vrai");
report(E.isVcdiff(B(0xD6, 0xC3, 0xC5)) === false, "isVcdiff faux");
report(E.isVcdiff(B(0xD6, 0xC3)) === false, "isVcdiff trop court");

// IPS sans EOF
expectPatchError("IPS sans EOF", () => E.applyIps(new Uint8Array(16), Uint8Array.from([...ascii("PATCH"), 0, 0, 2, 0, 1, 0x55])), /corrompu ou incomplet/);
report((() => { try { return E.applyIps(new Uint8Array(16), Uint8Array.from([...ascii("PATCH"), 0, 0, 2, 0, 1, 0x55, ...ascii("EOF")]))[2] === 0x55; } catch (e) { return false; } })(), "IPS avec EOF");

// Mauvaise signature / trop court
expectPatchError("IPS pas un patch", () => E.applyIps(new Uint8Array(4), ascii("XXXXXXXX")), /n.est pas un patch IPS valide/);
expectPatchError("BPS pas un patch", () => E.applyBps(new Uint8Array(4), new Uint8Array(40)), /n.est pas un patch BPS valide/);
expectPatchError("BPS trop court", () => E.applyBps(new Uint8Array(4), ascii("BPS1abc")), /corrompu ou incomplet/);
expectPatchError("UPS pas un patch", () => E.applyUps(new Uint8Array(4), new Uint8Array(40)), /n.est pas un patch UPS valide/);
expectPatchError("UPS trop court", () => E.applyUps(new Uint8Array(4), ascii("UPS1abc")), /corrompu ou incomplet/);
expectPatchError("PPF pas un patch", () => E.applyPpf(new Uint8Array(4), new Uint8Array(100)), /n.est pas un patch PPF valide/);
expectPatchError("PPF trop court", () => E.applyPpf(new Uint8Array(4), ascii("PPF20")), /corrompu ou incomplet/);
expectPatchError("APS pas un patch", () => E.applyAps(new Uint8Array(4), new Uint8Array(40)), /n.est pas un patch APS valide/);

// Tailles corrompues : PatchError, jamais RangeError
function ppf3(off, n) {
    const p = new Uint8Array(60 + 9 + n);
    p.set(ascii("PPF30"), 0);
    p[3] = 0x33;
    const dv = new DataView(p.buffer);
    dv.setUint32(60, off >>> 0, true);
    dv.setUint32(64, Math.floor(off / 4294967296), true);
    p[68] = n;
    return p;
}
expectPatchError("PPF3 offset énorme", () => E.applyPpf(new Uint8Array(100), ppf3(2 ** 40, 4)), /corrompu ou incomplet/);
expectPatchError("PPF3 offset 4 Gio", () => E.applyPpf(new Uint8Array(100), ppf3(0xF0000000, 4)), /corrompu ou incomplet/);
report((() => { try { return E.applyPpf(new Uint8Array(100), ppf3(10, 4)).length === 100; } catch (e) { return false; } })(), "PPF3 normal");

const gba = new Uint8Array(12 + 0x10008);
gba.set(ascii("APS1"), 0);
new DataView(gba.buffer).setUint32(4, 100, true);
new DataView(gba.buffer).setUint32(8, 0xFFFFFFF0, true);
expectPatchError("APS GBA taille finale énorme", () => E.applyAps(new Uint8Array(100), gba), /corrompu ou incomplet/);

function apsN64(outSize, off, n, rle) {
    const p = new Uint8Array(61 + 4 + 5 + 2);
    p.set(ascii("APS10"), 0);
    const dv = new DataView(p.buffer);
    dv.setUint32(57, outSize, true);
    dv.setUint32(61, off, true);
    p[65] = n; // 0 = RLE
    p[66] = 7;
    p[67] = rle;
    return p;
}
expectPatchError("APS N64 taille finale énorme", () => E.applyAps(new Uint8Array(100), apsN64(0xFFFFFFF0, 0, 1, 0)), /corrompu ou incomplet/);
expectPatchError("APS N64 offset énorme (copie)", () => E.applyAps(new Uint8Array(100), apsN64(100, 0xF0000000, 1, 0)), /corrompu ou incomplet/);
expectPatchError("APS N64 offset énorme (RLE)", () => E.applyAps(new Uint8Array(100), apsN64(100, 0xF0000000, 0, 9)), /corrompu ou incomplet/);

// checkSize direct
expectPatchError("checkSize refuse", () => E.checkSize(100 + 268435457, new Uint8Array(100), "PPF"));
report((() => { try { E.checkSize(100 + 268435456, new Uint8Array(100), "PPF"); return true; } catch (e) { return false; } })(), "checkSize accepte la limite");

// sourceCheck
report(E.sourceCheck("bps", B()) === "crc" && E.sourceCheck("ups", B()) === "crc", "sourceCheck bps/ups");
report(E.sourceCheck("ips", B()) === "aucun", "sourceCheck ips");
report(E.sourceCheck("ppf", ascii("PPF10")) === "aucun", "sourceCheck ppf1");
report(E.sourceCheck("ppf", ascii("PPF20")) === "taille", "sourceCheck ppf2");
{
    const p3 = new Uint8Array(70); p3.set(ascii("PPF30"), 0);
    report(E.sourceCheck("ppf", p3) === "aucun", "sourceCheck ppf3 simple");
    p3[57] = 1;
    report(E.sourceCheck("ppf", p3) === "bloc", "sourceCheck ppf3 bloc");
}
report(E.sourceCheck("aps", ascii("APS1")) === "taille", "sourceCheck aps gba");
report(E.sourceCheck("aps", ascii("APS10")) === "aucun", "sourceCheck aps n64");
report(E.sourceCheck("rup", B()) === "md5" && E.sourceCheck("bdf", B()) === "aucun", "sourceCheck rup/bdf");
report(E.detectFormat(B(0, 0), "a.rup") === "rup" && E.detectFormat(B(0, 0), "a.bsdiff") === "bdf", "extensions rup/bdf");

// vcdiffScan sur des en-têtes construits à la main (fenêtres : indicateur 0, longueur L, L octets)
function win(len) { return [0x00, len, ...new Array(len).fill(0x11)]; }
const reader = (buf) => async (o, l) => buf.subarray(o, Math.min(buf.length, o + l));
(async () => {
    const hd = [0xD6, 0xC3, 0xC4, 0x00, 0x00];
    const valid = Uint8Array.from([...hd, ...win(10), ...win(5), 0x01, 0x80, 0x00, 0x03, 0x03, 0x01, 0x02, 0x03]);
    // fenêtre avec segment source : indicateur 1, taille 0x81 0x00 (128), position 0, longueur 3
    const r1 = await E.vcdiffScan(reader(valid), valid.length);
    report(r1.ok === true && r1.windows === 3, "vcdiffScan chaîne valide", JSON.stringify(r1));
    const trunc = valid.subarray(0, valid.length - 2);
    const r2 = await E.vcdiffScan(reader(trunc), trunc.length);
    report(r2.ok === false, "vcdiffScan chaîne tronquée", JSON.stringify(r2));
    const garb = Uint8Array.from([...valid, 0xFF, 0xFF, 0xFF]);
    const r3 = await E.vcdiffScan(reader(garb), garb.length);
    report(r3.ok === false, "vcdiffScan octets en trop", JSON.stringify(r3));
    const noWin = Uint8Array.from(hd);
    const r4 = await E.vcdiffScan(reader(noWin), noWin.length);
    report(r4.ok === false, "vcdiffScan sans fenêtre", JSON.stringify(r4));
    const bad = Uint8Array.from([0x50, 0x4B, 3, 4, 0, 1, 2]);
    const r5 = await E.vcdiffScan(reader(bad), bad.length);
    report(r5.ok === false, "vcdiffScan pas un vcdiff", JSON.stringify(r5));
    // en-tête avec en-tête d'application (bit 0x04, 3 octets)
    const app = Uint8Array.from([0xD6, 0xC3, 0xC4, 0, 0x04, 3, 65, 66, 67, ...win(4)]);
    const r6 = await E.vcdiffScan(reader(app), app.length);
    report(r6.ok === true && r6.windows === 1, "vcdiffScan avec en-tête d'application", JSON.stringify(r6));
    process.exit(fails ? 1 : 0);
})();
