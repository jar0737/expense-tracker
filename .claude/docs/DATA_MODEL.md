# Datenmodell

Entwurf als Prisma-Schema. Die Tabellen für Login (`User`, `Session`, `Account`, `Verification`) erzeugt Better Auth über sein CLI. Die Felder unten kommen zum `User` dazu. Prüfe beim Umsetzen die aktuelle Better-Auth-Doku und passe die Namen an, ohne die Struktur zu ändern.

## Beziehungen

```
User 1─n Category 1─n CategoryBudget
User 1─n Transaction n─1 Category
                     n─0..1 RecurringRule
                     1─0..1 Receipt
User 1─n RecurringRule n─1 Category
User 1─n Template n─1 Category
User 1─n SavingsGoal 1─n SavingsTransfer n─0..1 MonthClose
User 1─n MonthClose
User 1─n Alert
User 1─n RecommendationDismissal
User 1─1 UserSettings
```

Beim Löschen eines Nutzers werden alle abhängigen Datensätze per `onDelete: Cascade` mitgelöscht. Belege im Bucket entfernt Schritt 13 separat.

## Schema-Entwurf

```prisma
enum TransactionType { EXPENSE INCOME }
enum CategoryKind    { EXPENSE INCOME }
enum Frequency       { WEEKLY MONTHLY QUARTERLY YEARLY }
enum AlertKind       { BUDGET_THRESHOLD BUDGET_EXCEEDED ANOMALY }
enum Theme           { DARK LIGHT SYSTEM }
enum TransferSource  { ROLLOVER MANUAL START }

model User {
  // Better-Auth-Standardfelder: id, email, emailVerified, name, image, createdAt, updatedAt
  firstName       String?
  lastName        String?
  accountNotes    String?          // US-02: „Informationen ablegen“
  settings        UserSettings?
  categories      Category[]
  transactions    Transaction[]
  recurringRules  RecurringRule[]
  templates       Template[]
  receipts        Receipt[]
  goals           SavingsGoal[]
  monthCloses     MonthClose[]
  alerts          Alert[]
  dismissals      RecommendationDismissal[]
}

model UserSettings {
  userId               String   @id
  user                 User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  theme                Theme    @default(DARK)
  showHelp             Boolean  @default(true)
  warnThresholdPct     Int      @default(80)     // 50–100, in 5er-Schritten
  anomalyEnabled       Boolean  @default(true)
  anomalyCount         Int      @default(4)
  anomalyMinCents      Int      @default(5000)
  anomalyWindowHours   Int      @default(72)
  monthlyTotalCents    Int?                       // optionales Gesamtziel; null = Summe der Kategorien
}

model Category {
  id          String        @id @default(cuid())
  userId      String
  user        User          @relation(fields: [userId], references: [id], onDelete: Cascade)
  name        String
  color       String        // Hex aus der festen Palette, siehe DESIGN.md
  kind        CategoryKind
  sortOrder   Int           @default(0)
  archivedAt  DateTime?
  budgets     CategoryBudget[]
  transactions Transaction[]
  @@unique([userId, name, kind])
  @@index([userId, kind])
}

model CategoryBudget {
  id             String   @id @default(cuid())
  categoryId     String
  category       Category @relation(fields: [categoryId], references: [id], onDelete: Cascade)
  effectiveFrom  String   // "YYYY-MM"; gilt, bis ein späterer Eintrag existiert
  amountCents    Int
  @@unique([categoryId, effectiveFrom])
}

model Transaction {
  id              String          @id @default(cuid())
  userId          String
  user            User            @relation(fields: [userId], references: [id], onDelete: Cascade)
  type            TransactionType
  amountCents     Int             // immer > 0
  bookedAt        DateTime        // Buchungstag; Uhrzeit nur für die Anomalie-Erkennung
  month           String          // "YYYY-MM" in Europe/Berlin, beim Speichern gesetzt (Index)
  description     String
  note            String?
  categoryId      String
  category        Category        @relation(fields: [categoryId], references: [id], onDelete: Restrict)
  recurringRuleId String?
  recurringRule   RecurringRule?  @relation(fields: [recurringRuleId], references: [id], onDelete: SetNull)
  receipt         Receipt?
  createdAt       DateTime        @default(now())
  updatedAt       DateTime        @updatedAt
  @@index([userId, month])
  @@index([userId, categoryId, month])
  @@index([userId, bookedAt])
  @@unique([recurringRuleId, bookedAt])  // verhindert doppelte Erzeugung
}

model RecurringRule {
  id           String          @id @default(cuid())
  userId       String
  user         User            @relation(fields: [userId], references: [id], onDelete: Cascade)
  type         TransactionType
  amountCents  Int
  description  String
  categoryId   String
  frequency    Frequency
  startDate    DateTime        // erster Termin; der Tag im Monat wird für Folgetermine übernommen
  endDate      DateTime?
  nextRunDate  DateTime        // nächster noch nicht erzeugter Termin
  pausedAt     DateTime?
  transactions Transaction[]
  @@index([userId])
  @@index([nextRunDate])
}

model Template {
  id          String          @id @default(cuid())
  userId      String
  user        User            @relation(fields: [userId], references: [id], onDelete: Cascade)
  name        String
  type        TransactionType
  amountCents Int
  categoryId  String
  description String
  useCount    Int             @default(0)   // Sortierung nach Häufigkeit
  @@index([userId])
}

model Receipt {
  id            String       @id @default(cuid())
  userId        String
  user          User         @relation(fields: [userId], references: [id], onDelete: Cascade)
  transactionId String?      @unique
  transaction   Transaction? @relation(fields: [transactionId], references: [id], onDelete: SetNull)
  storageKey    String       @unique      // users/{userId}/receipts/{id}
  fileName      String
  mimeType      String
  sizeBytes     Int
  extracted     Json?        // später: { merchant, date, amountCents, categorySuggestion }
  uploadedAt    DateTime     @default(now())
}

model SavingsGoal {
  id           String    @id @default(cuid())
  userId       String
  user         User      @relation(fields: [userId], references: [id], onDelete: Cascade)
  name         String
  targetCents  Int
  targetDate   DateTime
  sharePct     Int       // Anteil am Übertrag; Summe aller aktiven Ziele = 100
  archivedAt   DateTime?
  transfers    SavingsTransfer[]
  createdAt    DateTime  @default(now())
  // aktueller Stand = Summe der Transfers (Startbetrag als Transfer mit source START)
}

model SavingsTransfer {
  id           String         @id @default(cuid())
  goalId       String
  goal         SavingsGoal    @relation(fields: [goalId], references: [id], onDelete: Cascade)
  monthCloseId String?
  monthClose   MonthClose?    @relation(fields: [monthCloseId], references: [id], onDelete: Cascade)
  month        String         // "YYYY-MM"
  amountCents  Int
  source       TransferSource
  createdAt    DateTime       @default(now())
  @@index([goalId, month])
}

model MonthClose {
  id                 String   @id @default(cuid())
  userId             String
  user               User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  month              String   // "YYYY-MM"
  budgetCents        Int
  expenseCents       Int
  incomeCents        Int
  rolloverCents      Int
  closedAt           DateTime @default(now())
  transfers          SavingsTransfer[]
  @@unique([userId, month])
}

model Alert {
  id             String    @id @default(cuid())
  userId         String
  user           User      @relation(fields: [userId], references: [id], onDelete: Cascade)
  kind           AlertKind
  month          String
  categoryId     String?
  transactionIds String[]  // bei ANOMALY die betroffenen Buchungen
  payload        Json      // z. B. { spentCents, budgetCents, pct } oder { count, totalCents, from, to }
  createdAt      DateTime  @default(now())
  acknowledgedAt DateTime? // „Das war ich“ oder „Gesehen“
  @@index([userId, acknowledgedAt])
}

model RecommendationDismissal {
  id          String   @id @default(cuid())
  userId      String
  user        User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  categoryId  String
  until       String   // "YYYY-MM"; bis dahin nicht erneut vorschlagen
  @@unique([userId, categoryId])
}
```

## Hinweise

- `Transaction.month` ist bewusst doppelt gespeichert. Fast jede Abfrage filtert nach Monat in Berliner Zeit, und das ist mit einem Index deutlich schneller als eine Datumsrechnung in SQL.
- Das Budget eines Monats ist pro Kategorie der Eintrag mit dem größten `effectiveFrom ≤ month`. Diese Funktion gibt es genau einmal: `src/server/domain/budget.ts`.
- Archivierte Kategorien erscheinen nicht mehr bei der Auswahl, bleiben aber in alten Auswertungen sichtbar.
- Eine Kategorie ohne Buchungen kann direkt gelöscht werden. Mit Buchungen geht das nur zusammen mit einer Zielkategorie (US-24); siehe Schritt 04.
