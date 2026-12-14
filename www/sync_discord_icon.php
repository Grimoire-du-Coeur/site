<?php
/**
 * Synchronisation automatique de la photo de profil Discord
 * Le Grimoire du Cœur (https://personalegrimoireducoeur.fr)
 *
 * Ce script interroge l'API officielle publique de Discord pour récupérer
 * la dernière photo de profil du serveur Discord et mettre à jour images/grimoire-du-coeur-icone-discord.webp
 *
 * Accès :
 * - Ligne de commande (tâche planifiée OVH) : autorisé sans jeton.
 * - HTTP : refusé (403) sauf en-tête « X-Sync-Token » égal au jeton secret, lu dans la
 *   variable d'environnement SYNC_DISCORD_TOKEN ou dans le fichier
 *   .sync_discord_icon.token.php (hors dépôt, voir README.md). Sans jeton configuré, tout
 *   appel HTTP est refusé.
 */

// --- Garde d'accès : rien n'est fait tant qu'elle n'est pas passée -------------
function sdiJetonConfigure() {
    $sources = array();
    $env = getenv('SYNC_DISCORD_TOKEN');
    if (is_string($env)) { $sources[] = $env; }
    $fichiers = array(
        dirname(__DIR__) . '/.sync_discord_icon.token.php', // au-dessus de la racine web (préféré)
        __DIR__ . '/.sync_discord_icon.token.php',          // dans la racine web (exclu du dépôt et du déploiement)
    );
    foreach ($fichiers as $f) {
        if (@is_file($f) && @is_readable($f)) {
            ob_start();
            $v = null;
            try { $v = include $f; } catch (Exception $e) { $v = null; } catch (Throwable $e) { $v = null; }
            ob_end_clean();
            if (is_string($v)) { $sources[] = $v; }
        }
    }
    foreach ($sources as $s) {
        $s = trim($s);
        if (strlen($s) >= 32) { return $s; }
    }
    return null; // pas de jeton valable : tout appel HTTP sera refusé
}

if (PHP_SAPI !== 'cli') {
    $sdiAttendu = sdiJetonConfigure();
    $sdiFourni = (isset($_SERVER['HTTP_X_SYNC_TOKEN']) && is_string($_SERVER['HTTP_X_SYNC_TOKEN']))
        ? trim($_SERVER['HTTP_X_SYNC_TOKEN']) : '';
    if ($sdiAttendu === null || $sdiFourni === '' || !hash_equals($sdiAttendu, $sdiFourni)) {
        http_response_code(403);
        header('Content-Type: application/json; charset=utf-8');
        header('Cache-Control: no-store');
        header('X-Robots-Tag: noindex');
        echo json_encode(array('success' => false, 'message' => 'Accès refusé.'), JSON_UNESCAPED_UNICODE);
        exit;
    }
}

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Robots-Tag: noindex');

// Configuration
$inviteCode = 'personafr';
$apiUrl = "https://discord.com/api/v10/invites/{$inviteCode}?with_counts=true";
$localImagePath = __DIR__ . '/images/grimoire-du-coeur-icone-discord.webp';
$hashLogPath = __DIR__ . '/images/.discord_icon_hash';

// Fonction helper HTTP compatible cURL et stream context
function fetchHttp($url) {
    if (function_exists('curl_init')) {
        $ch = curl_init();
        curl_setopt($ch, CURLOPT_URL, $url);
        curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
        curl_setopt($ch, CURLOPT_FOLLOWLOCATION, true);
        curl_setopt($ch, CURLOPT_TIMEOUT, 12);
        curl_setopt($ch, CURLOPT_USERAGENT, 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36');
        $data = curl_exec($ch);
        $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);
        if ($httpCode === 200 && $data !== false) {
            return $data;
        }
    }
    
    // Repli file_get_contents
    $ctx = stream_context_create([
        'http' => [
            'timeout' => 12,
            'user_agent' => 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36'
        ]
    ]);
    return @file_get_contents($url, false, $ctx);
}

// 1. Récupération des données du serveur Discord
$jsonContent = fetchHttp($apiUrl);
if (!$jsonContent) {
    http_response_code(502);
    echo json_encode([
        'success' => false,
        'message' => "Impossible de joindre l'API Discord v10."
    ], JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE);
    exit;
}

$payload = json_decode($jsonContent, true);
if (!$payload || !isset($payload['guild']['id']) || !isset($payload['guild']['icon'])) {
    http_response_code(500);
    echo json_encode([
        'success' => false,
        'message' => "Réponse invalide de Discord ou icône non trouvée."
    ], JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE);
    exit;
}

$guildId = $payload['guild']['id'];
$guildName = $payload['guild']['name'] ?? 'Persona: Le Grimoire Du Cœur';
$iconHash = $payload['guild']['icon'];
$membersCount = $payload['approximate_member_count'] ?? 0;
$presenceCount = $payload['approximate_presence_count'] ?? 0;

$lastKnownHash = file_exists($hashLogPath) ? trim((string)@file_get_contents($hashLogPath)) : '';

// 2. Vérifier si l'icône a changé
$iconCdnUrl = "https://cdn.discordapp.com/icons/{$guildId}/{$iconHash}.webp?size=128";

if ($lastKnownHash === $iconHash && file_exists($localImagePath)) {
    echo json_encode([
        'success' => true,
        'updated' => false,
        'message' => "L'icône locale est déjà à jour (hash inchangé).",
        'guild' => $guildName,
        'icon_hash' => $iconHash,
        'members' => $membersCount,
        'presence' => $presenceCount,
        'timestamp' => date('Y-m-d H:i:s')
    ], JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE);
    exit;
}

// 3. Télécharger la nouvelle icône
$imgBytes = fetchHttp($iconCdnUrl);
if (!$imgBytes || strlen($imgBytes) < 100) {
    http_response_code(502);
    echo json_encode([
        'success' => false,
        'message' => "Échec du téléchargement de l'image WebP depuis le CDN Discord."
    ], JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE);
    exit;
}

// 4. Écrire le fichier local images/grimoire-du-coeur-icone-discord.webp
$saved = @file_put_contents($localImagePath, $imgBytes);
if ($saved === false) {
    http_response_code(500);
    echo json_encode([
        'success' => false,
        'message' => "Impossible d'écrire dans images/grimoire-du-coeur-icone-discord.webp. Vérifiez les permissions CHMOD (755/644)."
    ], JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE);
    exit;
}

// Sauvegarder le hash actuel
@file_put_contents($hashLogPath, $iconHash);

echo json_encode([
    'success' => true,
    'updated' => true,
    'message' => "L'icône du serveur Discord a été synchronisée avec succès !",
    'guild' => $guildName,
    'icon_hash' => $iconHash,
    'bytes_written' => $saved,
    'members' => $membersCount,
    'presence' => $presenceCount,
    'timestamp' => date('Y-m-d H:i:s')
], JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE);
