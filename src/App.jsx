import { useEffect, useMemo, useRef, useState } from "react";

const CATEGORIES = ["Breakfast", "Lunch", "Dinner", "Snack"];
const NUTRIENTS = [
  { key: "protein", label: "Protein", unit: "g" },
  { key: "carbs", label: "Carbs", unit: "g" },
  { key: "fiber", label: "Fiber", unit: "g" },
  { key: "calories", label: "Calories", unit: "kcal" },
];
const ENTRIES_KEY = "dietchart.entries.v1";
const GOALS_KEY = "dietchart.goals.v1";
const DEFAULT_GOALS = { protein: "", carbs: "", fiber: "", calories: "" };

/* ---------- helpers ---------- */
const pad = (n) => String(n).padStart(2, "0");
const toISO = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const todayISO = () => toISO(new Date());
const parseISO = (iso) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
};
const shiftDate = (iso, days) => {
  const d = parseISO(iso);
  d.setDate(d.getDate() + days);
  return toISO(d);
};
const formatDate = (iso) =>
  parseISO(iso).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
const formatMonth = (ym) =>
  parseISO(ym + "-01").toLocaleDateString("en-GB", { month: "long", year: "numeric" });
const fmt = (n) => (Math.round(n * 10) / 10).toLocaleString("en-GB");

function load(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}
function save(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage full or blocked: app keeps working in memory */
  }
}

// Nutrition for the amount eaten: (grams / 100) x value per 100g
const nutritionOf = (e) => {
  const f = e.grams / 100;
  return {
    protein: e.protein * f,
    carbs: e.carbs * f,
    fiber: e.fiber * f,
    calories: (e.calories || 0) * f,
  };
};
const totalOf = (entries) =>
  entries.reduce(
    (t, e) => {
      const n = nutritionOf(e);
      NUTRIENTS.forEach(({ key }) => (t[key] += n[key]));
      return t;
    },
    { protein: 0, carbs: 0, fiber: 0, calories: 0 }
  );

const emptyForm = (date) => ({
  name: "",
  amount: "",
  unit: "g",
  category: "Breakfast",
  date,
  protein: "",
  carbs: "",
  fiber: "",
  calories: "",
});

/* ---------- components ---------- */
function SummaryCard({ nutrient, total, goal }) {
  const hasGoal = goal > 0;
  const reached = hasGoal && total >= goal;
  const pct = hasGoal ? Math.min(100, (total / goal) * 100) : 0;
  return (
    <article className={"card" + (reached ? " reached" : "")}>
      <h3>{nutrient.label}</h3>
      <p className="big">
        {fmt(total)}
        <span>{nutrient.unit}</span>
      </p>
      <div
        className="bar"
        role="progressbar"
        aria-label={`${nutrient.label} progress`}
        aria-valuemin="0"
        aria-valuemax="100"
        aria-valuenow={Math.round(pct)}
      >
        <i style={{ width: pct + "%" }} />
      </div>
      {hasGoal ? (
        <dl>
          <div>
            <dt>Goal.</dt>
            <dd>
              {fmt(goal)} {nutrient.unit}
            </dd>
          </div>
          <div>
            <dt>Remaining</dt>
            <dd>{reached ? "Goal reached" : `${fmt(goal - total)} ${nutrient.unit}`}</dd>
          </div>
        </dl>
      ) : (
        <p className="muted">No goal set</p>
      )}
    </article>
  );
}

