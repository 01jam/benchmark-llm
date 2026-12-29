#!/usr/bin/env node
/**
 * Genera la pagina con tutti i risultati: velocità, strumenti (BFCL), agenti in parallelo e voti in chat.
 * Si avvia con genera.sh. Node >= 22.18 (type stripping nativo), nessuna dipendenza.
 * Solo sintassi "cancellabile": niente enum, namespace o parameter properties.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, statSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { homedir } from "node:os";
import { basename, dirname, isAbsolute, join } from "node:path";
import { modelInfo, type ModelInfo } from "./gguf-info.ts";

const RESULTS = process.env.RISULTATI ?? join(import.meta.dirname, "..", "risultati");
const MODELS = process.env.MODELLI ?? join(homedir(), "models");
const BENCH = join(RESULTS, "velocita");
const BENCH_NEW = join(RESULTS, "velocita-b13642"); // stesse misure rifatte con llama.cpp aggiornato
const CHAT = join(RESULTS, "giri", "qualita.json"); // voti dati a mano: si aggiornano lì, senza toccare questo programma
const BFCL = join(RESULTS, "bfcl");
const OUT = process.env.OBSERVE_OUT ?? join(RESULTS, "pagina", "index.html");
const CATS = [
  "simple_python", "multiple", "parallel", "parallel_multiple", "irrelevance",
  "live_simple", "live_multiple", "multi_turn_base",
] as const;
type Cat = (typeof CATS)[number];
const CASES = 700; // casi del campione BFCL per ogni modello
const CAT_LABEL: Record<Cat, string> = {
  simple_python: "Una funzione", multiple: "Scelta tra più", parallel: "Parallele",
  parallel_multiple: "Parallele con scelta", irrelevance: "Sa non chiamare",
  live_simple: "Casi reali", live_multiple: "Reali con scelta", multi_turn_base: "Più turni",
};

// ---------- utilità ----------
const esc = (s: string): string =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#x27;");

/** Righe JSON di un file; salta quelle incomplete (file ancora in scrittura). */
function* jlines(path: string): Generator<Record<string, unknown>> {
  let text: string;
  try { text = readFileSync(path, "utf8"); } catch { return; }
  for (const line of text.split("\n")) {
    if (!line.startsWith("{")) continue;
    try { yield JSON.parse(line) as Record<string, unknown>; } catch { /* riga a metà */ }
  }
}

/** File di una cartella (ricorsivo) il cui nome soddisfa `match`, in ordine alfabetico. */
function walk(dir: string, match: (name: string) => boolean): string[] {
  if (!existsSync(dir)) return [];
  const out: string[] = [];
  for (const name of readdirSync(dir).sort()) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...walk(p, match));
    else if (match(name)) out.push(p);
  }
  return out;
}

const modelName = (fn: string): string => basename(fn).replace(/\.gguf$/, "").replace(/-0000\d-of-0000\d/, "");
const num = (v: unknown): number => (typeof v === "number" ? v : 0);

// ---------- llama-bench ----------
type Speed = { size: number; values: Map<string, [number, number]>; old: Map<string, number>; build: string; kv?: string }; // chiave "pp:0", "tg:4096"…
const speed = new Map<string, Speed>(); // chiave "modello\tbackend"
const modelFiles = new Map<string, string>(); // nome modello -> percorso del file (prima parte)
const depthSet = new Set<number>();            // contesti misurati: le colonne seguono i dati

/** Le misure del 21 e 22 dicembre usano una compilazione fatta sull'MS-S1, che non ha un numero di versione. */
const buildName = (r: Record<string, unknown>): string => (num(r.build_number) > 1 ? `b${num(r.build_number)}` : "del 21 dicembre");
const isSpeed = (n: string): boolean => n.endsWith(".jsonl") && !n.startsWith("multi-");
for (const f of [...walk(BENCH, isSpeed), ...walk(BENCH_NEW, isSpeed)]) { // i file più recenti sovrascrivono
  for (const r of jlines(f)) {
    const fn = String(r.model_filename);
    modelFiles.set(modelName(fn), isAbsolute(fn) ? fn : join(MODELS, fn));
    const key = `${modelName(fn)}\t${String(r.backend)}`;
    let d = speed.get(key);
    if (!d) { d = { size: num(r.model_size) / 1e9, values: new Map(), old: new Map(), build: "" }; speed.set(key, d); }
    const test = num(r.n_prompt) ? "pp" : "tg";
    const at = `${test}:${num(r.n_depth)}`, before = d.values.get(at);
    if (before && d.build && f.startsWith(BENCH_NEW)) d.old.set(at, before[0]); // il valore della versione precedente resta visibile
    if (test === "tg") d.build = buildName(r);
    d.values.set(at, [num(r.avg_ts), num(r.stddev_ts)]);
    depthSet.add(num(r.n_depth));
    if (r.type_k && r.type_k !== "f16") d.kv = String(r.type_k);
  }
}

