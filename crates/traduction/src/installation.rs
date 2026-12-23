//! Pose, change, coupe et retire une traduction dans le dossier d'un canal du jeu (LIVE, PTU…).

use std::fs;
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};

use crate::verification::empreinte;
use crate::{catalogue, user_cfg, verifier, Erreur, Traduction};

const LANGUE: &str = "g_language";
const VOIX: &str = "g_languageAudio";
/// Il n'y a pas de voix françaises : sans cette ligne, la voix de bord peut disparaître.
const VOIX_VALEUR: &str = "english";

/// Suivi de ce que le Copilote a posé, et de ce qu'il y avait avant.
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Installee {
    pub id: String,
    pub langue: String,
    pub version: Option<String>,
    pub empreinte: String,
    /// Version du jeu lors de l'installation : si elle a changé, la traduction est à remettre à jour.
    pub version_jeu: Option<String>,
    pub installee_le: String,
    /// Un global.ini posé par un autre outil existait déjà ; sa copie est dans `avant.ini`.
    fichier_avant: bool,
    langue_avant: Option<String>,
    voix_avant: Option<String>,
    user_cfg_existait: bool,
}

#[derive(Clone, Debug, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Etat {
    pub installee: Option<Installee>,
    /// `g_language` pointe sur la traduction installée.
    pub active: bool,
    /// Le fichier n'est plus celui posé par le Copilote (autre outil, ou supprimé à la main).
    pub fichier_change: bool,
    /// Le jeu a été mis à jour depuis l'installation.
    pub jeu_mis_a_jour: bool,
    /// `g_language` en vigueur, même si ce n'est pas nous qui l'avons posé.
    pub langue_en_cours: Option<String>,
}

pub struct Gestionnaire {
    jeu: PathBuf,
    /// Dossier de l'app pour ce canal : suivi et copies de sauvegarde, hors du dossier du jeu.
    suivi: PathBuf,
}

impl Gestionnaire {
    /// `jeu` : dossier du canal. `donnees` : dossier de l'app ; chaque canal y a son sous-dossier.
    pub fn new(jeu: &Path, donnees: &Path) -> Result<Self, Erreur> {
        if !jeu.join("Bin64").is_dir() && !jeu.join("Game.log").is_file() {
            return Err(Erreur::DossierInvalide);
        }
        let cle = empreinte(jeu.to_string_lossy().to_lowercase().as_bytes());
        Ok(Self {
            jeu: jeu.to_owned(),
            suivi: donnees.join("traductions").join(&cle[..12]),
        })
    }

    fn user_cfg(&self) -> PathBuf {
        self.jeu.join("user.cfg")
    }

    fn global_ini(&self, langue: &str) -> PathBuf {
        self.jeu
            .join("data")
            .join("Localization")
            .join(langue)
            .join("global.ini")
    }

    fn fiche(&self) -> PathBuf {
        self.suivi.join("installation.json")
    }

    fn copie_avant(&self) -> PathBuf {
        self.suivi.join("avant.ini")
    }

    fn installee(&self) -> Result<Option<Installee>, Erreur> {
        match lire_si_present(&self.fiche())? {
            None => Ok(None),
            Some(o) => serde_json::from_slice(&o)
                .map(Some)
                .map_err(|e| Erreur::SuiviIllisible(e.to_string())),
        }
    }

    fn lire_user_cfg(&self) -> Result<Option<String>, Erreur> {
        lire_si_present(&self.user_cfg())?
            .map(|o| String::from_utf8(o).map_err(|_| Erreur::UserCfgIllisible))
            .transpose()
    }

    pub fn etat(&self, version_jeu: Option<&str>) -> Result<Etat, Erreur> {
        let cfg = self.lire_user_cfg()?.unwrap_or_default();
        let langue_en_cours = user_cfg::lire(&cfg, LANGUE);
        let Some(i) = self.installee()? else {
            return Ok(Etat {
                langue_en_cours,
                ..Etat::default()
            });
        };
        let actuel = lire_si_present(&self.global_ini(&i.langue))?;
        Ok(Etat {
            active: actuel.is_some() && langue_en_cours.as_deref() == Some(i.langue.as_str()),
            fichier_change: actuel.is_none_or(|o| empreinte(&o) != i.empreinte),
            jeu_mis_a_jour: matches!((version_jeu, &i.version_jeu), (Some(a), Some(b)) if a != b),
            langue_en_cours,
            installee: Some(i),
        })
    }

    /// Installe `octets`, ou remplace la traduction en place. `maintenant` : date ISO 8601.
    pub fn installer(
        &self,
        id: &str,
        octets: &[u8],
        version_jeu: Option<&str>,
        maintenant: &str,
    ) -> Result<Etat, Erreur> {
        let t = trouver(id)?;
        let fichier = verifier(octets)?;
        // Lu avant toute écriture : si user.cfg est illisible, rien n'a encore bougé.
        self.lire_user_cfg()?;
        // Changer de traduction = repartir de l'état d'origine, pour que « avant » reste l'avant.
        if self.installee()?.is_some() {
            self.desinstaller(maintenant)?;
        }
        let cfg = self.lire_user_cfg()?;
        let cible = self.global_ini(&t.langue);
        fs::create_dir_all(&self.suivi)?;
        let avant = lire_si_present(&cible)?;
        if let Some(o) = &avant {
            ecrire_atomique(&self.copie_avant(), o)?;
        }
        if let Some(c) = &cfg {
            // Copie entière gardée en plus du retour ligne à ligne, au cas où.
            ecrire_atomique(&self.suivi.join("user.cfg.avant"), c.as_bytes())?;
        }
        let texte = cfg.as_deref().unwrap_or_default();
        let fiche = Installee {
            id: t.id.clone(),
            langue: t.langue.clone(),
            version: fichier.version,
            empreinte: fichier.empreinte,
            version_jeu: version_jeu.map(str::to_owned),
            installee_le: maintenant.to_owned(),
            fichier_avant: avant.is_some(),
            langue_avant: user_cfg::lire(texte, LANGUE),
            voix_avant: user_cfg::lire(texte, VOIX),
            user_cfg_existait: cfg.is_some(),
        };
        // La fiche d'abord : si l'écriture suivante échoue, la désinstallation sait tout remettre.
        ecrire_atomique(
            &self.fiche(),
            &serde_json::to_vec_pretty(&fiche).expect("fiche sérialisable"),
        )?;
        ecrire_atomique(&cible, octets)?;
        self.activer(true)?;
        self.etat(version_jeu)
    }

