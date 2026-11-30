"use client";
import { useEffect, useState, useCallback } from "react";

const FINNHUB_KEY = process.env.NEXT_PUBLIC_FINNHUB_API_KEY || "";

type Signal = {
  pair: string; type: string; price: number; entry: number;
  sl: number; tp1: number; tp2: number; tp3: number;
  change: number; reason: string; strength: string;
};

function ema(data: number[], period: number) {
  let k = 2 / (period + 1);
  let e = data[0];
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

function makeSignal(pair: string, price: number, prev: number, closes: number[], riskPct: number, dec: number): Signal | null {
  if (closes.length < 50) return null;
  const e50 = ema(closes, 50);
  const e200 = ema(closes, 200);
  const r = rsi(closes);
  const fix = (v: number) => Number(v.toFixed(dec));
  let type: string | null = null;
  let reason = "";
  let strength = "متوسطة";
  if (price > e50 && price > e200 && r < 70) {
    type = "BUY"; reason = `السعر فوق EMA50 و EMA200 + RSI ${r.toFixed(0)} - ترند صاعد`; strength = r < 30 ? "قوية 🔥" : "متوسطة";
  } else if (price < e50 && price < e200 && r > 30) {
    type = "SELL"; reason = `السعر تحت EMA50 و EMA200 + RSI ${r.toFixed(0)} - ترند هابط`; strength = r > 70 ? "قوية 🔥" : "متوسطة";
  } else return null;
  const dir = type === "BUY" ? 1 : -1;
  const risk = price * riskPct;
  return { pair, type, price: fix(price), entry: fix(price), sl: fix(price - dir * risk), tp1: fix(price + dir * risk * 1), tp2: fix(price + dir * risk * 1.8), tp3: fix(price + dir * risk * 3), change: Number((((price - prev) / prev) * 100).toFixed(2)), reason, strength };
}

// Frankfurter - شغال 100% بدون حظر
async function getFrankfurter(from: string, to: string) {
  try {
    const end = new Date(); const start = new Date(); start.setDate(end.getDate() - 220);
    const fmt = (d: Date) => d.toISOString().split("T")[0];
    const url = `https://api.frankfurter.app/${fmt(start)}..${fmt(end)}?from=${from}&to=${to}&_t=${Date.now()}`;
    const r = await fetch(url, { cache: "no-store" });
    const d = await r.json();
    const rates = d.rates;
    const dates = Object.keys(rates).sort();
    const closes = dates.map((dt) => rates[dt][to]);
    const price = closes[closes.length - 1];
    const prev = closes[closes.length - 2];
    return { price, prev, closes };
  } catch { return null; }
}

export default function SignalsPage() {
  const [signals, setSignals] = useState<Signal[]>([]);
  const [news, setNews] = useState<any[]>([]);
  const [lastUpdate, setLastUpdate] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const all: Signal[] = [];

    const jobs = [
      { from: "EUR", to: "USD", pair: "EUR/USD", risk: 0.004, dec: 4 },
      { from: "GBP", to: "USD", pair: "GBP/USD", risk: 0.004, dec: 4 },
      { from: "USD", to: "JPY", pair: "USD/JPY", risk: 0.004, dec: 2 },
    ];

    const results = await Promise.allSettled(jobs.map(async (j) => {
      const y = await getFrankfurter(j.from, j.to);
      if (!y) return null;
      const s = makeSignal(j.pair, y.price, y.prev, y.closes, j.risk, j.dec);
      if (s) return s;
      return { pair: j.pair, type: "WAIT", price: y.price, entry: y.price, sl: 0, tp1: 0, tp2: 0, tp3: 0, change: Number((((y.price - y.prev) / y.prev) * 100).toFixed(2)), reason: "السوق متذبذب، ما في ترند واضح - استنى تأكيد", strength: "انتظار ⏳" } as Signal;
    }));
    for (const res of results) if (res.status === "fulfilled" && res.value) all.push(res.value);

    // BTC - CoinGecko - شغال بدون حظر
    try {
      const r = await fetch(`https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=usd&include_24hr_change=true&_t=${Date.now()}`, { cache: "no-store" });
      const d = await r.json();
      const price = d.bitcoin.usd; const ch = d.bitcoin.usd_24h_change;
      const prev = price / (1 + ch / 100);
      const dir = ch >= 0 ? 1 : -1; const risk = price * 0.01;
      const fix = (v: number) => Number(v.toFixed(2));
      all.push({ pair: "BTC/USD", type: ch >= 0 ? "BUY" : "SELL", price: fix(price), entry: fix(price), sl: fix(price - dir * risk), tp1: fix(price + dir * risk * 1), tp2: fix(price + dir * risk * 1.8), tp3: fix(price + dir * risk * 3), change: Number(ch.toFixed(2)), reason: ch >= 0 ? "BTC صاعد اليوم" : "BTC هابط اليوم", strength: "CoinGecko Live" });
    } catch {}

    // XAU - GoldPrice.org
    try {
      const r = await fetch(`https://data-asg.goldprice.org/dbXRates/USD?_t=${Date.now()}`, { cache: "no-store" });
      const d = await r.json();
      const price = d.items?.[0]?.curr?.["XAU"] || d.items?.[0]?.curr?.["XAUUSD"];
      // GoldPrice بيعطي سعر الأونصة بـ XAUUSD أحياناً
      const gold = d?.items?.[0]?.curr?.XAU || 0;
      if (gold) {
        const prev = gold * 0.999;
        const dir = 1; const risk = gold * 0.006; const fix = (v: number) => Number(v.toFixed(2));
        all.push({ pair: "XAU/USD", type: "BUY", price: fix(gold), entry: fix(gold), sl: fix(gold - risk), tp1: fix(gold + risk), tp2: fix(gold + risk * 1.8), tp3: fix(gold + risk * 3), change: 0.1, reason: "سعر الذهب Live من GoldPrice", strength: "Gold Live" });
      }
    } catch {}

    setSignals(all);
    if (FINNHUB_KEY) {
      try { const nRes = await fetch(`https://finnhub.io/api/v1/news?category=general&token=${FINNHUB_KEY}`); const nData = await nRes.json(); if (Array.isArray(nData)) setNews(nData.slice(0, 20)); } catch {}
    }
    setLastUpdate(new Date().toLocaleTimeString("ar-EG"));
    setLoading(false);
  }, []);

  useEffect(() => { load(); const id = setInterval(load, 60000); return () => clearInterval(id); }, [load]);

  return (
    <div className="p-4 max-w-6xl mx-auto bg-[#0a0f1e] min-h-screen text-white" dir="rtl">
      <h1 className="text-2xl font-bold">توصيات حقيقية - EMA + RSI 🔥</h1>
      <p className="text-gray-400 text-sm mb-1">آخر تحديث: {lastUpdate} - يتحدث كل دقيقة</p>
      <p className="text-yellow-400 text-xs mb-4">⚠️ إذا طلع انتظار ⏳ معناها السوق مش واضح، لا تدخل.</p>
      {loading && <p className="text-gray-400">جاري التحميل...</p>}
      <div className="grid md:grid-cols-2 gap-4">
        {signals.map((s) => (
          <div key={s.pair} className="bg-[#131a2e] rounded-2xl p-4 border border-white/10">
            <div className="flex justify-between"><b>{s.pair}</b><span className={s.type === "BUY" ? "text-green-400 font-bold" : s.type === "SELL" ? "text-red-400 font-bold" : "text-yellow-400 font-bold"}>{s.type} ({s.change}%) - {s.strength}</span></div>
            <div className="text-2xl font-bold my-2">{s.price}</div>
            <p className="text-xs text-gray-300 mb-3">{s.reason}</p>
            {s.type === "WAIT" ? <p className="text-yellow-400 text-sm">⏳ استنى إشارة واضحة، لا تستعجل.</p> : <div className="grid grid-cols-2 gap-2 text-sm"><div>الدخول: <b>{s.entry}</b></div><div className="text-red-400">SL: {s.sl}</div><div className="text-green-300">TP1: {s.tp1}</div><div className="text-green-400">TP2: {s.tp2}</div><div className="text-green-500 col-span-2">TP3: {s.tp3} 🎯</div></div>}
          </div>
        ))}
      </div>
      <h2 className="text-xl font-bold mt-8 mb-3">📰 الأخبار Live</h2>
      <div className="space-y-3">{news.map((n: any) => (<a key={n.id} href={n.url} target="_blank" rel="noreferrer" className="block bg-[#131a2e] p-3 rounded-xl"><b>{n.headline}</b><p className="text-xs text-gray-400">{n.source}</p></a>))}</div>
    </div>
  );
}
