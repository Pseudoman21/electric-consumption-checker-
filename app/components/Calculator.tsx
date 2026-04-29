"use client";

import { useState, useCallback } from "react";

interface Appliance {
  id: string;
  name: string;
  watts: number;
  quantity: number;
  hoursPerDay: number;
  savedAt?: string;
}

interface Results {
  kwhPerDay: number;
  kwhPerMonth: number;
  kwhPerYear: number;
  costPerDay: number;
  costPerMonth: number;
  costPerYear: number;
}

const DEFAULT_PRICE = 11;
const STORAGE_KEY = "electric-appliances";
const LIST_KEY = "electric-appliances-list";
const PRICE_KEY = "electric-price-per-kwh";

function compute(watts: number, hours: number, price: number): Results {
  const kwhPerDay = (watts * hours) / 1000;
  const kwhPerMonth = kwhPerDay * 30;
  const kwhPerYear = kwhPerDay * 365;
  return {
    kwhPerDay,
    kwhPerMonth,
    kwhPerYear,
    costPerDay: kwhPerDay * price,
    costPerMonth: kwhPerMonth * price,
    costPerYear: kwhPerYear * price,
  };
}

function sumResults(list: Appliance[], price: number): Results {
  return list.reduce(
    (acc, a) => {
      const r = compute(a.watts * (a.quantity ?? 1), a.hoursPerDay, price);
      return {
        kwhPerDay: acc.kwhPerDay + r.kwhPerDay,
        kwhPerMonth: acc.kwhPerMonth + r.kwhPerMonth,
        kwhPerYear: acc.kwhPerYear + r.kwhPerYear,
        costPerDay: acc.costPerDay + r.costPerDay,
        costPerMonth: acc.costPerMonth + r.costPerMonth,
        costPerYear: acc.costPerYear + r.costPerYear,
      };
    },
    { kwhPerDay: 0, kwhPerMonth: 0, kwhPerYear: 0, costPerDay: 0, costPerMonth: 0, costPerYear: 0 }
  );
}

function fmt(n: number, decimals = 2) {
  return n.toFixed(decimals);
}

