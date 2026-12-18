import { forwardRef, type ComponentProps } from 'react';
import { Text } from '@react-three/drei';
import type { Mesh } from 'three';

export const FONT_DISPLAY = '/fonts/SpaceGrotesk-Bold.woff';
export const FONT_MEDIUM = '/fonts/SpaceGrotesk-Medium.woff';
export const FONT_MONO = '/fonts/JetBrainsMono-Medium.woff';

/** troika Text mesh: fillOpacity can be animated per frame without re-layout. */
export type TextMesh = Mesh & { fillOpacity: number };

/** Depth-tested, fog-affected 3D type (troika). */
export const Label3D = forwardRef<TextMesh, ComponentProps<typeof Text>>(function Label3D({ font = FONT_DISPLAY, ...props }, ref) {
  return <Text ref={ref as never} font={font} anchorX="center" anchorY="middle" {...props} />;
});
