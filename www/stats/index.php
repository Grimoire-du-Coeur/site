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
        . ':root{color-scheme:dark;--black:#000;--ink:#0c0c0d;--white:#fff;--text:#e8e5de;--dim:#a3a09a;--faint:#6f6c67;--rule:#26252a;--heart:#e2243f;--heart-hover:#c41730;--s-wip:#ff4d64;--display:"Zen Old Mincho",Georgia,serif;--ui:"Zen Kaku Gothic New","Segoe UI",system-ui,sans-serif}'
        . '@font-face{font-family:"Zen Kaku Gothic New";font-style:normal;font-weight:400;font-display:swap;src:url("../fonts/zen-kaku-gothic-new-400-latin.woff2?v=303a7463") format("woff2")}'
        . '@font-face{font-family:"Zen Kaku Gothic New";font-style:normal;font-weight:700;font-display:swap;src:url("../fonts/zen-kaku-gothic-new-700-latin.woff2?v=3b4ec72f") format("woff2")}'
        . '@font-face{font-family:"Zen Old Mincho";font-style:normal;font-weight:900;font-display:swap;src:url("../fonts/zen-old-mincho-900-latin.woff2?v=8215bcd8") format("woff2")}'
        . '*{box-sizing:border-box}'
        . 'html{background:var(--black)}'
        . 'body{margin:2rem auto;max-width:60rem;padding:0 1rem;background:var(--black);color:var(--text);font:400 16px/1.65 var(--ui);-webkit-font-smoothing:antialiased}'
        . 'h1,h2{font-family:var(--display);font-weight:900;line-height:1.15;color:var(--white);margin:0 0 1.5rem}'
        . 'h1{font-size:clamp(2rem,6vw,3rem)}'
        . '.defile{overflow-x:auto}'
        . 'table{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums}'
        . 'th,td{border:1px solid var(--rule);padding:.45rem .7rem;text-align:right;white-space:nowrap}'
        . 'th:first-child,td:first-child{text-align:left}'
        . 'thead th,tfoot td,td.total,th.total{background:var(--ink);color:var(--white);font-weight:700}'
        . '.note{color:var(--dim);font-size:.9rem}'
        . '.erreur{color:var(--s-wip);font-weight:700}'
        . 'input,button{font:inherit;color:inherit;max-width:100%;padding:.5rem .7rem;margin:.2rem 0;border-radius:2px}'
        . 'input{background:var(--ink);border:1px solid var(--faint)}'
        . 'button{background:var(--heart);border:1px solid var(--heart);color:var(--white);font-weight:700;cursor:pointer}'
        . 'button:hover{background:var(--heart-hover);border-color:var(--heart-hover)}'
        . ':focus-visible{outline:2px solid var(--white);outline-offset:3px}'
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

$t = '<div class="defile" tabindex="0" role="region" aria-label="Chiffres par mois"><table><thead><tr><th>Carte</th>';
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
$t .= '<td>' . statsEchappe($totalGeneral) . '</td></tr></tfoot></table></div>';
$t .= '<p class="note">Chiffres indicatifs : un clic compté n\'identifie personne ; des robots peuvent en ajouter.</p>';

http_response_code(200);
statsPage($t);
