import { MAX_UPLOAD_BYTES, MediaError, readBoundedBody, sanitizeImage } from "./image.ts";

export interface MediaAssociation {
  asset_id: string;
  owner_id: string;
  listing_id: string;
  state: string;
  bucket: string;
  object_path: string;
  derivative_path: string;
  content_type?: string;
  width?: number;
  height?: number;
  sha256?: string;
}

export interface MediaBackend {
  uploadContext(request: Request, assetId: string): Promise<MediaAssociation>;
  deliveryContext(request: Request, assetId: string): Promise<MediaAssociation>;
  claim(context: MediaAssociation, digest: string): Promise<MediaAssociation>;
  write(context: MediaAssociation, path: string, bytes: Uint8Array, type: string): Promise<void>;
  read(context: MediaAssociation, path: string): Promise<Uint8Array>;
  finish(context: MediaAssociation, result: Record<string, unknown>): Promise<void>;
  fail(context: MediaAssociation): Promise<void>;
}

function json(value: unknown, status = 200): Response {
  return Response.json(value, {
    status,
    headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
  });
}

function result(context: MediaAssociation): Record<string, unknown> {
  return {
    asset_id: context.asset_id,
    state: "validated",
    width: context.width,
    height: context.height,
    content_type: "image/jpeg",
  };
}

export function mediaHandler(backend: MediaBackend) {
  return async (request: Request): Promise<Response> => {
    try {
      const match = new URL(request.url).pathname.match(
        /\/listing-media\/([0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})\/?$/i,
      );
      if (!match) throw new MediaError("FORBIDDEN_OR_NOT_FOUND", 404);
      const assetId = match[1];
      if (request.method === "GET") {
        const context = await backend.deliveryContext(request, assetId);
        if (context.state !== "validated" || !context.derivative_path) {
          throw new MediaError("FORBIDDEN_OR_NOT_FOUND", 404);
        }
        const bytes = await backend.read(context, context.derivative_path);
        // Recheck visibility after Storage I/O so pause, reassignment, and revocation take effect.
        await backend.deliveryContext(request, assetId);
        return new Response(bytes, {
          headers: {
            "Content-Type": "image/jpeg",
            "Content-Length": String(bytes.length),
            "Cache-Control": "private, no-store, max-age=0",
            "X-Content-Type-Options": "nosniff",
            "Content-Disposition": 'inline; filename="listing-photo.jpg"',
          },
        });
      }
      if (request.method !== "POST") return json({ error: { code: "METHOD_NOT_ALLOWED" } }, 405);
      const initial = await backend.uploadContext(request, assetId);
      const bytes = await readBoundedBody(request);
      const digest = [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))]
        .map((n) => n.toString(16).padStart(2, "0")).join("");
      const context = await backend.claim(initial, digest);
      if (context.state === "validated") return json(result(context));
      if (context.state !== "processing") throw new MediaError("INVALID_TRANSITION", 409);
      await backend.write(context, context.object_path, bytes, "application/octet-stream");
      let image;
      try {
        image = sanitizeImage(bytes, request.headers.get("content-type") ?? "");
      } catch (error) {
        await backend.fail(context);
        throw error;
      }
      await backend.write(context, context.derivative_path, image.bytes, image.contentType);
      await backend.finish(context, {
        sha256: digest,
        original_bytes: bytes.length,
        derivative_bytes: image.bytes.length,
        width: image.width,
        height: image.height,
        source_type: image.sourceType,
        content_type: image.contentType,
      });
      return json(result({ ...context, width: image.width, height: image.height }));
    } catch (error) {
      if (error instanceof MediaError) return json({ error: { code: error.code } }, error.status);
      return json({ error: { code: "TEMPORARILY_UNAVAILABLE" } }, 503);
    }
  };
}

export { MAX_UPLOAD_BYTES };
