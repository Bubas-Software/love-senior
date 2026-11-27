import type { Metadata } from "next";
import Link from "next/link";
import { LoginForm } from "@/components/LoginForm";
import { Brand } from "@/components/Brand";
import { isPreviewDeployment } from "@/lib/preview";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const params = await searchParams;
  const next = typeof params.next === "string" ? params.next : undefined;
  const passwordChanged = params.senha === "redefinida";
  const previewDeployment = isPreviewDeployment();

  return (
    <main className="grid min-h-screen bg-[var(--surface)] lg:grid-cols-[0.9fr_1.1fr]">
      <section className="relative hidden overflow-hidden bg-[var(--brand-deep)] p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="absolute -right-24 -top-24 h-96 w-96 rounded-full border border-white/10" />
        <div className="absolute -bottom-32 -left-20 h-96 w-96 rounded-full bg-[var(--brand)]/35 blur-3xl" />
        <div className="relative inline-flex self-start rounded-xl bg-white p-3">
          <Brand />
        </div>
        <div className="relative max-w-lg">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#e0bd7d]">Área exclusiva</p>
          <h1 className="font-display mt-5 text-5xl leading-[1.05]">O cuidado do dia a dia, organizado para quem precisa acompanhar.</h1>
          <p className="mt-6 text-base leading-7 text-white/68">Famílias, profissionais e gestão conectados em um ambiente com acesso restrito.</p>
        </div>
        <p className="relative text-xs text-white/40">Love Sênior · Goiânia e região</p>
      </section>

      <section className="flex flex-col items-center justify-center px-5 py-12 sm:px-10">
        <div className="mb-10 lg:hidden"><Brand /></div>
        <div className="w-full max-w-md">
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-[var(--accent-dark)]">Bem-vindo de volta</p>
          <h2 className="font-display mt-3 text-4xl text-[var(--brand-deep)]">Entre na sua área</h2>
          <p className="mt-3 text-sm leading-6 text-[var(--muted)]">
            {previewDeployment
              ? "Este ambiente de prévia mostra o site público. As áreas autenticadas ficam desativadas para proteger os dados da operação."
              : "Use o acesso fornecido pela equipe da Love Sênior para consultar as informações do seu perfil."}
          </p>
          <div className="mt-8 rounded-[1.5rem] border border-[var(--border)] bg-[var(--surface)] p-6 shadow-[0_20px_60px_rgba(8,54,49,0.08)] sm:p-8">
            {passwordChanged && (
              <p className="mb-5 rounded-xl bg-[var(--brand-light)] p-4 text-sm font-semibold text-[var(--brand-deep)]" role="status">
                Senha alterada com sucesso. Entre com a nova senha.
              </p>
            )}
            {previewDeployment ? (
              <div className="rounded-xl border border-[var(--border)] bg-[var(--brand-light)] p-6">
                <p className="font-semibold text-[var(--brand-deep)]">Ambiente de prévia</p>
                <p className="mt-2 text-sm leading-6 text-[var(--muted)]">
                  O acesso aos portais está desativado neste ambiente para manter os dados da operação protegidos.
                </p>
              </div>
            ) : (
              <LoginForm next={next} />
            )}
          </div>
          <div className="mt-6 flex items-center justify-between gap-4 text-sm">
            <Link href="/" className="font-semibold text-[var(--muted)] hover:text-[var(--brand-dark)]">← Voltar ao site</Link>
            {!previewDeployment && (
              <Link href="/esqueci-senha" className="font-semibold text-[var(--brand)] hover:text-[var(--brand-dark)]">Recuperar acesso</Link>
            )}
          </div>
        </div>
      </section>
    </main>
  );
}
