export const products = ["spot", "usd-m", "coin-m", "option"] as const;
export const spotDataTypes = ["klines", "aggTrades", "trades"];
export const coinMDailyDataTypes = [
  "aggTrades",
  "bookDepth",
  "bookTicker",
  "indexPriceKlines",
  "klines",
  "liquidationSnapshot",
  "markPriceKlines",
  "metrics",
  "premiumIndexKlines",
  "trades",
];
export const usdMDailyDataTypes = [
  "aggTrades",
  "bookDepth",
  "bookTicker",
  "indexPriceKlines",
  "klines",
  // "liquidationSnapshot", // removed from the API
  "markPriceKlines",
  "metrics",
  "premiumIndexKlines",
  "trades",
];
export const futuresMonthlyDataTypes = [
  "aggTrades",
  "bookTicker",
  "fundingRate",
  "indexPriceKlines",
  "klines",
  "markPriceKlines",
  "premiumIndexKlines",
  "trades",
];
export const optionsDataTypes = ["BVOLIndex", "EOHSummary"];
export const datatypesWithInterval = [
  "klines",
  "indexPriceKlines",
  "markPriceKlines",
  "premiumIndexKlines",
];
export const intervalList = [
  "1s",
  "1m",
  "3m",
  "5m",
  "15m",
  "30m",
  "1h",
  "2h",
  "4h",
  "6h",
  "8h",
  "12h",
  "1d",
  "3d",
  "1w",
  "1mo",
];
