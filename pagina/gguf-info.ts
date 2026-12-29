/**
 * Lettura minima dell'header GGUF (v2/v3): metadati e forma dei tensori, senza caricare i pesi.
 * Serve a observe-gen per sapere se un modello è denso o MoE e quanti parametri usa per token.
 */
import { closeSync, openSync, readSync, statSync } from "node:fs";
import { dirname, join } from "node:path";

type Meta = Map<string, unknown>;
type Tensor = { name: string; params: number };

/** Lettore sequenziale con buffer che legge dal file solo quando serve. */
function reader(path: string) {
  const fd = openSync(path, "r");
  let buf = Buffer.alloc(0), bufStart = 0, pos = 0;
  const need = (n: number): void => {
    if (pos + n <= bufStart + buf.length) return;
    const size = Math.max(n, 4 << 20);
    buf = Buffer.alloc(size);
    const got = readSync(fd, buf, 0, size, pos);
    if (got < n) throw new Error(`${path}: header GGUF troncato`);
    bufStart = pos;
  };
  const at = (): number => pos - bufStart;
  const u32 = (): number => { need(4); const v = buf.readUInt32LE(at()); pos += 4; return v; };
  const u64 = (): number => { need(8); const v = Number(buf.readBigUInt64LE(at())); pos += 8; return v; };
  const str = (): string => { const n = u64(); need(n); const s = buf.toString("utf8", at(), at() + n); pos += n; return s; };
  const skip = (n: number): void => { pos += n; };
  const SIZE: Record<number, number> = { 0: 1, 1: 1, 2: 2, 3: 2, 4: 4, 5: 4, 6: 4, 7: 1, 10: 8, 11: 8, 12: 8 };
  const value = (type: number): unknown => {
    switch (type) {
      case 0: need(1); { const v = buf.readUInt8(at()); pos += 1; return v; }
      case 1: need(1); { const v = buf.readInt8(at()); pos += 1; return v; }
      case 2: need(2); { const v = buf.readUInt16LE(at()); pos += 2; return v; }
      case 3: need(2); { const v = buf.readInt16LE(at()); pos += 2; return v; }
      case 4: return u32();
      case 11: need(8); { const v = Number(buf.readBigInt64LE(at())); pos += 8; return v; }
      case 12: need(8); { const v = buf.readDoubleLE(at()); pos += 8; return v; }
      case 5: need(4); { const v = buf.readInt32LE(at()); pos += 4; return v; }
      case 6: need(4); { const v = buf.readFloatLE(at()); pos += 4; return v; }
      case 7: need(1); { const v = buf.readUInt8(at()) !== 0; pos += 1; return v; }
      case 8: return str();
      case 10: return u64();
      case 9: { // array: tipo + numero di elementi; quelli lunghi (vocabolario) si saltano
        const t = u32(), n = u64();
        if (t === 8) { for (let i = 0; i < n; i++) str(); return `[${n} stringhe]`; }
        skip(n * (SIZE[t] ?? 0)); return `[${n}]`;
      }
      default: skip(SIZE[type] ?? 0); return undefined;
    }
  };
  return { u32, u64, str, value, close: () => closeSync(fd) };
}

function readHeader(path: string): { meta: Meta; tensors: Tensor[] } {
  const r = reader(path);
  try {
    if (r.u32() !== 0x46554747) throw new Error(`${path}: non è un file GGUF`);
    r.u32(); // versione
    const nTensors = r.u64(), nKv = r.u64();
    const meta: Meta = new Map();
    for (let i = 0; i < nKv; i++) { const k = r.str(); meta.set(k, r.value(r.u32())); }
    const tensors: Tensor[] = [];
    for (let i = 0; i < nTensors; i++) {
      const name = r.str(), nd = r.u32();
      let params = 1;
      for (let d = 0; d < nd; d++) params *= r.u64();
      r.u32(); r.u64(); // tipo e offset
      tensors.push({ name, params });
    }
    return { meta, tensors };
  } finally { r.close(); }
}

export type ModelInfo = {
  arch: string;
  moe: boolean;
  totalParams: number;
  /** Parametri salvati nel file, compresi i blocchi non usati: base per i bit per peso. */
  storedParams: number;
  activeParams: number;
  /** Tabella n-gram per strato (Qwen4, Qwen3.8-Flash-Next): si consulta, non si moltiplica. Esclusa da total e active. */
  lookupParams: number;
  experts?: number;
  expertsUsed?: number;
  fileBytes: number;
  /** Contesto massimo dichiarato dal modello, in token. */
  contextLength?: number;
};

/** Informazioni su un modello GGUF; per i file divisi in parti passa la prima. */
export function modelInfo(firstPart: string): ModelInfo {
  const first = readHeader(firstPart);
  const arch = String(first.meta.get("general.architecture") ?? "?");
  const splits = Number(first.meta.get("split.count") ?? 1);
  const parts = splits > 1
    ? Array.from({ length: splits }, (_, i) =>
        join(dirname(firstPart), firstPart.split("/").pop()!.replace(/-00001-of-/, `-${String(i + 1).padStart(5, "0")}-of-`)))
    : [firstPart];
  // I blocchi di previsione multi-token (MTP, es. GLM-4.5 "nextn") stanno in coda al modello
  // e llama.cpp non li usa in generazione: non contano nei parametri del modello in uso.
  const blocks = Number(first.meta.get(`${arch}.block_count`) ?? 0);
  const nextn = Number(first.meta.get(`${arch}.nextn_predict_layers`) ?? 0);
  const inUse = (t: Tensor): boolean => {
    const m = /^blk\.(\d+)\./.exec(t.name);
    return !(nextn > 0 && m && Number(m[1]) >= blocks - nextn);
  };
  const allTensors = parts.flatMap((p, i) => (i === 0 ? first.tensors : readHeader(p).tensors));
  const stored = allTensors.reduce((s, t) => s + t.params, 0);
  // Della tabella n-gram ogni token legge solo poche righe: non è lavoro né banda.
  const isLookup = (t: Tensor): boolean => t.name === "per_layer_token_embd.weight";
  const lookup = allTensors.filter(isLookup).reduce((s, t) => s + t.params, 0);
  const tensors = allTensors.filter((t) => inUse(t) && !isLookup(t));
  const fileBytes = parts.reduce((s, p) => s + statSync(p).size, 0);

  const contextLength = Number(first.meta.get(`${arch}.context_length`) ?? 0) || undefined;
  const experts = Number(first.meta.get(`${arch}.expert_count`) ?? 0);
  const used = Number(first.meta.get(`${arch}.expert_used_count`) ?? 0);
  const total = tensors.reduce((s, t) => s + t.params, 0);
  // Tensori degli esperti instradati ("*_exps"): per ogni token se ne usa solo used/experts.
  // Gli esperti condivisi ("*_shexp") e il resto del modello sono sempre attivi.
  const expertParams = tensors.filter((t) => /_exps\./.test(t.name)).reduce((s, t) => s + t.params, 0);
  const moe = experts > 1 && used > 0 && expertParams > 0;
  const active = moe ? total - expertParams * (1 - used / experts) : total;
  return {
    arch, moe, totalParams: total, storedParams: stored, activeParams: active, lookupParams: lookup, fileBytes, contextLength,
    ...(moe ? { experts, expertsUsed: used } : {}),
  };
}
