// Un giro di prova: domande a un modello con prompt e strumenti, più volte ciascuna. Riprende da dove era rimasto.
// Uso: node giro.ts --modello qwen4-35b --prompt FILE --out FILE.json [--domande FILE] [--solo 3,6] [--ripeti 2] [--strumenti web|tutti] [--temperatura N]
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { readQuestions, type Question } from "./questions.ts";
import { call, TOOLS } from "./strumenti.ts";

const { values: opt } = parseArgs({ options: {
  modello: { type: "string" }, prompt: { type: "string" }, out: { type: "string" }, domande: { type: "string", default: join(import.meta.dirname, "chat-domande.md") },
  solo: { type: "string" }, ripeti: { type: "string", default: "2" }, strumenti: { type: "string", default: "tutti" }, temperatura: { type: "string" }, passi: { type: "string", default: "12" },
  revisore: { type: "string" }, // file con le istruzioni del revisore: rilegge ogni risposta prima che esca
  url: { type: "string", default: "http://127.0.0.1:8080" }, searx: { type: "string", default: "http://127.0.0.1:8888" },
} });
if (!opt.modello || !opt.prompt || !opt.out) { console.error("servono --modello, --prompt e --out"); process.exit(2); }
const only = opt.solo?.split(",").map(Number), STEPS = Number(opt.passi);
const tools = opt.strumenti === "web" ? TOOLS.filter((t) => ["web_search", "open_page"].includes(t.function.name)) : TOOLS;
const load = (path: string): string => readFileSync(path, "utf8").replace("{oggi}", new Date().toLocaleDateString("it-IT", { dateStyle: "full" })).trim();
const system = load(opt.prompt), reviewer = opt.revisore && load(opt.revisore);
const sampling = { ...(opt.modello.startsWith("gpt-oss") ? { temperature: 1, top_p: 1, top_k: 0, min_p: 0 } : opt.modello.startsWith("nemochonk") ? { temperature: 1, top_p: 1, top_k: 0, min_p: 0.005, reasoning_effort: "high" } : { temperature: 1, top_p: 0.95, top_k: 20, min_p: 0 }), ...(opt.temperatura && { temperature: Number(opt.temperatura) }) };

// Segni che rompono il codice o non dicono nulla a chi legge: trattini e spazi speciali nei blocchi, rimandi interni alle fonti.
const tidy = (s: string): string => s.replace(/【[^】]*】/g, "").replace(/```[\s\S]*?```/g, (b) => b.replace(/[\u2010\u2011]/g, "-").replace(/[\u00a0\u202f]/g, " "));

type Item = { n: number; rep: number; answers: string[]; seconds: number; tokens: number; tools: { name: string; args: string; ok: boolean }[]; drafts: { answer: string; review: string }[] };
const items: Item[] = existsSync(opt.out) ? JSON.parse(readFileSync(opt.out, "utf8")) : [];
// Solo contati: non pesano sul voto.
const FOREIGN = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Cyrillic}\p{Script=Arabic}\p{Script=Thai}]/u;

async function chat(body: { seed: number; [k: string]: unknown }, retry = true): Promise<any> {
  const res = await fetch(`${opt.url}/v1/chat/completions`, { method: "POST", headers: { "content-type": "application/json", ...(process.env.LLM_KEY && { authorization: `Bearer ${process.env.LLM_KEY}` }) },
    signal: AbortSignal.timeout(20 * 60_000), body: JSON.stringify({ model: opt.modello, max_tokens: 24000, ...sampling, ...body }) });
  if (res.status === 500 && retry) return chat({ ...body, seed: body.seed + 500 }, false); // uscita malformata: si riprova con un altro seme
  if (!res.ok) throw new Error(`HTTP ${res.status} ${(await res.text()).slice(0, 300)}`);
  return res.json();
}

type Run = { used: Item["tools"]; tokens: number; seed: number };

