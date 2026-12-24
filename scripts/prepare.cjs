const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const root = path.resolve(__dirname, '..');
const out = path.join(root, 'game', 'vendor');
fs.mkdirSync(out, {recursive:true});
for (const [src,dest] of [['build/three.min.js','three.min.js'],['examples/js/loaders/GLTFLoader.js','GLTFLoader.js'],['LICENSE','THREE-LICENSE.txt']])
  fs.copyFileSync(path.join(root,'node_modules','three',src),path.join(out,dest));
const game = fs.readFileSync(path.join(root,'game','index.html'));
const meta = {repository:process.env.GITHUB_REPOSITORY||'', version:Number(process.env.GITHUB_RUN_NUMBER||0),sha256:crypto.createHash('sha256').update(game).digest('hex')};
fs.writeFileSync(path.join(root,'release.json'),JSON.stringify(meta,null,2)+'\n');
