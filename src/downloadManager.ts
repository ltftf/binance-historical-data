import https from "https";
import type { IncomingMessage } from "http";
import { Duplex, PassThrough, Transform } from "stream";
import crypto from "crypto";
import {
  renameSync,
  readFileSync,
  rmSync,
  readdirSync,
  createWriteStream,
  WriteStream,
  appendFileSync
} from "fs";
import { ParseOne, Open, type File } from "unzipper";
import ls from "log-symbols";
import ora from "ora";
import type { Params } from "./types.js";
import { generateDates } from "./utils/dates.js";
import { printCount, sortZipNameStringsByDate } from "./utils/strings.js";
import { join } from "path";
import { parse as parsePosix } from "path/posix";
import prettyBytes from "pretty-bytes";
import prettyMs from "pretty-ms";

const spinner = ora({ color: false });
const fromBytes = (bytes: number) => prettyBytes(bytes, { maximumFractionDigits: 1 });
let getFullPath!: (fileName: string) => string;

const UNFINISHED_SUFFIX = "_UNFINISHED";
const UNVERIFIED_SUFFIX = "_UNVERIFIED";
const CSV_EXT = ".csv";
const ZIP_EXT = ".zip";

class Url {
  private url: string;
  private _completedSuccessfully = false;
  private _wroteBytes = 0;
  private downloadedBytes = 0;
  private hash = crypto.createHash("sha256");
  private reported = false;
  private static _instances: Url[] = [];
  private static _totalCount = 0;
  private static doneCount = 0;

  public get wroteBytes() {
    return this._wroteBytes;
  }
  public get parse() {
    const [symbol, intervalOrDatatype, ...date] = parsePosix(this.url).name.split("-");
    return {
      group: `${symbol}-${intervalOrDatatype}`,
      date: date.join("-"),
    }
  }
  public get completedSuccessfully() {
    return this._completedSuccessfully;
  }
  public static get totalCount() {
    return this._totalCount;
  }
  public static get instances() {
    return this._instances;
  }
  public static get nextInstance() {
    return this._instances.shift();
  }

  constructor(url: string) {
    this.url = url;
    Url._totalCount++;
    Url._instances.push(this);
  }

  public download(destinationStream?: WriteStream): Promise<void> {
    const merge = !!destinationStream;
    return new Promise((resolve, reject) => {
      const req = https.get(this.url, (res) => {
        if (res.statusCode === 404) {
          this.report(ls.warning, "no data");
          res.destroy();
          return resolve();
        }
        if (res.statusCode !== 200) {
          this.report(ls.error, `error: ${res.statusMessage ?? "unknown"}, code: ${res.statusCode}`);
          res.destroy();
          return reject();
        }

        res.on("error", (e) => {
          this.report(ls.error, `error getting the archive: ${e.message}`);
          reject();
        });
        res.on("end", () => this.fetchChecksum().then(checksum => {
          if (checksum === this.hash.digest("hex")) {
            this.report(ls.success);
            if (!merge) {
              renameSync(getFullPath(this.tmpFileName), getFullPath(this.archiveName));
            }
            resolve();
          } else {
            this.report(ls.error, "checksum does not match");
            reject();
          }
        }).catch(e => {
          this.report(ls.error, `error getting the checksum: ${e.message}`);
          reject();
        }));

        const loadedPass = new PassThrough();
        const wrotePass = new PassThrough();
        loadedPass.on("data", (chunk: Buffer) => {
          this.hash.update(chunk);
          this.downloadedBytes += chunk.length;
        });
        wrotePass.on("data", (chunk: Buffer) => {
          this._wroteBytes += chunk.length;
        });

        const pipeToDestination = (stream: Duplex | IncomingMessage) => {
          stream
            .pipe(wrotePass)
            .pipe(destinationStream ?? createWriteStream(getFullPath(this.tmpFileName)), { end: !merge })
            .on("error", (err) => {
              this.report(ls.error, `error writing data: ${err.message}`);
              reject();
            });
        }

        const dataStream = res.pipe(loadedPass);

        if (merge) {
          const unzipperStream = dataStream.pipe(ParseOne(/\.csv$/));
          unzipperStream.on("error", (err) => {
            this.report(ls.error, `error unzipping: ${err.message}`);
            reject();
          });
          let stripHeader: Transform;
          let awaitingMore = false;
          const repipe = () => {
            destinationStream.removeAllListeners("error");
            wrotePass.unpipe();
            stripHeader.unpipe();
            unzipperStream.unpipe();
            pipeToDestination(unzipperStream);
          }
          stripHeader = new Transform({
            transform(chunk, _encoding, callback) {
              const data = chunk.toString() as string;
              if (!awaitingMore) {
                if (data.includes("\n")) {
                  this.push(data.replace(/^[^\d].*\n/, ""), "ascii");
                  repipe();
                } else {
                  if (/^\d/.test(data)) {
                    this.push(data, "ascii");
                    repipe();
                  } else {
                    awaitingMore = true;
                    callback();
                  }
                }
              } else {
                if (data.includes("\n")) {
                  this.push(data.replace(/^.*\n/, ""), "ascii");
                  repipe();
                } else {
                  callback();
                }
              }
            }
          });
          pipeToDestination(unzipperStream.pipe(stripHeader));
        } else {
          pipeToDestination(dataStream);
        }
      });
      req.on("error", (err) => {
        this.report(ls.error, `request error: ${err.message}`);
        reject();
      });
    });
  }

