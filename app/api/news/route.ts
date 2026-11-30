import { NextResponse } from "next/server";
export async function GET() {
  const key = process.env.FINNHUB_API_KEY;
  if (!key) return NextResponse.json({ news: [] });
  try {
    const res = await fetch(`https://finnhub.io/api/v1/news?category=forex&token=${key}`, { next: { revalidate: 300 } });
    const data = await res.json();
    const news = Array.isArray(data) ? data.slice(0, 20).map((n: any, i: number) => ({ id: n.id || i, headline: n.headline, source: n.source, url: n.url })) : [];
    return NextResponse.json({ news });
  } catch {
    return NextResponse.json({ news: [] });
  }
}
