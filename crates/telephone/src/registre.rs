//! Les téléphones appairés et les réglages du panneau, dans un petit fichier JSON.
//! Le jeton d'un téléphone n'y est jamais en clair : seulement son empreinte SHA-256.

use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::Mutex;
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use tokio::sync::watch;

use crate::hasard;

/// Un code d'appairage ne sert qu'une fois, et pendant ce temps seulement.
pub const VIE_CODE: Duration = Duration::from_secs(10 * 60);
/// Au-delà, le code en cours est jeté : personne ne peut essayer des codes à la chaîne.
const ESSAIS_MAX: u32 = 5;
const NOM_MAX: usize = 40;

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Appareil {
    id: String,
    nom: String,
    empreinte: String,
    ajoute_le: i64,
    #[serde(default)]
    vu_le: i64,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
struct Contenu {
    /// Le serveur est allumé.
    actif: bool,
    /// Les téléphones peuvent envoyer des actions au jeu.
    actions: bool,
    appareils: Vec<Appareil>,
}

impl Default for Contenu {
    fn default() -> Self {
        Self {
            actif: false,
            actions: true,
            appareils: Vec::new(),
        }
    }
}

struct Code {
    valeur: String,
    cree: Instant,
    essais: u32,
}

/// Un téléphone tel que l'écran du PC le montre.
#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AppareilVu {
    pub id: String,
    pub nom: String,
    pub ajoute_le: i64,
    pub vu_le: i64,
    pub connecte: bool,
}

pub struct Registre {
    fichier: PathBuf,
    contenu: Mutex<Contenu>,
    code: Mutex<Option<Code>>,
    /// Nombre de flux ouverts par téléphone.
    connectes: Mutex<HashMap<String, u32>>,
    /// Avance à chaque changement (réglage, appairage, retrait, connexion).
    revision: watch::Sender<u64>,
}

fn empreinte(jeton: &str) -> String {
    Sha256::digest(jeton.as_bytes())
        .iter()
        .map(|b| format!("{b:02x}"))
        .collect()
}

fn maintenant() -> i64 {
    chrono::Utc::now().timestamp_millis()
}

/// Un nom d'appareil affichable : sans caractère de contrôle, ni vide, ni interminable.
fn nettoyer_nom(nom: &str) -> String {
    let n: String = nom
        .chars()
        .filter(|c| !c.is_control())
        .take(NOM_MAX)
        .collect();
    let n = n.trim();
    if n.is_empty() { "Téléphone" } else { n }.to_owned()
}

impl Registre {
    pub fn ouvrir(fichier: PathBuf) -> Self {
        let contenu = std::fs::read_to_string(&fichier)
            .ok()
            .and_then(|t| serde_json::from_str(&t).ok())
            .unwrap_or_default();
        Self {
            fichier,
            contenu: Mutex::new(contenu),
            code: Mutex::new(None),
            connectes: Mutex::default(),
            revision: watch::Sender::new(0),
        }
    }

    pub fn suivre(&self) -> watch::Receiver<u64> {
        self.revision.subscribe()
    }

    fn signaler(&self) {
        self.revision.send_modify(|v| *v += 1);
    }

    /// Change le contenu puis l'écrit (fichier temporaire et renommage). Si l'écriture échoue,
    /// rien ne change en mémoire non plus.
    fn modifier<T>(&self, f: impl FnOnce(&mut Contenu) -> T) -> Result<T, String> {
        let r = {
            let mut c = self.contenu.lock().unwrap();
            let mut nouveau = c.clone();
            let r = f(&mut nouveau);
            let ecrire = || -> std::io::Result<()> {
                if let Some(d) = self.fichier.parent() {
                    std::fs::create_dir_all(d)?;
                }
                let tmp = self.fichier.with_extension("json.tmp");
                std::fs::write(&tmp, serde_json::to_vec_pretty(&nouveau)?)?;
                std::fs::rename(tmp, &self.fichier)
            };
            ecrire().map_err(|e| format!("réglages du téléphone non enregistrés : {e}"))?;
            *c = nouveau;
            r
        };
        self.signaler();
        Ok(r)
    }

    pub fn actif(&self) -> bool {
        self.contenu.lock().unwrap().actif
    }

    pub fn regler_actif(&self, actif: bool) -> Result<(), String> {
        if !actif {
            *self.code.lock().unwrap() = None;
        }
        self.modifier(|c| c.actif = actif)
    }

    pub fn actions(&self) -> bool {
        self.contenu.lock().unwrap().actions
    }

    pub fn regler_actions(&self, actions: bool) -> Result<(), String> {
        self.modifier(|c| c.actions = actions)
    }

    /// Un nouveau code d'appairage ; l'ancien ne marche plus.
    pub fn nouveau_code(&self) -> String {
        let valeur = hasard(16);
        *self.code.lock().unwrap() = Some(Code {
            valeur: valeur.clone(),
            cree: Instant::now(),
            essais: 0,
        });
        self.signaler();
        valeur
    }

    /// Le code en cours et le temps qu'il lui reste.
    pub fn code(&self) -> Option<(String, Duration)> {
        let c = self.code.lock().unwrap();
        let c = c.as_ref()?;
        Some((
            c.valeur.clone(),
            VIE_CODE
                .checked_sub(c.cree.elapsed())
                .filter(|r| !r.is_zero())?,
        ))
    }

