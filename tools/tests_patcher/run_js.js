// Applique les patchs générés par test_patcher.py avec le vrai code de patcher.js.
// Usage : node run_js.js <chemin patcher.js> <dossier de cas>
const fs = require("fs");
const path = require("path");
const E = require(path.resolve(process.argv[2]));
const dir = process.argv[3];
const rd = (n) => new Uint8Array(fs.readFileSync(path.join(dir, n)));
let fails = 0;
for (const line of fs.readFileSync(path.join(dir, "manifest.txt"), "utf8").split("\n")) {
    if (!line.trim()) continue;
    const [kind, name, fmt] = line.split("\t");
    const src = rd(name + ".src"), patch = rd(name + ".patch");
    const detected = E.detectFormat(patch.subarray(0, 16), "inconnu.bin");
    let ok, info = "";
    try {
        const out = E.applyPatch(fmt, src, patch);
        if (kind === "ok") {
            const exp = rd(name + ".exp");
            ok = out.length === exp.length && Buffer.compare(Buffer.from(out), Buffer.from(exp)) === 0;
        } else { ok = false; info = "aucune erreur"; }
    } catch (e) {
        if (kind === "err") { ok = /CRC32 attendu/.test(e.message); info = e.message; }
        else { ok = false; info = String(e && e.stack || e); }
    }
    if (detected !== fmt) { ok = false; info += " détection=" + detected; }
    console.log("  [" + (ok ? "OK" : "ECHEC") + "] " + name + " " + info);
    if (!ok) fails++;
}
process.exit(fails ? 1 : 0);
