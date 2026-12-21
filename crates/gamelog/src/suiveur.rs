//! Lecture continue du Game.log : on ne relit que ce qui a été ajouté.

use std::fs::File;
use std::io::{self, Read, Seek, SeekFrom};
use std::path::{Path, PathBuf};

use crate::{analyser_ligne, LigneLue};

/// Taille de l'en-tête gardé pour reconnaître qu'un nouveau fichier a remplacé l'ancien.
const SIGNATURE: usize = 64;
/// Plafond d'une lecture : au premier passage sur un gros journal, on lit par tranches.
const TRANCHE_MAX: u64 = 8 * 1024 * 1024;

/// Suit un fichier Game.log. Le jeu le recrée à chaque lancement (l'ancien part dans
/// `logbackups`) : le suiveur le voit (taille plus petite ou en-tête différent) et repart du début.
#[derive(Debug)]
pub struct Suiveur {
    chemin: PathBuf,
    position: u64,
    reste: Vec<u8>,
    signature: Vec<u8>,
}

impl Suiveur {
    /// `depuis_le_debut` : relire tout le fichier existant (sinon on part de la fin actuelle).
    pub fn nouveau(chemin: impl Into<PathBuf>, depuis_le_debut: bool) -> Self {
        let chemin = chemin.into();
        let mut s = Self {
            chemin,
            position: 0,
            reste: Vec::new(),
            signature: Vec::new(),
        };
        if !depuis_le_debut {
            if let Ok(meta) = std::fs::metadata(&s.chemin) {
                s.position = meta.len();
                s.signature = lire_signature(&s.chemin).unwrap_or_default();
            }
        }
        s
    }

    pub fn chemin(&self) -> &Path {
        &self.chemin
    }

    /// Lit ce qui a été ajouté depuis le dernier appel et renvoie les lignes reconnues.
    /// Une ligne pas encore terminée (le jeu est en train de l'écrire) attend l'appel suivant.
    /// Renvoie `Ok(vec![])` si rien n'a changé ; une erreur si le fichier est absent.
    pub fn lire_nouveau(&mut self) -> io::Result<Vec<LigneLue>> {
        let mut fichier = File::open(&self.chemin)?;
        let taille = fichier.metadata()?.len();

        let signature = lire_signature_de(&mut fichier)?;
        let remplace = taille < self.position
            || (!self.signature.is_empty()
                && signature.len() >= self.signature.len()
                && signature[..self.signature.len()] != self.signature[..]);
        if remplace {
            self.position = 0;
            self.reste.clear();
        }
        self.signature = signature;

        if taille == self.position {
            return Ok(Vec::new());
        }
        let a_lire = (taille - self.position).min(TRANCHE_MAX);
        fichier.seek(SeekFrom::Start(self.position))?;
        let mut tampon = Vec::with_capacity(a_lire as usize + self.reste.len());
        tampon.append(&mut self.reste);
        fichier.take(a_lire).read_to_end(&mut tampon)?;
        self.position += a_lire;

        // Garde la dernière ligne incomplète pour la prochaine fois.
        let fin = tampon
            .iter()
            .rposition(|&b| b == b'\n')
            .map_or(0, |i| i + 1);
        self.reste = tampon.split_off(fin);

        let texte = String::from_utf8_lossy(&tampon);
        Ok(texte.lines().filter_map(analyser_ligne).collect())
    }

    /// Vrai s'il reste des octets à lire (premier passage sur un gros fichier).
    pub fn en_retard(&self) -> bool {
        std::fs::metadata(&self.chemin).is_ok_and(|m| m.len() > self.position)
    }
}

fn lire_signature(chemin: &Path) -> io::Result<Vec<u8>> {
    lire_signature_de(&mut File::open(chemin)?)
}

fn lire_signature_de(fichier: &mut File) -> io::Result<Vec<u8>> {
    let mut sig = vec![0; SIGNATURE];
    fichier.seek(SeekFrom::Start(0))?;
    let n = fichier.read(&mut sig)?;
    sig.truncate(n);
    Ok(sig)
}

/// Lit d'un coup un ancien journal (dossier `logbackups`) et renvoie ses lignes reconnues.
pub fn lire_fichier_entier(chemin: &Path) -> io::Result<Vec<LigneLue>> {
    let octets = std::fs::read(chemin)?;
    Ok(String::from_utf8_lossy(&octets)
        .lines()
        .filter_map(analyser_ligne)
        .collect())
}
