import 'dotenv/config';
import { join } from "path";
import { createReadStream, mkdirSync, readdirSync, statSync } from "fs";
import { suite, test } from "node:test";
import { parse } from '@fast-csv/parse';
import { fetch } from "../_fetch.js";

const resultDir = join(process.env.INTEGRITY_TEST_DIR || import.meta.dirname, "result");
mkdirSync(resultDir, { recursive: true });

suite("test data integrity of large merged files", async () => {
  const decimalRe = (precision) => `\\d+(?:\\.\\d{1,${precision}})?`;
  const timeRe = "\\d{13}";
  const intRe = "\\d+";
  const boolRe = "(?:True|False)";

  const Tests = [
    {
      product: "spot",
      dataType: "trades",
      dates: "2024-05-01 2024-06-15",
      symbol: "btcusdt",
      fileName: "BTCUSDT-spot-trades-2024-05-01--2024-06-15.csv",
      fields: {
        id: "\\d{10}",
        price: decimalRe(8),
        qty: decimalRe(8),
        quote_qty: decimalRe(8),
        time: timeRe,
        is_buyer_maker: boolRe,
        is_best_match: boolRe,
      },
      fieldInc: {
        0: "+1===", // id
        4: "<=", // time
      }
    },
    {
      product: "usd-m",
      dataType: "klines",
      dates: "2020-01-01 2026-11-30",
      symbol: "btcusdt",
      interval: "1m",
      fileName: "BTCUSDT-usdm-klines-1m-2020-01-01--2026-11-30.csv",
      fields: {
        open_time: timeRe,
        open: decimalRe(2),
        high: decimalRe(2),
        low: decimalRe(2),
        close: decimalRe(2),
        volume: decimalRe(3),
        close_time: timeRe,
        quote_volume: decimalRe(5),
        count: intRe,
        taker_buy_volume: decimalRe(3),
        taker_buy_quote_volume: decimalRe(5),
        ignore: "0",
      },
      fieldInc: {
        0: "+60000===", // open_time
        6: "+60000===", // close_time
      }
    },
    {
      product: "coin-m",
      dataType: "bookTicker",
      dates: "2024-05-01 2024-05-15",
      symbol: "btcusd_perp",
      fileName: "BTCUSD_PERP-coinm-bookTicker-2024-05-01--2024-05-15.csv",
      fields: {
        update_id: intRe,
        best_bid_price: decimalRe(8),
        best_bid_qty: decimalRe(8),
        best_ask_price: decimalRe(8),
        best_ask_qty: decimalRe(8),
        transaction_time: timeRe,
        event_time: timeRe,
      },
      fieldInc: {
        0: "<", // update_id
        5: "<=", // transaction_time
        6: "<=", // event_time
      }
    },
  ];


  /**
   * download
   */
  if (readdirSync(resultDir).length) {
    console.log(`${resultDir} not empty. Skipping download...`);
  } else {
    for (const test of Tests) {
      const args = [
        "binance-fetch.js",
        "-d", ...test.dates.split(" "),
        "-p", test.product,
        "-t", test.dataType,
        "-s", test.symbol,
        "-o", resultDir,
        "--merge",
      ];
      if (test.interval) {
        args.push("-i");
        args.push(test.interval);
      }
      await fetch(args);
    }
  }

  function countLines(file) {
    return new Promise(resolve => {
      const size = statSync(file).size;
      const stream = createReadStream(file)
      stream.on("data", (chunk) => {
        const lines = chunk.toString().split("\n");
        lines.pop();
        lines.shift();
        if (lines.length) {
          stream.destroy();
          const lineSize = lines.reduce((a, b) => a + b.length + 1, 0) / lines.length;
          resolve(size / Math.floor(lineSize));
        }
      });
    });
  }

  for (const t of Tests) {
    const { fileName, fields, fieldInc } = t;
    test(fileName, () => new Promise(async (resolve, reject) => {
      const lines = await countLines(join(resultDir, fileName));
      console.log(`validating ${fileName}...`);
      let rowCount = 0;
      const interval = setInterval(() => {
        console.log(`${Math.round(rowCount / lines * 100)}%`);
      }, 10000);
      const lastValue = {};
      const stream = createReadStream(join(resultDir, fileName))
        .pipe(parse())
        .validate(row => {
          const keys = Object.keys(fields);
          rowCount++;
          if (rowCount === 1) {
            return JSON.stringify(row) === JSON.stringify(keys);
          }
          if (rowCount > 2) {
            for (const [index, expr] of Object.entries(fieldInc)) {
              if (!eval(`${lastValue[index]} ${expr} ${row[index]}`)) {
                return false;
              }
            }
          }
          for (const index of Object.keys(fieldInc)) {
            lastValue[index] = row[index];
          }
          return (
            keys.length === row.length &&
            row.every((val, i) => new RegExp(`^${fields[keys[i]]}$`).test(val))
          )
        })
        .on("error", err => console.log(err))
        .on("data", () => { })
        .on("data-invalid", (row, n) => {
          stream.destroy();
          reject(`validation failed at line ${n}: '${row}'`);
        })
        .on("end", resolve)
        .on("close", () => {
          clearInterval(interval);
        });
    }));
  }
});