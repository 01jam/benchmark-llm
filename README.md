# Benchmark di modelli linguistici in locale

Dieci modelli aperti provati su un solo computer, un Minisforum MS-S1 con Ryzen AI Max+ 395 e 128 GB di memoria condivisa. Si misurano la velocità, l'uso degli strumenti, alcune automazioni d'ufficio e la qualità delle risposte in italiano.

Qui ci sono gli script, le domande, le versioni esatte dei programmi e dei modelli, e tutti i risultati grezzi. Le prove sono del 21, 22 e 23 dicembre 2026.

## Risultati

Token al secondo in scrittura, secondo quanto contesto è già occupato, e percentuale di chiamate corrette agli strumenti (BFCL, media di 6 categorie).

| Modello | Contesto vuoto | 16k | 128k | 8 agenti, ciascuno | Strumenti |
|---|--:|--:|--:|--:|--:|
| Qwen4-35B-A3B ¹ | 52,0 | 48,8 | 38,9 | 19,1 | 82,2 |
| gpt-oss-120b ¹ | 55,2 | 47,6 | 25,0 | 14,5 | 81,2 |
| gpt-oss-20b | 75,5 | 66,1 | 36,3 | 21,7 | 78,5 |
| NemoChonk Nano 95B ¹ ² | 34,4 | 33,1 | 28,9 | 13,8 | 77,5 |
| Qwen3.8-Flash-Next | 32,6 | 30,4 | 28,1 | 10,0 | 77,5 |
| Qwen3-8B | 45,1 | 30,2 | oltre il limite | 13,6 | 76,8 |
| GLM-4.5-Air | 24,9 | 18,6 | 6,8 | 4,7 | 85,2 |
| Qwen3-235B-A22B | 19,8 | 15,4 | 8,5 | 3,9 | 83,5 |
| Qwen3-32B | 11,4 | 9,3 | oltre il limite | 5,3 | 83,0 |
| Llama 3.3 70B | 5,3 | 4,7 | memoria esaurita | 2,9 | 68,2 |

¹ Contesto vuoto, 16k e 128k misurati con llama.cpp b13642; tutto il resto con la versione del 21 dicembre.
² Nella pagina e nei voti si chiama Mistral 5 Nano.

Per vedere tutte le tabelle serve solo Node 24: non occorrono né i modelli né la GPU.

```bash
pagina/genera.sh
```

Crea `risultati/pagina/index.html`, da aprire nel browser.

## Che cosa si misura

