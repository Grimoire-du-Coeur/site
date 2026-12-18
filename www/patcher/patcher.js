/**
 * Web Patcher Universel - Le Grimoire du Cœur
 * Fonctionne pour n'importe quel jeu.
 * .xdelta / .vcdiff : WebAssembly xdelta3 (dans un worker).
 * .ips, .bps, .ups, .ppf, .aps : moteurs natifs ci-dessous (fonctions pures, testables).
 */

const PatcherEngine = (function () {
    class PatchError extends Error {}

    // ---------- Outils ----------
    const CRC_TABLE = (function () {
        const t = new Uint32Array(256);
        for (let n = 0; n < 256; n++) {
            let c = n;
            for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
            t[n] = c >>> 0;
        }
        return t;
    })();

    function crc32(buf, start, end) {
        let c = 0xFFFFFFFF;
        const s = start || 0;
        const e = end === undefined ? buf.length : end;
        for (let i = s; i < e; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xFF] ^ (c >>> 8);
        return (c ^ 0xFFFFFFFF) >>> 0;
    }

    function hex8(n) {
        return (n >>> 0).toString(16).toUpperCase().padStart(8, "0");
    }

    function u32(b, o) {
        return ((b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0);
    }

    function hasMagic(b, str, at) {
        const o = at || 0;
        if (b.length < o + str.length) return false;
        for (let i = 0; i < str.length; i++) {
            if (b[o + i] !== str.charCodeAt(i)) return false;
        }
        return true;
    }

    function srcMismatch(expected, found) {
        return new PatchError("Ce patch attend une autre version du jeu (CRC32 attendu " + hex8(expected) +
            ", trouvé " + hex8(found) + "). Repartez d'une copie propre de la bonne version.");
    }

    function pasUnPatch(format) {
        return new PatchError("Ce fichier n'est pas un patch " + format + " valide. Vérifiez que vous avez choisi le bon fichier, ou téléchargez-le à nouveau.");
    }

    function tailleMismatch(expected, found) {
        return new PatchError("Ce patch attend une autre version du jeu (taille attendue " + expected +
            " octets, trouvée " + found + " octets). Repartez d'une copie propre de la bonne version.");
    }

    // Refuse une taille annoncée démesurée (patch corrompu) avant toute allocation.
    const MAX_GROWTH = 268435456;
    function checkSize(size, src, format) {
        if (!(size <= src.length + MAX_GROWTH)) throw badPatch(format);
    }

    function badPatch(format) {
        return new PatchError("Le fichier de patch " + format + " est corrompu ou incomplet. Téléchargez-le à nouveau.");
    }

    // Agrandit (copie) un tableau si besoin, rempli de zéros
    function grow(out, size) {
        if (size <= out.length) return out;
        const n = new Uint8Array(size);
        n.set(out);
        return n;
    }

    // ---------- IPS ----------
    function applyIps(src, patch) {
        if (!hasMagic(patch, "PATCH")) throw pasUnPatch("IPS");
        let pos = 5;
        const len = patch.length;
        let out = src.slice();
        let sawEof = false;

        while (pos < len) {
            if (pos + 3 <= len && patch[pos] === 0x45 && patch[pos + 1] === 0x4F && patch[pos + 2] === 0x46) {
                pos += 3;
                if (pos + 3 <= len) {
                    const trunc = (patch[pos] << 16) | (patch[pos + 1] << 8) | patch[pos + 2];
                    out = out.slice(0, trunc);
                }
                sawEof = true;
                break;
            }
            if (pos + 5 > len) throw badPatch("IPS");
            const off = (patch[pos] << 16) | (patch[pos + 1] << 8) | patch[pos + 2];
            const size = (patch[pos + 3] << 8) | patch[pos + 4];
            pos += 5;
            if (size === 0) {
                if (pos + 3 > len) throw badPatch("IPS");
                const rle = (patch[pos] << 8) | patch[pos + 1];
                const val = patch[pos + 2];
                pos += 3;
                out = grow(out, off + rle);
                out.fill(val, off, off + rle);
            } else {
                if (pos + size > len) throw badPatch("IPS");
                out = grow(out, off + size);
                out.set(patch.subarray(pos, pos + size), off);
                pos += size;
            }
        }
        if (!sawEof) throw badPatch("IPS");
        return out;
    }

    // ---------- BPS (byuu / near) ----------
    function applyBps(src, patch) {
        if (!hasMagic(patch, "BPS1")) throw pasUnPatch("BPS");
        if (patch.length < 19) throw badPatch("BPS");
        const end = patch.length - 12;
        const srcCrc = u32(patch, end);
        const tgtCrc = u32(patch, end + 4);
        const patchCrc = u32(patch, end + 8);
        if (crc32(patch, 0, patch.length - 4) !== patchCrc) {
            throw badPatch("BPS");
        }

        let pos = 4;
        function vint() {
            let data = 0, shift = 1;
            for (;;) {
                if (pos >= end) throw badPatch("BPS");
                const x = patch[pos++];
                data += (x & 0x7F) * shift;
                if (x & 0x80) break;
                shift *= 128;
                data += shift;
            }
            return data;
        }

        const srcSize = vint();
        const tgtSize = vint();
        const metaSize = vint();
        pos += metaSize;

        const found = crc32(src);
        if (src.length !== srcSize || found !== srcCrc) throw srcMismatch(srcCrc, found);

        const out = new Uint8Array(tgtSize);
        let o = 0;
        let srcRel = 0;
        let tgtRel = 0;

        while (pos < end) {
            const data = vint();
            const cmd = data % 4;
            const length = Math.floor(data / 4) + 1;
            if (o + length > tgtSize) throw badPatch("BPS");
            if (cmd === 0) { // SourceRead
                if (o + length > src.length) throw badPatch("BPS");
                out.set(src.subarray(o, o + length), o);
            } else if (cmd === 1) { // TargetRead
                if (pos + length > end) throw badPatch("BPS");
                out.set(patch.subarray(pos, pos + length), o);
                pos += length;
            } else if (cmd === 2) { // SourceCopy
                const d = vint();
                srcRel += ((d % 2) ? -1 : 1) * Math.floor(d / 2);
                if (srcRel < 0 || srcRel + length > src.length) throw badPatch("BPS");
                out.set(src.subarray(srcRel, srcRel + length), o);
                srcRel += length;
            } else { // TargetCopy (peut se recouvrir : octet par octet)
                const d = vint();
                tgtRel += ((d % 2) ? -1 : 1) * Math.floor(d / 2);
                if (tgtRel < 0 || tgtRel >= o + length) throw badPatch("BPS");
                for (let i = 0; i < length; i++) out[o + i] = out[tgtRel++];
            }
            o += length;
        }
        if (o !== tgtSize) throw badPatch("BPS");
        if (crc32(out) !== tgtCrc) {
            throw new PatchError("Le résultat ne correspond pas à ce que le patch annonce (CRC32 de sortie incorrect). Repartez d'une copie propre du jeu.");
        }
        return out;
    }

    // ---------- UPS ----------
    function applyUps(src, patch) {
        if (!hasMagic(patch, "UPS1")) throw pasUnPatch("UPS");
        if (patch.length < 18) throw badPatch("UPS");
        const end = patch.length - 12;
        const srcCrc = u32(patch, end);
        const tgtCrc = u32(patch, end + 4);
        const patchCrc = u32(patch, end + 8);
        if (crc32(patch, 0, patch.length - 4) !== patchCrc) {
            throw badPatch("UPS");
        }

        let pos = 4;
        function vint() {
            let data = 0, shift = 1;
            for (;;) {
                if (pos >= end) throw badPatch("UPS");
                const x = patch[pos++];
                data += (x & 0x7F) * shift;
                if (x & 0x80) break;
                shift *= 128;
                data += shift;
            }
            return data;
        }

        const srcSize = vint();
        const tgtSize = vint();

        // Un patch UPS marche dans les deux sens : on regarde dans quel sens il s'applique.
        const found = crc32(src);
        let outSize, expectOut;
        if (src.length === srcSize && found === srcCrc) {
            outSize = tgtSize;
            expectOut = tgtCrc;
        } else if (src.length === tgtSize && found === tgtCrc) {
            outSize = srcSize;
            expectOut = srcCrc;
        } else {
            throw srcMismatch(srcCrc, found);
        }

        const out = new Uint8Array(Math.max(srcSize, tgtSize));
        out.set(src);
        let offset = 0;
        while (pos < end) {
            offset += vint();
            for (;;) {
                if (pos >= end) throw badPatch("UPS");
                const x = patch[pos++];
                if (offset >= out.length) {
                    if (x !== 0) throw badPatch("UPS");
                } else {
                    out[offset] ^= x;
                }
                offset++;
                if (x === 0) break;
            }
        }
        const result = out.slice(0, outSize);
        if (crc32(result) !== expectOut) {
            throw new PatchError("Le résultat ne correspond pas à ce que le patch annonce (CRC32 de sortie incorrect). Repartez d'une copie propre du jeu.");
        }
        return result;
    }

    // ---------- PPF (PlayStation) ----------
    const DIZ = "@BEGIN_FILE_ID.DIZ";

    function applyPpf(src, patch, opts) {
        const warnings = (opts && opts.warnings) || [];
        if (!hasMagic(patch, "PPF") || (patch.length > 3 && (patch[3] < 0x31 || patch[3] > 0x33))) throw pasUnPatch("PPF");
        if (patch.length < 56) throw badPatch("PPF");
        const version = patch[3] - 0x30; // 1, 2 ou 3
        let pos;
        let wide = false; // offsets sur 64 bits (PPF3)
        let undo = false;

        if (version === 1) {
            pos = 56;
        } else if (version === 2) {
            if (patch.length < 1084) throw badPatch("PPF");
            const expected = u32(patch, 56);
            if (expected !== src.length) {
                throw tailleMismatch(expected, src.length);
            }
            if (src.length >= 0x9320 + 1024 && !sameBytes(src, 0x9320, patch, 60, 1024)) {
                warnings.push("Le contrôle de bloc du patch PPF ne correspond pas à votre image : ce n'est sans doute pas la bonne version du jeu.");
            }
            pos = 1084;
        } else {
            if (patch.length < 60) throw badPatch("PPF");
            wide = true;
            const imageType = patch[56];
            const blockCheck = patch[57];
            undo = patch[58] === 1;
            pos = 60;
            if (blockCheck === 1) {
                if (patch.length < 1084) throw badPatch("PPF");
                const at = imageType === 1 ? 0x80A0 : 0x9320;
                if (src.length >= at + 1024 && !sameBytes(src, at, patch, 60, 1024)) {
                    warnings.push("Le contrôle de bloc du patch PPF ne correspond pas à votre image : ce n'est sans doute pas la bonne version du jeu.");
                }
                pos = 1084;
            }
        }

        let out = src.slice();
        const offSize = wide ? 8 : 4;
        while (pos < patch.length) {
            if (hasMagic(patch, DIZ, pos)) break; // description FILE_ID.DIZ en fin de fichier
            if (pos + offSize + 1 > patch.length) throw badPatch("PPF");
            let off = u32(patch, pos);
            if (wide) off += u32(patch, pos + 4) * 4294967296;
            const n = patch[pos + offSize];
            pos += offSize + 1;
            if (pos + n * (undo ? 2 : 1) > patch.length) throw badPatch("PPF");
            checkSize(off + n, src, "PPF");
            out = grow(out, off + n);
            out.set(patch.subarray(pos, pos + n), off);
            pos += n * (undo ? 2 : 1);
        }
        return out;
    }

    function sameBytes(a, ao, b, bo, n) {
        for (let i = 0; i < n; i++) if (a[ao + i] !== b[bo + i]) return false;
        return true;
    }

    // ---------- APS (GBA "APS1" et N64 "APS10") ----------
    function applyAps(src, patch) {
        if (hasMagic(patch, "APS10")) return applyApsN64(src, patch);
        if (hasMagic(patch, "APS1")) return applyApsGba(src, patch);
        throw pasUnPatch("APS");
    }

    function applyApsGba(src, patch) {
        // En-tête : "APS1", taille d'origine (u32), taille finale (u32). Puis blocs de 0x10008 octets :
        // offset (u32), CRC16 avant (u16), CRC16 après (u16), 0x10000 octets de XOR.
        if (patch.length < 12 || (patch.length - 12) % 0x10008 !== 0) throw badPatch("APS");
        const origSize = u32(patch, 4);
        const newSize = u32(patch, 8);
        if (src.length !== origSize) {
            throw tailleMismatch(origSize, src.length);
        }
        checkSize(newSize, src, "APS");
        const out = new Uint8Array(newSize);
        out.set(src.subarray(0, Math.min(src.length, newSize)));
        for (let pos = 12; pos < patch.length; pos += 0x10008) {
            const off = u32(patch, pos);
            const n = Math.max(0, Math.min(0x10000, newSize - off));
            for (let i = 0; i < n; i++) out[off + i] ^= patch[pos + 8 + i];
        }
        return out;
    }

    function applyApsN64(src, patch) {
        // "APS10", type (0 simple, 1 N64), méthode (0), description (50 octets),
        // si N64 : format (1), id cartouche (3), pays (1), CRC (8), 5 octets de bourrage.
        if (patch.length < 61) throw badPatch("APS");
        const type = patch[5];
        if (patch[6] !== 0) throw new PatchError("Ce fichier APS utilise une méthode d'encodage inconnue.");
        let pos = 57;
        if (type === 1) pos += 18;
        if (pos + 4 > patch.length) throw badPatch("APS");
        const outSize = u32(patch, pos);
        pos += 4;
        checkSize(outSize, src, "APS");
        let out = new Uint8Array(outSize);
        out.set(src.subarray(0, Math.min(src.length, outSize)));
        while (pos < patch.length) {
            if (pos + 5 > patch.length) throw badPatch("APS");
            const off = u32(patch, pos);
            const n = patch[pos + 4];
            pos += 5;
            if (n === 0) {
                if (pos + 2 > patch.length) throw badPatch("APS");
                const val = patch[pos];
                const rle = patch[pos + 1];
                pos += 2;
                checkSize(off + rle, src, "APS");
                out = grow(out, off + rle);
                out.fill(val, off, off + rle);
            } else {
                if (pos + n > patch.length) throw badPatch("APS");
                checkSize(off + n, src, "APS");
                out = grow(out, off + n);
                out.set(patch.subarray(pos, pos + n), off);
                pos += n;
            }
        }
        return out;
    }

    // ---------- Détection du format ----------
    // head : premiers octets du patch (Uint8Array). Signature d'abord, extension en secours.
    function isVcdiff(head) {
        return !!head && head.length >= 3 && head[0] === 0xD6 && head[1] === 0xC3 && head[2] === 0xC4;
    }

    function detectFormat(head, fileName) {
        if (isVcdiff(head)) return "xdelta";
        if (hasMagic(head, "BPS1")) return "bps";
        if (hasMagic(head, "UPS1")) return "ups";
        if (hasMagic(head, "PPF") && head.length >= 5 && head[3] >= 0x31 && head[3] <= 0x33) return "ppf";
        if (hasMagic(head, "APS1")) return "aps";
        if (hasMagic(head, "PATCH")) return "ips";
        const ext = (fileName || "").split(".").pop().toLowerCase();
        if (ext === "xdelta" || ext === "vcdiff") return "xdelta";
        if (ext === "ips" || ext === "bps" || ext === "ups" || ext === "ppf" || ext === "aps") return ext;
        return null;
    }

    // Ce que le format permet de vérifier sur le jeu source : 'crc', 'taille', 'bloc' ou 'aucun'.
    function sourceCheck(format, patch) {
        const f = String(format || "").toLowerCase();
        if (f === "bps" || f === "ups") return "crc";
        if (f === "ppf") {
            const v = patch && patch.length > 3 ? patch[3] - 0x30 : 0;
            if (v === 2) return "taille";
            if (v === 3 && patch.length > 57 && patch[57] === 1) return "bloc";
            return "aucun";
        }
        if (f === "aps") return patch && hasMagic(patch, "APS10") ? "aucun" : "taille";
        return "aucun";
    }

    const GAME_EXT = ["iso", "bin", "img", "cue", "chd", "pbp", "gba", "gb", "gbc", "nes", "sfc", "smc",
        "n64", "z64", "v64", "nds", "3ds", "md", "gen", "sms", "gg", "pce", "vb", "ws", "ngp"];

    // Type du fichier d'après sa signature puis son extension : 'archive', 'cso', 'jeu' ou null.
    function sniff(head, fileName) {
        const h = head || [];
        const at = (...b) => h.length >= b.length && b.every((v, i) => h[i] === v);
        if (at(0x50, 0x4B, 0x03, 0x04) || at(0x37, 0x7A, 0xBC, 0xAF, 0x27, 0x1C) ||
            at(0x52, 0x61, 0x72, 0x21) || at(0x1F, 0x8B)) return "archive";
        if (at(0x43, 0x49, 0x53, 0x4F)) return "cso";
        const name = String(fileName || "");
        const ext = name.indexOf(".") >= 0 ? name.split(".").pop().toLowerCase() : "";
        if (GAME_EXT.indexOf(ext) >= 0) return "jeu";
        return null;
    }

    // Parcourt la chaîne de fenêtres d'un fichier VCDIFF sans le décoder.
    // readBytes(offset, len) -> Uint8Array (ou promesse). Retourne { ok, windows, reason }.
    async function vcdiffScan(readBytes, size) {
        const fail = (reason) => ({ ok: false, windows: 0, reason });
        if (size < 5) return fail("trop court");
        const head = await readBytes(0, 5);
        if (!isVcdiff(head) || head[3] !== 0 || (head[4] & ~0x07)) return fail("en-tête");
        const hdr = head[4];
        let pos = 5;
        async function vint() {
            const buf = await readBytes(pos, Math.min(10, size - pos));
            let v = 0;
            for (let i = 0; i < buf.length; i++) {
                v = v * 128 + (buf[i] & 0x7F);
                if (!(buf[i] & 0x80)) { pos += i + 1; return v; }
            }
            return -1;
        }
        if (hdr & 0x01) pos += 1;
        if (hdr & 0x02) { const l = await vint(); if (l < 0) return fail("tronqué"); pos += l; }
        if (hdr & 0x04) { const a = await vint(); if (a < 0) return fail("tronqué"); pos += a; }
        if (pos > size) return fail("tronqué");
        let windows = 0;
        while (pos < size) {
            const w = await readBytes(pos, 1);
            if (!w.length) return fail("tronqué");
            pos += 1;
            if ((w[0] & ~0x07) || ((w[0] & 3) === 3)) return fail("fenêtre invalide");
            if (w[0] & 3) {
                if ((await vint()) < 0) return fail("tronqué");
                if ((await vint()) < 0) return fail("tronqué");
            }
            const enc = await vint();
            if (enc < 0) return fail("tronqué");
            pos += enc;
            if (pos > size) return { ok: false, windows, reason: "tronqué" };
            windows++;
        }
        return { ok: windows > 0 && pos === size, windows, reason: windows ? "" : "aucune fenêtre" };
    }

    function applyPatch(format, src, patch, opts) {
        switch (format) {
            case "ips": return applyIps(src, patch);
            case "bps": return applyBps(src, patch);
            case "ups": return applyUps(src, patch);
            case "ppf": return applyPpf(src, patch, opts);
            case "aps": return applyAps(src, patch);
            default: throw new PatchError("Format de patch non géré : " + format);
        }
    }

    // ---------- Mémoire ----------
    const GIB = 1073741824;

    // Retourne un message d'avertissement (ou null). Ne bloque jamais seul.
    function memoryAdvice(size, nav) {
        const n = nav || {};
        const ua = n.userAgent || "";
        const mobile = /Android|iPhone|iPad|iPod|Mobile/i.test(ua) ||
            (n.maxTouchPoints > 1 && /Macintosh/.test(ua));
        const lowMem = typeof n.deviceMemory === "number" && n.deviceMemory <= 2;
        const gb = (size / GIB).toFixed(1).replace(".", ",");
        if (mobile && (size > 2 * GIB || (lowMem && size > GIB / 2))) {
            return { mobile: true, message: "Ce fichier fait " + gb + " Go : sur téléphone, le navigateur risque de manquer de mémoire. Préférez un ordinateur." };
        }
        if (size > 2 * GIB) {
            return { mobile: false, message: "Ce fichier fait " + gb + " Go : le navigateur risque de manquer de mémoire. Fermez les autres onglets avant de continuer." };
        }
        return null;
    }

    const api = {
        PatchError, crc32, applyIps, applyBps, applyUps, applyPpf, applyAps,
        detectFormat, applyPatch, memoryAdvice,
        checkSize, sourceCheck, sniff, isVcdiff, vcdiffScan, pasUnPatch, badPatch
    };
    if (typeof module !== "undefined" && module.exports) module.exports = api;
    return api;
})();

if (typeof document !== "undefined") document.addEventListener("DOMContentLoaded", () => {
    let romFile = null;
    let patchFile = null;
    let patchMode = null; // 'xdelta' | 'ips' | 'bps' | 'ups' | 'ppf' | 'aps'
    const FORMAT_NAMES = { xdelta: "xdelta", ips: "IPS", bps: "BPS", ups: "UPS", ppf: "PPF", aps: "APS" };
    let worker = null;
    // Éléments DOM
    const zoneRom = document.getElementById("zoneRom");
    const inputRom = document.getElementById("inputRom");
    const infoRom = document.getElementById("infoRom");
    const labelRom = document.getElementById("labelRom");

    const zonePatch = document.getElementById("zonePatch");
    const inputPatch = document.getElementById("inputPatch");
    const infoPatch = document.getElementById("infoPatch");
    const labelPatch = document.getElementById("labelPatch");

    const btnApply = document.getElementById("btnApplyPatch");
    const btnText = document.getElementById("btnApplyText");
    const btnSpinner = document.getElementById("btnApplySpinner");

    const progressBox = document.getElementById("patcherProgress");
    const progressBar = document.getElementById("patcherProgressBar");
    const progressStatus = document.getElementById("patcherStatus");
    const progressPct = document.getElementById("patcherPct");

    const alertBox = document.getElementById("patcherAlert");
    const alertTitle = document.getElementById("patcherAlertTitle");
    const alertMsg = document.getElementById("patcherAlertMsg");

    function formatSize(bytes) {
        if (bytes >= 1073741824) return (bytes / 1073741824).toFixed(2) + " Go";
        if (bytes >= 1048576) return (bytes / 1048576).toFixed(1) + " Mo";
        if (bytes >= 1024) return (bytes / 1024).toFixed(0) + " Ko";
        return bytes + " octets";
    }

    function showAlert(title, message, type = "info") {
        alertBox.className = "patcher-alert";
        if (type === "success") {
            alertBox.classList.add("alert-success");
        } else if (type === "error") {
            alertBox.classList.add("alert-error");
        }
        alertTitle.textContent = title;
        alertMsg.innerHTML = message.replace(/\n/g, "<br>");
        alertBox.style.display = "flex";
        alertBox.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }

    function showSuccessAlert(fileName, size, downloadUrl, opts) {
        const o = opts || {};
        const isP2 = fileName.toLowerCase().includes("p2") || 
                     (romFile && romFile.name.toLowerCase().includes("p2")) || 
                     (patchFile && patchFile.name.toLowerCase().includes("p2"));
        let msg = `<span class="pa-fichier">${escapeHtml(fileName)}</span>` +
                  `<span class="pa-meta">${formatSize(size)}. Le téléchargement a démarré : le fichier est dans vos téléchargements.</span>`;
        if (downloadUrl) {
            msg += `<a class="btn btn-line pa-btn" href="${downloadUrl}" download="${escapeHtml(fileName)}">Télécharger à nouveau</a>`;
        }
        if (isP2) {
            msg += `<span class="pa-suite">Pour jouer, ouvrez cette ISO dans PPSSPP (<em>Charger…</em>) ou copiez-la sur votre PSP ou PS Vita. Sur PPSSPP, vous pouvez ajouter <a href="../p2is/#f-hd">le pack de textures HD</a>.</span>`;
        }
        (o.notes || []).forEach((n) => {
            msg += `<span class="pa-suite">${escapeHtml(n)}</span>`;
        });
        showAlert(o.titre || "Patch appliqué", msg, o.type || "success");
    }

    function hideAlert() {
        alertBox.style.display = "none";
    }

    function updateProgress(pct, statusText) {
        if (pct === null) {
            progressBox.style.display = "none";
            return;
        }
        progressBox.style.display = "block";
        const clamped = Math.min(100, Math.max(0, pct));
        progressBar.style.width = clamped + "%";
        progressPct.textContent = Math.floor(clamped) + "%";
        if (statusText) progressStatus.textContent = statusText;
    }

    const TXT_ILLISIBLE = "Le navigateur n'arrive plus à lire un des deux fichiers (déplacé, renommé ou supprimé ?). Choisissez-les à nouveau, puis réessayez.";
    const TXT_MOTEUR = "Rechargez la page, puis réessayez. Si la page est ouverte depuis un fichier de votre ordinateur, ouvrez-la plutôt sur le site.";
    const TXT_MEMOIRE = "Le navigateur n'a pas pu charger le fichier en mémoire. Fermez les autres onglets, ou appliquez le patch depuis un ordinateur.";
    const TXT_ESPACE = "Il n'y a pas assez de place pour écrire le jeu patché. Libérez de l'espace, puis réessayez.";

    async function lireTete(file, n) {
        return new Uint8Array(await file.slice(0, n).arrayBuffer());
    }

    // Toute erreur passe par ici : plus de barre ni de spinner qui restent allumés.
    function finErreur(titre, html) {
        if (worker) {
            worker.terminate();
            worker = null;
        }
        updateProgress(null);
        btnSpinner.style.display = "none";
        btnApply.disabled = false;
        btnText.textContent = "RÉESSAYER";
        showAlert(titre, html, "error");
    }

    // Refus à la sélection : on garde l'ancienne sélection et on vide le champ pour pouvoir rechoisir le même fichier.
    function refuser(input, titre, html) {
        showAlert(titre, html, "error");
        input.value = "";
    }

    function checkReady() {
        if (romFile && patchFile) {
            btnApply.disabled = false;
            btnText.textContent = "APPLIQUER LE PATCH & TÉLÉCHARGER";
        } else {
            btnApply.disabled = true;
            if (!romFile && !patchFile) {
                btnText.textContent = "SÉLECTIONNEZ UNE ROM ET UN PATCH";
            } else if (!romFile) {
                btnText.textContent = "GLISSEZ LA ROM OU L'ISO ORIGINALE";
            } else {
                btnText.textContent = "GLISSEZ LE FICHIER DE PATCH (.xdelta, .ips, .bps, .ups, .ppf, .aps)";
            }
        }
    }

    async function detectRomInfo(file) {
        try {
            const slice = await file.slice(0, 1024 * 1024).arrayBuffer();
            const bytes = new Uint8Array(slice);
            let ascii = "";
            for (let i = 0; i < bytes.length; i++) {
                const b = bytes[i];
                ascii += (b >= 32 && b <= 126) ? String.fromCharCode(b) : " ";
            }

            const idMatch = ascii.match(/(?:ULES|ULUS|ULJM|NPUH|NPJH)[-_]?\d{5}/i);
            const gameId = idMatch ? idMatch[0].toUpperCase().replace("_", "-") : null;

            const fname = file.name.toUpperCase();
            let region = null;
            if (gameId) {
                if (gameId.startsWith("ULES")) region = "Europe (EUR)";
                else if (gameId.startsWith("ULUS") || gameId.startsWith("NPUH")) region = "Amérique (USA)";
                else if (gameId.startsWith("ULJM") || gameId.startsWith("NPJH")) region = "Japon (JAP)";
            } else {
                if (fname.includes("EUROPE") || fname.includes("(EUR)") || fname.includes("ULES")) region = "Europe (EUR)";
                else if (fname.includes("USA") || fname.includes("(US)") || fname.includes("ULUS")) region = "Amérique (USA)";
                else if (fname.includes("JAPAN") || fname.includes("(JAP)") || fname.includes("(J)") || fname.includes("ULJM")) region = "Japon (JAP)";
            }

            return { gameId, region };
        } catch (e) {
            console.warn("Scan en-tête ROM ignoré:", e);
            return { gameId: null, region: null };
        }
    }

    // Les messages propres à Persona 2 ne s'affichent que si le patch ou le jeu y fait penser.
    function isP2Context() {
        const names = ((patchFile && patchFile.name) || "") + " " + ((romFile && romFile.name) || "");
        return /p2|persona ?2|innocent/i.test(names);
    }

    let romSeq = 0;

    async function handleRomFile(file) {
        if (!file) return;
        const seq = ++romSeq;
        const nom = `<strong>${escapeHtml(file.name)}</strong>`;
        if (file.size === 0) {
            refuser(inputRom, "Fichier vide", `Le fichier ${nom} est vide (0 octet). Téléchargez-le à nouveau, puis choisissez-le ici.`);
            return;
        }
        let head;
        try {
            head = await lireTete(file, 16);
        } catch (e) {
            console.error(e);
            if (seq !== romSeq) return;
            refuser(inputRom, "Fichier illisible", TXT_ILLISIBLE);
            return;
        }
        if (seq !== romSeq) return;
        if (PatcherEngine.detectFormat(head, file.name)) {
            refuser(inputRom, "Ce n'est pas un jeu", `Le fichier ${nom} est un patch, pas un jeu. Mettez-le dans la case « 2. Le patch », et votre jeu ici.`);
            return;
        }
        const genre = PatcherEngine.sniff(head, file.name);
        if (genre === "archive") {
            refuser(inputRom, "Archive à extraire", `Le fichier ${nom} est une archive. Extrayez-la, puis choisissez ici le jeu qu'elle contient.`);
            return;
        }
        if (genre === "cso") {
            refuser(inputRom, "ISO compressée", `Le fichier ${nom} est une ISO compressée (.cso). Convertissez-la en .iso, puis choisissez l'ISO ici.`);
            return;
        }

        const meta = await detectRomInfo(file);
        if (seq !== romSeq) return;
        romFile = file;
        zoneRom.classList.add("has-file");
        labelRom.textContent = "Fichier ROM sélectionné";
        hideAlert();

        let infoText = `${file.name} (${formatSize(file.size)})`;
        if (meta.gameId) {
            infoText += `, ID : ${meta.gameId} (${meta.region || "Région inconnue"})`;
        }
        infoRom.textContent = infoText;
        infoRom.style.display = "inline-block";

        if (isP2Context() && meta.region && (meta.region.includes("Japon") || meta.region.includes("Amérique") || (meta.gameId && (meta.gameId.startsWith("ULJM") || meta.gameId.startsWith("ULUS"))))) {
            showAlert("Ce n'est pas la bonne version du jeu",
                `Votre jeu est la version ${escapeHtml(meta.region)}${meta.gameId ? " (" + escapeHtml(meta.gameId) + ")" : ""}. ` +
                `Le patch français de Persona 2: Innocent Sin ne marche que sur la version Europe (ULES-01557). Choisissez l'ISO européenne.`,
                "error");
        }

        checkReady();
    }

    async function handlePatchFile(file) {
        if (!file) return;
        const nom = `<strong>${escapeHtml(file.name)}</strong>`;
        if (file.size === 0) {
            refuser(inputPatch, "Fichier vide", `Le fichier ${nom} est vide (0 octet). Téléchargez-le à nouveau, puis choisissez-le ici.`);
            return;
        }
        let head;
        try {
            head = await lireTete(file, 16);
        } catch (e) {
            head = new Uint8Array(0);
        }
        let format = PatcherEngine.detectFormat(head, "");
        if (!format) {
            const genre = PatcherEngine.sniff(head, file.name);
            if (genre === "archive") {
                refuser(inputPatch, "Archive à extraire", `Le fichier ${nom} est une archive. Extrayez-la, puis choisissez ici le fichier de patch qu'elle contient.`);
                return;
            }
            if (genre === "cso" || genre === "jeu") {
                refuser(inputPatch, "Ce n'est pas un patch", `Le fichier ${nom} ressemble à un jeu, pas à un patch. Mettez-le dans la case « 1. Votre jeu », et le fichier de patch ici.`);
                return;
            }
            format = PatcherEngine.detectFormat(head, file.name);
        }
        if (!format) {
            refuser(inputPatch, "Format de patch non reconnu",
                `Le fichier ${nom} n'est pas un patch géré. Formats acceptés : <code>.xdelta</code>, <code>.ips</code>, <code>.bps</code>, <code>.ups</code>, <code>.ppf</code>, <code>.aps</code>.\nSi vous avez téléchargé une archive (.zip, .7z, .rar), extrayez-la d'abord.`);
            return;
        }
        patchMode = format;
        patchFile = file;
        zonePatch.classList.add("has-file");
        labelPatch.textContent = `Patch ${FORMAT_NAMES[patchMode]} prêt`;
        infoPatch.textContent = `${file.name} (${formatSize(file.size)})`;
        infoPatch.style.display = "inline-block";
        hideAlert();
        checkReady();
    }

    function escapeHtml(str) {
        return (str || "").replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
    }

    // Drag & Drop ROM
    zoneRom.addEventListener("click", () => inputRom.click());
    inputRom.addEventListener("change", (e) => {
        if (e.target.files && e.target.files[0]) handleRomFile(e.target.files[0]);
    });
    zoneRom.addEventListener("dragover", (e) => { e.preventDefault(); zoneRom.classList.add("dragover"); });
    zoneRom.addEventListener("dragleave", () => zoneRom.classList.remove("dragover"));
    zoneRom.addEventListener("drop", (e) => {
        e.preventDefault();
        zoneRom.classList.remove("dragover");
        if (e.dataTransfer.files && e.dataTransfer.files[0]) handleRomFile(e.dataTransfer.files[0]);
    });

    // Drag & Drop Patch
    zonePatch.addEventListener("click", () => inputPatch.click());
    inputPatch.addEventListener("change", (e) => {
        if (e.target.files && e.target.files[0]) handlePatchFile(e.target.files[0]);
    });
    zonePatch.addEventListener("dragover", (e) => { e.preventDefault(); zonePatch.classList.add("dragover"); });
    zonePatch.addEventListener("dragleave", () => zonePatch.classList.remove("dragover"));
    zonePatch.addEventListener("drop", (e) => {
        e.preventDefault();
        zonePatch.classList.remove("dragover");
        if (e.dataTransfer.files && e.dataTransfer.files[0]) handlePatchFile(e.dataTransfer.files[0]);
    });

    // Exécution du patchage
    btnApply.addEventListener("click", async () => {
        if (!romFile || !patchFile) return;

        btnApply.disabled = true;
        btnSpinner.style.display = "inline-block";
        btnText.textContent = "Application en cours...";
        hideAlert();

        const lastDot = romFile.name.lastIndexOf(".");
        const baseName = lastDot !== -1 ? romFile.name.substring(0, lastDot) : romFile.name;
        const ext = lastDot !== -1 ? romFile.name.substring(lastDot) : "";
        const patchedName = `${baseName} (patché)${ext}`;

        const advice = PatcherEngine.memoryAdvice(romFile.size, navigator);
        if (advice) {
            showAlert("Fichier volumineux", escapeHtml(advice.message), "error");
            if (advice.mobile && !window.confirm(advice.message + "\n\nContinuer quand même ?")) {
                btnSpinner.style.display = "none";
                btnApply.disabled = false;
                btnText.textContent = "APPLIQUER LE PATCH & TÉLÉCHARGER";
                return;
            }
        }

        if (patchMode !== "xdelta") {
            const label = FORMAT_NAMES[patchMode];
            try {
                updateProgress(20, "Lecture du jeu en mémoire...");
                const romData = new Uint8Array(await romFile.arrayBuffer());

                updateProgress(50, `Lecture du patch ${label}...`);
                const patchData = new Uint8Array(await patchFile.arrayBuffer());

                updateProgress(75, "Application des modifications binaires...");
                await new Promise(r => setTimeout(r, 40));

                const warnings = [];
                const patchedData = PatcherEngine.applyPatch(patchMode, romData, patchData, { warnings });
                const verif = PatcherEngine.sourceCheck(patchMode, patchData);

                updateProgress(95, "Préparation du fichier patché...");
                const blob = new Blob([patchedData], { type: "application/octet-stream" });
                const url = URL.createObjectURL(blob);

                const a = document.createElement("a");
                a.href = url;
                a.download = patchedName;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);

                setTimeout(() => URL.revokeObjectURL(url), 10000);

                updateProgress(100, "Opération terminée");
                if (warnings.length) {
                    showSuccessAlert(patchedName, blob.size, null,
                        { titre: "Patch appliqué, mais le jeu semble différent", type: "info", notes: warnings });
                } else if (verif === "aucun") {
                    showSuccessAlert(patchedName, blob.size, null,
                        { notes: [`Le format ${label} ne permet pas de vérifier que c'est le bon jeu. Si le jeu ne démarre pas, repartez d'une copie propre de la bonne version.`] });
                } else {
                    showSuccessAlert(patchedName, blob.size);
                }

            } catch (err) {
                console.error(err);
                updateProgress(null);
                if (err instanceof PatcherEngine.PatchError) {
                    showAlert(`Patch ${label} impossible`, escapeHtml(err.message), "error");
                } else if (err instanceof RangeError || /memory|allocation|out of bounds/i.test(err && err.message || "")) {
                    showAlert("Mémoire saturée", TXT_MEMOIRE, "error");
                } else if (err && (err.name === "NotReadableError" || err.name === "NotFoundError")) {
                    showAlert("Fichier illisible", TXT_ILLISIBLE, "error");
                } else {
                    showAlert(`Patch ${label} impossible`, "Une erreur inattendue a empêché d'appliquer le patch. Rechargez la page, puis réessayez.", "error");
                }
            } finally {
                btnSpinner.style.display = "none";
                btnApply.disabled = false;
                btnText.textContent = "APPLIQUER LE PATCH & TÉLÉCHARGER";
            }

        } else {
            updateProgress(5, "Initialisation du moteur xdelta3...");

            const msgPas = escapeHtml(PatcherEngine.pasUnPatch("xdelta").message);
            const msgCorrompu = escapeHtml(PatcherEngine.badPatch("xdelta").message);
            const retirerTemp = () => {
                try {
                    navigator.storage.getDirectory().then(r => r.removeEntry("p2_patched_temp.bin")).catch(() => {});
                } catch (_) {}
            };

            try {
                const tete = await lireTete(patchFile, 5);
                if (!PatcherEngine.isVcdiff(tete)) {
                    finErreur("Patch xdelta impossible", msgPas);
                    return;
                }
                const scan = await PatcherEngine.vcdiffScan(
                    (o, l) => patchFile.slice(o, o + l).arrayBuffer().then(b => new Uint8Array(b)), patchFile.size);
                if (!scan.ok) {
                    finErreur("Patch xdelta impossible", msgCorrompu);
                    return;
                }
            } catch (err) {
                console.error("Lecture du patch xdelta:", err);
                finErreur("Fichier illisible", TXT_ILLISIBLE);
                return;
            }

            try {
                if (worker) {
                    worker.terminate();
                    worker = null;
                }
                worker = new Worker("./xdelta3.worker.js?v=10.7", { type: "module" });
            } catch (err) {
                console.error("Worker error:", err);
                finErreur("Le moteur xdelta n'a pas démarré", TXT_MOTEUR);
                return;
            }

            const outputChunks = [];
            let totalBytes = 0;
            const startTime = Date.now();

            worker.onmessage = (e) => {
                if (!e.data) return;
                const data = e.data;

                if (!data.final) {
                    if (data.bytes) {
                        outputChunks.push(data.bytes);
                        totalBytes += data.bytes.byteLength || data.bytes.length;
                    } else if (data.totalWritten !== undefined) {
                        totalBytes = data.totalWritten;
                    }

                    const elapsed = Math.max(0.1, (Date.now() - startTime) / 1000);
                    const rate = (totalBytes / elapsed / 1048576).toFixed(1);
                    const pct = Math.min(95, 5 + (totalBytes / romFile.size) * 90);
                    updateProgress(pct, `Fusion xdelta3 en cours (${rate} Mo/s)...`);
                    return;
                }

                if (data.error) {
                    const brut = String(data.errorMessage || "");
                    const code = data.errorCode;
                    console.error("Erreur xdelta3:", code, brut);
                    let titre = "Patch xdelta impossible";
                    let html;
                    if (/source file too short|checksum mismatch/i.test(brut)) {
                        html = "Ce jeu ne correspond pas à ce patch : le patch attend une autre version, ou votre copie a été modifiée. " +
                            "Repartez d'une copie propre de la bonne version. Si c'est déjà le cas, téléchargez le patch à nouveau.";
                        if (isP2Context()) html += "\nLe patch français de Persona 2: Innocent Sin attend l'ISO européenne ULES-01557.";
                        if (code) html += "\n(code xdelta " + escapeHtml(String(code)) + ")";
                    } else if (/quota|space|storage/i.test(brut)) {
                        titre = "Espace disque insuffisant";
                        html = TXT_ESPACE;
                    } else if (/memory|allocation|out of bounds|RangeError/i.test(brut)) {
                        titre = "Mémoire saturée";
                        html = TXT_MEMOIRE;
                    } else if (code) {
                        html = msgCorrompu;
                    } else {
                        titre = "Le moteur xdelta n'a pas démarré";
                        html = TXT_MOTEUR;
                    }
                    finErreur(titre, html);
                    retirerTemp();
                    return;
                }

                // Succès via OPFS (streaming direct sur disque, optimisé mobile et fichiers > 1 Go)
                if (data.opfs) {
                    if (data.totalSize === 0) {
                        finErreur("Patch xdelta impossible", msgCorrompu);
                        retirerTemp();
                        return;
                    }
                    updateProgress(98, "Finalisation du fichier patché...");
                    if (worker) {
                        worker.terminate();
                        worker = null;
                    }

                    setTimeout(async () => {
                        try {
                            const root = await navigator.storage.getDirectory();
                            const fileHandle = await root.getFileHandle(data.opfsFileName);
                            const file = await fileHandle.getFile();
                            const url = URL.createObjectURL(file);

                            const a = document.createElement("a");
                            a.href = url;
                            a.download = patchedName;
                            document.body.appendChild(a);
                            a.click();
                            document.body.removeChild(a);

                            setTimeout(async () => {
                                URL.revokeObjectURL(url);
                                try {
                                    const r = await navigator.storage.getDirectory();
                                    await r.removeEntry(data.opfsFileName);
                                } catch (_) {}
                            }, 30000);

                            updateProgress(100, "Opération terminée");
                            showSuccessAlert(patchedName, file.size, url);

                        } catch (opfsReadErr) {
                            console.error("Erreur lecture OPFS:", opfsReadErr);
                            finErreur("Jeu patché introuvable",
                                "Le jeu patché n'a pas pu être récupéré. Vérifiez l'espace libre sur votre appareil, puis réessayez.");
                        } finally {
                            btnSpinner.style.display = "none";
                            btnApply.disabled = false;
                            btnText.textContent = "APPLIQUER LE PATCH & TÉLÉCHARGER";
                        }
                    }, 40);
                    return;
                }

                // Fallback mémoire vive classique avec libération anticipée du Web Worker
                if (totalBytes === 0) {
                    finErreur("Patch xdelta impossible", msgCorrompu);
                    return;
                }
                updateProgress(98, "Assemblage final du fichier...");
                if (worker) {
                    worker.terminate();
                    worker = null;
                }

                setTimeout(() => {
                    try {
                        const blob = new Blob(outputChunks, { type: "application/octet-stream" });
                        outputChunks.length = 0;
                        const url = URL.createObjectURL(blob);

                        const a = document.createElement("a");
                        a.href = url;
                        a.download = patchedName;
                        document.body.appendChild(a);
                        a.click();
                        document.body.removeChild(a);

                        setTimeout(() => URL.revokeObjectURL(url), 20000);

                        updateProgress(100, "Opération terminée");
                        showSuccessAlert(patchedName, blob.size, url);

                    } catch (blobErr) {
                        console.error(blobErr);
                        finErreur("Mémoire saturée",
                            "Votre navigateur n'a pas pu assembler le fichier final en mémoire (limite de RAM atteinte sur cet appareil).\nPour les images ISO volumineuses sur mobile, appliquez le patch depuis un ordinateur ou fermez les autres applications.");
                    } finally {
                        btnSpinner.style.display = "none";
                        btnApply.disabled = false;
                        btnText.textContent = "APPLIQUER LE PATCH & TÉLÉCHARGER";
                    }
                }, 50);
            };

            worker.onerror = (err) => {
                console.error("Worker fatal error:", err);
                finErreur("Le moteur xdelta n'a pas démarré", TXT_MOTEUR);
            };

            worker.postMessage({
                command: "start",
                sourceFile: romFile,
                patchFile: patchFile,
                disableChecksum: false
            });
        }
    });
});
