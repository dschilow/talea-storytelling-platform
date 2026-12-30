import { api } from "encore.dev/api";
import { secret } from "encore.dev/config";
import { logTopic } from "../log/logger";
import { publishWithTimeout } from "../helpers/pubsubTimeout";
import { maybeUploadImageUrlToBucket } from "../helpers/bucket-storage";
import { summarizeRunwareResponse } from "./image-cost-summary";
import { runwareImageModelOptions, runwareReferenceSettings, type RunwareReferenceRegion } from "./runware-image-model-options";
import { withTaleaImageStyle, type StoryImageStyleId } from "./image-style";
import { createImageRouteState, drawFallbackImage, FALLBACK_IMAGE_MODEL_LABEL, isImageProviderOutage, type ImageRoute } from "./image-fallback";

const runwareApiKey = secret("RunwareApiKey");
const openRouterApiKey = secret("OpenRouterAPIKey");

/** One memory per process: after a refused key the next pictures go straight to the second way (./image-fallback.ts). */
const routeState = createImageRouteState();

/** The key of the second way; TALEA_IMAGE_FALLBACK=off keeps every picture on Runware. */
function fallbackKey(): string | undefined {
  if (process.env.TALEA_IMAGE_FALLBACK === "off") return undefined;
  try { return openRouterApiKey()?.trim() || undefined; } catch { return undefined; }
}

export interface ImageGenerationRequest {
  prompt: string;
  /** Trusted story-wide illustration medium; omitted keeps the existing Talea look. */
  imageStyle?: StoryImageStyleId;
  negativePrompt?: string; // Explicit negative prompts to avoid unwanted features
  model?: string;
  width?: number;
  height?: number;
  steps?: number;
  CFGScale?: number;
  seed?: number;
  outputFormat?: "WEBP" | "PNG" | "JPEG";
  /** OPTIMIZATION v3.0: Reference images for IP-Adapter character consistency */
  referenceImages?: string[];
  /** Cells on the existing shared identity sheet, bound into a FLUX 3 scene. */
  referenceRegions?: RunwareReferenceRegion[];
  /** IP-Adapter weight (0.0-1.0) - higher = more similar to reference */
  ipAdapterWeight?: number;
  /**
   * false: this picture is drawn by Runware or not at all. Used for a child's photo, which goes to no further recipient.
   */
  allowFallback?: boolean;
  /**
   * Caller context persisted as log metadata. The admin story-log export
   * (/story/debug-logs/:storyId) finds log rows by searching for the storyId,
   * so image logs are only attributable to a story when callers pass it here.
   */
  logContext?: {
    storyId?: string;
    stage?: string;
    chapter?: number;
  };
}

export interface DebugInfo {
  requestSent: any;
  responseReceived: any;
  processingTime: number;
  success: boolean;
  errorMessage: string;
  contentType: string;
  extractedFromPath: string;
  responseStatus: number;
  referencesCount: number;
  /** Set when Runware refused and the picture came the second way. */
  route?: "openrouter";
}

export interface ImageGenerationResponse {
  imageUrl: string;
  seed: number;
  debugInfo: DebugInfo;
}

export interface BatchImageInput {
  // All fields required for Encore schemas; callers should pass defaults where needed.
  prompt: string;
  imageStyle?: StoryImageStyleId;
  negativePrompt?: string; // NEW: Explicit negative prompts to avoid unwanted features
  model: string;
  width: number;
  height: number;
  steps: number;
  CFGScale?: number;
  seed: number;
  referenceImages: string[];
  outputFormat: "WEBP" | "PNG" | "JPEG";
}

export interface BatchImageOutput {
  imageUrl: string;
  seed: number;
  debugInfo: DebugInfo;
}

export interface BatchGenerationRequest {
  images: BatchImageInput[];
}

export interface BatchGenerationResponse {
  images: BatchImageOutput[];
  debug: {
    processingTime: number;
    ok: boolean;
    status: number;
    errorMessage: string;
  };
}

function summarizeImageProviderResponse(value: any): Record<string, unknown> {
  return summarizeRunwareResponse(value);
}

/** Runware sets NSFWContent: true on pictures its checker flags (requested with checkNSFW). */
export function isNsfwFlagged(payload: any): boolean {
  const rows = Array.isArray(payload) ? payload : Array.isArray(payload?.data) ? payload.data : [payload];
  return rows.some((row: any) => row?.NSFWContent === true);
}

/**
 * Draws one picture: Runware first, and when Runware itself fails (refused key, empty account, outage) the same prompt
 * and references on OpenRouter. Use this helper for intra-service calls to avoid HTTP overhead.
 */
