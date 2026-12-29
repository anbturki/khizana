import type { LanguageTool } from "./types";

export const LANGUAGE_TOOLS: LanguageTool[] = [
  {
    title: "Calibrate certainty",
    text: 'Let people hear how sure you are. "It will" is a promise, "it should" leaves a little room, and "it might" is a guess. Choose the one that is true, and never use a soft word to hide bad news.',
    sources: [],
  },
  {
    title: "Signposting",
    text: "Tell listeners where you are. Introduce the topic, sequence your points with first, next and finally, mark a move to a new point, and signal the close with to sum up.",
    sources: ["signpost"],
  },
  {
    title: "Plain words and audience",
    text: "Listen for the words the client uses and use them back. If they say till, do not say point of sale. The right word is the one nobody has to ask about.",
    sources: [],
  },
  {
    title: "Empathy lines",
    text: "Speak for yourself, mention what happened, and say what you will do about it. Once is enough.",
    sources: ["empathy"],
  },
  {
    title: "Whole phrases",
    text: "The app highlights key phrases because learning them as units is one proposed route to speaking fluency.",
    sources: ["chunks"],
  },
];
