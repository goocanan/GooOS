/**
 * Shared types & stock-readiness logic for Order Component Parts (non-3D) & Packaging
 */

export interface OrderSubPartItem {
  id: string;
  name: string;
  qty: number;
}

export interface OrderFilamentSlot {
  id: string;
  selectedMaterialId?: string | null;
  customMaterialType?: string | null;
  customColor?: string | null;
  customColorHex?: string | null;
  customPricePerGram?: number | string | null;
  weight: number | string;
}

export interface OrderComponentPart {
  id: string;
  name: string;
  partType: "3d_print" | "non_3d";
  printMode?: "single_color" | "multicolor";
  subParts?: OrderSubPartItem[];
  filamentSlots?: OrderFilamentSlot[];
  otherPartCategory?: string | null;
  partNotes?: string | null;
  unitPrice?: number | string | null;
  qtyPart: number;
  selectedAssetId?: string | null;
  selectedMaterialId?: string | null;
  customPricePerGram?: number | string | null;
  customColor?: string | null;
  customColorHex?: string | null;
  modelWeight?: number | string;
  printingTime?: number | string;
  infill?: string;
  layerHeight?: string;
}

export interface OrderPackagingSlot {
  enabled: boolean;
  assetId?: string | null;
  name?: string | null;
  qty: number;
  unitCost?: number | string | null;
}

export interface OrderPackagingExtraItem {
  id: string;
  name: string;
  assetId?: string | null;
  qty: number;
  unitCost?: number | string | null;
}

export interface OrderPackagingConfig {
  cardboard?: OrderPackagingSlot;
  bubblewrap?: OrderPackagingSlot;
  mailwrap?: OrderPackagingSlot;
  /** Kemasan lainnya (bisa lebih dari 1 item) */
  extras?: OrderPackagingExtraItem[];
}

export type PackagingSlotKey = "cardboard" | "bubblewrap" | "mailwrap";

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
  storeName?: string | null;
  printerId?: string | null;
  transactionId?: string | null;
  purchaseDate?: string | Date | null;
  createdAt?: string | Date | null;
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
  key: PackagingSlotKey;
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

export const PRODUCTION_PART_CATEGORIES: { value: string; label: string }[] = [
  { value: "filament_accessory", label: "Aksesoris Spul / Drybox / PTFE" },
  { value: "adhesive_finishing", label: "Lem, Amplas, Primer & Finishing" },
  { value: "fixture_jig", label: "Jig, Cetakan & Alat Bantu Produksi" },
  { value: "packaging_insert", label: "Insert, Label & Stiker Produksi" },
  { value: "other_production_part", label: "Production Part Lainnya" },
];

export const MECHANIC_PART_CATEGORIES: { value: string; label: string }[] = [
  { value: "fastener_bolt", label: "Baut, Mur, Ring & Sekrup" },
  { value: "bearing_shaft", label: "Bearing, Linear Rod & Shaft" },
  { value: "spring_hinge", label: "Per / Pegas, Engsel & Pin" },
  { value: "gear_belt_pulley", label: "Gear, Pulley & Belt Mekanik" },
  { value: "magnet_latch", label: "Magnet, Pengait & Latch" },
  { value: "other_mechanic_part", label: "Mechanic Part Lainnya" },
];

export const ELECTRONIC_PART_CATEGORIES: { value: string; label: string }[] = [
  { value: "microcontroller_pcb", label: "MCU, PCB, Driver & Modul" },
  { value: "sensor_switch", label: "Sensor, Limit Switch & Tombol" },
  { value: "led_display", label: "LED, Strip & Layar Display" },
  { value: "motor_actuator", label: "Motor DC, Servo & Stepper" },
  { value: "power_battery", label: "Adaptor, PSU, Baterai & BMS" },
  { value: "cable_connector", label: "Kabel, Soket & Konektor" },
  { value: "other_electronic_part", label: "Electronic Part Lainnya" },
];

export const PACKAGING_CATEGORIES: { value: string; label: string }[] = [
  { value: "cardboard", label: "Cardboard / Kardus Box" },
  { value: "bubblewrap", label: "Bubblewrap" },
  { value: "mailwrap", label: "Mail Wrap / Polymailer" },
  { value: "other", label: "Kemasan Lainnya" },
];

export const PART_ASSET_CATEGORY_OPTIONS: { value: string; label: string }[] = [
  { value: "printer_part", label: "3D Printer Part" },
  { value: "production_part", label: "Production Part" },
  { value: "mechanic_part", label: "Mechanic Part" },
  { value: "electronic_part", label: "Electronic Part" },
  { value: "component_part", label: "Part Komponen" },
];

