import { readFile } from 'node:fs/promises';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [{
    name: 'familyos-service-worker',
    apply: 'build',
    async generateBundle(_, bundle) {
      const source = await readFile(new URL('./service-worker.js', import.meta.url), 'utf8');
      const assets = Object.keys(bundle).filter(name => name.startsWith('assets/')).map(name => '/' + name);
      const cache = 'familyos-shell-' + assets.map(name => name.split('/').pop()).join('-');
      this.emitFile({ type: 'asset', fileName: 'sw.js',
        source: source.replace('__SHELL_CACHE__', JSON.stringify(cache))
          .replace('__BUILD_ASSETS__', JSON.stringify(assets)) });
    }
  }]
});
