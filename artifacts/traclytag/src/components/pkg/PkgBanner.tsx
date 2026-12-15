/**
 * Client screens page 2 (owner approved 15/12/2026): ONE package banner on the dashboard, the most important first:
 * package ended > codes stopped > QR pack full > package ends soon > QR pack 80%.
 * Reads only GET /api/pkg/my/package (the server decides who sees the pack banners). Shows nothing for Master /
 * Super Master, Legacy companies, or if the call fails, so the dashboard always works as before.
 */
import { useQuery } from "@tanstack/react-query";
import { customFetch, useGetCurrentUser } from "@workspace/api-client-react";
import { AlertTriangle, Lock, Clock, Gauge, MessageCircle } from "lucide-react";
import { Link } from "wouter";
import "./pkg-banner.css";

type Banner = { kind: string; daysLeft?: number | null; validTo?: string | null; pct?: number; codes?: number; packSize?: number };
type MyPackage = { legacy: boolean; banners?: Banner[] };

const ORDER = ["expired", "codes_stopped", "pack_full", "ending", "pack_80"];
const WHATSAPP = "https://wa.me/918320806645";
const dmy = (d?: string | null) => (d ? d.split("-").reverse().join("/") : "");
const n = (x?: number) => (x ?? 0).toLocaleString("en-IN");

export function PkgBanner() {
  const { data: user } = useGetCurrentUser();
  const isCompanyUser = !!user && !!user.companyId && user.role !== "master" && user.role !== "super_master";
  const { data } = useQuery<MyPackage>({
    queryKey: ["pkg", "/pkg/my/package", "banner"],
    queryFn: () => customFetch<MyPackage>("/api/pkg/my/package", { method: "GET" }),
    enabled: isCompanyUser,
    retry: false,
    staleTime: 60_000,
  });
  if (!isCompanyUser || !data || data.legacy || !data.banners?.length) return null;
  const b = [...data.banners].filter((x) => ORDER.includes(x.kind)).sort((a, c) => ORDER.indexOf(a.kind) - ORDER.indexOf(c.kind))[0];
  if (!b) return null;

  // Pack banners only reach users who may see billing, so the link is safe to show with them.
  const billing = <Link className="pkg-bnr-a" href="/settings/billing">See billing</Link>;
  const contact = <a className="pkg-bnr-a" href={WHATSAPP} target="_blank" rel="noreferrer"><MessageCircle aria-hidden="true" />Contact ARIONTRA</a>;
  switch (b.kind) {
    case "expired":
      return <Box tone="bad" icon={<Lock />} title={`Your package ended on ${dmy(b.validTo)}.`} text="You can sign in and see your data, but cannot make new codes until it is renewed." action={contact} />;
    case "codes_stopped":
      return <Box tone="bad" icon={<Lock />} title="New code generation is stopped." text="Please contact ARIONTRA. You can still sign in and see all your data." action={contact} />;
    case "pack_full":
      return <Box tone="wa" icon={<Gauge />} title={`${n(b.codes)} of ${n(b.packSize)} QR codes used this month (${b.pct}%).`} text="Codes above the pack are billed at the extra code rate." action={billing} />;
    case "ending":
      return <Box tone="wa" icon={<Clock />} title={`Your package ends on ${dmy(b.validTo)} (${b.daysLeft === 0 ? "today" : b.daysLeft === 1 ? "tomorrow" : `in ${b.daysLeft} days`}).`} text="Renew to keep making codes." action={<><Link className="pkg-bnr-a" href="/settings/package">Your package</Link>{contact}</>} />;
    default:
      return <Box tone="wa" icon={<Gauge />} title={`${n(b.codes)} of ${n(b.packSize)} QR codes used this month (${b.pct}%).`} text="Codes above the pack are billed at the extra code rate." action={billing} />;
  }
}

function Box({ tone, icon, title, text, action }: { tone: "bad" | "wa"; icon: React.ReactNode; title: string; text: string; action?: React.ReactNode }) {
  return (
    <div className={`pkg-bnr ${tone}`} role={tone === "bad" ? "alert" : "status"}>
      <span className="pkg-bnr-i" aria-hidden="true">{icon ?? <AlertTriangle />}</span>
      <div className="pkg-bnr-t"><b>{title}</b><span>{text}</span></div>
      {action}
    </div>
  );
}
