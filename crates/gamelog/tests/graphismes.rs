//! Lecture du matériel et du bilan de performances sur un vrai extrait de Game.log 5.0.205.51942.

use gamelog::graphismes::lire;

const JOURNAL: &str = include_str!("../../../fixtures/gamelog/5.0.0-graphismes.log");

#[test]
fn lit_le_materiel_et_l_image() {
    let m = lire(JOURNAL).materiel;
    assert_eq!(m.carte.as_deref(), Some("NVIDIA GeForce RTX 5070"));
    assert_eq!(m.vram_mo, Some(11943));
    assert_eq!(m.pilote.as_deref(), Some("621.47"));
    assert_eq!((m.coeurs_logiques, m.memoire_mo), (Some(16), Some(32684)));
    assert_eq!((m.largeur, m.hauteur), (Some(2560), Some(1440)));
    assert_eq!((m.hz, m.rendu), (Some(144.001), Some((1707, 960))));
    assert_eq!(m.mode_fenetre.as_deref(), Some("Borderless"));
    assert_eq!(m.hdr, Some(false));
    assert!(m.vulkan && m.dlss_disponible && !m.dlss_demarre);
}

#[test]
fn lit_le_bilan_de_fin_de_partie() {
    let b = lire(JOURNAL).bilans;
    assert_eq!(b.len(), 1);
    let b = &b[0];
    assert_eq!(b.version.as_deref(), Some("5.0.205.51942"));
    assert_eq!((b.images_s, b.image_ms), (62.9, 15.9));
    assert_eq!((b.principal_ms, b.carte_ms), (10.1, Some(7.4)));
    assert_eq!(b.tranches[..3], [72.2, 0.4, 27.0]);
    assert_eq!((b.duree_s, b.memoire_max_mo), (5210, Some(30476)));
    assert_eq!(b.ts_ms, 1_798_120_904_181);
}

#[test]
fn ecarte_les_valeurs_absurdes_et_les_passages_courts() {
    // Ligne réelle du 20 décembre : la carte graphique à 0 image par seconde.
    let absurde = JOURNAL.replace("135.1 FPS ( 7.4 ms)", "0.0 FPS (38124084.3 ms)");
    assert_eq!(lire(&absurde).bilans[0].carte_ms, None);
    assert!(lire(&JOURNAL.replace("327734", "603")).bilans.is_empty());
    assert!(lire("=== Level Profile Statistics===\nFrames : 9")
        .bilans
        .is_empty());
}

#[test]
fn en_directx_la_carte_est_celle_qui_a_de_la_memoire() {
    let dx: String = JOURNAL
        .lines()
        .filter(|l| !l.contains("[VK]"))
        .map(|l| format!("{l}\n"))
        .collect();
    let m = lire(&dx).materiel;
    assert_eq!(m.carte.as_deref(), Some("NVIDIA GeForce RTX 5070"));
    assert!(!m.vulkan && m.vram_mo == Some(11943));
}

/// Un portable à deux puces, monté à partir de l'extrait réel : aucun journal de ce genre n'est disponible.
#[test]
fn signale_un_jeu_lance_sur_la_petite_puce() {
    let deux = JOURNAL
        .replace("Microsoft Basic Render Driver", "Intel(R) UHD Graphics")
        .replace("video memory: 0 MB", "video memory: 128 MB");
    assert_eq!(lire(&deux).materiel.meilleure_carte, None);
    let petite = deux.replace(
        "Device (NVIDIA GeForce RTX 5070)",
        "Device (Intel(R) UHD Graphics)",
    );
    let m = lire(&petite).materiel;
    assert_eq!(m.carte.as_deref(), Some("Intel(R) UHD Graphics"));
    assert_eq!(m.vram_mo, Some(128));
    assert_eq!(
        m.meilleure_carte.as_deref(),
        Some("NVIDIA GeForce RTX 5070")
    );
}

#[test]
fn trouve_la_memoire_quand_vulkan_nomme_la_carte_autrement() {
    let m = lire(&JOURNAL.replace(
        "Device (NVIDIA GeForce RTX 5070)",
        "Device (NVIDIA RTX 5070)",
    ))
    .materiel;
    assert_eq!(
        (m.carte.as_deref(), m.vram_mo),
        (Some("NVIDIA RTX 5070"), Some(11943))
    );
}
