import { Request, Response } from "express";
import { isValidObjectId } from "mongoose";
import { z } from "zod";
import { AuditLog } from "../models/AuditLog";

const querySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  // "review" finds review.created, "task" finds task.created, task.released...
  action: z.string().trim().max(60).optional(),
  actor: z
    .string()
    .refine((v) => isValidObjectId(v), "invalid id")
    .optional(),
});

// the text of a filter is data, never a pattern
const escapeRegex = (value: string) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// GET /api/audit  -> admin only, newest first
export async function listAudit(req: Request, res: Response) {
  const result = querySchema.safeParse(req.query);
  if (!result.success) {
    const errors = result.error.issues.map((i) => ({
      field: i.path.join("."),
      message: i.message,
    }));
    return res.status(400).json({ message: "validation failed", errors });
  }
  const { page, limit, action, actor } = result.data;

  const filter: Record<string, unknown> = {};
  if (action) filter.action = new RegExp("^" + escapeRegex(action));
  if (actor) filter.actor = actor;

  const [items, total] = await Promise.all([
    AuditLog.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate("actor", "name email role")
      .lean(),
    AuditLog.countDocuments(filter),
  ]);

  res.json({
    items: items.map((entry: any) => ({
      id: String(entry._id),
      action: entry.action,
      actor: entry.actor
        ? {
            id: String(entry.actor._id),
            name: entry.actor.name,
            email: entry.actor.email,
            role: entry.actor.role,
          }
        : null, // null means the system itself
      targetType: entry.targetType,
      targetId: entry.targetId,
      // mongoose does not store an empty object, so old and new entries
      // without facts have no details field at all
      details: entry.details ?? {},
      ip: entry.ip,
      createdAt: entry.createdAt,
    })),
    total,
    page,
    pages: Math.max(1, Math.ceil(total / limit)),
  });
}

// GET /api/audit/actions  -> the names that exist, for a filter list
export async function listAuditActions(req: Request, res: Response) {
  const actions = await AuditLog.distinct("action");
  res.json({ actions: actions.sort() });
}
