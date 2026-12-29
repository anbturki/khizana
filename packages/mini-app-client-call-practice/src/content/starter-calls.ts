import type { StarterCall } from "./types";

export const STARTER_CALLS: StarterCall[] = [
  {
    id: "scheduling",
    position: 1,
    title: "Choosing a server size",
    clientName: "Ines Carvalho",
    clientRole: "manager of four dental clinics",
    topic: "Choosing a server size",
    glossary: [
      {
        term: "Server size",
        meaning: "How much processing power and memory a rented server has.",
      },
      {
        term: "Peak load",
        meaning: "The busiest moment a system has to survive.",
      },
      {
        term: "Metrics",
        meaning: "Measurements a server records about itself, such as memory use.",
      },
    ],
    replies: [
      {
        id: "r1",
        clientMessage:
          "Hello, thanks for calling. Our appointment book freezes every Monday morning and the front desk is losing patience.",
        segments: [
          {
            move: "acknowledge",
            text: "That sounds like a rough way to start the week.",
          },
          {
            move: "ask",
            text: "What is the team doing when it freezes?",
          },
        ],
        keyPhrases: [
          {
            phrase: "a rough way to start the week",
            meaning: "Shows sympathy in everyday words.",
          },
          {
            phrase: "What is the team doing when",
            meaning: "Asks what triggers the problem.",
          },
        ],
      },
      {
        id: "r2",
        clientMessage:
          "Everyone opens the calendar at eight, and patients book on the website at the same time. Someone told us to buy the biggest server there is.",
        segments: [
          {
            move: "assess",
            text: "It sounds like a short peak, not a server that is too small all week.",
          },
          {
            move: "recommend",
            text: "I'd look at the memory and processor graphs for last Monday before we pay for anything bigger.",
          },
        ],
        keyPhrases: [
          {
            phrase: "It sounds like",
            meaning: "Shares a first guess without claiming it is certain.",
            hedge: "hedge",
          },
          {
            phrase: "before we pay for anything bigger",
            meaning: "Puts evidence ahead of spending.",
          },
        ],
      },
      {
        id: "r3",
        clientMessage:
          "I have those graphs here. Memory reaches ninety-five percent at eight, and the processor stays under thirty.",
        segments: [
          {
            move: "assess",
            text: "So memory is what runs out, and the processor is fine.",
          },
          {
            move: "recommend",
            text: "One size up in a memory-focused family would probably be enough.",
          },
        ],
        keyPhrases: [
          {
            phrase: "is what runs out",
            meaning: "Names the one limit that matters.",
          },
          {
            phrase: "would probably be enough",
            meaning: "Gives advice and leaves room for doubt.",
            hedge: "hedge",
          },
        ],
      },
      {
        id: "r4",
        clientMessage: "And if we open two more clinics next year?",
        segments: [
          {
            move: "answer",
            text: "Then we measure again and move up one more size.",
          },
          {
            move: "reason",
            text: "Changing the size takes a short restart, so you don't have to pay for next year today.",
          },
        ],
        keyPhrases: [
          {
            phrase: "measure again",
            meaning: "Keeps later decisions based on facts.",
          },
          {
            phrase: "pay for next year today",
            meaning: "A vivid way to say paying too early.",
          },
        ],
      },
      {
        id: "r5",
        clientMessage: "Good, that is easier to explain to my partners. What do you need from me?",
        segments: [
          {
            move: "next",
            text: "Please pick a quiet evening for a ten-minute restart.",
          },
          {
            move: "next",
            text: "I'll send you the new monthly price tomorrow, and we'll check the graphs together next Monday.",
          },
        ],
        keyPhrases: [
          {
            phrase: "Please pick a quiet evening",
            meaning: "Gives the client one small, clear task.",
          },
          {
            phrase: "we'll check the graphs together",
            meaning: "Promises to prove that the change worked.",
          },
        ],
      },
    ],
  },
  {
    id: "languages",
    position: 2,
    title: "Adding a second language to a site",
    clientName: "Yusuf Demir",
    clientRole: "owner of a walking tour company",
    topic: "Adding a second language to a site",
    glossary: [
      { term: "Locale", meaning: "A language and region together, such as French for Canada." },
      {
        term: "Right-to-left",
        meaning: "Text that starts on the right, as in Arabic, so the page layout flips too.",
      },
      {
        term: "Translation memory",
        meaning: "A saved list of sentences already translated, so they are paid for once.",
      },
    ],
    replies: [
      {
        id: "r1",
        clientMessage:
          "Hi. Half our guests now come from Egypt and Jordan, and our site is only in English.",
        segments: [
          { move: "restate", text: "So the guests have changed and the site has not." },
          { move: "ask", text: "Which pages do people read before they book?" },
        ],
        keyPhrases: [
          { phrase: "the guests have changed", meaning: "Says the client's point in fewer words." },
          {
            phrase: "before they book",
            meaning: "Points the question at the moment that matters.",
          },
        ],
      },
      {
        id: "r2",
        clientMessage: "The tour pages and the booking form. Nobody reads the blog, to be honest.",
        segments: [
          {
            move: "recommend",
            text: "Then I'd translate those two first and leave the blog in English.",
          },
          { move: "reason", text: "You pay for the words that bring bookings, and nothing else." },
        ],
        keyPhrases: [
          { phrase: "leave the blog in English", meaning: "Says clearly what is not included." },
          {
            phrase: "the words that bring bookings",
            meaning: "Ties the cost to what the client earns.",
          },
        ],
      },
      {
        id: "r3",
        clientMessage: "My nephew says a free browser plugin would do the whole site tonight.",
        segments: [
          { move: "acknowledge", text: "It would be quick, and it's fine for a private draft." },
          {
            move: "tradeoff",
            text: "The catch is that a wrong meeting point in Arabic sends real people to the wrong street.",
          },
        ],
        keyPhrases: [
          { phrase: "The catch is that", meaning: "Introduces the bad side of an idea politely." },
          { phrase: "fine for a private draft", meaning: "Agrees with part of the idea." },
        ],
      },
      {
        id: "r4",
        clientMessage: "Fair. Is Arabic harder than, say, Spanish?",
        segments: [
          { move: "answer", text: "A little, because the page has to flip as well." },
          {
            move: "simple",
            text: "Menus, arrows and forms all start from the right, so we check every screen and not only the words.",
          },
        ],
        keyPhrases: [
          { phrase: "A little", meaning: "A small, honest yes.", hedge: "hedge" },
          {
            phrase: "start from the right",
            meaning: "Explains right-to-left without the technical name.",
          },
        ],
      },
      {
        id: "r5",
        clientMessage: "How long are we talking about?",
        segments: [
          {
            move: "range",
            text: "Probably three to five weeks, depending mostly on how fast your translator answers questions.",
          },
        ],
        keyPhrases: [
          {
            phrase: "Probably three to five weeks",
            meaning: "A range, not a promise.",
            hedge: "hedge",
          },
          { phrase: "depending mostly on", meaning: "Names what can move the date." },
        ],
      },
      {
        id: "r6",
        clientMessage: "All right, I have a translator in mind. What do you need from me?",
        segments: [
          {
            move: "next",
            text: "Please send me her name by Monday, and I'll give her the two pages as one document on Tuesday.",
          },
        ],
        keyPhrases: [
          { phrase: "Please send me", meaning: "A direct and polite request." },
          { phrase: "as one document", meaning: "Makes the job easy for the other person." },
        ],
      },
    ],
  },
  {
    id: "handover",
    position: 3,
    title: "Taking over from another developer",
    clientName: "Grace Mwangi",
    clientRole: "director of a choir charity",
    topic: "Taking over from another developer",
    glossary: [
      { term: "Handover", meaning: "Passing work, passwords and knowledge to the next person." },
      { term: "Domain name", meaning: "The address people type to reach a site." },
      { term: "Source code", meaning: "The files a program is built from." },
    ],
    replies: [
      {
        id: "r1",
        clientMessage:
          "I'm a bit embarrassed. The volunteer who built our ticket site moved abroad, and nobody else understands it.",
        segments: [
          { move: "acknowledge", text: "Please don't be, this happens to a lot of small teams." },
          { move: "ask", text: "What can you still log in to today?" },
        ],
        keyPhrases: [
          {
            phrase: "this happens to a lot of small teams",
            meaning: "Takes away the embarrassment.",
          },
          { phrase: "still log in to", meaning: "Asks what access is left." },
        ],
      },
      {
        id: "r2",
        clientMessage:
          "I can add concerts and see sales. I can't change the design, and I don't know who pays for the address.",
        segments: [
          { move: "assess", text: "So daily work is safe, and the address is the weak spot." },
          {
            move: "reason",
            text: "If that bill is missed, the site and your email could both stop.",
          },
        ],
        keyPhrases: [
          { phrase: "the weak spot", meaning: "The part most likely to fail." },
          { phrase: "If that bill is missed", meaning: "Shows the risk with one simple case." },
        ],
      },
      {
        id: "r3",
        clientMessage: "Oh. I hadn't thought about the email. Should we just build a new site?",
        segments: [
          { move: "answer", text: "Not yet." },
          {
            move: "recommend",
            text: "I'd secure what you have first, then decide with a clear head.",
          },
        ],
        keyPhrases: [
          { phrase: "I'd secure what you have first", meaning: "Puts safety before change." },
          { phrase: "with a clear head", meaning: "Calmly, without pressure." },
        ],
      },
      {
        id: "r4",
        clientMessage: "He does still answer messages, about once a week.",
        segments: [
          {
            move: "recommend",
            text: "Good, then let's send him one short list instead of ten questions.",
          },
          {
            move: "example",
            text: "For example, who holds the address, where the code is kept, and which card pays for it.",
          },
        ],
        keyPhrases: [
          { phrase: "one short list", meaning: "Respects the other person's time." },
          { phrase: "which card pays for it", meaning: "Finds the hidden owner of a bill." },
        ],
      },
      {
        id: "r5",
        clientMessage: "And if he never replies?",
        segments: [
          {
            move: "follow",
            text: "I don't know yet how the address was registered, so I'll look that up and tell you by Thursday.",
          },
        ],
        keyPhrases: [
          { phrase: "I don't know yet", meaning: "An honest gap, with no excuse." },
          { phrase: "look that up", meaning: "Find the information." },
        ],
      },
      {
        id: "r6",
        clientMessage: "Thank you. I feel calmer already. So what happens now?",
        segments: [
          {
            move: "recap",
            text: "To sum up, we protect the address, collect the logins, and leave the design alone until spring.",
          },
          {
            move: "next",
            text: "I'll write the list tonight, and you can send it to him tomorrow.",
          },
        ],
        keyPhrases: [
          { phrase: "leave the design alone", meaning: "Do not change it." },
          { phrase: "until spring", meaning: "Sets a time to look again." },
        ],
      },
    ],
  },
  {
    id: "accessibility",
    position: 4,
    title: "Answering an accessibility complaint",
    clientName: "Oskar Lund",
    clientRole: "web manager at a regional theatre",
    topic: "Answering an accessibility complaint",
    glossary: [
      {
        term: "Screen reader",
        meaning: "Software that reads a page aloud for people who cannot see it.",
      },
      { term: "Keyboard access", meaning: "Using a site with the keys only, without a mouse." },
      { term: "Contrast", meaning: "How clearly text stands out from its background." },
      { term: "Audit", meaning: "A careful check against a list of rules." },
    ],
    replies: [
      {
        id: "r1",
        clientMessage:
          "We got a letter from a visitor who is blind. She couldn't choose a seat on our website, and my boss wants it gone by Friday.",
        segments: [
          { move: "acknowledge", text: "I'm glad she wrote, because most people just give up." },
          { move: "ask", text: "Has anyone replied to her yet?" },
        ],
        keyPhrases: [
          { phrase: "most people just give up", meaning: "Shows why the complaint is useful." },
          { phrase: "replied to her yet", meaning: "Puts the person before the page." },
        ],
      },
      {
        id: "r2",
        clientMessage: "Not yet. Legal told us to wait until it's fixed.",
        segments: [
          {
            move: "recommend",
            text: "I'd ask them again about a short reply today, with a phone number where she can book a seat.",
          },
          {
            move: "reason",
            text: "She needs a ticket now, and the repair will take longer than a day.",
          },
        ],
        keyPhrases: [
          { phrase: "I'd ask them again", meaning: "Pushes back without a fight." },
          { phrase: "will take longer than", meaning: "Sets a real expectation." },
        ],
      },
      {
        id: "r3",
        clientMessage: "What is actually wrong with the seat map?",
        segments: [
          {
            move: "simple",
            text: "It's one big picture, so a screen reader has nothing to say about it.",
          },
          {
            move: "analogy",
            text: "Think of a menu with photos and no names: you can't order from it over the phone.",
          },
        ],
        keyPhrases: [
          { phrase: "has nothing to say about it", meaning: "Explains the fault in plain words." },
          { phrase: "Think of", meaning: "Starts a comparison." },
        ],
      },
      {
        id: "r4",
        clientMessage: "Could we add one of those accessibility buttons in the corner?",
        segments: [
          { move: "answer", text: "I wouldn't rely on it." },
          {
            move: "reason",
            text: "It can make text bigger, but it can't turn a picture into a list of seats.",
          },
        ],
        keyPhrases: [
          { phrase: "I wouldn't rely on it", meaning: "A soft but clear no.", hedge: "hedge" },
          { phrase: "turn a picture into a list", meaning: "Says exactly what is missing." },
        ],
      },
      {
        id: "r5",
        clientMessage: "So what can we show my boss by Friday?",
        segments: [
          {
            move: "options",
            text: "We can offer a plain list of free seats next to the map, or rebuild the whole map.",
          },
          {
            move: "recommend",
            text: "The list fits this week, and the map can follow in the autumn.",
          },
        ],
        keyPhrases: [
          { phrase: "next to the map", meaning: "The new part sits beside the old one." },
          {
            phrase: "can follow in the autumn",
            meaning: "Moves the bigger job without dropping it.",
          },
        ],
      },
      {
        id: "r6",
        clientMessage: "The list sounds doable. How do we know it works for her?",
        segments: [
          { move: "recommend", text: "Let's ask her to try it, and pay her for the hour." },
          {
            move: "check",
            text: "Before you tell your boss, how would you explain the plan in one sentence?",
          },
        ],
        keyPhrases: [
          { phrase: "pay her for the hour", meaning: "Treats her help as work." },
          { phrase: "in one sentence", meaning: "Tests that the plan is clear." },
        ],
      },
    ],
  },
  {
    id: "reports",
    position: 5,
    title: "Replacing a weekly spreadsheet",
    clientName: "Renée Duval",
    clientRole: "finance lead at a small bakery chain",
    topic: "Replacing a weekly spreadsheet",
    glossary: [
      { term: "Export", meaning: "A file one program writes so another can read it." },
      { term: "Source of truth", meaning: "The one place everyone agrees is correct." },
      { term: "Formula", meaning: "A calculation inside a spreadsheet cell." },
    ],
    replies: [
      {
        id: "r1",
        clientMessage:
          "Every Monday I copy sales from six shops into one spreadsheet. It eats my whole morning.",
        segments: [
          { move: "impact", text: "What would you do with that morning if you had it back?" },
        ],
        keyPhrases: [
          { phrase: "if you had it back", meaning: "Asks what the saved time is worth." },
        ],
      },
      {
        id: "r2",
        clientMessage: "Honestly? I'd look at why the Lille shop throws away so much bread.",
        segments: [
          {
            move: "restate",
            text: "So the real goal is less waste, and the spreadsheet is in the way.",
          },
          { move: "ask", text: "How do the numbers reach you from each shop?" },
        ],
        keyPhrases: [
          { phrase: "the real goal is", meaning: "Moves from the task to the reason behind it." },
          { phrase: "is in the way", meaning: "Blocks something better." },
        ],
      },
      {
        id: "r3",
        clientMessage: "Four shops email a file. Two managers send me a photo of the till receipt.",
        segments: [
          { move: "assess", text: "Then the photos are the slow part, not the spreadsheet." },
          {
            move: "recommend",
            text: "I'd get those two tills to write the same file as the others before we build anything.",
          },
        ],
        keyPhrases: [
          { phrase: "the slow part", meaning: "The step that costs the most time." },
          { phrase: "before we build anything", meaning: "Puts the cheap fix first." },
        ],
      },
      {
        id: "r4",
        clientMessage: "I was expecting you to sell me a dashboard.",
        segments: [
          {
            move: "boundary",
            text: "Maybe later, but a dashboard fed by photos would still be wrong every Monday.",
          },
        ],
        keyPhrases: [
          { phrase: "Maybe later", meaning: "Delays without closing the door.", hedge: "hedge" },
          { phrase: "fed by photos", meaning: "Built on poor information." },
        ],
      },
      {
        id: "r5",
        clientMessage: "One manager is nervous about computers. She'll say it's too hard.",
        segments: [
          {
            move: "isolate",
            text: "If someone sat with her for the first two Mondays, would that be enough?",
          },
        ],
        keyPhrases: [
          { phrase: "If someone sat with her", meaning: "Offers help before the objection grows." },
          { phrase: "would that be enough", meaning: "Checks whether this is the only worry." },
        ],
      },
      {
        id: "r6",
        clientMessage: "I think so. She just doesn't want to be blamed for a mistake.",
        segments: [
          { move: "acknowledge", text: "That makes sense." },
          {
            move: "recommend",
            text: "We'll keep the photos as well for a month, so nobody can lose a sale.",
          },
        ],
        keyPhrases: [
          { phrase: "keep the photos as well", meaning: "Runs the old way beside the new one." },
          { phrase: "for a month", meaning: "A clear end to the extra work." },
        ],
      },
      {
        id: "r7",
        clientMessage: "Good. Let's try it with one shop.",
        segments: [
          {
            move: "next",
            text: "I'll visit the first shop on Wednesday, and you'll have one clean file the Monday after.",
          },
        ],
        keyPhrases: [
          { phrase: "the first shop", meaning: "Starts small." },
          { phrase: "one clean file", meaning: "A result the client can check." },
        ],
      },
    ],
  },
  {
    id: "estimate",
    position: 6,
    title: "Estimating a monthly bill",
    clientName: "Tomasz Wilk",
    clientRole: "founder of a pottery studio",
    topic: "Estimating a monthly bill",
    glossary: [
      {
        term: "Estimate",
        meaning: "A careful guess at a cost, made before you spend.",
      },
      {
        term: "Fixed cost",
        meaning: "A cost that stays the same every month.",
      },
      {
        term: "Variable cost",
        meaning: "A cost that rises and falls with use.",
      },
      {
        term: "Assumption",
        meaning: "Something you treat as true so you can calculate.",
      },
    ],
    replies: [
      {
        id: "r1",
        clientMessage:
          "We want to sell class videos online. Before I say yes, I need to know what it will cost every month.",
        segments: [
          {
            move: "acknowledge",
            text: "That's the right question to ask first.",
          },
          {
            move: "ask",
            text: "Roughly how many people do you expect to watch in the first month?",
          },
        ],
        keyPhrases: [
          {
            phrase: "the right question to ask first",
            meaning: "Supports the client's caution.",
          },
          {
            phrase: "Roughly how many",
            meaning: "Invites a guess, so the client isn't afraid to be wrong.",
          },
        ],
      },
      {
        id: "r2",
        clientMessage: "Maybe two hundred. Each video is about half an hour.",
        segments: [
          {
            move: "simple",
            text: "Then there are two parts to the bill: storing the videos, which hardly changes, and sending them to viewers, which grows with every view.",
          },
        ],
        keyPhrases: [
          {
            phrase: "two parts to the bill",
            meaning: "Tells the client how the answer is organized.",
          },
          {
            phrase: "grows with every view",
            meaning: "Explains a variable cost without the term.",
          },
        ],
      },
      {
        id: "r3",
        clientMessage: "Which one should I worry about?",
        segments: [
          {
            move: "answer",
            text: "Sending them.",
          },
          {
            move: "reason",
            text: "If a class becomes popular, that part could be ten times higher while storage stays almost flat.",
          },
        ],
        keyPhrases: [
          {
            phrase: "could be ten times higher",
            meaning: "Describes a risk, not a prediction.",
            hedge: "hedge",
          },
          {
            phrase: "stays almost flat",
            meaning: "Barely changes.",
          },
        ],
      },
      {
        id: "r4",
        clientMessage: "Ten times? That would scare my accountant. Can you give me one number?",
        segments: [
          {
            move: "answer",
            text: "I can give you a range, and I'd be more comfortable with that.",
          },
          {
            move: "reason",
            text: "One end assumes two hundred viewers and the other assumes a thousand.",
          },
        ],
        keyPhrases: [
          {
            phrase: "I'd be more comfortable with",
            meaning: "Refuses politely and offers something better.",
            hedge: "hedge",
          },
          {
            phrase: "assumes two hundred viewers",
            meaning: "States what the number depends on.",
          },
        ],
      },
      {
        id: "r5",
        clientMessage: "Fine, a range works. And if we pass the top of it?",
        segments: [
          {
            move: "recommend",
            text: "Let's set a warning at half of the top figure, so you hear about it early.",
          },
          {
            move: "tradeoff",
            text: "A warning won't stop the videos, though; stopping them automatically would also lock out paying students.",
          },
        ],
        keyPhrases: [
          {
            phrase: "so you hear about it early",
            meaning: "Gives the reason for the warning.",
          },
          {
            phrase: "A warning won't stop",
            meaning: "Is honest about what the tool does not do.",
          },
        ],
      },
      {
        id: "r6",
        clientMessage:
          "I would rather pay a little more than lock students out. Send me the range.",
        segments: [
          {
            move: "acknowledge",
            text: "That makes sense for a paid class.",
          },
          {
            move: "next",
            text: "You'll have a one-page estimate on Thursday, with every assumption listed so you can change it.",
          },
        ],
        keyPhrases: [
          {
            phrase: "That makes sense for",
            meaning: "Agrees and names the reason.",
          },
          {
            phrase: "with every assumption listed",
            meaning: "Makes the estimate easy to question.",
          },
        ],
      },
    ],
  },
  {
    id: "network",
    position: 7,
    title: "Tracing a lost connection",
    clientName: "Leila Farouk",
    clientRole: "technical lead at a city museum",
    topic: "Tracing a lost connection",
    glossary: [
      {
        term: "Private network",
        meaning: "A closed part of the cloud that only your own systems can reach.",
      },
      {
        term: "Firewall rule",
        meaning: "A line that says which traffic may pass.",
      },
      {
        term: "Route",
        meaning: "The path traffic takes from one network to another.",
      },
      {
        term: "Port",
        meaning: "A numbered door on a server; each service listens on its own.",
      },
    ],
    replies: [
      {
        id: "r1",
        clientMessage:
          "Our ticket kiosks stopped talking to the booking server last night. The server is running, but nothing reaches it.",
        segments: [
          {
            move: "acknowledge",
            text: "Okay, with visitors at the door, let's go one step at a time.",
          },
          {
            move: "ask",
            text: "Did anything change on the network yesterday, even something small?",
          },
        ],
        keyPhrases: [
          {
            phrase: "let's go one step at a time",
            meaning: "Calms the call and sets the pace.",
          },
          {
            phrase: "even something small",
            meaning: "Encourages the client to mention details.",
          },
        ],
      },
      {
        id: "r2",
        clientMessage:
          "A contractor moved the kiosks to a new network, but they said it was only a tidy-up.",
        segments: [
          {
            move: "assess",
            text: "That's a likely cause.",
          },
          {
            move: "simple",
            text: "The server may still be expecting visitors from the old address, a bit like a guest list nobody updated.",
          },
        ],
        keyPhrases: [
          {
            phrase: "That's a likely cause",
            meaning: "Points at a cause and stays careful.",
            hedge: "hedge",
          },
          {
            phrase: "a bit like",
            meaning: "Introduces a comparison.",
          },
        ],
      },
      {
        id: "r3",
        clientMessage: "How do we find out without breaking something else?",
        segments: [
          {
            move: "recommend",
            text: "We only look for now, and we change nothing.",
          },
          {
            move: "next",
            text: "First we check that a route exists between the two networks, then we read the firewall rules on the server.",
          },
        ],
        keyPhrases: [
          {
            phrase: "We only look for now",
            meaning: "Promises a safe first step.",
          },
          {
            phrase: "First we check",
            meaning: "Puts the steps in order.",
          },
        ],
      },
      {
        id: "r4",
        clientMessage:
          "The route is there. The firewall allows the booking port, but only from the old kiosk network.",
        segments: [
          {
            move: "assess",
            text: "Then we've found it: the rule still names the old network.",
          },
          {
            move: "recommend",
            text: "I'd add the new kiosk network to that rule, for the booking port only.",
          },
        ],
        keyPhrases: [
          {
            phrase: "Then we've found it",
            meaning: "Marks the moment the cause is clear.",
          },
          {
            phrase: "for the booking port only",
            meaning: "Keeps the change as small as possible.",
          },
        ],
      },
      {
        id: "r5",
        clientMessage:
          "Couldn't we open it to everyone and sort it out later? The queue is getting long.",
        segments: [
          {
            move: "answer",
            text: "I'd advise against that.",
          },
          {
            move: "reason",
            text: "The narrow rule takes the same minute to add, and it doesn't put your booking data on the open internet.",
          },
        ],
        keyPhrases: [
          {
            phrase: "I'd advise against that",
            meaning: "A firm no in polite words.",
            hedge: "hedge",
          },
          {
            phrase: "takes the same minute",
            meaning: "Shows that the safe way costs nothing extra.",
          },
        ],
      },
      {
        id: "r6",
        clientMessage: "Done. The kiosks are printing tickets again. Thank you!",
        segments: [
          {
            move: "acknowledge",
            text: "Great, that's the news I wanted.",
          },
          {
            move: "next",
            text: "I'll write down what changed and why, and tomorrow we can remove the old network from the rule.",
          },
        ],
        keyPhrases: [
          {
            phrase: "what changed and why",
            meaning: "The two facts a good record needs.",
          },
          {
            phrase: "remove the old network",
            meaning: "Finishes the cleanup so no gap stays open.",
          },
        ],
      },
    ],
  },
  {
    id: "discovery",
    position: 8,
    title: "Opening a discovery call",
    clientName: "Noor Haddad",
    clientRole: "product director at a telehealth startup",
    topic: "Opening a discovery call",
    glossary: [
      {
        term: "Discovery call",
        meaning:
          "A first conversation to learn goals, limits and priorities before proposing anything.",
      },
      {
        term: "Data residency",
        meaning: "A rule that data must be stored inside a country or region.",
      },
      {
        term: "Pilot",
        meaning: "A small first launch used to test the plan with real users.",
      },
    ],
    replies: [
      {
        id: "r1",
        clientMessage:
          "Thanks for making time. We're planning a patient portal with video visits, and I'm not sure where to start.",
        segments: [
          {
            move: "frame",
            text: "Thanks for having me. Today I'd like to understand your goals, then look at options, and end with next steps. Does that sound good?",
          },
        ],
        keyPhrases: [
          {
            phrase: "Today I'd like to",
            meaning: "States the purpose of the meeting.",
          },
          {
            phrase: "end with next steps",
            meaning: "Promises a clear finish and sets expectations.",
          },
          {
            phrase: "Does that sound good?",
            meaning: "Asks permission before you start.",
          },
        ],
      },
      {
        id: "r2",
        clientMessage:
          "Sure. We want patients to book and join visits from their phones, and we expect about 5,000 visits a month at launch.",
        segments: [
          {
            move: "restate",
            text: "So patients will book and join video visits from their phones, with around 5,000 visits a month at launch.",
          },
          {
            move: "ask",
            text: "What is driving your timeline?",
          },
        ],
        keyPhrases: [
          {
            phrase: "So patients will",
            meaning: "Opens a restatement so they can correct you.",
          },
          {
            phrase: "What is driving",
            meaning: "Asks about the reason behind a goal.",
          },
        ],
      },
      {
        id: "r3",
        clientMessage: "We promised our hospital partner a pilot by March, so the date is fixed.",
        segments: [
          {
            move: "acknowledge",
            text: "That is a firm deadline, so let's plan around it.",
          },
          {
            move: "constraints",
            text: "Before I suggest anything, are there rules I should know about, such as health data regulations, or tools you already use?",
          },
        ],
        keyPhrases: [
          {
            phrase: "firm deadline",
            meaning: "A date that cannot move.",
          },
          {
            phrase: "Before I suggest anything",
            meaning: "Shows you will listen before you recommend.",
          },
          {
            phrase: "rules I should know about",
            meaning: "Asks about limits such as compliance.",
          },
        ],
      },
      {
        id: "r4",
        clientMessage:
          "Patient data has to stay in our country, and we already run on a managed database from our cloud provider.",
        segments: [
          {
            move: "restate",
            text: "Got it: the data stays in-country, and we keep your current managed database.",
          },
          {
            move: "impact",
            text: "What would happen to the pilot if a video visit dropped halfway through?",
          },
        ],
        keyPhrases: [
          {
            phrase: "stays in-country",
            meaning: "Data residency: the data is stored inside the country.",
          },
          {
            phrase: "What would happen to",
            meaning: "An impact question about the cost of a problem.",
          },
        ],
      },
      {
        id: "r5",
        clientMessage:
          "A dropped visit means a rescheduled doctor, and the hospital would lose trust in us.",
        segments: [
          {
            move: "acknowledge",
            text: "That is a high price for one dropped call.",
          },
          {
            move: "ask",
            text: "Which matters more at launch: the lowest cost or the best video quality?",
          },
        ],
        keyPhrases: [
          {
            phrase: "high price",
            meaning: "A serious cost.",
          },
          {
            phrase: "Which matters more",
            meaning: "Asks them to rank two priorities.",
          },
        ],
      },
      {
        id: "r6",
        clientMessage: "Video quality, definitely. Cost comes second.",
        segments: [
          {
            move: "recap",
            text: "So the priorities are in-country data, a March pilot and reliable video, with cost second.",
          },
          {
            move: "next",
            text: "I'll draft two options and send them by Thursday, and we can review them together on Friday.",
          },
        ],
        keyPhrases: [
          {
            phrase: "the priorities are",
            meaning: "Summarizes what was agreed.",
          },
          {
            phrase: "by Thursday",
            meaning: "A clear deadline.",
          },
          {
            phrase: "review them together",
            meaning: "A joint next step.",
          },
        ],
      },
    ],
  },
  {
    id: "options",
    position: 9,
    title: "Comparing options and trade-offs",
    clientName: "Tomás Herrera",
    clientRole: "CTO of a retail company",
    topic: "Comparing options and trade-offs",
    glossary: [
      {
        term: "Serverless",
        meaning: "Code that runs only when needed, with the cloud provider managing the servers.",
      },
      {
        term: "Cold start",
        meaning: "A short delay when a service runs after being idle.",
      },
      {
        term: "Baseline",
        meaning: "The current situation, used to compare options against.",
      },
    ],
    replies: [
      {
        id: "r1",
        clientMessage:
          "We need to rebuild our order service. Traffic spikes during sales and is quiet the rest of the year. My team is split between containers and serverless. What would you do?",
        segments: [
          {
            move: "answer",
            text: "I'd lean toward serverless for the order service,",
          },
          {
            move: "reason",
            text: "because you only pay while orders are processed, and it scales up on its own during sales.",
          },
        ],
        keyPhrases: [
          {
            phrase: "I'd lean toward",
            meaning: "A hedge that shows a preference, not a certainty.",
            hedge: "hedge",
          },
          {
            phrase: "scales up on its own",
            meaning: "Grows automatically with demand.",
          },
        ],
      },
      {
        id: "r2",
        clientMessage: "What's the catch?",
        segments: [
          {
            move: "tradeoff",
            text: "It makes scaling and operations easier, but it makes long-running jobs and local testing harder.",
          },
          {
            move: "options",
            text: "Containers would give you more control, at the cost of more work to run and tune.",
          },
        ],
        keyPhrases: [
          {
            phrase: "makes scaling and operations easier",
            meaning: "Names what improves.",
          },
          {
            phrase: "but it makes",
            meaning: "Introduces what gets worse.",
          },
          {
            phrase: "at the cost of",
            meaning: "Names the price of a benefit.",
          },
        ],
      },
      {
        id: "r3",
        clientMessage:
          "Our checkout can't be slow. Does serverless have a delay on the first request?",
        segments: [
          {
            move: "answer",
            text: "Yes, sometimes. The first request after a quiet period can be slower,",
          },
          {
            move: "recommend",
            text: "so I'd test it with your real checkout traffic before we commit.",
          },
        ],
        keyPhrases: [
          {
            phrase: "sometimes",
            meaning: "A hedge: true in some cases, not all.",
            hedge: "hedge",
          },
          {
            phrase: "can be slower",
            meaning: "A hedge: possible, not guaranteed.",
            hedge: "hedge",
          },
          {
            phrase: "before we commit",
            meaning: "Before a decision is final.",
          },
        ],
      },
      {
        id: "r4",
        clientMessage: "How long would that test take, and what would it cost?",
        segments: [
          {
            move: "range",
            text: "I'd expect two to three weeks and roughly 10 to 15 thousand dollars, depending mainly on how many services we include and how much test data you can share.",
          },
        ],
        keyPhrases: [
          {
            phrase: "I'd expect",
            meaning: "A hedge for an estimate.",
            hedge: "hedge",
          },
          {
            phrase: "roughly",
            meaning: "About, not exact.",
            hedge: "hedge",
          },
          {
            phrase: "depending mainly on",
            meaning: "Names the main factors that move the number.",
          },
        ],
      },
      {
        id: "r5",
        clientMessage: "My CFO will ask why we shouldn't just keep the old system.",
        segments: [
          {
            move: "options",
            text: "Let's include the old system as a baseline option,",
          },
          {
            move: "reason",
            text: "so your CFO can see what change costs and what staying put costs.",
          },
        ],
        keyPhrases: [
          {
            phrase: "baseline option",
            meaning: "The current situation, used for comparison.",
          },
          {
            phrase: "staying put",
            meaning: "Not changing anything.",
          },
        ],
      },
      {
        id: "r6",
        clientMessage: "Okay. What should I bring to the decision meeting?",
        segments: [
          {
            move: "options",
            text: "I'd bring three options: the old system, serverless and containers,",
          },
          {
            move: "tradeoff",
            text: "with a short note on what each one makes easier and what it makes harder.",
          },
          {
            move: "next",
            text: "I'll draft the one-pager by Wednesday so you can review it first.",
          },
        ],
        keyPhrases: [
          {
            phrase: "I'd bring",
            meaning: "A polite, direct suggestion.",
          },
          {
            phrase: "what it makes harder",
            meaning: "The downside of each option.",
          },
          {
            phrase: "one-pager",
            meaning: "A one-page summary.",
          },
        ],
      },
    ],
  },
  {
    id: "scope",
    position: 10,
    title: "Handling scope and pushback",
    clientName: "Sana Iqbal",
    clientRole: "project sponsor at a bank",
    topic: "Handling scope and pushback",
    glossary: [
      {
        term: "Scope creep",
        meaning: "New requests that slowly grow a project beyond its plan.",
      },
      {
        term: "Change request",
        meaning: "A formal request to add or change work, with its cost and time.",
      },
      {
        term: "Encryption",
        meaning: "Scrambling data so only authorized people can read it.",
      },
      {
        term: "Audit",
        meaning: "An independent check that rules were followed.",
      },
    ],
    replies: [
      {
        id: "r1",
        clientMessage:
          "Can we add real-time fraud alerts to this release? The launch is in six weeks.",
        segments: [
          {
            move: "acknowledge",
            text: "I can see why real-time alerts matter at launch.",
          },
          {
            move: "boundary",
            text: "Adding them now would put the six-week date at risk, so I'd suggest not yet: we launch on time and add the alerts in the next release.",
          },
        ],
        keyPhrases: [
          {
            phrase: "I can see why",
            meaning: "Shows you understand their reason.",
          },
          {
            phrase: "put the six-week date at risk",
            meaning: "Explains the cost of saying yes.",
          },
          {
            phrase: "not yet",
            meaning: "A softer answer than a flat no.",
          },
        ],
      },
      {
        id: "r2",
        clientMessage: "The board expects alerts at launch.",
        segments: [
          {
            move: "acknowledge",
            text: "That's a fair point.",
          },
          {
            move: "isolate",
            text: "If the board could see a basic version of alerts at launch, would that settle the concern?",
          },
        ],
        keyPhrases: [
          {
            phrase: "That's a fair point",
            meaning: "Accepts the point without agreeing to the request.",
          },
          {
            phrase: "would that settle the concern",
            meaning: "Checks whether this is the real blocker.",
          },
        ],
      },
      {
        id: "r3",
        clientMessage:
          "Probably. Just notify the fraud team when a transfer is over ten thousand dollars.",
        segments: [
          {
            move: "options",
            text: "There are two ways to do that. A simple rule can be ready in two weeks, while full real-time scoring takes about three months.",
          },
          {
            move: "recommend",
            text: "I'd recommend the simple rule for launch,",
          },
          {
            move: "reason",
            text: "because it meets the board's requirement without moving the date.",
          },
        ],
        keyPhrases: [
          {
            phrase: "There are two ways",
            meaning: "Introduces your options.",
          },
          {
            phrase: "I'd recommend",
            meaning: "A polite, professional way to advise.",
            hedge: "hedge",
          },
          {
            phrase: "without moving the date",
            meaning: "Keeps the deadline.",
          },
        ],
      },
      {
        id: "r4",
        clientMessage: "But will the simple rule catch enough fraud?",
        segments: [
          {
            move: "answer",
            text: "It will catch the large transfers, but not smaller unusual patterns.",
          },
          {
            move: "follow",
            text: "I don't know yet how many cases fall below the limit, so I'll check last year's transactions and get back to you by Tuesday.",
          },
        ],
        keyPhrases: [
          {
            phrase: "but not",
            meaning: "Names a limit honestly.",
          },
          {
            phrase: "I don't know yet",
            meaning: "Admits a gap without guessing.",
          },
          {
            phrase: "get back to you",
            meaning: "Promises a follow-up.",
          },
        ],
      },
      {
        id: "r5",
        clientMessage: "I also need this to be secure. Our last vendor had a breach.",
        segments: [
          {
            move: "acknowledge",
            text: "That's understandable after what you went through.",
          },
          {
            move: "recommend",
            text: "I'd encrypt the data, limit access to named people and log every access,",
          },
          {
            move: "reason",
            text: "so you can show your auditors exactly who touched what.",
          },
        ],
        keyPhrases: [
          {
            phrase: "That's understandable",
            meaning: "Acknowledges the worry.",
          },
          {
            phrase: "limit access to named people",
            meaning: "A least-privilege idea in plain words.",
          },
          {
            phrase: "show your auditors",
            meaning: "Ties the reason to what they care about.",
          },
        ],
      },
      {
        id: "r6",
        clientMessage: "That helps. Can you confirm what we've agreed?",
        segments: [
          {
            move: "recap",
            text: "Here is where we landed: launch on time in six weeks with a simple alert rule, and smarter detection in the next release.",
          },
          {
            move: "next",
            text: "I'll send you the written plan tomorrow, and you'll take it to your board by Friday.",
          },
        ],
        keyPhrases: [
          {
            phrase: "Here is where we landed",
            meaning: "Opens a summary of what was agreed.",
          },
          {
            phrase: "written plan",
            meaning: "A document that records the decision.",
          },
          {
            phrase: "by Friday",
            meaning: "A clear deadline.",
          },
        ],
      },
      {
        id: "r7",
        clientMessage: "I think I've got it.",
        segments: [
          {
            move: "check",
            text: "To make sure I explained it clearly, how would you describe the plan to your board?",
          },
        ],
        keyPhrases: [
          {
            phrase: "To make sure I explained it clearly",
            meaning: "Puts the responsibility on you, not on them.",
          },
          {
            phrase: "how would you describe",
            meaning: "An open question, not yes or no.",
          },
        ],
      },
    ],
  },
  {
    id: "incident",
    position: 11,
    title: "Updating during an outage",
    clientName: "Dana Whitfield",
    clientRole: "head of support at an online store",
    topic: "Updating during an outage",
    glossary: [
      {
        term: "Incident",
        meaning: "An unplanned problem that disrupts a service.",
      },
      {
        term: "Root cause",
        meaning: "The underlying reason a problem happened.",
      },
      {
        term: "Rollback",
        meaning: "Undoing a change to return to the previous working state.",
      },
      {
        term: "Impact window",
        meaning: "The start and end time customers were affected.",
      },
    ],
    replies: [
      {
        id: "r1",
        clientMessage: "Checkout has been failing for twenty minutes. What is happening?",
        segments: [
          {
            move: "acknowledge",
            text: "I know this is hitting your customers hard.",
          },
          {
            move: "status",
            text: "Checkout has been failing since 2:10 p.m. for about a third of customers, and we're still investigating the cause.",
          },
          {
            move: "next",
            text: "I'll send the next update at 2:45 p.m., even if nothing has changed.",
          },
        ],
        keyPhrases: [
          {
            phrase: "hitting your customers hard",
            meaning: "Shows you understand the impact.",
          },
          {
            phrase: "still investigating",
            meaning: "States the status without guessing.",
          },
          {
            phrase: "even if nothing has changed",
            meaning: "Keeps a regular update rhythm.",
          },
        ],
      },
      {
        id: "r2",
        clientMessage: "Can I tell customers it's a payment provider problem?",
        segments: [
          {
            move: "answer",
            text: "Not yet. We haven't confirmed the cause,",
          },
          {
            move: "reason",
            text: "and naming the wrong one could mislead customers.",
          },
          {
            move: "recommend",
            text: "I'd tell them checkout is having issues, we're working on it, and the next update is at 2:45.",
          },
        ],
        keyPhrases: [
          {
            phrase: "Not yet",
            meaning: "A clear, short answer.",
          },
          {
            phrase: "haven't confirmed",
            meaning: "Separates facts from guesses.",
          },
          {
            phrase: "could mislead",
            meaning: "A hedge: a possible risk, not a certain one.",
            hedge: "hedge",
          },
        ],
      },
      {
        id: "r3",
        clientMessage: "Is there anything my team can do in the meantime?",
        segments: [
          {
            move: "answer",
            text: "Yes. Customers can still browse and add items to their carts,",
          },
          {
            move: "recommend",
            text: "so please suggest they try again in an hour, and ask anyone who sees a charge without an order confirmation to contact support.",
          },
        ],
        keyPhrases: [
          {
            phrase: "try again in an hour",
            meaning: "A simple workaround for customers.",
          },
          {
            phrase: "contact support",
            meaning: "Sends them to your team.",
          },
        ],
      },
      {
        id: "r4",
        clientMessage: "When will it be fixed?",
        segments: [
          {
            move: "follow",
            text: "I don't have a reliable time yet, and I won't guess. I'll update you at 2:45 p.m. with what we've learned.",
          },
        ],
        keyPhrases: [
          {
            phrase: "I don't have a reliable time yet",
            meaning: "Admits you don't know the time.",
          },
          {
            phrase: "I won't guess",
            meaning: "Protects trust.",
          },
          {
            phrase: "with what we've learned",
            meaning: "Promises useful content, not just a time.",
          },
        ],
      },
      {
        id: "r5",
        clientMessage: "It's 2:45. What do you have?",
        segments: [
          {
            move: "status",
            text: "Checkout was affected from 2:10 to 2:40 p.m. The cause was a database setting changed in today's release, and we've rolled it back.",
          },
          {
            move: "recommend",
            text: "Please tell customers it's working again, and I'll keep watching it for the next hour.",
          },
          {
            move: "next",
            text: "You'll get a written summary tomorrow morning.",
          },
        ],
        keyPhrases: [
          {
            phrase: "was affected from",
            meaning: "States the impact window.",
          },
          {
            phrase: "rolled it back",
            meaning: "Undid the change to return to the working state.",
          },
          {
            phrase: "written summary",
            meaning: "A formal write-up after the incident.",
          },
        ],
      },
    ],
  },
  {
    id: "executive",
    position: 12,
    title: "Explaining disaster recovery",
    clientName: "Margaret Okoye",
    clientRole: "CEO of a furniture manufacturer",
    topic: "Explaining disaster recovery",
    glossary: [
      {
        term: "Disaster recovery",
        meaning: "A plan for getting systems working again after a serious failure.",
      },
      {
        term: "Backup",
        meaning: "A spare copy of data.",
      },
      {
        term: "Recovery time",
        meaning: "How long it takes to be working again.",
      },
      {
        term: "Downtime",
        meaning: "Time when a system is not available.",
      },
    ],
    replies: [
      {
        id: "r1",
        clientMessage:
          "My IT manager says we need a disaster recovery plan. Honestly, I don't know what that means.",
        segments: [
          {
            move: "simple",
            text: "It's a plan for getting your systems working again after something serious goes wrong, like a fire, a power failure or a cyberattack.",
          },
          {
            move: "ask",
            text: "Which systems would hurt the most if they stopped?",
          },
        ],
        keyPhrases: [
          {
            phrase: "getting your systems working again",
            meaning: "A plain definition.",
          },
          {
            phrase: "hurt the most",
            meaning: "Asks about the biggest impact.",
          },
        ],
      },
      {
        id: "r2",
        clientMessage: "Orders and the warehouse system. If they stop, we can't ship.",
        segments: [
          {
            move: "restate",
            text: "So orders and the warehouse system are the two you can't be without.",
          },
          {
            move: "analogy",
            text: "A backup is a spare copy of your data, like a spare house key. Recovery is how quickly you can get back inside and working.",
          },
        ],
        keyPhrases: [
          {
            phrase: "can't be without",
            meaning: "Cannot manage without.",
          },
          {
            phrase: "like a spare house key",
            meaning: "An analogy: a familiar object explains a new idea.",
          },
        ],
      },
      {
        id: "r3",
        clientMessage: "How fast do I need to get back inside?",
        segments: [
          {
            move: "answer",
            text: "That depends on what waiting costs you,",
          },
          {
            move: "impact",
            text: "so what would one hour without the warehouse system cost you in late shipments?",
          },
        ],
        keyPhrases: [
          {
            phrase: "That depends on",
            meaning: "A hedge: the answer is not fixed.",
            hedge: "hedge",
          },
          {
            phrase: "what waiting costs you",
            meaning: "Frames the decision as a cost.",
          },
        ],
      },
      {
        id: "r4",
        clientMessage:
          "About five thousand dollars an hour, and we'd start losing customers after four hours.",
        segments: [
          {
            move: "recommend",
            text: "Then I'd aim to be back within two hours,",
          },
          {
            move: "reason",
            text: "because that keeps the cost under ten thousand dollars and well before customers start leaving.",
          },
          {
            move: "tradeoff",
            text: "A faster recovery is possible, but it costs more each month, so we'd weigh the two.",
          },
        ],
        keyPhrases: [
          {
            phrase: "I'd aim to",
            meaning: "A hedge for a target.",
            hedge: "hedge",
          },
          {
            phrase: "well before",
            meaning: "Long before.",
          },
          {
            phrase: "we'd weigh the two",
            meaning: "Invites a joint decision.",
          },
        ],
      },
      {
        id: "r5",
        clientMessage: "So what would you actually do?",
        segments: [
          {
            move: "answer",
            text: "My recommendation is a recovery plan with a two-hour target.",
          },
          {
            move: "reason",
            text: "This matters because it protects your shipping.",
          },
          {
            move: "example",
            text: "For example, if the warehouse system failed on a Monday morning, we'd switch to the backup copy and you'd be shipping again before lunch.",
          },
          {
            move: "recap",
            text: "So, in short, we keep a second copy of your key systems and practice switching to it.",
          },
        ],
        keyPhrases: [
          {
            phrase: "My recommendation is",
            meaning: "Puts the point first.",
          },
          {
            phrase: "This matters because",
            meaning: "Introduces the reason.",
          },
          {
            phrase: "For example",
            meaning: "Introduces one concrete case.",
          },
          {
            phrase: "So, in short",
            meaning: "Closes by repeating the point.",
          },
        ],
      },
      {
        id: "r6",
        clientMessage: "That makes sense.",
        segments: [
          {
            move: "check",
            text: "To be sure I explained it clearly, how would you describe the plan to your IT manager?",
          },
          {
            move: "next",
            text: "After that, I'll send a one-page summary you can share with them by Thursday.",
          },
        ],
        keyPhrases: [
          {
            phrase: "To be sure I explained it clearly",
            meaning: "Puts the responsibility for clarity on you.",
          },
          {
            phrase: "one-page summary",
            meaning: "A short written recap.",
          },
        ],
      },
    ],
  },
];
