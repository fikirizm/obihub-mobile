// Faz 0 doğrulaması için sahte ObiHub API'si. Yalnızca yerel test; gerçek veri içermez.
// Davranış: GET /__mode?session=ok|expired|locked&parasut=1|0
const http = require("http");

// Amazon stok gönderim bloğu (SP-API Listings yetkisi yok); /__mode?amzBlock=0 kapatır.
function amazonBlock() {
  if (state.amzBlock === "0") return null;
  const at = Date.now();
  return { code: "AMAZON_LISTINGS_ACCESS_DENIED", message: "Amazon stok gönderimi için SP-API Listings yetkisi gerekiyor. Amazon uygulama yetkilerini güncelleyip yeniden bağlanın.",
    at: new Date(at).toISOString(), retry_at: new Date(at + 24 * 3600 * 1000).toISOString() };
}
const state = { session: "ok", parasut: "1" };
const now = () => new Date().toISOString();

const NAMES = ["Ayşe Yılmaz", "Mehmet Demir", "Elif Kaya", "Can Öztürk", "Zeynep Arslan", "Burak Şahin", "Selin Aydın"];
const CHANNELS = [
  { integration_id: "i1", provider: "woocommerce", prefix: "WC" },
  { integration_id: "i2", provider: "trendyol", prefix: "TY" },
  { integration_id: "i3", provider: "hepsiburada", prefix: "HB" },
];
const STATUSES = ["pending", "processing", "shipped", "shipped", "delivered", "delivered", "delivered", "cancelled"];
const orders = Array.from({ length: 74 }, (_, i) => {
  const ch = CHANNELS[i % CHANNELS.length];
  const when = new Date(Date.now() - i * 5 * 3600 * 1000).toISOString();
  return {
    id: `o${i + 1}`,
    channel: ch.provider,
    integration_id: ch.integration_id,
    cargo_status: null,
    cargo_tracking: null,
    channel_order_id: `${ch.prefix}-${1000 + i}`,
    customer_name: NAMES[i % NAMES.length],
    total_amount: Math.round((149.9 + ((i * 137) % 2400)) * 100) / 100,
    currency: "TRY",
    status: STATUSES[i % STATUSES.length],
    order_date: when,
    created_at: when,
    items: [{ product_name: "Deneme Ürün", sku: `SKU-${i}`, quantity: 1 + (i % 3), unit_price: 149.9 }],
  };
});

// Dalga 1 tohumları: o1 (Woo) HepsiJet barkodlu, o2 (Trendyol) işleme alınmayı bekliyor, o5 (Trendyol) faturalı,
// o8 ve o16 mağazada silinmiş.
Object.assign(orders[0], { cargo_barcodes: [{ barcode: "HJ100200300" }, { barcode: "HJ100200301" }], cargo_tracking: "HJ100200301" });
Object.assign(orders[1], { trendyol_status: "Created" });
// Sipariş ayrıntısı premium turu (PM 13 Kas 2026): o1 müşteri iletişimi + c1 carisiyle eşleşir, ürün görseli, KDV ve indirim;
// o2 (Trendyol) yalnız teslimat adresi (pazaryeri telefon / e-posta göndermez).
Object.assign(orders[0], {
  customer_name: "Elif Kaya", customer_phone: "0555 111 22 33", customer_email: "elif.kaya@example.test",
  shipping_address: "Moda Cad. No:12 D:4\nKadıköy / İstanbul", total_amount: 419.7,
  items: [
    { product_name: "Seramik Kupa", sku: "SKU-1", quantity: 2, unit_price: 149.9, total_price: 299.8, vat_rate: 20, image_url: "http://localhost:8799/__img/urun-1.png" },
    { product_name: "Bambu Altlık", sku: "SKU-2", quantity: 1, unit_price: 149.9, total_price: 149.9, vat_rate: 20, image_url: "http://localhost:8799/__img/urun-2.png" },
  ],
});
Object.assign(orders[1], { shipping_address: "Atatürk Mah. 1203 Sk. No:5\nBornova / İzmir" });
// 13 Kas 2026 sözleşmesi: o1 sunucu dökümü + adres parçaları + fatura adresi; bir "gönderime hazır" ve bir iade (iç durum iptal,
// kanal ham durumu iade) siparişi.
Object.assign(orders[0], {
  shipping_district: "Kadıköy", shipping_city: "İstanbul", shipping_postcode: "34710", shipping_country: "TR",
  billing_address: "Kaya Kozmetik Ltd., Bağdat Cad. 200, Maltepe, İstanbul",
  amount_breakdown: { subtotal: "449.70", shipping: "0.00", discount: "30.00", tax: null, total: "419.70" },
});
orders[9].status = "ready_to_ship";
// Dalga 5a: pazaryeri iade talebi işareti.
orders[1].return_request = { state: "requested", label: "İade talebi", claim_id: "cl1", provider: "trendyol", reason: "Beden uymadı" };
Object.assign(orders[23], { hepsiburada_status: "Returned" });
// backend/order_status.py group_filter ile aynı bölünme (her sipariş tam bir grup).
function orderGroup(o) {
  const raw = [o.trendyol_status, o.hepsiburada_status, o.wc_status, o.n11_status].some((v) => /^(returned|refunded|refund)$/i.test(String(v || "")));
  if (["returned", "refunded"].includes(o.status) || (["cancelled", "deleted"].includes(o.status) && raw)) return "returned";
  if (o.status === "completed") return "delivered";
  if (/^undelivered$/i.test(String(o.trendyol_status || o.hepsiburada_status || ""))) return "shipped";
  if (o.status === "processing") return "ready_to_ship";
  if (["ready_to_ship", "shipped", "delivered", "cancelled", "deleted"].includes(o.status)) return o.status;
  // Durum standardı (30 Kas): pazaryeri siparişi ödenmiş gelir; yalnız ham durum ödeme bekliyorsa Bekleyen.
  const mp = ["trendyol", "hepsiburada", "n11", "idefix", "pazarama", "amazon"].includes(String(o.channel || ""));
  return !mp || /^awaiting$/i.test(String(o.trendyol_status || "")) ? "pending" : "ready_to_ship";
}
// 30 Kas: kanal "teslim edilemedi" diyen Trendyol siparişi (Kargoda + turuncu uyarı).
const undel = orders.find((o) => o.channel === "trendyol" && o.status === "shipped");
if (undel) Object.assign(undel, { trendyol_status: "UnDelivered" });
Object.assign(orders[4], { parasut_invoice_id: "inv1", invoice_number: "OBI2026000123" });
orders[7].status = "deleted";
// Faz A: ObiHub web mağaza siparişi (havale bekleniyor) en üstte; onay: POST /settings/website/transfers/{id}/confirm.
const reviews = [
  { id: "rv1", product_name: "Seramik Kupa", author_name: "Ayşe Yılmaz", rating: 5, title: "Çok beğendim", body: "Paketleme özenliydi, kupa beklediğimden kaliteli.", status: "pending", verified_buyer: true, created_at: "2026-12-16T09:30:00+00:00", reply: null, revision: 1 },
  { id: "rv2", product_name: "Bambu Altlık", author_name: "Mehmet Kaya", rating: 3, title: "", body: "Rengi fotoğraftakinden bir ton koyu geldi.", status: "pending", verified_buyer: false, created_at: "2026-12-15T14:05:00+00:00", reply: null, revision: 1 },
  { id: "rv3", product_name: "Seramik Kupa", author_name: "Zeynep Demir", rating: 4, title: "Güzel", body: "Hızlı geldi.", status: "published", verified_buyer: true, created_at: "2026-12-10T11:00:00+00:00", reply: { text: "Teşekkür ederiz!", created_at: "2026-12-11T08:00:00+00:00" }, revision: 2 },
];
orders.unshift({ ...orders[1], return_request: null, id: "ow1", channel: "website", integration_id: "website:u1", channel_order_id: "OWabc123", customer_name: "Ayşe Yılmaz", dealer_customer_id: "c1", dealer_group_id: "g1",
  status: "pending", payment_status: "awaiting_transfer", payment_method: "bank_transfer", shipping_fee: 49.9, total_amount: 1249.9,
  created_at: new Date().toISOString(), order_date: new Date().toISOString(),
  invoice_details: { kind: "company", same_as_shipping: true, company_name: "Örnek Ticaret A.Ş.", tax_office: "Kadıköy", tax_number: "1234567890" },
  shipping_address_details: { neighborhood: "Moda Mah.", address_detail: "Bahariye Cad. No 12 D 3", district: "Kadıköy", city: "İstanbul", postcode: "34710" } });
// 30 Kas: kartla 3 taksit ödenmiş web siparişi (vade farkı bilgi amaçlı, tutar değişmez).
orders.splice(1, 0, { ...orders[0], id: "ow2", channel_order_id: "OWcard33", customer_name: "Mert Kaya", status: "processing", payment_status: "paid", payment_method: "paytr", payment_installment_count: 3, payment_installment_surcharge: 45.5 });
orders[16].status = "deleted";
// T-0226: teslim edilmiş web siparişinde iade talebi (sözleşme §5). /__mode?retNoContact=1 → teslim alacak kişi eksik.
orders.splice(2, 0, { ...orders[0], id: "ow3", channel_order_id: "1042", customer_name: "Selin Arslan", status: "delivered", payment_status: "paid", payment_method: "paytr",
  return_request: { provider: "website", claim_id: "ret1", state: "requested", label: "İade talebi", open: true } });
const webReturn = { id: "ret1", number: "1042-1", order_id: "ow3", source: "member", status: "requested", status_text: "Talep alındı", created_at: "2026-12-16T09:00:00+00:00",
  reason_label: "Ürün kusurlu ya da hasarlı", note: "Kapak kırık geldi.", photo_count: 2, items: [{ line: 0, product_name: "Jel 60 g", quantity: 1 }], reject_reason: null,
  pickup: { method: null, date: null, place: "Moda, Kadıköy / İstanbul", error: null }, shipment: null, refund: { state: "none", at: null }, refund_due_at: null,
  actions: { approve: true, reject: true, reschedule: false, receive: false, refunded: false } };
let returnContact = true;
// 30 Kas koli sözleşmesi: yeni sunucu sipariş ayrıntısında hb_parcel_count / trendyol_parcel_count alanlarını (null da olsa) döndürür.
for (const o of orders) if (["hepsiburada", "trendyol"].includes(o.channel)) Object.assign(o, { hb_parcel_count: o.hb_parcel_count ?? null, trendyol_parcel_count: null });
// Kendi kargo koli sözleşmesi: pazaryeri dışı siparişte total_parcels (null da olsa) gelir.
for (const o of orders) if (!["hepsiburada", "trendyol", "n11", "idefix", "pazarama"].includes(o.channel)) o.total_parcels = o.total_parcels ?? null;

let obiUsed = 12;
const obiConvs = [
  { id: "oc0", title: "Trendyol stok neden gitmiyor?", status: "escalated", user_turns: 2, ticket_id: "t1", ticket_code: "DST-40011", updated_at: "2026-11-27T10:00:00Z",
    messages: [{ id: "x1", role: "user", content: "Trendyol stok neden gitmiyor?" }, { id: "x2", articles: [{ kind: "record", title: "78 Event ekstresi", route: "/panel/musteriler/c1" }, { kind: "record", title: "Finans Merkezi", route: "/panel/finans" }], role: "assistant", content: "Ürün eşleşmesine bakalım: /panel/urunler ekranında ürünün Trendyol bağlantısını kontrol edin." }] },
];
const stockTransfers = [
  { id: "trf2", number: "TRF-2026-0002", name: "Mağazaya sevk", date: "2026-11-28", from_warehouse_id: "w1", to_warehouse_id: "w2", from_warehouse_name: "Ana depo", to_warehouse_name: "Mağaza deposu",
    note: "Hafta sonu vitrini", status: "applied", error: null, lines: [{ line_index: 0, product_id: "p1", product_name: "Seramik Kupa 350 ml", sku: "KUPA-01", quantity: 12, applied: true, reversed: false, warnings: [] }],
    parasut_sync: { status: "failed", retryable: true, error: { detail: "Paraşüt'e ulaşılamadı (zaman aşımı)." }, rejected: [] } },
  { id: "trf1", number: "TRF-2026-0001", name: "Depo transferi", date: "2026-11-20", from_warehouse_id: "w2", to_warehouse_id: "w1", from_warehouse_name: "Mağaza deposu", to_warehouse_name: "Ana depo",
    note: null, status: "cancelled", cancel_reason: "Yanlış depo seçildi", cancelled_at: "2026-11-20T12:10:00Z", error: null, parasut_sync: null,
    lines: [{ line_index: 0, product_id: "p2", product_name: "Defter A5", sku: "DFT-A5", quantity: 5, applied: true, reversed: true, warnings: [] }] },
];
const companyProfile = { title: "Deneme Ticaret Ltd. Şti.", legal_form: "limited", tax_office: "Kadıköy", tax_number: "1234567890", city: "İstanbul", district: "Kadıköy", email: "bilgi@ornek.test" };
const products = Array.from({ length: 48 }, (_, i) => ({
  id: `p${i + 1}`, name: `Deneme Ürün ${i + 1}`, sku: `SKU-${i + 1}`, barcode: `86900000${String(i + 1).padStart(5, "0")}`,
  stock: (i * 7) % 40, price: 99.9 + i * 12.5,
  ch: { i1: { stock: (i * 7) % 40, price: 109.9 + i * 12.5 }, i2: { stock: (i * 5) % 30, price: 119.9 + i * 12.5 }, i4: { stock: (i * 3) % 20, price: 129.9 + i * 12.5 } },
  // Dalga 2 / B1: p6 Trendyol'la eşleşmemiş; diğerleri iki mağazaya bağlı.
  links: i === 5 ? { woocommerce: `wc-${i + 1}` } : { woocommerce: `wc-${i + 1}`, trendyol: `ty-${i + 1}` },
  details: i === 5 ? { woocommerce: { integration_id: "i1" } } : { woocommerce: { integration_id: "i1" }, trendyol: { integration_id: "i2", barcode: `86900000${String(i + 1).padStart(5, "0")}` } },
}));
products[0].images = ["http://localhost:8799/__img/urun-1.png", "http://localhost:8799/__img/urun-2.png"];
// T-0227: kısa video (web T-0160 sözleşmesi: videos + media + PUT media/order).
const videoRow = (id) => ({ id, src: `http://localhost:8799/__img/klip.mp4?${id}`, poster: "http://localhost:8799/__img/klip.png", position: 1 });
products[0].videos = [videoRow("v1")];
const mediaOf = (p) => {
  const out = [...new Set([p.image_url, ...(p.images || [])].filter(Boolean))].map((src) => ({ type: "image", src }));
  [...(p.videos || [])].sort((a, b) => a.position - b.position).forEach((v) => out.splice(Math.min(v.position, out.length), 0, { type: "video", src: v.src, poster: v.poster }));
  return out;
};
products[0].image_url = products[0].images[0];
// Faz A: p2 için 2 adet web sepetinde rezerve (satılabilir = stok − rezerv).
products[1].web_reserved_quantity = 2;
// Faz A M4: p1 indirimli (normal 150, satış 99,90). M10: p1 biçimli açıklama, p2 düz açıklama.
products[0].description = "<p>Pamuklu <strong>kupa</strong></p><ul><li>Bulaşık makinesinde yıkanabilir</li></ul>";
products[1].description = "Düz metin açıklama.";
products[1].short_description = "Kısa açıklama.";
products[0].regular_price = 150;
// Trendyol mağaza ürünleri (source-products): p6 için barkodu aynı olan aday ve barkodu farklı bir aday.
const tySource = [
  { id: "ty-6", name: "Deneme Ürün 6 (Trendyol)", sku: "SKU-6", barcode: "8690000000006" },
  { id: "ty-6b", name: "Deneme Ürün 6 – Kırmızı", sku: "SKU-6-K", barcode: "8690000099906" },
  ...Array.from({ length: 30 }, (_, i) => ({ id: `ty-x${i}`, name: `Trendyol Ürünü ${i + 1}`, sku: `TY-${i + 1}`, barcode: `86999${String(i).padStart(8, "0")}` })),
];

// D-15 (/__mode?kasa=1): gruplu liste, arşiv, imleçli hareketler, açılış tarihi öncesi satırlar.
const kasaExtra = [
  { id: "prs-77", name: "Paraşüt Akbank", account_type: "bank", currency: "TRY", balance: 4200, group: "parasut", read_only: true, mirror: { provider: "parasut", synced_at: "2026-11-15T09:00:00Z" } },
  { id: "a-usd", name: "Dolar Hesabı", account_type: "bank", currency: "USD", balance: 1250, bank_name: "İş Bankası" },
  { id: "a-arch", name: "Eski Banka", account_type: "bank", currency: "TRY", balance: 500, archived: true },
  { id: "a-empty", name: "Boş Kasa", account_type: "cash", currency: "TRY", balance: 0 },
];
const kasaMoves = Array.from({ length: 62 }, (_, i) => {
  const day = 62 - i; // en yeni önce
  const inc = i % 3 !== 0;
  return { ...(i === 1 ? { tag_ids: ["tg1", "tg3"] } : {}), id: `mv-${i}`, entry_date: `2026-${day > 31 ? "10" : "11"}-${String(((day - 1) % 31) + 1).padStart(2, "0")}`, entry_type: i % 7 === 0 ? "transfer_out" : inc ? "income" : "expense", direction: i % 7 === 0 ? "out" : inc ? "in" : "out", amount: 100 + i * 5, description: i % 7 === 0 ? "Bankaya aktarım" : inc ? `Satış tahsilatı ${i}` : "Kırtasiye", related_account_name: i % 7 === 0 ? "Garanti Ticari" : "", counterparty_name: inc && i % 2 ? "Deniz Ltd" : "", source: { type: "manual", label: "Elle girilen hareket" }, running_balance: i >= 58 ? null : 12450.75 - i * 40, before_opening: i >= 58 };
});
// B: ortak sınıflandırma süzgeci (category_id, tags virgüllü, tag_mode any|all|untagged) — sunucu parse_classification_filter.
function classMatch(row, sp) {
  const cat = sp.get("category_id"); const tags = (sp.get("tags") || "").split(",").filter(Boolean); const mode = sp.get("tag_mode") || "any";
  const rc = row.classification || row; const rt = Array.isArray(rc.tag_ids) ? rc.tag_ids : [];
  if (cat && rc.category_id !== cat) return false;
  if (mode === "untagged") return rt.length === 0;
  if (tags.length) return mode === "all" ? tags.every((t) => rt.includes(t)) : tags.some((t) => rt.includes(t));
  return true;
}
const accounts = [
  { id: "a1", name: "Nakit Kasa", account_type: "cash", currency: "TRY", balance: 12450.75, is_default: true },
  { id: "a2", name: "Garanti Ticari", account_type: "bank", currency: "TRY", balance: 86320.1, bank_name: "Garanti BBVA", iban: "TR330006100519786457841326" },
  { id: "a3", name: "POS (Kart)", account_type: "pos", currency: "TRY", balance: 0 },
  { id: "a4", name: "Eski Kasa", account_type: "cash", currency: "TRY", balance: 0, is_active: false },
  { id: "a5", name: "Dolar Hesabı", account_type: "bank", currency: "USD", balance: 1250, bank_name: "İş Bankası" },
];
// Dalga 3 / C2 gider durumları (detay + ödeme).
const expenseState = {
  "obihub:e1": { supplier: "Kargo Lojistik A.Ş.", doc: "ABC2026000123", kind: "import", total: "1840.60", remaining: 1840.6, levies: "0", status: "pending", payments: [], seenKeys: [] },
  // P5.3 dövizli borç (USD, fatura kuru 36,5): kalan döviz cinsinden.
  "obihub:e3": { supplier: "Acme Supplies Ltd", doc: "INV-US-9", kind: "manual", total: "3650.00", remaining: 3650, levies: "0", status: "pending", payments: [], seenKeys: [],
    fx: { currency: "USD", rate: "36.5", total: 100, remaining: 100 } },
  "obihub:e2": { supplier: "Ofis Kırtasiye", doc: "OK-77", kind: "manual", total: "1250.50", remaining: 1250.5, levies: "50.00", status: "overdue", payments: [{ id: "pp-old", date: "2026-10-25", amount: "0.00", currency: "TRY", account_name: "Nakit Kasa", status: "completed" }].slice(1), seenKeys: [] },
};
// Dalga 3 / C1: gelen fatura içeri alma durumları.
const importState = { in2: "applied" };
const remembered = {};
let refreshCalls = 0;
let otpTries = 0;
const notifPrefs = { new_order: true, sound: true, time_sensitive: false, show_amount: true, quiet_hours: { enabled: false, start: "23:00", end: "07:00", timezone: "Europe/Istanbul" },
  muted_channels: [], available_channels: [{ key: "trendyol", label: "Trendyol" }, { key: "hepsiburada", label: "Hepsiburada" }, { key: "woocommerce", label: "WooCommerce" }], registered_devices: 2, orders_view_allowed: true, sound_name: "cha_ching.wav" };
let mobileSessions = [
  { id: "s1", device_name: "iPhone 15", platform: "ios", app_version: "1.1.14", created_at: "2026-11-15T09:00:00Z", last_used_at: "2026-11-15T17:00:00Z", ip_hint: "88.23.•.•", current: true },
  { id: "s2", device_name: "Ofis iPad", platform: "ios", app_version: "1.1.13", created_at: "2026-11-01T09:00:00Z", last_used_at: "2026-11-12T12:00:00Z", ip_hint: "85.10.•.•", current: false },
];
let currentRefresh = null;
const inboxDoc = (k, no, name, tax, date, amt, status, label, extra = {}) => ({ provider: "parasut", document_key: k, native_id: k, ettn: null, invoice_no: no, issue_date: date, supplier: { name, tax_no: tax },
  payable_amount: amt, tax_exclusive_amount: Math.round((amt / 1.2) * 100) / 100, currency: "TRY", provider_status: status, status, status_label: label, response_days_left: null, response_deadline: null,
  type_label: "e-Fatura · Temel", invoice_type_label: "Satış", imported_elsewhere: false, user_state: "new", archived: false, response_request: null, can_respond: false,
  import_status: "none", import_state: "not_imported", import_state_label: "İçeri alınmadı", ...extra });
const inboxDocs = [
  inboxDoc("in1", "ABC2026000123", "Kargo Lojistik A.Ş.", "1111111111", "2026-11-09", 1840.6, "awaiting_response", "Onay bekliyor", { response_days_left: 3, can_respond: true, type_label: "e-Fatura · Ticari",
    import_block: { code: "ACCEPT_REQUIRED", detail: "Önce faturayı kabul edin. Bu ticari fatura onay bekliyor; kabul etmeden gider ve borç olarak içeri alınamaz." } }),
  inboxDoc("in3", "TED2026000777", "Ofis Kırtasiye", "2222222222", "2026-11-12", 412.5, "accepted_basic", "Kabul edildi (temel)"),
  inboxDoc("in4", "PRS2026000010", "Yazılım Ltd.", "3333333333", "2026-11-05", 2400, "accepted_basic", "Kabul edildi (temel)", { import_state: "imported_elsewhere", import_state_label: "Paraşüt'te içeri alındı" }),
  inboxDoc("in5", "RED2026000001", "Hatalı Tedarik", "4444444444", "2026-11-01", 999, "rejected", "Reddedildi"),
  inboxDoc("in6", "ARS2026000002", "Eski Tedarikçi", "5555555555", "2026-10-20", 150, "accepted_basic", "Kabul edildi (temel)", { archived: true }),
];
const posSales = [];
const entryKeys = new Set();
const hjCustomers = [
  { id: "hc1", full_name: "Ayşe Demir", phone: "05551112233", city: "İstanbul", town: "Kadıköy", district: "Moda", address_line: "Moda Cad. 1" },
  ...Array.from({ length: 14 }, (_, i) => ({ id: "hc" + (i + 2), full_name: ["Örnek Butik", "Demo Spor", "Örnek Kafe", "Demo Kırtasiye", "Örnek Ofis", "Demo Lojistik", "Örnek Kozmetik"][i % 7] + " " + (i + 1), phone: "0555000" + String(1000 + i), city: i % 2 ? "Ankara" : "İzmir", town: "Merkez", district: "Örnek Mah.", address_line: "Örnek Sk. " + (i + 1) })),
];
const hjShipments = [];
const entries = [
  { id: "e1", account_id: "a1", entry_type: "income", amount: 1250, entry_date: "2026-11-10", description: "Nakit satış" },
  { id: "e2", account_id: "a1", entry_type: "expense", amount: 380.5, entry_date: "2026-11-09", description: "Kargo malzemesi" },
];
// Pazaryeri iade talepleri (mock).
const mpReturns = [
  { id: "mr1", provider: "trendyol", order_number: "TY-10421", state: "requested", state_label: "İade talebi", claimed_at: "2026-11-21T09:30:00Z", reason: "Beden uymadı",
    lines: [{ name: "Pamuklu Tişört M", quantity: 2 }], stock_advice: { state: "suggested", message: "Ürün size ulaşınca 2 adedi stoğa geri alın (Ürünler → stok düzelt)." } },
  { id: "mr2", provider: "hepsiburada", order_number: "HB-88213", state: "approved", state_label: "İade onaylandı", claimed_at: "2026-11-19T14:00:00Z", reason: "Hasarlı ürün",
    lines: [{ sku: "KUPA-01", quantity: 1 }], stock_advice: { state: "already_restored", message: "Sipariş iade edildi olarak işlendi; stok zaten geri alındı." } },
  { id: "mr3", provider: "trendyol", order_number: "TY-10002", state: "rejected", state_label: "İade reddedildi", claimed_at: "2026-11-15T08:00:00Z", reason: "",
    lines: [{ barcode: "8690000000005", quantity: 1 }], stock_advice: { state: "none", message: "" } },
  // Dalga 2A aksiyon örnekleri: HB ön onay (409 dener), İdefix ret talebi + ürün ulaştı, Pazarama doğrulanmadı.
  { id: "mr4", provider: "hepsiburada", order_number: "HB-90001", state: "requested", state_label: "İade talebi", claimed_at: "2026-11-27T11:00:00Z", reason: "Ürünü beğenmedi",
    status_raw: "AwaitingPreApproval", lines: [{ name: "Seramik Kupa", quantity: 1 }], stock_advice: { state: "none", message: "" } },
  { id: "mr5", provider: "idefix", order_number: "IDX-5521", state: "requested", state_label: "İade talebi", claimed_at: "2026-11-26T10:00:00Z", reason: "Kusurlu",
    status_raw: "waiting_vendor_approve", lines: [{ name: "Defter A5", quantity: 3 }], stock_advice: { state: "none", message: "" } },
  { id: "mr6", provider: "pazarama", order_number: "PZ-771", state: "requested", state_label: "İade talebi", claimed_at: "2026-11-25T10:00:00Z", reason: "",
    lines: [{ name: "Kalem seti", quantity: 1 }], stock_advice: { state: "none", message: "" } },
];
// Dalga 1B müşteri soruları (mock): bekleyen (acil), onay bekleyen, cevaplanan, yeni "unknown" durumu, cevaplanamayan kanal.
const mpQuestions = [
  { id: "q1", provider: "trendyol", provider_label: "Trendyol", kind: "product", question: "Bu kupanın hacmi kaç ml? Bulaşık makinesinde yıkanabilir mi?", customer_name: "Ayşe K.",
    product: { name: "Seramik Kupa 350 ml", stock_code: "KUPA-01", barcode: "8690000000012", url: "https://www.trendyol.com/" }, created_at: "2026-11-28T07:10:00Z",
    answer_deadline: "2026-11-28T22:00:00Z", deadline_source: "estimated", remaining_seconds: 5 * 3600, status: "waiting", status_label: "Cevap bekliyor", can_answer: true, rules: { min: 10, max: 2000 }, answer: null, answer_note: "" },
  { id: "q2", provider: "hepsiburada", provider_label: "Hepsiburada", kind: "order", order_number: "HB-90001", subject: "Kargo", question: "Siparişim ne zaman kargoya verilir?", customer_name: "Mehmet T.",
    product: null, created_at: "2026-11-27T12:00:00Z", answer_deadline: "2026-11-30T12:00:00Z", deadline_source: "marketplace", remaining_seconds: 2 * 86400 + 3600, status: "waiting", status_label: "Cevap bekliyor",
    can_answer: true, rules: { min: 0, max: 2000 }, answer: null, answer_note: "Pazaryeri önceki cevabı kabul etmedi: iletişim bilgisi içeriyor. Soruyu yeniden cevaplayın." },
  { id: "q3", provider: "idefix", provider_label: "İdefix", kind: "product", question: "A5 defter çizgili mi?", customer_name: "Zeynep", product: { name: "Defter A5" }, created_at: "2026-11-26T09:00:00Z",
    status: "verifying", status_label: "Onay bekleniyor", can_answer: false, rules: { min: 0, max: 1000 }, answer: { text: "Evet, çizgili 80 yaprak.", source: "obihub", by: "Ece Yılmaz", at: "2026-11-26T10:00:00Z", pending: true }, answer_note: "Cevap gönderildi, pazaryeri onayı bekleniyor." },
  { id: "q4", provider: "trendyol", provider_label: "Trendyol", kind: "product", question: "Beden tablosu var mı?", customer_name: "Can", product: { name: "Pamuklu Tişört M" }, created_at: "2026-11-25T09:00:00Z",
    status: "answered", status_label: "Cevaplandı", can_answer: false, rules: { min: 10, max: 2000 }, answer: { text: "Ürün görsellerinde beden tablosu bulunuyor.", source: "marketplace", at: "2026-11-25T11:00:00Z" }, answer_note: "" },
  { id: "q5", provider: "hepsiburada", provider_label: "Hepsiburada", kind: "product", question: "Garanti süresi nedir?", customer_name: "Elif", product: { name: "Termos 500 ml" }, created_at: "2026-11-24T09:00:00Z",
    status: "unknown", status_label: "Durum doğrulanamadı", can_answer: false, rules: { min: 0, max: 2000 }, answer: null, answer_note: "" },
];
// Dalga 2B hakedişler (mock).
const mpFinance = { jobs: {} };
// marketplace_return_actions.capabilities sadeleştirilmiş eşi (mock).
function mpCaps(r) {
  const act = r.action || {};
  const c = { support: { trendyol: "supported", hepsiburada: "supported", idefix: "supported" }[r.provider] || (r.provider === "pazarama" ? "unverified" : "unsupported"),
    note: r.provider === "pazarama" ? "Pazarama panelinden işlem yapın (API belgesi doğrulanmadı)." : "", approve: false, reject: false, reject_mode: null, reject_hint: "",
    preapprove: false, delivered: false, blocked_reason: "", pending: act.state === "pending", unknown: act.state === "unknown",
    done: act.state === "done" ? act.type : null, last_error: act.state === "failed" ? act.error : "" };
  if (c.support !== "supported" || r.state !== "requested") return c;
  const open = !["pending", "done", "unknown"].includes(act.state);
  if (r.provider === "trendyol") Object.assign(c, { approve: open, reject: open, reject_mode: "direct" });
  if (r.provider === "hepsiburada") Object.assign(c, { approve: open, reject: open, reject_mode: "direct", preapprove: open && r.status_raw === "AwaitingPreApproval" && !r.preapproved });
  if (r.provider === "idefix") Object.assign(c, { approve: open, reject: open, reject_mode: "request", reject_hint: "Ret talebi gönder, kararı İdefix verir.", delivered: open && !r.delivered });
  return c;
}
// Çalışanlar (mock).
const employees = [
  { id: "emp-1", name: "Ece Yılmaz", title: "Kasiyer", phone: "0532 111 22 33", email: "", iban: "", notes: "", archived: false,
    entries: [{ id: "x1", date: "2026-11-10", label: "Avans", side: "debit", amount: "500.00", currency: "TRY", kind: "payment", reversed: false, transaction_id: "tx1", can_void: true, reference: "Nakit Kasa" },
      { id: "x2", date: "2026-11-18", label: "Fatura OK-77 cebinden", side: "credit", amount: "1250.50", currency: "TRY", kind: "accrual", reversed: false, transaction_id: null, can_void: false, pocket: true }] },
  { id: "emp-2", name: "Can Demir", title: "Depo", phone: "", email: "", iban: "", notes: "", archived: false, entries: [] },
];
// Kanal sipariş faturası ayarı (mock): eski Paraşüt ödeme ayarı açık, kasa seçilmemiş → uyarı.
const integInvoice = { i2: { auto_create_invoice: true, invoice_statuses: ["Shipped"], mark_as_paid: true, payment_account_id: "prs-1", auto_create_e_document: true } };
// Faz C5 kanaldan ürün çekme (mock).
const ciRuns = {}; const ciJobs = {}; const ciQueue = [];
// KDV açılış devri (mock).
const vatCarry = { opening: null };
// Netgsm SMS durumu (mock; gerçek şifre tutulmaz).
const sms = { connected: false, username: "", enabled: false, sender: "", encoding: "TURKISH", store_name: "Deneme Mağaza", revision: 1,
  channels: { website: true, woocommerce: false },
  rules: { created: { enabled: true, text: "Merhaba [ad], [siparis_no] numaralı siparişiniz alındı. [magaza]" }, shipped: { enabled: false, text: "" }, delivered: { enabled: false, text: "" }, cancelled: { enabled: false, text: "" }, admin_created: { enabled: false, text: "Yeni sipariş: [siparis_no] [tutar]", phones: [] } },
  senders: [{ name: "DENEMEMGZ", type: "ALPHANUMERIC", usable: true }, { name: "8501234567", type: "SUBSCRIBER_NUMBER", usable: true }, { name: "ESKIBASLIK", type: "ALPHANUMERIC", usable: false, reason: "ROUTING_CODE_MISSING" }],
  campaigns: [] };
const parties = [
  { id: "c9", name: "Hareketli Cari Ltd.", source: "registered", balance: 0, has_activity: true, payments: [], category_id: "pc2", tag_ids: [] },
  { id: "c1", name: "Elif Kaya", phone: "0555 111 22 33", source: "registered", balance: 4725, advance: 250, payments: [],
    // P11: cari tahsilatı (faturaya dağıtılmış) — ekstrede düzenle / sil
    collections: [{ id: "cp1", type: "customer", amount: "1500.00", currency: "TRY", date: "2026-11-05", method: "havale", note: "Kasım ödemesi", account_id: "a2", invoices: [{ invoice_id: "li1", invoice_number: "OBI2026101", amount: "1500.00" }], parasut: false }] },
  { id: "c2", name: "Can Öztürk", email: "can@example.test", source: "registered", balance: 12850.5, payments: [], category_id: "pc1", tag_ids: ["tg1", "tg2", "tg3", "tg4", "tg9"] },
  { id: "c3", name: "Tedarikçi A.Ş.", contact_role: "supplier", source: "registered", balance: -9400, payments: [] },
  { id: "c4", name: "Usta Market", contact_role: "supplier", source: "registered", balance: 0, payments: [] },
  { id: "e:ayse@example.test", name: "Ayşe Yılmaz", source: "orders", balance: 0, payments: [] },
];
const localInvoices = [
  { id: "li1", invoice_number: "OBI2026101", status: "gecikti", display_status: "gecikti", money_state: "overdue", customer_id: "c1", customer_name: "Elif Kaya", issue_date: "2026-10-20", due_date: "2026-11-05", currency: "TRY", subtotal: 5166.67, discount_amount: 0, vat_amount: 1033.33, total: 6200, paid_amount: 2125, remaining_amount: 4075,
    payments: [{ id: "ip1", amount: 400, date: "2026-11-06", method: "nakit", notes: "Elden", account_id: "a1", parasut_synced: true }, { id: "cp1", amount: 1500, date: "2026-11-05", method: "havale", source: "customer_payment" },
      { id: "ip2", amount: 100, date: "2026-11-07", method: "havale", account_id: "a2", parasut_sync_state: "failed", parasut_sync_error: "Paraşüt hesabı kapalı" },
      { id: "ip3", amount: 50, date: "2026-11-08", method: "nakit", account_id: "a1", parasut_synced: false },
      { id: "ip4", amount: 75, date: "2026-10-25", method: "nakit", account_id: "a1", parasut_sync_state: "not_sent" }], voided_payments: [], parasut_invoice_id: "ps0", items: [{ name: "Deneme Ürün 3", quantity: 4, unit_price: 1291.67, vat_rate: 20, total: 6200 }] },
  { id: "li2", invoice_number: "", status: "taslak", display_status: "taslak", money_state: "not_issued", customer_name: "Can Öztürk", issue_date: "2026-11-10", due_date: "2026-11-22", currency: "TRY", subtotal: 10708.75, discount_amount: 0, vat_amount: 2141.75, total: 12850.5, paid_amount: 0, remaining_amount: 12850.5, payments: [], items: [{ name: "Deneme Ürün 9", quantity: 10, unit_price: 1070.88, vat_rate: 20, total: 12850.5 }], notes: "Teslimat 15 Kasım." },
  // P8: c1'in ikinci açık faturası ve bir taslağı (K4: taslağa dağıtım yok; sahte sunucu taslağı da döndürür, istemci eler)
  { id: "li4", invoice_number: "OBI2026110", status: "gonderildi", display_status: "gonderildi", money_state: "pending", customer_id: "c1", customer_name: "Elif Kaya", issue_date: "2026-11-01", due_date: "2026-11-25", currency: "TRY", subtotal: 750, discount_amount: 0, vat_amount: 150, total: 900, paid_amount: 0, remaining_amount: 900, payments: [], voided_payments: [], items: [{ name: "Deneme Ürün 5", quantity: 1, unit_price: 750, vat_rate: 20, total: 900 }] },
  { id: "li5", invoice_number: "", status: "taslak", display_status: "taslak", money_state: "not_issued", customer_id: "c1", customer_name: "Elif Kaya", issue_date: "2026-11-12", due_date: "2026-11-30", currency: "TRY", subtotal: 100, discount_amount: 0, vat_amount: 20, total: 120, paid_amount: 0, remaining_amount: 120, payments: [], voided_payments: [], items: [] },
  { id: "li3", invoice_number: "OBI2026102", status: "gecikti", display_status: "gonderildi", money_state: "pending", customer_name: "Acme GmbH", issue_date: "2026-11-08", due_date: "2026-12-08", currency: "USD", subtotal: 1000, discount_amount: 0, vat_amount: 200, total: 1200, paid_amount: 0, remaining_amount: 1200, payments: [], items: [{ name: "İhracat", quantity: 1, unit_price: 1000, vat_rate: 20, total: 1200 }] },
];
// Toplu sürüm 1 (G2 §5 örneği): P1 belgesi — ara toplam indirimi, ÖTV/konaklama, tevkifat, stopaj; fatura ismi; Paraşüt'e resmileşmemiş.
// Dalga 2: kesilmiş iade faturası (iade e-belgesi) ve mahsup satırlı fatura.
localInvoices.push({ id: "li8", doc_schema: 1, invoice_number: "IADE2026001", invoice_type: "iade", return_kind: "iade_faturasi", status: "gonderildi", display_status: "gonderildi", money_state: "refund",
  customer_id: "c1", customer_name: "Elif Kaya", issue_date: "2026-11-16", due_date: "2026-11-16", currency: "TRY", subtotal: 100, discount_amount: 0, vat_amount: 20, total: 120, paid_amount: 0, remaining_amount: 0, payments: [], items: [] });
localInvoices.push({ id: "li9", doc_schema: 1, invoice_number: "OBI2026150", invoice_type: "satis", status: "gonderildi", display_status: "gonderildi", money_state: "partial",
  customer_id: "c1", customer_name: "Elif Kaya", issue_date: "2026-11-10", due_date: "2026-11-30", currency: "TRY", subtotal: 1000, discount_amount: 0, vat_amount: 200, total: 1200, paid_amount: 400, remaining_amount: 800,
  payments: [{ id: "pof1", amount: 400, date: "2026-11-15", method: "mahsup", source: "offset", offset_id: "op-offset-0001", parasut_sync_state: "local_only" }], items: [] });
// 24 Kas edoc-retry: Paraşüt'te faturası oluşmuş, e-belgesi alıcı il/ilçe/VKN eksiğinden düşmüş fatura.
localInvoices.push({ id: "li10", doc_schema: 1, invoice_number: "OBI2026160", invoice_type: "satis", status: "gonderildi", display_status: "gonderildi", money_state: "pending",
  edoc_state: "failed", edoc_error: "Alıcı il, ilçe ve VKN/TCKN bilgisi eksik.", parasut_invoice_id: "prs-inv-10", category_id: "sc1", tag_ids: ["tg1"],
  customer_id: "c2", customer_name: "Can Öztürk", issue_date: "2026-11-24", due_date: "2026-12-24", currency: "TRY", subtotal: 500, discount_amount: 0, vat_amount: 100, total: 600, paid_amount: 0, remaining_amount: 600,
  payments: [], items: [{ line_key: "l-10", product_name: "Deneme Ürün 2", quantity: 1, unit_price: 500, vat_rate: 20, total: 600 }] });
// 25 Kas EDM e-Fatura: test ortamında kesilmiş, gönderimi başarısız (yeniden gönderilebilir), bir kez yeniden gönderilmiş fatura.
localInvoices.push({ id: "li11", doc_schema: 1, invoice_number: "OBI2026170", invoice_type: "satis", status: "resmilesti", display_status: "resmilesti", money_state: "pending",
  edoc_state: "done", edoc_provider: "edm_efatura", edoc_kind: "e_arsiv", edoc_remote_state: "failed", edoc_remote_code: "SEND - FAILED", official_number: "EDM2026000000012",
  edoc_ettn: "5f1c2a90-3b7e-4c1d-9a2e-0c4b7d1e8a33", edoc_previous_ettns: ["0a9e4d1c-77b2-4f5a-8c31-2e6f9b0d4c11"], edoc_test_mode: true, edoc_internet_sale: true,
  customer_id: "c1", customer_name: "Elif Kaya", issue_date: "2026-11-25", due_date: "2026-12-25", currency: "TRY", subtotal: 250, discount_amount: 0, vat_amount: 50, total: 300, paid_amount: 0, remaining_amount: 300,
  payments: [], items: [{ line_key: "l-11", product_name: "Deneme Ürün 4", quantity: 1, unit_price: 250, vat_rate: 20, total: 300 }] });
// Dalga 1: resmileşmiş e-Arşiv fatura (e-belge iptali, resmi PDF).
localInvoices.push({ id: "li7", doc_schema: 1, invoice_number: "OBI2026140", invoice_type: "satis", status: "resmilesti", display_status: "resmilesti", money_state: "pending", edoc_state: "done", edoc_type: "e_archive", parasut_invoice_id: "prs-inv-7",
  customer_id: "c1", customer_name: "Elif Kaya", issue_date: "2026-11-15", due_date: "2026-11-30", currency: "TRY", subtotal: 1000, discount_amount: 0, vat_amount: 200, total: 1200, paid_amount: 0, remaining_amount: 1200,
  payments: [], items: [{ line_key: "l-7", product_name: "Danışmanlık", quantity: 1, unit_price: 1000, vat_rate: 20, total: 1200 }], actions: { cancel_edoc: true, official_pdf: true, cancel: true } });
localInvoices.push({ id: "li6", doc_schema: 1, invoice_number: "OBI2026120", document_name: "Kasım danışmanlık", status: "gonderildi", display_status: "gonderildi", money_state: "pending", lifecycle: "issued",
  customer_id: "c2", customer_name: "Can Öztürk", issue_date: "2026-11-14", due_date: "2026-12-14", currency: "TRY", subtotal: 1150, discount_amount: 150, vat_amount: 201.25, other_taxes_total: 2.88,
  withholding_total: 100.63, accommodation_tax_rate: "1", accommodation_tax_total: 11.5, stopaj_rate: "10", stopaj_total: 115, total: 1365.63, payable_amount: 1150, paid_amount: 0, remaining_amount: 1150,
  payments: [], voided_payments: [], items: [{ line_key: "l-aaaaaaaaaaaa", description: "Danışmanlık", quantity: 2, unit_price: 500, vat_rate: 20, line_total: 1035 }, { line_key: "l-bbbbbbbbbbbb", description: "Konaklama paketi", quantity: 1, unit_price: 300, vat_rate: 10, line_total: 319.13 }] });
// WP-21 teklifleri: q1 açık (düzenlenebilir), q2 faturaya çevrilmiş (li6), q3 süresi dolmuş.
localInvoices.push(
  { id: "q1", doc_schema: 1, invoice_type: "teklif", invoice_number: "TKL2026001", document_name: "Yıllık bakım", status: "taslak", quote_outcome: "open", valid_until: "2026-11-30",
    customer_id: "c2", customer_name: "Can Öztürk", issue_date: "2026-11-14", currency: "TRY", subtotal: 1000, discount_amount: 0, vat_amount: 200, total: 1200, paid_amount: 0, remaining_amount: 0,
    items: [{ line_key: "l-q1aaaaaaaaaa", description: "Bakım hizmeti", quantity: 1, unit: "ADET", unit_price: "1000", vat_rate: 20 }], payments: [], voided_payments: [] },
  { id: "q2", doc_schema: 1, invoice_type: "teklif", invoice_number: "TKL2026002", status: "taslak", quote_outcome: "accepted", converted_invoice_id: "li6", valid_until: "2026-11-20",
    customer_id: "c2", customer_name: "Can Öztürk", issue_date: "2026-11-10", currency: "TRY", subtotal: 1150, vat_amount: 201.25, total: 1365.63, items: [], payments: [], voided_payments: [] },
  { id: "q3", doc_schema: 1, invoice_type: "teklif", invoice_number: "TKL2026003", status: "taslak", quote_outcome: "open", valid_until: "2026-11-01",
    customer_name: "Elif Kaya", issue_date: "2026-10-20", currency: "TRY", subtotal: 500, vat_amount: 100, total: 600, items: [], payments: [], voided_payments: [] }
);
const QUOTE_FILTER = {
  open: (q) => !q.converted_invoice_id && (q.quote_outcome || "open") === "open" && !(q.valid_until && q.valid_until < "2026-11-15"),
  accepted: (q) => Boolean(q.converted_invoice_id) || q.quote_outcome === "accepted",
  rejected: (q) => !q.converted_invoice_id && q.quote_outcome === "rejected",
  expired: (q) => !q.converted_invoice_id && (q.quote_outcome === "expired" || ((q.quote_outcome || "open") === "open" && q.valid_until && q.valid_until < "2026-11-15")),
};
// G4-30 ayna denemesi: li4 Paraşüt'ten gelen salt okunur fatura; a2 Paraşüt hesabı.
{ const li4 = localInvoices.find((i) => i.id === "li4"); if (li4) Object.assign(li4, { source_kind: "parasut", read_only: true, mirror: { provider: "parasut", synced_at: "2026-11-15T10:00:00Z", state: "synced" } }); }
{ const a2 = accounts.find((a) => a.id === "a2"); if (a2) Object.assign(a2, { source_kind: "parasut", read_only: true, group: "parasut", actions: { add_movement: false } }); }
const VIEW_FILTER = {
  taslak: (i) => i.status === "taslak",
  kesildi: (i) => !["taslak", "iptal", "resmilesti"].includes(i.status) && i.edoc_state !== "done",
  resmilesti: (i) => i.status === "resmilesti" || i.edoc_state === "done",
  tahsil: (i) => !["taslak", "iptal"].includes(i.status) && i.remaining_amount > 0 && i.money_state !== "overdue",
  gecikmis: (i) => i.money_state === "overdue",
  iptal: (i) => i.status === "iptal" && !i.archived,
  arsiv: (i) => i.archived === true,
};
const payKeys = new Map(); // Aşama 4 P2: tahsilat işlem anahtarları (anahtar → ilk yanıt)
const tickets = [
  { id: "t1", ticket_code: "DST-00001234", topic: "Entegrasyon", subject: "Trendyol siparişleri gecikiyor", status: "waiting_customer", last_message_preview: "Mağaza kimliğinizi paylaşır mısınız?", last_message_at: new Date().toISOString(), unread_from_support: true,
    messages: [
      { id: "m1", sender_role: "user", message: "Trendyol siparişleri 20 dakika gecikmeyle geliyor.", created_at: new Date(Date.now() - 7200000).toISOString() },
      { id: "m2", sender_role: "super", sender_name: "ObiHub Destek", message: "Mağaza kimliğinizi paylaşır mısınız?", created_at: new Date(Date.now() - 3600000).toISOString() },
    ] },
];

const recon = [
  { id: "r1", product_id: "p4", product_name: "Deneme Ürün 4", sku: "SKU-4", program: "bizimhesap", remote_qty: 25, pending_out: 1, expected: 24, observed_stock: 21, diff: 3, status: "open" },
  { id: "r2", product_id: "p5", product_name: "Deneme Ürün 5", sku: "SKU-5", program: "bizimhesap", remote_qty: 20, pending_out: 0, expected: 20, observed_stock: 28, diff: -8, status: "open" },
];
const colKeys = new Map();
const transfers = [];
const trKeys = new Map();
const offers = [
  // Salt okuma Paraşüt teklifi örneği (15 Kas 2026: Paraşüt teklifleri mobilde yalnız görüntülenir).
  { id: "of1", description: "Ekim kampanyası", contact_name: "Elif Kaya", contact_email: "elif@example.test", status: "waiting", issue_date: "2026-10-25", due_date: "2026-11-25", currency: "TRL", net_total: 2400,
    line_items: [{ id: "x1", description: "Paket A", quantity: 2, unit_price: 1000, net_total: 2000 }] },
];
const offerKeys = new Map();
// P11: c1'in tahsilat satırları (cari tahsilatı + li1'in kendi tahsilatı); silinenler ters kayıtla.
function colLedgerRows(party) {
  const today = new Date().toISOString().slice(0, 10);
  const li1 = localInvoices.find((i) => i.id === "li1");
  const rows = [];
  const own = [...li1.payments, ...li1.voided_payments].filter((p) => p.source !== "customer_payment");
  for (const c of party.collections) {
    const col = { type: "customer", id: c.id, customer_id: party.id, amount: c.amount, currency: "TRY", date: c.date, method: c.method, note: c.note, account_id: c.account_id, allocated_amount: c.amount, invoices: c.invoices, parasut: false };
    rows.push({ id: "col-" + c.id, date: c.date, description: "Tahsilat (" + c.method + ")", credit: Number(c.amount), currency: "TRY", source: "customer_payment", reversed: Boolean(c.voided), actions: c.voided ? { edit: false, void: false } : { edit: true, void: true }, collection: c.voided ? null : col });
    if (c.voided) rows.push({ id: "rev-" + c.id, date: today, description: "Ters kayıt: tahsilat iptal edildi", debit: Number(c.amount), currency: "TRY", reversed: true, actions: null, collection: null });
  }
  for (const p of own) {
    const col = { type: "invoice", id: p.id, customer_id: party.id, invoice_id: "li1", invoice_number: "OBI2026101", amount: String(Number(p.amount).toFixed(2)), currency: "TRY", date: p.date, method: p.method, note: p.notes || "", account_id: p.account_id, parasut: Boolean(p.parasut_synced) };
    rows.push({ id: "col-" + p.id, date: p.date, description: "Fatura tahsilatı OBI2026101", credit: Number(p.amount), currency: "TRY", source: "invoice_payment", reversed: Boolean(p.voided), actions: p.voided ? { edit: false, void: false } : { edit: true, void: true }, collection: p.voided ? null : col });
    if (p.voided) rows.push({ id: "rev-" + p.id, date: today, description: "Ters kayıt: fatura tahsilatı iptal edildi", debit: Number(p.amount), currency: "TRY", reversed: true, actions: null, collection: null });
  }
  return rows;
}

function send(res, status, body) {
  res.writeHead(status, {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "*",
    "Access-Control-Allow-Methods": "*",
  });
  res.end(demoText(JSON.stringify(body)));
}

// Pazarlama ekran görüntüleri için demo modu (/__mode?demo=1): yanıtlardaki kişi, firma, mağaza ve ürün adları
// "Demo / Örnek" adlarla değişir. Veri yapısı ve tutarlar aynı kalır.
const DEMO_PRODUCTS = ["Seramik Kupa", "Pamuk Havlu", "Bambu Kesme Tahtası", "Cam Saklama Kabı", "Keten Masa Örtüsü", "Termos Matara", "Ahşap Servis Tabağı", "Aromalı Mum", "Örgü Battaniye", "Bakır Cezve"];
const DEMO_MAP = [
  ["Ayşe Yılmaz", "Örnek Butik"], ["Mehmet Demir", "Demo Kırtasiye"], ["Elif Kaya", "Örnek Kozmetik"], ["Can Öztürk", "Demo Elektronik Ltd."],
  ["Zeynep Arslan", "Örnek Ev Tekstili"], ["Burak Şahin", "Demo Spor"], ["Selin Aydın", "Örnek Kafe"], ["Acme GmbH", "Demo Export GmbH"],
  ["Tedarikçi A.Ş.", "Örnek Tedarik A.Ş."], ["Acme Ticaret A.Ş.", "Örnek Toptan A.Ş."], ["Acar Lojistik", "Demo Lojistik"],
  ["Kargo Lojistik A.Ş.", "Demo Kargo A.Ş."], ["Ofis Kırtasiye", "Örnek Ofis"], ["Ambalaj Ltd.", "Demo Ambalaj Ltd."],
  ["Deneme Kullanıcı", "Demo Ticaret A.Ş."], ["Deneme A.Ş.", "Demo Ticaret A.Ş."], ["Deneme Mağaza", "Demo Mağaza"],
];
function demoText(text) {
  if (state.demo !== "1") return text;
  let t = text.replace(/Deneme Ürün ?(\d*)/g, (_, n) => `Örnek ${DEMO_PRODUCTS[(Number(n || 1) - 1) % DEMO_PRODUCTS.length]}`);
  for (const [a, b] of DEMO_MAP) t = t.split(a).join(b);
  return t.replace(/test@example\.test/g, "demo@obihub.app");
}

http
  .createServer((req, res) => {
    const url = new URL(req.url, "http://x");
    const path = url.pathname.replace(/^\/api/, "");
    if (req.method === "OPTIONS") return send(res, 204, {});
    // Canlıyla aynı: HepsiJet entegrasyon kaydı değil, ayar (user_settings.hepsijet). /__mode?hj=0 → kurulu değil; hj=err → 500.
    if (path === "/referrals/config") return send(res, 200, { allowed_plans: ["x"], default_plan: "x" });
    // T-0086 kare mock'ları (yayın 31)
    const pendingInc = { count: 5, vat: "2385.07", vat_unknown_count: 1, currencies: [{ currency: "TRY", vat: "2385.07" }] };
    if (path === "/finance/dashboard-counters") return send(res, 200, { recurring: { active: 2, due_today: 0, due_week: 1, failing: 0 }, unsent: { count: 1, window_days: 90 }, incoming_pending: pendingInc });
    if (path === "/reports/vat") return send(res, 200, { currencies: [], pending_incoming: pendingInc });
    if (path === "/reports/products") {
      const row = (key, name, cat, q, net, vat, cost, profit, extra = {}) => ({ key, product_id: key, name, category_name: cat, quantity: q, net, vat, gross: net, cost, profit, margin_pct: profit ? "25.0" : null, line_count: 4, missing_cost_lines: 0, estimated_cost_lines: 0, ...extra });
      return send(res, 200, { group: url.searchParams.get("group") || "product", channels: ["invoice", "pos", "trendyol"], truncated: false, scope: { excluded_external: [{ currency: "TRY", count: 2, gross: "1840.00" }] },
        currencies: [{ currency: "TRY", totals: { quantity: "42", net: "36750.00", vat: "7350.00", gross: "44100.00", cost: "21400.00", profit: "9800.00", margin_pct: "31.4", missing_cost_lines: 4, estimated_cost_lines: 2 },
          rows: [row("p1", "Şehir bisikleti 28 jant", "Bisiklet", "6", "24000.00", "4800.00", "16000.00", "8000.00"), row("p2", "Kask M beden", "Aksesuar", "22", "9900.00", "1980.00", "5400.00", "1800.00", { estimated_cost_lines: 2 }), row("p3", "Montaj hizmeti", "Kategorisiz", "14", "2850.00", "570.00", null, null, { missing_cost_lines: 4 })] }] });
    }
    if (path === "/incoming-invoices/bulk-import/preview") return send(res, 200, { provider: "parasut", count: 5, document_keys: ["a", "b", "c", "d", "e"], preview_digest: "0".repeat(64),
      suppliers: [{ supplier_tax_no: "1111111111", supplier_name: "Örnek Toptan A.Ş.", count: 3, amounts: { TRY: "12450.00" }, decision: { mode: "stock", warehouse_id: "w1" }, decision_source: "remembered" }, { supplier_tax_no: "2222222222", supplier_name: "Örnek Enerji", count: 2, amounts: { TRY: "1860.40" }, decision: { mode: "expense" }, decision_source: "default" }] });
    if (path === "/incoming-invoices/bulk-import/apply") return send(res, 200, { job_id: "j1", state: "done", total: 5, processed: 5, remaining: 0, counts: { imported: 4, needs_review: 1 }, items: [{ document_key: "e", status: "needs_review" }] });
    if (path === "/warehouses" && req.method === "GET") return send(res, 200, { items: [{ id: "w1", name: "Ana depo" }, { id: "w2", name: "Mağaza" }], split: true });
    if (path === "/hepsijet/config") {
      if (state.hj === "err") return send(res, 500, { detail: "Sunucu hatası" });
      return send(res, 200, state.hj === "0" ? { configured: false } : { configured: true, username: "demo", company_name: "Örnek Butik", integration_id: "i1", integration_name: "WooCommerce" });
    }
    // Deneme ürün görselleri (dev/img); dış görsel servisine bağımlı kalınmaz.
    const imgHit = url.pathname.match(/^\/__img\/([a-z0-9-]+\.(?:png|mp4))$/);
    if (imgHit) {
      try {
        const buf = require("fs").readFileSync(require("path").join(__dirname, "img", imgHit[1]));
        res.writeHead(200, { "Content-Type": imgHit[1].endsWith(".mp4") ? "video/mp4" : "image/png", "Access-Control-Allow-Origin": "*" });
        return res.end(buf);
      } catch {
        return send(res, 404, { detail: "yok" });
      }
    }
    if (url.pathname === "/__mode") {
      for (const k in remembered) delete remembered[k];
      for (const k of ["session", "parasut", "stock409", "autoprint", "payFail", "posFail", "entryFail", "ieEmpty", "posAccts", "posPending", "colFail", "psFail", "psCaps", "curMismatch", "offerFail", "pwWeak", "demo", "loginErr", "hj", "ledgerBlock", "subDays", "subOld", "iaGate", "iaKurus", "iaOwner", "inbox", "expire", "otp", "member", "kasa", "receiptPending", "custFail", "probeFail", "smsUnknown", "smsOwner", "reportBig", "yurtici", "yurticiCancel", "officializer", "ppay", "counters", "ieFail", "amzBlock", "amzApproved", "nextPlan", "smsOn", "clsDeny", "listCap", "edm", "bh", "wooBag", "b2bMode", "trialBuy", "amtReview", "tyBal", "obiOff", "obiCap", "transferExpired", "reviewConflict", "retNoContact", "mirrorBusy", "lateTrace"]) if (url.searchParams.get(k)) state[k] = url.searchParams.get(k);
      return send(res, 200, state);
    }
    console.log(req.method, path, JSON.stringify(state));
    const user = { id: "u1", email: "test@example.test", company_name: "Deneme A.Ş.", full_name: "Deneme Kullanıcı" };
    // Giriş hata kodları: /__mode?loginErr=invalid|suspended|expired|locked|pwexpired (kalıcı; 0 ile kapanır)
    if (path === "/auth/login" && state.loginErr && state.loginErr !== "0") {
      const E = { invalid: [401, "INVALID_CREDENTIALS", "E-posta veya şifre hatalı"], suspended: [403, "ACCOUNT_SUSPENDED", "Abonelik erişimi duraklatıldı."], expired: [403, "SUBSCRIPTION_EXPIRED", "Aboneliğinizin süresi doldu."], locked: [429, "LOGIN_LOCKED", "Çok fazla deneme."], pwexpired: [403, "PASSWORD_EXPIRED", "Şifrenizin süresi doldu (365 gün). Lütfen 'Şifremi unuttum' ile yeni şifre belirleyin."] }[state.loginErr];
      if (E) {
        res.writeHead(E[0], { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*", "Access-Control-Expose-Headers": "Retry-After", ...(E[0] === 429 ? { "Retry-After": "420" } : {}) });
        return res.end(JSON.stringify({ code: E[1], detail: E[2] }));
      }
    }
    // T-0228 ürün yorumları; /__mode?reviewConflict=1 → yazmalar 409.
    if (path === "/settings/website/reviews" && req.method === "GET") {
      const st = url.searchParams.get("status") || "all";
      const list = reviews.filter((r) => st === "all" || r.status === st);
      const counts = { pending: 0, published: 0, hidden: 0 };
      reviews.forEach((r) => counts[r.status]++);
      return send(res, 200, { items: list, counts, total: list.length, page: 1, pages: 1 });
    }
    const rv = path.match(/^\/settings\/website\/reviews\/([^/]+)\/(status|reply)$/);
    if (rv && (req.method === "POST" || req.method === "PUT")) {
      let rawRv = "";
      req.on("data", (c) => (rawRv += c));
      return req.on("end", () => {
        const b = JSON.parse(rawRv || "{}");
        const r = reviews.find((x) => x.id === rv[1]);
        console.log("WRITE", path, rawRv);
        if (!r) return send(res, 404, { code: "REVIEW_NOT_FOUND", detail: "Yorum bulunamadı." });
        if ((state.reviewConflict && state.reviewConflict !== "0") || b.expected_revision !== r.revision) return send(res, 409, { code: "REVISION_CHANGED", detail: "Yorum değişti. Yeniden yükleyip deneyin." });
        if (rv[2] === "status") r.status = b.status;
        else r.reply = b.text ? { text: b.text, created_at: new Date().toISOString() } : null;
        r.revision++;
        send(res, 200, { review: r });
      });
    }
    // Uzun oturum denemesi (/__mode?expire=1): giriş "acc-old" verir; bu anahtarla her istek 401 döner. /auth/refresh
    // geçerli yenileme anahtarıyla "acc-N" + yeni yenileme anahtarı verir (her kullanımda değişir); eski anahtar 401.
    if (path === "/auth/refresh" && req.method === "POST") {
      let rawBody = "";
      req.on("data", (c) => (rawBody += c));
      req.on("end", () => {
        const b = JSON.parse(rawBody || "{}");
        refreshCalls++;
        console.log("REFRESH", JSON.stringify(b), "calls", refreshCalls);
        if (!b.refresh_token || b.refresh_token !== currentRefresh) return send(res, 401, { code: "REFRESH_TOKEN_INVALID", detail: "Oturum yenilenemedi." });
        currentRefresh = "r" + (refreshCalls + 1);
        return send(res, 200, { access_token: "acc-" + refreshCalls, refresh_token: currentRefresh, token_type: "bearer" });
      });
      return;
    }
    // Mobil kodlu giriş (/__mode?otp=1): yeni cihazda kod 123456; güvenilir cihaz belirteciyle doğrudan oturum.
    if (state.otp && /^\/auth\/mobile\/login\/(request-code|verify-code)$/.test(path) && req.method === "POST") {
      let rawBody = "";
      req.on("data", (c) => (rawBody += c));
      req.on("end", () => {
        const b = JSON.parse(rawBody || "{}");
        console.log("OTP", path, JSON.stringify({ ...b, password: b.password ? "***" : undefined }));
        const session = () => { currentRefresh = "r1"; return { access_token: "test-token", token_type: "bearer", expires_in: 86400, refresh_token: "r1", session_id: "s1", trusted_device_token: "trust-" + b.device_id, user }; };
        if (path.endsWith("request-code")) {
          if (b.password !== "demo1234") return send(res, 401, { code: "INVALID_CREDENTIALS", detail: "E-posta veya şifre hatalı." });
          if (b.device_token && b.device_token === "trust-" + b.device_id) return send(res, 200, { ...session(), skip_verification: true });
          otpTries = 0;
          return send(res, 200, { success: true, verification_required: true, message: "Doğrulama kodu e-posta adresinize gönderildi.", expires_in: 300, resend_after: 5 });
        }
        if (b.code !== "123456") { otpTries++; return send(res, 400, { code: otpTries >= 5 ? "CODE_LOCKED" : "CODE_INVALID", detail: otpTries >= 5 ? "Çok fazla hatalı deneme. Yeni kod isteyin." : "Kod hatalı. Tekrar deneyin." }); }
        return send(res, 200, session());
      });
      return;
    }
    // Mobil push tercihleri, test bildirimi ve oturumlar (sözleşme §3–§4).
    // Kodlu giriş modu kapalıyken yeni giriş uçları yok (eski sunucu): 404 → istemci eski /auth/login'e düşer.
    if (!state.otp && path.startsWith("/auth/mobile/login/")) return send(res, 404, { detail: "Not Found" });
    if (path === "/mobile/notification-preferences" && req.method === "GET") return send(res, 200, notifPrefs);
    if (path === "/mobile/notification-preferences" && req.method === "PATCH") {
      let rawBody = "";
      req.on("data", (c) => (rawBody += c));
      req.on("end", () => { const b = JSON.parse(rawBody || "{}"); console.log("WRITE prefs", rawBody); Object.assign(notifPrefs, b); send(res, 200, notifPrefs); });
      return;
    }
    if (path === "/mobile/push-test" && req.method === "POST") return send(res, 200, { ok: true, devices: 1 });
    if (path === "/mobile/push-tokens") return send(res, 200, { ok: true, active: true });
    if (path === "/auth/sessions" && req.method === "GET") return send(res, 200, { sessions: mobileSessions });
    if (path === "/auth/sessions/revoke-others" && req.method === "POST") { const n = mobileSessions.filter((x) => !x.current).length; mobileSessions = mobileSessions.filter((x) => x.current); return send(res, 200, { success: true, revoked: n }); }
    let smt;
    if ((smt = path.match(/^\/auth\/sessions\/([^/]+)$/)) && req.method === "DELETE") { mobileSessions = mobileSessions.filter((x) => x.id !== smt[1]); return send(res, 200, { success: true }); }
    if (path === "/auth/logout" && req.method === "POST") { console.log("LOGOUT"); return send(res, 200, { success: true, revoked: true }); }
    if (path === "/auth/login" && state.expire) { currentRefresh = "r1"; return send(res, 200, { access_token: "acc-old", refresh_token: "r1", token_type: "bearer", user }); }
    if (state.expire && req.headers.authorization === "Bearer acc-old") return send(res, 401, { detail: "Oturum süresi doldu." });
    if (path === "/auth/login") return send(res, 200, { access_token: "test-token", token_type: "bearer", user });
    // Şifre sıfırlama (24 Kas DPP kuralı: en az 12, büyük+küçük harf, rakam, özel karakter → 400 PASSWORD_WEAK). /__mode?pwWeak=1 →
    // bir kez "son 10 şifreden biri" (geçmiş denetimi yalnız sunucuda).
    // 17 Kas: web ucu artık Turnstile ister; mobil kendi ucunu kullanır. Aynı adrese 45 sn içinde ikinci istek 429 + Retry-After.
    if (path === "/auth/password-reset/request-code" && req.method === "POST") return send(res, 400, { code: "TURNSTILE_REQUIRED", detail: "Doğrulama gerekli." });
    if (path === "/auth/mobile/password-reset/request-code" && req.method === "POST") {
      const now = Date.now();
      if (state.resetAt && now - state.resetAt < 45000) { res.writeHead(429, { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*", "Access-Control-Expose-Headers": "Retry-After", "Retry-After": "45" }); return res.end(JSON.stringify({ code: "RATE_LIMITED", detail: "Çok sık istek." })); }
      state.resetAt = now; return send(res, 200, { success: true, message: "Kod gönderildi", expires_in: 600 });
    }
    if (path === "/auth/password-reset/confirm" && req.method === "POST") {
      let raw = ""; req.on("data", (c) => (raw += c));
      req.on("end", () => {
        const b = JSON.parse(raw || "{}"); const pw = String(b.new_password || "");
        console.log("PW-RESET email=" + b.email + " code=" + b.code + " len=" + pw.length);
        const forced = state.pwWeak === "1"; state.pwWeak = "0";
        if (forced) return send(res, 400, { code: "PASSWORD_WEAK", detail: "Bu şifreyi daha önce kullandınız. Son 10 şifrenizden farklı bir şifre seçin." });
        if (pw.length < 12 || !/\p{Lu}/u.test(pw) || !/\p{Ll}/u.test(pw) || !/\p{Nd}/u.test(pw) || !/[^\p{L}\p{Nd}]/u.test(pw))
          return send(res, 400, { code: "PASSWORD_WEAK", detail: "Şifre en az 12 karakter olmalı; büyük harf, küçük harf, rakam ve özel karakter içermeli." });
        if (b.code === "000000") return send(res, 400, { detail: "Doğrulama kodu geçersiz ya da süresi dolmuş." });
        send(res, 200, { success: true });
      });
      return;
    }
    if (state.session === "expired") return send(res, 401, { detail: "Token süresi dolmuş" });
    // D-30 ekip üyesi denemesi (/__mode?member=1): mali müşavir (her modül görüntüle, ayarlar yok).
    if (path === "/auth/me" && state.member && state.member !== "0") return send(res, 200, { ...user, role: "member", full_name: "Ece Yılmaz" });
    if (path === "/team/me")
      return send(res, 200, state.member && state.member !== "0"
        ? { is_owner: false, member: { id: "m1", full_name: "Ece Yılmaz", preset: "mali_musavir" }, module_access: { sales: "view", expenses: "view", cash: "view", stock: "view", reports: "view", settings: "none" },
            permissions: ["dashboard.view", "orders.view", "customers.view", "catalog.view", "inventory.view", "reports.view", "billing.view"] }
        : { is_owner: true, member: null, permissions: ["*"] });
    if (path === "/auth/me") return send(res, 200, user);
    if (state.session === "locked")
      return send(res, 403, { detail: "Abonelik erişimi pasif. Aboneliğinizin süresi doldu. Devam etmek için paketinizi yenileyin." });
    if (path === "/settings/accounting")
      return send(res, 200, state.parasut === "1"
        ? { provider: "parasut", parasut: { connected: true, status: "connected" }, bizimhesap: null }
        : { provider: "bizimhesap", parasut: null, bizimhesap: { connected: true } });
    if (path === "/website-returns") return send(res, 200, { items: url.searchParams.get("order_id") === "ow3" ? [webReturn] : [] });
    if (path === "/website-returns/ret1/pickup-dates") return send(res, 200, state.retNoContact === "1" && returnContact
      ? { available: false, dates: [], code: "RETURN_CONTACT_MISSING", message: "İadeyi teslim alacak kişinin adını ve telefonunu HepsiJet ayarlarına girin." }
      : { available: true, dates: ["2026-12-18", "2026-12-19"], code: null, message: null });
    if (path === "/website-returns/ret1/photos/0") return send(res, 200, { url: "https://example.com/foto.jpg" });
    if (path === "/hepsijet/return-contact" && req.method === "POST") { returnContact = false; return send(res, 200, { success: true }); }
    let rtm;
    if (req.method === "POST" && (rtm = path.match(/^\/website-returns\/ret1\/(approve|reject|reschedule|receive|refunded)$/))) {
      let raw = ""; req.on("data", (c) => (raw += c));
      return req.on("end", () => {
        console.log("WRITE", path, raw);
        const b = JSON.parse(raw || "{}"), act = rtm[1];
        const next = { approve: "approved", reject: "rejected", reschedule: "approved", receive: "received", refunded: "received" }[act];
        Object.assign(webReturn, { status: next, status_text: { approved: "Kurye bekleniyor", rejected: "Reddedildi", received: "Teslim alındı" }[next] });
        if (act === "approve" || act === "reschedule") Object.assign(webReturn, { pickup: { ...webReturn.pickup, method: b.method || "hepsijet", date: b.pickup_date },
          shipment: b.method === "manual" ? null : { provider: "hepsijet", barcode: "FIKTEST0000001", status_text: "Kurye bekleniyor", events: [] } });
        if (act === "reject") webReturn.reject_reason = b.reason;
        if (act === "refunded") webReturn.refund = { state: "done", at: new Date().toISOString() };
        webReturn.actions = { approve: false, reject: false, reschedule: act === "approve", receive: next === "approved", refunded: next === "received" && act !== "refunded" };
        const o = orders.find((x) => x.id === "ow3");
        o.return_request = { ...o.return_request, state: next === "received" ? "approved" : next, label: { approved: "İade onaylandı", rejected: "İade reddedildi", received: "İade teslim alındı" }[next], open: act !== "reject" && act !== "refunded" };
        send(res, 200, { item: webReturn });
      });
    }
    if (path === "/orders") {
      const q = url.searchParams;
      const page = Number(q.get("page") || 1);
      const per = Number(q.get("per_page") || 15);
      const search = (q.get("search") || "").toLocaleLowerCase("tr-TR");
      let rows = orders.filter(
        (o) =>
          (q.get("status") ? q.get("status").split(",").includes(o.status) : !q.get("status_group") || q.get("status_group") === "all" || (q.get("status_group") === "return_requests" ? o.return_request?.open : orderGroup(o) === q.get("status_group"))) &&
          (!q.get("integration_id") || o.integration_id === q.get("integration_id")) &&
          (!search || o.customer_name.toLocaleLowerCase("tr-TR").includes(search) || o.channel_order_id.toLowerCase().includes(search))
      );
      const total = rows.length;
      rows = rows.slice((page - 1) * per, page * per);
      return send(res, 200, { items: rows, total, page, per_page: per, total_pages: Math.max(1, Math.ceil(total / per)) });
    }
    if (path === "/orders/stats") {
      const iid = url.searchParams.get("integration_id");
      const rows = orders.filter((o) => !iid || o.integration_id === iid);
      const n = (st) => rows.filter((o) => o.status === st).length;
      return send(res, 200, {
        total: rows.length, pending: n("pending"), processing: n("processing"), shipped: n("shipped"),
        delivered: n("delivered"), cancelled: n("cancelled"), deleted: n("deleted"), needs_invoice: 0, return_requests: rows.filter((o) => o.return_request?.open).length,
        groups: Object.fromEntries(["pending", "ready_to_ship", "shipped", "delivered", "cancelled", "returned", "deleted"].map((g) => [g, rows.filter((o) => orderGroup(o) === g).length]).concat([["all", rows.length]])),
      });
    }
    // Sipariş/etiket/mağaza web eşitlemesi (src/api-siparis.ts).
    // Çok kolili etiket (30 Kas, hb-coklu-koli): HB koli adedi. o9 HepsiJET (düzenlenebilir, 25 ürün öneri), o12 Aras (panel yönlendirmesi).
    let pm;
    if ((pm = path.match(/^\/hepsiburada\/orders\/([^/]+)\/parcels$/))) {
      const o = orders.find((x) => x.id === pm[1]);
      if (!o) return send(res, 404, { detail: "Sipariş bulunamadı" });
      const hj = o.id !== "o12";
      const view = () => ({ package_number: "HBP" + o.id, cargo_company: hj ? "HepsiJET" : "Aras Kargo", editable: hj, item_quantity: 25, parcel_count: o.hb_parcel_count || 1,
        total_deci: 27.5, suggest_more: hj && (o.hb_parcel_count || 1) === 1, max: 50,
        ...(hj ? {} : { guidance: "Bu kargo firması (Aras Kargo) için koli adedi Hepsiburada API'si ile değiştirilemez; Hepsiburada satıcı panelinden değiştirin.", panel_url: "https://merchant.hepsiburada.com" }) });
      if (req.method === "PUT") {
        let raw = ""; req.on("data", (c) => (raw += c)); req.on("end", () => {
          const n = Number(JSON.parse(raw || "{}").parcel_count);
          if (!hj) return send(res, 409, { detail: view().guidance });
          if (!(n >= 1 && n <= 50)) return send(res, 400, { detail: "Koli adedi 1 ile 50 arasında olmalı." });
          o.hb_parcel_count = n; console.log("HB PARCELS", o.id, n); send(res, 200, view());
        });
        return;
      }
      return send(res, 200, view());
    }
    if (/^\/orders\/[^/]+\/product-label\/pdf$/.test(path)) {
      console.log("PRODUCT LABEL", path, "parcels=" + url.searchParams.get("parcels"));
      const pdf = "%PDF-1.1\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj 3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 283 425]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF";
      res.writeHead(200, { "Content-Type": "application/pdf", "Access-Control-Allow-Origin": "*" });
      return res.end(pdf);
    }
    if (req.method === "PATCH" && /^\/orders\/[^/]+$/.test(path)) {
      let raw = "";
      req.on("data", (c) => (raw += c));
      return req.on("end", () => {
        const o = orders.find((x) => path.endsWith("/" + x.id));
        if (!o) return send(res, 404, { detail: "Sipariş bulunamadı" });
        const next = JSON.parse(raw || "{}").status;
        if (next) o.status = next;
        if (next === "cancelled" && state.stock409 === "1")
          return send(res, 409, { detail: "Sipariş durumu güncellendi ancak stok iadesi yapılamadı: deneme" });
        send(res, 200, o);
      });
    }
    // --- Dalga 1 sipariş işlemleri
    let m; // dalga 1
    if (req.method === "POST" && (m = path.match(/^\/orders\/([^/]+)\/create-invoice$/))) {
      const o = orders.find((x) => x.id === m[1]);
      if (state.invoiceBusy === "1") return send(res, 200, { success: false, in_progress: true, message: "Bu sipariş için fatura kesimi sürüyor" });
      // Faz C4: fatura önce ObiHub'da kesilir (local_invoice_id, invoice_state=issued). /__mode?officializer=none → NO_OFFICIALIZER.
      if (o.local_invoice_id && o.invoice_state !== "cancelled") return send(res, 200, { success: true, replayed: true, local_invoice_id: o.local_invoice_id, state: o.invoice_state, message: "Bu sipariş zaten faturalandırılmış." });
      const lid = "li-ord-" + o.id, no = "OBI2026" + String(500 + localInvoices.length);
      localInvoices.unshift({ ...localInvoices[0], id: lid, invoice_number: no, status: "gonderildi", display_status: "gonderildi", customer_name: o.customer_name || "Müşteri", total: Number(o.total_amount || 0), remaining_amount: Number(o.total_amount || 0), paid_amount: 0, payments: [], parasut_invoice_id: null });
      Object.assign(o, { local_invoice_id: lid, invoice_state: "issued", obihub_invoice_number: no, invoice_error: null, invoice_attention: state.ppay ? "parasut_payment_failed" : null });
      console.log("WRITE create-invoice", o.id);
      const none = state.officializer === "none";
      return send(res, 200, { success: true, message: `Fatura kesildi: ${no}`, local_invoice_id: lid, invoice_number: no, state: "issued",
        officialize: none ? { provider: null, status: "not_available", error: { code: "NO_OFFICIALIZER", message: "Fatura ObiHub'da kesildi. Resmileştirmek için Paraşüt, BizimHesap ya da Turkcell e-Fatura bağlantısı kurun.", action: { label: "Bağlantı kur", href: "/panel/entegrasyonlar" } } } : null });
    }
    // C4 eki: sipariş tahsilatını Paraşüt'e yeniden işleme. /__mode?ppay=uncertain|na → belirsiz / uygulanamaz.
    let opm;
    if (req.method === "POST" && (opm = path.match(/^\/local-invoices\/([^/]+)\/order-parasut-payment$/))) {
      const o = orders.find((x) => x.local_invoice_id === decodeURIComponent(opm[1]));
      console.log("WRITE order-parasut-payment", opm[1]);
      if (state.ppay === "uncertain") return send(res, 200, { ok: false, state: "uncertain", message: "Paraşüt yanıt vermedi." });
      if (state.ppay === "na") { if (o) o.invoice_attention = null; return send(res, 200, { ok: true, state: "not_applicable", code: "NOT_APPLICABLE", message: "Bu sipariş tahsil edilmeden kesildi; Paraşüt'e işlenecek tahsilat yok." }); }
      if (o) o.invoice_attention = null;
      return send(res, 200, { ok: true, state: "synced", parasut_payment_id: "pp-1" });
    }
    if (req.method === "GET" && path === "/invoicing/officializer")
      return send(res, 200, state.officializer === "none" ? { provider: null, label: "", action_label: "Resmileştir", connect_href: "/panel/entegrasyonlar", message: "Bağlantı yok." } : { provider: "parasut", label: "Paraşüt", produces_edoc: true, action_label: "Paraşüt'te resmileştir", needs_choice: false });
    if (req.method === "POST" && (m = path.match(/^\/orders\/([^/]+)\/share-invoice-to-store$/))) {
      const o = orders.find((x) => x.id === m[1]);
      if (o.local_invoice_id && o.invoice_state !== "official") return send(res, 409, { code: "INVOICE_NOT_OFFICIAL", detail: "Fatura henüz resmileşmedi.", action: "Resmileştir" });
      o.trendyol_invoice_shared = true;
      return send(res, 200, { success: true, message: "Fatura mağazaya iletildi" });
    }
    if (req.method === "POST" && (m = path.match(/^\/(trendyol|idefix)\/orders\/([^/]+)\/take-in-processing$/))) {
      const o = orders.find((x) => x.id === m[2]);
      o.trendyol_status = "Picking";
      o.status = "processing";
      return send(res, 200, { success: true, message: "Sipariş işleme alındı" });
    }
    if (req.method === "DELETE" && (m = path.match(/^\/hepsijet\/shipment\/([^/]+)$/))) {
      const bc = decodeURIComponent(m[1]);
      const o = orders.find((x) => (x.cargo_barcodes || []).some((b) => b.barcode === bc));
      if (o) {
        o.cargo_barcodes = o.cargo_barcodes.filter((b) => b.barcode !== bc);
        o.cargo_tracking = o.cargo_barcodes.length ? o.cargo_barcodes[o.cargo_barcodes.length - 1].barcode : null;
      }
      return send(res, 200, { status: "OK" });
    }
    if (req.method === "POST" && path === "/orders/bulk-delete")
      return (() => { let raw = ""; req.on("data", (c) => (raw += c)); req.on("end", () => {
        const b = JSON.parse(raw || "{}");
        const ids = (b.order_ids || []).filter((id) => orders.some((o) => o.id === id && o.status === "deleted"));
        for (const id of ids) orders.splice(orders.findIndex((o) => o.id === id), 1);
        send(res, 200, { deleted_count: ids.length });
      }); })();
    if (req.method === "POST" && /\/sync-order-by-number$/.test(path)) {
      const no = url.searchParams.get("order_number");
      const hit = orders.find((o) => o.channel_order_id === no);
      return send(res, 200, { success: true, message: hit ? "Sipariş güncellendi" : "Sipariş bulunamadı", count: 0, updated_count: hit ? 1 : 0, total_fetched: hit ? 1 : 0 });
    }
    // Uzaktan yazdırma durumu (web ile aynı uç); /__mode?autoprint=0 → kapalı, düğme gizlenir.
    if (req.method === "GET" && path === "/settings/auto-print")
      return send(res, 200, { allowed: true, enabled: state.autoprint !== "0", has_agent_token: state.autoprint !== "0" });
    if (req.method === "POST" && path.startsWith("/print-jobs/enqueue/"))
      return send(res, 200, state.autoprint === "0" ? { success: false, message: "Auto print kapalı veya kullanıcı yetkili değil." } : { success: true, job_id: "j1", status: "pending" });
    // İlk kullanım dalgası: 15 günü aşan çekim arka plan işi (202 + job_id); sürerken 409 + X-Job-Id.
    // Faz C5: ürünleri kanaldan çek (mock). İş /integration-jobs/ci-* üç sorguda biter.
    if (path.startsWith("/integration-jobs/ci-")) {
      const j = ciJobs[path.split("/").pop()]; if (!j) return send(res, 404, { detail: "İşlem bulunamadı." });
      j.polls += 1; const done = j.polls >= 3;
      if (done && !j.finished) { j.finished = true; j.onDone(); }
      return send(res, 200, { job_id: j.id, state: done ? "done" : "running", progress: { done: Math.min(j.polls * 40, 120), total: 120, label: j.label }, error_tr: null });
    }
    if (path.startsWith("/products/channel-import")) {
      let cm;
      const runView = (r) => ({ id: r.id, state: r.state, counts: r.counts, stock_mode: r.stock_mode, inventory_owner_label: "Paraşüt", warnings: r.warnings, no_stock_info: false, applied: r.applied, message: r.message });
      if (req.method === "POST" && (cm = path.match(/^\/products\/channel-import\/([^/]+)\/scan$/))) {
        const busy = Object.values(ciJobs).find((j) => !j.finished);
        if (busy) { res.writeHead(409, { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*", "Access-Control-Expose-Headers": "X-Job-Id", "X-Job-Id": busy.id }); return res.end(JSON.stringify({ detail: "Bu mağazada başka bir eşitleme sürüyor." })); }
        const runId = "run-" + Date.now(), jobId = "ci-" + Date.now();
        const mk = (i, decision, extra = {}) => ({ id: `${runId}-r${i}`, name: `Kanal Ürünü ${i}`, barcode: `86912${String(i).padStart(5, "0")}`, sku: `TY-${i}`, stock: i * 3, decision, ...extra });
        const rows = [mk(1, "new"), mk(2, "new", { variant: "Kırmızı / M" }), mk(3, "match", { match_by: "barcode" }), mk(4, "linked", { match_by: "link" }),
          mk(5, "ambiguous", { reason: "MULTI", reason_text: "Aynı barkod iki ürün kartında var." }), mk(6, "ambiguous", { reason: "OTHER_STORE", reason_text: "Kart başka mağazadaki kanal ürününe bağlı." }), mk(7, "skip", { reason_text: "Barkod ve stok kodu yok." })];
        ciRuns[runId] = { id: runId, integration_id: cm[1], state: "scanning", rows, counts: { total: 7, new: 2, match: 1, linked: 1, ambiguous: 2, skip: 1 }, stock_mode: state.parasut === "1" ? "none" : "with_stock", warnings: ["2 üründe kanal stok bilgisi gelmedi; stok 0 kabul edildi."] };
        ciJobs[jobId] = { id: jobId, polls: 0, label: "Ürünler alınıyor", onDone: () => { ciRuns[runId].state = "ready"; } };
        console.log("WRITE channel-import scan", cm[1]);
        return send(res, 202, { job_id: jobId, run_id: runId });
      }
      if (req.method === "GET" && (cm = path.match(/^\/products\/channel-import\/latest$/))) {
        const r = Object.values(ciRuns).reverse().find((x) => x.integration_id === url.searchParams.get("integration_id"));
        return send(res, 200, { run: r ? runView(r) : null });
      }
      if (req.method === "GET" && (cm = path.match(/^\/products\/channel-import\/runs\/([^/]+)$/))) { const r = ciRuns[cm[1]]; return r ? send(res, 200, runView(r)) : send(res, 404, { detail: "Bulunamadı" }); }
      if (req.method === "GET" && (cm = path.match(/^\/products\/channel-import\/runs\/([^/]+)\/rows$/))) {
        const r = ciRuns[cm[1]]; if (!r) return send(res, 404, { detail: "Bulunamadı" });
        const d = url.searchParams.get("decision"); const items = r.rows.filter((x) => !d || x.decision === d);
        return send(res, 200, { items, total: items.length, page: 1 });
      }
      if (req.method === "POST" && (cm = path.match(/^\/products\/channel-import\/runs\/([^/]+)\/apply$/))) {
        const r = ciRuns[cm[1]]; if (!r) return send(res, 404, { detail: "Bulunamadı" });
        const jobId = "ci-" + Date.now(); r.state = "applying"; console.log("WRITE channel-import apply", r.id);
        ciJobs[jobId] = { id: jobId, polls: 0, label: "Ürünler aktarılıyor", onDone: () => {
          r.state = "applied"; r.applied = { created: 2, linked: 2, queued: 2, failed: 0, limit_skipped: 0 }; r.message = "2 yeni ürün açıldı, 2 ürün bağlandı; 2 ürün onay bekliyor.";
          r.rows.filter((x) => x.decision === "ambiguous").forEach((x) => ciQueue.push({ ...x, provider: "trendyol", candidates: x.reason === "OTHER_STORE" ? [] : [{ product_id: "p1", name: "Deneme Ürün 1", sku: "SKU-1", barcode: x.barcode, by: "barcode" }, { product_id: "p2", name: "Deneme Ürün 2", sku: "SKU-2", by: "name" }] }));
        } };
        return send(res, 202, { job_id: jobId, run_id: r.id });
      }
      if (req.method === "GET" && path === "/products/channel-import/queue") {
        const iid = url.searchParams.get("integration_id"); const items = ciQueue.filter((x) => !x.resolved);
        return send(res, 200, { items, total: items.length, page: 1 });
      }
      if (req.method === "POST" && (cm = path.match(/^\/products\/channel-import\/queue\/([^/]+)\/resolve$/))) {
        let raw = ""; req.on("data", (c) => (raw += c)); return req.on("end", () => {
          const b = JSON.parse(raw || "{}"); const row = ciQueue.find((x) => x.id === decodeURIComponent(cm[1]));
          if (!row) return send(res, 404, { detail: "Bulunamadı" });
          if (row.resolved) return send(res, 409, { code: "ROW_ALREADY_RESOLVED", detail: "Bu ürün için zaten karar verilmiş." });
          if (row.reason === "OTHER_STORE" && b.action !== "skip") return send(res, 409, { code: "CHANNEL_LINK_OTHER_STORE", detail: "Kart başka mağazada bağlı." });
          row.resolved = true; console.log("WRITE channel-import resolve", row.id, JSON.stringify(b));
          return send(res, 200, { result: b.action === "new" ? "created" : b.action === "link" ? "linked" : "skipped" });
        });
      }
      return send(res, 404, { detail: "Bulunamadı" });
    }
    if (path.startsWith("/integration-jobs/")) {
      const j = state.job; if (!j) return send(res, 404, { detail: "İşlem bulunamadı ya da süresi doldu." });
      j.done = Math.min(j.total, j.done + 40);
      if (j.done >= j.total) j.state = "done";
      return send(res, 200, { job_id: j.id, state: j.state, progress: { done: j.done, total: j.total, label: `Sayfa ${Math.ceil(j.done / 40)}/${j.total / 40}` }, partial: false, error_tr: null, message: j.state === "done" ? "120 sipariş çekildi" : "" });
    }
    if (req.method === "POST" && /\/sync-orders$/.test(path)) {
      const days = Number(url.searchParams.get("days") || 0);
      if (days > 15) {
        if (state.job && state.job.state === "running") { res.writeHead(409, { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*", "Access-Control-Expose-Headers": "X-Job-Id", "X-Job-Id": state.job.id }); return res.end(JSON.stringify({ detail: "Bu entegrasyon için eşitleme sürüyor." })); }
        state.job = { id: "job-" + Date.now(), state: "running", done: 0, total: 120 };
        return send(res, 202, { success: true, accepted: true, job_id: state.job.id, state: "running", message: "Çekim arka planda başladı. İlerleme bu sayfada görünür." });
      }
      return send(res, 200, { success: true, message: "Senkronizasyon tamamlandı", count: 0, total_fetched: 0 });
    }
    if (req.method === "POST" && path === "/orders/resync-dates") return send(res, 200, { success: true, updated: 0, total: 0 });
    // E2: etiketler (orijinal HepsiJet PDF / ürünlü etiket). Küçük geçerli PDF base64 döner.
    const PDF64 = Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF").toString("base64");
    let lm2;
    if ((lm2 = path.match(/^\/orders\/([^/]+)\/shipping-label$/))) {
      const o = orders.find((x) => x.id === lm2[1]);
      const bcs = (o && o.cargo_barcodes) || [];
      return send(res, 200, { barcode: bcs.length ? bcs[bcs.length - 1].barcode : null, cargo_barcodes: bcs, cargo_provider: bcs.length ? "hepsijet" : null });
    }
    if ((lm2 = path.match(/^\/hepsijet\/label\/([^/]+)$/))) { console.log("LABEL original " + lm2[1] + " format=" + url.searchParams.get("format")); return send(res, 200, { success: true, data: PDF64, format: "PDF" }); }
    if ((lm2 = path.match(/^\/hepsijet\/label-with-products\/([^/]+)$/))) { console.log("LABEL products " + lm2[1] + " barcode=" + url.searchParams.get("barcode")); return send(res, 200, { success: true, data: PDF64, format: "PDF" }); }
    let spm;
    if ((spm = path.match(/^\/orders\/([^/]+)\/shipment\/parcels$/)) && req.method === "POST") {
      // Barkod bazlı: {barcode, total_parcels} → o gönderi iptal + yeniden aç (yeni takip no).
      let raw = ""; req.on("data", (c) => (raw += c)); req.on("end", () => {
        const o = orders.find((x) => x.id === spm[1]);
        const b = JSON.parse(raw || "{}");
        const n = Number(b.total_parcels || 0);
        const list = (o && o.cargo_barcodes) || [];
        const i = list.findIndex((x) => x.barcode === b.barcode);
        if (i < 0) return send(res, 404, { detail: "Bu barkod siparişte yok." });
        if (!(n >= 1 && n <= 20)) return send(res, 400, { detail: "Koli adedi 1 ile 20 arasında olmalı." });
        if (o.status === "shipped") return send(res, 409, { detail: "Gönderi kargoya verilmiş; koli adedi değiştirilemez." });
        if (n === 13) { // 502 senaryosu: eski iptal oldu, yenisi açılamadı → istenen adet bekler
          list.splice(i, 1); o.cargo_tracking = list.length ? list[list.length - 1].barcode : ""; o.cargo_pending_parcels = n;
          return send(res, 502, { detail: `${b.barcode} gönderisi iptal edildi ama yeni gönderi açılamadı: HepsiJET yanıt vermedi.` });
        }
        const bc = "HJ" + String(Date.now()).slice(-9);
        list[i] = { barcode: bc, created_at: new Date().toISOString(), total_parcels: n }; o.cargo_tracking = bc;
        o.total_parcels = list.reduce((a, x) => a + (x.total_parcels || 1), 0);
        console.log("CHANGE PARCELS", o.id, b.barcode, "->", bc, n);
        send(res, 200, { success: true, barcode: bc, total_parcels: n, replaced_barcode: b.barcode });
      });
      return;
    }
    if (path.startsWith("/orders/")) {
      // T-0213: transfer_expires_at yalnız ayrıntıda ve havale beklerken dolu (/__mode?transferExpired=1 → süresi dolmuş).
      const o = orders.find((x) => path.endsWith("/" + x.id)) || orders[0];
      const waits = o.channel === "website" && o.payment_status === "awaiting_transfer";
      return send(res, 200, { ...o, transfer_expires_at: waits ? new Date(Date.now() + (state.transferExpired === "1" ? -1 : 48) * 3600000).toISOString() : null });
    }
    if (path === "/company-profile" || path === "/company-profile/logo") {
      const reply = () => send(res, 200, { profile: companyProfile, sources: { title: "account", tax_number: "obihub" }, parasut: { connected: false }, logo: { has_logo: false, data_url: null } });
      if (req.method !== "PUT") return reply();
      let b = "";
      req.on("data", (c) => (b += c));
      return req.on("end", () => { Object.assign(companyProfile, JSON.parse(b || "{}")); reply(); });
    }
    if (path === "/dashboard/stats")
      return send(res, 200, {
        total_orders: orders.length,
        pending_orders: orders.filter((o) => orderGroup(o) === "pending").length,
        open_unshipped_orders: orders.filter((o) => ["new", "pending", "processing", "ready_to_ship"].includes(o.status)).length,
        stale_unshipped: 2,
        shipped_orders: orders.filter((o) => o.status === "shipped").length,
        total_revenue: 184250.4, total_products: 320, low_stock_count: 4, orders_today: 5, revenue_today: 6480.75,
        today_channels: [{ provider: "pos", orders: 2, revenue: 1800 }, { provider: "trendyol", orders: 2, revenue: 3930.75 }, { provider: "invoice", orders: 1, revenue: 750 }],
      });
    if (path === "/dashboard/sales-chart") {
      const days = Number(url.searchParams.get("days") || 7);
      return send(res, 200, Array.from({ length: days }, (_, i) => ({
        date: new Date(Date.now() - (days - 1 - i) * 86400000).toISOString().slice(0, 10),
        total: 3200 + ((i * 977) % 5200), count: 4 + ((i * 3) % 9),
      })));
    }
    // T-0144: Genel Bakış — 7 günlük kanal kırılımı ve dünün aynı saate kadarki satışı.
    if (path === "/dashboard/overview")
      return send(res, 200, {
        today: { orders: 5, revenue: 6480.75 }, yesterday: { orders: 9, revenue: 7912.4 },
        yesterday_same_time: { orders: 4, revenue: 4950.2 },
        channel_breakdown: [
          { channel: "Trendyol", provider: "trendyol", integration_id: "int-ty", orders: 21, revenue: 18420.5 },
          { channel: "Kasa", provider: "pos", orders: 14, revenue: 9650 },
          { channel: "Hepsiburada", provider: "hepsiburada", integration_id: "int-hb", orders: 6, revenue: 5210.9 },
          { channel: "Fatura", provider: "invoice", orders: 2, revenue: 3100 },
        ],
      });
    if (path === "/dashboard/smart-alerts")
      return send(res, 200, [
        { type: "low_stock", severity: "warning", title: "3 ürün kritik seviyenin altında · 2 ürün tükendi", desc: "Kritik seviyesi tanımlı ürünlerde stok azaldı ya da tükendi.", action_path: "/urunler?filter=low" },
        { type: "stale_unshipped", severity: "warning", title: "2 sipariş 3 gündür kargolanmadı", desc: "Ödeme bekleyen ya da hazırlanan siparişleri kontrol edin.", action_path: "/siparisler" },
      ]);
    // Faz C4 WP4: PUT /integrations/{id}/settings — yalnız gönderilen invoice_settings alanları birleşir.
    let ism;
    if (req.method === "PUT" && (ism = path.match(/^\/integrations\/([^/]+)\/settings$/))) { let raw0 = ""; req.on("data", (c) => (raw0 += c)); return req.on("end", () => { const b = JSON.parse(raw0 || "{}");
      const kasa = b.obihub_kasa_id;
      if (kasa) { const a = accounts.find((x) => x.id === kasa); if (!a) return send(res, 404, { code: "ACCOUNT_NOT_FOUND", detail: "Hesap bulunamadı." });
        if (a.currency !== "TRY") return send(res, 422, { code: "CURRENCY_MISMATCH", detail: "TL hesap seçin." }); if (a.is_active === false) return send(res, 409, { code: "ACCOUNT_INACTIVE", detail: "Hesap pasif." }); }
      // T-0146: etiket türü kökte saklanır.
      if ("label_template" in b) { state[`label_${ism[1]}`] = b.label_template; console.log("WRITE integration label_template", ism[1], b.label_template); return send(res, 200, { success: true }); }
      integInvoice[ism[1]] = { ...(integInvoice[ism[1]] || {}), ...b }; console.log("WRITE integration settings", ism[1], JSON.stringify(b));
      return send(res, 200, { success: true, invoice_settings: integInvoice[ism[1]] });
    }); }
    // Amazon stok gönderimi durumu ve ilk eşitleme onayı (GET /amazon/{id}/stock-push, POST .../approve-first-sync).
    if (path === "/amazon/i4/stock-push") return send(res, 200, { integration_id: "i4", enabled: true, block: amazonBlock(), first_sync_approved: Number(state.amzApproved) > 0,
      first_sync_review_count: Number(state.amzApproved) ? 0 : 3, first_sync_sending_count: Number(state.amzApproved) ? 3 : 0 });
    if (path === "/amazon/i4/stock-push/approve-first-sync" && req.method === "POST") { state.amzApproved = 1; console.log("WRITE amazon approve-first-sync i4"); return send(res, 200, { pending: 3 }); }
    if (path === "/integrations") return send(res, 200, [
      { id: "i1", name: "Deneme Mağaza", provider: "woocommerce", kind: "store", status: "success", label_template: state.label_i1 || "original", label_template_options: ["original", "product"], last_sync_error: "WooCommerce geçici olarak yanıt vermedi", last_sync_error_kind: "transient", credentials: { invoice_settings: { auto_create_invoice: false, invoice_statuses: ["processing"] } } },
      { id: "i2", name: "Trendyol", provider: "trendyol", kind: "marketplace", status: "success", sync_running: Boolean(state.job && state.job.state === "running"),
        credentials: { api_key: "••••1234", invoice_settings: integInvoice.i2 } },
      { id: "i3", name: "Hepsiburada", provider: "hepsiburada", kind: "marketplace", status: "success", label_template: state.label_i3 || "product", label_template_options: ["product", "marketplace"], auto_sync_status: "auth_failed", last_sync_error_kind: "auth" },
      { id: "i4", name: "Amazon TR", provider: "amazon", kind: "marketplace", status: "success", stock_push_block: amazonBlock() },
    ]);
    // BizimHesap Yayın B: fatura listesi yok, dürüst supported:false.
    if (path === "/bizimhesap/invoices")
      return send(res, 200, { invoices: [], total: 0, page: 1, per_page: 100, supported: false, message: "BizimHesap fatura listesini dışarıya vermiyor. BizimHesap'a aktarılan faturalarınız dahil satış faturalarınızı ObiHub'daki Satış Faturaları listesinde görebilirsiniz." });
    if (path === "/parasut/invoices")
      return send(res, 200, { invoices: Array.from({ length: 6 }, (_, i) => ({
        id: `inv${i}`, invoice_no: `OBI2026${String(100 + i)}`, issue_date: new Date(Date.now() - i * 86400000).toISOString().slice(0, 10),
        gross_total: 1200 + i * 310.5, contact_name: NAMES[i % NAMES.length], can_officialize: i % 2 === 0,
      })), total: 6, page: 1, per_page: 600 });
    // T-0144: entegre fatura ayrıntısı (kareler için).
    if (/^\/parasut\/invoices\/inv\d+$/.test(path) && req.method === "GET") {
      const i = Number(path.slice(-1));
      return send(res, 200, { id: `inv${i}`, invoice_no: `OBI2026${100 + i}`, issue_date: "2026-12-11", due_date: "2026-12-16", gross_total: 1200 + i * 310.5, total_vat: 200 + i * 51.75,
        contact_name: NAMES[i % NAMES.length], order_no: `TY-84${i}0`, billing_address: "Atatürk Mah. 1203 Sk. No:5", can_officialize: i % 2 === 0,
        contact: { tax_office: "Kadıköy", tax_number: "1234567890", city: "İzmir", district: "Bornova" },
        details: [{ id: "d1", product_name: "Kanvas çanta · Kum 1", quantity: 1, unit_price: 1000 + i * 258.75, net_total: 1000 + i * 258.75, vat_rate: 20 }] });
    }
    if (path === "/parasut/sales-offers" && req.method !== "POST") return send(res, 200, { offers, total: offers.length });
    if (path === "/reports/overview") {
      // Gerçek sunucu gibi: since_date'ten bugüne, sipariş tarihine göre; 30 güne kadar günlük kova.
      let raw = "";
      req.on("data", (c) => (raw += c));
      req.on("end", () => {
        let b = {};
        try { b = JSON.parse(raw || "{}"); } catch {}
        const since = b.since_date ? Date.parse(`${String(b.since_date).slice(0, 10)}T00:00:00Z`) : Date.now() - (Number(b.period_days) || 30) * 86400000;
        const days = Math.max(1, Math.floor((Date.now() - since) / 86400000) + 1);
        const hit = orders.filter((o) => Date.parse(o.order_date) >= since);
        const buckets = {};
        const chans = {};
        for (const o of hit) {
          const key = days <= 30 ? o.order_date.slice(0, 10) : o.order_date.slice(0, 7);
          buckets[key] = buckets[key] || { key, label: key, revenue: 0, orders: 0 };
          buckets[key].revenue += o.total_amount;
          buckets[key].orders += 1;
          chans[o.channel] = chans[o.channel] || { provider: o.channel, integration_id: o.integration_id, name: o.channel, revenue: 0, orders: 0 };
          chans[o.channel].revenue += o.total_amount;
          chans[o.channel].orders += 1;
        }
        const total = hit.reduce((n, o) => n + o.total_amount, 0);
        send(res, 200, {
          period_days: days,
          summary: { total_revenue: total, total_orders: hit.length, avg_order_value: hit.length ? total / hit.length : 0 },
          timeline: Object.values(buckets).sort((x, y) => x.key.localeCompare(y.key)),
          channels: Object.values(chans).sort((x, y) => y.revenue - x.revenue),
          top_products: [],
          by_currency: { TRY: { summary: { total_revenue: total, total_orders: hit.length } }, USD: { summary: { total_revenue: 420.5, total_orders: 3 } } },
        });
      });
      return;
    }
    if (path === "/parasut/product-stock" || path === "/parasut/product-prices") {
      const q = (url.searchParams.get("search") || "").replace(/\\\\/g, "").toLowerCase();
      const page = Number(url.searchParams.get("page") || 1);
      const per = Number(url.searchParams.get("per_page") || 25);
      const rows = products.filter((p) => !q || [p.name, p.sku, p.barcode].some((v) => v.toLowerCase().includes(q)));
      const slice = rows.slice((page - 1) * per, page * per);
      const integrations = [{ id: "i1", name: "Deneme Mağaza", platform: "woocommerce", stock_push_warning: null }, { id: "i2", name: "Trendyol", platform: "trendyol", stock_push_warning: null },
        { id: "i4", name: "Amazon TR", platform: "amazon", stock_push_warning: amazonBlock() ? amazonBlock().message : null }];
      // Amazon FBM stok gönderimi (Dalga 5b): p1 başarısız, p2 sipariş senkronu bekleniyor, p3 FBA, p4 ilk eşitleme onayı, p5 Amazon'da değişmiş.
      const AMZ = { p1: { state: "failed", code: "AMAZON_LISTING_NOT_FOUND", detail: "Bu SKU Amazon'da bulunamadı; ürün eşleşmesini (Amazon SKU) kontrol edin." },
        p2: { state: "pending", code: "AMAZON_QUANTITY_UNKNOWN", detail: "" },
        p3: { state: "skipped", code: "AMAZON_FBA_SKIPPED", detail: "Bu ürün Amazon'da FBA (Amazon gönderimli): stoğu Amazon deposunda yönetilir, ObiHub stok göndermez." },
        p4: { state: "skipped", code: "AMAZON_FIRST_SYNC_REVIEW", detail: "İlk eşitleme onayı bekliyor: ObiHub'da 0, Amazon'da stok var." },
        p5: { state: "pending", code: "AMAZON_STOCK_CHANGED_ON_AMAZON", detail: "Amazon'daki stok son gönderimden sonra değişmiş; sipariş senkronu tamamlanınca yeniden gönderilecek." } };
      const amz = (p) => (Number(p.id.slice(1)) <= 6 ? p : null);
      if (path.endsWith("stock"))
        return send(res, 200, { products: slice.map((p) => ({ id: p.id, name: p.name, sku: p.sku, barcode: p.barcode, stock: p.stock, reserved: p.id === "p2" ? 2 : 0, on_hand: p.stock + (p.id === "p2" ? 2 : 0), image_url: "", integration_stocks: [{ integration_id: "i1", stock: p.ch.i1.stock, active: true, ...(state.wooBag && !state.wooBagCleared && p.id === "p1" ? { link_state: { state: "not_found", at: new Date().toISOString() }, push: { state: "failed", code: "CHANNEL_LINK_NOT_FOUND", detail: "Bu ürün WooCommerce mağazanızda bulunamadı (silinmiş ya da kimliği değişmiş). Ürünü mağazadaki karşılığıyla yeniden eşleştirin ya da WooCommerce bağlantısını kaldırın.", at: new Date().toISOString() } } : {}), ...(p.id === "p3" ? { pending: true, pending_stock: p.ch.i1.stock + 4, pending_at: new Date().toISOString() } : {}) }, { integration_id: "i2", stock: p.ch.i2.stock, active: true }, ...(amz(p) ? [{ integration_id: "i4", stock: p.ch.i4.stock, active: p.ch.i4.stock > 0, ...(AMZ[p.id] ? { push: { ...AMZ[p.id], at: new Date().toISOString() } } : {}) }] : [])].filter((r) => r.integration_id !== "i2" || p.links.trendyol) })), integrations, total: rows.length, page, per_page: per });
      return send(res, 200, { products: slice.map((p) => ({ id: p.id, price: p.price.toFixed(2), integration_prices: [{ integration_id: "i1", price: p.ch.i1.price.toFixed(2), active: true, ...(p.id === "p3" ? { pending: true, pending_price: (p.ch.i1.price + 10).toFixed(2), pending_at: new Date().toISOString() } : {}) }, { integration_id: "i2", price: p.ch.i2.price.toFixed(2), active: true }, ...(amz(p) ? [{ integration_id: "i4", price: p.ch.i4.price.toFixed(2), active: true }] : [])].filter((r) => r.integration_id !== "i2" || p.links.trendyol) })), integrations, total: rows.length, page, per_page: per });
    }
    // Ürün kimliği (ad / SKU / barkod) ve stok hareketleri — gerçek uçlar: GET|PATCH /products/{id}, GET /stock/movements.
    // --- F2 / F3 / B5
    if (path === "/dashboard/recent-orders") return send(res, 200, orders.slice(0, Number(url.searchParams.get("limit") || 5)));
    // Destek yanıtları (bildirim merkezi): dün ve 9 gün önce.
    if (path === "/support/notifications" && req.method === "GET") return send(res, 200, { items: [
      { ticket_id: "t-1", ticket_code: "D-1042", subject: "Trendyol fatura bağlantısı", preview: "Merhaba, bağlantıyı yeniledik; tekrar dener misiniz?", last_super_message_at: new Date(Date.now() - 26 * 3600000).toISOString() },
      { ticket_id: "t-2", ticket_code: "D-0990", subject: "Etiket yazdırma", preview: "Yazdırma programının yeni sürümü yayında.", last_super_message_at: new Date(Date.now() - 9 * 86400000).toISOString() },
    ] });
    if (path === "/support/notifications/mark-read" && req.method === "POST") { console.log("WRITE mark-read"); return send(res, 200, { success: true, updated: 1 }); }
    // KABUK-2 ürün hızlı bakışı: depo stoğu, son alış, son satışlar.
    let qlm;
    if ((qlm = path.match(/^\/products\/([^/]+)\/warehouse-stock$/))) {
      const p = products.find((x) => x.id === qlm[1]);
      return send(res, 200, { tracks_stock: true, split: true, warehouses: [{ warehouse_id: "w1", name: "Ana depo", quantity: Math.max(0, (p?.stock || 0) - 2) }, { warehouse_id: "w2", name: "Mağaza", quantity: 2 }], total: { on_hand: (p?.stock || 0) + 1, sellable: p?.stock || 0 } });
    }
    if ((qlm = path.match(/^\/products\/([^/]+)\/price-history$/))) return send(res, 200, { items: [{ date: "2026-11-03", unit_price_net: "64.50", currency: "TRY", party: { name: "Kaya Tedarik" }, document: { number: "ALIS-2026-31" } }] });
    if ((qlm = path.match(/^\/products\/([^/]+)\/sales$/))) return send(res, 200, { total: 2, items: [
      { date: "2026-11-22", party: { name: "Elif Kaya" }, invoice: { id: "li1", number: "OBI2026101" }, quantity: 2, unit: "ADET", unit_price_net: "99.90", currency: "TRY" },
      { date: "2026-11-18", party: { name: "Can Öztürk" }, invoice: { id: "li2", number: "OBI2026098" }, quantity: 1, unit: "ADET", unit_price_net: "104.90", currency: "TRY" } ] });
    if (/^\/products\/[^/]+\/insights$/.test(path)) {
      const r = url.searchParams.get("range") || "month"; const k = r === "week" ? 1 : r === "year" ? 12 : 3;
      return send(res, 200, { range: r, sales: { total_revenue: 1240.5 * k, total_quantity: 11 * k, total_orders: 7 * k, by_provider: [
        { provider: "trendyol", integration_name: "Trendyol", revenue: 840.5 * k, quantity: 7 * k, orders: 5 * k },
        { provider: "woocommerce", integration_name: "Deneme Mağaza", revenue: 400 * k, quantity: 4 * k, orders: 2 * k },
        { provider: "n11", integration_name: "N11", revenue: 0, quantity: 0, orders: 0 } ] } });
    }
    // Faz A M9: Web Mağaza özet kartı.
    if (path === "/settings/website/publication-status" || path === "/settings/website/cart-reservations") {
      const key = path.endsWith("publication-status") ? "pub" : "res";
      state.web = state.web || { pub: { revision: 2, is_published: true, message: "Yakında buradayız", checkout_enabled: false }, res: { revision: 0, enabled: true, reservation_minutes: 15, checkout_enabled: false, server_ready: true, active_carts: 2, reserved_units: 3 } };
      if (req.method === "GET") return send(res, 200, state.web[key]);
      let rawW = "";
      req.on("data", (c) => (rawW += c));
      return req.on("end", () => {
        const b = JSON.parse(rawW || "{}");
        console.log("WRITE", path, JSON.stringify(b));
        if (state.member === "1") return send(res, 403, { code: "FORBIDDEN", detail: "Bu işlemi yalnız firma sahibi yapabilir." });
        if (b.expected_revision !== state.web[key].revision) return send(res, 409, { code: "REVISION_CHANGED", detail: "Bilgiler değişti. Yeniden yükleyip deneyin." });
        const field = key === "pub" ? "is_published" : "enabled";
        state.web[key] = { ...state.web[key], [field]: b[field], revision: state.web[key].revision + 1 };
        return send(res, 200, state.web[key]);
      });
    }
    if (path === "/settings/website/payment-monitor") return send(res, 200, { items: [
      { id: "ow1aaaaaaaa", state: "awaiting_transfer", total: "1249.90", test_mode: false, created_at: new Date().toISOString(), review_reason: null, needs_attention: false },
      { id: "c2bbbbbbbbb", state: "completed", total: "349.00", test_mode: false, created_at: new Date(Date.now() - 864e5).toISOString(), review_reason: null, needs_attention: false, extra_payments: [{ merchant_oid: "OWc2bbbbbbbbbR1", amount: "349.00" }] },
      { id: "f4ddddddddd", state: "failed", total: "59.00", test_mode: false, created_at: new Date(Date.now() - 1.5 * 864e5).toISOString(), failure_reason: "PAYTR_TEST_MODE", extra_payments: [] },
      { id: "c3ccccccccc", state: "payment_review", total: "99.00", test_mode: true, created_at: new Date(Date.now() - 2 * 864e5).toISOString(), review_reason: "AMOUNT_MISMATCH", needs_attention: false } ] });
    if (path === "/settings/website/members") return send(res, 200, { revision: 1, enabled: true, email_available: true, member_count: 12 });
    // Faz A M10: ürünün ObiHub web sitesi durumu ve tek ürün gönderme.
    let ipm;
    if (req.method === "GET" && (ipm = path.match(/^\/settings\/website\/integration\/products\/([^/]+)$/))) {
      const p = products.find((x) => x.id === decodeURIComponent(ipm[1]));
      if (!p) return send(res, 404, { code: "PRODUCT_NOT_FOUND", detail: "Ürün bulunamadı." });
      const matched = Boolean(p.web_matched);
      return send(res, 200, { provider: "obihub_web", product_id: p.id, external_id: matched ? p.id : null, domain: "magaza.ornek.test", connected: true, matched,
        selected: matched, ready: matched, published: matched, state: matched ? "ready" : "not_sent", reason: matched ? null : null, url: matched ? "https://magaza.ornek.test/#/product/" + p.id : null });
    }
    if (req.method === "POST" && path === "/settings/website/integration/publish") {
      let rawP = ""; req.on("data", (c) => (rawP += c));
      return req.on("end", () => { const b = JSON.parse(rawP || "{}"); console.log("WRITE", path, rawP); for (const id of b.product_ids || []) { const p = products.find((x) => x.id === id); if (p) p.web_matched = true; } send(res, 202, { queued: (b.product_ids || []).length }); });
    }
    let wtm;
    if (req.method === "POST" && (wtm = path.match(/^\/settings\/website\/transfers\/([^/]+)\/confirm$/))) {
      const o = orders.find((x) => x.id === decodeURIComponent(wtm[1]));
      console.log("WRITE", path);
      if (state.member === "1") return send(res, 403, { detail: "Bu işlemi yalnız firma sahibi yapabilir." });
      if (!o) return send(res, 409, { code: "TRANSFER_NOT_PENDING", detail: "Bekleyen havale bulunamadı veya süresi doldu." });
      if (o.status === "cancelled") return send(res, 409, { code: "ORDER_CANCELLED", detail: "İptal edilen sipariş için tahsilat onaylanamaz." });
      Object.assign(o, { status: "processing", payment_status: "paid" });
      return send(res, 200, { id: o.id, state: "completed" });
    }
    // --- Faz A: POS kataloğu (GET /catalog/items?q&for=sale&limit) ve Satış Fişleri (GET /pos/receipts, /pos/receipts/{id}).
    if (req.method === "GET" && path === "/catalog/items") {
      const q = (url.searchParams.get("q") || "").trim().toLowerCase();
      const limit = Math.min(50, Number(url.searchParams.get("limit") || 20));
      const hit = products.filter((p) => !q || [p.name, p.sku, p.barcode].some((v) => String(v || "").toLowerCase().includes(q)));
      const items = hit.slice(0, limit).map((p) => {
        const held = Number(p.web_reserved_quantity || 0);
        return { id: p.id, kind: "goods", name: p.name, sku: p.sku, barcode: p.barcode, ean: null, image_url: p.image_url || null, vat_rate: 20,
          unit_price_gross: Number(p.price).toFixed(2), tracks_stock: true, available: p.stock - held, physical_quantity: p.stock, reserved_quantity: held, sale_available_quantity: p.stock - held };
      });
      return send(res, 200, { items, truncated: hit.length > limit });
    }
    // --- NeoPOS (T-0098; sözleşme docs/paytr-neopos-plan.md). Sunucu henüz yazılmadı, bu yalnız ekran denemesi.
    if (path === "/pos/neopos") {
      const names = { a9: "PayTR", a5: "Yapı Kredi POS" };
      const view = () => { const id = state.neoAcc || null; const acc = id ? { id, name: names[id] || "Hesap" } : null;
        return { ready: !!acc, configured: true, merchant_id: "123456", test_mode: true, collection_account_id: id, collection_account: acc, missing: acc ? [] : ["collection_account"], verify_error: null }; };
      if (req.method === "GET") return send(res, 200, view());
      let rawN = ""; req.on("data", (c) => (rawN += c));
      return req.on("end", () => { console.log("WRITE", path, rawN); if (state.member === "1") return send(res, 403, { detail: "Yalnız firma sahibi değiştirebilir." }); const b = JSON.parse(rawN || "{}"); if ("collection_account_id" in b) state.neoAcc = b.collection_account_id; send(res, 200, view()); });
    }
    if (path.startsWith("/pos/neopos/payments")) {
      if (path.endsWith("/cancel")) return send(res, 200, { id: "np1", status: "cancelled" });
      return send(res, 200, { id: "np1", status: "pending", payment_url: "https://www.paytr.com/payment?paymentSessionToken=DENEME" });
    }
    if (req.method === "GET" && path === "/pos/receipts") {
      const q = (url.searchParams.get("q") || "").trim().toLowerCase();
      const page = Number(url.searchParams.get("page") || 1), per = Number(url.searchParams.get("per_page") || 25);
      const all = posSales.map((x) => x.doc).filter((d) => d && !d.deleted).reverse().filter((d) => !q || d.sale_number.toLowerCase().includes(q) || String(d.customer_name || "").toLowerCase().includes(q));
      const items = all.slice((page - 1) * per, page * per).map((d) => ({ id: d.id, sale_number: d.sale_number, created_at: d.created_at, total: d.total, vat_amount: d.vat_amount,
        payment_type: d.payment_type, customer_name: d.customer_name, status: d.status, invoice_id: d.invoice_id || null, invoice_number: d.invoice_number || null,
        receipt_delete_started: false, stock_restore_error: null, ledger_pending: false, item_count: d.items.length }));
      // Geri bildirim 2: özet (iptal edilen fiş toplama girmez; excluded_count).
      const live = all.filter((d) => d.status !== "cancelled"), by = { nakit: 0, kart: 0, acik_hesap: 0, diger: 0 };
      for (const d of live) by[d.payment_type in by && d.payment_type !== "diger" ? d.payment_type : "diger"] += Number(d.total) || 0;
      const f2 = (v) => (Math.round(v * 100) / 100).toFixed(2), unin = live.filter((d) => !d.invoice_id);
      const summary = { count: live.length, total: f2(live.reduce((a, d) => a + (Number(d.total) || 0), 0)), by_method: Object.fromEntries(Object.entries(by).map(([k, v]) => [k, f2(v)])),
        uninvoiced_count: unin.length, uninvoiced_amount: f2(unin.reduce((a, d) => a + (Number(d.total) || 0), 0)), excluded_count: all.length - live.length, currency: "TRY" };
      return send(res, 200, { items, total: all.length, page, per_page: per, summary });
    }
    let rcm;
    // M3a: fiş silme (/__mode?receiptPending=1 → ilk silme yarım kalır, pending:true).
    if (req.method === "DELETE" && (rcm = path.match(/^\/pos\/receipts\/([^/]+)$/))) {
      const d = posSales.map((x) => x.doc).find((x) => x && x.id === decodeURIComponent(rcm[1]));
      if (!d) return send(res, 404, { detail: "Satış fişi bulunamadı." });
      console.log("WRITE DELETE", path);
      // /__mode?lateTrace=1 → iz silme sırasında oluştu: sunucu arşivler (200, archived:true).
      if (state.mirrorBusy === "1") return send(res, 409, { code: "MIRROR_BUSY", detail: "Paraşüt verileri okunuyor" });
      if (state.lateTrace === "1") { const p = products.find((x) => x.id === delOne[1]); if (p) p.archived = true; return send(res, 200, { message: "Arşivlendi", archived: true }); }
      if (d.invoice_id) return send(res, 409, { detail: "Faturaya bağlı satış fişi silinemez. Önce bağlı faturanın işlemlerini tamamlayın." });
      d.status = "cancelled"; d.receipt_delete_started = true;
      if (state.receiptPending === "1") { state.receiptPending = "0"; return send(res, 200, { deleted: false, pending: true, cash_status: "pending", warnings: [], already_cancelled: false }); }
      d.deleted = true;
      return send(res, 200, { deleted: true, pending: false, cash_status: "posted", warnings: [], already_cancelled: false });
    }
    // M3b: fişten taslak fatura (tekrarında aynı fatura).
    if (req.method === "POST" && (rcm = path.match(/^\/pos\/receipts\/([^/]+)\/invoice$/))) {
      const d = posSales.map((x) => x.doc).find((x) => x && x.id === decodeURIComponent(rcm[1]));
      if (!d) return send(res, 404, { detail: "Satış fişi bulunamadı." });
      console.log("WRITE", path);
      if (d.status !== "completed" || d.receipt_delete_started) return send(res, 409, { detail: "Yalnız tamamlanmış ve silme işlemi başlamamış satış fişi faturaya dönüştürülebilir." });
      if (d.invoice_id) return send(res, 200, { invoice_id: d.invoice_id, replayed: true });
      const id = "posinv-" + d.id, number = "OBI2026" + String(300 + localInvoices.length);
      const items = d.items.map((it, i) => ({ line_key: "i" + i, kind: "product", product_id: it.product_id, product_name: it.product_name, quantity: String(it.quantity), unit: "ADET",
        unit_price: (it.unit_price / (1 + it.vat_rate / 100)).toFixed(4), price_basis: "gross", gross_unit_price: String(it.unit_price), vat_rate: it.vat_rate, discount: null,
        line_total: Math.round(it.unit_price * it.quantity * 100) / 100 }));
      localInvoices.unshift({ id, invoice_number: number, invoice_type: "satis", status: "taslak", display_status: "taslak", doc_schema: 1, currency: "TRY", customer_id: null,
        customer_name: d.customer_name || "Genel Müşteri", customer_tax_no: "", customer_tax_office: "", customer_address: "", issue_date: new Date().toISOString().slice(0, 10), due_date: null,
        items, subtotal: d.subtotal, vat_amount: d.vat_amount, total: d.total, remaining_amount: d.total, paid_amount: 0, payments: [], stock_mode: "none",
        pos_sale_id: d.id, pos_sale_number: d.sale_number, pos_payment_type: d.payment_type, source: "pos_receipt", notes: d.sale_number + " numaralı mağaza satışından oluşturuldu.", document_name: d.sale_number });
      d.invoice_id = id; d.invoice_number = number;
      return send(res, 200, { invoice_id: id, invoice_number: number });
    }
    if (req.method === "GET" && (rcm = path.match(/^\/pos\/receipts\/([^/]+)$/))) {
      const d = posSales.map((x) => x.doc).find((x) => x && x.id === decodeURIComponent(rcm[1]));
      return d ? send(res, 200, d) : send(res, 404, { detail: "Satış fişi bulunamadı." });
    }
    // Faz C1: satış ekranı ödeme hesapları (başlangıçta ayarsız; adaylar PayTR + Yapı Kredi POS).
    if (path === "/pos/payment-settings") {
      state.posPay = state.posPay || { card_account_ids: [], default_card_account_id: null, cash_account_id: null };
      const cands = [{ id: "a9", name: "PayTR", account_type: "bank", bank_name: "", provider: "paytr", web_payment: true }, { id: "a5", name: "Yapı Kredi POS", account_type: "pos", bank_name: "Yapı Kredi", provider: "", web_payment: false }];
      const view = () => { const acc = cands.filter((c) => state.posPay.card_account_ids.includes(c.id)); return { ...state.posPay, configured: acc.length > 0, card_accounts: acc,
        effective_default_card_account_id: acc.some((a) => a.id === state.posPay.default_card_account_id) ? state.posPay.default_card_account_id : null,
        card_candidates: cands, cash_candidates: [], cash_account: null, cash_account_unavailable: false, payment_provider: "manual" }; };
      if (req.method === "GET") return send(res, 200, view());
      let rawS = ""; req.on("data", (c) => (rawS += c));
      return req.on("end", () => { console.log("WRITE", path, rawS); if (state.member === "1") return send(res, 403, { detail: "Ayarlar modülünde düzenleme yetkiniz yok." }); Object.assign(state.posPay, JSON.parse(rawS || "{}")); send(res, 200, view()); });
    }
    // --- D1: POS. /__mode?posFail=1 → satış kaydedilir ama yanıt 500 (bir kez).
    if (req.method === "POST" && path === "/pos/sales") {
      let raw = "";
      req.on("data", (c) => (raw += c));
      req.on("end", () => {
        const key = req.headers["idempotency-key"];
        console.log("WRITE", path, "key=" + key, raw);
        const b = JSON.parse(raw || "{}");
        const fp = JSON.stringify(b.items.map((i) => [i.product_id, i.quantity])) + b.discount_amount + b.payment_type;
        const prev = posSales.find((x) => x.key === key);
        if (prev) {
          if (prev.fp !== fp) return send(res, 409, { detail: "Bu ödeme anahtarı farklı bir sepetle kullanılmış; yeni satış başlatın" });
          return send(res, 200, prev.resp);
        }
        const held = b.items.filter((it) => { const p = products.find((x) => x.id === it.product_id); return p && p.web_reserved_quantity > 0 && it.quantity > p.stock - p.web_reserved_quantity; });
        if (held.length) return send(res, 409, { code: "POS_STOCK_RESERVED", detail: "Ürün web sepetlerinde rezerve edilmiş. Satılabilir stok yetersiz; sepeti yenileyin.",
          product_ids: held.map((it) => it.product_id), reserved_quantity: held.reduce((t, it) => t + products.find((x) => x.id === it.product_id).web_reserved_quantity, 0) });
        // P4: kasa bacakları
        const totalC = Math.round(b.total * 100);
        let legs;
        if (b.payment_type === "acik_hesap") {
          const c = parties.find((x) => x.id === b.customer_id);
          if (!b.customer_id) return send(res, 400, { code: "POS_CUSTOMER_REQUIRED", detail: "Açık hesap için cari seçin." });
          if (!c || c.source !== "registered") return send(res, 404, { code: "CUSTOMER_NOT_FOUND", detail: "Cari bulunamadı." });
          if (c.contact_role === "supplier") return send(res, 422, { code: "POS_CUSTOMER_NOT_CUSTOMER", detail: "Tedarikçi kartına açık hesap satışı yazılamaz." });
          for (const it of b.items) { const p = products.find((x) => x.id === it.product_id); if (p) p.stock -= it.quantity; }
          c.balance += b.total;
          const resp = { id: "s" + (posSales.length + 1), sale_number: "POS-20261112-" + String(posSales.length + 1).padStart(4, "0"), total: b.total, payment_type: "acik_hesap", customer_name: c.name, customer_id: c.id, item_count: b.items.length,
            cash_status: "none", cash_entries: [], payments: [{ method: "acik_hesap", amount: Number(b.total).toFixed(2) }], ledger_status: state.posPending === "1" ? "pending" : "posted" };
          console.log("POS acik_hesap customer_id=" + b.customer_id + " paid=" + b.paid_amount);
          posSales.push({ key, fp, resp });
          return send(res, 200, resp);
        }
        if (b.payment_type === "karma") {
          if (!Array.isArray(b.payments)) return send(res, 422, { code: "POS_PAYMENT_SPLIT_REQUIRED", detail: "Karma ödemede nakit ve kart tutarları gerekli." });
          const sum = b.payments.reduce((t, x) => t + Math.round(Number(x.amount) * 100), 0);
          if (Math.abs(sum - totalC) > 1) return send(res, 422, { code: "POS_PAYMENT_SPLIT_MISMATCH", detail: "Nakit + kart toplamı fiş tutarına eşit değil." });
          legs = b.payments.filter((x) => Number(x.amount) > 0).map((x) => ({ method: x.method, amount: Number(x.amount).toFixed(2) }));
        } else legs = [{ method: b.payment_type, amount: Number(b.total).toFixed(2) }];
        const cardLeg = legs.some((l) => l.method === "kart");
        const pp = state.posPay || { card_account_ids: [] };
        if (cardLeg && !b.card_account_id && !pp.default_card_account_id) return send(res, 400, { code: "POS_CARD_ACCOUNT_REQUIRED", detail: "Kart ödemesinin yazılacağı hesabı seçin. Her satışta sormaması için Ayarlar → Satış ekranı ödeme hesapları'ndan varsayılanı belirleyin." });
        if (cardLeg && b.card_account_id && pp.card_account_ids.length && !pp.card_account_ids.includes(b.card_account_id)) return send(res, 422, { code: "POS_CARD_ACCOUNT_NOT_ALLOWED", detail: "Bu hesap satış ekranının kart hesapları arasında değil. Listeden bir hesap seçin." });
        for (const it of b.items) { const p = products.find((x) => x.id === it.product_id); if (p) p.stock -= it.quantity; }
        const cardName = b.card_account_id === "a5" ? "Yapı Kredi POS" : b.card_account_id === "a9" ? "PayTR" : "POS (Kart)";
        const pending = state.posPending === "1";
        const resp = { id: "s" + (posSales.length + 1), sale_number: "POS-20261112-" + String(posSales.length + 1).padStart(4, "0"), created_at: new Date().toISOString(), total: b.total, payment_type: b.payment_type, customer_name: b.customer_name, item_count: b.items.length,
          cash_status: pending ? "pending" : "posted",
          cash_entries: pending ? [] : legs.map((l, i) => ({ method: l.method, account_id: l.method === "kart" ? (b.card_account_id || "a3") : "a1", account_name: l.method === "kart" ? cardName : "Nakit Kasa", amount: l.amount, entry_id: "ce" + i })),
          payments: legs };
        console.log("POS card_account_id=" + (b.card_account_id || "-") + " payments=" + JSON.stringify(b.payments || null));
        posSales.push({ key, fp, resp, doc: { ...resp, status: "completed", subtotal: b.subtotal, discount_amount: b.discount_amount, vat_amount: b.vat_amount, notes: b.notes,
          items: b.items.map((it) => ({ ...it, line_total: Math.round(it.unit_price * it.quantity * 100) / 100 })) } });
        if (state.posFail === "1") { state.posFail = "0"; return send(res, 500, { detail: `Satış ${resp.sale_number} kaydedildi ancak stok düşülemedi (deneme). Aynı ödemeyi tekrar deneyin; stok yalnız bir kez düşülür.` }); }
        send(res, 200, resp);
      });
      return;
    }
    // --- B3: yeni ürün, görsel, satış durumu
    if (req.method === "POST" && path === "/products") {
      let raw = "";
      req.on("data", (c) => (raw += c));
      req.on("end", () => {
        console.log("WRITE", path, raw);
        const b = JSON.parse(raw || "{}");
        const id = "p" + (products.length + 1);
        products.unshift({ id, name: b.name, sku: b.sku, barcode: b.barcode || "", stock: b.stock || 0, price: b.price || 0, ch: { i1: { stock: 0, price: b.price || 0 }, i2: { stock: 0, price: b.price || 0 }, i4: { stock: 0, price: b.price || 0 } }, links: {}, details: {} });
        send(res, 200, { id, name: b.name, sku: b.sku, barcode: b.barcode, stock: b.stock, price: b.price });
      });
      return;
    }
    let vm; // T-0227
    if (req.method === "POST" && (vm = path.match(/^\/products\/([^/]+)\/videos$/))) {
      const p = products.find((x) => x.id === vm[1]);
      let size = 0;
      req.on("data", (c) => (size += c.length));
      req.on("end", () => {
        console.log("WRITE", path, "multipart bytes=" + size);
        const row = { ...videoRow("v" + Date.now()), position: mediaOf(p).length };
        p.videos = [...(p.videos || []), row];
        send(res, 201, { product_id: p.id, video: row, media: mediaOf(p) });
      });
      return;
    }
    if (req.method === "DELETE" && (vm = path.match(/^\/products\/([^/]+)\/videos\/([^/]+)$/))) {
      const p = products.find((x) => x.id === vm[1]);
      p.videos = (p.videos || []).filter((v) => v.id !== vm[2]);
      console.log("WRITE DELETE", path);
      // /__mode?lateTrace=1 → iz silme sırasında oluştu: sunucu arşivler (200, archived:true).
      if (state.mirrorBusy === "1") return send(res, 409, { code: "MIRROR_BUSY", detail: "Paraşüt verileri okunuyor" });
      if (state.lateTrace === "1") { const p = products.find((x) => x.id === delOne[1]); if (p) p.archived = true; return send(res, 200, { message: "Arşivlendi", archived: true }); }
      return send(res, 200, { deleted: true, id: vm[2], media: mediaOf(p) });
    }
    if (req.method === "PUT" && (vm = path.match(/^\/products\/([^/]+)\/media\/order$/))) {
      const p = products.find((x) => x.id === vm[1]);
      let raw = "";
      req.on("data", (c) => (raw += c));
      req.on("end", () => {
        console.log("WRITE PUT", path, raw);
        const order = JSON.parse(raw || "{}").order || [];
        (p.videos || []).forEach((v) => (v.position = order.indexOf(v.src)));
        send(res, 200, { product_id: p.id, media: mediaOf(p) });
      });
      return;
    }
    let im; // b3
    if (req.method === "POST" && (im = path.match(/^\/products\/([^/]+)\/images$/))) {
      const p = products.find((x) => x.id === im[1]);
      let size = 0;
      req.on("data", (c) => (size += c.length));
      req.on("end", () => {
        console.log("WRITE", path, "multipart bytes=" + size);
        const n = Date.now();
        const url = `https://cdn.example.test/tenants/t1/${p.id}/${n}.jpg`;
        p.images = [...(p.images || []), url];
        if (!p.image_url) p.image_url = url;
        send(res, 201, { product_id: p.id, images: [{ id: "img" + n, url, filename: "x.jpg", content_type: "image/jpeg", size }], image_url: p.image_url });
      });
      return;
    }
    if (req.method === "POST" && (im = path.match(/^\/products\/([^/]+)\/bulk-sales-status$/))) {
      let raw = "";
      req.on("data", (c) => (raw += c));
      req.on("end", () => {
        console.log("WRITE", path, raw);
        const p = products.find((x) => x.id === im[1]);
        const action = JSON.parse(raw || "{}").action;
        const provs = Object.keys(p.links || {});
        p.sales = Object.fromEntries(provs.map((k) => [k, action === "open" ? "active" : "inactive"]));
        send(res, 200, { success: true, action, affected_count: provs.length, providers: provs, status: action === "open" ? "active" : "inactive" });
      });
      return;
    }
    // --- Dalga 2 / B1 eşleştirme
    let lm; // b1
    if (req.method === "GET" && (lm = path.match(/^\/integrations\/([^/]+)\/source-products$/))) {
      const q = (url.searchParams.get("search") || "").toLocaleLowerCase("tr-TR");
      const pg = Number(url.searchParams.get("page") || 1), per = Number(url.searchParams.get("per_page") || 25);
      const rows = tySource.filter((x) => !q || [x.name, x.sku, x.barcode].some((v) => v.toLocaleLowerCase("tr-TR").includes(q)));
      return send(res, 200, { items: rows.slice((pg - 1) * per, pg * per).map((x) => ({ ...x, external_id: x.id })), page: pg, per_page: per, total: rows.length, total_known: true, total_pages: Math.ceil(rows.length / per), has_more: pg * per < rows.length });
    }
    if (req.method === "POST" && (lm = path.match(/^\/products\/([^/]+)\/(link|unlink)-channel$/))) {
      let raw = "";
      req.on("data", (c) => (raw += c));
      req.on("end", () => {
        console.log("WRITE", path, raw);
        const b = JSON.parse(raw || "{}");
        const p = products.find((x) => x.id === lm[1]);
        if (lm[2] === "link") {
          p.links[b.provider] = b.external_id;
          p.details[b.provider] = { integration_id: b.integration_id, ...(b.barcode ? { barcode: b.barcode } : {}) };
        } else {
          delete p.links[b.provider];
          delete p.details[b.provider];
        }
        send(res, 200, { success: true, message: "Entegrasyon eşleştirmesi kaydedildi" });
      });
      return;
    }
    if (path === "/products" && req.method === "GET" && url.searchParams.get("stock_state") === "zero") return send(res, 200, products.filter((p) => p.stock === 0).map((p) => ({ id: p.id })));
    if (path === "/products" && req.method === "GET" && url.searchParams.get("stock_state") === "low") return send(res, 200, products.slice(1, 2).map((p) => ({ id: p.id })));
    // T-0239 (web T-0179): ürün silme, arşiv, Paraşüt aynası. p1/p4/p5 aynalı, p3 izli, p2 ödeme için ayrılmış.
    const mirrorRow = (p) => (state.parasut === "1" && ["p1", "p4", "p5"].includes(p.id) && !p.detached ? { read_only: true, mirror: { provider: "parasut", state: "active" } } : {});
    const traced = (id) => id === "p3";
    const dropProducts = (ids) => ids.forEach((id) => { const i = products.findIndex((x) => x.id === id); if (i >= 0) products.splice(i, 1); });
    if (path === "/products" && req.method === "GET" && !url.searchParams.get("stock_state")) {
      const q = (url.searchParams.get("search") || "").toLowerCase();
      const only = url.searchParams.get("archived") === "only";
      return send(res, 200, products.filter((p) => (only ? p.archived : true) && (!q || p.name.toLowerCase().includes(q)))
        .map((p) => ({ id: p.id, name: p.name, sku: p.sku, barcode: p.barcode, stock: p.stock, price: p.price, archived: Boolean(p.archived), ...mirrorRow(p) })));
    }
    if (path === "/products/bulk-delete" && req.method === "POST") {
      let rawD = "";
      req.on("data", (c) => (rawD += c));
      return req.on("end", () => {
        const b = JSON.parse(rawD || "{}");
        const ids = b.product_ids || [];
        console.log("WRITE", path, rawD);
        // T-0179: /__mode?mirrorBusy=1 → ayna turu sürüyor.
        if (state.mirrorBusy === "1") return send(res, 409, { code: "MIRROR_BUSY", detail: "Paraşüt verileri okunuyor" });
        if (ids.length > 500) return send(res, 422, { code: "TOO_MANY_PRODUCTS", detail: "Tek seferde en fazla 500 ürün silinebilir." });
        const locked = ids.filter((id) => mirrorRow(products.find((x) => x.id === id) || {}).read_only);
        if (!b.detach_parasut) {
          if (locked.length) return send(res, 409, { code: "MIRROR_READ_ONLY", detail: "Paraşüt'ten geliyor", product_ids: locked });
          const t = ids.filter(traced);
          if (t.length) return send(res, 409, { code: "PRODUCT_IN_USE", detail: "Bu ürün stok hareketlerinde ya da belgelerde kullanıldığı için silinemez.", product_ids: t });
          dropProducts(ids);
          return send(res, 200, { success: true, deleted_count: ids.length });
        }
        const skipped = ids.filter((id) => products.find((x) => x.id === id)?.web_reserved_quantity).map((id) => ({ product_id: id, code: "WEB_STOCK_RESERVED", detail: "Ödeme için ayrılmış ürün silinemez." }));
        const todo = ids.filter((id) => !skipped.some((x) => x.product_id === id));
        const archived = todo.filter(traced);
        archived.forEach((id) => { const p = products.find((x) => x.id === id); p.archived = true; p.detached = true; });
        const deleted = todo.filter((id) => !traced(id));
        dropProducts(deleted);
        return send(res, 200, { success: true, deleted_count: deleted.length, archived_count: archived.length, skipped_count: skipped.length, skipped });
      });
    }
    const arc = path.match(/^\/products\/([^/]+)\/(archive|unarchive)$/);
    if (arc && req.method === "POST") {
      const p = products.find((x) => x.id === arc[1]);
      if (p) p.archived = arc[2] === "archive";
      console.log("WRITE", path);
      return send(res, 200, { success: true });
    }
    const delOne = path.match(/^\/products\/([^/]+)$/);
    if (delOne && req.method === "DELETE") {
      console.log("WRITE DELETE", path);
      // /__mode?lateTrace=1 → iz silme sırasında oluştu: sunucu arşivler (200, archived:true).
      if (state.mirrorBusy === "1") return send(res, 409, { code: "MIRROR_BUSY", detail: "Paraşüt verileri okunuyor" });
      if (state.lateTrace === "1") { const p = products.find((x) => x.id === delOne[1]); if (p) p.archived = true; return send(res, 200, { message: "Arşivlendi", archived: true }); }
      if (traced(delOne[1])) return send(res, 409, { code: "PRODUCT_IN_USE", detail: "Bu ürün stok hareketlerinde ya da belgelerde kullanıldığı için silinemez." });
      dropProducts([delOne[1]]);
      return send(res, 200, { message: "Ürün silindi" });
    }
    const prodMatch = path.match(/^\/products\/([^/]+)$/);
    if (prodMatch && (req.method === "GET" || req.method === "PATCH")) {
      const p = products.find((x) => x.id === decodeURIComponent(prodMatch[1]));
      if (!p) return send(res, 404, { detail: "Ürün bulunamadı" });
      // channel_push: p2'de Trendyol barkodu bilinmiyor (red), Woo kabul; p3'te Trendyol sonucu bekleniyor.
      const pushFor = (x) =>
        x.id === "p2"
          ? { i1: { provider: "woocommerce", ok: true, state: "ok", at: new Date().toISOString(), code: null, detail: null },
              i2: { provider: "trendyol", ok: false, state: "failed", at: new Date().toISOString(), code: "CHANNEL_BARCODE_UNKNOWN", detail: "Barkod Trendyol'da yok" } }
          : x.id === "p3"
          ? { i2: { provider: "trendyol", ok: null, state: "pending", at: new Date().toISOString(), code: null, detail: null } }
          : {};
      const view = () => ({ archived: Boolean(p.archived), ...mirrorRow(p), is_low: p.stock > 0 && p.id === products[1]?.id, critical_stock: p.id === products[1]?.id ? { total: 15 } : {}, id: p.id, name: p.name, sku: p.sku, barcode: p.barcode, stock: p.stock, price: p.price, regular_price: p.regular_price ?? p.price, short_description: p.short_description ?? "", description: p.description ?? "", channel_push: pushFor(p), channel_links: p.links, channel_details: p.details, images: p.images || [], image_url: p.image_url || null, videos: p.videos || [], media: mediaOf(p), channel_sales_status: p.sales || {} });
      if (req.method === "GET") return send(res, 200, view());
      let raw = "";
      req.on("data", (c) => (raw += c));
      req.on("end", () => {
        const b = JSON.parse(raw || "{}");
        for (const k of ["name", "sku", "barcode"]) if (typeof b[k] === "string") p[k] = b[k];
        if (Array.isArray(b.images)) p.images = b.images;
        if ("image_url" in b) p.image_url = b.image_url;
        // Faz A M4: indirim (price satış, regular_price normal fiyat).
        if (typeof b.price === "number") p.price = b.price;
        if (typeof b.regular_price === "number") p.regular_price = b.regular_price;
        if (typeof b.short_description === "string") p.short_description = b.short_description;
        if (typeof b.description === "string") p.description = b.description;
        console.log("WRITE", path, raw);
        send(res, 200, view());
      });
      return;
    }
    if (req.method === "GET" && path === "/stock/summary") {
      const tot = products.reduce((t, p) => { const r = p.id === "p2" ? 2 : 0; t.products++; t.sellable += p.stock; t.reserved += r; t.on_hand += p.stock + r; return t; }, { products: 0, sellable: 0, reserved: 0, on_hand: 0 });
      return send(res, 200, { items: [], totals: { ...tot, out_of_stock: 3, negative_stock: 1, low_stock: 2, level_defined: 5 } });
    }
    if (req.method === "GET" && path === "/stock/movements") {
      const pid = url.searchParams.get("product_id") || "";
      const limit = Math.max(1, Math.min(500, Number(url.searchParams.get("limit") || 100)));
      const skip = Math.max(0, Number(url.searchParams.get("skip") || 0));
      if (!pid) {
        // Tüm ürünler (Ürünler ekranındaki "Son stok hareketleri"): ürünler arasında dönen 35 hareket.
        const kinds = [["in", "Mal kabul"], ["sale", "POS satışı"], ["accounting_sync", "Muhasebe senkronu"], ["out", "Trendyol siparişi"], ["purchase_in", "Alış faturası"]];
        const rows = Array.from({ length: 35 }, (_, i) => ({
          id: `sm-all-${i}`, user_id: "u1", product_id: `p${(i % 9) + 1}`, movement_type: kinds[i % 5][0], quantity: kinds[i % 5][0] === "sale" ? -(1 + (i % 3)) : 1 + ((i * 3) % 12),
          delta: kinds[i % 5][0] === "accounting_sync" ? (i % 2 ? 4 : -2) : null,
          reason: kinds[i % 5][1], reference_id: null, created_at: new Date(Date.now() - i * 3600000).toISOString(), product_name: `Deneme Ürün ${(i % 9) + 1}`,
        }));
        return send(res, 200, rows.slice(skip, skip + limit));
      }
      const n = Number(pid.replace(/\D/g, "")) || 0;
      // Ürüne göre değişen sayıda satır: p3 → boş, diğerleri 4–45 hareket.
      const count = n % 3 === 0 ? 0 : 4 + ((n * 13) % 42);
      const kinds = [["in", "Mal kabul"], ["out", "Sipariş stok düşümü"], ["adjustment", "Manuel güncelleme"], ["out", "Trendyol siparişi"]];
      const all = Array.from({ length: count }, (_, i) => ({
        id: `sm-${pid}-${i}`, user_id: "u1", product_id: pid, movement_type: kinds[i % 4][0], quantity: 1 + ((i * 3) % 12),
        reason: kinds[i % 4][1], reference_id: null, created_at: new Date(Date.now() - i * 5400000).toISOString(),
      }));
      return send(res, 200, all.slice(skip, skip + limit));
    }
    if (req.method === "POST" && ["/stock/adjust", "/stock/channel-set", "/price/adjust", "/price/channel-set"].includes(path)) {
      let raw = "";
      req.on("data", (c) => (raw += c));
      req.on("end", () => {
        const b = JSON.parse(raw || "{}");
        const p = products.find((x) => x.id === b.product_id);
        if (!p) return send(res, 404, { detail: "Ürün bulunamadı" });
        if (path === "/stock/adjust") {
          // Sunucu gibi: in/out miktar kadar ekler/düşer, adjustment mutlak değer yazar.
          const q = Number(b.quantity) || 0;
          if ((b.movement_type === "in" || b.movement_type === "out") && q <= 0) return send(res, 400, { detail: "Miktar sıfırdan büyük olmalı" });
          if (b.movement_type === "out" && p.stock - q < 0) return send(res, 400, { detail: "Stok yetersiz" });
          p.stock = b.movement_type === "in" ? p.stock + q : b.movement_type === "out" ? p.stock - q : q;
          console.log("IDEMPOTENCY", req.headers["idempotency-key"] || "-");
        }
        if (path === "/price/adjust") p.price = b.price;
        if (path === "/stock/channel-set") p.ch[b.integration_id].stock = b.stock;
        if (path === "/price/channel-set" && b.integration_id === "i4") return send(res, 400, { detail: "Amazon'a fiyat gönderilmez." });
        if (path === "/price/channel-set") p.ch[b.integration_id].price = b.price;
        console.log("WRITE", path, raw);
        send(res, 200, { message: "ok" });
      });
      return;
    }
    if (path === "/integration-jobs")
      return send(res, 200, { items: [
        { id: "j1", product_name: "Deneme Ürün 3", sku: "SKU-3", provider_label: "Trendyol", integration_name: "Trendyol", status: "failed", message: "Barkod Trendyol'da zaten kayıtlı.", timestamp: new Date().toISOString(), retryable: true },
        { id: "j2", product_name: "Deneme Ürün 7", sku: "SKU-7", provider_label: "WooCommerce", integration_name: "Deneme Mağaza", status: "failed", message: "Bağlantı zaman aşımına uğradı.", timestamp: new Date().toISOString(), retryable: false },
        // Gerçek sunucu, ürünü silinmiş ve iletisi olmayan kayıtlarda "-" yer tutucusu döndürür.
        { id: "j3", product_name: "-", sku: "", provider_label: "Hepsiburada", integration_name: "Hepsiburada", status: "failed", message: "-", timestamp: new Date().toISOString(), retryable: false },
      ], total: 3, page: 1, per_page: 25 });
    if (path === "/integration-jobs/retry") return send(res, 200, { success: true, attempted: 1, success_count: 1, failed_count: 0 });
    // --- E1: HepsiJet manuel gönderi (alıcılar, gönderiler, il/ilçe/mahalle, toplu oluşturma)
    if (path === "/hepsijet/cities") return send(res, 200, { data: [{ cityId: 34, cityName: "İstanbul" }, { cityId: 6, cityName: "Ankara" }, { cityId: 35, cityName: "İzmir" }] });
    if (path.startsWith("/hepsijet/towns/")) return send(res, 200, { data: [{ townId: 1, townName: "Kadıköy" }, { townId: 2, townName: "Beşiktaş" }] });
    if (path.startsWith("/hepsijet/districts/")) return send(res, 200, { data: [{ districtId: 11, districtName: "Moda" }, { districtId: 12, districtName: "Fenerbahçe" }] });
    if (path === "/hepsijet/manual/customers" && req.method === "GET") return send(res, 200, { items: hjCustomers });
    if (path === "/hepsijet/manual/customers" && req.method === "POST")
      return (() => { let raw = ""; req.on("data", (c) => (raw += c)); req.on("end", () => { console.log("WRITE", path, raw); const c = { id: "hc" + (hjCustomers.length + 1), ...JSON.parse(raw || "{}") }; hjCustomers.unshift(c); send(res, 200, { success: true, customer: c }); }); })();
    // Alıcı düzelt / sil (13 Kas: listeden silme kalktı, ayrıntı ekranında)
    let hm;
    if ((hm = path.match(/^\/hepsijet\/manual\/customers\/([^/]+)$/)) && (req.method === "PUT" || req.method === "DELETE")) {
      const i = hjCustomers.findIndex((x) => x.id === decodeURIComponent(hm[1]));
      if (i < 0) return send(res, 404, { detail: "Müşteri bulunamadı" });
      if (req.method === "DELETE") { console.log("HJ-CUSTOMER DELETE", hm[1]); hjCustomers.splice(i, 1); return send(res, 200, { success: true }); }
      let raw = ""; req.on("data", (c) => (raw += c));
      req.on("end", () => { console.log("HJ-CUSTOMER PUT", hm[1], raw); Object.assign(hjCustomers[i], JSON.parse(raw || "{}")); send(res, 200, { success: true, customer: hjCustomers[i] }); });
      return;
    }
    if (path === "/hepsijet/manual/shipments" && req.method === "GET") return send(res, 200, { items: hjShipments });
    if ((path === "/hepsijet/manual/shipments" || path === "/hepsijet/manual/shipments/bulk") && req.method === "POST")
      return (() => { let raw = ""; req.on("data", (c) => (raw += c)); req.on("end", () => {
        console.log("WRITE", path, raw);
        const b = JSON.parse(raw || "{}");
        const mk = (p) => { const c = hjCustomers.find((x) => x.id === p.customer_id) || {}; const sh = { id: "hs" + Date.now() + Math.random().toString(36).slice(2, 5), barcode: "HJM" + Math.floor(Math.random() * 1e8), status: "new", customer_name: c.full_name, total_parcels: p.total_parcels, desi: p.desi, created_at: new Date().toISOString() }; hjShipments.unshift(sh); return sh; };
        if (path.endsWith("/bulk")) return send(res, 200, { results: (b.shipments || []).map((p) => ({ success: true, shipment: mk(p) })) });
        send(res, 200, { success: true, shipment: mk(b) });
      }); })();
    if (path.startsWith("/hepsijet/create-shipment/")) {
      // Kendi kargo koli son sözleşmesi (f7feeef08): ilk gönderi {total_parcels}; açıkken new_shipment:true ile ayrı gönderi; yoksa SHIPMENT_EXISTS.
      let raw = ""; req.on("data", (c) => (raw += c)); req.on("end", () => {
        const o = orders.find((x) => path.endsWith("/" + x.id));
        const b = JSON.parse(raw || "{}");
        const n = Number(b.total_parcels || 1);
        if (!(n >= 1 && n <= 20)) return send(res, 400, { detail: "Koli adedi 1 ile 20 arasında olmalı." });
        const list = (o && o.cargo_barcodes) || [];
        if (list.length && !b.new_shipment) return send(res, 200, { success: false, code: "SHIPMENT_EXISTS", barcode: list[list.length - 1].barcode, message: `Bu siparişin açık gönderisi var (${list[list.length - 1].barcode}).` });
        if (b.new_shipment && o && o.cargo_provider === "yurtici") return send(res, 200, { success: false, code: "NEW_SHIPMENT_UNSUPPORTED", message: "Yurtiçi Kargo'da ayrı gönderi açılamıyor." });
        const bc = "HJ" + String(Date.now()).slice(-9);
        if (o) { delete o.cargo_pending_parcels; o.cargo_barcodes = [...list, { barcode: bc, created_at: new Date().toISOString(), total_parcels: n }]; o.cargo_tracking = bc; o.total_parcels = o.cargo_barcodes.reduce((a, x) => a + (x.total_parcels || 1), 0); }
        console.log("CREATE SHIPMENT", o && o.id, "parcels=" + n, "new=" + Boolean(b.new_shipment));
        send(res, 200, { success: true, barcode: bc, total_parcels: n, message: "Gönderi oluşturuldu" });
      });
      return;
    }
    if (path === "/push-token") return send(res, 200, { ok: true });
    // --- Finans, cari, kasa, faturalar
    const today = new Date().toISOString().slice(0, 10);
    const readBody = (cb) => { let raw = ""; req.on("data", (c) => (raw += c)); req.on("end", () => { console.log("WRITE", path, raw); cb(JSON.parse(raw || "{}")); }); };
    // --- Muhasebe farkları (P5). r2'de "Farkı al" 409 ITEM_OUTDATED döner (eski kayıt yolu denensin).
    if (path === "/stock/reconciliation" && req.method === "GET")
      return send(res, 200, { items: state.demo === "1" ? [] : recon, open_count: state.demo === "1" ? 0 : recon.length, owner: { owner: "obihub", program: "bizimhesap", label: "ObiHub" }, last_run: null });
    if (req.method === "POST" && (path === "/stock/reconciliation/apply" || path === "/stock/reconciliation/dismiss"))
      return readBody((b) => {
        const ids = b.item_ids || [];
        if (path.endsWith("/apply") && ids.includes("r2"))
          return send(res, 409, { detail: { code: "ITEM_OUTDATED", message: "Seçilen fark kaydı son stok turundan eski; liste yenilendi.", item_ids: ["r2"] } });
        const before = recon.length;
        for (let i = recon.length - 1; i >= 0; i--) if (ids.includes(recon[i].id)) recon.splice(i, 1);
        const n = before - recon.length;
        return send(res, 200, path.endsWith("/apply") ? { applied: n, stale: 0, failed: 0, not_found: 0 } : { dismissed: n, not_found: 0 });
      });
    if (path === "/finance/overview")
      return send(res, 200, { cash_balance: accounts.reduce((n, a) => n + a.balance, 0), receivable: 42850.5, overdue_receivable: 6200, payable: 18400, overdue_payable: 0, month_cash_in: 91200, month_cash_out: 37400, today,
        upcoming: [
          { kind: "receivable", date: "2026-11-05", amount: 6200, currency: "TRY", title: "Elif Kaya", reference: "OBI2026101" },
          { kind: "payable", date: "2026-11-18", amount: 9400, currency: "TRY", title: "Tedarikçi A.Ş.", reference: "GF-88" },
          { kind: "receivable", date: "2026-11-22", amount: 12850.5, currency: "TRY", title: "Can Öztürk", reference: "OBI2026104" },
          { kind: "payable", date: null, undated: true, amount: 1850, currency: "TRY", title: "Kırtasiye Ltd.", reference: "GF-91", source: "obihub" },
        ] });
    // Dalga 5a: irsaliye, tekrarlayan belgeler, fiyat listesi.
    state.notes5 = state.notes5 || [{ id: "dn-0001", direction: "out", number: "IRS-2026-000001", party_name: "Elif Kaya", customer_id: "c1", issue_date: "2026-11-15", shipment_date: "2026-11-15",
      cargo: { carrier: "Aras Kargo", tracking_no: "AR123" }, lines: [{ line_key: "l-000000000001", product_id: "p1", product_name: "Deneme Ürün 1", quantity: "2", unit: "adet" }],
      invoice_status: "not_invoiced", invoice_link: null, edoc: { status: "none" }, editable: true, deletable: true, can_invoice: true, can_send_edoc: true }];
    let dnm;
    if (path === "/dispatch-notes" && req.method === "GET") {
      const dir = url.searchParams.get("direction") || "out"; const st = url.searchParams.get("status") || "";
      return send(res, 200, { items: state.notes5.filter((n) => n.direction === dir && (!st || n.invoice_status === st)), next_cursor: null });
    }
    if (path === "/dispatch-notes/prefill") {
      const oid = url.searchParams.get("order_id"); const iid = url.searchParams.get("invoice_id");
      return send(res, 200, { direction: "out", party_name: "Elif Kaya", customer_id: "c1", issue_date: "2026-11-16", shipment_method: "cargo", cargo: { carrier: oid ? "Trendyol Express" : "", tracking_no: oid ? "TEX987" : "" },
        order_id: oid || null, source_invoice_id: iid || null, order_no: oid ? "TY-1001" : "", lines: [{ product_id: "p2", product_name: "Deneme Ürün 2", quantity: "1", unit: "adet" }] });
    }
    if (path === "/dispatch-notes" && req.method === "POST") return readBody((b) => {
      const n = { ...b, id: "dn-" + Date.now(), number: "IRS-2026-00000" + (state.notes5.length + 1), invoice_status: "not_invoiced", invoice_link: null, edoc: { status: "none" }, editable: true, deletable: true, can_invoice: true, can_send_edoc: true };
      state.notes5.unshift(n); console.log("WRITE DISPATCH", req.headers["idempotency-key"], JSON.stringify(b).slice(0, 200)); return send(res, 201, { note: n, created: true, warnings: [] });
    });
    if (path === "/dispatch-notes/invoice" && req.method === "POST") return readBody((b) => {
      (b.note_ids || []).forEach((id) => { const n = state.notes5.find((x) => x.id === id); if (n) { n.invoice_status = "invoiced"; n.invoice_link = { invoice_id: "li5", invoice_number: "", kind: "converted" }; n.can_invoice = false; n.deletable = n.editable = false; } });
      console.log("WRITE DN INVOICE", JSON.stringify(b)); return send(res, 200, { invoice: { id: "li5", invoice_number: "" }, notes: b.note_ids });
    });
    if ((dnm = path.match(/^\/dispatch-notes\/([^/]+)(?:\/(e-dispatch|pdf))?$/))) {
      const n = state.notes5.find((x) => x.id === dnm[1]);
      if (!n) return send(res, 404, { code: "DISPATCH_NOT_FOUND", detail: "İrsaliye bulunamadı." });
      if (dnm[2] === "pdf") { res.writeHead(200, { "Content-Type": "application/pdf", "Access-Control-Allow-Origin": "*" }); return res.end(Buffer.from("%PDF-1.4\n%mock\n")); }
      if (dnm[2] === "e-dispatch") return readBody((b) => { if (b.confirm !== true) return send(res, 422, { code: "CONFIRMATION_REQUIRED", detail: "Onay gerekli." }); n.edoc = { status: "sent" }; n.can_send_edoc = false; n.editable = n.deletable = false; return send(res, 200, n); });
      if (req.method === "DELETE") { state.notes5 = state.notes5.filter((x) => x !== n); return send(res, 200, { id: n.id, deleted: true }); }
      return send(res, 200, n);
    }
    state.plans = state.plans || [{ id: "rp1", kind: "sales_invoice", kind_label: "Satış faturası", title: "Aylık bakım · Elif Kaya", frequency: "monthly", every: 1, start_date: "2026-10-05", status: "active", next_run_date: "2026-12-05", run_count: 2, source_invoice_id: "li1", summary: { customer_name: "Elif Kaya", source_number: "OBI2026101" } }];
    if (path === "/recurring-documents") return send(res, 200, { items: state.plans, summary: {} });
    if ((dnm = path.match(/^\/recurring-documents\/([^/]+)(?:\/(pause|resume))?$/))) {
      const pl = state.plans.find((x) => x.id === dnm[1]); if (!pl) return send(res, 404, { code: "NOT_FOUND", detail: "Plan bulunamadı." });
      if (dnm[2]) { pl.status = dnm[2] === "pause" ? "paused" : "active"; console.log("WRITE PLAN", dnm[2]); return send(res, 200, pl); }
      return send(res, 200, { ...pl, runs: [{ period: "2026-11-05", status: "done", ref_type: "sales_invoice", issued: false, ref_number: "" }, { period: "2026-10-05", status: "done", ref_type: "sales_invoice", issued: true, ref_number: "OBI2026101" }] });
    }
    if (path === "/price-lists/resolve" && req.method === "POST") return readBody((b) => send(res, 200, { price_list: b.customer_id === "c1" ? { id: "pl1", name: "Bayi" } : null, reason: null, prices: b.customer_id === "c1" ? Object.fromEntries((b.product_ids || []).map((id) => [id, { unit_price: "77.5000", gross_unit_price: "93.00", source: "list" }])) : {}, date: b.date, exchange_rate_type: "selling" }));
    // Dalga 4: bakiye sabitleme, hareket geri alma, düşük stok, toplu sayım.
    let bam;
    if ((bam = path.match(/^\/finance\/accounts\/([^/]+)\/balance-at$/))) {
      const acc = accounts.find((x) => x.id === bam[1]); return send(res, 200, { account_id: bam[1], date: url.searchParams.get("date"), balance: Number(acc ? acc.balance : 0).toFixed(2), currency: "TRY" });
    }
    if ((bam = path.match(/^\/finance\/accounts\/([^/]+)\/balance-adjustments$/)) && req.method === "POST") return readBody((b) => {
      const acc = accounts.find((x) => x.id === bam[1]);
      if (!req.headers["idempotency-key"]) return send(res, 422, { code: "IDEMPOTENCY_KEY_REQUIRED", detail: "Anahtar gerekli." });
      const diff = Number(b.target_balance) - acc.balance;
      if (Math.abs(diff) < 0.005) return send(res, 422, { code: "BALANCE_ALREADY_AT_TARGET", detail: "Bakiye o gün zaten bu tutarda." });
      acc.balance = Number(b.target_balance); entries.unshift({ id: "adj" + Date.now(), account_id: acc.id, entry_type: diff > 0 ? "income" : "expense", amount: Math.abs(diff), entry_date: b.entry_date, description: b.description || "Bakiye düzeltme", source_type: "balance_adjustment" });
      console.log("WRITE BALANCE ADJ", JSON.stringify(b)); return send(res, 200, { entry: entries[0], replayed: false, before_balance: (acc.balance - diff).toFixed(2), target_balance: Number(b.target_balance).toFixed(2), difference: diff.toFixed(2) });
    });
    if ((bam = path.match(/^\/finance\/entries\/([^/]+)$/)) && req.method === "DELETE") {
      const e = entries.find((x) => x.id === decodeURIComponent(bam[1]));
      if (!e) return send(res, 404, { detail: "Hareket bulunamadı" });
      if (e.source_type && !["manual", "transfer", "balance_adjustment"].includes(e.source_type)) return send(res, 400, { code: "ENTRY_LOCKED", detail: "Kaynağından geri alın." });
      entries.splice(entries.indexOf(e), 1); console.log("WRITE UNDO", path); return send(res, 200, { ok: true, replayed: false });
    }
    if (path === "/dashboard/low-stock") return send(res, 200, { count: 2, items: products.slice(0, 2).map((c) => ({ id: c.id, name: c.name, sku: c.sku, stock: 3, low_warehouses: [] })) });
    if (path === "/stock/count-bulk/preview" && req.method === "POST") return readBody((b) => {
      const rows = (b.lines || []).map((ln, i) => {
        const c = products.find((x) => x.barcode === ln.code || x.sku === ln.code);
        if (!c) return { index: i, code_input: ln.code, counted: ln.counted_quantity, status: "error", code: "PRODUCT_NOT_FOUND", detail: "Ürün bulunamadı.", product_id: null };
        const expected = 5; const diff = ln.counted_quantity - expected;
        return { index: i, code_input: ln.code, counted: ln.counted_quantity, product_id: c.id, name: c.name, expected, diff, status: diff ? "change" : "same" };
      });
      const sm = { lines: rows.length, changes: rows.filter((r) => r.status === "change").length, same: rows.filter((r) => r.status === "same").length, errors: rows.filter((r) => r.status === "error").length,
        increase: rows.reduce((a, r) => a + (r.diff > 0 ? r.diff : 0), 0), decrease: rows.reduce((a, r) => a + (r.diff < 0 ? -r.diff : 0), 0) };
      return send(res, 200, { warehouse: { id: b.warehouse_id, name: "Ana depo" }, lines: rows, summary: sm });
    });
    if (path === "/stock/count-bulk/apply" && req.method === "POST") return readBody((b) => {
      if (!req.headers["idempotency-key"]) return send(res, 422, { code: "IDEMPOTENCY_KEY_REQUIRED", detail: "Anahtar gerekli." });
      console.log("WRITE COUNT APPLY", JSON.stringify(b)); return send(res, 200, { status: "done", applied: b.lines.length, unchanged: 0, replayed: 0, failed: [], movement_ids: [] });
    });
    // Yeni hesap ve virman (gerçek uçlar: backend/routers/finance.py create_account, create_transfer)
    if (path === "/finance/accounts" && req.method === "POST")
      return readBody((b) => {
        if (!String(b.name || "").trim()) return send(res, 400, { detail: "Hesap adı zorunludur" });
        const acc = { id: "a" + Date.now(), name: String(b.name).trim(), account_type: b.account_type || "cash", currency: String(b.currency || "TRY").toUpperCase(), opening_balance: Number(b.opening_balance || 0), balance: Number(b.opening_balance || 0), bank_name: b.bank_name || "", iban: b.iban || "", is_default: false };
        accounts.push(acc);
        send(res, 200, acc);
      });
    if (path === "/finance/transfers" && req.method === "POST")
      return readBody((b) => {
        if (b.from_account_id === b.to_account_id) return send(res, 400, { detail: "Kaynak ve hedef hesap farklı olmalıdır" });
        const src = accounts.find((a) => a.id === b.from_account_id);
        const dst = accounts.find((a) => a.id === b.to_account_id);
        if (!src || !dst) return send(res, 404, { detail: "Transfer hesaplarından biri bulunamadı" });
        if ((src.currency || "TRY") !== (dst.currency || "TRY") && !b.to_amount) return send(res, 400, { code: "TRANSFER_TARGET_AMOUNT_REQUIRED", detail: "Karşı hesaba geçen tutarı girin." });
        const tid = "tr" + Date.now();
        src.balance -= b.amount; dst.balance += b.to_amount ? Number(b.to_amount) : b.amount; console.log("WRITE TRANSFER", JSON.stringify(b));
        const outgoing = { id: tid + "o", account_id: src.id, entry_type: "transfer_out", amount: b.amount, entry_date: b.entry_date, description: b.description || "Hesaplar arası transfer", related_account_name: dst.name };
        const incoming = { id: tid + "i", account_id: dst.id, entry_type: "transfer_in", amount: b.amount, entry_date: b.entry_date, description: b.description || "Hesaplar arası transfer", related_account_name: src.name };
        entries.unshift(outgoing, incoming);
        send(res, 200, { transfer_id: tid, outgoing, incoming });
      });
    if (state.kasa === "1") {
      const all = () => [...accounts, ...kasaExtra].filter((a) => !a.deleted && a.is_active !== false);
      const view = (a) => {
        const mirror = a.read_only === true;
        const hasMoves = a.id === "a1" || Math.abs(Number(a.balance) || 0) > 0;
        return { ...a, archived: a.archived === true, group: a.group || "obihub", read_only: mirror, has_movements: hasMoves, opening_balance_date: a.id === "a1" ? "2026-10-04" : null,
          actions: mirror ? { add_movement: false, transfer: false, edit: false, archive: false, unarchive: false, delete: false }
            : { add_movement: !a.archived, transfer: !a.archived, edit: true, archive: !a.archived && !a.is_default, unarchive: a.archived === true, delete: !a.is_default && !hasMoves } };
      };
      let km;
      if (path === "/finance/accounts" && req.method === "GET") {
        const st = url.searchParams.get("status") || "active";
        const rows = all().map(view).filter((a) => (st === "all" ? true : st === "archived" ? a.archived : !a.archived));
        rows.slice(0, 20).forEach((a) => { if (a.account_type === "cash" && a.group !== "parasut" && !a.archived) Object.assign(a, a.name === "Nakit Kasa" ? { opening_missing: true, negative_cash: true, balance: -250 } : { opening_missing: true }); });
        const tot = {}; rows.forEach((a) => { tot[a.currency] = (tot[a.currency] || 0) + a.balance; });
        const arch = {}; all().filter((a) => a.archived).forEach((a) => { arch[a.currency] = (arch[a.currency] || 0) + a.balance; });
        const prs = rows.filter((a) => a.group === "parasut").map((a) => a.id);
        const groups = [...(prs.length ? [{ key: "parasut", label: "Paraşüt hesapları", count: prs.length, account_ids: prs }] : []), { key: "obihub", label: "ObiHub hesapları", count: rows.length - prs.length, account_ids: rows.filter((a) => a.group !== "parasut").map((a) => a.id) }];
        return send(res, 200, { items: rows, groups, counts: { active: all().filter((a) => !a.archived).length, archived: all().filter((a) => a.archived).length }, totals_by_currency: tot, archived_totals_by_currency: arch });
      }
      if ((km = path.match(/^\/finance\/accounts\/([^/]+)\/(archive|unarchive)$/)) && req.method === "POST") {
        const a = all().find((x) => x.id === decodeURIComponent(km[1]));
        if (!a) return send(res, 404, { code: "ACCOUNT_NOT_FOUND", detail: "Hesap bulunamadı" });
        if (a.read_only) return send(res, 409, { code: "MIRROR_ACCOUNT_READ_ONLY", detail: "Bu hesap Paraşüt'ten geliyor." });
        if (a.is_default) return send(res, 409, { code: "ACCOUNT_DEFAULT_LOCKED", detail: "Varsayılan kasa arşivlenemez." });
        if (km[2] === "unarchive") { a.archived = false; return send(res, 200, view(a)); }
        return readBody((b) => {
          if (Math.abs(a.balance) > 0.004 && !b.confirm_nonzero_balance) return send(res, 409, { code: "ACCOUNT_BALANCE_NOT_ZERO", detail: "Hesabın bakiyesi sıfır değil. Yine de arşivlemek için onaylayın; hareketler ve bakiye korunur.", balance: a.balance, currency: a.currency });
          a.archived = true; send(res, 200, view(a));
        });
      }
      if ((km = path.match(/^\/finance\/accounts\/([^/]+)$/)) && req.method === "DELETE") {
        const a = all().find((x) => x.id === decodeURIComponent(km[1]));
        if (!a) return send(res, 404, { code: "ACCOUNT_NOT_FOUND", detail: "Hesap bulunamadı" });
        if (view(a).has_movements) return send(res, 409, { code: "ACCOUNT_HAS_MOVEMENTS", detail: "Hareketi olan hesap silinemez; arşivleyebilirsiniz." });
        a.deleted = true; return send(res, 200, { status: "deleted", id: a.id });
      }
      if ((km = path.match(/^\/finance\/accounts\/([^/]+)\/movements$/))) {
        const a = all().find((x) => x.id === decodeURIComponent(km[1]));
        if (!a) return send(res, 404, { code: "ACCOUNT_NOT_FOUND", detail: "Hesap bulunamadı" });
        const rows = a.id === "a1" ? kasaMoves : [];
        const limit = Number(url.searchParams.get("limit") || 50);
        const start = Number(url.searchParams.get("cursor") || 0);
        const pageRows = rows.slice(start, start + limit);
        const counted = rows.filter((r) => !r.before_opening);
        const sum = (d) => counted.filter((r) => r.direction === d).reduce((x, r) => x + r.amount, 0);
        const before = rows.filter((r) => r.before_opening);
        return send(res, 200, { account: view(a), items: pageRows, next_cursor: start + limit < rows.length ? String(start + limit) : null, has_more: start + limit < rows.length, total: rows.length, order: "desc", running_balance_available: true,
          totals: { currency: a.currency, in: sum("in"), out: sum("out"), net: sum("in") - sum("out"), count: rows.length, before_opening: { in: before.reduce((x, r) => x + (r.direction === "in" ? r.amount : 0), 0), out: 0, count: before.length } },
          ...(url.searchParams.get("include_undone") === "true" ? { undone_items: a.id === "a1" ? [{ id: "u1", entry_type: "income", amount: 75, entry_date: "2026-11-10", description: "Yanlış giriş", undone: true }, { id: "u2", entry_type: "income", amount: 300, entry_date: "2026-11-09", description: "Tahsilat · Deniz Ltd", undone_kind: "payment_voided" }] : [] } : {}) });
      }
    }
    if (path === "/finance/fx-rates") return send(res, 200, { available: true, date: url.searchParams.get("date"), rate_date: "2026-12-04", rates: { USD: { buying: "36.7500", selling: "36.8200" }, EUR: { buying: "40.1000", selling: "40.2000" } } });
    if (path === "/finance/accounts") return send(res, 200, { items: state.posAccts === "2" ? [...accounts, { id: "a5", name: "Yapı Kredi POS", account_type: "pos", currency: "TRY", balance: 0 }] : accounts.map((a) => (a.name === "Nakit Kasa" ? { ...a, balance: -250, opening_missing: true, negative_cash: true } : a)) });
    if (path.startsWith("/finance/accounts/")) {
      const acc = accounts.find((a) => path.endsWith("/" + a.id));
      if (!acc) return send(res, 404, { detail: "Hesap bulunamadı" });
      return send(res, 200, { account: acc, items: entries.filter((e) => e.account_id === acc.id), total: entries.length });
    }
    if (path === "/finance/entries" && req.method === "POST")
      return readBody((b) => {
        // Aşama 4 P1: işlem anahtarı (aynı anahtar → ilk sonuç, replayed); /__mode?entryFail=1 → işlenir ama 500 (bir kez).
        const ek = req.headers["idempotency-key"];
        console.log("entries key=" + ek + " category=" + b.category);
        if (ek && entryKeys.has(ek)) return send(res, 200, { id: "cash_entry:" + ek + ":main", replayed: true });
        if (ek) entryKeys.add(ek);
        if (state.entryFail === "1") { state.entryFail = "0"; const acc0 = accounts.find((a) => a.id === b.account_id); if (acc0) acc0.balance += b.entry_type === "income" ? b.amount : -b.amount; return send(res, 500, { code: "INTERNAL", detail: "Sunucu hatası" }); }
        const acc = accounts.find((a) => a.id === b.account_id);
        if (!acc) return send(res, 404, { detail: "Hesap bulunamadı" });
        acc.balance += b.entry_type === "income" ? b.amount : -b.amount;
        entries.unshift({ id: "e" + Date.now(), account_id: acc.id, entry_type: b.entry_type, amount: b.amount, entry_date: b.entry_date, description: b.description });
        send(res, 200, { ok: true });
      });
    // Finans raporları (backend/reports_period.py, reports_cash.py); örnekler web testlerinden. /__mode?reportBig=1 → döküm 409.
    if ((path === "/reports/sales" || path === "/reports/expenses") && req.method === "GET") {
      const sales = path.endsWith("sales");
      const from = url.searchParams.get("from"), to = url.searchParams.get("to"), group = url.searchParams.get("group") || "month";
      const r = (o) => ({ vat_known: true, is_return: false, origin: "obihub", category_name: "", tag_names: [], other_taxes: "0.00", ...o });
      const body = sales ? {
        period: { from, to }, group,
        currencies: [
          { currency: "TRY", totals: { count: 10, return_count: 2, net: "1750.00", vat: "342.00", other_taxes: "5.00", gross: "2197.00", vat_unknown_count: 1, vat_unknown_gross: "100.00" },
            periods: [{ key: from, to: from, count: 6, net: "1000.00", vat: "200.00", gross: "1250.00" }, { key: to, to, count: 4, net: "750.00", vat: "142.00", gross: "947.00" }],
            customers: [{ name: "Elif Kaya", count: 2, net: "1100.00", vat: "220.00", gross: "1320.00" }, { name: "Genel Müşteri", count: 8, net: "650.00", vat: "122.00", gross: "877.00" }],
            categories: [{ name: "Mağaza Satışı", count: 2, net: "150.00", vat: "30.00", gross: "185.00" }, { name: "Kategorisiz", count: 8, net: "1600.00", vat: "312.00", gross: "2012.00" }] },
          { currency: "USD", totals: { count: 1, return_count: 0, net: "100.00", vat: "20.00", other_taxes: "0.00", gross: "120.00", vat_unknown_count: 0, vat_unknown_gross: "0.00" },
            periods: [{ key: from, to, count: 1, net: "100.00", vat: "20.00", gross: "120.00" }], customers: [{ name: "Yabancı Ltd", count: 1, net: "100.00", vat: "20.00", gross: "120.00" }], categories: [],
            try_equivalent: { gross: "3900.00", missing_rate_count: 1 } }],
        rows: [r({ kind: "sales_invoice", number: "FTR-S1", date: from, party_name: 'Elif "Kaya"; Ltd', currency: "TRY", net: "100.00", vat: "20.00", gross: "120.00" }),
          r({ kind: "sales_invoice", number: "FTR-R1", date: to, party_name: "Can Öztürk", currency: "TRY", is_return: true, net: "-40.00", vat: "-8.00", gross: "-48.00" }),
          r({ kind: "pos_sale", number: "POS-1", date: to, party_name: "Genel Müşteri", currency: "TRY", net: "100.00", vat: "20.00", gross: "120.00" }),
          r({ kind: "sales_invoice", number: "USD-1", date: from, party_name: "Yabancı Ltd", currency: "USD", net: "100.00", vat: "20.00", gross: "120.00" })],
      } : {
        period: { from, to }, group,
        currencies: [{ currency: "TRY", totals: { count: 5, return_count: 1, net: "900.00", vat: "180.00", other_taxes: "0.00", gross: "1200.00", vat_unknown_count: 1, vat_unknown_gross: "120.00" },
          periods: [{ key: from, to, count: 5, net: "900.00", vat: "180.00", gross: "1200.00" }],
          categories: [{ name: "Kira", count: 3, net: "700.00", vat: "140.00", gross: "840.00" }],
          suppliers: [{ name: "Kiralayan A.Ş.", count: 1, net: "500.00", vat: "100.00", gross: "600.00" }],
          tags: [{ name: "Ofis", count: 2, net: "800.00", vat: "160.00", gross: "960.00" }, { name: "Etiketsiz", count: 3, net: "100.00", vat: "20.00", gross: "240.00" }] }],
        rows: [r({ kind: "purchase_invoice", number: "KR-1", date: from, party_name: "Kiralayan A.Ş.", currency: "TRY", category_name: "Kira", tag_names: ["Ofis"], net: "500.00", vat: "100.00", gross: "600.00" }),
          r({ kind: "expense_record", number: null, description: "Kırtasiye", date: to, currency: "TRY", net: "300.00", vat: "60.00", gross: "360.00" })],
      };
      if (url.searchParams.get("rows") === "true") {
        if (state.reportBig === "1") return send(res, 409, { code: "REPORT_TOO_LARGE", detail: "Çok büyük" });
        return send(res, 200, body);
      }
      return send(res, 200, { ...body, rows: undefined });
    }
    // KDV raporu + devir (backend/reports_vat.py, vat_carry.py); /__mode?member=… ile ekip üyesi yazamaz (403).
    if (path === "/reports/vat/carry-opening") {
      if (req.method === "GET") return send(res, 200, { opening: vatCarry.opening, history: [] });
      if (state.member && state.member !== "0") return send(res, 403, { code: "VAT_CARRY_FORBIDDEN", detail: "Açılış devri bir firma ayarıdır." });
      if (req.method === "DELETE") { vatCarry.opening = null; console.log("WRITE vat carry clear"); return send(res, 200, { opening: null }); }
      if (req.method === "PUT") return readBody((b) => {
        if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(String(b.month || ""))) return send(res, 422, { code: "VAT_CARRY_INVALID", detail: "Açılış ayı geçersiz." });
        if (!/^\d{1,12}(\.\d{1,2})?$/.test(String(b.amount || ""))) return send(res, 422, { code: "VAT_CARRY_INVALID", detail: "Tutar geçersiz." });
        vatCarry.opening = { month: b.month, amount: b.amount, updated_at: new Date().toISOString() }; console.log("WRITE vat carry", JSON.stringify(b)); return send(res, 200, { opening: vatCarry.opening });
      });
    }
    if (path === "/reports/vat" && req.method === "GET") {
      const month = url.searchParams.get("month") || "2026-11";
      const prevM = (mm) => { const [y, m] = mm.split("-").map(Number); const i = y * 12 + m - 2; return `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`; };
      const empty = month < "2026-09";
      const TRY = { currency: "TRY",
        output: { base: "1800.00", vat: "307.00", withholding: "100.00", declared_vat: "207.00", count: 7, vat_unknown_count: 0, vat_unknown_amount: "0.00", by_rate: [{ rate: "10", base: "150.00", vat: "15.00" }, { rate: "20", base: "1450.00", vat: "290.00" }, { rate: null, base: "200.00", vat: "2.00" }] },
        input: { base: "600.00", vat: "120.00", withholding: "30.00", count: 3, vat_unknown_count: 2, vat_unknown_amount: "420.00", by_rate: [{ rate: "20", base: "600.00", vat: "120.00" }] },
        result: { kdv1_net: "87.00", status: "payable", payable: "87.00", carry_forward: "0.00", withholding_payable: "30.00" } };
      const zero = { base: "0.00", vat: "0.00", withholding: "0.00", declared_vat: "0.00", count: 0, vat_unknown_count: 0, vat_unknown_amount: "0.00", by_rate: [] };
      const o = vatCarry.opening;
      const carry = !o ? { currency: "TRY", status: "not_set", opening: null, message: "Önceki aylardan devreden KDV girilmemiş. Devrin hesaplanması için bir kez açılış devrini (hangi aydan önce ne kadar KDV devrettiğinizi) girin." }
        : month < o.month ? { currency: "TRY", status: "before_opening", opening: o, message: `Açılış devri ${o.month} için girildi; bu aydan önceki devreden KDV bilinmiyor.` }
        : (() => { const cin = Number(o.amount), dv = empty ? 0 : 207, iv = empty ? 0 : 120, net = dv - iv - cin;
            return { currency: "TRY", status: "ok", message: null, opening: o, carry_in: cin.toFixed(2), declared_vat: dv.toFixed(2), input_vat: iv.toFixed(2), payable: Math.max(net, 0).toFixed(2), carry_out: Math.max(-net, 0).toFixed(2),
              result_status: net > 0 ? "payable" : net < 0 ? "carry_forward" : "zero", incomplete_months: empty ? [] : [month], foreign_currency_months: [] }; })();
      return send(res, 200, { month, carry, period: { from: month + "-01", to: month + "-28" }, previous_month: prevM(month),
        currencies: empty ? [{ currency: "TRY", output: zero, input: zero, result: { kdv1_net: "0.00", status: "zero", payable: "0.00", carry_forward: "0.00" } }] : [TRY, { currency: "USD", output: { ...zero, base: "100.00", vat: "20.00", declared_vat: "20.00", count: 1, by_rate: [{ rate: "20", base: "100.00", vat: "20.00" }] }, input: zero,
          result: { kdv1_net: "20.00", status: "payable", payable: "20.00", carry_forward: "0.00" }, try_equivalent: { output_vat: "650.00", input_vat: "0.00", missing_rate_count: 1 } }],
        previous: { month: prevM(month), currencies: [{ currency: "TRY", output_vat: "60.00", declared_vat: "60.00", input_vat: "20.00", kdv1_net: "40.00", vat_unknown_count: 1 }] },
        rows: empty ? [] : [
          { side: "sales", kind: "sales_invoice", id: "S1", number: "FTR-S1", date: month + "-05", party_name: "Elif Kaya", currency: "TRY", is_return: false, origin: "obihub", base: "150.00", vat: "25.00", withholding: "0.00", vat_known: true, rates: [{ rate: "10" }, { rate: "20" }] },
          { side: "sales", kind: "sales_invoice", id: "R1", number: "VKT2", date: month + "-08", party_name: "Can Öztürk", currency: "TRY", is_return: true, origin: "parasut", base: "-50.00", vat: "-10.00", withholding: "0.00", vat_known: true, rates: [{ rate: "20" }] },
          { side: "purchases", kind: "purchase_invoice", id: "obihub:inv-1", number: "EL2026-0001", date: month + "-12", party_name: "Tedarikçi A", currency: "TRY", is_return: false, origin: "obihub", base: "245.00", vat: "44.50", withholding: "0.00", vat_known: true, rates: [{ rate: "20" }] },
          { side: "purchases", kind: "expense_record", id: "rec-old", number: null, date: month + "-20", description: "Kira", currency: "TRY", is_return: false, origin: "obihub", vat_known: false, rates: [] },
          { side: "sales", kind: "sales_invoice", id: "U1", number: "USD-1", date: month + "-09", party_name: "Yabancı Ltd", currency: "USD", is_return: false, origin: "obihub", base: "100.00", vat: "20.00", withholding: "0.00", vat_known: true, rates: [{ rate: "20" }] }] });
    }
    if (path === "/reports/cash-bank" && req.method === "GET") {
      const acc = (id, name, currency, o, i, out, close, over = {}) => ({ id, name, account_type: "bank", currency, archived: false, read_only: false, opening: o, in: i, out, net: (Number(i) - Number(out)).toFixed(2), closing: close, transfer_in: "0.00", transfer_out: "0.00", count: 2, before_opening_count: 0, ...over });
      return send(res, 200, { date_from: url.searchParams.get("date_from"), date_to: url.searchParams.get("date_to"), as_of: "2026-11-22",
        accounts: [acc("cash", "Nakit Kasa", "TRY", "150.00", "40.00", "22.00", "168.00", { account_type: "cash", transfer_out: "15.00" }), acc("bank", "Ana Banka", "TRY", "0.00", "15.00", "0.00", "15.00", { transfer_in: "15.00" }),
          acc("old", "Kapanan Banka", "TRY", "0.00", "5.00", "0.00", "5.00", { archived: true, before_opening_count: 2 }), acc("usd", "Dolar Hesabı", "USD", "50.00", "20.00", "0.00", "70.00")],
        currencies: [{ currency: "TRY", opening: "150.00", in: "60.00", out: "22.00", net: "38.00", closing: "188.00", transfer_in: "15.00", transfer_out: "15.00", count: 5, account_count: 3 },
          { currency: "USD", opening: "50.00", in: "20.00", out: "0.00", net: "20.00", closing: "70.00", transfer_in: "0.00", transfer_out: "0.00", count: 1, account_count: 1 }], scope: { source: "finance_entries" } });
    }
    if (path === "/reports/cashflow" && req.method === "GET") {
      const view = url.searchParams.get("view") === "month" ? "month" : "week";
      const Z = Array(12).fill("0.00"), vals = (mm) => Z.map((z, i) => mm[i] || z);
      const row = (key, label, direction, values, total, overdue = "0.00", later = "0.00") => ({ key, label, direction, values, total, overdue, later, count: 1 });
      const periods = Array.from({ length: 12 }, (_, i) => { if (view === "month") { const s = new Date(Date.UTC(2026, 10 + i, 1)), e = new Date(Date.UTC(2026, 11 + i, 0)); return { index: i, start: s.toISOString().slice(0, 10), end: e.toISOString().slice(0, 10) }; }
        const s = new Date(Date.UTC(2026, 10, 16 + 7 * i)), e = new Date(Date.UTC(2026, 10, 22 + 7 * i)); return { index: i, start: s.toISOString().slice(0, 10), end: e.toISOString().slice(0, 10) }; });
      return send(res, 200, { as_of: "2026-11-22", view, periods, scope: { starting_balance: "active_accounts_balance_as_of_today" },
        currencies: [{ currency: "TRY", starting_balance: "500.00",
          rows: [row("receivables", "Beklenen tahsilatlar", "in", vals({ 1: "100.00" }), "100.00", "200.00", "300.00"), row("cheques_received", "Alınan çekler (portföy)", "in", vals({ 3: "500.00" }), "500.00", "40.00"),
            row("recurring_in", "Tekrarlayan satışlar", "in", vals({ 0: "1000.00", 5: "1000.00" }), "2000.00"), row("scheduled_in", "İleri tarihli girişler", "in", vals({ 2: "75.00" }), "75.00"),
            row("payables", "Beklenen ödemeler", "out", vals({ 2: "250.00" }), "250.00", "70.00"), row("cheques_issued", "Verilen çekler", "out", vals({ 2: "300.00" }), "300.00"),
            row("recurring_out", "Tekrarlayan giderler", "out", vals({ 0: "10.00", 1: "10.00" }), "20.00"), row("scheduled_out", "İleri tarihli çıkışlar", "out", vals({ 4: "40.00" }), "40.00")],
          net: vals({ 0: "990.00", 1: "90.00", 2: "-475.00", 3: "500.00", 4: "-40.00", 5: "1000.00" }),
          balance: ["1490.00", "1580.00", "1105.00", "1605.00", "1565.00", "2565.00", "2565.00", "2565.00", "2565.00", "2565.00", "2565.00", "2565.00"],
          totals: { in: "2675.00", out: "610.00", net: "2065.00" }, overdue: { in: "240.00", out: "70.00", net: "170.00" }, ending_balance: "2565.00",
          items: [{ id: "L2", row: "receivables", direction: "in", date: "2026-11-12", amount: "200.00", number: "FTR-L2", party: "Elif Kaya", link: { type: "sales_invoice", id: "L2" }, overdue: true, later: false, period: null },
            { id: "L1", row: "receivables", direction: "in", date: "2026-11-25", amount: "100.00", number: "FTR-L1", party: "Elif Kaya", link: { type: "sales_invoice", id: "L1" }, overdue: false, later: false, period: 1 },
            { id: "R0", row: "recurring_in", direction: "in", date: "2026-11-18", amount: "1000.00", number: null, party: null, label: "Aylık bakım", link: { type: "recurring_plan", id: "rp1" }, overdue: false, later: false, period: 0 },
            { id: "S2", row: "scheduled_in", direction: "in", date: "2026-12-01", amount: "75.00", number: null, party: "Ana Banka", link: { type: "cash_account", id: "bank" }, overdue: false, later: false, period: 2 },
            { id: "D4", row: "scheduled_out", direction: "out", date: "2026-12-15", amount: "40.00", number: "GD-4", party: "Tedarikçi X", link: { type: "expense_draft", id: "d4" }, overdue: false, later: false, period: 4 },
            { id: "P1", row: "payables", direction: "out", date: "2026-12-02", amount: "250.00", number: "NO-p1", party: "Tedarikçi X", link: { type: "expense_invoice", ref: "obihub:p1" }, overdue: false, later: false, period: 2 }] },
          { currency: "USD", starting_balance: "50.00", rows: [row("receivables", "Beklenen tahsilatlar", "in", vals({ 1: "80.00" }), "80.00")], net: vals({ 1: "80.00" }),
            balance: Z.map((_, i) => (i === 0 ? "50.00" : "130.00")), totals: { in: "80.00", out: "0.00", net: "80.00" }, overdue: { in: "0.00", out: "0.00", net: "0.00" }, ending_balance: "130.00", items: [] }] });
    }
    // Yurtiçi Kargo (backend/yurtici_shipping.py). /__mode?yurtici=0 → bağlı değil; yurticiCancel=requested → iptal doğrulanamadı.
    if (path === "/yurtici/config" && req.method === "GET") return send(res, 200, { configured: state.yurtici !== "0" });
    if ((path === "/yurtici/shipments" || path === "/yurtici/shipments/cancel") && req.method === "POST") return readBody((b) => {
      const ids = Array.isArray(b.order_ids) ? b.order_ids : [];
      if (!ids.length) return send(res, 400, { detail: "Önce en az bir sipariş seçin." });
      if (ids.length > 20) return send(res, 400, { detail: "Bir seferde en fazla 20 sipariş işlenebilir." });
      console.log("WRITE", path, JSON.stringify(b));
      const cancel = path.endsWith("cancel");
      const results = ids.map((id) => {
        const o = orders.find((x) => x.id === id);
        if (!o) return { order_id: id, success: false, status: "error", message: "Sipariş bulunamadı." };
        if (["trendyol", "hepsiburada", "idefix", "pazarama"].includes(String(o.channel))) return { order_id: id, success: false, status: "error", message: "Pazaryeri siparişi pazaryerinin kendi kargosuyla gider; Yurtiçi gönderisi açılmaz." };
        if (cancel) {
          if (state.yurticiCancel === "requested") { state.yurticiCancel = "0"; o.yurtici_cancel_status = "requested"; return { order_id: id, success: false, status: "cancel_requested", message: "İptal istendi ancak Yurtiçi'de doğrulanamadı; sipariş bağı korundu. Yeniden deneyin." }; }
          Object.assign(o, { cargo_status: "cancelled", cargo_tracking: "", yurtici_cancel_status: undefined });
          return { order_id: id, success: true, status: "cancelled", message: "Yurtiçi gönderisi iptal edildi." };
        }
        const bc = "YK" + String(Date.now()).slice(-9);
        Object.assign(o, { cargo_provider: "yurtici", cargo_status: "created", cargo_tracking: bc, cargo_company: "Yurtiçi Kargo" });
        return { order_id: id, success: true, status: "created", message: `Yurtiçi gönderisi oluşturuldu (${bc}).`, barcode: bc };
      });
      const ok = results.filter((r) => r.success).length;
      return send(res, 200, { results, success_count: ok, error_count: results.length - ok, total: results.length });
    });
    if (path === "/yurtici/labels" && req.method === "POST") return readBody((b) => {
      const ids = Array.isArray(b.order_ids) ? b.order_ids : [];
      const inc = ids.filter((id) => { const o = orders.find((x) => x.id === id); return o && o.cargo_provider === "yurtici" && o.cargo_status === "created"; });
      if (!inc.length) return send(res, 400, { detail: "Etiketi basılacak Yurtiçi gönderisi yok." });
      return send(res, 200, { success: true, format: "pdf", filename: "yurtici-etiket.pdf", data: Buffer.from("%PDF-1.4\n%mock\n").toString("base64"), included: inc, skipped: [] });
    });
    // Çalışanlar (backend/routers/employees.py). Bakiye = borç − alacak (eksi: çalışana borcumuz).
    if (path.startsWith("/employees")) {
      const bal = (e) => { const v = e.entries.filter((x) => !x.reversed).reduce((a, x) => a + (x.side === "debit" ? 1 : -1) * Number(x.amount), 0);
        return { amount: Math.abs(v).toFixed(2), currency: "TRY", direction: v > 0.004 ? "they_owe" : v < -0.004 ? "we_owe" : "none" }; };
      const view = (e) => ({ id: e.id, name: e.name, title: e.title, email: e.email, phone: e.phone, iban: e.iban, notes: e.notes, archived: e.archived, balance: bal(e),
        statement: { items: [...e.entries].reverse(), truncated: false } });
      let em;
      if (path === "/employees" && req.method === "GET") {
        const arch = url.searchParams.get("archived") === "1";
        const items = employees.filter((e) => !!e.archived === arch).map(view);
        const sum = (d) => items.filter((x) => x.balance.direction === d).reduce((a, x) => a + Number(x.balance.amount), 0).toFixed(2);
        return send(res, 200, { items, summary: { count: items.length, currency: "TRY", we_owe: sum("we_owe"), they_owe: sum("they_owe") } });
      }
      if (path === "/employees" && req.method === "POST") return readBody((b) => {
        if (!String(b.name || "").trim()) return send(res, 422, { code: "EMPLOYEE_NAME_INVALID", detail: "Çalışanın adını girin (en çok 120 karakter)." });
        const k = req.headers["idempotency-key"]; const prev = employees.find((e) => e.key && e.key === k); if (prev) return send(res, 200, view(prev));
        const e = { id: "emp-" + Date.now(), key: k, ...b, archived: false, entries: [] }; employees.push(e); console.log("WRITE employee", JSON.stringify(b)); return send(res, 200, view(e));
      });
      if ((em = path.match(/^\/employees\/([^/]+)$/))) {
        const e = employees.find((x) => x.id === em[1]); if (!e) return send(res, 404, { code: "EMPLOYEE_NOT_FOUND", detail: "Çalışan bulunamadı." });
        if (req.method === "GET") return send(res, 200, view(e));
        if (req.method === "PUT") return readBody((b) => { Object.assign(e, b); return send(res, 200, view(e)); });
      }
      if ((em = path.match(/^\/employees\/([^/]+)\/transactions$/)) && req.method === "POST") return readBody((b) => {
        const e = employees.find((x) => x.id === em[1]); if (!e) return send(res, 404, { code: "EMPLOYEE_NOT_FOUND", detail: "Çalışan bulunamadı." });
        const k = req.headers["idempotency-key"]; if (!k) return send(res, 400, { code: "IDEMPOTENCY_KEY_REQUIRED", detail: "İşlem anahtarı gerekli." });
        if (e.archived) return send(res, 409, { code: "EMPLOYEE_ARCHIVED", detail: "Bu çalışan arşivde. İşlem için önce arşivden çıkarın." });
        const acc = accounts.find((a) => a.id === b.account_id); if (!acc || acc.currency !== "TRY") return send(res, 422, { code: "EMPLOYEE_ACCOUNT_CURRENCY", detail: "Çalışan ödemeleri TL kasa ya da banka hesabından yapılır. TL bir hesap seçin." });
        if (e.entries.some((x) => x.key === k)) return send(res, 200, { replayed: true, employee: view(e) });
        console.log("WRITE employee txn", k, JSON.stringify(b));
        const label = { advance: "Avans", salary: "Maaş", bonus: "Prim", payment: "Ödeme" }[b.kind] + (b.period ? ` ${b.period}` : "");
        const t = "t" + Date.now();
        if (b.kind === "salary" || b.kind === "bonus") e.entries.push({ id: t + "c", key: k + "c", date: b.date, label: label + " tahakkuku", side: "credit", amount: b.amount, currency: "TRY", kind: "accrual", reversed: false, transaction_id: t, can_void: true });
        e.entries.push({ id: t + "d", key: k, date: b.date, label, side: "debit", amount: b.amount, currency: "TRY", kind: "payment", reversed: false, transaction_id: t, can_void: true, reference: acc.name });
        return send(res, 200, { transaction_id: t, replayed: false, balance: bal(e), employee: view(e) });
      });
      if ((em = path.match(/^\/employees\/([^/]+)\/transactions\/([^/]+)$/)) && req.method === "DELETE") {
        const e = employees.find((x) => x.id === em[1]); const rows = e ? e.entries.filter((x) => x.transaction_id === em[2]) : [];
        if (!rows.length) return send(res, 404, { code: "EMPLOYEE_TXN_NOT_FOUND", detail: "İşlem bulunamadı." });
        rows.forEach((x) => { x.reversed = true; x.can_void = false; }); return send(res, 200, { employee: view(e) });
      }
      if ((em = path.match(/^\/employees\/([^/]+)\/(archive|unarchive)$/)) && req.method === "POST") {
        const e = employees.find((x) => x.id === em[1]); if (!e) return send(res, 404, { code: "EMPLOYEE_NOT_FOUND", detail: "Çalışan bulunamadı." });
        if (em[2] === "archive" && bal(e).direction !== "none") return send(res, 409, { code: "EMPLOYEE_BALANCE_OPEN", detail: "Bu çalışanın açık bakiyesi var. Bakiye kapanmadan arşivlenemez." });
        e.archived = em[2] === "archive"; return send(res, 200, view(e));
      }
      return send(res, 404, { detail: "Bulunamadı" });
    }
    // Menü görünürlüğü (web useNavVisibility): açık sağlayıcılar; destek kapalı moddaysa support_center listede yok.
    if (path === "/integration-providers" && req.method === "GET")
      return send(res, 200, { items: [{ key: "trendyol" }, { key: "hepsiburada" }, ...(state.obiOff === "1" ? [] : [{ key: "support_center" }])] });
    // 29 Kas: Obi'ye Sor (routers/obi.py). /__mode?obiOff=1 → destek kapalı (403); obiCap=1 → hak bitti (409).
    if (path.startsWith("/obi/") && state.obiOff === "1") return send(res, 403, { detail: "Destek Merkezi bu hesap için kapalı." });
    if (path === "/obi/status" && req.method === "GET")
      return send(res, 200, { available: true, limits: { turn_cap: 15, soft_prompt_after: 8, max_message_chars: 1000, daily_limit: 100, daily_used: obiUsed },
        starters: ["Siparişlerim neden görünmüyor?", "Entegrasyonu nasıl bağlarım?", "Satış faturasını nasıl resmileştiririm?", "Gelen e-Faturayı nasıl içeri alırım?"],
        greeting: "Merhaba, ben Obi. ObiHub'da takıldığınız yerde adım adım yardımcı olurum; çözemezsem destek ekibine aktarırım." });
    if (path === "/obi/conversations" && req.method === "GET")
      return send(res, 200, { items: obiConvs.map((c) => ({ id: c.id, title: c.title, status: c.status, updated_at: c.updated_at, last_preview: (c.messages[c.messages.length - 1] || {}).content?.slice(0, 80) || "" })), total: obiConvs.length, page: 1, per_page: 50 });
    if (path === "/obi/chat" && req.method === "POST") {
      let raw = ""; req.on("data", (c) => (raw += c));
      return req.on("end", () => {
        const b = JSON.parse(raw || "{}");
        let c = b.conversation_id ? obiConvs.find((x) => x.id === b.conversation_id) : null;
        if (b.conversation_id && !c) return send(res, 404, { code: "obi_not_found", detail: "Konuşma bulunamadı." });
        if (state.obiCap === "1" && c) return send(res, 409, { code: "obi_turn_cap", detail: "Bu konuşmada mesaj sınırına ulaştık. Sorunu destek ekibine aktarabilirim.", suggest_ticket: true });
        if (!c) { c = { id: "oc" + (obiConvs.length + 1), title: String(b.message).slice(0, 60), status: "open", messages: [], user_turns: 0, ticket_id: null, ticket_code: null, updated_at: new Date().toISOString() }; obiConvs.unshift(c); }
        obiUsed += 1; c.user_turns += 1; c.updated_at = new Date().toISOString();
        const um = { id: "m" + Date.now(), role: "user", content: b.message, created_at: c.updated_at };
        const unsure = /fatura/i.test(b.message);
        const am = { id: "a" + Date.now(), role: "assistant", created_at: c.updated_at,
          content: unsure ? "Bu konuda emin değilim. Resmîleştirme ayarlarınızı görmeden yanlış yönlendirmek istemem." : "Siparişler kanal bağlantısı kurulduktan sonra 5 dakikada bir çekilir.\n1. /panel/entegrasyonlar sayfasında mağazanın durumuna bakın.\n2. Hata varsa bağlantıyı test edin.\nSiparişlerinizi /panel/siparisler ekranında görebilirsiniz.",
          ...(unsure ? {} : { articles: [{ id: "k1", title: "Siparişler neden görünmez?", route: "/panel/siparisler" }] }) };
        c.messages.push(um, am);
        setTimeout(() => send(res, 200, { conversation_id: c.id, user_message: um, message: am, turns_used: c.user_turns, turns_left: 15 - c.user_turns, turn_cap: 15,
          suggest_ticket: unsure, suggest_reason: unsure ? "unsure" : null, degraded: false, title: c.title }), 700);
      });
    }
    {
      const om = path.match(/^\/obi\/conversations\/([^/]+)(?:\/(ticket-draft|ticket))?$/);
      if (om) {
        const c = obiConvs.find((x) => x.id === om[1]);
        if (!c) return send(res, 404, { code: "obi_not_found", detail: "Konuşma bulunamadı." });
        if (!om[2] && req.method === "GET") return send(res, 200, { conversation: { id: c.id, title: c.title, status: c.status, user_turns: c.user_turns, turn_cap: 15, turns_left: 15 - c.user_turns, ticket_id: c.ticket_id, ticket_code: c.ticket_code }, messages: c.messages });
        if (!om[2] && req.method === "DELETE") { obiConvs.splice(obiConvs.indexOf(c), 1); return send(res, 200, { success: true }); }
        if (om[2] === "ticket-draft") return send(res, 200, { draft: { subject: "Satış faturası resmîleştirme", category: "billing", priority: "normal", message: "Satış faturasını resmîleştirirken nasıl ilerleyeceğimi bilemedim. Obi emin olamadı." }, source: "obi", transcript_messages: c.messages.length });
        if (om[2] === "ticket") {
          let raw = ""; req.on("data", (x) => (raw += x));
          return req.on("end", () => {
            if (c.ticket_id) return send(res, 409, { code: "obi_ticket_exists", detail: "Bu konuşma için zaten bir destek talebi açılmış.", ticket_id: c.ticket_id, ticket_code: c.ticket_code });
            Object.assign(c, { ticket_id: "t1", ticket_code: "DST-48213", status: "escalated" });
            send(res, 200, { success: true, message: "Destek talebiniz oluşturuldu.", ticket_code: c.ticket_code, ticket_id: c.ticket_id });
          });
        }
      }
    }
    // 29 Kas: stok geçmişi (routers/stock_history.py). type=giris|cikis|transfer|sayim, warehouse_id, product_id, q.
    if (path === "/stock/history" && req.method === "GET") {
      const sp = url.searchParams; const ty = sp.get("type") || ""; const wid = sp.get("warehouse_id") || ""; const pid = sp.get("product_id") || ""; const q = (sp.get("q") || "").toLowerCase();
      const wh = (id) => ({ id, name: id === "w2" ? "Mağaza deposu" : "Ana depo" });
      const base = [
        { id: "h1", created_at: "2026-11-29T07:40:00Z", type: "sale", type_label: "Satış (POS)", direction: "out", delta: -2, quantity: 2, warehouse: wh("w2"), counter_warehouse: null, warehouse_after: 10, stock_after: 22, party: { id: "c1", name: "Ayşe Yılmaz" }, document: null, reason: "", actor: { id: "u1", name: "Ece" }, legacy: false, g: "cikis" },
        { id: "h2", created_at: "2026-11-28T10:05:00Z", type: "transfer", type_label: "Transfer", direction: "transfer", delta: 0, quantity: 12, warehouse: wh("w1"), counter_warehouse: wh("w2"), warehouse_after: null, stock_after: 24, party: null, document: { type: "stock_transfer", id: "trf2", number: "TRF-2026-0002" }, reason: "Hafta sonu vitrini", actor: null, legacy: false, g: "transfer" },
        { id: "h3", created_at: "2026-11-27T13:00:00Z", type: "sale_invoice_out", type_label: "Sipariş çıkışı", direction: "out", delta: -1, quantity: 1, warehouse: wh("w1"), counter_warehouse: null, warehouse_after: 23, stock_after: 24, party: null, document: { type: "order", id: "o1", number: "TY-10421" }, reason: "", actor: null, legacy: false, g: "cikis" },
        { id: "h4", created_at: "2026-11-25T08:30:00Z", type: "purchase_in", type_label: "Alış girişi", direction: "in", delta: 20, quantity: 20, warehouse: wh("w1"), counter_warehouse: null, warehouse_after: 24, stock_after: 25, party: { id: "s1", name: "Kaya Tedarik" }, document: { type: "purchase_invoice", id: "pi1", number: "KAY2026000045" }, reason: "", actor: null, legacy: false, g: "giris" },
        { id: "h5", created_at: "2026-11-20T09:00:00Z", type: "count_adjust", type_label: "Sayım farkı", direction: "out", delta: -1, quantity: 1, warehouse: wh("w1"), counter_warehouse: null, warehouse_after: 4, stock_after: 5, party: null, document: null, reason: "Aşama 3 P2: raf sayımı", actor: { id: "u1", name: "Ece" }, legacy: false, g: "sayim" },
        { id: "h6", created_at: "2026-11-02T09:00:00Z", type: "in", type_label: "Elle giriş", direction: "in", delta: 6, quantity: 6, warehouse: null, counter_warehouse: null, warehouse_after: null, stock_after: 6, party: null, document: null, reason: "", actor: null, legacy: true, g: "giris" },
      ];
      const items = base.filter((r) => (!ty || r.g === ty) && (!wid || r.warehouse?.id === wid || r.counter_warehouse?.id === wid) && (!q || "seramik kupa 350 ml kupa-01".includes(q)))
        .map(({ g, ...r }) => ({ ...r, product: { id: pid || "p1", name: "Seramik Kupa 350 ml", sku: "KUPA-01" } }));
      return send(res, 200, { items, next_cursor: null });
    }
    // 29 Kas: depolar arası transfer (routers/stock_stockTransfers.py). /__mode?trfFail=1 → Paraşüt'e iletilemedi örneği.
    if (path === "/stock/transfers" && req.method === "GET") {
      const st = url.searchParams.get("status") || ""; const q = (url.searchParams.get("q") || "").toLowerCase();
      const items = stockTransfers.filter((t) => (!st || t.status === st) && (!q || [t.number, t.name].some((v) => String(v).toLowerCase().includes(q))));
      return send(res, 200, { items, next_cursor: null });
    }
    if (path === "/stock/transfers" && req.method === "POST") {
      let raw = ""; req.on("data", (c) => (raw += c));
      return req.on("end", () => {
        const b = JSON.parse(raw || "{}"); const wh = { w1: "Ana depo", w2: "Mağaza deposu" };
        if (b.from_warehouse_id === b.to_warehouse_id) return send(res, 422, { code: "SAME_WAREHOUSE", detail: "Çıkış ve giriş deposu aynı olamaz." });
        const id = "trf" + (stockTransfers.length + 1);
        const lines = (b.lines || []).map((l, i) => { const p = products.find((x) => x.id === l.product_id) || {}; const neg = (p.stock || 0) - l.quantity < 0;
          return { line_index: i, product_id: l.product_id, product_name: p.name || l.product_id, sku: p.sku || "", quantity: l.quantity, applied: true, reversed: false, warnings: neg ? [{ code: "NEGATIVE_STOCK", product_id: l.product_id, warehouse_id: b.from_warehouse_id, after: (p.stock || 0) - l.quantity }] : [] }; });
        const t = { id, number: `TRF-2026-${String(stockTransfers.length + 1).padStart(4, "0")}`, name: b.name, date: b.date, from_warehouse_id: b.from_warehouse_id, to_warehouse_id: b.to_warehouse_id,
          from_warehouse_name: wh[b.from_warehouse_id] || "Depo", to_warehouse_name: wh[b.to_warehouse_id] || "Depo", note: b.note || null, lines, status: "applied", error: null, parasut_sync: null };
        stockTransfers.unshift(t);
        send(res, 201, { transfer: t, warnings: lines.flatMap((l) => l.warnings) });
      });
    }
    {
      const tm = path.match(/^\/stock\/transfers\/([^/]+)(?:\/(cancel|parasut-sync|pdf))?$/);
      if (tm) {
        const t = stockTransfers.find((x) => x.id === tm[1]);
        if (!t) return send(res, 404, { code: "TRANSFER_NOT_FOUND", detail: "Transfer fişi bulunamadı." });
        if (!tm[2] && req.method === "GET") return send(res, 200, t);
        if (tm[2] === "pdf") { res.writeHead(200, { "Content-Type": "application/pdf", "Access-Control-Allow-Origin": "*" }); return res.end(Buffer.from(PDF64, "base64")); }
        if (tm[2] === "parasut-sync") { t.parasut_sync = { status: "sent", retryable: false, rejected: [], error: null }; return send(res, 200, t); }
        if (tm[2] === "cancel") {
          let raw = ""; req.on("data", (c) => (raw += c));
          return req.on("end", () => {
            if (t.status !== "applied" && t.status !== "failed") return send(res, 409, { code: "TRANSFER_NOT_CANCELLABLE", detail: "Transfer henüz tamamlanıyor; birkaç dakika sonra yeniden deneyin." });
            Object.assign(t, { status: "cancelled", cancel_reason: JSON.parse(raw || "{}").reason, cancelled_at: new Date().toISOString(), lines: t.lines.map((l) => ({ ...l, reversed: l.applied })) });
            send(res, 200, t);
          });
        }
      }
    }
    // Hesap ve firma silme talebi (1 Ara; App Store 5.1.1(v)). Parola "Deneme123!" doğru sayılır; yanlışsa 401 INVALID_PASSWORD.
    if (path === "/account/deletion-request") {
      if (req.method === "GET") return send(res, 200, state.deletion || { status: "none" });
      if (req.method === "DELETE") { state.deletion = { status: "none" }; return send(res, 200, { status: "none" }); }
      if (req.method === "POST") {
        let raw = ""; req.on("data", (c) => (raw += c)); req.on("end", () => {
          const b = JSON.parse(raw || "{}");
          console.log("DELETION REQUEST", raw.replace(/"password":"[^"]*"/, '"password":"***"'));
          if (b.password !== "Deneme123!") return send(res, 400, { detail: { code: "INVALID_PASSWORD", message: "Parola yanlış." } });
          const now = new Date(); const later = new Date(now.getTime() + 30 * 86400000);
          state.deletion = { status: "pending", requested_at: now.toISOString(), scheduled_for: later.toISOString() };
          send(res, 202, state.deletion);
        });
        return;
      }
    }
    // Ürün besin değerleri (30 Kas, yayın 14): p1 destekli (INGOBIO teması gibi), diğerleri supported:false.
    let nm;
    if ((nm = path.match(/^\/products\/([^/]+)\/nutrition$/))) {
      const std = [["energy_kcal", "Enerji", "kcal"], ["energy_kj", "Enerji", "kJ"], ["fat", "Yağ", "g"], ["saturated_fat", "Doymuş yağ", "g"], ["carbohydrate", "Karbonhidrat", "g"],
        ["sugars", "Şekerler", "g"], ["fibre", "Lif", "g"], ["protein", "Protein", "g"], ["salt", "Tuz", "g"]].map(([key, label, unit]) => ({ key, label, unit }));
      state.nutrition = state.nutrition || { p1: { serving_g: "50", basis: "100g", rows: [{ key: "energy_kcal", value: "223.19" }, { key: "salt", value: "0.05" }], note: "" } };
      const view = (id) => ({ product_id: id, supported: id === "p1", nutrition: state.nutrition[id] || null, table: null, standard_rows: std, units: ["g", "mg", "µg", "kcal", "kJ"] });
      if (req.method === "PUT") {
        let raw = ""; req.on("data", (c) => (raw += c)); req.on("end", () => {
          const b = JSON.parse(raw || "{}");
          if (!("nutrition" in b)) return send(res, 422, { detail: { code: "NUTRITION_MISSING", message: "nutrition alanı eksik." } });
          if (b.nutrition === null) delete state.nutrition[nm[1]];
          else state.nutrition[nm[1]] = { ...b.nutrition, rows: b.nutrition.rows.map((r) => ({ ...r, value: String(r.value).replace(",", ".") })), serving_g: String(b.nutrition.serving_g).replace(",", ".") };
          console.log("NUTRITION PUT", nm[1], raw);
          send(res, 200, view(nm[1]));
        });
        return;
      }
      return send(res, 200, view(nm[1]));
    }
    // Stok değeri raporu (30 Kas; GET /reports/stock-value).
    if (path === "/reports/stock-value" && req.method === "GET") {
      const q = (url.searchParams.get("q") || "").toLocaleLowerCase("tr-TR");
      const rows = [
        { product_id: "p1", name: "Seramik Kupa", sku: "SKU-1", barcode: "8690000000011", quantity: "24", unit_label: "adet", unit_cost: "50.0000", cost_source: "avg_cost", purchase_value: "1200.00", unit_sale_price_net: "149.90", sales_value: "3597.60", potential_profit: "2397.60", margin_pct: "66.64" },
        { product_id: "p3", name: "Filtre kahve 250 g", sku: "KHV-250", barcode: "8690000000035", quantity: "140", unit_label: "adet", unit_cost: "60.0000", cost_source: "card_cost", purchase_value: "8400.00", sales_value: "20860.00", potential_profit: "12460.00", margin_pct: "59.73" },
        { product_id: "p2", name: "Bambu Altlık", sku: "SKU-2", barcode: null, quantity: "-3", unit_label: "adet", unit_cost: null, purchase_value: null, sales_value: null, potential_profit: null, margin_pct: null },
        { product_id: "p9", name: "İthal fincan seti", sku: "IMP-9", quantity: "6", unit_cost: "12.5", cost_source: "avg_cost", purchase_value: "75.00", sales_value: "180.00", potential_profit: "105.00", margin_pct: "58.33", currency: "USD", archived: true },
      ].filter((r) => !q || r.name.toLocaleLowerCase("tr-TR").includes(q));
      return send(res, 200, { items: rows, total: rows.length, page: 1, per_page: 50, currency: "TRY",
        totals: { quantity: "167", product_count: 4, reserved_quantity: "12", purchase_value: "9600.00", sales_value: "24457.60", potential_profit: "14857.60",
          missing_cost_count: 1, missing_price_count: 0, negative_stock_count: 1, negative_hidden_count: 0, foreign_currency_count: 1 } });
    }
    // Depolar (30 Kas; routers/warehouses.py): with_totals=1 toplamlar, include_archived=0 arşivi gizler.
    const WH = [
      { id: "w1", name: "Ana depo", code: "ANA", is_default: true, address: { district: "Kadıköy", city: "İstanbul" }, parasut: { name: "Merkez" }, totals: { products: 48, quantity: 1240, negative_products: 2 } },
      { id: "w2", name: "Mağaza deposu", code: null, address: { district: "Bornova", city: "İzmir" }, totals: { products: 12, quantity: 95, negative_products: 0 } },
      { id: "w3", name: "Eski depo", archived: true, totals: { products: 0, quantity: 0, negative_products: 0 } },
    ];
    if (path === "/warehouses" && req.method === "GET") {
      const tot = url.searchParams.get("with_totals") === "1";
      const arch = url.searchParams.get("include_archived") === "1";
      return send(res, 200, { items: WH.filter((w) => arch || !w.archived).map((w) => (tot ? w : { ...w, totals: undefined })), split: { status: "done" } });
    }
    if (path === "/settings/warehouse-source" && req.method === "GET") return send(res, 200, { parasut_connected: true, source: url.searchParams.get("m") || "obihub" });
    let whm;
    if ((whm = path.match(/^\/warehouses\/([^/]+)\/stock$/))) {
      const q = (url.searchParams.get("q") || "").toLocaleLowerCase("tr-TR");
      const all = [
        { product_id: "p1", name: "Seramik Kupa", sku: "SKU-1", barcode: "8690000000011", quantity: 24, purchase_value: "1200.00", sales_value: "3597.60" },
        { product_id: "p2", name: "Bambu Altlık", sku: "SKU-2", barcode: null, quantity: -3, purchase_value: "-90.00", sales_value: null },
        { product_id: "p3", name: "Filtre kahve 250 g", sku: "KHV-250", barcode: "8690000000035", quantity: 140, purchase_value: "8400.00", sales_value: "20860.00" },
      ].filter((r) => !q || r.name.toLocaleLowerCase("tr-TR").includes(q));
      return send(res, 200, { items: all, next_cursor: null });
    }
    if ((whm = path.match(/^\/warehouses\/([^/]+)$/))) {
      const w = WH.find((x) => x.id === whm[1]);
      return w ? send(res, 200, w) : send(res, 404, { detail: { code: "WAREHOUSE_NOT_FOUND", message: "Depo bulunamadı." } });
    }
    // Pazaryeri iade talepleri (routers/marketplace_returns.py).
    if (path === "/marketplace-returns" && req.method === "GET") {
      const st = url.searchParams.get("state");
      const items = mpReturns.filter((r) => !st || r.state === st).map((r) => ({ ...r, actions: mpCaps(r) }));
      const summary = { requested: 0, approved: 0, rejected: 0, cancelled: 0, stock_action_needed: 0 };
      for (const r of mpReturns) { summary[r.state] += 1; if (r.stock_advice.state === "suggested") summary.stock_action_needed += 1; }
      return send(res, 200, { items, total: items.length, page: 1, limit: 100, summary });
    }
    if (path === "/marketplace-returns/sync" && req.method === "POST") return send(res, 200, { stores: 2, fetched: 3, new: 0, orders_marked: 0, errors: [] });
    let mrm;
    if (path === "/marketplace-questions/capabilities" && req.method === "GET")
      return send(res, 200, { channels: [{ provider: "trendyol", label: "Trendyol", enabled: true, status: "supported", connected: true, sync_error: null },
        { provider: "hepsiburada", label: "Hepsiburada", enabled: true, status: "supported", connected: true, sync_error: "Hepsiburada soru servisi yetki vermedi; mağaza API anahtarını kontrol edin." },
        { provider: "idefix", label: "İdefix", enabled: true, status: "supported", connected: true, sync_error: null }, { provider: "n11", label: "N11", enabled: false, status: "unsupported", connected: false }] });
    if (path === "/marketplace-questions" && req.method === "GET") {
      const st = url.searchParams.get("status"); const pv = url.searchParams.get("provider"); const qq = (url.searchParams.get("q") || "").toLocaleLowerCase("tr-TR");
      const page = Number(url.searchParams.get("page") || 1); const limit = Number(url.searchParams.get("limit") || 20);
      let items = mpQuestions.filter((x) => (!st ? true : st === "waiting" ? ["waiting", "verifying"].includes(x.status) : x.status === st) && (!pv || x.provider === pv)
        && (!qq || `${x.question} ${x.product?.name || ""} ${x.order_number || ""}`.toLocaleLowerCase("tr-TR").includes(qq)));
      const total = items.length; items = items.slice((page - 1) * limit, page * limit);
      const summary = { waiting: 0, verifying: 0, answered: 0, rejected: 0, expired: 0, unknown: 0, total: mpQuestions.length, due_soon: 0, overdue: 0 };
      for (const x of mpQuestions) { summary[x.status] = (summary[x.status] || 0) + 1; if (x.status === "waiting" && x.remaining_seconds < 86400) summary.due_soon += 1; }
      return send(res, 200, { items, total, page, limit, total_pages: Math.max(1, Math.ceil(total / limit)), summary });
    }
    if (path === "/marketplace-questions/sync" && req.method === "POST") return send(res, 200, { stores: 3, fetched: 5, new: 0, updated: 1, errors: [] });
    let mqm;
    if (req.method === "POST" && (mqm = path.match(/^\/marketplace-questions\/([^/]+)\/answer$/))) {
      const x = mpQuestions.find((y) => y.id === decodeURIComponent(mqm[1]));
      if (!x) return send(res, 404, { detail: { code: "QUESTION_NOT_FOUND", message: "Soru bulunamadı." } });
      if (x.status !== "waiting") return send(res, 409, { detail: { code: "QUESTION_NOT_WAITING", message: "Bu soru artık cevap beklemiyor." } });
      return readBody((body) => {
        const text = String(body?.text || "").trim();
        if (/küfür/i.test(text)) return send(res, 422, { detail: { code: "MARKETPLACE_REJECTED", message: `${x.provider_label} cevabı kabul etmedi: uygunsuz içerik` } });
        if (x.rules.min > 1 && text.length < x.rules.min) return send(res, 422, { detail: { code: "ANSWER_TOO_SHORT", message: `${x.provider_label} cevabı en az ${x.rules.min} karakter olmalı.` } });
        Object.assign(x, { status: "verifying", status_label: "Onay bekleniyor", can_answer: false, answer: { text, source: "obihub", by: "Deneme Kullanıcı", at: new Date().toISOString(), pending: true } });
        return send(res, 200, { ...x });
      });
    }
    // Yetenek kaydı (registry): HB hakedişi bu yayında "yakında" (28 Kas PM).
    if (path === "/integrations/capabilities" && req.method === "GET")
      return send(res, 200, { keys: [{ key: "finance", label: "Hakediş ve komisyon" }], items: [
        { provider: "trendyol", label: "Trendyol", capabilities: { finance: { status: "supported", implemented: true, partial: false, note: "" } } },
        { provider: "hepsiburada", label: "Hepsiburada", capabilities: { finance: { status: "supported", implemented: true, partial: false, coming_soon: false, note: "" } } }] });
    if (path === "/marketplace-finance/capabilities" && req.method === "GET")
      return send(res, 200, { channels: [{ provider: "trendyol", label: "Trendyol", enabled: true, status: "supported", connected: true, sync_error: null, last_sync_at: "2026-11-28T08:00:00Z" },
        { provider: "hepsiburada", label: "Hepsiburada", enabled: true, status: "supported", coming_soon: false, connected: true, sync_error: null, last_sync_at: "2026-11-30T08:00:00Z" },
        { provider: "idefix", label: "İdefix", enabled: true, status: "partial", note: "İdefix ödeme bilgisi vermiyor; kayıtlar ObiHub siparişinden türetilir.", connected: true, sync_error: null },
        { provider: "n11", label: "N11", enabled: false, status: "unsupported", note: "N11 hakediş servisi SOAP; henüz bağlı değil.", connected: true }] });
    if (path === "/marketplace-finance/summary" && req.method === "GET") {
      const pv = url.searchParams.get("provider");
      const totals = [{ currency: "TRY", gross_sales_text: "48250.00", commission_text: "7237.50", returns_text: "1890.00", cargo_text: "2140.00", discount_text: "650.00", other_deductions_minor: 12000, other_deductions_text: "120.00",
        platform_discount_minor: 30000, platform_discount_text: "300.00", net_text: "36512.50", pending_text: "12400.00", paid_text: "24112.50", unknown_minor: 0 }];
      if (!pv) totals.push({ currency: "EUR", gross_sales_text: "120.00", commission_text: "18.00", returns_text: "0.00", cargo_text: "0.00", discount_text: "0.00", net_text: "102.00", pending_text: "102.00", paid_text: "0.00", unknown_minor: 0 });
      // 29 Kas: güncel bakiye + gelecek ödemeler. /__mode?tyBal=0 kapalı, stale → bayat, multi → iki hesap.
      const NOTE = "Kargo ve hizmet kesintileri faturalandıkça düşer; Trendyol panelindeki tahmini tutarlar bu yüzden biraz farklı olabilir.";
      const bal = (acc, label, text, sync, stale) => ({ currency: "TRY", balance_minor: Math.round(Number(text) * 100), balance_text: text, line_count: 14, account_id: acc, account_label: label, integration_id: "i-" + acc, last_sync_at: sync, stale });
      const up = (date, acc, label, text, n) => ({ date, currency: "TRY", amount_minor: Math.round(Number(text) * 100), amount_text: text, line_count: n, account_id: acc, account_label: label });
      const ty = state.tyBal === "0" ? { open_balance: [], upcoming: [] } : state.tyBal === "multi"
        ? { open_balance: [bal("111", "Ana mağaza", "12345.67", "2026-11-29T06:30:00Z", false), bal("222", "Outlet", "2210.00", null, true)],
            upcoming: [up("2026-12-01", "111", "Ana mağaza", "5000.00", 6), up("2026-12-01", "222", "Outlet", "1200.00", 3), up("2026-12-04", "111", "Ana mağaza", "7345.67", 8), up(null, "222", "Outlet", "1010.00", 1)] }
        : { open_balance: [bal("111", "Ana mağaza", "12345.67", "2026-11-29T06:30:00Z", state.tyBal === "stale")], upcoming: [up("2026-12-01", "111", "Ana mağaza", "5000.00", 6), up("2026-12-04", "111", "Ana mağaza", "7345.67", 8)] };
      const channels = [{ provider: "trendyol", label: "Trendyol", ...ty, open_note: NOTE }, { provider: "idefix", label: "İdefix", open_balance: [], upcoming: [], open_note: "" }].filter((c) => !pv || c.provider === pv);
      return send(res, 200, { totals, channels, payouts: [{ provider: "trendyol", label: "Trendyol", source: "payment_order", ref: "PO-88412", date: "2026-11-20", line_count: 34, amount_text: "18250.40", currency: "TRY" },
        { provider: "hepsiburada", label: "Hepsiburada", source: "paid_lines", ref: "", date: "2026-11-18", line_count: 12, amount_text: "5862.10", currency: "TRY" }] });
    }
    if (path === "/marketplace-finance/lines" && req.method === "GET") {
      const a = (g, c, k, n) => ({ gross: { minor: g * 100, text: g.toFixed(2) }, commission: { minor: c * 100, text: c.toFixed(2) }, cargo: { minor: k * 100, text: k.toFixed(2) }, net: { minor: n * 100, text: n.toFixed(2) }, paid_amount: { minor: 0, text: "0.00" } });
      const items = [{ id: "l1", provider: "trendyol", provider_label: "Trendyol", kind: "sale", kind_label: "Satış", type_raw: "Satış", transaction_day: "2026-11-22", order_number: "TY-10421", document_number: "", currency: "TRY", paid: false, amounts: a(450, 67.5, 34.99, 347.51) },
        { id: "l2", provider: "hepsiburada", provider_label: "Hepsiburada", kind: "return", kind_label: "İade", type_raw: "İade", transaction_day: "2026-11-21", order_number: "HB-88213", currency: "TRY", paid: true, amounts: a(0, 0, 0, -189) },
        { id: "l3", provider: "trendyol", provider_label: "Trendyol", kind: "payment", kind_label: "Ödeme", type_raw: "Hakediş ödemesi", transaction_day: "2026-11-20", document_number: "PO-88412", currency: "TRY", informational: true, paid: true,
          amounts: { ...a(0, 0, 0, 0), paid_amount: { minor: 1825040, text: "18250.40" } } }];
      const page = Number(url.searchParams.get("page") || 1);
      return send(res, 200, { items: page === 1 ? items : [], total: 3, page, limit: 50, total_pages: 1 });
    }
    if (path === "/marketplace-finance/reconciliation" && req.method === "GET") {
      const st = url.searchParams.get("status") || "";
      const all = [{ provider: "trendyol", provider_label: "Trendyol", order_number: "TY-10421", order_date: "2026-11-18", currency: "TRY", status: "matched", status_label: "Eşleşti", marketplace: { amount: { text: "450.00" }, net: { text: "347.51" } }, obihub_amount_text: "450.00", diff_minor: 0, diff_text: "0.00" },
        { provider: "hepsiburada", provider_label: "Hepsiburada", order_number: "HB-90001", order_date: "2026-11-17", currency: "TRY", status: "amount_diff", status_label: "Tutar farkı", note: "Pazaryeri indirim uygulamış", marketplace: { amount: { text: "240.00" }, net: { text: "198.00" } }, obihub_amount_text: "265.00", diff_minor: -2500, diff_text: "-25.00" },
        { provider: "trendyol", provider_label: "Trendyol", order_number: "TY-99001", order_date: "2026-11-15", currency: "TRY", status: "missing_in_obihub", status_label: "ObiHub'da yok", marketplace: { amount: { text: "129.90" } }, obihub_amount_text: null },
        { provider: "hepsiburada", provider_label: "Hepsiburada", order_number: "HB-70011", order_date: "2026-10-28", currency: "TRY", status: "missing_in_marketplace", status_label: "Hakediş gelmedi", marketplace: null, obihub_amount_text: "310.00" }];
      const summary = { total: all.length, matched: 1, amount_diff: 1, missing_in_obihub: 1, missing_in_marketplace: 1 };
      const items = all.filter((r) => !st || r.status === st);
      return send(res, 200, { items, total: items.length, page: 1, limit: 50, total_pages: 1, summary, rules: { missing_after_days: 14 } });
    }
    if (path === "/marketplace-finance/sync" && req.method === "POST") {
      const id = `fj${Date.now()}`; mpFinance.jobs[id] = { polls: 0 }; console.log("WRITE finance-sync", id);
      return send(res, 202, { job_id: id, state: "running", message: "Hakediş eşitlemesi arka planda başladı." });
    }
    let mfm;
    if (req.method === "GET" && (mfm = path.match(/^\/marketplace-finance\/sync\/([^/]+)$/))) {
      const j = mpFinance.jobs[decodeURIComponent(mfm[1])];
      if (!j) return send(res, 404, { detail: { code: "JOB_NOT_FOUND", message: "Eşitleme işi bulunamadı." } });
      j.polls += 1;
      return send(res, 200, j.polls < 2 ? { state: "running" } : { state: "done", new: 3, errors: [] });
    }
    if (path === "/marketplace-returns/reject-reasons" && req.method === "GET") {
      const pv = url.searchParams.get("provider");
      const reasons = pv === "trendyol" ? [{ id: "51", label: "Olağan dışı kullanım veya hasar", file_required: true }, { id: "451", label: "Analize alacağım", file_required: false }]
        : pv === "idefix" ? [{ id: "7", label: "Ürün kullanılmış", file_required: false }] : [{ id: "ProductIsDamaged", label: "Ürün hasarlı geldi", file_required: false }];
      return send(res, 200, { provider: pv, support: "supported", reasons });
    }
    if (req.method === "POST" && (mrm = path.match(/^\/marketplace-returns\/([^/]+)\/(approve|reject|preapprove|delivered)$/))) {
      const r = mpReturns.find((x) => x.id === decodeURIComponent(mrm[1]));
      if (!r) return send(res, 404, { detail: "İade kaydı bulunamadı." });
      const act = mrm[2];
      if (!mpCaps(r)[act]) return send(res, 409, { detail: "Bu iade için bu işlem şu an yapılamaz." });
      // HB: ön onay sürerken onay/ret 409 (sunucu metni gösterilmeli).
      if (r.provider === "hepsiburada" && r.status_raw === "AwaitingPreApproval" && (act === "approve" || act === "reject"))
        return send(res, 409, { detail: "Hepsiburada ön onay işlemi sürüyor; ürün size ulaşınca onay ya da ret verebilirsiniz." });
      console.log("WRITE return-action", r.id, act);
      if (act === "preapprove") { r.preapproved = true; r.status_raw = "AwaitingAction"; }
      else if (act === "delivered") r.delivered = true;
      else r.action = { type: act === "reject" && r.provider === "idefix" ? "decline_request" : act, state: "done" };
      return send(res, 200, { success: true, item: { ...r, actions: mpCaps(r) } });
    }
    if (req.method === "POST" && (mrm = path.match(/^\/marketplace-returns\/([^/]+)\/dismiss-stock-advice$/))) {
      const r = mpReturns.find((x) => x.id === decodeURIComponent(mrm[1]));
      if (!r) return send(res, 404, { detail: "İade kaydı bulunamadı" });
      console.log("WRITE dismiss-stock-advice", r.id);
      r.stock_advice.state = "dismissed";
      return send(res, 200, { success: true });
    }
    // Netgsm SMS (backend/routers/netgsm.py). /__mode?smsUnknown=1 → toplu gönderim 503 UNKNOWN_OUTCOME; smsOwner=0 → ekip üyesi.
    if (path.startsWith("/netgsm")) {
      const g = sms;
      // /__mode?smsOn=1: bağlı ve gönderici seçili Netgsm (toplu SMS denemesi).
      if (state.smsOn === "1" && !g.connected) Object.assign(g, { connected: true, username: "850xxxxxxx", enabled: true, sender: "OBIHUB" });
      const view = () => ({ connected: g.connected, auth_failed: false, username: g.connected ? g.username : "", enabled: g.enabled, sender: g.sender, encoding: g.encoding, store_name: g.store_name,
        channels: g.channels, rules: g.rules, senders: g.connected ? g.senders : [], revision: g.revision, last_error: "", verified_at: g.connected ? "2026-11-22T09:15:00Z" : null,
        variables: { order: ["ad", "siparis_no", "tutar", "kargo_firmasi", "takip_no", "magaza"], bulk: ["ad", "magaza"] }, max_recipients: 5000, can_manage_credentials: state.smsOwner !== "0" });
      const err = (st, code, detail) => send(res, st, { code, detail });
      if (path === "/netgsm" && req.method === "GET") return send(res, 200, view());
      if (path === "/netgsm/credentials" && req.method === "PUT") return readBody((b) => {
        if (state.smsOwner === "0") return err(403, "FORBIDDEN", "Netgsm hesabını yalnız firma sahibi bağlayabilir.");
        if (b.password === "hatali") return err(400, "AUTH_FAILED", "Netgsm kullanıcı adı veya şifresi hatalı.");
        console.log("WRITE netgsm credentials user=" + b.username + " password=<gizli>");
        Object.assign(g, { connected: true, username: String(b.username || ""), revision: g.revision + 1 });
        send(res, 200, view());
      });
      if (path === "/netgsm/credentials" && req.method === "DELETE") { Object.assign(g, { connected: false, sender: "", revision: g.revision + 1 }); return send(res, 200, view()); }
      if (path === "/netgsm/settings" && req.method === "PUT") return readBody((b) => {
        if (b.expected_revision !== g.revision) return err(409, "DRAFT_CHANGED", "Ayarlar başka yerde değişti.");
        if (b.enabled && !b.sender) return err(400, "SENDER_REQUIRED", "Otomatik SMS'i açmak için bir gönderici adı seçin.");
        console.log("WRITE netgsm settings", JSON.stringify(b));
        Object.assign(g, { enabled: b.enabled, sender: b.sender, encoding: b.encoding, store_name: b.store_name, channels: b.channels, rules: b.rules, revision: g.revision + 1 });
        send(res, 200, view());
      });
      if (path === "/netgsm/senders") return send(res, 200, { senders: g.senders });
      if (path === "/netgsm/balance") return send(res, 200, { items: [{ name: "SMS", amount: "1.240 adet" }, { name: "TL", amount: "85,40" }] });
      if (path === "/netgsm/preview") return readBody((b) => {
        const known = b.scope === "bulk" ? ["ad", "magaza"] : ["ad", "siparis_no", "tutar", "kargo_firmasi", "takip_no", "magaza"];
        const unknown = [...String(b.text || "").matchAll(/\[([^\]]+)\]/g)].map((x) => x[1]).filter((x) => !known.includes(x));
        const sample = { ad: "Ayşe Yılmaz", siparis_no: "1042", tutar: "349,90 TL", kargo_firmasi: "Aras Kargo", takip_no: "AR123", magaza: g.store_name || "Mağaza" };
        const text = String(b.text || "").replace(/\[([^\]]+)\]/g, (a, k) => sample[k] || a);
        const limit = b.encoding === "DEFAULT" ? 917 : 900;
        send(res, 200, { text, unknown, length: text.length, limit, fits: text.length <= limit });
      });
      if (path === "/netgsm/recipients") {
        const src = url.searchParams.get("source");
        // 24 Kas: parametresiz → birleşik liste (cari + tüm kanal sipariş müşterileri + web üyeleri) ve filtre özetleri.
        if (!src) {
          const day = (d) => new Date(Date.now() - d * 86400000).toISOString();
          const items = [
            { phone: "+905301112233", name: "Mehmet Demir", sources: ["website_member", "order"], customer_id: null, role: null, city: "İstanbul", class_ids: [], channels: ["website"], order_count: 2, last_order_at: day(12) },
            { phone: "+905321234567", name: "Can Öztürk", sources: ["customer", "order"], customer_id: "c2", role: "customer", city: "Ankara", class_ids: ["k-vip"], channels: ["trendyol"], order_count: 5, last_order_at: day(3) },
            { phone: "+905431112233", name: "Ayşe Yılmaz", sources: ["customer"], customer_id: "c3", role: "customer", city: "İzmir", class_ids: [], channels: [], order_count: 0, last_order_at: null },
            { phone: "+905441239876", name: "Kaya Tedarik", sources: ["customer"], customer_id: "c9", role: "supplier", city: "Bursa", class_ids: [], channels: [], order_count: 0, last_order_at: null },
            { phone: "+905551112233", name: "Elif Kaya", sources: ["customer", "order", "website_member"], customer_id: "c1", role: "both", city: "İzmir", class_ids: ["k-vip"], channels: ["hepsiburada", "website"], order_count: 9, last_order_at: day(40) },
            { phone: "+905061112244", name: "Şükrü Çelik", sources: ["order"], customer_id: null, role: null, city: "Iğdır", class_ids: [], channels: ["n11"], order_count: 1, last_order_at: day(200) },
          ];
          return send(res, 200, { items, without_phone: 3, truncated: false, facets: {
            channels: [{ key: "website", label: "Web mağaza", count: 2 }, { key: "trendyol", label: "Trendyol", count: 1 }, { key: "hepsiburada", label: "Hepsiburada", count: 1 }, { key: "n11", label: "n11", count: 1 }],
            cities: [{ name: "Ankara", count: 1 }, { name: "Bursa", count: 1 }, { name: "Iğdır", count: 1 }, { name: "İstanbul", count: 1 }, { name: "İzmir", count: 2 }],
            classes: [{ id: "k-vip", name: "VIP", kind: "category", count: 2 }] } });
        }
        const items = src === "customers" ? [{ name: "Elif Kaya", phone: "+905551112233" }, { name: "Can Öztürk", phone: "+905321234567" }, { name: "Ayşe Yılmaz", phone: "+905431112233" }]
          : src === "website_members" ? [{ name: "Mehmet Demir", phone: "+905301112233" }, { name: "Elif Kaya", phone: "+905551112233" }] : [];
        return send(res, 200, { items, without_phone: src === "customers" ? 2 : 0, truncated: false });
      }
      if (path === "/netgsm/campaigns" && req.method === "GET") return send(res, 200, { items: g.campaigns.map(({ recipients, ...r }) => r) });
      // 25 Kas: kayıtlı alıcı listeleri (firma başına 50 liste, liste başına 5.000 kişi). /__mode?listCap=3 → liste sınırı 3 (deneme).
      g.lists = g.lists || [{ id: "L1", name: "VIP müşteriler", members: [{ phone: "+905551112233", name: "Elif Kaya" }, { phone: "+905321234567", name: "Can Öztürk" }], created_at: "2026-11-20T09:00:00Z", updated_at: "2026-11-24T12:00:00Z" },
        { id: "L2", name: "Boş liste", members: [], created_at: "2026-11-22T09:00:00Z", updated_at: "2026-11-22T09:00:00Z" }];
      const cap = Number(state.listCap) || 5000;
      const lv = (l) => ({ id: l.id, name: l.name, count: l.members.length, created_at: l.created_at, updated_at: l.updated_at });
      const addMembers = (l, ms) => {
        let added = 0, already = 0, invalid = 0, skipped = 0;
        for (const m of ms || []) {
          const ph = String(m.phone || ""); if (!/^\+90\d{10}$/.test(ph)) { invalid++; continue; }
          if (l.members.some((x) => x.phone === ph)) { already++; continue; }
          if (l.members.length >= cap) { skipped++; continue; }
          l.members.push({ phone: ph, name: m.name || "", source: m.source || null }); added++;
        }
        l.updated_at = new Date().toISOString();
        return { list: lv(l), added, already, invalid, skipped, count: l.members.length, limit_reached: skipped > 0, max_members: cap };
      };
      const nameBad = (n) => !String(n || "").trim() || String(n).trim().length > 80;
      const nameTaken = (n, except) => g.lists.some((l) => l.id !== except && l.name.toLocaleLowerCase("tr") === String(n).trim().toLocaleLowerCase("tr"));
      if (path === "/netgsm/lists" && req.method === "GET") return send(res, 200, { items: g.lists.map(lv), max_lists: 50, max_members: cap });
      if (path === "/netgsm/lists" && req.method === "POST") return readBody((b) => {
        if (nameBad(b.name)) return err(400, "INVALID_LIST_NAME", "Liste adı 1–80 karakter olmalı.");
        if (nameTaken(b.name)) return err(409, "LIST_NAME_TAKEN", "Bu adla bir liste var.");
        if (g.lists.length >= 50) return err(409, "LIST_LIMIT", "En çok 50 liste.");
        const l = { id: "L" + (Date.now() % 100000), name: String(b.name).trim(), members: [], created_at: new Date().toISOString(), updated_at: new Date().toISOString() };
        g.lists.unshift(l);
        send(res, 201, addMembers(l, b.members));
      });
      let lm;
      if ((lm = path.match(/^\/netgsm\/lists\/([^/]+)(\/members(\/remove)?)?$/))) {
        const l = g.lists.find((x) => x.id === lm[1]);
        if (!l) return err(404, "LIST_NOT_FOUND", "Liste bulunamadı.");
        if (!lm[2] && req.method === "GET") return send(res, 200, { ...lv(l), members: l.members });
        if (!lm[2] && req.method === "PATCH") return readBody((b) => {
          if (nameBad(b.name)) return err(400, "INVALID_LIST_NAME", "Liste adı 1–80 karakter olmalı.");
          if (nameTaken(b.name, l.id)) return err(409, "LIST_NAME_TAKEN", "Bu adla bir liste var.");
          l.name = String(b.name).trim(); l.updated_at = new Date().toISOString(); send(res, 200, lv(l));
        });
        if (!lm[2] && req.method === "DELETE") { g.lists = g.lists.filter((x) => x !== l); console.log("WRITE delete list", l.id); return send(res, 200, { deleted: true }); }
        if (lm[2] && !lm[3] && req.method === "POST") return readBody((b) => {
          if (l.members.length >= cap) { const r = addMembers(l, b.members); return send(res, 409, { code: "LIST_FULL", detail: "Liste dolu.", ...r }); }
          send(res, 200, addMembers(l, b.members));
        });
        if (lm[3] && req.method === "POST") return readBody((b) => {
          const before = l.members.length; l.members = l.members.filter((x) => !(b.phones || []).includes(x.phone)); l.updated_at = new Date().toISOString();
          send(res, 200, { removed: before - l.members.length, count: l.members.length, list: lv(l) });
        });
      }
      if (path === "/netgsm/campaigns" && req.method === "POST") return readBody((b) => {
        const prev = g.campaigns.find((c) => c.request_id === b.request_id);
        if (prev) { console.log("netgsm campaign replay", b.request_id); return send(res, 200, prev); }
        if (Boolean(b.list_id) === Array.isArray(b.recipients)) return err(422, "INVALID_CAMPAIGN", "Liste ya da alıcı seçin (ikisinden yalnız biri).");
        if (b.list_id) {
          const l = g.lists.find((x) => x.id === b.list_id);
          if (!l) return err(404, "LIST_NOT_FOUND", "Liste bulunamadı.");
          if (!l.members.length) return err(400, "LIST_EMPTY", "Liste boş.");
          b.recipients = l.members.map((x) => ({ phone: x.phone, name: x.name })); b.list_name = l.name;
        }
        if (!g.sender) return err(400, "SENDER_REQUIRED", "SMS göndermek için ayarlardan bir gönderici adı seçin.");
        if (b.commercial && !["BRAND", "RETAILER", "BRAND_AND_RETAILER"].includes(b.iys_filter)) return err(400, "IYS_FILTER_REQUIRED", "Ticari SMS için İYS filtresi seçilmelidir.");
        if (b.commercial && !b.consent_ack) return err(400, "CONSENT_REQUIRED", "İzin onayı gerekli.");
        console.log("WRITE netgsm campaign", b.request_id, b.recipients.length);
        if (state.smsUnknown === "1") { state.smsUnknown = "0"; return err(503, "UNKNOWN_OUTCOME", "Netgsm'e istek gönderildi ama yanıt alınamadı; SMS gitmiş olabilir. Yeniden göndermeden önce Netgsm panelinden kontrol edin."); }
        const c = { id: "cmp" + (g.campaigns.length + 1), request_id: b.request_id, state: "sent", text: b.text, commercial: b.commercial, iys_filter: b.iys_filter, sender: g.sender,
          total: b.recipients.length, accepted: b.recipients.length, rejected: 0, invalid: 0, duplicates: 0, rejected_items: [], created_at: new Date().toISOString(), list_id: b.list_id || null, list_name: b.list_name || null };
        g.campaigns.unshift(c);
        send(res, 200, c);
      });
      if (path === "/netgsm/messages") return send(res, 200, { items: [
        { id: "m1", event: "created", order_no: "1042", customer_name: "Ayşe Yılmaz", phone: "+90 543 *** ** 33", state: "sent", delivery: "DELIVERED", created_at: "2026-11-22T08:10:00Z" },
        { id: "m2", event: "shipped", order_no: "1039", customer_name: "Can Öztürk", phone: "+90 532 *** ** 67", state: "sent", delivery: "NOT_DELIVERED", fail_reason: "IYS_REJECTED", created_at: "2026-11-21T16:40:00Z" },
        { id: "m3", event: "admin_created", order_no: "1042", customer_name: "", phone: "+90 555 *** ** 33", state: "unknown", error: "Netgsm yanıt vermedi.", created_at: "2026-11-21T12:00:00Z" },
      ] });
      return send(res, 404, { detail: "Bulunamadı" });
    }
    // Yeni cari (gerçek uç: backend/routers/customers.py create_customer)
    if (path === "/customers" && req.method === "POST")
      return readBody((b) => {
        if (!String(b.name || "").trim()) return send(res, 400, { detail: "Müşteri adı zorunludur" });
        const party = { id: "c" + Date.now(), name: String(b.name).trim(), phone: b.phone || "", email: b.email || "", tax_no: b.tax_no || "", tax_office: b.tax_office || "", address: b.address || "", contact_role: b.contact_role || "customer", source: "registered", currency: "TRY", opening_balance: Number(b.opening_balance || 0), balance: Number(b.opening_balance || 0), payments: [] };
        parties.push(party);
        send(res, 200, { ...party, balance: 0, pos_sales_count: 0, pos_sales_total: 0 });
      });
    // /__mode?custFail=1 → arama (per_page≠100) 500; probeFail=1 → kesin ad sorgusu (per_page=100) 500.
    if (path === "/customers" && state.custFail === "1" && url.searchParams.get("per_page") !== "100") return send(res, 500, { detail: "Sunucu hatası" });
    if (path === "/customers" && state.probeFail === "1" && url.searchParams.get("per_page") === "100") return send(res, 500, { detail: "Sunucu hatası" });
    if (path === "/customers")
      return send(res, 200, { items: parties.filter((p) => classMatch(p, url.searchParams)).filter((p) => { const q = (url.searchParams.get("search") || ""); let re; try { re = new RegExp(q, "i"); } catch { re = /$^/; } const bs = url.searchParams.get("balance_status"); const rl = url.searchParams.get("role"); return (!q || re.test(p.name)) && (!bs || (bs === "receivable" ? p.balance > 0 : p.balance < 0)) && (!rl || (rl === "supplier" ? p.balance < 0 : p.balance >= 0)); }), total: parties.length, page: 1, per_page: 30, total_pages: 1, summary: { total_receivable: 19050.5, total_payable: 9400, by_currency: { TRY: { total_receivable: 19050.5, total_payable: 9400 }, USD: { total_receivable: 1200, total_payable: 0 } } } });
    // C5: cari oku / düzenle / sil / siparişleri
    let ca; // Dalga 1: cari arşivle
    if ((ca = path.match(/^\/customers\/([^/]+)\/(archive|unarchive)$/)) && req.method === "POST") {
      const party = parties.find((p) => p.id === decodeURIComponent(ca[1]));
      if (!party) return send(res, 404, { detail: "Müşteri bulunamadı" });
      party.archived = ca[2] === "archive"; console.log("WRITE ARCHIVE", path); return send(res, 200, { ok: true, archived: party.archived });
    }
    // B2B faz 2: Web Bayileri (özet, başvurular, bayi kartları, davetler).
    if (!state.b2b) state.b2b = {
      apps: [{ id: "a1", status: "pending", member_id: "m1", member_email: "bayi@akdeniz.test", member_name: "Ayşe Kaya", company_title: "Akdeniz Bisiklet Ltd. Şti.", tax_kind: "vkn", tax_number: "1234567890", tax_office: "Kadıköy", contact_name: "Ayşe Kaya", phone: "05321234567", note: "Yıllık 200 bisiklet alımı planlıyoruz.", created_at: "2026-11-27T09:00:00Z",
        suggestions: [{ customer_id: "c2", name: "Akdeniz Bisiklet", tax_no: "1234567890", email: "muhasebe@akdeniz.test", match: "tax_number", bound_to_other_member: false, price_list_id: "pl9", price_list_name: "Toptan +%5", price_list_currency: "TRY", website_dealer_group_id: null }] }],
      cards: [{ customer_id: "c1", name: "Elif Kaya", tax_no: "11111111111", member_email: "elif@ornek.test", group_id: "g1", group_name: "Altın Bayiler", group_active: true, status: "active", priced: true },
        { customer_id: "c3", name: "Kuzey Spor", member_email: "kuzey@spor.test", group_id: null, group_name: null, status: "suspended", priced: false }],
      invites: [{ id: "i1", email: "yeni@bayi.test", group_id: "g1", group_name: "Altın Bayiler", customer_id: "c4", customer_name: "Yeni Bayi Ltd.", status: "pending", expires_at: "2026-12-12T10:00:00Z", created_at: "2026-11-28T10:00:00Z", resend_count: 0 }],
    };
    if (path === "/settings/website/dealers/summary")
      return send(res, 200, { pending_applications: state.b2b.apps.filter((a) => a.status === "pending").length, pending_invites: state.b2b.invites.filter((i) => i.status === "pending").length, dealers: state.b2b.cards.length, groups: 2, can_manage_groups: true, can_manage_dealers: true, can_read_people: true, b2b_mode: state.b2bMode || "mixed", store_methods: ["paytr"] });
    if (path === "/settings/website/dealers/applications") return send(res, 200, { items: state.b2b.apps.filter((a) => a.status === (url.searchParams.get("status") || "pending") || url.searchParams.get("status") === "all") });
    let dm;
    if ((dm = path.match(/^\/settings\/website\/dealers\/applications\/([^/]+)$/))) { const a = state.b2b.apps.find((x) => x.id === dm[1]); return a ? send(res, 200, a) : send(res, 404, { code: "DEALER_APPLICATION_NOT_FOUND", detail: "Başvuru bulunamadı." }); }
    if (req.method === "POST" && (dm = path.match(/^\/settings\/website\/dealers\/applications\/([^/]+)\/(approve|reject)$/)))
      return readBody((b) => {
        const a = state.b2b.apps.find((x) => x.id === dm[1]);
        if (!a) return send(res, 404, { code: "DEALER_APPLICATION_NOT_FOUND", detail: "Başvuru bulunamadı." });
        if (a.status !== "pending") return send(res, 409, { code: "DEALER_APPLICATION_DECIDED", detail: "Bu başvuru zaten sonuçlandırıldı." });
        console.log("WRITE dealer", dm[2], JSON.stringify(b));
        if (dm[2] === "approve" && b.customer?.mode === "new" && !b.group_id) return send(res, 422, { code: "DEALER_PRICE_LIST_REQUIRED", detail: "Bayi için kartta fiyat listesi ya da fiyat kaynağı olan aktif bir bayi grubu seçilmeli." });
        a.status = dm[2] === "approve" ? "approved" : "rejected";
        if (a.status === "approved") state.b2b.cards.unshift({ customer_id: b.customer?.customer_id || "c9", name: a.company_title, member_email: a.member_email, group_id: b.group_id, group_name: b.group_id ? "Altın Bayiler" : null, status: "active", priced: true });
        send(res, 200, { application: a });
      });
    if (path === "/settings/website/dealers/cards") return send(res, 200, { items: state.b2b.cards });
    if (path === "/settings/website/dealers/invites" && req.method === "GET") return send(res, 200, { items: state.b2b.invites });
    if (path === "/settings/website/dealers/invites" && req.method === "POST")
      return readBody((b) => { console.log("WRITE dealer invite", JSON.stringify(b)); const iv = { id: "i" + (state.b2b.invites.length + 1), email: b.email, group_id: b.group_id, group_name: b.group_id ? "Altın Bayiler" : null, customer_name: b.customer?.name || "Cari", status: "pending", expires_at: "2026-12-12T10:00:00Z", created_at: new Date().toISOString(), resend_count: 0 }; state.b2b.invites.unshift(iv); send(res, 200, { invite: iv, created: true, linked: false }); });
    if (req.method === "POST" && (dm = path.match(/^\/settings\/website\/dealers\/invites\/([^/]+)\/(cancel|resend)$/))) {
      const iv = state.b2b.invites.find((x) => x.id === dm[1]);
      if (!iv || iv.status !== "pending") return send(res, 409, { code: "DEALER_INVITE_NOT_PENDING", detail: "Bu davet artık beklemede değil." });
      if (dm[2] === "resend") return send(res, 429, { code: "DEALER_INVITE_RESEND_TOO_SOON", detail: "Daveti yeniden göndermek için biraz bekleyin." });
      iv.status = "cancelled"; console.log("WRITE dealer invite cancel", iv.id); return send(res, 200, { invite: iv });
    }
    // B2B faz 1-2: web üyeleri ve bayi grupları.
    if (path === "/customers/website-members")
      return send(res, 200, { items: [{ id: "wm1", email: "elif@ornek.test", name: "Elif Kaya" }, { id: "wm2", email: "bayi@akdeniz.test", name: "Akdeniz Bisiklet" }] });
    if (path === "/settings/website/dealers/groups")
      return send(res, 200, { items: [{ id: "g1", name: "Altın Bayiler", active: true, price_list_id: "pl1" }, { id: "g2", name: "Eski Grup", active: false }] });
    let cm; // c5
    if ((cm = path.match(/^\/customers\/([^/]+)$/))) {
      const party = parties.find((p) => p.id === decodeURIComponent(cm[1]));
      if (!party) return send(res, 404, { detail: "Müşteri bulunamadı" });
      if (req.method === "GET") return send(res, 200, { contact_role: "customer", customer_type: "individual", ...party });
      if (req.method === "DELETE" && Math.abs(party.balance) > 0.004) return send(res, 409, { detail: { code: "CUSTOMER_HAS_BALANCE", message: "Bu carinin açık bakiyesi var; bakiye kapanmadan silinemez." } });
      if (req.method === "DELETE" && party.has_activity) return send(res, 409, { code: "CUSTOMER_HAS_ACTIVITY", detail: "Hesap hareketi olan cari silinemez; bakiyesi sıfır olsa da faturaları ve tahsilatları bu kartta durur. Kartı silmek yerine arşivleyin." });
      if (req.method === "DELETE") { parties.splice(parties.indexOf(party), 1); console.log("WRITE DELETE", path); return send(res, 200, { ok: true }); }
      if (req.method === "PUT") return readBody((b) => { if ("opening_balance" in b) console.log("UYARI: opening_balance gönderildi"); console.log("WRITE PUT customer", JSON.stringify(b)); if (b.website_dealer === true && !b.website_member_id && !party.website_member_id) return send(res, 422, { code: "DEALER_MEMBER_INVALID", detail: "Bayi için doğrulanmış bir web sitesi üyesi seçin." }); Object.assign(party, b); send(res, 200, party); });
    }
    if ((cm = path.match(/^\/customers\/([^/]+)\/orders$/)))
      return send(res, 200, { items: orders.slice(0, 3).map((o, i) => ({ id: o.id, channel_order_id: o.channel_order_id, channel: o.channel, status: o.status, total_amount: o.total_amount, currency: "TRY", order_date: o.order_date, ...(i === 0 ? { invoice_number: "OBI2026101" } : i === 1 ? { parasut_invoice_id: 98765 } : {}) })), total: 3 });
    // C8: teklif oluşturma (Paraşüt kişi/ürün arama + POST /parasut/sales-offers; /__mode?offerFail=1 → teklif oluşur ama 502)
    if (path === "/parasut/contacts") {
      const q = (url.searchParams.get("search") || "").toLocaleLowerCase("tr-TR");
      const all = [{ id: "k1", name: "Acme Ticaret A.Ş.", email: "satin@acme.test", city: "İstanbul" }, { id: "k2", name: "Elif Kaya", email: "elif@example.test", city: "Ankara" }, { id: "k3", name: "Acar Lojistik", city: "İzmir" }];
      return send(res, 200, { contacts: all.filter((c) => !q || c.name.toLocaleLowerCase("tr-TR").includes(q)), total: 3 });
    }
    if (path === "/parasut/products") return send(res, 200, { items: [{ id: "pp1", name: "Danışmanlık (saat)", list_price: "1250.50", vat_rate: "20", currency: "TRL" }, { id: "pp2", name: "Kurulum hizmeti", sales_price: 800, vat_rate: "18" }, { id: "pp3", name: "Kitap", list_price: "95", vat_rate: "0" }], total: 3 });
    if (path === "/parasut/sales-offers" && req.method === "POST")
      return readBody((b) => {
        const key = req.headers["idempotency-key"];
        const bodyText = JSON.stringify(b);
        console.log("OFFER-CREATE key=" + (key || "-") + " " + bodyText);
        if (key && offerKeys.has(key)) {
          const prev = offerKeys.get(key);
          if (prev.body !== bodyText) return send(res, 409, { code: "IDEMPOTENCY_CONFLICT", detail: "Farklı gövde." });
          if (!prev.out) return send(res, 409, { code: "PARASUT_RESULT_UNCERTAIN", detail: "Sonuç belirsiz." });
          return send(res, 200, { ...prev.out, replayed: true });
        }
        if (!b.contact_id) return send(res, 422, { detail: "contact_id zorunlu" });
        const r2 = (n) => Math.round(n * 100) / 100;
        let sub = 0, disc = 0, vat = 0;
        const line_items = b.items.map((it, i) => { const g = it.quantity * it.unit_price; const d = it.discount_type === "amount" ? it.discount_value : g * it.discount_value / 100; sub += g; disc += d; vat += (g - d) * it.vat_rate / 100; return { id: "ol" + i, description: it.description, quantity: it.quantity, unit_price: it.unit_price, vat_rate: it.vat_rate, discount_type: it.discount_type, discount_value: it.discount_value }; });
        const c = { k1: "Acme Ticaret A.Ş.", k2: "Elif Kaya", k3: "Acar Lojistik" }[b.contact_id] || "Müşteri";
        const offer = { id: "of" + Date.now(), description: b.description, issue_date: b.issue_date, due_date: b.due_date, currency: b.currency, status: "waiting", contact_id: b.contact_id, contact_name: c, net_total: r2(sub - disc + vat).toFixed(2), gross_total: r2(sub - disc + vat).toFixed(2), subtotal: r2(sub).toFixed(2), total_vat: r2(vat).toFixed(2), total_discount: r2(disc).toFixed(2), computed_total_discount: r2(disc).toFixed(2), line_items };
        const out = { id: offer.id, description: offer.description, status: offer.status, gross_total: offer.gross_total, currency: offer.currency, parasut_url: null, replayed: false };
        // 13 Kas sözleşmesi: /__mode?offerFail=codeless|pending|timeout|validation|presend (bir kez)
        const mode = state.offerFail; state.offerFail = "0";
        if (mode === "validation") return send(res, 422, { code: "PARASUT_VALIDATION", detail: "Vergi numarası geçersiz" });
        if (mode === "presend") return send(res, 503, { code: "PARASUT_PRESEND_UNAVAILABLE", detail: "Paraşüt'e bağlanılamadı, teklif gönderilmedi. Tekrar deneyin." });
        if (mode === "pending") { console.log("OFFER pending"); return send(res, 409, { code: "OPERATION_PENDING", detail: "İşlem sürüyor." }); }
        offers.unshift(offer);
        if (key) offerKeys.set(key, { body: bodyText, out: mode === "timeout" ? null : out });
        if (mode === "timeout") return send(res, 504, { code: "PARASUT_TIMEOUT", detail: "Paraşüt zamanında yanıt vermedi." });
        if (mode === "codeless") return send(res, 502, { detail: "Bad gateway" });
        send(res, 200, out);
      });
    let om;
    if ((om = path.match(/^\/parasut\/sales-offers\/([^/]+)$/)) && req.method === "GET") {
      const o = offers.find((x) => x.id === om[1]);
      return o ? send(res, 200, o) : send(res, 404, { detail: "Teklif bulunamadı" });
    }
    // Aşama 4 / P8: dağıtım durumu ve avans dağıtımı
    let am;
    const openFor = (cid) => localInvoices.filter((i) => i.customer_id === cid && i.currency === "TRY" && i.remaining_amount > 0.004).sort((a, b) => String(a.due_date).localeCompare(String(b.due_date)));
    // K9: cari virman (Idempotency-Key zorunlu)
    let tm;
    if ((tm = path.match(/^\/customers\/([^/]+)\/transfers(?:\/([^/]+))?$/))) {
      const party = parties.find((p) => p.id === decodeURIComponent(tm[1]));
      if (!party) return send(res, 404, { code: "CUSTOMER_NOT_FOUND", detail: "Cari bulunamadı" });
      if (req.method === "GET") return send(res, 200, { items: transfers.filter((t) => t.source_customer_id === party.id || t.target_customer_id === party.id).map((t) => ({ ...t, direction: t.source_customer_id === party.id ? "out" : "in" })), total: transfers.length });
      const key = req.headers["idempotency-key"];
      if (!key) return send(res, 422, { code: "IDEMPOTENCY_KEY_REQUIRED", detail: "İşlem anahtarı gerekli." });
      return readBody((b) => {
        console.log(`TRANSFER ${req.method} ${path} key=${key} body=${JSON.stringify(b)}`);
        if (trKeys.has(key)) return send(res, 200, { ...trKeys.get(key), replayed: true });
        if (req.method === "POST") {
          const tgt = parties.find((p) => p.id === b.target_customer_id);
          if (!tgt) return send(res, 404, { code: "CUSTOMER_NOT_FOUND", detail: "Hedef cari bulunamadı" });
          if (tgt.id === party.id) return send(res, 422, { code: "TRANSFER_SAME_CUSTOMER", detail: "Aynı cari" });
          if (!String(b.note || "").trim()) return send(res, 422, { code: "TRANSFER_NOTE_REQUIRED", detail: "Açıklama zorunlu" });
          const t = { id: "t" + Date.now(), source_customer_id: party.id, source_name: party.name, target_customer_id: tgt.id, target_name: tgt.name, currency: "TRY", amount: Number(b.amount).toFixed(2), date: b.date, note: b.note, voided: false, replayed: false };
          transfers.push(t); party.balance -= Number(b.amount); tgt.balance += Number(b.amount);
          trKeys.set(key, t);
          if (state.colFail === "1") { state.colFail = "0"; return send(res, 500, { code: "MONEY_INCOMPLETE", detail: "İşlem tamamlanamadı." }); }
          return send(res, 200, t);
        }
        const t = transfers.find((x) => x.id === tm[2]);
        if (!t) return send(res, 404, { code: "TRANSFER_NOT_FOUND", detail: "Virman bulunamadı" });
        if (t.voided) return send(res, 409, { code: "TRANSFER_VOIDED", detail: "Virman silinmiş" });
        const src = parties.find((p) => p.id === t.source_customer_id), tgt = parties.find((p) => p.id === t.target_customer_id);
        src.balance += Number(t.amount); tgt.balance -= Number(t.amount); t.voided = true;
        if (req.method === "DELETE") { const out = { ok: true, voided: true, transfer_id: t.id, operation_id: "op" + Date.now(), transfer: t, replayed: false }; trKeys.set(key, out); return send(res, 200, out); }
        const nt = { ...t, id: "t" + Date.now(), amount: Number(b.amount ?? t.amount).toFixed(2), date: b.date || t.date, note: b.note ?? t.note, voided: false, replaces: t.id };
        t.replaced_by = nt.id; transfers.push(nt); src.balance -= Number(nt.amount); tgt.balance += Number(nt.amount);
        const out = { ok: true, mode: "replaced", replaced: t.id, replaced_by: nt.id, operation_id: "op" + Date.now(), transfer: nt, replayed: false };
        trKeys.set(key, out); send(res, 200, out);
      });
    }
    // K8: "Eşleşmeyi kaldır"
    if (req.method === "DELETE" && (tm = path.match(/^\/local-invoices\/([^/]+)\/allocations\/([^/]+)$/))) {
      const inv = localInvoices.find((i) => i.id === tm[1]);
      if (!inv) return send(res, 404, { code: "INVOICE_NOT_FOUND", detail: "Fatura bulunamadı" });
      const p = inv.payments.find((x) => x.id === tm[2]);
      if (!p) return send(res, 404, { code: "COLLECTION_NOT_FOUND", detail: "Eşleşme bulunamadı" });
      if (p.source !== "customer_payment") return send(res, 409, { code: "COLLECTION_NOT_ALLOCATION", detail: "Doğrudan tahsilat" });
      console.log("UNMATCH", tm[1], tm[2], "key=" + req.headers["idempotency-key"]);
      inv.payments = inv.payments.filter((x) => x !== p); inv.voided_payments.push({ ...p, released: true });
      inv.paid_amount -= Number(p.amount); inv.remaining_amount += Number(p.amount);
      const c1 = parties.find((x) => x.id === inv.customer_id); if (c1) c1.advance = Number(c1.advance || 0) + Number(p.amount);
      return send(res, 200, { ok: true, operation_id: "op" + Date.now(), released: [{ payment_id: p.id, amount: p.amount }], released_amount: Number(p.amount), credit_remaining: c1 ? c1.advance : 0, currency: "TRY", invoice: { invoice_id: inv.id, status: inv.status, paid_amount: inv.paid_amount, remaining_amount: inv.remaining_amount }, warnings: [], warning_texts: [], replayed: false });
    }
    if ((am = path.match(/^\/customers\/([^/]+)\/allocation-state$/))) {
      const party = parties.find((p) => p.id === am[1]);
      if (!party) return send(res, 404, { detail: "Müşteri bulunamadı" });
      // K8/K10: credit, has_credit, can_match, match_blocked_reason (/__mode?ledgerBlock=pending|issue)
      const credit = Number(party.advance || 0);
      const opens = openFor(party.id).filter((i) => i.status !== "taslak");
      const blocked = state.ledgerBlock === "pending" ? "ledger_pending" : state.ledgerBlock === "issue" ? "ledger_issue" : null;
      return send(res, 200, { currency: "TRY", advance: credit.toFixed(2), credit, has_credit: credit > 0, can_match: !blocked && credit > 0 && opens.length > 0, match_blocked_reason: blocked,
        open_invoices: openFor(party.id).map((i) => ({ id: i.id, invoice_number: i.invoice_number, invoice_date: i.issue_date, due_date: i.due_date, total: Number(i.total).toFixed(2), remaining: Number(i.remaining_amount).toFixed(2), status: i.status })) });
    }
    const applyAlloc = (party, items) => {
      for (const it of items) { const i = localInvoices.find((q) => q.id === it.invoice_id); const a = Number(it.amount); i.paid_amount += a; i.remaining_amount -= a; i.payments.push({ id: "al" + Date.now() + i.id, amount: a, date: new Date().toISOString().slice(0, 10), method: "havale", source: "customer_payment" }); }
    };
    const checkAlloc = (party, items) => {
      const seen = new Set();
      for (const it of items) {
        const i = localInvoices.find((q) => q.id === it.invoice_id);
        if (!i || i.customer_id !== party.id || seen.has(it.invoice_id)) return [422, { code: "ALLOCATION_INVALID", detail: "Dağıtım geçersiz." }];
        seen.add(it.invoice_id);
        if (i.status === "taslak") return [409, { code: "INVOICE_NOT_ISSUED", detail: "Taslak faturaya dağıtım yapılamaz." }];
        if (Number(it.amount) > i.remaining_amount + 0.004) return [409, { code: "PAYMENT_EXCEEDS_REMAINING", detail: "Fatura kalanı aşıldı." }];
      }
      return null;
    };
    if (req.method === "POST" && (am = path.match(/^\/customers\/([^/]+)\/allocations$/))) {
      const party = parties.find((p) => p.id === am[1]);
      const key = req.headers["idempotency-key"];
      return readBody((b) => {
        console.log(`ALLOCATE key=${key} body=${JSON.stringify(b)}`);
        if (key && payKeys.has(key)) return send(res, 200, { ...payKeys.get(key), replayed: true });
        const items = Array.isArray(b.allocations) ? b.allocations : [];
        if (!items.length) return send(res, 422, { code: "ALLOCATION_REQUIRED", detail: "En az bir dağıtım gerekli." });
        const bad = checkAlloc(party, items); if (bad) return send(res, bad[0], bad[1]);
        const total = items.reduce((t, x) => t + Math.round(Number(x.amount) * 100), 0);
        if (total > Math.round(Number(party.advance || 0) * 100)) return send(res, 409, { code: "ADVANCE_INSUFFICIENT", detail: "Avans yetersiz." });
        applyAlloc(party, items); party.advance = (Math.round(Number(party.advance) * 100) - total) / 100;
        const out = { ok: true, allocations: items, skipped: [], advance_remaining: party.advance.toFixed(2), currency: "TRY", replayed: false };
        if (key) payKeys.set(key, out);
        if (state.colFail === "1") { state.colFail = "0"; return send(res, 500, { code: "MONEY_INCOMPLETE", detail: "İşlem tamamlanamadı." }); }
        send(res, 200, out);
      });
    }
    // T-0062: aldığı ürünler (sayılar dize; satır toplamı KDV dahil)
    if ((tm = path.match(/^\/customers\/([^/]+)\/purchased-items$/))) {
      const items = [
        { date: "2026-11-02", source_type: "invoice", source_id: "li1", document_no: "OBI2026101", line_index: 0, product_id: "p1", name: "Kahve Fincanı", unit: "Adet", quantity: "4", unit_price: "250.00", line_total: "1200.00", currency: "TRY" },
        { date: "2026-10-12", source_type: "pos_sale", source_id: "rcp1", document_no: "POS-101", line_index: 0, product_id: "p1", name: "Kahve Fincanı", unit: "Adet", quantity: "2", unit_price: "250.00", line_total: "600.00", currency: "TRY" },
        { date: "2026-10-12", source_type: "pos_sale", source_id: "rcp1", document_no: "POS-101", line_index: 1, product_id: null, name: "Hediye paketi", unit: "", quantity: "1", unit_price: "35.00", line_total: "35.00", currency: "TRY" },
      ];
      return send(res, 200, { customer: { id: tm[1] }, total: 3, page: 1, per_page: 50, truncated: false, items, summary: [{ product_id: "p1", name: "Kahve Fincanı", currency: "TRY", quantity: "6", total: "1800.00", line_count: 2, last_date: "2026-11-02" }, { product_id: null, name: "Hediye paketi", currency: "TRY", quantity: "1", total: "35.00", line_count: 1, last_date: "2026-10-12" }] });
    }
    const partyMatch = path.match(/^\/customers\/([^/]+)\/(ledger|payments)$/);
    if (partyMatch) {
      const party = parties.find((p) => p.id === partyMatch[1]);
      if (!party) return send(res, 404, { detail: "Müşteri bulunamadı" });
      if (partyMatch[2] === "ledger")
      {
        // P3: sayfalı ekstre (en yeni önce). 130 satır → 100 + 30.
        const all = [
          ...party.payments.map((pay, i) => ({ id: "pay" + i, date: today, description: "Tahsilat", credit: pay, balance: party.balance, currency: "TRY" })),
          ...(party.id === "c1" ? colLedgerRows(party) : []),
          // K9: virman satırları (kind "adjustment"; etkinse actions edit/void)
          ...transfers.filter((t) => t.source_customer_id === party.id || t.target_customer_id === party.id).map((t) => {
            const out = t.source_customer_id === party.id;
            return { id: "tr-" + t.id, date: t.date, kind: "adjustment", description: out ? `Virman: ${t.target_name} carisine` : `Virman: ${t.source_name} carisinden`, reference: t.note,
              credit: out ? Number(t.amount) : undefined, debit: out ? undefined : Number(t.amount), currency: "TRY", reversed: t.voided, transfer: { ...t, direction: out ? "out" : "in" }, actions: t.voided ? { edit: false, void: false } : { edit: true, void: true } };
          }),
          { id: "l1", date: "2026-11-02", description: "Satış faturası OBI2026101", debit: 6200, balance: 6200, currency: "TRY", reversed: false, source_type: "invoice", source_id: "li1" },
          { id: "l2", date: "2026-10-30", description: "Satış faturası OBI2026099", debit: 900, balance: 0, currency: "TRY", reversed: true },
          ...Array.from({ length: 127 }, (_, i) => ({ id: "old" + i, date: "2026-0" + (1 + (i % 9)) + "-15", description: "Satış faturası ESK" + (1000 + i), debit: 100, balance: 0, currency: "TRY" })),
        ];
        const pg = Math.max(1, Number(url.searchParams.get("page") || 1)); const pp = Math.min(1000, Number(url.searchParams.get("per_page") || 100));
        console.log("LEDGER page=" + pg + " per_page=" + pp);
        const balances = [{ currency: "TRY", balance: party.balance }, ...(party.id === "c1" ? [{ currency: "USD", balance: 350 }] : [])];
        return send(res, 200, { balance: party.balance, balance_currency: "TRY", balances, total: all.length, page: pg, per_page: pp, items: all.slice((pg - 1) * pp, pg * pp) });
      }
      return readBody((b) => {
        const pk = req.headers["idempotency-key"];
        console.log("PARTY-PAY key=" + (pk || "-") + " account=" + (b.account_id || "-") + " allocations=" + JSON.stringify(b.allocations));
        if (pk && payKeys.has(pk)) return send(res, 200, { ...payKeys.get(pk), replayed: true });
        console.log("PARTY-PAY body=" + JSON.stringify(b));
        if (state.curMismatch === "1") return send(res, 422, { code: "CURRENCY_MISMATCH", detail: "Hesap para birimi uyuşmuyor." });
        const amt = Number(b.amount);
        let items;
        if (Array.isArray(b.allocations)) {
          items = b.allocations;
          const sum = items.reduce((t, x) => t + Math.round(Number(x.amount) * 100), 0);
          if (sum > Math.round(amt * 100)) return send(res, 422, { code: "ALLOCATION_EXCEEDS_AMOUNT", detail: "Dağıtım tutarı aşıyor." });
          const bad = checkAlloc(party, items); if (bad) return send(res, bad[0], bad[1]);
        } else {
          let left = Math.round(amt * 100); items = [];
          for (const i of openFor(party.id).filter((x) => x.status !== "taslak")) { if (left <= 0) break; const take = Math.min(left, Math.round(i.remaining_amount * 100)); items.push({ invoice_id: i.id, amount: (take / 100).toFixed(2) }); left -= take; }
        }
        const allocatedC = items.reduce((t, x) => t + Math.round(Number(x.amount) * 100), 0);
        applyAlloc(party, items);
        party.balance -= amt; party.payments.unshift(amt); party.advance = Number(party.advance || 0) + (Math.round(amt * 100) - allocatedC) / 100;
        const out = { id: "pm" + Date.now(), amount: amt.toFixed(2), currency: party.currency || "TRY", allocated_amount: (allocatedC / 100).toFixed(2), advance_amount: ((Math.round(amt * 100) - allocatedC) / 100).toFixed(2), allocations: items, skipped: [], replayed: false };
        if (pk) payKeys.set(pk, out);
        if (state.payFail === "1") { state.payFail = "0"; return send(res, 500, { code: "INTERNAL", detail: "Sunucu hatası" }); }
        send(res, 200, out);
      });
    }
    // Aşama 4 / P11: tahsilat sil / düzenle (cari ve fatura)
    let cx;
    if ((cx = path.match(/^\/(customers|local-invoices)\/([^/]+)\/payments\/([^/]+)$/)) && (req.method === "DELETE" || req.method === "PATCH")) {
      const [, kind, ownerId, pid] = cx;
      const key = req.headers["idempotency-key"];
      if (!key) return send(res, 400, { code: "IDEMPOTENCY_KEY_REQUIRED", detail: "İşlem anahtarı gerekli." });
      if (colKeys.get(key)) return send(res, 200, { ...colKeys.get(key), replayed: true });
      const li1 = localInvoices.find((i) => i.id === "li1");
      const c1 = parties.find((p) => p.id === "c1");
      return readBody((b) => {
        console.log(`COLLECTION ${req.method} ${path} key=${key} body=${JSON.stringify(b)}`);
        let target, inv, parasut = false;
        if (kind === "customers") {
          const party = parties.find((p) => p.id === decodeURIComponent(ownerId));
          target = (party?.collections || []).find((c) => c.id === pid);
          if (!target) {
            inv = li1; target = inv.payments.find((p) => p.id === pid && p.source !== "customer_payment");
            if (!target) return send(res, 404, { code: "COLLECTION_NOT_FOUND", detail: "Tahsilat bulunamadı." });
            parasut = Boolean(target.parasut_synced);
          }
        } else {
          inv = localInvoices.find((i) => i.id === decodeURIComponent(ownerId));
          target = inv && inv.payments.find((p) => p.id === pid);
          if (!target) return send(res, 404, { code: "COLLECTION_NOT_FOUND", detail: "Tahsilat bulunamadı." });
          if (target.source === "customer_payment") return send(res, 409, { code: "COLLECTION_IS_CUSTOMER_PAYMENT", detail: "Bu satır cari tahsilatından dağıtılmış; cariden silin." });
          parasut = Boolean(target.parasut_synced);
        }
        if (target.voided) return send(res, 409, { code: "COLLECTION_VOIDED", detail: "Tahsilat zaten silinmiş." });
        if (state.colFail === "1") { state.colFail = "0"; colKeys.set(key, null); return send(res, 500, { code: "MONEY_INCOMPLETE", detail: "İşlem tamamlanamadı." }); }
        const warn = parasut ? { warnings: ["PARASUT_NOT_UPDATED"], warning_texts: ["Bu tahsilat Paraşüt'e de işlenmişti; Paraşüt'teki kayıt değiştirilmedi."] } : { warnings: [], warning_texts: [] };
        const amt = Number(target.amount);
        let out;
        if (req.method === "DELETE") {
          target.voided = true;
          c1.balance += amt;
          if (inv) { inv.payments = inv.payments.filter((p) => p !== target); inv.voided_payments.push(target); }
          const back = inv ? [{ invoice_id: inv.id, amount: amt }] : (target.invoices || []);
          for (const x of back) { const i = localInvoices.find((q) => q.id === x.invoice_id); if (i) { i.paid_amount -= Number(x.amount); i.remaining_amount += Number(x.amount); if (!inv) i.payments = i.payments.filter((p) => p.id !== target.id); } }
          out = { ok: true, voided: true, payment_id: pid, operation_id: "op" + Date.now(), invoices: back.map((x) => ({ invoice_id: x.invoice_id, invoice_number: "OBI2026101" })), ...warn, replayed: false };
        } else {
          const newAmt = Number(b.amount ?? amt);
          const newDate = b.payment_date || b.date || target.date;
          const newAcc = b.account_id || target.account_id;
          const moneyChanged = Math.round(newAmt * 100) !== Math.round(amt * 100) || newDate !== target.date || newAcc !== target.account_id;
          if (inv && newAmt - amt > inv.remaining_amount + 0.004) return send(res, 409, { code: "PAYMENT_EXCEEDS_REMAINING", detail: "Tutar kalan borçtan büyük." });
          const diff = newAmt - amt;
          c1.balance -= diff;
          const invs = inv ? [inv] : (target.invoices || []).map((x) => localInvoices.find((q) => q.id === x.invoice_id)).filter(Boolean);
          for (const i of invs) { i.paid_amount += diff; i.remaining_amount -= diff; const row = i.payments.find((p) => p.id === target.id); if (row && row !== target) row.amount = newAmt; }
          Object.assign(target, { amount: typeof target.amount === "string" ? newAmt.toFixed(2) : newAmt, date: newDate, account_id: newAcc });
          if (kind === "customers" && !inv) Object.assign(target, { method: b.payment_method || target.method, note: b.note ?? target.note });
          else Object.assign(target, { method: b.method || b.payment_method || target.method, notes: b.notes ?? b.note ?? target.notes });
          out = { mode: moneyChanged ? "replaced" : "in_place", payment: target, replaced_by: moneyChanged ? "r" + Date.now() : null, ...warn, replayed: false,
            ...(inv ? { paid_amount: inv.paid_amount, remaining_amount: inv.remaining_amount, status: inv.status } : {}) };
        }
        colKeys.set(key, out);
        send(res, 200, out);
      });
    }
    // P6.3 pano sayaçları: ?counters=403 | 500 | nosales (unsent null)
    if (path === "/finance/dashboard-counters") {
      if (state.counters === "403") return send(res, 403, { detail: "Yetkiniz yok" });
      if (state.counters === "500") return send(res, 500, { detail: "Sunucu hatası" });
      return send(res, 200, { as_of: new Date().toISOString().slice(0, 10), recurring: { active: 4, due_today: 1, due_week: 3, failing: 0 },
        unsent: state.counters === "nosales" ? null : { count: 2, window_days: 90, capped: false } });
    }
    if (path === "/finance/income-expense-summary") {
      if (state.ieFail === "1") return send(res, 500, { detail: "Sunucu hatası" });
      const basis = url.searchParams.get("basis") || "accrual";
      const from = url.searchParams.get("date_from"), to = url.searchParams.get("date_to");
      console.log("IE-SUMMARY", from, to, basis);
      if (from && to && from > to) return send(res, 422, { code: "SUMMARY_PARAMS_INVALID", detail: "Başlangıç tarihi bitişten sonra olamaz." });
      if (state.ieEmpty === "1") return send(res, 200, { period: { from, to }, basis, currencies: [], scope: { excluded: [] } });
      const cash = basis === "cash";
      const src = (net, vat, count, origin = "obihub") => ({ net, vat: cash ? null : vat, gross: cash ? net : (Number(net) + Number(vat)).toFixed(2), count, origin });
      const tr = cash
        ? { currency: "TRY", income: { net: "21480.00", vat: null, gross: "21480.00", sources: { invoice_collections: src("12400.00", null, 3), customer_collections: src("4580.00", null, 2), pos: src("3800.00", null, 14), manual: src("700.00", null, 1) } },
            expense: { net: "9310.40", vat: null, gross: "9310.40", vat_unknown: "0.00", sources: { payable_payments: src("7810.40", null, 4), manual: src("1500.00", null, 2) } }, result: "12169.60", categories: [] }
        : { currency: "TRY", income: { net: "28250.00", vat: "5430.00", gross: "33680.00", sources: { sales_invoices: src("18500.00", "3700.00", 6), parasut_imported_invoices: src("6450.00", "1290.00", 4, "parasut"), pos: src("3166.67", "633.33", 14), manual: src("133.33", "0.00", 1) } },
            expense: { net: "13898.06", vat: "2180.00", gross: "16078.06", vat_unknown: "600.00", sources: { expense_records: src("12398.06", "2180.00", 9), manual: src("1500.00", "0.00", 2) } }, result: "14351.94",
            categories: [
              { kind: "income", category_id: "sales_invoices", name: "Satış faturaları", source: "sales_invoices", net: "18500.00" },
              { kind: "expense", category_id: "kira", name: "Kira", source: "expense_records", net: "6000.00" },
              { kind: "expense", category_id: "kargo", name: "Kargo giderleri", source: "expense_records", net: "3898.06" },
              { kind: "expense", category_id: "malzeme", name: "Ambalaj malzemesi", source: "expense_records", net: "2500.00" },
              { kind: "expense", category_id: "manual:other", name: "Diğer (kasa)", source: "manual", net: "1500.00" },
            ] };
      if (!cash) tr.tags = [
        { tag_id: "t1", name: "Kış kampanyası", income: "12500.00", expense: "4200.00", result: "8300.00" },
        { tag_id: "t2", name: "Toptan", income: "6000.00", expense: "7150.50", result: "-1150.50" },
        { tag_id: null, name: "Etiketsiz", income: "9750.00", expense: "2547.56", result: "7202.44" },
      ];
      const usd = { currency: "USD", income: { net: "1000.00", vat: cash ? null : "200.00", gross: cash ? "1000.00" : "1200.00", sources: { sales_invoices: src("1000.00", "200.00", 1) } }, expense: { net: "0.00", vat: cash ? null : "0.00", gross: "0.00", vat_unknown: "0.00", sources: {} }, result: "1000.00", categories: [] };
      if (!cash) usd.tags = [];
      return send(res, 200, { period: { from, to }, basis, currencies: [tr, usd],
        scope: { notes: cash ? {} : { tags: "Etiketli belge her etiketinde sayılır; etiket toplamı rapor toplamını aşabilir. Etiketsiz belgeler ayrı satırdadır (yalnız tahakkuk)." }, source: "obihub_ledger", as_of: new Date().toISOString().slice(0, 10), parasut_last_import: cash ? null : "2026-11-01T10:00:00+00:00", unsplit_pos_mixed: 1, refund_split_unknown: cash ? 0 : 2,
          excluded: cash ? ["internal_transfers", "pos_not_posted_to_cash"] : ["uninvoiced_orders", "purchase_invoices_in_parasut", "draft_quote_cancelled_invoices", "internal_transfers"] } });
    }
    if (path === "/local-invoices/summary") return send(res, 200, { total_remaining: localInvoices.filter((i) => i.currency === "TRY" && i.status !== "taslak").reduce((n, i) => n + i.remaining_amount, 0), overdue_amount: 6200, overdue_count: 1, scalar_currency: "TRY", by_currency: { USD: { total_remaining: localInvoices.filter((i) => i.currency === "USD").reduce((n, i) => n + i.remaining_amount, 0), overdue_amount: 0 } } });
    // Yeni satış faturası: her zaman taslak açılır, tutarlar kalemlerden hesaplanır (backend/routers/local_invoices.py create_invoice)
    // G2: belge meta ve önizleme (sahte hesap; gerçek kural backend/documents/totals.py). P1 gövdesi create_key ile idempotent.
    if (path === "/documents/meta")
      return send(res, 200, { vat_rates: [0, 1, 10, 20], units: [{ key: "ADET", label: "Adet" }, { key: "KGM", label: "Kilogram" }, { key: "LTR", label: "Litre" }, { key: "SAAT", label: "Saat" }], withholding: [20, 30, 40, 50, 70, 90, 100].map((rate) => ({ code: null, label: `${rate / 10}/10`, rate })),
        tax_codes: [{ code: "0071", label: "ÖTV", types: ["rate", "amount"] }, { code: "4080", label: "ÖİV", types: ["rate"] }, { code: "0059", label: "Konaklama vergisi", types: ["rate"] }],
        doc_taxes: { stopaj_rates: [20, 17, 15, 10, 5, 3], accommodation_rates: [0, 1] }, stock: { owner: "obihub", default_mode: "with_document", warehouses: [{ id: "w1", name: "Ana depo" }] } });
    if (path === "/documents/preview" && req.method === "POST")
      return readBody((b) => {
        const f2 = (n) => (Math.round((n + Number.EPSILON) * 100) / 100).toFixed(2);
        const L = (b.lines || []).map((l) => {
          const gross = Number(l.quantity) * Number(l.unit_price);
          const d = l.discount ? (l.discount.type === "percentage" ? (gross * Number(l.discount.value)) / 100 : Number(l.discount.value)) : 0;
          return { l, gross, d, net: gross - d };
        });
        const net0 = L.reduce((n, x) => n + x.net, 0);
        const dd = b.doc_discount ? (b.doc_discount.type === "percentage" ? (net0 * Number(b.doc_discount.value)) / 100 : Number(b.doc_discount.value)) : 0;
        let vat = 0, ot = 0, wh = 0;
        const lines = L.map((x) => {
          const share = net0 ? (dd * x.net) / net0 : 0;
          const net = x.net - share;
          const taxes = (x.l.other_taxes || []).reduce((n, t) => n + (t.type === "rate" ? (net * Number(t.value)) / 100 : Number(t.value)), 0);
          const otv = (x.l.other_taxes || []).filter((t) => t.code === "0071").reduce((n, t) => n + (t.type === "rate" ? (net * Number(t.value)) / 100 : Number(t.value)), 0);
          const v = ((net + otv) * Number(x.l.vat_rate)) / 100;
          const w = b.withholding_all && !x.l.withholding && v > 0 ? b.withholding_all : x.l.withholding;
          const lw = w ? (v * Number(w.rate)) / 100 : 0;
          vat += v; ot += taxes; wh += lw;
          return { line_key: x.l.line_key, line_net: f2(net), line_vat: f2(v), line_total: f2(net + taxes + v), line_discount: f2(x.d), doc_discount_share: f2(share), line_withholding: f2(lw), line_other_taxes: f2(taxes) };
        });
        const gross = L.reduce((n, x) => n + x.gross, 0), ld = L.reduce((n, x) => n + x.d, 0), sub = net0 - dd;
        const totals = { gross: f2(gross), line_discount: f2(ld), doc_discount: f2(dd), discount: f2(ld + dd), subtotal: f2(sub), other_taxes: f2(ot), vat: f2(vat), withholding: f2(wh) };
        let total = sub + ot + vat;
        if (b.accommodation_tax_rate != null) { const a = (sub * Number(b.accommodation_tax_rate)) / 100; totals.accommodation_tax = f2(a); total += a; }
        let st = 0;
        if (b.stopaj_rate) { st = (sub * Number(b.stopaj_rate)) / 100; totals.stopaj = f2(st); }
        totals.total = f2(total); totals.payable = f2(total - wh - st);
        send(res, 200, { lines, totals, profit: null, stock_warnings: [], warnings: [] });
      });
    if (path === "/local-invoices" && req.method === "POST")
      return readBody((b) => {
        if (!Array.isArray(b.items) || b.items.length === 0) return send(res, 400, { detail: "Faturada en az bir satır olmalı" });
        console.log("WRITE /local-invoices", JSON.stringify(b).slice(0, 600));
        if (b.create_key) {
          const prev = localInvoices.find((i) => i.create_key === b.create_key);
          if (prev) return send(res, 200, prev);
          const issued = b.action === "issue";
          const inv = { id: "li" + Date.now(), doc_schema: 1, create_key: b.create_key, invoice_number: issued ? "OBI2026" + String(130 + localInvoices.length) : "", invoice_type: "satis",
            status: issued ? "gonderildi" : "taslak", display_status: issued ? "gonderildi" : "taslak", money_state: issued ? "pending" : "not_issued", note_options: b.note_options || null,
            customer_id: b.customer_id, customer_name: b.customer_name, document_name: b.document_name || null, issue_date: b.issue_date, due_date: b.due_date, currency: "TRY", subtotal: 0, discount_amount: 0, vat_amount: 0, total: 0, paid_amount: 0, remaining_amount: 0,
            stopaj_rate: b.stopaj_rate || null, accommodation_tax_rate: b.accommodation_tax_rate ?? null, stock_mode: b.stock_mode, items: b.items, payments: [], voided_payments: [] };
          localInvoices.unshift(inv);
          return send(res, 200, inv);
        }
        const r2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
        const items = b.items.map((it) => ({ ...it, line_total: r2(Number(it.quantity) * Number(it.unit_price) * (1 - Number(it.discount_percent || 0) / 100)) }));
        const subtotal = r2(items.reduce((n, it) => n + it.line_total, 0));
        const vat = r2(items.reduce((n, it) => n + (it.line_total * Number(it.vat_rate || 0)) / 100, 0));
        const inv = { id: "li" + Date.now(), invoice_number: `FTR-${new Date().getFullYear()}-${String(localInvoices.length + 1).padStart(4, "0")}`, invoice_type: "satis", status: "taslak", display_status: "taslak", is_overdue: false, customer_id: b.customer_id || null, customer_name: b.customer_name, issue_date: b.issue_date, due_date: b.due_date, currency: b.currency || "TRY", notes: b.notes || "", items, subtotal, discount_amount: 0, vat_amount: vat, total: r2(subtotal + vat), paid_amount: 0, remaining_amount: r2(subtotal + vat), payments: [] };
        localInvoices.unshift(inv);
        send(res, 200, inv);
      });
    if (path === "/local-invoices") {
      const st = url.searchParams.get("status");
      const vw = url.searchParams.get("view");
      if (vw && !VIEW_FILTER[vw]) return send(res, 422, { code: "FILTER_INVALID", detail: "Görünüm geçersiz." });
      const it = url.searchParams.get("invoice_type") || "satis";
      const qo = url.searchParams.get("quote_outcome");
      const rows = localInvoices.filter((i) => (i.invoice_type || "satis") === it && (!st || i.status === st) && (vw ? VIEW_FILTER[vw](i) : !i.archived) && (!qo || QUOTE_FILTER[qo](i)) && classMatch(i, url.searchParams));
      if (url.searchParams.get("unsent") === "1") {
        const un = rows.filter((i) => i.status !== "taslak" && i.status !== "iptal").slice(0, 2);
        console.log("LOCAL-INVOICES unsent=1", un.length);
        return send(res, 200, { items: un, total: un.length, page: 1, per_page: 30, total_pages: 1 });
      }
      return send(res, 200, { items: rows, total: rows.length, page: 1, per_page: 30, total_pages: 1 });
    }
    // C4 eki: Paraşüt tahsilat senkronu
    if (path === "/local-invoices/import/parasut/capabilities") return send(res, 200, { import_sales: true, import_purchases: false, payment_sync: state.psCaps !== "0" });
    if (path === "/parasut/accounts") return send(res, 200, [{ id: 11, name: "Paraşüt Kasa" }, { id: 12, name: "Paraşüt Akbank" }]);
    let pz;
    if (req.method === "POST" && (pz = path.match(/^\/local-invoices\/([^/]+)\/payments\/([^/]+)\/(parasut-sync|parasut-resolve)$/))) {
      const inv = localInvoices.find((i) => i.id === pz[1]);
      const p = inv && inv.payments.find((x) => x.id === pz[2]);
      if (!p) return send(res, 404, { detail: "Tahsilat bulunamadı" });
      return readBody((b) => {
        console.log(`PARASUT ${pz[3]} ${pz[2]} body=${JSON.stringify(b)}`);
        if (pz[3] === "parasut-resolve") { delete p.parasut_synced; p.parasut_sync_state = b.outcome === "synced" ? "synced" : "failed"; p.parasut_sync_error = b.outcome === "synced" ? undefined : "Paraşüt'te yok olarak işaretlendi"; return send(res, 200, { ok: true }); }
        if (p.parasut_sync_state === "not_sent" && !b.parasut_account_id) return send(res, 200, { ok: false, error: "Paraşüt hesabı seçin." });
        p.parasut_sync_state = "synced"; p.parasut_sync_error = undefined;
        send(res, 200, { ok: true });
      });
    }
    // D-12 yaşam döngüsü: iptal (gerekçe, e-belge adımı), iade, kopya, arşiv, geçmiş, PDF.
    let lcm;
    // 25 Kas EDM: başarısız gönderimin yeniden gönderimi (aynı resmî numara, yeni ETTN; sonuç sorgulanana kadar edoc_resend_ettn).
    let rsm;
    // woo-push-bag: "Yeniden dene" (wooBag=1); wooBag=eski → uç yok (genel 404).
    if (path === "/stock/channel-link-retry" && req.method === "POST" && state.wooBag === "1")
      return readBody((b) => { console.log("WRITE channel-link-retry", JSON.stringify(b)); state.wooBagCleared = true; send(res, 200, { ok: true, state: "ok", stock_sent: true, price_sent: false }); });
    // BizimHesap Yayın A (/__mode?bh=1): li4 aktarımı sonucu belirsiz; bizimhesap-resolve oluştu/oluşmadı.
    if (state.bh && state.bh !== "0" && !state.bhSeeded) {
      state.bhSeeded = true;
      const li4 = localInvoices.find((x) => x.id === "li4");
      Object.assign(li4, { bizimhesap_state: "uncertain", bizimhesap_error: "TIMEOUT", officialize_lock: { provider: "bizimhesap", phase: "creating", at: "2026-11-28T08:00:00Z" } });
    }
    let bhm;
    if (req.method === "POST" && (bhm = path.match(/^\/local-invoices\/([^/]+)\/bizimhesap-resolve$/)))
      return readBody((b) => {
        const inv = localInvoices.find((x) => x.id === bhm[1]);
        if (!inv) return send(res, 404, { detail: "Fatura bulunamadı" });
        if (inv.bizimhesap_state !== "uncertain") return send(res, 409, { code: "BIZIMHESAP_NOT_UNCERTAIN", detail: "Bu faturanın BizimHesap aktarımı belirsiz durumda değil; işaretlenecek bir şey yok." });
        if (b.guid && !/^[A-Za-z0-9_-]{1,128}$/.test(b.guid)) return send(res, 400, { code: "BIZIMHESAP_GUID_INVALID", detail: "BizimHesap fatura kimliği geçersiz: yalnız harf, rakam, - ve _ (en çok 128 karakter)." });
        console.log("WRITE bizimhesap-resolve", inv.id, JSON.stringify(b));
        delete inv.officialize_lock; delete inv.bizimhesap_error;
        if (b.outcome === "created") Object.assign(inv, { bizimhesap_state: "transferred", bizimhesap_invoice_guid: b.guid || null, bizimhesap_transferred_at: new Date().toISOString(), bizimhesap_verified_manually: true, bizimhesap_invoice_url: "https://bizimhesap.com/web/fatura" });
        else delete inv.bizimhesap_state;
        send(res, 200, { ok: true, state: b.outcome === "created" ? "transferred" : "not_transferred", bizimhesap_invoice_guid: b.guid || null, message: b.outcome === "created" ? "BizimHesap'a aktarıldı olarak işaretlendi." : "BizimHesap'ta oluşmadı olarak işaretlendi; faturayı yeniden gönderebilirsiniz." });
      });
    if (req.method === "POST" && (rsm = path.match(/^\/local-invoices\/([^/]+)\/edoc-resend$/))) {
      const inv = localInvoices.find((x) => x.id === rsm[1]);
      if (!inv || inv.edoc_provider !== "edm_efatura") return send(res, 404, { detail: "Fatura bulunamadı" });
      if (inv.edoc_resend_ettn) return send(res, 409, { code: "EDOC_RESEND_IN_PROGRESS", detail: "Bu faturanın yeniden gönderimi sürüyor; durumu yenileyerek sonucu alın." });
      inv.edoc_resend_ettn = "c3d4e5f6-0000-4000-8000-000000000099"; inv.edoc_remote_state = "pending"; inv.edoc_remote_code = "SEND - PROCESSING";
      console.log("WRITE edoc-resend", inv.id);
      return send(res, 200, { ok: true, edoc_state: "done", resent: true });
    }
    // 24 Kas: e-belgeyi yeniden dene. Gövdesiz ilk istek 422 RECIPIENT_INCOMPLETE; il+ilçe+geçerli numara gelince e-belge düzenlenir.
    let erm;
    if (req.method === "POST" && (erm = path.match(/^\/local-invoices\/([^/]+)\/edoc-retry$/))) {
      let raw = ""; req.on("data", (c) => (raw += c));
      req.on("end", () => {
        const inv = localInvoices.find((x) => x.id === erm[1]);
        if (!inv) return send(res, 404, { detail: "Fatura bulunamadı" });
        if (inv.edoc_state !== "failed") return send(res, 409, { detail: "Bu faturada başarısız bir e-belge isteği yok; yeniden denenecek bir şey yok." });
        let b = {}; try { b = JSON.parse(raw || "{}"); } catch {}
        console.log("WRITE edoc-retry", erm[1], JSON.stringify(b));
        const tax = String(b.tax_number || "");
        const missing = [!String(b.city || "").trim() && "city", !String(b.district || "").trim() && "district", !(/^\d{10}$/.test(tax) || /^\d{11}$/.test(tax)) && "tax_number"].filter(Boolean);
        if (missing.length) return send(res, 422, { code: "RECIPIENT_INCOMPLETE", detail: "Alıcı bilgisi eksik: il, ilçe, VKN/TCKN.", missing, suggested: { city: "İzmir", district: "", tax_number: "" }, individual_allowed: true });
        Object.assign(inv, { edoc_state: "done", status: "resmilesti", display_status: "resmilesti", edoc_error: null, edoc_type: "e_archive" });
        send(res, 200, { ok: true, edoc_state: "done", status: "resmilesti", message: "Fatura resmileştirildi", resent: true });
      });
      return;
    }
    if ((lcm = path.match(/^\/local-invoices\/([^/]+)\/(cancel|cancel\/edoc|returns|copy|archive|unarchive|events|pdf|share|share-preview)$/))) {
      const inv = localInvoices.find((i) => i.id === lcm[1]);
      if (!inv) return send(res, 404, { code: "NOT_FOUND", detail: "Fatura bulunamadı." });
      const ev = (type, summary, data = {}) => (inv.events = [{ id: "ev" + Date.now() + Math.random(), type, at: new Date().toISOString(), actor: { name: "Demo Kullanıcı" }, summary, data }, ...(inv.events || [])]);
      const op = lcm[2];
      if (op === "events") return send(res, 200, { items: inv.events || [{ id: "ev0", type: "created", at: "2026-11-14T09:00:00+03:00", actor: { name: "Demo Kullanıcı" }, summary: "Fatura oluşturuldu" }], next_before: null });
      if (op === "share-preview") return send(res, 200, { kind: inv.invoice_type === "teklif" ? "quote" : "invoice", to: ["elif@example.test"], subject: `Deneme A.Ş. · Fatura ${inv.invoice_number}`, message: "", attachment: { type: "link", official: inv.status === "resmilesti" }, can_send: true });
      if (op === "pdf") { res.writeHead(200, { "Content-Type": "application/pdf", "Access-Control-Allow-Origin": "*" }); return res.end(Buffer.from("%PDF-1.4\n%mock\n")); }
      if (op === "returns" && req.method === "GET") return send(res, 200, { items: [], returned_totals: inv.returned_totals || {} });
      return readBody((b) => {
        console.log("WRITE", path, JSON.stringify(b));
        if (op === "cancel") {
          if (String(b.reason || "").trim().length < 3) return send(res, 422, { code: "CANCEL_REASON_REQUIRED", detail: "İptal gerekçesi zorunlu." });
          if (inv.paid_amount > 0) return send(res, 409, { code: "HAS_PAYMENTS", detail: "Tahsilatı olan fatura iptal edilemez." });
          if (inv.edoc_state === "done" && !inv.edoc_cancelled) return send(res, 409, { code: "EDOC_CANCEL_REQUIRED", detail: "e-Belge iptali gerekli." });
          Object.assign(inv, { status: "iptal", display_status: "iptal", lifecycle: "cancelled", cancel_reason: b.reason, money_state: "not_issued" }); ev("cancelled", "Fatura iptal edildi", { reason: b.reason });
          return send(res, 200, { ok: true, id: inv.id, status: "iptal", lifecycle: "cancelled", replayed: false });
        }
        if (op === "cancel/edoc") {
          if (inv.edoc_type === "e_invoice") return send(res, 409, { code: "EDOC_CANCEL_NOT_SUPPORTED", detail: "e-Fatura iptal edilemez." });
          Object.assign(inv, { edoc_cancelled: true, edoc_cancelled_at: new Date().toISOString(), edoc_state: "cancelled", status: "gonderildi", display_status: "gonderildi", actions: { ...(inv.actions || {}), cancel_edoc: false, official_pdf: false } });
          ev("edoc_cancelled", "e-Belge iptal edildi"); return send(res, 200, { ok: true, edoc_state: "cancelled", next: "cancel" });
        }
        if (op === "share") {
          if (b.confirm !== true) return send(res, 409, { code: "CONFIRM_REQUIRED", detail: "Onay gerekli." });
          ev("shared", "Paylaşıldı"); return send(res, 200, { ok: true, sent_to: (b.to || []).map((a) => a.replace(/^(.).*@/, "$1***@")), replayed: false });
        }
        if (op === "returns") {
          inv.returned_totals = inv.returned_totals || {};
          for (const l of b.lines || []) inv.returned_totals[l.source_line_key] = String(Number(inv.returned_totals[l.source_line_key] || 0) + Number(l.quantity));
          const r = { id: "ret" + Date.now(), invoice_type: "iade", return_of: inv.id, kind: b.kind, status: "taslak", display_status: "taslak", customer_name: inv.customer_name, invoice_number: "", issue_date: b.date, currency: "TRY", total: 0, items: [], payments: [], voided_payments: [] };
          localInvoices.unshift(r); ev("returned", "İade oluşturuldu");
          return send(res, 201, { ...r, replayed: false, warnings: [] });
        }
        if (op === "copy") {
          const c = { ...inv, id: "li" + Date.now(), status: "taslak", display_status: "taslak", money_state: "not_issued", invoice_number: "", paid_amount: 0, payments: [], copied_from: inv.id, issue_date: "2026-11-15", events: [], archived: false };
          localInvoices.unshift(c); ev("copied", "Kopyalandı");
          return send(res, 201, c);
        }
        inv.archived = op === "archive"; ev(op === "archive" ? "archived" : "unarchived", op === "archive" ? "Arşivlendi" : "Arşivden çıkarıldı");
        return send(res, 200, { ok: true, archived: inv.archived });
      });
    }
    if (path === "/finance/fx-rates") return send(res, 200, { date: "2026-11-16", rate_date: "2026-11-14", available: true, source: "tcmb", rates: { USD: { buying: "34.3796", selling: "34.4416" }, EUR: { buying: "36.5", selling: "36.6" } } });
    // Dalga 3: çekler (portföy; kasaya girmez).
    state.cheques = state.cheques || [{ id: "chq1", direction: "received", status: "portfoy", status_label: "Portföyde", amount: "2500.00", currency: "TRY", cheque_no: "A-1001", bank_name: "Garanti", due_date: "2026-11-20", days_to_due: 4, due_state: "soon", customer_name: "Elif Kaya", invoices: [{ invoice_id: "li1", invoice_number: "OBI2026101", amount: "2500.00" }], detached: false, actions: { collect: true, endorse: true, return: true, pay: false, delete: true, receipt: true } }];
    let chm;
    if (path === "/cheques" && req.method === "GET") {
      const dir = url.searchParams.get("direction") || "received"; const st = url.searchParams.get("status") || "";
      const all = state.cheques.filter((c) => c.direction === dir && c.status !== "silindi");
      const tot = {}; all.forEach((c) => { (tot[c.status] = tot[c.status] || [{ currency: c.currency, amount: "0.00", count: 0 }]); tot[c.status][0].amount = (Number(tot[c.status][0].amount) + Number(c.amount)).toFixed(2); tot[c.status][0].count++; });
      const items = all.filter((c) => !st || (st === "due_soon" ? c.due_state === "soon" : c.status === st));
      return send(res, 200, { items, totals: tot, due_soon: [{ currency: "TRY", amount: "2500.00", count: 1 }], overdue: [] });
    }
    if (path === "/cheques/suppliers") return send(res, 200, { items: [{ party_id: "s1", name: "Kargo Lojistik A.Ş.", open_payables: [] }] });
    if (path === "/cheques/receive" && req.method === "POST") return readBody((b) => {
      if (!req.headers["idempotency-key"]) return send(res, 422, { code: "IDEMPOTENCY_KEY_REQUIRED", detail: "Anahtar gerekli." });
      if (!b.due_date) return send(res, 422, { code: "CHEQUE_DUE_REQUIRED", detail: "Çekin vade tarihini girin." });
      const c = { id: "chq" + Date.now(), direction: "received", status: "portfoy", status_label: "Portföyde", amount: b.amount, currency: "TRY", cheque_no: b.cheque_no || "", bank_name: b.bank_name || "", due_date: b.due_date, days_to_due: 10, due_state: "later", customer_name: b.drawer || "Müşteri", invoices: b.invoice_id ? [{ invoice_id: b.invoice_id, invoice_number: "", amount: b.amount }] : [], detached: false, actions: { collect: true, endorse: true, return: true, pay: false, delete: true, receipt: true } };
      state.cheques.unshift(c);
      const inv = b.invoice_id && localInvoices.find((x) => x.id === b.invoice_id);
      if (inv) { inv.payments.push({ id: "pc" + Date.now(), amount: Number(b.amount), date: b.date || "2026-11-16", method: "cek", source: "cheque" }); inv.paid_amount += Number(b.amount); inv.remaining_amount -= Number(b.amount); }
      console.log("WRITE CHEQUE RECEIVE", JSON.stringify(b)); return send(res, 200, { cheque: c, replayed: false });
    });
    if ((chm = path.match(/^\/cheques\/([^/]+)(?:\/(collect|endorse|return|pay))?$/)) && (req.method === "POST" || req.method === "DELETE")) {
      const c = state.cheques.find((x) => x.id === chm[1]);
      if (!c) return send(res, 404, { code: "CHEQUE_NOT_FOUND", detail: "Çek bulunamadı." });
      return readBody((b) => {
        const to = { collect: ["tahsil_edildi", "Tahsil edildi"], endorse: ["ciro_edildi", "Ciro edildi"], return: [b.reason === "bounced" ? "karsiliksiz" : "iade_edildi", b.reason === "bounced" ? "Karşılıksız" : "İade edildi"], pay: ["odendi", "Ödendi"] }[chm[2]] || ["silindi", "Silindi"];
        if (chm[2] === "collect" && String(b.account_id || "").startsWith("prs")) return send(res, 409, { code: "MIRROR_ACCOUNT_READ_ONLY", detail: "Paraşüt hesabına tahsil edilemez." });
        c.status = to[0]; c.status_label = to[1]; c.actions = { delete: true, receipt: true };
        console.log("WRITE CHEQUE", req.method, path, JSON.stringify(b)); return send(res, 200, { cheque: c });
      });
    }
    // Dalga 2: yaşlandırma, tahsilat takibi, hatırlatma, cari zaman çizelgesi ve notlar.
    if (path === "/reports/aging") {
      const z = { current: "0.00", "1-30": "0.00", "31-60": "0.00", "61-90": "0.00", "90+": "0.00" };
      return send(res, 200, { as_of: "2026-11-16", currencies: [
        { currency: "TRY", receivable: { totals: { current: "1200.00", "1-30": "4075.00", "31-60": "900.00", "61-90": "0.00", "90+": "500.00", total: "6675.00" }, count: 5,
          parties: [{ party_name: "Elif Kaya", total: "5275.00", count: 3 }, { party_name: "Can Öztürk", total: "900.00", count: 1 }, { party_name: "Bora Ltd", total: "500.00", count: 1 }] },
          payable: { totals: { ...z, "1-30": "1840.60", "90+": "1250.50", total: "3091.10" }, count: 2, parties: [{ party_name: "Kargo Lojistik A.Ş.", total: "1840.60", count: 1 }, { party_name: "Ofis Kırtasiye", total: "1250.50", count: 1 }] } },
        { currency: "USD", receivable: { totals: { ...z, "1-30": "1200.00", total: "1200.00" }, count: 1, parties: [{ party_name: "Acme GmbH", total: "1200.00", count: 1 }] }, payable: { totals: { ...z, total: "0.00" }, count: 0, parties: [] } },
      ], scope: { source: "obihub_ledger" } });
    }
    let fum;
    if ((fum = path.match(/^\/local-invoices\/([^/]+)\/collection-followup$/))) {
      const inv = localInvoices.find((x) => x.id === fum[1]);
      if (!inv) return send(res, 404, { code: "INVOICE_NOT_FOUND", detail: "Fatura bulunamadı." });
      const overdue = Math.max(0, Math.round((Date.parse("2026-11-16") - Date.parse(inv.due_date || "2026-11-16")) / 864e5));
      return send(res, 200, { invoice_id: inv.id, invoice_number: inv.invoice_number, currency: inv.currency || "TRY", remaining: inv.remaining_amount, due_date: inv.due_date,
        overdue_days: overdue, due_in_days: overdue ? 0 : Math.max(0, Math.round((Date.parse(inv.due_date || "2026-11-16") - Date.parse("2026-11-16")) / 864e5)),
        aging_bucket: overdue ? "1-30" : "current", offset_candidates: [], offsets: [], reminders: inv.reminders || [], offset_notice: null,
        default_recipient: "elif@example.test", actions: { offset: false, due_change: inv.status !== "iptal", remind: inv.remaining_amount > 0 } });
    }
    if ((fum = path.match(/^\/local-invoices\/([^/]+)\/reminder$/)) && req.method === "POST") {
      const inv = localInvoices.find((x) => x.id === fum[1]);
      return readBody((b) => {
        if (!Array.isArray(b.to) || !b.to.length) return send(res, 422, { code: "RECIPIENT_REQUIRED", detail: "Alıcı gerekli." });
        if (b.confirm !== true) return send(res, 200, { sent: false, needs_confirmation: true, preview: { to: b.to, subject: `Deneme A.Ş.: ${inv.invoice_number} numaralı fatura için ödeme hatırlatması`, message: b.message || "", remaining: "₺" + inv.remaining_amount, overdue_days: 11, invoice_number: inv.invoice_number } });
        inv.reminders = [{ at: new Date().toISOString(), to: b.to.map((a) => a.replace(/^(.).*@/, "$1***@")) }, ...(inv.reminders || [])];
        console.log("WRITE REMINDER", path, req.headers["idempotency-key"]); return send(res, 200, { sent: true, replayed: false, sent_to: inv.reminders[0].to });
      });
    }
    if ((fum = path.match(/^\/customers\/([^/]+)\/timeline$/))) {
      const k = url.searchParams.get("kind") || "all";
      const notes = (state.notes = state.notes || [{ id: "note_1", kind: "note", type: "note", at: "2026-11-16T09:00:00Z", title: "Not", body: "Arandı, cuma ödeyecek", actor: "Demo Kullanıcı", link: null, can_delete: true }]);
      const msgs = [{ id: "r1", kind: "message", type: "reminder_sent", at: "2026-11-15T09:00:00Z", title: "Tahsilat hatırlatması · OBI2026101", body: "e***@example.test · Kalan ₺4.075,00", actor: "Demo Kullanıcı", link: { type: "invoice", id: "li1" }, can_delete: false }];
      return send(res, 200, { kind: k, items: [...(k !== "messages" ? notes : []), ...(k !== "notes" ? msgs : [])] });
    }
    if ((fum = path.match(/^\/customers\/([^/]+)\/notes(?:\/([^/]+))?$/))) {
      state.notes = state.notes || [];
      if (req.method === "DELETE") { state.notes = state.notes.filter((n) => n.id !== decodeURIComponent(fum[2] || "")); return send(res, 200, { ok: true }); }
      return readBody((b) => {
        if (!String(b.text || "").trim()) return send(res, 422, { code: "NOTE_REQUIRED", detail: "Not gerekli." });
        const n = { id: "note_" + Date.now(), kind: "note", type: "note", at: new Date().toISOString(), title: "Not", body: b.text, actor: "Demo Kullanıcı", link: null, can_delete: true };
        state.notes = [n, ...state.notes]; console.log("WRITE NOTE", path); return send(res, 200, n);
      });
    }
    let offm; // Dalga 2: mahsubu geri al
    if (req.method === "DELETE" && (offm = path.match(/^\/local-invoices\/([^/]+)\/offsets\/([^/]+)$/))) {
      const inv = localInvoices.find((x) => x.id === offm[1]);
      const p = inv && inv.payments.find((x) => x.offset_id === decodeURIComponent(offm[2]));
      if (!p) return send(res, 404, { code: "NOT_FOUND", detail: "Mahsup bulunamadı" });
      inv.payments = inv.payments.filter((x) => x !== p); inv.paid_amount -= p.amount; inv.remaining_amount += p.amount;
      console.log("WRITE OFFSET RELEASE", path); return send(res, 200, { ok: true, released: true });
    }
    const invMatch = path.match(/^\/local-invoices\/([^/]+)(?:\/(payment|resmilestir|convert|quote-outcome))?$/);
    if (invMatch) {
      const inv = localInvoices.find((i) => i.id === invMatch[1]);
      if (!inv) return send(res, 404, { detail: "Fatura bulunamadı" });
      // C4: düzenle (PUT) ve sil (DELETE) — yalnız taslak/gecikti, gönderilmemiş ve ödemesiz.
      // D-12 S-4: kesilmiş faturada yalnız izinli alanlar (kısmi PUT).
      if (!invMatch[2] && req.method === "PUT" && ["gonderildi", "resmilesti", "gecikti", "odendi"].includes(inv.status))
        return readBody((b) => {
          const META = ["note", "notes", "document_name", "tag_ids", "category_id", "due_date", "order_no", "idempotency_key", "id"];
          const locked = Object.keys(b).filter((k) => !META.includes(k));
          if (locked.length) return send(res, 409, { code: "ISSUED_AMOUNTS_LOCKED", detail: "Kesilmiş faturada tutar alanları değiştirilemez.", locked_fields: locked });
          console.log("WRITE META PUT", path, JSON.stringify(b));
          for (const k of ["notes", "document_name", "due_date", "order_no"]) if (k in b) inv[k] = b[k];
          return send(res, 200, inv);
        });
      if (!invMatch[2] && (req.method === "PUT" || req.method === "DELETE")) {
        // 16 Kas: resmileşmemiş kesilmiş fatura da düzenlenir/silinir; tahsilatlı 409 INVOICE_HAS_PAYMENTS.
        if (!["taslak", "gecikti", "gonderildi"].includes(inv.status) || inv.parasut_invoice_id) return send(res, 409, { code: "INVOICE_SENT_TO_PARASUT", detail: "Fatura Paraşüt'e gönderilmiş; silinemez." });
        if (inv.paid_amount > 0) return send(res, 409, { code: "INVOICE_HAS_PAYMENTS", detail: "Faturaya tahsilat bağlı. Önce faturanın tahsilatlarını silin." });
        if (req.method === "DELETE") { localInvoices.splice(localInvoices.indexOf(inv), 1); console.log("WRITE DELETE", path); return send(res, 200, { message: "Silindi" }); }
        return readBody((b) => {
          console.log("WRITE PUT", path, JSON.stringify(b).slice(0, 500));
          if (b.action && inv.pos_sale_id) {
            // Faz A: fişe bağlı taslak (orchestration/pos_invoice.ensure_unchanged).
            const KEYS = ["line_key", "kind", "product_id", "product_name", "description", "quantity", "unit", "unit_price", "price_basis", "gross_unit_price", "vat_rate", "discount", "withholding", "other_taxes"];
            const sig = (items) => JSON.stringify((items || []).map((it) => KEYS.map((k) => [k, it[k] ?? null])));
            if (sig(b.items) !== sig(inv.items) || !["none", undefined, null].includes(b.stock_mode)) return send(res, 409, { detail: "Bu fatura satış fişine bağlı. Ürün, miktar, fiyat, vergi ve stok bilgileri fişten korunur." });
            if (b.collection) return send(res, 409, { detail: "Bu satışın tahsilatı satış fişinde kayıtlı. Fatura üzerinden yeniden tahsilat oluşturulamaz." });
            Object.assign(inv, { customer_name: b.customer_name, customer_id: b.customer_id, customer_tax_no: b.customer_tax_no, customer_address: b.customer_address, notes: b.notes, due_date: b.due_date, issue_date: b.issue_date });
            if (b.action === "issue") Object.assign(inv, { status: "gonderildi", display_status: "gonderildi", paid_amount: inv.total, remaining_amount: 0 });
            return send(res, 200, inv);
          }
          if (b.action) {
            // P1 gövdesi: tüm formu değiştirir; action=issue keser.
            Object.assign(inv, { items: b.items, document_name: b.document_name || null, notes: b.notes, due_date: b.due_date, stock_mode: b.stock_mode, note_options: b.note_options || null,
              stopaj_rate: b.stopaj_rate || null, accommodation_tax_rate: b.accommodation_tax_rate ?? null, invoice_discount_type: b.invoice_discount_type || null, invoice_discount_value: b.invoice_discount_value || null, doc_schema: 1 });
            if (b.action === "issue") Object.assign(inv, { status: "gonderildi", display_status: "gonderildi", money_state: "pending", invoice_number: inv.invoice_number || "OBI2026199" });
            return send(res, 200, inv);
          }
          const r2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
          inv.items = b.items.map((it) => ({ ...it, line_total: r2(Number(it.quantity) * Number(it.unit_price)) }));
          inv.subtotal = r2(inv.items.reduce((n, it) => n + it.line_total, 0));
          inv.vat_amount = r2(inv.items.reduce((n, it) => n + (it.line_total * Number(it.vat_rate || 0)) / 100, 0));
          inv.total = r2(inv.subtotal + inv.vat_amount); inv.remaining_amount = inv.total; inv.notes = b.notes; inv.due_date = b.due_date;
          send(res, 200, inv);
        });
      }
      if (!invMatch[2]) return send(res, 200, inv);
      if (invMatch[2] === "convert" && req.method === "POST") {
        console.log("WRITE", path);
        if (inv.invoice_type !== "teklif") return send(res, 422, { code: "NOT_A_QUOTE", detail: "Yalnız teklif faturaya çevrilebilir." });
        if (inv.converted_invoice_id) return send(res, 200, { ...localInvoices.find((x) => x.id === inv.converted_invoice_id), replayed: true });
        const ni = { ...inv, id: "li" + Date.now(), invoice_type: "satis", source_quote_id: inv.id, invoice_number: "", status: "taslak", display_status: "taslak", money_state: "not_issued", converted_invoice_id: undefined, quote_outcome: undefined, valid_until: undefined };
        localInvoices.unshift(ni); inv.converted_invoice_id = ni.id; inv.quote_outcome = "accepted";
        return send(res, 200, ni);
      }
      if (invMatch[2] === "quote-outcome" && req.method === "PATCH")
        return readBody((b) => { console.log("WRITE", path, b.outcome); inv.quote_outcome = b.outcome; send(res, 200, inv); });
      if (invMatch[2] === "resmilestir") {
        inv.status = inv.display_status = "resmilesti"; inv.parasut_invoice_id = "ps1";
        // K8: carinin serbest alacağı faturayı kendiliğinden kapatır
        const c = parties.find((p) => p.id === inv.customer_id); const credit = c ? Number(c.advance || 0) : 0;
        const applied = Math.min(credit, inv.remaining_amount);
        if (applied > 0) { c.advance = credit - applied; inv.paid_amount += applied; inv.remaining_amount -= applied; inv.payments.push({ id: "auto" + Date.now(), amount: applied, date: new Date().toISOString().slice(0, 10), method: "havale", source: "customer_payment", auto: true, notes: "Cari alacaktan mahsup" }); }
        return send(res, 200, { ok: true, message: "Fatura resmileşti", edoc_state: "done", auto_settlement: applied > 0 ? { applied_amount: applied, credit_remaining: c.advance, currency: "TRY", invoice_status: inv.status, paid_amount: inv.paid_amount, remaining_amount: inv.remaining_amount, skipped: [], operation_id: "op" + Date.now(), skipped_reason: null } : null });
      }
      return readBody((b) => {
        // Aşama 4 P2: anahtar (aynı anahtar → ilk sonuç + replayed); /__mode?payFail=1 → işlenir ama 500 (bir kez).
        if (["cek", "çek"].includes(String(b.method || "").toLowerCase())) return send(res, 422, { code: "CHEQUE_USE_CHEQUES", detail: "Çekle tahsilat Çekler ekranından alınır." });
        const pk = req.headers["idempotency-key"];
        console.log("INV-PAY key=" + (pk || "-") + " account=" + (b.account_id || "-"));
        if (pk && payKeys.has(pk)) return send(res, 200, { ...payKeys.get(pk), replayed: true });
        if (inv.status === "taslak") return send(res, 409, { code: "INVOICE_NOT_ISSUED", detail: "Taslak faturaya tahsilat eklenemez; önce faturayı kesin." });
        if (b.amount > inv.remaining_amount + 0.004) return send(res, 409, { code: "PAYMENT_EXCEEDS_REMAINING", detail: "Tahsilat tutarı faturanın kalanını aşıyor." });
        console.log("INV-PAY parasut_sync=" + (b.parasut_sync ?? "-") + " parasut_account_id=" + (b.parasut_account_id ?? "-"));
        const ps = b.parasut_sync ? (state.psFail === "1" ? { ok: false, error: "Paraşüt hesabı kapalı" } : { ok: true }) : null;
        inv.paid_amount += b.amount; inv.remaining_amount -= b.amount; inv.payments.push({ id: "p" + Date.now(), amount: b.amount, date: b.date, method: b.method, ...(ps ? { parasut_sync_state: ps.ok ? "synced" : "failed", parasut_sync_error: ps.error } : inv.parasut_invoice_id ? { parasut_sync_state: "not_sent" } : {}) });
        if (inv.remaining_amount < 0.005) { inv.status = inv.display_status = "odendi"; inv.money_state = "settled"; }
        const out = { ok: true, remaining_amount: inv.remaining_amount, status: inv.status, replayed: false, ...(ps ? { parasut: ps } : {}) };
        if (pk) payKeys.set(pk, out);
        if (state.payFail === "1") { state.payFail = "0"; return send(res, 500, { code: "INTERNAL", detail: "Sunucu hatası" }); }
        send(res, 200, out);
      });
    }
    // Web eşitleme (src/api-gider.ts): yetenekler, gider ayarı, ObiHub gider defteri. Okuma modeli ve gelen kutusu 404 → eski uçlara düşüş.
    if (path === "/ui-capabilities")
      return send(res, 200, { version: 1, capabilities: { obihub_os: false, inbox_read: Boolean(state.inbox), payable_payment: true, expense_ledger: true, expense_manual_entry: true, manual_entry_reason: null, parasut_connected: true, parasut_expense_view: true, inventory_owner: { owner: state.iaOwner ? "accounting" : "obihub", program: "bizimhesap" } }, workspace_scope: null });
    if (path === "/accounting/expense-settings") return send(res, 200, { expense_module_enabled: true, parasut_expense_view_enabled: true, parasut_connected: true });
    if (path === "/accounting/expense-invoices/summary") return send(res, 200, { currencies: [{ currency: "TRY", payable: "9400.00", overdue: "1250.50" }] });
    // --- Dalga 3 / C2: gider detayı ve borç ödeme. e1 ödenebilir, e2'de ikinci ödeme 409 PAYMENT_EXCEEDS_OUTSTANDING denenir.
    let gm; // c2
    if (path === "/accounting/read-model/parties" && url.searchParams.get("role") === "supplier") return send(res, 200, { items: [{ id: "obihub:s1", name: "Kargo Lojistik A.Ş.", source: "obihub" }, { id: "obihub:s2", name: "Ofis Kırtasiye", source: "obihub" }] });
    // Dalga 3 (P3.3): gider türleri kataloğu, banka gideri / vergi-SGK, fiş görseli.
    if (path === "/accounting/expense-invoices/kinds" && req.method === "GET") return send(res, 200, { kinds: [], tax_menu: [], tax_types: [], spenders: [{ id: "u1", name: "Deneme Kullanıcı" }, { id: "u2", name: "Ece Yılmaz" }] });
    let ekm;
    if ((ekm = path.match(/^\/accounting\/expense-invoices\/kinds\/(bank_fee|tax_payment)$/)) && req.method === "POST") return readBody((b) => {
      if (!req.headers["idempotency-key"]) return send(res, 422, { code: "EXPENSE_KIND_KEY_REQUIRED", detail: "İşlem anahtarı eksik." });
      if (!b.account_id) return send(res, 422, { code: "EXPENSE_KIND_PAYMENT_REQUIRED", detail: "Ödemenin yapıldığı hesabı seçin." });
      const acc = accounts.find((x) => x.id === b.account_id); if (acc) acc.balance -= Number(b.amount);
      console.log("WRITE KIND", ekm[1], JSON.stringify(b)); return send(res, 200, { entry: { id: "k" + Date.now() }, replayed: false, kind: ekm[1], kind_label: ekm[1] === "bank_fee" ? "Banka gideri" : "Vergi/SGK ödemesi" });
    });
    if (path === "/accounting/expense-invoices/receipts" && req.method === "POST") { req.resume(); req.on("end", () => send(res, 200, { id: "rf-" + "a".repeat(24), name: "fis.jpg", content_type: "image/jpeg", size: 1234 })); return; }
    // Dalga 1 P1.3: gider geçmişi / kopya / PDF.
    if (req.method === "GET" && (gm = path.match(/^\/accounting\/expense-invoices\/(.+)\/(history|copy|pdf)$/))) {
      const ref = decodeURIComponent(gm[1]); const ex = expenseState[ref];
      if (!ex || ex.deleted) return send(res, 404, { code: "NOT_FOUND", detail: "Bulunamadı" });
      if (gm[2] === "pdf") { res.writeHead(200, { "Content-Type": "application/pdf", "Access-Control-Allow-Origin": "*" }); return res.end(Buffer.from("%PDF-1.4\n%mock\n")); }
      if (gm[2] === "history") return send(res, 200, { items: [
        { at: "2026-11-16T09:30:00Z", kind: "category", title: "Kategori değişti", detail: "Kargo giderleri" },
        { at: "2026-11-09T08:00:00Z", kind: "created", title: "", detail: "İçeri Al ile oluşturuldu" } ] });
      return send(res, 200, { source_id: ref, supplier: { party_id: "s1", name: ex.supplier, tax_id: "1234567890" }, expense_category_id: "c1", tag_ids: [], currency: "TRY",
        lines: [{ description: "Kargo hizmet bedeli", quantity: "10", unit_price: "120.00", vat_rate: "18" }, { description: "Ambalaj malzemesi", quantity: "2", unit_price: "150.50", vat_rate: "20" }], other_taxes: [], warnings: ["TAGS_NOT_COPIED"] });
    }
    // 16 Kas: gider faturası silme / arşivleme. e2 silinemez (eşleştirme + Paraşüt kaydı); arşivde açık bakiye engeli.
    if (req.method === "GET" && (gm = path.match(/^\/accounting\/expense-invoices\/(.+)\/delete-check$/))) {
      const ref = decodeURIComponent(gm[1]); const ex = expenseState[ref];
      if (!ex || ex.deleted) return send(res, 404, { code: "NOT_FOUND", detail: "Bulunamadı" });
      const action = url.searchParams.get("action") || "delete";
      const reasons = [];
      if (ex.payments.length) reasons.push({ code: "PAYMENTS_EXIST", message: "Faturaya bağlı ödemeler var. Önce ödemeleri silin.", action: { label: "Ödemeleri gör", kind: "payments", ref } });
      if (ref === "obihub:e2") {
        reasons.push({ code: "RELATED_DOCUMENTS", message: "Fatura bir gelen e-Fatura ile eşleştirilmiş.", action: { label: "Gelen e-Faturalar", kind: "incoming_inbox", href: "/gelen-efatura" } });
        reasons.push({ code: "PARASUT_RECORD", message: "Fatura Paraşüt'e kaydedilmiş; önce Paraşüt'te silin.", action: null });
      }
      if (action === "archive" && ex.remaining > 0) reasons.push({ code: "OPEN_BALANCE", message: "Faturanın ödenmemiş bakiyesi var.", action: { label: "Ödeme ekle", kind: "pay" } });
      const allowed = reasons.length === 0;
      return send(res, 200, { allowed, action, code: allowed ? null : action === "archive" ? "ARCHIVE_BLOCKED" : "DELETE_BLOCKED", title: allowed ? null : "Kayıt silinemiyor ve arşivlenemiyor",
        detail: allowed ? null : "Bu kaydı silmek ya da arşivlemek için aşağıdakileri giderin.", reasons,
        warnings: allowed && action === "delete" && ex.kind === "import" ? [{ code: "E_INVOICE_LINKED", message: "Fatura e-Faturadan alınmış; silinince Gelen e-Faturalar'a döner." }, { code: "STOCK_REVERSED", message: "Faturayla giren stok geri alınır." }] : [],
        confirm: allowed ? { title: action === "archive" ? "Fatura arşivlensin mi?" : "Fatura silinsin mi?", message: action === "archive" ? "Fatura listede gizlenir; kayıtlar etkilenmez." : "Fatura silinir; stok ve tedarikçi bakiyesi geri alınır.", button: action === "archive" ? "Faturayı arşivle" : "Faturayı sil" } : null });
    }
    if ((gm = path.match(/^\/accounting\/expense-invoices\/(.+?)(\/archive|\/unarchive)?$/)) && (req.method === "DELETE" || (req.method === "POST" && gm[2]))) {
      const ref = decodeURIComponent(gm[1]); const ex = expenseState[ref];
      if (!ex || ex.deleted) return send(res, 404, { code: "NOT_FOUND", detail: "Bulunamadı" });
      if (gm[2] === "/unarchive") { ex.archived = false; return send(res, 200, { archived: false, id: ref }); }
      if (ref === "obihub:e2" || ex.payments.length || (gm[2] === "/archive" && ex.remaining > 0)) return send(res, 409, { allowed: false, code: "DELETE_BLOCKED" });
      if (gm[2] === "/archive") { ex.archived = true; return send(res, 200, { archived: true, id: ref }); }
      ex.deleted = true; console.log("WRITE EXPENSE DELETE", ref); return send(res, 200, { deleted: true, id: ref, reversal: { ok: true } });
    }
    if (req.method === "GET" && (gm = path.match(/^\/accounting\/expense-invoices\/(.+)$/)) && gm[1] !== "summary") {
      const ref = decodeURIComponent(gm[1]);
      const ex = expenseState[ref];
      if (!ex || ex.deleted) return send(res, 404, { code: "NOT_FOUND", detail: "Bulunamadı" });
      return send(res, 200, {
        id: ref, source: ref.startsWith("obihub:") ? "obihub" : "legacy", source_kind: ex.kind, supplier: { id: "s1", name: ex.supplier, tax_id: "1234567890" },
        document_number: ex.doc, issue_date: "2026-11-09", due_date: "2026-11-24", currency: "TRY",
        lines: [
          { description: "Kargo hizmet bedeli", quantity: "10", unit_price: "120.00", vat_rate: "20", discount: "0", total: "1200.00" },
          { description: "Ambalaj malzemesi", quantity: "2", unit_price: "150.50", vat_rate: "20", discount: "0", total: "301.00" },
        ],
        totals: { taxable: "1501.00", vat: "300.20", withholding: "0", other_levies: ex.levies, payable: ex.total },
        expense: { category_id: "c1", category_name: "Kargo giderleri", amount: "1501.00" },
        payable: { ref, paid: (Number(ex.total) - ex.remaining).toFixed(2), remaining: ex.remaining.toFixed(2), payment_status: ex.remaining <= 0 ? "paid" : ex.remaining < Number(ex.total) ? "partial" : ex.status },
        reversed: false, archived: ex.archived === true, actions: { can_pay: ex.remaining > 0, can_reverse: false },
      });
    }
    // 15 Kas 2026 ödeme silme: DELETE /accounting/payables/{ref}/payments/{pid} (ters kayıt; borç tekrar ödenecek).
    if ((gm = path.match(/^\/accounting\/payables\/(.+)\/payments\/([^/]+)$/)) && req.method === "DELETE") {
      const ex = expenseState[decodeURIComponent(gm[1])];
      if (!ex) return send(res, 404, { code: "PAYABLE_NOT_FOUND", detail: "Borç kaydı bulunamadı." });
      const pid = decodeURIComponent(gm[2]);
      console.log("WRITE DELETE", path);
      // /__mode?lateTrace=1 → iz silme sırasında oluştu: sunucu arşivler (200, archived:true).
      if (state.mirrorBusy === "1") return send(res, 409, { code: "MIRROR_BUSY", detail: "Paraşüt verileri okunuyor" });
      if (state.lateTrace === "1") { const p = products.find((x) => x.id === delOne[1]); if (p) p.archived = true; return send(res, 200, { message: "Arşivlendi", archived: true }); }
      const done = (ex.voided || []).find((x) => x.id === pid);
      const p = ex.payments.find((x) => x.id === pid);
      if (!p && !done) return send(res, 404, { code: "PAYMENT_NOT_FOUND", detail: "Ödeme kaydı bulunamadı." });
      if (p) {
        ex.payments = ex.payments.filter((x) => x.id !== pid);
        ex.remaining = Math.round((ex.remaining + Number(p.amount)) * 100) / 100;
        ex.voided = [...(ex.voided || []), { ...p, status: "voided", voided_at: new Date().toISOString() }];
      }
      return send(res, 200, { status: "VOIDED", replayed: !p, payment: { id: pid, status: "voided", can_void: false }, payable: { id: decodeURIComponent(gm[1]), remaining: ex.remaining.toFixed(2), status: "open" } });
    }
    if ((gm = path.match(/^\/accounting\/payables\/(.+)\/payments$/))) {
      const ref = decodeURIComponent(gm[1]);
      const ex = expenseState[ref];
      if (!ex) return send(res, 404, { code: "NOT_FOUND", detail: "Bulunamadı" });
      const view = () => ({ payable: { total: ex.total, paid: (Number(ex.total) - ex.remaining).toFixed(2), remaining: ex.remaining.toFixed(2), currency: "TRY", status: ex.remaining <= 0 ? "paid" : "open", ...(ex.fx ? { fx: { currency: ex.fx.currency, rate: ex.fx.rate, total: ex.fx.total.toFixed(2), paid: (ex.fx.total - ex.fx.remaining).toFixed(2), remaining: ex.fx.remaining.toFixed(2) } } : {}) }, can_pay: ex.remaining > 0, items: ex.payments.map((x) => ({ ...x, can_void: x.status === "completed" })), voided_items: ex.voided || [] });
      if (req.method === "GET") return send(res, 200, view());
      let raw = "";
      req.on("data", (c) => (raw += c));
      req.on("end", () => {
        console.log("WRITE", path, raw);
        const b = JSON.parse(raw || "{}");
        if (ex.seenKeys.includes(b.idempotency_key)) return send(res, 200, view());
        const amt = Number(b.amount);
        const acc0 = accounts.find((x) => x.id === b.account_id);
        if (ex.fx) {
          // Sunucu kuralları (orchestration/payable_payment.py): tutar döviz; TL hesaptan cash_amount zorunlu ve ±%50 bantta.
          if (b.currency !== ex.fx.currency) return send(res, 422, { code: "PAYMENT_CURRENCY_MISMATCH", detail: "Ödeme para birimi borcun para birimiyle aynı olmalı." });
          if (amt > ex.fx.remaining + 1e-9) return send(res, 409, { code: "PAYMENT_EXCEEDS_OUTSTANDING", detail: "Tutar kalan borçtan büyük." });
          const tl = acc0 && acc0.currency === "TRY";
          if (tl && !b.cash_amount) return send(res, 422, { code: "PAYMENT_CASH_AMOUNT_REQUIRED", detail: "Dövizli borcu TL hesaptan öderken hesaptan çıkan TL tutarını da girin." });
          if (!tl && b.cash_amount) return send(res, 422, { code: "PAYMENT_CASH_AMOUNT_INVALID", detail: "Ödenen TL tutarı bu hesapta girilmez." });
          const exp = amt * Number(ex.fx.rate);
          if (tl && (Number(b.cash_amount) < exp * 0.5 || Number(b.cash_amount) > exp * 1.5)) return send(res, 422, { code: "PAYMENT_CASH_AMOUNT_OUT_OF_RANGE", detail: "Hesaptan çıkan TL tutarı çok farklı." });
          ex.seenKeys.push(b.idempotency_key);
          ex.fx.remaining = Math.round((ex.fx.remaining - amt) * 100) / 100;
          ex.remaining = Math.round(ex.fx.remaining * Number(ex.fx.rate) * 100) / 100;
          ex.payments.push({ id: "pp" + ex.payments.length, date: b.date, amount: tl ? Number(b.cash_amount).toFixed(2) : amt.toFixed(2), currency: tl ? "TRY" : ex.fx.currency, account_name: acc0 ? acc0.name : "", status: "completed",
            ...(tl ? { fx: { amount: amt.toFixed(2), currency: ex.fx.currency } } : {}) });
          return send(res, 201, view());
        }
        if (amt > ex.remaining + 1e-9) return send(res, 409, { code: "PAYMENT_EXCEEDS_OUTSTANDING", detail: "Tutar kalan borçtan büyük." });
        ex.seenKeys.push(b.idempotency_key);
        ex.remaining = Math.round((ex.remaining - amt) * 100) / 100;
        const acc = accounts.find((x) => x.id === b.account_id);
        ex.payments.push({ id: "pp" + ex.payments.length, date: b.date, amount: Number(b.amount).toFixed(2), currency: "TRY", account_name: acc ? acc.name : "", status: "completed" });
        // /__mode?payFail=1: ödeme işlenir ama yanıt 500 döner (belirsiz sonuç denemesi; bir kez).
        if (state.payFail === "1") { state.payFail = "0"; return send(res, 500, { detail: "Sunucu hatası" }); }
        send(res, 201, view());
      });
      return;
    }
    // --- Dalga 3 / C3: elle alış/gider faturası
    if (path === "/accounting/expense-categories") return send(res, 200, { items: [{ id: "c1", name: "Kargo giderleri" }, { id: "c2", name: "Ofis giderleri" }, { id: "c3", name: "Arşiv", active: false }] });
    if (req.method === "GET" && path === "/products" && url.searchParams.get("search")) {
      const q = url.searchParams.get("search").toLocaleLowerCase("tr-TR");
      return send(res, 200, products.filter((p) => [p.name, p.sku, p.barcode].some((v) => v.toLocaleLowerCase("tr-TR").includes(q))).slice(0, Number(url.searchParams.get("limit") || 8)).map((p) => ({ id: p.id, name: p.name, sku: p.sku, barcode: p.barcode, price: p.price, vat_rate: 20, stock: p.stock, image_url: p.image_url || "" })));
    }
    if (req.method === "POST" && path === "/accounting/manual-purchases/preview") {
      let raw = "";
      req.on("data", (c) => (raw += c));
      req.on("end", () => {
        const b = JSON.parse(raw || "{}");
        let taxable = 0, vat = 0;
        // Dalga 3: hızlı fiş — toplam KDV dahil, oran verilir; sunucu matrahı geri hesaplar.
        if (b.entry_mode === "quick") { const tot = Number(b.total); taxable = Math.round(tot / (1 + Number(b.vat_rate) / 100) * 100) / 100; vat = Math.round((tot - taxable) * 100) / 100; console.log("QUICK PREVIEW", JSON.stringify(b)); }
        for (const l of b.lines || []) { const net = Number(l.quantity) * Number(l.unit_price) - Number(l.discount || 0); taxable += net; vat += net * Number(l.vat_rate) / 100; }
        const hasProduct = (b.lines || []).some((l) => l.kind === "product");
        const dup = String(b.document_number || "").toUpperCase() === "DUP-1";
        // DUP-2: olası mükerrer eski kayıt; legacy_duplicate_ack: true ile kalkar.
        const legacyDup = String(b.document_number || "").toUpperCase() === "DUP-2" && b.legacy_duplicate_ack !== true;
        // P5.3: dövizli alış — satırlar döviz; TL karşılığı kurla (kur yoksa TCMB örneği 36,5).
        const fxCur = b.currency && b.currency !== "TRY" ? b.currency : null;
        const fxRate = fxCur ? Number(b.exchange_rate || 36.5) : 1;
        const fxPayable = (taxable + vat).toFixed(2);
        if (fxCur) { taxable *= fxRate; vat *= fxRate; console.log("FX PREVIEW", JSON.stringify(b)); }
        if (b.payment_state === "employee") console.log("EMPLOYEE PREVIEW", JSON.stringify({ payment_employee_id: b.payment_employee_id, payment_date: b.payment_date }));
        send(res, 200, {
          ...(fxCur ? { fx: { currency: fxCur, rate: String(fxRate), rate_source: b.exchange_rate ? "manual" : "tcmb", totals: { payable: fxPayable } } } : {}),
          payment_options: { states: [{ id: "payable", label: "Ödenecek", available: true }, { id: "paid", label: "Ödendi", available: true }, { id: "employee", label: "Çalışan cebinden", available: true }] },
          draft_id: b.draft_id || "d1", can_confirm: !dup && !legacyDup, decision_digest: "dg-" + Math.round(taxable * 100),
          totals: { taxable: taxable.toFixed(2), vat: vat.toFixed(2), withholding: "0.00", other_taxes: "0.00", payable: (taxable + vat).toFixed(2) },
          blocker_items: dup ? [{ key: "DUPLICATE_MANUAL_DOCUMENT", detail: "Bu belge numarasıyla kayıtlı bir gider faturası var." }] : [],
          review_items: legacyDup ? [{ key: "POSSIBLE_LEGACY_DUPLICATE", detail: "Aynı tedarikçiden aynı gün aynı tutarda eski aktarımla kaydedilmiş, numarası farklı bir fatura var." }] : [],
          ...(hasProduct ? { stock: { owner: "obihub", entry: true, warehouse_id: "w1", warehouses: [{ id: "w1", name: "Ana depo" }, { id: "w2", name: "Mağaza" }] } } : {}),
        });
      });
      return;
    }
    if (req.method === "POST" && /^\/accounting\/manual-purchases\/[^/]+\/confirm$/.test(path)) {
      let raw = "";
      req.on("data", (c) => (raw += c));
      req.on("end", () => {
        console.log("WRITE", path, raw);
        expenseState["obihub:m1"] = { supplier: "Elle girilen tedarikçi", doc: "M-1", kind: "manual", total: "120.00", remaining: 120, levies: "0", status: "pending", payments: [], seenKeys: [] };
        send(res, 200, { status: "APPLIED", result: { invoice_id: "m1", payable_ref: "obihub:m1" }, parasut_warning: "Bu kayıt Paraşüt'e aktarılmaz; aynı gider Paraşüt'te de varsa çift kayıt olur." });
      });
      return;
    }
    // Sınıflandırma (A/B): /__mode?clsDeny=1 → 403 (çipler gizlenmeli).
    if (path.startsWith("/classification/")) {
      if (state.clsDeny === "1") return send(res, 403, { code: "FORBIDDEN", detail: "Yetkiniz yok." });
      if (path === "/classification/categories") {
        const kind = url.searchParams.get("kind");
        const all = { party: [{ id: "pc1", name: "Toptan", color: "blue", active: true }, { id: "pc2", name: "Eski müşteri", color: "slate", active: false }],
          sales: [{ id: "sc1", name: "Pazaryeri satışı", color: "orange", active: true }], expense: [{ id: "ec1", name: "Lojistik", color: "teal", active: true }] };
        return send(res, 200, { items: all[kind] || [] });
      }
      if (path === "/classification/tags") {
        const tags = [{ id: "tg1", name: "VIP", color: "amber", active: true }, { id: "tg2", name: "Kampanya", color: "pink", active: true }, { id: "tg3", name: "Kurumsal", active: true }, { id: "tg4", name: "Eski kampanya", color: "red", active: false }];
        const ids = url.searchParams.get("ids");
        if (ids) return send(res, 200, { items: ids.split(",").includes("tg9") ? [{ id: "tg9", name: "Yurt dışı", color: "violet", active: true }] : [] });
        return send(res, 200, { items: tags });
      }
    }
    if (path === "/accounting/expense-invoices") {
      const rows = [
        { id: "obihub:e1", source: "obihub", classification: { category_id: null, tag_ids: ["tg2", "tg3"] }, supplier_name: "Kargo Lojistik A.Ş.", document_number: "ABC2026000123", issue_date: "2026-11-09", due_date: "2026-11-24", total: "1840.60", currency: "TRY", payment_status: "pending", reversed: false, other_levies: null, remaining: "1840.60", source_kind: "import" },
        { id: "obihub:e2", source: "obihub", supplier_name: "Ofis Kırtasiye", document_number: "OK-77", issue_date: "2026-10-20", due_date: "2026-11-01", total: "1250.50", currency: "TRY", payment_status: "overdue", reversed: false, other_levies: "50.00", remaining: "1250.50", source_kind: "manual" },
        { id: "legacy:p1", source: "legacy", mirror: { provider: "parasut", category_name: "Kira" }, supplier_name: "Ambalaj Ltd.", document_number: "XYZ2026000456", issue_date: "2026-10-07", due_date: null, total: "3275.00", currency: "TRY", payment_status: "paid", reversed: false, other_levies: null, remaining: "0.00", source_kind: "legacy" },
      ];
      const pay = url.searchParams.get("payment");
      const sets = { open: ["pending", "partial", "overdue"], overdue: ["overdue"], paid: ["paid"] };
      const wantArch = url.searchParams.get("archived") === "true";
      const out = rows.filter((r) => !pay || (sets[pay] || []).includes(r.payment_status))
        .filter((r) => !(expenseState[r.id] || {}).deleted)
        .map((r) => ({ ...r, archived: (expenseState[r.id] || {}).archived === true }))
        .filter((r) => (wantArch ? r.archived : !r.archived));
      return send(res, 200, { items: out, total: out.length, page: 1, per_page: 20 });
    }
    // D-17 gelen kutusu (/__mode?inbox=1): görünümler, arşiv, kabul/red, toplu indirme.
    if (state.inbox && path === "/incoming-inbox" && req.method === "GET") {
      const view = url.searchParams.get("view") || "all";
      const qq = (url.searchParams.get("q") || "").toLocaleLowerCase("tr");
      const srt = url.searchParams.get("sort") || "-issue_date";
      const inView = (d) => view === "all" || (view === "archived" ? d.archived : view === "rejected" ? !d.archived && ["rejected", "returned"].includes(d.status) : !d.archived && !["rejected", "returned"].includes(d.status) && d.import_state === "not_imported");
      const match = (d) => !qq || [d.invoice_no, d.supplier.name, d.supplier.tax_no].join(" ").toLocaleLowerCase("tr").includes(qq);
      let rows = inboxDocs.filter((d) => match(d) && inView(d));
      const key = srt.replace("-", ""); const dir = srt.startsWith("-") ? -1 : 1;
      rows = rows.slice().sort((a, b) => (key === "amount" ? a.payable_amount - b.payable_amount : String(a.issue_date).localeCompare(String(b.issue_date))) * dir);
      const vc = {}; for (const v of ["all", "unprocessed", "archived", "rejected"]) vc[v] = inboxDocs.filter((d) => match(d) && (v === "all" || (v === "archived" ? d.archived : v === "rejected" ? !d.archived && ["rejected", "returned"].includes(d.status) : !d.archived && !["rejected", "returned"].includes(d.status) && d.import_state === "not_imported"))).length;
      return send(res, 200, { items: rows, total: rows.length, counts: {}, page: 1, page_size: 30, view, view_counts: vc, capabilities: { respond: true, archive: true, download: true }, total_is_lower_bound: false, sync: null });
    }
    if (state.inbox && path === "/incoming-inbox/archive" && req.method === "POST")
      return readBody((b) => { console.log("WRITE archive", JSON.stringify(b)); const upd = []; for (const k of b.document_keys || []) { const d = inboxDocs.find((x) => x.document_key === k); if (d) { d.archived = b.archived === true; upd.push(k); } } send(res, 200, { provider: b.provider, archived: b.archived, updated: upd, not_found: [] }); });
    let ibm;
    if (state.inbox && (ibm = path.match(/^\/incoming-inbox\/([^/]+)\/([^/]+)\/response$/)) && req.method === "POST")
      return readBody((b) => {
        console.log("WRITE response", ibm[2], JSON.stringify(b));
        if (b.confirm_irreversible !== true) return send(res, 422, { detail: { code: "RESPONSE_CONFIRMATION_REQUIRED", message: "Yanıtın geri alınamayacağını onaylayın." } });
        const d = inboxDocs.find((x) => x.document_key === ibm[2]);
        if (!d) return send(res, 404, { detail: { code: "INBOX_DOCUMENT_NOT_FOUND", message: "Belge bulunamadı." } });
        if (d.status !== "awaiting_response") return send(res, 409, { detail: { code: "RESPONSE_NOT_ALLOWED", message: "Bu belge yanıt beklemiyor." } });
        d.status = b.decision === "accept" ? "accepted" : "rejected"; d.status_label = b.decision === "accept" ? "Kabul edildi" : "Reddedildi"; d.can_respond = false; d.response_days_left = null;
        d.response_request = { decision: b.decision, state: "done", requested_at: new Date().toISOString(), message: null };
        d.import_block = b.decision === "accept" ? null : { code: "DOCUMENT_REJECTED", detail: "Bu fatura reddedildi ya da iade edildi; içeri alınamaz." };
        send(res, 200, { provider: "parasut", document_key: d.document_key, decision: b.decision, status: d.status, status_label: d.status_label, response_request: d.response_request });
      });
    if (state.inbox && (ibm = path.match(/^\/incoming-inbox\/([^/]+)\/download$/)) && req.method === "POST")
      return readBody((b) => {
        console.log("WRITE download", JSON.stringify(b));
        if ((b.document_keys || []).length > 20) return send(res, 422, { detail: { code: "DOWNLOAD_TOO_MANY", message: "En çok 20 belge indirilebilir." } });
        const zip = Buffer.from("504b0506000000000000000000000000000000000000", "hex");
        res.writeHead(200, { "Content-Type": "application/zip", "X-Download-Count": String(b.document_keys.length - 1), "X-Download-Missing": "1", "Access-Control-Allow-Origin": "*", "Access-Control-Expose-Headers": "X-Download-Count, X-Download-Missing" });
        return res.end(zip);
      });
    if (path.startsWith("/accounting/read-model/") || path === "/incoming-inbox") return send(res, 404, { detail: "Not Found" });
    if (path === "/parasut/expense-invoices")
      return send(res, 200, { invoices: [{ id: "x1", invoice_no: "GF-88", supplier_name: "Tedarikçi A.Ş.", issue_date: "2026-11-03", due_date: "2026-11-18", gross_total: 9400, currency: "TRL", status: "unpaid" }], total: 1, page: 1, per_page: 30 });
    if (path === "/turkcell-efatura/status") return send(res, 200, { connected: false });
    // /__mode?edm=1: BizimHesap + EDM e-Fatura, kayıtlı kaynak EDM; edm=pick: kayıt yok (seçim istenir).
    if (path === "/edm-efatura/status") return send(res, 200, { connected: Boolean(state.edm && state.edm !== "0") });
    if (path === "/trendyol-efaturam/status") return send(res, 200, { connected: false });
    if (path === "/settings/incoming-einvoice-source") return send(res, 200, { source: state.edm === "1" ? "edm-efatura" : null });
    if (state.edm && path === "/edm-efatura/inbox" && req.method === "GET")
      return send(res, 200, { totalCount: 2, items: [
        { ettn: "edm-ettn-1", invoiceNumber: "EDM2026000000123", senderName: "Akdeniz Bisiklet Parça Ltd.", senderVkn: "1234567890", issueDate: "2026-11-27", payableAmount: 14820.5, status: "RECEIVE - WAIT_APPLICATION_RESPONSE", import_status: "none" },
        { ettn: "edm-ettn-2", invoiceNumber: "EDM2026000000119", senderName: "Türk Telekom A.Ş.", senderVkn: "8760047870", issueDate: "2026-11-25", payableAmount: 1249.9, status: "RECEIVE - SUCCEED", import_status: "none" },
      ] });
    if (state.edm && /^\/edm-efatura\/inbox\/[^/]+\/pdf$/.test(path)) return send(res, 200, { data_base64: "JVBERi0xLjQKJSVFT0YK" });
    // --- Dalga 3 / C1: İçeri Al (quick import). in1 önizlenebilir; in2 zaten alınmış (durum-önce kapısı).
    if (path === "/incoming-invoices/quick-import/capability")
      return ["parasut", "turkcell-efatura", "edm-efatura"].includes(url.searchParams.get("provider")) ? send(res, 200, { enabled: true, preview: true, confirm: true, wizard: true, workspace: true, provider: url.searchParams.get("provider") }) : send(res, 404, { detail: "Not Found" });
    if (path === "/incoming-invoices/quick-import/expense-categories")
      return send(res, 200, { items: [{ id: "sys", name: "Gelen fatura gideri", system: true }, { id: "c1", name: "Kargo giderleri", system: false }, { id: "c2", name: "Ambalaj", system: false }] });
    let qm; // c1
    if ((qm = path.match(/^\/incoming-invoices\/([^/]+)\/quick-import\/status$/))) {
      const st = importState[qm[1]] || "none";
      return send(res, 200, { status: st, reason: null, detail: null, result: st === "applied" ? { invoice_id: "x" } : null });
    }
    // 15 Kas 2026 Paraşüt akışı: hatırlansın kartı açar (stok yazmaz); /__mode?iaOwner=1 → 409 INVENTORY_OWNER_ACCOUNTING.
    // İçeri Al 2 kabul kapısı (/__mode?inbox=1): onay bekleyen ticari fatura önce kabul edilir.
    const acceptBlock = (key) => {
      const d = state.inbox ? inboxDocs.find((x) => x.document_key === key) : null;
      if (!d) return null;
      if (d.status === "awaiting_response") return { code: "ACCEPT_REQUIRED", detail: "Önce faturayı kabul edin. Bu ticari fatura onay bekliyor; kabul etmeden gider ve borç olarak içeri alınamaz. Kabul yanıtı GİB'e gönderilir ve geri alınamaz." };
      if (["rejected", "returned"].includes(d.status)) return { code: "DOCUMENT_REJECTED", detail: "Bu fatura reddedildi ya da iade edildi; içeri alınamaz." };
      return null;
    };
    if (req.method === "POST" && (qm = path.match(/^\/incoming-invoices\/([^/]+)\/quick-import\/(preview|confirm|remember-products)$/)) && acceptBlock(qm[1])) {
      const blk = acceptBlock(qm[1]);
      return send(res, 409, { status: "REJECTED", reason: blk.code, code: blk.code, detail: blk.detail });
    }
    if (req.method === "POST" && (qm = path.match(/^\/incoming-invoices\/([^/]+)\/quick-import\/remember-products$/))) {
      if (state.iaOwner) return send(res, 409, { code: "INVENTORY_OWNER_ACCOUNTING", detail: "Stok sahibi muhasebe programınız." });
      console.log("WRITE", path);
      remembered[qm[1]] = true;
      return send(res, 200, { lines: [
        { index: 0, description: "Koli 40x40 çift oluklu", status: "created", product_id: "p-new", product_name: "Koli 40x40 çift oluklu", is_new: true, match: "created" },
        { index: 1, description: "Nakliye bedeli", status: "ambiguous", product_id: null, product_name: null, is_new: false, match: null, suggested_product_id: "p5", suggested_product_name: "Deneme Ürün 5" },
      ], created: 1, inventory_owner: "obihub" });
    }
    if (req.method === "POST" && (qm = path.match(/^\/incoming-invoices\/([^/]+)\/quick-import\/(preview|confirm)$/))) {
      let raw = "";
      req.on("data", (c) => (raw += c));
      req.on("end", () => {
        const b = JSON.parse(raw || "{}");
        const lc = b.line_choices || [];
        const c0raw = lc[0] || {};
        // Hatırlansın sonrası ilk kalem açılan karta bağlanır (sunucu eşleştirme kuralı).
        const c0 = remembered[qm[1]] && c0raw.kind === "product" && !c0raw.product_id ? { ...c0raw, product_id: "p-new" } : c0raw;
        const stock = b.mode === "expense_and_stock";
        const supplierChosen = Boolean(b.supplier_id) || b.create_supplier === true;
        const line0Kind = c0.kind || null;
        const lines = [
          { index: 0, description: "Koli 40x40 çift oluklu", quantity: "100", unit: { code: "C62", label: "adet" }, unit_price: "13.333333", gross_computed: "1333.33", discount: "333.33", discount_rate: "25.00", document_unit_price: "16.00", price_includes_vat: true, net_computed: "1000.00", line_extension_provider: "1000.00", vat_rate: "20",
            kind: line0Kind, product: { state: c0.product_id ? "matched" : "ambiguous", selected_id: c0.product_id || null, remember_selected: c0.new_product_draft === true, candidates: c0.product_id === "p-new" ? [{ id: "p-new", label: "Koli 40x40 çift oluklu", sku: null }] : [{ id: "p4", label: "Deneme Ürün 4", sku: "SKU-4" }, { id: "p5", label: "Deneme Ürün 5", sku: "SKU-5" }] },
            stock: { eligible: line0Kind === "product" && Boolean(c0.product_id), selected: stock && c0.stock === true }, issues: line0Kind ? (line0Kind === "product" && !c0.product_id ? ["PRODUCT_MATCH_AMBIGUOUS"] : []) : ["LINE_CLASS_UNRESOLVED"] },
          { index: 1, description: "Nakliye bedeli", quantity: "1", unit: { code: "C62", label: "adet" }, unit_price: "200.00", net_computed: "200.00", line_extension_provider: "200.00", vat_rate: "20", kind: "service", product: { state: "not_applicable", candidates: [] }, stock: { eligible: false }, issues: [] },
        ];
        const whNeeded = stock && lines[0].stock.eligible;
        const whIssues = whNeeded && !b.warehouse_id ? [{ key: "WAREHOUSE_REQUIRED", line_index: 0 }] : [];
        const supIssues = supplierChosen ? [] : ["SUPPLIER_NOT_MATCHED"];
        // Kıyas 2 hızlı gider: satır sorunları engellemez, tutarlar belge toplamından.
        if (b.quick_expense === true && b.mode === "expense_only") for (const l of lines) l.issues = [];
        if (b.payment_state === "paid" && (!b.payment_account_id || !b.payment_date)) return send(res, 422, { code: "PAYMENT_ACCOUNT_REQUIRED", detail: "Ödendi için ödemenin yapıldığı kasa ya da banka hesabını seçin." });
        // 14 Kas 2026 sözleşmesi (/__mode?iaGate=…): dup → POSSIBLE_LEGACY_DUPLICATE (kabulle kalkar); legacy → LEGACY_RECORD_EXISTS;
        // acct → ACCOUNTING_NOT_ACTIVE; disabled → EXPENSE_MODULE_DISABLED; confirm409 → onayda 409 EXPENSE_MODULE_DISABLED.
        const gate = state.iaGate || "";
        const gateBlock = { legacy: "LEGACY_RECORD_EXISTS", acct: "ACCOUNTING_NOT_ACTIVE", disabled: "EXPENSE_MODULE_DISABLED" }[gate];
        if (gate === "dup" && b.legacy_duplicate_ack !== true) whIssues.push({ key: "POSSIBLE_LEGACY_DUPLICATE", line_index: null, detail: "Aynı tedarikçiden aynı gün aynı tutarda eski aktarımla kaydedilmiş, numarası farklı bir fatura var. Farklı bir faturaysa onaylayıp devam edin." });
        const anyIssue = supIssues.length || lines.some((l) => l.issues.length) || whIssues.length || gateBlock;
        const decision = {
          status: anyIssue ? "REVIEW_REQUIRED" : "FAST_READY", business_ready: true, confirmation_available: true, can_confirm: !anyIssue,
          preview_fingerprint: "fp1", choices_digest: "cd-" + JSON.stringify(lc).length, decision_digest: "dd1",
          document_summary: { document_number: "GIB2026000077", issue_date: "2026-11-10", currency: "TRY", taxable: "1200.00", vat_total: "240.00", payable: "1440.00" },
          blocker_items: gateBlock ? [{ key: gateBlock, line_index: null }] : [], review_items: whIssues,
          payment_options: { states: [{ id: "payable", label: "Ödenecek", available: true }, { id: "paid", label: "Ödendi", available: true, requires: ["account_id", "date"] },
            { id: "employee", label: "Çalışan cebinden", available: false, reason: "Çalışan cebinden ödeme, çalışan kartları eklenince açılacak. Şimdilik Ödenecek ya da Ödendi seçin." }], accounts_endpoint: "/api/finance/accounts" },
          payment: { state: b.payment_state || "payable", account_id: b.payment_account_id || null, date: b.payment_date || null },
          document_view: {
            version: "dv1",
            document: { number: "GIB2026000077", issue_date: "2026-11-10", currency: "TRY", legal_payable: "1440.00", computed_payable: state.iaKurus ? "1440.01" : "1440.00", document_issues: [], reconciliation_level: state.iaKurus ? "warning" : "ok", lines_difference: state.iaKurus ? "0.01" : null,
              quick_expense: b.quick_expense === true, totals_basis: b.quick_expense === true ? "document" : "lines" },
            supplier: { name: "Ambalaj Ltd.", tax_number: "9876543210", state: b.supplier_id ? "matched" : b.create_supplier ? "create" : "ambiguous", selected_id: b.supplier_id || null, create_selected: b.create_supplier === true, candidates: [{ id: "s1", label: "Ambalaj Limited Şirketi" }, { id: "s2", label: "Ambalaj Ltd. (eski kayıt)" }], issues: supIssues },
            lines,
            decisions: {
              stock_action: { available: true, selected: stock, reason: null },
              warehouse: { required: whNeeded, selection_available: true, options_complete: true, selected_id: b.warehouse_id || null, options: [{ id: "w1", name: "Ana depo" }, { id: "w2", name: "Mağaza" }] },
              supplier: { match_existing: { available: true, candidate_count: 2 }, create_new: { available: true } },
              payment: { state: "payable" },
            },
          },
        };
        if (qm[2] === "preview") return send(res, 200, decision);
        console.log("WRITE", path, raw);
        if (anyIssue) return send(res, 409, { code: "CHOICES_CHANGED", detail: "Seçimler değişti; önizlemeyi yenileyin." });
        if (gate === "dup" && b.legacy_duplicate_ack !== true) return send(res, 409, { status: "REJECTED", reason: "QUICK_CONFIRMATION_STALE", detail: "Önizleme değişti; yeniden önizleyin." });
        if (gate === "confirm409") return send(res, 409, { status: "REJECTED", reason: "EXPENSE_MODULE_DISABLED", detail: "Bir hata oluştu" });
        importState[qm[1]] = "applied";
        const acc = accounts.find((a) => a.id === b.payment_account_id);
        return send(res, 200, { status: "APPLIED", detail: "Fatura giderlere işlendi.", result: { invoice_id: "ex1" },
          ...(b.payment_state === "paid" ? { payment: { status: "recorded", payment: { id: "pp1", amount: "1440.00", currency: "TRY", date: b.payment_date, account_id: b.payment_account_id, account_name: acc ? acc.name : "Hesap", status: "completed" } } } : {}) });
      });
      return;
    }
    if (path === "/parasut/incoming-e-invoices")
      return send(res, 200, { invoices: [
        { id: "in1", invoice_no: "ABC2026000123", sender_name: "Kargo Lojistik A.Ş.", issue_date: "2026-11-09", gross_total: 1840.6, currency: "TRL", import_status: importState.in1 || "none" },
        { id: "in2", invoice_no: "XYZ2026000456", sender_name: "Ambalaj Ltd.", issue_date: "2026-11-07", gross_total: 3275, currency: "TRL", import_status: "applied" },
      ], total: 2, page: 1, per_page: 30 });
    if (path === "/support/tickets" && req.method === "GET") return send(res, 200, { items: tickets, total: tickets.length, page: 1, per_page: 30 });
    if (path === "/support/tickets" && req.method === "POST")
      return readBody((b) => {
        if (String(b.message || "").length < 8) return send(res, 422, { detail: "Mesaj çok kısa" });
        const t = { id: "t" + Date.now(), ticket_code: "DST-" + String(Date.now()).slice(-8), topic: b.topic, subject: b.subject || b.topic, status: "open", last_message_preview: b.message, last_message_at: new Date().toISOString(), messages: [{ id: "m" + Date.now(), sender_role: "user", message: b.message, created_at: new Date().toISOString() }] };
        tickets.unshift(t);
        send(res, 200, { success: true, ticket_id: t.id, ticket_code: t.ticket_code });
      });
    const tMatch = path.match(/^\/support\/tickets\/([^/]+)(\/messages)?$/);
    if (tMatch) {
      const t = tickets.find((x) => x.id === tMatch[1]);
      if (!t) return send(res, 404, { detail: "Talep bulunamadı" });
      if (!tMatch[2]) return send(res, 200, { ticket: t, messages: t.messages });
      return readBody((b) => { t.messages.push({ id: "m" + Date.now(), sender_role: "user", message: b.message, created_at: new Date().toISOString() }); send(res, 200, { success: true }); });
    }
    if (path === "/referrals/config") return send(res, 200, { allowed_plans: ["starter", "growth", "enterprise"], default_plan: "growth" });
    if (path === "/referrals/generate-link" && req.method === "POST")
      return readBody((b) => {
        if (!["starter", "growth", "enterprise"].includes(b.plan)) return send(res, 400, { detail: "Bu abonelik planı davet için aktif değil." });
        send(res, 200, { success: true, invite_url: "https://app.obihub.com/davet/mock" + Date.now() });
      });
    if (path === "/referrals/invite-email" && req.method === "POST")
      return readBody((b) => {
        if (!["starter", "growth", "enterprise"].includes(b.plan)) return send(res, 400, { detail: "Bu abonelik planı davet için aktif değil." });
        send(res, 200, { success: true, message: "Davet gönderildi.", invite_url: "https://app.obihub.com/davet/mock" + Date.now() });
      });
    // /__mode?subDays=5 → bitişe 5 gün (yenileme bilgisi); -1 → süresi dolmuş.
    // Paket kataloğu (paket-yapisi 28 Kas §0.2); fiyat ve founder mobilde okunmaz.
    if (path === "/public/plans") {
      const P = (key, name, sort, m, lim, feats, extra = {}) => ({ key, name, sort_order: sort, monthly_price: m, yearly_price: m * 10, launch_monthly_price: null, launch_yearly_price: null, limits: lim, features: feats.map(([label, included]) => ({ label, included })), ...extra });
      const list = [
        P("starter", "Starter", 10, 690, { max_integrations: 1, max_products: 1000, max_orders_monthly: 500, max_warehouses: 1, website_enabled: false }, [["Pazaryeri siparişleri", true], ["Ön muhasebe", true], ["Web mağaza", false], ["B2B bayi portalı", false]], { description: "Tek kanalla başlayan işletmeler" }),
        P("plus", "Plus", 20, 1490, { max_integrations: 3, max_products: 10000, max_orders_monthly: 3000, max_warehouses: 2, website_enabled: false }, [["Pazaryeri siparişleri", true], ["Ön muhasebe", true], ["Web mağaza", false], ["B2B bayi portalı", false]], { description: "Birkaç kanalda satan işletmeler" }),
        P("pro", "Pro", 30, 3990, { max_integrations: null, max_products: 50000, max_orders_monthly: null, max_warehouses: 5, website_enabled: true }, [["Pazaryeri siparişleri", true], ["Ön muhasebe", true], ["Web mağaza", true], ["B2B bayi portalı", true]], { description: "Büyüyen çok kanallı mağazalar", badge: "En çok tercih edilen", highlight: true }),
        P("premium", "Premium", 40, 15000, { max_integrations: null, max_products: null, max_orders_monthly: null, max_warehouses: null, website_enabled: true }, [["Her şey dahil", true], ["Özel tema", true], ["Öncelikli destek", true]], { description: "Özel tema ve öncelikli destek" }),
        { key: "kurumsal", name: "Kurumsal", visible: false, sort_order: 50 },
      ];
      return send(res, 200, { trial_days: 15, currency: "TRY", packages: list, plans: list, founder: { remaining: 100, premium_remaining: 10 } });
    }
    if (path === "/billing/trial-status") {
      // 13 Kas 2026 sözleşmesi: renewal + usage / limits. subDays=susp → askıda; subOld=1 → eski sunucu (renewal yok).
      const susp = state.subDays === "susp";
      const d = state.subDays != null && state.subDays !== "" && !susp ? Number(state.subDays) : 23;
      const exp = new Date(Date.now() + d * 86400000).toISOString();
      const body = { plan: "pro", is_trial: false, billing_cycle: "monthly", expires_at: exp, days_left: Math.max(0, Math.ceil(d)), subscription_status: susp ? "suspended" : d < 0 ? "expired" : "active" };
      // Paket yapısı (28 Kas): plan_key, plan_features, founder (fiyat/tarih mobilde gösterilmez).
      Object.assign(body, { plan_key: "pro", subscription_plan_legacy: "growth", founder: { cohort_id: "2026-12", tier: "standard", price_lock_until: "2028-12-01T00:00:00+03:00", setup_free: true },
        plan_features: { max_integrations: null, max_orders_monthly: null, max_products: 50000, max_warehouses: 5, max_print_devices: 3, max_pos_registers: 2, max_b2b_dealers: 100, max_b2b_groups: 10,
          order_poll_minutes: 5, ai_daily_enrich: 200, ai_daily_image: 50, obi_daily_chat: 100, max_team: 10, max_api_calls_daily: 50000,
          sms_enabled: true, product_stock_sync_enabled: true, website_enabled: true, b2b_enabled: true, custom_theme_included: false, auto_officialize: true } });
      if (state.subOld !== "1") {
        Object.assign(body, {
          renewal: { kind: "subscription", phase: susp ? "suspended" : d < 0 ? "expired" : d <= 14 ? "window" : "none", can_renew: !susp, window_days: 14, days_left: Math.max(0, Math.floor(d)), expires_at: exp },
          usage: { integrations: 3, products: 4100, orders_monthly: 212 },
          limits: { integrations: 5, products: 5000, orders_monthly: 3000 },
        });
        // D2-C sonraki dönem paketi: /__mode?nextPlan=1 (ödenmemiş, limit fazlası) | paid (ödendi)
        if (state.nextPlan === "1" || state.nextPlan === "paid") body.next_plan = { plan_key: "starter", billing_cycle: "monthly", paid: state.nextPlan === "paid", effective_at: exp, selected_at: new Date().toISOString(),
          overflow: state.nextPlan === "1" ? [{ key: "products", label: "Ürün", used: 4100, limit: 1000, excess: 3100 }, { key: "integrations", label: "Mağaza bağlantısı", used: 3, limit: 2, excess: 1 }] : [],
          overflow_note: "Limit fazlası verileriniz silinmez; ürünleriniz, siparişleriniz ve bağlantılarınız çalışmaya devam eder. Yeni dönemde limitin altına inene kadar yalnız yeni ekleme yapılamaz. Pazaryeri ve mağaza siparişleri gelmeye devam eder." };
      }
      // Paket yapısı canlı (29 Kas): /__mode?amtReview=1 → ücret incelemesi; /__mode?trialBuy=1 → deneme içinde paket alındı.
      body.amount_review = state.amtReview === "1" ? { required: true, message: "Paket ücretiniz inceleniyor; destek ekibimiz sizinle iletişime geçecek." } : { required: false, message: null };
      body.trial_purchase = null;
      if (state.trialBuy === "1") {
        const trialEnd = new Date(Date.now() + 5 * 86400000).toISOString();
        Object.assign(body, { plan: "trial", is_trial: true, plan_key: "trial", subscription_status: "active", expires_at: trialEnd, days_left: 5,
          renewal: { kind: "trial", phase: "none", can_renew: false, window_days: 14, days_left: 5, expires_at: trialEnd },
          trial_purchase: { plan_key: "starter", billing_cycle: "monthly", starts_at: trialEnd, paid_until: new Date(Date.now() + 36 * 86400000).toISOString(),
            message: "Paketiniz deneme süreniz bittiğinde, 4 Aralık 2026'da başlar." },
          next_plan: { plan_key: "starter", billing_cycle: "monthly", paid: true, effective_at: trialEnd, source: "trial_purchase", start_message: "Paketiniz deneme süreniz bittiğinde, 4 Aralık 2026'da başlar.", overflow: [], overflow_note: "" } });
      }
      return send(res, 200, body);
    }
    if (path === "/usage/summary") return send(res, 200, { limits: { integrations: 5, products: 5000, orders_monthly: 3000 }, usage: { integrations: 3, products: 48, orders_monthly: 212 } });
    return send(res, 200, {});
  })
  .listen(8799, () => console.log("mock api on 8799"));
