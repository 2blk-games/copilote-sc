//! « Signaler un souci » (ADR 0042) : ce que le moteur sait de lui-même, et le nettoyage du rapport.
//!
//! Le rapport se prépare sur ce PC et n'en part que par un geste du joueur. Il ne contient aucun relevé
//! du jeu (licence du SDK CIG, section 5). Avant d'être montré, copié ou enregistré, son texte passe par
//! `Nettoyeur`, qui retire le pseudo, le nom de session Windows, les adresses, les clés et les identifiants.

use std::collections::VecDeque;
use std::io::Read;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};

use regex::{Captures, Regex};
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager, State};
use tauri_plugin_dialog::DialogExt;

use crate::hologrammes::Outils;
use crate::moteur::Partage;

const MESSAGES_MAX: usize = 80;
const TEXTE_MAX: usize = 256 * 1024;
/// Assez pour les lignes de connexion, qui sont au début du journal du jeu.
const DEBUT_JOURNAL: u64 = 2 * 1024 * 1024;

#[derive(Clone, Debug, Serialize)]
pub struct Message {
    le: i64,
    texte: String,
}

static MESSAGES: Mutex<VecDeque<Message>> = Mutex::new(VecDeque::new());

/// Garde un ennui du moteur pour un prochain rapport. L'app installée n'a pas de console : sans cela, il
/// serait perdu. Passer par la macro `signaler!`.
pub fn noter(texte: String) {
    eprintln!("{texte}");
    let mut m = MESSAGES.lock().unwrap_or_else(|e| e.into_inner());
    if m.len() == MESSAGES_MAX {
        m.pop_front();
    }
    m.push_back(Message {
        le: chrono::Utc::now().timestamp_millis(),
        texte: texte.chars().take(500).collect(),
    });
}

/// Une panne du moteur (panique), écrite aussitôt sur le disque : l'app peut se fermer juste après.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Panne {
    le: i64,
    version: String,
    texte: String,
}

pub struct Pannes {
    fichier: PathBuf,
    /// Celle d'avant cette ouverture ; une panne de maintenant attend l'ouverture suivante.
    precedente: Mutex<Option<Panne>>,
}

fn lire_panne(fichier: &Path) -> Option<Panne> {
    serde_json::from_slice(&std::fs::read(fichier).ok()?).ok()
}

/// À appeler au démarrage, une fois.
pub fn surveiller(dossier: &Path, version: String) -> Pannes {
    let fichier = dossier.join("panne.json");
    let precedente = lire_panne(&fichier);
    let vers = fichier.clone();
    let avant = std::panic::take_hook();
    std::panic::set_hook(Box::new(move |info| {
        avant(info);
        let panne = Panne {
            le: chrono::Utc::now().timestamp_millis(),
            version: version.clone(),
            texte: info.to_string().chars().take(2000).collect(),
        };
        if let (Some(d), Ok(octets)) = (vers.parent(), serde_json::to_vec(&panne)) {
            let _ = std::fs::create_dir_all(d);
            let _ = std::fs::write(&vers, octets);
        }
    }));
    Pannes {
        fichier,
        precedente: Mutex::new(precedente),
    }
}

