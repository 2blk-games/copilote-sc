//! Boutons de sticks pendant le jeu (ADR 0031). Le joueur choisit quelques boutons ; l'app les lit
//! elle-même, sans toucher au profil Joystick Gremlin ni aux commandes du jeu, et n'envoie rien.
//! Ici, ce qu'un relevé de boutons veut dire (appui bref, long, tenu) : pur, se teste partout. La
//! lecture de Windows est dans `manettes_windows.rs`.

use std::collections::{BTreeSet, HashMap};
use std::time::{Duration, Instant};

#[cfg(windows)]
#[path = "manettes_windows.rs"]
mod lecture;
#[cfg(not(windows))]
#[path = "manettes_ailleurs.rs"]
mod lecture;

pub use lecture::Lecteur;

/// Au-delà, un appui est long.
pub const LONG: Duration = Duration::from_millis(500);

/// Un bouton d'une manette, écrit comme dans les commandes du jeu : `js2_button67` est le bouton 67 de
/// vJoy 2. Un stick lu sans vJoy porte ses numéros USB : `044f0422_button5`.
#[derive(Clone, Debug, PartialEq, Eq, Hash)]
pub struct Bouton {
    pub manette: String,
    pub numero: u16,
}

impl Bouton {
    pub fn lire(texte: &str) -> Option<Self> {
        let (manette, numero) = texte.split_once("_button")?;
        let propre = !manette.is_empty()
            && manette
                .bytes()
                .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == b'-');
        let numero = numero.parse().ok().filter(|n| *n > 0)?;
        propre.then(|| Self {
            manette: manette.to_owned(),
            numero,
        })
    }
}