  private fetchChecksum(): Promise<string> {
    return new Promise((resolve, reject) => {
      const req = https.get(this.url + ".CHECKSUM", (res) => {
        let checksumText = "";
        res.on("error", reject);
        res.on("end", () => {
          const checksum = checksumText.match(/[0-9a-f]{64}/);
          if (checksum) {
            resolve(checksum[0]);
          } else {
            reject(new Error("did not find the checksum in the file"));
          }
        });
        res.on("data", chunk => checksumText += chunk.toString());
      });
      req.on("error", reject);
    });
  }

  private report(symbol: string, error?: string) {
    if (this.reported) return;
    this.reported = true;
    if (symbol === ls.success) {
      this._completedSuccessfully = true;
    }
    Url.doneCount++;
    const urlCountString = Url.totalCount.toString();
    const doneCountString = Url.doneCount.toString().padStart(urlCountString.length, " ");
    let print = [`[${doneCountString}/${urlCountString}]`, this.archiveName];
    if (this.downloadedBytes) {
      print.push(`(${fromBytes(this.downloadedBytes)})`);
    }
    print.push(symbol);
    if (error) {
      print.push(`(${error})`);
    }
    spinner.stop();
    console.log(print.join(" "));
    if (Url.doneCount < Url.totalCount) {
      spinner.start();
    }
  }
  public skip() {
    this.report(ls.warning, "skipped due to errors");
  }
  public skipRange(skipUrls: Url[]) {
    const { group, date } = this.parse;
    const skipStart = Url.doneCount + 1;
    const skipEnd = skipStart + skipUrls.length - 1;
    const print = `[(${skipStart}-${skipEnd})/${Url.totalCount}] ${group} ${date}--${skipUrls.at(-1)!.parse.date} ${ls.warning} (skipped due to errors)`;
    Url.doneCount += skipUrls.length;
    spinner.stop();
    console.log(print);
    if (Url.doneCount < Url.totalCount) {
      spinner.start();
    }
  }
  public reportError(e: Error) {
    this.report(ls.error, `error: ${e.message}`);
  }
  private get archiveName() {
    return this.url.match(/[^/]+\.zip$/)![0];
  }
  private get tmpFileName() {
    return this.archiveName.replace(ZIP_EXT, UNVERIFIED_SUFFIX + ZIP_EXT);
  }
}

class UrlGroup {
  private urls: Url[] = [];
  private fileBasename: string;
  private tmpFileName: string;
  private header: string | undefined;
  private static _instances: UrlGroup[] = [];

  public static get instances() {
    return this._instances;
  }
  public static get nextInstance() {
    return this._instances.shift();
  }

  public wroteBytes() {
    let wrote = 0;
    for (const url of this.urls) {
      wrote += url.wroteBytes;
    }
    return wrote;
  }

  public printError(e: Error) {
    const spinning = spinner.isSpinning;
    if (spinning) {
      spinner.stop();
    }
    console.log(`[${this.fileBasename + CSV_EXT}]: error: ${e.message}`);
    if (spinning) {
      spinner.start();
    }
  }

