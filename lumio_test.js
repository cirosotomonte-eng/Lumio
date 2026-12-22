#!/usr/bin/env node
// Lumio regression harness
// Usage: node lumio_test.js path/to/index.html
// Extracts the app's <script> blocks, pulls out pure-logic functions, and asserts behaviour.
// Hand this file back at the start of each session so accumulated tests persist.

const fs = require('fs');
const path = process.argv[2] || '/home/claude/lumio.html';
const html = fs.readFileSync(path, 'utf8');

let pass = 0, fail = 0;
const fails = [];
function check(name, cond) {
  if (cond) { pass++; }
  else { fail++; fails.push(name); }
}

// ── Layer 1: every <script> block compiles ─────────────────────────────
const scripts = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)]
  .map(m => m[1]).filter(s => !/src=/.test(s.slice(0,60)) && s.trim().length > 10);
let allCompile = true;
scripts.forEach((s, i) => {
  try { new Function(s); } catch (e) { allCompile = false; fails.push(`script block ${i} syntax: ${e.message}`); fail++; }
});
if (allCompile) { pass++; }

const mainScript = scripts.sort((a,b)=>b.length-a.length)[0] || '';

// ── Layer 2: static checks ─────────────────────────────────────────────
check('version bumped past 5.29', /const BUILD_VERSION = 'v5\.(3\d|[4-9]\d)'/.test(html) || /v5\.30/.test(html));
check('BUILD_TIME present', /const BUILD = 'v5\.\d+ · .+AEST'/.test(html) || /const BUILD = 'v5\.\d+ · .+AEDT'/.test(html));
check('scaleIngredient present', /function scaleIngredient/.test(mainScript));
check('renderGymInsights present', /function renderGymInsights/.test(mainScript));
check('renderSuggestions present', /function renderSuggestions/.test(mainScript));
check('openAddToDay present', /function openAddToDay/.test(mainScript));
check('daily calorie total present', /totalCal/.test(mainScript));
check('suitableFor filtering present', /suitableFor/.test(mainScript));
check('scraper writes scrapedPool (Lumio reads it)', /scrapedPool/.test(mainScript));
check('servings open-state preserved', /openIds/.test(mainScript));
check('isSuggestionSaved dedup present', /function isSuggestionSaved/.test(mainScript));
check('normRecipeName helper present', /function _normRecipeName/.test(mainScript));
check('save stores sourceId for dedup', /sourceId:/.test(mainScript));
check('dairy detection helper present', /function isDairyIngredient/.test(mainScript));
check('shopping delete present', /function deleteShopItem/.test(mainScript));
check('shopping clear-all present', /function clearShoppingList/.test(mainScript));
check('add recipe to shopping present', /function addRecipeToShopping/.test(mainScript));

// isDairyIngredient behaviour
try {
  const fn = extractFn('isDairyIngredient', mainScript);
  const kw = mainScript.match(/const DAIRY_KW = \[[^\]]*\];/);
  const dairy = new Function(kw[0] + '\n' + fn + '\nreturn isDairyIngredient;')();
  check('dairy: ricotta is dairy', dairy('12 oz ricotta') === true);
  check('dairy: parmesan is dairy', dairy('grated parmesan') === true);
  check('dairy: lactose-free milk is NOT dairy', dairy('150ml lactose-free milk') === false);
  check('dairy: chicken is NOT dairy', dairy('9 oz chicken breast') === false);
} catch(e) { fails.push('dairy extraction: ' + e.message); fail++; }

