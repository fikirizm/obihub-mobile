// "Obi'ye Sor" (saf modül; birim testi dev/test-obi.mjs). Kullanıcı kararı 29 Kas: Panel'de kart + Menü'de giriş; sekmeler değişmez.
// Sunucu: routers/obi.py — GET /obi/status {available, limits{daily_limit, daily_used, turn_cap, max_message_chars}, starters, greeting},
// POST /obi/chat {message (1-1000), conversation_id?, context?} → {conversation_id, user_message, message, turns_left, turn_cap,
// suggest_ticket, suggest_reason (unavailable|unresolved|unsure|long_chat), degraded}; GET/DELETE /obi/conversations[/{id}];
// POST /obi/conversations/{id}/ticket-draft → {draft{subject, category, priority, message}}; POST /{id}/ticket {subject, message, category?,
// priority?, context?} → {ticket_code, ticket_id, …} | 409 obi_ticket_exists. Hatalar {code, detail}: obi_turn_cap / obi_token_budget (409),
// obi_daily_limit / obi_rate_limited (429, Retry-After). Mobilde akış (SSE) yerine düz POST /obi/chat kullanılır.
// Web: pages/ObiAskPage.jsx, components/obi/ObiChat.jsx.

const enc = encodeURIComponent;
export const statusPath = "/obi/status";
export const chatPath = "/obi/chat";
export const listPath = "/obi/conversations?page=1&per_page=50";
export const convPath = (id: string) => `/obi/conversations/${enc(id)}`;
export const draftPath = (id: string) => `${convPath(id)}/ticket-draft`;
export const ticketPath = (id: string) => `${convPath(id)}/ticket`;

const FALLBACK_STARTERS = [
  "Siparişlerim neden görünmüyor?",
  "Entegrasyonu nasıl bağlarım?",
  "Satış faturasını nasıl resmileştiririm?",
  "Gelen e-Faturayı nasıl içeri alırım?",
];
const GREETING = "Merhaba, ben Obi. ObiHub'da takıldığınız yerde adım adım yardımcı olurum; çözemezsem destek ekibine aktarırım.";
// Web ObiChat SUGGEST_COPY ile aynı.
export const SUGGEST: Record<string, string> = {
  long_chat: "Sohbet uzadı. Konuyu destek ekibine aktarırsam size daha hızlı çözüm sunabilirler.",
  unsure: "Bu konuda emin değilim; yanlış yönlendirmek istemem. Destek ekibimiz bakabilir.",
  unresolved: "Sorun çözülmemiş görünüyor. Ekibe aktaralım, yazışmamızı onlara ben iletirim.",
  unavailable: "Şu an yanıtlayamıyorum. İsterseniz sorununuzu doğrudan destek ekibine iletelim.",
};

export const mobileContext = (version: string) => ({ route: "/obi", app_version: version ? `mobil ${version}`.slice(0, 40) : "mobil", browser: "ObiHub mobil" });
export const chatBody = (text: string, conversationId: string | null, version: string) => ({
  message: text.trim(),
  conversation_id: conversationId || null,
  context: mobileContext(version),
});

export function canSend(text: string, maxChars: number, turnsLeft: number | null) {
  const s = text.trim();
  if (!s) return false;
  if (maxChars > 0 && s.length > maxChars) return false;
  return turnsLeft === null || turnsLeft > 0;
}

export function statusView(st: any) {
  const l = st?.limits || {};
  const daily = Number(l.daily_limit);
  const used = Number(l.daily_used);
  const starters: string[] = Array.isArray(st?.starters) && st.starters.length ? st.starters.map(String) : FALLBACK_STARTERS;
  return {
    available: st ? st.available !== false : true,
    greeting: String(st?.greeting || GREETING),
    starters,
    usage: Number.isFinite(daily) && daily > 0 && Number.isFinite(used) ? `Bugün ${used} / ${daily} mesaj` : "",
    maxChars: Number(l.max_message_chars) > 0 ? Number(l.max_message_chars) : 1000,
  };
}

export type ObiMessage = { id: string; role: "user" | "assistant"; content: string; articles?: { id?: string; title?: string; route?: string; kind?: string }[]; degraded?: boolean; pending?: boolean };

export function applyReply(prev: ObiMessage[], r: any) {
  const base = (Array.isArray(prev) ? prev : []).filter((x) => !x.pending);
  const add = [r?.user_message, r?.message].filter((x) => x && x.id) as ObiMessage[];
  const turnsLeft = typeof r?.turns_left === "number" ? r.turns_left : null;
  return {
    messages: [...base, ...add],
    conversationId: String(r?.conversation_id || ""),
    turnsLeft,
    locked: turnsLeft !== null && turnsLeft <= 0,
    suggest: r?.suggest_ticket ? SUGGEST[r?.suggest_reason] || SUGGEST.unsure : "",
  };
}

export function errorView(e: { status?: number; code?: string; message?: string; retryAfter?: number } | null | undefined) {
  const raw = typeof e?.message === "string" ? e.message.trim() : "";
  const text = raw && !/^Sunucu hatası/.test(raw) ? raw : "Obi şu an yanıt veremedi.";
  const code = e?.code || "";
  if (code === "obi_turn_cap" || code === "obi_token_budget") return { text, locked: true, suggest: SUGGEST.long_chat, cooldown: 0, keepInput: false };
  if (code === "obi_daily_limit") return { text, locked: true, suggest: SUGGEST.unresolved, cooldown: 0, keepInput: false };
  if (code === "obi_rate_limited") return { text, locked: false, suggest: "", cooldown: Number(e?.retryAfter) > 0 ? Number(e?.retryAfter) : 30, keepInput: true };
  return { text, locked: false, suggest: "", cooldown: 0, keepInput: true };
}

