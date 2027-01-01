// Reconciliation of BeeFit's 84 original starter foods with USDA FoodData Central.
// Starter foods keep their id, name, category and units. A verified entry copies the nutrition of one
// catalog food (per 100 g) and, where a USDA household measure exists for the starter's count or volume
// unit, that measure as a gram weight. Nothing here is estimated: the build resolves every description and
// measure label against the downloaded USDA files and fails on any miss.
//
// VERIFIED: [starterId, [dataset, USDA description of a catalog food], note, weights]
//   weights: [unit, dataset, USDA description the measure comes from, exact measure text as printed by USDA]
//   A measure from a second record is used only for the same food (e.g. SR "Garlic, raw" for 1 clove).
export const VERIFIED = [
  // ---- Proteins
  ['chicken-breast', ['ff', 'Chicken, breast, boneless, skinless, raw'], '', []],
  ['chicken-thigh', ['ff', 'Chicken, thigh, boneless, skinless, raw'], '', []],
  ['beef-sirloin', ['ff', 'Beef, top sirloin steak, raw'], '', []],
  ['shrimp', ['ff', 'Crustaceans, shrimp, farm raised, raw'], '', []],
  ['pork-chop', ['sr', 'Pork, fresh, loin, center loin (chops), bone-in, separable lean and fat, raw'], '', []],
  ['bacon', ['sr', 'Pork, cured, bacon, unprepared'], 'Raw, unprepared bacon.', [['slice', 'sr', 'Pork, cured, bacon, unprepared', '1 slice raw']]],
  // ---- Vegetables
  ['onion', ['ff', 'Onions, yellow, raw'], 'Yellow onion.', [['piece', 'ff', 'Onions, yellow, raw', '1 Onion Edible']]],
  ['garlic', ['ff', 'Garlic, raw'], '', [['clove', 'sr', 'Garlic, raw', '1 clove']]],
  ['broccoli', ['ff', 'Broccoli, raw'], '', []],
  ['carrot', ['ff', 'Carrots, mature, raw'], '', []],
  ['spinach', ['ff', 'Spinach, mature'], '', []],
  ['tomato', ['sr', 'Tomatoes, red, ripe, raw, year round average'], '', []],
  ['lettuce', ['ff', 'Lettuce, romaine, green, raw'], '', [['piece', 'sr', 'Lettuce, cos or romaine, raw', '1 head']]],
  ['zucchini', ['ff', 'Squash, summer, green, zucchini, includes skin, raw'], '', []],
  ['sweet-potato', ['ff', 'Sweet potatoes, orange flesh, without skin, raw'], 'Peeled.', []],
  ['cucumber', ['ff', 'Cucumber, with peel, raw'], '', [['piece', 'sr', 'Cucumber, with peel, raw', '1 cucumber (8-1/4")']]],
  ['mushrooms', ['ff', 'Mushrooms, white button'], '', []],
  ['asparagus', ['ff', 'Asparagus, green, raw'], '', []],
  ['avocado', ['ff', 'Avocado, Hass, peeled, raw'], 'Hass; 1 piece is one California (Hass) fruit without skin and seed.', [['piece', 'sr', 'Avocados, raw, California', '1 fruit, without skin and seed']]],
  ['ginger', ['sr', 'Ginger root, raw'], '', []],
  ['green-onion', ['sr', 'Onions, spring or scallions (includes tops and bulb), raw'], '', []],
  ['cilantro', ['sr', 'Coriander (cilantro) leaves, raw'], '', []],
  // ---- Fruits
  ['banana', ['ff', 'Bananas, ripe and slightly ripe, raw'], '', [['piece', 'ff', 'Bananas, ripe and slightly ripe, raw', '1 Banana Peeled']]],
  ['lemon', ['sr', 'Lemons, raw, without peel'], '', []],
  ['lime', ['sr', 'Limes, raw'], '', [['piece', 'sr', 'Limes, raw', '1 fruit (2" dia)']]],
  ['orange', ['ff', 'Oranges, raw, navels'], 'Navel orange.', [['piece', 'ff', 'Oranges, raw, navels', '1 each  2-7/8" dia']]],
  // ---- Grains (all dry, uncooked)
  ['white-rice', ['ff', 'Rice, white, long grain, unenriched, raw'], 'Dry, uncooked.', []],
  ['brown-rice', ['ff', 'Rice, brown, long grain, unenriched, raw'], 'Dry, uncooked.', []],
  ['spaghetti', ['ff', 'Pasta, dry, enriched, spaghetti'], 'Dry, uncooked.', []],
  ['penne', ['sr', 'Pasta, dry, enriched'], 'Dry, uncooked.', []],
  ['tortillas', ['ff', 'Tortilla, wheat flour, shelf stable'], '', []],
  ['rolled-oats', ['ff', 'Oats, whole grain, rolled, old fashioned'], 'Dry.', []],
  ['quinoa', ['sr', 'Quinoa, uncooked'], 'Dry, uncooked.', []],
  ['noodles', ['sr', 'Noodles, egg, dry, enriched'], 'Dry, uncooked.', []],
  // ---- Dairy
  ['eggs', ['ff', 'Eggs, Grade A, Large, egg whole'], 'Large egg.', [['piece', 'ff', 'Eggs, Grade A, Large, egg whole', '1 egg whole without shell']]],
  ['cheddar', ['ff', 'Cheese, cheddar'], '', [['slice', 'ff', 'Cheese, cheddar', '1 slice']]],
  ['sour-cream', ['ff', 'Cream, sour, full fat'], 'Full fat.', [['tbsp', 'sr', 'Cream, sour, cultured', '1 tbsp']]],
  // ---- Legumes
  ['black-beans', ['ff', 'Beans, black, canned, sodium added, drained and rinsed'], 'Drained and rinsed.', []],
  ['chickpeas', ['ff', 'Chickpeas (garbanzo beans, bengal gram), canned, sodium added, drained and rinsed'], 'Drained and rinsed.',
    [['can', 'sr', 'Chickpeas (garbanzo beans, bengal gram), mature seeds, canned, drained, rinsed in tap water', '1 can drained, rinsed']]],
  ['lentils', ['sr', 'Lentils, pink or red, raw'], 'Dry, uncooked.', [['cup', 'sr', 'Lentils, pink or red, raw', '1 cup']]],
  ['kidney-beans', ['sr', 'Beans, kidney, red, mature seeds, canned, drained solids'], 'Drained.',
    [['can', 'sr', 'Beans, kidney, red, mature seeds, canned, drained solids', '1 can drained solids']]],
  ['peanut-butter', ['ff', 'Peanut butter, creamy'], 'Creamy.', [['tbsp', 'sr', "Peanut butter, smooth style, with salt (Includes foods for USDA's Food Distribution Program)", '2 tbsp']]],
  // ---- Pantry
  ['olive-oil', ['sr', 'Oil, olive, salad or cooking'], '', [['tsp', 'sr', 'Oil, olive, salad or cooking', '1 tsp'], ['tbsp', 'sr', 'Oil, olive, salad or cooking', '1 tablespoon']]],
  ['vegetable-oil', ['sr', 'Oil, canola'], 'Canola; vegetable oils share the same macros.', [['tsp', 'sr', 'Oil, canola', '1 tsp'], ['tbsp', 'sr', 'Oil, canola', '1 tbsp']]],
  ['salt', ['sr', 'Salt, table'], 'A pinch has no USDA weight; use tsp for a known amount.', [['tsp', 'sr', 'Salt, table', '1 tsp']]],
  ['black-pepper', ['sr', 'Spices, pepper, black'], 'A pinch has no USDA weight; use tsp for a known amount.', [['tsp', 'sr', 'Spices, pepper, black', '1 tsp, ground']]],
  ['soy-sauce', ['sr', 'Soy sauce made from soy and wheat (shoyu)'], '', [['tsp', 'sr', 'Soy sauce made from soy and wheat (shoyu)', '1 tsp'], ['tbsp', 'sr', 'Soy sauce made from soy and wheat (shoyu)', '1 tbsp']]],
  ['honey', ['sr', 'Honey'], '', [['tbsp', 'sr', 'Honey', '1 tbsp']]],
  ['cumin', ['sr', 'Spices, cumin seed'], 'USDA gives a teaspoon weight only for whole seed, so ground cumin by the teaspoon stays unknown.', []],
  ['chili-powder', ['sr', 'Spices, chili powder'], '', [['tsp', 'sr', 'Spices, chili powder', '1 tsp']]],
  ['paprika', ['sr', 'Spices, paprika'], '', [['tsp', 'sr', 'Spices, paprika', '1 tsp']]],
  ['oregano', ['sr', 'Spices, oregano, dried'], 'Dried leaves.', [['tsp', 'sr', 'Spices, oregano, dried', '1 tsp, leaves']]],
  ['salsa', ['ff', 'Sauce, salsa, ready-to-serve'], '', [['tbsp', 'ff', 'Sauce, salsa, ready-to-serve', '2 tablespoon']]],
  ['cinnamon', ['sr', 'Spices, cinnamon, ground'], '', [['tsp', 'sr', 'Spices, cinnamon, ground', '1 tsp']]],
  ['maple-syrup', ['sr', 'Syrups, maple'], '', [['tbsp', 'sr', 'Syrups, maple', '1 tbsp']]],
  ['sesame-oil', ['sr', 'Oil, sesame, salad or cooking'], '', [['tsp', 'sr', 'Oil, sesame, salad or cooking', '1 tsp']]],
  ['cornstarch', ['sr', 'Cornstarch'], '', [['cup', 'sr', 'Cornstarch', '1 cup']]],
  ['mayonnaise', ['sr', 'Salad dressing, mayonnaise, regular'], '', [['tbsp', 'sr', 'Salad dressing, mayonnaise, regular', '1 tbsp']]],
  // ---- Frozen
  ['frozen-peas', ['sr', "Peas, green, frozen, unprepared (Includes foods for USDA's Food Distribution Program)"], 'Frozen, unprepared.', []],
  ['frozen-corn', ['sr', "Corn, sweet, yellow, frozen, kernels cut off cob, unprepared (Includes foods for USDA's Food Distribution Program)"], 'Frozen, unprepared.', []],
  // ---- Snacks
  ['almonds', ['ff', 'Nuts, almonds, whole, raw'], '', []],
  ['hummus', ['ff', 'Hummus, commercial'], '', [['tbsp', 'ff', 'Hummus, commercial', '2 tablespoon']]],
];

