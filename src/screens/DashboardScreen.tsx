import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import type { Profile, RootStackParamList } from '../types';

type Props = NativeStackScreenProps<RootStackParamList, 'Dashboard'>;

export default function DashboardScreen({ navigation }: Props) {
  const { session, signOut } = useAuth();
  const [contacts, setContacts] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!session) return;
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .neq('id', session.user.id)
      .order('created_at', { ascending: false });
    if (!error && data) setContacts(data as Profile[]);
    setLoading(false);
    setRefreshing(false);
  }, [session]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const unsubscribe = navigation.addListener('focus', load);
    return unsubscribe;
  }, [navigation, load]);

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <View>
          <Text style={styles.hello}>Hello,</Text>
          <Text style={styles.name}>{session?.user.email}</Text>
        </View>
        <Pressable onPress={signOut} style={styles.signOutBtn}>
          <Text style={styles.signOutText}>Sign out</Text>
        </Pressable>
      </View>

      <Text style={styles.sectionTitle}>Teammates</Text>

      {loading ? (
        <ActivityIndicator color="#ffffff" style={{ marginTop: 32 }} />
      ) : (
        <FlatList
          data={contacts}
          keyExtractor={(item) => item.id}
          contentContainerStyle={contacts.length === 0 ? styles.emptyContainer : undefined}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                load();
              }}
              tintColor="#ffffff"
            />
          }
          ListEmptyComponent={
            <Text style={styles.emptyText}>
              No teammates yet. Invite coworkers to sign up — they&apos;ll appear here.
            </Text>
          }
          renderItem={({ item }) => (
            <Pressable
              style={({ pressed }) => [styles.card, pressed && { opacity: 0.8 }]}
              onPress={() => navigation.navigate('Chat', { peer: item })}
            >
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>
                  {(item.display_name ?? item.email).slice(0, 1).toUpperCase()}
                </Text>
              </View>
              <View style={styles.cardBody}>
                <Text style={styles.cardName}>{item.display_name ?? item.email}</Text>
                <Text style={styles.cardEmail}>{item.email}</Text>
              </View>
              <View style={styles.actions}>
                <Pressable
                  onPress={() => navigation.navigate('Call', { peer: item, mode: 'audio' })}
                  style={styles.actionBtn}
                >
                  <Text style={styles.actionText}>Call</Text>
                </Pressable>
                <Pressable
                  onPress={() => navigation.navigate('Call', { peer: item, mode: 'video' })}
                  style={[styles.actionBtn, styles.videoBtn]}
                >
                  <Text style={styles.actionText}>Video</Text>
                </Pressable>
              </View>
            </Pressable>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0B1F3A', padding: 16 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  hello: { color: '#9FB3C8', fontSize: 14 },
  name: { color: '#ffffff', fontSize: 18, fontWeight: '600' },
  signOutBtn: {
    backgroundColor: '#13294B',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  signOutText: { color: '#ffffff', fontSize: 13 },
  sectionTitle: { color: '#ffffff', fontSize: 16, fontWeight: '600', marginBottom: 10 },
  emptyContainer: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  emptyText: { color: '#9FB3C8', textAlign: 'center' },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#13294B',
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#2F80ED',
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarText: { color: '#ffffff', fontSize: 18, fontWeight: '700' },
  cardBody: { flex: 1, marginLeft: 12 },
  cardName: { color: '#ffffff', fontSize: 15, fontWeight: '600' },
  cardEmail: { color: '#9FB3C8', fontSize: 12, marginTop: 2 },
  actions: { flexDirection: 'row' },
  actionBtn: {
    backgroundColor: '#2F80ED',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    marginLeft: 6,
  },
  videoBtn: { backgroundColor: '#27AE60' },
  actionText: { color: '#ffffff', fontSize: 12, fontWeight: '600' },
});
