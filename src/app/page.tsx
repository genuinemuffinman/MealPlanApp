"use client";

import { useEffect, useMemo, useState } from "react";

type Ingredient = { name: string; quantity: number; unit: string };
type Recipe = { id: string; name: string; servings: number; instructions: string; ingredients: Ingredient[] };
type PantryItem = { id: string; name: string; quantity: number; unit: string; location: string; expiry_date?: string };
type PlanDay = { date: string; recipeId: string | null; recipeName: string | null };

const blankIngredient = (): Ingredient => ({ name: "", quantity: 1, unit: "" });
const prettyDate = (value: string) => new Date(`${value}T12:00:00`).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });

export default function Home() {
  const [tab, setTab] = useState<"recipes" | "pantry" | "plan">("recipes");
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [pantry, setPantry] = useState<PantryItem[]>([]);
  const [plan, setPlan] = useState<PlanDay[]>([]);
  const [notice, setNotice] = useState("");

  async function load() {
    const [r, p, m] = await Promise.all([fetch("/api/recipes"), fetch("/api/pantry"), fetch("/api/meal-plan")]);
    if (r.ok) setRecipes(await r.json());
    if (p.ok) setPantry(await p.json());
    if (m.ok) setPlan(await m.json());
  }
  useEffect(() => { load().catch(() => setNotice("The database is not reachable yet. Start PostgreSQL and reload.")); }, []);
  async function create(path: string, body: unknown) {
    const response = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error ?? "Could not save.");
    await load(); setNotice("Saved.");
  }

  return <main className="shell">
    <header className="hero"><div><p className="eyebrow">MEALPLAN / ALPHA</p><h1>Make the week easier.</h1><p className="subtitle">A private household workspace for recipes, pantry inventory, and a focused 10-day plan.</p></div><div className="status"><span className="dot" /> No-login homelab alpha</div></header>
    {notice && <div className="notice" role="status">{notice}<button onClick={() => setNotice("")}>×</button></div>}
    <nav className="tabs" aria-label="Main sections">{([["recipes", "Recipes"], ["pantry", "Pantry"], ["plan", "10-day plan"]] as const).map(([key, label]) => <button className={tab === key ? "active" : ""} onClick={() => setTab(key)} key={key}>{label}<span>{key === "recipes" ? recipes.length : key === "pantry" ? pantry.length : 10}</span></button>)}</nav>
    {tab === "recipes" && <Recipes recipes={recipes} onCreate={(body) => create("/api/recipes", body)} />}
    {tab === "pantry" && <Pantry items={pantry} onCreate={(body) => create("/api/pantry", body)} />}
    {tab === "plan" && <MealPlan days={plan} recipes={recipes} onAssign={(body) => create("/api/meal-plan", body)} />}
  </main>;
}

function Recipes({ recipes, onCreate }: { recipes: Recipe[]; onCreate: (body: unknown) => Promise<void> }) {
  const [name, setName] = useState(""); const [servings, setServings] = useState(4); const [instructions, setInstructions] = useState(""); const [ingredients, setIngredients] = useState<Ingredient[]>([blankIngredient()]); const [error, setError] = useState("");
  async function submit(event: React.FormEvent) { event.preventDefault(); setError(""); try { await onCreate({ name, servings, instructions, ingredients }); setName(""); setInstructions(""); setIngredients([blankIngredient()]); } catch (e) { setError(e instanceof Error ? e.message : "Could not save recipe."); } }
  return <section className="grid-layout"><form className="card form-card" onSubmit={submit}><div className="card-heading"><div><p className="eyebrow">NEW RECIPE</p><h2>Define a recipe</h2></div><span className="accent-mark">✦</span></div>{error && <p className="error">{error}</p>}<label>Recipe name<input value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Weeknight chili" required /></label><label>Servings<input type="number" min="1" value={servings} onChange={e => setServings(Number(e.target.value))} /></label><div><div className="label-row"><label>Ingredients</label><button className="text-button" type="button" onClick={() => setIngredients([...ingredients, blankIngredient()])}>+ Add ingredient</button></div>{ingredients.map((ingredient, i) => <div className="ingredient-row" key={i}><input aria-label={`Ingredient ${i + 1} name`} placeholder="Ingredient" value={ingredient.name} onChange={e => setIngredients(ingredients.map((x,j) => j===i ? {...x,name:e.target.value} : x))} /><input aria-label={`Ingredient ${i + 1} quantity`} type="number" min="0" step="0.01" value={ingredient.quantity} onChange={e => setIngredients(ingredients.map((x,j) => j===i ? {...x,quantity:Number(e.target.value)} : x))} /><input aria-label={`Ingredient ${i + 1} unit`} placeholder="unit" value={ingredient.unit} onChange={e => setIngredients(ingredients.map((x,j) => j===i ? {...x,unit:e.target.value} : x))} /></div>)}</div><label>Instructions<textarea value={instructions} onChange={e => setInstructions(e.target.value)} placeholder="Brief cooking steps..." rows={4} /></label><button className="primary" type="submit">Save recipe</button></form><div><div className="section-heading"><div><p className="eyebrow">YOUR LIBRARY</p><h2>Recipes</h2></div><span className="count">{recipes.length} saved</span></div>{recipes.length === 0 ? <Empty text="Your saved recipes will appear here." /> : <div className="stack">{recipes.map(recipe => <article className="card recipe-card" key={recipe.id}><div><h3>{recipe.name}</h3><p className="muted">{recipe.servings} servings · {recipe.ingredients?.length ?? 0} ingredients</p></div><ul>{recipe.ingredients?.map((i, index) => <li key={index}>{i.quantity} {i.unit} {i.name}</li>)}</ul>{recipe.instructions && <p className="instructions">{recipe.instructions}</p>}</article>)}</div>}</div></section>;
}

