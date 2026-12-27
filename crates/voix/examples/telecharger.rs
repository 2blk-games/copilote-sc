//! Télécharge les vrais modèles par le chemin de l'app : `cargo run -p voix --example telecharger -- <dossier>`.
//! La CI s'en sert sous Windows avant d'essayer le moteur.

use std::path::PathBuf;

fn main() -> Result<(), String> {
    let dossier = PathBuf::from(std::env::args().nth(1).ok_or("dossier attendu")?);
    for m in &voix::MODELES {
        let mut palier = 0;
        m.telecharger(&dossier, &mut |etape, n| {
            let p = n * 4 / m.taille;
            if p != palier {
                palier = p;
                eprintln!("{} : {etape:?} {} %", m.id, p * 25);
            }
            true
        })?;
        println!("{}", m.chemin(&dossier).display());
    }
    Ok(())
}
