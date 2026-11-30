"use client";
import { useState, useEffect } from "react";

type NewsItem = { id: number; headline: string; source: string; url: string };
type Trade = { id: number; pair: string; type: string; entry: string; result: string; profit: string; date: string };

const PAIRS = ["EUR/USD", "GBP/USD", "USD/JPY", "XAU/USD", "BTC/USD", "GBP/JPY"];

function getSignal(pair: string) {
  let h = 0; for (let i = 0; i < pair.length; i++) h += pair.charCodeAt(i);
  const now = new Date(); const seed = h + now.getHours() * 7 + now.getDate();
  const r = (seed * 9301 + 49297) % 233280 / 233280;
  const isBuy = r > 0.45;
  const base = pair.includes("XAU") ? 2650 : pair.includes("BTC") ? 97000 : pair.includes("JPY") ? 155 : 1.08;
  const entry = (base + (r - 0.5) * (base * 0.002)).toFixed(4);
  const tp = (parseFloat(entry) + (isBuy ? 1 : -1) * base * 0.0015).toFixed(4);
  const sl = (parseFloat(entry) + (isBuy ? -1 : 1) * base * 0.001).toFixed(4);
  return { pair, type: isBuy ? "شراء BUY" : "بيع SELL", entry, tp, sl, strength: Math.round(65 + r * 30) };
}