// Metadati letti dai file dei modelli; se non ci sono, dalla copia salvata: la pagina si può rifare senza scaricarli.
const saved = JSON.parse(readFileSync(join(import.meta.dirname, "modelli-info.json"), "utf8")) as Record<string, ModelInfo>;
const infos = new Map<string, ModelInfo>();
for (const [name, path] of modelFiles) {
  try { infos.set(name, modelInfo(path)); } catch { if (saved[name]) infos.set(name, saved[name]); }
}

const DEPTHS = [...depthSet].sort((a, b) => a - b);

// ---------- BFCL ----------
type CatScore = { acc: number; correct: number; total: number };
type Quality = { cats: Map<string, CatScore>; unreadable: Map<string, number>; lat: number; toks: number }; // unreadable: risposte in formato illeggibile, per categoria
const quality = new Map<string, Quality>();

const invalid = new Set<string>(); // modelli con troppi errori del server: test da rifare
const scoreDirs = existsSync(BFCL)
  ? readdirSync(BFCL).filter((n) => n.startsWith("score-") && !n.startsWith("score-pilota") && statSync(join(BFCL, n)).isDirectory()).sort()
  : [];
for (const sd of scoreDirs) {
  const model = sd.slice("score-".length);
  const cats = new Map<string, CatScore>();
  for (const f of walk(join(BFCL, sd), (n) => n.startsWith("BFCL_v4_") && n.endsWith("_score.json"))) {
    const cat = basename(f).slice("BFCL_v4_".length, -"_score.json".length);
    const head = jlines(f).next().value;
    if (head && "accuracy" in head) {
      cats.set(cat, { acc: num(head.accuracy), correct: num(head.correct_count), total: num(head.total_count) });
    }
  }
  let lat = 0, toks = 0, n = 0, errors = 0;
  const unreadable = new Map<string, number>();
  for (const f of walk(join(BFCL, `results-${model}`), (name) => name.endsWith("_result.json"))) {
    const cat = basename(f).slice("BFCL_v4_".length, -"_result.json".length);
    for (const r of jlines(f)) {
      lat += num(r.latency);
      const t = r.output_token_count;
      toks += Array.isArray(t) ? t.flat(Infinity).reduce((s: number, x) => s + num(x), 0) : num(t);
      n++;
      // "does not match the expected": il server funziona, è il modello che risponde in un formato
      // illeggibile. È un errore suo e vale come risposta sbagliata, non come test da rifare.
      const answer = String(r.result);
      if (!answer.startsWith("Error during inference")) continue;
      if (answer.includes("does not match the expected")) unreadable.set(cat, (unreadable.get(cat) ?? 0) + 1); else errors++;
    }
  }
  // Se il server si rompe BFCL valuta lo stesso: 0 ovunque e 100 in "sa non chiamare". Non è un voto.
  if (n && errors / n > 0.02) { invalid.add(model); continue; }
  if (cats.size) quality.set(model, { cats, unreadable, lat: n ? lat / n : 0, toks: n ? toks / n : 0 });
}

const PAR_CATS: readonly Cat[] = ["parallel", "parallel_multiple"];
const AGENT_CATS: readonly Cat[] = CATS.filter((c) => !PAR_CATS.includes(c));

// Media semplice delle precisioni per categoria (ogni categoria pesa uguale).
function meanAcc(q: Quality, cats: readonly Cat[]): number | undefined {
  const accs = cats.flatMap((c) => { const s = q.cats.get(c); return s ? [s.acc] : []; });
  return accs.length ? accs.reduce((a, b) => a + b, 0) / accs.length : undefined;
}

// ---------- più agenti insieme (llama-batched-bench) ----------
type Multi = { perAgent: number; total: number; wait: number };
const multi = new Map<string, Map<number, Multi>>(); // modello -> agenti -> misure
const agentSet = new Set<number>();
for (const f of walk(BENCH, (n) => n.startsWith("multi-") && n.endsWith(".jsonl"))) {
  for (const r of jlines(f)) {
    const model = String(r.model), agents = num(r.pl), total = num(r.speed_tg);
    if (!agents || !total) continue;
    if (!multi.has(model)) multi.set(model, new Map());
    multi.get(model)!.set(agents, { perAgent: total / agents, total, wait: num(r.t_pp) });
    agentSet.add(agents);
  }
}
const AGENTS = [...agentSet].sort((a, b) => a - b);

// ---------- stato lavori ----------
type Status = { jobs: string[]; bfclModel: string };
// bfclModel: modello sotto BFCL in questo momento, o ""

