//! Le certificat TLS du PC, fabriqué par l'app et gardé dans son dossier de réglages.
//! Aucune autorité ne le signe (une adresse comme 192.168.1.20 ne peut pas en avoir) : le
//! téléphone le dit à la première visite. Sans TLS, le navigateur refuserait de garder l'écran
//! allumé, et la télémétrie passerait en clair sur le Wi-Fi.

use std::net::IpAddr;
use std::path::Path;
use std::sync::Arc;
use std::time::Duration;

use rcgen::{CertificateParams, DnType, KeyPair, SanType};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use tokio_rustls::rustls::crypto::aws_lc_rs;
use tokio_rustls::rustls::pki_types::{CertificateDer, PrivatePkcs8KeyDer};
use tokio_rustls::rustls::server::{ClientHello, ResolvesServerCert};
use tokio_rustls::rustls::sign::CertifiedKey;
use tokio_rustls::rustls::ServerConfig;

/// Validité, sous la limite de 398 jours des navigateurs.
const JOURS: i64 = 397;
/// Au-delà, on en fabrique un neuf.
const AGE_MAX: Duration = Duration::from_secs(360 * 86_400);

fn fabriquer(ips: &[IpAddr]) -> Result<(Vec<u8>, Vec<u8>), rcgen::Error> {
    let mut p = CertificateParams::new(vec!["copilote.local".to_owned()])?;
    p.distinguished_name
        .push(DnType::CommonName, "Copilote SC, panneau du téléphone");
    p.subject_alt_names
        .extend(ips.iter().map(|ip| SanType::IpAddress(*ip)));
    let jour = time::Duration::days(1);
    // La veille : l'horloge du téléphone peut être un peu en retard.
    p.not_before = time::OffsetDateTime::now_utc() - jour;
    p.not_after = p.not_before + jour * JOURS as i32;
    let cle = KeyPair::generate()?;
    Ok((p.self_signed(&cle)?.der().to_vec(), cle.serialize_der()))
}

fn relire(dossier: &Path) -> Option<(Vec<u8>, Vec<u8>)> {
    let (c, k) = (
        dossier.join("telephone.crt.der"),
        dossier.join("telephone.cle.der"),
    );
    let age = std::fs::metadata(&c)
        .ok()?
        .modified()
        .ok()?
        .elapsed()
        .unwrap_or_default();
    (age < AGE_MAX).then_some(())?;
    Some((std::fs::read(c).ok()?, std::fs::read(k).ok()?))
}

fn config(certificat: Vec<u8>, cle: Vec<u8>) -> Result<ServerConfig, String> {
    let mut c = ServerConfig::builder_with_provider(Arc::new(aws_lc_rs::default_provider()))
        .with_safe_default_protocol_versions()
        .map_err(|e| e.to_string())?
        .with_no_client_auth()
        .with_single_cert(
            vec![CertificateDer::from(certificat)],
            PrivatePkcs8KeyDer::from(cle).into(),
        )
        .map_err(|e| e.to_string())?;
    c.alpn_protocols = vec![b"http/1.1".to_vec()];
    Ok(c)
}

/// La configuration TLS, avec le certificat gardé dans `dossier` (fabriqué s'il manque, s'il est
/// illisible ou trop vieux). Le garder évite un nouvel avertissement à chaque lancement.
pub fn charger(dossier: &Path, ips: &[IpAddr]) -> Result<Arc<ServerConfig>, String> {
    if let Some(c) = relire(dossier).and_then(|(c, k)| config(c, k).ok()) {
        return Ok(Arc::new(c));
    }
    let (c, k) = fabriquer(ips).map_err(|e| format!("certificat : {e}"))?;
    std::fs::create_dir_all(dossier)
        .and_then(|_| std::fs::write(dossier.join("telephone.cle.der"), &k))
        .and_then(|_| std::fs::write(dossier.join("telephone.crt.der"), &c))
        .map_err(|e| format!("certificat non enregistré : {e}"))?;
    config(c, k).map(Arc::new)
}