/** Porta avanti la conversazione, strumenti compresi, fino a una risposta scritta. */
async function answer(messages: any[], run: Run, steps: number): Promise<string> {
  for (let step = 0, nudged = false, codeAsked = false, misplaced = 0; ; step++) {
    if (step === steps) messages.push({ role: "user", content: "Hai finito i passaggi disponibili. Rispondi adesso con quello che hai." });
    const body = await chat({ messages, seed: run.seed++, tools, tool_choice: step < steps ? "auto" : "none" }), m = body.choices[0].message;
    run.tokens += body.usage?.completion_tokens ?? 0;
    const content = String(m.content ?? "").trim();
    messages.push({ role: "assistant", content, ...(m.reasoning_content && { reasoning_content: m.reasoning_content }), ...(m.tool_calls && { tool_calls: m.tool_calls }) });
    if (m.tool_calls?.length) {
      for (const t of m.tool_calls) {
        const r = await call(opt.searx!, t.function.name, t.function.arguments);
        run.used.push({ name: t.function.name, args: t.function.arguments, ok: r.ok });
        messages.push({ role: "tool", tool_call_id: t.id, content: r.text });
      }
      continue;
    }
    // Chiamata scritta come testo, di solito a passaggi finiti: si toglie e si chiede la risposta.
    if (/<tool_call>/.test(content)) {
      if (++misplaced > 2) throw new Error("ha scritto una chiamata al posto della risposta");
      messages.pop();
      messages.push({ role: "user", auto: true, content: step < steps ? "La chiamata allo strumento era scritta come testo e non è partita. Rifalla nel modo previsto, oppure rispondi." : "Gli strumenti non sono più disponibili. Scrivi adesso la risposta completa con quello che hai già trovato, senza chiamate." });
      continue;
    }
    if (!content && !nudged) { nudged = true; messages.push({ role: "user", content: "La risposta è vuota: scrivila adesso." }); continue; }
    // Codice mai eseguito in questa risposta: si chiede di provarlo, una volta sola.
    const ran = messages.slice(messages.findLastIndex((x) => x.role === "user" && !x.auto)).some((x) => x.tool_calls?.some((t: any) => t.function.name === "esegui_codice"));
    if (opt.revisore && !ran && !codeAsked && step < steps && /```(ts|typescript|js|javascript)\b/.test(content)) {
      codeAsked = true;
      messages.push({ role: "user", auto: true, content: "Non hai ancora provato questo codice. Eseguilo con `esegui_codice`, correggi quello che non funziona e riscrivi la risposta completa con gli stessi file e il comando per avviarli." });
      continue;
    }
    if (body.choices[0].finish_reason === "length") console.log("!!! risposta tagliata");
    return tidy(content);
  }
}

async function ask(q: Question, rep: number): Promise<void> {
  const messages: any[] = [{ role: "system", content: system }], answers: string[] = [], drafts: Item["drafts"] = [];
  const run: Run = { used: [], tokens: 0, seed: rep * 1000 }, t0 = performance.now();
  for (const [i, turn] of q.turns.entries()) {
    messages.push({ role: "user", content: turn });
    let final = await answer(messages, run, STEPS);
    if (reviewer) {
      // Il revisore parte da zero: vede la conversazione e la risposta, non i ragionamenti di chi l'ha scritta.
      const talk = [...q.turns.slice(0, i).flatMap((t, k) => [`DOMANDA:\n${t}`, `RISPOSTA:\n${answers[k]}`]), `DOMANDA:\n${turn}`].join("\n\n");
      const review = await answer([{ role: "system", content: reviewer }, { role: "user", content: `${talk}\n\nRISPOSTA DA CONTROLLARE:\n${final}` }], run, 8);
      drafts.push({ answer: final, review });
      if (!/^\W*NESSUN ERRORE/i.test(review)) {
        const keep = messages.length;
        messages.push({ role: "user", content: `Un controllo della tua risposta segnala questi problemi:\n\n${review}\n\nIl controllo può sbagliare: i dati e i limiti scritti da chi chiede restano validi. Correggi i problemi fondati, togli ciò che non è confermato e lascia il resto com'è. Riscrivi la risposta completa come se fosse la prima: chi legge non sa del controllo né delle versioni precedenti.` });
        final = await answer(messages, run, 6);
        messages.splice(keep);
        messages.push({ role: "assistant", content: final });
      }
    }
    answers.push(final || "(nessuna risposta)");
  }
  const { used, tokens } = run;
  items.push({ n: q.n, rep, answers, seconds: (performance.now() - t0) / 1000, tokens, tools: used, drafts });
  items.sort((a, b) => a.n - b.n || a.rep - b.rep);
  writeFileSync(opt.out!, JSON.stringify(items, null, 1));
  const count = Object.entries(Object.groupBy(used, (u) => u.name)).map(([k, v]) => `${k} ${v!.length}`).join(", ") || "nessuno strumento";
  const fixed = drafts.filter((d) => !/^\W*NESSUN ERRORE/i.test(d.review)).length;
  console.log(`${q.n}/${rep}: ${items.find((x) => x.n === q.n && x.rep === rep)!.seconds.toFixed(0)} s, ${tokens} token, ${count}${drafts.length ? `, corrette ${fixed} su ${drafts.length}` : ""}${answers.some((a) => FOREIGN.test(a)) ? ", caratteri stranieri" : ""}`);
}
const jobs = readQuestions(opt.domande!).filter((q) => !only || only.includes(q.n)).flatMap((q) => Array.from({ length: Number(opt.ripeti) }, (_, i) => ({ q, rep: i + 1 }))).filter((j) => !items.some((x) => x.n === j.q.n && x.rep === j.rep));
const failed: string[] = [];
await Promise.all([0, 1].map(async () => {
  for (let j; (j = jobs.shift());) {
    for (let attempt = 1; ; attempt++) try { await ask(j.q, j.rep); break; } catch (e) { console.error(`!!! ${j.q.n}/${j.rep}: ${(e as Error).message}`); if (attempt === 2) { failed.push(`${j.q.n}/${j.rep}`); break; } }
  }
}));
console.log(`=== ${items.length} risposte in ${opt.out}${failed.length ? `, non riuscite: ${failed.join(" ")}` : ""}`);