export function getSubCategoriesForPartOrAsset(category?: string | null): { value: string; label: string }[] {
  const c = (category || "").toLowerCase();
  if (c === "printer_part" || c === "printer_parts") return PRINTER_PART_CATEGORIES;
  if (c === "production_part" || c === "production_parts" || c === "production" || c === "production_stuff") {
    return PRODUCTION_PART_CATEGORIES;
  }
  if (c === "mechanic_part" || c === "mechanic_parts") return MECHANIC_PART_CATEGORIES;
  if (c === "electronic_part" || c === "electronic_parts") return ELECTRONIC_PART_CATEGORIES;
  if (c === "component_part" || c === "component_parts") return COMPONENT_PART_CATEGORIES;
  return PACKAGING_CATEGORIES;
}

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

export function isProductionPartStockAsset(asset: FlowAssetItem): boolean {
  const cat = (asset.category || "").toLowerCase();
  return (
    cat === "production_part" ||
    cat === "production_parts" ||
    cat === "production" ||
    cat === "production_stuff"
  );
}

export function isMechanicPartStockAsset(asset: FlowAssetItem): boolean {
  const cat = (asset.category || "").toLowerCase();
  return cat === "mechanic_part" || cat === "mechanic_parts";
}

export function isElectronicPartStockAsset(asset: FlowAssetItem): boolean {
  const cat = (asset.category || "").toLowerCase();
  return cat === "electronic_part" || cat === "electronic_parts";
}

export function isPartStockAsset(
  asset: FlowAssetItem & { printerId?: string | null }
): boolean {
  const cat = (asset.category || "").toLowerCase();
  if (
    cat === "component_part" ||
    cat === "component_parts" ||
    cat === "production_part" ||
    cat === "production_parts" ||
    cat === "production" ||
    cat === "production_stuff" ||
    cat === "mechanic_part" ||
    cat === "mechanic_parts" ||
    cat === "electronic_part" ||
    cat === "electronic_parts"
  ) {
    return true;
  }
  if (cat === "part" || cat === "parts") {
    return !isPrinterPartStockAsset(asset);
  }
  return false;
}

export function isAnyPartStockAsset(
  asset: FlowAssetItem & { printerId?: string | null }
): boolean {
  return isPrinterPartStockAsset(asset) || isPartStockAsset(asset);
}

export function mapAssetCategoryToTxCategory(
  assetCategory?: string | null,
  partCategory?: string | null,
  printerId?: string | null
): string {
  const rawCat = (assetCategory || "tool").toLowerCase();
  if (rawCat === "printer_part" || rawCat === "printer_parts") return "printer_part";
  if (rawCat === "production_part" || rawCat === "production_parts") return "production_part";
  if (rawCat === "mechanic_part" || rawCat === "mechanic_parts") return "mechanic_part";
  if (rawCat === "electronic_part" || rawCat === "electronic_parts") return "electronic_part";
  if (rawCat === "component_part" || rawCat === "component_parts") return "component_part";
  if (rawCat === "part" || rawCat === "parts") {
    return isPrinterPartStockAsset({
      id: "",
      name: "",
      category: rawCat,
      partCategory: partCategory || null,
      quantity: 0,
      price: 0,
      printerId: printerId || null,
    })
      ? "printer_part"
      : "component_part";
  }
  if (rawCat === "tool" || rawCat === "tools") return "tools";
  if (rawCat === "packing" || rawCat === "packaging") return "packaging";
  if (rawCat === "production" || rawCat === "production_stuff") return "production_part";
  return "other";
}

export function mapTxCategoryToAssetCategory(txCategory?: string | null): string | null {
  const raw = (txCategory || "").toLowerCase();
  if (raw === "printer_part" || raw === "printer_parts" || raw === "parts") return "printer_part";
  if (raw === "production_part" || raw === "production_parts") return "production_part";
  if (raw === "mechanic_part" || raw === "mechanic_parts") return "mechanic_part";
  if (raw === "electronic_part" || raw === "electronic_parts") return "electronic_part";
  if (raw === "component_part" || raw === "component_parts") return "component_part";
  if (raw === "tools" || raw === "tool") return "tool";
  if (raw === "packaging" || raw === "packing") return "packing";
  if (raw === "production_stuff" || raw === "production") return "production_part";
  return null;
}

