import type { ExamplePage } from "./example-types";

export const READING_DOC_PAGES: readonly ExamplePage[] = [
  {
    key: "books",
    title: "Books",
    body: () =>
      `One page per book I finish. Notes are short on purpose: what stuck, and what I changed because of it.`,
  },
  {
    key: "book-thinking",
    title: "Thinking, Fast and Slow",
    parent: "books",
    body: () => `**Author:** Daniel Kahneman. **Finished:** March 2026.

## The two systems

System 1 is fast, automatic and always on. System 2 is slow, effortful and lazy: it endorses whatever System 1 hands it unless something forces a closer look.

## Ideas worth keeping

- **Anchoring:** the first number you hear pulls every estimate toward it. Write down your own estimate before reading anyone else's.
- **WYSIATI** (what you see is all there is): a story feels true when it is coherent, not when it is complete.
- **The planning fallacy:** projects take longer than the inside view suggests. Start from the outside view, how long similar projects took.
- **Loss aversion:** losing 100 hurts about twice as much as winning 100 pleases.

## What I changed

- Before a big estimate, I look up two past projects of the same size first.
- I write the decision and my confidence down, then check back in three months.`,
  },
  {
    key: "book-pragmatic",
    title: "The Pragmatic Programmer",
    parent: "books",
    body: () => `**Authors:** David Thomas and Andrew Hunt (20th anniversary edition).

## Favourite tips

1. Tidy the small mess today, before it becomes normal.
2. Two lines that look the same can still mean two different things, so leave them apart.
3. Build one thin path through the whole system first, then widen it.
4. Throw the prototype away once it has answered the question.

Perfect code does not exist, so plan for faults.

## Notes

The chapter on orthogonality explains most of what I like about ports and adapters, ten years before I read about either.`,
  },
  {
    key: "book-habits",
    title: "Atomic Habits",
    parent: "books",
    body: () => `**Author:** James Clear.

## The four laws

- Make it obvious (cue)
- Make it attractive (craving)
- Make it easy (response)
- Make it satisfying (reward)

## Habit stacking

"After I lock my bike, I will write tomorrow's first task." The old habit reminds me of the new one.

> [!NOTE] Shrink a new habit until starting it is trivial. Mine is one page, not one chapter.

## Applied

- Running shoes by the door the night before.
- Phone charges in the kitchen, not by the bed.`,
  },
  {
    key: "book-deep-work",
    title: "Deep Work",
    parent: "books",
    body: () => `**Author:** Cal Newport.

Deep work is focused, uninterrupted effort on something cognitively demanding. Shallow work is everything that can be done while distracted.

## Rules from the book

1. Work deeply: schedule it, protect it, ritualise it.
2. Embrace boredom: don't reach for the phone in every idle minute.
3. Quit social media, or at least audit what each tool really gives you.
4. Drain the shallows: batch email and meetings into fixed slots.

## My version

- Two 90 minute blocks before lunch, calendar marked busy.
- Messages checked at 12:00 and 16:30 only.`,
  },
  {
    key: "reading-list",
    title: "Reading list 2026",
    body: (mention) => `Target: 18 books this year. Finished so far: 11.

## Finished

- ${mention("book-thinking")}: dense but worth it. Read the chapters on planning twice.
- ${mention("book-pragmatic")}: reread. Still the best general programming book I know.
- ${mention("book-habits")}: practical; the habit stacking idea alone was worth it.
- ${mention("book-deep-work")}: changed how I plan my mornings.
- The Design of Everyday Things: doors, affordances, and why every error is a design error.
- Project Hail Mary: fun, fast, a good holiday book.

## Reading now

- Designing Data-Intensive Applications, chapter 7 (transactions).
- The Overstory, about a third in.

## Up next

- [ ] A Philosophy of Software Design
- [ ] Four Thousand Weeks
- [ ] The Mom Test
- [ ] Working in Public`,
  },
  {
    key: "articles",
    title: "Articles",
    body: () => `Long reads worth keeping, and the lines I want to remember from them.`,
  },
  {
    key: "saved-quotes",
    title: "Saved quotes",
    parent: "articles",
    body: () => `> Simple things should be simple, complex things should be possible.
>
> *Alan Kay*

> Make it work, make it right, make it fast.
>
> *Kent Beck*

> Plans are worthless, but planning is everything.
>
> *Dwight D. Eisenhower*`,
  },
  {
    key: "article-boring-tech",
    title: "Choose boring technology",
    parent: "articles",
    body: () => `Notes on Dan McKinley's essay.

## Innovation tokens

Every team gets about three. Spend one on a new database and you have two left for the product. Most companies should spend them on what makes them different.

## Takeaways

- The cost of a new tool is mostly operational and paid for years.
- "Boring" means the failure modes are known, not that the tool is bad.
- Before adding a technology, write down how you would do the job with what you already run.`,
  },
  {
    key: "want-to-read",
    title: "Want to read",
    body: () => `Ask Sara for the name of that book about the history of maps.`,
  },
];
