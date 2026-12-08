export const RENAME_PASTA_PY = `# No NovaDrive isto altera nomes no Google Drive da pasta deste arquivo.
import os
import sys

def renomear_pasta_atual():
    caminho_pasta = os.path.dirname(os.path.abspath(__file__))
    nome_script = os.path.basename(__file__)

    itens = os.listdir(caminho_pasta)

    arquivos = [
        f for f in itens
        if os.path.isfile(os.path.join(caminho_pasta, f)) and f != nome_script
    ]
    arquivos.sort()

    if not arquivos:
        print("Nenhum arquivo para renomear na pasta atual.")
        return

    print(f"Pasta identificada: {caminho_pasta}")
    print(f"Encontrados {len(arquivos)} arquivos. Renomeando...\\n")

    for indice, nome_antigo in enumerate(arquivos):
        partes = nome_antigo.split(' - ', 1)
        if partes[0].isdigit():
            print(f"Pulado (já numerado): {nome_antigo}")
            continue

        novo_nome = f"{indice} - {nome_antigo}"

        caminho_antigo = os.path.join(caminho_pasta, nome_antigo)
        caminho_novo = os.path.join(caminho_pasta, novo_nome)

        os.rename(caminho_antigo, caminho_novo)
        print(f"'{nome_antigo}' ➜ '{novo_nome}'")

    print("\\nProcesso concluído com sucesso!")

if __name__ == "__main__":
    renomear_pasta_atual()
`