/// Les certificats de la liaison directe (ADR 0020). Un navigateur n'accepte un certificat reconnu par
/// son empreinte que s'il vaut 14 jours au plus. L'app en prépare donc une suite d'avance et donne
/// toutes les empreintes au téléphone : il reconnaît encore le PC après des mois sans le voir.
#[derive(Clone, Serialize, Deserialize)]
pub struct Certificats {
    /// La clé privée (PKCS#8), commune à la suite. En hexadécimal.
    cle: String,
    suite: Vec<Maillon>,
}

#[derive(Clone, Serialize, Deserialize)]
struct Maillon {
    /// Début de service, en jours depuis 1970.
    jour: i64,
    certificat: String,
}

/// Durée de service d'un maillon. Il vaut un jour de plus de chaque côté, pour les horloges décalées.
const SERVICE_J: i64 = 11;
/// L'avance préparée.
const AVANCE_J: i64 = 370;

fn aujourd_hui() -> i64 {
    chrono::Utc::now().timestamp().div_euclid(86_400)
}

fn deshexa(t: &str) -> Option<Vec<u8>> {
    (0..t.len())
        .step_by(2)
        .map(|i| u8::from_str_radix(t.get(i..i + 2)?, 16).ok())
        .collect()
}

impl Certificats {
    /// Relit la suite, retire le passé et la prolonge. L'enregistrer garde les téléphones reliés.
    pub fn charger(dossier: &Path) -> Result<Self, String> {
        let fichier = dossier.join("telephone-direct.json");
        let ancienne = std::fs::read(&fichier)
            .ok()
            .and_then(|t| serde_json::from_slice::<Self>(&t).ok())
            .filter(|c| c.resolveur().is_ok());
        let c = Self::prolonger(ancienne, aujourd_hui())?;
        let tmp = dossier.join("telephone-direct.json.tmp");
        std::fs::create_dir_all(dossier)
            .and_then(|_| std::fs::write(&tmp, serde_json::to_vec(&c)?))
            .and_then(|_| std::fs::rename(&tmp, &fichier))
            .map_err(|e| format!("certificats non enregistrés : {e}"))?;
        Ok(c)
    }

    fn prolonger(ancienne: Option<Self>, jour: i64) -> Result<Self, String> {
        let dire = |e: rcgen::Error| format!("certificat : {e}");
        let (mut c, cle) = match ancienne {
            Some(c) => {
                let der = deshexa(&c.cle).ok_or("clé illisible")?;
                let cle = KeyPair::try_from(der).map_err(dire)?;
                (c, cle)
            }
            None => {
                let cle = KeyPair::generate().map_err(dire)?;
                let c = Self {
                    cle: crate::hexa(&cle.serialize_der()),
                    suite: Vec::new(),
                };
                (c, cle)
            }
        };
        c.suite.retain(|m| m.jour + SERVICE_J > jour);
        let mut debut = c.suite.last().map_or(jour, |m| m.jour + SERVICE_J);
        while debut < jour + AVANCE_J {
            let mut p = CertificateParams::new(vec!["copilote.local".to_owned()]).map_err(dire)?;
            p.distinguished_name
                .push(DnType::CommonName, "Copilote SC, panneau du téléphone");
            let minuit = |j: i64| {
                time::OffsetDateTime::from_unix_timestamp(j * 86_400).map_err(|e| e.to_string())
            };
            p.not_before = minuit(debut - 1)?;
            p.not_after = minuit(debut + SERVICE_J + 1)?;
            c.suite.push(Maillon {
                jour: debut,
                certificat: crate::hexa(p.self_signed(&cle).map_err(dire)?.der()),
            });
            debut += SERVICE_J;
        }
        Ok(c)
    }

    /// SHA-256 de chaque certificat encore utile, celui du jour d'abord. En base64 pour les URL.
    pub fn empreintes(&self) -> Vec<String> {
        let jour = aujourd_hui();
        self.suite
            .iter()
            .filter(|m| m.jour + SERVICE_J > jour)
            .filter_map(|m| Some(base64url(&Sha256::digest(deshexa(&m.certificat)?))))
            .collect()
    }

