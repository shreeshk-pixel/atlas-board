import { useEffect, useState, type FormEvent } from "react";
import { createFileRoute, Link, redirect, useNavigate } from "@tanstack/react-router";
import { authClient, rememberSessionToken } from "@/lib/auth/client";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { loginEnabled } from "@/lib/atlas/gate";
import { getAccess, registerCadet, resolveLogin } from "@/lib/atlas/server";
import { ArrowRight, UserRound } from "lucide-react";
import { AccessLayout, PasswordField, Field, Mark, Notice, PrimaryButton, inputClass } from "@/components/atlas/ui";

export const Route = createFileRoute("/login")({
  beforeLoad: () => {
    if (!loginEnabled) throw redirect({ to: "/" });
  },
  component: Login,
});

function Login() {
  const { user, isPending } = useCurrentUserState();
  const navigate = useNavigate();
  const [mode, setMode] = useState<"login" | "create">("login");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [invite, setInvite] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (isPending || !user) return;
    getAccess()
      .then((access) => {
        if (access.kind === "cadet") void navigate({ to: "/" });
        if (access.kind === "admin") void navigate({ to: "/admin" });
      })
      .catch(() => undefined);
  }, [isPending, user, navigate]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      if (mode === "create") {
        const created = await registerCadet({ data: { name, password, confirm, invite } });
        if (!created.ok) {
          setError(created.error);
          return;
        }
        const signed = await authClient.signIn.email({ email: created.email, password });
        if (signed.error) {
          setError(signed.error.message || "Account created, but sign-in failed.");
          return;
        }
        rememberSessionToken(signed.data?.token);
      } else {
        const found = await resolveLogin({ data: { name, portal: "cadet" } });
        if (!found.ok) {
          setError(found.error);
          return;
        }
        const signed = await authClient.signIn.email({ email: found.email, password });
        if (signed.error) {
          setError(signed.error.message || "Wrong password.");
          return;
        }
        rememberSessionToken(signed.data?.token);
      }
      window.location.assign("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign-in failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AccessLayout>
      <form onSubmit={onSubmit} className="access-form">
        <Mark kicker="Cadet access" title={mode === "login" ? "Welcome back" : "Create account"} />
        <p className="text-muted">
          {mode === "login" ? "Log in to your study board." : "Use your invite code to join ATLAS."}
        </p>
        {error ? <Notice>{error}</Notice> : null}
        <Field label="Your name">
          <span className="icon-field">
            <UserRound size={18} />
            <input className={inputClass} placeholder="Enter your name" value={name} onChange={(event) => setName(event.target.value)} autoComplete="username" required />
          </span>
        </Field>
        <PasswordField
          key={mode === "create" ? "create" : "login"}
          label={mode === "create" ? "Create a password" : "Password"}
          create={mode === "create"}
          value={password}
          onChange={setPassword}
        />
        {mode === "create" ? (
          <>
            <PasswordField label="Re-enter your password" create value={confirm} onChange={setConfirm} />
            <Field label="Invite code">
              <input
                className={inputClass}
                placeholder="Enter invite code"
                value={invite}
                onChange={(event) => setInvite(event.target.value.toUpperCase())}
                autoComplete="off"
                required
              />
            </Field>
          </>
        ) : null}
        <PrimaryButton type="submit" disabled={busy}>
          {busy ? "Working…" : mode === "create" ? "Create account" : "Log in"} <ArrowRight size={18} />
        </PrimaryButton>
        <p className="text-center text-sm text-muted">
          {mode === "login" ? "Have an invite?" : "Already have an account?"}{" "}
          <button
            type="button"
            className="font-semibold text-primary hover:underline"
            onClick={() => {
              setMode(mode === "login" ? "create" : "login");
              setError("");
            }}
          >
            {mode === "login" ? "Create account" : "Log in"}
          </button>
        </p>
        <Link to="/admin" className="portal-link">Admin login <ArrowRight size={14} /></Link>
      </form>
    </AccessLayout>
  );
}
