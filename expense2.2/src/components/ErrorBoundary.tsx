import React from 'react';
import { Pressable, Text, View } from 'react-native';

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { /* Deliberately not logged: errors may contain financial data. */ }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: '#EEF0FC' }}>
        <Text style={{ fontSize: 18, textAlign: 'center', color: '#171923' }}>Something went wrong. Your saved data is safe.</Text>
        <Pressable accessibilityRole="button" onPress={() => this.setState({ failed: false })}><Text style={{ padding: 16, color: '#3B1E82', fontWeight: '700' }}>Try again</Text></Pressable>
      </View>
    );
  }
}
