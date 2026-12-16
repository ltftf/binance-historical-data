import { join } from "path";
import { rmSync, mkdirSync, readdirSync, readFileSync } from "fs";
import { Tests } from "./tests-list.js";
import { suite, test } from "node:test";
import assert from "node:assert";
import { fetch } from "../_fetch.js";

const TEST_NO_HEADER = false;
const LOG_FETCH_PROCESS = true;

const resultDir = join(import.meta.dirname, "result");
const expectedDir = join(import.meta.dirname, "expected");

function cleanDir() {
  rmSync(resultDir, { force: true, recursive: true });
  mkdirSync(resultDir);
}

for (const mergeType of [
  "--merge",
  "--merge-after",
]) {
  suite(`test unzip and aggregation (${mergeType})`, () => {
    for (let i = 0; i < Tests.length; i++) {
      const t = Tests[i];
      test(`test ${i + 1}`, async () => {
        const args = [
          "binance-fetch.js",
          "-d", ...t.date.split(" "),
          "-p", t.product,
          "-t", t.dataType,
          "-s", ...t.symbols.split(" "),
          "-o", resultDir,
          mergeType,
        ];
        if (t.intervals) {
          args.push("-i");
          args.push(...t.intervals.split(" "));
        }
        if (TEST_NO_HEADER) {
          args.push("--no-header");
        }
        cleanDir();
        await fetch(args, LOG_FETCH_PROCESS);
        const fetchedFiles = readdirSync(resultDir).filter(file => file.endsWith(".csv"));
        assert.strictEqual(fetchedFiles.length, t.expectedFiles);
        for (const file of fetchedFiles) {
          const fetchedFile = readFileSync(join(resultDir, file));
          let expectedFile = readFileSync(join(expectedDir, file));
          if (TEST_NO_HEADER) {
            const i = expectedFile.findIndex(c => c === "\n".charCodeAt(0));
            expectedFile = expectedFile.subarray(i + 1);
          }
          assert(fetchedFile.equals(expectedFile));
        }
      });
    }
  });
}