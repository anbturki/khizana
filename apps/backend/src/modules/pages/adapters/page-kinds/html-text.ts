// Text for search only: the markup is never parsed for display or run, so stripping tags with a
// few linear patterns is enough. No HTML parser is in the dependency tree to reach for instead.
const COMMENTS = /<!--[\s\S]*?(?:-->|$)/g;
const HIDDEN_ELEMENTS = /<(script|style|template|noscript)\b[\s\S]*?(?:<\/\1\s*>|$)/gi;
const TAGS = /<\/?[a-zA-Z][^>]*>?/g;
const NUMERIC_ENTITY = /&#(x[0-9a-f]+|\d+);/gi;
const NAMED_ENTITY = /&(amp|lt|gt|quot|apos|nbsp);/gi;
const WHITESPACE_RUN = /\s+/g;
const HEX_PREFIX = "x";
const HEX_RADIX = 16;
const DECIMAL_RADIX = 10;
const MAX_CODE_POINT = 0x10ffff;
const SURROGATES = { first: 0xd800, last: 0xdfff } as const;

const NAMED: Readonly<Record<string, string>> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

// NUL and lone surrogates stay escaped: Postgres text refuses the first, UTF-8 the second.
function isEncodable(value: number): boolean {
  const surrogate = value >= SURROGATES.first && value <= SURROGATES.last;
  return value > 0 && value <= MAX_CODE_POINT && !surrogate;
}

function numericEntity(match: string, code: string): string {
  const hex = code.toLowerCase().startsWith(HEX_PREFIX);
  const digits = hex ? code.slice(1) : code;
  const value = Number.parseInt(digits, hex ? HEX_RADIX : DECIMAL_RADIX);
  return isEncodable(value) ? String.fromCodePoint(value) : match;
}

/** The visible words of an HTML fragment: no scripts, styles, comments or tags. */
export function htmlText(html: string): string {
  return html
    .replace(COMMENTS, " ")
    .replace(HIDDEN_ELEMENTS, " ")
    .replace(TAGS, " ")
    .replace(NUMERIC_ENTITY, numericEntity)
    .replace(NAMED_ENTITY, (_match, name: string) => NAMED[name.toLowerCase()] ?? "")
    .replace(WHITESPACE_RUN, " ")
    .trim();
}
