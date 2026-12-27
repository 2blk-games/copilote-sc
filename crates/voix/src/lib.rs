//! Les modèles de voix (ADR 0032). L'app n'en contient aucun : le joueur les télécharge d'un clic, une
//! fois, et ils restent sur son PC. Chaque adresse vise un fichier précis, gardé seulement si son
//! empreinte est celle attendue.

use std::fs::{self, File};
use std::io::{self, Read, Write};
use std::path::{Path, PathBuf};
use std::time::Duration;

use serde::Serialize;
use sha2::{Digest, Sha256};

pub struct Modele {
    pub id: &'static str,
    /// Dossier où il est rangé. Change avec la version du modèle.
    pub dossier: &'static str,
    source: &'static str,
    /// Octets de l'archive.
    pub taille: u64,
    empreinte: &'static str,
    /// Les seuls fichiers gardés de l'archive.
    fichiers: &'static [&'static str],
}

/// Adresses et empreintes relevées le 27/12/2026 sur les versions publiées de sherpa-onnx (k2-fsa).
pub const MODELES: [Modele; 2] = [
    // Supertonic 3, dix voix, français compris. Code MIT, modèle sous OpenRAIL-M.
    Modele {
        id: "voix",
        dossier: "supertonic-3-int8-2026-05-11",
        source: "https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/sherpa-onnx-supertonic-3-tts-int8-2026-05-11.tar.bz2",
        taille: 128_774_318,
        empreinte: "82fa96f91c4ef8abaae3a14a3f4153facf88bed821d1f7331cec2700f432c427",
        fichiers: &[
            "LICENSE",
            "duration_predictor.int8.onnx",
            "text_encoder.int8.onnx",
            "tts.json",
            "unicode_indexer.bin",
            "vector_estimator.int8.onnx",
            "vocoder.int8.onnx",
            "voice.bin",
        ],
    },
    // Parakeet TDT 0.6b v3, de NVIDIA. CC-BY-4.0.
    Modele {
        id: "ecoute",
        dossier: "parakeet-tdt-0.6b-v3-int8",
        source: "https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/sherpa-onnx-nemo-parakeet-tdt-0.6b-v3-int8.tar.bz2",
        taille: 488_140_948,
        empreinte: "45894326b0394a80b928be7f80dad937e94275acd0ebbd8de356c95f4d539f9d",
        fichiers: &[
            "encoder.int8.onnx",
            "encoder.int8.weights",
            "decoder.int8.onnx",
            "joiner.int8.onnx",
            "tokens.txt",
        ],
    },
];

pub fn modele(id: &str) -> Option<&'static Modele> {
    MODELES.iter().find(|m| m.id == id)
}

fn racine(donnees: &Path) -> PathBuf {
    donnees.join("modeles").join("voix")
}

