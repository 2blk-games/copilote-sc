//! Hors de Windows : rien à lire, l'app ne sert qu'à se compiler et à se tester.

use super::{Evenement, Reglage};

pub struct Lecteur;

impl Lecteur {
    pub fn demarrer(_: impl Fn(Evenement) + Send + 'static) -> Result<Self, String> {
        Ok(Self)
    }
    pub fn regler(&self, _: Reglage) -> Result<(), String> {
        Ok(())
    }
}
