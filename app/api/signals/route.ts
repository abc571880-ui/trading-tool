import { NextResponse } from "next/server";

const SYMBOLS = [
  { pair: "EUR/USD", symbol: "OANDA:EUR_USD", decimals: 4, riskPct: 0.005 },
  { pair: "GBP/USD", symbol: "OANDA:GBP_USD", decimals: 4, riskPct: 0.005 },
  { pair: "USD/JPY", symbol: "OANDA:USD_JPY", decimals: 2, riskPct: 0.005 },
  { pair: "XAU/USD", symbol: "OANDA:XAU_USD", decimals: 2, riskPct: 0.008 },
  { pair: "BTC/USD", symbol: "BINANCE:BTCUSDT", decimals: 2, riskPct: 0.01 },
];

export async function GET() {
  const key = process.env.FINNHUB_API_KEY;
  if (!key) return NextResponse.json({ signals: [] });

  try {
    const signals = await Promise.all(SYMBOLS.map(async (s) => {
      const res = await fetch(`https://finnhub.io/api/v1/quote?symbol=${s.symbol}&token=${key}`, { cache: "no-store" });
      const q = await res.json();
      const price = q.c;
      const prev = q.pc || price;

      // اتجاه بسيط وحقيقي: اذا السعر فوق اغلاق امبارح = BUY
      const isBuy = price >= prev;
      const dir = isBuy ? 1 : -1;
      const risk = price * s.riskPct;

      return {
        pair: s.pair,
        type: isBuy ? "BUY" : "SELL",
        price: Number(price.toFixed(s.decimals)),
        entry: Number(price.toFixed(s.decimals)),
        sl: Number((price - dir * risk).toFixed(s.decimals)),
        tp1: Number((price + dir * risk * 1).toFixed(s.decimals)),
        tp2: Number((price + dir * risk * 1.8).toFixed(s.decimals)),
        tp3: Number((price + dir * risk * 3).toFixed(s.decimals)),
        change: Number((((price - prev) / prev) * 100).toFixed(2)),
        updatedAt: Date.now(),
      };
    }));

    return NextResponse.json({ signals });
  } catch {
    return NextResponse.json({ signals: [] });
  }
}