export function loadedView(res: any) {
  const c = res?.conversation || {};
  const turnsLeft = typeof c.turns_left === "number" ? c.turns_left : null;
  const locked = turnsLeft !== null && turnsLeft <= 0;
  return {
    messages: (Array.isArray(res?.messages) ? res.messages : []) as ObiMessage[],
    turnsLeft,
    locked,
    suggest: locked ? SUGGEST.long_chat : "",
    ticket: c.ticket_code ? { code: String(c.ticket_code), id: String(c.ticket_id || "") } : null,
  };
}

// Yanıt metni düz metindir; yalnız /panel/... yolları ayrılır (web obiApi.linkSegments ile aynı kural).
const PANEL_PATH = /\/panel(?:\/[A-Za-z0-9_-]+)*(?:\?[A-Za-z0-9_=&%-]+)?/g;
export function segments(text: unknown): { type: "text" | "link"; value: string }[] {
  // App Store 3.1.1: web hesap/ödeme yolu mobilde gösterilmez.
  const src = String(text ?? "").replace(/\/panel\/(hesabim\/)?abonelik[A-Za-z0-9_\/-]*/g, "");
  const out: { type: "text" | "link"; value: string }[] = [];
  let last = 0;
  let m: RegExpExecArray | null;
  PANEL_PATH.lastIndex = 0;
  while ((m = PANEL_PATH.exec(src))) {
    if (m.index > 0 && /[A-Za-z0-9.:/]/.test(src[m.index - 1])) continue;
    if (m.index > last) out.push({ type: "text", value: src.slice(last, m.index) });
    out.push({ type: "link", value: m[0] });
    last = m.index + m[0].length;
  }
  if (last < src.length) out.push({ type: "text", value: src.slice(last) });
  return out;
}
// Web panel yolunun mobil karşılığı (yalnız mobilde ekranı olanlar; yoksa bağlantı düz metin kalır).
const ROUTES: [RegExp, string, string][] = [
  [/^\/panel\/siparisler(\/|$|\?)/, "/(tabs)/orders", "Siparişler"],
  [/^\/panel\/urunler(\/|$|\?)/, "/products", "Ürünler"],
  [/^\/panel\/entegrasyonlar(\/|$|\?)/, "/(tabs)/integrations", "Mağaza"],
  [/^\/panel\/hesabim\/destek-taleplerim/, "/support", "Destek Taleplerim"],
  [/^\/panel\/stok\/transferler/, "/stock-transfers", "Depo transferleri"],
  [/^\/panel\/stok\/gecmis/, "/stock-history", "Stok geçmişi"],
  [/^\/panel\/gelen-faturalar/, "/incoming", "Gelen faturalar"],
  [/^\/panel\/(cariler|musteriler)/, "/customers", "Cariler"],
  [/^\/panel\/irsaliyeler/, "/dispatch", "İrsaliyeler"],
  [/^\/panel\/finans(\/|$|\?)/, "/(tabs)/finance", "Finans"],
  [/^\/panel\/?$/, "/(tabs)/dashboard", "Panel"],
];
export function mobileRoute(path: string): string | null {
  for (const [re, to] of ROUTES) if (re.test(path)) return to;
  return null;
}
// Bağlantı mobilde ekran adıyla gösterilir (web yolu kullanıcıya anlamsız); karşılığı yoksa yol olduğu gibi kalır.
export function mobileLabel(path: string): string {
  for (const [re, , label] of ROUTES) if (re.test(path)) return label;
  return path;
}
const articlesOf = (msg: any): any[] => (Array.isArray(msg?.articles) ? msg.articles : []);
export const articleTitles = (msg: any) => articlesOf(msg).filter((a: any) => a?.kind !== "record").map((a: any) => String(a?.title || "").trim()).filter(Boolean);
// T-0072: Obi'nin cevapla verdiği kayıt bağlantıları (cari ekstresi, Finans Merkezi) web yoluyla gelir; mobil ekrana çevrilir.
export function recordLinks(msg: any): { title: string; to: { pathname: string; params?: Record<string, string> } }[] {
  return articlesOf(msg).flatMap((a: any) => {
    if (a?.kind !== "record") return [];
    const route = String(a.route || "");
    const title = String(a.title || "").trim();
    const card = /^\/panel\/musteriler\/([^/?]+)$/.exec(route);
    if (card) return [{ title, to: { pathname: "/customers/[id]", params: { id: decodeURIComponent(card[1]), name: title.replace(/ ekstresi$/, ""), ledger: "1", origin: "customers" } } }];
    return /^\/panel\/finans\/?$/.test(route) ? [{ title, to: { pathname: "/(tabs)/finance" } }] : [];
  });
}

export const historyRow = (c: any) => ({ title: String(c?.title || "Yeni sohbet"), preview: String(c?.last_preview || ""), escalated: c?.status === "escalated" });

// ---- Destek talebine aktarma ----
export type DraftForm = { subject: string; message: string; category: string; priority: string };
export function draftForm(res: any): DraftForm {
  const d = res?.draft || {};
  return { subject: String(d.subject || ""), message: String(d.message || ""), category: String(d.category || ""), priority: String(d.priority || "normal") };
}
export function validateDraft(f: { subject: string; message: string }) {
  if (f.subject.trim().length < 3) return "Konu en az 3 karakter olmalı.";
  if (f.message.trim().length < 10) return "Mesaj en az 10 karakter olmalı.";
  return "";
}
export const ticketBody = (f: DraftForm, version: string) => ({
  subject: f.subject.trim(),
  message: f.message.trim(),
  ...(f.category ? { category: f.category } : {}),
  priority: f.priority || "normal",
  context: mobileContext(version),
});
