import { useColorScheme } from 'react-native';
import { useStore } from '../state/store';

const light = {
  dark: false,
  bg: ['#F4F5FA', '#E7E9F2', '#D9DCE8'] as readonly [string, string, string],
  text: '#1A1C2B', sub: '#545A73', accent: '#B8125A', onAccent: '#FFFFFF',
  glass: '#F9FAFD', glassStrong: '#FFFFFF', border: '#FFFFFF', edge: '#C6CADB', shadow: 'rgba(70,76,120,0.10)',
  success: '#08702F', error: '#B00E18', warning: '#8A4B00', sheet: '#EEF0F7',
};
const dark: typeof light = {
  dark: true,
  bg: ['#171A28', '#121421', '#0C0E18'],
  text: '#F4F5FA', sub: '#B4B9CE', accent: '#FF6FA8', onAccent: '#1D0713',
  glass: '#212538', glassStrong: '#2A2F47', border: '#353B57', edge: '#070810', shadow: 'rgba(0,0,0,0.30)',
  success: '#5EE08A', error: '#FF8A8F', warning: '#FFC266', sheet: '#191C2C',
};
export type Theme = typeof dark;

export const space = { xs: 4, s: 8, m: 12, l: 16, xl: 24 };
export const radius = { m: 16, l: 24, pill: 999 };
/** Signature gradients: pink, teal, orange, violet. */
export const gradients = [
  ['#B8125A', '#E8437F'], ['#0B6E78', '#1C9C9A'], ['#B4480C', '#E0701F'], ['#4B2FB0', '#7B5BE0'],
] as const;
export const chartColors = ['#E0266F', '#14A3A8', '#F08A2C', '#7B5BE0', '#3B82F6', '#94A3B8'];

export function useTheme(): Theme {
  const system = useColorScheme();
  const pref = useStore((s) => s.settings.theme ?? 'system');
  return (pref === 'system' ? system : pref) === 'dark' ? dark : light;
}
