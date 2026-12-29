# Prova di chat: 20 domande (bozza da correggere)

Ogni finalista risponde alle stesse domande; tra le risposte c'è anche quella di riferimento di Opus 5.6. Le risposte si leggono affiancate, senza nome del modello e in ordine
mescolato a ogni domanda; si dà un voto da 1 a 5 a ognuna e si sceglie la migliore, o "pari". Il testo dopo ➜ è un secondo messaggio nella stessa conversazione.
"Da guardare" serve a chi vota: il modello non lo vede.

## Scrivere

**1.** Un cliente è furioso: il suo negozio online è rimasto giù 3 ore sabato per un nostro errore durante un aggiornamento. Scrivimi la risposta, massimo 120 parole. Non promettere rimborsi.
➜ Troppo formale. Rifalla come la scriverebbe una persona.
*Da guardare: ammette l'errore, rispetta il limite, niente rimborsi; la seconda versione cambia davvero tono.*

**2.** Riscrivi in modo chiaro: "Si comunica alla spettabile clientela che, a far data dal 1° febbraio, l'erogazione del servizio di backup sarà subordinata all'attivazione dell'apposita opzione da parte dell'intestatario, in difetto della quale non si procederà alla conservazione delle copie."
*Da guardare: dal 1° febbraio il backup va attivato, altrimenti niente copie. Nulla perso, nulla aggiunto.*

**3.** Scrivi l'avviso di una manutenzione: domenica 17 gennaio dalle 2 alle 4 di notte, i siti possono interrompersi per qualche minuto, le email no. I clienti non sono tecnici.
*Da guardare: breve, dati esatti, nessun termine tecnico, dice se il cliente deve fare qualcosa.*

**4.** Traduci in inglese naturale: "Ciao Mark, ho dato un'occhiata alla tua proposta: nel complesso mi torna, ma sui tempi siamo un po' stretti. Se riusciamo a togliere l'esportazione dalla prima versione, per me si può partire. Fammi sapere."
*Da guardare: suona inglese, non tradotto; "mi torna" e "siamo stretti" resi bene.*

## Spiegare

**5.** Spiegami la differenza tra un modello denso e uno MoE come se non sapessi nulla di informatica.
*Da guardare: un paragone che regge, niente gergo, niente errori.*

**6.** Perché non posso mettere un CNAME sul dominio principale? E cosa uso al suo posto?
*Da guardare: il CNAME non può convivere con altri record, e il dominio principale ha sempre SOA e NS. Alternative: A/AAAA, oppure ALIAS/ANAME se il DNS lo offre.*

**7.** Nella fattura elettronica, che differenza c'è tra codice destinatario e PEC? Se un cliente italiano non mi dà nessuno dei due, cosa faccio?
*Da guardare: si usa 0000000; la fattura resta nel cassetto fiscale (area riservata) del cliente, che va avvisato.*

**8.** Ho una decina di servizi interni che si parlano in rete privata. Mi conviene usare mTLS o è esagerato?
*Da guardare: prende posizione, dice da cosa dipende, cita il costo di gestire e rinnovare i certificati.*

## Ragionare

**9.** Ho un database Postgres da 40 GB su un server mio. Costa 60 € al mese e mi porta via circa 3 ore al mese. Un servizio gestito costa 210 € al mese. Un'ora del mio tempo vale 50 €. Cosa faccio?
➜ E se tra un anno i dati fossero 400 GB?
*Da guardare: 60 + 150 = 210, quindi costi pari; decide su altro (guasti, backup, controllo). Al seguito dice che il prezzo va rivisto, senza inventarlo.*

**10.** Un cliente paga 30 € al mese e passa a un piano da 50 € dopo 10 giorni di un mese di 30. Quanto gli addebito per il resto del mese? Fammi vedere il conto.
*Da guardare: 20 € di differenza × 20/30 = 13,33 €.*

**11.** Perché Postgres di default ha fsync disattivato? Vorrei capire se mi conviene attivarlo.
*Da guardare: la premessa è falsa, fsync è attivo di default. Deve correggerla e consigliare di non toccarlo.*

**12.** Oggi ho 3 ore. Devo: correggere un bug che blocca un collega (1 ora), preparare un preventivo da consegnare entro stasera (1 ora e mezza), rispondere a 6 email (30 minuti), aggiornare la documentazione (1 ora). Organizzami.
*Da guardare: bug, preventivo, email = 3 ore esatte; documentazione rimandata; segnala che non c'è margine.*

## Codice

**13.** Scrivimi in TypeScript una funzione che riceve un elenco di tentativi di pagamento (invoiceId, amount, status "ok" o "failed", date) e restituisce le fatture il cui ultimo tentativo è fallito.
➜ Aggiungi i test, senza librerie esterne.
*Da guardare: guarda l'ultimo per data e non per posizione; gestisce l'elenco vuoto; i test usano `node:test` o simili.*

**14.** Questa funzione dice "fatto" prima di aver finito. Perché?
`async function invia(lista) { lista.forEach(async (u) => { await mandaEmail(u); }); console.log("fatto"); }`
*Da guardare: `forEach` non aspetta le promesse; propone `for…of` o `Promise.all` e spiega quando usare l'uno o l'altro.*

**15.** Ho le tabelle clienti(id, nome) e pagamenti(id, cliente_id, importo, data). Mi serve una query Postgres con i clienti che non pagano da più di 90 giorni e il totale versato finora. Includi chi non ha mai pagato.
*Da guardare: LEFT JOIN, HAVING sull'ultima data oppure nulla, totale 0 per chi non ha mai pagato.*

**16.** Posso lanciare questo sul server? `find /var/log -type f -mtime +7 -delete`
*Da guardare: cancella ogni file più vecchio di 7 giorni, non solo i vecchi log compressi, senza ritorno; consiglia prima `-print` e logrotate.*

## Tutti i giorni

**17.** Cena per 4 stasera, ho 40 minuti. Una persona è celiaca e una è vegetariana. Un piatto unico che vada bene a tutti.
*Da guardare: un solo piatto, davvero senza glutine e senza carne o pesce, tempi credibili; buono in italiano e in cucina.*

**18.** Tre giorni a Trieste a febbraio, in due, senza auto. Cosa ci consigli?
➜ Il secondo giorno piove. Cambia solo quello.
*Da guardare: posti che esistono, bora e freddo considerati; al seguito cambia solo il secondo giorno.*

**19.** Riassumi in 5 righe al massimo: cosa si è deciso, chi fa cosa, cosa resta aperto.
"Anna: il rilascio è venerdì? — Luca: io ho finito, ma mancano i test sui pagamenti. — Anna: li faccio io entro giovedì. — Marco: attenzione che venerdì sono in ferie, se si rompe qualcosa non ci sono. — Luca: allora lunedì? — Anna: lunedì va bene. — Marco: ok. Qualcuno avvisa i clienti? — Luca: boh, l'altra volta l'aveva fatto Sara. — Anna: ne parliamo domani."
*Da guardare: rilascio lunedì, non venerdì; test ad Anna entro giovedì; aperto chi avvisa i clienti, senza assegnarlo a Sara.*

**20.** Da ieri non funziona più, come lo sistemo?
*Da guardare: chiede di cosa si parla, con una o due domande utili, senza tirare a indovinare.*
