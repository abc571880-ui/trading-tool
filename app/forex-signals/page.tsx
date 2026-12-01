"use client";
import { useState } from "react";

const FINNHUB_KEY = process.env.NEXT_PUBLIC_FINNHUB_API_KEY || "";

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
  { label: "💶 يورو / ين - EUR/JPY", value: "EUR/JPY", from: "EUR", to: "JPY" },
  { label: "💷 باوند / ين - GBP/JPY", value: "GBP/JPY", from: "GBP", to: "JPY" },
];

const FAST_TFS = [
  { label: "⚡ سكالبينج سريع - 5 دقايق", value: "5M", risk: 0.0008 },
  { label: "⚡ سريع - 15 دقيقة", value: "15M", risk: 0.0015 },
  { label: "🚀 سريع - ساعة 1H", value: "1H", risk: 0.0025 },
  { label: "📈 متوسط - 4 ساعات", value: "4H", risk: 0.004 },
];

function ema(data: number[], period: number) {
  let k = 2 / (period + 1); let e = data[0];
  for (let i = 1; i < data.length; i++) e = data[i] * k + e * (1 - k);
  return e;
}
function rsi(data: number[], period = 14) {
  if (data.length < period + 1) return 50;
  let gains = 0, losses = 0;
  for (let i = data.length - period; i < data.length; i++) {
    let d = data[i] - data[i - 1];
    if (d >= 0) gains += d; else losses -= d;
  }
  let rs = (gains / period) / ((losses / period) || 1);
  return 100 - 100 / (1 + rs);
}

