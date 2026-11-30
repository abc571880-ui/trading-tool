import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type NewsItem = {
  id: number;
  headline: string;
  summary: string;
  source: string;
  url: string;
  datetime: number;
  image: string;
};

export async function GET() {
  const key = process.env.FINNHUB_API_KEY;
  if (!key) return NextResponse.json({ news: [] });

  try {
    const categories = ["general", "forex", "crypto", "merger"];
    const all: NewsItem[] = [];

    for (const cat of categories) {
      try {
        const res = await fetch(
          `https://finnhub.io/api/v1/news?category=${cat}&token=${key}`,
          { cache: "no-store" }
        );
        const data = await res.json();
        if (Array.isArray(data)) all.push(...(data as NewsItem[]));
      } catch {
        // تجاهل القسم اذا فشل وكمل الباقي
      }
    }

    const seen = new Set<number>();
    const news = all
      .filter((n) => {
        if (seen.has(n.id)) return false;
        seen.add(n.id);
        return true;
      })
      .sort((a, b) => b.datetime - a.datetime)
      .slice(0, 30)
      .map((n) => ({
        id: n.id,
        headline: n.headline,
        summary: n.summary || "",
        source: n.source,
        url: n.url,
        datetime: n.datetime,
        image: n.image || "",
      }));

    return NextResponse.json({ news });
  } catch {
    return NextResponse.json({ news: [] });
  }
}
