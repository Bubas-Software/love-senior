import type { Metadata } from "next";
import { LineIcon } from "@/components/LineIcon";
import { PublicFooter } from "@/components/PublicFooter";
import { PublicNav } from "@/components/PublicNav";
import { getWhatsappHref } from "@/lib/brand-contact";

export const metadata: Metadata = {
  title: "Solicitar cuidado",
  description: "Conte à Love Sênior qual cuidado sua família precisa em Goiânia e região.",
};

const CONTACT_POINTS = [
  {
    title: "Avaliação inicial",
    description: "Nossa equipe entende a rotina, os horários e as necessidades do paciente.",
    icon: "care" as const,
  },
  {
    title: "Orientação clara",
    description: "Você recebe uma proposta de cuidado adequada ao caso da sua família.",
    icon: "shield" as const,
  },
  {
    title: "Atendimento em Goiânia",
    description: "Organizamos opções diurnas, noturnas ou de até 24 horas.",
    icon: "home" as const,
  },
];

export default function RequestCarePage() {
  const whatsappHref = getWhatsappHref("Olá, gostaria de conversar sobre os serviços da Love Sênior.");

  return (
    <>
      <PublicNav />
      <main className="flex-1 bg-[var(--surface-soft)]">
        <section className="border-b border-[var(--border)] bg-white">
          <div className="container-page py-12 sm:py-16">
            <span className="eyebrow">Fale com a Love Sênior</span>
            <h1 className="section-title mt-4 max-w-3xl">Converse com a nossa equipe pelo WhatsApp</h1>
            <p className="mt-5 max-w-2xl text-base leading-7 text-[var(--muted)] sm:text-lg">
              Fale diretamente com a Love Sênior para tirar dúvidas e encontrar o cuidado mais adequado à rotina da sua família.
            </p>
          </div>
        </section>

        <section className="container-page grid items-start gap-10 py-12 sm:py-16 lg:grid-cols-[0.78fr_1.22fr] lg:gap-16">
          <aside className="space-y-4 lg:sticky lg:top-28">
            {CONTACT_POINTS.map((item) => (
              <article key={item.title} className="flex gap-4 rounded-2xl border border-[var(--border)] bg-white p-5">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--brand-dark)] text-white">
                  <LineIcon name={item.icon} className="h-5 w-5" />
                </span>
                <div>
                  <h2 className="text-sm font-semibold text-[var(--foreground)]">{item.title}</h2>
                  <p className="mt-1 text-sm leading-6 text-[var(--muted)]">{item.description}</p>
                </div>
              </article>
            ))}
          </aside>

          <div className="rounded-2xl border border-[var(--border-strong)] bg-white p-7 shadow-[0_16px_42px_rgba(72,35,31,0.09)] sm:p-10">
            <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--brand-light)] text-[var(--brand-dark)]">
              <LineIcon name="care" className="h-6 w-6" />
            </span>
            <h2 className="mt-5 text-xl font-semibold text-[var(--foreground)]">Comece uma conversa</h2>
            <p className="mt-2 max-w-xl text-sm leading-6 text-[var(--muted)]">
              Conte qual serviço procura e nossa equipe vai orientar você sobre os próximos passos.
            </p>
            {whatsappHref ? (
              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-6 inline-flex min-h-12 items-center justify-center rounded-xl bg-[var(--brand-dark)] px-6 text-sm font-semibold text-white hover:bg-[var(--brand-deep)]"
              >
                Abrir conversa no WhatsApp
              </a>
            ) : (
              <div className="mt-6 rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] p-4" role="status">
                <p className="text-sm font-semibold text-[var(--brand-deep)]">WhatsApp em configuração</p>
                <p className="mt-1 text-sm leading-6 text-[var(--muted)]">
                  O número oficial será conectado aqui assim que a equipe informar o contato.
                </p>
              </div>
            )}
          </div>
        </section>
      </main>
      <PublicFooter />
    </>
  );
}
