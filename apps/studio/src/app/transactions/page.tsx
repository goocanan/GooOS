"use client";

import { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { GooNavbar } from "@/components/GooNavbar";
import { FilamentBrandLogo } from "@/components/FilamentBrandLogo";
import { useDemoMode } from "@/hooks/use-demo-mode";
import { useGooSettings } from "@/hooks/use-goo-settings";
import { DemoReadOnlyModal } from "@/components/DemoNoticeBanner";
import {
  COMMON_FILAMENT_BRANDS,
  COMMON_FILAMENT_COLORS,
  generateSpoolSku,
  getFilamentGroupKey,
} from "@/lib/filament-sku";
import {
  COMPONENT_PART_CATEGORIES,
  PRINTER_PART_CATEGORIES,
  PACKAGING_CATEGORIES,
} from "@/lib/flow/order-parts";
import {
  Plus,
  Trash2,
  Edit2,
  Search,
  Package,
  User,
  Calendar,
  Layers,
  Printer,
  ShoppingBag,
  Store,
  Wallet,
  ArrowUpRight,
  ArrowDownLeft,
  Wrench,
  Cpu,
  Box,
  MoreHorizontal,
  X,
  Check,
  AlertCircle,
  Clock,
  Sparkles,
  Tag,
  Truck,
} from "lucide-react";
import { MarketplaceSavingsCard } from "@/components/transactions/MarketplaceSavingsCard";
import {
  InvoiceItemsEditor,
  createEmptyInvoiceItem,
  type InvoiceItemDraft,
} from "@/components/transactions/InvoiceItemsEditor";
import {
  MARKETPLACE_SOURCES,
  getMarketplaceSourceLabel,
} from "@/lib/flow/invoice-transactions";

interface Transaction {
  id: string;
  description: string;
  category: string;
  type: string; // income | expense
  amount: number;
  quantity: number;
  date: string;
  orderId?: string | null;
  inventoryId?: string | null;
  printerId?: string | null;
  partCategory?: string | null;
  batchId?: string | null;
  productLink?: string | null;
  colorHex?: string | null;
  materialType?: string | null;
  size?: string | null;
  invoiceNumber?: string | null;
  marketplaceSource?: string | null;
  storeName?: string | null;
  originalAmount?: number | null;
  shippingCost?: number | null;
  otherFee?: number | null;
  subtotalAfterShipping?: number | null;
  discountAmount?: number | null;
  invoiceItems?: any[] | null;
}

interface Summary {
  totalIncome: number;
  totalExpense: number;
  netProfit: number;
}

function CashflowBreakdownBadges({
  income,
  expense,
  net,
}: {
  income: number;
  expense: number;
  net: number;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1.5 font-mono">
      <span
        className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"
        title="Total Pemasukan (+)"
      >
        + Rp {Math.round(income).toLocaleString()}
      </span>
      <span
        className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-rose-500/10 text-rose-400 border border-rose-500/20"
        title="Total Pengeluaran (-)"
      >
        - Rp {Math.round(expense).toLocaleString()}
      </span>
      <span
        className={`text-xs font-black px-2.5 py-1 rounded-full border ${
          net >= 0
            ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
            : "bg-rose-500/15 text-rose-300 border-rose-500/30"
        }`}
        title="Total Selisih ((+) - (-))"
      >
        Selisih: {net >= 0 ? "+" : "-"} Rp {Math.abs(Math.round(net)).toLocaleString()}
      </span>
    </div>
  );
}

interface TransactionOrderInfo {
  hasOrder: boolean;
  orderNumber?: string;
  clientName?: string;
  modelName?: string;
  originalPrice: number;
  realIncome: number;
  marketplaceFee: number;
  feePercent: number;
  source?: string;
  isMarketplace: boolean;
}

// Helper untuk mengekstrak harga order awal, pendapatan riil, dan selisihnya sebagai potongan biaya marketplace
function getTransactionOrderInfo(
  tx: Transaction,
  orders: any[] = [],
  settings?: any
): TransactionOrderInfo {
  const realIncome = Number(tx.amount || 0);

  // 1. Pencocokan langsung melalui orderId
  let matchedOrder = tx.orderId ? orders.find((o) => o.id === tx.orderId) : null;

  // 2. Pencocokan melalui batchId
  let batchOrders = tx.batchId ? orders.filter((o) => o.batchId === tx.batchId) : [];

  // 3. Pencocokan melalui nomor pesanan (ORD-...) pada deskripsi
  if (!matchedOrder && batchOrders.length === 0 && tx.description) {
    matchedOrder = orders.find(
      (o) =>
        o.orderNumber &&
        tx.description.toLowerCase().includes(o.orderNumber.toLowerCase())
    );
  }

  if (matchedOrder) {
    const originalPrice = Number(matchedOrder.price || 0);
    const isMarketplace =
      matchedOrder.source === "tokopedia" ||
      matchedOrder.source === "shopee" ||
      tx.category === "tokopedia" ||
      tx.category === "shopee";

    const selisih = Math.max(0, originalPrice - realIncome);
    const feePercent =
      originalPrice > 0 ? Number(((selisih / originalPrice) * 100).toFixed(1)) : 0;

    return {
      hasOrder: true,
      orderNumber: matchedOrder.orderNumber,
      clientName: matchedOrder.clientName,
      modelName: matchedOrder.modelName,
      originalPrice,
      realIncome,
      marketplaceFee: selisih,
      feePercent,
      source: matchedOrder.source || tx.category,
      isMarketplace,
    };
  }

  if (batchOrders.length > 0) {
    const originalPrice = batchOrders.reduce((sum, o) => sum + Number(o.price || 0), 0);
    const first = batchOrders[0];
    const isMarketplace =
      first?.source === "tokopedia" ||
      first?.source === "shopee" ||
      tx.category === "tokopedia" ||
      tx.category === "shopee";

    const selisih = Math.max(0, originalPrice - realIncome);
    const feePercent =
      originalPrice > 0 ? Number(((selisih / originalPrice) * 100).toFixed(1)) : 0;

    return {
      hasOrder: true,
      orderNumber: `Batch #${tx.batchId}`,
      clientName: first?.clientName || "Multi-Order",
      modelName: `${batchOrders.length} Model`,
      originalPrice,
      realIncome,
      marketplaceFee: selisih,
      feePercent,
      source: first?.source || tx.category,
      isMarketplace,
    };
  }

  // 4. Transaksi kategori Marketplace (Tokopedia / Shopee) tanpa relasi pesanan langsung
  const isMarketplaceCategory =
    tx.category === "tokopedia" || tx.category === "shopee";

  if (isMarketplaceCategory && tx.type === "income") {
    const descMatch = tx.description?.match(/(?:Order|Gross|Harga Awal)[:\s]+(?:Rp\.?\s*)?([\d.,]+)/i);
    let originalPrice = 0;
    if (descMatch && descMatch[1]) {
      const cleanNum = Number(descMatch[1].replace(/[.,]/g, ""));
      if (!isNaN(cleanNum) && cleanNum > realIncome) {
        originalPrice = cleanNum;
      }
    }

    if (originalPrice === 0) {
      const feePct = Number(settings?.defaultMarketplaceFeePercent ?? 7);
      if (feePct > 0 && feePct < 100) {
        originalPrice = Math.round(realIncome / (1 - feePct / 100));
      } else {
        originalPrice = realIncome;
      }
    }

    const selisih = Math.max(0, originalPrice - realIncome);
    const feePercent =
      originalPrice > 0 ? Number(((selisih / originalPrice) * 100).toFixed(1)) : 0;

    return {
      hasOrder: false,
      originalPrice,
      realIncome,
      marketplaceFee: selisih,
      feePercent,
      source: tx.category,
      isMarketplace: true,
    };
  }

  return {
    hasOrder: false,
    originalPrice: realIncome,
    realIncome,
    marketplaceFee: 0,
    feePercent: 0,
    source: tx.category,
    isMarketplace: false,
  };
}

export default function TransactionsLedgerPage() {
  const { isDemo, blockDemoAction, showDemoModal, setShowDemoModal, blockedAction } = useDemoMode();
  const { settings } = useGooSettings();
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [printersList, setPrintersList] = useState<Array<{ id: string; name: string; model: string }>>([]);
  const [ordersList, setOrdersList] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Filters state with strict localStorage persistence across reloads & navigations
  const [timeRange, setTimeRange] = useState<string>(() => {
    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem("gooos_tx_timerange");
        if (saved) return saved;
      } catch (e) {}
    }
    return "month";
  });

  const [selectedTab, setSelectedTab] = useState<string>(() => {
    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem("gooos_tx_tab");
        if (saved) return saved;
      } catch (e) {}
    }
    return "current";
  });

  const [typeFilter, setTypeFilter] = useState<string>(() => {
    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem("gooos_tx_type");
        if (saved) return saved;
      } catch (e) {}
    }
    return "all";
  });

  const [categoryFilter, setCategoryFilter] = useState<string>(() => {
    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem("gooos_tx_category");
        if (saved) return saved;
      } catch (e) {}
    }
    return "all";
  });

  const [search, setSearch] = useState<string>(() => {
    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem("gooos_tx_search");
        if (saved) return saved;
      } catch (e) {}
    }
    return "";
  });

  const handleSetTimeRange = (val: string) => {
    setTimeRange(val);
    try { localStorage.setItem("gooos_tx_timerange", val); } catch (e) {}
    setSelectedTab("current");
    try { localStorage.setItem("gooos_tx_tab", "current"); } catch (e) {}
  };

  const handleSetSelectedTab = (val: string) => {
    setSelectedTab(val);
    try { localStorage.setItem("gooos_tx_tab", val); } catch (e) {}
  };

  const handleSetTypeFilter = (val: string) => {
    setTypeFilter(val);
    try { localStorage.setItem("gooos_tx_type", val); } catch (e) {}
  };

  const handleSetCategoryFilter = (val: string) => {
    setCategoryFilter(val);
    try { localStorage.setItem("gooos_tx_category", val); } catch (e) {}
  };

  const handleSetSearch = (val: string) => {
    setSearch(val);
    try { localStorage.setItem("gooos_tx_search", val); } catch (e) {}
  };

  // Registered Inventory Spools for Sequential SKU & Group Linking
  const [inventorySpools, setInventorySpools] = useState<Array<{
    id: string;
    brand: string;
    materialType: string;
    color: string;
    colorHex: string | null;
    sku: string;
    storeName?: string | null;
    pricePerGram?: number | null;
    initialWeight?: number | null;
    currentWeight?: number | null;
    purchaseDate?: string | null;
    createdAt?: string | null;
  }>>([]);

  // Stok non-filament (part, kemasan, tools) untuk pilih nama item + versi di editor invoice
  const [assetStock, setAssetStock] = useState<
    import("@/lib/flow/asset-versions").AssetStockRow[]
  >([]);

  const loadInventory = async () => {
    try {
      const res = await fetch("/api/flow/inventory");
      const json = await res.json();
      if (json.success && json.data) {
        setInventorySpools(json.data);
      }
    } catch (e) {}
    try {
      const res = await fetch("/api/flow/assets");
      const json = await res.json();
      if (json.success && Array.isArray(json.data)) {
        setAssetStock(json.data);
      }
    } catch (e) {}
  };

  // Group existing inventory spools by Brand + Material + Color
  const existingFilamentGroups = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        brand: string;
        materialType: string;
        color: string;
        colorHex: string | null;
        spoolCount: number;
        nextSeq: number;
        nextSku: string;
      }
    >();

    const sorted = [...inventorySpools].sort((a, b) => {
      const da = new Date(a.purchaseDate || a.createdAt || 0).getTime();
      const db = new Date(b.purchaseDate || b.createdAt || 0).getTime();
      return da - db;
    });

    sorted.forEach((item) => {
      const key = getFilamentGroupKey(item.brand, item.materialType, item.color);
      if (!map.has(key)) {
        map.set(key, {
          key,
          brand: item.brand,
          materialType: item.materialType,
          color: item.color,
          colorHex: item.colorHex,
          spoolCount: 0,
          nextSeq: 1,
          nextSku: "",
        });
      }
      const grp = map.get(key)!;
      grp.spoolCount += 1;
    });

    map.forEach((grp) => {
      grp.nextSeq = grp.spoolCount + 1;
      grp.nextSku = generateSpoolSku(grp.brand, grp.materialType, grp.color, grp.nextSeq);
    });

    return Array.from(map.values());
  }, [inventorySpools]);

  // Common & Custom Filament Brands with localStorage persistence
  const [customBrands, setCustomBrands] = useState<string[]>(() => {
    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem("gooos_filament_brands");
        if (saved) return JSON.parse(saved);
      } catch (e) {}
    }
    return [];
  });

  const allAvailableBrands = useMemo(() => {
    const set = new Set([...COMMON_FILAMENT_BRANDS, ...customBrands]);
    return Array.from(set);
  }, [customBrands]);

  const saveCustomBrand = (brandName: string) => {
    const trimmed = brandName.trim();
    if (!trimmed) return;
    const exists = allAvailableBrands.some((b) => b.toLowerCase() === trimmed.toLowerCase());
    if (!exists) {
      const next = [...customBrands, trimmed];
      setCustomBrands(next);
      try {
        localStorage.setItem("gooos_filament_brands", JSON.stringify(next));
      } catch (e) {}
    }
  };

  // Common & Custom Filament Colors (English Names) with localStorage persistence
  const [customColors, setCustomColors] = useState<Array<{ name: string; hex: string }>>(() => {
    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem("gooos_custom_filament_colors");
        if (saved) return JSON.parse(saved);
      } catch (e) {}
    }
    return [];
  });

  const allColors = useMemo(() => {
    const map = new Map<string, { name: string; hex: string }>();
    COMMON_FILAMENT_COLORS.forEach((c) => map.set(c.name.toLowerCase(), c));
    customColors.forEach((c) => map.set(c.name.toLowerCase(), c));
    return Array.from(map.values());
  }, [customColors]);

  const saveCustomColor = (colorName: string, colorHex: string) => {
    const trimmedName = colorName.trim();
    const trimmedHex = colorHex.trim();
    if (!trimmedName || !trimmedHex) return;
    const exists = allColors.some((c) => c.name.toLowerCase() === trimmedName.toLowerCase());
    if (!exists) {
      const next = [...customColors, { name: trimmedName, hex: trimmedHex }];
      setCustomColors(next);
      try {
        localStorage.setItem("gooos_custom_filament_colors", JSON.stringify(next));
      } catch (e) {}
    }
  };

  // Modals state
  const [showAddModal, setShowAddModal] = useState(false);
  const [selectedTx, setSelectedTx] = useState<Transaction | null>(null);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState("");
  const [showDiscountedOnly, setShowDiscountedOnly] = useState(false);

  // Invoice Meta & Multi-Item state
  const [invoiceMeta, setInvoiceMeta] = useState({
    marketplaceSource: "shopee",
    storeName: "",
    invoiceNumber: "",
    shippingCost: "0",
    otherFee: "0",
    totalPaid: "",
  });
  const [invoiceItems, setInvoiceItems] = useState<InvoiceItemDraft[]>(() => [
    createEmptyInvoiceItem("filament"),
  ]);

  // Form Data state for Add / Edit
  const [formData, setFormData] = useState({
    transactionType: "expense", // 'expense' | 'income' | 'restock'
    category: "filament",
    description: "",
    amount: "",
    quantity: "1",
    date: new Date().toISOString().split("T")[0],
    brand: "",
    model: "",
    materialType: "PLA",
    color: "",
    colorHex: "#3b82f6",
    initialWeight: "1000",
    size: "",
    productLink: "",
    printerId: "",
    partCategory: "bed_sheet",
    condition: "new",
    orderId: "",
  });

  // Fetch all transactions, printers, and orders
  const loadTransactions = async () => {
    try {
      setLoading(true);
      const [res, printersRes, ordersRes] = await Promise.all([
        fetch("/api/flow/transactions"),
        fetch("/api/flow/printers"),
        fetch("/api/flow/orders"),
      ]);
      const json = await res.json();
      const pJson = await printersRes.json();
      const oJson = await ordersRes.json();
      if (json.success) {
        setTransactions(json.data);
      } else {
        setError(json.error || "Gagal memuat catatan transaksi");
      }
      if (pJson.success && pJson.data) {
        setPrintersList(pJson.data);
      }
      if (oJson.success && oJson.data) {
        setOrdersList(oJson.data);
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTransactions();
    loadInventory();
  }, []);

  // Show temporary success banner
  const triggerSuccess = (msg: string) => {
    setSuccessMsg(msg);
    setTimeout(() => setSuccessMsg(""), 3500);
  };

  // Generate dynamic period tabs (identical to GooFlow)
  const tabs = useMemo(() => {
    if (timeRange === "all") return [];
    const generated: { id: string; label: string; date: Date }[] = [
      { id: "current", label: "Periode Ini", date: new Date() },
    ];
    const now = new Date();

    for (let i = 1; i <= 24; i++) {
      const d = new Date(now);
      let label = "";
      let id = "";

      if (timeRange === "month") {
        d.setMonth(now.getMonth() - i);
        label = d.toLocaleDateString("id-ID", { month: "short", year: "2-digit" });
        id = `${d.getFullYear()}-${d.getMonth()}`;
      } else if (timeRange === "year") {
        d.setFullYear(now.getFullYear() - i);
        label = d.getFullYear().toString();
        id = d.getFullYear().toString();
      } else if (timeRange === "day") {
        d.setDate(now.getDate() - i);
        label = d.toLocaleDateString("id-ID", { day: "2-digit", month: "short" });
        id = d.toDateString();
      } else if (timeRange === "week") {
        d.setDate(now.getDate() - i * 7);
        label = `Minggu -${i}`;
        id = `week-${i}`;
      } else if (timeRange === "quarter") {
        d.setMonth(now.getMonth() - i * 3);
        const q = Math.floor(d.getMonth() / 3) + 1;
        label = `Q${q} ${d.getFullYear().toString().slice(-2)}`;
        id = `q${q}-${d.getFullYear()}`;
      }

      if (label) {
        generated.push({ id, label, date: new Date(d) });
      }
    }
    return generated;
  }, [timeRange]);

  // Filter transactions
  const filteredTransactions = useMemo(() => {
    const now = new Date();
    return transactions.filter((tx) => {
      // Type filter
      if (typeFilter !== "all" && tx.type !== typeFilter) return false;

      // Category filter (supports multi-item invoices containing mixed categories)
      if (categoryFilter !== "all") {
        const matchCat = (catVal?: string | null) => {
          const c = (catVal || "").toLowerCase();
          if (categoryFilter === "printer_part" || categoryFilter === "parts") {
            return c === "printer_part" || c === "parts";
          }
          return c === categoryFilter.toLowerCase();
        };
        const topMatches = matchCat(tx.category);
        const itemMatches =
          Array.isArray(tx.invoiceItems) &&
          tx.invoiceItems.some((it: any) => matchCat(it?.category));
        if (!topMatches && !itemMatches) return false;
      }

      if (showDiscountedOnly && !(Number(tx.discountAmount || 0) > 0)) {
        return false;
      }

      // Search
      if (search.trim()) {
        const s = search.toLowerCase();
        const descMatch = tx.description?.toLowerCase().includes(s);
        const catMatch = tx.category?.toLowerCase().includes(s);
        const invMatch = tx.invoiceNumber?.toLowerCase().includes(s);
        const marketMatch = tx.marketplaceSource?.toLowerCase().includes(s);
        const storeMatch = tx.storeName?.toLowerCase().includes(s);
        const itemMatch =
          Array.isArray(tx.invoiceItems) &&
          tx.invoiceItems.some(
            (it: any) =>
              it?.description?.toLowerCase().includes(s) ||
              it?.category?.toLowerCase().includes(s)
          );
        if (!descMatch && !catMatch && !invMatch && !marketMatch && !storeMatch && !itemMatch) {
          return false;
        }
      }

      // Time filter
      if (timeRange === "all") return true;

      const txDate = new Date(tx.date);
      const refDate =
        selectedTab === "current"
          ? now
          : tabs.find((t) => t.id === selectedTab)?.date || now;

      if (timeRange === "day") {
        return txDate.toDateString() === refDate.toDateString();
      }
      if (timeRange === "week") {
        const weekEnd = new Date(refDate);
        const weekStart = new Date(refDate);
        weekStart.setDate(refDate.getDate() - 7);
        return txDate >= weekStart && txDate <= weekEnd;
      }
      if (timeRange === "month") {
        return (
          txDate.getMonth() === refDate.getMonth() &&
          txDate.getFullYear() === refDate.getFullYear()
        );
      }
      if (timeRange === "quarter") {
        const qRef = Math.floor(refDate.getMonth() / 3);
        const qTx = Math.floor(txDate.getMonth() / 3);
        return qRef === qTx && txDate.getFullYear() === refDate.getFullYear();
      }
      if (timeRange === "year") {
        return txDate.getFullYear() === refDate.getFullYear();
      }

      return true;
    });
  }, [transactions, typeFilter, categoryFilter, search, timeRange, selectedTab, tabs, showDiscountedOnly]);

  // All-time balance (from all transactions)
  const allTimeBalance = useMemo(() => {
    return transactions.reduce((acc, tx) => {
      return tx.type === "income" ? acc + tx.amount : acc - tx.amount;
    }, 0);
  }, [transactions]);

  // Reactive summary for the currently selected period
  const periodSummary = useMemo(() => {
    return filteredTransactions.reduce(
      (acc, tx) => {
        if (tx.type === "income") {
          acc.inflow += tx.amount;
        } else {
          acc.outflow += tx.amount;
        }
        return acc;
      },
      { inflow: 0, outflow: 0 }
    );
  }, [filteredTransactions]);

  const periodProfit = periodSummary.inflow - periodSummary.outflow;

  // Total Keseluruhan Biaya Marketplace untuk SEMUA transaksi (All-Time)
  const allTimeMarketplaceFee = useMemo(() => {
    return transactions.reduce((acc, tx) => {
      if (tx.type !== "income") return acc;
      const info = getTransactionOrderInfo(tx, ordersList, settings);
      return acc + (info.marketplaceFee || 0);
    }, 0);
  }, [transactions, ordersList, settings]);

  // Total Biaya Marketplace untuk periode yang difilter saat ini
  const periodMarketplaceFee = useMemo(() => {
    return filteredTransactions.reduce((acc, tx) => {
      if (tx.type !== "income") return acc;
      const info = getTransactionOrderInfo(tx, ordersList, settings);
      return acc + (info.marketplaceFee || 0);
    }, 0);
  }, [filteredTransactions, ordersList, settings]);

  // Jumlah transaksi yang terkena potongan biaya marketplace
  const allTimeMarketplaceCount = useMemo(() => {
    return transactions.filter((tx) => {
      if (tx.type !== "income") return false;
      const info = getTransactionOrderInfo(tx, ordersList, settings);
      return info.marketplaceFee > 0;
    }).length;
  }, [transactions, ordersList, settings]);

  // Grouped transactions
  const groupedTransactions = useMemo(() => {
    const grouped: Record<
      string,
      { label: string; items: Transaction[]; incomeSum: number; expenseSum: number; sum: number }
    > = {};

    const sorted = [...filteredTransactions].sort(
      (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
    );

    sorted.forEach((tx) => {
      const date = new Date(tx.date);
      let groupKey = "";
      let groupLabel = "";

      if (timeRange === "all" || timeRange === "year" || timeRange === "quarter") {
        // Group by Month
        groupKey = `${date.getFullYear()}-${date.getMonth()}`;
        groupLabel = date.toLocaleDateString("id-ID", {
          month: "long",
          year: "numeric",
        });
      } else {
        // Group by Day
        groupKey = date.toDateString();
        groupLabel = date.toLocaleDateString("id-ID", {
          weekday: "long",
          day: "numeric",
          month: "short",
          year: "numeric",
        });
      }

      if (!grouped[groupKey]) {
        grouped[groupKey] = {
          label: groupLabel,
          items: [],
          incomeSum: 0,
          expenseSum: 0,
          sum: 0,
        };
      }
      grouped[groupKey]!.items.push(tx);
      if (tx.type === "income") {
        grouped[groupKey]!.incomeSum += tx.amount;
        grouped[groupKey]!.sum += tx.amount;
      } else {
        grouped[groupKey]!.expenseSum += tx.amount;
        grouped[groupKey]!.sum -= tx.amount;
      }
    });

    return grouped;
  }, [filteredTransactions, timeRange]);

  // Category Icon & Label mapping
  const getCategoryInfo = (category: string) => {
    switch (category) {
      case "tokopedia":
        return {
          label: "Tokopedia",
          icon: <Store className="w-4 h-4 text-emerald-400" />,
          colorClass: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
        };
      case "shopee":
        return {
          label: "Shopee",
          icon: <ShoppingBag className="w-4 h-4 text-orange-400" />,
          colorClass: "bg-orange-500/10 text-orange-400 border-orange-500/20",
        };
      case "direct":
        return {
          label: "Direct Sale",
          icon: <User className="w-4 h-4 text-sky-400" />,
          colorClass: "bg-sky-500/10 text-sky-400 border-sky-500/20",
        };
      case "filament":
        return {
          label: "Filament",
          icon: <Layers className="w-4 h-4 text-amber-400" />,
          colorClass: "bg-amber-500/10 text-amber-400 border-amber-500/20",
        };
      case "printer":
        return {
          label: "Printer 3D",
          icon: <Printer className="w-4 h-4 text-purple-400" />,
          colorClass: "bg-purple-500/10 text-purple-400 border-purple-500/20",
        };
      case "tools":
        return {
          label: "Alat & Tools",
          icon: <Wrench className="w-4 h-4 text-cyan-400" />,
          colorClass: "bg-cyan-500/10 text-cyan-400 border-cyan-500/20",
        };
      case "production_stuff":
        return {
          label: "Produksi",
          icon: <Box className="w-4 h-4 text-blue-400" />,
          colorClass: "bg-blue-500/10 text-blue-400 border-blue-500/20",
        };
      case "packaging":
        return {
          label: "Kemasan (Packaging)",
          icon: <Package className="w-4 h-4 text-yellow-400" />,
          colorClass: "bg-yellow-500/10 text-yellow-400 border-yellow-500/20",
        };
      case "component_part":
        return {
          label: "Part Komponen",
          icon: <Box className="w-4 h-4 text-cyan-400" />,
          colorClass: "bg-cyan-500/10 text-cyan-300 border-cyan-500/20",
        };
      case "printer_part":
      case "parts":
        return {
          label: "3D Printer Part",
          icon: <Cpu className="w-4 h-4 text-violet-400" />,
          colorClass: "bg-violet-500/10 text-violet-300 border-violet-500/20",
        };
      case "production_part":
        return {
          label: "Production Part",
          icon: <Box className="w-4 h-4 text-blue-400" />,
          colorClass: "bg-blue-500/10 text-blue-300 border-blue-500/20",
        };
      case "mechanic_part":
        return {
          label: "Mechanic Part",
          icon: <Wrench className="w-4 h-4 text-orange-400" />,
          colorClass: "bg-orange-500/10 text-orange-300 border-orange-500/20",
        };
      case "electronic_part":
        return {
          label: "Electronic Part",
          icon: <Cpu className="w-4 h-4 text-emerald-400" />,
          colorClass: "bg-emerald-500/10 text-emerald-300 border-emerald-500/20",
        };
      case "multi_item":
        return {
          label: "Multi-Item Invoice",
          icon: <Layers className="w-4 h-4 text-emerald-400" />,
          colorClass: "bg-emerald-500/10 text-emerald-300 border-emerald-500/20",
        };
      default:
        return {
          label: category || "Lainnya",
          icon: <Wallet className="w-4 h-4 text-slate-400" />,
          colorClass: "bg-slate-800 text-slate-300 border-slate-700",
        };
    }
  };

  // Submit Add / Edit Form
  const handleSubmitTransaction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (blockDemoAction(editingTx ? "Edit Transaksi" : "Catat Transaksi Baru")) return;

    const isEditingInvoice = Boolean(
      editingTx && Array.isArray(editingTx.invoiceItems) && editingTx.invoiceItems.length > 0
    );
    const isInvoiceMode =
      (!editingTx && formData.transactionType !== "income") || isEditingInvoice;

    if (isInvoiceMode) {
      if (invoiceItems.length === 0) {
        alert("Tambahkan minimal 1 item ke dalam invoice!");
        return;
      }

      for (let i = 0; i < invoiceItems.length; i++) {
        const it = invoiceItems[i]!;
        if (!it.description.trim()) {
          alert(`Nama/deskripsi untuk Item #${i + 1} wajib diisi!`);
          return;
        }
        const unitP = parseFloat(it.unitPriceInput);
        if (isNaN(unitP) || unitP < 0) {
          alert(`Masukkan harga asli per item yang valid untuk Item #${i + 1}!`);
          return;
        }
        if (
          (it.category === "printer_part" || it.category === "parts") &&
          !it.printerId
        ) {
          alert(
            `Wajib memilih mesin printer untuk Item #${i + 1} (3D Printer Part)!`
          );
          return;
        }
      }

      const normalizedItems = invoiceItems.map((it) => ({
        id: it.id,
        description: it.description.trim(),
        category: it.category,
        quantity: Math.max(1, parseInt(it.quantityInput, 10) || 1),
        unitPrice: Math.max(0, parseFloat(it.unitPriceInput) || 0),
        partCategory:
          it.category === "printer_part" ||
          it.category === "parts" ||
          it.category === "production_part" ||
          it.category === "mechanic_part" ||
          it.category === "electronic_part" ||
          it.category === "component_part" ||
          it.category === "packaging"
            ? it.partCategory || null
            : null,
        printerId:
          it.category === "printer_part" ||
          it.category === "parts" ||
          it.category === "printer"
            ? it.printerId || null
            : null,
        condition:
          it.category === "printer_part" || it.category === "parts"
            ? it.condition || "new"
            : null,
        size: it.size || null,
        productLink: it.productLink || null,
        brand: it.brand || null,
        model: it.model || null,
        materialType: it.category === "filament" ? it.materialType || "PLA" : null,
        color: it.category === "filament" ? it.color || null : null,
        colorHex: it.category === "filament" ? it.colorHex || "#3b82f6" : null,
        initialWeight:
          it.category === "filament"
            ? Math.max(1, parseFloat(it.initialWeightInput) || 1000)
            : null,
        inventoryId: it.inventoryId || null,
        inventoryIds: it.inventoryIds || undefined,
        assetId: it.assetId || null,
      }));

      const origTotal = normalizedItems.reduce(
        (acc, it) => acc + it.unitPrice * it.quantity,
        0
      );
      const shipCost = Math.max(0, parseFloat(invoiceMeta.shippingCost) || 0);
      const otherFeeNum = Math.max(0, parseFloat(invoiceMeta.otherFee) || 0);
      const totalPaid =
        invoiceMeta.totalPaid.trim() === ""
          ? origTotal + shipCost + otherFeeNum
          : Math.max(0, parseFloat(invoiceMeta.totalPaid) || 0);

      try {
        setIsSubmitting(true);
        for (const it of normalizedItems) {
          if (it.category === "filament") {
            if (it.brand) saveCustomBrand(it.brand);
            if (it.color && it.colorHex) saveCustomColor(it.color, it.colorHex);
          }
        }

        const payload = {
          transactionType: formData.transactionType,
          type: "expense",
          date: formData.date
            ? new Date(formData.date).toISOString()
            : new Date().toISOString(),
          description: formData.description.trim() || undefined,
          marketplaceSource: invoiceMeta.marketplaceSource || "shopee",
          storeName: invoiceMeta.storeName.trim() || undefined,
          invoiceNumber: invoiceMeta.invoiceNumber.trim() || undefined,
          shippingCost: shipCost,
          otherFee: otherFeeNum,
          totalPaid,
          amount: totalPaid,
          invoiceItems: normalizedItems,
        };

        if (editingTx) {
          const res = await fetch(`/api/flow/transactions/${editingTx.id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          });
          const json = await res.json();
          if (!json.success) {
            throw new Error(json.error || "Gagal memperbarui invoice transaksi");
          }
          triggerSuccess("Invoice transaksi berhasil diperbarui!");
        } else {
          const res = await fetch("/api/flow/transactions", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          });
          const json = await res.json();
          if (!json.success) {
            throw new Error(json.error || "Gagal mencatat invoice transaksi");
          }
          triggerSuccess("Invoice transaksi & stok berhasil dicatat!");
        }

        setShowAddModal(false);
        setEditingTx(null);
        setSelectedTx(null);
        loadTransactions();
        loadInventory();
      } catch (err: any) {
        alert("Error: " + err.message);
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    if (!formData.description.trim()) {
      alert("Deskripsi transaksi wajib diisi!");
      return;
    }
    const numAmount = parseFloat(formData.amount);
    if (isNaN(numAmount) || numAmount <= 0) {
      alert("Masukkan nominal transaksi yang valid!");
      return;
    }

    const isPrinterPartCat =
      formData.category === "printer_part" || formData.category === "parts";
    const isComponentPartCat = formData.category === "component_part";
    const isPackagingCat = formData.category === "packaging";

    if (isPrinterPartCat && !formData.printerId) {
      alert("Wajib memilih mesin printer untuk transaksi 3D Printer Part!");
      return;
    }

    try {
      setIsSubmitting(true);
      const isRestock = formData.transactionType === "restock";
      const isFilamentTx = formData.category === "filament" || isRestock;

      // Persist custom brand and custom color if newly entered
      if (formData.brand) {
        saveCustomBrand(formData.brand);
      }
      if (formData.color && formData.colorHex) {
        saveCustomColor(formData.color, formData.colorHex);
      }

      // Automatically register filament spool with sequential SKU in inventory
      let createdInventoryId: string | null = null;
      if (!editingTx && isFilamentTx && formData.brand && formData.color) {
        const matchGroup = existingFilamentGroups.find(
          (g) =>
            g.brand.toLowerCase() === formData.brand.trim().toLowerCase() &&
            g.materialType.toLowerCase() === formData.materialType.trim().toLowerCase() &&
            g.color.toLowerCase() === formData.color.trim().toLowerCase()
        );
        const nextSeq = matchGroup ? matchGroup.nextSeq : 1;
        const spoolSku = generateSpoolSku(
          formData.brand,
          formData.materialType,
          formData.color,
          nextSeq
        );

        try {
          const invRes = await fetch("/api/flow/inventory", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              sku: spoolSku,
              brand: formData.brand.trim(),
              materialType: formData.materialType,
              color: formData.color.trim(),
              colorHex: formData.colorHex,
              initialWeight: Number(formData.initialWeight) || 1000,
              currentWeight: Number(formData.initialWeight) || 1000,
              price: numAmount,
              purchaseDate: formData.date || new Date().toISOString(),
              productLink: formData.productLink || null,
              syncTransaction: false, // Transaction is recorded below
            }),
          });
          const invJson = await invRes.json();
          if (invJson.success && invJson.data?.id) {
            createdInventoryId = invJson.data.id;
          }
        } catch (e) {}
      }

      const payload = {
        description: formData.description,
        type:
          isRestock
            ? "expense"
            : formData.transactionType === "income"
            ? "income"
            : "expense",
        category: formData.category,
        amount: numAmount,
        quantity: parseInt(formData.quantity) || 1,
        date: formData.date ? new Date(formData.date).toISOString() : new Date().toISOString(),
        materialType: isFilamentTx ? formData.materialType : undefined,
        colorHex: isFilamentTx ? formData.colorHex : undefined,
        productLink: formData.productLink || undefined,
        size: formData.size || undefined,
        inventoryId: createdInventoryId || undefined,
        printerId:
          isPrinterPartCat || formData.category === "printer"
            ? formData.printerId
            : undefined,
        partCategory:
          isPrinterPartCat || isComponentPartCat || isPackagingCat
            ? formData.partCategory
            : undefined,
        condition: isPrinterPartCat ? formData.condition : undefined,
        orderId: formData.orderId || (editingTx ? editingTx.orderId : undefined),
      };

      if (editingTx) {
        const res = await fetch(`/api/flow/transactions/${editingTx.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const json = await res.json();
        if (!json.success) throw new Error(json.error || "Gagal memperbarui transaksi");
        triggerSuccess("Transaksi berhasil diperbarui!");
      } else {
        const res = await fetch("/api/flow/transactions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const json = await res.json();
        if (!json.success) throw new Error(json.error || "Gagal menambahkan transaksi");
        triggerSuccess("Transaksi baru berhasil dicatat!");
      }

      setShowAddModal(false);
      setEditingTx(null);
      setSelectedTx(null);
      loadTransactions();
      loadInventory();
    } catch (err: any) {
      alert("Error: " + err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Delete transaction
  const handleDeleteTransaction = async (id: string) => {
    if (blockDemoAction("Hapus Transaksi")) return;
    if (!confirm("Apakah Anda yakin ingin menghapus catatan transaksi ini?")) return;

    try {
      setIsDeleting(true);
      const res = await fetch(`/api/flow/transactions/${id}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || "Gagal menghapus transaksi");
      triggerSuccess("Transaksi berhasil dihapus.");
      setSelectedTx(null);
      loadTransactions();
    } catch (err: any) {
      alert("Error: " + err.message);
    } finally {
      setIsDeleting(false);
    }
  };

  // Open Edit Form
  const openEditModal = (tx: Transaction) => {
    setEditingTx(tx);
    setFormData({
      transactionType: tx.type === "income" ? "income" : "expense",
      category: tx.category || "other",
      description: tx.description,
      amount: String(tx.amount),
      quantity: String(tx.quantity || 1),
      date: tx.date ? new Date(tx.date).toISOString().split("T")[0] : new Date().toISOString().split("T")[0],
      brand: "",
      model: "",
      materialType: tx.materialType || "PLA",
      color: "",
      colorHex: tx.colorHex || "#3b82f6",
      initialWeight: "1000",
      size: tx.size || "",
      productLink: tx.productLink || "",
      printerId: tx.printerId || "",
      partCategory: tx.partCategory || "bed_sheet",
      condition: "new",
      orderId: tx.orderId || "",
    });
    if (Array.isArray(tx.invoiceItems) && tx.invoiceItems.length > 0) {
      setInvoiceMeta({
        marketplaceSource: tx.marketplaceSource || "shopee",
        storeName: tx.storeName || "",
        invoiceNumber: tx.invoiceNumber || "",
        shippingCost: String(tx.shippingCost ?? 0),
        otherFee: String(tx.otherFee ?? 0),
        totalPaid: String(tx.amount ?? ""),
      });
      setInvoiceItems(
        tx.invoiceItems.map((it: any) => ({
          ...createEmptyInvoiceItem(it.category || "other", it.printerId || ""),
          ...it,
          quantity: Number(it.quantity) || 1,
          quantityInput: String(it.quantity || 1),
          unitPrice: Number(it.unitPrice) || 0,
          unitPriceInput: String(it.unitPrice ?? 0),
          initialWeight: Number(it.initialWeight) || 1000,
          initialWeightInput: String(it.initialWeight || 1000),
        }))
      );
    }
    setSelectedTx(null);
    setShowAddModal(true);
  };

  const openCreateModal = () => {
    if (blockDemoAction("Catat Transaksi Baru")) return;
    setEditingTx(null);
    setFormData({
      transactionType: "expense",
      category: "filament",
      description: "",
      amount: "",
      quantity: "1",
      date: new Date().toISOString().split("T")[0],
      brand: "eSUN",
      model: "",
      materialType: "PLA+",
      color: "Black",
      colorHex: "#1e293b",
      initialWeight: "1000",
      size: "",
      productLink: "",
      printerId: printersList[0]?.id || "",
      partCategory: "bed_sheet",
      condition: "new",
      orderId: "",
    });
    setInvoiceMeta({
      marketplaceSource: "shopee",
      storeName: "",
      invoiceNumber: "",
      shippingCost: "0",
      otherFee: "0",
      totalPaid: "",
    });
    setInvoiceItems([createEmptyInvoiceItem("filament", printersList[0]?.id || "")]);
    setShowAddModal(true);
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans">
      <GooNavbar />

      {/* Toast Notification */}
      {successMsg && (
        <div className="fixed top-6 left-1/2 -translate-x-1/2 z-[300] bg-emerald-500 text-white font-bold py-3 px-6 rounded-2xl shadow-2xl flex items-center gap-2 animate-in slide-in-from-top-4 duration-300">
          <Check className="w-5 h-5" />
          <span>{successMsg}</span>
        </div>
      )}

      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 pb-28 md:pb-24 space-y-6 overflow-x-hidden">
        {/* Header Section */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/30 flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-rose-400 animate-pulse"></span>
                GooFlow Ledger
              </span>
              <span className="text-xs text-slate-400 font-mono">
                {transactions.length} Transaksi Riil
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight mt-1.5">
              Buku Kas &amp; Riwayat Transaksi Finansial
            </h1>
            <p className="text-xs sm:text-sm text-slate-400 mt-1">
              Catatan pembukuan pemasukan pesanan (Shopee, Tokopedia, Cetak Langsung) &amp; pengeluaran operasional farm (Filament, Printer, Tools).
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={openCreateModal}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs shadow-lg shadow-rose-600/30 active:scale-95 transition-all"
              title={isDemo ? "Mode Demo: Hanya Lihat" : "Tambah Transaksi"}
            >
              <Plus className="w-4 h-4" />
              <span>{isDemo ? "🔒 Catat Transaksi (Demo)" : "Tambah Transaksi"}</span>
            </button>
          </div>
        </div>

        {/* KPI Financial Summary Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
          {/* Card 1: All-Time Total Cash Balance */}
          <div className="bg-slate-900/70 p-5 rounded-2xl border border-slate-800 shadow-md relative overflow-hidden flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                  Saldo Kas All-Time
                </span>
                <Wallet className="w-4 h-4 text-slate-400" />
              </div>
              <p
                className={`text-2xl font-black font-mono mt-2 ${
                  allTimeBalance >= 0 ? "text-emerald-400" : "text-rose-400"
                }`}
              >
                {allTimeBalance >= 0 ? "+" : ""} Rp {Math.round(allTimeBalance).toLocaleString()}
              </p>
            </div>
            <p className="text-[10px] text-slate-500 mt-2">
              Akumulasi dari seluruh {transactions.length} transaksi kas
            </p>
          </div>

          {/* Card 2: Period Inflow */}
          <div className="bg-slate-900/70 p-5 rounded-2xl border border-slate-800 shadow-md relative overflow-hidden flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                  Total Pemasukan (Inflow)
                </span>
                <ArrowDownLeft className="w-4 h-4 text-emerald-400" />
              </div>
              <p className="text-2xl font-black text-emerald-400 font-mono mt-2">
                + Rp {Math.round(periodSummary.inflow).toLocaleString()}
              </p>
            </div>
            <p className="text-[10px] text-slate-500 mt-2">
              {timeRange === "all" ? "Seluruh Waktu" : `Sesuai rentang: ${timeRange}`}
            </p>
          </div>

          {/* Card 3: Period Outflow */}
          <div className="bg-slate-900/70 p-5 rounded-2xl border border-slate-800 shadow-md relative overflow-hidden flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                  Total Pengeluaran (Outflow)
                </span>
                <ArrowUpRight className="w-4 h-4 text-rose-400" />
              </div>
              <p className="text-2xl font-black text-rose-400 font-mono mt-2">
                - Rp {Math.round(periodSummary.outflow).toLocaleString()}
              </p>
            </div>
            <p className="text-[10px] text-slate-500 mt-2">
              Bahan, printer, alat &amp; operasional
            </p>
          </div>

          {/* Card 4: Net Operational Profit */}
          <div className="bg-slate-900/70 p-5 rounded-2xl border border-slate-800 shadow-md relative overflow-hidden flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                  Laba Bersih Periode
                </span>
                <Sparkles className="w-4 h-4 text-amber-400" />
              </div>
              <p
                className={`text-2xl font-black font-mono mt-2 ${
                  periodProfit >= 0 ? "text-emerald-400" : "text-rose-400"
                }`}
              >
                {periodProfit >= 0 ? "+" : ""} Rp {Math.round(periodProfit).toLocaleString()}
              </p>
            </div>
            <p className="text-[10px] text-slate-500 mt-2">
              Inflow dikurangi Outflow periode terpilih
            </p>
          </div>

          {/* Card 5: Total Keseluruhan Biaya Marketplace */}
          <div className="bg-slate-900/70 p-5 rounded-2xl border border-slate-800 shadow-md relative overflow-hidden flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold text-amber-400 uppercase tracking-widest flex items-center gap-1.5">
                  <Store className="w-3.5 h-3.5 text-amber-400" />
                  Biaya Marketplace
                </span>
                <span className="text-[9px] font-mono font-bold bg-amber-500/10 text-amber-400 border border-amber-500/20 px-2 py-0.5 rounded-full">
                  Semua Transaksi
                </span>
              </div>
              <p className="text-2xl font-black text-amber-400 font-mono mt-2">
                Rp {Math.round(allTimeMarketplaceFee).toLocaleString()}
              </p>
            </div>
            <div className="mt-2 text-[10px] text-slate-500 flex flex-col gap-0.5">
              {timeRange !== "all" && (
                <span className="text-amber-300 font-mono font-bold">
                  Periode Ini: Rp {Math.round(periodMarketplaceFee).toLocaleString()}
                </span>
              )}
              <span>
                {allTimeMarketplaceCount > 0
                  ? `Dari ${allTimeMarketplaceCount} transaksi order marketplace`
                  : "Potongan fee platform dari harga order awal"}
              </span>
            </div>
          </div>
        </div>

        {/* Penghematan Belanja Marketplace (Diskon vs Harga Asli setelah Ongkir) */}
        <MarketplaceSavingsCard
          transactions={transactions}
          filteredTransactions={filteredTransactions}
          timeRange={timeRange}
          showDiscountedOnly={showDiscountedOnly}
          onToggleDiscountedOnly={() => setShowDiscountedOnly((prev) => !prev)}
        />

        {/* Time Range Filter Bar & Dynamic Tabs */}
        <div className="space-y-3 bg-slate-900/50 p-3.5 sm:p-4 rounded-2xl border border-slate-800 shadow-md w-full max-w-full overflow-hidden">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-col sm:flex-row sm:items-center gap-2 w-full sm:w-auto">
              <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider flex items-center gap-1.5 shrink-0">
                <Calendar className="w-3.5 h-3.5 text-rose-400" /> Rentang Waktu:
              </span>
              <div className="flex items-center gap-1 overflow-x-auto scrollbar-none max-w-full bg-slate-950 p-1 rounded-xl border border-slate-800 touch-pan-x">
                {[
                  { id: "month", label: "Bulanan" },
                  { id: "all", label: "Semua Waktu" },
                  { id: "day", label: "Harian" },
                  { id: "week", label: "Mingguan" },
                  { id: "quarter", label: "Kuartal" },
                  { id: "year", label: "Tahunan" },
                ].map((r) => (
                  <button
                    key={r.id}
                    onClick={() => handleSetTimeRange(r.id)}
                    className={`px-3 py-1 text-xs font-semibold rounded-lg transition-all whitespace-nowrap shrink-0 ${
                      timeRange === r.id
                        ? "bg-rose-600 text-white shadow-sm"
                        : "text-slate-400 hover:text-white"
                    }`}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Total items & period (+)/(-)/selisih breakdown */}
            <div className="flex flex-wrap items-center justify-end gap-2.5 self-end sm:self-auto">
              <CashflowBreakdownBadges
                income={periodSummary.inflow}
                expense={periodSummary.outflow}
                net={periodProfit}
              />
              <div className="text-xs font-mono text-slate-400 shrink-0">
                Menampilkan{" "}
                <span className="font-bold text-white">
                  {filteredTransactions.length}
                </span>{" "}
                transaksi
              </div>
            </div>
          </div>

          {/* Dynamic Tabs (Identical to GooFlow) */}
          {tabs.length > 0 && (
            <div className="flex gap-2 overflow-x-auto pb-1 pt-1 scrollbar-none border-t border-slate-800/60 max-w-full touch-pan-x">
              {tabs.map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => handleSetSelectedTab(tab.id)}
                  className={`px-3.5 py-1.5 rounded-xl text-[11px] font-bold whitespace-nowrap transition-all border shrink-0 ${
                    selectedTab === tab.id
                      ? "bg-rose-600/30 border-rose-500 text-white shadow-sm"
                      : "bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Search & Category Filter Controls */}
        <div className="bg-slate-900/50 p-3.5 sm:p-4 rounded-2xl border border-slate-800 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 shadow-md w-full max-w-full overflow-hidden">
          {/* Search Bar */}
          <div className="relative flex-1 max-w-md w-full">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
            <input
              type="text"
              placeholder="Cari transaksi berdasarkan deskripsi atau kategori..."
              value={search}
              onChange={(e) => handleSetSearch(e.target.value)}
              className="w-full pl-10 pr-8 py-2 text-xs rounded-xl bg-slate-950 border border-slate-800 text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-rose-500/30 focus:border-rose-500"
            />
            {search && (
              <button
                type="button"
                onClick={() => handleSetSearch("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Tipe & Kategori Filters */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full md:w-auto">
            {/* Tipe Filter Buttons */}
            <div className="flex items-center bg-slate-950 p-1 rounded-xl border border-slate-800 overflow-x-auto scrollbar-none w-full sm:w-auto justify-between sm:justify-start">
              {[
                { id: "all", label: "Semua Tipe" },
                { id: "income", label: "Pemasukan" },
                { id: "expense", label: "Pengeluaran" },
              ].map((t) => (
                <button
                  key={t.id}
                  onClick={() => handleSetTypeFilter(t.id)}
                  className={`flex-1 sm:flex-initial px-3 py-1 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap text-center ${
                    typeFilter === t.id
                      ? "bg-slate-800 text-white shadow-sm"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {/* Category Dropdown */}
            <select
              value={categoryFilter}
              onChange={(e) => handleSetCategoryFilter(e.target.value)}
              className="w-full sm:w-auto px-3 py-1.5 text-xs font-medium rounded-xl border border-slate-800 bg-slate-950 text-slate-200 focus:outline-none focus:ring-2 focus:ring-rose-500/30"
            >
              <option value="all">Semua Kategori</option>
              <optgroup label="Pemasukan">
                <option value="tokopedia">Tokopedia</option>
                <option value="shopee">Shopee</option>
                <option value="direct">Direct Sale</option>
              </optgroup>
              <optgroup label="Pengeluaran">
                <option value="multi_item">Multi-Item Invoice</option>
                <option value="filament">Filament &amp; Bahan</option>
                <option value="printer">Printer &amp; Mesin</option>
                <option value="printer_part">3D Printer Part (Nozzle, Bed Plate, Hotend)</option>
                <option value="production_part">Production Part (Finishing, Jig, Aksesoris)</option>
                <option value="mechanic_part">Mechanic Part (Baut, Bearing, Per, Gear)</option>
                <option value="electronic_part">Electronic Part (MCU, Sensor, LED, Motor)</option>
                <option value="component_part">Part Komponen Produk</option>
                <option value="packaging">Kemasan (Packaging)</option>
                <option value="production_stuff">Perlengkapan Produksi</option>
                <option value="tools">Alat &amp; Perkakas</option>
                <option value="other">Lain-lain</option>
              </optgroup>
            </select>
          </div>
        </div>

        {/* Transactions Grouped List */}
        {loading ? (
          <div className="text-center py-24 bg-slate-900/40 rounded-3xl border border-slate-800 text-slate-400 text-sm animate-pulse flex flex-col items-center justify-center gap-3">
            <div className="w-8 h-8 border-2 border-rose-500 border-t-transparent rounded-full animate-spin"></div>
            <span>Memuat buku kas dan transaksi keuangan...</span>
          </div>
        ) : error ? (
          <div className="p-6 bg-rose-950/40 text-rose-300 rounded-3xl border border-rose-800 text-sm flex items-center gap-3">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <span>{error}</span>
          </div>
        ) : filteredTransactions.length === 0 ? (
          <div className="py-20 text-center text-slate-500 border border-dashed border-slate-800 rounded-3xl bg-slate-900/30 font-sans">
            <Wallet className="w-12 h-12 mx-auto mb-3 opacity-30 text-slate-400" />
            <p className="text-base font-bold text-slate-300">Tidak ada transaksi yang cocok</p>
            <p className="text-xs text-slate-500 mt-1">
              Coba sesuaikan filter pencarian, rentang waktu, atau tab periode.
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {Object.keys(groupedTransactions).map((key) => {
              const group = groupedTransactions[key];
              if (!group) return null;
              return (
                <div
                  key={key}
                  className="bg-slate-900/60 rounded-3xl border border-slate-800 overflow-hidden shadow-xl"
                >
                  {/* Group Header */}
                  <div className="px-5 py-3 bg-slate-950/80 border-b border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="flex items-center gap-3">
                      <Calendar className="w-3.5 h-3.5 text-slate-400" />
                      <h2 className="text-xs font-black uppercase tracking-wider text-slate-300">
                        {group.label}
                      </h2>
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-slate-800 text-slate-400">
                        {group.items.length} item
                      </span>
                    </div>

                    <CashflowBreakdownBadges
                      income={group.incomeSum}
                      expense={group.expenseSum}
                      net={group.sum}
                    />
                  </div>

                  {/* Group Items List */}
                  <div className="divide-y divide-slate-800/50">
                    {group.items.map((tx) => {
                      const isIncome = tx.type === "income";
                      const catInfo = getCategoryInfo(tx.category);

                      return (
                        <div
                          key={tx.id}
                          onClick={() => setSelectedTx(tx)}
                          className="p-4 hover:bg-slate-800/40 transition-colors cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-3 group"
                        >
                          <div className="flex items-center gap-3.5 min-w-0">
                            {/* Category Icon Badge */}
                            <div className="w-10 h-10 rounded-2xl bg-slate-950 border border-slate-800 flex items-center justify-center shrink-0 shadow-inner group-hover:border-slate-700 transition-colors">
                              {catInfo.icon}
                            </div>

                            <div className="min-w-0">
                              <div className="flex items-center gap-2 min-w-0">
                                <h4 className="font-bold text-sm text-white truncate max-w-[190px] sm:max-w-xs md:max-w-md group-hover:text-rose-300 transition-colors">
                                  {tx.description}
                                </h4>
                                {tx.colorHex && (
                                  <span
                                    className="w-3 h-3 rounded-full border border-white/20 shrink-0 inline-block shadow-sm"
                                    style={{ backgroundColor: tx.colorHex }}
                                    title={`Warna: ${tx.colorHex}`}
                                  />
                                )}
                              </div>

                              <div className="flex flex-wrap items-center gap-2 mt-1">
                                <span
                                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${catInfo.colorClass}`}
                                >
                                  {catInfo.label}
                                </span>

                                {tx.marketplaceSource && !isIncome && (
                                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-300 border border-indigo-500/20 inline-flex items-center gap-1">
                                    <Store className="w-3 h-3" />
                                    {getMarketplaceSourceLabel(tx.marketplaceSource)}
                                  </span>
                                )}

                                {tx.storeName && (
                                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-sky-500/10 text-sky-300 border border-sky-500/20">
                                    Toko: {tx.storeName}
                                  </span>
                                )}

                                {tx.invoiceNumber && (
                                  <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-slate-950 text-slate-300 border border-slate-800">
                                    {tx.invoiceNumber}
                                  </span>
                                )}

                                {Array.isArray(tx.invoiceItems) && tx.invoiceItems.length > 0 && (
                                  <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-300 border border-emerald-500/20">
                                    {tx.invoiceItems.length} item invoice
                                  </span>
                                )}

                                {(() => {
                                  const oInfo = getTransactionOrderInfo(tx, ordersList, settings);
                                  if (oInfo.hasOrder && oInfo.orderNumber) {
                                    return (
                                      <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-sky-950 text-sky-400 border border-sky-800/80">
                                        #{oInfo.orderNumber}
                                      </span>
                                    );
                                  }
                                  return null;
                                })()}

                                {tx.quantity && tx.quantity > 1 && (
                                  <span className="text-[10px] font-mono text-slate-400 bg-slate-950 px-1.5 py-0.5 rounded border border-slate-800">
                                    x{tx.quantity}
                                  </span>
                                )}

                                <span className="text-[10px] text-slate-400 font-mono inline-flex items-center gap-1">
                                  <Calendar className="w-3 h-3 text-slate-500" />
                                  <span>
                                    {new Date(tx.date).toLocaleDateString("id-ID", {
                                      day: "2-digit",
                                      month: "short",
                                      year: "numeric",
                                    })}{" "}
                                    •{" "}
                                    {new Date(tx.date).toLocaleTimeString("id-ID", {
                                      hour: "2-digit",
                                      minute: "2-digit",
                                    })}
                                  </span>
                                </span>
                              </div>

                              {Array.isArray(tx.invoiceItems) && tx.invoiceItems.length > 1 && (
                                <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                                  {tx.invoiceItems.slice(0, 4).map((it: any, idx: number) => (
                                    <span
                                      key={it.id || idx}
                                      className="text-[10px] px-2 py-0.5 rounded-lg bg-slate-950/90 border border-slate-800 text-slate-300 font-mono"
                                    >
                                      {it.description}
                                      {Number(it.quantity || 1) > 1 ? ` x${it.quantity}` : ""}
                                    </span>
                                  ))}
                                  {tx.invoiceItems.length > 4 && (
                                    <span className="text-[10px] text-slate-500 font-mono">
                                      +{tx.invoiceItems.length - 4} item lainnya
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                            {(() => {
                              const orderInfo = getTransactionOrderInfo(tx, ordersList, settings);
                              const hasMarketplaceFee = orderInfo.marketplaceFee > 0;
                              const invoiceDiscount = !isIncome
                                ? Math.max(0, Number(tx.discountAmount || 0))
                                : 0;
                              const invoiceOriginal = !isIncome
                                ? Number(tx.originalAmount || 0)
                                : 0;
                              const invoiceShipping = !isIncome
                                ? Math.max(0, Number(tx.shippingCost || 0))
                                : 0;
                              const invoiceOtherFee = !isIncome
                                ? Math.max(0, Number(tx.otherFee || 0))
                                : 0;
                              const invoiceDiscountPct =
                                invoiceOriginal > 0 && invoiceDiscount > 0
                                  ? ((invoiceDiscount / invoiceOriginal) * 100).toFixed(1)
                                  : "0";

                              return (
                                <div className="text-right flex flex-col items-end">
                                  <div className="flex items-center gap-2">
                                    {isIncome && orderInfo.originalPrice > tx.amount && (
                                      <span
                                        className="text-xs font-mono text-slate-500 line-through cursor-help"
                                        title={`Harga Orderan Awal: Rp ${Math.round(orderInfo.originalPrice).toLocaleString()}`}
                                      >
                                        Rp {Math.round(orderInfo.originalPrice).toLocaleString()}
                                      </span>
                                    )}
                                    {!isIncome && invoiceDiscount > 0 && invoiceOriginal > 0 && (
                                      <span
                                        className="text-xs font-mono text-slate-500 line-through cursor-help"
                                        title={`Total Harga Asli Barang: Rp ${Math.round(invoiceOriginal).toLocaleString()}`}
                                      >
                                        Rp {Math.round(invoiceOriginal).toLocaleString()}
                                      </span>
                                    )}
                                    <span
                                      className={`font-mono text-sm font-black ${
                                        isIncome ? "text-emerald-400" : "text-rose-400"
                                      }`}
                                      title={isIncome ? "Pendapatan Riil (Pencairan Kas)" : "Total Dibayar per Invoice"}
                                    >
                                      {isIncome ? "+" : "-"} Rp {Math.round(tx.amount).toLocaleString()}
                                    </span>
                                  </div>

                                  {!isIncome && invoiceDiscount > 0 && (
                                    <div
                                      className="flex items-center gap-1 mt-0.5 cursor-help"
                                      title={`Harga Asli Rp ${Math.round(invoiceOriginal).toLocaleString()} • Setelah Ongkir Rp ${Math.round(tx.subtotalAfterShipping ?? Math.max(0, tx.amount - invoiceShipping)).toLocaleString()}`}
                                    >
                                      <span className="text-[10px] font-mono font-bold text-emerald-400 bg-emerald-500/10 px-1.5 py-0.5 rounded border border-emerald-500/20 inline-flex items-center gap-1">
                                        <Tag className="w-2.5 h-2.5" />
                                        Hemat Rp {Math.round(invoiceDiscount).toLocaleString()} ({invoiceDiscountPct}%)
                                      </span>
                                    </div>
                                  )}

                                  {!isIncome && (invoiceShipping > 0 || invoiceOtherFee > 0 || invoiceOriginal > 0) && (
                                    <span className="text-[9px] font-mono text-slate-500 mt-0.5">
                                      Ongkir: Rp {Math.round(invoiceShipping).toLocaleString()}
                                      {invoiceOtherFee > 0
                                        ? ` • Asuransi/Lain: Rp ${Math.round(invoiceOtherFee).toLocaleString()}`
                                        : ""}
                                      {" • "}Brg: Rp{" "}
                                      {Math.round(
                                        tx.subtotalAfterShipping ??
                                          Math.max(0, tx.amount - invoiceShipping - invoiceOtherFee)
                                      ).toLocaleString()}
                                    </span>
                                  )}

                                  {hasMarketplaceFee ? (
                                    <div
                                      className="flex items-center gap-1 mt-0.5 cursor-help"
                                      title={`Selisih harga order awal (Rp ${Math.round(orderInfo.originalPrice).toLocaleString()}) dengan pendapatan riil (Rp ${Math.round(tx.amount).toLocaleString()})`}
                                    >
                                      <span className="text-[9px] font-bold text-slate-500 uppercase tracking-tight">
                                        Potongan Marketplace:
                                      </span>
                                      <span className="text-[10px] font-mono font-bold text-amber-400 bg-amber-500/10 px-1.5 py-0.5 rounded border border-amber-500/20">
                                        -Rp {Math.round(orderInfo.marketplaceFee).toLocaleString()} ({orderInfo.feePercent}%)
                                      </span>
                                    </div>
                                  ) : orderInfo.hasOrder && orderInfo.originalPrice > 0 ? (
                                    <span className="text-[9px] font-mono text-slate-500">
                                      Order Awal: Rp {Math.round(orderInfo.originalPrice).toLocaleString()}
                                    </span>
                                  ) : null}
                                </div>
                              );
                            })()}

                            <div className="opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity flex items-center gap-1.5">
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openEditModal(tx);
                                }}
                                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white"
                                title="Edit Transaksi"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDeleteTransaction(tx.id);
                                }}
                                className="p-1.5 rounded-lg bg-rose-950/40 hover:bg-rose-900/60 text-rose-400 hover:text-rose-200 border border-rose-800/40"
                                title="Hapus Transaksi"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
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
        )}
      </main>

      {/* Transaction Detail Modal */}
      {selectedTx && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-slate-900 border border-slate-800 w-full max-w-2xl rounded-3xl p-6 shadow-2xl max-h-[90vh] overflow-y-auto space-y-5 animate-in zoom-in-95 duration-200 text-slate-100">
            <div className="flex items-center justify-between border-b border-slate-800 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-slate-950 border border-slate-800 flex items-center justify-center">
                  {getCategoryInfo(selectedTx.category).icon}
                </div>
                <div>
                  <h3 className="font-black text-lg text-white">Detail Transaksi</h3>
                  <p className="text-[10px] text-slate-400 font-mono">
                    ID: {selectedTx.id.slice(0, 18)}...
                  </p>
                </div>
              </div>
              <button
                onClick={() => setSelectedTx(null)}
                className="w-8 h-8 rounded-full bg-slate-800 text-slate-400 hover:text-white flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              {/* Rincian Invoice, Ongkir & Penghematan Marketplace (untuk Pengeluaran Invoice) */}
              {selectedTx.type !== "income" &&
                ((Array.isArray(selectedTx.invoiceItems) &&
                  selectedTx.invoiceItems.length > 0) ||
                  Number(selectedTx.originalAmount || 0) > 0 ||
                  Number(selectedTx.discountAmount || 0) > 0) && (() => {
                  const invItems = Array.isArray(selectedTx.invoiceItems)
                    ? selectedTx.invoiceItems
                    : [];
                  const origAmt = Number(
                    selectedTx.originalAmount ?? selectedTx.amount ?? 0
                  );
                  const shipCost = Math.max(0, Number(selectedTx.shippingCost || 0));
                  const otherFeeAmt = Math.max(0, Number(selectedTx.otherFee || 0));
                  const afterShip = Number(
                    selectedTx.subtotalAfterShipping ??
                      Math.max(0, selectedTx.amount - shipCost - otherFeeAmt)
                  );
                  const discAmt = Math.max(0, Number(selectedTx.discountAmount || 0));
                  const discPct =
                    origAmt > 0 && discAmt > 0
                      ? ((discAmt / origAmt) * 100).toFixed(1)
                      : "0.0";

                  return (
                    <div className="bg-slate-950 p-4 rounded-2xl border border-emerald-500/30 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2">
                        <div className="flex items-center gap-2 text-xs font-bold text-emerald-400">
                          <Tag className="w-4 h-4" />
                          <span>Rincian Invoice, Ongkir &amp; Penghematan Marketplace</span>
                        </div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {selectedTx.marketplaceSource && (
                            <span className="text-[10px] font-bold bg-indigo-500/15 text-indigo-300 px-2 py-0.5 rounded border border-indigo-500/30">
                              {getMarketplaceSourceLabel(selectedTx.marketplaceSource)}
                            </span>
                          )}
                          {selectedTx.storeName && (
                            <span className="text-[10px] font-bold bg-sky-500/15 text-sky-300 px-2 py-0.5 rounded border border-sky-500/30">
                              Toko: {selectedTx.storeName}
                            </span>
                          )}
                          {selectedTx.invoiceNumber && (
                            <span className="text-[10px] font-mono font-bold bg-slate-900 text-slate-300 px-2 py-0.5 rounded border border-slate-800">
                              {selectedTx.invoiceNumber}
                            </span>
                          )}
                        </div>
                      </div>

                      {invItems.length > 0 && (
                        <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                          {invItems.map((it: any, i: number) => {
                            const itCatInfo = getCategoryInfo(it.category);
                            const itOrig = Number(
                              it.originalTotal ?? Number(it.unitPrice || 0) * Number(it.quantity || 1)
                            );
                            const itDisc = Math.max(0, Number(it.discountShare || 0));
                            const itNet = Math.max(0, Number(it.netTotal ?? itOrig - itDisc));

                            return (
                              <div
                                key={it.id || i}
                                className="p-2.5 rounded-xl bg-slate-900/90 border border-slate-800 space-y-1"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-2 min-w-0">
                                    <span className="text-[10px] font-mono text-slate-500">
                                      #{i + 1}
                                    </span>
                                    <span className="font-bold text-white truncate">
                                      {it.description}
                                    </span>
                                    <span
                                      className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full border shrink-0 ${itCatInfo.colorClass}`}
                                    >
                                      {itCatInfo.label}
                                    </span>
                                  </div>
                                  <span className="font-mono font-bold text-slate-200 shrink-0">
                                    Rp {Math.round(itOrig).toLocaleString()}
                                  </span>
                                </div>

                                <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-slate-400">
                                  <span>
                                    {it.quantity || 1} x Rp{" "}
                                    {Math.round(Number(it.unitPrice || 0)).toLocaleString()}{" "}
                                    <span className="text-sky-400">
                                      (Harga Stok: Rp{" "}
                                      {Math.round(Number(it.unitPrice || 0)).toLocaleString()})
                                    </span>
                                  </span>
                                  {itDisc > 0 && (
                                    <span className="text-emerald-400 font-bold">
                                      Diskon rata: -Rp {Math.round(itDisc).toLocaleString()} → Netto Rp{" "}
                                      {Math.round(itNet).toLocaleString()}
                                    </span>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      <div className="space-y-1.5 text-xs border-t border-slate-800/80 pt-2 font-mono">
                        <div className="flex justify-between items-center">
                          <span className="text-slate-400">Total Harga Asli Barang:</span>
                          <span className="font-bold text-white">
                            Rp {Math.round(origAmt).toLocaleString()}
                          </span>
                        </div>
                        <div className="flex justify-between items-center">
                          <span className="text-slate-400 flex items-center gap-1">
                            <Truck className="w-3 h-3 text-amber-400" />
                            Ongkir Invoice:
                          </span>
                          <span className="font-bold text-amber-300">
                            Rp {Math.round(shipCost).toLocaleString()}
                          </span>
                        </div>
                        <div className="flex justify-between items-center">
                          <span className="text-slate-400">
                            Biaya Lainnya (Asuransi / Proteksi Produk):
                          </span>
                          <span className="font-bold text-amber-200">
                            Rp {Math.round(otherFeeAmt).toLocaleString()}
                          </span>
                        </div>
                        <div className="flex justify-between items-center">
                          <span className="text-slate-400">
                            Harga Barang Setelah Ongkir &amp; Biaya Lain:
                          </span>
                          <span className="font-bold text-sky-300">
                            Rp {Math.round(afterShip).toLocaleString()}
                          </span>
                        </div>
                        <div className="flex justify-between items-center">
                          <span className="text-slate-300 font-bold">Total Dibayar (Termasuk Ongkir):</span>
                          <span className="font-black text-rose-400 text-sm">
                            - Rp {Math.round(selectedTx.amount).toLocaleString()}
                          </span>
                        </div>
                        <div className="flex justify-between items-center border-t border-emerald-500/30 pt-1.5">
                          <span className="text-emerald-400 font-bold">Total Penghematan (Diskon):</span>
                          <span className="font-black text-emerald-300 bg-emerald-500/15 px-2 py-0.5 rounded border border-emerald-500/30">
                            {discAmt > 0
                              ? `Hemat Rp ${Math.round(discAmt).toLocaleString()} (${discPct}%)`
                              : "Rp 0"}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })()}

              {/* Rincian Pesanan & Biaya Marketplace jika ada */}
              {(() => {
                const sOrderInfo = getTransactionOrderInfo(selectedTx, ordersList, settings);
                if (!sOrderInfo.hasOrder && !sOrderInfo.isMarketplace && sOrderInfo.originalPrice <= selectedTx.amount) return null;
                return (
                  <div className="bg-slate-950 p-4 rounded-2xl border border-amber-500/30 space-y-2.5">
                    <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                      <div className="flex items-center gap-2 text-xs font-bold text-amber-400">
                        <Store className="w-4 h-4" />
                        <span>Rincian Pesanan &amp; Potongan Marketplace</span>
                      </div>
                      {sOrderInfo.orderNumber && (
                        <span className="text-[10px] font-mono font-bold bg-slate-900 text-sky-400 px-2 py-0.5 rounded border border-slate-800">
                          {sOrderInfo.orderNumber}
                        </span>
                      )}
                    </div>

                    <div className="space-y-1.5 text-xs">
                      <div className="flex justify-between items-center">
                        <span className="text-slate-400">Harga Order Awal:</span>
                        <span className="font-mono font-bold text-white text-sm">
                          Rp {Math.round(sOrderInfo.originalPrice).toLocaleString()}
                        </span>
                      </div>

                      <div className="flex justify-between items-center">
                        <span className="text-slate-400">Potongan Biaya Marketplace (Selisih):</span>
                        <span className="font-mono font-bold text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20">
                          - Rp {Math.round(sOrderInfo.marketplaceFee).toLocaleString()} ({sOrderInfo.feePercent}%)
                        </span>
                      </div>

                      <div className="flex justify-between items-center border-t border-slate-800/80 pt-1.5">
                        <span className="text-emerald-400 font-bold">Pendapatan Riil (Net Pencairan):</span>
                        <span className="font-mono font-black text-emerald-400 text-base">
                          + Rp {Math.round(selectedTx.amount).toLocaleString()}
                        </span>
                      </div>

                      {sOrderInfo.clientName && (
                        <div className="flex justify-between items-center text-[11px] text-slate-400 pt-1 border-t border-slate-900">
                          <span>Pemesan / Klien:</span>
                          <span className="font-bold text-slate-300">{sOrderInfo.clientName}</span>
                        </div>
                      )}

                      {sOrderInfo.modelName && (
                        <div className="flex justify-between items-center text-[11px] text-slate-400">
                          <span>Model 3D:</span>
                          <span className="font-bold text-slate-300">{sOrderInfo.modelName}</span>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()}

              <div className="bg-slate-950 p-4 rounded-2xl border border-slate-800 space-y-2">
                <div className="flex justify-between items-center">
                  <span className="text-slate-400">Deskripsi:</span>
                  <span className="font-bold text-white text-right">{selectedTx.description}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-400">Tipe Transaksi:</span>
                  <span
                    className={`font-bold px-2 py-0.5 rounded-full ${
                      selectedTx.type === "income"
                        ? "bg-emerald-500/20 text-emerald-400"
                        : "bg-rose-500/20 text-rose-400"
                    }`}
                  >
                    {selectedTx.type === "income" ? "Pemasukan (Inflow)" : "Pengeluaran (Outflow)"}
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-400">Kategori:</span>
                  <span className="font-bold text-white capitalize">{selectedTx.category}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-400">
                    {selectedTx.type === "income" ? "Pendapatan Riil (Kas Masuk):" : "Nominal Pengeluaran:"}
                  </span>
                  <span
                    className={`font-black font-mono text-base ${
                      selectedTx.type === "income" ? "text-emerald-400" : "text-rose-400"
                    }`}
                  >
                    Rp {Math.round(selectedTx.amount).toLocaleString()}
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-400">Jumlah (Qty):</span>
                  <span className="font-mono text-white">{selectedTx.quantity || 1}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-400">Tanggal Transaksi:</span>
                  <span className="font-mono text-white">
                    {new Date(selectedTx.date).toLocaleString("id-ID")}
                  </span>
                </div>
                {selectedTx.materialType && (
                  <div className="flex justify-between items-center">
                    <span className="text-slate-400">Material Filament:</span>
                    <span className="font-bold text-amber-400">{selectedTx.materialType}</span>
                  </div>
                )}
                {selectedTx.printerId && (
                  <div className="flex justify-between items-center">
                    <span className="text-slate-400">Printer Terkait:</span>
                    <span className="font-bold text-rose-400">
                      {printersList.find((p) => p.id === selectedTx.printerId)?.name || "Printer 3D"}
                    </span>
                  </div>
                )}
                {selectedTx.partCategory && (
                  <div className="flex justify-between items-center">
                    <span className="text-slate-400">Kelompok Suku Cadang:</span>
                    <span className="font-mono text-slate-200 capitalize">
                      {selectedTx.partCategory.replace("_", " ")}
                    </span>
                  </div>
                )}
                {selectedTx.colorHex && (
                  <div className="flex justify-between items-center">
                    <span className="text-slate-400">Warna Hex:</span>
                    <div className="flex items-center gap-1.5">
                      <span
                        className="w-3.5 h-3.5 rounded-full border border-white/20 inline-block shadow-sm"
                        style={{ backgroundColor: selectedTx.colorHex }}
                      />
                      <span className="font-mono text-slate-300">{selectedTx.colorHex}</span>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                onClick={() => handleDeleteTransaction(selectedTx.id)}
                disabled={isDeleting}
                className="px-4 py-2.5 rounded-xl bg-rose-950/60 hover:bg-rose-900 border border-rose-800 text-rose-300 text-xs font-bold transition-all flex items-center gap-2"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{isDeleting ? "Menghapus..." : "Hapus Transaksi"}</span>
              </button>
              <button
                onClick={() => openEditModal(selectedTx)}
                className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold shadow-lg shadow-rose-600/30 transition-all flex items-center gap-2"
              >
                <Edit2 className="w-3.5 h-3.5" />
                <span>Edit Transaksi</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Transaction Modal */}
      {showAddModal && (() => {
        const isEditingInvoice = Boolean(
          editingTx && Array.isArray(editingTx.invoiceItems) && editingTx.invoiceItems.length > 0
        );
        const isInvoiceMode =
          (!editingTx && formData.transactionType !== "income") || isEditingInvoice;

        return (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className={`bg-slate-900 border border-slate-800 w-full ${isInvoiceMode ? "max-w-3xl" : "max-w-xl"} rounded-3xl p-6 shadow-2xl max-h-[90vh] overflow-y-auto space-y-5 animate-in zoom-in-95 duration-200 text-slate-100`}>
            <div className="flex items-center justify-between border-b border-slate-800 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-rose-600/20 text-rose-400 border border-rose-500/30 flex items-center justify-center">
                  <Plus className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-black text-lg text-white">
                    {editingTx ? "Edit Catatan Transaksi" : "Tambah Transaksi Baru"}
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Form pencatatan kas terintegrasi format GooFlow
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowAddModal(false)}
                className="w-8 h-8 rounded-full bg-slate-800 text-slate-400 hover:text-white flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitTransaction} className="space-y-4">
              {/* Type Switcher */}
              <div>
                <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-1.5">
                  Tipe Transaksi
                </label>
                <div className="grid grid-cols-3 gap-2 bg-slate-950 p-1 rounded-2xl border border-slate-800">
                  <button
                    type="button"
                    disabled={isEditingInvoice}
                    onClick={() => {
                      setFormData((prev) => ({
                        ...prev,
                        transactionType: "expense",
                        category: "filament",
                      }));
                    }}
                    className={`py-2 text-xs font-bold rounded-xl transition-all ${
                      formData.transactionType === "expense"
                        ? "bg-rose-600 text-white shadow-md"
                        : "text-slate-400 hover:text-white"
                    } ${isEditingInvoice ? "opacity-60 cursor-not-allowed" : ""}`}
                  >
                    Pengeluaran Invoice
                  </button>
                  <button
                    type="button"
                    disabled={isEditingInvoice}
                    onClick={() => {
                      setFormData((prev) => ({
                        ...prev,
                        transactionType: "income",
                        category: "tokopedia",
                      }));
                    }}
                    className={`py-2 text-xs font-bold rounded-xl transition-all ${
                      formData.transactionType === "income"
                        ? "bg-emerald-600 text-white shadow-md"
                        : "text-slate-400 hover:text-white"
                    } ${isEditingInvoice ? "opacity-60 cursor-not-allowed" : ""}`}
                  >
                    Pemasukan
                  </button>
                  <button
                    type="button"
                    disabled={isEditingInvoice}
                    onClick={() => {
                      setFormData((prev) => ({
                        ...prev,
                        transactionType: "restock",
                        category: "filament",
                      }));
                      setInvoiceItems((prev) =>
                        prev.length === 1 && prev[0] && !prev[0].unitPriceInput
                          ? [createEmptyInvoiceItem("filament", printersList[0]?.id || "")]
                          : prev
                      );
                    }}
                    className={`py-2 text-xs font-bold rounded-xl transition-all ${
                      formData.transactionType === "restock"
                        ? "bg-amber-600 text-white shadow-md"
                        : "text-slate-400 hover:text-white"
                    } ${isEditingInvoice ? "opacity-60 cursor-not-allowed" : ""}`}
                  >
                    Restock Filament
                  </button>
                </div>
              </div>

              {isInvoiceMode ? (
                <div className="space-y-4">
                  {/* Header Invoice: Marketplace Source, Store Name, Invoice Number, Date, Optional Title */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-slate-950/70 p-3.5 rounded-2xl border border-slate-800">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">
                        Sumber / Marketplace
                      </label>
                      <select
                        value={invoiceMeta.marketplaceSource}
                        onChange={(e) =>
                          setInvoiceMeta((prev) => ({
                            ...prev,
                            marketplaceSource: e.target.value,
                          }))
                        }
                        className="w-full px-3 py-2 text-xs rounded-xl bg-slate-900 border border-slate-800 text-white focus:outline-none focus:ring-2 focus:ring-rose-500"
                      >
                        {MARKETPLACE_SOURCES.map((src) => (
                          <option key={src.value} value={src.value}>
                            {src.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">
                        Nama Toko
                      </label>
                      <input
                        type="text"
                        placeholder="Contoh: eSUN Official Store"
                        value={invoiceMeta.storeName}
                        onChange={(e) =>
                          setInvoiceMeta((prev) => ({
                            ...prev,
                            storeName: e.target.value,
                          }))
                        }
                        className="w-full px-3 py-2 text-xs rounded-xl bg-slate-900 border border-slate-800 text-white focus:outline-none focus:ring-2 focus:ring-rose-500"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">
                        No. Invoice (Opsional)
                      </label>
                      <input
                        type="text"
                        placeholder="INV/2026/..."
                        value={invoiceMeta.invoiceNumber}
                        onChange={(e) =>
                          setInvoiceMeta((prev) => ({
                            ...prev,
                            invoiceNumber: e.target.value,
                          }))
                        }
                        className="w-full px-3 py-2 text-xs font-mono rounded-xl bg-slate-900 border border-slate-800 text-white focus:outline-none focus:ring-2 focus:ring-rose-500"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">
                        Tanggal Transaksi <span className="text-rose-400">*</span>
                      </label>
                      <input
                        type="date"
                        required
                        value={formData.date}
                        onChange={(e) =>
                          setFormData((prev) => ({ ...prev, date: e.target.value }))
                        }
                        className="w-full px-3 py-2 text-xs font-mono rounded-xl bg-slate-900 border border-slate-800 text-white focus:outline-none focus:ring-2 focus:ring-rose-500"
                      />
                    </div>

                    <div className="sm:col-span-2 lg:col-span-4">
                      <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">
                        Catatan / Nama Invoice (Opsional — otomatis dirangkum dari item jika kosong)
                      </label>
                      <input
                        type="text"
                        placeholder="Contoh: Belanja Filament + Magnet + Kardus Shopee 12.12"
                        value={formData.description}
                        onChange={(e) =>
                          setFormData((prev) => ({
                            ...prev,
                            description: e.target.value,
                          }))
                        }
                        className="w-full px-3 py-2 text-xs rounded-xl bg-slate-900 border border-slate-800 text-white focus:outline-none focus:ring-2 focus:ring-rose-500"
                      />
                    </div>
                  </div>

                  <InvoiceItemsEditor
                    items={invoiceItems}
                    onChangeItems={setInvoiceItems}
                    shippingCostInput={invoiceMeta.shippingCost}
                    onChangeShippingCost={(val) =>
                      setInvoiceMeta((prev) => ({ ...prev, shippingCost: val }))
                    }
                    otherFeeInput={invoiceMeta.otherFee}
                    onChangeOtherFee={(val) =>
                      setInvoiceMeta((prev) => ({ ...prev, otherFee: val }))
                    }
                    totalPaidInput={invoiceMeta.totalPaid}
                    onChangeTotalPaid={(val) =>
                      setInvoiceMeta((prev) => ({ ...prev, totalPaid: val }))
                    }
                    printersList={printersList}
                    existingFilamentGroups={existingFilamentGroups}
                    inventorySpools={inventorySpools}
                    assetStock={assetStock}
                    storeName={invoiceMeta.storeName}
                    allAvailableBrands={allAvailableBrands}
                    allColors={allColors}
                    defaultCategoryForNew={
                      formData.transactionType === "restock"
                        ? "filament"
                        : "component_part"
                    }
                  />
                </div>
              ) : (
                <>
              {/* Category Selector */}
              <div>
                <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-1.5">
                  Kategori
                </label>
                <select
                  value={formData.category === "parts" ? "printer_part" : formData.category}
                  onChange={(e) => {
                    const nextCat = e.target.value;
                    setFormData((prev) => ({
                      ...prev,
                      category: nextCat,
                      partCategory:
                        nextCat === "printer_part"
                          ? PRINTER_PART_CATEGORIES.some((c) => c.value === prev.partCategory)
                            ? prev.partCategory
                            : "nozzle"
                          : nextCat === "component_part"
                          ? COMPONENT_PART_CATEGORIES.some((c) => c.value === prev.partCategory)
                            ? prev.partCategory
                            : "Magnet"
                          : nextCat === "packaging"
                          ? PACKAGING_CATEGORIES.some((c) => c.value === prev.partCategory)
                            ? prev.partCategory
                            : "cardboard"
                          : prev.partCategory,
                    }));
                  }}
                  className="w-full px-3.5 py-2.5 text-xs rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:ring-2 focus:ring-rose-500"
                >
                  {formData.transactionType === "income" ? (
                    <>
                      <option value="tokopedia">Tokopedia</option>
                      <option value="shopee">Shopee</option>
                      <option value="direct">Direct Sale (Penjualan Langsung)</option>
                      <option value="other">Pemasukan Lainnya</option>
                    </>
                  ) : (
                    <>
                      <option value="filament">Filament &amp; Bahan Cetak</option>
                      <option value="printer">Printer 3D &amp; Equipment</option>
                      <option value="printer_part">3D Printer Part (Nozzle, Bed Plate, Hotend, Belt)</option>
                      <option value="component_part">Part Komponen Produk (Magnet, Gantungan, Baut)</option>
                      <option value="packaging">Kemasan (Cardboard, Bubblewrap, Mail Wrap)</option>
                      <option value="production_stuff">Perlengkapan Produksi</option>
                      <option value="tools">Alat &amp; Perkakas</option>
                      <option value="other">Pengeluaran Lainnya</option>
                    </>
                  )}
                </select>
              </div>

              {/* Linked Order Picker (for income transactions) */}
              {formData.transactionType === "income" && (
                <div className="bg-slate-950/80 p-3.5 rounded-2xl border border-slate-800 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                      <ShoppingBag className="w-3.5 h-3.5 text-rose-400" />
                      Tautkan ke Pesanan (Opsional)
                    </label>
                    <span className="text-[10px] text-slate-500 font-mono">
                      Auto-hitung fee &amp; pendapatan riil
                    </span>
                  </div>

                  <select
                    value={formData.orderId || ""}
                    onChange={(e) => {
                      const oId = e.target.value;
                      const selOrder = ordersList.find((o) => o.id === oId);
                      if (selOrder) {
                        const isMarketplace =
                          selOrder.source === "tokopedia" || selOrder.source === "shopee";
                        const feePercent = isMarketplace
                          ? (settings?.defaultMarketplaceFeePercent ?? 7)
                          : 0;
                        const feeAmount = Math.round(Number(selOrder.price || 0) * (feePercent / 100));
                        const netIncome = Math.max(0, Number(selOrder.price || 0) - feeAmount);

                        setFormData((prev) => ({
                          ...prev,
                          orderId: selOrder.id,
                          category: selOrder.source || prev.category || "tokopedia",
                          description: `Income from Order #${selOrder.orderNumber} (${selOrder.modelName})`,
                          amount: String(netIncome),
                        }));
                      } else {
                        setFormData((prev) => ({ ...prev, orderId: "" }));
                      }
                    }}
                    className="w-full px-3.5 py-2.5 text-xs rounded-xl bg-slate-900 border border-slate-800 text-white focus:outline-none focus:ring-2 focus:ring-rose-500"
                  >
                    <option value="">-- Tanpa Tautan Pesanan (Input Manual) --</option>
                    {ordersList.map((ord) => (
                      <option key={ord.id} value={ord.id}>
                        #{ord.orderNumber} - {ord.modelName} ({ord.clientName}) • Rp {Math.round(ord.price || 0).toLocaleString()} [{ord.source}]
                      </option>
                    ))}
                  </select>

                  {formData.orderId && (() => {
                    const sel = ordersList.find((x) => x.id === formData.orderId);
                    if (!sel) return null;
                    const origPrice = Number(sel.price || 0);
                    const netIncome = Number(formData.amount || 0);
                    const selisihFee = Math.max(0, origPrice - netIncome);
                    const feePct = origPrice > 0 ? ((selisihFee / origPrice) * 100).toFixed(1) : 0;
                    return (
                      <div className="p-3 bg-slate-900 rounded-xl border border-slate-800 text-xs font-mono space-y-1.5">
                        <div className="flex justify-between items-center text-slate-400">
                          <span>Harga Order Awal:</span>
                          <span className="font-bold text-white">Rp {origPrice.toLocaleString()}</span>
                        </div>
                        <div className="flex justify-between items-center text-amber-400">
                          <span>Potongan Biaya Marketplace (Selisih):</span>
                          <span className="font-bold bg-amber-500/10 px-1.5 py-0.5 rounded border border-amber-500/20">
                            -Rp {selisihFee.toLocaleString()} ({feePct}%)
                          </span>
                        </div>
                        <div className="flex justify-between items-center text-emerald-400 border-t border-slate-800/80 pt-1.5">
                          <span className="font-bold">Pendapatan Riil (Net Pencairan):</span>
                          <span className="font-bold text-sm">+Rp {netIncome.toLocaleString()}</span>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              )}

              {/* Specialized Filament Fields */}
              {(formData.category === "filament" || formData.transactionType === "restock") && (() => {
                const matchGrp = existingFilamentGroups.find(
                  (g) =>
                    g.brand.toLowerCase() === (formData.brand || "").toLowerCase().trim() &&
                    g.materialType.toLowerCase() === (formData.materialType || "").toLowerCase().trim() &&
                    g.color.toLowerCase() === (formData.color || "").toLowerCase().trim()
                );
                const detectedSeq = matchGrp ? matchGrp.nextSeq : 1;
                const detectedSku = formData.brand && formData.color
                  ? generateSpoolSku(formData.brand, formData.materialType, formData.color, detectedSeq)
                  : "";

                return (
                  <div className="bg-slate-950/80 p-4 rounded-2xl border border-amber-500/30 space-y-3.5">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-amber-400">
                        <Layers className="w-3.5 h-3.5" />
                        <span>Spesifikasi Filament &amp; Registrasi Spul</span>
                      </div>
                      <span className="text-[10px] text-slate-400 font-mono">
                        Auto-sync ke Inventaris
                      </span>
                    </div>

                    {/* Quick Pick: Existing Filament Groups */}
                    {existingFilamentGroups.length > 0 && !editingTx && (
                      <div className="p-2.5 rounded-xl bg-slate-900 border border-slate-800 space-y-1.5">
                        <label className="block text-[10px] font-bold text-amber-300 uppercase tracking-wider">
                          Pilih dari Kelompok Spul Terdaftar (Restock Spul Seri Berikutnya)
                        </label>
                        <select
                          onChange={(e) => {
                            const val = e.target.value;
                            if (!val) return;
                            const grp = existingFilamentGroups.find((g) => g.key === val);
                            if (grp) {
                              setFormData((prev) => ({
                                ...prev,
                                brand: grp.brand,
                                materialType: grp.materialType,
                                color: grp.color,
                                colorHex: grp.colorHex || "#3b82f6",
                              }));
                            }
                          }}
                          defaultValue=""
                          className="w-full px-2.5 py-1.5 text-xs rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:border-amber-500"
                        >
                          <option value="">-- Buat Kelompok Baru / Input Bebas --</option>
                          {existingFilamentGroups.map((grp) => (
                            <option key={grp.key} value={grp.key}>
                              {grp.brand} {grp.materialType} • {grp.color} ({grp.spoolCount} Spul → Seri #{grp.nextSeq}: {grp.nextSku})
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[10px] text-slate-400 font-bold mb-1">
                          Brand / Merk Filamen
                        </label>
                        <div className="flex items-center gap-2">
                          {formData.brand ? (
                            <FilamentBrandLogo brand={formData.brand} size="sm" />
                          ) : null}
                          <input
                            type="text"
                            list="filament-brands-list"
                            placeholder="eSUN, Sunlu, Bambu Lab, KREAfil..."
                            value={formData.brand}
                            onChange={(e) =>
                              setFormData((prev) => ({ ...prev, brand: e.target.value }))
                            }
                            className="w-full px-3 py-2 text-xs rounded-xl bg-slate-900 border border-slate-800 text-white focus:outline-none focus:border-amber-500"
                          />
                        </div>
                        <datalist id="filament-brands-list">
                          {allAvailableBrands.map((b) => (
                            <option key={b} value={b} />
                          ))}
                        </datalist>

                        {/* Quick Common Brands Buttons */}
                        <div className="flex flex-wrap gap-1 mt-1.5">
                          {["eSUN", "Sunlu", "Bambu Lab", "Polymaker", "KREAfil", "Prusament", "Creality", "Elegoo", "Kingroon"].map((b) => (
                            <button
                              key={b}
                              type="button"
                              onClick={() => setFormData((prev) => ({ ...prev, brand: b }))}
                              className={`px-2 py-0.5 rounded text-[9px] font-semibold border transition-all ${
                                formData.brand.toLowerCase() === b.toLowerCase()
                                  ? "bg-amber-500/20 text-amber-300 border-amber-500/40"
                                  : "bg-slate-900 text-slate-400 border-slate-800 hover:text-white"
                              }`}
                            >
                              {b}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <label className="block text-[10px] text-slate-400 font-bold mb-1">
                          Material
                        </label>
                        <select
                          value={formData.materialType}
                          onChange={(e) =>
                            setFormData((prev) => ({ ...prev, materialType: e.target.value }))
                          }
                          className="w-full px-3 py-2 text-xs rounded-xl bg-slate-900 border border-slate-800 text-white focus:outline-none focus:border-amber-500"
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
                    </div>

                    {/* Quick Common Colors Swatches (English names) */}
                    <div className="space-y-1.5 pt-1">
                      <div className="flex items-center justify-between">
                        <label className="block text-[10px] text-slate-400 font-bold">
                          Pilihan Cepat Warna Filamen (Bahasa Inggris)
                        </label>
                        <span className="text-[9px] text-slate-500 font-mono">
                          Klik untuk isi nama &amp; warna hex
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5 p-2 bg-slate-900/60 rounded-xl border border-slate-800/80 max-h-24 overflow-y-auto">
                        {allColors.map((c) => {
                          const isSelected =
                            formData.color.toLowerCase() === c.name.toLowerCase();
                          return (
                            <button
                              key={c.name}
                              type="button"
                              onClick={() => {
                                setFormData((prev) => ({
                                  ...prev,
                                  color: c.name, // Strictly English as required
                                  colorHex: c.hex,
                                }));
                              }}
                              className={`px-2 py-1 rounded-lg text-[10px] font-bold flex items-center gap-1.5 border transition-all ${
                                isSelected
                                  ? "bg-amber-500/20 text-amber-200 border-amber-500/50 shadow-sm"
                                  : "bg-slate-950 text-slate-300 border-slate-800 hover:border-slate-700"
                              }`}
                              title={`${c.name} (${c.hex})`}
                            >
                              <span
                                className="w-3 h-3 rounded-full border border-white/30 shrink-0"
                                style={{ backgroundColor: c.hex }}
                              />
                              <span>{c.name}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[10px] text-slate-400 font-bold mb-1">
                          Nama Warna (Bahasa Inggris)
                        </label>
                        <input
                          type="text"
                          placeholder="Contoh: Black, Jade White, Grey"
                          value={formData.color}
                          onChange={(e) =>
                            setFormData((prev) => ({ ...prev, color: e.target.value }))
                          }
                          className="w-full px-3 py-2 text-xs rounded-xl bg-slate-900 border border-slate-800 text-white focus:outline-none focus:border-amber-500"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-slate-400 font-bold mb-1">
                          Color Hex
                        </label>
                        <div className="flex items-center gap-2">
                          <input
                            type="color"
                            value={formData.colorHex}
                            onChange={(e) =>
                              setFormData((prev) => ({ ...prev, colorHex: e.target.value }))
                            }
                            className="w-8 h-8 rounded-lg cursor-pointer bg-transparent border-0 p-0"
                          />
                          <input
                            type="text"
                            value={formData.colorHex}
                            onChange={(e) =>
                              setFormData((prev) => ({ ...prev, colorHex: e.target.value }))
                            }
                            className="flex-1 px-3 py-2 text-xs rounded-xl bg-slate-900 border border-slate-800 font-mono text-white focus:outline-none"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Sequential SKU Detection Preview Badge */}
                    {formData.brand && formData.color && (
                      <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 font-mono">
                        <div className="flex items-center gap-2 min-w-0">
                          <FilamentBrandLogo brand={formData.brand} size="sm" />
                          <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                          <span className="truncate">
                            Seri <strong>#{String(detectedSeq).padStart(3, "0")}</strong> • SKU Baru:{" "}
                            <strong className="text-white underline">{detectedSku}</strong>
                          </span>
                        </div>
                        <span className="text-[10px] text-amber-400/90 font-sans shrink-0">
                          {matchGrp ? `(Menambah ke kelompok ${matchGrp.spoolCount} spul)` : "(Kelompok baru seri #001)"}
                        </span>
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Specialized Printer Fields */}
              {formData.category === "printer" && (
                <div className="bg-slate-950/80 p-4 rounded-2xl border border-purple-500/30 space-y-3">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-purple-400">
                    <Printer className="w-3.5 h-3.5" />
                    <span>Spesifikasi Printer 3D</span>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[10px] text-slate-400 font-bold mb-1">
                        Brand / Pabrikan
                      </label>
                      <input
                        type="text"
                        placeholder="Bambulab / Creality"
                        value={formData.brand}
                        onChange={(e) =>
                          setFormData((prev) => ({ ...prev, brand: e.target.value }))
                        }
                        className="w-full px-3 py-2 text-xs rounded-xl bg-slate-900 border border-slate-800 text-white focus:outline-none focus:border-purple-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-400 font-bold mb-1">
                        Model Printer
                      </label>
                      <input
                        type="text"
                        placeholder="A1 mini / HI COMBO"
                        value={formData.model}
                        onChange={(e) =>
                          setFormData((prev) => ({ ...prev, model: e.target.value }))
                        }
                        className="w-full px-3 py-2 text-xs rounded-xl bg-slate-900 border border-slate-800 text-white focus:outline-none focus:border-purple-500"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Specialized 3D Printer Part Fields */}
              {(formData.category === "printer_part" || formData.category === "parts") && (
                <div className="bg-slate-950/80 p-4 rounded-2xl border border-violet-500/40 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-violet-300">
                      <Cpu className="w-3.5 h-3.5" />
                      <span>Spesifikasi 3D Printer Part (Wajib Pilih Mesin)</span>
                    </div>
                    <span className="text-[10px] font-mono text-violet-300 bg-violet-500/20 px-2 py-0.5 rounded border border-violet-500/30">
                      Sinkron ke Fleet &amp; Inventori
                    </span>
                  </div>

                  <div>
                    <label className="block text-[10px] text-slate-300 font-bold mb-1">
                      Bagian Printer Mana? <span className="text-rose-400">*</span>
                    </label>
                    <select
                      value={formData.printerId}
                      onChange={(e) =>
                        setFormData((prev) => ({ ...prev, printerId: e.target.value }))
                      }
                      required
                      className="w-full px-3 py-2 text-xs rounded-xl bg-slate-900 border border-slate-700 text-white focus:outline-none focus:ring-2 focus:ring-violet-500"
                    >
                      <option value="">-- Pilih Mesin Printer Terkait --</option>
                      {printersList.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.model})
                        </option>
                      ))}
                    </select>
                    <p className="text-[10px] text-slate-400 mt-1">
                      3D Printer Part ini akan masuk ke inventaris armada printer &amp; kategori 3D Printer Part.
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[10px] text-slate-300 font-bold mb-1">
                        Jenis 3D Printer Part <span className="text-rose-400">*</span>
                      </label>
                      <select
                        value={formData.partCategory}
                        onChange={(e) =>
                          setFormData((prev) => ({ ...prev, partCategory: e.target.value }))
                        }
                        className="w-full px-3 py-2 text-xs rounded-xl bg-slate-900 border border-slate-700 text-white focus:outline-none focus:border-violet-500"
                      >
                        {PRINTER_PART_CATEGORIES.map((cat) => (
                          <option key={cat.value} value={cat.value}>
                            {cat.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-300 font-bold mb-1">
                        Status Penggunaan
                      </label>
                      <select
                        value={formData.condition}
                        onChange={(e) =>
                          setFormData((prev) => ({ ...prev, condition: e.target.value }))
                        }
                        className="w-full px-3 py-2 text-xs rounded-xl bg-slate-900 border border-slate-700 text-white focus:outline-none focus:border-violet-500"
                      >
                        <option value="new">Baru (Stok Cadangan)</option>
                        <option value="in_use">Langsung Terpasang</option>
                        <option value="backup">Backup Darurat</option>
                      </select>
                    </div>
                  </div>
                </div>
              )}

              {/* Specialized Component Part (Produk) Fields */}
              {formData.category === "component_part" && (
                <div className="bg-slate-950/80 p-4 rounded-2xl border border-cyan-500/40 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-cyan-300">
                      <Box className="w-3.5 h-3.5" />
                      <span>Spesifikasi Part Komponen Produk</span>
                    </div>
                    <span className="text-[10px] font-mono text-cyan-300 bg-cyan-500/20 px-2 py-0.5 rounded border border-cyan-500/30">
                      Sinkron ke Stok Katalog &amp; Order
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[10px] text-slate-300 font-bold mb-1">
                        Jenis Part Komponen <span className="text-rose-400">*</span>
                      </label>
                      <select
                        value={formData.partCategory}
                        onChange={(e) =>
                          setFormData((prev) => ({ ...prev, partCategory: e.target.value }))
                        }
                        className="w-full px-3 py-2 text-xs rounded-xl bg-slate-900 border border-slate-700 text-white focus:outline-none focus:border-cyan-500"
                      >
                        {COMPONENT_PART_CATEGORIES.map((cat) => (
                          <option key={cat.value} value={cat.value}>
                            {cat.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-300 font-bold mb-1">
                        Ukuran / Spesifikasi
                      </label>
                      <input
                        type="text"
                        placeholder="Misal: 5x2mm, N52, 25mm"
                        value={formData.size}
                        onChange={(e) =>
                          setFormData((prev) => ({ ...prev, size: e.target.value }))
                        }
                        className="w-full px-3 py-2 text-xs rounded-xl bg-slate-900 border border-slate-700 text-white focus:outline-none focus:border-cyan-500"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Specialized Packaging Fields */}
              {formData.category === "packaging" && (
                <div className="bg-slate-950/80 p-4 rounded-2xl border border-amber-500/40 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-amber-300">
                      <Package className="w-3.5 h-3.5" />
                      <span>Spesifikasi Kemasan Pengiriman</span>
                    </div>
                    <span className="text-[10px] font-mono text-amber-300 bg-amber-500/20 px-2 py-0.5 rounded border border-amber-500/30">
                      Sinkron ke Stok Packaging
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[10px] text-slate-300 font-bold mb-1">
                        Jenis Kemasan
                      </label>
                      <select
                        value={formData.partCategory}
                        onChange={(e) =>
                          setFormData((prev) => ({ ...prev, partCategory: e.target.value }))
                        }
                        className="w-full px-3 py-2 text-xs rounded-xl bg-slate-900 border border-slate-700 text-white focus:outline-none focus:border-amber-500"
                      >
                        {PACKAGING_CATEGORIES.map((cat) => (
                          <option key={cat.value} value={cat.value}>
                            {cat.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-300 font-bold mb-1">
                        Ukuran / Dimensi
                      </label>
                      <input
                        type="text"
                        placeholder="Misal: 20x15x10cm, 30x50"
                        value={formData.size}
                        onChange={(e) =>
                          setFormData((prev) => ({ ...prev, size: e.target.value }))
                        }
                        className="w-full px-3 py-2 text-xs rounded-xl bg-slate-900 border border-slate-700 text-white focus:outline-none focus:border-amber-500"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Description */}
              <div>
                <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-1.5">
                  Deskripsi Transaksi
                </label>
                <input
                  type="text"
                  required
                  placeholder="Misal: Penjualan pesanan Shopee #1234 atau eSUN PLA+ Black"
                  value={formData.description}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, description: e.target.value }))
                  }
                  className="w-full px-3.5 py-2.5 text-xs rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:ring-2 focus:ring-rose-500"
                />
              </div>

              {/* Amount & Quantity & Date */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-1">
                  <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-1.5">
                    {formData.transactionType === "income" ? "Pendapatan Riil / Net (Rp)" : "Nominal (Rp)"}
                  </label>
                  <input
                    type="number"
                    required
                    min="1"
                    placeholder={formData.transactionType === "income" ? "Contoh: 93000" : "Contoh: 150000"}
                    value={formData.amount}
                    onChange={(e) =>
                      setFormData((prev) => ({ ...prev, amount: e.target.value }))
                    }
                    className="w-full px-3.5 py-2.5 text-xs font-mono rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:ring-2 focus:ring-rose-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-1.5">
                    Jumlah (Qty)
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={formData.quantity}
                    onChange={(e) =>
                      setFormData((prev) => ({ ...prev, quantity: e.target.value }))
                    }
                    className="w-full px-3.5 py-2.5 text-xs font-mono rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:ring-2 focus:ring-rose-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-1.5">
                    Tanggal
                  </label>
                  <input
                    type="date"
                    required
                    value={formData.date}
                    onChange={(e) =>
                      setFormData((prev) => ({ ...prev, date: e.target.value }))
                    }
                    className="w-full px-3.5 py-2.5 text-xs font-mono rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:ring-2 focus:ring-rose-500"
                  />
                </div>
              </div>
                </>
              )}

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2.5 rounded-xl border border-slate-800 text-slate-400 hover:text-white text-xs font-bold transition-all"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-6 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold shadow-lg shadow-rose-600/30 active:scale-95 transition-all flex items-center gap-2"
                >
                  {isSubmitting ? (
                    <span>Menyimpan...</span>
                  ) : (
                    <>
                      <Check className="w-4 h-4" />
                      <span>{editingTx ? "Simpan Perubahan" : "Simpan Transaksi"}</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
        );
      })()}

      {/* Floating Tambah Transaksi Baru (positioned cleanly above GooScrollNav) */}
      {!showAddModal && !selectedTx && (
        <div className="fixed right-3.5 sm:right-6 bottom-36 md:bottom-24 z-30">
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 px-4 py-2.5 sm:py-3 rounded-2xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs shadow-2xl shadow-rose-600/40 border border-rose-400/40 active:scale-95 transition-all cursor-pointer"
            title={isDemo ? "Mode Demo: Hanya Lihat" : "Tambah Transaksi Baru"}
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            <span>{isDemo ? "🔒 Transaksi Baru" : "Tambah Transaksi Baru"}</span>
          </button>
        </div>
      )}

      {/* Demo Read-Only Protection Modal */}
      <DemoReadOnlyModal
        isOpen={showDemoModal}
        onClose={() => setShowDemoModal(false)}
        actionName={blockedAction}
      />
    </div>
  );
}
