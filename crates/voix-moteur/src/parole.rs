//! Fabrique la voix naturelle (Supertonic) et garde les phrases déjà dites.

use std::collections::{HashMap, VecDeque};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::mpsc::{Receiver, Sender, TryRecvError};
use std::sync::Arc;
use std::time::Instant;

use serde_json::json;
use sha2::{Digest, Sha256};
use sherpa_onnx::{
    GenerationConfig, OfflineTts, OfflineTtsConfig, OfflineTtsModelConfig,
    OfflineTtsSupertonicModelConfig,
};

use crate::protocole::{emettre, erreur, Dire};
use crate::son;
use crate::sortie::{Jouer, Morceau};

/// Plus d'étapes = voix plus propre et plus lente. Huit : le réglage conseillé par l'auteur du modèle.
const ETAPES: i32 = 8;
const FILS: i32 = 2;
/// Phrases gardées sur le disque ; les plus vieilles partent d'abord.
const RESERVE_MAX: usize = 1500;

pub enum Parler {
    Charger {
        dossier: PathBuf,
        reserve: Option<PathBuf>,
    },
    Decharger,
    Dire(Dire, u64),
    Preparer {
        textes: Vec<String>,
        timbre: i32,
        vitesse: f32,
    },
}

pub fn ouvrir(dossier: &Path) -> Result<OfflineTts, String> {
    let f = |nom: &str| {
        let c = dossier.join(nom);
        c.is_file()
            .then(|| Some(c.to_string_lossy().into_owned()))
            .ok_or_else(|| format!("Fichier de voix absent : {nom}"))
    };
    let config = OfflineTtsConfig {
        model: OfflineTtsModelConfig {
            supertonic: OfflineTtsSupertonicModelConfig {
                duration_predictor: f("duration_predictor.int8.onnx")?,
                text_encoder: f("text_encoder.int8.onnx")?,
                vector_estimator: f("vector_estimator.int8.onnx")?,
                vocoder: f("vocoder.int8.onnx")?,
                tts_json: f("tts.json")?,
                unicode_indexer: f("unicode_indexer.bin")?,
                voice_style: f("voice.bin")?,
            },
            num_threads: FILS,
            ..Default::default()
        },
        ..Default::default()
    };
    OfflineTts::create(&config).ok_or_else(|| "La voix téléchargée ne s'ouvre pas.".into())
}

pub fn fabriquer(
    tts: &OfflineTts,
    texte: &str,
    timbre: i32,
    vitesse: f32,
) -> Option<(Vec<f32>, u32)> {
    let reglage = GenerationConfig {
        sid: timbre.clamp(0, tts.num_speakers().max(1) - 1),
        speed: vitesse.clamp(0.7, 1.6),
        num_steps: ETAPES,
        extra: Some(HashMap::from([("lang".to_owned(), json!("fr"))])),
        ..Default::default()
    };
    // Un octet nul ferait planter l'appel natif.
    let texte = texte.replace('\0', " ");
    let audio = tts.generate_with_config(&texte, &reglage, None::<fn(&[f32], f32) -> bool>)?;
    (!audio.samples().is_empty()).then(|| (audio.samples().to_vec(), audio.sample_rate() as u32))
}

fn fichier(reserve: &Path, texte: &str, timbre: i32, vitesse: f32) -> PathBuf {
    let cle = Sha256::digest(format!(
        "supertonic-3|{ETAPES}|{timbre}|{vitesse:.2}|{texte}"
    ));
    let nom: String = cle.iter().take(16).map(|o| format!("{o:02x}")).collect();
    reserve.join(format!("{nom}.son"))
}

fn ranger(chemin: &Path, son: &[f32], cadence: u32) {
    let provisoire = chemin.with_extension("partiel");
    // La réserve n'est qu'un gain de temps : si le disque refuse, la voix marche quand même.
    if fs::write(&provisoire, son::vers_octets(son, cadence)).is_ok() {
        let _ = fs::rename(provisoire, chemin);
    }
}

fn elaguer(reserve: &Path) {
    let Ok(lus) = fs::read_dir(reserve) else {
        return;
    };
    let mut tous: Vec<_> = lus
        .flatten()
        .filter_map(|f| Some((f.metadata().ok()?.modified().ok()?, f.path())))
        .collect();
    if tous.len() > RESERVE_MAX {
        tous.sort();
        for (_, c) in tous.iter().take(tous.len() - RESERVE_MAX) {
            let _ = fs::remove_file(c);
        }
    }
}

