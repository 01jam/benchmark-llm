// Legge domande e risposte di riferimento dai due file Markdown.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

export type Question = { n: number; group: string; turns: string[]; note: string };
export type Answer = { n: number; hash: string; answers: string[]; seconds?: number; tokens?: number };
export type ModelAnswers = { model: string; items: Answer[] };

/** Impronta della domanda: se il testo cambia, le risposte vecchie non valgono più. */
export const questionHash = (q: Question): string => createHash("sha256").update(q.turns.join("\n➜\n")).digest("hex").slice(0, 12);

export function readQuestions(path: string): Question[] {
  const out: Question[] = [];
  for (const section of readFileSync(path, "utf8").split(/^## /m).slice(1)) {
    const group = section.slice(0, section.indexOf("\n")).trim();
    for (const m of section.matchAll(/^\*\*(\d+)\.\*\* ([\s\S]*?)\n\*Da guardare: ([\s\S]*?)\*$/gm)) {
      const turns = m[2].split(/^➜ /m).map((t) => t.trim());
      out.push({ n: Number(m[1]), group, turns, note: m[3].replace(/\n/g, " ").trim() });
    }
  }
  return out;
}

export function readReference(path: string, questions: Question[], model: string): ModelAnswers {
  const parts = readFileSync(path, "utf8").split(/^#{2,3} (\d+(?: seguito)?)$/m);
  const text = new Map<string, string>();
  for (let i = 1; i < parts.length; i += 2) text.set(parts[i], parts[i + 1].trim());
  return { model, items: questions.map((q) => {
    const answers = q.turns.map((_, i) => text.get(i ? `${q.n} seguito` : `${q.n}`) ?? "");
    if (answers.some((a) => !a)) throw new Error(`manca la risposta di riferimento alla domanda ${q.n}`);
    return { n: q.n, hash: questionHash(q), answers };
  }) };
}
