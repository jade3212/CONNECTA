"use client";

import React, { useState, useEffect } from "react";
import { createClient, User } from "@supabase/supabase-js";
import { User as UserIcon, AtSign, Mail, Lock, Share2, ArrowRight, Loader2 } from "lucide-react";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const supabaseAnonKey =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  "";

const supabase =
  supabaseUrl && supabaseAnonKey
    ? createClient(supabaseUrl, supabaseAnonKey)
    : null;

export default function Home() {
  const [user, setUser] = useState<User | null>(null);
  const [loadingSession, setLoadingSession] = useState(true);

  const [isSignUp, setIsSignUp] = useState(true);
  const [displayName, setDisplayName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!supabase) {
      setLoadingSession(false);
      return;
    }

    supabase.auth.getSession().then(({ data }) => {
      setUser(data.session?.user ?? null);
      setLoadingSession(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });

    return () => subscription.unsubscribe();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setMessage("");

    if (!supabase) {
      setError(
        "Supabase keys are missing. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to .env.local and restart npm run dev."
      );
      return;
    }

    setSubmitting(true);

    try {
      if (isSignUp) {
        const cleanDisplayName = displayName.trim();
        const cleanUsername = username.trim().toLowerCase().replace(/^@/, "");
        const cleanEmail = email.trim();

        if (!cleanDisplayName) {
          setError("Please enter your display name.");
          setSubmitting(false);
          return;
        }

        if (cleanUsername.length < 3 || !/^[a-z0-9._]+$/.test(cleanUsername)) {
          setError(
            "Username must be at least 3 characters (letters, numbers, dots, or underscores only)."
          );
          setSubmitting(false);
          return;
        }

        // 1. Check if username is already taken (case-insensitive)
        const { data: existingUser, error: checkError } = await supabase
          .from("users")
          .select("id")
          .ilike("username", cleanUsername)
          .maybeSingle();

        if (checkError) {
          setError(checkError.message);
          setSubmitting(false);
          return;
        }

        if (existingUser) {
          setError(`@${cleanUsername} is already taken. Choose another username.`);
          setSubmitting(false);
          return;
        }

        // 2. Create Supabase Auth account
        const { data: authData, error: signUpError } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: {
            data: {
              display_name: cleanDisplayName,
              username: cleanUsername,
            },
          },
        });

        if (signUpError) {
          setError(signUpError.message);
          setSubmitting(false);
          return;
        }

        // 3. Insert profile into public.users
        if (authData.user) {
          const { error: profileError } = await supabase.from("users").insert({
            id: authData.user.id,
            display_name: cleanDisplayName,
            username: cleanUsername,
            email: cleanEmail,
          });

          if (profileError) {
            setError(
              profileError.code === "23505"
                ? `@${cleanUsername} is already taken.`
                : profileError.message
            );
            setSubmitting(false);
            return;
          }
        }

        if (!authData.session) {
          setMessage("Account created! Check your email to confirm, or sign in now.");
          setIsSignUp(false);
        }
      } else {
        // Sign In flow
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });

        if (signInError) {
          setError(signInError.message);
          setSubmitting(false);
          return;
        }
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to fetch";
      setError(
        msg === "Failed to fetch"
          ? "Failed to fetch: Cannot reach Supabase. Check your internet connection, verify .env.local, and make sure your Supabase project is not paused."
          : msg
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignOut = async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
  };

  if (loadingSession) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-zinc-950 text-white">
        <Loader2 className="w-6 h-6 animate-spin text-indigo-500" />
      </div>
    );
  }

  // Signed-in placeholder view (ready for the 3-panel CONNECTA chat UI)
  if (user) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-zinc-950 text-white p-6">
        <div className="w-full max-w-md rounded-2xl border border-zinc-800 bg-zinc-900/80 p-8 text-center space-y-4">
          <div className="mx-auto w-12 h-12 rounded-2xl bg-indigo-500 flex items-center justify-center">
            <Share2 className="w-6 h-6 text-white" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight">
            Welcome to CONNECTA, {user.user_metadata?.display_name || "User"}
          </h1>
          <p className="text-sm text-zinc-400">
            Signed in as <span className="text-indigo-400">@{user.user_metadata?.username || "member"}</span> ({user.email})
          </p>
          <button
            onClick={handleSignOut}
            className="w-full mt-4 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-white font-medium py-2.5 transition"
          >
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-zinc-950 text-zinc-100 p-4">
      <div className="w-full max-w-md rounded-3xl border border-zinc-800 bg-zinc-900/70 backdrop-blur-xl p-8 shadow-2xl">
        {/* Header */}
        <div className="flex flex-col items-center text-center mb-6">
          <div className="flex items-center gap-3 mb-2">
            <div className="w-10 h-10 rounded-xl bg-indigo-500 flex items-center justify-center shadow-lg shadow-indigo-500/30">
              <Share2 className="w-5 h-5 text-white" />
            </div>
            <span className="text-2xl font-extrabold tracking-wide text-white">
              CONNECTA
            </span>
          </div>
          <p className="text-sm text-zinc-400">Connect beyond messages.</p>
        </div>

        {/* Error / Success Alerts */}
        {error && (
          <div className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-400">
            {error}
          </div>
        )}
        {message && (
          <div className="mb-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-400">
            {message}
          </div>
        )}

        {/* Auth Form */}
        <form onSubmit={handleSubmit} className="space-y-3.5">
          {isSignUp && (
            <>
              <div className="relative">
                <UserIcon className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Display Name (e.g. JADE)"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  required
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-950/60 pl-10 pr-4 py-3 text-sm text-white placeholder-zinc-500 focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div className="relative">
                <AtSign className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Unique username (e.g. emeraldjeremiah5)"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  required
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-950/60 pl-10 pr-4 py-3 text-sm text-white placeholder-zinc-500 focus:border-indigo-500 focus:outline-none"
                />
              </div>
            </>
          )}

          <div className="relative">
            <Mail className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="email"
              placeholder="Email address"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="w-full rounded-xl border border-zinc-700 bg-zinc-950/60 pl-10 pr-4 py-3 text-sm text-white placeholder-zinc-500 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div className="relative">
            <Lock className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="password"
              placeholder="Password (min 6 characters)"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={6}
              className="w-full rounded-xl border border-zinc-700 bg-zinc-950/60 pl-10 pr-4 py-3 text-sm text-white placeholder-zinc-500 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full flex items-center justify-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-semibold py-3 text-sm transition shadow-lg shadow-indigo-600/20"
          >
            {submitting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <>
                <span>{isSignUp ? "Create Account" : "Sign In"}</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>

        {/* Toggle Sign Up / Sign In */}
        <div className="mt-6 text-center">
          <button
            type="button"
            onClick={() => {
              setIsSignUp(!isSignUp);
              setError("");
              setMessage("");
            }}
            className="text-sm font-semibold text-zinc-300 hover:text-white transition"
          >
            {isSignUp
              ? "Back to Sign In"
              : "Don't have an account? Create one"}
          </button>
        </div>
      </div>
    </div>
  );
}