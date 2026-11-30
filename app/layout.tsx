import "./globals.css";
export const runtime = "edge";
export const dynamic = "force-dynamic";
  title: "أداة التداول",
  description: "إشارات فوركس + أخبار حقيقية",
  manifest: "/manifest.json",
  themeColor: "#000000",
};
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl">
      <body>{children}</body>
    </html>
  );
}