// Needs a decision before anything is applied: the starter name covers foods with materially different values,
// or a count unit has several USDA sizes. Options are catalog foods; nothing here is applied automatically.
export const REVIEW = [
  ['ground-beef', 'Fat level not stated', ['Ground beef 80% lean', 'Ground beef 90% lean']],
  ['salmon', 'Farmed and wild differ by about 60 kcal per 100 g', ['Salmon, Atlantic farmed', 'Salmon, sockeye wild']],
  ['white-fish', 'Species and origin not stated (Atlantic cod 82 kcal vs Pacific 69 kcal per 100 g)', ['Cod, Atlantic', 'Tilapia', 'Haddock', 'Pollock, Alaska']],
  ['tofu', 'Firm tofu varies widely by brand and coagulant', ['Tofu, firm']],
  ['turkey-slices', 'Deli products differ; no USDA slice weight for the catalog record', ['Turkey breast, deli slices']],
  ['bell-pepper', 'Colour not stated (red and green differ)', ['Red bell pepper', 'Green bell pepper']],
  ['potato', 'Variety and peeling not stated', ['Russet potato, peeled', 'Red potato, peeled']],
  ['apple', 'Variety not stated', ['Apple, Gala', 'Apple, Granny Smith']],
  ['berries', '"Mixed berries" has no single USDA record', ['Strawberries', 'Blueberries', 'Raspberries', 'Blackberries']],
  ['bread', 'Type not stated; no slice weight in the catalog records', ['White bread', 'Whole-wheat bread']],
  ['milk', 'Fat level not stated', ['Milk, whole', 'Milk, 2%', 'Milk, skim']],
  ['butter', 'Salted and unsalted differ greatly in sodium', ['Butter, salted']],
  ['parmesan', 'Grated and block differ', ['Parmesan, grated']],
  ['greek-yogurt', 'Fat level not stated', ['Greek yogurt, plain, nonfat', 'Greek yogurt, plain, whole milk']],
  ['mozzarella', 'Type not stated', ['Mozzarella, part-skim']],
  ['tomato-sauce', 'Passata is tomato purée; salt content not stated', ['Tomato sauce, canned', 'Crushed tomatoes, canned']],
  ['chicken-stock', 'Home-made stock and canned broth differ greatly in sodium', []],
  ['frozen-veg-mix', 'Stir-fry mixes vary; USDA "mixed vegetables" is corn, peas, carrots and beans', []],
  ['frozen-berries', 'Berry type not stated', ['Strawberries', 'Blueberries', 'Raspberries']],
  ['granola', 'Granola varies widely by brand', []],
  ['dark-chocolate', 'Cocoa percentage not stated', ['Dark chocolate 70–85%']],
  ['crackers', 'Type not stated; "pack" has no weight', []],
];

