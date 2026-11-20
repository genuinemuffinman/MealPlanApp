"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import ThemeControl from "@/components/ThemeControl";

type StoreCode = "KROGER" | "ALDI" | "WALMART" | "COSTCO" | "SAMS_CLUB";
type StoreAssignment = StoreCode | "UNASSIGNED";
type HouseholdStorePreferences = { defaultStore: StoreCode | null };
const STORES: StoreCode[] = ["KROGER", "ALDI", "WALMART", "COSTCO", "SAMS_CLUB"];
const storeLabel = (store: string) => store === "SAMS_CLUB" ? "Sam's Club" : store.replaceAll("_", " ");

type Ingredient = { name: string; quantity: number; unit: string; allowGeneric: boolean; requiredBrand: string; defaultStore: StoreCode | "" };
type RecipeTag = "BREAKFAST" | "LUNCH" | "DINNER";
type RecipeRole = "ENTREE" | "SIDE";
const RECIPE_TAGS: RecipeTag[] = ["BREAKFAST", "LUNCH", "DINNER"];
const RECIPE_ROLES: RecipeRole[] = ["ENTREE", "SIDE"];
type Recipe = { id: string; name: string; servings: number; instructions: string; prep_time_minutes?: number | null; cook_time_minutes?: number | null; tags?: RecipeTag[]; roles?: RecipeRole[]; ingredients: Ingredient[] };
type PantryItem = { id: string; name: string; quantity: number; unit: string; location: string; expiry_date?: string; allow_generic?: boolean; required_brand?: string | null };
type MealSummary = { recipeId: string | null; recipeName: string | null; sides: { recipeId: string; recipeName: string | null }[] };
type PlanDay = { date: string; meals: Record<MealSlot, MealSummary>; recipeId?: string | null; recipeName?: string | null };
type MealSlot = "BREAKFAST" | "LUNCH" | "DINNER";
const MEAL_SLOTS: MealSlot[] = ["BREAKFAST", "LUNCH", "DINNER"];
type MealDraft = Record<MealSlot, { entreeRecipeId: string | null; sideRecipeIds: string[] }>;
type GroceryItem = { key?: string; id?: string; source: "generated" | "manual"; name: string; quantity: number; unit: string; allowGeneric?: boolean; requiredBrand?: string | null; store: StoreAssignment; recipeNames?: string[]; note?: string; purchased: boolean };

const blankIngredient = (): Ingredient => ({ name: "", quantity: 1, unit: "", allowGeneric: true, requiredBrand: "", defaultStore: "" });
const prettyDate = (value: string) => new Date(`${value}T12:00:00`).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });

