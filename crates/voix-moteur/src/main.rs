//! Moteur de voix du Copilote (ADR 0032) : un programme à part, piloté par l'app ligne par ligne.
//!
//! `voix-moteur` attend des ordres JSON sur son entrée et s'arrête quand l'app s'en va.
//! `voix-moteur --essai <dossier voix> <dossier écoute>` fabrique des phrases, les réécoute et compare :
//! c'est le contrôle que la CI fait sous Windows, sans micro ni haut-parleur.

mod appareils;
mod ecoute;
mod panne;
mod parole;
mod protocole;
mod son;
mod sortie;

use std::io::BufRead;
use std::path::Path;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{mpsc, Arc};
use std::time::Instant;

use ecoute::Ecouter;
use parole::Parler;
use protocole::{emettre, erreur, Ordre, Quoi};
use sortie::Jouer;

/// Nombre de lettres à changer pour passer de `a` à `b`.
fn ecart(a: &str, b: &str) -> usize {
    let b: Vec<char> = b.chars().collect();
    let mut ligne: Vec<usize> = (0..=b.len()).collect();
    for (i, x) in a.chars().enumerate() {
        let mut diagonale = ligne[0];
        ligne[0] = i + 1;
        for (j, y) in b.iter().enumerate() {
            let remplacer = diagonale + usize::from(x != *y);
            diagonale = ligne[j + 1];
            ligne[j + 1] = remplacer.min(diagonale + 1).min(ligne[j] + 1);
        }
    }
    ligne[b.len()]
}

/// Chaque phrase doit revenir à une lettre près sur dix : « sors » et « sort », « carburant » et
/// « carburants » se disent pareil, et l'app les comprend pareil.
fn essai(voix: &Path, ecoute: &Path) -> Result<(), String> {
    let tts = parole::ouvrir(voix)?;
    let r = ecoute::ouvrir_modele(ecoute)?;
    let phrases = [
        "Sors le train d'atterrissage.",
        "Allume les boucliers.",
        "Il reste combien de carburant ?",
        "Affiche la carte.",
    ];
    let lettres = |t: &str| -> String {
        t.to_lowercase()
            .chars()
            .filter(|c| c.is_alphanumeric())
            .collect()
    };
    let mut justes = 0;
    for p in phrases {
        let a = Instant::now();
        let (x, k) = parole::fabriquer(&tts, p, 0, 1.05).ok_or("phrase non fabriquée")?;
        let b = Instant::now();
        let (lu, confiance) = ecoute::transcrire(&r, &x, k);
        println!(
            "« {p} » : fabriquée en {} ms, relue « {lu} » en {} ms (confiance {:.2})",
            (b - a).as_millis(),
            b.elapsed().as_millis(),
            confiance.unwrap_or(0.0)
        );
        let (dit, relu) = (lettres(p), lettres(&lu));
        justes += usize::from(ecart(&dit, &relu) * 10 <= dit.chars().count());
    }
    println!("{justes} sur {} bien relues", phrases.len());
    if justes < phrases.len() {
        return Err("Le moteur ne se comprend pas lui-même.".into());
    }
    Ok(())
}

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    if let [mode, voix, ecoute] = args.as_slice() {
        if mode == "--essai" {
            if let Err(e) = essai(Path::new(voix), Path::new(ecoute)) {
                eprintln!("{e}");
                std::process::exit(1);
            }
            return;
        }
    }

    let (jouer, sons) = mpsc::channel();
    let (parler, paroles) = mpsc::channel();
    let (ecouter, ecoutes) = mpsc::channel();
    // Avance à chaque « tais-toi » et à chaque danger : les phrases demandées avant sont périmées.
    let tour = Arc::new(AtomicU64::new(0));
    let (j, t) = (jouer.clone(), Arc::clone(&tour));
    std::thread::spawn(move || sortie::boucle(sons));
    std::thread::spawn(move || parole::boucle(paroles, j, t));
    std::thread::spawn(move || ecoute::boucle(ecoutes));

    emettre(&serde_json::json!({ "ev": "debut", "version": env!("CARGO_PKG_VERSION") }));
    for ligne in std::io::stdin().lock().lines() {
        let Ok(ligne) = ligne else { break };
        if ligne.trim().is_empty() {
            continue;
        }
        let ordre = match serde_json::from_str::<Ordre>(&ligne) {
            Ok(o) => o,
            Err(e) => {
                erreur("ordre", e);
                continue;
            }
        };
        let envoye = match ordre {
            Ordre::Charger {
                quoi: Quoi::Voix,
                dossier,
                reserve,
            } => parler.send(Parler::Charger { dossier, reserve }).is_ok(),
            Ordre::Charger { dossier, .. } => ecouter.send(Ecouter::Charger(dossier)).is_ok(),
            Ordre::Decharger { quoi: Quoi::Voix } => parler.send(Parler::Decharger).is_ok(),
            Ordre::Decharger { .. } => ecouter.send(Ecouter::Decharger).is_ok(),
            Ordre::Dire(d) => {
                let n = if d.urgent {
                    tour.fetch_add(1, Ordering::SeqCst) + 1
                } else {
                    tour.load(Ordering::SeqCst)
                };
                parler.send(Parler::Dire(d, n)).is_ok()
            }
            Ordre::Preparer {
                textes,
                timbre,
                vitesse,
            } => parler
                .send(Parler::Preparer {
                    textes,
                    timbre,
                    vitesse,
                })
                .is_ok(),
            Ordre::Bip {
                sorte,
                volume,
                sortie,
            } => jouer
                .send(Jouer::Bip {
                    sorte,
                    volume: volume.clamp(0.0, 1.0),
                    sortie,
                })
                .is_ok(),
            Ordre::Taire => {
                tour.fetch_add(1, Ordering::SeqCst);
                jouer.send(Jouer::Taire).is_ok()
            }
            Ordre::Ecouter { micro } => ecouter.send(Ecouter::Ouvrir(micro)).is_ok(),
            Ordre::Fin => ecouter.send(Ecouter::Fin).is_ok(),
            Ordre::Annuler => ecouter.send(Ecouter::Annuler).is_ok(),
            Ordre::Appareils => {
                // À part : lister les appareils peut prendre une seconde.
                std::thread::spawn(|| emettre(&appareils::lister()));
                true
            }
        };
        if !envoye {
            // Un fil est tombé : l'app relancera un moteur neuf.
            std::process::exit(2);
        }
    }
    // L'app est fermée. Sans attendre les calculs en cours : un installeur peut vouloir ce fichier.
    std::process::exit(0);
}

#[cfg(test)]
mod tests {
    use super::ecart;

    #[test]
    fn compte_les_lettres_qui_changent() {
        assert_eq!(ecart("sorsletrain", "sortletrain"), 1);
        assert_eq!(ecart("carburant", "carburants"), 1);
        assert_eq!(ecart("", "carte"), 5);
        assert_eq!(ecart("affichelacarte", "affichelacarte"), 0);
    }
}
