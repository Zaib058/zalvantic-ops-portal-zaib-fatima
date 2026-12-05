import { Schema, model, Types } from "mongoose";

export const RUBRIC = [
  "correctness",
  "codeQuality",
  "completeness",
  "communication",
] as const;

const scoreField = { type: Number, min: 0, max: 5, required: true };

const reviewSchema = new Schema(
  {
    // unique: one review per submission
    submission: {
      type: Schema.Types.ObjectId,
      ref: "Submission",
      required: true,
      unique: true,
    },
    reviewer: { type: Schema.Types.ObjectId, ref: "User", required: true },
    scores: {
      correctness: scoreField,
      codeQuality: scoreField,
      completeness: scoreField,
      communication: scoreField,
    },
    // week 6 will count "approved" reviews to decide on certificates
    decision: {
      type: String,
      enum: ["approved", "changes_requested"],
      required: true,
    },
    feedback: { type: String, required: true, trim: true, maxlength: 3000 },
  },
  { timestamps: true },
);

export type ReviewDoc = {
  submission: Types.ObjectId;
  reviewer: Types.ObjectId;
  scores: Record<(typeof RUBRIC)[number], number>;
  decision: "approved" | "changes_requested";
  feedback: string;
};

export default model("Review", reviewSchema);
