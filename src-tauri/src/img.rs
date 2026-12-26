//! Tauri commands for Image Converter and Image Resize; the work is in `img_core.rs`.
//!
//! The image travels as a raw IPC body (no JSON number arrays); options ride in the `x-devkit-options` header.
//! The response is the encoded file, prefixed with 8 bytes: output width and height (u32 little-endian).

use crate::img_core::{convert, info, ImageInfo, Options};
use tauri::ipc::{InvokeBody, Request, Response};

const MAX_INPUT: usize = 200 * 1024 * 1024;

fn body(request: &Request<'_>) -> Result<Vec<u8>, String> {
    match request.body() {
        InvokeBody::Raw(b) if b.len() <= MAX_INPUT => Ok(b.clone()),
        InvokeBody::Raw(_) => Err("That file is over 200 MB.".into()),
        _ => Err("Expected the image as raw bytes.".into()),
    }
}

#[tauri::command]
pub async fn image_convert(request: Request<'_>) -> Result<Response, String> {
    let data = body(&request)?;
    let opts: Options = request
        .headers()
        .get("x-devkit-options")
        .and_then(|v| v.to_str().ok())
        .ok_or("Missing options")
        .and_then(|s| serde_json::from_str(s).map_err(|_| "Bad options"))?;
    let (bytes, w, h) = tauri::async_runtime::spawn_blocking(move || convert(&data, &opts))
        .await
        .map_err(|e| e.to_string())??;
    let mut out = Vec::with_capacity(bytes.len() + 8);
    out.extend_from_slice(&w.to_le_bytes());
    out.extend_from_slice(&h.to_le_bytes());
    out.extend_from_slice(&bytes);
    Ok(Response::new(out))
}

#[tauri::command]
pub async fn image_info(request: Request<'_>) -> Result<ImageInfo, String> {
    let data = body(&request)?;
    tauri::async_runtime::spawn_blocking(move || info(&data)).await.map_err(|e| e.to_string())?
}