check('skills feature present', /function renderSkills/.test(mainScript) && /function addSkill/.test(mainScript));
check('skills in state model', /skills: \[\]/.test(mainScript));
check('skills target date present', /targetDate/.test(mainScript));
check('skills overdue nudge present', /Overdue/.test(mainScript));
check('suggestions meal sections present', /🌅 Breakfast/.test(mainScript));
check('my recipes New badge present', /savedAt && \(Date\.now\(\) - recipe\.savedAt\)/.test(mainScript));
check('save stamps savedAt', /savedAt: Date\.now\(\)/.test(mainScript));
check('image backfill present', /function backfillRecipeImages/.test(mainScript));
check('image resolver present', /function recipeImage/.test(mainScript));
check('photo upload present', /function triggerRecipePhoto/.test(mainScript));
check('image compression present', /function compressImage/.test(mainScript));
check('section placeholder present', /Select section…/.test(mainScript));
check('update check surfaces a banner proactively', /function checkForUpdate\(\)/.test(mainScript) && /update-banner'\)\.style\.display = 'block'/.test(mainScript) && /setInterval\(checkForUpdate, 5 \* 60 \* 1000\)/.test(mainScript));
check('cache-control meta present', /Cache-Control.*no-cache/.test(html));
check('meal-list helpers present', /function getMealList/.test(mainScript) && /function addMealToDay/.test(mainScript) && /function removeMealFromDay/.test(mainScript));
check('This Week section headers present', /meal-section-header/.test(mainScript));
check('auto-plan feature present', /function autoPlanWeek/.test(mainScript) && /function applyAutoPlan/.test(mainScript));
check('auto-plan uses Spendly worker', /spendly-ai-proxy\.cirosotomonte\.workers\.dev/.test(mainScript));
check('auto-plan preview before apply', /function showAutoPlanPreview/.test(mainScript));
check('week navigation present', /function foodChangeWeek/.test(mainScript) && /foodWeekOffset/.test(mainScript));
check('this week bases on current week not scraper week', /const startMon = foodMondayOfCurrentWeek\(\);/.test(mainScript) && !/const planWeek = state\.food && state\.food\.shoppingListWeek;[\s\S]{0,120}startMon = new Date/.test(mainScript));
check('no navigation into past weeks', /foodWeekOffset = Math\.max\(0, foodWeekOffset \+ delta\)/.test(mainScript));
check('week offset applied to dates', /startMon\.setDate\(startMon\.getDate\(\) \+ \(foodWeekOffset \* 7\)\)/.test(mainScript));
check('add-to-day servings spread present', /function placeRecipeAcrossDays/.test(mainScript) && /addToDayServings/.test(mainScript));
check('add-to-day picker shows recipe images', /function openAddToDay/.test(mainScript) && /recipeImage\(r\)/.test(mainScript));
check('shopping scales by placement count', /counts\[recipe\.id\] = \(counts\[recipe\.id\] \|\| 0\) \+ 1/.test(mainScript) && /factor = servings \/ base/.test(mainScript));
check('single-slot skip logic present', /if \(list\.length > 0\) continue/.test(mainScript));
check('complete delete removes from planned days', /function removeSavedRecipe/.test(mainScript) && /Remove from every planned day/.test(mainScript));
check('adding to a day auto-adds to shopping', /recipe\.addedToShop = true; \/\/ adding to a day/.test(mainScript));
check('servings adjustable from day card', /function spreadRecipeAdjust/.test(mainScript) && /function countRecipeSpread/.test(mainScript));
// Superseded at v5.77: this asserted the blanket baseServings = 1 self-heal,
// which was the bug. Per-recipe bases are covered in Layer 8.
check('no hardcoded per-recipe servings map', !/'saved-cottage-pie':3/.test(mainScript));
check('fraction formatter present', /function _fmtNum/.test(mainScript));
check('day card shows recipe image', /const imgSrc = recipeImage\(recipe\);/.test(mainScript) && /meal-card-banner/.test(mainScript));
// Superseded at v5.77: the display default is now each recipe's own base, not a
// global 2. See Layer 8.
check('recipe servings stepper present', /function setRecipeServings/.test(mainScript));
// Superseded at v5.80: scraped Centr suggestions still show at 2 servings, but
// hand-added recipes show as written. See Layer 11.
check('suggestions show 2-serving ingredients', /const sugFactor = r\.manual \? 1 : 2;/.test(mainScript) && /formatIngredient\(ing,sugFactor\)/.test(mainScript));
check('shopping combines shared ingredients', /function combineIngredientParts/.test(mainScript) && /function normalizeIngredientName/.test(mainScript));
check('pomodoro alarm volume 0.5 + vibration', /linearRampToValueAtTime\(0\.5,/.test(mainScript) && /navigator\.vibrate\(\[250, 120, 250\]\)/.test(mainScript));
check('pomodoro cycle persists across reloads, resets on new day', /pomoCycle/.test(mainScript) && /state\.pomoCycle = \{ round: pomoState\.round, date: todayDateKey\(\) \}/.test(mainScript) && /state\.pomoCycle\.date === today/.test(mainScript));
check('logPomoSession intact', /function logPomoSession\(\)/.test(mainScript) && /state\.pomoLog\[key\]\+\+/.test(mainScript));
check('global sticky header present', /id="app-header"/.test(html) && /#app-header \{[^}]*position: sticky/.test(html));
check('page-food is inside #app (no 110px padding gap)', html.indexOf('id="page-food"') < html.indexOf('</div><!-- /app -->') && html.indexOf('</div><!-- /app -->') !== -1);
check('todo Add opens modal (no quick-add input)', /onclick="openTodoModal\('work'\)"/.test(html) && !/id="todo-work-input"/.test(html));
check('todo modal has due date + created date', /function _todoModal/.test(mainScript) && /id="td-detail-due" type="date"/.test(mainScript) && /Created \$\{_todoFmtDate\(item\.createdAt\)\}/.test(mainScript));
check('todo save captures dueDate + createdAt', /function saveTodoModal/.test(mainScript) && /dueDate: due, createdAt: todayDateKey\(\)/.test(mainScript));
check('todo due-date chip present', /function todoDueChip/.test(mainScript) && /Overdue · /.test(mainScript));
check('focus items carry full info + are openable', /function openFocusDetail/.test(mainScript) && /function saveFocusDetail/.test(mainScript) && /taskCreatedAt: item\.createdAt/.test(mainScript));
check('due-today todos auto-move to focus', /function autoMoveDueTodos/.test(mainScript) && /t\.dueDate && t\.dueDate <= today/.test(mainScript) && /autoMoveDueTodos\(\);   \/\/ surface/.test(mainScript));
check('3-column Today grid present', /@media \(min-width: 1200px\)/.test(html) && /grid-template-columns: 1fr 1fr 1fr/.test(html) && /id="today-left-top"/.test(html));
check('desktop layout present', /@media \(min-width: 900px\)/.test(html) && /columns: 2/.test(html));
check('daily routine block removed', !/id="routine-card"/.test(html) && !/id="routine-timeline"/.test(html));
check('moveTodoToFocus still removes from todos', (mainScript.match(/state\.todos = state\.todos\.filter\(i => i\.id !== id\)/g) || []).length >= 1);
check('Focus/Upcoming toggle present', /id="today-focus-view"/.test(html) && /id="today-upcoming-view"/.test(html) && /function setTodayView/.test(mainScript));
check('Upcoming agenda buckets present', /function renderUpcoming/.test(mainScript) && /overdue: \[\], today: \[\], tomorrow: \[\], week: \[\], month: \[\]/.test(mainScript));
check('page-header centers (icon buttons dont push title down)', /\.page-header \{[\s\S]*?align-items: center;[\s\S]*?\}/.test(html) && !/\.page-header \{[\s\S]*?align-items: baseline/.test(html));
check('tab switch scrolls to top', /function showPage/.test(mainScript) && /window\.scrollTo\(0, 0\); \/\/ anchor to the top/.test(mainScript));
check('manual update applies immediately', /function checkForUpdateManual[\s\S]*?setTimeout\(\(\) => doUpdate\(\), 400\)/.test(mainScript));

// Ingredient combining behaviour
try {
  const uf = mainScript.match(/const _UNICODE_FRAC = \{[^}]*\};/)[0];
  const fmt = extractFn('_fmtNum', mainScript);
  const su = mainScript.match(/const _SHOP_UNITS = '[^']*';/)[0];
  const sp = mainScript.match(/const _SHOP_PREP = \[[^\]]*\];/)[0];
  const parse = extractFn('parseIngredient', mainScript);
  const norm = extractFn('normalizeIngredientName', mainScript);
  const comb = extractFn('combineIngredientParts', mainScript);
  const F = new Function(uf+'\n'+fmt+'\n'+su+'\n'+sp+'\n'+parse+'\n'+norm+'\n'+comb+'\nreturn {parseIngredient,normalizeIngredientName,combineIngredientParts};')();
  const nk = s => F.normalizeIngredientName(F.parseIngredient(s).name);
  check('combine: salt&pepper variants merge', nk('salt & pepper, to taste') === nk('pepper & salt to taste'));
  check('combine: red cabbage prep-variants merge', nk('160 ml red cabbage finely shredded (or green cabbage)') === nk('80 ml red cabbage'));
  check('combine: sums same unit', F.combineIngredientParts([F.parseIngredient('80 ml red cabbage'), F.parseIngredient('80 ml red cabbage')]) === '160 ml red cabbage');
  check('combine: lists un-summable units', F.combineIngredientParts([F.parseIngredient('2 tsp sauce'), F.parseIngredient('1 tbs sauce')]) === '2 tsp + 1 tbs sauce');
  check('combine: sums fractions ½+¼=¾', F.combineIngredientParts([F.parseIngredient('½ avocado'), F.parseIngredient('¼ avocado')]) === '¾ avocado');
} catch(e) { fails.push('combine extraction: ' + e.message); fail++; }
check('day card has prominent corner remove btn', /class="meal-remove-btn"/.test(mainScript));
check('servings adjust keeps card open', /function renderFoodWeekPlanKeepingOpen/.test(mainScript) && (mainScript.match(/renderFoodWeekPlanKeepingOpen\(\)/g) || []).length >= 2);

// Dairy swap correctness
try {
  const swapFn = extractFn('swapDairyIngredient', mainScript);
  const dairyKw = mainScript.match(/const DAIRY_KW = \[[^\]]*\];/);
  const isDairy = extractFn('isDairyIngredient', mainScript);
  const swapMap = mainScript.match(/const DAIRY_SWAP_MAP = \[[\s\S]*?\];/);
  const swap = new Function(dairyKw[0] + '\n' + swapMap[0] + '\n' + isDairy + '\n' + swapFn + '\nreturn swapDairyIngredient;')();
  check('swap: ricotta → lactose-free ricotta', swap('12 oz ricotta').text.includes('lactose-free ricotta'));
  check('swap: parmesan → nutritional yeast', swap('grated parmesan').text.includes('nutritional yeast'));
  check('swap: milk → lactose-free milk', swap('200ml milk').text.includes('lactose-free milk'));
  check('swap: chicken unchanged', swap('200g chicken breast').swapped === false);
  check('swap: lactose-free milk not double-swapped', swap('200ml lactose-free milk').swapped === false);
} catch(e) { fails.push('swapDairy extraction: ' + e.message); fail++; }
check('exclude/strikethrough removed from meal card', !/excludeRecipe/.test(mainScript));

// getMealList + add/remove behaviour (multi vs single)
try {
  const multi = mainScript.match(/const MULTI_MEALS = \[[^\]]*\];/);
  const gml = extractFn('getMealList', mainScript);
  const getMealList = new Function(multi[0] + '\n' + gml + '\nreturn getMealList;')();
  check('getMealList wraps single recipe', JSON.stringify(getMealList({lunch:{id:1}}, 'lunch')) === '[{"id":1}]');
  check('getMealList passes array through', getMealList({breakfast:[{id:1},{id:2}]}, 'breakfast').length === 2);
  check('getMealList empty for missing', getMealList({}, 'dinner').length === 0);
} catch(e) { fails.push('getMealList extraction: ' + e.message); fail++; }

