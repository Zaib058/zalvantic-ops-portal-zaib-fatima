import { execSync } from "node:child_process";
import path from "node:path";

// Starts every run from the same data: an intern with 7 approved weeks and the
// 8th waiting. By default this uses the Docker containers. To use your own
// dev servers, set E2E_SEED_COMMAND, for example:
//   cd server && npm run seed:demo -- "Playwright Intern"
export default async function globalSetup() {
  const command =
    process.env.E2E_SEED_COMMAND ||
    'docker compose exec -T server node dist/scripts/seedCertificateDemo.js "Playwright Intern"';

  execSync(command, {
    cwd: path.resolve(__dirname, ".."),
    stdio: "inherit",
  });
}
