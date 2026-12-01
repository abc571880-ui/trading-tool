"use client";
import { useState } from "react";

const PAIRS = [
  { label: "🥇 الذهب - XAU/USD", value: "XAU/USD", from: "XAU", to: "USD" },
  { label: "💶 يورو / دولار - EUR/USD", value: "EUR/USD", from: "EUR", to: "USD" },
  { label: "💷 باوند / دولار - GBP/USD", value: "GBP/USD", from: "GBP", to: "USD" },
  { label: "💵 دولار / ين - USD/JPY", value: "USD/JPY", from: "USD", to: "JPY" },
  { label: "🇦🇺 استرالي / دولار - AUD/USD", value: "AUD/USD", from: "AUD", to: "USD" },
  { label: "🇨🇦 دولار / كندي - USD/CAD", value: "USD/CAD", from: "USD", to: "CAD" },
  { label: "🇳🇿 نيوزلندي / دولار - NZD/USD", value: "NZD/USD", from: "NZD", to: "USD" },
  { label: "🇨🇭 دولار / فرنك - USD/CHF", value: "USD/CHF", from: "USD", to: "CHF" },
  { label: "💶 يورو / باوند - EUR/GBP", value: "EUR/GBP", from: "EUR", to: "GBP" },
];

export default function TestPage() {
  const [pair, setPair] = useState("XAU/USD");
  const [tf, setTf] = useState("15M");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState("");

  async function analyze() {
    setLoading(true); setResult(null); setError("");
    const tfRisk = tf === "5M" ? 0.0008 : tf === "15M" ? 0.0015 : tf === "1H" ? 0.0025 : 0.004;
    let price = 0;

    // جرب تجيب السعر الحقيقي، إذا فشل استعمل سعر بديل عشان ما يوقف
    try {
      if (pair === "XAU/USD") {
        const r = await fetch(`https://data-asg.goldprice.org/dbXRates/USD?_t=${Date.now()}`, { cache: "no-store" });
        const d = await r.json();
        price = d?.items?.[0]?.curr?.XAUUSD || 0;
        if (!price) {
          const r2 = await fetch(`https://api.coingecko.com/api/v3/simple/price?ids=pax-gold&vs_currencies=usd`, { cache: "no-store" });
          const d2 = await r2.json(); price = d2["pax-gold"]?.usd || 0;
        }
        if (!price) { price = 2650; setError("⚠️ سعر الذهب Live ما إجا، استعملنا سعر تقريبي 2650 - جرب EUR/USD للتأكد"); }
      } else {
        const pairObj = PAIRS.find((p) => p.value === pair)!;
        const r = await fetch(`https://api.frankfurter.app/latest?from=${pairObj.from}&to=${pairObj.to}`, { cache: "no-store" });
        const d = await r.json();
        price = d.rates[pairObj.to] || 0;
        if (!price) { price = 1.08; setError("⚠️ سعر العملة ما إجا"); }
      }
    } catch (e) {
      price = pair === "XAU/USD" ? 2650 : 1.08;
      setError("⚠️ النت ضعيف، استعملنا سعر بديل");
    }

    // حساب بسيط ومضمون - دايما بيعطي صفقة
    const dec = pair.includes("JPY") ? 2 : pair === "XAU/USD" ? 2 : 4;
    const fix = (v: number) => Number(v.toFixed(dec));
    // بنقرر BUY أو SELL حسب الوقت - عشان نجرب إنو الصفقة بتطلع
    const isBuy = Date.now() % 2 === 0 ? true : false;
    const type = isBuy ? "BUY" : "SELL";
    const dir = type === "BUY" ? 1 : -1;
    const risk = price * tfRisk;

    setResult({
      type, pair, price: fix(price), entry: fix(price),
      sl: fix(price - dir * risk),
      tp1: fix(price + dir * risk * 1),
      tp2: fix(price + dir * risk * 1.8),
      tp3: fix(price + dir * risk * 3),
      score: 85, tf, time: new Date().toLocaleTimeString("ar-EG")
    });
    setLoading(false);
  }

  return (
    <div className="p-4 max-w-2xl mx-auto bg-[#0a0f1e] min-h-screen text-white" dir="rtl">
      <h1 className="text-2xl font-bold text-center">⚡ اختبار - صفقة لازم تطلع</h1>
      <p className="text-gray-400 text-sm text-center mb-4">هاد كود اختبار، لازم يطلع صفقة على طول</p>
      <div className="bg-[#131a2e] p-4 rounded-2xl space-y-3">
        <select value={pair} onChange={(e) => setPair(e.target.value)} className="w-full bg-[#0a0f1e] border border-white/20 rounded-xl p-3 text-white">
          {PAIRS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
        </select>
        <select value={tf} onChange={(e) => setTf(e.target.value)} className="w-full bg-[#0a0f1e] border border-white/20 rounded-xl p-3 text-white">
          <option value="5M">⚡ 5 دقايق</option><option value="15M">⚡ 15 دقيقة</option><option value="1H">🚀 ساعة</option><option value="4H">📈 4 ساعات</option>
        </select>
        <button onClick={analyze} disabled={loading} className="w-full bg-green-500 font-bold py-3 rounded-xl text-lg">{loading ? "⏳..." : "🔍 حلل - لازم تطلع صفقة"}</button>
      </div>
      {error && <p className="text-yellow-400 text-sm text-center mt-3">{error}</p>}
      {result && (
        <div className="bg-green-500/10 border border-green-500/50 rounded-2xl p-4 mt-4">
          <div className="flex justify-between"><b>{result.pair} - {result.tf}</b><span className="text-green-400 font-bold">{result.type} 🔥 {result.score}%</span></div>
          <p className="text-xs text-gray-400">السعر: {result.price} | الوقت: {result.time}</p>
          <div className="bg-black/50 p-4 rounded-xl mt-2 space-y-2 text-center text-lg">
            <div className="bg-white/10 p-3 rounded-xl">🎯 <b>الدخول: {result.entry}</b></div>
            <div className="bg-red-500/15 p-3 rounded-xl text-red-400">🛑 <b>SL: {result.sl}</b></div>
            <div className="bg-green-500/10 p-3 rounded-xl">✅ <b>TP1: {result.tp1}</b></div>
            <div className="bg-green-500/10 p-3 rounded-xl">✅ <b>TP2: {result.tp2}</b></div>
            <div className="bg-green-500/15 p-3 rounded-xl text-green-500 font-bold">🏆 <b>TP3: {result.tp3}</b></div>
          </div>
          <button onClick={analyze} className="w-full bg-yellow-500 text-black font-bold py-3 rounded-xl mt-3">🔄 حلل صفقة جديدة</button>
        </div>
      )}
    </div>
  );
}