export function isPackagingStockAsset(asset: FlowAssetItem): boolean {
  const cat = (asset.category || "").toLowerCase();
  return cat === "packing" || cat === "packaging";
}

export function splitPackagingAssetsBySlot(
  assets: FlowAssetItem[],
  slotKey: PackagingSlotKey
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
    printMode: it?.printMode === "multicolor" ? "multicolor" : "single_color",
    subParts: Array.isArray(it?.subParts)
      ? it.subParts.map((sp: any, spIdx: number) => ({
          id: sp?.id || `sub-${idx + 1}-${spIdx + 1}`,
          name: sp?.name || `Bagian ${spIdx + 1}`,
          qty: Math.max(1, Number(sp?.qty) || 1),
        }))
      : [],
    filamentSlots: Array.isArray(it?.filamentSlots)
      ? it.filamentSlots.map((fs: any, fsIdx: number) => ({
          id: fs?.id || `slot-${idx + 1}-${fsIdx + 1}`,
          selectedMaterialId: fs?.selectedMaterialId || null,
          customMaterialType: fs?.customMaterialType || null,
          customColor: fs?.customColor || null,
          customColorHex: fs?.customColorHex || null,
          customPricePerGram:
            fs?.customPricePerGram !== undefined &&
            fs?.customPricePerGram !== null &&
            fs?.customPricePerGram !== ""
              ? Number(fs.customPricePerGram)
              : null,
          weight: fs?.weight !== undefined && fs?.weight !== null ? Number(fs.weight) || 0 : 0,
        }))
      : [],
    otherPartCategory: it?.otherPartCategory || null,
    partNotes: it?.partNotes || null,
    unitPrice:
      it?.unitPrice !== undefined && it?.unitPrice !== null && it?.unitPrice !== ""
        ? Number(it.unitPrice)
        : 0,
    qtyPart: Math.max(1, Number(it?.qtyPart) || 1),
    selectedAssetId: it?.selectedAssetId || null,
    selectedMaterialId: it?.selectedMaterialId || null,
    customPricePerGram:
      it?.customPricePerGram !== undefined &&
      it?.customPricePerGram !== null &&
      it?.customPricePerGram !== ""
        ? Number(it.customPricePerGram)
        : null,
    customColor: it?.customColor || null,
    customColorHex: it?.customColorHex || null,
    modelWeight: it?.modelWeight !== undefined ? Number(it.modelWeight) : 0,
    printingTime: it?.printingTime !== undefined ? Number(it.printingTime) : 0,
    infill: it?.infill || undefined,
    layerHeight: it?.layerHeight || undefined,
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

  const extrasRaw = Array.isArray(raw.extras) ? raw.extras : [];
  const extras: OrderPackagingExtraItem[] = extrasRaw
    .filter((it: any) => it && typeof it === "object")
    .map((it: any, idx: number) => ({
      id: it.id || `pkg-extra-${idx + 1}`,
      name: it.name || "Kemasan Lainnya",
      assetId: it.assetId || null,
      qty: Math.max(1, Number(it.qty) || 1),
      unitCost:
        it.unitCost !== undefined && it.unitCost !== null && it.unitCost !== ""
          ? Number(it.unitCost)
          : 0,
    }));

  return {
    cardboard: normalizeSlot(raw.cardboard, "Cardboard / Kardus"),
    bubblewrap: normalizeSlot(raw.bubblewrap, "Bubblewrap"),
    mailwrap: normalizeSlot(raw.mailwrap, "Mail Wrap"),
    extras,
  };
}

