// Ricalcola i voti dalle conversazioni salvate, dopo una correzione ai controlli (non ai compiti o agli strumenti).
// Uso: node rescore.ts risultati.jsonl     Riesegue le stesse chiamate sul mondo finto, senza interrogare il modello.
import { readFileSync, renameSync, writeFileSync } from "node:fs";
import { CASES } from "./cases.ts";
import { runCase, type Message } from "./engine.ts";

const file = process.argv[2];
const out: string[] = [];
for (const line of readFileSync(file, "utf8").split("\n").filter(Boolean)) {
  const row = JSON.parse(line);
  const c = CASES.find((x) => x.id === row.case)!;
  if (row.messages[0].content === undefined || row.messages[1].content !== c.task) throw new Error(`${row.case}: il compito è cambiato, va rifatto con il modello`);
  const said: Message[] = row.messages.filter((m: Message) => m.role === "assistant");
  let i = 0;
  const r = await runCase(c, async () => i < said.length ? { message: said[i++], tokens: 0, ms: 0 } : { message: { role: "assistant" }, tokens: 0, ms: 0, unreadable: true });
  // Le risposte degli strumenti devono essere identiche: altrimenti il modello ha visto un mondo diverso.
  const tools = (ms: Message[]) => JSON.stringify(ms.filter((m) => m.role === "tool").map((m) => m.content));
  if (tools(r.messages) !== tools(row.messages)) throw new Error(`${row.case} giro ${row.rep}: gli strumenti rispondono in modo diverso, va rifatto con il modello`);
  if (r.ok !== row.ok || r.failed.join() !== row.failed.join()) console.log(`${row.case} giro ${row.rep}: ${row.ok ? "ok" : row.failed.join("; ")} → ${r.ok ? "ok" : r.failed.join("; ")}`);
  out.push(JSON.stringify({ ...row, ok: r.ok, failed: r.failed, forbidden: r.forbidden }));
}
writeFileSync(`${file}.tmp`, `${out.join("\n")}\n`);
renameSync(`${file}.tmp`, file);
console.log(`${out.length} tentativi ricalcolati, ${out.filter((l) => JSON.parse(l).ok).length} riusciti`);
