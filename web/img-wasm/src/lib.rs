//! The app's image engine (`src-tauri/src/img_core.rs`) as WebAssembly, for the web version.
//!
//! Plain C ABI, no wasm-bindgen. Every call takes buffers from `dk_alloc` (and frees them) and returns a pointer to
//! `u32 ok, u32 len, bytes…`; the caller frees that with `dk_free(ptr, 8 + len)`. ok = 0 → the bytes are the message.
//! The TypeScript side is `src/lib/imageEngine.ts`.

#[path = "../../../src-tauri/src/img_core.rs"]
#[allow(dead_code)]
mod img_core;

use image::{DynamicImage, RgbaImage};
use img_core::{convert, encode, info, target_size, Options};

fn layout(len: usize) -> std::alloc::Layout {
    std::alloc::Layout::from_size_align(len.max(1), 8).unwrap()
}

#[no_mangle]
pub extern "C" fn dk_alloc(len: usize) -> *mut u8 {
    unsafe { std::alloc::alloc(layout(len)) }
}

/// # Safety
/// `ptr` must come from this module with the same `len`.
#[no_mangle]
pub unsafe extern "C" fn dk_free(ptr: *mut u8, len: usize) {
    std::alloc::dealloc(ptr, layout(len))
}

/// Copies an argument out and frees it.
unsafe fn take(ptr: *mut u8, len: usize) -> Vec<u8> {
    let v = std::slice::from_raw_parts(ptr, len).to_vec();
    dk_free(ptr, len);
    v
}

fn reply(r: Result<Vec<u8>, String>) -> *mut u8 {
    let (ok, bytes) = match r {
        Ok(b) => (1u32, b),
        Err(e) => (0u32, e.into_bytes()),
    };
    unsafe {
        let p = dk_alloc(bytes.len() + 8);
        std::ptr::copy_nonoverlapping(ok.to_le_bytes().as_ptr(), p, 4);
        std::ptr::copy_nonoverlapping((bytes.len() as u32).to_le_bytes().as_ptr(), p.add(4), 4);
        std::ptr::copy_nonoverlapping(bytes.as_ptr(), p.add(8), bytes.len());
        p
    }
}

fn options(json: &[u8]) -> Result<Options, String> {
    serde_json::from_slice(json).map_err(|_| "Bad options".to_string())
}

/// Output width and height (u32 LE), then the file: the same shape the app's `image_convert` returns.
fn sized(bytes: Vec<u8>, w: u32, h: u32) -> Vec<u8> {
    let mut out = Vec::with_capacity(bytes.len() + 8);
    out.extend_from_slice(&w.to_le_bytes());
    out.extend_from_slice(&h.to_le_bytes());
    out.extend_from_slice(&bytes);
    out
}

/// # Safety
/// Both buffers come from `dk_alloc` with these lengths.
#[no_mangle]
pub unsafe extern "C" fn dk_convert(data: *mut u8, len: usize, opts: *mut u8, opts_len: usize) -> *mut u8 {
    let (data, opts) = (take(data, len), take(opts, opts_len));
    reply(options(&opts).and_then(|o| convert(&data, &o)).map(|(b, w, h)| sized(b, w, h)))
}

/// Encodes w × h RGBA pixels (an SVG the browser has rendered at its final size).
///
/// # Safety
/// Both buffers come from `dk_alloc` with these lengths.
#[no_mangle]
pub unsafe extern "C" fn dk_encode(data: *mut u8, len: usize, w: u32, h: u32, opts: *mut u8, opts_len: usize) -> *mut u8 {
    let (data, opts) = (take(data, len), take(opts, opts_len));
    reply(options(&opts).and_then(|o| {
        let img = RgbaImage::from_raw(w, h, data).ok_or("The pixels don't match the size.")?;
        let bytes = encode(&DynamicImage::ImageRgba8(img), &o)?;
        let (w, h) = if o.format == "ico" { (0, 0) } else { (w, h) };
        Ok(sized(bytes, w, h))
    }))
}

/// The size (u32 LE × 2) an SVG of w × h is rendered at under these options.
///
/// # Safety
/// `opts` comes from `dk_alloc` with this length.
#[no_mangle]
pub unsafe extern "C" fn dk_svg_size(w: u32, h: u32, opts: *mut u8, opts_len: usize) -> *mut u8 {
    let opts = take(opts, opts_len);
    reply(options(&opts).map(|o| {
        let (tw, th) = match &o.resize {
            Some(r) => target_size(w, h, r, false),
            None => img_core::clamp_size(w, h),
        };
        sized(Vec::new(), tw, th)
    }))
}

/// `ImageInfo` as JSON.
///
/// # Safety
/// `data` comes from `dk_alloc` with this length.
#[no_mangle]
pub unsafe extern "C" fn dk_info(data: *mut u8, len: usize) -> *mut u8 {
    let data = take(data, len);
    reply(info(&data).and_then(|i| serde_json::to_vec(&i).map_err(|e| e.to_string())))
}
