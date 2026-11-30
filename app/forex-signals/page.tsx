"use client";
import { useEffect, useState, useCallback } from "react";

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

type News = {
  id: number;
  headline: string;
  source: string;
  url: string;
  datetime: number;
};

export default function SignalsPage() {
  const [signals, setSignals] = useState<Signal[]>([]);
  const [news, setNews] = useState<News[]>([]);
  const [lastUpdate, setLastUpdate] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const [sRes, nRes] = await Promise.all([
        fetch("/api/signals"),
        fetch("/api/news"),
      ]);
      const sData = await sRes.json();
      const nData = await nRes.json();
      if (Array.isArray(sData.signals)) setSignals(sData.signals);
      if (Array.isArray(nData.news)) setNews(nData.news);
      setLastUpdate(new Date().toLocaleTimeString("ar-EG"));
    } catch {
      // تجاهل الخطأ وحاول بعد 30 ثانية
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const id = setInterval(load, 30000);
    return () => clearInterval(id);
  }, [load]);

  return (
    <div className="p-4 max-w-6xl mx-auto bg-[#0a0f1e] min-h-screen text-white" dir="rtl">
      <h1 className="text-2xl font-bold">إشارات Live - 3 أهداف 🔥</h1>
      <p className="text-gray-400 text-sm mb-4">
        آخر تحديث: {lastUpdate} - يتحدث تلقائياً كل 30 ثانية
      </p>

      {loading && <p className="text-gray-400">جاري تحميل الإشارات الحية...</p>}

      <div className="grid md:grid-cols-2 gap-4">
        {signals.map((s) => (
          <div key={s.pair} className="bg-[#131a2e] rounded-2xl p-4 border border-white/10">
            <div className="flex justify-between items-center">
              <b>{s.pair}</b>
              <span className={s.type === "BUY" ? "text-green-400 font-bold" : "text-red-400 font-bold"}>
                {s.type} - Live ({s.change}%)
              </span>
            </div>
            <div className="text-2xl font-bold my-2">{s.price}</div>
            <div className="grid grid-cols-2 gap-2 text-sm">
              <div>الدخول: <b>{s.entry}</b></div>
              <div className="text-red-400">SL: {s.sl}</div>
              <div className="text-green-300">TP1 (50%): {s.tp1}</div>
              <div className="text-green-400">TP2 (30%): {s.tp2}</div>
              <div className="text-green-500 col-span-2">TP3 (20%): {s.tp3} 🎯</div>
            </div>
            <p className="text-xs text-gray-400 mt-2">
              وصل TP1؟ انقل SL على الدخول. وصل TP2؟ انقل SL على TP1.
            </p>
          </div>
        ))}
      </div>

      <h2 className="text-xl font-bold mt-8 mb-3">📰 كل الأخبار - Live</h2>
      <div className="space-y-3">
        {news.map((n) => (
          <a key={n.id} href={n.url} target="_blank" rel="noreferrer" className="block bg-[#131a2e] p-3 rounded-xl">
            <b>{n.headline}</b>
            <p className="text-xs text-gray-400">
              {n.source} - {new Date(n.datetime * 1000).toLocaleString("ar-EG")}
            </p>
          </a>
        ))}
      </div>
    </div>
  );
}
