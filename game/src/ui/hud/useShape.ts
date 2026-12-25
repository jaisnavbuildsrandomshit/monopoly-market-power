import { useSyncExternalStore } from 'react';
import { onGlass, shapeNow, type Shape } from './shape';

export const useShape = (): Shape => useSyncExternalStore(onGlass, shapeNow, shapeNow);
