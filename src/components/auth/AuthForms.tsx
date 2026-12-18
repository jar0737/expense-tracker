"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { Field, focusFirstInvalid, Input } from "@/components/ui/Field";
import { Icon } from "@/components/ui/icons";
import { useAdoptPrefilled } from "./adoptPrefilled";
import { authClient, authCode, authMessage } from "@/lib/auth-client";
import { cn } from "@/lib/cn";
import { PASSWORD_MIN_LENGTH } from "@/lib/validation";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PASSWORD_HINT = "Mindestens 12 Zeichen mit Groß- und Kleinbuchstaben und einer Zahl";

/** One style for every text link of these pages. */
const LINK =
  "font-medium text-ok underline decoration-current/40 underline-offset-4 hover:decoration-current";

const RULES = [
  { test: (password: string) => password.length >= PASSWORD_MIN_LENGTH, missing: "12 Zeichen" },
  { test: (password: string) => /\p{Lu}/u.test(password), missing: "ein Großbuchstabe" },
  { test: (password: string) => /\p{Ll}/u.test(password), missing: "ein Kleinbuchstabe" },
  { test: (password: string) => /\d/.test(password), missing: "eine Zahl" },
];

/** The four rules of a strong password, as in the strength bar of the mockup. */
export function passwordRules(password: string): boolean[] {
  return RULES.map((rule) => rule.test(password));
}

