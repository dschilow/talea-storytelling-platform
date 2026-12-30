import { describe, expect, test } from "bun:test";
import { runDevelopmentStage } from "./developments";

/** Answers with one trait per hero and keeps what the stage sent. */
function recordingLlm(answer: unknown) {
  const sent: string[] = [];
  const llm = async (request: { system: string; user: string }) => {
    sent.push(request.system, request.user);
    return { text: JSON.stringify(answer), modelUsed: "test", usage: { prompt: 0, completion: 0, total: 0, costUSD: 0 }, durationMs: 0 };
  };
  return { llm: llm as any, sent };
}

const heroes = [{ id: "nora", name: "Nora" }, { id: "ben", name: "Ben" }] as any;

describe("avatar development stage", () => {
  test("reads a full-length story to its last sentence", async () => {
    const filler = "Der Weg führte weiter durch den Wald. ".repeat(110);
    const pages = [1, 2, 3].map((order) => ({ order, title: "", content: filler + (order === 3 ? "Erst als beide zogen, läutete die Glocke." : "") }));
    expect(pages.reduce((sum, page) => sum + page.content.length, 0)).toBeGreaterThan(12_000);
    const { llm, sent } = recordingLlm({ developments: [] });
    await runDevelopmentStage(llm, { heroes, title: "T", pages: pages as any }, "support");
    expect(sent[1]).toContain("Erst als beide zogen, läutete die Glocke.");
  });

  test("keeps a reason with every change and drops one without", async () => {
    const { llm } = recordingLlm({ developments: [
      { name: "Nora", changedTraits: [{ trait: "teamwork", change: 3, description: "Nora zog das Seil zusammen mit Ben." }, { trait: "courage", change: 2, description: "" }] },
      { name: "Ben", changedTraits: [{ trait: "knowledge.history", change: 9, description: "Ben las die Inschrift am alten Turm." }] },
    ] });
    const { developments } = await runDevelopmentStage(llm, { heroes, title: "T", pages: [{ order: 1, title: "", content: "x" }] as any }, "support");
    expect(developments).toEqual([
      { avatarId: "nora", name: "Nora", changedTraits: [{ trait: "teamwork", change: 3, description: "Nora zog das Seil zusammen mit Ben." }] },
      { avatarId: "ben", name: "Ben", changedTraits: [{ trait: "knowledge.history", change: 3, description: "Ben las die Inschrift am alten Turm." }] },
    ]);
  });
});
