# Übergabe: Spielraum (private Budget-PWA)
Stand: 4. Dezember 2026 · App-Version 3.9.2 · Service-Worker-Cache v3-19

## Ziel
Die App nach Wünschen des Nutzers weiterentwickeln. Neue Wünsche kommen vom Nutzer, nichts unbeauftragt beginnen.

## Erledigt
- Live auf GitHub Pages: https://kodade-ui.github.io/spielraum/ (Repo `kodade-ui/spielraum`, öffentlich, nur Code)
- 3.5.5/3.5.6: Zeitmodell Gehalt/Sparraten korrigiert, Raten werden nach Budget-Monat gewählt
- 3.6: Ausgaben in Budgets optional benennen
- 3.7: Backup über Teilen-Menü, Namensvorschläge mit Budget-Vorwahl, „Wofür im …“ je Budget, Kontostand-Abgleich, Rate einen Monat aussetzen, Hinweis „Fällig“ mit Ein-Tipp-Abhaken
- 3.8: Einzelposten einer Rechnung, Zinsen auf Rücklagen (Anzeige + Ein-Tipp-Gutschrift), Bereich Jahr entfernt (nur noch Monat · Sparen), Plus-Taste oben im Monat, warmes Design, Seitenleiste ab 900 px, Firefox-Hilfen; Produkttest in `docs/PRODUKTTEST-3.8.md`
- 3.9: neue Oberfläche (Aprikose/Weinrot, Pflaume dunkel, Cormorant Garamond + Jost lokal, Rauten zum Abhaken), Einzelposten einzeln abhakbar, Zinsen je Rücklage automatisch, Depot unter Sparen
- 3.9.1: Logo als Monogramm „S.“ (vom Nutzer aus drei Entwürfen gewählt)
- 3.9.2: Symbol-PNGs umbenannt (`icon-v2-*`), damit Chrome das neue Logo auf dem Startbildschirm übernimmt
- Details je Version: `docs/AENDERUNGEN-<Version>.md`

## Entscheidungen und Konventionen
- **Zeitmodell (vom Nutzer bestätigt, nicht wieder ändern):** Das Gehalt im Planmonat M kommt Ende M−1. Eine feste Rate im Postenmonat M geht Ende M ab und belastet das Budget von M+1. Sparen-Summen: „Anfang M“ groß, „Ende M“ klein. 3.5.3/3.5.4 waren falsch und haben den Nutzer viel Zeit gekostet. Bei Rechenfragen erst mit einem konkreten Beispiel nachfragen, dann ändern.
- Fällige Rechnungen werden nicht automatisch gebucht (keine Datenänderung ohne Tipp, sonst tauchen gelöschte Buchungen wieder auf).
- Ablauf: Branch → PR per `gh api repos/kodade-ui/spielraum/pulls` (GraphQL und `gh pr create` sind gesperrt, `git clone` statt `gh repo clone`) → Checks grün → Claude merged selbst → Deploy läuft automatisch. Bei jeder Änderung an `dist/` den SW-Cache und die Version erhöhen und die Docs nachziehen.
- Nur fiktive Testdaten. Den Namen des Nutzers nicht in Dateien oder Chats schreiben. Keine Bankanbindung, keine Cloud, keine Telemetrie. Keine Regler und keine Verlaufsgrafik im Bereich Sparen.
- Design 3.9 hat der Nutzer aus Entwürfen gewählt (Mischung aus „Kaminabend“ und „Aprikose“, Weinrot-Akzent, Raute). Erste Runden wirkten ihm zu „basic“; Kreise zum Abhaken gefielen nicht. Zinsen: auf den Bestand, automatisch, ohne Tippen (nicht wieder auf Ein-Tipp-Gutschrift zurück). Depot: Wert selbst eintragen, keine Kursabrufe.
- App-Symbole: Neues Logo immer unter neuem Dateinamen (`-v3` usw.). Chrome ab 144 erkennt Symbolwechsel nur an der Adresse, nicht am Bildinhalt (Fehler in 3.9.1).
- Design ist dem Nutzer wichtig: Jede sichtbare Änderung bei 360 px im Browser prüfen (Playwright mit fiktivem Datenstand aus `blank()` + `enhanceState()`).

## Offen
- Rückmeldung des Nutzers, ob das neue Symbol nach 3.9.2 auf dem Startbildschirm erscheint (Ablauf in `docs/AENDERUNGEN-3.9.md`).
- Nutzer soll „Backup speichern“ einmal auf dem Android-Handy testen (Teilen-Menü nur simuliert). Rückmeldung steht aus.
- Nicht beauftragte Ideen: Geldfluss-Diagramm, Suche über Käufe, Backup-Erinnerung nach 30 Tagen (siehe `docs/PRODUKTTEST-3.8.md`).
- Nicht getestet: echtes Firefox (PC/Handy). Daten liegen je Browser getrennt, Wechsel nur per Backup. Live-Sync bewusst nicht gebaut (keine Cloud).
- Nie reproduziert: „Einzahlung erscheint im Oktober, obwohl ab Dezember geplant“.
- Optional für den Nutzer: alten Cloudflare-Worker `spielraum-k7…` löschen.

## Nächster Schritt
Den Wunsch des Nutzers im neuen Chat abwarten. Falls er sich zum Backup-Test meldet, das zuerst klären.

## Relevante Dateien und Orte
- `CLAUDE.md`: Regeln, Technik, Datenregeln (wird automatisch geladen)
- `docs/ARCHITEKTUR-UND-RECHENREGELN.md`: Rechenregeln, nur abschnittsweise lesen
- `docs/OFFENE-PUNKTE.md`: Historie der erledigten Punkte, nur bei Bedarf
- `dist/`: Quellcode = Webroot. Tests: `npm test`, `npm run check`, `node tests/ui-flow.mjs`