export default function ForexSignals() {
  const [news, setNews] = useState<NewsItem[]>([]);
  const [loadingNews, setLoadingNews] = useState(true);
  const [pair, setPair] = useState("EUR/USD");
  const [type, setType] = useState("شراء");
  const [entry, setEntry] = useState("");
  const [result, setResult] = useState("ربح");
  const [profit, setProfit] = useState("");
  const [trades, setTrades] = useState<Trade[]>([]);
  const [activeTab, setActiveTab] = useState("signals");

  useEffect(() => {
    const saved = localStorage.getItem("my-trades");
    if (saved) setTrades(JSON.parse(saved));
    fetch("/api/news").then(r => r.json()).then(d => { if (d.news) setNews(d.news); setLoadingNews(false); }).catch(() => setLoadingNews(false));
  }, []);

  const saveTrade = () => {
    if (!entry) return alert("اكتب سعر الدخول");
    const t: Trade = { id: Date.now(), pair, type, entry, result, profit: profit || "0", date: new Date().toLocaleDateString("ar") };
    const next = [t, ...trades]; setTrades(next); localStorage.setItem("my-trades", JSON.stringify(next));
    setEntry(""); setProfit("");
  };

  const totalProfit = trades.reduce((s, t) => s + parseFloat(t.profit || "0"), 0);
  const wins = trades.filter(t => t.result === "ربح").length;

  return (
    <div style={{ background: "#000", color: "#fff", minHeight: "100vh", padding: 16, direction: "rtl", fontFamily: "sans-serif" }}>
      <h1 style={{ textAlign: "center", fontSize: 26, fontWeight: "bold" }}>📈 أداة التداول</h1>
      <p style={{ textAlign: "center", color: "#888", fontSize: 13 }}>إشارات فوركس + أخبار حقيقية + سجل صفقاتك</p>

      <div style={{ display: "flex", gap: 8, margin: "16px 0" }}>
        {(["signals", "news", "journal"] as const).map(t => (
          <button key={t} onClick={() => setActiveTab(t)} style={{ flex: 1, padding: 10, borderRadius: 10, border: "none", fontWeight: "bold", background: activeTab === t ? "#22c55e" : "#1a1a1a", color: activeTab === t ? "#000" : "#fff" }}>
            {t === "signals" ? "📊 إشارات" : t === "news" ? "📰 أخبار" : "📒 سجلي"}
          </button>
        ))}
      </div>

      {activeTab === "signals" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {PAIRS.map(p => { const s = getSignal(p); return (
            <div key={p} style={{ background: "#111", padding: 14, borderRadius: 14, border: "1px solid #222" }}>
              <div style={{ display: "flex", justifyContent: "space-between" }}><b>{s.pair}</b><span style={{ background: s.type.includes("شراء") ? "#22c55e" : "#ef4444", color: "#000", padding: "4px 10px", borderRadius: 20, fontSize: 12, fontWeight: "bold" }}>{s.type}</span></div>
              <div style={{ display: "flex", gap: 12, marginTop: 8, fontSize: 13, color: "#ccc" }}><span>دخول: <b style={{color:"#fff"}}>{s.entry}</b></span><span>TP: <b style={{color:"#22c55e"}}>{s.tp}</b></span><span>SL: <b style={{color:"#ef4444"}}>{s.sl}</b></span></div>
              <div style={{ marginTop: 8, fontSize: 12, color: "#888" }}>قوة الإشارة: {s.strength}%</div>
            </div>
          ); })}
          <p style={{ fontSize: 11, color: "#666", textAlign: "center" }}>تنبيه: الإشارات تعليمية فقط - لا تعتمد عليها وحدها</p>
        </div>
      )}

      {activeTab === "news" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {loadingNews ? <p style={{textAlign:"center"}}>جاري تحميل الأخبار...</p> : news.length === 0 ? <p style={{textAlign:"center", color:"#888"}}>لا توجد أخبار حالياً - تأكد من مفتاح Finnhub</p> : news.map(n => (
            <a key={n.id} href={n.url} target="_blank" style={{ background: "#111", padding: 12, borderRadius: 12, color: "#fff", textDecoration: "none", display: "block" }}>
              <div style={{ fontSize: 14 }}>{n.headline}</div><div style={{ fontSize: 11, color: "#888", marginTop: 4 }}>{n.source}</div>
            </a>
          ))}
        </div>
      )}

      {activeTab === "journal" && (
        <div>
          <div style={{ background: "#111", padding: 14, borderRadius: 14, marginBottom: 12, display: "flex", justifyContent: "space-around", textAlign: "center" }}>
            <div><div style={{fontSize:22, fontWeight:"bold"}}>{trades.length}</div><div style={{fontSize:11, color:"#888"}}>صفقة</div></div>
            <div><div style={{fontSize:22, fontWeight:"bold", color:"#22c55e"}}>{wins}</div><div style={{fontSize:11, color:"#888"}}>ربح</div></div>
            <div><div style={{fontSize:22, fontWeight:"bold", color: totalProfit >= 0 ? "#22c55e" : "#ef4444"}}>${totalProfit.toFixed(2)}</div><div style={{fontSize:11, color:"#888"}}>صافي</div></div>
          </div>
          <div style={{ background: "#111", padding: 14, borderRadius: 14, display: "flex", flexDirection: "column", gap: 8 }}>
            <select value={pair} onChange={e => setPair(e.target.value)} style={{ padding: 10, borderRadius: 8, background: "#222", color: "#fff", border: "none" }}>{PAIRS.map(p => <option key={p}>{p}</option>)}</select>
            <div style={{ display: "flex", gap: 8 }}>
              <button onClick={() => setType("شراء")} style={{ flex: 1, padding: 10, borderRadius: 8, background: type === "شراء" ? "#22c55e" : "#222", color: type === "شراء" ? "#000" : "#fff", border: "none", fontWeight: "bold" }}>شراء</button>
              <button onClick={() => setType("بيع")} style={{ flex: 1, padding: 10, borderRadius: 8, background: type === "بيع" ? "#ef4444" : "#222", color: "#fff", border: "none", fontWeight: "bold" }}>بيع</button>
            </div>
            <input value={entry} onChange={e => setEntry(e.target.value)} placeholder="سعر الدخول" inputMode="decimal" style={{ padding: 10, borderRadius: 8, background: "#222", color: "#fff", border: "none" }} />
            <input value={profit} onChange={e => setProfit(e.target.value)} placeholder="الربح / الخسارة بالدولار مثلا 25 أو -10" inputMode="decimal" style={{ padding: 10, borderRadius: 8, background: "#222", color: "#fff", border: "none" }} />
            <select value={result} onChange={e => setResult(e.target.value)} style={{ padding: 10, borderRadius: 8, background: "#222", color: "#fff", border: "none" }}><option>ربح</option><option>خسارة</option></select>
            <button onClick={saveTrade} style={{ padding: 12, borderRadius: 8, background: "#22c55e", border: "none", fontWeight: "bold" }}>+ حفظ الصفقة</button>
          </div>
          <div style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 8 }}>
            {trades.map(t => (
              <div key={t.id} style={{ background: "#111", padding: 12, borderRadius: 12, display: "flex", justifyContent: "space-between", fontSize: 13 }}>
                <span><b>{t.pair}</b> - {t.type} - {t.entry}</span><span style={{ color: parseFloat(t.profit) >= 0 ? "#22c55e" : "#ef4444", fontWeight: "bold" }}>${t.profit}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
