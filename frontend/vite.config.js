import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],

  // 환경 변수 파일은 저장소 맨 위 폴더에 하나만 둔다. VITE_로 시작하는 값만 브라우저에 전달된다.
  envDir: "..",

  server: {
    proxy: {
      "/api": "http://127.0.0.1:8000",
      "/course-archive": "http://127.0.0.1:8000",
    },
  },
});
