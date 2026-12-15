import { useEffect, useState } from "react";
import { signOut } from "@/lib/auth/client";
import {
  createInvite,
  listAdmin,
  removeCadet,
  resetCadetPassword,
  revokeInvite,
  saveSharedAi,
  setCadetDisabled,
} from "@/lib/atlas/server";
import { ShieldCheck, KeyRound, LogOut, Ticket, UsersRound } from "lucide-react";
import { Brand, Card, Field, GhostButton, Notice, PrimaryButton, inputClass } from "./ui";

type Invite = {
  id: string;
  code: string;
  revoked: boolean;
  used_name: string | null;
  used_at: string | null;
};
type Cadet = {
  user_id: string;
  username: string;
  display_name: string;
  disabled: boolean;
};
type Panel = "invites" | "cadets" | "key";

export function AdminApp() {
  const [panel, setPanel] = useState<Panel>("invites");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [invites, setInvites] = useState<Invite[]>([]);
  const [cadets, setCadets] = useState<Cadet[]>([]);
  const [endpoint, setEndpoint] = useState("https://openrouter.ai/api/v1");
  const [model, setModel] = useState("openai/gpt-4o-mini");
  const [apiKey, setApiKey] = useState("");
  const [clearKey, setClearKey] = useState(false);
  const [configured, setConfigured] = useState(false);
  const [hint, setHint] = useState<string | null>(null);
  const [freshCode, setFreshCode] = useState("");
  const [resetFor, setResetFor] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [pendingRemove, setPendingRemove] = useState<string | null>(null);

  async function refresh() {
    const data = await listAdmin();
    setInvites(data.invites);
    setCadets(data.cadets);
    setEndpoint(data.shared.endpoint);
    setModel(data.shared.model);
    setConfigured(data.shared.configured);
    setHint(data.shared.hint);
  }

  useEffect(() => {
    refresh().catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not load"));
  }, []);

  async function run(action: () => Promise<void>) {
    setError("");
    setBusy(true);
    try {
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen">
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4">
          <div className="flex items-center gap-3">
            <Brand />
            <span className="border-l border-border pl-3 text-sm text-muted">Admin</span>
          </div>
          <button type="button" onClick={() => signOut("/admin")} className="icon-button px-2" aria-label="Sign out">
            <LogOut size={18} /><span className="ml-2 hidden text-sm sm:inline">Sign out</span>
          </button>
        </div>
        <nav aria-label="Admin" className="mx-auto flex max-w-5xl gap-2 overflow-x-auto px-3 pb-3">
          {(
            [
              ["invites", "Invites", Ticket],
              ["cadets", "Cadets", UsersRound],
              ["key", "Shared key", KeyRound],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setPanel(id)}
              aria-current={panel === id ? "page" : undefined}
              className="nav-item shrink-0 gap-2 px-2 text-sm sm:px-4"
            >
              <Icon size={17} className="hidden min-[375px]:block" /> {label}
            </button>
          ))}
        </nav>
      </header>
      <main className="mx-auto max-w-5xl space-y-4 px-4 py-6">
        {error ? <Notice>{error}</Notice> : null}
        <section className="panel mission-strip admin-summary">
          <div className="eyebrow"><ShieldCheck size={17} />Admin access</div>
          <h2>{cadets.filter((row) => !row.disabled).length} active · {invites.filter((row) => !row.revoked && !row.used_name).length} unused invites</h2>
          <p>Cadets’ study data stays private.</p>
        </section>

        {panel === "invites" ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h1 className="text-2xl font-semibold tracking-tight">Invite codes</h1>
              <PrimaryButton
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    const created = await createInvite();
                    setFreshCode(created.code);
                    await refresh();
                  })
                }
              >
                Generate code
              </PrimaryButton>
            </div>
            {freshCode ? (
              <Card>
                <div className="text-xs tracking-[0.16em] text-muted uppercase">New code</div>
                <p className="my-3 font-mono text-2xl tracking-widest text-primary sm:text-4xl">{freshCode}</p>
                <GhostButton
                  onClick={() => {
                    void navigator.clipboard?.writeText(freshCode);
                  }}
                >
                  Copy
                </GhostButton>
              </Card>
            ) : null}
            {invites.length === 0 ? <p className="text-sm text-muted">No codes yet.</p> : null}
            {invites.map((invite) => (
              <Card key={invite.id} className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="font-mono text-lg tracking-widest">{invite.code}</div>
                  <p className="text-sm text-muted">
                    {invite.used_name
                      ? `Used by ${invite.used_name}`
                      : invite.revoked
                        ? "Revoked"
                        : "Unused"}
                  </p>
                </div>
                {!invite.used_name && !invite.revoked ? (
                  <GhostButton
                    tone="accent"
                    disabled={busy}
                    onClick={() =>
                      run(async () => {
                        await revokeInvite({ data: invite.id });
                        await refresh();
                      })
                    }
                  >
                    Revoke
                  </GhostButton>
                ) : null}
              </Card>
            ))}
          </div>
        ) : null}

        {panel === "cadets" ? (
          <div className="space-y-4">
            <h1 className="text-2xl font-semibold tracking-tight">Cadets</h1>
            {cadets.length === 0 ? <p className="text-sm text-muted">Nobody has signed up yet.</p> : null}
            {cadets.map((cadet) => (
              <Card key={cadet.user_id} className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-lg text-fg">{cadet.display_name}</div>
                    <p className={cadet.disabled ? "text-sm text-rose" : "text-sm text-mint"}>{cadet.disabled ? "Disabled" : "Active"}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <GhostButton
                      disabled={busy}
                      onClick={() =>
                        run(async () => {
                          await setCadetDisabled({
                            data: { userId: cadet.user_id, disabled: !cadet.disabled },
                          });
                          await refresh();
                        })
                      }
                    >
                      {cadet.disabled ? "Enable" : "Disable"}
                    </GhostButton>
                    <GhostButton
                      onClick={() => {
                        setResetFor(resetFor === cadet.user_id ? null : cadet.user_id);
                        setPassword("");
                        setConfirm("");
                      }}
                    >
                      Set password
                    </GhostButton>
                    <GhostButton
                      tone="accent"
                      onClick={() =>
                        run(async () => {
                          if (pendingRemove !== cadet.user_id) {
                            setPendingRemove(cadet.user_id);
                            return;
                          }
                          const result = await removeCadet({ data: cadet.user_id });
                          if (!result.ok) {
                            setError(result.error);
                            return;
                          }
                          setPendingRemove(null);
                          await refresh();
                        })
                      }
                    >
                      {pendingRemove === cadet.user_id ? "Confirm remove" : "Remove"}
                    </GhostButton>
                  </div>
                </div>
                {resetFor === cadet.user_id ? (
                  <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
                    <input
                      className={inputClass}
                      type="password"
                      placeholder="New password"
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                    />
                    <input
                      className={inputClass}
                      type="password"
                      placeholder="Re-enter password"
                      value={confirm}
                      onChange={(event) => setConfirm(event.target.value)}
                    />
                    <PrimaryButton
                      disabled={busy}
                      onClick={() =>
                        run(async () => {
                          const result = await resetCadetPassword({
                            data: { userId: cadet.user_id, password, confirm },
                          });
                          if (!result.ok) {
                            setError(result.error);
                            return;
                          }
                          setResetFor(null);
                          setPassword("");
                          setConfirm("");
                        })
                      }
                    >
                      Save
                    </PrimaryButton>
                  </div>
                ) : null}
              </Card>
            ))}
          </div>
        ) : null}

        {panel === "key" ? (
          <Card className="space-y-3">
            <h1 className="text-2xl font-semibold tracking-tight">Shared key</h1>
            <p className="text-sm text-muted">
              Cadets never see this key. It is used only when they have not saved their own.
              {configured && hint ? ` Current key ends in ${hint}.` : " No shared key yet."}
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="API endpoint"><input className={inputClass} value={endpoint} onChange={(event) => setEndpoint(event.target.value)} /></Field>
              <Field label="Model"><input className={inputClass} value={model} onChange={(event) => setModel(event.target.value)} /></Field>
            </div>
            <input
              className={inputClass}
              type="password"
              value={apiKey}
              autoComplete="off"
              placeholder={configured ? "Paste a new key to replace it" : "OpenRouter key"}
              onChange={(event) => setApiKey(event.target.value)}
            />
            <label className="flex min-h-11 items-center gap-2 text-sm">
              <input type="checkbox" checked={clearKey} onChange={(event) => setClearKey(event.target.checked)} />
              Clear the shared key
            </label>
            <PrimaryButton
              disabled={busy}
              onClick={() =>
                run(async () => {
                  const result = await saveSharedAi({
                    data: { endpoint, model, apiKey, clearKey },
                  });
                  if (!result.ok) return;
                  setConfigured(result.configured);
                  setHint(result.hint);
                  setApiKey("");
                  setClearKey(false);
                })
              }
            >
              Save
            </PrimaryButton>
          </Card>
        ) : null}
      </main>
    </div>
  );
}
