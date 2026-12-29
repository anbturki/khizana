import type { ExamplePage } from "./example-types";

export const LIFE_HOME_PAGES: readonly ExamplePage[] = [
  {
    key: "recipes",
    title: "Recipes",
    body: () => `Things I cook often enough to want written down.`,
  },
  {
    key: "shakshuka",
    title: "Shakshuka",
    parent: "recipes",
    body: () => `Serves 2. About 30 minutes.

## Ingredients

- 2 tbsp olive oil
- 1 onion, sliced
- 1 red pepper, sliced
- 3 garlic cloves, chopped
- 1 tsp cumin, 1 tsp paprika, a pinch of chilli flakes
- 1 tin (400 g) chopped tomatoes
- 4 eggs
- Salt, pepper, fresh coriander, feta to finish

## Steps

1. Soften the onion and pepper in the oil over medium heat, about 8 minutes.
2. Add the garlic and spices; cook for one minute until fragrant.
3. Add the tomatoes, season, and simmer for 10 minutes until thick.
4. Make four wells and crack an egg into each.
5. Cover and cook on low for 6 to 8 minutes, until the whites are set.
6. Finish with coriander and crumbled feta. Serve with warm bread.

> [!NOTE] Let the sauce get properly thick before adding the eggs, or they spread and overcook.`,
  },
  {
    key: "lentil-soup",
    title: "Red lentil soup",
    parent: "recipes",
    body: () => `Serves 4. Freezes well.

## Ingredients

- 250 g red lentils, rinsed
- 1 onion and 1 carrot, diced
- 2 garlic cloves
- 1 tsp cumin, 1 tsp turmeric
- 1.2 litres vegetable stock
- Juice of 1 lemon

## Steps

1. Fry the onion and carrot until soft.
2. Add garlic and spices for a minute.
3. Add lentils and stock; simmer for 20 minutes.
4. Blend until smooth, then add the lemon juice and season.`,
  },
  {
    key: "travel",
    title: "Travel",
    body: () => `Trips planned and taken.`,
  },
  {
    key: "packing",
    title: "Packing checklist",
    parent: "travel",
    body: () => `The list I start from for any trip longer than three days.

## Documents

- [ ] Passport, valid for six months after return
- [ ] Printed copy of bookings
- [ ] Travel insurance details
- [ ] Two bank cards, kept in different bags

## Clothes

- [ ] One outfit per day, up to five, then laundry
- [ ] Rain jacket
- [ ] Walking shoes, already worn in

## Electronics

- [ ] Phone charger and power bank
- [ ] Plug adapter
- [ ] Headphones

## Last thing before leaving

- [ ] Fridge emptied, bins out
- [ ] Plants watered
- [ ] Windows closed`,
  },
  {
    key: "portugal",
    title: "Portugal by train",
    parent: "travel",
    body: (
      mention,
    ) => `Seven days, Lisbon and Porto, one bag each. Pack from the ${mention("packing")}.

## Day 1: Arrive in Lisbon

- [ ] Transit card for the metro and trams
- [ ] Check in, then a short walk by the river
- [ ] Early night

## Days 2 and 3: Lisbon

The old town early, before the crowds. A museum if it rains.

## Day 4: Train to Porto

About three hours. Afternoon free.

## Days 5 and 6: Porto

| When | What |
| --- | --- |
| Morning | Market and the bridge |
| Afternoon | Bookshops, then the coast by tram |

## Day 7: Home

> [!NOTE] Book the train seats two weeks ahead.`,
  },
  {
    key: "home",
    title: "Home",
    body: () => `The apartment, bills and everything that keeps the house running.`,
  },
  {
    key: "maintenance",
    title: "Apartment maintenance",
    parent: "home",
    body: () => `## Monthly

- [x] Clean the dishwasher filter
- [x] Run the washing machine cleaning cycle
- [ ] Wipe the fridge seals
- [x] Test the smoke alarms

## Seasonal

- [x] Service the air conditioning before summer
- [ ] Clean the balcony drains before the rains
- [ ] Check window seals for drafts
- [x] Descale the kettle and shower heads

## Yearly

- [ ] Repaint the bathroom ceiling
- [x] Renew home insurance
- [ ] Deep clean the oven
- [ ] Check the water heater pressure valve
- [x] Replace the water filter cartridge

## Repairs to book

- [ ] Kitchen tap drips when closed
- [ ] Bedroom door sticks in humid weather
- [x] Loose hinge on the wardrobe`,
  },
  {
    key: "groceries",
    title: "Groceries",
    parent: "home",
    body: () => `Eggs, tomatoes, feta, coriander, red lentils, lemons, coffee.`,
  },
  {
    key: "old-gym",
    title: "Old gym routine",
    archived: true,
    body: () => `Replaced by the running plan.

- Monday: chest and triceps
- Wednesday: back and biceps
- Friday: legs`,
  },
];
