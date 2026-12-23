//! Dépense du mois en cours, gardée dans un petit fichier du dossier de données.
//! Aucune question ni réponse n'y est écrite : seulement des montants.

use std::path::Path;

use serde::{Deserialize, Serialize};

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Registre {
    /// Mois compté, « 2026-12 ».
    pub mois: String,
    pub depense_usd: f64,
    pub questions: u32,
}

impl Registre {
    pub fn lire(fichier: &Path) -> Self {
        std::fs::read_to_string(fichier)
            .ok()
            .and_then(|t| serde_json::from_str(&t).ok())
            .unwrap_or_default()
    }

    pub fn ecrire(&self, fichier: &Path) -> std::io::Result<()> {
        if let Some(d) = fichier.parent() {
            std::fs::create_dir_all(d)?;
        }
        let tmp = fichier.with_extension("json.tmp");
        std::fs::write(
            &tmp,
            serde_json::to_vec_pretty(self).expect("registre sérialisable"),
        )?;
        std::fs::rename(tmp, fichier)
    }

    /// Remet le compteur à zéro si le mois a changé.
    pub fn pour_le_mois(mut self, mois: &str) -> Self {
        if self.mois != mois {
            self = Self {
                mois: mois.to_string(),
                ..Self::default()
            };
        }
        self
    }

    pub fn ajouter(&mut self, cout_usd: f64) {
        self.depense_usd += cout_usd.max(0.0);
        self.questions += 1;
    }

    /// Corrige la dépense sans compter une question de plus (réservation, puis coût réel).
    pub fn corriger(&mut self, ecart_usd: f64) {
        self.depense_usd = (self.depense_usd + ecart_usd).max(0.0);
    }

    pub fn reste(&self, plafond_usd: f64) -> f64 {
        (plafond_usd - self.depense_usd).max(0.0)
    }
}

/// Le mois courant, heure du PC.
pub fn mois_courant() -> String {
    chrono::Local::now().format("%Y-%m").to_string()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn le_compteur_repart_a_zero_au_changement_de_mois() {
        let mut r = Registre::default().pour_le_mois("2026-12");
        r.ajouter(1.25);
        r.ajouter(0.5);
        assert_eq!(r.questions, 2);
        assert!((r.reste(5.0) - 3.25).abs() < 1e-9);
        assert_eq!(r.reste(1.0), 0.0);
        let r = r.pour_le_mois("2027-01");
        assert_eq!((r.depense_usd, r.questions), (0.0, 0));
    }

    #[test]
    fn aller_retour_sur_disque() {
        let f = std::env::temp_dir().join(format!("copilote-ia-{}.json", std::process::id()));
        let mut r = Registre::default().pour_le_mois("2026-12");
        r.ajouter(0.062);
        r.ecrire(&f).unwrap();
        assert_eq!(Registre::lire(&f), r);
        std::fs::remove_file(f).unwrap();
    }
}
