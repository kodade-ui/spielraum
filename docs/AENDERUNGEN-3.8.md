# Spielraum 3.8 · Einzelposten, Zinsen, wärmeres Design, PC-Layout, ohne Jahr

Stand: 3. Dezember 2026 · Auslöser: Wunschliste des Nutzers (sieben Punkte). Service-Worker-Cache v3-16.

## Was sich für Dich ändert

1. **Rechnung in Einzelposten gliedern.** Im Editor einer Rechnung gibt es „Einzelposten“. Die Summe der Teile ist der Rechnungsbetrag (Betragsfeld rechnet selbst). Im Detailblatt stehen die Teile untereinander. Plan und „Frei“ ändern sich dadurch nicht.
2. **Bereich Jahr entfernt**, samt „Abos & Verträge“ und „Rückblick“. Die untere Leiste hat nur noch Monat und Sparen. Alte Links auf „Jahr“ landen im Monat. Gespeicherte Daten bleiben unverändert.
3. **Plus-Taste** sitzt jetzt oben rechts neben „Noch frei“, nicht mehr schwebend über dem Inhalt. Im abgeschlossenen Monat ist sie ausgeblendet.
4. **Zinsen auf Rücklagen.** Im Bereich Sparen: Zinssatz (Schnellwahl oder eigener Wert) und die zu verzinsenden Rücklagen wählen. Die App zeigt die fälligen Zinsen als Hinweis, „Gutschreiben“ bucht sie mit einem Tipp. Nichts läuft automatisch. Offene Monate werden der Reihe nach mit Zinseszins gebucht. Zinsen erscheinen im Verlauf als „Zinsen“ und berühren das Monatsbudget nicht.
5. **Warmes Design.** Sand-/Cremetöne hell, warmes Braunschwarz dunkel; Theme-Farbe in `index.html` und Manifest angepasst.
6. **Firefox.** Texte nennen nicht mehr nur Chrome. Firefox am PC hat keine Monatsauswahl (`input type="month"`); die Felder zeigen dort „JJJJ-MM“ als Format. Firefox am Handy hat sie.
7. **PC-Layout.** Ab 900 px Breite steht die Navigation als Seitenleiste links, der Inhalt ist begrenzt breit. Abgleich PC ↔ Handy über Backup speichern / Wiederherstellen (keine Cloud, bewusst).

## Technik

- Neu: `interest.js`; gelöscht: `year-ui.js`. `planner.js` validiert `item.parts`, `pots[].credits`, `settings.interest`. `reserves.js` wendet Gutschriften in `reserveSummary` an.
- Regeln: siehe `docs/ARCHITEKTUR-UND-RECHENREGELN.md` (Einzelposten, Zinsen).
- Tests: `tests/v38.test.mjs` (Teile, Satz, Basis, Gutschrift, Zinseszins, Validierung), `tests/ui-flow.mjs` angepasst (ohne Jahr, mit Einzelposten und Zinsen).

## Manuelle Prüfung nach dem Update

- Alle Posten, Rücklagen und Ziele unverändert vorhanden (Reload).
- Rücklage mit Zinssatz einrichten, „Gutschreiben“ einmal tippen, Stand und „Frei“ vergleichen (Frei darf sich nicht ändern).
- Backup auf dem Android-Handy testen (steht seit 3.7 aus).
- Vor einem Browserwechsel (Chrome → Firefox) erst Backup speichern; die Daten liegen je Browser getrennt.
