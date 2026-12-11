// Ürün varyantları (T-0139; sunucu T-0056, docs/pm/urun-varyant-modeli.md). Saf modül; birim testi dev/test-variants.mjs.
// Her varyant kendi ürün kartıdır; kartlar bir ana ürüne (product_groups) bağlanır ve öznitelik taşır. Stok/fiyat/barkod kartta kalır;
// ana ürünün stoğu varyantların toplamıdır (yalnız gösterim, sunucu hesaplar). Hata gövdesi {code, detail} (Türkçe).

export type VariantAttr = { name: string; value: string };
export type Axis = { name: string; values: string[] };

export type GroupRow = {
  kind: "group";
  id: string;
  name: string;
  modelCode: string;
  variantCount: number;
  stockTotal: number;
  priceMin: number | null;
  priceMax: number | null;
  // Arama/arşiv süzgeci varken eşleşen varyantlar (yoksa null).
  filteredCount: number | null;
  filteredStock: number | null;
};
export type VariantProduct = {
  id: string;
  name: string;
  displayName: string;
  sku: string;
  barcode: string;
  stock: number;
  price: number;
  imageUrl: string;
  attributes: VariantAttr[];
  label: string;
  groupId: string | null;
};
export type CatalogRow = GroupRow | { kind: "product"; product: VariantProduct };
export type GroupInfo = Omit<GroupRow, "kind" | "filteredCount" | "filteredStock"> & { axes: Axis[] };

const MAX_AXES = 3;
export const MAX_GENERATE = 200;

const TR_FOLD: Record<string, string> = { İ: "i", I: "i", ı: "i", Ş: "s", ş: "s", Ğ: "g", ğ: "g", Ü: "u", ü: "u", Ö: "o", ö: "o", Ç: "c", ç: "c" };
// Sunucu catalog_item.fold_text ile aynı: Türkçe harfler katlanır, küçük harf, aksan yok, boşluk tek.
export function fold(v: unknown): string {
  const s = String(v ?? "").replace(/[İIıŞşĞğÜüÖöÇç]/g, (c) => TR_FOLD[c] || c).toLowerCase();
  return s.normalize("NFKD").replace(/[̀-ͯ]/g, "").split(/\s+/).filter(Boolean).join(" ");
}

const text = (v: unknown) => (v === null || v === undefined ? "" : String(v).trim());
const num = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const numOrNull = (v: unknown) => (v === null || v === undefined || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));

export function attrsOf(raw: unknown): VariantAttr[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((a) => a && typeof a === "object")
    .map((a: any) => ({ name: text(a.name), value: text(a.value) }))
    .filter((a) => a.name && a.value);
}

export function variantLabel(attrs: unknown): string {
  return attrsOf(attrs).map((a) => a.value).join(" / ");
}

// Sunucu product_groups.display_name kuralı: "Ana ürün — Kırmızı / M"; ad tüm değerleri zaten içeriyorsa yalnız ad.
export function displayName(p: { name?: unknown; display_name?: unknown; variant_attributes?: unknown } | null | undefined): string {
  const server = text(p?.display_name);
  if (server) return server;
  const base = text(p?.name);
  const values = attrsOf(p?.variant_attributes).map((a) => a.value);
  if (!values.length || values.every((v) => fold(base).includes(fold(v)))) return base;
  return `${base} — ${values.join(" / ")}`;
}

export function variantProduct(p: any): VariantProduct {
  const attributes = attrsOf(p?.variant_attributes);
  const img = text(p?.image_url) || (Array.isArray(p?.images) ? text(p.images[0]) : "");
  return {
    id: text(p?.id),
    name: text(p?.name) || "Ürün",
    displayName: displayName(p) || "Ürün",
    sku: text(p?.sku),
    barcode: text(p?.barcode),
    stock: num(p?.stock),
    price: num(p?.price),
    imageUrl: /^https?:\/\//i.test(img) ? img : "",
    attributes,
    label: text(p?.variant_label) || variantLabel(attributes),
    groupId: text(p?.group_id) || null,
  };
}

function groupRow(g: any): GroupRow {
  return {
    kind: "group",
    id: text(g?.id),
    name: text(g?.name) || "Ana ürün",
    modelCode: text(g?.model_code),
    variantCount: num(g?.variant_count),
    stockTotal: num(g?.stock_total),
    priceMin: numOrNull(g?.price_min),
    priceMax: numOrNull(g?.price_max),
    filteredCount: numOrNull(g?.filtered_variant_count),
    filteredStock: numOrNull(g?.filtered_stock_total),
  };
}

