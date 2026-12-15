/**
 * Contexte historique d'une naissance : chef d'État en place et quelques
 * événements de l'année dans le pays de naissance.
 *
 * Sources :
 * - France : liste intégrée des chefs d'État (1515 → aujourd'hui), précise au jour.
 * - Autres pays : section « Incumbents » de la page Wikipédia anglaise
 *   « <année> in <pays> », noms traduits via les liens interlangues.
 * - Événements : page Wikipédia « <année> en <pays> » (fr), à défaut
 *   « <année> in <pays> » (en). Sélection heuristique par mots-clés.
 *
 * Tout est mis en cache 30 jours (unstable_cache) : les pages d'années ne
 * bougent guère et Wikipédia limite les clients trop bavards.
 */
import { unstable_cache } from "next/cache";
import { countryByCode } from "./countries";

export type Ruler = { role: string; name: string; url: string | null; period: string | null; note: string | null };
export type HistoricEvent = { date: string | null; text: string };
export type HistoricalContext = {
  countryName: string;
  year: number;
  rulers: Ruler[];
  rulersSource: { label: string; url: string } | null;
  events: HistoricEvent[];
  eventsSource: { label: string; url: string; lang: "fr" | "en" } | null;
};

/** Période couverte par la date de naissance, selon sa précision. */
export type BirthWindow = { from: Date; to: Date };

// Wikimedia exige un User-Agent identifiable avec un lien, sinon il limite fortement.
const UA = "genealogy-family-tree/1.0 (https://github.com/; private family history site)";
const TIMEOUT_MS = 8000;

// ---------------------------------------------------------------------------
// France : chefs d'État
// ---------------------------------------------------------------------------

type FrRuler = { start: string; role: string; name: string; wiki: string };

