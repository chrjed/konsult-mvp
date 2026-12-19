import { defineConfig } from 'vitest/config';

// Egen konfiguration så att testerna körs från projektroten (vite.config.ts har root src/client).
export default defineConfig({
  test: { include: ['src/**/*.test.ts', 'tests/**/*.test.ts'] },
});
