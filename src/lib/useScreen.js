import { useWindowDimensions } from 'react-native';

// A phone turned sideways is still a phone: show the same layout as upright.
export function usePhoneLandscape() {
  const { width, height } = useWindowDimensions();
  return height < 500 && width > height;
}

export function useLayoutWidth() {
  const { width } = useWindowDimensions();
  return usePhoneLandscape() ? Math.min(width, 430) : width;
}

// Keeps the upright look centred when a phone is sideways.
export function usePhoneColumn() {
  return usePhoneLandscape() ? { width: '100%', maxWidth: 520, alignSelf: 'center' } : null;
}