export function catalogRows(res: any): CatalogRow[] {
  const items = Array.isArray(res?.items) ? res.items : [];
  const out: CatalogRow[] = [];
  for (const it of items) {
    if (it?.kind === "group" && text(it.id)) out.push(groupRow(it));
    else if (it?.kind === "product" && it.product && text(it.product.id)) out.push({ kind: "product", product: variantProduct(it.product) });
  }
  return out;
}

export function groupStockText(g: Pick<GroupRow, "variantCount" | "stockTotal" | "filteredCount" | "filteredStock">): string {
  if (g.filteredCount !== null && g.filteredCount !== undefined)
    return `${g.filteredCount}/${g.variantCount} varyant · ${g.filteredStock ?? 0} adet`;
  return `${g.variantCount} varyant · ${g.stockTotal} adet`;
}

export function priceRange(min: number | null, max: number | null, fmt: (n: number) => string): string {
  if (min === null && max === null) return "";
  const a = min ?? max!;
  const b = max ?? min!;
  return a === b ? fmt(a) : `${fmt(a)} – ${fmt(b)}`;
}

function axesOf(raw: unknown): Axis[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((a: any) => ({ name: text(a?.name), values: Array.isArray(a?.values) ? a.values.map(text).filter(Boolean) : [] }))
    .filter((a) => a.name);
}

export function groupDetail(res: any): { group: GroupInfo; variants: VariantProduct[] } {
  const g = groupRow(res?.group);
  const { kind: _k, filteredCount: _f, filteredStock: _s, ...rest } = g;
  const variants = (Array.isArray(res?.variants) ? res.variants : []).map(variantProduct).filter((v: VariantProduct) => v.id);
  return { group: { ...rest, axes: axesOf(res?.group?.axes) }, variants };
}

// ── varyant seçimi (ürün ayrıntısı) ──────────────────────────────────────────────────────────────────
export type Selection = Record<string, string>;

function valueOn(v: VariantProduct, axis: string): string | null {
  const hit = v.attributes.find((a) => fold(a.name) === fold(axis));
  return hit ? hit.value : null;
}

export function selectionOf(v: VariantProduct | null | undefined, axes: Axis[]): Selection {
  const out: Selection = {};
  if (!v) return out;
  for (const ax of axes) {
    const val = valueOn(v, ax.name);
    if (val !== null) out[ax.name] = canonical(ax, val);
  }
  return out;
}

// Eksendeki yazım esas alınır ("MAVİ" → "Mavi").
function canonical(ax: Axis, value: string): string {
  return ax.values.find((x) => fold(x) === fold(value)) ?? value;
}

function matches(v: VariantProduct, sel: Selection): boolean {
  return Object.entries(sel).every(([axis, val]) => {
    const got = valueOn(v, axis);
    return got !== null && fold(got) === fold(val);
  });
}

export function findVariant(variants: VariantProduct[], sel: Selection): VariantProduct | null {
  if (!Object.keys(sel).length) return null;
  return variants.find((v) => matches(v, sel)) ?? null;
}

// Her eksenin değerleri; diğer eksenlerdeki seçimle birlikte var olan kart yoksa pasif.
export function axisOptions(axes: Axis[], variants: VariantProduct[], sel: Selection) {
  return axes.map((ax) => {
    const others: Selection = {};
    for (const [k, v] of Object.entries(sel)) if (fold(k) !== fold(ax.name)) others[k] = v;
    return {
      name: ax.name,
      values: ax.values.map((value) => ({
        value,
        selected: sel[ax.name] !== undefined && fold(sel[ax.name]) === fold(value),
        available: variants.some((v) => matches(v, { ...others, [ax.name]: value })),
      })),
    };
  });
}

// Bir eksen değiştirilince: tam eşleşme yoksa bu değeri taşıyan ve diğer seçimlerle en çok örtüşen kart.
export function pickVariant(variants: VariantProduct[], sel: Selection, axis: string, value: string): VariantProduct | null {
  const exact = findVariant(variants, { ...sel, [axis]: value });
  if (exact) return exact;
  let best: VariantProduct | null = null;
  let score = -1;
  for (const v of variants) {
    if (!matches(v, { [axis]: value })) continue;
    const s = Object.entries(sel).filter(([k, x]) => k !== axis && matches(v, { [k]: x })).length;
    if (s > score) {
      best = v;
      score = s;
    }
  }
  return best;
}

