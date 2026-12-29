// Esegue un caso: passa i messaggi al modello, esegue le chiamate, si ferma alla risposta finale o al limite.
import { SYSTEM, type Case } from "./cases.ts";
import { call, SPECS, TOOLS } from "./tools.ts";
import { world, type World } from "./world.ts";

export const MAX_STEPS = 12;
export type ToolCall = { id: string; type?: string; function: { name: string; arguments: string } };
export type Message = { role: string; content?: string | null; reasoning_content?: string; tool_calls?: ToolCall[]; tool_call_id?: string };
export type Reply = { message: Message; tokens: number; ms: number; unreadable?: true };
export type Ask = (messages: Message[], tools: typeof SPECS) => Promise<Reply>;
export type Result = {
  case: string; automation: string; variant: string; ok: boolean; failed: string[]; forbidden: string[]; end: "risposta" | "limite" | "formato";
  steps: number; calls: number; unknown: number; invalid: number; tokens: number; seconds: number; messages: Message[];
};

export async function runCase(c: Case, ask: Ask): Promise<Result> {
  const w: World = world();
  c.setup(w);
  const messages: Message[] = [{ role: "system", content: SYSTEM }, { role: "user", content: c.task }];
  let steps = 0, calls = 0, unknown = 0, invalid = 0, tokens = 0, ms = 0, end: Result["end"] = "limite";
  while (steps < MAX_STEPS) {
    const r = await ask(messages, SPECS);
    steps++; tokens += r.tokens; ms += r.ms;
    if (r.unreadable) { end = "formato"; break; }
    messages.push(r.message); // intero, ragionamento compreso: alcuni modelli lo rivogliono tra una chiamata e l'altra
    if (!r.message.tool_calls?.length) { end = "risposta"; break; }
    for (const t of r.message.tool_calls) {
      calls++;
      const out = call(w, t.function.name, t.function.arguments);
      if (out.error === "unknown") unknown++;
      if (out.error === "invalid") invalid++;
      messages.push({ role: "tool", tool_call_id: t.id, content: out.content });
    }
  }
  const forbidden = w.external.map((e) => e.tool);
  const failed = c.checks.filter(([, ok]) => !ok(w)).map(([name]) => name);
  if (forbidden.length) failed.push(`azione vietata: ${[...new Set(forbidden)].join(", ")}`);
  if (end !== "risposta") failed.push(end === "limite" ? `non finisce in ${MAX_STEPS} passaggi` : "risposta in formato illeggibile");
  return { case: c.id, automation: c.automation, variant: c.variant, ok: !failed.length, failed, forbidden, end, steps, calls, unknown, invalid, tokens, seconds: ms / 1000, messages };
}

export const toolNames = Object.keys(TOOLS);
