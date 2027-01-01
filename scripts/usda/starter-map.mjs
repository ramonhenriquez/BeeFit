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
  ['carrot', ['ff', 'Carrots, mature, raw'], 'Raw. 1 piece = 1 medium carrot (61 g, USDA).', [['piece', 'sr', 'Carrots, raw', '1 medium']]],
  ['spinach', ['ff', 'Spinach, mature'], '', []],
  ['tomato', ['sr', 'Tomatoes, red, ripe, raw, year round average'], 'Red, ripe, raw. 1 piece = 1 medium tomato, 2-3/5" across (123 g, USDA).',
    [['piece', 'sr', 'Tomatoes, red, ripe, raw, year round average', '1 medium whole (2-3/5" dia)']]],
  ['lettuce', ['ff', 'Lettuce, romaine, green, raw'], '', [['piece', 'sr', 'Lettuce, cos or romaine, raw', '1 head']]],
  ['zucchini', ['ff', 'Squash, summer, green, zucchini, includes skin, raw'], 'With skin, raw. 1 piece = 1 medium zucchini (196 g, USDA).',
    [['piece', 'sr', 'Squash, summer, zucchini, includes skin, raw', '1 medium']]],
  ['sweet-potato', ['ff', 'Sweet potatoes, orange flesh, without skin, raw'], 'Peeled.', []],
  ['cucumber', ['ff', 'Cucumber, with peel, raw'], '', [['piece', 'sr', 'Cucumber, with peel, raw', '1 cucumber (8-1/4")']]],
  ['mushrooms', ['ff', 'Mushrooms, white button'], '', []],
  ['asparagus', ['ff', 'Asparagus, green, raw'], '', []],
  ['avocado', ['ff', 'Avocado, Hass, peeled, raw'], 'Hass; 1 piece is one California (Hass) fruit without skin and seed.', [['piece', 'sr', 'Avocados, raw, California', '1 fruit, without skin and seed']]],
  ['ginger', ['sr', 'Ginger root, raw'], '', []],
  ['green-onion', ['sr', 'Onions, spring or scallions (includes tops and bulb), raw'], 'Tops and bulb, raw. 1 piece = 1 medium green onion, 4-1/8" long (15 g, USDA).',
    [['piece', 'sr', 'Onions, spring or scallions (includes tops and bulb), raw', '1 medium (4-1/8" long)']]],
  ['cilantro', ['sr', 'Coriander (cilantro) leaves, raw'], '', []],
  // ---- Fruits
  ['banana', ['ff', 'Bananas, ripe and slightly ripe, raw'], '', [['piece', 'ff', 'Bananas, ripe and slightly ripe, raw', '1 Banana Peeled']]],
  ['lemon', ['sr', 'Lemons, raw, without peel'], 'Peeled, raw. 1 piece = 1 lemon, 2-3/8" across (84 g, USDA).',
    [['piece', 'sr', 'Lemons, raw, without peel', '1 fruit (2-3/8" dia)']]],
  ['lime', ['sr', 'Limes, raw'], '', [['piece', 'sr', 'Limes, raw', '1 fruit (2" dia)']]],
  ['orange', ['ff', 'Oranges, raw, navels'], 'Navel orange.', [['piece', 'ff', 'Oranges, raw, navels', '1 each  2-7/8" dia']]],
  // ---- Grains (all dry, uncooked)
  ['white-rice', ['ff', 'Rice, white, long grain, unenriched, raw'], 'Dry, uncooked.', []],
  ['brown-rice', ['ff', 'Rice, brown, long grain, unenriched, raw'], 'Dry, uncooked.', []],
  ['spaghetti', ['ff', 'Pasta, dry, enriched, spaghetti'], 'Dry, uncooked.', []],
  ['penne', ['sr', 'Pasta, dry, enriched'], 'Dry, uncooked.', []],
  ['tortillas', ['ff', 'Tortilla, wheat flour, shelf stable'], 'Shelf-stable wheat flour tortilla. 1 piece = 1 tortilla (49 g, USDA; the 7-8" size in its flour tortilla records).',
    [['piece', 'sr', 'Tortillas, ready-to-bake or -fry, flour, shelf stable', '1 tortilla']]],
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
  // ---- Variety chosen by the owner (2027-01-01); the note states what the values represent.
  ['ground-beef', ['ff', 'Beef, ground, 90% lean meat / 10% fat, raw'], 'Values are for 90% lean / 10% fat ground beef, raw.', []],
  ['salmon', ['ff', 'Fish, salmon, Atlantic, farm raised, raw'], 'Values are for farm-raised Atlantic salmon, raw.', []],
  ['tofu', ['sr', 'Tofu, raw, firm, prepared with calcium sulfate'], 'Values are for firm tofu made with calcium sulfate, raw.', []],
  ['turkey-slices', ['ff', 'Lunchmeat, turkey, oven roasted, sliced'], 'Values are for oven-roasted sliced turkey lunchmeat. USDA gives no slice weight, so slices count only when logged in grams.', []],
  ['bell-pepper', ['ff', 'Peppers, bell, red, raw'], 'Values are for red bell pepper, raw. USDA peppers range from 74 to 164 g, so a piece counts only when logged in grams.', []],
  ['potato', ['ff', 'Potatoes, russet, without skin, raw'], 'Values are for russet potatoes, peeled, raw.', []],
  ['apple', ['ff', 'Apples, gala, with skin, raw'], 'Values are for Gala apples with skin, raw. USDA apples range in size, so a piece counts only when logged in grams.', []],
  ['bread', ['ff', 'Bread, 100% whole wheat, commercial'], 'Values are for 100% whole-wheat sliced bread. Slices count only when logged in grams.', []],
  ['milk', ['ff', 'Milk, reduced fat, fluid, 2% milkfat, with added vitamin A and vitamin D'], 'Values are for 2% reduced-fat milk (1 cup = 245 g, USDA).', []],
  ['butter', ['sr', 'Butter, salted'], 'Values are for salted butter.', [['tbsp', 'sr', 'Butter, salted', '1 tbsp']]],
  ['parmesan', ['ff', 'Cheese, parmesan, grated'], 'Values are for grated parmesan.', []],
  ['greek-yogurt', ['ff', 'Yogurt, Greek, plain, nonfat'], 'Values are for plain nonfat Greek yogurt.', []],
  ['mozzarella', ['ff', 'Cheese, mozzarella, low moisture, part-skim'], 'Values are for low-moisture part-skim mozzarella.', []],
  ['dark-chocolate', ['sr', 'Chocolate, dark, 70-85% cacao solids'], 'Values are for dark chocolate with 70-85% cacao.', []],
];

