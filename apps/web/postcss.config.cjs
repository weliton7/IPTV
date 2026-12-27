// Sintaxe/prefixos para o piso de Chromium 53 (webOS 4.0 / Tizen 5.5).
module.exports = {
  plugins: {
    'postcss-preset-env': {
      stage: 3,
      features: {
        'nesting-rules': false
      }
    }
  }
};
