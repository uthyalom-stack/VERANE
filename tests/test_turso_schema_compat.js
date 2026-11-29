import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createClient } from "@libsql/client";
import { ensureLegacyTursoColumns } from "../lib/turso-schema-compat.js";

const dbPath = path.join(process.cwd(), "prisma/legacy_schema_compat_test.db");
if (fs.existsSync(dbPath)) fs.unlinkSync(dbPath);

const client = createClient({ url: "file:" + dbPath });
const quietLogger = { log() {}, warn() {} };

async function run() {
  try {
    await client.execute('CREATE TABLE "Product" ("id" TEXT PRIMARY KEY, "name" TEXT NOT NULL);');
    await client.execute('CREATE TABLE "Category" ("id" TEXT PRIMARY KEY, "name" TEXT NOT NULL);');
    await client.execute({ sql: 'INSERT INTO "Product" ("id", "name") VALUES (?, ?);', args: ["p1", "Legacy product"] });
    await client.execute({ sql: 'INSERT INTO "Category" ("id", "name") VALUES (?, ?);', args: ["c1", "Legacy category"] });

    const repaired = await ensureLegacyTursoColumns(client, quietLogger);
    assert.deepEqual(repaired.sort(), [
      "Category.shippingWeight",
      "Category.sizeType",
      "Product.packageHeight",
      "Product.packageLength",
      "Product.packageWidth",
      "Product.sizeGuideImage",
      "Product.weight",
    ].sort());

    const product = await client.execute({ sql: 'SELECT * FROM "Product" WHERE "id" = ?;', args: ["p1"] });
    assert.equal(product.rows[0].name, "Legacy product");
    assert.equal(product.rows[0].sizeGuideImage, null);
    assert.equal(product.rows[0].weight, null);
    assert.equal(Number(product.rows[0].packageLength), 15);
    assert.equal(Number(product.rows[0].packageWidth), 15);
    assert.equal(Number(product.rows[0].packageHeight), 15);

    const category = await client.execute({ sql: 'SELECT * FROM "Category" WHERE "id" = ?;', args: ["c1"] });
    assert.equal(category.rows[0].name, "Legacy category");
    assert.equal(category.rows[0].sizeType, "none");
    assert.equal(category.rows[0].shippingWeight, null);

    const secondRun = await ensureLegacyTursoColumns(client, quietLogger);
    assert.deepEqual(secondRun, []);

    console.log("✓ Legacy Turso additive column repair is safe and idempotent.");
  } finally {
    await client.close();
    if (fs.existsSync(dbPath)) fs.unlinkSync(dbPath);
  }
}

run().catch((error) => {
  console.error("Legacy Turso schema compatibility test failed:", error);
  process.exit(1);
});
