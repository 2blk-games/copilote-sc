//! Le certificat TLS du PC, fabriqué par l'app et gardé dans son dossier de réglages.
//! Aucune autorité ne le signe (une adresse comme 192.168.1.20 ne peut pas en avoir) : le
//! téléphone le dit à la première visite. Sans TLS, le navigateur refuserait de garder l'écran
//! allumé, et la télémétrie passerait en clair sur le Wi-Fi.

use std::net::IpAddr;
use std::path::Path;
use std::sync::Arc;
use std::time::Duration;

use rcgen::{CertificateParams, DnType, KeyPair, SanType};
use tokio_rustls::rustls::crypto::aws_lc_rs;
use tokio_rustls::rustls::pki_types::{CertificateDer, PrivatePkcs8KeyDer};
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
}
