/** Opt-in fork of Figurenwelt v25. The original lane keeps its models and defaults. */
export const QUALITY_SERIES_ENGINE = 'character-series-quality-v1';
/** Same writer as the Figurenwelt (Sol 6.2 since 2026-12-04, full price: OpenRouter has no flex tier for it). */
export const QUALITY_SERIES_MODELS = {
  writer: 'openai/gpt-6.2-sol', support: 'openai/gpt-6-luna', critic: 'google/gemini-3.8-flash',
};
export const QUALITY_SERIES_POLICY = {
  version: 2, baseVersion: 25, maxLlmCalls: 44, llmStopAfterUSD: 0.115, longLlmStopAfterUSD: 0.16,
  maxImageCalls: 22, maxImageCostUSD: 0.035, imageRetries: 4, imageConcurrency: 7,
  selectionModel: 'openai/gpt-6.1-terra', variantsPerPicture: 2, maxComparisons: 3,
} as const;

export function isCharacterSeriesEngine(engine: string | undefined): boolean {
  return engine === 'character-series-v1' || engine === QUALITY_SERIES_ENGINE;
}
