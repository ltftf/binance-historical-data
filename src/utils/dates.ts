function parseDateString(str: string) {
  return new Date(str + "Z");
}

export function endDateGreater(startDate: string, endDate: string) {
  return parseDateString(endDate).getTime() > parseDateString(startDate).getTime();
}

export function generateDates(byDay: boolean, startDate: string, endDate: string | undefined) {
  const getBinanceDate = (date: Date) => date.toISOString().slice(0, byDay ? 10 : 7);
  const ensureFormat = (str: string) => getBinanceDate(parseDateString(str));
  const type = byDay ? "Date" : "Month";
  const dates = [ensureFormat(startDate)];
  if (endDate) {
    let lastDate = dates[0]!;
    while (lastDate !== ensureFormat(endDate)) {
      const dateObj = parseDateString(lastDate);
      const lastDateValue = dateObj[`getUTC${type}`]();
      const nextDateTimesamp = dateObj[`setUTC${type}`](lastDateValue + 1);
      lastDate = getBinanceDate(new Date(nextDateTimesamp));
      dates.push(lastDate);
    }
  }
  return dates;
}

export function dateExists(dateString: string) {
  const date = parseDateString(dateString);
  const [year, month, day] = dateString.split("-").map(val => parseInt(val));
  return (
    !Number.isNaN(date.getTime()) &&
    date.getUTCFullYear() === year &&
    (date.getUTCMonth() + 1) === month &&
    date.getUTCDate() === (day ?? 1)
  )
}