import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Dữ liệu và tiến độ lấy từ API (apps/api). Khi dev, Vite chuyển /api sang server API ở cổng 3000.
export default defineConfig({
  plugins: [react()],
  server: { proxy: { '/api': 'http://localhost:3000' } },
});