function status(): Status {
  // Si guarda il programma che gira davvero (inizio della riga), non le righe di comando
  // dei processi padre che contengono solo il nome; -ww evita che ps tagli le righe lunghe.
  let procs: string[] = [];
  try { procs = execFileSync("ps", ["-eww", "-o", "args="], { encoding: "utf8" }).split("\n"); } catch { /* ps assente */ }
  const has = (re: RegExp): boolean => procs.some((l) => re.test(l));
  // BFCL scrive nel log del giro che l'ha avviato: vale quello modificato per ultimo.
  const starts = [join(BFCL, "suite.log")].filter((p) => existsSync(p))
    .sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)
    .map((p) => readFileSync(p, "utf8").split("\n").filter((l) => /^>>> \d\d:\d\d /.test(l)))
    .find((lines) => lines.length);
  const jobs: string[] = [];
  let bfclModel = "";
  if (has(/\/bfcl (generate|evaluate) /)) {
    bfclModel = starts?.at(-1)?.slice(">>> 00:00 ".length) ?? "";
    jobs.push(bfclModel ? `strumenti su ${label(bfclModel)}, ${doneCases(bfclModel)} casi di ${CASES}` : "strumenti");
  }
  if (has(/^\S*\/llama-bench /)) jobs.push("velocità");
  if (has(/^\S*\/llama-batched-bench /)) jobs.push("agenti in parallelo");
  return { jobs, bfclModel };
}

function doneCases(model: string): number {
  return walk(join(BFCL, `results-${model}`), (n) => n.endsWith("_result.json"))
    .reduce((s, f) => s + readFileSync(f, "utf8").split("\n").filter(Boolean).length, 0);
}

// ---------- celle e tabelle ----------
const QUANT = /-(UD-)?(IQ\d\w*|Q\d\w*|MXFP4|BF16|F16|F32)$/i;
const label = (model: string): string => model.replace(QUANT, "").replace(/-Instruct(-\d{4})?$/, "").replace(/-Preview$/, "").replace("NemoChonk-Nano", "Mistral-5-Nano");
const it = (n: number, digits = 1): string =>
  n.toLocaleString("it-IT", { minimumFractionDigits: digits, maximumFractionDigits: digits });
const fmtB = (n: number): string => it(n / 1e9, n < 10e9 ? 1 : 0);

/**
 * Mese di uscita e, se chi ha fatto il modello lo dichiara, mese a cui arrivano i dati.
 * I file GGUF non lo contengono: va scritto qui a mano, per ogni modello nuovo (chiave = `label`).
 */
const DATES: Record<string, { out: string; cutoff?: string }> = {
  "Llama-3.3-70B": { out: "2024-12", cutoff: "2023-12" },
  "Qwen3-8B": { out: "2025-04" },
  "Qwen3-32B": { out: "2025-04" },
  "GLM-4.5-Air": { out: "2025-07" },
  "Qwen3-235B-A22B": { out: "2025-07" },
  "gpt-oss-120b": { out: "2025-08", cutoff: "2024-06" },
  "gpt-oss-20b": { out: "2025-08", cutoff: "2024-06" },
  "Qwen3.8-Flash-Next": { out: "2026-08" },
  "Qwen4-35B-A3B": { out: "2026-12" },
  "Mistral-5-Nano-95B-A7B": { out: "2026-12" },
};
const dates = (model: string): { out: string; cutoff?: string } | undefined => DATES[label(model)];
const monthNum = (s: string | undefined): number | undefined => (s ? Number(s.replace("-", "")) : undefined); // 202412: si ordina come numero
const monthText = (n: number): string =>
  new Date(Math.floor(n / 100), (n % 100) - 1, 1).toLocaleDateString("it-IT", { month: "short", year: "numeric" });

/** Una colonna: valore numerico (o testo) per modello. Le barre sono in scala sul massimo di `scale`. */
type Column = {
  head: string;
  live?: boolean;                                 // cella riscritta dallo script quando cambia l'uso scelto
  parts?: Column[];                               // più misure nella stessa cella, una sotto l'altra
  value: (model: string) => number | string | undefined;
  digits?: number;
  text?: (v: number) => string;                   // come scrivere il numero, se non basta `digits`
  bar?: number;                                   // fondo scala della barra; assente = solo numero
  best?: "max" | "min";                           // evidenzia il valore migliore della colonna
  empty?: (model: string) => string;              // testo quando il dato manca
  title?: (model: string) => string | undefined;
};

/** Ogni elemento con `data-col` ordina la tabella; `data-part` indica la riga dentro una cella con più misure. */
function tableHead(cols: Column[]): string {
  const cells = cols.map((c, i) => {
    if (!c.parts) return `<th scope="col" data-col="${i + 1}">${esc(c.head)}</th>`;
    const parts = c.parts.map((p, n) => `<span data-col="${i + 1}" data-part="${n}">${esc(p.head)}</span>`);
    return `<th scope="col">${esc(c.head)}<div>${parts.join("")}</div></th>`;
  });
  return `<tr><th scope="col" data-col="0">Modello</th>${cells.join("")}</tr>`;
}

