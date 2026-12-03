# Pôster — Demo Day

Dois tamanhos do mesmo pôster, os dois com uma página só, texto vetorial
(não é imagem) e **nenhuma letra abaixo de 20 pt**, em Arial.

| Arquivo | Tamanho | Quando usar |
|---|---|---|
| `CodeQuest-Poster-A0.pdf` | **A0 retrato — 841 × 1189 mm** | é o que o `guia_poster.md` manda por escrito |
| `CodeQuest-Poster-800x950.pdf` | **800 × 950 mm** | é a medida do `TEMPLATE_POSTER_PORTFOLIO.pptx` |

As prévias em PNG (`*-previa.png`) servem para conferir sem abrir o PDF.

| Outros arquivos | O que é |
|---|---|
| `poster.html` | a fonte do pôster (HTML + CSS + o diagrama em SVG) |
| `img/` | logo da Católica, capturas do jogo e os QR Codes |
| `pdf.mjs` · `prev.mjs` | geradores (usam o Chrome instalado + `puppeteer-core` da raiz) |

## Regerar depois de editar o `poster.html`

Precisa do Chrome instalado e de `npm install` feito na raiz do projeto.

```powershell
cd poster; node pdf.mjs 841mm 1189mm CodeQuest-Poster-A0.pdf 1 1
```

```powershell
cd poster; node pdf.mjs 800mm 950mm CodeQuest-Poster-800x950.pdf 1 1 800x950
```

```powershell
cd poster; node prev.mjs 841mm 1189mm CodeQuest-Poster-A0-previa.png 0.42 1 1
```

```powershell
cd poster; node prev.mjs 800mm 950mm CodeQuest-Poster-800x950-previa.png 0.5 1 1 800x950
```

Os argumentos são: largura, altura, arquivo de saída, (nas prévias, a escala da
imagem), `--k` (escala das fontes), `--km` (escala de margens e espaçamentos) e,
por último, o **formato**. Passar `800x950` liga o bloco de ajustes
`html[data-formato="800x950"]` lá no fim do `<style>`, que reduz cabeçalho,
figuras e tipos sem deixar nada cair abaixo de 20 pt — é diferente de só
encolher tudo por `--k`, que furaria o mínimo.

Ao gerar, o script avisa a sobra de cada coluna em pixels. **Negativo quer dizer
que transbordou** — nesse caso diminua `--figw` no bloco do formato, ou corte texto.

## QR Codes

| QR | Destino |
|---|---|
| Jogar agora | https://code-quest-bot-beep.vercel.app |
| Código-fonte | https://github.com/BrunoFranzosi230/CodeQuest |
| Documentação | https://github.com/BrunoFranzosi230/CodeQuest/wiki |

Os três foram lidos de volta a partir dos **dois** pôsteres renderizados em
tamanho de impressão, e os três endereços responderam 200.

Existe também `img/qr-espelho.png`, apontando para
https://brunofranzosi230.github.io/CodeQuest/ — é o espelho no GitHub Pages,
caso seja preciso tirar a Vercel do QR principal.
