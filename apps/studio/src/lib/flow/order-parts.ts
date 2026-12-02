/**
 * Shared types & stock-readiness logic for Order Component Parts (non-3D) & Packaging
 */

export interface OrderComponentPart {
  id: string;
  name: string;
  partType: "3d_print" | "non_3d";
  otherPartCategory?: string | null;
  partNotes?: string | null;
  unitPrice?: number | string | null;
  qtyPart: number;
  selectedAssetId?: string | null;
  selectedMaterialId?: string | null;
  customColor?: string | null;
  customColorHex?: string | null;
  modelWeight?: number | string;
  printingTime?: number | string;
}

export interface OrderPackagingSlot {
  enabled: boolean;
  assetId?: string | null;
  name?: string | null;
  qty: number;
  unitCost?: number | string | null;
}

export interface OrderPackagingConfig {
  cardboard?: OrderPackagingSlot;
  bubblewrap?: OrderPackagingSlot;
  mailwrap?: OrderPackagingSlot;
}

export interface FlowAssetItem {
  id: string;
  name: string;
  category: string | null;
  partCategory?: string | null;
  quantity: number | null;
  initialQuantity?: number | null;
  price: number | null;
  size?: string | null;
  type?: string | null;
  notes?: string | null;
}

export interface StockReadinessIssue {
  kind: "component" | "packaging";
  itemId: string;
  name: string;
  requiredQty: number;
  availableQty: number | null;
  assetId: string | null;
  reason: string;
}

export interface AssetDeductionItem {
  assetId: string;
  assetName: string;
  deductQty: number;
  currentQty: number;
  kind: "component" | "packaging";
}

export interface OrderStockReadinessResult {
  totalTrackedItems: number;
  readyCount: number;
  unreadyCount: number;
  isReadyToShipOrComplete: boolean;
  issues: StockReadinessIssue[];
  assetDeductions: AssetDeductionItem[];
}

export const PACKAGING_SLOTS: {
  key: keyof OrderPackagingConfig;
  label: string;
  shortLabel: string;
  keywords: RegExp;
}[] = [
  {
    key: "cardboard",
    label: "Cardboard / Kardus Box",
    shortLabel: "Cardboard",
    keywords: /cardboard|kardus|dus|box|kotak|carton/i,
  },
  {
    key: "bubblewrap",
    label: "Bubblewrap",
    shortLabel: "Bubblewrap",
    keywords: /bubble|buble|gelembung/i,
  },
  {
    key: "mailwrap",
    label: "Mail Wrap / Polymailer",
    shortLabel: "Mail Wrap",
    keywords: /mail|poly|wrap|plast|amplop/i,
  },
];

export const COMPONENT_PART_CATEGORIES: { value: string; label: string }[] = [
  { value: "Magnet", label: "Magnet" },
  { value: "Gantungan Kunci", label: "Gantungan Kunci" },
  { value: "Baut & Mur", label: "Baut & Mur" },
  { value: "Per / Pegas", label: "Per / Pegas" },
  { value: "Engsel / Pin", label: "Engsel / Pin" },
  { value: "Elektronik / LED", label: "Elektronik / LED (Produk)" },
  { value: "Lem / Stiker", label: "Lem / Stiker" },
  { value: "Lainnya", label: "Part Komponen Lainnya" },
];

export const PRINTER_PART_CATEGORIES: { value: string; label: string }[] = [
  { value: "nozzle", label: "Nozzle & Tip" },
  { value: "bed_sheet", label: "Bed Sheet / PEI Build Plate" },
  { value: "hotend_extruder", label: "Hotend, Extruder & Heatbreak" },
  { value: "belts_motion", label: "Belt, Pulley, Bearing & Linear Rod" },
  { value: "electronics", label: "Elektronik, Fans, Sensor & Stepper" },
  { value: "lubricant_consumable", label: "Pelumas & Consumables Mesin" },
  { value: "other_printer_part", label: "3D Printer Part Lainnya" },
];

export const PACKAGING_CATEGORIES: { value: string; label: string }[] = [
  { value: "cardboard", label: "Cardboard / Kardus Box" },
  { value: "bubblewrap", label: "Bubblewrap" },
  { value: "mailwrap", label: "Mail Wrap / Polymailer" },
  { value: "other", label: "Kemasan / Perlengkapan Lainnya" },
];

