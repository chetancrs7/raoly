export default {
  extends: ['@commitlint/config-conventional'],
  rules: {
    'type-enum': [
      2,
      'always',
      [
        'feat',
        'fix',
        'chore',
        'docs',
        'refactor',
        'style',
        'remove',
        'test',
        'perf',
        'ci',
        'build',
        'revert',
      ],
    ],
    'subject-case': [0], // allow any case in subject
  },
};
