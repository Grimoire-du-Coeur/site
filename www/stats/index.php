<?php
/**
 * Page de chiffres du compteur de clics (réservée à l'administration).
 * Mot de passe par formulaire, sans session ni cookie. Lecture seule.
 */

header('Content-Type: text/html; charset=utf-8');
header('Cache-Control: no-store');
header('Expires: 0');
header('X-Robots-Tag: noindex, nofollow');
header('Referrer-Policy: no-referrer');

function statsEchappe($t) {
    return htmlspecialchars((string) $t, ENT_QUOTES, 'UTF-8');
}

// Empreinte du mot de passe : fichier PHP qui renvoie un hash, au-dessus de la racine web.
function statsEmpreinte() {
    $f = dirname(dirname(__DIR__)) . '/.grimoire_stats.pass.php';
    if (!@is_file($f) || !@is_readable($f)) {
        return null;
    }
    ob_start();
    $v = null;
    try { $v = include $f; } catch (Exception $e) { $v = null; } catch (Throwable $e) { $v = null; }
    ob_end_clean();
    if (!is_string($v)) {
        return null;
    }
    $info = password_get_info($v);
    if (empty($info['algo'])) {
        return null;
    }
    return $v;
}

function statsPage($corps) {
    echo '<!DOCTYPE html>' . "\n";
    echo '<html lang="fr"><head><meta charset="utf-8">' . "\n";
    echo '<meta name="viewport" content="width=device-width, initial-scale=1">' . "\n";
    echo '<meta name="robots" content="noindex, nofollow">' . "\n";
    echo '<title>Chiffres</title>' . "\n";
    echo '<style>'
        . 'body{font-family:system-ui,sans-serif;margin:2rem auto;max-width:60rem;padding:0 1rem;color:#222;background:#fafafa}'
        . 'table{border-collapse:collapse;width:100%}'
        . 'th,td{border:1px solid #bbb;padding:.35rem .6rem;text-align:right}'
        . 'th:first-child,td:first-child{text-align:left}'
        . 'thead th,tfoot td,td.total,th.total{background:#eee;font-weight:bold}'
        . '.note{color:#555;font-size:.9rem}.erreur{color:#a00}'
        . 'input,button{font:inherit;padding:.4rem .6rem;margin:.2rem 0}'
        . '</style></head><body>' . "\n";
    echo '<h1>Chiffres</h1>' . "\n";
    echo $corps;
    echo "\n</body></html>\n";
}

function statsFormulaire($message) {
    $c = '';
    if ($message !== '') {
        $c .= '<p class="erreur">' . statsEchappe($message) . '</p>';
    }
    $c .= '<form method="post" action="">'
        . '<label>Mot de passe <input type="password" name="mdp" autocomplete="current-password" required></label> '
        . '<button type="submit">Voir les chiffres</button>'
        . '</form>';
    return $c;
}

$hash = statsEmpreinte();
if ($hash === null) {
    http_response_code(403);
    statsPage('<p>Page non configurée.</p>'
        . '<p>Créez le fichier .grimoire_stats.pass.php dans le dossier situé au-dessus de la racine du site (voir le README).</p>');
    exit;
}

$methode = isset($_SERVER['REQUEST_METHOD']) ? $_SERVER['REQUEST_METHOD'] : 'GET';
if ($methode !== 'POST') {
    http_response_code(200);
    statsPage(statsFormulaire(''));
    exit;
}

$mdp = (isset($_POST['mdp']) && is_string($_POST['mdp'])) ? $_POST['mdp'] : '';
if ($mdp === '' || !password_verify($mdp, $hash)) {
    sleep(1);
    http_response_code(403);
    statsPage(statsFormulaire('Mot de passe incorrect.'));
    exit;
}

// Lecture seule du compteur.
$fichier = dirname(dirname(__DIR__)) . '/.grimoire_clics.json';
$texte = '';
if (@is_file($fichier)) {
    $h = @fopen($fichier, 'r');
    if ($h === false) {
        statsPage('<p>Fichier de compteur illisible.</p>');
        exit;
    }
    if (!flock($h, LOCK_SH)) {
        fclose($h);
        statsPage('<p>Fichier de compteur illisible.</p>');
        exit;
    }
    $lu = stream_get_contents($h);
    flock($h, LOCK_UN);
    fclose($h);
    if ($lu === false) {
        statsPage('<p>Fichier de compteur illisible.</p>');
        exit;
    }
    $texte = $lu;
}

if (trim($texte) === '') {
    statsPage('<p>Aucun clic enregistré pour l\'instant.</p>');
    exit;
}
$d = json_decode($texte, true);
if (!is_array($d)) {
    statsPage('<p>Fichier de compteur illisible.</p>');
    exit;
}
if (count($d) === 0) {
    statsPage('<p>Aucun clic enregistré pour l\'instant.</p>');
    exit;
}

$moisListe = array();
$cles = array();
foreach ($d as $m => $ligne) {
    $moisListe[] = (string) $m;
    if (is_array($ligne)) {
        foreach ($ligne as $k => $n) {
            $cles[(string) $k] = true;
        }
    }
}
$moisListe = array_values(array_unique($moisListe));
sort($moisListe);
$cles = array_keys($cles);
sort($cles);

$totauxMois = array();
foreach ($moisListe as $m) {
    $totauxMois[$m] = 0;
}
$totalGeneral = 0;

$t = '<table><thead><tr><th>Carte</th>';
foreach ($moisListe as $m) {
    $t .= '<th>' . statsEchappe($m) . '</th>';
}
$t .= '<th class="total">Total</th></tr></thead><tbody>';
foreach ($cles as $k) {
    $t .= '<tr><td>' . statsEchappe($k) . '</td>';
    $totalLigne = 0;
    foreach ($moisListe as $m) {
        $n = 0;
        if (isset($d[$m]) && is_array($d[$m]) && isset($d[$m][$k])) {
            $n = (int) $d[$m][$k];
        }
        $totalLigne += $n;
        $totauxMois[$m] += $n;
        $t .= '<td>' . statsEchappe($n) . '</td>';
    }
    $totalGeneral += $totalLigne;
    $t .= '<td class="total">' . statsEchappe($totalLigne) . '</td></tr>';
}
$t .= '</tbody><tfoot><tr><td>Total</td>';
foreach ($moisListe as $m) {
    $t .= '<td>' . statsEchappe($totauxMois[$m]) . '</td>';
}
$t .= '<td>' . statsEchappe($totalGeneral) . '</td></tr></tfoot></table>';
$t .= '<p class="note">Chiffres indicatifs : un clic compté n\'identifie personne ; des robots peuvent en ajouter.</p>';

http_response_code(200);
statsPage($t);
