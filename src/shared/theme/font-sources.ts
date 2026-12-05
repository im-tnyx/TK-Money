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
  comfortaa: {
    Comfortaa_300Light: require('../assets/fonts/comfortaa/Comfortaa_300Light.ttf'),
    Comfortaa_400Regular: require('../assets/fonts/comfortaa/Comfortaa_400Regular.ttf'),
    Comfortaa_500Medium: require('../assets/fonts/comfortaa/Comfortaa_500Medium.ttf'),
    Comfortaa_600SemiBold: require('../assets/fonts/comfortaa/Comfortaa_600SemiBold.ttf'),
    Comfortaa_700Bold: require('../assets/fonts/comfortaa/Comfortaa_700Bold.ttf'),
  },
};
