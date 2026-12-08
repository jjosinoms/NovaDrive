> **Cópia pública de portfólio:** este repositório é a versão pública do NovaDrive, publicada em um único commit, sem o histórico do repositório privado. A chave Pix do autor foi mantida de propósito, para quem quiser ajudar o projeto.


# NovaDrive — explorador do Google Drive

O **NovaDrive** é um explorador visual do Google Drive com interface moderna (janelas, barra de tarefas e desktop). Qualquer pessoa conecta a própria conta Google, autoriza o acesso e gerencia pastas e arquivos (listar, abrir, enviar, criar pasta, criar Google Docs e Planilhas, importar documentos já existentes do Drive, renomear, lixeira).

O visitante só clica em **Conectar ao Meu Drive**, autoriza no Google e pronto. O Client ID fica no servidor (Vercel), não no painel do site.

Sem login, dá para clicar em **Explorar demonstração** e navegar pastas, documentos e planilhas fictícios só neste navegador.

## Verificação OAuth do Google
1. Em https://console.cloud.google.com/auth/branding o **nome do app** deve ser exatamente `NovaDrive` (igual à página inicial).
2. Página inicial: `https://new-visual-drive.vercel.app`
3. Política de privacidade: `https://new-visual-drive.vercel.app/privacy`
4. Prove a propriedade da home no Search Console (prefixo de URL):
   - https://search.google.com/search-console
   - Adicionar propriedade → Prefixo do URL → `https://new-visual-drive.vercel.app/`
   - Método **tag HTML**
   - Copie o valor `content="..."` e coloque na Vercel como `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION`
   - Redeploy e clique em Verificar
5. Reenvie a verificação OAuth depois que a home publicada mostrar o nome e a finalidade.

Crie um **projeto Vercel novo** apontando para este repositório. O OAuth pode usar o mesmo Client ID (adicione a origem do domínio) ou um cliente novo com o nome `NovaDrive`.

## 🚀 Como rodar

### 1. Configurar o Google (uma vez, pelo dono do site)
1. Acesse https://console.cloud.google.com/auth/clients
2. Ative a **Google Drive API** e a **Google Calendar API** no projeto
3. Crie um cliente OAuth do tipo **Aplicativo da Web**
4. Em **Origens JavaScript autorizadas** e **URIs de redirecionamento autorizados**, adicione exatamente (sem barra no final):
   - http://localhost:3000
   - https://seu-dominio.vercel.app
5. Copie o **Client ID** (termina com `.apps.googleusercontent.com`)
6. Em https://console.cloud.google.com/auth/audience : tipo **Externo** (não Interno)
7. Para testes: adicione e-mails em **Usuários de teste** (até 100)
8. Para qualquer pessoa com Google Drive: clique em **Publicar aplicativo** e use a política de privacidade `https://seu-dominio.vercel.app/privacy`

Enquanto o app estiver em Testing, o Google mostra "Access blocked" para qualquer conta que não esteja na lista de testers. Isso não se resolve no código do site.

### 2. Rodar local
```bash
npm install
echo "GOOGLE_CLIENT_ID=seu-id.apps.googleusercontent.com" > .env.local
npm run dev
```
Abra http://localhost:3000 e clique em **Conectar ao Meu Drive**.

### 3. Usar
- Clique em **Conectar ao Meu Drive**
- Autorize o acesso na janela do Google
- Pronto: lista pastas/arquivos reais, cria pasta, cria Google Docs e Planilhas, importa documentos já existentes do Drive (ou Word/Excel local convertidos), renomeia, lixeira, upload com drag&drop

## 📂 Como abre documentos sem pedir login de novo?
Docs, planilhas e arquivos de texto abrem **dentro do Explorer**, com o token da sessão já conectada (`files.export` / `alt=media`). Não usa o iframe do Google Docs/Planilhas, que pedia outra conta Google por causa de cookie de terceiros.

PDF, imagem e áudio também baixam com o mesmo token. O botão **Abrir no Google** ainda existe, numa aba nova, se quiser o editor completo do Google.

