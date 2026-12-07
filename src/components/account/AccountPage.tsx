"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState, type FormEvent, type ReactNode } from "react";
import { HelpTip } from "@/components/help/HelpTip";
import { SignOut } from "@/components/shell/AppShell";
import { Button } from "@/components/ui/Button";
import { Switch } from "@/components/ui/controls";
import { Dialog } from "@/components/ui/Dialog";
import { Field, focusFirstInvalid, Input, Select, Textarea } from "@/components/ui/Field";
import { Icon } from "@/components/ui/icons";
import { MoneyInput } from "@/components/ui/MoneyInput";
import { useToast } from "@/components/ui/Toast";
import { ApiError, messageOf, request, type Profile } from "@/lib/api/client";
import { authClient, authMessage } from "@/lib/auth-client";
import { cn } from "@/lib/cn";
import { THEME_COOKIE, themeFromSetting } from "@/lib/theme";

type Settings = Profile["settings"];
type ThemeSetting = Settings["theme"];

const THEMES: { value: ThemeSetting; label: string }[] = [
  { value: "DARK", label: "Dunkel" },
  { value: "LIGHT", label: "Hell" },
  { value: "SYSTEM", label: "Wie das Gerät" },
];

function Section({
  id,
  title,
  children,
  tone,
}: {
  id: string;
  title: string;
  children: ReactNode;
  tone?: "danger";
}) {
  return (
    <section
      aria-labelledby={id}
      className={cn(
        "grid gap-1 rounded-panel border bg-panel p-5 sm:p-6",
        tone === "danger" ? "border-error/40" : "border-line",
      )}
    >
      <h2 id={id} className="mb-2 text-[17px] font-bold tracking-[-0.01em]">
        {title}
      </h2>
      {children}
    </section>
  );
}

function Row({
  title,
  description,
  children,
}: {
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4 border-t border-line py-4 first-of-type:border-t-0">
      <div className="grid min-w-0 flex-1 basis-64 gap-0.5">
        <div className="text-[15px] font-medium">{title}</div>
        {description && <div className="text-[13.5px] text-text-2">{description}</div>}
      </div>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </div>
  );
}

