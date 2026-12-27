//! Le micro, ouvert seulement tant que le joueur tient son bouton, et la transcription (Parakeet).

use std::path::{Path, PathBuf};
use std::sync::mpsc::{Receiver, RecvTimeoutError};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use cpal::traits::{DeviceTrait, StreamTrait};
use cpal::{FromSample, Sample, SampleFormat, SizedSample};
use serde_json::json;
use sherpa_onnx::{OfflineRecognizer, OfflineRecognizerConfig, OfflineTransducerModelConfig};

use crate::appareils::{self, Resultat};
use crate::protocole::{emettre, erreur};
use crate::son::{self, CADENCE_ECOUTE};

pub enum Ecouter {
    Charger(PathBuf),
    Decharger,
    Ouvrir(Option<String>),
    Fin,
    Annuler,
}

/// Un bouton coincé ne doit pas laisser le micro ouvert.
const DUREE_MAX: Duration = Duration::from_secs(12);
/// On relâche souvent le bouton un peu trop tôt : la fin du dernier mot est gardée.
const TRAINE: Duration = Duration::from_millis(220);
/// En dessous, le bouton a été effleuré.
const DUREE_MIN_S: f32 = 0.35;
/// Force sous laquelle le micro n'a rien pris du tout (coupé, mauvais appareil).
const MUET: f32 = 0.0006;

const FILS: i32 = 4;

pub fn ouvrir_modele(dossier: &Path) -> Resultat<OfflineRecognizer> {
    let f = |nom: &str| {
        let c = dossier.join(nom);
        c.is_file()
            .then(|| Some(c.to_string_lossy().into_owned()))
            .ok_or_else(|| format!("Fichier de reconnaissance absent : {nom}"))
    };
    let mut config = OfflineRecognizerConfig::default();
    config.model_config.transducer = OfflineTransducerModelConfig {
        encoder: f("encoder.int8.onnx")?,
        decoder: f("decoder.int8.onnx")?,
        joiner: f("joiner.int8.onnx")?,
    };
    config.model_config.tokens = f("tokens.txt")?;
    config.model_config.model_type = Some("nemo_transducer".into());
    config.model_config.num_threads =
        std::thread::available_parallelism().map_or(2, |n| (n.get() as i32 / 2).clamp(1, FILS));
    OfflineRecognizer::create(&config)
        .ok_or_else(|| "La reconnaissance téléchargée ne s'ouvre pas.".into())
}

/// Le texte et la confiance (0 à 1) du modèle.
pub fn transcrire(r: &OfflineRecognizer, x: &[f32], cadence: u32) -> (String, Option<f32>) {
    let mut x = son::reechantillonner(x, cadence, CADENCE_ECOUTE);
    son::egaliser(&mut x);
    // Un peu de silence autour : le modèle rate sinon le premier ou le dernier son.
    let marge = CADENCE_ECOUTE as usize / 5;
    let mut entoure = vec![0.0; marge];
    entoure.extend(x);
    entoure.resize(entoure.len() + marge, 0.0);
    let flux = r.create_stream();
    flux.accept_waveform(CADENCE_ECOUTE as i32, &entoure);
    r.decode(&flux);
    let Some(lu) = flux.get_result() else {
        return (String::new(), None);
    };
    let n = lu.ys_log_probs.len();
    let confiance = (n > 0).then(|| (lu.ys_log_probs.iter().sum::<f32>() / n as f32).exp());
    (lu.text.trim().to_owned(), confiance)
}

#[derive(Default)]
struct Prise {
    son: Vec<f32>,
    casse: bool,
}

struct Micro {
    _flux: cpal::Stream,
    cadence: u32,
    prise: Arc<Mutex<Prise>>,
    demande: Instant,
    debut: Option<Instant>,
    lus: usize,
}

/// Un pilote peut rendre des valeurs impossibles : la reconnaissance s'arrêterait net dessus.
fn propre(v: f32) -> f32 {
    if v.is_finite() {
        v.clamp(-1.0, 1.0)
    } else {
        0.0
    }
}

fn brancher<T>(
    d: &cpal::Device,
    c: cpal::StreamConfig,
    p: Arc<Mutex<Prise>>,
) -> Result<cpal::Stream, cpal::Error>
where
    T: SizedSample,
    f32: FromSample<T>,
{
    let voies = c.channels.max(1) as usize;
    // Jamais plus que la durée permise en mémoire, même si le pilote du micro s'emballe.
    let place = c.sample_rate as usize * (DUREE_MAX.as_secs() as usize + 1);
    let panne = Arc::clone(&p);
    d.build_input_stream(
        c,
        move |entree: &[T], _: &cpal::InputCallbackInfo| {
            let mut p = p.lock().unwrap();
            let reste = place.saturating_sub(p.son.len());
            p.son.extend(
                entree
                    .chunks(voies)
                    .take(reste)
                    .map(|t| t.iter().map(|v| f32::from_sample(*v)).sum::<f32>() / t.len() as f32)
                    .map(propre),
            );
        },
        move |_| panne.lock().unwrap().casse = true,
        Some(Duration::from_secs(3)),
    )
}