const FRANCE_RULERS: FrRuler[] = [
  { start: "1515-01-01", role: "Roi de France", name: "François Ier", wiki: "François_Ier_(roi_de_France)" },
  { start: "1547-03-31", role: "Roi de France", name: "Henri II", wiki: "Henri_II_(roi_de_France)" },
  { start: "1559-07-10", role: "Roi de France", name: "François II", wiki: "François_II_(roi_de_France)" },
  { start: "1560-12-05", role: "Roi de France", name: "Charles IX", wiki: "Charles_IX_(roi_de_France)" },
  { start: "1574-05-30", role: "Roi de France", name: "Henri III", wiki: "Henri_III_(roi_de_France)" },
  { start: "1589-08-02", role: "Roi de France et de Navarre", name: "Henri IV", wiki: "Henri_IV_(roi_de_France)" },
  { start: "1610-05-14", role: "Roi de France et de Navarre", name: "Louis XIII", wiki: "Louis_XIII" },
  { start: "1643-05-14", role: "Roi de France et de Navarre", name: "Louis XIV", wiki: "Louis_XIV" },
  { start: "1715-09-01", role: "Roi de France et de Navarre", name: "Louis XV", wiki: "Louis_XV" },
  { start: "1774-05-10", role: "Roi de France", name: "Louis XVI", wiki: "Louis_XVI" },
  { start: "1792-09-21", role: "Première République", name: "Convention nationale", wiki: "Convention_nationale" },
  { start: "1795-11-02", role: "Première République", name: "Directoire", wiki: "Directoire" },
  { start: "1799-11-10", role: "Premier consul", name: "Napoléon Bonaparte", wiki: "Napoléon_Ier" },
  { start: "1804-05-18", role: "Empereur des Français", name: "Napoléon Ier", wiki: "Napoléon_Ier" },
  { start: "1814-04-06", role: "Roi de France", name: "Louis XVIII", wiki: "Louis_XVIII" },
  { start: "1815-03-20", role: "Empereur des Français (Cent-Jours)", name: "Napoléon Ier", wiki: "Napoléon_Ier" },
  { start: "1815-06-22", role: "Gouvernement provisoire", name: "Commission de gouvernement", wiki: "Commission_Napoléon_II" },
  { start: "1815-07-08", role: "Roi de France", name: "Louis XVIII", wiki: "Louis_XVIII" },
  { start: "1824-09-16", role: "Roi de France", name: "Charles X", wiki: "Charles_X" },
  { start: "1830-08-02", role: "Roi des Français", name: "Louis-Philippe Ier", wiki: "Louis-Philippe_Ier" },
  { start: "1848-02-24", role: "Deuxième République", name: "Gouvernement provisoire", wiki: "Gouvernement_provisoire_de_1848" },
  { start: "1848-06-28", role: "Chef du pouvoir exécutif", name: "Eugène Cavaignac", wiki: "Eugène_Cavaignac" },
  { start: "1848-12-20", role: "Président de la République", name: "Louis-Napoléon Bonaparte", wiki: "Napoléon_III" },
  { start: "1852-12-02", role: "Empereur des Français", name: "Napoléon III", wiki: "Napoléon_III" },
  { start: "1870-09-04", role: "Gouvernement de la Défense nationale", name: "Louis Jules Trochu", wiki: "Gouvernement_de_la_Défense_nationale" },
  { start: "1871-02-17", role: "Chef du pouvoir exécutif, puis président", name: "Adolphe Thiers", wiki: "Adolphe_Thiers" },
  { start: "1873-05-24", role: "Président de la République", name: "Patrice de Mac Mahon", wiki: "Patrice_de_Mac_Mahon" },
  { start: "1879-01-30", role: "Président de la République", name: "Jules Grévy", wiki: "Jules_Grévy" },
  { start: "1887-12-03", role: "Président de la République", name: "Sadi Carnot", wiki: "Sadi_Carnot_(homme_d'État)" },
  { start: "1894-06-27", role: "Président de la République", name: "Jean Casimir-Perier", wiki: "Jean_Casimir-Perier" },
  { start: "1895-01-17", role: "Président de la République", name: "Félix Faure", wiki: "Félix_Faure" },
  { start: "1899-02-18", role: "Président de la République", name: "Émile Loubet", wiki: "Émile_Loubet" },
  { start: "1906-02-18", role: "Président de la République", name: "Armand Fallières", wiki: "Armand_Fallières" },
  { start: "1913-02-18", role: "Président de la République", name: "Raymond Poincaré", wiki: "Raymond_Poincaré" },
  { start: "1920-02-18", role: "Président de la République", name: "Paul Deschanel", wiki: "Paul_Deschanel" },
  { start: "1920-09-23", role: "Président de la République", name: "Alexandre Millerand", wiki: "Alexandre_Millerand" },
  { start: "1924-06-13", role: "Président de la République", name: "Gaston Doumergue", wiki: "Gaston_Doumergue" },
  { start: "1931-06-13", role: "Président de la République", name: "Paul Doumer", wiki: "Paul_Doumer" },
  { start: "1932-05-10", role: "Président de la République", name: "Albert Lebrun", wiki: "Albert_Lebrun" },
  { start: "1940-07-11", role: "Chef de l'État français", name: "Philippe Pétain", wiki: "Philippe_Pétain" },
  { start: "1944-08-20", role: "Président du Gouvernement provisoire", name: "Charles de Gaulle", wiki: "Charles_de_Gaulle" },
  { start: "1946-01-26", role: "Président du Gouvernement provisoire", name: "Félix Gouin", wiki: "Félix_Gouin" },
  { start: "1946-06-24", role: "Président du Gouvernement provisoire", name: "Georges Bidault", wiki: "Georges_Bidault" },
  { start: "1946-12-16", role: "Président du Gouvernement provisoire", name: "Léon Blum", wiki: "Léon_Blum" },
  { start: "1947-01-16", role: "Président de la République", name: "Vincent Auriol", wiki: "Vincent_Auriol" },
  { start: "1954-01-16", role: "Président de la République", name: "René Coty", wiki: "René_Coty" },
  { start: "1959-01-08", role: "Président de la République", name: "Charles de Gaulle", wiki: "Charles_de_Gaulle" },
  { start: "1969-04-28", role: "Président de la République par intérim", name: "Alain Poher", wiki: "Alain_Poher" },
  { start: "1969-06-20", role: "Président de la République", name: "Georges Pompidou", wiki: "Georges_Pompidou" },
  { start: "1974-04-02", role: "Président de la République par intérim", name: "Alain Poher", wiki: "Alain_Poher" },
  { start: "1974-05-27", role: "Président de la République", name: "Valéry Giscard d'Estaing", wiki: "Valéry_Giscard_d'Estaing" },
  { start: "1981-05-21", role: "Président de la République", name: "François Mitterrand", wiki: "François_Mitterrand" },
  { start: "1995-05-17", role: "Président de la République", name: "Jacques Chirac", wiki: "Jacques_Chirac" },
  { start: "2007-05-16", role: "Président de la République", name: "Nicolas Sarkozy", wiki: "Nicolas_Sarkozy" },
  { start: "2012-05-15", role: "Président de la République", name: "François Hollande", wiki: "François_Hollande" },
  { start: "2017-05-14", role: "Président de la République", name: "Emmanuel Macron", wiki: "Emmanuel_Macron" },
];

