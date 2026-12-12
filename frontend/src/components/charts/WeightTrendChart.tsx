import React, { useId, useMemo, useState } from 'react';
import { LayoutChangeEvent, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Stop } from 'react-native-svg';
import { theme } from '../../theme';

export interface WeightPoint {
  label: string; // "MON"
  weight: number | null;
  isToday: boolean;
}

interface Props {
  points: WeightPoint[];
  target?: number | null;
  height?: number;
  labelColor: string;
  gridColor: string;
}

const PAD_X = 18;
const PAD_TOP = 30; // room for the value bubble above today's dot
const PAD_BOTTOM = 10;

/** Smooth monotone-ish curve through the points (cubic beziers with horizontal tangents). */
const smoothPath = (pts: { x: number; y: number }[]) => {
  if (pts.length === 0) return '';
  if (pts.length === 1) return `M${pts[0].x} ${pts[0].y}`;
  let d = `M${pts[0].x} ${pts[0].y}`;
  for (let i = 1; i < pts.length; i++) {
    const p0 = pts[i - 1];
    const p1 = pts[i];
    const mx = (p0.x + p1.x) / 2;
    d += ` C${mx} ${p0.y} ${mx} ${p1.y} ${p1.x} ${p1.y}`;
  }
  return d;
};

export const WeightTrendChart: React.FC<Props> = ({ points, target, height = 130, labelColor, gridColor }) => {
  const [width, setWidth] = useState(0);
  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);

  const areaId = `wtArea${useId().replace(/[^a-zA-Z0-9]/g, '')}`; // per-instance: SVG ids are global on web
  const model = useMemo(() => {
    const present = points.map((p, i) => ({ ...p, i })).filter((p) => p.weight !== null) as (WeightPoint & { i: number; weight: number })[];
    if (width === 0) return null;
    const values = present.map((p) => p.weight);
    // Only stretch the scale to include the goal line when it is close; a far-off goal would flatten the trend.
    const lo = values.length ? Math.min(...values) : 0;
    const hi = values.length ? Math.max(...values) : 0;
    const showTarget = !!target && values.length > 0 && target >= lo - 3 && target <= hi + 3;
    if (showTarget && target) values.push(target);
    let min = values.length ? Math.min(...values) : 0;
    let max = values.length ? Math.max(...values) : 1;
    if (max - min < 1) {
      min -= 0.75;
      max += 0.75;
    }
    const innerW = width - PAD_X * 2;
    const innerH = height - PAD_TOP - PAD_BOTTOM;
    const xAt = (i: number) => PAD_X + (points.length <= 1 ? innerW / 2 : (i * innerW) / (points.length - 1));
    const yAt = (w: number) => PAD_TOP + (1 - (w - min) / (max - min)) * innerH;
    const pts = present.map((p) => ({ x: xAt(p.i), y: yAt(p.weight), ...p }));
    const line = smoothPath(pts);
    const area =
      pts.length >= 2 ? `${line} L${pts[pts.length - 1].x} ${height - PAD_BOTTOM} L${pts[0].x} ${height - PAD_BOTTOM} Z` : '';
    return { pts, line, area, targetY: showTarget && target ? yAt(target) : null, xAt };
  }, [points, target, width, height]);

  return (
    <View onLayout={onLayout}>
      <View style={{ height }}>
        {model && (
          <Svg width={width} height={height}>
            <Defs>
              <LinearGradient id={areaId} x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={theme.colors.primary} stopOpacity={0.32} />
                <Stop offset="1" stopColor={theme.colors.primary} stopOpacity={0} />
              </LinearGradient>
            </Defs>

            {/* faint guide lines */}
            {[0.25, 0.6, 0.95].map((f) => (
              <Line key={f} x1={PAD_X} x2={width - PAD_X} y1={PAD_TOP + f * (height - PAD_TOP - PAD_BOTTOM) - 8} y2={PAD_TOP + f * (height - PAD_TOP - PAD_BOTTOM) - 8} stroke={gridColor} strokeWidth={1} />
            ))}

            {model.targetY !== null && model.pts.length > 0 && (
              <Line x1={PAD_X} x2={width - PAD_X} y1={model.targetY} y2={model.targetY} stroke={theme.colors.primary} strokeWidth={1.5} strokeDasharray="5 5" strokeOpacity={0.7} />
            )}

            {model.area ? <Path d={model.area} fill={`url(#${areaId})`} /> : null}
            {model.pts.length >= 2 && (
              <Path d={model.line} stroke={theme.colors.primary} strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round" fill="none" />
            )}

            {model.pts.map((p) => (
              <Circle
                key={p.i}
                cx={p.x}
                cy={p.y}
                r={p.isToday ? 6 : 4}
                fill="#FFFFFF"
                stroke={theme.colors.primary}
                strokeWidth={p.isToday ? 3.5 : 2.5}
              />
            ))}
          </Svg>
        )}

        {/* value bubble above today's dot (or the latest dot) */}
        {model &&
          (() => {
            const last = model.pts[model.pts.length - 1];
            if (!last) return null;
            const left = Math.min(Math.max(last.x - 26, 0), width - 52);
            return (
              <View style={[styles.bubble, { left, top: Math.max(0, last.y - 32) }]}>
                <Text style={styles.bubbleText}>{last.weight.toFixed(1)}</Text>
              </View>
            );
          })()}

        {model && model.pts.length === 0 && (
          <View style={styles.emptyOverlay} pointerEvents="none">
            <Text style={[styles.emptyText, { color: labelColor }]}>No weigh-ins this week</Text>
          </View>
        )}
      </View>

      {/* day labels, aligned under each point */}
      <View style={styles.labels}>
        {points.map((p, i) => (
          <Text
            key={i}
            style={[
              styles.label,
              { color: labelColor },
              p.isToday && styles.labelToday,
              model ? { left: model.xAt(i) - 18 } : null,
            ]}
          >
            {p.label}
          </Text>
        ))}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  bubble: {
    position: 'absolute',
    width: 52,
    alignItems: 'center',
    backgroundColor: '#14141E',
    paddingVertical: 4,
    borderRadius: 10,
  },
  bubbleText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  emptyOverlay: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  emptyText: { fontSize: 13, fontWeight: '600' },
  labels: { height: 20, marginTop: 4 },
  label: { position: 'absolute', width: 36, textAlign: 'center', fontSize: 10, fontWeight: '600', letterSpacing: 0.4 },
  labelToday: { color: theme.colors.primaryText, fontWeight: '800' },
});
