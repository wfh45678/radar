import React, { createContext, useContext, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { ConfigProvider, theme } from 'antd';

// Shared by the console, overlays rendered under <body>, and the chart canvas.
const palettes = {
  blue:   { accent: '#325ff5', page: '#f4f6fc', ink: '#162341', muted: '#64718b', line: '#e4e9f3', tint: '#edf3ff', hero: '#0a2064', glow: '#285cfa', beam: '#72eeff' },
  jade:   { accent: '#007e70', page: '#f1f7f5', ink: '#11382f', muted: '#547069', line: '#dae8e3', tint: '#e0f5ee', hero: '#033635', glow: '#008e80', beam: '#85ffce' },
  violet: { accent: '#7542de', page: '#f7f5fc', ink: '#2b2047', muted: '#706585', line: '#e7e1f1', tint: '#f1ebff', hero: '#291357', glow: '#763ee1', beam: '#ffb9ef' },
  night:  { accent: '#85acff', page: '#0d1321', ink: '#e7eeff', muted: '#a1afc9', line: '#2b374f', tint: '#253657', hero: '#060d21', glow: '#214481', beam: '#7ae6ff', dark: true },
};
export const ThemeContext = createContext(null);
export const useAppearance = () => useContext(ThemeContext);
export const themeChoices = [...Object.keys(palettes), 'auto'];
const key = 'radar-theme';
const scheme = window.matchMedia('(prefers-color-scheme: dark)');
const validChoice = value => themeChoices.includes(value) ? value : 'blue';

function readChoice() {
  try { return validChoice(localStorage.getItem(key)); }
  catch { return 'blue'; }
}

function makeTheme(p) {
  const surface = p.dark ? '#161f31' : '#ffffff';
  const primary = p.dark ? '#4874e5' : p.accent;
  return {
    algorithm: p.dark ? theme.darkAlgorithm : theme.defaultAlgorithm,
    token: {
      colorPrimary: primary, colorInfo: primary, colorLink: p.accent,
      colorBgContainer: surface, colorBgElevated: p.dark ? '#1d283e' : surface,
      colorBgLayout: p.page, colorText: p.ink, colorTextSecondary: p.muted,
      colorBorderSecondary: p.line, colorBorder: p.dark ? '#40506b' : '#d6deea',
      colorTextPlaceholder: p.dark ? '#8d9bb4' : '#8895ab',
      fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif',
      borderRadius: 8, borderRadiusLG: 14,
    },
    components: {
      Table: { headerBg: p.page, headerColor: p.muted, headerSplitColor: 'transparent', rowHoverBg: p.tint },
      Button: { primaryShadow: 'none', defaultShadow: 'none', fontWeight: 500 },
      Menu: { horizontalItemSelectedColor: p.accent, itemColor: p.muted },
    },
  };
}

export function AppearanceProvider({ locale, children }) {
  const [choice, setChoice] = useState(readChoice);
  const [dark, setDark] = useState(scheme.matches);
  const name = choice === 'auto' ? (dark ? 'night' : 'blue') : choice;
  const palette = palettes[name];
  const config = useMemo(() => makeTheme(palette), [palette]);

  useEffect(() => {
    const syncSystem = e => setDark(e.matches);
    const syncTabs = e => {
      if (e.key === key || e.key === null) setChoice(readChoice());
    };
    scheme.addEventListener('change', syncSystem);
    window.addEventListener('storage', syncTabs);
    return () => {
      scheme.removeEventListener('change', syncSystem);
      window.removeEventListener('storage', syncTabs);
    };
  }, []);

  useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = name;
    root.style.colorScheme = palette.dark ? 'dark' : 'light';
    const vars = { ...palette, surface: config.token.colorBgContainer, font: config.token.fontFamily };
    for (const [k, v] of Object.entries(vars)) {
      if (typeof v === 'string') root.style.setProperty(`--${k}`, v);
    }
    // Static Modal.confirm and message APIs live outside the router's provider.
    ConfigProvider.config({ holderRender: node => <ConfigProvider theme={config} locale={locale}>{node}</ConfigProvider> });
  }, [name, palette, config, locale]);

  function choose(value) {
    setChoice(value);
    try { localStorage.setItem(key, value); } catch { /* Keep this tab usable without persistence. */ }
  }
  return (
    <ThemeContext.Provider value={{ choice, choose, palette, palettes }}>
      <ConfigProvider locale={locale} theme={config}>{children}</ConfigProvider>
    </ThemeContext.Provider>
  );
}
