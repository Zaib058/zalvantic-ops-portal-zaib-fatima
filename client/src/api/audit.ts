import { request } from "./request";

export type AuditEntry = {
  id: string;
  action: string;
  // null means the system itself, for example the scheduler
  actor: { id: string; name: string; email: string; role: string } | null;
  targetType: string;
  targetId: string;
  details: Record<string, unknown>;
  ip: string;
  createdAt: string;
};

export type AuditList = {
  items: AuditEntry[];
  total: number;
  page: number;
  pages: number;
};

export function getAudit(params: { page: number; action: string }) {
  const query = new URLSearchParams({ page: String(params.page), limit: "25" });
  if (params.action) query.set("action", params.action);
  return request<AuditList>("/api/audit?" + query.toString());
}

export function getAuditActions() {
  return request<{ actions: string[] }>("/api/audit/actions");
}
