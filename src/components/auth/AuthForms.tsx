"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/Field";
import { Icon } from "@/components/ui/icons";
import { authClient, authCode, authMessage } from "@/lib/auth-client";
import { cn } from "@/lib/cn";
import { PASSWORD_MIN_LENGTH } from "@/lib/validation";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PASSWORD_HINT = "Mindestens 12 Zeichen mit Groß- und Kleinbuchstaben und einer Zahl";

/** The four rules of a strong password, as in the strength bar of the mockup. */
export function passwordRules(password: string): boolean[] {
  return [
    password.length >= PASSWORD_MIN_LENGTH,
    /\p{Lu}/u.test(password),
    /\p{Ll}/u.test(password),
    /\d/.test(password),
  ];
}

/** Only a path inside the app may follow the login; anything else goes to the overview. */
export function safeNext(next: string | null): string {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : "/uebersicht";
}

function Notice({
  tone = "info",
  children,
}: {
  tone?: "info" | "error" | "success";
  children: ReactNode;
}) {
  return (
    <p
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "flex items-start gap-2.5 rounded-cell border px-3.5 py-3 text-[14px] leading-snug",
        tone === "error" && "border-error/40 bg-over-wash text-text",
        tone === "info" && "border-line-strong bg-raised text-text-2",
        tone === "success" && "border-primary/40 bg-primary/10 text-text",
      )}
    >
      <Icon
        name={tone === "error" ? "warn" : tone === "success" ? "check" : "info"}
        size={17}
        className={cn(
          "mt-px shrink-0",
          tone === "error" ? "text-error" : tone === "success" ? "text-ok" : "text-text-2",
        )}
      />
      <span>{children}</span>
    </p>
  );
}

