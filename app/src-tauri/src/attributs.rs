//! Le fichier de réglages du joueur (`attributes.xml`), partagé par la webcam (ADR 0016) et les
//! graphismes (ADR 0030).
//!
//! Il porte aussi le mot de passe de télémétrie : l'appelant dit quels attributs il veut, eux seuls
//! sont lus, copiés ou écrits, et tout le reste du fichier est gardé à l'octet près.

use std::collections::{BTreeMap, HashMap};
use std::path::{Path, PathBuf};

use crate::moteur::Partage;

/// Attribut → valeur, telle qu'écrite dans le fichier ; `None` = absent du fichier.
pub type Avant = BTreeMap<String, Option<String>>;

fn document(xml: &str) -> Result<roxmltree::Document<'_>, String> {
    let doc = roxmltree::Document::parse(xml)
        .map_err(|_| "Le fichier de réglages du jeu est illisible.".to_string())?;
    if !doc.root_element().has_tag_name("Attributes") {
        return Err("Ce n'est pas un fichier de réglages du jeu.".into());
    }
    Ok(doc)
}

/// Les attributs demandés, et eux seuls.
pub fn lire(xml: &str, voulu: impl Fn(&str) -> bool) -> Result<HashMap<String, String>, String> {
    Ok(document(xml)?
        .root_element()
        .children()
        .filter(|n| n.has_tag_name("Attr"))
        .filter_map(|n| Some((n.attribute("name")?, n.attribute("value")?)))
        .filter(|(nom, _)| voulu(nom))
        .map(|(nom, v)| (nom.to_owned(), v.to_owned()))
        .collect())
}

/// Le même fichier avec ces attributs changés, ajoutés à leur place alphabétique, ou retirés (`None`).
pub fn modifier(xml: &str, changements: &Avant) -> Result<String, String> {
    let doc = document(xml)?;
    let racine = doc.root_element();
    let attrs: Vec<_> = racine
        .children()
        .filter(|n| n.has_tag_name("Attr"))
        .collect();
    let fin_ligne = if xml.contains("\r\n") { "\r\n" } else { "\n" };
    // (début, fin, texte), posés de la fin vers le début pour ne pas décaler les suivants.
    let mut coupes: Vec<(usize, usize, String)> = Vec::new();
    for (nom, valeur) in changements {
        let en_place = attrs
            .iter()
            .find(|n| n.attribute("name") == Some(nom.as_str()));
        match (en_place, valeur) {
            (Some(n), Some(v)) => {
                let a = n
                    .attributes()
                    .find(|a| a.name() == "value")
                    .ok_or("Un réglage du jeu n'a pas de valeur.")?;
                let r = a.range_value();
                coupes.push((r.start, r.end, v.clone()));
            }
            (Some(n), None) => {
                // La ligne entière, avec son retrait et sa fin de ligne.
                let r = n.range();
                let debut = xml[..r.start].trim_end_matches([' ', '\t']).len();
                let reste = &xml[r.end..];
                let fin = r.end
                    + if reste.starts_with("\r\n") {
                        2
                    } else {
                        usize::from(reste.starts_with('\n'))
                    };
                coupes.push((debut, fin, String::new()));
            }
            (None, Some(v)) => {
                let suivant = attrs
                    .iter()
                    .find(|n| n.attribute("name").is_some_and(|x| x > nom.as_str()));
                let ou = match suivant {
                    Some(n) => xml[..n.range().start].trim_end_matches([' ', '\t']).len(),
                    None => xml
                        .rfind("</Attributes>")
                        .ok_or("Le fichier de réglages du jeu est vide.")?,
                };
                coupes.push((
                    ou,
                    ou,
                    format!(" <Attr name=\"{nom}\" value=\"{v}\"/>{fin_ligne}"),
                ));
            }
            (None, None) => {}
        }
    }
    // Tri stable : deux ajouts au même endroit, posés à l'envers, restent dans l'ordre alphabétique.
    coupes.sort_by_key(|c| (c.0, c.1));
    let mut sortie = xml.to_owned();
    for (debut, fin, texte) in coupes.into_iter().rev() {
        sortie.replace_range(debut..fin, &texte);
    }
    document(&sortie)?;
    Ok(sortie)
}

