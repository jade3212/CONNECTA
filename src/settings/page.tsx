"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import {
  ArrowLeft,
  User as UserIcon,
  AtSign,
  FileText,
  Save,
  Loader2,
  Share2,
  LogOut,
  CheckCircle2,
} from "lucide-react";

export default function SettingsPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const [displayName, setDisplayName] = useState("");
  const [username, setUsername] = useState("");
  const [statusText, setStatusText] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      const currentUser = data.session?.user ?? null;
      if (!currentUser) {
        router.push("/");
        return;
      }
      setUser(currentUser);

      const { data: profile } = await supabase
        .from("users")
        .select("*")
        .eq("id", currentUser.id)
        .maybeSingle();

      if (profile) {
        setDisplayName(profile.display_name || "");
        setUsername(profile.username || "");
        setStatusText(profile.status || "Available");
      } else {
        setDisplayName(currentUser.user_metadata?.display_name || "");
        setUsername(currentUser.user_metadata?.username || "");
        setStatusText("Available");
      }
      setLoading(false);
    });
  }, [router]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setError("");
    setSuccess("");
    setSaving(true);

    const cleanName = displayName.trim();
    const cleanUsername = username.trim().toLowerCase().replace(/^@/, "");
    const cleanStatus = statusText.trim() || "Available";

    if (!cleanName) {
      setError("Display name cannot be empty.");
      setSaving(false);
      return;
    }

    if (cleanUsername.length < 3 || !/^[a-z0-9._]+$/.test(cleanUsername)) {
      setError(
        "Username must be at least 3 characters (letters, numbers, dots, or underscores only)."
      );
      setSaving(false);
      return;
    }

    // Check if another user already owns this username
    const { data: takenUser } = await supabase
      .from("users")
      .select("id")
      .ilike("username", cleanUsername)
      .neq("id", user.id)
      .maybeSingle();

    if (takenUser) {
      setError(`@${cleanUsername} is already taken by another account.`);
      setSaving(false);
      return;
    }

    // Update public.users table
    const { error: dbError } = await supabase
      .from("users")
      .update({
        display_name: cleanName,
        username: cleanUsername,
        status: cleanStatus,
      })
      .eq("id", user.id);

    if (dbError) {
      setError(dbError.message);
      setSaving(false);
      return;
    }

    // Sync Supabase Auth metadata
    await supabase.auth.updateUser({
      data: {
        display_name: cleanName,
        username: cleanUsername,
      },
    });

    setSuccess("Profile updated successfully!");
    setSaving(false);
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    router.push("/");
  };

  const inputStyle =
    "w-full rounded-xl border border-gray-300 bg-white pl-10 pr-4 py-3 text-sm text-black placeholder:text-gray-400 focus:border-indigo-600 focus:outline-none";

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white text-black">
        <Loader2 className="w-6 h-6 animate-spin text-indigo-600" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-white text-black flex flex-col items-center p-6">
      <div className="w-full max-w-lg">
        {/* Top Bar */}
        <div className="flex items-center justify-between mb-6">
          <button
            onClick={() => router.push("/")}
            className="flex items-center gap-2 text-sm font-semibold text-gray-600 hover:text-black transition cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Chats</span>
          </button>

          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center">
              <Share2 className="w-4 h-4 text-white" />
            </div>
            <span className="font-extrabold tracking-wide text-black">
              CONNECTA
            </span>
          </div>
        </div>

        {/* Settings Card */}
        <div className="rounded-3xl border border-gray-200 bg-white p-8 shadow-sm">
          <div className="flex items-center gap-4 mb-6 pb-6 border-b border-gray-100">
            <div className="w-14 h-14 rounded-full bg-indigo-600 text-white text-xl font-bold flex items-center justify-center shrink-0">
              {(displayName || "U").charAt(0).toUpperCase()}
            </div>
            <div>
              <h1 className="text-xl font-bold text-black">
                {displayName || "User"}
              </h1>
              <p className="text-sm text-gray-500">
                @{username || "username"} · {user?.email}
              </p>
            </div>
          </div>

          {error && (
            <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">
              {error}
            </div>
          )}

          {success && (
            <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{success}</span>
            </div>
          )}

          <form onSubmit={handleSaveProfile} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1.5">
                Display Name
              </label>
              <div className="relative">
                <UserIcon className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Your display name"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  required
                  className={inputStyle}
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1.5">
                Unique Username
              </label>
              <div className="relative">
                <AtSign className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  required
                  className={inputStyle}
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1.5">
                Status / Bio
              </label>
              <div className="relative">
                <FileText className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Available"
                  value={statusText}
                  onChange={(e) => setStatusText(e.target.value)}
                  className={inputStyle}
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full flex items-center justify-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-semibold py-3 text-sm transition cursor-pointer mt-2"
            >
              {saving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <>
                  <Save className="w-4 h-4" />
                  <span>Save Changes</span>
                </>
              )}
            </button>
          </form>

          <div className="mt-6 pt-6 border-t border-gray-100">
            <button
              type="button"
              onClick={handleSignOut}
              className="w-full flex items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-600 font-semibold py-2.5 text-sm transition cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}