// categoriseShopItem: the ground-turkey bug regression
try {
  const cats = mainScript.match(/const SHOP_CATEGORIES = \{[\s\S]*?\n\};/);
  const fn = extractFn('categoriseShopItem', mainScript);
  const cat = new Function(cats[0] + '\n' + fn + '\nreturn categoriseShopItem;')();
  check('category: ground turkey is Protein (not Pantry)', cat('16 oz ground turkey') === 'Protein');
  check('category: chicken breast is Protein', cat('9 oz chicken breast') === 'Protein');
  check('category: avocado is Produce', cat('1 avocado') === 'Produce');
  check('category: sourdough is Pantry', cat('50g sourdough bread') === 'Pantry');
} catch(e) { fails.push('categoriser extraction: ' + e.message); fail++; }

// ── Layer 3: extract & test pure functions in a sandbox ────────────────
// Pull the scaler helpers out and eval them in isolation.
function extractFn(name, src) {
  const re = new RegExp(`function ${name}\\s*\\([^)]*\\)\\s*\\{`);
  const m = src.match(re);
  if (!m) return null;
  let i = src.indexOf('{', m.index), depth = 0, start = i;
  for (; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}') { depth--; if (depth === 0) { i++; break; } }
  }
  return src.slice(m.index, i);
}

const sandbox = {};
try {
  const fracConst = mainScript.match(/const _UNICODE_FRAC = \{[^}]*\};/);
  const code = [
    fracConst ? fracConst[0] : '',
    extractFn('_normalizeQty', mainScript),
    extractFn('_fmtNum', mainScript),
    extractFn('_fmtWeight', mainScript),
    extractFn('_fmtVol', mainScript),
    extractFn('convertToMetric', mainScript),
    extractFn('scaleMetric', mainScript),
    extractFn('formatIngredient', mainScript),
    extractFn('_normRecipeName', mainScript),
    'return { convertToMetric, scaleMetric, formatIngredient, _normRecipeName };'
  ].join('\n');
  Object.assign(sandbox, new Function(code)());
} catch (e) {
  fails.push('scaler extraction: ' + e.message); fail++;
}

if (sandbox.formatIngredient) {
  const F = sandbox.formatIngredient;
  const C = sandbox.convertToMetric;
  // Metric conversion (no scaling)
  check('convert "1 lb 5 oz" -> "595 g"', C('1 lb 5 oz sweet potato') === '595 g sweet potato');
  check('convert "16 oz" -> "455 g"', C('16 oz ground turkey') === '455 g ground turkey');
  check('convert "5 fl oz" -> "150 ml"', C('5 fl oz vegetable stock') === '150 ml vegetable stock');
  check('convert "1½ cups" -> "355 ml"', C('1½ cups quinoa') === '355 ml quinoa');
  check('convert keeps tbs', C('2 tbs lime juice') === '2 tbs lime juice');
  check('convert keeps whole items', C('2 garlic cloves') === '2 garlic cloves');
  check('convert keeps existing grams', C('50g sourdough') === '50 g sourdough' || C('50g sourdough') === '50g sourdough');
  // Scaling applied exactly once (the double-scale bug regression)
  check('scale "1 lb 5 oz" x2 = "1.19 kg" (once, not 8x)', F('1 lb 5 oz beef', 2) === '1.19 kg beef');
  check('scale "16 oz" x3 = "1.37 kg"', F('16 oz turkey', 3) === '1.37 kg turkey');
  check('scale "5 fl oz" x2 = "300 ml"', F('5 fl oz stock', 2) === '300 ml stock');
  check('scale "2 eggs" x2 = "4 eggs"', F('2 eggs', 2) === '4 eggs');
  check('scale "2 tbs" x2 = "4 tbs"', F('2 tbs lime juice', 2) === '4 tbs lime juice');
  // Fraction display: decimals render as nice fractions, and scale correctly
  check('quarter avocado shows ¼', F('0.25 avocado sliced', 1) === '¼ avocado sliced');
  check('quarter avocado x2 shows ½', F('0.25 avocado sliced', 2) === '½ avocado sliced');
  check('half tsp shows ½', F('0.5 tsp sesame seeds', 1) === '½ tsp sesame seeds');
  check('unicode ¼ normalises then displays ¼', F('¼ avocado', 1) === '¼ avocado');
  check('scale unquantified unchanged', F('salt & pepper to taste', 2) === 'salt & pepper to taste');
  check('factor 1 leaves metric (no double)', F('16 oz turkey', 1) === '455 g turkey');
}

