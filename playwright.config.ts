import { defineConfig, devices } from "@playwright/test";

// The browser smoke tier. It serves the built dist/ (run `mise run test:e2e`, which builds first),
// so it tests the artifact that ships. 4180 avoids pitchfork's 5199 and `mise run demo`'s 4173.
const PORT = 4180;

const DRAWN_AS_SHIPPED = /(boot|tour)\.spec\.ts$/;

// Software WebGL (SwiftShader), so the probe in src/app/boot.ts succeeds on a machine with no GPU.
// On a Mac the headless shell already does this; the flags pin it down for CI. Checked: with WebGL
// disabled the title never appears and e2e/boot.spec.ts fails.
const SOFTWARE_WEBGL = [
  "--use-angle=swiftshader",
  "--enable-unsafe-swiftshader",
];

export default defineConfig({
  testDir: "e2e",
  retries: 0,
  // A cold runner with software WebGL is slower than a Mac; the battle screen took 6-7s here,
  // and the skin screen has taken 60s there.
  timeout: process.env.CI ? 120_000 : 30_000,
  // Every test loads its own page, so they run side by side: about 2 minutes on an M3.
  fullyParallel: true,
  // Two on a deploy runner slow each other down: twice the test-seconds, and no sooner done (#123).
  workers: process.env.CI ? 1 : 4,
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
  // Without a GPU, drawing the board is most of a fight's cost (#123). The tour checks that the board
  // is painted and the boot test that the shipped start works, so they draw it as shipped. The rest
  // draw a quarter of the pixels, without antialiasing. Their few picture checks (navigation's
  // backdrop, the coach's and the Key's pictures) compare shares of pixels or whole images, which
  // hold at that size. A test of how sharp or smooth the board looks belongs in the first project.
  projects: [
    {
      name: "as-shipped",
      testMatch: DRAWN_AS_SHIPPED,
      use: {
        ...devices["Desktop Chrome"],
        launchOptions: {
          // Without this the page itself is also put together on the software GPU, and the tour
          // took twice as long on the deploy runner. Not for the other project: it slows fights.
          args: [...SOFTWARE_WEBGL, "--disable-gpu-compositing"],
        },
      },
    },
    {
      name: "cheap-drawing",
      testIgnore: DRAWN_AS_SHIPPED,
      use: {
        ...devices["Desktop Chrome"],
        deviceScaleFactor: 0.5,
        launchOptions: {
          args: [...SOFTWARE_WEBGL, "--webgl-antialiasing-mode=none"],
        },
      },
    },
  ],
});
