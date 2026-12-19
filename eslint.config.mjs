import antfu from '@antfu/eslint-config'

export default antfu({
  jsdoc: false,
  ignores: ['lib', 'cli.js'],
}, {
  rules: {
    'antfu/reasonable-newline': 'off',
    'jsdoc/no-unnecessary-type-assertion': 'off',
    'pnpm/yaml-enforce-settings': 'off',
  },
})