## 📝 Documentos e planilhas
- **Documento / Planilha:** cria um Google Docs ou Google Planilhas vazio na pasta atual e abre o editor interno
- **Menu do editor:** Arquivo, Editar, Inserir, Dados/Formatar e Ajuda (salvar, localizar, linhas/colunas, ordenar, somar, exportar)
- **ZIP/RAR:** visualizar conteúdo e extrair pasta direto no Drive
- **Editor:** Monaco para .html, .css, .js, .json, .md
- **Visual Studio Code:** acessório com abas, explorador do Drive e **Salvar como** numa pasta específica
- **HTML:** código + prévia ao vivo (Bootstrap/CDN, CSS e imagens da mesma pasta), formatar e UTF-8/Windows-1252
- **OCR:** PDF/imagem escaneada vira Google Docs pesquisável
- **Imagens → PDF:** seleção em lote vira um PDF no Drive
- **Fila offline:** PWA guarda uploads sem internet e envia ao voltar
- **Baixar pasta/seleção como ZIP** e arrastar arquivo para a área de trabalho
- **Seleção por arrasto:** clique e arraste na área vazia da lista para marcar vários arquivos (Ctrl soma à seleção)
- **Acessórios:** Prompt de comando (dir/cd/ls/cat/nano), Calculadora e Calendário (Google Agenda: ver, criar, toasts do dia e avisos “daqui a pouco”)
- **Salvar no Drive:** grava o texto/células com a sessão atual (Ctrl+S)
- **Salvar como (código):** escolhe a pasta do Drive e o nome do arquivo
- **Usar modelo do Drive:** na criação, escolhe um arquivo já existente e copia para a pasta com o nome novo
- **Importar do Drive:** copia Docs, Word, Planilhas e Excel já existentes para a pasta atual
- **Importar Word/Excel:** envia `.doc/.docx/.xls/.xlsx/.csv` do computador e converte para Google Docs ou Planilhas
- **Demonstração sem login:** pastas e arquivos fictícios no navegador (criar pasta, renomear, favoritar, lixeira, abrir documento/planilha/código)
- **Gemini:** janela de chat no explorador. Cada utilizador cola a **sua** chave no chat; fica só nesse browser. O site não tem chave partilhada.

## 💾 Economia sem perder qualidade
- **Imagens:** PNG/JPG viram AVIF (qualidade alta) ou WebP 0.92; fica o menor se encolher pelo menos 3%. Código em `optimizeImage()`
- **Vídeos:** ffmpeg.wasm → AV1 CRF 32 na mesma resolução (teto 4K), áudio original se possível; senão H.264 CRF 23.
- **Deduplicação:** Verifica se já existe antes de subir (opcional implementar hash)

## 🎨 Whitelabel
- Nome da empresa e Logo (menu Ferramentas) são opcionais
- Qualquer cliente entra no seu domínio, clica em Conectar e usa o Drive dele
- Para um tenant no deploy, salve o JSON como `public/tenant.json`

## Deploy Vercel
1. Push para GitHub (`jjosinoms/NovaDrive`)
2. Import na Vercel
3. Em Settings > Environment Variables, adicione `GOOGLE_CLIENT_ID` com o Client ID do Google (termina com `.apps.googleusercontent.com`)
4. Opcional: `NEXT_PUBLIC_COMPANY_NAME=NovaDrive`
5. IA: ponha `GEMINI_API_KEY` na Vercel (uma chave do AI Studio). Os visitantes clicam em IA e perguntam, sem colar chave.
6. No Google Cloud, adicione `https://seu-dominio.vercel.app` em **Origens JavaScript autorizadas** e **URIs de redirecionamento** (sem barra no final)
7. Em **Público-alvo**, publique o app (In production) se quiser que qualquer conta Google entre. Em Testing, só os e-mails de teste funcionam.
8. Redeploy. Os visitantes só clicam em Conectar e autorizam.

O escopo completo do Drive (`drive`) é restrito. Depois de publicar, o Google ainda pode pedir verificação para uso público em larga escala. Até lá, use usuários de teste ou a tela "app não verificado" > Avançado, quando o Google oferecer.