/** The rule text under the field: all rules at first, then only what is still missing. */
export function passwordHint(password: string): string {
  if (!password) return PASSWORD_HINT;
  const missing = RULES.filter((rule) => !rule.test(password)).map((rule) => rule.missing);
  if (missing.length === 0) return "Das Passwort ist stark genug.";
  const list =
    missing.length === 1 ? missing[0] : `${missing.slice(0, -1).join(", ")} und ${missing.at(-1)}`;
  return `Es fehlt noch: ${list}.`;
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
        tone === "success" && "border-ok/40 bg-ok/10 text-text",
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

/** Heading of the form: the page's h1. */
function FormHeading({ id, children }: { id: string; children: ReactNode }) {
  return (
    <h1 id={id} className="mt-2 text-[32px] leading-tight">
      {children}
    </h1>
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

/** A password input with a button that shows the password. */
function PasswordInput({
  value,
  onChange,
  autoComplete,
}: {
  value: string;
  onChange: (value: string) => void;
  autoComplete: "current-password" | "new-password";
}) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <Input
        type={visible ? "text" : "password"}
        autoComplete={autoComplete}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="pr-12"
      />
      <button
        type="button"
        aria-label="Passwort anzeigen"
        aria-pressed={visible}
        onClick={() => setVisible((current) => !current)}
        className="absolute top-1/2 right-0.5 inline-flex size-11 -translate-y-1/2 items-center justify-center rounded-control text-muted hover:text-text"
      >
        <Icon name={visible ? "eyeOff" : "eye"} size={19} />
      </button>
    </div>
  );
}

/** The strength bar of the mockup with the rule text; red while the password is refused. */
function PasswordStrength({ password, refused }: { password: string; refused: boolean }) {
  const met = passwordRules(password).filter(Boolean).length;
  return (
    <span className="flex flex-col gap-1.5 pt-0.5">
      <span aria-hidden="true" className="grid grid-cols-4 gap-1">
        {[0, 1, 2, 3].map((index) => (
          <span
            key={index}
            className={cn(
              "h-1 rounded-full transition-colors duration-200",
              index < met ? "bg-ok" : "bg-line-strong",
            )}
          />
        ))}
      </span>
      <span className={cn("flex items-start gap-1.5", refused ? "text-error" : "text-muted")}>
        {refused && <Icon name="warn" size={15} className="mt-0.5 shrink-0" />}
        {passwordHint(password)}
      </span>
    </span>
  );
}

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const form = useRef<HTMLFormElement>(null);
  useAdoptPrefilled(form);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<{ email?: string; password?: string; form?: string }>({});
  const [unverified, setUnverified] = useState(false);
  const [busy, setBusy] = useState(false);

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    const next = {
      email: EMAIL.test(email.trim()) ? undefined : "Bitte gib deine E-Mail-Adresse ein.",
      password: password ? undefined : "Bitte gib dein Passwort ein.",
    };
    setErrors(next);
    setUnverified(false);
    if (next.email || next.password) {
      focusFirstInvalid(form.current);
      return;
    }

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
      ref={form}
      noValidate
      onSubmit={onSubmit}
      aria-labelledby="login-heading"
      className="flex flex-col gap-[18px]"
    >
      <AuthTabs active="login" />
      <FormHeading id="login-heading">Willkommen zurück</FormHeading>
      {params.get("bestaetigt") !== null && (
        <Notice tone="success">
          Deine E-Mail-Adresse ist bestätigt. Du kannst dich jetzt anmelden.
        </Notice>
      )}
      {params.get("geloescht") !== null && (
        <Notice tone="success">Dein Konto wurde gelöscht.</Notice>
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
              className={LINK}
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
          onChange={(event) => {
            setEmail(event.target.value);
            setErrors((current) => ({ ...current, email: undefined }));
          }}
        />
      </Field>
      <Field
        label="Passwort"
        error={errors.password}
        aside={
          <Link href="/passwort-vergessen" className={LINK}>
            Passwort vergessen?
          </Link>
        }
      >
        <PasswordInput
          autoComplete="current-password"
          value={password}
          onChange={(value) => {
            setPassword(value);
            setErrors((current) => ({ ...current, password: undefined }));
          }}
        />
      </Field>
      <Button type="submit" size="lg" loading={busy} loadingLabel="Wird angemeldet …">
        Anmelden
      </Button>
      <p className="text-center text-sm text-text-2">
        Noch kein Konto? Wechsle oben zu{" "}
        <Link href="/registrieren" className={LINK}>
          Registrieren
        </Link>
        .
      </p>
    </form>
  );
}

type RegisterKey = "firstName" | "email" | "password" | "repeat" | "accepted";

export function RegisterForm() {
  const router = useRouter();
  // The start page hands over the address typed there.
  const params = useSearchParams();
  const form = useRef<HTMLFormElement>(null);
  useAdoptPrefilled(form);
  const [values, setValues] = useState({
    firstName: "",
    email: params.get("email") ?? "",
    password: "",
    repeat: "",
    accepted: false,
  });
  const [errors, setErrors] = useState<Partial<Record<RegisterKey | "form", string>>>({});
  const [busy, setBusy] = useState(false);
  const set = <K extends RegisterKey>(key: K, value: (typeof values)[K]) => {
    setValues((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
  };

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    const email = values.email.trim();
    const next = {
      firstName: values.firstName.trim() ? undefined : "Bitte gib deinen Vornamen ein.",
      email: EMAIL.test(email) ? undefined : "Bitte gib eine gültige E-Mail-Adresse ein.",
      password: passwordRules(values.password).every(Boolean) ? undefined : "refused",
      repeat:
        values.repeat === values.password ? undefined : "Die beiden Passwörter sind nicht gleich.",
      accepted: values.accepted
        ? undefined
        : "Bitte stimme zu, damit wir dein Konto anlegen können.",
    };
    setErrors(next);
    if (Object.values(next).some(Boolean)) {
      focusFirstInvalid(form.current);
      return;
    }

    setBusy(true);
    const { error } = await authClient.signUp.email({
      name: values.firstName.trim(),
      email,
      password: values.password,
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
      ref={form}
      noValidate
      onSubmit={onSubmit}
      aria-labelledby="register-heading"
      className="flex flex-col gap-[18px]"
    >
      <AuthTabs active="register" />
      <FormHeading id="register-heading">Konto erstellen</FormHeading>
      {errors.form && <Notice tone="error">{errors.form}</Notice>}
      <Field label="Vorname" error={errors.firstName} hint="So sprechen wir dich in der App an.">
        <Input
          autoComplete="given-name"
          placeholder="Dein Vorname"
          value={values.firstName}
          onChange={(event) => set("firstName", event.target.value)}
        />
      </Field>
      <Field label="E-Mail" error={errors.email}>
        <Input
          type="email"
          autoComplete="email"
          placeholder="name@beispiel.de"
          value={values.email}
          onChange={(event) => set("email", event.target.value)}
        />
      </Field>
      <Field
        label="Passwort"
        invalid={Boolean(errors.password)}
        hint={<PasswordStrength password={values.password} refused={Boolean(errors.password)} />}
      >
        <PasswordInput
          autoComplete="new-password"
          value={values.password}
          onChange={(value) => set("password", value)}
        />
      </Field>
      <Field label="Passwort wiederholen" error={errors.repeat}>
        <PasswordInput
          autoComplete="new-password"
          value={values.repeat}
          onChange={(value) => set("repeat", value)}
        />
      </Field>
      <div className="grid gap-1.5">
        <label className="flex min-h-11 items-start gap-2.5 text-sm leading-snug text-text-2">
          <input
            type="checkbox"
            checked={values.accepted}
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
      <Button type="submit" size="lg" loading={busy} loadingLabel="Konto wird erstellt …">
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
  const form = useRef<HTMLFormElement>(null);
  useAdoptPrefilled(form);
  const known = params.get("email") ?? "";
  const [email, setEmail] = useState(known);
  const [state, setState] = useState<"idle" | "busy" | "sent" | "error">("idle");
  const [error, setError] = useState("");

  const resend = async (event: FormEvent) => {
    event.preventDefault();
    if (state === "busy") return;
    if (!EMAIL.test(email.trim())) {
      setError("Bitte gib deine E-Mail-Adresse ein.");
      focusFirstInvalid(form.current);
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
    <form ref={form} noValidate onSubmit={resend} className="flex flex-col gap-[18px]">
      <FormHeading id="verify-heading">E-Mail bestätigen</FormHeading>
      {known ? (
        <p className="text-text-2">
          {params.get("neu") !== null
            ? "Wir haben dir eine Bestätigungsmail geschickt an "
            : "Dein Konto ist noch nicht bestätigt. Die Bestätigungsmail ging an "}
          <strong className="font-semibold break-all text-text">{known}</strong>. Öffne den Link
          darin, danach kannst du dich anmelden.
        </p>
      ) : (
        <p className="text-text-2">
          Dein Konto ist noch nicht bestätigt. Gib deine Adresse ein, dann schicken wir dir den
          Bestätigungslink noch einmal.
        </p>
      )}
      <Field
        label="E-Mail"
        error={error || null}
        hint="Keine Mail bekommen? Schau auch im Spam-Ordner nach."
      >
        <Input
          type="email"
          autoComplete="email"
          placeholder="name@beispiel.de"
          value={email}
          onChange={(event) => {
            setEmail(event.target.value);
            setError("");
          }}
        />
      </Field>
      {state === "sent" && (
        <Notice tone="success">Wir haben die Mail noch einmal geschickt.</Notice>
      )}
      <Button
        type="submit"
        variant="secondary"
        size="lg"
        loading={state === "busy"}
        loadingLabel="Wird gesendet …"
      >
        Mail erneut senden
      </Button>
      <Link href="/anmelden" className={cn(LINK, "self-center text-sm")}>
        Zur Anmeldung
      </Link>
    </form>
  );
}

export function ForgotPasswordForm() {
  const form = useRef<HTMLFormElement>(null);
  useAdoptPrefilled(form);
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "sent">("idle");

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (state === "busy") return;
    if (!EMAIL.test(email.trim())) {
      setError("Bitte gib deine E-Mail-Adresse ein.");
      focusFirstInvalid(form.current);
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
    <form ref={form} noValidate onSubmit={onSubmit} className="flex flex-col gap-[18px]">
      <FormHeading id="forgot-heading">Passwort vergessen</FormHeading>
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
              onChange={(event) => {
                setEmail(event.target.value);
                setError("");
              }}
            />
          </Field>
          <Button type="submit" size="lg" loading={state === "busy"} loadingLabel="Wird gesendet …">
            Link schicken
          </Button>
        </>
      )}
      <Link href="/anmelden" className={cn(LINK, "self-center text-sm")}>
        Zur Anmeldung
      </Link>
    </form>
  );
}

export function ResetPasswordForm() {
  const router = useRouter();
  const params = useSearchParams();
  const form = useRef<HTMLFormElement>(null);
  useAdoptPrefilled(form);
  const token = params.get("token");
  const [password, setPassword] = useState("");
  const [repeat, setRepeat] = useState("");
  const [errors, setErrors] = useState<{ password?: string; repeat?: string; form?: string }>({});
  const [busy, setBusy] = useState(false);
  const invalid = !token || params.get("error") !== null;

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    const next = {
      password: passwordRules(password).every(Boolean) ? undefined : "refused",
      repeat: repeat === password ? undefined : "Die beiden Passwörter sind nicht gleich.",
    };
    setErrors(next);
    if (next.password || next.repeat || !token) {
      focusFirstInvalid(form.current);
      return;
    }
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
        <FormHeading id="reset-heading">Neues Passwort</FormHeading>
        <Notice tone="error">
          Der Link ist ungültig oder abgelaufen. Bitte fordere einen neuen an.
        </Notice>
        <Link href="/passwort-vergessen" className={cn(LINK, "self-center text-sm")}>
          Neuen Link anfordern
        </Link>
      </div>
    );
  }

  return (
    <form ref={form} noValidate onSubmit={onSubmit} className="flex flex-col gap-[18px]">
      <FormHeading id="reset-heading">Neues Passwort</FormHeading>
      <p className="text-text-2">
        Danach meldest du dich mit dem neuen Passwort an. Alle anderen Geräte werden abgemeldet.
      </p>
      {errors.form && <Notice tone="error">{errors.form}</Notice>}
      <Field
        label="Neues Passwort"
        invalid={Boolean(errors.password)}
        hint={<PasswordStrength password={password} refused={Boolean(errors.password)} />}
      >
        <PasswordInput
          autoComplete="new-password"
          value={password}
          onChange={(value) => {
            setPassword(value);
            setErrors((current) => ({ ...current, password: undefined }));
          }}
        />
      </Field>
      <Field label="Passwort wiederholen" error={errors.repeat}>
        <PasswordInput
          autoComplete="new-password"
          value={repeat}
          onChange={(value) => {
            setRepeat(value);
            setErrors((current) => ({ ...current, repeat: undefined }));
          }}
        />
      </Field>
      <Button type="submit" size="lg" loading={busy} loadingLabel="Wird gespeichert …">
        Passwort speichern
      </Button>
    </form>
  );
}