    /// Présente le certificat du jour, même si l'app reste ouverte pendant un changement.
    pub fn resolveur(&self) -> Result<Arc<dyn ResolvesServerCert>, String> {
        Ok(Arc::new(self.du_jour()?))
    }

    fn du_jour(&self) -> Result<DuJour, String> {
        let cle = PrivatePkcs8KeyDer::from(deshexa(&self.cle).ok_or("clé illisible")?);
        let signe = aws_lc_rs::sign::any_ecdsa_type(&cle.into()).map_err(|e| e.to_string())?;
        let suite = self
            .suite
            .iter()
            .map(|m| {
                let c = CertificateDer::from(deshexa(&m.certificat)?);
                Some((
                    m.jour,
                    Arc::new(CertifiedKey::new(vec![c], Arc::clone(&signe))),
                ))
            })
            .collect::<Option<Vec<_>>>()
            .ok_or("certificat illisible")?;
        Ok(DuJour(suite))
    }
}

#[derive(Debug)]
struct DuJour(Vec<(i64, Arc<CertifiedKey>)>);

impl DuJour {
    fn choisir(&self, jour: i64) -> Option<Arc<CertifiedKey>> {
        let i = self.0.partition_point(|(debut, _)| *debut <= jour);
        Some(Arc::clone(&self.0.get(i.saturating_sub(1))?.1))
    }
}

impl ResolvesServerCert for DuJour {
    fn resolve(&self, _: ClientHello<'_>) -> Option<Arc<CertifiedKey>> {
        self.choisir(aujourd_hui())
    }
}

fn base64url(o: &[u8]) -> String {
    const A: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
    o.chunks(3)
        .flat_map(|t| {
            let n = t.iter().fold(0u32, |n, b| n << 8 | u32::from(*b)) << (8 * (3 - t.len()));
            (0..=t.len()).map(move |i| A[(n >> (18 - 6 * i) & 63) as usize] as char)
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn le_certificat_est_garde_et_refait_s_il_est_abime() {
        let d = std::env::temp_dir().join(format!("copilote-cert-{}", crate::hasard(4)));
        charger(&d, &["192.168.1.20".parse().unwrap()]).unwrap();
        let avant = std::fs::read(d.join("telephone.crt.der")).unwrap();
        charger(&d, &[]).unwrap();
        assert_eq!(avant, std::fs::read(d.join("telephone.crt.der")).unwrap());
        std::fs::write(d.join("telephone.cle.der"), b"abime").unwrap();
        charger(&d, &[]).unwrap();
        assert_ne!(avant, std::fs::read(d.join("telephone.crt.der")).unwrap());
    }

    #[test]
    fn la_suite_tient_un_an_et_garde_ses_empreintes() {
        let c = Certificats::prolonger(None, 20_000).unwrap();
        assert!(c.suite.last().unwrap().jour + SERVICE_J >= 20_000 + AVANCE_J);
        // Un mois plus tard : le passé s'en va, la suite connue du téléphone reste la même.
        let d = Certificats::prolonger(Some(c.clone()), 20_030).unwrap();
        assert_eq!(d.suite[0].jour, 20_022);
        assert!(c
            .suite
            .iter()
            .any(|m| m.certificat == d.suite[0].certificat));
        assert_eq!(c.cle, d.cle);
        let r = d.du_jour().unwrap();
        for (jour, i) in [(20_022, 0), (20_032, 0), (20_033, 1), (20_050, 2)] {
            assert!(Arc::ptr_eq(&r.choisir(jour).unwrap(), &r.0[i].1), "{jour}");
        }
    }

    #[test]
    fn base64_pour_les_url() {
        assert_eq!(base64url(&[0xfb, 0xff, 0xfe, 0x01]), "-__-AQ");
        assert_eq!(base64url(&[0; 32]).len(), 43);
    }
}
