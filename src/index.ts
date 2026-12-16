#!/usr/bin/env node
import fs from "fs/promises";
import { Option, program } from "commander";
import { resolve } from "path";
import { dateExists, endDateGreater } from "./utils/dates.js";
import { checkForDuplicates, getList } from "./utils/strings.js";
import { IncorrectParamError } from "./customErrors.js";
import {
  datatypesWithInterval,
  coinMDailyDataTypes,
  usdMDailyDataTypes,
  futuresMonthlyDataTypes,
  intervalList,
  optionsDataTypes,
  products,
  spotDataTypes,
} from "./lists.js";
import type { Params } from "./types.js";
import { downloadData } from "./downloadManager.js";

program
  .option(
    "-d, --date <date...>",
    "date can be provided in one of two formats: 'YYYY-MM' to get monthly data; 'YYYY-MM-DD' to get daily data. To get data for a range provide two dates of the same format separated by a space (e.g., '2024-01 2024-08')"
  )
  .option("-p, --product <product>", "should be one of: " + getList(products))
  .option("-t, --data-type <type>", "data type (e.g., 'klines')")
  .option(
    "-s, --symbols <symbols...>",
    "one or more symbols separated by a space (e.g., 'btcusdt')"
  )
  .option(
    "-i, --intervals <intervals...>",
    "one or more intervals separated by a space. Accepted intervals: " +
    getList(intervalList)
  )
  .option("-m, --merge", "unzip and merge directly into the CSV file(s)")
  .option("-M, --merge-after", "first save the ZIPs then merge. May improve parallelism (downloading is faster). The original ZIPs are saved, too")
  .option("-H, --no-header", "do not add header to the merged files")
  .option(
    "-o, --output-path <path>",
    "path to save the data to. Current directory is used by default"
  )
  .addOption(
    new Option("-P, --parallel <num>", "number of files to download at a time")
      .argParser((val) => {
        const parsed = parseInt(val);
        if (!Number.isInteger(parsed) || parsed < 1) {
          throw new IncorrectParamError(
            "--parallel (-P) must be a positive number"
          );
        }
        return parsed;
      })
      .default(5)
  )
  .option(
    "--no-validate-params",
    "do not validate 'product', 'data type', 'symbols' and 'intervals'. Only use this if the API has changed"
  )
  .helpOption(undefined, "display help");

