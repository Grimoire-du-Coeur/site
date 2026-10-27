/**
 * Web Patcher Universel - Le Grimoire du Cœur
 * Moteur binaire hybride .xdelta (WebAssembly xdelta3) et .ips (moteur natif)
 * Données techniques extraites des LisezMoi.txt originaux de Terminus Traduction
 */

document.addEventListener("DOMContentLoaded", () => {
    let romFile = null;
    let patchFile = null;
    let patchMode = null; // 'xdelta' | 'ips'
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

    function showSuccessAlert(fileName, size, downloadUrl) {
        const isP2 = fileName.toLowerCase().includes("p2") || 
                     (romFile && romFile.name.toLowerCase().includes("p2")) || 
                     (patchFile && patchFile.name.toLowerCase().includes("p2"));
        let msg = `Votre fichier <strong>${escapeHtml(fileName)}</strong> (${formatSize(size)}) a été généré et le téléchargement a été initié.`;
        if (downloadUrl) {
            msg += `<br><div style="margin-top: 0.75rem;"><a href="${downloadUrl}" download="${escapeHtml(fileName)}" class="btn btn-crimson" style="display: inline-flex; align-items: center; gap: 0.4rem; padding: 0.55rem 1.1rem; border-radius: 9999px; text-decoration: none; font-size: 0.85rem; font-weight: 700; color: #fff; background: #e60012;"><span>⬇️ Télécharger à nouveau</span></a></div>`;
        }
        if (isP2) {
            msg += `<br><div style="background: rgba(255, 184, 0, 0.08); border: 1px solid rgba(255, 184, 0, 0.28); border-radius: 8px; padding: 0.85rem 1rem; margin-top: 0.5rem; text-align: left;">` +
                   `<strong style="color: #fbbf24; font-size: 0.95rem;">🎮 Rappel PPSSPP (iOS / Android / PC) :</strong><br>` +
                   `<span style="color: #cbd5e1; font-size: 0.86rem; line-height: 1.5; display: inline-block; margin-top: 0.25rem;">Pour afficher les lettres accentuées françaises (é, è, à, ç...), installez le <strong>Pack de Textures HD</strong> dans <code>PSP/TEXTURES/ULES01557/</code> et activez l'option <strong>« Remplacer les textures »</strong> dans PPSSPP (<em>Paramètres &gt; Outils &gt; Outils de développement</em>). Sinon, des caractères japonais s'afficheront à la place des accents.</span>` +
                   `</div>`;
        }
        showAlert("Patch appliqué avec succès", msg, "success");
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
                btnText.textContent = "GLISSEZ LE FICHIER DE PATCH (.xdelta / .ips)";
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

    async function handleRomFile(file) {
        if (!file) return;
        romFile = file;
        zoneRom.classList.add("has-file");
        labelRom.textContent = "Fichier ROM sélectionné";
        hideAlert();

        const meta = await detectRomInfo(file);
        let infoText = `${file.name} (${formatSize(file.size)})`;
        if (meta.gameId) {
            infoText += ` • ID : ${meta.gameId} (${meta.region || "Région inconnue"})`;
        }
        infoRom.textContent = infoText;
        infoRom.style.display = "inline-block";

        if (meta.region && (meta.region.includes("Japon") || meta.region.includes("Amérique") || (meta.gameId && (meta.gameId.startsWith("ULJM") || meta.gameId.startsWith("ULUS"))))) {
            showAlert("Attention : Édition de ROM potentiellement incompatible",
                `Vous avez sélectionné une ROM <strong>${meta.region || meta.gameId}</strong> (identifiant : <code>${meta.gameId || "Inconnu"}</code>).\n` +
                `Le patch français de Persona 2 Innocent Sin requiert impérativement la version <strong>Europe (ULES-01557)</strong>.\n` +
                `Si vous tentez d'appliquer le patch sur cette ROM, l'opération échouera avec le code d'erreur <code>-17712</code>.`,
                "error");
        }

        checkReady();
    }

    function handlePatchFile(file) {
        if (!file) return;
        const ext = file.name.split(".").pop().toLowerCase();
        if (ext === "xdelta") {
            patchMode = "xdelta";
        } else if (ext === "ips") {
            patchMode = "ips";
        } else {
            showAlert("Format de patch invalide", 
                `Le fichier <strong>${escapeHtml(file.name)}</strong> n'est ni un fichier <code>.xdelta</code> ni <code>.ips</code>.\nVeuillez extraire l'archive téléchargée ou choisir un patch valide.`, 
                "error");
            return;
        }

        patchFile = file;
        zonePatch.classList.add("has-file");
        labelPatch.textContent = `Patch ${patchMode.toUpperCase()} prêt`;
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
        if (e.target.files && e.target.files[0]) handlePatchFile(e.target.files[0], false);
    });
    zonePatch.addEventListener("dragover", (e) => { e.preventDefault(); zonePatch.classList.add("dragover"); });
    zonePatch.addEventListener("dragleave", () => zonePatch.classList.remove("dragover"));
    zonePatch.addEventListener("drop", (e) => {
        e.preventDefault();
        zonePatch.classList.remove("dragover");
        if (e.dataTransfer.files && e.dataTransfer.files[0]) handlePatchFile(e.dataTransfer.files[0], false);
    });

    // Moteur IPS natif
    function applyIps(romBuffer, patchBuffer) {
        const patchView = new DataView(patchBuffer);
        const magic = String.fromCharCode(
            patchView.getUint8(0),
            patchView.getUint8(1),
            patchView.getUint8(2),
            patchView.getUint8(3),
            patchView.getUint8(4)
        );
        if (magic !== "PATCH") {
            throw new Error("Format IPS invalide : en-tête PATCH manquant.");
        }

        let patchOffset = 5;
        const patchLength = patchBuffer.byteLength;
        let output = new Uint8Array(romBuffer);

        function ensureCapacity(requiredSize) {
            if (requiredSize > output.length) {
                let newSize = Math.max(requiredSize, output.length * 2);
                const newOutput = new Uint8Array(newSize);
                newOutput.set(output);
                output = newOutput;
            }
        }

        while (patchOffset < patchLength) {
            if (patchOffset + 3 <= patchLength) {
                const b0 = patchView.getUint8(patchOffset);
                const b1 = patchView.getUint8(patchOffset + 1);
                const b2 = patchView.getUint8(patchOffset + 2);
                if (b0 === 0x45 && b1 === 0x4F && b2 === 0x46) { // 'EOF'
                    patchOffset += 3;
                    if (patchOffset + 3 <= patchLength) {
                        const truncateSize = (patchView.getUint8(patchOffset) << 16) |
                                             (patchView.getUint8(patchOffset + 1) << 8) |
                                             patchView.getUint8(patchOffset + 2);
                        patchOffset += 3;
                        output = output.slice(0, truncateSize);
                    }
                    break;
                }
            }

            if (patchOffset + 5 > patchLength) {
                throw new Error("Patch IPS incomplet ou corrompu.");
            }

            const targetOffset = (patchView.getUint8(patchOffset) << 16) |
                                 (patchView.getUint8(patchOffset + 1) << 8) |
                                 patchView.getUint8(patchOffset + 2);
            const recordLength = (patchView.getUint8(patchOffset + 3) << 8) |
                                 patchView.getUint8(patchOffset + 4);
            patchOffset += 5;

            if (recordLength === 0) {
                if (patchOffset + 3 > patchLength) throw new Error("Enregistrement RLE IPS incomplet.");
                const rleLength = (patchView.getUint8(patchOffset) << 8) | patchView.getUint8(patchOffset + 1);
                const fillByte = patchView.getUint8(patchOffset + 2);
                patchOffset += 3;

                ensureCapacity(targetOffset + rleLength);
                output.fill(fillByte, targetOffset, targetOffset + rleLength);
            } else {
                if (patchOffset + recordLength > patchLength) throw new Error("Données de patch IPS incomplètes.");
                ensureCapacity(targetOffset + recordLength);
                const patchData = new Uint8Array(patchBuffer, patchOffset, recordLength);
                output.set(patchData, targetOffset);
                patchOffset += recordLength;
            }
        }

        return output;
    }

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
        const patchedName = `${baseName}_FR${ext}`;

        if (patchMode === "ips") {
            try {
                updateProgress(20, "Lecture de la ROM en mémoire...");
                const romBuffer = await romFile.arrayBuffer();

                updateProgress(50, "Lecture du patch IPS...");
                const patchBuffer = await patchFile.arrayBuffer();

                updateProgress(75, "Application des modifications binaires...");
                await new Promise(r => setTimeout(r, 40));

                const patchedData = applyIps(romBuffer, patchBuffer);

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
                showSuccessAlert(patchedName, blob.size);

            } catch (err) {
                console.error(err);
                updateProgress(null);
                showAlert("Erreur lors de l'application du patch IPS", err.message || "Erreur binaire inconnue.", "error");
            } finally {
                btnSpinner.style.display = "none";
                btnApply.disabled = false;
                btnText.textContent = "APPLIQUER LE PATCH & TÉLÉCHARGER";
            }

        } else if (patchMode === "xdelta") {
            updateProgress(5, "Initialisation du moteur xdelta3...");

            try {
                if (worker) {
                    worker.terminate();
                    worker = null;
                }
                worker = new Worker("./xdelta3.worker.js?v=10.7", { type: "module" });
            } catch (err) {
                console.error("Worker error:", err);
                updateProgress(null);
                btnSpinner.style.display = "none";
                btnApply.disabled = false;
                btnText.textContent = "RÉESSAYER";
                showAlert("Erreur d'accès au Web Worker", 
                    "Le Web Worker a été bloqué par votre navigateur (sécurité du protocole local file://).\nPour tester xdelta3 en local, ouvrez la page via un serveur web (ex: Live Server ou python -m http.server).", 
                    "error");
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
                    if (worker) {
                        worker.terminate();
                        worker = null;
                    }
                    updateProgress(null);
                    btnSpinner.style.display = "none";
                    btnApply.disabled = false;
                    btnText.textContent = "RÉESSAYER";

                    if (data.errorCode === -17712 || data.errorCode === "-17712") {
                        showAlert("Erreur xdelta3 : Incompatibilité de ROM (Code -17712)", 
                            `Le fichier source sélectionné ne correspond pas au patch.\n\n` +
                            `• <strong>Version requise :</strong> Persona 2: Innocent Sin - Édition Europe (identifiant <code>ULES-01557</code>).\n` +
                            `• <strong>Causes fréquentes :</strong> Vous utilisez une version Japonaise (<code>ULJM-05807</code>), Américaine (<code>ULUS-10565</code>), ou une image ISO modifiée.\n` +
                            `• <strong>Solution :</strong> Utilisez une copie ISO originale propre (Redump / No-Intro) de l'édition européenne.`, 
                            "error");
                    } else {
                        showAlert("Erreur de patch xdelta3", 
                            `Le moteur a retourné une erreur (code ${data.errorCode || "?"}).\n` +
                            `Vérifiez que votre image d'origine correspond scrupuleusement au dump attendu (No-Intro / Redump) et qu'elle n'a pas été modifiée ou tronquée.`, 
                            "error");
                    }
                    return;
                }

                // Succès via OPFS (streaming direct sur disque, optimisé mobile et fichiers > 1 Go)
                if (data.opfs) {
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
                            showAlert("Erreur de sauvegarde", "Impossible de récupérer le fichier généré : " + (opfsReadErr.message || opfsReadErr), "error");
                        } finally {
                            btnSpinner.style.display = "none";
                            btnApply.disabled = false;
                            btnText.textContent = "APPLIQUER LE PATCH & TÉLÉCHARGER";
                        }
                    }, 40);
                    return;
                }

                // Fallback mémoire vive classique avec libération anticipée du Web Worker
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
                        showAlert("Mémoire saturée", 
                            "Votre navigateur n'a pas pu assembler le fichier final en mémoire (limite de RAM atteinte sur cet appareil).\nPour les images ISO volumineuses sur mobile, appliquez le patch depuis un ordinateur ou fermez les autres applications.", 
                            "error");
                    } finally {
                        btnSpinner.style.display = "none";
                        btnApply.disabled = false;
                        btnText.textContent = "APPLIQUER LE PATCH & TÉLÉCHARGER";
                    }
                }, 50);
            };

            worker.onerror = (err) => {
                console.error("Worker fatal error:", err);
                updateProgress(null);
                btnSpinner.style.display = "none";
                btnApply.disabled = false;
                btnText.textContent = "RÉESSAYER";
                showAlert("Erreur du moteur xdelta3", err.message || "Erreur interne du Web Worker.", "error");
                if (worker) {
                    worker.terminate();
                    worker = null;
                }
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
