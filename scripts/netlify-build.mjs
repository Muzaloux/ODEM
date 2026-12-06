import { spawnSync } from "node:child_process";
import { config } from "dotenv";

// Local Netlify deploys can expose masked remote secrets to the build command.
// Use this workspace's ignored .env file for local builds; Netlify's remote
// build environment remains unchanged because it has no checked-in .env file.
config({ override: true });

const origin = [process.env.DEPLOY_PRIME_URL, process.env.URL]
  .filter((value) => typeof value === "string" && value.length > 0)
  .map((value) => {
    try {
      return new URL(value);
    } catch {
      return null;
    }
  })
  .find((url) => url?.protocol === "https:")?.origin ?? "https://odem-business-suite.netlify.app";
process.env.APP_URL = origin;
process.env.AUTH_URL = origin;

const result = spawnSync("npm", ["run", "build"], { stdio: "inherit", env: process.env });
process.exit(result.status ?? 1);