if (sandbox._normRecipeName) {
  const N = sandbox._normRecipeName;
  check('normName strips (fat-loss) suffix', N('Sweet Potato Cottage Pie (fat-loss)') === N('Sweet Potato Cottage Pie'));
  check('normName strips (dairy-free)', N('Eggplant Lasagne (dairy-free, fat-loss)') === 'eggplant lasagne');
  check('normName lowercases + trims punctuation', N('6-ingredient Turkey Nourish Bowl!') === '6 ingredient turkey nourish bowl');
}

// ── Layer 5: desktop Today layout (added v5.74-v5.76) ──────────────────
// Context: the >=1200px Today grid was rebuilt so cards size to their content
// instead of scrolling inside fixed 460px rows. These checks pin the pieces
// that broke, or nearly broke, during that rebuild.

const desktopBlock = (html.match(/@media \(min-width: 1200px\)\s*\{[\s\S]*?\n\}/) || [''])[0];
const gridCellRule = /#today-left-top, #todo-work-card, #focus-card, #todo-personal-card, #today-habits-card \{([^}]*)\}/;
const gridCellDecls = (html.match(gridCellRule) || ['',''])[1];

check('>=1200px Today block present', desktopBlock.length > 0);
check('Today rows auto-sized, not fixed height', /grid-template-rows:\s*auto auto auto/.test(desktopBlock));
check('no --trh fixed row variable remains', !/--trh/.test(html));
check('Today cells do not scroll internally', !/overflow-y:\s*auto/.test(gridCellDecls));

// THE v5.75 REGRESSION. Swapping overflow-y:auto for overflow:visible removed
// the scroll container, so each grid item's automatic minimum size reverted to
// its min-content width. One pasted URL then set the floor for a whole column,
// pushed the grid past #app's 1040px cap, and produced a page-level horizontal
// scrollbar. min-width:0 restores the zero floor. Do not remove it.
check('grid cells declare min-width: 0 (horizontal overflow guard)', /min-width:\s*0/.test(gridCellDecls));

// Second half of the same guard: min-width:0 lets the column shrink, but long
// unbreakable text still needs somewhere to go.
const focusTextRule = (html.match(/\.focus-item-text \{([^}]*)\}/) || ['',''])[1];
check('focus item text breaks long strings', /overflow-wrap:\s*anywhere/.test(focusTextRule));
check('focus item text can shrink', /min-width:\s*0/.test(focusTextRule));
check('pasted URLs still truncate with ellipsis', (html.match(/white-space:nowrap;overflow:hidden;text-overflow:ellipsis/g) || []).length >= 2);

// Grid placement must survive edits to the block above it.
['#today-left-top', '#todo-work-card', '#focus-card', '#todo-personal-card', '#today-habits-card']
  .forEach(id => check(`grid placement kept for ${id}`, new RegExp(id + '\\s+\\{?[^\\n]*grid-column').test(desktopBlock)));

