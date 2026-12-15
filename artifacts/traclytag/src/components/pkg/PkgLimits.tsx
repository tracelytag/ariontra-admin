/**
 * Client screens page 4 (owner approved 15/12/2026): package limits and the old modules a package keeps off,
 * for the Users, Products and Locations pages. Reads only GET /api/pkg/my/package.
 * Nothing shows (and nothing is blocked) for Master / Super Master, Legacy companies, a limit that is not set,
 * or if the call fails: those pages then work exactly as before.
 * Note: this blocks in the screens only; the old server does not check limits (see BACKEND-HANDOFF.md).
 */
import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { customFetch, useGetCurrentUser } from "@workspace/api-client-react";
import { Info } from "lucide-react";
import "./pkg-banner.css";

type LimitKey = "products" | "skus" | "users" | "plants";
type LimitUse = { limit: number | null; used: number; full: boolean };
type MyPackage = { legacy: boolean; limits?: Record<LimitKey, LimitUse>; blockedModules?: { module: string; why: string; text: string }[] };

export function usePkgLimits() {
  const { data: user } = useGetCurrentUser();
  const isCompanyUser = !!user?.companyId && user.role !== "master" && user.role !== "super_master";
  const { data } = useQuery<MyPackage>({
    queryKey: ["pkg", "/pkg/my/package", "limits"],
    queryFn: () => customFetch<MyPackage>("/api/pkg/my/package", { method: "GET" }),
    enabled: isCompanyUser, retry: false, staleTime: 30_000,
  });
  const active = isCompanyUser && !!data && !data.legacy && !!data.limits;
  const get = (k: LimitKey): LimitUse | null => (active && data!.limits![k] && data!.limits![k].limit !== null ? data!.limits![k] : null);
  /** Old module id -> why the package keeps it off (e.g. "Aggregation is not in your package"). */
  const blocked: Record<string, string> = active ? Object.fromEntries((data!.blockedModules ?? []).map((b) => [b.module, b.text])) : {};
  return { users: get("users"), products: get("products"), skus: get("skus"), plants: get("plants"), blocked };
}

/** "4 of 5 users used. You can add 1 more." — full: amber note with the reason. */
export function PkgLimitStrip({ use, one, many, extra, fullText }: { use: LimitUse | null; one: string; many: string; extra?: string; fullText?: string }) {
  if (!use || use.limit === null) return null;
  const left = Math.max(0, use.limit - use.used);
  const word = (x: number) => (x === 1 ? one : many);
  return (
    <div className={`pkg-strip${use.full ? " full" : ""}`} role={use.full ? "alert" : "status"}>
      <Info aria-hidden="true" />
      <span>
        <b>{use.used.toLocaleString("en-IN")} of {use.limit.toLocaleString("en-IN")} {word(use.limit)} used.</b>{" "}
        {use.full ? (fullText ?? `Your package allows ${use.limit.toLocaleString("en-IN")} ${word(use.limit)}. Everything you have keeps working; to add more, contact ARIONTRA.`)
          : `You can add ${left.toLocaleString("en-IN")} more.`}{extra ? ` ${extra}` : ""}
      </span>
      <Link href="/settings/package" className="pkg-strip-a">Your package</Link>
    </div>
  );
}
