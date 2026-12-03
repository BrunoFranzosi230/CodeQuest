// Gera o PDF do pôster a partir de poster.html, usando o Chrome instalado.
// Uso:  node pdf.mjs <largura> <altura> <saída.pdf> [escala-fonte] [escala-margem]
//   ex: node pdf.mjs 841mm 1189mm CodeQuest-Poster-A0.pdf 1 1
import { createRequire } from 'node:module';
import path from 'node:path';

const DIR = path.resolve('.').split(path.sep).join('/') + '/';
const require = createRequire(DIR + '../package.json');
const puppeteer = require('puppeteer-core');

const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const [w = '841mm', h = '1189mm', out = 'CodeQuest-Poster-A0.pdf', k = '1', km = '1', formato = ''] = process.argv.slice(2);

const browser = await puppeteer.launch({
  executablePath: CHROME, headless: 'new',
  args: ['--no-sandbox', '--allow-file-access-from-files']
});
const page = await browser.newPage();
page.on('pageerror', e => console.log('ERRO NA PÁGINA:', e.message.slice(0, 200)));
await page.goto('file:///' + DIR + 'poster.html', { waitUntil: 'networkidle0' });
await page.evaluate((W, H, K, KM, F) => {
  const r = document.documentElement.style;
  r.setProperty('--W', W); r.setProperty('--H', H);
  r.setProperty('--k', K); r.setProperty('--km', KM);
  if (F) document.documentElement.dataset.formato = F;
}, w, h, k, km, formato);
await new Promise(r => setTimeout(r, 1200));

// Avisa se alguma coluna transbordou a área útil
const sobra = await page.evaluate(() => {
  const m = document.querySelector('main').getBoundingClientRect();
  return [...document.querySelectorAll('.col')]
    .map(c => Math.round(m.bottom - c.lastElementChild.getBoundingClientRect().bottom));
});
console.log('Sobra em cada coluna (px, negativo = transbordou):', sobra.join(' · '));

await page.pdf({ path: DIR + out, width: w, height: h, printBackground: true, pageRanges: '1' });
await browser.close();
console.log('PDF gerado:', out, `(${w} × ${h})`);
