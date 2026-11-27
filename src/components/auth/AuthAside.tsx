import { LegendKey } from "@/components/charts/ChartFigure";
import { Wordmark } from "@/components/shell/Wordmark";

/**
 * The message of the login page with the example chart, as in Login.dc.html: spending rises,
 * the forecast ends just under the budget.
 */
export function AuthAside() {
  return (
    <section className="flex flex-col gap-9 overflow-hidden border-t border-line bg-nav p-[clamp(28px,5vw,64px)] md:border-t-0 md:border-r">
      {/* On a phone the wordmark already sits above the form. */}
      <div className="hidden md:block">
        <Wordmark />
      </div>
      <div className="mt-auto flex max-w-[620px] flex-col gap-5">
        {/* The form carries the page's h1; this promise keeps the look of a headline. */}
        <p className="auth-rise text-[clamp(2.75rem,5.5vw,4.75rem)] leading-[0.95] font-black tracking-[-0.03em] text-balance">
          Sieh heute, wo dein Monat endet.
        </p>
        <p className="max-w-[520px] text-[17px] leading-relaxed text-text-2">
          Erfasse Einnahmen und Ausgaben, verteile dein Budget auf eigene Kategorien und erkenne
          früh, ob es bis zum Monatsende reicht.
        </p>
      </div>
      <figure className="m-0 mb-auto hidden max-w-[620px] flex-col gap-2.5 md:flex">
        <div className="relative h-[180px] border-b border-l border-line-strong">
          <svg
            className="auth-wipe absolute inset-0 size-full"
            role="img"
            aria-label="Beispielverlauf: Ausgaben steigen über den Monat, die Prognose endet knapp unter dem Budget"
            viewBox="0 0 600 180"
            preserveAspectRatio="none"
          >
            <defs>
              <linearGradient id="auth-area" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="var(--data)" stopOpacity="0.32" />
                <stop offset="1" stopColor="var(--data)" stopOpacity="0" />
              </linearGradient>
            </defs>
            <rect x="0" y="0" width="600" height="28" fill="var(--ceiling)" />
            <line
              x1="0"
              y1="28"
              x2="600"
              y2="28"
              stroke="var(--budget)"
              strokeWidth="2"
              vectorEffect="non-scaling-stroke"
            />
            <path
              d="M0 92 L40 88 L80 82 L120 79 L160 74 L200 70 L240 63 L280 57 L280 180 L0 180 Z"
              fill="url(#auth-area)"
            />
            <path
              d="M0 92 L40 88 L80 82 L120 79 L160 74 L200 70 L240 63 L280 57"
              fill="none"
              stroke="var(--data)"
              strokeWidth="3"
              vectorEffect="non-scaling-stroke"
            />
            <path
              d="M280 57 L600 36"
              fill="none"
              stroke="var(--forecast)"
              strokeWidth="2"
              strokeDasharray="7 6"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
        </div>
        <figcaption className="flex flex-wrap gap-x-[18px] gap-y-1.5 text-[13px] text-muted">
          <LegendKey color="var(--data)">Ausgegeben</LegendKey>
          <LegendKey color="var(--forecast)" kind="dashed">
            Prognose
          </LegendKey>
          <LegendKey color="var(--budget)">Budget</LegendKey>
          <span>Beispieldaten</span>
        </figcaption>
      </figure>
      <p className="text-[13px] text-muted">
        Deine Daten bleiben privat und werden nach DSGVO verarbeitet. Eine Bankanbindung ist nicht
        nötig.
      </p>
    </section>
  );
}
