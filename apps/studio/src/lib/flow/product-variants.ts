import type {
  FilamentMaterialRef,
  OrderComponentPart,
  OrderFilamentSlot,
} from "./order-parts";

export interface SubOptionFilamentOverride {
  printMode?: "single_color" | "multicolor";
  selectedMaterialId?: string | null;
  customMaterialType?: string | null;
  customPricePerGram?: number | string | null;
  customColor?: string | null;
  customColorHex?: string | null;
  modelWeight?: number | string | null;
  printingTime?: number | string | null;
  filamentSlots?: OrderFilamentSlot[];
}

export interface ProductSubOption {
  id: string;
  name: string;
  sku?: string | null;
  // Independent per-combination component items (3D parts + Non-3D parts)
  items?: any[];
  // Primary / single-part filament & color override (legacy fallback)
  printMode?: "single_color" | "multicolor";
  selectedMaterialId?: string | null;
  customMaterialType?: string | null;
  customPricePerGram?: number | string | null;
  customColor?: string | null;
  customColorHex?: string | null;
  overrideModelWeight?: number | string | null;
  overridePrintingTime?: number | string | null;
  filamentSlots?: OrderFilamentSlot[];
  // Per-3D-component filament override keyed by parent ComponentItem.id (legacy fallback)
  itemFilamentOverrides?: Record<string, SubOptionFilamentOverride>;
  // Independent packaging, tariffs, farm params, and pricing per leaf option
  packagingCost?: number | string | null;
  packagingConfig?: any;
  hardwareCost?: number | string | null;
  retailPricePerGram?: number | string | null;
  retailPricePerHour?: number | string | null;
  taxRate?: number | string | null;
  marginMode?: string | null;
  marginPercent?: number | null;
  /** Target net margin (%) used to auto-derive manualPrice: price = HPP / (1 - fee - margin) */
  targetNetMargin?: number | string | null;
  pricingMode?: string | null;
  electricityCostPerKwh?: number | string | null;
  printerPowerWatt?: number | string | null;
  wearCostPerHour?: number | string | null;
  operatorCostPerHour?: number | string | null;
  operatorMinutes?: number | string | null;
  failureRatePercent?: number | string | null;
  manualPrice?: number | string | null;
  // Cached computed fields saved on submit
  modelWeight?: number;
  printingTime?: number;
  qtyPart?: number;
  finalPrice?: number;
  suggestedPrice?: number;
  baseCost?: number;
  profit?: number;
  netRevenue?: number;
  taxAmount?: number;
  materialCost?: number;
  materialRetailCost?: number;
  printServiceCost?: number;
  retailSubtotal?: number;
  otherPartsCost?: number;
  totalHardwareCost?: number;
  energyCost?: number;
  wearCost?: number;
  laborCost?: number;
  failureCost?: number;
}

/**
 * Resolves a Level-1 Option combined with an optional Level-2 Sub-Option.
 * If the Sub-Option defines its own `items`, those are used directly (giving full
 * component-part and pricing independence per combination like AX vs AY).
 * Otherwise falls back to legacy filament/weight/duration overrides on the parent Option.
 */
