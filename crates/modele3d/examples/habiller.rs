//! Habille une tenue à la main : `cargo run --release -p modele3d --example habiller -- <tenue.glb> <paquet> <sortie.glb>`
fn main() {
    let a: Vec<String> = std::env::args().skip(1).collect();
    let avant = std::fs::read(&a[0]).expect("modèle illisible");
    let debut = std::time::Instant::now();
    let apres = modele3d::habiller(&avant, a[1].as_ref()).expect("modèle refusé");
    println!(
        "{} -> {} Mo, {} ms",
        avant.len() / 1_000_000,
        apres.len() / 1_000_000,
        debut.elapsed().as_millis()
    );
    std::fs::write(&a[2], apres).expect("écriture impossible");
}
