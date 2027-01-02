/** What an account of a plan may hold. */
export interface Plan {
  projects: number;
  bytes: number;
}

export const PLANS: Record<string, Plan> = {
  free: { projects: 10, bytes: 100_000_000 },
};

export const planOf = (name: string): Plan => (Object.hasOwn(PLANS, name) ? PLANS[name] : PLANS.free);
