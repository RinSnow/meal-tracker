import {
  Activity,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  ClipboardPlus,
  Database,
  Library,
  Plus,
  RotateCcw,
  Search,
  Scale,
  Trash2,
  Utensils,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';

type MacroMap = Record<string, number>;

type MealPayload = {
  meal: string;
  ingredients: string[];
  macros: MacroMap;
  raw: Record<string, unknown>;
};

type MealEntry = MealPayload & {
  id: string;
  date: string;
  createdAt: string;
};

type MealTemplate = MealPayload & {
  id: string;
  updatedAt: string;
  usedCount: number;
};

type StoredData = {
  meals: MealEntry[];
  templates: MealTemplate[];
  weights: Record<string, number>;
};

type ViewKey = 'overview' | 'day' | 'library';

const STORAGE_KEY = 'intake-tracker-v1';
const preferredMacroOrder = ['calories_kcal', 'protein_g', 'carbs_g', 'fat_g', 'fiber_g'];

const starterMealJson = `[
  {
    "meal": "egg_dinner",
    "ingredients": [
      "4 large eggs",
      "37g San Rafael Balanceada turkey ham",
      "15g Aguascalientes butter",
      "18g Menonita cheese"
    ],
    "calories_kcal": 495,
    "protein_g": 35,
    "carbs_g": 3.5,
    "fat_g": 38.5,
    "fiber_g": 0
  },
  {
    "meal": "protein_shake",
    "ingredients": [
      "1 scoop whey protein",
      "250ml milk"
    ],
    "calories_kcal": 260,
    "protein_g": 34,
    "carbs_g": 16,
    "fat_g": 6
  }
]`;

function createId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function getDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function addDays(dateKey: string, amount: number) {
  const date = new Date(`${dateKey}T12:00:00`);
  date.setDate(date.getDate() + amount);
  return getDateKey(date);
}

function formatDay(dateKey: string, weekday: Intl.DateTimeFormatOptions['weekday'] = 'long') {
  return new Intl.DateTimeFormat('en', {
    weekday,
    month: 'long',
    day: 'numeric',
  }).format(new Date(`${dateKey}T12:00:00`));
}

function emptyData(): StoredData {
  return {
    meals: [],
    templates: [],
    weights: {},
  };
}

function normalizeStoredData(parsed: unknown): StoredData {
  const data = parsed && typeof parsed === 'object' ? (parsed as Partial<StoredData>) : null;

  return {
    meals: Array.isArray(data?.meals) ? data.meals : [],
    templates: Array.isArray(data?.templates) ? data.templates : [],
    weights: data?.weights && typeof data.weights === 'object' ? data.weights : {},
  };
}

async function loadStoredData(): Promise<StoredData> {
  try {
    if (window.intakeStore) {
      return normalizeStoredData(await window.intakeStore.load());
    }

    const stored = window.localStorage.getItem(STORAGE_KEY);

    if (!stored) {
      return emptyData();
    }

    const parsed = JSON.parse(stored) as Partial<StoredData>;
    return normalizeStoredData(parsed);
  } catch {
    return emptyData();
  }
}

async function saveStoredData(data: StoredData) {
  if (window.intakeStore) {
    await window.intakeStore.save(data);
    return;
  }

  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

function parseMealObject(value: unknown, index?: number): MealPayload {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(index === undefined ? 'The JSON needs to be a meal object.' : `Meal ${index + 1} needs to be an object.`);
  }

  const parsed = value as Record<string, unknown>;
  const meal = typeof parsed.meal === 'string' ? parsed.meal.trim() : '';
  const ingredients = Array.isArray(parsed.ingredients)
    ? parsed.ingredients.filter((item): item is string => typeof item === 'string')
    : [];

  if (!meal) {
    throw new Error(index === undefined ? 'The JSON needs a non-empty "meal" field.' : `Meal ${index + 1} needs a non-empty "meal" field.`);
  }

  const macros = Object.fromEntries(
    Object.entries(parsed).filter(([key, value]) => {
      return key !== 'meal' && key !== 'ingredients' && typeof value === 'number' && Number.isFinite(value);
    }),
  ) as MacroMap;

  if (Object.keys(macros).length === 0) {
    throw new Error(
      index === undefined
        ? 'Add at least one numeric macro, like "calories_kcal": 495.'
        : `Meal ${index + 1} needs at least one numeric macro, like "calories_kcal": 495.`,
    );
  }

  return {
    meal,
    ingredients,
    macros,
    raw: parsed,
  };
}

function parseMealJson(input: string): MealPayload[] {
  const trimmedInput = input.trim();
  let parsed: unknown;

  try {
    parsed = JSON.parse(trimmedInput) as unknown;
  } catch {
    parsed = JSON.parse(`[${trimmedInput}]`) as unknown;
  }

  const meals = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === 'object' && Array.isArray((parsed as Record<string, unknown>).meals)
      ? ((parsed as Record<string, unknown>).meals as unknown[])
      : [parsed];

  if (meals.length === 0) {
    throw new Error('Add at least one meal object.');
  }

  return meals.map((meal, index) => parseMealObject(meal, meals.length > 1 ? index : undefined));
}

function sortMacros(keys: string[]) {
  return [...keys].sort((a, b) => {
    const aIndex = preferredMacroOrder.indexOf(a);
    const bIndex = preferredMacroOrder.indexOf(b);

    if (aIndex !== -1 || bIndex !== -1) {
      return (aIndex === -1 ? 999 : aIndex) - (bIndex === -1 ? 999 : bIndex);
    }

    return a.localeCompare(b);
  });
}

function formatMacroLabel(key: string) {
  return key
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase())
    .replace(/\bKcal\b/, 'kcal')
    .replace(/\bMg\b/, 'mg')
    .replace(/\bG\b/, 'g');
}

