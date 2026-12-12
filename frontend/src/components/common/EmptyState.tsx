import React from 'react';
import { View, Text, StyleSheet, StyleProp, ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AnimatedMascot, MascotMood } from './AnimatedMascot';
import { theme } from '../../theme';

interface EmptyStateProps {
  /** Kept for backwards compatibility; the mascot is shown instead of an icon. */
  icon?: keyof typeof Ionicons.glyphMap;
  mood?: MascotMood;
  title: string;
  /** Say why it's empty and what the user can do next. */
  message: string;
  titleColor?: string;
  messageColor?: string;
  style?: StyleProp<ViewStyle>;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  mood = 'thinking',
  title,
  message,
  titleColor = theme.colors.text,
  messageColor = theme.colors.textSecondary,
  style,
}) => (
  <View style={[styles.container, style]} accessible accessibilityLabel={`${title}. ${message}`}>
    <AnimatedMascot size={84} mood={mood} decorative style={styles.mascot} />
    <Text style={[styles.title, { color: titleColor }]}>{title}</Text>
    <Text style={[styles.message, { color: messageColor }]}>{message}</Text>
  </View>
);

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    paddingVertical: theme.spacing.xl,
    paddingHorizontal: theme.spacing.lg,
  },
  mascot: {
    marginBottom: theme.spacing.sm,
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: theme.spacing.xxs,
  },
  message: {
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
});

export default EmptyState;