function fmtCurrency(n: number) {
  return "₱" + n.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function StatCard({
  label,
  kwh,
  cost,
  highlight,
  accent,
}: {
  label: string;
  kwh: number;
  cost: number;
  highlight?: boolean;
  accent?: "green";
}) {
  const base =
    accent === "green"
      ? "bg-green-600 text-white"
      : highlight
      ? "bg-blue-600 text-white"
      : "bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700";

  return (
    <div className={`rounded-xl p-4 flex flex-col gap-1 ${base}`}>
      <span className={`text-xs font-semibold uppercase tracking-wider ${highlight || accent ? "text-white/70" : "text-gray-500 dark:text-gray-400"}`}>
        {label}
      </span>
      <span className={`text-2xl font-bold ${highlight || accent ? "text-white" : "text-gray-900 dark:text-white"}`}>
        {fmtCurrency(cost)}
      </span>
      <span className={`text-sm ${highlight || accent ? "text-white/60" : "text-gray-500 dark:text-gray-400"}`}>
        {fmt(kwh)} kWh
      </span>
    </div>
  );
}

export default function Calculator() {
  const [globalPrice, setGlobalPrice] = useState<string>(() => {
    if (typeof window === "undefined") return "";
    try { return localStorage.getItem(PRICE_KEY) ?? ""; } catch { return ""; }
  });
  const [name, setName] = useState("");
  const [watts, setWatts] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [hours, setHours] = useState("");
  const [results, setResults] = useState<Results | null>(null);
  const [saved, setSaved] = useState<Appliance[]>(() => {
    if (typeof window === "undefined") return [];
    try { return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]"); } catch { return []; }
  });
  const [applianceList, setApplianceList] = useState<Appliance[]>(() => {
    if (typeof window === "undefined") return [];
    try { return JSON.parse(localStorage.getItem(LIST_KEY) ?? "[]"); } catch { return []; }
  });
  const [editingId, setEditingId] = useState<string | null>(null);
  const [pendingEdit, setPendingEdit] = useState<Appliance | null>(null);
  const [saveMsg, setSaveMsg] = useState("");
  const [addMsg, setAddMsg] = useState("");
  const [errors, setErrors] = useState<{ watts?: string; hours?: string }>({});
  const [showTotal, setShowTotal] = useState(false);

  const effectivePrice =
    globalPrice && !isNaN(Number(globalPrice)) && Number(globalPrice) > 0
      ? Number(globalPrice)
      : DEFAULT_PRICE;

  const handlePriceChange = (val: string) => {
    setGlobalPrice(val);
    try {
      if (val) localStorage.setItem(PRICE_KEY, val);
      else localStorage.removeItem(PRICE_KEY);
    } catch { /* ignore */ }
    if (results && watts && hours) {
      const p = val && !isNaN(Number(val)) && Number(val) > 0 ? Number(val) : DEFAULT_PRICE;
      const qty = quantity && !isNaN(Number(quantity)) && Number(quantity) >= 1 ? Math.floor(Number(quantity)) : 1;
      setResults(compute(Number(watts) * qty, Number(hours), p));
    }
  };

  const validate = useCallback(() => {
    const e: { watts?: string; hours?: string } = {};
    if (!watts || isNaN(Number(watts)) || Number(watts) <= 0)
      e.watts = "Enter a valid wattage (e.g. 100)";
    if (!hours || isNaN(Number(hours)) || Number(hours) <= 0 || Number(hours) > 24)
      e.hours = "Enter hours between 0 and 24";
    return e;
  }, [watts, hours]);

  const effectiveQuantity = quantity && !isNaN(Number(quantity)) && Number(quantity) >= 1
    ? Math.floor(Number(quantity))
    : 1;

  const isFormDirty = !!(name || watts || hours || results);

  const loadAppliance = (appliance: Appliance) => {
    setName(appliance.name);
    setWatts(String(appliance.watts));
    setQuantity(String(appliance.quantity ?? 1));
    setHours(String(appliance.hoursPerDay));
    setErrors({});
    const qty = appliance.quantity ?? 1;
    setResults(compute(appliance.watts * qty, appliance.hoursPerDay, effectivePrice));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleListItemClick = (appliance: Appliance) => {
    if (editingId === appliance.id) return;
    if (isFormDirty) {
      setPendingEdit(appliance);
    } else {
      setEditingId(appliance.id);
      loadAppliance(appliance);
    }
  };

  const confirmPendingEdit = () => {
    if (!pendingEdit) return;
    setEditingId(pendingEdit.id);
    loadAppliance(pendingEdit);
    setPendingEdit(null);
  };

  const cancelPendingEdit = () => setPendingEdit(null);

  const cancelEditing = () => {
    setEditingId(null);
    setName("");
    setWatts("");
    setQuantity("1");
    setHours("");
    setResults(null);
    setErrors({});
  };

  const handleCalculate = () => {
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length > 0) return;
    setResults(compute(Number(watts) * effectiveQuantity, Number(hours), effectivePrice));
  };

  const handleAddToList = () => {
    if (!results) return;
    let updated: Appliance[];
    if (editingId) {
      updated = applianceList.map((a) =>
        a.id === editingId
          ? { ...a, name: name.trim() || "Unnamed Appliance", watts: Number(watts), quantity: effectiveQuantity, hoursPerDay: Number(hours) }
          : a
      );
      setAddMsg("Updated!");
    } else {
      const entry: Appliance = {
        id: crypto.randomUUID(),
        name: name.trim() || "Unnamed Appliance",
        watts: Number(watts),
        quantity: effectiveQuantity,
        hoursPerDay: Number(hours),
      };
      updated = [...applianceList, entry];
      setAddMsg("Added!");
    }
    setApplianceList(updated);
    localStorage.setItem(LIST_KEY, JSON.stringify(updated));
    setTimeout(() => setAddMsg(""), 2000);
    setEditingId(null);
    setName("");
    setWatts("");
    setQuantity("1");
    setHours("");
    setResults(null);
    setErrors({});
  };

  const handleRemoveFromList = (id: string) => {
    const updated = applianceList.filter((a) => a.id !== id);
    setApplianceList(updated);
    localStorage.setItem(LIST_KEY, JSON.stringify(updated));
    if (updated.length === 0) setShowTotal(false);
    if (editingId === id) cancelEditing();
  };

  const handleClearList = () => {
    setApplianceList([]);
    localStorage.removeItem(LIST_KEY);
    setShowTotal(false);
  };

  const handleSave = () => {
    if (!results) return;
    const entry: Appliance = {
      id: crypto.randomUUID(),
      name: name.trim() || "Unnamed Appliance",
      watts: Number(watts),
      quantity: effectiveQuantity,
      hoursPerDay: Number(hours),
      savedAt: new Date().toISOString(),
    };
    const updated = [entry, ...saved];
    setSaved(updated);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    setSaveMsg("Saved!");
    setTimeout(() => setSaveMsg(""), 2000);
  };

  const handleLoadSaved = (appliance: Appliance) => {
    loadAppliance(appliance);
    setEditingId(null);
  };

  const handleDeleteSaved = (id: string) => {
    const updated = saved.filter((a) => a.id !== id);
    setSaved(updated);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  };

  const totals = sumResults(applianceList, effectivePrice);

  return (
    <div className="min-h-screen bg-linear-to-br from-blue-50 via-white to-indigo-50 dark:from-gray-950 dark:via-gray-900 dark:to-gray-950 py-10 px-4">
      <div className="max-w-2xl mx-auto space-y-6">

        {/* Header */}
        <div className="text-center space-y-1">
          <h1 className="text-3xl font-bold text-gray-900 dark:text-white">
            Electric Consumption Checker
          </h1>
          <p className="text-gray-500 dark:text-gray-400 text-sm">
            Calculate how much an appliance costs to run
          </p>
        </div>

        {/* Global Rate */}
        <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-sm border border-gray-200 dark:border-gray-800 p-5">
          <div className="flex items-center gap-4">
            <div className="flex-1">
              <label className="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-1">
                Electricity Rate (₱ per kWh)
              </label>
              <p className="text-xs text-gray-400 mb-2">
                Applied to all appliances. Default is ₱{DEFAULT_PRICE}/kWh.
              </p>
              <div className="relative max-w-xs">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-sm">₱</span>
                <input
                  type="number"
                  value={globalPrice}
                  onChange={(e) => handlePriceChange(e.target.value)}
                  placeholder={String(DEFAULT_PRICE)}
                  min="0"
                  step="0.01"
                  className="w-full rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 pl-7 pr-4 py-2.5 text-sm text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
                />
              </div>
            </div>
            <div className="text-right shrink-0">
              <div className="text-xs text-gray-400 mb-0.5">Current rate</div>
              <div className="text-2xl font-bold text-blue-600 dark:text-blue-400">
                ₱{effectivePrice}
              </div>
              <div className="text-xs text-gray-400">per kWh</div>
            </div>
          </div>
        </div>

        {/* Input Card */}
        <div className={`bg-white dark:bg-gray-900 rounded-2xl shadow-sm border p-6 space-y-5 ${editingId ? "border-blue-400 dark:border-blue-600 ring-2 ring-blue-100 dark:ring-blue-900/40" : "border-gray-200 dark:border-gray-800"}`}>
          <div className="flex items-center justify-between">
            {editingId ? (
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-blue-500">Editing</span>
                <h2 className="text-lg font-semibold text-gray-800 dark:text-white">{name || "Appliance"}</h2>
              </div>
            ) : (
              <h2 className="text-lg font-semibold text-gray-800 dark:text-white">Appliance Details</h2>
            )}
            {editingId && (
              <button onClick={cancelEditing} className="text-xs text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 flex items-center gap-1 transition">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
                  <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
                </svg>
                Cancel edit
              </button>
            )}
          </div>

          {/* Pending edit confirmation */}
          {pendingEdit && (
            <div className="rounded-lg bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-700 p-3 flex items-center justify-between gap-3">
              <p className="text-sm text-amber-800 dark:text-amber-300">
                Replace current entry with <span className="font-semibold">{pendingEdit.name}</span>?
              </p>
              <div className="flex gap-2 shrink-0">
                <button onClick={confirmPendingEdit} className="text-xs font-semibold bg-amber-500 hover:bg-amber-600 text-white rounded-md px-3 py-1.5 transition">Replace</button>
                <button onClick={cancelPendingEdit} className="text-xs font-medium text-amber-700 dark:text-amber-400 hover:underline">Keep</button>
              </div>
            </div>
          )}

          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                Appliance Name <span className="text-gray-400 font-normal">(optional)</span>
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Air Conditioner"
                className="w-full rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 px-4 py-2.5 text-sm text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
              />
            </div>

            <div className="flex gap-3">
              <div className="flex-1">
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Power Consumption <span className="text-gray-400 font-normal">(watts)</span>
                </label>
                <input
                  type="number"
                  value={watts}
                  onChange={(e) => { setWatts(e.target.value); setErrors((p) => ({ ...p, watts: undefined })); }}
                  placeholder="e.g. 60"
                  min="0"
                  className={`w-full rounded-lg border px-4 py-2.5 text-sm text-gray-900 dark:text-white placeholder-gray-400 bg-white dark:bg-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition ${
                    errors.watts ? "border-red-400" : "border-gray-300 dark:border-gray-700"
                  }`}
                />
                {errors.watts && <p className="text-red-500 text-xs mt-1">{errors.watts}</p>}
              </div>
              <div className="w-28">
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Quantity
                </label>
                <input
                  type="number"
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  placeholder="1"
                  min="1"
                  step="1"
                  className="w-full rounded-lg border border-gray-300 dark:border-gray-700 px-4 py-2.5 text-sm text-gray-900 dark:text-white placeholder-gray-400 bg-white dark:bg-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                Hours Used Per Day
              </label>
              <input
                type="number"
                value={hours}
                onChange={(e) => { setHours(e.target.value); setErrors((p) => ({ ...p, hours: undefined })); }}
                placeholder="e.g. 8"
                min="0"
                max="24"
                step="0.5"
                className={`w-full rounded-lg border px-4 py-2.5 text-sm text-gray-900 dark:text-white placeholder-gray-400 bg-white dark:bg-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition ${
                  errors.hours ? "border-red-400" : "border-gray-300 dark:border-gray-700"
                }`}
              />
              {errors.hours && <p className="text-red-500 text-xs mt-1">{errors.hours}</p>}
            </div>
          </div>

          <button
            onClick={handleCalculate}
            className="w-full bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white font-semibold rounded-lg py-3 text-sm transition"
          >
            Calculate
          </button>
        </div>

        {/* Results */}
        {results && (
          <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-sm border border-gray-200 dark:border-gray-800 p-6 space-y-5">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div>
                <h2 className="text-lg font-semibold text-gray-800 dark:text-white">Results</h2>
                <p className="text-xs text-gray-400 mt-0.5">
                  {effectiveQuantity > 1 ? `${effectiveQuantity}× ` : ""}{watts}W &middot; {hours}h/day &middot; ₱{effectivePrice}/kWh
                  {effectiveQuantity > 1 && <span className="ml-1 text-blue-400">= {Number(watts) * effectiveQuantity}W total</span>}
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={handleAddToList}
                  className="flex items-center gap-1.5 bg-blue-50 hover:bg-blue-100 dark:bg-blue-900/30 dark:hover:bg-blue-900/50 text-blue-700 dark:text-blue-400 font-medium rounded-lg px-4 py-2 text-sm transition"
                >
                  {addMsg ? addMsg : editingId ? (
                    <>
                      <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
                        <path d="M13.586 3.586a2 2 0 112.828 2.828l-.793.793-2.828-2.828.793-.793zM11.379 5.793L3 14.172V17h2.828l8.38-8.379-2.83-2.828z" />
                      </svg>
                      Update
                    </>
                  ) : (
                    <>
                      <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
                        <path fillRule="evenodd" d="M10 3a1 1 0 011 1v5h5a1 1 0 110 2h-5v5a1 1 0 11-2 0v-5H4a1 1 0 110-2h5V4a1 1 0 011-1z" clipRule="evenodd" />
                      </svg>
                      Add to List
                    </>
                  )}
                </button>
                <button
                  onClick={handleSave}
                  className="flex items-center gap-1.5 bg-green-50 hover:bg-green-100 dark:bg-green-900/30 dark:hover:bg-green-900/50 text-green-700 dark:text-green-400 font-medium rounded-lg px-4 py-2 text-sm transition"
                >
                  {saveMsg ? saveMsg : (
                    <>
                      <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
                        <path d="M7.707 10.293a1 1 0 10-1.414 1.414l3 3a1 1 0 001.414 0l3-3a1 1 0 00-1.414-1.414L11 11.586V6h5a2 2 0 012 2v7a2 2 0 01-2 2H4a2 2 0 01-2-2V8a2 2 0 012-2h5v5.586l-1.293-1.293z" />
                      </svg>
                      Save
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <StatCard label="Per Day" kwh={results.kwhPerDay} cost={results.costPerDay} />
              <StatCard label="Per Month" kwh={results.kwhPerMonth} cost={results.costPerMonth} highlight />
              <StatCard label="Per Year" kwh={results.kwhPerYear} cost={results.costPerYear} />
            </div>

            <div className="rounded-xl border border-gray-200 dark:border-gray-700 overflow-hidden">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-gray-50 dark:bg-gray-800 text-left">
                    <th className="px-4 py-2.5 font-medium text-gray-600 dark:text-gray-400">Period</th>
                    <th className="px-4 py-2.5 font-medium text-gray-600 dark:text-gray-400 text-right">Energy (kWh)</th>
                    <th className="px-4 py-2.5 font-medium text-gray-600 dark:text-gray-400 text-right">Cost</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                  {[
                    { label: "Per Hour", kwh: results.kwhPerDay / (Number(hours) || 1), cost: results.costPerDay / (Number(hours) || 1) },
                    { label: "Per Day", kwh: results.kwhPerDay, cost: results.costPerDay },
                    { label: "Per Week", kwh: results.kwhPerDay * 7, cost: results.costPerDay * 7 },
                    { label: "Per Month (30d)", kwh: results.kwhPerMonth, cost: results.costPerMonth },
                    { label: "Per Year (365d)", kwh: results.kwhPerYear, cost: results.costPerYear },
                  ].map((row) => (
                    <tr key={row.label} className="hover:bg-gray-50 dark:hover:bg-gray-800/50 transition">
                      <td className="px-4 py-2.5 text-gray-700 dark:text-gray-300">{row.label}</td>
                      <td className="px-4 py-2.5 text-gray-700 dark:text-gray-300 text-right font-mono">{fmt(row.kwh, 4)}</td>
                      <td className="px-4 py-2.5 text-gray-900 dark:text-white font-semibold text-right">{fmtCurrency(row.cost)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Appliance List */}
        {applianceList.length > 0 && (
          <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-sm border border-gray-200 dark:border-gray-800 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-gray-800 dark:text-white">
                My Appliances
                <span className="ml-2 text-xs font-normal bg-blue-100 dark:bg-blue-900/40 text-blue-600 dark:text-blue-400 rounded-full px-2 py-0.5">
                  {applianceList.length}
                </span>
              </h2>
              <div className="flex gap-2">
                <button
                  onClick={() => setShowTotal((v) => !v)}
                  className="flex items-center gap-1.5 bg-green-600 hover:bg-green-700 text-white font-medium rounded-lg px-4 py-2 text-sm transition"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
                    <path fillRule="evenodd" d="M6 2a2 2 0 00-2 2v12a2 2 0 002 2h8a2 2 0 002-2V7.414A2 2 0 0015.414 6L12 2.586A2 2 0 0010.586 2H6zm2 10a1 1 0 10-2 0v3a1 1 0 102 0v-3zm2-3a1 1 0 011 1v5a1 1 0 11-2 0v-5a1 1 0 011-1zm4-1a1 1 0 10-2 0v7a1 1 0 102 0V8z" clipRule="evenodd" />
                  </svg>
                  {showTotal ? "Hide Total" : "Get Total"}
                </button>
                <button
                  onClick={handleClearList}
                  className="text-xs text-red-500 hover:text-red-700 dark:hover:text-red-400 font-medium px-3 py-2 rounded-lg hover:bg-red-50 dark:hover:bg-red-900/20 transition"
                >
                  Clear All
                </button>
              </div>
            </div>

            <ul className="space-y-2">
              {applianceList.map((appliance) => {
                const qty = appliance.quantity ?? 1;
                const r = compute(appliance.watts * qty, appliance.hoursPerDay, effectivePrice);
                const isEditing = editingId === appliance.id;
                return (
                  <li
                    key={appliance.id}
                    onClick={() => handleListItemClick(appliance)}
                    className={`flex items-center gap-3 rounded-xl border p-4 transition group cursor-pointer ${
                      isEditing
                        ? "border-blue-400 dark:border-blue-600 bg-blue-50 dark:bg-blue-900/20"
                        : "border-gray-100 dark:border-gray-800 hover:bg-gray-50 dark:hover:bg-gray-800/50"
                    }`}
                  >
                    <div className="w-8 h-8 rounded-full bg-blue-100 dark:bg-blue-900/40 flex items-center justify-center shrink-0">
                      <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-blue-600 dark:text-blue-400" viewBox="0 0 20 20" fill="currentColor">
                        <path fillRule="evenodd" d="M11.3 1.046A1 1 0 0112 2v5h4a1 1 0 01.82 1.573l-7 10A1 1 0 018 18v-5H4a1 1 0 01-.82-1.573l7-10a1 1 0 011.12-.38z" clipRule="evenodd" />
                      </svg>
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-gray-900 dark:text-white truncate">{appliance.name}</span>
                        {isEditing && (
                          <span className="text-xs font-semibold text-blue-500 bg-blue-100 dark:bg-blue-900/40 rounded px-1.5 py-0.5 shrink-0">editing</span>
                        )}
                        <span className="text-xs text-gray-400 shrink-0">
                          {qty > 1 && <span className="text-blue-400 font-medium">{qty}×</span>}{" "}{appliance.watts}W &middot; {appliance.hoursPerDay}h/day
                        </span>
                      </div>
                      <div className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                        {fmtCurrency(r.costPerDay)}/day &middot; {fmtCurrency(r.costPerMonth)}/mo &middot; {fmtCurrency(r.costPerYear)}/yr
                      </div>
                    </div>
                    <button
                      onClick={(e) => { e.stopPropagation(); handleRemoveFromList(appliance.id); }}
                      className="text-gray-300 hover:text-red-500 dark:text-gray-600 dark:hover:text-red-400 transition opacity-0 group-hover:opacity-100 shrink-0"
                      title="Remove"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                        <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
                      </svg>
                    </button>
                  </li>
                );
              })}
            </ul>

            {/* Total */}
            {showTotal && (
              <div className="border-t border-gray-100 dark:border-gray-800 pt-4 space-y-3">
                <h3 className="text-sm font-semibold text-gray-700 dark:text-gray-300 uppercase tracking-wider">
                  Combined Total — {applianceList.length} Appliance{applianceList.length !== 1 ? "s" : ""} @ ₱{effectivePrice}/kWh
                </h3>
                <div className="grid grid-cols-3 gap-3">
                  <StatCard label="Total / Day" kwh={totals.kwhPerDay} cost={totals.costPerDay} />
                  <StatCard label="Total / Month" kwh={totals.kwhPerMonth} cost={totals.costPerMonth} accent="green" />
                  <StatCard label="Total / Year" kwh={totals.kwhPerYear} cost={totals.costPerYear} />
                </div>
                <div className="rounded-xl border border-gray-200 dark:border-gray-700 overflow-hidden">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="bg-gray-50 dark:bg-gray-800 text-left">
                        <th className="px-4 py-2.5 font-medium text-gray-600 dark:text-gray-400">Period</th>
                        <th className="px-4 py-2.5 font-medium text-gray-600 dark:text-gray-400 text-right">Total kWh</th>
                        <th className="px-4 py-2.5 font-medium text-gray-600 dark:text-gray-400 text-right">Total Cost</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                      {[
                        { label: "Per Day", kwh: totals.kwhPerDay, cost: totals.costPerDay },
                        { label: "Per Week", kwh: totals.kwhPerDay * 7, cost: totals.costPerDay * 7 },
                        { label: "Per Month (30d)", kwh: totals.kwhPerMonth, cost: totals.costPerMonth },
                        { label: "Per Year (365d)", kwh: totals.kwhPerYear, cost: totals.costPerYear },
                      ].map((row) => (
                        <tr key={row.label} className="hover:bg-gray-50 dark:hover:bg-gray-800/50 transition">
                          <td className="px-4 py-2.5 text-gray-700 dark:text-gray-300">{row.label}</td>
                          <td className="px-4 py-2.5 text-gray-700 dark:text-gray-300 text-right font-mono">{fmt(row.kwh, 4)}</td>
                          <td className="px-4 py-2.5 text-gray-900 dark:text-white font-bold text-right">{fmtCurrency(row.cost)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Saved Appliances */}
        {saved.length > 0 && (
          <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-sm border border-gray-200 dark:border-gray-800 p-6 space-y-4">
            <h2 className="text-lg font-semibold text-gray-800 dark:text-white">
              Saved Appliances
              <span className="ml-2 text-xs font-normal bg-gray-100 dark:bg-gray-800 text-gray-500 rounded-full px-2 py-0.5">
                {saved.length}
              </span>
            </h2>
            <ul className="space-y-2">
              {saved.map((appliance) => {
                const qty = appliance.quantity ?? 1;
                const r = compute(appliance.watts * qty, appliance.hoursPerDay, effectivePrice);
                return (
                  <li
                    key={appliance.id}
                    className="flex items-center gap-3 rounded-xl border border-gray-100 dark:border-gray-800 p-4 hover:bg-gray-50 dark:hover:bg-gray-800/50 transition group"
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-gray-900 dark:text-white truncate">{appliance.name}</span>
                        <span className="text-xs text-gray-400 shrink-0">
                          {qty > 1 && <span className="text-blue-400 font-medium">{qty}×</span>}{" "}{appliance.watts}W &middot; {appliance.hoursPerDay}h/day
                        </span>
                      </div>
                      <div className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                        {fmtCurrency(r.costPerMonth)}/mo &middot; {fmtCurrency(r.costPerYear)}/yr
                      </div>
                    </div>
                    <div className="flex gap-2 shrink-0">
                      <button
                        onClick={() => handleLoadSaved(appliance)}
                        className="text-xs text-blue-600 dark:text-blue-400 hover:underline font-medium"
                      >
                        Load
                      </button>
                      <button
                        onClick={() => handleDeleteSaved(appliance.id)}
                        className="text-xs text-red-500 hover:text-red-700 dark:hover:text-red-400 font-medium opacity-0 group-hover:opacity-100 transition"
                      >
                        Delete
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        <p className="text-center text-xs text-gray-400 pb-4">
          Data stored locally in your browser. Nothing is sent to any server.
        </p>
      </div>
    </div>
  );
}