const isoDay = (s: string) => new Date(`${s}T00:00:00Z`);
const frDay = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/** Chefs d'État français en fonction pendant la fenêtre de naissance (en général un seul). */
export function franceRulers(window: BirthWindow): Ruler[] {
  const out: Ruler[] = [];
  for (let i = 0; i < FRANCE_RULERS.length; i++) {
    const r = FRANCE_RULERS[i];
    const start = isoDay(r.start);
    const end = FRANCE_RULERS[i + 1] ? isoDay(FRANCE_RULERS[i + 1].start) : null;
    if (start < window.to && (!end || end > window.from)) {
      out.push({
        role: r.role,
        name: r.name,
        url: `https://fr.wikipedia.org/wiki/${encodeURIComponent(r.wiki)}`,
        period: i === 0 ? null : end ? `du ${frDay.format(start)} au ${frDay.format(end)}` : `depuis le ${frDay.format(start)}`,
        note: null,
      });
    }
  }
  return out.slice(-4);
}

// ---------------------------------------------------------------------------
// Noms de pays pour les titres Wikipédia
// ---------------------------------------------------------------------------

const EN_OVERRIDES: Record<string, string> = {
  gb: "the United Kingdom",
  us: "the United States",
  nl: "the Netherlands",
  ph: "the Philippines",
  cz: "the Czech Republic",
  mm: "Myanmar",
  cd: "the Democratic Republic of the Congo",
  cg: "the Republic of the Congo",
  ci: "Ivory Coast",
  kr: "South Korea",
  kp: "North Korea",
  ae: "the United Arab Emirates",
  do: "the Dominican Republic",
  cf: "the Central African Republic",
  km: "the Comoros",
  mk: "North Macedonia",
  tl: "East Timor",
  sv: "El Salvador",
  gm: "the Gambia",
  bs: "the Bahamas",
};

function englishName(code: string): string | null {
  if (EN_OVERRIDES[code]) return EN_OVERRIDES[code];
  try {
    const name = new Intl.DisplayNames(["en"], { type: "region" }).of(code.toUpperCase());
    return name && !/[()-]/.test(name) ? name : null;
  } catch {
    return null;
  }
}

const FR_PLURAL = new Set(["us", "nl", "ph", "km", "sc", "ae"]);
const FR_A = new Set(["cu", "mg", "mt", "cy", "sg", "mc", "mu", "tw"]);
const FR_AU = new Set([
  "bd", "bj", "br", "bf", "bi", "kh", "cm", "ca", "cv", "cl", "cg", "cr", "dk", "ga", "gh", "gt", "hn", "jp", "kz", "ke",
  "kg", "xk", "la", "lb", "lu", "ml", "ma", "mx", "me", "mz", "mm", "np", "ni", "ne", "ng", "pk", "pa", "py", "pe", "pt",
  "qa", "gb", "rw", "sv", "sn", "sd", "lk", "sr", "tj", "td", "tg", "tm", "ve", "vn", "ye", "zw",
]);

/** « en France », « au Portugal », « aux Pays-Bas », « à Cuba » — null si le nom n'est pas un titre plausible. */
function frenchLocative(code: string, name: string): string | null {
  if (/[()]/.test(name)) return null;
  if (FR_PLURAL.has(code)) return `aux ${name}`;
  if (FR_A.has(code)) return `à ${name}`;
  if (FR_AU.has(code)) return `au ${name}`;
  return `en ${name}`;
}

// ---------------------------------------------------------------------------
// Wikipédia
// ---------------------------------------------------------------------------

type WikiPage = { title: string; missing?: boolean; extract?: string; revisions?: Array<{ slots: { main: { content: string } } }>; langlinks?: Array<{ lang: string; title: string }> };
type WikiQuery = { query?: { pages?: WikiPage[]; redirects?: Array<{ from: string; to: string }>; normalized?: Array<{ from: string; to: string }> } };

