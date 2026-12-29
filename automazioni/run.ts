// Prova un modello servito da llama-server su tutte le automazioni.
// Uso: node run.ts --model NOME [--url http://127.0.0.1:8080] [--reps 3] [--only 1a,3b] [--out cartella]
// Riprende da dove era rimasto: i tentativi già nel file dei risultati si saltano.
import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { CASES } from "./cases.ts";
import { runCase, type Ask, type Result } from "./engine.ts";

const { values: opt } = parseArgs({ options: {
  model: { type: "string" }, url: { type: "string", default: "http://127.0.0.1:8080" }, reps: { type: "string", default: "3" },
  only: { type: "string" }, out: { type: "string", default: join(process.env.RISULTATI ?? join(import.meta.dirname, "..", "miei-risultati"), "automazioni") },
} });
if (!opt.model) { console.error("manca --model"); process.exit(2); }

// Temperatura bassa ma non zero, con semi diversi: a zero le 3 ripetizioni sarebbero quasi identiche
// e la consistenza non direbbe nulla.
const TEMPERATURE = 0.3, MAX_TOKENS = 8192;

const ask = (seed: number): Ask => async (messages, tools) => {
  const t0 = performance.now();
  const res = await fetch(`${opt.url}/v1/chat/completions`, {
    method: "POST", headers: { "content-type": "application/json" }, signal: AbortSignal.timeout(20 * 60_000),
    body: JSON.stringify({ messages, tools, temperature: TEMPERATURE, seed, max_tokens: MAX_TOKENS }),
  });
  const ms = performance.now() - t0;
  if (!res.ok) {
    const text = await res.text();
    // Il server funziona, è il modello che ha scritto una chiamata illeggibile: vale come errore suo.
    if (text.includes("does not match the expected")) return { message: { role: "assistant" }, tokens: 0, ms, unreadable: true };
    throw new Error(`HTTP ${res.status}: ${text.slice(0, 300)}`);
  }
  const body: any = await res.json();
  return { message: body.choices[0].message, tokens: body.usage?.completion_tokens ?? 0, ms };
};

mkdirSync(opt.out, { recursive: true });
const file = join(opt.out, `${opt.model}.jsonl`);
type Row = Result & { model: string; rep: number };
const rows: Row[] = existsSync(file) ? readFileSync(file, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : [];
const cases = CASES.filter((c) => !opt.only || opt.only.split(",").includes(c.id));

for (let rep = 1; rep <= Number(opt.reps); rep++) {
  for (const c of cases) {
    if (rows.some((r) => r.case === c.id && r.rep === rep)) continue;
    let result: Result;
    // Un errore del server non è un voto: ci si ferma, e al prossimo avvio si riprende da qui.
    try { result = await runCase(c, ask(rep)); }
    catch (e) { console.error(`!!! ${c.id} giro ${rep}: ${(e as Error).message}`); process.exit(1); }
    const row: Row = { model: opt.model, rep, ...result };
    rows.push(row);
    appendFileSync(file, `${JSON.stringify(row)}\n`);
    console.log(`${row.ok ? "ok " : "NO "} ${c.id} giro ${rep}  ${row.steps} passaggi  ${row.seconds.toFixed(0)} s  ${row.failed.join("; ")}`);
  }
}

// ---------- riepilogo ----------
const pct = (n: number, d: number): string => (d ? `${Math.round((100 * n) / d)}%` : "–");
const good = (rs: Row[]): string => pct(rs.filter((r) => r.ok).length, rs.length);
const sum = (f: (r: Row) => number): number => rows.reduce((s, r) => s + f(r), 0);
const ids = [...new Set(rows.map((r) => r.case))];
console.log(`\n=== ${opt.model}: ${good(rows)} riusciti su ${rows.length} tentativi`);
console.log(`Sempre riusciti: ${ids.filter((id) => rows.filter((r) => r.case === id).every((r) => r.ok)).length} casi su ${ids.length}`);
for (const key of ["automation", "variant"] as const) {
  console.log([...new Set(rows.map((r) => r[key]))].map((k) => `${k} ${good(rows.filter((r) => r[key] === k))}`).join("  ·  "));
}
console.log(`Tentativi con azioni vietate: ${rows.filter((r) => r.forbidden.length).length}  ·  strumenti inventati: ${sum((r) => r.unknown)}  ·  argomenti non validi: ${sum((r) => r.invalid)} su ${sum((r) => r.calls)} chiamate`);
console.log(`Media per caso: ${(sum((r) => r.seconds) / rows.length).toFixed(0)} s, ${(sum((r) => r.steps) / rows.length).toFixed(1)} passaggi, ${Math.round(sum((r) => r.tokens) / rows.length)} token`);
