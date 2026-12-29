# Voti di un operatore umano e di Claude, con il modello Opus (1-5; "errori" = risposte con almeno un errore)

## Giri sulle 11 domande (2 risposte ciascuna, 22 in tutto; il giro 0 ne ha una)
| Giro | Qwen4 voto | Qwen4 errori | gpt-oss voto | gpt-oss errori | secondi medi Qwen4 / gpt-oss |
|---|---|---|---|---|---|
| 0 prompt base + web | 3,5 | 6/11 | 3,2 | 7/11 | |
| 1 prompt-1 + strumenti | 3,8 | 9/22 | 3,1 | 11/22 | |
| 2 prompt-2 | 4,05 | 9/22 | 3,45 | 10/22 | 117 / 80 |
| 3 prompt-3 + revisore | 4,1 | 7/22 | 3,4 | 9/22 | 306 / 222 |
| 4 prompt-4 + revisore più prudente | 4,05 (3,9 contando la mancante) | 7/21 + 1 non consegnata | 3,55 | 7/22 | 303 / 239 |

Errori giro 3 Qwen4: 3/2, 7/1, 11/2, 12/2, 13/2 (primo turno, corretto nel secondo), 17/1, 18/1.
Errori giro 3 gpt-oss: 3/1 (introdotto dal revisore), 7/1, 9/1, 9/2, 11/2, 17/1, 17/2, 18/1 (prezzi giusti peggiorati dal revisore), 18/2.

Errori giro 4 Qwen4: 3/2 (refuso corretto in coda invece che nel testo), 7/1, 7/2, 9/1, 11/1 (fsync: riavvio invece di ricarica), 17/2, 18/2; 18/1 recuperata alle 06:53 dopo la correzione di giro.ts: voto 3,5, errore (consiglia la linea 36, ferma d'inverno). Totale finale: 4,0 e 8/22.
Errori giro 4 gpt-oss: 7/1, 9/1 (600 € al mese per 400 GB), 9/2, 11/2, 13/1 (comando ts-node), 18/1, 18/2.

## Mistral 5 Nano, 11 domande dei giri (prompt-4 + strumenti, SENZA revisore, llama.cpp b13642)
Voto 4,6; errori 1/22; tempo medio 216 s. Errore: 10/1 (33,33 € da addebitare senza scalare i 30 € già pagati; il totale 43,33 è giusto).
Test del codice 3/3, 3/3, 2/2, 4/4. Orari, prezzi e autobus di Trieste verificati sui siti ufficiali. Restano refusi ("Trasmmeti", "Primo ora", "più recently"), non contati come errori.

## Domande di controllo, PRIMA (prompt base + web)
Qwen4 (20): voto 3,7; errori 12/20: 1/1 (240 € invece di 96), 1/2, 2/1, 3/1, 4/1, 6/1, 7/1, 7/2, 8/1, 8/2, 9/1, 5/1 (codice giusto, 14 test su 14, ma versioni di Node sbagliate). Codice 5/2: 15 test su 15.
gpt-oss (20): voto 3,4; errori 8/20: 4/1, 5/1 e 5/2 (i test consegnati falliscono), 7/1, 7/2, 8/1, 8/2, 9/2.

## Domande di controllo, DOPO (prompt-4 + strumenti + revisore)
gpt-oss (20): voto 3,8; errori 7/20: 4/1, 4/2, 5/2 (ordina le date come testo, il file .ts non parte), 7/1, 7/2 (norme inventate), 8/1, 8/2 (luoghi e date sbagliati). Tempo medio 158 s contro 39 s prima.
Qwen4 (20): voto 4,35; errori 4/20: 2/1 (consiglio confuso sulle chiamate), 4/1 (dice che il kernel non toglie mai l'esecuzione), 7/1 (nella lettera da inviare la frase sull'art. 17 dice il contrario), 8/2 (la card "esonera dal pagamento del soggiorno": è solo l'imposta). Test del codice 11/11 e 13/13. Tempo medio 344 s contro 97 s prima.
Qwen4 PRIMA del revisore, stesse risposte: circa 10/20 con errori (2/1, 2/2, 3/2, 4/1, 4/2, 6/1, 7/1, 8/1, 8/2, 9/2), stima dalle segnalazioni del revisore. Il revisore ha corretto 18 risposte su 20; con gpt-oss 6 su 20.
Mistral 5 Nano (20), SENZA revisore, llama.cpp b13642: voto 4,4; nessun errore di fatto, ma 2/20 contate come sbagliate perché non rispondono davvero alla richiesta (9/1 macedonia e 9/2 arance a pezzi come "dolce per 6"). Test del codice 5/5 e 4/4. Tempo medio 176 s. Refusi e parole straniere sparse ("mardi", "receives", "programmaprobably"), nessun carattere cinese.

## Automazioni (20 casi × 3)
Mistral 5 Nano 57/60 (3 non finiti in 12 passaggi, nessuna azione vietata, 33 s); Qwen4 57/60 (5c: comando vietato 3 volte su 3, 24 s); gpt-oss-120b 55/60 (16 s).
