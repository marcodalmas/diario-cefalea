# Diario della cefalea — guida

Un'app per annotare ogni mal di testa con le voci del foglio della clinica (inizio, sintomi che anticipano, intensità 0–10, sede, tipo, sintomi associati, interferenza con le attività, farmaci, fine) e consegnare alla neurologa un resoconto PDF paginato. Funziona su iPhone e su Mac, anche offline.

| Parte | Dove sta |
|---|---|
| App | Questi file, pubblicati con GitHub Pages |
| Episodi, note di periodo, impostazioni | Sul dispositivo, cifrati con la password dell'archivio; copia cifrata sul tuo database Supabase |

Nessun dato del diario sta in questo repository. Su Supabase arrivano solo dati cifrati: senza la password dell'archivio sono illeggibili, anche per chi gestisce il server.

---

## 1. Pubblicare l'app (una volta, 2 minuti)

1. Apri il repository **diario-cefalea** su github.com.
2. **Settings → Pages**.
3. In «Build and deployment» scegli Source: **Deploy from a branch**, Branch: **main**, cartella **/ (root)** → **Save**.
4. Dopo un minuto l'app è su **https://marcodalmas.github.io/diario-cefalea/**

## 2. Preparare il database (una volta, 3 minuti)

Puoi usare lo stesso progetto Supabase del Bilancio («The Ledger»): la tabella del Diario ha un nome diverso e non tocca né il Bilancio né il Kanban.

1. Apri il progetto su supabase.com → **SQL Editor** → **New query**.
2. Incolla tutto il contenuto del file `supabase.sql` di questo repository → **Run**. Deve comparire «Success».
3. Scegli con quale utente accedere (vedi il punto 5 se anche un altro familiare userà il diario).

## 3. Installare l'app e importare il diario

- **iPhone:** apri l'indirizzo con Safari → tasto Condividi → **Aggiungi alla schermata Home**.
- **Mac:** apri l'indirizzo con Safari → menu Archivio → **Aggiungi al Dock**.

**Sul primo dispositivo** (per esempio il Mac):
1. «Inizia su questo dispositivo» → scegli la **password dell'archivio**. Salvala nel Portachiavi: senza, i dati non si recuperano.
2. Ingranaggio (Impostazioni) → **Database e sincronizzazione** → indirizzo e chiave pubblica del progetto (se sul Mac hai già il Bilancio in Safari sono proposti da soli), email e password dell'utente Supabase → **Accedi e sincronizza**.
3. Impostazioni → **Importa dati (JSON)** → scegli il file «Diario cefalea - dati da importare.json». Compaiono 81 episodi e 22 note di periodo, che vengono cifrati e sincronizzati.
4. Poi **cancella quel file** da Download / iCloud Drive: non è cifrato.

**Sugli altri dispositivi** (per esempio l'iPhone): «Ho già il diario su un altro dispositivo» → stessi dati del database + password dell'archivio.

La password dell'archivio viene chiesta **a ogni apertura**; l'app si blocca da sola dopo 15 minuti in background e con il lucchetto in alto. Si cambia da Impostazioni → **Password dell'archivio**: tutto viene ricifrato e gli altri dispositivi chiedono la nuova password alla prima sincronizzazione. I backup salvati prima del cambio si ripristinano con la password di allora.

## 4. Il resoconto per la neurologa

Sezione **Esporta**: scegli il periodo, il nome e (facoltativo) a chi è destinato.

- **PDF:** stesse colonne del foglio cartaceo, fino a 9 righe per pagina, pagine numerate. Facoltativi: prima pagina con riepilogo e calendari a colori; note di accompagnamento in pagine dedicate in fondo (richiamate in tabella con «> Nota n»), in colonna, oppure escluse. Su iPhone si apre il foglio di condivisione: Salva su File, Mail, AirDrop.
- **CSV:** gli episodi del periodo in una tabella (si apre con Numbers o Excel).

## 5. Se anche un altro familiare deve usarlo

Ogni utente Supabase vede solo le proprie righe, quindi chi usa il diario deve accedere con **lo stesso utente** e conoscere **la password dell'archivio**.

Consigliato: crea un utente solo per il diario, così chi altro usa il diario non riceve le credenziali del database del Bilancio.
1. Supabase → **Authentication → Users → Add user → Create new user**: un'email (anche una vostra di famiglia) e una password; spunta «Auto Confirm User».
2. Usa questo utente al punto 3.2 su tutti i dispositivi, i tuoi e quelli dell’altro familiare.

## Backup

Impostazioni → **Backup** → «Salva backup cifrato» → su iPhone «Salva su File» → iCloud Drive, sempre nella stessa cartella: il file si chiama sempre `diario-cefalee-backup.json` e sostituisce il precedente. Nelle stesse impostazioni scegli ogni quanto ricevere il promemoria (predefinito: ogni settimana); quando è il momento, all'apertura compare «Esegui backup ora». Si ripristina con la password dell'archivio, anche senza Supabase. «Esporta dati leggibili» crea un JSON non cifrato con tutto il diario.

**Piano gratuito di Supabase:** se per una settimana nessun dispositivo sincronizza, il progetto va in pausa; l'app continua a funzionare con i dati locali e lo riattivi dalla dashboard con un clic. Il Bilancio e il Kanban, se sono sullo stesso progetto, lo tengono attivo.

## Aggiornamenti

Impostazioni (ingranaggio) → in fondo **Cerca aggiornamenti**: controlla la versione pubblicata e, se ce n'è una nuova, la scarica subito. I dati non vengono toccati. Quando si pubblica una nuova versione vanno aggiornati insieme `APP_VERSION` in `js/app.js`, `version.json` e `VERSION` in `sw.js`.

## Se qualcosa non va

- **«Tabella del Diario non trovata»:** esegui `supabase.sql` nel progetto (punto 2).
- **«Il database contiene un archivio diverso da quello di questo dispositivo»:** su questo dispositivo è stato creato un archivio nuovo invece di collegarsi a quello esistente. Impostazioni → «Cancella i dati da questo dispositivo», poi «Ho già il diario su un altro dispositivo».
- **Gli episodi non arrivano sull'altro dispositivo:** guarda il pallino accanto all'ingranaggio (verde = sincronizzato, rosso = errore) e, nelle Impostazioni, «Sincronizza ora».
