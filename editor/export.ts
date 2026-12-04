import { exportStageToSvg } from './renderer'

declare const orca: {
  files?: {
    saveAs: (opts: { suggestedName: string; mimeType: string; data: string | ArrayBuffer }) => Promise<{ status: string }>
  }
}

export async function saveExport(
  suggestedName: string,
  mimeType: string,
  data: string | ArrayBuffer,
  showToast: (msg: string) => void
) {
  try {
    if (orca.files) {
      const res = await orca.files.saveAs({ suggestedName, mimeType, data })
      showToast(res.status === 'saved' ? `Exported ${suggestedName}` : 'Export cancelled')
      return
    }
    const blob = new Blob([data], { type: mimeType })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = suggestedName
    a.click()
    URL.revokeObjectURL(url)
    showToast(`Exported ${suggestedName}`)
  } catch (err) {
    showToast(`Export failed: ${err instanceof Error ? err.message : String(err)}`)
  }
}

export function wireExportMenu(
  moreMenu: HTMLElement,
  stageEl: HTMLElement,
  getZoom: () => number,
  showToast: (msg: string) => void
) {
  document.getElementById('menu-export-svg')!.addEventListener('click', async () => {
    moreMenu.classList.remove('open')
    await saveExport('design.svg', 'image/svg+xml', exportStageToSvg(stageEl, getZoom()), showToast)
  })

  document.getElementById('menu-export-png')!.addEventListener('click', async () => {
    moreMenu.classList.remove('open')
    const svg = exportStageToSvg(stageEl, getZoom())
    const img = new Image()
    const svgUrl = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }))
    img.onload = async () => {
      const scale = 2
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, img.width * scale)
      canvas.height = Math.max(1, img.height * scale)
      const ctx = canvas.getContext('2d')!
      ctx.scale(scale, scale)
      ctx.drawImage(img, 0, 0)
      URL.revokeObjectURL(svgUrl)
      canvas.toBlob(async (blob) => {
        if (!blob) {
          showToast('PNG export failed')
          return
        }
        await saveExport('design.png', 'image/png', await blob.arrayBuffer(), showToast)
      }, 'image/png')
    }
    img.onerror = () => {
      URL.revokeObjectURL(svgUrl)
      showToast('PNG export failed')
    }
    img.src = svgUrl
  })
}