async function wiki(lang: "fr" | "en", params: Record<string, string>): Promise<WikiQuery> {
  const url = new URL(`https://${lang}.wikipedia.org/w/api.php`);
  for (const [k, v] of Object.entries({ action: "query", format: "json", formatversion: "2", redirects: "1", ...params })) url.searchParams.set(k, v);
  const get = () => fetch(url, { headers: { "User-Agent": UA, "Api-User-Agent": UA }, signal: AbortSignal.timeout(TIMEOUT_MS), cache: "no-store" });
  let res = await get();
  if (res.status === 429) {
    await new Promise((r) => setTimeout(r, 1500));
    res = await get();
  }
  if (!res.ok) throw new Error(`Wikipédia ${lang} ${res.status}`);
  return (await res.json()) as WikiQuery;
}

const wikiUrl = (lang: "fr" | "en", title: string) => `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, "_"))}`;

/** Lignes d'une section de niveau 2 d'un extrait texte (« == Événements == »). */
function sectionLines(extract: string, headings: RegExp): string[] {
  const lines = extract.split("\n");
  const out: string[] = [];
  let inside = false;
  for (const raw of lines) {
    const line = raw.trim();
    const h2 = /^==\s*([^=].*?)\s*==$/.exec(line);
    if (h2) {
      if (inside) break;
      inside = headings.test(h2[1]);
      continue;
    }
    if (inside && line && !/^===/.test(line)) out.push(line);
  }
  return out;
}

const MONTHS_FR = "janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre";
const MONTHS_EN = "January|February|March|April|May|June|July|August|September|October|November|December";
const DATE_PREFIX = new RegExp(
  `^((?:\\d{1,2}(?:er)?(?:\\s*[-–]\\s*\\d{1,2}(?:er)?)?\\s+)?(?:${MONTHS_FR})(?:\\s*[-–]\\s*\\d{1,2}(?:er)?\\s+(?:${MONTHS_FR}))?|(?:${MONTHS_EN})(?:\\s+\\d{1,2})?|\\d{1,2}\\s+(?:${MONTHS_EN}))\\b\\s*(?:[,:–—-]\\s*)?`,
  "i",
);

function parseEventLines(lines: string[]): HistoricEvent[] {
  const out: HistoricEvent[] = [];
  let pendingDate: string | null = null;
  for (const line of lines) {
    const m = DATE_PREFIX.exec(line);
    const date = m ? m[1].trim() : null;
    const text = (m ? line.slice(m[0].length) : line).replace(/^[:,–—-]\s*/, "").trim();
    if (date && !text) {
      pendingDate = date; // « 10 janvier : » suivi d'items sur les lignes suivantes
      continue;
    }
    if (text.length < 15) continue;
    out.push({ date: date ?? pendingDate, text });
    if (date) pendingDate = null;
  }
  return out;
}

const KEYWORDS = [
  // fr
  "guerre", "traité", "révolution", "élection", "élu", "loi ", "constitution", "république", "roi", "reine", "empereur", "président",
  "gouvernement", "armistice", "bataille", "indépendance", "abdication", "abdique", "couronnement", "sacre", "assassinat", "assassiné",
  "grève", "insurrection", "émeute", "exposition universelle", "catastrophe", "épidémie", "choléra", "inauguration", "proclamation",
  "coup d'état", "attentat", "invasion", "occupation", "libération", "annexion", "référendum", "jeux olympiques", "séisme", "inondation",
  // en
  "war", "treaty", "revolution", "election", "constitution", "republic", "king", "queen", "emperor", "president", "government",
  "armistice", "battle", "independence", "abdicat", "coronation", "assassinat", "strike", "uprising", "riot", "exhibition", "disaster",
  "epidemic", "cholera", "earthquake", "flood", "proclaim", "coup", "invasion", "occupation", "liberation", "annex", "referendum", "olympic",
];

