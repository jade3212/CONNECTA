'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import { UserProfile } from '@/lib/types';
import { ICE_SERVERS, getLocalMedia, getScreenStream } from '@/lib/webrtc';
import {
  Phone, PhoneOff, Video, VideoOff, Mic, MicOff, MonitorUp
} from 'lucide-react';

export interface ActiveCallSession {
  callId: string;
  conversationId: string;
  peerUser: UserProfile;
  callType: 'audio' | 'video';
  direction: 'outgoing' | 'incoming';
}

interface CallModalProps {
  session: ActiveCallSession;
  currentUser: UserProfile;
  onClose: () => void;
}

export function CallModal({ session, currentUser, onClose }: CallModalProps) {
  const [status, setStatus] = useState<'ringing' | 'connecting' | 'connected'>(
    session.direction === 'outgoing' ? 'ringing' : 'ringing'
  );
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(session.callType === 'video');
  const [sharingScreen, setSharingScreen] = useState(false);
  const [seconds, setSeconds] = useState(0);

  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const remoteAudioRef = useRef<HTMLAudioElement>(null);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const pendingCandidatesRef = useRef<RTCIceCandidateInit[]>([]);
  const roomChannelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);

  const cleanup = useCallback(() => {
    localStreamRef.current?.getTracks().forEach((t) => t.stop());
    screenStreamRef.current?.getTracks().forEach((t) => t.stop());
    pcRef.current?.close();
    if (roomChannelRef.current) {
      supabase.removeChannel(roomChannelRef.current);
    }
  }, []);

  const endCall = useCallback(
    (notifyPeer = true) => {
      if (notifyPeer && roomChannelRef.current) {
        roomChannelRef.current.send({
          type: 'broadcast',
          event: 'hangup',
          payload: { from: currentUser.id },
        });
      }
      cleanup();
      onClose();
    },
    [cleanup, currentUser.id, onClose]
  );

  const setupPeerConnection = useCallback(
    async (channel: ReturnType<typeof supabase.channel>) => {
      const stream = await getLocalMedia(session.callType);
      localStreamRef.current = stream;

      if (localVideoRef.current && session.callType === 'video') {
        localVideoRef.current.srcObject = stream;
      }

      const pc = new RTCPeerConnection(ICE_SERVERS);
      pcRef.current = pc;

      stream.getTracks().forEach((track) => pc.addTrack(track, stream));

      pc.ontrack = (event) => {
        const [remoteStream] = event.streams;
        if (remoteVideoRef.current) remoteVideoRef.current.srcObject = remoteStream;
        if (remoteAudioRef.current) remoteAudioRef.current.srcObject = remoteStream;
      };

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          channel.send({
            type: 'broadcast',
            event: 'ice',
            payload: { from: currentUser.id, candidate: event.candidate.toJSON() },
          });
        }
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'connected') {
          setStatus('connected');
        } else if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected') {
          endCall(false);
        }
      };

      return pc;
    },
    [currentUser.id, endCall, session.callType]
  );

  // Join WebRTC signaling room
  useEffect(() => {
    const channel = supabase.channel(`webrtc-room-${session.callId}`);
    roomChannelRef.current = channel;

    channel
      .on('broadcast', { event: 'callee-ready' }, async ({ payload }) => {
        if (payload.from === currentUser.id || session.direction !== 'outgoing') return;
        setStatus('connecting');
        const pc = pcRef.current;
        if (!pc) return;
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        channel.send({
          type: 'broadcast',
          event: 'offer',
          payload: { from: currentUser.id, sdp: offer },
        });
      })
      .on('broadcast', { event: 'offer' }, async ({ payload }) => {
        if (payload.from === currentUser.id) return;
        const pc = pcRef.current;
        if (!pc) return;
        await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
        for (const c of pendingCandidatesRef.current) {
          await pc.addIceCandidate(new RTCIceCandidate(c));
        }
        pendingCandidatesRef.current = [];
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        channel.send({
          type: 'broadcast',
          event: 'answer',
          payload: { from: currentUser.id, sdp: answer },
        });
        setStatus('connected');
      })
      .on('broadcast', { event: 'answer' }, async ({ payload }) => {
        if (payload.from === currentUser.id) return;
        const pc = pcRef.current;
        if (!pc) return;
        await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
        for (const c of pendingCandidatesRef.current) {
          await pc.addIceCandidate(new RTCIceCandidate(c));
        }
        pendingCandidatesRef.current = [];
        setStatus('connected');
      })
      .on('broadcast', { event: 'ice' }, async ({ payload }) => {
        if (payload.from === currentUser.id) return;
        const pc = pcRef.current;
        if (pc && pc.remoteDescription) {
          await pc.addIceCandidate(new RTCIceCandidate(payload.candidate));
        } else {
          pendingCandidatesRef.current.push(payload.candidate);
        }
      })
      .on('broadcast', { event: 'hangup' }, ({ payload }) => {
        if (payload.from !== currentUser.id) {
          cleanup();
          onClose();
        }
      })
      .subscribe(async (subStatus) => {
        if (subStatus === 'SUBSCRIBED' && session.direction === 'outgoing') {
          try {
            await setupPeerConnection(channel);
          } catch {
            alert('Could not access microphone/camera.');
            endCall(true);
          }
        }
      });

    // Ring target user repeatedly until answered
    let ringInterval: ReturnType<typeof setInterval> | null = null;
    if (session.direction === 'outgoing') {
      const sendRing = () => {
        supabase.channel(`calls-user-${session.peerUser.id}`).send({
          type: 'broadcast',
          event: 'call-invite',
          payload: {
            callId: session.callId,
            conversationId: session.conversationId,
            caller: currentUser,
            callType: session.callType,
          },
        });
      };
      sendRing();
      ringInterval = setInterval(sendRing, 2500);
    }

    return () => {
      if (ringInterval) clearInterval(ringInterval);
      cleanup();
    };
  }, [cleanup, currentUser, endCall, onClose, session, setupPeerConnection]);

  // Call duration timer
  useEffect(() => {
    if (status !== 'connected') return;
    const timer = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [status]);

  const acceptIncomingCall = async () => {
    if (!roomChannelRef.current) return;
    setStatus('connecting');
    try {
      await setupPeerConnection(roomChannelRef.current);
      roomChannelRef.current.send({
        type: 'broadcast',
        event: 'callee-ready',
        payload: { from: currentUser.id },
      });
    } catch {
      alert('Microphone/camera permission denied.');
      endCall(true);
    }
  };

  const toggleMic = () => {
    const track = localStreamRef.current?.getAudioTracks()[0];
    if (track) {
      track.enabled = !track.enabled;
      setMicOn(track.enabled);
    }
  };

  const toggleCamera = () => {
    const track = localStreamRef.current?.getVideoTracks()[0];
    if (track) {
      track.enabled = !track.enabled;
      setCamOn(track.enabled);
    }
  };

  const toggleScreenShare = async () => {
    const pc = pcRef.current;
    if (!pc) return;

    if (!sharingScreen) {
      try {
        const screen = await getScreenStream();
        screenStreamRef.current = screen;
        const screenTrack = screen.getVideoTracks()[0];
        const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
        if (sender) await sender.replaceTrack(screenTrack);
        if (localVideoRef.current) localVideoRef.current.srcObject = screen;
        setSharingScreen(true);

        screenTrack.onended = () => {
          const camTrack = localStreamRef.current?.getVideoTracks()[0];
          if (sender && camTrack) sender.replaceTrack(camTrack);
          if (localVideoRef.current && localStreamRef.current) {
            localVideoRef.current.srcObject = localStreamRef.current;
          }
          setSharingScreen(false);
        };
      } catch {
        // User cancelled screen picker
      }
    } else {
      screenStreamRef.current?.getTracks().forEach((t) => t.stop());
      const camTrack = localStreamRef.current?.getVideoTracks()[0];
      const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
      if (sender && camTrack) await sender.replaceTrack(camTrack);
      if (localVideoRef.current && localStreamRef.current) {
        localVideoRef.current.srcObject = localStreamRef.current;
      }
      setSharingScreen(false);
    }
  };

  const formattedTime = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
      <div className="w-full max-w-2xl bg-[#121821] border border-[#1F2937] rounded-3xl overflow-hidden shadow-2xl flex flex-col">
        <audio ref={remoteAudioRef} autoPlay />

        {/* Video / Avatar Stage */}
        <div className="relative h-96 bg-[#0B1016] flex flex-col items-center justify-center">
          {session.callType === 'video' ? (
            <>
              <video
                ref={remoteVideoRef}
                autoPlay
                playsInline
                className="w-full h-full object-cover"
              />
              <video
                ref={localVideoRef}
                autoPlay
                muted
                playsInline
                className="w-36 h-24 rounded-xl object-cover border-2 border-[#7C5CFC] absolute bottom-4 right-4 bg-black shadow-lg"
              />
            </>
          ) : (
            <div className="flex flex-col items-center text-center">
              <div className="w-24 h-24 rounded-full bg-[#7C5CFC]/20 text-[#7C5CFC] text-3xl font-bold flex items-center justify-center uppercase mb-4">
                {session.peerUser.display_name[0]}
              </div>
              <h3 className="text-xl font-bold text-white">{session.peerUser.display_name}</h3>
              <p className="text-sm text-[#9299A6] mt-1">
                {status === 'connected'
                  ? formattedTime
                  : session.direction === 'incoming'
                  ? 'Incoming Voice Call...'
                  : 'Calling...'}
              </p>
            </div>
          )}

          {/* Top Status Pill */}
          <div className="absolute top-4 left-4 px-3 py-1 rounded-full bg-black/50 text-white text-xs font-medium">
            {session.peerUser.display_name} • {status === 'connected' ? formattedTime : status}
          </div>
        </div>

        {/* Call Controls */}
        <div className="p-5 bg-[#121821] flex items-center justify-center gap-4">
          {session.direction === 'incoming' && status === 'ringing' ? (
            <>
              <button
                onClick={acceptIncomingCall}
                className="px-6 py-3 rounded-full bg-emerald-500 hover:bg-emerald-600 text-white font-semibold text-sm flex items-center gap-2 cursor-pointer"
              >
                <Phone size={18} /> Accept
              </button>
              <button
                onClick={() => endCall(true)}
                className="px-6 py-3 rounded-full bg-red-500 hover:bg-red-600 text-white font-semibold text-sm flex items-center gap-2 cursor-pointer"
              >
                <PhoneOff size={18} /> Decline
              </button>
            </>
          ) : (
            <>
              <button
                onClick={toggleMic}
                className={`p-3.5 rounded-full cursor-pointer ${
                  micOn ? 'bg-[#202938] text-white' : 'bg-red-500/20 text-red-400'
                }`}
                title={micOn ? 'Mute Mic' : 'Unmute Mic'}
              >
                {micOn ? <Mic size={20} /> : <MicOff size={20} />}
              </button>

              {session.callType === 'video' && (
                <>
                  <button
                    onClick={toggleCamera}
                    className={`p-3.5 rounded-full cursor-pointer ${
                      camOn ? 'bg-[#202938] text-white' : 'bg-red-500/20 text-red-400'
                    }`}
                    title={camOn ? 'Turn Camera Off' : 'Turn Camera On'}
                  >
                    {camOn ? <Video size={20} /> : <VideoOff size={20} />}
                  </button>

                  <button
                    onClick={toggleScreenShare}
                    className={`p-3.5 rounded-full cursor-pointer ${
                      sharingScreen ? 'bg-[#7C5CFC] text-white' : 'bg-[#202938] text-white'
                    }`}
                    title="Share Screen"
                  >
                    <MonitorUp size={20} />
                  </button>
                </>
              )}

              <button
                onClick={() => endCall(true)}
                className="p-3.5 rounded-full bg-red-500 hover:bg-red-600 text-white cursor-pointer"
                title="End Call"
              >
                <PhoneOff size={20} />
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}