// ── öznitelikler ─────────────────────────────────────────────────────────────────────────────────
const ATTR_ERROR = "Varyant özellikleri geçersiz: her özelliğin adı ve değeri olmalı, en çok 3 özellik, aynı ad iki kez yazılamaz.";

export function cleanAttributes(rows: { name: string; value: string }[]): { ok: true; attributes: VariantAttr[] } | { ok: false; error: string } {
  const out: VariantAttr[] = [];
  const seen = new Set<string>();
  for (const r of rows) {
    const name = text(r?.name);
    const value = text(r?.value);
    if (!name && !value) continue;
    if (!name || !value || name.length > 40 || value.length > 60 || seen.has(fold(name))) return { ok: false, error: ATTR_ERROR };
    seen.add(fold(name));
    out.push({ name, value });
  }
  if (out.length > MAX_AXES) return { ok: false, error: ATTR_ERROR };
  return { ok: true, attributes: out };
}

// Excel ile aynı yazım: "Renk: Kırmızı; Beden: M".
export function parseAttributes(raw: string) {
  const parts = String(raw || "").split(";").map((s) => s.trim()).filter(Boolean);
  const rows: { name: string; value: string }[] = [];
  for (const p of parts) {
    const i = p.indexOf(":");
    if (i <= 0) return { ok: false as const, error: ATTR_ERROR };
    rows.push({ name: p.slice(0, i), value: p.slice(i + 1) });
  }
  return cleanAttributes(rows);
}

export function attributesText(attrs: VariantAttr[]): string {
  return attrs.map((a) => `${a.name}: ${a.value}`).join("; ");
}

// ── matris (varyantlı ürün oluştur) ──────────────────────────────────────────────────────────────────
export function axisValues(raw: string): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const part of String(raw || "").split(",")) {
    const v = part.trim();
    if (!v || seen.has(fold(v))) continue;
    seen.add(fold(v));
    out.push(v);
  }
  return out;
}

export function matrixRows(axes: Axis[]): VariantAttr[][] {
  const used = axes.filter((a) => text(a.name) && a.values.length).slice(0, MAX_AXES);
  if (!used.length) return [];
  let rows: VariantAttr[][] = [[]];
  for (const ax of used) {
    const next: VariantAttr[][] = [];
    for (const r of rows) for (const v of ax.values) next.push([...r, { name: text(ax.name), value: v }]);
    rows = next;
  }
  return rows;
}

export type MatrixLine = { attributes: VariantAttr[]; sku: string; barcode: string; stock: string };

export function matrixProblem(f: { name: string; vatRate: string; axes: Axis[]; rows: MatrixLine[] }): string | null {
  if (!text(f.name)) return "Ana ürün adını yazın.";
  if (!text(f.vatRate)) return "KDV oranını seçin.";
  if (!f.rows.length) return "En az bir özellik ve değer yazın.";
  if (f.rows.length > MAX_GENERATE) return `Bir seferde en çok ${MAX_GENERATE} varyant oluşturulabilir.`;
  const names = new Set<string>();
  for (const a of f.axes) {
    if (!text(a.name)) continue;
    if (names.has(fold(a.name))) return "Aynı özellik adı iki kez yazılamaz.";
    names.add(fold(a.name));
  }
  const seenBc = new Set<string>();
  const seenSku = new Set<string>();
  for (const r of f.rows) {
    const bc = text(r.barcode);
    const sku = text(r.sku);
    if (bc && seenBc.has(bc)) return "Aynı barkod iki varyantta yazılamaz.";
    if (sku && seenSku.has(sku)) return "Aynı stok kodu (SKU) iki varyantta yazılamaz.";
    if (bc) seenBc.add(bc);
    if (sku) seenSku.add(sku);
    if (text(r.stock) && !/^\d+$/.test(text(r.stock))) return "Başlangıç stoğu tam sayı olmalı.";
  }
  return null;
}

const moneyText = (raw: string) => {
  const s = text(raw).replace(/\s/g, "");
  if (!s) return "";
  const norm = s.includes(",") ? s.replace(/\./g, "").replace(",", ".") : s;
  const n = Number(norm);
  return Number.isFinite(n) && n >= 0 ? n.toFixed(2) : "";
};