function macroUnit(key: string) {
  const match = key.match(/_([a-zA-Z]+)$/);
  return match ? match[1] : '';
}

function formatNumber(value: number) {
  return new Intl.NumberFormat('en', {
    maximumFractionDigits: value % 1 === 0 ? 0 : 1,
  }).format(value);
}

function macroTotals(meals: MealEntry[]) {
  return meals.reduce<MacroMap>((totals, meal) => {
    Object.entries(meal.macros).forEach(([key, value]) => {
      totals[key] = (totals[key] ?? 0) + value;
    });
    return totals;
  }, {});
}

function average(values: number[]) {
  if (values.length === 0) {
    return 0;
  }

  return values.reduce((total, value) => total + value, 0) / values.length;
}

function formatOptionalMacro(value: number | undefined, unit: string) {
  return value === undefined ? '--' : `${formatNumber(value)} ${unit}`;
}

function formatWeightChange(value: number | undefined) {
  if (value === undefined) {
    return '--';
  }

  if (value === 0) {
    return '0 kg';
  }

  return `${value > 0 ? '+' : ''}${formatNumber(value)} kg`;
}

function macroSummary(macros: MacroMap, limit = 4) {
  return sortMacros(Object.keys(macros))
    .slice(0, limit)
    .map((key) => {
      const unit = macroUnit(key);
      const label = formatMacroLabel(key).replace(/ (kcal|g|mg)$/i, '');
      return `${formatNumber(macros[key])}${unit ? ` ${unit}` : ''} ${label}`;
    })
    .join(' / ');
}

function upsertTemplate(templates: MealTemplate[], payload: MealPayload, incrementUsedCount: boolean) {
  const now = new Date().toISOString();
  const existing = templates.find((template) => template.meal.toLowerCase() === payload.meal.toLowerCase());

  if (existing) {
    return templates.map((template) =>
      template.id === existing.id
        ? {
            ...template,
            ingredients: payload.ingredients,
            macros: payload.macros,
            raw: payload.raw,
            updatedAt: now,
            usedCount: template.usedCount + (incrementUsedCount ? 1 : 0),
          }
        : template,
    );
  }

  return [
    {
      id: createId(),
      ...payload,
      updatedAt: now,
      usedCount: incrementUsedCount ? 1 : 0,
    },
    ...templates,
  ];
}

