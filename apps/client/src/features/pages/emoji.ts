export interface Emoji {
  /** The `:name` typed to find it; also its id in the picker. */
  readonly name: string;
  readonly char: string;
  readonly keywords: readonly string[];
}

/** A small built-in set; an emoji is stored as its plain character, so markdown keeps it as is. */
export const EMOJIS: readonly Emoji[] = [
  { name: "smile", char: "\u{1F604}", keywords: ["happy", "joy"] },
  { name: "grin", char: "\u{1F601}", keywords: ["happy"] },
  { name: "joy", char: "\u{1F602}", keywords: ["laugh", "tears"] },
  { name: "wink", char: "\u{1F609}", keywords: [] },
  { name: "heart_eyes", char: "\u{1F60D}", keywords: ["love"] },
  { name: "thinking", char: "\u{1F914}", keywords: ["hmm"] },
  { name: "neutral", char: "\u{1F610}", keywords: [] },
  { name: "sweat", char: "\u{1F605}", keywords: ["phew"] },
  { name: "cry", char: "\u{1F622}", keywords: ["sad"] },
  { name: "angry", char: "\u{1F620}", keywords: ["mad"] },
  { name: "sleepy", char: "\u{1F634}", keywords: ["tired", "zzz"] },
  { name: "cool", char: "\u{1F60E}", keywords: ["sunglasses"] },
  { name: "party", char: "\u{1F973}", keywords: ["celebrate"] },
  { name: "thumbsup", char: "\u{1F44D}", keywords: ["yes", "ok", "like", "+1"] },
  { name: "thumbsdown", char: "\u{1F44E}", keywords: ["no", "-1"] },
  { name: "clap", char: "\u{1F44F}", keywords: ["applause"] },
  { name: "wave", char: "\u{1F44B}", keywords: ["hello", "bye"] },
  { name: "pray", char: "\u{1F64F}", keywords: ["thanks", "please"] },
  { name: "muscle", char: "\u{1F4AA}", keywords: ["strong"] },
  { name: "eyes", char: "\u{1F440}", keywords: ["look"] },
  { name: "heart", char: "\u{2764}\u{FE0F}", keywords: ["love"] },
  { name: "fire", char: "\u{1F525}", keywords: ["hot", "lit"] },
  { name: "sparkles", char: "\u{2728}", keywords: ["new", "shiny"] },
  { name: "star", char: "\u{2B50}", keywords: ["favourite"] },
  { name: "tada", char: "\u{1F389}", keywords: ["party", "celebrate"] },
  { name: "rocket", char: "\u{1F680}", keywords: ["launch", "ship"] },
  { name: "check", char: "\u{2705}", keywords: ["done", "yes"] },
  { name: "x", char: "\u{274C}", keywords: ["no", "cross"] },
  { name: "warning", char: "\u{26A0}\u{FE0F}", keywords: ["alert", "caution"] },
  { name: "question", char: "\u{2753}", keywords: ["help"] },
  { name: "bulb", char: "\u{1F4A1}", keywords: ["idea"] },
  { name: "memo", char: "\u{1F4DD}", keywords: ["note", "write"] },
  { name: "book", char: "\u{1F4D6}", keywords: ["read"] },
  { name: "calendar", char: "\u{1F4C5}", keywords: ["date"] },
  { name: "clock", char: "\u{23F0}", keywords: ["time", "alarm"] },
  { name: "pin", char: "\u{1F4CC}", keywords: ["pushpin"] },
  { name: "link", char: "\u{1F517}", keywords: ["chain"] },
  { name: "lock", char: "\u{1F512}", keywords: ["secure", "private"] },
  { name: "key", char: "\u{1F511}", keywords: [] },
  { name: "bug", char: "\u{1F41B}", keywords: ["issue"] },
  { name: "wrench", char: "\u{1F527}", keywords: ["fix", "tool"] },
  { name: "chart", char: "\u{1F4C8}", keywords: ["growth", "up"] },
  { name: "money", char: "\u{1F4B0}", keywords: ["cash", "bag"] },
  { name: "gift", char: "\u{1F381}", keywords: ["present"] },
  { name: "coffee", char: "\u{2615}", keywords: ["tea", "cafe"] },
  { name: "pizza", char: "\u{1F355}", keywords: ["food"] },
  { name: "house", char: "\u{1F3E0}", keywords: ["home"] },
  { name: "plane", char: "\u{2708}\u{FE0F}", keywords: ["travel", "flight"] },
  { name: "sun", char: "\u{2600}\u{FE0F}", keywords: ["weather", "sunny"] },
  { name: "rain", char: "\u{1F327}\u{FE0F}", keywords: ["weather"] },
  { name: "seedling", char: "\u{1F331}", keywords: ["plant", "grow"] },
  { name: "dog", char: "\u{1F436}", keywords: ["pet"] },
  { name: "cat", char: "\u{1F431}", keywords: ["pet"] },
  { name: "100", char: "\u{1F4AF}", keywords: ["perfect", "score"] },
];

const MAX_MATCHES = 8;

/** Emojis whose name or a keyword starts with the query, names first. */
export function matchEmojis(query: string): Emoji[] {
  const byName = EMOJIS.filter((emoji) => emoji.name.startsWith(query));
  const byKeyword = EMOJIS.filter(
    (emoji) => !byName.includes(emoji) && emoji.keywords.some((word) => word.startsWith(query)),
  );
  return [...byName, ...byKeyword].slice(0, MAX_MATCHES);
}
