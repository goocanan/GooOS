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
    components: [{ id: "c1", name: "ESP32", unit: "pcs", manualStockQty: 10, estimatedPrice: 10000 }],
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
    components: [{ id: "c1", name: "ESP32", unit: "pcs", manualStockQty: 1, estimatedPrice: 10000 }],
  });
  assert.equal(result.items.length, 1);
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
    components: [{ id: "c1", name: "ESP32", unit: "pcs", manualStockQty: 0, estimatedPrice: 10000 }],
  });
  assert.equal(result.items.length, 1);
  assert.equal(result.items[0]!.isUnknownStock, false);
  assert.equal(result.items[0]!.stockQty, 0);
  assert.equal(result.items[0]!.shortage, 4);
  assert.equal(result.items[0]!.estimatedCost, 40000);
  assert.equal(result.shortageTotalCost, 40000);
  assert.equal(result.unknownTotalCost, 0);
});

test("need 4 / stock unknown -> cek stok (separate total)", () => {
  const result = calculateHarusDibeli({
    projects,
    bomItems: [
      { id: "b1", projectId: "p1", componentId: "c1", itemType: "component", unit: "pcs", requiredQty: 4, estimatedUnitPrice: 10000 },
    ],
    components: [{ id: "c1", name: "ESP32", unit: "pcs", manualStockQty: null, estimatedPrice: 10000 }],
  });
  assert.equal(result.items.length, 1);
  assert.equal(result.items[0]!.isUnknownStock, true);
  assert.equal(result.items[0]!.stockQty, null);
  assert.equal(result.items[0]!.shortage, null);
  assert.equal(result.items[0]!.estimatedCost, 40000);
  assert.equal(result.shortageTotalCost, 0);
  assert.equal(result.unknownTotalCost, 40000);
});
