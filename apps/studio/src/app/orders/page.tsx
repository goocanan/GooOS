"use client";

import { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { GooNavbar } from "@/components/GooNavbar";
import { useGooSettings } from "@/hooks/use-goo-settings";
import { useDemoMode } from "@/hooks/use-demo-mode";
import { DemoReadOnlyModal } from "@/components/DemoNoticeBanner";
import {
  todayLocalDate,
  jakartaDateFromTimestamp,
} from "@/lib/flow/order-date";
import {
  Plus,
  Minus,
  Trash2,
  Edit2,
  Eye,
  Search,
  Package,
  User,
  Clock,
  Calendar,
  Layers,
  Scale,
  Printer,
  Copy,
  Check,
  X,
  Store,
  ShoppingBag,
  MessageCircle,
  AlertTriangle,
  FileText,
  DollarSign,
  Coins,
  Sparkles,
  Lock,
  Unlock,
  RotateCcw,
  BookOpen,
  ChevronDown,
  ChevronUp,
  FolderPlus,
  ArrowRight,
  ExternalLink,
  SlidersHorizontal,
  LayoutGrid,
  List,
  Package2,
  Share2,
  TrendingUp,
  Zap,
  Wrench,
  Boxes,
  ArrowLeft,
  CheckCircle2,
  Info,
} from "lucide-react";
import {
  normalizeQuotationMaterialName,
  getLayerUnitPrice,
  getBasePrintPrice,
  getMarketplaceUnits,
  getLayerAdjustedPrice,
  formatIDR,
} from "@/lib/flow/pricing";
import {
  type OrderComponentPart,
  type OrderPackagingConfig,
  type FlowAssetItem,
  type OrderStockReadinessResult,
  PACKAGING_SLOTS,
  type PackagingSlotKey,
  type OrderPackagingExtraItem,
  isPartStockAsset,
  isPackagingStockAsset,
  calculatePackagingCost,
  splitPackagingAssetsBySlot,
  normalizeOrderComponents,
  normalizeOrderPackaging,
  evaluateOrderStockReadiness,
  compute3DPartFilamentSummary,
} from "@/lib/flow/order-parts";
import {
  buildAssetVersionInfoMap,
  formatAssetVersionShort,
} from "@/lib/flow/asset-versions";
import {
  resolveEffectiveOption,
  flattenProductVariantLeaves,
} from "@/lib/flow/product-variants";

// ============================================================================
// TYPES
// ============================================================================
interface OrderItem {
  id: string;
  orderId: string;
  inventoryId?: string | null;
  weightUsed: number;
  cost: number;
}

interface Order {
  id: string;
  workspaceId?: string;
  userId?: string;
  orderNumber: string;
  modelName: string;
  sku?: string | null;
  clientName: string;
  status: string;
  progress: number;
  price: number;
  source: string;
  materialType: string | null;
  materialColor: string | null;
  quantity: number;
  qtyPart: number;
  infill: string | null;
  layerHeight: string | null;
  weight: number | null;
  time: number | null;
  dueDate: string | null;
  /** Tanggal order masuk (YYYY-MM-DD). Null pada order lama = pakai createdAt. */
  orderDate?: string | null;
  modelImageUrl?: string | null;
  batchId?: string | null;
  errorMessage?: string | null;
  createdAt: string;
  items?: OrderItem[];
  components?: OrderComponentPart[];
  packaging?: OrderPackagingConfig;
}

interface SpoolItem {
  id: string;
  sku?: string | null;
  brand: string;
  materialType: string;
  color: string;
  currentWeight: number;
  pricePerGram: number;
  initialWeight?: number | null;
  storeName?: string | null;
}

interface ProductItem {
  id: string;
  name: string;
  sku: string | null;
  category: string | null;
  modelWeight: number;
  printingTime: number;
  finalPrice: number | null;
  manualPrice: number | null;
  qtyPart: number | null;
  infill: string | null;
  layerHeight: string | null;
  imageUrl: string | null;
  description: string | null;
  packagingCost?: number | null;
  hardwareCost?: number | null;
  items?: any[];
  options?: any[];
}

interface BasketItem {
  id: number;
  modelName: string;
  sku?: string | null;
  weight: number;
  time: number;
  qtyOrder: number;
  qtyPart: number;
  infill: string;
  layerHeight: string;
  materialType: string;
  materialColor: string;
  selectedSpoolId: string | null;
  price: number;
  isLocked: boolean;
  dueDate: string;
  source: string;
  modelImageUrl: string | null;
  packagingCost?: number;
  hardwareCost?: number;
  components?: OrderComponentPart[];
  packaging?: OrderPackagingConfig;
}

// Source Configuration
const SOURCE_CONFIG: Record<
  string,
  { label: string; color: string; Icon: any }
> = {
  tokopedia: {
    label: "Tokopedia",
    color: "text-emerald-400 bg-emerald-500/10 border-emerald-500/20",
    Icon: Store,
  },
  shopee: {
    label: "Shopee",
    color: "text-orange-400 bg-orange-500/10 border-orange-500/20",
    Icon: ShoppingBag,
  },
  direct: {
    label: "Direct Sale",
    color: "text-sky-400 bg-sky-500/10 border-sky-500/20",
    Icon: User,
  },
  whatsapp: {
    label: "WhatsApp",
    color: "text-teal-400 bg-teal-500/10 border-teal-500/20",
    Icon: MessageCircle,
  },
};

const ORDER_STATUS: Record<
  string,
  { label: string; colorClass: string; selectClass: string }
> = {
  pending: {
    label: "Pending",
    colorClass: "text-amber-400 border-amber-400/30 bg-amber-500/10",
    selectClass: "text-amber-400 border-amber-500/30",
  },
  queued: {
    label: "Queued",
    colorClass: "text-slate-300 border-slate-700 bg-slate-800/40",
    selectClass: "text-slate-300 border-slate-700",
  },
  printing: {
    label: "Printing",
    colorClass: "text-blue-400 border-blue-400/30 bg-blue-500/10",
    selectClass: "text-blue-400 border-blue-500/30",
  },
  printed: {
    label: "Printed",
    colorClass: "text-indigo-400 border-indigo-400/30 bg-indigo-500/10",
    selectClass: "text-indigo-400 border-indigo-500/30",
  },
  completed: {
    label: "Completed",
    colorClass: "text-emerald-400 border-emerald-400/30 bg-emerald-500/10",
    selectClass: "text-emerald-400 border-emerald-500/30",
  },
  shipped: {
    label: "Shipped",
    colorClass: "text-purple-400 border-purple-400/30 bg-purple-500/10",
    selectClass: "text-purple-400 border-purple-500/30",
  },
  failed: {
    label: "Failed",
    colorClass: "text-rose-400 border-rose-400/30 bg-rose-500/10",
    selectClass: "text-rose-400 border-rose-500/30",
  },
  cancelled: {
    label: "Cancelled",
    colorClass: "text-slate-500 border-slate-800 bg-slate-900/40",
    selectClass: "text-slate-500 border-slate-800",
  },
};

// Helper untuk menghitung Biaya Modal Riil (HPP Riil) sebuah pesanan
// HPP Riil = Biaya Bahan Filamen + Biaya Listrik PLN + Biaya Aus Mesin + Biaya Kemasan/Dus
function calculateOrderRealCost(
  order: Order,
  settings: any,
  spools: SpoolItem[] = []
): {
  realHpp: number;
  materialCost: number;
  energyCost: number;
  wearCost: number;
  packagingCost: number;
} {
  const qty = Math.max(1, Number(order.quantity || 1));
  const weightPerUnit = Number(
    order.weight ||
      (order.items && order.items[0] && order.items[0].weightUsed
        ? order.items[0].weightUsed / qty
        : 0)
  );
  const timePerUnit = Number(order.time || 0);
  const totalWeight = Math.max(
    weightPerUnit * qty,
    order.items?.reduce((s, it) => s + (it.weightUsed || 0), 0) || 0
  );
  const totalTime = timePerUnit * qty;

  // 1. Modal Bahan Baku Filamen
  let ppg = 150;
  const invId = order.items?.[0]?.inventoryId;
  if (invId) {
    const sp = spools.find((s) => s.id === invId);
    if (sp?.pricePerGram) ppg = sp.pricePerGram;
  } else {
    const matched =
      spools.find(
        (s) =>
          s.materialType?.toLowerCase() === order.materialType?.toLowerCase() &&
          s.color?.toLowerCase() === order.materialColor?.toLowerCase()
      ) ||
      spools.find(
        (s) => s.materialType?.toLowerCase() === order.materialType?.toLowerCase()
      );
    if (matched?.pricePerGram) ppg = matched.pricePerGram;
  }

  let materialCost = 0;
  if (order.items && order.items.length > 0) {
    const sumCost = order.items.reduce((s, it) => s + (it.cost || 0), 0);
    const sumWeight = order.items.reduce((s, it) => s + (it.weightUsed || 0), 0);
    if (sumWeight >= totalWeight && sumCost > 0) {
      materialCost = sumCost;
    } else if (sumCost > 0 && totalWeight > sumWeight) {
      materialCost = Math.round(totalWeight * ppg);
    } else if (sumCost > 0) {
      materialCost = sumCost;
    }
  }
  if (materialCost === 0 && totalWeight > 0) {
    materialCost = Math.round(totalWeight * ppg);
  }

  // 2. Biaya Listrik PLN
  const printerWatt = Number(settings?.printerPowerWatt || 150);
  const printerKw = printerWatt / 1000;
  const electricityRate = Number(settings?.electricityCostPerKwh || 1500);
  const energyCost = Math.round(totalTime * printerKw * electricityRate);

  // 3. Biaya Depresiasi / Aus Mesin
  const wearRate = Number(settings?.wearCostPerHour || 500);
  const wearCost = Math.round(totalTime * wearRate);

  // 4. Biaya Dus / Kemasan
  const packagingCost = totalWeight > 0 ? 2000 : 0;

  const realHpp = materialCost + energyCost + wearCost + packagingCost;

  return {
    realHpp,
    materialCost,
    energyCost,
    wearCost,
    packagingCost,
  };
}

export default function OrdersPage() {
  const [viewMode, setViewMode] = useState<"cards" | "table">("cards");
  const [orders, setOrders] = useState<Order[]>([]);
  const [spools, setSpools] = useState<SpoolItem[]>([]);

  const [products, setProducts] = useState<ProductItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const { settings } = useGooSettings();
  const { isDemo, blockDemoAction, showDemoModal, setShowDemoModal, blockedAction } = useDemoMode();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  useEffect(() => {
    try {
      const saved = localStorage.getItem("gooos_orders_filter");
      if (saved) setStatusFilter(saved);
    } catch (e) {}
  }, []);

  const handleSetStatusFilter = (st: string) => {
    setStatusFilter(st);
    try { localStorage.setItem("gooos_orders_filter", st); } catch (e) {}
  };
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Saved Clients & Autocomplete
  const [savedClients, setSavedClients] = useState<string[]>([]);

  useEffect(() => {
    try {
      const stored = localStorage.getItem("gooos_saved_clients");
      if (stored) {
        setSavedClients(JSON.parse(stored));
      }
    } catch (e) {}
  }, []);

  const saveClientName = (name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    setSavedClients((prev) => {
      const updated = Array.from(new Set([trimmed, ...prev])).slice(0, 50);
      try {
        localStorage.setItem("gooos_saved_clients", JSON.stringify(updated));
      } catch (e) {}
      return updated;
    });
  };

  // Print Order Slip state
  const [printOrderData, setPrintOrderData] = useState<{ isBatch: boolean; data: any } | null>(null);

  const formatOrderDate = (dateStr?: string) => {
    if (!dateStr) return "-";
    try {
      const d = new Date(dateStr);
      return d.toLocaleDateString("id-ID", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return dateStr;
    }
  };

  /**
   * Tanggal order masuk yang ditampilkan:
   * - orderDate (input manual) → format tanggal saja, tanpa jam
   * - belum ada orderDate (order lama) → fallback ke createdAt lengkap dengan jam
   */
  const formatOrderIncomingDate = (order?: {
    orderDate?: string | null;
    createdAt?: string;
  } | null) => {
    if (!order) return "-";
    if (order.orderDate) {
      const d = new Date(`${order.orderDate}T00:00:00`);
      if (!isNaN(d.getTime())) {
        return d.toLocaleDateString("id-ID", {
          day: "2-digit",
          month: "short",
          year: "numeric",
        });
      }
    }
    return formatOrderDate(order.createdAt);
  };

  /** Tanggal order masuk untuk keperluan sorting (orderDate diutamakan). */
  const orderIncomingTime = (order?: {
    orderDate?: string | null;
    createdAt?: string;
  } | null) => {
    if (!order) return 0;
    if (order.orderDate) {
      const t = new Date(`${order.orderDate}T00:00:00`).getTime();
      if (!isNaN(t)) return t;
    }
    return new Date(order.createdAt || 0).getTime();
  };

  // Modals state
  const [isCalculatorOpen, setIsCalculatorOpen] = useState(false);
  const [editingOrder, setEditingOrder] = useState<Order | null>(null);
  const [exportOrder, setExportOrder] = useState<any | null>(null);
  const [exportMarketplaceOption, setExportMarketplaceOption] = useState<string>("auto");
  const handleOpenExportOrder = (orderOrGroup: any) => {
    setExportMarketplaceOption("auto");
    setExportOrder(orderOrGroup);
  };
  const [isCatalogOpen, setIsCatalogOpen] = useState(false);
  const [activeCatalogCategory, setActiveCatalogCategory] = useState("Semua");
  const [showAnalysis, setShowAnalysis] = useState(true);
  const [showAdvancedFarmParams, setShowAdvancedFarmParams] = useState(false);
  const [packagingCost, setPackagingCost] = useState<number>(0);
  const [hardwareCost, setHardwareCost] = useState<number>(0);
  const [customElectricityRate, setCustomElectricityRate] = useState<number | null>(null);
  const [customPrinterWatt, setCustomPrinterWatt] = useState<number | null>(null);
  const [customWearRate, setCustomWearRate] = useState<number | null>(null);
  const [copiedQuote, setCopiedQuote] = useState(false);
  const [copiedBasketItemId, setCopiedBasketItemId] = useState<number | null>(null);

  // Print Order Queue State (Cetak list pesanan dengan status selain complete)
  const [isPrintQueueOpen, setIsPrintQueueOpen] = useState(false);
  const [printQueueFilter, setPrintQueueFilter] = useState("all_active");
  const [printQueueSort, setPrintQueueSort] = useState<"oldest" | "newest">("oldest");
  const [printQueueSearch, setPrintQueueSearch] = useState("");
  const [incomeModal, setIncomeModal] = useState<{
    open: boolean;
    type: "single" | "batch";
    id: string | null;
    status: string;
    initialValue: number;
    income: number | string;
  }>({
    open: false,
    type: "single",
    id: null,
    status: "",
    initialValue: 0,
    income: 0,
  });

  // Calculator Form state
  const [modelName, setModelName] = useState("");
  const [modelSku, setModelSku] = useState("");
  const [clientName, setClientName] = useState("");
  const [source, setSource] = useState("direct");
  const [selectedMaterialType, setSelectedMaterialType] = useState("PLA");
  const [selectedSpoolId, setSelectedSpoolId] = useState<string | null>(null);
  const [materialColor, setMaterialColor] = useState("Black");
  const [qtyPart, setQtyPart] = useState(1);
  const [qtyOrder, setQtyOrder] = useState(1);
  const [weight, setWeight] = useState(125);
  const [time, setTime] = useState(4.5);
  const [infill, setInfill] = useState("15");
  const [layerHeight, setLayerHeight] = useState("0.20");
  const [dueDate, setDueDate] = useState("");
  const [orderDate, setOrderDate] = useState<string>(() => todayLocalDate());
  const [modelImageUrl, setModelImageUrl] = useState<string | null>(null);
  const [isLocked, setIsLocked] = useState(true);
  const [manualPrice, setManualPrice] = useState<number>(0);
  const [basket, setBasket] = useState<BasketItem[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [expandedCatalogProductId, setExpandedCatalogProductId] = useState<string | null>(null);

  // Stock Assets, Non-3D Component Parts & Packaging state
  const [assets, setAssets] = useState<FlowAssetItem[]>([]);
  const [onlyUnreadyFilter, setOnlyUnreadyFilter] = useState(false);
  const [orderComponents, setOrderComponents] = useState<OrderComponentPart[]>([]);
  const [orderPackaging, setOrderPackaging] = useState<OrderPackagingConfig>({});
  const [detailOrder, setDetailOrder] = useState<Order | null>(null);
  const [detailComponents, setDetailComponents] = useState<OrderComponentPart[]>([]);
  const [detailPackaging, setDetailPackaging] = useState<OrderPackagingConfig>({});
  const [isSavingDetail, setIsSavingDetail] = useState(false);
  const [pendingProductSelection, setPendingProductSelection] = useState<{
    productId: string;
    optionId?: string | null;
    subOptionId?: string | null;
  } | null>(null);

  const partStockAssets = useMemo(() => assets.filter(isPartStockAsset), [assets]);
  const assetVersionInfoMap = useMemo(
    () => buildAssetVersionInfoMap(assets),
    [assets]
  );

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  // Fetch all data
  async function loadData() {
    try {
      setLoading(true);
      const [ordersRes, inventoryRes, productsRes, assetsRes] = await Promise.all([
        fetch("/api/flow/orders"),
        fetch("/api/flow/inventory"),
        fetch("/api/flow/products"),
        fetch("/api/flow/assets"),
      ]);

      const [ordersJson, inventoryJson, productsJson, assetsJson] = await Promise.all([
        ordersRes.json(),
        inventoryRes.json(),
        productsRes.json(),
        assetsRes.json(),
      ]);

      if (ordersJson.success) {
        setOrders(ordersJson.data);
        const existingNames = ordersJson.data
          .map((o: Order) => o.clientName?.trim())
          .filter(Boolean);
        if (existingNames.length > 0) {
          setSavedClients((prev) => {
            const merged = Array.from(new Set([...prev, ...existingNames])).slice(0, 50);
            try { localStorage.setItem("gooos_saved_clients", JSON.stringify(merged)); } catch (e) {}
            return merged;
          });
        }
      }
      if (inventoryJson.success) setSpools(inventoryJson.data);
      if (productsJson.success) setProducts(productsJson.data);
      if (assetsJson.success) setAssets(assetsJson.data || []);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  // Handle incoming query parameters (e.g. from Product Catalog "Cetak Pesanan")
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const openNew = params.get("openNew");
    const urlModelName = params.get("modelName");

    if (openNew === "true" || urlModelName) {
      const urlSku = params.get("sku") || "";
      const urlWeight = params.get("weight");
      const urlTime = params.get("time");
      const urlPrice = params.get("price");
      const urlImage = params.get("imageUrl");
      const urlQtyPart = params.get("qtyPart");
      const urlInfill = params.get("infill");
      const urlLayerHeight = params.get("layerHeight");
      const urlPackagingCost = params.get("packagingCost");
      const urlHardwareCost = params.get("hardwareCost");
      const urlProductId = params.get("productId");
      const urlOptionId = params.get("optionId");
      const urlSubOptionId = params.get("subOptionId");

      setEditingOrder(null);
      if (urlModelName) setModelName(decodeURIComponent(urlModelName));
      if (urlSku) setModelSku(decodeURIComponent(urlSku));
      if (urlWeight) setWeight(Number(urlWeight) || 125);
      if (urlTime) setTime(Number(urlTime) || 4.5);
      if (urlPrice && Number(urlPrice) > 0) {
        setManualPrice(Number(urlPrice));
        setIsLocked(false);
      }
      if (urlImage) setModelImageUrl(decodeURIComponent(urlImage));
      if (urlQtyPart) setQtyPart(Number(urlQtyPart) || 1);
      if (urlInfill) setInfill(decodeURIComponent(urlInfill).replace("%", ""));
      if (urlLayerHeight) setLayerHeight(decodeURIComponent(urlLayerHeight));
      if (urlPackagingCost !== null) setPackagingCost(Math.max(0, Number(urlPackagingCost) || 0));
      if (urlHardwareCost !== null) setHardwareCost(Math.max(0, Number(urlHardwareCost) || 0));

      if (urlProductId) {
        setPendingProductSelection({
          productId: urlProductId,
          optionId: urlOptionId,
          subOptionId: urlSubOptionId,
        });
      } else {
        setOrderComponents([]);
        setOrderPackaging({});
      }

      setClientName("");
      setSource("direct");
      setSelectedMaterialType("PLA");
      setMaterialColor("Black");
      setQtyOrder(1);
      setDueDate("");
      setBasket([]);
      setIsCalculatorOpen(true);

      const decodedName = urlModelName ? decodeURIComponent(urlModelName) : "Produk";
      const decodedSku = urlSku ? decodeURIComponent(urlSku) : "";
      showToast(
        `Produk "${decodedName}" ${decodedSku ? `[SKU: ${decodedSku}] ` : ""}berhasil dimuat ke Pesanan Baru!`
      );

      // Clean URL parameters from address bar without reloading
      const cleanUrl = window.location.pathname;
      window.history.replaceState({}, "", cleanUrl);
    }
  }, []);

  // Hydrate components & packaging when launched from Catalog via productId/optionId/subOptionId URL params
  useEffect(() => {
    if (!pendingProductSelection || products.length === 0) return;
    const prod = products.find((p) => p.id === pendingProductSelection.productId);
    if (prod) {
      const opt = pendingProductSelection.optionId
        ? prod.options?.find((o: any) => o.id === pendingProductSelection.optionId) || prod.options?.[0]
        : prod.options?.[0];
      const subOpt =
        pendingProductSelection.subOptionId && Array.isArray(opt?.subOptions)
          ? opt.subOptions.find((s: any) => s.id === pendingProductSelection.subOptionId) || null
          : Array.isArray(opt?.subOptions) && opt.subOptions.length > 0
          ? opt.subOptions[0]
          : null;
      const effectiveOpt = opt ? resolveEffectiveOption(opt, subOpt) : undefined;
      const resolvedComps = normalizeOrderComponents(effectiveOpt?.items || prod.items);
      setOrderComponents(resolvedComps);
      setOrderPackaging(normalizeOrderPackaging(effectiveOpt?.packagingConfig));

      const first3D = resolvedComps.find((c) => c.partType !== "non_3d");
      if (first3D) {
        const filSum = compute3DPartFilamentSummary(first3D, spools as any);
        if (filSum.slots[0]) {
          setSelectedMaterialType(filSum.slots[0].materialType || "PLA");
          setMaterialColor(
            filSum.isMulticolor
              ? `Multicolor (${filSum.slots.map((s) => s.colorName).join(", ")})`
              : filSum.slots[0].colorName || "Black"
          );
        }
      }
    }
    setPendingProductSelection(null);
  }, [pendingProductSelection, products]);

  // Evaluasi kesiapan stok part komponen & packaging per pesanan
  const orderReadinessMap = useMemo(() => {
    const map = new Map<string, OrderStockReadinessResult>();
    for (const o of orders) {
      map.set(o.id, evaluateOrderStockReadiness(o, assets));
    }
    return map;
  }, [orders, assets]);

  // Hitung alert global berapa part komponen & item packaging yang belum ready di pesanan aktif
  const globalUnreadyStats = useMemo(() => {
    let ordersWithIssues = 0;
    let unreadyComponentsCount = 0;
    let unreadyPackagingCount = 0;
    for (const o of orders) {
      if (o.status === "completed" || o.status === "cancelled") continue;
      const res = orderReadinessMap.get(o.id);
      if (res && res.unreadyCount > 0) {
        ordersWithIssues += 1;
        for (const issue of res.issues) {
          if (issue.kind === "component") unreadyComponentsCount += 1;
          else unreadyPackagingCount += 1;
        }
      }
    }
    return {
      ordersWithIssues,
      unreadyComponentsCount,
      unreadyPackagingCount,
      totalUnreadyItems: unreadyComponentsCount + unreadyPackagingCount,
    };
  }, [orders, orderReadinessMap]);

  // Filter Orders
  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      const s = search.toLowerCase();
      const matchSearch =
        search === "" ||
        o.orderNumber.toLowerCase().includes(s) ||
        o.clientName.toLowerCase().includes(s) ||
        o.modelName.toLowerCase().includes(s) ||
        (o.sku && o.sku.toLowerCase().includes(s)) ||
        (o.materialType && o.materialType.toLowerCase().includes(s));

      const matchStatus = statusFilter === "all" || o.status === statusFilter;
      if (!matchSearch || !matchStatus) return false;
      if (onlyUnreadyFilter) {
        if (o.status === "completed" || o.status === "cancelled") return false;
        const r = orderReadinessMap.get(o.id);
        return !!r && r.unreadyCount > 0;
      }
      return true;
    });
  }, [orders, search, statusFilter, onlyUnreadyFilter, orderReadinessMap]);

  // Group by Batch / Single Order (Identik dengan GooFlow)
  const groups = useMemo(() => {
    const groupedData = filteredOrders.reduce<
      Record<string, { id: string; isBatch: boolean; orders: Order[] }>
    >((acc, order) => {
      const key = order.batchId || `single-${order.id}`;
      if (!acc[key]) acc[key] = { id: key, isBatch: !!order.batchId, orders: [] };
      acc[key]!.orders.push(order);
      return acc;
    }, {});

    return Object.values(groupedData).sort((a, b) => {
      const dateA = orderIncomingTime(a.orders[0]);
      const dateB = orderIncomingTime(b.orders[0]);
      return dateB - dateA;
    });
  }, [filteredOrders]);

  // List Pesanan Antrean Siap Cetak (status selain completed / complete)
  const queuePrintOrders = useMemo(() => {
    let list = orders.filter((o) => o.status !== "completed" && o.status !== "complete");
    if (printQueueFilter !== "all_active") {
      list = list.filter((o) => o.status === printQueueFilter);
    }
    if (printQueueSearch.trim()) {
      const q = printQueueSearch.toLowerCase();
      list = list.filter(
        (o) =>
          o.orderNumber.toLowerCase().includes(q) ||
          o.clientName.toLowerCase().includes(q) ||
          o.modelName.toLowerCase().includes(q) ||
          (o.sku && o.sku.toLowerCase().includes(q)) ||
          (o.materialType && o.materialType.toLowerCase().includes(q)) ||
          (o.materialColor && o.materialColor.toLowerCase().includes(q))
      );
    }
    return list.sort((a, b) => {
      const timeA = orderIncomingTime(a);
      const timeB = orderIncomingTime(b);
      return printQueueSort === "oldest" ? timeA - timeB : timeB - timeA;
    });
  }, [orders, printQueueFilter, printQueueSearch, printQueueSort]);

  const activeOrdersCount = orders.filter(
    (o) => o.status !== "completed" && o.status !== "cancelled"
  ).length;
  const newOrdersCount = orders.filter((o) => o.status === "pending").length;

  const openDetailOrderModal = (order: Order) => {
    setDetailOrder(order);
    setDetailComponents(normalizeOrderComponents(order.components));
    setDetailPackaging(normalizeOrderPackaging(order.packaging));
  };

  const handleSaveDetailOrder = async (nextStatus?: string): Promise<boolean> => {
    if (!detailOrder) return false;
    if (blockDemoAction("Simpan Stok Part & Packaging Pesanan")) return false;
    try {
      setIsSavingDetail(true);
      const payload: Record<string, any> = {
        components: detailComponents,
        packaging: detailPackaging,
      };
      if (nextStatus) {
        payload.status = nextStatus;
      }

      const res = await fetch(`/api/flow/orders/${detailOrder.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || "Gagal menyimpan perubahan");

      if (json.data) {
        setDetailOrder(json.data);
      }
      showToast(
        nextStatus
          ? `Stok tersimpan & status diubah ke "${ORDER_STATUS[nextStatus]?.label || nextStatus}"!`
          : `Komponen part & packaging untuk #${detailOrder.orderNumber} tersimpan!`
      );
      await loadData();
      if (nextStatus) {
        setDetailOrder(null);
      }
      return true;
    } catch (err: any) {
      alert("Gagal menyimpan: " + err.message);
      return false;
    } finally {
      setIsSavingDetail(false);
    }
  };

  // Handle Order Status Change (with Stock Readiness Gate & Income modal when completed)
  const handleStatusChange = async (
    id: string,
    status: string,
    isBatch = false,
    ordersInBatch: Order[] = []
  ) => {
    if (status === "shipped" || status === "completed") {
      const targetOrders =
        ordersInBatch.length > 0
          ? ordersInBatch
          : orders.filter((o) => (isBatch ? o.batchId === id : o.id === id));

      for (const ord of targetOrders) {
        if (ord.status === "completed") continue;
        const readiness = evaluateOrderStockReadiness(ord, assets);
        if (!readiness.isReadyToShipOrComplete) {
          const summaryList = readiness.issues
            .slice(0, 4)
            .map((iss) => `• ${iss.name} (${iss.reason})`)
            .join("\n");
          alert(
            `Pesanan #${ord.orderNumber} (${ord.modelName}) belum dapat diubah ke "${ORDER_STATUS[status]?.label || status}"!\n\nMasih ada ${readiness.unreadyCount} item part/packaging yang belum ready di stok:\n${summaryList}\n\nSilakan pilih part komponen & packaging dari stok di Detail Pesanan.`
          );
          openDetailOrderModal(ord);
          return;
        }
      }
    }

    if (status === "completed") {
      const totalPrice = isBatch
        ? ordersInBatch.reduce((sum, o) => sum + (o.price || 0), 0)
        : ordersInBatch[0]?.price || 0;

      const firstSource = (isBatch ? ordersInBatch[0]?.source : ordersInBatch[0]?.source) || "direct";
      const isMarketplace = firstSource === "tokopedia" || firstSource === "shopee";
      const feePercent = isMarketplace ? (settings?.defaultMarketplaceFeePercent ?? 7) : 0;
      const defaultIncome = isMarketplace
        ? Math.round(totalPrice * (1 - feePercent / 100))
        : totalPrice;

      setIncomeModal({
        open: true,
        type: isBatch ? "batch" : "single",
        id: id,
        status: status,
        initialValue: totalPrice,
        income: defaultIncome,
      });
      return;
    }

    try {
      if (isBatch) {
        const res = await fetch(`/api/flow/orders/batch/${id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status }),
        });
        const json = await res.json();
        if (!json.success) throw new Error(json.error);
      } else {
        const res = await fetch(`/api/flow/orders/${id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status }),
        });
        const json = await res.json();
        if (!json.success) throw new Error(json.error);
      }

      showToast(`Status diperbarui ke "${ORDER_STATUS[status]?.label || status}"`);
      loadData();
    } catch (err: any) {
      alert("Gagal memperbarui status: " + err.message);
    }
  };

  // Submit Completed Income to Financial Transactions
  const handleIncomeSubmit = async () => {
    try {
      if (incomeModal.type === "batch" && incomeModal.id) {
        const res = await fetch(`/api/flow/orders/batch/${incomeModal.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            status: "completed",
            totalIncome: Number(incomeModal.income),
          }),
        });
        const json = await res.json();
        if (!json.success) throw new Error(json.error);
      } else if (incomeModal.id) {
        const res = await fetch(`/api/flow/orders/${incomeModal.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            status: "completed",
            income: Number(incomeModal.income),
          }),
        });
        const json = await res.json();
        if (!json.success) throw new Error(json.error);
      }

      showToast("Pesanan selesai & pemasukan berhasil dicatat ke Buku Kas!");
      setIncomeModal({ ...incomeModal, open: false });
      loadData();
    } catch (err: any) {
      alert("Gagal menyelesaikan pesanan: " + err.message);
    }
  };

  // Delete Order
  const handleDeleteOrder = async (id: string, orderNumber: string) => {
    if (blockDemoAction("Hapus Pesanan")) return;
    if (!confirm(`Apakah Anda yakin ingin menghapus pesanan #${orderNumber}?`)) return;

    try {
      const res = await fetch(`/api/flow/orders/${id}`, { method: "DELETE" });
      const json = await res.json();
      if (!json.success) throw new Error(json.error);
      showToast(`Pesanan #${orderNumber} berhasil dihapus.`);
      loadData();
    } catch (err: any) {
      alert("Gagal menghapus pesanan: " + err.message);
    }
  };

  // Copy Order to Product Catalog
  const handleCopyToCatalog = async (order: Order) => {
    try {
      const calcWeight =
        order.weight ||
        (order.items && order.items[0]
          ? order.items[0].weightUsed / (order.quantity || 1)
          : 125);
      const calcTime = order.time || 4.5;

      const payload = {
        name: order.modelName || "Unnamed Product",
        sku: null,
        imageUrl: order.modelImageUrl || null,
        modelWeight: Number(calcWeight),
        printingTime: Number(calcTime),
        finalPrice: order.price || 0,
        manualPrice: order.price || null,
        qtyPart: order.qtyPart || 1,
        infill: String(order.infill || "15").replace("%", ""),
        layerHeight: order.layerHeight || "0.20",
        category: order.materialType || "General",
        notes: `Copied from Order #${order.orderNumber}`,
      };

      const res = await fetch("/api/flow/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const json = await res.json();
      if (!json.success) throw new Error(json.error);

      showToast(`✅ "${order.modelName}" berhasil disalin ke Katalog Produk!`);
      loadData();
    } catch (err: any) {
      alert("Gagal menyalin ke katalog: " + err.message);
    }
  };

  // Open Calculator prefilled with Order
  const openCalculatorWithOrder = (order: Order) => {
    setEditingOrder(order);
    setModelName(order.modelName || "");
    setModelSku(order.sku || "");
    setClientName(order.clientName || "");
    setSource(order.source || "direct");
    setSelectedMaterialType(order.materialType || "PLA");
    setMaterialColor(order.materialColor || "Black");
    setQtyOrder(order.quantity || 1);
    setQtyPart(order.qtyPart || 1);
    setWeight(order.weight || 125);
    setTime(order.time || 4.5);
    setInfill(String(order.infill || "15").replace("%", ""));
    setLayerHeight(order.layerHeight || "0.20");
    setDueDate(order.dueDate ? order.dueDate.split("T")[0] || "" : "");
    setOrderDate(
      order.orderDate || jakartaDateFromTimestamp(order.createdAt) || todayLocalDate()
    );
    setModelImageUrl(order.modelImageUrl || null);
    setIsLocked(false);
    setManualPrice(order.price || 0);
    setOrderComponents(normalizeOrderComponents(order.components));
    setOrderPackaging(normalizeOrderPackaging(order.packaging));
    setBasket([]);
    setIsCalculatorOpen(true);
  };

  // Open Fresh Calculator
  const openFreshCalculator = () => {
    if (blockDemoAction("Tambah Pesanan Baru")) return;
    setEditingOrder(null);
    setModelName("");
    setModelSku("");
    setClientName("");
    setSource("direct");
    setSelectedMaterialType("PLA");
    setSelectedSpoolId(spools[0]?.id || null);
    setMaterialColor("Black");
    setQtyPart(1);
    setQtyOrder(1);
    setWeight(125);
    setTime(4.5);
    setInfill("15");
    setLayerHeight("0.20");
    setDueDate("");
    setOrderDate(todayLocalDate());
    setModelImageUrl(null);
    setIsLocked(true);
    setManualPrice(0);
    setPackagingCost(0);
    setHardwareCost(0);
    setOrderComponents([]);
    setOrderPackaging({});
    setCustomElectricityRate(null);
    setCustomPrinterWatt(null);
    setCustomWearRate(null);
    setBasket([]);
    setIsCalculatorOpen(true);
  };

  // Catalog Categories & Product Selection
  const catalogCategories = useMemo(() => {
    return [
      "Semua",
      ...Array.from(
        new Set(products.map((p) => p.category || "General").filter(Boolean))
      ),
    ];
  }, [products]);

  const resolveOptionHardwareCost = (opt: any, product: ProductItem) => {
    if (opt?.totalHardwareCost !== undefined && opt?.totalHardwareCost !== null) {
      return Number(opt.totalHardwareCost) || 0;
    }
    const non3dFromItems = Array.isArray(opt?.items)
      ? opt.items.reduce((acc: number, it: any) => {
          if (it?.partType === "non_3d") {
            return acc + Math.max(0, Number(it.unitPrice || 0)) * Math.max(1, Number(it.qtyPart || 1));
          }
          return acc;
        }, 0)
      : 0;
    return (
      (Number(opt?.hardwareCost ?? product.hardwareCost ?? 0) || 0) +
      (Number(opt?.otherPartsCost) || non3dFromItems)
    );
  };

  const handleSelectProduct = (product: ProductItem, option?: any, subOption?: any) => {
    if (option) {
      const effectiveOpt = resolveEffectiveOption(option, subOption);
      const optName = effectiveOpt.name || option.name || "Opsi";
      const finalSku = subOption?.sku || effectiveOpt.sku || product.sku || "";
      setModelName(`${product.name} (${optName})`);
      setModelSku(finalSku);
      setWeight(subOption?.modelWeight || effectiveOpt.modelWeight || product.modelWeight || 125);
      setTime(subOption?.printingTime || effectiveOpt.printingTime || product.printingTime || 4.5);
      setModelImageUrl(product.imageUrl || null);
      if (effectiveOpt.qtyPart) setQtyPart(effectiveOpt.qtyPart);
      else if (product.qtyPart) setQtyPart(product.qtyPart);
      if (product.infill) setInfill(String(product.infill).replace("%", ""));
      if (product.layerHeight) setLayerHeight(product.layerHeight);

      const pack = effectiveOpt.packagingCost ?? product.packagingCost ?? 0;
      const hard = resolveOptionHardwareCost(effectiveOpt, product);
      setPackagingCost(Number(pack) || 0);
      setHardwareCost(Number(hard) || 0);
      const resolvedComps = normalizeOrderComponents(effectiveOpt.items || product.items);
      setOrderComponents(resolvedComps);
      setOrderPackaging(normalizeOrderPackaging(effectiveOpt.packagingConfig));

      const first3D = resolvedComps.find((c) => c.partType !== "non_3d");
      if (first3D) {
        const filSum = compute3DPartFilamentSummary(first3D, spools as any);
        if (filSum.slots[0]) {
          setSelectedMaterialType(filSum.slots[0].materialType || "PLA");
          setMaterialColor(
            filSum.isMulticolor
              ? `Multicolor (${filSum.slots.map((s) => s.colorName).join(", ")})`
              : filSum.slots[0].colorName || "Black"
          );
        }
      }

      const price = subOption
        ? subOption.finalPrice ||
          (Number(subOption.manualPrice) > 0 ? Number(subOption.manualPrice) : 0) ||
          effectiveOpt.finalPrice ||
          0
        : effectiveOpt.finalPrice ||
          (Number(effectiveOpt.manualPrice) > 0 ? Number(effectiveOpt.manualPrice) : 0) ||
          product.finalPrice ||
          0;
      if (price > 0) {
        setManualPrice(Number(price) * qtyOrder);
        setIsLocked(false);
      } else {
        setIsLocked(true);
      }

      setIsCatalogOpen(false);
      setExpandedCatalogProductId(null);
      showToast(
        `Varian "${product.name} (${optName})" ${finalSku ? `[SKU: ${finalSku}] ` : ""}berhasil dimuat ke form!`
      );
    } else {
      const defaultOpt = product.options?.[0];
      const defaultSub =
        Array.isArray(defaultOpt?.subOptions) && defaultOpt.subOptions.length > 0
          ? defaultOpt.subOptions[0]
          : null;
      const effectiveDefault = defaultOpt ? resolveEffectiveOption(defaultOpt, defaultSub) : null;
      const optName =
        effectiveDefault?.name &&
        effectiveDefault.name !== "Default" &&
        effectiveDefault.name !== "Opsi 1"
          ? `${product.name} (${effectiveDefault.name})`
          : product.name;
      const finalSku = defaultSub?.sku || defaultOpt?.sku || product.sku || "";
      setModelName(optName);
      setModelSku(finalSku);
      setWeight(defaultSub?.modelWeight || defaultOpt?.modelWeight || product.modelWeight || 125);
      setTime(defaultSub?.printingTime || defaultOpt?.printingTime || product.printingTime || 4.5);
      setModelImageUrl(product.imageUrl || null);
      if (defaultOpt?.qtyPart) setQtyPart(defaultOpt.qtyPart);
      else if (product.qtyPart) setQtyPart(product.qtyPart);
      if (product.infill) setInfill(String(product.infill).replace("%", ""));
      if (product.layerHeight) setLayerHeight(product.layerHeight);

      const pack = effectiveDefault?.packagingCost ?? defaultOpt?.packagingCost ?? product.packagingCost ?? 0;
      const hard = resolveOptionHardwareCost(effectiveDefault || defaultOpt, product);
      setPackagingCost(Number(pack) || 0);
      setHardwareCost(Number(hard) || 0);
      setOrderComponents(normalizeOrderComponents(effectiveDefault?.items || defaultOpt?.items || product.items));
      setOrderPackaging(normalizeOrderPackaging(effectiveDefault?.packagingConfig || defaultOpt?.packagingConfig));

      const price = defaultSub
        ? defaultSub.finalPrice ||
          (Number(defaultSub.manualPrice) > 0 ? Number(defaultSub.manualPrice) : 0) ||
          effectiveDefault?.finalPrice ||
          0
        : defaultOpt?.finalPrice ||
          (Number(defaultOpt?.manualPrice) > 0 ? Number(defaultOpt?.manualPrice) : 0) ||
          product.finalPrice ||
          0;
      if (price > 0) {
        setManualPrice(Number(price) * qtyOrder);
        setIsLocked(false);
      } else {
        setIsLocked(true);
      }

      setIsCatalogOpen(false);
      setExpandedCatalogProductId(null);
      showToast(
        `Produk "${product.name}" ${finalSku ? `[SKU: ${finalSku}] ` : ""}berhasil dimuat ke form!`
      );
    }
  };

  const handleSelectMaterialType = (matId: string) => {
    setSelectedMaterialType(matId);
    const searchMat = matId.replace("95", "").toUpperCase();
    const matchingSpool = spools.find(
      (s) =>
        s.materialType.toUpperCase().includes(searchMat) &&
        (s.currentWeight || 0) > 0
    );
    if (matchingSpool) {
      setSelectedSpoolId(matchingSpool.id);
      if (matchingSpool.color && !materialColor) {
        setMaterialColor(matchingSpool.color);
      }
    }
  };

  const handleAddQtyOrder = (newQty: number) => {
    const validQty = Math.max(1, newQty);
    if (!isLocked && manualPrice > 0) {
      setManualPrice(Math.round((manualPrice / qtyOrder) * validQty));
    }
    setQtyOrder(validQty);
  };

  const handleAddModelToBatch = () => {
    if (!modelName.trim()) {
      alert("Silakan masukkan Nama Model terlebih dahulu!");
      return;
    }
    const item: BasketItem = {
      id: Date.now(),
      modelName: modelName.trim(),
      sku: modelSku.trim() || null,
      weight: Number(weight),
      time: Number(time),
      qtyOrder: Number(qtyOrder),
      qtyPart: Number(qtyPart),
      infill,
      layerHeight,
      materialType: selectedMaterialType,
      materialColor: materialColor || "Black",
      selectedSpoolId,
      price: activeSellingPrice,
      isLocked,
      dueDate,
      source,
      modelImageUrl,
      packagingCost,
      hardwareCost,
      components: orderComponents,
      packaging: orderPackaging,
    };
    if (clientName.trim()) {
      saveClientName(clientName);
    }
    setBasket((prev) => [...prev, item]);
    // Reset for next model
    setModelName("");
    setModelSku("");
    setWeight(125);
    setTime(4.5);
    setQtyOrder(1);
    setQtyPart(1);
    setPackagingCost(0);
    setHardwareCost(0);
    setOrderComponents([]);
    setOrderPackaging({});
    setModelImageUrl(null);
    setIsLocked(true);
    showToast(`Model "${item.modelName}" berhasil ditambahkan ke Batch!`);
  };

  const handleRemoveFromBasket = (id: number) => {
    setBasket((prev) => prev.filter((it) => it.id !== id));
  };

  const handleCopyBasketItemToForm = (item: BasketItem) => {
    setModelName(item.modelName || "");
    setModelSku(item.sku || "");
    setWeight(item.weight || 125);
    setTime(item.time || 4.5);
    setQtyOrder(item.qtyOrder || 1);
    setQtyPart(item.qtyPart || 1);
    setInfill(item.infill || "15");
    setLayerHeight(item.layerHeight || "0.20");
    setSelectedMaterialType(item.materialType || "PLA");
    setMaterialColor(item.materialColor || "Black");
    setSelectedSpoolId(item.selectedSpoolId);
    setModelImageUrl(item.modelImageUrl || null);
    setSource(item.source || "direct");
    setDueDate(item.dueDate || "");
    setPackagingCost(item.packagingCost || 0);
    setHardwareCost(item.hardwareCost || 0);
    setOrderComponents(normalizeOrderComponents(item.components));
    setOrderPackaging(normalizeOrderPackaging(item.packaging));
    setIsLocked(item.isLocked);
    if (!item.isLocked) {
      setManualPrice(item.price);
    }
    setCopiedBasketItemId(item.id);
    setTimeout(() => setCopiedBasketItemId(null), 1800);
    showToast(`Model "${item.modelName}" disalin kembali ke form!`);
  };

  // Calculator Auto Pricing & Detailed Production Cost Analysis (Matching Product Catalog)
  const retailRateGr = Number(settings.retailPricePerGram || 400);
  const retailRateHr = Number(settings.retailPricePerHour || 3000);
  const electricityRate = customElectricityRate ?? Number(settings.electricityCostPerKwh || 1500);
  const printerWatt = customPrinterWatt ?? Number(settings.printerPowerWatt || 150);
  const printerPowerKw = printerWatt / 1000;
  const wearRate = customWearRate ?? Number((settings as any).wearCostPerHour || 500);

  const totalQtyOrder = Math.max(1, Number(qtyOrder || 1));
  const totalQtyPart = Math.max(1, Number(qtyPart || 1));
  const totalWeight = Math.round(Number(weight || 0) * totalQtyOrder);
  const totalTime = Number((Number(time || 0) * totalQtyOrder).toFixed(1));

  // 1. Komponen Tarif Jasa Cetak Retail (Marketplace & Direct)
  const materialRetailCost = Math.round(totalWeight * retailRateGr);
  const printServiceCost = Math.round(totalTime * retailRateHr);
  const packagingTotal = Math.round((Number(packagingCost || 0) + Number(hardwareCost || 0)) * totalQtyOrder);
  const retailSubtotal = materialRetailCost + printServiceCost + packagingTotal;

  // Proporsi Breakdown Retail
  const retailBreakdown =
    retailSubtotal > 0
      ? {
          matPct: Math.round((materialRetailCost / retailSubtotal) * 100),
          printPct: Math.round((printServiceCost / retailSubtotal) * 100),
          packPct: Math.round((packagingTotal / retailSubtotal) * 100),
        }
      : { matPct: 50, printPct: 40, packPct: 10 };

  // 2. Harga Jual Retail Otomatis (Layer & Units adjusted)
  const basePrintPrice = getBasePrintPrice(weight, time, retailRateGr, retailRateHr);
  const currentUnitsPerSet = getMarketplaceUnits(basePrintPrice);
  const currentTotalUnits = currentUnitsPerSet * totalQtyOrder;
  const currentLayerUnitPrice = getLayerUnitPrice(layerHeight, selectedMaterialType);
  const autoRetailPrice =
    getLayerAdjustedPrice(
      weight,
      time,
      qtyOrder,
      layerHeight,
      retailRateGr,
      retailRateHr,
      selectedMaterialType
    ) + packagingTotal;

  const activeSellingPrice = isLocked ? autoRetailPrice : manualPrice;

  // 3. Fee Platform Marketplace (Direct 0%, Tokopedia 7%, Shopee 10%)
  const channelFeeRate =
    source === "shopee" ? 10 : source === "tokopedia" ? 7 : 0;
  const channelFeeAmount = Math.round((activeSellingPrice * channelFeeRate) / 100);
  const netRevenue = activeSellingPrice - channelFeeAmount;

  // 4. Modal Produksi Pokok Farm (HPP Riil)
  const selectedSpool = spools.find((s) => s.id === selectedSpoolId);
  const spoolCostPerGram = selectedSpool?.pricePerGram || 150;
  const realSpoolCost = Math.round(totalWeight * spoolCostPerGram);
  const realEnergyCost = Math.round(printerPowerKw * totalTime * electricityRate);
  const realWearCost = Math.round(totalTime * wearRate);
  const realProductionCost = realSpoolCost + realEnergyCost + realWearCost + packagingTotal;

  // 5. Profitabilitas Riil
  const realProfit = netRevenue - realProductionCost;
  const realMargin = activeSellingPrice > 0 ? (realProfit / activeSellingPrice) * 100 : 0;
  const realMarkup = realProductionCost > 0 ? (realProfit / realProductionCost) * 100 : 0;
  const efficiencyMargin = Math.round(realMargin);
  const totalProductionCost = realProductionCost;
  const netProfit = realProfit;
  const materialCost = realSpoolCost;
  const energyCost = realEnergyCost;
  const wearCost = realWearCost;

  // Copy Quotation to Clipboard (Exact GooFlow WhatsApp / Marketplace Format)
  const copyQuoteToClipboard = () => {
    const idr = new Intl.NumberFormat("id-ID");
    const shopeeLink = (settings as any).shopeeLink || "https://shopee.co.id/goocanan";
    const tokopediaLink = (settings as any).tokopediaLink || "https://tokopedia.com/goocanan";
    const batchId = Math.random().toString(36).substring(7).toUpperCase();

    const formatItem = (item: any, index: number) => {
      const materialName = normalizeQuotationMaterialName(item.materialType);
      const setPriceRaw = (item.weight * retailRateGr) + (item.time * retailRateHr);
      const unitsPerSet = getMarketplaceUnits(setPriceRaw);
      const totalUnits = unitsPerSet * (item.qtyOrder || 1);
      const layerUnitPrice = getLayerUnitPrice(item.layerHeight, item.materialType, settings.layerPricing);
      const subtotal = item.isLocked === false && item.price ? item.price : totalUnits * layerUnitPrice;
      const infillDisplay = String(item.infill).includes("%") ? item.infill : `${item.infill}%`;

      return `${index >= 0 ? `${index + 1}. ` : ""}*[${item.modelName || "Model"}] (${item.qtyPart || 1}pcs) (x${item.qtyOrder || 1} SET)*
   • Spesifikasi   : ${materialName}, ${item.materialColor || "-"}, Layer ${item.layerHeight}mm, Infill ${infillDisplay}
   • Qty Part*Order: ${item.qtyPart || 1} pcs * ${item.qtyOrder || 1} SET = ${(item.qtyPart || 1) * (item.qtyOrder || 1)} pcs
   • Weight*Order  : ${item.weight}g * ${item.qtyOrder || 1} SET = ${item.weight * (item.qtyOrder || 1)}g
   • Time*Order    : ${item.time} H * ${item.qtyOrder || 1} SET = ${item.time * (item.qtyOrder || 1)} H
   • Marketplace   : ${unitsPerSet} Units * ${item.qtyOrder || 1} SET = ${totalUnits} Units
   • Harga Opsi    : ${materialName} Layer ${item.layerHeight}mm @ Rp ${idr.format(layerUnitPrice)}/unit
   • Subtotal      : ${totalUnits} Units * Rp ${idr.format(layerUnitPrice)} = Rp ${idr.format(subtotal)}`;
    };

    const currentChannel = (source || "direct").toLowerCase();
    const isTokopedia = currentChannel === "tokopedia";
    const isShopee = currentChannel === "shopee";

    if (basket.length > 0) {
      const totalQty = basket.reduce((sum, item) => sum + (item.qtyPart * item.qtyOrder), 0);
      const totalWeight = basket.reduce((sum, item) => sum + (item.weight * item.qtyOrder), 0);
      const grandTotal = basket.reduce((sum, item) => {
        const upr = (item.weight * retailRateGr) + (item.time * retailRateHr);
        const units = getMarketplaceUnits(upr) * item.qtyOrder;
        const layerPrice = getLayerUnitPrice(item.layerHeight, item.materialType, settings.layerPricing);
        return sum + (item.isLocked === false && item.price ? item.price : units * layerPrice);
      }, 0);
      const totalUnits = basket.reduce((sum, item) => {
        const basePrice = (item.weight * retailRateGr) + (item.time * retailRateHr);
        return sum + (getMarketplaceUnits(basePrice) * item.qtyOrder);
      }, 0);

      let checkoutSection = "";
      if (isTokopedia) {
        checkoutSection = `🛒 *PROSEDUR CHECKOUT TOKOPEDIA (BATCH):*
1. Buka etalase produk *Custom 3D Print* di Tokopedia kami:
   👉 ${tokopediaLink}
2. Masukkan rincian varian ke dalam keranjang belanja:
${basket.map((item, idx) => `   - Model ${idx + 1} (${item.modelName || "Model"}): Pilih Varian Bahan ${normalizeQuotationMaterialName(item.materialType)} & Layer ${item.layerHeight}mm -> Masukkan ${getMarketplaceUnits((item.weight * retailRateGr) + (item.time * retailRateHr)) * (item.qtyOrder || 1)} Unit (@ Rp ${idr.format(getLayerUnitPrice(item.layerHeight, item.materialType, settings.layerPricing))}/unit)`).join("\n")}
   👉 *Total Keranjang: ${totalUnits} UNIT*
3. Cantumkan catatan/note QUOTATION BATCH #${batchId} pada pesanan.
4. Lanjutkan checkout dan konfirmasi pesanan.

🔗 *Link Toko Tokopedia:*
${tokopediaLink}`;
      } else if (isShopee) {
        checkoutSection = `🛒 *PROSEDUR CHECKOUT SHOPEE (BATCH):*
1. Buka etalase produk *Custom 3D Print* di Shopee kami:
   👉 ${shopeeLink}
2. Masukkan rincian varian ke dalam keranjang belanja:
${basket.map((item, idx) => `   - Model ${idx + 1} (${item.modelName || "Model"}): Pilih Varian Bahan ${normalizeQuotationMaterialName(item.materialType)} & Layer ${item.layerHeight}mm -> Masukkan ${getMarketplaceUnits((item.weight * retailRateGr) + (item.time * retailRateHr)) * (item.qtyOrder || 1)} Unit (@ Rp ${idr.format(getLayerUnitPrice(item.layerHeight, item.materialType, settings.layerPricing))}/unit)`).join("\n")}
   👉 *Total Keranjang: ${totalUnits} UNIT*
3. Cantumkan catatan/note QUOTATION BATCH #${batchId} pada pesanan.
4. Lanjutkan checkout dan konfirmasi pesanan.

🔗 *Link Toko Shopee:*
${shopeeLink}`;
      } else {
        checkoutSection = `💬 *PROSEDUR PEMBAYARAN DIRECT / TRANSFER:*
1. Balas pesan ini untuk konfirmasi pesanan atau transfer langsung ke rekening admin.
2. Cantumkan catatan/note: *QUOTATION BATCH #${batchId}*.

🛒 *Opsi Checkout via Marketplace (Jika Diperlukan):*
• Tokopedia (${totalUnits} Unit): ${tokopediaLink}
• Shopee (${totalUnits} Unit)   : ${shopeeLink}`;
      }

      const text = `📦 *QUOTATION BATCH #${batchId}*
Client: *${clientName || "Valued Customer"}*
------------------------------------------

${basket.map((item, i) => formatItem(item, i)).join("\n\n")}

------------------------------------------
📊 *BATCH TOTALS*
• Total Models : ${basket.length}
• Total Qty    : ${totalQty} pcs
• Total Weight : ${totalWeight} gram
*GRAND TOTAL   : Rp ${idr.format(grandTotal)}*
*ORDER UNIT    : ${totalUnits} UNITS*

${checkoutSection}

------------------------------------------
_Terima kasih telah memesan di GOOCANAN!_`;

      navigator.clipboard.writeText(text);
    } else {
      const currentItem = {
        modelName,
        weight,
        time,
        qtyOrder,
        qtyPart,
        infill,
        layerHeight,
        materialColor,
        materialType: selectedMaterialType,
        price: activeSellingPrice,
        isLocked,
      };
      const quoteContent = formatItem(currentItem, -1).split("\n").slice(1).join("\n");
      const setPriceRaw = (weight * retailRateGr) + (time * retailRateHr);
      const units = getMarketplaceUnits(setPriceRaw) * qtyOrder;
      const subtotal = activeSellingPrice;
      const normalizedMat = normalizeQuotationMaterialName(selectedMaterialType);
      const unitP = getLayerUnitPrice(layerHeight, selectedMaterialType, settings.layerPricing);

      let checkoutSection = "";
      if (isTokopedia) {
        checkoutSection = `🛒 *PROSEDUR CHECKOUT TOKOPEDIA:*
1. Buka etalase produk *Custom 3D Print* di Tokopedia kami:
   👉 ${tokopediaLink}
2. Tentukan pilihan varian:
   👉 *Varian Bahan : ${normalizedMat}*
   👉 *Varian Layer : Layer ${layerHeight}mm*
3. Masukkan jumlah order sebanyak *${units} Unit* ke keranjang belanja.
   (Tarif: ${units} unit x Rp ${idr.format(unitP)}/unit = Rp ${idr.format(subtotal)})
4. Cantumkan catatan/note: *ORDER #${batchId}*
5. Lanjutkan proses pembayaran.

🔗 *Link Toko Tokopedia:*
${tokopediaLink}`;
      } else if (isShopee) {
        checkoutSection = `🛒 *PROSEDUR CHECKOUT SHOPEE:*
1. Buka etalase produk *Custom 3D Print* di Shopee kami:
   👉 ${shopeeLink}
2. Tentukan pilihan varian:
   👉 *Varian Bahan : ${normalizedMat}*
   👉 *Varian Layer : Layer ${layerHeight}mm*
3. Masukkan jumlah order sebanyak *${units} Unit* ke keranjang belanja.
   (Tarif: ${units} unit x Rp ${idr.format(unitP)}/unit = Rp ${idr.format(subtotal)})
4. Cantumkan catatan/note: *ORDER #${batchId}*
5. Lanjutkan proses pembayaran.

🔗 *Link Toko Shopee:*
${shopeeLink}`;
      } else {
        checkoutSection = `💬 *PROSEDUR PEMBAYARAN DIRECT / TRANSFER:*
1. Balas pesan ini untuk konfirmasi pesanan atau transfer langsung ke rekening admin.
2. Cantumkan catatan/note: *ORDER #${batchId}*

🛒 *Opsi Checkout via Marketplace (Jika Diperlukan):*
• Tokopedia (${units} Unit): ${tokopediaLink}
• Shopee (${units} Unit)   : ${shopeeLink}`;
      }

      const text = `📦 *ORDER CONFIRMATION #${batchId}*
Client: *${clientName || "Valued Customer"}*
------------------------------------------

*[${modelName || "Model"}] (${qtyPart}pcs) (x${qtyOrder} SET)*
${quoteContent}

------------------------------------------
*GRAND TOTAL : Rp ${idr.format(subtotal)}*
*ORDER UNIT  : ${units} UNITS*

${checkoutSection}

------------------------------------------
_Terima kasih telah memesan di GOOCANAN!_`;

      navigator.clipboard.writeText(text);
    }

    setCopiedQuote(true);
    setTimeout(() => setCopiedQuote(false), 2000);
    showToast("Quotation berhasil disalin ke clipboard!");
  };

  // Submit Order from Calculator (Supports both Update & Create Single/Batch)
  const handleFinalSubmitOrder = async () => {
    if (blockDemoAction(editingOrder ? "Perbarui Pesanan" : "Simpan Pesanan Baru")) return;
    if (!clientName.trim()) {
      alert("Silakan masukkan Nama Klien / Pembeli terlebih dahulu!");
      return;
    }
    saveClientName(clientName);

    const itemsToSave =
      basket.length > 0
        ? basket
        : [
            {
              id: Date.now(),
              modelName,
              sku: modelSku ? modelSku.trim() : null,
              weight: Number(weight),
              time: Number(time),
              qtyOrder: Number(qtyOrder),
              qtyPart: Number(qtyPart),
              infill,
              layerHeight,
              materialType: selectedMaterialType,
              materialColor: materialColor || "Black",
              selectedSpoolId,
              price: activeSellingPrice,
              isLocked,
              dueDate,
              source,
              modelImageUrl,
              packagingCost,
              hardwareCost,
              components: orderComponents,
              packaging: orderPackaging,
            },
          ];

    if (!itemsToSave[0]?.modelName.trim()) {
      alert("Silakan masukkan Nama Model terlebih dahulu!");
      return;
    }

    try {
      setIsSubmitting(true);

      if (editingOrder?.id && basket.length === 0) {
        // Update existing order via PATCH
        const item = itemsToSave[0]!;
        const patchPayload = {
          modelName: item.modelName,
          sku: item.sku !== undefined ? item.sku : (modelSku ? modelSku.trim() : null),
          clientName: clientName.trim(),
          source: item.source || source || "direct",
          price: item.price,
          modelImageUrl: item.modelImageUrl || null,
          materialType: item.materialType,
          materialColor: item.materialColor,
          quantity: item.qtyOrder,
          qtyPart: item.qtyPart,
          infill: item.infill ? (String(item.infill).includes("%") ? item.infill : `${item.infill}%`) : "15%",
          layerHeight: String(item.layerHeight),
          weight: Number(item.weight),
          time: Number(item.time),
          dueDate: item.dueDate || null,
          orderDate: orderDate || null,
          components: item.components ?? orderComponents,
          packaging: item.packaging ?? orderPackaging,
        };

        const res = await fetch(`/api/flow/orders/${editingOrder.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(patchPayload),
        });

        const json = await res.json();
        if (!json.success) throw new Error(json.error || "Gagal memperbarui pesanan");

        showToast(`Pesanan #${editingOrder.orderNumber} berhasil diperbarui!`);
      } else {
        // Create new order(s) via POST
        const generatedBatchId =
          basket.length > 0
            ? `BATCH-${Math.random().toString(36).substring(7).toUpperCase()}`
            : undefined;

        for (const item of itemsToSave) {
          const spool = spools.find((s) => s.id === item.selectedSpoolId);
          const matchedSpool = !spool
            ? spools.find(
                (s) =>
                  s.materialType?.toLowerCase() === item.materialType?.toLowerCase() &&
                  s.color?.toLowerCase() === item.materialColor?.toLowerCase()
              ) || spools.find((s) => s.materialType?.toLowerCase() === item.materialType?.toLowerCase())
            : null;
          const activeSpool = spool || matchedSpool;
          const spoolCost = activeSpool?.pricePerGram || 150;
          const totalWeightUsed = Number(item.weight || 0) * Number(item.qtyOrder || 1);

          const payload = {
            modelName: item.modelName,
            sku: item.sku ? item.sku.trim() : (modelSku ? modelSku.trim() : null),
            clientName: clientName.trim(),
            source: item.source || source || "direct",
            batchId: generatedBatchId || null,
            price: item.price,
            modelImageUrl: item.modelImageUrl || null,
            materialType: item.materialType,
            materialColor: item.materialColor,
            quantity: item.qtyOrder,
            qtyPart: item.qtyPart,
            infill: item.infill ? (String(item.infill).includes("%") ? item.infill : `${item.infill}%`) : "15%",
            layerHeight: String(item.layerHeight),
            weight: Number(item.weight),
            time: Number(item.time),
            dueDate: item.dueDate || null,
            orderDate: orderDate || null,
            components: item.components ?? orderComponents,
            packaging: item.packaging ?? orderPackaging,
            items: [
              {
                inventoryId: activeSpool?.id || null,
                weightUsed: totalWeightUsed,
                cost: Math.round(totalWeightUsed * spoolCost),
              },
            ],
          };

          const res = await fetch("/api/flow/orders", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          });

          const json = await res.json();
          if (!json.success) throw new Error(json.error || "Gagal menyimpan pesanan");
        }

        showToast(
          basket.length > 0
            ? `Batch berisi ${basket.length} model berhasil ditambahkan ke antrean!`
            : `Pesanan "${itemsToSave[0]?.modelName}" berhasil ditambahkan!`
        );
      }

      setIsCalculatorOpen(false);
      await loadData();
    } catch (err: any) {
      alert("Terjadi kesalahan: " + err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Shared UI: Non-3D Component Parts Selector (Dipakai di Detail Pesanan & Kalkulator)
  const renderNon3DComponentsEditor = (
    comps: OrderComponentPart[],
    setComps: (next: OrderComponentPart[]) => void,
    orderQty: number,
    onCostSync?: (hardwarePerSet: number) => void
  ) => {
    const syncComps = (next: OrderComponentPart[]) => {
      setComps(next);
      if (onCostSync) {
        const non3dTotal = next
          .filter((c) => c.partType === "non_3d")
          .reduce(
            (sum, c) =>
              sum + Math.max(0, Number(c.unitPrice || 0)) * Math.max(1, Number(c.qtyPart) || 1),
            0
          );
        onCostSync(Math.round(non3dTotal));
      }
    };

    const non3dList = comps.filter((c) => c.partType === "non_3d");
    const print3dList = comps.filter((c) => c.partType === "3d_print");

    return (
      <div className="space-y-2.5">
        {print3dList.length > 0 && (
          <div className="space-y-1.5">
            {print3dList.map((c) => {
              const filSum = compute3DPartFilamentSummary(c, spools as any);
              return (
                <div
                  key={c.id}
                  className="text-[10px] px-2.5 py-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-200 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="font-bold">
                      🖨️ {c.name} ({c.qtyPart}x set bed)
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[9px] font-bold border ${
                        filSum.isMulticolor
                          ? "bg-purple-500/15 text-purple-200 border-purple-500/30"
                          : "bg-slate-950 text-slate-300 border-slate-700"
                      }`}
                    >
                      {filSum.isMulticolor
                        ? `🌈 Multicolor (${filSum.slots.length} warna • ${filSum.perSetWeight}g)`
                        : `${filSum.summaryLabel} (${filSum.perSetWeight}g)`}
                    </span>
                  </div>
                  {filSum.isMulticolor && (
                    <div className="flex flex-wrap gap-1">
                      {filSum.slots.map((sl) => (
                        <span
                          key={sl.id}
                          className="inline-flex items-center gap-1 text-[9px] px-1.5 py-0.5 rounded bg-slate-950 border border-purple-500/30 text-purple-200"
                        >
                          <span
                            className="w-2 h-2 rounded-full inline-block"
                            style={{ backgroundColor: sl.colorHex }}
                          />
                          <span>
                            {sl.label} ({sl.weight}g)
                          </span>
                        </span>
                      ))}
                    </div>
                  )}
                  {c.subParts && c.subParts.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {c.subParts.map((sp, spIdx) => (
                        <span
                          key={sp.id || spIdx}
                          className="text-[9px] px-1.5 py-0.5 rounded bg-slate-950 border border-slate-800 text-slate-300"
                        >
                          Bagian: {sp.name} ({sp.qty}x)
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {non3dList.length === 0 ? (
          <div className="p-3 rounded-xl bg-slate-950/60 border border-dashed border-slate-800 text-[11px] text-slate-500 text-center">
            Belum ada part komponen non-3D (magnet, gantungan kunci, baut, dll).
          </div>
        ) : (
          <div className="space-y-2">
            {comps.map((comp, idx) => {
              if (comp.partType !== "non_3d") return null;
              const reqQty = Math.max(1, Number(comp.qtyPart) || 1) * Math.max(1, orderQty || 1);
              const matchedAsset = comp.selectedAssetId
                ? partStockAssets.find((a) => a.id === comp.selectedAssetId) ||
                  assets.find((a) => a.id === comp.selectedAssetId)
                : undefined;
              const isLinked = !!matchedAsset;
              const isEnough = isLinked && Number(matchedAsset.quantity || 0) >= reqQty;

              return (
                <div
                  key={comp.id || idx}
                  className={`p-3 rounded-xl border space-y-2 ${
                    isEnough
                      ? "bg-emerald-950/20 border-emerald-500/30"
                      : "bg-amber-950/20 border-amber-500/30"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-white">
                        {comp.name || comp.otherPartCategory || "Part Tambahan"}
                      </span>
                      {comp.otherPartCategory && (
                        <span className="text-[9px] px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-300 font-semibold">
                          {comp.otherPartCategory}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      {!isLinked ? (
                        <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40">
                          ⚠ Belum dipilih dari stok (butuh {reqQty} pcs)
                        </span>
                      ) : !isEnough ? (
                        <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/40">
                          ✕ Stok kurang ({matchedAsset.quantity ?? 0}/{reqQty} pcs)
                        </span>
                      ) : (
                        <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                          ✓ Ready ({matchedAsset.quantity ?? 0} pcs, pakai {reqQty})
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => syncComps(comps.filter((_, i) => i !== idx))}
                        className="text-slate-500 hover:text-rose-400 p-1"
                        title="Hapus Part"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                    <div className="sm:col-span-6">
                      <label className="block text-[9px] font-bold text-slate-400 uppercase mb-1">
                        Pilih dari Stok Part Komponen
                      </label>
                      <select
                        value={comp.selectedAssetId || ""}
                        onChange={(e) => {
                          const aid = e.target.value || null;
                          const asset = partStockAssets.find((a) => a.id === aid);
                          const next = comps.map((c, i) =>
                            i === idx
                              ? {
                                  ...c,
                                  selectedAssetId: aid,
                                  name: asset ? asset.name : c.name,
                                  otherPartCategory:
                                    asset?.partCategory || c.otherPartCategory || null,
                                  unitPrice: asset
                                    ? Number(asset.price) || 0
                                    : Number(c.unitPrice || 0),
                                }
                              : c
                          );
                          syncComps(next);
                        }}
                        className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-rose-500"
                      >
                        <option value="">-- Input Manual / Belum Dipilih --</option>
                        {partStockAssets.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name}
                            {a.size ? ` (${a.size})` : ""} ({a.partCategory || "Part"}) — Stok:{" "}
                            {a.quantity ?? 0} pcs
                            {formatAssetVersionShort(assetVersionInfoMap.get(a.id))}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="sm:col-span-4">
                      <label className="block text-[9px] font-bold text-slate-400 uppercase mb-1">
                        Nama Part {comp.selectedAssetId ? "(Stok)" : "(Manual)"}
                      </label>
                      <input
                        type="text"
                        value={comp.name}
                        placeholder="Misal: Magnet 5x2mm"
                        onChange={(e) => {
                          const next = comps.map((c, i) =>
                            i === idx ? { ...c, name: e.target.value } : c
                          );
                          syncComps(next);
                        }}
                        className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-slate-950 border border-slate-800 text-white focus:outline-none focus:border-rose-500"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-[9px] font-bold text-slate-400 uppercase mb-1">
                        Qty / Set
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={comp.qtyPart}
                        onChange={(e) => {
                          const val = Math.max(1, Number(e.target.value) || 1);
                          const next = comps.map((c, i) =>
                            i === idx ? { ...c, qtyPart: val } : c
                          );
                          syncComps(next);
                        }}
                        className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg bg-slate-950 border border-slate-800 text-white focus:outline-none focus:border-rose-500"
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <button
          type="button"
          onClick={() =>
            syncComps([
              ...comps,
              {
                id: `non3d-${Date.now()}`,
                name: "",
                partType: "non_3d",
                otherPartCategory: "Magnet",
                qtyPart: 1,
                unitPrice: 0,
                selectedAssetId: null,
              },
            ])
          }
          className="text-[11px] font-bold text-amber-300 hover:text-amber-200 px-3 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/30 hover:bg-amber-500/20 transition-all inline-flex items-center gap-1.5"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Tambah Part Komponen Non-3D</span>
        </button>
      </div>
    );
  };

  // Shared UI: Packaging Checklist & Stock Selector (Cardboard, Bubblewrap, Mail Wrap)
  const renderPackagingEditor = (
    pkg: OrderPackagingConfig,
    setPkg: (next: OrderPackagingConfig) => void,
    onCostSync?: (packCost: number) => void
  ) => {
    const syncCost = (next: OrderPackagingConfig) => {
      setPkg(next);
      if (onCostSync) onCostSync(calculatePackagingCost(next));
    };
    const updateSlot = (
      slotKey: PackagingSlotKey,
      patch: Partial<{ enabled: boolean; assetId: string | null; name: string | null; qty: number; unitCost: number | string | null }>
    ) => {
      const prevSlot = pkg[slotKey] || {
        enabled: false,
        assetId: null,
        name: PACKAGING_SLOTS.find((s) => s.key === slotKey)?.shortLabel || slotKey,
        qty: 1,
        unitCost: 0,
      };
      syncCost({
        ...pkg,
        [slotKey]: { ...prevSlot, ...patch },
      });
    };
    const extrasList: OrderPackagingExtraItem[] = pkg.extras || [];
    const updateExtra = (id: string, patch: Partial<OrderPackagingExtraItem>) => {
      syncCost({
        ...pkg,
        extras: extrasList.map((ex) => (ex.id === id ? { ...ex, ...patch } : ex)),
      });
    };
    const addExtra = () => {
      const newId = `pkg-extra-${Date.now().toString(36)}${Math.floor(Math.random() * 1000)}`;
      syncCost({
        ...pkg,
        extras: [
          ...extrasList,
          { id: newId, name: "", assetId: null, qty: 1, unitCost: 0 },
        ],
      });
    };
    const removeExtra = (id: string) => {
      syncCost({
        ...pkg,
        extras: extrasList.filter((ex) => ex.id !== id),
      });
    };
    const packagingStockAssets = assets.filter(isPackagingStockAsset);

    return (
      <div className="space-y-2">
        {PACKAGING_SLOTS.map((slotDef) => {
          const slot = pkg[slotDef.key] || {
            enabled: false,
            assetId: null,
            name: slotDef.shortLabel,
            qty: 1,
            unitCost: 0,
          };
          const { matched, others } = splitPackagingAssetsBySlot(assets, slotDef.key);
          const selectedAsset = slot.assetId
            ? assets.find((a) => a.id === slot.assetId)
            : undefined;
          const isReady =
            !!selectedAsset &&
            Number(selectedAsset.quantity || 0) >= Math.max(1, Number(slot.qty) || 1);

          return (
            <div
              key={slotDef.key}
              className={`p-3 rounded-xl border transition-all ${
                !slot.enabled
                  ? "bg-slate-950/50 border-slate-800/80"
                  : isReady
                  ? "bg-emerald-950/20 border-emerald-500/30"
                  : "bg-amber-950/20 border-amber-500/30"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="flex items-center gap-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={Boolean(slot.enabled)}
                    onChange={(e) =>
                      updateSlot(slotDef.key, {
                        enabled: e.target.checked,
                        name: slot.name || slotDef.shortLabel,
                      })
                    }
                    className="w-4 h-4 rounded accent-rose-500 cursor-pointer"
                  />
                  <span className="text-xs font-bold text-white">{slotDef.label}</span>
                </label>

                {slot.enabled && (
                  <span
                    className={`text-[9px] font-bold px-2 py-0.5 rounded-full border ${
                      !selectedAsset
                        ? "bg-amber-500/20 text-amber-300 border-amber-500/40"
                        : !isReady
                        ? "bg-rose-500/20 text-rose-300 border-rose-500/40"
                        : "bg-emerald-500/20 text-emerald-300 border-emerald-500/40"
                    }`}
                  >
                    {!selectedAsset
                      ? "⚠ Belum pilih stok"
                      : !isReady
                      ? `✕ Stok kurang (${selectedAsset.quantity ?? 0}/${slot.qty})`
                      : `✓ Ready (Stok: ${selectedAsset.quantity ?? 0})`}
                  </span>
                )}
              </div>

              {slot.enabled && (
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 mt-2.5">
                  <div className="sm:col-span-9">
                    <label className="block text-[9px] font-bold text-slate-400 uppercase mb-1">
                      Pilih Stok {slotDef.shortLabel}
                    </label>
                    <select
                      value={slot.assetId || ""}
                      onChange={(e) => {
                        const aid = e.target.value || null;
                        const asset = assets.find((a) => a.id === aid);
                        updateSlot(slotDef.key, {
                          assetId: aid,
                          name: asset ? asset.name : slotDef.shortLabel,
                          unitCost: asset ? Number(asset.price) || 0 : Number(slot.unitCost || 0),
                        });
                      }}
                      className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-rose-500"
                    >
                      <option value="">-- Input Manual / Belum Dipilih --</option>
                      {matched.length > 0 && (
                        <optgroup label={`Stok ${slotDef.shortLabel}`}>
                          {matched.map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.name} {a.size ? `(${a.size})` : ""} — Stok: {a.quantity ?? 0}
                              {formatAssetVersionShort(assetVersionInfoMap.get(a.id))}
                            </option>
                          ))}
                        </optgroup>
                      )}
                      {others.length > 0 && (
                        <optgroup label="Stok Kemasan Lainnya">
                          {others.map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.name} {a.size ? `(${a.size})` : ""} — Stok: {a.quantity ?? 0}
                              {formatAssetVersionShort(assetVersionInfoMap.get(a.id))}
                            </option>
                          ))}
                        </optgroup>
                      )}
                    </select>
                  </div>
                  <div className="sm:col-span-3">
                    <label className="block text-[9px] font-bold text-slate-400 uppercase mb-1">
                      Qty Pakai
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={slot.qty}
                      onChange={(e) =>
                        updateSlot(slotDef.key, {
                          qty: Math.max(1, Number(e.target.value) || 1),
                        })
                      }
                      className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg bg-slate-950 border border-slate-800 text-white focus:outline-none focus:border-rose-500"
                    />
                  </div>
                </div>
              )}
            </div>
          );
        })}

        {/* Kemasan Lainnya (bisa lebih dari 1 item) */}
        <div className="p-3 rounded-xl border border-slate-700/70 bg-slate-900/40 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-white flex items-center gap-1.5">
              <Package2 className="w-3.5 h-3.5 text-cyan-400" />
              Kemasan Lainnya (bisa lebih dari 1 item)
              {extrasList.length > 0 && (
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded-md bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">
                  {extrasList.length} item
                </span>
              )}
            </span>
            <button
              type="button"
              onClick={addExtra}
              className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-[11px] font-bold transition-colors"
            >
              <Plus className="w-3.5 h-3.5" /> Tambah Item Kemasan
            </button>
          </div>

          {extrasList.length === 0 ? (
            <p className="text-[10px] text-slate-500">
              Belum ada kemasan lainnya. Klik &quot;Tambah Item Kemasan&quot; untuk menambah kategori kemasan lain (mis. lakban, label, bubble bag, dll).
            </p>
          ) : (
            <div className="space-y-2">
              {extrasList.map((ex) => {
                const selectedAsset = ex.assetId
                  ? assets.find((a) => a.id === ex.assetId)
                  : undefined;
                const reqQty = Math.max(1, Number(ex.qty) || 1);
                const isReady =
                  !!selectedAsset && Number(selectedAsset.quantity || 0) >= reqQty;
                return (
                  <div
                    key={ex.id}
                    className={`p-2.5 rounded-lg border ${
                      !selectedAsset
                        ? "bg-slate-950/50 border-amber-500/30"
                        : !isReady
                        ? "bg-rose-950/20 border-rose-500/30"
                        : "bg-emerald-950/20 border-emerald-500/30"
                    }`}
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                      <div className="sm:col-span-3">
                        <label className="block text-[9px] font-bold text-slate-400 uppercase mb-1">
                          Nama / Kategori Kemasan
                        </label>
                        <input
                          type="text"
                          value={ex.name}
                          onChange={(e) => updateExtra(ex.id, { name: e.target.value })}
                          placeholder="Lakban, Label, dll"
                          className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-slate-950 border border-slate-800 text-white focus:outline-none focus:border-rose-500"
                        />
                      </div>
                      <div className="sm:col-span-6">
                        <label className="block text-[9px] font-bold text-slate-400 uppercase mb-1">
                          Pilih Stok Kemasan
                        </label>
                        <select
                          value={ex.assetId || ""}
                          onChange={(e) => {
                            const aid = e.target.value || null;
                            const asset = assets.find((a) => a.id === aid);
                            updateExtra(ex.id, {
                              assetId: aid,
                              unitCost: asset ? Number(asset.price) || 0 : Number(ex.unitCost || 0),
                            });
                          }}
                          className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-rose-500"
                        >
                          <option value="">-- Input Manual / Belum Dipilih --</option>
                          {packagingStockAssets.map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.name} {a.size ? `(${a.size})` : ""} — Stok: {a.quantity ?? 0}
                              {formatAssetVersionShort(assetVersionInfoMap.get(a.id))}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-[9px] font-bold text-slate-400 uppercase mb-1">
                          Qty Pakai
                        </label>
                        <input
                          type="number"
                          min={1}
                          value={ex.qty}
                          onChange={(e) =>
                            updateExtra(ex.id, {
                              qty: Math.max(1, Number(e.target.value) || 1),
                            })
                          }
                          className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg bg-slate-950 border border-slate-800 text-white focus:outline-none focus:border-rose-500"
                        />
                      </div>
                      <div className="sm:col-span-1 flex items-end justify-end">
                        <button
                          type="button"
                          onClick={() => removeExtra(ex.id)}
                          title="Hapus kemasan lainnya"
                          className="p-1.5 rounded-lg bg-rose-500/15 text-rose-300 hover:bg-rose-500/30 border border-rose-500/30 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 mt-1.5 text-[10px]">
                      <span className="text-slate-400">
                        Biaya: <strong className="text-white font-mono">Rp {(Math.max(0, Number(ex.unitCost || 0)) * reqQty).toLocaleString()}</strong>
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full border font-bold ${
                          !selectedAsset
                            ? "bg-amber-500/20 text-amber-300 border-amber-500/40"
                            : !isReady
                            ? "bg-rose-500/20 text-rose-300 border-rose-500/40"
                            : "bg-emerald-500/20 text-emerald-300 border-emerald-500/40"
                        }`}
                      >
                        {!selectedAsset
                          ? "⚠ Belum pilih stok"
                          : !isReady
                          ? `✕ Stok kurang (${selectedAsset.quantity ?? 0}/${reqQty})`
                          : `✓ Ready (Stok: ${selectedAsset.quantity ?? 0})`}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans">
      <GooNavbar />

      {/* Floating Toast Notification */}
      {toastMessage && (
        <div className="fixed top-6 left-1/2 -translate-x-1/2 z-[300] bg-emerald-500 text-slate-950 font-bold py-3 px-6 rounded-2xl shadow-2xl flex items-center gap-2 animate-in slide-in-from-top-4 duration-300">
          <Check className="w-5 h-5 stroke-[3]" />
          <span className="text-sm">{toastMessage}</span>
        </div>
      )}

      {/* Income Input Modal (Identik dengan GooFlow) */}
      {incomeModal.open && (
        <div className="fixed inset-0 z-[400] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-slate-900 w-full max-w-sm rounded-3xl border border-slate-700 shadow-2xl p-6 animate-in zoom-in-95 duration-200 text-slate-100 space-y-5">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center border border-emerald-500/30">
                <DollarSign className="w-6 h-6 stroke-[2.5]" />
              </div>
              <div>
                <h3 className="font-bold text-lg text-white">Konfirmasi Pemasukan</h3>
                <p className="text-xs text-slate-400">
                  {incomeModal.type === "batch"
                    ? "Input nilai pemasukan riil untuk Batch ini"
                    : "Input nilai pemasukan riil untuk Pesanan ini"}
                </p>
              </div>
            </div>

            <div className="space-y-4">
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                  Harga Order Awal
                </label>
                <div className="bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-slate-300 font-mono font-bold">
                  {formatIDR(incomeModal.initialValue)}
                </div>
              </div>

              {Number(incomeModal.initialValue) > Number(incomeModal.income) && (
                <div className="flex items-center justify-between px-3.5 py-2.5 bg-amber-500/10 border border-amber-500/20 rounded-xl text-xs font-mono">
                  <span className="text-amber-400 font-bold">Potongan Fee Marketplace:</span>
                  <span className="text-amber-400 font-bold">
                    - {formatIDR(Number(incomeModal.initialValue) - Number(incomeModal.income))} (
                    {(((Number(incomeModal.initialValue) - Number(incomeModal.income)) / Number(incomeModal.initialValue)) * 100).toFixed(1)}%)
                  </span>
                </div>
              )}

              <div className="space-y-1">
                <label className="text-[10px] font-bold text-rose-400 uppercase tracking-widest">
                  Pemasukan Bersih Riil (Setelah Fee Marketplace / Ongkir)
                </label>
                <div className="relative">
                  <span className="absolute left-4 top-1/2 -translate-y-1/2 text-rose-400 font-bold font-mono">
                    Rp
                  </span>
                  <input
                    type="number"
                    autoFocus
                    value={incomeModal.income}
                    onChange={(e) =>
                      setIncomeModal({ ...incomeModal, income: e.target.value })
                    }
                    onKeyDown={(e) => e.key === "Enter" && handleIncomeSubmit()}
                    className="w-full bg-slate-950 border border-rose-500/40 rounded-xl py-3.5 pl-12 pr-4 font-mono font-bold text-lg text-white outline-none focus:border-rose-500 focus:ring-2 focus:ring-rose-500/20 transition-all"
                  />
                </div>
                <p className="text-[10px] text-slate-500 italic">
                  Nominal ini yang akan dicatat otomatis ke Buku Kas sebagai Inflow riil.
                </p>
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIncomeModal({ ...incomeModal, open: false })}
                  className="flex-1 py-3 rounded-xl font-bold text-xs text-slate-400 bg-slate-800/60 hover:bg-slate-800 transition-all border border-slate-700"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={handleIncomeSubmit}
                  className="flex-[2] py-3 rounded-xl font-bold text-xs text-white bg-rose-600 hover:bg-rose-500 shadow-lg shadow-rose-600/30 transition-all active:scale-95"
                >
                  Selesaikan &amp; Catat Kas
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 space-y-6 overflow-x-hidden">
        {/* Header Section */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                Pesanan &amp; Antrean Produksi
              </h1>
              <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/30 font-mono">
                {orders.length} Antrean
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-400 mt-1">
              {activeOrdersCount} Sedang Berjalan • {newOrdersCount} Menunggu Konfirmasi
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="flex bg-slate-900 p-1 rounded-xl border border-slate-800">
              <button
                type="button"
                onClick={() => setViewMode("cards")}
                className={`p-1.5 rounded-lg transition-colors ${
                  viewMode === "cards" ? "bg-rose-600 text-white shadow-sm" : "text-slate-400 hover:text-white"
                }`}
                title="Tampilan Card GooFlow"
              >
                <LayoutGrid className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode("table")}
                className={`p-1.5 rounded-lg transition-colors ${
                  viewMode === "table" ? "bg-rose-600 text-white shadow-sm" : "text-slate-400 hover:text-white"
                }`}
                title="Tampilan Tabel Ringkas"
              >
                <List className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => setIsPrintQueueOpen(true)}
              className="px-3.5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700/80 text-slate-200 hover:text-white font-bold text-xs flex items-center justify-center gap-2 shadow-md active:scale-95 transition-all"
              title="Cetak Daftar Antrean Pesanan Aktif (Status selain Complete)"
            >
              <Printer className="w-4 h-4 text-rose-400" />
              <span>Cetak Antrean</span>
              <span className="bg-rose-500/20 text-rose-300 px-1.5 py-0.5 rounded text-[10px] font-mono font-bold">
                {orders.filter((o) => o.status !== "completed" && o.status !== "complete").length}
              </span>
            </button>

            <button
              type="button"
              onClick={openFreshCalculator}
              className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-lg shadow-rose-600/30 active:scale-95 transition-all"
            >
              <Plus className="w-4 h-4 stroke-[3]" />
              <span>+ Tambah Pesanan</span>
            </button>
          </div>
        </div>

        {/* Filter & Search Bar */}
            <div className="flex flex-col sm:flex-row gap-3 bg-slate-900/50 p-3.5 rounded-2xl border border-slate-800 shadow-md">
              <div className="relative flex-1">
                <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" />
                <input
                  type="text"
                  placeholder="Cari berdasarkan no pesanan, klien, model, atau material..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 text-xs rounded-xl bg-slate-950 border border-slate-800 text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-rose-500/30 focus:border-rose-500"
                />
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 scrollbar-none">
                {[
                  { id: "all", label: "Semua" },
                  { id: "pending", label: "Pending" },
                  { id: "queued", label: "Queued" },
                  { id: "printing", label: "Printing" },
                  { id: "completed", label: "Completed" },
                  { id: "shipped", label: "Shipped" },
                  { id: "failed", label: "Failed" },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    onClick={() => handleSetStatusFilter(tab.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all ${
                      statusFilter === tab.id
                        ? "bg-rose-600 text-white shadow-sm"
                        : "bg-slate-950 text-slate-400 hover:text-white hover:bg-slate-800"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Global Stock Readiness Alert Banner */}
            {!loading && globalUnreadyStats.totalUnreadyItems > 0 && (
              <div className="mb-5 p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start sm:items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-500/30 text-amber-300 flex items-center justify-center shrink-0">
                    <AlertTriangle className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="text-xs sm:text-sm font-black text-amber-200">
                      Peringatan Stok Part &amp; Packaging Belum Ready ({globalUnreadyStats.totalUnreadyItems} Item)
                    </h4>
                    <p className="text-[11px] text-amber-200/80 mt-0.5">
                      Ada <strong className="text-white">{globalUnreadyStats.unreadyComponentsCount} part komponen</strong> dan{" "}
                      <strong className="text-white">{globalUnreadyStats.unreadyPackagingCount} item packaging</strong> pada{" "}
                      <strong className="text-white">{globalUnreadyStats.ordersWithIssues} pesanan aktif</strong> yang belum dipilih dari stok atau stoknya kurang. Klik kartu/baris pesanan untuk memilih stok sebelum status diubah ke <strong>Shipped / Completed</strong>.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setOnlyUnreadyFilter((prev) => !prev)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-all shrink-0 ${
                    onlyUnreadyFilter
                      ? "bg-amber-500 text-slate-950 border-amber-400 shadow-lg shadow-amber-500/20"
                      : "bg-slate-900/90 text-amber-300 border-amber-500/40 hover:bg-amber-500/20"
                  }`}
                >
                  {onlyUnreadyFilter ? "Tampilkan Semua Pesanan" : `Filter Belum Ready (${globalUnreadyStats.ordersWithIssues})`}
                </button>
              </div>
            )}

            {/* Orders Loading / Error / Empty / Render */}
            {loading ? (
              <div className="text-center py-24 bg-slate-900/40 rounded-3xl border border-slate-800 text-slate-400 text-sm animate-pulse flex flex-col items-center justify-center gap-3">
                <Printer className="w-8 h-8 text-rose-500 animate-bounce" />
                <span>Memuat data antrean pesanan GooFlow...</span>
              </div>
            ) : error ? (
              <div className="p-6 bg-rose-950/40 text-rose-300 rounded-3xl border border-rose-800 text-sm">
                {error}
              </div>
            ) : groups.length === 0 ? (
              <div className="py-20 text-center text-slate-500 border border-dashed border-slate-800 rounded-3xl bg-slate-900/30">
                <Package className="w-12 h-12 mx-auto mb-3 opacity-30 text-slate-400" />
                <p className="text-base font-bold text-slate-300">Tidak ada pesanan yang cocok</p>
                <p className="text-xs text-slate-500 mt-1">
                  Gunakan tombol &quot;+ Tambah Pesanan&quot; untuk membuat pesanan cetak 3D baru.
                </p>
              </div>
            ) : viewMode === "cards" ? (
              /* CARD VIEW FORMAT GOOFLOW */
              <div className="space-y-6">
                {groups.map((group) => {
                  const isBatch = group.isBatch;
                  const firstOrder = group.orders[0];
                  if (!firstOrder) return null;

                  const batchPrice = group.orders.reduce((sum, o) => sum + (o.price || 0), 0);
                  const batchCost = group.orders.reduce(
                    (sum, o) => sum + calculateOrderRealCost(o, settings, spools).realHpp,
                    0
                  );
                  const currentBatchStatus = group.orders.every(
                    (o) => o.status === group.orders[0]?.status
                  )
                    ? group.orders[0]?.status || "pending"
                    : "mixed";

                  return (
                    <div
                      key={group.id}
                      className={`${
                        isBatch
                          ? "bg-slate-900/50 border border-slate-800/80 p-2 sm:p-3 rounded-3xl space-y-3"
                          : ""
                      }`}
                    >
                      {/* Batch Header Bar */}
                      {isBatch && (
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between px-3 py-2 gap-3 border-b border-slate-800/60 pb-3">
                          <div className="flex items-center gap-2.5">
                            <div className="w-9 h-9 rounded-xl bg-rose-500/20 text-rose-400 flex items-center justify-center border border-rose-500/30">
                              <Package2 className="w-5 h-5" />
                            </div>
                            <div>
                              <h4 className="text-xs font-black uppercase tracking-widest text-rose-400">
                                {group.id}
                              </h4>
                              <p className="text-[10px] text-slate-400 font-bold">
                                {group.orders.length} Model • Klien: {firstOrder.clientName} • Masuk: {formatOrderIncomingDate(firstOrder)}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-3">
                            <div className="text-right flex gap-3">
                              <div title="Total Modal Produksi Pokok (HPP Riil seluruh model dalam batch)">
                                <div className="flex items-center gap-1 justify-end">
                                  <p className="text-[9px] font-bold text-slate-500 uppercase">
                                    Biaya Modal
                                  </p>
                                  <span className="text-[8px] font-mono px-1 rounded bg-slate-950 border border-slate-800 text-amber-400 font-bold">
                                    HPP Riil
                                  </span>
                                </div>
                                <p className="text-xs font-bold text-slate-300 font-mono">
                                  {formatIDR(batchCost)}
                                </p>
                              </div>
                              <div>
                                <p className="text-[9px] font-bold text-slate-500 uppercase">
                                  Total Batch
                                </p>
                                <p className="text-sm font-black text-rose-400 font-mono">
                                  {formatIDR(batchPrice)}
                                </p>
                              </div>
                            </div>

                            <button
                              onClick={() => handleOpenExportOrder(group)}
                              className="h-8 w-8 rounded-lg bg-slate-950 border border-slate-800 flex items-center justify-center text-slate-400 hover:text-white hover:border-slate-700 transition-all shadow-sm"
                              title="Salin Rincian Quote Batch"
                            >
                              <FileText className="w-4 h-4" />
                            </button>

                            <button
                              onClick={() => setPrintOrderData({ isBatch: true, data: group })}
                              className="h-8 w-8 rounded-lg bg-slate-950 border border-slate-800 flex items-center justify-center text-slate-400 hover:text-white hover:border-slate-700 transition-all shadow-sm"
                              title="Print Slip Batch Pesanan (SPK)"
                            >
                              <Printer className="w-4 h-4" />
                            </button>

                            <select
                              value={currentBatchStatus === "mixed" ? "pending" : currentBatchStatus}
                              onChange={(e) =>
                                handleStatusChange(group.id, e.target.value, true, group.orders)
                              }
                              className={`text-[10px] px-2.5 py-1.5 rounded-xl font-bold uppercase border bg-slate-950 cursor-pointer outline-none transition-all ${
                                ORDER_STATUS[currentBatchStatus]?.selectClass ||
                                "text-slate-400 border-slate-700"
                              }`}
                            >
                              <option value="pending">Pending</option>
                              <option value="queued">Queued</option>
                              <option value="printing">Printing</option>
                              <option value="printed">Printed</option>
                              <option value="completed">Completed</option>
                              <option value="shipped">Shipped</option>
                              <option value="failed">Failed</option>
                              <option value="cancelled">Cancelled</option>
                            </select>
                          </div>
                        </div>
                      )}

                      {/* Orders Cards Grid / Stack */}
                      <div className="flex flex-col gap-4">
                        {group.orders.map((order) => {
                          const sourceKey = order.source ? order.source.toLowerCase() : "direct";
                          const sourceConfig = SOURCE_CONFIG[sourceKey] || SOURCE_CONFIG.direct!;
                          const SourceIcon = sourceConfig.Icon;
                          const orderRealCost = calculateOrderRealCost(order, settings, spools);
                          const orderCost = orderRealCost.realHpp;
                          const readiness = orderReadinessMap.get(order.id);

                          return (
                            <div
                              key={order.id}
                              onClick={() => openDetailOrderModal(order)}
                              className={`bg-slate-900/80 rounded-2xl p-4 sm:p-5 border border-slate-800 shadow-xl group hover:border-rose-500/40 transition-all relative overflow-hidden cursor-pointer ${
                                isBatch ? "border-slate-800/40 shadow-none bg-slate-950/60" : ""
                              }`}
                            >
                              {/* Card Header */}
                              <div className="flex justify-between items-start mb-3 relative z-10">
                                <div>
                                  <div className="flex items-center gap-2 mb-0.5">
                                    <span className="text-[10px] font-bold text-rose-400 uppercase tracking-widest block">
                                      No. Pesanan
                                    </span>
                                    <span className="text-[10px] text-slate-500 font-mono">
                                      • Masuk: {formatOrderIncomingDate(order)}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className="text-sm font-mono font-bold text-white">
                                      #{order.orderNumber}
                                    </span>
                                    <span
                                      className={`inline-flex items-center gap-1 text-[9px] font-bold uppercase px-2 py-0.5 rounded-full border ${sourceConfig.color}`}
                                    >
                                      <SourceIcon className="w-2.5 h-2.5" />
                                      {sourceConfig.label}
                                    </span>
                                    {readiness && readiness.unreadyCount > 0 ? (
                                      <span className="inline-flex items-center gap-1 text-[9px] font-bold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">
                                        <AlertTriangle className="w-2.5 h-2.5" />
                                        {readiness.unreadyCount} Part/Pack Belum Ready
                                      </span>
                                    ) : readiness && readiness.totalTrackedItems > 0 ? (
                                      <span className="inline-flex items-center gap-1 text-[9px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                                        <CheckCircle2 className="w-2.5 h-2.5" />
                                        {readiness.totalTrackedItems} Part/Pack Ready
                                      </span>
                                    ) : null}
                                  </div>
                                </div>

                                {/* Action Buttons */}
                                <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                                  {!isBatch && (
                                    <>
                                      <button
                                        onClick={() => handleOpenExportOrder(order)}
                                        className="h-8 w-8 rounded-lg bg-slate-950 border border-slate-800 flex items-center justify-center text-slate-400 hover:text-white hover:border-slate-700 transition-all shadow-sm"
                                        title="Review & Salin Quote WA"
                                      >
                                        <FileText className="w-3.5 h-3.5" />
                                      </button>
                                      <button
                                        onClick={() => setPrintOrderData({ isBatch: false, data: order })}
                                        className="h-8 w-8 rounded-lg bg-slate-950 border border-slate-800 flex items-center justify-center text-slate-400 hover:text-white hover:border-slate-700 transition-all shadow-sm"
                                        title="Print Slip Pesanan (SPK)"
                                      >
                                        <Printer className="w-3.5 h-3.5" />
                                      </button>
                                    </>
                                  )}

                                  <button
                                    onClick={() => handleCopyToCatalog(order)}
                                    className="h-8 w-8 rounded-lg bg-slate-950 border border-slate-800 flex items-center justify-center text-slate-400 hover:text-emerald-400 hover:border-emerald-500/40 transition-all shadow-sm"
                                    title="Salin ke Katalog Produk"
                                  >
                                    <FolderPlus className="w-3.5 h-3.5" />
                                  </button>

                                  <button
                                    onClick={() => openCalculatorWithOrder(order)}
                                    className="h-8 w-8 rounded-lg bg-slate-950 border border-slate-800 flex items-center justify-center text-slate-400 hover:text-rose-400 hover:border-rose-500/40 transition-all shadow-sm"
                                    title="Edit di Calculator"
                                  >
                                    <Edit2 className="w-3.5 h-3.5" />
                                  </button>

                                  <button
                                    onClick={() => handleDeleteOrder(order.id, order.orderNumber)}
                                    className="h-8 w-8 rounded-lg bg-slate-950 border border-slate-800 flex items-center justify-center text-slate-400 hover:text-rose-400 hover:border-rose-500/40 transition-all shadow-sm"
                                    title="Hapus Pesanan"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>

                              {/* Card Body */}
                              <div className="flex gap-4 mb-4 relative z-10">
                                <div className="h-20 w-20 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-center overflow-hidden shrink-0 shadow-inner">
                                  {order.modelImageUrl ? (
                                    <img
                                      src={order.modelImageUrl}
                                      alt={order.modelName}
                                      className="w-full h-full object-cover"
                                    />
                                  ) : (
                                    <Printer className="w-8 h-8 text-slate-600 opacity-60" />
                                  )}
                                </div>

                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <h3 className="font-bold text-base text-white truncate group-hover:text-rose-300 transition-colors">
                                      {order.modelName}
                                    </h3>
                                    {order.sku && (
                                      <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-rose-500/10 text-rose-300 border border-rose-500/20">
                                        SKU: {order.sku}
                                      </span>
                                    )}
                                  </div>
                                  {!isBatch && (
                                    <p className="text-xs text-slate-400 flex items-center gap-1 mt-0.5">
                                      <User className="w-3 h-3 text-slate-500" />
                                      <span>{order.clientName}</span>
                                    </p>
                                  )}

                                  {/* Print Specs Badges */}
                                  <div className="mt-2.5 flex flex-wrap gap-x-3 gap-y-1.5 text-[11px] font-mono">
                                    <div className="flex items-center gap-1 text-slate-300">
                                      <Layers className="w-3.5 h-3.5 text-slate-500" />
                                      <span>{order.layerHeight || "0.20"}mm</span>
                                    </div>
                                    <div className="flex items-center gap-1 text-slate-300">
                                      <span className="text-slate-500 text-xs">#</span>
                                      <span>
                                        {String(order.infill || "15").includes("%")
                                          ? order.infill
                                          : `${order.infill || "15"}%`}
                                      </span>
                                    </div>
                                    <div className="flex items-center gap-1 text-slate-300 font-bold">
                                      <span>x{order.quantity || 1}</span>
                                      {order.qtyPart > 1 && (
                                        <span className="text-slate-400 text-[10px]">
                                          ({order.qtyPart} parts)
                                        </span>
                                      )}
                                    </div>
                                    <div className="flex items-center gap-1 text-amber-300 uppercase">
                                      <span>
                                        {order.materialType || "PLA"}{" "}
                                        {order.materialColor ? `(${order.materialColor})` : ""}
                                      </span>
                                    </div>
                                    <div className="flex items-center gap-1 text-slate-300">
                                      <Scale className="w-3.5 h-3.5 text-slate-500" />
                                      <span>
                                        {order.weight ||
                                          (order.items && order.items[0]
                                            ? (
                                                order.items[0].weightUsed / (order.quantity || 1)
                                              ).toFixed(1)
                                            : "125")}
                                        g
                                      </span>
                                    </div>
                                    <div className="flex items-center gap-1 text-slate-300">
                                      <Clock className="w-3.5 h-3.5 text-slate-500" />
                                      <span>{order.time || "4.5"}h</span>
                                    </div>
                                    {order.dueDate && (
                                      <div className="flex items-center gap-1 text-rose-400 bg-rose-500/10 px-2 py-0.5 rounded border border-rose-500/20 text-[10px] font-bold">
                                        <Calendar className="w-3 h-3 text-rose-400" />
                                        <span>
                                          Due:{" "}
                                          {new Date(order.dueDate).toLocaleDateString("id-ID")}
                                        </span>
                                      </div>
                                    )}
                                  </div>
                                </div>
                              </div>

                              {/* Card Footer */}
                              <div className="pt-3 border-t border-slate-800/80 flex justify-between items-center relative z-10">
                                <div onClick={(e) => e.stopPropagation()}>
                                  <select
                                    value={order.status}
                                    onChange={(e) =>
                                      handleStatusChange(order.id, e.target.value, false, [order])
                                    }
                                    className={`text-[10px] px-3 py-1.5 rounded-xl font-bold uppercase border bg-slate-950 cursor-pointer outline-none transition-all ${
                                      ORDER_STATUS[order.status]?.selectClass ||
                                      "text-slate-400 border-slate-700"
                                    }`}
                                  >
                                    <option value="pending">Pending</option>
                                    <option value="queued">Queued</option>
                                    <option value="printing">Printing</option>
                                    <option value="printed">Printed</option>
                                    <option value="completed">Completed</option>
                                    <option value="shipped">Shipped</option>
                                    <option value="failed">Failed</option>
                                    <option value="cancelled">Cancelled</option>
                                  </select>
                                </div>

                                <div className="flex items-end gap-3 text-right">
                                  {orderCost > 0 && (
                                    <div
                                      className="cursor-help text-right"
                                      title={`Rincian Modal Produksi Riil (HPP):\n• Filamen: ${formatIDR(orderRealCost.materialCost)}\n• Listrik: ${formatIDR(orderRealCost.energyCost)}\n• Aus Mesin: ${formatIDR(orderRealCost.wearCost)}\n• Kemasan: ${formatIDR(orderRealCost.packagingCost)}`}
                                    >
                                      <div className="flex items-center gap-1 justify-end">
                                        <p className="text-[9px] font-bold text-slate-500 uppercase">
                                          Biaya Modal
                                        </p>
                                        <span className="text-[8px] font-mono px-1 rounded bg-slate-950 border border-slate-800 text-amber-400 font-bold">
                                          HPP Riil
                                        </span>
                                      </div>
                                      <span className="font-mono text-xs text-slate-300 font-bold">
                                        {formatIDR(orderCost)}
                                      </span>
                                    </div>
                                  )}
                                  <div>
                                    <p className="text-[9px] font-bold text-slate-500 uppercase">
                                      Harga Jual
                                    </p>
                                    <span className="font-mono text-lg font-black text-rose-400">
                                      {formatIDR(order.price)}
                                    </span>
                                  </div>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              /* TABULAR VIEW */
              <div className="bg-slate-900/60 rounded-3xl border border-slate-800 overflow-hidden shadow-xl">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-950 border-b border-slate-800 text-slate-400 font-semibold uppercase tracking-wider">
                      <tr>
                        <th className="py-3.5 px-4">No. Order</th>
                        <th className="py-3.5 px-4">Model &amp; Spesifikasi</th>
                        <th className="py-3.5 px-4">Klien &amp; Sumber</th>
                        <th className="py-3.5 px-4">Qty</th>
                        <th className="py-3.5 px-4">Harga Order</th>
                        <th className="py-3.5 px-4">Status Produksi</th>
                        <th className="py-3.5 px-4 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70">
                      {filteredOrders.map((order) => {
                        const sourceKey = order.source ? order.source.toLowerCase() : "direct";
                        const sourceConfig = SOURCE_CONFIG[sourceKey] || SOURCE_CONFIG.direct!;
                        const SourceIcon = sourceConfig.Icon;
                        const readiness = orderReadinessMap.get(order.id);

                        return (
                          <tr
                            key={order.id}
                            onClick={() => openDetailOrderModal(order)}
                            className="hover:bg-slate-800/30 transition-colors cursor-pointer"
                          >
                            <td className="py-3.5 px-4 font-mono font-bold text-white text-sm">
                              <div>#{order.orderNumber}</div>
                              <div className="text-[10px] text-slate-400 font-mono font-normal mt-0.5">
                                {formatOrderIncomingDate(order)}
                              </div>
                            </td>
                            <td className="py-3.5 px-4">
                              <div className="flex items-center gap-2 flex-wrap">
                                <p className="font-bold text-white text-sm">{order.modelName}</p>
                                {order.sku && (
                                  <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-rose-500/10 text-rose-300 border border-rose-500/20">
                                    {order.sku}
                                  </span>
                                )}
                                {readiness && readiness.unreadyCount > 0 ? (
                                  <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30">
                                    ⚠ {readiness.unreadyCount} Part/Pack Belum Ready
                                  </span>
                                ) : readiness && readiness.totalTrackedItems > 0 ? (
                                  <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                                    ✓ Part/Pack Ready
                                  </span>
                                ) : null}
                              </div>
                              <p className="text-[11px] text-slate-400 font-mono mt-0.5">
                                {order.materialType || "PLA"} • {order.layerHeight || "0.20"}mm •{" "}
                                {order.infill || "15%"}
                              </p>
                            </td>
                            <td className="py-3.5 px-4">
                              <p className="font-semibold text-slate-200">{order.clientName}</p>
                              <span
                                className={`inline-flex items-center gap-1 text-[9px] font-bold uppercase px-1.5 py-0.5 rounded border mt-0.5 ${sourceConfig.color}`}
                              >
                                <SourceIcon className="w-2.5 h-2.5" />
                                {sourceConfig.label}
                              </span>
                            </td>
                            <td className="py-3.5 px-4 font-mono font-bold text-white">
                              {order.quantity} pcs
                            </td>
                            <td className="py-3.5 px-4 font-mono text-sm">
                              <span className="font-bold text-rose-400 block">{formatIDR(order.price)}</span>
                              {(() => {
                                const rCost = calculateOrderRealCost(order, settings, spools);
                                if (rCost.realHpp <= 0) return null;
                                return (
                                  <span
                                    className="text-[10px] text-slate-400 font-normal block cursor-help"
                                    title={`Rincian HPP Riil:\n• Filamen: ${formatIDR(rCost.materialCost)}\n• Listrik: ${formatIDR(rCost.energyCost)}\n• Aus Mesin: ${formatIDR(rCost.wearCost)}\n• Kemasan: ${formatIDR(rCost.packagingCost)}`}
                                  >
                                    HPP: {formatIDR(rCost.realHpp)}
                                  </span>
                                );
                              })()}
                            </td>
                            <td className="py-3.5 px-4" onClick={(e) => e.stopPropagation()}>
                              <select
                                value={order.status}
                                onChange={(e) =>
                                  handleStatusChange(order.id, e.target.value, false, [order])
                                }
                                className={`text-[11px] px-2.5 py-1 rounded-xl font-bold uppercase border bg-slate-950 cursor-pointer outline-none ${
                                  ORDER_STATUS[order.status]?.selectClass ||
                                  "text-slate-400 border-slate-700"
                                }`}
                              >
                                <option value="pending">Pending</option>
                                <option value="queued">Queued</option>
                                <option value="printing">Printing</option>
                                <option value="printed">Printed</option>
                                <option value="completed">Completed</option>
                                <option value="shipped">Shipped</option>
                                <option value="failed">Failed</option>
                                <option value="cancelled">Cancelled</option>
                              </select>
                            </td>
                            <td className="py-3.5 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  onClick={() => handleOpenExportOrder(order)}
                                  className="p-1.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-400 hover:text-white"
                                  title="Salin Quote WA"
                                >
                                  <FileText className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  onClick={() => setPrintOrderData({ isBatch: false, data: order })}
                                  className="p-1.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-400 hover:text-white"
                                  title="Print Slip Pesanan (SPK)"
                                >
                                  <Printer className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  onClick={() => openCalculatorWithOrder(order)}
                                  className="p-1.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-400 hover:text-white"
                                  title="Edit di Calculator"
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  onClick={() => handleDeleteOrder(order.id, order.orderNumber)}
                                  className="p-1.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-400 hover:text-rose-400"
                                  title="Hapus Pesanan"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
      </main>

      {/* ==================================================================== */}
      {/* ORDER EXPORT MODAL (Review & Salin WhatsApp Quotation)               */}
      {/* Identik dengan OrderExportModal.jsx pada GooFlow                     */}
      {/* ==================================================================== */}
      {exportOrder && (
        <div className="fixed inset-0 z-[400] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-slate-900 border border-slate-800 w-full max-w-lg rounded-3xl p-6 shadow-2xl space-y-4 animate-in zoom-in-95 duration-200 text-slate-100 max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-rose-500/20 text-rose-400 flex items-center justify-center">
                  <FileText className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-white">Review &amp; Copy Quotation</h3>
                  <p className="text-[10px] text-slate-400 font-mono">
                    {exportOrder.isBatch
                      ? `Batch #${exportOrder.id}`
                      : `#${exportOrder.orderNumber} - ${exportOrder.modelName}`}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setExportOrder(null)}
                className="w-8 h-8 rounded-full bg-slate-800 text-slate-400 hover:text-white flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Marketplace Channel Selector */}
            {(() => {
              const orderRawSource = (
                exportOrder.isBatch 
                  ? exportOrder.orders?.[0]?.source 
                  : exportOrder.source
              ) || "direct";
              const orderChannel = orderRawSource.toLowerCase();
              const resolvedChannel = exportMarketplaceOption === "auto" ? orderChannel : exportMarketplaceOption.toLowerCase();
              const tokopediaLink = settings?.tokopediaLink || "https://tokopedia.com/goocanan";
              const shopeeLink = settings?.shopeeLink || "https://shopee.co.id/goocanan";

              return (
                <div className="flex flex-col gap-2 bg-slate-950/70 p-3 rounded-2xl border border-slate-800">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                      <Store className="w-3.5 h-3.5 text-rose-400" />
                      Tautan &amp; Opsi Marketplace:
                    </span>
                    <span className="text-[10px] text-slate-400 font-mono">
                      Sumber Order: <strong className="text-white uppercase">{orderChannel}</strong>
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {[
                      { id: "auto", label: `Auto (${orderChannel})`, icon: Store },
                      { id: "tokopedia", label: "Tokopedia", icon: Store },
                      { id: "shopee", label: "Shopee", icon: ShoppingBag },
                      { id: "all", label: "Semua Link", icon: ExternalLink },
                    ].map((opt) => {
                      const Icon = opt.icon;
                      const isSelected = exportMarketplaceOption === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setExportMarketplaceOption(opt.id)}
                          className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-xl text-[11px] font-bold transition-all ${
                            isSelected
                              ? opt.id === "tokopedia"
                                ? "bg-emerald-600 text-white shadow-md shadow-emerald-600/30"
                                : opt.id === "shopee"
                                ? "bg-orange-600 text-white shadow-md shadow-orange-600/30"
                                : "bg-rose-600 text-white shadow-md shadow-rose-600/30"
                              : "bg-slate-900 text-slate-400 hover:text-white hover:bg-slate-800 border border-slate-800"
                          }`}
                        >
                          <Icon className="w-3 h-3" />
                          <span className="truncate">{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Active Link Preview Pill */}
                  <div className="flex items-center gap-2 pt-1 text-[11px]">
                    <span className="text-slate-500 font-semibold text-[10px]">Tautan Aktif:</span>
                    {resolvedChannel === "tokopedia" ? (
                      <a
                        href={tokopediaLink}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-emerald-400 hover:underline font-mono text-[11px] truncate max-w-xs"
                      >
                        <Store className="w-3 h-3 shrink-0" />
                        <span className="truncate">{tokopediaLink}</span>
                        <ExternalLink className="w-3 h-3 shrink-0" />
                      </a>
                    ) : resolvedChannel === "shopee" ? (
                      <a
                        href={shopeeLink}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-orange-400 hover:underline font-mono text-[11px] truncate max-w-xs"
                      >
                        <ShoppingBag className="w-3 h-3 shrink-0" />
                        <span className="truncate">{shopeeLink}</span>
                        <ExternalLink className="w-3 h-3 shrink-0" />
                      </a>
                    ) : resolvedChannel === "all" ? (
                      <div className="flex items-center gap-2 flex-wrap font-mono text-[10px]">
                        <span className="text-emerald-400">Tokopedia</span>
                        <span className="text-slate-600">•</span>
                        <span className="text-orange-400">Shopee</span>
                      </div>
                    ) : (
                      <span className="text-sky-400 font-mono text-[11px]">Direct Sale (Transfer Langsung / WA)</span>
                    )}
                  </div>
                </div>
              );
            })()}

            {(() => {
              const orderRawSource = (
                exportOrder.isBatch 
                  ? exportOrder.orders?.[0]?.source 
                  : exportOrder.source
              ) || "direct";
              const orderChannel = orderRawSource.toLowerCase();
              const resolvedChannel = exportMarketplaceOption === "auto" ? orderChannel : exportMarketplaceOption.toLowerCase();
              const tokopediaLink = settings?.tokopediaLink || "https://tokopedia.com/goocanan";
              const shopeeLink = settings?.shopeeLink || "https://shopee.co.id/goocanan";

              let fullQuoteText = "";

              if (exportOrder.isBatch) {
                const oList = exportOrder.orders || [];
                const batchId = exportOrder.id;
                const cName = oList[0]?.clientName || "Valued Customer";
                const bPrice = oList.reduce((sum: number, o: Order) => sum + (o.price || 0), 0);

                let totalUnits = 0;
                const specs = oList
                  .map((o: Order, idx: number) => {
                    const w =
                      o.weight ||
                      (o.items && o.items[0]
                        ? o.items[0].weightUsed / (o.quantity || 1)
                        : 125);
                    const t = o.time || 4.5;
                    const q = o.quantity || 1;
                    const inf = o.infill || "15%";
                    const mat = normalizeQuotationMaterialName(o.materialType);
                    return `${idx + 1}. *[${o.modelName}]* (${o.qtyPart || 1} pcs) (x${q} SET)
• Bahan  : ${mat} ${o.materialColor ? `(${o.materialColor})` : ""}
• Layer  : ${o.layerHeight || "0.20"}mm
• Infill : ${String(inf).includes("%") ? inf : `${inf}%`}
• Berat  : ${w} gram/pcs (Total: ${w * q} gram)
• Durasi : ${t} jam/pcs (Total: ${t * q} jam)`;
                  })
                  .join("\n\n");

                const costDetails = oList
                  .map((o: Order) => {
                    const w =
                      o.weight ||
                      (o.items && o.items[0]
                        ? o.items[0].weightUsed / (o.quantity || 1)
                        : 125);
                    const t = o.time || 4.5;
                    const q = o.quantity || 1;
                    const lh = o.layerHeight || "0.20";
                    const baseP = getBasePrintPrice(w, t, 400, 3000);
                    const u = getMarketplaceUnits(baseP) * q;
                    const unitP = getLayerUnitPrice(lh, o.materialType || "PLA", settings.layerPricing);
                    const mat = normalizeQuotationMaterialName(o.materialType);
                    totalUnits += u;
                    return `• *${o.modelName}* (${mat} - ${lh}mm): ${u} unit x Rp ${unitP.toLocaleString(
                      "id-ID"
                    )} ➜ *Rp ${Math.round(o.price).toLocaleString("id-ID")}*`;
                  })
                  .join("\n");

                const variantLines = oList.map((o: Order, idx: number) => {
                  const mat = normalizeQuotationMaterialName(o.materialType);
                  const lh = o.layerHeight || "0.20";
                  const w = o.weight || (o.items && o.items[0] ? o.items[0].weightUsed / (o.quantity || 1) : 125);
                  const t = o.time || 4.5;
                  const q = o.quantity || 1;
                  const u = getMarketplaceUnits(getBasePrintPrice(w, t, 400, 3000)) * q;
                  const up = getLayerUnitPrice(lh, o.materialType || "PLA", settings.layerPricing);
                  return `   - Model ${idx + 1} (${o.modelName}): Pilih Bahan *${mat}* & Layer *${lh}mm* ➜ Masukkan *${u} Unit* (@ Rp ${up.toLocaleString("id-ID")}/unit)`;
                }).join("\n");

                let checkoutSection = "";
                if (resolvedChannel === "tokopedia") {
                  checkoutSection = `🛒 *CARA & PROSEDUR ORDER TOKOPEDIA (BATCH):*
1. Buka etalase produk *Custom 3D Print* di Tokopedia kami:
   👉 ${tokopediaLink}
2. Masukkan rincian varian untuk setiap model ke dalam keranjang:
${variantLines}
   👉 *Total Keseluruhan Keranjang: ${totalUnits} UNIT*
3. Cantumkan catatan/note pesanan: *QUOTATION BATCH #${batchId}*
4. Lanjutkan proses checkout & pembayaran.

🔗 *Link Toko Tokopedia:*
${tokopediaLink}`;
                } else if (resolvedChannel === "shopee") {
                  checkoutSection = `🛒 *CARA & PROSEDUR ORDER SHOPEE (BATCH):*
1. Buka etalase produk *Custom 3D Print* di Shopee kami:
   👉 ${shopeeLink}
2. Masukkan rincian varian untuk setiap model ke dalam keranjang:
${variantLines}
   👉 *Total Keseluruhan Keranjang: ${totalUnits} UNIT*
3. Cantumkan catatan/note pesanan: *QUOTATION BATCH #${batchId}*
4. Lanjutkan proses checkout & pembayaran.

🔗 *Link Toko Shopee:*
${shopeeLink}`;
                } else if (resolvedChannel === "all") {
                  checkoutSection = `🛒 *CARA & PROSEDUR ORDER MARKETPLACE (Shopee / Tokopedia):*
1. Buka etalase produk *Custom 3D Print* di toko kami:
   • Tokopedia: ${tokopediaLink}
   • Shopee   : ${shopeeLink}
2. Masukkan rincian varian untuk setiap model ke dalam keranjang:
${variantLines}
   👉 *Total Keseluruhan Keranjang: ${totalUnits} UNIT*
3. Cantumkan catatan/note pesanan: *QUOTATION BATCH #${batchId}*
4. Lanjutkan proses checkout & pembayaran.

🔗 *Link Order Marketplace:*
• Tokopedia: ${tokopediaLink}
• Shopee   : ${shopeeLink}`;
                } else {
                  checkoutSection = `💬 *CARA & PROSEDUR PEMBAYARAN DIRECT / TRANSFER:*
1. Balas pesan ini untuk konfirmasi pesanan atau transfer langsung ke rekening admin.
2. Cantumkan catatan/note pesanan: *QUOTATION BATCH #${batchId}*.

🛒 *Opsi Pembayaran via Marketplace (Jika Diperlukan):*
• Tokopedia (${totalUnits} Unit): ${tokopediaLink}
• Shopee (${totalUnits} Unit)   : ${shopeeLink}`;
                }

                fullQuoteText = `📦 *QUOTATION BATCH #${batchId}*
*Client  : ${cName}*
------------------------------------------

🛠 *SPESIFIKASI BATCH PRODUKSI*
${specs}

💰 *RINCIAN BIAYA & HARGA VARIAN*
${costDetails}
------------------------------------------
*TOTAL AKHIR BATCH : Rp ${Math.round(bPrice).toLocaleString("id-ID")}*
*TOTAL UNIT MARKETPLACE : ${totalUnits} UNIT*

${checkoutSection}
------------------------------------------
Terima kasih telah mencetak di GOOCANAN GooFlow!`;
              } else {
                const o = exportOrder;
                const w =
                  o.weight ||
                  (o.items && o.items[0]
                    ? o.items[0].weightUsed / (o.quantity || 1)
                    : 125);
                const t = o.time || 4.5;
                const q = o.quantity || 1;
                const lh = o.layerHeight || "0.20";
                const baseP = getBasePrintPrice(w, t, 400, 3000);
                const units = getMarketplaceUnits(baseP) * q;
                const unitP = getLayerUnitPrice(lh, o.materialType || "PLA", settings.layerPricing);
                const mat = normalizeQuotationMaterialName(o.materialType);

                let checkoutSection = "";
                if (resolvedChannel === "tokopedia") {
                  checkoutSection = `🛒 *CARA & PROSEDUR PEMBAYARAN TOKOPEDIA:*
1. Buka etalase produk *Custom 3D Print* di Tokopedia kami:
   👉 ${tokopediaLink}
2. Tentukan pilihan varian:
   👉 *Varian Bahan : ${mat}*
   👉 *Varian Layer : Layer ${lh}mm*
3. Masukkan jumlah *${units} Unit* ke keranjang (@ Rp ${unitP.toLocaleString("id-ID")}/unit).
4. Cantumkan catatan order: *#${o.orderNumber}*.
5. Selesaikan checkout dan pembayaran.

🔗 *Link Toko Tokopedia:*
${tokopediaLink}`;
                } else if (resolvedChannel === "shopee") {
                  checkoutSection = `🛒 *CARA & PROSEDUR PEMBAYARAN SHOPEE:*
1. Buka etalase produk *Custom 3D Print* di Shopee kami:
   👉 ${shopeeLink}
2. Tentukan pilihan varian:
   👉 *Varian Bahan : ${mat}*
   👉 *Varian Layer : Layer ${lh}mm*
3. Masukkan jumlah *${units} Unit* ke keranjang (@ Rp ${unitP.toLocaleString("id-ID")}/unit).
4. Cantumkan catatan order: *#${o.orderNumber}*.
5. Selesaikan checkout dan pembayaran.

🔗 *Link Toko Shopee:*
${shopeeLink}`;
                } else if (resolvedChannel === "all") {
                  checkoutSection = `🛒 *CARA & PROSEDUR PEMBAYARAN MARKETPLACE (Shopee / Tokopedia):*
1. Buka etalase produk *Custom 3D Print* di toko kami:
   • Tokopedia: ${tokopediaLink}
   • Shopee   : ${shopeeLink}
2. Tentukan pilihan varian:
   👉 *Varian Bahan : ${mat}*
   👉 *Varian Layer : Layer ${lh}mm*
3. Masukkan jumlah *${units} Unit* ke keranjang (@ Rp ${unitP.toLocaleString("id-ID")}/unit).
4. Cantumkan catatan order: *#${o.orderNumber}*.
5. Selesaikan checkout dan pembayaran.

🔗 *Link Order Marketplace:*
• Tokopedia: ${tokopediaLink}
• Shopee   : ${shopeeLink}`;
                } else {
                  checkoutSection = `💬 *CARA & PROSEDUR PEMBAYARAN DIRECT / TRANSFER:*
1. Balas pesan ini untuk konfirmasi pesanan atau transfer langsung ke rekening admin.
2. Cantumkan catatan order: *#${o.orderNumber}*.

🛒 *Opsi Pembayaran via Marketplace (Jika Diperlukan):*
• Tokopedia (${units} Unit): ${tokopediaLink}
• Shopee (${units} Unit)   : ${shopeeLink}`;
                }

                fullQuoteText = `📦 *ORDER CONFIRMATION #${o.orderNumber}*
*Klien: ${o.clientName}*
------------------------------------------

*[${o.modelName}]* (${o.qtyPart || 1} pcs) (x${q} SET)
• Bahan      : ${mat} ${o.materialColor ? `(${o.materialColor})` : ""}
• Layer      : ${lh}mm
• Infill     : ${o.infill || "15%"}
• Berat      : ${w * q} gram
• Waktu      : ${t * q} jam
• Marketplace: ${units} Unit (@ Rp ${unitP.toLocaleString("id-ID")}/unit)
------------------------------------------
*TOTAL HARGA : Rp ${Math.round(o.price).toLocaleString("id-ID")}*
*ORDER UNIT  : ${units} UNITS*

${checkoutSection}
------------------------------------------
Terima kasih telah mencetak di GOOCANAN GooFlow!`;
              }

              return (
                <>
                  <div className="flex-1 overflow-y-auto bg-slate-950 p-4 rounded-2xl border border-slate-800 font-mono text-xs text-slate-300 whitespace-pre-wrap select-all leading-relaxed shadow-inner">
                    {fullQuoteText}
                  </div>

                  <div className="flex gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => setExportOrder(null)}
                      className="flex-1 py-3 rounded-xl font-bold text-xs text-slate-400 bg-slate-800/60 hover:bg-slate-800 transition-all border border-slate-700"
                    >
                      Tutup
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(fullQuoteText);
                        showToast("Quotation WhatsApp berhasil disalin ke clipboard!");
                        setExportOrder(null);
                      }}
                      className="flex-[2] py-3 rounded-xl font-bold text-xs text-white bg-rose-600 hover:bg-rose-500 shadow-lg shadow-rose-600/30 transition-all active:scale-95 flex items-center justify-center gap-2"
                    >
                      <Copy className="w-4 h-4" />
                      <span>Salin ke Clipboard</span>
                    </button>
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* PRODUCTION WORK ORDER PRINT SLIP MODAL (SPK)                         */}
      {/* ==================================================================== */}
      {printOrderData && (
        <div className="fixed inset-0 z-[500] flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm animate-in fade-in duration-200 print-modal-container">
          <div className="bg-slate-900 border border-slate-800 w-full max-w-2xl rounded-3xl p-6 shadow-2xl space-y-4 animate-in zoom-in-95 duration-200 text-slate-100 max-h-[90vh] flex flex-col print-sheet">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-slate-800 pb-3 print:hidden">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-rose-500/20 text-rose-400 flex items-center justify-center">
                  <Printer className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-white">Print Slip Pesanan Produksi (SPK)</h3>
                  <p className="text-[10px] text-slate-400 font-mono">
                    {printOrderData.isBatch
                      ? `Batch #${printOrderData.data.id}`
                      : `#${printOrderData.data.orderNumber} - ${printOrderData.data.modelName}`}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setPrintOrderData(null)}
                className="w-8 h-8 rounded-full bg-slate-800 text-slate-400 hover:text-white flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Printable Slip Paper Preview */}
            <div
              id="printable-spk-slip"
              className="flex-1 overflow-y-auto bg-white text-slate-950 p-6 sm:p-8 rounded-2xl font-sans text-xs border border-slate-200 shadow-inner space-y-5 print:p-0 print:border-none print:shadow-none"
            >
              {/* Slip Header */}
              <div className="flex justify-between items-start border-b-2 border-slate-900 pb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-black text-lg tracking-wider text-slate-950 uppercase">
                      GOOCANAN GOOFLOW
                    </span>
                    <span className="text-[10px] bg-slate-900 text-white font-mono px-2 py-0.5 rounded font-bold">
                      SPK PRODUKSI
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 mt-0.5 font-medium">
                    Additive Manufacturing &amp; Farm Job Ticket
                  </p>
                </div>
                <div className="text-right font-mono">
                  <div className="text-sm font-black text-slate-950">
                    {printOrderData.isBatch
                      ? `BATCH #${printOrderData.data.id}`
                      : `#${printOrderData.data.orderNumber}`}
                  </div>
                  <div className="text-[10px] text-slate-500 mt-0.5">
                    Tgl Masuk: {formatOrderIncomingDate(
                      printOrderData.isBatch
                        ? printOrderData.data.orders?.[0]
                        : printOrderData.data
                    )}
                  </div>
                </div>
              </div>

              {/* Order Meta Header */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 p-3 bg-slate-100 rounded-xl text-[11px] border border-slate-200">
                <div>
                  <span className="text-slate-500 block text-[10px] font-semibold uppercase">Nama Klien / Pembeli</span>
                  <span className="font-bold text-slate-900 text-xs">
                    {printOrderData.isBatch
                      ? printOrderData.data.orders?.[0]?.clientName || "Valued Customer"
                      : printOrderData.data.clientName || "Valued Customer"}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[10px] font-semibold uppercase">Sumber Pesanan</span>
                  <span className="font-bold text-slate-900 uppercase text-xs">
                    {printOrderData.isBatch
                      ? printOrderData.data.orders?.[0]?.source || "Direct"
                      : printOrderData.data.source || "Direct"}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[10px] font-semibold uppercase">Total Tagihan</span>
                  <span className="font-bold text-slate-900 font-mono text-xs">
                    Rp {Math.round(
                      printOrderData.isBatch
                        ? printOrderData.data.orders?.reduce((sum: number, o: Order) => sum + (o.price || 0), 0)
                        : printOrderData.data.price || 0
                    ).toLocaleString("id-ID")}
                  </span>
                </div>
              </div>

              {/* Products Table */}
              <div>
                <h4 className="font-bold text-[11px] uppercase tracking-wider text-slate-800 mb-2">
                  Daftar Produk &amp; Parameter Cetak
                </h4>
                <div className="border border-slate-300 rounded-xl overflow-hidden">
                  <table className="w-full text-left text-[11px] divide-y divide-slate-200">
                    <thead className="bg-slate-100 font-bold text-slate-700">
                      <tr>
                        <th className="py-2 px-3">No</th>
                        <th className="py-2 px-3">Produk / Model</th>
                        <th className="py-2 px-3">Qty</th>
                        <th className="py-2 px-3">Material &amp; Warna</th>
                        <th className="py-2 px-3">SKU Filament</th>
                        <th className="py-2 px-3">Layer / Infill</th>
                        <th className="py-2 px-3 text-right">Berat &amp; Waktu</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {(printOrderData.isBatch ? printOrderData.data.orders : [printOrderData.data]).map(
                        (item: any, idx: number) => {
                          const w = item.weight || (item.items?.[0] ? item.items[0].weightUsed / (item.quantity || 1) : 125);
                          const t = item.time || 4.5;
                          const q = item.quantity || 1;
                          const qPart = item.qtyPart || 1;
                          const matchedSpool = spools.find((s) => s.id === item.items?.[0]?.inventoryId);
                          const filamentSku =
                            item.filamentSku ||
                            matchedSpool?.sku ||
                            `${(item.materialType || "PLA").toUpperCase().replace(/\+/g, "P")}-${(item.materialColor || "BLK").substring(0, 3).toUpperCase()}-001`;

                          return (
                            <tr key={item.id || idx}>
                              <td className="py-2.5 px-3 font-mono font-bold">{idx + 1}</td>
                              <td className="py-2.5 px-3">
                                <div className="font-bold text-slate-900">{item.modelName}</div>
                                {item.orderNumber && (
                                  <div className="text-[10px] text-slate-500 font-mono">#{item.orderNumber}</div>
                                )}
                              </td>
                              <td className="py-2.5 px-3 font-mono font-bold text-slate-900">
                                {q} SET ({q * qPart} pcs)
                              </td>
                              <td className="py-2.5 px-3">
                                <span className="font-semibold">{normalizeQuotationMaterialName(item.materialType)}</span>
                                <span className="text-slate-500 block text-[10px]">{item.materialColor || "Default"}</span>
                              </td>
                              <td className="py-2.5 px-3 font-mono font-bold text-slate-800 text-[10px]">
                                <span className="bg-slate-100 px-1.5 py-0.5 rounded border border-slate-300">
                                  {filamentSku}
                                </span>
                              </td>
                              <td className="py-2.5 px-3 font-mono text-[10px]">
                                <div>{item.layerHeight || "0.20"}mm</div>
                                <div className="text-slate-500">{item.infill || "15%"}</div>
                              </td>
                              <td className="py-2.5 px-3 font-mono text-right text-[10px]">
                                <div className="font-bold text-slate-900">{w * q}g</div>
                                <div className="text-slate-500">{t * q} jam</div>
                              </td>
                            </tr>
                          );
                        }
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Checklist Part Komponen Tambahan & Packaging */}
              {(() => {
                const spkOrders: Order[] = printOrderData.isBatch
                  ? printOrderData.data.orders || []
                  : [printOrderData.data];
                const non3dEntries = spkOrders.flatMap((o) =>
                  normalizeOrderComponents(o.components)
                    .filter((c) => c.partType === "non_3d")
                    .map((c) => ({
                      orderNumber: o.orderNumber,
                      name: c.name || c.otherPartCategory || "Part Tambahan",
                      category: c.otherPartCategory || "Part",
                      qtyTotal: Math.max(1, Number(c.qtyPart) || 1) * Math.max(1, Number(o.quantity) || 1),
                      asset: c.selectedAssetId ? assets.find((a) => a.id === c.selectedAssetId) : undefined,
                    }))
                );
                const print3dEntries = spkOrders.flatMap((o) =>
                  normalizeOrderComponents(o.components)
                    .filter((c) => c.partType !== "non_3d")
                    .filter(
                      (c) =>
                        c.printMode === "multicolor" ||
                        (Array.isArray(c.subParts) && c.subParts.length > 0)
                    )
                    .map((c) => ({
                      orderNumber: o.orderNumber,
                      component: c,
                      summary: compute3DPartFilamentSummary(c, spools as any),
                    }))
                );
                const pkgEntries = spkOrders.flatMap((o) => {
                  const pkg = normalizeOrderPackaging(o.packaging);
                  const slotEntries = PACKAGING_SLOTS.filter((s) => pkg[s.key]?.enabled).map((s) => {
                    const sl = pkg[s.key]!;
                    return {
                      orderNumber: o.orderNumber,
                      slotLabel: s.shortLabel,
                      name: sl.name || s.shortLabel,
                      qty: Math.max(1, Number(sl.qty) || 1),
                      asset: sl.assetId ? assets.find((a) => a.id === sl.assetId) : undefined,
                    };
                  });
                  const extraEntries = (pkg.extras || []).map((ex) => ({
                    orderNumber: o.orderNumber,
                    slotLabel: "Kemasan Lainnya",
                    name: ex.name || "Kemasan Lainnya",
                    qty: Math.max(1, Number(ex.qty) || 1),
                    asset: ex.assetId ? assets.find((a) => a.id === ex.assetId) : undefined,
                  }));
                  return [...slotEntries, ...extraEntries];
                });

                if (
                  non3dEntries.length === 0 &&
                  pkgEntries.length === 0 &&
                  print3dEntries.length === 0
                )
                  return null;

                return (
                  <div className="pt-2 border-t border-slate-200 space-y-2">
                    {print3dEntries.length > 0 && (
                      <div className="space-y-1.5">
                        <span className="font-bold text-[11px] uppercase tracking-wider text-slate-800 block">
                          Detail Bed Cetak 3D (Sub-Bagian Part &amp; Multicolor):
                        </span>
                        <div className="space-y-1.5 text-[10px]">
                          {print3dEntries.map((entry, i) => (
                            <div
                              key={`spk-3d-${i}`}
                              className="border border-slate-300 px-2.5 py-2 rounded-lg bg-slate-50 space-y-1"
                            >
                              <div className="flex items-center justify-between font-bold text-slate-900">
                                <span>
                                  {entry.component.name} ({entry.component.qtyPart}x set)
                                  {printOrderData.isBatch ? ` [#${entry.orderNumber}]` : ""}
                                </span>
                                <span className="font-mono">
                                  {entry.summary.isMulticolor
                                    ? `Multicolor (${entry.summary.slots.length} warna • ${entry.summary.perSetWeight}g)`
                                    : `${entry.summary.summaryLabel} • ${entry.summary.perSetWeight}g`}
                                </span>
                              </div>
                              {entry.component.subParts && entry.component.subParts.length > 0 && (
                                <div className="text-slate-700">
                                  <span className="font-semibold">Bagian di Bed: </span>
                                  {entry.component.subParts
                                    .map((sp) => `${sp.name} (${sp.qty}x)`)
                                    .join(", ")}
                                </div>
                              )}
                              {entry.summary.isMulticolor && (
                                <div className="text-slate-700">
                                  <span className="font-semibold">Slot Filament: </span>
                                  {entry.summary.slots
                                    .map((sl, idx) => `#${idx + 1} ${sl.label} (${sl.weight}g)`)
                                    .join(" | ")}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {(non3dEntries.length > 0 || pkgEntries.length > 0) && (
                      <>
                        <span className="font-bold text-[11px] uppercase tracking-wider text-slate-800 block">
                          Part Komponen Tambahan &amp; Kemasan (Packing List):
                        </span>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[10px]">
                          {non3dEntries.map((p, i) => (
                            <div
                              key={`spk-part-${i}`}
                              className="flex items-center justify-between gap-2 border border-slate-300 px-2.5 py-1.5 rounded-lg bg-slate-50"
                            >
                              <div className="flex items-center gap-2">
                                <span className="w-3.5 h-3.5 border border-slate-400 rounded inline-block shrink-0" />
                                <span>
                                  <strong className="text-slate-900">{p.name}</strong> ({p.category})
                                  {printOrderData.isBatch ? ` [#${p.orderNumber}]` : ""}
                                </span>
                              </div>
                              <span className="font-mono font-bold text-slate-900 shrink-0">
                                {p.qtyTotal} pcs {p.asset ? "✓" : "(Manual)"}
                              </span>
                            </div>
                          ))}
                          {pkgEntries.map((pk, i) => (
                            <div
                              key={`spk-pkg-${i}`}
                              className="flex items-center justify-between gap-2 border border-slate-300 px-2.5 py-1.5 rounded-lg bg-amber-50/70"
                            >
                              <div className="flex items-center gap-2">
                                <span className="w-3.5 h-3.5 border border-slate-400 rounded inline-block shrink-0" />
                                <span>
                                  <strong className="text-slate-900">{pk.slotLabel}:</strong> {pk.name}
                                  {printOrderData.isBatch ? ` [#${pk.orderNumber}]` : ""}
                                </span>
                              </div>
                              <span className="font-mono font-bold text-slate-900 shrink-0">
                                {pk.qty} pcs {pk.asset ? "✓" : "(Manual)"}
                              </span>
                            </div>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                );
              })()}

              {/* QC / SOP Checklist */}
              <div className="pt-2 border-t border-slate-200">
                <span className="font-bold text-[11px] uppercase tracking-wider text-slate-800 block mb-2">
                  Checklist Tahapan Produksi &amp; Quality Control:
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[10px]">
                  <div className="flex items-center gap-2 border border-slate-300 p-2 rounded-lg">
                    <span className="w-4 h-4 border border-slate-400 rounded inline-block" />
                    <span>1. Slicing Model (.gcode)</span>
                  </div>
                  <div className="flex items-center gap-2 border border-slate-300 p-2 rounded-lg">
                    <span className="w-4 h-4 border border-slate-400 rounded inline-block" />
                    <span>2. Pasang Spool Filament</span>
                  </div>
                  <div className="flex items-center gap-2 border border-slate-300 p-2 rounded-lg">
                    <span className="w-4 h-4 border border-slate-400 rounded inline-block" />
                    <span>3. Kalibrasi First Layer Bed</span>
                  </div>
                  <div className="flex items-center gap-2 border border-slate-300 p-2 rounded-lg">
                    <span className="w-4 h-4 border border-slate-400 rounded inline-block" />
                    <span>4. Lepas &amp; Support Clean</span>
                  </div>
                  <div className="flex items-center gap-2 border border-slate-300 p-2 rounded-lg">
                    <span className="w-4 h-4 border border-slate-400 rounded inline-block" />
                    <span>5. QC Fisik &amp; Dimensi OK</span>
                  </div>
                  <div className="flex items-center gap-2 border border-slate-300 p-2 rounded-lg">
                    <span className="w-4 h-4 border border-slate-400 rounded inline-block" />
                    <span>6. Packing Box &amp; Resi</span>
                  </div>
                </div>
              </div>

              {/* Signatures & Notes */}
              <div className="grid grid-cols-2 gap-6 pt-4 border-t border-slate-200 text-[10px]">
                <div>
                  <span className="text-slate-500 font-semibold block uppercase">Catatan Operator / Farm:</span>
                  <div className="h-14 border border-dashed border-slate-300 rounded-lg mt-1 p-2 text-slate-400 italic">
                    Tulis catatan khusus pengerjaan di sini...
                  </div>
                </div>
                <div className="flex flex-col justify-between text-right">
                  <span className="text-slate-500 font-semibold uppercase">Petugas Cetak / QC:</span>
                  <div className="pt-8">
                    <span className="font-bold border-t border-slate-400 px-8 inline-block text-slate-800">
                      Operator Farm Goocanan
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Modal Actions */}
            <div className="flex gap-3 pt-2 print:hidden">
              <button
                type="button"
                onClick={() => setPrintOrderData(null)}
                className="flex-1 py-3 rounded-xl font-bold text-xs text-slate-400 bg-slate-800/60 hover:bg-slate-800 transition-all border border-slate-700"
              >
                Tutup
              </button>
              <button
                type="button"
                onClick={() => {
                  window.print();
                }}
                className="flex-[2] py-3 rounded-xl font-bold text-xs text-white bg-rose-600 hover:bg-rose-500 shadow-lg shadow-rose-600/30 transition-all active:scale-95 flex items-center justify-center gap-2"
              >
                <Printer className="w-4 h-4" />
                <span>Cetak Slip Pesanan (Print / PDF)</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* ORDER DETAIL & STOCK READINESS MODAL                                 */}
      {/* ==================================================================== */}
      {detailOrder && (() => {
        const liveReadiness = evaluateOrderStockReadiness(
          {
            quantity: detailOrder.quantity,
            components: detailComponents,
            packaging: detailPackaging,
          },
          assets
        );
        const canShipOrComplete = liveReadiness.isReadyToShipOrComplete;
        const alreadyCompleted = detailOrder.status === "completed";

        return (
          <div
            className="fixed inset-0 z-[480] flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-150"
            onClick={() => setDetailOrder(null)}
          >
            <div
              className="bg-slate-900 border border-slate-800 w-full max-w-3xl max-h-[90vh] rounded-3xl p-5 sm:p-6 shadow-2xl flex flex-col gap-4 overflow-hidden text-slate-100"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Modal Header */}
              <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3.5 shrink-0">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-mono font-black px-2 py-0.5 rounded-lg bg-rose-500/20 text-rose-300 border border-rose-500/30">
                      #{detailOrder.orderNumber}
                    </span>
                    <span
                      className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-lg border ${
                        ORDER_STATUS[detailOrder.status]?.selectClass ||
                        "text-slate-300 border-slate-700"
                      }`}
                    >
                      {ORDER_STATUS[detailOrder.status]?.label || detailOrder.status}
                    </span>
                    {!canShipOrComplete ? (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-lg bg-amber-500/20 text-amber-300 border border-amber-500/40 inline-flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3" />
                        {liveReadiness.unreadyCount} Item Belum Ready di Stok
                      </span>
                    ) : (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-lg bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" />
                        Stok Part &amp; Packaging Ready
                      </span>
                    )}
                  </div>
                  <h3 className="text-lg font-black text-white mt-1.5">
                    {detailOrder.modelName}
                  </h3>
                  <p className="text-xs text-slate-400">
                    Klien: <strong className="text-slate-200">{detailOrder.clientName}</strong> • Qty Order:{" "}
                    <strong className="text-white">{detailOrder.quantity} Set</strong> • Material:{" "}
                    {detailOrder.materialType || "PLA"} ({detailOrder.materialColor || "-"}) • Total:{" "}
                    <strong className="text-rose-400 font-mono">{formatIDR(detailOrder.price)}</strong>
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setDetailOrder(null)}
                  className="w-8 h-8 rounded-full bg-slate-800 text-slate-400 hover:text-white flex items-center justify-center shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Scrollable Body */}
              <div className="flex-1 overflow-y-auto space-y-5 pr-1">
                {/* 1. Komponen Part Section */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-black uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                      <Wrench className="w-3.5 h-3.5 text-amber-400" />
                      <span>Komponen Part Pesanan (Stok Part Tambahan)</span>
                    </h4>
                    <span className="text-[10px] text-slate-400">
                      Qty dikalikan {detailOrder.quantity || 1} set pesanan
                    </span>
                  </div>
                  {renderNon3DComponentsEditor(
                    detailComponents,
                    setDetailComponents,
                    detailOrder.quantity || 1
                  )}
                </div>

                {/* 2. Packaging Section */}
                <div className="space-y-2 pt-3 border-t border-slate-800/80">
                  <h4 className="text-xs font-black uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                    <Boxes className="w-3.5 h-3.5 text-cyan-400" />
                    <span>Packaging / Kemasan (Cardboard, Bubblewrap, Mail Wrap)</span>
                  </h4>
                  {renderPackagingEditor(detailPackaging, setDetailPackaging)}
                </div>
              </div>

              {/* Modal Footer Actions */}
              <div className="pt-3 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const target = detailOrder;
                      setDetailOrder(null);
                      openCalculatorWithOrder(target);
                    }}
                    className="px-3 py-2 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700"
                  >
                    Edit di Calculator
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPrintOrderData({ isBatch: false, data: { ...detailOrder, components: detailComponents, packaging: detailPackaging } });
                    }}
                    className="px-3 py-2 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 inline-flex items-center gap-1.5"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>SPK</span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={isSavingDetail}
                    onClick={() => handleSaveDetailOrder()}
                    className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-white border border-slate-600 disabled:opacity-50"
                  >
                    {isSavingDetail ? "Menyimpan..." : "Simpan Pilihan Stok"}
                  </button>

                  {!alreadyCompleted && (
                    <>
                      <button
                        type="button"
                        disabled={isSavingDetail || !canShipOrComplete}
                        onClick={() => handleSaveDetailOrder("shipped")}
                        title={
                          canShipOrComplete
                            ? "Simpan stok & ubah status ke Shipped"
                            : "Pilih semua part komponen & packaging dari stok terlebih dahulu"
                        }
                        className="px-4 py-2 rounded-xl text-xs font-bold bg-cyan-600 hover:bg-cyan-500 text-white disabled:opacity-40 disabled:cursor-not-allowed transition-all"
                      >
                        Simpan &amp; Shipped
                      </button>

                      <button
                        type="button"
                        disabled={isSavingDetail || !canShipOrComplete}
                        onClick={async () => {
                          if (!detailOrder) return;
                          const ok = await handleSaveDetailOrder();
                          if (!ok) return;
                          const updatedOrd: Order = {
                            ...detailOrder,
                            components: detailComponents,
                            packaging: detailPackaging,
                          };
                          setDetailOrder(null);
                          await handleStatusChange(updatedOrd.id, "completed", false, [updatedOrd]);
                        }}
                        title={
                          canShipOrComplete
                            ? "Simpan stok & selesaikan pesanan (stok otomatis terpotong)"
                            : "Pilih semua part komponen & packaging dari stok terlebih dahulu"
                        }
                        className="px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white disabled:opacity-40 disabled:cursor-not-allowed transition-all"
                      >
                        Selesaikan (Potong Stok)
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ==================================================================== */}
      {/* ORDER QUEUE PRINT MODAL (STATUS SELAIN COMPLETE)                    */}
      {/* ==================================================================== */}
      {isPrintQueueOpen && (
        <div className="fixed inset-0 z-[500] flex items-center justify-center p-2 sm:p-4 bg-black/85 backdrop-blur-sm animate-in fade-in duration-200 print-modal-container">
          <div className="bg-slate-900 border border-slate-800 w-full max-w-5xl rounded-3xl p-4 sm:p-6 shadow-2xl space-y-4 animate-in zoom-in-95 duration-200 text-slate-100 max-h-[92vh] flex flex-col print-sheet">
            {/* Header (Screen only) */}
            <div className="flex items-center justify-between border-b border-slate-800 pb-3 print:hidden">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-rose-500/20 text-rose-400 flex items-center justify-center">
                  <Printer className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-white">Cetak Antrean Produksi (Work Order Queue)</h3>
                  <p className="text-[11px] text-slate-400">
                    Menampilkan daftar pesanan dengan status selain Completed untuk lembar kerja cetak
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsPrintQueueOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-800 text-slate-400 hover:text-white flex items-center justify-center transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Toolbar / Filters (Screen only) */}
            <div className="flex flex-wrap items-center justify-between gap-3 p-3 bg-slate-950/70 rounded-2xl border border-slate-800/80 print:hidden text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="text-slate-400 font-semibold text-[11px]">Filter:</span>
                  <select
                    value={printQueueFilter}
                    onChange={(e) => setPrintQueueFilter(e.target.value)}
                    className="bg-slate-900 border border-slate-700 text-slate-200 rounded-xl px-2.5 py-1.5 font-semibold text-xs outline-none focus:border-rose-500 cursor-pointer"
                  >
                    <option value="all_active">
                      Semua Selain Complete ({orders.filter((o) => o.status !== "completed" && o.status !== "complete").length})
                    </option>
                    <option value="pending">
                      Pending ({orders.filter((o) => o.status === "pending").length})
                    </option>
                    <option value="queued">
                      Queued ({orders.filter((o) => o.status === "queued").length})
                    </option>
                    <option value="printing">
                      Printing ({orders.filter((o) => o.status === "printing").length})
                    </option>
                    <option value="printed">
                      Printed ({orders.filter((o) => o.status === "printed").length})
                    </option>
                    <option value="shipped">
                      Shipped ({orders.filter((o) => o.status === "shipped").length})
                    </option>
                    <option value="failed">
                      Failed ({orders.filter((o) => o.status === "failed").length})
                    </option>
                  </select>
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="text-slate-400 font-semibold text-[11px]">Urutan:</span>
                  <select
                    value={printQueueSort}
                    onChange={(e) => setPrintQueueSort(e.target.value as "oldest" | "newest")}
                    className="bg-slate-900 border border-slate-700 text-slate-200 rounded-xl px-2.5 py-1.5 font-semibold text-xs outline-none focus:border-rose-500 cursor-pointer"
                  >
                    <option value="oldest">FIFO - Terlama Duluan (Urutan Masuk Antrean)</option>
                    <option value="newest">LIFO - Terbaru Duluan</option>
                  </select>
                </div>
              </div>

              <div className="relative flex-1 min-w-[200px] max-w-xs">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
                <input
                  type="text"
                  placeholder="Cari order, model, klien..."
                  value={printQueueSearch}
                  onChange={(e) => setPrintQueueSearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-1.5 text-xs rounded-xl bg-slate-900 border border-slate-800 text-slate-100 placeholder-slate-500 outline-none focus:border-rose-500"
                />
              </div>
            </div>

            {/* Printable Paper Preview */}
            <div
              id="printable-queue-sheet"
              className="flex-1 overflow-y-auto bg-white text-slate-950 p-6 sm:p-8 rounded-2xl font-sans text-xs border border-slate-200 shadow-inner space-y-4 print:p-0 print:border-none print:shadow-none"
            >
              {/* Document Header */}
              <div className="flex justify-between items-start border-b-2 border-slate-900 pb-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-black text-xl tracking-wider text-slate-950 uppercase font-sans">
                      GOOCANAN 3D PRINT FARM
                    </span>
                    <span className="text-[10px] bg-rose-600 text-white font-mono px-2 py-0.5 rounded font-black tracking-wider uppercase">
                      JOB QUEUE SHEET
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 mt-0.5 font-medium">
                    Lembar Kontrol Antrean Produksi • GooFlow Manufacturing Engine
                  </p>
                </div>
                <div className="text-right font-mono text-[11px]">
                  <div className="font-black text-slate-950">
                    STATUS: {printQueueFilter === "all_active" ? "SEMUA SELAIN COMPLETE" : (ORDER_STATUS[printQueueFilter]?.label || printQueueFilter).toUpperCase()}
                  </div>
                  <div className="text-slate-600 mt-0.5 text-[10px]">
                    Tgl Cetak: {new Date().toLocaleDateString("id-ID", {
                      day: "2-digit",
                      month: "short",
                      year: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </div>
                </div>
              </div>

              {/* KPI Summary Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 p-3 bg-slate-50 rounded-xl text-[11px] border border-slate-300">
                <div className="border-r border-slate-200 pr-2 last:border-none">
                  <span className="text-slate-500 block text-[10px] font-semibold uppercase">Total Antrean</span>
                  <span className="font-black text-slate-900 text-sm font-mono">
                    {queuePrintOrders.length} Pesanan
                  </span>
                </div>
                <div className="border-r border-slate-200 pr-2 last:border-none">
                  <span className="text-slate-500 block text-[10px] font-semibold uppercase">Total Fisik Part / Pcs</span>
                  <span className="font-black text-slate-900 text-sm font-mono">
                    {queuePrintOrders.reduce((sum, o) => sum + (o.quantity || 1) * (o.qtyPart || 1), 0)} Pcs
                  </span>
                </div>
                <div className="border-r border-slate-200 pr-2 last:border-none">
                  <span className="text-slate-500 block text-[10px] font-semibold uppercase">Est. Total Waktu Mesin</span>
                  <span className="font-black text-slate-900 text-sm font-mono">
                    {queuePrintOrders.reduce((sum, o) => sum + (o.time || 0) * (o.quantity || 1), 0).toFixed(1)} Jam
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[10px] font-semibold uppercase">Est. Kebutuhan Filamen</span>
                  <span className="font-black text-slate-900 text-sm font-mono">
                    {Math.round(queuePrintOrders.reduce((sum, o) => sum + (o.weight || 0) * (o.quantity || 1), 0)).toLocaleString("id-ID")} g
                  </span>
                </div>
              </div>

              {/* Orders Queue Table */}
              <div className="border border-slate-300 rounded-xl overflow-hidden">
                <table className="w-full text-left text-[11px] divide-y divide-slate-300">
                  <thead className="bg-slate-100 font-bold text-slate-800 text-[10px] uppercase tracking-wider">
                    <tr>
                      <th className="py-2 px-2 text-center w-7">No</th>
                      <th className="py-2 px-2.5">No. Order / Tgl</th>
                      <th className="py-2 px-2.5">Klien &amp; Sumber</th>
                      <th className="py-2 px-2.5">Model / Produk &amp; SKU</th>
                      <th className="py-2 px-2 text-center">Qty</th>
                      <th className="py-2 px-2.5">Material &amp; Warna</th>
                      <th className="py-2 px-2">Layer / Infill</th>
                      <th className="py-2 px-2 text-right">Est. Waktu / Berat</th>
                      <th className="py-2 px-2 text-center">Status</th>
                      <th className="py-2 px-2 text-center w-28">Checklist QC / Paraf</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {queuePrintOrders.length === 0 ? (
                      <tr>
                        <td colSpan={10} className="py-8 text-center text-slate-400 italic">
                          Tidak ada pesanan aktif yang cocok dengan filter.
                        </td>
                      </tr>
                    ) : (
                      queuePrintOrders.map((order, idx) => {
                        const q = order.quantity || 1;
                        const qPart = order.qtyPart || 1;
                        const w = (order.weight || 0) * q;
                        const t = (order.time || 0) * q;
                        const matchedSpool = spools.find((s) => s.id === order.items?.[0]?.inventoryId);
                        const filamentSku = order.sku || matchedSpool?.sku;

                        return (
                          <tr key={order.id} className="hover:bg-slate-50 transition-colors">
                            <td className="py-2 px-2 text-center font-mono font-bold text-slate-700">
                              {idx + 1}
                            </td>
                            <td className="py-2 px-2.5">
                              <div className="font-bold text-slate-900 font-mono">
                                #{order.orderNumber}
                              </div>
                              {order.batchId && (
                                <span className="text-[9px] bg-slate-200 text-slate-700 px-1 py-0.2 rounded font-mono font-semibold">
                                  Batch #{order.batchId}
                                </span>
                              )}
                              <div className="text-[9px] text-slate-500 font-mono mt-0.5">
                                {formatOrderIncomingDate(order)}
                              </div>
                            </td>
                            <td className="py-2 px-2.5">
                              <div className="font-bold text-slate-800">{order.clientName}</div>
                              <div className="text-[9px] uppercase font-bold text-slate-500 mt-0.5">
                                {order.source || "Direct"}
                              </div>
                            </td>
                            <td className="py-2 px-2.5">
                              <div className="font-bold text-slate-900">{order.modelName}</div>
                              {order.sku && (
                                <div className="text-[9px] font-mono text-slate-500">
                                  SKU: {order.sku}
                                </div>
                              )}
                            </td>
                            <td className="py-2 px-2 text-center font-mono font-bold text-slate-900">
                              <div>{q} SET</div>
                              {qPart > 1 && (
                                <div className="text-[9px] text-slate-500 font-normal">
                                  ({q * qPart} pcs)
                                </div>
                              )}
                            </td>
                            <td className="py-2 px-2.5">
                              <div className="font-semibold text-slate-900">
                                {normalizeQuotationMaterialName(order.materialType)}
                              </div>
                              <div className="text-[10px] text-slate-600">
                                {order.materialColor || "Default"}
                                {filamentSku ? ` • ${filamentSku}` : ""}
                              </div>
                            </td>
                            <td className="py-2 px-2 font-mono text-[10px] text-slate-700">
                              <div>{order.layerHeight || "0.20"}mm</div>
                              <div className="text-slate-500">{order.infill || "15%"}</div>
                            </td>
                            <td className="py-2 px-2 text-right font-mono text-[10px]">
                              <div className="font-bold text-slate-900">{t.toFixed(1)} jam</div>
                              <div className="text-slate-600">{Math.round(w)}g</div>
                            </td>
                            <td className="py-2 px-2 text-center">
                              <span className="inline-block px-1.5 py-0.5 rounded text-[9px] font-mono font-bold uppercase border border-slate-400 text-slate-800 bg-slate-50">
                                {ORDER_STATUS[order.status]?.label || order.status}
                              </span>
                            </td>
                            <td className="py-2 px-2 text-center text-[9px] font-mono">
                              <div className="flex items-center justify-center gap-1.5 text-slate-600">
                                <span className="border border-slate-400 w-3.5 h-3.5 rounded inline-block" title="Slicing Done" />
                                <span className="border border-slate-400 w-3.5 h-3.5 rounded inline-block" title="Print Done" />
                                <span className="border border-slate-400 w-3.5 h-3.5 rounded inline-block" title="QC Pass" />
                              </div>
                              <div className="text-[8px] text-slate-400 mt-1">Slice • Print • QC</div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {/* SOP Checklist & Operator Signatures */}
              <div className="grid grid-cols-2 gap-4 pt-3 border-t-2 border-slate-900 text-[10px]">
                <div>
                  <span className="font-bold uppercase tracking-wider text-slate-900 block mb-1">
                    Petunjuk Standar Operasional (SOP) Cetak:
                  </span>
                  <ul className="list-disc pl-3.5 space-y-0.5 text-slate-600 text-[9px]">
                    <li>Pastikan sisa filamen spool mencukupi sebelum memulai proses pencetakan.</li>
                    <li>Pantau kelekatan lapisan pertama (first layer) pada 10 menit pertama.</li>
                    <li>Bersihkan support dengan rapi dan periksa dimensi fisik sebelum packing.</li>
                  </ul>
                </div>
                <div className="grid grid-cols-2 gap-2 text-center">
                  <div className="flex flex-col justify-between">
                    <span className="text-slate-500 font-semibold text-[9px] uppercase">Penjadwalan (Admin):</span>
                    <div className="pt-6">
                      <span className="font-bold border-t border-slate-400 px-4 inline-block text-slate-800 text-[10px]">
                        Admin Farm
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-col justify-between">
                    <span className="text-slate-500 font-semibold text-[9px] uppercase">Operator Produksi:</span>
                    <div className="pt-6">
                      <span className="font-bold border-t border-slate-400 px-4 inline-block text-slate-800 text-[10px]">
                        Teknisi / QC
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Modal Actions (Screen only) */}
            <div className="flex items-center justify-between gap-3 pt-2 print:hidden">
              <span className="text-xs text-slate-400">
                Menampilkan <strong className="text-white">{queuePrintOrders.length}</strong> pesanan siap cetak
              </span>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsPrintQueueOpen(false)}
                  className="px-4 py-2.5 rounded-xl font-bold text-xs text-slate-400 bg-slate-800/60 hover:bg-slate-800 transition-all border border-slate-700"
                >
                  Tutup
                </button>
                <button
                  type="button"
                  onClick={() => {
                    window.print();
                  }}
                  className="px-5 py-2.5 rounded-xl font-bold text-xs text-white bg-rose-600 hover:bg-rose-500 shadow-lg shadow-rose-600/30 transition-all active:scale-95 flex items-center justify-center gap-2"
                >
                  <Printer className="w-4 h-4" />
                  <span>Cetak Lembar Antrean (Print / PDF)</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* GOOFLOW SLICING & COMMERCIAL ORDER CREATOR DRAWER / MODAL             */}
      {/* ==================================================================== */}
      {isCalculatorOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
          <div
            className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-4xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <header className="px-6 py-4 bg-slate-950 border-b border-slate-800 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-rose-500/20 text-rose-400 flex items-center justify-center border border-rose-500/30">
                  <Printer className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-white flex items-center gap-2">
                    {editingOrder ? "Edit Pesanan Cetak 3D" : "Kalkulator Pesanan Cetak 3D"}
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 border border-rose-500/30">
                      GooFlow Engine
                    </span>
                  </h2>
                  <p className="text-xs text-slate-400">
                    Kalkulator Slicing, Formula Retail Market, &amp; Generator Antrean Produksi
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={copyQuoteToClipboard}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                    copiedQuote
                      ? "bg-emerald-500 text-slate-950 shadow-lg shadow-emerald-500/30"
                      : "bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white"
                  }`}
                  title="Salin Rincian Quotation untuk WhatsApp / Marketplace"
                >
                  {copiedQuote ? (
                    <Check className="w-4 h-4 stroke-[3]" />
                  ) : (
                    <Share2 className="w-4 h-4" />
                  )}
                  <span>{copiedQuote ? "Tersalin!" : "Bagikan Rincian"}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setWeight(125);
                    setTime(4.5);
                    setQtyOrder(1);
                    setQtyPart(1);
                    setInfill("15");
                    setLayerHeight("0.20");
                    setModelName("");
                    setClientName("");
                    setModelImageUrl(null);
                    setIsLocked(true);
                    setManualPrice(0);
                  }}
                  className="flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-800/80 hover:bg-slate-700 text-rose-400 transition-all"
                  title="Reset form kalkulator"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsCalculatorOpen(false)}
                  className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-all ml-1"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </header>

            {/* Scrollable Form Body */}
            <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
              {/* Batch counter indicator */}
              {basket.length > 0 && (
                <div className="flex justify-between items-center bg-rose-500/10 border border-rose-500/20 p-3 rounded-2xl text-xs">
                  <span className="text-rose-300 font-semibold flex items-center gap-2">
                    <Package className="w-4 h-4 text-rose-400" />
                    Batch Multi-Model Aktif: <strong>{basket.length} Model</strong>
                  </span>
                  <span className="font-mono font-bold text-rose-400">
                    Total Batch: {formatIDR(basket.reduce((s, it) => s + it.price, 0))}
                  </span>
                </div>
              )}

              {/* Client & Model Name with Catalog Browser & SKU */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-1.5 flex items-center justify-between">
                    <span>Nama Model / File 3D *</span>
                    <button
                      type="button"
                      onClick={() => setIsCatalogOpen(true)}
                      className="text-[11px] text-rose-400 hover:text-rose-300 font-bold flex items-center gap-1 transition"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      <span>Pilih dari Katalog</span>
                    </button>
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      required
                      placeholder="Contoh: Holder HP V2 / Mini Planter"
                      value={modelName}
                      onChange={(e) => setModelName(e.target.value)}
                      className="w-full px-3.5 py-3 text-xs rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:ring-2 focus:ring-rose-500 pr-10"
                    />
                    <button
                      type="button"
                      onClick={() => setIsCatalogOpen(true)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-rose-400 hover:bg-rose-500/10 hover:scale-110 transition"
                      title="Buka Katalog Produk 3D"
                    >
                      <BookOpen className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-1.5 flex items-center justify-between">
                    <span>SKU Produk / Varian</span>
                    {modelSku ? (
                      <span className="text-[10px] text-emerald-400 font-mono font-bold bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
                        SKU Terisi
                      </span>
                    ) : (
                      <span className="text-[10px] text-slate-500 font-mono">
                        Opsional
                      </span>
                    )}
                  </label>
                  <input
                    type="text"
                    placeholder="Contoh: ABC-123 (Terisi otomatis dari katalog)"
                    value={modelSku}
                    onChange={(e) => setModelSku(e.target.value.toUpperCase())}
                    className="w-full px-3.5 py-3 text-xs rounded-xl bg-slate-950 border border-slate-800 text-white font-mono uppercase focus:outline-none focus:ring-2 focus:ring-rose-500"
                  />
                </div>
              </div>

              {/* Client & Order Source Selector */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider">
                      Nama Klien / Pembeli *
                    </label>
                    {savedClients.length > 0 && (
                      <span className="text-[10px] text-slate-500 font-mono">
                        {savedClients.length} tersimpan
                      </span>
                    )}
                  </div>
                  <input
                    type="text"
                    required
                    list="client-suggestions-list"
                    placeholder="Contoh: Budi Santoso / Direct Customer"
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    className="w-full px-3.5 py-3 text-xs rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:ring-2 focus:ring-rose-500"
                  />
                  <datalist id="client-suggestions-list">
                    {savedClients.map((client) => (
                      <option key={client} value={client} />
                    ))}
                  </datalist>

                  {/* Quick selection pills for recent clients */}
                  {!clientName && savedClients.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 mt-2">
                      <span className="text-[10px] text-slate-500">Pilih cepat:</span>
                      {savedClients.slice(0, 4).map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => setClientName(c)}
                          className="px-2 py-0.5 rounded-lg bg-slate-900 border border-slate-800 text-[10px] text-slate-300 hover:text-white hover:border-slate-700 transition-colors"
                        >
                          {c}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider">
                    Sumber Pesanan (Channel)
                  </label>
                  <div className="grid grid-cols-3 gap-2 bg-slate-950 p-1.5 rounded-2xl border border-slate-800">
                    {[
                      { id: "direct", label: "Direct Sale", icon: User },
                      { id: "tokopedia", label: "Tokopedia", icon: Store },
                      { id: "shopee", label: "Shopee", icon: ShoppingBag },
                    ].map((src) => {
                      const Icon = src.icon;
                      const isSelected = source === src.id;
                      return (
                        <button
                          key={src.id}
                          type="button"
                          onClick={() => setSource(src.id)}
                          className={`flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-bold transition-all ${
                            isSelected
                              ? src.id === "tokopedia"
                                ? "bg-emerald-600 text-white shadow-lg shadow-emerald-600/30"
                                : src.id === "shopee"
                                ? "bg-orange-600 text-white shadow-lg shadow-orange-600/30"
                                : "bg-rose-600 text-white shadow-lg shadow-rose-600/30"
                              : "text-slate-400 hover:text-white hover:bg-slate-900"
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                          <span>{src.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Material Details (Cards + Spool Selection) */}
              <div className="bg-slate-950/80 p-4 rounded-2xl border border-slate-800 space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-rose-400 flex items-center gap-1.5 uppercase tracking-wider">
                    <Layers className="w-4 h-4" /> Rincian Material &amp; Spul Filamen
                  </span>
                </div>

                {/* Material Type Cards */}
                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold text-slate-400 uppercase">
                    Tipe Material Cetak
                  </label>
                  <div className="grid grid-cols-3 gap-2.5">
                    {[
                      { id: "PLA", label: "PLA / PLA+", desc: "Rp 800 - 1.800/u" },
                      { id: "PETG", label: "PETG", desc: "Rp 1.000 - 1.900/u" },
                      { id: "TPU95", label: "TPU95", desc: "Rp 2.000 - 2.500/u" },
                    ].map((mat) => {
                      const isSelected =
                        selectedMaterialType === mat.id ||
                        (mat.id === "PLA" && selectedMaterialType === "PLA+");
                      return (
                        <button
                          key={mat.id}
                          type="button"
                          onClick={() => handleSelectMaterialType(mat.id)}
                          className={`p-3 rounded-xl border text-left transition-all relative flex flex-col justify-between ${
                            isSelected
                              ? "bg-rose-500/15 border-rose-500 text-rose-300 ring-2 ring-rose-500/20 shadow-md"
                              : "bg-slate-900 border-slate-800 text-slate-400 hover:border-slate-700 hover:text-slate-200"
                          }`}
                        >
                          <div className="flex items-center justify-between w-full mb-1">
                            <span className={`text-xs font-bold ${isSelected ? "text-rose-400" : "text-slate-200"}`}>
                              {mat.label}
                            </span>
                            {isSelected && (
                              <CheckCircle2 className="w-3.5 h-3.5 text-rose-400" />
                            )}
                          </div>
                          <span className="text-[10px] font-mono text-slate-400 font-semibold">
                            {mat.desc}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Spool Dropdown & Color Input */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] text-slate-400 font-bold mb-1 uppercase">
                      Pilih Spul dari Stok Inventaris
                    </label>
                    <select
                      value={selectedSpoolId || ""}
                      onChange={(e) => {
                        const sId = e.target.value || null;
                        setSelectedSpoolId(sId);
                        const match = spools.find((sp) => sp.id === sId);
                        if (match?.color) setMaterialColor(match.color);
                      }}
                      className="w-full px-3 py-2.5 text-xs rounded-xl bg-slate-900 border border-slate-800 text-white focus:outline-none focus:border-rose-500"
                    >
                      <option value="">(Tanpa kaitkan ke inventaris spul)</option>
                      {spools
                        .filter((s) => (s.currentWeight || 0) > 0)
                        .map((spool) => (
                          <option key={spool.id} value={spool.id}>
                            {`${spool.brand} ${spool.materialType} ${spool.color} — Sisa: ${Math.round(spool.currentWeight)}g (@ Rp ${Math.round(spool.pricePerGram || 150)}/g)`}
                          </option>
                        ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[10px] text-slate-400 font-bold mb-1 uppercase">
                      Warna / Varian Filament
                    </label>
                    <input
                      type="text"
                      placeholder="Contoh: Black / White / Glow"
                      value={materialColor}
                      onChange={(e) => setMaterialColor(e.target.value)}
                      className="w-full px-3 py-2.5 text-xs rounded-xl bg-slate-900 border border-slate-800 text-white focus:outline-none focus:border-rose-500"
                    />
                  </div>
                </div>
              </div>

              {/* Order Context (Tanggal Order Masuk, Qty Parts & Due Date) */}
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider">
                  Konteks Pesanan
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-[10px] font-bold text-slate-400 uppercase">
                        Tanggal Order Masuk
                      </label>
                      <button
                        type="button"
                        onClick={() => setOrderDate(todayLocalDate())}
                        className="text-[9px] font-bold text-rose-400 hover:text-rose-300 bg-rose-500/10 hover:bg-rose-500/20 px-1.5 py-0.5 rounded transition"
                        title="Set ke tanggal hari ini"
                      >
                        Hari ini
                      </button>
                    </div>
                    <input
                      type="date"
                      value={orderDate}
                      onChange={(e) => setOrderDate(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl py-2.5 px-4 text-xs font-mono text-white focus:outline-none focus:border-rose-500"
                    />
                    <span className="text-[9px] text-slate-500 block">
                      {orderDate
                        ? "Tanggal pesanan diterima dari klien (bisa diisi mundur)"
                        : "Kosong = otomatis dihitung hari ini saat disimpan"}
                    </span>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-slate-400 uppercase">
                      Qty Parts per Model (Komponen)
                    </label>
                    <div className="grid grid-cols-3 bg-slate-950 border border-slate-800 rounded-xl p-1">
                      <button
                        type="button"
                        onClick={() => setQtyPart((q) => Math.max(1, q - 1))}
                        className="h-9 flex items-center justify-center rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white transition"
                      >
                        <Minus className="w-4 h-4" />
                      </button>
                      <input
                        type="number"
                        min="1"
                        value={qtyPart}
                        onChange={(e) => setQtyPart(Math.max(1, Number(e.target.value)))}
                        className="w-full bg-transparent text-center font-bold text-base outline-none text-white font-mono"
                      />
                      <button
                        type="button"
                        onClick={() => setQtyPart((q) => q + 1)}
                        className="h-9 flex items-center justify-center rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white transition"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-slate-400 uppercase">
                      Target Selesai (Due Date)
                    </label>
                    <input
                      type="date"
                      value={dueDate}
                      onChange={(e) => setDueDate(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl py-2.5 px-4 text-xs font-mono text-white focus:outline-none focus:border-rose-500"
                    />
                  </div>
                </div>
              </div>

              {/* Slicing Weight & Time Steppers */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider">
                    Berat Slicing per Model (gram)
                  </label>
                  <div className="relative flex items-center">
                    <button
                      type="button"
                      onClick={() => setWeight((w) => Math.max(1, w - 5))}
                      className="absolute left-1.5 w-8 h-8 flex items-center justify-center rounded-lg bg-slate-900 text-slate-400 hover:text-white border border-slate-800 shadow-sm z-10 transition"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <input
                      type="number"
                      min="1"
                      value={weight}
                      onChange={(e) => setWeight(Math.max(1, Number(e.target.value)))}
                      className="w-full bg-slate-950 border border-slate-800 text-center font-bold text-lg py-3 rounded-xl outline-none text-white font-mono focus:border-rose-500"
                    />
                    <button
                      type="button"
                      onClick={() => setWeight((w) => w + 5)}
                      className="absolute right-1.5 w-8 h-8 flex items-center justify-center rounded-lg bg-slate-900 text-slate-400 hover:text-white border border-slate-800 shadow-sm z-10 transition"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider">
                    Durasi Cetak per Model (jam)
                  </label>
                  <div className="relative flex items-center">
                    <Clock className="w-4 h-4 absolute left-3.5 text-slate-500" />
                    <input
                      type="number"
                      step="0.5"
                      min="0.1"
                      value={time}
                      onChange={(e) => setTime(Math.max(0.1, Number(e.target.value)))}
                      className="w-full bg-slate-950 border border-slate-800 text-right font-bold text-lg py-3 px-4 rounded-xl outline-none text-white font-mono focus:border-rose-500"
                    />
                  </div>
                </div>
              </div>

              {/* Quantity Order (SET) & Infill */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider">
                    Jumlah Pesanan (Qty SET)
                  </label>
                  <div className="grid grid-cols-3 bg-slate-950 border border-slate-800 rounded-xl p-1">
                    <button
                      type="button"
                      onClick={() => handleAddQtyOrder(qtyOrder - 1)}
                      className="h-9 flex items-center justify-center rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white transition"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <input
                      type="number"
                      min="1"
                      value={qtyOrder}
                      onChange={(e) => handleAddQtyOrder(Number(e.target.value))}
                      className="w-full bg-transparent text-center font-bold text-base outline-none text-white font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => handleAddQtyOrder(qtyOrder + 1)}
                      className="h-9 flex items-center justify-center rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white transition"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider">
                    Kepadatan Infill (%)
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      placeholder="15"
                      value={infill}
                      onChange={(e) => setInfill(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl py-3 px-4 text-center font-bold text-base text-white font-mono focus:outline-none focus:border-rose-500"
                    />
                    {!infill.includes("%") && (
                      <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-500">
                        %
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Layer Height Selection Cards */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider">
                    Pilih Ketebalan Layer (Layer Height)
                  </label>
                  <span className="text-[11px] font-mono text-rose-400 font-bold">
                    {currentTotalUnits} Unit Total ({currentUnitsPerSet} unit/set)
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2.5">
                  {["0.10", "0.20", "0.40"].map((val) => {
                    const isSelected = Number(layerHeight) === Number(val);
                    const unitPrice = getLayerUnitPrice(val, selectedMaterialType);
                    const valTotalPrice = getLayerAdjustedPrice(
                      weight,
                      time,
                      qtyOrder,
                      val,
                      retailRateGr,
                      retailRateHr,
                      selectedMaterialType
                    );

                    return (
                      <button
                        key={val}
                        type="button"
                        onClick={() => {
                          setLayerHeight(val);
                          setIsLocked(true);
                        }}
                        className={`p-3 rounded-2xl border text-left transition-all relative flex flex-col justify-between ${
                          isSelected
                            ? "bg-rose-500/15 border-rose-500 text-rose-300 ring-2 ring-rose-500/20 shadow-md"
                            : "bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700 hover:text-slate-200"
                        }`}
                      >
                        <div className="flex items-center justify-between w-full mb-1">
                          <span className={`text-xs font-bold ${isSelected ? "text-rose-400" : "text-white"}`}>
                            {val}mm
                          </span>
                          <span
                            className={`text-[9px] font-mono font-bold px-1.5 py-0.5 rounded ${
                              isSelected ? "bg-rose-500 text-white" : "bg-slate-800 text-slate-400"
                            }`}
                          >
                            @ Rp {unitPrice.toLocaleString("id-ID")}
                          </span>
                        </div>
                        <div className="mt-1 flex flex-col">
                          <span className="text-[9px] uppercase tracking-wider text-slate-500 font-bold">
                            Total
                          </span>
                          <span
                            className={`text-xs sm:text-sm font-black font-mono tracking-tight ${
                              isSelected ? "text-rose-400" : "text-slate-200"
                            }`}
                          >
                            {formatIDR(valTotalPrice)}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Live Cost Analysis Breakdown */}
              <div className="space-y-2">
                <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                  Analisis Biaya Produksi Internal (COGS)
                </h3>
                <div className="grid grid-cols-3 gap-3">
                  <div className="bg-slate-950 rounded-2xl p-3.5 border border-slate-800 flex flex-col items-center">
                    <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider mb-1">
                      Material
                    </span>
                    <span className="text-sm font-bold font-mono text-slate-200">
                      {formatIDR(materialCost)}
                    </span>
                  </div>
                  <div className="bg-slate-950 rounded-2xl p-3.5 border border-slate-800 flex flex-col items-center">
                    <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider mb-1">
                      Energi Listrik
                    </span>
                    <span className="text-sm font-bold font-mono text-slate-200">
                      {formatIDR(energyCost)}
                    </span>
                  </div>
                  <div className="bg-slate-950 rounded-2xl p-3.5 border border-slate-800 flex flex-col items-center">
                    <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider mb-1">
                      Wear Mesin
                    </span>
                    <span className="text-sm font-bold font-mono text-slate-200">
                      {formatIDR(wearCost)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Komponen Part Pesanan & Packaging dari Stok (auto-terisi dari katalog, default kosong) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                    Komponen Part Pesanan (Stok Part Tambahan)
                  </h3>
                  <span className="text-[10px] text-slate-500">
                    Qty dikalikan {qtyOrder || 1} set pesanan
                  </span>
                </div>
                {orderComponents.length === 0 && (
                  <p className="text-[10px] text-slate-500">
                    Belum ada komponen. Pilih produk dari katalog untuk mengisi otomatis, atau
                    tambahkan part manual di bawah.
                  </p>
                )}
                {renderNon3DComponentsEditor(
                  orderComponents,
                  setOrderComponents,
                  qtyOrder,
                  (hard) => setHardwareCost(hard)
                )}
              </div>

              <div className="space-y-2">
                <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                  Packaging / Kemasan (Cardboard, Bubblewrap, Mail Wrap)
                </h3>
                {renderPackagingEditor(orderPackaging, setOrderPackaging, (pack) =>
                  setPackagingCost(pack)
                )}
              </div>

              {/* Hero Selling Price Section */}
              <div className="bg-gradient-to-r from-rose-600 to-rose-700 rounded-3xl p-6 shadow-xl shadow-rose-600/20 relative overflow-hidden text-white border border-rose-400/20">
                <div className="absolute top-2 right-2 p-2 opacity-15 pointer-events-none">
                  <DollarSign className="w-24 h-24" />
                </div>
                <div className="relative z-10 space-y-2">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-white/80">
                    Total Harga Jual ({qtyOrder}x SET)
                  </p>
                  <div className="flex items-baseline gap-2">
                    <span className="text-3xl sm:text-4xl font-black font-mono tracking-tight">
                      {formatIDR(activeSellingPrice)}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/20 mt-2">
                    <span className="text-[10px] font-bold text-white/90 bg-white/15 px-2.5 py-0.5 rounded-full uppercase tracking-wider">
                      Tarif Retail: Rp {retailRateGr}/g + Rp {retailRateHr}/h
                    </span>
                    <span className="text-[10px] font-bold text-white/90 bg-white/15 px-2.5 py-0.5 rounded-full uppercase tracking-wider">
                      Order Unit: {currentTotalUnits}
                    </span>
                    <span className="text-[10px] font-bold text-white/90 bg-white/15 px-2.5 py-0.5 rounded-full uppercase tracking-wider">
                      {layerHeight}mm @ Rp {currentLayerUnitPrice.toLocaleString("id-ID")}/unit
                    </span>
                  </div>
                </div>
              </div>

              {/* Selling Price Override */}
              <div className="bg-slate-950 rounded-2xl p-4 border border-slate-800 space-y-3">
                <div className="flex justify-between items-center">
                  <div className="flex items-center gap-2">
                    <div
                      className={`flex items-center justify-center h-6 w-6 rounded-full ${
                        isLocked
                          ? "bg-emerald-500/20 text-emerald-400"
                          : "bg-amber-500/20 text-amber-400"
                      }`}
                    >
                      {isLocked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                    </div>
                    <label className="text-xs font-bold text-slate-300 uppercase tracking-wider">
                      Override Harga Jual Manual
                    </label>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setIsLocked(true);
                      setManualPrice(autoRetailPrice);
                    }}
                    className="flex items-center gap-1.5 text-[10px] font-bold text-rose-400 uppercase bg-rose-500/10 px-3 py-1.5 rounded-lg hover:bg-rose-500/20 transition-all active:scale-95"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset Formula Retail</span>
                  </button>
                </div>

                <div className="relative">
                  <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 font-bold text-base font-mono">
                    Rp
                  </span>
                  <input
                    type="number"
                    step="1000"
                    value={activeSellingPrice}
                    onChange={(e) => {
                      setManualPrice(Number(e.target.value));
                      if (isLocked) setIsLocked(false);
                    }}
                    className={`w-full bg-slate-900 border rounded-xl py-3.5 pl-12 pr-4 font-mono font-bold text-xl outline-none transition-all ${
                      isLocked
                        ? "border-slate-800 text-slate-400"
                        : "border-rose-500 ring-2 ring-rose-500/20 text-rose-400"
                    }`}
                  />
                  {!isLocked && (
                    <div className="absolute right-4 top-1/2 -translate-y-1/2">
                      <span className="text-[10px] font-bold text-amber-400 bg-amber-500/15 border border-amber-500/30 px-2.5 py-0.5 rounded-full uppercase tracking-tight">
                        Manual Mode
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* Add Model to Batch Button */}
              <button
                type="button"
                onClick={handleAddModelToBatch}
                className="w-full py-3.5 border-2 border-rose-500/50 border-dashed rounded-2xl text-rose-400 font-bold text-xs hover:bg-rose-500/10 hover:border-rose-400 transition-all flex items-center justify-center gap-2"
              >
                <FolderPlus className="w-4 h-4" />
                <span>+ Tambah Model ke Batch (Multi-Model Order)</span>
              </button>

              {/* Batch Items List */}
              {basket.length > 0 && (
                <section className="space-y-3 pt-2 border-t border-slate-800">
                  <div className="flex items-center justify-between px-1">
                    <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wider">
                      Daftar Model dalam Batch ({basket.length} Item)
                    </h3>
                    <span className="text-xs font-bold text-rose-400 font-mono">
                      Total: {formatIDR(basket.reduce((sum, item) => sum + item.price, 0))}
                    </span>
                  </div>

                  <div className="space-y-2">
                    {basket.map((item) => (
                      <div
                        key={item.id}
                        className="bg-slate-950 border border-slate-800 rounded-2xl p-3 flex items-center justify-between shadow-sm hover:border-slate-700 transition"
                      >
                        <div className="flex items-center gap-3">
                          <div className="h-10 w-10 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center overflow-hidden shrink-0">
                            {item.modelImageUrl ? (
                              <img src={item.modelImageUrl} className="w-full h-full object-cover" />
                            ) : (
                              <Package className="w-5 h-5 text-rose-400" />
                            )}
                          </div>
                          <div>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <p className="text-xs font-bold text-white truncate max-w-[150px] sm:max-w-xs">
                                {item.modelName}
                              </p>
                              {item.sku && (
                                <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-rose-500/10 text-rose-300 border border-rose-500/20">
                                  {item.sku}
                                </span>
                              )}
                            </div>
                            <p className="text-[10px] text-slate-400 font-mono">
                              {item.qtyOrder} SET &bull; {item.qtyPart * item.qtyOrder} pcs &bull; {item.weight * item.qtyOrder}g &bull; {item.time * item.qtyOrder}h
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2.5">
                          <span className="text-xs font-bold font-mono text-rose-400">
                            {formatIDR(item.price)}
                          </span>

                          <button
                            type="button"
                            onClick={() => handleCopyBasketItemToForm(item)}
                            title="Salin parameter kembali ke form"
                            className={`p-1.5 rounded-lg transition ${
                              copiedBasketItemId === item.id
                                ? "bg-emerald-500/20 text-emerald-400"
                                : "bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-white"
                            }`}
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => handleRemoveFromBasket(item.id)}
                            title="Hapus dari batch"
                            className="p-1.5 rounded-lg bg-slate-900 hover:bg-rose-500/20 text-slate-400 hover:text-rose-400 transition"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Production Cost & Profit Analysis Section (Matching Product Catalog) */}
              <section className="border-t border-slate-800 pt-3">
                <button
                  type="button"
                  onClick={() => setShowAnalysis(!showAnalysis)}
                  className={`w-full flex items-center justify-between p-4 bg-slate-950 rounded-2xl border transition-all ${
                    showAnalysis ? "border-rose-500/60 shadow-lg shadow-rose-500/5" : "border-slate-800"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`h-8 w-8 rounded-xl flex items-center justify-center ${
                        showAnalysis ? "bg-rose-600 text-white" : "bg-slate-900 text-slate-400"
                      }`}
                    >
                      <Coins className="w-4 h-4" />
                    </div>
                    <div className="text-left">
                      <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest leading-none mb-1">
                        Rincian Biaya Produksi &amp; Analisis Finansial
                      </p>
                      <p className="text-xs font-bold text-emerald-400 font-mono">
                        Net Profit: +{formatIDR(realProfit)} ({realMargin.toFixed(1)}%) • HPP: {formatIDR(realProductionCost)}
                      </p>
                    </div>
                  </div>
                  <ChevronDown
                    className={`w-4 h-4 text-slate-400 transition-transform duration-300 ${
                      showAnalysis ? "rotate-180 text-rose-400" : ""
                    }`}
                  />
                </button>

                {showAnalysis && (
                  <div className="mt-2 space-y-4 p-4 bg-slate-950/90 rounded-2xl border border-slate-800 animate-in fade-in slide-in-from-top-2">
                    
                    {/* A. Komponen Jasa Cetak Retail (Marketplace & Direct) */}
                    <div className="bg-slate-900/90 p-3.5 rounded-2xl border border-slate-800 space-y-3">
                      <div className="flex items-center justify-between flex-wrap gap-2">
                        <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider flex items-center gap-1.5">
                          <Coins className="w-3.5 h-3.5 text-rose-400" />
                          <span>Kalkulasi Komponen Jasa Cetak Retail</span>
                        </span>
                        <span className="text-xs font-mono font-bold text-rose-400">
                          Subtotal Jasa Cetak: {formatIDR(retailSubtotal)}
                        </span>
                      </div>

                      {/* Multi-segment Retail Bar */}
                      <div className="h-2.5 w-full rounded-full bg-slate-950 overflow-hidden flex">
                        <div
                          style={{ width: `${retailBreakdown.matPct}%` }}
                          className="bg-rose-500 h-full transition-all"
                          title={`Bahan Baku Retail: ${retailBreakdown.matPct}%`}
                        />
                        <div
                          style={{ width: `${retailBreakdown.printPct}%` }}
                          className="bg-amber-500 h-full transition-all"
                          title={`Biaya Cetak Retail: ${retailBreakdown.printPct}%`}
                        />
                        <div
                          style={{ width: `${retailBreakdown.packPct}%` }}
                          className="bg-cyan-500 h-full transition-all"
                          title={`Kemasan & Aksesoris: ${retailBreakdown.packPct}%`}
                        />
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                        {/* 1. Bahan Baku Retail */}
                        <div className="bg-slate-950 p-2.5 rounded-xl border border-slate-800/80">
                          <div className="flex items-center justify-between text-[10px] text-slate-400 font-bold mb-1">
                            <span className="flex items-center gap-1">
                              <span className="w-2 h-2 rounded-full bg-rose-500 inline-block" /> 1. Bahan Baku
                            </span>
                            <span>{retailBreakdown.matPct}%</span>
                          </div>
                          <span className="font-mono font-bold text-slate-200 block text-xs sm:text-sm">
                            {formatIDR(materialRetailCost)}
                          </span>
                          <span className="text-[9px] text-slate-400 font-mono">
                            {totalWeight}g × Rp {retailRateGr}/gr
                          </span>
                        </div>

                        {/* 2. Biaya Cetak Retail */}
                        <div className="bg-slate-950 p-2.5 rounded-xl border border-slate-800/80">
                          <div className="flex items-center justify-between text-[10px] text-slate-400 font-bold mb-1">
                            <span className="flex items-center gap-1">
                              <span className="w-2 h-2 rounded-full bg-amber-500 inline-block" /> 2. Biaya Cetak
                            </span>
                            <span>{retailBreakdown.printPct}%</span>
                          </div>
                          <span className="font-mono font-bold text-slate-200 block text-xs sm:text-sm">
                            {formatIDR(printServiceCost)}
                          </span>
                          <span className="text-[9px] text-slate-400 font-mono">
                            {totalTime} jam × Rp {retailRateHr}/jam
                          </span>
                        </div>

                        {/* 3. Kemasan & Aksesoris */}
                        <div className="bg-slate-950 p-2.5 rounded-xl border border-slate-800/80">
                          <div className="flex items-center justify-between text-[10px] text-slate-400 font-bold mb-1">
                            <span className="flex items-center gap-1">
                              <span className="w-2 h-2 rounded-full bg-cyan-500 inline-block" /> 3. Kemasan &amp; Part
                            </span>
                            <span>{retailBreakdown.packPct}%</span>
                          </div>
                          <span className="font-mono font-bold text-slate-200 block text-xs sm:text-sm">
                            {formatIDR(packagingTotal)}
                          </span>
                          <span className="text-[9px] text-slate-400 font-mono">
                            Box &amp; hardware
                          </span>
                        </div>

                        {/* 4. Subtotal Jasa Cetak */}
                        <div className="bg-slate-950 p-2.5 rounded-xl border border-rose-500/30">
                          <div className="flex items-center justify-between text-[10px] text-rose-300 font-bold mb-1">
                            <span className="flex items-center gap-1">
                              <Coins className="w-3 h-3 text-rose-400" /> Subtotal Jasa
                            </span>
                            <span className="text-emerald-400">100%</span>
                          </div>
                          <span className="font-mono font-bold text-rose-400 block text-xs sm:text-sm">
                            {formatIDR(retailSubtotal)}
                          </span>
                          <span className="text-[9px] text-slate-400 font-mono">
                            Dasar tarif retail
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* B. Modal Pokok Produksi Riil Farm (HPP Riil Breakdown) */}
                    <div className="bg-slate-900/90 p-3.5 rounded-2xl border border-slate-800 space-y-3">
                      <div className="flex items-center justify-between flex-wrap gap-2">
                        <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider flex items-center gap-1.5">
                          <Layers className="w-3.5 h-3.5 text-amber-400" />
                          <span>Rincian Modal Produksi Pokok Farm (HPP Riil)</span>
                        </span>
                        <span className="text-xs font-mono font-bold text-amber-400">
                          Total HPP: {formatIDR(realProductionCost)}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                        {/* Spool Filamen Riil */}
                        <div className="bg-slate-950 p-2.5 rounded-xl border border-slate-800">
                          <span className="text-[10px] text-slate-400 uppercase font-bold block mb-1">
                            Filamen Riil (Spul)
                          </span>
                          <span className="font-mono font-bold text-slate-200 block text-xs sm:text-sm">
                            {formatIDR(realSpoolCost)}
                          </span>
                          <span className="text-[9px] text-slate-500 font-mono block truncate" title={selectedSpool ? `${selectedSpool.brand} ${selectedSpool.materialType} (@ Rp ${spoolCostPerGram}/g)` : `@ Rp ${spoolCostPerGram}/g`}>
                            {selectedSpool ? `${selectedSpool.brand} (@ Rp ${spoolCostPerGram}/g)` : `@ Rp ${spoolCostPerGram}/g`}
                          </span>
                        </div>

                        {/* Energi Listrik PLN */}
                        <div className="bg-slate-950 p-2.5 rounded-xl border border-slate-800">
                          <span className="text-[10px] text-slate-400 uppercase font-bold block mb-1">
                            Energi Listrik PLN
                          </span>
                          <span className="font-mono font-bold text-slate-200 block text-xs sm:text-sm">
                            {formatIDR(realEnergyCost)}
                          </span>
                          <span className="text-[9px] text-slate-500 font-mono block">
                            {printerWatt}W • {totalTime}h • Rp {electricityRate}/kWh
                          </span>
                        </div>

                        {/* Depresiasi / Wear Mesin */}
                        <div className="bg-slate-950 p-2.5 rounded-xl border border-slate-800">
                          <span className="text-[10px] text-slate-400 uppercase font-bold block mb-1">
                            Wear &amp; Aus Mesin
                          </span>
                          <span className="font-mono font-bold text-slate-200 block text-xs sm:text-sm">
                            {formatIDR(realWearCost)}
                          </span>
                          <span className="text-[9px] text-slate-500 font-mono block">
                            {totalTime} jam × Rp {wearRate}/jam
                          </span>
                        </div>

                        {/* Kemasan & Part */}
                        <div className="bg-slate-950 p-2.5 rounded-xl border border-slate-800">
                          <span className="text-[10px] text-slate-400 uppercase font-bold block mb-1">
                            Kemasan / Dus
                          </span>
                          <span className="font-mono font-bold text-slate-200 block text-xs sm:text-sm">
                            {formatIDR(packagingTotal)}
                          </span>
                          <span className="text-[9px] text-slate-500 font-mono block">
                            Dus &amp; part tambahan
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* C. Real Financial Outcome Cards (Persis seperti di Tambah Produk) */}
                    <div className="bg-slate-900 p-4 rounded-2xl border border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
                      <div>
                        <span className="text-[10px] text-slate-500 block uppercase font-bold">
                          Harga Jual Efektif
                        </span>
                        <span className="font-mono font-black text-rose-400 text-base">
                          {formatIDR(activeSellingPrice)}
                        </span>
                        {qtyOrder > 1 && (
                          <span className="text-[9px] text-slate-500 font-mono block">
                            (x{qtyOrder} SET)
                          </span>
                        )}
                      </div>

                      <div>
                        <span className="text-[10px] text-slate-500 block uppercase font-bold">
                          Fee Channel ({channelFeeRate}%)
                        </span>
                        <span className="font-mono font-bold text-slate-400 text-sm">
                          {formatIDR(channelFeeAmount)}
                        </span>
                        <span className="text-[9px] text-slate-500 font-mono block">
                          {source === "direct" ? "Direct Sale (0%)" : source === "tokopedia" ? "Tokopedia (7%)" : "Shopee (10%)"}
                        </span>
                      </div>

                      <div>
                        <span className="text-[10px] text-slate-500 block uppercase font-bold">
                          Modal Produksi (HPP Riil)
                        </span>
                        <span className="font-mono font-bold text-slate-300 text-sm">
                          {formatIDR(realProductionCost)}
                        </span>
                        <span className="text-[9px] text-slate-500 font-mono block">
                          Bahan + Listrik + Mesin + Dus
                        </span>
                      </div>

                      <div>
                        <span className="text-[10px] text-slate-500 block uppercase font-bold">
                          Estimasi Laba Bersih
                        </span>
                        <span className="font-mono font-black text-emerald-400 text-base">
                          {realProfit >= 0 ? `+${formatIDR(realProfit)}` : formatIDR(realProfit)}
                        </span>
                        <span className="text-[9px] text-emerald-500/80 font-mono block">
                          Net revenue - Total HPP
                        </span>
                      </div>

                      <div className="bg-slate-950 px-3.5 py-2 rounded-xl border border-slate-800 text-right">
                        <span className="text-[9px] text-slate-400 block uppercase font-bold">
                          Margin Bersih Riil
                        </span>
                        <span className="font-mono font-black text-emerald-400 text-base">
                          {realMargin.toFixed(1)}%
                        </span>
                        <span className="text-[9px] text-slate-500 font-mono block">
                          Markup: {realMarkup.toFixed(1)}%
                        </span>
                      </div>
                    </div>

                    {/* D. Collapsible Kemasan & Parameter Farm Riil */}
                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={() => setShowAdvancedFarmParams(!showAdvancedFarmParams)}
                        className="text-[10px] font-bold text-slate-500 hover:text-slate-300 flex items-center gap-1 transition-colors"
                      >
                        <Zap className="w-3 h-3 text-amber-500/70" />
                        <span>{showAdvancedFarmParams ? "Sembunyikan Pengaturan Dus & Parameter Farm Riil ▲" : "Atur Biaya Dus / Kemasan & Parameter Farm Riil ▼"}</span>
                      </button>

                      {showAdvancedFarmParams && (
                        <div className="mt-2.5 p-3.5 rounded-2xl bg-slate-900 border border-slate-800 space-y-3 animate-in fade-in duration-150">
                          <div className="grid grid-cols-2 gap-3">
                            <div>
                              <label className="block text-[9px] font-bold text-slate-400 uppercase mb-1">
                                Biaya Dus / Packing per Set (Rp)
                              </label>
                              <input
                                type="number"
                                placeholder="0"
                                value={packagingCost || ""}
                                onChange={(e) => setPackagingCost(Math.max(0, Number(e.target.value)))}
                                className="w-full px-3 py-1.5 text-xs font-mono rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:border-rose-500"
                              />
                            </div>
                            <div>
                              <label className="block text-[9px] font-bold text-slate-400 uppercase mb-1">
                                Aksesoris / Hardware per Set (Rp)
                              </label>
                              <input
                                type="number"
                                placeholder="0"
                                value={hardwareCost || ""}
                                onChange={(e) => setHardwareCost(Math.max(0, Number(e.target.value)))}
                                className="w-full px-3 py-1.5 text-xs font-mono rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:border-rose-500"
                              />
                            </div>
                          </div>

                          <div className="pt-2 border-t border-slate-800/80 grid grid-cols-3 gap-2.5 text-xs">
                            <div>
                              <label className="block text-[9px] font-bold text-slate-400 uppercase mb-1">
                                Tarif Listrik (Rp/kWh)
                              </label>
                              <input
                                type="number"
                                value={electricityRate}
                                onChange={(e) => setCustomElectricityRate(Number(e.target.value))}
                                className="w-full px-2.5 py-1 text-xs font-mono rounded-lg bg-slate-950 border border-slate-800 text-white"
                              />
                            </div>
                            <div>
                              <label className="block text-[9px] font-bold text-slate-400 uppercase mb-1">
                                Daya Printer (Watt)
                              </label>
                              <input
                                type="number"
                                value={printerWatt}
                                onChange={(e) => setCustomPrinterWatt(Number(e.target.value))}
                                className="w-full px-2.5 py-1 text-xs font-mono rounded-lg bg-slate-950 border border-slate-800 text-white"
                              />
                            </div>
                            <div>
                              <label className="block text-[9px] font-bold text-slate-400 uppercase mb-1">
                                Biaya Aus Mesin (Rp/jam)
                              </label>
                              <input
                                type="number"
                                value={wearRate}
                                onChange={(e) => setCustomWearRate(Number(e.target.value))}
                                className="w-full px-2.5 py-1 text-xs font-mono rounded-lg bg-slate-950 border border-slate-800 text-white"
                              />
                            </div>
                          </div>
                        </div>
                      )}
                    </div>

                  </div>
                )}
              </section>
            </div>

            {/* Footer Actions */}
            <footer className="px-6 py-4 bg-slate-950 border-t border-slate-800 flex items-center justify-between shrink-0">
              <button
                type="button"
                onClick={() => setIsCalculatorOpen(false)}
                className="px-4 py-2.5 rounded-xl border border-slate-800 text-slate-400 hover:text-white text-xs font-bold transition"
              >
                Batal
              </button>

              <button
                type="button"
                disabled={isSubmitting}
                onClick={handleFinalSubmitOrder}
                className="px-6 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold shadow-lg shadow-rose-600/30 transition-all active:scale-95 flex items-center gap-2 disabled:opacity-50"
              >
                {isSubmitting ? (
                  <span>Menyimpan...</span>
                ) : (
                  <>
                    <Check className="w-4 h-4 stroke-[3]" />
                    <span>
                      {editingOrder && basket.length === 0
                        ? "Simpan Perubahan Pesanan"
                        : basket.length > 0
                        ? `Tambahkan Antrean Batch (${basket.length} Model)`
                        : "Tambahkan ke Antrean Pesanan"}
                    </span>
                  </>
                )}
              </button>
            </footer>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* PRODUCT CATALOG SLIDE-OVER DRAWER (MATCHING GOOFLOW)                  */}
      {/* ==================================================================== */}
      {isCatalogOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-end bg-black/70 backdrop-blur-sm animate-in fade-in duration-200">
          <div
            className="bg-slate-900 border-l border-slate-800 w-full max-w-md h-full shadow-2xl flex flex-col animate-in slide-in-from-right duration-300"
            onClick={(e) => e.stopPropagation()}
          >
            <header className="p-5 border-b border-slate-800 flex items-center justify-between shrink-0 bg-slate-950">
              <div>
                <h2 className="text-base font-bold text-white flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-rose-400" />
                  <span>Katalog Produk Siap Cetak</span>
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Pilih model 3D untuk mengisi berat, durasi, part &amp; harga otomatis
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsCatalogOpen(false)}
                className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </header>

            {/* Category Filter Tabs */}
            <div className="p-3 border-b border-slate-800 flex overflow-x-auto gap-1.5 shrink-0 bg-slate-950/60 no-scrollbar">
              {catalogCategories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setActiveCatalogCategory(cat)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all ${
                    activeCatalogCategory === cat
                      ? "bg-rose-600 text-white shadow-md shadow-rose-600/30"
                      : "bg-slate-900 text-slate-400 hover:text-white hover:bg-slate-800"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            {/* Products List */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {products
                .filter(
                  (p) =>
                    activeCatalogCategory === "Semua" ||
                    (p.category || "General") === activeCatalogCategory
                )
                .map((product) => {
                  const variantLeaves = flattenProductVariantLeaves(product.options);
                  const hasOptions =
                    (Array.isArray(product.options) && product.options.length > 1) ||
                    variantLeaves.length > 1;
                  const isExpanded = expandedCatalogProductId === product.id;

                  return (
                    <div
                      key={product.id}
                      className="bg-slate-950 border border-slate-800 rounded-2xl overflow-hidden transition-all group"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          if (hasOptions) {
                            setExpandedCatalogProductId(isExpanded ? null : product.id);
                          } else {
                            handleSelectProduct(
                              product,
                              product.options?.[0],
                              product.options?.[0]?.subOptions?.[0]
                            );
                          }
                        }}
                        className="w-full hover:bg-slate-900/80 p-3.5 flex gap-3 text-left transition-all active:scale-[0.99]"
                      >
                        <div className="h-16 w-16 rounded-xl bg-slate-900 border border-slate-800 overflow-hidden shrink-0 flex items-center justify-center">
                          {product.imageUrl ? (
                            <img src={product.imageUrl} className="w-full h-full object-cover" />
                          ) : (
                            <Package className="w-6 h-6 text-slate-600 group-hover:text-rose-400 transition" />
                          )}
                        </div>
                        <div className="flex-1 min-w-0 flex flex-col justify-between">
                          <div>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <h4 className="font-bold text-xs text-white uppercase truncate group-hover:text-rose-300 transition">
                                {product.name}
                              </h4>
                              {hasOptions ? (
                                <span className="text-[9px] bg-rose-500/15 text-rose-300 border border-rose-500/30 px-1.5 py-0.5 rounded-full font-bold">
                                  {variantLeaves.length} Varian
                                </span>
                              ) : product.sku ? (
                                <span className="text-[9px] font-mono text-slate-400 bg-slate-900 px-1.5 py-0.5 rounded border border-slate-800">
                                  {product.sku}
                                </span>
                              ) : null}
                            </div>
                            <div className="flex items-center gap-2 mt-1 text-[10px] font-mono text-slate-400">
                              <span>{product.modelWeight}g</span>
                              <span>&bull;</span>
                              <span>{product.printingTime}h</span>
                              <span>&bull;</span>
                              <span className="text-amber-400 font-bold">
                                {product.qtyPart || 1} pcs
                              </span>
                            </div>
                          </div>
                          <p className="text-rose-400 font-bold text-xs font-mono mt-1">
                            {formatIDR(product.finalPrice || product.manualPrice || 0)}
                          </p>
                        </div>
                        <div className="self-center text-slate-500 group-hover:text-rose-400 transition">
                          {hasOptions ? (
                            isExpanded ? (
                              <ChevronUp className="w-5 h-5 text-rose-400" />
                            ) : (
                              <ChevronDown className="w-5 h-5" />
                            )
                          ) : (
                            <Plus className="w-5 h-5" />
                          )}
                        </div>
                      </button>

                      {/* Expandable Variants / 2-Level Options List */}
                      {hasOptions && isExpanded && (
                        <div className="bg-slate-900/90 border-t border-slate-800/80 p-2.5 space-y-1.5 animate-in fade-in duration-150">
                          <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider px-1">
                            Pilih Opsi / Kombinasi Varian Produk:
                          </p>
                          {variantLeaves.map((lv, lIdx) => {
                            const optName = lv.label || `Varian ${lIdx + 1}`;
                            const optSku =
                              lv.subOption?.sku || lv.parentOption.sku || product.sku || "-";
                            const optPrice = lv.subOption
                              ? lv.subOption.finalPrice ||
                                (Number(lv.subOption.manualPrice) > 0
                                  ? Number(lv.subOption.manualPrice)
                                  : 0) ||
                                lv.parentOption.finalPrice ||
                                0
                              : lv.parentOption.finalPrice ||
                                (Number(lv.parentOption.manualPrice) > 0
                                  ? Number(lv.parentOption.manualPrice)
                                  : 0) ||
                                product.finalPrice ||
                                0;
                            const optWeight =
                              lv.subOption?.modelWeight ||
                              lv.parentOption.modelWeight ||
                              product.modelWeight ||
                              125;
                            const optTime =
                              lv.subOption?.printingTime ||
                              lv.parentOption.printingTime ||
                              product.printingTime ||
                              4.5;
                            const optPart =
                              lv.subOption?.qtyPart ||
                              lv.parentOption.qtyPart ||
                              product.qtyPart ||
                              1;

                            return (
                              <button
                                key={`${lv.parentOption.id || lv.parentIndex}-${lv.subOption?.id || lIdx}`}
                                type="button"
                                onClick={() =>
                                  handleSelectProduct(product, lv.parentOption, lv.subOption)
                                }
                                className="w-full bg-slate-950 hover:bg-rose-500/10 border border-slate-800 hover:border-rose-500/40 rounded-xl p-2.5 flex items-center justify-between text-left transition group/opt"
                              >
                                <div className="min-w-0 pr-2">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className="text-xs font-bold text-white group-hover/opt:text-rose-300">
                                      {optName}
                                    </span>
                                    {optSku !== "-" && (
                                      <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-300 border border-rose-500/25">
                                        SKU: {optSku}
                                      </span>
                                    )}
                                  </div>
                                  <div className="flex items-center gap-2 mt-0.5 text-[10px] font-mono text-slate-400">
                                    <span>{optWeight}g</span>
                                    <span>&bull;</span>
                                    <span>{optTime}h</span>
                                    <span>&bull;</span>
                                    <span>{optPart} pcs</span>
                                  </div>
                                </div>
                                <div className="text-right shrink-0">
                                  <div className="text-xs font-bold font-mono text-rose-400">
                                    {formatIDR(optPrice)}
                                  </div>
                                  <span className="text-[9px] text-rose-400 group-hover/opt:text-rose-300 font-bold flex items-center gap-0.5 justify-end">
                                    <span>Pilih</span>
                                    <Plus className="w-3 h-3" />
                                  </span>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}

              {products.length === 0 && (
                <div className="text-center py-16 text-slate-500 text-xs">
                  Belum ada produk di Katalog Produk GooFlow.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Floating Action Button (FAB) - Matching GooFlow */}
      <button
        type="button"
        onClick={openFreshCalculator}
        className="fixed bottom-36 md:bottom-28 right-4 sm:right-6 w-12 h-12 sm:w-14 sm:h-14 bg-rose-600 hover:bg-rose-500 text-white rounded-full flex items-center justify-center shadow-2xl shadow-rose-600/50 active:scale-90 hover:scale-105 transition-all z-40 group"
        title={isDemo ? "Mode Demo: Hanya Lihat" : "Tambah Pesanan Baru (GooFlow)"}
      >
        <Plus className="w-6 h-6 sm:w-7 sm:h-7 stroke-[2.5] group-hover:rotate-90 transition-transform duration-200" />
      </button>

      {/* Demo Read-Only Protection Modal */}
      <DemoReadOnlyModal
        isOpen={showDemoModal}
        onClose={() => setShowDemoModal(false)}
        actionName={blockedAction}
      />
    </div>
  );
}
