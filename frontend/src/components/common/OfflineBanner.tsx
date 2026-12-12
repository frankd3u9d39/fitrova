import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AnimatedMascot } from './AnimatedMascot';
import { theme } from '../../theme';
import { config } from '../../config';
import { networkStatus } from '../../services/network/networkStatus';

/**
 * Shown when requests are failing because the device is offline.
 * Explains what happened and offers a specific next step (Try again).
 * It hides itself as soon as any request succeeds.
 */
export const OfflineBanner: React.FC = () => {
  const insets = useSafeAreaInsets();
  const [online, setOnline] = useState(networkStatus.isOnline());
  const [checking, setChecking] = useState(false);

  useEffect(() => networkStatus.subscribe(setOnline), []);

  if (online) return null;

  const retry = async () => {
    setChecking(true);
    try {
      // Any HTTP response (even 404) proves we're online; the fetch wrapper updates the store.
      await fetch(config.apiBaseUrl, { method: 'HEAD' });
    } catch {
      // Still offline; banner stays.
    } finally {
      setChecking(false);
    }
  };

  return (
    <View
      style={[styles.banner, { paddingTop: insets.top + theme.spacing.sm }]}
      accessibilityRole="alert"
      accessibilityLiveRegion="assertive"
    >
      <AnimatedMascot size={34} mood="sad" decorative />
      <Text style={styles.message}>You're offline. Some features won't work until you reconnect.</Text>
      <TouchableOpacity
        onPress={retry}
        disabled={checking}
        accessibilityRole="button"
        accessibilityLabel="Try connecting again"
        accessibilityState={{ busy: checking, disabled: checking }}
        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        style={styles.retry}
      >
        {checking ? (
          <ActivityIndicator size="small" color={theme.colors.onPrimary} />
        ) : (
          <Text style={styles.retryText}>Try again</Text>
        )}
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  banner: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 9999,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
    paddingHorizontal: theme.spacing.md,
    paddingBottom: theme.spacing.sm,
    backgroundColor: theme.colors.gray[800], // white text on this is >12:1
  },
  message: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
  },
  retry: {
    minHeight: 36,
    minWidth: 72,
    paddingHorizontal: theme.spacing.md,
    borderRadius: theme.borderRadius.full,
    backgroundColor: theme.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  retryText: {
    color: theme.colors.onPrimary,
    fontSize: 13,
    fontWeight: '700',
  },
});
