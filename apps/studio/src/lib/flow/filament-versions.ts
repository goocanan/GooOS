/**
 * Shared helpers to identify filament stock "item names" and their "versions".
 *
 * - Nama item  : Brand + Material + Warna (contoh: "Sunlu PLA+ 2.0 BLACK")
 * - Versi item : kombinasi Nama item + Nama Toko + Harga Asli per spul.
 *   Jika nama item sama tetapi toko berbeda atau harga asli berbeda, spul
 *   tersebut menjadi "versi lainnya" di daftar stok.
 */

export interface FilamentStockSpool {
  id: string;
  sku?: string | null;
  brand: string;
  materialType: string;
  color: string;
  colorHex?: string | null;
  storeName?: string | null;
  pricePerGram?: number | null;
  initialWeight?: number | null;
  currentWeight?: number | null;
  purchaseDate?: string | Date | null;
  createdAt?: string | Date | null;
  transactionId?: string | null;
}

export interface FilamentStockVersion {
  key: string;
  nameKey: string;
  name: string;
  brand: string;
  materialType: string;
  color: string;
  colorHex: string | null;
  storeName: string | null;
  unitPrice: number;
  pricePerGram: number;
  spoolCount: number;
  totalCurrentWeight: number;
  totalInitialWeight: number;
  spools: FilamentStockSpool[];
  versionIndex: number;
  versionCount: number;
}

export interface FilamentStockItem {
  nameKey: string;
  name: string;
  brand: string;
  materialType: string;
  color: string;
  colorHex: string | null;
  totalSpools: number;
  totalCurrentWeight: number;
  totalInitialWeight: number;
  versions: FilamentStockVersion[];
}

function norm(value: string | null | undefined): string {
  return (value || "").trim().toLowerCase().replace(/\s+/g, " ");
}

export function filamentItemName(
  brand: string | null | undefined,
  materialType: string | null | undefined,
  color: string | null | undefined
): string {
  return [brand, materialType, color]
    .map((v) => (v || "").trim())
    .filter(Boolean)
    .join(" ");
}

export function filamentNameKey(
  brand: string | null | undefined,
  materialType: string | null | undefined,
  color: string | null | undefined
): string {
  return [norm(brand), norm(materialType), norm(color)].join("|");
}

export function normalizeStoreName(storeName: string | null | undefined): string {
  return (storeName || "").trim();
}

/** Harga asli per spul = pricePerGram × initialWeight (dibulatkan ke Rupiah). */
export function getSpoolUnitPrice(spool: {
  pricePerGram?: number | null;
  initialWeight?: number | null;
}): number {
  const ppg = Number(spool.pricePerGram) || 0;
  const weight = Number(spool.initialWeight) || 1000;
  return Math.round(ppg * weight);
}

/** Harga per gram versi (dibulatkan agar stabil untuk pencocokan versi). */
export function getSpoolPricePerGram(spool: {
  pricePerGram?: number | null;
  initialWeight?: number | null;
}): number {
  const unitPrice = getSpoolUnitPrice(spool);
  const weight = Number(spool.initialWeight) || 1000;
  return weight > 0 ? Math.round((unitPrice / weight) * 10000) / 10000 : 0;
}

export function filamentVersionKey(input: {
  brand?: string | null;
  materialType?: string | null;
  color?: string | null;
  storeName?: string | null;
  pricePerGram?: number | null;
  initialWeight?: number | null;
  unitPrice?: number | null;
}): string {
  const nameKey = filamentNameKey(input.brand, input.materialType, input.color);
  const store = norm(input.storeName);
  const unitPrice =
    input.unitPrice !== undefined && input.unitPrice !== null
      ? Math.round(Number(input.unitPrice) || 0)
      : getSpoolUnitPrice({
          pricePerGram: input.pricePerGram,
          initialWeight: input.initialWeight,
        });
  return `${nameKey}|${store}|${unitPrice}`;
}

function timeOf(spool: FilamentStockSpool): number {
  const d = new Date(spool.purchaseDate || spool.createdAt || 0).getTime();
  return Number.isFinite(d) ? d : 0;
}

