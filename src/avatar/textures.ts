import * as THREE from 'three';
import type { Look } from '../contracts';

export type Face = 'idle' | 'blink' | 'talk' | 'shout' | 'happy' | 'focus' | 'love' | 'sad' | 'wow';

const cache = new Map<string, THREE.Texture>();

function painted(key: string, w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): THREE.Texture {
  const known = cache.get(key);
  if (known) return known;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext('2d')!);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  cache.set(key, texture);
  return texture;
}

function oval(g: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, color: string): void {
  g.fillStyle = color;
  g.beginPath();
  g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  g.fill();
}

function polygon(g: CanvasRenderingContext2D, color: string, points: [number, number][]): void {
  g.fillStyle = color;
  g.beginPath();
  points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.fill();
}

/** Supabase bolt: two mirrored blades. */
function bolt(g: CanvasRenderingContext2D, cx: number, cy: number, w: number, h: number, gold = false): void {
  const x = cx - w / 2;
  const y = cy - h / 2;
  polygon(g, gold ? '#e0a21b' : '#2aa870', [
    [x + w * 0.46, y + h],
    [x + w, y + h * 0.38],
    [x + w * 0.46, y + h * 0.38],
  ]);
  polygon(g, gold ? '#ffd94f' : '#3ecf8e', [
    [x + w * 0.54, y],
    [x, y + h * 0.62],
    [x + w * 0.54, y + h * 0.62],
  ]);
}

/** Wraps the head sphere. The face looks at u = 0.25, so it is centred on x = 128. */
export function faceTexture(skin: string, blush: string, face: Face): THREE.Texture {
  return painted(`face:${skin}:${face}`, 512, 256, (g) => {
    g.fillStyle = skin;
    g.fillRect(0, 0, 512, 256);
    const mid = 128;
    const eyeY = 122;
    const ink = '#22130f';

    for (const side of [-1, 1]) {
      const x = mid + side * 29;
      oval(g, mid + side * 50, 152, 13, 8, blush);
      g.strokeStyle = ink;
      g.lineCap = 'round';
      g.lineWidth = 7;
      g.beginPath();
      if (face === 'happy') {
        g.arc(x, eyeY + 8, 13, Math.PI * 1.1, Math.PI * 1.9);
        g.stroke();
      } else if (face === 'blink') {
        g.arc(x, eyeY - 6, 13, Math.PI * 0.15, Math.PI * 0.85);
        g.stroke();
      } else if (face === 'love') {
        oval(g, x - 8, eyeY - 6, 10, 10, '#e5304f');
        oval(g, x + 8, eyeY - 6, 10, 10, '#e5304f');
        polygon(g, '#e5304f', [[x - 17, eyeY - 2], [x + 17, eyeY - 2], [x, eyeY + 18]]);
      } else {
        const tall = face === 'focus' ? 12 : 18;
        oval(g, x, eyeY, 15, tall + 2, '#ffffff');
        oval(g, x - side * 2, eyeY + 1, 11.5, tall, ink);
        oval(g, x - side * 2 - 4, eyeY - tall * 0.42, 4.5, 5, '#ffffff');
      }
      // Brows
      g.lineWidth = 6;
      g.beginPath();
      const lift = face === 'focus' ? 24 : face === 'wow' ? 38 : 31;
      const slant = face === 'sad' ? 10 : 0;
      g.moveTo(x - 12, eyeY - lift + (face === 'focus' && side > 0 ? 6 : 0) + (side < 0 ? slant : 0));
      g.lineTo(x + 12, eyeY - lift + (face === 'focus' && side < 0 ? 6 : 0) + (side > 0 ? slant : 0));
      g.stroke();
    }

    const mouthY = 160;
    const lips = '#7a231f';
    if (face === 'idle' || face === 'blink') {
      g.strokeStyle = lips;
      g.lineWidth = 6.5;
      g.beginPath();
      g.arc(mid, mouthY - 13, 17, Math.PI * 0.16, Math.PI * 0.84);
      g.stroke();
    } else if (face === 'sad') {
      g.strokeStyle = lips;
      g.lineWidth = 6.5;
      g.beginPath();
      g.arc(mid, mouthY + 13, 15, Math.PI * 1.18, Math.PI * 1.82);
      g.stroke();
      oval(g, mid + 40, eyeY + 27, 6, 9, '#6cc6ff');
    } else if (face === 'wow') {
      oval(g, mid, mouthY + 2, 11, 14, lips);
    } else if (face === 'talk' || face === 'focus') {
      oval(g, mid, mouthY, 9, 8, lips);
    } else {
      // Wide open smile with teeth and tongue.
      g.save();
      g.beginPath();
      g.arc(mid, mouthY - 9, 21, 0, Math.PI);
      g.closePath();
      g.clip();
      g.fillStyle = lips;
      g.fillRect(mid - 24, mouthY - 10, 48, 34);
      g.fillStyle = '#ffffff';
      g.fillRect(mid - 24, mouthY - 10, 48, 7);
      oval(g, mid, mouthY + 11, 12, 7, '#f0736a');
      g.restore();
    }
  });
}