fn ouvrir_micro(voulu: Option<&str>) -> Resultat<Micro> {
    let demande = Instant::now();
    let d = appareils::micro(voulu)?;
    let reglage = d.default_input_config().map_err(|e| e.to_string())?;
    let (format, cadence) = (reglage.sample_format(), reglage.sample_rate());
    let config: cpal::StreamConfig = reglage.into();
    let prise = Arc::new(Mutex::new(Prise::default()));
    let p = Arc::clone(&prise);
    let flux = match format {
        SampleFormat::F32 => brancher::<f32>(&d, config, p),
        SampleFormat::I16 => brancher::<i16>(&d, config, p),
        SampleFormat::I32 => brancher::<i32>(&d, config, p),
        SampleFormat::U8 => brancher::<u8>(&d, config, p),
        autre => return Err(format!("Format de micro non géré : {autre}")),
    }
    .map_err(|e| format!("Micro refusé par Windows : {e}"))?;
    flux.play().map_err(|e| e.to_string())?;
    Ok(Micro {
        _flux: flux,
        cadence,
        prise,
        demande,
        debut: None,
        lus: 0,
    })
}

fn finir(m: Micro, r: Option<&OfflineRecognizer>) {
    std::thread::sleep(TRAINE);
    let Micro {
        _flux: flux,
        cadence,
        prise,
        ..
    } = m;
    drop(flux);
    emettre(&json!({ "ev": "micro", "ouvert": false }));
    let x = std::mem::take(&mut prise.lock().unwrap().son);
    let duree = x.len() as f32 / cadence as f32;
    let vide = |raison: &str| {
        emettre(
            &json!({ "ev": "entendu", "texte": "", "raison": raison, "duree_ms": (duree * 1000.0) as u32 }),
        )
    };
    if duree < DUREE_MIN_S {
        return vide("court");
    }
    if son::niveau(&x) < MUET {
        return vide("muet");
    }
    let Some(r) = r else {
        return vide("pas_pret");
    };
    let debut = Instant::now();
    let (texte, confiance) = transcrire(r, &x, cadence);
    emettre(&json!({
        "ev": "entendu", "texte": texte, "confiance": confiance,
        "duree_ms": (duree * 1000.0) as u32, "cadence": cadence, "calcul_ms": debut.elapsed().as_millis() as u64,
    }));
}

pub fn boucle(rx: Receiver<Ecouter>) {
    let mut modele: Option<OfflineRecognizer> = None;
    let mut micro: Option<Micro> = None;
    loop {
        let attente = Duration::from_millis(if micro.is_some() { 40 } else { 60_000 });
        match rx.recv_timeout(attente) {
            Ok(Ecouter::Charger(dossier)) => {
                let debut = Instant::now();
                match ouvrir_modele(&dossier) {
                    Ok(r) => {
                        // Un premier passage à vide : sans lui, la première phrase serait lente.
                        transcrire(&r, &vec![0.0; CADENCE_ECOUTE as usize], CADENCE_ECOUTE);
                        modele = Some(r);
                        emettre(
                            &json!({ "ev": "pret", "quoi": "ecoute", "ms": debut.elapsed().as_millis() as u64 }),
                        );
                    }
                    Err(e) => {
                        modele = None;
                        erreur("ecoute", e);
                    }
                }
            }
            Ok(Ecouter::Decharger) => {
                modele = None;
                micro = None;
            }
            Ok(Ecouter::Ouvrir(voulu)) => {
                micro = None;
                match ouvrir_micro(voulu.as_deref()) {
                    Ok(m) => micro = Some(m),
                    Err(e) => erreur("micro", e),
                }
            }
            Ok(Ecouter::Fin) => {
                if let Some(m) = micro.take() {
                    finir(m, modele.as_ref());
                }
            }
            Ok(Ecouter::Annuler) => {
                if micro.take().is_some() {
                    emettre(&json!({ "ev": "micro", "ouvert": false }));
                }
            }
            Err(RecvTimeoutError::Timeout) => {}
            Err(RecvTimeoutError::Disconnected) => return,
        }
        let Some(m) = &mut micro else { continue };
        let (casse, force) = {
            let p = m.prise.lock().unwrap();
            let neuf = &p.son[m.lus.min(p.son.len())..];
            let force = (!neuf.is_empty()).then(|| son::niveau(neuf));
            m.lus = p.son.len();
            (p.casse, force)
        };
        if let Some(force) = force {
            // « Ouvert » part au premier son reçu : c'est là, et pas avant, que l'on peut parler.
            if m.debut.is_none() {
                m.debut = Some(Instant::now());
                emettre(
                    &json!({ "ev": "micro", "ouvert": true, "cadence": m.cadence, "ms": m.demande.elapsed().as_millis() as u64 }),
                );
            }
            emettre(&json!({ "ev": "niveau", "v": force }));
        }
        if casse || (m.debut.is_none() && m.demande.elapsed() > Duration::from_secs(3)) {
            micro = None;
            erreur("micro", "Le micro ne répond plus.");
            emettre(&json!({ "ev": "micro", "ouvert": false }));
        } else if m.debut.is_some_and(|d| d.elapsed() > DUREE_MAX) {
            emettre(&json!({ "ev": "trop_long" }));
            finir(micro.take().expect("micro ouvert"), modele.as_ref());
        }
    }
}

#[cfg(test)]
mod tests {
    use super::propre;

    #[test]
    fn les_valeurs_impossibles_deviennent_du_silence() {
        assert_eq!(propre(f32::NAN), 0.0);
        assert_eq!(propre(f32::INFINITY), 0.0);
        assert_eq!(propre(-3.0), -1.0);
        assert_eq!(propre(0.25), 0.25);
    }
}
