/**
 * Image binary magic-byte, extension, dimension (<= 6000px), and filename helpers.
 * Pure TypeScript (no @/ aliases, no next/* imports) so `node --test` runs directly.
 */

export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024; // 4 MiB (4,194,304 bytes)
export const MAX_MULTIPART_BYTES = MAX_UPLOAD_BYTES + 64 * 1024; // 64 KiB multipart overhead
export const MAX_IMAGE_DIMENSION = 6000;

export type AllowedImageMime = "image/jpeg" | "image/png" | "image/webp";

export interface ImageDimensions {
  width: number;
  height: number;
}

const MIME_TO_EXTENSIONS: Record<AllowedImageMime, readonly string[]> = {
  "image/jpeg": ["jpg", "jpeg"],
  "image/png": ["png"],
  "image/webp": ["webp"],
};

const MIME_TO_CANONICAL_EXT: Record<AllowedImageMime, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export function isAllowedImageMime(value: string): value is AllowedImageMime {
  return (
    value === "image/jpeg" ||
    value === "image/png" ||
    value === "image/webp"
  );
}

export function extractFileExtension(filename: string): string | null {
  const base = filename.split(/[\\/]/).pop()?.trim() ?? "";
  const dotIndex = base.lastIndexOf(".");
  if (dotIndex <= 0 || dotIndex === base.length - 1) return null;
  return base.slice(dotIndex + 1).toLowerCase();
}

export function doesExtensionMatchMime(
  filename: string,
  mime: AllowedImageMime,
): boolean {
  const ext = extractFileExtension(filename);
  if (!ext) return false;
  return MIME_TO_EXTENSIONS[mime].includes(ext);
}

export function detectImageMimeFromMagicBytes(
  bytes: Uint8Array,
): AllowedImageMime | null {
  // JPEG: FF D8 FF
  if (
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  ) {
    return "image/jpeg";
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }

  // WebP: "RIFF" (0..3) + "WEBP" (8..11)
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }

  return null;
}

function parsePngDimensions(bytes: Uint8Array): ImageDimensions | null {
  if (bytes.length < 24) return null;
  // First chunk must be IHDR ("IHDR" at bytes 12..15)
  if (
    bytes[12] !== 0x49 ||
    bytes[13] !== 0x48 ||
    bytes[14] !== 0x44 ||
    bytes[15] !== 0x52
  ) {
    return null;
  }
  const width =
    ((bytes[16] << 24) >>> 0) +
    (bytes[17] << 16) +
    (bytes[18] << 8) +
    bytes[19];
  const height =
    ((bytes[20] << 24) >>> 0) +
    (bytes[21] << 16) +
    (bytes[22] << 8) +
    bytes[23];
  if (width <= 0 || height <= 0) return null;
  return { width, height };
}

function parseJpegDimensions(bytes: Uint8Array): ImageDimensions | null {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) {
    return null;
  }

  let offset = 2;
  while (offset < bytes.length) {
    if (bytes[offset] !== 0xff) return null;
    while (offset < bytes.length && bytes[offset] === 0xff) {
      offset += 1;
    }
    if (offset >= bytes.length) return null;

    const marker = bytes[offset];
    offset += 1;

    // Markers without length payload: stuffed 0x00, TEM (0x01), RST0-RST7 (0xD0..0xD7)
    if (
      marker === 0x00 ||
      marker === 0x01 ||
      (marker >= 0xd0 && marker <= 0xd7)
    ) {
      continue;
    }
    // EOI (0xD9) or SOS (0xDA) ends header scanning
    if (marker === 0xd9 || marker === 0xda) {
      break;
    }

    if (offset + 2 > bytes.length) return null;
    const segmentLength = (bytes[offset] << 8) | bytes[offset + 1];
    if (segmentLength < 2 || offset + segmentLength > bytes.length) {
      return null;
    }

    const isStartOfFrame =
      (marker >= 0xc0 && marker <= 0xc3) ||
      (marker >= 0xc5 && marker <= 0xc7) ||
      (marker >= 0xc9 && marker <= 0xcb) ||
      (marker >= 0xcd && marker <= 0xcf);

    if (isStartOfFrame) {
      if (segmentLength < 7) return null;
      const height = (bytes[offset + 3] << 8) | bytes[offset + 4];
      const width = (bytes[offset + 5] << 8) | bytes[offset + 6];
      if (width <= 0 || height <= 0) return null;
      return { width, height };
    }

    offset += segmentLength;
  }

  return null;
}

