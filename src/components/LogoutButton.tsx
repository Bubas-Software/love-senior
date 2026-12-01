"use client";

import { useState } from "react";
import { clearSessionDataCacheAndNotifyTabs } from "@/components/SessionDataCacheProvider";

export function LogoutButton() {
  const [loading, setLoading] = useState(false);

  async function handleLogout() {
    setLoading(true);
    clearSessionDataCacheAndNotifyTabs();
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      // Reset the framework's in-memory route cache when the identity changes.
      window.location.replace("/");
    }
  }

  return (
    <button
      onClick={handleLogout}
      disabled={loading}
      className="text-sm font-medium text-[var(--muted)] hover:text-[var(--foreground)] disabled:opacity-50"
    >
      {loading ? "Saindo..." : "Sair"}
    </button>
  );
}
