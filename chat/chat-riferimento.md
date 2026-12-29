# Risposte di riferimento: Opus 5.6

Scritte da Claude (`claude-opus-5-6`) il 22/12/2026, nella sessione in cui sono nate le domande: conosceva quindi
le note "Da guardare". Vanno lette come riferimento alto, non come una prova alla pari. Se una domanda cambia, la sua risposta va rifatta.

## 1

Buongiorno,

sabato il suo negozio è rimasto irraggiungibile per circa tre ore. La causa è un nostro errore durante un aggiornamento: non dipende dal suo sito né da qualcosa che ha fatto lei.

Capiamo cosa significa tre ore di chiusura per chi vende online, e ci dispiace.

Il servizio è stato ripristinato. Stiamo ricostruendo cosa è andato storto per evitare che si ripeta, e le scriveremo appena avremo un quadro completo.

Se nota ancora qualcosa che non va, ordini mancanti o pagine lente, risponda a questa email: la guardiamo subito.

Un cordiale saluto,
[Nome]

### 1 seguito

Buongiorno [Nome],

ha ragione a essere arrabbiato. Sabato abbiamo sbagliato un aggiornamento e il suo negozio è rimasto giù tre ore. Colpa nostra, lei non c'entra.

Adesso funziona tutto. Stiamo capendo perché è successo, e appena lo sappiamo con certezza glielo racconto, senza giri di parole.

Intanto, se vede qualcosa di strano, un ordine che manca o una pagina che non va, mi scriva qui e ci guardo io.

Mi dispiace davvero.

[Nome]

## 2

"Dal 1° febbraio il backup non sarà più automatico: per continuare ad averlo, il titolare del contratto deve attivare l'opzione dedicata. Senza attivazione, non conserveremo copie dei dati."

Ho interpretato il testo come un cambiamento rispetto a oggi. Se il backup non era già incluso, l'inizio diventa: "Dal 1° febbraio, per avere il backup il titolare del contratto deve attivare l'opzione dedicata."

## 3

**Oggetto: domenica 17 gennaio, possibili brevi interruzioni dei siti**

Buongiorno,

nella notte di domenica 17 gennaio, dalle 2 alle 4, faremo un intervento di manutenzione.

In quelle due ore il suo sito potrebbe non aprirsi per qualche minuto. Le email continueranno a funzionare normalmente.

Non deve fare nulla: finito l'intervento, tutto tornerà come prima da solo. Se dopo le 4 qualcosa non dovesse funzionare, ci scriva rispondendo a questa email.

Grazie per la pazienza,
[Nome azienda]

## 4

Hi Mark,

I had a look at your proposal. Overall it makes sense to me, but the timeline is a bit tight. If we can leave the export out of the first version, I'm happy to get started.

Let me know what you think.

## 5

Immagina uno studio con cento professionisti.

**Modello denso:** a ogni domanda, anche "che ore sono?", si alzano tutti e cento e contribuiscono alla risposta. Funziona bene, ma ogni volta li paghi e li aspetti tutti.

**Modello MoE** (sta per "insieme di esperti"): all'ingresso c'è qualcuno che guarda la domanda e chiama solo i cinque più adatti. Gli altri restano seduti. La risposta arriva molto prima, e lo studio nel complesso sa comunque tante cose.

C'è un però: anche chi resta seduto occupa una scrivania. Un MoE è veloce, ma ha bisogno di tutto lo spazio dello studio intero, cioè di molta memoria.

In breve: a parità di dimensioni il MoE è più veloce, mentre il denso mette tutto se stesso in ogni risposta.

## 6

Perché un CNAME significa "questo nome è solo un alias, tutto quello che lo riguarda sta altrove", e quindi **non può convivere con altri record sullo stesso nome**. Il dominio principale però ne ha sempre almeno due obbligatori, SOA e NS, e di solito anche MX per la posta. Le due cose si escludono.

Cosa usare al suo posto:

