import React, { useId } from 'react';
import { StyleSheet, View, StyleProp, ViewStyle } from 'react-native';
import Svg, { Circle, Defs, Filter, FeGaussianBlur, G } from 'react-native-svg';

interface Props {
  radius?: number;
  style?: StyleProp<ViewStyle>;
  /** 'lines': faint thin rings. 'layers': solid bands, each ring a different green, like stacked paper. */
  variant?: 'lines' | 'layers';
  /** Ring centre in the 340x230 art space (defaults suit a left-edge glow). */
  cx?: number;
  cy?: number;
}

const LAYER_FILLS = ['#1D3A2B', '#21452F', '#265534', '#2B6739', '#32803F', '#3B9A47'];

/**
 * Layered, softly blurred green arcs for the back of a dark card.
 * Fills the parent (absolute) and clips to its rounded corners.
 */
export const ArcBackdrop: React.FC<Props> = ({ radius = 24, style, variant = 'lines', cx = -20, cy = 115 }) => {
  // SVG ids are global on web; a per-instance id keeps the blur when two screens with a backdrop overlap.
  const blurId = `arcBlur${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  return (
  <View pointerEvents="none" style={[StyleSheet.absoluteFillObject, { borderRadius: radius, overflow: 'hidden' }, style]}>
    <Svg width="100%" height="100%" viewBox="0 0 340 230" preserveAspectRatio="xMinYMid slice">
      <Defs>
        <Filter id={blurId} x="-10%" y="-10%" width="120%" height="120%">
          <FeGaussianBlur stdDeviation={variant === 'layers' ? 0.6 : 0.8} />
        </Filter>
      </Defs>
      <G filter={`url(#${blurId})`}>
        {variant === 'layers'
          ? [330, 280, 232, 186, 142, 100].map((r, i) => (
              <Circle
                key={r}
                cx={cx}
                cy={cy}
                r={r}
                fill={LAYER_FILLS[i]}
                stroke="rgba(150, 255, 150, 0.35)"
                strokeWidth={1.2}
              />
            ))
          : [330, 303, 276, 249, 222, 195, 168, 141, 114, 87, 60].map((r, i) => (
              <Circle
                key={r}
                cx={cx}
                cy={cy}
                r={r}
                fill={`rgba(23, 204, 23, ${0.012 + i * 0.003})`}
                stroke={`rgba(120, 255, 120, ${0.2 + (i % 2) * 0.12})`}
                strokeWidth={1.2}
              />
            ))}
      </G>
    </Svg>
  </View>
  );
};

export default ArcBackdrop;