try {
  const params: Params = program.parse().opts();

  /**
   * date validation
   */
  if (!params.date) {
    throw new IncorrectParamError("--date (-d) must be provided");
  }
  if (params.date.length > 2) {
    throw new IncorrectParamError(
      "only one or two date strings expected, received: " + getList(params.date)
    );
  }
  const byDayRe = /^20\d{2}-\d{1,2}-\d{1,2}$/;
  const byMonthRe = /^20\d{2}-\d{1,2}$/;
  const [startDate, endDate] = params.date as [string, string | undefined];
  let byDay = false;
  if (byDayRe.test(startDate)) {
    byDay = true;
  } else if (!byMonthRe.test(startDate)) {
    throw new IncorrectParamError(
      `incorrect start date: ${startDate}. ` +
      "Accepted formats: monthly (YYYY-MM), daily (YYYY-MM-DD)"
    );
  }
  if (
    endDate &&
    (byDay ? !byDayRe.test(endDate) : !byMonthRe.test(endDate))
  ) {
    throw new IncorrectParamError(
      `incorrect end date: ${endDate}. Both start and end date should ` +
      "either be in monthly (YYYY-MM) or daily (YYYY-MM-DD) format"
    );
  }
  if (!dateExists(startDate)) {
    throw new IncorrectParamError(`date does not exist: ${startDate}`);
  }
  if (endDate) {
    if (!dateExists(endDate)) {
      throw new IncorrectParamError(`date does not exist: ${endDate}`);
    }
    if (!endDateGreater(startDate, endDate)) {
      throw new IncorrectParamError("the end date should be greater than start date");
    }
  }

  if (params.validateParams) {
    /**
     * product validation
     */
    if (!params.product || !products.includes(params.product)) {
      throw new IncorrectParamError(
        "--product (-p) should be one of: " + getList(products)
      );
    }

    /**
     * datatype validation
     */
    if (!params.dataType) {
      throw new IncorrectParamError("missing --data-type (-t) option");
    }
    if (params.product === "spot") {
      if (!spotDataTypes.includes(params.dataType)) {
        throw new IncorrectParamError(
          "--data-type (-t) for 'spot' should be one of: " +
          getList(spotDataTypes)
        );
      }
    } else if (params.product === "option") {
      if (!byDay) {
        throw new IncorrectParamError("only daily data is available for 'option'");
      }
      if (!optionsDataTypes.includes(params.dataType)) {
        throw new IncorrectParamError(
          "--data-type (-t) for 'option' should be one of: " +
          getList(optionsDataTypes)
        );
      }
    } else {
      if (byDay) {
        if (params.product === "coin-m") {
          if (!coinMDailyDataTypes.includes(params.dataType)) {
            throw new IncorrectParamError(
              "--data-type (-t) for daily futures data (coin-m) should be one of: " +
              getList(coinMDailyDataTypes)
            );
          }
        } else {
          if (!usdMDailyDataTypes.includes(params.dataType)) {
            throw new IncorrectParamError(
              "--data-type (-t) for daily futures data (usd-m) should be one of: " +
              getList(usdMDailyDataTypes)
            );
          }
        }
      } else {
        if (!futuresMonthlyDataTypes.includes(params.dataType)) {
          throw new IncorrectParamError(
            "--data-type (-t) for monthly futures data should be one of: " +
            getList(futuresMonthlyDataTypes)
          );
        }
      }
    }

    /**
     * symbols validation
     */
    if (!params.symbols) {
      throw new IncorrectParamError(
        "at least one symbol must be provided (e.g., 'btcusdt')"
      );
    }
    for (let i = 0; i < params.symbols.length; i++) {
      params.symbols[i] = params.symbols[i]!.toUpperCase();
    }
    const [unique, duplicates] = checkForDuplicates(params.symbols);
    if (duplicates.length) {
      params.symbols = unique;
      console.log(`Warning: found duplicate symbols: ${getList(duplicates)}. Duplicates ignored`);
    }

    /**
     * intervals validation
     */
    if (datatypesWithInterval.includes(params.dataType)) {
      if (!params.intervals) {
        throw new IncorrectParamError(
          `--intervals (-i): at least one interval must be provided for '${params.dataType}' data`
        );
      }
      const incorrectIntervals = [];
      for (const val of params.intervals) {
        if (!intervalList.includes(val)) {
          incorrectIntervals.push(val);
        }
      }
      if (incorrectIntervals.length) {
        throw new IncorrectParamError(
          "incorrect intervals provided: " +
          getList(incorrectIntervals) +
          ". Accepted intervals: " +
          getList(intervalList)
        );
      }
      const [unique, duplicates] = checkForDuplicates(params.intervals);
      if (duplicates.length) {
        params.intervals = unique;
        console.log(`Warning: found duplicate intervals: ${getList(duplicates)}. Duplicates ignored`);
      }
    } else {
      params.intervals = undefined;
    }
  }

  /**
   * merge options validation
   */
  if (params.merge && params.mergeAfter) {
    throw new IncorrectParamError("both --merge (-m) and --merge-after (-M) can't be used together");
  }
  if (!params.header && !params.merge && !params.mergeAfter) {
    console.log(`Warning: --no-header (-H) only applies to merged files. Ignored`);
  }

  /**
   * output path validation
   */
  params.outputPath = resolve(params.outputPath ?? ".");
  try {
    await fs.access(params.outputPath, fs.constants.W_OK);
    if (!(await fs.lstat(params.outputPath)).isDirectory()) {
      throw new IncorrectParamError("--output-path (-o) should be a directory");
    }
  } catch (e: any) {
    if (e.code === "ENOENT") {
      try {
        await fs.mkdir(params.outputPath, { recursive: true });
      } catch (er: any) {
        throw new IncorrectParamError(er.message);
      }
    } else {
      throw new IncorrectParamError(e.message);
    }
  }

  await downloadData(params, startDate, endDate, byDay);

} catch (e: any) {
  process.exitCode = 1;
  if (!e) {
    console.log("An unexpected error occurred. Exiting...")
  } else if (e instanceof IncorrectParamError) {
    console.log("Error: " + e.message);
    process.exitCode = 2;
  } else if (e instanceof Error) {
    console.log(e.stack ?? e.message);
  } else {
    console.log(e);
  }
}
