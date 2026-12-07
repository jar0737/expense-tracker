/**
 * Short explanations for the „?“ next to terms (US-25). Taken from SPEC.md section 1 and written
 * for people without a finance background, in at most two sentences.
 */
export const GLOSSAR = {
  budget: {
    term: "Budget",
    text: "Der Betrag, den du pro Monat für eine Kategorie einplanst. Er gilt jeden Monat weiter, bis du ihn änderst.",
  },
  auslastung: {
    term: "Auslastung",
    text: "Wie viel vom Budget einer Kategorie in diesem Monat schon ausgegeben ist, in Prozent. 100 % heißt: Das Budget ist aufgebraucht.",
  },
  warnschwelle: {
    term: "Warnschwelle",
    text: "Ab dieser Auslastung bekommst du einen Hinweis, zum Beispiel ab 80 %. So merkst du rechtzeitig, wenn es knapp wird.",
  },
  prognose: {
    term: "Prognose",
    text: "Eine Schätzung, wie sich deine Ausgaben und Sparziele entwickeln, wenn du weitermachst wie bisher. Sie beruht auf deinen letzten Monaten und ist keine Garantie.",
  },
  uebertrag: {
    term: "Übertrag",
    text: "Was am Monatsende von deinem Budget übrig ist, fließt automatisch in deine Sparziele. Überziehst du das Budget, gibt es in dem Monat keinen Übertrag.",
  },
  planTempo: {
    term: "Plan-Tempo",
    text: "So viel hättest du bis heute ausgegeben, wenn du dein Budget gleichmäßig über den Monat verteilst. Liegst du darüber, gibst du schneller aus als geplant.",
  },
  fixkosten: {
    term: "Fixkosten",
    text: "Ausgaben, die regelmäßig wiederkommen, etwa Miete oder Abos. Alle anderen Ausgaben heißen variable Ausgaben.",
  },
} as const;

export type GlossarKey = keyof typeof GLOSSAR;
