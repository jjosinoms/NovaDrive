export type CatalogItem = {
  name: string
  does: string
}

export type CatalogSection = {
  title: string
  items: CatalogItem[]
}

export const SYSTEM_CATALOG: CatalogSection[] = [
  {
    title: 'Entrar e começar',
    items: [
      { name: 'Conta Google', does: 'OAuth neste site. O token fica só nesta aba e some quando a fechas.' },
      { name: 'Demonstração', does: 'Explora pastas e a pasta Caixa sem login. Os arquivos existem só neste navegador.' },
      { name: 'Instalar app', does: 'PWA: podes instalar o explorador no telemóvel ou no computador.' },
    ],
  },
  {
    title: 'Explorador do Drive',
    items: [
      { name: 'Meu Drive, Favoritos, Recentes, Lixeira', does: 'Navega como pasta. Shared drives aparecem na árvore.' },
      { name: 'Árvore e breadcrumbs', does: 'Pastas à esquerda, caminho em cima, voltar no menu Ir.' },
      { name: 'Vista', does: 'Lista, detalhes, ícones grandes ou miniaturas. Ordena por nome, data, tamanho ou tipo.' },
      { name: 'Filtro rápido', does: 'Tudo, imagens, vídeos ou docs.' },
      { name: 'Busca do Drive', does: 'Campo de busca (Ctrl+L) no Drive ligado. Na demo, filtra pelos nomes.' },
      { name: 'Seleção', does: 'Clique, Ctrl, Shift, arrastar um retângulo, Ctrl+A.' },
      { name: 'Copiar, recortar, colar', does: 'Move ou copia arquivos entre pastas. Ctrl+C / X / V.' },
      { name: 'Renomear e lixeira', does: 'F2 no nome. Del manda à lixeira. Na lixeira: restaurar ou esvaziar.' },
      { name: 'Mover para…', does: 'Escolhe outra pasta do Drive.' },
      { name: 'Favoritar', does: 'Marca e tira estrela.' },
      { name: 'Lista grande', does: 'A pasta abre por páginas. Só os itens visíveis entram no ecrã. Reabrir a pasta usa cache local e confirma no Drive.' },
      { name: 'Arrastar', does: 'Solta arquivos numa pasta da lista ou da árvore. Também podes largar ficheiros do computador.' },
      { name: 'Info e revisões', does: 'Vê detalhes e, com o Drive ligado, restaura uma versão antiga.' },
    ],
  },
  {
    title: 'Enviar, baixar e partilhar',
    items: [
      { name: 'Upload de arquivos e pasta', does: 'Envia um ou muitos, ou uma pasta inteira.' },
      { name: 'Compactar no envio', does: 'Imagens podem ir em AVIF/WebP e alguns vídeos em AV1 se isso encolher de verdade.' },
      { name: 'Fila offline', does: 'Se a net cair, o envio espera e segue quando voltares.' },
      { name: 'Importar do Drive', does: 'Copia um Doc ou planilha que já tens para a pasta atual.' },
      { name: 'Importar Word/Excel', does: 'Converte para Google Docs ou Sheets.' },
      { name: 'Baixar e ZIP', does: 'Download direto, ou junta a seleção num ZIP (precisa estar ligado).' },
      { name: 'Compartilhar', does: 'E-mail, link, permissão de ver/comentar/editar, e revogar depois.' },
    ],
  },
  {
    title: 'Ações da pasta (sem IA)',
    items: [
      { name: 'Faxina mágica', does: 'Cria categorias (Comprovantes, Documentos, Fotos…) e nomes tipo 2026-08-21_Conta_Luz.pdf.' },
      { name: 'Scanner de entulho', does: 'Instaladores, prints velhos e Pix temporários. Arquivas ou mandas à lixeira.' },
      { name: 'Extrair gastos', does: 'Gera RESUMO_GASTOS.csv com data, local e valor lidos do nome do arquivo.' },
      { name: 'Empacotar documentos', does: 'RG, CPF e residência viram 01_RG.pdf, 02_CPF.pdf… numa pasta Para_enviar e baixam em ZIP.' },
      { name: 'Encontrar duplicados', does: 'Mesmo tamanho ou nome quase igual. Só a cópia extra vai à lixeira.' },
      { name: 'Onde está aquele arquivo', does: 'Procura nesta pasta por palavras, sinónimos e datas no nome (“mês passado”).' },
      { name: 'Aprovação em lote', does: 'Painel Agora → Depois. Nada muda no Drive sem confirmares.' },
    ],
  },
  {
    title: 'Prévia e ficheiros',
    items: [
      { name: 'Imagens e áudio', does: 'Abre na hora. Várias imagens podem virar um PDF.' },
      { name: 'Vídeo', does: 'Player no próprio explorador, com streaming.' },
      { name: 'PDF', does: 'Prévia. Não lê o texto de dentro para organizar ou buscar.' },
      { name: 'ZIP e RAR', does: 'Vês o que tem dentro e podes extrair para uma pasta no Drive.' },
      { name: 'OCR', does: 'Manda imagem ou PDF ao Google e recebe um Doc pesquisável em português.' },
      { name: 'Código', does: '.js, .py, .html e afins abrem no VS Code, não numa prévia simples.' },
      { name: 'Texto', does: '.txt e .log abrem no bloco de notas.' },
    ],
  },
  {
    title: 'Documentos e planilhas',
    items: [
      { name: 'Novo Doc', does: 'Cria e edita texto com negrito, itálico, alinhamento, link e imagem. Salva no Drive.' },
      { name: 'Nova planilha', does: 'Grade com SOMA, MÉDIA, COUNT, moeda, % e exportar CSV.' },
      { name: 'Nova apresentação', does: 'Cria o ficheiro no Drive. Para editar slides, abre no Google.' },
      { name: 'Bloco de notas', does: 'Texto simples com Ctrl+S.' },
      { name: 'Janelas no desktop', does: 'Abrem ao centro. Passe no □ ou em Organizar e escolhe o encaixe (metade, três colunas, quatro cantos). Nada parte o ecrã sozinho.' },
    ],
  },
  {
    title: 'VS Code no Drive',
    items: [
      { name: 'Editor Monaco', does: 'Várias abas, pastas do Drive à esquerda, salvar e salvar como.' },
      { name: 'Correr JavaScript', does: 'F5 / Ctrl+Enter num worker deste browser. fs e path são da pasta atual, não do teu PC.' },
      { name: 'Correr Python', does: 'Pyodide no browser. Não é o Python instalado no computador.' },
      { name: 'Scripts prontos', does: 'Um clique: renomear, relatório da pasta, limpar CSV, formatar JSON, minificar CSS, MD→HTML.' },
      { name: 'Prévia de site', does: 'HTML/CSS/JS desta pasta correm neste browser. Não é um site público na internet.' },
    ],
  },
  {
    title: 'Outras ferramentas',
    items: [
      { name: 'Prompt de comando', does: 'ls, cd, cat, mkdir, cp, mv, rm, find, grep, tree, nano… em cima do Drive. Precisa estar ligado.' },
      { name: 'Calculadora', does: 'Contas simples. Funciona também na demonstração.' },
      { name: 'Calendário', does: 'Lê e cria eventos do Google Calendar. Avisa compromissos próximos.' },
      { name: 'Aparência', does: 'Cor, wallpaper, tema. O painel Admin guarda marca (nome, logo, cores) neste browser.' },
      { name: 'Atalhos', does: 'F2, Del, Ctrl+C/X/V, Ctrl+A, F5, Ctrl+L, e Tab no prompt.' },
    ],
  },
]

export const SYSTEM_LIMITS = [
  'Não há IA ligada. Organizar e procurar usam só o nome, o tipo e a data.',
  'Não lemos o conteúdo dos PDFs. Um IMG_4092.pdf sem palavras no nome não vira “conta de luz”.',
  'O Drive não é um computador: sem portas, sem Python do sistema, sem npm install de verdade.',
  'A sessão Google acaba ao fechar a aba.',
  'ZIP, VS Code, prompt e calendário pedem a conta Google. A demo não cobre isso.',
]
