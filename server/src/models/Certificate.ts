import { Schema, model } from "mongoose";

const certificateSchema = new Schema(
  {
    // an intern can only get one certificate
    intern: {
      type: Schema.Types.ObjectId,
      ref: "Intern",
      required: true,
      unique: true,
    },
    // a long random string, never a number that counts up
    code: { type: String, required: true, unique: true },
    issuedAt: { type: Date, default: Date.now },
  },
  { timestamps: true },
);

export const Certificate = model("Certificate", certificateSchema);