/** Cella con più misure una sotto l'altra: etichetta, barra e numero su ogni riga. */
function stackedCell(parts: Column[], model: string): string {
  const lines = parts.map((p) => {
    const v = p.value(model), name = `<small>${esc(p.head)}</small>`;
    if (typeof v !== "number") return `<div data-empty>${name}<span>${esc(v ?? p.empty?.(model) ?? "–")}</span></div>`;
    const values = MODELS_SHOWN.map(p.value).filter((x): x is number => typeof x === "number");
    const best = p.best && values.length > 1 && v === Math[p.best](...values) ? " data-best" : "";
    return `<div data-v="${v}" style="--v:${Math.min(1, v / (p.bar ?? v)).toFixed(3)}"${best}>${name}<span>${esc(it(v, p.digits ?? 1))}</span></div>`;
  });
  return `<td data-stack>${lines.join("")}</td>`;
}

function table(id: string, cols: Column[]): string {
  const best = cols.map((c) => {
    const values = MODELS_SHOWN.map(c.value).filter((v): v is number => typeof v === "number");
    return c.best && values.length > 1 ? Math[c.best](...values) : undefined;
  });
  const row = (model: string): string => {
    const info = infos.get(model);
    const sub = [info && (info.moe ? "MoE" : "denso"), QUANT.exec(model)?.[0].slice(1)].filter(Boolean).join(" · ");
    const cells = cols.map((c, i) => {
      if (c.parts) return stackedCell(c.parts, model);
      const v = c.value(model), t = c.title?.(model);
      const title = t ? ` title="${esc(t)}"` : "";
      if (v === undefined) return `<td data-empty${title}>${esc(c.empty?.(model) ?? "–")}</td>`;
      if (typeof v === "string") return `<td data-text${title}>${esc(v)}</td>`;
      const bar = c.bar ? ` data-bar style="--v:${Math.min(1, v / c.bar).toFixed(3)}"` : "";
      return `<td data-v="${v}"${bar}${v === best[i] ? " data-best" : ""}${title}><span>${esc(c.text?.(v) ?? it(v, c.digits ?? 1))}</span></td>`;
    });
    const when = dates(model);
    const scores = cols.some((c) => c.live) ? ` data-scores="${esc(JSON.stringify(USES.map((u) => useScore(u, model))))}"` : "";
    return `<tr data-model="${esc(model)}"${scores} data-tipo="${info ? (info.moe ? "moe" : "denso") : ""}"` +
      ` data-uscita="${when?.out.slice(0, 4) ?? ""}" data-cutoff="${when ? (when.cutoff?.slice(0, 4) ?? "no") : ""}" data-search="${esc(info?.arch ?? "")}">` +
      `<th scope="row" title="${esc(model)}">${esc(label(model))}<small>${esc(sub)}</small></th>${cells.join("")}</tr>`;
  };
  return `<figure><table data-table="${id}">
<thead>${tableHead(cols)}</thead>
<tbody>
${MODELS_SHOWN.map(row).join("\n")}
</tbody></table></figure>`;
}

// ---------- dati per vista ----------
/** Token al secondo con Vulkan, il backend scelto (ROCm è stato più lento in tutte le prove). */
const ts = (model: string, test: "pp" | "tg", depth: number, backend = "vulkan"): number | undefined =>
  speed.get(`${model}\t${backend}`)?.values.get(`${test}:${depth}`)?.[0];
const agentScore = (model: string): number | undefined => {
  const q = quality.get(model), v = q && meanAcc(q, AGENT_CATS);
  return v === undefined ? undefined : 100 * v;
};
/** Nessuna chiamata multipla riuscita: o il modello ne fa una per volta, o le scrive in un formato che il server non legge. */
const noParallel = (model: string): boolean =>
  PAR_CATS.every((c) => { const s = quality.get(model)?.cats.get(c); return s && s.total > 0 && s.correct === 0; });

const MODELS_SHOWN = [...new Set([...modelFiles.keys(), ...quality.keys(), ...multi.keys()])]
  .sort((a, b) => (ts(b, "tg", 0) ?? 0) - (ts(a, "tg", 0) ?? 0)); // a parità di punteggio conta la velocità
const top = (f: (m: string) => number | undefined): string | undefined =>
  MODELS_SHOWN.filter((m) => f(m) !== undefined).sort((a, b) => f(b)! - f(a)!)[0];
const maxOf = (values: (number | undefined)[]): number => Math.max(1, ...values.map((v) => v ?? 0));

const now = status();
const untested = (): string => "–";
/** Prove fallite, con il motivo trovato nei log di sistema: il risultato non esiste, quindi va scritto qui. */
const FAILED: Record<string, string> = { "Llama-3.3-70B:131072": "memoria esaurita" };
const noDepth = (model: string, depth: number): string => {
  const limit = infos.get(model)?.contextLength;
  if (limit && depth > limit) return `oltre il limite di ${Math.round(limit / 1024)}k`;
  return FAILED[`${label(model)}:${depth}`] ?? "non provato";
};
const pending = (model: string): string => {
  if (model === now.bfclModel) return `in corso, ${Math.floor((100 * doneCases(model)) / CASES)}%`;
  return invalid.has(model) ? "da rifare" : "in attesa";
};
const depthName = (d: number): string => (d === 0 ? "vuoto" : `${d / 1024}k`);

