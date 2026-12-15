/**
 * Shared helpers untuk stok non-filament (part, kemasan, tools) — "nama item" dan "versi".
 *
 * - Nama item  : nama barang + ukuran/spesifikasi pada satu kategori stok.
 * - Versi item : kombinasi Nama item + Nama Toko + Harga Asli satuan.
 *   Jika nama item sama tetapi toko berbeda atau harga asli berbeda, baris stok
 *   tersebut menjadi "versi lainnya" yang bisa dipilih saat membuat transaksi
 *   baru, orderan baru, atau di katalog produk.
 */

import {
  isPartStockAsset,
  isPrinterPartStockAsset,
  isProductionPartStockAsset,
  isMechanicPartStockAsset,
  isElectronicPartStockAsset,
  isPackagingStockAsset,
  type FlowAssetItem,
} from "./order-parts";

export interface AssetStockRow extends FlowAssetItem {
  condition?: string | null;
  initialQuantity?: number | null;
  productLink?: string | null;
  storeName?: string | null;
}

export interface AssetStockVersion {
  key: string;
  nameKey: string;
  name: string;
  size: string | null;
  storeName: string | null;
  unitPrice: number;
  totalQty: number;
  assets: AssetStockRow[];
  versionIndex: number;
  versionCount: number;
}

export interface AssetStockItem {
  nameKey: string;
  name: string;
  size: string | null;
  displayName: string;
  totalQty: number;
  versions: AssetStockVersion[];
}

export interface AssetVersionInfo {
  versionIndex: number;
  versionCount: number;
  storeName: string | null;
  unitPrice: number;
  totalQty: number;
}

export const ASSET_STOCK_TX_CATEGORIES = [
  "printer_part",
  "production_part",
  "mechanic_part",
  "electronic_part",
  "component_part",
  "packaging",
  "tools",
] as const;

export const ASSET_STOCK_CATEGORY_LABELS: Record<string, string> = {
  printer_part: "3D Printer Part",
  production_part: "Production Part",
  mechanic_part: "Mechanic Part",
  electronic_part: "Electronic Part",
  component_part: "Part Komponen Produk",
  packaging: "Kemasan",
  tools: "Alat & Perkakas",
};

function norm(value: string | null | undefined): string {
  return (value || "").trim().toLowerCase().replace(/\s+/g, " ");
}

/** Normalisasi kategori transaksi/asset menjadi kanonik untuk pengelompokan stok. */
export function normalizeStockTxCategory(category?: string | null): string {
  const c = (category || "").toLowerCase();
  if (c === "parts" || c === "part" || c === "printer_part" || c === "printer_parts") {
    return "printer_part";
  }
  if (
    c === "production_part" ||
    c === "production_parts" ||
    c === "production" ||
    c === "production_stuff"
  ) {
    return "production_part";
  }
  if (c === "mechanic_part" || c === "mechanic_parts") return "mechanic_part";
  if (c === "electronic_part" || c === "electronic_parts") return "electronic_part";
  if (c === "component_part" || c === "component_parts") return "component_part";
  if (c === "packaging" || c === "packing") return "packaging";
  if (c === "tools" || c === "tool") return "tools";
  return c || "other";
}

/** Kategori kanonik dari satu baris asset stok (termasuk kategori lama "part"/"parts"). */
export function getAssetTxCategory(asset: AssetStockRow): string {
  const c = (asset.category || "").toLowerCase();
  if (isPackagingStockAsset(asset)) return "packaging";
  if (isPrinterPartStockAsset(asset)) return "printer_part";
  if (isProductionPartStockAsset(asset)) return "production_part";
  if (isMechanicPartStockAsset(asset)) return "mechanic_part";
  if (isElectronicPartStockAsset(asset)) return "electronic_part";
  if (isPartStockAsset(asset)) return "component_part";
  if (c === "tool" || c === "tools") return "tools";
  return c || "other";
}

export function isAssetStockTxCategory(category?: string | null): boolean {
  return (ASSET_STOCK_TX_CATEGORIES as readonly string[]).includes(
    normalizeStockTxCategory(category)
  );
}

/** Key "nama item" = nama + ukuran/spesifikasi (dinormalisasi). */
export function assetStockNameKey(
  name: string | null | undefined,
  size?: string | null
): string {
  return `${norm(name)}|${norm(size)}`;
}

export function assetStockDisplayName(
  name: string | null | undefined,
  size?: string | null
): string {
  const n = (name || "").trim();
  const s = (size || "").trim();
  return s ? `${n} (${s})` : n;
}

/** Key "versi item" = nama item + toko + harga asli satuan. */
export function assetVersionKey(input: {
  name?: string | null;
  size?: string | null;
  storeName?: string | null;
  unitPrice?: number | null;
}): string {
  const nameKey = assetStockNameKey(input.name, input.size);
  const store = norm(input.storeName);
  const unitPrice = Math.round(Number(input.unitPrice) || 0);
  return `${nameKey}|${store}|${unitPrice}`;
}