export function resolveEffectiveOption<T extends Record<string, any>>(
  parentOption: T,
  subOption?: ProductSubOption | null
): T {
  if (!subOption) return parentOption;

  const hasSubItems = Array.isArray(subOption.items) && subOption.items.length > 0;
  const parentItems: any[] = Array.isArray(parentOption.items) ? parentOption.items : [];
  let appliedPrimaryFallback = false;

  const hasTopLevelOverride =
    subOption.selectedMaterialId !== undefined ||
    Boolean(subOption.customColor) ||
    Boolean(subOption.customColorHex) ||
    Boolean(subOption.customPricePerGram) ||
    (subOption.overrideModelWeight !== undefined &&
      subOption.overrideModelWeight !== null &&
      subOption.overrideModelWeight !== "") ||
    (subOption.overridePrintingTime !== undefined &&
      subOption.overridePrintingTime !== null &&
      subOption.overridePrintingTime !== "") ||
    subOption.printMode === "multicolor";

  const hasNumOverride = (v: unknown) =>
    v !== undefined && v !== null && v !== "" && !isNaN(Number(v));

  const resolvedItems = hasSubItems
    ? subOption.items!
    : parentItems.map((it: any) => {
        if (it?.partType === "non_3d") return it;

        const itemOverride = subOption.itemFilamentOverrides?.[it.id];
        if (itemOverride) {
          return {
            ...it,
            printMode: itemOverride.printMode || it.printMode || "single_color",
            selectedMaterialId:
              itemOverride.selectedMaterialId !== undefined
                ? itemOverride.selectedMaterialId
                : it.selectedMaterialId,
            customPricePerGram:
              itemOverride.customPricePerGram !== undefined
                ? itemOverride.customPricePerGram
                : it.customPricePerGram,
            customColor:
              itemOverride.customColor !== undefined ? itemOverride.customColor : it.customColor,
            customColorHex:
              itemOverride.customColorHex !== undefined
                ? itemOverride.customColorHex
                : it.customColorHex,
            modelWeight: hasNumOverride(itemOverride.modelWeight)
              ? Number(itemOverride.modelWeight)
              : it.modelWeight,
            printingTime: hasNumOverride(itemOverride.printingTime)
              ? Number(itemOverride.printingTime)
              : it.printingTime,
            filamentSlots:
              itemOverride.filamentSlots !== undefined
                ? itemOverride.filamentSlots
                : it.filamentSlots,
          };
        }

        if (!appliedPrimaryFallback && hasTopLevelOverride) {
          appliedPrimaryFallback = true;
          return {
            ...it,
            printMode: subOption.printMode || it.printMode || "single_color",
            selectedMaterialId:
              subOption.selectedMaterialId !== undefined
                ? subOption.selectedMaterialId
                : it.selectedMaterialId,
            customPricePerGram:
              subOption.customPricePerGram !== undefined
                ? subOption.customPricePerGram
                : it.customPricePerGram,
            customColor:
              subOption.customColor !== undefined ? subOption.customColor : it.customColor,
            customColorHex:
              subOption.customColorHex !== undefined ? subOption.customColorHex : it.customColorHex,
            modelWeight: hasNumOverride(subOption.overrideModelWeight)
              ? Number(subOption.overrideModelWeight)
              : it.modelWeight,
            printingTime: hasNumOverride(subOption.overridePrintingTime)
              ? Number(subOption.overridePrintingTime)
              : it.printingTime,
            filamentSlots:
              subOption.filamentSlots !== undefined ? subOption.filamentSlots : it.filamentSlots,
          };
        }

        return it;
      });

  const subManualPrice =
    subOption.manualPrice !== undefined &&
    subOption.manualPrice !== null &&
    subOption.manualPrice !== "" &&
    Number(subOption.manualPrice) > 0
      ? Number(subOption.manualPrice)
      : null;

  const pick = <K extends keyof ProductSubOption>(key: K, fallback: any) =>
    subOption[key] !== undefined ? subOption[key] : fallback;

  return {
    ...parentOption,
    name: `${parentOption.name || "Varian"} - ${subOption.name || "Sub"}`,
    sku: subOption.sku || parentOption.sku,
    items: resolvedItems,
    manualPrice: subManualPrice,
    packagingConfig: pick("packagingConfig", parentOption.packagingConfig),
    packagingCost:
      subOption.packagingCost !== undefined && subOption.packagingCost !== null
        ? subOption.packagingCost
        : parentOption.packagingCost,
    hardwareCost:
      subOption.hardwareCost !== undefined && subOption.hardwareCost !== null
        ? subOption.hardwareCost
        : parentOption.hardwareCost,
    retailPricePerGram: pick("retailPricePerGram", parentOption.retailPricePerGram),
    retailPricePerHour: pick("retailPricePerHour", parentOption.retailPricePerHour),
    taxRate: pick("taxRate", parentOption.taxRate),
    marginMode: pick("marginMode", parentOption.marginMode),
    marginPercent: pick("marginPercent", parentOption.marginPercent),
    pricingMode: pick("pricingMode", parentOption.pricingMode),
    electricityCostPerKwh: pick("electricityCostPerKwh", parentOption.electricityCostPerKwh),
    printerPowerWatt: pick("printerPowerWatt", parentOption.printerPowerWatt),
    wearCostPerHour: pick("wearCostPerHour", parentOption.wearCostPerHour),
    operatorCostPerHour: pick("operatorCostPerHour", parentOption.operatorCostPerHour),
    operatorMinutes: pick("operatorMinutes", parentOption.operatorMinutes),
    failureRatePercent: pick("failureRatePercent", parentOption.failureRatePercent),
    modelWeight: pick("modelWeight", parentOption.modelWeight),
    printingTime: pick("printingTime", parentOption.printingTime),
    qtyPart: pick("qtyPart", parentOption.qtyPart),
    finalPrice: subOption.finalPrice !== undefined ? subOption.finalPrice : undefined,
    suggestedPrice: subOption.suggestedPrice !== undefined ? subOption.suggestedPrice : undefined,
    baseCost: subOption.baseCost !== undefined ? subOption.baseCost : undefined,
    profit: subOption.profit !== undefined ? subOption.profit : undefined,
    netRevenue: subOption.netRevenue !== undefined ? subOption.netRevenue : undefined,
    otherPartsCost: subOption.otherPartsCost !== undefined ? subOption.otherPartsCost : undefined,
    totalHardwareCost:
      subOption.totalHardwareCost !== undefined ? subOption.totalHardwareCost : undefined,
  };
}

