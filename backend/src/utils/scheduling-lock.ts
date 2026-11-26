import type { EntityManager } from "typeorm";

const SCHEDULING_LOCK_NAMESPACE = 7307;
const SCHEDULING_LOCK_KEY = 2;

export async function acquireSchedulingLock(
  manager: EntityManager,
): Promise<void> {
  await manager.query(
    "SELECT pg_advisory_xact_lock($1, $2)",
    [
      SCHEDULING_LOCK_NAMESPACE,
      SCHEDULING_LOCK_KEY,
    ],
  );
}