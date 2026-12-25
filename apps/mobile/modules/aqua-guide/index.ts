import { requireNativeModule } from 'expo';
import type { Guide } from './types';

export const guide = requireNativeModule<Guide>('AquaGuide');
export type { Finished, GuideEvents } from './types';
