/**
 * Shared types & pricing math for multi-item Invoice Transactions,
 * shipping deduction, equal discount distribution, and marketplace savings tracking.
 */

export interface TransactionInvoiceItemInput {
  id: string;
  description: string;
  category: string;
  quantity: number;
  unitPrice: number; // Harga asli satuan (dipakai untuk nilai stok di inventaris)
  partCategory?: string | null;
  printerId?: string | null;
  condition?: string | null;
  size?: string | null;
  productLink?: string | null;
  brand?: string | null;
  model?: string | null;
  materialType?: string | null;
  color?: string | null;
  colorHex?: string | null;
  initialWeight?: number | null;
  inventoryId?: string | null;
  inventoryIds?: string[];
  assetId?: string | null;
}

export interface ComputedInvoiceItem extends TransactionInvoiceItemInput {
  originalTotal: number;
  discountShare: number;
  netTotal: number;
  effectiveUnitPrice: number;
}

export interface InvoicePricingBreakdown {
  originalTotal: number;
  shippingCost: number;
  otherFee: number;
  totalPaid: number;
  subtotalAfterShipping: number;
  discountTotal: number;
  extraFeeTotal: number;
  discountPercent: number;
  items: ComputedInvoiceItem[];
}

export const MARKETPLACE_SOURCES = [
  { value: "shopee", label: "Shopee" },
  { value: "tokopedia", label: "Tokopedia" },
  { value: "tiktok", label: "TikTok Shop" },
  { value: "blibli", label: "Blibli" },
  { value: "lazada", label: "Lazada" },
  { value: "direct", label: "Offline / Toko Langsung" },
  { value: "other", label: "Marketplace Lainnya" },
] as const;

export function getMarketplaceSourceLabel(source?: string | null): string {
  if (!source) return "Marketplace";
  const found = MARKETPLACE_SOURCES.find(
    (s) => s.value.toLowerCase() === source.toLowerCase()
  );
  return found ? found.label : source;
}

/**
 * Distributes `discountTotal` equally across invoice items (water-filling so
 * cheaper items are capped at their `originalTotal` and never become negative).
 */
export function distributeDiscountEqually(
  originalLineTotals: number[],
  discountTotal: number
): number[] {
  const count = originalLineTotals.length;
  if (count === 0 || discountTotal <= 0) {
    return originalLineTotals.map(() => 0);
  }

  const shares = new Array<number>(count).fill(0);
  const capped = new Array<boolean>(count).fill(false);
  let remainingDiscount = Math.max(0, discountTotal);

  while (remainingDiscount > 0.0001) {
    const activeIndices: number[] = [];
    for (let i = 0; i < count; i++) {
      if (!capped[i] && originalLineTotals[i]! - shares[i]! > 0.0001) {
        activeIndices.push(i);
      }
    }
    if (activeIndices.length === 0) break;

    const equalSlice = remainingDiscount / activeIndices.length;
    let newlyCapped = false;

    for (const idx of activeIndices) {
      const capacity = originalLineTotals[idx]! - shares[idx]!;
      if (capacity <= equalSlice + 0.0001) {
        shares[idx] = originalLineTotals[idx]!;
        remainingDiscount -= capacity;
        capped[idx] = true;
        newlyCapped = true;
      }
    }

    if (!newlyCapped) {
      for (const idx of activeIndices) {
        shares[idx] = shares[idx]! + equalSlice;
      }
      remainingDiscount = 0;
    }
  }

  // Round cleanly to integer Rupiah while keeping total reconciled
  const rounded = shares.map((s) => Math.round(s));
  const targetSum = Math.min(
    Math.round(discountTotal),
    Math.round(originalLineTotals.reduce((acc, v) => acc + v, 0))
  );
  let diff = targetSum - rounded.reduce((acc, v) => acc + v, 0);

  if (diff !== 0) {
    for (let i = count - 1; i >= 0 && diff !== 0; i--) {
      if (diff > 0 && rounded[i]! < originalLineTotals[i]!) {
        const add = Math.min(diff, Math.round(originalLineTotals[i]!) - rounded[i]!);
        rounded[i] = rounded[i]! + add;
        diff -= add;
      } else if (diff < 0 && rounded[i]! > 0) {
        const sub = Math.min(Math.abs(diff), rounded[i]!);
        rounded[i] = rounded[i]! - sub;
        diff += sub;
      }
    }
  }

  return rounded;
}