export async function runwareGenerateImage(req: ImageGenerationRequest): Promise<ImageGenerationResponse> {
  const key = req.allowFallback === false ? undefined : fallbackKey();
  if (key && routeState.runwareDown()) return drawSecondWay(req, key);
  // With a second way at hand nobody waits through four three-minute timeouts.
  const image = await drawWithRunware(req, 0, key ? { retries: 1, timeoutRetries: 0, timeoutMs: 75_000 } : undefined);
  if (image.imageUrl) {
    routeState.answered();
    return image;
  }
  const status = image.debugInfo.responseStatus;
  if (!isImageProviderOutage(status)) return image;
  routeState.refused(status);
  console.error(`[Runware] refuses pictures (${status ? `HTTP ${status}` : "unreachable"})${status === 401 ? ": the key RUNWARE_API_KEY is invalid" : status === 402 ? ": the account has no credit" : ""}. ${key ? "Drawing on OpenRouter instead (0.8 ct per picture)." : "No second way configured."}`);
  if (!key) return image;
  const second = await drawSecondWay(req, key);
  // Both failed: the caller's retry policy reads Runware's own status.
  return second.imageUrl ? second : image;
}

async function drawSecondWay(req: ImageGenerationRequest, apiKey: string): Promise<ImageGenerationResponse> {
  const startTime = Date.now();
  const seed = req.seed ?? Math.floor(Math.random() * 2147483647);
  const prompt = enhancePromptForRunware(withTaleaImageStyle(req.prompt, req.imageStyle));
  const references = (req.referenceImages ?? []).filter((url) => typeof url === "string" && url.trim().length > 0);
  const drawn = await drawFallbackImage({ prompt, width: req.width, height: req.height, seed, referenceImages: references, referenceRegions: req.referenceRegions }, { apiKey });
  const requestLog = { model: FALLBACK_IMAGE_MODEL_LABEL, width: req.width, height: req.height, promptLength: prompt.length, referenceCount: references.length, reason: routeState.reason() };
  const response = { data: drawn.costUSD ? [{ cost: drawn.costUSD }] : [], costComplete: drawn.costUSD > 0, hasError: !drawn.dataUrl, ...(drawn.error ? { errorMessage: drawn.error } : {}) };
  await publishWithTimeout(logTopic, {
    source: 'runware-single-image',
    timestamp: new Date(),
    request: requestLog,
    response: { httpStatus: drawn.status, ...response },
    metadata: req.logContext ?? null,
  }).catch(() => undefined);
  let imageUrl = drawn.dataUrl || "";
  if (imageUrl) {
    const uploaded = await maybeUploadImageUrlToBucket(imageUrl, { prefix: "images/openrouter", filenameHint: `openrouter-${seed}` });
    imageUrl = uploaded?.url || imageUrl;
  } else {
    console.error("[OpenRouter] Second way for pictures failed", { status: drawn.status, error: drawn.error });
  }
  return {
    imageUrl,
    seed,
    debugInfo: {
      requestSent: requestLog,
      responseReceived: response,
      processingTime: Date.now() - startTime,
      success: Boolean(imageUrl),
      errorMessage: imageUrl ? "" : `Second image provider failed (${drawn.status || "unreachable"})`,
      contentType: imageUrl ? "image/jpeg" : "",
      extractedFromPath: "data[0].b64_json",
      responseStatus: drawn.status,
      referencesCount: references.length,
      route: "openrouter",
    },
  };
}

interface RunwareLimits { retries: number; timeoutRetries: number; timeoutMs: number }

