#!/usr/bin/env node
import { createServer } from "vite";

const server = await createServer({
  configFile: false,
  server: { middlewareMode: true },
  appType: "custom",
  logLevel: "error",
});

try {
  const harness = await server.ssrLoadModule("/scripts/compare-discount-rate.ts");
  console.log(harness.runCli(process.argv.slice(2)));
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
} finally {
  await server.close();
}
