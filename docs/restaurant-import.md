# Importing restaurant foods

Settings → **Import restaurant foods** adds restaurant nutrition you have collected to your own foods.
The file is read on your device only: nothing is uploaded or published, and the foods are kept in your
saved data and in backups like any other food. Imported foods behave like the built-in restaurant
library: search, favorites, recent foods, ½ / 1 / 2 serving logging, and they never reach recipes,
the pantry or the grocery list.

## Templates

Empty templates with every field: [CSV](templates/restaurant-foods-template.csv) and
[JSON](templates/restaurant-foods-template.json). Settings → Import restaurant foods also has
**CSV template** and **JSON template** buttons, which work offline.

## Format

- **CSV:** the first row names the columns, one record per following row, comma-separated. Quote a
  value that contains a comma, quote or line break (`"Bowl, chicken"`; a quote inside is doubled: `""`).
  UTF-8; a byte-order mark is ignored.
- **JSON:** a list of objects, or an object with an `"items"` list. Values may be strings or numbers.
- Field names are not case-sensitive; spaces and dashes count as `_`. Unknown fields are ignored.
- All nutrition values are **per 1 serving**, as described in `serving`.

### Required fields

| Field | Accepted names | Content |
|---|---|---|
| `restaurant` | `restaurant`, `chain`, `brand` | Restaurant name. A library chain name (e.g. `McDonald's`, `mcdonalds`, `bk`) files the item under that chain; any other name gets its own filter chip. |
| `item` | `item`, `menu_item`, `name` | Menu item name. |
| `serving` | `serving`, `serving_size`, `serving_description` | What 1 serving is, free text, e.g. `1 bowl (510 g)`, `Grande 16 fl oz`. |
| `calories` | `calories`, `kcal`, `energy_kcal` | kcal per serving, a number. |

### Optional fields

| Field | Accepted names | Unit |
|---|---|---|
| `variant` | `variant`, `size` | Text appended to the name: `Burrito bowl, chicken`. |
| `protein` | `protein`, `protein_g` | g |
| `carbs` | `carbs`, `carbs_g`, `carbohydrates`, `carbohydrates_g` | g |
| `fat` | `fat`, `fat_g`, `total_fat`, `total_fat_g` | g |
| `fiber` | `fiber`, `fiber_g` | g |
| `sugar` | `sugar`, `sugars`, `sugar_g`, `sugars_g` | g |
| `saturated_fat` | `saturated_fat`, `saturated_fat_g`, `sat_fat`, `satfat` | g |
| `sodium` | `sodium`, `sodium_mg` | mg |
| `cholesterol` | `cholesterol`, `cholesterol_mg` | mg |
| `source_url` | `source_url`, `source`, `url` | An `http(s)://` address; kept in the food's notes. |
| `retrieved` | `retrieved`, `retrieved_date`, `date`, `source_date` | `YYYY-MM-DD` or `YYYY-MM`; shown as "retrieved …" (else "not recorded"). |

### Rules

- Numbers are plain decimals (`22.5`); a trailing `g`, `mg`, `kcal` or `cal` is allowed. Values are
  used as given, in the units above; nothing is converted.
- A blank, `<1`, `-`, `n/a` or `unknown` nutrient is stored as **unknown**, never as 0.
- A row with a missing required field, or a value that is not a number, web address or date, is
  skipped and listed after the import with its row number. A completely blank row or record is ignored.
- **Duplicates:** a record whose name (item, variant and restaurant) or id matches a food you
  already have, or an earlier record in the same file, is skipped and listed. Existing foods are
  never changed, so importing the same file again is safe.
- At most 5000 records per file.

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
