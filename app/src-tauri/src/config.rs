//! Réglages de l'app, dans `%APPDATA%\fr.nathan2blk.copilote-sc\config.json`.
//! Le mot de passe de télémétrie saisi à la main va dans le coffre de Windows, jamais ici.

use std::io::Read;
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Config {
    /// Dossier du canal du jeu, par exemple `D:\Jeux\Roberts Space Industries\StarCitizen\LIVE`.
    pub dossier_jeu: Option<PathBuf>,
    /// Dossier des données de l'app (journal SQLite, exports). Défaut : le dossier de données de l'app,
    /// ou `D:\Jeux\Copilote SC` s'il existe déjà (voir `dossier_donnees_defaut`).
    pub dossier_donnees: Option<PathBuf>,
    /// Se connecter à la télémétrie officielle (si elle est activée dans le jeu).
    pub telemetrie: bool,
    /// L'assistant du premier lancement a été terminé.
    pub assistant_fait: bool,
    /// Mode démo : une partie simulée remplace la télémétrie (rien n'est écrit dans le journal).
    pub demo: bool,
    /// Cacher les fenêtres de l'app des captures d'écran et des streams (elles montrent où l'on est).
    pub masquer_captures: bool,
    /// StarBreaker, pour générer l'hologramme d'un vaisseau à la montée à bord.
    /// Défaut : `<dossier des données>\outils\starbreaker\starbreaker.exe`.
    pub starbreaker: Option<PathBuf>,
    /// Profil Joystick Gremlin à lire pour l'écran Commandes. Défaut : le dernier ouvert dans
    /// Joystick Gremlin.
    pub profil_gremlin: Option<PathBuf>,
    /// `joystick_gremlin.exe`. Défaut : trouvé par l'app, puis retenu ici.
    pub gremlin_exe: Option<PathBuf>,
    /// `RSI Launcher.exe`. Défaut : à côté du jeu.
    pub lanceur_rsi: Option<PathBuf>,
    /// Sticks que l'écran Lancement cache au jeu (`VID_xxxx&PID_xxxx`). None = ceux du profil
    /// Joystick Gremlin.
    pub sticks_caches: Option<Vec<String>>,
    /// Ne pas estimer le temps restant (oxygène, faim, soif). Dit à l'envers : une config d'avant l'a.
    pub sans_autonomie: bool,
    /// Ne plus fabriquer les modèles 3D tout seul en montant dans un vaisseau ou en changeant d'armure.
    /// Dit à l'envers pour qu'une config d'avant garde ce qu'elle faisait.
    pub modeles_sur_demande: bool,
    /// Ne pas garder la dernière minute avant une perte (voir `boite_noire`). À l'envers aussi.
    pub sans_boite_noire: bool,
    /// Le personnage de l'hologramme : un fichier de l'éditeur du jeu (`Moi.chf`), ou `jeu` pour celui que le
    /// jeu donne. None = le dernier enregistré.
    pub personnage: Option<String>,
    /// L'hologramme montre le visage même quand le casque est mis.
    pub visage_decouvert: bool,
}

impl Config {
    pub fn lire(fichier: &Path) -> Self {
        std::fs::read_to_string(fichier)
            .ok()
            .and_then(|t| serde_json::from_str(&t).ok())
            .unwrap_or_else(|| Self {
                telemetrie: true,
                ..Self::default()
            })
    }

    pub fn ecrire(&self, fichier: &Path) -> std::io::Result<()> {
        if let Some(d) = fichier.parent() {
            std::fs::create_dir_all(d)?;
        }
        // Écriture atomique : un fichier temporaire puis un renommage.
        let tmp = fichier.with_extension("json.tmp");
        std::fs::write(
            &tmp,
            serde_json::to_vec_pretty(self).expect("config sérialisable"),
        )?;
        std::fs::rename(tmp, fichier)
    }

    pub fn game_log(&self) -> Option<PathBuf> {
        self.dossier_jeu.as_ref().map(|d| d.join("Game.log"))
    }
}

