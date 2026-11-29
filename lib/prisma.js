import { PrismaClient } from "@prisma/client";
import { PrismaLibSQL } from "@prisma/adapter-libsql";
import { createClient as createLocalClient } from "@libsql/client";
import { createClient as createHttpClient } from "@libsql/client/http";

function resolveConnectionConfig() {
  const tursoUrl = process.env.TURSO_DATABASE_URL;
  const dbUrl = process.env.DATABASE_URL;
  const isProd = process.env.NODE_ENV === "production";

  let url;

  if (tursoUrl) {
    url = tursoUrl;
  } else if (isProd) {
    throw new Error(
      "Missing TURSO_DATABASE_URL environment variable in production. " +
      "Legacy PostgreSQL / Neon DATABASE_URL is not supported by libSQL."
    );
  } else if (dbUrl && (dbUrl.startsWith("file:") || dbUrl.startsWith("sqlite:"))) {
    url = dbUrl;
  } else {
    url = "file:./dev.db";
  }

  if (url.startsWith("postgres://") || url.startsWith("postgresql://")) {
    throw new Error(
      "PostgreSQL connection strings (including Neon URLs) are not supported by libSQL adapter. " +
      "Please set TURSO_DATABASE_URL to a valid libsql:// or https:// URL or local file: path."
    );
  }

  const authToken = process.env.TURSO_AUTH_TOKEN || undefined;
  return { url, authToken };
}

function createPrismaClient() {
  const { url, authToken } = resolveConnectionConfig();
  const isLocalFile = url.startsWith("file:") || url.startsWith("sqlite:");
  // Use fetch-based transport for remote Turso. The client is request-scoped below.
  const libsql = isLocalFile
    ? createLocalClient({ url, authToken })
    : createHttpClient({ url, authToken });
  const adapter = new PrismaLibSQL(libsql);
  return new PrismaClient({ adapter });
}

// OpenNext exposes the active Cloudflare context through an AsyncLocalStorage-backed
// global symbol. A Worker isolate can serve multiple requests, so a module-level
// Prisma/libSQL client must not be shared between those requests. Its queued
// promises can outlive the request that created them. A WeakMap keeps one client
// per ExecutionContext without retaining completed requests. The HTTP transport
// uses fetch and has no persistent socket requiring explicit close.
const requestPrismaClients = new WeakMap();
let fallbackPrisma = null;

function getPrismaForCurrentRequest() {
  const cloudflareContext = globalThis[Symbol.for("__cloudflare-context__")];
  const requestContext = cloudflareContext?.ctx;

  if (requestContext && (typeof requestContext === "object" || typeof requestContext === "function")) {
    let client = requestPrismaClients.get(requestContext);
    if (!client) {
      client = createPrismaClient();
      requestPrismaClients.set(requestContext, client);
    }
    return client;
  }

  // Local Node.js development, tests, and build-time evaluation may not have
  // an active OpenNext context. Preserve the normal singleton only there.
  if (!fallbackPrisma) {
    fallbackPrisma = global.prisma || createPrismaClient();
    if (process.env.NODE_ENV !== "production") {
      global.prisma = fallbackPrisma;
    }
  }
  return fallbackPrisma;
}

// Preserve existing default-import call sites while resolving a client for the
// active Worker request whenever OpenNext supplies its request context.
const prisma = new Proxy(Object.create(null), {
  get(_target, property) {
    const client = getPrismaForCurrentRequest();
    const value = Reflect.get(client, property, client);
    return typeof value === "function" ? value.bind(client) : value;
  },
});

export default prisma;