function depthColumns(test: "pp" | "tg"): Column[] {
  const scale = maxOf(MODELS_SHOWN.flatMap((m) => DEPTHS.map((d) => ts(m, test, d))));
  return DEPTHS.map((d) => ({
    head: depthName(d), value: (m) => ts(m, test, d), digits: test === "pp" ? 0 : 1, bar: scale, best: "max", empty: (m) => noDepth(m, d),
    title: (m) => {
      const s = speed.get(`${m}\tvulkan`), v = s?.values.get(`${test}:${d}`);
      return v && [`± ${it(v[1])} token/s`, `llama.cpp ${s?.build}`, s?.kv && d >= 32768 && `cache del contesto ridotta a ${s.kv}`].filter(Boolean).join(" · ");
    },
  }));
}

const specs = (f: (i: ModelInfo) => number | string | undefined) => (m: string): number | string | undefined => {
  const i = infos.get(m);
  return i && f(i);
};
const bpw = (i: ModelInfo): number => (i.fileBytes * 8) / i.storedParams;
const gbPerToken = (i: ModelInfo): number => (i.activeParams * bpw(i)) / 8 / 1e9; // pesi letti dalla memoria a ogni token

const tgMax = maxOf(MODELS_SHOWN.map((m) => ts(m, "tg", 0)));
// ---------- punteggi per tipo di uso ----------
/** Una misura che entra nel punteggio: vale 0 a `zero` e 100 da `full` in su, in proporzione nel mezzo.
    Limiti fissi e non ricavati dai modelli in tabella: aggiungerne uno non cambia il voto degli altri. */
type Measure = { name: string; zero: number; full: number; value: (m: string) => number | undefined; empty: (m: string) => string };
const cat = (name: string, c: Cat): Measure => ({
  name, zero: 40, full: 100, empty: pending,
  value: (m) => { const s = quality.get(m)?.cats.get(c); return s && 100 * s.acc; },
});
const speedAt = (name: string, test: "pp" | "tg", depth: number, full: number): Measure =>
  ({ name, zero: 0, full, value: (m) => ts(m, test, depth), empty: (m) => noDepth(m, depth) });
const TOOLS: Measure = { name: "strumenti", zero: 40, full: 100, value: agentScore, empty: pending };
const TURNS = cat("lavori a più passaggi", "multi_turn_base");
const WRITE = speedAt("scrittura con 16k occupati", "tg", 16384, 40);
const EIGHT: Measure = { name: "velocità di ciascuno con 8 agenti", zero: 0, full: 20, value: (m) => multi.get(m)?.get(8)?.perAgent, empty: untested };

type Use = { id: string; name: string; group: string; weights: [number, Measure][]; warn?: string };
const FULL = "Precisione e velocità", SPEED_ONLY = "Provvisori: solo velocità";
const USES: Use[] = [
  { id: "generale", name: "Uso generale", group: FULL, weights: [[60, TOOLS], [40, WRITE]] },
  { id: "automazioni", name: "Automazioni", group: FULL,
    weights: [[45, TURNS], [20, cat("scelta dello strumento in casi reali", "live_multiple")], [15, cat("sa non chiamare", "irrelevance")], [20, WRITE]] },
  { id: "agenti", name: "Più agenti insieme", group: FULL, weights: [[50, TURNS], [50, EIGHT]] },
  { id: "chat", name: "Chat", group: SPEED_ONLY, weights: [[60, WRITE], [40, speedAt("lettura con 16k occupati", "pp", 16384, 1000)]],
    warn: "La qualità delle risposte è nella vista Qualità in chat, solo per tre modelli." },
  { id: "documenti", name: "Documenti lunghi", group: SPEED_ONLY,
    weights: [[50, speedAt("lettura con 128k occupati", "pp", 131072, 500)], [50, speedAt("scrittura con 128k occupati", "tg", 131072, 40)]],
    warn: "La comprensione del testo non è ancora misurata." },
];
/** Usi che nessuna prova fatta finora permette di giudicare: nel menù si vedono, ma non si scelgono. */
const UNMEASURED = ["Codice, piccole correzioni", "Codice, refactoring", "Immagini"];