function FoodForm({ form, setForm, errors, editing, onSubmit, onClear }) {
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const num = (k, label, optional) => (
    <label className="field">
      <span>
        {label}
        {optional && <em> (optional)</em>}
      </span>
      <input
        type="number"
        inputMode="decimal"
        min="0"
        step="any"
        value={form[k]}
        onChange={set(k)}
        aria-invalid={!!errors[k]}
      />
      {errors[k] && <small className="error">{errors[k]}</small>}
    </label>
  );
  return (
    <form className="panel" onSubmit={onSubmit} noValidate>
      <h2>{editing ? "Edit food" : "Add food"}</h2>
      <label className="field">
        <span>Food name</span>
        <input type="text" value={form.name} onChange={set("name")} placeholder="e.g. Paneer" aria-invalid={!!errors.name} />
        {errors.name && <small className="error">{errors.name}</small>}
      </label>
      <div className="row">
        {num("amount", "Amount")}
        <label className="field narrow">
          <span>Unit</span>
          <select value={form.unit} onChange={set("unit")}>
            <option value="g">g</option>
            <option value="kg">kg</option>
          </select>
        </label>
      </div>
      <div className="row">
        <label className="field">
          <span>Category</span>
          <select value={form.category} onChange={set("category")}>
            {CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Date</span>
          <input type="date" value={form.date} onChange={set("date")} aria-invalid={!!errors.date} />
          {errors.date && <small className="error">{errors.date}</small>}
        </label>
      </div>
      <p className="legend">Nutrition per 100 g</p>
      <div className="row">
        {num("protein", "Protein (g)")}
        {num("carbs", "Carbs (g)")}
      </div>
      <div className="row">
        {num("fiber", "Fiber (g)")}
        {num("calories", "Calories (kcal)", true)}
      </div>
      <div className="actions">
        <button type="submit" className="primary">
          {editing ? "Save changes" : "Add food"}
        </button>
        <button type="button" onClick={onClear}>
          {editing ? "Cancel edit" : "Clear form"}
        </button>
      </div>
    </form>
  );
}

function GoalsPanel({ goals, setGoals }) {
  return (
    <section className="panel">
      <h2>Daily minimum goals</h2>
      <p className="muted">Saved automatically. Leave a goal empty to skip it.</p>
      <div className="row">
        {NUTRIENTS.map((n) => (
          <label className="field" key={n.key}>
            <span>
              {n.label} ({n.unit})
            </span>
            <input
              type="number"
              inputMode="decimal"
              min="0"
              step="any"
              value={goals[n.key]}
              onChange={(e) => setGoals({ ...goals, [n.key]: e.target.value })}
            />
          </label>
        ))}
      </div>
    </section>
  );
}

function DietTable({ entries, onEdit, onDelete, totals }) {
  if (entries.length === 0) {
    return (
      <div className="empty">
        <strong>No food added for this day.</strong>
        <p>Use the form to add your first meal.</p>
      </div>
    );
  }
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Food</th>
            <th>Amount</th>
            <th>Category</th>
            <th className="num">Protein</th>
            <th className="num">Carbs</th>
            <th className="num">Fiber</th>
            <th className="num">Calories</th>
            <th>
              <span className="sr">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {entries.map((e) => {
            const n = nutritionOf(e);
            return (
              <tr key={e.id}>
                <td data-label="Food">{e.name}</td>
                <td data-label="Amount">{e.grams >= 1000 ? `${fmt(e.grams / 1000)} kg` : `${fmt(e.grams)} g`}</td>
                <td data-label="Category">{e.category}</td>
                <td data-label="Protein" className="num">{fmt(n.protein)} g</td>
                <td data-label="Carbs" className="num">{fmt(n.carbs)} g</td>
                <td data-label="Fiber" className="num">{fmt(n.fiber)} g</td>
                <td data-label="Calories" className="num">{e.calories == null ? "—" : `${fmt(n.calories)} kcal`}</td>
                <td className="btns">
                  <button onClick={() => onEdit(e)} aria-label={`Edit ${e.name}`}>Edit</button>
                  <button className="danger" onClick={() => onDelete(e)} aria-label={`Delete ${e.name}`}>Delete</button>
                </td>
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr>
            <th colSpan="3">Daily total</th>
            <th className="num">{fmt(totals.protein)} g</th>
            <th className="num">{fmt(totals.carbs)} g</th>
            <th className="num">{fmt(totals.fiber)} g</th>
            <th className="num">{fmt(totals.calories)} kcal</th>
            <th />
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

function MonthlySummary({ entries, month, setMonth }) {
  const monthEntries = entries.filter((e) => e.date.startsWith(month));
  const totals = totalOf(monthEntries);
  const daysLogged = new Set(monthEntries.map((e) => e.date)).size;
  return (
    <section className="panel">
      <div className="panel-head">
        <h2>Monthly summary</h2>
        <label className="inline">
          <span className="sr">Month</span>
          <input type="month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} />
        </label>
      </div>
      {monthEntries.length === 0 ? (
        <div className="empty">
          <strong>No entries in {formatMonth(month)}.</strong>
        </div>
      ) : (
        <>
          <p className="muted">
            {monthEntries.length} food {monthEntries.length === 1 ? "entry" : "entries"} across {daysLogged}{" "}
            {daysLogged === 1 ? "day" : "days"} logged. Averages are per day logged.
          </p>
          <div className="table-wrap">
            <table className="month">
              <thead>
                <tr>
                  <th>Nutrient</th>
                  <th className="num">Month total</th>
                  <th className="num">Daily average</th>
                </tr>
              </thead>
              <tbody>
                {NUTRIENTS.map((n) => (
                  <tr key={n.key}>
                    <td>{n.label}</td>
                    <td className="num">{fmt(totals[n.key])} {n.unit}</td>
                    <td className="num">{fmt(totals[n.key] / daysLogged)} {n.unit}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}

/* ---------- app ---------- */
export default function App() {
  const [entries, setEntries] = useState(() => load(ENTRIES_KEY, []));
  const [goals, setGoals] = useState(() => ({ ...DEFAULT_GOALS, ...load(GOALS_KEY, {}) }));
  const [selectedDate, setSelectedDate] = useState(todayISO());
  const [month, setMonth] = useState(todayISO().slice(0, 7));
  const [form, setForm] = useState(() => emptyForm(todayISO()));
  const [errors, setErrors] = useState({});
  const [editingId, setEditingId] = useState(null);
  const formRef = useRef(null);

  useEffect(() => save(ENTRIES_KEY, entries), [entries]);
  useEffect(() => save(GOALS_KEY, goals), [goals]);

  // Keep the form's date in step with the day being viewed (unless editing)
  useEffect(() => {
    if (!editingId) setForm((f) => ({ ...f, date: selectedDate }));
  }, [selectedDate, editingId]);

  const dayEntries = useMemo(() => entries.filter((e) => e.date === selectedDate), [entries, selectedDate]);
  const dayTotals = useMemo(() => totalOf(dayEntries), [dayEntries]);

  const resetForm = () => {
    setEditingId(null);
    setErrors({});
    setForm(emptyForm(selectedDate));
  };

  const validate = () => {
    const err = {};
    const isNum = (v) => v !== "" && Number.isFinite(Number(v)) && Number(v) >= 0;
    if (!form.name.trim()) err.name = "Enter a food name.";
    if (!(Number(form.amount) > 0)) err.amount = "Enter an amount greater than 0.";
    if (!form.date) err.date = "Choose a date.";
    ["protein", "carbs", "fiber"].forEach((k) => {
      if (!isNum(form[k])) err[k] = "Enter 0 or more.";
    });
    if (form.calories !== "" && !isNum(form.calories)) err.calories = "Enter 0 or more.";
    return err;
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const err = validate();
    setErrors(err);
    if (Object.keys(err).length) return;

    const amount = Number(form.amount);
    const entry = {
      id: editingId || crypto.randomUUID?.() || String(Date.now()),
      name: form.name.trim(),
      grams: form.unit === "kg" ? amount * 1000 : amount,
      category: form.category,
      date: form.date,
      protein: Number(form.protein),
      carbs: Number(form.carbs),
      fiber: Number(form.fiber),
      calories: form.calories === "" ? null : Number(form.calories),
    };
    setEntries((list) => (editingId ? list.map((x) => (x.id === editingId ? entry : x)) : [...list, entry]));
    setSelectedDate(entry.date);
    setEditingId(null);
    setErrors({});
    setForm(emptyForm(entry.date));
  };

  const handleEdit = (entry) => {
    setEditingId(entry.id);
    setErrors({});
    setForm({
      name: entry.name,
      amount: String(entry.grams),
      unit: "g",
      category: entry.category,
      date: entry.date,
      protein: String(entry.protein),
      carbs: String(entry.carbs),
      fiber: String(entry.fiber),
      calories: entry.calories == null ? "" : String(entry.calories),
    });
    formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const handleDelete = (entry) => {
    if (!window.confirm(`Delete "${entry.name}"?`)) return;
    setEntries((list) => list.filter((x) => x.id !== entry.id));
    if (editingId === entry.id) resetForm();
  };

  return (
    <div className="app">
      <header className="top">
        <div>
          <h1>Diet Chart</h1>
          <p className="muted">Today is {formatDate(todayISO())}</p>
        </div>
        <div className="datenav">
          <button onClick={() => setSelectedDate(shiftDate(selectedDate, -1))} aria-label="Previous day">‹ Prev</button>
          <label className="inline">
            <span className="sr">Select date</span>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
            />
          </label>
          <button onClick={() => setSelectedDate(shiftDate(selectedDate, 1))} aria-label="Next day">Next ›</button>
          {selectedDate !== todayISO() && <button onClick={() => setSelectedDate(todayISO())}>Today</button>}
        </div>
      </header>

      <h2 className="day-title">{formatDate(selectedDate)}</h2>
      <section className="cards" aria-label="Daily nutrition summary">
        {NUTRIENTS.map((n) => (
          <SummaryCard key={n.key} nutrient={n} total={dayTotals[n.key]} goal={Number(goals[n.key]) || 0} />
        ))}
      </section>

      <main className="layout">
        <div className="side" ref={formRef}>
          <FoodForm
            form={form}
            setForm={setForm}
            errors={errors}
            editing={!!editingId}
            onSubmit={handleSubmit}
            onClear={resetForm}
          />
          <GoalsPanel goals={goals} setGoals={setGoals} />
        </div>
        <div className="main">
          <section className="panel">
            <h2>Diet chart</h2>
            <DietTable entries={dayEntries} totals={dayTotals} onEdit={handleEdit} onDelete={handleDelete} />
          </section>
          <MonthlySummary entries={entries} month={month} setMonth={setMonth} />
        </div>
      </main>
    </div>
  );
}
