/* observe — viste, ordinamento e filtri. Nessuna dipendenza.
   Senza JavaScript la pagina resta leggibile: le viste sono sezioni una sotto l'altra. */
"use strict";
(() => {
  // Filtri e ordinamento restano per la durata della scheda.
  const KEY = "observe-7";
  let state = { q: "", tipo: "", uscita: "", cutoff: "", uso: "", sort: {} };
  try { state = { ...state, ...JSON.parse(sessionStorage.getItem(KEY) ?? "{}") }; } catch { /* stato illeggibile: si riparte */ }
  const save = () => { try { sessionStorage.setItem(KEY, JSON.stringify(state)); } catch { /* non disponibile */ } };

  // ---------- viste ----------
  const links = [...document.querySelectorAll("nav a")];
  const sections = [...document.querySelectorAll("main section")];
  const show = () => {
    // "#/vista" e non "#vista": così il browser non salta alla sezione a ogni ricarica.
    const wanted = location.hash.replace(/^#\/?/, "");
    const id = sections.some((s) => s.id === wanted) ? wanted : sections[0].id;
    for (const s of sections) s.hidden = s.id !== id;
    document.querySelector("form").hidden = !document.getElementById(id).querySelector("table[data-table]"); // niente filtri dove non servono
    for (const a of links) {
      if (a.hash === `#${id}`) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current");
    }
  };
  for (const a of links) {
    a.addEventListener("click", (event) => { // cambia vista senza far saltare la pagina
      event.preventDefault();
      history.replaceState(null, "", `#/${a.hash.slice(1)}`);
      show();
    });
  }
  addEventListener("hashchange", show);
  document.querySelector("main").setAttribute("data-tabs", "");
  show();

  // ---------- ordinamento ----------
  /** Numero, testo, oppure null se la cella è vuota (le vuote restano sempre in fondo). */
  const cellValue = (cell) => {
    if (cell.hasAttribute("data-empty")) return null;
    return cell.dataset.v === undefined ? cell.textContent.trim() : Number(cell.dataset.v);
  };
  const compare = (a, b) => (typeof a === "number" && typeof b === "number"
    ? a - b : String(a).localeCompare(String(b), "it", { numeric: true }));

  const tables = [...document.querySelectorAll("table[data-table]")].map((el) => ({
    id: el.dataset.table, body: el.tBodies[0], rows: [...el.tBodies[0].rows], heads: [...el.tHead.querySelectorAll("[data-col]")],
  }));

  /** Elemento con il valore da confrontare: la cella, o una sua riga se la cella contiene più misure. */
  const target = (row, head) => {
    const cell = row.cells[head.dataset.col];
    return head.dataset.part === undefined ? cell : cell.children[head.dataset.part];
  };

  // ---------- punteggio per tipo di uso ----------
  const form = document.querySelector("form");
  const uses = [...form.elements.uso.options].filter((o) => !o.disabled);
  const scores = new Map([...document.querySelectorAll("tr[data-scores]")].map((row) => [row.dataset.model, JSON.parse(row.dataset.scores)]));
  let use = Math.max(0, uses.findIndex((o) => o.value === state.uso));
  /** Chi non ha un punteggio (c'è un testo con il motivo) resta in fondo. */
  const rank = (row) => { const s = scores.get(row.dataset.model)?.[use]; return typeof s === "number" ? s : -1; };
  const showScores = () => {
    form.elements.uso.value = uses[use].value;
    document.querySelector("[data-use]").textContent = uses[use].dataset.note;
    for (const row of document.querySelectorAll("tr[data-scores]")) {
      const cell = row.cells[1], s = scores.get(row.dataset.model)[use], text = document.createElement("span");
      for (const name of ["data-v", "data-bar", "data-empty", "style"]) cell.removeAttribute(name);
      if (typeof s === "number") {
        cell.dataset.v = s; cell.dataset.bar = ""; cell.style.setProperty("--v", s / 100);
        text.textContent = Math.round(s);
      } else { cell.dataset.empty = ""; text.textContent = s; }
      cell.replaceChildren(text);
    }
  };
  showScores();

  const applySort = (table) => {
    const [col, dir] = state.sort[table.id] ?? [];
    const sorted = table.heads[col] !== undefined;
    for (const head of table.heads) { head.removeAttribute("data-sort"); head.closest("th").removeAttribute("aria-sort"); }
    if (sorted) { table.heads[col].dataset.sort = dir; table.heads[col].closest("th").setAttribute("aria-sort", dir); }
    const rows = [...table.rows].sort((x, y) => rank(y) - rank(x)); // ordine iniziale: punteggio per l'uso scelto
    if (sorted) {
      const sign = dir === "ascending" ? 1 : -1;
      rows.sort((x, y) => {
        const a = cellValue(target(x, table.heads[col])), b = cellValue(target(y, table.heads[col]));
        if (a === null || b === null) return Number(a === null) - Number(b === null);
        return sign * compare(a, b);
      });
    }
    table.body.prepend(...rows);
  };

  for (const table of tables) {
    table.heads.forEach((th, col) => {
      const button = document.createElement("button");
      button.type = "button";
      button.append(...th.childNodes);
      th.append(button);
      button.addEventListener("click", () => {
        // I numeri partono dal più alto, i testi dalla A; poi al contrario; al terzo clic si torna all'ordine iniziale.
        const numeric = table.rows.some((row) => target(row, th).dataset.v !== undefined);
        const [first, second] = numeric ? ["descending", "ascending"] : ["ascending", "descending"];
        const now = th.dataset.sort;
        if (now === second) delete state.sort[table.id];
        else state.sort[table.id] = [col, now === first ? second : first];
        applySort(table);
        save();
      });
    });
    table.none = table.body.insertRow();
    const cell = table.none.insertCell();
    cell.colSpan = table.rows[0]?.cells.length ?? 1;
    cell.setAttribute("data-empty", "");
    cell.style.textAlign = "left";
    cell.textContent = "Nessun modello corrisponde ai filtri.";
    applySort(table);
  }

  // ---------- filtri ----------
  const SELECTS = ["tipo", "uscita", "cutoff"]; // nome del campo = attributo data-* della riga
  const applyFilters = () => {
    const words = state.q.toLowerCase().split(/\s+/).filter(Boolean);
    for (const table of tables) {
      let visible = 0;
      for (const row of table.rows) {
        const text = `${row.dataset.model} ${row.dataset.search}`.toLowerCase();
        row.hidden = !(words.every((w) => text.includes(w)) && SELECTS.every((name) => !state[name] || row.dataset[name] === state[name]));
        if (!row.hidden) visible++;
      }
      table.none.hidden = visible > 0;
    }
  };
  for (const name of ["q", ...SELECTS]) {
    form.elements[name].value = state[name];
    if (form.elements[name].value !== state[name]) form.elements[name].value = state[name] = ""; // voce non più presente
    form.elements[name].addEventListener("input", (event) => { state[name] = event.target.value; applyFilters(); save(); });
  }
  form.elements.uso.addEventListener("change", (event) => {
    state.uso = event.target.value;
    use = uses.findIndex((o) => o.value === state.uso);
    state.sort = {}; // la scelta dal menù vale più di un ordinamento per colonna fatto prima
    showScores();
    for (const table of tables) applySort(table);
    save();
  });
  form.addEventListener("submit", (event) => event.preventDefault());
  applyFilters();
})();
