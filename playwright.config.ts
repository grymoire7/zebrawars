import { defineConfig, devices } from "@playwright/test";

// The browser smoke tier. It serves the built dist/ (run `mise run test:e2e`, which builds first),
// so it tests the artifact that ships. 4180 avoids pitchfork's 5199 and `mise run demo`'s 4173.
const PORT = 4180;

export default defineConfig({
  testDir: "e2e",
  retries: 0,
  // A cold runner with software WebGL is slower than a Mac; the battle screen took 6-7s here,
  // and the skin screen has taken 60s there.
  timeout: process.env.CI ? 120_000 : 30_000,
  // Every test loads its own page, so they run side by side: about 18s with 4 workers, 30s with 1.
  fullyParallel: true,
  workers: process.env.CI ? 2 : 4,
  reporter: [["list"]],
  webServer: {
    command: `npm run preview -- --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}/`,
    reuseExistingServer: !process.env.CI,
  },
  use: {
    baseURL: `http://localhost:${PORT}/`,
    // Kept in test-results/, which the deploy workflow uploads when a run fails.
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        launchOptions: {
          // Software WebGL (SwiftShader), so the probe in src/app/boot.ts succeeds on a machine
          // with no GPU. On a Mac the headless shell already does this; the flags pin it down for
          // CI. Checked: with WebGL disabled the title never appears and e2e/boot.spec.ts fails.
          args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
        },
      },
    },
  ],
});
