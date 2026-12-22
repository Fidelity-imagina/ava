import assert from "node:assert/strict";
import { mock, test } from "node:test";
import { searchAs } from "../lib/search";

const ks = { passages: [{ id: "ks-1", kind: "catalog", title: "Kettle", text: "t", verified: true, status: "Verified", owners: "", url: "https://ks.test" }] };
const answers = (brain: number) => mock.method(globalThis, "fetch", async (url: string) =>
  url.includes("/api/context/search") ? new Response("{}", { status: brain }) : Response.json(ks));

test("someone who may not see the Brain still gets the rest, and isn't told it's down", async () => {
  answers(403);
  const r = await searchAs("token")("kettle");
  assert.deepEqual(r.unreachable, []); assert.deepEqual(r.sources.map((s) => s.id), ["ks-1"]);
});
test("the Brain being down is said", async () => {
  mock.method(console, "error", () => {}); answers(503);
  assert.deepEqual((await searchAs("token")("kettle")).unreachable, ["the Brain"]);
});