  constructor(fileBasename: string, header?: string) {
    this.fileBasename = fileBasename;
    this.tmpFileName = fileBasename + UNFINISHED_SUFFIX + CSV_EXT;
    this.header = header;
    UrlGroup._instances.push(this);
  }
  public addUrl(url: Url) {
    this.urls.push(url);
  }
  public async download() {
    let gotErrors = false;

    const destinationStream = createWriteStream(getFullPath(this.tmpFileName));
    destinationStream.on("error", (err) => {
      gotErrors = true;
      this.printError(err);
    })
    if (this.header) {
      await new Promise(resolve => destinationStream.write(this.header, "ascii", resolve));
    }
    for (let i = 0; i < this.urls.length; i++) {
      const url = this.urls[i]!;
      if (!gotErrors) {
        try {
          await url.download(destinationStream);
        } catch {
          gotErrors = true;
        }
      } else {
        if (this.urls.length - i < 10) {
          url.skip();
        } else {
          url.skipRange(this.urls.slice(i));
          break;
        }
      }
    }
    await new Promise(resolve => destinationStream.end(resolve));

    const allDates: string[] = [];
    const completedDates: string[] = [];
    let wroteBytes = 0;
    for (const url of this.urls) {
      const date = url.parse.date;
      allDates.push(date);
      if (url.completedSuccessfully) {
        completedDates.push(date);
      }
      wroteBytes += url.wroteBytes;
    }
    function getDateRange(dates: string[]) {
      let str = `-${dates[0]}`;
      if (dates.length > 1) {
        str += `--${dates.at(-1)}`;
      }
      return str;
    }

    const size = fromBytes(wroteBytes + (this.header?.length ?? 0));
    if (gotErrors) {
      if (wroteBytes) {
        renameSync(
          getFullPath(this.tmpFileName),
          getFullPath(`${this.fileBasename}-${completedDates[0] ?? allDates[0]}--${UNFINISHED_SUFFIX}${CSV_EXT}`)
        );
      } else {
        rmSync(getFullPath(this.tmpFileName), { force: true });
      }
      return [this.fileBasename + getDateRange(allDates) + CSV_EXT]
        .concat(wroteBytes ? `(${size})` : [])
        .concat(ls.error)
        .concat("(finished with errors)")
        .join(" ");
    }
    if (!completedDates.length) {
      rmSync(getFullPath(this.tmpFileName), { force: true });
      return [
        this.fileBasename + getDateRange(allDates) + CSV_EXT,
        ls.warning,
        "(data doesn't exist)"
      ].join(" ");
    }
    const fileNameCompleted = this.fileBasename + getDateRange(completedDates) + CSV_EXT;
    renameSync(getFullPath(this.tmpFileName), getFullPath(fileNameCompleted));
    return `${fileNameCompleted} (${size}) ${ls.success}`;
  }
}