/// Retire d'un texte ce qui désigne quelqu'un ou ouvre un accès.
struct Nettoyeur {
    regles: Vec<(Regex, &'static str)>,
    noms: Vec<(Regex, &'static str)>,
    adresse_ip: Regex,
}

impl Nettoyeur {
    /// `pseudos` : dans le jeu ; `noms_pc` : session Windows et nom de l'ordinateur.
    fn nouveau(pseudos: &[String], noms_pc: &[String]) -> Self {
        let r = |x: &str| Regex::new(x).expect("règle de nettoyage");
        let nom = |n: &String| {
            let n = n.trim();
            // Un nom court se cherche entier : il ne doit pas trouer d'autres mots.
            let motif = match n.chars().count() {
                0..=2 => return None,
                3..=4 => format!(r"(?i)\b{}\b", regex::escape(n)),
                _ => format!("(?i){}", regex::escape(n)),
            };
            Regex::new(&motif).ok()
        };
        let mut noms: Vec<_> = pseudos
            .iter()
            .filter_map(|n| Some((nom(n)?, "<pseudo>")))
            .collect();
        noms.extend(
            noms_pc
                .iter()
                .filter_map(|n| Some((nom(n)?, "<nom du PC ou de session>"))),
        );
        Self {
            regles: vec![
                (r(r"sk-[A-Za-z0-9_-]{8,}"), "<clé>"),
                (
                    r(
                        r#"(?i)\b(token|jeton|passphrase|password|mot de passe|api[_ -]?key)(\s*[:=]\s*)["']?[^\s"'<>]{4,}["']?"#,
                    ),
                    "$1$2<retiré>",
                ),
                // Sans deux-points, seul un mot à chiffre est retiré : « mot de passe refusé » doit rester.
                (
                    r(
                        r#"(?i)\b(token|jeton|passphrase|password|mot de passe|api[_ -]?key)(\s+)["']?[^\s"'<>]*\d[^\s"'<>]*["']?"#,
                    ),
                    "$1$2<retiré>",
                ),
                (r(r"(?i)\b(bearer\s+)[^\s<>]+"), "$1<retiré>"),
                (r(r"[\w.+-]+@[\w-]+(\.[\w-]+)+"), "<adresse e-mail>"),
                // Le dossier d'une session, espaces compris quand un sous-dossier suit.
                (
                    r(r#"(?i)([\\/](?:users|utilisateurs|home)[\\/]+)[^\\/\r\n"'<>|:*?]+([\\/])"#),
                    "$1<session>$2",
                ),
                (
                    r(r#"(?i)([\\/](?:users|utilisateurs|home)[\\/]+)[^\\/\s"'<>|:*?]+"#),
                    "$1<session>",
                ),
                (r(r"(https?://[^\s?#]+)[?#][^\s]*"), "$1"),
                (r(r"(?i)\b(?:[0-9a-f]{1,4}:){4,}[0-9a-f:]*"), "<adresse>"),
                (
                    r(r"(?i)\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b"),
                    "<identifiant>",
                ),
                (r(r"\b[A-Za-z0-9+_-]{40,}={0,2}"), "<identifiant>"),
                (r(r"\b\d{9,}\b"), "<numéro>"),
            ],
            noms,
            adresse_ip: r(r"\b(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})\b"),
        }
    }

    fn passer(&self, texte: &str) -> String {
        let mut t = texte.to_owned();
        for (regle, par) in self.regles.iter() {
            t = regle.replace_all(&t, *par).into_owned();
        }
        t = self
            .adresse_ip
            .replace_all(&t, |c: &Captures| {
                // Un numéro de version à quatre nombres (5.0.205.51942) n'est pas une adresse.
                let octets = (1..=4).all(|i| c[i].parse::<u16>().is_ok_and(|n| n < 256));
                if octets && &c[0] != "127.0.0.1" {
                    "<adresse>".to_owned()
                } else {
                    c[0].to_owned()
                }
            })
            .into_owned();
        for (nom, par) in self.noms.iter() {
            t = nom.replace_all(&t, *par).into_owned();
        }
        t
    }
}

/// Les pseudos écrits par le jeu dans son journal (5.0, relevé le 27 décembre 2026 dans un vrai Game.log).
fn pseudos(journal: &str) -> Vec<String> {
    let mut noms: Vec<String> = [
        r"<AccountLoginCharacterStatus_Character>.* - name ([\w-]+) - state",
        r"Handle\[([\w-]+)\]",
        r#"nickname="([\w-]+)""#,
    ]
    .iter()
    .flat_map(|m| {
        Regex::new(m)
            .expect("règle de pseudo")
            .captures_iter(journal)
            .map(|c| c[1].to_owned())
            .collect::<Vec<_>>()
    })
    .collect();
    noms.sort();
    noms.dedup();
    noms
}

fn nettoyeur(jeu: Option<&Path>) -> Nettoyeur {
    let mut journaux = Vec::new();
    if let Some(jeu) = jeu {
        journaux.push(jeu.join("Game.log"));
        journaux.extend(gamelog::journaux_recents(jeu, 3));
    }
    let mut noms = Vec::new();
    for f in journaux {
        let mut debut = Vec::new();
        if std::fs::File::open(f)
            .and_then(|f| f.take(DEBUT_JOURNAL).read_to_end(&mut debut))
            .is_ok()
        {
            noms.extend(pseudos(&String::from_utf8_lossy(&debut)));
        }
    }
    let pc: Vec<String> = ["USERNAME", "COMPUTERNAME"]
        .iter()
        .filter_map(|v| std::env::var(v).ok())
        .collect();
    Nettoyeur::nouveau(&noms, &pc)
}

async fn nettoyer(p: &Partage, texte: String) -> Result<String, String> {
    if texte.len() > TEXTE_MAX {
        return Err("texte trop long".into());
    }
    let jeu = p.config.lock().unwrap().dossier_jeu.clone();
    tauri::async_runtime::spawn_blocking(move || nettoyeur(jeu.as_deref()).passer(&texte))
        .await
        .map_err(|e| e.to_string())
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Contexte {
    /// Version installée du jeu, lue dans son manifeste.
    jeu: Option<String>,
    dossier_jeu: bool,
    journal: bool,
    starbreaker: bool,
    vue_web: Option<String>,
    messages: Vec<Message>,
    panne: Option<Panne>,
}

type Appli<'a> = State<'a, Arc<Partage>>;

#[tauri::command]
pub async fn souci_contexte(p: Appli<'_>, pannes: State<'_, Pannes>) -> Result<Contexte, String> {
    let config = p.config.lock().unwrap().clone();
    let messages = MESSAGES.lock().unwrap_or_else(|e| e.into_inner()).clone();
    Ok(Contexte {
        jeu: config
            .dossier_jeu
            .as_deref()
            .and_then(crate::controle::version_installee),
        dossier_jeu: config
            .dossier_jeu
            .as_deref()
            .is_some_and(crate::config::est_dossier_jeu),
        journal: p.journal.lock().unwrap().is_some(),
        starbreaker: Outils::depuis(&config, &p.dossier_donnees())
            .is_some_and(|o| o.manque().is_none()),
        vue_web: tauri::webview_version().ok(),
        messages: messages.into(),
        panne: pannes.precedente.lock().unwrap().clone(),
    })
}

/// Le joueur a vu la panne : elle ne sera plus annoncée.
#[tauri::command]
pub fn souci_oublier_panne(pannes: State<Pannes>) {
    // Celle du disque peut être plus récente que celle qu'il a vue : elle reste pour la prochaine fois.
    let vue = pannes.precedente.lock().unwrap().take();
    if vue.is_some() && lire_panne(&pannes.fichier) == vue {
        let _ = std::fs::remove_file(&pannes.fichier);
    }
}

#[tauri::command]
pub async fn souci_nettoyer(p: Appli<'_>, texte: String) -> Result<String, String> {
    nettoyer(&p, texte).await
}

#[tauri::command]
pub async fn souci_copier(p: Appli<'_>, texte: String) -> Result<(), String> {
    let texte = nettoyer(&p, texte).await?;
    tauri::async_runtime::spawn_blocking(move || {
        arboard::Clipboard::new().and_then(|mut c| c.set_text(texte))
    })
    .await
    .map_err(|e| e.to_string())?
    .map_err(|e| format!("copie impossible : {e}"))
}

/// Demande où ranger le rapport, l'écrit et le montre dans l'explorateur. `None` : le joueur a annulé.
#[tauri::command]
pub async fn souci_enregistrer(
    app: AppHandle,
    p: Appli<'_>,
    texte: String,
) -> Result<Option<PathBuf>, String> {
    // Nettoyé ici aussi : rien ne s'écrit sans être passé par là.
    let texte = nettoyer(&p, texte).await?;
    let nom = format!(
        "copilote-souci-{}.txt",
        chrono::Local::now().format("%Y-%m-%d-%Hh%M")
    );
    // Avec la marque UTF-8 et des fins de ligne de Windows : le Bloc-notes l'ouvre sans abîmer les accents.
    let contenu = format!(
        "\u{feff}{}",
        texte.replace("\r\n", "\n").replace('\n', "\r\n")
    );
    enregistrer_sous(app, nom, ("Rapport", "txt"), contenu).await
}

/// L'emplacement est choisi par le joueur dans la fenêtre de Windows : l'interface ne donne jamais de chemin.
pub async fn enregistrer_sous(
    app: AppHandle,
    nom: String,
    (genre, extension): (&'static str, &'static str),
    contenu: String,
) -> Result<Option<PathBuf>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let mut d = app
            .dialog()
            .file()
            .set_file_name(nom)
            .add_filter(genre, &[extension]);
        if let Some(f) = app.get_webview_window(crate::raccourcis::PRINCIPALE) {
            d = d.set_parent(&f);
        }
        let Some(fichier) = d.blocking_save_file() else {
            return Ok(None);
        };
        let fichier = fichier.into_path().map_err(|e| e.to_string())?;
        std::fs::write(&fichier, contenu).map_err(|e| format!("Écriture impossible : {e}"))?;
        if let Err(e) = tauri_plugin_opener::reveal_item_in_dir(&fichier) {
            crate::signaler!("explorateur : {e}");
        }
        Ok(Some(fichier))
    })
    .await
    .map_err(|e| e.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;

    fn passer(t: &str) -> String {
        Nettoyeur::nouveau(
            &["Pilote_Test".into(), "Zed".into()],
            &["Jean Dupont".into(), "PC-SALON".into()],
        )
        .passer(t)
    }

    #[test]
    fn ce_qui_designe_quelqu_un_disparait() {
        for (texte, attendu) in [
            (
                r"C:\Users\Jean Dupont\AppData\x.json illisible",
                r"C:\Users\<session>\AppData\x.json illisible",
            ),
            (r"C:\\Users\\autre\\x", r"C:\\Users\\<session>\\x"),
            (r"dossier C:\Users\marie", r"dossier C:\Users\<session>"),
            ("file:///home/marie/a.js", "file:///home/<session>/a.js"),
            (
                "pilote_test a quitté, xPilote_Testx aussi",
                "<pseudo> a quitté, x<pseudo>x aussi",
            ),
            ("Zed et Zedong", "<pseudo> et Zedong"),
            ("machine pc-salon", "machine <nom du PC ou de session>"),
            ("écris à a.b+c@exemple.fr", "écris à <adresse e-mail>"),
            (
                "http://192.168.1.20:8443/p?code=123456#x",
                "http://<adresse>:8443/p",
            ),
            ("fe80:0:0:0:1a2b:3c4d:5e6f:7a8b", "<adresse>"),
            ("sk-ant-api03-AbCdEf_123", "<clé>"),
            (
                "mot de passe : hunter22 refusé",
                "mot de passe : <retiré> refusé",
            ),
            ("jeton ab12cd", "jeton <retiré>"),
            (
                "Authorization: Bearer abcdef",
                "Authorization: Bearer <retiré>",
            ),
            ("geid 201990624433", "geid <numéro>"),
            (
                "contrat 0f8fad5b-d9cb-469f-a165-70867728950e",
                "contrat <identifiant>",
            ),
        ] {
            assert_eq!(passer(texte), attendu);
        }
    }

    #[test]
    fn ce_qui_sert_au_diagnostic_reste() {
        for t in [
            "Jeu 5.0.205.51942, WebView2 143.0.3650.96",
            "Copilote 0.13.0, essai 320 (commit 04ddb8c)",
            "127.0.0.1 refuse la connexion",
            "21:14:03  Écran  Trading › Livraisons",
            r"D:\Jeux\Roberts Space Industries\StarCitizen\LIVE\Game.log",
            "mot de passe refusé",
        ] {
            assert_eq!(passer(t), t);
        }
    }

    #[test]
    fn nettoyer_deux_fois_ne_change_plus_rien() {
        let t = "C:\\Users\\Jean Dupont\\a token=abcdef123 Pilote_Test 10.0.0.4 a@b.fr https://x.fr/?q=1";
        let une = passer(t);
        assert_eq!(passer(&une), une);
    }

    #[test]
    fn le_pseudo_se_lit_dans_le_journal_du_jeu() {
        let journal = "<2026-12-24T12:33:29.987Z> [Notice] <AccountLoginCharacterStatus_Character> Character: createdAt 1 - updatedAt 2 - geid 3 - accountId 4 - name Pilote_Test - state STATE_CURRENT [Team_GameServices][Login]\n\
            <2026-12-24T12:33:20.000Z> [Notice] <Legacy login response> [CIG-net] User Login Success - Handle[Pilote_Test] - Time[1]\n\
            nickname=\"Autre-Joueur\" playerGEID=5";
        assert_eq!(pseudos(journal), ["Autre-Joueur", "Pilote_Test"]);
        assert!(pseudos("rien").is_empty());
    }

    #[test]
    fn un_ennui_du_moteur_est_garde() {
        for i in 0..MESSAGES_MAX + 5 {
            noter(format!("essai {i}"));
        }
        let m = MESSAGES.lock().unwrap();
        assert_eq!(m.len(), MESSAGES_MAX);
        assert!(m
            .iter()
            .any(|m| m.texte == format!("essai {}", MESSAGES_MAX + 4)));
    }
}
