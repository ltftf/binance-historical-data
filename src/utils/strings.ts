export function getList(arr: readonly string[]) {
  return arr.map((e) => `${e}`).join(", ");
}

export function printCount(count: number, word: string) {
  let str = `${count} ${word}`;
  if (count !== 1) {
    str += "s";
  }
  return str;
}

export function checkForDuplicates(arr: string[]): [string[], string[]] {
  const set: Set<string> = new Set();
  const duplicates: Set<string> = new Set();
  let counter = 0;
  for (const el of arr) {
    set.add(el);
    if (set.size !== ++counter) {
      duplicates.add(el);
      counter--;
    }
  }
  return [[...set], [...duplicates]];
}

export function sortZipNameStringsByDate(names: string[]) {
  names.sort((a: string, b: string) => {
    const dates = [];
    for (const fileName of [a, b]) {
      const [, , ...date] = fileName.replace(".zip", "").split("-");
      dates.push(date.map(d => parseInt(d)));
    }
    const dateA = dates[0]!;
    const dateB = dates[1]!;
    for (let i = 0; i < dateA.length; i++) {
      const valueA = dateA[i]!;
      const valueB = dateB[i]!;
      if (valueA !== valueB) {
        return valueA - valueB;
      }
    }
    return 0;
  });
}