import Link from "next/link";
export default function Home() {
  return (
    <div style={{padding: 40, textAlign: "center", color: "white", background: "#000", minHeight: "100vh"}}>
      <h1>أداة التداول</h1>
      <p>أداة إشارات فوركس + أخبار حقيقية</p>
      <br />
      <Link href="/forex-signals" style={{background: "#22c55e", color: "#000", padding: "12px 24px", borderRadius: 10, fontWeight: "bold", textDecoration: "none"}}>ادخل للأداة</Link>
    </div>
  );
}
