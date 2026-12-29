// Fa le domande a un modello servito da llama-server e salva le risposte.
// Uso: node run.ts --model NOME [--url http://127.0.0.1:8080] [--out cartella]
// Riprende da dove era rimasto; una domanda modificata viene rifatta.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { questionHash, readQuestions, type ModelAnswers } from "./questions.ts";

const { values: opt } = parseArgs({ options: {
  model: { type: "string" }, url: { type: "string", default: "http://127.0.0.1:8080" },
  questions: { type: "string", default: join(import.meta.dirname, "chat-domande.md") },
  out: { type: "string", default: join(process.env.RISULTATI ?? join(import.meta.dirname, "..", "miei-risultati"), "chat") },
} });
if (!opt.model) { console.error("manca --model"); process.exit(2); }

// Impostazioni consigliate da chi ha fatto il modello, con il ragionamento attivo dove c'è.
const SAMPLING: [RegExp, Record<string, unknown>][] = [
  [/^(Qwen4|Qwen3\.8)/, { temperature: 1, top_p: 0.95, top_k: 20, min_p: 0 }],
  [/^NemoChonk/, { temperature: 1, top_p: 1, top_k: 0, min_p: 0.005, reasoning_effort: "high" }],
  [/^Qwen3-235B/, { temperature: 0.7, top_p: 0.8, top_k: 20, min_p: 0 }],
  [/^Qwen3-/, { temperature: 0.6, top_p: 0.95, top_k: 20, min_p: 0 }],
  [/^gpt-oss/, { temperature: 1, top_p: 1, top_k: 0, min_p: 0 }],
  [/^GLM-4\.5/, { temperature: 0.6, top_p: 0.95, top_k: 0, min_p: 0 }], // la scheda non le indica: valori usati di solito
];
const sampling = SAMPLING.find(([re]) => re.test(opt.model!))?.[1];
if (!sampling) { console.error(`nessuna impostazione per ${opt.model}: aggiungila in run.ts`); process.exit(2); }

mkdirSync(opt.out, { recursive: true });
const file = join(opt.out, `${opt.model}.json`);
const data: ModelAnswers = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : { model: opt.model, items: [] };

for (const q of readQuestions(opt.questions)) {
  const hash = questionHash(q);
  if (data.items.some((x) => x.n === q.n && x.hash === hash)) continue;
  const messages: { role: string; content: string }[] = [], answers: string[] = [];
  let tokens = 0;
  const t0 = performance.now();
  for (const turn of q.turns) {
    messages.push({ role: "user", content: turn });
    const res = await fetch(`${opt.url}/v1/chat/completions`, {
      method: "POST", headers: { "content-type": "application/json" }, signal: AbortSignal.timeout(20 * 60_000),
      body: JSON.stringify({ messages, seed: 1, max_tokens: 24000, ...sampling }),
    });
    if (!res.ok) { console.error(`!!! domanda ${q.n}: HTTP ${res.status} ${(await res.text()).slice(0, 300)}`); process.exit(1); }
    const body: any = await res.json();
    if (body.choices[0].finish_reason === "length") console.log(`!!! domanda ${q.n}: tagliata al limite di token`);
    // Solo la risposta, senza il ragionamento: è quello che si vede in chat.
    const text = String(body.choices[0].message.content ?? "").replace(/^\s*<think>[\s\S]*?<\/think>/, "").trim();
    answers.push(text || "(nessuna risposta: il modello ha finito lo spazio ragionando)");
    messages.push({ role: "assistant", content: text });
    tokens += body.usage?.completion_tokens ?? 0;
  }
  const seconds = (performance.now() - t0) / 1000;
  data.items = [...data.items.filter((x) => x.n !== q.n), { n: q.n, hash, answers, seconds, tokens }].sort((a, b) => a.n - b.n);
  writeFileSync(file, JSON.stringify(data, null, 1));
  console.log(`domanda ${q.n}: ${seconds.toFixed(0)} s, ${tokens} token`);
}
console.log(`=== ${opt.model}: ${data.items.length} risposte in ${file}`);
