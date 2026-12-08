import { defineConfig, devices } from "@playwright/test";
const baseURL = process.env.ODEM_E2E_BASE_URL ?? "http://localhost:3000";
export default defineConfig({ testDir: "./tests/e2e", use: { baseURL, ...devices["Desktop Chrome"] }, webServer: process.env.ODEM_E2E_BASE_URL ? undefined : { command: "npm run dev", url: "http://localhost:3000/en", reuseExistingServer: !process.env.CI, timeout: 120_000 } });