impl std::fmt::Display for Bouton {
    fn fmt(&self, f: &mut std::fmt::Formatter) -> std::fmt::Result {
        write!(f, "{}_button{}", self.manette, self.numero)
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Geste {
    /// Part à l'appui ; au relâchement si le même bouton a aussi un appui long.
    Court,
    /// Part après `LONG`, bouton toujours enfoncé.
    Long,
    /// Suit le bouton : enfoncé, puis relâché.
    Tenu,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Choix {
    pub id: String,
    pub bouton: Bouton,
    pub geste: Geste,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Evenement {
    /// Un appui bref ou long, d'après l'identifiant du choix.
    Appui(String),
    /// Un bouton à tenir vient d'être enfoncé (vrai) ou relâché.
    Tenu(String, bool),
    /// Pendant le réglage : le bouton que le joueur vient de presser.
    Choisi(Bouton),
}

/// Ce que l'app attend des sticks. `capture` : le joueur choisit un bouton, les raccourcis se taisent.
#[derive(Clone, Default)]
pub struct Reglage {
    pub choix: Vec<Choix>,
    pub capture: bool,
}

/// Suit les boutons d'un relevé à l'autre.
#[derive(Default)]
pub struct Suivi {
    reglage: Reglage,
    bas: HashMap<String, BTreeSet<u16>>,
    /// Boutons à appui long, encore enfoncés, et depuis quand.
    attentes: Vec<(Bouton, Instant)>,
    /// Identifiants des boutons à tenir dont l'appui a été annoncé.
    tenus: Vec<(String, Bouton)>,
    /// Boutons pressés depuis le début du réglage.
    presses: Vec<Bouton>,
}

impl Suivi {
    /// Change les boutons suivis. Un bouton tenu est relâché : personne ne doit rester à l'attendre.
    pub fn regler(&mut self, reglage: Reglage) -> Vec<Evenement> {
        self.reglage = reglage;
        self.attentes.clear();
        self.presses.clear();
        self.tenus
            .drain(..)
            .map(|(id, _)| Evenement::Tenu(id, false))
            .collect()
    }

    /// Rien à lire : aucun bouton choisi, aucun réglage en cours.
    pub fn inutile(&self) -> bool {
        !self.reglage.capture && self.reglage.choix.is_empty()
    }

    /// Les boutons enfoncés d'une manette, à cet instant.
    pub fn relever(
        &mut self,
        manette: &str,
        boutons: BTreeSet<u16>,
        maintenant: Instant,
    ) -> Vec<Evenement> {
        let avant = self
            .bas
            .insert(manette.to_owned(), boutons.clone())
            .unwrap_or_default();
        let bouton = |n: &u16| Bouton {
            manette: manette.to_owned(),
            numero: *n,
        };
        let mut sortie = Vec::new();
        for b in avant.difference(&boutons).map(bouton) {
            self.relacher(&b, maintenant, &mut sortie);
        }
        for b in boutons.difference(&avant).map(bouton) {
            self.presser(b, maintenant, &mut sortie);
        }
        sortie
    }

    fn presser(&mut self, b: Bouton, maintenant: Instant, sortie: &mut Vec<Evenement>) {
        if self.reglage.capture {
            self.presses.push(b);
            return;
        }
        let long = self.a(&b, Geste::Long).is_some();
        for c in self.reglage.choix.iter().filter(|c| c.bouton == b) {
            match c.geste {
                Geste::Tenu => {
                    self.tenus.push((c.id.clone(), b.clone()));
                    sortie.push(Evenement::Tenu(c.id.clone(), true));
                }
                Geste::Court if !long => sortie.push(Evenement::Appui(c.id.clone())),
                Geste::Court | Geste::Long => {}
            }
        }
        if long {
            self.attentes.push((b, maintenant));
        }
    }

    fn relacher(&mut self, b: &Bouton, maintenant: Instant, sortie: &mut Vec<Evenement>) {
        // Le premier relâché est le bouton voulu : un levier tenu avec lui l'est après.
        if self.reglage.capture && self.presses.contains(b) {
            self.presses.clear();
            sortie.push(Evenement::Choisi(b.clone()));
        }
        self.lever(b, sortie);
        if let Some(i) = self.attentes.iter().position(|(a, _)| a == b) {
            let (_, depuis) = self.attentes.remove(i);
            let geste = if maintenant.duration_since(depuis) < LONG {
                Geste::Court
            } else {
                Geste::Long
            };
            sortie.extend(self.a(b, geste).map(Evenement::Appui));
        }
    }

    /// Annonce le relâchement des choix tenus par ce bouton.
    fn lever(&mut self, b: &Bouton, sortie: &mut Vec<Evenement>) {
        self.tenus.retain(|(id, tenu)| {
            if tenu == b {
                sortie.push(Evenement::Tenu(id.clone(), false));
            }
            tenu != b
        });
    }

    fn a(&self, b: &Bouton, geste: Geste) -> Option<String> {
        let c = &self.reglage.choix;
        c.iter()
            .find(|c| c.geste == geste && c.bouton == *b)
            .map(|c| c.id.clone())
    }

    /// Quand rappeler `tic` : au prochain appui qui deviendra long.
    pub fn echeance(&self) -> Option<Instant> {
        self.attentes.iter().map(|(_, t)| *t + LONG).min()
    }

    /// Les appuis devenus longs.
    pub fn tic(&mut self, maintenant: Instant) -> Vec<Evenement> {
        let (murs, reste) = std::mem::take(&mut self.attentes)
            .into_iter()
            .partition(|(_, t)| maintenant.duration_since(*t) >= LONG);
        self.attentes = reste;
        let murs: Vec<(Bouton, Instant)> = murs;
        murs.iter()
            .filter_map(|(b, _)| self.a(b, Geste::Long))
            .map(Evenement::Appui)
            .collect()
    }

    /// La manette n'est plus là : ses boutons tenus sont relâchés, ses appuis en cours oubliés.
    pub fn debrancher(&mut self, manette: &str) -> Vec<Evenement> {
        let mut sortie = Vec::new();
        self.attentes.retain(|(b, _)| b.manette != manette);
        self.presses.retain(|b| b.manette != manette);
        for n in self.bas.remove(manette).unwrap_or_default() {
            let b = Bouton {
                manette: manette.to_owned(),
                numero: n,
            };
            self.lever(&b, &mut sortie);
        }
        sortie
    }
}

/// Nomme les manettes d'après (chemin de Windows, fabricant, produit), dans le même ordre. Les vJoy
/// d'abord : le jeu les compte dans l'ordre de leur chemin (`…&Col01…`, `…&Col02…`).
pub fn nommer(manettes: &[(String, u32, u32)]) -> Vec<String> {
    let mut rangs: Vec<usize> = (0..manettes.len()).collect();
    rangs.sort_by_key(|i| manettes[*i].0.to_lowercase());
    let mut noms = vec![String::new(); manettes.len()];
    let mut vus: HashMap<String, usize> = HashMap::new();
    for i in rangs {
        let (_, fabricant, produit) = manettes[i];
        let vjoy = (fabricant, produit) == (0x1234, 0xBEAD);
        let base = if vjoy {
            "js".to_owned()
        } else {
            format!("{fabricant:04x}{produit:04x}")
        };
        let n = vus.entry(base.clone()).or_default();
        *n += 1;
        noms[i] = match (vjoy, *n) {
            (true, n) => format!("js{n}"),
            (false, 1) => base,
            (false, n) => format!("{base}-{n}"),
        };
    }
    noms
}

#[cfg(test)]
mod tests {
    use super::*;

    fn choix(id: &str, bouton: &str, geste: Geste) -> Choix {
        Choix {
            id: id.into(),
            bouton: Bouton::lire(bouton).unwrap(),
            geste,
        }
    }
    fn suivi(choix: Vec<Choix>) -> Suivi {
        let mut s = Suivi::default();
        s.regler(Reglage {
            choix,
            capture: false,
        });
        s
    }
    fn js2(s: &mut Suivi, boutons: &[u16], t: Instant) -> Vec<Evenement> {
        s.relever("js2", boutons.iter().copied().collect(), t)
    }
    fn appui(id: &str) -> Vec<Evenement> {
        vec![Evenement::Appui(id.into())]
    }
    fn tenu(id: &str, bas: bool) -> Vec<Evenement> {
        vec![Evenement::Tenu(id.into(), bas)]
    }

    #[test]
    fn un_appui_part_une_fois_et_seulement_sur_la_bonne_manette() {
        let (mut s, t) = (
            suivi(vec![choix("trading", "js2_button67", Geste::Court)]),
            Instant::now(),
        );
        assert!(s.relever("js1", [67].into(), t).is_empty());
        assert!(js2(&mut s, &[3], t).is_empty());
        assert_eq!(js2(&mut s, &[3, 67], t), appui("trading"));
        assert!(js2(&mut s, &[67], t).is_empty());
        assert!(js2(&mut s, &[], t).is_empty());
        assert_eq!(js2(&mut s, &[67], t), appui("trading"));
    }

    #[test]
    fn bref_et_long_sur_le_meme_bouton() {
        let t = Instant::now();
        let mut s = suivi(vec![
            choix("hud", "js2_button42", Geste::Court),
            choix("copilote", "js2_button42", Geste::Long),
        ]);
        assert!(js2(&mut s, &[42], t).is_empty());
        assert_eq!(s.echeance(), Some(t + LONG));
        assert!(s.tic(t + LONG / 2).is_empty());
        assert_eq!(js2(&mut s, &[], t + LONG / 2), appui("hud"));
        assert_eq!(s.echeance(), None);

        assert!(js2(&mut s, &[42], t).is_empty());
        assert_eq!(s.tic(t + LONG), appui("copilote"));
        assert!(js2(&mut s, &[], t + LONG * 2).is_empty(), "déjà parti");

        // Le réveil est en retard : l'appui long part au relâchement.
        assert!(js2(&mut s, &[42], t).is_empty());
        assert_eq!(js2(&mut s, &[], t + LONG), appui("copilote"));
    }

    #[test]
    fn un_bouton_tenu_est_toujours_relache() {
        let t = Instant::now();
        let parler = || vec![choix("parler", "js1_button89", Geste::Tenu)];
        let mut s = suivi(parler());
        assert_eq!(s.relever("js1", [89].into(), t), tenu("parler", true));
        assert!(s.relever("js1", [89, 90].into(), t).is_empty());
        assert_eq!(s.relever("js1", [].into(), t), tenu("parler", false));

        s.relever("js1", [89].into(), t);
        assert!(s.debrancher("js2").is_empty());
        assert_eq!(s.debrancher("js1"), tenu("parler", false));
        assert!(s.debrancher("js1").is_empty());

        s.relever("js1", [89].into(), t);
        assert_eq!(s.regler(Reglage::default()), tenu("parler", false));
        assert!(s.inutile());
    }

    #[test]
    fn le_reglage_retient_le_premier_bouton_relache() {
        let t = Instant::now();
        let mut s = suivi(vec![choix("trading", "js2_button67", Geste::Court)]);
        js2(&mut s, &[1], t);
        s.regler(Reglage {
            choix: vec![choix("trading", "js2_button67", Geste::Court)],
            capture: true,
        });
        assert!(js2(&mut s, &[], t).is_empty(), "tenu depuis avant");
        assert!(s.relever("js1", [5].into(), t).is_empty(), "levier tenu");
        assert!(js2(&mut s, &[67], t).is_empty());
        assert_eq!(
            js2(&mut s, &[], t),
            [Evenement::Choisi(Bouton::lire("js2_button67").unwrap())]
        );
        assert!(s.relever("js1", [].into(), t).is_empty());
    }

    #[test]
    fn les_vjoy_suivent_l_ordre_de_leur_chemin() {
        // Chemins relevés sur un vrai PC le 27/12/2026 : Windows donne vJoy 2 en premier.
        let vjoy = |c: &str| (format!(r"\\?\HID#HIDCLASS&{c}#1&2d595ca7"), 0x1234, 0xBEAD);
        let stick = |c: &str| (format!(r"\\?\HID#VID_044F&PID_0422#{c}"), 0x044F, 0x0422);
        assert_eq!(
            nommer(&[stick("b"), vjoy("Col02"), vjoy("Col01"), stick("a")]),
            ["044f0422-2", "js2", "js1", "044f0422"]
        );
    }

    #[test]
    fn ecritures() {
        for t in ["js2_button67", "044f0422-2_button5"] {
            assert_eq!(Bouton::lire(t).unwrap().to_string(), t);
        }
        for t in [
            "",
            "js2_x",
            "js2_button",
            "js2_button0",
            "_button4",
            "JS 2_button4",
        ] {
            assert_eq!(Bouton::lire(t), None, "{t}");
        }
    }
}