/// Où l'app garde les phrases déjà fabriquées.
pub fn reserve(donnees: &Path) -> PathBuf {
    racine(donnees).join("phrases")
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Etape {
    Telechargement,
    Installation,
}

/// Rend `false` pour tout arrêter.
pub type Suivi<'a> = &'a mut dyn FnMut(Etape, u64) -> bool;

pub const ANNULE: &str = "Annulé.";

impl Modele {
    pub fn chemin(&self, donnees: &Path) -> PathBuf {
        racine(donnees).join(self.dossier)
    }

    /// Le dossier n'est renommé qu'une fois complet : le voir suffit, ses fichiers sont relus par prudence.
    pub fn present(&self, donnees: &Path) -> bool {
        let d = self.chemin(donnees);
        self.fichiers
            .iter()
            .all(|f| fs::metadata(d.join(f)).is_ok_and(|m| m.is_file() && m.len() > 0))
    }

    pub fn supprimer(&self, donnees: &Path) -> io::Result<()> {
        let d = self.chemin(donnees);
        if d.is_dir() {
            fs::remove_dir_all(d)?;
        }
        Ok(())
    }

    /// Télécharge, vérifie, déballe. Appelé seulement par un clic du joueur.
    pub fn telecharger(&self, donnees: &Path, suivi: Suivi) -> Result<(), String> {
        if self.present(donnees) {
            return Ok(());
        }
        let agent: ureq::Agent = ureq::Agent::config_builder()
            .https_only(true)
            .timeout_connect(Some(Duration::from_secs(20)))
            .timeout_recv_response(Some(Duration::from_secs(30)))
            .timeout_global(Some(Duration::from_secs(3 * 3600)))
            .user_agent("copilote-sc")
            .build()
            .into();
        let reponse = agent
            .get(self.source)
            .call()
            .map_err(|e| format!("Téléchargement impossible : {e}"))?;
        self.installer(donnees, reponse.into_body().into_reader(), suivi)
    }

    fn installer(&self, donnees: &Path, source: impl Read, suivi: Suivi) -> Result<(), String> {
        let racine = racine(donnees);
        fs::create_dir_all(&racine)
            .map_err(|e| format!("Dossier des modèles impossible à créer : {e}"))?;
        let archive = racine.join(format!("{}.tar.bz2.partiel", self.dossier));
        let provisoire = racine.join(format!("{}.partiel", self.dossier));
        let fait = self
            .recevoir(source, &archive, suivi)
            .and_then(|()| self.deballer(&archive, &provisoire, suivi))
            .and_then(|()| {
                let cible = self.chemin(donnees);
                // Un dossier incomplet laissé par un arrêt brutal.
                if cible.is_dir() {
                    fs::remove_dir_all(&cible).map_err(|e| e.to_string())?;
                }
                fs::rename(&provisoire, cible).map_err(|e| format!("Rangement impossible : {e}"))
            });
        let _ = fs::remove_file(archive);
        if provisoire.is_dir() {
            let _ = fs::remove_dir_all(provisoire);
        }
        fait
    }

    fn recevoir(&self, mut source: impl Read, vers: &Path, suivi: Suivi) -> Result<(), String> {
        let ecrire = |e: io::Error| format!("Écriture impossible (place sur le disque ?) : {e}");
        let mut fichier = File::create(vers).map_err(ecrire)?;
        let mut empreinte = Sha256::new();
        let mut bloc = vec![0u8; 256 * 1024];
        let mut recu = 0u64;
        loop {
            let n = match source.read(&mut bloc) {
                Ok(0) => break,
                Ok(n) => n,
                Err(e) if e.kind() == io::ErrorKind::Interrupted => continue,
                Err(e) => return Err(format!("Téléchargement interrompu : {e}")),
            };
            recu += n as u64;
            if recu > self.taille {
                break;
            }
            empreinte.update(&bloc[..n]);
            fichier.write_all(&bloc[..n]).map_err(ecrire)?;
            if !suivi(Etape::Telechargement, recu) {
                return Err(ANNULE.into());
            }
        }
        fichier.flush().map_err(ecrire)?;
        let lue: String = empreinte
            .finalize()
            .iter()
            .map(|o| format!("{o:02x}"))
            .collect();
        if recu != self.taille || lue != self.empreinte {
            return Err(
                "Le fichier reçu n'est pas celui attendu : il n'a pas été gardé. Réessaie.".into(),
            );
        }
        Ok(())
    }

    fn deballer(&self, archive: &Path, vers: &Path, suivi: Suivi) -> Result<(), String> {
        let rate = |e: io::Error| format!("Installation impossible (place sur le disque ?) : {e}");
        if vers.is_dir() {
            fs::remove_dir_all(vers).map_err(rate)?;
        }
        fs::create_dir_all(vers).map_err(rate)?;
        let lecteur = Compte {
            source: File::open(archive).map_err(rate)?,
            lus: 0,
            suivi,
        };
        let mut tar = tar::Archive::new(bzip2::read::BzDecoder::new(io::BufReader::with_capacity(
            256 * 1024,
            lecteur,
        )));
        for entree in tar.entries().map_err(rate)? {
            let mut entree = entree.map_err(|e| {
                if e.to_string().contains(ANNULE) {
                    ANNULE.to_owned()
                } else {
                    rate(e)
                }
            })?;
            // Seul le nom compte, jamais le chemin de l'archive : rien ne s'écrit hors du dossier.
            let nom = entree
                .path()
                .ok()
                .and_then(|p| p.file_name()?.to_str().map(str::to_owned));
            let Some(nom) = nom.filter(|n| self.fichiers.contains(&n.as_str())) else {
                continue;
            };
            if entree.header().entry_type().is_file() {
                let mut f = File::create(vers.join(nom)).map_err(rate)?;
                io::copy(&mut entree, &mut f).map_err(|e| {
                    if e.to_string().contains(ANNULE) {
                        ANNULE.to_owned()
                    } else {
                        rate(e)
                    }
                })?;
            }
        }
        match self.fichiers.iter().find(|f| !vers.join(f).is_file()) {
            Some(f) => Err(format!("Il manque {f} dans l'archive reçue.")),
            None => Ok(()),
        }
    }
}

/// Compte ce qui est lu de l'archive, pour la barre d'avancement, et s'arrête sur demande.
struct Compte<'a> {
    source: File,
    lus: u64,
    suivi: Suivi<'a>,
}

