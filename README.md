# Diario della cefalea

Diario degli episodi di mal di testa di un bambino, con le stesse voci del foglio della clinica pediatrica: calendario dei giorni con e senza cefalea, riepilogo per periodo e resoconto PDF paginato da consegnare alla neurologa.

App web installabile (iPhone e Mac), senza build: HTML, CSS e JavaScript. Dati cifrati sul dispositivo (AES-GCM 256), sincronizzati su un progetto Supabase personale. **In questo repository c'è solo il codice: nessun dato.**

Istruzioni complete in italiano: [LEGGIMI.md](LEGGIMI.md).

| File | Cosa fa |
|---|---|
| `index.html`, `style.css`, `js/app.js` | Interfaccia, calendario, riepilogo, resoconto PDF e CSV |
| `js/store.js` | Archivio locale cifrato |
| `js/sync.js` | Sincronizzazione via API REST di Supabase |
| `supabase.sql` | Tabella da creare una volta su Supabase |
| `vendor/jspdf.umd.min.js` | [jsPDF](https://github.com/parallax/jsPDF) 2.5.1 (licenza MIT), per creare il PDF anche offline |
| `sw.js`, `manifest.webmanifest`, `icons/` | Installazione e funzionamento offline |