/** Switch between login and registration, as the two tabs of the mockup. */
function AuthTabs({ active }: { active: "login" | "register" }) {
  const tabs = [
    { key: "login", label: "Anmelden", href: "/anmelden" },
    { key: "register", label: "Registrieren", href: "/registrieren" },
  ] as const;
  return (
    <nav
      aria-label="Anmelden oder registrieren"
      className="grid grid-cols-2 rounded-control border border-line-strong p-1"
    >
      {tabs.map((tab) => (
        <Link
          key={tab.key}
          href={tab.href}
          aria-current={tab.key === active ? "page" : undefined}
          className={cn(
            "flex min-h-11 items-center justify-center rounded-control text-sm font-semibold transition-colors duration-150",
            tab.key === active
              ? "bg-primary text-primary-ink"
              : "text-text-2 hover:bg-raised hover:text-text",
          )}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<{ email?: string; password?: string; form?: string }>({});
  const [unverified, setUnverified] = useState(false);
  const [busy, setBusy] = useState(false);

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const next = {
      email: EMAIL.test(email.trim()) ? undefined : "Bitte gib deine E-Mail-Adresse ein.",
      password: password ? undefined : "Bitte gib dein Passwort ein.",
    };
    setErrors(next);
    setUnverified(false);
    if (next.email || next.password) return;

    setBusy(true);
    const { error } = await authClient.signIn.email({ email: email.trim(), password });
    if (error) {
      setBusy(false);
      if (authCode(error) === "EMAIL_NOT_VERIFIED") setUnverified(true);
      setErrors({ form: authMessage(error) });
      return;
    }
    router.replace(safeNext(params.get("weiter")));
    router.refresh();
  };

  return (
    <form
      noValidate
      onSubmit={onSubmit}
      aria-labelledby="login-heading"
      className="flex flex-col gap-[18px]"
    >
      <AuthTabs active="login" />
      <h2 id="login-heading" className="mt-2 text-[32px]">
        Willkommen zurück
      </h2>
      {params.get("bestaetigt") !== null && (
        <Notice tone="success">
          Deine E-Mail-Adresse ist bestätigt. Du kannst dich jetzt anmelden.
        </Notice>
      )}
      {params.get("zurueckgesetzt") !== null && (
        <Notice tone="success">
          Dein Passwort ist geändert. Melde dich mit dem neuen Passwort an.
        </Notice>
      )}
      {errors.form && (
        <Notice tone="error">
          {errors.form}{" "}
          {unverified && (
            <Link
              href={`/email-bestaetigen?email=${encodeURIComponent(email.trim())}`}
              className="font-semibold underline"
            >
              Mail erneut senden
            </Link>
          )}
        </Notice>
      )}
      <Field label="E-Mail" error={errors.email}>
        <Input
          type="email"
          autoComplete="email"
          placeholder="name@beispiel.de"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
      </Field>
      <Field
        label="Passwort"
        error={errors.password}
        aside={
          <Link href="/passwort-vergessen" className="text-primary hover:underline">
            Passwort vergessen?
          </Link>
        }
      >
        <Input
          type="password"
          autoComplete="current-password"
          placeholder="Passwort"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
      </Field>
      <Button type="submit" size="lg" loading={busy}>
        Anmelden
      </Button>
      <p className="text-center text-sm text-muted">
        Noch kein Konto? Wechsle oben zu Registrieren.
      </p>
    </form>
  );
}

function PasswordStrength({ password }: { password: string }) {
  const met = passwordRules(password).filter(Boolean).length;
  return (
    <div className="flex flex-col gap-1.5">
      <div aria-hidden="true" className="grid grid-cols-4 gap-1">
        {[0, 1, 2, 3].map((index) => (
          <span
            key={index}
            className={cn(
              "h-1 rounded-full transition-colors duration-200",
              index < met ? "bg-primary" : "bg-line-strong",
            )}
          />
        ))}
      </div>
      <span className="text-[12.5px] text-muted">
        {PASSWORD_HINT}
        <span className="sr-only">, {met} von 4 erfüllt</span>
      </span>
    </div>
  );
}

export function RegisterForm() {
  const router = useRouter();
  const [form, setForm] = useState({
    firstName: "",
    email: "",
    password: "",
    repeat: "",
    accepted: false,
  });
  const [errors, setErrors] = useState<Partial<Record<keyof typeof form | "form", string>>>({});
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) =>
    setForm((current) => ({ ...current, [key]: value }));

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const email = form.email.trim();
    const next = {
      firstName: form.firstName.trim() ? undefined : "Bitte gib deinen Vornamen ein.",
      email: EMAIL.test(email) ? undefined : "Bitte gib eine gültige E-Mail-Adresse ein.",
      password: passwordRules(form.password).every(Boolean) ? undefined : `${PASSWORD_HINT}.`,
      repeat:
        form.repeat === form.password ? undefined : "Die beiden Passwörter sind nicht gleich.",
      accepted: form.accepted ? undefined : "Bitte stimme zu, damit wir dein Konto anlegen können.",
    };
    setErrors(next);
    if (Object.values(next).some(Boolean)) return;

    setBusy(true);
    const { error } = await authClient.signUp.email({
      name: form.firstName.trim(),
      email,
      password: form.password,
      callbackURL: "/anmelden?bestaetigt",
    });
    if (error) {
      setBusy(false);
      setErrors({ form: authMessage(error) });
      return;
    }
    router.push(`/email-bestaetigen?email=${encodeURIComponent(email)}&neu`);
  };

  return (
    <form
      noValidate
      onSubmit={onSubmit}
      aria-labelledby="register-heading"
      className="flex flex-col gap-[18px]"
    >
      <AuthTabs active="register" />
      <h2 id="register-heading" className="mt-2 text-[32px]">
        Konto erstellen
      </h2>
      {errors.form && <Notice tone="error">{errors.form}</Notice>}
      <Field label="Vorname" error={errors.firstName}>
        <Input
          autoComplete="given-name"
          placeholder="Dein Vorname"
          value={form.firstName}
          onChange={(event) => set("firstName", event.target.value)}
        />
      </Field>
      <Field label="E-Mail" error={errors.email}>
        <Input
          type="email"
          autoComplete="email"
          placeholder="name@beispiel.de"
          value={form.email}
          onChange={(event) => set("email", event.target.value)}
        />
      </Field>
      <Field label="Passwort" error={errors.password}>
        <Input
          type="password"
          autoComplete="new-password"
          placeholder="Passwort"
          value={form.password}
          onChange={(event) => set("password", event.target.value)}
        />
      </Field>
      <PasswordStrength password={form.password} />
      <Field label="Passwort wiederholen" error={errors.repeat}>
        <Input
          type="password"
          autoComplete="new-password"
          placeholder="Passwort"
          value={form.repeat}
          onChange={(event) => set("repeat", event.target.value)}
        />
      </Field>
      <div className="grid gap-1.5">
        <label className="flex min-h-11 items-start gap-2.5 text-sm leading-snug text-text-2">
          <input
            type="checkbox"
            checked={form.accepted}
            onChange={(event) => set("accepted", event.target.checked)}
            aria-invalid={Boolean(errors.accepted) || undefined}
            aria-describedby={errors.accepted ? "accept-error" : undefined}
            className="mt-0.5 size-[18px] shrink-0 accent-[var(--primary)]"
          />
          <span>Ich akzeptiere die Datenschutzerklärung und die Nutzungsbedingungen.</span>
        </label>
        {errors.accepted && (
          <p id="accept-error" className="flex items-start gap-1.5 text-[13px] text-error">
            <Icon name="warn" size={15} className="mt-0.5 shrink-0" />
            {errors.accepted}
          </p>
        )}
      </div>
      <Button type="submit" size="lg" loading={busy}>
        Konto erstellen
      </Button>
      <Notice>
        Danach bekommst du eine Bestätigungsmail. Dein Konto ist aktiv, sobald du den Link darin
        öffnest.
      </Notice>
    </form>
  );
}

export function VerifyEmailNotice() {
  const params = useSearchParams();
  const [email, setEmail] = useState(params.get("email") ?? "");
  const [state, setState] = useState<"idle" | "busy" | "sent" | "error">("idle");
  const [error, setError] = useState("");

  const resend = async (event: FormEvent) => {
    event.preventDefault();
    if (!EMAIL.test(email.trim())) {
      setError("Bitte gib deine E-Mail-Adresse ein.");
      return;
    }
    setError("");
    setState("busy");
    const result = await authClient.sendVerificationEmail({
      email: email.trim(),
      callbackURL: "/anmelden?bestaetigt",
    });
    if (result.error) {
      setState("error");
      setError(authMessage(result.error));
      return;
    }
    setState("sent");
  };

  return (
    <form noValidate onSubmit={resend} className="flex flex-col gap-[18px]">
      <h2 className="text-[32px]">E-Mail bestätigen</h2>
      <p className="text-text-2">
        {params.get("neu") !== null
          ? "Wir haben dir eine Bestätigungsmail geschickt"
          : "Dein Konto ist noch nicht bestätigt"}
        {email ? (
          <>
            {" "}
            an <strong className="font-semibold text-text">{email}</strong>
          </>
        ) : null}
        . Öffne den Link darin, danach kannst du dich anmelden.
      </p>
      <Field
        label="E-Mail"
        error={error || null}
        hint="Keine Mail bekommen? Schau auch im Spam-Ordner nach."
      >
        <Input
          type="email"
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
      </Field>
      {state === "sent" && (
        <Notice tone="success">Wir haben die Mail noch einmal geschickt.</Notice>
      )}
      <Button type="submit" variant="secondary" size="lg" loading={state === "busy"}>
        Mail erneut senden
      </Button>
      <Link
        href="/anmelden"
        className="text-center text-sm text-text-2 underline underline-offset-4 hover:text-text"
      >
        Zur Anmeldung
      </Link>
    </form>
  );
}

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "sent">("idle");

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!EMAIL.test(email.trim())) {
      setError("Bitte gib deine E-Mail-Adresse ein.");
      return;
    }
    setError("");
    setState("busy");
    const result = await authClient.requestPasswordReset({
      email: email.trim(),
      redirectTo: "/passwort-zuruecksetzen",
    });
    if (result.error) {
      setState("idle");
      setError(authMessage(result.error));
      return;
    }
    setState("sent");
  };

  return (
    <form noValidate onSubmit={onSubmit} className="flex flex-col gap-[18px]">
      <h2 className="text-[32px]">Passwort vergessen</h2>
      <p className="text-text-2">
        Gib deine E-Mail-Adresse ein. Wir schicken dir einen Link, mit dem du ein neues Passwort
        festlegst.
      </p>
      {state === "sent" ? (
        // The same answer for every address, so nobody can find out who has an account.
        <Notice tone="success">
          Wenn es ein Konto mit dieser Adresse gibt, ist die Mail unterwegs. Der Link gilt eine
          Stunde.
        </Notice>
      ) : (
        <>
          <Field label="E-Mail" error={error || null}>
            <Input
              type="email"
              autoComplete="email"
              placeholder="name@beispiel.de"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </Field>
          <Button type="submit" size="lg" loading={state === "busy"}>
            Link schicken
          </Button>
        </>
      )}
      <Link
        href="/anmelden"
        className="text-center text-sm text-text-2 underline underline-offset-4 hover:text-text"
      >
        Zur Anmeldung
      </Link>
    </form>
  );
}

