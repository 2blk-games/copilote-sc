//! Traitement du son : changement de cadence, niveau, bips, format gardé sur le disque.

use crate::protocole::Bip;

pub const CADENCE_ECOUTE: u32 = 16_000;

fn pgcd(a: u32, b: u32) -> u32 {
    if b == 0 {
        a
    } else {
        pgcd(b, a % b)
    }
}

/// Change la cadence par sinus cardinal fenêtré. En descendant, coupe aussi ce qui ne tient plus
/// dans la nouvelle cadence, sinon les aigus se replient sur la voix.
pub fn reechantillonner(x: &[f32], de: u32, vers: u32) -> Vec<f32> {
    if de == vers || x.is_empty() || de == 0 || vers == 0 {
        return x.to_vec();
    }
    const LOBES: f64 = 12.0;
    let coupe = (vers as f64 / de as f64).min(1.0) * 0.95;
    let demi = LOBES / coupe;
    let g = pgcd(de, vers);
    let (pas, phases) = ((de / g) as usize, (vers / g) as usize);
    // Les mêmes décalages reviennent toutes les `phases` sorties : un filtre par décalage suffit.
    let bord = demi.ceil() as isize;
    let filtres: Vec<Vec<f32>> = (0..phases)
        .map(|p| {
            let ecart = (p * pas % phases) as f64 / phases as f64;
            let poids: Vec<f64> = (-bord..=bord + 1)
                .map(|k| {
                    let d = k as f64 - ecart;
                    if d.abs() >= demi {
                        return 0.0;
                    }
                    let a = std::f64::consts::PI * d * coupe;
                    let sinus = if a.abs() < 1e-9 { 1.0 } else { a.sin() / a };
                    sinus * (0.5 + 0.5 * (std::f64::consts::PI * d / demi).cos())
                })
                .collect();
            let somme: f64 = poids.iter().sum();
            poids.iter().map(|v| (v / somme) as f32).collect()
        })
        .collect();
    let n = (x.len() as u64 * vers as u64 / de as u64) as usize;
    (0..n)
        .map(|i| {
            let debut = (i * pas / phases) as isize - bord;
            filtres[i % phases]
                .iter()
                .enumerate()
                .map(|(k, p)| {
                    usize::try_from(debut + k as isize)
                        .ok()
                        .and_then(|j| x.get(j))
                        .map_or(0.0, |v| v * p)
                })
                .sum()
        })
        .collect()
}

/// Force moyenne, de 0 à 1.
pub fn niveau(x: &[f32]) -> f32 {
    if x.is_empty() {
        return 0.0;
    }
    (x.iter().map(|v| v * v).sum::<f32>() / x.len() as f32).sqrt()
}

/// Ramène la voix à une force constante. Un silence reste un silence : on n'amplifie pas le souffle.
pub fn egaliser(x: &mut [f32]) {
    let moyenne = x.iter().sum::<f32>() / x.len().max(1) as f32;
    let crete = x.iter().fold(0f32, |m, v| m.max((v - moyenne).abs()));
    let gain = if crete > 0.003 { 0.5 / crete } else { 1.0 };
    for v in x {
        *v = (*v - moyenne) * gain;
    }
}

/// Un petit son doux, fabriqué ici. Montant = le micro s'ouvre ou c'est compris ; descendant = l'inverse.
pub fn bip(sorte: Bip, cadence: u32) -> Vec<f32> {
    let notes: &[(f32, f32)] = match sorte {
        Bip::Ouvert => &[(660.0, 0.05), (880.0, 0.06)],
        Bip::Ferme => &[(660.0, 0.05)],
        Bip::Compris => &[(880.0, 0.06), (1175.0, 0.09)],
        Bip::Refus => &[(440.0, 0.09), (330.0, 0.12)],
    };
    let mut sortie = Vec::new();
    for &(hz, duree) in notes {
        let n = (duree * cadence as f32) as usize;
        for i in 0..n {
            let t = i as f32 / cadence as f32;
            let bord = (i.min(n - i) as f32 / (0.008 * cadence as f32)).min(1.0);
            sortie.push((std::f32::consts::TAU * hz * t).sin() * 0.16 * bord);
        }
    }
    sortie
}

