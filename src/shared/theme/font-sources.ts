// Direct asset paths avoid unused package faces. Only the selected family loads at startup.
// Keep these registered names aligned with app-font.ts.
export const fontFamilySources = {
  inter: {
    Inter_200ExtraLight: require('@expo-google-fonts/inter/200ExtraLight/Inter_200ExtraLight.ttf'),
    Inter_300Light: require('@expo-google-fonts/inter/300Light/Inter_300Light.ttf'),
    Inter_400Regular: require('@expo-google-fonts/inter/400Regular/Inter_400Regular.ttf'),
    Inter_500Medium: require('@expo-google-fonts/inter/500Medium/Inter_500Medium.ttf'),
    Inter_600SemiBold: require('@expo-google-fonts/inter/600SemiBold/Inter_600SemiBold.ttf'),
    Inter_700Bold: require('@expo-google-fonts/inter/700Bold/Inter_700Bold.ttf'),
  },
  manrope: {
    Manrope_200ExtraLight: require('@expo-google-fonts/manrope/200ExtraLight/Manrope_200ExtraLight.ttf'),
    Manrope_300Light: require('@expo-google-fonts/manrope/300Light/Manrope_300Light.ttf'),
    Manrope_400Regular: require('@expo-google-fonts/manrope/400Regular/Manrope_400Regular.ttf'),
    Manrope_500Medium: require('@expo-google-fonts/manrope/500Medium/Manrope_500Medium.ttf'),
    Manrope_600SemiBold: require('@expo-google-fonts/manrope/600SemiBold/Manrope_600SemiBold.ttf'),
    Manrope_700Bold: require('@expo-google-fonts/manrope/700Bold/Manrope_700Bold.ttf'),
  },
};
