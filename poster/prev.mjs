// Gera uma prévia em PNG do pôster, para conferir sem abrir o PDF.
// Uso:  node prev.mjs <largura> <altura> <saída.png> [escala-imagem] [escala-fonte] [escala-margem]
//   ex: node prev.mjs 841mm 1189mm CodeQuest-Poster-A0-previa.png 0.42 1 1
import { createRequire } from 'node:module';
import path from 'node:path';

const DIR = path.resolve('.').split(path.sep).join('/') + '/';
const require = createRequire(DIR + '../package.json');
const puppeteer = require('puppeteer-core');

const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const [w = '841mm', h = '1189mm', out = 'previa.png', escala = '0.42', k = '1', km = '1', formato = ''] = process.argv.slice(2);

const browser = await puppeteer.launch({
  executablePath: CHROME, headless: 'new',
  args: ['--no-sandbox', '--allow-file-access-from-files', '--hide-scrollbars']
});
const page = await browser.newPage();
await page.goto('file:///' + DIR + 'poster.html', { waitUntil: 'networkidle0' });
await page.evaluate((W, H, K, KM, F) => {
  const r = document.documentElement.style;
  r.setProperty('--W', W); r.setProperty('--H', H);
  r.setProperty('--k', K); r.setProperty('--km', KM);
  if (F) document.documentElement.dataset.formato = F;
}, w, h, k, km, formato);
await new Promise(r => setTimeout(r, 1000));

const caixa = await page.evaluate(() => {
  const r = document.querySelector('.poster').getBoundingClientRect();
  return { w: Math.round(r.width), h: Math.round(r.height) };
});
await page.setViewport({ width: caixa.w, height: caixa.h, deviceScaleFactor: Number(escala) });
await new Promise(r => setTimeout(r, 600));
await page.screenshot({ path: DIR + out });
await browser.close();
console.log('Prévia gerada:', out, `(${Math.round(caixa.w * escala)} × ${Math.round(caixa.h * escala)} px)`);
