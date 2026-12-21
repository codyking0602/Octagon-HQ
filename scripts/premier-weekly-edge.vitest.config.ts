import {defineConfig} from 'vitest/config';
export default defineConfig({
 test:{
  include:['scripts/premier-weekly-edge-*.ci.ts'],
  environment:'node',
  // Do not load application DOM mocks or run the HTTP test in normal shards.
  setupFiles:[],
  testTimeout:60000,
  fileParallelism:false,
 },
});
