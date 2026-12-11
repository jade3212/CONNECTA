"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { User } from "@supabase/supabase-js";
import { supabase, isSupabaseConfigured } from "./supabase";

export interface UserProfile {
  id: string;
  email: string | null;
  display_name: string;
  username: string;
  unique_id: string;
  avatar_url: string | null;
  avatar_color: string;
  status: string;
}

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  loading: boolean;
  signInWithOtp: (email: string) => Promise<{ error?: string }>;
  verifyOtp: (
    email: string,
    token: string,
    displayName?: string
  ) => Promise<{ error?: string }>;
  updateProfile: (updates: Partial<UserProfile>) => Promise<{ error?: string }>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function withTimeout<T>(promise: Promise<T>, ms = 12000): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error("Request timed out. Check your internet or Supabase SMTP settings.")),
      ms
    );
    promise
      .then((val) => {
        clearTimeout(timer);
        resolve(val);
      })
      .catch((err) => {
        clearTimeout(timer);
        reject(err);
      });
  });
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  const loadOrCreateProfile = useCallback(
    async (authUser: User, preferredName?: string) => {
      if (!isSupabaseConfigured) return;

      const { data, error } = await supabase.rpc("ensure_user_profile", {
        p_display_name: preferredName?.trim() || null,
      });

      if (!error && data) {
        setProfile(data as UserProfile);
        return;
      }

      // Fallback direct select if RPC fails
      const { data: row } = await supabase
        .from("users")
        .select("id, email, display_name, username, unique_id, avatar_url, avatar_color, status")
        .eq("id", authUser.id)
        .maybeSingle();

      if (row) {
        setProfile(row as UserProfile);
      }
    },
    []
  );

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setLoading(false);
      return;
    }

    let mounted = true;

    supabase.auth.getSession().then(async ({ data: { session } }) => {
      if (!mounted) return;
      const currentUser = session?.user ?? null;
      setUser(currentUser);
      if (currentUser) {
        await loadOrCreateProfile(currentUser);
      }
      if (mounted) setLoading(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (_event, session) => {
      if (!mounted) return;
      const currentUser = session?.user ?? null;
      setUser(currentUser);
      if (currentUser) {
        await loadOrCreateProfile(currentUser);
      } else {
        setProfile(null);
      }
      if (mounted) setLoading(false);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [loadOrCreateProfile]);

  const signInWithOtp = async (email: string): Promise<{ error?: string }> => {
    if (!isSupabaseConfigured) {
      return { error: "Supabase environment variables are missing in .env.local." };
    }
    try {
      const { error } = await withTimeout(
        supabase.auth.signInWithOtp({
          email: email.trim(),
          options: { shouldCreateUser: true },
        }),
        12000
      );
      if (error) return { error: error.message };
      return {};
    } catch (err: unknown) {
      return {
        error: err instanceof Error ? err.message : "Failed to send verification code.",
      };
    }
  };

  const verifyOtp = async (
    email: string,
    token: string,
    displayName?: string
  ): Promise<{ error?: string }> => {
    if (!isSupabaseConfigured) {
      return { error: "Supabase environment variables are missing in .env.local." };
    }
    try {
      const { data, error } = await withTimeout(
        supabase.auth.verifyOtp({
          email: email.trim(),
          token: token.trim(),
          type: "email",
        }),
        12000
      );
      if (error) return { error: error.message };
      if (data.user) {
        setUser(data.user);
        await loadOrCreateProfile(data.user, displayName);
      }
      return {};
    } catch (err: unknown) {
      return {
        error: err instanceof Error ? err.message : "Failed to verify OTP.",
      };
    }
  };

  const updateProfile = async (
    updates: Partial<UserProfile>
  ): Promise<{ error?: string }> => {
    if (!user || !profile) return { error: "Not signed in." };
    const { error } = await supabase
      .from("users")
      .update(updates)
      .eq("id", user.id);

    if (error) return { error: error.message };
    setProfile((prev) => (prev ? { ...prev, ...updates } : prev));
    return {};
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    setUser(null);
    setProfile(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        loading,
        signInWithOtp,
        verifyOtp,
        updateProfile,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}