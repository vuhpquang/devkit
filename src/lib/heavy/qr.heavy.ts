import QRCode from "qrcode";
import jsQR from "jsqr";

export type Level = "L" | "M" | "Q" | "H";

export const qrSvg = (text: string, level: Level, margin: number) => QRCode.toString(text, { type: "svg", errorCorrectionLevel: level, margin });

/** Reads a QR code from pixels; null when there is none. */
export const readQr = (rgba: Uint8ClampedArray, width: number, height: number): string | null => jsQR(rgba, width, height)?.data ?? null;
