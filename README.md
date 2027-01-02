# Larder: meal planner & grocery list generator

Choose meals → adjust servings → calculate ingredients → generate a shopping list → go shopping.

A client-side React + TypeScript app. No backend, no account. Data is saved in the browser (localStorage) and can be exported/imported as JSON.

## Run it

Use Node 24 LTS (tested with 24.19.0) and npm. No database or API credentials are needed for the current local-only app.

```bash
npm ci
npm run dev        # http://localhost:5173
npm test           # unit tests for the grocery/unit/import logic (Vitest)
npm run build      # type-check + build to dist/index.html (one self-contained file)
npm run preview    # serve the production build
```

`dist/index.html` has all JS and CSS inlined, so it can be opened directly from disk or dropped on any static host.

## Why this stack

**React + TypeScript** gives typed data models end to end (the grocery math is where bugs would hurt, and types catch unit/shape mistakes early) and a component model that suits the many repeated controls here. **Vite** for a fast dev server and simple build; `vite-plugin-singlefile` outputs one portable HTML file. **Plain CSS with custom properties** rather than a CSS framework: the design is small, theming (light/dark) is just a token swap, and there's no build-time styling dependency. **Vitest** because it shares Vite's config and runs TS directly. **lucide-react** for icons. Playwright adds production-browser regression coverage as a development-only dependency.

## Project structure

```
src/
  types.ts              Data models (Food, Recipe, MealSelection, WeekPlan, GroceryItem, PantryItem, AppData)
  data/seed.ts          Built-in foods (~85) and recipes (11)
  lib/
    units.ts            Unit dimensions, conversion, display-unit choice, shopping rounding
    grocery.ts          Pure list-generation pipeline (the core feature)
    grocery.test.ts     24 tests covering the spec example, scaling, units, pantry, merging, import
    storage.ts          Raw StorageAdapter, localStorage keys, defaults, import validation
    persistence.ts      Read-only initialization, recovery state, safe saves/replacement
    persistence.test.ts Storage failure and recovery regressions
    id.ts               ID helper
  store.tsx             React context: app data + debounced persistence + toasts
  hooks.ts              useGenerateList(): wires the pure logic to app state
  components/
    ui.tsx              Button, Modal, Field, NumberInput, Stepper, Chips, selects, confirm dialog…
    RecipePicker.tsx    Search-and-pick recipe modal used by the planner
  pages/                Dashboard, Foods, Recipes, Planner, Shopping, Pantry, Settings
  App.tsx               Shell, navigation (sidebar on desktop, tab bar on mobile), hash routing, theme
  styles.css            Design tokens and all styles
```

## How the shopping list is calculated

`src/lib/grocery.ts`, all pure functions:

