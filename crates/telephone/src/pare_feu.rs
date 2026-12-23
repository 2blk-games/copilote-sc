//! Le pare-feu de Windows laisse-t-il le téléphone joindre ce PC ? C'est la première cause d'un
//! panneau qui ne s'ouvre pas : Windows range souvent un réseau neuf en « Public » et bloque l'app.
//!
//! Lecture seule, sans droits particuliers. L'ouvrir demande les droits d'administrateur, donc un
//! clic du joueur et l'accord de Windows ; la règle ne vaut que pour cette app et le réseau local.

use serde::Serialize;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum PareFeu {
    Ouvert,
    /// Aucune règle n'ouvre l'app sur ce réseau, ou une règle la bloque.
    Ferme,
    /// Pas sous Windows, ou réponse illisible : l'écran n'affirme rien.
    Inconnu,
}

const REGLES: &str =
    r"HKLM:\SYSTEM\CurrentControlSet\Services\SharedAccess\Parameters\FirewallPolicy";
const NOM: &str = "Copilote SC (panneau du téléphone)";

/// Une chaîne PowerShell entre apostrophes.
fn cite(t: &str) -> String {
    format!("'{}'", t.replace('\'', "''"))
}

/// Écrit `reseau <profil>`, `allume <profil> <0|1>` et `regle <texte de la règle>` pour cette app.
fn script_lecture(exe: &str) -> String {
    format!(
        "$ErrorActionPreference='SilentlyContinue';[Console]::OutputEncoding=[Text.Encoding]::UTF8;\
         Get-NetConnectionProfile|%{{\"reseau $($_.NetworkCategory)\"}};\
         $r='{REGLES}';\
         foreach($p in @('Private','StandardProfile'),@('Public','PublicProfile'),@('Domain','DomainProfile'))\
         {{\"allume $($p[0]) $((Get-ItemProperty \"$r\\$($p[1])\").EnableFirewall)\"}};\
         $k=Get-Item \"$r\\FirewallRules\";\
         foreach($n in $k.GetValueNames()){{$v=[Environment]::ExpandEnvironmentVariables($k.GetValue($n));\
         if($v.ToLower().Contains('|app='+{exe}.ToLower()+'|')){{\"regle $v\"}}}}",
        exe = cite(exe)
    )
}

/// Retire les règles qui bloquent cette app, puis l'ouvre au réseau local.
fn script_ouverture(exe: &str) -> String {
    format!(
        "$ErrorActionPreference='Stop';$e={exe};\
         $k=Get-Item '{REGLES}\\FirewallRules';\
         foreach($n in $k.GetValueNames()){{$v=[Environment]::ExpandEnvironmentVariables($k.GetValue($n));\
         if($v.Contains('|Dir=In|') -and $v.ToLower().Contains('|app='+$e.ToLower()+'|')){{Remove-NetFirewallRule -Name $n}}}};\
         New-NetFirewallRule -DisplayName {nom} -Direction Inbound -Action Allow -Program $e \
         -RemoteAddress LocalSubnet -Profile Any|Out-Null",
        exe = cite(exe),
        nom = cite(NOM),
    )
}

fn champ<'a>(regle: &'a str, nom: &str) -> Vec<&'a str> {
    regle
        .split('|')
        .filter_map(|c| c.split_once('='))
        .filter(|(n, _)| n.eq_ignore_ascii_case(nom))
        .map(|(_, v)| v)
        .collect()
}

/// La liaison directe est en UDP : seules comptent les règles d'entrée qui le couvrent.
fn concerne(regle: &str, profil: &str) -> bool {
    let vaut = |nom: &str, v: &str| champ(regle, nom).iter().any(|x| x.eq_ignore_ascii_case(v));
    let libre_ou = |nom: &str, v: &str| champ(regle, nom).is_empty() || vaut(nom, v);
    vaut("Active", "TRUE")
        && vaut("Dir", "In")
        && libre_ou("Protocol", "17")
        && libre_ou("Profile", profil)
}

fn juger(sortie: &str) -> PareFeu {
    let lignes = |mot: &str| -> Vec<String> {
        sortie
            .lines()
            .filter_map(|l| Some(l.trim().strip_prefix(mot)?.trim().to_owned()))
            .collect()
    };
    let (reseaux, allumes, regles) = (lignes("reseau "), lignes("allume "), lignes("regle "));
    if reseaux.is_empty() || allumes.is_empty() {
        return PareFeu::Inconnu;
    }
    let ouvert = |reseau: &String| {
        let profil = if reseau.starts_with("Domain") {
            "Domain"
        } else {
            reseau
        };
        if allumes.iter().any(|a| *a == format!("{profil} 0")) {
            return true;
        }
        let action = |mot: &str| {
            regles
                .iter()
                .any(|r| concerne(r, profil) && champ(r, "Action") == [mot])
        };
        action("Allow") && !action("Block")
    };
    // Plusieurs cartes (un VPN par exemple) : une seule fermée peut être la bonne.
    if reseaux.iter().all(ouvert) {
        PareFeu::Ouvert
    } else {
        PareFeu::Ferme
    }
}

#[cfg(windows)]
fn powershell(script: &str) -> Result<String, String> {
    use std::os::windows::process::CommandExt;
    let s = std::process::Command::new("powershell.exe")
        .args(["-NoProfile", "-NonInteractive", "-EncodedCommand"])
        .arg(encoder(script))
        .creation_flags(0x0800_0000)
        .output()
        .map_err(|e| format!("PowerShell : {e}"))?;
    if s.status.success() {
        Ok(String::from_utf8_lossy(&s.stdout).into_owned())
    } else {
        Err(String::from_utf8_lossy(&s.stderr).trim().to_owned())
    }
}