/** Total biaya kemasan (slot utama + kemasan lainnya) */
export function calculatePackagingCost(pkg: OrderPackagingConfig): number {
  const total = PACKAGING_SLOTS.reduce((sum, s) => {
    const sl = pkg[s.key];
    if (!sl?.enabled) return sum;
    return sum + Math.max(0, Number(sl.unitCost || 0)) * Math.max(1, Number(sl.qty) || 1);
  }, 0);
  const extraTotal = (pkg.extras || []).reduce((sum, ex) => {
    return sum + Math.max(0, Number(ex.unitCost || 0)) * Math.max(1, Number(ex.qty) || 1);
  }, 0);
  return Math.round(total + extraTotal);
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

  for (const extra of packaging.extras || []) {
    const reqQty = Math.max(1, Number(extra.qty) || 1);
    const aid = extra.assetId || null;
    if (aid) {
      demandByAsset.set(aid, (demandByAsset.get(aid) || 0) + reqQty);
    }
    trackedEntries.push({
      kind: "packaging",
      itemId: `pkg-extra-${extra.id}`,
      name: extra.name || "Kemasan Lainnya",
      requiredQty: reqQty,
      assetId: aid,
    });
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

export interface FilamentMaterialRef {
  id: string;
  brand?: string | null;
  materialType?: string | null;
  color?: string | null;
  colorHex?: string | null;
  pricePerGram?: number | null;
}

export interface ResolvedFilamentSlotSummary {
  id: string;
  label: string;
  materialType: string;
  colorName: string;
  colorHex: string;
  weight: number;
  pricePerGram: number;
  slotCost: number;
}

export function compute3DPartFilamentSummary(
  item: Pick<
    OrderComponentPart,
    | "printMode"
    | "filamentSlots"
    | "selectedMaterialId"
    | "customPricePerGram"
    | "customColor"
    | "customColorHex"
    | "modelWeight"
  > & { qtyPart?: number | string },
  materials: FilamentMaterialRef[]
) {
  const qtySet = Math.max(1, Number(item.qtyPart) || 1);
  const isMulticolor =
    item.printMode === "multicolor" &&
    Array.isArray(item.filamentSlots) &&
    item.filamentSlots.length > 0;

  if (isMulticolor) {
    const resolvedSlots: ResolvedFilamentSlotSummary[] = (item.filamentSlots || []).map(
      (slot, idx) => {
        const mat = materials.find((m) => m.id === slot.selectedMaterialId);
        const ppg =
          Number(slot.customPricePerGram) > 0
            ? Number(slot.customPricePerGram)
            : mat?.pricePerGram && Number(mat.pricePerGram) > 0
            ? Number(mat.pricePerGram)
            : 150;
        const w = Math.max(0, Number(slot.weight) || 0);
        const materialType = mat?.materialType || slot.customMaterialType || "PLA";
        const colorName = mat?.color || slot.customColor || `Warna ${idx + 1}`;
        const colorHex = mat?.colorHex || slot.customColorHex || "#64748b";
        const label = mat
          ? `${mat.brand || ""} ${materialType} • ${colorName}`.trim()
          : `${materialType} • ${colorName}`;
        return {
          id: slot.id || `slot-${idx + 1}`,
          label,
          materialType,
          colorName,
          colorHex,
          weight: w,
          pricePerGram: ppg,
          slotCost: w * ppg,
        };
      }
    );

    const perSetWeight = resolvedSlots.reduce((s, r) => s + r.weight, 0);
    const perSetCost = resolvedSlots.reduce((s, r) => s + r.slotCost, 0);
    const totalWeight = perSetWeight * qtySet;
    const totalSpoolCost = perSetCost * qtySet;
    const effectivePricePerGram = perSetWeight > 0 ? perSetCost / perSetWeight : 150;

    return {
      isMulticolor: true,
      qtySet,
      perSetWeight,
      totalWeight,
      totalSpoolCost,
      effectivePricePerGram,
      slots: resolvedSlots,
      summaryLabel: resolvedSlots.map((s) => `${s.label} (${s.weight}g)`).join(", "),
    };
  }

  const mat = materials.find((m) => m.id === item.selectedMaterialId);
  const ppg =
    Number(item.customPricePerGram) > 0
      ? Number(item.customPricePerGram)
      : mat?.pricePerGram && Number(mat.pricePerGram) > 0
      ? Number(mat.pricePerGram)
      : 150;
  const perSetWeight = Math.max(0, Number(item.modelWeight) || 0);
  const totalWeight = perSetWeight * qtySet;
  const totalSpoolCost = totalWeight * ppg;
  const colorName = mat?.color || item.customColor || "Standar";
  const colorHex = mat?.colorHex || item.customColorHex || (item.customColor ? "#a855f7" : "#64748b");
  const materialType = mat?.materialType || "PLA";
  const label = mat
    ? `${mat.brand || ""} ${materialType} • ${colorName}`.trim()
    : item.customPricePerGram
    ? `Kustom (@ Rp ${item.customPricePerGram}/g)`
    : `${materialType} • ${colorName}`;

  return {
    isMulticolor: false,
    qtySet,
    perSetWeight,
    totalWeight,
    totalSpoolCost,
    effectivePricePerGram: ppg,
    slots: [
      {
        id: "single",
        label,
        materialType,
        colorName,
        colorHex,
        weight: perSetWeight,
        pricePerGram: ppg,
        slotCost: perSetWeight * ppg,
      },
    ],
    summaryLabel: label,
  };
}
