export const PLAYGROUND_PY = `# Playground — testa lógica aqui (F5). A pasta do Drive está em /drive/...
from collections import Counter

def dois_soma(nums, alvo):
    visto = {}
    for i, n in enumerate(nums):
        if alvo - n in visto:
            return [visto[alvo - n], i]
        visto[n] = i
    return []

print("dois_soma:", dois_soma([2, 7, 11, 15], 9))
print("letras:", Counter("novadrive"))
`

export const FORMATAR_JSON_PY = [
  '# Formata todos os .json desta pasta do Drive (F5).',
  'import json',
  'import os',
  '',
  'PASTA = os.path.dirname(os.path.abspath(__file__))',
  '',
  'def main():',
  '    nomes = [n for n in os.listdir(PASTA) if n.endswith(".json") and os.path.isfile(os.path.join(PASTA, n))]',
  '    if not nomes:',
  '        print("Nenhum .json nesta pasta.")',
  '        return',
  '    for nome in sorted(nomes):',
  '        caminho = os.path.join(PASTA, nome)',
  '        bruto = open(caminho, encoding="utf-8").read()',
  '        try:',
  '            dados = json.loads(bruto)',
  '        except json.JSONDecodeError as err:',
  '            print(f"INVÁLIDO {nome}: {err}")',
  '            continue',
  '        aberto = json.dumps(dados, ensure_ascii=False, indent=2)',
  '        open(caminho, "w", encoding="utf-8").write(aberto + "\\n")',
  '        print(f"formatado: {nome}")',
  '',
  'if __name__ == "__main__":',
  '    main()',
  '',
].join('\n')

export const LIMPAR_CSV_PY = [
  '# Lê CSVs desta pasta, limpa com pandas e grava *_limpo.csv no Drive (F5).',
  '# A primeira vez descarrega o pandas no browser — demora um pouco.',
  'import os',
  'import pandas as pd',
  '',
  'PASTA = os.path.dirname(os.path.abspath(__file__))',
  '',
  'def main():',
  '    nomes = [n for n in os.listdir(PASTA) if n.endswith(".csv") and not n.endswith("_limpo.csv")]',
  '    if not nomes:',
  '        print("Nenhum .csv nesta pasta.")',
  '        return',
  '    for nome in sorted(nomes):',
  '        origem = os.path.join(PASTA, nome)',
  '        df = pd.read_csv(origem)',
  '        antes = len(df)',
  '        df = df.drop_duplicates()',
  '        df = df.dropna(how="all")',
  '        dest = os.path.join(PASTA, nome[:-4] + "_limpo.csv")',
  '        df.to_csv(dest, index=False)',
  '        print(f"{nome}: {antes} → {len(df)} linhas → {os.path.basename(dest)}")',
  '',
  'if __name__ == "__main__":',
  '    main()',
  '',
].join('\n')

export const RELATORIO_PASTA_PY = [
  '# Gera RELATORIO.md com os ficheiros desta pasta do Drive (F5).',
  'import os',
  'from datetime import date',
  '',
  'PASTA = os.path.dirname(os.path.abspath(__file__))',
  '',
  'def main():',
  '    itens = sorted(os.listdir(PASTA))',
  '    linhas = ["# Relatório da pasta", "", f"Data: {date.today().isoformat()}", "", "## Conteúdo", ""]',
  '    for nome in itens:',
  '        kind = "pasta" if os.path.isdir(os.path.join(PASTA, nome)) else "arquivo"',
  '        linhas.append(f"- `{nome}` ({kind})")',
  '    dest = os.path.join(PASTA, "RELATORIO.md")',
  '    open(dest, "w", encoding="utf-8").write("\\n".join(linhas) + "\\n")',
  '    print(f"gravado: {dest}")',
  '',
  'if __name__ == "__main__":',
  '    main()',
  '',
].join('\n')
