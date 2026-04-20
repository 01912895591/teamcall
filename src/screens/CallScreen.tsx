import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RealtimeChannel } from '@supabase/supabase-js';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import {
  mediaDevices,
  RTCIceCandidate,
  RTCPeerConnection,
  RTCSessionDescription,
  RTCView,
  type MediaStream,
} from 'react-native-webrtc';
import { useAuth } from '../context/AuthContext';
import { ICE_SERVERS, makeCallId, sendSignal, subscribeToSignals } from '../lib/webrtc';
import type { RootStackParamList } from '../types';

type Props = NativeStackScreenProps<RootStackParamList, 'Call'>;

export default function CallScreen({ navigation, route }: Props) {
  const { peer, mode, incomingCallId } = route.params;
  const { session } = useAuth();
  const me = session?.user.id ?? '';
  const isCaller = !incomingCallId;
  const callId = useMemo(
    () => incomingCallId ?? makeCallId(me, peer.id),
    [incomingCallId, me, peer.id],
  );

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const channelRef = useRef<RealtimeChannel | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);

  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [status, setStatus] = useState<string>(isCaller ? 'Calling…' : 'Incoming call');
  const [muted, setMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const stream = await mediaDevices.getUserMedia({
          audio: true,
          video: mode === 'video' ? { facingMode: 'user' } : false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        localStreamRef.current = stream;
        setLocalStream(stream);

        const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
        pcRef.current = pc;

        stream.getTracks().forEach((track) => pc.addTrack(track, stream));

        // @ts-expect-error: react-native-webrtc event typings
        pc.ontrack = (event: { streams: MediaStream[] }) => {
          if (event.streams && event.streams[0]) {
            setRemoteStream(event.streams[0]);
            setStatus('Connected');
          }
        };

        // @ts-expect-error: react-native-webrtc event typings
        pc.onicecandidate = (event: { candidate: RTCIceCandidate | null }) => {
          if (event.candidate) {
            void sendSignal(callId, me, peer.id, 'ice', event.candidate.toJSON());
          }
        };

        channelRef.current = subscribeToSignals(callId, async (signal) => {
          if (signal.sender_id === me) return;
          if (signal.kind === 'offer' && !isCaller) {
            await pc.setRemoteDescription(
              new RTCSessionDescription(signal.payload as { type: RTCSdpType; sdp: string }),
            );
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            await sendSignal(callId, me, peer.id, 'answer', answer);
            setStatus('Connecting…');
          } else if (signal.kind === 'answer' && isCaller) {
            await pc.setRemoteDescription(
              new RTCSessionDescription(signal.payload as { type: RTCSdpType; sdp: string }),
            );
            setStatus('Connecting…');
          } else if (signal.kind === 'ice') {
            try {
              await pc.addIceCandidate(new RTCIceCandidate(signal.payload as RTCIceCandidateInit));
            } catch (err) {
              // eslint-disable-next-line no-console
              console.warn('addIceCandidate failed', err);
            }
          } else if (signal.kind === 'hangup') {
            cleanup();
            navigation.goBack();
          }
        });

        if (isCaller) {
          await sendSignal(callId, me, peer.id, 'ring', { mode });
          const offer = await pc.createOffer({});
          await pc.setLocalDescription(offer);
          await sendSignal(callId, me, peer.id, 'offer', offer);
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        Alert.alert('Call error', message);
        navigation.goBack();
      }
    })();

    return () => {
      cancelled = true;
      cleanup();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [callId]);

  function cleanup() {
    if (channelRef.current) {
      void (async () => {
        try {
          // best-effort; ignored if already gone
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          (channelRef.current as any)?.unsubscribe?.();
        } catch {}
      })();
      channelRef.current = null;
    }
    const stream = localStreamRef.current;
    if (stream) {
      stream.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    if (pcRef.current) {
      try {
        pcRef.current.close();
      } catch {}
      pcRef.current = null;
    }
  }

  async function handleHangup() {
    try {
      await sendSignal(callId, me, peer.id, 'hangup', null);
    } catch {}
    cleanup();
    navigation.goBack();
  }

  function toggleMute() {
    const stream = localStreamRef.current;
    if (!stream) return;
    const next = !muted;
    stream.getAudioTracks().forEach((t) => (t.enabled = !next));
    setMuted(next);
  }

  function toggleCamera() {
    const stream = localStreamRef.current;
    if (!stream) return;
    const next = !cameraOff;
    stream.getVideoTracks().forEach((t) => (t.enabled = !next));
    setCameraOff(next);
  }

  return (
    <View style={styles.root}>
      {mode === 'video' && remoteStream ? (
        <RTCView streamURL={remoteStream.toURL()} style={styles.remoteVideo} objectFit="cover" />
      ) : (
        <View style={styles.audioPlaceholder}>
          <View style={styles.bigAvatar}>
            <Text style={styles.bigAvatarText}>
              {(peer.display_name ?? peer.email).slice(0, 1).toUpperCase()}
            </Text>
          </View>
          <Text style={styles.peerName}>{peer.display_name ?? peer.email}</Text>
          <Text style={styles.status}>{status}</Text>
        </View>
      )}

      {mode === 'video' && localStream ? (
        <RTCView
          streamURL={localStream.toURL()}
          style={styles.localVideo}
          objectFit="cover"
          mirror
        />
      ) : null}

      {mode === 'video' && remoteStream ? (
        <View style={styles.statusOverlay}>
          <Text style={styles.status}>{status}</Text>
        </View>
      ) : null}

      <View style={styles.controls}>
        <Pressable
          onPress={toggleMute}
          style={[styles.controlBtn, muted && styles.controlBtnActive]}
        >
          <Text style={styles.controlText}>{muted ? 'Unmute' : 'Mute'}</Text>
        </Pressable>
        {mode === 'video' && (
          <Pressable
            onPress={toggleCamera}
            style={[styles.controlBtn, cameraOff && styles.controlBtnActive]}
          >
            <Text style={styles.controlText}>{cameraOff ? 'Cam on' : 'Cam off'}</Text>
          </Pressable>
        )}
        <Pressable onPress={handleHangup} style={[styles.controlBtn, styles.hangupBtn]}>
          <Text style={styles.controlText}>End</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000000' },
  remoteVideo: { flex: 1, backgroundColor: '#000000' },
  localVideo: {
    position: 'absolute',
    top: 40,
    right: 16,
    width: 110,
    height: 160,
    backgroundColor: '#111111',
    borderRadius: 12,
    overflow: 'hidden',
  },
  audioPlaceholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0B1F3A',
  },
  bigAvatar: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: '#2F80ED',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bigAvatarText: { color: '#ffffff', fontSize: 48, fontWeight: '700' },
  peerName: { color: '#ffffff', fontSize: 22, fontWeight: '600', marginTop: 16 },
  status: { color: '#9FB3C8', marginTop: 4 },
  statusOverlay: {
    position: 'absolute',
    top: 40,
    left: 16,
    backgroundColor: 'rgba(0,0,0,0.4)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  controls: {
    position: 'absolute',
    bottom: 40,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'center',
  },
  controlBtn: {
    backgroundColor: '#13294B',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderRadius: 30,
    marginHorizontal: 6,
  },
  controlBtnActive: { backgroundColor: '#2F80ED' },
  hangupBtn: { backgroundColor: '#EB5757' },
  controlText: { color: '#ffffff', fontWeight: '600' },
});
