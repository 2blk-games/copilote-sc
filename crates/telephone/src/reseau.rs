//! Les adresses du PC sur le réseau de la maison, et le tri de qui a le droit de parler au serveur.

use std::net::{IpAddr, Ipv4Addr, UdpSocket};

use serde::Serialize;

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Adresse {
    pub ip: Ipv4Addr,
    /// Nom de la carte réseau dans Windows (« Ethernet », « Wi-Fi »).
    pub carte: String,
}

/// Une adresse du réseau local (ou ce PC lui-même). Le reste d'Internet n'est jamais servi, même si
/// une box redirige le port par erreur.
pub fn locale(ip: IpAddr) -> bool {
    match ip.to_canonical() {
        IpAddr::V4(a) => a.is_private() || a.is_loopback() || a.is_link_local(),
        IpAddr::V6(a) => a.is_loopback() || a.is_unique_local() || a.is_unicast_link_local(),
    }
}

/// Une carte fabriquée par un logiciel (machine virtuelle, VPN) : le téléphone n'est pas derrière.
fn virtuelle(nom: &str) -> bool {
    let n = nom.to_lowercase();
    [
        "vethernet",
        "virtualbox",
        "vmware",
        "vmnet",
        "docker",
        "wsl",
        "tailscale",
        "zerotier",
        "hamachi",
        "radmin",
        "vpn",
        "wireguard",
        "tap",
        "tun",
        "bluetooth",
    ]
    .iter()
    .any(|m| n.contains(m))
}

/// L'adresse de la carte qui mène à Internet. Aucun paquet n'est envoyé : `connect` en UDP demande
/// seulement au système quelle carte il prendrait.
fn principale() -> Option<Ipv4Addr> {
    let s = UdpSocket::bind((Ipv4Addr::UNSPECIFIED, 0)).ok()?;
    s.connect((Ipv4Addr::new(192, 0, 2, 1), 9)).ok()?;
    match s.local_addr().ok()?.ip() {
        IpAddr::V4(a) => Some(a),
        IpAddr::V6(_) => None,
    }
}

fn trier(mut l: Vec<Adresse>, principale: Option<Ipv4Addr>) -> Vec<Adresse> {
    l.retain(|a| a.ip.is_private());
    l.sort_by_key(|a| (virtuelle(&a.carte), Some(a.ip) != principale, a.ip));
    l
}

/// Les adresses où un téléphone peut joindre ce PC, la plus probable d'abord.
pub fn adresses() -> Vec<Adresse> {
    let l = if_addrs::get_if_addrs()
        .unwrap_or_default()
        .into_iter()
        .filter_map(|i| match i.ip() {
            IpAddr::V4(ip) => Some(Adresse { ip, carte: i.name }),
            IpAddr::V6(_) => None,
        })
        .collect();
    trier(l, principale())
}

/// Où un téléphone déjà relié peut retrouver ce PC : ses adresses du moment, puis son nom sur le
/// réseau local (Windows et Android savent le résoudre), qui survit à un changement d'adresse.
pub fn hotes() -> Vec<String> {
    let mut l: Vec<String> = adresses().iter().map(|a| a.ip.to_string()).collect();
    let nom = std::env::var("COMPUTERNAME")
        .unwrap_or_default()
        .to_lowercase();
    if !nom.is_empty() && nom.chars().all(|c| c.is_ascii_alphanumeric() || c == '-') {
        l.push(format!("{nom}.local"));
    }
    l
}

/// Un QR code prêt à dessiner : la taille du carré et le tracé SVG de ses cases noires.
#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Qr {
    pub taille: usize,
    pub trace: String,
}

pub fn qr(texte: &str) -> Result<Qr, String> {
    let c = qrcode::QrCode::with_error_correction_level(texte, qrcode::EcLevel::M)
        .map_err(|e| e.to_string())?;
    let taille = c.width();
    let trace = c
        .to_colors()
        .iter()
        .enumerate()
        .filter(|(_, x)| **x == qrcode::Color::Dark)
        .map(|(i, _)| format!("M{} {}h1v1h-1z", i % taille, i / taille))
        .collect();
    Ok(Qr { taille, trace })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn seul_le_reseau_local_est_servi() {
        for ip in [
            "192.168.1.20",
            "10.0.0.4",
            "172.20.1.1",
            "127.0.0.1",
            "::ffff:192.168.1.2",
        ] {
            assert!(locale(ip.parse().unwrap()), "{ip}");
        }
        for ip in ["8.8.8.8", "172.32.0.1", "::ffff:8.8.8.8", "2001:db8::1"] {
            assert!(!locale(ip.parse().unwrap()), "{ip}");
        }
    }

    #[test]
    fn la_carte_principale_passe_devant_et_les_virtuelles_derriere() {
        let a = |ip: &str, carte: &str| Adresse {
            ip: ip.parse().unwrap(),
            carte: carte.into(),
        };
        let l = trier(
            vec![
                a("172.20.0.1", "vEthernet (WSL)"),
                a("192.168.1.9", "Wi-Fi"),
                a("127.0.0.1", "lo"),
                a("192.168.1.20", "Ethernet"),
            ],
            Some("192.168.1.20".parse().unwrap()),
        );
        let cartes: Vec<_> = l.iter().map(|x| x.carte.as_str()).collect();
        assert_eq!(cartes, ["Ethernet", "Wi-Fi", "vEthernet (WSL)"]);
    }

    #[test]
    fn le_qr_code_tient_l_adresse_et_le_code() {
        let q = qr("https://192.168.100.200:29420/#0123456789abcdef0123456789abcdef").unwrap();
        assert!(q.taille >= 29 && q.trace.starts_with("M0 0h1v1h-1z"));
    }
}
