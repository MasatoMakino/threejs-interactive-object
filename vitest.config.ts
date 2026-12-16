import { webdriverio } from "@vitest/browser-webdriverio";
import { defineConfig } from "vitest/config";

// The DevContainer sets both to the Debian packages. CI leaves them unset and
// uses the runner's Chrome with a driver that WebdriverIO downloads.
const chromeBinary = process.env.CHROME_BIN;
const chromedriverBinary = process.env.CHROMEDRIVER_BIN;

export default defineConfig({
  test: {
    browser: {
      enabled: true,
      // Vitest passes the capabilities of the provider to WebdriverIO, and ignores those of an instance.
      provider: webdriverio({
        capabilities: {
          "goog:chromeOptions": {
            args: [
              // The DevContainer keeps the default seccomp profile, which blocks
              // the user namespaces that the Chromium sandbox needs.
              ...(chromeBinary ? ["--no-sandbox"] : []),
              "--use-gl=angle",
              "--use-angle=swiftshader",
            ],
            ...(chromeBinary && { binary: chromeBinary }),
          },
          ...(chromedriverBinary && {
            "wdio:chromedriverOptions": { binary: chromedriverBinary },
          }),
          // The provider switches to the test iframe with `switchFrame`, which WebdriverIO 10
          // removed for BiDi sessions. Remove this when the provider switches frames in BiDi.
          "wdio:enforceWebDriverClassic": true,
        },
      }),
      headless: true,
      instances: [{ browser: "chrome" }],
    },
    isolate: false,
    coverage: {
      provider: "istanbul",
      reporter: ["text", "lcov", "json-summary", "json"],
      include: ["src/**/*.ts"],
      reportOnFailure: true,
    },
  },
});
