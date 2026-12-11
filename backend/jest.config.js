const swcTransform = ['@swc/jest', {
    jsc: {
        parser: { syntax: 'typescript' },
        target: 'es2022'
    },
    module: { type: 'commonjs' }
}];

const sharedProjectConfig = {
    testEnvironment: 'node',
    transform: { '^.+\\.ts$': swcTransform }
};

/** @type {import('jest').Config} */
module.exports = {
    // Coverage only runs with --coverage (npm run test:coverage / test:unit:coverage).
    coverageProvider: 'v8',
    collectCoverageFrom: [
        'app.ts',
        'src/**/*.ts',
        '!src/**/*.types.ts',
        '!src/**/*.d.ts',
        '!src/infra/db/migrations/**',
        '!src/infra/db/seeders/**'
    ],
    coverageDirectory: '<rootDir>/coverage',
    coverageReporters: ['html', 'text-summary'],
    // Baseline of the full run (all three projects), rounded down; raise it as coverage grows.
    coverageThreshold: {
        global: {
            statements: 75,
            branches: 92,
            functions: 61,
            lines: 75
        }
    },
    projects: [
        {
            ...sharedProjectConfig,
            displayName: 'unit',
            testMatch: ['<rootDir>/tests/unit/**/*.test.ts']
        },
        {
            ...sharedProjectConfig,
            displayName: 'integration',
            testMatch: ['<rootDir>/tests/integration/**/*.test.ts'],
            globalSetup: '<rootDir>/tests/integration/support/global-setup.ts',
            globalTeardown: '<rootDir>/tests/integration/support/global-teardown.ts',
            setupFilesAfterEnv: ['<rootDir>/tests/integration/support/close-connections.ts']
        },
        {
            ...sharedProjectConfig,
            displayName: 'contract',
            testMatch: ['<rootDir>/tests/contract/**/*.test.ts']
        }
    ]
};
