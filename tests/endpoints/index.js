import { spawn } from "child_process";
import { join } from "path";
import { Tests } from "./tests-list.js";
import chokidar from "chokidar";
import fs from "fs/promises";
import { datatypesWithInterval } from "../../src/lists.ts";
import test from "node:test";
import assert from "node:assert";

const resultDir = join(import.meta.dirname, "result");

await fs.rm(resultDir, { recursive: true, force: true });
await fs.mkdir(resultDir);

const watcher = chokidar.watch(resultDir, { awaitWriteFinish: false });

for (let i = 0; i < Tests.length; i++) {
  const t = Tests[i];
  const endpoint = [
    t.product,
    t.dataType,
    t.date.length === 7 ? "monthly" : "daily",
  ].join("_");
  await test(`(${i + 1}/${Tests.length}) ${endpoint}`, async () => {
    let proc;
    function run(dir, product, dataType, date, symbol, interval = "1h") {
      proc = spawn(
        "node",
        [
          "binance-fetch.js",
          "--date", date,
          "--product", product,
          "--data-type", dataType,
          "--symbols", symbol,
          "--intervals", interval,
          "--output-path", join(resultDir, dir),
        ],
        { killSignal: "SIGKILL", cwd: "bin" }
      );
    }
    const expectedFilePath = new RegExp(
      join(
        resultDir,
        endpoint,
        `${t.symbol.toUpperCase()}-${datatypesWithInterval.includes(t.dataType)
          ? t.interval
          : t.dataType
        }-${t.date}(?:_UNVERIFIED)?\\.zip`
      )
    );
    const waitForFile = new Promise((resolve) => {
      const w = watcher.on("change", async (path) => {
        if (expectedFilePath.test(path)) {
          try {
            const file = await fs.readFile(path);
            if (file.length >= 4) {
              proc.kill();
              w.removeAllListeners();
              if (
                // verify ZIP signature
                Buffer.from([0x50, 0x4b, 0x03, 0x04]).equals(file.subarray(0, 4))
              ) {
                resolve(true);
              } else {
                resolve(false);
              }
            }
          } catch { }
        }
      });
    });
    run(endpoint, ...Object.values(t));
    assert(await waitForFile);
  });
}

watcher.close();

