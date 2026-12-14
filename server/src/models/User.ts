import { Schema, model } from "mongoose";

export const ROLES = ["admin", "reviewer", "intern"] as const;
export type Role = (typeof ROLES)[number];
const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: ROLES, default: "intern" },
    domain: { type: String, trim: true },
    // when the scheduler last reminded this reviewer
    lastReminderAt: { type: Date, default: null },
  },
  { timestamps: true },
);

export const User = model("User", userSchema);