impl Read for Compte<'_> {
    fn read(&mut self, vers: &mut [u8]) -> io::Result<usize> {
        let n = self.source.read(vers)?;
        self.lus += n as u64;
        if !(self.suivi)(Etape::Installation, self.lus) {
            return Err(io::Error::other(ANNULE));
        }
        Ok(n)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn dossier(nom: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("copilote-voix-{nom}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&d);
        d
    }

    fn archive(fichiers: &[(&str, &[u8])]) -> Vec<u8> {
        let mut t = tar::Builder::new(bzip2::write::BzEncoder::new(
            Vec::new(),
            bzip2::Compression::fast(),
        ));
        for (nom, contenu) in fichiers {
            let mut h = tar::Header::new_gnu();
            h.set_size(contenu.len() as u64);
            h.set_mode(0o644);
            t.append_data(&mut h, nom, *contenu).unwrap();
        }
        t.into_inner().unwrap().finish().unwrap()
    }

    fn essai(octets: &[u8]) -> Modele {
        let e: String = Sha256::digest(octets)
            .iter()
            .map(|o| format!("{o:02x}"))
            .collect();
        Modele {
            id: "essai",
            dossier: "essai",
            source: "https://exemple.invalid",
            taille: octets.len() as u64,
            empreinte: Box::leak(e.into_boxed_str()),
            fichiers: &["a.onnx", "b.txt"],
        }
    }

    #[test]
    fn installe_les_fichiers_attendus_et_eux_seuls() {
        let d = dossier("complet");
        let o = archive(&[
            ("x/a.onnx", b"aa"),
            ("x/b.txt", b"b"),
            ("x/test.wav", b"non"),
        ]);
        let m = essai(&o);
        assert!(!m.present(&d));
        let mut etapes = Vec::new();
        m.installer(&d, o.as_slice(), &mut |e, n| {
            etapes.push((e, n));
            true
        })
        .unwrap();
        assert!(m.present(&d));
        assert_eq!(fs::read_dir(m.chemin(&d)).unwrap().count(), 2);
        assert_eq!(
            fs::read_dir(racine(&d)).unwrap().count(),
            1,
            "rien ne traîne"
        );
        assert_eq!(etapes[0], (Etape::Telechargement, o.len() as u64));
        assert!(etapes.contains(&(Etape::Installation, o.len() as u64)));
        m.supprimer(&d).unwrap();
        assert!(!m.present(&d));
        fs::remove_dir_all(d).unwrap();
    }

    #[test]
    fn refuse_un_fichier_change_tronque_ou_trop_gros() {
        let d = dossier("change");
        let o = archive(&[("a.onnx", b"aa"), ("b.txt", b"b")]);
        let m = essai(&o);
        let mut autre = o.clone();
        autre[10] ^= 1;
        let mut gros = o.clone();
        gros.push(0);
        for mauvais in [&autre[..], &o[..o.len() - 1], &gros[..], b""] {
            assert!(m.installer(&d, mauvais, &mut |_, _| true).is_err());
            assert!(!m.present(&d));
        }
        assert_eq!(fs::read_dir(racine(&d)).unwrap().count(), 0);
        fs::remove_dir_all(d).unwrap();
    }

    #[test]
    fn s_arrete_quand_le_joueur_annule() {
        let d = dossier("annule");
        let o = archive(&[("a.onnx", b"aa"), ("b.txt", b"b")]);
        let m = essai(&o);
        for quand in [Etape::Telechargement, Etape::Installation] {
            let e = m.installer(&d, o.as_slice(), &mut |e, _| e != quand);
            assert_eq!(e.unwrap_err(), ANNULE);
            assert!(!m.present(&d));
        }
        fs::remove_dir_all(d).unwrap();
    }

    #[test]
    fn une_archive_incomplete_n_est_pas_gardee() {
        let d = dossier("incomplet");
        let o = archive(&[("a.onnx", b"aa")]);
        let m = essai(&o);
        assert!(m
            .installer(&d, o.as_slice(), &mut |_, _| true)
            .unwrap_err()
            .contains("b.txt"));
        assert!(!m.present(&d));
        fs::remove_dir_all(d).unwrap();
    }

    #[test]
    fn le_catalogue_vise_des_fichiers_precis_chez_leur_auteur() {
        for m in &MODELES {
            assert!(m
                .source
                .starts_with("https://github.com/k2-fsa/sherpa-onnx/releases/download/"));
            assert_eq!(m.empreinte.len(), 64);
            assert!(modele(m.id).is_some());
        }
    }
}
