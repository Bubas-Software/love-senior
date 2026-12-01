import { getSession } from "@/lib/auth";
import { DashboardShell } from "@/components/DashboardShell";
import { SessionDataCacheProvider } from "@/components/SessionDataCacheProvider";

export const dynamic = "force-dynamic";

export default async function CuidadorLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();

  return (
    <SessionDataCacheProvider scope={session ? `${session.userId}:${session.role}` : null}>
      <DashboardShell
        title="Área do cuidador"
        userName={session?.name || ""}
        roleLabel="Cuidador"
        navItems={[
          { href: "/cuidador", label: "Meus pacientes", icon: "🩺" },
          { href: "/cuidador/escalas", label: "Escalas", icon: "📅" },
        ]}
      >
        {children}
      </DashboardShell>
    </SessionDataCacheProvider>
  );
}