export const BLACK_CLOTH = '#2b2b31';
export const LIGHT_CLOTH = '#eceafc';

export function clothColor(look: Look): string {
  if (look.top === 'plain') return look.shirt;
  return look.top === 'tee_light' ? LIGHT_CLOTH : BLACK_CLOTH;
}

/** Wraps the torso: chest centred on x = 128, back on the seam at x = 0 and 256. */
export function shirtTexture(look: Look): THREE.Texture {
  const key = look.top === 'plain' ? `shirt:${look.shirt}` : `shirt:${look.top}`;
  return painted(key, 256, 128, (g) => {
    const { top } = look;
    g.fillStyle = clothColor(look);
    g.fillRect(0, 0, 256, 128);
    const dark = top === 'plain' || top === 'tee_light' ? 'rgba(40,20,50,.2)' : 'rgba(0,0,0,.5)';
    const light = 'rgba(255,255,255,.16)';
    // Hem, collar and cloth folds
    g.fillStyle = dark;
    g.fillRect(0, 117, 256, 4);
    g.fillRect(0, 12, 256, 5);
    for (const x of [72, 184, 20, 236]) polygon(g, dark, [[x, 60], [x + 7, 112], [x - 3, 112]]);
    polygon(g, light, [[94, 34], [102, 34], [98, 108], [92, 108]]);

    if (top === 'plain') {
      g.fillStyle = dark;
      g.fillRect(126, 17, 4, 34);
      for (const y of [24, 35, 46]) oval(g, 128, y, 3.5, 3.5, '#ffffff');
      return;
    }
    if (top === 'hoodie') {
      g.fillStyle = 'rgba(255,255,255,.1)';
      g.beginPath();
      g.moveTo(100, 94);
      g.lineTo(156, 94);
      g.lineTo(166, 116);
      g.lineTo(90, 116);
      g.fill();
      g.fillStyle = '#ffffff';
      g.fillRect(114, 14, 4, 26);
      g.fillRect(138, 14, 4, 26);
    }
    bolt(g, 128, top === 'hoodie' ? 66 : 62, 46, 58);
    for (const x of [0, 256]) bolt(g, x, 62, 60, 76);
  });
}

/** Wraps the cap dome, with the bolt above the visor. */
export function capTexture(gold: boolean): THREE.Texture {
  return painted(`cap:${gold}`, 512, 256, (g) => {
    g.fillStyle = BLACK_CLOTH;
    g.fillRect(0, 0, 512, 256);
    g.fillStyle = 'rgba(255,255,255,.13)';
    for (let i = 0; i < 6; i++) g.fillRect(i * 85.3 + 41, 0, 3, 256);
    bolt(g, 128, 148, 92, 138, gold);
  });
}

export function strawTexture(): THREE.Texture {
  return painted('straw', 256, 128, (g) => {
    g.fillStyle = '#f3d88f';
    g.fillRect(0, 0, 256, 128);
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 32; x++) {
        if ((x + y) % 2) continue;
        g.fillStyle = y % 3 === 0 ? '#dcb565' : '#e8c679';
        g.fillRect(x * 8, y * 8, 8, 8);
      }
    }
  });
}
