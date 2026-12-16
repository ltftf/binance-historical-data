# Binance Historical Data Collector

A CLI utility to easily download and aggregate large amounts of historical trading data from Binance. Each file is verified with the checksum. Data can be unzipped and merged automatically.

## Why

Binance offers two methods to access the historical data: through the [API](https://developers.binance.com/en/docs/catalog) in `JSON` format or from the [Market Data](https://data.binance.vision/) page in `CSV` format. The API can't be used to *quickly* get any considerable amount of data, especially for data types such as `trades` or `bookTicker`. This library makes it easy to quickly download data in `CSV` format for a custom date range, multiple symbols and intervals with a single command.

## Installation

Install globally:

```shell
npm i -g binance-historical-data
```

Run: 

```shell
binance-fetch --help
```

## Usage

### Trading data options

Download `daily` `klines` data for `spot` market:

```shell
binance-fetch -d 2020-01-01 -p spot -t klines -s btcusdt -i 1h
```

`YYYY-MM-DD` date format is used for `daily` data. Use `YYYY-MM` for `monthly` data.

To get data for a range of `dates`, provide two `date` strings separated by a space. Multiple `symbols` and `intervals` can also be provided separated by a space.

```shell
binance-fetch -d 2021-01 2023-12 -p spot -t klines -s btcusdt ethusdt -i 1s 1m 3m 5m 15m 30m 1h 2h 4h 6h 8h 12h 1d 3d 1w 1mo
```

This command downloads `monthly` data for two `symbols` and all `intervals` from `2021-01` to `2023-12` (3 years), which will result in 1152 downloaded ZIP archives.

#### Possible values

##### `--product (-p)`

- spot
- usd-m
- coin-m
- option

##### `--data-type (-t)` (spot)

- klines
- aggTrades
- trades

##### `--data-type (-t)` (usd-m/coin-m monthly)

- aggTrades
- bookTicker
- fundingRate
- indexPriceKlines
- klines
- markPriceKlines
- premiumIndexKlines
- trades

##### `--data-type (-t)` (usd-m/coin-m daily)

- aggTrades
- bookDepth
- bookTicker
- indexPriceKlines
- klines
- liquidationSnapshot (`coin-m` only)
- markPriceKlines
- metrics
- premiumIndexKlines
- trades

##### `--data-type (-t)` (option)

- BVOLIndex
- EOHSummary

##### `--intervals (-i)`

1s 1m 3m 5m 15m 30m 1h 2h 4h 6h 8h 12h 1d 3d 1w 1mo.

### Other options

#### `--merge (-m)`

This option does the following:

- Unzips the archives
- Merges the data if more than one `date` was provided
- Names the files in the following format: `<symbol>-<product>-<data-type>-<interval>-<start-date>--<end-date>.csv`
- Always adds a header (Binance doesn't provide a header for older data and `spot` data)

The data will be unzipped as it loads and streamed directly into its correcponding CSV files that are grouped by the symbol and interval.

Suppose you need to get data for two symbols and two intervals:

```shell
binance-fetch -d 2023-01 2025-12 -p usd-m -t klines -s btcusdt ethusdt -i 4h 1d -m
```

This will result in 4 CSV files:

- BTCUSDT-usdm-klines-4h-2023-01--2025-12.csv
- BTCUSDT-usdm-klines-1d-2023-01--2025-12.csv
- ETHUSDT-usdm-klines-4h-2023-01--2025-12.csv
- ETHUSDT-usdm-klines-1d-2023-01--2025-12.csv


#### `--merge-after (-M)`

Similar to `--merge` but it saves the ZIP files first then merges them. Both CSVs and ZIPs are kept. Downloading may be faster since `--merge` can only be loading one archive at a time for a single `symbol` *and* `interval`. 


#### `--no-header (-H)`

Do not add a header when `--merge` or `--merge-after` is used.

#### `--output (-o)`

By default the data is saved in the current directory. Pass `-o` followed by a relative or absolute path to change that.

#### `--parallel (-P)`

By default 5 files are downloaded at a time. Use `-P` to change the number (pass `-P 1` to download each file sequentially).

If `--merge` is used the max value is `number of symbols * number of intervals` or `number of symbols` for data without interval.

## Debug

If you get `(no data)` for a file, it's likely that Binance does not have the data for the chosen market/data-type/date/symbol/interval. You can verify what data is available [here](https://data.binance.vision/?prefix=data/). Product `usd-m` corresponds to `futures/um`, `coin-m` corresponds to `futures/cm`.

## License

MIT
