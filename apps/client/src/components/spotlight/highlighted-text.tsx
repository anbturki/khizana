import { highlightParts } from "@/features/search/highlight";

/** Marks the query inside `text` by tint alone; weight and size never change. */
export function HighlightedText({ text, query }: { text: string; query: string }) {
  return (
    <>
      {highlightParts(text, query).map((part, index) =>
        part.match ? (
          // biome-ignore lint/suspicious/noArrayIndexKey: parts are rebuilt from the same text every render and never reorder.
          <mark className="rounded-sm bg-app-tint text-app-ink" key={index}>
            {part.text}
          </mark>
        ) : (
          // biome-ignore lint/suspicious/noArrayIndexKey: as above.
          <span key={index}>{part.text}</span>
        ),
      )}
    </>
  );
}