1. **collectSelections**: gather meals from the quick selection, the weekly plan, or both.
2. **aggregateIngredients**: scale each recipe by `selectedServings / recipeServings`, then sum per food *and unit dimension*. Units combine only within a dimension: mass (g, kg, oz, lb), volume (ml, L, tsp, tbsp, cup, fl oz), or a single count unit (piece, slice, clove, can, pack, pinch each stand alone). 200 g + 0.5 kg → 0.7 kg; 250 ml milk and 100 g milk stay as two lines rather than being guessed together.
3. **Display unit**: if every contribution used the same unit it's kept; mixed metric becomes g/kg or ml/L; mixed kitchen measures become the largest unit that reads as ≥ 1 (1 tbsp + 3 tsp → 2 tbsp).
4. **subtractPantry** (optional): only pantry items the user added *and* marked "in stock" are subtracted, with unit conversion, and each pantry quantity is consumed once.
5. **Rounding**: pieces/cans/packs round up (you can't buy 1.5 eggs), g/ml to whole numbers, others to 2 decimals.
6. **mergeGroceryList**: generated items are replaced, manually added items are kept (unless the user unticks "Keep items I added myself"), and already-ticked items stay ticked if still needed, so regenerating mid-shop keeps progress.

## Data & storage

- All state lives in one JSON-serialisable `AppData` object (`types.ts`).
- Persistence goes through the synchronous raw-string `StorageAdapter` (`storage.ts`) and `PersistenceSession` (`persistence.ts`), subscribed to by the React context. The adapter must throw on failures. IndexedDB/Dexie and asynchronous/cloud adapters require a separate reviewed milestone; they cannot simply replace this synchronous adapter.
- Import runs through `parseAppData`; data versions 1–6 are accepted (older ones migrate explicitly, with no write until the next edit). Required v1 collections and fields are validated without repairs or discarded records; missing/wrong collections, malformed selections and unsupported fields cause recovery. Full domain/referential validation is future work. A schema change needs explicit tested migrations; do not simply relabel or bump versions.
- Deleting a recipe removes it from plans; a food used by a recipe can't be deleted until it's removed from those recipes.

### USDA food catalog

- `src/data/usda-catalog.ts` (generated) bundles 260 foods from USDA FoodData Central: Foundation Foods (2026-10-29) and SR Legacy (2018-04), per 100 g, with FDC ids. It is read-only and works offline; there is no runtime API.
- A catalog food is copied into the user's foods (id `usda-<fdcId>`, with `source`) the first time it is picked, so diary, recipes, meal plans, pantry and grocery use it like any food, and backups stay complete. An existing copy is never replaced or duplicated. Editing its nutrition removes `source` and makes it the user's own food.
- Nutrients USDA does not report are left out (unknown), never 0. Energy uses kcal (1008), else Atwater General (2047), else Atwater Specific (2048).
- To change the list, edit `scripts/usda/foods.mjs` (exact USDA descriptions), download the two JSON zips named in `scripts/usda/build-catalog.mjs`, and run `node scripts/usda/build-catalog.mjs <unzipped folder>`. The build fails on unmatched descriptions, missing core values or negative values.
- Unit conversion never guesses a density or size: grams, or a verified USDA household measure (`Food.unitWeights`, or a plain "1 tbsp"/"1 cup" measure on an unedited catalog food). Other units leave nutrition unknown.

### Restaurant library

- `src/data/restaurants.ts` (generated by `node scripts/restaurants/build.mjs <USDA JSON folder>`) bundles 148 items for McDonald's, Wendy's, Burger King, Taco Bell, Subway, Popeyes, Domino's and KFC from USDA FoodData Central SR Legacy (public domain, CC0): USDA lab analyses of restaurant samples, final release April 2018. Each item keeps its FDC id; the serving is the USDA household measure (e.g. "1 item (135 g)") and per-serving values are the per-100 g values scaled to it. They are labelled as USDA analyses, not current published values.
- Only public-domain data is bundled. Earlier versions bundled Chick-fil-A and Five Guys menus, whose published nutrition is under personal, noncommercial-use website terms; they were removed. Foods people saved from those menus, and diary entries, stay in their data unchanged and keep working (labelled "Saved from … published US nutrition").
- Your own restaurant data: Settings → Import restaurant foods reads a CSV or JSON file on the device and adds the rows to your foods (never uploaded; included in backups; usable offline). Fields, units, templates and sources for other chains: [docs/restaurant-import.md](docs/restaurant-import.md).
- Restaurant items are searched with foods (by restaurant or item name), filtered under Foods → Restaurants, and copied into the user's foods (id `rest-<item>`, category `restaurant`, unit `serving`) the first time they are used, so favorites, recents and remembered servings work and nothing is added twice. They are for the diary only: recipes, pantry and groceries never use them.
- To add USDA items, add rows (FDC id and USDA household measure) to `scripts/restaurants/build.mjs` and run it; the build checks every id, brand and measure against the USDA file.

### Food diary logging

- Each meal's Add button opens one search over the user's foods, USDA foods, restaurant items and recipes; the meal comes from the button. Amount and unit controls appear after a pick, offering only units the food's nutrition can be calculated in (one serving by default for per-serving foods). The sheet stays open after each add.
- Add custom food records nutrition per serving (blank = unknown, never 0) and servings eaten (e.g. 0.8 or 2). It is logged once by default (the entry's `foodId` starts with `once-` and no food is stored); "Save to my foods" adds it as a custom food instead. No data-format change.
- Tapping an entry edits its amount and its own nutrition snapshot; other entries never change. For the user's own saved foods, an opt-in box also updates the food for future logs.

### Training

- `src/data/exercises.ts` is the exercise library: 118 gym exercises with muscle group, primary and secondary muscles, equipment, movement pattern, how it is logged (weight × reps, bodyweight reps, timed hold, or cardio time and distance), and short original instructions and form cues. The first 26 ids are the original starter exercises and never change.
- New users get the whole library in their exercises. Data from version 5 or earlier gains the exercises added since, except names the user already has; starter exercises the user deleted stay deleted. Details (instructions, muscles) are read from the library by id, so they are not stored in user data.
- `src/data/routineTemplates.ts`: Upper/Lower (4 days), Push/Pull/Legs (6), Full Body (3), Beginner strength (A/B), Dumbbell only (A/B), Short ab workouts and Rest-day core, with sets and rep ranges. A template day can be started directly or copied into the user's routines to edit; templates themselves are never stored.
- Logging: previous performance per exercise, weights suggested from the last session (never invented), optional rest timer (chosen during the session), add several exercises at once, reorder/remove during a session. The session in progress is saved as it changes. Completed workouts change only through History → Edit session or Delete.
- Data version 6 adds `Exercise.measure`, set `seconds`/`distance` (km), planned `repsMax`/`seconds`, session `measure`/`target` snapshots and `settings.restSec`. Weights are kg and distances km; lb users see lb and miles.

### Starter food reconciliation

- `scripts/usda/starter-map.mjs` maps 76 of the 84 original starter foods to one catalog record each, plus USDA measures for count and spoon units (e.g. 1 clove garlic = 3 g, 1 piece carrot = 1 medium carrot, 61 g). Where the starter name covers several varieties, the owner chose one and the food's note says what the values represent (e.g. 90% lean ground beef, raw). The build writes `src/data/starter-usda.ts` and fails if any description or measure is missing from the USDA files.
- The other 8 foods (white fish, mixed and frozen berries, passata, chicken stock, frozen stir-fry vegetables, granola, crackers) are listed in `REVIEW` with the reason; units with several USDA sizes or none (e.g. a bell pepper, a slice of bread, a pinch) are in `UNIT_REVIEW`. None of these is applied.
- New users get the verified values. Existing users see a "Review" offer on Foods; applying keeps each food's id, name, category, units and price, skips any food they changed, and leaves diary snapshots untouched.

### Recipe library

- `src/data/recipes.ts` holds 90 library recipes (101 with the originals), tagged breakfast, lunch & dinner, sides, snacks and meal prep; "High protein" is computed (≥ 25 g per serving). Every ingredient converts, so nutrition is always calculated from ingredients, never stored.
- Existing users are offered missing library recipes on the Recipes page. Adding them keeps personal recipes, adds USDA ingredients once, and skips recipes that need a starter food the user deleted. Deleted built-in recipes are remembered in `removedStarters` and never offered again.

## Extending

- **Nutrition / costs**: add optional `nutrition` or `price` to `Food` (commented placeholders are in `types.ts`), then compute totals from `aggregateIngredients` output, which already has per-food quantities.
- **Sharing**: `groceryListToText()` already produces a plain-text list.
- **AI suggestions, barcode scanning, recipe import**: add as new pages or modals that produce `Recipe` or `GroceryItem` objects and call `update()`.

## Recovery and backups

Startup never writes defaults. Missing data opens the normal app; malformed, invalid-schema, unsupported-version and newer-version data open a recovery screen with editing paused. Failed reads also pause replacement until a successful retry. The original raw string can be downloaded as text or copied, including invalid JSON. Previously tolerated partial or malformed backups now require explicit recovery instead of being normalized; valid complete v1 backups are validated against the v1 schema and migrated explicitly to v2 (new collections start empty; new settings take defaults); nothing is written until the next edit. Unknown fields are rejected rather than silently removed. Use the newer BeeFit version for newer backups when available.

Import/reset requires confirmation. Before replacing an existing saved record, Larder preserves its exact bytes at `larder:recovery:v1`. If the recovery-copy write or replacement fails, the primary `larder:data:v1` record remains intact. Only the latest pre-replacement copy is retained; an explicit later import/reset replaces it. Export an independent file first. Settings can export/copy that previous saved record, which might itself need repair. The recovery copy is in the same browser and is not protection against browser-data clearing or device loss.

Ordinary edits are debounced for 250 ms and flushed on page hide/visibility loss. Failed saves show a durable warning on every page; work remains in memory for export. Further edits do not automatically retry after a failure. Free storage or allow browser storage, then use Retry saving. A best-effort beforeunload prompt protects unsaved work where browsers support it; abrupt process termination/mobile lifecycle events cannot guarantee a final save. Export before closing when the warning is present.

A saved-byte comparison rejects a detected change from another tab rather than overwriting it. Export open work before reloading to inspect the other copy. This is a guard, not transactional multi-tab synchronization; localStorage has no compare-and-swap transaction. Full sync/conflict resolution is deferred.

## Testing

```sh
npm ci
npm run typecheck
npm test                 # Existing grocery tests plus storage/recovery regressions
npm run build
npx playwright install chromium
npm run test:e2e         # Builds, then starts a private local preview and runs Chromium tests
```

`e2e/layout.spec.ts` checks every page and the main dialogs at 320, 375, 390, 402 and 430 px wide: no sideways scrolling, no overlapping or misaligned fields, badges inside their buttons, and only the current tab highlighted. To repeat it in Safari's engine, run `npx playwright install webkit` once, then `LAYOUT_BROWSER=webkit npx playwright test e2e/layout.spec.ts`.

Playwright is an exact-pinned development dependency. It adds no runtime browser bundle. Its result/trace directories are ignored. If a system Chromium is already installed, Linux can use `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium npm run test:e2e` instead of downloading a browser. In PowerShell set `$env:PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` to the installed executable, then run `npm.cmd run test:e2e`; otherwise use Playwright's browser install. These Windows commands are documented equivalents, not a claim of Windows testing.

Browser tests exercise corrupt/newer/schema-invalid recovery, denied reads, quota failures, backup download/restore, confirmed reset/cancel, durable warnings, latest-edit retry, normal reload persistence and the food→recipe→planner→pantry→grocery workflow against a production build. Run all checks before review. Use disposable profiles when testing corruption or quota behavior.

Inherited audit limitations remain: vulnerable Vite/Vitest tooling is not upgraded by this persistence change, so keep development/test servers loopback-only. Comprehensive import-domain validation, accessibility remediation, real-device/browser coverage, PWA behavior and IndexedDB migration are separate milestones.

## GitHub Pages beta

See [GitHub Pages setup](docs/GITHUB_PAGES.md) and [beta readiness / recovery PR review](docs/BETA_READINESS.md) before publishing. The deployment workflow validates pull requests and pushes, but publishes only when manually run on `main` after release review.

Use `npm run build:pages` for the `/BeeFit/` site; the existing `npm run build` retains the portable single-file output. Hash navigation stays unchanged. Browser data is local to each device/browser profile and is not synchronized; use Settings JSON export/import for backups and transfers. No application secrets or personal backups belong in the published bundle.

## Android (Capacitor)

The Android app wraps the same single-file production build (`dist/`, hash routing), so it runs fully offline; only the Google Fonts stylesheet needs a network and falls back to system fonts without one.

- `npm run android:sync` builds the web app and copies it into `android/`.
- `npm run android:open` opens the project in Android Studio; `npm run android:apk` builds a debug APK (needs JDK 21 and the Android SDK).
- `npm run android:icons` regenerates launcher icons and splash screens from `src/components/BeeMark.tsx`.

Data is stored in the WebView's localStorage for the app origin. Do not change `appId`, `androidScheme` or `hostname` in `capacitor.config.ts` after release: that changes the origin and leaves existing on-device data unreachable. Uninstalling the app or clearing its storage deletes local data, so export backups regularly. On Android, Export opens the system share sheet (save to Files, Drive or email); Import uses the system file picker.
