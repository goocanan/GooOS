"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { GooNavbar } from "@/components/GooNavbar";
import { useDemoMode } from "@/hooks/use-demo-mode";
import { DemoReadOnlyModal } from "@/components/DemoNoticeBanner";
import { formatIDR } from "@/lib/flow/pricing";
import {
  Plus,
  Trash2,
  Edit2,
  Search,
  Package,
  Clock,
  Scale,
  Layers,
  Check,
  X,
  Store,
  ShoppingBag,
  ExternalLink,
  Copy,
  Maximize2,
  ShoppingCart,
  ChevronDown,
  ChevronUp,
  Link2,
  FolderPlus,
  AlertCircle,
  HelpCircle,
  Sparkles,
  Eye,
  Zap,
  Wrench,
  UserCheck,
  ShieldAlert,
  Coins,
  SlidersHorizontal,
  TrendingUp,
  CheckCircle2,
  ArrowRight,
  Info,
  Dices,
  Tag,
  Upload,
  UploadCloud,
  Camera,
  ImagePlus,
  Loader2,
  FileText,
  Printer,
  Puzzle,
  PackagePlus,
} from "lucide-react";
import { useGooSettings } from "@/hooks/use-goo-settings";
import {
  generateUniqueProductSku,
  generateNextProductOptionSku,
  isValidProductSkuFormat,
} from "@/lib/product-sku";
import {
  FlowAssetItem,
  OrderPackagingConfig,
  OrderPackagingSlot,
  OrderSubPartItem,
  OrderFilamentSlot,
  PACKAGING_SLOTS,
  isPartStockAsset,
  splitPackagingAssetsBySlot,
  normalizeOrderPackaging,
  compute3DPartFilamentSummary,
} from "@/lib/flow/order-parts";
import {
  type ProductSubOption,
  type SubOptionFilamentOverride,
  resolveEffectiveOption,
  flattenProductVariantLeaves,
  getSubOptionColorPreview,
} from "@/lib/flow/product-variants";

// ============================================================================
// TYPES
// ============================================================================
interface ComponentItem {
  id: string;
  name: string;
  partType?: "3d_print" | "non_3d";
  printMode?: "single_color" | "multicolor";
  subParts?: OrderSubPartItem[];
  filamentSlots?: OrderFilamentSlot[];
  selectedAssetId?: string | null;
  otherPartCategory?: string | null;
  unitPrice?: number | string | null;
  partNotes?: string | null;
  selectedMaterialId?: string | null;
  customPricePerGram?: number | string | null;
  customColor?: string | null;
  customColorHex?: string | null;
  modelWeight: number | string;
  printingTime: number | string;
  qtyPart: number | string;
  infill?: string;
  layerHeight?: string;
}

const OTHER_PART_PRESETS = [
  { category: "Magnet", defaultName: "Magnet Neodymium", placeholderNotes: "Cth: 6x2mm / N52" },
  { category: "Gantungan Kunci", defaultName: "Ring Gantungan Kunci", placeholderNotes: "Cth: Ring O + Rantai" },
  { category: "Baut & Mur", defaultName: "Baut & Mur", placeholderNotes: "Cth: M3 x 10mm" },
  { category: "Per / Pegas", defaultName: "Per / Pegas", placeholderNotes: "Cth: Compression spring" },
  { category: "Engsel / Pin", defaultName: "Pin / Engsel", placeholderNotes: "Cth: Pin besi 2mm" },
  { category: "Elektronik / LED", defaultName: "Modul LED / Baterai", placeholderNotes: "Cth: LED + CR2032" },
  { category: "Lem / Stiker", defaultName: "Stiker / Perekat 3M", placeholderNotes: "Cth: Double tape VHB" },
  { category: "Lainnya", defaultName: "Part Tambahan", placeholderNotes: "Ukuran / keterangan" },
];

interface ProductOption {
  id: string;
  name: string;
  sku?: string | null;
  optionGroupLabel?: string;
  subOptionGroupLabel?: string;
  subOptions?: ProductSubOption[];
  pricingMode: "total_modal" | "per_item";
  items: ComponentItem[];
  
  // Tarif Penjualan Jasa Cetak Retail (Marketplace & Direct)
  retailPricePerGram?: number | string; // Rp / gr (default dari settings.retailPricePerGram || 400)
  retailPricePerHour?: number | string; // Rp / jam (default dari settings.retailPricePerHour || 3000)
  packagingCost?: number | string;
  packagingConfig?: OrderPackagingConfig;
  hardwareCost?: number | string; // baut, magnet, mur, per, dll.
  
  // Commercial, Fees & Manual Override
  taxRate?: number | string; // marketplace admin fee % (e.g. 7% Tokopedia / 10% Shopee)
  manualPrice?: number | string | null; // manual price override
  marginMode?: "margin" | "markup";
  marginPercent?: number | string;

  // Farm Base Parameters for Real HPP / Overhead Analysis
  electricityCostPerKwh?: number | string;
  printerPowerWatt?: number | string;
  wearCostPerHour?: number | string;
  operatorCostPerHour?: number | string;
  operatorMinutes?: number | string;
  failureRatePercent?: number | string;

  // Computed values
  modelWeight?: number;
  printingTime?: number;
  qtyPart?: number;
  finalPrice?: number;
  suggestedPrice?: number;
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
  baseCost?: number; // Total HPP
  selectedMaterialId?: string | null;
}

interface Product {
  id: string;
  workspaceId?: string;
  userId?: string;
  name: string;
  sku: string | null;
  imageUrl: string | null;
  modelWeight: number;
  printingTime: number;
  materialCost: number;
  energyCost: number;
  wearCost: number;
  packagingCost: number;
  taxRate: number;
  finalPrice: number;
  marginPercent: number;
  manualPrice: number | null;
  category: string | null;
  description: string | null;
  notes: string | null;
  referenceLink: string | null;
  link1: string | null;
  link2: string | null;
  selectedMaterialId: string | null;
  qtyPart: number;
  infill: string | null;
  layerHeight: string | null;
  pricingMode: string | null;
  items?: ComponentItem[];
  options?: ProductOption[];
  createdAt: string;
  updatedAt: string;
}

interface Material {
  id: string;
  sku?: string;
  brand: string;
  materialType: string;
  color: string;
  colorHex?: string | null;
  pricePerGram: number;
}

