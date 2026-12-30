/**
 * The second way to a picture.
 *
 * Story 80c6084e (2026-12-29, "Die Aufräummaschine hat Hunger") shipped without a single picture: Runware answered every
 * request with HTTP 401 (its key had become invalid), nothing recognised that as an outage and nothing else could draw.
 * When Runware refuses, the same prompt and the same identity sheet now go to FLUX 3 Klein on OpenRouter, whose key the
 * server needs for every story text anyway. It costs 0.8 ¢ per picture (Runware ≈ 0.1–0.3 ¢), so it runs only while
 * Runware refuses. Measured on 2026-12-27: 20 of 21 planned pictures printed (docs/talea-folge-pipeline.md).
 *
 * Encore-free on purpose, so the tests and the picture lab use the same code.
 */

export const FALLBACK_IMAGE_MODEL = "black-forest-labs/flux-3-image-klein";
/** What a story's metadata and logs name as the painter while the second way is in use. */
export const FALLBACK_IMAGE_MODEL_LABEL = `openrouter:${FALLBACK_IMAGE_MODEL}`;

export type ImageRoute = "runware" | "openrouter";

/** An invalid key, an empty account or a lock does not heal by itself; a rate limit or a server error passes. */
const LASTING = new Set([401, 402, 403]);
const LASTING_MS = 10 * 60_000;
const PASSING_MS = 2 * 60_000;

/**
 * Whether the provider itself failed (0 = it was never reached). A 400 is the request's own fault and a picture the
 * safety check dropped is an answer: neither may be drawn elsewhere.
 */
export function isImageProviderOutage(status: number): boolean {
  return status === 0 || LASTING.has(status) || status === 429 || status >= 500;
}

/** Remembers for a while that Runware refuses, so the next pictures do not wait for the same refusal again. */
export function createImageRouteState(now: () => number = Date.now) {
  let downUntil = 0;
  let reason = "";
  const down = () => now() < downUntil;
  return {
    runwareDown: down,
    reason: () => (down() ? reason : ""),
    refused(status: number) {
      // A burst limit concerns the picture it hit; the others may still pass.
      if (status === 429) return;
      downUntil = now() + (LASTING.has(status) ? LASTING_MS : PASSING_MS);
      reason = status ? `HTTP ${status}` : "nicht erreichbar";
    },
    answered() { downUntil = 0; },
  };
}

const ASPECTS: Array<[string, number]> = [
  ["21:9", 21 / 9], ["2:1", 2], ["16:9", 16 / 9], ["3:2", 1.5], ["4:3", 4 / 3], ["5:4", 1.25], ["1:1", 1],
  ["4:5", 0.8], ["3:4", 0.75], ["2:3", 2 / 3], ["9:16", 9 / 16], ["1:2", 0.5], ["9:21", 9 / 21],
];

export function nearestAspectRatio(width = 1280, height = 832): string {
  const wanted = Math.log(width / height);
  return ASPECTS.reduce((best, entry) => (Math.abs(Math.log(entry[1]) - wanted) < Math.abs(Math.log(best[1]) - wanted) ? entry : best))[0];
}

export interface FallbackImageRequest {
  /** The finished prompt including the art style. */
  prompt: string;
  width?: number;
  height?: number;
  seed?: number;
  referenceImages?: string[];
  /** FLUX 3 on Runware binds `<id>` to a cell of the sheet; this endpoint takes no regions and reads the plain name. */
  referenceRegions?: Array<{ id: string; description: string }>;
}

export function fallbackImageBody(request: FallbackImageRequest): Record<string, unknown> {
  const prompt = (request.referenceRegions || []).reduce((text, region) => text.split(`<${region.id}>`).join(region.description), request.prompt);
  const references = (request.referenceImages || []).filter((url) => typeof url === "string" && url.trim());
  return {
    model: FALLBACK_IMAGE_MODEL,
    prompt,
    aspect_ratio: nearestAspectRatio(request.width, request.height),
    // The cheapest size (0.8 ¢; "1K" 0.9 ¢), 944 × 624 for a scene: the measured one.
    resolution: "768",
    output_format: "jpeg",
    ...(request.seed !== undefined ? { seed: request.seed } : {}),
    ...(references.length ? { input_references: references.map((url) => ({ type: "image_url", image_url: { url } })) } : {}),
  };
}

export interface FallbackImageResult {
  /** The picture as a data URL; undefined when this way failed too. */
  dataUrl?: string;
  status: number;
  costUSD: number;
  error?: string;
}

/** Draws one picture on OpenRouter; a busy or unreachable endpoint is asked once more. Never throws. */
export async function drawFallbackImage(request: FallbackImageRequest, options: {
  apiKey: string; fetcher?: typeof fetch; timeoutMs?: number; retryDelayMs?: number;
}): Promise<FallbackImageResult> {
  const fetcher = options.fetcher || fetch;
  const body = JSON.stringify(fallbackImageBody(request));
  let result: FallbackImageResult = { status: 0, costUSD: 0 };
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt) await new Promise((resolve) => setTimeout(resolve, options.retryDelayMs ?? 2000));
    try {
      const response = await fetcher("https://openrouter.ai/api/v1/images", {
        method: "POST",
        headers: { Authorization: `Bearer ${options.apiKey}`, "Content-Type": "application/json" },
        body,
        signal: AbortSignal.timeout(options.timeoutMs ?? 90_000),
      });
      const data: any = await response.json().catch(() => ({}));
      const row = data?.data?.[0];
      const costUSD = Number(data?.usage?.cost) || 0;
      if (response.ok && row?.b64_json) {
        return { dataUrl: `data:${row.media_type || "image/jpeg"};base64,${row.b64_json}`, status: response.status, costUSD };
      }
      result = { status: response.status, costUSD, error: String(data?.error?.message || (response.ok ? "no picture in the answer" : `HTTP ${response.status}`)).slice(0, 200) };
      if (response.status !== 429 && response.status < 500) return result;
    } catch (error) {
      result = { status: 0, costUSD: 0, error: String((error as Error)?.name || "unreachable") };
    }
  }
  return result;
}
