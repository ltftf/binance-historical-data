import type { products } from "./lists.js";

export interface Params {
  date: string[],
  product: typeof products[number],
  dataType: string,
  symbols: string[],
  intervals: string[] | undefined,
  header: boolean,
  merge: boolean,
  mergeAfter: boolean,
  outputPath: string,
  parallel: number,
  validateParams: boolean,
}