// Needs a decision before anything is applied: the starter name covers foods with materially different values,
// or a count unit has several USDA sizes. Options are catalog foods; nothing here is applied automatically.
export const REVIEW = [
  ['white-fish', 'The starter is named "White fish (cod)", so the approved tilapia values would not match its name; Atlantic cod is in USDA', ['Cod, Atlantic', 'Tilapia']],
  ['berries', '"Mixed berries" has no single USDA record', ['Strawberries', 'Blueberries', 'Raspberries', 'Blackberries']],
  ['frozen-berries', 'Berry type not stated', ['Strawberries', 'Blueberries', 'Raspberries']],
  ['tomato-sauce', 'Passata is tomato purée; salt content not stated', ['Tomato sauce, canned', 'Crushed tomatoes, canned']],
  ['chicken-stock', 'Home-made stock and canned broth differ greatly in sodium', []],
  ['frozen-veg-mix', 'Stir-fry mixes vary; USDA "mixed vegetables" is corn, peas, carrots and beans', []],
  ['granola', 'Granola varies widely by brand', []],
  ['crackers', 'Type not stated; "pack" has no weight', []],
];

// Count units with several USDA sizes (or none): nutrition is applied per gram, the unit stays unconverted until chosen.
export const UNIT_REVIEW = [
  ['bell-pepper', 'piece', 'USDA sizes: small 74 g, medium 119 g, large 164 g'],
  ['apple', 'piece', 'USDA sizes: 101 g to 223 g'],
  ['bread', 'slice', 'Not approved; USDA SR whole-wheat bread gives 1 slice = 32 g'],
  ['turkey-slices', 'slice', 'No USDA slice weight'],
  ['sweet-potato', 'piece', 'USDA gives only a 5-inch unpeeled sweet potato (130 g); the starter is peeled'],
  ['black-beans', 'can', 'No USDA can weight for drained black beans'],
  ['cilantro', 'pack', 'No USDA pack weight'],
  ['cumin', 'tsp', 'USDA teaspoon weight is for whole seed only'],
  ['salt', 'pinch', 'No USDA pinch weight (USDA has a dash, 0.4 g)'],
  ['black-pepper', 'pinch', 'No USDA pinch weight (USDA has a dash, 0.1 g)'],
];
