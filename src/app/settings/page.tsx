"use client";

import React, { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { QRCodeCanvas } from "qrcode.react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { useTheme, ThemeMode, PALETTES } from "@/lib/theme";
import {
  ArrowLeft,
  Camera,
  Check,
  Copy,
  Crop,
  Download,
  Loader2,
  LogOut,
  Trash2,
  X,
} from "lucide-react";

const PRESET_AVATARS = [
  "https://api.dicebear.com/9.x/avataaars/svg?seed=Emerald",
  "https://api.dicebear.com/9.x/avataaars/svg?seed=Nova",
  "https://api.dicebear.com/9.x/avataaars/svg?seed=Orion",
  "https://api.dicebear.com/9.x/bottts-neutral/svg?seed=Cyber",
  "https://api.dicebear.com/9.x/thumbs/svg?seed=Pulse",
  "https://api.dicebear.com/9.x/shapes/svg?seed=Connecta",
];

const STATUS_PRESETS = ["Available", "At work", "In class", "Busy", "Away"];
const CROP_BOX_SIZE = 240;

export default function SettingsPage() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const qrWrapRef = useRef<HTMLDivElement>(null);
  const cropImgRef = useRef<HTMLImageElement>(null);

  const { profile, loading, updateProfile, signOut } = useAuth();
  const { palette: p, mode, resolved, timePeriodLabel, setMode } = useTheme();

  const [displayName, setDisplayName] = useState("");
  const [username, setUsername] = useState("");
  const [status, setStatus] = useState("Available");
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);

  const [cropSrc, setCropSrc] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const dragStartRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [message, setMessage] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  useEffect(() => {
    if (!loading && !profile) {
      router.replace("/");
      return;
    }
    if (profile) {
      setDisplayName(profile.display_name || "");
      setUsername(profile.username || "");
      setStatus(profile.status || "Available");
      setAvatarUrl(profile.avatar_url || null);
    }
  }, [loading, profile, router]);

  const applyAvatarUrl = async (newUrl: string | null, label = "Profile photo updated!") => {
    if (!profile) return;
    setUploading(true);
    setMessage(null);
    try {
      const { error } = await supabase
        .from("users")
        .update({ avatar_url: newUrl })
        .eq("id", profile.id);

      if (error) throw error;
      setAvatarUrl(newUrl);
      setMessage({ type: "ok", text: label });
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : "Failed to update profile picture.";
      setMessage({ type: "err", text: errMsg });
    } finally {
      setUploading(false);
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setMessage(null);

    if (file.size > 8 * 1024 * 1024) {
      setMessage({ type: "err", text: "Image must be under 8MB." });
      e.target.value = "";
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setCropSrc(reader.result);
        setZoom(1);
        setOffset({ x: 0, y: 0 });
      }
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const handleConfirmCropAndUpload = async () => {
    if (!profile || !cropImgRef.current) return;
    setUploading(true);
    setMessage(null);

    try {
      const img = cropImgRef.current;
      const natW = img.naturalWidth || 1;
      const natH = img.naturalHeight || 1;
      const baseScale = Math.max(CROP_BOX_SIZE / natW, CROP_BOX_SIZE / natH);
      const dispW = natW * baseScale * zoom;
      const dispH = natH * baseScale * zoom;

      const imgLeft = (CROP_BOX_SIZE - dispW) / 2 + offset.x;
      const imgTop = (CROP_BOX_SIZE - dispH) / 2 + offset.y;

      const sx = Math.max(0, (0 - imgLeft) / (baseScale * zoom));
      const sy = Math.max(0, (0 - imgTop) / (baseScale * zoom));
      const sSize = Math.min(
        natW - sx,
        Math.min(natH - sy, CROP_BOX_SIZE / (baseScale * zoom))
      );

      const outCanvas = document.createElement("canvas");
      outCanvas.width = 512;
      outCanvas.height = 512;
      const ctx = outCanvas.getContext("2d");
      if (!ctx) throw new Error("Canvas context unavailable.");

      ctx.drawImage(img, sx, sy, sSize, sSize, 0, 0, 512, 512);

      const blob = await new Promise<Blob | null>((resolve) =>
        outCanvas.toBlob((b) => resolve(b), "image/png", 0.92)
      );
      if (!blob) throw new Error("Failed to render cropped image.");

      const filePath = `${profile.id}/avatar_${Date.now()}.png`;
      const { error: uploadError } = await supabase.storage
        .from("avatars")
        .upload(filePath, blob, { contentType: "image/png", upsert: true });

      if (uploadError) throw uploadError;

      const { data } = supabase.storage.from("avatars").getPublicUrl(filePath);
      setCropSrc(null);
      await applyAvatarUrl(data.publicUrl, "Cropped profile photo uploaded!");
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : "Failed to upload cropped photo.";
      setMessage({ type: "err", text: errMsg });
      setUploading(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;

    const cleanName = displayName.trim();
    const cleanUser = username.trim().toLowerCase().replace(/[^a-z0-9_]/g, "");

    if (!cleanName || !cleanUser) {
      setMessage({ type: "err", text: "Display name and username cannot be empty." });
      return;
    }

    setSaving(true);
    setMessage(null);

    try {
      if (cleanUser !== profile.username) {
        const { data: existing } = await supabase
          .from("users")
          .select("id")
          .eq("username", cleanUser)
          .neq("id", profile.id)
          .maybeSingle();

        if (existing) {
          setMessage({ type: "err", text: `Username @${cleanUser} is already taken.` });
          setSaving(false);
          return;
        }
      }

      const { error: userErr } = await supabase
        .from("users")
        .update({
          display_name: cleanName,
          username: cleanUser,
          status: status.trim() || "Available",
          avatar_url: avatarUrl,
        })
        .eq("id", profile.id);

      if (userErr) throw userErr;

      await updateProfile({
        display_name: cleanName,
        status: status.trim() || "Available",
      });

      setUsername(cleanUser);
      setMessage({ type: "ok", text: "Profile & settings saved!" });
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : "Could not save settings.";
      setMessage({ type: "err", text: errMsg });
    } finally {
      setSaving(false);
    }
  };

  const handleCopyId = () => {
    if (!profile?.unique_id) return;
    navigator.clipboard.writeText(profile.unique_id);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownloadQr = () => {
    const canvas = qrWrapRef.current?.querySelector("canvas");
    if (!canvas || !profile) return;
    const url = canvas.toDataURL("image/png");
    const link = document.createElement("a");
    link.href = url;
    link.download = `${profile.unique_id || profile.username}-qr.png`;
    link.click();
  };

  const handleLogout = async () => {
    await signOut();
    router.replace("/");
  };

  if (loading || !profile) {
    return (
      <div className={`min-h-screen flex items-center justify-center ${p.bg} ${p.text}`}>
        <Loader2 size={28} className="animate-spin opacity-70" />
      </div>
    );
  }

  return (
    <div
      className={`min-h-screen ${p.bg} ${p.text} transition-colors duration-300`}
      style={{ backgroundImage: p.ambientGlow }}
    >
      <header className={`sticky top-0 z-20 border-b ${p.border} ${p.glassHeader}`}>
        <div className="max-w-5xl mx-auto px-4 md:px-6 h-15 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => router.push("/")}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-xl border ${p.border} ${p.hover} text-xs font-medium transition cursor-pointer`}
          >
            <ArrowLeft size={15} />
            Back to Chats
          </button>

          <div className="text-center">
            <h1 className="text-sm font-bold tracking-tight">Profile & Settings</h1>
            <p className={`text-[11px] ${p.muted}`}>
              {timePeriodLabel} · {PALETTES[resolved].label}
            </p>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-500/10 text-rose-500 border border-rose-500/25 text-xs font-semibold hover:bg-rose-500/20 transition cursor-pointer"
          >
            <LogOut size={14} />
            Sign Out
          </button>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 md:px-6 py-7 grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-5 space-y-6">
          <div className={`p-6 rounded-3xl border ${p.border} ${p.cardElevated} flex flex-col items-center text-center`}>
            <div className="relative">
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={displayName || profile.display_name}
                  className="w-24 h-24 rounded-2xl object-cover border border-black/10 shadow-md bg-white"
                />
              ) : (
                <div
                  className="w-24 h-24 rounded-2xl text-white text-3xl font-bold flex items-center justify-center uppercase shadow-md"
                  style={{ backgroundColor: profile.avatar_color || "#2563eb" }}
                >
                  {(displayName || profile.display_name || "C")[0]}
                </div>
              )}

              <button
                type="button"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
                className={`absolute -bottom-1.5 -right-1.5 p-2 rounded-xl ${p.accent} ${p.accentHover} shadow-md transition cursor-pointer`}
                title="Upload & Crop Profile Photo"
              >
                {uploading ? <Loader2 size={15} className="animate-spin" /> : <Camera size={15} />}
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileSelect}
                className="hidden"
              />
            </div>

            <h2 className="mt-3.5 font-bold text-base tracking-tight">
              {displayName || profile.display_name}
            </h2>
            <p className="text-xs font-medium text-emerald-500 mt-0.5">
              @{username || profile.username}
            </p>

            <div className={`mt-4 w-full rounded-2xl border ${p.border} ${p.subPanel} px-4 py-2.5 flex items-center justify-between gap-2`}>
              <div className="text-left min-w-0">
                <div className={`text-[10px] uppercase tracking-wider font-semibold ${p.muted}`}>
                  CONNECTA ID
                </div>
                <div className="text-sm font-mono font-bold truncate">
                  {profile.unique_id}
                </div>
              </div>
              <button
                type="button"
                onClick={handleCopyId}
                className={`flex items-center gap-1.5 rounded-xl ${p.accent} ${p.accentHover} px-3 py-1.5 text-xs font-semibold transition shrink-0 cursor-pointer`}
              >
                <Copy size={13} />
                {copied ? "Copied" : "Copy"}
              </button>
            </div>

            <div
              ref={qrWrapRef}
              className="mt-4 rounded-2xl bg-white p-3.5 border border-zinc-200 shadow-[0_10px_28px_-6px_rgba(0,0,0,0.14)] transition-transform duration-200 hover:scale-[1.02]"
            >
              <QRCodeCanvas
                value={`connecta://${profile.unique_id || profile.username}`}
                size={160}
                level="M"
                bgColor="#ffffff"
                fgColor="#09090b"
              />
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-center gap-2 w-full">
              <button
                type="button"
                onClick={handleDownloadQr}
                className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl border ${p.border} ${p.hover} text-xs font-medium transition cursor-pointer`}
              >
                <Download size={13} />
                Download QR
              </button>
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
                className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl border ${p.border} ${p.hover} text-xs font-medium transition cursor-pointer`}
              >
                <Crop size={13} />
                Upload & Crop
              </button>
              {avatarUrl && (
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => applyAvatarUrl(null, "Profile photo removed.")}
                  className="px-3 py-2 rounded-xl bg-rose-500/10 text-rose-500 text-xs font-semibold flex items-center gap-1 hover:bg-rose-500/20 transition cursor-pointer"
                >
                  <Trash2 size={13} />
                  Remove
                </button>
              )}
            </div>

            <div className="mt-5 w-full pt-4 border-t border-zinc-500/15">
              <p className={`text-[11px] uppercase font-semibold tracking-wider mb-2.5 ${p.muted}`}>
                Or pick an avatar
              </p>
              <div className="flex items-center justify-center gap-2 flex-wrap">
                {PRESET_AVATARS.map((url) => (
                  <button
                    key={url}
                    type="button"
                    disabled={uploading}
                    onClick={() => applyAvatarUrl(url, "Avatar updated!")}
                    className={`w-10 h-10 rounded-full overflow-hidden border-2 transition cursor-pointer bg-white ${
                      avatarUrl === url
                        ? "border-sky-500 scale-110 shadow-sm"
                        : "border-transparent opacity-80 hover:opacity-100"
                    }`}
                  >
                    <img src={url} alt="Preset avatar" className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="lg:col-span-7 space-y-6">
          <form
            onSubmit={handleSave}
            className={`p-6 rounded-3xl border ${p.border} ${p.card} space-y-4`}
          >
            <div>
              <h2 className="text-sm font-bold tracking-tight">Account Details</h2>
              <p className={`text-xs mt-0.5 ${p.muted}`}>
                Update how you appear to contacts and groups.
              </p>
            </div>

            <div>
              <label className={`block text-xs font-semibold uppercase tracking-wider mb-1.5 ${p.muted}`}>
                Display Name / Nickname
              </label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Your display name"
                className={`w-full px-3.5 py-2.5 rounded-xl border ${p.border} ${p.inputBg} ${p.inputText} text-sm outline-none transition`}
              />
            </div>

            <div>
              <label className={`block text-xs font-semibold uppercase tracking-wider mb-1.5 ${p.muted}`}>
                Username
              </label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="username"
                className={`w-full px-3.5 py-2.5 rounded-xl border ${p.border} ${p.inputBg} ${p.inputText} text-sm outline-none transition`}
              />
            </div>

            <div>
              <label className={`block text-xs font-semibold uppercase tracking-wider mb-1.5 ${p.muted}`}>
                Bio / Status
              </label>
              <input
                type="text"
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                placeholder="Available"
                className={`w-full px-3.5 py-2.5 rounded-xl border ${p.border} ${p.inputBg} ${p.inputText} text-sm outline-none transition`}
              />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {STATUS_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setStatus(preset)}
                    className={`rounded-lg border ${p.border} px-2.5 py-1 text-[11px] transition cursor-pointer ${
                      status === preset ? p.accentSoft : p.hover
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            {message && (
              <div
                className={`p-3 rounded-xl text-xs font-medium ${
                  message.type === "ok"
                    ? "bg-emerald-500/15 text-emerald-500 border border-emerald-500/30"
                    : "bg-rose-500/15 text-rose-500 border border-rose-500/30"
                }`}
              >
                {message.text}
              </div>
            )}

            <button
              type="submit"
              disabled={saving}
              className={`w-full py-3 rounded-xl ${p.accent} ${p.accentHover} disabled:opacity-50 text-xs font-semibold flex items-center justify-center gap-2 transition cursor-pointer`}
            >
              {saving ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />}
              Save Changes
            </button>
          </form>

          <div className={`p-6 rounded-3xl border ${p.border} ${p.card} space-y-4`}>
            <div>
              <h2 className="text-sm font-bold tracking-tight">Appearance Theme</h2>
              <p className={`text-xs mt-0.5 ${p.muted}`}>
                Auto uses Minimal White & Grey by day and Night Obsidian at night.
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {(
                [
                  { id: "auto", label: "Auto (Time)", swatch: "linear-gradient(135deg, #f4f4f5 50%, #111114 50%)" },
                  { id: "minimal", label: "White & Grey", swatch: "#f5f6f8" },
                  { id: "night", label: "Night Obsidian", swatch: "#111114" },
                  { id: "midnight", label: "Midnight Slate", swatch: "#0e182b" },
                  { id: "emerald", label: "Forest Sage", swatch: "#0f211c" },
                ] as { id: ThemeMode; label: string; swatch: string }[]
              ).map((item) => {
                const active = mode === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setMode(item.id)}
                    className={`flex items-center gap-2.5 rounded-2xl border ${p.border} p-3 text-left transition cursor-pointer ${
                      active ? p.accentSoft : p.hover
                    }`}
                  >
                    <span
                      className="h-5 w-5 rounded-full shrink-0 border border-black/15"
                      style={{ background: item.swatch }}
                    />
                    <span className="text-xs font-medium truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      {cropSrc && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className={`w-full max-w-sm rounded-3xl border ${p.border} ${p.cardElevated} p-5 space-y-4`}>
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">Crop Profile Photo</h3>
              <button
                type="button"
                onClick={() => setCropSrc(null)}
                className={`p-1.5 rounded-xl ${p.hover} cursor-pointer`}
              >
                <X size={16} />
              </button>
            </div>

            <p className={`text-xs ${p.muted}`}>Drag photo to position and adjust zoom.</p>

            <div className="flex justify-center">
              <div
                onPointerDown={(e) => {
                  setDragging(true);
                  dragStartRef.current = { x: e.clientX - offset.x, y: e.clientY - offset.y };
                }}
                onPointerMove={(e) => {
                  if (!dragging) return;
                  setOffset({
                    x: e.clientX - dragStartRef.current.x,
                    y: e.clientY - dragStartRef.current.y,
                  });
                }}
                onPointerUp={() => setDragging(false)}
                onPointerLeave={() => setDragging(false)}
                style={{ width: CROP_BOX_SIZE, height: CROP_BOX_SIZE }}
                className="relative overflow-hidden rounded-2xl border-2 border-sky-500 bg-zinc-950 select-none touch-none cursor-grab active:cursor-grabbing flex items-center justify-center"
              >
                <img
                  ref={cropImgRef}
                  src={cropSrc}
                  alt="Crop preview"
                  draggable={false}
                  style={{
                    transform: `translate(${offset.x}px, ${offset.y}px) scale(${zoom})`,
                    maxWidth: "none",
                  }}
                  className="h-full w-full object-cover pointer-events-none"
                />
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-[11px]">
                <span className={p.muted}>Zoom</span>
                <span className="font-mono">{zoom.toFixed(1)}x</span>
              </div>
              <input
                type="range"
                min={1}
                max={3}
                step={0.1}
                value={zoom}
                onChange={(e) => setZoom(parseFloat(e.target.value))}
                className="w-full cursor-pointer"
              />
            </div>

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setCropSrc(null)}
                className={`flex-1 py-2.5 rounded-xl border ${p.border} ${p.hover} text-xs font-medium cursor-pointer`}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={uploading}
                onClick={handleConfirmCropAndUpload}
                className={`flex-1 py-2.5 rounded-xl ${p.accent} ${p.accentHover} text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer`}
              >
                {uploading ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
                {uploading ? "Uploading..." : "Crop & Upload"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}