/**
 * Groups flat spool rows into item names → versions (toko + harga asli).
 * Versions sorted by unit price then store name; index 1-based.
 */
export function groupFilamentStock(
  spools: FilamentStockSpool[]
): FilamentStockItem[] {
  const itemMap = new Map<string, FilamentStockItem>();
  const versionMap = new Map<string, FilamentStockVersion>();

  const sorted = [...spools].sort((a, b) => timeOf(a) - timeOf(b));

  for (const spool of sorted) {
    const nameKey = filamentNameKey(spool.brand, spool.materialType, spool.color);
    const unitPrice = getSpoolUnitPrice(spool);
    const pricePerGram = getSpoolPricePerGram(spool);
    const storeName = normalizeStoreName(spool.storeName) || null;
    const versionKey = filamentVersionKey({
      brand: spool.brand,
      materialType: spool.materialType,
      color: spool.color,
      storeName,
      unitPrice,
    });

    if (!itemMap.has(nameKey)) {
      itemMap.set(nameKey, {
        nameKey,
        name: filamentItemName(spool.brand, spool.materialType, spool.color),
        brand: spool.brand,
        materialType: spool.materialType,
        color: spool.color,
        colorHex: spool.colorHex || null,
        totalSpools: 0,
        totalCurrentWeight: 0,
        totalInitialWeight: 0,
        versions: [],
      });
    }
    const item = itemMap.get(nameKey)!;
    if (!item.colorHex && spool.colorHex) item.colorHex = spool.colorHex;

    if (!versionMap.has(versionKey)) {
      const version: FilamentStockVersion = {
        key: versionKey,
        nameKey,
        name: item.name,
        brand: item.brand,
        materialType: item.materialType,
        color: item.color,
        colorHex: spool.colorHex || item.colorHex || null,
        storeName,
        unitPrice,
        pricePerGram,
        spoolCount: 0,
        totalCurrentWeight: 0,
        totalInitialWeight: 0,
        spools: [],
        versionIndex: 1,
        versionCount: 1,
      };
      versionMap.set(versionKey, version);
      item.versions.push(version);
    }

    const version = versionMap.get(versionKey)!;
    version.spoolCount += 1;
    version.totalCurrentWeight += Number(spool.currentWeight) || 0;
    version.totalInitialWeight += Number(spool.initialWeight) || 1000;
    version.spools.push(spool);
    if (!version.colorHex && spool.colorHex) version.colorHex = spool.colorHex;
  }

  const items = Array.from(itemMap.values());

  for (const item of items) {
    item.versions.sort((a, b) => {
      if (a.unitPrice !== b.unitPrice) return a.unitPrice - b.unitPrice;
      return (a.storeName || "").localeCompare(b.storeName || "");
    });
    item.versions.forEach((v, idx) => {
      v.versionIndex = idx + 1;
      v.versionCount = item.versions.length;
      item.totalSpools += v.spoolCount;
      item.totalCurrentWeight += v.totalCurrentWeight;
      item.totalInitialWeight += v.totalInitialWeight;
    });
  }

  items.sort((a, b) => {
    if (b.totalSpools !== a.totalSpools) return b.totalSpools - a.totalSpools;
    return a.name.localeCompare(b.name);
  });

  return items;
}

/** Cari versi yang persis cocok (nama + toko + harga asli) dari daftar item terkelompok. */
export function findMatchingStockVersion(
  items: FilamentStockItem[],
  candidate: {
    brand?: string | null;
    materialType?: string | null;
    color?: string | null;
    storeName?: string | null;
    unitPrice?: number | null;
  }
): { item: FilamentStockItem; version: FilamentStockVersion } | null {
  const nameKey = filamentNameKey(
    candidate.brand,
    candidate.materialType,
    candidate.color
  );
  const item = items.find((i) => i.nameKey === nameKey);
  if (!item) return null;
  const key = filamentVersionKey({
    brand: candidate.brand,
    materialType: candidate.materialType,
    color: candidate.color,
    storeName: candidate.storeName,
    unitPrice: candidate.unitPrice,
  });
  const version = item.versions.find((v) => v.key === key);
  return version ? { item, version } : null;
}
