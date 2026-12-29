const FENCE = "```";
const TICK = "`";

/** A fenced code block; a template literal cannot hold the backticks without escaping each one. */
export function fence(language: string, body: string): string {
  return `${FENCE}${language}\n${body}\n${FENCE}`;
}

export function code(text: string): string {
  return `${TICK}${text}${TICK}`;
}
