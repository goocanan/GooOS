export interface ShortageItem {
  key: string;
  componentId: string | null;
  name: string;
  unit: string;
  requiredQty: number;
  unitPrice: number;
  stockQty: number | null;
  isUnknownStock: boolean;
  shortage: number | null;
  estimatedCost: number;
  projectList: string[];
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
  }>;
  components: Array<{
    id: string;
    name?: string | null;
    unit?: string | null;
    manualStockQty?: number | string | null;
    estimatedPrice?: number | string | null;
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
      projectCodes: Set<string>;
    }
  >();

  for (const item of params.bomItems) {
    if (item.itemType !== "component") continue;
    const proj = activeProjectMap.get(item.projectId);
    if (!proj) continue;

    const comp = item.componentId ? compMap.get(item.componentId) : null;
    const unit = String(item.unit || comp?.unit || "pcs").trim().toLowerCase();
    const compKey = item.componentId
      ? `comp:${item.componentId}`
      : `custom:${String(item.customName || item.id).trim().toLowerCase()}`;
    const key = `${compKey}::${unit}`;

    const rawStock = comp?.manualStockQty;
    const compUnit = String(comp?.unit || unit).trim().toLowerCase();
    const hasKnownStock =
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
    } else {
      grouped.set(key, {
        key,
        componentId: item.componentId || null,
        name: comp?.name || item.customName || item.id,
        unit,
        requiredQty: itemQty,
        unitPrice: itemPrice,
        stockQty: hasKnownStock ? Number(rawStock) : null,
        projectCodes: new Set([proj.code || proj.name || proj.id]),
      });
    }
  }

  const items: ShortageItem[] = Array.from(grouped.values())
    .map((entry) => {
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
        isUnknownStock,
        shortage,
        estimatedCost,
        projectList: Array.from(entry.projectCodes),
      };
    })
    .filter((entry) => entry.isUnknownStock || (entry.shortage ?? 0) > 0)
    .sort((a, b) => b.estimatedCost - a.estimatedCost);

  const shortageTotalCost = items
    .filter((i) => !i.isUnknownStock)
    .reduce((sum, i) => sum + i.estimatedCost, 0);
  const unknownTotalCost = items
    .filter((i) => i.isUnknownStock)
    .reduce((sum, i) => sum + i.estimatedCost, 0);

  return { items, shortageTotalCost, unknownTotalCost };
}
