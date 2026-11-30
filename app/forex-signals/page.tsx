"use client";
import { useEffect, useState, useCallback } from "react";

const KEY = process.env.NEXT_PUBLIC_FINNHUB_API_KEY || "";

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

const SYMBOLS = [
  { pair: "EUR/USD", symbol: "OANDA:EUR_USD", decimals: 4, risk: 0.005 },
  { pair: "GBP/USD", symbol: "OANDA:GBP_USD", decimals: 4, risk: 0.005 },
  { pair: "USD/JPY", symbol: "OANDA:USD_JPY", decimals: 2, risk: 0.005 },
  { pair: "XAU/USD", symbol: "OANDA:XAU_USD", decimals: 2, risk: 0.008 },
  { pair: "BTC/USD", symbol: "BINANCE:BTCUSDT", decimals: 2, risk: 0.01 },
];

export default function SignalsPage() {
  const [signals, setSignals] = useState<Signal[]>([]);
  const [news, setNews] = useState<any[]>([]);
  const [lastUpdate, setLastUpdate] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!KEY) { setLoading(false); return; }
    try {
      const results = await Promise.all(
        SYMBOLS.map(async (s) => {
          const r = await fetch(`https://finnhub.io/api/v1/quote?symbol=${s.symbol}&token=${KEY}`);
          const q = await r.json();
          if (!q.c) return null;
          const isBuy = q.c >= q.pc;
          const dir = isBuy ? 1 : -1;
          const risk = q.c * s.risk;
          const fix = (v: number) => Number(v.toFixed(s.decimals));
          return {
            pair: s.pair,
            type: isBuy ? "BUY" : "SELL",
            price: fix(q.c),
            entry: fix(q.c),
            sl: fix(q.c - dir * risk),
            tp1: fix(q.c + dir * risk * 1),
            tp2: fix(q.c + dir * risk * 1.8),
            tp3: fix(q.c + dir * risk * 3),
            change: Number((((q.c - q.pc) / q.pc) * 100).toFixed(2)),
          };
        })
      );
      setSignals(results.filter(Boolean) as Signal[]);

      const nRes = await fetch(`https://finnhub.io/api/v1/news?category=general&token=${KEY}`);
      const nData = await nRes.json();
      if (Array.isArray(nData)) setNews(nData.slice(0, 20));
      setLastUpdate(new Date().toLocaleTimeString("ar-EG"));
    } catch {} finally { setLoading(false); }
  }, []);

  useEffect(() => {
    load();
    const id = setInterval(load, 30000);
    return () => clearInterval(id);
  }, [load]);

  if (!KEY) return <div className="p-4 text-white bg-[#0a0f1e] min-h-screen">حط NEXT_PUBLIC_FINNHUB_API_KEY في Cloudflare Settings -&gt; Environment variables</div>;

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
