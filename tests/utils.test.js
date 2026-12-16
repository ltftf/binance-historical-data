import { generateDates, dateExists, } from "../src/utils/dates.ts";
import { getList, printCount, checkForDuplicates, sortZipNameStringsByDate } from "../src/utils/strings.ts";
import { describe, it, suite, test } from "node:test";
import assert from "node:assert";

const YEAR_START = 2010;
const YEAR_END = 2029;

function daysInMonth(month, year) {
  return new Date(year, month, 0).getDate();
}

function padDate(n) {
  return n.toString().padStart(2, "0");
}

function testLargeRange(callback, monthly) {
  for (let y = YEAR_START; y <= YEAR_END; y++) {
    for (let m = 1; m <= 12; m++) {
      for (let d = 1; d <= (monthly ? 1 : daysInMonth(m, y)); d++) {
        callback(y, m, d);
      }
    }
  }
}

function getDateString(y, m, d, unpadded) {
  const pad = unpadded ? String : padDate;
  let str = `${y}-${pad(m)}`;
  if (d) {
    str += `-${pad(d)}`;
  }
  return str;
}

function testSmallRanges(unpadded) {
  testLargeRange((y, m, d) => {
    let yPrev = y;
    let mPrev = m;
    let dPrev = d - 1;
    if (dPrev === 0) {
      mPrev -= 1;
      if (mPrev === 0) {
        yPrev -= 1;
        mPrev = 12;
      }
      dPrev = daysInMonth(mPrev, yPrev);
    }
    function getDates(alwaysPadded) {
      const unpadded_ = !alwaysPadded && unpadded;
      return [
        getDateString(yPrev, mPrev, dPrev, unpadded_),
        getDateString(y, m, d, unpadded_),
      ];
    }
    assert.deepStrictEqual(
      generateDates(true, ...getDates(false)),
      getDates(true)
    );
  });
}