function parseWebpDimensions(bytes: Uint8Array): ImageDimensions | null {
  if (bytes.length < 16) return null;
  const chunk = String.fromCharCode(
    bytes[12],
    bytes[13],
    bytes[14],
    bytes[15],
  );

  // Lossy VP8
  if (chunk === "VP8 ") {
    if (bytes.length < 30) return null;
    if (bytes[23] !== 0x9d || bytes[24] !== 0x01 || bytes[25] !== 0x2a) {
      return null;
    }
    const width = (bytes[26] | (bytes[27] << 8)) & 0x3fff;
    const height = (bytes[28] | (bytes[29] << 8)) & 0x3fff;
    if (width <= 0 || height <= 0) return null;
    return { width, height };
  }

  // Lossless VP8L
  if (chunk === "VP8L") {
    if (bytes.length < 25 || bytes[20] !== 0x2f) return null;
    const bits =
      bytes[21] |
      (bytes[22] << 8) |
      (bytes[23] << 16) |
      ((bytes[24] << 24) >>> 0);
    const width = (bits & 0x3fff) + 1;
    const height = ((bits >> 14) & 0x3fff) + 1;
    if (width <= 0 || height <= 0) return null;
    return { width, height };
  }

  // Extended VP8X
  if (chunk === "VP8X") {
    if (bytes.length < 30) return null;
    const width =
      1 + (bytes[24] | (bytes[25] << 8) | (bytes[26] << 16));
    const height =
      1 + (bytes[27] | (bytes[28] << 8) | (bytes[29] << 16));
    if (width <= 0 || height <= 0) return null;
    return { width, height };
  }

  return null;
}

export function parseImageDimensions(
  bytes: Uint8Array,
  mime: AllowedImageMime,
): ImageDimensions | null {
  if (mime === "image/png") return parsePngDimensions(bytes);
  if (mime === "image/jpeg") return parseJpegDimensions(bytes);
  return parseWebpDimensions(bytes);
}

export type ImageValidationResult =
  | {
      ok: true;
      mime: AllowedImageMime;
      extension: string;
      dimensions: ImageDimensions;
    }
  | { ok: false; status: 400 | 413; error: string };

export function validateImageUploadBuffer(input: {
  filename: string;
  declaredMime: string;
  declaredSize: number;
  bytes: Uint8Array;
}): ImageValidationResult {
  if (input.declaredSize <= 0 || input.bytes.byteLength <= 0) {
    return { ok: false, status: 400, error: "Uploaded file is empty." };
  }

  if (
    input.declaredSize > MAX_UPLOAD_BYTES ||
    input.bytes.byteLength > MAX_UPLOAD_BYTES
  ) {
    return {
      ok: false,
      status: 413,
      error: "Image exceeds the 4 MB upload limit.",
    };
  }

  if (input.declaredSize !== input.bytes.byteLength) {
    return {
      ok: false,
      status: 400,
      error: "Uploaded file size does not match file contents.",
    };
  }

  if (!isAllowedImageMime(input.declaredMime)) {
    return {
      ok: false,
      status: 400,
      error: "Only JPEG, PNG, and WebP images are allowed.",
    };
  }

  if (!doesExtensionMatchMime(input.filename, input.declaredMime)) {
    return {
      ok: false,
      status: 400,
      error: "File extension does not match the declared image type.",
    };
  }

  const detectedMime = detectImageMimeFromMagicBytes(input.bytes);
  if (!detectedMime || detectedMime !== input.declaredMime) {
    return {
      ok: false,
      status: 400,
      error: "File contents do not match a valid JPEG, PNG, or WebP image.",
    };
  }

  const dimensions = parseImageDimensions(input.bytes, detectedMime);
  if (!dimensions) {
    return {
      ok: false,
      status: 400,
      error: "Could not read valid image dimensions from file header.",
    };
  }

  if (
    dimensions.width > MAX_IMAGE_DIMENSION ||
    dimensions.height > MAX_IMAGE_DIMENSION
  ) {
    return {
      ok: false,
      status: 400,
      error: `Image dimensions (${dimensions.width}x${dimensions.height}) exceed the ${MAX_IMAGE_DIMENSION}px limit.`,
    };
  }

  return {
    ok: true,
    mime: detectedMime,
    extension: MIME_TO_CANONICAL_EXT[detectedMime],
    dimensions,
  };
}

export function generateSafeStoragePath(
  extension: string,
  now: Date = new Date(),
  uuid: string = crypto.randomUUID(),
): string {
  const year = String(now.getUTCFullYear());
  const month = String(now.getUTCMonth() + 1).padStart(2, "0");
  return `articles/${year}/${month}/${uuid}.${extension}`;
}
