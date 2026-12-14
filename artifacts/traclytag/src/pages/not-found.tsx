import { useLocation } from "wouter";
import { Compass, ArrowLeft } from "lucide-react";
/* Final QC (14/12/2026): the 404 page used the template text "Did you forget to add the page to the router?".
   Now it uses the app's look (ARIONTRA logo, empty-state card) and offers a way back. Same route, nothing else changes.
   Was:
   <div className="min-h-screen w-full flex items-center justify-center bg-gray-50">
     <Card className="w-full max-w-md mx-4"><CardContent className="pt-6">
       <div className="flex mb-4 gap-2"><AlertCircle className="h-8 w-8 text-red-500" />
         <h1 className="text-2xl font-bold text-gray-900">404 Page Not Found</h1></div>
       <p className="mt-4 text-sm text-gray-600">Did you forget to add the page to the router?</p>
     </CardContent></Card>
   </div> */

export default function NotFound() {
  const [, setLocation] = useLocation();
  return (
    <div className="ari-v2" style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 24 }}>
      <div className="ari-pg v4" style={{ width: "100%", maxWidth: 520 }}>
        <div style={{ display: "flex", justifyContent: "center", marginBottom: 20 }}>
          <img src="/ariontra-logo.png" alt="ARIONTRA" style={{ height: 34 }} />
        </div>
        <div className="card" style={{ background: "#fff", border: "1px solid var(--line)", borderRadius: 18 }}>
          <div className="empty">
            <div className="ei"><Compass /></div>
            <p>Page not found</p>
            <span>This address does not match any page. Check the link, or go back to the dashboard.</span>
            <div style={{ display: "flex", gap: 10, justifyContent: "center", marginTop: 18 }}>
              <button type="button" className="btn2" style={{ margin: 0 }} onClick={() => window.history.back()}><ArrowLeft /> Go back</button>
              <button type="button" className="btn" style={{ margin: 0 }} onClick={() => setLocation("/dashboard")}>Go to dashboard</button>
            </div>
          </div>
        </div>
        <p style={{ textAlign: "center", marginTop: 14, fontSize: 12, color: "var(--muted)" }}>Error 404</p>
      </div>
    </div>
  );
}