function Pantry({ items, onCreate }: { items: PantryItem[]; onCreate: (body: unknown) => Promise<void> }) {
  const [form, setForm] = useState({name:"",quantity:1,unit:"",location:"PANTRY",expiryDate:""}); const [error,setError]=useState("");
  async function submit(event: React.FormEvent) { event.preventDefault(); setError(""); try { await onCreate(form); setForm({name:"",quantity:1,unit:"",location:"PANTRY",expiryDate:""}); } catch(e) { setError(e instanceof Error ? e.message : "Could not save item."); } }
  const grouped = useMemo(() => items.reduce<Record<string,PantryItem[]>>((a,item) => ((a[item.location] ??= []).push(item), a), {}), [items]);
  return <section className="grid-layout"><form className="card form-card" onSubmit={submit}><div className="card-heading"><div><p className="eyebrow">INVENTORY</p><h2>Add pantry item</h2></div><span className="accent-mark">◒</span></div>{error && <p className="error">{error}</p>}<label>Item name<input required value={form.name} onChange={e=>setForm({...form,name:e.target.value})} placeholder="e.g. Canned tomatoes" /></label><div className="two-col"><label>Quantity<input type="number" min="0" step="0.01" value={form.quantity} onChange={e=>setForm({...form,quantity:Number(e.target.value)})} /></label><label>Unit<input value={form.unit} onChange={e=>setForm({...form,unit:e.target.value})} placeholder="cans, lb, each" /></label></div><label>Location<select value={form.location} onChange={e=>setForm({...form,location:e.target.value})}><option>PANTRY</option><option>FRIDGE</option><option>FREEZER</option></select></label><label>Expiry date <span className="muted">(optional)</span><input type="date" value={form.expiryDate} onChange={e=>setForm({...form,expiryDate:e.target.value})} /></label><button className="primary" type="submit">Add to inventory</button></form><div><div className="section-heading"><div><p className="eyebrow">AT A GLANCE</p><h2>Pantry inventory</h2></div><span className="count">{items.length} items</span></div>{items.length===0 ? <Empty text="Add what you have on hand to make planning easier." /> : <div className="pantry-groups">{Object.entries(grouped).map(([location, group])=><div className="card" key={location}><h3 className="group-title">{location}</h3>{group.map(item=><div className="pantry-row" key={item.id}><div><strong>{item.name}</strong><p className="muted">{item.quantity} {item.unit}</p></div>{item.expiry_date && <time>Best by {item.expiry_date.slice(0,10)}</time>}</div>)}</div>)}</div>}</div></section>;
}

function MealPlan({ days, recipes, onAssign }: { days: PlanDay[]; recipes: Recipe[]; onAssign: (body: unknown) => Promise<void> }) { return <section className="plan-section"><div className="section-heading"><div><p className="eyebrow">THE NEXT TEN DAYS</p><h2>Meal plan</h2><p className="muted">Choose a recipe for each day. Changes save immediately.</p></div></div>{recipes.length===0 && <div className="notice">Create at least one recipe before assigning your plan.</div>}<div className="plan-grid">{days.map((day,index)=><div className={`card day-card ${day.recipeId ? "filled" : ""}`} key={day.date}><div className="day-number">{String(index+1).padStart(2,"0")}</div><div><time>{prettyDate(day.date)}</time><select aria-label={`Recipe for ${day.date}`} value={day.recipeId ?? ""} disabled={!recipes.length} onChange={e=>onAssign({date:day.date,recipeId:e.target.value})}><option value="">No meal planned</option>{recipes.map(recipe=><option value={recipe.id} key={recipe.id}>{recipe.name}</option>)}</select></div></div>)}</div></section> }
function Empty({text}:{text:string}) { return <div className="empty card"><span>✦</span><p>{text}</p></div> }
