import { defineConfig } from "vitest/config";
export default defineConfig({ test: { environment: "jsdom", poolOptions: { forks: { execArgv: ["--no-experimental-webstorage"] } }, include: ["tests/unit/**/*.test.js", "proxy/**/*.test.js"] } });
