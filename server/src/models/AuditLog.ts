import { Schema, model } from "mongoose";

// one line for every important thing that happens. It is only ever added to:
// there is no route that changes or deletes an entry.
const auditSchema = new Schema(
  {
    // who did it. null means the system itself, for example the scheduler
    actor: { type: Schema.Types.ObjectId, ref: "User", default: null },
    // what happened, for example "review.created"
    action: { type: String, required: true },
    // what it happened to
    targetType: { type: String, default: "" },
    targetId: { type: String, default: "" },
    // a few safe facts, never passwords or tokens
    details: { type: Schema.Types.Mixed, default: {} },
    ip: { type: String, default: "" },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

auditSchema.index({ createdAt: -1 });
auditSchema.index({ action: 1, createdAt: -1 });
auditSchema.index({ actor: 1, createdAt: -1 });

export const AuditLog = model("AuditLog", auditSchema);
