import { useState, useEffect } from "react";
import { useLocation } from "wouter";
import { useGetCurrentUser } from "@workspace/api-client-react";
import { Loader2, Monitor, CheckCircle2, ShieldAlert, KeyRound, ArrowLeft } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

/**
 * Activate device — redesign (owner, 14/12/2026). Old page: activate-legacy.tsx.
 * Same logic: login redirect, code format XXXX-XXXX, GET /api/auth/device/verify-code, POST /api/auth/device/authorize,
 * same toasts and the same three states (enter code → approve or deny → done).
 * Look only: ARIONTRA logo and palette (was indigo), sentence case, a 3-step line.
 * Removed (commented out): "Requested By: Smart Terminal Simulator" — it was hard-coded text, not the real device.
 */

export default function Activate() {
  const [, setLocation] = useLocation();
  const { data: user, isLoading: isUserLoading } = useGetCurrentUser();
  const [code, setCode] = useState("");
  const [isVerifying, setIsVerifying] = useState(false);
  const [isValidCode, setIsValidCode] = useState(false);
  const [deviceStatus, setDeviceStatus] = useState<"pending" | "approved" | "denied" | "expired" | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);

  // Parse redirect if user is not logged in
  useEffect(() => {
    if (!isUserLoading && !user) {
      sessionStorage.setItem("auth_redirect", "/activate");
      toast.info("Please log in to authorize your device.");
      setLocation("/login");
    }
  }, [user, isUserLoading, setLocation]);

  const formatCode = (value: string) => {
    // Keep only alphanumeric uppercase
    const cleaned = value.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
    if (cleaned.length <= 4) {
      return cleaned;
    } else {
      return `${cleaned.slice(0, 4)}-${cleaned.slice(4, 8)}`;
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const formatted = formatCode(e.target.value);
    setCode(formatted);
  };

  const verifyCode = async () => {
    const cleanCode = code.replace("-", "");
    if (cleanCode.length !== 8) {
      toast.error("Please enter a valid 8-character activation code.");
      return;
    }

    setIsVerifying(true);
    try {
      const response = await fetch(`/api/auth/device/verify-code?user_code=${code}`);
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Failed to verify activation code.");
      }

      setDeviceStatus(data.status);
      setIsValidCode(true);
      toast.success("Code verified successfully!");
    } catch (err: any) {
      toast.error(err.message || "Invalid or expired device code.");
      setIsValidCode(false);
    } finally {
      setIsVerifying(false);
    }
  };

  const handleAuthorization = async (approve: boolean) => {
    setIsSubmitting(true);
    try {
      const response = await fetch("/api/auth/device/authorize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ user_code: code, approve }),
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Failed to authorize device.");
      }

      if (approve) {
        setSuccess(true);
        toast.success("Device authorized successfully!");
      } else {
        toast.info("Device request denied.");
        setLocation("/dashboard");
      }
    } catch (err: any) {
      toast.error(err.message || "Failed to authorize device.");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isUserLoading || !user) {
    return (
      <div className="ari-v2 actv">
        <Loader2 className="actv-spin" />
      </div>
    );
  }

  const step = success ? 3 : isValidCode ? 2 : 1;
  const steps = ["Enter code", "Approve", "Done"];

  return (
    <div className="ari-v2 actv">
      <div className="ari-pg v4 actv-in">
        <div className="actv-logo"><img src="/ariontra-logo.png" alt="ARIONTRA" /></div>

        <ol className="actv-steps" aria-label="Steps">
          {steps.map((t, i) => (
            <li key={t} className={cn(step === i + 1 && "on", step > i + 1 && "done")}>
              <span>{step > i + 1 ? <CheckCircle2 /> : i + 1}</span>{t}
            </li>
          ))}
        </ol>

        <div className="actv-card">
          {!isValidCode ? (
            <>
              <div className="actv-ic"><KeyRound /></div>
              {/* Was: "Activate Device" */}
              <h1>Activate a device</h1>
              <p className="actv-sub">Type the 8-character code shown on the device screen to sign it in to your account.</p>
              {/* Was: "USER ACTIVATION CODE" */}
              <label className="actv-lbl" htmlFor="actv-code">Activation code</label>
              <input
                id="actv-code"
                className="actv-code"
                type="text"
                placeholder="ABCD-EFGH"
                value={code}
                onChange={handleInputChange}
                onKeyDown={(e) => { if (e.key === "Enter" && code.replace("-", "").length === 8 && !isVerifying) verifyCode(); }}
                maxLength={9}
                autoComplete="off"
                autoFocus
              />
              <button type="button" className="btn actv-full" onClick={verifyCode} disabled={isVerifying || code.replace("-", "").length !== 8}>
                {isVerifying ? <><Loader2 className="actv-sp" /> Checking code...</> : "Verify code"}
              </button>
              <button type="button" className="btn2 actv-full" onClick={() => setLocation("/dashboard")}><ArrowLeft /> Back to dashboard</button>
            </>
          ) : success ? (
            <>
              <div className="actv-ic ok"><CheckCircle2 /></div>
              {/* Was: "Success!" */}
              <h1>Device approved</h1>
              <p className="actv-sub">The device is now signed in to your account. You can close this page.</p>
              <dl className="actv-dl">
                <div><dt>Signed in as</dt><dd>{user.username}</dd></div>
                <div><dt>Code</dt><dd className="mono">{code}</dd></div>
              </dl>
              <button type="button" className="btn actv-full" onClick={() => setLocation("/dashboard")}>Go to dashboard</button>
            </>
          ) : (
            <>
              <div className="actv-ic"><Monitor /></div>
              {/* Was: "Approve Device Authorization?" / "A device is requesting access to your TraclyTag account." */}
              <h1>Approve this device?</h1>
              <p className="actv-sub">A device is asking to sign in to your ARIONTRA account.</p>
              <dl className="actv-dl">
                {/* Hidden: hard-coded, not the real device. Was:
                <div><dt>Requested By:</dt><dd>Smart Terminal Simulator</dd></div> */}
                <div><dt>Code</dt><dd className="mono">{code}</dd></div>
                <div><dt>Your account</dt><dd>{user.username}{user.email ? ` (${user.email})` : ""}</dd></div>
              </dl>
              <div className="actv-warn">
                <ShieldAlert />
                <p>Approve only if the device screen shows exactly this code. The device gets full access to your account.</p>
              </div>
              <div className="actv-two">
                {/* Was: "Deny Request" / "Approve Access" */}
                <button type="button" className="btn2" onClick={() => handleAuthorization(false)} disabled={isSubmitting}>Deny</button>
                <button type="button" className="btn" onClick={() => handleAuthorization(true)} disabled={isSubmitting}>
                  {isSubmitting ? <><Loader2 className="actv-sp" /> Approving...</> : "Approve"}
                </button>
              </div>
            </>
          )}
        </div>
        <p className="actv-foot">ARIONTRA · Device sign-in</p>
      </div>
    </div>
  );
}
