/**
 * Babel config — consumed by Jest (via babel-jest) for transforming JSX/ESM in
 * tests. Webpack does NOT use this file; it passes its presets inline in
 * webpack.config.js, so the two toolchains stay independent.
 */
module.exports = {
  presets: [
    ['@babel/preset-env', { targets: { node: 'current' } }],
    ['@babel/preset-react', { runtime: 'automatic' }],
  ],
};
