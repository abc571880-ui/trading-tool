"use client";
import { useEffect, useState } from "react";

export default function SignalsPage() {
  const [signals, setSignals] = useState<any[]>([]);
  const [news, setNews] = useState<any[]>([]);
  const [lastUpdate, setLastUpdate] = useState("");

  const load = async () => {
    const [sRes, nRes] = await Promise.all([
      fetch("/api/signals"), fetch("/api/news")
    ]);
    const s = await sRes.json();
    const n = await nRes.json();
    setSignals(s.signals || []);
    setNews(n.news || []);
    setLastUpdate(new Date().toLocaleTimeString("ar-EG"));
  };

  useEffect(() => {
    load();
    const id = setInterval(load, 30000); // تحديث كل 30 ثانية
    return () => clearInterval(id);
  }, []);

  return (
    <div className="p-4 max-w-6xl mx-auto bg-[#0a0f1e] min-h-screen text-white" dir="rtl">
      <h1 className="text-2xl font-bold">إشارات Live - 3 أهداف 🔥</h1>
      <p className="text-gray-400 text-sm mb-4">آخر تحديث: {lastUpdate} - يتحدث تلقائياً كل 30 ثانية</p>

      <div className="grid md:grid-cols-2 gap-4">
        {signals.map((s) => (
          <div key={s.pair} className="bg-[#131a2e] rounded-2xl p-4 border border-white/10">
            <div className="flex justify-between">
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
            <p className="text-xs text-gray-400 mt-2">وصل TP1؟ انقل SL على الدخول. وصل TP2؟ انقل SL على TP1.</p>
          </div>
        ))}
      </div>

      <h2 className="text-xl font-bold mt-8 mb-3">📰 كل الأخبار - Live</h2>
      <div className="space-y-3">
        {news.map((n) => (
          <a key={n.id} href={n.url} target="_blank" className="block bg-[#131a2e] p-3 rounded-xl">
            <b>{n.headline}</b>
            <p className="text-xs text-gray-400">{n.source} - {new Date(n.datetime * 1000).toLocaleString("ar-EG")}</p>
          </a>
        ))}
      </div>
    </div>
  );
}
