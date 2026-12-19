import { DemoIdentity } from "./types";

export const DEMO_IDENTITIES: DemoIdentity[] = [
  { token: "demo-resident", role: "resident", displayName: "Krish (Demo Resident)", initials: "KR" },
  { token: "demo-coordinator", role: "coordinator", displayName: "Alex (Demo Coordinator)", initials: "AC" },
  { token: "demo-volunteer", role: "volunteer", displayName: "Volunteer V-02", initials: "V2" },
  { token: "demo-manager", role: "resource_manager", displayName: "Sam (Resource Manager)", initials: "SM" },
];

const DEMO_STORAGE_KEY = "heatrunway_demo_session";

export function isDemoModeEnabled(): boolean {
  return process.env.NEXT_PUBLIC_DEMO_MODE === "true";
}

export function getSavedDemoSession(): DemoIdentity | null {
  if (typeof window === "undefined" || !isDemoModeEnabled()) return null;
  try {
    const raw = window.localStorage.getItem(DEMO_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as DemoIdentity;
  } catch {
    return null;
  }
}

export function saveDemoSession(identity: DemoIdentity): void {
  if (typeof window === "undefined" || !isDemoModeEnabled()) return;
  window.localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(identity));
}

export function clearDemoSession(): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(DEMO_STORAGE_KEY);
}

// Backward-compatible aliases
export const getSavedSession = getSavedDemoSession;
export const clearSession = clearDemoSession;
