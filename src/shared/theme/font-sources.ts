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
  nunito: {
    Nunito_200ExtraLight: require('../assets/fonts/nunito/Nunito_200ExtraLight.ttf'),
    Nunito_300Light: require('../assets/fonts/nunito/Nunito_300Light.ttf'),
    Nunito_400Regular: require('../assets/fonts/nunito/Nunito_400Regular.ttf'),
    Nunito_500Medium: require('../assets/fonts/nunito/Nunito_500Medium.ttf'),
    Nunito_600SemiBold: require('../assets/fonts/nunito/Nunito_600SemiBold.ttf'),
    Nunito_700Bold: require('../assets/fonts/nunito/Nunito_700Bold.ttf'),
  },
};
