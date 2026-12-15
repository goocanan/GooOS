"use client";

import { useMemo } from "react";
import {
  Plus,
  Trash2,
  Layers,
  Cpu,
  Box,
  Boxes,
  Package,
  Printer,
  Truck,
  Tag,
  Sparkles,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import { FilamentBrandLogo } from "@/components/FilamentBrandLogo";
import { generateSpoolSku } from "@/lib/filament-sku";
import {
  PRINTER_PART_CATEGORIES,
  PACKAGING_CATEGORIES,
  getSubCategoriesForPartOrAsset,
} from "@/lib/flow/order-parts";
import {
  calculateInvoicePricingBreakdown,
  type TransactionInvoiceItemInput,
} from "@/lib/flow/invoice-transactions";
import {
  filamentNameKey,
  filamentVersionKey,
  groupFilamentStock,
  type FilamentStockSpool,
  type FilamentStockVersion,
  type FilamentStockItem,
} from "@/lib/flow/filament-versions";
import {
  ASSET_STOCK_CATEGORY_LABELS,
  assetStockNameKey,
  assetVersionKey,
  groupAssetStockByCategory,
  isAssetStockTxCategory,
  normalizeStockTxCategory,
  type AssetStockItem,
  type AssetStockRow,
  type AssetStockVersion,
} from "@/lib/flow/asset-versions";

export interface InvoiceItemDraft extends TransactionInvoiceItemInput {
  unitPriceInput: string;
  quantityInput: string;
  initialWeightInput: string;
  /** Nama item stok filament yang dipilih (Brand + Material + Warna). */
  stockNameKey?: string;
  /** Versi stok terpilih (Nama + Toko + Harga Asli). */
  stockVersionKey?: string;
}

export function createEmptyInvoiceItem(
  defaultCategory = "filament",
  defaultPrinterId = ""
): InvoiceItemDraft {
  return {
    id:
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `item_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    description: defaultCategory === "filament" ? "eSUN PLA+ Black" : "",
    category: defaultCategory,
    quantity: 1,
    quantityInput: "1",
    unitPrice: 0,
    unitPriceInput: "",
    brand: defaultCategory === "filament" ? "eSUN" : "",
    model: "",
    materialType: "PLA+",
    color: defaultCategory === "filament" ? "Black" : "",
    colorHex: "#1e293b",
    initialWeight: 1000,
    initialWeightInput: "1000",
    size: "",
    productLink: "",
    printerId: defaultPrinterId,
    partCategory:
      defaultCategory === "printer_part"
        ? "bed_sheet"
        : defaultCategory === "production_part"
        ? "filament_accessory"
        : defaultCategory === "mechanic_part"
        ? "fastener_bolt"
        : defaultCategory === "electronic_part"
        ? "microcontroller_pcb"
        : defaultCategory === "component_part"
        ? "Magnet"
        : defaultCategory === "packaging"
        ? "cardboard"
        : "bed_sheet",
    condition: "new",
  };
}

interface ExistingFilamentGroup {
  key: string;
  brand: string;
  materialType: string;
  color: string;
  colorHex: string | null;
  spoolCount: number;
  nextSeq: number;
  nextSku: string;
}

interface InvoiceItemsEditorProps {
  items: InvoiceItemDraft[];
  onChangeItems: (next: InvoiceItemDraft[]) => void;
  shippingCostInput: string;
  onChangeShippingCost: (val: string) => void;
  otherFeeInput: string;
  onChangeOtherFee: (val: string) => void;
  totalPaidInput: string;
  onChangeTotalPaid: (val: string) => void;
  printersList: Array<{ id: string; name: string; model: string }>;
  existingFilamentGroups: ExistingFilamentGroup[];
  inventorySpools?: FilamentStockSpool[];
  /** Stok non-filament (part, kemasan, tools) untuk pilih nama item + versi. */
  assetStock?: AssetStockRow[];
  storeName?: string;
  allAvailableBrands: string[];
  allColors: Array<{ name: string; hex: string }>;
  defaultCategoryForNew?: string;
}

export function InvoiceItemsEditor({
  items,
  onChangeItems,
  shippingCostInput,
  onChangeShippingCost,
  otherFeeInput,
  onChangeOtherFee,
  totalPaidInput,
  onChangeTotalPaid,
  printersList,
  existingFilamentGroups,
  inventorySpools = [],
  assetStock = [],
  storeName = "",
  allAvailableBrands,
  allColors,
  defaultCategoryForNew = "filament",
}: InvoiceItemsEditorProps) {
  const stockItems = useMemo(
    () => groupFilamentStock(inventorySpools),
    [inventorySpools]
  );
  const assetStockByCategory = useMemo(
    () => groupAssetStockByCategory(assetStock),
    [assetStock]
  );
  const normalizedInputs: TransactionInvoiceItemInput[] = useMemo(
    () =>
      items.map((it) => ({
        ...it,
        quantity: Math.max(1, parseInt(it.quantityInput, 10) || 1),
        unitPrice: Math.max(0, parseFloat(it.unitPriceInput) || 0),
        initialWeight: Math.max(1, parseFloat(it.initialWeightInput) || 1000),
      })),
    [items]
  );

  const effectiveTotalPaid =
    totalPaidInput.trim() === ""
      ? normalizedInputs.reduce((acc, it) => acc + it.unitPrice * it.quantity, 0) +
        Math.max(0, parseFloat(shippingCostInput) || 0) +
        Math.max(0, parseFloat(otherFeeInput) || 0)
      : Math.max(0, parseFloat(totalPaidInput) || 0);

  const breakdown = useMemo(
    () =>
      calculateInvoicePricingBreakdown(
        normalizedInputs,
        shippingCostInput,
        effectiveTotalPaid,
        otherFeeInput
      ),
    [normalizedInputs, shippingCostInput, effectiveTotalPaid, otherFeeInput]
  );

  const updateItem = (idx: number, patch: Partial<InvoiceItemDraft>) => {
    onChangeItems(
      items.map((item, i) => {
        if (i !== idx) return item;
        const next = { ...item, ...patch };
        // Auto-sync filament description when editing brand/material/color and description matches old pattern
        if (
          next.category === "filament" &&
          (patch.brand !== undefined ||
            patch.materialType !== undefined ||
            patch.color !== undefined) &&
          patch.description === undefined
        ) {
          const autoDesc = [next.brand, next.materialType, next.color]
            .filter(Boolean)
            .join(" ");
          if (autoDesc) next.description = autoDesc;
        }
        return next;
      })
    );
  };

  const applyStockVersion = (
    idx: number,
    stockItem: FilamentStockItem,
    version: FilamentStockVersion
  ) => {
    updateItem(idx, {
      brand: stockItem.brand,
      materialType: stockItem.materialType,
      color: stockItem.color,
      colorHex: version.colorHex || stockItem.colorHex || "#3b82f6",
      unitPriceInput: String(version.unitPrice),
      description: stockItem.name,
      stockNameKey: stockItem.nameKey,
      stockVersionKey: version.key,
    });
  };

  const applyAssetVersion = (
    idx: number,
    assetItem: AssetStockItem,
    version: AssetStockVersion
  ) => {
    updateItem(idx, {
      description: assetItem.name,
      size: assetItem.size || "",
      unitPriceInput: String(version.unitPrice),
      stockNameKey: assetItem.nameKey,
      stockVersionKey: version.key,
    });
  };

  const handleCategoryChange = (idx: number, nextCat: string) => {
    const item = items[idx]!;
    const subOpts = getSubCategoriesForPartOrAsset(nextCat);
    const defaultPartCat = subOpts.some((c) => c.value === item.partCategory)
      ? item.partCategory
      : subOpts[0]?.value || "";

    updateItem(idx, {
      category: nextCat,
      partCategory: defaultPartCat,
      printerId:
        nextCat === "printer_part"
          ? item.printerId || printersList[0]?.id || ""
          : item.printerId,
    });
  };

  const removeItem = (idx: number) => {
    if (items.length <= 1) return;
    onChangeItems(items.filter((_, i) => i !== idx));
  };

  const addItem = () => {
    onChangeItems([
      ...items,
      createEmptyInvoiceItem(defaultCategoryForNew, printersList[0]?.id || ""),
    ]);
  };

  const equalPerItemPreview =
    items.length > 0 && breakdown.discountTotal > 0
      ? Math.round(breakdown.discountTotal / items.length)
      : 0;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider">
            Daftar Item Dalam 1 Invoice ({items.length} Item)
          </label>
          <p className="text-[10px] text-slate-400">
            Bisa campur beda jenis item (Filament, Part Komponen, Packaging, Printer Part, Tools, dll).
          </p>
        </div>
        <button
          type="button"
          onClick={addItem}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-600/20 hover:bg-rose-600/30 border border-rose-500/40 text-rose-300 text-xs font-bold transition-all cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Tambah Item</span>
        </button>
      </div>

      {/* Item Cards */}
      <div className="space-y-3">
        {items.map((item, idx) => {
          const computed = breakdown.items[idx];
          const isFilament = item.category === "filament";
          const isPrinter = item.category === "printer";
          const isPrinterPart =
            item.category === "printer_part" || item.category === "parts";
          const isGeneralPartWithSub =
            item.category === "component_part" ||
            item.category === "production_part" ||
            item.category === "mechanic_part" ||
            item.category === "electronic_part";
          const isPackaging = item.category === "packaging";

          const matchGrp = isFilament
            ? existingFilamentGroups.find(
                (g) =>
                  g.brand.toLowerCase() === (item.brand || "").toLowerCase().trim() &&
                  g.materialType.toLowerCase() ===
                    (item.materialType || "").toLowerCase().trim() &&
                  g.color.toLowerCase() === (item.color || "").toLowerCase().trim()
              )
            : null;
          const detectedSeq = matchGrp ? matchGrp.nextSeq : 1;
          const detectedSku =
            isFilament && item.brand && item.color
              ? generateSpoolSku(
                  item.brand,
                  item.materialType || "PLA",
                  item.color,
                  detectedSeq
                )
              : "";

          const typedNameKey = isFilament
            ? filamentNameKey(item.brand, item.materialType, item.color)
            : "";
          const stockItem = isFilament
            ? stockItems.find((s) => s.nameKey === item.stockNameKey) ||
              stockItems.find((s) => s.nameKey === typedNameKey) ||
              null
            : null;
          const currentUnitPrice = Math.max(
            0,
            parseFloat(item.unitPriceInput) || 0
          );
          const currentVersionKey = isFilament
            ? filamentVersionKey({
                brand: item.brand,
                materialType: item.materialType,
                color: item.color,
                storeName: storeName || "",
                unitPrice: currentUnitPrice,
              })
            : "";
          const matchedVersion = stockItem
            ? stockItem.versions.find((v) => v.key === currentVersionKey) || null
            : null;
          const assetCat =
            !isFilament &&
            !isPrinter &&
            isAssetStockTxCategory(item.category)
              ? normalizeStockTxCategory(item.category)
              : "";
          const assetItems = assetCat
            ? assetStockByCategory.get(assetCat) || []
            : [];
          const assetItem = assetCat
            ? assetItems.find((a) => a.nameKey === item.stockNameKey) ||
              assetItems.find(
                (a) =>
                  a.nameKey ===
                  assetStockNameKey(item.description, item.size)
              ) ||
              assetItems.find(
                (a) =>
                  a.name.trim().toLowerCase() ===
                  (item.description || "").trim().toLowerCase()
              ) ||
              null
            : null;
          const currentAssetVersionKey = assetCat
            ? assetVersionKey({
                name: item.description,
                size: item.size,
                storeName: storeName || "",
                unitPrice: currentUnitPrice,
              })
            : "";
          const matchedAssetVersion = assetItem
            ? assetItem.versions.find(
                (v) => v.key === currentAssetVersionKey
              ) || null
            : null;
          const itemQty = Math.max(1, parseInt(item.quantityInput, 10) || 1);

          return (
            <div
              key={item.id}
              className="p-3.5 rounded-2xl bg-slate-950/90 border border-slate-800 space-y-3"
            >
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-800/80">
                <div className="flex items-center gap-2">
                  <span className="w-6 h-6 rounded-lg bg-slate-900 border border-slate-700 text-[11px] font-mono font-black text-white flex items-center justify-center">
                    {idx + 1}
                  </span>
                  <span className="text-xs font-bold text-slate-200 truncate max-w-[240px]">
                    {item.description || `Item #${idx + 1}`}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  {computed && (
                    <span className="text-[11px] font-mono font-bold text-slate-300 bg-slate-900 px-2 py-0.5 rounded-lg border border-slate-800">
                      Asli: Rp {Math.round(computed.originalTotal).toLocaleString()}
                    </span>
                  )}
                  {items.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeItem(idx)}
                      className="p-1.5 rounded-lg bg-rose-950/40 hover:bg-rose-900/60 text-rose-400 border border-rose-800/40 cursor-pointer"
                      title="Hapus item ini"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Category + Description */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">
                    Kategori Item
                  </label>
                  <select
                    value={item.category === "parts" ? "printer_part" : item.category}
                    onChange={(e) => handleCategoryChange(idx, e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl bg-slate-900 border border-slate-800 text-white focus:outline-none focus:ring-2 focus:ring-rose-500"
                  >
                    <option value="filament">Filament &amp; Bahan Cetak</option>
                    <option value="printer_part">
                      3D Printer Part (Nozzle, Bed Plate, Hotend, Belt)
                    </option>
                    <option value="production_part">
                      Production Part (Finishing, Jig, Aksesoris Produksi)
                    </option>
                    <option value="mechanic_part">
                      Mechanic Part (Baut, Bearing, Per, Gear, Magnet)
                    </option>
                    <option value="electronic_part">
                      Electronic Part (MCU, Sensor, LED, Motor, Kabel)
                    </option>
                    <option value="component_part">
                      Part Komponen Produk
                    </option>
                    <option value="packaging">
                      Kemasan (Cardboard, Bubblewrap, Mail Wrap)
                    </option>
                    <option value="printer">Printer 3D &amp; Equipment</option>
                    <option value="tools">Alat &amp; Perkakas</option>
                    <option value="other">Pengeluaran Lainnya</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">
                    Nama / Deskripsi Item <span className="text-rose-400">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Contoh: Magnet Neodymium 5x2 / eSUN PLA+ Black"
                    value={item.description}
                    onChange={(e) => updateItem(idx, { description: e.target.value })}
                    className="w-full px-3 py-2 text-xs rounded-xl bg-slate-900 border border-slate-800 text-white focus:outline-none focus:ring-2 focus:ring-rose-500"
                  />
                </div>
              </div>

              {/* Qty + Original Unit Price + Link */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">
                    Harga Asli / Item (Rp) <span className="text-rose-400">*</span>
                  </label>
                  <input
                    type="number"
                    required
                    min="0"
                    placeholder="Contoh: 140000"
                    value={item.unitPriceInput}
                    onChange={(e) =>
                      updateItem(idx, { unitPriceInput: e.target.value })
                    }
                    className="w-full px-3 py-2 text-xs font-mono rounded-xl bg-slate-900 border border-slate-800 text-white focus:outline-none focus:ring-2 focus:ring-rose-500"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">
                    Qty Item
                  </label>
                  <input
                    type="number"
                    required
                    min="1"
                    value={item.quantityInput}
                    onChange={(e) =>
                      updateItem(idx, { quantityInput: e.target.value })
                    }
                    className="w-full px-3 py-2 text-xs font-mono rounded-xl bg-slate-900 border border-slate-800 text-white focus:outline-none focus:ring-2 focus:ring-rose-500"
                  />
                </div>

                <div className="col-span-2 sm:col-span-1">
                  <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">
                    Link Produk (Opsional)
                  </label>
                  <input
                    type="url"
                    placeholder="https://shopee.co.id/..."
                    value={item.productLink || ""}
                    onChange={(e) => updateItem(idx, { productLink: e.target.value })}
                    className="w-full px-3 py-2 text-xs rounded-xl bg-slate-900 border border-slate-800 text-slate-200 focus:outline-none focus:ring-2 focus:ring-rose-500"
                  />
                </div>
              </div>

              {/* Stok Non-Filament: Pilih Nama Item + Versi (Toko / Harga Asli) */}
              {assetCat && (
                <div className="p-3 rounded-xl bg-slate-900/70 border border-sky-500/30 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-sky-400 flex items-center gap-1.5">
                      <Boxes className="w-3.5 h-3.5" />
                      Stok {ASSET_STOCK_CATEGORY_LABELS[assetCat] || assetCat} (
                      {assetItems.length} nama item → qty stok bertambah)
                    </span>
                  </div>

                  {assetItems.length > 0 ? (
                    <div className="space-y-2">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[9px] text-slate-400 font-bold mb-1">
                            Pilih Nama Item dari Stok (
                            {ASSET_STOCK_CATEGORY_LABELS[assetCat] || assetCat})
                          </label>
                          <select
                            value={assetItem?.nameKey || ""}
                            onChange={(e) => {
                              const nextNameKey = e.target.value;
                              if (!nextNameKey) {
                                updateItem(idx, {
                                  stockNameKey: undefined,
                                  stockVersionKey: undefined,
                                });
                                return;
                              }
                              const picked = assetItems.find(
                                (a) => a.nameKey === nextNameKey
                              );
                              if (picked && picked.versions[0]) {
                                applyAssetVersion(idx, picked, picked.versions[0]);
                              }
                            }}
                            className="w-full px-2.5 py-1.5 text-[11px] rounded-lg bg-slate-950 border border-slate-800 text-white"
                          >
                            <option value="">
                              -- Pilih Nama Item yang Sudah Ada di Stok --
                            </option>
                            {assetItems.map((a) => (
                              <option key={a.nameKey} value={a.nameKey}>
                                {a.displayName} — {a.totalQty} unit
                                {a.versions.length > 1
                                  ? ` • ${a.versions.length} versi`
                                  : ""}
                              </option>
                            ))}
                          </select>
                        </div>

                        {assetItem && (
                          <div>
                            <label className="block text-[9px] text-slate-400 font-bold mb-1">
                              Versi Item (Toko &amp; Harga Asli Satuan)
                            </label>
                            <select
                              value={matchedAssetVersion?.key || ""}
                              onChange={(e) => {
                                const nextKey = e.target.value;
                                const picked = assetItem.versions.find(
                                  (v) => v.key === nextKey
                                );
                                if (picked) applyAssetVersion(idx, assetItem, picked);
                                else
                                  updateItem(idx, { stockVersionKey: undefined });
                              }}
                              className="w-full px-2.5 py-1.5 text-[11px] rounded-lg bg-slate-950 border border-slate-800 text-white"
                            >
                              <option value="">
                                — Versi Baru (toko / harga asli berbeda) —
                              </option>
                              {assetItem.versions.map((v) => (
                                <option key={v.key} value={v.key}>
                                  Versi {v.versionIndex}/{v.versionCount}:{" "}
                                  {v.storeName || "Tanpa toko"} • Rp{" "}
                                  {v.unitPrice.toLocaleString("id-ID")}/unit (
                                  {v.totalQty} unit)
                                </option>
                              ))}
                            </select>
                          </div>
                        )}
                      </div>

                      {matchedAssetVersion ? (
                        <div className="flex items-start gap-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-950/40 border border-emerald-700/40 text-[10px] text-emerald-300">
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          <span>
                            Qty stok bertambah: {matchedAssetVersion.totalQty} unit
                            →{" "}
                            <strong>
                              {matchedAssetVersion.totalQty + itemQty} unit
                            </strong>{" "}
                            (versi {matchedAssetVersion.versionIndex}/
                            {matchedAssetVersion.versionCount}
                            {matchedAssetVersion.storeName
                              ? ` • ${matchedAssetVersion.storeName}`
                              : ""}{" "}
                            • Rp{" "}
                            {matchedAssetVersion.unitPrice.toLocaleString("id-ID")}
                            /unit). Toko transaksi:{" "}
                            {storeName.trim() || "belum diisi"}.
                          </span>
                        </div>
                      ) : assetItem ? (
                        <div className="flex items-start gap-1.5 px-2.5 py-1.5 rounded-lg bg-amber-950/40 border border-amber-700/40 text-[10px] text-amber-300">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          <span>
                            Nama &quot;{assetItem.displayName}&quot; sudah ada (
                            {assetItem.totalQty} unit, {assetItem.versions.length}{" "}
                            versi), tapi toko / harga asli berbeda → item baru
                            disimpan sebagai <strong>versi lainnya</strong> (versi
                            ke-{assetItem.versions.length + 1}).
                          </span>
                        </div>
                      ) : null}
                    </div>
                  ) : (
                    <p className="text-[10px] text-slate-400">
                      Belum ada item stok pada kategori ini. Item baru akan otomatis
                      masuk ke list stok setelah transaksi disimpan.
                    </p>
                  )}
                </div>
              )}

              {/* Specialized Filament Fields */}
              {isFilament && (
                <div className="p-3 rounded-xl bg-slate-900/70 border border-amber-500/30 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-amber-400 flex items-center gap-1.5">
                      <Layers className="w-3.5 h-3.5" />
                      Spesifikasi Filament ({item.quantityInput || 1} Spul → Stok pakai harga asli)
                    </span>
                  </div>

                  {stockItems.length > 0 && (
                    <div className="space-y-2">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[9px] text-slate-400 font-bold mb-1">
                            Pilih Nama Item dari Stok Filament ({stockItems.length} nama)
                          </label>
                          <select
                            value={stockItem?.nameKey || ""}
                            onChange={(e) => {
                              const nextNameKey = e.target.value;
                              if (!nextNameKey) {
                                updateItem(idx, {
                                  stockNameKey: undefined,
                                  stockVersionKey: undefined,
                                });
                                return;
                              }
                              const picked = stockItems.find(
                                (s) => s.nameKey === nextNameKey
                              );
                              if (picked && picked.versions[0]) {
                                applyStockVersion(idx, picked, picked.versions[0]);
                              }
                            }}
                            className="w-full px-2.5 py-1.5 text-[11px] rounded-lg bg-slate-950 border border-slate-800 text-white"
                          >
                            <option value="">
                              -- Pilih Nama Item yang Sudah Ada di Stok --
                            </option>
                            {stockItems.map((s) => (
                              <option key={s.nameKey} value={s.nameKey}>
                                {s.name} — {s.totalSpools} spul
                                {s.versions.length > 1
                                  ? ` • ${s.versions.length} versi`
                                  : ""}
                              </option>
                            ))}
                          </select>
                        </div>

                        {stockItem && (
                          <div>
                            <label className="block text-[9px] text-slate-400 font-bold mb-1">
                              Versi Item (Toko &amp; Harga Asli per Spul)
                            </label>
                            <select
                              value={matchedVersion?.key || ""}
                              onChange={(e) => {
                                const nextKey = e.target.value;
                                const picked = stockItem.versions.find(
                                  (v) => v.key === nextKey
                                );
                                if (picked) applyStockVersion(idx, stockItem, picked);
                                else
                                  updateItem(idx, { stockVersionKey: undefined });
                              }}
                              className="w-full px-2.5 py-1.5 text-[11px] rounded-lg bg-slate-950 border border-slate-800 text-white"
                            >
                              <option value="">
                                — Versi Baru (toko / harga asli berbeda) —
                              </option>
                              {stockItem.versions.map((v) => (
                                <option key={v.key} value={v.key}>
                                  Versi {v.versionIndex}/{v.versionCount}:{" "}
                                  {v.storeName || "Tanpa toko"} • Rp{" "}
                                  {v.unitPrice.toLocaleString()}/spul ({v.spoolCount}{" "}
                                  spul)
                                </option>
                              ))}
                            </select>
                          </div>
                        )}
                      </div>

                      {matchedVersion ? (
                        <div className="flex items-start gap-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-950/40 border border-emerald-700/40 text-[10px] text-emerald-300">
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          <span>
                            Qty stok bertambah: {matchedVersion.spoolCount} spul →{" "}
                            <strong>
                              {matchedVersion.spoolCount + itemQty} spul
                            </strong>{" "}
                            (versi {matchedVersion.versionIndex}/
                            {matchedVersion.versionCount}
                            {matchedVersion.storeName
                              ? ` • ${matchedVersion.storeName}`
                              : ""}{" "}
                            • Rp {matchedVersion.unitPrice.toLocaleString()}/spul).
                            Toko transaksi: {storeName.trim() || "belum diisi"}.
                          </span>
                        </div>
                      ) : stockItem ? (
                        <div className="flex items-start gap-1.5 px-2.5 py-1.5 rounded-lg bg-amber-950/40 border border-amber-700/40 text-[10px] text-amber-300">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          <span>
                            Nama &quot;{stockItem.name}&quot; sudah ada (
                            {stockItem.totalSpools} spul, {stockItem.versions.length}{" "}
                            versi), tapi toko / harga asli berbeda → spul baru
                            disimpan sebagai <strong>versi lainnya</strong> (versi
                            ke-{stockItem.versions.length + 1}).
                          </span>
                        </div>
                      ) : null}
                    </div>
                  )}

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <div>
                      <label className="block text-[9px] text-slate-400 font-bold mb-1">
                        Brand
                      </label>
                      <div className="flex items-center gap-1.5">
                        {item.brand ? (
                          <FilamentBrandLogo brand={item.brand} size="sm" />
                        ) : null}
                        <input
                          type="text"
                          list={`brands-${item.id}`}
                          value={item.brand || ""}
                          onChange={(e) => updateItem(idx, { brand: e.target.value })}
                          placeholder="eSUN, Sunlu..."
                          className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-slate-950 border border-slate-800 text-white"
                        />
                      </div>
                      <datalist id={`brands-${item.id}`}>
                        {allAvailableBrands.map((b) => (
                          <option key={b} value={b} />
                        ))}
                      </datalist>
                    </div>

                    <div>
                      <label className="block text-[9px] text-slate-400 font-bold mb-1">
                        Material
                      </label>
                      <select
                        value={item.materialType || "PLA+"}
                        onChange={(e) =>
                          updateItem(idx, { materialType: e.target.value })
                        }
                        className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-slate-950 border border-slate-800 text-white"
                      >
                        <option value="PLA">PLA</option>
                        <option value="PLA+">PLA+</option>
                        <option value="PLA Matte">PLA Matte</option>
                        <option value="PETG">PETG</option>
                        <option value="ABS">ABS</option>
                        <option value="TPU">TPU</option>
                        <option value="ASA">ASA</option>
                        <option value="PC">PC</option>
                        <option value="Wood">Wood</option>
                        <option value="Nylon">Nylon (PA)</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[9px] text-slate-400 font-bold mb-1">
                        Warna (EN)
                      </label>
                      <input
                        type="text"
                        value={item.color || ""}
                        onChange={(e) => updateItem(idx, { color: e.target.value })}
                        placeholder="Black, White..."
                        className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-slate-950 border border-slate-800 text-white"
                      />
                    </div>

                    <div>
                      <label className="block text-[9px] text-slate-400 font-bold mb-1">
                        Berat/Spul (g)
                      </label>
                      <input
                        type="number"
                        min="1"
                        value={item.initialWeightInput}
                        onChange={(e) =>
                          updateItem(idx, { initialWeightInput: e.target.value })
                        }
                        className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg bg-slate-950 border border-slate-800 text-white"
                      />
                    </div>
                  </div>

                  {/* Quick Color Chips */}
                  <div className="flex flex-wrap gap-1 max-h-16 overflow-y-auto pt-0.5">
                    {allColors.map((c) => (
                      <button
                        key={c.name}
                        type="button"
                        onClick={() =>
                          updateItem(idx, { color: c.name, colorHex: c.hex })
                        }
                        className={`px-1.5 py-0.5 rounded text-[9px] font-bold flex items-center gap-1 border cursor-pointer ${
                          (item.color || "").toLowerCase() === c.name.toLowerCase()
                            ? "bg-amber-500/20 text-amber-200 border-amber-500/50"
                            : "bg-slate-950 text-slate-300 border-slate-800"
                        }`}
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-full border border-white/20"
                          style={{ backgroundColor: c.hex }}
                        />
                        <span>{c.name}</span>
                      </button>
                    ))}
                  </div>

                  {detectedSku && (
                    <div className="text-[10px] font-mono text-amber-300 flex items-center gap-1.5">
                      <Sparkles className="w-3 h-3 shrink-0" />
                      <span>
                        Seri #{String(detectedSeq).padStart(3, "0")} • SKU:{" "}
                        <strong className="text-white">{detectedSku}</strong>
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* Specialized Printer Fields */}
              {isPrinter && (
                <div className="p-3 rounded-xl bg-slate-900/70 border border-purple-500/30 grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[9px] text-purple-300 font-bold mb-1 flex items-center gap-1">
                      <Printer className="w-3 h-3" /> Brand Printer
                    </label>
                    <input
                      type="text"
                      placeholder="Bambulab / Creality"
                      value={item.brand || ""}
                      onChange={(e) => updateItem(idx, { brand: e.target.value })}
                      className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-slate-950 border border-slate-800 text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[9px] text-purple-300 font-bold mb-1">
                      Model Printer
                    </label>
                    <input
                      type="text"
                      placeholder="A1 mini / K1"
                      value={item.model || ""}
                      onChange={(e) => updateItem(idx, { model: e.target.value })}
                      className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-slate-950 border border-slate-800 text-white"
                    />
                  </div>
                </div>
              )}

              {/* Specialized 3D Printer Part */}
              {isPrinterPart && (
                <div className="p-3 rounded-xl bg-slate-900/70 border border-violet-500/30 space-y-2">
                  <div className="text-[10px] font-bold text-violet-300 flex items-center gap-1.5">
                    <Cpu className="w-3.5 h-3.5" />
                    <span>3D Printer Part (Sinkron Fleet &amp; Inventori)</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <select
                      value={item.printerId || ""}
                      onChange={(e) =>
                        updateItem(idx, { printerId: e.target.value })
                      }
                      required
                      className="px-2.5 py-1.5 text-xs rounded-lg bg-slate-950 border border-slate-800 text-white"
                    >
                      <option value="">-- Pilih Mesin Printer * --</option>
                      {printersList.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.model})
                        </option>
                      ))}
                    </select>
                    <select
                      value={item.partCategory || "nozzle"}
                      onChange={(e) =>
                        updateItem(idx, { partCategory: e.target.value })
                      }
                      className="px-2.5 py-1.5 text-xs rounded-lg bg-slate-950 border border-slate-800 text-white"
                    >
                      {PRINTER_PART_CATEGORIES.map((cat) => (
                        <option key={cat.value} value={cat.value}>
                          {cat.label}
                        </option>
                      ))}
                    </select>
                    <select
                      value={item.condition || "new"}
                      onChange={(e) =>
                        updateItem(idx, { condition: e.target.value })
                      }
                      className="px-2.5 py-1.5 text-xs rounded-lg bg-slate-950 border border-slate-800 text-white"
                    >
                      <option value="new">Baru (Cadangan)</option>
                      <option value="in_use">Langsung Terpasang</option>
                      <option value="backup">Backup Darurat</option>
                    </select>
                  </div>
                </div>
              )}

              {/* Specialized Production / Mechanic / Electronic / Component Part */}
              {isGeneralPartWithSub && (
                <div className="p-3 rounded-xl bg-slate-900/70 border border-cyan-500/30 grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[9px] text-cyan-300 font-bold mb-1 flex items-center gap-1">
                      <Box className="w-3 h-3" /> Jenis / Sub-Kategori Part
                    </label>
                    <select
                      value={item.partCategory || ""}
                      onChange={(e) =>
                        updateItem(idx, { partCategory: e.target.value })
                      }
                      className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-slate-950 border border-slate-800 text-white"
                    >
                      {getSubCategoriesForPartOrAsset(item.category).map((cat) => (
                        <option key={cat.value} value={cat.value}>
                          {cat.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[9px] text-cyan-300 font-bold mb-1">
                      Ukuran / Spesifikasi
                    </label>
                    <input
                      type="text"
                      placeholder="5x2mm, N52, M3, 5V"
                      value={item.size || ""}
                      onChange={(e) => updateItem(idx, { size: e.target.value })}
                      className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-slate-950 border border-slate-800 text-white"
                    />
                  </div>
                </div>
              )}

              {/* Specialized Packaging */}
              {isPackaging && (
                <div className="p-3 rounded-xl bg-slate-900/70 border border-amber-500/30 grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[9px] text-amber-300 font-bold mb-1 flex items-center gap-1">
                      <Package className="w-3 h-3" /> Jenis Kemasan
                    </label>
                    <select
                      value={item.partCategory || "cardboard"}
                      onChange={(e) =>
                        updateItem(idx, { partCategory: e.target.value })
                      }
                      className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-slate-950 border border-slate-800 text-white"
                    >
                      {PACKAGING_CATEGORIES.map((cat) => (
                        <option key={cat.value} value={cat.value}>
                          {cat.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[9px] text-amber-300 font-bold mb-1">
                      Ukuran / Dimensi
                    </label>
                    <input
                      type="text"
                      placeholder="20x15x10cm"
                      value={item.size || ""}
                      onChange={(e) => updateItem(idx, { size: e.target.value })}
                      className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-slate-950 border border-slate-800 text-white"
                    />
                  </div>
                </div>
              )}

              {/* Live Line Discount & Stock Note Preview */}
              {computed && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[10px] font-mono border-t border-slate-900">
                  <span className="text-slate-400">
                    Stok tetap pakai harga asli:{" "}
                    <strong className="text-slate-200">
                      Rp {Math.round(computed.unitPrice).toLocaleString()}/item
                    </strong>
                  </span>
                  {computed.discountShare > 0 ? (
                    <span className="text-emerald-400 font-bold">
                      Diskon rata: -Rp{" "}
                      {Math.round(computed.discountShare).toLocaleString()} → Netto:
                      Rp {Math.round(computed.netTotal).toLocaleString()}
                    </span>
                  ) : (
                    <span className="text-slate-500">
                      Subtotal: Rp {Math.round(computed.originalTotal).toLocaleString()}
                    </span>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Invoice Payment, Shipping & Discount Summary Box */}
      <div className="p-4 rounded-2xl bg-slate-950 border border-emerald-500/30 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold text-white">
            <Tag className="w-4 h-4 text-emerald-400" />
            <span>Ringkasan Invoice, Ongkir, Proteksi &amp; Diskon Marketplace</span>
          </div>
          <button
            type="button"
            onClick={() =>
              onChangeTotalPaid(
                String(
                  Math.round(
                    breakdown.originalTotal +
                      (parseFloat(shippingCostInput) || 0) +
                      (parseFloat(otherFeeInput) || 0)
                  )
                )
              )
            }
            className="text-[10px] font-bold px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-700 cursor-pointer"
          >
            Samakan dgn Asli + Ongkir + Biaya Lain
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1 flex items-center gap-1">
              <Truck className="w-3 h-3 text-amber-400" />
              Ongkir Invoice (Rp)
            </label>
            <input
              type="number"
              min="0"
              placeholder="0 jika gratis ongkir"
              value={shippingCostInput}
              onChange={(e) => onChangeShippingCost(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono rounded-xl bg-slate-900 border border-slate-800 text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div>
            <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">
              Biaya Lainnya / Asuransi &amp; Proteksi (Rp)
            </label>
            <input
              type="number"
              min="0"
              placeholder="0 (proteksi / asuransi)"
              value={otherFeeInput}
              onChange={(e) => onChangeOtherFee(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono rounded-xl bg-slate-900 border border-slate-800 text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div>
            <label className="block text-[10px] font-bold text-emerald-400 uppercase mb-1">
              Total Dibayar per Invoice (Rp){" "}
              <span className="text-rose-400">*</span>
            </label>
            <input
              type="number"
              min="0"
              placeholder={String(
                Math.round(
                  breakdown.originalTotal +
                    (parseFloat(shippingCostInput) || 0) +
                    (parseFloat(otherFeeInput) || 0)
                )
              )}
              value={totalPaidInput}
              onChange={(e) => onChangeTotalPaid(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono font-bold rounded-xl bg-slate-900 border border-emerald-500/40 text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
        </div>

        <div className="p-3 rounded-xl bg-slate-900/90 border border-slate-800 space-y-1.5 text-xs font-mono">
          <div className="flex justify-between items-center text-slate-300">
            <span>Total Harga Asli Barang ({items.length} item):</span>
            <span className="font-bold text-white">
              Rp {Math.round(breakdown.originalTotal).toLocaleString()}
            </span>
          </div>
          <div className="flex justify-between items-center text-slate-400">
            <span>Harga Barang Setelah Ongkir &amp; Biaya Lain:</span>
            <span className="font-bold text-sky-300">
              Rp {Math.round(breakdown.subtotalAfterShipping).toLocaleString()}
            </span>
          </div>
          <div className="flex justify-between items-center text-slate-400">
            <span>Ongkir Tercatat:</span>
            <span>Rp {Math.round(breakdown.shippingCost).toLocaleString()}</span>
          </div>
          <div className="flex justify-between items-center text-slate-400">
            <span>Biaya Lainnya (Asuransi / Proteksi Produk):</span>
            <span>Rp {Math.round(breakdown.otherFee).toLocaleString()}</span>
          </div>

          {breakdown.discountTotal > 0 ? (
            <div className="pt-2 mt-1 border-t border-emerald-500/30 space-y-1">
              <div className="flex justify-between items-center text-emerald-400">
                <span className="font-bold flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  Total Penghematan (Diskon):
                </span>
                <span className="font-black text-sm bg-emerald-500/15 px-2 py-0.5 rounded-lg border border-emerald-500/30">
                  Hemat Rp {Math.round(breakdown.discountTotal).toLocaleString()} (
                  {breakdown.discountPercent}%)
                </span>
              </div>
              <p className="text-[10px] font-sans text-emerald-300/90">
                Diskon dibagi rata ke {items.length} item (~Rp{" "}
                {equalPerItemPreview.toLocaleString()}/item). Harga di inventaris stok tetap memakai harga asli tiap item.
              </p>
            </div>
          ) : breakdown.extraFeeTotal > 0 ? (
            <div className="pt-2 mt-1 border-t border-amber-500/30 flex justify-between items-center text-amber-400 text-[11px]">
              <span className="flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                Selisih lebih mahal dari harga asli:
              </span>
              <span className="font-bold">
                +Rp {Math.round(breakdown.extraFeeTotal).toLocaleString()} (Diskon Rp 0)
              </span>
            </div>
          ) : (
            <div className="pt-2 mt-1 border-t border-slate-800 text-[10px] font-sans text-slate-400">
              Sesuai total harga asli (tanpa diskon).
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
