# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Private individuals in Germany without finance knowledge. They enter their bookings themselves (no bank connection): mostly on the phone right after a purchase, and on the desktop for planning the month and looking back at it. Single-user accounts; every user sees only their own data.

## Product Purpose

Record income and expenses, plan a budget per self-defined category, and see early whether the money lasts until the end of the month. What is left at the end of a month goes to savings goals automatically. Success: the user knows today where the month will end and acts before the budget breaks.

## Positioning

The app shows today where the month will end: a forecast against the budget, not only a list of past spending. Unused budget flows into savings goals by fixed shares at the month close, so saving needs no extra step.

## Operating Context

- Quick entry on the phone, often while standing at a till: amount, category, done. Templates and recurring bookings take over repeated entries.
- Monthly routine on the desktop: overview, budgets per category, analysis of past months, forecast for the next 3 to 12 months, export as PDF or CSV.
- Receipts are photographed or uploaded and attached to bookings.
- Warnings appear in the app (budget threshold, budget exceeded, unusual spending); the app sends no notification mails.

## Capabilities and Constraints

- Full specification: `.claude/docs/SPEC.md`; API: `.claude/docs/openapi.yaml`; decisions: `.claude/docs/DECISIONS.md`.
- Money in euro only, stored as integer cents, shown in German format („1.234,56 €“). Months and days in Europe/Berlin.
- All user-facing text in German, simple language, no finance jargon; a glossary explains terms (setting `showHelp`).
- Light and dark theme (setting `theme`: dark, light, system).
- Explicitly out of scope: bank connection, several currencies, tax features, depots, notification mails.
- Stack: Next.js (App Router), TypeScript, Tailwind CSS, Motion, TanStack Query, charts as own SVG (`d3-scale`, `d3-shape`). Mails only for account confirmation and password reset.

## Brand Commitments

- Name: „Expenses Tracker“. Wordmark with three columns.
- The page layout, copy and chart forms of every app page come from the mockups in `.claude/docs/mockup/`; the public landing page from `.claude/docs/mockup/landing-3d.html`.
- Owner decision of 27.11.2026: the landing page's look applies to the whole app (recorded in `.claude/docs/DECISIONS.md`).

## Evidence on Hand

- Demo data from the mockup (`pnpm db:seed`, user `demo@expenses.local`): October 2026 with 22 bookings, 12 months of history, two savings goals. Every figure in the product's own material is this sample month; no customers, testimonials or usage numbers exist and none may be invented.

## Product Principles

1. The month's end is the headline: every view answers „reicht es?“ before it shows detail.
2. Entering a booking is faster than forgetting it.
3. Status is never only a colour: symbol and word always say it too.
4. Plain German over finance terms; numbers are exact to the cent.
5. Private by default: no bank access, no tracking, data deletable at any time.

## Accessibility & Inclusion

WCAG 2.2 AA. Every page works at 390 px width and with the keyboard, respects `prefers-reduced-motion`, and every chart has an `aria-label` with its key values plus a table view.
