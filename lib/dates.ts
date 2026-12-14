/**
 * Dates généalogiques : saisie libre en français, précision variable,
 * qualificatifs (vers / avant / après / entre).
 *
 * Toutes les dates sont stockées à midi UTC pour qu'aucun fuseau horaire ne
 * fasse glisser le jour affiché.
 */

export type Qualifier = "EXACT" | "ABOUT" | "BEFORE" | "AFTER" | "BETWEEN" | "ESTIMATED";
export type Precision = "YEAR" | "MONTH" | "DAY";

export type ParsedDate = {
  date: Date | null;
  dateEnd: Date | null;
  qualifier: Qualifier;
  precision: Precision;
  /** Original text when it could not be understood (kept, not lost). */
  text: string | null;
};

const MONTHS = [
  "janvier", "février", "mars", "avril", "mai", "juin",
  "juillet", "août", "septembre", "octobre", "novembre", "décembre",
];
const MONTHS_SHORT = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

function utc(y: number, m = 1, d = 1) {
  return new Date(Date.UTC(y, m - 1, d, 12));
}

function valid(y: number, m: number, d: number) {
  if (y < 1 || y > 2200 || m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = utc(y, m, d);
  return dt.getUTCMonth() === m - 1;
}

/** Parses one date without qualifier: "1850", "03/1850", "12/03/1850", "1850-03-12", "12 mars 1850", "mars 1850". */
function parseSimple(raw: string): { date: Date; precision: Precision } | null {
  const s = fold(raw).trim().replace(/\s+/g, " ");
  let m: RegExpMatchArray | null;

  if ((m = s.match(/^(\d{3,4})$/))) return { date: utc(+m[1]), precision: "YEAR" };
  if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/)) && valid(+m[1], +m[2], +m[3]))
    return { date: utc(+m[1], +m[2], +m[3]), precision: "DAY" };
  if ((m = s.match(/^(\d{4})-(\d{1,2})$/)) && valid(+m[1], +m[2], 1))
    return { date: utc(+m[1], +m[2]), precision: "MONTH" };
  if ((m = s.match(/^(\d{1,2})[/.](\d{1,2})[/.](\d{3,4})$/)) && valid(+m[3], +m[2], +m[1]))
    return { date: utc(+m[3], +m[2], +m[1]), precision: "DAY" };
  if ((m = s.match(/^(\d{1,2})[/.](\d{3,4})$/)) && valid(+m[2], +m[1], 1))
    return { date: utc(+m[2], +m[1]), precision: "MONTH" };

  const monthIdx = (word: string) => {
    const w = word.replace(/\.$/, "");
    return MONTHS.findIndex((name) => {
      const f = fold(name);
      return f === w || (w.length >= 3 && f.startsWith(w));
    });
  };
  if ((m = s.match(/^(\d{1,2}|1er) ([a-z.]+) (\d{3,4})$/))) {
    const mi = monthIdx(m[2]);
    const d = m[1] === "1er" ? 1 : +m[1];
    if (mi >= 0 && valid(+m[3], mi + 1, d)) return { date: utc(+m[3], mi + 1, d), precision: "DAY" };
  }
  if ((m = s.match(/^([a-z.]+) (\d{3,4})$/))) {
    const mi = monthIdx(m[1]);
    if (mi >= 0) return { date: utc(+m[2], mi + 1), precision: "MONTH" };
  }
  return null;
}

export function parseFuzzyDate(input: string | null | undefined): ParsedDate {
  const empty: ParsedDate = { date: null, dateEnd: null, qualifier: "EXACT", precision: "DAY", text: null };
  const raw = (input ?? "").trim();
  if (!raw) return empty;
  const s = fold(raw);

  let m: RegExpMatchArray | null;
  if ((m = s.match(/^entre (.+?) et (.+)$/))) {
    const a = parseSimple(m[1]);
    const b = parseSimple(m[2]);
    if (a && b) return { date: a.date, dateEnd: b.date, qualifier: "BETWEEN", precision: a.precision, text: null };
  }

  const prefixes: Array<[RegExp, Qualifier]> = [
    [/^(vers|v\.|v|env\.?|environ|ca\.?|circa|~)\s*/, "ABOUT"],
    [/^(avant|av\.?|<)\s*/, "BEFORE"],
    [/^(apres|ap\.?|>)\s*/, "AFTER"],
    [/^(estime|est\.?)\s*/, "ESTIMATED"],
  ];
  for (const [re, qualifier] of prefixes) {
    if (re.test(s)) {
      const rest = raw.slice(s.match(re)![0].length);
      const p = parseSimple(rest);
      if (p) return { date: p.date, dateEnd: null, qualifier, precision: p.precision, text: null };
    }
  }

  const p = parseSimple(raw);
  if (p) return { date: p.date, dateEnd: null, qualifier: "EXACT", precision: p.precision, text: null };
  return { ...empty, text: raw.slice(0, 120) };
}

