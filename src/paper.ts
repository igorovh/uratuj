export const PAPER_NAME = "Express Przebojów";

const RUBRICS = [
  "Estrada",
  "Z kraju",
  "Radio",
  "Lista przebojów",
  "Kultura",
  "Rozrywka",
  "Płyty",
  "Koncerty",
  "Z ostatniej chwili",
  "Telewizja",
  "Festiwale",
  "Młodzież",
  "Listy do redakcji",
  "Prywatka",
  "Sport i muzyka",
];

export function rubricFor(index: number) {
  return RUBRICS[index % RUBRICS.length];
}

// Rough cover prices: a playful nod to inflation and the 1995 redenomination, not a historical record.
const PRICES: [number, string][] = [
  [1980, "1 zł"],
  [1982, "3 zł"],
  [1984, "5 zł"],
  [1986, "10 zł"],
  [1988, "20 zł"],
  [1989, "100 zł"],
  [1990, "1000 zł"],
  [1991, "1500 zł"],
  [1992, "2000 zł"],
  [1993, "3000 zł"],
  [1994, "4000 zł"],
  [1995, "0,50 zł"],
  [1997, "0,80 zł"],
  [2000, "1,20 zł"],
  [2005, "1,50 zł"],
  [2010, "2 zł"],
  [2015, "2,50 zł"],
  [2020, "3 zł"],
  [2023, "4 zł"],
  [2025, "4,50 zł"],
];

export function priceFor(year: number) {
  return PRICES.filter(([y]) => y <= year).at(-1)![1];
}

const dateFormat = new Intl.DateTimeFormat("pl-PL", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});

export function datelineFor(year: number, today = new Date()) {
  const date = new Date(year, today.getMonth(), today.getDate());
  const text = dateFormat.format(date);
  const dayOfYear = Math.round((date.getTime() - new Date(year, 0, 0).getTime()) / 86_400_000);
  return { date: text[0].toUpperCase() + text.slice(1), issue: dayOfYear };
}

export function roman(n: number) {
  const digits: [number, string][] = [
    [50, "L"],
    [40, "XL"],
    [10, "X"],
    [9, "IX"],
    [5, "V"],
    [4, "IV"],
    [1, "I"],
  ];
  let out = "";
  for (const [value, letters] of digits) {
    while (n >= value) {
      out += letters;
      n -= value;
    }
  }
  return out;
}

export function artAt(url: string, size: number) {
  return url.replace("600x600", `${size}x${size}`);
}
