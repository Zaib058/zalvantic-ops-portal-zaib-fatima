import { AuditLog } from "../models/AuditLog";

export type AuditEntry = {
  action: string;
  actor?: string | null;
  targetType?: string;
  targetId?: string;
  details?: Record<string, unknown>;
  ip?: string;
};

// a key that sounds like a secret is never written, even by mistake
const SECRET_KEY = /pass|token|secret|hash|authorization/i;

function cleanDetails(details: Record<string, unknown> = {}) {
  const clean: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(details)) {
    if (SECRET_KEY.test(key)) continue;
    clean[key] = typeof value === "string" ? value.slice(0, 200) : value;
  }
  return clean;
}

// Writing the log must never break the request that started it, so this
// never throws. If it fails, we only say so in the console.
export async function writeAudit(entry: AuditEntry): Promise<void> {
  try {
    await AuditLog.create({
      actor: entry.actor ?? null,
      action: entry.action,
      targetType: entry.targetType ?? "",
      targetId: entry.targetId ?? "",
      details: cleanDetails(entry.details),
      ip: entry.ip ?? "",
    });
  } catch (err) {
    console.error("could not write the audit log:", err);
  }
}