/// Dossier de données par défaut : celui de l'app. Les premières versions le mettaient dans `D:\Jeux` ;
/// qui l'a déjà le garde, mais l'app ne crée plus rien sur un disque qu'on ne lui a pas montré.
pub fn dossier_donnees_defaut(repli: &Path) -> PathBuf {
    let ancien = Path::new(r"D:\Jeux\Copilote SC");
    if cfg!(windows) && ancien.is_dir() {
        ancien.to_path_buf()
    } else {
        repli.to_path_buf()
    }
}

/// Le jeu tel que le lanceur RSI l'a déjà ouvert (son journal), puis les emplacements habituels, dans
/// l'ordre. Un dossier est retenu s'il contient `Game.log` ou `Bin64`.
pub fn detecter_dossiers_jeu() -> Vec<PathBuf> {
    let mut candidats = std::env::var_os("APPDATA")
        .map(|d| Path::new(&d).join("rsilauncher"))
        .map(|d| [d.join("logs").join("log.log"), d.join("log.log")])
        .into_iter()
        .flatten()
        .filter_map(|f| std::fs::read(f).ok())
        .flat_map(|o| dossiers_du_lanceur(&String::from_utf8_lossy(&o)))
        .collect::<Vec<_>>();
    for lecteur in 'C'..='Z' {
        for base in [
            r"Program Files\Roberts Space Industries",
            r"Roberts Space Industries",
            r"Jeux\Roberts Space Industries",
            r"Games\Roberts Space Industries",
        ] {
            for canal in ["LIVE", "PTU", "EPTU"] {
                candidats.push(PathBuf::from(format!(
                    r"{lecteur}:\{base}\StarCitizen\{canal}"
                )));
            }
        }
    }
    let mut vus = std::collections::HashSet::new();
    candidats
        .into_iter()
        .filter(|d| vus.insert(d.to_string_lossy().to_lowercase()) && est_dossier_jeu(d))
        .collect()
}

