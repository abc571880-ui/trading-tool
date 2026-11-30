import "./globals.css";
export const metadata = {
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
