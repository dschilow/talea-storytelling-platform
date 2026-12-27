import { describe, expect, it } from "vitest";
import { promptCacheMode, promptCacheTtl, withPromptCache } from "./prompt-cache";

const rules = "Write a story. ".repeat(400);
const body = (model = "openai/gpt-6.1-sol", system = rules) => ({ model, max_tokens: 10, messages: [{ role: "system", content: system as unknown }, { role: "user", content: "Nora and Ben" as unknown }] });

describe("prompt cache", () => {
  it("marks the end of the shared rules, never the family's brief", () => {
    const sent: any = withPromptCache(body(), "episode-oneshot");
    expect(sent.messages[0].content).toEqual([{ type: "text", text: rules, prompt_cache_breakpoint: { mode: "explicit" } }]);
    expect(sent.messages[1]).toEqual({ role: "user", content: "Nora and Ben" });
    expect(sent.prompt_cache_options).toEqual({ mode: "explicit", ttl: "30m" });
  });

  it("gives the same rules the same key, whoever the story is for", () => {
    const a: any = withPromptCache(body(), "series-author");
    const other = body();
    other.messages[1].content = "Mila";
    const b: any = withPromptCache(other, "series-author");
    expect(a.prompt_cache_key).toBe(b.prompt_cache_key);
    expect(JSON.stringify([a.prompt_cache_key])).not.toMatch(/Nora|Ben|Mila/);
  });

  it("switches the cache off for prompts sent once", () => {
    const sent: any = withPromptCache(body(), "series-picture-direction");
    expect(sent.prompt_cache_options).toEqual({ mode: "explicit" });
    expect(sent.messages[0].content).toBe(rules);
    expect(sent.prompt_cache_key).toBeUndefined();
    expect(promptCacheMode("series-image-qa-2-1", "short rules")).toBe("none");
  });

  it("leaves other models and other pipelines alone", () => {
    const claude = body("anthropic/claude-haiku-5.5");
    expect(withPromptCache(claude, "episode-oneshot")).toBe(claude);
    const book = body();
    expect(withPromptCache(book, "book-chapter")).toBe(book);
    expect(promptCacheMode("episode-oneshot", rules, "off")).toBeUndefined();
  });

  it("keeps the writer's rules for twelve hours only when asked, the picture check never", () => {
    expect(promptCacheTtl("episode-oneshot", undefined)).toBe("30m");
    expect(promptCacheTtl("episode-oneshot", "12h")).toBe("12h");
    expect(promptCacheTtl("series-image-qa-1-1", "12h")).toBe("30m");
  });
});
