import { boundStep } from "~/demos/temporal-2d/model";

/** One orders table, partitioned by `created_at` or sharded by `tenant_id`. */
export const PARTITIONS = [
  { name: "FEBRUARY", table: "orders_2026_02", month: 2 },
  { name: "MARCH", table: "orders_2026_03", month: 3 },
  { name: "APRIL", table: "orders_2026_04", month: 4 },
] as const;

export const SHARDS = [
  { name: "SHARD A", tenants: [1, 299] },
  { name: "SHARD B", tenants: [300, 699] },
  { name: "SHARD C", tenants: [700, 999] },
] as const;

interface Query {
  title: string;
  /** SQL for wide figures, and a shorter form for phones. */
  sql: string;
  shortSql: string;
  month?: number;
  tenant?: number;
}

const QUERIES: readonly Query[] = [
  {
    title: "March orders",
    sql: "WHERE created_at >= '2026-03-01' AND created_at < '2026-04-01'",
    shortSql: "WHERE created_at is in March",
    month: 3,
  },
  {
    title: "Orders for tenant 481",
    sql: "WHERE tenant_id = 481",
    shortSql: "WHERE tenant_id = 481",
    tenant: 481,
  },
];

export const SPLIT_LAST_STEP = QUERIES.length - 1;

export function splitSnapshot(input: number) {
  const step = boundStep(input, SPLIT_LAST_STEP);
  const query = QUERIES[step];
  return {
    step,
    query,
    /** A partition is skipped only when the query rules out its month. */
    partitions: PARTITIONS.map((partition) => ({
      ...partition,
      visited: query.month === undefined || query.month === partition.month,
    })),
    /** A shard is skipped only when the query names a tenant it does not own. */
    shards: SHARDS.map((shard) => ({
      ...shard,
      visited:
        query.tenant === undefined ||
        (query.tenant >= shard.tenants[0] && query.tenant <= shard.tenants[1]),
    })),
  };
}
