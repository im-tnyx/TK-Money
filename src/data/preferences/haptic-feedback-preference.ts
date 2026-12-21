import { parseHapticFeedback } from '../../shared/preferences/haptic-feedback';
export { parseHapticFeedback } from '../../shared/preferences/haptic-feedback';
import { preferenceAdmission } from './preference-admission';
import AsyncStorage from '@react-native-async-storage/async-storage';

const HAPTIC_FEEDBACK_KEY = 'haptic-feedback-v1';


export const hapticFeedbackPreference = {
  async read(): Promise<boolean> {
    return parseHapticFeedback(await AsyncStorage.getItem(HAPTIC_FEEDBACK_KEY));
  },
  async write(enabled: boolean): Promise<void> {
    await preferenceAdmission.write(() => AsyncStorage.setItem(HAPTIC_FEEDBACK_KEY, enabled ? 'on' : 'off'));
  },
};
