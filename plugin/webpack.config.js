const path = require('path');

module.exports = {
  entry: './src/index.jsx',
  output: {
    filename: 'bundle.js',
    path: path.resolve(__dirname, 'dist'),
  },
  // UXP uses its own module system — target 'web' is closest
  target: 'web',
  resolve: {
    extensions: ['.js', '.jsx'],
    // UXP globals — tell webpack not to polyfill Node built-ins
    fallback: {
      fs: false,
      path: false,
      os: false,
      crypto: false,
    },
  },
  module: {
    rules: [
      {
        test: /\.(js|jsx)$/,
        exclude: /node_modules/,
        use: {
          loader: 'babel-loader',
          options: {
            presets: [
              ['@babel/preset-env', { targets: { chrome: '102' } }],
              ['@babel/preset-react', { runtime: 'automatic' }],
            ],
          },
        },
      },
      {
        test: /\.css$/,
        use: ['style-loader', 'css-loader'],
      },
    ],
  },
  externals: {
    // UXP modules — accessed as require('uxp') at runtime, not bundled
    uxp: 'commonjs uxp',
    ppro: 'commonjs ppro',
    photoshop: 'commonjs photoshop',
  },
};
