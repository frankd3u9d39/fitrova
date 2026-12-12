import React from 'react';
import { TouchableOpacity, Text, StyleSheet, ActivityIndicator, View, ViewStyle, TextStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { theme } from '../../theme';

interface ButtonProps {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost';
  disabled?: boolean;
  loading?: boolean;
  style?: ViewStyle | ViewStyle[];
  textStyle?: TextStyle | TextStyle[];
  icon?: React.ReactNode;
  /** Show the dark circle with the diagonal arrow on the right. Defaults to true (not shown for ghost). */
  showArrow?: boolean;
  /** Screen-reader label; defaults to `title`. Set when the title alone is ambiguous. */
  accessibilityLabel?: string;
}

// Pill button: bold label on the left, dark circle with a diagonal arrow on the right.
export const ARROW_CIRCLE_COLOR = '#14141E';

export const ArrowBadge = ({ loading = false, size = 40 }: { loading?: boolean; size?: number }) => (
  <View style={[styles.arrowCircle, { width: size, height: size, borderRadius: size / 2 }]}>
    {loading ? (
      <ActivityIndicator size="small" color="#FFFFFF" />
    ) : (
      <Ionicons
        name="arrow-forward"
        size={Math.round(size * 0.5)}
        color="#FFFFFF"
        style={{ transform: [{ rotate: '-45deg' }] }}
      />
    )}
  </View>
);

export const Button = ({
  title,
  onPress,
  variant = 'primary',
  disabled = false,
  loading = false,
  style,
  textStyle,
  icon,
  showArrow = true,
  accessibilityLabel,
}: ButtonProps) => {
  const getVariantStyles = () => {
    switch (variant) {
      case 'secondary':
        return { button: styles.secondary, text: styles.secondaryText };
      case 'outline':
        return { button: styles.outline, text: styles.outlineText };
      case 'ghost':
        return { button: styles.ghost, text: styles.ghostText };
      default:
        return { button: styles.primary, text: styles.primaryText };
    }
  };

  const currentStyles = getVariantStyles();
  const isGhost = variant === 'ghost';
  const withArrow = showArrow && !isGhost;

  return (
    <TouchableOpacity
      style={[
        styles.button,
        withArrow ? styles.withArrow : styles.centered,
        currentStyles.button,
        disabled && styles.disabled,
        style,
        // Keep the label-left / arrow-right layout even when a screen's style sets justifyContent.
        withArrow && styles.arrowLayout,
      ]}
      onPress={onPress}
      disabled={disabled || loading}
      activeOpacity={0.8}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || title}
      accessibilityState={{ disabled: disabled || loading, busy: loading }}
    >
      {withArrow ? (
        <>
          <View style={styles.labelRow}>
            {icon && <>{icon}</>}
            <Text style={[styles.text, currentStyles.text, textStyle]} numberOfLines={1}>
              {title}
            </Text>
          </View>
          <ArrowBadge loading={loading} />
        </>
      ) : loading ? (
        <ActivityIndicator color={currentStyles.text.color as string} />
      ) : (
        <>
          {icon && <>{icon}</>}
          <Text style={[styles.text, currentStyles.text, textStyle]}>{title}</Text>
        </>
      )}
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  button: {
    height: 56,
    minHeight: 44, // minimum comfortable touch target
    borderRadius: theme.borderRadius.full,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
  },
  withArrow: {
    justifyContent: 'space-between',
    paddingLeft: theme.spacing.xl,
    paddingRight: 8,
  },
  arrowLayout: {
    justifyContent: 'space-between',
    paddingRight: 8,
  },
  centered: {
    justifyContent: 'center',
    paddingHorizontal: theme.spacing.xl,
  },
  labelRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
  },
  arrowCircle: {
    backgroundColor: ARROW_CIRCLE_COLOR,
    justifyContent: 'center',
    alignItems: 'center',
  },
  text: {
    ...theme.typography.button,
    fontWeight: '700',
  },
  primary: {
    backgroundColor: theme.colors.primary,
    shadowColor: theme.colors.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  primaryText: {
    color: theme.colors.onPrimary, // dark on green = 8.4:1 (white was 2.2:1)
  },
  secondary: {
    backgroundColor: theme.colors.surface,
    borderWidth: 1.5,
    borderColor: theme.colors.border,
  },
  secondaryText: {
    color: theme.colors.text,
  },
  outline: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  outlineText: {
    color: theme.colors.textSecondary,
  },
  ghost: {
    backgroundColor: 'transparent',
    height: 'auto',
    paddingHorizontal: 0,
  },
  ghostText: {
    color: theme.colors.primaryText,
  },
  disabled: {
    opacity: 0.5,
  },
});
