//! Où sont les systèmes d'un vaisseau : le jeu nomme chaque emplacement (`hardpoint_thruster_main_left`,
//! `hardpoint_power_plant_01`…). La télémétrie, elle, ne parle que de systèmes entiers (« propulseurs »,
//! « armes ») : on garde donc un numéro de système par sommet et la place de chaque emplacement, rien de plus.

use crate::{indice, M4, PROFONDEUR};
use serde_json::{json, Value};

/// Les noms sont ceux des alarmes de la télémétrie ; le numéro d'un système est son rang plus un.
/// L'interface a la même liste (`app/src/lib/zonesModele.ts`).
pub const SYSTEMES: [&str; 7] = ["thr", "wpn", "shld", "pwr", "cool", "qdrv", "radr"];
/// Ce que les noms d'emplacement contiennent, dans l'ordre de `SYSTEMES`.
const MOTS: [&[&str]; 7] = [
    &["thruster"],
    &["weapon", "turret", "mountedgun"],
    &["shield_generator"],
    &["power_plant", "powerplant"],
    &["cooler"],
    &["quantum_drive"],
    &["radar"],
];
/// Emplacements qui portent un de ces mots sans être le système : écrans, sièges, râteliers, réservoirs, et la
/// nacelle entière qui porte les propulseurs.
const ECARTES: [&str; 13] = [
    "controller",
    "seat",
    "rack",
    "helper",
    "screen",
    "fuel",
    "pool",
    "module",
    "locker",
    "cockpit",
    "copilot",
    "radar_turret",
    "interdiction",
];
/// Deux emplacements d'un même système plus proches que ça (en mètres) sont le même, nommé deux fois.
const DOUBLON_M: f32 = 0.6;

struct Repere {
    systeme: u8,
    place: [f32; 3],
    /// Les bornes de ce qui se voit à cet emplacement ; None pour un composant sans forme dans le modèle.
    bornes: Option<([f32; 3], [f32; 3])>,
}

/// Les emplacements d'un modèle, et celui dont dépend chaque pièce.
pub struct Reperes {
    reperes: Vec<Repere>,
    de_la_piece: Vec<Option<usize>>,
}

fn classer(nom: &str) -> Option<u8> {
    let n = nom.to_lowercase();
    if !n.contains("hardpoint") || ECARTES.iter().any(|m| n.contains(m)) {
        return None;
    }
    let rang = MOTS.iter().position(|m| m.iter().any(|m| n.contains(m)))?;
    u8::try_from(rang + 1).ok()
}

impl Reperes {
    pub fn lire(json: &Value, places: &[Option<M4>]) -> Self {
        let noeuds = json["nodes"].as_array().map_or(&[][..], Vec::as_slice);
        let mut parents = vec![None; noeuds.len()];
        for (i, n) in noeuds.iter().enumerate() {
            for e in n["children"].as_array().into_iter().flatten() {
                if let Some(p) = indice(e).and_then(|e| parents.get_mut(e)) {
                    *p = Some(i);
                }
            }
        }
        let mut reperes: Vec<Repere> = Vec::new();
        let mut rangs: Vec<Option<usize>> = vec![None; noeuds.len()];
        let de_la_piece = (0..noeuds.len())
            .map(|i| {
                // L'emplacement le plus haut l'emporte : l'arme d'une tourelle compte avec sa tourelle.
                let mut porteur = None;
                let mut n = Some(i);
                for _ in 0..PROFONDEUR {
                    let Some(k) = n else { break };
                    let nom = noeuds[k]["name"].as_str().unwrap_or("");
                    // Un rayon tracteur est monté comme une arme, mais n'en est pas une.
                    if nom.to_lowercase().contains("tractor") {
                        return None;
                    }
                    porteur = classer(nom).map(|s| (k, s)).or(porteur);
                    n = parents[k];
                }
                let (k, systeme) = porteur?;
                if rangs[k].is_none() {
                    let m = places.get(k).copied().flatten()?;
                    rangs[k] = Some(reperes.len());
                    reperes.push(Repere {
                        systeme,
                        place: [m[12], m[13], m[14]],
                        bornes: None,
                    });
                }
                rangs[k]
            })
            .collect();
        Self {
            reperes,
            de_la_piece,
        }
    }

    /// Le numéro du système dont fait partie une pièce, 0 pour la coque.
    pub fn systeme(&self, piece: usize) -> u8 {
        self.de_la_piece
            .get(piece)
            .copied()
            .flatten()
            .map_or(0, |r| self.reperes[r].systeme)
    }

    /// Compte un sommet dans l'emplacement de sa pièce.
    pub fn agrandir(&mut self, piece: usize, p: [f32; 3]) {
        if let Some(r) = self.de_la_piece.get(piece).copied().flatten() {
            let (min, max) = self.reperes[r].bornes.get_or_insert((p, p));
            for k in 0..3 {
                min[k] = min[k].min(p[k]);
                max[k] = max[k].max(p[k]);
            }
        }
    }

    /// Les emplacements, au milieu de ce qui s'y voit, avec leur taille (0 : rien à voir dans le modèle).
    pub fn json(&self) -> Value {
        let mut gardes: Vec<(u8, [f32; 3], f32)> = Vec::new();
        for r in &self.reperes {
            let (place, taille) = r.bornes.map_or((r.place, 0.), |(a, b)| {
                (
                    std::array::from_fn(|k| (a[k] + b[k]) / 2.),
                    (0..3).map(|k| b[k] - a[k]).fold(0., f32::max),
                )
            });
            let distance = |p: &[f32; 3]| (0..3).map(|k| (p[k] - place[k]).powi(2)).sum::<f32>();
            let double = gardes
                .iter()
                .any(|(s, p, _)| *s == r.systeme && distance(p).sqrt() < DOUBLON_M);
            // Un emplacement d'arme ou de propulseur resté vide n'est pas une pièce du vaisseau.
            let vide = r.systeme <= 2 && r.bornes.is_none();
            if !double && !vide {
                gardes.push((r.systeme, place, taille));
            }
        }
        gardes
            .iter()
            .map(|(s, p, t)| json!({ "systeme": SYSTEMES[usize::from(*s) - 1], "place": p, "taille": t }))
            .collect()
    }
}
