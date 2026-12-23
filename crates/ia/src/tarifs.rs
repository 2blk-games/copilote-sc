//! Modèles proposés et leurs prix, pour afficher le coût réel de chaque question.
//! Prix lus le 2026-12-22 et relus le 2026-12-23 sur https://platform.claude.com/docs/en/about-claude/pricing
//! (dollars par million de tokens). À relire quand la grille change.

use serde::{Deserialize, Serialize};

/// Recherche web : 10 $ les 1 000 recherches.
pub const PRIX_RECHERCHE_WEB_USD: f64 = 0.01;

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Modele {
    /// Claude Haiku 5.5 : le cran « économe », par défaut.
    #[default]
    Econome,
    /// Claude Sonnet 5.6.
    Equilibre,
    /// Claude Opus 5.6.
    Precis,
}

/// Au-delà de cette longueur de demande (cache compris), Haiku 5.5 a une grille plus chère.
const SEUIL_LONG_HAIKU: u64 = 100_000;

struct Tarif {
    entree: f64,
    sortie: f64,
    cache_ecrit: f64,
    cache_lu: f64,
}

impl Modele {
    pub fn id(self) -> &'static str {
        match self {
            Modele::Econome => "claude-haiku-5-5",
            Modele::Equilibre => "claude-sonnet-5-6",
            Modele::Precis => "claude-opus-5-6",
        }
    }

    pub fn nom(self) -> &'static str {
        match self {
            Modele::Econome => "Claude Haiku 5.5",
            Modele::Equilibre => "Claude Sonnet 5.6",
            Modele::Precis => "Claude Opus 5.6",
        }
    }

    fn tarif(self, longueur_demande: u64) -> Tarif {
        match self {
            Modele::Econome if longueur_demande > SEUIL_LONG_HAIKU => Tarif {
                entree: 0.50,
                sortie: 2.50,
                cache_ecrit: 0.625,
                cache_lu: 0.05,
            },
            Modele::Econome => Tarif {
                entree: 0.10,
                sortie: 0.50,
                cache_ecrit: 0.125,
                cache_lu: 0.01,
            },
            Modele::Equilibre => Tarif {
                entree: 2.0,
                sortie: 10.0,
                cache_ecrit: 2.5,
                cache_lu: 0.10,
            },
            Modele::Precis => Tarif {
                entree: 4.0,
                sortie: 20.0,
                cache_ecrit: 5.0,
                cache_lu: 0.20,
            },
        }
    }

    /// Prix d'un token de sortie, en dollars, pour une demande de cette longueur.
    pub fn prix_sortie_usd(self, longueur_demande: u64) -> f64 {
        self.tarif(longueur_demande).sortie / 1_000_000.0
    }

    /// Coût en dollars d'UN appel à l'API, recherches web comprises. La grille dépend de la
    /// longueur de chaque appel : on additionne des coûts, jamais des consommations.
    pub fn cout_usd(self, c: &Consommation) -> f64 {
        let t = self.tarif(c.demande());
        let tokens = c.entree as f64 * t.entree
            + c.sortie as f64 * t.sortie
            + c.cache_ecrit as f64 * t.cache_ecrit
            + c.cache_lu as f64 * t.cache_lu;
        tokens / 1_000_000.0 + c.recherches_web as f64 * PRIX_RECHERCHE_WEB_USD
    }
}

/// Décompte renvoyé par l'API, additionné sur tous les tours d'une question.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Consommation {
    pub entree: u64,
    pub sortie: u64,
    pub cache_ecrit: u64,
    pub cache_lu: u64,
    pub recherches_web: u64,
}

impl Consommation {
    /// Tokens de la demande, lus ou écrits en cache compris.
    pub fn demande(&self) -> u64 {
        self.entree + self.cache_ecrit + self.cache_lu
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn cout_d_une_question_avec_web() {
        let c = Consommation {
            entree: 25_000,
            sortie: 1_000,
            cache_ecrit: 0,
            cache_lu: 0,
            recherches_web: 2,
        };
        let opus = Modele::Precis.cout_usd(&c);
        assert!((opus - (0.10 + 0.02 + 0.02)).abs() < 1e-9, "{opus}");
        let haiku = Modele::Econome.cout_usd(&c);
        assert!((haiku - (0.0025 + 0.0005 + 0.02)).abs() < 1e-9, "{haiku}");
    }

    #[test]
    fn haiku_coute_plus_cher_au_dela_de_100_000_tokens() {
        let c = |entree, cache_lu| Consommation {
            entree,
            cache_lu,
            sortie: 1_000,
            ..Default::default()
        };
        let court = Modele::Econome.cout_usd(&c(100_000, 0));
        assert!((court - 0.0105).abs() < 1e-9, "{court}");
        let long = Modele::Econome.cout_usd(&c(1_000, 100_000));
        assert!((long - (0.0005 + 0.005 + 0.0025)).abs() < 1e-9, "{long}");
    }

    #[test]
    fn un_modele_inconnu_est_refuse() {
        assert!(serde_json::from_str::<Modele>("\"claude-futur\"").is_err());
    }

    #[test]
    fn le_cache_lu_coute_moins_que_l_entree() {
        let lu = Consommation {
            cache_lu: 1_000_000,
            ..Default::default()
        };
        let plein = Consommation {
            entree: 1_000_000,
            ..Default::default()
        };
        for m in [Modele::Econome, Modele::Equilibre, Modele::Precis] {
            assert!(m.cout_usd(&lu) * 9.0 < m.cout_usd(&plein));
        }
    }
}
