# Produkt-Testlauf 3.8 (Vorschläge, nichts davon gebaut)

Geprüft: kompletter Bedienfluss in Chrome bei 360 px (Einnahme, Rechnung mit Einzelposten, Budget, Schnellerfassung, Rücklage, Zinsen, Backup-Download, Reload), leerer Erststart, hell und dunkel, Desktop-Layout. Keine Konsolenfehler. Nicht geprüft: echtes Firefox, echtes Android-Teilen-Menü.

## Nutzersicht
- **Backup-Erinnerung:** Das größte Risiko ist Datenverlust (lokal, je Browser). Hinweis im Monat, wenn das letzte Backup älter als 30 Tage ist.
- **Zinsen:** offen, ob sie auch für Ziele (nicht nur Rücklagen) gewünscht sind.
- **Suche** über Käufe und Bezeichnungen fehlt (seit 3.7 als Idee notiert).
- **Einzelposten** sind nur Information; eine Auswertung je Einzelposten gibt es bewusst nicht.
- **Erststart** ist ruhig, aber nennt Backup nicht; ein Satz „Sichere regelmäßig“ im leeren Zustand wäre günstig.

## Unternehmenssicht (falls die App je an andere ginge)
- Datenschutzerklärung und Impressum fehlen; für den privaten Gebrauch nicht nötig, für eine öffentliche Weitergabe Pflicht.
- Keine Telemetrie heißt: keine Fehlermeldungen von außen. Für mehr Nutzer bräuchte es ein freiwilliges „Fehler melden“ per Mail.
- Datenmodell hat Versionierung der Speicherung nur über `spielraum.v2`; für Fremdnutzer wären ein Migrationstest und ein Export im offenen Format (CSV ist da) nötig.
- Browser-Matrix: Chrome (Android, PC) getestet; Firefox PC hat keine Monatsauswahl; iOS/Safari nicht getestet.
- Barrierefreiheit: Bedienflächen und Kontraste im Blick, aber kein Screenreader-Test.