function App() {
  const todayKey = useMemo(() => getDateKey(), []);
  const [data, setData] = useState<StoredData>(() => emptyData());
  const [isHydrated, setIsHydrated] = useState(false);
  const [selectedDate, setSelectedDate] = useState(todayKey);
  const [activeView, setActiveView] = useState<ViewKey>('overview');
  const [mealJson, setMealJson] = useState(starterMealJson);
  const [message, setMessage] = useState('');
  const [query, setQuery] = useState('');

  useEffect(() => {
    let isMounted = true;

    loadStoredData().then((storedData) => {
      if (isMounted) {
        setData(storedData);
        setIsHydrated(true);
      }
    });

    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    if (isHydrated) {
      void saveStoredData(data);
    }
  }, [data, isHydrated]);

  const dayMeals = useMemo(() => {
    return data.meals.filter((meal) => meal.date === selectedDate).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }, [data.meals, selectedDate]);

  const totals = useMemo(() => macroTotals(dayMeals), [dayMeals]);
  const totalKeys = sortMacros(Object.keys(totals));

  const visibleTemplates = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();

    return data.templates
      .filter((template) => {
        if (!normalizedQuery) {
          return true;
        }

        return (
          template.meal.toLowerCase().includes(normalizedQuery) ||
          template.ingredients.some((ingredient) => ingredient.toLowerCase().includes(normalizedQuery))
        );
      })
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }, [data.templates, query]);

  const overviewRows = useMemo(() => {
    const dateSet = new Set<string>([todayKey]);
    data.meals.forEach((meal) => dateSet.add(meal.date));
    Object.keys(data.weights).forEach((date) => dateSet.add(date));

    return [...dateSet]
      .sort((a, b) => b.localeCompare(a))
      .map((date) => {
        const meals = data.meals.filter((meal) => meal.date === date);
        const dayTotals = macroTotals(meals);

        return {
          date,
          meals,
          totals: dayTotals,
          weight: data.weights[date],
        };
      })
      .filter((row) => row.date === todayKey || row.meals.length > 0 || row.weight !== undefined);
  }, [data.meals, data.weights, todayKey]);

  const overviewStats = useMemo(() => {
    const daysWithMeals = overviewRows.filter((row) => row.meals.length > 0);
    const calorieValues = daysWithMeals
      .map((row) => row.totals.calories_kcal)
      .filter((value): value is number => typeof value === 'number');
    const weightEntries = Object.entries(data.weights)
      .filter((entry): entry is [string, number] => typeof entry[1] === 'number' && Number.isFinite(entry[1]))
      .sort(([dateA], [dateB]) => dateA.localeCompare(dateB));
    const firstWeight = weightEntries[0]?.[1];
    const latestWeight = weightEntries[weightEntries.length - 1]?.[1];

    return {
      trackedDays: daysWithMeals.length,
      totalMeals: data.meals.length,
      averageCalories: average(calorieValues),
      latestWeight,
      weightChange: firstWeight === undefined || latestWeight === undefined ? undefined : latestWeight - firstWeight,
    };
  }, [data.meals.length, data.weights, overviewRows]);

  const sidebarItems: Array<{ key: ViewKey; label: string; icon: LucideIcon }> = [
    { key: 'overview', label: 'Overview', icon: BarChart3 },
    { key: 'day', label: 'Day Log', icon: Activity },
    { key: 'library', label: 'Meal Library', icon: Library },
  ];

  function addPayloadsToDay(payloads: MealPayload[]) {
    const now = new Date().toISOString();

    setData((current) => ({
      meals: [
        ...current.meals,
        ...payloads.map((payload, index) => ({
          id: createId(),
          date: selectedDate,
          createdAt: new Date(Date.parse(now) + index).toISOString(),
          ...payload,
        })),
      ],
      templates: payloads.reduce((templates, payload) => upsertTemplate(templates, payload, true), current.templates),
      weights: current.weights,
    }));
  }

  function addPayloadToDay(payload: MealPayload) {
    addPayloadsToDay([payload]);
  }

  function addTemplateToDay(template: MealTemplate) {
    const payload: MealPayload = {
      meal: template.meal,
      ingredients: template.ingredients,
      macros: template.macros,
      raw: template.raw,
    };

    addPayloadToDay(payload);
  }

  function handleAddMeal() {
    try {
      const payloads = parseMealJson(mealJson);
      addPayloadsToDay(payloads);
      setMessage(
        payloads.length === 1
          ? `Added ${payloads[0].meal} to ${formatDay(selectedDate, 'short')}.`
          : `Added ${payloads.length} meals to ${formatDay(selectedDate, 'short')}.`,
      );
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'That JSON could not be parsed.');
    }
  }

  function handleSaveTemplate() {
    try {
      const payloads = parseMealJson(mealJson);
      setData((current) => ({
        ...current,
        templates: payloads.reduce((templates, payload) => upsertTemplate(templates, payload, false), current.templates),
      }));
      setMessage(payloads.length === 1 ? `Saved ${payloads[0].meal} as a reusable meal.` : `Saved ${payloads.length} reusable meals.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'That JSON could not be parsed.');
    }
  }

  function updateWeight(value: string) {
    setData((current) => {
      const nextWeights = { ...current.weights };
      const nextValue = Number(value);

      if (!value || !Number.isFinite(nextValue)) {
        delete nextWeights[selectedDate];
      } else {
        nextWeights[selectedDate] = nextValue;
      }

      return {
        ...current,
        weights: nextWeights,
      };
    });
  }

  function deleteMeal(id: string) {
    const meal = data.meals.find((item) => item.id === id);

    if (!meal || !window.confirm(`Delete "${meal.meal}" from ${formatDay(meal.date, 'short')}?`)) {
      return;
    }

    setData((current) => ({
      ...current,
      meals: current.meals.filter((meal) => meal.id !== id),
    }));
  }

  function deleteTemplate(id: string) {
    const template = data.templates.find((item) => item.id === id);

    if (!template || !window.confirm(`Delete reusable meal "${template.meal}"?`)) {
      return;
    }

    setData((current) => ({
      ...current,
      templates: current.templates.filter((template) => template.id !== id),
    }));
  }

  function deleteDay(date: string) {
    const mealsForDay = data.meals.filter((meal) => meal.date === date);
    const hasWeight = data.weights[date] !== undefined;
    const summary = `${mealsForDay.length} meal${mealsForDay.length === 1 ? '' : 's'}${hasWeight ? ' and weight entry' : ''}`;

    if (!window.confirm(`Delete ${formatDay(date, 'short')}? This removes ${summary}.`)) {
      return;
    }

    setData((current) => {
      const nextWeights = { ...current.weights };
      delete nextWeights[date];

      return {
        ...current,
        meals: current.meals.filter((meal) => meal.date !== date),
        weights: nextWeights,
      };
    });

    if (selectedDate === date) {
      setSelectedDate(todayKey);
    }
  }

  function openView(view: ViewKey) {
    setActiveView(view);
  }

  function openDay(date: string) {
    setSelectedDate(date);
    setActiveView('day');
  }

  return (
    <main className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div>
            <strong>Intake</strong>
            <span>Daily nutrition</span>
          </div>
        </div>

        <nav className="nav-list" aria-label="Tracker views">
          {sidebarItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                className={`nav-item ${activeView === item.key ? 'is-active' : ''}`}
                key={item.key}
                onClick={() => openView(item.key)}
                type="button"
              >
                <Icon size={18} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="sidebar-stat">
          <Database size={17} />
          <div>
            <strong>{data.meals.length}</strong>
            <span>logged meals</span>
          </div>
        </div>
      </aside>

      <section className="workspace">
        <header className="topbar">
          <div>
            <p>
              {activeView === 'overview'
                ? 'Recent days'
                : activeView === 'library'
                  ? 'Reusable meals'
                  : selectedDate === todayKey
                    ? 'Today'
                    : 'Selected day'}
            </p>
            <h1>{activeView === 'overview' ? 'Overview' : activeView === 'library' ? 'Meal Library' : formatDay(selectedDate)}</h1>
          </div>

          {activeView === 'day' && (
            <div className="date-controls">
              <button className="icon-button" onClick={() => setSelectedDate(addDays(selectedDate, -1))} type="button" aria-label="Previous day">
                <ChevronLeft size={18} />
              </button>
              <input
                aria-label="Selected date"
                className="date-input"
                onChange={(event) => setSelectedDate(event.target.value || todayKey)}
                type="date"
                value={selectedDate}
              />
              <button className="icon-button" onClick={() => setSelectedDate(addDays(selectedDate, 1))} type="button" aria-label="Next day">
                <ChevronRight size={18} />
              </button>
            </div>
          )}
        </header>

        {activeView === 'overview' ? (
          <section className="overview-view">
            <div className="overview-stats">
              <article className="overview-stat-card">
                <span>Tracked days</span>
                <strong>{overviewStats.trackedDays}</strong>
              </article>
              <article className="overview-stat-card">
                <span>Average calories</span>
                <strong>{overviewStats.averageCalories ? `${formatNumber(overviewStats.averageCalories)} kcal` : '--'}</strong>
              </article>
              <article className="overview-stat-card">
                <span>Latest weight</span>
                <strong>{overviewStats.latestWeight === undefined ? '--' : `${formatNumber(overviewStats.latestWeight)} kg`}</strong>
              </article>
              <article className="overview-stat-card">
                <span>Weight change</span>
                <strong>{formatWeightChange(overviewStats.weightChange)}</strong>
              </article>
              <article className="overview-stat-card">
                <span>Total meals</span>
                <strong>{overviewStats.totalMeals}</strong>
              </article>
            </div>

            <div className="overview-list">
              {overviewRows.map((row) => (
                <article className="overview-row" key={row.date}>
                  <button className="overview-row-main" onClick={() => openDay(row.date)} type="button">
                    <div>
                      <strong>{row.date === todayKey ? 'Today' : formatDay(row.date, 'short')}</strong>
                      <span>{row.meals.length} meal{row.meals.length === 1 ? '' : 's'}</span>
                    </div>
                    <div>
                      <span>Calories</span>
                      <strong>{formatOptionalMacro(row.totals.calories_kcal, 'kcal')}</strong>
                    </div>
                    <div>
                      <span>Protein</span>
                      <strong>{formatOptionalMacro(row.totals.protein_g, 'g')}</strong>
                    </div>
                    <div>
                      <span>Weight</span>
                      <strong>{row.weight === undefined ? '--' : `${formatNumber(row.weight)} kg`}</strong>
                    </div>
                  </button>
                  <button className="icon-button danger" onClick={() => deleteDay(row.date)} type="button" aria-label={`Delete ${row.date}`}>
                    <Trash2 size={16} />
                  </button>
                </article>
              ))}
            </div>
          </section>
        ) : activeView === 'library' ? (
          <section className="library-view">
            <div className="library-toolbar">
              <label className="search-box wide">
                <Search size={17} />
                <input onChange={(event) => setQuery(event.target.value)} placeholder="Search meal or ingredient" type="search" value={query} />
              </label>
              <span>{data.templates.length} saved</span>
            </div>

            <div className="library-grid">
              {visibleTemplates.length > 0 ? (
                visibleTemplates.map((template) => (
                  <article className="item-card" key={template.id}>
                    <div className="item-head">
                      <div>
                        <h3>{template.meal}</h3>
                        <p>{macroSummary(template.macros)}</p>
                      </div>
                      <button className="icon-button danger" onClick={() => deleteTemplate(template.id)} type="button" aria-label={`Delete ${template.meal}`}>
                        <Trash2 size={16} />
                      </button>
                    </div>
                    {template.ingredients.length > 0 && (
                      <ul className="ingredient-list">
                        {template.ingredients.map((ingredient) => (
                          <li key={ingredient}>{ingredient}</li>
                        ))}
                      </ul>
                    )}
                    <button className="secondary-button full" onClick={() => addTemplateToDay(template)} type="button">
                      <Plus size={16} />
                      Add to selected day
                    </button>
                  </article>
                ))
              ) : (
                <div className="empty-state wide-empty">
                  <Library size={28} />
                  <h3>No reusable meals yet</h3>
                  <p>Save a pasted meal as a template and it will appear here.</p>
                </div>
              )}
            </div>
          </section>
        ) : (
          <div className="day-grid">
            <section className="summary-band">
              <div className="weight-box">
                <div className="box-label">
                  <Scale size={17} />
                  <span>Weight</span>
                </div>
                <label>
                  <input
                    inputMode="decimal"
                    onChange={(event) => updateWeight(event.target.value)}
                    placeholder="--"
                    type="number"
                    value={data.weights[selectedDate] ?? ''}
                  />
                  <span>kg</span>
                </label>
              </div>

              <div className="macro-strip">
                {totalKeys.length > 0 ? (
                  totalKeys.map((key) => (
                    <article className="macro-pill" key={key}>
                      <span>{formatMacroLabel(key)}</span>
                      <strong>
                        {formatNumber(totals[key])}
                        {macroUnit(key) && <em>{macroUnit(key)}</em>}
                      </strong>
                    </article>
                  ))
                ) : (
                  <div className="empty-inline">No meals logged for this day yet.</div>
                )}
              </div>
            </section>

            <section className="panel meals-panel">
              <div className="section-heading">
                <div>
                  <p>Daily log</p>
                  <h2>{dayMeals.length} meal{dayMeals.length === 1 ? '' : 's'}</h2>
                </div>
                <Utensils size={20} />
              </div>

              <div className="meal-list">
                {dayMeals.length > 0 ? (
                  dayMeals.map((meal) => (
                    <article className="item-card" key={meal.id}>
                      <div className="item-head">
                        <div>
                          <h3>{meal.meal}</h3>
                          <p>{macroSummary(meal.macros)}</p>
                        </div>
                        <button className="icon-button danger" onClick={() => deleteMeal(meal.id)} type="button" aria-label={`Delete ${meal.meal}`}>
                          <Trash2 size={16} />
                        </button>
                      </div>
                      {meal.ingredients.length > 0 && (
                        <ul className="ingredient-list">
                          {meal.ingredients.map((ingredient) => (
                            <li key={ingredient}>{ingredient}</li>
                          ))}
                        </ul>
                      )}
                    </article>
                  ))
                ) : (
                  <div className="empty-state">
                    <Utensils size={26} />
                    <h3>Start with one meal</h3>
                    <p>Paste JSON or quick-add a reusable meal.</p>
                  </div>
                )}
              </div>
            </section>

            <section className="panel input-panel">
              <div className="section-heading">
                <div>
                  <p>Add meal</p>
                  <h2>Paste JSON batch</h2>
                </div>
                <ClipboardPlus size={20} />
              </div>

              <textarea
                aria-label="Meal JSON"
                className="json-input"
                onChange={(event) => setMealJson(event.target.value)}
                spellCheck={false}
                value={mealJson}
              />

              {message && <p className="message">{message}</p>}

              <div className="button-row">
                <button className="primary-button" onClick={handleAddMeal} type="button">
                  <Plus size={17} />
                  Add Meal(s)
                </button>
                <button className="secondary-button" onClick={handleSaveTemplate} type="button">
                  <Library size={17} />
                  Save Template(s)
                </button>
                <button className="secondary-button" onClick={() => setMealJson('')} type="button">
                  <RotateCcw size={17} />
                  Clear JSON
                </button>
              </div>

              <div className="reuse-panel">
                <div className="section-heading compact">
                  <div>
                    <p>Reuse</p>
                    <h2>Quick add</h2>
                  </div>
                </div>
                <label className="search-box">
                  <Search size={17} />
                  <input onChange={(event) => setQuery(event.target.value)} placeholder="Search saved meals" type="search" value={query} />
                </label>
                <div className="reuse-list">
                  {visibleTemplates.slice(0, 5).map((template) => (
                    <button className="reuse-item" key={template.id} onClick={() => addTemplateToDay(template)} type="button">
                      <span>{template.meal}</span>
                      <small>{macroSummary(template.macros, 2)}</small>
                    </button>
                  ))}
                  {visibleTemplates.length === 0 && <span className="quiet-line">No reusable meals yet.</span>}
                </div>
              </div>
            </section>
          </div>
        )}
      </section>
    </main>
  );
}

export default App;
