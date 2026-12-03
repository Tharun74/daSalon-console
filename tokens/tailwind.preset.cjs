/**
 * da Salon Console Tailwind preset (OPTIONAL: for layout utilities only).
 *
 * Components are styled by NotionKit classes (vendor/notionkit). Use Tailwind
 * only for flex/grid/gap/padding/width wrappers. Every value here resolves to
 * a CSS variable from notionkit.css or tokens/tokens.css, and the default
 * palette, shadows, radii and fonts are REPLACED (not extended) so that
 * off-system values cannot be used by accident.
 *
 * tailwind.config.cjs:
 *   module.exports = { presets: [require('./tokens/tailwind.preset.cjs')], content: ['./src/**\/*.{ts,tsx}'] }
 */
const hues = ['gray', 'brown', 'orange', 'yellow', 'green', 'blue', 'purple', 'pink', 'red'];
const v = (name) => `var(${name})`;

const hueColors = Object.fromEntries(
  hues.map((h) => [
    h,
    {
      DEFAULT: v(`--nk-color-${h}`),
      tint: v(`--nk-tint-${h}`),
      tag: v(`--nk-tag-${h}-bg`),
      'tag-text': v(`--nk-tag-${h}-text`),
    },
  ])
);

module.exports = {
  theme: {
    // REPLACED, not extended
    colors: {
      transparent: 'transparent',
      current: 'currentColor',
      bg: {
        DEFAULT: v('--nk-bg'),
        sidebar: v('--nk-bg-sidebar'),
        hover: v('--nk-bg-hover'),
        active: v('--nk-bg-active'),
        callout: v('--nk-bg-callout'),
        card: v('--nk-bg-card'),
        input: v('--nk-bg-input'),
        code: v('--nk-bg-code'),
      },
      text: {
        DEFAULT: v('--nk-text'),
        secondary: v('--nk-text-secondary'),
        tertiary: v('--nk-text-tertiary'),
        sidebar: v('--nk-text-sidebar'),
      },
      border: { DEFAULT: v('--nk-border'), strong: v('--nk-border-strong') },
      accent: { DEFAULT: v('--nk-accent'), on: v('--nk-on-accent') },
      danger: v('--nk-danger'),
      due: {
        overdue: v('--ds-due-overdue'),
        today: v('--ds-due-today'),
        upcoming: v('--ds-due-upcoming'),
        none: v('--ds-due-none'),
      },
      ...hueColors,
    },
    fontFamily: { sans: v('--nk-font'), mono: v('--nk-font-mono') },
    fontSize: {
      meta: ['12px', { lineHeight: '16px' }],
      ui: ['14px', { lineHeight: '20px' }],
      body: ['16px', { lineHeight: '1.5' }],
      h3: ['20px', { lineHeight: '1.3' }],
      h2: ['24px', { lineHeight: '1.3' }],
      h1: ['30px', { lineHeight: '1.3' }],
      'peek-title': ['32px', { lineHeight: '1.2' }],
      'page-title': ['40px', { lineHeight: '1.2' }],
    },
    borderRadius: {
      none: '0',
      tag: v('--ds-radius-tag'),
      DEFAULT: v('--nk-radius'),
      card: v('--ds-radius-card'),
      popover: v('--ds-radius-popover'),
      overlay: v('--ds-radius-overlay'),
      full: v('--ds-radius-round'),
    },
    boxShadow: {
      none: 'none',
      card: v('--nk-shadow-card'),
      btn: v('--nk-shadow-btn'),
      menu: v('--nk-shadow-menu'),
    },
    spacing: {
      0: '0', px: '1px', 0.5: '2px', 1: '4px', 1.5: '6px', 2: '8px', 2.5: '10px', 3: '12px',
      3.5: '14px', 4: '16px', 5: '20px', 6: '24px', 8: '32px', 10: '40px', 12: '48px',
      16: '64px', 24: '96px', 30: '120px',
      rail: v('--ds-rail-width'), sidebar: v('--nk-sidebar-width'), peek: v('--nk-peek-width'),
    },
    screens: { md: '860px', lg: '1280px' }, // 1280 only for the Related rail
    extend: {},
  },
  corePlugins: { preflight: false }, // NotionKit ships its own scoped reset
};