/// Écrit à côté puis remplace : une coupure ne laisse jamais un fichier de réglages à moitié écrit.
fn remplacer(fichier: &Path, contenu: &str) -> Result<(), String> {
    let voisin = fichier.with_extension("xml.copilote");
    std::fs::write(&voisin, contenu)
        .and_then(|()| std::fs::rename(&voisin, fichier))
        .map_err(|e| {
            let _ = std::fs::remove_file(&voisin);
            format!("Écriture impossible : {e}")
        })
}

pub struct Fichier {
    pub jeu: PathBuf,
    pub attributs: PathBuf,
    /// Nos réglages d'avant (jamais le fichier entier : il contient le mot de passe de télémétrie).
    pub avant: PathBuf,
}

impl Fichier {
    pub fn depuis(jeu: PathBuf, dossier_app: &Path, copie: &str) -> Result<Self, String> {
        let attributs = telemetrie::fichiers_profil(&jeu)
            .into_iter()
            .next()
            .ok_or("Le jeu n'a pas encore de réglages enregistrés : lance-le une fois.")?;
        // Un fichier par canal du jeu : LIVE et PTU ont chacun leurs réglages.
        let canal: String = jeu
            .file_name()
            .unwrap_or_default()
            .to_string_lossy()
            .chars()
            .filter(char::is_ascii_alphanumeric)
            .collect();
        Ok(Self {
            avant: dossier_app.join(format!("{copie}-{canal}.json")),
            jeu,
            attributs,
        })
    }

    pub fn du_joueur(p: &Partage, copie: &str) -> Result<Self, String> {
        // Verrou relâché à la fin de cette ligne.
        let jeu = p.config.lock().unwrap().dossier_jeu.clone();
        let jeu = jeu.ok_or("Choisis d'abord le dossier du jeu dans les Réglages.")?;
        Self::depuis(jeu, &p.dossier_app, copie)
    }

    pub fn xml(&self) -> Result<String, String> {
        std::fs::read_to_string(&self.attributs)
            .map_err(|e| format!("Réglages du jeu illisibles : {e}"))
    }

    pub fn peut_revenir(&self) -> bool {
        self.avant.is_file()
    }

    /// Garde les valeurs d'avant, puis écrit. L'appelant a vérifié noms et valeurs.
    pub fn changer(&self, changements: &Avant) -> Result<(), String> {
        let xml = self.xml()?;
        let nouveau = modifier(&xml, changements)?;
        // Les valeurs d'avant le premier changement gagnent sur celles des passages suivants.
        let lus = lire(&xml, |n| changements.contains_key(n))?;
        let mut avant = self.lire_avant().unwrap_or_default();
        for id in changements.keys() {
            avant
                .entry(id.clone())
                .or_insert_with(|| lus.get(id).cloned());
        }
        if let Some(d) = self.avant.parent() {
            std::fs::create_dir_all(d).map_err(|e| e.to_string())?;
        }
        let copie = serde_json::to_string_pretty(&avant).map_err(|e| e.to_string())?;
        std::fs::write(&self.avant, copie).map_err(|e| format!("Copie impossible : {e}"))?;
        remplacer(&self.attributs, &nouveau)
    }

    fn lire_avant(&self) -> Option<Avant> {
        serde_json::from_str(&std::fs::read_to_string(&self.avant).ok()?).ok()
    }

    /// Remet les valeurs d'avant, pour les seuls réglages permis.
    pub fn revenir(&self, permis: impl Fn(&str) -> bool) -> Result<(), String> {
        let mut avant = self
            .lire_avant()
            .ok_or("Aucun réglage d'avant à remettre.")?;
        // La copie est un fichier modifiable : on n'en reprend que nos réglages, en nombres.
        avant.retain(|id, v| permis(id) && v.as_ref().is_none_or(|v| v.parse::<f64>().is_ok()));
        remplacer(&self.attributs, &modifier(&self.xml()?, &avant)?)?;
        std::fs::remove_file(&self.avant).map_err(|e| e.to_string())
    }
}