export function generateBody(common: { vatRate: string; price: string }, rows: MatrixLine[]) {
  const c: Record<string, unknown> = { vat_rate: Number(text(common.vatRate)) };
  const price = moneyText(common.price);
  if (price) c.price = price;
  return {
    common: c,
    variants: rows.map((r) => {
      const v: Record<string, unknown> = { attributes: r.attributes };
      if (text(r.sku)) v.sku = text(r.sku);
      if (text(r.barcode)) v.barcode = text(r.barcode);
      if (/^\d+$/.test(text(r.stock))) v.initial_stock = Number(text(r.stock));
      return v;
    }),
  };
}

export function generateSummary(res: any) {
  const created = Array.isArray(res?.created) ? res.created : [];
  const failed = Array.isArray(res?.failed) ? res.failed : [];
  const warnings = created.reduce((n: number, c: any) => n + (Array.isArray(c?.warnings) ? c.warnings.length : 0), 0);
  const parts = [`${created.length} varyant oluşturuldu.`];
  if (failed.length) parts.push(`${failed.length} varyant oluşturulamadı: ${text(failed[0]?.detail) || "bilgileri kontrol edin"}.`);
  if (warnings) parts.push(`${warnings} uyarı (ör. barkod başka üründe de var).`);
  return { created: created.length, failed: failed.length, text: parts.join(" ") };
}

// ── öneriler ve bağlama ─────────────────────────────────────────────────────────────────────────────
export function suggestionSource(s: any): string {
  if (s?.source === "model_code") return `Kanal model kodu ${text(s.model_code)}`.trim();
  if (s?.source === "woo_parent") return "WooCommerce üst ürün";
  return "Benzer ad";
}

export function acceptSuggestion(s: any, opts: { exclude?: string[]; attributes?: Record<string, VariantAttr[]> } = {}) {
  const skip = new Set(opts.exclude || []);
  const variants = (Array.isArray(s?.products) ? s.products : [])
    .filter((p: any) => p?.id && !skip.has(p.id))
    .map((p: any) => ({ product_id: String(p.id), attributes: opts.attributes?.[p.id] ?? attrsOf(p.attributes) }));
  if (!variants.length) return null;
  if (s?.target_group_id) return { path: `/product-groups/${encodeURIComponent(s.target_group_id)}/link`, body: { items: variants } };
  const body: Record<string, unknown> = { name: text(s?.name) || "Ana ürün" };
  if (text(s?.model_code)) body.model_code = text(s.model_code);
  body.variants = variants;
  return { path: "/product-groups", body };
}

export function linkRequest(o: { groupId?: string; newName?: string; productId: string; attributes: VariantAttr[]; move?: boolean }) {
  const item = { product_id: o.productId, attributes: o.attributes };
  if (o.groupId) {
    const body: Record<string, unknown> = { items: [item] };
    if (o.move) body.move = true;
    return { path: `/product-groups/${encodeURIComponent(o.groupId)}/link`, body };
  }
  const name = text(o.newName);
  if (!name) return null;
  return { path: "/product-groups", body: { name, variants: [item] } };
}

export function variantError(e: any): { text: string; needsMove: boolean } {
  const code = text(e?.code);
  // Paket kapısı: nötr metin (App Store 3.1.1; src/store-safe.ts ile aynı).
  if (code === "PLAN_LIMIT_REACHED" || e?.status === 402)
    return { text: "Bu işlem şu an kullanılamıyor.", needsMove: false };
  return { text: text(e?.message) || "İşlem tamamlanamadı. Tekrar deneyin.", needsMove: code === "VARIANT_IN_OTHER_GROUP" };
}

// Sunucu product_groups.variant_key ile aynı: "beden=m|renk=kirmizi".
export function variantKey(attrs: VariantAttr[]): string {
  return attrs.map((a) => `${fold(a.name)}=${fold(a.value)}`).sort().join("|");
}

// Var olan ana ürüne varyant eklerken zaten kartı olan birleşimler matristen çıkarılır.
export function newCombinations(rows: VariantAttr[][], existing: { attributes: VariantAttr[] }[]): VariantAttr[][] {
  const taken = new Set(existing.map((v) => variantKey(v.attributes)));
  return rows.filter((r) => !taken.has(variantKey(r)));
}
