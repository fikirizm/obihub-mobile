// Gelen e-fatura kaynağı (saf modül; birim testi dev/test-incoming-source.mjs). Web IncomingEInvoicesPage.js ile aynı kural:
// bağlı uygulamalar (Paraşüt, BizimHesap, BenimPOS, Turkcell e-Fatura, Trendyol E-Faturam, EDM e-Fatura) toplanır; kaynak tektir ve
// `user_settings.incoming_einvoice_source` (Firmalarım seçimi) belirler. Birden fazla bağlıyken kayıtlı kaynak geçerli değilse ekranda
// ikinci bir seçim yapılmaz, seçim istenir. Tek bağlıysa kayıt olmadan o, yoksa muhasebe programı. BizimHesap / BenimPOS gelen
// e-fatura listesi sunmaz (Faz A M7: BenimPOS sunucuda hep boş döner).

export type Source = "parasut" | "turkcell-efatura" | "trendyol-efaturam" | "edm-efatura";
type Any = "bizimhesap" | "benimpos" | Source;
export type Unsupported = "bizimhesap" | "benimpos";

export const SOURCE_LABELS: Record<string, string> = {
  parasut: "Paraşüt",
  bizimhesap: "BizimHesap",
  benimpos: "BenimPOS",
  "turkcell-efatura": "Turkcell e-Fatura",
  "trendyol-efaturam": "Trendyol E-Faturam",
  "edm-efatura": "EDM e-Fatura",
};

export type ProviderStatuses = { turkcell?: any; trendyol?: any; edm?: any } | null;

export function incomingSources(
  acc: any,
  statuses: ProviderStatuses,
  saved: any,
): { source: Source | null; connected: Any[]; required: boolean; unsupported: Unsupported | null; benimposOnly: boolean } {
  const connected: Any[] = [];
  if (acc?.parasut?.connected) connected.push("parasut");
  if (acc?.bizimhesap?.connected) connected.push("bizimhesap");
  if (acc?.benimpos?.connected) connected.push("benimpos");
  if (statuses?.turkcell?.connected) connected.push("turkcell-efatura");
  if (statuses?.trendyol?.connected) connected.push("trendyol-efaturam");
  if (statuses?.edm?.connected) connected.push("edm-efatura");
  const none = { source: null, connected, required: false, unsupported: null, benimposOnly: false };
  if (!connected.length) return none;
  const chosen = String(saved?.source || "").trim() as Any;
  const valid = connected.includes(chosen);
  if (connected.length > 1 && !valid) return { ...none, required: true };
  const preferred = String(acc?.provider || "").toLowerCase() as Any;
  const pick: Any = valid ? chosen : connected.includes(preferred) ? preferred : connected[0];
  if (pick === "bizimhesap" || pick === "benimpos") return { ...none, unsupported: pick, benimposOnly: pick === "benimpos" };
  return { ...none, source: pick };
}

export const isQuickImportProvider = (p: unknown): p is Source => ["parasut", "turkcell-efatura", "trendyol-efaturam", "edm-efatura"].includes(String(p));

// Turkcell / Trendyol / EDM sağlayıcı kutusu (gelen kutusu kapalıysa eski liste); Paraşüt kendi ucunu kullanır.
const BOX = ["turkcell-efatura", "trendyol-efaturam", "edm-efatura"];
export const inboxListPath = (p: string, page: number, size: number) => (BOX.includes(p) ? `/${p}/inbox?page=${page}&page_size=${size}` : null);
export function pdfPath(p: string, id: string): string | null {
  if (BOX.includes(p)) return `/${p}/inbox/${encodeURIComponent(id)}/pdf`;
  if (p === "parasut") return `/parasut/incoming-e-invoices/${encodeURIComponent(id)}/pdf`;
  return null;
}

// T-0229 / T-0111: PDF ucu {data_base64} ya da (PDF yoksa) {html} döner.
export function incomingView(d: { data_base64?: string; data?: string; html?: string } | null | undefined): { kind: "html"; html: string } | { kind: "pdf"; data: string } | null {
  if (typeof d?.html === "string" && d.html) return { kind: "html", html: d.html };
  const data = d?.data_base64 || d?.data;
  return data ? { kind: "pdf", data } : null;
}

export const BENIMPOS_TEXT =
  "BenimPOS alış kayıtları gelen e-fatura kaynağı değildir. Gelen e-faturalar için Turkcell, Trendyol E-Faturam, EDM e-Fatura veya Paraşüt e-fatura bağlantısını kullanın.";
export const BIZIMHESAP_TEXT =
  "BizimHesap gelen e-fatura listesi sunmuyor. Gelen e-faturalar için Turkcell, Trendyol E-Faturam, EDM e-Fatura veya Paraşüt bağlantısını kullanın.";
export const unsupportedText = (u: Unsupported) => (u === "benimpos" ? BENIMPOS_TEXT : BIZIMHESAP_TEXT);
export const NO_SOURCE_TEXT =
  "Gelen e-faturalar Paraşüt, Turkcell e-Fatura, Trendyol E-Faturam veya EDM e-Fatura bağlantısıyla çalışır. Bağlantı web panelinden yapılır.";
export const REQUIRED_TEXT = "Birden fazla uygulama bağlı. Web panelinde Firmalarım sayfasından kullanılacak tek kaynağı seçin.";

// Sağlayıcı kutusu (eski liste) satırı → IncomingInvoice alanları (web IncomingEInvoicesPage eşlemesi). Ham durum kodu gösterilmez.
export function boxRows(res: any): any[] {
  const raw = res?.items || res?.data || res?.result || res?.invoices || res?.list || (Array.isArray(res) ? res : []);
  return (Array.isArray(raw) ? raw : [])
    .map((inv: any) => {
      const id = String(inv?.id || inv?.ettn || "");
      const row: any = {
        id,
        pdf_id: id,
        invoice_no: inv.invoiceNumber || inv.invoice_number || inv.invoice_no || undefined,
        sender_name: inv.senderName || inv.senderTitle || inv.targetTitle || inv.sender_name || undefined,
        sender_tax_no: inv.senderVkn || inv.targetVknTckn || inv.sender_tax_no || undefined,
        issue_date: inv.issueDate || inv.issue_date || inv.executionDate || inv.executiondate || undefined,
        gross_total: inv.payableAmount ?? inv.gross_total ?? inv.totalAmount ?? inv.total_amount ?? undefined,
      };
      if (inv.import_status !== undefined) row.import_status = inv.import_status;
      Object.keys(row).forEach((k) => row[k] === undefined && delete row[k]);
      return row;
    })
    .filter((r: any) => r.id && r.import_status !== "applied");
}
