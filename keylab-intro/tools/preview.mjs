import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startStaticServer } from './server.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../src');
try {
  const { server, origin } = await startStaticServer(root, 4173);
  console.log('KEYLAB 独立宣传站：' + origin);
  console.log('按 Ctrl+C 停止本地预览。');
  const stop = () => server.close(() => process.exit(0));
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
} catch (error) {
  console.error('无法启动 KEYLAB 本地预览：', error.message);
  process.exitCode = 1;
}
