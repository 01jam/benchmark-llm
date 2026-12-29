"use strict";
(() => {
  const { names: hidden, questions } = JSON.parse(document.getElementById("data").textContent);
  const names = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(hidden), (c) => c.charCodeAt(0))));
  const REF = 0; // la risposta di riferimento è sempre il primo modello
  const KEY = "voto-chat-1";
  // I voti sono legati al testo della risposta: aggiungendo un modello, quelli già dati restano.
  let state = { votes: {}, shown: false, at: 0 };
  try { state = { ...state, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") }; } catch { /* stato illeggibile: si riparte */ }
  let warned = false;
  const save = () => {
    try { localStorage.setItem(KEY, JSON.stringify(state)); }
    catch { if (!warned) { warned = true; alert("Il browser non salva i voti: scaricali dalla classifica prima di chiudere."); } }
  };

  const nav = document.querySelector("nav"), main = document.querySelector("main");
  const score = (a) => state.votes[a.id]?.s;
  const done = (q) => q.answers.every(score);
  const doneCount = () => questions.filter(done).length;
  /** Elemento con attributi, proprietà `on…` e figli; `html` solo per testo già ripulito dal generatore. */
  const el = (tag, props = {}, ...children) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (k === "html") e.innerHTML = v; else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
      else if (v === true) e.setAttribute(k, ""); else if (v !== false && v !== undefined) e.setAttribute(k, v);
    }
    e.append(...children);
    return e;
  };

  const drawNav = () => {
    nav.replaceChildren(
      ...questions.map((q, i) => el("button", { type: "button", "data-done": done(q), "aria-current": state.at === i && "true",
        "aria-label": `Domanda ${q.n}${done(q) ? ", votata" : ""}`, onclick: () => go(i) }, String(q.n))),
      el("button", { type: "button", "aria-current": state.at === questions.length && "true", onclick: () => go(questions.length) }, "Classifica"));
  };
  const go = (i) => {
    state.at = Math.max(0, Math.min(questions.length, i));
    save(); draw();
    nav.querySelector("[aria-current]")?.scrollIntoView({ block: "nearest", inline: "center" });
  };

  // ---------- una domanda ----------
  const answer = (q, a, i) => {
    const vote = (patch) => {
      state.votes[a.id] = { ...state.votes[a.id], ...patch };
      save(); drawNav();
      main.querySelector("[data-next]")?.toggleAttribute("data-main", done(q));
    };
    const letter = String.fromCharCode(65 + i);
    return el("article", {},
      el("form", { onsubmit: (e) => e.preventDefault() },
        el("h2", {}, letter, ...(state.shown ? [el("small", {}, names[a.m])] : [])),
        el("fieldset", { "aria-label": `Voto alla risposta ${letter}, da 1 a 5` }, ...[1, 2, 3, 4, 5].map((n) => {
          const input = el("input", { type: "radio", name: "s", value: n, "aria-label": n, onchange: () => vote({ s: n }) });
          input.checked = score(a) === n;
          return el("label", {}, input, String(n));
        })),
        (() => {
          const box = el("input", { type: "checkbox", onchange: (e) => vote({ e: e.target.checked }) });
          box.checked = !!state.votes[a.id]?.e;
          return el("label", {}, box, "Contiene un errore");
        })()),
      ...a.html.flatMap((html, t) => [...(t ? [el("h3", {}, "Risposta al secondo messaggio")] : []), el("section", { html })]));
  };
  const drawQuestion = (q) => {
    main.replaceChildren(
      el("header", {},
        el("small", {}, `${q.group}, domanda ${q.n} di ${questions.length}`),
        el("div", {},
          el("button", { type: "button", disabled: state.at === 0, onclick: () => go(state.at - 1) }, "Indietro"),
          el("button", { type: "button", "data-next": true, "data-main": done(q), onclick: () => go(state.at + 1) }, state.at === questions.length - 1 ? "Classifica" : "Avanti")),
        ...q.turns.map((html, t) => el("section", { html: t ? html.replace("<p>", "<p>Poi: ") : html, style: "grid-column: 1" })),
        el("details", {}, el("summary", {}, "Cosa guardare"), el("p", { html: q.note }))),
      el("div", { tabindex: "0", "aria-label": "Risposte" }, ...q.answers.map((a, i) => answer(q, a, i))));
  };

  // ---------- classifica ----------
  const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : undefined);
  const it = (n, d = 1) => (n === undefined ? "–" : n.toLocaleString("it-IT", { minimumFractionDigits: d, maximumFractionDigits: d }));
  const groups = [...new Set(questions.map((q) => q.group))];
  const ranking = () => names.map((name, m) => {
    // Contano solo le domande votate per intero: altrimenti i modelli si misurerebbero su domande diverse.
    const rows = questions.filter(done).map((q) => ({ q, a: q.answers.find((x) => x.m === m), ref: q.answers.find((x) => x.m === REF) }));
    const times = questions.map((q) => q.answers.find((x) => x.m === m).s).filter((s) => s !== undefined);
    return {
      name, m, n: rows.length, mean: mean(rows.map((r) => score(r.a))),
      even: rows.filter((r) => score(r.a) >= score(r.ref)).length,
      best: rows.filter((r) => score(r.a) === Math.max(...r.q.answers.map(score))).length,
      errors: rows.filter((r) => state.votes[r.a.id].e).length, seconds: mean(times),
      groups: groups.map((g) => mean(rows.filter((r) => r.q.group === g).map((r) => score(r.a)))),
    };
  }).sort((a, b) => (b.mean ?? 0) - (a.mean ?? 0) || b.even - a.even);

  const files = () => [
    el("button", { type: "button", onclick: () => {
      const a = el("a", { href: URL.createObjectURL(new Blob([JSON.stringify(state.votes, null, 1)], { type: "application/json" })), download: "voti-chat.json" });
      a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    } }, "Scarica i voti"),
    el("label", {}, "Carica voti salvati", el("input", { type: "file", accept: "application/json", onchange: async (e) => {
      try {
        const loaded = JSON.parse(await e.target.files[0].text());
        const valid = Object.entries(loaded).filter(([, v]) => v && (v.s === undefined || [1, 2, 3, 4, 5].includes(v.s)));
        state.votes = { ...state.votes, ...Object.fromEntries(valid) }; save(); draw();
      } catch { alert("Il file non contiene voti leggibili."); }
    } })),
  ];
  const drawRanking = () => {
    const n = doneCount(), all = n === questions.length;
    if (!state.shown) {
      main.replaceChildren(el("section", {},
        el("h1", {}, all ? "Hai votato tutto" : `${n} domande votate su ${questions.length}`),
        el("p", {}, all ? "Ora puoi vedere chi ha scritto cosa." : "La classifica svela chi ha scritto le risposte. Se la apri adesso, le domande che restano non saranno più alla cieca."),
        el("div", {}, el("button", { type: "button", "data-main": all, disabled: n === 0, onclick: () => { state.shown = true; save(); draw(); } }, all ? "Mostra la classifica" : "Mostrala lo stesso"),
          ...(all ? [] : [el("button", { type: "button", "data-main": true, onclick: () => go(questions.findIndex((q) => !done(q))) }, "Continua a votare")]), ...files())));
      return;
    }
    const rows = ranking(), local = rows.find((r) => r.m !== REF && r.n);
    main.replaceChildren(el("section", {},
      el("h1", {}, local ? `${local.name} è alla pari o meglio di ${names[REF]} in ${local.even} domande su ${local.n}` : "Ancora nessun voto"),
      el("p", {}, `Media dei tuoi voti, da 1 a 5, su ${n} domande.${n < questions.length ? " Quelle votate solo in parte non contano." : ""} Con così poche domande, una differenza di pochi decimi non è significativa.`),
      el("figure", {}, el("table", {},
        el("thead", {}, el("tr", {}, ...["Modello", "Voto medio", `Pari o meglio di ${names[REF]}`, "Migliore", "Con errori", ...groups, "Secondi"].map((h) => el("th", { scope: "col" }, h)))),
        el("tbody", {}, ...rows.map((r) => el("tr", {}, el("th", { scope: "row" }, r.name), el("td", {}, el("strong", {}, it(r.mean, 2))),
          ...[r.m === REF ? "–" : `${r.even} su ${r.n}`, r.best, r.errors, ...r.groups.map((g) => it(g)), r.seconds === undefined ? "–" : it(r.seconds, 0)].map((v) => el("td", {}, String(v)))))))),
      el("div", {}, ...files())));
  };

  const draw = () => { drawNav(); if (state.at >= questions.length) drawRanking(); else drawQuestion(questions[state.at]); };
  addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest("input, main > div")) return;
    if (e.key === "ArrowRight") go(state.at + 1);
    if (e.key === "ArrowLeft") go(state.at - 1);
  });
  state.at = Math.max(0, Math.min(questions.length, state.at | 0));
  draw();
})();
