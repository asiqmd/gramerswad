import { db, type Tx } from "./db";

export async function audit(
  entry: { staffId?: number | null; action: string; entity: string; entityId?: string | number | null; data?: unknown; ip?: string | null },
  tx?: Tx,
) {
  const client = tx ?? db;
  await client.auditLog.create({
    data: {
      staffId: entry.staffId ?? null,
      action: entry.action,
      entity: entry.entity,
      entityId: entry.entityId == null ? null : String(entry.entityId),
      data: entry.data === undefined ? undefined : (JSON.parse(JSON.stringify(entry.data)) as object),
      ip: entry.ip ?? null,
    },
  });
}
