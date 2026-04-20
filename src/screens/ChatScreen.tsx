import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RealtimeChannel } from '@supabase/supabase-js';
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useAuth } from '../context/AuthContext';
import { conversationId, supabase } from '../lib/supabase';
import type { Message, RootStackParamList } from '../types';

type Props = NativeStackScreenProps<RootStackParamList, 'Chat'>;

export default function ChatScreen({ navigation, route }: Props) {
  const { peer } = route.params;
  const { session } = useAuth();
  const me = session?.user.id ?? '';
  const convId = useMemo(() => conversationId(me, peer.id), [me, peer.id]);

  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const listRef = useRef<FlatList<Message>>(null);

  useLayoutEffect(() => {
    navigation.setOptions({
      title: peer.display_name ?? peer.email,
      headerRight: () => (
        <View style={{ flexDirection: 'row' }}>
          <Pressable
            onPress={() => navigation.navigate('Call', { peer, mode: 'audio' })}
            style={styles.headerBtn}
          >
            <Text style={styles.headerBtnText}>Call</Text>
          </Pressable>
          <Pressable
            onPress={() => navigation.navigate('Call', { peer, mode: 'video' })}
            style={[styles.headerBtn, { backgroundColor: '#27AE60' }]}
          >
            <Text style={styles.headerBtnText}>Video</Text>
          </Pressable>
        </View>
      ),
    });
  }, [navigation, peer]);

  useEffect(() => {
    let channel: RealtimeChannel | undefined;

    (async () => {
      const { data, error } = await supabase
        .from('messages')
        .select('*')
        .eq('conversation_id', convId)
        .order('created_at', { ascending: true })
        .limit(200);
      if (!error && data) setMessages(data as Message[]);
      setLoading(false);

      channel = supabase
        .channel(`messages:${convId}`)
        .on(
          'postgres_changes',
          {
            event: 'INSERT',
            schema: 'public',
            table: 'messages',
            filter: `conversation_id=eq.${convId}`,
          },
          (payload) => {
            const m = payload.new as Message;
            setMessages((prev) => (prev.some((p) => p.id === m.id) ? prev : [...prev, m]));
          },
        )
        .subscribe();
    })();

    return () => {
      if (channel) supabase.removeChannel(channel);
    };
  }, [convId]);

  useEffect(() => {
    if (messages.length > 0) {
      requestAnimationFrame(() => listRef.current?.scrollToEnd({ animated: true }));
    }
  }, [messages.length]);

  async function send() {
    const body = input.trim();
    if (!body || !me) return;
    setSending(true);
    const { error } = await supabase.from('messages').insert({
      conversation_id: convId,
      sender_id: me,
      recipient_id: peer.id,
      body,
    });
    setSending(false);
    if (!error) setInput('');
  }

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
    >
      {loading ? (
        <ActivityIndicator color="#ffffff" style={{ marginTop: 32 }} />
      ) : (
        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          renderItem={({ item }) => {
            const mine = item.sender_id === me;
            return (
              <View style={[styles.bubble, mine ? styles.mine : styles.theirs]}>
                <Text style={styles.bubbleText}>{item.body}</Text>
                <Text style={styles.bubbleTime}>
                  {new Date(item.created_at).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </Text>
              </View>
            );
          }}
          ListEmptyComponent={
            <Text style={styles.emptyText}>Say hi to {peer.display_name ?? peer.email}.</Text>
          }
        />
      )}

      <View style={styles.composer}>
        <TextInput
          style={styles.input}
          placeholder="Type a message"
          placeholderTextColor="#8A9BB0"
          value={input}
          onChangeText={setInput}
          multiline
        />
        <Pressable
          style={({ pressed }) => [styles.sendBtn, pressed && { opacity: 0.8 }]}
          onPress={send}
          disabled={sending || input.trim().length === 0}
        >
          <Text style={styles.sendText}>Send</Text>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0B1F3A' },
  list: { padding: 12, flexGrow: 1 },
  bubble: {
    maxWidth: '80%',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    marginVertical: 4,
  },
  mine: { backgroundColor: '#2F80ED', alignSelf: 'flex-end' },
  theirs: { backgroundColor: '#13294B', alignSelf: 'flex-start' },
  bubbleText: { color: '#ffffff', fontSize: 15 },
  bubbleTime: { color: 'rgba(255,255,255,0.6)', fontSize: 10, marginTop: 4, alignSelf: 'flex-end' },
  emptyText: { color: '#9FB3C8', textAlign: 'center', marginTop: 32 },
  composer: {
    flexDirection: 'row',
    padding: 10,
    backgroundColor: '#0B1F3A',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#13294B',
    alignItems: 'flex-end',
  },
  input: {
    flex: 1,
    backgroundColor: '#13294B',
    borderRadius: 20,
    color: '#ffffff',
    paddingHorizontal: 14,
    paddingVertical: 10,
    maxHeight: 120,
    fontSize: 15,
  },
  sendBtn: {
    marginLeft: 8,
    backgroundColor: '#2F80ED',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
  },
  sendText: { color: '#ffffff', fontWeight: '600' },
  headerBtn: {
    backgroundColor: '#2F80ED',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    marginLeft: 6,
  },
  headerBtnText: { color: '#ffffff', fontSize: 12, fontWeight: '600' },
});