/// Le format attendu par `-EncodedCommand` : UTF-16 puis base64. Aucun souci de guillemets.
#[cfg_attr(not(windows), allow(dead_code))]
fn encoder(script: &str) -> String {
    use base64::Engine;
    let o: Vec<u8> = script.encode_utf16().flat_map(u16::to_le_bytes).collect();
    base64::engine::general_purpose::STANDARD.encode(o)
}

#[cfg(windows)]
fn cette_app() -> Option<String> {
    Some(std::env::current_exe().ok()?.to_str()?.to_owned())
}

/// Bloque une à deux secondes (PowerShell) : à appeler hors du fil de l'interface.
#[cfg(windows)]
pub fn lire() -> PareFeu {
    cette_app()
        .and_then(|e| powershell(&script_lecture(&e)).ok())
        .map_or(PareFeu::Inconnu, |s| juger(&s))
}

/// Sur un clic du joueur seulement. Windows demande son accord.
#[cfg(windows)]
pub fn ouvrir() -> Result<(), String> {
    let exe = cette_app().ok_or("chemin de l'app illisible")?;
    powershell(&format!(
        "$ErrorActionPreference='Stop';$p=Start-Process powershell.exe -Verb RunAs -WindowStyle Hidden -Wait -PassThru \
         -ArgumentList '-NoProfile','-NonInteractive','-EncodedCommand','{}';exit $p.ExitCode",
        encoder(&script_ouverture(&exe))
    ))
    .map(|_| ())
    .map_err(|_| "Windows n'a pas ouvert le pare-feu (demande refusée ?).".to_owned())
}

#[cfg(not(windows))]
pub fn lire() -> PareFeu {
    let _ = (script_lecture, script_ouverture, juger);
    PareFeu::Inconnu
}

#[cfg(not(windows))]
pub fn ouvrir() -> Result<(), String> {
    Err("Le pare-feu ne se règle que sous Windows.".into())
}

#[cfg(test)]
mod tests {
    use super::*;

    const ALLUME: &str = "allume Private 1\r\nallume Public 1\r\nallume Domain 1\r\n";
    fn regle(action: &str, protocole: &str, profil: &str) -> String {
        format!("regle v2.33|Action={action}|Active=TRUE|Dir=In|{protocole}{profil}App=C:\\Jeux\\copilote-sc.exe|Name=copilote-sc|\r\n")
    }

    #[test]
    fn la_reponse_de_windows_est_bien_jugee() {
        let udp = "Protocol=17|";
        for (reseau, regles, attendu) in [
            ("Private", String::new(), PareFeu::Ferme),
            (
                "Private",
                regle("Allow", udp, "Profile=Private|"),
                PareFeu::Ouvert,
            ),
            // Le piège courant : autorisé en privé, mais Windows croit le réseau public.
            (
                "Public",
                regle("Allow", udp, "Profile=Private|"),
                PareFeu::Ferme,
            ),
            (
                "Public",
                regle("Allow", udp, "Profile=Private|Profile=Public|"),
                PareFeu::Ouvert,
            ),
            ("Public", regle("Allow", "", ""), PareFeu::Ouvert),
            ("Private", regle("Allow", "Protocol=6|", ""), PareFeu::Ferme),
            (
                "Private",
                regle("Allow", udp, "") + &regle("Block", udp, ""),
                PareFeu::Ferme,
            ),
            (
                "DomainAuthenticated",
                regle("Allow", udp, "Profile=Domain|"),
                PareFeu::Ouvert,
            ),
        ] {
            let s = format!("reseau {reseau}\r\n{ALLUME}{regles}");
            assert_eq!(juger(&s), attendu, "{s}");
        }
        assert_eq!(juger("reseau Public\nallume Public 0"), PareFeu::Ouvert);
        assert_eq!(juger(""), PareFeu::Inconnu);
    }

    #[test]
    fn un_chemin_avec_apostrophe_ne_casse_pas_le_script() {
        assert_eq!(cite("D:\\L'appli\\a.exe"), "'D:\\L''appli\\a.exe'");
    }

    /// Le vrai pare-feu, sur la machine Windows de la CI (administrateur, sans question posée).
    #[cfg(windows)]
    #[test]
    #[ignore = "change le pare-feu : réservé à la CI (cargo test -- --ignored)"]
    fn le_vrai_pare_feu_s_ouvre() {
        let exe = cette_app().unwrap();
        let brut = powershell(&script_lecture(&exe)).unwrap();
        assert!(
            brut.contains("reseau ") && brut.contains("allume Private "),
            "{brut}"
        );
        powershell(&format!(
            "New-NetFirewallRule -DisplayName 'essai' -Direction Inbound -Action Block -Program {}|Out-Null",
            cite(&exe)
        ))
        .unwrap();
        let bloque = powershell(&script_lecture(&exe)).unwrap();
        assert!(bloque.contains("Action=Block"), "{bloque}");
        ouvrir().unwrap();
        let apres = powershell(&script_lecture(&exe)).unwrap();
        assert!(
            apres.contains("Action=Allow") && !apres.contains("Action=Block"),
            "{apres}"
        );
        assert_eq!(lire(), PareFeu::Ouvert, "{apres}");
    }
}
