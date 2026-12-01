export function DashboardLoading() {
  return (
    <div role="status" aria-label="Carregando área protegida" className="mx-auto w-full max-w-6xl animate-pulse space-y-6">
      <span className="sr-only">Carregando painel…</span>
      <div className="h-8 w-64 rounded-lg bg-[var(--surface-soft)]" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }, (_, index) => (
          <div key={index} className="h-28 rounded-2xl border border-[var(--border)] bg-[var(--surface)]" />
        ))}
      </div>
      <div className="h-64 rounded-2xl border border-[var(--border)] bg-[var(--surface)]" />
    </div>
  );
}