const PRINTER_PART_SUBCAT_SET = new Set([
  "nozzle",
  "bed_sheet",
  "buildplate",
  "hotend_extruder",
  "belts_motion",
  "electronics",
  "lubricant_consumable",
  "other_printer_part",
]);

export function isPrinterPartStockAsset(
  asset: FlowAssetItem & { printerId?: string | null }
): boolean {
  const cat = (asset.category || "").toLowerCase();
  if (cat === "printer_part" || cat === "printer_parts") return true;
  // Backward compatibility untuk data lama kategori "part" yang merupakan suku cadang printer
  if (cat === "part" || cat === "parts") {
    if (asset.printerId) return true;
    const pCat = (asset.partCategory || "").toLowerCase();
    return PRINTER_PART_SUBCAT_SET.has(pCat);
  }
  return false;
}

export function isPartStockAsset(
  asset: FlowAssetItem & { printerId?: string | null }
): boolean {
  const cat = (asset.category || "").toLowerCase();
  if (cat === "component_part" || cat === "component_parts") return true;
  if (cat === "part" || cat === "parts") {
    return !isPrinterPartStockAsset(asset);
  }
  return false;
}

export function isPackagingStockAsset(asset: FlowAssetItem): boolean {
  const cat = (asset.category || "").toLowerCase();
  return cat === "packing" || cat === "packaging" || cat === "production" || cat === "production_stuff";
}

export function splitPackagingAssetsBySlot(
  assets: FlowAssetItem[],
  slotKey: keyof OrderPackagingConfig
): { matched: FlowAssetItem[]; others: FlowAssetItem[] } {
  const packAssets = assets.filter(isPackagingStockAsset);
  const slotDef = PACKAGING_SLOTS.find((s) => s.key === slotKey);
  if (!slotDef) return { matched: packAssets, others: [] };

  const matched: FlowAssetItem[] = [];
  const others: FlowAssetItem[] = [];

  for (const a of packAssets) {
    const pCat = (a.partCategory || "").toLowerCase();
    const haystack = `${a.name || ""} ${a.size || ""} ${a.type || ""} ${a.notes || ""}`;
    if (pCat === slotKey || slotDef.keywords.test(haystack)) {
      matched.push(a);
    } else {
      others.push(a);
    }
  }

  return { matched, others };
}

export function normalizeOrderComponents(raw: any): OrderComponentPart[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((it: any, idx: number) => ({
    id: it?.id || `comp-${idx + 1}`,
    name: it?.name || `Part ${idx + 1}`,
    partType: it?.partType === "non_3d" ? "non_3d" : "3d_print",
    otherPartCategory: it?.otherPartCategory || null,
    partNotes: it?.partNotes || null,
    unitPrice:
      it?.unitPrice !== undefined && it?.unitPrice !== null && it?.unitPrice !== ""
        ? Number(it.unitPrice)
        : 0,
    qtyPart: Math.max(1, Number(it?.qtyPart) || 1),
    selectedAssetId: it?.selectedAssetId || null,
    selectedMaterialId: it?.selectedMaterialId || null,
    customColor: it?.customColor || null,
    customColorHex: it?.customColorHex || null,
    modelWeight: it?.modelWeight !== undefined ? Number(it.modelWeight) : 0,
    printingTime: it?.printingTime !== undefined ? Number(it.printingTime) : 0,
  }));
}

export function normalizeOrderPackaging(raw: any): OrderPackagingConfig {
  if (!raw || typeof raw !== "object") return {};
  const normalizeSlot = (slot: any, defaultName: string): OrderPackagingSlot | undefined => {
    if (!slot || typeof slot !== "object") return undefined;
    return {
      enabled: Boolean(slot.enabled),
      assetId: slot.assetId || null,
      name: slot.name || defaultName,
      qty: Math.max(1, Number(slot.qty) || 1),
      unitCost:
        slot.unitCost !== undefined && slot.unitCost !== null && slot.unitCost !== ""
          ? Number(slot.unitCost)
          : 0,
    };
  };

  return {
    cardboard: normalizeSlot(raw.cardboard, "Cardboard / Kardus"),
    bubblewrap: normalizeSlot(raw.bubblewrap, "Bubblewrap"),
    mailwrap: normalizeSlot(raw.mailwrap, "Mail Wrap"),
  };
}

