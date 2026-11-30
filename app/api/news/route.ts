import { NextResponse } from "next/server";

export async function GET() {
  const key = process.env.FINNHUB_API_KEY;
  if (!key) return NextResponse.json({ news: [] });

  try {
    const categories = ["general", "forex", "crypto", "merger"];
    const all: any[] = [];

    for (const cat of categories) {
      const res = await fetch(`https://finnhub.io/api/v1/news?category=${cat}&token=${key}`, { next: { revalidate: 60 } });
      const data = await res.json();
      if (Array.isArray(data)) all.push(...data);
    }

    // حذف المكرر وترتيب حسب الأجدد
    const seen = new Set();
    const news = all
      .filter((n: any) => {
        if (seen.has(n.id)) return false;
        seen.add(n.id);
        return true;
      })
      .sort((a: any, b: any) => b.datetime - a.datetime)
      .slice(0, 30)
      .map((n: any) => ({
        id: n.id,
        headline: n.headline,
        summary: n.summary,
        source: n.source,
        url: n.url,
        datetime: n.datetime,
        image: n.image,
      }));

    return NextResponse.json({ news });
  } catch {
    return NextResponse.json({ news: [] });
  }
}
