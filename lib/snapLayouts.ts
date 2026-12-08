export type SnapCell = { x: number, y: number, w: number, h: number }

export type SnapLayout = {
  id: string
  label: string
  cells: SnapCell[]
}

export const SNAP_LAYOUTS: SnapLayout[] = [
  {
    id: 'half',
    label: 'Metade e metade',
    cells: [
      { x: 0, y: 0, w: 0.5, h: 1 },
      { x: 0.5, y: 0, w: 0.5, h: 1 },
    ],
  },
  {
    id: 'wide-left',
    label: 'Maior à esquerda',
    cells: [
      { x: 0, y: 0, w: 0.62, h: 1 },
      { x: 0.62, y: 0, w: 0.38, h: 1 },
    ],
  },
  {
    id: 'wide-right',
    label: 'Maior à direita',
    cells: [
      { x: 0, y: 0, w: 0.38, h: 1 },
      { x: 0.38, y: 0, w: 0.62, h: 1 },
    ],
  },
  {
    id: 'thirds',
    label: 'Três colunas',
    cells: [
      { x: 0, y: 0, w: 1 / 3, h: 1 },
      { x: 1 / 3, y: 0, w: 1 / 3, h: 1 },
      { x: 2 / 3, y: 0, w: 1 / 3, h: 1 },
    ],
  },
  {
    id: 'priority',
    label: 'Uma grande e duas pequenas',
    cells: [
      { x: 0, y: 0, w: 0.58, h: 1 },
      { x: 0.58, y: 0, w: 0.42, h: 0.5 },
      { x: 0.58, y: 0.5, w: 0.42, h: 0.5 },
    ],
  },
  {
    id: 'quad',
    label: 'Quatro cantos',
    cells: [
      { x: 0, y: 0, w: 0.5, h: 0.5 },
      { x: 0.5, y: 0, w: 0.5, h: 0.5 },
      { x: 0, y: 0.5, w: 0.5, h: 0.5 },
      { x: 0.5, y: 0.5, w: 0.5, h: 0.5 },
    ],
  },
]

export type SnapBox = { x: number, y: number, w: number, h: number }

export function snapWorkspace() {
  const strip = 72
  return {
    x: 12,
    y: 12,
    w: typeof window !== 'undefined' ? Math.max(320, window.innerWidth - 24) : 1000,
    h: typeof window !== 'undefined' ? Math.max(240, window.innerHeight - strip - 16) : 700,
  }
}

export function cellToBox(cell: SnapCell, area = snapWorkspace(), gap = 8): SnapBox {
  return {
    x: Math.round(area.x + cell.x * area.w + gap / 2),
    y: Math.round(area.y + cell.y * area.h + gap / 2),
    w: Math.round(cell.w * area.w - gap),
    h: Math.round(cell.h * area.h - gap),
  }
}
