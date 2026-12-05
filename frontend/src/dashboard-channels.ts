// Bugünün kanal kırılımı (/dashboard/stats today_channels, T-0040): mağazalar "Pazaryeri" altında toplanır.
export type TodayChannel = { provider?: string; revenue?: number; channel?: string; orders?: number; integration_id?: string };

const LABELS = ["Kasa", "Pazaryeri", "Web mağazası", "Fatura"] as const;
const labelOf = (provider?: string) =>
  provider === "pos" ? "Kasa" : provider === "invoice" ? "Fatura" : provider === "web" ? "Web mağazası" : "Pazaryeri";

export function channelParts(rows?: TodayChannel[] | null): { label: string; revenue: number }[] {
  const sums = new Map<string, number>();
  for (const r of rows || []) {
    const label = labelOf(r.provider);
    sums.set(label, (sums.get(label) || 0) + Number(r.revenue || 0));
  }
  return LABELS.filter((l) => sums.has(l)).map((label) => ({ label, revenue: Math.round((sums.get(label) as number) * 100) / 100 }));
}