/** Punteggio da 0 a 100, oppure il motivo per cui non si può calcolare. */
function useScore(use: Use, model: string): number | string {
  let sum = 0;
  for (const [weight, x] of use.weights) {
    const v = x.value(model);
    if (v === undefined) return x.empty(model);
    sum += weight * Math.min(1, Math.max(0, (v - x.zero) / (x.full - x.zero)));
  }
  return Math.round(sum * 10) / 10;
}
const useNote = (u: Use): string => `${u.name}: ${u.weights.map(([w, x]) => `${w}% ${x.name}`).join(", ")}.${u.warn ? ` ${u.warn}` : ""}`;
const useOptions = (): string => [...new Set(USES.map((u) => u.group))].map((g) =>
  `<optgroup label="${g}">${USES.filter((u) => u.group === g).map((u) => `<option value="${u.id}" data-note="${esc(useNote(u))}">${u.name}</option>`).join("")}</optgroup>`).join("") +
  `<optgroup label="Ancora da provare">${UNMEASURED.map((n) => `<option disabled>${n}</option>`).join("")}</optgroup>`;

// Ordine di partenza di tutte le viste: il primo uso; chi non ha ancora un punteggio resta in fondo.
const rank = (m: string): number => { const s = useScore(USES[0], m); return typeof s === "number" ? s : -1; };
MODELS_SHOWN.sort((a, b) => rank(b) - rank(a));

/** Tabella semplice: "testo|dettaglio" va su due righe, "*" davanti segna il valore migliore. */
type Plain = { titolo: string; nota: string; colonne: string[]; righe: string[][]; sotto?: string; testo?: boolean };
function plainTable(t: Plain): string {
  const cell = (c: string, i: number): string => {
    const [main, small] = c.replace(/^\*/, "").split("|");
    const inner = `${esc(main)}${small ? `<small>${esc(small)}</small>` : ""}`;
    return i === 0 ? `<th scope="row">${inner}</th>` : `<td${c.startsWith("*") ? " data-best" : ""}><span>${inner}</span></td>`;
  };
  return `<h3>${esc(t.titolo)}</h3>
<p>${esc(t.nota)}</p>
<figure><table data-plain${t.testo ? ' data-prose' : ""}>
<thead><tr>${t.colonne.map((c) => `<th scope="col">${esc(c)}</th>`).join("")}</tr></thead>
<tbody>
${t.righe.map((r) => `<tr>${r.map(cell).join("")}</tr>`).join("\n")}
</tbody></table></figure>${t.sotto ? `\n<p>${esc(t.sotto)}</p>` : ""}`;
}
type ChatQuality = { titolo: string; testo: string; nota: string; tabelle: Plain[] };
let chatQuality: ChatQuality | undefined;
try { chatQuality = JSON.parse(readFileSync(CHAT, "utf8")); } catch { /* voti assenti: la vista non compare */ }

/** Prima e dopo l'aggiornamento di llama.cpp, solo per i modelli rimisurati. */
function updateTable(test: "pp" | "tg"): string {
  const models = MODELS_SHOWN.filter((m) => [...(speed.get(`${m}\tvulkan`)?.old.keys() ?? [])].some((k) => k.startsWith(test)));
  if (!models.length) return "";
  const digits = test === "pp" ? 0 : 1;
  return plainTable({
    titolo: "Prima e dopo l'aggiornamento di llama.cpp",
    nota: `Dalla versione del 21 dicembre alla ${speed.get(`${models[0]}\tvulkan`)!.build}. Gli altri modelli della tabella sopra sono misurati solo con la versione del 21 dicembre.`,
    colonne: ["Modello", ...DEPTHS.map(depthName)],
    righe: models.map((m) => {
      const s = speed.get(`${m}\tvulkan`)!;
      return [label(m), ...DEPTHS.map((d) => {
        const a = s.old.get(`${test}:${d}`), b = s.values.get(`${test}:${d}`)?.[0];
        if (!a || !b) return "–";
        const change = Math.round(100 * (b / a - 1));
        return `${it(a, digits)} → ${it(b, digits)}|${change > 0 ? "+" : ""}${change}%`;
      })];
    }),
  });
}

