"use client";

import React, { useState } from "react";
import { useAuth } from "@/lib/auth";
import { useTheme } from "@/lib/theme";
import { Mail, KeyRound, User, Sparkles, Loader2 } from "lucide-react";

export default function AuthView() {
  const { signInWithOtp, verifyOtp } = useAuth();
  const { palette: p } = useTheme();

  const [step, setStep] = useState<"email" | "otp">("email");
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [info, setInfo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);

    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setError("Enter your email address to receive a sign-in code.");
      return;
    }

    setBusy(true);
    const res = await signInWithOtp(cleanEmail);
    setBusy(false);

    if (res.error) {
      setError(res.error);
      return;
    }

    setInfo(`6-digit verification code sent to ${cleanEmail}.`);
    setStep("otp");
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);

    const cleanToken = token.trim();
    if (!cleanToken) {
      setError("Enter the verification code sent to your email.");
      return;
    }

    setBusy(true);
    const res = await verifyOtp(email.trim(), cleanToken, displayName.trim() || undefined);
    setBusy(false);

    if (res.error) {
      setError(res.error);
    }
  };

  return (
    <div
      className={`min-h-screen w-full flex items-center justify-center p-4 sm:p-6 ${p.bg} ${p.text} transition-colors duration-300`}
      style={{ backgroundImage: p.ambientGlow }}
    >
      <div
        className={`w-full max-w-md rounded-3xl border ${p.border} ${p.cardElevated} p-6 sm:p-8 space-y-6`}
      >
        {/* Header */}
        <div className="text-center space-y-2">
          <div
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold tracking-wide ${p.accentSoft}`}
          >
            <Sparkles size={12} />
            <span>CONNECTA</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight">Connect beyond messages.</h1>
          <p className={`text-xs leading-relaxed ${p.muted}`}>
            {step === "email"
              ? "Sign in with your email OTP to get your unique CONNECTA ID and start chatting."
              : "Enter the verification code from your inbox to finish signing in."}
          </p>
        </div>

        {step === "email" ? (
          <form onSubmit={handleSendOtp} className="space-y-4">
            <div>
              <label
                className={`block text-[11px] font-semibold uppercase tracking-wider mb-1.5 ${p.muted}`}
              >
                Display Name (Optional)
              </label>
              <div className="relative">
                <User
                  size={15}
                  className={`absolute left-3.5 top-1/2 -translate-y-1/2 ${p.muted}`}
                />
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Your name"
                  className={`w-full pl-10 pr-4 py-2.5 rounded-xl border ${p.border} ${p.inputBg} ${p.inputText} text-sm outline-none transition`}
                />
              </div>
            </div>

            <div>
              <label
                className={`block text-[11px] font-semibold uppercase tracking-wider mb-1.5 ${p.muted}`}
              >
                Email Address
              </label>
              <div className="relative">
                <Mail
                  size={15}
                  className={`absolute left-3.5 top-1/2 -translate-y-1/2 ${p.muted}`}
                />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className={`w-full pl-10 pr-4 py-2.5 rounded-xl border ${p.border} ${p.inputBg} ${p.inputText} text-sm outline-none transition`}
                />
              </div>
            </div>

            {error && (
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium text-rose-500">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className={`w-full py-3 rounded-xl ${p.accent} ${p.accentHover} disabled:opacity-50 text-xs font-semibold flex items-center justify-center gap-2 shadow-sm transition cursor-pointer`}
            >
              {busy ? <Loader2 size={15} className="animate-spin" /> : null}
              <span>{busy ? "Sending Code..." : "Send Verification Code"}</span>
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifyOtp} className="space-y-4">
            <div className={`rounded-2xl border ${p.border} ${p.subPanel} px-3.5 py-2.5 text-xs flex items-center justify-between gap-2`}>
              <span className="truncate font-medium">{email}</span>
              <button
                type="button"
                onClick={() => {
                  setStep("email");
                  setToken("");
                  setError(null);
                  setInfo(null);
                }}
                className={`text-[11px] font-semibold underline shrink-0 ${p.muted} cursor-pointer`}
              >
                Change
              </button>
            </div>

            <div>
              <label
                className={`block text-[11px] font-semibold uppercase tracking-wider mb-1.5 ${p.muted}`}
              >
                Verification Code
              </label>
              <div className="relative">
                <KeyRound
                  size={15}
                  className={`absolute left-3.5 top-1/2 -translate-y-1/2 ${p.muted}`}
                />
                <input
                  type="text"
                  required
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  placeholder="123456"
                  className={`w-full pl-10 pr-4 py-2.5 rounded-xl border ${p.border} ${p.inputBg} ${p.inputText} text-sm font-mono tracking-widest outline-none transition`}
                />
              </div>
            </div>

            {info && (
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs font-medium text-emerald-500">
                {info}
              </div>
            )}

            {error && (
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium text-rose-500">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className={`w-full py-3 rounded-xl ${p.accent} ${p.accentHover} disabled:opacity-50 text-xs font-semibold flex items-center justify-center gap-2 shadow-sm transition cursor-pointer`}
            >
              {busy ? <Loader2 size={15} className="animate-spin" /> : null}
              <span>{busy ? "Verifying..." : "Verify & Enter CONNECTA"}</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
}