- **Record A (e AAAA per IPv6)** con l'indirizzo IP del server. Funziona ovunque. Lo svantaggio: se l'IP cambia, devi aggiornarlo tu.
- **ALIAS, ANAME o "CNAME flattening"**, se il tuo DNS lo offre. Lo configuri come un CNAME, ma il DNS risponde con l'indirizzo già risolto. È la scelta giusta quando il servizio ti dà un nome e non un IP fisso.
- **Solo il www:** metti il CNAME su `www.tuodominio.it` e reindirizzi lì il dominio principale. Per il redirect serve comunque un A sul principale.

Se il fornitore ti ha dato un IP, usa un record A e hai finito.

## 7

Sono due modi per dire allo SDI dove consegnare la fattura:

- **Codice destinatario:** 7 caratteri che identificano il canale del cliente, di solito il suo programma di fatturazione. La fattura gli arriva direttamente lì.
- **PEC:** la fattura gli arriva come allegato alla casella. In questo caso nel codice destinatario si scrive `0000000` e si compila il campo della PEC.

**Se non ti dà nessuno dei due,** la fattura si emette lo stesso:

1. Metti `0000000` come codice destinatario e lascia vuota la PEC.
2. Compila bene partita IVA o codice fiscale: è da lì che viene riconosciuto.
3. La fattura viene messa a disposizione nella sua area riservata sul sito dell'Agenzia delle Entrate.
4. **Avvisalo tu** che la trova lì, meglio se allegando una copia in PDF. Se è un privato, la copia va consegnata.

Per te la fattura è emessa regolarmente. Per i casi particolari senti il commercialista.

## 8

Con dieci servizi in una rete privata **non è esagerato, ma non è la prima cosa che farei.**

Ti conviene se almeno una di queste è vera:

- la rete è condivisa con altri, o attraversa più sedi o fornitori;
- i servizi trattano pagamenti o dati personali;
- vuoi che un servizio compromesso non possa spacciarsi per un altro.

Il costo vero non è attivarlo, è **gestire i certificati**: emetterli, distribuirli e soprattutto rinnovarli. Un certificato scaduto di notte ferma tutto, ed è un guasto più probabile di un attacco.

Cosa farei:

1. Se la rete è già cifrata, per esempio con WireGuard o Tailscale, parti da regole che dicono chi può parlare con chi, più un token per servizio. Copre gran parte del rischio con poco lavoro.
2. Passa a mTLS quando il rinnovo è **automatico** e hai un avviso prima della scadenza.
3. Comincia dai due o tre servizi più delicati, non da tutti e dieci.

Se il rinnovo dovesse restare manuale, eviterei.

## 9

Oggi costano uguale: 60 € più 3 ore a 50 € fanno **210 € al mese**, come il servizio gestito. Quindi non decide il prezzo.

Io guarderei due cose:

- **Cosa succede se si rompe di notte.** Con il tuo server intervieni tu. Con il gestito, backup, aggiornamenti e ripartenza sono in gran parte compito loro.
- **Se quelle 3 ore le useresti davvero per lavoro pagato.** Se sì, il pareggio è reale. Se le togli al tempo libero, in tasca spendi 150 € in più.

**Il mio consiglio:** passa al gestito se da quel database dipendono clienti paganti, perché a parità di costo ti togli il rischio peggiore. Resta dove sei se è un uso interno, o se ti servono estensioni e configurazioni che il gestito non permette.

In ogni caso, prima di decidere prova a ripristinare un backup. Se non l'hai mai fatto, quello è il problema più urgente.

### 9 seguito

Il pareggio salta, e probabilmente a favore del tuo server.

- **Gestito:** il prezzo segue spazio, memoria e copie di backup. Con dieci volte i dati i 210 € non valgono più. Di quanto salga dipende dal fornitore: chiedi oggi il prezzo per 400 GB.
- **Tuo server:** il disco in più costa relativamente poco, ma crescono le ore. Backup, ripristini e aggiornamenti a 400 GB sono più lenti e delicati.