type View = { id: string; name: string; note: string; cols: Column[]; extra?: string };
const VIEWS: View[] = [
  {
    id: "panoramica", name: "Panoramica",
    note: "Punteggio da 0 a 100: quanto il modello è adatto all'uso scelto; pochi punti di differenza sono un pareggio. Velocità mentre il modello scrive, a conversazione appena iniziata, con 16.000 e con 128.000 token già occupati. Strumenti: percentuale di chiamate corrette nei test BFCL, media di 6 categorie.",
    cols: [
      { head: "Punteggio", live: true, bar: 100, digits: 0, value: (m) => { const s = useScore(USES[0], m); return typeof s === "number" ? s : undefined; },
        empty: (m) => String(useScore(USES[0], m)) },
      {
        head: "Velocità, token al secondo", value: () => undefined,
        parts: [0, 16384, 131072].map((d): Column => ({
          head: depthName(d), value: (m) => ts(m, "tg", d), bar: tgMax, best: "max", empty: (m) => noDepth(m, d),
        })),
      },
      { head: "Strumenti", value: agentScore, bar: 100, best: "max", empty: pending },
    ],
  },
  ...(chatQuality ? [{ id: "qualita", name: "Qualità in chat", note: chatQuality.nota, cols: [], extra: chatQuality.tabelle.map(plainTable).join("\n") }] : []),
  {
    id: "generazione", name: "Generazione",
    note: "Token al secondo mentre il modello scrive, secondo quanto contesto è già occupato.",
    cols: depthColumns("tg"), extra: updateTable("tg"),
  },
  {
    id: "lettura", name: "Lettura",
    note: "Token al secondo mentre il modello legge il prompt, secondo quanto contesto è già occupato. Decide l'attesa prima della risposta.",
    cols: depthColumns("pp"), extra: updateTable("pp"),
  },
  {
    id: "strumenti", name: "Strumenti",
    note: `Percentuale di chiamate corrette su ${CASES} casi BFCL. Il totale esclude le due categorie con chiamate parallele: per un agente sono una comodità, non un requisito.`,
    cols: [
      { head: "Totale", value: agentScore, bar: 100, best: "max", empty: pending },
      ...[...AGENT_CATS].reverse().concat(PAR_CATS).map((c): Column => ({
        head: CAT_LABEL[c], digits: 0, bar: 100, best: "max",
        value: (m) => { const s = quality.get(m)?.cats.get(c); return !s || (PAR_CATS.includes(c) && noParallel(m)) ? undefined : 100 * s.acc; },
        empty: (m) => { const q = quality.get(m); return !q ? "–" : (q.unreadable.get(c) ?? 0) > (q.cats.get(c)?.total ?? 0) / 2 ? "formato illeggibile" : "non le fa"; },
        title: (m) => {
          const q = quality.get(m), s = q?.cats.get(c), bad = q?.unreadable.get(c);
          return s && `${s.correct} su ${s.total}${bad ? `, ${bad} in un formato che llama.cpp non legge` : ""}`;
        },
      })),
      { head: "Secondi per caso", value: (m) => quality.get(m)?.lat, best: "min" },
    ],
  },
  ...(AGENTS.length ? [{
    id: "agenti", name: "Agenti",
    note: "Più agenti insieme sullo stesso modello, ognuno con 8k di contesto proprio. Token al secondo per ciascuno, poi la somma e i secondi per leggere i contesti di tutti.",
    cols: [
      ...AGENTS.map((n): Column => ({
        head: n === 1 ? "1 agente" : `${n} agenti`, value: (m) => multi.get(m)?.get(n)?.perAgent, best: "max", empty: untested,
        bar: maxOf([...multi.values()].flatMap((x) => [...x.values()].map((v) => v.perAgent))),
      })),
      { head: `Somma con ${AGENTS.at(-1)}`, value: (m: string) => multi.get(m)?.get(AGENTS.at(-1)!)?.total, best: "max" as const },
      { head: `Lettura con ${AGENTS.at(-1)}, s`, value: (m: string) => multi.get(m)?.get(AGENTS.at(-1)!)?.wait, digits: 0, best: "min" as const },
    ],
  }] : []),
  {
    id: "scheda", name: "Scheda tecnica",
    note: "Un modello denso usa tutti i parametri a ogni token, un MoE solo una parte: meno GB legge per token, più è veloce. La memoria arriva in teoria a 256 GB/s.",
    cols: [
      { head: "Uscita", value: (m) => monthNum(dates(m)?.out), text: monthText },
      { head: "Dati fino a", value: (m) => monthNum(dates(m)?.cutoff), text: monthText, empty: (m) => (dates(m) ? "non dichiarato" : "–") },
      { head: "Parametri, mld", value: specs((i) => i.totalParams / 1e9), digits: 0,
        title: (m) => { const l = infos.get(m)?.lookupParams; return l ? `più ${fmtB(l)} miliardi di tabella n-gram, solo consultata` : undefined; } },
      { head: "Attivi, mld", value: specs((i) => i.activeParams / 1e9), best: "min" },
      { head: "Esperti", value: specs((i) => (i.moe ? `${i.expertsUsed} di ${i.experts}` : undefined)) },
      { head: "Bit per peso", value: specs(bpw) },
      { head: "File, GB", value: specs((i) => i.fileBytes / 1e9), digits: 0 },
      { head: "GB per token", value: specs(gbPerToken), best: "min" },
      { head: "Banda usata, GB/s", digits: 0, best: "max", value: (m) => { const i = infos.get(m), t = ts(m, "tg", 0); return i && t ? t * gbPerToken(i) : undefined; } },
      { head: "llama.cpp", value: (m) => speed.get(`${m}\tvulkan`)?.build },
      { head: "Con ROCm, t/s", value: (m) => ts(m, "tg", 0, "rocm"), title: (m) => (ts(m, "tg", 0, "rocm") ? "Vulkan è stato più veloce: tutte le altre prove usano Vulkan" : undefined) },
    ],
  },
];

