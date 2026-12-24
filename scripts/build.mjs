import fs from 'node:fs';
const read=f=>fs.readFileSync(f,'utf8');
const pages={'/':['text/html',read('src/index.html')],'/app.js':['text/javascript',read('src/app.js')],'/style.css':['text/css',read('src/style.css')],'/icon.svg':['image/svg+xml',read('src/icon.svg')]};
fs.mkdirSync('dist/server',{recursive:true});
fs.mkdirSync('dist/.openai',{recursive:true});
if(fs.existsSync('.openai/hosting.json'))fs.copyFileSync('.openai/hosting.json','dist/.openai/hosting.json');
else fs.writeFileSync('dist/.openai/hosting.json','{}');
fs.cpSync('drizzle','dist/.openai/drizzle',{recursive:true});
fs.writeFileSync('dist/server/index.js',[read('src/demo.js'),read('worker/index.js'),'const pages='+JSON.stringify(pages)+';','const images='+read('src/images.json')+';'].join('\n'));