/// `tour` : le numéro du dernier « tais-toi ». Une phrase demandée avant ne se joue plus.
pub fn boucle(rx: Receiver<Parler>, jouer: Sender<Jouer>, tour: Arc<AtomicU64>) {
    let mut tts: Option<OfflineTts> = None;
    let mut reserve: Option<PathBuf> = None;
    let mut avance: VecDeque<(String, i32, f32)> = VecDeque::new();
    loop {
        let ordre = if avance.is_empty() || tts.is_none() {
            match rx.recv() {
                Ok(o) => o,
                Err(_) => return,
            }
        } else {
            match rx.try_recv() {
                Ok(o) => o,
                Err(TryRecvError::Disconnected) => return,
                Err(TryRecvError::Empty) => {
                    let (texte, timbre, vitesse) = avance.pop_front().expect("file non vide");
                    if let (Some(t), Some(r)) = (&tts, &reserve) {
                        let c = fichier(r, &texte, timbre, vitesse);
                        if !c.exists() {
                            if let Some((s, k)) = fabriquer(t, &texte, timbre, vitesse) {
                                ranger(&c, &s, k);
                            }
                        }
                    }
                    if avance.is_empty() {
                        emettre(&json!({ "ev": "prepare" }));
                    }
                    continue;
                }
            }
        };
        match ordre {
            Parler::Charger {
                dossier,
                reserve: r,
            } => {
                let debut = Instant::now();
                if let Some(r) = &r {
                    let _ = fs::create_dir_all(r);
                    elaguer(r);
                }
                reserve = r;
                match ouvrir(&dossier) {
                    Ok(t) => {
                        emettre(
                            &json!({ "ev": "pret", "quoi": "voix", "timbres": t.num_speakers(), "ms": debut.elapsed().as_millis() as u64 }),
                        );
                        tts = Some(t);
                    }
                    Err(e) => {
                        tts = None;
                        erreur("voix", e);
                    }
                }
            }
            Parler::Decharger => {
                tts = None;
                avance.clear();
            }
            Parler::Preparer {
                textes,
                timbre,
                vitesse,
            } => {
                avance = textes.into_iter().map(|t| (t, timbre, vitesse)).collect();
            }
            Parler::Dire(d, demande) => {
                if demande < tour.load(Ordering::SeqCst) {
                    continue;
                }
                let garde = reserve
                    .as_ref()
                    .map(|r| fichier(r, &d.texte, d.timbre, d.vitesse));
                let connu = garde
                    .as_ref()
                    .and_then(|c| son::depuis_octets(&fs::read(c).ok()?));
                let fait = connu.or_else(|| {
                    let x = fabriquer(tts.as_ref()?, &d.texte, d.timbre, d.vitesse)?;
                    if let (true, Some(c)) = (d.garder, &garde) {
                        ranger(c, &x.0, x.1);
                    }
                    Some(x)
                });
                let Some((son, cadence)) = fait else {
                    erreur("voix", "Phrase non fabriquée.");
                    emettre(&json!({ "ev": "dit", "id": d.id, "coupe": true }));
                    continue;
                };
                if demande < tour.load(Ordering::SeqCst) {
                    continue;
                }
                let _ = jouer.send(Jouer::Son(Morceau {
                    id: Some(d.id),
                    son,
                    cadence,
                    volume: d.volume.clamp(0.0, 1.0),
                    sortie: d.sortie,
                    urgent: d.urgent,
                }));
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn une_phrase_gardee_depend_de_la_voix_et_de_la_vitesse() {
        let r = Path::new("r");
        let a = fichier(r, "Posé.", 0, 1.05);
        assert_eq!(a, fichier(r, "Posé.", 0, 1.05));
        assert_ne!(a, fichier(r, "Posé.", 1, 1.05));
        assert_ne!(a, fichier(r, "Posé.", 0, 1.2));
        assert_ne!(a, fichier(r, "Décollage.", 0, 1.05));
    }

    #[test]
    fn une_voix_absente_se_dit_sans_planter() {
        assert!(ouvrir(Path::new("nulle-part"))
            .err()
            .unwrap()
            .contains("absent"));
    }
}
