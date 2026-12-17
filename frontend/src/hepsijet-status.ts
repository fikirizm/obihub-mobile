// T-0229 / T-0212: HepsiJet durum eşlemesi (saf modül). Web frontend/src/lib/hepsijetStatus.js + hepsijetStatusMap.json
// (kaynak: backend/hepsijet_status.py) ile birebir. Önce kod tablosu; metin kuralları yalnız tanınmayan değerde, sırayla.
import type { StatusKind } from "./utils";

export type HepsiJetStage =
  | "created" | "pickup" | "picked" | "transit" | "branch" | "courier" | "delivered"
  | "undelivered" | "returning" | "returned" | "cancelled" | "lost" | "damaged" | "unknown";

const CODES: Record<string, HepsiJetStage> = {
  NEO: "created",
  CREATED: "created",
  ACCEPTED: "picked",
  COLLECTED: "picked",
  TRANSFERRING_COLLECT: "transit",
  TRANSFERRING: "transit",
  IN_TRANSIT: "transit",
  READY: "transit",
  WAITING_FOR_DISPATCH: "branch",
  DELIVERING: "courier",
  OUT_FOR_DELIVERY: "courier",
  DELIVERED: "delivered",
  UNDELIVERED: "undelivered",
  FAILED_ATTEMPT: "undelivered",
  RETURNED: "returned",
  CANCELLED: "cancelled",
  DELETED: "cancelled",
};

const RULES: [HepsiJetStage, string][] = [
  ["cancelled", "cancel|iptal"],
  ["lost", "\\blost\\b|kayip"],
  ["damaged", "damag|hasar"],
  ["returning", "returning|return to sender|return in progress|iade (yolda|surecinde|ediliyor)|(gondericiye|gonderene) (donuyor|gonderiliyor)"],
  ["returned", "\\breturn(ed)?\\b|\\biade\\b|(gondericiye|gonderene) teslim"],
  ["undelivered", "undeliver|not (yet )?deliver|deliver(y|ed)? (attempt )?fail|fail(ed)? (to )?(deliver|attempt)|partial|teslim edil(eme|emi|medi|memis|miyor)|kismen teslim|alici teslim almadi|kabul (etmedi|edilmedi)|reddetti|reddedildi|\\brefus|adres bulunamadi|alici bulunamadi|alici yok|adreste yok|ulasilamadi|customer not|not available|recipient (not|refus|reject|unavail|absent|unreachable)"],
  ["pickup", "teslim alin(acak|amadi|madi)|kurye (atama|bekle)"],
  ["branch", "\\b(sube|nokta|birim|depo)\\w* teslim|delivered to (branch|store|point|hub)"],
  ["courier", "teslim edil(ecek|mek)|\\bbe delivered"],
  ["delivered", "\\bdelivered|delivery complete|teslim edil(di|mis)|aliciya teslim$|alici teslim aldi|recipient (signed|received|accepted)"],
  ["picked", "picked|collected|teslim aldi|teslim alindi|gonderi alindi|\\baccepted\\b|kabul edildi"],
  ["courier", "out for delivery|dagitima cik|dagitimda|courier|\\bkuryede\\b|kurye dagit"],
  ["transit", "gonderiliyor|yola cikti"],
  ["branch", "branch|\\bsube|\\bbirim|\\bhub\\b"],
  ["transit", "transit|transfer|yolda|\\bsort|warehouse|\\bdepo|vehicle|shipped|dispatch|kargoda|kargoya verildi|dagitim|aktarma"],
  ["created", "created|^new$|olusturuldu|draft|taslak|hazirlan|paketlen|sevke hazir"],
  ["pickup", "pickup|waiting|planned|planlandi|bekliyor"],
];
const COMPILED = RULES.map(([k, p]) => [k, new RegExp(p)] as const);

const STAGES: Record<HepsiJetStage, [string, StatusKind]> = {
  created: ["Etiket oluşturuldu", "warning"],
  pickup: ["Teslim alınacak", "warning"],
  picked: ["Kurye teslim aldı", "info"],
  transit: ["Dağıtım sürecinde", "info"],
  branch: ["Teslimat şubesinde", "info"],
  courier: ["Kurye dağıtıma çıktı", "info"],
  delivered: ["Teslim edildi", "success"],
  undelivered: ["Teslim edilemedi", "error"],
  returning: ["İade yolda", "warning"],
  returned: ["İade edildi", "error"],
  cancelled: ["İptal edildi", "error"],
  lost: ["Kayıp", "error"],
  damaged: ["Hasarlı", "error"],
  unknown: ["Bilinmeyen durum", "neutral"],
};

const FOLD: Record<string, string> = { ç: "c", ğ: "g", ı: "i", ö: "o", ş: "s", ü: "u", â: "a", î: "i", û: "u" };
const fold = (v: string) =>
  v.toLocaleLowerCase("tr-TR").replace(/\u0307/g, "").replace(/[çğıöşüâîû]/g, (c) => FOLD[c] || c).replace(/[^a-z0-9]+/g, " ").trim();

export function hepsiJetStage(raw?: string): HepsiJetStage {
  const text = String(raw ?? "").trim();
  if (!text) return "created";
  return CODES[text.replace(/[\s-]+/g, "_").toUpperCase()] || COMPILED.find(([, re]) => re.test(fold(text)))?.[0] || "unknown";
}
export const hepsiJetStatusText = (raw?: string) => STAGES[hepsiJetStage(raw)][0];
export const hepsiJetStatusKind = (raw?: string): StatusKind => STAGES[hepsiJetStage(raw)][1];
// Yoklaması duran durumlar (web terminal).
export const hepsiJetDone = (raw?: string) => ["delivered", "returned", "cancelled"].includes(hepsiJetStage(raw));
