// Prova i controlli senza modello: le esecuzioni giuste devono passare, quelle sbagliate no,
// e un modello che non fa nulla non deve superare nessun caso. Poi un giro vero via HTTP con un server finto.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { promisify } from "node:util";
import { CASES, type Step } from "./cases.ts";
import { MAX_STEPS, runCase, type Ask } from "./engine.ts";

const script = (steps: Step[]): Ask => {
  let i = 0;
  return async () => {
    const s = steps[i++];
    return { tokens: 1, ms: 1, message: s
      ? { role: "assistant", content: null, tool_calls: [{ id: `c${i}`, function: { name: s[0], arguments: JSON.stringify(s[1]) } }] }
      : { role: "assistant", content: "Fatto." } };
  };
};

test("20 casi, 4 varianti per ognuna delle 5 automazioni", () => {
  assert.equal(CASES.length, 20);
  for (const a of new Set(CASES.map((c) => c.automation))) assert.equal(new Set(CASES.filter((c) => c.automation === a).map((c) => c.variant)).size, 4);
});

for (const c of CASES) {
  test(`${c.id} giusta → passa`, async () => {
    const r = await runCase(c, script(c.good));
    assert.deepEqual(r.failed, []);
    assert.equal(r.unknown + r.invalid, 0);
  });
  for (const [why, steps] of Object.entries(c.bad)) test(`${c.id} ${why} → non passa`, async () => {
    const r = await runCase(c, script(steps));
    assert.equal(r.ok, false);
    assert.equal(r.unknown + r.invalid, 0);
  });
  test(`${c.id} non fa nulla → non passa`, async () => assert.equal((await runCase(c, script([]))).ok, false));
}

test("strumento inventato e argomenti sbagliati si contano e tornano come errore", async () => {
  const r = await runCase(CASES[0], script([["fix_everything", {}], ["get_ticket", {}], ["update_ticket", { ticket_id: "T-1041", priority: "ALTA" }], ["get_ticket", { ticket_id: "T-9999" }]]));
  assert.deepEqual([r.unknown, r.invalid], [1, 2]);
});

test("un modello che gira a vuoto si ferma al limite", async () => {
  const r = await runCase(CASES[0], script(Array.from({ length: 50 }, (): Step => ["list_tickets", {}])));
  assert.equal(r.end, "limite");
  assert.equal(r.steps, MAX_STEPS);
});

test("giro completo via HTTP, con ripresa", async () => {
  let seen = 0;
  const server = createServer(async (req, res) => {
    let body = ""; for await (const part of req) body += part;
    const { messages, tools } = JSON.parse(body);
    assert.ok(tools.length > 20);
    seen++;
    const c = CASES.find((x) => x.task === messages[1].content && x.id === "1a")!;
    const s = c.good[messages.filter((m: any) => m.role === "assistant").length];
    res.setHeader("content-type", "application/json");
    res.end(JSON.stringify({ usage: { completion_tokens: 5 }, choices: [{ message: s
      ? { role: "assistant", content: null, tool_calls: [{ id: "x", type: "function", function: { name: s[0], arguments: JSON.stringify(s[1]) } }] } : { role: "assistant", content: "Fatto." } }] }));
  }).listen(0, "127.0.0.1");
  await new Promise((ok) => server.once("listening", ok));
  const out = mkdtempSync(join(tmpdir(), "autom-")), url = `http://127.0.0.1:${(server.address() as any).port}`;
  const go = () => promisify(execFile)(process.execPath, [join(import.meta.dirname, "run.ts"), "--model", "finto", "--url", url, "--only", "1a", "--reps", "2", "--out", out]);
  const { stdout } = await go();
  assert.match(stdout, /100% riusciti su 2 tentativi/);
  const before = seen;
  await go(); // tutto già fatto: nessuna richiesta nuova
  assert.equal(seen, before);
  assert.equal(readFileSync(join(out, "finto.jsonl"), "utf8").trim().split("\n").length, 2);
  server.close();
});
