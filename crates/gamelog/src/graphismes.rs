//! Ce que le Game.log dit des graphismes : le matériel que le jeu a trouvé, l'image qu'il calcule, et
//! le bilan de performances qu'il écrit en quittant l'univers. Ces faits tiennent sur plusieurs
//! lignes : ils se lisent d'un coup dans le texte entier, pas ligne à ligne comme les règles.

use serde::Serialize;

#[derive(Clone, Debug, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Materiel {
    pub processeur: Option<String>,
    pub coeurs_logiques: Option<u32>,
    pub memoire_mo: Option<u32>,
    pub carte: Option<String>,
    pub vram_mo: Option<u32>,
    /// Une autre carte du PC, bien mieux dotée que celle que le jeu utilise (portable à deux puces).
    pub meilleure_carte: Option<String>,
    pub pilote: Option<String>,
    /// Le jeu tourne en Vulkan (sinon DirectX 11).
    pub vulkan: bool,
    pub largeur: Option<u32>,
    pub hauteur: Option<u32>,
    pub hz: Option<f64>,
    /// `Borderless`, `Fullscreen`, `Windowed`, tel que le jeu l'écrit.
    pub mode_fenetre: Option<String>,
    /// Taille de l'image calculée avant agrandissement.
    pub rendu: Option<(u32, u32)>,
    pub hdr: Option<bool>,
    pub dlss_disponible: bool,
    /// DLSS a démarré au moins une fois dans cette partie.
    pub dlss_demarre: bool,
}

/// Les tranches de durée d'une image dans un bilan : moins de 16, 20, 25, 30, 35, 40, 45, 50 ms, plus.
pub const TRANCHES: usize = 9;

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BilanImages {
    pub ts_ms: i64,
    pub version: Option<String>,
    pub images: u64,
    pub duree_s: u64,
    pub images_s: f64,
    pub image_ms: f64,
    /// Fil principal du processeur.
    pub principal_ms: f64,
    /// `None` quand le jeu écrit une valeur absurde.
    pub carte_ms: Option<f64>,
    /// Part des images par tranche de durée, en pourcentage.
    pub tranches: Vec<f64>,
    pub memoire_max_mo: Option<u32>,
}

#[derive(Clone, Debug, Default, PartialEq)]
pub struct Lecture {
    pub materiel: Materiel,
    pub bilans: Vec<BilanImages>,
}

/// Une partie plus courte est surtout du chargement : son bilan ne dit rien du jeu.
const DUREE_MIN_S: u64 = 120;

fn apres<'a>(ligne: &'a str, marque: &str) -> Option<&'a str> {
    ligne.split_once(marque).map(|(_, r)| r.trim())
}

fn nombre<T: std::str::FromStr>(texte: &str) -> Option<T> {
    let fin = texte
        .find(|c: char| !c.is_ascii_digit() && c != '.')
        .unwrap_or(texte.len());
    texte[..fin].trim_end_matches('.').parse().ok()
}

fn taille(texte: &str) -> Option<(u32, u32)> {
    let (l, h) = texte.split_once('x')?;
    Some((l.trim().parse().ok()?, nombre(h)?))
}

/// « 62.9 FPS (15.9 ms)|72.2%| … » → images par seconde, durée, parts.
fn mesure(ligne: &str) -> Option<(f64, f64, Vec<f64>)> {
    let mut morceaux = apres(ligne, ":")?.split('|');
    let (ips, ms) = morceaux.next()?.split_once("FPS (")?;
    Some((
        ips.trim().parse().ok()?,
        nombre(ms.trim())?,
        morceaux
            .filter_map(|p| p.trim().trim_end_matches('%').trim().parse().ok())
            .collect(),
    ))
}

fn corps(ligne: &str) -> &str {
    // Le texte après « <2026-12-24T14:01:44.181Z> », sans quoi « : » tomberait dans l'heure.
    ligne
        .strip_prefix('<')
        .and_then(|l| l.split_once("> "))
        .map_or(ligne, |(_, r)| r)
}

