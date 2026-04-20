import React from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

export default function SplashScreen() {
  return (
    <View style={styles.container}>
      <Text style={styles.logo}>TeamCall</Text>
      <Text style={styles.tagline}>Business calling & messaging</Text>
      <ActivityIndicator color="#ffffff" style={styles.spinner} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0B1F3A',
  },
  logo: {
    color: '#ffffff',
    fontSize: 40,
    fontWeight: '700',
    letterSpacing: 1,
  },
  tagline: {
    color: '#9FB3C8',
    marginTop: 8,
    fontSize: 14,
  },
  spinner: {
    marginTop: 32,
  },
});