type DateLike = {
  date: Date | null;
  dateEnd?: Date | null;
  dateQualifier?: Qualifier | null;
  datePrecision?: Precision | null;
  dateText?: string | null;
};

function formatOne(d: Date, precision: Precision, short = false) {
  const y = d.getUTCFullYear();
  const months = short ? MONTHS_SHORT : MONTHS;
  if (precision === "YEAR") return `${y}`;
  if (precision === "MONTH") return `${months[d.getUTCMonth()]} ${y}`;
  const day = d.getUTCDate();
  return `${day === 1 ? "1er" : day} ${months[d.getUTCMonth()]} ${y}`;
}

/** "12 mars 1850", "vers 1850", "entre 1850 et 1855", or the free text. */
export function formatDate(e: DateLike, opts: { short?: boolean } = {}): string | null {
  if (!e.date) return e.dateText ?? null;
  const precision = e.datePrecision ?? "DAY";
  const main = formatOne(e.date, precision, opts.short);
  switch (e.dateQualifier) {
    case "ABOUT":
      return `vers ${main}`;
    case "BEFORE":
      return `avant ${main}`;
    case "AFTER":
      return `après ${main}`;
    case "ESTIMATED":
      return `${main} (estimé)`;
    case "BETWEEN":
      return e.dateEnd ? `entre ${main} et ${formatOne(e.dateEnd, e.datePrecision ?? "DAY", opts.short)}` : main;
    default:
      return main;
  }
}

/** Value to put back in a text field so that re-saving is lossless. */
export function dateToInput(e: DateLike): string {
  if (!e.date) return e.dateText ?? "";
  const d = e.date;
  const pad = (n: number) => String(n).padStart(2, "0");
  const precision = e.datePrecision ?? "DAY";
  const one = (x: Date) =>
    precision === "YEAR"
      ? `${x.getUTCFullYear()}`
      : precision === "MONTH"
        ? `${pad(x.getUTCMonth() + 1)}/${x.getUTCFullYear()}`
        : `${pad(x.getUTCDate())}/${pad(x.getUTCMonth() + 1)}/${x.getUTCFullYear()}`;
  const main = one(d);
  switch (e.dateQualifier) {
    case "ABOUT":
      return `vers ${main}`;
    case "BEFORE":
      return `avant ${main}`;
    case "AFTER":
      return `après ${main}`;
    case "ESTIMATED":
      return `estimé ${main}`;
    case "BETWEEN":
      return e.dateEnd ? `entre ${main} et ${one(e.dateEnd)}` : main;
    default:
      return main;
  }
}

/** Compact year for cards: "1850", "~1850", "<1850", ">1850". */
export function yearLabel(e: DateLike | null | undefined): string | null {
  if (!e?.date) return null;
  const y = e.date.getUTCFullYear();
  switch (e.dateQualifier) {
    case "ABOUT":
    case "ESTIMATED":
    case "BETWEEN":
      return `~${y}`;
    case "BEFORE":
      return `<${y}`;
    case "AFTER":
      return `>${y}`;
    default:
      return `${y}`;
  }
}

/** Age in whole years between two dates (null when either is missing). */
export function ageBetween(from: Date | null, to: Date | null): number | null {
  if (!from || !to) return null;
  let age = to.getUTCFullYear() - from.getUTCFullYear();
  const beforeBirthday =
    to.getUTCMonth() < from.getUTCMonth() ||
    (to.getUTCMonth() === from.getUTCMonth() && to.getUTCDate() < from.getUTCDate());
  if (beforeBirthday) age--;
  return age >= 0 && age < 130 ? age : null;
}
