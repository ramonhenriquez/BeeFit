# Importing restaurant foods

Settings → **Import restaurant foods** adds restaurant nutrition you have collected to your own foods.
The file is read on your device only: nothing is uploaded or published, and the foods are kept in your
saved data and in backups like any other food. Imported foods behave like the built-in restaurant
library: search, favorites, recent foods, ½ / 1 / 2 serving logging, and they never reach recipes,
the pantry or the grocery list.

## Format

CSV (first row names the columns) or JSON (a list of objects, or `{ "items": [...] }`) with these fields.
Column names are not case-sensitive; spaces and dashes count as `_`.

| Field | Required | Also accepted as | Notes |
|---|---|---|---|
| `restaurant` | yes | `chain`, `brand` | A library chain name (e.g. McDonald's, mcdonalds) files the item under that chain. |
| `item` | yes | `menu_item`, `name` | |
| `variant` | no | `size` | Appended to the name: "Burrito bowl, chicken". |
| `serving` | yes | `serving_size`, `serving_description` | What 1 serving is, e.g. `1 bowl (510 g)`, `Grande 16 fl oz`. |
| `calories` | yes | `kcal` | Per 1 serving. |
| `protein`, `carbs`, `fat` | no | `carbohydrates`, `total_fat`, `_g` suffix | Grams per serving. |
| `fiber`, `sugar`, `saturated_fat`, `sodium`, `cholesterol` | no | `sugars`, `sat_fat`, `sodium_mg`, `cholesterol_mg` | g, or mg for sodium and cholesterol. |
| `source_url` | no | `source`, `url` | Shown in the food's notes. |
| `retrieved` | no | `date`, `source_date` | `YYYY-MM-DD` or `YYYY-MM`. |

Numbers must be plain numbers (a trailing `g`, `mg` or `kcal` is allowed). A blank, `<1`, `-` or
`unknown` is stored as unknown, never as 0. Rows with a missing or invalid required value are
skipped and listed after the import. An item whose restaurant + item + variant (or name) already
exists in your foods, or appears twice in the file, is skipped as a duplicate: existing foods are
never changed, so importing the same file twice is safe. Up to 5000 rows per file.

```csv
restaurant,item,variant,serving,calories,protein,carbs,fat,fiber,sugar,sodium_mg,source_url,retrieved
Chipotle,Burrito bowl,chicken + white rice + black beans,1 bowl,,,,,,,,https://www.chipotle.com/nutrition-calculator,2027-01-02
```

(Fill in the values from the source; the example row leaves them blank and would be rejected for missing calories.)

## Sources for chains not in the library

These chains publish US nutrition themselves, but under website terms that allow personal,
noncommercial use only, so BeeFit does not bundle or publish it. You can look up the values for
your own use and import them. None is in USDA FoodData Central SR Legacy.

| Chain | Official source | Notes |
|---|---|---|
| Chipotle | https://www.chipotle.com/nutrition-calculator | Per ingredient; a bowl is the sum of its ingredients, so enter each build you eat as one row. |
| Starbucks | https://www.starbucks.com/menu (each item's page, "Nutrition") | Values per size and milk; use `variant` for size and milk. |
| Dunkin' | https://www.dunkindonuts.com/en/menu (item pages) and its nutrition guide linked from the site footer | Per size. |
| Panda Express | https://www.pandaexpress.com/nutritioninformation | Per entrée/side serving. |
| Panera Bread | https://www.panerabread.com/en-us/menu.html (item pages, "Nutrition") and its nutrition PDF | Whole vs. half portions as `variant`. |

Check each site's terms before sharing a file you made from it with others.
