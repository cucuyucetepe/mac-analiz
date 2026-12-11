import { useColorScheme } from 'react-native';

const light = {
  bg: '#F1F3EE', card: '#FFFFFF', ink: '#14211B', sub: '#5A6860', line: '#DDE2DB', accent: '#0B6B4B', onAccent: '#FFFFFF',
  soft: '#E4ECE5', model: '#3B4CCA', market: '#B26A00', warnBg: '#FFF3D6', warnInk: '#6B4700', win: '#1F8A54', draw: '#7A857E', loss: '#C0392B', track: '#E8ECE6',
};
const dark: typeof light = {
  bg: '#0F1613', card: '#18211D', ink: '#EAF1EC', sub: '#9DAAA3', line: '#2A352F', accent: '#4CC38A', onAccent: '#08150F',
  soft: '#22302A', model: '#8E9BFF', market: '#F0A93B', warnBg: '#3A2E12', warnInk: '#F5D899', win: '#3FB57A', draw: '#8A968F', loss: '#E5695C', track: '#26302B',
};
export type Theme = typeof light;
export const useTheme = (): Theme => (useColorScheme() === 'dark' ? dark : light);
