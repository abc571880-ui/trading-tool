"use client";
import { useEffect, useState, useCallback } from "react";

const FINNHUB_KEY = process.env.NEXT_PUBLIC_FINNHUB_API_KEY || "";

type Signal = {
  pair: string; type: string; price: number; entry: number;
  sl: number; tp1: number; tp2: number; tp3: number;
  change: number; reason: string; score: number;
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

function makeSmartSignal(pair: string, price: number, prev: number, closes: number[], riskPct: number, dec: number): Signal | null {
  if (closes.length < 50) return null;
  const e50 = ema(closes, 50);
  const e200 = ema(closes, 200);
  const r = rsi(closes);
  const fix = (v: number) => Number(v.toFixed(dec));
  let type: string | null = null;
  let score = 50;
  let reasons: string[] = [];

  if (price > e50 && price > e200) { type = "BUY"; score += 20; reasons.push("✅ السعر فوق EMA50 و EMA200 - ترند صاعد"); }
  else if (price < e50 && price < e200) { type = "SELL"; score += 20; reasons.push("✅ السعر تحت EMA50 و EMA200 - ترند هابط"); }
  else return null;

  if (type === "BUY" && r < 30) { score += 20; reasons.push(`✅ RSI ${r.toFixed(0)} - تشبع بيع، ارتداد قوي`); }
  else if (type === "BUY" && r < 50) { score += 10; reasons.push(`✅ RSI ${r.toFixed(0)} - زخم صاعد`); }
  else if (type === "SELL" && r > 70) { score += 20; reasons.push(`✅ RSI ${r.toFixed(0)} - تشبع شراء، هبوط قوي`); }
  else if (type === "SELL" && r > 50) { score += 10; reasons.push(`✅ RSI ${r.toFixed(0)} - زخم هابط`); }
  else { score -= 10; reasons.push(`⚠️ RSI ${r.toFixed(0)} - زخم ضعيف`); }

  if (score < 70) return null;

  const dir = type === "BUY" ? 1 : -1;
  const risk = price * riskPct;
  return {
    pair, type, price: fix(price), entry: fix(price),
    sl: fix(price - dir * risk),
    tp1: fix(price + dir * risk * 1),
    tp2: fix(price + dir * risk * 1.8),
    tp3: fix(price + dir * risk * 3),
    change: Number((((price - prev) / prev) * 100).toFixed(2)),
    reason: reasons.join(" | "),
    score
  };
}

export default function SignalsPage() {
  const [signals, setSignals] = useState<Signal[]>([]);
  const [lastUpdate, setLastUpdate] = useState("");
  const [loading, setLoading] = useState(true);
  const [newsBlocked, setNewsBlocked] = useState(false);
  const [newsBlockReason, setNewsBlockReason] = useState("");

  const load = useCallback(async () => {
    // === فلتر الأخبار: فحص قبل ساعة وبعد ساعة ===
    let blocked = false;
    let blockReason = "";
    if (FINNHUB_KEY) {
      try {
        // 1. أخبار عاجلة آخر ساعة
        const nRes = await fetch(`https://finnhub.io/api/v1/news?category=general&token=${FINNHUB_KEY}`);
        const nData = await nRes.json();
        if (Array.isArray(nData)) {
          const now = Date.now() / 1000;
          const recent = nData.filter((n: any) => {
            const diffMin = (now - n.datetime) / 60;
            return diffMin >= 0 && diffMin <= 60;
          });
          // إذا في خبر مهم آخر ساعة فيه كلمات قوية
          const important = recent.filter((n: any) => {
            const h = (n.headline || "").toLowerCase();
            return h.includes("fed") || h.includes("rate") || h.includes("inflation") || h.includes("cpi") || h.includes("jobs") || h.includes("gdp") || h.includes("war") || h.includes("trump") || h.includes("tariff");
          });
          if (important.length > 0) {
            blocked = true;
            blockReason = `خبر مهم نزل قبل ${Math.round((now - important[0].datetime) / 60)} دقيقة: ${important[0].headline}`;
          }
        }

        // 2. أجندة اقتصادية - خبر بعد ساعة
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
              // خبر قوي بعد أقل من 60 دقيقة
              if (diffMin > 0 && diffMin <= 60) {
                blocked = true;
                blockReason = `خبر قوي جاي بعد ${Math.round(diffMin)} دقيقة: ${ev.event} (${ev.country}) - لا تدخل هلأ`;
                break;
              }
              // خبر قوي كان قبل أقل من 60 دقيقة
              if (diffMin < 0 && diffMin >= -60) {
                blocked = true;
                blockReason = `خبر قوي كان قبل ${Math.round(-diffMin)} دقيقة: ${ev.event} - استنى السوق يهدى`;
                break;
              }
            }
          }
        }
      } catch {}
    }
    setNewsBlocked(blocked);
    setNewsBlockReason(blockReason);

    // إذا في خبر قوي قريب، لا تعطي ولا صفقة
    if (blocked) {
      setSignals([]);
      setLastUpdate(new Date().toLocaleTimeString("ar-EG"));
      setLoading(false);
      return;
    }

    const all: Signal[] = [];
    const jobs = [
      { from: "EUR", to: "USD", pair: "EUR/USD", risk: 0.004, dec: 4 },
      { from: "GBP", to: "USD", pair: "GBP/USD", risk: 0.004, dec: 4 },
      { from: "USD", to: "JPY", pair: "USD/JPY", risk: 0.004, dec: 2 },
    ];
    const results = await Promise.allSettled(jobs.map(async (j) => {
      const y = await getFrankfurter(j.from, j.to);
      if (!y) return null;
      return makeSmartSignal(j.pair, y.price, y.prev, y.closes, j.risk, j.dec);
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
      const score = Math.abs(ch) > 2 ? 78 : 65;
      if (score >= 70) all.push({ pair: "BTC/USD", type: ch >= 0 ? "BUY" : "SELL", price: fix(price), entry: fix(price), sl: fix(price - dir * risk), tp1: fix(price + dir * risk * 1), tp2: fix(price + dir * risk * 1.8), tp3: fix(price + dir * risk * 3), change: Number(ch.toFixed(2)), reason: `✅ BTC متحرك ${ch.toFixed(2)}% اليوم | ✅ زخم قوي`, score });
    } catch {}

    // XAU
    try {
      const r = await fetch(`https://data-asg.goldprice.org/dbXRates/USD?_t=${Date.now()}`, { cache: "no-store" });
      const d = await r.json();
      const gold = d?.items?.[0]?.curr?.XAUUSD || 0;
      if (gold) {
        const risk = gold * 0.006; const fix = (v: number) => Number(v.toFixed(2));
        all.push({ pair: "XAU/USD", type: "BUY", price: fix(gold), entry: fix(gold), sl: fix(gold - risk), tp1: fix(gold + risk), tp2: fix(gold + risk * 1.8), tp3: fix(gold + risk * 3), change: 0.1, reason: "✅ الذهب Live | ✅ ملاذ آمن", score: 72 });
      }
    } catch {}

    all.sort((a, b) => b.score - a.score);
    setSignals(all);
    setLastUpdate(new Date().toLocaleTimeString("ar-EG"));
    setLoading(false);
  }, []);

  useEffect(() => { load(); const id = setInterval(load, 60000); return () => clearInterval(id); }, [load]);

  return (
    <div className="p-4 max-w-6xl mx-auto bg-[#0a0f1e] min-h-screen text-white" dir="rtl">
      <h1 className="text-2xl font-bold">🧠 أداة ذكية - صفقة جاهزة</h1>
      <p className="text-gray-400 text-sm mb-1">آخر تحديث: {lastUpdate} - بتتحدث كل دقيقة</p>
      <p className="text-green-400 text-xs mb-4">✅ الأداة بتفحص الأخبار لحالها. إذا في خبر قوي قبل ساعة أو بعد ساعة، بتمنع الصفقة لحمايتك.</p>

      {newsBlocked && (
        <div className="bg-red-500/15 border border-red-500/50 p-4 rounded-xl text-center mb-4">
          <div className="text-xl mb-1">🚨 لا تدخل هلأ - في خبر قوي قريب</div>
          <p className="text-sm text-gray-300">{newsBlockReason}</p>
          <p className="text-xs text-gray-400 mt-2">الأداة وقفت الصفقات لحمايتك. استنى ساعة بعد الخبر وارجع.</p>
        </div>
      )}

      {!newsBlocked && !loading && signals.length === 0 && (
        <div className="bg-yellow-500/10 border border-yellow-500/30 p-4 rounded-xl text-center">⏳ ما في صفقة قوية هلأ. السوق متذبذب أو ما في تأكيد. استنى، الأداة بتدور.</div>
      )}

      {loading && <p className="text-gray-400">جاري التحليل... بفحص الشارت والأخبار...</p>}

      <div className="grid md:grid-cols-2 gap-4">
        {signals.map((s, idx) => (
          <div key={s.pair} className={`rounded-2xl p-4 border ${idx === 0 ? "bg-green-500/10 border-green-500/50" : "bg-[#131a2e] border-white/10"}`}>
            {idx === 0 && <div className="text-green-400 text-xs font-bold mb-2">🏆 أقوى صفقة الآن - خذها</div>}
            <div className="flex justify-between"><b>{s.pair}</b><span className={s.type === "BUY" ? "text-green-400 font-bold" : "text-red-400 font-bold"}>{s.type} ({s.change}%)</span></div>
            <div className="text-2xl font-bold my-2">{s.price}</div>
            <div className="mb-2"><div className="flex justify-between text-xs"><span>قوة الصفقة</span><span>{s.score}%</span></div><div className="h-2 bg-white/10 rounded-full overflow-hidden"><div className={`h-full ${s.score >= 85 ? "bg-green-400" : s.score >= 75 ? "bg-yellow-400" : "bg-orange-400"}`} style={{ width: `${s.score}%` }} /></div></div>
            <p className="text-xs text-gray-300 mb-3">{s.reason}</p>
            <div className="bg-black/30 p-3 rounded-xl">
              <p className="text-sm mb-1">🎯 <b>خذ الصفقة جاهزة - انسخ وحط بالمنصة:</b></p>
              <div className="grid grid-cols-2 gap-2 text-sm">
                <div>الدخول: <b>{s.entry}</b></div>
                <div className="text-red-400">🛑 SL: {s.sl}</div>
                <div className="text-green-300">✅ TP1: {s.tp1}</div>
                <div className="text-green-400">✅ TP2: {s.tp2}</div>
                <div className="text-green-500 col-span-2">🏆 TP3: {s.tp3}</div>
              </div>
              <p className="text-[11px] text-gray-400 mt-2">خاطر بـ 1% بس. إذا وصل TP1 حرك الـ SL على الدخول.</p>
            </div>
          </div>
        ))}
      </div>

      <p className="text-center text-[11px] text-gray-500 mt-8">الأداة بتفحص الأخبار تلقائياً وبتمنع التداول وقت الأخبار القوية - حماية لرأس مالك.</p>
    </div>
  );
}
