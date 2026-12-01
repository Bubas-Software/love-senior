import { getSession } from "@/lib/auth";
import { DashboardShell } from "@/components/DashboardShell";
import { SessionDataCacheProvider } from "@/components/SessionDataCacheProvider";

export const dynamic = "force-dynamic";

export default async function FamiliaLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();

  return (
    <SessionDataCacheProvider scope={session ? `${session.userId}:${session.role}` : null}>
      <DashboardShell
        title="Área da família"
        userName={session?.name || ""}
        roleLabel="Família"
        navItems={[{ href: "/familia", label: "Meus familiares", icon: "🏠" }]}
      >
        {children}
      </DashboardShell>
    </SessionDataCacheProvider>
  );
}
