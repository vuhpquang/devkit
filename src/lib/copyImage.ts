/** Puts a PNG on the clipboard. The bytes come as a promise: WebKit only allows this while the click is handled. */
export async function copyPng(png: Promise<Uint8Array>): Promise<void> {
  const blob = png.then((b) => new Blob([b as BlobPart], { type: "image/png" }));
  await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
}
