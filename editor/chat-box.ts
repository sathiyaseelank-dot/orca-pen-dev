import { parsePenDocument, serializePenDocument, type PenDocument, type PenNode } from './pen-model'

export interface CliAgentInfo {
  id: string
  label: string
  bin: string
  penAgent: string
  installed: boolean
  path?: string | null
}

export interface ModelOption {
  id: string
  label: string
}

export type EffortLevel = 'low' | 'medium' | 'high' | 'xhigh'

interface GroupedModel {
  baseName: string
  efforts: Partial<Record<EffortLevel, string>>
  fallbackId: string
}

interface ChatActivityItem {
  kind: 'tool' | 'reasoning' | 'command' | 'edit' | 'info'
  label: string
  detail?: string
}

interface ChatMessage {
  role: 'user' | 'assistant' | 'error'
  text: string
  ts: number
  durationMs?: number
  activities?: ChatActivityItem[]
}

const escapeHtml = (t: string) =>
  t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

const inlineMd = (t: string) =>
  escapeHtml(t)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>')

// Small, escape-first markdown renderer for assistant replies (Orca-style).
function renderMarkdown(text: string): string {
  const out: string[] = []
  let list: 'ul' | 'ol' | null = null
  let inCode = false
  let code: string[] = []
  const closeList = () => {
    if (list) out.push(`</${list}>`)
    list = null
  }
  for (const line of text.split('\n')) {
    if (line.trim().startsWith('```')) {
      if (inCode) {
        out.push(`<pre><code>${escapeHtml(code.join('\n'))}</code></pre>`)
        code = []
        inCode = false
      } else {
        closeList()
        inCode = true
      }
      continue
    }
    if (inCode) {
      code.push(line)
      continue
    }
    const h = line.match(/^(#{1,4})\s+(.*)$/)
    const ul = line.match(/^\s*[-*]\s+(.*)$/)
    const ol = line.match(/^\s*\d+[.)]\s+(.*)$/)
    if (h) {
      closeList()
      out.push(`<h4>${inlineMd(h[2])}</h4>`)
    } else if (ul || ol) {
      const kind = ul ? 'ul' : 'ol'
      if (list !== kind) {
        closeList()
        out.push(`<${kind}>`)
        list = kind
      }
      out.push(`<li>${inlineMd((ul ?? ol)![1])}</li>`)
    } else if (!line.trim()) {
      closeList()
    } else {
      closeList()
      out.push(`<p>${inlineMd(line)}</p>`)
    }
  }
  if (inCode) out.push(`<pre><code>${escapeHtml(code.join('\n'))}</code></pre>`)
  closeList()
  return out.join('')
}

const COPY_ICON =
  '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>'
const CHECK_ICON =
  '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>'

export interface ChatBoxOptions {
  mount: HTMLElement
  getDocKey: () => string
  ensureDocKey?: () => Promise<string>
  getDocument: () => PenDocument
  getSelectedNode: () => PenNode | null
  isReadOnly: () => boolean
  onApplyDocument: (doc: PenDocument) => void
  onStateChange?: () => void
  initialState?: {
    agentId?: string
    model?: string
    effort?: EffortLevel
    executionMode?: 'canvas' | 'terminal'
  }
}

export interface ChatBoxHandle {
  getState: () => { agentId: string; model: string; effort: EffortLevel; executionMode: 'canvas' | 'terminal' }
  syncSession: () => void
}

const AGENT_SVGS: Record<string, string> = {
  claude:
    '<svg width="16" height="16" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path fill="#D97757" fill-rule="nonzero" d="M4.709 15.955l4.72-2.647.08-.23-.08-.128H9.2l-.79-.048-2.698-.073-2.339-.097-2.266-.122-.571-.121L0 11.784l.055-.352.48-.321.686.06 1.52.103 2.278.158 1.652.097 2.449.255h.389l.055-.157-.134-.098-.103-.097-2.358-1.596-2.552-1.688-1.336-.972-.724-.491-.364-.462-.158-1.008.656-.722.881.06.225.061.893.686 1.908 1.476 2.491 1.833.365.304.145-.103.019-.073-.164-.274-1.355-2.446-1.446-2.49-.644-1.032-.17-.619a2.97 2.97 0 01-.104-.729L6.283.134 6.696 0l.996.134.42.364.62 1.414 1.002 2.229 1.555 3.03.456.898.243.832.091.255h.158V9.01l.128-1.706.237-2.095.23-2.695.08-.76.376-.91.747-.492.584.28.48.685-.067.444-.286 1.851-.559 2.903-.364 1.942h.212l.243-.242.985-1.306 1.652-2.064.73-.82.85-.904.547-.431h1.033l.76 1.129-.34 1.166-1.064 1.347-.881 1.142-1.264 1.7-.79 1.36.073.11.188-.02 2.856-.606 1.543-.28 1.841-.315.833.388.091.395-.328.807-1.969.486-2.309.462-3.439.813-.042.03.049.061 1.549.146.662.036h1.622l3.02.225.79.522.474.638-.079.485-1.215.62-1.64-.389-3.829-.91-1.312-.329h-.182v.11l1.093 1.068 2.006 1.81 2.509 2.33.127.578-.322.455-.34-.049-2.205-1.657-.851-.747-1.926-1.62h-.128v.17l.444.649 2.345 3.521.122 1.08-.17.353-.608.213-.668-.122-1.374-1.925-1.415-2.167-1.143-1.943-.14.08-.674 7.254-.316.37-.729.28-.607-.461-.322-.747.322-1.476.389-1.924.315-1.53.286-1.9.17-.632-.012-.042-.14.018-1.434 1.967-2.18 2.945-1.726 1.845-.414.164-.717-.37.067-.662.401-.589 2.388-3.036 1.44-1.882.93-1.086-.006-.158h-.055L4.132 18.56l-1.13.146-.487-.456.061-.746.231-.243 1.908-1.312-.006.006z"/></svg>',
  codex:
    '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" fill-rule="evenodd" xmlns="http://www.w3.org/2000/svg"><path d="M9.205 8.658v-2.26c0-.19.072-.333.238-.428l4.543-2.616c.619-.357 1.356-.523 2.117-.523 2.854 0 4.662 2.212 4.662 4.566 0 .167 0 .357-.024.547l-4.71-2.759a.797.797 0 00-.856 0l-5.97 3.473zm10.609 8.8V12.06c0-.333-.143-.57-.429-.737l-5.97-3.473 1.95-1.118a.433.433 0 01.476 0l4.543 2.617c1.309.76 2.189 2.378 2.189 3.948 0 1.808-1.07 3.473-2.76 4.163zM7.802 12.703l-1.95-1.142c-.167-.095-.239-.238-.239-.428V5.899c0-2.545 1.95-4.472 4.591-4.472 1 0 1.927.333 2.712.928L8.23 5.067c-.285.166-.428.404-.428.737v6.898zM12 15.128l-2.795-1.57v-3.33L12 8.658l2.795 1.57v3.33L12 15.128zm1.796 7.23c-1 0-1.927-.332-2.712-.927l4.686-2.712c.285-.166.428-.404.428-.737v-6.898l1.974 1.142c.167.095.238.238.238.428v5.233c0 2.545-1.974 4.472-4.614 4.472zm-5.637-5.303l-4.544-2.617c-1.308-.761-2.188-2.378-2.188-3.948A4.482 4.482 0 014.21 6.327v5.423c0 .333.143.571.428.738l5.947 3.449-1.95 1.118a.432.432 0 01-.476 0zm-.262 3.9c-2.688 0-4.662-2.021-4.662-4.519 0-.19.024-.38.047-.57l4.686 2.71c.286.167.571.167.856 0l5.97-3.448v2.26c0 .19-.07.333-.237.428l-4.543 2.616c-.619.357-1.356.523-2.117.523zm5.899 2.83a5.947 5.947 0 005.827-4.756C22.287 18.339 24 15.84 24 13.296c0-1.665-.713-3.282-1.998-4.448.119-.5.19-.999.19-1.498 0-3.401-2.759-5.947-5.946-5.947-.642 0-1.26.095-1.88.31A5.962 5.962 0 0010.205 0a5.947 5.947 0 00-5.827 4.757C1.713 5.447 0 7.945 0 10.49c0 1.666.713 3.283 1.998 4.448-.119.5-.19 1-.19 1.499 0 3.401 2.759 5.946 5.946 5.946.642 0 1.26-.095 1.88-.309a5.96 5.96 0 004.162 1.713z"/></svg>',
  agy:
    '<img src="data:image/svg+xml,%3Csvg%20width%3D%2216%22%20height%3D%2216%22%20viewBox%3D%220%200%20136%20136%22%20fill%3D%22none%22%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%3E%3Cg%20transform%3D%22translate(12%2010)%22%3E%3Cpath%20d%3D%22M89.6992%2093.695C94.3659%2097.195%20101.366%2094.8617%2094.9492%2088.445C75.6992%2069.7783%2079.7825%2018.445%2055.8659%2018.445C31.9492%2018.445%2036.0325%2069.7783%2016.7825%2088.445C9.78251%2095.445%2017.3658%2097.195%2022.0325%2093.695C40.1159%2081.445%2038.9492%2059.8617%2055.8659%2059.8617C72.7825%2059.8617%2071.6159%2081.445%2089.6992%2093.695Z%22%20fill%3D%22%233186FF%22%2F%3E%3Cmask%20id%3D%22ag_fav_m%22%20style%3D%22mask-type%3Aalpha%22%20maskUnits%3D%22userSpaceOnUse%22%20x%3D%2213%22%20y%3D%2218%22%20width%3D%2285%22%20height%3D%2278%22%3E%3Cpath%20d%3D%22M89.6992%2093.695C94.3659%2097.195%20101.366%2094.8617%2094.9492%2088.445C75.6992%2069.7783%2079.7825%2018.445%2055.8659%2018.445C31.9492%2018.445%2036.0325%2069.7783%2016.7825%2088.445C9.78251%2095.445%2017.3658%2097.195%2022.0325%2093.695C40.1159%2081.445%2038.9492%2059.8617%2055.8659%2059.8617C72.7825%2059.8617%2071.6159%2081.445%2089.6992%2093.695Z%22%20fill%3D%22black%22%2F%3E%3C%2Fmask%3E%3Cg%20mask%3D%22url(%23ag_fav_m)%22%3E%3Cg%20filter%3D%22url(%23ag_fav_f0)%22%3E%3Cellipse%20cx%3D%2222.7873%22%20cy%3D%2226.8098%22%20rx%3D%2222.7873%22%20ry%3D%2226.8098%22%20transform%3D%22matrix(-0.112784%200.99362%20-0.99362%20-0.112781%2066.2473%20-15.5344)%22%20fill%3D%22%23FFE432%22%2F%3E%3C%2Fg%3E%3Cg%20filter%3D%22url(%23ag_fav_f1)%22%3E%3Cellipse%20cx%3D%2296.491%22%20cy%3D%2235.1231%22%20rx%3D%2229.5007%22%20ry%3D%2230.1492%22%20transform%3D%22rotate(76.9243%2096.491%2035.1231)%22%20fill%3D%22%23FC413D%22%2F%3E%3C%2Fg%3E%3Cg%20filter%3D%22url(%23ag_fav_f2)%22%3E%3Cellipse%20cx%3D%229.02988%22%20cy%3D%2241.6647%22%20rx%3D%2230.832%22%20ry%3D%2239.9417%22%20transform%3D%22rotate(74.1257%209.02988%2041.6647)%22%20fill%3D%22%2300B95C%22%2F%3E%3C%2Fg%3E%3Cg%20filter%3D%22url(%23ag_fav_f3)%22%3E%3Cellipse%20cx%3D%2211.2212%22%20cy%3D%2242.8915%22%20rx%3D%2230.22%22%20ry%3D%2233.2695%22%20transform%3D%22rotate(45.6065%2011.2212%2042.8915)%22%20fill%3D%22%2300B95C%22%2F%3E%3C%2Fg%3E%3Cg%20filter%3D%22url(%23ag_fav_f4)%22%3E%3Cellipse%20cx%3D%2275.7546%22%20cy%3D%22104.822%22%20rx%3D%2229.0177%22%20ry%3D%2227.943%22%20transform%3D%22rotate(76.9243%2075.7546%20104.822)%22%20fill%3D%22%233186FF%22%2F%3E%3C%2Fg%3E%3Cg%20filter%3D%22url(%23ag_fav_f5)%22%3E%3Cellipse%20cx%3D%2233.5661%22%20cy%3D%2235.4043%22%20rx%3D%2233.5661%22%20ry%3D%2235.4043%22%20transform%3D%22matrix(-0.409539%200.912293%20-0.912294%20-0.409537%20101.25%20-15.1674)%22%20fill%3D%22%23FBBC04%22%2F%3E%3C%2Fg%3E%3Cg%20filter%3D%22url(%23ag_fav_f6)%22%3E%3Cpath%20d%3D%22M2.56802%20149.695C-15.8116%20142.48%2015.5987%2083.1163%2023.4093%2063.2203C31.22%2043.3244%2052.4514%2033.0447%2070.831%2040.26C89.2107%2047.4753%20110.996%2087.2162%20103.185%20107.112C95.3742%20127.008%2020.9477%20156.91%202.56802%20149.695Z%22%20fill%3D%22%233186FF%22%2F%3E%3C%2Fg%3E%3Cg%20filter%3D%22url(%23ag_fav_f7)%22%3E%3Cpath%20d%3D%22M113.934%2075.8079C109.013%2081.5509%2096.1782%2081.3676%2088.8819%2077.5236C80.5269%2073.1217%2079.6443%2064.1135%2084.5651%2058.3705C89.4859%2052.6275%2099.5142%2042.5435%20107.186%2049.1165C114.858%2055.6896%20118.855%2070.0649%20113.934%2075.8079Z%22%20fill%3D%22%23FC413D%22%2F%3E%3C%2Fg%3E%3C%2Fg%3E%3C%2Fg%3E%3Cdefs%3E%3Cfilter%20id%3D%22ag_fav_f0%22%20x%3D%22-41.1583%22%20y%3D%22-43.1646%22%20width%3D%2295.4413%22%20height%3D%2288.0191%22%20filterUnits%3D%22userSpaceOnUse%22%20color-interpolation-filters%3D%22sRGB%22%3E%3CfeFlood%20flood-opacity%3D%220%22%20result%3D%22BackgroundImageFix%22%2F%3E%3CfeBlend%20mode%3D%22normal%22%20in%3D%22SourceGraphic%22%20in2%3D%22BackgroundImageFix%22%20result%3D%22shape%22%2F%3E%3CfeGaussianBlur%20stdDeviation%3D%2210.5%22%20result%3D%22effect1_foregroundBlur%22%2F%3E%3C%2Ffilter%3E%3Cfilter%20id%3D%22ag_fav_f1%22%20x%3D%2222.2756%22%20y%3D%22-37.3385%22%20width%3D%22146.517%22%20height%3D%22145.69%22%20filterUnits%3D%22userSpaceOnUse%22%20color-interpolation-filters%3D%22sRGB%22%3E%3CfeFlood%20flood-opacity%3D%220%22%20result%3D%22BackgroundImageFix%22%2F%3E%3CfeBlend%20mode%3D%22normal%22%20in%3D%22SourceGraphic%22%20in2%3D%22BackgroundImageFix%22%20result%3D%22shape%22%2F%3E%3CfeGaussianBlur%20stdDeviation%3D%2221.5%22%20result%3D%22effect1_foregroundBlur%22%2F%3E%3C%2Ffilter%3E%3Cfilter%20id%3D%22ag_fav_f2%22%20x%3D%22-65.5056%22%20y%3D%22-24.2877%22%20width%3D%22156.989%22%20height%3D%22143.658%22%20filterUnits%3D%22userSpaceOnUse%22%20color-interpolation-filters%3D%22sRGB%22%3E%3CfeFlood%20flood-opacity%3D%220%22%20result%3D%22BackgroundImageFix%22%2F%3E%3CfeBlend%20mode%3D%22normal%22%20in%3D%22SourceGraphic%22%20in2%3D%22BackgroundImageFix%22%20result%3D%22shape%22%2F%3E%3CfeGaussianBlur%20stdDeviation%3D%2219.5%22%20result%3D%22effect1_foregroundBlur%22%2F%3E%3C%2Ffilter%3E%3Cfilter%20id%3D%22ag_fav_f3%22%20x%3D%22-59.8981%22%20y%3D%22-28.0132%22%20width%3D%22151.148%22%20height%3D%22151.028%22%20filterUnits%3D%22userSpaceOnUse%22%20color-interpolation-filters%3D%22sRGB%22%3E%3CfeFlood%20flood-opacity%3D%220%22%20result%3D%22BackgroundImageFix%22%2F%3E%3CfeBlend%20mode%3D%22normal%22%20in%3D%22SourceGraphic%22%20in2%3D%22BackgroundImageFix%22%20result%3D%22shape%22%2F%3E%3CfeGaussianBlur%20stdDeviation%3D%2222%22%20result%3D%22effect1_foregroundBlur%22%2F%3E%3C%2Ffilter%3E%3Cfilter%20id%3D%22ag_fav_f4%22%20x%3D%2216.6956%22%20y%3D%2242.7351%22%20width%3D%22120.068%22%20height%3D%22121.849%22%20filterUnits%3D%22userSpaceOnUse%22%20color-interpolation-filters%3D%22sRGB%22%3E%3CfeFlood%20flood-opacity%3D%220%22%20result%3D%22BackgroundImageFix%22%2F%3E%3CfeBlend%20mode%3D%22normal%22%20in%3D%22SourceGraphic%22%20in2%3D%22BackgroundImageFix%22%20result%3D%22shape%22%2F%3E%3CfeGaussianBlur%20stdDeviation%3D%2216%22%20result%3D%22effect1_foregroundBlur%22%2F%3E%3C%2Ffilter%3E%3Cfilter%20id%3D%22ag_fav_f5%22%20x%3D%22-17.2799%22%20y%3D%22-65.4301%22%20width%3D%22146.53%22%20height%3D%22145.657%22%20filterUnits%3D%22userSpaceOnUse%22%20color-interpolation-filters%3D%22sRGB%22%3E%3CfeFlood%20flood-opacity%3D%220%22%20result%3D%22BackgroundImageFix%22%2F%3E%3CfeBlend%20mode%3D%22normal%22%20in%3D%22SourceGraphic%22%20in2%3D%22BackgroundImageFix%22%20result%3D%22shape%22%2F%3E%3CfeGaussianBlur%20stdDeviation%3D%2219%22%20result%3D%22effect1_foregroundBlur%22%2F%3E%3C%2Ffilter%3E%3Cfilter%20id%3D%22ag_fav_f6%22%20x%3D%22-27.0811%22%20y%3D%2212.5675%22%20width%3D%22156.915%22%20height%3D%22163.949%22%20filterUnits%3D%22userSpaceOnUse%22%20color-interpolation-filters%3D%22sRGB%22%3E%3CfeFlood%20flood-opacity%3D%220%22%20result%3D%22BackgroundImageFix%22%2F%3E%3CfeBlend%20mode%3D%22normal%22%20in%3D%22SourceGraphic%22%20in2%3D%22BackgroundImageFix%22%20result%3D%22shape%22%2F%3E%3CfeGaussianBlur%20stdDeviation%3D%2212.5%22%20result%3D%22effect1_foregroundBlur%22%2F%3E%3C%2Ffilter%3E%3Cfilter%20id%3D%22ag_fav_f7%22%20x%3D%2266.2249%22%20y%3D%2232.1605%22%20width%3D%2265.1711%22%20height%3D%2263.1642%22%20filterUnits%3D%22userSpaceOnUse%22%20color-interpolation-filters%3D%22sRGB%22%3E%3CfeFlood%20flood-opacity%3D%220%22%20result%3D%22BackgroundImageFix%22%2F%3E%3CfeBlend%20mode%3D%22normal%22%20in%3D%22SourceGraphic%22%20in2%3D%22BackgroundImageFix%22%20result%3D%22shape%22%2F%3E%3CfeGaussianBlur%20stdDeviation%3D%227.5%22%20result%3D%22effect1_foregroundBlur%22%2F%3E%3C%2Ffilter%3E%3C%2Fdefs%3E%3C%2Fsvg%3E" width="16" height="16" style="display:block;flex-shrink:0;" alt="" />',
  copilot:
    '<svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" xmlns="http://www.w3.org/2000/svg"><path d="M7.998 15.035c-4.562 0-7.873-2.914-7.998-3.749V9.338c.085-.628.677-1.686 1.588-2.065.013-.07.024-.143.036-.218.029-.183.06-.384.126-.612-.201-.508-.254-1.084-.254-1.656 0-.87.128-1.769.693-2.484.579-.733 1.494-1.124 2.724-1.261 1.206-.134 2.262.034 2.944.765.05.053.096.108.139.165.044-.057.094-.112.143-.165.682-.731 1.738-.899 2.944-.765 1.23.137 2.145.528 2.724 1.261.566.715.693 1.614.693 2.484 0 .572-.053 1.148-.254 1.656.066.228.098.429.126.612.012.076.024.148.037.218.924.385 1.522 1.471 1.591 2.095v1.872c0 .766-3.351 3.795-8.002 3.795Zm0-1.485c2.28 0 4.584-1.11 5.002-1.433V7.862l-.023-.116c-.49.21-1.075.291-1.727.291-1.146 0-2.059-.327-2.71-.991A3.222 3.222 0 0 1 8 6.303a3.24 3.24 0 0 1-.544.743c-.65.664-1.563.991-2.71.991-.652 0-1.236-.081-1.727-.291l-.023.116v4.255c.419.323 2.722 1.433 5.002 1.433ZM6.762 2.83c-.193-.206-.637-.413-1.682-.297-1.019.113-1.479.404-1.713.7-.247.312-.369.789-.369 1.554 0 .793.129 1.171.308 1.371.162.181.519.379 1.442.379.853 0 1.339-.235 1.638-.54.315-.322.527-.827.617-1.553.117-.935-.037-1.395-.241-1.614Zm4.155-.297c-1.044-.116-1.488.091-1.681.297-.204.219-.359.679-.242 1.614.091.726.303 1.231.618 1.553.299.305.784.54 1.638.54.922 0 1.28-.198 1.442-.379.179-.2.308-.578.308-1.371 0-.765-.123-1.242-.37-1.554-.233-.296-.693-.587-1.713-.7Z"/><path d="M6.25 9.037a.75.75 0 0 1 .75.75v1.501a.75.75 0 0 1-1.5 0V9.787a.75.75 0 0 1 .75-.75Zm4.25.75v1.501a.75.75 0 0 1-1.5 0V9.787a.75.75 0 0 1 1.5 0Z"/></svg>',
  gemini:
    '<svg width="16" height="16" viewBox="0 0 24 24" fill="none"><path d="M12 2c1.2 5.2 4.8 8.8 10 10-5.2 1.2-8.8 4.8-10 10-1.2-5.2-4.8-8.8-10-10 5.2-1.2 8.8-4.8 10-10Z" fill="#4F46E5"/></svg>',
  opencode:
    '<svg width="16" height="16" viewBox="0 0 512 512" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M320 224V352H192V224H320Z" fill="currentColor" fill-opacity="0.28"/><path fill-rule="evenodd" clip-rule="evenodd" d="M384 416H128V96H384V416ZM320 160H192V352H320V160Z" fill="currentColor"/></svg>',
  kilo:
    '<svg width="16" height="16" viewBox="0 0 512 512" fill="none" xmlns="http://www.w3.org/2000/svg" style="border-radius:3px;"><path d="M512 0H0V512H512V0Z" fill="black"/><path d="M322 377H377V421H307.857L278 391.143V322H322V377ZM421 307.857L391.143 278H322V322L377 322V377H421V307.857ZM234 278H190V322H234V278ZM91 391.143L120.857 421H234V377H135V278H91V391.143ZM371.172 189.999V120.856L341.315 90.9995H278V135H327.172V189.999H278V233.999H421V189.999H371.172ZM135 91H91V233.999H135V184.5H190V233.999H234V184.5L190 140.5H135V91ZM234 91H190V140.5H234V91Z" fill="#FAF74F"/></svg>',
  cursor:
    '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><polygon points="12 2 21 7 21 17 12 22 3 17 3 7"/><path d="M12 22V12M21 7l-9 5-9-5"/></svg>'
}

const EFFORT_LABELS: Array<{ key: EffortLevel; short: string }> = [
  { key: 'low', short: 'Low' },
  { key: 'medium', short: 'Med' },
  { key: 'high', short: 'High' },
  { key: 'xhigh', short: 'XHigh' }
]

const DEFAULT_AGENTS: CliAgentInfo[] = [
  { id: 'claude', label: 'Claude Code', bin: 'claude', penAgent: 'claude', installed: true },
  { id: 'codex', label: 'OpenAI Codex', bin: 'codex', penAgent: 'codex', installed: true },
  { id: 'agy', label: 'Antigravity', bin: 'agy', penAgent: 'agy', installed: true },
  { id: 'copilot', label: 'GitHub Copilot', bin: 'copilot', penAgent: 'copilot', installed: true }
]

const MODELS_CACHE_STORAGE_KEY = 'orca-pen-dev:models-cache'

function loadCachedModels(): Record<string, ModelOption[]> {
  try {
    const raw = localStorage.getItem(MODELS_CACHE_STORAGE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as Record<string, ModelOption[]>
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

function saveCachedModels(cache: Record<string, ModelOption[]>) {
  try {
    localStorage.setItem(MODELS_CACHE_STORAGE_KEY, JSON.stringify(cache))
  } catch {}
}

const AGENT_MODELS: Record<string, ModelOption[]> = loadCachedModels()
const AGENT_MODEL_ERRORS: Record<string, string> = {}

function groupModels(models: ModelOption[]): GroupedModel[] {
  const groups = new Map<string, GroupedModel>()
  for (const m of models) {
    const effortMatch = m.id.match(/-(low|medium|high|xhigh)$/)
    const labelEffort = m.label.match(/\s*\((Low|Medium|High|XHigh)\)$/i)
    const canGroup = Boolean(effortMatch && labelEffort && !m.id.startsWith('gpt-oss'))
    const baseName = canGroup ? m.label.replace(/\s*\((Low|Medium|High|XHigh)\)$/i, '').trim() : m.label
    let g = groups.get(baseName)
    if (!g) {
      g = { baseName, efforts: {}, fallbackId: m.id }
      groups.set(baseName, g)
    }
    if (canGroup && effortMatch) {
      g.efforts[effortMatch[1] as EffortLevel] = m.id
    }
  }
  return Array.from(groups.values())
}

export function createChatBox(options: ChatBoxOptions): ChatBoxHandle {
  let cliAgents = [...DEFAULT_AGENTS]
  let selectedAgentId = options.initialState?.agentId || 'claude'
  let executionMode: 'canvas' | 'terminal' = options.initialState?.executionMode || 'canvas'
  let selectedEffort: EffortLevel = options.initialState?.effort || 'medium'
  const initialModels = AGENT_MODELS[selectedAgentId] ?? []
  let selectedModel =
    options.initialState?.model && (initialModels.length === 0 || initialModels.some((m) => m.id === options.initialState?.model))
      ? options.initialState.model
      : initialModels[0]?.id ?? ''
  let modelsLoading = false
  let chatBusy = false
  let activeJobId: string | null = null
  let messages: ChatMessage[] = []
  let expanded = false
  let liveStartedAt = 0
  let liveLatestLine = ''
  let liveActivities: ChatActivityItem[] = []
  let liveExpanded = false
  let liveTimer: number | null = null
  let livePollTimer: number | null = null

  const dock = document.createElement('div')
  dock.className = 'chat-dock'
  dock.innerHTML = `
    <div class="chat-card" id="chat-card">
      <div class="chat-handle-row" id="chat-handle-row" title="Expand / collapse session history">
        <div class="chat-handle-pill"></div>
      </div>
      <div class="chat-history" id="chat-history"></div>
      <div class="chat-live-bar" id="chat-live-bar">
        <div class="chat-live-head">
          <button class="chat-live-toggle" id="chat-live-toggle" title="Show/hide live steps">
            <span class="chat-spinner visible"></span>
            <span id="chat-live-text" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;"></span>
            <span id="chat-live-arrow" style="opacity:0.65;flex-shrink:0;">›</span>
          </button>
          <button class="icon-btn-sm" id="chat-stop-btn" title="Stop" style="color:#ef4444;font-size:11px;width:auto;padding:0 6px;">Stop</button>
        </div>
        <div class="chat-live-drawer" id="chat-live-drawer"></div>
      </div>
      <div class="chat-input-shell">
        <textarea class="chat-input" id="chat-input" rows="1" placeholder="Ask anything, describe a design or edit (@selected supported)..."></textarea>
        <div class="chat-bar">
          <div class="chat-bar-left">
            <button class="icon-btn-sm" id="chat-attach-btn" title="Mention selected node (@selected)">+</button>
          </div>
          <div class="chat-bar-right">
            <div class="chat-pill-wrap">
              <button class="chat-pill-btn" id="chat-picker-btn" title="Select Agent & Model">
                <span id="chat-picker-icon" style="display:inline-flex;align-items:center;"></span>
                <span id="chat-picker-label"></span>
                <span style="opacity:0.6;">⌄</span>
              </button>
              <div class="chat-popover right agent-model-popover" id="chat-picker-popover"></div>
            </div>
            <button class="chat-send-btn" id="chat-send" title="Send (Enter)">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5"/><path d="m5 12 7-7 7 7"/></svg>
            </button>
          </div>
        </div>
      </div>
    </div>
  `
  options.mount.appendChild(dock)

  const chatCard = dock.querySelector('#chat-card') as HTMLElement
  const chatHandleRow = dock.querySelector('#chat-handle-row') as HTMLElement
  const chatHistoryEl = dock.querySelector('#chat-history') as HTMLElement
  const chatLiveBar = dock.querySelector('#chat-live-bar') as HTMLElement
  const chatLiveToggle = dock.querySelector('#chat-live-toggle') as HTMLButtonElement
  const chatLiveText = dock.querySelector('#chat-live-text') as HTMLElement
  const chatLiveArrow = dock.querySelector('#chat-live-arrow') as HTMLElement
  const chatLiveDrawer = dock.querySelector('#chat-live-drawer') as HTMLElement
  const chatStopBtn = dock.querySelector('#chat-stop-btn') as HTMLButtonElement
  const chatInput = dock.querySelector('#chat-input') as HTMLTextAreaElement
  const chatPickerBtn = dock.querySelector('#chat-picker-btn') as HTMLButtonElement
  const chatPickerIcon = dock.querySelector('#chat-picker-icon') as HTMLElement
  const chatPickerLabel = dock.querySelector('#chat-picker-label') as HTMLElement
  const chatPickerPopover = dock.querySelector('#chat-picker-popover') as HTMLElement
  const chatSend = dock.querySelector('#chat-send') as HTMLButtonElement

  // Locked when the session syncs so edits that change the doc key can't orphan history.
  let chatDocKey = ''
  const getChatStorageKey = () => `orca-pen-dev:chat:${chatDocKey || options.getDocKey()}`

  const saveChatSession = () => {
    try {
      localStorage.setItem(
        getChatStorageKey(),
        JSON.stringify({
          messages: messages.slice(-40),
          expanded,
          activeJobId,
          ...(activeJobId
            ? {
                liveStartedAt,
                liveLatestLine,
                liveActivities: liveActivities.slice(-60),
                liveExpanded
              }
            : {})
        })
      )
    } catch {}
  }

  const ACTIVITY_ICONS: Record<ChatActivityItem['kind'], string> = {
    command: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="m7 15 4-4-4-4"/><path d="M13 15h4"/></svg>',
    tool: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/></svg>',
    edit: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>',
    reasoning: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5a3 3 0 1 0-5.997.125 4 4 0 0 0-2.526 5.77 4 4 0 0 0 .556 6.588A4 4 0 1 0 12 18Z"/><path d="M12 5a3 3 0 1 1 5.997.125 4 4 0 0 1 2.526 5.77 4 4 0 0 1-.556 6.588A4 4 0 1 1 12 18Z"/></svg>',
    info: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 8h.01"/><path d="M11 12h1v4h1"/></svg>'
  }

  const formatDuration = (ms?: number): string => {
    if (!ms || ms < 1000) return '1s'
    const totalSec = Math.round(ms / 1000)
    const min = Math.floor(totalSec / 60)
    const sec = totalSec % 60
    return min > 0 ? `${min}m ${sec}s` : `${sec}s`
  }

  const summarizeActivities = (acts: ChatActivityItem[]): string => {
    const cmds = acts.filter((a) => a.kind === 'command').length
    const tools = acts.filter((a) => a.kind === 'tool' || a.kind === 'info').length
    const edits = acts.filter((a) => a.kind === 'edit').length
    const parts: string[] = []
    if (cmds > 0) parts.push(`Ran ${cmds} ${cmds === 1 ? 'command' : 'commands'}`)
    if (tools > 0) parts.push(`used ${tools} ${tools === 1 ? 'tool' : 'tools'}`)
    if (edits > 0) parts.push(`edited ${edits} ${edits === 1 ? 'file' : 'files'}`)
    if (parts.length === 0) return `${acts.length} ${acts.length === 1 ? 'step' : 'steps'}`
    const first = parts[0].charAt(0).toUpperCase() + parts[0].slice(1)
    if (parts.length === 1) return first
    if (parts.length === 2) return `${first} and ${parts[1]}`
    return `${first}, ${parts.slice(1, -1).join(', ')}, and ${parts[parts.length - 1]}`
  }

  const renderHistory = () => {
    chatCard.classList.toggle('expanded', expanded && messages.length > 0)
    chatHistoryEl.innerHTML = ''
    for (const msg of messages) {
      const div = document.createElement('div')
      div.className = `chat-msg ${msg.role}`
      if (msg.role === 'assistant' && (msg.durationMs !== undefined || (msg.activities && msg.activities.length > 0))) {
        const acts = msg.activities ?? []
        const wrap = document.createElement('div')
        wrap.className = 'chat-work-wrap'

        const workedBtn = document.createElement('button')
        workedBtn.className = 'chat-work-toggle'
        const updateWorkedLabel = () => {
          const arrow = wrap.classList.contains('open') ? '⌄' : '›'
          workedBtn.textContent = `Worked for ${formatDuration(msg.durationMs)} ${arrow}`
        }
        updateWorkedLabel()
        workedBtn.onclick = () => {
          wrap.classList.toggle('open')
          updateWorkedLabel()
        }
        wrap.appendChild(workedBtn)

        const divider = document.createElement('div')
        divider.className = 'chat-work-divider'
        wrap.appendChild(divider)

        if (acts.length > 0) {
          const body = document.createElement('div')
          body.className = 'chat-work-body'
          const sumBtn = document.createElement('button')
          sumBtn.className = 'chat-work-toggle'
          const sumText = summarizeActivities(acts)
          const updateSumLabel = () => {
            const arrow = body.classList.contains('list-open') ? '⌄' : '›'
            sumBtn.innerHTML = `${ACTIVITY_ICONS.tool}<span>${sumText} ${arrow}</span>`
          }
          updateSumLabel()
          sumBtn.onclick = () => {
            body.classList.toggle('list-open')
            updateSumLabel()
          }
          body.appendChild(sumBtn)

          const list = document.createElement('div')
          list.className = 'chat-work-list'
          for (const act of acts) {
            const item = document.createElement('div')
            item.className = 'chat-work-item'
            item.innerHTML =
              `<span style="display:inline-flex;opacity:0.75;flex-shrink:0;">${ACTIVITY_ICONS[act.kind]}</span>` +
              `<span class="chat-work-item-label"></span>` +
              (act.detail ? `<span class="chat-work-item-detail"></span>` : '')
            item.querySelector('.chat-work-item-label')!.textContent = act.label
            if (act.detail) {
              item.querySelector('.chat-work-item-detail')!.textContent = act.detail
            }
            list.appendChild(item)
          }
          body.appendChild(list)
          wrap.appendChild(body)
        }

        div.appendChild(wrap)
      }
      if (msg.role === 'assistant') {
        const ans = document.createElement('div')
        ans.className = 'chat-work-answer chat-md'
        ans.innerHTML = renderMarkdown(msg.text)
        div.appendChild(ans)

        const meta = document.createElement('div')
        meta.className = 'chat-msg-meta'
        const copyBtn = document.createElement('button')
        copyBtn.className = 'chat-msg-copy'
        copyBtn.title = 'Copy'
        copyBtn.innerHTML = COPY_ICON
        copyBtn.onclick = () => {
          void navigator.clipboard?.writeText(msg.text).then(() => {
            copyBtn.innerHTML = CHECK_ICON
            setTimeout(() => (copyBtn.innerHTML = COPY_ICON), 1200)
          })
        }
        const time = document.createElement('span')
        time.textContent = new Date(msg.ts).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
        meta.append(copyBtn, time)
        div.appendChild(meta)
      } else {
        div.textContent = msg.text
      }
      chatHistoryEl.appendChild(div)
    }
    chatHistoryEl.scrollTop = chatHistoryEl.scrollHeight
  }

  const addMessage = (
    role: ChatMessage['role'],
    text: string,
    extra?: { durationMs?: number; activities?: ChatActivityItem[] }
  ) => {
    messages.push({ role, text, ts: Date.now(), ...(extra ?? {}) })
    if (messages.length > 40) messages.shift()
    saveChatSession()
    renderHistory()
  }

  const syncEffortFromModel = (modelId: string) => {
    const m = modelId.match(/-(low|medium|high|xhigh)$/)
    if (m) selectedEffort = m[1] as EffortLevel
  }
  syncEffortFromModel(selectedModel)

  const getActiveAgent = (): CliAgentInfo => cliAgents.find((a) => a.id === selectedAgentId) ?? cliAgents[0]

  const getActiveGroup = (): GroupedModel | undefined => {
    const groups = groupModels(AGENT_MODELS[selectedAgentId] ?? [])
    return groups.find((g) => g.fallbackId === selectedModel || Object.values(g.efforts).includes(selectedModel)) ?? groups[0]
  }

  const renderPickerButton = () => {
    const agent = getActiveAgent()
    const group = getActiveGroup()
    chatPickerIcon.innerHTML = AGENT_SVGS[agent.id] ?? ''
    const modelText = modelsLoading ? 'Loading…' : group ? group.baseName : selectedModel || 'Select model'
    const effortShort = EFFORT_LABELS.find((e) => e.key === selectedEffort)?.short ?? 'Med'
    const hasEfforts = group ? Object.keys(group.efforts).length > 0 : false
    const modeTag = executionMode === 'terminal' ? ' (Term)' : ''
    chatPickerLabel.innerHTML =
      `<span style="font-weight:600;">${agent.label}${modeTag}</span>` +
      `<span style="opacity:0.45;margin:0 4px;">·</span>` +
      `<span style="opacity:0.8;">${modelText}${hasEfforts && !modelsLoading ? ` ${effortShort}` : ''}</span>`
  }

  const refreshModelsForAgent = async (agentId: string, force = false) => {
    if (!force && AGENT_MODELS[agentId]?.length) return
    modelsLoading = true
    delete AGENT_MODEL_ERRORS[agentId]
    if (selectedAgentId === agentId) {
      renderPickerButton()
      if (chatPickerPopover.classList.contains('open')) renderPickerPopover()
    }
    try {
      const res = (await orca.plugin.request('pen.listModels', { agentId, force })) as {
        models?: ModelOption[]
        error?: string
      }
      const models = res?.models ?? []
      AGENT_MODELS[agentId] = models
      if (models.length > 0) {
        saveCachedModels(AGENT_MODELS)
      }
      if (res?.error) AGENT_MODEL_ERRORS[agentId] = res.error
      if (selectedAgentId === agentId) {
        const list = AGENT_MODELS[agentId]
        if (list.length > 0 && !list.some((m) => m.id === selectedModel)) {
          selectedModel = list[0].id
          syncEffortFromModel(selectedModel)
          options.onStateChange?.()
        } else if (list.length === 0) {
          selectedModel = ''
        }
      }
    } catch (err) {
      AGENT_MODELS[agentId] = []
      AGENT_MODEL_ERRORS[agentId] = err instanceof Error ? err.message : 'Failed to load models'
    } finally {
      modelsLoading = false
      if (selectedAgentId === agentId) {
        renderPickerButton()
        if (chatPickerPopover.classList.contains('open')) renderPickerPopover()
      }
    }
  }

  const renderPickerPopover = () => {
    chatPickerPopover.innerHTML = ''
    chatPickerPopover.onclick = (e) => e.stopPropagation()

    const tooltip = document.createElement('div')
    tooltip.className = 'rail-tooltip'
    chatPickerPopover.appendChild(tooltip)

    const showTip = (anchor: HTMLElement, text: string) => {
      const pr = chatPickerPopover.getBoundingClientRect()
      const ar = anchor.getBoundingClientRect()
      tooltip.textContent = text
      tooltip.style.top = `${ar.top - pr.top + ar.height / 2}px`
      tooltip.classList.add('visible')
    }
    const hideTip = () => tooltip.classList.remove('visible')

    const rail = document.createElement('div')
    rail.className = 'agent-rail'
    for (const agent of cliAgents.filter((a) => a.installed)) {
      const btn = document.createElement('button')
      btn.className = 'agent-rail-btn' + (agent.id === selectedAgentId ? ' active' : '')
      btn.innerHTML = AGENT_SVGS[agent.id] ?? agent.bin.slice(0, 2)
      const agentModels = AGENT_MODELS[agent.id] ?? []
      const previewModel =
        agent.id === selectedAgentId
          ? getActiveGroup()?.baseName ?? selectedModel
          : groupModels(agentModels)[0]?.baseName ?? ''
      const tipText = `${agent.label}${previewModel ? ` · ${previewModel}` : ''}`
      btn.addEventListener('mouseenter', () => showTip(btn, tipText))
      btn.addEventListener('mouseleave', hideTip)
      btn.onclick = async () => {
        hideTip()
        selectedAgentId = agent.id
        const models = AGENT_MODELS[agent.id] ?? []
        selectedModel = models[0]?.id ?? ''
        syncEffortFromModel(selectedModel)
        renderPickerButton()
        renderPickerPopover()
        options.onStateChange?.()
        await refreshModelsForAgent(agent.id, false)
      }
      rail.appendChild(btn)
    }
    chatPickerPopover.appendChild(rail)

    const rightCol = document.createElement('div')
    rightCol.className = 'agent-right-col'

    const activeAgent = getActiveAgent()
    const colHead = document.createElement('div')
    colHead.className = 'agent-col-header'
    colHead.innerHTML = `<span>${activeAgent.label}</span>`
    const modeChip = document.createElement('button')
    modeChip.className = 'mode-chip'
    modeChip.textContent = executionMode === 'terminal' ? 'Terminal' : 'Canvas'
    modeChip.onclick = () => {
      executionMode = executionMode === 'canvas' ? 'terminal' : 'canvas'
      renderPickerButton()
      renderPickerPopover()
      options.onStateChange?.()
    }
    colHead.appendChild(modeChip)
    rightCol.appendChild(colHead)

    const searchRow = document.createElement('div')
    searchRow.className = 'model-search-row'
    searchRow.innerHTML = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>`
    const searchInput = document.createElement('input')
    searchInput.className = 'model-search-input'
    searchInput.placeholder = `Search ${activeAgent.label} models...`
    const refreshBtn = document.createElement('button')
    refreshBtn.className = 'icon-btn-sm'
    refreshBtn.title = 'Refresh models'
    refreshBtn.innerHTML = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 16h5v5"/></svg>`
    refreshBtn.onclick = () => void refreshModelsForAgent(selectedAgentId, true)
    searchRow.append(searchInput, refreshBtn)
    rightCol.appendChild(searchRow)

    const listEl = document.createElement('div')
    listEl.className = 'model-list'
    rightCol.appendChild(listEl)

    const allGroups = groupModels(AGENT_MODELS[selectedAgentId] ?? [])
    const renderItems = (query: string) => {
      listEl.innerHTML = ''
      if (modelsLoading) {
        listEl.innerHTML = `<div style="flex:1;display:flex;align-items:center;justify-content:center;gap:8px;padding:24px 10px;font-size:12.5px;opacity:0.65;"><span class="chat-spinner visible"></span><span>Loading models…</span></div>`
        return
      }
      const q = query.trim().toLowerCase()
      const filtered = q ? allGroups.filter((g) => g.baseName.toLowerCase().includes(q)) : allGroups
      if (filtered.length === 0) {
        const errText = AGENT_MODEL_ERRORS[selectedAgentId]
        listEl.innerHTML = `<div style="padding:18px 10px;font-size:12.5px;opacity:0.6;text-align:center;">${errText ? errText.slice(0, 120) : 'No available models'}</div>`
        return
      }
      const activeGroup = getActiveGroup()
      for (const g of filtered) {
        const isActive = activeGroup?.baseName === g.baseName
        const resolvedId = g.efforts[selectedEffort] ?? Object.values(g.efforts)[0] ?? g.fallbackId
        const btn = document.createElement('button')
        btn.className = 'model-item' + (isActive ? ' active' : '')
        btn.title = resolvedId
        btn.innerHTML = `<span>${g.baseName}</span><span>${isActive ? '✓' : ''}</span>`
        btn.onclick = () => {
          selectedModel = resolvedId
          syncEffortFromModel(selectedModel)
          renderPickerButton()
          chatPickerPopover.classList.remove('open')
          options.onStateChange?.()
        }
        listEl.appendChild(btn)
      }
    }

    searchInput.addEventListener('input', () => renderItems(searchInput.value))
    renderItems('')

    const effortBar = document.createElement('div')
    effortBar.className = 'model-effort-bar'
    effortBar.innerHTML = `<span>Effort</span>`
    const pills = document.createElement('div')
    pills.className = 'effort-pills'
    for (const { key, short } of EFFORT_LABELS) {
      const btn = document.createElement('button')
      btn.className = 'effort-btn' + (selectedEffort === key ? ' active' : '')
      btn.textContent = short
      btn.onclick = () => {
        selectedEffort = key
        const g = getActiveGroup()
        if (g?.efforts[key]) {
          selectedModel = g.efforts[key]!
        }
        renderPickerButton()
        renderPickerPopover()
        options.onStateChange?.()
      }
      pills.appendChild(btn)
    }
    effortBar.appendChild(pills)
    rightCol.appendChild(effortBar)

    chatPickerPopover.appendChild(rightCol)
    requestAnimationFrame(() => searchInput.focus())
  }

  const updateChatSendState = () => {
    chatSend.classList.toggle('ready', !chatBusy && chatInput.value.trim().length > 0)
    chatSend.disabled = chatBusy
  }

  const renderLiveDrawer = () => {
    chatLiveBar.classList.toggle('live-open', liveExpanded)
    chatLiveArrow.textContent = liveExpanded ? '⌄' : '›'
    const elapsed = liveStartedAt ? formatDuration(Date.now() - liveStartedAt) : '0s'
    chatLiveText.textContent = liveLatestLine ? `Working for ${elapsed} · ${liveLatestLine}` : `Working for ${elapsed}…`

    chatLiveDrawer.innerHTML = ''
    if (liveActivities.length === 0) {
      const empty = document.createElement('div')
      empty.className = 'chat-work-item'
      empty.textContent = liveLatestLine || 'Waiting for agent steps…'
      chatLiveDrawer.appendChild(empty)
      return
    }
    const sum = document.createElement('div')
    sum.className = 'chat-work-item'
    sum.style.fontWeight = '600'
    sum.innerHTML = `${ACTIVITY_ICONS.tool}<span>${summarizeActivities(liveActivities)}</span>`
    chatLiveDrawer.appendChild(sum)
    for (const act of liveActivities) {
      const item = document.createElement('div')
      item.className = 'chat-work-item'
      item.innerHTML =
        `<span style="display:inline-flex;opacity:0.75;flex-shrink:0;">${ACTIVITY_ICONS[act.kind]}</span>` +
        `<span class="chat-work-item-label"></span>` +
        (act.detail ? `<span class="chat-work-item-detail"></span>` : '')
      item.querySelector('.chat-work-item-label')!.textContent = act.label
      if (act.detail) {
        item.querySelector('.chat-work-item-detail')!.textContent = act.detail
      }
      chatLiveDrawer.appendChild(item)
    }
    chatLiveDrawer.scrollTop = chatLiveDrawer.scrollHeight
  }

  chatLiveToggle.addEventListener('click', () => {
    liveExpanded = !liveExpanded
    saveChatSession()
    renderLiveDrawer()
  })

  const applyJobSnapshot = (job: {
    jobId: string
    status: 'running' | 'done' | 'error'
    startedAt?: number
    logs: string[]
    activities?: ChatActivityItem[]
    documentJson?: string
    summary?: string
    error?: string
  }) => {
    if (job.status === 'running') {
      activeJobId = job.jobId
      const latest = job.logs[job.logs.length - 1] ?? (liveLatestLine || 'Working…')
      const acts = job.activities && job.activities.length >= liveActivities.length ? job.activities : liveActivities
      setRunningUi(true, latest, job.startedAt, acts)
      saveChatSession()
      if (job.documentJson) {
        const parsed = parsePenDocument(job.documentJson)
        if (parsed.ok) options.onApplyDocument(parsed.doc)
      }
      return
    }
    if (activeJobId === job.jobId) {
      activeJobId = null
      setRunningUi(false)
      if (job.status === 'done' && job.documentJson) {
        const parsed = parsePenDocument(job.documentJson)
        if (parsed.ok) options.onApplyDocument(parsed.doc)
        addMessage('assistant', job.summary || 'Updated canvas.', {
          durationMs: job.startedAt ? Date.now() - job.startedAt : undefined,
          activities: job.activities
        })
        expanded = true
      } else if (job.status === 'error') {
        addMessage('error', job.error ?? 'Generation failed')
      }
      saveChatSession()
      renderHistory()
    }
  }

  const setRunningUi = (running: boolean, text = '', startedAt?: number, activities?: ChatActivityItem[]) => {
    chatBusy = running
    chatLiveBar.classList.toggle('visible', running)
    if (running) {
      liveStartedAt = startedAt ?? (liveStartedAt || Date.now())
      if (text) liveLatestLine = text
      if (activities) liveActivities = [...activities]
      if (liveTimer === null) {
        liveTimer = window.setInterval(() => {
          const elapsed = liveStartedAt ? formatDuration(Date.now() - liveStartedAt) : '0s'
          chatLiveText.textContent = liveLatestLine ? `Working for ${elapsed} · ${liveLatestLine}` : `Working for ${elapsed}…`
        }, 1000)
      }
      if (livePollTimer === null) {
        livePollTimer = window.setInterval(async () => {
          if (!activeJobId) return
          try {
            const res = (await orca.plugin.request('pen.getJobState', {
              docKey: options.getDocKey(),
              jobId: activeJobId
            })) as { job?: Parameters<typeof applyJobSnapshot>[0] | null }
            if (res?.job) applyJobSnapshot(res.job)
          } catch {}
        }, 2500)
      }
      renderLiveDrawer()
    } else {
      if (liveTimer !== null) {
        clearInterval(liveTimer)
        liveTimer = null
      }
      if (livePollTimer !== null) {
        clearInterval(livePollTimer)
        livePollTimer = null
      }
      liveStartedAt = 0
      liveLatestLine = ''
      liveActivities = []
      liveExpanded = false
      chatLiveBar.classList.remove('live-open')
    }
    updateChatSendState()
  }

  chatHandleRow.addEventListener('click', () => {
    if (messages.length === 0) return
    expanded = !expanded
    saveChatSession()
    renderHistory()
  })

  chatInput.addEventListener('input', () => {
    chatInput.style.height = 'auto'
    chatInput.style.height = `${Math.min(110, chatInput.scrollHeight)}px`
    updateChatSendState()
  })

  const refreshInstalledAgents = async () => {
    try {
      const res = (await orca.plugin.request('pen.listAgents')) as { agents?: CliAgentInfo[] }
      if (res?.agents?.length) {
        const installed = res.agents.filter((a) => a.installed)
        if (installed.length > 0) {
          const prevIds = cliAgents.map((a) => a.id).join(',')
          const nextIds = installed.map((a) => a.id).join(',')
          cliAgents = installed
          if (!cliAgents.some((a) => a.id === selectedAgentId)) {
            selectedAgentId = cliAgents[0].id
            selectedModel = AGENT_MODELS[selectedAgentId]?.[0]?.id ?? ''
          }
          if (prevIds !== nextIds) {
            renderPickerButton()
            if (chatPickerPopover.classList.contains('open')) renderPickerPopover()
          }
        }
      }
    } catch {}
  }

  chatPickerBtn.addEventListener('click', (e) => {
    e.stopPropagation()
    const willOpen = !chatPickerPopover.classList.contains('open')
    if (willOpen) {
      renderPickerPopover()
      void refreshInstalledAgents()
    }
    chatPickerPopover.classList.toggle('open', willOpen)
  })

  window.addEventListener('focus', () => {
    void refreshInstalledAgents()
    if (activeJobId) void refreshFromWorker()
  })

  window.addEventListener('click', () => {
    chatPickerPopover.classList.remove('open')
  })

  dock.querySelector('#chat-attach-btn')!.addEventListener('click', () => {
    const node = options.getSelectedNode()
    const mention = node ? `@${node.name || node.id} ` : '@selected '
    chatInput.value = `${chatInput.value}${mention}`
    chatInput.focus()
    updateChatSendState()
  })

  chatStopBtn.addEventListener('click', async () => {
    if (!activeJobId) return
    const id = activeJobId
    activeJobId = null
    await orca.plugin.request('pen.cancelGenerate', { jobId: id }).catch(() => {})
    setRunningUi(false)
    addMessage('error', 'Cancelled generation.')
    saveChatSession()
  })

  orca.plugin.on('pen.jobProgress', (payload) => {
    const data = payload as { jobId?: string; line?: string; activity?: ChatActivityItem }
    if (!activeJobId || data?.jobId !== activeJobId) return
    if (data.line) liveLatestLine = data.line
    if (data.activity) {
      liveActivities.push(data.activity)
      if (liveActivities.length > 60) liveActivities.shift()
    }
    saveChatSession()
    renderLiveDrawer()
  })

  orca.plugin.on('pen.jobDocument', (payload) => {
    const data = payload as { jobId?: string; documentJson?: string }
    if (!activeJobId || data?.jobId !== activeJobId || !data.documentJson) return
    const parsed = parsePenDocument(data.documentJson)
    if (parsed.ok) {
      options.onApplyDocument(parsed.doc)
    }
  })

  orca.plugin.on('pen.jobDone', (payload) => {
    const data = payload as {
      jobId?: string
      ok?: boolean
      documentJson?: string
      summary?: string
      error?: string
      durationMs?: number
      activities?: ChatActivityItem[]
    }
    if (!activeJobId || data?.jobId !== activeJobId) return
    activeJobId = null
    setRunningUi(false)

    if (!data.ok || !data.documentJson) {
      addMessage('error', data?.error ?? 'Generation failed')
      saveChatSession()
      return
    }
    const parsed = parsePenDocument(data.documentJson)
    if (!parsed.ok) {
      addMessage('error', `Invalid .pen output: ${parsed.error}`)
      saveChatSession()
      return
    }
    options.onApplyDocument(parsed.doc)
    addMessage('assistant', data.summary || `Updated canvas (${selectedModel}).`, {
      durationMs: data.durationMs,
      activities: data.activities
    })
    expanded = true
    saveChatSession()
    renderHistory()
  })

  const buildSessionPrompt = (rawPrompt: string): string => {
    const recent = messages
      .filter((m) => m.role !== 'error')
      .slice(-6)
      .map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.text}`)
      .join('\n')
    const selNode = options.getSelectedNode()
    const selInfo = selNode
      ? `\n\n(Selected node: id="${selNode.id}", name="${selNode.name ?? ''}", type="${selNode.type}")`
      : ''
    return recent ? `Previous session context:\n${recent}\n\nCurrent request: ${rawPrompt}${selInfo}` : `${rawPrompt}${selInfo}`
  }

  const sendChatPrompt = async () => {
    const rawPrompt = chatInput.value.trim()
    if (!rawPrompt || chatBusy || options.isReadOnly()) return

    const agent = getActiveAgent()
    const prompt = buildSessionPrompt(rawPrompt)
    addMessage('user', rawPrompt)
    chatInput.value = ''
    chatInput.style.height = 'auto'

    if (executionMode === 'terminal') {
      setRunningUi(true, `Handing off to ${agent.label} terminal…`)
      try {
        const res = (await orca.plugin.request('pen.launchTerminalAgent', {
          agent: agent.bin,
          prompt
        })) as { ok: boolean; error?: string }
        setRunningUi(false)
        if (!res?.ok) {
          addMessage('error', res?.error ?? 'Failed to launch terminal agent')
          return
        }
        addMessage('assistant', `Handed off to ${agent.label} terminal.`)
        expanded = true
        saveChatSession()
        renderHistory()
      } catch (err) {
        setRunningUi(false)
        addMessage('error', err instanceof Error ? err.message : String(err))
      }
      return
    }

    setRunningUi(true, `Starting ${agent.label} (${selectedModel})…`)
    try {
      const docKey = options.ensureDocKey ? await options.ensureDocKey() : options.getDocKey()
      const res = (await orca.plugin.request('pen.startGenerate', {
        docKey,
        prompt,
        agentId: agent.id,
        provider: agent.penAgent,
        model: selectedModel,
        documentJson: serializePenDocument(options.getDocument())
      })) as { ok: boolean; jobId?: string; error?: string }

      if (!res?.ok || !res.jobId) {
        setRunningUi(false)
        addMessage('error', res?.error ?? 'Failed to start generation')
        return
      }
      activeJobId = res.jobId
      saveChatSession()
    } catch (err) {
      setRunningUi(false)
      addMessage('error', err instanceof Error ? err.message : String(err))
    }
  }

  const syncSession = () => {
    chatDocKey = options.getDocKey()
    let savedLiveStartedAt = 0
    let savedLiveLine = ''
    let savedLiveActivities: ChatActivityItem[] = []
    let savedLiveExpanded = false
    try {
      const raw = localStorage.getItem(getChatStorageKey())
      if (raw) {
        const st = JSON.parse(raw) as {
          messages?: ChatMessage[]
          expanded?: boolean
          activeJobId?: string | null
          liveStartedAt?: number
          liveLatestLine?: string
          liveActivities?: ChatActivityItem[]
          liveExpanded?: boolean
        }
        messages = Array.isArray(st.messages) ? st.messages : []
        expanded = Boolean(st.expanded)
        activeJobId = st.activeJobId ?? null
        savedLiveStartedAt = st.liveStartedAt ?? 0
        savedLiveLine = st.liveLatestLine ?? ''
        savedLiveActivities = Array.isArray(st.liveActivities) ? st.liveActivities : []
        savedLiveExpanded = Boolean(st.liveExpanded)
      } else {
        messages = []
        expanded = false
        activeJobId = null
      }
    } catch {}
    renderHistory()
    if (activeJobId) {
      liveExpanded = savedLiveExpanded
      setRunningUi(true, savedLiveLine || 'Working…', savedLiveStartedAt || Date.now(), savedLiveActivities)
    } else {
      setRunningUi(false)
    }

    void refreshFromWorker(true)
  }

  // Re-attach to a running job or collect one that finished while this tab was hidden.
  const refreshFromWorker = async (clearOnError = false) => {
    {
      try {
        const res = (await orca.plugin.request('pen.getJobState', {
          docKey: options.getDocKey(),
          jobId: activeJobId
        })) as { job?: Parameters<typeof applyJobSnapshot>[0] | null }
        const job = res?.job
        if (!job) {
          activeJobId = null
          setRunningUi(false)
          saveChatSession()
          return
        }
        if (job.status === 'running' || activeJobId === job.jobId) {
          applyJobSnapshot(job)
          return
        }
        activeJobId = null
        setRunningUi(false)
        saveChatSession()
      } catch {
        if (!clearOnError) return
        activeJobId = null
        setRunningUi(false)
        saveChatSession()
      }
    }
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && activeJobId) void refreshFromWorker()
  })

  chatSend.addEventListener('click', () => void sendChatPrompt())
  chatInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      void sendChatPrompt()
    }
  })

  renderPickerButton()
  void (async () => {
    await refreshInstalledAgents()
    await refreshModelsForAgent(selectedAgentId)
  })()

  return {
    getState: () => ({ agentId: selectedAgentId, model: selectedModel, effort: selectedEffort, executionMode }),
    syncSession
  }
}
