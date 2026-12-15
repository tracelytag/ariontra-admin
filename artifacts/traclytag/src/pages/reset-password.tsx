import { useState, useEffect } from "react";
import { useLocation } from "wouter";
import {
  Lock, Eye, EyeOff, KeyRound, ShieldCheck,
  ArrowLeft, CheckCircle2, AlertCircle, Loader2,
  ArrowRight, Check, Mail, QrCode
} from "lucide-react";
import { toast } from "sonner";
import { useDevOptionsVisibility } from "@/hooks/use-dev-options-visibility";
import { RESET_SCENE_SVG } from "@/components/auth/authIllustrations";
import "./login-redesign.css";

export default function ResetPassword() {
  const [, setLocation] = useLocation();
  const { hideDevOptions } = useDevOptionsVisibility();

  const [token, setToken] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [identifier, setIdentifier] = useState(""); // security fix: the 6-digit code needs the username / email
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const tokenFromUrl = params.get("token");
    const codeFromUrl = params.get("code");
    if (tokenFromUrl) {
      setToken(tokenFromUrl);
    }
    if (codeFromUrl) {
      setOtpCode(codeFromUrl);
    }
    const idFromUrl = params.get("id");
    if (idFromUrl) {
      setIdentifier(idFromUrl);
    }
  }, []);

  const hasMinLength = newPassword.length >= 6;
  const hasMixedChars = /[0-9]/.test(newPassword) && /[a-zA-Z]/.test(newPassword);
  const passwordsMatch = newPassword.length > 0 && newPassword === confirmPassword;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!token && !otpCode) {
      setErrorMessage("Please provide a valid reset token or 6-digit confirmation code.");
      return;
    }
    if (!token && !identifier) {
      setErrorMessage("Open the link in the reset email, or use \"Forgot password\" on the sign-in page to enter the code.");
      return;
    }

    if (newPassword.length < 6) {
      setErrorMessage("Password must be at least 6 characters in length.");
      return;
    }

    if (newPassword !== confirmPassword) {
      setErrorMessage("Passwords do not match. Please re-enter.");
      return;
    }

    setIsSubmitting(true);

    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          token: token || undefined,
          otpCode: otpCode || undefined,
          identifier: identifier || undefined,
          newPassword,
        }),
      });

      const text = await res.text();
      let data: any = {};
      try { data = JSON.parse(text); } catch { data = { error: text || "Network error occurred" }; }

      if (!res.ok) {
        throw new Error(data.error || "Failed to reset password.");
      }

      setIsSuccess(true);
      toast.success("Password reset successfully! You can now log in.");
    } catch (err: any) {
      setErrorMessage(err.message || "An unexpected error occurred. Please try again.");
      toast.error(err.message || "Password reset failed");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="ari-login relative h-screen w-full flex flex-col overflow-y-auto overflow-x-hidden">
      <div className="ari-wrap">
        <div className="ari-box">
          {/* ---------- Form side ---------- */}
          <section className="ari-side">
            <button type="button" onClick={() => setLocation("/login")} className="ari-back">
              <ArrowLeft />
              Back to sign in
            </button>
            <div className="ari-col">
              <img
                src="/ariontra-logo.png"
                alt="ARIONTRA"
                className="ari-logo"
                onClick={() => setLocation("/login")}
                style={{ cursor: "pointer" }}
              />

              {isSuccess ? (
                <div key="success-screen" className="ari-done ari-enter">
                  <div className="ari-okc"><CheckCircle2 /></div>
                  <h1 className="ari-title">Password reset</h1>
                  <p className="ari-sub">
                    Your security credentials have been updated. You can now securely access the TracelyTag terminal.
                  </p>
                  <button type="button" onClick={() => setLocation("/login")} className="ari-btn">
                    <span>Go to sign in</span>
                    <ArrowRight className="arr" />
                  </button>
                </div>
              ) : (
                <div key="reset-form" className="ari-enter">
                  <span className="ari-pill"><KeyRound />Credential recovery</span>
                  <h1 className="ari-title">Set new password</h1>
                  <p className="ari-sub">Configure new authorization credentials for your account</p>

                  <form onSubmit={handleSubmit} className="ari-form">
                    {errorMessage && (
                      <div className="ari-alert bad" role="alert">
                        <span className="ari-ai">!</span>
                        <span>{errorMessage}</span>
                      </div>
                    )}

                    {/* Token / Code Input (if no token in URL) */}
                    {!token && (
                      <div className="ari-f">
                        <div className="ari-lbr">
                          <label className="ari-lb" htmlFor="ari-rp-code">Verification token or OTP code</label>
                          <span className="ari-lhint">Check your email</span>
                        </div>
                        <div className="ari-fl">
                          <span className="ari-ic"><Mail /></span>
                          <input
                            id="ari-rp-code"
                            type="text"
                            className="ari-mono"
                            autoComplete="one-time-code"
                            placeholder="e.g. 6-digit code or reset token"
                            value={otpCode}
                            onChange={(e) => setOtpCode(e.target.value)}
                            required
                          />
                        </div>
                      </div>
                    )}

                    {/* New Password */}
                    <div className="ari-f">
                      <label className="ari-lb" htmlFor="ari-rp-new">New password</label>
                      <div className="ari-fl has-act">
                        <span className="ari-ic"><Lock /></span>
                        <input
                          id="ari-rp-new"
                          type={showPassword ? "text" : "password"}
                          autoComplete="new-password"
                          placeholder="••••••••••••"
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          required
                          minLength={6}
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          className="ari-act"
                          title={showPassword ? "Hide password" : "Show password"}
                          aria-label={showPassword ? "Hide password" : "Show password"}
                        >
                          {showPassword ? <EyeOff /> : <Eye />}
                        </button>
                      </div>
                    </div>

                    {/* Confirm Password */}
                    <div className="ari-f">
                      <label className="ari-lb" htmlFor="ari-rp-confirm">Confirm new password</label>
                      <div className="ari-fl has-act">
                        <span className="ari-ic"><ShieldCheck /></span>
                        <input
                          id="ari-rp-confirm"
                          type={showConfirmPassword ? "text" : "password"}
                          autoComplete="new-password"
                          placeholder="••••••••••••"
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          required
                          minLength={6}
                        />
                        <button
                          type="button"
                          onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                          className="ari-act"
                          title={showConfirmPassword ? "Hide password" : "Show password"}
                          aria-label={showConfirmPassword ? "Hide password" : "Show password"}
                        >
                          {showConfirmPassword ? <EyeOff /> : <Eye />}
                        </button>
                      </div>
                    </div>

                    {/* Password Guidelines / Validation */}
                    <ul className="ari-rules" aria-live="polite">
                      <li className={hasMinLength ? "on" : ""}><i><Check /></i>At least 6 characters</li>
                      <li className={hasMixedChars ? "on" : ""}><i><Check /></i>Contains numbers and letters</li>
                      <li className={passwordsMatch ? "on" : ""}><i><Check /></i>Passwords match</li>
                    </ul>

                    {/* Submit Button */}
                    <button
                      type="submit"
                      disabled={isSubmitting || !hasMinLength || !passwordsMatch}
                      className="ari-btn"
                    >
                      {isSubmitting ? (
                        <>
                          <Loader2 className="ari-spin" />
                          Updating...
                        </>
                      ) : (
                        <>
                          <span>Reset password</span>
                          <ArrowRight className="arr" />
                        </>
                      )}
                    </button>
                  </form>
                </div>
              )}
            </div>
          </section>

          {/* ---------- Illustration panel (decorative) ---------- */}
          <aside className={`ari-art${isSuccess ? " ok" : ""}`} aria-hidden="true">
            <span className="ari-glow a" /><span className="ari-glow b" /><span className="ari-glow c" />
            <div className="ari-chips">
              {!hideDevOptions && (
                <>
                  <span className="ari-chip"><ShieldCheck />AES-256 ENCRYPTED</span>
                  <span className="ari-chip"><QrCode />GS1 COMPLIANT</span>
                </>
              )}
            </div>
            <div className="ari-scene">
              <svg className="scene-reset" viewBox="0 0 600 440" dangerouslySetInnerHTML={{ __html: RESET_SCENE_SVG }} />
            </div>
            <div className="ari-status">
              <span><i className="ari-dot" />GLOBAL SYSTEM STATUS: NOMINAL</span>
              <span>TZ: UTC+00:00</span>
            </div>
          </aside>
        </div>

        {/* Footer */}
        <footer className="ari-foot c">
          {/* Final QC: same footer as the login page (old brand). Was: "TracelyTag Industrial Security Panel • End-to-End Cryptographic Protection" */}
          <span><b>ARIONTRA</b> · © 2026 ARIONTRA Industrial Intelligence. Secured by AES-256.</span>
        </footer>
      </div>
    </div>
  );
}
