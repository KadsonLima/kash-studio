// The single place that knows what each plan gets. Code asks limitsFor(user), never "is premium".
export const PLANS = {
  free: { storageMb: 50, savedDesigns: 10, playlists: 10, branding: true },
  premium: { storageMb: 500, savedDesigns: 100, playlists: 100, branding: false },
} as const;
export type Plan = keyof typeof PLANS;

export const limitsFor = (u: { plan: string }) => PLANS[(u.plan in PLANS ? u.plan : 'free') as Plan];
