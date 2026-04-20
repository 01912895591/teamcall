export type Profile = {
  id: string;
  email: string;
  display_name: string | null;
  avatar_url: string | null;
  created_at: string;
};

export type Message = {
  id: string;
  conversation_id: string;
  sender_id: string;
  recipient_id: string;
  body: string;
  created_at: string;
};

export type CallMode = 'audio' | 'video';

export type CallSignalKind = 'offer' | 'answer' | 'ice' | 'hangup' | 'ring';

export type CallSignal = {
  id: string;
  call_id: string;
  sender_id: string;
  recipient_id: string;
  kind: CallSignalKind;
  payload: unknown;
  created_at: string;
};

export type RootStackParamList = {
  Splash: undefined;
  Login: undefined;
  Signup: undefined;
  Dashboard: undefined;
  Chat: { peer: Profile };
  Call: { peer: Profile; mode: CallMode; incomingCallId?: string };
  Profile: undefined;
};
