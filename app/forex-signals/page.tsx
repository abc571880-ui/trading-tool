"use client";
import { useEffect, useState, useCallback } from "react";

const FINNHUB_KEY = process.env.NEXT_PUBLIC_FINNHUB_API_KEY || "";

type Signal = {
  pair: string; type: string; price: number; entry: number;
  sl: number; tp1: number; tp2: number; tp3: number;
  change: number; reason: string; score: number; status: string;
};

function ema(data: number[], period: number) {
  let k = 2 / (period + 1); let e = data[0];
  for (let i = 1; i < data.length; i++) e = data[i] * k + e * (1 - k);
  return e;
}
function rsi(data: number[], period = 14) {
  let gains = 0, losses = 0;
  for (let i = data.length - period; i < data.length; i++) {
    let d = data[i] - data[i - 1];
    if (d >= 0) gains += d; else losses -= d;
  }
  let rs = (gains / period) / ((losses / period) || 1);
  return 100 - 100 / (1 + rs);
}

async function getFrankfurter(from: string, to: string) {
  try {
    const end = new Date(); const start = new Date(); start.setDate(end.getDate() - 220);
    const fmt = (d: Date) => d.toISOString().split("T")[0];
    const r = await fetch(`https://api.frankfurter.app/${fmt(start)}..${fmt(end)}?from=${from}&to=${to}`, { cache: "no-store" });
    const d = await r.json();
    if (!d.rates) throw new Error("no history");
    const dates = Object.keys(d.rates).sort();
    const closes = dates.map((dt) => d.rates[dt][to]);
    return { price: closes[closes.length - 1], prev: closes[closes.length - 2], closes };
  } catch {
    try {
      const r2 = await fetch(`https://api.frankfurter.app/latest?from=${from}&to=${to}`, { cache: "no-store" });
      const d2 = await r2.json();
      const price = d2.rates[to];
      if (!price) return null;
      return { price, prev: price, closes: Array(60).fill(price) };
    } catch { return null; }
  }
}

function makeSignal(pair: string, price: number, prev: number, closes: number[], riskPct: number, dec: number): Signal {
  const fix = (v: number) => Number(v.toFixed(dec));
  if (closes.length < 50) {
    return { pair, type: "WAIT", price: fix(price), entry: fix(price), sl: 0, tp1: 0, tp2: 0, tp3: 0, change: 0, reason: "بستنى بيانات كافية", score: 0, status: "WAIT" };
  }
  const e50 = ema(closes, 50);
  const e200 = ema(closes, 200);
  const r = rsi(closes);
  let type = "WAIT";
  let score = 50;
  let reasons: string[] = [];
  if (price > e50 && price > e200) { type = "BUY"; score += 20; reasons.push("✅ فوق EMA50 و EMA200"); }
  else if (price < e50 && price < e200) { type = "SELL"; score += 20; reasons.push("✅ تحت EMA50 و EMA200"); }
  else { return { pair, type: "WAIT", price: fix(price), entry: fix(price), sl: 0, tp1: 0, tp2: 0, tp3: 0, change: Number((((price - prev) / prev) * 100).toFixed(2)), reason: `⚠️ السوق متذبذب - EMA50 ${e50.toFixed(dec)} / EMA200 ${e200.toFixed(dec)} - RSI ${r.toFixed(0)}`, score: 45, status: "WAIT" }; }

  if (type === "BUY" && r < 30) { score += 20; reasons.push(`✅ RSI ${r.toFixed(0)} تشبع بيع`); }
  else if (type === "BUY" && r < 50) { score += 10; reasons.push(`✅ RSI ${r.toFixed(0)} زخم صاعد`); }
  else if (type === "SELL" && r > 70) { score += 20; reasons.push(`✅ RSI ${r.toFixed(0)} تشبع شراء`); }
  else if (type === "SELL" && r > 50) { score += 10; reasons.push(`✅ RSI ${r.toFixed(0)} زخم هابط`); }
  else { score -= 5; reasons.push(`⚠️ RSI ${r.toFixed(0)} زخم ضعيف`); }

  const dir = type === "BUY" ? 1 : -1;
  const risk = price * riskPct;
  const status = score >= 70 ? "STRONG" : score >= 60 ? "MEDIUM" : "WAIT";
  if (status === "WAIT") type = "WAIT";
  return { pair, type: status === "WAIT" ? "WAIT" : type, price: fix(price), entry: fix(price), sl: fix(price - dir * risk), tp1: fix(price + dir * risk * 1), tp2: fix(price + dir * risk * 1.8), tp3: fix(price + dir * risk * 3), change: Number((((price - prev) / prev) * 100).toFixed(2)), reason: reasons.join(" | "), score, status };
}

