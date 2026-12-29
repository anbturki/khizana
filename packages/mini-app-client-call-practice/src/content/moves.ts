import type { Move } from "./types";

export const MOVES: Move[] = [
  {
    id: "frame",
    label: "Open and set the frame",
    does: "Open kindly, name the reason for the call and the order of topics, then check they agree.",
    say: "It's good to talk. I suggest we start with ___, move on to ___, and finish with who does what. Is that all right?",
    example:
      "It's good to talk. I suggest we start with your goals, move on to a few options, and finish with who does what. Is that all right?",
    sources: ["jump"],
    tips: [
      "Send the agenda before the meeting if you can, and read it out at the start.",
      "State the purpose and the time, and say you will end with next steps.",
      "Ask for permission, so the plan is theirs too.",
    ],
  },
  {
    id: "acknowledge",
    label: "Acknowledge",
    does: "Show you heard the concern or feeling before you respond to it.",
    say: "I can see why ___. / That's a fair point.",
    example: "I can see why real-time alerts matter at launch.",
    sources: ["laer", "active", "empathy"],
    tips: [
      "Speak for yourself and mention what happened to them.",
      "Follow the kind words with what you will do.",
      "Say it once and mean it. Do not concede a point you think is wrong.",
    ],
  },
  {
    id: "restate",
    label: "Restate what you heard",
    does: "Say their point back in your own words so they can confirm or correct it.",
    say: "So you want ___, and ___. Is that right?",
    example:
      "So patients will book and join video visits from their phones, with around 5,000 visits a month at launch.",
    sources: ["active"],
    tips: [
      "Paraphrasing restates the content. Reflecting names the feeling. Keep them separate.",
      'Openers such as "It seems like" or "So you" invite correction.',
      "A short summary can also slow down a fast-moving conversation.",
    ],
  },
  {
    id: "ask",
    label: "Ask an open question",
    does: "Ask one open question about their situation or problem before you recommend.",
    say: "How do you currently ___? / What is driving ___?",
    example: "What is driving your timeline?",
    sources: ["spin", "active", "discovery", "consult"],
    tips: [
      "Ask one question at a time, starting with what, how or which.",
      "Start with their situation and their problems, the first two SPIN question types.",
      "Ask what changed to make this urgent now.",
    ],
  },
  {
    id: "impact",
    label: "Ask about impact",
    does: "Help them see what the problem costs, or what a fix would be worth.",
    say: "What would happen if ___? What would it be worth to ___?",
    example: "What would one hour without the warehouse system cost you in late shipments?",
    sources: ["spin", "discovery", "hyperbound"],
    tips: [
      "These are SPIN's implication and need-payoff questions.",
      "Ask for the financial and opportunity cost of the current problem.",
      "Make the cost of doing nothing concrete. That tip comes from a vendor article.",
    ],
  },
  {
    id: "constraints",
    label: "Check constraints",
    does: "Ask about rules, tools, budget and priorities that would change your advice.",
    say: "Before I suggest anything, are there ___ I should know about?",
    example:
      "Before I suggest anything, are there rules I should know about, such as health data regulations, or tools you already use?",
    sources: ["discovery"],
    tips: [
      "Compliance and data limits, the current tech stack, budget and scope, and business drivers all change an architecture.",
      "Do not criticize the tools they already use.",
      "Ask where their IT direction is heading over the next few years.",
    ],
  },
  {
    id: "answer",
    label: "Lead with the answer",
    does: "Put your answer or main point first, then the support.",
    say: "The short answer is ___. / I'd lean toward ___,",
    example: "I'd lean toward serverless for the order service,",
    sources: ["minto", "prep"],
    tips: [
      "State the bottom line before the background.",
      "In PREP the first Point is one sentence, followed by a short pause.",
      "If you cannot state your point in one sentence, the thinking may need more work.",
    ],
  },
  {
    id: "assess",
    label: "Give your assessment",
    does: "Say what you think the situation is, based on what you were told.",
    say: "That sounds like ___.",
    example: "That sounds like a slow internet line, not a slow website.",
    sources: ["sbar"],
    tips: [
      "SBAR's Assessment is your analysis of the situation, including options considered.",
      "Keep it brief and factual, and soften it when you are not certain.",
    ],
  },
  {
    id: "recommend",
    label: "Propose action",
    does: "Say what you suggest doing, or what you will do, next.",
    say: "I'd recommend ___, because ___.",
    example: "I'd translate the booking form first, because that is where people give up.",
    sources: ["sbar", "laer", "empathy", "options"],
    tips: [
      "SBAR ends with a recommendation, so the listener leaves with an action.",
      "Make the action concrete, and say what the client will see as a result.",
      "With several options you can recommend one against agreed criteria, or lay out what each implies. Both are used in practice.",
    ],
  },
  {
    id: "reason",
    label: "Give the reason",
    does: "Add one or two reasons tied to what the client cares about.",
    say: "This matters because ___.",
    example:
      "Your busiest hour is Saturday morning, so doing the update on Tuesday night means almost nobody will notice.",
    sources: ["minto", "prep"],
    tips: [
      "Two or three points are enough for one call.",
      "Choose the reason this client would repeat to a colleague.",
      "When you have several reasons, keep them separate and complete, with no overlap.",
    ],
  },
  {
    id: "example",
    label: "Give an example",
    does: "Add one short, concrete case that makes the point real.",
    say: "For example, if ___, we'd ___.",
    example:
      "For example, if the warehouse system failed on a Monday morning, we'd switch to the backup copy and you'd be shipping again before lunch.",
    sources: ["prep", "hyperbound"],
    tips: [
      "One short example is enough. Stop there.",
      "People remember a small story longer than a list.",
      "Describe a real client who had the same worry and what happened. Never invent one.",
    ],
  },
  {
    id: "analogy",
    label: "Use an analogy",
    does: "Compare the idea to something familiar so they can grasp it fast.",
    say: "Think of ___ like ___.",
    example: "Think of a staging site like a rehearsal: the same show, without the audience.",
    sources: ["analogy"],
    tips: [
      "Pick something familiar whose relationships match the new idea.",
      "Use it to get the idea across, then drop it before it misleads.",
      "Ask a quick question afterwards to see whether it helped.",
    ],
  },
  {
    id: "simple",
    label: "Explain in plain words",
    does: "Say it without jargon, or give a one-line plain definition.",
    say: "In simple terms, ___ means ___.",
    example:
      "In simple terms, a staging site means a private copy where we can break things safely.",
    sources: [],
    tips: [
      "Imagine explaining it to a neighbour, and keep the words you would use there.",
      "If you must use the technical name, say it once and then drop it.",
      "Stop after one sentence and see whether they ask for more.",
    ],
  },
  {
    id: "options",
    label: "Offer options",
    does: "Lay out a small number of real choices, including doing nothing.",
    say: "There are two ways to do this. ___, or ___.",
    example: "I'd bring three options: the old system, serverless and containers,",
    sources: ["options", "adr", "waf"],
    tips: [
      "Keep only a handful of real contenders.",
      "Put 'leave it as it is' on the list, so the price of moving is visible.",
      "Agree what matters before you compare. Security, reliability and cost are a good start.",
    ],
  },
  {
    id: "tradeoff",
    label: "State the trade-off",
    does: "Say what gets easier and what gets harder with a choice.",
    say: "This makes ___ easier, but ___ harder.",
    example:
      "It makes scaling and operations easier, but it makes long-running jobs and local testing harder.",
    sources: ["adr", "options"],
    tips: [
      "Name one thing that gets easier and one that gets harder.",
      "Say what you are giving up.",
    ],
  },
  {
    id: "range",
    label: "Give a range",
    does: "Give an estimate as a range and name what could move it.",
    say: "I'd expect ___ to ___, depending mainly on ___.",
    example:
      "I'd expect two to three weeks and roughly 10 to 15 thousand dollars, depending mainly on how many services we include and how much test data you can share.",
    sources: ["uncertainty"],
    tips: [
      "One figure sounds like a promise.",
      "Say what would push it up or down.",
      "If a wrong guess costs little, start now and set a review date.",
    ],
  },
  {
    id: "isolate",
    label: "Check it is the real concern",
    does: "Make sure the concern you heard is the one that matters, before you try to solve it.",
    say: "If we could ___, would that settle the concern?",
    example:
      "If the board could see a basic version of alerts at launch, would that settle the concern?",
    sources: ["hyperbound"],
    tips: [
      "Ask whether anything else would hold them back if this were fixed.",
      "Name the concern first so they know you heard it.",
      "Skip this when the concern is already clear. Asking twice sounds like doubt.",
    ],
  },
  {
    id: "boundary",
    label: "Say not yet, kindly",
    does: "Delay or decline a request while explaining the trade-off and keeping the door open.",
    say: "Adding ___ now would ___, so I'd suggest not yet: ___.",
    example:
      "Adding them now would put the six-week date at risk, so I'd suggest not yet: we launch on time and add the alerts in the next release.",
    sources: [],
    tips: [
      "Say what stays on track because of the no.",
      "Name the moment when you will look at the request again.",
      "Keep your voice friendly and your sentence short. A long excuse sounds like doubt.",
    ],
  },
  {
    id: "follow",
    label: "Admit a gap, then follow up",
    does: "Say you do not know yet, and commit to find out and come back.",
    say: "I don't know yet, but I'll find out and get back to you.",
    example:
      "I don't know yet how many cases fall below the limit, so I'll check last year's transactions and get back to you by Tuesday.",
    sources: ["dontknow", "statuspal"],
    tips: [
      "Admitting a gap is normal. Never make up an answer.",
      "Tell them you will get accurate information.",
      "During an incident, say what you know, say you are investigating, and commit to a next update time.",
    ],
  },
  {
    id: "status",
    label: "Give a status update",
    does: "Say what is happening, what is affected, and when the next update comes.",
    say: "Since ___, ___ has been ___. We're ___. The next update is at ___.",
    example:
      "Checkout has been failing since 2:10 p.m. for about a third of customers, and we're still investigating the cause.",
    sources: ["incident", "statuspal", "sbar"],
    tips: [
      "Cover four things: who is hit, what is down, since when, and when you will write again.",
      "Post early, even if all you can say is that you are looking.",
      "Do not name a root cause before it is confirmed.",
      "At the end, state how long it lasted and what follows.",
    ],
  },
  {
    id: "check",
    label: "Check understanding",
    does: "Ask them to explain the plan back, so you learn whether you explained it clearly.",
    say: "To make sure I explained it clearly, how would you describe ___?",
    example:
      "To be sure I explained it clearly, how would you describe the plan to your IT manager?",
    sources: ["teachback"],
    tips: [
      "You are testing your own explanation, so say so.",
      "Ask an open question, not yes or no.",
      "If they miss something, explain it another way and ask again.",
      "Nurses and doctors use the same habit with patients.",
    ],
  },
  {
    id: "recap",
    label: "Summarize what was agreed",
    does: "Pull the main points together so everyone leaves with the same picture.",
    say: "Here is where we landed: ___.",
    example:
      "So the priorities are in-country data, a March pilot and reliable video, with cost second.",
    sources: ["wrap", "active", "signpost", "prep"],
    tips: [
      "Go through their list once more and ask if anything is still open.",
      'Signal it with "To sum up" or "So, in short".',
      "A summary also gives a rushed call a moment to breathe.",
    ],
  },
  {
    id: "next",
    label: "Agree next steps",
    does: "Say who does what, and by when.",
    say: "I'll ___ by ___, and you'll ___ by ___.",
    example:
      "I'll draft two options and send them by Thursday, and we can review them together on Friday.",
    sources: ["wrap", "map"],
    tips: [
      "Give every task one name.",
      "List what each side will do, not only what they will do.",
      'Add a day to each task. "Soon" is not a day.',
    ],
  },
];