export async function downloadData(
  params: Params,
  startDate: string,
  endDate: string | undefined,
  byDay: boolean
) {
  getFullPath = (fileName: string) => join(params.outputPath, fileName);

  /**
   * compose urls
   */
  for (const symbol of params.symbols) {
    for (const interval of params.intervals ?? [null]) {
      for (const date of generateDates(byDay, startDate, endDate)) {
        let url = "https://data.binance.vision/data";
        const addToPath = (str: string) => url += "/" + str;
        addToPath(
          params.product === "usd-m"
            ? "futures/um"
            : params.product === "coin-m"
              ? "futures/cm"
              : params.product
        );
        addToPath(byDay ? "daily" : "monthly");
        addToPath(params.dataType);
        addToPath(symbol);
        if (interval) {
          addToPath(interval);
          addToPath(`${symbol}-${interval}-${date}${ZIP_EXT}`);
        } else {
          addToPath(`${symbol}-${params.dataType}-${date}${ZIP_EXT}`);
        }
        new Url(url);
      }
    }
  }

  let header: string | undefined;
  if ((params.merge || params.mergeAfter) && params.header) {
    const headers = JSON.parse(readFileSync(
      join(import.meta.dirname, "..", "headers.json"),
      "ascii"
    ));
    header = headers[`${params.product}_${params.dataType}`] + "\n";
  }

  function iterateSymbolsAndIntervals(callback: (symbol: string, interval: string | null) => void) {
    for (const symbol of params.symbols) {
      for (const interval of params.intervals ?? [null]) {
        callback(symbol, interval);
      }
    }
  }
  function getMergedFileBasename(symbol: string, interval: string | null) {
    let name = `${symbol}-${params.product.replace("-", "")}-${params.dataType}`;
    if (interval) {
      name += `-${interval}`;
    }
    return name;
  }
  function getZipGroup(symbol: string, interval: string | null) {
    return `${symbol}-${interval ?? params.dataType}`;
  }

  let UrlClass: typeof Url | typeof UrlGroup = Url;
  /**
   * divide into groups to load files in each group sequentially
   */
  if (params.merge) {
    iterateSymbolsAndIntervals((symbol, interval) => {
      const groupInstance = new UrlGroup(
        getMergedFileBasename(symbol, interval),
        header,
      );
      for (const url of Url.instances) {
        const group = getZipGroup(symbol, interval);
        if (url.parse.group === group) {
          groupInstance.addUrl(url);
        }
      }
    });
    UrlClass = UrlGroup;
  }

  /**
   * queue
   */
  let finished: (result: (string | void)[]) => void;
  let waitingToFinish = false;
  const queuePromises: Promise<string | void>[] = [];
  async function addToQueue() {
    const instance = UrlClass.nextInstance!;
    const promise = instance.download().catch((e: any) => {
      if (e instanceof Error) {
        if (instance instanceof Url) {
          instance.reportError(e);
        } else {
          instance.printError(e);
        }
      }
    });
    queuePromises.push(promise);
    await promise;
    if (UrlClass.instances.length) {
      addToQueue();
    } else if (!waitingToFinish) {
      waitingToFinish = true;
      const res = await Promise.all(queuePromises);
      finished(res);
    }
  }

  /**
   * print download info
   */
  let infoMessage =
    `Downloading '${params.dataType}' ${byDay ? "daily" : "monthly"} ` +
    `data for ${printCount(params.symbols.length, "symbol")}`;
  if (params.intervals) {
    infoMessage += ` and ${printCount(params.intervals.length, "interval")}`;
  }
  infoMessage += `\nSaving to ${params.outputPath}`;
  infoMessage += `\nTotal number of archives to load: ${Url.totalCount}`;
  let parallel: number;
  if (params.merge) {
    parallel = params.symbols.length * (params.intervals?.length || 1);
  } else {
    parallel = Url.totalCount;
  }
  if (parallel > params.parallel) {
    parallel = params.parallel;
  }
  if (params.merge && endDate || parallel > 1) {
    infoMessage += `\nLoading archives in parallel: ${parallel}`;
  }
  console.log(infoMessage);

  /**
   * start downloading
   */
  const started = Date.now();
  spinner.start();
  for (let _ = 0; _ < params.parallel && UrlClass.instances.length; _++) {
    addToQueue();
  }

  /**
   * wait to finish
   */
  const mergedFilesReport = await new Promise<(string | void)[]>(resolve => finished = resolve);

  /**
   * print the merged files
   */
  if (params.merge) {
    for (const mergedFileResult of mergedFilesReport) {
      if (mergedFileResult) {
        console.log(` • ${mergedFileResult}`);
      }
    }
  }

  /**
   * merge after download
   */
  if (params.mergeAfter) {
    console.log("Processing archives...");

    const groups: { zips: string[], outputFileName: string }[] = [];
    const files = readdirSync(params.outputPath);

    iterateSymbolsAndIntervals((symbol, interval) => {
      const zips = files.filter(file => {
        const correctGroup = file.startsWith(getZipGroup(symbol, interval));
        const finished = !file.includes(UNVERIFIED_SUFFIX);
        return correctGroup && finished;
      });
      if (!zips.length) {
        return;
      }
      let outputFileName = getMergedFileBasename(symbol, interval);
      function getDateFromZip(name: string) {
        const [, , ...date] = name.replace(".zip", "").split("-");
        return date.join("-");
      }
      outputFileName += `-${getDateFromZip(zips[0]!)}`;
      if (zips.length > 1) {
        outputFileName += `--${getDateFromZip(zips[zips.length - 1]!)}`;
      }
      outputFileName += CSV_EXT;
      groups.push({ zips, outputFileName });
    });

    groupLoop: for (const { zips, outputFileName } of groups) {
      function printResult(symbol: string, error?: string) {
        const data = [outputFileName, symbol].concat(error ? `(${error})` : []);
        console.log(` • ${data.join(" ")}`)
      }

      function getCsvFromZip(file: string): Promise<File> {
        return new Promise((resolve, reject) => {
          Open.file(file).then(zip => {
            const csv = zip.files.find(f => f.path.endsWith('.csv'));
            if (csv) {
              resolve(csv);
            } else {
              reject(new Error("could not find the CSV file in the archive"));
            }
          }).catch(e => reject(e));
        })
      }

      const outputFilePath = getFullPath(outputFileName);

      function appendCsv(csv: File) {
        return new Promise<void>((resolve, reject) => {
          let firstChunk = true;
          const stripHeader = new Transform({
            transform(chunk, _encoding, cb) {
              chunk = chunk.toString();
              if (firstChunk) {
                chunk = chunk.replace(/^[^\d].*\n/, "");
                firstChunk = false;
              }
              this.push(chunk, "ascii");
              cb();
            }
          });
          csv
            .stream()
            .on("error", e => reject(e))
            .pipe(stripHeader)
            .pipe(createWriteStream(outputFilePath, { flags: "a" }))
            .on("error", e => reject(e))
            .on("close", resolve);
        })
      }

      rmSync(outputFilePath, { force: true });

      if (header) {
        try {
          appendFileSync(outputFilePath, header, "ascii");
        } catch (e: any) {
          printResult(ls.error, e.message)
          continue;
        }
      }

      sortZipNameStringsByDate(zips);
      for (const zip of zips) {
        try {
          const csv = await getCsvFromZip(getFullPath(zip));
          await appendCsv(csv);
        } catch (e: any) {
          printResult(ls.error, e.message)
          continue groupLoop;
        }
      }
      printResult(ls.success);
    }
  }

  const timePassed = prettyMs(
    Date.now() - started,
    { secondsDecimalDigits: 0, hideYearAndDays: true }
  );
  console.log(`DONE in ${timePassed}`);
}
