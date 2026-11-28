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

export interface ChatBoxOptions {
  mount: HTMLElement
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
}

const AGENT_SVGS: Record<string, string> = {
  claude:
    '<svg width="16" height="16" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path fill="#D97757" fill-rule="nonzero" d="M4.709 15.955l4.72-2.647.08-.23-.08-.128H9.2l-.79-.048-2.698-.073-2.339-.097-2.266-.122-.571-.121L0 11.784l.055-.352.48-.321.686.06 1.52.103 2.278.158 1.652.097 2.449.255h.389l.055-.157-.134-.098-.103-.097-2.358-1.596-2.552-1.688-1.336-.972-.724-.491-.364-.462-.158-1.008.656-.722.881.06.225.061.893.686 1.908 1.476 2.491 1.833.365.304.145-.103.019-.073-.164-.274-1.355-2.446-1.446-2.49-.644-1.032-.17-.619a2.97 2.97 0 01-.104-.729L6.283.134 6.696 0l.996.134.42.364.62 1.414 1.002 2.229 1.555 3.03.456.898.243.832.091.255h.158V9.01l.128-1.706.237-2.095.23-2.695.08-.76.376-.91.747-.492.584.28.48.685-.067.444-.286 1.851-.559 2.903-.364 1.942h.212l.243-.242.985-1.306 1.652-2.064.73-.82.85-.904.547-.431h1.033l.76 1.129-.34 1.166-1.064 1.347-.881 1.142-1.264 1.7-.79 1.36.073.11.188-.02 2.856-.606 1.543-.28 1.841-.315.833.388.091.395-.328.807-1.969.486-2.309.462-3.439.813-.042.03.049.061 1.549.146.662.036h1.622l3.02.225.79.522.474.638-.079.485-1.215.62-1.64-.389-3.829-.91-1.312-.329h-.182v.11l1.093 1.068 2.006 1.81 2.509 2.33.127.578-.322.455-.34-.049-2.205-1.657-.851-.747-1.926-1.62h-.128v.17l.444.649 2.345 3.521.122 1.08-.17.353-.608.213-.668-.122-1.374-1.925-1.415-2.167-1.143-1.943-.14.08-.674 7.254-.316.37-.729.28-.607-.461-.322-.747.322-1.476.389-1.924.315-1.53.286-1.9.17-.632-.012-.042-.14.018-1.434 1.967-2.18 2.945-1.726 1.845-.414.164-.717-.37.067-.662.401-.589 2.388-3.036 1.44-1.882.93-1.086-.006-.158h-.055L4.132 18.56l-1.13.146-.487-.456.061-.746.231-.243 1.908-1.312-.006.006z"/></svg>',
  codex:
    '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" fill-rule="evenodd" xmlns="http://www.w3.org/2000/svg"><path d="M9.205 8.658v-2.26c0-.19.072-.333.238-.428l4.543-2.616c.619-.357 1.356-.523 2.117-.523 2.854 0 4.662 2.212 4.662 4.566 0 .167 0 .357-.024.547l-4.71-2.759a.797.797 0 00-.856 0l-5.97 3.473zm10.609 8.8V12.06c0-.333-.143-.57-.429-.737l-5.97-3.473 1.95-1.118a.433.433 0 01.476 0l4.543 2.617c1.309.76 2.189 2.378 2.189 3.948 0 1.808-1.07 3.473-2.76 4.163zM7.802 12.703l-1.95-1.142c-.167-.095-.239-.238-.239-.428V5.899c0-2.545 1.95-4.472 4.591-4.472 1 0 1.927.333 2.712.928L8.23 5.067c-.285.166-.428.404-.428.737v6.898zM12 15.128l-2.795-1.57v-3.33L12 8.658l2.795 1.57v3.33L12 15.128zm1.796 7.23c-1 0-1.927-.332-2.712-.927l4.686-2.712c.285-.166.428-.404.428-.737v-6.898l1.974 1.142c.167.095.238.238.238.428v5.233c0 2.545-1.974 4.472-4.614 4.472zm-5.637-5.303l-4.544-2.617c-1.308-.761-2.188-2.378-2.188-3.948A4.482 4.482 0 014.21 6.327v5.423c0 .333.143.571.428.738l5.947 3.449-1.95 1.118a.432.432 0 01-.476 0zm-.262 3.9c-2.688 0-4.662-2.021-4.662-4.519 0-.19.024-.38.047-.57l4.686 2.71c.286.167.571.167.856 0l5.97-3.448v2.26c0 .19-.07.333-.237.428l-4.543 2.616c-.619.357-1.356.523-2.117.523zm5.899 2.83a5.947 5.947 0 005.827-4.756C22.287 18.339 24 15.84 24 13.296c0-1.665-.713-3.282-1.998-4.448.119-.5.19-.999.19-1.498 0-3.401-2.759-5.947-5.946-5.947-.642 0-1.26.095-1.88.31A5.962 5.962 0 0010.205 0a5.947 5.947 0 00-5.827 4.757C1.713 5.447 0 7.945 0 10.49c0 1.666.713 3.283 1.998 4.448-.119.5-.19 1-.19 1.499 0 3.401 2.759 5.946 5.946 5.946.642 0 1.26-.095 1.88-.309a5.96 5.96 0 004.162 1.713z"/></svg>',
  agy:
    '<img src="data:image/svg+xml,%3Csvg%20width%3D%2216%22%20height%3D%2216%22%20viewBox%3D%220%200%20136%20136%22%20fill%3D%22none%22%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%3E%3Cg%20transform%3D%22translate(12%2010)%22%3E%3Cpath%20d%3D%22M89.6992%2093.695C94.3659%2097.195%20101.366%2094.8617%2094.9492%2088.445C75.6992%2069.7783%2079.7825%2018.445%2055.8659%2018.445C31.9492%2018.445%2036.0325%2069.7783%2016.7825%2088.445C9.78251%2095.445%2017.3658%2097.195%2022.0325%2093.695C40.1159%2081.445%2038.9492%2059.8617%2055.8659%2059.8617C72.7825%2059.8617%2071.6159%2081.445%2089.6992%2093.695Z%22%20fill%3D%22%233186FF%22%2F%3E%3Cmask%20id%3D%22ag_fav_m%22%20style%3D%22mask-type%3Aalpha%22%20maskUnits%3D%22userSpaceOnUse%22%20x%3D%2213%22%20y%3D%2218%22%20width%3D%2285%22%20height%3D%2278%22%3E%3Cpath%20d%3D%22M89.6992%2093.695C94.3659%2097.195%20101.366%2094.8617%2094.9492%2088.445C75.6992%2069.7783%2079.7825%2018.445%2055.8659%2018.445C31.9492%2018.445%2036.0325%2069.7783%2016.7825%2088.445C9.78251%2095.445%2017.3658%2097.195%2022.0325%2093.695C40.1159%2081.445%2038.9492%2059.8617%2055.8659%2059.8617C72.7825%2059.8617%2071.6159%2081.445%2089.6992%2093.695Z%22%20fill%3D%22black%22%2F%3E%3C%2Fmask%3E%3Cg%20mask%3D%22url(%23ag_fav_m)%22%3E%3Cg%20filter%3D%22url(%23ag_fav_f0)%22%3E%3Cellipse%20cx%3D%2222.7873%22%20cy%3D%2226.8098%22%20rx%3D%2222.7873%22%20ry%3D%2226.8098%22%20transform%3D%22matrix(-0.112784%200.99362%20-0.99362%20-0.112781%2066.2473%20-15.5344)%22%20fill%3D%22%23FFE432%22%2F%3E%3C%2Fg%3E%3Cg%20filter%3D%22url(%23ag_fav_f1)%22%3E%3Cellipse%20cx%3D%2296.491%22%20cy%3D%2235.1231%22%20rx%3D%2229.5007%22%20ry%3D%2230.1492%22%20transform%3D%22rotate(76.9243%2096.491%2035.1231)%22%20fill%3D%22%23FC413D%22%2F%3E%3C%2Fg%3E%3Cg%20filter%3D%22url(%23ag_fav_f2)%22%3E%3Cellipse%20cx%3D%229.02988%22%20cy%3D%2241.6647%22%20rx%3D%2230.832%22%20ry%3D%2239.9417%22%20transform%3D%22rotate(74.1257%209.02988%2041.6647)%22%20fill%3D%22%2300B95C%22%2F%3E%3C%2Fg%3E%3Cg%20filter%3D%22url(%23ag_fav_f3)%22%3E%3Cellipse%20cx%3D%2211.2212%22%20cy%3D%2242.8915%22%20rx%3D%2230.22%22%20ry%3D%2233.2695%22%20transform%3D%22rotate(45.6065%2011.2212%2042.8915)%22%20fill%3D%22%2300B95C%22%2F%3E%3C%2Fg%3E%3Cg%20filter%3D%22url(%23ag_fav_f4)%22%3E%3Cellipse%20cx%3D%2275.7546%22%20cy%3D%22104.822%22%20rx%3D%2229.0177%22%20ry%3D%2227.943%22%20transform%3D%22rotate(76.9243%2075.7546%20104.822)%22%20fill%3D%22%233186FF%22%2F%3E%3C%2Fg%3E%3Cg%20filter%3D%22url(%23ag_fav_f5)%22%3E%3Cellipse%20cx%3D%2233.5661%22%20cy%3D%2235.4043%22%20rx%3D%2233.5661%22%20ry%3D%2235.4043%22%20transform%3D%22matrix(-0.409539%200.912293%20-0.912294%20-0.409537%20101.25%20-15.1674)%22%20fill%3D%22%23FBBC04%22%2F%3E%3C%2Fg%3E%3Cg%20filter%3D%22url(%23ag_fav_f6)%22%3E%3Cpath%20d%3D%22M2.56802%20149.695C-15.8116%20142.48%2015.5987%2083.1163%2023.4093%2063.2203C31.22%2043.3244%2052.4514%2033.0447%2070.831%2040.26C89.2107%2047.4753%20110.996%2087.2162%20103.185%20107.112C95.3742%20127.008%2020.9477%20156.91%202.56802%20149.695Z%22%20fill%3D%22%233186FF%22%2F%3E%3C%2Fg%3E%3Cg%20filter%3D%22url(%23ag_fav_f7)%22%3E%3Cpath%20d%3D%22M113.934%2075.8079C109.013%2081.5509%2096.1724%2078.6224%2085.253%2069.2667C74.3335%2059.911%2069.4704%2047.6711%2074.391%2041.928C79.3116%2036.185%2092.1525%2039.1136%20103.072%2048.4692C113.991%2057.8249%20118.855%2070.0648%20113.934%2075.8079Z%22%20fill%3D%22%23749BFF%22%2F%3E%3C%2Fg%3E%3Cg%20filter%3D%22url(%23ag_fav_f8)%22%3E%3Cellipse%20cx%3D%2292.611%22%20cy%3D%2223.7962%22%20rx%3D%2244.2411%22%20ry%3D%2227.5016%22%20transform%3D%22rotate(34.0763%2092.611%2023.7962)%22%20fill%3D%22%23FC413D%22%2F%3E%3C%2Fg%3E%3Cg%20filter%3D%22url(%23ag_fav_f9)%22%3E%3Cellipse%20cx%3D%2223.4949%22%20cy%3D%2229.5887%22%20rx%3D%2223.7071%22%20ry%3D%2213.7869%22%20transform%3D%22rotate(112.516%2023.4949%2029.5887)%22%20fill%3D%22%23FFEE48%22%2F%3E%3C%2Fg%3E%3C%2Fg%3E%3C%2Fg%3E%3Cdefs%3E%3Cfilter%20id%3D%22ag_fav_f0%22%20x%3D%222.49348%22%20y%3D%22-26.5423%22%20width%3D%2269.0899%22%20height%3D%2261.2525%22%20filterUnits%3D%22userSpaceOnUse%22%20color-interpolation-filters%3D%22sRGB%22%3E%3CfeGaussianBlur%20stdDeviation%3D%223.89034%22%2F%3E%3C%2Ffilter%3E%3Cfilter%20id%3D%22ag_fav_f1%22%20x%3D%2228.7524%22%20y%3D%22-32.0333%22%20width%3D%22135.477%22%20height%3D%22134.313%22%20filterUnits%3D%22userSpaceOnUse%22%20color-interpolation-filters%3D%22sRGB%22%3E%3CfeGaussianBlur%20stdDeviation%3D%2218.8078%22%2F%3E%3C%2Ffilter%3E%3Cfilter%20id%3D%22ag_fav_f2%22%20x%3D%22-62.2884%22%20y%3D%22-21.9253%22%20width%3D%22142.637%22%20height%3D%22127.18%22%20filterUnits%3D%22userSpaceOnUse%22%20color-interpolation-filters%3D%22sRGB%22%3E%3CfeGaussianBlur%20stdDeviation%3D%2215.9884%22%2F%3E%3C%2Ffilter%3E%3Cfilter%20id%3D%22ag_fav_f3%22%20x%3D%22-52.5697%22%20y%3D%22-20.8346%22%20width%3D%22127.582%22%20height%3D%22127.452%22%20filterUnits%3D%22userSpaceOnUse%22%20color-interpolation-filters%3D%22sRGB%22%3E%3CfeGaussianBlur%20stdDeviation%3D%2215.9884%22%2F%3E%3C%2Ffilter%3E%3Cfilter%20id%3D%22ag_fav_f4%22%20x%3D%2217.3619%22%20y%3D%2245.4646%22%20width%3D%22116.786%22%20height%3D%22118.715%22%20filterUnits%3D%22userSpaceOnUse%22%20color-interpolation-filters%3D%22sRGB%22%3E%3CfeGaussianBlur%20stdDeviation%3D%2215.1937%22%2F%3E%3C%2Ffilter%3E%3Cfilter%20id%3D%22ag_fav_f5%22%20x%3D%22-7.44765%22%20y%3D%22-60.4737%22%20width%3D%22125.303%22%20height%3D%22122.858%22%20filterUnits%3D%22userSpaceOnUse%22%20color-interpolation-filters%3D%22sRGB%22%3E%3CfeGaussianBlur%20stdDeviation%3D%2213.7698%22%2F%3E%3C%2Ffilter%3E%3Cfilter%20id%3D%22ag_fav_f6%22%20x%3D%22-27.7086%22%20y%3D%2213.3597%22%20width%3D%22157.119%22%20height%3D%22162.029%22%20filterUnits%3D%22userSpaceOnUse%22%20color-interpolation-filters%3D%22sRGB%22%3E%3CfeGaussianBlur%20stdDeviation%3D%2212.297%22%2F%3E%3C%2Ffilter%3E%3Cfilter%20id%3D%22ag_fav_f7%22%20x%3D%2250.4638%22%20y%3D%2216.981%22%20width%3D%2287.3973%22%20height%3D%2283.7738%22%20filterUnits%3D%22userSpaceOnUse%22%20color-interpolation-filters%3D%22sRGB%22%3E%3CfeGaussianBlur%20stdDeviation%3D%2211.0036%22%2F%3E%3C%2Ffilter%3E%3Cfilter%20id%3D%22ag_fav_f8%22%20x%3D%2234.2604%22%20y%3D%22-28.457%22%20width%3D%22116.701%22%20height%3D%22104.506%22%20filterUnits%3D%22userSpaceOnUse%22%20color-interpolation-filters%3D%22sRGB%22%3E%3CfeGaussianBlur%20stdDeviation%3D%229.29385%22%2F%3E%3C%2Ffilter%3E%3Cfilter%20id%3D%22ag_fav_f9%22%20x%3D%22-15.1522%22%20y%3D%22-15.9493%22%20width%3D%2277.2941%22%20height%3D%2291.076%22%20filterUnits%3D%22userSpaceOnUse%22%20color-interpolation-filters%3D%22sRGB%22%3E%3CfeGaussianBlur%20stdDeviation%3D%2211.5027%22%2F%3E%3C%2Ffilter%3E%3C%2Fdefs%3E%3C%2Fsvg%3E" width="16" height="16" style="display:block;flex-shrink:0;" alt="" />',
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

const AGENT_MODELS: Record<string, ModelOption[]> = {}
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

  const dock = document.createElement('div')
  dock.className = 'chat-dock'
  dock.innerHTML = `
    <div class="chat-activity" id="chat-activity">
      <div class="chat-activity-head">
        <span style="display:inline-flex;align-items:center;gap:7px;min-width:0;">
          <span class="chat-spinner" id="chat-head-spinner"></span>
          <span id="chat-status-text" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;"></span>
        </span>
        <span style="display:inline-flex;align-items:center;gap:4px;flex-shrink:0;">
          <button class="icon-btn-sm" id="chat-stop-btn" title="Stop" style="display:none;color:#ef4444;font-size:11px;width:auto;padding:0 5px;">Stop</button>
          <button class="icon-btn-sm" id="chat-toggle-log" title="Expand / Collapse log">▾</button>
          <button class="icon-btn-sm" id="chat-status-close" title="Dismiss">×</button>
        </span>
      </div>
      <div class="chat-activity-log" id="chat-activity-log"></div>
    </div>
    <div class="chat-box">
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
          <span class="chat-spinner" id="chat-spinner"></span>
          <button class="chat-send-btn" id="chat-send" title="Send (Enter)">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5"/><path d="m5 12 7-7 7 7"/></svg>
          </button>
        </div>
      </div>
    </div>
  `
  options.mount.appendChild(dock)

  const chatInput = dock.querySelector('#chat-input') as HTMLTextAreaElement
  const chatPickerBtn = dock.querySelector('#chat-picker-btn') as HTMLButtonElement
  const chatPickerIcon = dock.querySelector('#chat-picker-icon') as HTMLElement
  const chatPickerLabel = dock.querySelector('#chat-picker-label') as HTMLElement
  const chatPickerPopover = dock.querySelector('#chat-picker-popover') as HTMLElement
  const chatSend = dock.querySelector('#chat-send') as HTMLButtonElement
  const chatSpinner = dock.querySelector('#chat-spinner') as HTMLElement
  const chatActivity = dock.querySelector('#chat-activity') as HTMLElement
  const chatHeadSpinner = dock.querySelector('#chat-head-spinner') as HTMLElement
  const chatActivityLog = dock.querySelector('#chat-activity-log') as HTMLElement
  const chatStopBtn = dock.querySelector('#chat-stop-btn') as HTMLButtonElement
  const chatToggleLog = dock.querySelector('#chat-toggle-log') as HTMLButtonElement
  const chatStatusText = dock.querySelector('#chat-status-text') as HTMLElement
  let activeJobId: string | null = null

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
    if (!force && AGENT_MODELS[agentId]) return
    modelsLoading = true
    delete AGENT_MODEL_ERRORS[agentId]
    if (selectedAgentId === agentId) {
      renderPickerButton()
      if (chatPickerPopover.classList.contains('open')) renderPickerPopover()
    }
    try {
      const res = (await orca.plugin.request('pen.listModels', { agentId })) as {
        models?: ModelOption[]
        error?: string
      }
      AGENT_MODELS[agentId] = res?.models ?? []
      if (res?.error) AGENT_MODEL_ERRORS[agentId] = res.error
      if (selectedAgentId === agentId) {
        const list = AGENT_MODELS[agentId]
        if (list.length > 0 && !list.some((m) => m.id === selectedModel)) {
          selectedModel = list[0].id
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

    // Left vertical agent icon rail (installed CLI agents only)
    const rail = document.createElement('div')
    rail.className = 'agent-rail'
    const installedAgents = cliAgents.filter((a) => a.installed)
    for (const agent of installedAgents) {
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
        renderPickerButton()
        renderPickerPopover()
        options.onStateChange?.()
        await refreshModelsForAgent(agent.id, true)
      }
      rail.appendChild(btn)
    }
    chatPickerPopover.appendChild(rail)

    // Right column: Agent title + mode toggle, search, model list, effort bar
    const rightCol = document.createElement('div')
    rightCol.className = 'agent-right-col'

    const activeAgent = getActiveAgent()
    const colHead = document.createElement('div')
    colHead.className = 'agent-col-header'
    colHead.innerHTML = `<span>${activeAgent.label}</span>`
    const modeChip = document.createElement('button')
    modeChip.className = 'mode-chip'
    modeChip.textContent = executionMode === 'terminal' ? 'Terminal' : 'Canvas'
    modeChip.title = 'Switch between Canvas (.pen) and Orca Terminal handoff'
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
        listEl.innerHTML = `<div style="flex:1;display:flex;align-items:center;justify-content:center;gap:8px;padding:24px 10px;font-size:12px;opacity:0.65;"><span class="chat-spinner visible"></span><span>Loading models…</span></div>`
        return
      }
      const q = query.trim().toLowerCase()
      const filtered = q ? allGroups.filter((g) => g.baseName.toLowerCase().includes(q)) : allGroups
      if (filtered.length === 0) {
        const errText = AGENT_MODEL_ERRORS[selectedAgentId]
        listEl.innerHTML = `<div style="padding:18px 10px;font-size:12px;opacity:0.6;text-align:center;">${errText ? errText.slice(0, 120) : 'No available models'}</div>`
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
            selectedModel = (AGENT_MODELS[selectedAgentId] ?? [])[0]?.id ?? ''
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

  dock.querySelector('#chat-status-close')!.addEventListener('click', () => {
    chatActivity.classList.remove('visible')
  })

  chatToggleLog.addEventListener('click', () => {
    const min = chatActivity.classList.toggle('minimized')
    chatToggleLog.textContent = min ? '▸' : '▾'
  })

  chatStopBtn.addEventListener('click', async () => {
    if (!activeJobId) return
    const id = activeJobId
    activeJobId = null
    await orca.plugin.request('pen.cancelGenerate', { jobId: id }).catch(() => {})
    chatBusy = false
    chatSpinner.classList.remove('visible')
    chatHeadSpinner.classList.remove('visible')
    chatStopBtn.style.display = 'none'
    chatStatusText.textContent = 'Stopped'
    updateChatSendState()
  })

  const appendLog = (line: string) => {
    const row = document.createElement('div')
    row.textContent = line
    chatActivityLog.appendChild(row)
    while (chatActivityLog.children.length > 40) {
      chatActivityLog.firstChild?.remove()
    }
    chatActivityLog.scrollTop = chatActivityLog.scrollHeight
  }

  orca.plugin.on('pen.jobProgress', (payload) => {
    const data = payload as { jobId?: string; line?: string }
    if (!activeJobId || data?.jobId !== activeJobId || !data.line) return
    chatStatusText.textContent = data.line
    appendLog(data.line)
  })

  orca.plugin.on('pen.jobDocument', (payload) => {
    const data = payload as { jobId?: string; documentJson?: string }
    if (!activeJobId || data?.jobId !== activeJobId || !data.documentJson) return
    const parsed = parsePenDocument(data.documentJson)
    if (parsed.ok) {
      options.onApplyDocument(parsed.doc)
      appendLog('✓ Live canvas updated')
    }
  })

  orca.plugin.on('pen.jobDone', (payload) => {
    const data = payload as { jobId?: string; ok?: boolean; documentJson?: string; error?: string }
    if (!activeJobId || data?.jobId !== activeJobId) return
    activeJobId = null
    chatBusy = false
    chatSpinner.classList.remove('visible')
    chatHeadSpinner.classList.remove('visible')
    chatStopBtn.style.display = 'none'
    updateChatSendState()

    if (!data.ok || !data.documentJson) {
      chatStatusText.textContent = `Error: ${data?.error ?? 'Generation failed'}`
      appendLog(`✗ ${data?.error ?? 'Generation failed'}`)
      return
    }
    const parsed = parsePenDocument(data.documentJson)
    if (!parsed.ok) {
      chatStatusText.textContent = `Invalid .pen output: ${parsed.error}`
      return
    }
    chatInput.value = ''
    chatInput.style.height = 'auto'
    options.onApplyDocument(parsed.doc)
    chatStatusText.textContent = `✓ Done (${selectedModel})`
    appendLog(`✓ Completed (${selectedModel})`)
  })

  const sendChatPrompt = async () => {
    const rawPrompt = chatInput.value.trim()
    if (!rawPrompt || chatBusy || options.isReadOnly()) return

    const agent = getActiveAgent()
    const selNode = options.getSelectedNode()
    const prompt = selNode
      ? `${rawPrompt}\n\n(Selected node: id="${selNode.id}", name="${selNode.name ?? ''}", type="${selNode.type}")`
      : rawPrompt

    chatBusy = true
    chatActivityLog.innerHTML = ''
    chatActivity.classList.remove('minimized')
    chatToggleLog.textContent = '▾'
    chatSpinner.classList.add('visible')
    chatHeadSpinner.classList.add('visible')
    chatActivity.classList.add('visible')
    updateChatSendState()

    try {
      if (executionMode === 'terminal') {
        chatStatusText.textContent = `Handoff to ${agent.label} terminal…`
        const res = (await orca.plugin.request('pen.launchTerminalAgent', {
          agent: agent.bin,
          prompt
        })) as { ok: boolean; error?: string }
        chatBusy = false
        chatSpinner.classList.remove('visible')
        chatHeadSpinner.classList.remove('visible')
        updateChatSendState()
        if (!res?.ok) {
          chatStatusText.textContent = `Error: ${res?.error ?? 'Failed to launch terminal agent'}`
          return
        }
        chatInput.value = ''
        chatInput.style.height = 'auto'
        chatStatusText.textContent = `✓ Handed off to ${agent.label} terminal`
        return
      }

      chatStatusText.textContent = `Starting ${agent.label} (${selectedModel})…`
      appendLog(`→ ${rawPrompt}`)
      const res = (await orca.plugin.request('pen.startGenerate', {
        prompt,
        agentId: agent.id,
        provider: agent.penAgent,
        model: selectedModel,
        documentJson: serializePenDocument(options.getDocument())
      })) as { ok: boolean; jobId?: string; error?: string }

      if (!res?.ok || !res.jobId) {
        chatBusy = false
        chatSpinner.classList.remove('visible')
        chatHeadSpinner.classList.remove('visible')
        updateChatSendState()
        chatStatusText.textContent = `Error: ${res?.error ?? 'Failed to start'}`
        return
      }
      activeJobId = res.jobId
      chatStopBtn.style.display = 'inline-flex'
    } catch (err) {
      chatBusy = false
      chatSpinner.classList.remove('visible')
      chatHeadSpinner.classList.remove('visible')
      chatStopBtn.style.display = 'none'
      updateChatSendState()
      chatStatusText.textContent = `Error: ${err instanceof Error ? err.message : String(err)}`
    }
  }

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
    getState: () => ({ agentId: selectedAgentId, model: selectedModel, effort: selectedEffort, executionMode })
  }
}
