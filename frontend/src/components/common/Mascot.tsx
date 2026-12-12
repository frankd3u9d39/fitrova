import React from 'react';
import { Image, ImageStyle, StyleProp } from 'react-native';
import { MASCOT_DATA_URI } from '../../assets/mascotBase64';

interface MascotProps {
  size?: number;
  style?: StyleProp<ImageStyle>;
}

/** Buffy, the Fitrova mascot (base64-embedded, so it needs no asset bundling). */
export const Mascot: React.FC<MascotProps> = ({ size = 64, style }) => (
  <Image
    source={{ uri: MASCOT_DATA_URI }}
    style={[{ width: size, height: size }, style]}
    resizeMode="contain"
    accessibilityLabel="Buffy"
  />
);

export default Mascot;
