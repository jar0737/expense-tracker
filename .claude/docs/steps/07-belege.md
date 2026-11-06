# Schritt 07: Belege

**Ziel:** Fotos und PDFs von Belegen sicher hochladen, ansehen, verknüpfen und löschen.

**Lies zuerst:** `docs/SPEC.md` 3.8, `docs/API.md` Abschnitt „Belege“, `docs/DATA_MODEL.md` (Receipt).

## Aufgaben

1. `src/server/storage/s3.ts`: S3-Client für MinIO bzw. einen S3-kompatiblen Dienst (`forcePathStyle` für MinIO). Funktionen `putObject`, `deleteObject` und `signedGetUrl(key, 300)`.
2. **`POST /api/receipts`** (multipart):
   - Größe vor dem Einlesen prüfen; über 10 MB → 413 mit „Die Datei ist größer als 10 MB.“
   - Den echten Dateityp an der Datei-Signatur erkennen (etwa mit `file-type`); erlaubt sind JPG, PNG, WebP, HEIC und PDF. Ein falscher Typ → 400.
   - Schlüssel `users/{userId}/receipts/{receiptId}`. Der Original-Dateiname wird nur bereinigt im Datensatz gespeichert, nie im Schlüssel.
   - Bei JPG, PNG und WebP die Metadaten (EXIF, inklusive GPS) entfernen, etwa mit `sharp`. Das schützt die Privatsphäre.
   - Ist eine `transactionId` angegeben, wird der Beleg direkt verknüpft (Eigentümerschaft prüfen).
3. `GET /api/receipts/:id/url` gibt eine signierte URL zurück, die 5 Minuten gilt. Der Bucket selbst ist nicht öffentlich.
4. `PATCH` verknüpft einen Beleg mit einer Buchung oder löst die Verknüpfung (eine Buchung hat höchstens einen Beleg). `DELETE` entfernt Datei und Datensatz.
5. Wird eine Buchung gelöscht, bleibt ihr Beleg erhalten (`transactionId = null`). Schritt 13 räumt verwaiste Belege beim Löschen des Kontos auf.
6. **OCR vorbereiten, nicht bauen:**
   - Schnittstelle `ReceiptExtractor` mit `extract(receipt) → { merchant?, date?, amountCents?, categorySuggestion? } | null`.
   - Erste Implementierung `NoopExtractor`, die `null` liefert.
   - Ergebnis wird in `extracted` gespeichert. So lässt sich später eine OCR-Lösung einsetzen, ohne die API zu ändern.

## Akzeptanzkriterien

- [ ] Ein JPG hochladen, die URL abrufen und das Bild im Browser sehen.
- [ ] Eine umbenannte `.exe` mit der Endung `.jpg` wird abgelehnt.
- [ ] Ein Foto mit GPS-Daten ist nach dem Upload ohne GPS-Daten gespeichert.
- [ ] Nutzer B bekommt für den Beleg von Nutzer A ein 404, auch für die URL.
- [ ] Die Buchungsliste zeigt `hasReceipt: true` für verknüpfte Buchungen.

## Tests

- Upload mit kleinen Beispieldateien aus `tests/fixtures`, Typprüfung, Größenlimit, EXIF-Entfernung, Verknüpfen, Löschen, Mandantentrennung.
- Für Tests einen eigenen Bucket `receipts-test` verwenden, der nach jedem Lauf geleert wird.