/**
 * Flattens all selectable combinations (Level-1 Option x Level-2 Sub-Option) for pricing/display/SKU checks.
 */
export function flattenProductVariantLeaves<T extends Record<string, any>>(
  options: T[] | undefined | null
): Array<{
  parentOption: T;
  parentIndex: number;
  subOption: ProductSubOption | null;
  subIndex: number;
  effectiveOption: T;
  label: string;
}> {
  if (!Array.isArray(options) || options.length === 0) return [];
  const leaves: Array<{
    parentOption: T;
    parentIndex: number;
    subOption: ProductSubOption | null;
    subIndex: number;
    effectiveOption: T;
    label: string;
  }> = [];

  options.forEach((opt, pIdx) => {
    const subs: ProductSubOption[] = Array.isArray(opt.subOptions) ? opt.subOptions : [];
    if (subs.length > 0) {
      subs.forEach((sub, sIdx) => {
        leaves.push({
          parentOption: opt,
          parentIndex: pIdx,
          subOption: sub,
          subIndex: sIdx,
          effectiveOption: resolveEffectiveOption(opt, sub),
          label: `${opt.name || `Opsi ${pIdx + 1}`} - ${sub.name || `Sub ${sIdx + 1}`}`,
        });
      });
    } else {
      leaves.push({
        parentOption: opt,
        parentIndex: pIdx,
        subOption: null,
        subIndex: -1,
        effectiveOption: opt,
        label: opt.name || `Opsi ${pIdx + 1}`,
      });
    }
  });

  return leaves;
}

/**
 * Returns compact color swatch dots and label for a Sub-Option card/chip.
 */
export function getSubOptionColorPreview(
  subOption: ProductSubOption,
  materials: FilamentMaterialRef[],
  parentFirst3DItem?: { id?: string | null }
): { isMulticolor: boolean; dots: string[]; label: string } {
  const firstOwn3D = Array.isArray(subOption.items)
    ? subOption.items.find((it: any) => it?.partType !== "non_3d")
    : undefined;
  const firstOverride = parentFirst3DItem?.id
    ? subOption.itemFilamentOverrides?.[parentFirst3DItem.id]
    : undefined;
  const source = firstOwn3D || firstOverride || subOption;

  if (source.printMode === "multicolor" && Array.isArray(source.filamentSlots) && source.filamentSlots.length > 0) {
    const dots = source.filamentSlots.map((fs: OrderFilamentSlot) => {
      const mat = materials.find((m) => m.id === fs.selectedMaterialId);
      return mat?.colorHex || fs.customColorHex || "#a855f7";
    });
    return {
      isMulticolor: true,
      dots,
      label: `Multicolor (${source.filamentSlots.length})`,
    };
  }

  const mat = materials.find((m) => m.id === source.selectedMaterialId);
  if (mat) {
    return {
      isMulticolor: false,
      dots: [mat.colorHex || "#10b981"],
      label: `${mat.color || "Spool"} (${mat.materialType || "PLA"})`,
    };
  }

  if (source.customColor || source.customColorHex) {
    return {
      isMulticolor: false,
      dots: [source.customColorHex || "#64748b"],
      label: source.customColor || "Kustom",
    };
  }

  return {
    isMulticolor: false,
    dots: ["#64748b"],
    label: "Ikut Induk",
  };
}
