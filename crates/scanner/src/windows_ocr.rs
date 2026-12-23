//! Capture GDI de l'écran principal puis OCR de Windows (Windows.Media.Ocr, hors ligne).

use windows::Graphics::Imaging::{BitmapAlphaMode, BitmapPixelFormat, SoftwareBitmap};
use windows::Media::Ocr::OcrEngine;
use windows::Storage::Streams::DataWriter;
use windows::Win32::Graphics::Gdi::{
    BitBlt, CreateCompatibleBitmap, CreateCompatibleDC, DeleteDC, DeleteObject, GetDC, GetDIBits,
    ReleaseDC, SelectObject, BITMAPINFO, BITMAPINFOHEADER, BI_RGB, DIB_RGB_COLORS, SRCCOPY,
};
use windows::Win32::UI::WindowsAndMessaging::{GetSystemMetrics, SM_CXSCREEN, SM_CYSCREEN};

fn capturer() -> Result<(i32, i32, Vec<u8>), String> {
    unsafe {
        let l = GetSystemMetrics(SM_CXSCREEN);
        let h = GetSystemMetrics(SM_CYSCREEN);
        let ecran = GetDC(None);
        let mem = CreateCompatibleDC(Some(ecran));
        let image = CreateCompatibleBitmap(ecran, l, h);
        let avant = SelectObject(mem, image.into());
        let copie = BitBlt(mem, 0, 0, l, h, Some(ecran), 0, 0, SRCCOPY);
        let mut info = BITMAPINFO {
            bmiHeader: BITMAPINFOHEADER {
                biSize: std::mem::size_of::<BITMAPINFOHEADER>() as u32,
                biWidth: l,
                biHeight: -h,
                biPlanes: 1,
                biBitCount: 32,
                biCompression: BI_RGB.0,
                ..Default::default()
            },
            ..Default::default()
        };
        let mut pixels = vec![0u8; (l * h * 4) as usize];
        let lues = GetDIBits(
            mem,
            image,
            0,
            h as u32,
            Some(pixels.as_mut_ptr().cast()),
            &mut info,
            DIB_RGB_COLORS,
        );
        SelectObject(mem, avant);
        let _ = DeleteObject(image.into());
        let _ = DeleteDC(mem);
        ReleaseDC(None, ecran);
        copie.map_err(|e| format!("capture : {e}"))?;
        if lues == 0 {
            return Err("capture : image vide".into());
        }
        Ok((l, h, pixels))
    }
}

pub fn lire_ecran() -> Result<Vec<String>, String> {
    let (l, h, pixels) = capturer()?;
    let err = |e: windows::core::Error| e.to_string();
    let ecrivain = DataWriter::new().map_err(err)?;
    ecrivain.WriteBytes(&pixels).map_err(err)?;
    let tampon = ecrivain.DetachBuffer().map_err(err)?;
    let image = SoftwareBitmap::CreateCopyWithAlphaFromBuffer(
        &tampon,
        BitmapPixelFormat::Bgra8,
        l,
        h,
        BitmapAlphaMode::Ignore,
    )
    .map_err(err)?;
    let moteur = OcrEngine::TryCreateFromUserProfileLanguages().map_err(err)?;
    let resultat = moteur
        .RecognizeAsync(&image)
        .map_err(err)?
        .join()
        .map_err(err)?;
    let mut lignes = Vec::new();
    for ligne in resultat.Lines().map_err(err)? {
        lignes.push(ligne.Text().map_err(err)?.to_string());
    }
    Ok(lignes)
}
