import { strict as assert } from "node:assert";
import { Buffer } from "node:buffer";
import jpeg from "npm:jpeg-js@0.4.4";
import { PNG } from "npm:pngjs@7.0.0";
import { MAX_UPLOAD_BYTES, MediaError, readBoundedBody, sanitizeImage } from "./image.ts";

function sampleJpeg(): Uint8Array {
  return jpeg.encode({ width: 2, height: 2, data: Buffer.alloc(16, 150) }, 85).data;
}

function samplePng(): Uint8Array {
  return PNG.sync.write({ width: 2, height: 2, data: Buffer.alloc(16, 150) });
}

function fails(operation: () => unknown, code: string) {
  assert.throws(operation, (error: unknown) => error instanceof MediaError && error.code === code);
}

Deno.test("media JPEG and PNG are actually decoded and re-encoded as fresh JPEG", () => {
  for (const [bytes, type] of [[sampleJpeg(), "image/jpeg"], [samplePng(), "image/png"]] as const) {
    const clean = sanitizeImage(bytes, type);
    const decoded = jpeg.decode(clean.bytes, { tolerantDecoding: false });
    assert.equal(decoded.width, 2);
    assert.equal(decoded.height, 2);
    assert.equal(clean.contentType, "image/jpeg");
  }
});

Deno.test("media rejects fake MIME, arbitrary text, truncated files, and decoder failures", () => {
  fails(() => sanitizeImage(sampleJpeg(), "image/png"), "IMAGE_TYPE_MISMATCH");
  fails(() => sanitizeImage(samplePng(), "image/jpeg"), "IMAGE_TYPE_MISMATCH");
  fails(
    () => sanitizeImage(new TextEncoder().encode("<svg></svg>"), "image/jpeg"),
    "IMAGE_TYPE_MISMATCH",
  );
  fails(() => sanitizeImage(sampleJpeg().slice(0, 50), "image/jpeg"), "INVALID_IMAGE");
  const corrupt = samplePng();
  corrupt[corrupt.length - 5] ^= 0xff;
  fails(() => sanitizeImage(corrupt, "image/png"), "INVALID_IMAGE");
});

Deno.test("media bounds dimensions before decoder allocation and rejects unsupported PNG encodings", () => {
  const png = samplePng();
  new DataView(png.buffer, png.byteOffset, png.byteLength).setUint32(16, 65_535);
  fails(() => sanitizeImage(png, "image/png"), "IMAGE_DIMENSIONS_EXCEEDED");
  const pixels = samplePng();
  const view = new DataView(pixels.buffer, pixels.byteOffset, pixels.byteLength);
  view.setUint32(16, 3000);
  view.setUint32(20, 3000);
  fails(() => sanitizeImage(pixels, "image/png"), "IMAGE_DIMENSIONS_EXCEEDED");
  const interlaced = samplePng();
  interlaced[28] = 1;
  fails(() => sanitizeImage(interlaced, "image/png"), "UNSUPPORTED_PNG_ENCODING");
  const jpg = sampleJpeg();
  const frame = jpg.findIndex((byte, i) => byte === 0xff && jpg[i + 1] === 0xc0);
  assert.ok(frame > 0);
  jpg[frame + 5] = 0xff;
  jpg[frame + 6] = 0xff;
  fails(() => sanitizeImage(jpg, "image/jpeg"), "IMAGE_DIMENSIONS_EXCEEDED");
});

Deno.test("media re-encode discards EXIF GPS and comment metadata", () => {
  const marker = new TextEncoder().encode("Exif\0\0GPS_LATITUDE=12.34;UNIT=SECRET-42");
  const comment = new TextEncoder().encode("CONTACT=PRIVATE-NUMBER");
  const base = sampleJpeg();
  const withMetadata = Buffer.concat([
    base.subarray(0, 2),
    Buffer.from([0xff, 0xe1, (marker.length + 2) >> 8, (marker.length + 2) & 255]),
    marker,
    Buffer.from([0xff, 0xfe, 0, comment.length + 2]),
    comment,
    base.subarray(2),
  ]);
  assert.ok(jpeg.decode(withMetadata).exifBuffer);
  const clean = sanitizeImage(withMetadata, "image/jpeg");
  const text = new TextDecoder().decode(clean.bytes);
  assert.ok(!text.includes("GPS_LATITUDE"));
  assert.ok(!text.includes("SECRET-42"));
  assert.ok(!text.includes("PRIVATE-NUMBER"));
  const decoded = jpeg.decode(clean.bytes);
  assert.equal(decoded.exifBuffer, undefined);
  assert.equal(decoded.comments, undefined);
});

Deno.test("media request byte limit is enforced even without or with false content-length", async () => {
  for (const length of [null, "1"]) {
    const request = new Request("https://example.invalid", {
      method: "POST",
      headers: length ? { "content-length": length } : {},
      body: new Uint8Array(MAX_UPLOAD_BYTES + 1),
    });
    await assert.rejects(
      () => readBoundedBody(request),
      (error: unknown) => error instanceof MediaError && error.code === "IMAGE_SIZE_EXCEEDED",
    );
  }
});
