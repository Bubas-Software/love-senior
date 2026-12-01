"use client";

import { createContext, useContext, useEffect, type ReactNode } from "react";

type CacheEntry = {
  scope: string;
  resourceKey: string;
  value: unknown;
  updatedAt: number;
};

type InFlightEntry = {
  scope: string;
  resourceKey: string;
  promise: Promise<unknown>;
};

const entries = new Map<string, CacheEntry>();
const inFlight = new Map<string, InFlightEntry>();
const generations = new Map<string, number>();
const MAX_ENTRIES = 80;
const MAX_RETENTION_MS = 60_000;

const SessionDataCacheContext = createContext<string | null>(null);

export class SessionAuthorizationError extends Error {
  constructor() {
    super("Sua sessão não tem mais autorização para acessar estes dados.");
    this.name = "SessionAuthorizationError";
  }
}

function storageKey(scope: string, resourceKey: string) {
  return JSON.stringify([scope, resourceKey]);
}

function pruneCache() {
  const now = Date.now();
  for (const [key, entry] of entries) {
    if (now - entry.updatedAt > MAX_RETENTION_MS) entries.delete(key);
  }

  while (entries.size > MAX_ENTRIES) {
    const oldest = entries.keys().next().value;
    if (oldest === undefined) break;
    entries.delete(oldest);
  }
}

export function readSessionDataCache<T>(
  scope: string | null,
  resourceKey: string,
  staleTimeMs: number,
): { value: T; fresh: boolean } | null {
  if (typeof window === "undefined" || !scope) return null;
  pruneCache();
  const key = storageKey(scope, resourceKey);
  const entry = entries.get(key);
  if (!entry) return null;

  // Refresh insertion order so the size limit behaves like a small LRU cache.
  entries.delete(key);
  entries.set(key, entry);
  const age = Date.now() - entry.updatedAt;
  return { value: entry.value as T, fresh: age <= staleTimeMs };
}

export async function loadSessionDataCache<T>(
  scope: string | null,
  resourceKey: string,
  loader: () => Promise<T>,
  options: {
    staleTimeMs: number;
    force?: boolean;
    shouldCache?: (value: T) => boolean;
  },
): Promise<T> {
  // Never share server-side results between requests. This cache is browser memory only.
  if (typeof window === "undefined" || !scope) return loader();

  const cached = readSessionDataCache<T>(scope, resourceKey, options.staleTimeMs);
  if (!options.force && cached?.fresh) return cached.value;

  const key = storageKey(scope, resourceKey);
  const pending = inFlight.get(key);
  if (pending) return pending.promise as Promise<T>;

  const generation = generations.get(key) ?? 0;
  const promise = Promise.resolve()
    .then(loader)
    .then((value) => {
      if (
        generations.get(key) === generation
        && (options.shouldCache ? options.shouldCache(value) : true)
      ) {
        entries.set(key, { scope, resourceKey, value, updatedAt: Date.now() });
        pruneCache();
      }
      return value;
    })
    .finally(() => {
      if (inFlight.get(key)?.promise === promise) inFlight.delete(key);
      if (!inFlight.has(key) && !entries.has(key)) generations.delete(key);
    });

  inFlight.set(key, { scope, resourceKey, promise });
  return promise;
}

export function invalidateSessionDataCache(scope: string | null, resourcePrefix?: string) {
  if (typeof window === "undefined" || !scope) return;

  for (const [key, entry] of entries) {
    if (entry.scope === scope && (!resourcePrefix || entry.resourceKey.startsWith(resourcePrefix))) {
      entries.delete(key);
    }
  }

  for (const [key, pending] of inFlight) {
    if (pending.scope === scope && (!resourcePrefix || pending.resourceKey.startsWith(resourcePrefix))) {
      generations.set(key, (generations.get(key) ?? 0) + 1);
      inFlight.delete(key);
    }
  }
}

export function clearSessionDataCache() {
  if (typeof window === "undefined") return;
  for (const key of inFlight.keys()) generations.set(key, (generations.get(key) ?? 0) + 1);
  entries.clear();
  inFlight.clear();
}

export function clearSessionDataCacheAndNotifyTabs() {
  clearSessionDataCache();
  if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") return;
  try {
    const channel = new BroadcastChannel("love-senior-session-events");
    channel.postMessage({ type: "logout" });
    channel.close();
  } catch {
    // Logout still proceeds if cross-tab messaging is unavailable.
  }
}

export function handleSessionAuthorizationFailure() {
  clearSessionDataCacheAndNotifyTabs();
  if (typeof window !== "undefined") window.dispatchEvent(new Event("love-senior-session-invalid"));
}

function clearOtherSessionScopes(scope: string) {
  for (const [key, entry] of entries) {
    if (entry.scope !== scope) entries.delete(key);
  }
  for (const [key, pending] of inFlight) {
    if (pending.scope !== scope) {
      generations.set(key, (generations.get(key) ?? 0) + 1);
      inFlight.delete(key);
    }
  }
}

export function SessionDataCacheProvider({
  scope,
  children,
}: {
  scope: string | null;
  children: ReactNode;
}) {
  useEffect(() => {
    if (scope) clearOtherSessionScopes(scope);
  }, [scope]);

  useEffect(() => {
    // A full navigation discards Next's in-memory RSC cache as well as this
    // data cache, preventing a later session from reusing another user's UI.
    const routeToLogin = () => window.location.replace("/login");
    window.addEventListener("love-senior-session-invalid", routeToLogin);

    if (typeof BroadcastChannel === "undefined") {
      return () => window.removeEventListener("love-senior-session-invalid", routeToLogin);
    }

    const channel = new BroadcastChannel("love-senior-session-events");
    channel.onmessage = (event: MessageEvent<unknown>) => {
      if (
        event.data
        && typeof event.data === "object"
        && "type" in event.data
        && event.data.type === "logout"
      ) {
        clearSessionDataCache();
        routeToLogin();
      }
    };
    return () => {
      window.removeEventListener("love-senior-session-invalid", routeToLogin);
      channel.close();
    };
  }, []);

  return (
    <SessionDataCacheContext.Provider value={scope}>
      {children}
    </SessionDataCacheContext.Provider>
  );
}

export function useSessionDataCacheScope() {
  return useContext(SessionDataCacheContext);
}
