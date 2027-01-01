// Inline only these local ESM files for a file:// design review, with no external requests.
import { readFileSync } from 'node:fs'
const read = path => readFileSync(new URL(path, import.meta.url),'utf8')
const code = ['workspace','builder','links','demo'].map(name =>
  read(name+'.mjs').replace(/^import .* from '\.\/.*'$/gm,'').replace(/^export /gm,'')
).join('\n')
process.stdout.write(read('index.html').replace('<script type="module" src="./demo.mjs"></script>',
  () => '<script type="module">\n'+code+'</script>'))