/** Applies a theme at once: the attribute for this page, the cookie for the next load. */
function applyTheme(setting: ThemeSetting) {
  document.documentElement.dataset.theme = themeFromSetting(setting);
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${THEME_COOKIE}=${setting}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`;
}

function ProfileSection({ profile }: { profile: Profile }) {
  const client = useQueryClient();
  const router = useRouter();
  const toast = useToast();
  const [firstName, setFirstName] = useState(profile.user.firstName ?? "");
  const [lastName, setLastName] = useState(profile.user.lastName ?? "");
  const [notes, setNotes] = useState(profile.user.accountNotes ?? "");
  const save = useMutation({
    mutationFn: () =>
      request("/api/me", { method: "PATCH", body: { firstName, lastName, accountNotes: notes } }),
    onSuccess: () => {
      toast("Profil gespeichert");
      void client.invalidateQueries({ queryKey: ["profile"] });
      router.refresh();
    },
    onError: (error) => toast(messageOf(error), "error"),
  });
  const initial = (firstName || profile.user.name || profile.user.email).slice(0, 1).toUpperCase();

  return (
    <Section id="profile-title" title="Profil">
      <div className="mb-3 flex flex-wrap items-center gap-4">
        <span
          aria-hidden="true"
          className="grid size-12 place-items-center rounded-full bg-primary text-[20px] font-bold text-primary-ink"
        >
          {initial}
        </span>
        <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-ok">
          <Icon name="check" size={15} strokeWidth={2.2} />
          E-Mail bestätigt
        </span>
      </div>
      <form
        noValidate
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          save.mutate();
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Vorname">
            <Input
              maxLength={60}
              autoComplete="given-name"
              value={firstName}
              onChange={(event) => setFirstName(event.target.value)}
            />
          </Field>
          <Field label="Nachname">
            <Input
              maxLength={60}
              autoComplete="family-name"
              value={lastName}
              onChange={(event) => setLastName(event.target.value)}
            />
          </Field>
          <Field label="E-Mail">
            <Input type="email" value={profile.user.email} readOnly />
          </Field>
          <Field label="Währung">
            <Select disabled value="EUR">
              <option value="EUR">Euro (€)</option>
            </Select>
          </Field>
        </div>
        <Field label="Notizen zum Konto, nur für dich sichtbar">
          <Textarea
            rows={2}
            maxLength={2000}
            placeholder="z. B. Vertragsnummern"
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
          />
        </Field>
        <div>
          <Button type="submit" loading={save.isPending} loadingLabel="Wird gespeichert …">
            Änderungen speichern
          </Button>
        </div>
      </form>
    </Section>
  );
}

function SettingsSections({ settings }: { settings: Settings }) {
  const client = useQueryClient();
  const router = useRouter();
  const toast = useToast();
  const [theme, setTheme] = useState(settings.theme);
  const [showHelp, setShowHelp] = useState(settings.showHelp);
  const [threshold, setThreshold] = useState(settings.warnThresholdPct);
  const [anomaly, setAnomaly] = useState(settings.anomalyEnabled);
  const [minCents, setMinCents] = useState<number | null | undefined>(settings.anomalyMinCents);
  const [count, setCount] = useState(String(settings.anomalyCount));
  const [hours, setHours] = useState(settings.anomalyWindowHours);

  const save = useMutation({
    mutationFn: (patch: Partial<Settings>) =>
      request("/api/me/settings", { method: "PATCH", body: patch }),
    onSuccess: (_, patch) => {
      void client.invalidateQueries({ queryKey: ["profile"] });
      void client.invalidateQueries({ queryKey: ["budgets"] });
      void client.invalidateQueries({ queryKey: ["dashboard"] });
      // The layout reads showHelp and the theme on the server.
      if ("showHelp" in patch || "theme" in patch) router.refresh();
      toast("Gespeichert");
    },
    onError: (error) => toast(messageOf(error), "error"),
  });

  return (
    <>
      <Section id="display-title" title="Darstellung">
        <Row
          title="Design"
          description="Dunkel ist Standard. Hell oder passend zum Gerät ist möglich."
        >
          <div
            role="radiogroup"
            aria-label="Design"
            className="inline-flex flex-wrap rounded-control border border-line-strong p-1"
          >
            {THEMES.map((option) => (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={theme === option.value}
                tabIndex={theme === option.value ? 0 : -1}
                onKeyDown={(event) => {
                  const step =
                    event.key === "ArrowRight" || event.key === "ArrowDown"
                      ? 1
                      : event.key === "ArrowLeft" || event.key === "ArrowUp"
                        ? -1
                        : 0;
                  if (!step) return;
                  event.preventDefault();
                  const index =
                    (THEMES.findIndex((item) => item.value === theme) + step + THEMES.length) %
                    THEMES.length;
                  const next = THEMES[index]!.value;
                  setTheme(next);
                  applyTheme(next);
                  save.mutate({ theme: next });
                  (
                    event.currentTarget.parentElement?.children[index] as HTMLElement | undefined
                  )?.focus();
                }}
                onClick={() => {
                  setTheme(option.value);
                  applyTheme(option.value);
                  save.mutate({ theme: option.value });
                }}
                className={cn(
                  "min-h-9 rounded-control px-4 text-sm font-semibold transition-colors",
                  theme === option.value
                    ? "bg-primary text-primary-ink"
                    : "text-text-2 hover:text-text",
                )}
              >
                {option.label}
              </button>
            ))}
          </div>
        </Row>
        <div className="border-t border-line pt-3">
          <Switch
            label="Erklärungen anzeigen"
            description="Kurze Hilfetexte zu Begriffen wie Budget oder Prognose"
            checked={showHelp}
            onChange={(value) => {
              setShowHelp(value);
              save.mutate({ showHelp: value });
            }}
          />
        </div>
      </Section>

      <Section id="warnings-title" title="Warnungen">
        <Row
          title={
            <span className="inline-flex items-center gap-2">
              Budget-Warnschwelle <HelpTip term="warnschwelle" />
            </span>
          }
          description="Hinweis, sobald eine Kategorie diesen Wert erreicht"
        >
          <Select
            aria-label="Budget-Warnschwelle"
            className="w-28"
            value={threshold}
            onChange={(event) => {
              const value = Number(event.target.value);
              setThreshold(value);
              save.mutate({ warnThresholdPct: value });
            }}
          >
            {[50, 55, 60, 65, 70, 75, 80, 85, 90, 95, 100].map((value) => (
              <option key={value} value={value}>
                {value} %
              </option>
            ))}
          </Select>
        </Row>
        <div className="border-t border-line pt-3">
          <Switch
            label="Warnung bei ungewöhnlichen Ausgaben"
            description="Hinweis, wenn in kurzer Zeit viele oder hohe Ausgaben erfasst werden"
            checked={anomaly}
            onChange={(value) => {
              setAnomaly(value);
              save.mutate({ anomalyEnabled: value });
            }}
          />
        </div>
        {anomaly && (
          <form
            noValidate
            className="mt-2 grid items-end gap-4 sm:grid-cols-[1fr_1fr_1fr_auto]"
            onSubmit={(event) => {
              event.preventDefault();
              const anomalyCount = Number(count);
              if (typeof minCents !== "number" || minCents < 1000 || minCents > 100000) {
                return toast("Bitte gib einen Betrag zwischen 10 und 1.000 € ein.", "error");
              }
              if (!Number.isInteger(anomalyCount) || anomalyCount < 2 || anomalyCount > 20) {
                return toast("Bitte gib eine Anzahl zwischen 2 und 20 ein.", "error");
              }
              save.mutate({ anomalyMinCents: minCents, anomalyCount, anomalyWindowHours: hours });
            }}
          >
            <Field label="Ausgaben über">
              <MoneyInput value={minCents ?? null} onValueChange={setMinCents} />
            </Field>
            <Field label="Anzahl">
              <Input
                inputMode="numeric"
                className="fig text-right"
                value={count}
                onChange={(event) => setCount(event.target.value)}
              />
            </Field>
            <Field label="innerhalb von">
              <Select value={hours} onChange={(event) => setHours(Number(event.target.value))}>
                <option value={24}>24 Stunden</option>
                <option value={72}>72 Stunden</option>
                <option value={168}>7 Tagen</option>
              </Select>
            </Field>
            <Button type="submit" variant="secondary" loading={save.isPending}>
              Übernehmen
            </Button>
          </form>
        )}
        <p className="mt-3 border-t border-line pt-3 text-[13px] text-muted">
          Hinweise erscheinen nur in der App. E-Mails bekommst du nur zur Kontobestätigung und zum
          Zurücksetzen des Passworts.
        </p>
      </Section>
    </>
  );
}

function PasswordDialog({ onClose }: { onClose: () => void }) {
  const toast = useToast();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [repeat, setRepeat] = useState("");
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [busy, setBusy] = useState(false);

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const found = {
      current: current ? undefined : "Bitte gib dein jetziges Passwort ein.",
      next: next.length >= 12 ? undefined : "Das neue Passwort braucht mindestens 12 Zeichen.",
      repeat: repeat === next ? undefined : "Die beiden Passwörter sind nicht gleich.",
    };
    setErrors(found);
    if (Object.values(found).some(Boolean)) return focusFirstInvalid(form);
    setBusy(true);
    const { error } = await authClient.changePassword({
      currentPassword: current,
      newPassword: next,
      revokeOtherSessions: true,
    });
    setBusy(false);
    if (error) return setErrors({ form: authMessage(error) });
    toast("Passwort geändert. Andere Geräte sind jetzt abgemeldet.");
    onClose();
  };

  return (
    <Dialog open onClose={onClose} title="Passwort ändern">
      <form noValidate onSubmit={onSubmit} className="grid gap-4">
        <Field label="Jetziges Passwort" error={errors.current}>
          <Input
            type="password"
            autoComplete="current-password"
            value={current}
            onChange={(event) => setCurrent(event.target.value)}
          />
        </Field>
        <Field label="Neues Passwort" hint="Mindestens 12 Zeichen" error={errors.next}>
          <Input
            type="password"
            autoComplete="new-password"
            value={next}
            onChange={(event) => setNext(event.target.value)}
          />
        </Field>
        <Field label="Neues Passwort wiederholen" error={errors.repeat}>
          <Input
            type="password"
            autoComplete="new-password"
            value={repeat}
            onChange={(event) => setRepeat(event.target.value)}
          />
        </Field>
        {errors.form && (
          <p role="alert" className="text-sm text-error">
            {errors.form}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-3">
          <Button variant="secondary" onClick={onClose}>
            Abbrechen
          </Button>
          <Button type="submit" loading={busy} loadingLabel="Wird geändert …">
            Passwort ändern
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

function SecuritySection({ email }: { email: string }) {
  const toast = useToast();
  const [changing, setChanging] = useState(false);
  const [sending, setSending] = useState(false);
  const [exporting, setExporting] = useState(false);

  return (
    <Section id="security-title" title="Sicherheit und Daten">
      <Row
        title="Passwort"
        description="Ändern oder einen Link zum Zurücksetzen an deine E-Mail-Adresse schicken"
      >
        <Button variant="secondary" onClick={() => setChanging(true)}>
          Passwort ändern
        </Button>
        <Button
          variant="quiet"
          loading={sending}
          onClick={async () => {
            setSending(true);
            const { error } = await authClient.requestPasswordReset({
              email,
              redirectTo: "/passwort-zuruecksetzen",
            });
            setSending(false);
            if (error) return toast(authMessage(error), "error");
            toast("Wir haben dir einen Link geschickt. Er gilt eine Stunde.");
          }}
        >
          Link zum Zurücksetzen senden
        </Button>
      </Row>
      <Row
        title="Meine Daten exportieren"
        description="Alle Buchungen, Kategorien und Sparziele als Datei, nach DSGVO Art. 20"
      >
        <Button
          variant="secondary"
          loading={exporting}
          loadingLabel="Wird erstellt …"
          onClick={async () => {
            setExporting(true);
            try {
              const response = await fetch("/api/me/export", { method: "POST" });
              if (!response.ok) {
                const payload = (await response.json().catch(() => null)) as {
                  error?: { message?: string };
                } | null;
                throw new Error(
                  payload?.error?.message ??
                    "Der Export hat nicht geklappt. Bitte versuche es noch einmal.",
                );
              }
              const name =
                /filename="([^"]+)"/.exec(response.headers.get("content-disposition") ?? "")?.[1] ??
                "meine-daten.json";
              const url = URL.createObjectURL(await response.blob());
              const link = Object.assign(document.createElement("a"), {
                href: url,
                download: name,
              });
              document.body.append(link);
              link.click();
              link.remove();
              setTimeout(() => URL.revokeObjectURL(url), 1000);
              toast(`${name} wurde heruntergeladen`);
            } catch (error) {
              toast(
                error instanceof Error ? error.message : "Der Export hat nicht geklappt.",
                "error",
              );
            } finally {
              setExporting(false);
            }
          }}
        >
          Datenexport herunterladen
        </Button>
      </Row>
      <Row title="Abmelden" description="Auf diesem Gerät">
        <SignOut className="text-[15px] font-semibold text-text" />
      </Row>
      {changing && <PasswordDialog onClose={() => setChanging(false)} />}
    </Section>
  );
}

function DeleteSection() {
  const router = useRouter();
  const [confirm, setConfirm] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const remove = useMutation({
    mutationFn: () =>
      request("/api/me", { method: "DELETE", body: { confirm, password }, noRedirect: true }),
    onSuccess: () => {
      router.replace("/anmelden?geloescht");
      router.refresh();
    },
    onError: (error) => {
      if (
        error instanceof ApiError &&
        (error.status === 401 || error.status === 403 || error.code === "INVALID_PASSWORD")
      ) {
        return setErrors({ password: error.message });
      }
      setErrors({ form: messageOf(error) });
    },
  });

  return (
    <Section id="delete-title" title="Konto löschen" tone="danger">
      <p className="text-[14.5px] text-text-2">
        Dein Konto und alle Daten werden endgültig gelöscht: Buchungen, Belege, Kategorien, Budgets
        und Sparziele. Das lässt sich nicht rückgängig machen.
      </p>
      <form
        noValidate
        className="mt-3 grid gap-4 sm:grid-cols-2"
        onSubmit={(event) => {
          event.preventDefault();
          const found = {
            confirm: confirm === "LÖSCHEN" ? undefined : "Bitte gib LÖSCHEN in Großbuchstaben ein.",
            password: password ? undefined : "Bitte gib dein Passwort ein.",
          };
          setErrors(found);
          if (Object.values(found).some(Boolean)) return focusFirstInvalid(event.currentTarget);
          remove.mutate();
        }}
      >
        <Field label="Gib zur Bestätigung LÖSCHEN ein" error={errors.confirm}>
          <Input
            placeholder="LÖSCHEN"
            autoComplete="off"
            value={confirm}
            onChange={(event) => setConfirm(event.target.value)}
          />
        </Field>
        <Field label="Dein Passwort" error={errors.password}>
          <Input
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </Field>
        {errors.form && (
          <p role="alert" className="text-sm text-error sm:col-span-2">
            {errors.form}
          </p>
        )}
        <div className="sm:col-span-2">
          <Button
            type="submit"
            variant="danger"
            loading={remove.isPending}
            loadingLabel="Wird gelöscht …"
          >
            Konto endgültig löschen
          </Button>
        </div>
      </form>
    </Section>
  );
}

export function AccountPage() {
  const profile = useQuery({ queryKey: ["profile"], queryFn: () => request<Profile>("/api/me") });
  return (
    <div className="mx-auto flex max-w-[860px] flex-col gap-5 px-4 py-6 sm:px-8 md:py-7">
      <header>
        <p className="text-sm text-text-2">Profil, Darstellung und Sicherheit</p>
        <h1 className="mt-1 text-[clamp(2rem,4vw,3.25rem)] leading-none">Konto</h1>
      </header>
      {profile.isPending ? (
        <div aria-busy="true" className="grid gap-5">
          {[0, 1, 2].map((index) => (
            <div
              key={index}
              className="h-56 animate-pulse rounded-panel bg-panel motion-reduce:animate-none"
            />
          ))}
        </div>
      ) : profile.isError ? (
        <p role="alert" className="text-error">
          {messageOf(profile.error)}
        </p>
      ) : (
        <>
          <ProfileSection profile={profile.data} />
          <SettingsSections settings={profile.data.settings} />
          <SecuritySection email={profile.data.user.email} />
          <DeleteSection />
        </>
      )}
    </div>
  );
}
