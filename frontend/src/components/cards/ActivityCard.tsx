import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

interface ActivityCardProps {
  title: string;
  /** "when • how long", e.g. "Today • 50 min". The second part (if any) is shown as a pill. */
  subtitle: string;
  icon: string;
  iconColor?: string;
  onPress?: () => void;
  style?: ViewStyle;
  dark?: boolean;
}

export const ActivityCard: React.FC<ActivityCardProps> = ({
  title,
  subtitle,
  icon,
  iconColor = '#17CC17',
  onPress,
  style,
  dark = false,
}) => {
  const [when, ...rest] = subtitle.split('•').map((s) => s.trim()).filter(Boolean);
  const detail = rest.join(' • ');
  const isToday = (when || '').toLowerCase() === 'today';

  return (
    <TouchableOpacity accessibilityRole="button"
      activeOpacity={0.85}
      style={[styles.container, dark && { backgroundColor: '#1E293B' }, style]}
      onPress={onPress}
      disabled={!onPress}
    >
      <View style={[styles.iconContainer, { backgroundColor: `${iconColor}24` }]}>
        <Ionicons name={icon as any} size={22} color={iconColor} />
      </View>

      <View style={styles.info}>
        <Text style={[styles.title, dark && { color: '#F8FAFC' }]} numberOfLines={2}>{title}</Text>
        <View style={styles.metaRow}>
          <View style={styles.whenRow}>
            <Ionicons name="time-outline" size={13} color={isToday ? '#0B8A0B' : dark ? '#94A3B8' : '#6B7280'} />
            <Text style={[styles.when, isToday && styles.whenToday, dark && !isToday && { color: '#94A3B8' }]}>{when}</Text>
          </View>
          {detail ? (
            <View style={styles.pill}>
              <Text style={styles.pillText}>{detail}</Text>
            </View>
          ) : null}
        </View>
      </View>

      <View style={styles.done}>
        <Ionicons name="checkmark" size={16} color="#FFFFFF" />
      </View>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    padding: 14,
    gap: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 2,
  },
  iconContainer: {
    width: 48,
    height: 48,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  info: {
    flex: 1,
  },
  title: {
    fontSize: 15,
    fontWeight: '700',
    color: '#1F2937',
    marginBottom: 6,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  whenRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  when: {
    fontSize: 12,
    fontWeight: '600',
    color: '#6B7280',
  },
  whenToday: {
    color: '#0B8A0B',
    fontWeight: '800',
  },
  pill: {
    backgroundColor: 'rgba(23, 204, 23, 0.14)',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  pillText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#0B8A0B',
  },
  done: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#17CC17',
    alignItems: 'center',
    justifyContent: 'center',
  },
});