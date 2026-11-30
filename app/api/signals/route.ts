import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type SymbolConfig = {
  pair: string;
  symbol: string;
  decimals: number;
  riskPct: number;
};

const SYMBOLS: SymbolConfig[] = [
  { pair: "EUR/USD", symbol: "OANDA:EUR_USD", decimals: 4, riskPct: 0.005 },
  { pair: "GBP/USD", symbol: "OANDA:GBP_USD", decimals: 4, riskPct: 0.005 },
  { pair: "USD/JPY", symbol: "OANDA:USD_JPY", decimals: 2, riskPct: 0.005 },
  { pair: "XAU/USD", symbol: "OANDA:XAU_USD", decimals: 2, riskPct: 0.008 },
  { pair: "BTC/USD", symbol: "BINANCE:BTCUSDT", decimals: 2, riskPct: 0.01 },
];

export async function GET() {
  const key = process.env.FINNHUB_API_KEY;
  if (!key) {
    return NextResponse.json({ signals: [], error: "Missing FINNHUB_API_KEY" });
  }

  try {
    const signals = await Promise.all(
      SYMBOLS.map(async (s) => {
        try {
          const res = await fetch(
            `https://finnhub.io/api/v1/quote?symbol=${s.symbol}&token=${key}`,
            { cache: "no-store" }
          );
          const q = await res.json();
          const price: number = typeof q.c === "number" ? q.c : 0;
          const prev: number = typeof q.pc === "number" ? q.pc : price;

          if (!price) return null;

          const isBuy = price >= prev;
          const dir = isBuy ? 1 : -1;
          const risk = price * s.riskPct;
          const fix = (v: number) => Number(v.toFixed(s.decimals));

          return {
            pair: s.pair,
            type: isBuy ? "BUY" : "SELL",
            price: fix(price),
            entry: fix(price),
            sl: fix(price - dir * risk),
            tp1: fix(price + dir * risk * 1),
            tp2: fix(price + dir * risk * 1.8),
            tp3: fix(price + dir * risk * 3),
            change: Number((((price - prev) / prev) * 100).toFixed(2)),
            updatedAt: Date.now(),
          };
        } catch {
          return null;
        }
      })
    );

    return NextResponse.json({ signals: signals.filter(Boolean) });
  } catch {
    return NextResponse.json({ signals: [] });
  }
}
