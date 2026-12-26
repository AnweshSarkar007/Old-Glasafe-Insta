const test = require("node:test");
const assert = require("node:assert/strict");
const creator = require("../services/influencerCore");

const workId = "10000000-0000-4000-8000-000000000001";
const actorId = "10000000-0000-4000-8000-000000000002";

function harness({ execution, catalog = [] }) {
  const calls = [];
  const db = {
    from(table) {
      calls.push({ kind: "from", table });
      const query = {
        select() { return this; },
        eq() { return this; },
        maybeSingle: async () => ({ data: execution || null, error: null }),
        then(resolve, reject) {
          const data = table === "product_map_items" ? catalog : [];
          return Promise.resolve({ data, error: null }).then(resolve, reject);
        }
      };
      return query;
    },
    async rpc(name, params) {
      calls.push({ kind: "rpc", name, params });
      return { data: { creator_work_id: workId, state: "confirmed", revision: 2 }, error: null };
    }
  };
  return { db, calls };
}

test("Execution draft preserves explicit catalog and custom product provenance", async () => {
  const { db, calls } = harness({});
  await creator.saveCreatorWorkExecutionDraft(db, workId, {
    expected_revision: 0,
    products: [
      { name: "Catalog Serum", quantity: 2, unit_price: "10", source: "catalog" },
      { name: "Catalog Serum", quantity: 1, unit_price: "7.25", source: "custom" }
    ],
    dispatch_address: "Test Address", dispatch_date: "2026-12-18"
  }, actorId);
  const rpc = calls.find(call => call.kind === "rpc");
  assert.equal(rpc.name, "save_creator_work_execution_draft");
  assert.deepEqual(rpc.params.p_products.map(({ name, unit_price, source }) => ({ name, unit_price, source })), [
    { name: "Catalog Serum", unit_price: "10", source: "catalog" },
    { name: "Catalog Serum", unit_price: "7.25", source: "custom" }
  ]);
});

test("legacy Execution products without provenance cannot be confirmed", async () => {
  const { db, calls } = harness({ execution: { state: "draft", revision: 4, no_product: false, products: [{ name: "Old product", quantity: 1, unit_price: "9.00" }] } });
  await assert.rejects(
    creator.confirmCreatorWorkExecution(db, workId, { expected_revision: 4 }, actorId),
    error => error instanceof creator.CreatorError && error.status === 409 && error.code === "EXECUTION_PRODUCT_SOURCE_REQUIRED"
  );
  assert.equal(calls.some(call => call.kind === "rpc"), false);
});

test("catalog price change blocks confirmation with a coded conflict", async () => {
  const { db, calls } = harness({ execution: {
    state: "draft", revision: 5, no_product: false,
    products: [{ name: "Catalog Serum", quantity: 2, unit_price: "10.00", source: "catalog" }]
  }, catalog: [{ component_name: "Catalog Serum", db_price: "11.00" }] });
  await assert.rejects(
    creator.confirmCreatorWorkExecution(db, workId, { expected_revision: 5 }, actorId),
    error => error instanceof creator.CreatorError && error.status === 409 && error.code === "EXECUTION_CATALOG_PRICE_CHANGED"
  );
  assert.equal(calls.some(call => call.kind === "rpc"), false);
});

test("fresh catalog product confirms while a same-name custom product keeps its entered price", async () => {
  const { db, calls } = harness({ execution: {
    state: "draft", revision: 6, no_product: false,
    products: [
      { name: "Catalog Serum", quantity: 1, unit_price: "10.00", source: "catalog" },
      { name: "Catalog Serum", quantity: 1, unit_price: "7.25", source: "custom" }
    ]
  }, catalog: [{ component_name: "Catalog Serum", db_price: "10.00" }] });
  await creator.confirmCreatorWorkExecution(db, workId, { expected_revision: 6 }, actorId);
  const rpc = calls.find(call => call.kind === "rpc");
  assert.equal(rpc.name, "confirm_creator_work_execution");
});