export function calculateInvoicePricingBreakdown(
  rawItems: TransactionInvoiceItemInput[],
  shippingCostInput: number | string | null | undefined,
  totalPaidInput: number | string | null | undefined,
  otherFeeInput: number | string | null | undefined = 0
): InvoicePricingBreakdown {
  const normalized = rawItems.map((item) => {
    const quantity = Math.max(1, Math.round(Number(item.quantity) || 1));
    const unitPrice = Math.max(0, Number(item.unitPrice) || 0);
    const originalTotal = unitPrice * quantity;
    return {
      ...item,
      quantity,
      unitPrice,
      originalTotal,
    };
  });

  const originalTotal = normalized.reduce((acc, it) => acc + it.originalTotal, 0);
  const shippingCost = Math.max(0, Number(shippingCostInput) || 0);
  const otherFee = Math.max(0, Number(otherFeeInput) || 0);
  const totalPaid = Math.max(0, Number(totalPaidInput) || 0);
  const subtotalAfterShipping = Math.max(0, totalPaid - shippingCost - otherFee);

  const discountTotal =
    subtotalAfterShipping < originalTotal
      ? Math.max(0, originalTotal - subtotalAfterShipping)
      : 0;
  const extraFeeTotal =
    subtotalAfterShipping > originalTotal
      ? Math.max(0, subtotalAfterShipping - originalTotal)
      : 0;
  const discountPercent =
    originalTotal > 0 && discountTotal > 0
      ? Number(((discountTotal / originalTotal) * 100).toFixed(1))
      : 0;

  const shares = distributeDiscountEqually(
    normalized.map((it) => it.originalTotal),
    discountTotal
  );

  const items: ComputedInvoiceItem[] = normalized.map((it, idx) => {
    const discountShare = shares[idx] ?? 0;
    const netTotal = Math.max(0, it.originalTotal - discountShare);
    const effectiveUnitPrice = it.quantity > 0 ? netTotal / it.quantity : netTotal;
    return {
      ...it,
      discountShare,
      netTotal,
      effectiveUnitPrice,
    };
  });

  return {
    originalTotal,
    shippingCost,
    otherFee,
    totalPaid,
    subtotalAfterShipping,
    discountTotal,
    extraFeeTotal,
    discountPercent,
    items,
  };
}

export function deriveInvoiceCategory(items: Array<{ category?: string }>): string {
  const categories = Array.from(
    new Set(
      items
        .map((it) => (it.category === "parts" ? "printer_part" : it.category || "other"))
        .filter(Boolean)
    )
  );
  if (categories.length === 1) return categories[0]!;
  if (categories.length > 1) return "multi_item";
  return "other";
}

export function deriveInvoiceDescription(
  customDesc: string | null | undefined,
  marketplaceSource: string | null | undefined,
  invoiceNumber: string | null | undefined,
  items: Array<{ description?: string; quantity?: number }>,
  storeName?: string | null
): string {
  if (customDesc && customDesc.trim()) return customDesc.trim();
  const itemSummary = items
    .map((it) => {
      const name = (it.description || "Item").trim();
      return (it.quantity || 1) > 1 ? `${name} (x${it.quantity})` : name;
    })
    .filter(Boolean)
    .slice(0, 3)
    .join(", ");
  const extraCount = items.length > 3 ? ` +${items.length - 3} item lainnya` : "";
  const prefixParts: string[] = [];
  if (marketplaceSource) prefixParts.push(getMarketplaceSourceLabel(marketplaceSource));
  if (storeName && storeName.trim()) prefixParts.push(storeName.trim());
  if (invoiceNumber && invoiceNumber.trim()) prefixParts.push(`#${invoiceNumber.trim()}`);
  const prefix = prefixParts.length > 0 ? `[${prefixParts.join(" • ")}] ` : "";
  return `${prefix}${itemSummary}${extraCount}`.trim() || "Transaksi Invoice";
}
