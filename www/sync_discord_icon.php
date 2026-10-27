<?php
/**
 * Synchronisation automatique de la photo de profil Discord
 * Le Grimoire du Cœur (https://personalegrimoireducoeur.fr)
 *
 * Ce script interroge l'API officielle publique de Discord pour récupérer
 * la dernière photo de profil du serveur Discord et mettre à jour images/discord_icon.webp
 *
 * Utilisation :
 * 1. Manuelle : Ouvrir https://personalegrimoireducoeur.fr/sync_discord_icon.php dans un navigateur.
 * 2. Tâche Cron OVH : Planifier l'exécution de ce script (ex: 1 fois par jour ou toutes les 6h).
 */

header('Content-Type: application/json; charset=utf-8');

// Configuration
$inviteCode = 'personafr';
$apiUrl = "https://discord.com/api/v10/invites/{$inviteCode}?with_counts=true";
$localImagePath = __DIR__ . '/images/discord_icon.webp';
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

// 4. Écrire le fichier local images/discord_icon.webp
$saved = @file_put_contents($localImagePath, $imgBytes);
if ($saved === false) {
    http_response_code(500);
    echo json_encode([
        'success' => false,
        'message' => "Impossible d'écrire dans images/discord_icon.webp. Vérifiez les permissions CHMOD (755/644)."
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