const words = (t: string) => new Set(t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").match(/[a-z]{5,}/g) ?? []);

/**
 * 3 événements « marquants » : score par mots-clés, en évitant les doublons
 * (trois lignes sur la même affaire), puis remis dans l'ordre de l'année.
 */
export function pickEvents(events: HistoricEvent[], n = 3): HistoricEvent[] {
  const pool = events.map((e, i) => {
    const t = e.text.toLowerCase();
    const hits = KEYWORDS.reduce((s, k) => s + (t.includes(k) ? 1 : 0), 0);
    return { e, i, w: words(e.text), score: hits * 3 + Math.min(t.length, 240) / 120 };
  });
  const picked: typeof pool = [];
  while (picked.length < n && pool.length) {
    let best = -1;
    let bestScore = -Infinity;
    pool.forEach((c, k) => {
      const overlap = Math.max(0, ...picked.map((p) => [...c.w].filter((x) => p.w.has(x)).length / Math.max(1, Math.min(c.w.size, p.w.size))));
      const s = c.score - overlap * 15;
      if (s > bestScore || (s === bestScore && c.i < pool[best].i)) {
        best = k;
        bestScore = s;
      }
    });
    picked.push(pool.splice(best, 1)[0]);
  }
  return picked.sort((a, b) => a.i - b.i).map(({ e }) => ({ date: e.date, text: shorten(e.text) }));
}

function shorten(text: string, max = 260): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max);
  const dot = cut.lastIndexOf(". ");
  return dot > 80 ? cut.slice(0, dot + 1) : `${cut.slice(0, cut.lastIndexOf(" "))}…`;
}

// --- Wikitext « Incumbents » ------------------------------------------------

const LINK_RE = /\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|([^\]]+))?\]\]/g;

