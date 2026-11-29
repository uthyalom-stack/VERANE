const REQUIRED_ADDITIVE_COLUMNS = Object.freeze({
  Product: [
    { name: "sizeGuideImage", definition: '"sizeGuideImage" TEXT' },
    { name: "weight", definition: '"weight" REAL' },
    { name: "packageLength", definition: '"packageLength" REAL DEFAULT 15' },
    { name: "packageWidth", definition: '"packageWidth" REAL DEFAULT 15' },
    { name: "packageHeight", definition: '"packageHeight" REAL DEFAULT 15' },
  ],
  Category: [
    { name: "sizeType", definition: '"sizeType" TEXT NOT NULL DEFAULT \'none\'' },
    { name: "shippingWeight", definition: '"shippingWeight" REAL' },
  ],
});

/**
 * Adds known additive columns missing from legacy SQLite/libSQL tables.
 * Existing data is preserved; each column is checked before ALTER TABLE and
 * concurrent duplicate-column races are verified before being ignored.
 *
 * @param {import("@libsql/client").Client} client - A request-scoped libSQL client.
 * @param {Pick<Console, "log" | "warn">} logger - Optional logger.
 * @returns {Promise<string[]>} Names of columns added by this invocation.
 */
export async function ensureLegacyTursoColumns(client, logger = console) {
  const repaired = [];

  for (const [table, columns] of Object.entries(REQUIRED_ADDITIVE_COLUMNS)) {
    const readColumns = async () => {
      const result = await client.execute(`PRAGMA table_info("${table}");`);
      return new Set(result.rows.map((row) => String(row.name)));
    };

    const existing = await readColumns();

    // The initial migration creates tables. This compatibility helper only
    // repairs existing tables and never attempts to create a missing table.
    if (existing.size === 0) continue;

    for (const column of columns) {
      if (existing.has(column.name)) continue;

      try {
        await client.execute(
          `ALTER TABLE "${table}" ADD COLUMN ${column.definition};`
        );
        existing.add(column.name);
        repaired.push(`${table}.${column.name}`);
        logger.log?.(`[TURSO SCHEMA] Added missing ${table} column: ${column.name}`);
      } catch (error) {
        // Another Worker isolate may have added the same column after PRAGMA.
        const refreshed = await readColumns();
        if (!refreshed.has(column.name)) {
          throw error;
        }
        existing.add(column.name);
        logger.warn?.(`[TURSO SCHEMA] Column already repaired concurrently: ${table}.${column.name}`);
      }
    }
  }

  return repaired;
}