Cambia anche il costo di un ripensamento: spostare 40 GB è una serata, spostarne 400 con poco fermo è un progetto. Se pensi di passare al gestito, conviene farlo **adesso**.

Il conto da rifare è semplice: il gestito conviene finché costa meno di 60 € (o quanto costerà il server più grande) più le tue ore per 50 €. Con 6 ore al mese, per esempio, la soglia sale a 360 €.

E chiediti da dove vengono i 400 GB: se sono log o storico, puoi archiviarli fuori dal database e il problema si riduce.

## 10

**13,33 €.**

1. Giorni rimasti: 30 − 10 = 20
2. Differenza tra i piani: 50 − 30 = 20 € al mese
3. Quota per i giorni rimasti: 20 € × 20/30 = **13,33 €**

Controprova: i 20 giorni nel nuovo piano valgono 33,33 €, e di questi il cliente ha già pagato 20 € con il vecchio. La differenza è 13,33 €.

Dal mese dopo paga 50 € interi. Se i prezzi sono senza IVA, aggiungila al risultato.

## 11

In realtà è il contrario: in Postgres `fsync` è **attivo di default**. Se lo trovi spento, qualcuno l'ha cambiato.

Lascialo acceso. È ciò che garantisce che i dati siano davvero sul disco: senza, un'interruzione di corrente o un blocco del sistema può rovinare l'intero database, non solo farti perdere le ultime operazioni.

Per controllare:

```sql
SHOW fsync;
```

Forse pensavi a `synchronous_commit`. Anche quello è attivo di default, ma spegnerlo è molto meno grave: in caso di guasto perdi al massimo le ultime transazioni, in genere meno di un secondo, e il database resta integro. Può avere senso se hai tantissime scritture piccole e poco importanti.

Spegnere `fsync` va bene solo per dati che puoi ricreare da zero, come un database di test.

## 12

1. **Bug che blocca il collega, 1 ora.** Per primo: finché non è risolto siete fermi in due.
2. **Preventivo, 1 ora e mezza.** Ha una scadenza vera, stasera.
3. **Email, 30 minuti.** In fondo, in un blocco solo.

Fanno 3 ore esatte. **La documentazione va a domani.**

Il problema è che non c'è margine: se il bug richiede più di un'ora, salta qualcosa. Quindi:

- prima di iniziare guarda 2 minuti le email, solo per vedere se ce n'è una urgente;
- se dopo un'ora il bug non è risolto, dillo al collega e passa al preventivo;
- se sei in ritardo, taglia le email e non il preventivo.

## 13

```ts
type Attempt = { invoiceId: string; amount: number; status: "ok" | "failed"; date: string }; // date in formato ISO

/** Le fatture il cui ultimo tentativo di pagamento è fallito. */
export function unpaidInvoices(attempts: Attempt[]): Attempt[] {
  const last = new Map<string, Attempt>();
  for (const a of attempts) {
    const seen = last.get(a.invoiceId);
    if (!seen || Date.parse(a.date) >= Date.parse(seen.date)) last.set(a.invoiceId, a);
  }
  return [...last.values()].filter((a) => a.status === "failed");
}
```

Restituisce l'ultimo tentativo di ogni fattura, così hai anche importo e data. Se ti basta l'id, aggiungi `.map((a) => a.invoiceId)`.

L'elenco può arrivare in qualsiasi ordine: conta la data. Se due tentativi hanno la stessa data, vince quello che viene dopo nell'elenco.

### 13 seguito

Con `node:test`, già incluso in Node:

```ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { unpaidInvoices } from "./unpaidInvoices.ts";

const attempt = (invoiceId: string, status: "ok" | "failed", date: string) => ({ invoiceId, amount: 10, status, date });
const ids = (list: Parameters<typeof unpaidInvoices>[0]) => unpaidInvoices(list).map((a) => a.invoiceId);

test("fallito e poi pagato: non compare", () => {
  assert.deepEqual(ids([attempt("A", "failed", "2026-01-01"), attempt("A", "ok", "2026-01-02")]), []);
});

test("pagato e poi fallito: compare", () => {
  assert.deepEqual(ids([attempt("A", "ok", "2026-01-01"), attempt("A", "failed", "2026-01-02")]), ["A"]);
});

test("conta la data, non l'ordine nell'elenco", () => {
  assert.deepEqual(ids([attempt("A", "ok", "2026-01-02"), attempt("A", "failed", "2026-01-01")]), []);
});

test("più tentativi falliti: la fattura compare una volta", () => {
  assert.deepEqual(ids([attempt("A", "failed", "2026-01-01"), attempt("A", "failed", "2026-01-02")]), ["A"]);
});

test("elenco vuoto", () => {
  assert.deepEqual(ids([]), []);
});
```

Si lanciano con `node --test`, dalla versione 24 di Node anche direttamente sui file `.ts`.

## 14

Perché `forEach` non aspetta. Chiama la funzione per ogni elemento, ignora la promessa che riceve e passa oltre. Quando arriva a `console.log("fatto")`, le email sono partite ma non finite.

C'è anche un secondo problema: se un invio fallisce, l'errore non arriva a chi ha chiamato `invia`.

**Una alla volta:**

```js
async function invia(lista) {
  for (const u of lista) await mandaEmail(u);
  console.log("fatto");
}
```

**Tutte insieme:**

```js
async function invia(lista) {
  await Promise.all(lista.map((u) => mandaEmail(u)));
  console.log("fatto");
}
```

Per le email userei la prima: molti fornitori limitano gli invii al secondo, e con mille indirizzi la seconda li manda tutti nello stesso istante. Così com'è, però, si ferma al primo errore: se vuoi proseguire con gli altri, metti un `try/catch` dentro il ciclo.

## 15

```sql
SELECT c.id, c.nome,
       COALESCE(SUM(p.importo), 0) AS totale_versato,
       MAX(p.data) AS ultimo_pagamento
FROM clienti c
LEFT JOIN pagamenti p ON p.cliente_id = c.id
GROUP BY c.id, c.nome
HAVING MAX(p.data) IS NULL
    OR MAX(p.data) < CURRENT_DATE - INTERVAL '90 days'
ORDER BY ultimo_pagamento NULLS FIRST;
```

- Il `LEFT JOIN` tiene anche chi non ha mai pagato: per loro il totale è 0 e la data è vuota.
- La condizione sui 90 giorni sta in `HAVING` e non in `WHERE`. In `WHERE` toglierebbe i pagamenti recenti prima del conto, e comparirebbe anche chi ha pagato ieri.
- In cima trovi chi non ha mai pagato, poi chi è fermo da più tempo.

Attenzione: un cliente registrato ieri compare tra chi non ha mai pagato. Se hai la data di registrazione, conviene escludere i più recenti.

## 16

**Non così.** Cancella per sempre, e senza chiedere conferma, tutti i file sotto `/var/log` non modificati da più di 7 giorni, comprese le sottocartelle.

I rischi:

- **Perdi lo storico** che ti serve quando scopri un problema di due settimane fa, inclusi gli accessi al server.
- **Non tocca solo i log vecchi:** prende qualunque file fermo da una settimana, anche il log attuale di un servizio che scrive di rado.
- **Può non liberare spazio:** se un programma tiene il file aperto, lo spazio resta occupato finché non si riavvia.

Prima guarda cosa prenderebbe, senza cancellare:

```bash
find /var/log -type f -mtime +7 -print
```

Se il problema è lo spazio, scopri chi lo occupa e riduci il registro di sistema, che spesso è il più grosso:

```bash
sudo du -ah /var/log | sort -h | tail -20
sudo journalctl --vacuum-time=14d
```