function wikiToPlain(s: string): string {
  return s
    .replace(/<ref[^>]*\/>/g, "")
    .replace(/<ref[^>]*>[\s\S]*?<\/ref>/g, "")
    .replace(/\{\{[^{}]*\}\}/g, "")
    .replace(LINK_RE, (_, target: string, text?: string) => text ?? target)
    .replace(/'''?/g, "")
    .replace(/<[^>]+>/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Index du séparateur rôle/nom (« : », « – », « - ») hors liens et modèles. */
function separatorIndex(line: string): { at: number; len: number } | null {
  let depth = 0;
  for (let i = 0; i < line.length; i++) {
    const two = line.slice(i, i + 2);
    if (two === "[[" || two === "{{") { depth++; i++; continue; }
    if (two === "]]" || two === "}}") { depth--; i++; continue; }
    if (depth > 0) continue;
    if (line[i] === ":") return { at: i, len: 1 };
    if (line[i] === " " && /[–—-]/.test(line[i + 1] ?? "") && (line[i + 2] === " " || i + 2 >= line.length)) return { at: i, len: 3 };
  }
  return null;
}

const HEAD_OF_STATE = /(monarch|king|queen|emperor|empress|tsar|czar|kaiser|president|regent|sultan|shah|emir|pope|head of state|presidium|grand duke|grand duchess|prince|general secretary|chairman|supreme leader|führer|fuhrer|caudillo|dictator|governor-general)/i;
const NOT_HEAD = /(vice|prime|minister|premier|chancellor|council|governor(?!-general)|speaker|chief justice|mayor|parliament|senate)/i;

const ROLE_FR: Array<[RegExp, string]> = [
  [/presidium/i, "Président du Présidium"],
  [/general secretary/i, "Secrétaire général"],
  [/governor-general/i, "Gouverneur général"],
  [/grand duchess/i, "Grande-duchesse"],
  [/grand duke/i, "Grand-duc"],
  [/empress/i, "Impératrice"],
  [/emperor|kaiser/i, "Empereur"],
  [/queen/i, "Reine"],
  [/king/i, "Roi"],
  [/tsar|czar/i, "Tsar"],
  [/monarch/i, "Monarque"],
  [/regent/i, "Régent"],
  [/president/i, "Président"],
  [/sultan/i, "Sultan"],
  [/pope/i, "Pape"],
  [/prince/i, "Prince"],
  [/head of state/i, "Chef de l'État"],
  [/chairman/i, "Président"],
  [/supreme leader/i, "Guide suprême"],
];

function roleFr(role: string): string {
  return ROLE_FR.find(([re]) => re.test(role))?.[1] ?? role;
}

type RawRuler = { role: string; targets: Array<{ title: string; text: string }>; note: string | null };

/** Extrait les chefs d'État de la section « Incumbents » d'une page « <année> in <pays> ». */
export function parseIncumbents(wikitext: string): RawRuler[] {
  // Selon les pages : « == Incumbents == », « == Kingdom of Italy == »… toujours avant « == Events == ».
  const events = /^==\s*(Events|Chronology)\b.*==\s*$/im.exec(wikitext);
  const head = events ? wikitext.slice(0, events.index) : wikitext.slice(0, 6000);
  const inc = /^==\s*Incumbents\s*==\s*$/im.exec(head);
  const body = inc ? head.slice(inc.index + inc[0].length) : head;

  const out: RawRuler[] = [];
  let current: RawRuler | null = null;
  for (const raw of body.split("\n")) {
    const line = raw.trim();
    if (/^==/.test(line)) {
      if (out.length) break; // on garde le premier bloc (gouvernement national), pas les gouverneurs
      continue;
    }
    const bullets = /^([*#:]+)\s*/.exec(line);
    if (!bullets) continue;
    const content = line.slice(bullets[0].length);
    const sep = separatorIndex(content);
    const left = sep ? content.slice(0, sep.at) : "";
    const right = sep ? content.slice(sep.at + sep.len) : content;

    if (bullets[1].length > 1 && current) {
      // « ** until 4 September: [[X]] » rattaché au rôle parent
      const targets = [...right.matchAll(LINK_RE)].map((m) => ({ title: m[1].trim(), text: (m[2] ?? m[1]).trim() }));
      const when = wikiToPlain(left) || /\(([^)]+)\)/.exec(wikiToPlain(right))?.[1] || "";
      if (targets.length) current.targets.push(...targets.slice(0, 1).map((t) => ({ ...t, text: `${t.text}|${when}` })));
      continue;
    }

    const role = wikiToPlain(left);
    if (!role || !HEAD_OF_STATE.test(role) || NOT_HEAD.test(role)) {
      current = null;
      continue;
    }
    const targets = [...right.matchAll(LINK_RE)]
      .map((m) => ({ title: m[1].trim(), text: (m[2] ?? m[1]).trim() }))
      .filter((t) => !/^\d{3,4}$/.test(t.title) && !/^(january|february|march|april|may|june|july|august|september|october|november|december)\b/i.test(t.title));
    const plainRight = wikiToPlain(right);
    const paren = /\(([^)]+)\)/.exec(plainRight);
    // Pas d'étiquette de parti (« D-New Jersey ») en guise de note.
    const note = paren && !/^[A-Z]{1,3}-/.test(paren[1]) ? paren[1] : null;
    current = { role, targets: targets.slice(0, 1), note };
    if (!targets.length && plainRight) current.targets.push({ title: "", text: plainRight.replace(/\([^)]*\)/g, "").trim() });
    out.push(current);
  }
  return out.filter((r) => r.targets.length).slice(0, 3);
}

async function foreignRulers(enTitle: string, wikitext: string): Promise<Ruler[]> {
  const raw = parseIncumbents(wikitext);
  if (!raw.length) return [];
  const titles = [...new Set(raw.flatMap((r) => r.targets.map((t) => t.title)).filter(Boolean))];
  const frTitle = new Map<string, string>();
  if (titles.length) {
    try {
      const data = await wiki("en", { prop: "langlinks", lllang: "fr", titles: titles.join("|") });
      const alias = new Map<string, string>();
      for (const r of [...(data.query?.normalized ?? []), ...(data.query?.redirects ?? [])]) alias.set(r.from, r.to);
      const byTitle = new Map((data.query?.pages ?? []).map((p) => [p.title, p.langlinks?.[0]?.title]));
      for (const t of titles) {
        let k = t;
        for (let i = 0; i < 3 && alias.has(k); i++) k = alias.get(k)!;
        const fr = byTitle.get(k);
        if (fr) frTitle.set(t, fr);
      }
    } catch {
      // noms anglais à défaut
    }
  }
  return raw.flatMap((r) =>
    r.targets.map((t) => {
      const [text, when] = t.text.split("|");
      const fr = t.title ? frTitle.get(t.title) : undefined;
      return {
        role: roleFr(r.role),
        name: fr ? fr.replace(/\s*\([^)]*\)\s*$/, "") : text,
        url: fr ? wikiUrl("fr", fr) : t.title ? wikiUrl("en", t.title) : wikiUrl("en", enTitle),
        period: when ? when : null,
        note: r.note,
      };
    }),
  );
}

// ---------------------------------------------------------------------------
// Point d'entrée
// ---------------------------------------------------------------------------

export async function loadHistoricalContext(countryCode: string, year: number): Promise<HistoricalContext | null> {
  const country = countryByCode(countryCode);
  if (!country) return null;
  const ctx: HistoricalContext = { countryName: country.name, year, rulers: [], rulersSource: null, events: [], eventsSource: null };

  const enName = englishName(countryCode);
  const enTitle = enName ? `${year} in ${enName}` : null;
  const loc = frenchLocative(countryCode, country.name);
  const frTitle = loc ? `${year} ${loc}` : null;

  const [fr, en] = await Promise.all([
    frTitle ? wiki("fr", { prop: "extracts", explaintext: "1", titles: frTitle }) : Promise.resolve(null),
    enTitle ? wiki("en", { prop: "extracts|revisions", explaintext: "1", rvprop: "content", rvslots: "main", titles: enTitle }) : Promise.resolve(null),
  ]);

  const frPage = fr?.query?.pages?.[0];
  if (frPage && !frPage.missing && frPage.extract) {
    const events = parseEventLines(sectionLines(frPage.extract, /^(Événements|Chronologie)/i));
    if (events.length) {
      ctx.events = pickEvents(events);
      ctx.eventsSource = { label: frPage.title, url: wikiUrl("fr", frPage.title), lang: "fr" };
    }
  }

  const enPage = en?.query?.pages?.[0];
  const enOk = enPage && !enPage.missing;
  if (!ctx.events.length && enOk && enPage.extract) {
    const events = parseEventLines(sectionLines(enPage.extract, /^Events/i));
    if (events.length) {
      ctx.events = pickEvents(events);
      ctx.eventsSource = { label: enPage.title, url: wikiUrl("en", enPage.title), lang: "en" };
    }
  }

  if (countryCode !== "fr" && enOk) {
    const wikitext = enPage.revisions?.[0]?.slots.main.content ?? "";
    ctx.rulers = await foreignRulers(enPage.title, wikitext);
    if (ctx.rulers.length) ctx.rulersSource = { label: enPage.title, url: wikiUrl("en", enPage.title) };
  }
  return ctx;
}

const loadCached = unstable_cache(loadHistoricalContext, ["historical-context-v2"], { revalidate: 60 * 60 * 24 * 30 });

/**
 * Contexte historique pour une naissance. Ne lève jamais : renvoie null si le
 * pays est inconnu ou si Wikipédia ne répond pas (rien n'est alors mis en cache).
 */
export async function getHistoricalContext(countryCode: string, window: BirthWindow): Promise<HistoricalContext | null> {
  const year = window.from.getUTCFullYear();
  let ctx: HistoricalContext | null = null;
  try {
    ctx = await loadCached(countryCode, year);
  } catch (err) {
    console.warn("[historical-context]", countryCode, year, err instanceof Error ? err.message : err);
  }
  // France, et Algérie jusqu'à l'indépendance (5 juillet 1962) : liste intégrée, précise au jour.
  const frenchAlgeria = countryCode === "dz" && window.from >= isoDay("1830-07-05") && window.from < isoDay("1962-07-05");
  if (countryCode === "fr" || frenchAlgeria) {
    const rulers = franceRulers(window).map((r) => (frenchAlgeria ? { ...r, note: "Algérie française" } : r));
    const base = ctx ?? { countryName: countryByCode(countryCode)?.name ?? "France", year, rulers: [], rulersSource: null, events: [], eventsSource: null };
    return { ...base, rulers, rulersSource: null };
  }
  return ctx;
}

/** Fenêtre de dates couverte par une date généalogique. */
export function birthWindow(e: { date: Date | null; dateEnd?: Date | null; datePrecision?: string | null; dateQualifier?: string | null }): BirthWindow | null {
  if (!e.date) return null;
  const y = e.date.getUTCFullYear();
  const m = e.date.getUTCMonth();
  if (e.dateQualifier === "BETWEEN" && e.dateEnd) return { from: e.date, to: e.dateEnd };
  if (e.dateQualifier && e.dateQualifier !== "EXACT") return { from: new Date(Date.UTC(y, 0, 1)), to: new Date(Date.UTC(y + 1, 0, 1)) };
  if (e.datePrecision === "YEAR") return { from: new Date(Date.UTC(y, 0, 1)), to: new Date(Date.UTC(y + 1, 0, 1)) };
  if (e.datePrecision === "MONTH") return { from: new Date(Date.UTC(y, m, 1)), to: new Date(Date.UTC(y, m + 1, 1)) };
  const d = new Date(Date.UTC(y, m, e.date.getUTCDate()));
  return { from: d, to: new Date(d.getTime() + 86_400_000) };
}