/// Lit tout le texte d'un journal. Ce qui manque reste vide, rien n'est inventé.
pub fn lire(texte: &str) -> Lecture {
    let mut m = Materiel::default();
    let mut bilans = Vec::new();
    let mut version = None;
    // Les cartes annoncées : (nom, mémoire).
    let mut cartes: Vec<(String, Option<u32>)> = Vec::new();
    let mut bilan: Option<BilanImages> = None;

    for ligne in texte.lines() {
        let c = corps(ligne);
        if let Some(b) = bilan.as_mut() {
            if c.starts_with("Frames ") {
                b.images = apres(c, ":").and_then(nombre).unwrap_or(0);
            } else if c.starts_with("Memory (Committed)") {
                b.memoire_max_mo = apres(c, "Max").and_then(nombre::<f64>).map(|x| x as u32);
            } else if c.starts_with("CPU (MainThread)") {
                b.principal_ms = mesure(c).map_or(0.0, |x| x.1);
            } else if c.starts_with("CPU (WholeFrame)") {
                if let Some((ips, ms, parts)) = mesure(c) {
                    (b.images_s, b.image_ms, b.tranches) = (ips, ms, parts);
                }
            } else if c.starts_with("GPU ") {
                // Dernière ligne du bilan. Le jeu y met parfois « 0.0 FPS (38124084.3 ms) ».
                b.carte_ms = mesure(c)
                    .filter(|(ips, ms, _)| *ips > 0.0 && *ms > 0.0 && *ms < 1000.0)
                    .map(|x| x.1);
                b.duree_s = (b.images as f64 * b.image_ms / 1000.0) as u64;
                let complet = b.tranches.len() == TRANCHES && b.principal_ms > 0.0;
                if complet && b.duree_s >= DUREE_MIN_S {
                    bilans.extend(bilan.take());
                }
                bilan = None;
            }
            continue;
        }
        if c.starts_with("=== Level Profile Statistics") {
            bilan = Some(BilanImages {
                ts_ms: crate::regles::horodatage(ligne),
                version: version.clone(),
                images: 0,
                duree_s: 0,
                images_s: 0.0,
                image_ms: 0.0,
                principal_ms: 0.0,
                carte_ms: None,
                tranches: Vec::new(),
                memoire_max_mo: None,
            });
        } else if let Some(r) = c.strip_prefix("FileVersion: ") {
            version = Some(r.trim().to_owned());
        } else if let Some(r) = c.strip_prefix("Host CPU: ") {
            m.processeur = Some(r.trim().to_owned());
        } else if let Some(r) = c.strip_prefix("Logical CPU Count: ") {
            m.coeurs_logiques = nombre(r);
        } else if c.contains("MB physical memory installed") {
            m.memoire_mo = nombre(c);
        } else if let Some((nom, _)) = c
            .strip_prefix("- ")
            .and_then(|r| r.split_once(" (vendor = "))
        {
            cartes.push((nom.trim().to_owned(), None));
        } else if let Some(r) = c.trim_start().strip_prefix("- Dedicated video memory: ") {
            if let Some(carte) = cartes.last_mut() {
                carte.1 = nombre(r);
            }
        } else if let Some(r) = apres(c, "Chosen Vulkan GPU Device (") {
            m.vulkan = true;
            if let Some((nom, reste)) = r.split_once(") Driver Version (") {
                m.carte = Some(nom.to_owned());
                m.pilote = reste.split(')').next().map(court);
            }
        } else if let Some(r) = c.strip_prefix("Change resolution: ") {
            if let Some((l, h)) = taille(r) {
                (m.largeur, m.hauteur) = (Some(l), Some(h));
            }
            if let Some(p) = apres(r, "(") {
                m.mode_fenetre = p.split([' ', ')']).next().map(str::to_owned);
                m.hz = apres(p, " at ").and_then(nombre);
            }
        } else if c.starts_with("Reallocating render resources") {
            m.rendu = apres(c, "(").and_then(taille);
        } else if c.contains("active HDR display") {
            m.hdr = Some(!c.contains("no active HDR display"));
        } else if c.starts_with("GPU: DLSS Support = Available") {
            m.dlss_disponible = true;
        } else if c.starts_with("DLSS initialized successfully") {
            m.dlss_demarre = true;
        }
    }
    // En DirectX, le jeu ne nomme pas la carte retenue : on prend celle qui a le plus de mémoire.
    let mieux_dotee = cartes.iter().max_by_key(|(_, v)| *v);
    let carte = match &m.carte {
        // Vulkan et Windows n'écrivent pas toujours le même nom : à défaut, la seule carte qui a de la mémoire.
        Some(nom) => cartes.iter().find(|(n, _)| n == nom).or_else(|| {
            let mut avec = cartes.iter().filter(|(_, v)| v.is_some_and(|v| v > 0));
            avec.next().filter(|_| avec.next().is_none())
        }),
        None => mieux_dotee,
    };
    if let Some((nom, vram)) = carte {
        m.vram_mo = *vram;
        m.carte.get_or_insert_with(|| nom.clone());
        m.meilleure_carte = mieux_dotee
            .filter(|(n, v)| n != nom && v.unwrap_or(0) > 2 * vram.unwrap_or(0))
            .map(|(n, _)| n.clone());
    }
    Lecture {
        materiel: m,
        bilans,
    }
}

/// « 621.47.0.0 » → « 621.47 ».
fn court(version: &str) -> String {
    let mut v = version;
    while let Some(r) = v.strip_suffix(".0") {
        v = r;
    }
    v.to_owned()
}