suite("utils", () => {
  test("daysInMonth()", () => {
    function daysInMonthAlt(month, year) {
      const divisible = (n, by) => n % by === 0;
      switch (month) {
        case 2:
          if (
            divisible(year, 4) &&
            !divisible(year, 100) ||
            divisible(year, 400)
          ) {
            return 29;
          }
          return 28;
        case 4:
        case 6:
        case 9:
        case 11:
          return 30;
        default: return 31;
      }
    }
    for (let y = 100; y <= 10000; y++) {
      for (let m = 1; m <= 12; m++) {
        assert.strictEqual(daysInMonth(m, y), daysInMonthAlt(m, y));
      }
    }
  });

  describe("generateDates()", () => {
    it("should return an array of one element if only startDate is provided", () => {
      assert.deepStrictEqual(generateDates(true, "2022-02-02"), ["2022-02-02"]);
      assert.deepStrictEqual(generateDates(false, "2022-02"), ["2022-02"]);
    });
    it("should return correct small ranges (correct format)", () => testSmallRanges(false));
    it("should return correct small ranges (unpadded)", () => testSmallRanges(true));
    it(`should return correct large range (${YEAR_START}-${YEAR_END}, monthly)`, () => {
      const result = generateDates(
        false,
        getDateString(YEAR_START, 1),
        getDateString(YEAR_END, 12)
      );
      const expected = [];
      testLargeRange((y, m) => expected.push(getDateString(y, m)), true);
      assert.deepStrictEqual(result, expected);
    });
    it(`should return correct large range (${YEAR_START}-${YEAR_END}, daily)`, () => {
      const result = generateDates(
        true,
        getDateString(YEAR_START, 1, 1),
        getDateString(YEAR_END, 12, 31)
      );
      const expected = [];
      testLargeRange((y, m, d) => expected.push(getDateString(y, m, d)));
      assert.deepStrictEqual(result, expected);
    });
  });

  describe("dateExists()", () => {
    it("should return true for correct dates", () => {
      testLargeRange((y, m, d) => assert.ok(dateExists(getDateString(y, m, d))));
    });
    it("should return false for incorrect dates", () => {
      testLargeRange((y, m, d) => {
        if (d === daysInMonth(m, y)) {
          assert.ok(!dateExists(getDateString(y, m, d + 1)));
        }
      })
      for (const incorrectDate of ["", "asdf", "1234"]) {
        assert.ok(!dateExists(incorrectDate));
      }
    });
  });

  test("printCount()", () => {
    assert.strictEqual(printCount(1, "symbol"), "1 symbol");
    assert.strictEqual(printCount(1, "interval"), "1 interval");
    for (let i = 2; i <= 100; i++) {
      assert.strictEqual(printCount(i, "symbol"), `${i} symbols`);
      assert.strictEqual(printCount(i, "interval"), `${i} intervals`);
    }
  });

  test("getList()", () => {
    assert.strictEqual(getList(["one"]), "one");
    assert.strictEqual(getList(["one", "two", "three"]), "one, two, three");
  });

  test("checkForDuplicates()", () => {
    for (const arr of [
      [],
      [""],
      ["one"],
      ["one", "two"],
      Array.from({ length: 1000 }, (_, i) => i.toString()),
    ]) {
      assert.deepStrictEqual(checkForDuplicates(arr), [arr, []]);
    }
    for (const [arr, nodup, dup] of [
      [
        ["one", "one"],
        ["one"],
        ["one"],
      ],
      [
        ["one", "two", "two", "three", "two"],
        ["one", "two", "three"],
        ["two"],
      ],
      [
        Array.from({ length: 1000 }, (_, i) => Math.floor(i / 100).toString()),
        Array.from({ length: 10 }, (_, i) => i.toString()),
        Array.from({ length: 10 }, (_, i) => i.toString()),
      ],
    ]) {
      assert.deepStrictEqual(checkForDuplicates(arr), [nodup, dup]);
    }
  });

  describe("sortZipNameStringsByDate()", () => {
    const tests = [
      [
        "BTCUSDT-1d-2024-05.zip",
        "BTCUSDT-1d-2024-01.zip",
        "BTCUSDT-1d-2024-06.zip",
        "BTCUSDT-1d-2024-03.zip",
        "BTCUSDT-1d-2024-04.zip",
        "BTCUSDT-1d-2024-02.zip",
        "BTCUSDT-1d-2024-08.zip",
        "BTCUSDT-1d-2024-07.zip",
      ],
      [
        "BTCUSDT-1d-2024-01-02.zip",
        "BTCUSDT-1d-2024-01-05.zip",
        "BTCUSDT-1d-2024-01-04.zip",
        "BTCUSDT-1d-2024-01-06.zip",
        "BTCUSDT-1d-2024-01-12.zip",
        "BTCUSDT-1d-2024-01-11.zip",
        "BTCUSDT-1d-2024-01-10.zip",
        "BTCUSDT-1d-2024-01-09.zip",
        "BTCUSDT-1d-2024-01-07.zip",
        "BTCUSDT-1d-2024-01-08.zip",
        "BTCUSDT-1d-2024-01-01.zip",
        "BTCUSDT-1d-2024-01-03.zip",
      ],
      [
        "BTCUSDT-1d-2025-01-02.zip",
        "BTCUSDT-1d-2025-01-01.zip",
        "BTCUSDT-1d-2024-12-31.zip",
        "BTCUSDT-1d-2025-01-03.zip",
        "BTCUSDT-1d-2024-12-30.zip",
      ],
      [
        "BTCUSDT-1d-2023-01.zip",
        "BTCUSDT-1d-2022-12.zip",
        "BTCUSDT-1d-2023-02.zip",
      ],
    ];
    const expected = [
      [
        "BTCUSDT-1d-2024-01.zip",
        "BTCUSDT-1d-2024-02.zip",
        "BTCUSDT-1d-2024-03.zip",
        "BTCUSDT-1d-2024-04.zip",
        "BTCUSDT-1d-2024-05.zip",
        "BTCUSDT-1d-2024-06.zip",
        "BTCUSDT-1d-2024-07.zip",
        "BTCUSDT-1d-2024-08.zip",
      ],
      [
        "BTCUSDT-1d-2024-01-01.zip",
        "BTCUSDT-1d-2024-01-02.zip",
        "BTCUSDT-1d-2024-01-03.zip",
        "BTCUSDT-1d-2024-01-04.zip",
        "BTCUSDT-1d-2024-01-05.zip",
        "BTCUSDT-1d-2024-01-06.zip",
        "BTCUSDT-1d-2024-01-07.zip",
        "BTCUSDT-1d-2024-01-08.zip",
        "BTCUSDT-1d-2024-01-09.zip",
        "BTCUSDT-1d-2024-01-10.zip",
        "BTCUSDT-1d-2024-01-11.zip",
        "BTCUSDT-1d-2024-01-12.zip",
      ],
      [
        "BTCUSDT-1d-2024-12-30.zip",
        "BTCUSDT-1d-2024-12-31.zip",
        "BTCUSDT-1d-2025-01-01.zip",
        "BTCUSDT-1d-2025-01-02.zip",
        "BTCUSDT-1d-2025-01-03.zip",
      ],
      [
        "BTCUSDT-1d-2022-12.zip",
        "BTCUSDT-1d-2023-01.zip",
        "BTCUSDT-1d-2023-02.zip",
      ],
    ];
    for (let i = 0; i < tests.length; i++) {
      sortZipNameStringsByDate(tests[i])
      assert.deepStrictEqual(tests[i], expected[i]);
    }
  });
});
