"use client";

import React, { useState } from "react";
import { useAuth } from "@/lib/auth";
import { useChat } from "@/lib/chat";
import { useTheme } from "@/lib/theme";
import AuthView from "@/components/AuthView";
import Sidebar from "@/components/Sidebar";
import ChatWindow from "@/components/ChatWindow";
import RightPanel from "@/components/RightPanel";
import { ConnectQrAndIdModal, NewGroupModal } from "@/components/modals";

export default function HomePage() {
  const { user, profile, loading } = useAuth();
  const { activeConvId } = useChat();
  const { palette: p } = useTheme();

  const [showQrIdModal, setShowQrIdModal] = useState(false);
  const [qrIdTab, setQrIdTab] = useState<"search" | "scan" | "myqr">("search");
  const [showNewGroupModal, setShowNewGroupModal] = useState(false);
  const [showUserInfo, setShowUserInfo] = useState(false);

  if (loading) {
    return (
      <div
        className={`h-screen w-screen flex items-center justify-center ${p.bg} ${p.text}`}
        style={{ backgroundImage: p.ambientGlow }}
      >
        <div className={`rounded-2xl border ${p.border} ${p.cardElevated} px-6 py-4 text-sm font-medium`}>
          Loading CONNECTA...
        </div>
      </div>
    );
  }

  if (!user || !profile) {
    return <AuthView />;
  }

  const openModal = (tab: "search" | "scan" | "myqr") => {
    setQrIdTab(tab);
    setShowQrIdModal(true);
  };

  return (
    <div
      className={`h-dvh w-screen overflow-hidden flex ${p.bg} ${p.text} transition-colors duration-300`}
      style={{ backgroundImage: p.ambientGlow }}
    >
      <div className={`${activeConvId ? "hidden md:flex" : "flex"} w-full md:w-auto h-full shrink-0`}>
        <Sidebar
          onOpenConnect={(tab) => openModal(tab)}
          onOpenNewGroup={() => setShowNewGroupModal(true)}
        />
      </div>

      <div className={`${activeConvId ? "flex" : "hidden md:flex"} flex-1 min-w-0 h-full`}>
        <ChatWindow onOpenUserInfo={() => setShowUserInfo(true)} />
      </div>

      <RightPanel
        visible={showUserInfo}
        onClose={() => setShowUserInfo(false)}
      />

      <ConnectQrAndIdModal
        open={showQrIdModal}
        initialTab={qrIdTab}
        onClose={() => setShowQrIdModal(false)}
      />

      <NewGroupModal
        open={showNewGroupModal}
        onClose={() => setShowNewGroupModal(false)}
      />
    </div>
  );
}