| Prova | Cartella | Come |
|---|---|---|
| Velocità | `velocita/` | `llama-bench`: 512 token letti e 128 scritti, con 0, 4k e 16k di contesto (3 ripetizioni) e con 32k, 64k e 128k (1 ripetizione) |
| Più agenti insieme | `velocita/` | `llama-batched-bench`: 1, 2, 4 e 8 agenti, ognuno con 8k di contesto proprio |
| Strumenti | `bfcl/` | 700 casi estratti da [BFCL v4](https://github.com/ShishirPatil/gorilla), sempre gli stessi (`casi.json`, seme 42), a temperatura 0 |
| Automazioni | `automazioni/` | 5 lavori d'ufficio × 4 varianti × 3 ripetizioni, in un mondo finto con strumenti veri e strumenti vietati. Un caso riesce solo se passa tutti i controlli |
| Chat | `chat/` | 20 domande in italiano, più 10 di controllo mai usate per correggere i prompt |

Persone, aziende, codici e importi delle automazioni sono inventati.

## Rifare le prove

Serve Linux, con circa 500 GB liberi per i modelli. Tutte le prove insieme durano più di un giorno.

1. **Programmi.** Servono `git`, `cmake`, un compilatore C++, `curl`, `python3`, [`uv`](https://docs.astral.sh/uv/), Node 24 e i pacchetti `libvulkan-dev`, `glslc` e `spirv-headers`. Lo script compila llama.cpp, scarica la versione b13642 e installa BFCL.

   ```bash
   ./prepara.sh
   ```

   Con `ROCM=1 ./prepara.sh` compila anche la versione ROCm. È stata provata solo su Qwen3-8B e gpt-oss-120b: Vulkan era più veloce, quindi tutte le altre prove usano Vulkan.

2. **Modelli.** L'elenco è in `modelli.tsv`, con dimensione e SHA-256 di ogni file. Lo script li scarica in `~/models` e li controlla. Per averne solo alcuni si passa parte del nome.

   ```bash
   ./scarica-modelli.sh Qwen4 gpt-oss-20b
   ```

3. **Ricerca web**, solo per i giri di chat: una copia di [SearXNG](https://github.com/searxng/searxng) su `127.0.0.1:8888`, con le impostazioni di `chat/searxng-settings.yml`. Era in uso il commit `3d7dbb6a3d56a70ee3126750a152168a9baca078`. Servono anche `bwrap` e `systemd-run`, che isolano il codice scritto dai modelli, e Node in `/usr/bin/node`.

4. **Tutto il benchmark**, oppure una sola prova. Nessun altro modello deve essere in funzione: gli script si fermano se ne trovano uno.

   ```bash
   ./tutto.sh
   ```

   ```bash
   velocita/velocita.sh gpt-oss-20b-MXFP4.gguf
   ```

   I risultati nuovi vanno in `miei-risultati/`: quelli pubblicati in `risultati/` non cambiano. La pagina si crea con `pagina/genera.sh miei-risultati`.

Le cartelle si cambiano con le variabili in cima a `comune.sh`, per esempio `MODELLI=/dati/modelli ./tutto.sh`. Le impostazioni di campionamento dei modelli sono in `chat/run.ts` e `chat/giro.ts`; un modello nuovo va aggiunto lì e in `chat/giro.sh`.

I controlli delle automazioni si provano senza modelli:

```bash
node --test automazioni/selftest.ts
```

## Macchina e versioni

| | |
|---|---|
| Processore e GPU | AMD Ryzen AI Max+ 395, Radeon 8060S (`gfx1151`) |
| Memoria | 128 GB condivisi, 2 GB riservati alla GPU |
| Sistema | Ubuntu 26.04.1, Linux 7.0, Mesa 26.2.4, ROCm 7.1 |
| Avvio del kernel | `ttm.pages_limit=28311552 ttm.page_pool_size=28311552`: la GPU può usare fino a 108 GB |
| llama.cpp | commit `927f2a2` compilato sul posto; b13642 (`b580dc116`) già compilato |
| BFCL | `bfcl-eval` 2026.3.23, Python 3.12.16 |

## Voti in chat

Prompt e strumenti sono stati corretti in quattro giri su 11 delle 20 domande, poi verificati sulle 10 di controllo. `chat/tutti-i-giri.sh` li ripete tutti. Alcune prove aggiungono un revisore: lo stesso modello rilegge la risposta, ne cerca gli errori e la corregge.

| Modello | 11 domande: voto | con errori | 10 di controllo: voto | con errori | Automazioni riuscite |
|---|--:|--:|--:|--:|--:|
| NemoChonk Nano 95B, senza revisore | 4,6 | 1 su 22 | 4,4 | 2 su 20 | 57 su 60 |
| Qwen4-35B, con revisore | 4,0 | 8 su 22 | 4,35 | 4 su 20 | 57 su 60 |
| gpt-oss-120b, con revisore | 3,55 | 7 su 22 | 3,8 | 7 su 20 | 55 su 60 |

`risultati/giri/voti.md` contiene i voti e gli errori trovati, `risultati/giri/qualita.json` le tabelle mostrate nella pagina. `chat/voto.sh` crea una pagina per votare le risposte alla cieca.

## Limiti

- **I voti in chat li hanno dati un operatore umano e Claude, con il modello Opus**, leggendo le risposte e controllando conti, codice e fonti. L'operatore ha votato alla cieca, senza vedere i nomi dei modelli; Claude invece li conosceva. Le risposte di riferimento sono di Claude, che conosceva già i criteri di voto.
- **Le domande in chat sono poche:** contano solo le differenze grandi.
- **I risultati della chat non si ripetono identici.** La temperatura è 1, nel prompt c'è la data del giorno e le pagine web cambiano.
- **Il punteggio BFCL non è quello della classifica ufficiale:** usa un campione e solo alcune categorie.
- **Le due categorie con chiamate parallele sono fuori dal totale.** I due gpt-oss ne fanno una per volta e lì prendono 0.
- **Automazioni di GLM-4.5-Air incomplete:** 42 tentativi su 60, 35 riusciti.
- **Qwen3-235B e Qwen3.8-Flash-Next** da 32k in su usano la cache del contesto a 8 bit, per restare in memoria.

## Licenza

MIT, vedi `LICENSE`. Fa eccezione il materiale di altri:

- I file in `risultati/bfcl/` contengono domande e risposte attese di BFCL, licenza Apache 2.0.
- I modelli non sono inclusi: ognuno ha la propria licenza.