export default function Home() {
  const [tab, setTab] = useState<"recipes" | "pantry" | "plan" | "grocery">("recipes");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [recipes, setRecipes] = useState<Recipe[]>([]); const [pantry, setPantry] = useState<PantryItem[]>([]); const [plan, setPlan] = useState<PlanDay[]>([]);
  const [grocery, setGrocery] = useState<GroceryItem[]>([]); const [stores, setStores] = useState<StoreAssignment[]>([...STORES, "UNASSIGNED"]); const [storeDefaults, setStoreDefaults] = useState<HouseholdStorePreferences | null>(null);
  const [settingsLoading, setSettingsLoading] = useState(false); const [settingsError, setSettingsError] = useState("");
  const [notice, setNotice] = useState("");
  const [authChecked, setAuthChecked] = useState(false);

  async function load() {
    const [r, p, m] = await Promise.all([fetch("/api/recipes"), fetch("/api/pantry"), fetch("/api/meal-plan")]);
    if (r.ok) setRecipes(await r.json()); if (p.ok) setPantry(await p.json()); if (m.ok) setPlan(await m.json());
  }
  async function loadGroceryList() {
    const response = await fetch("/api/grocery-list");
    if (!response.ok) throw new Error("Could not load the grocery list.");
    const list = await response.json(); setGrocery(list.items ?? []); setStores(list.stores ?? [...STORES, "UNASSIGNED"]);
  }
  async function loadStoreDefaults() {
    const response = await fetch("/api/store-preferences");
    if (!response.ok) throw new Error("Could not load store defaults.");
    setStoreDefaults(await response.json());
  }
  async function openSettings() {
    setStoreDefaults(null); setSettingsLoading(true); setSettingsError("");
    try { await loadStoreDefaults(); setSettingsOpen(true); }
    catch (error) { setSettingsError(error instanceof Error ? error.message : "Could not load store defaults."); }
    finally { setSettingsLoading(false); }
  }
  useEffect(() => { const close = (event: KeyboardEvent) => { if (event.key === "Escape" && settingsOpen) setSettingsOpen(false); }; window.addEventListener("keydown", close); return () => window.removeEventListener("keydown", close); }, [settingsOpen]);
  useEffect(() => { fetch("/api/auth/session").then(response => response.json()).then(data => { if (!data.authenticated) window.location.assign("/login"); else setAuthChecked(true); }).catch(() => window.location.assign("/login")); }, []);
  async function loadGroceryData() {
    await Promise.all([loadGroceryList(), loadStoreDefaults()]);
  }
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load().catch(() => setNotice("The database is not reachable yet. Start PostgreSQL and reload.")); }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect, react-hooks/exhaustive-deps
  useEffect(() => { if (tab === "grocery") loadGroceryData().catch(error => setNotice(error instanceof Error ? error.message : "Could not load grocery list."));  }, [tab]);
  async function create(path: string, body: unknown, method = "POST") { const response = await fetch(path, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }); const data = await response.json(); if (!response.ok) throw new Error(data.error ?? "Could not save."); await load(); setNotice("Saved."); }
  async function updatePantry(id: string, body: unknown) { const response = await fetch(`/api/pantry/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }); const data = await response.json(); if (!response.ok) throw new Error(data.error ?? "Could not update pantry item."); await load(); setNotice("Pantry item updated."); }
  async function deletePantry(id: string) { const response = await fetch(`/api/pantry/${id}`, { method: "DELETE" }); const data = response.status === 204 ? null : await response.json(); if (!response.ok) throw new Error(data?.error ?? "Could not delete pantry item."); await load(); setNotice("Pantry item deleted."); }

  const selectTab = (next: typeof tab) => setTab(next);
  if (!authChecked) return <main className="auth-shell"><div className="auth-card"><p className="eyebrow">MEALPLAN</p><p>Checking your session…</p></div></main>;
  return <main className="shell">
    <header className="hero"><div><p className="eyebrow">MEALPLAN / ALPHA</p><h1>Make the week easier.</h1><p className="subtitle">A private household workspace for recipes, pantry inventory, and a focused 10-day plan.</p></div><div className="hero-actions"><div className="status"><span className="dot" /> Signed in</div><button className="text-button" type="button" onClick={async () => { await fetch("/api/auth/logout", { method: "POST" }); window.location.assign("/login"); }}>Sign out</button><button className="gear-button" type="button" aria-label="Open settings" aria-expanded={settingsOpen} onClick={openSettings} disabled={settingsLoading}>⚙</button></div></header>
    {(notice || settingsError) && <div className="notice" role="status">{notice || settingsError}<button onClick={() => { setNotice(""); setSettingsError(""); }}>×</button></div>}
    <nav className="tabs" role="tablist" aria-label="Main sections">{([["recipes", "Recipes"], ["pantry", "Pantry"], ["plan", "10-day plan"], ["grocery", "Grocery List"]] as const).map(([key, label]) => <button role="tab" aria-selected={tab === key} className={tab === key ? "active" : ""} onClick={() => selectTab(key)} key={key}>{label}<span>{key === "recipes" ? recipes.length : key === "pantry" ? pantry.length : key === "grocery" ? grocery.length : 10}</span></button>)}</nav>
    {tab === "recipes" && <Recipes recipes={recipes} onSave={async (body, id) => create(id ? `/api/recipes/${id}` : "/api/recipes", body, id ? "PATCH" : "POST")} onDelete={async (id) => { const response = await fetch(`/api/recipes/${id}`, { method: "DELETE" }); const data = response.status === 204 ? null : await response.json(); if (!response.ok) throw new Error(data?.error ?? "Could not delete recipe."); await load(); await loadGroceryData().catch(() => undefined); setNotice("Recipe deleted."); }} />}
    {tab === "pantry" && <Pantry items={pantry} onCreate={(body) => create("/api/pantry", body)} onUpdate={updatePantry} onDelete={deletePantry} />}
    {tab === "plan" && <MealPlan days={plan} recipes={recipes} onSave={async (body) => {
      const response = await fetch("/api/meal-plan", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Could not save meals.");
      await load();
      await loadGroceryData();
      setNotice("Meals saved.");
    }} />}
    {tab === "grocery" && <GroceryList items={grocery} stores={stores} onReload={loadGroceryData} />}
    {settingsOpen && storeDefaults && <div className="modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) setSettingsOpen(false); }}><div className="modal card settings-pane" role="dialog" aria-modal="true" aria-labelledby="settings-title"><div className="card-heading"><h2 id="settings-title">Settings</h2><button className="text-button" type="button" aria-label="Close settings" onClick={() => setSettingsOpen(false)}>×</button></div><Settings defaults={storeDefaults} saveDisabled={storeDefaults === null || settingsLoading} onSaveDefaults={async (defaults) => { const response = await fetch("/api/store-preferences", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ defaults }) }); if (!response.ok) throw new Error("Could not save store defaults."); setStoreDefaults(defaults); setNotice("Store defaults saved."); }} /></div></div>}
  </main>;
}

function Recipes({ recipes, onSave, onDelete }: { recipes: Recipe[]; onSave: (body: unknown, id?: string) => Promise<void>; onDelete: (id: string) => Promise<void> }) {
  const [editingRecipe, setEditingRecipe] = useState<Recipe | null>(null); const [isModalOpen, setIsModalOpen] = useState(false); const [expandedRecipes, setExpandedRecipes] = useState<Record<string, boolean>>({});
  const [openIngredientMenu, setOpenIngredientMenu] = useState<number | null>(null); const ingredientInputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const [name, setName] = useState(""); const [servings, setServings] = useState(4); const [instructions, setInstructions] = useState(""); const [prepTimeMinutes, setPrepTimeMinutes] = useState<number | null>(null); const [cookTimeMinutes, setCookTimeMinutes] = useState<number | null>(null); const [tags, setTags] = useState<RecipeTag[]>([]); const [roles, setRoles] = useState<RecipeRole[]>(["ENTREE"]); const [ingredients, setIngredients] = useState<Ingredient[]>([blankIngredient()]); const [error, setError] = useState(""); const [deleteConfirmation, setDeleteConfirmation] = useState(false);
  const updateIngredient = (index: number, patch: Partial<Ingredient>) => setIngredients(current => current.map((ingredient, i) => i === index ? { ...ingredient, ...patch } : ingredient));
  const openForm = (recipe?: Recipe) => { setError(""); setDeleteConfirmation(false); setIsModalOpen(true); setEditingRecipe(recipe ?? null); setName(recipe?.name ?? ""); setServings(recipe?.servings ?? 4); setInstructions(recipe?.instructions ?? ""); setPrepTimeMinutes(recipe?.prep_time_minutes ?? null); setCookTimeMinutes(recipe?.cook_time_minutes ?? null); setTags(recipe?.tags ?? []); setRoles(recipe?.roles?.length ? recipe.roles : ["ENTREE"]); setIngredients(recipe?.ingredients.map(ingredient => ({ ...ingredient, requiredBrand: ingredient.requiredBrand ?? "", defaultStore: ingredient.defaultStore ?? "" })) ?? [blankIngredient()]); setOpenIngredientMenu(null); };
  const closeForm = () => { setIsModalOpen(false); setEditingRecipe(null); setDeleteConfirmation(false); setError(""); setOpenIngredientMenu(null); };
  async function submit(event: React.FormEvent) { event.preventDefault(); setError(""); try { await onSave({ name, servings, instructions, prepTimeMinutes, cookTimeMinutes, tags, roles, ingredients: ingredients.map(ingredient => ({ ...ingredient, requiredBrand: ingredient.requiredBrand || null, defaultStore: ingredient.defaultStore || null })) }, editingRecipe?.id); closeForm(); } catch (e) { setError(e instanceof Error ? e.message : "Could not save recipe."); } }
  async function deleteRecipe() { if (!editingRecipe) return; setError(""); try { await onDelete(editingRecipe.id); closeForm(); } catch (e) { setError(e instanceof Error ? e.message : "Could not delete recipe."); } }
  useEffect(() => { const close = (event: KeyboardEvent) => { if (event.key === "Escape" && isModalOpen) closeForm(); }; window.addEventListener("keydown", close); return () => window.removeEventListener("keydown", close); }, [isModalOpen]);
  return <section className="recipes-section"><div className="section-heading"><div><p className="eyebrow">YOUR LIBRARY</p><h2>Recipes</h2><p className="muted">Keep your household recipes in one place.</p></div><button className="primary" type="button" onClick={() => openForm()}>Add/import recipe</button></div>{recipes.length === 0 ? <Empty text="Your saved recipes will appear here." /> : <div className="stack">{recipes.map(recipe => { const expanded = !!expandedRecipes[recipe.id]; return <article className="card recipe-card" key={recipe.id}><div className="group-heading"><h3 className="recipe-title">{recipe.name}</h3><button className="recipe-summary" type="button" aria-label={`${expanded ? "Collapse" : "Expand"} ${recipe.name} recipe`} aria-expanded={expanded} aria-controls={`recipe-details-${recipe.id}`} onClick={() => setExpandedRecipes(current => ({ ...current, [recipe.id]: !expanded }))}><span className="recipe-summary-text"><span className="muted">{recipe.servings} servings · {recipe.ingredients.length} ingredients · prep {recipe.prep_time_minutes == null ? "—" : `${recipe.prep_time_minutes} min`} · cook {recipe.cook_time_minutes == null ? "—" : `${recipe.cook_time_minutes} min`}</span></span></button><button className="text-button" type="button" onClick={() => openForm(recipe)}>Edit</button></div>{expanded && <div id={`recipe-details-${recipe.id}`} className="recipe-details"><ul>{recipe.ingredients.map((ingredient, index) => <li key={index}>{ingredient.quantity} {ingredient.unit} {ingredient.name}</li>)}</ul><p>{recipe.instructions}</p></div>}</article>; })}</div>}
    {isModalOpen ? <div className="modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) closeForm(); }}><div className="modal card" role="dialog" aria-modal="true" aria-labelledby="recipe-modal-title"><div className="card-heading"><div><p className="eyebrow">{editingRecipe ? "EDIT RECIPE" : "NEW RECIPE"}</p><h2 id="recipe-modal-title">{editingRecipe ? "Edit recipe" : "Add recipe"}</h2></div><button className="text-button" type="button" aria-label="Close recipe dialog" onClick={closeForm}>×</button></div><form onSubmit={submit}>{error && <p className="error" role="alert">{error}</p>}<label>Recipe name<input value={name} onChange={e => setName(e.target.value)} required /></label><label>Servings<input type="number" min="1" value={servings} onChange={e => setServings(Number(e.target.value))} /></label><div className="two-col"><label>Prep time (minutes)<input type="number" min="0" value={prepTimeMinutes ?? ""} onChange={e => setPrepTimeMinutes(e.target.value === "" ? null : Number(e.target.value))} /></label><label>Cook time (minutes)<input type="number" min="0" value={cookTimeMinutes ?? ""} onChange={e => setCookTimeMinutes(e.target.value === "" ? null : Number(e.target.value))} /></label></div><div className="recipe-metadata-groups"><fieldset className="metadata-group" aria-label="Recommended mealtimes"><legend>Recommended mealtimes</legend>{RECIPE_TAGS.map(tag => <label className="checkbox-label" key={tag} htmlFor={`recipe-mealtime-${tag.toLowerCase()}`}><input id={`recipe-mealtime-${tag.toLowerCase()}`} type="checkbox" checked={tags.includes(tag)} onChange={() => setTags(current => current.includes(tag) ? current.filter(value => value !== tag) : [...current, tag])} />{tag[0] + tag.slice(1).toLowerCase()}</label>)}</fieldset><fieldset className="metadata-group" aria-label="Recipe roles"><legend>Recipe roles</legend>{RECIPE_ROLES.map(role => <label className="checkbox-label" key={role} htmlFor={`recipe-role-${role.toLowerCase()}`}><input id={`recipe-role-${role.toLowerCase()}`} type="checkbox" checked={roles.includes(role)} onChange={() => setRoles(current => current.includes(role) ? current.filter(value => value !== role) : [...current, role])} />{role === "ENTREE" ? "Entrée" : "Side"}</label>)}</fieldset></div><div><div className="label-row"><label>Ingredients</label></div>{ingredients.map((ingredient, i) => <div className="ingredient-card" key={i}><div className="ingredient-row"><input ref={element => { ingredientInputRefs.current[i] = element; }} aria-label={`Ingredient ${i + 1} name`} value={ingredient.name} onChange={e => updateIngredient(i, { name: e.target.value })} /><input aria-label={`Ingredient ${i + 1} quantity`} type="number" min="0" step="0.01" value={ingredient.quantity} onChange={e => updateIngredient(i, { quantity: Number(e.target.value) })} /><input aria-label={`Ingredient ${i + 1} unit`} value={ingredient.unit} onChange={e => updateIngredient(i, { unit: e.target.value })} /><button className="text-button ingredient-menu-trigger" type="button" aria-label={`Store options for ingredient ${i + 1}`} aria-expanded={openIngredientMenu === i} aria-controls={`ingredient-store-menu-${i}`} onClick={() => setOpenIngredientMenu(openIngredientMenu === i ? null : i)}>⋯</button></div>{openIngredientMenu === i && <div className="ingredient-store-popup" id={`ingredient-store-menu-${i}`}><label>Default store<select aria-label={`Default store for ingredient ${i + 1}`} value={ingredient.defaultStore} onChange={e => updateIngredient(i, { defaultStore: e.target.value as Ingredient["defaultStore"] })}><option value="">Default store</option>{STORES.map(store => <option key={store} value={store}>{storeLabel(store)}</option>)}</select></label></div>}<div className="constraint-row"><label className="checkbox-label"><input type="checkbox" aria-label={`Allow generic ${i + 1}`} checked={ingredient.allowGeneric} onChange={e => updateIngredient(i, { allowGeneric: e.target.checked })} /> Allow generic</label><input aria-label={`Required brand ${i + 1}`} value={ingredient.requiredBrand} disabled={ingredient.allowGeneric} onChange={e => updateIngredient(i, { requiredBrand: e.target.value })} /></div></div>)}<button className="text-button add-ingredient" type="button" onClick={() => { setIngredients(current => [...current, blankIngredient()]); queueMicrotask(() => ingredientInputRefs.current[ingredients.length]?.focus()); }}>+ Add ingredient</button></div><label>Instructions<textarea value={instructions} onChange={e => setInstructions(e.target.value)} rows={4} /></label><div className="modal-actions">{editingRecipe && !deleteConfirmation && <button className="text-button danger-button" type="button" onClick={() => setDeleteConfirmation(true)}>Delete recipe</button>}{deleteConfirmation ? <div className="delete-confirmation" role="alert"><strong>Delete this recipe?</strong><p>This removes the recipe and its ingredients. Planned meals will be left unassigned.</p><div className="button-row"><button className="secondary" type="button" onClick={() => setDeleteConfirmation(false)}>Cancel deletion</button><button className="danger" type="button" onClick={deleteRecipe}>Confirm delete</button></div></div> : <div className="button-row"><button className="secondary" type="button" onClick={closeForm}>Cancel</button><button className="primary" type="submit">{editingRecipe ? "Save changes" : "Save recipe"}</button></div>}</div></form></div></div> : null}
  </section>;
}

function GroceryList({ items, stores, onReload }: { items: GroceryItem[]; stores: StoreAssignment[]; onReload: () => Promise<void> }) {
  const [overrides, setOverrides] = useState<Record<string, StoreAssignment>>({});
  const [form, setForm] = useState({ name: "", quantity: 1, unit: "", store: "UNASSIGNED" as StoreAssignment, note: "" });
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const grouped = useMemo(() => items.reduce<Record<string, GroceryItem[]>>((groups, item) => { const id = item.id ?? item.key ?? item.name; const store = overrides[id] ?? item.store; (groups[store] ??= []).push(item); return groups; }, {}), [items, overrides]);
  async function request(path: string, method: string, body?: unknown) {
    const response = await fetch(path, { method, headers: body ? { "Content-Type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined });
    const data = response.status === 204 ? null : await response.json();
    if (!response.ok) throw new Error(data?.error ?? "Could not update grocery list.");
  }
  async function addManual(event: React.FormEvent) {
    event.preventDefault(); setError(""); setStatus("");
    try { await request("/api/grocery-items", "POST", form); await onReload(); setForm({ name: "", quantity: 1, unit: "", store: "UNASSIGNED", note: "" }); setStatus("Manual item added."); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not add manual item."); }
  }
  async function setPurchased(item: GroceryItem, purchased: boolean) {
    setError("");
    const id = item.id ?? item.key;
    if (!id) return;
    try { await request(`/api/grocery-items/${id}`, "PATCH", item.source === "generated" ? { source: "generated", generated: true, purchased } : { purchased }); await onReload(); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not update purchased state."); }
  }
  async function regenerate() {
    setError(""); setStatus("");
    try { await request("/api/grocery-list/regenerate", "PATCH"); await onReload(); setStatus("Grocery list regenerated."); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not regenerate grocery list."); }
  }
  return <section className="grocery-section"><div className="section-heading"><div><p className="eyebrow">OFFLINE PLANNING</p><h2>Grocery List</h2><p className="muted">Generated from your planned recipes and pantry stock.</p></div><button className="secondary" type="button" onClick={regenerate}>Regenerate grocery list</button></div>{status && <p className="success" role="status">{status}</p>}{error && <p className="error" role="alert">{error}</p>}<div className="offline-notice" role="note"><strong>Offline grocery planning</strong><span>No live prices or retailer calls are used. Check current prices in-store.</span></div><form className="card manual-item-form" onSubmit={addManual}><div className="card-heading"><div><p className="eyebrow">MANUAL ITEM</p><h3>Add to grocery list</h3></div></div><div className="two-col"><label>Name<input aria-label="Manual item name" required value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} /></label><label>Quantity<input aria-label="Manual quantity" type="number" min="0" step="0.01" value={form.quantity} onChange={e => setForm({ ...form, quantity: Number(e.target.value) })} /></label></div><div className="two-col"><label>Unit<input aria-label="Manual unit" value={form.unit} onChange={e => setForm({ ...form, unit: e.target.value })} placeholder="each, lb, bottles" /></label><label>Store<select aria-label="Manual store" value={form.store} onChange={e => setForm({ ...form, store: e.target.value as StoreAssignment })}>{stores.map(store => <option key={store} value={store}>{store === "UNASSIGNED" ? "Unassigned" : storeLabel(store)}</option>)}</select></label></div><label>Note<textarea aria-label="Manual note" value={form.note} onChange={e => setForm({ ...form, note: e.target.value })} /></label><button className="primary" type="submit">Add manual item</button></form>{items.length === 0 ? <Empty text="Assign meals to generate your grocery list." /> : <div className="store-groups">{Object.entries(grouped).map(([store, group]) => <div className="card store-group" key={store}><div className="group-heading"><h3>{store === "UNASSIGNED" ? "Unassigned" : storeLabel(store)}</h3><span className="count">{group.length} items</span></div>{group.map(item => { const id = item.id ?? item.key ?? item.name; return <div className="grocery-row" role="row" key={id}><label className="purchase-control"><input type="checkbox" aria-label={`Purchased ${item.name}`} checked={item.purchased} onChange={e => setPurchased(item, e.target.checked)} /></label><div><strong>{item.name}</strong><p className="muted">{item.quantity} {item.unit || "each"}{item.recipeNames?.length ? ` · ${item.recipeNames.join(", ")}` : item.note ? ` · ${item.note}` : ""}</p><span className={item.source === "manual" ? "manual-badge" : "generic-policy"}>{item.source === "manual" ? "Manual" : item.allowGeneric ? "Generic allowed" : `Brand required: ${item.requiredBrand || "specified brand"}`}</span></div>{item.source === "manual" ? <div className="row-actions"><button type="button" className="text-button" onClick={async () => { const nextName = window.prompt("Item name", item.name)?.trim(); if (!nextName || nextName === item.name) return; try { await request(`/api/grocery-items/${id}`, "PATCH", { name: nextName }); await onReload(); } catch (e) { setError(e instanceof Error ? e.message : "Could not edit item."); } }}>Edit</button><button type="button" className="text-button" onClick={async () => { if (confirm(`Delete ${item.name}?`)) { try { await request(`/api/grocery-items/${id}`, "DELETE"); await onReload(); } catch (e) { setError(e instanceof Error ? e.message : "Could not delete item."); } } }}>Delete</button></div> : <select aria-label={`Store for ${item.name}`} value={overrides[id] ?? item.store} onChange={e => setOverrides({ ...overrides, [id]: e.target.value as StoreAssignment })}>{stores.map(option => <option key={option} value={option}>{option === "UNASSIGNED" ? "Unassigned" : storeLabel(option)}</option>)}</select>}</div>; })}</div>)}</div>}</section>;
}
function Settings({ defaults, saveDisabled, onSaveDefaults }: { defaults: HouseholdStorePreferences; saveDisabled: boolean; onSaveDefaults: (defaults: HouseholdStorePreferences) => Promise<void> }) {
  const [draft, setDraft] = useState(defaults);
  const [error, setError] = useState("");
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setDraft(defaults), [defaults]);
  async function save() {
    setError("");
    try { await onSaveDefaults(draft); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not save store defaults."); }
  }
  return <section className="settings-section">
    <div className="section-heading"><div><p className="eyebrow">WORKSPACE SETTINGS</p><h2>Settings</h2><p className="muted">Personalize this household workspace and manage defaults.</p></div></div>
    {error && <p className="error" role="alert">{error}</p>}
    <div className="settings-grid">
      <div className="card"><p className="eyebrow">APPEARANCE</p><h3>Theme</h3><p className="muted">Choose how Mealplan looks on this device.</p><ThemeControl /></div>
      <div className="card"><p className="eyebrow">HOUSEHOLD DEFAULTS</p><h3>Store preferences</h3><p className="muted">Choose where each store category should be shopped.</p><label>Household fallback store<select aria-label="Household default store" value={draft.defaultStore ?? ""} onChange={e => setDraft({ defaultStore: (e.target.value || null) as StoreCode | null })}><option value="">No default</option>{STORES.map(option => <option key={option} value={option}>{storeLabel(option)}</option>)}</select></label><button className="primary" type="button" onClick={save} disabled={saveDisabled}>Save store defaults</button></div>
      <div className="card"><p className="eyebrow">SUPPORT</p><h3>Support on Ko-fi</h3><a className="primary support-button" href="https://ko-fi.com/genuinemuffinman" target="_blank" rel="noopener noreferrer">Buy me a coffee</a><p className="muted">Support the continued development of Mealplan on Ko-fi.</p></div>
      <div className="card"><p className="eyebrow">ABOUT</p><h3>App information</h3><p className="muted">Version and app information will be shown here in a future release.</p><span className="placeholder-badge">Coming soon</span></div>
    </div>
  </section>;
}

function Pantry({ items, onCreate, onUpdate, onDelete }: { items: PantryItem[]; onCreate: (body: unknown) => Promise<void>; onUpdate: (id: string, body: unknown) => Promise<void>; onDelete: (id: string) => Promise<void> }) {
  const [form, setForm] = useState({ name: "", quantity: 1, unit: "", location: "PANTRY", expiryDate: "", allowGeneric: true, requiredBrand: "" }); const [error, setError] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null); const [editForm, setEditForm] = useState({ name: "", quantity: 1, unit: "", location: "PANTRY", expiryDate: "", allowGeneric: true, requiredBrand: "" });
  const itemNameRef = useRef<HTMLInputElement>(null);
  async function submit(event: React.FormEvent) { event.preventDefault(); setError(""); try { await onCreate({ ...form, requiredBrand: form.allowGeneric ? null : form.requiredBrand }); setForm({ name: "", quantity: 1, unit: "", location: "PANTRY", expiryDate: "", allowGeneric: true, requiredBrand: "" }); itemNameRef.current?.focus(); } catch (e) { setError(e instanceof Error ? e.message : "Could not save item."); } }
  function beginEdit(item: PantryItem) { setError(""); setEditingId(item.id); setEditForm({ name: item.name, quantity: item.quantity, unit: item.unit, location: item.location, expiryDate: item.expiry_date?.slice(0, 10) ?? "", allowGeneric: item.allow_generic ?? true, requiredBrand: item.required_brand ?? "" }); }
  async function saveEdit(event: React.FormEvent) { event.preventDefault(); if (!editingId) return; setError(""); try { await onUpdate(editingId, { ...editForm, requiredBrand: editForm.allowGeneric ? null : editForm.requiredBrand }); setEditingId(null); } catch (e) { setError(e instanceof Error ? e.message : "Could not update item."); } }
  async function removeItem(id: string) { if (!window.confirm("Delete this pantry item?")) return; setError(""); try { await onDelete(id); } catch (e) { setError(e instanceof Error ? e.message : "Could not delete item."); } }
  const grouped = useMemo(() => items.reduce<Record<string, PantryItem[]>>((a, item) => ((a[item.location] ??= []).push(item), a), {}), [items]);
  return <section className="grid-layout"><form className="card form-card" onSubmit={submit}><div className="card-heading"><div><p className="eyebrow">INVENTORY</p><h2>Add pantry item</h2></div><span className="accent-mark">◒</span></div>{error && <p className="error" role="alert">{error}</p>}{/* form labels keep their controls accessible while the generic toggle stays a compact row */}<label>Item name<input ref={itemNameRef} required value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="e.g. Canned tomatoes" /></label><div className="two-col"><label>Quantity<input type="number" min="0" step="0.01" value={form.quantity} onChange={e => setForm({ ...form, quantity: Number(e.target.value) })} /></label><label>Unit<input value={form.unit} onChange={e => setForm({ ...form, unit: e.target.value })} placeholder="cans, lb, each" /></label></div><label>Brand<input value={form.requiredBrand} disabled={form.allowGeneric} onChange={e => setForm({ ...form, requiredBrand: e.target.value })} placeholder="Optional unless generic is disallowed" /></label><label className="generic-control" htmlFor="allow-generic"><input id="allow-generic" type="checkbox" checked={form.allowGeneric} onChange={e => setForm({ ...form, allowGeneric: e.target.checked, requiredBrand: e.target.checked ? "" : form.requiredBrand })} /><span>Generic</span></label><label>Location<select value={form.location} onChange={e => setForm({ ...form, location: e.target.value })}><option>PANTRY</option><option>FRIDGE</option><option>FREEZER</option></select></label><label>Expiry date <span className="muted">(optional)</span><input type="date" value={form.expiryDate} onChange={e => setForm({ ...form, expiryDate: e.target.value })} /></label><button className="primary" type="submit">Add to inventory</button></form><div><div className="section-heading"><div><p className="eyebrow">AT A GLANCE</p><h2>Pantry inventory</h2></div><span className="count">{items.length} items</span></div>{items.length === 0 ? <Empty text="Add what you have on hand to make planning easier." /> : <div className="pantry-groups">{Object.entries(grouped).map(([location, group]) => <div className="card" key={location}><h3 className="group-title">{location}</h3>{group.map(item => editingId === item.id ? <form className="pantry-row pantry-edit-row" key={item.id} onSubmit={saveEdit}><label className="sr-only" htmlFor={`edit-pantry-name-${item.id}`}>Item name</label><input id={`edit-pantry-name-${item.id}`} value={editForm.name} onChange={e => setEditForm({ ...editForm, name: e.target.value })} required /><label className="sr-only" htmlFor={`edit-pantry-quantity-${item.id}`}>Quantity</label><input id={`edit-pantry-quantity-${item.id}`} type="number" min="0" step="0.01" value={editForm.quantity} onChange={e => setEditForm({ ...editForm, quantity: Number(e.target.value) })} required /><label className="sr-only" htmlFor={`edit-pantry-unit-${item.id}`}>Unit</label><input id={`edit-pantry-unit-${item.id}`} value={editForm.unit} onChange={e => setEditForm({ ...editForm, unit: e.target.value })} /><label className="sr-only" htmlFor={`edit-pantry-location-${item.id}`}>Location</label><select id={`edit-pantry-location-${item.id}`} value={editForm.location} onChange={e => setEditForm({ ...editForm, location: e.target.value })}><option>PANTRY</option><option>FRIDGE</option><option>FREEZER</option></select><label className="sr-only" htmlFor={`edit-pantry-expiry-${item.id}`}>Expiry date</label><input id={`edit-pantry-expiry-${item.id}`} type="date" value={editForm.expiryDate} onChange={e => setEditForm({ ...editForm, expiryDate: e.target.value })} /><button className="primary" type="submit">Save</button><button className="text-button" type="button" onClick={() => setEditingId(null)}>Cancel</button></form> : <div className="pantry-row" key={item.id}><div><strong>{item.name}</strong><p className="muted">{item.quantity} {item.unit}</p></div>{item.expiry_date && <time>Best by {item.expiry_date.slice(0, 10)}</time>}<div className="row-actions"><button className="icon-button" type="button" onClick={() => beginEdit(item)} aria-label={`Edit ${item.name}`} title={`Edit ${item.name}`}><svg aria-hidden="true" viewBox="0 0 24 24"><path d="m4 16.5-.7 3.2 3.2-.7L18.8 6.7a2.1 2.1 0 0 0-3-3L3.5 16.5ZM14.5 5.5l4 4" /></svg></button><button className="icon-button danger-button" type="button" onClick={() => removeItem(item.id)} aria-label={`Delete ${item.name}`} title={`Delete ${item.name}`}><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3m-9 0 1 13h8l1-13M10 11v5m4-5v5" /></svg></button></div></div>)}</div>)}</div>}</div></section>;
}

function MealPlan({ days, recipes, onSave }: { days: PlanDay[]; recipes: Recipe[]; onSave: (body: unknown) => Promise<void> }) {
  const emptyDraft = (): MealDraft => Object.fromEntries(MEAL_SLOTS.map(slot => [slot, { entreeRecipeId: null, sideRecipeIds: [""] }])) as MealDraft;
  const [editingDate, setEditingDate] = useState<string | null>(null);
  const [draft, setDraft] = useState<MealDraft>(emptyDraft());
  const [error, setError] = useState("");
  const editorTriggerRef = useRef<HTMLButtonElement | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const savingRef = useRef(false);
  const openEditor = (day: PlanDay) => {
    setError(""); setEditingDate(day.date);
    setDraft(Object.fromEntries(MEAL_SLOTS.map(slot => [slot, {
      entreeRecipeId: day.meals?.[slot]?.recipeId ?? null,
      sideRecipeIds: day.meals?.[slot]?.sides?.map(side => side.recipeId) ?? [""],
    }])) as MealDraft);
  };
  const closeEditor = () => { setEditingDate(null); setError(""); editorTriggerRef.current?.focus(); };
  useEffect(() => {
    if (!editingDate) return;
    dialogRef.current?.focus();
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") { event.preventDefault(); closeEditor(); return; }
      if (event.key !== "Tab" || !dialogRef.current) return;
      const focusable = Array.from(dialogRef.current.querySelectorAll<HTMLElement>("button, select, input, textarea, [tabindex]:not([tabindex='-1'])"));
      if (!focusable.length) return;
      const first = focusable[0]; const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [editingDate]);
  const selectedDay = days.find(day => day.date === editingDate);
  const updateSlot = (slot: MealSlot, patch: Partial<MealDraft[MealSlot]>) => setDraft(current => ({ ...current, [slot]: { ...current[slot], ...patch } }));
  const addSide = (slot: MealSlot) => setDraft(current => ({ ...current, [slot]: { ...current[slot], sideRecipeIds: [...current[slot].sideRecipeIds, ""] } }));
  const removeSide = (slot: MealSlot, sideIndex: number) => setDraft(current => ({ ...current, [slot]: { ...current[slot], sideRecipeIds: current[slot].sideRecipeIds.filter((_, index) => index !== sideIndex) } }));
  async function submit(event: React.FormEvent) {
    event.preventDefault(); if (!editingDate || savingRef.current) return; savingRef.current = true; setError("");
    try { await onSave({ date: editingDate, meals: Object.fromEntries(MEAL_SLOTS.map(slot => [slot, { entreeRecipeId: draft[slot].entreeRecipeId, sideRecipeIds: draft[slot].sideRecipeIds.filter(Boolean) }])) }); closeEditor(); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not save meals."); }
    finally { savingRef.current = false; }
  }
  const recipeOptions = (role: RecipeRole, selectedId: string | null) => recipes.filter(recipe => { const eligible = (recipe.roles?.length ? recipe.roles : ["ENTREE"]).includes(role); return eligible || recipe.id === selectedId; }).map(recipe => { const roleMismatch = recipe.id === selectedId && !(recipe.roles?.length ? recipe.roles : ["ENTREE"]).includes(role); return <option value={recipe.id} key={recipe.id} disabled={roleMismatch}>{roleMismatch ? `Current selection: ${recipe.name} (role mismatch)` : recipe.name}</option>; });
  return <section className="plan-section"><div className="section-heading"><div><p className="eyebrow">THE NEXT TEN DAYS</p><h2>Meal plan</h2><p className="muted">Set breakfast, lunch, and dinner together for each day.</p></div></div>{recipes.length === 0 && <div className="notice">Create at least one recipe before assigning your plan.</div>}<div className="plan-grid">{days.map((day, index) => <article className="card day-card" key={day.date}><div className="day-number">{String(index + 1).padStart(2, "0")}</div><div className="day-summary"><time>{prettyDate(day.date)}</time><div className="meal-summaries">{MEAL_SLOTS.map(slot => { const meal = day.meals?.[slot] ?? { recipeId: null, recipeName: null, sides: [] }; return <div className="meal-summary" key={slot}><strong>{slot[0] + slot.slice(1).toLowerCase()}</strong><span>{meal.recipeName ?? "No entrée"}{meal.sides?.length ? ` · ${meal.sides.map(side => side.recipeName).join(", ")}` : ""}</span></div>; })}</div><button className="secondary" type="button" onClick={event => { editorTriggerRef.current = event.currentTarget; openEditor(day); }} disabled={!recipes.length}>Set meals</button></div></article>)}</div>{selectedDay && <div className="modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) closeEditor(); }}><div className="modal card meal-editor" ref={dialogRef} role="dialog" tabIndex={-1} aria-modal="true" aria-labelledby="meal-editor-title"><div className="card-heading"><div><p className="eyebrow">DAY EDITOR</p><h2 id="meal-editor-title">Set meals for {prettyDate(selectedDay.date)}</h2></div><button className="text-button" type="button" aria-label="Close meal editor" onClick={closeEditor}>×</button></div><form onSubmit={submit}>{error && <p className="error" role="alert">{error}</p>}{MEAL_SLOTS.map(slot => <fieldset className="meal-editor-slot" key={slot}><legend>{slot[0] + slot.slice(1).toLowerCase()}</legend><label>Entrée<select aria-label={`${slot} entrée`} value={draft[slot].entreeRecipeId ?? ""} onChange={e => updateSlot(slot, { entreeRecipeId: e.target.value || null })}><option value="">No entrée</option>{recipeOptions("ENTREE", draft[slot].entreeRecipeId)}</select></label>{draft[slot].sideRecipeIds.map((sideId, sideIndex) => <div className="side-picker" key={`${slot}-${sideIndex}`}><label>Side {sideIndex + 1}<select aria-label={`${slot} side ${sideIndex + 1}`} value={sideId} onChange={e => updateSlot(slot, { sideRecipeIds: draft[slot].sideRecipeIds.map((value, index) => index === sideIndex ? e.target.value : value) })}><option value="">No side</option>{recipeOptions("SIDE", sideId)}</select></label>{sideIndex > 0 && <button className="text-button" type="button" aria-label={`${slot} remove side ${sideIndex + 1}`} onClick={() => removeSide(slot, sideIndex)}>Remove side</button>}</div>)}<button className="text-button" type="button" onClick={event => { event.preventDefault(); event.stopPropagation(); addSide(slot); }}>Add a Side</button>{recipes.some(recipe => recipe.tags?.includes(slot as RecipeTag)) && <p className="recommendation" role="note">Recommended for {slot[0] + slot.slice(1).toLowerCase()} — recommendations are hints; all recipes remain available.</p>}</fieldset>)}<div className="modal-actions"><button className="secondary" type="button" onClick={closeEditor}>Cancel</button><button className="primary" type="submit">Save</button></div></form></div></div>}</section>;
}
function Empty({ text }: { text: string }) { return <div className="empty card"><span>✦</span><p>{text}</p></div>; }
