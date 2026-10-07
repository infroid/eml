import jpeg from "npm:jpeg-js@0.4.4";
import { PNG } from "npm:pngjs@7.0.0";
import { Buffer } from "node:buffer";

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
export const MAX_DIMENSION = 4096;
export const MAX_PIXELS = 4_000_000;

export class MediaError extends Error {
  constructor(readonly code: string, readonly status = 422) {
    super(code);
  }
}

function bounds(width: number, height: number) {
  if (
    !width || !height || width > MAX_DIMENSION || height > MAX_DIMENSION ||
    width * height > MAX_PIXELS
  ) throw new MediaError("IMAGE_DIMENSIONS_EXCEEDED");
}

function pngDimensions(bytes: Uint8Array): { width: number; height: number } {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (
    bytes.length < 33 || view.getUint32(8) !== 13 ||
    String.fromCharCode(...bytes.subarray(12, 16)) !== "IHDR"
  ) {
    throw new MediaError("INVALID_IMAGE");
  }
  const width = view.getUint32(16);
  const height = view.getUint32(20);
  bounds(width, height);
  // pngjs's interlaced inflater has no output bound, so reject it before decoding.
  if (bytes[28] !== 0 || bytes[24] !== 8) throw new MediaError("UNSUPPORTED_PNG_ENCODING");
  let end = false;
  for (let offset = 8; offset + 12 <= bytes.length;) {
    const length = view.getUint32(offset);
    if (length > bytes.length - offset - 12) throw new MediaError("INVALID_IMAGE");
    const type = String.fromCharCode(...bytes.subarray(offset + 4, offset + 8));
    if (type === "acTL" || type === "fcTL" || type === "fdAT") {
      throw new MediaError("ANIMATED_IMAGE_NOT_ALLOWED");
    }
    offset += 12 + length;
    if (type === "IEND") {
      if (length !== 0 || offset !== bytes.length) throw new MediaError("INVALID_IMAGE");
      end = true;
      break;
    }
  }
  if (!end) throw new MediaError("INVALID_IMAGE");
  return { width, height };
}

function jpegDimensions(bytes: Uint8Array): { width: number; height: number } {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  for (let offset = 2; offset + 4 <= bytes.length;) {
    if (bytes[offset++] !== 0xff) throw new MediaError("INVALID_IMAGE");
    while (bytes[offset] === 0xff) offset++;
    const marker = bytes[offset++];
    if (marker === 0xd9 || marker === 0xda) break;
    const size = view.getUint16(offset);
    if (size < 2 || offset + size > bytes.length) throw new MediaError("INVALID_IMAGE");
    if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
      if (size < 8 || bytes[offset + 2] !== 8) throw new MediaError("INVALID_IMAGE");
      const height = view.getUint16(offset + 3);
      const width = view.getUint16(offset + 5);
      bounds(width, height);
      return { width, height };
    }
    offset += size;
  }
  throw new MediaError("INVALID_IMAGE");
}

export interface SanitizedImage {
  bytes: Uint8Array;
  width: number;
  height: number;
  sourceType: "image/jpeg" | "image/png";
  contentType: "image/jpeg";
}

export function sanitizeImage(bytes: Uint8Array, declaredType: string): SanitizedImage {
  if (bytes.length === 0 || bytes.length > MAX_UPLOAD_BYTES) {
    throw new MediaError("IMAGE_SIZE_EXCEEDED", 413);
  }
  const isJpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const isPng = [137, 80, 78, 71, 13, 10, 26, 10].every((v, i) => bytes[i] === v);
  const sourceType = isJpeg ? "image/jpeg" : isPng ? "image/png" : null;
  if (!sourceType || declaredType.toLowerCase().trim() !== sourceType) {
    throw new MediaError("IMAGE_TYPE_MISMATCH");
  }
  try {
    const dimensions = isJpeg ? jpegDimensions(bytes) : pngDimensions(bytes);
    const decoded = isJpeg
      ? jpeg.decode(bytes, {
        useTArray: true,
        formatAsRGBA: true,
        tolerantDecoding: false,
        maxResolutionInMP: MAX_PIXELS / 1_000_000,
        maxMemoryUsageInMB: 96,
      })
      : PNG.sync.read(Buffer.from(bytes), { checkCRC: true });
    if (
      decoded.width !== dimensions.width || decoded.height !== dimensions.height ||
      decoded.data.length !== decoded.width * decoded.height * 4
    ) {
      throw new MediaError("INVALID_IMAGE");
    }
    // Flatten transparency to white; never carry the decoded EXIF or comments into the encoder.
    for (let i = 0; i < decoded.data.length; i += 4) {
      const alpha = decoded.data[i + 3] / 255;
      for (let channel = 0; channel < 3; channel++) {
        decoded.data[i + channel] = Math.round(
          decoded.data[i + channel] * alpha + 255 * (1 - alpha),
        );
      }
      decoded.data[i + 3] = 255;
    }
    const encoded = jpeg.encode({
      width: decoded.width,
      height: decoded.height,
      data: decoded.data,
    }, 82).data;
    if (encoded.length > MAX_UPLOAD_BYTES) throw new MediaError("IMAGE_SIZE_EXCEEDED", 413);
    return {
      bytes: new Uint8Array(encoded),
      ...dimensions,
      sourceType,
      contentType: "image/jpeg",
    };
  } catch (error) {
    if (error instanceof MediaError) throw error;
    throw new MediaError("INVALID_IMAGE");
  }
}

export async function readBoundedBody(request: Request): Promise<Uint8Array> {
  const declared = request.headers.get("content-length");
  if (declared && (!/^\d+$/.test(declared) || Number(declared) > MAX_UPLOAD_BYTES)) {
    throw new MediaError("IMAGE_SIZE_EXCEEDED", 413);
  }
  if (!request.body) throw new MediaError("INVALID_IMAGE");
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_UPLOAD_BYTES) {
        await reader.cancel();
        throw new MediaError("IMAGE_SIZE_EXCEEDED", 413);
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  return bytes;
}