    /// Bascule rapide français / langue d'avant, sans supprimer ni retélécharger le fichier.
    pub fn activer(&self, actif: bool) -> Result<(), Erreur> {
        let i = self.installee()?.ok_or(Erreur::RienInstalle)?;
        let mut cfg = self.lire_user_cfg()?.unwrap_or_default();
        if actif {
            cfg = user_cfg::ecrire(&cfg, LANGUE, Some(&i.langue));
            cfg = user_cfg::ecrire(&cfg, VOIX, Some(VOIX_VALEUR));
        } else {
            // Si le joueur a changé ces lignes depuis, son choix reste.
            if user_cfg::lire(&cfg, LANGUE).as_deref() == Some(i.langue.as_str()) {
                // Déjà en français avant nous (autre outil) : couper veut dire revenir à l'anglais.
                let avant = i.langue_avant.as_deref().filter(|l| *l != i.langue);
                cfg = user_cfg::ecrire(&cfg, LANGUE, avant);
            }
            if user_cfg::lire(&cfg, VOIX).as_deref() == Some(VOIX_VALEUR) {
                cfg = user_cfg::ecrire(&cfg, VOIX, i.voix_avant.as_deref());
            }
        }
        self.poser_user_cfg(&cfg, i.user_cfg_existait)
    }

    /// Retire la traduction et remet le fichier et les réglages d'avant.
    pub fn desinstaller(&self, maintenant: &str) -> Result<(), Erreur> {
        let i = self.installee()?.ok_or(Erreur::RienInstalle)?;
        let cible = self.global_ini(&i.langue);
        let actuel = lire_si_present(&cible)?;
        if let Some(o) = actuel.as_ref().filter(|o| empreinte(o) != i.empreinte) {
            // Un autre outil est passé entre-temps : on garde son fichier au lieu de le perdre.
            let date: String = maintenant.chars().filter(char::is_ascii_digit).collect();
            ecrire_atomique(&self.suivi.join(format!("modifie-{date}.ini")), o)?;
        }
        self.activer(false)?;
        if i.langue_avant.as_deref() == Some(i.langue.as_str()) {
            let cfg = self.lire_user_cfg()?.unwrap_or_default();
            if user_cfg::lire(&cfg, LANGUE).is_none() {
                self.poser_user_cfg(&user_cfg::ecrire(&cfg, LANGUE, Some(&i.langue)), true)?;
            }
        }
        if i.fichier_avant {
            ecrire_atomique(&cible, &fs::read(self.copie_avant())?)?;
        } else {
            if actuel.is_some() {
                fs::remove_file(&cible)?;
            }
            // Les dossiers créés pour l'occasion. `remove_dir` refuse un dossier non vide : sans risque.
            for d in cible.ancestors().skip(1).take(3) {
                if fs::remove_dir(d).is_err() {
                    break;
                }
            }
        }
        // La fiche en dernier : une désinstallation interrompue peut être relancée.
        fs::remove_file(self.fiche())?;
        Ok(())
    }

    fn poser_user_cfg(&self, texte: &str, existait: bool) -> Result<(), Erreur> {
        let chemin = self.user_cfg();
        if texte.trim_start_matches('\u{feff}').trim().is_empty() && !existait {
            if chemin.exists() {
                fs::remove_file(chemin)?;
            }
            return Ok(());
        }
        ecrire_atomique(&chemin, texte.as_bytes())
    }
}

pub(crate) fn trouver(id: &str) -> Result<&'static Traduction, Erreur> {
    catalogue()
        .iter()
        .find(|t| t.id == id)
        .ok_or_else(|| Erreur::Inconnue(id.to_owned()))
}

/// `None` seulement si le fichier n'existe pas ; toute autre erreur remonte.
pub(crate) fn lire_si_present(chemin: &Path) -> Result<Option<Vec<u8>>, Erreur> {
    match fs::read(chemin) {
        Ok(o) => Ok(Some(o)),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(None),
        Err(e) => Err(e.into()),
    }
}

/// Fichier temporaire à côté, puis renommage : jamais de fichier à moitié écrit.
fn ecrire_atomique(chemin: &Path, octets: &[u8]) -> Result<(), Erreur> {
    if let Some(d) = chemin.parent() {
        fs::create_dir_all(d)?;
    }
    let mut nom = chemin.file_name().unwrap_or_default().to_owned();
    nom.push(".copilote-tmp");
    let tmp = chemin.with_file_name(nom);
    fs::write(&tmp, octets)?;
    fs::rename(&tmp, chemin).map_err(|e| {
        let _ = fs::remove_file(&tmp);
        e.into()
    })
}