// Shell centring (v5.75) and the widths it depends on.
check('shell offset variable defined', /--shell-left: max\(240px, calc\(240px \+ \(100% - 1280px\) \/ 2\)\)/.test(html));
check('#app uses the shell offset, not a hardcoded left pin', /#app \{ margin-left: var\(--shell-left\)/.test(html) && !/#app \{ margin-left: 240px/.test(html));
check('user bar tracks the same offset', /#user-bar, #update-banner \{ margin-left: var\(--shell-left\); \}/.test(html));
check('1040px content cap retained', /#app \{ margin-left: var\(--shell-left\); margin-right: auto; max-width: 1040px/.test(html));
check('view toggle width capped', /\.today-view-toggle \{[^}]*max-width: 340px/.test(html));

// Pomodoro header collided with its mode pills in a ~336px column (v5.74).
check('pomo header wraps instead of colliding', /\.pomo-header \{[^}]*flex-wrap: wrap/.test(html));
check('pomo pills do not break mid-label', /\.pomo-mode-pill \{[^}]*white-space: nowrap/.test(html));

// ── Layer 6: auth is sacred ────────────────────────────────────────────
check('no auth bypass flag', !/(AUTH_DISABLED|SKIP_AUTH|BYPASS_AUTH)\s*=\s*true/.test(html));
check('session token persistence retained', /localStorage/.test(html));

// ── Layer 7: build stamp consistent across all three locations ─────────
const _bv = (html.match(/const BUILD_VERSION = '([^']+)'/) || [])[1];
const _bd = (html.match(/const BUILD_DISPLAY = '([^']+)'/) || [])[1];
const _bb = (html.match(/const BUILD = '([^']+)'/) || [])[1];
check('BUILD combines version + display', _bb === `${_bv} · ${_bd}`);
check('footer stamp matches constants', html.includes(`Lumio ${_bv} · ${_bd}</div>`));
check('settings stamp matches version', html.includes(`id="settings-version-num">Lumio ${_bv}<`));

// ── Known ceiling ──────────────────────────────────────────────────────
// These are static assertions against source text. They prove a declaration is
// present; they cannot prove the page lays out. v5.75 passed every check in
// this file and still shipped a horizontal scrollbar. Catching that class of
// bug needs a headless browser measuring scrollWidth against clientWidth.

// ── Layer 8: per-recipe baseServings (added v5.77) ─────────────────────
// Bug: a self-heal forced every saved recipe's baseServings to 1, on the
// assumption that Centr lists ingredients per single serving. It doesn't — the
// count is stated as the first method line ("based on 2 servings"). Of 48 saved
// recipes, 25 declare 2, one 3, two 4, one 5, and 19 declare nothing (1).
// Forcing 1 doubled every 2-serving recipe's displayed quantities.

check('blanket baseServings self-heal removed', !/baseServings !== 1/.test(html));
check('DEFAULT_RECIPE_SERVINGS constant removed', !/DEFAULT_RECIPE_SERVINGS/.test(html));
check('deriveBaseServings() exists', /function deriveBaseServings\s*\(/.test(html));
check('migrateRecipeBaseServings() exists', /function migrateRecipeBaseServings\s*\(/.test(html));
check('migration is version-guarded', /recipeBaseMigration \|\| 0\) >= RECIPE_BASE_MIGRATION/.test(html));
check('migration runs from renderSavedRecipes', /migrateRecipeBaseServings\(\);/.test(html));
check('stepper defaults to the recipe base', !/recipeServings\[recipe\.id\] != null \? recipeServings\[recipe\.id\] : \d/.test(html));

const derive = extractFn('deriveBaseServings', mainScript);
if (!derive) { check('deriveBaseServings extractable', false); }
else {
  const D = new Function(derive + '\nreturn deriveBaseServings;')();
  const m = (...lines) => ({ method: lines });
  // Real markers taken verbatim from the 14 Nov export.
  check('derive: "based on 2 servings" -> 2', D(m('based on 2 servings', 'Heat a skillet.')) === 2);
  check('derive: "Makes 3 portions." -> 3', D(m('Makes 3 portions.')) === 3);
  check('derive: "based on 4 servings" -> 4', D(m('based on 4 servings')) === 4);
  check('derive: "based on 5 servings" -> 5', D(m('based on 5 servings')) === 5);
  check('derive: unmarked breakfast -> 1', D(m('Toast the bread.', 'Poach the eggs.')) === 1);
  check('derive: no method at all -> 1', D({}) === 1);
  check('derive: empty method -> 1', D(m()) === 1);
  check('derive: case-insensitive', D(m('BASED ON 2 SERVINGS')) === 2);
  check('derive: absurd count clamped to 1', D(m('based on 99 servings')) === 1);
  check('derive: ignores unrelated numbers', D(m('Cook for 2 minutes, then rest 3 minutes.')) === 1);
}

// End-to-end: the turkey bowl is written for 2 servings. At the stepper's
// default the quantity must equal what Centr printed, not double it.
if (sandbox.formatIngredient) {
  const F = sandbox.formatIngredient;
  const base = 2, servings = 2;                 // default stepper === base
  check('turkey at default servings stays 455 g', F('16 oz ground turkey', servings / base) === '455 g ground turkey');
  check('turkey halved for one serving', F('16 oz ground turkey', 1 / base) === '230 g ground turkey');
  check('turkey doubled for four servings', F('16 oz ground turkey', 4 / base) === '910 g ground turkey');
  check('single-serve recipe unscaled at default', F('3 large eggs', 1 / 1) === '3 large eggs');
}

// ── Layer 9: week-plan / shopping-list base resolution (added v5.78) ───
// v5.77 stamped baseServings onto savedRecipes only. weekPlan holds a detached
// snapshot of each recipe with no baseServings at all, so the shopping list fell
// back to 1 and billed a whole multi-serve recipe to a single day.

check('recipeBase() helper exists', /function recipeBase\s*\(/.test(html));
// The single permitted fallback lives inside recipeBase() itself, for recipes
// with no method text. Call sites must not reimplement it.
check('only recipeBase() falls back to a raw baseServings', (html.match(/baseServings \|\| 1/g) || []).length === 1);
check('shopping list resolves base via helper', /counts\[rid\] \/ recipeBase\(recipe\)/.test(html));
check('saved card resolves base via helper', /const base = recipeBase\(recipe\);/.test(html));
check('stepper resolves base via helper', /const base = recipeBase\(r\);/.test(html));

const rb = extractFn('recipeBase', mainScript);
const dv = extractFn('deriveBaseServings', mainScript);
if (!rb || !dv) { check('recipeBase extractable', false); }
else {
  const B = new Function(dv + '\n' + rb + '\nreturn recipeBase;')();
  // A weekPlan snapshot: carries method, never carries baseServings.
  const snap = (...lines) => ({ name: 'snap', method: lines });
  check('base: weekPlan snapshot derives 2 from its method', B(snap('based on 2 servings', 'Cook.')) === 2);
  check('base: weekPlan snapshot derives 3 portions', B(snap('Makes 3 portions.')) === 3);
  check('base: unmarked snapshot is 1', B(snap('Toast the bread.')) === 1);
  // Precedence is deliberate: the declared marker beats a stamped value, because
  // weekPlan snapshots carry stale stamps that contradict the recipe (four of
  // five stamped snapshots in the 14 Nov export did). A stamp is only used when
  // there is no method text to read.
  check('base: declared marker beats a stale stamp', B({ baseServings: 1, method: ['based on 2 servings'] }) === 2);
  check('base: unmarked method beats a stale stamp of 2', B({ baseServings: 2, method: ['Poach the eggs.'] }) === 1);
  check('base: stamp used when there is no method', B({ baseServings: 3 }) === 3);
  check('base: stamp used when method is empty', B({ baseServings: 4, method: [] }) === 4);
  check('base: null recipe is 1', B(null) === 1);
  check('base: no method and no stamp is 1', B({ name: 'bare' }) === 1);
}

// The arithmetic the shopping list performs: factor = days planned / base.
if (sandbox.formatIngredient) {
  const F = sandbox.formatIngredient;
  const base = 2; // turkey bowl, declared "based on 2 servings"
  check('plan: 2-serve recipe on 1 day buys half', F('16 oz ground turkey', 1 / base) === '230 g ground turkey');
  check('plan: 2-serve recipe on 2 days buys the full amount', F('16 oz ground turkey', 2 / base) === '455 g ground turkey');
  check('plan: 2-serve recipe on 4 days buys double', F('16 oz ground turkey', 4 / base) === '910 g ground turkey');
}

// ── Layer 10: day-card servings (added v5.79) ──────────────────────────
// The week-plan day card rendered ingredients with a hardcoded factor of 1, so
// it printed the full multi-serve quantities under a "Per serving" heading.
// A day card is one serving of the recipe.

check('day card scales by 1/recipeBase', /const dayFactor = 1 \/ recipeBase\(recipe\);/.test(html));
check('day card uses dayFactor, not a hardcoded 1', /formatIngredient\(ing, dayFactor\)/.test(html));
check('no hardcoded formatIngredient(ing,1) remains', !/formatIngredient\(ing,\s*1\)/.test(html));
check('day card labels its serving count', /Ingredients \(1 serving\)/.test(html));

if (sandbox.formatIngredient) {
  const F = sandbox.formatIngredient;
  // Turkey bowl declares 2 servings; one day card must show half.
  check('day card: 2-serve turkey shows 230 g', F('16 oz ground turkey', 1 / 2) === '230 g ground turkey');
  check('day card: 3-serve recipe shows a third', F('15 oz beef', 1 / 3) === '140 g beef');
  check('day card: 1-serve recipe is unchanged', F('3 large eggs', 1 / 1) === '3 large eggs');
}

// ── Layer 11: hand-added recipe suggestions (added v5.80) ──────────────
// The Centr scraper stopped, so recipes transcribed from recipe cards live in
// MANUAL_SUGGESTIONS and must appear in Suggestions even with no scraped pool.

check('MANUAL_SUGGESTIONS list present', /const MANUAL_SUGGESTIONS = \[/.test(mainScript));
check('suggestions render with no scraped pool', /if \(!hasPool && MANUAL_SUGGESTIONS\.length === 0\)/.test(mainScript) && /MANUAL_SUGGESTIONS\.forEach\(r =>/.test(mainScript));
check('scraped pool only read when present', /if \(hasPool\) Object\.values\(pool\.weekPlan\)/.test(mainScript) && /hasPool && pool\.scrapedAt/.test(mainScript));
try {
  const block = mainScript.match(/const MANUAL_SUGGESTIONS = \[[\s\S]*?\n\];/);
  const list = new Function(block[0] + '\nreturn MANUAL_SUGGESTIONS;')();
  const derive = new Function(extractFn('deriveBaseServings', mainScript) + '\nreturn deriveBaseServings;')();
  const ids = list.map(r => r.id);
  check('manual suggestions: ids unique', new Set(ids).size === ids.length);
  check('manual suggestions: all flagged manual', list.every(r => r.manual === true));
  check('manual suggestions: every recipe complete', list.every(r => r.name && r.meal && r.calories > 0 && r.protein > 0 && r.ingredients.length > 0 && r.method.length > 1));
  check('manual suggestions: every recipe declares its servings', list.every(r => /based on \d+ servings?|makes \d+ portions?|serves \d+/i.test(r.method[0])));
check('manual suggestions: every photo path exists in the repo', list.every(r => !r.scrapedImageUrl || require('fs').existsSync(require('path').join(require('path').dirname(path), r.scrapedImageUrl))));
  check('manual photos backfill onto already-saved copies', /MANUAL_SUGGESTIONS\.forEach\(r => \{ if \(r\.name && r\.scrapedImageUrl\) lookup/.test(mainScript));
  const beef = list.find(r => r.id === 'hf-seared-beef-rump-mexican-black-beans');
  check('beef rump recipe present', !!beef);
  if (beef) {
    check('beef rump: written for 2 servings', derive(beef) === 2);
    check('beef rump: 437 kcal, 49.4 g protein per serving', beef.calories === 437 && beef.protein === 49.4);
    check('beef rump: 300 g beef for 2', beef.ingredients.includes('300 g beef rump'));
    check('beef rump: has its photo', beef.scrapedImageUrl === 'img/hf-seared-beef-rump.jpg');
    if (sandbox.formatIngredient) check('beef rump: card shows 300 g as written', sandbox.formatIngredient('300 g beef rump', 1) === '300 g beef rump');
  }
  const peri = list.find(r => r.id === 'hf-peri-peri-beef-herby-mayo-salad');
  check('peri-peri beef salad present', !!peri);
  if (peri) {
    check('peri-peri: written for 2 servings', derive(peri) === 2);
    check('peri-peri: 785 kcal, 45.9 g protein per serving', peri.calories === 785 && peri.protein === 45.9);
    check('peri-peri: 15–25 min time from card close-up', /Prep 15–25 mins/.test(peri.method[0]));
    check('peri-peri: 250 g beef strips for 2', peri.ingredients.includes('250 g beef strips'));
    check('peri-peri: has its photo', peri.scrapedImageUrl === 'img/hf-peri-peri-beef-salad.jpg');
  }
  const pork = list.find(r => r.id === 'hf-sweet-chilli-pork-stir-fry');
  check('sweet chilli pork present', !!pork);
  if (pork) {
    check('pork: written for 2 servings', derive(pork) === 2);
    check('pork: 726 kcal, 35.9 g protein per serving', pork.calories === 726 && pork.protein === 35.9);
    check('pork: 2 tsp soy sauce, 3 tbsp water (card close-up)', pork.ingredients.includes('2 tsp soy sauce') && pork.ingredients.includes('3 tbsp water'));
    check('pork: 250 g pork mince for 2', pork.ingredients.includes('250 g pork mince'));
    check('pork: has its photo', pork.scrapedImageUrl === 'img/hf-sweet-chilli-pork-stir-fry.jpg');
  }
  const chick = list.find(r => r.id === 'hf-baked-pesto-parmesan-crusted-chicken');
  check('pesto-Parmesan chicken present', !!chick);
  if (chick) {
    check('chicken: written for 2 servings', derive(chick) === 2);
    check('chicken: 683 kcal, 50.1 g protein per serving', chick.calories === 683 && chick.protein === 50.1);
    check('chicken: ½ tsp honey (card close-up)', chick.ingredients.includes('½ tsp honey'));
    check('chicken: 330 g chicken breast for 2', chick.ingredients.includes('330 g chicken breast'));
    check('chicken: has its photo', chick.scrapedImageUrl === 'img/hf-pesto-parmesan-chicken.jpg');
  }
  const moro = list.find(r => r.id === 'hf-moroccan-honey-glazed-chicken');
  check('Moroccan honey chicken present', !!moro);
  if (moro) {
    check('Moroccan: written for 2 servings', derive(moro) === 2);
    check('Moroccan: 645 kcal, 49.6 g protein per serving', moro.calories === 645 && moro.protein === 49.6);
    check('Moroccan: 330 g chicken breast for 2', moro.ingredients.includes('330 g chicken breast'));
    check('Moroccan: has its photo', moro.scrapedImageUrl === 'img/hf-moroccan-honey-chicken.jpg');
    if (sandbox.formatIngredient) check('Moroccan: ¾ cup water shows in ml', sandbox.formatIngredient('¾ cup water', 1) === '175 ml water');
  }
} catch (e) { fails.push('manual suggestions extraction: ' + e.message); fail++; }

// ── v5.89: Train tab (A/B/C program) + macro targets ──
check('train: nav button present', /id="nav-train"/.test(html));
check('train: page container present', /id="page-train"/.test(html) && /id="train-content"/.test(html));
check('train: showPage routes to renderTrain', /if \(name === 'train'\) renderTrain\(\)/.test(mainScript));
check('train: Today card container present', /id="today-train-card"/.test(html));
check('train: renderToday renders the train card', (extractFn('renderToday', mainScript) || '').includes('renderTodayTrainCard()'));
check('train: state model has train + nutrition', /train: \{ log: \{\}, checks: \{\}, videos: \{\} \}/.test(mainScript) && /nutrition: \{ weightKg: null, calories: 1950/.test(mainScript));
['renderTrain','trainExerciseHTML','trainSectionHead','trainCheckRowHTML','renderTodayTrainCard','getNutritionTargets','openNutritionModal','saveNutrition','macroBarHTML','trainHistoryHTML']
  .forEach(n => check(`train: function ${n} survived edits`, new RegExp(`function ${n}\\s*\\(`).test(mainScript)));
['trainToggleCheck','trainPickSession','trainSetMode','trainSwap','trainSetField','trainToggleSet','trainSetPain','trainPinVideo','trainClearVideo','trainFinish','trainShoulderCheck','saveNutrition']
  .forEach(n => check(`train: ${n} saves to Supabase`, (extractFn(n, mainScript) || '').includes('saveToSupabase()')));
check('train: page shows Warm-up, Workout and Stretch headings', /trainSectionHead\('warm', '1', 'Warm-up'/.test(mainScript) && /trainSectionHead\('work', '2', 'Workout'/.test(mainScript) && /trainSectionHead\('stretch', '3', 'Stretch'/.test(mainScript));
check('train: card shows last time line', /Last time \(\$\{trainDateLabel\(last\.dk\)\}\)/.test(mainScript));
check('train: ticking a set fills reps + weight from last time', (f => f.includes('trainSetDefaults(') && f.includes('s.r = d.r') && f.includes('s.w = d.w'))(extractFn('trainToggleSet', mainScript) || ''));
check('timer: start button + sticky running bar', /onclick="trainStart\(\)">▶ Start workout/.test(mainScript) && /class="tx-timerbar"/.test(mainScript));
check('timer: start time is saved (survives leaving the app)', (f => f.includes('day.startedAt = new Date().toISOString()') && f.includes('saveToSupabase()'))(extractFn('trainStart', mainScript) || ''));
check('timer: only Finish stops it', (extractFn('trainFinish', mainScript) || '').includes('day.finishedAt = now') && !/finishedAt\s*=/.test(extractFn('trainToggleSet', mainScript) + extractFn('trainSetMode', mainScript) + extractFn('trainPickSession', mainScript) + extractFn('renderTrain', mainScript)));
check('timer: clock catches up when returning to the app', /addEventListener\('visibilitychange', \(\) => \{ if \(!document\.hidden\) trainEnsureTicker\(\); \}\)/.test(mainScript));
check('videos: warm-up/stretch rows include a YouTube link', (extractFn('trainCheckRowHTML', mainScript) || '').includes('trainVideoHTML('));
['trainStart','trainResume','trainPinCheckVideo'].forEach(n => check(`timer/videos: ${n} saves to Supabase`, (extractFn(n, mainScript) || '').includes('saveToSupabase()')));
check('nutrition: modal present', /id="modal-nutrition"/.test(html) && /id="nt-weight"/.test(html));
check('nutrition: food total uses live targets (no hardcoded 1950)', !/const target = 1950;/.test(mainScript) && /const nt = getNutritionTargets\(\);\s*const target = nt\.calories;/.test(mainScript));
check('nutrition: food total shows carbs + fat bars', /macroBarHTML\('Carbs'/.test(mainScript) && /macroBarHTML\('Fat'/.test(mainScript));
check('nutrition: auto-planner prompt includes macro targets', /\$\{nt\.protein\} g protein/.test(mainScript) && !/\$\{CALORIE_TARGET\}/.test(mainScript));

try {
  const start = mainScript.indexOf('// ══ Train:');
  const end = mainScript.indexOf('// ── State access ──');
  const T = new Function(mainScript.slice(start, end) +
    '\nreturn { TRAIN_DAYS, TRAIN_SESSIONS, TRAIN_EX, TRAIN_WARMUP, TRAIN_STRETCH, TRAIN_MAX_MIN, addDaysDk, trainSessionForDow, trainSessionExercises, trainEstimateMinutes, trainFormatSets, trainSetDefaults, trainElapsedSec, trainFormatDuration, calcMacroTargets, youtubeId, trainLastPerformance, trainLastSessionDk, trainShoulderFlag, trainSuggest };')();
  // schedule
  check('train: Mon=A, Wed=B, Fri=C', T.trainSessionForDow(1) === 'A' && T.trainSessionForDow(3) === 'B' && T.trainSessionForDow(5) === 'C');
  check('train: Tue/Sun are rest days', T.trainSessionForDow(2) === null && T.trainSessionForDow(0) === null);
  // library integrity
  const ids = Object.keys(T.TRAIN_SESSIONS).flatMap(k => T.trainSessionExercises(k));
  check('train: every exercise has gym + bands versions with cues and mistakes',
    ids.every(id => { const e = T.TRAIN_EX[id]; return e && ['gym','bands'].every(v => e[v] && e[v].name && e[v].cues.length >= 3 && e[v].mistakes.length >= 1); }));
  check('train: every exercise has sets and a rep or time range', ids.every(id => { const e = T.TRAIN_EX[id]; return e.sets > 0 && (Array.isArray(e.reps) || Array.isArray(e.time)); }));
  check('train: no paused shoulder exercises (upright row, behind-neck, dips)',
    !Object.values(T.TRAIN_EX).some(e => /upright row|behind.the.neck|\bdips?\b/i.test(e.gym.name + e.bands.name)));
  check('train: warm-up has cardio + shoulder prep (external rotation, wall slide)', ['w-cardio','w-er','w-wallslide'].every(id => T.TRAIN_WARMUP.some(w => w.id === id)));
  check('train: warm-up and stretch items all have a dose and cues', [...T.TRAIN_WARMUP, ...T.TRAIN_STRETCH].every(x => x.name && x.dose && x.sec > 0 && x.cues.length >= 2));
  check('train: chest stretch keeps elbow below shoulder height', /BELOW shoulder height/.test(T.TRAIN_STRETCH.find(x => x.id === 's-chest').cues.join(' ')));
  Object.keys(T.TRAIN_SESSIONS).forEach(k => {
    const est = T.trainEstimateMinutes(k);
    check(`train: Day ${k} warm-up + workout fits in 30 min (${est.total})`, est.total <= T.TRAIN_MAX_MIN && est.warm >= 4);
    check(`train: Day ${k} is two supersets of two`, T.TRAIN_SESSIONS[k].blocks.length === 2 && T.TRAIN_SESSIONS[k].blocks.every(b => b.exercises.length === 2 && b.rounds === 3));
  });
  check('train: stretching is separate from the 30 min', T.trainEstimateMinutes('A').stretch >= 5 && T.trainEstimateMinutes('A').total === T.trainEstimateMinutes('A').warm + T.trainEstimateMinutes('A').work);
  // remembering last time
  const lastTop = { sets: [{w:'14',r:'12',done:true},{w:'14',r:'11',done:true},{w:'14',r:'10',done:true}] };
  check('memory: last time formatted as weight × reps', T.trainFormatSets(lastTop.sets, 'kg') === '14 kg × 12, 11, 10');
  check('memory: mixed weights listed per set', T.trainFormatSets([{w:'14',r:'12',done:true},{w:'16',r:'8',done:true}], 'kg') === '14kg×12, 16kg×8');
  check('memory: bands formatted by colour', T.trainFormatSets([{w:'red',r:'12',done:true}], 'band') === 'red × 12');
  const sugStay = T.trainSuggest(T.TRAIN_EX['db-bench'], 'gym', lastTop, false);
  const d1 = T.trainSetDefaults(lastTop, sugStay, 1);
  check('memory: set 2 pre-fills last weight and last reps', d1.w === '14' && d1.r === '11');
  // workout timer
  check('timer: not started → 0', T.trainElapsedSec({}, Date.now()) === 0 && T.trainElapsedSec(null, 0) === 0);
  const t0 = Date.parse('2026-12-23T07:00:00Z');
  check('timer: running uses now', T.trainElapsedSec({ startedAt: '2026-12-23T07:00:00Z' }, t0 + 754000) === 754);
  check('timer: finished ignores now', T.trainElapsedSec({ startedAt: '2026-12-23T07:00:00Z', finishedAt: '2026-12-23T07:26:41Z' }, t0 + 99999999) === 1601);
  check('timer: format m:ss', T.trainFormatDuration(754) === '12:34' && T.trainFormatDuration(5) === '0:05');
  check('timer: format h:mm:ss', T.trainFormatDuration(3725) === '1:02:05');
  check('videos: every warm-up and stretch item has a YouTube search', [...T.TRAIN_WARMUP, ...T.TRAIN_STRETCH].every(x => typeof x.q === 'string' && x.q.length > 5));
  check('memory: first time leaves boxes empty', (d => d.w === '' && d.r === '')(T.trainSetDefaults(null, { load: null }, 0)));
  check('memory: progression pre-fills the new weight', T.trainSetDefaults({ sets: [{w:'14',r:'12',done:true},{w:'14',r:'12',done:true},{w:'14',r:'12',done:true}] }, { load: 16 }, 0).w === '16');
  // dates
  check('train: addDaysDk crosses year', T.addDaysDk('2026-12-31', 1) === '2027-01-01');
  check('train: addDaysDk back across Feb', T.addDaysDk('2026-03-01', -1) === '2026-02-28');
  // macros
  const m1 = T.calcMacroTargets(80, 1950);
  check('macros: 80 kg / 1950 kcal → 144 P, 54 F, 222 C', m1.protein === 144 && m1.fat === 54 && m1.carbs === 222 && m1.calories === 1950);
  const m2 = T.calcMacroTargets(null, 2000);
  check('macros: no weight → protein 30% of calories', m2.protein === 150 && m2.fat === 56 && m2.carbs === 224);
  check('macros: carbs never negative', T.calcMacroTargets(200, 1200).carbs === 0);
  // youtube links
  check('video: watch URL', T.youtubeId('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10') === 'dQw4w9WgXcQ');
  check('video: youtu.be + shorts', T.youtubeId('https://youtu.be/dQw4w9WgXcQ?si=x') === 'dQw4w9WgXcQ' && T.youtubeId('https://youtube.com/shorts/dQw4w9WgXcQ') === 'dQw4w9WgXcQ');
  check('video: junk rejected', T.youtubeId('https://example.com/abc') === null && T.youtubeId('') === null && T.youtubeId('javascript:alert(1)') === null);
  // progression
  const bench = T.TRAIN_EX['db-bench'];
  const top = { sets: [{w:'14',r:'12',done:true},{w:'14',r:'12',done:true},{w:'14',r:'12',done:true}] };
  const part = { sets: [{w:'14',r:'12',done:true},{w:'14',r:'10',done:true},{w:'14',r:'9',done:true}] };
  check('progress: all sets at top of range → add increment', T.trainSuggest(bench, 'gym', top, false).load === 16);
  check('progress: missed reps → stay at weight', T.trainSuggest(bench, 'gym', part, false).load === 14);
  check('progress: shoulder flag drops shoulder exercise ~10%', T.trainSuggest(bench, 'gym', top, true).load === 12);
  check('progress: shoulder flag ignores non-shoulder exercise', T.trainSuggest(T.TRAIN_EX['goblet-squat'], 'gym', top, true).load === 16);
  check('progress: no history → no load, first-time message', T.trainSuggest(bench, 'gym', null, false).load === null);
  check('progress: bands all-top → stronger band', /stronger band/.test(T.trainSuggest(bench, 'bands', { sets: top.sets.map(s => ({...s, w:'red'})) }, false).msg));
  check('progress: timed exercise message', /add 10s/i.test(T.trainSuggest({ sets: 3, time: [30, 45], inc: 0 }, 'gym', { sets: [{r:'45',done:true},{r:'45',done:true},{r:'45',done:true}] }, false).msg));
  // history + shoulder flag
  const log = {
    '2026-12-14': { session:'A', mode:'gym', ex: { 'db-bench': { sets: [{w:'12',r:'12',done:true}], pain: 2 } } },
    '2026-12-16': { session:'B', mode:'bands', ex: { 'db-bench': { sets: [{w:'red',r:'12',done:true}] } } },
    '2026-12-18': { session:'C', mode:'gym', ex: { 'floor-press': { sets: [{w:'14',r:'10',done:true}], pain: 3 } } },
  };
  check('history: last gym bench skips the bands session', (T.trainLastPerformance(log, 'db-bench', 'gym', '2026-12-21') || {}).dk === '2026-12-14');
  check('history: last bands bench found', (T.trainLastPerformance(log, 'db-bench', 'bands', '2026-12-21') || {}).dk === '2026-12-16');
  check('history: last session date', T.trainLastSessionDk(log, '2026-12-21') === '2026-12-18');
  check('flag: pain 3 + no check → not flagged', T.trainShoulderFlag(log, {}, '2026-12-21') === false);
  check('flag: "worse" morning after → flagged', T.trainShoulderFlag(log, { '2026-12-19': 'worse' }, '2026-12-21') === true);
  check('flag: old "worse" before last session → not flagged', T.trainShoulderFlag(log, { '2026-12-15': 'worse' }, '2026-12-21') === false);
  const log2 = JSON.parse(JSON.stringify(log)); log2['2026-12-18'].ex['floor-press'].pain = 6;
  check('flag: pain ≥5 last session → flagged', T.trainShoulderFlag(log2, {}, '2026-12-21') === true);
} catch (e) { fails.push('train extraction: ' + e.message); fail++; }

// ── Report ─────────────────────────────────────────────────────────────
console.log(`\n${pass} passed, ${fail} failed (${pass+fail} total)\n`);
if (fail) {
  console.log('FAILURES:');
  fails.forEach(f => console.log('  ❌ ' + f));
  console.log('\n❌ Regressions detected — do not deliver.');
  process.exit(1);
} else {
  console.log('✅ All checks passed — safe to deliver.');
}