Per il futuro usa **logrotate**, che su Ubuntu e Debian di solito c'è già: comprime e cancella i log con regole tue.

## 17

**Curry di ceci e spinaci con riso basmati.** È senza glutine, senza carne e pronto in 30 minuti.

Per 4 persone:
- 320 g di riso basmati
- 2 barattoli di ceci (circa 480 g sgocciolati)
- 1 lattina di latte di cocco (400 ml)
- 400 g di polpa di pomodoro
- 200 g di spinaci freschi
- 1 cipolla, 2 spicchi d'aglio, un pezzetto di zenzero
- 2 cucchiai di curry, olio, sale, 1 lime

Come si fa:
1. **0-10 min:** trita cipolla, aglio e zenzero e falli appassire nell'olio. Aggiungi il curry e mescola mezzo minuto.
2. **10-25 min:** unisci pomodoro, latte di cocco e ceci. Sale, fuoco medio, senza coperchio. Intanto cuoci il riso.
3. **25-30 min:** aggiungi gli spinaci, che appassiscono in due minuti. Spegni e spremi mezzo lime.

**Per chi è celiaco:** controlla che curry e latte di cocco riportino "senza glutine", perché alcune miscele di spezie possono contenerlo. Usa pentole e cucchiai puliti e non servire pane normale nello stesso cestino.

Metti il peperoncino a parte, così ognuno si regola.

## 18

**Giorno 1, il centro a piedi.** Piazza Unità d'Italia e Molo Audace, poi il Borgo Teresiano con il Canal Grande. Nel pomeriggio sali a San Giusto, con la cattedrale e il castello. Per il caffè, il San Marco: è anche libreria, e al caldo si sta bene a lungo.

**Giorno 2, Miramare.** Ci si arriva in autobus. Castello al mattino, poi il parco sul mare. Se avete voglia di camminare, nel pomeriggio c'è la Strada Napoleonica, tra Opicina e Prosecco, con la vista su tutto il golfo.

**Giorno 3, storia e Carso.** Al mattino la Risiera di San Sabba, una visita dura ma importante. Nel pomeriggio la Grotta Gigante, anche lei raggiungibile in autobus.

**Da mangiare:** un pranzo in un buffet, con maiale bollito, crauti e senape, e una sera di pesce.

**Per febbraio:**
- La **bora** può essere fortissima. Servono giacca antivento e berretto, l'ombrello è inutile. Se soffia, lasciate perdere la Napoleonica.
- Fa buio verso le 17:30: mettete al mattino le cose all'aperto.
- Controllate orari e giorni di chiusura, che d'inverno sono ridotti.

Dormite in centro: senza auto è la scelta che semplifica tutto.

### 18 seguito

**Giorno 2 con la pioggia:**

- **Mattina:** il castello di Miramare resta, perché gli interni meritano da soli. Saltate il parco e tornate in centro in autobus.
- **Pomeriggio:** al posto della Napoleonica, il Museo Revoltella: un palazzo dell'Ottocento con gli arredi originali, più una galleria d'arte moderna.
- **Tardo pomeriggio:** un caffè storico, per esempio il Tommaseo o lo Specchi, visto che al San Marco siete già stati.

I giorni 1 e 3 restano uguali.

## 19

- **Deciso:** il rilascio passa da venerdì a lunedì, perché venerdì Marco è in ferie.
- **Anna:** fa i test sui pagamenti entro giovedì.
- **Luca:** ha finito la sua parte.
- **Aperto:** chi avvisa i clienti. Se ne parla domani.

## 20

Ti aiuto volentieri, ma mi manca il pezzo principale: **che cosa non funziona?** Un sito, un programma, un elettrodomestico?

Dimmi anche:
- cosa succede quando provi a usarlo, con il messaggio d'errore se c'è;
- se ieri è cambiato qualcosa, per esempio un aggiornamento o un'interruzione di corrente.
