# Drive Economy

Economizador inteligente de Google Drive. **Não apaga arquivo importante.** Comprime no navegador e manda o original para a lixeira (ou renomeia para `.backup`).

> Economize até 70% do seu Google Drive sem apagar nenhum arquivo importante.

Este diretório é um app Next.js **independente**. Copie a pasta `drive-economy` para um repositório novo e trate-a como a raiz do projeto.

No NovaDrive ele também roda no mesmo site, em **`/driveEconomy`** (landing), **`/driveEconomy/dashboard`** (app). Não é um segundo servidor — por isso não crasha o OAuth nem o ffmpeg.

Domínio sugerido no repo separado: `driveeconomy.vercel.app`

---

## O que é (e o que não é)

Não é um limpador tipo Filerev. É um **economizador que comprime sem apagar**.

Dor: Drive lotado (15 GB acabou), medo de apagar duplicado, não quer pagar Google One (~R$ 9,99/mês nos 100 GB).

Público inicial: agências, produtoras, fotógrafos, arquitetos, empresas com NF/contrato em PDF, Gmail lotado por causa do Drive.

---

## O que já está pronto

### Reaproveitado do NovaDrive
- OAuth Google (GIS + `GOOGLE_CLIENT_ID`)
- Leitura de cota
- Listagem de arquivos (scan paginado)
- PNG/JPG → AVIF (qualidade alta) ou WebP 0.92; fica o menor se encolher
- Vídeo no browser com ffmpeg.wasm (AV1 CRF 32 na mesma resolução, senão H.264 CRF 23)
- Imagens → 1 PDF
- OCR PT-BR via **Google Drive** (`ocrLanguage=pt`) — não é Tesseract
- Extrair ZIP/RAR para uma pasta no Drive
- PIX (chave já usada no NovaDrive)

### Novo (diferencial)
- Dashboard: uso, economia estimada em GB e R$/ano, fotos, vídeos, PDFs
- 1 clique: comprimir fotos ou vídeos, com barra de progresso
- Original na **lixeira** ou arquivo `.backup` — nunca delete permanente
- Duplicados por **MD5** e por **nome similar** (`contrato_final.pdf` vs `contrato_final (1).pdf`)
- Relatório PDF
- Planos: grátis (só analisa) / Limpeza Única R$ 29,90 / PRO R$ 19,90 mês ou R$ 97 ano
- Landing com a copy de venda

---

## Como não quebrar
- Não apague nada automaticamente
- Não suba arquivo para servidor próprio — compressão no browser
- MVP de compressão: **Fotos → AVIF/WebP** e **Vídeos → AV1 na mesma resolução**. OCR, ZIP e duplicados existem, mas o plano grátis só analisa

---

## Como copiar para outro repositório

```bash
# na raiz do NovaDrive
cp -R drive-economy /caminho/DriveEconomy
cd /caminho/DriveEconomy
git init
# apague este parágrafo do README se quiser um repo só com o app
npm install
cp .env.example .env.local
# cole o mesmo GOOGLE_CLIENT_ID do NovaDrive (e acrescente a origem no Google Cloud)
npm run dev
```

Abra http://localhost:3000

No Google Cloud, em Origens JavaScript e URIs de redirecionamento, adicione `http://localhost:3000` e depois `https://driveeconomy.vercel.app`.

---

## Variáveis

```
GOOGLE_CLIENT_ID=....apps.googleusercontent.com
NEXT_PUBLIC_COMPANY_NAME=Drive Economy
```

Pagamento: o PIX já funciona. Stripe / Mercado Pago / Abacate Pay ficam como próximo passo (chaves no `.env.example`). O botão “Já paguei” libera o plano **neste navegador** para testar.

Log de economia: `localStorage` agora. Troque `lib/economyLog.ts` por Supabase ou Firebase quando tiver projeto.

---

## Monetização (como no briefing)

| Plano | Preço | O que faz |
| --- | --- | --- |
| Grátis | R$ 0 | Analisa e mostra quanto pode economizar |
| Limpeza Única | R$ 29,90 | Comprime até 20 GB uma vez |
| PRO | R$ 19,90/mês ou R$ 97/ano | Ilimitado + OCR + suporte |

Por que paga: 100 GB do Google One ~ R$ 9,99/mês. Liberar 50 GB já paga o hábito.

---

## Tech
- Next.js 14 / React 18 / Tailwind / Vercel
- `@ffmpeg/ffmpeg` + `public/ffmpeg/worker.js`
- `pdf-lib`, `jszip`, `node-unrar-js`
- Drive API v3 no client (Bearer do OAuth)

---

## Nomes
Drive Economy · EconomizaDrive · Drive Leve