export function ResetPasswordForm() {
  const router = useRouter();
  const params = useSearchParams();
  const token = params.get("token");
  const [password, setPassword] = useState("");
  const [repeat, setRepeat] = useState("");
  const [errors, setErrors] = useState<{ password?: string; repeat?: string; form?: string }>({});
  const [busy, setBusy] = useState(false);
  const invalid = !token || params.get("error") !== null;

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const next = {
      password: passwordRules(password).every(Boolean) ? undefined : `${PASSWORD_HINT}.`,
      repeat: repeat === password ? undefined : "Die beiden Passwörter sind nicht gleich.",
    };
    setErrors(next);
    if (next.password || next.repeat || !token) return;
    setBusy(true);
    const { error } = await authClient.resetPassword({ newPassword: password, token });
    if (error) {
      setBusy(false);
      setErrors({ form: authMessage(error) });
      return;
    }
    router.replace("/anmelden?zurueckgesetzt");
  };

  if (invalid) {
    return (
      <div className="flex flex-col gap-[18px]">
        <h2 className="text-[32px]">Neues Passwort</h2>
        <Notice tone="error">
          Der Link ist ungültig oder abgelaufen. Bitte fordere einen neuen an.
        </Notice>
        <Link
          href="/passwort-vergessen"
          className="text-center text-sm font-semibold text-primary hover:underline"
        >
          Neuen Link anfordern
        </Link>
      </div>
    );
  }

  return (
    <form noValidate onSubmit={onSubmit} className="flex flex-col gap-[18px]">
      <h2 className="text-[32px]">Neues Passwort</h2>
      <p className="text-text-2">
        Danach meldest du dich mit dem neuen Passwort an. Alle anderen Geräte werden abgemeldet.
      </p>
      {errors.form && <Notice tone="error">{errors.form}</Notice>}
      <Field label="Neues Passwort" error={errors.password}>
        <Input
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
      </Field>
      <PasswordStrength password={password} />
      <Field label="Passwort wiederholen" error={errors.repeat}>
        <Input
          type="password"
          autoComplete="new-password"
          value={repeat}
          onChange={(event) => setRepeat(event.target.value)}
        />
      </Field>
      <Button type="submit" size="lg" loading={busy}>
        Passwort speichern
      </Button>
    </form>
  );
}
