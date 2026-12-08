"use client";

import { useMemo, useState } from "react";
import { Sparkles, Tag, Store, ChevronDown, ChevronUp, Truck, Filter } from "lucide-react";
import { getMarketplaceSourceLabel } from "@/lib/flow/invoice-transactions";

export interface SavingsTransactionLike {
  id: string;
  type: string;
  amount: number;
  category?: string;
  marketplaceSource?: string | null;
  storeName?: string | null;
  originalAmount?: number | null;
  shippingCost?: number | null;
  otherFee?: number | null;
  subtotalAfterShipping?: number | null;
  discountAmount?: number | null;
  invoiceItems?: any[] | null;
}

interface MarketplaceSavingsCardProps {
  transactions: SavingsTransactionLike[];
  filteredTransactions: SavingsTransactionLike[];
  timeRange: string;
  showDiscountedOnly: boolean;
  onToggleDiscountedOnly: () => void;
}

export function MarketplaceSavingsCard({
  transactions,
  filteredTransactions,
  timeRange,
  showDiscountedOnly,
  onToggleDiscountedOnly,
}: MarketplaceSavingsCardProps) {
  const [expanded, setExpanded] = useState(true);

  const stats = useMemo(() => {
    const computeAgg = (list: SavingsTransactionLike[]) => {
      let totalSavings = 0;
      let totalOriginal = 0;
      let totalAfterShipping = 0;
      let totalShipping = 0;
      let totalOtherFee = 0;
      let discountedInvoiceCount = 0;
      let invoiceCount = 0;

      const byPlatform = new Map<
        string,
        {
          platform: string;
          label: string;
          invoiceCount: number;
          discountedCount: number;
          originalTotal: number;
          shippingTotal: number;
          afterShippingTotal: number;
          savingsTotal: number;
        }
      >();

      for (const tx of list) {
        if (tx.type !== "expense") continue;
        const discount = Math.max(0, Number(tx.discountAmount || 0));
        const hasInvoiceMeta =
          Boolean(tx.marketplaceSource) ||
          (Array.isArray(tx.invoiceItems) && tx.invoiceItems.length > 0) ||
          Number(tx.originalAmount || 0) > 0 ||
          discount > 0;

        if (!hasInvoiceMeta) continue;

        const orig = Number(tx.originalAmount ?? tx.amount ?? 0);
        const ship = Math.max(0, Number(tx.shippingCost || 0));
        const other = Math.max(0, Number(tx.otherFee || 0));
        const afterShip = Number(
          tx.subtotalAfterShipping ?? Math.max(0, Number(tx.amount || 0) - ship - other)
        );

        invoiceCount += 1;
        totalOriginal += orig;
        totalShipping += ship;
        totalOtherFee += other;
        totalAfterShipping += afterShip;
        totalSavings += discount;
        if (discount > 0) discountedInvoiceCount += 1;

        const platformKey = (tx.marketplaceSource || "other").toLowerCase();
        if (!byPlatform.has(platformKey)) {
          byPlatform.set(platformKey, {
            platform: platformKey,
            label: getMarketplaceSourceLabel(platformKey),
            invoiceCount: 0,
            discountedCount: 0,
            originalTotal: 0,
            shippingTotal: 0,
            afterShippingTotal: 0,
            savingsTotal: 0,
          });
        }
        const entry = byPlatform.get(platformKey)!;
        entry.invoiceCount += 1;
        if (discount > 0) entry.discountedCount += 1;
        entry.originalTotal += orig;
        entry.shippingTotal += ship;
        entry.afterShippingTotal += afterShip;
        entry.savingsTotal += discount;
      }

      const avgPercent =
        totalOriginal > 0 && totalSavings > 0
          ? Number(((totalSavings / totalOriginal) * 100).toFixed(1))
          : 0;

      const platforms = Array.from(byPlatform.values()).sort(
        (a, b) => b.savingsTotal - a.savingsTotal || b.invoiceCount - a.invoiceCount
      );

      return {
        totalSavings,
        totalOriginal,
        totalAfterShipping,
        totalShipping,
        totalOtherFee,
        discountedInvoiceCount,
        invoiceCount,
        avgPercent,
        platforms,
      };
    };

    return {
      allTime: computeAgg(transactions),
      period: computeAgg(filteredTransactions),
    };
  }, [transactions, filteredTransactions]);

  const activeAgg = timeRange === "all" ? stats.allTime : stats.period;
  const maxPlatformSavings = Math.max(
    1,
    ...activeAgg.platforms.map((p) => p.savingsTotal)
  );

  return (
    <div className="bg-gradient-to-br from-emerald-950/40 via-slate-900/80 to-teal-950/30 rounded-3xl border border-emerald-500/30 shadow-xl overflow-hidden">
      <div className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-400 flex items-center justify-center shrink-0 shadow-lg shadow-emerald-500/10">
            <Tag className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm sm:text-base font-black text-white">
                Penghematan Belanja Marketplace
              </h2>
              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 inline-flex items-center gap-1">
                <Sparkles className="w-3 h-3" />
                {activeAgg.discountedInvoiceCount} Invoice Berdiskon
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Selisih antara total harga asli barang dengan harga setelah dikurangi ongkir (diskon/voucher marketplace).
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
          <div className="px-3.5 py-2 rounded-2xl bg-slate-950/80 border border-emerald-500/30 text-right">
            <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-400">
              {timeRange === "all" ? "Total Penghematan" : "Hemat Periode Ini"}
            </div>
            <div className="text-lg sm:text-xl font-black font-mono text-emerald-300">
              Rp {Math.round(activeAgg.totalSavings).toLocaleString()}
              {activeAgg.avgPercent > 0 && (
                <span className="text-xs font-bold text-emerald-400/80 ml-1.5">
                  ({activeAgg.avgPercent}%)
                </span>
              )}
            </div>
          </div>

          {timeRange !== "all" && stats.allTime.totalSavings > 0 && (
            <div className="px-3.5 py-2 rounded-2xl bg-slate-950/60 border border-slate-800 text-right">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                All-Time Hemat
              </div>
              <div className="text-sm font-black font-mono text-white">
                Rp {Math.round(stats.allTime.totalSavings).toLocaleString()}
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={onToggleDiscountedOnly}
            className={`px-3 py-2 rounded-xl text-xs font-bold border transition-all inline-flex items-center gap-1.5 cursor-pointer ${
              showDiscountedOnly
                ? "bg-emerald-600 text-white border-emerald-400 shadow-lg shadow-emerald-600/20"
                : "bg-slate-950/80 text-slate-300 border-slate-800 hover:border-emerald-500/40 hover:text-white"
            }`}
          >
            <Filter className="w-3.5 h-3.5" />
            <span>{showDiscountedOnly ? "Filter Diskon Aktif" : "Filter Hemat"}</span>
          </button>

          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="p-2 rounded-xl bg-slate-950/80 border border-slate-800 text-slate-300 hover:text-white cursor-pointer"
            title={expanded ? "Sembunyikan Rincian Platform" : "Tampilkan Rincian Platform"}
          >
            {expanded ? (
              <ChevronUp className="w-4 h-4" />
            ) : (
              <ChevronDown className="w-4 h-4" />
            )}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="px-4 sm:px-5 pb-4 sm:pb-5 pt-2 border-t border-emerald-500/20 space-y-3">
          {activeAgg.invoiceCount === 0 ? (
            <div className="p-4 rounded-2xl bg-slate-950/60 border border-dashed border-slate-800 text-xs text-slate-400 text-center">
              Belum ada invoice belanja marketplace yang tercatat pada periode ini. Gunakan tombol{" "}
              <strong className="text-emerald-300">Tambah Transaksi Baru</strong> untuk mencatat 1 invoice multi-item sekaligus beserta ongkir &amp; total pembayaran.
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                <div className="p-3 rounded-2xl bg-slate-950/70 border border-slate-800">
                  <div className="text-[10px] text-slate-400 font-semibold">
                    Total Harga Asli Barang
                  </div>
                  <div className="font-mono font-black text-white text-sm mt-0.5">
                    Rp {Math.round(activeAgg.totalOriginal).toLocaleString()}
                  </div>
                </div>
                <div className="p-3 rounded-2xl bg-slate-950/70 border border-slate-800">
                  <div className="text-[10px] text-slate-400 font-semibold">
                    Harga Barang Setelah Ongkir
                  </div>
                  <div className="font-mono font-black text-sky-300 text-sm mt-0.5">
                    Rp {Math.round(activeAgg.totalAfterShipping).toLocaleString()}
                  </div>
                </div>
                <div className="p-3 rounded-2xl bg-slate-950/70 border border-slate-800">
                  <div className="text-[10px] text-slate-400 font-semibold flex items-center gap-1">
                    <Truck className="w-3 h-3 text-slate-400" />
                    Ongkir &amp; Proteksi/Lainnya
                  </div>
                  <div className="font-mono font-black text-amber-300 text-sm mt-0.5">
                    Rp {Math.round(activeAgg.totalShipping + activeAgg.totalOtherFee).toLocaleString()}
                  </div>
                  {activeAgg.totalOtherFee > 0 && (
                    <div className="text-[9px] font-mono text-slate-400 mt-0.5">
                      Ongkir {Math.round(activeAgg.totalShipping).toLocaleString()} • Asuransi{" "}
                      {Math.round(activeAgg.totalOtherFee).toLocaleString()}
                    </div>
                  )}
                </div>
                <div className="p-3 rounded-2xl bg-emerald-950/50 border border-emerald-500/30">
                  <div className="text-[10px] text-emerald-300 font-semibold">
                    Total Diskon / Hemat
                  </div>
                  <div className="font-mono font-black text-emerald-300 text-sm mt-0.5">
                    +Rp {Math.round(activeAgg.totalSavings).toLocaleString()}
                  </div>
                </div>
              </div>

              {activeAgg.platforms.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {activeAgg.platforms.map((plat) => {
                    const pct =
                      plat.originalTotal > 0 && plat.savingsTotal > 0
                        ? ((plat.savingsTotal / plat.originalTotal) * 100).toFixed(1)
                        : "0.0";
                    const barPct = Math.min(
                      100,
                      Math.round((plat.savingsTotal / maxPlatformSavings) * 100)
                    );

                    return (
                      <div
                        key={plat.platform}
                        className="p-3 rounded-2xl bg-slate-950/80 border border-slate-800 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <Store className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                            <span className="text-xs font-bold text-white truncate">
                              {plat.label}
                            </span>
                            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-900 text-slate-400 border border-slate-800">
                              {plat.invoiceCount} inv
                            </span>
                          </div>
                          <span className="text-xs font-mono font-black text-emerald-400 shrink-0">
                            Hemat Rp {Math.round(plat.savingsTotal).toLocaleString()}
                          </span>
                        </div>

                        <div className="w-full h-1.5 rounded-full bg-slate-900 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-400 transition-all"
                            style={{ width: `${plat.savingsTotal > 0 ? Math.max(6, barPct) : 0}%` }}
                          />
                        </div>

                        <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
                          <span>
                            Asli: Rp {Math.round(plat.originalTotal).toLocaleString()}
                          </span>
                          <span className="text-emerald-300/90">
                            {plat.discountedCount}/{plat.invoiceCount} diskon ({pct}%)
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
