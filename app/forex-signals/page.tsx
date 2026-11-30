"use client";
import { useEffect, useState, useCallback } from "react";

const FINNHUB_KEY = process.env.NEXT_PUBLIC_FINNHUB_API_KEY || "";

type Signal = {
  pair: string;
  type: string;
  price: number;
  entry: number;
  sl: number;
  tp1: number;
  tp2: number;
  tp3: number;
  change: number;
};

function makeSignal(pair: string, price: number, prev: number, riskPct: number, decimals: number): Signal {
  const isBuy = price >= prev;
  const dir = isBuy ? 1 : -1;
  const risk = price * riskPct;
  const fix = (v: number) => Number(v.toFixed(decimals));
  return {
    pair,
    type: isBuy ? "BUY" : "SELL",
    price: fix(price),
    entry: fix(price),
    sl: fix(price - dir * risk),
    tp1: fix(price + dir * risk * 1),
    tp2: fix(price + dir * risk * 1.8),
    tp3: fix(price + dir * risk * 3),
    change: Number((((price - prev) / prev) * 100).toFixed(2)),
  };
}

async function getYahoo(symbol: string) {
  // Yahoo بيعطي سعر Live - بنجيبه عن طريق proxy عشان يشتغل من المتصفح
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${symbol}?interval=1m&range=1d`;
  const r = await fetch("https://api.allorigins.win/raw?url=" + encodeURIComponent(url));
  const d = await r.json();
  const meta = d?.chart?.result?.[0]?.meta;
  if (!meta?.regularMarketPrice) return null;
  return { price: meta.regularMarketPrice, prev: meta.chartPreviousClose || meta.previousClose };
}

export default function SignalsPage() {
  const [signals, setSignals] = useState<Signal[]>([]);
  const [news, setNews] = useState<any[]>([]);
  const [lastUpdate, setLastUpdate] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const all: Signal[] = [];

      // فوركس + ذهب - Live من Yahoo
      const jobs = [
        { symbol: "EURUSD=X", pair: "EUR/USD", risk: 0.005, dec: 4 },
        { symbol: "GBPUSD=X", pair: "GBP/USD", risk: 0.005, dec: 4 },
        { symbol: "USDJPY=X", pair: "USD/JPY", risk: 0.005, dec: 2 },
        { symbol: "GC=F", pair: "XAU/USD", risk: 0.008, dec: 2 },
      ];
      for (const j of jobs) {
        try {
          const y = await getYahoo(j.symbol);
          if (y) all.push(makeSignal(j.pair, y.price, y.prev, j.risk, j.dec));
        } catch {}
      }

      // بيتكوين - Live من Binance
      try {
        const r = await fetch("https://api.binance.com/api/v3/ticker/24hr?symbol=BTCUSDT");
        const d = await r.json();
        if (d.lastPrice) all.push(makeSignal("BTC/USD", parseFloat(d.lastPrice), parseFloat(d.openPrice), 0.01, 2));
      } catch {}

      setSignals(all);

      if (FINNHUB_KEY) {
        try {
          const nRes = await fetch(`https://finnhub.io/api/v1/news?category=general&token=${FINNHUB_KEY}`);
          const nData = await nRes.json();
          if (Array.isArray(nData)) setNews(nData.slice(0, 20));
        } catch {}
      }
      setLastUpdate(new Date().toLocaleTimeString("ar-EG"));
    } catch {} finally { setLoading(false); }
  }, []);

  useEffect(() => {
    load();
    const id = setInterval(load, 30000);
    return () => clearInterval(id);
  }, [load]);

  return (
    <div className="p-4 max-w-6xl mx-auto bg-[#0a0f1e] min-h-screen text-white" dir="rtl">
      <h1 className="text-2xl font-bold">إشارات Live - 3 أهداف 🔥</h1>
      <p className="text-gray-400 text-sm mb-4">آخر تحديث: {lastUpdate} - يتحدث كل 30 ثانية</p>
      {loading && <p className="text-gray-400">جاري التحميل...</p>}
      <div className="grid md:grid-cols-2 gap-4">
        {signals.map((s) => (
          <div key={s.pair} className="bg-[#131a2e] rounded-2xl p-4 border border-white/10">
            <div className="flex justify-between"><b>{s.pair}</b><span className={s.type === "BUY" ? "text-green-400 font-bold" : "text-red-400 font-bold"}>{s.type} ({s.change}%)</span></div>
            <div className="text-2xl font-bold my-2">{s.price}</div>
            <div className="grid grid-cols-2 gap-2 text-sm">
              <div>الدخول: <b>{s.entry}</b></div>
              <div className="text-red-400">SL: {s.sl}</div>
              <div className="text-green-300">TP1: {s.tp1}</div>
              <div className="text-green-400">TP2: {s.tp2}</div>
              <div className="text-green-500 col-span-2">TP3: {s.tp3} 🎯</div>
            </div>
          </div>
        ))}
      </div>
      <h2 className="text-xl font-bold mt-8 mb-3">📰 الأخبار Live</h2>
      <div className="space-y-3">
        {news.map((n: any) => (
          <a key={n.id} href={n.url} target="_blank" rel="noreferrer" className="block bg-[#131a2e] p-3 rounded-xl">
            <b>{n.headline}</b>
            <p className="text-xs text-gray-400">{n.source} - {new Date(n.datetime * 1000).toLocaleString("ar-EG")}</p>
          </a>
        ))}
      </div>
    </div>
  );
}
