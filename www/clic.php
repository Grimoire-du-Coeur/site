<?php
/**
 * Compteur de clics anonyme (Le Grimoire du Cœur).
 *
 * Accepte uniquement un POST dont le corps est une clé de la liste fermée ci-dessous
 * (projet:type). Ajoute 1 au compteur du mois courant dans un fichier JSON situé
 * au-dessus de la racine web. Ne stocke rien d'autre : clé, mois, total. Répond 204.
 */

header('Cache-Control: no-store');
header('Expires: 0');
header('X-Robots-Tag: noindex');

if (!isset($_SERVER['REQUEST_METHOD']) || $_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(400);
    exit;
}

// Requêtes venant d'un autre site : refusées quand le navigateur les signale.
if (isset($_SERVER['HTTP_SEC_FETCH_SITE'])) {
    if ($_SERVER['HTTP_SEC_FETCH_SITE'] !== 'same-origin') {
        http_response_code(403);
        exit;
    }
} elseif (isset($_SERVER['HTTP_ORIGIN'])) {
    $origine = parse_url((string) $_SERVER['HTTP_ORIGIN']);
    $hoteServeur = isset($_SERVER['HTTP_HOST']) ? (string) $_SERVER['HTTP_HOST'] : '';
    $hoteOrigine = '';
    if (is_array($origine) && isset($origine['host']) && $origine['host'] !== '') {
        $hoteOrigine = $origine['host'];
        if (isset($origine['port'])) {
            $hoteOrigine .= ':' . $origine['port'];
        }
    }
    if ($hoteOrigine === '' || $hoteServeur === '' || strcasecmp($hoteOrigine, $hoteServeur) !== 0) {
        http_response_code(403);
        exit;
    }
}

// Corps brut (une balise d'envoi arrive en text/plain, donc pas de variable POST).
$cle = trim((string) file_get_contents('php://input', false, null, 0, 64));

$LISTE = array(
    'pq2:jaquette', 'pq2:titre', 'pq2:bouton', 'pq2:fiche',
    'smt2:jaquette', 'smt2:titre', 'smt2:bouton', 'smt2:fiche',
    'synchronicity:jaquette', 'synchronicity:titre', 'synchronicity:bouton', 'synchronicity:fiche',
    'jack-bros:jaquette', 'jack-bros:titre', 'jack-bros:bouton', 'jack-bros:fiche',
);
if (!in_array($cle, $LISTE, true)) {
    http_response_code(400);
    exit;
}

$mois = (new DateTime('now', new DateTimeZone('Europe/Paris')))->format('Y-m');

$f = dirname(__DIR__) . '/.grimoire_clics.json';
$h = @fopen($f, 'c+');
if ($h === false) {
    http_response_code(204);
    exit;
}
if (!flock($h, LOCK_EX)) {
    fclose($h);
    http_response_code(204);
    exit;
}
$s = stream_get_contents($h);
if ($s === false || trim($s) === '') {
    $d = array();
} else {
    $d = json_decode($s, true);
    if (!is_array($d)) {
        // Contenu illisible : on ne l'écrase pas.
        flock($h, LOCK_UN);
        fclose($h);
        http_response_code(204);
        exit;
    }
}
if (!isset($d[$mois]) || !is_array($d[$mois])) {
    $d[$mois] = array();
}
$d[$mois][$cle] = (int) (isset($d[$mois][$cle]) ? $d[$mois][$cle] : 0) + 1;
rewind($h);
ftruncate($h, 0);
fwrite($h, json_encode($d));
fflush($h);
flock($h, LOCK_UN);
fclose($h);

http_response_code(204);
