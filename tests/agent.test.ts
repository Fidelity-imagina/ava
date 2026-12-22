import assert from "node:assert/strict";
import { test } from "node:test";
import { MockLanguageModelV4 } from "ai/test";
import { answerQuestion } from "../lib/agent";
import { ground, type Source } from "../lib/answer";
import type { Search } from "../lib/search";

const src = (id: string, title: string): Source => ({ id, kind: "catalog", title, text: `${title} text`, verified: false, status: "Draft", owners: "", url: "https://ks.test" });
const usage = { inputTokens: { total: 1, noCache: 1, cacheRead: undefined, cacheWrite: undefined }, outputTokens: { total: 1, text: 1, reasoning: undefined } };
type Step = { search: string } | { draft: unknown };

/** A model that follows a script, one step per call. */
function scripted(steps: Step[]) {
  let i = 0;
  const model = new MockLanguageModelV4({
    doGenerate: async () => {
      const s = steps[Math.min(i++, steps.length - 1)];
      return "search" in s
        ? { content: [{ type: "tool-call" as const, toolCallId: `c${i}`, toolName: "search", input: JSON.stringify({ query: s.search }) }], finishReason: { unified: "tool-calls" as const, raw: undefined }, usage, warnings: [] }
        : { content: [{ type: "text" as const, text: JSON.stringify({ chat: null, ...(s.draft as object) }) }], finishReason: { unified: "stop" as const, raw: undefined }, usage, warnings: [] };
    },
  });
  return model;
}
const searchOf = (results: Record<string, Source[]>, asked: string[] = []): Search => async (q) => { asked.push(q); return { sources: results[q] ?? [], unreachable: [] }; };
const ask = (model: MockLanguageModelV4, search: Search) => answerQuestion({ question: "Who runs Lighthouse?", history: [], search, model });

test("searches again when the first search falls short, then answers with its source", async () => {
  const asked: string[] = [];
  const a = await ask(scripted([{ search: "one" }, { search: "two" }, { draft: { statements: [{ text: "Sam runs it.", sources: ["b"] }], missing: null } }]), searchOf({ two: [src("a", "A"), src("b", "B")] }, asked));
  assert.deepEqual(asked, ["one", "two"]);
  assert.deepEqual(a.statements, [{ text: "Sam runs it.", sources: [0] }]);
  assert.deepEqual(a.sources.map((s) => s.id), ["b"]);
});

test("nothing found: she doesn't have it", async () => {
  const a = await ask(scripted([{ search: "one" }, { draft: { statements: [], missing: "who runs it" } }]), searchOf({}));
  assert.equal(a.statements.length, 0);
});

test("a confident answer with no source, or an invented one, never gets out", async () => {
  for (const sources of [[], ["made-up"]]) {
    const a = await ask(scripted([{ search: "one" }, { draft: { statements: [{ text: "It's definitely Alex.", sources }], missing: null } }]), searchOf({ one: [src("a", "A")] }));
    assert.equal(a.statements.length, 0); assert.equal(a.sources.length, 0);
  }
});

test("answering without searching never gets out", async () => {
  const a = await ask(scripted([{ draft: { statements: [{ text: "Alex.", sources: ["a"] }], missing: null } }]), searchOf({ one: [src("a", "A")] }));
  assert.equal(a.statements.length, 0);
});

test("on the last step she has to answer, not search", async () => {
  const model = scripted([{ search: "1" }, { search: "2" }, { search: "3" }, { search: "4" }, { search: "5" }, { draft: { statements: [], missing: null } }]);
  await ask(model, searchOf({}));
  assert.equal(model.doGenerateCalls.length, 6);
  assert.equal(model.doGenerateCalls.at(-1)!.toolChoice?.type, "none");
});

test("part of an answer dropped is said to be missing", () => {
  const a = ground({ statements: [{ text: "Known.", sources: ["a"] }, { text: "Unknown.", sources: ["x"] }], missing: null }, new Map([["a", src("a", "A")]]), []);
  assert.equal(a.statements.length, 1); assert.ok(a.missing);
});

test("small talk gets a friendly reply, with no sources", async () => {
  const a = await ask(scripted([{ draft: { chat: "Good, thanks!", statements: [], missing: null } }]), searchOf({}));
  assert.equal(a.chat, "Good, thanks!"); assert.equal(a.sources.length, 0);
});

test("a chatty reply can't stand in for an answer she looked for", async () => {
  const looked = await ask(scripted([{ search: "one" }, { draft: { chat: "It's definitely Alex.", statements: [], missing: null } }]), searchOf({}));
  const drafted = ground({ chat: "It's Alex.", statements: [{ text: "Alex.", sources: [] }], missing: null }, new Map(), [], false);
  const long = ground({ chat: "Alex. ".repeat(100), statements: [], missing: null }, new Map(), [], false);
  for (const a of [looked, drafted, long]) assert.equal(a.chat, undefined);
});
