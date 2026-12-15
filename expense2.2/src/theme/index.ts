import { useColorScheme } from 'react-native';
import { useStore } from '../state/store';
import { setSetting } from '../db/repo';

type G = readonly [string, string];
const light = {
  dark: false,
  /** Clay Pop: soft cream and lilac, plump raised surfaces. */
  bg: ['#FBF4FF', '#EDE6FF', '#FFE9E4'] as readonly [string, string, string],
  text: '#2D2350', sub: '#5F5585', accent: '#6A45F0', onAccent: '#FFFFFF',
  glass: '#FDFBFF', glassStrong: '#FFFFFF', border: '#FFFFFF', edge: '#D3C9F2', shadow: 'rgba(91,63,192,0.18)',
  success: '#0B7A55', error: '#C22A57', warning: '#8A4B00', sheet: '#F3EDFF',
  cta: ['#8468FF', '#6A45F0'] as G, onCta: '#FFFFFF', ctaShadow: 'rgba(106,69,240,0.40)',
  gradients: [['#D9482A', '#F2603E'], ['#0B8A68', '#14A883'], ['#C2650B', '#E07B12'], ['#5B3BD6', '#8468FF']] as readonly G[],
  chart: ['#7C5CFF', '#17B890', '#FF6B93', '#FF9F43', '#3FA9F5', '#A78BFA'],
  orbs: ['#7C5CFF', '#FF8FAB'] as G, onCard: '#FFFFFF',
};
const dark: typeof light = {
  dark: true,
  /** Obsidian Gold: near-black with champagne metal. */
  bg: ['#1A1C23', '#0E0F13', '#0C0D11'],
  text: '#F2EFE8', sub: '#B7B2A6', accent: '#D9B26A', onAccent: '#1A1408',
  glass: '#1A1C23', glassStrong: '#23262F', border: 'rgba(217,178,106,0.22)', edge: '#3A3626', shadow: 'rgba(0,0,0,0.55)',
  success: '#3FD6AE', error: '#F0836F', warning: '#E8B25A', sheet: '#15171D',
  cta: ['#F3D9A0', '#C39548'], onCta: '#1A1408', ctaShadow: 'rgba(217,178,106,0.35)',
  gradients: [['#E26D5A', '#F0836F'], ['#2FBF9B', '#52D6B5'], ['#D9B26A', '#F3D9A0'], ['#8C9EFF', '#B4C0FF']],
  chart: ['#D9B26A', '#2FBF9B', '#E26D5A', '#8C9EFF', '#C084FC', '#8B93A7'],
  orbs: ['#D9B26A', '#2FBF9B'], onCard: '#1A1408',
};
export type Theme = typeof dark;

export const space = { xs: 4, s: 8, m: 12, l: 16, xl: 24 };
export const radius = { m: 18, l: 28, pill: 999 };

/** Flips between light and dark in one tap; the choice is saved. */
export function useToggleTheme() {
  const t = useTheme();
  const save = useStore((s) => s.mutate);
  return () => save((db) => setSetting(db, 'theme', t.dark ? 'light' : 'dark'));
}

export function useTheme(): Theme {
  const system = useColorScheme();
  const pref = useStore((s) => s.settings.theme ?? 'system');
  return (pref === 'system' ? system : pref) === 'dark' ? dark : light;
}
