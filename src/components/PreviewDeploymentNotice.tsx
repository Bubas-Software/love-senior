import { isPreviewDeployment } from "@/lib/preview";

export function PreviewDeploymentNotice() {
  if (!isPreviewDeployment()) return null;

  return (
    <div
      className="border-b border-[var(--border-strong)] bg-[var(--brand-light)] px-4 py-2 text-center text-xs font-medium text-[var(--brand-deep)] sm:text-sm"
      role="status"
    >
      Ambiente de prévia · Acesso aos portais e gravações desativados para proteger os dados da operação
    </div>
  );
}
