import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { publicDataApi } from './server/api.mjs'

export default defineConfig(({ mode }) => {
  // 이름이 VITE_로 시작하지 않는 값은 브라우저 코드에 들어가지 않는다
  const { DATA_GO_KR_KEY, ITS_KEY } = loadEnv(mode, process.cwd(), '')
  return { plugins: [react(), publicDataApi({ airKey: DATA_GO_KR_KEY, itsKey: ITS_KEY })] }
})
