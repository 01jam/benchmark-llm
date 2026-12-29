// Markdown → HTML, quanto basta per le risposte dei modelli. Tutto il testo passa da `esc`: l'HTML scritto
// da un modello si vede come testo e non viene mai eseguito.
export const esc = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

function inline(s: string): string {
  const code: string[] = [];
  let t = s.replace(/(`+)([\s\S]*?[^`])\1(?!`)/g, (_, __, c: string) => `\u0000${code.push(`<code>${esc(c.trim())}</code>`) - 1}\u0000`);
  t = esc(t)
    .replace(/!?\[([^\]]+)\]\((https?:[^\s)]+)[^)]*\)/g, "$1 ($2)") // niente link né immagini: nessuna richiesta verso fuori
    .replace(/\*\*(?=\S)([\s\S]*?\S)\*\*/g, "<strong>$1</strong>").replace(/__(?=\S)([\s\S]*?\S)__/g, "<strong>$1</strong>")
    .replace(/(^|[^\w*])\*(?=[^\s*])([^*]*?[^\s*])\*(?![\w*])/g, "$1<em>$2</em>").replace(/(^|[^\w_])_(?=[^\s_])([^_]*?[^\s_])_(?!\w)/g, "$1<em>$2</em>")
    .replace(/&lt;br\s*\/?&gt;/gi, "<br>");
  return t.replace(/\u0000(\d+)\u0000/g, (_, i) => code[Number(i)]);
}

const ITEM = /^(\s*)([-*+•]|\d+[.)])\s+(.*)$/;
const indent = (l: string): number => /^\s*/.exec(l)![0].replace(/\t/g, "    ").length;
const cells = (l: string): string[] => l.trim().replace(/^\||\|$/g, "").split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, "|"));

export function markdown(source: string): string {
  const lines = source.replace(/\r/g, "").split("\n");
  const out: string[] = [];
  let i = 0;
  const starts = (l: string, next = ""): boolean =>
    /^\s*(```|~~~|#{1,6}\s|>|([-*_])(\s*\2){2,}\s*$)/.test(l) || ITEM.test(l) || (l.includes("|") && /^\s*\|?\s*:?-+:?\s*(\||$)/.test(next));

  while (i < lines.length) {
    const l = lines[i];
    if (!l.trim()) { i++; continue; }
    const fence = /^\s*(```+|~~~+)/.exec(l);
    if (fence) {
      const pad = indent(l), body: string[] = [];
      for (i++; i < lines.length && !lines[i].trim().startsWith(fence[1]); i++) body.push(lines[i].slice(Math.min(pad, indent(lines[i]))));
      i++; out.push(`<pre><code>${esc(body.join("\n"))}</code></pre>`); continue;
    }
    const head = /^\s*#{1,6}\s+(.*?)\s*#*$/.exec(l);
    if (head) { out.push(`<h4>${inline(head[1])}</h4>`); i++; continue; }
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(l)) { out.push("<hr>"); i++; continue; }
    if (/^\s*>/.test(l)) {
      const body: string[] = [];
      while (i < lines.length && /^\s*>/.test(lines[i])) body.push(lines[i++].replace(/^\s*> ?/, ""));
      out.push(`<blockquote>${markdown(body.join("\n"))}</blockquote>`); continue;
    }
    if (l.includes("|") && /^\s*\|?\s*:?-+:?\s*(\||$)/.test(lines[i + 1] ?? "") && lines[i + 1].includes("-")) {
      const headRow = cells(l), rows: string[][] = [];
      for (i += 2; i < lines.length && lines[i].includes("|"); i++) rows.push(cells(lines[i]));
      out.push(`<figure><table><thead><tr>${headRow.map((c) => `<th>${inline(c)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></figure>`);
      continue;
    }
    const item = ITEM.exec(l);
    if (item) {
      // Un elenco: le righe più rientrate del segno appartengono alla voce e si leggono allo stesso modo.
      const base = indent(l), ordered = /\d/.test(item[2]), items: string[] = [];
      while (i < lines.length) {
        const m = ITEM.exec(lines[i]);
        if (!m || indent(lines[i]) !== base || /\d/.test(m[2]) !== ordered) break;
        const body = [m[3]];
        for (i++; i < lines.length; i++) {
          const blank = !lines[i].trim(), next = lines.slice(i).find((x) => x.trim());
          if (blank ? next === undefined || indent(next) <= base : indent(lines[i]) <= base && starts(lines[i])) break;
          if (!blank && indent(lines[i]) <= base && !lines[i - 1].trim()) break;
          body.push(lines[i]);
        }
        const pad = Math.min(...body.slice(1).filter((x) => x.trim()).map(indent), 99);
        const rest = body.slice(1).map((x) => x.slice(Math.min(pad, indent(x))));
        const inner = markdown([body[0], ...rest].join("\n"));
        items.push(`<li>${inner.replace(/^<p>([\s\S]*?)<\/p>/, "$1")}</li>`);
        let j = i; while (j < lines.length && !lines[j].trim()) j++;      // righe vuote tra una voce e l'altra
        const n = ITEM.exec(lines[j] ?? "");
        if (n && indent(lines[j]) === base && /\d/.test(n[2]) === ordered) i = j;
      }
      const start = ordered ? parseInt(item[2], 10) : 1;
      out.push(ordered ? `<ol${start !== 1 ? ` start="${start}"` : ""}>${items.join("")}</ol>` : `<ul>${items.join("")}</ul>`);
      continue;
    }
    const para: string[] = [];
    while (i < lines.length && lines[i].trim() && !(para.length && starts(lines[i], lines[i + 1]))) para.push(lines[i++].trim());
    out.push(`<p>${inline(para.join("\n")).replace(/\n/g, "<br>")}</p>`);
  }
  return out.join("");
}
