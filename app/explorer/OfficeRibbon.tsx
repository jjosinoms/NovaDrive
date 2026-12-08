'use client'

type Props = {
  kind: 'doc' | 'sheet'
  onCommand: (cmd: string, value?: string) => void
  onPreserve?: () => void
}

function Btn({ label, title, onClick, wide, mark }: { label: string, title: string, onClick: () => void, wide?: boolean, mark?: 'b' | 'i' | 'u' }) {
  return (
    <button
      type="button"
      className={`nv-rib-btn${wide ? ' nv-rib-wide' : ''}${mark ? ` nv-rib-${mark}` : ''}`}
      title={title}
      onMouseDown={e => e.preventDefault()}
      onClick={onClick}
    >
      {label}
    </button>
  )
}

function Sep() {
  return <span className="nv-rib-sep" aria-hidden="true" />
}

export function OfficeRibbon({ kind, onCommand, onPreserve }: Props) {
  if (kind === 'sheet') {
    return (
      <div className="nv-rib" role="toolbar" aria-label="Barra da planilha">
        <Btn label="↩" title="Desfazer" onClick={() => onCommand('undo')} />
        <Btn label="↪" title="Refazer" onClick={() => onCommand('redo')} />
        <Btn label="🖨" title="Imprimir" onClick={() => onCommand('print')} />
        <Sep />
        <Btn label="R$" title="Formatar como moeda" onClick={() => onCommand('currency')} />
        <Btn label="%" title="Formatar como porcentagem" onClick={() => onCommand('percent')} />
        <Btn label=".00" title="Duas casas decimais" onClick={() => onCommand('decimal')} />
        <Sep />
        <Btn label="N" title="Negrito" mark="b" onClick={() => onCommand('bold')} />
        <Btn label="I" title="Itálico" mark="i" onClick={() => onCommand('italic')} />
        <Btn label="S" title="Sublinhado" mark="u" onClick={() => onCommand('underline')} />
        <label className="nv-rib-color" title="Cor do texto" onMouseDown={onPreserve}>
          A
          <input type="color" defaultValue="#000000" onChange={e => onCommand('color', e.target.value)} aria-label="Cor do texto" />
        </label>
        <label className="nv-rib-color" title="Cor de preenchimento" onMouseDown={onPreserve}>
          ▧
          <input type="color" defaultValue="#fff2cc" onChange={e => onCommand('fill', e.target.value)} aria-label="Cor de preenchimento" />
        </label>
        <Sep />
        <Btn label="∑" title="SOMA da coluna" onClick={() => onCommand('sum')} />
        <Btn label="x̄" title="Média da coluna" onClick={() => onCommand('avg')} />
        <Btn label="123" title="Contar valores" onClick={() => onCommand('count')} />
        <Sep />
        <Btn label="+ lin" title="Inserir linha" onClick={() => onCommand('insertRow')} wide />
        <Btn label="+ col" title="Inserir coluna" onClick={() => onCommand('insertCol')} wide />
        <Btn label="A→Z" title="Ordenar coluna" onClick={() => onCommand('sortAsc')} wide />
      </div>
    )
  }

  return (
    <div className="nv-rib" role="toolbar" aria-label="Barra do documento">
      <Btn label="↩" title="Desfazer" onClick={() => onCommand('undo')} />
      <Btn label="↪" title="Refazer" onClick={() => onCommand('redo')} />
      <Btn label="🖨" title="Imprimir" onClick={() => onCommand('print')} />
      <Sep />
      <select className="nv-rib-select" defaultValue="p" aria-label="Estilo" onMouseDown={onPreserve} onChange={e => onCommand('block', e.target.value)}>
        <option value="p">Normal</option>
        <option value="h1">Título</option>
        <option value="h2">Subtítulo</option>
        <option value="h3">Cabeçalho</option>
      </select>
      <select className="nv-rib-select" defaultValue="Arial" aria-label="Fonte" onMouseDown={onPreserve} onChange={e => onCommand('font', e.target.value)}>
        <option>Arial</option>
        <option>Georgia</option>
        <option>Times New Roman</option>
        <option>Courier New</option>
        <option>Verdana</option>
      </select>
      <select className="nv-rib-select nv-rib-size" defaultValue="3" aria-label="Tamanho" onMouseDown={onPreserve} onChange={e => onCommand('size', e.target.value)}>
        <option value="2">10</option>
        <option value="3">12</option>
        <option value="4">14</option>
        <option value="5">18</option>
        <option value="6">24</option>
        <option value="7">36</option>
      </select>
      <Sep />
      <Btn label="N" title="Negrito (Ctrl+B)" mark="b" onClick={() => onCommand('bold')} />
      <Btn label="I" title="Itálico (Ctrl+I)" mark="i" onClick={() => onCommand('italic')} />
      <Btn label="S" title="Sublinhado (Ctrl+U)" mark="u" onClick={() => onCommand('underline')} />
      <label className="nv-rib-color" title="Cor do texto" onMouseDown={onPreserve}>
        A
        <input type="color" defaultValue="#000000" onChange={e => onCommand('color', e.target.value)} aria-label="Cor do texto" />
      </label>
      <label className="nv-rib-color" title="Realce" onMouseDown={onPreserve}>
        ▤
        <input type="color" defaultValue="#fff59d" onChange={e => onCommand('highlight', e.target.value)} aria-label="Realce" />
      </label>
      <Sep />
      <Btn label="Esq" title="Alinhar à esquerda" onClick={() => onCommand('align', 'left')} />
      <Btn label="Cen" title="Centralizar" onClick={() => onCommand('align', 'center')} />
      <Btn label="Dir" title="Alinhar à direita" onClick={() => onCommand('align', 'right')} />
      <Btn label="Just" title="Justificar" onClick={() => onCommand('align', 'full')} />
      <Btn label="•" title="Lista com marcadores" onClick={() => onCommand('ul')} />
      <Btn label="1." title="Lista numerada" onClick={() => onCommand('ol')} />
      <Sep />
      <Btn label="🔗" title="Inserir link" onClick={() => onCommand('link')} />
      <Btn label="🖼" title="Inserir imagem" onClick={() => onCommand('image')} />
    </div>
  )
}
