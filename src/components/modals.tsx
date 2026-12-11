"use client";

import React, { useEffect, useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Html5Qrcode } from "html5-qrcode";
import { useAuth, UserProfile } from "@/lib/auth";
import { useChat } from "@/lib/chat";
import { useTheme } from "@/lib/theme";

export function ConnectQrAndIdModal({
  open,
  initialTab = "search",
  onClose,
}: {
  open: boolean;
  initialTab?: "search" | "scan" | "myqr";
  onClose: () => void;
}) {
  const { profile } = useAuth();
  const { searchUserById, startDirectChat } = useChat();
  const { palette: p } = useTheme();

  const [tab, setTab] = useState<"search" | "scan" | "myqr">(initialTab);
  const [idInput, setIdInput] = useState("");
  const [foundUser, setFoundUser] = useState<UserProfile | null>(null);
  const [busy, setBusy] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const scannerContainerId = "connecta-qr-scanner-box";

  useEffect(() => {
    setTab(initialTab);
    setError(null);
    setFoundUser(null);
  }, [initialTab, open]);

  const stopScanner = async () => {
    if (scannerRef.current) {
      try {
        if (scannerRef.current.isScanning) {
          await scannerRef.current.stop();
        }
        await scannerRef.current.clear();
      } catch {
        // ignore cleanup errors
      }
      scannerRef.current = null;
    }
  };

  const resolveCodeAndPreview = async (rawCode: string) => {
    if (!profile) return;
    const raw = rawCode.replace(/^connecta:\/\//i, "").trim();
    if (!raw) {
      setError("Enter a CONNECTA ID (like CON-123456) or @username.");
      return;
    }

    setBusy(true);
    setError(null);
    setFoundUser(null);

    const user = await searchUserById(raw);
    setBusy(false);

    if (!user) {
      setError(`No CONNECTA account found for "${raw}".`);
      return;
    }
    if (user.id === profile.id) {
      setError("That is your own CONNECTA ID. Enter a friend's ID to start a chat.");
      return;
    }

    setFoundUser(user);
  };

  useEffect(() => {
    if (!open || tab !== "scan") {
      stopScanner();
      return;
    }

    let mounted = true;
    const timer = setTimeout(async () => {
      if (!mounted) return;
      const el = document.getElementById(scannerContainerId);
      if (!el) return;
      try {
        const html5Qr = new Html5Qrcode(scannerContainerId);
        scannerRef.current = html5Qr;
        await html5Qr.start(
          { facingMode: "environment" },
          { fps: 10, qrbox: { width: 200, height: 200 } },
          async (decodedText) => {
            const raw = decodedText.replace(/^connecta:\/\//i, "").trim();
            setIdInput(raw);
            setTab("search");
            await resolveCodeAndPreview(raw);
          },
          () => {}
        );
      } catch {
        if (mounted) {
          setError("Camera access unavailable. You can upload a QR image below or search by ID.");
        }
      }
    }, 120);

    return () => {
      mounted = false;
      clearTimeout(timer);
      stopScanner();
    };
  }, [open, tab]);

  if (!open || !profile) return null;

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    await resolveCodeAndPreview(idInput);
  };

  const handleStartChat = async (targetId: string) => {
    setError(null);
    if (targetId === profile.id) {
      setError("You cannot start a direct chat with your own ID.");
      return;
    }
    setStarting(true);
    const res = await startDirectChat(targetId);
    setStarting(false);
    if (res.error) {
      setError(res.error);
      return;
    }
    onClose();
  };

  const handleQrImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setBusy(true);
    try {
      const tempScanner = new Html5Qrcode("connecta-qr-file-temp");
      const decodedText = await tempScanner.scanFile(file, true);
      await tempScanner.clear();
      const raw = decodedText.replace(/^connecta:\/\//i, "").trim();
      setIdInput(raw);
      setTab("search");
      setBusy(false);
      await resolveCodeAndPreview(raw);
    } catch {
      setBusy(false);
      setError("Could not read a QR code from that image.");
    } finally {
      e.target.value = "";
    }
  };

  const handleCopyMyId = () => {
    navigator.clipboard.writeText(profile.unique_id);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className={`w-full max-w-md rounded-3xl border ${p.border} ${p.cardElevated} p-6 space-y-4`}>
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold tracking-tight">Connect via ID or QR</h2>
          <button
            type="button"
            onClick={() => {
              stopScanner();
              onClose();
            }}
            className={`text-xs ${p.muted} hover:underline cursor-pointer`}
          >
            Close
          </button>
        </div>

        <div className={`grid grid-cols-3 rounded-xl p-1 ${p.inputBg}`}>
          {(
            [
              { id: "search", label: "Enter ID" },
              { id: "scan", label: "Scan QR" },
              { id: "myqr", label: "My QR Pass" },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setError(null);
                setTab(t.id);
              }}
              className={`rounded-lg py-1.5 text-xs font-semibold transition cursor-pointer ${
                tab === t.id ? `${p.accent} shadow-2xs` : p.muted
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === "search" && (
          <div className="space-y-3">
            <form onSubmit={handleSearch} className="flex gap-2">
              <input
                type="text"
                value={idInput}
                onChange={(e) => setIdInput(e.target.value)}
                placeholder="CON-123456 or @username"
                className={`flex-1 rounded-xl border ${p.border} ${p.inputBg} ${p.inputText} px-3.5 py-2 text-xs outline-none`}
              />
              <button
                type="submit"
                disabled={busy}
                className={`rounded-xl ${p.accent} ${p.accentHover} px-4 py-2 text-xs font-semibold transition cursor-pointer`}
              >
                {busy ? "..." : "Find"}
              </button>
            </form>

            {foundUser && (
              <div className={`rounded-2xl border ${p.border} ${p.subPanel} p-3.5 flex items-center justify-between gap-3`}>
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className="h-10 w-10 rounded-xl shrink-0 flex items-center justify-center text-xs font-bold text-white"
                    style={{ backgroundColor: foundUser.avatar_color || "#2563eb" }}
                  >
                    {foundUser.display_name.slice(0, 2).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold truncate">{foundUser.display_name}</div>
                    <div className={`text-[11px] font-mono truncate ${p.muted}`}>
                      {foundUser.unique_id} · @{foundUser.username}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={starting}
                  onClick={() => handleStartChat(foundUser.id)}
                  className="rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white px-3.5 py-2 text-xs font-semibold transition shrink-0 cursor-pointer"
                >
                  {starting ? "Starting..." : "+ Start Chat"}
                </button>
              </div>
            )}
          </div>
        )}

        {tab === "scan" && (
          <div className="space-y-3">
            <div
              id={scannerContainerId}
              className={`w-full min-h-[210px] rounded-2xl border ${p.border} ${p.subPanel} overflow-hidden flex items-center justify-center`}
            />
            <div id="connecta-qr-file-temp" className="hidden" />
            <label className={`block w-full text-center rounded-xl border ${p.border} ${p.hover} py-2 text-xs font-medium cursor-pointer`}>
              Or Upload QR Code Image
              <input type="file" accept="image/*" onChange={handleQrImageUpload} className="hidden" />
            </label>
          </div>
        )}

        {tab === "myqr" && (
          <div className="flex flex-col items-center py-2 space-y-3">
            <div className="rounded-2xl bg-white p-4 border border-zinc-200 shadow-sm">
              <QRCodeSVG value={`connecta://${profile.unique_id}`} size={168} />
            </div>
            <div className="text-center">
              <div className="text-sm font-bold">{profile.display_name}</div>
              <div className={`text-xs font-mono ${p.muted}`}>{profile.unique_id}</div>
            </div>
            <button
              type="button"
              onClick={handleCopyMyId}
              className={`rounded-xl ${p.accent} ${p.accentHover} px-4 py-2 text-xs font-semibold transition cursor-pointer`}
            >
              {copied ? "ID Copied!" : "Copy My ID"}
            </button>
          </div>
        )}

        {error && <p className="text-xs text-rose-500 font-medium">{error}</p>}
      </div>
    </div>
  );
}

export function NewGroupModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { profile } = useAuth();
  const { searchUserById, createGroupChat } = useChat();
  const { palette: p } = useTheme();

  const [groupName, setGroupName] = useState("");
  const [memberQuery, setMemberQuery] = useState("");
  const [addedMembers, setAddedMembers] = useState<UserProfile[]>([]);
  const [searching, setSearching] = useState(false);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open || !profile) return null;

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const q = memberQuery.trim();
    if (!q) return;
    setSearching(true);
    const user = await searchUserById(q);
    setSearching(false);
    if (!user) {
      setError(`No user found for "${q}".`);
      return;
    }
    if (user.id === profile.id) {
      setError("You are already in the group.");
      return;
    }
    if (addedMembers.some((m) => m.id === user.id)) {
      setError(`${user.display_name} is already added.`);
      return;
    }
    setAddedMembers((prev) => [...prev, user]);
    setMemberQuery("");
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setCreating(true);
    const res = await createGroupChat(
      groupName,
      addedMembers.map((m) => m.id)
    );
    setCreating(false);
    if (res.error) {
      setError(res.error);
      return;
    }
    setGroupName("");
    setAddedMembers([]);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className={`w-full max-w-md rounded-3xl border ${p.border} ${p.cardElevated} p-6 space-y-4`}>
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold tracking-tight">Create Group Chat</h2>
          <button
            type="button"
            onClick={onClose}
            className={`text-xs ${p.muted} hover:underline cursor-pointer`}
          >
            Close
          </button>
        </div>

        <form onSubmit={handleCreate} className="space-y-3">
          <input
            type="text"
            required
            value={groupName}
            onChange={(e) => setGroupName(e.target.value)}
            placeholder="Group name"
            className={`w-full rounded-xl border ${p.border} ${p.inputBg} ${p.inputText} px-3.5 py-2 text-xs outline-none`}
          />

          <div className="flex gap-2">
            <input
              type="text"
              value={memberQuery}
              onChange={(e) => setMemberQuery(e.target.value)}
              placeholder="Add member by CON-ID or @username"
              className={`flex-1 rounded-xl border ${p.border} ${p.inputBg} ${p.inputText} px-3.5 py-2 text-xs outline-none`}
            />
            <button
              type="button"
              disabled={searching}
              onClick={handleAddMember}
              className={`rounded-xl border ${p.border} ${p.hover} px-3.5 py-2 text-xs font-medium cursor-pointer`}
            >
              {searching ? "..." : "Add"}
            </button>
          </div>

          {addedMembers.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {addedMembers.map((m) => (
                <span
                  key={m.id}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs ${p.accentSoft}`}
                >
                  {m.display_name}
                  <button
                    type="button"
                    onClick={() =>
                      setAddedMembers((prev) => prev.filter((item) => item.id !== m.id))
                    }
                    className="font-bold cursor-pointer"
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          )}

          {error && <p className="text-xs text-rose-500 font-medium">{error}</p>}

          <button
            type="submit"
            disabled={creating}
            className={`w-full rounded-xl ${p.accent} ${p.accentHover} py-2.5 text-xs font-semibold transition cursor-pointer`}
          >
            {creating ? "Creating..." : "Create Group"}
          </button>
        </form>
      </div>
    </div>
  );
}