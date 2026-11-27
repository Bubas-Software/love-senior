"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import type { Role } from "@/lib/auth";
import type { CoordinatorAccount } from "@/lib/data";

type ExistingAccount = {
  id: string;
  name: string;
  email: string;
  active: boolean;
  roles: Role[];
};

const roleLabels: Record<Role, string> = {
  admin: "Admin",
  coordenador_operacional: "Coordenação",
  familia: "Família",
  cuidador: "Cuidador",
};

const inputClass = "input";

export function CoordinatorAccessManager({ initialAccounts }: { initialAccounts: CoordinatorAccount[] }) {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [existingAccount, setExistingAccount] = useState<ExistingAccount | null>(null);
  const [pendingRemoveId, setPendingRemoveId] = useState<string | null>(null);

  async function checkEmail(email: string): Promise<ExistingAccount | null> {
    const response = await fetch("/api/admin/coordenadores", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "check_email", email }),
    });
    const result = await response.json().catch(() => null) as {
      exists?: boolean;
      account?: ExistingAccount;
      error?: string;
    } | null;
    if (!response.ok) throw new Error(result?.error || "Não foi possível verificar o e-mail.");
    return result?.exists && result.account ? result.account : null;
  }

  async function createAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const email = String(data.get("email") || "").trim().toLowerCase();
    setSaving(true);
    setError("");
    setMessage("");
    setExistingAccount(null);
    try {
      const found = await checkEmail(email);
      if (found) {
        setExistingAccount(found);
        return;
      }

      const response = await fetch("/api/admin/coordenadores", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: data.get("name"),
          email,
          password: data.get("password"),
          active: data.get("active") === "on",
        }),
      });
      const result = await response.json().catch(() => null) as {
        account?: ExistingAccount;
        error?: string;
        code?: string;
      } | null;
      if (response.status === 409 && result?.code === "account_exists" && result.account) {
        setExistingAccount(result.account);
        return;
      }
      if (!response.ok) throw new Error(result?.error || "Não foi possível criar o acesso.");
      form.reset();
      setMessage("A conta de coordenação foi criada.");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível criar o acesso.");
    } finally {
      setSaving(false);
    }
  }

  async function checkExistingAccount(form: HTMLFormElement) {
    const data = new FormData(form);
    const email = String(data.get("email") || "").trim().toLowerCase();
    if (!email) {
      setError("Informe o e-mail que deseja verificar.");
      return;
    }
    setSaving(true);
    setError("");
    setMessage("");
    setExistingAccount(null);
    try {
      const found = await checkEmail(email);
      if (found) setExistingAccount(found);
      else setMessage("Nenhuma conta foi encontrada. Preencha o nome e a senha inicial para criar um novo acesso.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível verificar o e-mail.");
    } finally {
      setSaving(false);
    }
  }

  async function addCoordinatorToExistingAccount() {
    if (!existingAccount) return;
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/admin/coordenadores", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "grant_existing", userId: existingAccount.id, confirmed: true }),
      });
      const result = await response.json().catch(() => null) as { error?: string } | null;
      if (!response.ok) throw new Error(result?.error || "Não foi possível adicionar o acesso.");
      setExistingAccount(null);
      setMessage("Perfil de coordenação adicionado. O acesso atual e os dados da conta foram preservados.");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível adicionar o acesso.");
    } finally {
      setSaving(false);
    }
  }

  async function updateAccount(account: CoordinatorAccount, form: HTMLFormElement) {
    const data = new FormData(form);
    setBusyId(account.id);
    setError("");
    setMessage("");
    try {
      const response = await fetch(`/api/admin/coordenadores/${encodeURIComponent(account.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: data.get("name"),
          email: data.get("email"),
          password: data.get("password") || undefined,
          ...(account.profileActive ? { active: data.get("active") === "on" } : {}),
        }),
      });
      const result = await response.json().catch(() => null) as { error?: string } | null;
      if (!response.ok) throw new Error(result?.error || "Não foi possível salvar as alterações.");
      setMessage("A conta foi atualizada.");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível salvar as alterações.");
    } finally {
      setBusyId(null);
    }
  }

  async function removeCoordinatorAccess(account: CoordinatorAccount) {
    setBusyId(account.id);
    setError("");
    setMessage("");
    try {
      const response = await fetch(`/api/admin/coordenadores/${encodeURIComponent(account.id)}`, {
        method: "DELETE",
      });
      const result = await response.json().catch(() => null) as { error?: string } | null;
      if (!response.ok) throw new Error(result?.error || "Não foi possível remover o acesso de Coordenação.");
      setPendingRemoveId(null);
      setMessage(`Acesso de Coordenação removido de ${account.name}; a conta e os demais perfis foram preservados.`);
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível remover o acesso de Coordenação.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <form onSubmit={(event) => void createAccount(event)} className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6">
        <h3 className="font-semibold text-[var(--foreground)]">Criar acesso operacional</h3>
        <p className="mt-1 text-sm leading-6 text-[var(--muted)]">
          Se o e-mail já estiver cadastrado, você poderá adicionar Coordenação à mesma conta sem substituir o perfil atual.
        </p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field label="Nome"><input className={inputClass} name="name" required minLength={2} maxLength={100} disabled={saving} /></Field>
          <Field label="E-mail"><input className={inputClass} name="email" type="email" required autoComplete="email" disabled={saving} /></Field>
          <Field label="Senha inicial"><input className={inputClass} name="password" type="password" required minLength={12} maxLength={128} autoComplete="new-password" disabled={saving} /></Field>
          <label className="flex min-h-11 items-center gap-2 self-end text-sm text-[var(--foreground)]">
            <input type="checkbox" name="active" defaultChecked className="h-4 w-4 accent-[var(--brand)]" disabled={saving} /> Conta ativa
          </label>
        </div>
        <div className="mt-5 flex flex-wrap gap-3">
          <button type="button" onClick={(event) => void checkExistingAccount(event.currentTarget.form!)} disabled={saving} className="min-h-11 rounded-lg border border-[var(--border-strong)] px-4 text-sm font-semibold text-[var(--foreground)] disabled:opacity-60">
            {saving ? "Verificando…" : "Verificar e-mail"}
          </button>
          <button type="submit" disabled={saving} className="min-h-11 rounded-lg bg-[var(--brand)] px-5 text-sm font-semibold text-white disabled:opacity-60">
            {saving ? "Processando…" : "Criar acesso"}
          </button>
        </div>
      </form>

      {existingAccount && (
        <section className="rounded-2xl border border-[var(--accent)] bg-[var(--brand-light)] p-5 sm:p-6" role="status">
          <h3 className="font-semibold text-[var(--brand-deep)]">Conta já cadastrada</h3>
          <p className="mt-2 text-sm leading-6 text-[var(--foreground)]">
            <strong>{existingAccount.name}</strong> ({existingAccount.email}) já tem acesso de {existingAccount.roles.map((role) => roleLabels[role]).join(", ") || "usuário"}.
          </p>
          <p className="mt-2 text-sm leading-6 text-[var(--muted)]">
            Adicionar Coordenação vincula um novo perfil à mesma conta. O acesso atual, a senha e os registros existentes serão preservados. Na próxima entrada, a pessoa escolherá o perfil desta sessão.
          </p>
          {!existingAccount.active ? (
            <p className="mt-3 text-sm font-semibold text-[var(--status-critical)]">Esta conta está inativa. Reative-a antes de adicionar outro acesso.</p>
          ) : existingAccount.roles.includes("admin") ? (
            <p className="mt-3 text-sm font-semibold text-[var(--status-critical)]">O perfil Admin não pode ser combinado com outros acessos.</p>
          ) : (
            <div className="mt-4 flex flex-wrap gap-3">
              <button type="button" onClick={() => void addCoordinatorToExistingAccount()} disabled={saving || existingAccount.roles.includes("coordenador_operacional")} className="min-h-11 rounded-lg bg-[var(--brand)] px-4 text-sm font-semibold text-white disabled:opacity-60">
                {saving ? "Salvando…" : existingAccount.roles.includes("coordenador_operacional") ? "Coordenação já vinculada" : "Confirmar e adicionar Coordenação"}
              </button>
              <button type="button" onClick={() => setExistingAccount(null)} disabled={saving} className="min-h-11 rounded-lg border border-[var(--border-strong)] px-4 text-sm font-semibold text-[var(--foreground)] disabled:opacity-60">Cancelar</button>
            </div>
          )}
        </section>
      )}

      {message && <p role="status" className="text-sm text-[var(--status-good)]">{message}</p>}
      {error && <p role="alert" className="text-sm text-[var(--status-critical)]">{error}</p>}

      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6">
        <h3 className="font-semibold text-[var(--foreground)]">Contas de Coordenação</h3>
        {initialAccounts.length ? (
          <div className="mt-4 space-y-4">
            {initialAccounts.map((account) => (
              <form key={account.id} onSubmit={(event) => { event.preventDefault(); void updateAccount(account, event.currentTarget); }} className="grid gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] p-4 md:grid-cols-[1fr_1fr_1fr_auto] md:items-end">
                <Field label="Nome"><input className={inputClass} name="name" required defaultValue={account.name} /></Field>
                <Field label="E-mail"><input className={inputClass} name="email" type="email" required defaultValue={account.email} /></Field>
                <Field label="Nova senha (opcional)"><input className={inputClass} name="password" type="password" minLength={12} autoComplete="new-password" /></Field>
                <div className="flex items-center gap-3">
                  <label className="flex min-h-11 items-center gap-2 text-sm text-[var(--foreground)]">
                    <input type="checkbox" name="active" defaultChecked={account.active} disabled={!account.profileActive} className="h-4 w-4 accent-[var(--brand)]" /> Acesso ativo
                  </label>
                  <button type="submit" disabled={busyId === account.id} className="min-h-11 rounded-lg border border-[var(--border-strong)] px-4 text-sm font-semibold text-[var(--brand-dark)] disabled:opacity-60">{busyId === account.id ? "Salvando…" : "Salvar"}</button>
                </div>
                <p className={`text-xs md:col-span-4 ${account.profileActive ? "text-[var(--muted)]" : "font-semibold text-[var(--status-critical)]"}`}>
                  {!account.profileActive ? "Conta globalmente inativa; reative a conta antes de alterar o acesso de Coordenação." : account.active ? "Acesso de Coordenação ativo." : "Acesso de Coordenação desativado; os outros perfis desta conta não são afetados."}
                </p>
                <div className="flex flex-wrap items-center gap-2 md:col-span-4">
                  {pendingRemoveId === account.id ? (
                    <>
                      <span className="text-xs text-[var(--muted)]">Somente o vínculo de Coordenação será removido.</span>
                      <button type="button" onClick={() => setPendingRemoveId(null)} disabled={busyId === account.id} className="min-h-10 rounded-lg border border-[var(--border-strong)] px-3 text-xs font-semibold text-[var(--foreground)]">Cancelar remoção</button>
                      <button type="button" onClick={() => void removeCoordinatorAccess(account)} disabled={busyId === account.id} className="min-h-10 rounded-lg border border-red-300 px-3 text-xs font-semibold text-red-700 disabled:opacity-60">{busyId === account.id ? "Removendo…" : "Confirmar remoção"}</button>
                    </>
                  ) : (
                    <button type="button" onClick={() => { setError(""); setMessage(""); setPendingRemoveId(account.id); }} disabled={busyId === account.id} className="min-h-10 rounded-lg border border-red-300 px-3 text-xs font-semibold text-red-700 disabled:opacity-60">Remover acesso de Coordenação</button>
                  )}
                </div>
              </form>
            ))}
          </div>
        ) : <p className="mt-3 text-sm text-[var(--muted)]">Nenhuma conta de Coordenação cadastrada.</p>}
      </section>

      <style jsx>{`.input{width:100%;min-height:2.75rem;margin-top:.375rem;border:1px solid var(--border);border-radius:.6rem;background:white;padding:.6rem .75rem;font-size:.875rem;color:var(--foreground)}.input:focus{outline:none;border-color:var(--brand);box-shadow:0 0 0 3px var(--brand-light)}`}</style>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block space-y-1.5 text-xs font-medium text-[var(--muted)]">{label}{children}</label>;
}