// ---------- titolo: la risposta, ricavata dai dati ----------
function headline(): { title: string; text: string } {
  const fast = top((m) => ts(m, "tg", 0)), good = top(agentScore);
  if (!fast) return { title: "Nessun risultato ancora", text: "I primi numeri compaiono alla fine del primo test." };
  const scored = MODELS_SHOWN.filter((m) => agentScore(m) !== undefined).length;
  const partial = scored < MODELS_SHOWN.length ? ` Strumenti misurati finora su ${scored} modelli di ${MODELS_SHOWN.length}.` : "";
  const speedText = (m: string): string => `${it(ts(m, "tg", 0) ?? 0, 0)} token al secondo`;
  if (!good) return { title: `${label(fast)} è il più veloce`, text: `Scrive ${speedText(fast)}.${partial}` };
  const score = `${it(agentScore(good)!, 0)}% di chiamate corrette`;
  return good === fast
    ? { title: `${label(good)} è il più veloce e il più preciso con gli strumenti`, text: `${speedText(good)} e ${score}.${partial}` }
    : { title: `${label(good)} è il più preciso con gli strumenti, ${label(fast)} il più veloce`,
        text: `${label(good)}: ${score}, ${speedText(good)}. ${label(fast)}: ${speedText(fast)}.${partial}` };
}

// ---------- pagina ----------
/** Voci di un filtro per anno: solo gli anni presenti nella tabella, dal più recente. */
const yearOptions = (values: (string | undefined)[], prefix: string): string =>
  [...new Set(values.flatMap((v) => (v ? [v.slice(0, 4)] : [])))].sort().reverse()
    .map((y) => `<option value="${y}">${prefix} ${y}</option>`).join("");

const d = new Date();
const clock = d.toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" });
const day = d.toLocaleDateString("it-IT", { day: "numeric", month: "long" });
const measured = headline();
// Con i voti in chat il titolo dice quello che serve per scegliere.
const title = chatQuality?.titolo ?? measured.title, text = chatQuality?.testo ?? measured.text;

/** Indirizzo di un file statico con l'impronta del contenuto: se il file cambia, il browser non usa la copia vecchia. */
function asset(name: string): string {
  try { return `${name}?v=${createHash("sha256").update(readFileSync(join(dirname(OUT), name))).digest("hex").slice(0, 8)}`; }
  catch { return name; }
}

const page = `<!DOCTYPE html>
<html lang="it">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Modelli su MS-S1</title>
<link rel="stylesheet" href="${asset("observe.css")}">
<script defer src="${asset("observe.js")}"></script>
</head>
<body>
<header>
<p>Modelli locali su MS-S1, Ryzen AI Max+ 395 con 128 GB</p>
<h1>${esc(title)}</h1>
<p>${esc(text)}</p>
</header>
<main>
<div data-toolbar>
<nav aria-label="Viste">${VIEWS.map((v) => `<a href="#${v.id}">${v.name}</a>`).join("")}</nav>
<form hidden>
<label>Ordina per <select name="uso">${useOptions()}</select></label>
<input type="search" name="q" placeholder="Cerca modello" aria-label="Cerca modello" autocomplete="off">
<select name="tipo" aria-label="Tipo di modello"><option value="">MoE e densi</option><option value="moe">Solo MoE</option><option value="denso">Solo densi</option></select>
<select name="uscita" aria-label="Anno di uscita"><option value="">Qualsiasi uscita</option>${yearOptions(MODELS_SHOWN.map((m) => dates(m)?.out), "Usciti nel")}</select>
<select name="cutoff" aria-label="Anno a cui arrivano i dati"><option value="">Qualsiasi cutoff</option>${yearOptions(MODELS_SHOWN.map((m) => dates(m)?.cutoff), "Dati fino al")}<option value="no">Cutoff non dichiarato</option></select>
</form>
</div>
${VIEWS.map((v) => `<section id="${v.id}">
<h2>${v.name}</h2>
<p>${esc(v.note)}</p>${v.cols.some((c) => c.live) ? `\n<p data-use>${esc(useNote(USES[0]))}</p>` : ""}
${v.cols.length ? table(v.id, v.cols) : ""}${v.extra ? `\n${v.extra}` : ""}
</section>`).join("\n")}
</main>
<footer>
<p${now.jobs.length ? " data-running" : ""}>${now.jobs.length ? `In corso: ${esc(now.jobs.join("; "))}` : "Nessun test in corso"}</p>
<p>Aggiornato alle ${clock} del ${day}</p>
</footer>
</body>
</html>`;

mkdirSync(dirname(OUT), { recursive: true });
const tmp = `${OUT}.tmp`;
writeFileSync(tmp, page);
renameSync(tmp, OUT); // scrittura atomica: Caddy non serve mai una pagina a metà