/**
 * Evaluates whether all non-3D component parts & enabled packaging items on an order
 * are mapped to stock assets with sufficient stock quantity.
 */
export function evaluateOrderStockReadiness(
  order: {
    quantity?: number | null;
    components?: any;
    packaging?: any;
  },
  assets: FlowAssetItem[]
): OrderStockReadinessResult {
  const orderQty = Math.max(1, Number(order.quantity) || 1);
  const components = normalizeOrderComponents(order.components).filter(
    (c) => c.partType === "non_3d"
  );
  const packaging = normalizeOrderPackaging(order.packaging);

  const assetMap = new Map<string, FlowAssetItem>();
  for (const a of assets) {
    assetMap.set(a.id, a);
  }

  // First pass: sum demand per assetId so duplicate links to the same asset are validated accurately
  const demandByAsset = new Map<string, number>();

  const trackedEntries: Array<{
    kind: "component" | "packaging";
    itemId: string;
    name: string;
    requiredQty: number;
    assetId: string | null;
  }> = [];

  for (const comp of components) {
    const reqQty = Math.max(1, Number(comp.qtyPart) || 1) * orderQty;
    const aid = comp.selectedAssetId || null;
    if (aid) {
      demandByAsset.set(aid, (demandByAsset.get(aid) || 0) + reqQty);
    }
    trackedEntries.push({
      kind: "component",
      itemId: comp.id,
      name: comp.name || comp.otherPartCategory || "Part Tambahan",
      requiredQty: reqQty,
      assetId: aid,
    });
  }

  for (const slotDef of PACKAGING_SLOTS) {
    const slot = packaging[slotDef.key];
    if (slot?.enabled) {
      const reqQty = Math.max(1, Number(slot.qty) || 1);
      const aid = slot.assetId || null;
      if (aid) {
        demandByAsset.set(aid, (demandByAsset.get(aid) || 0) + reqQty);
      }
      trackedEntries.push({
        kind: "packaging",
        itemId: `pkg-${slotDef.key}`,
        name: slot.name || slotDef.shortLabel,
        requiredQty: reqQty,
        assetId: aid,
      });
    }
  }

  const issues: StockReadinessIssue[] = [];
  const deductionsMap = new Map<string, AssetDeductionItem>();
  let readyCount = 0;

  for (const entry of trackedEntries) {
    if (!entry.assetId) {
      issues.push({
        kind: entry.kind,
        itemId: entry.itemId,
        name: entry.name,
        requiredQty: entry.requiredQty,
        availableQty: null,
        assetId: null,
        reason: "Belum dipilih dari stok",
      });
      continue;
    }

    const asset = assetMap.get(entry.assetId);
    if (!asset) {
      issues.push({
        kind: entry.kind,
        itemId: entry.itemId,
        name: entry.name,
        requiredQty: entry.requiredQty,
        availableQty: 0,
        assetId: entry.assetId,
        reason: "Item stok tidak ditemukan / terhapus",
      });
      continue;
    }

    const available = Number(asset.quantity ?? 0);
    const totalDemand = demandByAsset.get(entry.assetId) || entry.requiredQty;

    if (available < totalDemand) {
      issues.push({
        kind: entry.kind,
        itemId: entry.itemId,
        name: entry.name,
        requiredQty: entry.requiredQty,
        availableQty: available,
        assetId: entry.assetId,
        reason:
          available <= 0
            ? `Stok habis (0 pcs, butuh ${totalDemand} pcs)`
            : `Stok kurang (Sisa ${available} pcs, butuh ${totalDemand} pcs)`,
      });
      continue;
    }

    readyCount += 1;
    const existingDed = deductionsMap.get(entry.assetId);
    if (existingDed) {
      existingDed.deductQty += entry.requiredQty;
    } else {
      deductionsMap.set(entry.assetId, {
        assetId: asset.id,
        assetName: asset.name,
        deductQty: entry.requiredQty,
        currentQty: available,
        kind: entry.kind,
      });
    }
  }

  return {
    totalTrackedItems: trackedEntries.length,
    readyCount,
    unreadyCount: issues.length,
    isReadyToShipOrComplete: issues.length === 0,
    issues,
    assetDeductions: Array.from(deductionsMap.values()),
  };
}