// Internal helper that actually calls Runware and returns the parsed image with retry logic
// OPTIMIZATION v4.0: Now supports MULTIPLE reference images for runware:400@4
// OPTIMIZATION v4.1: Added exponential backoff retry for 504 timeouts
async function drawWithRunware(req: ImageGenerationRequest, retryCount = 0, limits: RunwareLimits = { retries: 3, timeoutRetries: 3, timeoutMs: 180_000 }): Promise<ImageGenerationResponse> {
  const maxRetries = limits.retries;
  const startTime = Date.now();

  // Process reference images - runware:400@4 supports multiple reference images as URLs
  const refImages = (req.referenceImages ?? [])
    .filter((s): s is string => !!s && typeof s === 'string' && s.trim().length > 0);

  const hasReferences = refImages.length > 0;

     
  const debugInfo: DebugInfo = {
    requestSent: null,
    responseReceived: null,
    processingTime: 0,
    success: false,
    errorMessage: "",
    contentType: "",
    extractedFromPath: "",
    responseStatus: 0,
    referencesCount: refImages.length,
  };

  const model = req.model || "runware:400@4";
  // Flux 3 Klein has different guidance and safety parameters from FLUX.2.
  const requestBody: Record<string, any> = {
    taskType: "imageInference",
    taskUUID: crypto.randomUUID(),
    model,
    numberResults: 1,
    outputType: ["URL"],  // Use URL output for faster response
    ...runwareImageModelOptions({ model, steps: req.steps, CFGScale: req.CFGScale, outputFormat: req.outputFormat,
      negativePrompt: req.negativePrompt ? enhancePromptForRunware(req.negativePrompt) : undefined }),
    ...runwareReferenceSettings(model, req.referenceRegions, refImages.length),
    width: normalizeToMultiple64(req.width ?? 1280),
    height: normalizeToMultiple64(req.height ?? 832),
    includeCost: true,
    seed: req.seed ?? Math.floor(Math.random() * 2147483647),
    positivePrompt: enhancePromptForRunware(withTaleaImageStyle(req.prompt, req.imageStyle)),
  };

  // OPTIMIZATION v4.0: Add reference images for character consistency
  // runware:400@4 uses inputs.referenceImages with direct URLs
  if (hasReferences) {
    requestBody.inputs = {
      referenceImages: refImages
    };
    console.log(`[Runware] Using ${refImages.length} reference images for character consistency`);
  }

  try {
    const retryInfo = retryCount > 0 ? ` (retry ${retryCount}/${maxRetries})` : '';
    console.log(`[Runware] Generating image ${hasReferences ? `WITH ${refImages.length}` : 'without'} reference images${retryInfo}`);
    
    // Never persist prompts or reference URLs in logs/debug responses.
    const requestLog = {
      taskUUID: requestBody.taskUUID,
      model: requestBody.model,
      width: requestBody.width,
      height: requestBody.height,
      steps: requestBody.steps,
      cfgScale: requestBody.CFGScale,
      outputFormat: requestBody.outputFormat,
      promptLength: requestBody.positivePrompt.length,
      negativePromptLength: requestBody.negativePrompt?.length ?? 0,
      referenceCount: refImages.length,
      retryCount,
    };
    debugInfo.requestSent = requestLog;
    console.info("[Runware] Image request prepared", requestLog);

    // Extended timeout for complex image generation (3 minutes; 75 s while a second way stands by)
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), limits.timeoutMs);

    let data: any;
    try {
      const res = await fetch("https://api.runware.ai/v1", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${runwareApiKey()}`,
        },
        body: JSON.stringify([requestBody]),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);
      debugInfo.responseStatus = res.status;
      const responseText = await res.text();

      try {
        data = JSON.parse(responseText);
      } catch (e) {
        data = { error: "Failed to parse JSON response" };
      }

      const responseLog = {
        httpStatus: res.status,
        ...summarizeRunwareResponse(data),
      };
      await publishWithTimeout(logTopic, {
        source: 'runware-single-image',
        timestamp: new Date(),
        request: requestLog,
        response: responseLog,
        metadata: req.logContext ?? null,
      });

      // Handle 504 Gateway Timeout with retry logic
      if (res.status === 504 && retryCount < maxRetries) {
        const waitTime = Math.min(1000 * Math.pow(2, retryCount), 10000); // Exponential backoff, max 10s
        console.warn(`[Runware] Got 504 timeout, retrying in ${waitTime}ms (attempt ${retryCount + 1}/${maxRetries})`);
        await new Promise(resolve => setTimeout(resolve, waitTime));
        return drawWithRunware(req, retryCount + 1, limits);
      }
      // Story c6df0e94: every request got 429 and nothing waited. A rate limit
      // passes; retry after Retry-After or 2s/4s/8s, with jitter so parallel
      // pages do not return in lockstep.
      // Waiting out a rate limit is free, the second way is not: a 429 keeps its three tries either way.
      if ((res.status === 429 || res.status === 502 || res.status === 503) && retryCount < (res.status === 429 ? Math.max(3, maxRetries) : maxRetries)) {
        const retryAfter = Number(res.headers.get("retry-after"));
        const backoff = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 2000 * Math.pow(2, retryCount);
        const waitTime = Math.min(backoff, 15000) + Math.floor(Math.random() * 750);
        console.warn(`[Runware] Got ${res.status}, retrying in ${waitTime}ms (attempt ${retryCount + 1}/${maxRetries})`);
        await new Promise(resolve => setTimeout(resolve, waitTime));
        return drawWithRunware(req, retryCount + 1, limits);
      }

      if (!res.ok) {
        debugInfo.errorMessage = `Image provider returned HTTP ${res.status}`;
        debugInfo.processingTime = Date.now() - startTime;
        console.error("[Runware] API error", { status: res.status });
        return {
          imageUrl: "",
          seed: requestBody.seed,
          debugInfo,
        };
      }
    } catch (abortErr: any) {
      clearTimeout(timeoutId);
      if (abortErr.name === 'AbortError' && retryCount < limits.timeoutRetries) {
        const waitTime = Math.min(1000 * Math.pow(2, retryCount), 10000);
        console.warn(`[Runware] Request timeout, retrying in ${waitTime}ms (attempt ${retryCount + 1}/${limits.timeoutRetries})`);
        await new Promise(resolve => setTimeout(resolve, waitTime));
        return drawWithRunware(req, retryCount + 1, limits);
      }
      throw abortErr;
    }

    debugInfo.responseReceived = summarizeRunwareResponse(data);
    debugInfo.processingTime = Date.now() - startTime;

    if (isNsfwFlagged(data)) {
      debugInfo.errorMessage = "Image blocked by the NSFW check";
      console.warn("[Runware] Image flagged by the NSFW check and dropped");
      return { imageUrl: "", seed: requestBody.seed, debugInfo };
    }
    const extracted = extractRunwareImage(data);
    if (!extracted) {
      debugInfo.errorMessage = "No image data found in Runware response";
      console.warn("[Runware] No image data extracted from response");
      return {
        imageUrl: "",
        seed: requestBody.seed,
        debugInfo,
      };
    }

    const { b64, url, contentType, seed, fromPath } = extracted;
    debugInfo.contentType = contentType || "";
    debugInfo.extractedFromPath = fromPath || "";

    let imageUrl: string | undefined;
    if (url) {
      imageUrl = url;
    } else if (b64) {
      imageUrl = b64.startsWith("data:")
        ? b64
        : `data:${contentType};base64,${b64}`;
    }

    if (!imageUrl) {
      debugInfo.errorMessage = "Runware response did not include image payload";
      debugInfo.processingTime = Date.now() - startTime;
      console.warn("[Runware] Missing image payload");
      return {
        imageUrl: "",
        seed: requestBody.seed,
        debugInfo,
      };
    }

    const uploaded = await maybeUploadImageUrlToBucket(imageUrl, {
      prefix: "images/runware",
      filenameHint: `runware-${requestBody.seed}`,
    });
    if (uploaded) {
      imageUrl = uploaded.url;
    }

    debugInfo.success = true;
    console.info("[Runware] Image generated", {
      contentType,
      fromPath,
      processingTime: debugInfo.processingTime
    });

    return {
      imageUrl,
      seed: seed ?? requestBody.seed,
      debugInfo,
    };
  } catch (err: any) {
    console.error("[Runware] Call failed", { errorName: err?.name });
    const dbg: DebugInfo = {
      ...debugInfo,
      errorMessage: "Image generation request failed",
      processingTime: Date.now() - startTime,
    };
    return {
      imageUrl: "",
      seed: req.seed || 0,
      debugInfo: dbg,
    };
  }
}

// Batch helper to generate multiple images in a single Runware request.
// OPTIMIZATION v4.0: Now supports MULTIPLE reference images for runware:400@4
export async function runwareGenerateImagesBatch(req: BatchGenerationRequest): Promise<BatchGenerationResponse> {
  const start = Date.now();
  const tasks = (req.images || []).map((img) => {
    const refImages = (img.referenceImages ?? [])
      .filter((s): s is string => !!s && typeof s === 'string' && s.trim().length > 0);

    return {
      taskType: "imageInference",
      taskUUID: crypto.randomUUID(),
      model: img.model || "runware:400@4",
      numberResults: 1,
      outputType: ["URL"],  // Use URL output for faster response
      outputFormat: img.outputFormat || "WEBP",
      positivePrompt: enhancePromptForRunware(withTaleaImageStyle(img.prompt, img.imageStyle)),
      ...(img.negativePrompt && img.negativePrompt.trim() !== "" ? { negativePrompt: enhancePromptForRunware(img.negativePrompt) } : {}),
      width: normalizeToMultiple64(img.width || 1280),
      height: normalizeToMultiple64(img.height || 832),
      steps: img.steps ?? 4,  // runware:400@4 uses fewer steps
      CFGScale: img.CFGScale ?? 4,
      seed: img.seed ?? Math.floor(Math.random() * 2147483647),
      includeCost: true,
    // Child safety (2026-10-14): Runware flags NSFW output at no extra cost; flagged pictures are dropped below.
    checkNSFW: true,
      acceleration: "high",
      // OPTIMIZATION v4.0: Add reference images for character consistency
      ...(refImages.length > 0 && {
        inputs: { referenceImages: refImages }
      }),
    };
  });

  try {
    if (tasks.length === 0) {
      return { images: [], debug: { processingTime: 0, ok: true, status: 200, errorMessage: "" } };
    }

    const requestLogs = tasks.map((task, index) => ({
      taskUUID: task.taskUUID,
      model: task.model,
      width: task.width,
      height: task.height,
      steps: task.steps,
      cfgScale: task.CFGScale,
      outputFormat: task.outputFormat,
      promptLength: task.positivePrompt.length,
      negativePromptLength: task.negativePrompt?.length ?? 0,
      referenceCount: (task as any).inputs?.referenceImages?.length ?? 0,
      index,
    }));
    console.info("[Runware] Batch image request prepared", { batchSize: tasks.length });

    const res = await fetch("https://api.runware.ai/v1", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": `Bearer ${runwareApiKey()}` },
      body: JSON.stringify(tasks),
    });

    const processingTime = Date.now() - start;
    const responseText = await res.text();
    let data: any;
    try {
      data = JSON.parse(responseText);
    } catch (e) {
      data = { error: "Failed to parse JSON response" };
    }

    await publishWithTimeout(logTopic, {
      source: 'runware-batch-image',
      timestamp: new Date(),
      request: { batchSize: tasks.length, items: requestLogs },
      response: { httpStatus: res.status, ...summarizeImageProviderResponse(data) },
    });

    if (!res.ok) {
      console.error("[Runware] Batch API error", { status: res.status });
      if (isImageProviderOutage(res.status) && fallbackKey()) {
        routeState.refused(res.status);
        const images = await Promise.all(req.images.map(img => runwareGenerateImage(img)));
        return { images, debug: { processingTime: Date.now() - start, ok: images.some(img => Boolean(img.imageUrl)), status: res.status, errorMessage: "" } };
      }
      return {
        images: req.images.map((img, i) => ({
          imageUrl: "",
          seed: img.seed ?? 0,
          debugInfo: {
            requestSent: requestLogs[i],
            responseReceived: null,
            processingTime,
            success: false,
            errorMessage: `Image provider returned HTTP ${res.status}`,
            contentType: "",
            extractedFromPath: "",
            responseStatus: res.status,
            referencesCount: img.referenceImages?.length ?? 0,
          },
        })),
        debug: { processingTime, ok: false, status: res.status, errorMessage: `Image provider returned HTTP ${res.status}` },
      };
    }

    console.log("[Runware] Batch response received:", Array.isArray(data) ? `array(${data.length})` : typeof data);

    let perTask: any[] = [];
    if (Array.isArray(data)) perTask = data;
    else if (data && Array.isArray(data.data)) perTask = data.data;
    else if (data && Array.isArray(data.results)) perTask = data.results;
    else perTask = req.images.map(() => data);

    const outputs: BatchImageOutput[] = await Promise.all(req.images.map(async (img, idx) => {
      const item = perTask[idx] ?? perTask[0] ?? data;
      const extracted = isNsfwFlagged(item) ? null : extractRunwareImage(item);
      if (!extracted) {
        console.warn(`[Runware] No image data found for batch item ${idx}`);
        return {
          imageUrl: "",
          seed: img.seed ?? 0,
          debugInfo: {
            requestSent: requestLogs[idx],
            responseReceived: summarizeImageProviderResponse(item),
            processingTime,
            success: false,
            errorMessage: "No image data found in Runware batch response item",
            contentType: "",
            extractedFromPath: "",
            responseStatus: 200,
            referencesCount: img.referenceImages?.length ?? 0,
          },
        };
      }
      const { b64, url, contentType, seed, fromPath } = extracted;
      let imageUrl: string | undefined;
      if (url) {
        imageUrl = url;
      } else if (b64) {
        imageUrl = b64.startsWith("data:")
          ? b64
          : `data:${contentType};base64,${b64}`;
      }
      if (!imageUrl) {
        console.warn(`[Runware] Missing image payload for batch item ${idx}`);
        return {
          imageUrl: "",
          seed: img.seed ?? 0,
          debugInfo: {
            requestSent: requestLogs[idx],
            responseReceived: summarizeImageProviderResponse(item),
            processingTime,
            success: false,
            errorMessage: "No image payload in Runware batch response item",
            contentType: "",
            extractedFromPath: "",
            responseStatus: 200,
            referencesCount: img.referenceImages?.length ?? 0,
          },
        };
      }
      
      const uploaded = await maybeUploadImageUrlToBucket(imageUrl, {
        prefix: "images/runware",
        filenameHint: `runware-${tasks[idx]?.seed ?? img.seed ?? idx}`,
      });
      if (uploaded) {
        imageUrl = uploaded.url;
      }

      console.log(`[Runware] Batch image ${idx} generated successfully`);
      
      return {
        imageUrl,
        seed: seed ?? (tasks[idx]?.seed ?? img.seed ?? 0),
        debugInfo: {
          requestSent: requestLogs[idx],
          responseReceived: summarizeImageProviderResponse(item),
          processingTime,
          success: true,
          errorMessage: "",
          contentType: contentType || "",
          extractedFromPath: fromPath || "",
          responseStatus: 200,
          referencesCount: img.referenceImages?.length ?? 0,
        },
      };
    }));

    console.log(`[Runware] Batch summary: ${outputs.filter(o => o.debugInfo.success).length}/${outputs.length} successful`);

    return {
      images: outputs,
      debug: { processingTime, ok: true, status: 200, errorMessage: "" },
    };
  } catch (err: any) {
    const processingTime = Date.now() - start;
    console.error("[Runware] Batch call failed", { errorName: err?.name });
    return {
      images: (req.images ?? []).map((img) => ({
        imageUrl: "",
        seed: img.seed ?? 0,
        debugInfo: {
          requestSent: null,
          responseReceived: null,
          processingTime,
          success: false,
          errorMessage: "Batch image generation request failed",
          contentType: "",
          extractedFromPath: "",
          responseStatus: 0,
          referencesCount: img.referenceImages?.length ?? 0,
        },
      })),
      debug: { processingTime, ok: false, status: 0, errorMessage: "Batch image generation request failed" },
    };
  }
}

// Bereinigt den Prompt fuer Runware ohne zusaetzlichen Stil-Ballast
function enhancePromptForRunware(prompt: string): string {
  if (!prompt) {
    return "";
  }
  return prompt.replace(/\s+/g, " ").trim();
}
// Normalisiere Dimensionen auf Vielfache von 64 (Runware Requirement)
function normalizeToMultiple64(value: number): number {
  const rounded = Math.round(value / 64) * 64;
  return Math.max(128, Math.min(2048, rounded));
}

// Public API endpoint wrapper that calls the internal helper.
export const generateImage = api<ImageGenerationRequest, ImageGenerationResponse>(
  { expose: false, method: "POST", path: "/ai/generate-image" },
  async (req) => {
    return await runwareGenerateImage(req);
  }
);

export interface ImageRouteStatus {
  route: ImageRoute;
  /** Why Runware is out; empty while it draws. */
  reason: string;
  /** Whether a second way exists at all. */
  fallbackReady: boolean;
}

/**
 * Who draws right now. A story asks before its pictures are directed: FLUX 3 on the second way wants richer captions than
 * FLUX.2 and costs more per picture. The question is free (a ping answers 401 for an invalid key) and never blocks a
 * story: without a clear refusal Runware stays the painter, and every single picture still has its own second way.
 */
export async function currentImageRoute(): Promise<ImageRouteStatus> {
  if (!routeState.runwareDown()) {
    try {
      const response = await fetch("https://api.runware.ai/v1", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Authorization": `Bearer ${runwareApiKey()}` },
        body: JSON.stringify([{ taskType: "ping", ping: true }]),
        signal: AbortSignal.timeout(5000),
      });
      if ([401, 402, 403].includes(response.status)) {
        routeState.refused(response.status);
        console.error(`[Runware] refuses the key or the account (HTTP ${response.status})`);
      }
    } catch { /* No answer to a ping proves nothing. */ }
  }
  const fallbackReady = Boolean(fallbackKey());
  const down = routeState.runwareDown();
  return { route: down && fallbackReady ? "openrouter" : "runware", reason: routeState.reason(), fallbackReady };
}

export const imageRoute = api<void, ImageRouteStatus>(
  { expose: false, method: "GET", path: "/ai/image-route" },
  async (): Promise<ImageRouteStatus> => currentImageRoute(),
);

// Public API endpoint for batch generation.
export const generateImagesBatch = api<BatchGenerationRequest, BatchGenerationResponse>(
  { expose: false, method: "POST", path: "/ai/generate-images-batch" },
  async (req) => {
    return await runwareGenerateImagesBatch(req);
  }
);

// Try to extract image base64 and mime type from many plausible Runware response shapes.
function extractRunwareImage(data: any): { b64?: string; url?: string; contentType: string; seed?: number; fromPath: string } | null {
  console.log("[Runware] Extracting image from response...");
  try {
    // Helper to determine content type
    const pickMime = (ct?: string | null, fmt?: string | null) => {
      if (ct && typeof ct === "string") return normalizeMime(ct);
      if (fmt && typeof fmt === "string") {
        const f = fmt.toUpperCase();
        if (f.includes("WEBP")) return "image/webp";
        if (f.includes("PNG")) return "image/png";
        if (f.includes("JPG") || f.includes("JPEG")) return "image/jpeg";
      }
      return "image/webp";
    };

    const normalizeMime = (ct: string) => {
      const low = ct.toLowerCase();
      if (low.includes("png")) return "image/png";
      if (low.includes("jpeg") || low.includes("jpg")) return "image/jpeg";
      if (low.includes("webp")) return "image/webp";
      return "image/webp";
    };

    const extractUrlFromStructure = (root: any): { url: string; contentType: string; seed?: number; fromPath: string } | null => {
      const stack: Array<{ value: any; path: string }> = [{ value: root, path: "data" }];
      const seen = new Set<any>();

      const pickUrl = (candidate?: any): string | undefined => {
        if (typeof candidate !== "string") {
          return undefined;
        }
        if (candidate.startsWith("http")) {
          return candidate;
        }
        if (candidate.startsWith("https")) {
          return candidate;
        }
        if (candidate.startsWith("data:")) {
          return candidate;
        }
        return undefined;
      };

      while (stack.length > 0) {
        const { value, path } = stack.pop()!;
        if (!value || typeof value !== "object") {
          continue;
        }
        if (seen.has(value)) {
          continue;
        }
        seen.add(value);

        const cast: any = value;
        const url =
          pickUrl(cast.imageUrl) ||
          pickUrl(cast.imageURL) ||
          pickUrl(cast.image_url) ||
          pickUrl(cast.url) ||
          pickUrl(cast.URL) ||
          (Array.isArray(cast.urls) ? cast.urls.map((entry: any) => pickUrl(entry)).find(Boolean) : undefined) ||
          pickUrl(cast.outputUrl) ||
          pickUrl(cast.outputURL) ||
          pickUrl(cast.signedUrl) ||
          pickUrl(cast.signedURL) ||
          pickUrl(cast.downloadUrl);

        if (url) {
          const contentType = pickMime(
            cast.contentType || cast.mimeType || cast.mimetype || null,
            cast.format || cast.outputFormat || null
          );
          const seed = typeof cast.seed === "number" ? cast.seed : undefined;
          return { url, contentType, seed, fromPath: path };
        }

        if (Array.isArray(cast.output)) {
          for (const [idx, item] of cast.output.entries()) {
            const nestedUrl = pickUrl(item?.imageUrl ?? item?.url ?? item?.signedUrl);
            if (nestedUrl) {
              const contentType = pickMime(
                item?.contentType || item?.mimeType || item?.mimetype || cast.contentType || null,
                item?.format || item?.outputFormat || cast.outputFormat || null
              );
              const seed =
                typeof item?.seed === "number"
                  ? item.seed
                  : typeof cast.seed === "number"
                    ? cast.seed
                    : undefined;
              return { url: nestedUrl, contentType, seed, fromPath: `${path}.output[${idx}]` };
            }
          }
        }

        if (typeof cast === "object") {
          for (const [key, val] of Object.entries(cast)) {
            if (typeof val === "string" && key.toLowerCase().includes("url")) {
              const nested = pickUrl(val);
              if (nested) {
                const contentType = pickMime(
                  cast.contentType || cast.mimeType || cast.mimetype || null,
                  cast.format || cast.outputFormat || null
                );
                const seed = typeof cast.seed === "number" ? cast.seed : undefined;
                return { url: nested, contentType, seed, fromPath: `${path}.${key}` };
              }
            }
          }
        }

        if (Array.isArray(value)) {
          value.forEach((child, index) => {
            if (child && typeof child === "object") {
              stack.push({ value: child, path: `${path}[${index}]` });
            }
          });
        } else {
          Object.entries(value).forEach(([key, child]) => {
            if (child && typeof child === "object") {
              stack.push({ value: child, path: `${path}.${key}` });
            }
          });
        }
      }

      return null;
    };

    // If the object has a direct data array like { data: [...] }
    if (data && typeof data === "object" && Array.isArray((data as any).data)) {
      for (const [idx, item] of (data as any).data.entries()) {
        const b64 =
          item?.imageBase64Data ||
          item?.imageBase64 ||
          item?.base64Data ||
          item?.base64 ||
          item?.b64 ||
          item?.b64_json ||
          item?.data;
        if (b64 && typeof b64 === "string") {
          const contentType = pickMime(item?.contentType || item?.mimeType || item?.mimetype || null, item?.format || item?.outputFormat || null);
          const seed = item?.seed;
          return { b64, contentType, seed, fromPath: `data.data[${idx}]` };
        }
      }
    }

    // If response is an array (batch or single)
    if (Array.isArray(data)) {
      for (const [idx, item] of data.entries()) {
        if (item && Array.isArray(item.results)) {
          for (const [rIdx, res] of item.results.entries()) {
            const b64 =
              res?.imageBase64Data ||
              res?.imageBase64 ||
              res?.base64Data ||
              res?.base64 ||
              res?.b64 ||
              res?.b64_json ||
              res?.data;
            if (b64 && typeof b64 === "string") {
              const contentType = pickMime(res?.contentType || res?.mimeType || res?.mimetype || null, res?.format || res?.outputFormat || null);
              const seed = res?.seed || item?.seed;
              return { b64, contentType, seed, fromPath: `data[${idx}].results[${rIdx}]` };
            }
            if (res?.images && Array.isArray(res.images) && res.images.length > 0) {
              const img = res.images[0];
              const b64i = img?.imageBase64Data || img?.imageBase64 || img?.base64Data || img?.base64 || img?.b64 || img?.b64_json || img?.data;
              if (b64i && typeof b64i === "string") {
                const contentType = pickMime(img?.contentType || img?.mimeType || null, img?.format || null);
                const seed = img?.seed || res?.seed || item?.seed;
                return { b64: b64i, contentType, seed, fromPath: `data[${idx}].results[${rIdx}].images[0]` };
              }
            }
          }
        }

        const b64Direct =
          item?.imageBase64Data ||
          item?.imageBase64 ||
          item?.base64Data ||
          item?.base64 ||
          item?.b64 ||
          item?.b64_json ||
          item?.data;
        if (b64Direct && typeof b64Direct === "string") {
          const contentType = pickMime(item?.contentType || item?.mimeType || null, item?.format || item?.outputFormat || null);
          const seed = item?.seed;
          return { b64: b64Direct, contentType, seed, fromPath: `data[${idx}]` };
        }

        if (Array.isArray(item?.images) && item.images.length > 0) {
          const img0 = item.images[0];
          const b64im =
            img0?.imageBase64Data ||
            img0?.imageBase64 ||
            img0?.base64Data ||
            img0?.base64 ||
            img0?.b64 ||
            img0?.b64_json ||
            img0?.data;
          if (b64im && typeof b64im === "string") {
            const contentType = pickMime(img0?.contentType || img0?.mimeType || null, img0?.format || null);
            const seed = img0?.seed || item?.seed;
            return { b64: b64im, contentType, seed, fromPath: `data[${idx}].images[0]` };
          }
        }

        if (Array.isArray(item?.output) && item.output.length > 0) {
          const out0 = item.output[0];
          const b64out =
            out0?.imageBase64Data ||
            out0?.imageBase64 ||
            out0?.base64Data ||
            out0?.base64 ||
            out0?.b64 ||
            out0?.b64_json ||
            out0?.data;
          if (b64out && typeof b64out === "string") {
            const contentType = pickMime(out0?.contentType || out0?.mimeType || null, out0?.format || null);
            const seed = out0?.seed || item?.seed;
            return { b64: b64out, contentType, seed, fromPath: `data[${idx}].output[0]` };
          }
        }
      }
    }

    // Object with results/images
    if (data && typeof data === "object") {
      if (Array.isArray((data as any).results)) {
        for (const [rIdx, res] of (data as any).results.entries()) {
          const b64 =
            res?.imageBase64Data ||
            res?.imageBase64 ||
            res?.base64Data ||
            res?.base64 ||
            res?.b64 ||
            res?.b64_json ||
            res?.data;
          if (b64 && typeof b64 === "string") {
            const contentType = pickMime(res?.contentType || res?.mimeType || null, res?.format || null);
            const seed = res?.seed || (data as any)?.seed;
            return { b64, contentType, seed, fromPath: `data.results[${rIdx}]` };
          }
        }
      }

      if (Array.isArray((data as any).images) && (data as any).images.length > 0) {
        const img0 = (data as any).images[0];
        const b64im =
          img0?.imageBase64Data ||
          img0?.imageBase64 ||
          img0?.base64Data ||
          img0?.base64 ||
          img0?.b64 ||
          img0?.b64_json ||
          img0?.data;
        if (b64im && typeof b64im === "string") {
          const contentType = pickMime(img0?.contentType || img0?.mimeType || null, img0?.format || null);
          const seed = img0?.seed || (data as any)?.seed;
          return { b64: b64im, contentType, seed, fromPath: "data.images[0]" };
        }
      }

      const b64Direct =
        (data as any)?.imageBase64Data ||
        (data as any)?.imageBase64 ||
        (data as any)?.base64Data ||
        (data as any)?.base64 ||
        (data as any)?.b64 ||
        (data as any)?.b64_json ||
        (data as any)?.data;
      if (b64Direct && typeof b64Direct === "string") {
        const contentType = pickMime((data as any)?.contentType || (data as any)?.mimeType || null, (data as any)?.format || null);
        const seed = (data as any)?.seed;
        return { b64: b64Direct, contentType, seed, fromPath: "data" };
      }
    }

    const urlFallback = extractUrlFromStructure(data);
    if (urlFallback) {
      return urlFallback;
    }
  } catch (e) {
    console.warn("[Runware] extractRunwareImage error:", e);
  }

  console.log("[Runware] No base64 image data found in response");
  return null;
}

function generatePlaceholderImage(prompt: string): string {
  const colors = ["#FF6B9D", "#4ECDC4", "#FFD93D", "#9F7AEA", "#48BB78", "#ED8936"];
  const color = colors[Math.floor(Math.random() * colors.length)];
  const svg = `
    <svg width="512" height="512" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="grad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" style="stop-color:${color};stop-opacity:1" />
          <stop offset="100%" style="stop-color:${color}80;stop-opacity:1" />
        </linearGradient>
      </defs>
      <rect width="512" height="512" fill="url(#grad)"/>
      <text x="256" y="240" text-anchor="middle" font-family="Arial" font-size="24" fill="white" font-weight="bold">Avatales</text>
      <text x="256" y="280" text-anchor="middle" font-family="Arial" font-size="16" fill="white" opacity="0.9">Bild wird generiert...</text>
      <text x="256" y="320" text-anchor="middle" font-family="Arial" font-size="12" fill="white" opacity="0.7">${escapeXML(prompt).slice(0, 40)}</text>
    </svg>
  `;
  const base64 = Buffer.from(svg).toString("base64");
  return `data:image/svg+xml;base64,${base64}`;
}

function escapeXML(s: string): string {
  return s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&apos;");
}

