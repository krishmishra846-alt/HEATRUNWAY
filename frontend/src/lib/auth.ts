import { DemoIdentity } from "./types";

export const DEMO_IDENTITIES: DemoIdentity[] = [
  { token: "demo-resident", role: "resident", displayName: "Krish (Demo Resident)", initials: "KR" },
  { token: "demo-coordinator", role: "coordinator", displayName: "Alex (Demo Coordinator)", initials: "AC" },
  { token: "demo-volunteer", role: "volunteer", displayName: "Volunteer V-02", initials: "V2" },
  { token: "demo-manager", role: "resource_manager", displayName: "Sam (Resource Manager)", initials: "SM" },
];

const STORAGE_KEY = "heatrunway_session";

export function isDemoModeEnabled(): boolean {
  return process.env.NEXT_PUBLIC_DEMO_MODE !== "false";
}

export function getSavedSession(): DemoIdentity | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as DemoIdentity;
  } catch {
    return null;
  }
}

export function saveDemoSession(identity: DemoIdentity): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(identity));
}

export function clearSession(): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(STORAGE_KEY);
}

export function getActiveToken(): string | null {
  const session = getSavedSession();
  if (session?.token) return session.token;
  return null;
}
