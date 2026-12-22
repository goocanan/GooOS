import test from "node:test";
import assert from "node:assert/strict";
// @ts-expect-error -- Node native TS runner requires explicit .ts extension
import { calculateHarusDibeli } from "./shortage.ts";

const projects = [{ id: "p1", code: "GF-001", name: "Active Project", status: "active" }];

test("need 4 / stock 10 -> not listed", () => {
  const result = calculateHarusDibeli({
    projects,
    bomItems: [
      { id: "b1", projectId: "p1", componentId: "c1", itemType: "component", unit: "pcs", requiredQty: 4, estimatedUnitPrice: 10000 },
    ],
    components: [
      { id: "c1", name: "ESP32", unit: "pcs", manualStockQty: 10, estimatedPrice: 10000, externalApp: "GooFlow", externalId: "gf_1" },
    ],
  });
  assert.equal(result.items.length, 0);
  assert.equal(result.shortageTotalCost, 0);
  assert.equal(result.unknownTotalCost, 0);
});

test("need 4 / stock 1 -> shortage 3", () => {
  const result = calculateHarusDibeli({
    projects,
    bomItems: [
      { id: "b1", projectId: "p1", componentId: "c1", itemType: "component", unit: "pcs", requiredQty: 4, estimatedUnitPrice: 10000 },
    ],
    components: [
      { id: "c1", name: "ESP32", unit: "pcs", manualStockQty: 1, estimatedPrice: 10000, externalApp: "GooFlow", externalId: "gf_1" },
    ],
  });
  assert.equal(result.items.length, 1);
  assert.equal(result.items[0]!.status, "kurang");
  assert.equal(result.items[0]!.isUnknownStock, false);
  assert.equal(result.items[0]!.stockQty, 1);
  assert.equal(result.items[0]!.shortage, 3);
  assert.equal(result.items[0]!.estimatedCost, 30000);
  assert.equal(result.shortageTotalCost, 30000);
  assert.equal(result.unknownTotalCost, 0);
});

test("need 4 / stock 0 -> shortage 4", () => {
  const result = calculateHarusDibeli({
    projects,
    bomItems: [
      { id: "b1", projectId: "p1", componentId: "c1", itemType: "component", unit: "pcs", requiredQty: 4, estimatedUnitPrice: 10000 },
    ],
    components: [
      { id: "c1", name: "ESP32", unit: "pcs", manualStockQty: 0, estimatedPrice: 10000, externalApp: "GooFlow", externalId: "gf_1" },
    ],
  });
  assert.equal(result.items.length, 1);
  assert.equal(result.items[0]!.status, "kurang");
  assert.equal(result.items[0]!.isUnknownStock, false);
  assert.equal(result.items[0]!.stockQty, 0);
  assert.equal(result.items[0]!.shortage, 4);
  assert.equal(result.items[0]!.estimatedCost, 40000);
  assert.equal(result.shortageTotalCost, 40000);
  assert.equal(result.unknownTotalCost, 0);
});

test("need 4 / linked GooFlow stock unknown -> cek stok (separate total)", () => {
  const result = calculateHarusDibeli({
    projects,
    bomItems: [
      { id: "b1", projectId: "p1", componentId: "c1", itemType: "component", unit: "pcs", requiredQty: 4, estimatedUnitPrice: 10000 },
    ],
    components: [
      { id: "c1", name: "ESP32", unit: "pcs", manualStockQty: null, estimatedPrice: 10000, externalApp: "GooFlow", externalId: "gf_1" },
    ],
  });
  assert.equal(result.items.length, 1);
  assert.equal(result.items[0]!.status, "cek_stok");
  assert.equal(result.items[0]!.isUnknownStock, true);
  assert.equal(result.items[0]!.stockQty, null);
  assert.equal(result.items[0]!.shortage, null);
  assert.equal(result.items[0]!.estimatedCost, 40000);
  assert.equal(result.shortageTotalCost, 0);
  assert.equal(result.unknownTotalCost, 40000);
});

test("belum punya (no componentId) -> full required qty, NOT cek stok", () => {
  const result = calculateHarusDibeli({
    projects,
    bomItems: [
      { id: "b1", projectId: "p1", componentId: null, customName: "Layar OLED baru", itemType: "component", unit: "pcs", requiredQty: 4, estimatedUnitPrice: 25000, stockStatus: "belum_punya" },
    ],
    components: [],
  });
  assert.equal(result.items.length, 1);
  assert.equal(result.items[0]!.status, "belum_punya");
  assert.equal(result.items[0]!.isBelumPunya, true);
  assert.equal(result.items[0]!.isUnknownStock, false);
  assert.equal(result.items[0]!.shortage, 4);
  assert.equal(result.items[0]!.estimatedCost, 100000);
  assert.equal(result.shortageTotalCost, 100000);
  assert.equal(result.unknownTotalCost, 0);
});

test("unlinked component with old manual stock -> belum punya and ignores manual stock", () => {
  const result = calculateHarusDibeli({
    projects,
    bomItems: [
      { id: "b1", projectId: "p1", componentId: "c_manual", itemType: "component", unit: "pcs", requiredQty: 4, estimatedUnitPrice: 15000 },
    ],
    components: [
      { id: "c_manual", name: "Old Manual Part", unit: "pcs", manualStockQty: 50, estimatedPrice: 15000, stockSource: "manual", externalApp: null, externalId: null },
    ],
  });
  assert.equal(result.items.length, 1);
  assert.equal(result.items[0]!.status, "belum_punya");
  assert.equal(result.items[0]!.isBelumPunya, true);
  assert.equal(result.items[0]!.isUnknownStock, false);
  assert.equal(result.items[0]!.stockQty, null);
  assert.equal(result.items[0]!.shortage, 4);
  assert.equal(result.items[0]!.estimatedCost, 60000);
  assert.equal(result.shortageTotalCost, 60000);
  assert.equal(result.unknownTotalCost, 0);
});
