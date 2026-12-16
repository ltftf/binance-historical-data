import {
  products,
  spotDataTypes,
  optionsDataTypes,
  usdMDailyDataTypes,
  coinMDailyDataTypes,
  futuresMonthlyDataTypes
} from "../src/lists.ts";
import { readFileSync } from "fs";
import { join } from "path";
import { suite, test } from "node:test";
import assert from "assert";

suite("headers", () => {
  const headers = Object.keys(JSON.parse(
    readFileSync(join(import.meta.dirname, "..", "headers.json"))
  ));

  const tests = [
    [products[0], spotDataTypes],
    [products[1], [...new Set([...usdMDailyDataTypes, ...futuresMonthlyDataTypes])]],
    [products[2], [...new Set([...coinMDailyDataTypes, ...futuresMonthlyDataTypes])]],
    [products[3], optionsDataTypes],
  ];

  let count = 0;

  test("there should be no missing headers", () => {
    for (const test of tests) {
      for (const dt of test[1]) {
        const prod_dt = `${test[0]}_${dt}`;
        assert(headers.includes(prod_dt));
        count++;
      }
    }
  });

  test("there should be no extra headers", () => {
    assert.strictEqual(headers.length, count);
  });
});