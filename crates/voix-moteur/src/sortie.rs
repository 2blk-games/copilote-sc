//! La file de ce qui se joue. Un seul flux, gardé ouvert un moment : la phrase suivante part aussitôt.

use std::collections::VecDeque;
use std::sync::mpsc::{Receiver, RecvTimeoutError};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use cpal::traits::{DeviceTrait, StreamTrait};
use cpal::{FromSample, SampleFormat, SizedSample};
use serde_json::json;

use crate::appareils::{self, Resultat};
use crate::panne::sans_gravite;
use crate::protocole::{emettre, erreur, Bip};
use crate::son;

pub struct Morceau {
    pub id: Option<u64>,
    pub son: Vec<f32>,
    pub cadence: u32,
    pub volume: f32,
    pub sortie: Option<String>,
    pub urgent: bool,
}

pub enum Jouer {
    Son(Morceau),
    Bip {
        sorte: Bip,
        volume: f32,
        sortie: Option<String>,
    },
    Taire,
}

/// Une phrase restée plus longtemps dans la file parle du passé : elle est jetée.
const TROP_TARD: Duration = Duration::from_secs(6);
/// Sans rien à dire, le flux se ferme et libère l'appareil.
const REPOS: Duration = Duration::from_secs(20);

#[derive(Default)]
struct Tampon {
    son: Vec<f32>,
    place: usize,
    bip: Vec<f32>,
    place_bip: usize,
    casse: bool,
}

impl Tampon {
    fn suivant(&mut self) -> f32 {
        let a = self.son.get(self.place).copied().unwrap_or(0.0);
        let b = self.bip.get(self.place_bip).copied().unwrap_or(0.0);
        self.place = (self.place + 1).min(self.son.len());
        self.place_bip = (self.place_bip + 1).min(self.bip.len());
        (a + b).clamp(-1.0, 1.0)
    }
    fn fini(&self) -> bool {
        self.place >= self.son.len()
    }
}

struct Flux {
    _flux: cpal::Stream,
    cadence: u32,
    sortie: Option<String>,
    tampon: Arc<Mutex<Tampon>>,
}

fn brancher<T>(
    d: &cpal::Device,
    c: cpal::StreamConfig,
    t: Arc<Mutex<Tampon>>,
) -> Result<cpal::Stream, cpal::Error>
where
    T: SizedSample + FromSample<f32>,
{
    let voies = c.channels.max(1) as usize;
    let panne = Arc::clone(&t);
    d.build_output_stream(
        c,
        move |sortie: &mut [T], _: &cpal::OutputCallbackInfo| {
            let mut t = t.lock().unwrap();
            for trame in sortie.chunks_mut(voies) {
                trame.fill(T::from_sample(t.suivant()));
            }
        },
        move |e| {
            // Un simple accroc ne coupe pas la phrase.
            if !sans_gravite(e.kind()) {
                panne.lock().unwrap().casse = true;
            }
        },
        Some(Duration::from_secs(3)),
    )
}

fn ouvrir(sortie: Option<String>) -> Resultat<Flux> {
    let d = appareils::sortie(sortie.as_deref())?;
    let reglage = d.default_output_config().map_err(|e| e.to_string())?;
    let (format, cadence) = (reglage.sample_format(), reglage.sample_rate());
    let config: cpal::StreamConfig = reglage.into();
    let tampon = Arc::new(Mutex::new(Tampon::default()));
    let t = Arc::clone(&tampon);
    let flux = match format {
        SampleFormat::F32 => brancher::<f32>(&d, config, t),
        SampleFormat::I16 => brancher::<i16>(&d, config, t),
        SampleFormat::I32 => brancher::<i32>(&d, config, t),
        autre => return Err(format!("Format de sortie non géré : {autre}")),
    }
    .map_err(|e| e.to_string())?;
    flux.play().map_err(|e| e.to_string())?;
    Ok(Flux {
        _flux: flux,
        cadence,
        sortie,
        tampon,
    })
}

/// Rend un flux sur la bonne sortie, en rouvrant si elle a changé ou si l'appareil est parti.
fn assurer(flux: &mut Option<Flux>, sortie: Option<String>) -> Resultat<&mut Flux> {
    let bon = flux
        .as_ref()
        .is_some_and(|f| f.sortie == sortie && !f.tampon.lock().unwrap().casse);
    if !bon {
        *flux = None;
        *flux = Some(ouvrir(sortie)?);
    }
    Ok(flux.as_mut().expect("flux ouvert juste au-dessus"))
}

pub fn boucle(rx: Receiver<Jouer>) {
    let mut file: VecDeque<(Instant, Morceau)> = VecDeque::new();
    let mut flux: Option<Flux> = None;
    let mut en_cours: Option<u64> = None;
    let mut dernier_son = Instant::now();
    loop {
        let occupe = en_cours.is_some() || !file.is_empty();
        let attente = Duration::from_millis(if occupe { 15 } else { 1000 });
        let ordre = match rx.recv_timeout(attente) {
            Ok(o) => Some(o),
            Err(RecvTimeoutError::Timeout) => None,
            Err(RecvTimeoutError::Disconnected) => return,
        };
        let couper = |flux: &Option<Flux>, en_cours: &mut Option<u64>| {
            if let Some(f) = flux {
                let mut t = f.tampon.lock().unwrap();
                t.son.clear();
                t.place = 0;
            }
            if let Some(id) = en_cours.take() {
                emettre(&json!({ "ev": "dit", "id": id, "coupe": true }));
            }
        };
        match ordre {
            Some(Jouer::Taire) => {
                file.clear();
                couper(&flux, &mut en_cours);
            }
            Some(Jouer::Bip {
                sorte,
                volume,
                sortie,
            }) => match assurer(&mut flux, sortie) {
                Ok(f) => {
                    let mut b = son::bip(sorte, f.cadence);
                    b.iter_mut().for_each(|v| *v *= volume);
                    let mut t = f.tampon.lock().unwrap();
                    t.bip = b;
                    t.place_bip = 0;
                    dernier_son = Instant::now();
                }
                Err(e) => erreur("sortie", e),
            },
            Some(Jouer::Son(m)) => {
                if m.urgent {
                    file.clear();
                    couper(&flux, &mut en_cours);
                }
                file.push_back((Instant::now(), m));
            }
            None => {}
        }
        let libre = flux.as_ref().is_none_or(|f| {
            let t = f.tampon.lock().unwrap();
            t.fini() || t.casse
        });
        if libre {
            if let Some(id) = en_cours.take() {
                emettre(&json!({ "ev": "dit", "id": id, "coupe": false }));
            }
            while file
                .front()
                .is_some_and(|(t, m)| !m.urgent && t.elapsed() > TROP_TARD)
            {
                file.pop_front();
            }
            if let Some((_, m)) = file.pop_front() {
                match assurer(&mut flux, m.sortie) {
                    Ok(f) => {
                        let mut son = son::reechantillonner(&m.son, m.cadence, f.cadence);
                        son.iter_mut().for_each(|v| *v *= m.volume);
                        let mut t = f.tampon.lock().unwrap();
                        t.son = son;
                        t.place = 0;
                        en_cours = Some(m.id.unwrap_or(0));
                        dernier_son = Instant::now();
                        emettre(&json!({ "ev": "parle", "id": m.id }));
                    }
                    Err(e) => erreur("sortie", e),
                }
            } else if en_cours.is_none() && dernier_son.elapsed() > REPOS {
                flux = None;
            }
        }
    }
}
