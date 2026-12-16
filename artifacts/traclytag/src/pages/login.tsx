import { useState, useEffect, useRef } from "react";
import { useLocation } from "wouter";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { motion, AnimatePresence } from "framer-motion";
import { useLogin, useRegister, getGetCurrentUserQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { 
  QrCode, Loader2, MapPin, Mail, Lock, User, Phone, 
  Building2, Globe, Fingerprint, Laptop, X, Check, 
  ExternalLink, RefreshCw, Terminal, TerminalSquare, ShieldAlert,
  Eye, EyeOff, KeyRound, Sparkles, CheckCircle2,
  ArrowRight, FileText, House, LocateFixed, ShieldCheck, Clock
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { useDevOptionsVisibility } from "@/hooks/use-dev-options-visibility";
import { SIGNIN_SCENE_SVG, SIGNUP_SCENE_SVG, OTP_SCENE_SVG } from "@/components/auth/authIllustrations";
import "./login-redesign.css";
import "./login-pkg.css";

import { emailError, gstinError, websiteError } from "@/lib/validators";

const PINCODE_RE = /^[1-9][0-9]{5}$/;
const MOBILE_RE = /^[6-9][0-9]{9}$/;
const GST_RE = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

const loginSchema = z.object({
  username: z.string().min(1, "Username or email is required"),
  password: z.string().min(1, "Password is required"),
  location: z
    .string()
    .trim()
    .optional()
    .refine((v) => !v || PINCODE_RE.test(v), "Enter a valid 6-digit pincode"),
});

const signUpSchema = z.object({
  fullName: z.string().trim().min(1, "Full name is required"),
  username: z.string().trim().min(1, "Username is required"),
  email: z.string().trim().email("Invalid email address").superRefine((v, ctx) => { const m = emailError(v); if (m) ctx.addIssue({ code: z.ZodIssueCode.custom, message: m }); }),
  password: z.string().min(6, "Password must be at least 6 characters"),
  phone: z.string().trim().regex(MOBILE_RE, "Enter a valid 10-digit mobile number"),
  companyName: z.string().trim().min(1, "Company name is required"),
  // GSTIN also checked for the state code and the check character (lib/validators.ts), so a typo is caught here.
  gstNumber: z.string().trim().toUpperCase().regex(GST_RE, "Enter a valid 15-character GST number").superRefine((v, ctx) => { const m = gstinError(v); if (m) ctx.addIssue({ code: z.ZodIssueCode.custom, message: m }); }),
  companyEmail: z.string().trim().email("Invalid company email").superRefine((v, ctx) => { const m = emailError(v); if (m) ctx.addIssue({ code: z.ZodIssueCode.custom, message: m }); }),
  companyAddress: z.string().trim().min(1, "Company address is required"),
  // Format check (owner, 16/12/2026): a real web address. Was: only "required".
  companyWebsiteUrl: z.string().trim().min(1, "Website URL is required").superRefine((v, ctx) => { const m = websiteError(v); if (m) ctx.addIssue({ code: z.ZodIssueCode.custom, message: m }); }),
  location: z.string().trim().regex(PINCODE_RE, "Enter a valid 6-digit pincode"),
});

// UI helpers for the redesigned auth form (presentation only)
const digitsOnly = (v: string) => v.replace(/\D/g, "");
const fieldCls = (fs: { error?: unknown; isTouched?: boolean; isDirty?: boolean }) =>
  `ari-f${fs.error ? " bad" : fs.isTouched && fs.isDirty ? " okv" : ""}`;

export default function Login() {
  const [, setLocation] = useLocation();
  const queryClient = useQueryClient();
  const loginMutation = useLogin();
  const registerMutation = useRegister();
  const { hideDevOptions, hideSsoOptions } = useDevOptionsVisibility();
  const [isFetchingLocation, setIsFetchingLocation] = useState(false);
  const [authMode, setAuthMode] = useState<"login" | "signup">("login");
  const [showPassword, setShowPassword] = useState(false);
  const [showSignUpPassword, setShowSignUpPassword] = useState(false);

  // --- Passkey States ---
  const [isPasskeySimulatorOpen, setIsPasskeySimulatorOpen] = useState(false);
  const [passkeyMode, setPasskeyMode] = useState<"login" | "register">("login");
  const [passkeyUsername, setPasskeyUsername] = useState("");
  const [passkeyOptions, setPasskeyOptions] = useState<any>(null);
  const [passkeyScanning, setPasskeyScanning] = useState(false);
  const [passkeySuccess, setPasskeySuccess] = useState(false);

  // --- Device Flow States ---
  const [isDeviceSimulatorOpen, setIsDeviceSimulatorOpen] = useState(false);
  const [deviceCode, setDeviceCode] = useState("");
  const [userCode, setUserCode] = useState("");
  const [verificationUri, setVerificationUri] = useState("");
  const [isDevicePolling, setIsDevicePolling] = useState(false);
  const [deviceLogs, setDeviceLogs] = useState<string[]>([]);
  const [deviceSuccess, setDeviceSuccess] = useState(false);
  const [deviceUser, setDeviceUser] = useState<any>(null);
  const terminalBottomRef = useRef<HTMLDivElement>(null);

  // --- Packages (client screens, owner 15/12/2026): package step at sign-up, request sent, sign-in blocked ---
  const [pkgOptions, setPkgOptions] = useState<{ id: number; key: string; name: string; mostChosen: boolean }[] | null>(null);
  const [pkgChoice, setPkgChoice] = useState<number | null>(null);
  const [requestSent, setRequestSent] = useState<null | { person: string; company: string; email: string; pkg: string }>(null);
  type SignUpWho = { person: string; company: string; email: string; extra?: { fullName?: string; gstin?: string; address?: string; website?: string } };
  const [requestFailed, setRequestFailed] = useState<null | SignUpWho>(null);
  const [pkgBusy, setPkgBusy] = useState(false);
  const [blockedState, setBlockedState] = useState<null | "pending" | "rejected" | "off">(null);

  // --- OTP States ---
  const [otpRequired, setOtpRequired] = useState(false);
  const [tempUserId, setTempUserId] = useState<number | null>(null);
  const [userEmail, setUserEmail] = useState("");
  const [simulatedOtp, setSimulatedOtp] = useState("");
  const [enteredOtp, setEnteredOtp] = useState("");
  const [isVerifyingOtp, setIsVerifyingOtp] = useState(false);
  const [timer, setTimer] = useState(300);

  // --- Forgot / Reset Password States ---
  const [isForgotPasswordOpen, setIsForgotPasswordOpen] = useState(false);
  const [forgotPasswordStep, setForgotPasswordStep] = useState<"request" | "verify">("request");
  const [resetIdentifier, setResetIdentifier] = useState("");
  const [isSendingReset, setIsSendingReset] = useState(false);
  const [forgotPasswordError, setForgotPasswordError] = useState<string | null>(null);
  const [forgotPasswordSuccess, setForgotPasswordSuccess] = useState<string | null>(null);
  const [resetMaskedEmail, setResetMaskedEmail] = useState("");
  const [resetOtpCode, setResetOtpCode] = useState("");
  const [resetNewPassword, setResetNewPassword] = useState("");
  const [resetConfirmPassword, setResetConfirmPassword] = useState("");
  const [showResetNewPassword, setShowResetNewPassword] = useState(false);
  const [isSubmittingReset, setIsSubmittingReset] = useState(false);

  const handleRequestPasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetIdentifier.trim()) {
      setForgotPasswordError("Please enter your email or username");
      return;
    }
    setIsSendingReset(true);
    setForgotPasswordError(null);
    setForgotPasswordSuccess(null);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier: resetIdentifier.trim() }),
      });
      const text = await res.text();
      let data: any = {};
      try { data = JSON.parse(text); } catch { data = { error: text || "Network error occurred" }; }
      if (!res.ok) {
        throw new Error(data.error || "Failed to process request");
      }
      setResetMaskedEmail(data.email || "");
      setForgotPasswordSuccess(data.message || "Reset instructions sent to your email.");
      setForgotPasswordStep("verify");
      toast.success(data.message || "Reset instructions sent!");
    } catch (err: any) {
      setForgotPasswordError(err.message || "Failed to send reset instructions");
      toast.error(err.message || "Error sending reset email");
    } finally {
      setIsSendingReset(false);
    }
  };

  const handleResetPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetOtpCode.trim()) {
      setForgotPasswordError("Please enter the 6-digit confirmation code from your email.");
      return;
    }
    if (resetNewPassword.length < 6) {
      setForgotPasswordError("Password must be at least 6 characters.");
      return;
    }
    if (resetNewPassword !== resetConfirmPassword) {
      setForgotPasswordError("Passwords do not match.");
      return;
    }
    setIsSubmittingReset(true);
    setForgotPasswordError(null);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          otpCode: resetOtpCode.trim(),
          identifier: resetIdentifier.trim(), // security fix: the code works only with the username / email it was sent for
          newPassword: resetNewPassword,
        }),
      });
      const text = await res.text();
      let data: any = {};
      try { data = JSON.parse(text); } catch { data = { error: text || "Network error occurred" }; }
      if (!res.ok) {
        throw new Error(data.error || "Failed to update password");
      }
      toast.success("Password reset successfully! You can now log in.");
      setIsForgotPasswordOpen(false);
      setForgotPasswordStep("request");
      loginForm.setValue("password", "");
      if (resetIdentifier) {
        loginForm.setValue("username", resetIdentifier);
      }
    } catch (err: any) {
      setForgotPasswordError(err.message || "Failed to reset password");
      toast.error(err.message || "Failed to reset password");
    } finally {
      setIsSubmittingReset(false);
    }
  };

  // --- SMTP Test States ---
  const [showSmtpTest, setShowSmtpTest] = useState(false);
  const [smtpPassword, setSmtpPassword] = useState("");
  const [smtpRecipient, setSmtpRecipient] = useState("");
  const [isSendingSmtpTest, setIsSendingSmtpTest] = useState(false);
  const [smtpError, setSmtpError] = useState<string | null>(null);
  const [smtpSuccess, setSmtpSuccess] = useState<string | null>(null);

  const handleSendSmtpTest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!smtpPassword || !smtpRecipient) {
      toast.error("Please fill in both fields");
      return;
    }
    setIsSendingSmtpTest(true);
    setSmtpError(null);
    setSmtpSuccess(null);
    try {
      const res = await fetch("/api/auth/send-test-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: smtpPassword, recipient: smtpRecipient })
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to send test email");
      }
      setSmtpSuccess(data.message || "Test email sent successfully!");
      toast.success("Test email sent successfully!");
    } catch (err: any) {
      setSmtpError(err.message || "An unknown error occurred");
      toast.error("Failed to send SMTP test email");
    } finally {
      setIsSendingSmtpTest(false);
    }
  };

  useEffect(() => {
    if (!otpRequired || timer <= 0) return;
    const interval = setInterval(() => {
      setTimer((t) => t - 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [otpRequired, timer]);

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m}:${s < 10 ? "0" : ""}${s}`;
  };

  const maskEmail = (email: string) => {
    if (!email) return "";
    const [name, domain] = email.split("@");
    if (name.length <= 3) return `${name[0]}***@${domain}`;
    return `${name.slice(0, 3)}***@${domain}`;
  };

  // Decorative only: mirror the OTP timer and typed digits in the illustration.
  const otpSceneRef = useRef<SVGSVGElement>(null);
  useEffect(() => {
    const svg = otpSceneRef.current;
    if (!svg) return;
    const left = Math.min(Math.max(timer, 0), 300) / 300;
    for (let i = 1; i <= 6; i++) {
      svg.querySelector(`.sc${i}`)?.classList.toggle("on", !!enteredOtp[i - 1]);
    }
    svg.querySelector(".ari-otp-prog")?.setAttribute("width", (138 * left).toFixed(1));
    const ring = svg.querySelector<SVGCircleElement>(".ari-otp-ring");
    if (ring) ring.style.strokeDashoffset = (106.8 * (1 - left)).toFixed(2);
    const time = svg.querySelector(".ari-otp-time");
    if (time) time.textContent = formatTime(Math.max(timer, 0));
  }, [timer, enteredOtp, otpRequired]);

  const handleOtpChange = (val: string, index: number) => {
    if (val && !/^[0-9]$/.test(val)) return;
    
    let newOtp = enteredOtp.split("");
    newOtp[index] = val;
    const updated = newOtp.join("").slice(0, 6);
    setEnteredOtp(updated);

    if (val && index < 5) {
      const nextInput = document.getElementById(`otp-${index + 1}`);
      nextInput?.focus();
    }
  };

  const handleOtpKeyDown = (e: React.KeyboardEvent<HTMLInputElement>, index: number) => {
    if (e.key === "Backspace" && !enteredOtp[index] && index > 0) {
      const prevInput = document.getElementById(`otp-${index - 1}`);
      prevInput?.focus();
    }
  };

  const handleOtpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (enteredOtp.length < 6) return;

    setIsVerifyingOtp(true);
    try {
      const response = await fetch("/api/auth/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ otp: enteredOtp }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Failed to verify OTP");
      }

      // toast.success("OTP verified successfully!"); queryClient.invalidateQueries(...); handleRedirect();  (now in finishSignIn)
      const lv = loginForm.getValues();
      await finishSignIn({ username: lv.username.trim(), password: lv.password }, "OTP verified successfully!");
    } catch (err: any) {
      toast.error(err.message || "Incorrect OTP code. Please try again.");
    } finally {
      setIsVerifyingOtp(false);
    }
  };

  const handleResendOtp = () => {
    const values = loginForm.getValues();
    onLoginSubmit(values);
  };


  const loginForm = useForm<z.infer<typeof loginSchema>>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      username: "",
      password: "",
      location: "",
    },
  });

  const signUpForm = useForm<z.infer<typeof signUpSchema>>({
    resolver: zodResolver(signUpSchema),
    defaultValues: {
      fullName: "",
      username: "",
      email: "",
      password: "",
      phone: "",
      companyName: "",
      gstNumber: "",
      companyEmail: "",
      companyAddress: "",
      companyWebsiteUrl: "",
      location: "",
    },
  });

  // Autoscroll terminal logs
  useEffect(() => {
    if (terminalBottomRef.current) {
      terminalBottomRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [deviceLogs]);

  // Clean up polling interval on unmount
  useEffect(() => {
    return () => {
      const pollInterval = (window as any).devicePollInterval;
      if (pollInterval) clearInterval(pollInterval);
    };
  }, []);

  // Packages: the list shown at sign-up (names only; prices are never shown). No packages offered = sign-up as before.
  useEffect(() => {
    if (authMode !== "signup" || pkgOptions) return;
    fetch("/api/pkg/public/signup-packages")
      .then((r) => (r.ok ? r.json() : []))
      .then((list: { id: number; key: string; name: string; mostChosen: boolean }[]) => {
        setPkgOptions(Array.isArray(list) ? list : []);
        setPkgChoice((Array.isArray(list) && (list.find((x) => x.mostChosen) ?? list[0])?.id) || null);
      })
      .catch(() => setPkgOptions([]));
  }, [authMode, pkgOptions]);

  /** Sign-up details the old register does not store; sent with the package request (owner 15/12/2026). */
  const signUpExtra = (v: Partial<z.infer<typeof signUpSchema>>) => ({
    fullName: v.fullName?.trim() || undefined, gstin: v.gstNumber?.trim().toUpperCase() || undefined,
    address: v.companyAddress?.trim() || undefined, website: v.companyWebsiteUrl?.trim() || undefined,
  });

  /** After any sign-up (form or passkey): send the package request, then show "Request sent". */
  const finishSignUp = async (who: SignUpWho) => {
    if (!pkgOptions?.length || !pkgChoice) {
      // Security fix (owner 15/12/2026): every sign-up now waits for approval, so show "Request sent" here too.
      // (was: toast "Account & Company registered successfully" + sign straight in)
      setRequestSent({ person: who.person, company: who.company, email: who.email, pkg: "" });
      document.querySelector(".ari-login")?.scrollTo({ top: 0 });
      queryClient.removeQueries({ queryKey: getGetCurrentUserQueryKey() });
      return;
    }
    setPkgBusy(true);
    try {
      const r = await fetch("/api/pkg/my/request", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ templateId: pkgChoice, ...(who.extra ?? {}) }) });
      if (!r.ok) throw new Error((await r.json().catch(() => ({})))?.error || "Request not sent");
      setRequestFailed(null);
      setRequestSent({ person: who.person, company: who.company, email: who.email, pkg: pkgOptions.find((x) => x.id === pkgChoice)?.name ?? "" });
      document.querySelector(".ari-login")?.scrollTo({ top: 0 });
      queryClient.removeQueries({ queryKey: getGetCurrentUserQueryKey() });
    } catch {
      setRequestFailed(who);
    } finally {
      setPkgBusy(false);
    }
  };

  /** After any sign-in: go in only when the session really works; otherwise say why (request under review, not approved, switched off). */
  const finishSignIn = async (creds: { username: string; password: string } | null, okMessage: string) => {
    const me = await fetch("/api/auth/me", { credentials: "include" }).catch(() => null);
    if (me?.ok) {
      setBlockedState(null);
      toast.success(okMessage);
      queryClient.invalidateQueries({ queryKey: getGetCurrentUserQueryKey() });
      handleRedirect();
      return;
    }
    let state: "pending" | "rejected" | "off" = "off";
    if (creds?.username && creds.password) {
      try {
        const st = await (await fetch("/api/pkg/public/signin-status", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(creds) })).json();
        if (st?.state === "pending" || st?.state === "rejected") state = st.state;
      } catch { /* keep "off" */ }
    }
    setOtpRequired(false);
    setBlockedState(state);
  };

  const handleRedirect = () => {
    const redirect = sessionStorage.getItem("auth_redirect");
    if (redirect) {
      sessionStorage.removeItem("auth_redirect");
      setLocation(redirect);
    } else {
      setLocation("/dashboard");
    }
  };

  const fetchLocationAutomatically = (formType: "login" | "signUp") => {
    if (!navigator.geolocation) {
      toast.error("Geolocation is not supported by your browser");
      return;
    }

    setIsFetchingLocation(true);
    toast.info("Fetching your location...");

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const { latitude, longitude } = position.coords;
        try {
          const controller = new AbortController();
          const timeoutId = setTimeout(() => controller.abort(), 6000);

          const response = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}`,
            { signal: controller.signal, headers: { "User-Agent": "TraclyTag-App" } }
          );

          clearTimeout(timeoutId);

          if (!response.ok) throw new Error("Geocoding failed");

          const data = await response.json();
          const pincode = digitsOnly(String(data?.address?.postcode || "")).slice(0, 6);

          if (PINCODE_RE.test(pincode)) {
            if (formType === "login") {
              loginForm.setValue("location", pincode, { shouldValidate: true });
            } else {
              signUpForm.setValue("location", pincode, { shouldValidate: true });
            }
            toast.success("Pincode auto-fetched successfully");
          } else {
            toast.error("Could not detect a pincode. Please enter it manually.");
          }
        } catch (err) {
          toast.error("Could not detect a pincode. Please enter it manually.");
        } finally {
          setIsFetchingLocation(false);
        }
      },
      (error) => {
        setIsFetchingLocation(false);
        switch (error.code) {
          case error.PERMISSION_DENIED:
            toast.error("Location permission denied. Please enter manually.");
            break;
          case error.POSITION_UNAVAILABLE:
            toast.error("Location information unavailable. Please enter manually.");
            break;
          case error.TIMEOUT:
            toast.error("Location request timed out. Please enter manually.");
            break;
          default:
            toast.error("Failed to fetch location automatically.");
        }
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  function onLoginSubmit(values: z.infer<typeof loginSchema>) {
    const loginData = {
      username: values.username.trim(),
      password: values.password,
    };
    loginMutation.mutate({ data: loginData }, {
      onSuccess: (data: any) => {
        if (data?.otpRequired) {
          setOtpRequired(true);
          setTempUserId(data.userId);
          setUserEmail(data.email);
          setSimulatedOtp(data.otpCode ?? "");
          setTimer(300);
          // Phase S / S7: the server no longer sends the OTP back; show the simulated code only if it does.
          toast.info(data.otpCode ? `OTP sent! (Simulated: ${data.otpCode})` : "OTP sent to your email.");
          return;
        }
        if (values.location) {
          localStorage.setItem("traclytag_login_location", values.location);
        } else {
          localStorage.removeItem("traclytag_login_location");
        }
        // toast.success("Logged in successfully"); queryClient.invalidateQueries(...); handleRedirect();  (now in finishSignIn)
        void finishSignIn(loginData, "Logged in successfully");
      },
      onError: (error: any) => {
        toast.error(error?.data?.error || "Invalid username/email or password");
      }
    });
  }

  function onSignUpSubmit(values: z.infer<typeof signUpSchema>) {
    const signUpData = {
      username: values.username.trim(),
      email: values.email.trim(),
      password: values.password,
      phone: values.phone.trim(),
      companyName: values.companyName.trim(),
      companyEmail: values.companyEmail.trim(),
      companyWebsiteUrl: values.companyWebsiteUrl.trim(),
      // NOTE: fullName, gstNumber, companyAddress are collected by the UI but are
      // not part of the current register API (RegisterBody). Saving them needs a
      // separate, approved backend change.
    };
    registerMutation.mutate({ data: signUpData }, {
      onSuccess: () => {
        if (values.location) {
          localStorage.setItem("traclytag_login_location", values.location);
        } else {
          localStorage.removeItem("traclytag_login_location");
        }
        // toast.success(...); queryClient.invalidateQueries(...); handleRedirect();  (now in finishSignUp: package request first)
        void finishSignUp({ person: values.fullName.trim() || values.username.trim(), company: values.companyName.trim(), email: values.email.trim(),
          extra: { fullName: values.fullName.trim(), gstin: values.gstNumber.trim().toUpperCase(), address: values.companyAddress.trim(), website: values.companyWebsiteUrl.trim() } });
      },
      onError: (error: any) => {
        toast.error(error?.data?.error || "Registration failed. Username may already exist.");
      }
    });
  }



  // --- Passkey Actions ---
  const handlePasskeyLogin = async (username: string) => {
    if (!username) {
      toast.error("Please enter your username to sign in with passkey.");
      return;
    }

    try {
      const optionsRes = await fetch("/api/auth/passkey/login-options", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username }),
      });
      const options = await optionsRes.json();
      if (!optionsRes.ok) throw new Error(options.error || "Failed to get passkey options");

      try {
        if (!navigator.credentials || !navigator.credentials.get) {
          throw new Error("WebAuthn not supported");
        }
        
        const challengeBuffer = Uint8Array.from(atob(options.challenge.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
        const allowCreds = options.allowCredentials.map((c: any) => ({
          id: Uint8Array.from(atob(c.id.replace(/-/g, "+").replace(/_/g, "/")), x => x.charCodeAt(0)),
          type: "public-key"
        }));

        const assertion = await navigator.credentials.get({
          publicKey: {
            challenge: challengeBuffer,
            allowCredentials: allowCreds,
            timeout: options.timeout,
            rpId: options.rpId,
          }
        }) as PublicKeyCredential;

        if (assertion) {
          const response = assertion.response as AuthenticatorAssertionResponse;
          const loginVerifyBody = {
            loginResponse: {
              id: assertion.id,
              rawId: assertion.id,
              response: {
                clientDataJSON: btoa(String.fromCharCode(...new Uint8Array(response.clientDataJSON))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, ""),
                authenticatorData: btoa(String.fromCharCode(...new Uint8Array(response.authenticatorData))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, ""),
                signature: btoa(String.fromCharCode(...new Uint8Array(response.signature))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, ""),
              },
              type: "public-key"
            },
            username,
            isSimulated: false
          };

          const verifyRes = await fetch("/api/auth/passkey/login-verify", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(loginVerifyBody)
          });
          const verifyData = await verifyRes.json();
          if (!verifyRes.ok) throw new Error(verifyData.error || "Passkey validation failed");

          // toast.success(...); queryClient.invalidateQueries(...); handleRedirect();  (now in finishSignIn)
          void finishSignIn(null, "Passkey login successful!");
          return;
        }
      } catch (webauthnErr: any) {
        console.warn("Native WebAuthn failed, falling back to simulator:", webauthnErr);
        setPasskeyOptions(options);
        setPasskeyUsername(username);
        setPasskeyMode("login");
        setPasskeySuccess(false);
        setIsPasskeySimulatorOpen(true);
      }
    } catch (err: any) {
      toast.error(err.message || "Passkey login failed");
    }
  };

  const handlePasskeyRegister = async (values: any) => {
    try {
      const optionsRes = await fetch("/api/auth/passkey/register-options", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: values.username }),
      });
      const options = await optionsRes.json();
      if (!optionsRes.ok) throw new Error(options.error || "Failed to get registration options");

      try {
        if (!navigator.credentials || !navigator.credentials.create) {
          throw new Error("WebAuthn not supported");
        }

        const challengeBuffer = Uint8Array.from(atob(options.challenge.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
        const userBuffer = Uint8Array.from(atob(options.user.id), c => c.charCodeAt(0));

        const credential = await navigator.credentials.create({
          publicKey: {
            challenge: challengeBuffer,
            rp: options.rp,
            user: {
              id: userBuffer,
              name: options.user.name,
              displayName: options.user.displayName,
            },
            pubKeyCredParams: options.pubKeyCredParams,
            timeout: options.timeout,
            attestation: options.attestation
          }
        }) as PublicKeyCredential;

        if (credential) {
          const response = credential.response as AuthenticatorAttestationResponse;
          const regVerifyBody = {
            registrationResponse: {
              id: credential.id,
              rawId: credential.id,
              response: {
                clientDataJSON: btoa(String.fromCharCode(...new Uint8Array(response.clientDataJSON))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, ""),
                attestationObject: btoa(String.fromCharCode(...new Uint8Array(response.attestationObject))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "")
              },
              type: "public-key"
            },
            userData: values,
            isSimulated: false
          };

          const verifyRes = await fetch("/api/auth/passkey/register-verify", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(regVerifyBody),
          });
          const verifyData = await verifyRes.json();
          if (!verifyRes.ok) throw new Error(verifyData.error || "Passkey registration failed");

          // toast.success(...); queryClient.invalidateQueries(...); handleRedirect();  (now in finishSignUp)
          void finishSignUp({ person: (values as { fullName?: string }).fullName?.trim() || values.username, company: values.companyName, email: values.email, extra: signUpExtra(values) });
          return;
        }
      } catch (webauthnErr) {
        console.warn("Native WebAuthn registration failed, falling back to simulator:", webauthnErr);
        setPasskeyOptions(options);
        setPasskeyUsername(values.username);
        setPasskeyMode("register");
        setPasskeySuccess(false);
        setIsPasskeySimulatorOpen(true);
      }
    } catch (err: any) {
      toast.error(err.message || "Passkey registration failed");
    }
  };

  const executeSimulatedPasskey = async () => {
    setPasskeyScanning(true);
    
    // Simulate biometric scan delay
    setTimeout(async () => {
      try {
        const mockCredId = `mock_cred_${Math.random().toString(36).substring(2, 10)}`;
        
        if (passkeyMode === "register") {
          const values = signUpForm.getValues();
          const regBody = {
            registrationResponse: {
              id: mockCredId,
              rawId: mockCredId,
              response: {},
              type: "public-key"
            },
            userData: {
              username: values.username,
              email: values.email,
              companyName: values.companyName,
              companyEmail: values.companyEmail,
              companyWebsiteUrl: values.companyWebsiteUrl,
            },
            isSimulated: true
          };

          const res = await fetch("/api/auth/passkey/register-verify", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(regBody),
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || "Registration verification failed");

          setPasskeySuccess(true);
          setTimeout(() => {
            setIsPasskeySimulatorOpen(false);
            void finishSignUp({ person: (values as { fullName?: string }).fullName?.trim() || values.username, company: values.companyName, email: values.email, extra: signUpExtra(values) });
          }, 1000);
        } else {
          const loginBody = {
            loginResponse: {
              id: passkeyOptions.allowCredentials[0]?.id || "mock_cred_default",
              rawId: passkeyOptions.allowCredentials[0]?.id || "mock_cred_default",
              response: {},
              type: "public-key"
            },
            username: passkeyUsername,
            isSimulated: true
          };

          const res = await fetch("/api/auth/passkey/login-verify", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(loginBody),
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || "Login verification failed");

          setPasskeySuccess(true);
          setTimeout(() => {
            setIsPasskeySimulatorOpen(false);
            void finishSignIn(null, "Authenticated successfully using Biometric Passkey Simulator!");
          }, 1000);
        }
      } catch (err: any) {
        toast.error(err.message || "Biometric authentication failed");
      } finally {
        setPasskeyScanning(false);
      }
    }, 1800);
  };

  // --- Device Simulator Actions ---
  const addDeviceLog = (msg: string) => {
    const time = new Date().toLocaleTimeString();
    setDeviceLogs(prev => [...prev, `[${time}] ${msg}`]);
  };

  const startDeviceFlow = async () => {
    // Clear old poll intervals
    const existingInterval = (window as any).devicePollInterval;
    if (existingInterval) clearInterval(existingInterval);

    setDeviceLogs([]);
    setDeviceSuccess(false);
    setDeviceUser(null);
    addDeviceLog("Initializing OAuth 2.0 Device Flow...");

    try {
      const res = await fetch("/api/auth/device/code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ client_id: "traclytag_terminal" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to initialize device code");

      setDeviceCode(data.device_code);
      setUserCode(data.user_code);
      setVerificationUri(data.verification_uri);
      setIsDevicePolling(true);

      addDeviceLog("Device authorization request registered.");
      addDeviceLog(`User Code generated: ${data.user_code}`);
      addDeviceLog(`Link: ${data.verification_uri}`);
      addDeviceLog("Polling backend status at interval = 3s...");

      let attempts = 0;
      const intervalId = setInterval(async () => {
        attempts++;
        if (attempts > 100) {
          clearInterval(intervalId);
          setIsDevicePolling(false);
          addDeviceLog("ERROR: Code expired. Request timeout.");
          return;
        }

        try {
          const pollRes = await fetch("/api/auth/device/token", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ device_code: data.device_code }),
          });
          const pollData = await pollRes.json();

          if (pollRes.ok && pollData.status === "success") {
            clearInterval(intervalId);
            setIsDevicePolling(false);
            setDeviceSuccess(true);
            setDeviceUser(pollData.user);
            addDeviceLog("STATUS: APPROVED!");
            addDeviceLog(`Authorized under account: ${pollData.user.username}`);
            addDeviceLog("Establishing encrypted session token...");
            addDeviceLog("Syncing active tag buffer...");
            addDeviceLog("SUCCESS: Terminal linked successfully.");
            toast.success("Device linked successfully!");
            return;
          }

          if (pollData.error === "authorization_pending") {
            addDeviceLog("STATUS: AUTHORIZATION_PENDING...");
          } else if (pollData.error === "expired_token") {
            clearInterval(intervalId);
            setIsDevicePolling(false);
            addDeviceLog("STATUS: EXPIRED_TOKEN");
          } else if (pollData.error === "access_denied") {
            clearInterval(intervalId);
            setIsDevicePolling(false);
            addDeviceLog("STATUS: ACCESS_DENIED");
          }
        } catch (e) {
          addDeviceLog("Polling error, retrying...");
        }
      }, 3000);

      (window as any).devicePollInterval = intervalId;

    } catch (err: any) {
      addDeviceLog(`ERROR: ${err.message}`);
      toast.error(err.message || "Failed to start device flow");
    }
  };

  // Animation variants
  const containerVariants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: { staggerChildren: 0.08 }
    }
  };

  const itemVariants = {
    hidden: { y: 25, opacity: 0 },
    visible: { y: 0, opacity: 1, transition: { type: "spring" as const, stiffness: 100 } }
  };

  return (
    <div className={`ari-login relative h-screen w-full flex flex-col overflow-y-auto overflow-x-hidden`}>
      <div className="ari-wrap">
        <div className={`ari-box${authMode === "signup" && !otpRequired ? " wide" : ""}${otpRequired ? " otp" : ""}`}>
          {/* ---------- Form side ---------- */}
          <section className="ari-side">
            {!hideDevOptions && (
              <button
                type="button"
                onClick={() => {
                  setIsDeviceSimulatorOpen(true);
                  startDeviceFlow();
                }}
                className="ari-devsim"
              >
                <Laptop className="h-3.5 w-3.5" />
                Device Sim
              </button>
            )}
            <div className="ari-col">
              <img src="/ariontra-logo.png" alt="ARIONTRA" className="ari-logo" />
              {(otpRequired || authMode === "signup") && !requestSent && (
                <>
                  <h1 className="ari-title">{otpRequired ? "Security Code" : "Company Registration"}</h1>
                  <p className="ari-sub">
                    {otpRequired
                      ? `Enter the verification code sent to ${maskEmail(userEmail)}`
                      : "Register your account and company details to get started. (All details are mandatory)"}
                  </p>
                </>
              )}

              {otpRequired ? (
                <div className="ari-form">
                    <div className="ari-otp ari-enter">
                      <div className="ari-otp-head">
                        <span className="ari-badge"><Lock /></span>
                        <h2>Enter verification code</h2>
                        <p className="ari-hint">
                          We sent a 6-digit OTP code to <b>{maskEmail(userEmail)}</b>. It will expire in 5 minutes.
                        </p>
                      </div>

                      <form onSubmit={handleOtpSubmit} className="ari-otp-form">
                        <div className="ari-cells">
                          {Array.from({ length: 6 }).map((_, idx) => (
                            <input
                              key={idx}
                              id={`otp-${idx}`}
                              type="text"
                              inputMode="numeric"
                              autoComplete={idx === 0 ? "one-time-code" : "off"}
                              aria-label={`Digit ${idx + 1}`}
                              autoFocus={idx === 0}
                              maxLength={1}
                              value={enteredOtp[idx] || ""}
                              onChange={(e) => handleOtpChange(e.target.value, idx)}
                              onKeyDown={(e) => handleOtpKeyDown(e, idx)}
                              className={`ari-cell${enteredOtp[idx] ? " on" : ""}`}
                            />
                          ))}
                        </div>

                        <div className="ari-meta">
                          <span className={`ari-exp${timer <= 0 ? " out" : ""}`}>
                            <Clock />
                            Expires in: <b>{formatTime(Math.max(timer, 0))}</b>
                          </span>
                          <button
                            type="button"
                            onClick={handleResendOtp}
                            disabled={timer > 0 || isVerifyingOtp}
                            className="ari-link sm ari-resend"
                          >
                            <RefreshCw />
                            Resend code
                          </button>
                        </div>

                        <div className="ari-btns">
                          <button
                            type="submit"
                            disabled={isVerifyingOtp || enteredOtp.length < 6}
                            className="ari-btn"
                          >
                            {isVerifyingOtp ? <Loader2 className="ari-spin" /> : (<><span>Verify and sign in</span><ArrowRight className="arr" /></>)}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setOtpRequired(false);
                              setEnteredOtp("");
                            }}
                            className="ari-btn-o"
                          >
                            Cancel
                          </button>
                        </div>
                      </form>
                    </div>
                </div>
              ) : authMode === "login" ? (
                <Form {...loginForm}>
                  <form key="signin" onSubmit={loginForm.handleSubmit(onLoginSubmit)} className="ari-form ari-enter" noValidate>
                    {blockedState ? (
                      <div className={`ari-pk-note ${blockedState === "pending" ? "wa" : "bad"}`} role="alert">
                        <b>{blockedState === "pending" ? "Your company request is under review." : blockedState === "rejected" ? "Your company request was not approved." : "Your account is switched off."}</b>
                        <span>{blockedState === "pending" ? "We will email you when it is approved. Usually within 1 working day." : blockedState === "rejected" ? "The reason is in the email we sent you. Questions? WhatsApp +91 83208 06645." : "Please contact your company Admin."}</span>
                      </div>
                    ) : null}
                    <FormField
                      control={loginForm.control}
                      name="username"
                      render={({ field, fieldState }) => (
                        <FormItem className={fieldCls(fieldState)}>
                          <FormLabel className="ari-lb">Email or username</FormLabel>
                          <div className="ari-fl">
                            <span className="ari-ic"><User /></span>
                            <FormControl>
                              <Input autoFocus autoComplete="username" placeholder="sys_admin_01 or admin@ariontra.com" {...field} />
                            </FormControl>
                          </div>
                          <FormMessage className="ari-err" />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={loginForm.control}
                      name="password"
                      render={({ field, fieldState }) => (
                        <FormItem className={fieldCls(fieldState)}>
                          <div className="ari-lbr">
                            <FormLabel className="ari-lb">Password</FormLabel>
                            <button
                              type="button"
                              onClick={() => {
                                setIsForgotPasswordOpen(true);
                                setForgotPasswordStep("request");
                                setForgotPasswordError(null);
                                setForgotPasswordSuccess(null);
                                const currentUsername = loginForm.getValues("username");
                                if (currentUsername) setResetIdentifier(currentUsername);
                              }}
                              className="ari-link sm"
                            >
                              Forgot password?
                            </button>
                          </div>
                          <div className="ari-fl has-act">
                            <span className="ari-ic"><Lock /></span>
                            <FormControl>
                              <Input type={showPassword ? "text" : "password"} autoComplete="current-password" placeholder="••••••••••••" {...field} />
                            </FormControl>
                            <button
                              type="button"
                              onClick={() => setShowPassword((prev) => !prev)}
                              className="ari-act"
                              title={showPassword ? "Hide password" : "Show password"}
                              aria-label={showPassword ? "Hide password" : "Show password"}
                            >
                              {showPassword ? <EyeOff /> : <Eye />}
                            </button>
                          </div>
                          <FormMessage className="ari-err" />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={loginForm.control}
                      name="location"
                      render={({ field, fieldState }) => (
                        <FormItem className={fieldCls(fieldState)}>
                          <FormLabel className="ari-lb">Location <span className="opt">(optional)</span></FormLabel>
                          <div className="ari-fl has-act">
                            <span className="ari-ic"><MapPin /></span>
                            <FormControl>
                              <Input inputMode="numeric" maxLength={6} placeholder="6-digit pincode" {...field} onChange={(e) => field.onChange(digitsOnly(e.target.value))} />
                            </FormControl>
                            <button
                              type="button"
                              onClick={() => fetchLocationAutomatically("login")}
                              disabled={isFetchingLocation}
                              title="Fetch Location Automatically"
                              aria-label="Fetch Location Automatically"
                              className="ari-act"
                            >
                              {isFetchingLocation ? <Loader2 className="ari-spin" /> : <LocateFixed />}
                            </button>
                          </div>
                          <FormMessage className="ari-err" />
                        </FormItem>
                      )}
                    />

                    <button type="submit" className="ari-btn" style={{ marginTop: 6 }} disabled={loginMutation.isPending}>
                      {loginMutation.isPending ? <Loader2 className="ari-spin" /> : (<><span>Sign in</span><ArrowRight className="arr" /></>)}
                    </button>
                    {!hideDevOptions && (
                      <button
                        type="button"
                        onClick={() => handlePasskeyLogin(loginForm.getValues("username"))}
                        className="ari-btn-o"
                      >
                        <Fingerprint />
                        <span>Sign In with Passkey</span>
                      </button>
                    )}
                    <div className="ari-alt">
                      Need access?{" "}
                      <button type="button" onClick={() => setAuthMode("signup")} className="ari-link">Create account</button>
                    </div>
                  </form>
                </Form>
              ) : (
                requestSent ? (
                  <div className="ari-pk-sent ari-enter">
                    <span className="ari-pk-ok"><Check /></span>
                    <h1 className="ari-title">Request sent</h1>
                    <p className="ari-sub">Thanks, {requestSent.person}. {requestSent.company} is waiting for approval. We will email <b>{requestSent.email}</b> as soon as your account is ready.</p>
                    <ol className="ari-pk-steps">
                      <li className="done"><i><Check /></i><div><b>Request received</b><span>{requestSent.pkg ? `Asked for ${requestSent.pkg}` : "We will agree the package with you"}</span></div></li>
                      <li><i>2</i><div><b>ARIONTRA confirms package and price</b><span>Usually within 1 working day</span></div></li>
                      <li><i>3</i><div><b>Account opens</b><span>You get an email and can sign in</span></div></li>
                    </ol>
                    <p className="ari-pk-help">Questions? WhatsApp +91 83208 06645 · info@ariontra.com</p>
                    <button type="button" className="ari-btn-o" onClick={() => { setRequestSent(null); setAuthMode("login"); }}>Back to sign in</button>
                  </div>
                ) : (
                <Form {...signUpForm}>
                  <form key="signup" onSubmit={signUpForm.handleSubmit(onSignUpSubmit)} className="ari-form ari-enter" noValidate>
                    <div className="ari-sec"><span className="ari-stp">1</span>User details</div>
                    <div className="ari-g2">
                      <FormField control={signUpForm.control} name="fullName" render={({ field, fieldState }) => (
                        <FormItem className={fieldCls(fieldState)}>
                          <FormLabel className="ari-lb">Your full name</FormLabel>
                          <div className="ari-fl"><span className="ari-ic"><User /></span>
                            <FormControl><Input autoFocus autoComplete="name" placeholder="Enter full name" {...field} /></FormControl>
                          </div>
                          <FormMessage className="ari-err" />
                        </FormItem>
                      )} />
                      <FormField control={signUpForm.control} name="email" render={({ field, fieldState }) => (
                        <FormItem className={fieldCls(fieldState)}>
                          <FormLabel className="ari-lb">Your email address</FormLabel>
                          <div className="ari-fl"><span className="ari-ic"><Mail /></span>
                            <FormControl><Input type="email" autoComplete="email" placeholder="user@corp.com" {...field} /></FormControl>
                          </div>
                          <FormMessage className="ari-err" />
                        </FormItem>
                      )} />
                      <FormField control={signUpForm.control} name="username" render={({ field, fieldState }) => (
                        <FormItem className={fieldCls(fieldState)}>
                          <FormLabel className="ari-lb">Username</FormLabel>
                          <div className="ari-fl"><span className="ari-ic"><User /></span>
                            <FormControl><Input autoComplete="username" placeholder="Choose a unique username" {...field} /></FormControl>
                          </div>
                          <FormMessage className="ari-err" />
                        </FormItem>
                      )} />
                      <FormField control={signUpForm.control} name="password" render={({ field, fieldState }) => (
                        <FormItem className={fieldCls(fieldState)}>
                          <FormLabel className="ari-lb">Password</FormLabel>
                          <div className="ari-fl has-act"><span className="ari-ic"><Lock /></span>
                            <FormControl><Input type={showSignUpPassword ? "text" : "password"} autoComplete="new-password" placeholder="Minimum 6 characters" {...field} /></FormControl>
                            <button
                              type="button"
                              onClick={() => setShowSignUpPassword((prev) => !prev)}
                              className="ari-act"
                              title={showSignUpPassword ? "Hide password" : "Show password"}
                              aria-label={showSignUpPassword ? "Hide password" : "Show password"}
                            >
                              {showSignUpPassword ? <EyeOff /> : <Eye />}
                            </button>
                          </div>
                          <FormMessage className="ari-err" />
                        </FormItem>
                      )} />
                    </div>

                    <div className="ari-sec"><span className="ari-stp">2</span>Company details</div>
                    <div className="ari-g2">
                      <FormField control={signUpForm.control} name="companyName" render={({ field, fieldState }) => (
                        <FormItem className={fieldCls(fieldState)}>
                          <FormLabel className="ari-lb">Company full name</FormLabel>
                          <div className="ari-fl"><span className="ari-ic"><Building2 /></span>
                            <FormControl><Input autoComplete="organization" placeholder="Acme Corporation Pvt. Ltd." {...field} /></FormControl>
                          </div>
                          <FormMessage className="ari-err" />
                        </FormItem>
                      )} />
                      <FormField control={signUpForm.control} name="gstNumber" render={({ field, fieldState }) => (
                        <FormItem className={fieldCls(fieldState)}>
                          <FormLabel className="ari-lb">GST number</FormLabel>
                          <div className="ari-fl"><span className="ari-ic"><FileText /></span>
                            <FormControl><Input className="ari-num" maxLength={15} placeholder="27AAACA1234F1ZA" {...field} onChange={(e) => field.onChange(e.target.value.toUpperCase().replace(/\s/g, ""))} /></FormControl>
                          </div>
                          <FormMessage className="ari-err" />
                        </FormItem>
                      )} />
                      <FormField control={signUpForm.control} name="companyEmail" render={({ field, fieldState }) => (
                        <FormItem className={fieldCls(fieldState)}>
                          <FormLabel className="ari-lb">Company email address</FormLabel>
                          <div className="ari-fl"><span className="ari-ic"><Mail /></span>
                            <FormControl><Input type="email" placeholder="info@corp.com" {...field} /></FormControl>
                          </div>
                          <FormMessage className="ari-err" />
                        </FormItem>
                      )} />
                      <FormField control={signUpForm.control} name="phone" render={({ field, fieldState }) => (
                        <FormItem className={fieldCls(fieldState)}>
                          <FormLabel className="ari-lb">Contact person mobile number</FormLabel>
                          <div className="ari-fl pre"><span className="ari-px">+91</span>
                            <FormControl><Input type="tel" inputMode="numeric" maxLength={10} className="ari-num" autoComplete="tel-national" placeholder="98765 43210" {...field} onChange={(e) => field.onChange(digitsOnly(e.target.value))} /></FormControl>
                          </div>
                          <FormMessage className="ari-err" />
                        </FormItem>
                      )} />
                      <FormField control={signUpForm.control} name="companyAddress" render={({ field, fieldState }) => (
                        <FormItem className={`${fieldCls(fieldState)} full`}>
                          <FormLabel className="ari-lb">Company address</FormLabel>
                          <div className="ari-fl ta"><span className="ari-ic"><House /></span>
                            <FormControl><textarea rows={2} autoComplete="street-address" placeholder="Building, street, area, city, state" {...field} /></FormControl>
                          </div>
                          <FormMessage className="ari-err" />
                        </FormItem>
                      )} />
                      <FormField control={signUpForm.control} name="location" render={({ field, fieldState }) => (
                        <FormItem className={fieldCls(fieldState)}>
                          <FormLabel className="ari-lb">Location</FormLabel>
                          <div className="ari-fl has-act"><span className="ari-ic"><MapPin /></span>
                            <FormControl><Input inputMode="numeric" maxLength={6} autoComplete="postal-code" placeholder="6-digit pincode" {...field} onChange={(e) => field.onChange(digitsOnly(e.target.value))} /></FormControl>
                            <button
                              type="button"
                              onClick={() => fetchLocationAutomatically("signUp")}
                              disabled={isFetchingLocation}
                              title="Fetch Location Automatically"
                              aria-label="Fetch Location Automatically"
                              className="ari-act"
                            >
                              {isFetchingLocation ? <Loader2 className="ari-spin" /> : <LocateFixed />}
                            </button>
                          </div>
                          <FormMessage className="ari-err" />
                        </FormItem>
                      )} />
                      <FormField control={signUpForm.control} name="companyWebsiteUrl" render={({ field, fieldState }) => (
                        <FormItem className={fieldCls(fieldState)}>
                          <FormLabel className="ari-lb">Website URL</FormLabel>
                          <div className="ari-fl"><span className="ari-ic"><Globe /></span>
                            <FormControl><Input type="url" autoComplete="url" placeholder="https://www.company.com" {...field} /></FormControl>
                          </div>
                          <FormMessage className="ari-err" />
                        </FormItem>
                      )} />
                    </div>

                    {pkgOptions && pkgOptions.length > 0 ? (
                      <>
                        <div className="ari-sec"><span className="ari-stp">3</span>Package</div>
                        <p className="ari-pk-dsc">Pick the package that fits you best. We confirm the final package and price with you before your account opens.</p>
                        <div className="ari-pk-cards" role="radiogroup" aria-label="Package">
                          {pkgOptions.map((p) => (
                            <button key={p.id} type="button" role="radio" aria-checked={pkgChoice === p.id} className={`ari-pk-card${pkgChoice === p.id ? " on" : ""}`} onClick={() => setPkgChoice(p.id)}>
                              <span className="rd" />
                              {p.mostChosen ? <span className="tag">Most chosen</span> : null}
                              <b>{p.name}</b>
                            </button>
                          ))}
                        </div>
                      </>
                    ) : null}
                    {requestFailed ? (
                      <div className="ari-pk-note bad" role="alert">
                        <b>Your company is registered, but the package request did not go through.</b>
                        <span>Please try again. If it keeps failing, WhatsApp +91 83208 06645.</span>
                        <button type="button" className="ari-btn-o" disabled={pkgBusy} onClick={() => void finishSignUp(requestFailed)}>{pkgBusy ? <Loader2 className="ari-spin" /> : "Try again"}</button>
                      </div>
                    ) : null}

                    <div className="ari-row2">
                      <button type="submit" className="ari-btn" disabled={registerMutation.isPending || pkgBusy || !!requestFailed}>
                        {registerMutation.isPending || pkgBusy ? <Loader2 className="ari-spin" /> : (<><span>{pkgOptions && pkgOptions.length > 0 ? "Send request" : "Register company"}</span><ArrowRight className="arr" /></>)}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const values = signUpForm.getValues();
                          if (!values.username || !values.email || !values.companyName) {
                            toast.error("Please fill in Username, Email, and Company Name to register with a Passkey.");
                            return;
                          }
                          handlePasskeyRegister(values);
                        }}
                        className="ari-btn-o"
                      >
                        <Fingerprint />
                        <span>Use Passkey</span>
                      </button>
                    </div>
                    <div className="ari-alt">
                      Already registered?{" "}
                      <button type="button" onClick={() => setAuthMode("login")} className="ari-link">Sign in</button>
                    </div>
                  </form>
                </Form>
                )
              )}

              {!hideDevOptions && (
                <div className="ari-dev">
                    {/* Demo Credentials Footer */}
                    <motion.div 
                      variants={itemVariants}
                      className="bg-slate-50 dark:bg-slate-950 text-[9px] text-slate-500 dark:text-slate-400 flex flex-col items-start gap-1 p-2 rounded-lg border border-slate-200 dark:border-slate-850 mt-1.5"
                    >
                      <div className="font-semibold text-slate-700 dark:text-slate-300">Demo credentials:</div>
                      <div className="grid grid-cols-1 gap-x-3 gap-y-1 w-full text-[9px] font-mono">
                        {/* Local demo only; with the SUPERMASTER_EMAILS setting the Super Masters are the authorized emails (owner, 16/12/2026) */}
                        <div>Supermaster: <code className="bg-slate-200 dark:bg-slate-900 px-1 rounded text-slate-800 dark:text-white font-medium">supermaster</code> / <code className="bg-slate-200 dark:bg-slate-900 px-1 rounded text-slate-600 dark:text-slate-300">super123</code></div>
                        {/* "master" role removed (owner, 16/12/2026): <div>Master: <code className="bg-slate-200 dark:bg-slate-900 px-1 rounded text-slate-800 dark:text-white font-medium">master</code> / <code className="bg-slate-200 dark:bg-slate-900 px-1 rounded text-slate-600 dark:text-slate-300">master123</code></div> */}
                        <div>Admin: <code className="bg-slate-200 dark:bg-slate-900 px-1 rounded text-slate-800 dark:text-white font-medium">demo_admin</code> / <code className="bg-slate-200 dark:bg-slate-900 px-1 rounded text-slate-600 dark:text-slate-300">admin123</code></div>
                        <div>Manager: <code className="bg-slate-200 dark:bg-slate-900 px-1 rounded text-slate-800 dark:text-white font-medium">demo_manager</code> / <code className="bg-slate-200 dark:bg-slate-900 px-1 rounded text-slate-600 dark:text-slate-300">manager123</code></div>
                        <div>Operator: <code className="bg-slate-200 dark:bg-slate-900 px-1 rounded text-slate-800 dark:text-white font-medium">demo_op</code> / <code className="bg-slate-200 dark:bg-slate-900 px-1 rounded text-slate-600 dark:text-slate-300">op123</code></div>
                      </div>
                    </motion.div>

                    <div className="mt-1.5 text-center">
                      <button
                        type="button"
                        onClick={() => {
                          setShowSmtpTest(!showSmtpTest);
                          setSmtpError(null);
                          setSmtpSuccess(null);
                        }}
                        className="text-[10px] font-semibold text-[#2563EB] hover:underline"
                      >
                        {showSmtpTest ? "Close SMTP Test Console" : "SMTP Connection Issues? Test SMTP"}
                      </button>
                    </div>

                    <AnimatePresence>
                      {showSmtpTest && (
                        <motion.form 
                          onSubmit={handleSendSmtpTest}
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: "auto" }}
                          exit={{ opacity: 0, height: 0 }}
                          className="bg-slate-50 dark:bg-slate-950 p-4 border border-slate-200 dark:border-slate-850 rounded-lg mt-3 space-y-3 flex flex-col text-left overflow-hidden"
                        >
                          <div className="text-xs font-bold text-slate-700 dark:text-slate-300">SMTP connection test</div>
                          
                          <div className="space-y-1">
                            <label className="text-[9px] font-bold text-slate-500 uppercase">Super Master password</label>
                            <Input
                              type="password"
                              placeholder="Enter supermaster password"
                              value={smtpPassword}
                              onChange={(e) => setSmtpPassword(e.target.value)}
                              className="bg-white dark:bg-slate-900 text-xs py-1.5 h-8 border border-slate-200 dark:border-slate-850 rounded focus-visible:border-[#2563EB] focus-visible:ring-0"
                            />
                          </div>

                          <div className="space-y-1">
                            <label className="text-[9px] font-bold text-slate-500 uppercase">Test recipient email</label>
                            <Input
                              type="email"
                              placeholder="recipient@example.com"
                              value={smtpRecipient}
                              onChange={(e) => setSmtpRecipient(e.target.value)}
                              className="bg-white dark:bg-slate-900 text-xs py-1.5 h-8 border border-slate-200 dark:border-slate-850 rounded focus-visible:border-[#2563EB] focus-visible:ring-0"
                            />
                          </div>

                          {smtpError && (
                            <div className="p-2 text-[10px] bg-red-50 text-red-700 border border-red-105 rounded leading-normal max-h-24 overflow-y-auto font-mono">
                              ⚠️ {smtpError}
                            </div>
                          )}

                          {smtpSuccess && (
                            <div className="p-2 text-[10px] bg-emerald-50 text-emerald-700 border border-emerald-105 rounded leading-normal font-mono">
                              ✅ {smtpSuccess}
                            </div>
                          )}

                          <Button
                            type="submit"
                            disabled={isSendingSmtpTest}
                            className="w-full bg-[#2563EB] hover:bg-blue-600 text-white font-semibold text-[11px] h-8 rounded mt-1 flex items-center justify-center gap-1.5"
                          >
                            {isSendingSmtpTest ? (
                              <>
                                <Loader2 className="h-3 w-3 animate-spin" />
                                Sending...
                              </>
                            ) : (
                              "Send Test Email"
                            )}
                          </Button>
                        </motion.form>
                      )}
                    </AnimatePresence>
                </div>
              )}
            </div>
          </section>

          {/* ---------- Illustration panel (decorative) ---------- */}
          <aside className="ari-art" aria-hidden="true">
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
              <svg className="scene1" viewBox="30 24 546 372" dangerouslySetInnerHTML={{ __html: SIGNIN_SCENE_SVG }} />
              <svg className="scene2" viewBox="0 -64 600 548" dangerouslySetInnerHTML={{ __html: SIGNUP_SCENE_SVG }} />
              <svg ref={otpSceneRef} className="scene3" viewBox="30 24 546 372" dangerouslySetInnerHTML={{ __html: OTP_SCENE_SVG }} />
            </div>
            <div className="ari-status">
              <span><i className="ari-dot" />GLOBAL SYSTEM STATUS: NOMINAL</span>
              <span>TZ: UTC+00:00</span>
            </div>
          </aside>
        </div>

        <footer className="ari-foot">
          <span><b>ARIONTRA</b> · © 2026 ARIONTRA Industrial Intelligence. Secured by AES-256.</span>
          <nav>
            <a href="#">Security protocol</a>
            <a href="#">Privacy policy</a>
            <a href="#">System status</a>
          </nav>
        </footer>
      </div>






      {/* --- Passkey Biometric Authenticator Simulator --- */}
      <AnimatePresence>
        {isPasskeySimulatorOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-card text-card-foreground border border-border rounded-3xl w-full max-w-sm shadow-2xl p-6 overflow-hidden text-center"
            >
              <div className="flex justify-between items-center mb-2">
                <span className="text-xs font-semibold text-muted-foreground uppercase tracking-widest">Biometric Passkey Authenticator</span>
                <Button variant="ghost" size="icon" onClick={() => setIsPasskeySimulatorOpen(false)} className="rounded-full h-7 w-7 hover:bg-muted">
                  <X className="h-3.5 w-3.5" />
                </Button>
              </div>

              <div className="py-8 space-y-6">
                <div className="relative mx-auto w-24 h-24 flex items-center justify-center">
                  {/* Fingerprint glow pulses */}
                  <div className="absolute inset-0 bg-indigo-500/10 rounded-full animate-ping" style={{ animationDuration: "3s" }} />
                  <div className="absolute w-20 h-20 bg-indigo-500/20 rounded-full animate-pulse" />

                  <div className={`z-10 w-16 h-16 rounded-full flex items-center justify-center transition-colors duration-300 ${passkeySuccess ? "bg-green-500 text-white animate-bounce" : "bg-indigo-600 text-white"}`}>
                    {passkeyScanning ? (
                      <Loader2 className="h-8 w-8 animate-spin" />
                    ) : passkeySuccess ? (
                      <Check className="h-8 w-8" />
                    ) : (
                      <Fingerprint className="h-9 w-9" />
                    )}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <h3 className="font-bold text-lg text-foreground">
                    {passkeyScanning ? "Scanning Fingerprint..." : passkeySuccess ? "Authentication Successful!" : "Passkey Verification"}
                  </h3>
                  <p className="text-xs text-muted-foreground max-w-xs mx-auto">
                    {passkeyMode === "register" 
                      ? `Link new credentials for "${passkeyUsername}" to this device.` 
                      : `Approve credential request for user "${passkeyUsername}".`}
                  </p>
                </div>

                <div className="text-[10px] text-muted-foreground font-mono bg-muted p-2.5 rounded-xl border max-w-xs mx-auto text-left space-y-1">
                  <div>RP: <span className="text-foreground">TraclyTag ({passkeyOptions?.rpId || passkeyOptions?.rp?.id || "localhost"})</span></div>
                  <div>Challenge ID: <span className="text-foreground text-[8px] font-mono">{passkeyOptions?.challenge?.slice(0, 16)}...</span></div>
                </div>
              </div>

              <div className="flex gap-2">
                <Button variant="outline" onClick={() => setIsPasskeySimulatorOpen(false)} className="rounded-full w-full h-11 font-medium">
                  Cancel
                </Button>
                <Button
                  onClick={executeSimulatedPasskey}
                  disabled={passkeyScanning || passkeySuccess}
                  className="rounded-full w-full h-11 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold shadow-md shadow-indigo-600/15"
                >
                  Verify Biometrics
                </Button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* --- Device Flow Terminal Simulator (Sidebar Drawer) --- */}
      <AnimatePresence>
        {isDeviceSimulatorOpen && (
          <div className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-xs">
            {/* Click outside backdrop to close */}
            <div className="absolute inset-0" onClick={() => setIsDeviceSimulatorOpen(false)} />
            
            <motion.div
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 220 }}
              className="relative z-10 w-full max-w-lg bg-zinc-950 border-l border-zinc-800 text-zinc-300 flex flex-col h-full shadow-2xl"
            >
              {/* Terminal Header */}
              <div className="p-4 border-b border-zinc-800 flex justify-between items-center bg-zinc-900">
                <div className="flex items-center gap-2">
                  <div className="flex gap-1.5">
                    <span className="w-3 h-3 rounded-full bg-red-500/80 block" />
                    <span className="w-3 h-3 rounded-full bg-yellow-500/80 block" />
                    <span className="w-3 h-3 rounded-full bg-green-500/80 block" />
                  </div>
                  <span className="font-mono text-xs font-bold text-zinc-400 ml-2 flex items-center gap-1.5">
                    <TerminalSquare className="h-3.5 w-3.5 text-indigo-500" />
                    traclytag-cli@operator-terminal
                  </span>
                </div>
                <Button 
                  variant="ghost" 
                  size="icon" 
                  onClick={() => setIsDeviceSimulatorOpen(false)} 
                  className="rounded-full h-7 w-7 text-zinc-400 hover:text-white hover:bg-zinc-800 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>

              {/* Terminal Shell Body */}
              <div className="flex-1 overflow-y-auto p-5 font-mono text-[11px] leading-relaxed space-y-4">
                {/* Console Log outputs */}
                <div className="space-y-1 bg-black/40 p-3 rounded-xl border border-zinc-900 max-h-[180px] overflow-y-auto scrollbar-thin scrollbar-thumb-zinc-800">
                  {deviceLogs.map((log, idx) => (
                    <div key={idx} className={log.includes("ERROR") ? "text-red-400" : log.includes("SUCCESS") || log.includes("APPROVED") ? "text-emerald-400" : log.includes("User Code") ? "text-indigo-400 font-bold" : "text-zinc-500"}>
                      {log}
                    </div>
                  ))}
                  <div ref={terminalBottomRef} />
                </div>

                {!deviceSuccess ? (
                  <div className="border border-zinc-800 bg-zinc-900/40 p-5 rounded-2xl space-y-4 text-center">
                    <span className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest block">Authorization Required</span>
                    
                    <div className="flex flex-col items-center gap-3">
                      {/* Monospace user activation code */}
                      {userCode ? (
                        <div className="bg-black/80 text-indigo-400 text-3xl font-extrabold px-6 py-3 rounded-xl border border-indigo-500/30 tracking-widest shadow-inner select-all">
                          {userCode}
                        </div>
                      ) : (
                        <Loader2 className="h-7 w-7 animate-spin text-zinc-600" />
                      )}

                      <div className="text-xs text-zinc-400 max-w-xs leading-normal">
                        To register this device, enter the code above at the link below:
                        <a 
                          href="/activate" 
                          target="_blank" 
                          rel="noopener noreferrer" 
                          className="mt-1.5 text-indigo-400 hover:text-indigo-300 font-medium flex items-center justify-center gap-1 hover:underline"
                        >
                          /activate <ExternalLink className="h-3 w-3" />
                        </a>
                      </div>
                    </div>

                    <div className="relative flex items-center py-2">
                      <div className="flex-grow border-t border-zinc-800"></div>
                      <span className="flex-shrink mx-3 text-[8px] text-zinc-500 uppercase tracking-widest font-bold">Scanning QR Code</span>
                      <div className="flex-grow border-t border-zinc-800"></div>
                    </div>

                    {/* QR Code mockup */}
                    <div className="relative bg-white p-3 rounded-xl w-32 h-32 mx-auto border border-zinc-700 flex items-center justify-center group overflow-hidden">
                      <div className="absolute inset-0 bg-indigo-500/10 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                        <div className="h-1 bg-indigo-500 w-full animate-pulse" />
                      </div>
                      <QrCode className="h-28 w-28 text-black" />
                    </div>

                    {isDevicePolling && (
                      <div className="flex items-center justify-center gap-2 text-xs text-zinc-500">
                        <RefreshCw className="h-3 w-3 animate-spin text-indigo-500" />
                        <span>Awaiting browser authorization...</span>
                      </div>
                    )}
                  </div>
                ) : (
                  /* Success Terminal Screen */
                  <motion.div
                    initial={{ opacity: 0, scale: 0.98 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="border border-emerald-500/20 bg-emerald-950/15 p-5 rounded-2xl space-y-4"
                  >
                    <div className="flex items-center gap-2 text-emerald-400 text-sm font-semibold">
                      <Check className="h-4.5 w-4.5 bg-emerald-500/20 rounded-full p-0.5" />
                      <span>Operator Console Online</span>
                    </div>

                    <div className="text-zinc-400 text-xs leading-relaxed space-y-2">
                      <p>Hardware ID: <code className="bg-black/60 px-1 rounded text-zinc-200">tt-oper-0x4f82a</code></p>
                      <p>Linked User: <code className="bg-black/60 px-1 rounded text-zinc-200">{deviceUser?.username}</code></p>
                      <p>Organization: <code className="bg-black/60 px-1 rounded text-zinc-200">{deviceUser?.companyName || "N/A"}</code></p>
                    </div>

                    <div className="border border-zinc-800 bg-black/60 p-3 rounded-xl font-mono text-[9px] text-zinc-500 space-y-1">
                      <div className="text-emerald-400 font-bold mb-1">--- SIMULATED CLI OUTPUT ---</div>
                      <div>$ traclytag sync --verbose</div>
                      <div>[OK] Found 3 un-synchronized code batches.</div>
                      <div>[OK] Batch ID #104: Synced 50 codes (DataMatrix).</div>
                      <div>[OK] Batch ID #105: Synced 12 codes (DataMatrix).</div>
                      <div>[OK] Buffer synchronization completed successfully.</div>
                      <div className="text-emerald-500 animate-pulse mt-1">OPERATOR MODE: ACTIVE — STANDBY FOR CODING COMMANDS...</div>
                    </div>
                  </motion.div>
                )}
              </div>

              {/* Terminal Footer */}
              <div className="p-4 border-t border-zinc-800 bg-zinc-900 flex justify-between items-center text-xs">
                <span className="text-zinc-500">Status: {deviceSuccess ? "Linked" : isDevicePolling ? "Polling" : "Offline"}</span>
                <div className="flex gap-2">
                  <Button 
                    variant="outline" 
                    onClick={() => {
                      setIsDeviceSimulatorOpen(false);
                      // Clear poll interval
                      const existingInterval = (window as any).devicePollInterval;
                      if (existingInterval) clearInterval(existingInterval);
                      setIsDevicePolling(false);
                    }} 
                    className="border-zinc-800 text-zinc-400 hover:text-white hover:bg-zinc-800 rounded-full h-8 px-4 text-[10px]"
                  >
                    Close Terminal
                  </Button>
                  <Button
                    onClick={startDeviceFlow}
                    className="bg-indigo-600 hover:bg-indigo-700 text-white rounded-full h-8 px-4 text-[10px] font-semibold"
                  >
                    Restart Flow
                  </Button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Forgot / Reset Password Modal */}
      <AnimatePresence>
        {isForgotPasswordOpen && (
          <div className="ari-ovl">
            <motion.div
              initial={{ opacity: 0, scale: 0.97, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 10 }}
              transition={{ duration: 0.2 }}
              className="ari-dlg"
              role="dialog"
              aria-modal="true"
              aria-labelledby="ari-fp-title"
            >
              <div className="ari-dh">
                <span className="ari-kt"><KeyRound /></span>
                <div>
                  <h3 id="ari-fp-title">Password recovery</h3>
                  <p>ARIONTRA account security</p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsForgotPasswordOpen(false)}
                  className="ari-x"
                  aria-label="Close"
                >
                  <X />
                </button>
              </div>
              <div className="ari-prog2" aria-hidden="true">
                <i className="on" /><i className={forgotPasswordStep === "verify" ? "on" : ""} />
              </div>

              {forgotPasswordError && (
                <div className="ari-alert bad" role="alert">
                  <span className="ari-ai">!</span>
                  <span>{forgotPasswordError}</span>
                </div>
              )}

              {forgotPasswordStep === "request" ? (
                <form onSubmit={handleRequestPasswordReset} className="ari-dform">
                  <p className="ari-dtext">
                    Enter the username or email address associated with your account. We will send you recovery instructions and a secure authorization code.
                  </p>

                  <div className="ari-f">
                    <label className="ari-lb" htmlFor="ari-fp-id">Email or username</label>
                    <div className="ari-fl">
                      <span className="ari-ic"><User /></span>
                      <input
                        id="ari-fp-id"
                        type="text"
                        placeholder="e.g. supermaster or admin@company.com"
                        value={resetIdentifier}
                        onChange={(e) => setResetIdentifier(e.target.value)}
                        autoComplete="username"
                        required
                        autoFocus
                      />
                    </div>
                  </div>

                  <div className="ari-dbtns">
                    <button type="button" onClick={() => setIsForgotPasswordOpen(false)} className="ari-btn-o">
                      Cancel
                    </button>
                    <button type="submit" disabled={isSendingReset} className="ari-btn">
                      {isSendingReset ? (
                        <>
                          <Loader2 className="ari-spin" />
                          Dispatching...
                        </>
                      ) : (
                        <>
                          <Mail className="lead" />
                          <span>Send instructions</span>
                        </>
                      )}
                    </button>
                  </div>
                </form>
              ) : (
                <form onSubmit={handleResetPasswordSubmit} className="ari-dform">
                  <div className="ari-alert ok">
                    <span className="ari-ai"><Check /></span>
                    <span>
                      Reset instructions sent{resetMaskedEmail ? ` to ${resetMaskedEmail}` : ""}.
                      {" "}You can reset directly below using your 6-digit code or click the email link.
                    </span>
                  </div>

                  <div className="ari-f">
                    <label className="ari-lb" htmlFor="ari-fp-code">6-digit confirmation code</label>
                    <div className="ari-fl">
                      <input
                        id="ari-fp-code"
                        type="text"
                        className="ari-code"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        placeholder="e.g. 583921"
                        value={resetOtpCode}
                        onChange={(e) => setResetOtpCode(e.target.value)}
                        required
                        maxLength={6}
                      />
                    </div>
                  </div>

                  <div className="ari-f">
                    <label className="ari-lb" htmlFor="ari-fp-new">New password</label>
                    <div className="ari-fl has-act">
                      <span className="ari-ic"><Lock /></span>
                      <input
                        id="ari-fp-new"
                        type={showResetNewPassword ? "text" : "password"}
                        placeholder="••••••••••••"
                        value={resetNewPassword}
                        onChange={(e) => setResetNewPassword(e.target.value)}
                        autoComplete="new-password"
                        required
                        minLength={6}
                      />
                      <button
                        type="button"
                        onClick={() => setShowResetNewPassword(!showResetNewPassword)}
                        className="ari-act"
                        title={showResetNewPassword ? "Hide password" : "Show password"}
                        aria-label={showResetNewPassword ? "Hide password" : "Show password"}
                      >
                        {showResetNewPassword ? <EyeOff /> : <Eye />}
                      </button>
                    </div>
                  </div>

                  <div className="ari-f">
                    <label className="ari-lb" htmlFor="ari-fp-confirm">Confirm new password</label>
                    <div className="ari-fl">
                      <span className="ari-ic"><ShieldCheck /></span>
                      <input
                        id="ari-fp-confirm"
                        type={showResetNewPassword ? "text" : "password"}
                        placeholder="••••••••••••"
                        value={resetConfirmPassword}
                        onChange={(e) => setResetConfirmPassword(e.target.value)}
                        autoComplete="new-password"
                        required
                        minLength={6}
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmittingReset || resetNewPassword.length < 6 || resetNewPassword !== resetConfirmPassword}
                    className="ari-btn"
                  >
                    {isSubmittingReset ? (
                      <>
                        <Loader2 className="ari-spin" />
                        Updating password...
                      </>
                    ) : (
                      <>
                        <span>Update password and sign in</span>
                        <ArrowRight className="arr" />
                      </>
                    )}
                  </button>

                  <div className="ari-dfoot">
                    <button
                      type="button"
                      onClick={() => setForgotPasswordStep("request")}
                      className="ari-link mu"
                    >
                      Didn't get the code? Resend
                    </button>
                    <a
                      href={`/reset-password${resetOtpCode ? `?code=${encodeURIComponent(resetOtpCode)}&id=${encodeURIComponent(resetIdentifier.trim())}` : ""}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="ari-link sm ari-ext"
                    >
                      Open reset page <ExternalLink />
                    </a>
                  </div>
                </form>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}