// Sends one sample mail through Ethereal and prints a link to read it.
//
//   npm run mail:test
import path from "path";
import dotenv from "dotenv";
import { sendMail } from "../services/mailService";
import { taskReleasedMail } from "../services/mailTemplates";

// the same .env as the server, it is in the repo root
dotenv.config({ path: path.resolve(__dirname, "../../../.env") });

async function main() {
  await sendMail(
    taskReleasedMail({
      to: "intern@example.com",
      name: "Zaib Fatima",
      week: 7,
      title: "Automate and harden",
      dueAt: new Date(Date.now() + 6 * 24 * 60 * 60 * 1000),
    }),
  );
  process.exit(0);
}

main();