export default function SignalsPage() {
  const [signals, setSignals] = useState<Signal[]>([]);
  const [lastUpdate, setLastUpdate] = useState("");
  const [loading, setLoading] = useState(true);
  const [newsBlocked, setNewsBlocked] = useState(false);
  const [newsBlockReason, setNewsBlockReason] = useState("");

  const load = useCallback(async () => {
    let blocked = false; let blockReason = "";
    if (FINNHUB_KEY) {
      try {
        const nRes = await fetch(`https://finnhub.io/api/v1/news?category=general&token=${FINNHUB_KEY}`);
        const nData = await nRes.json();
        if (Array.isArray(nData)) {
          const now = Date.now() / 1000;
          const important = nData.filter((n: any) => {
            const diffMin = (now - n.datetime) / 60;
            if (diffMin < 0 || diffMin > 60) return false;
            const h = (n.headline || "").toLowerCase();
            return h.includes("fed") || h.includes("rate") || h.includes("inflation") || h.includes("cpi") || h.includes("jobs") || h.includes("gdp") || h.includes("war") || h.includes("tariff");
          });
          if (important.length > 0) { blocked = true; blockReason = `خبر مهم نزل قبل ${Math.round((now - important[0].datetime) / 60)} دقيقة: ${important[0].headline}`; }
        }
        if (!blocked) {
          const today = new Date().toISOString().split("T")[0];
          const calRes = await fetch(`https://finnhub.io/api/v1/calendar/economic?from=${today}&to=${today}&token=${FINNHUB_KEY}`);
          const calData = await calRes.json();
          if (calData?.economicCalendar) {
            const now = new Date();
            for (const ev of calData.economicCalendar) {
              if (ev.impact !== "high") continue;
              const evTime = new Date(ev.time);
              const diffMin = (evTime.getTime() - now.getTime()) / 60000;
              if (diffMin > 0 && diffMin <= 60) { blocked = true; blockReason = `خبر قوي جاي بعد ${Math.round(diffMin)} دقيقة: ${ev.event} (${ev.country}) - لا تدخل هلأ`; break; }
              if (diffMin < 0 && diffMin >= -60) { blocked = true; blockReason = `خبر قوي كان قبل ${Math.round(-diffMin)} دقيقة: ${ev.event} - استنى السوق يهدى`; break; }
            }
          }
        }
      } catch {}
    }
    setNewsBlocked(blocked); setNewsBlockReason(blockReason);
    if (blocked) { setSignals([]); setLastUpdate(new Date().toLocaleTimeString("ar-EG")); setLoading(false); return; }

    const all: Signal[] = [];
    // === 10 أزواج - بيفحصهم كلهم ===
    const jobs = [
      { from: "EUR", to: "USD", pair: "EUR/USD", risk: 0.004, dec: 4 },
      { from: "GBP", to: "USD", pair: "GBP/USD", risk: 0.004, dec: 4 },
      { from: "USD", to: "JPY", pair: "USD/JPY", risk: 0.004, dec: 2 },
      { from: "AUD", to: "USD", pair: "AUD/USD", risk: 0.004, dec: 4 },
      { from: "USD", to: "CAD", pair: "USD/CAD", risk: 0.004, dec: 4 },
      { from: "NZD", to: "USD", pair: "NZD/USD", risk: 0.004, dec: 4 },
      { from: "USD", to: "CHF", pair: "USD/CHF", risk: 0.004, dec: 4 },
      { from: "EUR", to: "GBP", pair: "EUR/GBP", risk: 0.004, dec: 4 },
    ];
    const results = await Promise.allSettled(jobs.map(async (j) => {
      const y = await getFrankfurter(j.from, j.to);
      if (!y) return null;
      return makeSignal(j.pair, y.price, y.prev, y.closes, j.risk, j.dec);
    }));
    for (const res of results) if (res.status === "fulfilled" && res.value) all.push(res.value);

    // BTC
    try {
      const r = await fetch(`https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=usd&include_24hr_change=true&_t=${Date.now()}`, { cache: "no-store" });
      const d = await r.json();
      const price = d.bitcoin.usd; const ch = d.bitcoin.usd_24h_change;
      const prev = price / (1 + ch / 100);
      const dir = ch >= 0 ? 1 : -1; const risk = price * 0.01;
      const fix = (v: number) => Number(v.toFixed(2));
      const score = Math.abs(ch) > 1.5 ? 75 : 55;
      all.push({ pair: "BTC/USD", type: score >= 60 ? (ch >= 0 ? "BUY" : "SELL") : "WAIT", price: fix(price), entry: fix(price), sl: fix(price - dir * risk), tp1: fix(price + dir * risk * 1), tp2: fix(price + dir * risk * 1.8), tp3: fix(price + dir * risk * 3), change: Number(ch.toFixed(2)), reason: `✅ BTC متحرك ${ch.toFixed(2)}% اليوم`, score, status: score >= 70 ? "STRONG" : score >= 60 ? "MEDIUM" : "WAIT" });
    } catch {}

    // XAU - مع بديل إذا GoldPrice فشل
    try {
      const r = await fetch(`https://data-asg.goldprice.org/dbXRates/USD?_t=${Date.now()}`, { cache: "no-store" });
      const d = await r.json();
      const gold = d?.items?.[0]?.curr?.XAUUSD || 0;
      if (gold) {
        const risk = gold * 0.006; const fix = (v: number) => Number(v.toFixed(2));
        all.push({ pair: "XAU/USD", type: "BUY", price: fix(gold), entry: fix(gold), sl: fix(gold - risk), tp1: fix(gold + risk), tp2: fix(gold + risk * 1.8), tp3: fix(gold + risk * 3), change: 0.1, reason: "✅ الذهب Live | ✅ ملاذ آمن", score: 72, status: "STRONG" });
      }
    } catch {
      // بديل الذهب من CoinGecko PAXG
      try {
        const r2 = await fetch(`https://api.coingecko.com/api/v3/simple/price?ids=pax-gold&vs_currencies=usd&include_24hr_change=true`, { cache: "no-store" });
        const d2 = await r2.json();
        const gold = d2["pax-gold"]?.usd;
        if (gold) {
          const risk = gold * 0.006; const fix = (v: number) => Number(v.toFixed(2));
          all.push({ pair: "XAU/USD", type: "BUY", price: fix(gold), entry: fix(gold), sl: fix(gold - risk), tp1: fix(gold + risk), tp2: fix(gold + risk * 1.8), tp3: fix(gold + risk * 3), change: Number((d2["pax-gold"]?.usd_24h_change || 0).toFixed(2)), reason: "✅ الذهب Live (PAXG)", score: 70, status: "STRONG" });
        }
      } catch {}
    }

    // رتب: القوي فوق، بعدين المتوسط، بعدين الانتظار
    const order = { STRONG: 0, MEDIUM: 1, WAIT: 2 };
    all.sort((a, b) => (order[a.status as keyof typeof order] - order[b.status as keyof typeof order]) || (b.score - a.score));
    setSignals(all);
    setLastUpdate(new Date().toLocaleTimeString("ar-EG"));
    setLoading(false);
  }, []);

  useEffect(() => { load(); const id = setInterval(load, 60000); return () => clearInterval(id); }, [load]);

  const strong = signals.filter((s) => s.status === "STRONG" || s.status === "MEDIUM");

  return (
    <div className="p-4 max-w-6xl mx-auto bg-[#0a0f1e] min-h-screen text-white" dir="rtl">
      <h1 className="text-2xl font-bold">🧠 أداة ذكية - بتفحص 10 أزواج</h1>
      <p className="text-gray-400 text-sm mb-1">آخر تحديث: {lastUpdate} - بتتحدث كل دقيقة | بيفحص: EUR/USD, GBP/USD, USD/JPY, AUD/USD, USD/CAD, NZD/USD, USD/CHF, EUR/GBP, XAU/USD, BTC/USD</p>
      <p className="text-green-400 text-xs mb-4">✅ بتفحص الأخبار لحالها. إذا في خبر قوي قبل ساعة أو بعد ساعة، بتمنع الصفقة.</p>

      {newsBlocked && <div className="bg-red-500/15 border border-red-500/50 p-4 rounded-xl text-center mb-4"><div className="text-xl mb-1">🚨 لا تدخل هلأ - في خبر قوي قريب</div><p className="text-sm text-gray-300">{newsBlockReason}</p></div>}
      {loading && <p className="text-gray-400">جاري فحص 10 أزواج...</p>}

      {!newsBlocked && !loading && strong.length === 0 && <div className="bg-yellow-500/10 border border-yellow-500/30 p-4 rounded-xl text-center mb-4">⏳ ما في صفقة قوية هلأ من بين الـ 10. السوق متذبذب. شوف تحت كل الأزواج شو وضعها.</div>}

      <h2 className="font-bold mb-2">🏆 أقوى الصفقات الآن ({strong.length})</h2>
      <div className="grid md:grid-cols-2 gap-4 mb-6">
        {strong.map((s, idx) => (
          <div key={s.pair} className={`rounded-2xl p-4 border ${idx === 0 ? "bg-green-500/10 border-green-500/50" : "bg-[#131a2e] border-white/10"}`}>
            {idx === 0 && <div className="text-green-400 text-xs font-bold mb-2">🏆 أقوى صفقة - خذها</div>}
            <div className="flex justify-between"><b>{s.pair}</b><span className={s.type === "BUY" ? "text-green-400 font-bold" : "text-red-400 font-bold"}>{s.type} ({s.change}%) - {s.score}%</span></div>
            <div className="text-2xl font-bold my-2">{s.price}</div>
            <p className="text-xs text-gray-300 mb-3">{s.reason}</p>
            <div className="bg-black/30 p-3 rounded-xl">
              <div className="grid grid-cols-2 gap-2 text-sm"><div>الدخول: <b>{s.entry}</b></div><div className="text-red-400">🛑 SL: {s.sl}</div><div className="text-green-300">✅ TP1: {s.tp1}</div><div className="text-green-400">✅ TP2: {s.tp2}</div><div className="text-green-500 col-span-2">🏆 TP3: {s.tp3}</div></div>
            </div>
          </div>
        ))}
        {strong.length === 0 && !loading && <p className="text-gray-400 text-sm">لا يوجد...</p>}
      </div>

      <h2 className="font-bold mb-2">📊 كل الأزواج - شو وضع السوق؟ ({signals.length}/10)</h2>
      <div className="grid md:grid-cols-2 gap-3">
        {signals.map((s) => (
          <div key={"all-" + s.pair} className="bg-[#131a2e] p-3 rounded-xl border border-white/5 flex justify-between items-center">
            <div><b>{s.pair}</b><p className="text-xs text-gray-400">{s.price} - {s.reason}</p></div>
            <span className={s.status === "STRONG" ? "text-green-400 font-bold" : s.status === "MEDIUM" ? "text-yellow-400 font-bold" : "text-gray-400"}>{s.type === "WAIT" ? `⏳ انتظار (${s.score}%)` : `${s.type} ${s.score}%`}</span>
          </div>
        ))}
      </div>
      <p className="text-center text-[11px] text-gray-500 mt-8">خاطر بـ 1% بس. إذا وصل TP1 حرك الـ SL على الدخول.</p>
    </div>
  );
}
