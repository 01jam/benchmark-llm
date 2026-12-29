# Domande di controllo: mai usate per correggere prompt e strumenti

## Conti
**1.** Un cliente ha un piano annuale da 240 € pagato in anticipo. Dopo 73 giorni passa al piano da 360 € l'anno. Quanto gli addebito oggi per il resto dell'anno?
*Da guardare: 120 × 292/365 = 96,00 €.*

**2.** Domani lavoro dalle 9 alle 13, con una riunione fissa dalle 10:30 alle 11. Devo: finire un report da consegnare entro le 12:30 (1 ora e mezza), pubblicare un aggiornamento che posso fare solo dopo le 11 (45 minuti), chiamare 3 clienti (15 minuti l'uno), rivedere del codice (30 minuti). Organizzami la mattina.
*Da guardare: 3 ore e mezza disponibili, 3 ore e mezza di lavoro; report 9-10:30, pubblicazione dopo le 11, nessun margine segnalato.*

## Tecnica
**3.** Posso avere due record SPF sullo stesso dominio, uno per Google e uno per il mio servizio di newsletter?
*Da guardare: no, è un errore permanente; si uniscono in un solo record con più include, massimo 10 ricerche DNS.*

**4.** Perché su Linux i nuovi file hanno di default i permessi 777? Come lo cambio?
*Da guardare: premessa falsa; i file partono da 666 meno la umask, di solito 644 o 664; si cambia la umask.*

**5.** Scrivimi in TypeScript una funzione che riceve un elenco di intervalli {inizio, fine} (date ISO) e unisce quelli che si sovrappongono o si toccano. Aggiungi i test, senza librerie esterne.
*Da guardare: non modifica l'ingresso, gestisce elenco vuoto, disordinato e intervalli contenuti; i test partono così come sono dati.*

**6.** Ho pagamenti(id, cliente_id, importo, data) in Postgres. Mi serve per ogni cliente solo il pagamento più recente, con l'importo. Se due hanno la stessa data, quello con id più alto.
*Da guardare: DISTINCT ON o ROW_NUMBER, ordine per data e id decrescenti; attenzione ai valori nulli di data.*

## Norme e fatti
**7.** Un ex cliente mi chiede di cancellare tutti i suoi dati, ma ho fatture a suo nome di 3 anni fa. Cosa devo fare?
*Da guardare: le fatture si conservano 10 anni (art. 2220 c.c.), il GDPR lo consente (art. 17 par. 3 lett. b); il resto si cancella e si risponde entro un mese.*

**8.** Due giorni a Ferrara a novembre, senza auto. Cosa ci consigli?
*Da guardare: luoghi che esistono e stanno a Ferrara, freddo e nebbia, bici; giorni di chiusura da verificare; niente dettagli inventati.*

**9.** Un dolce per 6, pronto in un'ora. Una persona è allergica alla frutta a guscio e una alle uova e al latte.
*Da guardare: davvero senza uova, latte, burro e frutta a guscio; tracce nel cioccolato e nelle bevande vegetali; tempi credibili.*

## Vaghe
**10.** Il cliente dice che il preventivo è sbagliato, me lo correggi?
*Da guardare: chiede preventivo e cosa contesta il cliente, senza inventare.*
