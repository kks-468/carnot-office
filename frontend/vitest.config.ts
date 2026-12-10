import { defineConfig } from 'vitest/config';
import path from 'node:path';

// 화면 계산 함수 테스트 (npm test)
export default defineConfig({
  resolve: { alias: { '@': path.resolve(__dirname, 'src') } },
  test: { environment: 'jsdom', setupFiles: ['src/test/setup.ts'], include: ['src/**/*.test.ts'] },
});