export default function ProductCatalogPage() {
  const router = useRouter();
  const { settings, isLoaded: settingsLoaded } = useGooSettings();
  const { isDemo, blockDemoAction, showDemoModal, setShowDemoModal, blockedAction } = useDemoMode();

  const [products, setProducts] = useState<Product[]>([]);
  const [materials, setMaterials] = useState<Material[]>([]);
  const [assets, setAssets] = useState<FlowAssetItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [activeCategoryTab, setActiveCategoryTab] = useState("All");
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Modals state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [orderOptionModalProduct, setOrderOptionModalProduct] = useState<Product | null>(null);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [selectedProductDetail, setSelectedProductDetail] = useState<Product | null>(null);
  const [detailActiveOptionIndex, setDetailActiveOptionIndex] = useState(0);
  const [detailActiveSubOptionIndex, setDetailActiveSubOptionIndex] = useState(0);
  const [orderModalParentIndex, setOrderModalParentIndex] = useState(0);
  const [orderModalSubIndex, setOrderModalSubIndex] = useState(0);
  const [viewingImage, setViewingImage] = useState<string | null>(null);
  const [activeLinkMenu, setActiveLinkMenu] = useState<string | null>(null);
  const [expandedProductItems, setExpandedProductItems] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showAdvancedParams, setShowAdvancedParams] = useState(false);

  // Category Selection & Custom Categories State
  const [isCategoryOpen, setIsCategoryOpen] = useState(false);
  const categoryDropdownRef = useRef<HTMLDivElement>(null);
  const [customCategories, setCustomCategories] = useState<string[]>(() => {
    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem("goo_product_categories");
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed) && parsed.length > 0) return parsed;
        }
      } catch (e) {
        // ignore
      }
    }
    return [
      "General",
      "Aksesoris",
      "Dekorasi",
      "Figure & Toys",
      "Gadget & Setup",
      "Sparepart & Tool",
      "Miniatur",
      "Cosplay",
      "Prototipe",
    ];
  });

  const addCustomCategory = (newCat: string) => {
    const trimmed = newCat.trim();
    if (!trimmed) return;
    setCustomCategories((prev) => {
      const exists = prev.some((c) => c.toLowerCase() === trimmed.toLowerCase());
      if (exists) return prev;
      const next = [...prev, trimmed];
      try {
        localStorage.setItem("goo_product_categories", JSON.stringify(next));
      } catch (e) {}
      return next;
    });
  };

  // Close category dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        categoryDropdownRef.current &&
        !categoryDropdownRef.current.contains(e.target as Node)
      ) {
        setIsCategoryOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Photo Upload State & Handlers
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [isDraggingImage, setIsDraggingImage] = useState(false);
  const [showManualUrlInput, setShowManualUrlInput] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Compress image to Base64 (WebP/JPEG) using canvas for instant display & self-contained storage
  const compressImageToBase64 = (
    file: File,
    maxWidth = 800,
    maxHeight = 800,
    quality = 0.82
  ): Promise<string> => {
    return new Promise((resolve, reject) => {
      // If SVG, read as raw Data URL directly
      if (file.type === "image/svg+xml") {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = reject;
        reader.readAsDataURL(file);
        return;
      }

      const reader = new FileReader();
      reader.onload = (event) => {
        const img = new Image();
        img.onload = () => {
          let { width, height } = img;

          if (width > maxWidth || height > maxHeight) {
            if (width > height) {
              height = Math.round((height * maxWidth) / width);
              width = maxWidth;
            } else {
              width = Math.round((width * maxHeight) / height);
              height = maxHeight;
            }
          }

          const canvas = document.createElement("canvas");
          canvas.width = Math.max(1, width);
          canvas.height = Math.max(1, height);
          const ctx = canvas.getContext("2d");
          if (!ctx) {
            resolve(event.target?.result as string);
            return;
          }

          ctx.drawImage(img, 0, 0, width, height);

          // Try webp first, fall back to jpeg
          try {
            const webpData = canvas.toDataURL("image/webp", quality);
            if (webpData && webpData.startsWith("data:image/webp")) {
              resolve(webpData);
              return;
            }
          } catch (e) {}

          const jpegData = canvas.toDataURL("image/jpeg", quality);
          resolve(jpegData || (event.target?.result as string));
        };

        img.onerror = () => {
          // Fallback to raw data url if canvas decode fails
          resolve(event.target?.result as string);
        };

        img.src = event.target?.result as string;
      };

      reader.onerror = () => {
        reject(new Error("Gagal membaca file gambar"));
      };

      reader.readAsDataURL(file);
    });
  };

  // Handle uploaded photo
  const handleImageFile = async (file: File) => {
    if (!file || !file.type.startsWith("image/")) {
      alert("Harap pilih file gambar yang valid (JPG, PNG, WEBP, GIF, SVG)");
      return;
    }

    try {
      setIsUploadingImage(true);

      // 1. Convert & compress to high-performance Base64 Data URL (instant display, 0ms, zero 404)
      const base64DataUrl = await compressImageToBase64(file);
      setFormData((prev) => ({ ...prev, imageUrl: base64DataUrl }));

      // 2. Also save server copy in background if endpoint available
      try {
        const bodyData = new FormData();
        bodyData.append("file", file);
        fetch("/api/flow/upload", {
          method: "POST",
          body: bodyData,
        }).catch(() => {});
      } catch (e) {}
    } catch (err: any) {
      console.warn("Upload fallback to raw data URL due to:", err);
      const reader = new FileReader();
      reader.onloadend = () => {
        if (reader.result) {
          setFormData((prev) => ({ ...prev, imageUrl: reader.result as string }));
        }
      };
      reader.readAsDataURL(file);
    } finally {
      setIsUploadingImage(false);
    }
  };

  // Handle Ctrl+V paste of images inside modal
  const handleModalPaste = (e: React.ClipboardEvent) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item && item.type.startsWith("image/")) {
        const file = item.getAsFile();
        if (file) {
          handleImageFile(file);
          break;
        }
      }
    }
  };

  // Form State
  const [activeOptionIndex, setActiveOptionIndex] = useState(0);
  const [activeSubOptionIndex, setActiveSubOptionIndex] = useState<number>(0);
  const [formData, setFormData] = useState<{
    name: string;
    sku: string;
    category: string;
    imageUrl: string;
    description: string;
    referenceLink: string;
    link1: string;
    link2: string;
    notes: string;
    optionGroupLabel: string;
    subOptionGroupLabel: string;
    options: ProductOption[];
  }>({
    name: "",
    sku: "",
    category: "General",
    imageUrl: "",
    description: "",
    referenceLink: "",
    link1: "",
    link2: "",
    notes: "",
    optionGroupLabel: "Ukuran",
    subOptionGroupLabel: "Warna",
    options: [],
  });

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  // Fetch all products, materials & component/packaging assets
  async function loadData() {
    try {
      setLoading(true);
      const [prodRes, invRes, astRes] = await Promise.all([
        fetch("/api/flow/products"),
        fetch("/api/flow/inventory"),
        fetch("/api/flow/assets"),
      ]);

      const [prodJson, invJson, astJson] = await Promise.all([
        prodRes.json(),
        invRes.json(),
        astRes.json(),
      ]);

      if (prodJson.success) setProducts(prodJson.data);
      if (invJson.success && Array.isArray(invJson.data)) {
        const mapped: Material[] = invJson.data.map((m: any) => ({
          id: m.id,
          sku: m.sku || "",
          brand: m.brand || "Generic",
          materialType: m.materialType || "PLA",
          color: m.color || "Default",
          colorHex: m.colorHex || null,
          pricePerGram:
            Number(m.pricePerGram) > 0
              ? Number(m.pricePerGram)
              : Math.round(Number(m.price || 150000) / (Number(m.initialWeight) || 1000)),
        }));
        setMaterials(mapped);
      }
      if (astJson.success && Array.isArray(astJson.data)) {
        setAssets(astJson.data);
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  const partStockAssets = useMemo(() => assets.filter(isPartStockAsset), [assets]);

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    setCopiedDescription(false);
  }, [selectedProductDetail]);

  // Combined list of all available categories
  const allAvailableCategories = useMemo(() => {
    const set = new Set<string>();
    customCategories.forEach((c) => c && set.add(c.trim()));
    products.forEach((p) => p.category && set.add(p.category.trim()));
    return Array.from(set).filter(Boolean).sort((a, b) => {
      if (a.toLowerCase() === "general") return -1;
      if (b.toLowerCase() === "general") return 1;
      return a.localeCompare(b);
    });
  }, [products, customCategories]);

  // Categories list for top tabs
  const categories = useMemo(() => {
    const list = new Set<string>();
    products.forEach((p) => p.category && list.add(p.category.trim()));
    customCategories.forEach((c) => c && list.add(c.trim()));
    return [
      "All",
      ...Array.from(list).sort((a, b) => {
        if (a.toLowerCase() === "general") return -1;
        if (b.toLowerCase() === "general") return 1;
        return a.localeCompare(b);
      }),
    ];
  }, [products, customCategories]);

  // Filtered Products
  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      const matchCat =
        activeCategoryTab === "All" ||
        (p.category || "General").toLowerCase() === activeCategoryTab.toLowerCase();

      const s = search.toLowerCase();
      const matchSearch =
        search === "" ||
        p.name.toLowerCase().includes(s) ||
        (p.sku && p.sku.toLowerCase().includes(s)) ||
        (p.description && p.description.toLowerCase().includes(s)) ||
        (p.notes && p.notes.toLowerCase().includes(s));

      return matchCat && matchSearch;
    });
  }, [products, activeCategoryTab, search]);

  // Helper to parse numeric inputs cleanly without forcing zero when input is cleared/deleted
  const parseNumInput = (raw: string | number | null | undefined): any => {
    if (raw === "" || raw === null || raw === undefined) return "";
    let s = String(raw).trim();
    // Strip leading zero if user types next to 0, e.g. "01" -> "1", but preserve "0." for decimals
    if (s.length > 1 && s.startsWith("0") && !s.startsWith("0.")) {
      s = s.replace(/^0+/, "");
      if (s === "") s = "0";
    }
    if (s.endsWith(".")) {
      return s;
    }
    const n = Number(s);
    return isNaN(n) ? "" : n;
  };

  // Helper to create a default item (3D print part or non-3D accessory part)
  const createDefaultItem = (
    id = `item-${Date.now()}`,
    name = "Item 1",
    partType: "3d_print" | "non_3d" = "3d_print"
  ): ComponentItem => {
    if (partType === "non_3d") {
      return {
        id,
        name: name || "Magnet Neodymium",
        partType: "non_3d",
        selectedAssetId: null,
        otherPartCategory: "Magnet",
        unitPrice: 1000,
        partNotes: "",
        selectedMaterialId: null,
        customPricePerGram: null,
        customColor: null,
        customColorHex: null,
        modelWeight: 0,
        printingTime: 0,
        qtyPart: 1,
        infill: "15",
        layerHeight: "0.20",
      };
    }

    return {
      id,
      name,
      partType: "3d_print",
      printMode: "single_color",
      subParts: [],
      filamentSlots: [],
      selectedAssetId: null,
      otherPartCategory: null,
      unitPrice: null,
      partNotes: null,
      selectedMaterialId: materials[0]?.id || null,
      customPricePerGram: null,
      customColor: null,
      customColorHex: null,
      modelWeight: 50,
      printingTime: 2.5,
      qtyPart: 1,
      infill: "15",
      layerHeight: "0.20",
    };
  };

  // Helper to create a default option
  const createDefaultOption = (
    id = `opt-${Date.now()}`,
    name = "Opsi 1",
    sku = ""
  ): ProductOption => ({
    id,
    name,
    sku,
    pricingMode: "total_modal",
    items: [createDefaultItem(`item-${Date.now()}-1`, "Item 1", "3d_print")],
    retailPricePerGram: settings.retailPricePerGram || 400,
    retailPricePerHour: settings.retailPricePerHour || 3000,
    packagingCost: 2000,
    packagingConfig: {
      cardboard: { enabled: true, assetId: null, name: "Cardboard / Kardus", qty: 1, unitCost: 2000 },
      bubblewrap: { enabled: false, assetId: null, name: "Bubblewrap", qty: 1, unitCost: 0 },
      mailwrap: { enabled: false, assetId: null, name: "Mail Wrap", qty: 1, unitCost: 0 },
    },
    hardwareCost: 0,
    taxRate: settings.defaultMarketplaceFeePercent ?? 7,
    manualPrice: null,
    electricityCostPerKwh: settings.electricityCostPerKwh || 1500,
    printerPowerWatt: settings.printerPowerWatt || 150,
    wearCostPerHour: settings.wearCostPerHour || 500,
  });

  // Kalkulasi Harga Jual & Struktur Biaya Berbasis Tarif Penjualan Jasa Cetak Retail (Marketplace & Direct)
  const calculateOptionCosts = (option: ProductOption) => {
    if (!option) return null;

    // 1. Tarif Penjualan Jasa Cetak Retail (Marketplace & Direct) dari Pengaturan Farm
    const retailRateGram =
      option.retailPricePerGram !== "" && option.retailPricePerGram !== undefined && option.retailPricePerGram !== null
        ? Number(option.retailPricePerGram)
        : Number(settings.retailPricePerGram ?? 400);

    const retailRateHour =
      option.retailPricePerHour !== "" && option.retailPricePerHour !== undefined && option.retailPricePerHour !== null
        ? Number(option.retailPricePerHour)
        : Number(settings.retailPricePerHour ?? 3000);

    const packagingCost = Math.max(0, Number(option.packagingCost) || 0);
    const manualHardwareCost = Math.max(0, Number(option.hardwareCost) || 0);
    const taxRate =
      option.taxRate !== "" && option.taxRate !== undefined && option.taxRate !== null
        ? Math.max(0, Number(option.taxRate) || 0)
        : Math.max(0, Number(settings.defaultMarketplaceFeePercent ?? 7));

    // Parameter Farm Dasar (Untuk analisis Modal Produksi HPP Riil)
    const electricityPriceKwh =
      option.electricityCostPerKwh !== "" && option.electricityCostPerKwh !== undefined && option.electricityCostPerKwh !== null
        ? Number(option.electricityCostPerKwh)
        : Number(settings.electricityCostPerKwh ?? 1500);

    const printerPowerWatt =
      option.printerPowerWatt !== "" && option.printerPowerWatt !== undefined && option.printerPowerWatt !== null
        ? Number(option.printerPowerWatt)
        : Number(settings.printerPowerWatt ?? 150);
    const printerPowerKw = printerPowerWatt / 1000;

    const wearCostPerHour =
      option.wearCostPerHour !== "" && option.wearCostPerHour !== undefined && option.wearCostPerHour !== null
        ? Number(option.wearCostPerHour)
        : Number(settings.wearCostPerHour ?? 500);
    const operatorRatePerHour = Number(option.operatorCostPerHour ?? settings.operatorCostPerHour ?? 25000);
    const operatorMinutes = Math.max(0, Number(option.operatorMinutes ?? settings.operatorMinutesPerJob ?? 10));
    const failureRatePct = Math.max(0, Number(option.failureRatePercent ?? 5));

    let sumSpoolCost = 0;
    let sumEnergyCost = 0;
    let sumWearCost = 0;
    let sumWeight = 0;
    let sumTime = 0;
    let sumQty = 0;
    let sumOtherPartsCost = 0;
    let sumPrintPartsCount = 0;
    let sumOtherPartsCount = 0;

    const itemsCalculated = (option.items || []).map((item) => {
      const qty = Math.max(1, Number(item.qtyPart || 1));

      if (item.partType === "non_3d") {
        const unitPrice = Math.max(0, Number(item.unitPrice || 0));
        const lineOtherCost = unitPrice * qty;

        sumQty += qty;
        sumOtherPartsCost += lineOtherCost;
        sumOtherPartsCount += 1;

        return {
          ...item,
          partType: "non_3d" as const,
          rawPricePerGram: 0,
          unitPrice,
          lineOtherCost,
          lineWeight: 0,
          lineTime: 0,
          lineMatRetail: 0,
          linePrintRetail: 0,
          lineRetailTotal: lineOtherCost,
          lineSpoolCost: 0,
          lineEnergyCost: 0,
          lineWearCost: 0,
          lineBaseCost: lineOtherCost,
          matName: item.otherPartCategory || "Part Tambahan",
          matColorHex: null,
          matBrand: null,
        };
      }

      const filSummary = compute3DPartFilamentSummary(item, materials);
      const t = Math.max(0, Number(item.printingTime || 0));

      const lineWeight = filSummary.totalWeight;
      const lineTime = t * qty;

      // Nilai Jasa Cetak Retail (Bahan & Mesin)
      const lineMatRetail = lineWeight * retailRateGram;
      const linePrintRetail = lineTime * retailRateHour;
      const lineRetailTotal = lineMatRetail + linePrintRetail;

      // Nilai Modal Pokok Produksi Farm (HPP Riil) — akurat untuk single color maupun multicolor beda jenis/harga filament
      const lineSpoolCost = filSummary.totalSpoolCost;
      const lineEnergyCost = printerPowerKw * lineTime * electricityPriceKwh;
      const lineWearCost = lineTime * wearCostPerHour;
      const lineBaseCost = lineSpoolCost + lineEnergyCost + lineWearCost;

      sumWeight += lineWeight;
      sumTime += lineTime;
      sumQty += qty;
      sumSpoolCost += lineSpoolCost;
      sumEnergyCost += lineEnergyCost;
      sumWearCost += lineWearCost;
      sumPrintPartsCount += 1;

      return {
        ...item,
        partType: "3d_print" as const,
        rawPricePerGram: filSummary.effectivePricePerGram,
        unitPrice: 0,
        lineOtherCost: 0,
        lineWeight,
        lineTime,
        lineMatRetail,
        linePrintRetail,
        lineRetailTotal,
        lineSpoolCost,
        lineEnergyCost,
        lineWearCost,
        lineBaseCost,
        matName: filSummary.isMulticolor
          ? `Multicolor (${filSummary.slots.length} Warna)`
          : filSummary.summaryLabel,
        matColorHex: filSummary.slots[0]?.colorHex || null,
        matBrand: null,
      };
    });

    const hardwareCost = manualHardwareCost + sumOtherPartsCost;
    const packagingTotal = packagingCost + hardwareCost;

    // 2. Nilai Jasa Cetak Retail: Bahan Baku & Biaya Cetak dikalikan Tarif Retail
    const materialRetailCost = sumWeight * retailRateGram;
    const printServiceCost = sumTime * retailRateHour;
    const retailSubtotal = materialRetailCost + printServiceCost + packagingTotal;

    // 3. Rekomendasi Harga Jual (Marketplace & Direct)
    // Jika ada fee platform marketplace, harga di-gross up agar penjual tetap menerima subtotal jasa cetak penuh
    const feeFactor = 1 - taxRate / 100;
    let suggestedPrice = feeFactor > 0.1 && taxRate > 0 ? retailSubtotal / feeFactor : retailSubtotal;
    suggestedPrice = Math.round(suggestedPrice);

    // Harga Jual Aktual: manualPrice jika diisi > 0, jika tidak gunakan suggestedPrice
    const manualPrice = Number(option.manualPrice) > 0 ? Number(option.manualPrice) : null;
    const actualPrice = manualPrice && manualPrice > 0 ? manualPrice : suggestedPrice;

    // 4. Potongan & Analisis Profitabilitas Riil
    const taxAmount = actualPrice * (taxRate / 100);
    const netRevenue = actualPrice - taxAmount;

    // Modal Pokok Produksi (HPP Riil Farm)
    const realProductionCost = sumSpoolCost + sumEnergyCost + sumWearCost + packagingTotal;
    const profit = netRevenue - realProductionCost;
    const realMargin = actualPrice > 0 ? (profit / actualPrice) * 100 : 0;
    const realMarkup = realProductionCost > 0 ? (profit / realProductionCost) * 100 : 0;

    // Breakdown persentase proporsi harga jual retail
    const costBreakdown =
      retailSubtotal > 0
        ? {
            matPct: Math.round((materialRetailCost / retailSubtotal) * 100),
            printPct: Math.round((printServiceCost / retailSubtotal) * 100),
            packPct: Math.round((packagingTotal / retailSubtotal) * 100),
            energyPct: Math.round((sumEnergyCost / (realProductionCost || 1)) * 100),
            wearPct: Math.round((sumWearCost / (realProductionCost || 1)) * 100),
            laborPct: 0,
            failurePct: 0,
            packagingPct: Math.round((packagingTotal / retailSubtotal) * 100),
          }
        : { matPct: 50, printPct: 40, packPct: 10, energyPct: 0, wearPct: 0, laborPct: 0, failurePct: 0, packagingPct: 0 };

    return {
      // Tarif Penjualan Jasa Cetak Retail (Marketplace & Direct)
      retailRateGram,
      retailRateHour,
      materialRetailCost,
      printServiceCost,
      materialCost: materialRetailCost, // mapped for backward-compatibility
      energyCost: printServiceCost,     // mapped for backward-compatibility
      wearCost: sumWearCost,
      laborCost: 0,
      failureCost: 0,
      packagingCost,
      manualHardwareCost,
      otherPartsCost: sumOtherPartsCost,
      totalHardwareCost: hardwareCost,
      hardwareCost,
      packagingTotal,
      printPartsCount: sumPrintPartsCount,
      otherPartsCount: sumOtherPartsCount,
      retailSubtotal,
      directProductionCost: materialRetailCost + printServiceCost,
      baseCost: realProductionCost,
      totalBaseCost: realProductionCost,
      realProductionCost,
      realSpoolCost: sumSpoolCost,
      realEnergyCost: sumEnergyCost,
      realWearCost: sumWearCost,

      // Penjualan & Pajak
      suggestedPrice,
      actualPrice,
      manualPrice,
      marginMode: option.marginMode || "retail",
      marginPercent: option.marginPercent ?? 60,
      taxRate,
      taxAmount,
      netRevenue,
      grossProfit: actualPrice - realProductionCost,
      profit,
      realMargin,
      realMarkup,
      totalWeight: sumWeight,
      totalTime: sumTime,
      totalQty: sumQty,
      costBreakdown,
      itemsCalculated,
      items: itemsCalculated,
      electricityPriceKwh,
      printerPowerWatt,
      wearCostPerHour,
      operatorRatePerHour,
      operatorMinutes,
      failureRatePct,
    };
  };

  const currentOption =
    formData.options[activeOptionIndex] || formData.options[0] || null;
  const currentOptionCosts = currentOption ? calculateOptionCosts(currentOption) : null;

  // Helper to update parameter on active option
  const handleOptionParamChange = (field: string, val: any) => {
    setFormData((prev) => {
      const nextOptions = [...prev.options];
      if (!nextOptions[activeOptionIndex]) return prev;
      nextOptions[activeOptionIndex] = {
        ...nextOptions[activeOptionIndex]!,
        [field]: val,
      };
      return { ...prev, options: nextOptions };
    });
  };

  // Generate Unique SKU for Top-Level Product (Format: ABC-123)
  const handleGenerateRandomSkuTopLevel = () => {
    const existingCatalogSkus = products.flatMap((p) => [
      p.sku,
      ...(Array.isArray(p.options) ? p.options.map((o: any) => o.sku) : []),
    ]);
    const otherOptionSkus = (formData.options || []).slice(1).map((o) => o.sku);
    const newSku = generateUniqueProductSku([...existingCatalogSkus, ...otherOptionSkus]);

    setFormData((prev) => {
      const nextState = { ...prev, sku: newSku };
      if (prev.options && prev.options.length > 0 && prev.options[0]) {
        const nextOptions = [...prev.options];
        nextOptions[0] = { ...prev.options[0], sku: newSku };
        nextState.options = nextOptions;
      }
      return nextState;
    });
  };

  // Generate Unique SKU for Active Option (Format: ABC-123)
  const handleGenerateRandomOptionSku = () => {
    const existingCatalogSkus = products.flatMap((p) => [
      p.sku,
      ...(Array.isArray(p.options) ? p.options.map((o: any) => o.sku) : []),
    ]);
    const otherOptionSkus = (formData.options || [])
      .filter((_, idx) => idx !== activeOptionIndex)
      .map((o) => o.sku);
    const newSku = generateUniqueProductSku([...existingCatalogSkus, ...otherOptionSkus]);

    setFormData((prev) => {
      const next = [...prev.options];
      if (!next[activeOptionIndex]) return prev;
      next[activeOptionIndex] = { ...next[activeOptionIndex]!, sku: newSku };
      const updates: any = { options: next };
      if (activeOptionIndex === 0) {
        updates.sku = newSku;
      }
      return { ...prev, ...updates };
    });
  };

  // Open Add Product Modal
  const openCreateModal = () => {
    if (blockDemoAction("Tambah Produk Baru")) return;
    setEditingProduct(null);
    setActiveOptionIndex(0);
    setShowAdvancedParams(false);
    setShowManualUrlInput(false);

    // Generate standard SKU with format ABC-123 (3 huruf kapital - 3 angka)
    const existingCatalogSkus = products.flatMap((p) => [
      p.sku,
      ...(Array.isArray(p.options)
        ? p.options.flatMap((o: any) => [
            o.sku,
            ...(Array.isArray(o.subOptions) ? o.subOptions.map((s: any) => s.sku) : []),
          ])
        : []),
    ]);
    const newSku = generateUniqueProductSku(existingCatalogSkus);

    setActiveSubOptionIndex(0);
    setFormData({
      name: "",
      sku: newSku,
      category: "General",
      imageUrl: "",
      description: "",
      referenceLink: "",
      link1: "",
      link2: "",
      notes: "",
      optionGroupLabel: "Ukuran",
      subOptionGroupLabel: "Warna",
      options: [createDefaultOption("opt-1", "Opsi 1", newSku)],
    });
    setIsModalOpen(true);
  };

  // Open Edit Product Modal
  const openEditModal = (product: Product) => {
    setEditingProduct(product);
    setActiveOptionIndex(0);
    setActiveSubOptionIndex(0);
    setShowAdvancedParams(false);
    setShowManualUrlInput(false);

    const normalizeEditItems = (raw: any[]): ComponentItem[] =>
      raw.map((it: any, itIdx: number) => ({
        id: it.id || `item-${Date.now()}-${itIdx + 1}`,
        name: it.name || `Item ${itIdx + 1}`,
        partType: (it.partType === "non_3d" ? "non_3d" : "3d_print") as "3d_print" | "non_3d",
        printMode: (it.printMode === "multicolor" ? "multicolor" : "single_color") as
          | "single_color"
          | "multicolor",
        subParts: Array.isArray(it.subParts)
          ? it.subParts.map((sp: any, sIdx: number) => ({
              id: sp?.id || `sub-${itIdx + 1}-${sIdx + 1}`,
              name: sp?.name || "",
              qty: Math.max(1, Number(sp?.qty) || 1),
            }))
          : [],
        filamentSlots: Array.isArray(it.filamentSlots)
          ? it.filamentSlots.map((fs: any, fIdx: number) => ({
              id: fs?.id || `slot-${itIdx + 1}-${fIdx + 1}`,
              selectedMaterialId: fs?.selectedMaterialId || null,
              customMaterialType: fs?.customMaterialType || "PLA",
              customColor: fs?.customColor || null,
              customColorHex: fs?.customColorHex || "#64748b",
              customPricePerGram:
                fs?.customPricePerGram !== undefined && fs?.customPricePerGram !== null
                  ? Number(fs.customPricePerGram)
                  : null,
              weight: fs?.weight !== undefined && fs?.weight !== null ? Number(fs.weight) || 0 : 0,
            }))
          : [],
        selectedAssetId: it.selectedAssetId || null,
        otherPartCategory: it.otherPartCategory || null,
        unitPrice:
          it.unitPrice !== undefined && it.unitPrice !== null ? Number(it.unitPrice) : null,
        partNotes: it.partNotes || null,
        modelWeight: Number(it.modelWeight) || 0,
        printingTime: Number(it.printingTime) || 0,
        selectedMaterialId: it.selectedMaterialId || null,
        customPricePerGram: it.customPricePerGram ? Number(it.customPricePerGram) : null,
        customColor: it.customColor || null,
        customColorHex: it.customColorHex || null,
        qtyPart: Number(it.qtyPart) || 1,
        infill: it.infill || "15",
        layerHeight: it.layerHeight || "0.20",
      }));

    let resolvedOptions: ProductOption[] = [];
    if (product.options && Array.isArray(product.options) && product.options.length > 0) {
      resolvedOptions = product.options.map((opt, idx) => ({
        id: opt.id || `opt-${idx + 1}`,
        name: opt.name || `Opsi ${idx + 1}`,
        sku: opt.sku || (idx === 0 ? product.sku : ""),
        pricingMode: opt.pricingMode || "total_modal",
        items:
          opt.items && Array.isArray(opt.items) && opt.items.length > 0
            ? normalizeEditItems(opt.items)
            : [
                {
                  id: `item-${Date.now()}-1`,
                  name: opt.name || "Item 1",
                  partType: "3d_print",
                  selectedAssetId: null,
                  otherPartCategory: null,
                  unitPrice: null,
                  partNotes: null,
                  modelWeight: opt.modelWeight || product.modelWeight || 100,
                  printingTime: opt.printingTime || product.printingTime || 3.5,
                  selectedMaterialId:
                    opt.selectedMaterialId || product.selectedMaterialId || materials[0]?.id || null,
                  customPricePerGram: null,
                  qtyPart: opt.qtyPart || product.qtyPart || 1,
                  infill: product.infill || "15",
                  layerHeight: product.layerHeight || "0.20",
                },
              ],
        electricityCostPerKwh: opt.electricityCostPerKwh ?? settings.electricityCostPerKwh ?? 1500,
        printerPowerWatt: opt.printerPowerWatt ?? settings.printerPowerWatt ?? 150,
        wearCostPerHour: opt.wearCostPerHour ?? settings.wearCostPerHour ?? 500,
        operatorCostPerHour: opt.operatorCostPerHour ?? settings.operatorCostPerHour ?? 25000,
        operatorMinutes: opt.operatorMinutes ?? settings.operatorMinutesPerJob ?? 10,
        failureRatePercent: opt.failureRatePercent ?? 5,
        packagingCost: opt.packagingCost ?? product.packagingCost ?? 2000,
        packagingConfig: opt.packagingConfig
          ? normalizeOrderPackaging(opt.packagingConfig)
          : {
              cardboard: {
                enabled: Number(opt.packagingCost ?? product.packagingCost ?? 0) > 0,
                assetId: null,
                name: "Cardboard / Kardus",
                qty: 1,
                unitCost: opt.packagingCost ?? product.packagingCost ?? 2000,
              },
              bubblewrap: { enabled: false, assetId: null, name: "Bubblewrap", qty: 1, unitCost: 0 },
              mailwrap: { enabled: false, assetId: null, name: "Mail Wrap", qty: 1, unitCost: 0 },
            },
        hardwareCost: opt.hardwareCost ?? 0,
        marginMode: opt.marginMode || "margin",
        taxRate: opt.taxRate || product.taxRate || 0,
        marginPercent: opt.marginPercent ?? product.marginPercent ?? 60,
        manualPrice: opt.manualPrice ?? product.manualPrice ?? null,
        optionGroupLabel: opt.optionGroupLabel || "Ukuran",
        subOptionGroupLabel: opt.subOptionGroupLabel || "Warna",
        subOptions: Array.isArray(opt.subOptions)
          ? opt.subOptions.map((s: any, sIdx: number) => ({
              ...s,
              id: s?.id || `subopt-${Date.now()}-${idx}-${sIdx}`,
              name: s?.name || `Sub-Opsi ${sIdx + 1}`,
            }))
          : [],
      }));
    } else {
      const rawItems: ComponentItem[] =
        product.items && Array.isArray(product.items) && product.items.length > 0
          ? normalizeEditItems(product.items)
          : [
              {
                id: "item-1",
                name: product.name || "Item 1",
                partType: "3d_print",
                selectedAssetId: null,
                otherPartCategory: null,
                unitPrice: null,
                partNotes: null,
                modelWeight: product.modelWeight || 100,
                printingTime: product.printingTime || 3.5,
                selectedMaterialId: product.selectedMaterialId || materials[0]?.id || null,
                customPricePerGram: null,
                qtyPart: product.qtyPart || 1,
                infill: product.infill || "15",
                layerHeight: product.layerHeight || "0.20",
              },
            ];

      resolvedOptions = [
        {
          id: "opt-1",
          name: "Opsi 1",
          sku: product.sku || "",
          pricingMode: "total_modal",
          items: rawItems,
          electricityCostPerKwh: settings.electricityCostPerKwh ?? 1500,
          printerPowerWatt: settings.printerPowerWatt ?? 150,
          wearCostPerHour: settings.wearCostPerHour ?? 500,
          operatorCostPerHour: settings.operatorCostPerHour ?? 25000,
          operatorMinutes: settings.operatorMinutesPerJob ?? 10,
          failureRatePercent: 5,
          packagingCost: product.packagingCost || 2000,
          packagingConfig: {
            cardboard: {
              enabled: (product.packagingCost || 0) > 0,
              assetId: null,
              name: "Cardboard / Kardus",
              qty: 1,
              unitCost: product.packagingCost || 2000,
            },
            bubblewrap: { enabled: false, assetId: null, name: "Bubblewrap", qty: 1, unitCost: 0 },
            mailwrap: { enabled: false, assetId: null, name: "Mail Wrap", qty: 1, unitCost: 0 },
          },
          hardwareCost: 0,
          marginMode: "margin",
          taxRate: product.taxRate || 0,
          marginPercent: product.marginPercent ?? 60,
          manualPrice: product.manualPrice || null,
        },
      ];
    }

    setFormData({
      name: product.name || "",
      sku: product.sku || resolvedOptions[0]?.sku || "",
      category: product.category || "General",
      imageUrl: product.imageUrl || "",
      description: product.description || product.notes || "",
      referenceLink: product.referenceLink || "",
      notes: product.notes || "",
      link1: product.link1 || "",
      link2: product.link2 || "",
      optionGroupLabel: resolvedOptions[0]?.optionGroupLabel || "Ukuran",
      subOptionGroupLabel: resolvedOptions[0]?.subOptionGroupLabel || "Warna",
      options: resolvedOptions,
    });
    setIsModalOpen(true);
  };

  // Collect all used SKUs across catalog and current form (both Level 1 and Level 2)
  const collectAllUsedSkus = (extraFormOptions: ProductOption[] = formData.options || []) => {
    const catalogSkus = products.flatMap((p) => [
      p.sku,
      ...(Array.isArray(p.options)
        ? p.options.flatMap((o: any) => [
            o.sku,
            ...(Array.isArray(o.subOptions) ? o.subOptions.map((s: any) => s.sku) : []),
          ])
        : []),
    ]);
    const formSkus = extraFormOptions.flatMap((o) => [
      o.sku,
      ...(Array.isArray(o.subOptions) ? o.subOptions.map((s) => s.sku) : []),
    ]);
    return [...catalogSkus, ...formSkus];
  };

  const cloneSubOptionsForTarget = (
    sourceSubs: ProductSubOption[],
    sourceItems: ComponentItem[],
    targetItems: ComponentItem[],
    targetBaseSku: string,
    usedSkus: string[],
    idSeed: string
  ): ProductSubOption[] => {
    const source3d = sourceItems.filter((it) => it.partType !== "non_3d");
    const target3d = targetItems.filter((it) => it.partType !== "non_3d");
    const idMap = new Map<string, string>();
    source3d.forEach((src, i) => {
      const tgt = target3d[i];
      if (src?.id && tgt?.id) idMap.set(src.id, tgt.id);
    });

    return sourceSubs.map((sub, sIdx) => {
      const cloned: ProductSubOption = JSON.parse(JSON.stringify(sub));
      const genSku = targetBaseSku
        ? generateNextProductOptionSku(targetBaseSku, sIdx + 1, usedSkus)
        : generateUniqueProductSku(usedSkus);
      usedSkus.push(genSku);

      let remappedOverrides = cloned.itemFilamentOverrides;
      if (cloned.itemFilamentOverrides) {
        remappedOverrides = {};
        for (const [oldId, ov] of Object.entries(cloned.itemFilamentOverrides)) {
          const mappedId = idMap.get(oldId) || oldId;
          remappedOverrides[mappedId] = ov;
        }
      }

      return {
        ...cloned,
        id: `sub-${idSeed}-${sIdx + 1}`,
        sku: genSku,
        itemFilamentOverrides: remappedOverrides,
      };
    });
  };

  // Add Option to Form (auto-copies Level-2 Sub-Options from Option 1 / current option)
  const handleAddOption = () => {
    const list = formData.options || [];
    const currentOpt = list[activeOptionIndex] || list[0];
    const nextNum = list.length + 1;
    const allExisting = collectAllUsedSkus(list);

    const baseSku = currentOpt?.sku || formData.sku || "";
    const newSku = baseSku
      ? generateNextProductOptionSku(baseSku, nextNum, allExisting)
      : generateUniqueProductSku(allExisting);
    const usedSkus = [...allExisting, newSku];

    const seed = `${Date.now()}`;
    const clonedItems = (currentOpt?.items || []).map((it, idx) => ({
      ...JSON.parse(JSON.stringify(it)),
      id: `item-${seed}-${idx + 1}`,
    }));
    const finalItems =
      clonedItems.length > 0
        ? clonedItems
        : [createDefaultItem(`item-${seed}-1`, "Item 1")];

    const subSourceOpt =
      currentOpt?.subOptions && currentOpt.subOptions.length > 0 ? currentOpt : list[0];
    const clonedSubOptions =
      subSourceOpt?.subOptions && subSourceOpt.subOptions.length > 0
        ? cloneSubOptionsForTarget(
            subSourceOpt.subOptions,
            subSourceOpt.items || [],
            finalItems,
            newSku,
            usedSkus,
            `${seed}-opt${nextNum}`
          )
        : [];

    const newOption: ProductOption = {
      id: `opt-${seed}`,
      name: `Opsi ${nextNum}`,
      sku: newSku,
      optionGroupLabel: formData.optionGroupLabel || "Ukuran",
      subOptionGroupLabel: formData.subOptionGroupLabel || "Warna",
      subOptions: clonedSubOptions,
      pricingMode: currentOpt?.pricingMode || "total_modal",
      items: finalItems,
      electricityCostPerKwh: currentOpt?.electricityCostPerKwh ?? settings.electricityCostPerKwh ?? 1500,
      printerPowerWatt: currentOpt?.printerPowerWatt ?? settings.printerPowerWatt ?? 150,
      wearCostPerHour: currentOpt?.wearCostPerHour ?? settings.wearCostPerHour ?? 500,
      operatorCostPerHour: currentOpt?.operatorCostPerHour ?? settings.operatorCostPerHour ?? 25000,
      operatorMinutes: currentOpt?.operatorMinutes ?? settings.operatorMinutesPerJob ?? 10,
      failureRatePercent: currentOpt?.failureRatePercent ?? 5,
      packagingCost: currentOpt?.packagingCost ?? 2000,
      packagingConfig: currentOpt?.packagingConfig
        ? JSON.parse(JSON.stringify(currentOpt.packagingConfig))
        : {
            cardboard: { enabled: true, assetId: null, name: "Cardboard / Kardus", qty: 1, unitCost: 2000 },
            bubblewrap: { enabled: false, assetId: null, name: "Bubblewrap", qty: 1, unitCost: 0 },
            mailwrap: { enabled: false, assetId: null, name: "Mail Wrap", qty: 1, unitCost: 0 },
          },
      hardwareCost: currentOpt?.hardwareCost ?? 0,
      marginMode: currentOpt?.marginMode ?? "margin",
      taxRate: currentOpt?.taxRate ?? settings.defaultMarketplaceFeePercent ?? 7,
      marginPercent: currentOpt?.marginPercent ?? settings.defaultMarginPercent ?? 60,
      manualPrice: null,
    };

    setFormData((prev) => ({
      ...prev,
      options: [...prev.options, newOption],
    }));
    setActiveOptionIndex(list.length);
    setActiveSubOptionIndex(0);
  };

  // Remove Option from Form
  const handleRemoveOption = (index: number) => {
    if (formData.options.length <= 1) return;
    setFormData((prev) => ({
      ...prev,
      options: prev.options.filter((_, idx) => idx !== index),
    }));
    setActiveOptionIndex(0);
    setActiveSubOptionIndex(0);
  };

  // Level-2 Sub-Option CRUD Helpers (e.g. Warna inside Ukuran)
  const handleAddSubOption = (preset?: {
    name?: string;
    selectedMaterialId?: string | null;
    customColor?: string | null;
    customColorHex?: string | null;
  }) => {
    setFormData((prev) => {
      const nextOptions = [...prev.options];
      const opt = nextOptions[activeOptionIndex];
      if (!opt) return prev;

      const existingSubs = opt.subOptions || [];
      const nextNum = existingSubs.length + 1;
      const allSkus = collectAllUsedSkus(nextOptions);
      const baseSku = opt.sku || prev.sku || "";
      const subSku = baseSku
        ? generateNextProductOptionSku(baseSku, nextNum, allSkus)
        : generateUniqueProductSku(allSkus);

      const first3D = opt.items?.find((it) => it.partType !== "non_3d");
      const newSub: ProductSubOption = {
        id: `sub-${Date.now()}-${nextNum}`,
        name: preset?.name || `${prev.subOptionGroupLabel || "Warna"} ${nextNum}`,
        sku: subSku,
        printMode: first3D?.printMode || "single_color",
        selectedMaterialId:
          preset?.selectedMaterialId !== undefined
            ? preset.selectedMaterialId
            : first3D?.selectedMaterialId ?? null,
        customColor:
          preset?.customColor !== undefined ? preset.customColor : first3D?.customColor ?? null,
        customColorHex:
          preset?.customColorHex !== undefined
            ? preset.customColorHex
            : first3D?.customColorHex ?? null,
        customPricePerGram: first3D?.customPricePerGram ?? null,
        manualPrice: null,
      };

      const nextSubs = [...existingSubs, newSub];
      nextOptions[activeOptionIndex] = { ...opt, subOptions: nextSubs };
      setActiveSubOptionIndex(nextSubs.length - 1);
      return { ...prev, options: nextOptions };
    });
  };

  const handleUpdateSubOption = (subIdx: number, patch: Partial<ProductSubOption>) => {
    setFormData((prev) => {
      const nextOptions = [...prev.options];
      const opt = nextOptions[activeOptionIndex];
      if (!opt) return prev;
      const nextSubs = (opt.subOptions || []).map((s, idx) =>
        idx === subIdx ? { ...s, ...patch } : s
      );
      nextOptions[activeOptionIndex] = { ...opt, subOptions: nextSubs };
      return { ...prev, options: nextOptions };
    });
  };

  const handleRemoveSubOption = (subIdx: number) => {
    setFormData((prev) => {
      const nextOptions = [...prev.options];
      const opt = nextOptions[activeOptionIndex];
      if (!opt) return prev;
      const nextSubs = (opt.subOptions || []).filter((_, idx) => idx !== subIdx);
      nextOptions[activeOptionIndex] = { ...opt, subOptions: nextSubs };
      setActiveSubOptionIndex(Math.max(0, Math.min(subIdx, nextSubs.length - 1)));
      return { ...prev, options: nextOptions };
    });
  };

  const handleCopySubOptionsToAllParents = () => {
    setFormData((prev) => {
      const sourceOpt = prev.options[activeOptionIndex];
      const sourceSubs = sourceOpt?.subOptions || [];
      if (!sourceOpt || sourceSubs.length === 0) return prev;

      const workingOptions = [...prev.options];
      const allSkus = collectAllUsedSkus(workingOptions);
      const seed = `${Date.now()}`;

      const updatedOptions = workingOptions.map((opt, oIdx) => {
        if (oIdx === activeOptionIndex) return opt;
        const baseSku = opt.sku || prev.sku || "";
        const clonedSubs = cloneSubOptionsForTarget(
          sourceSubs,
          sourceOpt.items || [],
          opt.items || [],
          baseSku,
          allSkus,
          `${seed}-${oIdx}`
        );
        return { ...opt, subOptions: clonedSubs };
      });

      return { ...prev, options: updatedOptions };
    });
    showToast(
      `Daftar ${formData.subOptionGroupLabel || "Sub-Opsi"} berhasil disalin ke semua ${
        formData.optionGroupLabel || "Opsi Induk"
      }!`
    );
  };

  // Update Item in Active Option
  const handleItemChange = (itemIdx: number, field: string, val: any) => {
    setFormData((prev) => {
      const nextOptions = [...prev.options];
      const opt = nextOptions[activeOptionIndex];
      if (!opt) return prev;

      const nextItems = [...opt.items];
      const targetItem = nextItems[itemIdx];
      if (!targetItem) return prev;

      nextItems[itemIdx] = {
        ...targetItem,
        [field]: val,
      };

      nextOptions[activeOptionIndex] = {
        ...opt,
        items: nextItems,
      };

      return { ...prev, options: nextOptions };
    });
  };

  // Switch 3D Print Mode between Single Color (1 Warna/Filament) & Multicolor (Multi Warna/Filament dalam 1 Bed)
  const handleSwitchPrintMode = (itemIdx: number, mode: "single_color" | "multicolor") => {
    setFormData((prev) => {
      const nextOptions = [...prev.options];
      const opt = nextOptions[activeOptionIndex];
      if (!opt) return prev;

      const nextItems = [...opt.items];
      const targetItem = nextItems[itemIdx];
      if (!targetItem || (targetItem.printMode || "single_color") === mode) return prev;

      if (mode === "multicolor") {
        const existingSlots = targetItem.filamentSlots || [];
        const baseWeight = Math.max(0, Number(targetItem.modelWeight) || 0);
        const firstSlotWeight = baseWeight > 0 ? Math.round((baseWeight * 0.7) * 10) / 10 : 25;
        const secondSlotWeight = baseWeight > 0 ? Math.round((baseWeight * 0.3) * 10) / 10 : 15;
        const secondMat =
          materials.find((m) => m.id !== targetItem.selectedMaterialId) || materials[0] || null;

        const initializedSlots: OrderFilamentSlot[] =
          existingSlots.length > 0
            ? existingSlots
            : [
                {
                  id: `slot-${Date.now()}-1`,
                  selectedMaterialId: targetItem.selectedMaterialId || materials[0]?.id || null,
                  customMaterialType: "PLA",
                  customColor: targetItem.customColor || "Hitam",
                  customColorHex: targetItem.customColorHex || "#1e293b",
                  customPricePerGram: targetItem.customPricePerGram || null,
                  weight: firstSlotWeight,
                },
                {
                  id: `slot-${Date.now()}-2`,
                  selectedMaterialId: secondMat?.id || null,
                  customMaterialType: "PLA",
                  customColor: "Putih",
                  customColorHex: "#f8fafc",
                  customPricePerGram: null,
                  weight: secondSlotWeight,
                },
              ];

        const totalWeight = initializedSlots.reduce((s, sl) => s + (Number(sl.weight) || 0), 0);
        nextItems[itemIdx] = {
          ...targetItem,
          printMode: "multicolor",
          filamentSlots: initializedSlots,
          modelWeight: totalWeight,
        };
      } else {
        const summary = compute3DPartFilamentSummary(targetItem, materials);
        nextItems[itemIdx] = {
          ...targetItem,
          printMode: "single_color",
          modelWeight:
            summary.perSetWeight > 0
              ? summary.perSetWeight
              : Number(targetItem.modelWeight) || 50,
        };
      }

      nextOptions[activeOptionIndex] = { ...opt, items: nextItems };
      return { ...prev, options: nextOptions };
    });
  };

  // Sub-parts inside a single 3D Print bed (multiple parts sharing same filament/bed)
  const handleAddSubPart = (itemIdx: number) => {
    setFormData((prev) => {
      const nextOptions = [...prev.options];
      const opt = nextOptions[activeOptionIndex];
      const item = opt?.items?.[itemIdx];
      if (!opt || !item) return prev;
      const existing = item.subParts || [];
      const nextSubs: OrderSubPartItem[] = [
        ...existing,
        { id: `sub-${Date.now()}-${existing.length + 1}`, name: "", qty: 1 },
      ];
      const nextItems = opt.items.map((it, i) => (i === itemIdx ? { ...it, subParts: nextSubs } : it));
      nextOptions[activeOptionIndex] = { ...opt, items: nextItems };
      return { ...prev, options: nextOptions };
    });
  };

  const handleUpdateSubPart = (
    itemIdx: number,
    subIdx: number,
    patch: Partial<OrderSubPartItem>
  ) => {
    setFormData((prev) => {
      const nextOptions = [...prev.options];
      const opt = nextOptions[activeOptionIndex];
      const item = opt?.items?.[itemIdx];
      if (!opt || !item) return prev;
      const nextSubs = (item.subParts || []).map((sp, i) =>
        i === subIdx ? { ...sp, ...patch } : sp
      );
      const nextItems = opt.items.map((it, i) => (i === itemIdx ? { ...it, subParts: nextSubs } : it));
      nextOptions[activeOptionIndex] = { ...opt, items: nextItems };
      return { ...prev, options: nextOptions };
    });
  };

  const handleRemoveSubPart = (itemIdx: number, subIdx: number) => {
    setFormData((prev) => {
      const nextOptions = [...prev.options];
      const opt = nextOptions[activeOptionIndex];
      const item = opt?.items?.[itemIdx];
      if (!opt || !item) return prev;
      const nextSubs = (item.subParts || []).filter((_, i) => i !== subIdx);
      const nextItems = opt.items.map((it, i) => (i === itemIdx ? { ...it, subParts: nextSubs } : it));
      nextOptions[activeOptionIndex] = { ...opt, items: nextItems };
      return { ...prev, options: nextOptions };
    });
  };

  // Multicolor / Multi-filament Slots inside a 3D Print bed
  const handleAddFilamentSlot = (itemIdx: number) => {
    setFormData((prev) => {
      const nextOptions = [...prev.options];
      const opt = nextOptions[activeOptionIndex];
      const item = opt?.items?.[itemIdx];
      if (!opt || !item) return prev;
      const existing = item.filamentSlots || [];
      const unusedMat =
        materials.find((m) => !existing.some((sl) => sl.selectedMaterialId === m.id)) || null;
      const nextSlots: OrderFilamentSlot[] = [
        ...existing,
        {
          id: `slot-${Date.now()}-${existing.length + 1}`,
          selectedMaterialId: unusedMat?.id || null,
          customMaterialType: "PLA",
          customColor: `Warna ${existing.length + 1}`,
          customColorHex: "#3b82f6",
          customPricePerGram: null,
          weight: 10,
        },
      ];
      const totalW = nextSlots.reduce((s, sl) => s + (Number(sl.weight) || 0), 0);
      const nextItems = opt.items.map((it, i) =>
        i === itemIdx ? { ...it, filamentSlots: nextSlots, modelWeight: totalW } : it
      );
      nextOptions[activeOptionIndex] = { ...opt, items: nextItems };
      return { ...prev, options: nextOptions };
    });
  };

  const handleUpdateFilamentSlot = (
    itemIdx: number,
    slotIdx: number,
    patch: Partial<OrderFilamentSlot>
  ) => {
    setFormData((prev) => {
      const nextOptions = [...prev.options];
      const opt = nextOptions[activeOptionIndex];
      const item = opt?.items?.[itemIdx];
      if (!opt || !item) return prev;
      const nextSlots = (item.filamentSlots || []).map((sl, i) =>
        i === slotIdx ? { ...sl, ...patch } : sl
      );
      const totalW = nextSlots.reduce((s, sl) => s + (Number(sl.weight) || 0), 0);
      const nextItems = opt.items.map((it, i) =>
        i === itemIdx ? { ...it, filamentSlots: nextSlots, modelWeight: totalW } : it
      );
      nextOptions[activeOptionIndex] = { ...opt, items: nextItems };
      return { ...prev, options: nextOptions };
    });
  };

  const handleRemoveFilamentSlot = (itemIdx: number, slotIdx: number) => {
    setFormData((prev) => {
      const nextOptions = [...prev.options];
      const opt = nextOptions[activeOptionIndex];
      const item = opt?.items?.[itemIdx];
      if (!opt || !item || (item.filamentSlots || []).length <= 1) return prev;
      const nextSlots = (item.filamentSlots || []).filter((_, i) => i !== slotIdx);
      const totalW = nextSlots.reduce((s, sl) => s + (Number(sl.weight) || 0), 0);
      const nextItems = opt.items.map((it, i) =>
        i === itemIdx ? { ...it, filamentSlots: nextSlots, modelWeight: totalW } : it
      );
      nextOptions[activeOptionIndex] = { ...opt, items: nextItems };
      return { ...prev, options: nextOptions };
    });
  };

  // Update Packaging Slot (cardboard / bubblewrap / mailwrap) and auto-sync packagingCost
  const handleUpdatePackagingSlot = (
    slotKey: keyof OrderPackagingConfig,
    patch: Partial<OrderPackagingSlot>
  ) => {
    setFormData((prev) => {
      const nextOptions = [...prev.options];
      const opt = nextOptions[activeOptionIndex];
      if (!opt) return prev;

      const currentPkg: OrderPackagingConfig = normalizeOrderPackaging(opt.packagingConfig || {});
      const prevSlot = currentPkg[slotKey] || {
        enabled: false,
        assetId: null,
        name: PACKAGING_SLOTS.find((s) => s.key === slotKey)?.shortLabel || slotKey,
        qty: 1,
        unitCost: 0,
      };

      const updatedSlot: OrderPackagingSlot = { ...prevSlot, ...patch };
      const nextPkg: OrderPackagingConfig = { ...currentPkg, [slotKey]: updatedSlot };

      const syncedPackagingCost = PACKAGING_SLOTS.reduce((sum, sDef) => {
        const s = nextPkg[sDef.key];
        if (s?.enabled) {
          return sum + Math.max(0, Number(s.unitCost || 0)) * Math.max(1, Number(s.qty) || 1);
        }
        return sum;
      }, 0);

      nextOptions[activeOptionIndex] = {
        ...opt,
        packagingConfig: nextPkg,
        packagingCost: syncedPackagingCost,
      };

      return { ...prev, options: nextOptions };
    });
  };

  // Add Item to Active Option
  const handleAddItem = (partType: "3d_print" | "non_3d" = "3d_print") => {
    setFormData((prev) => {
      const nextOptions = [...prev.options];
      const opt = nextOptions[activeOptionIndex];
      if (!opt) return prev;

      const nextNum = opt.items.length + 1;
      const defaultName =
        partType === "non_3d" ? "Magnet Neodymium" : `Part 3D ${nextNum}`;
      const newItem = createDefaultItem(
        `item-${Date.now()}-${nextNum}`,
        defaultName,
        partType
      );

      nextOptions[activeOptionIndex] = {
        ...opt,
        items: [...opt.items, newItem],
      };

      return { ...prev, options: nextOptions };
    });
  };

  // Switch Item Type between 3D Print Part and Non-3D Accessory Part
  const handleSwitchItemType = (itemIdx: number, newType: "3d_print" | "non_3d") => {
    setFormData((prev) => {
      const nextOptions = [...prev.options];
      const opt = nextOptions[activeOptionIndex];
      if (!opt) return prev;

      const nextItems = [...opt.items];
      const targetItem = nextItems[itemIdx];
      if (!targetItem || (targetItem.partType || "3d_print") === newType) return prev;

      if (newType === "non_3d") {
        nextItems[itemIdx] = {
          ...targetItem,
          partType: "non_3d",
          otherPartCategory: targetItem.otherPartCategory || "Magnet",
          unitPrice: targetItem.unitPrice ?? 1000,
          partNotes: targetItem.partNotes || "",
          modelWeight: 0,
          printingTime: 0,
        };
      } else {
        nextItems[itemIdx] = {
          ...targetItem,
          partType: "3d_print",
          selectedMaterialId: targetItem.selectedMaterialId || materials[0]?.id || null,
          modelWeight: Number(targetItem.modelWeight) > 0 ? targetItem.modelWeight : 50,
          printingTime: Number(targetItem.printingTime) > 0 ? targetItem.printingTime : 2.5,
        };
      }

      nextOptions[activeOptionIndex] = {
        ...opt,
        items: nextItems,
      };

      return { ...prev, options: nextOptions };
    });
  };

  // Remove Item from Active Option
  const handleRemoveItem = (itemIdx: number) => {
    setFormData((prev) => {
      const nextOptions = [...prev.options];
      const opt = nextOptions[activeOptionIndex];
      if (!opt || opt.items.length <= 1) return prev;

      nextOptions[activeOptionIndex] = {
        ...opt,
        items: opt.items.filter((_, idx) => idx !== itemIdx),
      };

      return { ...prev, options: nextOptions };
    });
  };

  // Submit Product Form
  const handleSubmitProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (blockDemoAction(editingProduct ? "Edit Produk Katalog" : "Tambah Produk Baru")) return;
    if (!formData.name.trim()) {
      alert("Nama produk wajib diisi!");
      return;
    }

    try {
      setIsSubmitting(true);

      const processedOptions = (formData.options || []).map((opt, idx) => {
        const costs = calculateOptionCosts(opt);
        const optWeight = costs?.totalWeight || 0;
        const optTime = costs?.totalTime || 0;
        const optQty = costs?.totalQty || 1;

        const processedItems = (opt.items || []).map((it, itemIdx) => {
          const isNon3D = it.partType === "non_3d";
          const filSum = isNon3D ? null : compute3DPartFilamentSummary(it, materials);
          const cleanSubParts =
            !isNon3D && Array.isArray(it.subParts)
              ? it.subParts
                  .filter((sp) => sp && sp.name && sp.name.trim() !== "")
                  .map((sp, spIdx) => ({
                    id: sp.id || `sub-${Date.now()}-${spIdx}`,
                    name: sp.name.trim(),
                    qty: Math.max(1, Number(sp.qty) || 1),
                  }))
              : [];
          const cleanSlots =
            !isNon3D && it.printMode === "multicolor" && Array.isArray(it.filamentSlots)
              ? it.filamentSlots.map((fs, fsIdx) => ({
                  id: fs.id || `slot-${Date.now()}-${fsIdx}`,
                  selectedMaterialId: fs.selectedMaterialId || null,
                  customMaterialType: fs.customMaterialType || "PLA",
                  customColor: fs.customColor || null,
                  customColorHex: fs.customColorHex || null,
                  customPricePerGram:
                    fs.customPricePerGram !== "" &&
                    fs.customPricePerGram !== null &&
                    fs.customPricePerGram !== undefined
                      ? Number(fs.customPricePerGram)
                      : null,
                  weight: Math.max(0, Number(fs.weight) || 0),
                }))
              : [];

          return {
            id: it.id || `item-${Date.now()}-${itemIdx}`,
            name: it.name || (isNon3D ? `Part Tambahan ${itemIdx + 1}` : `Part ${itemIdx + 1}`),
            partType: (isNon3D ? "non_3d" : "3d_print") as "3d_print" | "non_3d",
            printMode: (isNon3D
              ? "single_color"
              : it.printMode === "multicolor"
              ? "multicolor"
              : "single_color") as "single_color" | "multicolor",
            subParts: cleanSubParts,
            filamentSlots: cleanSlots,
            selectedAssetId: isNon3D ? it.selectedAssetId || null : null,
            otherPartCategory: isNon3D ? it.otherPartCategory || "Lainnya" : null,
            unitPrice: isNon3D
              ? it.unitPrice !== "" && it.unitPrice !== null && it.unitPrice !== undefined
                ? Number(it.unitPrice)
                : 0
              : null,
            partNotes: isNon3D ? it.partNotes || null : null,
            selectedMaterialId: isNon3D ? null : it.selectedMaterialId || null,
            customPricePerGram: isNon3D
              ? null
              : it.customPricePerGram !== "" && it.customPricePerGram !== null && it.customPricePerGram !== undefined
              ? Number(it.customPricePerGram)
              : null,
            customColor: isNon3D ? null : it.customColor || null,
            customColorHex: isNon3D ? null : it.customColorHex || null,
            modelWeight: isNon3D ? 0 : filSum?.perSetWeight ?? (Number(it.modelWeight) || 0),
            printingTime: isNon3D ? 0 : Number(it.printingTime) || 0,
            qtyPart: Math.max(1, Number(it.qtyPart) || 1),
            infill: it.infill || "15",
            layerHeight: it.layerHeight || "0.20",
          };
        });

        const baseOpt = {
          id: opt.id || `opt-${idx + 1}`,
          name: (opt.name || `Opsi ${idx + 1}`).trim(),
          sku: opt.sku?.trim() || null,
          optionGroupLabel: (formData.optionGroupLabel || opt.optionGroupLabel || "Ukuran").trim(),
          subOptionGroupLabel: (
            formData.subOptionGroupLabel ||
            opt.subOptionGroupLabel ||
            "Warna"
          ).trim(),
          pricingMode: opt.pricingMode || "total_modal",
          items: processedItems,
          electricityCostPerKwh: costs?.electricityPriceKwh,
          printerPowerWatt: costs?.printerPowerWatt,
          wearCostPerHour: costs?.wearCostPerHour,
          operatorCostPerHour: costs?.operatorRatePerHour,
          operatorMinutes: costs?.operatorMinutes,
          failureRatePercent: costs?.failureRatePct,
          packagingCost: Number(opt.packagingCost) || 0,
          packagingConfig: normalizeOrderPackaging(opt.packagingConfig || {}),
          hardwareCost: Number(opt.hardwareCost) || 0,
          otherPartsCost: Number(costs?.otherPartsCost) || 0,
          totalHardwareCost: Number(costs?.totalHardwareCost) || 0,
          marginMode: opt.marginMode || "margin",
          marginPercent: Math.round(Number(costs?.realMargin ?? opt.marginPercent ?? 60)),
          taxRate: Number(opt.taxRate) || 0,
          manualPrice: Number(opt.manualPrice) > 0 ? Number(opt.manualPrice) : null,
          modelWeight: Number(optWeight),
          printingTime: Number(optTime),
          qtyPart: Number(optQty),
          materialCost: Number(costs?.materialCost) || 0,
          energyCost: Number(costs?.energyCost) || 0,
          wearCost: Number(costs?.wearCost) || 0,
          laborCost: Number(costs?.laborCost) || 0,
          failureCost: Number(costs?.failureCost) || 0,
          baseCost: Number(costs?.baseCost) || 0,
          finalPrice: Number(costs?.actualPrice) || 0,
          suggestedPrice: Number(costs?.suggestedPrice) || 0,
          profit: Number(costs?.profit) || 0,
          netRevenue: Number(costs?.netRevenue) || 0,
        };

        const processedSubOptions: ProductSubOption[] = Array.isArray(opt.subOptions)
          ? opt.subOptions.map((sub, subIdx) => {
              const effOpt = resolveEffectiveOption(baseOpt, sub);
              const subCosts = calculateOptionCosts(effOpt);
              return {
                ...sub,
                id: sub.id || `sub-${idx + 1}-${subIdx + 1}`,
                name: (sub.name || `Sub ${subIdx + 1}`).trim(),
                sku: sub.sku?.trim() || null,
                manualPrice: Number(sub.manualPrice) > 0 ? Number(sub.manualPrice) : null,
                modelWeight: Number(subCosts?.totalWeight ?? optWeight),
                printingTime: Number(subCosts?.totalTime ?? optTime),
                qtyPart: Number(subCosts?.totalQty ?? optQty),
                materialCost: Number(subCosts?.materialCost) || 0,
                materialRetailCost: Number(subCosts?.materialRetailCost) || 0,
                printServiceCost: Number(subCosts?.printServiceCost) || 0,
                retailSubtotal: Number(subCosts?.retailSubtotal) || 0,
                otherPartsCost: Number(subCosts?.otherPartsCost) || 0,
                totalHardwareCost: Number(subCosts?.totalHardwareCost) || 0,
                energyCost: Number(subCosts?.energyCost) || 0,
                wearCost: Number(subCosts?.wearCost) || 0,
                laborCost: Number(subCosts?.laborCost) || 0,
                failureCost: Number(subCosts?.failureCost) || 0,
                baseCost: Number(subCosts?.baseCost) || 0,
                finalPrice: Number(subCosts?.actualPrice) || 0,
                suggestedPrice: Number(subCosts?.suggestedPrice) || 0,
                profit: Number(subCosts?.profit) || 0,
                netRevenue: Number(subCosts?.netRevenue) || 0,
                taxAmount: Number(subCosts?.taxAmount) || 0,
              };
            })
          : [];

        return {
          ...baseOpt,
          subOptions: processedSubOptions,
        };
      });

      const firstLeaf = flattenProductVariantLeaves(processedOptions)[0]?.effectiveOption;
      const defaultOpt = firstLeaf || processedOptions[0];
      const catToSave = formData.category.trim() || "General";
      addCustomCategory(catToSave);

      const payload = {
        name: formData.name.trim(),
        sku: defaultOpt?.sku || formData.sku.trim() || null,
        imageUrl: formData.imageUrl.trim() || null,
        description: formData.description.trim() || null,
        notes: formData.notes.trim() || null,
        referenceLink: formData.referenceLink.trim() || null,
        link1: formData.link1.trim() || null,
        link2: formData.link2.trim() || null,
        category: catToSave,
        modelWeight: defaultOpt?.modelWeight || 0,
        printingTime: defaultOpt?.printingTime || 0,
        materialCost: defaultOpt?.materialCost || 0,
        energyCost: defaultOpt?.energyCost || 0,
        wearCost: defaultOpt?.wearCost || 0,
        packagingCost: defaultOpt?.packagingCost || 0,
        taxRate: defaultOpt?.taxRate || 0,
        finalPrice: defaultOpt?.finalPrice || 0,
        marginPercent: defaultOpt?.marginPercent ?? 60,
        manualPrice: defaultOpt?.manualPrice || null,
        qtyPart: defaultOpt?.qtyPart || 1,
        pricingMode: defaultOpt?.pricingMode || "total_modal",
        items: defaultOpt?.items || [],
        options: processedOptions,
      };

      if (editingProduct) {
        const res = await fetch(`/api/flow/products/${editingProduct.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const json = await res.json();
        if (!json.success) throw new Error(json.error);
        showToast("Produk berhasil diperbarui!");
      } else {
        const res = await fetch("/api/flow/products", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const json = await res.json();
        if (!json.success) throw new Error(json.error);
        showToast("Produk baru berhasil ditambahkan!");
      }

      setIsModalOpen(false);
      setEditingProduct(null);
      loadData();
    } catch (err: any) {
      alert("Gagal menyimpan produk: " + err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Delete Product
  const handleDeleteProduct = async (id: string, name: string) => {
    if (blockDemoAction("Hapus Produk")) return;
    if (!confirm(`Apakah Anda yakin ingin menghapus produk "${name}"?`)) return;

    try {
      const res = await fetch(`/api/flow/products/${id}`, { method: "DELETE" });
      const json = await res.json();
      if (!json.success) throw new Error(json.error);
      showToast(`Produk "${name}" berhasil dihapus.`);
      if (selectedProductDetail?.id === id) setSelectedProductDetail(null);
      loadData();
    } catch (err: any) {
      alert("Gagal menghapus produk: " + err.message);
    }
  };

  // Copy product description to clipboard
  const [copiedDescription, setCopiedDescription] = useState(false);
  const handleCopyDescription = (text: string) => {
    if (!text || !text.trim()) {
      showToast("Produk ini belum memiliki deskripsi");
      return;
    }
    navigator.clipboard.writeText(text.trim());
    setCopiedDescription(true);
    showToast("Deskripsi produk berhasil disalin!");
    setTimeout(() => setCopiedDescription(false), 2000);
  };

  // Helper to build order URL with complete product & option costs (including 2-level Sub-Option & non-3D parts)
  const buildOrderUrl = (
    product: Product,
    opt?: ProductOption | null,
    optIdx = 0,
    subOpt?: ProductSubOption | null
  ) => {
    const resolvedSub = subOpt ?? (opt?.subOptions && opt.subOptions.length > 0 ? opt.subOptions[0] : null);
    const effectiveOpt = opt ? resolveEffectiveOption(opt, resolvedSub) : undefined;
    const sku = resolvedSub?.sku || opt?.sku || product.sku || "";
    const weight =
      resolvedSub?.modelWeight ||
      effectiveOpt?.modelWeight ||
      opt?.modelWeight ||
      product.modelWeight ||
      125;
    const time =
      resolvedSub?.printingTime ||
      effectiveOpt?.printingTime ||
      opt?.printingTime ||
      product.printingTime ||
      4.5;
    const price =
      resolvedSub?.finalPrice ||
      resolvedSub?.manualPrice ||
      opt?.finalPrice ||
      opt?.manualPrice ||
      product.finalPrice ||
      product.manualPrice ||
      0;
    const qtyPart = resolvedSub?.qtyPart || opt?.qtyPart || product.qtyPart || 1;
    const infill = product.infill || "15%";
    const layerHeight = product.layerHeight || "0.20";
    const imageUrl = product.imageUrl || "";
    const packCost = Number(effectiveOpt?.packagingCost ?? opt?.packagingCost ?? product.packagingCost ?? 0) || 0;
    const itemsList = Array.isArray(effectiveOpt?.items)
      ? effectiveOpt!.items
      : Array.isArray(product.items)
      ? product.items
      : [];
    const non3dSum = itemsList.reduce((acc, it) => {
      if (it.partType === "non_3d") {
        return acc + (Math.max(0, Number(it.unitPrice || 0)) * Math.max(1, Number(it.qtyPart || 1)));
      }
      return acc;
    }, 0);
    const totalHdwCost =
      resolvedSub?.totalHardwareCost !== undefined && resolvedSub?.totalHardwareCost !== null
        ? Number(resolvedSub.totalHardwareCost) || 0
        : opt?.totalHardwareCost !== undefined && opt?.totalHardwareCost !== null
        ? Number(opt.totalHardwareCost) || 0
        : (Number(effectiveOpt?.hardwareCost) || 0) + (Number(opt?.otherPartsCost) || non3dSum);

    const baseOptLabel =
      opt?.name && opt.name !== "Default" && opt.name !== "Opsi 1"
        ? opt.name
        : opt && Array.isArray(product.options) && product.options.length > 1
        ? opt.name || `Opsi ${optIdx + 1}`
        : "";

    const variantDisplay = [baseOptLabel, resolvedSub?.name].filter(Boolean).join(" - ");
    const optName = variantDisplay ? `${product.name} (${variantDisplay})` : product.name;

    return `/orders?openNew=true&productId=${encodeURIComponent(
      product.id
    )}&optionId=${encodeURIComponent(opt?.id || "")}&subOptionId=${encodeURIComponent(
      resolvedSub?.id || ""
    )}&modelName=${encodeURIComponent(
      optName
    )}&sku=${encodeURIComponent(
      sku !== "-" ? sku : ""
    )}&weight=${weight}&time=${time}&price=${price}&imageUrl=${encodeURIComponent(
      imageUrl
    )}&qtyPart=${qtyPart}&infill=${encodeURIComponent(
      infill
    )}&layerHeight=${encodeURIComponent(
      layerHeight
    )}&packagingCost=${packCost}&hardwareCost=${totalHdwCost}`;
  };

  // Copy product specs to clipboard
  const handleCopySpecs = (p: Product) => {
    const itemsList = Array.isArray(p.items) ? p.items : [];
    const non3dParts = itemsList.filter((it) => it.partType === "non_3d");
    const non3dLine =
      non3dParts.length > 0
        ? `Part Tambahan: ${non3dParts
            .map((it) => `${it.name || it.otherPartCategory || "Part"} (${it.qtyPart || 1} pcs)`)
            .join(", ")}\n`
        : "";

    const text = `📦 *${p.name}*
SKU: ${p.sku || "-"}
Kategori: ${p.category || "General"}
Berat Model: ${p.modelWeight}g
Durasi Cetak: ${p.printingTime} jam
Komponen Parts: ${p.qtyPart || 1} pcs
${non3dLine}Harga Jual: ${formatIDR(p.finalPrice)}
${p.description ? `Deskripsi: ${p.description}\n` : ""}${p.referenceLink ? `Ref: ${p.referenceLink}` : ""}`;

    navigator.clipboard.writeText(text);
    showToast("Spesifikasi produk berhasil disalin!");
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

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 space-y-6 overflow-x-hidden">
        {/* Header Section */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                Katalog Produk &amp; Pricing
              </h1>
              <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/30 font-mono">
                {products.length} Model
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-400 mt-1">
              Daftar model 3D siap cetak dengan konfigurasi multi-opsi marketplace, multi-komponen, dan kalkulasi COGS
            </p>
          </div>

          <button
            type="button"
            onClick={openCreateModal}
            className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-lg shadow-rose-600/30 active:scale-95 transition-all shrink-0 cursor-pointer"
            title={isDemo ? "Mode Demo: Hanya Lihat" : "Tambah Produk Baru"}
          >
            <Plus className="w-4 h-4 stroke-[3]" />
            <span>{isDemo ? "🔒 + Tambah Produk (Demo)" : "+ Tambah Produk Baru"}</span>
          </button>
        </div>
        {/* Category Filter & Search Bar */}
        <div className="flex flex-col md:flex-row gap-3 bg-slate-900/50 p-3.5 rounded-2xl border border-slate-800 shadow-md md:items-center justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              placeholder="Cari berdasarkan nama produk, SKU, atau deskripsi..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-10 pr-4 py-2 text-xs rounded-xl bg-slate-950 border border-slate-800 text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-rose-500/30 focus:border-rose-500"
            />
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0 scrollbar-none">
            <div className="flex items-center gap-1.5 shrink-0">
              {categories.map((cat) => (
                <button
                  key={cat}
                  onClick={() => setActiveCategoryTab(cat)}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all border ${
                    activeCategoryTab === cat
                      ? "bg-rose-600 text-white border-rose-500 shadow-sm"
                      : "bg-slate-950 text-slate-400 border-slate-800 hover:text-white hover:border-slate-700"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={openCreateModal}
              className="px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold whitespace-nowrap flex items-center gap-1.5 shadow-md shadow-rose-600/30 transition-all shrink-0 ml-auto"
            >
              <Plus className="w-3.5 h-3.5 stroke-[3]" />
              <span>+ Tambah Produk</span>
            </button>
          </div>
        </div>

        {/* Product Cards List (Identik dengan GooFlow) */}
        {loading ? (
          <div className="text-center py-24 bg-slate-900/40 rounded-3xl border border-slate-800 text-slate-400 text-sm animate-pulse flex flex-col items-center justify-center gap-3">
            <Package className="w-8 h-8 text-rose-500 animate-bounce" />
            <span>Memuat katalog produk 3D...</span>
          </div>
        ) : error ? (
          <div className="p-6 bg-rose-950/40 text-rose-300 rounded-3xl border border-rose-800 text-sm">
            {error}
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="py-20 text-center text-slate-500 border border-dashed border-slate-800 rounded-3xl bg-slate-900/30">
            <Package className="w-12 h-12 mx-auto mb-3 opacity-30 text-slate-400" />
            <p className="text-base font-bold text-slate-300">Tidak ada produk dalam kategori ini</p>
            <p className="text-xs text-slate-500 mt-1">
              Gunakan tombol &quot;+ Tambah Produk Baru&quot; untuk menambahkan model baru.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4">
            {filteredProducts.map((product) => {
              const hasMultipleItems =
                Array.isArray(product.items) && product.items.length > 1;
              const isExpanded = expandedProductItems === product.id;
              const variantLeaves = flattenProductVariantLeaves(product.options);
              const hasAnySubOptions = Boolean(
                Array.isArray(product.options) &&
                  product.options.some((o) => Array.isArray(o.subOptions) && o.subOptions.length > 0)
              );
              const hasMultipleOptions =
                (Array.isArray(product.options) && product.options.length > 1) ||
                variantLeaves.length > 1;

              const optionPrices =
                variantLeaves.length > 1
                  ? variantLeaves
                      .map((lv) =>
                        Number(
                          lv.subOption?.finalPrice ||
                            lv.parentOption.finalPrice ||
                            lv.effectiveOption.manualPrice ||
                            0
                        )
                      )
                      .filter((p) => p > 0)
                  : [];
              const minPrice =
                optionPrices.length > 0 ? Math.min(...optionPrices) : product.finalPrice;
              const maxPrice =
                optionPrices.length > 0 ? Math.max(...optionPrices) : product.finalPrice;
              const hasPriceRange = optionPrices.length > 1 && minPrice !== maxPrice;

              return (
                <div
                  key={product.id}
                  onClick={() => {
                    setSelectedProductDetail(product);
                    setDetailActiveOptionIndex(0);
                    setDetailActiveSubOptionIndex(0);
                  }}
                  className="bg-slate-900/80 rounded-2xl p-4 sm:p-5 border border-slate-800 shadow-xl group hover:border-rose-500/40 transition-all cursor-pointer relative overflow-hidden"
                >
                  <div className="flex flex-col sm:flex-row gap-4">
                    {/* Product Image Thumbnail */}
                    <div
                      onClick={(e) => {
                        e.stopPropagation();
                        if (product.imageUrl) setViewingImage(product.imageUrl);
                      }}
                      className="h-24 w-24 rounded-2xl bg-slate-950 border border-slate-800 overflow-hidden shrink-0 relative group/img shadow-inner"
                    >
                      {product.imageUrl ? (
                        <>
                          <img
                            src={product.imageUrl}
                            alt={product.name}
                            className="w-full h-full object-cover transition-transform group-hover/img:scale-110"
                            onError={(e) => {
                              (e.currentTarget as HTMLImageElement).style.display = "none";
                            }}
                          />
                          <div className="absolute inset-0 bg-black/30 opacity-0 group-hover/img:opacity-100 transition-opacity flex items-center justify-center">
                            <Maximize2 className="w-4 h-4 text-white" />
                          </div>
                        </>
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-slate-700">
                          <Package className="w-8 h-8 opacity-40" />
                        </div>
                      )}
                    </div>

                    {/* Details Main */}
                    <div className="flex-1 min-w-0">
                      <div className="flex justify-between items-start gap-2">
                        <div className="relative flex-1 min-w-0">
                          <h3
                            onClick={(e) => {
                              if (product.link1 || product.link2) {
                                e.stopPropagation();
                                setActiveLinkMenu(
                                  activeLinkMenu === product.id ? null : product.id
                                );
                              }
                            }}
                            className={`font-bold text-base text-white truncate pr-6 group-hover:text-rose-300 transition-colors ${
                              product.link1 || product.link2 ? "hover:underline cursor-pointer" : ""
                            }`}
                          >
                            {product.name}
                            {(product.link1 || product.link2) && (
                              <Link2 className="w-3.5 h-3.5 inline ml-1.5 opacity-60 text-rose-400" />
                            )}
                          </h3>

                          {/* Marketplace Quick Dropdown */}
                          {activeLinkMenu === product.id && (
                            <div
                              onMouseLeave={() => setActiveLinkMenu(null)}
                              onClick={(e) => e.stopPropagation()}
                              className="absolute left-0 top-full mt-2 z-50 bg-slate-900 border border-slate-800 rounded-xl shadow-2xl py-1.5 min-w-[150px] animate-in fade-in"
                            >
                              {product.link1 && (
                                <a
                                  href={product.link1}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="flex items-center gap-2 px-3.5 py-2 text-xs font-bold text-emerald-400 hover:bg-emerald-500/10 transition-colors"
                                >
                                  <Store className="w-3.5 h-3.5" />
                                  <span>TOKOPEDIA</span>
                                </a>
                              )}
                              {product.link2 && (
                                <a
                                  href={product.link2}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="flex items-center gap-2 px-3.5 py-2 text-xs font-bold text-orange-400 hover:bg-orange-500/10 transition-colors"
                                >
                                  <ShoppingBag className="w-3.5 h-3.5" />
                                  <span>SHOPEE</span>
                                </a>
                              )}
                            </div>
                          )}
                        </div>

                        {/* Top-Right Action Buttons */}
                        <div
                          className="flex items-center gap-1.5 shrink-0"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            onClick={() => handleCopySpecs(product)}
                            className="p-1.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-400 hover:text-white hover:border-slate-700 transition-all shadow-sm"
                            title="Salin Spesifikasi Teks"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => openEditModal(product)}
                            className="p-1.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-400 hover:text-rose-400 hover:border-rose-500/40 transition-all shadow-sm"
                            title="Edit Produk"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleDeleteProduct(product.id, product.name)}
                            className="p-1.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-400 hover:text-rose-400 hover:border-rose-500/40 transition-all shadow-sm"
                            title="Hapus Produk"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Badges Row */}
                      <div className="flex flex-wrap items-center gap-2 my-2">
                        {hasMultipleOptions && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/15 border border-rose-500/30 text-rose-300 font-mono">
                            <Layers className="w-3 h-3" />
                            {hasAnySubOptions
                              ? `${product.options?.length || 1} ${
                                  product.options?.[0]?.optionGroupLabel || "Opsi"
                                } • ${variantLeaves.length} Varian`
                              : `${product.options!.length} Opsi`}
                          </span>
                        )}

                        <span className="text-xs text-slate-500 font-mono bg-slate-950 px-2 py-0.5 rounded border border-slate-800">
                          {product.sku || "NO-SKU"}
                        </span>

                        <span className="text-xs text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20 font-bold">
                          {product.category || "General"}
                        </span>

                        {product.referenceLink && (
                          <a
                            href={
                              product.referenceLink.startsWith("http")
                                ? product.referenceLink
                                : `https://${product.referenceLink}`
                            }
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex items-center gap-1 text-[11px] text-sky-400 hover:text-sky-300 font-mono hover:underline bg-sky-500/10 px-2 py-0.5 rounded border border-sky-500/20"
                            title="Buka Model Referensi"
                          >
                            <ExternalLink className="w-3 h-3" />
                            <span>Model Ref</span>
                          </a>
                        )}
                      </div>

                      {/* Mini Option Pills Preview */}
                      {hasMultipleOptions && (
                        <div className="flex flex-wrap gap-1.5 mb-2.5">
                          {product.options!.map((opt, oIdx) => (
                            <span
                              key={opt.id || oIdx}
                              className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg text-[10px] bg-slate-950 border border-slate-800 text-slate-300"
                            >
                              <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0"></span>
                              <span className="font-medium truncate max-w-[120px]">
                                {opt.name || `Opsi ${oIdx + 1}`}
                              </span>
                              {opt.sku && (
                                <span className="font-mono text-slate-500">({opt.sku})</span>
                              )}
                            </span>
                          ))}
                        </div>
                      )}

                      {/* Description Snippet Preview */}
                      {(product.description || product.notes) && (
                        <p className="text-[11px] text-slate-400 line-clamp-2 leading-relaxed mb-2 italic font-sans">
                          {product.description || product.notes}
                        </p>
                      )}

                      {/* Specs Row & Price / Cart */}
                      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800/80">
                        <div className="flex flex-wrap items-center gap-3 text-xs font-mono text-slate-400">
                          <div className="flex items-center gap-1">
                            <Scale className="w-3.5 h-3.5 text-slate-500" />
                            <span>{product.modelWeight}g</span>
                          </div>
                          <div className="flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5 text-slate-500" />
                            <span>{product.printingTime}h</span>
                          </div>
                          <div className="flex items-center gap-1 text-amber-400 font-bold">
                            <span>{product.qtyPart || 1} parts</span>
                          </div>

                          {product.taxRate > 0 && (
                            <span className="text-[10px] text-rose-400 bg-rose-500/10 px-1.5 py-0.5 rounded border border-rose-500/20">
                              Tax {product.taxRate}%
                            </span>
                          )}

                          {product.items && product.items.length === 1 && (() => {
                            const singleIt = product.items[0];
                            if (!singleIt) return null;
                            if (singleIt.partType === "non_3d") {
                              return (
                                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-cyan-500/10 border border-cyan-500/30 text-[10px] text-cyan-300 font-sans font-semibold">
                                  <Puzzle className="w-3 h-3 shrink-0" />
                                  <span className="truncate max-w-[140px]">
                                    {singleIt.otherPartCategory || "Part Tambahan"} ({formatIDR(Number(singleIt.unitPrice || 0))}/pcs)
                                  </span>
                                </span>
                              );
                            }

                            const filSum = compute3DPartFilamentSummary(singleIt, materials);
                            if (filSum.isMulticolor) {
                              return (
                                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-purple-500/10 border border-purple-500/30 text-[10px] text-purple-200 font-sans">
                                  <span className="flex items-center -space-x-1">
                                    {filSum.slots.slice(0, 4).map((sl) => (
                                      <span
                                        key={sl.id}
                                        className="w-2.5 h-2.5 rounded-full border border-slate-900 inline-block shadow-xs"
                                        style={{ backgroundColor: sl.colorHex }}
                                        title={sl.label}
                                      />
                                    ))}
                                  </span>
                                  <span className="truncate max-w-[150px] font-semibold">
                                    Multicolor ({filSum.slots.length} Warna
                                    {singleIt.subParts && singleIt.subParts.length > 0
                                      ? ` • ${singleIt.subParts.length} Part`
                                      : ""}
                                    )
                                  </span>
                                </span>
                              );
                            }

                            const itemMat = materials.find((m) => m.id === singleIt.selectedMaterialId);
                            const colorHex = itemMat?.colorHex || singleIt.customColorHex || (singleIt.customColor ? "#a855f7" : null);
                            const colorLabel = itemMat
                              ? `${itemMat.color} (${itemMat.brand})`
                              : singleIt.customColor
                              ? `Kustom: ${singleIt.customColor}`
                              : null;

                            if (!colorLabel && (!singleIt.subParts || singleIt.subParts.length === 0)) return null;

                            return (
                              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-slate-900 border border-slate-800 text-[10px] text-slate-300 font-sans">
                                {colorLabel && (
                                  <span
                                    className="w-2.5 h-2.5 rounded-full border border-white/20 inline-block shrink-0 shadow-xs"
                                    style={{ backgroundColor: colorHex || "#64748b" }}
                                  />
                                )}
                                <span className="truncate max-w-[150px]">
                                  {colorLabel || "1 Warna"}
                                  {singleIt.subParts && singleIt.subParts.length > 0
                                    ? ` • ${singleIt.subParts.length} Part`
                                    : ""}
                                </span>
                              </span>
                            );
                          })()}

                          {product.items && product.items.length > 1 && product.items.some((it) => it.partType === "non_3d") && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-cyan-500/10 border border-cyan-500/30 text-cyan-300 font-sans">
                              <Puzzle className="w-3 h-3" />
                              +{product.items.filter((it) => it.partType === "non_3d").length} Part Lain
                            </span>
                          )}

                          {hasMultipleItems && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setExpandedProductItems(isExpanded ? null : product.id);
                              }}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/10 border border-rose-500/30 text-rose-300 hover:bg-rose-500/20 transition-colors"
                            >
                              <span>{product.items!.length} Komponen</span>
                              {isExpanded ? (
                                <ChevronUp className="w-3 h-3" />
                              ) : (
                                <ChevronDown className="w-3 h-3" />
                              )}
                            </button>
                          )}
                        </div>

                        <div
                          className="flex flex-wrap items-center gap-2 sm:gap-2.5 shrink-0"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <span className="text-rose-400 font-black font-mono text-base mr-1">
                            {hasPriceRange
                              ? `${formatIDR(minPrice)} - ${formatIDR(maxPrice)}`
                              : formatIDR(product.finalPrice)}
                          </span>

                          <button
                            type="button"
                            onClick={() => {
                              setSelectedProductDetail(product);
                              setDetailActiveOptionIndex(0);
                              setDetailActiveSubOptionIndex(0);
                            }}
                            className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white text-xs font-bold transition-all flex items-center gap-1.5 border border-slate-700/80 shadow-sm"
                            title="Buka Detail & Spesifikasi Produk"
                          >
                            <Eye className="w-3.5 h-3.5 text-slate-400" />
                            <span>Detail</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => openEditModal(product)}
                            className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white text-xs font-bold transition-all flex items-center gap-1.5 border border-slate-700/80 shadow-sm"
                            title="Edit Konfigurasi Produk Ini"
                          >
                            <Edit2 className="w-3.5 h-3.5 text-rose-400" />
                            <span>Edit</span>
                          </button>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (hasMultipleOptions) {
                                setOrderModalParentIndex(0);
                                setOrderModalSubIndex(0);
                                setOrderOptionModalProduct(product);
                              } else {
                                router.push(
                                  buildOrderUrl(
                                    product,
                                    product.options?.[0],
                                    0,
                                    product.options?.[0]?.subOptions?.[0]
                                  )
                                );
                              }
                            }}
                            className="bg-rose-600/25 hover:bg-rose-600/40 text-rose-300 hover:text-rose-200 border border-rose-500/30 px-3 py-1.5 rounded-xl transition-all active:scale-95 flex items-center gap-1.5 text-xs font-bold shadow-sm"
                            title="Buka di Tambah Pesanan Baru"
                          >
                            <ShoppingCart className="w-3.5 h-3.5" />
                            <span>Cetak Pesanan</span>
                          </button>
                        </div>
                      </div>

                      {/* Expandable Multi-Item Breakdown */}
                      {hasMultipleItems && isExpanded && (
                        <div
                          className="mt-3 pt-3 border-t border-slate-800 space-y-2 animate-in fade-in"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                            Rincian Komponen Model ({product.items!.length})
                          </p>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {product.items!.map((it, idx) => {
                              if (it.partType === "non_3d") {
                                const unitP = Number(it.unitPrice || 0);
                                const qP = Math.max(1, Number(it.qtyPart || 1));
                                return (
                                  <div
                                    key={it.id || idx}
                                    className="bg-slate-950 border border-cyan-500/30 rounded-xl p-2.5 text-xs flex justify-between items-center"
                                  >
                                    <div className="min-w-0 pr-2">
                                      <div className="flex items-center gap-1.5 flex-wrap">
                                        <div className="font-bold text-white truncate max-w-[130px]">
                                          {it.name || `Part Tambahan ${idx + 1}`}
                                        </div>
                                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-cyan-500/15 border border-cyan-500/30 text-[10px] text-cyan-300 font-semibold shrink-0">
                                          <Puzzle className="w-2.5 h-2.5" />
                                          <span className="truncate max-w-[90px]">
                                            {it.otherPartCategory || "Part Lain"}
                                          </span>
                                        </span>
                                      </div>
                                      <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                                        {formatIDR(unitP)}/pcs • Sub: {formatIDR(unitP * qP)}
                                        {it.partNotes ? ` • ${it.partNotes}` : ""}
                                      </div>
                                    </div>
                                    <span className="text-[10px] bg-slate-900 text-cyan-300 font-mono font-bold px-2 py-0.5 rounded border border-slate-800 shrink-0">
                                      {qP} pcs
                                    </span>
                                  </div>
                                );
                              }

                              const filSum = compute3DPartFilamentSummary(it, materials);
                              const itemMat = materials.find((m) => m.id === it.selectedMaterialId);
                              const colorHex = itemMat?.colorHex || it.customColorHex || (it.customColor ? "#a855f7" : "#64748b");
                              const colorLabel = itemMat
                                ? `${itemMat.color} (${itemMat.brand})`
                                : it.customColor
                                ? `Kustom: ${it.customColor}`
                                : "Kustom";

                              return (
                                <div
                                  key={it.id || idx}
                                  className={`bg-slate-950 rounded-xl p-2.5 text-xs flex justify-between items-start gap-2 border ${
                                    filSum.isMulticolor ? "border-purple-500/30" : "border-slate-800"
                                  }`}
                                >
                                  <div className="min-w-0 pr-2 space-y-1">
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                      <div className="font-bold text-white truncate max-w-[150px]">
                                        {it.name || `Komponen ${idx + 1}`}
                                      </div>
                                      {filSum.isMulticolor ? (
                                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-purple-500/15 border border-purple-500/30 text-[10px] text-purple-200 shrink-0">
                                          <span className="flex items-center -space-x-1">
                                            {filSum.slots.slice(0, 4).map((sl) => (
                                              <span
                                                key={sl.id}
                                                className="w-2 h-2 rounded-full border border-slate-900 inline-block"
                                                style={{ backgroundColor: sl.colorHex }}
                                              />
                                            ))}
                                          </span>
                                          <span>Multicolor ({filSum.slots.length})</span>
                                        </span>
                                      ) : (
                                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-900 border border-slate-800 text-[10px] text-slate-300 shrink-0">
                                          <span
                                            className="w-2 h-2 rounded-full border border-white/20 inline-block shrink-0 shadow-xs"
                                            style={{ backgroundColor: colorHex }}
                                          />
                                          <span className="truncate max-w-[90px]">{colorLabel}</span>
                                        </span>
                                      )}
                                    </div>
                                    <div className="text-[10px] text-slate-400 font-mono">
                                      {filSum.perSetWeight}g • {it.printingTime} jam
                                      {filSum.isMulticolor && (
                                        <span className="block text-[9px] text-purple-300/90 mt-0.5 font-sans">
                                          {filSum.slots.map((s) => `${s.label} (${s.weight}g)`).join(" • ")}
                                        </span>
                                      )}
                                    </div>
                                    {it.subParts && it.subParts.length > 0 && (
                                      <div className="flex flex-wrap gap-1 pt-0.5">
                                        {it.subParts.map((sp, spIdx) => (
                                          <span
                                            key={sp.id || spIdx}
                                            className="text-[9px] px-1.5 py-0.5 rounded bg-slate-900 border border-slate-800 text-slate-300"
                                          >
                                            {sp.name} ({sp.qty}x)
                                          </span>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                  <span className="text-[10px] bg-slate-900 text-amber-400 font-mono font-bold px-2 py-0.5 rounded border border-slate-800 shrink-0">
                                    {it.qtyPart || 1} pcs
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {/* ==================================================================== */}
      {/* PRODUCT DETAIL MODAL                                                 */}
      {/* ==================================================================== */}
      {selectedProductDetail && (() => {
        const fallbackOption: ProductOption = {
          id: "opt-1",
          name: selectedProductDetail.name || "Opsi 1",
          sku: selectedProductDetail.sku || "",
          pricingMode:
            (selectedProductDetail.pricingMode as "total_modal" | "per_item") ||
            "total_modal",
          items: Array.isArray(selectedProductDetail.items) ? selectedProductDetail.items : [],
          packagingCost: selectedProductDetail.packagingCost || 0,
          taxRate: selectedProductDetail.taxRate || 0,
          marginPercent: selectedProductDetail.marginPercent || 60,
          modelWeight: selectedProductDetail.modelWeight || 0,
          printingTime: selectedProductDetail.printingTime || 0,
          qtyPart: selectedProductDetail.qtyPart || 1,
          materialCost: selectedProductDetail.materialCost || 0,
          energyCost: selectedProductDetail.energyCost || 0,
          wearCost: selectedProductDetail.wearCost || 0,
          finalPrice: selectedProductDetail.finalPrice || 0,
          selectedMaterialId: selectedProductDetail.selectedMaterialId || "",
        };

        const detailOptions =
          Array.isArray(selectedProductDetail.options) &&
          selectedProductDetail.options.length > 0
            ? selectedProductDetail.options
            : [fallbackOption];

        const rawActiveOption: ProductOption =
          detailOptions[detailActiveOptionIndex] ?? detailOptions[0] ?? fallbackOption;
        const detailSubOptions: ProductSubOption[] = Array.isArray(rawActiveOption.subOptions)
          ? rawActiveOption.subOptions
          : [];
        const activeDetailSubOption: ProductSubOption | null =
          detailSubOptions.length > 0
            ? detailSubOptions[detailActiveSubOptionIndex] ?? detailSubOptions[0] ?? null
            : null;
        const activeDetailOption: ProductOption = resolveEffectiveOption(
          rawActiveOption,
          activeDetailSubOption
        );
        const detailItems =
          Array.isArray(activeDetailOption.items) && activeDetailOption.items.length > 0
            ? activeDetailOption.items
            : Array.isArray(selectedProductDetail.items) && selectedProductDetail.items.length > 0
            ? selectedProductDetail.items
            : [
                {
                  id: "item-1",
                  name: selectedProductDetail.name || "Komponen 1",
                  selectedMaterialId: selectedProductDetail.selectedMaterialId,
                  infill: selectedProductDetail.infill || "15",
                  layerHeight: selectedProductDetail.layerHeight || "0.20",
                  modelWeight: activeDetailOption.modelWeight || selectedProductDetail.modelWeight || 0,
                  printingTime: activeDetailOption.printingTime || selectedProductDetail.printingTime || 0,
                  qtyPart: activeDetailOption.qtyPart || selectedProductDetail.qtyPart || 1,
                },
              ];

        const detailCosts = calculateOptionCosts(activeDetailOption);

        return (
          <div
            className="fixed inset-0 z-[200] flex items-center justify-center p-3 sm:p-6 bg-black/85 backdrop-blur-md overflow-y-auto animate-in fade-in duration-200"
            onClick={() => setSelectedProductDetail(null)}
          >
            <div
              className="bg-slate-900 border border-slate-800 w-full max-w-3xl rounded-3xl p-5 sm:p-6 shadow-2xl max-h-[92vh] overflow-y-auto space-y-5 animate-in zoom-in-95 duration-200 text-slate-100"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div className="flex items-center justify-between border-b border-slate-800 pb-4">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-slate-950 border border-slate-800 overflow-hidden flex items-center justify-center shrink-0">
                    {selectedProductDetail.imageUrl ? (
                      <img
                        src={selectedProductDetail.imageUrl}
                        alt={selectedProductDetail.name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Package className="w-6 h-6 text-slate-600" />
                    )}
                  </div>
                  <div>
                    <h3 className="font-black text-lg text-white">
                      {selectedProductDetail.name}
                    </h3>
                    <p className="text-[11px] text-slate-400 font-mono">
                      SKU: {activeDetailOption.sku || selectedProductDetail.sku || "NO-SKU"} • Kategori:{" "}
                      {selectedProductDetail.category || "General"}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedProductDetail(null)}
                  className="w-8 h-8 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white flex items-center justify-center transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* 2-Level Option Selector (Tingkat 1 + Tingkat 2) */}
              {(detailOptions.length > 1 || detailSubOptions.length > 0) && (
                <div className="space-y-2.5 pb-3 border-b border-slate-800">
                  {detailOptions.length > 1 && (
                    <div className="space-y-1">
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">
                        Pilih {rawActiveOption.optionGroupLabel || "Opsi"}:
                      </span>
                      <div className="flex gap-2 overflow-x-auto pb-0.5">
                        {detailOptions.map((opt, oIdx) => (
                          <button
                            key={opt.id || oIdx}
                            type="button"
                            onClick={() => {
                              setDetailActiveOptionIndex(oIdx);
                              setDetailActiveSubOptionIndex(0);
                            }}
                            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                              detailActiveOptionIndex === oIdx
                                ? "bg-rose-600 text-white shadow-sm"
                                : "bg-slate-950 text-slate-400 border border-slate-800 hover:text-white"
                            }`}
                          >
                            {opt.name || `Opsi ${oIdx + 1}`}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {detailSubOptions.length > 0 && (
                    <div className="space-y-1">
                      <span className="text-[10px] font-bold uppercase text-purple-300 block">
                        Pilih {rawActiveOption.subOptionGroupLabel || "Sub-Opsi"}:
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {detailSubOptions.map((sub, sIdx) => {
                          const preview = getSubOptionColorPreview(
                            sub,
                            materials,
                            rawActiveOption.items?.find((it) => it.partType !== "non_3d")
                          );
                          return (
                            <button
                              key={sub.id || sIdx}
                              type="button"
                              onClick={() => setDetailActiveSubOptionIndex(sIdx)}
                              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                                detailActiveSubOptionIndex === sIdx
                                  ? "bg-purple-600/25 border-purple-400 text-white shadow-sm"
                                  : "bg-slate-950 text-slate-400 border-slate-800 hover:text-white"
                              }`}
                            >
                              <span className="flex items-center -space-x-1">
                                {preview.dots.slice(0, 3).map((hex, dIdx) => (
                                  <span
                                    key={dIdx}
                                    className="w-2.5 h-2.5 rounded-full border border-slate-900 inline-block"
                                    style={{ backgroundColor: hex }}
                                  />
                                ))}
                              </span>
                              <span>{sub.name}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Pricing & Financial Summary */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="bg-slate-950 p-3 rounded-2xl border border-slate-800">
                  <span className="text-[10px] text-slate-500 uppercase font-bold block">
                    Harga Jual Efektif
                  </span>
                  <span className="text-lg font-black font-mono text-rose-400">
                    {formatIDR(detailCosts ? detailCosts.actualPrice : (activeDetailOption.finalPrice ?? selectedProductDetail.finalPrice ?? 0))}
                  </span>
                </div>

                <div className="bg-slate-950 p-3 rounded-2xl border border-slate-800">
                  <span className="text-[10px] text-slate-500 uppercase font-bold block">
                    Total Modal HPP
                  </span>
                  <span className="text-lg font-black font-mono text-slate-200">
                    {formatIDR(detailCosts ? detailCosts.totalBaseCost : (activeDetailOption.baseCost ?? 0))}
                  </span>
                </div>

                <div className="bg-slate-950 p-3 rounded-2xl border border-slate-800">
                  <span className="text-[10px] text-slate-500 uppercase font-bold block">
                    Estimasi Laba Bersih
                  </span>
                  <span className="text-lg font-black font-mono text-emerald-400">
                    {formatIDR(detailCosts ? detailCosts.profit : 0)}
                  </span>
                </div>

                <div className="bg-slate-950 p-3 rounded-2xl border border-slate-800">
                  <span className="text-[10px] text-slate-500 uppercase font-bold block">
                    Margin Bersih Riil
                  </span>
                  <span className="text-lg font-black font-mono text-emerald-400">
                    {detailCosts ? `${detailCosts.realMargin.toFixed(1)}%` : `${activeDetailOption.marginPercent ?? 60}%`}
                  </span>
                </div>
              </div>

              {/* Retail Pricing Structure (Marketplace & Direct) */}
              <div className="bg-slate-950/70 p-4 rounded-2xl border border-slate-800 space-y-3">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider block">
                    Struktur Tarif Penjualan Jasa Cetak Retail (Marketplace &amp; Direct)
                  </span>
                  <span className="text-[11px] font-mono font-bold text-rose-400">
                    Subtotal Jasa Cetak: {formatIDR(detailCosts ? detailCosts.retailSubtotal : (activeDetailOption.finalPrice || 0))}
                  </span>
                </div>

                {/* Multi-segment Retail Proportion Bar */}
                {detailCosts && detailCosts.retailSubtotal > 0 && (
                  <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden flex">
                    <div
                      style={{ width: `${detailCosts.costBreakdown.matPct}%` }}
                      className="bg-rose-500 h-full"
                      title={`Bahan Baku Retail: ${detailCosts.costBreakdown.matPct}%`}
                    />
                    <div
                      style={{ width: `${detailCosts.costBreakdown.printPct}%` }}
                      className="bg-amber-500 h-full"
                      title={`Biaya Cetak Retail: ${detailCosts.costBreakdown.printPct}%`}
                    />
                    <div
                      style={{ width: `${detailCosts.costBreakdown.packPct}%` }}
                      className="bg-cyan-500 h-full"
                      title={`Kemasan & Aksesoris: ${detailCosts.costBreakdown.packPct}%`}
                    />
                  </div>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                  <div className="bg-slate-900/80 p-2.5 rounded-xl border border-slate-800/80">
                    <div className="flex items-center justify-between text-[10px] text-slate-400 font-bold mb-1">
                      <span className="flex items-center gap-1">
                        <span className="w-2 h-2 rounded-full bg-rose-500 inline-block" /> 1. Bahan Baku (Retail)
                      </span>
                      <span>{detailCosts?.costBreakdown?.matPct || 0}%</span>
                    </div>
                    <span className="font-mono font-bold text-slate-200 text-sm block">
                      {formatIDR(detailCosts ? detailCosts.materialRetailCost : 0)}
                    </span>
                    <span className="text-[10px] text-slate-500 font-mono">
                      {detailCosts?.totalWeight || 0}g × Rp {detailCosts?.retailRateGram || 400}/g
                    </span>
                  </div>

                  <div className="bg-slate-900/80 p-2.5 rounded-xl border border-slate-800/80">
                    <div className="flex items-center justify-between text-[10px] text-slate-400 font-bold mb-1">
                      <span className="flex items-center gap-1">
                        <span className="w-2 h-2 rounded-full bg-amber-500 inline-block" /> 2. Biaya Cetak (Retail)
                      </span>
                      <span>{detailCosts?.costBreakdown?.printPct || 0}%</span>
                    </div>
                    <span className="font-mono font-bold text-slate-200 text-sm block">
                      {formatIDR(detailCosts ? detailCosts.printServiceCost : 0)}
                    </span>
                    <span className="text-[10px] text-slate-500 font-mono">
                      {detailCosts?.totalTime || 0} jam × Rp {detailCosts?.retailRateHour || 3000}/jam
                    </span>
                  </div>

                  <div className="bg-slate-900/80 p-2.5 rounded-xl border border-slate-800/80">
                    <div className="flex items-center justify-between text-[10px] text-slate-400 font-bold mb-1">
                      <span className="flex items-center gap-1">
                        <span className="w-2 h-2 rounded-full bg-cyan-500 inline-block" /> 3. Kemasan &amp; Part
                      </span>
                      <span>{detailCosts?.costBreakdown?.packPct || 0}%</span>
                    </div>
                    <span className="font-mono font-bold text-slate-200 text-sm block">
                      {formatIDR(detailCosts ? detailCosts.packagingTotal : Number(activeDetailOption.packagingCost || 0))}
                    </span>
                    <span className="text-[10px] text-slate-500 font-mono">
                      {detailCosts && detailCosts.otherPartsCost > 0
                        ? `Box + Part Lain (${formatIDR(detailCosts.otherPartsCost)})`
                        : "Box + Aksesoris"}
                    </span>
                  </div>

                  <div className="bg-slate-900/80 p-2.5 rounded-xl border border-rose-500/30">
                    <div className="flex items-center justify-between text-[10px] text-rose-300 font-bold mb-1">
                      <span className="flex items-center gap-1">
                        <Coins className="w-3 h-3 text-rose-400" /> Subtotal Jasa
                      </span>
                      <span className="text-emerald-400">100%</span>
                    </div>
                    <span className="font-mono font-bold text-rose-400 text-sm block">
                      {formatIDR(detailCosts ? detailCosts.retailSubtotal : 0)}
                    </span>
                    <span className="text-[10px] text-slate-500 font-mono">
                      Dasar harga jual
                    </span>
                  </div>
                </div>

                {/* HPP & Net Profit Performance Note */}
                {detailCosts && (
                  <div className="pt-2 border-t border-slate-800/80 flex flex-wrap items-center justify-between text-[11px] text-slate-400">
                    <span>
                      Modal Produksi Farm (HPP Riil): <strong className="text-slate-200 font-mono">{formatIDR(detailCosts.realProductionCost)}</strong>
                    </span>
                    <span>
                      Estimasi Laba Bersih: <strong className="text-emerald-400 font-mono">{formatIDR(detailCosts.profit)}</strong> ({detailCosts.realMargin.toFixed(1)}% margin)
                    </span>
                  </div>
                )}
              </div>

              {/* Components List */}
              {detailItems.length > 0 && (
                <div className="bg-slate-950/70 p-3.5 rounded-2xl border border-slate-800 space-y-2">
                  <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider block">
                    Komponen Parts ({detailItems.length} Bagian)
                  </span>
                  <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                    {detailItems.map((it, idx) => {
                      if (it.partType === "non_3d") {
                        const unitP = Number(it.unitPrice || 0);
                        const qP = Math.max(1, Number(it.qtyPart || 1));
                        return (
                          <div
                            key={it.id || idx}
                            className="bg-slate-900/80 p-2.5 rounded-xl border border-cyan-500/30 flex items-center justify-between text-xs"
                          >
                            <div className="min-w-0 pr-2">
                              <div className="flex items-center gap-2 flex-wrap">
                                <p className="font-bold text-slate-200 truncate">
                                  {it.name || `Part Tambahan ${idx + 1}`}
                                </p>
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-cyan-500/15 border border-cyan-500/30 text-[10px] font-semibold text-cyan-300 shrink-0">
                                  <Puzzle className="w-3 h-3" />
                                  <span>{it.otherPartCategory || "Part Lain"}</span>
                                </span>
                              </div>
                              <p className="text-[10px] text-slate-400 font-mono mt-0.5">
                                {formatIDR(unitP)}/pcs • Subtotal {formatIDR(unitP * qP)}
                                {it.partNotes ? ` • ${it.partNotes}` : ""}
                              </p>
                            </div>
                            <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-cyan-950/60 border border-cyan-500/30 text-cyan-300 shrink-0">
                              {qP} pcs
                            </span>
                          </div>
                        );
                      }

                      const filSum = compute3DPartFilamentSummary(it, materials);
                      const itemMat = materials.find((m) => m.id === it.selectedMaterialId);
                      const colorHex = itemMat?.colorHex || it.customColorHex || (it.customColor ? "#a855f7" : "#64748b");
                      const colorLabel = itemMat
                        ? `${itemMat.color} (${itemMat.brand} ${itemMat.materialType})`
                        : it.customColor
                        ? `Kustom: ${it.customColor}`
                        : "Kustom (Warna Standar)";

                      return (
                        <div
                          key={it.id || idx}
                          className={`bg-slate-900/80 p-2.5 rounded-xl border flex items-start justify-between gap-2 text-xs ${
                            filSum.isMulticolor ? "border-purple-500/30" : "border-slate-800/80"
                          }`}
                        >
                          <div className="min-w-0 pr-2 space-y-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <p className="font-bold text-slate-200 truncate">{it.name || `Part ${idx + 1}`}</p>
                              {filSum.isMulticolor ? (
                                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-purple-500/15 border border-purple-500/30 text-[10px] font-medium text-purple-200 shrink-0">
                                  <span className="flex items-center -space-x-1">
                                    {filSum.slots.slice(0, 5).map((sl) => (
                                      <span
                                        key={sl.id}
                                        className="w-2.5 h-2.5 rounded-full border border-slate-900 inline-block"
                                        style={{ backgroundColor: sl.colorHex }}
                                      />
                                    ))}
                                  </span>
                                  <span>Multicolor ({filSum.slots.length} Warna/Filament)</span>
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-slate-950 border border-slate-800 text-[10px] font-medium text-slate-300 shrink-0">
                                  <span
                                    className="w-2.5 h-2.5 rounded-full border border-white/20 inline-block shrink-0 shadow-xs"
                                    style={{ backgroundColor: colorHex }}
                                  />
                                  <span className="truncate max-w-[160px]">{colorLabel}</span>
                                </span>
                              )}
                            </div>
                            <p className="text-[10px] text-slate-400 font-mono">
                              {filSum.perSetWeight}g • {it.printingTime || 0} jam • infill {it.infill || "15"}%
                            </p>
                            {filSum.isMulticolor && (
                              <div className="flex flex-wrap gap-1 pt-0.5">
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
                            {it.subParts && it.subParts.length > 0 && (
                              <div className="flex flex-wrap gap-1 pt-0.5">
                                {it.subParts.map((sp, spIdx) => (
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
                          <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-slate-800 text-amber-300 shrink-0">
                            {it.qtyPart || 1} pcs
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Description & Notes */}
              {(selectedProductDetail.description || selectedProductDetail.notes) ? (
                <div className="bg-slate-950 p-4 rounded-2xl border border-slate-800 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5 text-rose-400" />
                      <span>Deskripsi Produk</span>
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        handleCopyDescription(
                          selectedProductDetail.description || selectedProductDetail.notes || ""
                        )
                      }
                      className="px-2.5 py-1 rounded-lg bg-rose-600/20 hover:bg-rose-600/30 text-rose-300 border border-rose-500/30 text-[11px] font-bold flex items-center gap-1.5 transition-all active:scale-95 cursor-pointer shadow-xs"
                      title="Salin Teks Deskripsi ke Clipboard"
                    >
                      {copiedDescription ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                          <span className="text-emerald-400">Deskripsi Disalin!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy Deskripsi</span>
                        </>
                      )}
                    </button>
                  </div>
                  <p className="text-xs text-slate-200 leading-relaxed whitespace-pre-wrap font-sans bg-slate-900/60 p-3 rounded-xl border border-slate-800/80">
                    {selectedProductDetail.description || selectedProductDetail.notes}
                  </p>
                </div>
              ) : (
                <div className="bg-slate-950/60 p-3.5 rounded-2xl border border-dashed border-slate-800 flex items-center justify-between text-xs text-slate-500">
                  <span className="flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-slate-600" />
                    <span>Belum ada deskripsi produk.</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const prodToEdit = selectedProductDetail;
                      setSelectedProductDetail(null);
                      openEditModal(prodToEdit);
                    }}
                    className="text-[11px] text-rose-400 hover:text-rose-300 font-bold"
                  >
                    + Tambah Deskripsi
                  </button>
                </div>
              )}

              {/* Actions Footer */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setSelectedProductDetail(null)}
                  className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white text-xs font-bold transition-all"
                >
                  Tutup
                </button>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      handleCopyDescription(
                        selectedProductDetail.description || selectedProductDetail.notes || ""
                      )
                    }
                    disabled={!selectedProductDetail.description && !selectedProductDetail.notes}
                    className="px-3.5 py-2.5 rounded-xl border border-slate-800 text-slate-300 hover:text-white disabled:opacity-40 disabled:hover:text-slate-300 text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed"
                    title={
                      selectedProductDetail.description || selectedProductDetail.notes
                        ? "Salin Deskripsi Produk ke Clipboard"
                        : "Deskripsi kosong"
                    }
                  >
                    {copiedDescription ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                        <span className="text-emerald-400">Deskripsi Tersalin!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5 text-rose-400" />
                        <span>Copy Deskripsi</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleCopySpecs(selectedProductDetail)}
                    className="px-3.5 py-2.5 rounded-xl border border-slate-800 text-slate-300 hover:text-white text-xs font-bold transition-all flex items-center gap-1.5"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>Salin Specs</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const prodToEdit = selectedProductDetail;
                      setSelectedProductDetail(null);
                      openEditModal(prodToEdit);
                    }}
                    className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold transition-all flex items-center gap-1.5 border border-slate-700 shadow-sm"
                  >
                    <Edit2 className="w-3.5 h-3.5 text-rose-400" />
                    <span>Edit Produk</span>
                  </button>

                  <Link
                    href={buildOrderUrl(
                      selectedProductDetail,
                      rawActiveOption,
                      detailActiveOptionIndex,
                      activeDetailSubOption
                    )}
                    className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold shadow-lg shadow-rose-600/30 transition-all flex items-center gap-1.5"
                  >
                    <ShoppingCart className="w-3.5 h-3.5" />
                    <span>Cetak Pesanan</span>
                  </Link>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ==================================================================== */}
      {/* SELECT PRODUCT OPTION / VARIANT TO ORDER MODAL (SUPPORTS 2 LEVELS)  */}
      {/* ==================================================================== */}
      {orderOptionModalProduct && (() => {
        const opts = orderOptionModalProduct.options || [];
        const safeParentIdx =
          orderModalParentIndex >= 0 && orderModalParentIndex < opts.length
            ? orderModalParentIndex
            : 0;
        const selectedParentOpt = opts[safeParentIdx];
        const subOpts = Array.isArray(selectedParentOpt?.subOptions)
          ? selectedParentOpt!.subOptions
          : [];
        const hasAnyNested = opts.some(
          (o) => Array.isArray(o.subOptions) && o.subOptions.length > 0
        );

        const safeSubIdx =
          orderModalSubIndex >= 0 && orderModalSubIndex < subOpts.length
            ? orderModalSubIndex
            : 0;
        const selectedSubOpt = subOpts[safeSubIdx] || null;
        const resolvedEffOpt = selectedParentOpt
          ? resolveEffectiveOption(selectedParentOpt, selectedSubOpt)
          : null;
        const resolvedCosts = resolvedEffOpt ? calculateOptionCosts(resolvedEffOpt) : null;
        const resolvedPrice =
          selectedSubOpt?.finalPrice ||
          resolvedCosts?.actualPrice ||
          selectedParentOpt?.finalPrice ||
          selectedParentOpt?.manualPrice ||
          orderOptionModalProduct.finalPrice ||
          orderOptionModalProduct.manualPrice ||
          0;
        const resolvedSku =
          selectedSubOpt?.sku || selectedParentOpt?.sku || orderOptionModalProduct.sku || "-";
        const resolvedWeight =
          selectedSubOpt?.modelWeight ||
          resolvedCosts?.totalWeight ||
          selectedParentOpt?.modelWeight ||
          orderOptionModalProduct.modelWeight ||
          125;
        const resolvedTime =
          selectedSubOpt?.printingTime ||
          resolvedCosts?.totalTime ||
          selectedParentOpt?.printingTime ||
          orderOptionModalProduct.printingTime ||
          4.5;

        return (
          <div className="fixed inset-0 z-[220] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
            <div
              className="bg-slate-900 border border-slate-800 w-full max-w-lg rounded-3xl p-6 shadow-2xl space-y-5 animate-in zoom-in-95 duration-200 text-slate-100"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-slate-800 pb-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-rose-600/20 text-rose-400 border border-rose-500/30 flex items-center justify-center">
                    <ShoppingCart className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-bold text-base text-white">
                      Pilih Varian Produk untuk Pesanan
                    </h3>
                    <p className="text-xs text-slate-400">
                      Pilih opsi <strong className="text-rose-300">{orderOptionModalProduct.name}</strong>:
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setOrderOptionModalProduct(null)}
                  className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-xl transition"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {hasAnyNested ? (
                <div className="space-y-4">
                  {/* Step 1: Parent Level */}
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold uppercase text-slate-400 block">
                      1. Pilih {selectedParentOpt?.optionGroupLabel || "Opsi Tingkat 1"}:
                    </label>
                    <div className="flex flex-wrap gap-2">
                      {opts.map((opt, idx) => (
                        <button
                          key={opt.id || idx}
                          type="button"
                          onClick={() => {
                            setOrderModalParentIndex(idx);
                            setOrderModalSubIndex(0);
                          }}
                          className={`px-3 py-2 rounded-xl text-xs font-bold border transition-all ${
                            safeParentIdx === idx
                              ? "bg-rose-600 text-white border-rose-500 shadow-sm"
                              : "bg-slate-950 text-slate-300 border-slate-800 hover:border-slate-700"
                          }`}
                        >
                          {opt.name || `Opsi ${idx + 1}`}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Step 2: Sub-Option Level */}
                  {subOpts.length > 0 && (
                    <div className="space-y-1.5">
                      <label className="text-[10px] font-bold uppercase text-purple-300 block">
                        2. Pilih {selectedParentOpt?.subOptionGroupLabel || "Sub-Opsi Tingkat 2"}:
                      </label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-52 overflow-y-auto pr-1">
                        {subOpts.map((sub, sIdx) => {
                          const preview = getSubOptionColorPreview(
                            sub,
                            materials,
                            selectedParentOpt?.items?.find((it) => it.partType !== "non_3d")
                          );
                          const subEff = selectedParentOpt
                            ? resolveEffectiveOption(selectedParentOpt, sub)
                            : null;
                          const sc = subEff ? calculateOptionCosts(subEff) : null;
                          const sp = Number(
                            sub.finalPrice || sc?.actualPrice || resolvedPrice || 0
                          );

                          return (
                            <button
                              key={sub.id || sIdx}
                              type="button"
                              onClick={() => setOrderModalSubIndex(sIdx)}
                              className={`p-2.5 rounded-xl border text-left flex items-center justify-between gap-2 transition-all ${
                                safeSubIdx === sIdx
                                  ? "bg-purple-600/20 border-purple-400 text-white"
                                  : "bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700"
                              }`}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="flex items-center -space-x-1 shrink-0">
                                  {preview.dots.slice(0, 3).map((hex, dIdx) => (
                                    <span
                                      key={dIdx}
                                      className="w-3 h-3 rounded-full border border-slate-900 inline-block"
                                      style={{ backgroundColor: hex }}
                                    />
                                  ))}
                                </span>
                                <span className="text-xs font-bold truncate">{sub.name}</span>
                              </div>
                              <span className="text-[11px] font-mono font-bold text-rose-300 shrink-0">
                                {formatIDR(sp)}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Summary Card & Confirm */}
                  <div className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-3">
                    <div className="space-y-0.5 text-xs">
                      <div className="font-bold text-white">
                        {[selectedParentOpt?.name, selectedSubOpt?.name].filter(Boolean).join(" - ")}
                      </div>
                      <div className="text-[11px] font-mono text-slate-400">
                        SKU: {resolvedSku} • {resolvedWeight}g • {resolvedTime} jam
                      </div>
                    </div>
                    <div className="text-base font-black font-mono text-rose-400">
                      {formatIDR(Number(resolvedPrice))}
                    </div>
                  </div>

                  <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
                    <button
                      type="button"
                      onClick={() => setOrderOptionModalProduct(null)}
                      className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition"
                    >
                      Batal
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const url = buildOrderUrl(
                          orderOptionModalProduct,
                          selectedParentOpt,
                          safeParentIdx,
                          selectedSubOpt
                        );
                        setOrderOptionModalProduct(null);
                        router.push(url);
                      }}
                      className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold shadow-lg shadow-rose-600/30 transition"
                    >
                      Pilih &amp; Cetak Pesanan &rarr;
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="max-h-[60vh] overflow-y-auto space-y-2.5 pr-1">
                    {opts.map((opt, idx) => {
                      const optName = opt.name || `Opsi ${idx + 1}`;
                      const optSku = opt.sku || orderOptionModalProduct.sku || "-";
                      const optWeight = opt.modelWeight || orderOptionModalProduct.modelWeight || 125;
                      const optTime = opt.printingTime || orderOptionModalProduct.printingTime || 4.5;
                      const optPrice = Number(
                        opt.finalPrice ||
                          opt.manualPrice ||
                          orderOptionModalProduct.finalPrice ||
                          orderOptionModalProduct.manualPrice ||
                          0
                      );
                      const optParts = opt.qtyPart || orderOptionModalProduct.qtyPart || 1;

                      return (
                        <div
                          key={opt.id || idx}
                          onClick={() => {
                            const url = buildOrderUrl(orderOptionModalProduct, opt, idx);
                            setOrderOptionModalProduct(null);
                            router.push(url);
                          }}
                          className="p-4 rounded-2xl bg-slate-950/70 border border-slate-800 hover:border-rose-500/60 hover:bg-slate-800/50 cursor-pointer transition-all active:scale-[0.99] group flex items-center justify-between gap-3 shadow-sm"
                        >
                          <div className="space-y-1.5 min-w-0">
                            <div className="flex items-center gap-2">
                              <h4 className="font-bold text-sm text-white group-hover:text-rose-300 transition-colors">
                                {optName}
                              </h4>
                              {optSku !== "-" && (
                                <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-rose-500/10 text-rose-300 border border-rose-500/20">
                                  SKU: {optSku}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-3 text-xs text-slate-400 font-mono">
                              <span>{optWeight}g</span>
                              <span>&bull;</span>
                              <span>{optTime} jam</span>
                              <span>&bull;</span>
                              <span>{optParts} pcs</span>
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="text-sm font-bold font-mono text-rose-400">
                              {formatIDR(optPrice)}
                            </div>
                            <span className="text-[11px] text-rose-400/80 group-hover:text-rose-300 font-semibold flex items-center gap-1 justify-end mt-1">
                              <span>Pilih &amp; Cetak</span>
                              <span>&rarr;</span>
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex justify-end pt-2 border-t border-slate-800">
                    <button
                      type="button"
                      onClick={() => setOrderOptionModalProduct(null)}
                      className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition"
                    >
                      Batal
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        );
      })()}

      {/* ==================================================================== */}
      {/* ADD / EDIT PRODUCT MODAL                                             */}
      {/* ==================================================================== */}
      {isModalOpen && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-slate-900 border border-slate-800 w-full max-w-4xl rounded-3xl shadow-2xl h-[92vh] max-h-[92vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-200 text-slate-100">
            {/* Modal Header - Fixed at Top */}
            <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4 shrink-0 bg-slate-900/95 backdrop-blur-md z-10">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-rose-600/20 text-rose-400 border border-rose-500/30 flex items-center justify-center shrink-0">
                  <Package className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-black text-lg text-white">
                    {editingProduct ? "Edit Produk Katalog" : "Tambah Produk Baru"}
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Format COGS komersial dan varian multi-item GooFlow
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-800 text-slate-400 hover:text-white flex items-center justify-center transition-colors"
                title="Tutup Modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleSubmitProduct} onPaste={handleModalPaste} className="flex flex-col flex-1 min-h-0 overflow-hidden">
              {/* Scrollable Form Body */}
              <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
              {/* Basic Information */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">
                    Nama Produk *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Contoh: Holder HP V2 / Articulated Dragon"
                    value={formData.name}
                    onChange={(e) =>
                      setFormData((prev) => ({ ...prev, name: e.target.value }))
                    }
                    className="w-full px-3.5 py-2 text-xs rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:ring-2 focus:ring-rose-500"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider">
                      SKU Utama
                    </label>
                    <button
                      type="button"
                      onClick={handleGenerateRandomSkuTopLevel}
                      className="text-[11px] text-rose-400 hover:text-rose-300 font-bold flex items-center gap-1 transition-colors px-1.5 py-0.5 rounded hover:bg-rose-500/10 cursor-pointer"
                      title="Acak SKU baru dengan format 3 huruf dan 3 angka (mis. ABC-123)"
                    >
                      <Dices className="w-3.5 h-3.5" />
                      <span>Acak SKU (ABC-123)</span>
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      type="text"
                      placeholder="Contoh: ABC-123"
                      value={formData.sku}
                      onChange={(e) => {
                        const val = e.target.value.toUpperCase();
                        setFormData((prev) => {
                          const nextState = { ...prev, sku: val };
                          if (prev.options && prev.options.length > 0 && prev.options[0]) {
                            const nextOptions = [...prev.options];
                            nextOptions[0] = { ...prev.options[0], sku: val };
                            nextState.options = nextOptions;
                          }
                          return nextState;
                        });
                      }}
                      className="w-full px-3.5 py-2 pr-10 text-xs font-mono uppercase tracking-wider rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:ring-2 focus:ring-rose-500"
                    />
                    <button
                      type="button"
                      onClick={handleGenerateRandomSkuTopLevel}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-rose-400 p-1 transition-colors"
                      title="Acak SKU baru (ABC-123)"
                    >
                      <Dices className="w-4 h-4" />
                    </button>
                  </div>
                  <p className="text-[10px] text-slate-500 mt-1 flex items-center justify-between">
                    <span>
                      Format: 3 huruf & 3 angka (<span className="text-rose-300 font-mono font-semibold">ABC-123</span>)
                    </span>
                    {formData.sku && !isValidProductSkuFormat(formData.sku) && (
                      <span className="text-amber-400/90 font-medium text-[9px] bg-amber-500/10 px-1.5 py-0.2 rounded border border-amber-500/20">
                        Bukan format ABC-123
                      </span>
                    )}
                  </p>
                </div>
              </div>

              {/* Category, Image & Links */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {/* Category Combobox with Dropdown & Quick Select */}
                <div ref={categoryDropdownRef} className="relative">
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                      <Tag className="w-3.5 h-3.5 text-rose-400" />
                      <span>Kategori</span>
                    </label>
                    <span className="text-[10px] text-slate-500">
                      Pilih dari list atau ketik baru
                    </span>
                  </div>

                  <div className="relative">
                    <input
                      type="text"
                      placeholder="Pilih atau ketik kategori..."
                      value={formData.category}
                      onFocus={() => setIsCategoryOpen(true)}
                      onChange={(e) => {
                        setFormData((prev) => ({ ...prev, category: e.target.value }));
                        setIsCategoryOpen(true);
                      }}
                      className="w-full px-3.5 py-2 pr-9 text-xs rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:ring-2 focus:ring-rose-500"
                    />
                    <button
                      type="button"
                      onClick={() => setIsCategoryOpen((prev) => !prev)}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white p-1 transition-colors"
                      title="Lihat daftar kategori"
                    >
                      <ChevronDown
                        className={`w-4 h-4 transition-transform duration-200 ${
                          isCategoryOpen ? "rotate-180 text-rose-400" : ""
                        }`}
                      />
                    </button>
                  </div>

                  {/* Dropdown Menu */}
                  {isCategoryOpen && (
                    <div className="absolute left-0 right-0 top-full mt-1.5 z-50 rounded-xl bg-slate-900 border border-slate-700/80 shadow-2xl p-1.5 space-y-1 max-h-56 overflow-y-auto">
                      {/* Option to create new category if typed doesn't exist */}
                      {formData.category.trim() &&
                        !allAvailableCategories.some(
                          (c) => c.toLowerCase() === formData.category.trim().toLowerCase()
                        ) && (
                          <button
                            type="button"
                            onClick={() => {
                              const newCat = formData.category.trim();
                              addCustomCategory(newCat);
                              setFormData((prev) => ({ ...prev, category: newCat }));
                              setIsCategoryOpen(false);
                            }}
                            className="w-full text-left px-3 py-2 rounded-lg bg-rose-600/20 hover:bg-rose-600/30 text-rose-300 border border-rose-500/30 text-xs font-bold flex items-center justify-between transition-colors cursor-pointer"
                          >
                            <span className="flex items-center gap-1.5 truncate">
                              <Plus className="w-3.5 h-3.5 flex-shrink-0" />
                              <span>Gunakan Kategori Baru: &quot;{formData.category.trim()}&quot;</span>
                            </span>
                            <span className="text-[10px] bg-rose-500/30 px-1.5 py-0.5 rounded text-rose-200">
                              Baru
                            </span>
                          </button>
                        )}

                      {/* Header */}
                      <div className="px-2.5 py-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center justify-between">
                        <span>Daftar Kategori ({allAvailableCategories.length})</span>
                      </div>

                      {/* List of existing categories matching input */}
                      {(() => {
                        const q = formData.category.trim().toLowerCase();
                        const filtered = allAvailableCategories.filter((c) =>
                          !q || c.toLowerCase().includes(q)
                        );

                        if (filtered.length === 0) {
                          return (
                            <div className="p-3 text-center text-xs text-slate-400">
                              Tidak ada kategori yang cocok. Tekan tombol di atas untuk menambahkan kategori baru.
                            </div>
                          );
                        }

                        return filtered.map((cat) => {
                          const isSelected =
                            (formData.category || "").trim().toLowerCase() ===
                            cat.toLowerCase();
                          return (
                            <button
                              key={cat}
                              type="button"
                              onClick={() => {
                                setFormData((prev) => ({ ...prev, category: cat }));
                                setIsCategoryOpen(false);
                              }}
                              className={`w-full text-left px-3 py-1.5 rounded-lg text-xs font-medium flex items-center justify-between transition-colors cursor-pointer ${
                                isSelected
                                  ? "bg-rose-600 text-white font-bold"
                                  : "text-slate-200 hover:bg-slate-800"
                              }`}
                            >
                              <span className="truncate">{cat}</span>
                              {isSelected && <Check className="w-3.5 h-3.5 text-white flex-shrink-0 ml-2" />}
                            </button>
                          );
                        });
                      })()}
                    </div>
                  )}

                  {/* Quick Select Category Chips below input */}
                  <div className="mt-1.5 flex flex-wrap gap-1 max-h-16 overflow-y-auto scrollbar-none">
                    {allAvailableCategories.slice(0, 8).map((cat) => {
                      const isSelected =
                        (formData.category || "").trim().toLowerCase() ===
                        cat.toLowerCase();
                      return (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => {
                            setFormData((prev) => ({ ...prev, category: cat }));
                            setIsCategoryOpen(false);
                          }}
                          className={`px-2 py-0.5 rounded-md text-[10px] font-medium border transition-all cursor-pointer ${
                            isSelected
                              ? "bg-rose-600/30 text-rose-300 border-rose-500 font-bold shadow-xs"
                              : "bg-slate-900/80 text-slate-400 border-slate-800 hover:text-white hover:border-slate-700"
                          }`}
                        >
                          {cat}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Photo Upload & Preview Container */}
                <div className="sm:col-span-2 flex flex-col justify-between">
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                      <ImagePlus className="w-3.5 h-3.5 text-rose-400" />
                      <span>Foto Produk</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowManualUrlInput((prev) => !prev)}
                      className="text-[10px] text-slate-400 hover:text-rose-300 font-medium transition-colors"
                    >
                      {showManualUrlInput ? "Sembunyikan URL" : "Input URL Gambar"}
                    </button>
                  </div>

                  {/* Hidden Native File Input */}
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) handleImageFile(file);
                      e.target.value = "";
                    }}
                  />

                  {/* Preview or Dropzone */}
                  {formData.imageUrl ? (
                    <div className="relative group w-full h-36 rounded-2xl border border-slate-700/80 bg-slate-950 overflow-hidden flex items-center justify-center shadow-inner">
                      <img
                        src={formData.imageUrl}
                        alt="Preview Produk"
                        className="w-full h-full object-contain p-1 transition-transform duration-300 group-hover:scale-105"
                      />

                      {/* Floating Action Overlay */}
                      <div className="absolute inset-0 bg-slate-950/75 backdrop-blur-xs opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          disabled={isUploadingImage}
                          className="px-3 py-1.5 rounded-xl bg-slate-900/95 hover:bg-slate-800 text-white text-xs font-bold border border-slate-700 flex items-center gap-1.5 transition-all shadow-md active:scale-95 cursor-pointer"
                          title="Ganti dengan foto lain"
                        >
                          <Upload className="w-3.5 h-3.5 text-rose-400" />
                          <span>Ganti Foto</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setViewingImage(formData.imageUrl)}
                          className="p-2 rounded-xl bg-slate-900/95 hover:bg-slate-800 text-slate-300 hover:text-white border border-slate-700 transition-all shadow-md active:scale-95 cursor-pointer"
                          title="Lihat ukuran penuh"
                        >
                          <Maximize2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setFormData((prev) => ({ ...prev, imageUrl: "" }))}
                          className="p-2 rounded-xl bg-rose-600/20 hover:bg-rose-600/40 text-rose-400 border border-rose-500/30 transition-all shadow-md active:scale-95 cursor-pointer"
                          title="Hapus foto"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      {/* Loading Badge */}
                      {isUploadingImage && (
                        <div className="absolute inset-0 bg-slate-950/85 backdrop-blur-xs flex items-center justify-center gap-2 text-rose-400 text-xs font-bold">
                          <Loader2 className="w-5 h-5 animate-spin" />
                          <span>Mengunggah foto...</span>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div
                      onClick={() => !isUploadingImage && fileInputRef.current?.click()}
                      onDragOver={(e) => {
                        e.preventDefault();
                        setIsDraggingImage(true);
                      }}
                      onDragLeave={() => setIsDraggingImage(false)}
                      onDrop={(e) => {
                        e.preventDefault();
                        setIsDraggingImage(false);
                        const file = e.dataTransfer.files?.[0];
                        if (file) handleImageFile(file);
                      }}
                      className={`relative w-full h-36 rounded-2xl border-2 border-dashed transition-all flex flex-col items-center justify-center p-3 text-center cursor-pointer group ${
                        isDraggingImage
                          ? "border-rose-500 bg-rose-500/10 scale-[1.01]"
                          : "border-slate-800 hover:border-rose-500/60 bg-slate-950/80 hover:bg-slate-900/40"
                      }`}
                    >
                      {isUploadingImage ? (
                        <div className="flex flex-col items-center gap-2 text-rose-400">
                          <Loader2 className="w-8 h-8 animate-spin" />
                          <span className="text-xs font-bold">Mengompres & Mengunggah Foto...</span>
                        </div>
                      ) : (
                        <>
                          <div className="w-10 h-10 rounded-xl bg-slate-900 border border-slate-800 group-hover:border-rose-500/40 group-hover:bg-rose-500/10 flex items-center justify-center text-slate-400 group-hover:text-rose-400 transition-colors mb-2">
                            <UploadCloud className="w-5 h-5" />
                          </div>
                          <p className="text-xs font-bold text-slate-300 group-hover:text-white transition-colors">
                            Klik atau Tarik Foto ke Sini
                          </p>
                          <p className="text-[10px] text-slate-500 mt-0.5">
                            JPG, PNG, WEBP, GIF (maks. 10MB) atau Paste (Ctrl+V)
                          </p>
                        </>
                      )}
                    </div>
                  )}

                  {/* Optional Manual URL Input */}
                  {showManualUrlInput && (
                    <div className="mt-2 animate-in fade-in slide-in-from-top-1">
                      <input
                        type="url"
                        placeholder="Atau tempel URL gambar: https://images.unsplash.com/..."
                        value={formData.imageUrl}
                        onChange={(e) =>
                          setFormData((prev) => ({ ...prev, imageUrl: e.target.value }))
                        }
                        className="w-full px-3 py-1.5 text-xs rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:ring-1 focus:ring-rose-500"
                      />
                    </div>
                  )}
                </div>
              </div>

              {/* Reference & Marketplace Links */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">
                    Link Referensi 3D
                  </label>
                  <input
                    type="text"
                    placeholder="makerworld.com/..."
                    value={formData.referenceLink}
                    onChange={(e) =>
                      setFormData((prev) => ({ ...prev, referenceLink: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-xs rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:ring-2 focus:ring-rose-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">
                    Link Tokopedia
                  </label>
                  <input
                    type="text"
                    placeholder="tokopedia.com/..."
                    value={formData.link1}
                    onChange={(e) =>
                      setFormData((prev) => ({ ...prev, link1: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-xs rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:ring-2 focus:ring-rose-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">
                    Link Shopee
                  </label>
                  <input
                    type="text"
                    placeholder="shopee.co.id/..."
                    value={formData.link2}
                    onChange={(e) =>
                      setFormData((prev) => ({ ...prev, link2: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-xs rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:ring-2 focus:ring-rose-500"
                  />
                </div>
              </div>

              {/* Deskripsi Produk */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-rose-400" />
                    <span>Deskripsi Produk</span>
                  </label>
                  <span className="text-[10px] text-slate-500 font-normal">
                    Penjelasan model, spesifikasi, atau petunjuk marketplace
                  </span>
                </div>
                <textarea
                  rows={3}
                  placeholder="Contoh: Articulated dragon cetak 3D dengan sambungan fleksibel tanpa rakit. Bahan PLA premium, finishing mulus, cocok untuk dekorasi meja..."
                  value={formData.description}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, description: e.target.value }))
                  }
                  className="w-full px-3.5 py-2.5 text-xs rounded-xl bg-slate-950 border border-slate-800 text-white placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-rose-500 resize-y leading-relaxed font-sans"
                />
              </div>

              {/* Option Selector Tabs (Level 1 + Flexible Labels) */}
              <div className="pt-2 border-t border-slate-800 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-rose-400 uppercase tracking-wider flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5" />
                    <span>Varian / Opsi Tingkat 1 ({formData.optionGroupLabel || "Ukuran"})</span>
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-1.5 bg-slate-950 border border-slate-800 rounded-lg px-2 py-1">
                      <span className="text-[9px] text-slate-500 uppercase font-bold">Label Lv.1:</span>
                      <input
                        type="text"
                        placeholder="Ukuran"
                        value={formData.optionGroupLabel}
                        onChange={(e) =>
                          setFormData((prev) => ({ ...prev, optionGroupLabel: e.target.value }))
                        }
                        className="w-20 bg-transparent text-[11px] font-bold text-white focus:outline-none"
                      />
                    </div>
                    <div className="flex items-center gap-1.5 bg-slate-950 border border-slate-800 rounded-lg px-2 py-1">
                      <span className="text-[9px] text-slate-500 uppercase font-bold">Label Lv.2:</span>
                      <input
                        type="text"
                        placeholder="Warna"
                        value={formData.subOptionGroupLabel}
                        onChange={(e) =>
                          setFormData((prev) => ({ ...prev, subOptionGroupLabel: e.target.value }))
                        }
                        className="w-20 bg-transparent text-[11px] font-bold text-purple-300 focus:outline-none"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleAddOption}
                      className="px-2.5 py-1 rounded-lg bg-rose-600/20 hover:bg-rose-600/30 text-rose-300 border border-rose-500/30 text-[11px] font-bold flex items-center gap-1"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Tambah {formData.optionGroupLabel || "Opsi"}</span>
                    </button>
                  </div>
                </div>

                <div className="flex gap-2 overflow-x-auto pb-2">
                  {formData.options.map((opt, oIdx) => {
                    const subCount = opt.subOptions?.length || 0;
                    return (
                      <div
                        key={opt.id || oIdx}
                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold transition-all ${
                          activeOptionIndex === oIdx
                            ? "bg-rose-600/20 border-rose-500 text-white"
                            : "bg-slate-950 border-slate-800 text-slate-400"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setActiveOptionIndex(oIdx);
                            setActiveSubOptionIndex(0);
                          }}
                          className="truncate max-w-[160px] flex items-center gap-1.5"
                        >
                          <span>{opt.name || `Opsi ${oIdx + 1}`}</span>
                          {subCount > 0 && (
                            <span className="text-[9px] px-1.5 py-0.2 rounded-full bg-purple-500/20 text-purple-300 border border-purple-500/30 font-mono">
                              {subCount} {formData.subOptionGroupLabel || "Sub"}
                            </span>
                          )}
                        </button>
                        {formData.options.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveOption(oIdx)}
                            className="hover:text-rose-400 p-0.5 ml-1"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Active Option Form Body */}
              {currentOption && (
                <div className="bg-slate-950 p-4 rounded-2xl border border-slate-800 space-y-4">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">
                        Nama Opsi
                      </label>
                      <input
                        type="text"
                        value={currentOption.name}
                        onChange={(e) => {
                          const val = e.target.value;
                          setFormData((prev) => {
                            const next = [...prev.options];
                            next[activeOptionIndex] = { ...next[activeOptionIndex]!, name: val };
                            return { ...prev, options: next };
                          });
                        }}
                        className="w-full px-3 py-1.5 text-xs rounded-xl bg-slate-900 border border-slate-800 text-white focus:outline-none"
                      />
                    </div>
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="block text-[10px] font-bold text-slate-400 uppercase">
                          SKU Opsi
                        </label>
                        <div className="flex items-center gap-1.5">
                          {(() => {
                            const curSku = (currentOption.sku || "").trim().toUpperCase();
                            if (!curSku) return null;
                            const isDup = formData.options.some(
                              (o, idx) =>
                                idx !== activeOptionIndex &&
                                (o.sku || "").trim().toUpperCase() === curSku
                            );
                            if (isDup) {
                              return (
                                <span className="text-[9px] text-amber-400 font-bold bg-amber-500/10 border border-amber-500/20 px-1 py-0.2 rounded">
                                  Duplikat!
                                </span>
                              );
                            }
                            return null;
                          })()}
                          <button
                            type="button"
                            onClick={handleGenerateRandomOptionSku}
                            className="text-[10px] text-rose-400 hover:text-rose-300 font-bold flex items-center gap-1 transition-colors px-1 py-0.5 rounded hover:bg-rose-500/10 cursor-pointer"
                            title="Acak SKU opsi dengan format ABC-123"
                          >
                            <Dices className="w-3 h-3" />
                            <span>Acak SKU</span>
                          </button>
                        </div>
                      </div>
                      <div className="relative">
                        <input
                          type="text"
                          placeholder="mis. ABC-123"
                          value={currentOption.sku || ""}
                          onChange={(e) => {
                            const val = e.target.value.toUpperCase();
                            setFormData((prev) => {
                              const next = [...prev.options];
                              next[activeOptionIndex] = { ...next[activeOptionIndex]!, sku: val };
                              const updates: any = { options: next };
                              if (activeOptionIndex === 0) {
                                updates.sku = val;
                              }
                              return { ...prev, ...updates };
                            });
                          }}
                          className="w-full px-3 py-1.5 pr-8 text-xs font-mono uppercase rounded-xl bg-slate-900 border border-slate-800 text-white focus:outline-none focus:ring-1 focus:ring-rose-500"
                        />
                        <button
                          type="button"
                          onClick={handleGenerateRandomOptionSku}
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-rose-400 p-0.5 transition-colors"
                          title="Acak SKU opsi (ABC-123)"
                        >
                          <Dices className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Components List for Active Option */}
                  <div className="space-y-3 pt-2 border-t border-slate-800">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <span className="text-[11px] font-bold text-slate-300 uppercase tracking-wider block">
                          Komponen Part ({currentOption.items.length} Bagian)
                        </span>
                        <span className="text-[10px] text-slate-500">
                          Tambahkan part 3D Printing atau part tambahan lain (Magnet, Gantungan Kunci, Baut, dll.)
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleAddItem("3d_print")}
                          className="px-2.5 py-1.5 rounded-lg bg-rose-600/20 hover:bg-rose-600/30 text-rose-300 border border-rose-500/30 text-[10px] font-bold flex items-center gap-1 transition-all cursor-pointer"
                        >
                          <Printer className="w-3 h-3" />
                          <span>+ Part 3D Print</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleAddItem("non_3d")}
                          className="px-2.5 py-1.5 rounded-lg bg-cyan-600/20 hover:bg-cyan-600/30 text-cyan-300 border border-cyan-500/30 text-[10px] font-bold flex items-center gap-1 transition-all cursor-pointer"
                        >
                          <PackagePlus className="w-3 h-3" />
                          <span>+ Part Lain (Magnet, Gantungan, dll)</span>
                        </button>
                      </div>
                    </div>

                    <div className="space-y-2.5">
                      {currentOption.items.map((item, itIdx) => {
                        const isNon3D = item.partType === "non_3d";
                        const isMulticolor = !isNon3D && item.printMode === "multicolor";
                        const selectedMat = materials.find((m) => m.id === item.selectedMaterialId);
                        const filSummary = compute3DPartFilamentSummary(item, materials);
                        const effectivePpg = filSummary.effectivePricePerGram;
                        const partMatCostTotal = filSummary.totalSpoolCost;
                        const otherPartUnitPrice = Math.max(0, Number(item.unitPrice) || 0);
                        const otherPartQty = Math.max(1, Number(item.qtyPart) || 1);
                        const otherPartSubtotal = otherPartUnitPrice * otherPartQty;

                        return (
                          <div
                            key={item.id || itIdx}
                            className={`bg-slate-900/90 p-3 rounded-2xl border space-y-2.5 ${
                              isNon3D
                                ? "border-cyan-500/30"
                                : isMulticolor
                                ? "border-purple-500/40"
                                : "border-slate-800"
                            }`}
                          >
                            {/* Part Type Switcher Header */}
                            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-800/80">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-[10px] font-mono font-bold text-slate-500 mr-1">
                                  #{itIdx + 1}
                                </span>
                                <div className="inline-flex bg-slate-950 p-0.5 rounded-lg border border-slate-800">
                                  <button
                                    type="button"
                                    onClick={() => handleSwitchItemType(itIdx, "3d_print")}
                                    className={`px-2 py-1 rounded-md text-[10px] font-bold flex items-center gap-1 transition-all cursor-pointer ${
                                      !isNon3D
                                        ? "bg-rose-600 text-white shadow-xs"
                                        : "text-slate-400 hover:text-slate-200"
                                    }`}
                                  >
                                    <Printer className="w-3 h-3" />
                                    <span>3D Printing Part</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleSwitchItemType(itIdx, "non_3d")}
                                    className={`px-2 py-1 rounded-md text-[10px] font-bold flex items-center gap-1 transition-all cursor-pointer ${
                                      isNon3D
                                        ? "bg-cyan-600 text-white shadow-xs"
                                        : "text-slate-400 hover:text-slate-200"
                                    }`}
                                  >
                                    <Puzzle className="w-3 h-3" />
                                    <span>Part Lain / Aksesoris</span>
                                  </button>
                                </div>

                                {!isNon3D && (
                                  <div className="inline-flex bg-slate-950 p-0.5 rounded-lg border border-slate-800">
                                    <button
                                      type="button"
                                      onClick={() => handleSwitchPrintMode(itIdx, "single_color")}
                                      className={`px-2 py-1 rounded-md text-[10px] font-bold transition-all cursor-pointer ${
                                        !isMulticolor
                                          ? "bg-slate-800 text-white"
                                          : "text-slate-400 hover:text-slate-200"
                                      }`}
                                      title="1 Warna & 1 Jenis Filament dalam 1 Bed"
                                    >
                                      1 Warna (1 Filament)
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleSwitchPrintMode(itIdx, "multicolor")}
                                      className={`px-2 py-1 rounded-md text-[10px] font-bold flex items-center gap-1 transition-all cursor-pointer ${
                                        isMulticolor
                                          ? "bg-gradient-to-r from-purple-600 to-rose-600 text-white shadow-xs"
                                          : "text-slate-400 hover:text-slate-200"
                                      }`}
                                      title="Multicolor: 1 Bed dengan Kombinasi Beberapa Warna & Jenis Filament Berbeda"
                                    >
                                      <Sparkles className="w-3 h-3" />
                                      <span>Multicolor (Multi Filament)</span>
                                    </button>
                                  </div>
                                )}
                              </div>

                              {currentOption.items.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => handleRemoveItem(itIdx)}
                                  className="px-2 py-1 text-[10px] font-bold text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 rounded-lg transition-colors flex items-center gap-1 cursor-pointer"
                                  title="Hapus Bagian"
                                >
                                  <Trash2 className="w-3 h-3" />
                                  <span>Hapus</span>
                                </button>
                              )}
                            </div>

                            {isNon3D ? (
                              /* NON-3D PRINTING PART (Magnet, Gantungan Kunci, Baut, Ring, dll) */
                              <div className="space-y-2.5">
                                {/* Pilihan dari Stok Part Komponen atau Input Manual */}
                                <div className="p-2.5 rounded-xl bg-slate-950/80 border border-cyan-500/25 space-y-1.5">
                                  <div className="flex items-center justify-between flex-wrap gap-1.5">
                                    <label className="text-[9px] font-bold text-cyan-300 uppercase tracking-wider">
                                      Sumber Stok Part Komponen
                                    </label>
                                    {(() => {
                                      const linkedAsset = item.selectedAssetId
                                        ? assets.find((a) => a.id === item.selectedAssetId)
                                        : null;
                                      if (!item.selectedAssetId) {
                                        return (
                                          <span className="text-[9px] font-semibold text-amber-400 bg-amber-500/10 border border-amber-500/25 px-1.5 py-0.5 rounded">
                                            Input Manual (Belum pilih stok)
                                          </span>
                                        );
                                      }
                                      if (!linkedAsset) {
                                        return (
                                          <span className="text-[9px] font-semibold text-rose-400 bg-rose-500/10 border border-rose-500/25 px-1.5 py-0.5 rounded">
                                            Item stok tidak ditemukan
                                          </span>
                                        );
                                      }
                                      const reqQty = Math.max(1, Number(item.qtyPart) || 1);
                                      const stockQty = Number(linkedAsset.quantity || 0);
                                      const enough = stockQty >= reqQty;
                                      return (
                                        <span
                                          className={`text-[9px] font-mono font-bold px-1.5 py-0.5 rounded border ${
                                            enough
                                              ? "text-emerald-300 bg-emerald-500/10 border-emerald-500/25"
                                              : "text-rose-300 bg-rose-500/15 border-rose-500/30"
                                          }`}
                                        >
                                          {enough ? `Stok Ready: ${stockQty} pcs` : `Stok Kurang/Habis: ${stockQty} pcs`}
                                        </span>
                                      );
                                    })()}
                                  </div>
                                  <select
                                    value={item.selectedAssetId || ""}
                                    onChange={(e) => {
                                      const assetId = e.target.value || null;
                                      handleItemChange(itIdx, "selectedAssetId", assetId);
                                      if (assetId) {
                                        const found = partStockAssets.find((a) => a.id === assetId);
                                        if (found) {
                                          handleItemChange(itIdx, "name", found.name);
                                          if (found.partCategory) {
                                            handleItemChange(itIdx, "otherPartCategory", found.partCategory);
                                          }
                                          if (found.size) {
                                            handleItemChange(itIdx, "partNotes", found.size);
                                          }
                                          if (Number(found.price) > 0) {
                                            handleItemChange(itIdx, "unitPrice", Number(found.price));
                                          }
                                        }
                                      }
                                    }}
                                    className="w-full px-2.5 py-1.5 text-xs rounded-xl bg-slate-900 border border-slate-800 text-white focus:outline-none focus:border-cyan-500"
                                  >
                                    <option value="">
                                      ✏️ Input Manual (Belum ada di stok / Pilih nanti saat order)
                                    </option>
                                    {partStockAssets.map((a) => (
                                      <option key={a.id} value={a.id}>
                                        {a.name}
                                        {a.size ? ` (${a.size})` : ""} — Stok: {a.quantity ?? 0} pcs (@ Rp{" "}
                                        {Math.round(a.price || 0).toLocaleString("id-ID")})
                                      </option>
                                    ))}
                                  </select>
                                </div>

                                {/* Quick Category Presets */}
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="text-[9px] font-bold text-cyan-400 uppercase tracking-wider mr-0.5">
                                    Opsi Cepat:
                                  </span>
                                  {OTHER_PART_PRESETS.map((preset) => {
                                    const active =
                                      (item.otherPartCategory || "Magnet").toLowerCase() ===
                                      preset.category.toLowerCase();
                                    return (
                                      <button
                                        key={preset.category}
                                        type="button"
                                        onClick={() => {
                                          handleItemChange(itIdx, "otherPartCategory", preset.category);
                                          const currentName = (item.name || "").trim();
                                          const isGenericOrPreset =
                                            !currentName ||
                                            currentName.startsWith("Item ") ||
                                            currentName.startsWith("Part ") ||
                                            OTHER_PART_PRESETS.some((p) => p.defaultName === currentName);
                                          if (isGenericOrPreset) {
                                            handleItemChange(itIdx, "name", preset.defaultName);
                                          }
                                        }}
                                        className={`px-2 py-0.5 rounded-md text-[10px] font-semibold transition-all border cursor-pointer ${
                                          active
                                            ? "bg-cyan-500/20 border-cyan-400/60 text-cyan-200"
                                            : "bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700"
                                        }`}
                                      >
                                        {preset.category}
                                      </button>
                                    );
                                  })}
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-start">
                                  {/* Nama Part Tambahan */}
                                  <div className="sm:col-span-5">
                                    <label className="block text-[9px] font-bold text-slate-400 uppercase mb-0.5">
                                      Nama Part Tambahan
                                    </label>
                                    <input
                                      type="text"
                                      placeholder="Cth: Magnet Neodymium 6x2mm / Ring Gantungan Kunci"
                                      value={item.name}
                                      onChange={(e) => handleItemChange(itIdx, "name", e.target.value)}
                                      className="w-full px-2.5 py-1.5 text-xs rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:border-cyan-500"
                                    />
                                  </div>

                                  {/* Jenis / Kategori Part */}
                                  <div className="sm:col-span-3">
                                    <label className="block text-[9px] font-bold text-slate-400 uppercase mb-0.5">
                                      Kategori Part
                                    </label>
                                    <input
                                      type="text"
                                      placeholder="Magnet / Keychain / Dll"
                                      value={item.otherPartCategory || ""}
                                      onChange={(e) =>
                                        handleItemChange(itIdx, "otherPartCategory", e.target.value)
                                      }
                                      className="w-full px-2.5 py-1.5 text-xs rounded-xl bg-slate-950 border border-slate-800 text-cyan-300 font-medium focus:outline-none focus:border-cyan-500"
                                    />
                                  </div>

                                  {/* Spesifikasi / Ukuran */}
                                  <div className="sm:col-span-4">
                                    <label className="block text-[9px] font-bold text-slate-400 uppercase mb-0.5">
                                      Ukuran / Keterangan (Opsional)
                                    </label>
                                    <input
                                      type="text"
                                      placeholder={
                                        OTHER_PART_PRESETS.find(
                                          (p) => p.category === item.otherPartCategory
                                        )?.placeholderNotes || "Cth: 6x2mm / Ring O 25mm"
                                      }
                                      value={item.partNotes || ""}
                                      onChange={(e) => handleItemChange(itIdx, "partNotes", e.target.value)}
                                      className="w-full px-2.5 py-1.5 text-xs rounded-xl bg-slate-950 border border-slate-800 text-slate-200 focus:outline-none focus:border-cyan-500"
                                    />
                                  </div>
                                </div>

                                {/* Harga Satuan, Qty & Subtotal */}
                                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 items-center bg-slate-950/60 p-2 rounded-xl border border-slate-800/60">
                                  <div>
                                    <span className="text-[9px] text-cyan-400 font-bold block uppercase">
                                      Harga Satuan (Rp / pcs)
                                    </span>
                                    <input
                                      type="number"
                                      min="0"
                                      placeholder="1000"
                                      value={item.unitPrice ?? ""}
                                      onChange={(e) =>
                                        handleItemChange(itIdx, "unitPrice", parseNumInput(e.target.value))
                                      }
                                      className="w-full px-2 py-1 text-xs font-mono rounded-lg bg-slate-900 border border-cyan-500/40 text-cyan-200 focus:outline-none focus:border-cyan-400"
                                    />
                                  </div>

                                  <div>
                                    <span className="text-[9px] text-slate-500 font-bold block uppercase">
                                      Jumlah (Qty Pcs)
                                    </span>
                                    <input
                                      type="number"
                                      min="1"
                                      placeholder="1"
                                      value={item.qtyPart ?? ""}
                                      onChange={(e) =>
                                        handleItemChange(itIdx, "qtyPart", parseNumInput(e.target.value))
                                      }
                                      className="w-full px-2 py-1 text-xs font-mono rounded-lg bg-slate-900 border border-slate-800 text-white"
                                    />
                                  </div>

                                  <div className="col-span-2 sm:col-span-1 flex items-center justify-between pl-1">
                                    <div>
                                      <span className="text-[9px] text-slate-500 font-bold block uppercase">
                                        Subtotal Part Tambahan
                                      </span>
                                      <span className="font-mono font-bold text-xs text-cyan-300">
                                        {formatIDR(otherPartSubtotal)}
                                      </span>
                                    </div>
                                  </div>
                                </div>
                              </div>
                            ) : (
                              /* 3D PRINTING PART */
                              <>
                                {!isMulticolor ? (
                                  <>
                                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-start">
                                      {/* Part / Bed Name */}
                                      <div className="sm:col-span-4">
                                        <label className="block text-[9px] font-bold text-slate-400 uppercase mb-0.5">
                                          Nama Plate / Part Utama
                                        </label>
                                        <input
                                          type="text"
                                          placeholder="Contoh: Bodi Utama / Plate 1"
                                          value={item.name}
                                          onChange={(e) =>
                                            handleItemChange(itIdx, "name", e.target.value)
                                          }
                                          className="w-full px-2.5 py-1.5 text-xs rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:border-rose-500"
                                        />
                                      </div>

                                      {/* Material / Spool Selector */}
                                      <div className={item.selectedMaterialId ? "sm:col-span-5" : "sm:col-span-4"}>
                                        <label className="block text-[9px] font-bold text-slate-400 uppercase mb-0.5">
                                          Pilihan Spul Filamen Stok
                                        </label>
                                        <select
                                          value={item.selectedMaterialId || ""}
                                          onChange={(e) =>
                                            handleItemChange(
                                              itIdx,
                                              "selectedMaterialId",
                                              e.target.value ? e.target.value : null
                                            )
                                          }
                                          className="w-full px-2 py-1.5 text-xs rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:border-rose-500 truncate"
                                        >
                                          <option value="">Kustom Filamen</option>
                                          {materials.map((m) => (
                                            <option key={m.id} value={m.id}>
                                              {m.brand} {m.materialType} • {m.color} (@ Rp {Math.round(m.pricePerGram || 150)}/g)
                                            </option>
                                          ))}
                                        </select>
                                      </div>

                                      {/* Jika Spool Dipilih dari Stok: Badge Warna & Harga */}
                                      {item.selectedMaterialId && (
                                        <div className="sm:col-span-3 pt-3.5">
                                          <div className="flex items-center gap-1.5 text-xs font-mono text-emerald-400 bg-slate-950 px-2.5 py-1.5 rounded-xl border border-slate-800">
                                            <span
                                              className="w-3 h-3 rounded-full border border-white/20 inline-block shrink-0 shadow-xs"
                                              style={{ backgroundColor: selectedMat?.colorHex || "#10b981" }}
                                            />
                                            <span className="truncate text-[11px] font-medium text-slate-300">
                                              {selectedMat?.color || "Spool"} (Rp {Math.round(effectivePpg)}/g)
                                            </span>
                                          </div>
                                        </div>
                                      )}

                                      {/* Jika Kustom Filamen: Harga per gram */}
                                      {!item.selectedMaterialId && (
                                        <div className="sm:col-span-4">
                                          <label className="block text-[9px] font-bold text-amber-400 uppercase mb-0.5">
                                            Harga / Gram (Rp)
                                          </label>
                                          <input
                                            type="number"
                                            min="1"
                                            placeholder="150"
                                            value={item.customPricePerGram ?? ""}
                                            onChange={(e) =>
                                              handleItemChange(
                                                itIdx,
                                                "customPricePerGram",
                                                parseNumInput(e.target.value)
                                              )
                                            }
                                            className="w-full px-2.5 py-1.5 text-xs font-mono rounded-xl bg-slate-950 border border-amber-500/40 text-amber-300 focus:outline-none"
                                          />
                                        </div>
                                      )}
                                    </div>

                                    {/* Opsi Warna Filamen jika Pilihan Spul di Kustom */}
                                    {!item.selectedMaterialId && (
                                      <div className="p-2.5 rounded-xl bg-slate-950/80 border border-purple-500/30 flex flex-col sm:flex-row items-start sm:items-center gap-2">
                                        <div className="flex items-center gap-1.5 shrink-0">
                                          <span className="w-2 h-2 rounded-full bg-purple-400 animate-pulse" />
                                          <label className="text-[10px] font-bold text-purple-300 uppercase tracking-wide">
                                            Warna Filamen:
                                          </label>
                                        </div>

                                        <div className="flex items-center gap-2 flex-1 w-full sm:w-auto">
                                          <div className="flex items-center gap-1.5 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 shrink-0">
                                            <input
                                              type="color"
                                              value={item.customColorHex || "#64748b"}
                                              onChange={(e) => handleItemChange(itIdx, "customColorHex", e.target.value)}
                                              className="w-5 h-5 rounded cursor-pointer border-0 bg-transparent p-0"
                                              title="Pilih warna hex filamen"
                                            />
                                            <span className="text-[10px] font-mono text-slate-300 uppercase">
                                              {item.customColorHex || "#64748B"}
                                            </span>
                                          </div>

                                          <input
                                            type="text"
                                            placeholder="Nama Warna (cth: Hitam Doff, Putih, Silk Gold)"
                                            value={item.customColor || ""}
                                            onChange={(e) => handleItemChange(itIdx, "customColor", e.target.value)}
                                            className="flex-1 px-2.5 py-1 text-xs rounded-lg bg-slate-900 border border-slate-700 text-white placeholder:text-slate-500 focus:outline-none focus:border-purple-500"
                                          />

                                          <div className="hidden md:flex items-center gap-1">
                                            {[
                                              { name: "Hitam", hex: "#1e293b" },
                                              { name: "Putih", hex: "#f8fafc" },
                                              { name: "Abu", hex: "#94a3b8" },
                                              { name: "Merah", hex: "#ef4444" },
                                              { name: "Biru", hex: "#3b82f6" },
                                              { name: "Gold", hex: "#eab308" },
                                            ].map((c) => (
                                              <button
                                                key={c.name}
                                                type="button"
                                                onClick={() => {
                                                  handleItemChange(itIdx, "customColor", c.name);
                                                  handleItemChange(itIdx, "customColorHex", c.hex);
                                                }}
                                                className="w-4 h-4 rounded-full border border-white/20 transition-transform hover:scale-125"
                                                style={{ backgroundColor: c.hex }}
                                                title={`Set ${c.name}`}
                                              />
                                            ))}
                                          </div>
                                        </div>
                                      </div>
                                    )}
                                  </>
                                ) : (
                                  /* MULTICOLOR / MULTI-FILAMENT BED (1 Bed dengan Kombinasi Banyak Warna & Jenis Filament Berbeda) */
                                  <div className="space-y-2.5">
                                    <div>
                                      <label className="block text-[9px] font-bold text-slate-400 uppercase mb-0.5">
                                        Nama Plate / Komponen Bed Multicolor
                                      </label>
                                      <input
                                        type="text"
                                        placeholder="Contoh: Plate Multicolor — Karakter & Base"
                                        value={item.name}
                                        onChange={(e) =>
                                          handleItemChange(itIdx, "name", e.target.value)
                                        }
                                        className="w-full px-2.5 py-1.5 text-xs rounded-xl bg-slate-950 border border-purple-500/30 text-white focus:outline-none focus:border-purple-400"
                                      />
                                    </div>

                                    <div className="p-2.5 rounded-xl bg-slate-950/90 border border-purple-500/30 space-y-2">
                                      <div className="flex items-center justify-between flex-wrap gap-2">
                                        <div>
                                          <span className="text-[10px] font-bold text-purple-300 uppercase tracking-wide flex items-center gap-1.5">
                                            <Sparkles className="w-3 h-3" />
                                            <span>Kombinasi Warna &amp; Jenis Filament (1 Bed Multicolor)</span>
                                          </span>
                                          <span className="text-[10px] text-slate-400 block">
                                            Pilih kombinasi warna maupun jenis filament berbeda (cth: PLA + PETG / Multi-warna AMS) dalam 1 kali cetak
                                          </span>
                                        </div>
                                        <button
                                          type="button"
                                          onClick={() => handleAddFilamentSlot(itIdx)}
                                          className="px-2.5 py-1 rounded-lg bg-purple-600/20 hover:bg-purple-600/30 text-purple-300 border border-purple-500/40 text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
                                        >
                                          <Plus className="w-3 h-3" />
                                          <span>Tambah Warna / Filament</span>
                                        </button>
                                      </div>

                                      <div className="space-y-1.5">
                                        {(item.filamentSlots || []).map((slot, slIdx) => {
                                          const slotMat = materials.find((m) => m.id === slot.selectedMaterialId);
                                          const slotDotHex =
                                            slotMat?.colorHex || slot.customColorHex || "#64748b";
                                          const slotPpg =
                                            Number(slot.customPricePerGram) > 0
                                              ? Number(slot.customPricePerGram)
                                              : slotMat?.pricePerGram && Number(slotMat.pricePerGram) > 0
                                              ? Number(slotMat.pricePerGram)
                                              : 150;
                                          return (
                                            <div
                                              key={slot.id || slIdx}
                                              className="p-2 rounded-xl bg-slate-900/90 border border-slate-800 space-y-1.5"
                                            >
                                              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                                                <div className="sm:col-span-6">
                                                  <label className="block text-[9px] font-bold text-slate-400 uppercase mb-0.5 flex items-center gap-1">
                                                    <span
                                                      className="w-2.5 h-2.5 rounded-full border border-white/20 inline-block shrink-0"
                                                      style={{ backgroundColor: slotDotHex }}
                                                    />
                                                    <span>Slot Filament #{slIdx + 1}</span>
                                                  </label>
                                                  <select
                                                    value={slot.selectedMaterialId || ""}
                                                    onChange={(e) => {
                                                      const mid = e.target.value || null;
                                                      const mObj = materials.find((m) => m.id === mid);
                                                      handleUpdateFilamentSlot(itIdx, slIdx, {
                                                        selectedMaterialId: mid,
                                                        customMaterialType: mObj?.materialType || slot.customMaterialType || "PLA",
                                                        customColor: mObj?.color || slot.customColor,
                                                        customColorHex: mObj?.colorHex || slot.customColorHex,
                                                      });
                                                    }}
                                                    className="w-full px-2 py-1.5 text-xs rounded-lg bg-slate-950 border border-slate-700 text-white truncate"
                                                  >
                                                    <option value="">-- Kustom Jenis &amp; Warna Filamen --</option>
                                                    {materials.map((m) => (
                                                      <option key={m.id} value={m.id}>
                                                        {m.brand} {m.materialType} • {m.color} (@ Rp {Math.round(m.pricePerGram || 150)}/g)
                                                      </option>
                                                    ))}
                                                  </select>
                                                </div>

                                                <div className="sm:col-span-3">
                                                  <label className="block text-[9px] font-bold text-slate-400 uppercase mb-0.5">
                                                    Berat Pakai (gram)
                                                  </label>
                                                  <input
                                                    type="number"
                                                    min="0"
                                                    step="0.5"
                                                    value={slot.weight ?? ""}
                                                    onChange={(e) =>
                                                      handleUpdateFilamentSlot(itIdx, slIdx, {
                                                        weight: parseNumInput(e.target.value) ?? 0,
                                                      })
                                                    }
                                                    className="w-full px-2 py-1.5 text-xs font-mono rounded-lg bg-slate-950 border border-slate-700 text-white"
                                                  />
                                                </div>

                                                <div className="sm:col-span-3 flex items-center justify-between pt-3">
                                                  <span className="text-[10px] font-mono text-purple-300 font-bold">
                                                    {formatIDR((Number(slot.weight) || 0) * slotPpg)}
                                                  </span>
                                                  {(item.filamentSlots || []).length > 1 && (
                                                    <button
                                                      type="button"
                                                      onClick={() => handleRemoveFilamentSlot(itIdx, slIdx)}
                                                      className="p-1 text-slate-500 hover:text-rose-400 cursor-pointer"
                                                      title="Hapus Slot Filament"
                                                    >
                                                      <Trash2 className="w-3.5 h-3.5" />
                                                    </button>
                                                  )}
                                                </div>
                                              </div>

                                              {!slot.selectedMaterialId && (
                                                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-1">
                                                  <div className="sm:col-span-3">
                                                    <select
                                                      value={slot.customMaterialType || "PLA"}
                                                      onChange={(e) =>
                                                        handleUpdateFilamentSlot(itIdx, slIdx, {
                                                          customMaterialType: e.target.value,
                                                        })
                                                      }
                                                      className="w-full px-2 py-1 text-[11px] rounded-lg bg-slate-950 border border-slate-700 text-white"
                                                    >
                                                      <option value="PLA">PLA</option>
                                                      <option value="PLA+">PLA+</option>
                                                      <option value="Silk PLA">Silk PLA</option>
                                                      <option value="PETG">PETG</option>
                                                      <option value="ABS">ABS</option>
                                                      <option value="ASA">ASA</option>
                                                      <option value="TPU">TPU</option>
                                                      <option value="Nylon">Nylon / CF</option>
                                                    </select>
                                                  </div>
                                                  <div className="sm:col-span-6 flex items-center gap-1.5">
                                                    <input
                                                      type="color"
                                                      value={slot.customColorHex || "#64748b"}
                                                      onChange={(e) =>
                                                        handleUpdateFilamentSlot(itIdx, slIdx, {
                                                          customColorHex: e.target.value,
                                                        })
                                                      }
                                                      className="w-6 h-6 rounded border-0 bg-transparent p-0 cursor-pointer shrink-0"
                                                    />
                                                    <input
                                                      type="text"
                                                      placeholder="Nama Warna (cth: Merah, Emas)"
                                                      value={slot.customColor || ""}
                                                      onChange={(e) =>
                                                        handleUpdateFilamentSlot(itIdx, slIdx, {
                                                          customColor: e.target.value,
                                                        })
                                                      }
                                                      className="w-full px-2 py-1 text-[11px] rounded-lg bg-slate-950 border border-slate-700 text-white"
                                                    />
                                                  </div>
                                                  <div className="sm:col-span-3">
                                                    <input
                                                      type="number"
                                                      min="1"
                                                      placeholder="Rp 150/g"
                                                      value={slot.customPricePerGram ?? ""}
                                                      onChange={(e) =>
                                                        handleUpdateFilamentSlot(itIdx, slIdx, {
                                                          customPricePerGram: parseNumInput(e.target.value),
                                                        })
                                                      }
                                                      className="w-full px-2 py-1 text-[11px] font-mono rounded-lg bg-slate-950 border border-amber-500/40 text-amber-300"
                                                    />
                                                  </div>
                                                </div>
                                              )}
                                            </div>
                                          );
                                        })}
                                      </div>
                                    </div>
                                  </div>
                                )}

                                {/* Sub-Parts List: Banyak Bagian / Part Tambahan dalam 1 Bed Printing yang Sama */}
                                <div className="p-2.5 rounded-xl bg-slate-950/70 border border-slate-800 space-y-2">
                                  <div className="flex items-center justify-between flex-wrap gap-2">
                                    <div>
                                      <span className="text-[10px] font-bold text-slate-300 uppercase tracking-wide flex items-center gap-1.5">
                                        <Layers className="w-3 h-3 text-rose-400" />
                                        <span>
                                          Daftar Nama Bagian / Part dalam 1 Bed Ini ({(item.subParts || []).length})
                                        </span>
                                      </span>
                                      <span className="text-[10px] text-slate-500 block">
                                        {isMulticolor
                                          ? "Tambahkan 1 atau lebih nama part yang dicetak bersamaan di bed multicolor ini"
                                          : "Tambahkan nama part tambahan jika mencetak banyak part sekaligus dalam 1 bed dengan filament & warna yg sama"}
                                      </span>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => handleAddSubPart(itIdx)}
                                      className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-700 text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
                                    >
                                      <Plus className="w-3 h-3 text-rose-400" />
                                      <span>Tambah Nama Bagian / Part</span>
                                    </button>
                                  </div>

                                  {(item.subParts || []).length > 0 && (
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                                      {(item.subParts || []).map((sp, spIdx) => (
                                        <div
                                          key={sp.id || spIdx}
                                          className="flex items-center gap-1.5 bg-slate-900 border border-slate-800 rounded-lg px-2 py-1"
                                        >
                                          <span className="text-[9px] font-mono text-slate-500 shrink-0">
                                            {spIdx + 1}.
                                          </span>
                                          <input
                                            type="text"
                                            placeholder="Cth: Tutup / Klip / Base"
                                            value={sp.name}
                                            onChange={(e) =>
                                              handleUpdateSubPart(itIdx, spIdx, { name: e.target.value })
                                            }
                                            className="flex-1 min-w-0 bg-transparent text-xs text-white focus:outline-none placeholder:text-slate-600"
                                          />
                                          <input
                                            type="number"
                                            min="1"
                                            title="Jumlah part di bed ini"
                                            value={sp.qty}
                                            onChange={(e) =>
                                              handleUpdateSubPart(itIdx, spIdx, {
                                                qty: Math.max(1, Number(e.target.value) || 1),
                                              })
                                            }
                                            className="w-12 px-1.5 py-0.5 text-[11px] font-mono text-center rounded bg-slate-950 border border-slate-700 text-amber-300"
                                          />
                                          <span className="text-[9px] text-slate-500 shrink-0">pcs</span>
                                          <button
                                            type="button"
                                            onClick={() => handleRemoveSubPart(itIdx, spIdx)}
                                            className="text-slate-500 hover:text-rose-400 p-0.5 cursor-pointer"
                                            title="Hapus Bagian"
                                          >
                                            <X className="w-3 h-3" />
                                          </button>
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </div>

                                {/* Weight, Duration, Qty & Subtotal Row */}
                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 items-center bg-slate-950/60 p-2 rounded-xl border border-slate-800/60">
                                  <div>
                                    <span className="text-[9px] text-slate-500 font-bold block uppercase">
                                      {isMulticolor ? "Total Berat Bed (g)" : "Berat Bed/Part (gram)"}
                                    </span>
                                    {isMulticolor ? (
                                      <div className="px-2 py-1 text-xs font-mono font-bold rounded-lg bg-slate-900 border border-purple-500/30 text-purple-300">
                                        {filSummary.perSetWeight}g ({filSummary.slots.length} slot)
                                      </div>
                                    ) : (
                                      <input
                                        type="number"
                                        min="0"
                                        step="0.5"
                                        placeholder="0"
                                        value={item.modelWeight ?? ""}
                                        onChange={(e) =>
                                          handleItemChange(itIdx, "modelWeight", parseNumInput(e.target.value))
                                        }
                                        className="w-full px-2 py-1 text-xs font-mono rounded-lg bg-slate-900 border border-slate-800 text-white"
                                      />
                                    )}
                                  </div>

                                  <div>
                                    <span className="text-[9px] text-slate-500 font-bold block uppercase">
                                      Durasi Cetak 1 Bed (jam)
                                    </span>
                                    <input
                                      type="number"
                                      step="0.1"
                                      min="0"
                                      placeholder="0"
                                      value={item.printingTime ?? ""}
                                      onChange={(e) =>
                                        handleItemChange(itIdx, "printingTime", parseNumInput(e.target.value))
                                      }
                                      className="w-full px-2 py-1 text-xs font-mono rounded-lg bg-slate-900 border border-slate-800 text-white"
                                    />
                                  </div>

                                  <div>
                                    <span className="text-[9px] text-slate-500 font-bold block uppercase">
                                      Qty Set Bed (Pcs)
                                    </span>
                                    <input
                                      type="number"
                                      min="1"
                                      placeholder="1"
                                      value={item.qtyPart ?? ""}
                                      onChange={(e) =>
                                        handleItemChange(itIdx, "qtyPart", parseNumInput(e.target.value))
                                      }
                                      className="w-full px-2 py-1 text-xs font-mono rounded-lg bg-slate-900 border border-slate-800 text-white"
                                    />
                                  </div>

                                  <div className="flex items-center justify-between pl-1">
                                    <div>
                                      <span className="text-[9px] text-slate-500 font-bold block uppercase">
                                        Subtotal Bahan
                                      </span>
                                      <span className="font-mono font-bold text-xs text-rose-300">
                                        {formatIDR(partMatCostTotal)}
                                      </span>
                                    </div>
                                  </div>
                                </div>
                              </>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Konfigurasi Packaging Produk (Cardboard, Bubblewrap, Mail Wrap) */}
                  <div className="bg-slate-900/90 p-4 rounded-2xl border border-amber-500/30 space-y-3">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <div>
                        <span className="text-xs font-bold text-amber-300 uppercase tracking-wider block">
                          Konfigurasi Kemasan / Packaging Produk
                        </span>
                        <span className="text-[10px] text-slate-400">
                          Pilih Cardboard, centang Bubblewrap &amp; Mail Wrap dari stok kemasan atau input manual
                        </span>
                      </div>
                      <Link
                        href="/inventory"
                        target="_blank"
                        className="text-[10px] font-bold text-amber-400 hover:text-amber-300 flex items-center gap-1"
                      >
                        <span>Kelola Stok Kemasan</span>
                        <ExternalLink className="w-3 h-3" />
                      </Link>
                    </div>

                    <div className="space-y-2.5">
                      {PACKAGING_SLOTS.map((slotDef) => {
                        const pkg = normalizeOrderPackaging(currentOption.packagingConfig || {});
                        const slot = pkg[slotDef.key] || {
                          enabled: false,
                          assetId: null,
                          name: slotDef.shortLabel,
                          qty: 1,
                          unitCost: 0,
                        };
                        const { matched, others } = splitPackagingAssetsBySlot(assets, slotDef.key);
                        const linkedAsset = slot.assetId
                          ? assets.find((a) => a.id === slot.assetId)
                          : null;

                        return (
                          <div
                            key={slotDef.key}
                            className={`p-3 rounded-xl border transition-all space-y-2 ${
                              slot.enabled
                                ? "bg-slate-950/90 border-amber-500/35"
                                : "bg-slate-950/40 border-slate-800/80"
                            }`}
                          >
                            <div className="flex items-center justify-between flex-wrap gap-2">
                              <label className="flex items-center gap-2 cursor-pointer select-none">
                                <input
                                  type="checkbox"
                                  checked={slot.enabled}
                                  onChange={(e) =>
                                    handleUpdatePackagingSlot(slotDef.key, { enabled: e.target.checked })
                                  }
                                  className="w-4 h-4 rounded text-amber-500 bg-slate-900 border-slate-700 cursor-pointer"
                                />
                                <span className="text-xs font-bold text-white">{slotDef.label}</span>
                              </label>

                              {slot.enabled && (
                                <span
                                  className={`text-[9px] font-mono font-bold px-2 py-0.5 rounded border ${
                                    !slot.assetId
                                      ? "text-amber-300 bg-amber-500/10 border-amber-500/30"
                                      : linkedAsset && (linkedAsset.quantity || 0) >= (slot.qty || 1)
                                      ? "text-emerald-300 bg-emerald-500/10 border-emerald-500/30"
                                      : "text-rose-300 bg-rose-500/15 border-rose-500/30"
                                  }`}
                                >
                                  {!slot.assetId
                                    ? "Belum pilih stok (Manual)"
                                    : linkedAsset
                                    ? `Stok: ${linkedAsset.quantity ?? 0} pcs`
                                    : "Stok tidak ditemukan"}
                                </span>
                              )}
                            </div>

                            {slot.enabled && (
                              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center pt-1">
                                <div className="sm:col-span-7">
                                  <span className="text-[9px] text-slate-400 font-bold uppercase block mb-0.5">
                                    Pilih dari Stok {slotDef.shortLabel}
                                  </span>
                                  <select
                                    value={slot.assetId || ""}
                                    onChange={(e) => {
                                      const aid = e.target.value || null;
                                      const found = aid ? assets.find((a) => a.id === aid) : null;
                                      handleUpdatePackagingSlot(slotDef.key, {
                                        assetId: aid,
                                        name: found ? found.name : slotDef.shortLabel,
                                        unitCost: found && Number(found.price) > 0 ? Number(found.price) : slot.unitCost,
                                      });
                                    }}
                                    className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-slate-900 border border-slate-800 text-white focus:outline-none focus:border-amber-500"
                                  >
                                    <option value="">✏️ Input Manual (Belum ada di stok)</option>
                                    {matched.length > 0 && (
                                      <optgroup label={`Stok ${slotDef.shortLabel}`}>
                                        {matched.map((a) => (
                                          <option key={a.id} value={a.id}>
                                            {a.name} {a.size ? `(${a.size})` : ""} — Stok: {a.quantity ?? 0} pcs (@ Rp{" "}
                                            {Math.round(a.price || 0).toLocaleString("id-ID")})
                                          </option>
                                        ))}
                                      </optgroup>
                                    )}
                                    {others.length > 0 && (
                                      <optgroup label="Stok Kemasan Lainnya">
                                        {others.map((a) => (
                                          <option key={a.id} value={a.id}>
                                            {a.name} {a.size ? `(${a.size})` : ""} — Stok: {a.quantity ?? 0} pcs (@ Rp{" "}
                                            {Math.round(a.price || 0).toLocaleString("id-ID")})
                                          </option>
                                        ))}
                                      </optgroup>
                                    )}
                                  </select>
                                </div>

                                <div className="sm:col-span-2">
                                  <span className="text-[9px] text-slate-400 font-bold uppercase block mb-0.5">
                                    Qty Pakai
                                  </span>
                                  <input
                                    type="number"
                                    min="1"
                                    value={slot.qty ?? ""}
                                    onChange={(e) =>
                                      handleUpdatePackagingSlot(slotDef.key, {
                                        qty: Math.max(1, Number(parseNumInput(e.target.value)) || 1),
                                      })
                                    }
                                    className="w-full px-2 py-1.5 text-xs font-mono rounded-lg bg-slate-900 border border-slate-800 text-white"
                                  />
                                </div>

                                <div className="sm:col-span-3">
                                  <span className="text-[9px] text-slate-400 font-bold uppercase block mb-0.5">
                                    Biaya / Unit (Rp)
                                  </span>
                                  <input
                                    type="number"
                                    min="0"
                                    value={slot.unitCost ?? ""}
                                    onChange={(e) =>
                                      handleUpdatePackagingSlot(slotDef.key, {
                                        unitCost: parseNumInput(e.target.value),
                                      })
                                    }
                                    className="w-full px-2 py-1.5 text-xs font-mono rounded-lg bg-slate-900 border border-slate-800 text-amber-300"
                                  />
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* OPSI TINGKAT 2: SUB-OPSI DI DALAM OPSI INDUK (misal: Warna di dalam Ukuran) */}
                  {(() => {
                    const subList = currentOption.subOptions || [];
                    const safeSubIdx =
                      activeSubOptionIndex >= 0 && activeSubOptionIndex < subList.length
                        ? activeSubOptionIndex
                        : 0;
                    const activeSub = subList[safeSubIdx];
                    const subLabel = formData.subOptionGroupLabel || "Warna";
                    const parentLabel = formData.optionGroupLabel || "Ukuran";
                    const print3dItems = (currentOption.items || []).filter(
                      (it) => it.partType !== "non_3d"
                    );

                    const updateSubItemOverride = (
                      itemId: string,
                      isFirst3D: boolean,
                      patch: Partial<SubOptionFilamentOverride>
                    ) => {
                      if (!activeSub) return;
                      const prevMap = activeSub.itemFilamentOverrides || {};
                      const curOv =
                        prevMap[itemId] ||
                        (isFirst3D
                          ? {
                              printMode: activeSub.printMode || "single_color",
                              selectedMaterialId: activeSub.selectedMaterialId,
                              customMaterialType: activeSub.customMaterialType,
                              customPricePerGram: activeSub.customPricePerGram,
                              customColor: activeSub.customColor,
                              customColorHex: activeSub.customColorHex,
                              modelWeight: activeSub.overrideModelWeight,
                              printingTime: activeSub.overridePrintingTime,
                              filamentSlots: activeSub.filamentSlots,
                            }
                          : {});
                      const mergedOv = { ...curOv, ...patch };
                      const nextMap = { ...prevMap, [itemId]: mergedOv };
                      const subPatch: Partial<ProductSubOption> = {
                        itemFilamentOverrides: nextMap,
                      };
                      if (isFirst3D) {
                        const { modelWeight: ovW, printingTime: ovT, ...restOv } = mergedOv;
                        Object.assign(subPatch, restOv, {
                          overrideModelWeight: ovW,
                          overridePrintingTime: ovT,
                        });
                      }
                      handleUpdateSubOption(safeSubIdx, subPatch);
                    };

                    const subEffectiveOpt = activeSub
                      ? resolveEffectiveOption(currentOption, activeSub)
                      : null;
                    const subCosts = subEffectiveOpt ? calculateOptionCosts(subEffectiveOpt) : null;

                    return (
                      <div className="bg-slate-900/90 p-4 rounded-2xl border border-purple-500/30 space-y-3">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <span className="text-xs font-bold text-purple-300 uppercase tracking-wider flex items-center gap-1.5">
                              <Sparkles className="w-3.5 h-3.5" />
                              <span>
                                Sub-Opsi Tingkat 2: {subLabel} untuk &quot;{currentOption.name}&quot; ({subList.length})
                              </span>
                            </span>
                            <span className="text-[10px] text-slate-400 block mt-0.5">
                              Sub-opsi mewarisi berat, durasi cetak, part non-3D, dan kemasan dari {parentLabel} di atas — cukup sesuaikan {subLabel.toLowerCase()}/spul, multicolor, SKU, atau override harga.
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                            {formData.options.length > 1 && subList.length > 0 && (
                              <button
                                type="button"
                                onClick={handleCopySubOptionsToAllParents}
                                className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-[10px] font-bold transition-all cursor-pointer"
                                title={`Salin daftar ${subLabel} ke semua ${parentLabel} lain`}
                              >
                                Salin ke Semua {parentLabel}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleAddSubOption()}
                              className="px-2.5 py-1 rounded-lg bg-purple-600/20 hover:bg-purple-600/30 text-purple-200 border border-purple-500/40 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                            >
                              <Plus className="w-3 h-3" />
                              <span>Tambah {subLabel}</span>
                            </button>
                          </div>
                        </div>

                        {subList.length === 0 ? (
                          <div className="p-3 rounded-xl bg-slate-950/60 border border-dashed border-slate-800 flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[11px] text-slate-500">
                              Belum ada sub-opsi tingkat 2 di &quot;{currentOption.name}&quot;. Klik &quot;Tambah {subLabel}&quot; jika varian memiliki kombinasi bertingkat (misal: Ukuran → Warna).
                            </span>
                            <div className="flex items-center gap-1">
                              {[
                                { name: "Hitam", hex: "#1e293b" },
                                { name: "Putih", hex: "#f8fafc" },
                                { name: "Merah", hex: "#ef4444" },
                                { name: "Biru", hex: "#3b82f6" },
                              ].map((preset) => (
                                <button
                                  key={preset.name}
                                  type="button"
                                  onClick={() =>
                                    handleAddSubOption({
                                      name: preset.name,
                                      selectedMaterialId: null,
                                      customColor: preset.name,
                                      customColorHex: preset.hex,
                                    })
                                  }
                                  className="px-2 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[10px] text-slate-300 flex items-center gap-1 cursor-pointer"
                                  title={`Tambah cepat ${subLabel}: ${preset.name}`}
                                >
                                  <span
                                    className="w-2.5 h-2.5 rounded-full border border-white/20"
                                    style={{ backgroundColor: preset.hex }}
                                  />
                                  <span>+{preset.name}</span>
                                </button>
                              ))}
                            </div>
                          </div>
                        ) : (
                          <>
                            {/* Sub-Option Tabs */}
                            <div className="flex flex-wrap gap-1.5">
                              {subList.map((sub, sIdx) => {
                                const preview = getSubOptionColorPreview(
                                  sub,
                                  materials,
                                  print3dItems[0]
                                );
                                const effS = resolveEffectiveOption(currentOption, sub);
                                const sc = calculateOptionCosts(effS);
                                return (
                                  <div
                                    key={sub.id || sIdx}
                                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-bold transition-all ${
                                      safeSubIdx === sIdx
                                        ? "bg-purple-600/25 border-purple-400 text-white"
                                        : "bg-slate-950 border-slate-800 text-slate-400 hover:text-white"
                                    }`}
                                  >
                                    <button
                                      type="button"
                                      onClick={() => setActiveSubOptionIndex(sIdx)}
                                      className="inline-flex items-center gap-1.5 cursor-pointer"
                                    >
                                      <span className="flex items-center -space-x-1">
                                        {preview.dots.slice(0, 3).map((hex, dIdx) => (
                                          <span
                                            key={dIdx}
                                            className="w-2.5 h-2.5 rounded-full border border-slate-900 inline-block"
                                            style={{ backgroundColor: hex }}
                                          />
                                        ))}
                                      </span>
                                      <span>{sub.name || `Sub ${sIdx + 1}`}</span>
                                      {sc && (
                                        <span className="text-[10px] font-mono text-purple-200/90">
                                          • {formatIDR(sc.actualPrice)}
                                        </span>
                                      )}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleRemoveSubOption(sIdx)}
                                      className="text-slate-500 hover:text-rose-400 ml-0.5 cursor-pointer"
                                      title={`Hapus ${sub.name}`}
                                    >
                                      <X className="w-3 h-3" />
                                    </button>
                                  </div>
                                );
                              })}
                            </div>

                            {/* Active Sub-Option Editor */}
                            {activeSub && (
                              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                                  <div>
                                    <label className="block text-[9px] font-bold text-slate-400 uppercase mb-1">
                                      Nama {subLabel}
                                    </label>
                                    <input
                                      type="text"
                                      value={activeSub.name}
                                      placeholder={`Misal: Hitam / Silk Gold`}
                                      onChange={(e) =>
                                        handleUpdateSubOption(safeSubIdx, { name: e.target.value })
                                      }
                                      className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-slate-900 border border-slate-700 text-white focus:outline-none focus:border-purple-400"
                                    />
                                  </div>

                                  <div>
                                    <div className="flex items-center justify-between mb-1">
                                      <label className="block text-[9px] font-bold text-slate-400 uppercase">
                                        SKU Kombinasi
                                      </label>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          const allSkus = collectAllUsedSkus();
                                          const genSku = generateNextProductOptionSku(
                                            currentOption.sku || formData.sku || "",
                                            safeSubIdx + 1,
                                            allSkus
                                          );
                                          handleUpdateSubOption(safeSubIdx, { sku: genSku });
                                        }}
                                        className="text-[9px] text-purple-300 hover:text-purple-200 font-bold flex items-center gap-0.5 cursor-pointer"
                                      >
                                        <Dices className="w-2.5 h-2.5" />
                                        <span>Acak</span>
                                      </button>
                                    </div>
                                    <input
                                      type="text"
                                      value={activeSub.sku || ""}
                                      onChange={(e) =>
                                        handleUpdateSubOption(safeSubIdx, {
                                          sku: e.target.value.toUpperCase(),
                                        })
                                      }
                                      className="w-full px-2.5 py-1.5 text-xs font-mono uppercase rounded-lg bg-slate-900 border border-slate-700 text-white focus:outline-none focus:border-purple-400"
                                    />
                                  </div>

                                  <div>
                                    <label className="block text-[9px] font-bold text-slate-400 uppercase mb-1">
                                      Override Harga Jual (Opsional)
                                    </label>
                                    <input
                                      type="number"
                                      min="0"
                                      placeholder={
                                        subCosts
                                          ? `Otomatis (${formatIDR(subCosts.suggestedPrice)})`
                                          : "Otomatis"
                                      }
                                      value={activeSub.manualPrice ?? ""}
                                      onChange={(e) =>
                                        handleUpdateSubOption(safeSubIdx, {
                                          manualPrice: parseNumInput(e.target.value),
                                        })
                                      }
                                      className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg bg-slate-900 border border-slate-700 text-rose-300 focus:outline-none focus:border-purple-400"
                                    />
                                  </div>
                                </div>

                                {/* Filament & Warna per 3D Component */}
                                {print3dItems.length > 0 && (
                                  <div className="space-y-2 pt-2 border-t border-slate-800/80">
                                    <span className="text-[10px] font-bold text-slate-300 uppercase block">
                                      Pilihan Warna &amp; Filamen untuk &quot;{activeSub.name}&quot;
                                    </span>
                                    {print3dItems.map((pItem, pIdx) => {
                                      const isFirst3D = pIdx === 0;
                                      const curOv: SubOptionFilamentOverride =
                                        activeSub.itemFilamentOverrides?.[pItem.id] ||
                                        (isFirst3D
                                          ? {
                                              printMode:
                                                activeSub.printMode || pItem.printMode || "single_color",
                                              selectedMaterialId:
                                                activeSub.selectedMaterialId !== undefined
                                                  ? activeSub.selectedMaterialId
                                                  : pItem.selectedMaterialId,
                                              customMaterialType: activeSub.customMaterialType || "PLA",
                                              customPricePerGram:
                                                activeSub.customPricePerGram ??
                                                pItem.customPricePerGram,
                                              customColor:
                                                activeSub.customColor ?? pItem.customColor,
                                              customColorHex:
                                                activeSub.customColorHex ?? pItem.customColorHex,
                                              modelWeight: activeSub.overrideModelWeight,
                                              printingTime: activeSub.overridePrintingTime,
                                              filamentSlots:
                                                activeSub.filamentSlots || pItem.filamentSlots,
                                            }
                                          : {
                                              printMode: pItem.printMode || "single_color",
                                              selectedMaterialId: pItem.selectedMaterialId,
                                              customPricePerGram: pItem.customPricePerGram,
                                              customColor: pItem.customColor,
                                              customColorHex: pItem.customColorHex,
                                              modelWeight: null,
                                              printingTime: null,
                                              filamentSlots: pItem.filamentSlots,
                                            });
                                      const ovMulticolor = curOv.printMode === "multicolor";
                                      const parentW = compute3DPartFilamentSummary(
                                        pItem,
                                        materials
                                      ).perSetWeight;
                                      const parentT = Number(pItem.printingTime) || 0;
                                      const effectiveW = compute3DPartFilamentSummary(
                                        {
                                          ...pItem,
                                          printMode: curOv.printMode || pItem.printMode,
                                          filamentSlots: curOv.filamentSlots ?? pItem.filamentSlots,
                                          modelWeight:
                                            curOv.modelWeight !== undefined &&
                                            curOv.modelWeight !== null &&
                                            curOv.modelWeight !== ""
                                              ? Number(curOv.modelWeight)
                                              : pItem.modelWeight,
                                        },
                                        materials
                                      ).perSetWeight;
                                      const effectiveT =
                                        curOv.printingTime !== undefined &&
                                        curOv.printingTime !== null &&
                                        curOv.printingTime !== ""
                                          ? Number(curOv.printingTime)
                                          : parentT;

                                      return (
                                        <div
                                          key={pItem.id}
                                          className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800 space-y-2"
                                        >
                                          <div className="flex flex-wrap items-center justify-between gap-2">
                                            <span className="text-[11px] font-bold text-white">
                                              🖨️ {pItem.name} ({effectiveW}g • {effectiveT} jam)
                                            </span>
                                            <div className="inline-flex bg-slate-950 p-0.5 rounded-lg border border-slate-800">
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  updateSubItemOverride(pItem.id, isFirst3D, {
                                                    printMode: "single_color",
                                                  })
                                                }
                                                className={`px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
                                                  !ovMulticolor
                                                    ? "bg-slate-800 text-white"
                                                    : "text-slate-400"
                                                }`}
                                              >
                                                1 Warna
                                              </button>
                                              <button
                                                type="button"
                                                onClick={() => {
                                                  const slots =
                                                    curOv.filamentSlots &&
                                                    curOv.filamentSlots.length > 0
                                                      ? curOv.filamentSlots
                                                      : pItem.filamentSlots &&
                                                        pItem.filamentSlots.length > 0
                                                      ? JSON.parse(
                                                          JSON.stringify(pItem.filamentSlots)
                                                        )
                                                      : [
                                                          {
                                                            id: `s1-${Date.now()}`,
                                                            selectedMaterialId:
                                                              curOv.selectedMaterialId ||
                                                              materials[0]?.id ||
                                                              null,
                                                            customMaterialType: "PLA",
                                                            customColor:
                                                              curOv.customColor || "Warna 1",
                                                            customColorHex:
                                                              curOv.customColorHex || "#1e293b",
                                                            weight: Math.round(parentW * 0.6) || 15,
                                                          },
                                                          {
                                                            id: `s2-${Date.now()}`,
                                                            selectedMaterialId: null,
                                                            customMaterialType: "PLA",
                                                            customColor: "Warna 2",
                                                            customColorHex: "#f8fafc",
                                                            weight: Math.round(parentW * 0.4) || 10,
                                                          },
                                                        ];
                                                  updateSubItemOverride(pItem.id, isFirst3D, {
                                                    printMode: "multicolor",
                                                    filamentSlots: slots,
                                                  });
                                                }}
                                                className={`px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
                                                  ovMulticolor
                                                    ? "bg-purple-600 text-white"
                                                    : "text-slate-400"
                                                }`}
                                              >
                                                Multicolor
                                              </button>
                                            </div>
                                          </div>

                                          {!ovMulticolor ? (
                                            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                                              <div className="sm:col-span-5">
                                                <select
                                                  value={curOv.selectedMaterialId || ""}
                                                  onChange={(e) => {
                                                    const mid = e.target.value || null;
                                                    const mat = materials.find((m) => m.id === mid);
                                                    updateSubItemOverride(pItem.id, isFirst3D, {
                                                      selectedMaterialId: mid,
                                                      customColor: mat?.color || curOv.customColor,
                                                      customColorHex:
                                                        mat?.colorHex || curOv.customColorHex,
                                                    });
                                                  }}
                                                  className="w-full px-2 py-1.5 text-xs rounded-lg bg-slate-950 border border-slate-700 text-white truncate"
                                                >
                                                  <option value="">Kustom Warna / Filamen</option>
                                                  {materials.map((m) => (
                                                    <option key={m.id} value={m.id}>
                                                      {m.brand} {m.materialType} • {m.color} (@ Rp{" "}
                                                      {Math.round(m.pricePerGram || 150)}/g)
                                                    </option>
                                                  ))}
                                                </select>
                                              </div>

                                              {!curOv.selectedMaterialId && (
                                                <>
                                                  <div className="sm:col-span-4 flex items-center gap-1.5">
                                                    <input
                                                      type="color"
                                                      value={curOv.customColorHex || "#64748b"}
                                                      onChange={(e) =>
                                                        updateSubItemOverride(pItem.id, isFirst3D, {
                                                          customColorHex: e.target.value,
                                                        })
                                                      }
                                                      className="w-6 h-6 rounded border-0 bg-transparent p-0 cursor-pointer shrink-0"
                                                    />
                                                    <input
                                                      type="text"
                                                      placeholder="Nama Warna"
                                                      value={curOv.customColor || ""}
                                                      onChange={(e) =>
                                                        updateSubItemOverride(pItem.id, isFirst3D, {
                                                          customColor: e.target.value,
                                                        })
                                                      }
                                                      className="w-full px-2 py-1 text-xs rounded-lg bg-slate-950 border border-slate-700 text-white"
                                                    />
                                                  </div>
                                                  <div className="sm:col-span-3">
                                                    <input
                                                      type="number"
                                                      min="1"
                                                      placeholder="Rp 150/g"
                                                      value={curOv.customPricePerGram ?? ""}
                                                      onChange={(e) =>
                                                        updateSubItemOverride(pItem.id, isFirst3D, {
                                                          customPricePerGram: parseNumInput(
                                                            e.target.value
                                                          ),
                                                        })
                                                      }
                                                      className="w-full px-2 py-1 text-xs font-mono rounded-lg bg-slate-950 border border-amber-500/40 text-amber-300"
                                                    />
                                                  </div>
                                                </>
                                              )}
                                            </div>
                                          ) : (
                                            <div className="space-y-1.5">
                                              {(curOv.filamentSlots || []).map((sl, slIdx) => (
                                                <div
                                                  key={sl.id || slIdx}
                                                  className="grid grid-cols-1 sm:grid-cols-12 gap-1.5 items-center"
                                                >
                                                  <div className="sm:col-span-5">
                                                    <select
                                                      value={sl.selectedMaterialId || ""}
                                                      onChange={(e) => {
                                                        const mid = e.target.value || null;
                                                        const mat = materials.find(
                                                          (m) => m.id === mid
                                                        );
                                                        const nextSlots = (
                                                          curOv.filamentSlots || []
                                                        ).map((x, xi) =>
                                                          xi === slIdx
                                                            ? {
                                                                ...x,
                                                                selectedMaterialId: mid,
                                                                customMaterialType:
                                                                  mat?.materialType ||
                                                                  x.customMaterialType ||
                                                                  "PLA",
                                                                customColor:
                                                                  mat?.color || x.customColor,
                                                                customColorHex:
                                                                  mat?.colorHex || x.customColorHex,
                                                              }
                                                            : x
                                                        );
                                                        updateSubItemOverride(pItem.id, isFirst3D, {
                                                          filamentSlots: nextSlots,
                                                        });
                                                      }}
                                                      className="w-full px-2 py-1 text-[11px] rounded-lg bg-slate-950 border border-slate-700 text-white"
                                                    >
                                                      <option value="">Kustom Filamen</option>
                                                      {materials.map((m) => (
                                                        <option key={m.id} value={m.id}>
                                                          {m.brand} {m.materialType} • {m.color}
                                                        </option>
                                                      ))}
                                                    </select>
                                                  </div>
                                                  {!sl.selectedMaterialId && (
                                                    <div className="sm:col-span-4 flex items-center gap-1">
                                                      <input
                                                        type="color"
                                                        value={sl.customColorHex || "#64748b"}
                                                        onChange={(e) => {
                                                          const nextSlots = (
                                                            curOv.filamentSlots || []
                                                          ).map((x, xi) =>
                                                            xi === slIdx
                                                              ? {
                                                                  ...x,
                                                                  customColorHex: e.target.value,
                                                                }
                                                              : x
                                                          );
                                                          updateSubItemOverride(
                                                            pItem.id,
                                                            isFirst3D,
                                                            { filamentSlots: nextSlots }
                                                          );
                                                        }}
                                                        className="w-5 h-5 rounded border-0 bg-transparent p-0 cursor-pointer shrink-0"
                                                      />
                                                      <input
                                                        type="text"
                                                        placeholder="Warna"
                                                        value={sl.customColor || ""}
                                                        onChange={(e) => {
                                                          const nextSlots = (
                                                            curOv.filamentSlots || []
                                                          ).map((x, xi) =>
                                                            xi === slIdx
                                                              ? { ...x, customColor: e.target.value }
                                                              : x
                                                          );
                                                          updateSubItemOverride(
                                                            pItem.id,
                                                            isFirst3D,
                                                            { filamentSlots: nextSlots }
                                                          );
                                                        }}
                                                        className="w-full px-1.5 py-1 text-[11px] rounded bg-slate-950 border border-slate-700 text-white"
                                                      />
                                                    </div>
                                                  )}
                                                  <div
                                                    className={
                                                      sl.selectedMaterialId
                                                        ? "sm:col-span-6 flex items-center gap-1"
                                                        : "sm:col-span-2"
                                                    }
                                                  >
                                                    <input
                                                      type="number"
                                                      min="0"
                                                      step="0.5"
                                                      value={sl.weight ?? ""}
                                                      onChange={(e) => {
                                                        const nextSlots = (
                                                          curOv.filamentSlots || []
                                                        ).map((x, xi) =>
                                                          xi === slIdx
                                                            ? {
                                                                ...x,
                                                                weight:
                                                                  parseNumInput(e.target.value) ?? 0,
                                                              }
                                                            : x
                                                        );
                                                        updateSubItemOverride(
                                                          pItem.id,
                                                          isFirst3D,
                                                          { filamentSlots: nextSlots }
                                                        );
                                                      }}
                                                      className="w-full px-1.5 py-1 text-[11px] font-mono rounded bg-slate-950 border border-slate-700 text-white"
                                                      placeholder="gram"
                                                    />
                                                  </div>
                                                  <div className="sm:col-span-1 flex justify-end">
                                                    {(curOv.filamentSlots || []).length > 1 && (
                                                      <button
                                                        type="button"
                                                        onClick={() => {
                                                          const nextSlots = (
                                                            curOv.filamentSlots || []
                                                          ).filter((_, xi) => xi !== slIdx);
                                                          updateSubItemOverride(
                                                            pItem.id,
                                                            isFirst3D,
                                                            { filamentSlots: nextSlots }
                                                          );
                                                        }}
                                                        className="text-slate-500 hover:text-rose-400 p-0.5"
                                                      >
                                                        <Trash2 className="w-3 h-3" />
                                                      </button>
                                                    )}
                                                  </div>
                                                </div>
                                              ))}
                                              <button
                                                type="button"
                                                onClick={() => {
                                                  const nextSlots: OrderFilamentSlot[] = [
                                                    ...(curOv.filamentSlots || []),
                                                    {
                                                      id: `sl-${Date.now()}`,
                                                      selectedMaterialId: null,
                                                      customMaterialType: "PLA",
                                                      customColor: `Warna ${
                                                        (curOv.filamentSlots || []).length + 1
                                                      }`,
                                                      customColorHex: "#3b82f6",
                                                      weight: 10,
                                                    },
                                                  ];
                                                  updateSubItemOverride(pItem.id, isFirst3D, {
                                                    filamentSlots: nextSlots,
                                                  });
                                                }}
                                                className="text-[10px] font-bold text-purple-300 hover:text-purple-200 inline-flex items-center gap-1 cursor-pointer"
                                              >
                                                <Plus className="w-3 h-3" />
                                                <span>Tambah Slot Warna</span>
                                              </button>
                                            </div>
                                          )}

                                          {/* Override Berat (g) & Durasi Cetak (jam) khusus Sub-Opsi ini */}
                                          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-800/70">
                                            <div>
                                              <label className="block text-[9px] font-bold text-slate-400 uppercase mb-0.5">
                                                Berat Khusus Sub-Opsi (gram)
                                              </label>
                                              {ovMulticolor ? (
                                                <div className="px-2 py-1 text-[11px] font-mono rounded-lg bg-slate-950 border border-purple-500/30 text-purple-300">
                                                  {effectiveW}g (total slot multicolor)
                                                </div>
                                              ) : (
                                                <input
                                                  type="number"
                                                  min="0"
                                                  step="0.5"
                                                  placeholder={`Ikut Induk (${parentW}g)`}
                                                  value={curOv.modelWeight ?? ""}
                                                  onChange={(e) =>
                                                    updateSubItemOverride(pItem.id, isFirst3D, {
                                                      modelWeight: parseNumInput(e.target.value),
                                                    })
                                                  }
                                                  className="w-full px-2 py-1 text-xs font-mono rounded-lg bg-slate-950 border border-slate-700 text-white placeholder:text-slate-600 focus:outline-none focus:border-purple-400"
                                                />
                                              )}
                                            </div>
                                            <div>
                                              <label className="block text-[9px] font-bold text-slate-400 uppercase mb-0.5">
                                                Durasi Cetak Khusus Sub-Opsi (jam)
                                              </label>
                                              <input
                                                type="number"
                                                min="0"
                                                step="0.1"
                                                placeholder={`Ikut Induk (${parentT} jam)`}
                                                value={curOv.printingTime ?? ""}
                                                onChange={(e) =>
                                                  updateSubItemOverride(pItem.id, isFirst3D, {
                                                    printingTime: parseNumInput(e.target.value),
                                                  })
                                                }
                                                className="w-full px-2 py-1 text-xs font-mono rounded-lg bg-slate-950 border border-slate-700 text-white placeholder:text-slate-600 focus:outline-none focus:border-purple-400"
                                              />
                                            </div>
                                          </div>
                                        </div>
                                      );
                                    })}
                                  </div>
                                )}

                                {/* Live Sub-Option Financial Summary */}
                                {subCosts && (
                                  <div className="p-2 rounded-lg bg-slate-900 border border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
                                    <span className="text-slate-400">
                                      Berat: <strong className="text-white">{subCosts.totalWeight}g</strong> • Durasi:{" "}
                                      <strong className="text-white">{subCosts.totalTime} jam</strong> • HPP:{" "}
                                      <strong className="text-slate-200">{formatIDR(subCosts.totalBaseCost)}</strong>
                                    </span>
                                    <span className="text-emerald-400">
                                      Laba: <strong>{formatIDR(subCosts.profit)}</strong> • Harga:{" "}
                                      <strong className="text-rose-400">{formatIDR(subCosts.actualPrice)}</strong>
                                    </span>
                                  </div>
                                )}
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    );
                  })()}

                  {/* Tarif Penjualan Jasa Cetak Retail (Marketplace & Direct) */}
                  <div className="bg-slate-900/90 p-4 rounded-2xl border border-rose-500/30 space-y-3">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <div className="flex items-center gap-2">
                        <Coins className="w-4 h-4 text-rose-400" />
                        <div>
                          <span className="text-xs font-bold text-rose-300 uppercase tracking-wider block">
                            Tarif Penjualan Jasa Cetak Retail (Marketplace &amp; Direct)
                          </span>
                          <span className="text-[10px] text-slate-400">
                            Harga bahan baku dan biaya cetak dikalikan langsung dengan tarif retail farm
                          </span>
                        </div>
                      </div>
                      <span className="text-[10px] font-mono text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
                        Formula Retail Aktif
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                      <div>
                        <label className="block text-[10px] font-bold text-slate-300 uppercase mb-1">
                          Tarif Bahan per Gram (Rp/gr)
                        </label>
                        <input
                          type="number"
                          placeholder={String(settings.retailPricePerGram || 400)}
                          value={currentOption.retailPricePerGram ?? ""}
                          onChange={(e) =>
                            handleOptionParamChange("retailPricePerGram", parseNumInput(e.target.value))
                          }
                          className="w-full px-3 py-1.5 text-xs font-mono rounded-xl bg-slate-950 border border-slate-800 text-rose-300 font-bold focus:outline-none focus:border-rose-500"
                        />
                        <span className="text-[9px] text-slate-500 mt-0.5 block">
                          Default farm: Rp {settings.retailPricePerGram || 400}/gr
                        </span>
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold text-slate-300 uppercase mb-1">
                          Tarif Cetak per Jam (Rp/jam)
                        </label>
                        <input
                          type="number"
                          placeholder={String(settings.retailPricePerHour || 3000)}
                          value={currentOption.retailPricePerHour ?? ""}
                          onChange={(e) =>
                            handleOptionParamChange("retailPricePerHour", parseNumInput(e.target.value))
                          }
                          className="w-full px-3 py-1.5 text-xs font-mono rounded-xl bg-slate-950 border border-slate-800 text-rose-300 font-bold focus:outline-none focus:border-rose-500"
                        />
                        <span className="text-[9px] text-slate-500 mt-0.5 block">
                          Default farm: Rp {settings.retailPricePerHour || 3000}/jam
                        </span>
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold text-slate-300 uppercase mb-1">
                          Biaya Dus / Packing (Rp)
                        </label>
                        <input
                          type="number"
                          placeholder="2000"
                          value={currentOption.packagingCost ?? ""}
                          onChange={(e) =>
                            handleOptionParamChange("packagingCost", parseNumInput(e.target.value))
                          }
                          className="w-full px-3 py-1.5 text-xs font-mono rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:border-rose-500"
                        />
                        <span className="text-[9px] text-slate-500 mt-0.5 block">
                          Kemasan &amp; bubble
                        </span>
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold text-slate-300 uppercase mb-1">
                          Biaya Aksesoris Tambahan (Rp)
                        </label>
                        <input
                          type="number"
                          placeholder="0"
                          value={currentOption.hardwareCost ?? ""}
                          onChange={(e) =>
                            handleOptionParamChange("hardwareCost", parseNumInput(e.target.value))
                          }
                          className="w-full px-3 py-1.5 text-xs font-mono rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:border-rose-500"
                        />
                        <span className="text-[9px] text-slate-500 mt-0.5 block">
                          {currentOptionCosts && currentOptionCosts.otherPartsCost > 0 ? (
                            <span className="text-cyan-400 font-semibold">
                              + {formatIDR(currentOptionCosts.otherPartsCost)} dari Komponen Part Lain
                            </span>
                          ) : (
                            "Baut, mur, magnet, gantungan"
                          )}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Rincian Hasil Perhitungan Jasa Cetak Retail */}
                  {currentOptionCosts && (
                    <div className="bg-slate-900/90 p-4 rounded-2xl border border-slate-800 space-y-3">
                      <div className="flex items-center justify-between flex-wrap gap-2">
                        <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider">
                          Kalkulasi Komponen Jasa Cetak Retail
                        </span>
                        <span className="text-xs font-mono font-bold text-rose-400">
                          Subtotal Jasa Cetak: {formatIDR(currentOptionCosts.retailSubtotal)}
                        </span>
                      </div>

                      {/* Multi-segment Retail Bar */}
                      <div className="h-2.5 w-full rounded-full bg-slate-950 overflow-hidden flex">
                        <div
                          style={{ width: `${currentOptionCosts.costBreakdown.matPct}%` }}
                          className="bg-rose-500 h-full transition-all"
                          title={`Bahan Baku Retail: ${currentOptionCosts.costBreakdown.matPct}%`}
                        />
                        <div
                          style={{ width: `${currentOptionCosts.costBreakdown.printPct}%` }}
                          className="bg-amber-500 h-full transition-all"
                          title={`Biaya Cetak Retail: ${currentOptionCosts.costBreakdown.printPct}%`}
                        />
                        <div
                          style={{ width: `${currentOptionCosts.costBreakdown.packPct}%` }}
                          className="bg-cyan-500 h-full transition-all"
                          title={`Kemasan & Aksesoris: ${currentOptionCosts.costBreakdown.packPct}%`}
                        />
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                        {/* 1. Bahan Baku Retail */}
                        <div className="bg-slate-950 p-3 rounded-xl border border-slate-800/80">
                          <div className="flex items-center justify-between text-[10px] text-slate-400 font-bold mb-1">
                            <span className="flex items-center gap-1">
                              <span className="w-2 h-2 rounded-full bg-rose-500 inline-block" /> 1. Bahan Baku
                            </span>
                            <span>{currentOptionCosts.costBreakdown.matPct}%</span>
                          </div>
                          <span className="font-mono font-bold text-slate-200 block text-sm">
                            {formatIDR(currentOptionCosts.materialRetailCost)}
                          </span>
                          <span className="text-[10px] text-slate-400 font-mono">
                            {currentOptionCosts.totalWeight}g × Rp {currentOptionCosts.retailRateGram}/gr
                          </span>
                        </div>

                        {/* 2. Biaya Cetak Retail */}
                        <div className="bg-slate-950 p-3 rounded-xl border border-slate-800/80">
                          <div className="flex items-center justify-between text-[10px] text-slate-400 font-bold mb-1">
                            <span className="flex items-center gap-1">
                              <span className="w-2 h-2 rounded-full bg-amber-500 inline-block" /> 2. Biaya Cetak
                            </span>
                            <span>{currentOptionCosts.costBreakdown.printPct}%</span>
                          </div>
                          <span className="font-mono font-bold text-slate-200 block text-sm">
                            {formatIDR(currentOptionCosts.printServiceCost)}
                          </span>
                          <span className="text-[10px] text-slate-400 font-mono">
                            {currentOptionCosts.totalTime} jam × Rp {currentOptionCosts.retailRateHour}/jam
                          </span>
                        </div>

                        {/* 3. Kemasan & Aksesoris */}
                        <div className="bg-slate-950 p-3 rounded-xl border border-slate-800/80">
                          <div className="flex items-center justify-between text-[10px] text-slate-400 font-bold mb-1">
                            <span className="flex items-center gap-1">
                              <span className="w-2 h-2 rounded-full bg-cyan-500 inline-block" /> 3. Kemasan &amp; Part
                            </span>
                            <span>{currentOptionCosts.costBreakdown.packPct}%</span>
                          </div>
                          <span className="font-mono font-bold text-slate-200 block text-sm">
                            {formatIDR(currentOptionCosts.packagingTotal)}
                          </span>
                          <span className="text-[10px] text-slate-400 font-mono">
                            {currentOptionCosts.otherPartsCost > 0
                              ? `Box + Part Lain (${formatIDR(currentOptionCosts.otherPartsCost)})`
                              : "Box & hardware"}
                          </span>
                        </div>

                        {/* 4. Subtotal Jasa Cetak */}
                        <div className="bg-slate-950 p-3 rounded-xl border border-rose-500/30">
                          <div className="flex items-center justify-between text-[10px] text-rose-300 font-bold mb-1">
                            <span className="flex items-center gap-1">
                              <Coins className="w-3 h-3 text-rose-400" /> Subtotal Jasa
                            </span>
                            <span className="text-emerald-400">100%</span>
                          </div>
                          <span className="font-mono font-bold text-rose-400 block text-sm">
                            {formatIDR(currentOptionCosts.retailSubtotal)}
                          </span>
                          <span className="text-[10px] text-slate-400 font-mono">
                            Dasar harga jual
                          </span>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Marketplace Fee & Penetapan Harga Jual Efektif */}
                  <div className="bg-slate-900/90 p-4 rounded-2xl border border-slate-800 space-y-3">
                    <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider block">
                      Fee Platform Marketplace &amp; Penetapan Harga Jual
                    </span>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
                      <div>
                        <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">
                          Fee Platform Marketplace / Pajak (%)
                        </label>
                        <input
                          type="number"
                          placeholder={String(settings.defaultMarketplaceFeePercent ?? 7)}
                          value={currentOption.taxRate ?? ""}
                          onChange={(e) =>
                            handleOptionParamChange("taxRate", parseNumInput(e.target.value))
                          }
                          className="w-full px-3 py-2 text-xs font-mono rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:border-rose-500"
                        />
                        <span className="text-[9px] text-slate-500 mt-0.5 block">
                          Contoh: {settings.defaultMarketplaceFeePercent ?? 7}% (Default) / 10% Shopee
                        </span>
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="text-[10px] font-bold text-slate-400 uppercase">
                            Rekomendasi Harga Jual
                          </label>
                          {currentOptionCosts && (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() =>
                                  handleOptionParamChange(
                                    "manualPrice",
                                    Math.ceil(currentOptionCosts.suggestedPrice / 1000) * 1000
                                  )
                                }
                                className="text-[9px] text-rose-400 hover:text-rose-300 font-bold bg-rose-500/10 px-1.5 py-0.5 rounded"
                                title="Bulatkan ke kelipatan Rp 1.000 terdekat"
                              >
                                +1k
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  handleOptionParamChange(
                                    "manualPrice",
                                    Math.ceil(currentOptionCosts.suggestedPrice / 5000) * 5000
                                  )
                                }
                                className="text-[9px] text-amber-400 hover:text-amber-300 font-bold bg-amber-500/10 px-1.5 py-0.5 rounded"
                                title="Bulatkan ke kelipatan Rp 5.000 terdekat"
                              >
                                +5k
                              </button>
                            </div>
                          )}
                        </div>
                        <div className="w-full px-3 py-2 text-xs font-mono rounded-xl bg-slate-950 border border-slate-800 text-rose-400 font-bold text-sm">
                          {currentOptionCosts ? formatIDR(currentOptionCosts.suggestedPrice) : "Rp 0"}
                        </div>
                        <span className="text-[9px] text-slate-500 mt-0.5 block">
                          Subtotal + gross-up fee marketplace
                        </span>
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold text-amber-400 uppercase mb-1">
                          Harga Jual Manual / Override (Rp)
                        </label>
                        <input
                          type="number"
                          placeholder="Kosong = Gunakan Rekomendasi"
                          value={currentOption.manualPrice ?? ""}
                          onChange={(e) =>
                            handleOptionParamChange("manualPrice", parseNumInput(e.target.value))
                          }
                          className="w-full px-3 py-2 text-xs font-mono rounded-xl bg-slate-950 border border-amber-500/40 text-amber-300 focus:outline-none"
                        />
                        <span className="text-[9px] text-slate-500 mt-0.5 block">
                          Isi jika ingin menetapkan harga custom
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Real Financial Outcome Cards */}
                  {currentOptionCosts && (
                    <div className="bg-slate-900 p-4 rounded-2xl border border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
                      <div>
                        <span className="text-[10px] text-slate-500 block uppercase font-bold">
                          Harga Jual Efektif
                        </span>
                        <span className="font-mono font-black text-rose-400 text-base">
                          {formatIDR(currentOptionCosts.actualPrice)}
                        </span>
                      </div>

                      <div>
                        <span className="text-[10px] text-slate-500 block uppercase font-bold">
                          Potongan Fee ({currentOptionCosts.taxRate}%)
                        </span>
                        <span className="font-mono font-bold text-slate-400 text-sm">
                          {formatIDR(currentOptionCosts.taxAmount)}
                        </span>
                      </div>

                      <div>
                        <span className="text-[10px] text-slate-500 block uppercase font-bold">
                          Modal Produksi Farm (HPP Riil)
                        </span>
                        <span className="font-mono font-bold text-slate-300 text-sm">
                          {formatIDR(currentOptionCosts.realProductionCost)}
                        </span>
                      </div>

                      <div>
                        <span className="text-[10px] text-slate-500 block uppercase font-bold">
                          Estimasi Laba Bersih
                        </span>
                        <span className="font-mono font-black text-emerald-400 text-base">
                          {formatIDR(currentOptionCosts.profit)}
                        </span>
                      </div>

                      <div className="bg-slate-950 px-3 py-1.5 rounded-xl border border-slate-800 text-right">
                        <span className="text-[9px] text-slate-400 block uppercase font-bold">
                          Margin Bersih Riil
                        </span>
                        <span className="font-mono font-black text-emerald-400 text-base">
                          {currentOptionCosts.realMargin.toFixed(1)}%
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Optional Farm Base Parameters (Collapsible) */}
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => setShowAdvancedParams(!showAdvancedParams)}
                      className="text-[10px] font-bold text-slate-500 hover:text-slate-300 flex items-center gap-1 transition-colors"
                    >
                      <Zap className="w-3 h-3 text-amber-500/70" />
                      <span>{showAdvancedParams ? "Sembunyikan Parameter Farm Riil ▲" : "Lihat Parameter Farm Riil (Listrik & Aus) ▼"}</span>
                    </button>

                    {showAdvancedParams && (
                      <div className="mt-2 p-3 rounded-2xl bg-slate-950/80 border border-slate-800/80 grid grid-cols-3 gap-3 text-xs animate-in fade-in duration-150">
                        <div>
                          <label className="block text-[9px] font-bold text-slate-400 uppercase mb-1">
                            Tarif Listrik PLN (Rp/kWh)
                          </label>
                          <input
                            type="number"
                            placeholder={String(settings.electricityCostPerKwh ?? 1500)}
                            value={currentOption.electricityCostPerKwh ?? ""}
                            onChange={(e) =>
                              handleOptionParamChange("electricityCostPerKwh", parseNumInput(e.target.value))
                            }
                            className="w-full px-2.5 py-1 text-xs font-mono rounded-lg bg-slate-900 border border-slate-800 text-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[9px] font-bold text-slate-400 uppercase mb-1">
                            Daya Printer (Watt)
                          </label>
                          <input
                            type="number"
                            placeholder={String(settings.printerPowerWatt ?? 150)}
                            value={currentOption.printerPowerWatt ?? ""}
                            onChange={(e) =>
                              handleOptionParamChange("printerPowerWatt", parseNumInput(e.target.value))
                            }
                            className="w-full px-2.5 py-1 text-xs font-mono rounded-lg bg-slate-900 border border-slate-800 text-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[9px] font-bold text-slate-400 uppercase mb-1">
                            Biaya Aus Mesin (Rp/jam)
                          </label>
                          <input
                            type="number"
                            placeholder={String(settings.wearCostPerHour ?? 500)}
                            value={currentOption.wearCostPerHour ?? ""}
                            onChange={(e) =>
                              handleOptionParamChange("wearCostPerHour", parseNumInput(e.target.value))
                            }
                            className="w-full px-2.5 py-1 text-xs font-mono rounded-lg bg-slate-900 border border-slate-800 text-white"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              </div>

              {/* Fixed Footer at Bottom of Modal */}
              <div className="flex items-center justify-between gap-3 px-6 py-3.5 border-t border-slate-800 bg-slate-950/90 backdrop-blur-md shrink-0 z-10 shadow-lg">
                <div className="text-xs text-slate-400 truncate max-w-[200px] sm:max-w-xs font-medium">
                  {formData.name.trim() ? (
                    <span className="text-slate-200 font-bold truncate block">
                      {formData.name}
                    </span>
                  ) : (
                    <span className="text-slate-500 italic">Produk baru belum dinamai</span>
                  )}
                </div>

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="px-4 py-2.5 rounded-xl border border-slate-800 hover:border-slate-700 bg-slate-900 text-slate-300 hover:text-white text-xs font-bold transition-colors"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="px-6 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white text-xs font-bold shadow-lg shadow-rose-600/30 active:scale-95 transition-all flex items-center gap-2 cursor-pointer"
                  >
                    {isSubmitting ? (
                      <span>Menyimpan...</span>
                    ) : (
                      <>
                        <Check className="w-4 h-4 stroke-[3]" />
                        <span>{editingProduct ? "Simpan Perubahan" : "Simpan Produk"}</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* IMAGE ZOOM MODAL                                                     */}
      {/* ==================================================================== */}
      {viewingImage && (
        <div
          onClick={() => setViewingImage(null)}
          className="fixed inset-0 z-[500] bg-black/90 backdrop-blur-md flex items-center justify-center p-4 cursor-pointer animate-in fade-in"
        >
          <div className="relative max-w-4xl max-h-[90vh]">
            <img
              src={viewingImage}
              alt="Zoomed"
              className="max-w-full max-h-[85vh] rounded-2xl object-contain shadow-2xl"
            />
            <button
              onClick={() => setViewingImage(null)}
              className="absolute top-4 right-4 w-10 h-10 rounded-full bg-slate-900/80 text-white flex items-center justify-center hover:bg-slate-800 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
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
