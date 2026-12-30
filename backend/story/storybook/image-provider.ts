import type { ImageGenerationRequest, ImageGenerationResponse } from '../../ai/image-generation';
import { acceptedGeneratedImageUrl } from '../../helpers/imageResultGuard';
import { LIBRARY_IMAGE_MODEL, LIBRARY_IMAGE_STEPS } from '../library/images';
import type { ImageProvider } from './images';

/** Keep durable storage URLs separate from the short-lived URLs sent to vision and image editing. */
export function createStorybookImageProvider(input: {
  storyId?: string;
  model: string;
  generateImage: (request: ImageGenerationRequest) => Promise<ImageGenerationResponse>;
  resolveForVision: (url: string) => Promise<string | undefined>;
}): ImageProvider {
  return async (request) => {
    const configured = Number(process.env.TALEA_STORYBOOK_IMAGE_STEPS);
    const steps = input.model === LIBRARY_IMAGE_MODEL ? LIBRARY_IMAGE_STEPS : Number.isFinite(configured) && configured >= 4 && configured <= 28 ? Math.round(configured) : 4;
    const image = await input.generateImage({
      prompt: request.prompt, negativePrompt: request.negativePrompt, model: input.model,
      width: request.width, height: request.height, steps,
      ...(input.model === LIBRARY_IMAGE_MODEL ? {} : { CFGScale: 4 }),
      seed: request.seed, outputFormat: input.model === LIBRARY_IMAGE_MODEL ? 'WEBP' : 'JPEG',
      referenceImages: request.referenceImages.length ? request.referenceImages : undefined,
      ...(request.imageStyle ? { imageStyle: request.imageStyle } : {}),
      ...(input.model === LIBRARY_IMAGE_MODEL && request.referenceRegions?.length ? { referenceRegions: request.referenceRegions } : {}),
      logContext: { storyId: input.storyId, stage: request.logStage || (request.page === 0 ? 'storybook-image-cover' : 'storybook-image-page'), chapter: request.logStage ? undefined : request.page || undefined },
    });
    const url = acceptedGeneratedImageUrl(image);
    const response = image?.debugInfo?.responseReceived;
    const rows = Array.isArray(response?.data) ? response.data : Array.isArray(response) ? response : [];
    const costUSD = rows.reduce((sum: number, row: any) => sum + (Number(row?.cost) > 0 ? Number(row.cost) : 0), 0);
    const viewUrl = url ? await input.resolveForVision(url).catch(() => undefined) : undefined;
    const httpStatus = Number(image?.debugInfo?.responseStatus) || undefined;
    // 401 (story 80c6084e: an invalid key, 15 requests, no picture) and 403 are refusals like an empty account: another
    // try cannot help. The ai service has already asked its second way when this arrives.
    const refused = !url && httpStatus !== undefined && ([401, 402, 403, 429].includes(httpStatus) || httpStatus >= 500);
    return { url, viewUrl, costUSD, ...(refused ? { refused: true, httpStatus } : {}) };
  };
}
