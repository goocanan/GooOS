export interface ShortageItem {
  key: string;
  componentId: string | null;
  name: string;
  unit: string;
  requiredQty: number;
  unitPrice: number;
  stockQty: number | null;
  status: "belum_punya" | "cek_stok" | "kurang";
  isBelumPunya: boolean;
  isUnknownStock: boolean;
  shortage: number | null;
  estimatedCost: number;
  projectList: string[];
  storeLink: string | null;
  priceCheckedDate: string | null;
}

export interface ShortageResult {
  items: ShortageItem[];
  shortageTotalCost: number;
  unknownTotalCost: number;
}

export function calculateHarusDibeli(params: {
  projects: Array<{ id: string; code?: string | null; name?: string | null; status?: string | null }>;
  bomItems: Array<{
    id: string;
    projectId: string;
    componentId?: string | null;
    customName?: string | null;
    itemType?: string | null;
    unit?: string | null;
    requiredQty?: number | string | null;
    estimatedUnitPrice?: number | string | null;
    stockStatus?: string | null;
    storeLink?: string | null;
    priceCheckedDate?: string | null;
  }>;
  components: Array<{
    id: string;
    name?: string | null;
    unit?: string | null;
    manualStockQty?: number | string | null;
    estimatedPrice?: number | string | null;
    stockSource?: string | null;
    externalApp?: string | null;
    externalId?: string | null;
  }>;
}): ShortageResult {
  const compMap = new Map(params.components.map((c) => [c.id, c]));
  const activeProjects = params.projects.filter((p) => p.status === "active");
  const activeProjectMap = new Map(activeProjects.map((p) => [p.id, p]));

  const grouped = new Map<
    string,
    {
      key: string;
      componentId: string | null;
      name: string;
      unit: string;
      requiredQty: number;
      unitPrice: number;
      stockQty: number | null;
      isBelumPunya: boolean;
      projectCodes: Set<string>;
      storeLink: string | null;
      priceCheckedDate: string | null;
    }
  >();

  for (const item of params.bomItems) {
    if (item.itemType !== "component") continue;
    const proj = activeProjectMap.get(item.projectId);
    if (!proj) continue;

    const comp = item.componentId ? compMap.get(item.componentId) : null;
    const isLinkedToGooFlow = Boolean(
      comp && comp.externalApp === "GooFlow" && comp.externalId
    );
    const isBelumPunya = !item.componentId || !isLinkedToGooFlow;
    const unit = String(item.unit || comp?.unit || "pcs").trim().toLowerCase();
    const compKey = item.componentId
      ? `comp:${item.componentId}`
      : `belum_punya:${String(item.customName || item.id).trim().toLowerCase()}`;
    const key = `${compKey}::${unit}`;

    const rawStock = isLinkedToGooFlow ? comp?.manualStockQty : null;
    const compUnit = String(comp?.unit || unit).trim().toLowerCase();
    const hasKnownStock =
      !isBelumPunya &&
      comp != null &&
      rawStock !== null &&
      rawStock !== undefined &&
      String(rawStock).trim() !== "" &&
      !Number.isNaN(Number(rawStock)) &&
      compUnit === unit;

    const existing = grouped.get(key);
    const itemQty = Number(item.requiredQty || 0);
    const itemPrice = Number(item.estimatedUnitPrice || comp?.estimatedPrice || 0);

    if (existing) {
      existing.requiredQty += itemQty;
      if (existing.unitPrice === 0 && itemPrice > 0) existing.unitPrice = itemPrice;
      existing.projectCodes.add(proj.code || proj.name || proj.id);
      if (!existing.storeLink && item.storeLink) existing.storeLink = item.storeLink;
      if (!existing.priceCheckedDate && item.priceCheckedDate) existing.priceCheckedDate = item.priceCheckedDate;
    } else {
      grouped.set(key, {
        key,
        componentId: item.componentId || null,
        name: comp?.name || item.customName || item.id,
        unit,
        requiredQty: itemQty,
        unitPrice: itemPrice,
        stockQty: hasKnownStock ? Number(rawStock) : null,
        isBelumPunya,
        projectCodes: new Set([proj.code || proj.name || proj.id]),
        storeLink: item.storeLink || null,
        priceCheckedDate: item.priceCheckedDate || null,
      });
    }
  }

  const items: ShortageItem[] = Array.from(grouped.values())
    .map((entry) => {
      if (entry.isBelumPunya) {
        return {
          key: entry.key,
          componentId: null,
          name: entry.name,
          unit: entry.unit,
          requiredQty: entry.requiredQty,
          unitPrice: entry.unitPrice,
          stockQty: null,
          status: "belum_punya" as const,
          isBelumPunya: true,
          isUnknownStock: false,
          shortage: entry.requiredQty,
          estimatedCost: entry.requiredQty * entry.unitPrice,
          projectList: Array.from(entry.projectCodes),
          storeLink: entry.storeLink,
          priceCheckedDate: entry.priceCheckedDate,
        };
      }

      const isUnknownStock = entry.stockQty === null;
      const shortage = isUnknownStock
        ? null
        : Math.max(0, entry.requiredQty - entry.stockQty!);
      const estimatedCost = isUnknownStock
        ? entry.requiredQty * entry.unitPrice
        : shortage! * entry.unitPrice;
      return {
        key: entry.key,
        componentId: entry.componentId,
        name: entry.name,
        unit: entry.unit,
        requiredQty: entry.requiredQty,
        unitPrice: entry.unitPrice,
        stockQty: entry.stockQty,
        status: isUnknownStock ? ("cek_stok" as const) : ("kurang" as const),
        isBelumPunya: false,
        isUnknownStock,
        shortage,
        estimatedCost,
        projectList: Array.from(entry.projectCodes),
        storeLink: entry.storeLink,
        priceCheckedDate: entry.priceCheckedDate,
      };
    })
    .filter(
      (entry) => entry.isBelumPunya || entry.isUnknownStock || (entry.shortage ?? 0) > 0
    )
    .sort((a, b) => b.estimatedCost - a.estimatedCost);

  const shortageTotalCost = items
    .filter((i) => !i.isUnknownStock)
    .reduce((sum, i) => sum + i.estimatedCost, 0);
  const unknownTotalCost = items
    .filter((i) => i.isUnknownStock)
    .reduce((sum, i) => sum + i.estimatedCost, 0);

  return { items, shortageTotalCost, unknownTotalCost };
}