/// Les dossiers `…\StarCitizen\<canal>` cités dans le journal du lanceur, LIVE d'abord puis le plus récent.
/// Rien n'y est sûr : l'appelant vérifie que chaque dossier est bien celui du jeu.
fn dossiers_du_lanceur(journal: &str) -> Vec<PathBuf> {
    // Dans du JSON, chaque barre est doublée.
    let texte = journal.replace(r"\\", r"\");
    let octets = texte.as_bytes();
    let mut trouves: Vec<String> = Vec::new();
    for (i, _) in texte.match_indices(r":\") {
        if i == 0 || !octets[i - 1].is_ascii_alphabetic() {
            continue;
        }
        let ligne = texte[i - 1..].lines().next().unwrap_or_default();
        let fin = ligne[2..]
            .find(['"', '<', '>', '|', '?', '*', ':'])
            .map_or(ligne.len(), |f| f + 2);
        let chemin = &ligne[..fin];
        const DOSSIER: &str = r"\starcitizen\";
        // Minuscules ASCII : les positions restent celles du texte d'origine.
        let Some(p) = chemin.to_ascii_lowercase().find(DOSSIER) else {
            continue;
        };
        let debut_canal = p + DOSSIER.len();
        let canal: String = chemin[debut_canal..]
            .chars()
            .take_while(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_'))
            .collect();
        if !canal.is_empty() {
            trouves.push(chemin[..debut_canal + canal.len()].to_owned());
        }
    }
    trouves.reverse();
    let mut vus = std::collections::HashSet::new();
    trouves.retain(|d| vus.insert(d.to_lowercase()));
    trouves.sort_by_key(|d| !d.to_lowercase().ends_with(r"\live"));
    trouves.into_iter().map(PathBuf::from).collect()
}

pub fn est_dossier_jeu(d: &Path) -> bool {
    d.join("Game.log").is_file() || d.join("Bin64").is_dir()
}

/// Ce que l'assistant affiche pour un dossier de jeu.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct InfoDossierJeu {
    pub valide: bool,
    pub game_log: bool,
    pub version: Option<String>,
    pub sauvegardes: usize,
    /// Le jeu a enregistré un mot de passe de télémétrie dans le profil.
    pub mot_de_passe_trouve: bool,
    /// `user.cfg` contient `server.game.telemetry.enabled = 1`.
    pub telemetrie_user_cfg: bool,
    /// Le jeu laisse les applications envoyer des actions (« Game Telemetry Actions », option du
    /// profil ou ligne de `user.cfg`).
    pub actions_autorisees: bool,
}

/// Les `max` premiers octets d'un fichier (tout le fichier s'il est plus court).
fn lire_debut(f: &Path, max: u64) -> std::io::Result<Vec<u8>> {
    let mut debut = Vec::new();
    std::fs::File::open(f)?.take(max).read_to_end(&mut debut)?;
    Ok(debut)
}

pub fn inspecter(d: &Path) -> InfoDossierJeu {
    let log = d.join("Game.log");
    // La version est dans les premières lignes : inutile de lire tout le journal.
    let version = lire_debut(&log, 64 * 1024).ok().and_then(|o| {
        String::from_utf8_lossy(&o)
            .lines()
            .filter_map(gamelog::analyser_ligne)
            .find_map(|l| match l.evenement {
                gamelog::Evenement::BrancheJeu { patch: Some(p), .. } => Some(p),
                _ => None,
            })
    });
    let sauvegardes = std::fs::read_dir(d.join("logbackups"))
        .map(|r| {
            r.flatten()
                .filter(|e| e.path().extension().is_some_and(|x| x == "log"))
                .count()
        })
        .unwrap_or(0);
    InfoDossierJeu {
        valide: est_dossier_jeu(d),
        game_log: log.is_file(),
        version,
        sauvegardes,
        mot_de_passe_trouve: telemetrie::passphrase_du_profil(d).is_some(),
        telemetrie_user_cfg: user_cfg_active(d),
        actions_autorisees: telemetrie::actions_du_profil(d)
            || std::fs::read(d.join("user.cfg")).is_ok_and(|o| ligne_presente(&o, LIGNE_ACTIONS)),
    }
}

const LIGNE_TELEMETRIE: &str = "server.game.telemetry.enabled = 1";
const LIGNE_ACTIONS: &str = "server.game.telemetry.trigger.actions.enabled = 1";

fn user_cfg_active(d: &Path) -> bool {
    std::fs::read(d.join("user.cfg")).is_ok_and(|o| ligne_presente(&o, LIGNE_TELEMETRIE))
}

/// Recherche sur les octets : `user.cfg` n'est pas toujours en UTF-8 (Bloc-notes, Windows-1252).
fn ligne_presente(octets: &[u8], attendue: &str) -> bool {
    let attendue = attendue.replace(' ', "");
    octets.split(|o| matches!(o, b'\n' | b'\r')).any(|l| {
        let l: Vec<u8> = l
            .iter()
            .copied()
            .filter(|o| !o.is_ascii_whitespace())
            .collect();
        l.eq_ignore_ascii_case(attendue.as_bytes())
    })
}

/// Ajoute la ligne qui active la télémétrie à `user.cfg`, après une copie de sauvegarde.
/// Seulement sur demande explicite du joueur (bouton de l'assistant), jeu fermé de préférence.
/// Le contenu du joueur est gardé octet pour octet, quel que soit son encodage. Un fichier
/// présent mais illisible (droits, verrou) remonte en erreur, sans rien écrire.
pub fn activer_telemetrie_user_cfg(d: &Path) -> std::io::Result<()> {
    let cfg = d.join("user.cfg");
    let mut contenu = match std::fs::read(&cfg) {
        Ok(octets) => {
            if ligne_presente(&octets, LIGNE_TELEMETRIE) {
                return Ok(());
            }
            let horodatage = chrono::Local::now().format("%Y%m%d-%H%M%S");
            std::fs::copy(&cfg, d.join(format!("user.cfg.copilote-{horodatage}.bak")))?;
            octets
        }
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Vec::new(),
        Err(e) => return Err(e),
    };
    if !contenu.is_empty() && !contenu.ends_with(b"\n") {
        contenu.extend_from_slice(b"\r\n");
    }
    contenu.extend_from_slice(LIGNE_TELEMETRIE.as_bytes());
    contenu.extend_from_slice(b"\r\n");
    std::fs::write(cfg, contenu)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn user_cfg_sauvegarde_puis_ajoute_une_seule_fois() {
        let d = std::env::temp_dir().join(format!("copilote-cfg-{}", std::process::id()));
        std::fs::create_dir_all(&d).unwrap();
        std::fs::write(d.join("user.cfg"), "r_displayinfo = 0").unwrap();
        assert!(!inspecter(&d).telemetrie_user_cfg);
        activer_telemetrie_user_cfg(&d).unwrap();
        activer_telemetrie_user_cfg(&d).unwrap();
        let t = std::fs::read_to_string(d.join("user.cfg")).unwrap();
        assert_eq!(
            t,
            "r_displayinfo = 0\r\nserver.game.telemetry.enabled = 1\r\n"
        );
        assert!(inspecter(&d).telemetrie_user_cfg);
        let sauvegardes = std::fs::read_dir(&d)
            .unwrap()
            .flatten()
            .filter(|e| e.file_name().to_string_lossy().ends_with(".bak"))
            .count();
        assert_eq!(sauvegardes, 1);
        std::fs::remove_dir_all(&d).ok();
    }

    /// Dossier temporaire neuf, propre à un test.
    fn dossier_test(nom: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("copilote-{nom}-{}", std::process::id()));
        std::fs::remove_dir_all(&d).ok();
        std::fs::create_dir_all(&d).unwrap();
        d
    }

    fn sauvegardes(d: &Path) -> Vec<PathBuf> {
        std::fs::read_dir(d)
            .unwrap()
            .flatten()
            .map(|e| e.path())
            .filter(|f| f.extension().is_some_and(|x| x == "bak"))
            .collect()
    }

    #[test]
    fn lit_l_autorisation_des_actions() {
        let d = std::env::temp_dir().join(format!("copilote-actions-{}", std::process::id()));
        let profil = d.join("user/client/0/Profiles/default");
        std::fs::create_dir_all(&profil).unwrap();
        assert!(!inspecter(&d).actions_autorisees);
        let ecrire = |v: &str| {
            let xml = format!(
                r#"<Attributes><Attr name="GameTelemetryTriggerActions" value="{v}"/></Attributes>"#
            );
            std::fs::write(profil.join("attributes.xml"), xml).unwrap();
        };
        ecrire("0");
        assert!(!inspecter(&d).actions_autorisees);
        ecrire("1");
        assert!(inspecter(&d).actions_autorisees);
        ecrire("0");
        std::fs::write(
            d.join("user.cfg"),
            "server.game.telemetry.trigger.actions.enabled=1\r\n",
        )
        .unwrap();
        assert!(inspecter(&d).actions_autorisees);
        std::fs::remove_dir_all(&d).ok();
    }

    #[test]
    fn user_cfg_absent_est_cree() {
        let d = dossier_test("cfg-absent");
        activer_telemetrie_user_cfg(&d).unwrap();
        assert_eq!(
            std::fs::read(d.join("user.cfg")).unwrap(),
            b"server.game.telemetry.enabled = 1\r\n"
        );
        assert!(sauvegardes(&d).is_empty());
        std::fs::remove_dir_all(&d).ok();
    }

    #[test]
    fn user_cfg_deja_active_n_est_pas_touche() {
        let d = dossier_test("cfg-deja");
        let avant = "; réglages\r\n Server.Game.Telemetry.Enabled=1 \r\nr_vsync = 0";
        std::fs::write(d.join("user.cfg"), avant).unwrap();
        activer_telemetrie_user_cfg(&d).unwrap();
        assert_eq!(std::fs::read(d.join("user.cfg")).unwrap(), avant.as_bytes());
        assert!(sauvegardes(&d).is_empty());
        std::fs::remove_dir_all(&d).ok();
    }

    /// Régression : un fichier hors UTF-8 était pris pour un fichier vide, puis écrasé.
    #[test]
    fn user_cfg_windows_1252_garde_octet_pour_octet() {
        let d = dossier_test("cfg-1252");
        let avant = b"; r\xE9glages du joueur\r\nr_vsync = 0";
        std::fs::write(d.join("user.cfg"), avant).unwrap();
        activer_telemetrie_user_cfg(&d).unwrap();
        activer_telemetrie_user_cfg(&d).unwrap();
        let mut attendu = avant.to_vec();
        attendu.extend_from_slice(b"\r\nserver.game.telemetry.enabled = 1\r\n");
        assert_eq!(std::fs::read(d.join("user.cfg")).unwrap(), attendu);
        assert!(inspecter(&d).telemetrie_user_cfg);
        let baks = sauvegardes(&d);
        assert_eq!(baks.len(), 1);
        assert_eq!(std::fs::read(&baks[0]).unwrap(), avant);
        std::fs::remove_dir_all(&d).ok();
    }

    /// Une erreur de lecture autre que « absent » remonte, sans rien écrire.
    #[test]
    fn user_cfg_illisible_remonte_l_erreur() {
        let d = dossier_test("cfg-illisible");
        std::fs::create_dir(d.join("user.cfg")).unwrap();
        assert!(activer_telemetrie_user_cfg(&d).is_err());
        assert!(d.join("user.cfg").is_dir());
        assert!(sauvegardes(&d).is_empty());
        std::fs::remove_dir_all(&d).ok();
    }

    #[test]
    fn le_journal_du_lanceur_dit_ou_est_le_jeu() {
        let journal = r#"
{ "t":"2026-12-20 10:00", "[main][info] ": "Launching Star Citizen LIVE from (E:\\SC (nouveau)\\StarCitizen\\LIVE)" },
{ "t":"2026-12-21 10:00", "[main][info] ": "Installing at Z:\\Vidéos\\StarCitizen\\PTU\\Data.p4k" },
[Launcher::launch] Launching Star Citizen LIVE from (e:\SC (nouveau)\StarCitizen\LIVE)
Installeur C:\Program Files\Roberts Space Industries\RSI Launcher"#;
        assert_eq!(
            dossiers_du_lanceur(journal),
            [
                PathBuf::from(r"e:\SC (nouveau)\StarCitizen\LIVE"),
                PathBuf::from(r"Z:\Vidéos\StarCitizen\PTU"),
            ]
        );
        assert!(dossiers_du_lanceur("rien ici").is_empty());
    }

    /// Une config écrite par une version d'avant garde tout, et rien de neuf ne s'y allume.
    #[test]
    fn une_vieille_config_garde_ses_choix() {
        let d = dossier_test("conf-ancienne");
        let f = d.join("config.json");
        std::fs::write(
            &f,
            r#"{"dossierJeu":"X:/LIVE","telemetrie":false,"inconnu":1}"#,
        )
        .unwrap();
        let c = Config::lire(&f);
        assert!(!c.telemetrie && !c.modeles_sur_demande);
        assert_eq!(c.dossier_jeu, Some("X:/LIVE".into()));
        std::fs::remove_dir_all(&d).ok();
    }

    #[test]
    fn config_relue_a_l_identique() {
        let f =
            std::env::temp_dir().join(format!("copilote-conf-{}/config.json", std::process::id()));
        let c = Config {
            dossier_jeu: Some("X:/LIVE".into()),
            telemetrie: true,
            ..Default::default()
        };
        c.ecrire(&f).unwrap();
        assert_eq!(Config::lire(&f), c);
        std::fs::remove_dir_all(f.parent().unwrap()).ok();
    }
}