function timeOf(asset: AssetStockRow): number {
  const d = new Date(asset.purchaseDate || asset.createdAt || 0).getTime();
  return Number.isFinite(d) ? d : 0;
}

/**
 * Kelompokkan baris asset pada satu kategori transaksi menjadi item → versi.
 * Versi diurutkan berdasarkan harga asli lalu nama toko; index 1-based.
 */
export function groupAssetStock(
  assets: AssetStockRow[],
  txCategory?: string | null
): AssetStockItem[] {
  const targetCat = txCategory ? normalizeStockTxCategory(txCategory) : null;
  const scoped = targetCat
    ? assets.filter((a) => getAssetTxCategory(a) === targetCat)
    : assets;

  const itemMap = new Map<string, AssetStockItem>();
  const versionMap = new Map<string, AssetStockVersion>();

  const sorted = [...scoped].sort((a, b) => timeOf(a) - timeOf(b));

  for (const asset of sorted) {
    const nameKey = assetStockNameKey(asset.name, asset.size);
    const unitPrice = Math.round(Number(asset.price) || 0);
    const storeName = (asset.storeName || "").trim() || null;
    const versionKey = assetVersionKey({
      name: asset.name,
      size: asset.size,
      storeName,
      unitPrice,
    });

    if (!itemMap.has(nameKey)) {
      itemMap.set(nameKey, {
        nameKey,
        name: (asset.name || "").trim(),
        size: (asset.size || "").trim() || null,
        displayName: assetStockDisplayName(asset.name, asset.size),
        totalQty: 0,
        versions: [],
      });
    }
    const item = itemMap.get(nameKey)!;

    if (!versionMap.has(versionKey)) {
      const version: AssetStockVersion = {
        key: versionKey,
        nameKey,
        name: item.name,
        size: item.size,
        storeName,
        unitPrice,
        totalQty: 0,
        assets: [],
        versionIndex: 1,
        versionCount: 1,
      };
      versionMap.set(versionKey, version);
      item.versions.push(version);
    }

    const version = versionMap.get(versionKey)!;
    version.totalQty += Number(asset.quantity) || 0;
    version.assets.push(asset);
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
      item.totalQty += v.totalQty;
    });
  }

  items.sort((a, b) => {
    if (b.totalQty !== a.totalQty) return b.totalQty - a.totalQty;
    return a.displayName.localeCompare(b.displayName);
  });

  return items;
}

/** Kelompokkan semua asset stok per kategori transaksi kanonik. */
export function groupAssetStockByCategory(
  assets: AssetStockRow[]
): Map<string, AssetStockItem[]> {
  const byCat = new Map<string, AssetStockRow[]>();
  for (const a of assets) {
    const cat = getAssetTxCategory(a);
    if (!byCat.has(cat)) byCat.set(cat, []);
    byCat.get(cat)!.push(a);
  }
  const result = new Map<string, AssetStockItem[]>();
  for (const [cat, rows] of byCat.entries()) {
    result.set(cat, groupAssetStock(rows, cat));
  }
  return result;
}

/** Peta assetId → info versi (index/count/toko/harga asli) untuk label di list stok & dropdown. */
export function buildAssetVersionInfoMap(
  assets: AssetStockRow[]
): Map<string, AssetVersionInfo> {
  const map = new Map<string, AssetVersionInfo>();
  const grouped = groupAssetStockByCategory(assets);
  for (const items of grouped.values()) {
    for (const item of items) {
      for (const version of item.versions) {
        for (const asset of version.assets) {
          map.set(asset.id, {
            versionIndex: version.versionIndex,
            versionCount: version.versionCount,
            storeName: version.storeName,
            unitPrice: version.unitPrice,
            totalQty: version.totalQty,
          });
        }
      }
    }
  }
  return map;
}

/** Label versi singkat untuk dropdown pilihan stok: " • Versi 2/3 · Toko A". */
export function formatAssetVersionShort(
  info?: AssetVersionInfo | null
): string {
  if (!info || info.versionCount <= 1) return "";
  return ` • Versi ${info.versionIndex}/${info.versionCount}${
    info.storeName ? ` · ${info.storeName}` : ""
  }`;
}

/** Label singkat versi: "Versi 2/3 · Toko A · Rp 5.000". */
export function formatAssetVersionTag(
  info?: AssetVersionInfo | null
): string {
  if (!info) return "";
  const parts: string[] = [];
  if (info.versionCount > 1) {
    parts.push(`Versi ${info.versionIndex}/${info.versionCount}`);
  }
  parts.push(info.storeName || "Tanpa toko");
  parts.push(`Rp ${Math.round(info.unitPrice).toLocaleString("id-ID")}`);
  return parts.join(" · ");
}