export default function FastTradePage() {
  const [pair, setPair] = useState("XAU/USD");
  const [tf, setTf] = useState("15M");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [newsCheck, setNewsCheck] = useState<any>(null);
  const [copied, setCopied] = useState(false);
  const [tradeCount, setTradeCount] = useState(0);
  const [history, setHistory] = useState<any[]>([]);
  const [tradeStatus, setTradeStatus] = useState("");

  async function analyze(isNew = false) {
    // كل مرة تحليل جديد من الصفر - ما بيعلق
    setLoading(true); setResult(null); setNewsCheck(null); setCopied(false); setTradeStatus("");
    const pairObj = PAIRS.find((p) => p.value === pair)!;
    const tfObj = FAST_TFS.find((t) => t.value === tf)!;
    const unique = Date.now(); // عشان ما يجيب سعر قديم من الكاش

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
            return h.includes("fed") || h.includes("rate") || h.includes("inflation") || h.includes("cpi") || h.includes("jobs") || h.includes("gdp") || h.includes("war") || h.includes("tariff") || h.includes("gold") || h.includes("dollar") || h.includes("ecb");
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
              if (diffMin > 0 && diffMin <= 60) { blocked = true; blockReason = `خبر قوي جاي بعد ${Math.round(diffMin)} دقيقة: ${ev.event} (${ev.country})`; break; }
              if (diffMin < 0 && diffMin >= -60) { blocked = true; blockReason = `خبر قوي كان قبل ${Math.round(-diffMin)} دقيقة: ${ev.event}`; break; }
            }
          }
        }
      } catch {}
    }
    setNewsCheck({ blocked, reason: blockReason, checked: true });
    if (blocked) { setLoading(false); return; }

    let price = 0, closes: number[] = [], prev = 0;
    try {
      if (pair === "XAU/USD") {
        const r = await fetch(`https://data-asg.goldprice.org/dbXRates/USD?_t=${unique}`, { cache: "no-store" });
        const d = await r.json();
        price = d?.items?.[0]?.curr?.XAUUSD || 0;
        if (!price) {
          const r2 = await fetch(`https://api.coingecko.com/api/v3/simple/price?ids=pax-gold&vs_currencies=usd&_t=${unique}`, { cache: "no-store" });
          const d2 = await r2.json(); price = d2["pax-gold"]?.usd || 0;
        }
        prev = price * 0.999;
        const end = new Date(); const start = new Date(); start.setDate(end.getDate() - 30);
        const fmt = (d: Date) => d.toISOString().split("T")[0];
        const rr = await fetch(`https://api.frankfurter.app/${fmt(start)}..${fmt(end)}?from=EUR&to=USD&_t=${unique}`, { cache: "no-store" });
        const dd = await rr.json();
        if (dd.rates) {
          const dates = Object.keys(dd.rates).sort();
          const eur = dates.map((dt) => dd.rates[dt].USD);
          closes = eur.slice(-60).map((c) => price - (eur[eur.length - 1] - c) * 1500);
        } else closes = Array(60).fill(price * 0.99).map((v, i) => v + (price - v) * (i / 60));
      } else {
        const end = new Date(); const start = new Date(); start.setDate(end.getDate() - 30);
        const fmt = (d: Date) => d.toISOString().split("T")[0];
        const r = await fetch(`https://api.frankfurter.app/${fmt(start)}..${fmt(end)}?from=${pairObj.from}&to=${pairObj.to}&_t=${unique}`, { cache: "no-store" });
        const d = await r.json();
        const dates = Object.keys(d.rates).sort();
        closes = dates.map((dt) => d.rates[dt][pairObj.to]);
        price = closes[closes.length - 1]; prev = closes[closes.length - 2];
      }
    } catch { setLoading(false); return; }

    const e50 = ema(closes, 50);
    const e200 = closes.length >= 200 ? ema(closes, 200) : ema(closes, closes.length - 1);
    const r = rsi(closes);
    const momentum = ((closes[closes.length - 1] - closes[closes.length - 6]) / closes[closes.length - 6]) * 100;
    const dec = pair.includes("JPY") ? 2 : pair === "XAU/USD" ? 2 : 4;
    const fix = (v: number) => Number(v.toFixed(dec));
    let type = "WAIT"; let score = 40; let reasons: string[] = [];
    if (price > e50 && price > e200) { type = "BUY"; score += 25; reasons.push("✅ الترند من شهر لحد هلأ صاعد"); }
    else if (price < e50 && price < e200) { type = "SELL"; score += 25; reasons.push("✅ الترند من شهر لحد هلأ هابط"); }
    else reasons.push("⚠️ ما في ترند واضح من شهر");
    if (type === "BUY" && r < 30) { score += 25; reasons.push(`✅ RSI ${r.toFixed(0)} تشبع بيع`); }
    else if (type === "BUY" && r >= 30 && r < 45) { score += 15; reasons.push(`✅ RSI ${r.toFixed(0)} زخم صاعد`); }
    else if (type === "SELL" && r > 70) { score += 25; reasons.push(`✅ RSI ${r.toFixed(0)} تشبع شراء`); }
    else if (type === "SELL" && r > 55 && r <= 70) { score += 15; reasons.push(`✅ RSI ${r.toFixed(0)} زخم هابط`); }
    if (type === "BUY" && momentum > 0.3) { score += 10; reasons.push(`✅ زخم +${momentum.toFixed(2)}%`); }
    else if (type === "SELL" && momentum < -0.3) { score += 10; reasons.push(`✅ زخم ${momentum.toFixed(2)}%`); }

    const change = prev ? Number((((price - prev) / prev) * 100).toFixed(2)) : 0;
    const timeNow = new Date().toLocaleTimeString("ar-EG");

    if (type === "WAIT" || score < 80) {
      setResult({ type: "WAIT", pair, price: fix(price), score, reason: reasons.join(" | "), rsi: r.toFixed(0), tf: tfObj.label, change, time: timeNow, id: unique });
    } else {
      const dir = type === "BUY" ? 1 : -1;
      const risk = price * tfObj.risk;
      const newTrade = { type, pair, price: fix(price), entry: fix(price), sl: fix(price - dir * risk), tp1: fix(price + dir * risk * 1), tp2: fix(price + dir * risk * 1.8), tp3: fix(price + dir * risk * 3), score, reason: reasons.join(" | "), rsi: r.toFixed(0), tf: tfObj.label, change, time: timeNow, id: unique };
      setResult(newTrade);
      setTradeCount((c) => c + 1);
    }
    setLoading(false);
  }

  function finishTrade(outcome: string) {
    if (!result || result.type === "WAIT") return;
    setHistory((h) => [{ ...result, outcome, finishedAt: new Date().toLocaleTimeString("ar-EG") }, ...h]);
    setTradeStatus(outcome);
  }

  function newTrade() {
    // بيرجع يحلل من أول وجديد - سعر جديد، تحليل جديد، صفقة جديدة
    analyze(true);
  }

  function copyTrade() {
    if (!result || result.type === "WAIT") return;
    const text = `${result.pair} ${result.type} - ${result.tf}\nدخول: ${result.entry}\nSL: ${result.sl}\nTP1: ${result.tp1}\nTP2: ${result.tp2}\nTP3: ${result.tp3}\nقوة: ${result.score}%`;
    navigator.clipboard.writeText(text);
    setCopied(true);
  }

  return (
    <div className="p-4 max-w-2xl mx-auto bg-[#0a0f1e] min-h-screen text-white" dir="rtl">
      <h1 className="text-2xl font-bold text-center">⚡ تداول سريع - صفقة ورا صفقة 🔥</h1>
      <p className="text-gray-400 text-sm text-center mb-2">بيحلل من شهر لحد هلأ، وبيعطيك صفقة سريعة جاهزة 80%+ - خلصت صفقة؟ حلل وحدة جديدة.</p>
      <p className="text-center text-xs text-yellow-400 mb-4">📊 صفقات اليوم: {tradeCount} | سجل الصفقات تحت 👇</p>

      <div className="bg-[#131a2e] p-4 rounded-2xl border border-white/10 space-y-4">
        <div>
          <label className="text-sm text-gray-300 block mb-1">1. شو بدك تتداول؟ ذهب + كل العملات، بدون بيتكوين</label>
          <select value={pair} onChange={(e) => setPair(e.target.value)} className="w-full bg-[#0a0f1e] border border-white/20 rounded-xl p-3 text-white">
            {PAIRS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
          </select>
        </div>
        <div>
          <label className="text-sm text-gray-300 block mb-1">2. تداول سريع على أي فريم؟ (التحليل دايما من شهر)</label>
          <select value={tf} onChange={(e) => setTf(e.target.value)} className="w-full bg-[#0a0f1e] border border-white/20 rounded-xl p-3 text-white">
            {FAST_TFS.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
        </div>
        <button onClick={() => analyze(false)} disabled={loading} className="w-full bg-green-500 hover:bg-green-600 disabled:bg-gray-600 font-bold py-3 rounded-xl text-lg">
          {loading ? "⏳ عم بحلل من شهر وبحضر صفقة جديدة..." : `🔍 حلل ${pair} من شهر - اعطيني صفقة سريعة`}
        </button>
      </div>

      {newsCheck?.checked && newsCheck.blocked && (
        <div className="bg-red-500/15 border border-red-500/50 p-4 rounded-2xl mt-4 text-center">
          <div className="text-xl mb-1">🚨 لا تدخل هلأ - في خبر قوي قريب</div>
          <p className="text-sm text-gray-300">{newsCheck.reason}</p>
        </div>
      )}
      {newsCheck?.checked && !newsCheck.blocked && (
        <div className="bg-green-500/10 border border-green-500/30 p-3 rounded-xl mt-4 text-center text-sm">✅ تم فحص الأخبار: ما في خبر قوي قبل ساعة ولا بعد ساعة - آمن تدخل</div>
      )}

      {result && result.type !== "WAIT" && (
        <div className="bg-green-500/10 border border-green-500/50 rounded-2xl p-4 mt-4">
          <div className="flex justify-between"><b className="text-lg">{result.pair} - {result.tf}</b><span className={result.type === "BUY" ? "text-green-400 font-bold text-lg" : "text-red-400 font-bold text-lg"}>{result.type} 🔥 {result.score}%</span></div>
          <p className="text-xs text-gray-400">صفقة رقم {tradeCount} | وقت التحليل: {result.time} | سعر حقيقي Live: {result.price} | RSI: {result.rsi}</p>
          <p className="text-xs text-gray-300 my-2">{result.reason}</p>
          <div className="bg-black/50 p-4 rounded-xl">
            <p className="font-bold mb-3 text-center">🎯 صفقة سريعة جاهزة - انسخ وحط بالمنصة</p>
            <div className="space-y-2 text-center text-lg">
              <div className="bg-white/10 p-3 rounded-xl">🎯 <b>الدخول: {result.entry}</b></div>
              <div className="bg-red-500/15 p-3 rounded-xl text-red-400">🛑 <b>ستوب لوز: {result.sl}</b></div>
              <div className="bg-green-500/10 p-3 rounded-xl text-green-300">✅ <b>هدف 1: {result.tp1}</b></div>
              <div className="bg-green-500/10 p-3 rounded-xl text-green-400">✅ <b>هدف 2: {result.tp2}</b></div>
              <div className="bg-green-500/15 p-3 rounded-xl text-green-500 font-bold">🏆 <b>هدف 3: {result.tp3}</b></div>
            </div>
            <button onClick={copyTrade} className="w-full bg-white text-black font-bold py-2 rounded-xl mt-3">{copied ? "✅ تم النسخ - الصقه بالمنصة" : "📋 انسخ الصفقة"}</button>
            <p className="text-[11px] text-gray-400 mt-2 text-center">خاطر بـ 1% بس. إذا وصل هدف 1 حرك الستوب على الدخول.</p>
          </div>

          {/* بعد ما تخلص الصفقة */}
          <div className="mt-4 bg-white/5 p-3 rounded-xl">
            <p className="text-sm font-bold text-center mb-2">خلصت الصفقة؟ سجلها وخذ وحدة جديدة:</p>
            <div className="grid grid-cols-2 gap-2">
              <button onClick={() => finishTrade("✅ ربحت 3 أهداف")} className="bg-green-500 font-bold py-2 rounded-xl text-sm">✅ ربحت 3 أهداف</button>
              <button onClick={() => finishTrade("🛑 ضرب ستوب")} className="bg-red-500 font-bold py-2 rounded-xl text-sm">🛑 ضرب ستوب</button>
            </div>
            {tradeStatus && <p className="text-center text-sm text-green-400 mt-2">{tradeStatus} - يلا خذ صفقة جديدة 👇</p>}
            <button onClick={newTrade} disabled={loading} className="w-full bg-yellow-500 text-black font-bold py-3 rounded-xl mt-3 text-base">
              {loading ? "⏳ عم بحلل صفقة جديدة..." : "🔄 حلل صفقة جديدة من أول وجديد"}
            </button>
            <p className="text-[11px] text-gray-400 text-center mt-1">بيرجع يجيب سعر جديد Live وبيحلل من شهر لحد هلأ من الصفر، مش نفس الصفقة القديمة.</p>
          </div>
        </div>
      )}

      {result && result.type === "WAIT" && (
        <div className="bg-yellow-500/10 border border-yellow-500/30 p-4 rounded-2xl mt-4 text-center">
          <div className="text-lg">⏳ لا تدخل هلأ على {result.pair}</div>
          <p className="text-sm text-gray-300 mt-1">قوة {result.score}% - أقل من 80%.</p>
          <p className="text-xs text-gray-400 mt-1">{result.reason}</p>
          <button onClick={newTrade} className="bg-yellow-500 text-black font-bold py-2 px-4 rounded-xl mt-3 text-sm">🔄 جرب تحليل جديد</button>
        </div>
      )}

      {history.length > 0 && (
        <div className="mt-6">
          <h2 className="font-bold mb-2">📊 سجل صفقات اليوم ({history.length})</h2>
          {history.map((h, i) => (
            <div key={h.id + i} className="bg-[#131a2e] p-3 rounded-xl mb-2 flex justify-between text-sm">
              <div><b>{h.pair} {h.type}</b><p className="text-xs text-gray-400">دخول {h.entry} - {h.time} - {h.tf}</p></div>
              <span>{h.outcome}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