    /// Échange un code valable contre le jeton d'un nouveau téléphone (`<id>.<secret>`).
    /// `remplace` : le même téléphone rescanne, son ancienne entrée s'en va.
    pub fn jumeler(
        &self,
        code: &str,
        nom: &str,
        remplace: Option<&str>,
    ) -> Result<String, &'static str> {
        {
            let mut c = self.code.lock().unwrap();
            let Some(courant) = c.as_mut() else {
                return Err("code_perime");
            };
            if courant.cree.elapsed() >= VIE_CODE {
                *c = None;
                return Err("code_perime");
            }
            // Comparer les empreintes : la durée de la comparaison n'apprend rien sur le code.
            if empreinte(&courant.valeur) != empreinte(code) {
                courant.essais += 1;
                if courant.essais >= ESSAIS_MAX {
                    *c = None;
                }
                return Err("code_faux");
            }
            *c = None;
        }
        let (id, secret) = (hasard(6), hasard(32));
        let appareil = Appareil {
            id: id.clone(),
            nom: nettoyer_nom(nom),
            empreinte: empreinte(&secret),
            ajoute_le: maintenant(),
            vu_le: maintenant(),
        };
        self.modifier(|c| {
            c.appareils.retain(|a| Some(a.id.as_str()) != remplace);
            c.appareils.push(appareil);
        })
        .map_err(|_| "ecriture")?;
        Ok(format!("{id}.{secret}"))
    }

    /// L'identifiant du téléphone si son jeton est bon.
    pub fn reconnaitre(&self, jeton: &str) -> Option<String> {
        let (id, secret) = jeton.split_once('.')?;
        let e = empreinte(secret);
        let c = self.contenu.lock().unwrap();
        c.appareils
            .iter()
            .find(|a| a.id == id && a.empreinte == e)
            .map(|a| a.id.clone())
    }

    pub fn connait(&self, id: &str) -> bool {
        let c = self.contenu.lock().unwrap();
        c.appareils.iter().any(|a| a.id == id)
    }

    /// Retire un téléphone : son jeton ne vaut plus rien et son flux se ferme aussitôt.
    pub fn retirer(&self, id: &str) -> Result<(), String> {
        self.modifier(|c| c.appareils.retain(|a| a.id != id))
    }

    pub fn appareils(&self) -> Vec<AppareilVu> {
        let connectes = self.connectes.lock().unwrap().clone();
        let c = self.contenu.lock().unwrap();
        c.appareils
            .iter()
            .map(|a| AppareilVu {
                id: a.id.clone(),
                nom: a.nom.clone(),
                ajoute_le: a.ajoute_le,
                vu_le: a.vu_le,
                connecte: connectes.contains_key(&a.id),
            })
            .collect()
    }

    /// À garder tant que le flux du téléphone est ouvert.
    pub(crate) fn presence(self: &std::sync::Arc<Self>, id: &str) -> Presence {
        *self
            .connectes
            .lock()
            .unwrap()
            .entry(id.to_owned())
            .or_default() += 1;
        self.signaler();
        Presence {
            registre: std::sync::Arc::clone(self),
            id: id.to_owned(),
        }
    }
}

pub(crate) struct Presence {
    registre: std::sync::Arc<Registre>,
    id: String,
}

impl Drop for Presence {
    fn drop(&mut self) {
        {
            let mut c = self.registre.connectes.lock().unwrap();
            if let Some(n) = c.get_mut(&self.id) {
                *n -= 1;
                if *n == 0 {
                    c.remove(&self.id);
                }
            }
        }
        // La date sert seulement à l'affichage : tant pis si le disque la refuse.
        let _ = self.registre.modifier(|c| {
            if let Some(a) = c.appareils.iter_mut().find(|a| a.id == self.id) {
                a.vu_le = maintenant();
            }
        });
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn registre(nom: &str) -> Registre {
        let d = std::env::temp_dir().join(format!("copilote-telephone-{}-{nom}", hasard(4)));
        Registre::ouvrir(d.join("telephone.json"))
    }

    #[test]
    fn eteint_par_defaut_et_un_code_ne_sert_qu_une_fois() {
        let r = registre("code");
        assert!(!r.actif());
        assert_eq!(r.jumeler("x", "a", None), Err("code_perime"));
        let code = r.nouveau_code();
        let jeton = r.jumeler(&code, "Pixel\n 9", None).unwrap();
        assert_eq!(r.jumeler(&code, "b", None), Err("code_perime"));
        assert!(r.reconnaitre(&jeton).is_some());
        assert!(r.reconnaitre(&format!("{jeton}0")).is_none());
        assert_eq!(r.appareils()[0].nom, "Pixel 9");
    }

    #[test]
    fn cinq_mauvais_essais_jettent_le_code() {
        let r = registre("essais");
        let code = r.nouveau_code();
        for _ in 0..ESSAIS_MAX {
            assert_eq!(r.jumeler("faux", "a", None), Err("code_faux"));
        }
        assert_eq!(r.jumeler(&code, "a", None), Err("code_perime"));
    }

    #[test]
    fn le_fichier_garde_les_telephones_mais_pas_leur_jeton() {
        let r = registre("fichier");
        let jeton = r.jumeler(&r.nouveau_code(), "A", None).unwrap();
        let texte = std::fs::read_to_string(&r.fichier).unwrap();
        assert!(!texte.contains(jeton.split_once('.').unwrap().1));
        let relu = Registre::ouvrir(r.fichier.clone());
        let id = relu.reconnaitre(&jeton).unwrap();
        // Rescanner avec le même téléphone ne crée pas de doublon.
        let nouveau = relu.jumeler(&relu.nouveau_code(), "A", Some(&id)).unwrap();
        assert_eq!(relu.appareils().len(), 1);
        assert!(relu.reconnaitre(&jeton).is_none());
        relu.retirer(&relu.reconnaitre(&nouveau).unwrap()).unwrap();
        assert!(relu.reconnaitre(&nouveau).is_none());
    }
}
