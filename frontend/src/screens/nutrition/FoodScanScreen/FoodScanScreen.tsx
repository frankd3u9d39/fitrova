import React, { useState, useEffect, useRef } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  ActivityIndicator,
  Dimensions,
  Image,
  Alert,
  Linking,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Camera, CameraView, useCameraPermissions } from 'expo-camera';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { theme } from '../../../theme';
import { ArrowBadge } from '../../../components/buttons/Button';
import { BlurView } from 'expo-blur';
import * as Animatable from 'react-native-animatable';
import { RootStackParamList } from '../../../navigation/types';

const { width, height } = Dimensions.get('window');

type FoodScanRouteProp = RouteProp<RootStackParamList, 'FoodScan'>;

export const FoodScanScreen = () => {
  const route = useRoute<FoodScanRouteProp>();
  const userId = route.params?.userId || 1;
  const [permission, requestPermission] = useCameraPermissions();
  const [isScanning, setIsScanning] = useState(false);
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const cameraRef = useRef<any>(null);
  const navigation = useNavigation<any>();

  if (!permission) {
    // Camera permissions are still loading
    return <View />;
  }

  if (!permission.granted) {
    // Camera permissions are not granted yet
    return (
      <View style={[styles.container, { justifyContent: 'center', alignItems: 'center', padding: 24 }]}>
        <Ionicons name="camera-outline" size={64} color={theme.colors.primary || '#17CC17'} style={{ marginBottom: 20 }} />
        <Text style={{ textAlign: 'center', color: '#fff', fontSize: 16, fontWeight: '600', marginBottom: 24, lineHeight: 22 }}>
          We need your permission to show the camera
        </Text>
        <TouchableOpacity accessibilityRole="button" onPress={async () => {
          const res = await requestPermission();
          if (!res.granted) {
            Alert.alert(
              'Camera Access Required',
              'Fitrova needs camera access to scan meals. Please enable it in your device settings.',
              [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Open Settings', onPress: () => Linking.openSettings() }
              ]
            );
          }
        }} style={styles.permissionButton}>
          <Text style={styles.permissionButtonText} numberOfLines={1}>Grant Permission</Text>
          <ArrowBadge size={38} />
        </TouchableOpacity>
      </View>
    );
  }

  const takePicture = async () => {
    if (cameraRef.current) {
      try {
        const photo = await cameraRef.current.takePictureAsync({
          quality: 0.7,
          base64: true,
        });
        setCapturedImage(photo.uri);
        setIsScanning(true);
        
        // Navigate immediately - FoodResultScreen will handle the API call and loading state
        navigation.navigate('FoodResult', { 
          imageUri: photo.uri,
          base64: photo.base64,
          userId
        });
        
        // Reset scanning state if we ever come back
        setTimeout(() => setIsScanning(false), 500);
      } catch (error) {
        console.error('Error taking picture:', error);
      }
    }
  };

  return (
    <View style={styles.container}>
      {!capturedImage ? (
        <View style={styles.container}>
          <CameraView style={styles.camera} ref={cameraRef} facing="back" />
          <SafeAreaView style={[StyleSheet.absoluteFill, styles.overlay]}>
            <View style={styles.header}>
              <TouchableOpacity accessibilityLabel="Close" hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} accessibilityRole="button" onPress={() => navigation.goBack()} style={styles.closeButton}>
                <Ionicons name="close" size={28} color="#fff" />
              </TouchableOpacity>
              <Text style={styles.headerTitle}>Scan Meal</Text>
              <View style={{ width: 40 }} />
            </View>

            <View style={styles.scannerContainer}>
              <View style={styles.scannerFrame}>
                <View style={[styles.corner, styles.topLeft]} />
                <View style={[styles.corner, styles.topRight]} />
                <View style={[styles.corner, styles.bottomLeft]} />
                <View style={[styles.corner, styles.bottomRight]} />
              </View>
              <Text style={styles.instructionText}>
                Center your meal in the frame
              </Text>
            </View>

            <View style={styles.footer}>
              <TouchableOpacity accessibilityLabel="Take photo" hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} accessibilityRole="button" style={styles.captureButton} onPress={takePicture}>
                <View style={styles.captureButtonInner} />
              </TouchableOpacity>
            </View>
          </SafeAreaView>
        </View>
      ) : (
        <View style={styles.container}>
          <Image source={{ uri: capturedImage }} style={styles.camera} />
          <BlurView intensity={80} tint="dark" style={StyleSheet.absoluteFill}>
            <View style={styles.scanningOverlay}>
              <Animatable.View 
                animation="pulse" 
                iterationCount="infinite" 
                style={styles.scanningCircle}
              >
                <Ionicons name="sparkles" size={40} color={theme.colors.primary} />
              </Animatable.View>
              <Text style={styles.scanningText}>Analyzing your meal...</Text>
              <Text style={styles.scanningSubtext}>Our AI is identifying ingredients and nutrients</Text>
              
              <ActivityIndicator size="large" color={theme.colors.primary} style={{ marginTop: 30 }} />
            </View>
          </BlurView>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000',
  },
  camera: {
    flex: 1,
  },
  overlay: {
    flex: 1,
    justifyContent: 'space-between',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 20,
  },
  headerTitle: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '600',
  },
  closeButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(0,0,0,0.3)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  scannerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  scannerFrame: {
    width: width * 0.7,
    height: width * 0.7,
    position: 'relative',
  },
  corner: {
    position: 'absolute',
    width: 40,
    height: 40,
    borderColor: theme.colors.primary || '#17CC17',
  },
  topLeft: {
    top: 0,
    left: 0,
    borderTopWidth: 4,
    borderLeftWidth: 4,
    borderTopLeftRadius: 20,
  },
  topRight: {
    top: 0,
    right: 0,
    borderTopWidth: 4,
    borderRightWidth: 4,
    borderTopRightRadius: 20,
  },
  bottomLeft: {
    bottom: 0,
    left: 0,
    borderBottomWidth: 4,
    borderLeftWidth: 4,
    borderBottomLeftRadius: 20,
  },
  bottomRight: {
    bottom: 0,
    right: 0,
    borderBottomWidth: 4,
    borderRightWidth: 4,
    borderBottomRightRadius: 20,
  },
  instructionText: {
    color: '#fff',
    marginTop: 30,
    fontSize: 16,
    textAlign: 'center',
    backgroundColor: 'rgba(0,0,0,0.5)',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 20,
    overflow: 'hidden',
  },
  footer: {
    height: 150,
    justifyContent: 'center',
    alignItems: 'center',
  },
  captureButton: {
    width: 80,
    height: 80,
    borderRadius: 40,
    borderWidth: 4,
    borderColor: '#fff',
    justifyContent: 'center',
    alignItems: 'center',
  },
  captureButtonInner: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#fff',
  },
  permissionButton: {
    backgroundColor: theme.colors.primary || '#17CC17',
    height: 52,
    paddingLeft: 22,
    paddingRight: 7,
    gap: 16,
    borderRadius: 999,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    alignSelf: 'center',
  },
  permissionButtonText: {
    color: '#14141E',
    fontWeight: '700',
    textAlign: 'left',
  },
  scanningOverlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 40,
  },
  scanningCircle: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: 'rgba(23, 204, 23, 0.2)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 24,
  },
  scanningText: {
    color: '#fff',
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 8,
  },
  scanningSubtext: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: 16,
    textAlign: 'center',
  },
});
