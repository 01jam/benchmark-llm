// Crea la pagina per votare alla cieca: un solo file HTML, senza richieste verso fuori.
// Uso: node build.ts --answers cartella --out voto.html [--domande …] [--riferimento …]
import { createHash } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { parseArgs } from "node:util";
import { esc, markdown } from "./markdown.ts";
import { questionHash, readQuestions, readReference, type ModelAnswers } from "./questions.ts";

const here = import.meta.dirname;
const { values: opt } = parseArgs({ options: {
  answers: { type: "string", default: join(process.env.RISULTATI ?? join(import.meta.dirname, "..", "miei-risultati"), "chat") }, out: { type: "string", default: "voto.html" },
  domande: { type: "string", default: join(here, "chat-domande.md") }, riferimento: { type: "string", default: join(here, "chat-riferimento.md") },
} });
const REFERENCE = "Opus 5.6";
const sha = (s: string): string => createHash("sha256").update(s).digest("hex");

const questions = readQuestions(opt.domande);
const models: ModelAnswers[] = [readReference(opt.riferimento, questions, REFERENCE),
  ...readdirSync(opt.answers).filter((f) => f.endsWith(".json")).sort().map((f): ModelAnswers => JSON.parse(readFileSync(join(opt.answers, f), "utf8")))];
if (models.length < 2) { console.error("nessuna risposta dei modelli: serve almeno un finalista"); process.exit(1); }

const missing: string[] = [];
const data = questions.map((q) => {
  const hash = questionHash(q);
  const answers = models.flatMap((m, i) => {
    const a = m.items.find((x) => x.n === q.n && x.hash === hash);
    if (!a) { missing.push(`${m.model}: domanda ${q.n}`); return []; }
    return [{ m: i, id: sha(`${hash}\n${a.answers.join("\n")}`).slice(0, 16), html: a.answers.map(markdown), s: a.seconds, order: sha(`${hash}${m.model}`) }];
  });
  // Ordine casuale ma fisso per ogni domanda: resta lo stesso anche rigenerando la pagina.
  answers.sort((a, b) => (a.order < b.order ? -1 : 1));
  return { n: q.n, group: q.group, turns: q.turns.map(markdown), note: esc(q.note), answers: answers.map(({ order, ...a }) => a) };
});
if (missing.length) { console.error(`!!! mancano risposte aggiornate:\n${missing.join("\n")}`); process.exit(1); }

const label = (m: string): string => m.replace(/-(UD-)?(IQ\d\w*|Q\d\w*|MXFP4)$/i, "").replace(/-(Instruct|Preview)(-\d{4})?$/, "");
// I nomi stanno in base64: non è un segreto, evita solo di leggerli per caso guardando il sorgente.
const names = Buffer.from(JSON.stringify(models.map((m) => label(m.model)))).toString("base64");
const json = JSON.stringify({ names, questions: data }).replace(/</g, "\\u003c");

mkdirSync(dirname(opt.out), { recursive: true });
writeFileSync(opt.out, `<!DOCTYPE html>
<html lang="it">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:">
<title>Voto alla cieca</title>
<link rel="icon" href="data:,">
<style>
${readFileSync(join(here, "voto.css"), "utf8")}</style>
</head>
<body>
<nav aria-label="Domande"></nav>
<main></main>
<noscript>Per votare serve JavaScript.</noscript>
<script type="application/json" id="data">${json}</script>
<script>
${readFileSync(join(here, "voto.js"), "utf8")}</script>
</body>
</html>
`);
console.log(`${opt.out}: ${questions.length} domande, ${models.length} risposte ciascuna`);
