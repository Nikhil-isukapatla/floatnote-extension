/**
 * PostCSS configuration.
 * When building the Shadow DOM content script (FLOATNOTE_SHADOW=1),
 * convert `rem` units to fixed `px` (16px base) so host website `html { font-size }`
 * overrides never distort FloatNote's typography or spacing.
 */
const remToPxPlugin = () => ({
  postcssPlugin: 'floatnote-rem-to-px',
  Declaration(decl) {
    if (decl.value && decl.value.includes('rem')) {
      decl.value = decl.value.replace(/(-?\d*\.?\d+)rem\b/g, (_, num) => {
        const px = Math.round(parseFloat(num) * 16 * 1000) / 1000;
        return `${px}px`;
      });
    }
  },
});
remToPxPlugin.postcss = true;

module.exports = {
  plugins: [
    require('tailwindcss'),
    require('autoprefixer'),
    ...(process.env.FLOATNOTE_SHADOW === '1' ? [remToPxPlugin()] : []),
  ],
};