// Count units with several USDA sizes (or none): nutrition is applied per gram, the unit stays unconverted until chosen.
export const UNIT_REVIEW = [
  ['carrot', 'piece', 'USDA sizes: small 50 g, medium 61 g, large 72 g'],
  ['tomato', 'piece', 'USDA sizes: Italian 62 g, medium 123 g, large 182 g'],
  ['zucchini', 'piece', 'USDA sizes: small 118 g, medium 196 g, large 323 g'],
  ['sweet-potato', 'piece', 'USDA gives only a 5-inch unpeeled sweet potato (130 g); the starter is peeled'],
  ['green-onion', 'piece', 'USDA sizes: small 5 g, medium 15 g, large 25 g'],
  ['lemon', 'piece', 'USDA sizes: 58 g and 84 g fruit'],
  ['tortillas', 'piece', 'USDA sizes: 6-inch 32 g, 8-inch 49 g, 10-inch 72 g, 12-inch 117 g'],
  ['black-beans', 'can', 'No USDA can weight for drained black beans'],
  ['cilantro', 'pack', 'No USDA pack weight'],
  ['cumin', 'tsp', 'USDA teaspoon weight is for whole seed only'],
  ['salt', 'pinch', 'No USDA pinch weight (USDA has a dash, 0.4 g)'],
  ['black-pepper', 'pinch', 'No USDA pinch weight (USDA has a dash, 0.1 g)'],
];
