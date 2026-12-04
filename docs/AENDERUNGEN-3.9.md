# Spielraum 3.9 · Neue Oberfläche, Einzelposten zum Abhaken, Zinsen von selbst, Depot

Stand: 4. Dezember 2026 · Auslöser: Rückmeldung des Nutzers zu 3.8 (Zinsen falsch verstanden, Design unverändert, Einzelposten nicht abhakbar) und Wunsch nach einem ETF. Service-Worker-Cache v3-17.

## Was sich für Dich ändert

1. **Neue Oberfläche.** Aprikose und Weinrot hell, Pflaume und Bernstein dunkel. Zahlen und Überschriften in Cormorant Garamond, Text in Jost; beide Schriften liegen in der App (keine Anfrage an Google). Abhaken mit einer Raute statt Kreis. App-Symbol in Weinrot.
2. **Einzelposten zum Abhaken.** Unter „Internet“ stehen z. B. DSL und Handy, jeden Monat wieder. Jeder Teil lässt sich einzeln abhaken und zurücknehmen; die Raute der Rechnung hakt alle offenen Teile ab. Im Editor: „Einzelposten hinzufügen“ direkt unter dem Betrag. Rechnungen ohne Teile bleiben wie bisher.
3. **Zinsen von selbst.** Den Zinssatz legst Du in der Rücklage fest („Zinsen einrichten“). Die Zinsen kommen jeden Monat zum Monatsende auf den Bestand, mit Zinseszins, ohne Tippen. Satz ändern oder beenden gilt ab einem Monat. Das Monatsbudget bleibt unberührt.
4. **Depot.** Im Bereich Sparen unter „Depot“: Sparplan (zählt wie feste Raten), einmal kaufen, verkaufen, Wert aus der Bank-App eintragen. Die App zeigt eingezahlt, Wert und Gewinn oder Verlust. Kurse werden bewusst nicht abgerufen.

## 3.9.1 · Neues Logo

Monogramm: ein S in Cormorant Garamond (als Pfad, keine Schrift nötig) mit Raute in Aprikose auf Weinrot. Gilt für App-Symbol, maskierbares Symbol, Favicon und das Logo oben links. Service-Worker-Cache v3-18. Auf dem Handy erscheint das neue Symbol nach dem Update, je nach Android-Version erst nach ein, zwei App-Starts.

## 3.9.2 · App-Symbol auf dem Handy

In 3.9.1 kam das neue Logo nicht auf den Startbildschirm. Grund: Die PNGs wurden unter denselben Dateinamen ersetzt. Chrome (ab Version 144) vergleicht keine Bildinhalte mehr, sondern erkennt ein neues Symbol nur an einer geänderten Adresse im Manifest. Die Symbole heißen jetzt `icon-v2-*.png` und `apple-touch-icon-v2.png`. Inhalt unverändert, Manifest-ID, Adresse und Daten unverändert. Service-Worker-Cache v3-19. `npm run check` prüft zusätzlich, dass jedes Manifest-Symbol im Offline-Cache steht.

**Regel für künftige Logo-Änderungen:** Symbole immer unter neuem Dateinamen ablegen (`-v3` usw.), nie dieselbe Datei überschreiben.

**Auf dem Handy:** App öffnen, dann vollständig schließen (auch aus den zuletzt genutzten Apps). Chrome fragt dann nach, ob das neue Symbol übernommen werden soll. Bei manchen Chrome-Versionen kommt die Frage nicht von selbst, dann steht im Drei-Punkte-Menü „App-Update prüfen“. Wenn sich gar nichts tut: in Chrome `about://webapks` öffnen und bei Spielraum auf „Update“ tippen. Nicht deinstallieren, sonst können die Daten weg sein.

## Technik

- Neu: `depot.js`, `fonts/` (WOFF, OFL-Lizenzen liegen bei). `interest.js` neu geschrieben, die Rechnung steckt in `reserves.js` (`interestRate`, `monthlyInterest`).
- Datenfelder (alle optional, Altdaten bleiben gültig): `item.parts[].id`, `actualExpenses[].partKey`, `pots[].rates`, `pots[].kind='depot'`, `pots[].values`, `pots[].isin`.
- Regeln: `docs/ARCHITEKTUR-UND-RECHENREGELN.md` (Einzelposten, Zinsen, Depot).
- Tests: `tests/v39.test.mjs`, `tests/ui-flow.mjs` erweitert.

## Manuelle Prüfung nach dem Update

- App einmal neu laden, falls noch die alten Farben erscheinen (Einstellungen → „App neu laden“; unten steht dann „Spielraum 3.9“).
- Beim Notgroschen „Zinsen einrichten“, Satz und Startmonat wählen, Stand vergleichen; „Frei“ darf sich nicht ändern.
- Eine Rechnung mit zwei Einzelposten anlegen und einen Teil abhaken.
- Backup auf dem Android-Handy testen (steht seit 3.7 aus).
