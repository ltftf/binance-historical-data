/**
 * binance data doesn't always provide a header.
 * during merging header will be stripped if the first symbol of the file is not a digit.
 * make sure data rows for all the data types start with a digit.
 * the endpoints test should be run first
 */
import fs from "fs";
import { execSync } from "child_process";
import { join } from "path";
import test from "node:test";
import assert from "assert";

test("data rows for all the data types start with a digit", (t) => {
  const mes = "the endpoints test should be run first";
  const dir = join(import.meta.dirname, "endpoints", "result");
  if (!fs.existsSync(dir)) {
    return t.skip(mes);
  }
  const folders = fs.readdirSync(dir);
  if (!folders.length) {
    return t.skip(mes);
  }
  let tested = 0;
  for (const folder of folders) {
    const path = join(dir, folder);
    const files = fs.readdirSync(path);
    const zip = files.find(f => f.endsWith(".zip"));
    if (!zip) {
      return t.skip(mes);
    }
    const filePath = join(path, zip);
    try {
      execSync(`7z x ${filePath} -o${path} > /dev/null 2>&1`);
    } catch { }
    const csvPath = filePath.replace(".zip", ".csv").replace("_UNVERIFIED", "");
    const data = fs.readFileSync(csvPath, "ascii");
    assert(!data.includes("\r"));
    const lines = data.split("\n");
    if (lines.length <= 2) {
      return t.skip("not enough data in a csv file");
    }
    const dataLine = lines[1];
    const firstVal = dataLine.split(",")[0];
    assert(/^\d/.test(firstVal));
    tested++;
  }
  t.diagnostic(`tested ${tested} endpoints`);
});