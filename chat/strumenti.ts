// Strumenti oltre al web: calcolo esatto e codice eseguito in un ambiente isolato.
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { call as web, TOOLS as WEB } from "./web.ts";

export const TOOLS = [...WEB,
  { type: "function", function: { name: "calcola", description: "Calcola espressioni aritmetiche. Usalo per ogni conto, anche semplice, e per ricontrollare i totali. Ammette + - * / ^ ( ) e arrotonda(x, decimali), min, max.",
    parameters: { type: "object", properties: { espressioni: { type: "array", items: { type: "string" }, description: "Una o più espressioni, per esempio [\"(50-30)*20/30\", \"60+3*50\"]" } }, required: ["espressioni"] } } },
  { type: "function", function: { name: "esegui_codice", description: "Esegue file JavaScript o TypeScript con Node 24 in un ambiente isolato, senza rete né librerie esterne. Usalo per provare il codice prima di darlo: passa tutti i file con i nomi e le importazioni che darai all'utente. Con test=true lancia `node --test`.",
    parameters: { type: "object", properties: {
      file: { type: "array", items: { type: "object", properties: { nome: { type: "string" }, contenuto: { type: "string" } }, required: ["nome", "contenuto"] } },
      avvia: { type: "string", description: "Nome del file da eseguire" }, test: { type: "boolean" },
    }, required: ["file", "avvia"] } } },
];

/** Aritmetica scritta a mano: niente eval su testo del modello. */
export function calculate(source: string): number {
  const tokens = source.replace(/[×·]/g, "*").replace(/[÷:]/g, "/").replace(/[−–]/g, "-").match(/\d+(?:\.\d+)?|[a-z]+|[-+*/^(),]|\S/gi) ?? [];
  let i = 0;
  const eat = (t: string): boolean => tokens[i] === t && ++i > 0;
  const need = (t: string): void => { if (!eat(t)) throw new Error(`manca "${t}" in ${source}`); };
  const FN: Record<string, (...a: number[]) => number> = { arrotonda: (x, d = 0) => Number(`${Math.round(Number(`${x}e${d}`))}e-${d}`), min: Math.min, max: Math.max };
  const atom = (): number => {
    if (eat("-")) return -power();
    if (eat("(")) { const v = sum(); need(")"); return v; }
    const t = tokens[i++];
    if (t && FN[t]) { need("("); const a = [sum()]; while (eat(",")) a.push(sum()); need(")"); return FN[t](...a); }
    if (!t || !/^\d/.test(t)) throw new Error(`non capisco "${t ?? "fine"}" in ${source}`);
    return Number(t);
  };
  const power = (): number => { const b = atom(); return eat("^") ? b ** power() : b; };
  const product = (): number => { let v = power(); for (;;) { if (eat("*")) v *= power(); else if (eat("/")) v /= power(); else return v; } };
  const sum = (): number => { let v = product(); for (;;) { if (eat("+")) v += product(); else if (eat("-")) v -= product(); else return v; } };
  const v = sum();
  if (i < tokens.length) throw new Error(`non capisco "${tokens[i]}" in ${source}`);
  if (!Number.isFinite(v)) throw new Error(`risultato non valido per ${source}`);
  return Number(v.toPrecision(12));
}

/** Tiene solo il nome del file se il modello scrive un comando intero. */
const fileName = (s: string): string => String(s).trim().split(/\s+/).at(-1)!.replace(/^\.\//, "");

async function run(files: { nome: string; contenuto: string }[], start: string, test: boolean): Promise<string> {
  if (files.length > 10) throw new Error("troppi file");
  const dir = mkdtempSync(join(tmpdir(), "codice-"));
  try {
    for (const f of files) {
      if (f.nome !== basename(f.nome) || !/^[\w][\w.-]*\.(m?[jt]s|json)$/.test(f.nome)) throw new Error(`nome di file non ammesso: ${f.nome} (niente cartelle)`);
      writeFileSync(join(dir, f.nome), f.contenuto);
    }
    if (!files.some((f) => f.nome === start)) throw new Error(`"avvia" deve essere uno dei file passati`);
    if (!files.some((f) => f.nome === "package.json")) writeFileSync(join(dir, "package.json"), '{"type":"module"}');
    // Niente rete, niente home, file in sola lettura; memoria e processi limitati.
    const child = spawn("systemd-run", ["--user", "--scope", "-q", "-p", "MemoryMax=1G", "-p", "MemorySwapMax=0", "-p", "TasksMax=64", "-p", "RuntimeMaxSec=20",
      "bwrap", "--ro-bind", "/usr", "/usr", "--symlink", "usr/lib", "/lib", "--symlink", "usr/lib64", "/lib64", "--symlink", "usr/bin", "/bin", "--proc", "/proc", "--dev", "/dev",
      "--tmpfs", "/tmp", "--ro-bind", dir, "/lavoro", "--chdir", "/lavoro", "--unshare-all", "--new-session", "--die-with-parent", "--clearenv", "--setenv", "NO_COLOR", "1",
      "/usr/bin/node", ...(test ? ["--test"] : []), start], { stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    const add = (b: Buffer): void => { if (out.length < 100_000) out += b; };
    child.stdout.on("data", add); child.stderr.on("data", add);
    const code = await new Promise<number | null>((ok, no) => { child.on("error", no); child.on("close", ok); });
    const text = out.length > 6000 ? `${out.slice(0, 3000)}\n[…]\n${out.slice(-3000)}` : out;
    return `${code === 0 ? "Riuscito" : code === null ? "Interrotto: oltre 20 secondi o troppa memoria" : `Fallito (codice ${code})`}\n${text}`.trim();
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

export async function call(searx: string, name: string, args: string): Promise<{ text: string; ok: boolean }> {
  try {
    if (name === "calcola") {
      const list = JSON.parse(args).espressioni;
      return { text: (Array.isArray(list) ? list : [list]).map((e: string) => { try { return `${e} = ${calculate(String(e))}`; } catch (x) { return `Errore: ${(x as Error).message}`; } }).join("\n"), ok: true };
    }
    if (name === "esegui_codice") { const a = JSON.parse(args); const text = await run(a.file, fileName(a.avvia), a.test === true || /--test\b/.test(a.avvia)); const ok = text.startsWith("Riuscito"); return { text: ok ? `${text}\n\nNella risposta riporta questi stessi file, senza cambiarli.` : text, ok }; }
  } catch (e) { return { text: `Errore: ${(e as Error).message}`, ok: false }; }
  return web(searx, name, args);
}