/// Format gardé sur le disque : la cadence, puis des échantillons de 16 bits.
pub fn vers_octets(x: &[f32], cadence: u32) -> Vec<u8> {
    let mut o = cadence.to_le_bytes().to_vec();
    o.extend(
        x.iter()
            .flat_map(|v| ((v.clamp(-1.0, 1.0) * 32767.0) as i16).to_le_bytes()),
    );
    o
}

pub fn depuis_octets(o: &[u8]) -> Option<(Vec<f32>, u32)> {
    let (tete, corps) = o.split_at_checked(4)?;
    let cadence = u32::from_le_bytes(tete.try_into().ok()?);
    if !(8_000..=192_000).contains(&cadence) || corps.is_empty() || corps.len() % 2 != 0 {
        return None;
    }
    Some((
        corps
            .as_chunks::<2>()
            .0
            .iter()
            .map(|c| i16::from_le_bytes(*c) as f32 / 32767.0)
            .collect(),
        cadence,
    ))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn note(hz: f32, cadence: u32) -> Vec<f32> {
        (0..cadence)
            .map(|i| (std::f32::consts::TAU * hz * i as f32 / cadence as f32).sin())
            .collect()
    }

    #[test]
    fn changer_de_cadence_garde_la_voix_et_coupe_ce_qui_ne_tient_pas() {
        let grave = reechantillonner(&note(440.0, 48_000), 48_000, 16_000);
        assert_eq!(grave.len(), 16_000);
        assert!((niveau(&grave) - niveau(&note(440.0, 16_000))).abs() < 0.01);
        let attendu = note(440.0, 16_000);
        assert!(grave[1000..2000]
            .iter()
            .zip(&attendu[1000..2000])
            .all(|(a, b)| (a - b).abs() < 0.02));
        // 12 kHz ne tient pas à 16 kHz : il doit disparaître, pas revenir en grave.
        assert!(niveau(&reechantillonner(&note(12_000.0, 48_000), 48_000, 16_000)) < 0.02);
        let monte = reechantillonner(&note(440.0, 44_100), 44_100, 48_000);
        assert_eq!(monte.len(), 48_000);
        let attendu = note(440.0, 48_000);
        assert!(monte[1000..40_000]
            .iter()
            .zip(&attendu[1000..40_000])
            .all(|(a, b)| (a - b).abs() < 0.02));
    }

    #[test]
    fn egaliser_ne_gonfle_pas_un_silence() {
        let mut souffle = vec![0.001, -0.001, 0.001, -0.001];
        egaliser(&mut souffle);
        assert!(niveau(&souffle) < 0.01);
        let mut voix = vec![0.05, -0.05, 0.05, -0.05];
        egaliser(&mut voix);
        assert!((niveau(&voix) - 0.5).abs() < 0.01);
    }

    #[test]
    fn un_son_garde_se_relit_et_un_fichier_abime_est_refuse() {
        let (x, c) = depuis_octets(&vers_octets(&[0.5, -0.5], 44_100)).unwrap();
        assert_eq!(c, 44_100);
        assert!((x[0] - 0.5).abs() < 1e-3 && (x[1] + 0.5).abs() < 1e-3);
        assert!(depuis_octets(b"abc").is_none());
        assert!(depuis_octets(b"abcdefgh").is_none());
    }

    #[test]
    fn les_bips_restent_courts_et_doux() {
        for b in [Bip::Ouvert, Bip::Ferme, Bip::Compris, Bip::Refus] {
            let s = bip(b, 48_000);
            assert!(s.len() < 48_000 / 4);
            assert!(s.iter().all(|v| v.abs() <= 0.17));
        }
    }
}
