// Runs the scheduler steps once, right now, and prints what they did.
//
//   npm run jobs:run
import path from "path";
import dotenv from "dotenv";
import mongoose from "mongoose";
import { runScheduledJobs } from "../services/scheduler";

// the same .env as the server, it is in the repo root
dotenv.config({ path: path.resolve(__dirname, "../../../.env") });

async function main() {
  if (!process.env.MONGO_URI) {
    console.log("missing MONGO_URI in .env");
    process.exit(1);
  }
  await mongoose.connect(process.env.MONGO_URI);
  console.log(await runScheduledJobs());
  await mongoose.disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
