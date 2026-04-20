import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from './supabase';
import type { CallSignal, CallSignalKind } from '../types';

export const ICE_SERVERS = [
  { urls: process.env.EXPO_PUBLIC_STUN_URL ?? 'stun:stun.l.google.com:19302' },
];

export function makeCallId(a: string, b: string): string {
  const [x, y] = [a, b].sort();
  return `${x}:${y}:${Date.now()}`;
}

export async function sendSignal(
  callId: string,
  senderId: string,
  recipientId: string,
  kind: CallSignalKind,
  payload: unknown,
): Promise<void> {
  await supabase.from('call_signals').insert({
    call_id: callId,
    sender_id: senderId,
    recipient_id: recipientId,
    kind,
    payload: payload as object | null,
  });
}

export function subscribeToSignals(
  callId: string,
  onSignal: (signal: CallSignal) => void,
): RealtimeChannel {
  return supabase
    .channel(`call_signals:${callId}`)
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'call_signals',
        filter: `call_id=eq.${callId}`,
      },
      (payload) => onSignal(payload.new as CallSignal),
    )
    .subscribe();
}
