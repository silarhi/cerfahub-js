import { defineConfig } from 'vitest/config'

export default defineConfig({
    test: {
        coverage: {
            include: ['src/**'],
            exclude: ['src/**/*.test.ts', 'src/test-support.ts'],
            reporter: ['text', 'clover'],
        },
    },
})
